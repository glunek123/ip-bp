import { Prisma } from '../../generated/prisma/client';
import type { AccessControlService } from '../../access-control/access-control.service';
import type { OrganizationService } from '../../access-control/organization.service';
import type { DatabaseService } from '../../database/database.service';
import {
  CustomerSettlementService,
  normalizeSettlementMoney,
  parseSettlementDate,
  settlementCenterStats,
  settlementStats,
} from './customer-settlement.service';

const row = (
  settlementAmount: string,
  invoiceAmount: string | null,
  receivedAmount: string | null,
) => ({
  settlementAmount: new Prisma.Decimal(settlementAmount),
  invoiceAmount:
    invoiceAmount === null ? null : new Prisma.Decimal(invoiceAmount),
  receivedAmount:
    receivedAmount === null ? null : new Prisma.Decimal(receivedAmount),
});

describe('customer settlement exact facts', () => {
  it('normalizes accepted raw strings without rounding', () => {
    expect(
      ['0', '0.0', '1.23', '9999999999999999.99'].map(normalizeSettlementMoney),
    ).toEqual(['0.00', '0.00', '1.23', '9999999999999999.99']);
    for (const value of [
      1.23,
      '-1',
      '+1',
      ' 1',
      '01',
      '1e2',
      '1.001',
      '1.230',
      '10000000000000000',
    ])
      expect(() => normalizeSettlementMoney(value)).toThrow();
  });

  it('rejects unreal calendar dates including year zero', () => {
    for (const value of [
      '0000-01-01',
      '2026-02-29',
      '2026-13-01',
      '2026-04-31',
    ])
      expect(() => parseSettlementDate(value)).toThrow();
    expect(parseSettlementDate('2024-02-29').toISOString()).toBe(
      '2024-02-29T00:00:00.000Z',
    );
  });

  it('keeps unknown distinct from zero and computes negative pending', () => {
    expect(
      settlementStats([row('100.00', null, null), row('0.00', '0.00', '0.00')]),
    ).toMatchObject({
      recordCount: 2,
      invoiceKnownSubtotal: '0.00',
      invoiceUnknownCount: 1,
      receivedKnownSubtotal: '0.00',
      receivedUnknownCount: 1,
      pendingAmount: null,
      recoveryRate: null,
    });
    expect(settlementStats([row('100.00', null, '120.00')])).toMatchObject({
      pendingAmount: '-20.00',
      recoveryRate: '120.00',
    });
    expect(settlementStats([row('0.00', null, '12.00')])).toMatchObject({
      pendingAmount: '-12.00',
      recoveryRate: null,
    });
  });

  it('rounds the 21-row 1.005 percent boundary exactly', () => {
    const first = Array.from({ length: 20 }, () =>
      row('9999999999999999.99', null, '0.00'),
    );
    first[0] = row('9999999999999999.99', null, '2010000000000000.00');
    const below = settlementStats([...first, row('0.21', null, '0.00')]);
    const at = settlementStats([...first, row('0.20', null, '0.00')]);
    expect(below).toMatchObject({
      totalSettlement: '200000000000000000.01',
      recoveryRate: '1.00',
    });
    expect(at).toMatchObject({
      totalSettlement: '200000000000000000.00',
      recoveryRate: '1.01',
    });
  });

  it('computes customer settlement center KPIs including over-receipt and zero pending', () => {
    expect(
      settlementCenterStats({
        launchCount: 1,
        totalSettlement: '8500.00',
        actualReceivedCount: 1,
        receivedKnownSubtotal: '4250.00',
      }),
    ).toEqual({
      recordCount: 1,
      totalSettlement: '8500.00',
      invoiceKnownSubtotal: '0.00',
      invoiceUnknownCount: 0,
      receivedKnownSubtotal: '4250.00',
      receivedUnknownCount: 0,
      pendingAmount: '4250.00',
      recoveryRate: '50.00',
    });

    expect(
      settlementCenterStats({
        launchCount: 0,
        totalSettlement: '0.00',
        actualReceivedCount: 1,
        receivedKnownSubtotal: '7500.00',
      }),
    ).toEqual({
      recordCount: 1,
      totalSettlement: '0.00',
      invoiceKnownSubtotal: '0.00',
      invoiceUnknownCount: 0,
      receivedKnownSubtotal: '7500.00',
      receivedUnknownCount: 0,
      pendingAmount: '-7500.00',
      recoveryRate: null,
    });

    expect(
      settlementCenterStats({
        launchCount: 1,
        totalSettlement: '1000.00',
        actualReceivedCount: 1,
        receivedKnownSubtotal: '1000.00',
      }).pendingAmount,
    ).toBe('0.00');
  });

  it('falls back to settlement center summary only when manual customer records are empty', async () => {
    const actor = {
      userId: 'user-1',
      departmentId: 'dept-1',
      authorizationRevision: 1,
    };
    const customerId = 'cust-1';
    const customer = {
      id: customerId,
      departmentId: actor.departmentId,
      responsibleUserId: actor.userId,
      teamId: null,
      version: 3,
    };
    const queryRaw = jest.fn(async (sql: TemplateStringsArray) => {
      const text = sql.join('?');
      if (text.includes('FROM case_settlement_launches'))
        return [{ count: 1, total: '8500.00' }];
      if (text.includes('FROM settlement_actual_facts'))
        return [{ count: 1, total: '4250.00' }];
      throw new Error(`Unexpected SQL: ${text}`);
    });
    const findMany = jest.fn().mockResolvedValue([]);
    const tx = {
      customer: { findFirst: jest.fn().mockResolvedValue(customer) },
      customerSettlementRecord: { findMany },
      $queryRaw: queryRaw,
    };
    const database = {
      $transaction: jest.fn(async (work: (t: typeof tx) => Promise<unknown>) =>
        work(tx),
      ),
    } as unknown as DatabaseService;
    const access = {
      tryBuildCustomerScope: jest.fn().mockResolvedValue({}),
      canAuthorizeCustomer: jest.fn().mockResolvedValue(true),
    } as unknown as AccessControlService;
    const service = new CustomerSettlementService(
      database,
      access,
      {} as OrganizationService,
    );

    const fallback = await service.list(actor, customerId, {
      page: 1,
      pageSize: 20,
    });
    expect(fallback.total).toBe(0);
    expect(fallback.stats).toEqual({
      recordCount: 1,
      totalSettlement: '8500.00',
      invoiceKnownSubtotal: '0.00',
      invoiceUnknownCount: 0,
      receivedKnownSubtotal: '4250.00',
      receivedUnknownCount: 0,
      pendingAmount: '4250.00',
      recoveryRate: '50.00',
    });
    expect(queryRaw).toHaveBeenCalledTimes(2);

    queryRaw.mockClear();
    findMany.mockResolvedValueOnce([
      {
        id: 'rec-1',
        version: 1,
        currentVersion: {
          id: 'ver-1',
          recordId: 'rec-1',
          customerId,
          departmentId: actor.departmentId,
          version: 1,
          action: 'REGISTER',
          settlementDate: new Date('2026-12-01T00:00:00.000Z'),
          settlementAmount: new Prisma.Decimal('100.00'),
          invoiceAmount: null,
          receivedAmount: new Prisma.Decimal('50.00'),
          receivedDate: new Date('2026-12-02T00:00:00.000Z'),
          correctionReason: null,
          recordedByUserId: actor.userId,
          recordedAt: new Date('2026-12-02T00:00:00.000Z'),
          auditEventId: 'audit-1',
        },
      },
    ]);
    const manual = await service.list(actor, customerId, {
      page: 1,
      pageSize: 20,
    });
    expect(manual.total).toBe(1);
    expect(manual.stats.totalSettlement).toBe('100.00');
    expect(manual.stats.receivedKnownSubtotal).toBe('50.00');
    expect(queryRaw).not.toHaveBeenCalled();
  });
});
