import { AccessControlService } from '../../access-control/access-control.service';
import type { AccessControlSnapshot } from '../../access-control/access-control.service';
import { DatabaseService } from '../../database/database.service';
import { OrganizationService } from '../../access-control/organization.service';
import type { Prisma } from '../../generated/prisma/client';
import {
  SettlementService,
  withdrawalAvailability,
} from './settlement.service';
import { financialFingerprint } from './settlement-input';

const actor = {
  userId: 'user-1',
  departmentId: 'department-1',
  authorizationRevision: 1,
} as unknown as Parameters<SettlementService['withdraw']>[0];

const launchId = '11111111-1111-4111-8111-111111111111';
const caseId = '22222222-2222-4222-8222-222222222222';

function snapshot(
  grants: AccessControlSnapshot['grants'] = [
    { action: 'settlement.launch.withdraw', scope: 'department' },
  ],
): AccessControlSnapshot {
  return {
    active: true,
    authorizationRevision: 1,
    grants,
  } as unknown as AccessControlSnapshot;
}

function target(overrides: Record<string, unknown> = {}) {
  return {
    id: launchId,
    caseId,
    departmentId: 'department-1',
    side: 'CUSTOMER',
    nth: 1,
    amount: {
      toString: () => '8500.00',
      toFixed: () => '8500.00',
    },
    billId: null,
    case: { stage: 'WAITING_ARCHIVE' },
    ...overrides,
  };
}

function setup(
  options: {
    grants?: AccessControlSnapshot['grants'];
    launch?: Record<string, unknown> | null;
    withdrawal?: Record<string, unknown> | null;
    existingWithdrawal?: Record<string, unknown> | null;
    billRows?: number;
    actualFacts?: number;
  } = {},
) {
  const events: string[] = [];
  const raw = jest.fn(
    async (strings: TemplateStringsArray, ...values: unknown[]) => {
      if (strings.join('').includes('FROM cases')) {
        events.push(`case-lock:${String(values[0])}`);
        return [{ id: values[0] }];
      }
      return [];
    },
  );
  const tx = {
    $queryRaw: raw,
    settlementLaunchWithdrawal: {
      findUnique: jest.fn(
        async ({ where }: { where: Record<string, unknown> }) =>
          where.launchId === undefined
            ? (options.withdrawal ?? null)
            : (options.existingWithdrawal ?? null),
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: '33333333-3333-4333-8333-333333333333',
        createdAt: new Date('2026-12-01T00:00:00Z'),
        ...data,
      })),
    },
    caseSettlementLaunch: {
      findUnique: jest.fn(async () =>
        options.launch === undefined ? target() : options.launch,
      ),
    },
    settlementBillItem: {
      count: jest.fn(async () => options.billRows ?? 0),
    },
    settlementActualFact: {
      count: jest.fn(async () => options.actualFacts ?? 0),
    },
    auditEvent: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: '44444444-4444-4444-8444-444444444444',
        ...data,
      })),
      findMany: jest.fn(async () => [
        { details: { requestFingerprint: fingerprint() } },
      ]),
    },
  } as unknown as Prisma.TransactionClient;
  const loadSnapshot = jest.fn(async () => snapshot(options.grants));
  const access = new AccessControlService({ loadSnapshot } as never);
  const organization = {
    lockDepartment: jest.fn(async () => {
      events.push('actor-facts-lock');
    }),
  } as unknown as OrganizationService;
  const database = {
    $transaction: jest.fn(
      async (work: (reader: Prisma.TransactionClient) => Promise<unknown>) =>
        work(tx),
    ),
  } as unknown as DatabaseService;
  return {
    tx,
    events,
    service: new SettlementService(database, access, organization),
  };
}

const input = { reason: '金额填错，重发', idempotencyKey: 'key-1' };

function fingerprint(): string {
  return financialFingerprint({
    command: 'WITHDRAW',
    launchId,
    reason: input.reason,
  });
}

describe('SettlementService.withdraw', () => {
  it('withdraws an unbilled launch and keeps the original row untouched', async () => {
    const f = setup();
    const result = await f.service.withdraw(actor, launchId, input);
    expect(result).toMatchObject({
      launchId,
      caseId,
      side: 'CUSTOMER',
      nth: 1,
      amount: '8500.00',
      actualFactNotice: false,
    });
    const written = (
      f.tx.settlementLaunchWithdrawal.create as unknown as jest.Mock
    ).mock.calls[0][0].data;
    expect(written).toMatchObject({
      launchId,
      caseId,
      side: 'CUSTOMER',
      nth: 1,
      reason: '金额填错，重发',
    });
    // 原发起行不被修改或删除。
    expect(
      (f.tx.caseSettlementLaunch as unknown as { update: jest.Mock }).update,
    ).toBeUndefined();
  });

  it('locks the case row before deciding, so a concurrent bill cannot win', async () => {
    const f = setup();
    await f.service.withdraw(actor, launchId, input);
    expect(f.events).toContain(`case-lock:${caseId}`);
  });

  it('refuses a launch that already entered a bill', async () => {
    const f = setup({ billRows: 1 });
    await expect(
      f.service.withdraw(actor, launchId, input),
    ).rejects.toMatchObject({
      response: { code: 'SETTLEMENT_LAUNCH_NOT_WITHDRAWABLE' },
    });
  });

  it('refuses a launch whose case left the withdrawable stages', async () => {
    const f = setup({
      launch: target({ case: { stage: 'EXECUTING' } }),
    });
    await expect(
      f.service.withdraw(actor, launchId, input),
    ).rejects.toMatchObject({
      response: { code: 'SETTLEMENT_LAUNCH_NOT_WITHDRAWABLE' },
    });
  });

  it('refuses an empty reason', async () => {
    const f = setup();
    await expect(
      f.service.withdraw(actor, launchId, {
        reason: '   ',
        idempotencyKey: 'key-1',
      }),
    ).rejects.toMatchObject({
      response: { code: 'INVALID_WITHDRAW_REASON' },
    });
  });

  it('keeps a same-side actual payment as a notice instead of a block', async () => {
    const f = setup({ actualFacts: 2 });
    const result = await f.service.withdraw(actor, launchId, input);
    expect(result.actualFactNotice).toBe(true);
  });

  it('refuses a launch of another department', async () => {
    const f = setup({
      launch: target({ departmentId: 'department-2' }),
    });
    await expect(
      f.service.withdraw(actor, launchId, input),
    ).rejects.toMatchObject({
      response: { code: 'SETTLEMENT_LAUNCH_NOT_FOUND' },
    });
  });

  it('replays the original result when the same key is used again', async () => {
    const f = setup({
      withdrawal: {
        id: '55555555-5555-4555-8555-555555555555',
        launchId,
        caseId,
        side: 'CUSTOMER',
        amount: {
          toString: () => '8500.00',
          toFixed: () => '8500.00',
        },
        nth: 1,
        reason: '金额填错，重发',
        auditEventId: '66666666-6666-4666-8666-666666666666',
        createdAt: new Date('2026-12-01T00:00:00Z'),
      },
    });
    const result = await f.service.withdraw(actor, launchId, input);
    expect(result).toMatchObject({
      id: '55555555-5555-4555-8555-555555555555',
      launchId,
      amount: '8500.00',
    });
    // 重放不重复写入撤回事实。
    expect(
      (f.tx.settlementLaunchWithdrawal.create as unknown as jest.Mock).mock
        .calls,
    ).toHaveLength(0);
  });

  it('refuses a second withdrawal of the same launch with another key', async () => {
    const f = setup({
      existingWithdrawal: {
        id: '55555555-5555-4555-8555-555555555555',
        launchId,
      },
    });
    await expect(
      f.service.withdraw(actor, launchId, input),
    ).rejects.toMatchObject({
      response: { code: 'SETTLEMENT_LAUNCH_NOT_WITHDRAWABLE' },
    });
  });
});

describe('withdrawalAvailability', () => {
  it('allows a launch that is neither billed nor withdrawn in a withdrawable stage', () => {
    expect(
      withdrawalAvailability(null, false, false, 'WAITING_ARCHIVE'),
    ).toEqual({
      withdrawable: true,
      reason: null,
    });
    expect(withdrawalAvailability(null, false, false, 'ARCHIVED')).toEqual({
      withdrawable: true,
      reason: null,
    });
  });

  it('refuses a billed launch and explains why', () => {
    expect(
      withdrawalAvailability('bill-1', false, false, 'WAITING_ARCHIVE').reason,
    ).toContain('已入过账单');
    expect(
      withdrawalAvailability(null, false, true, 'WAITING_ARCHIVE').reason,
    ).toContain('已入过账单');
  });

  it('refuses an already withdrawn launch', () => {
    expect(
      withdrawalAvailability(null, true, false, 'WAITING_ARCHIVE').reason,
    ).toBe('该笔结算发起已撤回');
  });

  it('refuses a launch outside the withdrawable stages', () => {
    expect(
      withdrawalAvailability(null, false, false, 'EXECUTING').reason,
    ).toContain('当前案件阶段不支持撤回');
  });
});
