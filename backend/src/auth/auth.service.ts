import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  HttpException,
  HttpStatus,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { DatabaseService } from '../database/database.service';
import type { Prisma } from '../generated/prisma/client';
import { createOpaqueToken, digestSource, digestToken } from './auth-token';
import { ChangeOwnPasswordDto, LoginDto } from './auth.dto';
import {
  hashPassword,
  normalizeUsername,
  validatePassword,
  verifyPassword,
} from './password';
import {
  ResolvedSession,
  SessionAuthentication,
} from './authenticated-session';

const WINDOW_MS = 15 * 60 * 1000;
const BLOCK_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const SESSION_MS = 12 * 60 * 60 * 1000;
const DUMMY_PASSWORD_HASH =
  'scrypt$v1$16384$8$1$MDEyMzQ1Njc4OWFiY2RlZg$6HM_5A1jwyfQgoZBQhpyC4I_N3xAKZ2WhriqXhQx71D2EC9F7X5wDSsVKDqbTYDI0T9f5cTzK3VA5pK9bD3fPA';

export type AuthSessionView = {
  user: { id: string; displayName: string; username: string };
  principalType: 'INTERNAL' | 'CLIENT' | 'NOTARY' | 'LAWYER';
  department: { id: string; name: string } | null;
  departments: Array<{ id: string; name: string }>;
  customer: { id: string; name: string } | null;
  notaryOffice: { id: string; name: string } | null;
  authorizationRevision: number;
  expiresAt: string;
  csrfToken: string;
};

export type LoginResult = { sessionToken: string; view: AuthSessionView };

type LoginTransactionOutcome =
  | { kind: 'blocked'; retryAfterSeconds: number }
  | { kind: 'failed' }
  | {
      kind: 'department-required';
      departments: Array<{ id: string; name: string }>;
    }
  | { kind: 'success'; result: LoginResult };

@Injectable()
export class AuthService {
  private readonly throttleSecret: string;
  private readonly logger = new Logger('AuthSecurity');

  constructor(
    private readonly database: DatabaseService,
    config: ConfigService,
  ) {
    this.throttleSecret = config.getOrThrow<string>('AUTH_THROTTLE_SECRET');
  }

  async login(input: LoginDto, source: string): Promise<LoginResult> {
    let username: string;
    let usernameInvalid = false;
    try {
      username = normalizeUsername(input.username);
    } catch {
      usernameInvalid = true;
      username = input.username.trim().normalize('NFKC').toLowerCase();
    }
    const usernameDigest = digestToken(username);
    // The database CHECK makes an empty username impossible. Keep the original
    // digest for throttling, but never send invalid input (including NUL) to PG.
    const lookupUsername = usernameInvalid ? '' : username;
    const sourceDigest = digestSource(source, this.throttleSecret);
    const outcome = await this.database.$transaction(
      async (transaction): Promise<LoginTransactionOutcome> => {
        for (const lockKey of [
          `source:${sourceDigest}`,
          `username:${usernameDigest}`,
        ].sort()) {
          await transaction.$queryRaw`
            SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0)) IS NULL AS "lockAcquired"
          `;
        }
        const blockedUntil = await this.blockedUntil(
          transaction,
          usernameDigest,
          sourceDigest,
        );
        if (blockedUntil !== null) {
          return {
            kind: 'blocked',
            retryAfterSeconds: Math.max(
              1,
              Math.ceil((blockedUntil.getTime() - Date.now()) / 1000),
            ),
          };
        }
        const credential = await transaction.localCredential.findUnique({
          where: { username: lookupUsername },
          include: {
            user: {
              include: {
                memberships: {
                  where: { active: true },
                  include: { department: true },
                  orderBy: { department: { name: 'asc' } },
                },
                clientBinding: { include: { customer: true } },
                notaryBinding: { include: { notaryOffice: true } },
                lawyerBindings: { where: { active: true } },
              },
            },
          },
        });
        const passwordMatches = await verifyPassword(
          input.password,
          credential?.passwordHash ?? DUMMY_PASSWORD_HASH,
        );
        if (
          credential === null ||
          usernameInvalid ||
          !passwordMatches ||
          !credential.user.active
        ) {
          await this.recordFailure(transaction, usernameDigest, sourceDigest);
          return { kind: 'failed' };
        }
        const memberships = credential.user.memberships;
        const departments = memberships.map(({ department }) => ({
          id: department.id,
          name: department.name,
        }));
        if (credential.user.accountType === 'LAWYER') {
          const bindings = credential.user.lawyerBindings;
          const departmentId = bindings?.[0]?.departmentId;
          if (
            input.departmentId !== undefined ||
            memberships.length !== 0 ||
            credential.user.clientBinding != null ||
            credential.user.notaryBinding != null ||
            departmentId === undefined ||
            !bindings.every((binding) => binding.departmentId === departmentId)
          ) {
            await this.recordFailure(transaction, usernameDigest, sourceDigest);
            return { kind: 'failed' };
          }
          const sessionToken = createOpaqueToken();
          const csrfToken = createOpaqueToken();
          const expiresAt = new Date(Date.now() + SESSION_MS);
          await transaction.authThrottle.deleteMany({
            where: { kind: 'USERNAME', identifierDigest: usernameDigest },
          });
          await transaction.authSession.create({
            data: {
              tokenDigest: digestToken(sessionToken),
              csrfDigest: digestToken(csrfToken),
              userId: credential.userId,
              departmentId,
              authorizationRevision: credential.user.authorizationRevision,
              expiresAt,
            },
          });
          return {
            kind: 'success',
            result: {
              sessionToken,
              view: {
                user: {
                  id: credential.user.id,
                  displayName: credential.user.displayName,
                  username: credential.username,
                },
                principalType: 'LAWYER',
                department: null,
                departments: [],
                customer: null,
                notaryOffice: null,
                authorizationRevision: credential.user.authorizationRevision,
                expiresAt: expiresAt.toISOString(),
                csrfToken,
              },
            },
          };
        }
        if (credential.user.accountType === 'NOTARY') {
          const binding = credential.user.notaryBinding;
          if (
            input.departmentId !== undefined ||
            memberships.length !== 0 ||
            credential.user.clientBinding != null ||
            binding === null ||
            !binding.active ||
            binding.notaryOffice.status !== 'ACTIVE' ||
            binding.notaryOffice.departmentId !== binding.departmentId
          ) {
            await this.recordFailure(transaction, usernameDigest, sourceDigest);
            return { kind: 'failed' };
          }
          const sessionToken = createOpaqueToken();
          const csrfToken = createOpaqueToken();
          const expiresAt = new Date(Date.now() + SESSION_MS);
          await transaction.authThrottle.deleteMany({
            where: { kind: 'USERNAME', identifierDigest: usernameDigest },
          });
          await transaction.authSession.create({
            data: {
              tokenDigest: digestToken(sessionToken),
              csrfDigest: digestToken(csrfToken),
              userId: credential.userId,
              departmentId: binding.departmentId,
              authorizationRevision: credential.user.authorizationRevision,
              expiresAt,
            },
          });
          return {
            kind: 'success',
            result: {
              sessionToken,
              view: {
                user: {
                  id: credential.user.id,
                  displayName: credential.user.displayName,
                  username: credential.username,
                },
                principalType: 'NOTARY',
                department: null,
                departments: [],
                customer: null,
                notaryOffice: {
                  id: binding.notaryOffice.id,
                  name: binding.notaryOffice.name,
                },
                authorizationRevision: credential.user.authorizationRevision,
                expiresAt: expiresAt.toISOString(),
                csrfToken,
              },
            },
          };
        }
        if (credential.user.accountType === 'CLIENT') {
          const binding = credential.user.clientBinding;
          if (
            input.departmentId !== undefined ||
            binding === null ||
            !binding.active ||
            binding.customer.profileStatus !== 'ADMITTED'
          ) {
            await this.recordFailure(transaction, usernameDigest, sourceDigest);
            return { kind: 'failed' };
          }
          const sessionToken = createOpaqueToken();
          const csrfToken = createOpaqueToken();
          const expiresAt = new Date(Date.now() + SESSION_MS);
          await transaction.authThrottle.deleteMany({
            where: { kind: 'USERNAME', identifierDigest: usernameDigest },
          });
          await transaction.authSession.create({
            data: {
              tokenDigest: digestToken(sessionToken),
              csrfDigest: digestToken(csrfToken),
              userId: credential.userId,
              departmentId: binding.customer.departmentId,
              authorizationRevision: credential.user.authorizationRevision,
              expiresAt,
            },
          });
          return {
            kind: 'success',
            result: {
              sessionToken,
              view: {
                user: {
                  id: credential.user.id,
                  displayName: credential.user.displayName,
                  username: credential.username,
                },
                principalType: 'CLIENT',
                department: null,
                departments: [],
                customer: {
                  id: binding.customer.id,
                  name: binding.customer.name,
                },
                notaryOffice: null,
                authorizationRevision: credential.user.authorizationRevision,
                expiresAt: expiresAt.toISOString(),
                csrfToken,
              },
            },
          };
        }
        if (input.departmentId === undefined && memberships.length > 1) {
          return { kind: 'department-required', departments };
        }
        const membership =
          input.departmentId === undefined
            ? memberships[0]
            : memberships.find(
                (item) => item.departmentId === input.departmentId,
              );
        if (membership === undefined) {
          await this.recordFailure(transaction, usernameDigest, sourceDigest);
          return { kind: 'failed' };
        }
        const sessionToken = createOpaqueToken();
        const csrfToken = createOpaqueToken();
        const expiresAt = new Date(Date.now() + SESSION_MS);
        await transaction.authThrottle.deleteMany({
          where: { kind: 'USERNAME', identifierDigest: usernameDigest },
        });
        await transaction.authSession.create({
          data: {
            tokenDigest: digestToken(sessionToken),
            csrfDigest: digestToken(csrfToken),
            userId: credential.userId,
            departmentId: membership.departmentId,
            authorizationRevision: credential.user.authorizationRevision,
            expiresAt,
          },
        });
        return {
          kind: 'success',
          result: {
            sessionToken,
            view: {
              user: {
                id: credential.user.id,
                displayName: credential.user.displayName,
                username: credential.username,
              },
              department: {
                id: membership.department.id,
                name: membership.department.name,
              },
              principalType: 'INTERNAL',
              departments,
              customer: null,
              notaryOffice: null,
              authorizationRevision: credential.user.authorizationRevision,
              expiresAt: expiresAt.toISOString(),
              csrfToken,
            },
          },
        };
      },
      { isolationLevel: 'ReadCommitted' },
    );
    if (outcome.kind === 'blocked') {
      this.logger.warn({ event: 'auth_login_rate_limited' });
      throw new HttpException(
        {
          code: 'LOGIN_RATE_LIMITED',
          message: '登录尝试过多，请稍后再试',
          details: { retryAfterSeconds: outcome.retryAfterSeconds },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (outcome.kind === 'failed') {
      this.logger.warn({ event: 'auth_login_failed' });
      this.authenticationFailed();
    }
    if (outcome.kind === 'department-required') {
      this.logger.log({ event: 'auth_department_required' });
      throw new UnauthorizedException({
        code: 'DEPARTMENT_REQUIRED',
        message: '请选择登录部门',
        details: { departments: outcome.departments },
      });
    }
    this.logger.log({ event: 'auth_login_succeeded' });
    return outcome.result;
  }

  async resolveSession(token: string): Promise<ResolvedSession | null> {
    const now = new Date();
    const session = await this.database.authSession.findUnique({
      where: { tokenDigest: digestToken(token) },
      include: { user: true },
    });
    if (
      session === null ||
      session.revokedAt !== null ||
      session.expiresAt <= now ||
      !session.user.active
    )
      return null;
    let clientCustomerId: string | undefined;
    let notaryOfficeId: string | undefined;
    let lawyerAccountId: string | undefined;
    if (session.user.accountType === 'CLIENT') {
      const binding = await this.database.customerAccountBinding.findUnique({
        where: { userId: session.userId },
        include: { customer: true },
      });
      if (
        binding === null ||
        !binding.active ||
        binding.departmentId !== session.departmentId ||
        binding.customer.profileStatus !== 'ADMITTED'
      )
        return null;
      clientCustomerId = binding.customer.id;
    } else if (session.user.accountType === 'NOTARY') {
      const binding = await this.database.notaryOfficeAccountBinding.findUnique(
        {
          where: { userId: session.userId },
          include: { notaryOffice: true },
        },
      );
      if (
        binding === null ||
        !binding.active ||
        binding.departmentId !== session.departmentId ||
        binding.notaryOffice.departmentId !== session.departmentId ||
        binding.notaryOffice.status !== 'ACTIVE'
      )
        return null;
      notaryOfficeId = binding.notaryOfficeId;
    } else if (session.user.accountType === 'LAWYER') {
      const binding = await this.database.lawyerAccountBinding.findFirst({
        where: {
          userId: session.userId,
          departmentId: session.departmentId,
          active: true,
        },
        select: { id: true },
      });
      if (binding === null) return null;
      lawyerAccountId = session.userId;
    } else {
      const membership = await this.database.departmentMembership.findUnique({
        where: {
          userId_departmentId: {
            userId: session.userId,
            departmentId: session.departmentId,
          },
        },
      });
      if (membership === null || !membership.active) return null;
    }
    await this.database.authSession.update({
      where: { id: session.id },
      data: {
        lastUsedAt: now,
        authorizationRevision: session.user.authorizationRevision,
      },
    });
    return {
      actor: {
        userId: session.userId,
        departmentId: session.departmentId,
        authorizationRevision: session.user.authorizationRevision,
        ...(clientCustomerId === undefined ? {} : { clientCustomerId }),
        ...(notaryOfficeId === undefined ? {} : { notaryOfficeId }),
        ...(lawyerAccountId === undefined ? {} : { lawyerAccountId }),
      },
      authentication: {
        kind: 'session',
        sessionId: session.id,
        csrfDigest: session.csrfDigest,
      },
    };
  }

  async restoreSession(
    token: string,
    csrfToken: string,
  ): Promise<AuthSessionView> {
    const resolved = await this.resolveSession(token);
    if (resolved === null) this.unauthorized();
    if (!this.verifyCsrf(resolved.authentication, csrfToken))
      this.unauthorized();
    const session = await this.database.authSession.findUniqueOrThrow({
      where: { id: resolved.authentication.sessionId },
      include: {
        user: {
          include: {
            localCredential: true,
            memberships: {
              where: { active: true },
              include: { department: true },
              orderBy: { department: { name: 'asc' } },
            },
            clientBinding: { include: { customer: true } },
            notaryBinding: { include: { notaryOffice: true } },
            lawyerBindings: { where: { active: true } },
          },
        },
        department: true,
      },
    });
    if (session.user.localCredential === null) this.unauthorized();
    if (session.user.accountType === 'CLIENT') {
      const binding = session.user.clientBinding;
      if (
        binding === null ||
        !binding.active ||
        binding.customer.profileStatus !== 'ADMITTED' ||
        binding.departmentId !== session.departmentId
      )
        this.unauthorized();
      return {
        user: {
          id: session.user.id,
          displayName: session.user.displayName,
          username: session.user.localCredential.username,
        },
        principalType: 'CLIENT',
        department: null,
        departments: [],
        customer: { id: binding.customer.id, name: binding.customer.name },
        notaryOffice: null,
        authorizationRevision: session.user.authorizationRevision,
        expiresAt: session.expiresAt.toISOString(),
        csrfToken,
      };
    }
    if (session.user.accountType === 'NOTARY') {
      const binding = session.user.notaryBinding;
      if (
        binding === null ||
        !binding.active ||
        binding.departmentId !== session.departmentId ||
        binding.notaryOffice.status !== 'ACTIVE' ||
        binding.notaryOffice.departmentId !== session.departmentId
      )
        this.unauthorized();
      return {
        user: {
          id: session.user.id,
          displayName: session.user.displayName,
          username: session.user.localCredential.username,
        },
        principalType: 'NOTARY',
        department: null,
        departments: [],
        customer: null,
        notaryOffice: {
          id: binding.notaryOffice.id,
          name: binding.notaryOffice.name,
        },
        authorizationRevision: session.user.authorizationRevision,
        expiresAt: session.expiresAt.toISOString(),
        csrfToken,
      };
    }
    if (session.user.accountType === 'LAWYER') {
      if (
        !session.user.lawyerBindings.some(
          (binding) => binding.departmentId === session.departmentId,
        )
      )
        this.unauthorized();
      return {
        user: {
          id: session.user.id,
          displayName: session.user.displayName,
          username: session.user.localCredential.username,
        },
        principalType: 'LAWYER',
        department: null,
        departments: [],
        customer: null,
        notaryOffice: null,
        authorizationRevision: session.user.authorizationRevision,
        expiresAt: session.expiresAt.toISOString(),
        csrfToken,
      };
    }
    return {
      user: {
        id: session.user.id,
        displayName: session.user.displayName,
        username: session.user.localCredential.username,
      },
      department: { id: session.department.id, name: session.department.name },
      principalType: 'INTERNAL',
      departments: session.user.memberships.map(({ department }) => ({
        id: department.id,
        name: department.name,
      })),
      customer: null,
      notaryOffice: null,
      authorizationRevision: session.user.authorizationRevision,
      expiresAt: session.expiresAt.toISOString(),
      csrfToken,
    };
  }

  verifyCsrf(
    authentication: SessionAuthentication,
    csrfToken: string,
  ): boolean {
    const actual = Buffer.from(digestToken(csrfToken), 'hex');
    const expected = Buffer.from(authentication.csrfDigest, 'hex');
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  }

  async logout(token: string, csrfToken?: string): Promise<void> {
    const resolved = await this.resolveSession(token);
    if (resolved === null) {
      this.logger.log({ event: 'auth_logout_repeated' });
      return;
    }
    if (
      csrfToken === undefined ||
      !this.verifyCsrf(resolved.authentication, csrfToken)
    ) {
      throw new ForbiddenException({
        code: 'CSRF_INVALID',
        message: '请求校验已失效，请重新登录',
      });
    }
    await this.database.authSession.update({
      where: { id: resolved.authentication.sessionId },
      data: { revokedAt: new Date() },
    });
    this.logger.log({ event: 'auth_logout_succeeded' });
  }

  async changeOwnPassword(
    token: string | undefined,
    csrfToken: string | undefined,
    input: ChangeOwnPasswordDto,
  ): Promise<void> {
    if (token === undefined) this.unauthorized();
    const resolved = await this.resolveSession(token);
    if (resolved === null) this.unauthorized();
    if (
      csrfToken === undefined ||
      !this.verifyCsrf(resolved.authentication, csrfToken)
    ) {
      throw new ForbiddenException({
        code: 'CSRF_INVALID',
        message: '请求校验已失效，请重新登录',
      });
    }
    try {
      validatePassword(input.newPassword);
    } catch (error) {
      if (error instanceof Error && error.message === 'PASSWORD_INVALID') {
        throw new BadRequestException({
          code: 'PASSWORD_INVALID',
          message: '密码长度必须为12至128个字符',
        });
      }
      throw error;
    }
    if (input.newPassword === input.currentPassword) {
      throw new BadRequestException({
        code: 'PASSWORD_UNCHANGED',
        message: '新密码不能与当前密码相同',
      });
    }
    const credential = await this.database.localCredential.findUnique({
      where: { userId: resolved.actor.userId },
      select: { passwordHash: true },
    });
    if (credential === null) {
      throw new BadRequestException({
        code: 'CREDENTIAL_NOT_FOUND',
        message: '当前账号未配置本地登录密码',
      });
    }
    const matched = await verifyPassword(
      input.currentPassword,
      credential.passwordHash,
    );
    if (!matched) {
      throw new BadRequestException({
        code: 'CURRENT_PASSWORD_INVALID',
        message: '当前密码不正确',
      });
    }
    const passwordHash = await hashPassword(input.newPassword);
    const changedAt = new Date();
    await this.database.$transaction(async (transaction) => {
      await transaction.localCredential.update({
        where: { userId: resolved.actor.userId },
        data: { passwordHash, passwordChangedAt: changedAt },
      });
      await transaction.authSession.updateMany({
        where: {
          userId: resolved.actor.userId,
          revokedAt: null,
          id: { not: resolved.authentication.sessionId },
        },
        data: { revokedAt: changedAt },
      });
    });
    this.logger.log({ event: 'auth_password_changed' });
  }

  private async blockedUntil(
    transaction: Prisma.TransactionClient,
    usernameDigest: string,
    sourceDigest: string,
  ): Promise<Date | null> {
    const blocked = await transaction.authThrottle.findFirst({
      where: {
        OR: [
          { kind: 'USERNAME', identifierDigest: usernameDigest },
          { kind: 'SOURCE', identifierDigest: sourceDigest },
        ],
        blockedUntil: { gt: new Date() },
      },
    });
    return blocked?.blockedUntil ?? null;
  }

  private async recordFailure(
    transaction: Prisma.TransactionClient,
    usernameDigest: string,
    sourceDigest: string,
  ): Promise<void> {
    for (const [kind, identifierDigest] of [
      ['USERNAME', usernameDigest],
      ['SOURCE', sourceDigest],
    ] as const) {
      const now = new Date();
      const windowStartedBefore = new Date(now.getTime() - WINDOW_MS);
      const blockedUntil = new Date(now.getTime() + BLOCK_MS);
      await transaction.$executeRaw`
          INSERT INTO "auth_throttles" (
            "id", "kind", "identifier_digest", "failure_count",
            "window_started_at", "blocked_until", "updated_at"
          ) VALUES (
            ${randomUUID()}::uuid, ${kind}, ${identifierDigest}, 1,
            ${now}::timestamptz, NULL, ${now}::timestamptz
          )
          ON CONFLICT ("kind", "identifier_digest") DO UPDATE SET
            "failure_count" = CASE
              WHEN "auth_throttles"."window_started_at" <= ${windowStartedBefore}::timestamptz
                THEN 1
              ELSE "auth_throttles"."failure_count" + 1
            END,
            "window_started_at" = CASE
              WHEN "auth_throttles"."window_started_at" <= ${windowStartedBefore}::timestamptz
                THEN ${now}::timestamptz
              ELSE "auth_throttles"."window_started_at"
            END,
            "blocked_until" = CASE
              WHEN (
                CASE
                  WHEN "auth_throttles"."window_started_at" <= ${windowStartedBefore}::timestamptz
                    THEN 1
                  ELSE "auth_throttles"."failure_count" + 1
                END
              ) >= ${MAX_FAILURES}
                THEN ${blockedUntil}::timestamptz
              ELSE NULL
            END,
            "updated_at" = ${now}::timestamptz
        `;
    }
  }

  private authenticationFailed(): never {
    throw new UnauthorizedException({
      code: 'AUTHENTICATION_FAILED',
      message: '用户名或密码不正确',
    });
  }

  private unauthorized(
    code = 'UNAUTHORIZED',
    message = '未登录或登录已失效',
  ): never {
    throw new UnauthorizedException({ code, message });
  }
}
