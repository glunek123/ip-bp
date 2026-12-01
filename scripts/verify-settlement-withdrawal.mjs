/**
 * 结算发起撤回的真实 PostgreSQL 验证（Level 3 并发专项）。
 *
 * 用隔离测试库跑真实服务层：发起 → 撤回 → 余额释放 → 再次发起（次数不回退），
 * 并验证撤回与生成账单竞争同一笔、同一笔并发撤回、撤回后旧勾选行不能再入单。
 *
 * 运行：pnpm verify:withdrawal（会先把 backend 编译产物准备好）
 */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve(process.cwd(), 'backend/package.json'));
const { PrismaClient } = require('./dist/generated/prisma/client.js');
const { PrismaPg } = require('@prisma/adapter-pg');
const {
  SettlementService,
} = require('./dist/modules/settlements/settlement.service.js');
const {
  AccessControlService,
} = require('./dist/access-control/access-control.service.js');
const {
  PrismaAccessControlStore,
} = require('./dist/access-control/prisma-access-control.store.js');
const {
  OrganizationService,
} = require('./dist/access-control/organization.service.js');
const { PermissionAction } = require('./dist/generated/prisma/enums.js');

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');
if (
  !/127\.0\.0\.1|localhost/.test(url) &&
  process.env.WITHDRAWAL_VERIFY_ALLOW_REMOTE !== '1'
)
  throw new Error(
    'Refusing to run outside a local isolated database; set WITHDRAWAL_VERIFY_ALLOW_REMOTE=1 to run against a named UAT database',
  );

const database = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url, max: 5 }),
});
const access = new AccessControlService(new PrismaAccessControlStore(database));
const organization = new OrganizationService(database);
const service = new SettlementService(database, access, organization);

const ids = {
  department: '9a000000-0000-4000-8000-000000000001',
  user: '9a000000-0000-4000-8000-000000000002',
  membership: '9a000000-0000-4000-8000-000000000003',
  roleTemplate: '9a000000-0000-4000-8000-000000000004',
  roleAssignment: '9a000000-0000-4000-8000-000000000005',
  customer: '9a000000-0000-4000-8000-000000000006',
  rightsHolder: '9a000000-0000-4000-8000-000000000007',
  case: '9a000000-0000-4000-8000-000000000008',
};
const actor = {
  userId: ids.user,
  departmentId: ids.department,
  authorizationRevision: 1,
  principalType: 'INTERNAL',
};

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`,
  );
}

async function seed() {
  // 部门、账号、成员与角色会被审计事件引用，只能复用不能删除。
  if (
    (await database.department.count({ where: { id: ids.department } })) === 0
  )
    await database.department.create({
      data: { id: ids.department, name: '撤回专项验证部' },
    });
  if ((await database.userAccount.count({ where: { id: ids.user } })) === 0)
    await database.userAccount.create({
      data: {
        id: ids.user,
        externalSubject: 'withdrawal-verification-user',
        displayName: '撤回专项验证员',
      },
    });
  if (
    (await database.departmentMembership.count({
      where: { id: ids.membership },
    })) === 0
  )
    await database.departmentMembership.create({
      data: {
        id: ids.membership,
        userId: ids.user,
        departmentId: ids.department,
      },
    });
  if (
    (await database.roleTemplate.count({ where: { id: ids.roleTemplate } })) ===
    0
  )
    await database.roleTemplate.create({
      data: {
        id: ids.roleTemplate,
        departmentId: ids.department,
        name: '撤回专项验证角色',
      },
    });
  if (
    (await database.roleAssignment.count({
      where: { id: ids.roleAssignment },
    })) === 0
  )
    await database.roleAssignment.create({
      data: {
        id: ids.roleAssignment,
        userId: ids.user,
        departmentId: ids.department,
        roleTemplateId: ids.roleTemplate,
      },
    });
  for (const action of [
    PermissionAction.SETTLEMENT_READ,
    PermissionAction.SETTLEMENT_LAUNCH,
    PermissionAction.SETTLEMENT_LAUNCH_WITHDRAW,
    PermissionAction.SETTLEMENT_BILL_CREATE,
  ]) {
    const existing = await database.roleGrant.findFirst({
      where: {
        roleTemplateId: ids.roleTemplate,
        action,
        scope: 'DEPARTMENT',
      },
    });
    if (existing === null)
      await database.roleGrant.create({
        data: {
          roleTemplateId: ids.roleTemplate,
          action,
          scope: 'DEPARTMENT',
        },
      });
  }
  await database.customer.create({
    data: {
      id: ids.customer,
      name: '撤回专项验证客户',
      normalizedName: '撤回专项验证客户',
      departmentId: ids.department,
      responsibleUserId: ids.user,
    },
  });
  await database.rightsHolder.create({
    data: {
      id: ids.rightsHolder,
      name: '撤回专项验证权利人',
      departmentId: ids.department,
    },
  });
  await database.case.create({
    data: {
      id: ids.case,
      businessNo: 'WDR-0001',
      departmentId: ids.department,
      customerId: ids.customer,
      rightsHolderId: ids.rightsHolder,
      responsibleUserId: ids.user,
      stage: 'WAITING_ARCHIVE',
      version: 1,
    },
  });
  await database.caseSettlementTerms.create({
    data: {
      caseId: ids.case,
      departmentId: ids.department,
      version: 1,
      customerManualAmount: '100.00',
    },
  });
}

async function cleanup() {
  await database.settlementLaunchWithdrawal.deleteMany({
    where: { departmentId: ids.department },
  });
  await database.settlementBillItem.deleteMany({
    where: { departmentId: ids.department },
  });
  await database.settlementBill.deleteMany({
    where: { departmentId: ids.department },
  });
  await database.caseSettlementLaunch.deleteMany({
    where: { departmentId: ids.department },
  });
  await database.caseSettlementTerms.deleteMany({
    where: { departmentId: ids.department },
  });
  await database.case.deleteMany({ where: { id: ids.case } });
  await database.rightsHolder.deleteMany({ where: { id: ids.rightsHolder } });
  await database.customer.deleteMany({ where: { id: ids.customer } });
  // 部门、账号、成员、角色与授权会被审计事件引用，保留复用。
}

async function launchCaseSettlement(amount, key) {
  return service.launch(actor, ids.case, {
    side: 'CUSTOMER',
    amount,
    launchDate: '2026-12-01',
    note: '撤回专项验证',
    expectedTermsVersion: 1,
    idempotencyKey: key,
  });
}

async function main() {
  await cleanup();
  await seed();

  // 1. 发起 40 → 撤回 → 余额释放 → 再发起 30（次数不回退）
  const first = await launchCaseSettlement('40.00', 'withdraw-verify-1');
  check('发起成功并记录次数 1', first.nth === 1, `nth=${first.nth}`);

  const withdrawn = await service.withdraw(actor, first.id, {
    reason: '金额填错，重发',
    idempotencyKey: 'withdraw-verify-2',
  });
  check(
    '撤回成功并返回金额快照',
    withdrawn.amount === '40.00' && withdrawn.nth === 1,
    `${withdrawn.amount} / nth=${withdrawn.nth}`,
  );

  const detail = await service.caseDetail(actor, ids.case);
  check(
    '撤回后该笔不再占用余额',
    detail.customerBalance.launched === '0.00',
    `launched=${detail.customerBalance.launched}`,
  );

  const second = await launchCaseSettlement('30.00', 'withdraw-verify-3');
  check('撤回后重新发起且次数不回退', second.nth === 2, `nth=${second.nth}`);

  // 2. 撤回后旧勾选行不能再入单
  let billError = null;
  try {
    await service.createBill(actor, {
      side: 'CUSTOMER',
      billDate: '2026-12-01',
      note: '撤回专项验证',
      launchIds: [first.id],
      idempotencyKey: 'withdraw-verify-4',
    });
  } catch (error) {
    billError = error;
  }
  check(
    '撤回后的旧勾选行不能再生成账单',
    billError !== null,
    billError === null
      ? ''
      : String(billError?.message ?? billError).slice(0, 60),
  );

  // 3. 撤回与生成账单竞争同一笔：谁先拿到案件行锁谁成功
  const raceTarget = await launchCaseSettlement('20.00', 'withdraw-verify-5');
  const outcomes = await Promise.allSettled([
    service.withdraw(actor, raceTarget.id, {
      reason: '并发撤回',
      idempotencyKey: 'withdraw-verify-6',
    }),
    service.createBill(actor, {
      side: 'CUSTOMER',
      billDate: '2026-12-01',
      note: '并发账单',
      launchIds: [raceTarget.id],
      idempotencyKey: 'withdraw-verify-7',
    }),
  ]);
  const wins = outcomes.filter((item) => item.status === 'fulfilled').length;
  check(
    '撤回与生成账单竞争同一笔时只有一个成功',
    wins === 1,
    `fulfilled=${wins} rejected=${outcomes.length - wins}`,
  );
  const billRows = await database.settlementBillItem.count({
    where: { launchId: raceTarget.id },
  });
  const withdrawalRows = await database.settlementLaunchWithdrawal.count({
    where: { launchId: raceTarget.id },
  });
  check(
    '竞争后不存在既入单又撤回的状态',
    !(billRows > 0 && withdrawalRows > 0),
    `billItems=${billRows} withdrawals=${withdrawalRows}`,
  );

  // 4. 同一笔并发撤回两次：只有一次成功，另一次冲突
  const doubleTarget = await launchCaseSettlement('10.00', 'withdraw-verify-8');
  const doubleOutcomes = await Promise.allSettled([
    service.withdraw(actor, doubleTarget.id, {
      reason: '并发撤回一',
      idempotencyKey: 'withdraw-verify-9',
    }),
    service.withdraw(actor, doubleTarget.id, {
      reason: '并发撤回二',
      idempotencyKey: 'withdraw-verify-10',
    }),
  ]);
  const doubleWins = doubleOutcomes.filter(
    (item) => item.status === 'fulfilled',
  ).length;
  check(
    '同一笔并发撤回只有一次成功',
    doubleWins === 1,
    `fulfilled=${doubleWins}`,
  );
  const doubleRows = await database.settlementLaunchWithdrawal.count({
    where: { launchId: doubleTarget.id },
  });
  check('同一笔只留一条撤回事实', doubleRows === 1, `rows=${doubleRows}`);

  // 5. 幂等：同键同内容重放不产生第二条事实
  const replayTarget = await launchCaseSettlement(
    '30.00',
    'withdraw-verify-11',
  );
  await service.withdraw(actor, replayTarget.id, {
    reason: '幂等重放',
    idempotencyKey: 'withdraw-verify-12',
  });
  const replay = await service.withdraw(actor, replayTarget.id, {
    reason: '幂等重放',
    idempotencyKey: 'withdraw-verify-12',
  });
  const replayRows = await database.settlementLaunchWithdrawal.count({
    where: { launchId: replayTarget.id },
  });
  check(
    '同键同内容重放返回原结果且不重复写入',
    replayRows === 1 && replay.amount === '30.00',
    `rows=${replayRows} amount=${replay.amount}`,
  );

  // 6. 撤回后旧发起幂等请求不得复活该记录
  const reviveTarget = await launchCaseSettlement(
    '15.00',
    'withdraw-verify-13',
  );
  await service.withdraw(actor, reviveTarget.id, {
    reason: '撤回后验证幂等复活',
    idempotencyKey: 'withdraw-verify-14',
  });
  let reviveError = null;
  try {
    await launchCaseSettlement('15.00', 'withdraw-verify-13');
  } catch (error) {
    reviveError = error;
  }
  check(
    '撤回后旧发起幂等请求被拒（不复活记录）',
    reviveError !== null,
    reviveError === null
      ? '旧键仍然成功'
      : String(reviveError?.response?.code ?? reviveError?.message).slice(
          0,
          60,
        ),
  );

  await cleanup();
  await database.$disconnect();

  const failed = results.filter((item) => !item.ok);
  console.log(
    `\n== 撤回真实 PostgreSQL 验证：${results.length - failed.length}/${results.length} 通过 ==`,
  );
  if (failed.length > 0) process.exitCode = 1;
}

await main();
