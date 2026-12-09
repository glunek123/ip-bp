import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccessControlService } from '../../access-control/access-control.service';
import { ActorContext } from '../../access-control/actor-context';
import { DatabaseService } from '../../database/database.service';
import { Prisma, type CaseStage } from '../../generated/prisma/client';
import {
  CASE_SECTION_FACT_KEYS,
  CASE_SECTION_LABELS,
  LEGACY_FACT_FIELD_BY_KEY,
  legacyFactValue,
  type CaseSectionKey,
  type LegacyFactChange,
} from './case-legacy-fact-fields';

export const EDITABLE_CASE_STAGES = [
  'PENDING_MATCH',
  'WAITING_COMPLAINT',
  'WAITING_COMPLAINT_CONFIRMATION',
  'WAITING_COMPLAINT_STAMP',
  'WAITING_FILING',
  'WAITING_FORMAL_ACCEPTANCE',
  'WAITING_HEARING',
  'WAITING_JUDGMENT',
  'SECOND_INSTANCE',
  'WAITING_EXECUTION_DOCUMENTS',
  'WAITING_EXECUTION_CONFIRMATION',
  'WAITING_EXECUTION_STAMP',
  'WAITING_EXECUTION_FILING',
  'EXECUTING',
] as const;

export type EditableCaseStage = (typeof EDITABLE_CASE_STAGES)[number];

export const CASE_STAGE_LABELS: Record<CaseStage, string> = {
  PENDING_MATCH: '待匹配',
  WAITING_COMPLAINT: '待写诉状',
  WAITING_COMPLAINT_CONFIRMATION: '诉状待确认',
  WAITING_COMPLAINT_STAMP: '诉状待盖章',
  WAITING_FILING: '待提交立案',
  WAITING_FORMAL_ACCEPTANCE: '待正式立案',
  WAITING_HEARING: '待开庭',
  WAITING_JUDGMENT: '待判决',
  SECOND_INSTANCE: '二审',
  WAITING_EXECUTION_DOCUMENTS: '待写执行材料',
  WAITING_EXECUTION_CONFIRMATION: '执行材料待确认',
  WAITING_EXECUTION_STAMP: '执行材料待盖章',
  WAITING_EXECUTION_FILING: '待申请执行',
  EXECUTING: '强制执行中',
  WAITING_ARCHIVE: '待归档',
  ARCHIVED: '已归档',
};

export type CaseStageEditInput = {
  stage: EditableCaseStage;
  reason?: string | null;
};

export type CaseStageEditResult = {
  id: string;
  stage: CaseStage;
  version: number;
  auditEventId: string | null;
};

export type CaseSectionEditInput = {
  section: CaseSectionKey;
  reason?: string | null;
  fields: Record<string, string | null>;
};

export type CaseSectionEditResult = {
  id: string;
  updatedCount: number;
  auditEventId: string | null;
};

/** 操作记录里展示的卡片更正留痕。 */
export type CaseSectionEditRecord = {
  id: string;
  action: string;
  section: string | null;
  sectionLabel: string | null;
  reason: string | null;
  changes: Array<{
    key: string;
    label: string;
    before: string | null;
    after: string | null;
  }>;
  recordedAt: string;
  actorName: string | null;
};

/**
 * 折叠卡片原位更正：只写「事实/联系/备注」补充列，
 * 不触碰 stage、archiveState、closureState 等工作流状态字段。
 */
@Injectable()
export class CaseSectionInlineEditService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: AccessControlService,
  ) {}

  private async authorizeCaseEdit(actor: ActorContext, caseId: string) {
    // 内部账号才能更正案件卡片；律师端、客户端、公证处端一律拒绝。
    if (actor.lawyerAccountId || actor.clientCustomerId || actor.notaryOfficeId)
      throw new ForbiddenException({ code: 'CASE_ACTION_FORBIDDEN' });
    const found = await this.db.case.findFirst({
      where: { id: caseId, departmentId: actor.departmentId },
      select: {
        id: true,
        departmentId: true,
        responsibleUserId: true,
        responsibleMembership: { select: { teamId: true } },
      },
    });
    if (!found) throw new NotFoundException({ code: 'CASE_NOT_FOUND' });
    await this.access.authorizeCase(actor, 'case.routine.edit', {
      departmentId: found.departmentId,
      responsibleUserId: found.responsibleUserId,
      ...(found.responsibleMembership?.teamId
        ? { teamId: found.responsibleMembership.teamId }
        : {}),
    });
    return found;
  }

  /**
   * 卡片更正留痕列表：只给内部账号看，外部视角不暴露运营更正记录。
   */
  async list(
    actor: ActorContext,
    caseId: string,
  ): Promise<CaseSectionEditRecord[]> {
    // 内部账号才能更正案件卡片；律师端、客户端、公证处端一律拒绝。
    if (actor.lawyerAccountId || actor.clientCustomerId || actor.notaryOfficeId)
      throw new ForbiddenException({ code: 'CASE_ACTION_FORBIDDEN' });
    const found = await this.db.case.findFirst({
      where: { id: caseId, departmentId: actor.departmentId },
      select: {
        id: true,
        departmentId: true,
        responsibleUserId: true,
        responsibleMembership: { select: { teamId: true } },
      },
    });
    if (!found) throw new NotFoundException({ code: 'CASE_NOT_FOUND' });
    await this.access.authorizeCase(actor, 'case.read', {
      departmentId: found.departmentId,
      responsibleUserId: found.responsibleUserId,
      ...(found.responsibleMembership?.teamId
        ? { teamId: found.responsibleMembership.teamId }
        : {}),
    });

    const rows = await this.db.auditEvent.findMany({
      where: {
        resourceType: 'CASE',
        resourceId: caseId,
        action: {
          in: [
            'case.section.edited',
            'case.legacy_facts.edited',
            'case.legacy_products.edited',
          ],
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        action: true,
        details: true,
        createdAt: true,
        actorUser: { select: { displayName: true } },
      },
    });
    return rows.map((row) => {
      const details = (row.details ?? {}) as {
        section?: string;
        sectionLabel?: string;
        reason?: string;
        changes?: CaseSectionEditRecord['changes'];
      };
      return {
        id: row.id,
        action: row.action,
        section: details.section ?? null,
        sectionLabel: details.sectionLabel ?? null,
        reason: details.reason ?? null,
        changes: Array.isArray(details.changes) ? details.changes : [],
        recordedAt: row.createdAt.toISOString(),
        actorName: row.actorUser?.displayName ?? null,
      };
    });
  }

  async update(
    actor: ActorContext,
    caseId: string,
    input: CaseSectionEditInput,
  ): Promise<CaseSectionEditResult> {
    await this.authorizeCaseEdit(actor, caseId);

    const allowedKeys: readonly string[] =
      CASE_SECTION_FACT_KEYS[input.section];
    if (!allowedKeys)
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '未知的卡片分区',
      });
    const submitted = Object.entries(input.fields ?? {});
    const unknown = submitted
      .map(([key]) => key)
      .filter((key) => !allowedKeys.includes(key));
    if (unknown.length > 0)
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: `字段不属于「${CASE_SECTION_LABELS[input.section]}」：${unknown.join('、')}`,
      });

    const data: Record<string, Date | string | null> = {};
    for (const [key, raw] of submitted) {
      const field = LEGACY_FACT_FIELD_BY_KEY.get(key);
      if (!field) continue;
      if (raw !== null && typeof raw !== 'string')
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `字段「${field.label}」的值必须是文本`,
        });
      const limit = field.maxLength ?? 2000;
      if (typeof raw === 'string' && raw.length > limit)
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `字段「${field.label}」超过 ${limit} 字上限`,
        });
      data[field.column] = field.parse(raw);
    }
    if (Object.keys(data).length === 0)
      return { id: caseId, updatedCount: 0, auditEventId: null };

    const reason = (input.reason ?? '').trim() || '运营卡片更正（未填写原因）';

    return this.db.$transaction(async (tx) => {
      const columns = Object.keys(data);
      const before = (await tx.case.findUnique({
        where: { id: caseId },
        select: {
          ...Object.fromEntries(columns.map((column) => [column, true])),
          ...(Object.prototype.hasOwnProperty.call(data, 'courtCaseNo')
            ? {
                currentAcceptanceId: true,
                externalEntry: { select: { id: true, known: true } },
              }
            : {}),
        } as unknown as Prisma.CaseSelect,
      })) as unknown as
        | (Record<string, unknown> & {
            currentAcceptanceId?: string | null;
            externalEntry?: { id: string; known: unknown } | null;
          })
        | null;

      if (Object.prototype.hasOwnProperty.call(data, 'courtCaseNo')) {
        if (before?.currentAcceptanceId) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message: '已正式受理的案件请通过「更正已登记受理」修改案号',
          });
        }
        if (!before?.externalEntry && data.courtCaseNo !== null) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message: '尚未正式立案的案件请先通过正式受理登记案号',
          });
        }
      }

      // 先比对再写：没有实际变化就不落库，也不写空审计。
      const changes: LegacyFactChange[] = [];
      for (const [key] of submitted) {
        const field = LEGACY_FACT_FIELD_BY_KEY.get(key);
        if (!field || !(field.column in data)) continue;
        const from = legacyFactValue(before?.[field.column]);
        const to = legacyFactValue(data[field.column]);
        if (from !== to)
          changes.push({ key, label: field.label, before: from, after: to });
      }
      if (changes.length === 0)
        return { id: caseId, updatedCount: 0, auditEventId: null };

      await tx.case.update({ where: { id: caseId }, data });

      if (
        Object.prototype.hasOwnProperty.call(data, 'courtCaseNo') &&
        before?.externalEntry &&
        before.externalEntry.known &&
        typeof before.externalEntry.known === 'object' &&
        !Array.isArray(before.externalEntry.known)
      ) {
        const nextKnown = {
          ...(before.externalEntry.known as Record<string, unknown>),
        };
        if (data.courtCaseNo === null) delete nextKnown.courtCaseNo;
        else nextKnown.courtCaseNo = data.courtCaseNo;
        await tx.caseExternalEntry.update({
          where: { id: before.externalEntry.id },
          data: { known: nextKnown as Prisma.InputJsonValue },
        });
      }

      const audit = await tx.auditEvent.create({
        data: {
          departmentId: actor.departmentId,
          actorUserId: actor.userId,
          internalActorUserId: actor.userId,
          resourceType: 'CASE',
          resourceId: caseId,
          action: 'case.section.edited',
          details: {
            section: input.section,
            sectionLabel: CASE_SECTION_LABELS[input.section],
            reason,
            changes,
          },
        },
        select: { id: true },
      });
      return {
        id: caseId,
        updatedCount: changes.length,
        auditEventId: audit.id,
      };
    });
  }

  /**
   * 卡片原位更正案件进展：仅限非结案/非归档阶段且无终局记录的案件。
   */
  async updateStage(
    actor: ActorContext,
    caseId: string,
    input: CaseStageEditInput,
  ): Promise<CaseStageEditResult> {
    await this.authorizeCaseEdit(actor, caseId);

    const reason = (input.reason ?? '').trim() || '运营卡片更正案件进展';

    return this.db.$transaction(async (tx) => {
      const current = await tx.case.findUnique({
        where: { id: caseId },
        select: {
          stage: true,
          version: true,
          archive: { select: { id: true } },
          earlyArchive: { select: { id: true } },
          closure: { select: { id: true } },
          earlyClosure: { select: { id: true } },
          executionFinish: { select: { id: true } },
        },
      });
      if (!current) throw new NotFoundException({ code: 'CASE_NOT_FOUND' });

      if (
        current.stage === 'WAITING_ARCHIVE' ||
        current.stage === 'ARCHIVED' ||
        current.archive ||
        current.earlyArchive ||
        current.closure ||
        current.earlyClosure ||
        current.executionFinish
      ) {
        throw new BadRequestException({
          code: 'CASE_STAGE_EDIT_FORBIDDEN',
          message:
            '待归档／已归档或已进入结案阶段的案件，请通过结案、归档或撤销归档流程变更进展',
        });
      }

      if (current.stage === input.stage) {
        return {
          id: caseId,
          stage: current.stage,
          version: current.version,
          auditEventId: null,
        };
      }

      const updated = await tx.case.update({
        where: { id: caseId },
        data: {
          stage: input.stage,
          version: { increment: 1 },
        },
        select: { stage: true, version: true },
      });

      const audit = await tx.auditEvent.create({
        data: {
          departmentId: actor.departmentId,
          actorUserId: actor.userId,
          internalActorUserId: actor.userId,
          resourceType: 'CASE',
          resourceId: caseId,
          action: 'case.section.edited',
          details: {
            section: 'case-info',
            sectionLabel: CASE_SECTION_LABELS['case-info'],
            reason,
            changes: [
              {
                key: 'stage',
                label: '案件进展',
                before: CASE_STAGE_LABELS[current.stage] ?? current.stage,
                after: CASE_STAGE_LABELS[input.stage] ?? input.stage,
              },
            ],
          },
        },
        select: { id: true },
      });

      return {
        id: caseId,
        stage: updated.stage,
        version: updated.version,
        auditEventId: audit.id,
      };
    });
  }
}
