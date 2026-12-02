import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { AccessControlService } from '../../access-control/access-control.service';
import { ActorContext } from '../../access-control/actor-context';
import { DatabaseService } from '../../database/database.service';
import type { Prisma } from '../../generated/prisma/client';
import {
  MatchCaseDto,
  MatchCaseResponseDto,
  PrepareCaseDefendantsDto,
  PrepareCaseDefendantsResponseDto,
} from './case-match.dto';
import { readCaseSourceAnchor } from './case-entry-source';

@Injectable()
export class CaseMatchService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AccessControlService,
  ) {}

  async prepareDefendants(
    actor: ActorContext,
    caseId: string,
    input: PrepareCaseDefendantsDto,
  ): Promise<PrepareCaseDefendantsResponseDto> {
    if (
      actor.clientCustomerId !== undefined ||
      actor.notaryOfficeId !== undefined
    )
      throw this.forbidden();
    if (
      !Number.isInteger(input.expectedVersion) ||
      input.expectedVersion < 1 ||
      !input.idempotencyKey ||
      input.idempotencyKey.length > 128 ||
      !Array.isArray(input.defendants) ||
      input.defendants.length < 1 ||
      input.defendants.length > 20
    )
      throw this.validation();
    const defendants = input.defendants.map((party) => {
      if (
        !['PERSON', 'ORGANIZATION'].includes(party.kind) ||
        !party.name?.trim() ||
        party.name.trim() !== party.name ||
        party.name.length > 200 ||
        (party.legalRepresentative && party.kind !== 'ORGANIZATION')
      )
        throw this.validation();
      return {
        kind: party.kind,
        name: party.name,
        idNo: party.idNo?.trim() || null,
        phone: party.phone?.trim() || null,
        address: party.address?.trim() || null,
        legalRepresentative: party.legalRepresentative?.trim() || null,
      };
    });
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify({
          caseId,
          expectedVersion: input.expectedVersion,
          defendants,
        }),
      )
      .digest('hex');
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await this.database.$transaction(
          async (tx) => {
            const locked = await tx.$queryRawUnsafe<Array<{ id: string }>>(
              'SELECT "id" FROM "cases" WHERE "id" = $1::uuid AND "department_id" = $2::uuid FOR UPDATE',
              caseId,
              actor.departmentId,
            );
            if (locked.length !== 1) throw this.notFound();
            const record = await tx.case.findFirst({
              where: { id: caseId, departmentId: actor.departmentId },
              select: {
                stage: true,
                version: true,
                departmentId: true,
                responsibleUserId: true,
                responsibleMembership: { select: { teamId: true } },
                defendants: {
                  where: { disabledAt: null },
                  select: { id: true },
                },
                consolidationMembership: { select: { isMain: true } },
              },
            });
            if (!record) throw this.notFound();
            const account = await tx.userAccount.findUnique({
              where: { id: actor.userId },
              select: { accountType: true, active: true },
            });
            if (account?.accountType !== 'INTERNAL' || !account.active)
              throw this.forbidden();
            try {
              await this.access.authorizeCase(
                actor,
                'case.match',
                {
                  departmentId: record.departmentId,
                  responsibleUserId: record.responsibleUserId,
                  ...(record.responsibleMembership.teamId
                    ? { teamId: record.responsibleMembership.teamId }
                    : {}),
                },
                tx,
              );
            } catch (error) {
              if (error instanceof ForbiddenException) throw this.forbidden();
              throw error;
            }
            const prior = await tx.caseDefendantPreparationReceipt.findUnique({
              where: {
                departmentId_actorUserId_idempotencyKey: {
                  departmentId: actor.departmentId,
                  actorUserId: actor.userId,
                  idempotencyKey: input.idempotencyKey,
                },
              },
            });
            if (prior) {
              if (
                prior.caseId !== caseId ||
                prior.requestFingerprint !== fingerprint
              )
                throw this.idempotencyConflict();
              return prior.resultSnapshot as unknown as PrepareCaseDefendantsResponseDto;
            }
            if (
              record.stage !== 'PENDING_MATCH' ||
              record.consolidationMembership?.isMain === false
            )
              throw this.invalidState();
            if (record.defendants.length > 0)
              throw new ConflictException({
                code: 'DEFENDANTS_ALREADY_PREPARED',
                message: '本案已有被告，请刷新后匹配律师',
              });
            if (record.version !== input.expectedVersion)
              throw this.versionConflict();
            // 合并办理组不附加同被告限制（SD-18／SD-27）：各源案被告保持
            // 原归属，组档案只是合并时的确认快照且不可变，这里不做一致性校验。
            await tx.caseDefendant.createMany({
              data: defendants.map((party) => ({
                caseId,
                departmentId: actor.departmentId,
                kind: party.kind,
                name: party.name,
                idNo: party.idNo,
                phone: party.phone,
                address: party.address,
                legalRepresentative: party.legalRepresentative,
              })),
            });
            const updated = await tx.case.updateMany({
              where: {
                id: caseId,
                departmentId: actor.departmentId,
                stage: 'PENDING_MATCH',
                version: input.expectedVersion,
              },
              data: { version: { increment: 1 } },
            });
            if (updated.count !== 1) throw this.versionConflict();
            const result: PrepareCaseDefendantsResponseDto = {
              id: caseId,
              stage: 'PENDING_MATCH',
              version: input.expectedVersion + 1,
              defendantCount: defendants.length,
            };
            await tx.auditEvent.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                internalActorUserId: actor.userId,
                resourceType: 'CASE',
                resourceId: caseId,
                action: 'case.defendants.prepared',
                details: {
                  fromVersion: input.expectedVersion,
                  toVersion: result.version,
                  defendantCount: defendants.length,
                },
              },
            });
            await tx.caseDefendantPreparationReceipt.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                caseId,
                idempotencyKey: input.idempotencyKey,
                requestFingerprint: fingerprint,
                resultSnapshot: {
                  id: result.id,
                  stage: result.stage,
                  version: result.version,
                  defendantCount: result.defendantCount,
                },
              },
            });
            return result;
          },
          { isolationLevel: 'Serializable' },
        );
      } catch (error) {
        if (this.isSerializationConflict(error)) {
          if (attempt < 2) continue;
          throw this.versionConflict();
        }
        if (this.isUnique(error)) throw this.idempotencyConflict();
        throw error;
      }
    }
    throw this.versionConflict();
  }

  async match(
    actor: ActorContext,
    caseId: string,
    input: MatchCaseDto,
  ): Promise<MatchCaseResponseDto> {
    const normalized = this.normalize(input);
    if (
      actor.clientCustomerId !== undefined ||
      actor.notaryOfficeId !== undefined
    )
      throw this.forbidden();
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify({ caseId, ...normalized, idempotencyKey: undefined }),
      )
      .digest('hex');
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await this.database.$transaction(
          async (tx) => {
            const locked = await tx.$queryRawUnsafe<Array<{ id: string }>>(
              'SELECT "id" FROM "cases" WHERE "id" = $1::uuid AND "department_id" = $2::uuid FOR UPDATE',
              caseId,
              actor.departmentId,
            );
            if (locked.length !== 1) throw this.notFound();
            const record = await tx.case.findFirst({
              where: { id: caseId, departmentId: actor.departmentId },
              select: {
                id: true,
                departmentId: true,
                stage: true,
                version: true,
                responsibleUserId: true,
                responsibleMembership: { select: { teamId: true } },
                consolidationMembership: { select: { isMain: true } },
                defendants: {
                  where: { disabledAt: null },
                  orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
                  select: { kind: true, name: true, idNo: true },
                },
              },
            });
            if (record === null) throw this.notFound();
            const account = await tx.userAccount.findUnique({
              where: { id: actor.userId },
              select: { accountType: true, active: true },
            });
            if (account?.accountType !== 'INTERNAL' || !account.active)
              throw this.forbidden();
            try {
              await this.access.authorizeCase(
                actor,
                'case.match',
                {
                  departmentId: record.departmentId,
                  responsibleUserId: record.responsibleUserId,
                  ...(record.responsibleMembership.teamId
                    ? { teamId: record.responsibleMembership.teamId }
                    : {}),
                },
                tx,
              );
            } catch (error) {
              if (error instanceof ForbiddenException) throw this.forbidden();
              throw error;
            }
            const prior = await tx.caseMatchReceipt.findUnique({
              where: {
                departmentId_actorUserId_idempotencyKey: {
                  departmentId: actor.departmentId,
                  actorUserId: actor.userId,
                  idempotencyKey: normalized.idempotencyKey,
                },
              },
            });
            if (prior !== null) {
              if (
                prior.caseId !== caseId ||
                prior.requestFingerprint !== fingerprint
              )
                throw this.idempotencyConflict();
              const snapshot =
                prior.resultSnapshot as Partial<MatchCaseResponseDto>;
              if (
                snapshot.id !== caseId ||
                snapshot.stage !== 'WAITING_COMPLAINT' ||
                !Number.isInteger(snapshot.version) ||
                typeof snapshot.matchedAt !== 'string' ||
                (typeof snapshot.matchedOn !== 'string' &&
                  !(
                    snapshot.matchedOn === undefined &&
                    normalized.matchedOn === undefined
                  ))
              )
                throw this.corruptReceipt();
              return {
                ...snapshot,
                matchedOn: snapshot.matchedOn ?? null,
              } as MatchCaseResponseDto;
            }
            if (normalized.matchedOn === undefined) throw this.validation();
            if (
              normalized.lawyerAccountId === undefined &&
              normalized.lawyerProfileId === undefined
            )
              throw this.validation();
            if (record.stage !== 'PENDING_MATCH') throw this.invalidState();
            if (record.consolidationMembership?.isMain === false)
              throw this.invalidState();
            if (record.defendants.length === 0)
              throw new ConflictException({
                code: 'DEFENDANTS_NOT_PREPARED',
                message: '请先补充被告，再匹配律师',
              });
            if (
              record.defendants.length !== normalized.defendants.length ||
              record.defendants.some(
                (party, index) =>
                  party.kind !== normalized.defendants[index].kind ||
                  party.name !== normalized.defendants[index].name ||
                  party.idNo !== (normalized.defendants[index].idNo ?? null),
              )
            )
              throw this.validation();
            // 合并办理组不附加同被告限制（SD-18／SD-27）：组档案只是合并时的
            // 确认快照且不可变，主案匹配按本案实际被告进行，不再与快照比对。
            const anchor = await readCaseSourceAnchor(
              tx,
              caseId,
              actor.departmentId,
            );
            if (
              anchor.kind === 'EXTERNAL_ENTRY' &&
              (anchor.initialStage !== 'PENDING_MATCH' ||
                normalized.matchedOn! < anchor.stageReachedOn)
            )
              throw this.invalidState();
            if (record.version !== normalized.expectedVersion)
              throw this.versionConflict();
            // 当前主办只看未结束的承办关系：已结束的历史指派不构成冲突。
            const assignments = await tx.caseLawyerAssignment.findMany({
              where: {
                caseId,
                departmentId: actor.departmentId,
                endedAt: null,
              },
              select: {
                id: true,
                role: true,
                endedAt: true,
                lawyerId: true,
                lawyer: {
                  select: { departmentId: true, status: true },
                },
              },
            });
            const active = assignments.filter(
              (assignment) => assignment.endedAt === null,
            );
            if (
              active.length > 1 ||
              active.some(
                (assignment) =>
                  assignment.role !== 'PRIMARY' ||
                  assignment.lawyer.departmentId !== actor.departmentId ||
                  assignment.lawyer.status !== 'ACTIVE',
              )
            )
              throw this.invalidState();
            const assigned = active[0];
            // 承办主体是律师档案；账号只决定线上办理，无账号律师同样可匹配。
            const target = await this.resolveMatchLawyer(
              tx,
              actor.departmentId,
              normalized.lawyerProfileId,
              normalized.lawyerAccountId,
            );
            const reassignedFromLawyerId =
              assigned && assigned.lawyerId !== target.profileId
                ? assigned.lawyerId
                : null;
            const matchedAt = new Date();
            if (assigned && assigned.lawyerId !== target.profileId) {
              await tx.caseLawyerAssignment.update({
                where: { id: assigned.id },
                data: { endedAt: matchedAt },
              });
            }
            const changed = await tx.case.updateMany({
              where: {
                id: caseId,
                departmentId: actor.departmentId,
                stage: 'PENDING_MATCH',
                version: normalized.expectedVersion,
              },
              data: {
                stage: 'WAITING_COMPLAINT',
                version: { increment: 1 },
                matchedAt,
                matchedOn: new Date(`${normalized.matchedOn}T00:00:00.000Z`),
              },
            });
            if (changed.count !== 1) throw this.versionConflict();
            const lawyer = { id: target.profileId };
            // 结算约定随匹配一起落库；全风险的基础费固定为 0（数据库约束同款）。
            const settlementMode = normalized.settlementMode ?? null;
            if (
              settlementMode !== null &&
              normalized.splitPercent === undefined
            )
              throw this.validation();
            if (
              settlementMode === 'FULL_RISK' &&
              normalized.baseFee !== undefined &&
              Number(normalized.baseFee) !== 0
            )
              throw this.validation();
            if (!assigned || reassignedFromLawyerId !== null)
              await tx.caseLawyerAssignment.create({
                data: {
                  caseId,
                  departmentId: actor.departmentId,
                  lawyerId: lawyer.id,
                  role: 'PRIMARY',
                  settlementMode,
                  baseFee:
                    settlementMode === null
                      ? null
                      : settlementMode === 'FULL_RISK'
                        ? '0'
                        : (normalized.baseFee ?? '0'),
                  splitPercent:
                    settlementMode === null
                      ? null
                      : (normalized.splitPercent ?? null),
                  startedAt: matchedAt,
                },
              });
            const result: MatchCaseResponseDto = {
              id: caseId,
              stage: 'WAITING_COMPLAINT',
              version: normalized.expectedVersion + 1,
              matchedAt: matchedAt.toISOString(),
              matchedOn: normalized.matchedOn,
            };
            await tx.auditEvent.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                internalActorUserId: actor.userId,
                resourceType: 'CASE',
                resourceId: caseId,
                action: 'case.match.succeeded',
                details: {
                  fromVersion: normalized.expectedVersion,
                  toVersion: result.version,
                  defendantCount: normalized.defendants.length,
                  lawyerProfileId: lawyer.id,
                  ...(reassignedFromLawyerId !== null
                    ? { previousLawyerId: reassignedFromLawyerId }
                    : {}),
                  matchedOn: normalized.matchedOn,
                },
              },
            });
            await tx.caseMatchReceipt.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                caseId,
                idempotencyKey: normalized.idempotencyKey,
                requestFingerprint: fingerprint,
                resultSnapshot: {
                  id: result.id,
                  stage: result.stage,
                  version: result.version,
                  matchedAt: result.matchedAt,
                  matchedOn: result.matchedOn,
                },
              },
            });
            return result;
          },
          { isolationLevel: 'Serializable' },
        );
      } catch (error) {
        if (this.isSerializationConflict(error)) {
          if (attempt < 2) continue;
          throw this.versionConflict();
        }
        if (this.isUnique(error)) throw this.idempotencyConflict();
        throw error;
      }
    }
    throw this.versionConflict();
  }

  /** 匹配同样以档案为主体：无账号律师可以匹配，账号只用于线上办理。 */
  private async resolveMatchLawyer(
    tx: Prisma.TransactionClient,
    departmentId: string,
    profileId: string | undefined,
    accountId: string | undefined,
  ) {
    if (profileId) {
      await tx.$queryRawUnsafe(
        'SELECT "id" FROM "lawyer_profiles" WHERE "id" = $1::uuid AND "department_id" = $2::uuid FOR SHARE',
        profileId,
        departmentId,
      );
      const profile = await tx.lawyerProfile.findFirst({
        where: { id: profileId, departmentId, status: 'ACTIVE' },
        select: {
          id: true,
          accountBinding: {
            select: {
              userId: true,
              active: true,
              user: { select: { active: true, accountType: true } },
            },
          },
        },
      });
      if (profile === null) throw this.forbidden();
      const binding = profile.accountBinding;
      const accountUserId =
        binding &&
        binding.active &&
        binding.user.active &&
        binding.user.accountType === 'LAWYER'
          ? binding.userId
          : null;
      if (accountId && accountUserId !== accountId) throw this.forbidden();
      return { profileId: profile.id, accountUserId };
    }
    // 旧调用方只给账号：沿用原规则，取最早的有效绑定档案。
    const binding = await tx.lawyerAccountBinding.findFirst({
      where: {
        userId: accountId,
        departmentId,
        active: true,
        user: {
          accountType: 'LAWYER',
          active: true,
          localCredential: { isNot: null },
        },
        profile: { status: 'ACTIVE' },
      },
      select: { profileId: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (binding === null) throw this.forbidden();
    return { profileId: binding.profileId, accountUserId: accountId ?? null };
  }
  private normalize(input: MatchCaseDto): MatchCaseDto {
    const clean = (
      value: unknown,
      max: number,
      required: boolean,
    ): string | undefined => {
      if (value === undefined && !required) return undefined;
      if (
        typeof value !== 'string' ||
        value.trim() !== value ||
        value.length > max ||
        (required && value.length === 0) ||
        (!required && value.length === 0)
      )
        throw this.validation();
      return value;
    };
    if (
      !Number.isInteger(input.expectedVersion) ||
      input.expectedVersion < 1 ||
      !Array.isArray(input.defendants) ||
      input.defendants.length < 1 ||
      input.defendants.length > 20
    )
      throw this.validation();
    const idempotencyKey = clean(input.idempotencyKey, 128, true)!;
    const matchedOn = clean(input.matchedOn, 10, false);
    if (matchedOn !== undefined) {
      const parsedDate = new Date(`${matchedOn}T00:00:00.000Z`);
      if (
        !/^\d{4}-\d{2}-\d{2}$/u.test(matchedOn) ||
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== matchedOn ||
        matchedOn > this.todayShanghai()
      )
        throw this.validation();
    }
    const defendants = input.defendants.map((party) => {
      if (
        party === null ||
        typeof party !== 'object' ||
        !['PERSON', 'ORGANIZATION'].includes(party.kind)
      )
        throw this.validation();
      return {
        kind: party.kind,
        name: clean(party.name, 200, true)!,
        idNo: clean(party.idNo, 100, false),
        phone: clean(party.phone, 100, false),
        address: clean(party.address, 500, false),
        legalRepresentative: clean(party.legalRepresentative, 200, false),
      };
    });
    if (
      input.lawyerAccountId !== undefined &&
      (input.lawyer !== undefined ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
          input.lawyerAccountId,
        ))
    )
      throw this.validation();
    if (
      input.lawyerAccountId === undefined &&
      input.lawyerProfileId === undefined &&
      input.lawyer === undefined
    )
      throw this.validation();
    const lawyer =
      input.lawyer === undefined
        ? undefined
        : {
            fullName: clean(input.lawyer.fullName, 200, true)!,
            lawFirm: clean(input.lawyer.lawFirm, 200, false),
            phone: clean(input.lawyer.phone, 100, false),
          };
    return {
      expectedVersion: input.expectedVersion,
      idempotencyKey,
      matchedOn,
      defendants,
      lawyer,
      lawyerAccountId: input.lawyerAccountId,
      lawyerProfileId: input.lawyerProfileId,
      // 匹配可同时登记律师结算约定，不能在这一步丢掉。
      settlementMode: input.settlementMode,
      baseFee: input.baseFee,
      splitPercent: input.splitPercent,
    };
  }
  private todayShanghai(): string {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const value = (type: string) =>
      parts.find((part) => part.type === type)!.value;
    return `${value('year')}-${value('month')}-${value('day')}`;
  }
  private validation() {
    return new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: '案件匹配参数无效',
    });
  }
  private forbidden() {
    return new ForbiddenException({
      code: 'ACTION_FORBIDDEN',
      message: '无权匹配案件',
    });
  }
  private notFound() {
    return new NotFoundException({
      code: 'RESOURCE_NOT_FOUND',
      message: '案件不存在或不可访问',
    });
  }
  private invalidState() {
    return new ConflictException({
      code: 'INVALID_STATE',
      message: '案件当前不能匹配',
    });
  }
  private versionConflict() {
    return new ConflictException({
      code: 'VERSION_CONFLICT',
      message: '案件状态或版本已变化',
    });
  }
  private idempotencyConflict() {
    return new ConflictException({
      code: 'IDEMPOTENCY_CONFLICT',
      message: '幂等键已用于不同案件匹配请求',
    });
  }
  private corruptReceipt() {
    return new InternalServerErrorException({
      code: 'RECEIPT_CORRUPT',
      message: '案件匹配回执不可用',
    });
  }
  private isUnique(error: unknown): boolean {
    return (
      error !== null &&
      typeof error === 'object' &&
      ((error as { code?: unknown }).code === 'P2002' ||
        this.isUnique((error as { cause?: unknown }).cause))
    );
  }
  private isSerializationConflict(error: unknown): boolean {
    if (error === null || typeof error !== 'object') return false;
    const value = error as {
      code?: unknown;
      cause?: unknown;
      meta?: {
        driverAdapterError?: {
          cause?: { originalCode?: unknown; sqlState?: unknown };
        };
      };
    };
    return (
      value.code === 'P2034' ||
      value.code === '40001' ||
      value.meta?.driverAdapterError?.cause?.originalCode === '40001' ||
      value.meta?.driverAdapterError?.cause?.sqlState === '40001' ||
      this.isSerializationConflict(value.cause)
    );
  }
}
