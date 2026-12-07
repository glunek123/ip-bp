import type { Prisma } from '../../generated/prisma/client';

export type CustomerSettlementCenterSummary = {
  launchCount: number;
  totalSettlement: string;
  actualReceivedCount: number;
  receivedKnownSubtotal: string;
};

type AggregateRow = {
  count: number;
  total: string;
};

/**
 * 汇总「结算中心」中指定客户的客户侧有效发起金额与实收回款金额（只读）。
 * 归属于 settlements 模块，避免 customers 模块直接跨表查询结算中心私有表。
 */
export async function readCustomerSettlementCenterSummary(
  tx: Prisma.TransactionClient,
  departmentId: string,
  customerId: string,
): Promise<CustomerSettlementCenterSummary> {
  const [launchRows, actualRows] = await Promise.all([
    tx.$queryRaw<AggregateRow[]>`
      SELECT COUNT(*)::int AS count,
        COALESCE(SUM(l.amount), 0)::numeric(30,2)::text AS total
      FROM case_settlement_launches l
      JOIN cases c
        ON c.id = l.case_id AND c.department_id = l.department_id
      WHERE l.department_id = ${departmentId}::uuid
        AND c.customer_id = ${customerId}::uuid
        AND l.side = 'CUSTOMER'
        AND NOT EXISTS (
          SELECT 1 FROM settlement_launch_withdrawals w
          WHERE w.launch_id = l.id
        )
    `,
    tx.$queryRaw<AggregateRow[]>`
      SELECT COUNT(*)::int AS count,
        COALESCE(SUM(f.amount), 0)::numeric(30,2)::text AS total
      FROM settlement_actual_facts f
      WHERE f.department_id = ${departmentId}::uuid
        AND f.party_id = ${customerId}::uuid
        AND f.side = 'CUSTOMER'
    `,
  ]);
  const launch = launchRows[0];
  const actual = actualRows[0];
  return {
    launchCount: Number(launch?.count ?? 0),
    totalSettlement: launch?.total ?? '0.00',
    actualReceivedCount: Number(actual?.count ?? 0),
    receivedKnownSubtotal: actual?.total ?? '0.00',
  };
}
