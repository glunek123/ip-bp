import { isEarlyClosureSourceStage } from './case-early-closure.dto';
import { readCaseSourceAnchor } from './case-entry-source';
import { assertExecutionSourceChain } from './case-execution-source';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccessControlService } from '../../access-control/access-control.service';
import { ActorContext } from '../../access-control/actor-context';
import { DatabaseService } from '../../database/database.service';
import { Prisma } from '../../generated/prisma/client';
import { MaterialService } from '../materials';
import { LitigationRefundsService } from './litigation-refunds.service';
import {
  executionFeedbackReadSelect,
  executionSupplementReadSelect,
  projectExecutionFilingFollowups,
} from './case-execution-filing-followup-read';
import {
  caseKnownCourtId,
  caseListDisplay,
  caseListDisplaySelect,
} from './case-list-display-read';
import {
  caseListOrderBy,
  caseListDepartmentTextWhere,
  caseListMembershipWhere,
  CaseListTextQuery,
} from './case-list-query';
import {
  projectSectionRecord,
  sectionRecordCorrectionSelect,
  sectionRecordFiles,
} from './case-section-record-edit-read';

/** 外部转入来源快照：缺键按 null 补齐，保持前端契约的 9 字段形状。 */
function normalizeExternalKnown(raw: unknown): Record<string, unknown> {
  const src =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const list = src.infringementTypes;
  return {
    courtId: src.courtId ?? null,
    courtCaseNo: src.courtCaseNo ?? null,
    acceptedOn: src.acceptedOn ?? null,
    secondInstanceAcceptedOn: src.secondInstanceAcceptedOn ?? null,
    platform: src.platform ?? null,
    shopName: src.shopName ?? null,
    shopExternalId: src.shopExternalId ?? null,
    caseType: src.caseType ?? null,
    infringementTypes: Array.isArray(list) && list.length > 0 ? list : null,
  };
}

const isoDate = (value: Date) => value.toISOString().slice(0, 10);

@Injectable()
export class CaseReadService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AccessControlService,
    private readonly materials: MaterialService,
    private readonly refunds: LitigationRefundsService,
  ) {}

  private async canDepartmentAction(
    actor: ActorContext,
    action:
      'case.closure.record' | 'case.archive' | 'case.closure.settlement.update',
  ): Promise<boolean> {
    try {
      await this.access.authorizeDepartmentProxyAction(actor, action, {
        departmentId: actor.departmentId,
      });
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) return false;
      throw error;
    }
  }

  private async hasPaymentHistory(
    actor: ActorContext,
    caseId: string,
  ): Promise<boolean> {
    const versions = await this.database.caseClosurePaymentVersion.findMany({
      where: { caseId, departmentId: actor.departmentId },
      select: { id: true },
      take: 1,
    });
    return versions.length > 0;
  }

  private async hasActivePayment(
    actor: ActorContext,
    caseId: string,
  ): Promise<boolean> {
    const versions = await this.database.caseClosurePaymentVersion.findMany({
      where: { caseId, departmentId: actor.departmentId },
      select: { paymentId: true, revision: true, state: true },
      orderBy: { revision: 'desc' },
    });
    const seen = new Set<string>();
    for (const version of versions) {
      if (seen.has(version.paymentId)) continue;
      seen.add(version.paymentId);
      if (version.state === 'ACTIVE') return true;
    }
    return false;
  }

  private async scope(actor: ActorContext): Promise<'INTERNAL' | 'LAWYER'> {
    if (
      actor.notaryOfficeId !== undefined ||
      actor.clientCustomerId !== undefined
    )
      throw this.forbidden();
    const account = await this.database.userAccount.findUnique({
      where: { id: actor.userId },
      select: { accountType: true, active: true },
    });
    if (!account?.active) throw this.forbidden();
    if (account.accountType === 'LAWYER') {
      if (actor.lawyerAccountId !== actor.userId) throw this.forbidden();
      const binding = await this.database.lawyerAccountBinding.findFirst({
        where: {
          userId: actor.userId,
          departmentId: actor.departmentId,
          active: true,
        },
        select: { id: true },
      });
      if (binding === null) throw this.forbidden();
      return 'LAWYER';
    }
    if (
      account.accountType !== 'INTERNAL' ||
      actor.lawyerAccountId !== undefined
    )
      throw this.forbidden();
    try {
      await this.access.authorizeDepartmentAction(actor, 'case.read');
    } catch (error) {
      if (error instanceof ForbiddenException) throw this.forbidden();
      throw error;
    }
    return 'INTERNAL';
  }

  private lawyerWhere(actor: ActorContext): Prisma.CaseWhereInput {
    return {
      lawyers: {
        some: {
          role: 'PRIMARY',
          endedAt: null,
          lawyer: {
            accountBinding: {
              is: {
                userId: actor.userId,
                departmentId: actor.departmentId,
                active: true,
                user: { active: true, accountType: 'LAWYER' },
              },
            },
          },
        },
      },
    };
  }

  async list(
    actor: ActorContext,
    page: number,
    pageSize: number,
    view: 'mine' | 'department' = 'department',
    stage?:
      | 'PENDING_MATCH'
      | 'WAITING_COMPLAINT'
      | 'WAITING_COMPLAINT_CONFIRMATION'
      | 'WAITING_COMPLAINT_STAMP'
      | 'WAITING_FILING'
      | 'WAITING_FORMAL_ACCEPTANCE'
      | 'WAITING_HEARING'
      | 'WAITING_JUDGMENT'
      | 'SECOND_INSTANCE'
      | 'WAITING_EXECUTION_DOCUMENTS'
      | 'WAITING_EXECUTION_CONFIRMATION'
      | 'WAITING_EXECUTION_STAMP'
      | 'WAITING_EXECUTION_FILING'
      | 'EXECUTING'
      | 'WAITING_ARCHIVE'
      | 'ARCHIVED',
    stageGroup?: 'COMPLAINT_PREPARATION' | 'EXECUTION_PREPARATION',
    query: CaseListTextQuery = {},
  ) {
    if (stage !== undefined && stageGroup !== undefined)
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '阶段与阶段组不能同时筛选',
      });
    const principal = await this.scope(actor);
    if (
      principal === 'LAWYER' &&
      Object.values(query).some((value) => value !== undefined)
    )
      throw this.forbidden();
    const baseWhere: Prisma.CaseWhereInput = {
      departmentId: actor.departmentId,
      ...caseListMembershipWhere(),
      ...(principal === 'LAWYER'
        ? this.lawyerWhere(actor)
        : view === 'mine'
          ? { responsibleUserId: actor.userId }
          : {}),
    };
    const textWhere = await caseListDepartmentTextWhere(
      this.database,
      actor.departmentId,
      query,
    );
    const filteredBaseWhere: Prisma.CaseWhereInput =
      Object.keys(textWhere).length === 0
        ? baseWhere
        : { ...baseWhere, ...textWhere };
    const where: Prisma.CaseWhereInput = {
      ...filteredBaseWhere,
      ...(stage
        ? { stage }
        : stageGroup === 'COMPLAINT_PREPARATION'
          ? {
              stage: {
                in: [
                  'WAITING_COMPLAINT',
                  'WAITING_COMPLAINT_CONFIRMATION',
                  'WAITING_COMPLAINT_STAMP',
                ],
              },
            }
          : stageGroup === 'EXECUTION_PREPARATION'
            ? {
                stage: {
                  in: [
                    'WAITING_EXECUTION_DOCUMENTS',
                    'WAITING_EXECUTION_CONFIRMATION',
                    'WAITING_EXECUTION_STAMP',
                  ],
                },
              }
            : {}),
    };
    const [items, total, grouped] = await Promise.all([
      this.database.case.findMany({
        where,
        orderBy: caseListOrderBy(query),
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          businessNo: true,
          stage: true,
          version: true,
          currentHearingAdvanceId: true,
          currentJudgmentId: true,
          currentJudgmentNextStepId: true,
          currentJudgmentNextStep: {
            select: {
              id: true,
              trialRoundId: true,
              judgmentId: true,
              next: true,
            },
          },
          currentTrialRoundId: true,
          trialRounds: {
            select: {
              id: true,
              sequence: true,
              origin: true,
              externalEntryId: true,
              sourceResultId: true,
              revokedAt: true,
            },
          },
          currentSecondInstanceResultId: true,
          currentExecutionSubmissionId: true,
          executionConfirmation: { select: { id: true } },
          executionMailing: { select: { id: true } },
          executionFiling: { select: { id: true, toVersion: true } },
          executionFinish: { select: { id: true, toVersion: true } },
          archive: {
            select: {
              id: true,
              currentVersion: { select: { id: true, toVersion: true } },
            },
          },
          earlyArchive: { select: { id: true } },
          earlyClosure: { select: { id: true } },
          closure: {
            select: {
              id: true,
              currentVersion: { select: { id: true, toVersion: true } },
            },
          },
          currentSecondInstanceResult: {
            select: {
              id: true,
              result: true,
              trialRoundId: true,
              choiceId: true,
              revocation: { select: { id: true } },
              childRound: {
                select: {
                  id: true,
                  revokedAt: true,
                  _count: {
                    select: {
                      acceptances: true,
                      hearings: true,
                      advances: true,
                      judgments: true,
                      choices: true,
                    },
                  },
                },
              },
            },
          },
          secondInstanceProgresses: { select: { choiceId: true } },
          secondInstanceResults: { select: { choiceId: true } },
          secondInstanceAcceptanceChanges: { select: { choiceId: true } },
          createdAt: true,
          responsibleUserId: true,
          owner: { select: { id: true, displayName: true } },
          responsibleMembership: { select: { teamId: true } },
          consolidationMembership: { select: { isMain: true } },
          consolidationAsMain: { select: { id: true } },
          sourceLead: { select: { id: true, businessNo: true } },
          sourceNotaryMatter: { select: { id: true, businessNo: true } },
          externalEntry: {
            select: {
              id: true,
              entryKind: true,
              initialStage: true,
              stageReachedOn: true,
              source: true,
              reason: true,
              recordedAt: true,
              recordedByUserId: true,
              known: true,
            },
          },
        },
      }),
      this.database.case.count({ where }),
      this.database.case.groupBy({
        by: ['stage'],
        where: filteredBaseWhere,
        _count: { _all: true },
      }),
    ]);
    const displayRecords =
      principal === 'INTERNAL' && items.length > 0
        ? await this.database.case.findMany({
            // 只按「已授权的 id + 部门」补读显示字段。沿用主查询的 where 会把
            // 阶段/筛选条件带进来：两次查询之间案件推进阶段，这一行就取不到，
            // 下游会把整页判成 404，而不是只影响那一行。
            where: {
              id: { in: items.map((item) => item.id) },
              departmentId: actor.departmentId,
            },
            select: caseListDisplaySelect,
          })
        : [];
    const knownCourtIds = [
      ...new Set(
        displayRecords.flatMap((item) => {
          const courtId = caseKnownCourtId(item);
          return courtId === null ? [] : [courtId];
        }),
      ),
    ];
    const knownCourts =
      knownCourtIds.length === 0
        ? []
        : await this.database.filingCourt.findMany({
            where: {
              departmentId: actor.departmentId,
              id: { in: knownCourtIds },
            },
            select: { id: true, name: true },
          });
    const knownCourtMap = new Map(
      knownCourts.map((court) => [court.id, court]),
    );
    const displays = new Map(
      displayRecords.map((item) => [
        item.id,
        caseListDisplay(
          item,
          knownCourtMap.get(caseKnownCourtId(item) ?? '') ?? null,
        ),
      ]),
    );
    const proofCandidates = await Promise.all(
      items.map(async (item) =>
        principal === 'INTERNAL' &&
        (item.responsibleUserId === actor.userId ||
          (await this.canDepartmentAction(
            actor,
            'case.closure.settlement.update',
          ))) &&
        ['WAITING_ARCHIVE', 'ARCHIVED'].includes(item.stage) &&
        !!item.closure?.currentVersion?.id &&
        (await this.access.canAuthorizeCase(actor, 'case.read', {
          departmentId: actor.departmentId,
          responsibleUserId: item.responsibleUserId,
          ...(item.responsibleMembership.teamId
            ? { teamId: item.responsibleMembership.teamId }
            : {}),
        }))
          ? item.id
          : null,
      ),
    );
    const candidateIds = proofCandidates.filter((id) => id !== null);
    const casesWithActivePayment = new Set<string>();
    const casesWithPaymentHistory = new Set<string>();
    if (candidateIds.length > 0) {
      const versions = await this.database.caseClosurePaymentVersion.findMany({
        where: {
          caseId: { in: candidateIds },
          departmentId: actor.departmentId,
        },
        select: { caseId: true, paymentId: true, revision: true, state: true },
        orderBy: { revision: 'desc' },
      });
      const seen = new Map<string, Set<string>>();
      for (const version of versions) {
        casesWithPaymentHistory.add(version.caseId);
        const payments = seen.get(version.caseId) ?? new Set<string>();
        if (payments.has(version.paymentId)) continue;
        payments.add(version.paymentId);
        seen.set(version.caseId, payments);
        if (version.state === 'ACTIVE')
          casesWithActivePayment.add(version.caseId);
      }
    }
    return {
      items: await Promise.all(
        items.map(async (item) => ({
          id: item.id,
          businessNo: item.businessNo,
          stage: item.stage,
          version: item.version,
          ...(principal === 'LAWYER'
            ? {}
            : {
                displaySummary:
                  displays.get(item.id) ??
                  (() => {
                    throw new NotFoundException({
                      code: 'CASE_NOT_FOUND',
                      message: '案件不存在',
                    });
                  })(),
                owner: item.owner,
                sourceLead: item.sourceLead,
                sourceNotaryMatter: item.sourceNotaryMatter,
                origin:
                  item.externalEntry === null
                    ? { kind: 'NOTARY' as const }
                    : {
                        kind: 'EXTERNAL_ENTRY' as const,
                        entryId: item.externalEntry.id,
                        entryKind: item.externalEntry.entryKind,
                        initialStage: item.externalEntry.initialStage,
                        stageReachedOn: item.externalEntry.stageReachedOn
                          .toISOString()
                          .slice(0, 10),
                        source: item.externalEntry.source,
                        reason: item.externalEntry.reason,
                        recordedAt: item.externalEntry.recordedAt.toISOString(),
                        recordedByUserId: item.externalEntry.recordedByUserId,
                        known: normalizeExternalKnown(item.externalEntry.known),
                      },
              }),
          canMatch:
            principal === 'INTERNAL' &&
            item.stage === 'PENDING_MATCH' &&
            item.consolidationMembership?.isMain !== false &&
            (await this.access.canAuthorizeCase(actor, 'case.match', {
              departmentId: actor.departmentId,
              responsibleUserId: item.responsibleUserId,
              ...(item.responsibleMembership.teamId
                ? { teamId: item.responsibleMembership.teamId }
                : {}),
            })),
          canConsolidate:
            principal === 'INTERNAL' &&
            item.stage === 'PENDING_MATCH' &&
            item.responsibleUserId === actor.userId &&
            item.consolidationMembership === null &&
            item.consolidationAsMain === null &&
            (await this.access.canAuthorizeCase(actor, 'case.consolidate', {
              departmentId: actor.departmentId,
              responsibleUserId: item.responsibleUserId,
              ...(item.responsibleMembership.teamId
                ? { teamId: item.responsibleMembership.teamId }
                : {}),
            })),
          canSubmitComplaint:
            item.stage === 'WAITING_COMPLAINT' &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.complaint.submit',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canConfirmComplaint:
            item.stage === 'WAITING_COMPLAINT_CONFIRMATION' &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.complaint.confirm',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canMailComplaint:
            item.stage === 'WAITING_COMPLAINT_STAMP' &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.complaint.mail',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canSubmitFiling:
            item.stage === 'WAITING_FILING' &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(actor, 'case.filing.submit', {
                departmentId: actor.departmentId,
                responsibleUserId: item.responsibleUserId,
                ...(item.responsibleMembership.teamId
                  ? { teamId: item.responsibleMembership.teamId }
                  : {}),
              }))),
          canRegisterAcceptance:
            item.stage === 'WAITING_FORMAL_ACCEPTANCE' &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.acceptance.register',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canUploadAcceptanceMaterials:
            (item.stage === 'WAITING_FORMAL_ACCEPTANCE' ||
              item.stage === 'WAITING_HEARING') &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.acceptance.register',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canScheduleHearing:
            item.stage === 'WAITING_HEARING' &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.hearing.schedule',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canCorrectHearing:
            principal === 'INTERNAL' &&
            item.stage === 'WAITING_JUDGMENT' &&
            item.currentHearingAdvanceId !== null &&
            item.currentJudgmentId === null &&
            (await this.access.canAuthorizeCase(actor, 'case.hearing.correct', {
              departmentId: actor.departmentId,
              responsibleUserId: item.responsibleUserId,
              ...(item.responsibleMembership.teamId
                ? { teamId: item.responsibleMembership.teamId }
                : {}),
            })),
          canRegisterJudgment:
            item.stage === 'WAITING_JUDGMENT' &&
            item.currentJudgmentId === null &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.judgment.register',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canCorrectJudgment:
            principal === 'INTERNAL' &&
            item.stage === 'WAITING_JUDGMENT' &&
            item.currentJudgmentId !== null &&
            item.currentJudgmentNextStepId === null &&
            (await this.access.canAuthorizeCase(
              actor,
              'case.judgment.correct',
              {
                departmentId: actor.departmentId,
                responsibleUserId: item.responsibleUserId,
                ...(item.responsibleMembership.teamId
                  ? { teamId: item.responsibleMembership.teamId }
                  : {}),
              },
            )),
          canChooseJudgmentNextStep:
            item.stage === 'WAITING_JUDGMENT' &&
            item.currentJudgmentId !== null &&
            item.currentJudgmentNextStepId === null &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.judgment.next_step',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canRevokeJudgmentNextStep:
            principal === 'INTERNAL' &&
            (item.stage === 'SECOND_INSTANCE' ||
              item.stage === 'WAITING_EXECUTION_DOCUMENTS') &&
            item.currentJudgmentNextStepId !== null &&
            item.currentJudgmentNextStep?.next ===
              (item.stage === 'SECOND_INSTANCE' ? 'APPEAL' : 'EXECUTION') &&
            (item.currentJudgmentNextStep.next !== 'APPEAL' ||
              (!item.secondInstanceProgresses.some(
                (progress) =>
                  progress.choiceId === item.currentJudgmentNextStepId,
              ) &&
                !item.secondInstanceResults.some(
                  (result) =>
                    result.choiceId === item.currentJudgmentNextStepId,
                ) &&
                !(item.secondInstanceAcceptanceChanges ?? []).some(
                  (change) =>
                    change.choiceId === item.currentJudgmentNextStepId,
                ))) &&
            (await this.access.canAuthorizeCase(
              actor,
              'case.judgment.next_step.revoke',
              {
                departmentId: actor.departmentId,
                responsibleUserId: item.responsibleUserId,
                ...(item.responsibleMembership.teamId
                  ? { teamId: item.responsibleMembership.teamId }
                  : {}),
              },
            )),
          canSaveSecondInstance:
            item.stage === 'SECOND_INSTANCE' &&
            item.currentTrialRoundId !== null &&
            ((item.externalEntry?.initialStage === 'SECOND_INSTANCE' &&
              item.currentJudgmentNextStepId === null) ||
              (item.currentJudgmentNextStepId !== null &&
                item.currentJudgmentNextStep?.next === 'APPEAL' &&
                item.currentJudgmentNextStep.trialRoundId ===
                  item.currentTrialRoundId &&
                item.currentJudgmentNextStep.judgmentId ===
                  item.currentJudgmentId)) &&
            item.currentSecondInstanceResultId === null &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.second_instance.save',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canRegisterSecondInstanceResult:
            item.stage === 'SECOND_INSTANCE' &&
            item.currentTrialRoundId !== null &&
            ((item.externalEntry?.initialStage === 'SECOND_INSTANCE' &&
              item.currentJudgmentNextStepId === null) ||
              (item.currentJudgmentNextStepId !== null &&
                item.currentJudgmentNextStep?.next === 'APPEAL' &&
                item.currentJudgmentNextStep.trialRoundId ===
                  item.currentTrialRoundId &&
                item.currentJudgmentNextStep.judgmentId ===
                  item.currentJudgmentId)) &&
            item.currentSecondInstanceResultId === null &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.second_instance.result',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canRevokeSecondInstanceResult:
            principal === 'INTERNAL' &&
            item.currentSecondInstanceResultId !== null &&
            item.currentSecondInstanceResult?.id ===
              item.currentSecondInstanceResultId &&
            item.currentSecondInstanceResult.revocation === null &&
            (item.currentSecondInstanceResult.result === 'REMAND'
              ? item.stage === 'WAITING_FORMAL_ACCEPTANCE' &&
                item.currentSecondInstanceResult.childRound?.id ===
                  item.currentTrialRoundId &&
                item.currentSecondInstanceResult.childRound.revokedAt ===
                  null &&
                Object.values(
                  item.currentSecondInstanceResult.childRound._count,
                ).every((count) => count === 0)
              : item.stage === 'WAITING_EXECUTION_DOCUMENTS') &&
            (await this.access.canAuthorizeCase(
              actor,
              'case.second_instance.result.revoke',
              {
                departmentId: actor.departmentId,
                responsibleUserId: item.responsibleUserId,
                ...(item.responsibleMembership.teamId
                  ? { teamId: item.responsibleMembership.teamId }
                  : {}),
              },
            )),
          canSubmitExecution:
            (item.stage === 'WAITING_EXECUTION_DOCUMENTS' ||
              item.stage === 'WAITING_EXECUTION_CONFIRMATION') &&
            item.currentTrialRoundId !== null &&
            ((item.externalEntry?.initialStage ===
              'WAITING_EXECUTION_DOCUMENTS' &&
              item.currentJudgmentNextStepId === null &&
              item.currentSecondInstanceResultId === null) ||
              (item.externalEntry?.initialStage === 'SECOND_INSTANCE' &&
                item.currentJudgmentNextStepId === null &&
                item.currentSecondInstanceResult?.id ===
                  item.currentSecondInstanceResultId &&
                item.currentSecondInstanceResult?.choiceId === null &&
                item.currentSecondInstanceResult?.trialRoundId ===
                  item.currentTrialRoundId &&
                (item.currentSecondInstanceResult?.result === 'CHANGE' ||
                  item.currentSecondInstanceResult?.result === 'AFFIRM') &&
                item.currentSecondInstanceResult?.revocation === null) ||
              (item.currentJudgmentNextStepId !== null &&
                item.currentJudgmentNextStep?.trialRoundId ===
                  item.currentTrialRoundId &&
                (item.currentJudgmentNextStep.next === 'EXECUTION'
                  ? item.currentSecondInstanceResultId === null
                  : item.currentJudgmentNextStep.next === 'APPEAL' &&
                    item.currentSecondInstanceResult?.id ===
                      item.currentSecondInstanceResultId &&
                    item.currentSecondInstanceResult?.choiceId ===
                      item.currentJudgmentNextStepId &&
                    item.currentSecondInstanceResult?.trialRoundId ===
                      item.currentTrialRoundId &&
                    (item.currentSecondInstanceResult?.result === 'CHANGE' ||
                      item.currentSecondInstanceResult?.result === 'AFFIRM') &&
                    item.currentSecondInstanceResult?.revocation === null))) &&
            (item.stage === 'WAITING_EXECUTION_DOCUMENTS'
              ? item.currentExecutionSubmissionId === null
              : item.currentExecutionSubmissionId !== null) &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.execution.submit',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canUploadDirectExecutionMaterials:
            item.stage === 'WAITING_EXECUTION_CONFIRMATION' &&
            item.externalEntry?.initialStage ===
              'WAITING_EXECUTION_CONFIRMATION' &&
            item.currentTrialRoundId !== null &&
            item.trialRounds.some(
              (round) =>
                round.id === item.currentTrialRoundId &&
                round.sequence === 1 &&
                round.origin === 'EXTERNAL_CURRENT' &&
                round.externalEntryId === item.externalEntry?.id &&
                round.sourceResultId === null &&
                round.revokedAt === null,
            ) &&
            item.currentExecutionSubmissionId === null &&
            item.executionConfirmation === null &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.execution.submit',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canConfirmExecution:
            item.stage === 'WAITING_EXECUTION_CONFIRMATION' &&
            (item.currentExecutionSubmissionId !== null ||
              item.externalEntry?.initialStage ===
                'WAITING_EXECUTION_CONFIRMATION') &&
            item.executionConfirmation === null &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.execution.confirm',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canMailExecution:
            item.stage === 'WAITING_EXECUTION_STAMP' &&
            (item.executionConfirmation !== null ||
              item.externalEntry?.initialStage === 'WAITING_EXECUTION_STAMP') &&
            item.executionMailing === null &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.execution.mail',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          // Entry eligibility only; commands recheck source chains and financial evidence.
          canEarlyClose:
            principal === 'INTERNAL' &&
            (item.responsibleUserId === actor.userId ||
              (await this.canDepartmentAction(actor, 'case.closure.record')) ||
              (await this.canDepartmentAction(actor, 'case.archive'))) &&
            item.consolidationMembership?.isMain !== false &&
            isEarlyClosureSourceStage(item.stage) &&
            item.earlyClosure == null &&
            item.earlyArchive == null &&
            item.closure == null &&
            item.archive == null &&
            item.executionFinish == null &&
            (await this.access.canAuthorizeCase(actor, 'case.read', {
              departmentId: actor.departmentId,
              responsibleUserId: item.responsibleUserId,
              ...(item.responsibleMembership.teamId
                ? { teamId: item.responsibleMembership.teamId }
                : {}),
            })) &&
            ((await this.access.canAuthorizeCase(actor, 'case.closure.record', {
              departmentId: actor.departmentId,
              responsibleUserId: item.responsibleUserId,
              ...(item.responsibleMembership.teamId
                ? { teamId: item.responsibleMembership.teamId }
                : {}),
            })) ||
              (await this.access.canAuthorizeCase(actor, 'case.archive', {
                departmentId: actor.departmentId,
                responsibleUserId: item.responsibleUserId,
                ...(item.responsibleMembership.teamId
                  ? { teamId: item.responsibleMembership.teamId }
                  : {}),
              }))),
          canSupplementPaymentProof: casesWithActivePayment.has(item.id),
          canReadClosurePaymentHistory: casesWithPaymentHistory.has(item.id),
          canUpdateClosureSettlement:
            principal === 'INTERNAL' &&
            (item.responsibleUserId === actor.userId ||
              (await this.canDepartmentAction(
                actor,
                'case.closure.settlement.update',
              ))) &&
            item.consolidationMembership?.isMain !== false &&
            item.stage === 'WAITING_ARCHIVE' &&
            item.closure?.currentVersion?.toVersion === item.version &&
            (await this.access.canAuthorizeCase(actor, 'case.read', {
              departmentId: actor.departmentId,
              responsibleUserId: item.responsibleUserId,
              ...(item.responsibleMembership.teamId
                ? { teamId: item.responsibleMembership.teamId }
                : {}),
            })),
          canArchive:
            item.stage === 'WAITING_ARCHIVE' &&
            item.archive == null &&
            item.closure?.currentVersion?.toVersion === item.version &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(actor, 'case.archive', {
                departmentId: actor.departmentId,
                responsibleUserId: item.responsibleUserId,
                ...(item.responsibleMembership.teamId
                  ? { teamId: item.responsibleMembership.teamId }
                  : {}),
              }))),
          canEarlyArchive: false,
          canCorrectArchive:
            principal === 'INTERNAL' &&
            item.stage === 'ARCHIVED' &&
            item.archive?.currentVersion?.toVersion === item.version &&
            (await this.access.canAuthorizeCase(actor, 'case.archive.correct', {
              departmentId: actor.departmentId,
              responsibleUserId: item.responsibleUserId,
              ...(item.responsibleMembership.teamId
                ? { teamId: item.responsibleMembership.teamId }
                : {}),
            })),
          canRecordClosure:
            (item.stage === 'WAITING_ARCHIVE' || item.stage === 'EXECUTING') &&
            ((item.executionFinish != null &&
              item.executionFinish.toVersion === item.version) ||
              (item.externalEntry?.initialStage === 'WAITING_ARCHIVE' &&
                item.executionFinish == null)) &&
            item.closure == null &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.closure.record',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          canCorrectClosure:
            principal === 'INTERNAL' &&
            item.stage === 'WAITING_ARCHIVE' &&
            item.closure?.currentVersion?.toVersion === item.version &&
            (await this.access.canAuthorizeCase(actor, 'case.closure.correct', {
              departmentId: actor.departmentId,
              responsibleUserId: item.responsibleUserId,
              ...(item.responsibleMembership.teamId
                ? { teamId: item.responsibleMembership.teamId }
                : {}),
            })),
          // 触发器已放行「finish 存在但阶段仍为强制执行中」，支持继续覆盖「执行更新」。
          canFinishExecution:
            item.stage === 'EXECUTING' &&
            ((item.executionFinish == null &&
              ((item.executionFiling != null &&
                item.executionFiling.toVersion === item.version) ||
                (item.externalEntry?.initialStage === 'EXECUTING' &&
                  item.executionFiling == null)) &&
              (principal === 'LAWYER' ||
                (await this.access.canAuthorizeCase(
                  actor,
                  'case.execution.finish',
                  {
                    departmentId: actor.departmentId,
                    responsibleUserId: item.responsibleUserId,
                    ...(item.responsibleMembership.teamId
                      ? { teamId: item.responsibleMembership.teamId }
                      : {}),
                  },
                )))) ||
              (item.executionFinish != null &&
                item.executionFinish.toVersion === item.version &&
                item.closure == null &&
                principal === 'INTERNAL' &&
                (await this.access.canAuthorizeCase(
                  actor,
                  'case.execution.finish.correct',
                  {
                    departmentId: actor.departmentId,
                    responsibleUserId: item.responsibleUserId,
                    ...(item.responsibleMembership.teamId
                      ? { teamId: item.responsibleMembership.teamId }
                      : {}),
                  },
                )))),
          canSubmitExecutionFiling:
            item.stage === 'WAITING_EXECUTION_FILING' &&
            (item.executionMailing !== null ||
              item.externalEntry?.initialStage ===
                'WAITING_EXECUTION_FILING') &&
            item.executionFiling === null &&
            (principal === 'LAWYER' ||
              (await this.access.canAuthorizeCase(
                actor,
                'case.execution.filing.submit',
                {
                  departmentId: actor.departmentId,
                  responsibleUserId: item.responsibleUserId,
                  ...(item.responsibleMembership.teamId
                    ? { teamId: item.responsibleMembership.teamId }
                    : {}),
                },
              ))),
          createdAt: item.createdAt.toISOString(),
        })),
      ),
      total,
      page,
      pageSize,
      counts: {
        PENDING_MATCH:
          grouped.find((row) => row.stage === 'PENDING_MATCH')?._count._all ??
          0,
        WAITING_COMPLAINT:
          grouped.find((row) => row.stage === 'WAITING_COMPLAINT')?._count
            ._all ?? 0,
        WAITING_COMPLAINT_CONFIRMATION:
          grouped.find((row) => row.stage === 'WAITING_COMPLAINT_CONFIRMATION')
            ?._count._all ?? 0,
        WAITING_COMPLAINT_STAMP:
          grouped.find((row) => row.stage === 'WAITING_COMPLAINT_STAMP')?._count
            ._all ?? 0,
        WAITING_FILING:
          grouped.find((row) => row.stage === 'WAITING_FILING')?._count._all ??
          0,
        WAITING_FORMAL_ACCEPTANCE:
          grouped.find((row) => row.stage === 'WAITING_FORMAL_ACCEPTANCE')
            ?._count._all ?? 0,
        WAITING_HEARING:
          grouped.find((row) => row.stage === 'WAITING_HEARING')?._count._all ??
          0,
        WAITING_JUDGMENT:
          grouped.find((row) => row.stage === 'WAITING_JUDGMENT')?._count
            ._all ?? 0,
        SECOND_INSTANCE:
          grouped.find((row) => row.stage === 'SECOND_INSTANCE')?._count._all ??
          0,
        WAITING_EXECUTION_DOCUMENTS:
          grouped.find((row) => row.stage === 'WAITING_EXECUTION_DOCUMENTS')
            ?._count._all ?? 0,
        WAITING_EXECUTION_CONFIRMATION:
          grouped.find((row) => row.stage === 'WAITING_EXECUTION_CONFIRMATION')
            ?._count._all ?? 0,
        WAITING_EXECUTION_STAMP:
          grouped.find((row) => row.stage === 'WAITING_EXECUTION_STAMP')?._count
            ._all ?? 0,
        WAITING_EXECUTION_FILING:
          grouped.find((row) => row.stage === 'WAITING_EXECUTION_FILING')
            ?._count._all ?? 0,
        ARCHIVED:
          grouped.find((row) => row.stage === 'ARCHIVED')?._count._all ?? 0,
        WAITING_ARCHIVE:
          grouped.find((row) => row.stage === 'WAITING_ARCHIVE')?._count._all ??
          0,
        EXECUTING:
          grouped.find((row) => row.stage === 'EXECUTING')?._count._all ?? 0,
      },
    };
  }

  async get(actor: ActorContext, id: string) {
    const principal = await this.scope(actor);
    const detailQuery = {
      where: {
        id,
        departmentId: actor.departmentId,
        ...(principal === 'LAWYER' ? this.lawyerWhere(actor) : {}),
      },
      select: {
        ...sectionRecordCorrectionSelect,
        id: true,
        businessNo: true,
        stage: true,
        version: true,
        matchedAt: true,
        matchedOn: true,
        complaintAmountState: true,
        complaintAmount: true,
        complaintPendingReason: true,
        complaintSubmittedAt: true,
        complaintSubmittedOn: true,
        complaintSubmittedByUserId: true,
        complaintConfirmation: {
          select: {
            confirmedComplaintContentVersionId: true,
            amountState: true,
            amount: true,
            pendingReason: true,
            changeNote: true,
            confirmDisclose: true,
            bodyText: true,
            confirmedAt: true,
            confirmedByUserId: true,
          },
        },
        complaintMailing: {
          select: {
            mailedAt: true,
            remark: true,
            recordedAt: true,
            recordedByUserId: true,
            actorType: true,
          },
        },
        filingSubmission: {
          select: {
            courtId: true,
            courtName: true,
            submittedAt: true,
            recordedAt: true,
            recordedByUserId: true,
            mediationNo: true,
            claimAmount: true,
          },
        },
        acceptance: {
          select: {
            id: true,
            trialRoundId: true,
            court: { select: { id: true, name: true } },
            acceptedAt: true,
            courtCaseNo: true,
            paymentDueAt: true,
            recordedAt: true,
            recordedByUserId: true,
            corrections: {
              orderBy: { toRevision: 'asc' },
              select: {
                id: true,
                priorCorrectionId: true,
                fromRevision: true,
                toRevision: true,
                acceptedAt: true,
                courtCaseNo: true,
                paymentDueAt: true,
                reason: true,
                recordedAt: true,
                recordedByUserId: true,
              },
            },
            versions: {
              select: {
                category: true,
                materialId: true,
                contentVersionId: true,
                contentVersion: {
                  select: { originalFilename: true, mimeType: true },
                },
              },
            },
          },
        },
        acceptances: {
          orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            trialRoundId: true,
            court: { select: { id: true, name: true } },
            acceptedAt: true,
            courtCaseNo: true,
            paymentDueAt: true,
            recordedAt: true,
            recordedByUserId: true,
            corrections: {
              orderBy: { toRevision: 'asc' },
              select: {
                id: true,
                priorCorrectionId: true,
                fromRevision: true,
                toRevision: true,
                acceptedAt: true,
                courtCaseNo: true,
                paymentDueAt: true,
                reason: true,
                recordedAt: true,
                recordedByUserId: true,
              },
            },
            versions: {
              select: {
                category: true,
                materialId: true,
                contentVersionId: true,
                contentVersion: {
                  select: { originalFilename: true, mimeType: true },
                },
              },
            },
          },
        },
        currentHearingAdvanceId: true,
        currentJudgmentId: true,
        currentJudgmentNextStepId: true,
        currentTrialRoundId: true,
        currentSecondInstanceProgressId: true,
        currentSecondInstanceResultId: true,
        currentExecutionSubmissionId: true,
        executionConfirmation: {
          select: {
            id: true,
            submissionId: true,
            confirmedAt: true,
            confirmedByUserId: true,
            versions: {
              select: {
                materialId: true,
                contentVersionId: true,
                contentVersion: {
                  select: {
                    originalFilename: true,
                    mimeType: true,
                    createdAt: true,
                  },
                },
              },
            },
          },
        },
        executionMailing: {
          select: {
            id: true,
            confirmationId: true,
            mailedAt: true,
            remark: true,
            recordedAt: true,
          },
        },
        executionFinish: {
          select: {
            toVersion: true,
            id: true,
            filingId: true,
            finishedAt: true,
            reason: true,
            basisNote: true,
            recordedAt: true,
          },
        },
        closure: { include: { versions: { orderBy: { fromVersion: 'asc' } } } },
        archive: { include: { versions: { orderBy: { fromVersion: 'asc' } } } },
        earlyArchive: true,
        earlyClosure: { select: { id: true } },
        legacyPayments: {
          select: {
            legacyPaymentId: true,
            amount: true,
            paidOn: true,
            payer: true,
            note: true,
            verified: true,
          },
        },
        legacyProducts: {
          select: {
            legacyTortId: true,
            title: true,
            url: true,
            quantity: true,
            unitPrice: true,
            commentCount: true,
            estimatedAmount: true,
            tortNotes: true,
            orderSpecs: true,
            orderAmount: true,
            orderExpress: true,
            orderTracking: true,
            orderStatus: true,
            exhibitNumber: true,
            exhibitShelf: true,
            exhibitOutbound: true,
            returnAmount: true,
            returnShipping: true,
          },
        },
        executionFiling: {
          select: {
            toVersion: true,
            id: true,
            mailingId: true,
            submittedAt: true,
            recordedAt: true,
          },
        },
        executionSubmissions: {
          orderBy: [{ toVersion: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            trialRoundId: true,
            judgmentNextStepId: true,
            secondInstanceResultId: true,
            priorSubmissionId: true,
            changeReason: true,
            fromVersion: true,
            toVersion: true,
            submittedAt: true,
            versions: {
              select: {
                materialId: true,
                contentVersionId: true,
                contentVersion: {
                  select: {
                    originalFilename: true,
                    mimeType: true,
                    createdAt: true,
                  },
                },
              },
            },
          },
        },
        trialRounds: {
          orderBy: [{ sequence: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            sequence: true,
            origin: true,
            externalEntryId: true,
            sourceResultId: true,
            revokedAt: true,
          },
        },
        secondInstanceProgresses: {
          orderBy: [{ toVersion: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            trialRoundId: true,
            choiceId: true,
            priorProgressId: true,
            hearingAt: true,
            hearingPlace: true,
            judgeName: true,
            fromVersion: true,
            toVersion: true,
            recordedAt: true,
            recordedByUserId: true,
            versions: {
              select: {
                category: true,
                materialId: true,
                contentVersionId: true,
                contentVersion: {
                  select: { originalFilename: true, mimeType: true },
                },
              },
            },
          },
        },
        secondInstanceResults: {
          orderBy: [{ toVersion: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            trialRoundId: true,
            choiceId: true,
            judgmentId: true,
            progressId: true,
            result: true,
            resultReceivedAt: true,
            judgmentAmountState: true,
            judgmentAmount: true,
            paidLitigationFeeState: true,
            paidLitigationFee: true,
            fromVersion: true,
            toVersion: true,
            recordedAt: true,
            recordedByUserId: true,
            childRound: {
              select: {
                id: true,
                revokedAt: true,
                _count: {
                  select: {
                    acceptances: true,
                    hearings: true,
                    advances: true,
                    judgments: true,
                    choices: true,
                  },
                },
              },
            },
            revocation: {
              select: {
                id: true,
                reason: true,
                fromVersion: true,
                toVersion: true,
                recordedAt: true,
                recordedByUserId: true,
              },
            },
            versions: {
              select: {
                materialId: true,
                contentVersionId: true,
                contentVersion: {
                  select: { originalFilename: true, mimeType: true },
                },
              },
            },
          },
        },
        secondInstanceAcceptanceChanges: {
          orderBy: [{ toRevision: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            choiceId: true,
            trialRoundId: true,
            priorChangeId: true,
            fromRevision: true,
            toRevision: true,
            acceptedAt: true,
            courtCaseNo: true,
            reason: true,
            recordedAt: true,
            recordedByUserId: true,
          },
        },
        judgmentNextSteps: {
          orderBy: [{ toVersion: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            trialRoundId: true,
            judgmentId: true,
            next: true,
            plaintiffRightsHolderId: true,
            plaintiffName: true,
            executionReadinessConfirmed: true,
            fromVersion: true,
            toVersion: true,
            recordedAt: true,
            recordedByUserId: true,
            defendants: {
              orderBy: { defendantId: 'asc' },
              select: { defendantId: true, nameSnapshot: true },
            },
          },
        },
        judgmentNextStepRevocations: {
          orderBy: [{ toVersion: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            choiceId: true,
            reason: true,
            fromVersion: true,
            toVersion: true,
            recordedAt: true,
            recordedByUserId: true,
          },
        },
        judgmentFacts: {
          orderBy: [{ toVersion: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            trialRoundId: true,
            kind: true,
            priorFactId: true,
            judgmentReceivedAt: true,
            judgmentAmountState: true,
            judgmentAmount: true,
            paidLitigationFeeState: true,
            paidLitigationFee: true,
            reason: true,
            recordedAt: true,
            recordedByUserId: true,
            fromVersion: true,
            toVersion: true,
            versions: {
              select: {
                materialId: true,
                contentVersionId: true,
                contentVersion: {
                  select: { originalFilename: true, mimeType: true },
                },
              },
            },
          },
        },
        currentHearingArrangement: {
          select: {
            id: true,
            trialRoundId: true,
            hearingAt: true,
            hearingPlace: true,
            judgeName: true,
            source: true,
            recordedAt: true,
            recordedByUserId: true,
          },
        },
        currentHearingAdvance: {
          select: {
            id: true,
            trialRoundId: true,
            arrangementId: true,
            dueAt: true,
            executedAt: true,
          },
        },
        hearingArrangements: {
          orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            trialRoundId: true,
            hearingAt: true,
            hearingPlace: true,
            judgeName: true,
            source: true,
            recordedAt: true,
            recordedByUserId: true,
          },
        },
        hearingAdvances: {
          orderBy: [{ executedAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            trialRoundId: true,
            arrangementId: true,
            dueAt: true,
            executedAt: true,
          },
        },
        hearingCorrections: {
          orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            priorArrangementId: true,
            priorAdvanceId: true,
            newArrangementId: true,
            resultStage: true,
            recordedAt: true,
            recordedByUserId: true,
            reason: true,
          },
        },
        createdAt: true,
        responsibleUserId: true,
        responsibleMembership: { select: { teamId: true } },
        consolidationMembership: {
          select: {
            isMain: true,
            defendantKind: true,
            defendantName: true,
            defendantIdNo: true,
          },
        },
        consolidationAsMain: { select: { id: true } },
        defendants: {
          where: { disabledAt: null },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            kind: true,
            name: true,
            idNo: true,
            phone: true,
            address: true,
            legalRepresentative: true,
            contactRevision: true,
            contactChanges: {
              orderBy: { toRevision: 'asc' },
              select: {
                id: true,
                fromRevision: true,
                toRevision: true,
                beforePhone: true,
                beforeAddress: true,
                phone: true,
                address: true,
                recordedAt: true,
                recordedByUserId: true,
              },
            },
          },
        },
        lawyers: {
          orderBy: { startedAt: 'asc' },
          select: {
            id: true,
            role: true,
            startedAt: true,
            endedAt: true,
            lawyer: {
              select: {
                id: true,
                fullName: true,
                lawFirm: true,
                phone: true,
              },
            },
          },
        },
        courtCaseNo: true,
        judgeName: true,
        legacyPrepayOn: true,
        legacyCourtFeeOn: true,
        legacyCustomerSettlement: true,
        legacyCustomerSettleNote: true,
        legacyLawyerSettlement: true,
        legacyLawyerSettleNote: true,
        legacySubmitRegisterOn: true,
        legacyPleadingsApproveOn: true,
        legacyPleadingsConfirmOn: true,
        legacyPleadingsLawyerOn: true,
        legacyMediationNo: true,
        legacyHearingOn: true,
        legacyNotarizationNumber: true,
        legacyExecutionNo: true,
        legacyExecutionOn: true,
        legacyNotarizationType: true,
        legacyNotarizationPlatform: true,
        legacyNotaryOffice: true,
        legacySenderName: true,
        legacySenderPhone: true,
        legacySenderAddress: true,
        legacySenderTracking: true,
        legacyForensicsOpenOn: true,
        legacyForensicsConfirmOn: true,
        legacyForensicsApproveOn: true,
        legacyForensicsCheckOpinion: true,
        legacyForensicsCheckNote: true,
        legacyForensicsCheckResult: true,
        legacyForensicsCheckInfo: true,
        legacyClueFoundOn: true,
        legacyClueSource: true,
        legacyCluePushOn: true,
        legacyClueConfirmOn: true,
        legacyClueApproveOn: true,
        legacyCluePurchaseOn: true,
        legacyClueCheckOpinion: true,
        legacyClueCheckNote: true,
        legacyClueNotes: true,
        legacySecondInstanceCourt: true,
        legacySecondInstanceCaseNo: true,
        legacySecondInstanceJudge: true,
        legacySecondInstanceAcceptedOn: true,
        legacySecondInstanceHearingOn: true,
        legacySecondInstanceRemark: true,
        legacyJudgmentResult: true,
        legacyJudgmentDate: true,
        legacyJudgmentEffectiveOn: true,
        legacyJudgmentAmount: true,
        legacySecondJudgmentResult: true,
        legacySecondJudgmentDate: true,
        legacySecondJudgmentEffectiveOn: true,
        legacyFinalJudgmentAmount: true,
        legacyJudgmentRemark: true,
        legacyClosureMethod: true,
        legacyClosureDate: true,
        legacyClosureAmount: true,
        legacyClosureRemark: true,
        disclosure: true,
        owner: { select: { id: true, displayName: true } },
        department: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true } },
        rightsHolder: { select: { id: true, name: true } },
        sourceLead: { select: { id: true, businessNo: true } },
        externalEntry: {
          select: {
            id: true,
            entryKind: true,
            initialStage: true,
            stageReachedOn: true,
            source: true,
            reason: true,
            recordedAt: true,
            recordedByUserId: true,
            known: true,
          },
        },
        sourceNotaryMatter: {
          select: {
            id: true,
            businessNo: true,
            evidence: {
              select: {
                matterId: true,
                sampleFeeState: true,
                sampleFeeAmount: true,
              },
            },
          },
        },
        certificate: {
          select: {
            id: true,
            certificateNo: true,
            certificateDate: true,
            issuedAt: true,
            needDisclose: true,
            fees: { select: { category: true, state: true, amount: true } },
          },
        },
      },
    } satisfies Prisma.CaseFindFirstArgs;
    const snapshot = await this.database.$transaction(
      async (transaction) => {
        const record = await transaction.case.findFirst(detailQuery);
        let earlyClosure = null;
        if (
          record?.earlyClosure != null ||
          record?.closure?.earlyClosureId != null
        ) {
          if (
            !record?.earlyClosure ||
            record.closure?.earlyClosureId !== record.earlyClosure.id
          )
            throw new NotFoundException({
              code: 'CASE_NOT_FOUND',
              message: '案件结案来源不完整',
            });
          const source = await readCaseSourceAnchor(
            transaction,
            id,
            actor.departmentId,
          );
          const verified = await assertExecutionSourceChain(
            transaction,
            id,
            actor.departmentId,
            source,
            true,
          );
          if (
            !verified ||
            verified.id !== record.earlyClosure.id ||
            record.closure.versions.length === 0 ||
            record.closure.versions.some(
              (v) =>
                v.earlyClosureId !== verified.id ||
                v.finishId !== null ||
                v.externalEntryId !== null,
            ) ||
            record.closure.versions[0]?.fromVersion !== verified.toVersion
          )
            throw new NotFoundException({
              code: 'CASE_NOT_FOUND',
              message: '案件结案来源不完整',
            });
          earlyClosure = {
            id: verified.id,
            fromStage: verified.fromStage,
            fromVersion: verified.fromVersion,
            toVersion: verified.toVersion,
          };
        }
        const judgmentMaterials =
          record === null
            ? []
            : await transaction.material.findMany({
                where: {
                  departmentId: actor.departmentId,
                  ownerType: 'CASE',
                  ownerId: id,
                  category: 'JUDGMENT',
                  status: 'ACTIVE',
                },
                select: {
                  id: true,
                  currentVersionId: true,
                  contentVersions: {
                    where: { status: 'AVAILABLE' },
                    select: {
                      id: true,
                      originalFilename: true,
                      mimeType: true,
                      caseSectionRecordUploadDraftId: true,
                    },
                  },
                },
              });
        const executionMaterials =
          record === null
            ? []
            : await transaction.material.findMany({
                where: {
                  departmentId: actor.departmentId,
                  ownerType: 'CASE',
                  ownerId: id,
                  category: 'EXECUTION_APPLICATION',
                  status: 'ACTIVE',
                },
                select: {
                  id: true,
                  currentVersionId: true,
                  contentVersions: {
                    where: { status: 'AVAILABLE' },
                    select: {
                      id: true,
                      originalFilename: true,
                      mimeType: true,
                      createdAt: true,
                    },
                  },
                },
              });
        if (principal === 'LAWYER') {
          const preparedIds = judgmentMaterials.flatMap((material) =>
            material.contentVersions
              .filter(
                (version) => version.caseSectionRecordUploadDraftId != null,
              )
              .map((version) => version.id),
          );
          const frozenIds =
            preparedIds.length === 0
              ? []
              : await transaction.$queryRawUnsafe<Array<{ id: string }>>(
                  'SELECT v.id FROM content_versions v WHERE v.id=ANY($1::uuid[]) AND case_section_upload_has_first_freeze(v.id)',
                  preparedIds,
                );
          const allowed = new Set(frozenIds.map((row) => row.id));
          for (const material of judgmentMaterials)
            material.contentVersions = material.contentVersions.filter(
              (version) =>
                version.caseSectionRecordUploadDraftId == null ||
                allowed.has(version.id),
            );
        }
        const followupScope =
          record?.executionFiling == null
            ? null
            : {
                caseId: id,
                departmentId: actor.departmentId,
                filingId: record.executionFiling.id,
              };
        const [executionFeedbacks, executionSupplements] =
          followupScope === null
            ? [[], []]
            : await Promise.all([
                transaction.caseExecutionFilingFeedback.findMany({
                  where: followupScope,
                  orderBy: [{ feedbackId: 'asc' }, { toRevision: 'asc' }],
                  select: executionFeedbackReadSelect,
                }),
                transaction.caseExecutionFilingSupplement.findMany({
                  where: followupScope,
                  orderBy: [{ supplementId: 'asc' }, { toRevision: 'asc' }],
                  select: executionSupplementReadSelect,
                }),
              ]);
        return {
          record,
          earlyClosure,
          judgmentMaterials,
          executionMaterials,
          executionFeedbacks,
          executionSupplements,
        };
      },
      // 只读快照会串行读取十余张关联表：并发写同一案件时 5s 默认预算
      // 不足以完成，曾出现 P2028 事务超时被兜底成 500。读取放宽到 15s，
      // 仍远低于前端请求超时，且不改变任何写路径的事务预算。
      { isolationLevel: 'RepeatableRead', timeout: 15_000, maxWait: 5_000 },
    );
    const {
      record,
      earlyClosure,
      judgmentMaterials,
      executionMaterials,
      executionFeedbacks,
      executionSupplements,
    } = snapshot;
    if (record === null)
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: '案件不存在或不可访问',
      });
    const externalEntry = record.externalEntry;

    // 历史迁移案件只存了法院 id，这里补出名称与所在地
    const legacyCourtId = (
      externalEntry?.known as { courtId?: string | null } | null
    )?.courtId;
    const legacyCourt =
      typeof legacyCourtId === 'string' && legacyCourtId !== ''
        ? await this.database.filingCourt.findUnique({
            where: { id: legacyCourtId },
            select: { name: true, province: true },
          })
        : null;
    const normalSource =
      record.sourceLead !== null &&
      record.sourceNotaryMatter !== null &&
      record.certificate !== null &&
      externalEntry === null;
    const externalSource =
      record.sourceLead === null &&
      record.sourceNotaryMatter === null &&
      record.certificate === null &&
      externalEntry !== null;
    if (!normalSource && !externalSource)
      throw new NotFoundException({
        code: 'CASE_NOT_FOUND',
        message: 'Invalid case source',
      });
    const frozen =
      normalSource &&
      record.sourceNotaryMatter !== null &&
      record.certificate !== null
        ? await this.materials.listFrozenCertificateFiles(
            actor,
            record.sourceNotaryMatter.id,
            record.certificate.id,
          )
        : [];
    const complaintFiles = record.complaintSubmittedAt
      ? await this.materials.listFrozenCaseComplaintFiles(actor, id)
      : [];
    const confirmationFile =
      record.complaintConfirmation === null ||
      record.complaintConfirmation === undefined
        ? null
        : await this.materials.listFrozenCaseComplaintConfirmationFile(
            actor,
            id,
          );
    const receiptFiles =
      record.complaintMailing == null
        ? []
        : await this.materials.listFrozenCaseComplaintMailingFiles(actor, id);
    const filingFiles =
      record.filingSubmission == null
        ? []
        : await this.materials.listFrozenCaseFilingFiles(actor, id);
    const executionMailingFiles =
      record.executionMailing == null
        ? []
        : await this.materials.listFrozenCaseExecutionMailingFiles(actor, id);
    const closureRecord = record.closure ?? null;
    const closureHistory =
      closureRecord === null
        ? []
        : await Promise.all(
            closureRecord.versions.map(async (version) => ({
              id: version.id,
              kind: version.kind,
              priorVersionId: version.priorVersionId,
              finishId: version.finishId,
              fromVersion: version.fromVersion,
              toVersion: version.toVersion,
              closeAt: version.closeAt?.toISOString().slice(0, 10) ?? null,
              closeAmountState: version.closeAmountState,
              closeAmt: version.closeAmt?.toFixed(2) ?? null,
              note: version.note,
              correctionReason: version.correctionReason,
              recordedAt: version.recordedAt.toISOString(),
              recordedByUserId: version.recordedByUserId,
              files: await this.materials.listFrozenCaseClosureFiles(
                actor,
                id,
                version.id,
              ),
            })),
          );
    const currentClosure = closureHistory.find(
      (version) => version.id === closureRecord?.currentVersionId,
    );
    const archiveRecord = record.archive ?? null;
    const archiveHistory =
      archiveRecord?.versions.map((v) => ({
        id: v.id,
        kind: v.kind,
        priorVersionId: v.priorVersionId,
        closureVersionId: v.closureVersionId,
        fromVersion: v.fromVersion,
        toVersion: v.toVersion,
        archiveAt: v.archiveAt.toISOString().slice(0, 10),
        archiveType: v.archiveType,
        archiveReason: v.archiveReason,
        archiveNote: v.archiveNote ?? null,
        correctionReason: v.correctionReason,
        recordedAt: v.recordedAt.toISOString(),
        recordedByUserId: v.recordedByUserId,
      })) ?? [];
    const currentArchive = archiveHistory.find(
      (v) => v.id === archiveRecord?.currentVersionId,
    );
    const invalidSource = () =>
      new NotFoundException({
        code: 'CASE_NOT_FOUND',
        message: '案件归档来源不完整',
      });
    const directClosureWithoutFinish =
      externalSource &&
      externalEntry?.initialStage === 'WAITING_ARCHIVE' &&
      record.executionFinish == null &&
      closureRecord?.finishId === null;
    const directArchivedRoot =
      externalSource &&
      externalEntry?.initialStage === 'ARCHIVED' &&
      record.version === 1 &&
      closureRecord === null &&
      record.executionFinish == null &&
      archiveRecord === null &&
      record.currentTrialRoundId === null &&
      record.trialRounds.length === 0 &&
      record.judgmentFacts.length === 0 &&
      record.judgmentNextSteps.length === 0 &&
      record.secondInstanceProgresses.length === 0 &&
      record.secondInstanceResults.length === 0 &&
      record.executionSubmissions.length === 0 &&
      record.executionConfirmation === null &&
      record.executionMailing === null &&
      record.executionFiling === null &&
      record.acceptances.length === 0 &&
      record.complaintSubmittedAt == null &&
      record.complaintConfirmation == null &&
      record.complaintMailing == null &&
      record.filingSubmission == null;
    // 外录时点即已归档的历史案件：后续补迁的结案→归档版本链没有执行收尾锚
    const archivedEntryBackfill =
      externalSource && externalEntry?.initialStage === 'ARCHIVED';
    if (
      closureRecord !== null &&
      (currentClosure === undefined ||
        closureHistory.at(-1)?.id !== currentClosure.id ||
        (archiveRecord === null &&
          currentClosure.toVersion !==
            (record.earlyArchive?.fromVersion ?? record.version)))
    )
      throw invalidSource();
    if (archiveRecord !== null) {
      if (
        record.stage !== 'ARCHIVED' ||
        closureRecord === null ||
        currentClosure === undefined ||
        (record.executionFinish == null &&
          earlyClosure === null &&
          !archivedEntryBackfill &&
          (!directClosureWithoutFinish ||
            closureHistory[0]?.fromVersion !== 1)) ||
        archiveRecord.closureId !== closureRecord.id ||
        archiveRecord.closureVersionId !== currentClosure.id ||
        currentArchive === undefined ||
        archiveHistory.at(-1)?.id !== currentArchive.id
      )
        throw invalidSource();
      let terminal =
        record.executionFinish?.toVersion ?? closureHistory[0]?.fromVersion;
      if (terminal === undefined) throw invalidSource();
      let prior: string | null = null;
      for (const v of closureHistory) {
        if (
          v.finishId !== (record.executionFinish?.id ?? null) ||
          v.fromVersion !== terminal ||
          v.toVersion !== terminal + 1 ||
          v.priorVersionId !== prior ||
          v.kind !== (prior === null ? 'REGISTER' : 'CORRECT')
        )
          throw invalidSource();
        terminal = v.toVersion;
        prior = v.id;
      }
      if (prior !== currentClosure.id) throw invalidSource();
      prior = null;
      for (const v of archiveHistory) {
        if (
          v.closureVersionId !== currentClosure.id ||
          v.fromVersion !== terminal ||
          v.toVersion !== terminal + 1 ||
          v.priorVersionId !== prior ||
          v.kind !== (prior === null ? 'ARCHIVE' : 'CORRECT')
        )
          throw invalidSource();
        terminal = v.toVersion;
        prior = v.id;
      }
      if (terminal !== record.version) throw invalidSource();
    } else if (
      record.stage === 'ARCHIVED' &&
      !directArchivedRoot &&
      record.earlyArchive == null
    )
      throw invalidSource();
    const earlyArchiveRecord = record.earlyArchive ?? null;
    if (
      earlyArchiveRecord !== null &&
      (record.stage !== 'ARCHIVED' ||
        archiveRecord !== null ||
        directArchivedRoot ||
        earlyArchiveRecord.fromStage === 'ARCHIVED' ||
        earlyArchiveRecord.fromVersion + 1 !== earlyArchiveRecord.toVersion ||
        earlyArchiveRecord.toVersion !== record.version ||
        earlyArchiveRecord.caseId !== record.id ||
        earlyArchiveRecord.departmentId !== actor.departmentId)
    )
      throw invalidSource();
    const earlyArchive =
      earlyArchiveRecord === null
        ? null
        : {
            id: earlyArchiveRecord.id,
            fromStage: earlyArchiveRecord.fromStage,
            fromVersion: earlyArchiveRecord.fromVersion,
            toVersion: earlyArchiveRecord.toVersion,
            archiveAt: earlyArchiveRecord.archiveAt.toISOString().slice(0, 10),
            reason: earlyArchiveRecord.reason,
            recordedAt: earlyArchiveRecord.recordedAt.toISOString(),
            recordedByUserId: earlyArchiveRecord.recordedByUserId,
          };
    const archive =
      archiveRecord === null
        ? null
        : {
            id: archiveRecord.id,
            closureId: archiveRecord.closureId,
            closureVersionId: archiveRecord.closureVersionId,
            current: currentArchive!,
            history: archiveHistory,
          };
    const closure =
      closureRecord === null
        ? null
        : {
            id: closureRecord.id,
            finishId: closureRecord.finishId,
            current: currentClosure!,
            history: closureHistory,
          };
    const executionFinishFiles =
      record.executionFinish == null
        ? []
        : await this.materials.listFrozenCaseExecutionFinishFiles(actor, id);
    const executionFilingFiles =
      record.executionFiling == null
        ? []
        : await this.materials.listFrozenCaseExecutionFilingFiles(actor, id);
    const acceptanceFrozen =
      record.acceptance == null
        ? []
        : await this.materials.listFrozenCaseAcceptanceFiles(actor, id);
    const acceptanceOwned =
      record.stage === 'WAITING_FORMAL_ACCEPTANCE' || record.acceptance != null
        ? await this.materials.listOwnerMaterials(actor, 'CASE', id)
        : { items: [] };
    const acceptanceFrozenIds = new Set(
      acceptanceFrozen.map((reference) => reference.contentVersionId),
    );
    const file = (ref: (typeof frozen)[number]) => ({
      materialId: ref.materialId,
      contentVersionId: ref.contentVersionId,
      originalFilename: ref.originalFilename,
      mimeType: ref.mimeType,
    });
    const judgmentHistory = record.judgmentFacts.map((fact) => ({
      id: fact.id,
      trialRoundId: fact.trialRoundId,
      kind: fact.kind,
      priorFactId: fact.priorFactId,
      judgmentReceivedAt: fact.judgmentReceivedAt.toISOString().slice(0, 10),
      judgmentAmountState: fact.judgmentAmountState,
      judgmentAmount:
        fact.judgmentAmount === null
          ? null
          : new Prisma.Decimal(fact.judgmentAmount.toString()).toFixed(2),
      paidLitigationFeeState: fact.paidLitigationFeeState,
      paidLitigationFee:
        fact.paidLitigationFee === null
          ? null
          : new Prisma.Decimal(fact.paidLitigationFee.toString()).toFixed(2),
      fromVersion: fact.fromVersion,
      toVersion: fact.toVersion,
      recordedAt: fact.recordedAt.toISOString(),
      ...(principal === 'INTERNAL'
        ? { reason: fact.reason, recordedByUserId: fact.recordedByUserId }
        : {}),
      files: fact.versions.map((version) => ({
        materialId: version.materialId,
        contentVersionId: version.contentVersionId,
        originalFilename: version.contentVersion.originalFilename,
        mimeType: version.contentVersion.mimeType,
      })),
    }));
    const frozenJudgmentIds = new Set(
      judgmentHistory.flatMap((fact) =>
        fact.files.map((version) => version.contentVersionId),
      ),
    );
    const nextStepHistory = (record.judgmentNextSteps ?? []).map((choice) => ({
      id: choice.id,
      trialRoundId: choice.trialRoundId,
      judgmentId: choice.judgmentId,
      next: choice.next,
      plaintiffRightsHolderId: choice.plaintiffRightsHolderId,
      plaintiffName: choice.plaintiffName,
      defendants: choice.defendants,
      executionReadinessConfirmed: choice.executionReadinessConfirmed,
      fromVersion: choice.fromVersion,
      toVersion: choice.toVersion,
      recordedAt: choice.recordedAt.toISOString(),
      ...(principal === 'INTERNAL'
        ? { recordedByUserId: choice.recordedByUserId }
        : {}),
    }));
    const secondAcceptanceChanges =
      record.secondInstanceAcceptanceChanges ?? [];
    const directSecondRound =
      externalSource && externalEntry?.initialStage === 'SECOND_INSTANCE'
        ? record.trialRounds.find(
            (round) =>
              round.origin === 'EXTERNAL_CURRENT' &&
              round.externalEntryId === externalEntry.id &&
              round.sourceResultId === null &&
              round.revokedAt === null,
          )
        : undefined;
    const secondAcceptanceChoices: Array<{
      id: string | null;
      trialRoundId: string;
    }> = [
      ...(directSecondRound === undefined
        ? []
        : [{ id: null, trialRoundId: directSecondRound.id }]),
      ...(record.judgmentNextSteps ?? [])
        .filter((choice) => choice.next === 'APPEAL')
        .map((choice) => ({
          id: choice.id,
          trialRoundId: choice.trialRoundId,
        })),
    ];
    const secondAcceptanceEligible = (
      choiceId: string | null,
      trialRoundId: string,
    ) =>
      choiceId === null
        ? directSecondRound?.id === trialRoundId &&
          (record.currentTrialRoundId === trialRoundId ||
            record.secondInstanceProgresses.some(
              (progress) =>
                progress.choiceId === null &&
                progress.trialRoundId === trialRoundId,
            ) ||
            record.secondInstanceResults.some(
              (result) =>
                result.choiceId === null &&
                result.trialRoundId === trialRoundId,
            ) ||
            secondAcceptanceChanges.some(
              (change) =>
                change.choiceId === null &&
                change.trialRoundId === trialRoundId,
            ))
        : !record.judgmentNextStepRevocations.some(
            (revocation) => revocation.choiceId === choiceId,
          ) &&
          (record.currentJudgmentNextStepId === choiceId ||
            record.secondInstanceProgresses.some(
              (progress) => progress.choiceId === choiceId,
            ) ||
            record.secondInstanceResults.some(
              (result) => result.choiceId === choiceId,
            ) ||
            secondAcceptanceChanges.some(
              (change) => change.choiceId === choiceId,
            ));
    const canSaveSecondAcceptance =
      principal === 'INTERNAL' &&
      secondAcceptanceChoices.some((choice) =>
        secondAcceptanceEligible(choice.id, choice.trialRoundId),
      ) &&
      (await this.access.canAuthorizeCase(
        actor,
        'case.second-instance-acceptance.update',
        {
          departmentId: actor.departmentId,
          responsibleUserId: record.responsibleUserId,
          ...(record.responsibleMembership.teamId
            ? { teamId: record.responsibleMembership.teamId }
            : {}),
        },
      ));
    const secondProgresses = record.secondInstanceProgresses.map(
      (progress) => ({
        id: progress.id,
        trialRoundId: progress.trialRoundId,
        choiceId: progress.choiceId,
        priorProgressId: progress.priorProgressId,
        hearingAt: progress.hearingAt?.toISOString().slice(0, 10) ?? null,
        hearingPlace: progress.hearingPlace,
        judgeName: progress.judgeName,
        fromVersion: progress.fromVersion,
        toVersion: progress.toVersion,
        recordedAt: progress.recordedAt.toISOString(),
        ...(principal === 'INTERNAL'
          ? { recordedByUserId: progress.recordedByUserId }
          : {}),
        documentFiles: progress.versions
          .filter((version) => version.category === 'SECOND_INSTANCE_DOCUMENT')
          .map((version) => ({
            materialId: version.materialId,
            contentVersionId: version.contentVersionId,
            originalFilename: version.contentVersion.originalFilename,
            mimeType: version.contentVersion.mimeType,
          })),
        serviceFiles: progress.versions
          .filter((version) => version.category === 'SECOND_INSTANCE_SERVICE')
          .map((version) => ({
            materialId: version.materialId,
            contentVersionId: version.contentVersionId,
            originalFilename: version.contentVersion.originalFilename,
            mimeType: version.contentVersion.mimeType,
          })),
      }),
    );
    const secondResults = await Promise.all(
      record.secondInstanceResults.map(async (result) => ({
        id: result.id,
        trialRoundId: result.trialRoundId,
        choiceId: result.choiceId,
        judgmentId: result.judgmentId,
        progressId: result.progressId,
        result: result.result,
        resultReceivedAt: result.resultReceivedAt.toISOString().slice(0, 10),
        judgmentAmountState: result.judgmentAmountState,
        judgmentAmount:
          result.judgmentAmount === null
            ? null
            : new Prisma.Decimal(result.judgmentAmount.toString()).toFixed(2),
        paidLitigationFeeState: result.paidLitigationFeeState,
        paidLitigationFee:
          result.paidLitigationFee === null
            ? null
            : new Prisma.Decimal(result.paidLitigationFee.toString()).toFixed(
                2,
              ),
        fromVersion: result.fromVersion,
        toVersion: result.toVersion,
        recordedAt: result.recordedAt.toISOString(),
        ...(principal === 'INTERNAL'
          ? { recordedByUserId: result.recordedByUserId }
          : {}),
        files: result.versions.map((version) => ({
          materialId: version.materialId,
          contentVersionId: version.contentVersionId,
          originalFilename: version.contentVersion.originalFilename,
          mimeType: version.contentVersion.mimeType,
        })),
        childTrialRoundId: result.childRound?.id ?? null,
        revocationId: result.revocation?.id ?? null,
        refunds: await this.refunds.listSourceItems(
          actor,
          id,
          'SECOND_INSTANCE_RESULT',
          result.id,
        ),
      })),
    );
    const judgmentAvailableFiles = judgmentMaterials.flatMap((material) =>
      material.contentVersions
        .filter(
          (version) =>
            version.id === material.currentVersionId ||
            frozenJudgmentIds.has(version.id),
        )
        .map((version) => ({
          materialId: material.id,
          contentVersionId: version.id,
          originalFilename: version.originalFilename,
          mimeType: version.mimeType,
        })),
    );
    const executionSubmissions = (record.executionSubmissions ?? []).map(
      (submission) => ({
        id: submission.id,
        trialRoundId: submission.trialRoundId,
        judgmentNextStepId: submission.judgmentNextStepId,
        secondInstanceResultId: submission.secondInstanceResultId,
        priorSubmissionId: submission.priorSubmissionId,
        changeReason: submission.changeReason,
        fromVersion: submission.fromVersion,
        toVersion: submission.toVersion,
        submittedAt: submission.submittedAt.toISOString(),
        files: submission.versions.map((version) => ({
          materialId: version.materialId,
          contentVersionId: version.contentVersionId,
          originalFilename: version.contentVersion.originalFilename,
          mimeType: version.contentVersion.mimeType,
          uploadedAt: version.contentVersion.createdAt.toISOString(),
        })),
      }),
    );
    const executionFrozenIds = new Set(
      executionSubmissions.flatMap((submission) =>
        submission.files.map((file) => file.contentVersionId),
      ),
    );
    const executionAvailableFiles = executionMaterials.flatMap((material) =>
      material.contentVersions
        .filter(
          (version) =>
            version.id === material.currentVersionId &&
            !executionFrozenIds.has(version.id),
        )
        .map((version) => ({
          materialId: material.id,
          contentVersionId: version.id,
          originalFilename: version.originalFilename,
          mimeType: version.mimeType,
          uploadedAt: version.createdAt.toISOString(),
        })),
    );
    const confirmedSubmission = executionSubmissions.find(
      (submission) =>
        submission.id === record.executionConfirmation?.submissionId,
    );
    const sample = record.sourceNotaryMatter?.evidence ?? null;
    const arrangement = (
      value: (typeof record.hearingArrangements)[number],
    ) => ({
      id: value.id,
      trialRoundId: value.trialRoundId,
      hearingAt: value.hearingAt?.toISOString().slice(0, 10) ?? null,
      hearingPlace: value.hearingPlace ?? null,
      judgeName: value.judgeName ?? null,
      source: value.source,
      recordedAt: value.recordedAt.toISOString(),
      ...(principal === 'INTERNAL'
        ? { recordedByUserId: value.recordedByUserId }
        : {}),
    });
    const advance = (value: (typeof record.hearingAdvances)[number]) => ({
      id: value.id,
      trialRoundId: value.trialRoundId,
      arrangementId: value.arrangementId,
      dueAt: value.dueAt.toISOString(),
      executedAt: value.executedAt.toISOString(),
    });
    const sectionEditActions = [
      'case.execution.mailing.correct',
      'case.execution.filing.correct',
      'case.execution.finish.correct',
      'case.hearing.correct',
      'case.judgment.correct',
      'case.closure.correct',
    ] as const;
    const sectionEditAllowed = await Promise.all(
      sectionEditActions.map((action) =>
        principal === 'INTERNAL'
          ? this.access.canAuthorizeCase(actor, action, {
              departmentId: actor.departmentId,
              responsibleUserId: record.responsibleUserId,
              ...(record.responsibleMembership.teamId
                ? { teamId: record.responsibleMembership.teamId }
                : {}),
            })
          : false,
      ),
    );
    const executionMailingEdits = (
      record.executionMailing == null ? [] : [record.executionMailing]
    ).map((root) => {
      const corrections = (
        record.executionMailingRecordCorrections ?? []
      ).filter((row) => row.mailingId === root.id);
      const projection = projectSectionRecord(
        {
          mailedAt: isoDate(root.mailedAt),
          mailReceiptContentVersionIds: executionMailingFiles.map(
            (file) => file.contentVersionId,
          ),
          files: executionMailingFiles,
        },
        corrections,
        (row) => ({
          mailedAt: isoDate(row.mailedAt),
          mailReceiptContentVersionIds: row.documents.map(
            (doc) => doc.contentVersionId,
          ),
          files: sectionRecordFiles(row.documents),
        }),
      );
      return {
        mailingId: root.id,
        mailingRevision: projection.revision,
        canEdit: sectionEditAllowed[0] === true,
        original: projection.original,
        effective: projection.effective,
        history: projection.history,
      };
    });
    const executionFilingEdits = (
      record.executionFiling == null ? [] : [record.executionFiling]
    ).map((root) => {
      const corrections = (
        record.executionFilingRecordCorrections ?? []
      ).filter((row) => row.filingId === root.id);
      const projection = projectSectionRecord(
        {
          submittedAt: isoDate(root.submittedAt),
          executionFilingProofContentVersionIds: executionFilingFiles.map(
            (file) => file.contentVersionId,
          ),
          files: executionFilingFiles,
        },
        corrections,
        (row) => ({
          submittedAt: isoDate(row.submittedAt),
          executionFilingProofContentVersionIds: row.documents.map(
            (doc) => doc.contentVersionId,
          ),
          files: sectionRecordFiles(row.documents),
        }),
      );
      return {
        filingId: root.id,
        filingRevision: projection.revision,
        canEdit: sectionEditAllowed[1] === true,
        original: projection.original,
        effective: projection.effective,
        history: projection.history,
      };
    });
    const executionFinishEdits = (
      record.executionFinish == null ? [] : [record.executionFinish]
    ).map((root) => {
      const corrections = (
        record.executionFinishRecordCorrections ?? []
      ).filter((row) => row.finishId === root.id);
      const projection = projectSectionRecord(
        {
          finishedAt: isoDate(root.finishedAt),
          reason: root.reason,
          basisNote: root.basisNote,
          basisContentVersionIds: executionFinishFiles.map(
            (file) => file.contentVersionId,
          ),
          files: executionFinishFiles,
        },
        corrections,
        (row) => ({
          finishedAt: isoDate(row.finishedAt),
          reason: row.businessReason,
          basisNote: row.basisNote,
          basisContentVersionIds: row.documents.map(
            (doc) => doc.contentVersionId,
          ),
          files: sectionRecordFiles(row.documents),
        }),
      );
      return {
        finishId: root.id,
        finishRevision: projection.revision,
        canEdit: sectionEditAllowed[2] === true,
        original: projection.original,
        effective: projection.effective,
        history: projection.history,
      };
    });
    const hearingEdits = record.hearingArrangements.map((root) => {
      const corrections = (record.hearingRecordCorrections ?? []).filter(
        (row) =>
          row.arrangementId === root.id &&
          row.trialRoundId === root.trialRoundId,
      );
      const projection = projectSectionRecord(
        {
          hearingAt: root.hearingAt === null ? null : isoDate(root.hearingAt),
          hearingPlace: root.hearingPlace ?? null,
          judgeName: root.judgeName ?? null,
        },
        corrections,
        (row) => ({
          hearingAt: row.hearingAt === null ? null : isoDate(row.hearingAt),
          hearingPlace: row.hearingPlace ?? null,
          judgeName: row.judgeName ?? null,
        }),
      );
      return {
        arrangementId: root.id,
        trialRoundId: root.trialRoundId,
        hearingRevision: projection.revision,
        canEdit: sectionEditAllowed[3] === true,
        original: projection.original,
        effective: projection.effective,
        history: projection.history,
      };
    });
    const judgmentEdits = judgmentHistory.map((root) => {
      const corrections = (record.judgmentRecordCorrections ?? []).filter(
        (row) =>
          row.judgmentId === root.id && row.trialRoundId === root.trialRoundId,
      );
      const projection = projectSectionRecord(
        {
          judgmentReceivedAt: root.judgmentReceivedAt,
          judgmentAmountState: root.judgmentAmountState,
          judgmentAmount: root.judgmentAmount,
          paidLitigationFeeState: root.paidLitigationFeeState,
          paidLitigationFee: root.paidLitigationFee,
          judgmentContentVersionIds: root.files.map(
            (file) => file.contentVersionId,
          ),
          files: root.files,
        },
        corrections,
        (row) => ({
          judgmentReceivedAt: isoDate(row.judgmentReceivedAt),
          judgmentAmountState: row.judgmentAmountState,
          judgmentAmount: row.judgmentAmount?.toFixed(2) ?? null,
          paidLitigationFeeState: row.paidLitigationFeeState,
          paidLitigationFee: row.paidLitigationFee?.toFixed(2) ?? null,
          judgmentContentVersionIds: row.documents.map(
            (doc) => doc.contentVersionId,
          ),
          files: sectionRecordFiles(row.documents),
        }),
      );
      return {
        judgmentId: root.id,
        trialRoundId: root.trialRoundId,
        judgmentRevision: projection.revision,
        canEdit: sectionEditAllowed[4] === true,
        original: projection.original,
        effective: projection.effective,
        history: projection.history,
      };
    });
    const closureEdits = (closure === null ? [] : [closure]).map((root) => {
      const corrections = (record.closureRecordCorrections ?? []).filter(
        (row) => row.closureId === root.id,
      );
      if (
        corrections.some(
          (row) => row.sourceClosureVersionId !== root.current.id,
        )
      )
        throw invalidSource();
      const projection = projectSectionRecord(
        {
          closeAt: root.current.closeAt,
          closeAmountState: root.current.closeAmountState,
          closeAmt: root.current.closeAmt,
          note: root.current.note,
          closeContentVersionIds: root.current.files.map(
            (file) => file.contentVersionId,
          ),
          files: root.current.files,
        },
        corrections,
        (row) => ({
          closeAt: row.closeAt === null ? null : isoDate(row.closeAt),
          closeAmountState: row.closeAmountState,
          closeAmt: row.closeAmt?.toFixed(2) ?? null,
          note: row.note,
          closeContentVersionIds: row.documents.map(
            (doc) => doc.contentVersionId,
          ),
          files: sectionRecordFiles(row.documents),
        }),
      );
      return {
        closureId: root.id,
        closureRevision: projection.revision,
        canEdit: sectionEditAllowed[5] === true,
        original: projection.original,
        effective: projection.effective,
        history: projection.history,
      };
    });
    const originalCurrentJudgment =
      judgmentHistory.find((fact) => fact.id === record.currentJudgmentId) ??
      null;
    const effectiveCurrentJudgment = judgmentEdits.find(
      (edit) => edit.judgmentId === record.currentJudgmentId,
    )?.effective;
    const currentHearingRecord = hearingEdits.find(
      (edit) => edit.arrangementId === record.currentHearingArrangement?.id,
    );
    const followupActions = [
      'case.execution.feedback.record',
      'case.execution.feedback.correct',
      'case.execution.supplement.submit',
      'case.execution.supplement.correct',
    ] as const;
    const canFollowup = async (
      action: (typeof followupActions)[number],
    ): Promise<boolean> =>
      record.executionFiling == null || record.stage !== 'EXECUTING'
        ? false
        : principal === 'LAWYER'
          ? true
          : this.access.canAuthorizeCase(actor, action, {
              departmentId: actor.departmentId,
              responsibleUserId: record.responsibleUserId,
              ...(record.responsibleMembership.teamId
                ? { teamId: record.responsibleMembership.teamId }
                : {}),
            });
    const followupAllowed = await Promise.all([
      canFollowup(followupActions[0]),
      canFollowup(followupActions[1]),
      canFollowup(followupActions[2]),
      canFollowup(followupActions[3]),
    ]);
    const executionFilingFollowups =
      record.executionFiling == null
        ? null
        : projectExecutionFilingFollowups({
            filingId: record.executionFiling.id,
            internal: principal === 'INTERNAL',
            permissions: followupAllowed,
            feedbacks: executionFeedbacks,
            supplements: executionSupplements,
          });
    const detail = {
      executionFilingFollowups,
      id: record.id,
      businessNo: record.businessNo,
      stage: record.stage,
      version: record.version,
      executionSubmission: {
        current:
          executionSubmissions.find(
            (submission) =>
              submission.id === record.currentExecutionSubmissionId,
          ) ?? null,
        submissions: executionSubmissions,
        availableFiles: executionAvailableFiles,
      },
      executionConfirmation:
        record.executionConfirmation == null
          ? null
          : {
              id: record.executionConfirmation.id,
              submissionId: record.executionConfirmation.submissionId,
              confirmedAt:
                record.executionConfirmation.confirmedAt.toISOString(),
              confirmedByUserId: record.executionConfirmation.confirmedByUserId,
              files:
                confirmedSubmission?.files ??
                record.executionConfirmation.versions.map((version) => ({
                  materialId: version.materialId,
                  contentVersionId: version.contentVersionId,
                  originalFilename: version.contentVersion.originalFilename,
                  mimeType: version.contentVersion.mimeType,
                  uploadedAt: version.contentVersion.createdAt.toISOString(),
                })),
            },
      executionMailing:
        record.executionMailing == null
          ? null
          : {
              id: record.executionMailing.id,
              confirmationId: record.executionMailing.confirmationId,
              mailedAt: executionMailingEdits[0]!.effective.mailedAt,
              remark: record.executionMailing.remark ?? null,
              recordedAt: record.executionMailing.recordedAt.toISOString(),
              files: executionMailingEdits[0]!.effective.files,
            },
      closure:
        closure === null
          ? null
          : {
              ...closure,
              current: {
                ...closure.current,
                closeAt: closureEdits[0]!.effective.closeAt,
                closeAmountState: closureEdits[0]!.effective.closeAmountState,
                closeAmt: closureEdits[0]!.effective.closeAmt,
                note: closureEdits[0]!.effective.note,
                files: closureEdits[0]!.effective.files,
              },
            },
      archive,
      earlyArchive,
      earlyClosure,
      // Entry eligibility only; commands recheck source chains and financial evidence.
      canEarlyClose:
        principal === 'INTERNAL' &&
        (record.responsibleUserId === actor.userId ||
          (await this.canDepartmentAction(actor, 'case.closure.record')) ||
          (await this.canDepartmentAction(actor, 'case.archive'))) &&
        record.consolidationMembership?.isMain !== false &&
        isEarlyClosureSourceStage(record.stage) &&
        record.earlyClosure == null &&
        record.earlyArchive == null &&
        record.closure == null &&
        record.archive == null &&
        record.executionFinish == null &&
        (await this.access.canAuthorizeCase(actor, 'case.read', {
          departmentId: actor.departmentId,
          responsibleUserId: record.responsibleUserId,
          ...(record.responsibleMembership.teamId
            ? { teamId: record.responsibleMembership.teamId }
            : {}),
        })) &&
        ((await this.access.canAuthorizeCase(actor, 'case.closure.record', {
          departmentId: actor.departmentId,
          responsibleUserId: record.responsibleUserId,
          ...(record.responsibleMembership.teamId
            ? { teamId: record.responsibleMembership.teamId }
            : {}),
        })) ||
          (await this.access.canAuthorizeCase(actor, 'case.archive', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canSupplementPaymentProof:
        principal === 'INTERNAL' &&
        (record.responsibleUserId === actor.userId ||
          (await this.canDepartmentAction(
            actor,
            'case.closure.settlement.update',
          ))) &&
        ['WAITING_ARCHIVE', 'ARCHIVED'].includes(record.stage) &&
        !!closure?.current.id &&
        (await this.access.canAuthorizeCase(actor, 'case.read', {
          departmentId: actor.departmentId,
          responsibleUserId: record.responsibleUserId,
          ...(record.responsibleMembership.teamId
            ? { teamId: record.responsibleMembership.teamId }
            : {}),
        })) &&
        (await this.hasActivePayment(actor, record.id)),
      canReadClosurePaymentHistory:
        principal === 'INTERNAL' &&
        (record.responsibleUserId === actor.userId ||
          (await this.canDepartmentAction(
            actor,
            'case.closure.settlement.update',
          ))) &&
        ['WAITING_ARCHIVE', 'ARCHIVED'].includes(record.stage) &&
        !!closure?.current.id &&
        (await this.access.canAuthorizeCase(actor, 'case.read', {
          departmentId: actor.departmentId,
          responsibleUserId: record.responsibleUserId,
          ...(record.responsibleMembership.teamId
            ? { teamId: record.responsibleMembership.teamId }
            : {}),
        })) &&
        (await this.hasPaymentHistory(actor, record.id)),
      canUpdateClosureSettlement:
        principal === 'INTERNAL' &&
        (record.responsibleUserId === actor.userId ||
          (await this.canDepartmentAction(
            actor,
            'case.closure.settlement.update',
          ))) &&
        record.consolidationMembership?.isMain !== false &&
        record.stage === 'WAITING_ARCHIVE' &&
        closure?.current.toVersion === record.version &&
        (await this.access.canAuthorizeCase(actor, 'case.read', {
          departmentId: actor.departmentId,
          responsibleUserId: record.responsibleUserId,
          ...(record.responsibleMembership.teamId
            ? { teamId: record.responsibleMembership.teamId }
            : {}),
        })),
      canArchive:
        record.stage === 'WAITING_ARCHIVE' &&
        record.archive == null &&
        closure?.current.toVersion === record.version &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(actor, 'case.archive', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canEarlyArchive: false,
      canCorrectArchive:
        principal === 'INTERNAL' &&
        record.stage === 'ARCHIVED' &&
        archive?.current.toVersion === record.version &&
        (await this.access.canAuthorizeCase(actor, 'case.archive.correct', {
          departmentId: actor.departmentId,
          responsibleUserId: record.responsibleUserId,
          ...(record.responsibleMembership.teamId
            ? { teamId: record.responsibleMembership.teamId }
            : {}),
        })),
      canRecordClosure:
        (record.stage === 'WAITING_ARCHIVE' || record.stage === 'EXECUTING') &&
        closure === null &&
        ((record.executionFinish != null &&
          record.executionFinish.toVersion === record.version) ||
          (record.externalEntry?.initialStage === 'WAITING_ARCHIVE' &&
            record.executionFinish == null)) &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(actor, 'case.closure.record', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canCorrectClosure:
        principal === 'INTERNAL' &&
        record.stage === 'WAITING_ARCHIVE' &&
        closure !== null &&
        (await this.access.canAuthorizeCase(actor, 'case.closure.correct', {
          departmentId: actor.departmentId,
          responsibleUserId: record.responsibleUserId,
          ...(record.responsibleMembership.teamId
            ? { teamId: record.responsibleMembership.teamId }
            : {}),
        })),
      executionFinish:
        record.executionFinish == null
          ? null
          : {
              id: record.executionFinish.id,
              filingId: record.executionFinish.filingId,
              finishedAt: executionFinishEdits[0]!.effective.finishedAt,
              reason: executionFinishEdits[0]!.effective.reason,
              basisNote: executionFinishEdits[0]!.effective.basisNote,
              recordedAt: record.executionFinish.recordedAt.toISOString(),
              files: executionFinishEdits[0]!.effective.files,
            },
      executionFiling:
        record.executionFiling == null
          ? null
          : {
              id: record.executionFiling.id,
              mailingId: record.executionFiling.mailingId,
              submittedAt: executionFilingEdits[0]!.effective.submittedAt,
              recordedAt: record.executionFiling.recordedAt.toISOString(),
              files: executionFilingEdits[0]!.effective.files,
            },
      hearing: {
        currentArrangement:
          record.currentHearingArrangement === null
            ? null
            : {
                ...arrangement(record.currentHearingArrangement),
                hearingPlace:
                  currentHearingRecord === undefined
                    ? (record.currentHearingArrangement.hearingPlace ?? null)
                    : currentHearingRecord.effective.hearingPlace,
                judgeName:
                  currentHearingRecord === undefined
                    ? (record.currentHearingArrangement.judgeName ?? null)
                    : currentHearingRecord.effective.judgeName,
                hearingAt:
                  currentHearingRecord === undefined
                    ? (record.currentHearingArrangement.hearingAt
                        ?.toISOString()
                        .slice(0, 10) ?? null)
                    : currentHearingRecord.effective.hearingAt,
              },
        currentAdvance:
          record.currentHearingAdvance === null
            ? null
            : advance(record.currentHearingAdvance),
        arrangements: record.hearingArrangements.map(arrangement),
        advances: record.hearingAdvances.map(advance),
        corrections: record.hearingCorrections.map((value) => ({
          id: value.id,
          priorArrangementId: value.priorArrangementId,
          priorAdvanceId: value.priorAdvanceId,
          newArrangementId: value.newArrangementId,
          resultStage: value.resultStage,
          recordedAt: value.recordedAt.toISOString(),
          ...(principal === 'INTERNAL'
            ? { reason: value.reason, recordedByUserId: value.recordedByUserId }
            : {}),
        })),
      },
      judgment: {
        current:
          originalCurrentJudgment === null
            ? null
            : {
                ...originalCurrentJudgment,
                refunds: await this.refunds.listSourceItems(
                  actor,
                  id,
                  'JUDGMENT',
                  originalCurrentJudgment.id,
                ),
                ...(effectiveCurrentJudgment === undefined
                  ? {}
                  : {
                      judgmentReceivedAt:
                        effectiveCurrentJudgment.judgmentReceivedAt,
                      judgmentAmountState:
                        effectiveCurrentJudgment.judgmentAmountState,
                      judgmentAmount: effectiveCurrentJudgment.judgmentAmount,
                      paidLitigationFeeState:
                        effectiveCurrentJudgment.paidLitigationFeeState,
                      paidLitigationFee:
                        effectiveCurrentJudgment.paidLitigationFee,
                      files: effectiveCurrentJudgment.files,
                    }),
              },
        history: judgmentHistory,
        availableFiles: judgmentAvailableFiles,
      },
      judgmentNextStep: {
        current:
          nextStepHistory.find(
            (choice) => choice.id === record.currentJudgmentNextStepId,
          ) ?? null,
        history: nextStepHistory,
        revocations: (record.judgmentNextStepRevocations ?? []).map(
          (revocation) => ({
            id: revocation.id,
            choiceId: revocation.choiceId,
            fromVersion: revocation.fromVersion,
            toVersion: revocation.toVersion,
            recordedAt: revocation.recordedAt.toISOString(),
            ...(principal === 'INTERNAL'
              ? {
                  reason: revocation.reason,
                  recordedByUserId: revocation.recordedByUserId,
                }
              : {}),
          }),
        ),
      },
      secondInstance: {
        currentTrialRoundId: record.currentTrialRoundId,
        acceptances: secondAcceptanceChoices.flatMap((choice) => {
          const latest = secondAcceptanceChanges
            .filter(
              (change) =>
                change.choiceId === choice.id &&
                change.trialRoundId === choice.trialRoundId,
            )
            .at(-1);
          return latest === undefined
            ? []
            : [
                {
                  choiceId: choice.id,
                  trialRoundId: choice.trialRoundId,
                  acceptedAt:
                    latest.acceptedAt === null
                      ? null
                      : isoDate(latest.acceptedAt),
                  courtCaseNo: latest.courtCaseNo,
                  recordedAt: latest.recordedAt.toISOString(),
                },
              ];
        }),
        currentProgress:
          secondProgresses.find(
            (progress) =>
              progress.id === record.currentSecondInstanceProgressId,
          ) ?? null,
        currentResult:
          secondResults.find(
            (result) => result.id === record.currentSecondInstanceResultId,
          ) ?? null,
        rounds: record.trialRounds.map((round) => ({
          id: round.id,
          sequence: round.sequence,
          sourceResultId: round.sourceResultId,
          revokedAt: round.revokedAt?.toISOString() ?? null,
        })),
        progresses: secondProgresses,
        results: secondResults,
        revocations: record.secondInstanceResults.flatMap((result) =>
          result.revocation === null
            ? []
            : [
                {
                  id: result.revocation.id,
                  resultId: result.id,
                  fromVersion: result.revocation.fromVersion,
                  toVersion: result.revocation.toVersion,
                  recordedAt: result.revocation.recordedAt.toISOString(),
                  ...(principal === 'INTERNAL'
                    ? {
                        reason: result.revocation.reason,
                        recordedByUserId: result.revocation.recordedByUserId,
                      }
                    : {}),
                },
              ],
        ),
      },
      matchedAt: record.matchedAt?.toISOString() ?? null,
      matchedOn: record.matchedOn?.toISOString().slice(0, 10) ?? null,
      defendants: record.defendants.map((defendant) => ({
        id: defendant.id,
        kind: defendant.kind,
        name: defendant.name,
        idNo: defendant.idNo,
        phone: defendant.phone,
        address: defendant.address,
        legalRepresentative: defendant.legalRepresentative,
      })),
      disabledDefendants: await this.database.caseDefendant
        .findMany({
          where: {
            caseId: id,
            departmentId: actor.departmentId,
            disabledAt: { not: null },
          },
          select: { id: true, name: true, disabledAt: true },
          orderBy: { disabledAt: 'desc' },
          take: 20,
        })
        .then((rows) =>
          rows.map((row) => ({
            id: row.id,
            name: row.name,
            disabledAt: (row.disabledAt ?? new Date()).toISOString(),
          })),
        ),
      consolidation: record.consolidationMembership
        ? {
            isMain: record.consolidationMembership.isMain,
            defendantKind: record.consolidationMembership.defendantKind,
            defendantName: record.consolidationMembership.defendantName,
            defendantIdNo: record.consolidationMembership.defendantIdNo,
          }
        : null,
      ...(principal === 'INTERNAL'
        ? {
            recordEdits: {
              executionMailings: executionMailingEdits,
              executionFilings: executionFilingEdits,
              executionFinishes: executionFinishEdits,
              hearings: hearingEdits,
              judgments: judgmentEdits,
              closures: closureEdits,
              canSaveSecondInstanceAcceptance: canSaveSecondAcceptance,
              secondInstanceAcceptances: secondAcceptanceChoices.map(
                (choice) => {
                  const changes = secondAcceptanceChanges.filter(
                    (change) =>
                      change.choiceId === choice.id &&
                      change.trialRoundId === choice.trialRoundId,
                  );
                  const latest = changes.at(-1);
                  return {
                    choiceId: choice.id,
                    trialRoundId: choice.trialRoundId,
                    acceptanceRevision: latest?.toRevision ?? 0,
                    acceptedAt: latest?.acceptedAt
                      ? isoDate(latest.acceptedAt)
                      : null,
                    courtCaseNo: latest?.courtCaseNo ?? null,
                    canEdit:
                      canSaveSecondAcceptance &&
                      secondAcceptanceEligible(choice.id, choice.trialRoundId),
                    history: changes.map((change) => ({
                      id: change.id,
                      priorChangeId: change.priorChangeId,
                      fromRevision: change.fromRevision,
                      toRevision: change.toRevision,
                      acceptedAt:
                        change.acceptedAt === null
                          ? null
                          : isoDate(change.acceptedAt),
                      courtCaseNo: change.courtCaseNo,
                      reason: change.reason,
                      recordedAt: change.recordedAt.toISOString(),
                      recordedByUserId: change.recordedByUserId,
                    })),
                  };
                },
              ),
              canUpdateDefendantContact:
                record.defendants.length > 0 &&
                (await this.access.canAuthorizeCase(
                  actor,
                  'case.defendant-contact.update',
                  {
                    departmentId: actor.departmentId,
                    responsibleUserId: record.responsibleUserId,
                    ...(record.responsibleMembership.teamId
                      ? { teamId: record.responsibleMembership.teamId }
                      : {}),
                  },
                )),
              canCorrectAcceptance:
                record.acceptances.length > 0 &&
                (await this.access.canAuthorizeCase(
                  actor,
                  'case.acceptance.correct',
                  {
                    departmentId: actor.departmentId,
                    responsibleUserId: record.responsibleUserId,
                    ...(record.responsibleMembership.teamId
                      ? { teamId: record.responsibleMembership.teamId }
                      : {}),
                  },
                )),
              defendantContacts: record.defendants.map((defendant) => ({
                defendantId: defendant.id,
                contactRevision: defendant.contactRevision,
                history: defendant.contactChanges.map((change) => ({
                  ...change,
                  recordedAt: change.recordedAt.toISOString(),
                })),
              })),
              acceptanceCorrections: record.acceptances.map((acceptance) => ({
                acceptanceId: acceptance.id,
                trialRoundId: acceptance.trialRoundId,
                acceptanceRevision:
                  acceptance.corrections.at(-1)?.toRevision ?? 0,
                originalAcceptedAt: isoDate(acceptance.acceptedAt),
                originalCourtCaseNo: acceptance.courtCaseNo,
                originalPaymentDueAt:
                  acceptance.paymentDueAt?.toISOString().slice(0, 10) ?? null,
                history: acceptance.corrections.map((correction) => ({
                  id: correction.id,
                  priorCorrectionId: correction.priorCorrectionId,
                  fromRevision: correction.fromRevision,
                  toRevision: correction.toRevision,
                  acceptedAt: isoDate(correction.acceptedAt),
                  courtCaseNo: correction.courtCaseNo,
                  paymentDueAt:
                    correction.paymentDueAt?.toISOString().slice(0, 10) ?? null,
                  reason: correction.reason,
                  recordedAt: correction.recordedAt.toISOString(),
                  recordedByUserId: correction.recordedByUserId,
                })),
              })),
            },
          }
        : {}),
      lawyers: record.lawyers.map((assignment) => ({
        id: assignment.lawyer.id,
        fullName: assignment.lawyer.fullName,
        lawFirm: assignment.lawyer.lawFirm,
        phone: assignment.lawyer.phone,
        role: assignment.role,
        assignedAt: assignment.startedAt.toISOString(),
      })),
      canMatch:
        principal === 'INTERNAL' &&
        record.stage === 'PENDING_MATCH' &&
        record.consolidationMembership?.isMain !== false &&
        (await this.access.canAuthorizeCase(actor, 'case.match', {
          departmentId: actor.departmentId,
          responsibleUserId: record.responsibleUserId,
          ...(record.responsibleMembership.teamId
            ? { teamId: record.responsibleMembership.teamId }
            : {}),
        })),
      canConsolidate:
        principal === 'INTERNAL' &&
        record.stage === 'PENDING_MATCH' &&
        record.responsibleUserId === actor.userId &&
        record.consolidationMembership === null &&
        record.consolidationAsMain === null &&
        (await this.access.canAuthorizeCase(actor, 'case.consolidate', {
          departmentId: actor.departmentId,
          responsibleUserId: record.responsibleUserId,
          ...(record.responsibleMembership.teamId
            ? { teamId: record.responsibleMembership.teamId }
            : {}),
        })),
      canSubmitComplaint:
        record.stage === 'WAITING_COMPLAINT' &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(actor, 'case.complaint.submit', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canConfirmComplaint:
        record.stage === 'WAITING_COMPLAINT_CONFIRMATION' &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(actor, 'case.complaint.confirm', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canMailComplaint:
        record.stage === 'WAITING_COMPLAINT_STAMP' &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(actor, 'case.complaint.mail', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canSubmitFiling:
        record.stage === 'WAITING_FILING' &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(actor, 'case.filing.submit', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canRegisterAcceptance:
        record.stage === 'WAITING_FORMAL_ACCEPTANCE' &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(
            actor,
            'case.acceptance.register',
            {
              departmentId: actor.departmentId,
              responsibleUserId: record.responsibleUserId,
              ...(record.responsibleMembership.teamId
                ? { teamId: record.responsibleMembership.teamId }
                : {}),
            },
          ))),
      canUploadAcceptanceMaterials:
        (record.stage === 'WAITING_FORMAL_ACCEPTANCE' ||
          record.stage === 'WAITING_HEARING') &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(
            actor,
            'case.acceptance.register',
            {
              departmentId: actor.departmentId,
              responsibleUserId: record.responsibleUserId,
              ...(record.responsibleMembership.teamId
                ? { teamId: record.responsibleMembership.teamId }
                : {}),
            },
          ))),
      canScheduleHearing:
        record.stage === 'WAITING_HEARING' &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(actor, 'case.hearing.schedule', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canCorrectHearing:
        principal === 'INTERNAL' &&
        record.stage === 'WAITING_JUDGMENT' &&
        record.currentHearingAdvanceId !== null &&
        record.currentJudgmentId === null &&
        (await this.access.canAuthorizeCase(actor, 'case.hearing.correct', {
          departmentId: actor.departmentId,
          responsibleUserId: record.responsibleUserId,
          ...(record.responsibleMembership.teamId
            ? { teamId: record.responsibleMembership.teamId }
            : {}),
        })),
      canRegisterJudgment:
        record.stage === 'WAITING_JUDGMENT' &&
        record.currentJudgmentId === null &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(actor, 'case.judgment.register', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canCorrectJudgment:
        principal === 'INTERNAL' &&
        record.stage === 'WAITING_JUDGMENT' &&
        record.currentJudgmentId !== null &&
        record.currentJudgmentNextStepId === null &&
        (await this.access.canAuthorizeCase(actor, 'case.judgment.correct', {
          departmentId: actor.departmentId,
          responsibleUserId: record.responsibleUserId,
          ...(record.responsibleMembership.teamId
            ? { teamId: record.responsibleMembership.teamId }
            : {}),
        })),
      canChooseJudgmentNextStep:
        record.stage === 'WAITING_JUDGMENT' &&
        record.currentJudgmentId !== null &&
        record.currentJudgmentNextStepId === null &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(
            actor,
            'case.judgment.next_step',
            {
              departmentId: actor.departmentId,
              responsibleUserId: record.responsibleUserId,
              ...(record.responsibleMembership.teamId
                ? { teamId: record.responsibleMembership.teamId }
                : {}),
            },
          ))),
      canRevokeJudgmentNextStep:
        principal === 'INTERNAL' &&
        (record.stage === 'SECOND_INSTANCE' ||
          record.stage === 'WAITING_EXECUTION_DOCUMENTS') &&
        record.currentJudgmentNextStepId !== null &&
        record.judgmentNextSteps.some(
          (choice) =>
            choice.id === record.currentJudgmentNextStepId &&
            choice.next ===
              (record.stage === 'SECOND_INSTANCE' ? 'APPEAL' : 'EXECUTION'),
        ) &&
        !record.secondInstanceProgresses.some(
          (progress) => progress.choiceId === record.currentJudgmentNextStepId,
        ) &&
        !record.secondInstanceResults.some(
          (result) => result.choiceId === record.currentJudgmentNextStepId,
        ) &&
        !secondAcceptanceChanges.some(
          (change) => change.choiceId === record.currentJudgmentNextStepId,
        ) &&
        (await this.access.canAuthorizeCase(
          actor,
          'case.judgment.next_step.revoke',
          {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          },
        )),
      canSaveSecondInstance:
        record.stage === 'SECOND_INSTANCE' &&
        record.currentTrialRoundId !== null &&
        ((record.externalEntry?.initialStage === 'SECOND_INSTANCE' &&
          record.currentJudgmentNextStepId === null) ||
          record.judgmentNextSteps.some(
            (choice) =>
              choice.id === record.currentJudgmentNextStepId &&
              choice.next === 'APPEAL' &&
              choice.trialRoundId === record.currentTrialRoundId &&
              choice.judgmentId === record.currentJudgmentId,
          )) &&
        record.currentSecondInstanceResultId === null &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(
            actor,
            'case.second_instance.save',
            {
              departmentId: actor.departmentId,
              responsibleUserId: record.responsibleUserId,
              ...(record.responsibleMembership.teamId
                ? { teamId: record.responsibleMembership.teamId }
                : {}),
            },
          ))),
      canRegisterSecondInstanceResult:
        record.stage === 'SECOND_INSTANCE' &&
        record.currentTrialRoundId !== null &&
        ((record.externalEntry?.initialStage === 'SECOND_INSTANCE' &&
          record.currentJudgmentNextStepId === null) ||
          record.judgmentNextSteps.some(
            (choice) =>
              choice.id === record.currentJudgmentNextStepId &&
              choice.next === 'APPEAL' &&
              choice.trialRoundId === record.currentTrialRoundId &&
              choice.judgmentId === record.currentJudgmentId,
          )) &&
        record.currentSecondInstanceResultId === null &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(
            actor,
            'case.second_instance.result',
            {
              departmentId: actor.departmentId,
              responsibleUserId: record.responsibleUserId,
              ...(record.responsibleMembership.teamId
                ? { teamId: record.responsibleMembership.teamId }
                : {}),
            },
          ))),
      canRevokeSecondInstanceResult:
        principal === 'INTERNAL' &&
        record.currentSecondInstanceResultId !== null &&
        record.secondInstanceResults.some(
          (result) =>
            result.id === record.currentSecondInstanceResultId &&
            result.revocation === null &&
            (result.result === 'REMAND'
              ? record.stage === 'WAITING_FORMAL_ACCEPTANCE' &&
                result.childRound?.id === record.currentTrialRoundId &&
                result.childRound.revokedAt === null &&
                Object.values(result.childRound._count).every(
                  (count) => count === 0,
                )
              : record.stage === 'WAITING_EXECUTION_DOCUMENTS'),
        ) &&
        (await this.access.canAuthorizeCase(
          actor,
          'case.second_instance.result.revoke',
          {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          },
        )),
      canSubmitExecution:
        (record.stage === 'WAITING_EXECUTION_DOCUMENTS' ||
          record.stage === 'WAITING_EXECUTION_CONFIRMATION') &&
        record.currentTrialRoundId !== null &&
        ((record.externalEntry?.initialStage ===
          'WAITING_EXECUTION_DOCUMENTS' &&
          record.currentJudgmentNextStepId === null &&
          record.currentSecondInstanceResultId === null) ||
          (record.externalEntry?.initialStage === 'SECOND_INSTANCE' &&
            record.currentJudgmentNextStepId === null &&
            record.secondInstanceResults.some(
              (result) =>
                result.id === record.currentSecondInstanceResultId &&
                result.choiceId === null &&
                result.trialRoundId === record.currentTrialRoundId &&
                (result.result === 'CHANGE' || result.result === 'AFFIRM') &&
                result.revocation === null,
            )) ||
          record.judgmentNextSteps.some(
            (choice) =>
              choice.id === record.currentJudgmentNextStepId &&
              choice.trialRoundId === record.currentTrialRoundId &&
              !(record.judgmentNextStepRevocations ?? []).some(
                (revocation) => revocation.choiceId === choice.id,
              ) &&
              (choice.next === 'EXECUTION'
                ? record.currentSecondInstanceResultId === null
                : record.secondInstanceResults.some(
                    (result) =>
                      result.id === record.currentSecondInstanceResultId &&
                      result.choiceId === choice.id &&
                      result.trialRoundId === record.currentTrialRoundId &&
                      (result.result === 'CHANGE' ||
                        result.result === 'AFFIRM') &&
                      result.revocation === null,
                  )),
          )) &&
        (record.stage === 'WAITING_EXECUTION_DOCUMENTS'
          ? record.currentExecutionSubmissionId === null
          : record.currentExecutionSubmissionId !== null) &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(actor, 'case.execution.submit', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canUploadDirectExecutionMaterials:
        record.stage === 'WAITING_EXECUTION_CONFIRMATION' &&
        externalSource &&
        externalEntry.initialStage === 'WAITING_EXECUTION_CONFIRMATION' &&
        record.currentTrialRoundId !== null &&
        record.trialRounds.some(
          (round) =>
            round.id === record.currentTrialRoundId &&
            round.sequence === 1 &&
            round.origin === 'EXTERNAL_CURRENT' &&
            round.externalEntryId === externalEntry.id &&
            round.sourceResultId === null &&
            round.revokedAt === null,
        ) &&
        record.currentExecutionSubmissionId === null &&
        record.executionConfirmation === null &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(actor, 'case.execution.submit', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canConfirmExecution:
        record.stage === 'WAITING_EXECUTION_CONFIRMATION' &&
        (record.currentExecutionSubmissionId !== null ||
          record.externalEntry?.initialStage ===
            'WAITING_EXECUTION_CONFIRMATION') &&
        record.executionConfirmation === null &&
        ((record.externalEntry?.initialStage ===
          'WAITING_EXECUTION_CONFIRMATION' &&
          record.currentExecutionSubmissionId === null) ||
          executionSubmissions.some(
            (submission) =>
              submission.id === record.currentExecutionSubmissionId &&
              submission.toVersion === record.version &&
              submission.files.length > 0,
          )) &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(actor, 'case.execution.confirm', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canMailExecution:
        record.stage === 'WAITING_EXECUTION_STAMP' &&
        (record.executionConfirmation !== null ||
          record.externalEntry?.initialStage === 'WAITING_EXECUTION_STAMP') &&
        record.executionMailing === null &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(actor, 'case.execution.mail', {
            departmentId: actor.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          }))),
      canFinishExecution:
        record.stage === 'EXECUTING' &&
        ((record.executionFinish == null &&
          ((record.executionFiling != null &&
            record.executionFiling.toVersion === record.version) ||
            (record.externalEntry?.initialStage === 'EXECUTING' &&
              record.executionFiling == null)) &&
          (principal === 'LAWYER' ||
            (await this.access.canAuthorizeCase(
              actor,
              'case.execution.finish',
              {
                departmentId: actor.departmentId,
                responsibleUserId: record.responsibleUserId,
                ...(record.responsibleMembership.teamId
                  ? { teamId: record.responsibleMembership.teamId }
                  : {}),
              },
            )))) ||
          (record.executionFinish != null &&
            record.executionFinish.toVersion === record.version &&
            record.closure == null &&
            principal === 'INTERNAL' &&
            (await this.access.canAuthorizeCase(
              actor,
              'case.execution.finish.correct',
              {
                departmentId: actor.departmentId,
                responsibleUserId: record.responsibleUserId,
                ...(record.responsibleMembership.teamId
                  ? { teamId: record.responsibleMembership.teamId }
                  : {}),
              },
            )))),
      canSubmitExecutionFiling:
        record.stage === 'WAITING_EXECUTION_FILING' &&
        (record.executionMailing !== null ||
          record.externalEntry?.initialStage === 'WAITING_EXECUTION_FILING') &&
        record.executionFiling === null &&
        (principal === 'LAWYER' ||
          (await this.access.canAuthorizeCase(
            actor,
            'case.execution.filing.submit',
            {
              departmentId: actor.departmentId,
              responsibleUserId: record.responsibleUserId,
              ...(record.responsibleMembership.teamId
                ? { teamId: record.responsibleMembership.teamId }
                : {}),
            },
          ))),
      complaint:
        record.complaintSubmittedAt == null
          ? null
          : {
              amountState: record.complaintAmountState!,
              amount:
                record.complaintAmount === null
                  ? null
                  : new Prisma.Decimal(
                      record.complaintAmount.toString(),
                    ).toFixed(2),
              pendingReason: record.complaintPendingReason,
              submittedAt: record.complaintSubmittedAt.toISOString(),
              submittedOn:
                record.complaintSubmittedOn == null
                  ? null
                  : record.complaintSubmittedOn.toISOString().slice(0, 10),
              submittedByUserId: record.complaintSubmittedByUserId!,
              complaintFiles: complaintFiles
                .filter((ref) => ref.purpose === 'COMPLAINT')
                .map(file),
              authorizationFiles: complaintFiles
                .filter((ref) => ref.purpose === 'AUTHORIZATION')
                .map(file),
            },
      complaintConfirmation:
        record.complaintConfirmation == null
          ? null
          : {
              confirmedComplaintContentVersionId:
                record.complaintConfirmation.confirmedComplaintContentVersionId,
              amountState: record.complaintConfirmation.amountState,
              amount:
                record.complaintConfirmation.amount === null
                  ? null
                  : new Prisma.Decimal(
                      record.complaintConfirmation.amount.toString(),
                    ).toFixed(2),
              pendingReason: record.complaintConfirmation.pendingReason,
              changeNote: record.complaintConfirmation.changeNote,
              confirmDisclose: record.complaintConfirmation.confirmDisclose,
              bodyText: record.complaintConfirmation.bodyText,
              confirmedAt:
                record.complaintConfirmation.confirmedAt.toISOString(),
              confirmedByUserId: record.complaintConfirmation.confirmedByUserId,
              complaintFile: confirmationFile,
            },
      complaintMailing:
        record.complaintMailing == null
          ? null
          : {
              mailedAt: record.complaintMailing.mailedAt
                .toISOString()
                .slice(0, 10),
              remark: record.complaintMailing.remark,
              recordedAt: record.complaintMailing.recordedAt.toISOString(),
              recordedByUserId: record.complaintMailing.recordedByUserId,
              actorType: record.complaintMailing.actorType,
              receiptFiles: receiptFiles.map((ref) => ({
                materialId: ref.materialId,
                contentVersionId: ref.contentVersionId,
                originalFilename: ref.originalFilename,
                mimeType: ref.mimeType,
              })),
            },
      filingSubmission:
        record.filingSubmission == null
          ? null
          : {
              court: {
                id: record.filingSubmission.courtId,
                name: record.filingSubmission.courtName,
              },
              submittedAt: record.filingSubmission.submittedAt
                .toISOString()
                .slice(0, 10),
              recordedAt: record.filingSubmission.recordedAt.toISOString(),
              recordedByUserId: record.filingSubmission.recordedByUserId,
              mediationNo: record.filingSubmission.mediationNo,
              claimAmount:
                record.filingSubmission.claimAmount?.toFixed(2) ?? null,
              evidenceFiles: filingFiles
                .filter((ref) => ref.purpose === 'FILING_EVIDENCE')
                .map(file),
              screenshotFiles: filingFiles
                .filter((ref) => ref.purpose === 'FILING_SCREENSHOT')
                .map(file),
            },
      acceptance:
        record.acceptance == null
          ? null
          : {
              id: record.acceptance.id,
              trialRoundId: record.acceptance.trialRoundId,
              court:
                record.acceptance.court ??
                (record.filingSubmission === null
                  ? null
                  : {
                      id: record.filingSubmission.courtId,
                      name: record.filingSubmission.courtName,
                    }),
              acceptedAt: (
                record.acceptance.corrections.at(-1)?.acceptedAt ??
                record.acceptance.acceptedAt
              )
                .toISOString()
                .slice(0, 10),
              courtCaseNo:
                record.acceptance.corrections.at(-1)?.courtCaseNo ??
                record.acceptance.courtCaseNo,
              paymentDueAt:
                (record.acceptance.corrections.length === 0
                  ? record.acceptance.paymentDueAt
                  : record.acceptance.corrections.at(-1)?.paymentDueAt
                )
                  ?.toISOString()
                  .slice(0, 10) ?? null,
              recordedAt: record.acceptance.recordedAt.toISOString(),
              recordedByUserId: record.acceptance.recordedByUserId,
              files: record.acceptance.versions.map((version) => ({
                category: version.category,
                materialId: version.materialId,
                contentVersionId: version.contentVersionId,
                originalFilename: version.contentVersion.originalFilename,
                mimeType: version.contentVersion.mimeType,
              })),
            },
      acceptances: record.acceptances.map((value) => ({
        id: value.id,
        trialRoundId: value.trialRoundId,
        court:
          value.court ??
          (record.filingSubmission == null
            ? null
            : {
                id: record.filingSubmission.courtId,
                name: record.filingSubmission.courtName,
              }),
        acceptedAt: (value.corrections.at(-1)?.acceptedAt ?? value.acceptedAt)
          .toISOString()
          .slice(0, 10),
        courtCaseNo: value.corrections.at(-1)?.courtCaseNo ?? value.courtCaseNo,
        paymentDueAt:
          (value.corrections.length === 0
            ? value.paymentDueAt
            : value.corrections.at(-1)?.paymentDueAt
          )
            ?.toISOString()
            .slice(0, 10) ?? null,
        recordedAt: value.recordedAt.toISOString(),
        ...(principal === 'INTERNAL'
          ? { recordedByUserId: value.recordedByUserId }
          : {}),
        files: value.versions.map((version) => ({
          category: version.category,
          materialId: version.materialId,
          contentVersionId: version.contentVersionId,
          originalFilename: version.contentVersion.originalFilename,
          mimeType: version.contentVersion.mimeType,
        })),
      })),
      acceptanceMaterials: Object.fromEntries(
        (
          ['ACCEPTANCE_NOTICE', 'PAYMENT_LIST', 'SERVICE_DOCUMENT'] as const
        ).map((category) => [
          category,
          {
            available: acceptanceOwned.items
              .filter((material) => material.category === category)
              .flatMap((material) =>
                material.contentVersions
                  .filter(
                    (version) =>
                      (record.acceptance == null ||
                        version.createdAt <= record.acceptance.recordedAt) &&
                      !acceptanceFrozenIds.has(version.id),
                  )
                  .map((version) => ({
                    materialId: material.id,
                    contentVersionId: version.id,
                    originalFilename: version.originalFilename,
                    mimeType: version.mimeType,
                  })),
              ),
            frozen: acceptanceFrozen
              .filter((ref) => ref.purpose === category)
              .map(file),
            later:
              record.acceptance == null
                ? []
                : acceptanceOwned.items
                    .filter((material) => material.category === category)
                    .flatMap((material) =>
                      material.contentVersions
                        .filter(
                          (version) =>
                            version.createdAt > record.acceptance!.recordedAt,
                        )
                        .map((version) => ({
                          materialId: material.id,
                          contentVersionId: version.id,
                          originalFilename: version.originalFilename,
                          mimeType: version.mimeType,
                        })),
                    ),
          },
        ]),
      ),
      createdAt: record.createdAt.toISOString(),
      courtCaseNo: record.courtCaseNo,
      judgeName:
        (currentHearingRecord !== undefined
          ? currentHearingRecord.effective.judgeName
          : record.currentHearingArrangement?.judgeName) ??
        record.judgeName ??
        null,
      courtName:
        record.acceptance?.court?.name ??
        record.filingSubmission?.courtName ??
        legacyCourt?.name ??
        null,
      courtProvince: legacyCourt?.province ?? null,
      // 旧库迁移快照（只读展示）
      // 历史实收流水（旧库 ip_payment_case 迁移，收款方无来源，标记待核）
      legacyPayments: record.legacyPayments.map((payment) => ({
        legacyPaymentId: payment.legacyPaymentId,
        amount: payment.amount.toFixed(2),
        paidOn: payment.paidOn?.toISOString().slice(0, 10) ?? null,
        payer: payment.payer,
        note: payment.note,
        verified: payment.verified,
      })),
      // 历史外录案件商品（旧库 ip_case_tort 迁移，无来源线索时独立展示）
      legacyProducts: record.legacyProducts.map((product) => ({
        legacyTortId: product.legacyTortId,
        title: product.title,
        url: product.url,
        quantity: product.quantity.toFixed(2),
        unitPrice: product.unitPrice.toFixed(2),
        commentCount: product.commentCount.toFixed(2),
        estimatedAmount: product.estimatedAmount.toFixed(2),
        tortNotes: product.tortNotes ?? null,
        orderSpecs: product.orderSpecs ?? null,
        orderAmount: product.orderAmount?.toFixed(2) ?? null,
        orderExpress: product.orderExpress ?? null,
        orderTracking: product.orderTracking ?? null,
        orderStatus: product.orderStatus ?? null,
        exhibitNumber: product.exhibitNumber ?? null,
        exhibitShelf: product.exhibitShelf ?? null,
        exhibitOutbound: product.exhibitOutbound ?? null,
        returnAmount: product.returnAmount?.toFixed(2) ?? null,
        returnShipping: product.returnShipping?.toFixed(2) ?? null,
      })),
      legacyFacts: {
        prepayOn: record.legacyPrepayOn?.toISOString().slice(0, 10) ?? null,
        courtFeeOn: record.legacyCourtFeeOn?.toISOString().slice(0, 10) ?? null,
        customerSettlement: record.legacyCustomerSettlement ?? null,
        customerSettleNote: record.legacyCustomerSettleNote ?? null,
        lawyerSettlement: record.legacyLawyerSettlement ?? null,
        lawyerSettleNote: record.legacyLawyerSettleNote ?? null,
        submitRegisterOn:
          record.legacySubmitRegisterOn?.toISOString().slice(0, 10) ?? null,
        pleadingsApproveOn:
          record.legacyPleadingsApproveOn?.toISOString().slice(0, 10) ?? null,
        pleadingsConfirmOn:
          record.legacyPleadingsConfirmOn?.toISOString().slice(0, 10) ?? null,
        pleadingsLawyerOn:
          record.legacyPleadingsLawyerOn?.toISOString().slice(0, 10) ?? null,
        mediationNo: record.legacyMediationNo ?? null,
        hearingOn: record.legacyHearingOn?.toISOString().slice(0, 10) ?? null,
        notarizationNumber: record.legacyNotarizationNumber ?? null,
        executionNo: record.legacyExecutionNo ?? null,
        executionOn:
          record.legacyExecutionOn?.toISOString().slice(0, 10) ?? null,
        notarizationType: record.legacyNotarizationType ?? null,
        notarizationPlatform: record.legacyNotarizationPlatform ?? null,
        notaryOffice: record.legacyNotaryOffice ?? null,
        senderName: record.legacySenderName ?? null,
        senderPhone: record.legacySenderPhone ?? null,
        senderAddress: record.legacySenderAddress ?? null,
        senderTracking: record.legacySenderTracking ?? null,
        forensicsOpenOn:
          record.legacyForensicsOpenOn?.toISOString().slice(0, 10) ?? null,
        forensicsConfirmOn:
          record.legacyForensicsConfirmOn?.toISOString().slice(0, 10) ?? null,
        forensicsApproveOn:
          record.legacyForensicsApproveOn?.toISOString().slice(0, 10) ?? null,
        forensicsCheckOpinion: record.legacyForensicsCheckOpinion ?? null,
        forensicsCheckNote: record.legacyForensicsCheckNote ?? null,
        forensicsCheckResult: record.legacyForensicsCheckResult ?? null,
        forensicsCheckInfo: record.legacyForensicsCheckInfo ?? null,
        clueFoundOn:
          record.legacyClueFoundOn?.toISOString().slice(0, 10) ?? null,
        clueSource: record.legacyClueSource ?? null,
        cluePushOn: record.legacyCluePushOn?.toISOString().slice(0, 10) ?? null,
        clueConfirmOn:
          record.legacyClueConfirmOn?.toISOString().slice(0, 10) ?? null,
        clueApproveOn:
          record.legacyClueApproveOn?.toISOString().slice(0, 10) ?? null,
        cluePurchaseOn:
          record.legacyCluePurchaseOn?.toISOString().slice(0, 10) ?? null,
        clueCheckOpinion: record.legacyClueCheckOpinion ?? null,
        clueCheckNote: record.legacyClueCheckNote ?? null,
        clueNotes: record.legacyClueNotes ?? null,
        secondInstanceCourt: record.legacySecondInstanceCourt ?? null,
        secondInstanceCaseNo: record.legacySecondInstanceCaseNo ?? null,
        secondInstanceJudge: record.legacySecondInstanceJudge ?? null,
        secondInstanceAcceptedOn:
          record.legacySecondInstanceAcceptedOn?.toISOString().slice(0, 10) ??
          null,
        secondInstanceHearingOn:
          record.legacySecondInstanceHearingOn?.toISOString().slice(0, 10) ??
          null,
        secondInstanceRemark: record.legacySecondInstanceRemark ?? null,
        judgmentResult: record.legacyJudgmentResult ?? null,
        judgmentDate:
          record.legacyJudgmentDate?.toISOString().slice(0, 10) ?? null,
        judgmentEffectiveOn:
          record.legacyJudgmentEffectiveOn?.toISOString().slice(0, 10) ?? null,
        judgmentAmount: record.legacyJudgmentAmount?.toFixed(2) ?? null,
        secondJudgmentResult: record.legacySecondJudgmentResult ?? null,
        secondJudgmentDate:
          record.legacySecondJudgmentDate?.toISOString().slice(0, 10) ?? null,
        secondJudgmentEffectiveOn:
          record.legacySecondJudgmentEffectiveOn?.toISOString().slice(0, 10) ??
          null,
        finalJudgmentAmount:
          record.legacyFinalJudgmentAmount?.toFixed(2) ?? null,
        judgmentRemark: record.legacyJudgmentRemark ?? null,
        closureMethod: record.legacyClosureMethod ?? null,
        closureDate:
          record.legacyClosureDate?.toISOString().slice(0, 10) ?? null,
        closureAmount: record.legacyClosureAmount?.toFixed(2) ?? null,
        closureRemark: record.legacyClosureRemark ?? null,
      },
      disclosure:
        record.disclosure === null
          ? null
          : {
              id: record.disclosure.id,
              license: record.disclosure.license,
              entityName: record.disclosure.entityName,
              address: record.disclosure.address,
              entityType: record.disclosure.entityType,
              idNumber: record.disclosure.idNumber,
              legalPerson: record.disclosure.legalPerson,
              phone: record.disclosure.phone,
              emergencyPhone: record.disclosure.emergencyPhone,
              extraInfo: record.disclosure.extraInfo,
              salesAmount: record.disclosure.salesAmount,
              disclosedOn:
                record.disclosure.disclosedOn?.toISOString().slice(0, 10) ??
                null,
            },
      department: record.department,
      customer: record.customer,
      rightsHolder: record.rightsHolder,
      owner: record.owner,
      origin:
        externalEntry === null
          ? { kind: 'NOTARY' as const }
          : {
              kind: 'EXTERNAL_ENTRY' as const,
              entryId: externalEntry.id,
              entryKind: externalEntry.entryKind,
              initialStage: externalEntry.initialStage,
              stageReachedOn: externalEntry.stageReachedOn
                .toISOString()
                .slice(0, 10),
              source: externalEntry.source,
              reason: externalEntry.reason,
              recordedAt: externalEntry.recordedAt.toISOString(),
              recordedByUserId: externalEntry.recordedByUserId,
              known: normalizeExternalKnown(externalEntry.known),
            },
      sourceLead:
        record.sourceLead === null
          ? null
          : {
              id: record.sourceLead.id,
              businessNo: record.sourceLead.businessNo,
            },
      sourceNotaryMatter:
        record.sourceNotaryMatter === null
          ? null
          : {
              id: record.sourceNotaryMatter.id,
              businessNo: record.sourceNotaryMatter.businessNo,
            },
      certificate:
        record.certificate === null
          ? null
          : {
              certificateNo: record.certificate.certificateNo,
              certificateDate: record.certificate.certificateDate
                .toISOString()
                .slice(0, 10),
              issuedAt: record.certificate.issuedAt.toISOString(),
              needDisclose: record.certificate.needDisclose,
              files: frozen
                .filter((ref) => ref.purpose === 'NOTARY_CERTIFICATE')
                .map(file),
              disclosureFiles: frozen
                .filter((ref) => ref.purpose === 'NOTARY_DISCLOSURE')
                .map(file),
            },
      fees:
        record.certificate === null || record.sourceNotaryMatter === null
          ? []
          : [
              ...record.certificate.fees.map((fee) => ({
                category: fee.category,
                state: fee.state,
                amount:
                  fee.amount === null
                    ? null
                    : new Prisma.Decimal(fee.amount.toString()).toFixed(2),
                sourceType: 'NOTARY_CERTIFICATE_FEE' as const,
                sourceId: record.certificate!.id,
              })),
              {
                category: 'SAMPLE' as const,
                state: sample?.sampleFeeState ?? 'PENDING',
                amount:
                  sample?.sampleFeeAmount === null || sample === null
                    ? null
                    : new Prisma.Decimal(
                        sample.sampleFeeAmount.toString(),
                      ).toFixed(2),
                sourceType: 'NOTARY_MATTER_EVIDENCE' as const,
                sourceId: record.sourceNotaryMatter.id,
              },
            ].sort(
              (a, b) =>
                ['NOTARY', 'SAMPLE', 'INVESTIGATION', 'DISCLOSURE'].indexOf(
                  a.category,
                ) -
                ['NOTARY', 'SAMPLE', 'INVESTIGATION', 'DISCLOSURE'].indexOf(
                  b.category,
                ),
            ),
    };
    if (principal === 'LAWYER') {
      const archiveVersion = (
        v: NonNullable<typeof detail.archive>['current'],
      ) => ({
        id: v.id,
        kind: v.kind,
        priorVersionId: v.priorVersionId,
        closureVersionId: v.closureVersionId,
        fromVersion: v.fromVersion,
        toVersion: v.toVersion,
        archiveAt: v.archiveAt,
        archiveType: v.archiveType,
        archiveReason: v.archiveReason,
        archiveNote: v.archiveNote ?? null,
        recordedAt: v.recordedAt,
      });
      const closureVersion = (
        version: NonNullable<typeof detail.closure>['current'],
      ) => ({
        id: version.id,
        kind: version.kind,
        priorVersionId: version.priorVersionId,
        finishId: version.finishId,
        fromVersion: version.fromVersion,
        toVersion: version.toVersion,
        closeAt: version.closeAt,
        closeAmountState: version.closeAmountState,
        closeAmt: version.closeAmt,
        note: version.note,
        recordedAt: version.recordedAt,
        files: version.files,
      });
      return {
        id: detail.id,
        businessNo: detail.businessNo,
        stage: detail.stage,
        version: detail.version,
        origin:
          externalEntry === null
            ? { kind: 'NOTARY' as const }
            : {
                kind: 'EXTERNAL_ENTRY' as const,
                entryKind: externalEntry.entryKind,
                initialStage: externalEntry.initialStage,
                stageReachedOn: externalEntry.stageReachedOn
                  .toISOString()
                  .slice(0, 10),
              },
        matchedAt: detail.matchedAt,
        matchedOn: detail.matchedOn,
        defendants: detail.defendants,
        lawyers: detail.lawyers.filter((lawyer) => lawyer.role === 'PRIMARY'),
        canMatch: false,
        canSubmitComplaint: detail.canSubmitComplaint,
        canConfirmComplaint: detail.canConfirmComplaint,
        canMailComplaint: detail.canMailComplaint,
        canSubmitFiling: detail.canSubmitFiling,
        canRegisterAcceptance: detail.canRegisterAcceptance,
        canUploadAcceptanceMaterials: detail.canUploadAcceptanceMaterials,
        canScheduleHearing: detail.canScheduleHearing,
        canCorrectHearing: false,
        canRegisterJudgment: detail.canRegisterJudgment,
        canCorrectJudgment: false,
        canChooseJudgmentNextStep: detail.canChooseJudgmentNextStep,
        canRevokeJudgmentNextStep: false,
        canSaveSecondInstance: detail.canSaveSecondInstance,
        canRegisterSecondInstanceResult: detail.canRegisterSecondInstanceResult,
        canRevokeSecondInstanceResult: false,
        canSubmitExecution: detail.canSubmitExecution,
        canUploadDirectExecutionMaterials:
          detail.canUploadDirectExecutionMaterials,
        canConfirmExecution: detail.canConfirmExecution,
        canMailExecution: detail.canMailExecution,
        canSubmitExecutionFiling: detail.canSubmitExecutionFiling,
        canFinishExecution: detail.canFinishExecution,
        canEarlyClose: false,
        canUpdateClosureSettlement: false,
        canSupplementPaymentProof: false,
        canReadClosurePaymentHistory: false,
        canRecordClosure: detail.canRecordClosure,
        canCorrectClosure: false,
        canArchive: detail.canArchive,
        canEarlyArchive: false,
        canCorrectArchive: false,
        archive:
          detail.archive === null
            ? null
            : {
                id: detail.archive.id,
                closureId: detail.archive.closureId,
                closureVersionId: detail.archive.closureVersionId,
                current: archiveVersion(detail.archive.current),
                history: detail.archive.history.map(archiveVersion),
              },
        earlyArchive:
          detail.earlyArchive === null
            ? null
            : {
                id: detail.earlyArchive.id,
                fromStage: detail.earlyArchive.fromStage,
                fromVersion: detail.earlyArchive.fromVersion,
                toVersion: detail.earlyArchive.toVersion,
                archiveAt: detail.earlyArchive.archiveAt,
                reason: detail.earlyArchive.reason,
                recordedAt: detail.earlyArchive.recordedAt,
              },
        earlyClosure: detail.earlyClosure,
        closure:
          detail.closure === null
            ? null
            : {
                id: detail.closure.id,
                finishId: detail.closure.finishId,
                current: closureVersion(detail.closure.current),
                history: detail.closure.history.map(closureVersion),
              },
        hearing: detail.hearing,
        judgment: detail.judgment,
        judgmentNextStep: detail.judgmentNextStep,
        secondInstance: detail.secondInstance,
        executionSubmission: detail.executionSubmission,
        executionConfirmation:
          detail.executionConfirmation === null
            ? null
            : {
                id: detail.executionConfirmation.id,
                submissionId: detail.executionConfirmation.submissionId,
                confirmedAt: detail.executionConfirmation.confirmedAt,
                files: detail.executionConfirmation.files,
              },
        executionMailing: detail.executionMailing,
        executionFiling: detail.executionFiling,
        executionFilingFollowups: detail.executionFilingFollowups,
        executionFinish: detail.executionFinish,
        complaint:
          detail.complaint === null
            ? null
            : {
                amountState: detail.complaint.amountState,
                amount: detail.complaint.amount,
                pendingReason: detail.complaint.pendingReason,
                submittedAt: detail.complaint.submittedAt,
                complaintFiles: detail.complaint.complaintFiles,
                authorizationFiles: detail.complaint.authorizationFiles,
              },
        complaintConfirmation:
          detail.complaintConfirmation === null
            ? null
            : {
                confirmedComplaintContentVersionId:
                  detail.complaintConfirmation
                    .confirmedComplaintContentVersionId,
                amountState: detail.complaintConfirmation.amountState,
                amount: detail.complaintConfirmation.amount,
                pendingReason: detail.complaintConfirmation.pendingReason,
                changeNote: detail.complaintConfirmation.changeNote,
                confirmDisclose: detail.complaintConfirmation.confirmDisclose,
                confirmedAt: detail.complaintConfirmation.confirmedAt,
                complaintFile: detail.complaintConfirmation.complaintFile,
              },
        complaintMailing:
          detail.complaintMailing === null
            ? null
            : {
                mailedAt: detail.complaintMailing.mailedAt,
                remark: detail.complaintMailing.remark,
                recordedAt: detail.complaintMailing.recordedAt,
                actorType: detail.complaintMailing.actorType,
                receiptFiles: detail.complaintMailing.receiptFiles,
              },
        filingSubmission:
          detail.filingSubmission === null
            ? null
            : {
                court: detail.filingSubmission.court,
                submittedAt: detail.filingSubmission.submittedAt,
                recordedAt: detail.filingSubmission.recordedAt,
                mediationNo: detail.filingSubmission.mediationNo,
                claimAmount: detail.filingSubmission.claimAmount,
                evidenceFiles: detail.filingSubmission.evidenceFiles,
                screenshotFiles: detail.filingSubmission.screenshotFiles,
              },
        acceptance:
          detail.acceptance === null
            ? null
            : {
                id: detail.acceptance.id,
                trialRoundId: detail.acceptance.trialRoundId,
                court: detail.acceptance.court,
                acceptedAt: detail.acceptance.acceptedAt,
                paymentDueAt: detail.acceptance.paymentDueAt,
                courtCaseNo: detail.acceptance.courtCaseNo,
                recordedAt: detail.acceptance.recordedAt,
                files: detail.acceptance.files,
              },
        acceptances: detail.acceptances,
        acceptanceMaterials: detail.acceptanceMaterials,
        courtCaseNo: detail.courtCaseNo,
        customer: detail.customer,
        rightsHolder: detail.rightsHolder,
        certificate: detail.certificate,
        createdAt: detail.createdAt,
      };
    }
    return detail;
  }

  private forbidden() {
    return new ForbiddenException({
      code: 'ACTION_FORBIDDEN',
      message: '无权访问案件',
    });
  }
}
