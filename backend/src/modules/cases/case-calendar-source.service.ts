import { ForbiddenException, Injectable } from '@nestjs/common';
import { AccessControlService } from '../../access-control/access-control.service';
import { ActorContext } from '../../access-control/actor-context';
import { DatabaseService } from '../../database/database.service';
import { Prisma } from '../../generated/prisma/client';

export type CaseCalendarFact = {
  sourceType:
    'FIRST_INSTANCE_HEARING' | 'SECOND_INSTANCE_HEARING' | 'CASE_PAYMENT_DUE';
  sourceId: string;
  date: string;
  caseId: string;
  businessNo: string;
  party: string | null;
  defendant: string | null;
  place: string | null;
  judge: string | null;
};

export type CaseOwnedReminderFact = {
  sourceType:
    | 'FIRST_INSTANCE_HEARING'
    | 'SECOND_INSTANCE_HEARING'
    | 'CASE_PAYMENT_DUE'
    | 'FIRST_INSTANCE_JUDGMENT'
    | 'SECOND_INSTANCE_RESULT';
  sourceId: string;
  date: string;
  caseId: string;
  businessNo: string;
  ownerEpoch: string;
};

type Principal = 'INTERNAL' | 'LAWYER' | 'CLIENT';
const calendarDate = (value: Date): string => value.toISOString().slice(0, 10);
function effectivePaymentDue(acceptance: {
  paymentDueAt: Date | null;
  corrections: { paymentDueAt: Date | null }[];
}): Date | null {
  const latest = acceptance.corrections[0];
  return latest ? latest.paymentDueAt : acceptance.paymentDueAt;
}
const forbidden = () =>
  new ForbiddenException({
    code: 'ACTION_FORBIDDEN',
    message: '无权访问案件',
  });
const factOrder = (a: CaseCalendarFact, b: CaseCalendarFact): number =>
  a.caseId.localeCompare(b.caseId) ||
  a.sourceType.localeCompare(b.sourceType) ||
  a.sourceId.localeCompare(b.sourceId);

@Injectable()
export class CaseCalendarSourceService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AccessControlService,
  ) {}

  private async principal(actor: ActorContext): Promise<Principal> {
    if (actor.notaryOfficeId !== undefined) throw forbidden();
    const account = await this.database.userAccount.findUnique({
      where: { id: actor.userId },
      select: { accountType: true, active: true, authorizationRevision: true },
    });
    if (
      !account?.active ||
      account.authorizationRevision !== actor.authorizationRevision
    )
      throw forbidden();
    if (account.accountType === 'CLIENT') {
      if (
        actor.clientCustomerId === undefined ||
        actor.lawyerAccountId !== undefined
      )
        throw forbidden();
      const binding = await this.database.customerAccountBinding.findFirst({
        where: {
          userId: actor.userId,
          customerId: actor.clientCustomerId,
          departmentId: actor.departmentId,
          active: true,
          user: { active: true, accountType: 'CLIENT' },
          customer: { profileStatus: 'ADMITTED' },
        },
        select: { id: true },
      });
      if (!binding) throw forbidden();
      return 'CLIENT';
    }
    if (actor.clientCustomerId !== undefined) throw forbidden();
    if (account.accountType === 'LAWYER') {
      if (actor.lawyerAccountId !== actor.userId) throw forbidden();
      const binding = await this.database.lawyerAccountBinding.findFirst({
        where: {
          userId: actor.userId,
          departmentId: actor.departmentId,
          active: true,
        },
        select: { id: true },
      });
      if (!binding) throw forbidden();
      return 'LAWYER';
    }
    if (
      account.accountType !== 'INTERNAL' ||
      actor.lawyerAccountId !== undefined
    )
      throw forbidden();
    try {
      await this.access.authorizeDepartmentAction(actor, 'case.read');
    } catch (error) {
      if (error instanceof ForbiddenException) throw forbidden();
      throw error;
    }
    return 'INTERNAL';
  }

  private where(
    actor: ActorContext,
    principal: Principal,
    ids?: string[],
  ): Prisma.CaseWhereInput {
    return {
      departmentId: actor.departmentId,
      stage: { not: 'ARCHIVED' },
      ...(ids ? { id: { in: ids } } : {}),
      ...(principal === 'CLIENT'
        ? {
            customerId: actor.clientCustomerId,
            complaintConfirmation: { isNot: null },
          }
        : principal === 'LAWYER'
          ? {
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
            }
          : {}),
      OR: [
        {
          currentHearingArrangement: {
            is: {
              OR: [
                { hearingAt: { not: null } },
                { recordCorrections: { some: { hearingAt: { not: null } } } },
              ],
            },
          },
        },
        { legacyHearingOn: { not: null } },
        { currentSecondInstanceProgress: { is: { hearingAt: { not: null } } } },
        { legacySecondInstanceHearingOn: { not: null } },
        ...(principal === 'INTERNAL'
          ? [
              {
                acceptance: {
                  is: {
                    OR: [
                      { paymentDueAt: { not: null } },
                      {
                        corrections: { some: { paymentDueAt: { not: null } } },
                      },
                    ],
                  },
                },
              },
            ]
          : []),
      ],
    };
  }

  private readCases(where: Prisma.CaseWhereInput) {
    return this.database.case.findMany({
      where,
      select: {
        id: true,
        businessNo: true,
        legacyHearingOn: true,
        legacySecondInstanceHearingOn: true,
        acceptance: {
          select: {
            id: true,
            paymentDueAt: true,
            corrections: {
              orderBy: { toRevision: 'desc' },
              take: 1,
              select: { paymentDueAt: true },
            },
          },
        },
        rightsHolder: { select: { name: true } },
        defendants: {
          where: { disabledAt: null },
          orderBy: { id: 'asc' },
          select: { name: true },
        },
        currentHearingArrangement: {
          select: {
            id: true,
            hearingAt: true,
            recordCorrections: {
              orderBy: { toRevision: 'desc' },
              take: 1,
              select: { hearingAt: true },
            },
          },
        },
        currentSecondInstanceProgress: {
          select: {
            id: true,
            hearingAt: true,
            hearingPlace: true,
            judgeName: true,
          },
        },
      },
    });
  }

  private project(
    cases: Awaited<ReturnType<CaseCalendarSourceService['readCases']>>,
    principal: Principal,
  ): CaseCalendarFact[] {
    const facts: CaseCalendarFact[] = [];
    for (const item of cases) {
      const common = {
        caseId: item.id,
        businessNo: item.businessNo,
        party: item.rightsHolder.name,
        defendant:
          item.defendants.map((entry) => entry.name).join('、') || null,
      };
      const acceptance = item.acceptance;
      const due = acceptance && effectivePaymentDue(acceptance);
      if (principal === 'INTERNAL' && acceptance && due)
        facts.push({
          ...common,
          sourceType: 'CASE_PAYMENT_DUE',
          sourceId: acceptance.id,
          date: calendarDate(due),
          place: null,
          judge: null,
        });
      const first = item.currentHearingArrangement;
      const correction = first?.recordCorrections?.[0];
      const firstDate =
        correction === undefined ? first?.hearingAt : correction.hearingAt;
      if (first && firstDate)
        facts.push({
          sourceType: 'FIRST_INSTANCE_HEARING',
          sourceId: first.id,
          date: calendarDate(firstDate),
          ...common,
          place: null,
          judge: null,
        });
      else if (!first && item.legacyHearingOn)
        facts.push({
          sourceType: 'FIRST_INSTANCE_HEARING',
          sourceId: item.id,
          date: calendarDate(item.legacyHearingOn),
          ...common,
          place: null,
          judge: null,
        });
      const second = item.currentSecondInstanceProgress;
      if (second?.hearingAt)
        facts.push({
          sourceType: 'SECOND_INSTANCE_HEARING',
          sourceId: second.id,
          date: calendarDate(second.hearingAt),
          ...common,
          place: principal === 'CLIENT' ? null : second.hearingPlace,
          judge: principal === 'CLIENT' ? null : second.judgeName,
        });
      else if (!second && item.legacySecondInstanceHearingOn)
        facts.push({
          sourceType: 'SECOND_INSTANCE_HEARING',
          sourceId: item.id,
          date: calendarDate(item.legacySecondInstanceHearingOn),
          ...common,
          place: null,
          judge: null,
        });
    }
    return facts;
  }

  async list(actor: ActorContext): Promise<CaseCalendarFact[]> {
    const principal = await this.principal(actor);
    const cases = await this.readCases(this.where(actor, principal));
    if ((await this.principal(actor)) !== principal) throw forbidden();
    const facts = this.project(cases, principal);
    await this.revalidate(actor, facts);
    return facts;
  }

  async revalidate(
    actor: ActorContext,
    facts: CaseCalendarFact[],
  ): Promise<void> {
    const principal = await this.principal(actor);
    const ids = [...new Set(facts.map((fact) => fact.caseId))];
    if (ids.length === 0) return;
    // Re-read selected cases with the identical current authorization predicate.
    // The second read is this response's explicit consistency point.
    const current = await this.readCases(this.where(actor, principal, ids));
    const actual = this.project(current, principal).sort(factOrder);
    if (JSON.stringify(actual) !== JSON.stringify([...facts].sort(factOrder)))
      throw forbidden();
    if ((await this.principal(actor)) !== principal) throw forbidden();
  }

  // Published owner-only projection for due reminders. Ordinary calendar
  // readers keep their existing broader read model; that model is not a
  // recipient list. The case owner has no transfer command in this version.
  async listOwnedReminders(
    actor: ActorContext,
  ): Promise<CaseOwnedReminderFact[]> {
    const principal = await this.principal(actor);
    if (principal !== 'INTERNAL') return [];
    const read = async (): Promise<CaseOwnedReminderFact[]> => {
      const scope = { ...this.where(actor, principal) };
      delete scope.OR;
      const cases = await this.database.case.findMany({
        where: { ...scope, responsibleUserId: actor.userId },
        select: {
          id: true,
          responsibilityEpoch: true,
          businessNo: true,
          legacyHearingOn: true,
          legacySecondInstanceHearingOn: true,
          acceptance: {
            select: {
              id: true,
              paymentDueAt: true,
              corrections: {
                orderBy: { toRevision: 'desc' },
                take: 1,
                select: { paymentDueAt: true },
              },
            },
          },
          currentHearingArrangement: {
            select: {
              id: true,
              hearingAt: true,
              recordCorrections: {
                orderBy: { toRevision: 'desc' },
                take: 1,
                select: { hearingAt: true },
              },
            },
          },
          currentSecondInstanceProgress: {
            select: { id: true, hearingAt: true },
          },
          judgmentFacts: {
            where: { kind: 'REGISTER', trialRound: { revokedAt: null } },
            select: { id: true, judgmentReceivedAt: true, recordedAt: true },
          },
          secondInstanceResults: {
            where: {
              revocation: { is: null },
              trialRound: { revokedAt: null },
            },
            select: { id: true, resultReceivedAt: true, recordedAt: true },
          },
        },
      });
      const facts: CaseOwnedReminderFact[] = [];
      for (const item of cases) {
        const add = (
          sourceType: CaseOwnedReminderFact['sourceType'],
          sourceId: string,
          date: string,
        ) =>
          facts.push({
            sourceType,
            sourceId,
            date,
            caseId: item.id,
            businessNo: item.businessNo,
            ownerEpoch: `${item.id}:${item.responsibilityEpoch}`,
          });
        const acceptance = item.acceptance;
        const due = acceptance && effectivePaymentDue(acceptance);
        if (acceptance && due)
          add('CASE_PAYMENT_DUE', acceptance.id, calendarDate(due));
        const first = item.currentHearingArrangement;
        const corrected = first?.recordCorrections[0];
        const firstDate =
          corrected === undefined ? first?.hearingAt : corrected.hearingAt;
        if (first && firstDate)
          add('FIRST_INSTANCE_HEARING', first.id, calendarDate(firstDate));
        else if (!first && item.legacyHearingOn)
          add(
            'FIRST_INSTANCE_HEARING',
            item.id,
            calendarDate(item.legacyHearingOn),
          );
        const second = item.currentSecondInstanceProgress;
        if (second?.hearingAt)
          add(
            'SECOND_INSTANCE_HEARING',
            second.id,
            calendarDate(second.hearingAt),
          );
        else if (!second && item.legacySecondInstanceHearingOn)
          add(
            'SECOND_INSTANCE_HEARING',
            item.id,
            calendarDate(item.legacySecondInstanceHearingOn),
          );
        for (const fact of item.judgmentFacts)
          add(
            'FIRST_INSTANCE_JUDGMENT',
            fact.id,
            fact.judgmentReceivedAt
              ? calendarDate(fact.judgmentReceivedAt)
              : calendarDate(
                  new Date(fact.recordedAt.getTime() + 8 * 60 * 60 * 1000),
                ),
          );
        for (const result of item.secondInstanceResults)
          add(
            'SECOND_INSTANCE_RESULT',
            result.id,
            result.resultReceivedAt
              ? calendarDate(result.resultReceivedAt)
              : calendarDate(
                  new Date(result.recordedAt.getTime() + 8 * 60 * 60 * 1000),
                ),
          );
      }
      return facts.sort(
        (a, b) =>
          a.sourceType.localeCompare(b.sourceType) ||
          a.sourceId.localeCompare(b.sourceId),
      );
    };
    const facts = await read();
    if (JSON.stringify(facts) !== JSON.stringify(await read()))
      throw forbidden();
    await this.principal(actor);
    return facts;
  }
}
