import {
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { digestToken } from './auth-token';
import { AuthService } from './auth.service';
import { hashPassword } from './password';

const department = {
  id: '10000000-0000-4000-8000-000000000001',
  name: '知产部',
};
const userId = '20000000-0000-4000-8000-000000000001';

function createDatabase() {
  const transaction = {
    authThrottle: {
      deleteMany: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    localCredential: { findUnique: jest.fn(), update: jest.fn() },
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
    authSession: { create: jest.fn(), updateMany: jest.fn() },
  };
  return {
    localCredential: { findUnique: jest.fn() },
    authSession: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
    },
    departmentMembership: { findUnique: jest.fn() },
    customerAccountBinding: { findUnique: jest.fn() },
    notaryOfficeAccountBinding: { findUnique: jest.fn() },
    $transaction: jest.fn(
      async (callback: (value: typeof transaction) => unknown) =>
        callback(transaction),
    ),
    transaction,
  };
}

describe('AuthService', () => {
  it('logs a bound lawyer into the external principal without an internal membership', async () => {
    const database = createDatabase();
    database.transaction.localCredential.findUnique.mockResolvedValue({
      userId,
      username: 'lawyer.zhang+case@example.com',
      passwordHash: await hashPassword('correct horse battery staple'),
      user: {
        id: userId,
        displayName: '张律师',
        active: true,
        accountType: 'LAWYER',
        authorizationRevision: 1,
        memberships: [],
        clientBinding: null,
        notaryBinding: null,
        lawyerBindings: [{ active: true, departmentId: department.id }],
      },
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    const result = await auth.login(
      {
        username: '  LAWYER.ZHANG+CASE@EXAMPLE.COM  ',
        password: 'correct horse battery staple',
      },
      '127.0.0.1',
    );

    expect(result.view).toMatchObject({
      principalType: 'LAWYER',
      department: null,
      departments: [],
      customer: null,
      notaryOffice: null,
    });
    expect(
      database.transaction.localCredential.findUnique,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { username: 'lawyer.zhang+case@example.com' },
      }),
    );
    expect(database.transaction.authSession.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId,
        departmentId: department.id,
      }),
    });
  });
  it('records a structured security event for every login outcome', async () => {
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const config = {
      getOrThrow: () => 'a'.repeat(64),
    } as unknown as ConfigService;
    try {
      const succeeded = createDatabase();
      succeeded.transaction.localCredential.findUnique.mockResolvedValue({
        userId,
        username: 'admin',
        passwordHash: await hashPassword('correct horse battery staple'),
        user: {
          id: userId,
          displayName: '管理员',
          active: true,
          authorizationRevision: 1,
          memberships: [{ departmentId: department.id, department }],
        },
      });
      await new AuthService(succeeded as never, config).login(
        { username: 'admin', password: 'correct horse battery staple' },
        '127.0.0.1',
      );
      expect(logSpy).toHaveBeenCalledWith({ event: 'auth_login_succeeded' });

      const failed = createDatabase();
      failed.transaction.localCredential.findUnique.mockResolvedValue(null);
      await expect(
        new AuthService(failed as never, config).login(
          { username: 'nobody', password: 'wrong password value' },
          '127.0.0.1',
        ),
      ).rejects.toMatchObject({
        response: { code: 'AUTHENTICATION_FAILED' },
      });
      expect(warnSpy).toHaveBeenCalledWith({ event: 'auth_login_failed' });

      const multi = createDatabase();
      multi.transaction.localCredential.findUnique.mockResolvedValue({
        userId,
        username: 'admin',
        passwordHash: await hashPassword('correct horse battery staple'),
        user: {
          id: userId,
          displayName: '管理员',
          active: true,
          authorizationRevision: 1,
          memberships: [
            { departmentId: department.id, department },
            {
              departmentId: '10000000-0000-4000-8000-000000000002',
              department: {
                id: '10000000-0000-4000-8000-000000000002',
                name: '品维部',
              },
            },
          ],
        },
      });
      await expect(
        new AuthService(multi as never, config).login(
          { username: 'admin', password: 'correct horse battery staple' },
          '127.0.0.1',
        ),
      ).rejects.toMatchObject({ response: { code: 'DEPARTMENT_REQUIRED' } });
      expect(logSpy).toHaveBeenCalledWith({
        event: 'auth_department_required',
      });
    } finally {
      logSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it('creates a 12-hour opaque session for one active department', async () => {
    const database = createDatabase();
    database.transaction.localCredential.findUnique.mockResolvedValue({
      userId,
      username: 'admin',
      passwordHash: await hashPassword('correct horse battery staple'),
      user: {
        id: userId,
        displayName: '管理员',
        active: true,
        authorizationRevision: 3,
        memberships: [{ departmentId: department.id, department }],
      },
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    const result = await auth.login(
      { username: ' ADMIN ', password: 'correct horse battery staple' },
      '127.0.0.1',
    );

    expect(result.sessionToken).toMatch(/^[A-Za-z0-9_-]{43,}$/);
    expect(result.view).toMatchObject({
      principalType: 'INTERNAL',
      user: { id: userId, displayName: '管理员', username: 'admin' },
      department,
      departments: [department],
      customer: null,
      authorizationRevision: 3,
    });
    expect(database.transaction.authSession.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId,
        departmentId: department.id,
        tokenDigest: expect.stringMatching(/^[a-f0-9]{64}$/),
        csrfDigest: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    });
    expect(database.transaction.authThrottle.deleteMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ kind: 'USERNAME' }),
    });
  });

  it.each(['\nadmin', 'admin\t', 'ad\u0000min'])(
    'rejects raw control characters in %p after dummy password verification',
    async (submittedUsername) => {
      const database = createDatabase();
      const existingCredential = {
        userId,
        username: 'admin',
        passwordHash: await hashPassword('correct horse battery staple'),
        user: {
          id: userId,
          displayName: '管理员',
          active: true,
          authorizationRevision: 3,
          memberships: [{ departmentId: department.id, department }],
        },
      };
      database.transaction.localCredential.findUnique.mockImplementation(
        ({ where }: { where: { username: string } }) =>
          Promise.resolve(
            where.username === 'admin' ? existingCredential : null,
          ),
      );
      const auth = new AuthService(
        database as never,
        { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
      );

      await expect(
        auth.login(
          {
            username: submittedUsername,
            password: 'correct horse battery staple',
          },
          '127.0.0.1',
        ),
      ).rejects.toMatchObject({
        response: { code: 'AUTHENTICATION_FAILED' },
      });
      expect(
        database.transaction.localCredential.findUnique,
      ).toHaveBeenCalledWith(
        expect.objectContaining({ where: { username: '' } }),
      );
      expect(database.transaction.$queryRaw).toHaveBeenCalledTimes(2);
      expect(database.transaction.$executeRaw).toHaveBeenCalledTimes(2);
      expect(database.transaction.authSession.create).not.toHaveBeenCalled();
      expect(
        database.transaction.authThrottle.deleteMany,
      ).not.toHaveBeenCalled();
    },
  );

  it('logs in a valid custom username through the normalized lookup', async () => {
    const database = createDatabase();
    database.transaction.localCredential.findUnique.mockResolvedValue({
      userId,
      username: '自定义 用户',
      passwordHash: await hashPassword('correct horse battery staple'),
      user: {
        id: userId,
        displayName: '管理员',
        active: true,
        authorizationRevision: 3,
        memberships: [{ departmentId: department.id, department }],
      },
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    await expect(
      auth.login(
        { username: ' 自定义 用户 ', password: 'correct horse battery staple' },
        '127.0.0.1',
      ),
    ).resolves.toMatchObject({
      view: { user: { username: '自定义 用户' } },
    });
    expect(
      database.transaction.localCredential.findUnique,
    ).toHaveBeenCalledWith(
      expect.objectContaining({ where: { username: '自定义 用户' } }),
    );
  });

  it('creates a real session for an active enterprise-bound client account', async () => {
    const database = createDatabase();
    const customer = {
      id: '40000000-0000-4000-8000-000000000001',
      name: '甲方企业',
      departmentId: department.id,
      profileStatus: 'ADMITTED',
    };
    database.transaction.localCredential.findUnique.mockResolvedValue({
      userId,
      username: 'client.a',
      passwordHash: await hashPassword('correct horse battery staple'),
      user: {
        id: userId,
        displayName: '甲方审核人',
        active: true,
        accountType: 'CLIENT',
        authorizationRevision: 4,
        memberships: [],
        clientBinding: { active: true, customer },
      },
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    const result = await auth.login(
      { username: 'client.a', password: 'correct horse battery staple' },
      '127.0.0.1',
    );

    expect(result.view).toMatchObject({
      principalType: 'CLIENT',
      department: null,
      departments: [],
      customer: { id: customer.id, name: customer.name },
      authorizationRevision: 4,
    });
    expect(database.transaction.authSession.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId,
        departmentId: department.id,
      }),
    });
  });

  it('does not reveal whether the username or password was wrong', async () => {
    const database = createDatabase();
    database.transaction.localCredential.findUnique.mockResolvedValue(null);
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    await expect(
      auth.login(
        { username: 'unknown', password: 'wrong password value' },
        '127.0.0.1',
      ),
    ).rejects.toMatchObject({
      response: { code: 'AUTHENTICATION_FAILED' },
      status: 401,
    });
    expect(database.transaction.$executeRaw).toHaveBeenCalledTimes(2);
    expect(database.transaction.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it('requires a department choice before establishing a session', async () => {
    const database = createDatabase();
    database.transaction.localCredential.findUnique.mockResolvedValue({
      userId,
      username: 'admin',
      passwordHash: await hashPassword('correct horse battery staple'),
      user: {
        id: userId,
        displayName: '管理员',
        active: true,
        authorizationRevision: 1,
        memberships: [
          { departmentId: department.id, department },
          {
            departmentId: '10000000-0000-4000-8000-000000000002',
            department: {
              id: '10000000-0000-4000-8000-000000000002',
              name: '品维部',
            },
          },
        ],
      },
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    await expect(
      auth.login(
        { username: 'admin', password: 'correct horse battery staple' },
        '127.0.0.1',
      ),
    ).rejects.toMatchObject({
      response: {
        code: 'DEPARTMENT_REQUIRED',
        details: {
          departments: [
            department,
            expect.objectContaining({ name: '品维部' }),
          ],
        },
      },
    });
    expect(database.transaction.authSession.create).not.toHaveBeenCalled();
  });

  it('returns retry details when a serialized login bucket is blocked', async () => {
    const database = createDatabase();
    database.transaction.authThrottle.findFirst.mockResolvedValue({
      blockedUntil: new Date(Date.now() + 30_000),
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    await expect(
      auth.login(
        { username: 'admin', password: 'correct horse battery staple' },
        '127.0.0.1',
      ),
    ).rejects.toMatchObject({
      response: {
        code: 'LOGIN_RATE_LIMITED',
        details: { retryAfterSeconds: expect.any(Number) },
      },
      status: 429,
    });
    expect(
      database.transaction.localCredential.findUnique,
    ).not.toHaveBeenCalled();
  });

  it('re-reads account and membership state for every session request', async () => {
    const database = createDatabase();
    database.authSession.findUnique.mockResolvedValue({
      id: '30000000-0000-4000-8000-000000000001',
      userId,
      departmentId: department.id,
      csrfDigest: 'a'.repeat(64),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 10_000),
      user: { active: true, authorizationRevision: 9 },
    });
    database.departmentMembership.findUnique.mockResolvedValue({
      active: true,
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    await expect(auth.resolveSession('token')).resolves.toEqual({
      actor: { userId, departmentId: department.id, authorizationRevision: 9 },
      authentication: {
        kind: 'session',
        sessionId: '30000000-0000-4000-8000-000000000001',
        csrfDigest: 'a'.repeat(64),
      },
    });
    expect(database.authSession.update).toHaveBeenCalledWith({
      where: { id: '30000000-0000-4000-8000-000000000001' },
      data: expect.objectContaining({ authorizationRevision: 9 }),
    });
  });

  it.each([
    ['revoked', new Date(), new Date(Date.now() + 10_000), true],
    ['expired', null, new Date(Date.now() - 1), true],
    ['inactive account', null, new Date(Date.now() + 10_000), false],
  ])(
    'rejects a %s session before authorizing it',
    async (_, revokedAt, expiresAt, active) => {
      const database = createDatabase();
      database.authSession.findUnique.mockResolvedValue({
        id: '30000000-0000-4000-8000-000000000001',
        userId,
        departmentId: department.id,
        csrfDigest: 'a'.repeat(64),
        revokedAt,
        expiresAt,
        user: { active, authorizationRevision: 1 },
      });
      const auth = new AuthService(
        database as never,
        { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
      );

      await expect(auth.resolveSession('token')).resolves.toBeNull();
      expect(database.departmentMembership.findUnique).not.toHaveBeenCalled();
    },
  );

  it('rejects a disabled membership on the next request', async () => {
    const database = createDatabase();
    database.authSession.findUnique.mockResolvedValue({
      id: '30000000-0000-4000-8000-000000000001',
      userId,
      departmentId: department.id,
      csrfDigest: 'a'.repeat(64),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 10_000),
      user: { active: true, authorizationRevision: 1 },
    });
    database.departmentMembership.findUnique.mockResolvedValue({
      active: false,
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    await expect(auth.resolveSession('token')).resolves.toBeNull();
  });

  it('re-reads an active enterprise binding for every client request', async () => {
    const database = createDatabase();
    const customerId = '40000000-0000-4000-8000-000000000001';
    database.authSession.findUnique.mockResolvedValue({
      id: '30000000-0000-4000-8000-000000000001',
      userId,
      departmentId: department.id,
      csrfDigest: 'a'.repeat(64),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 10_000),
      user: {
        active: true,
        accountType: 'CLIENT',
        authorizationRevision: 9,
      },
    });
    database.customerAccountBinding.findUnique.mockResolvedValue({
      active: true,
      departmentId: department.id,
      customer: { id: customerId, profileStatus: 'ADMITTED' },
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    await expect(auth.resolveSession('token')).resolves.toEqual({
      actor: {
        userId,
        departmentId: department.id,
        authorizationRevision: 9,
        clientCustomerId: customerId,
      },
      authentication: {
        kind: 'session',
        sessionId: '30000000-0000-4000-8000-000000000001',
        csrfDigest: 'a'.repeat(64),
      },
    });
    expect(database.departmentMembership.findUnique).not.toHaveBeenCalled();
  });

  it('rejects a revoked client binding on the next request', async () => {
    const database = createDatabase();
    database.authSession.findUnique.mockResolvedValue({
      id: '30000000-0000-4000-8000-000000000001',
      userId,
      departmentId: department.id,
      csrfDigest: 'a'.repeat(64),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 10_000),
      user: {
        active: true,
        accountType: 'CLIENT',
        authorizationRevision: 1,
      },
    });
    database.customerAccountBinding.findUnique.mockResolvedValue({
      active: false,
      departmentId: department.id,
      customer: {
        id: '40000000-0000-4000-8000-000000000001',
        profileStatus: 'ADMITTED',
      },
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    await expect(auth.resolveSession('token')).resolves.toBeNull();
  });

  it('logs a bound notary into an external-only session', async () => {
    const database = createDatabase();
    const office = {
      id: '50000000-0000-4000-8000-000000000001',
      name: '甲公证处',
      departmentId: department.id,
      status: 'ACTIVE',
    };
    database.transaction.localCredential.findUnique.mockResolvedValue({
      userId,
      username: 'notary.a',
      passwordHash: await hashPassword('correct horse battery staple'),
      user: {
        id: userId,
        displayName: '公证员',
        active: true,
        accountType: 'NOTARY',
        authorizationRevision: 2,
        memberships: [],
        clientBinding: null,
        notaryBinding: {
          active: true,
          departmentId: department.id,
          notaryOffice: office,
        },
      },
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );
    const result = await auth.login(
      { username: 'notary.a', password: 'correct horse battery staple' },
      '127.0.0.1',
    );
    expect(result.view).toMatchObject({
      principalType: 'NOTARY',
      department: null,
      departments: [],
      customer: null,
      notaryOffice: { id: office.id, name: office.name },
    });
    expect(database.transaction.authSession.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ departmentId: department.id }),
    });
  });

  it('rejects a notary session when its office is deactivated', async () => {
    const database = createDatabase();
    database.authSession.findUnique.mockResolvedValue({
      id: '30000000-0000-4000-8000-000000000001',
      userId,
      departmentId: department.id,
      csrfDigest: 'a'.repeat(64),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 10_000),
      user: { active: true, accountType: 'NOTARY', authorizationRevision: 1 },
    });
    database.notaryOfficeAccountBinding.findUnique.mockResolvedValue({
      userId,
      departmentId: department.id,
      active: true,
      notaryOffice: {
        id: '50000000-0000-4000-8000-000000000001',
        departmentId: department.id,
        status: 'INACTIVE',
      },
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );
    await expect(auth.resolveSession('token')).resolves.toBeNull();
    expect(database.departmentMembership.findUnique).not.toHaveBeenCalled();
  });

  it('re-reads the active notary binding on every request', async () => {
    const database = createDatabase();
    const officeId = '50000000-0000-4000-8000-000000000001';
    database.authSession.findUnique.mockResolvedValue({
      id: '30000000-0000-4000-8000-000000000001',
      userId,
      departmentId: department.id,
      csrfDigest: 'a'.repeat(64),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 10_000),
      user: { active: true, accountType: 'NOTARY', authorizationRevision: 3 },
    });
    database.notaryOfficeAccountBinding.findUnique.mockResolvedValue({
      userId,
      departmentId: department.id,
      notaryOfficeId: officeId,
      active: true,
      notaryOffice: {
        id: officeId,
        departmentId: department.id,
        status: 'ACTIVE',
      },
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );
    await expect(auth.resolveSession('token')).resolves.toMatchObject({
      actor: {
        userId,
        departmentId: department.id,
        authorizationRevision: 3,
        notaryOfficeId: officeId,
      },
    });
    expect(database.departmentMembership.findUnique).not.toHaveBeenCalled();
  });

  it('changes own password, revokes other active sessions, and logs the event', async () => {
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    try {
      const database = createDatabase();
      const sessionId = '30000000-0000-4000-8000-000000000001';
      database.authSession.findUnique.mockResolvedValue({
        id: sessionId,
        userId,
        departmentId: department.id,
        csrfDigest: digestToken('csrf-token'),
        revokedAt: null,
        expiresAt: new Date(Date.now() + 10_000),
        user: {
          active: true,
          accountType: 'INTERNAL',
          authorizationRevision: 1,
        },
      });
      database.departmentMembership.findUnique.mockResolvedValue({
        active: true,
      });
      const currentHash = await hashPassword('correct horse battery staple');
      database.localCredential.findUnique.mockResolvedValue({
        passwordHash: currentHash,
      });
      const auth = new AuthService(
        database as never,
        { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
      );

      await auth.changeOwnPassword('token', 'csrf-token', {
        currentPassword: 'correct horse battery staple',
        newPassword: 'new strong battery staple 2026',
      });

      expect(database.transaction.localCredential.update).toHaveBeenCalledWith({
        where: { userId },
        data: {
          passwordHash: expect.stringMatching(/^scrypt\$v2\$/),
          passwordChangedAt: expect.any(Date),
        },
      });
      expect(database.transaction.authSession.updateMany).toHaveBeenCalledWith({
        where: {
          userId,
          revokedAt: null,
          id: { not: sessionId },
        },
        data: { revokedAt: expect.any(Date) },
      });
      expect(logSpy).toHaveBeenCalledWith({ event: 'auth_password_changed' });
    } finally {
      logSpy.mockRestore();
    }
  });

  it('rejects wrong current password with 400 CURRENT_PASSWORD_INVALID', async () => {
    const database = createDatabase();
    database.authSession.findUnique.mockResolvedValue({
      id: '30000000-0000-4000-8000-000000000001',
      userId,
      departmentId: department.id,
      csrfDigest: digestToken('csrf-token'),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 10_000),
      user: { active: true, accountType: 'INTERNAL', authorizationRevision: 1 },
    });
    database.departmentMembership.findUnique.mockResolvedValue({
      active: true,
    });
    database.localCredential.findUnique.mockResolvedValue({
      passwordHash: await hashPassword('correct horse battery staple'),
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    await expect(
      auth.changeOwnPassword('token', 'csrf-token', {
        currentPassword: 'wrong current password 123',
        newPassword: 'new strong battery staple 2026',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(database.transaction.localCredential.update).not.toHaveBeenCalled();
  });

  it('rejects unchanged or too-short new passwords and invalid csrf on password change', async () => {
    const database = createDatabase();
    database.authSession.findUnique.mockResolvedValue({
      id: '30000000-0000-4000-8000-000000000001',
      userId,
      departmentId: department.id,
      csrfDigest: digestToken('csrf-token'),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 10_000),
      user: { active: true, accountType: 'INTERNAL', authorizationRevision: 1 },
    });
    database.departmentMembership.findUnique.mockResolvedValue({
      active: true,
    });
    const auth = new AuthService(
      database as never,
      { getOrThrow: () => 'a'.repeat(64) } as unknown as ConfigService,
    );

    await expect(
      auth.changeOwnPassword('token', 'bad-csrf', {
        currentPassword: 'correct horse battery staple',
        newPassword: 'new strong battery staple 2026',
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      auth.changeOwnPassword('token', 'csrf-token', {
        currentPassword: 'correct horse battery staple',
        newPassword: 'short',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      auth.changeOwnPassword('token', 'csrf-token', {
        currentPassword: 'correct horse battery staple',
        newPassword: 'correct horse battery staple',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
