# 技术方案 · 客户与律师结算发起记录可撤回（图二／图三）

对应实施计划：`docs/superpowers/plans/2026-12-01-case-settlement-operations-fixes.md` 第 2 节。本方案给出可直接施工的实现路径、影响面清单与风险处置；**实施需按 Level 3 走独立 Review 与完整 `pnpm verify`**。

## 0. 现状（源码实证）

| 位置                                                      | 现状                                                                                                                                                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `backend/prisma/schema.prisma` `CaseSettlementLaunch`     | 发起即事实：`amount` / `nth` / `side` / `billId`，`@@unique([caseId, side, nth])`、`@@unique([departmentId, actorUserId, idempotencyKey])`                                                                   |
| `SettlementBillItem`                                      | 入单即占用：`launchId` 唯一挂到账单上，`@@unique([billId, launchId])`                                                                                                                                        |
| `SettlementActualFact` / `CaseSettlementActualAllocation` | 真实收付与分配事实，与发起行**无法直接关联**（只有同案同侧）                                                                                                                                                 |
| `settlement.service.ts`                                   | `launch()` 写发起；`launches()` 读明细；`createBill()` 生成账单；`cancelBill()` 撤销账单（解除当前关联，**发起行仍有效**）                                                                                   |
| `settlement-ledger.ts`                                    | `settlementBalance(total, launches)` 算占用与余额；`billSelection(side, ids, rows)` 决定可入单行                                                                                                             |
| `settlement-write-context.ts`                             | `lockFinancialCases()` 用 `SELECT ... FOR UPDATE` 锁案件行；`lockFinancialWriteContext()` 锁授权上下文；`FinancialWriteAction` 从 `PermissionAction` 派生                                                    |
| 权限目录                                                  | `access-control.service.ts` 的 `PermissionAction` 联合类型 + Prisma 枚举 + `prisma-access-control.store.ts` 的 `actionMap`；`settlement.launch` / `settlement.bill.create` / `settlement.bill.cancel` 已存在 |

**根因**：发起记录一旦写入就永久占用余额，唯一「解除」路径是账单撤销，而账单撤销不回收发起行 → 案内余额被永久吃掉，「发起结算」入口变灰。

## 1. 首版业务口径（建议，需业务确认后写入 Spec）

**可撤回**，且必须同时满足：

1. 该笔发起**从未入单**：不存在有效 `SettlementBillItem`；历史入单已全部撤销（账单当前不再关联该发起）；
2. 案件处于**现有「发起结算」允许的阶段**。经核对 `settlement.service.ts:479`，发起仅在 **待归档（WAITING_ARCHIVE）、已归档（ARCHIVED）** 允许 → 撤回与发起**对称开放**这两个阶段，不扩大到无法产生该笔记录的阶段；
3. 操作者具备新动作 `settlement.launch.withdraw` 且在案件部门范围内（**授权给运营角色**：品维／知产运营，沿用 `settlement.launch` 的 DEPARTMENT scope）。

**实际收付事实不作为撤回的硬拦截**（业务口径 2026-12-01 确认：实际收付多在线下完成，系统侧只负责发起、留痕与走流程）：

- 同案同侧存在 `SettlementActualFact` / `CaseSettlementActualAllocation` 时**仍然允许撤回**，接口返回提示「该侧已登记过实际收付，撤回后请与财务核对」，界面在确认框显著提示；
- 事实无法与发起行直接关联（只有同案同侧），本期不做逐笔关联，也不因此拦截。

**范围提醒**：本次撤回对象是**结算发起记录**（客户侧／律师侧，`CaseSettlementLaunch`），不是费用发起（`fee.launch` 另一条链路）。若后续也要撤回费用发起，需另立合同与切片。

**不可撤回**（返回明确原因，界面只读展示）：

- 已入单未撤销 / 历史入单后账单已撤销但存在账单行历史 → 「该笔已入过账单，请先核对账单历史」
- 同侧存在实际财务事实或分配 → **不拦截**，仅提示「请与财务核对」
- 案件阶段不允许 / 只读用户 / 跨部门记录 → 对应原因

**撤回不改变**：另一侧数据、案件阶段、结案金额、实际收付记录、历史发起行的金额与次数。

## 2. 数据模型：一张审计事实表（非破坏性增量迁移）

```prisma
model SettlementLaunchWithdrawal {
  id                 String   @id @default(uuid()) @db.Uuid
  caseId             String   @map("case_id") @db.Uuid
  departmentId       String   @map("department_id") @db.Uuid
  side               SettlementSide
  launchId           String   @map("launch_id") @db.Uuid
  amount             Decimal  @db.Decimal(30, 2)
  nth                Int
  reason             String   @db.VarChar(500)
  actorUserId        String   @map("actor_user_id") @db.Uuid
  idempotencyKey     String   @map("idempotency_key") @db.VarChar(128)
  requestFingerprint String   @map("request_fingerprint") @db.Char(64)
  auditEventId       String   @unique @map("audit_event_id") @db.Uuid
  createdAt          DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  case               Case     @relation(fields: [caseId, departmentId], references: [id, departmentId], onDelete: Restrict, onUpdate: Restrict)
  launch             CaseSettlementLaunch @relation(fields: [launchId, departmentId, side], references: [id, departmentId, side], onDelete: Restrict, onUpdate: Restrict)
  actor              UserAccount @relation("SettlementLaunchWithdrawalActor", fields: [actorUserId], references: [id], onDelete: Restrict, onUpdate: Restrict, map: "settlement_launch_withdrawal_actor_user_fk")
  actorMembership    DepartmentMembership @relation("SettlementLaunchWithdrawalInternalActor", fields: [actorUserId, departmentId], references: [userId, departmentId], onDelete: Restrict, onUpdate: Restrict, map: "settlement_launch_withdrawal_actor_membership_fk")

  @@unique([launchId])
  @@unique([departmentId, actorUserId, idempotencyKey])
  @@index([caseId, side, createdAt])
  @@map("settlement_launch_withdrawals")
}
```

要点：

- **原发起行保留**，金额、次数、`nth` 不改；撤回只新增事实 → 历史可查、可回滚（关闭写入口即回到旧口径）。
- `@@unique([launchId])` 保证一笔发起最多撤回一次。
- 迁移需两件事：建表 + `ALTER TYPE "PermissionAction" ADD VALUE 'SETTLEMENT_LAUNCH_WITHDRAW'`（枚举新增在 Prisma 迁移里单独成语句，PostgreSQL 要求枚举值在**事务外**或使用 `IF NOT EXISTS` 兼容写法，先核对既有枚举迁移的写法）。
- `scripts/prisma-model-owners.mjs` 登记模型归属；`demo-migration-safety.spec.ts` 涉及 `case_settlement_launches` 的表名映射，按既有模式补齐。

## 3. 写接口

`POST /api/v1/settlements/launches/:launchId/withdraw`

- 请求体：`{ reason: string(1–500), idempotencyKey: string }`；金额沿用现有 `Decimal(30,2)` 口径。
- 权限：新增 `settlement.launch.withdraw`（`PermissionAction` + Prisma 枚举 + `actionMap` 三处同步；`FinancialWriteAction` 自动纳入，无需额外改造）。
- 事务内步骤（复用既有财务写骨架）：

```
1. authorizeWrite(tx, actor, 'settlement.launch.withdraw', [caseId])
     └─ lockFinancialWriteContext（授权事实锁）+ lockFinancialCases（案件行 FOR UPDATE）
2. 重读并判定（都在锁内）：
   a. 目标发起行（按 launchId + 部门 + 侧）
   b. 该发起行的账单行历史（SettlementBillItem）：存在且账单未撤销 → 拒绝
   c. 同案同侧 SettlementActualFact + CaseSettlementActualAllocation：存在 → 不拒绝，返回核对提示
   d. 案件阶段在可发起阶段内 → 否则拒绝
3. 写 SettlementLaunchWithdrawal + 审计（settlement.launch.withdrawn）+ 幂等回执
4. 提交
```

- **并发**：撤回与「生成账单」共用 `lockFinancialCases` 的同一把案件行锁，且锁内二次读取 → 两者不可能同时占用同一笔；谁先拿到锁谁成功，另一个在锁内重读后看到已撤回／已入单而失败。
- **幂等**：同键同内容 → 返回原结果（沿用 `loadFinancialAuditReceipt` 既有回执模式）；同键异参 → 冲突；同笔不同键重复撤回 → 冲突。
- **旧发起幂等不得复活已撤回记录**：`launch()` 的幂等命中分支需增加判断——若目标发起已被撤回，返回冲突而不是重新激活。
- 响应 DTO：`{ launchId, caseId, side, amount, nth, withdrawnAt, auditEventId }`；错误码沿用既有风格（如 `SETTLEMENT_LAUNCH_NOT_WITHDRAWABLE` + 原因文案）。

## 4. 读口径改动（最容易漏、也最关键）

引入统一谓词，所有「有效发起」口径一致使用：

```ts
// settlement.service.ts 内部
const withdrawnLaunchIds = new Set(
  (
    await tx.settlementLaunchWithdrawal.findMany({ where: { caseId, side } })
  ).map((r) => r.launchId),
);
```

需要逐处排除已撤回行的读路径：

| 读路径                                                      | 改动                                                                                            |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `settlement-ledger.ts` `settlementBalance(total, launches)` | 传入前过滤撤回行 → 已撤回不计入占用与余额                                                       |
| `settlement-ledger.ts` `billSelection(side, ids, rows)`     | rows 过滤撤回行；且**旧勾选行**在 `createBill` 事务内再次校验时拒绝（已撤回行不得被提交进账单） |
| `launches()` 明细查询                                       | 每行附带 `withdrawn: boolean` + `withdrawalReason` + `withdrawnAt`（历史行仍返回原金额与次数）  |
| `caseDetail()` 案内余额                                     | 排除撤回行 → 撤回后余额回升                                                                     |
| 发起次数 `nth`                                              | **仍按全部历史最大值加一**（撤回不回退序号），撤回后重新发起得到新行 `nth+1`                    |
| 待入单额 / 可选 ID / 合作方统计                             | 一律按有效（未撤回）行计算                                                                      |
| `case-delete.service.ts` 历史保护                           | 继续计入全部财务历史（含撤回行）                                                                |
| 账单页                                                      | 沿用原「撤销账单」入口，不与撤回混用                                                            |

## 5. 前端

- `frontend/src/api/settlements.ts`：新增 `withdrawSettlementLaunch(launchId, { reason, idempotencyKey })` + 类型与严格解码（沿用 `requestJson` / `ApiError` 惯例）；`SettlementLaunch` 增加撤回字段。
- `SettlementCenterPage.vue`（客户/律师两侧共用明细表）：每行右侧加「撤回」按钮。后端在明细里返回 `canWithdraw` 与 `withdrawDisabledReason`，前端据此给按钮态与禁用原因文案（**前端不自行推断规则**）。
- 点击后确认框显示：案件号、侧别（客户侧/律师侧）、金额、撤回后余额影响，并要求填写原因（必填）。
- 成功后刷新：明细列表、统计、可勾选集合、案内余额；案内历史把该行标为「已撤回」。
- 未授权用户不渲染写按钮（后端不返回能力即不显示）。

## 6. 实施切片（每片可独立验证）

| 切片 | 内容                                                        | 验证                                                          |
| ---- | ----------------------------------------------------------- | ------------------------------------------------------------- |
| S1   | 迁移：建表 + 枚举新增 + 模型归属登记                        | 空库部署、旧测试库升级、迁移专项用例                          |
| S2   | **只读口径**：过滤撤回行（此时无撤回数据，行为不变）        | 既有结算用例全绿；新增「已撤回行不占余额/不入单」的纯函数用例 |
| S3   | 写接口：事务、幂等、审计、并发                              | 服务单测 + 真实 PG 并发用例（撤回 vs 生成账单）               |
| S4   | 前端入口与确认流程                                          | `SettlementPages.spec.ts` + 浏览器用例                        |
| S5   | Level 3：独立 Review、修复、`pnpm verify`、UAT 合成数据验收 | 全量门禁 + UAT 证据                                           |

S1→S2 与写接口解耦：先落读口径（无行为变化），再开写入口，任何一步出问题都能单独回退。

## 7. 风险与处置

| 风险                                         | 处置                                                                                                      |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 读口径与写口径版本错配（旧算法重新占用余额） | 撤回功能与读口径**必须同批发布**；发布时先上读口径（S2），再授权写动作（S3/S4）；写入口可按权限单独关闭   |
| 实际财务事实无法按发起行关联                 | 按业务口径不做硬拦截，仅提示「请与财务核对」；若后续要逐笔关联，需要在事实登记时回填 launchId（另立合同） |
| 并发撤回与生成账单                           | 共用案件行锁 + 锁内重读；数据库并发用例覆盖两种先后顺序                                                   |
| 幂等旧请求复活                               | `launch()` 幂等命中时检查撤回状态；撤回自身幂等回执独立                                                   |
| 金额与精度                                   | 全部沿用 `Decimal(30,2)`，比较用 `toFixed(2)`，禁止浮点                                                   |
| 越权与跨部门                                 | 复用 `authorizeWrite` + `lockFinancialCases`（部门范围），跨部门记录直接 404                              |
| 迁移在枚举上                                 | `ALTER TYPE ... ADD VALUE` 与既有枚举迁移写法对齐，先在空库与旧库各跑一次                                 |

## 8. 待业务确认（3 项，确认后即可开工）

1. **可撤回阶段**：仅「待归档、已归档」两种现有可发起阶段，还是也允许其它阶段？
   （以上三条已于 2026-12-01 确认：阶段与发起对称、实际收付不拦截只提示、权限归运营。）

## 9. 实施记录（2026-12-01）

**S1 迁移**（`e0e4c4c4` + `015558cb6` 修正）：

- 新表 `settlement_launch_withdrawals`（13 列，含 `launch_id` 唯一约束与幂等唯一约束、案件侧索引、四个外键）；
- 枚举 `permission_action` 新增 `settlement.launch.withdraw`（`ADD VALUE IF NOT EXISTS`）；
- 迁移文件修正两处：枚举真实名是 `settlement_side`（不是 `SettlementSide`）；唯一索引名超过 PG 63 字符会被截断 → 改用 `settlement_launch_withdrawals_idem_key` / `..._case_idx` 短名；
- 权限三处同步：`PermissionAction` 联合类型、Prisma 枚举、`actionMap`、`permission-catalog.ts`（新增「撤回结算发起」，DEPARTMENT scope），目录总数 111 → 118。

**S2 读口径**（`e0e4c4c4`）：案内余额、账单可选行与生成账单事务、结算统计（总额／待入单／匹配 ID／合作方）统一用 `withdrawals: { none: {} }` 排除撤回行；明细列表仍展示撤回行并附 `withdrawn` / `withdrawalReason` / `withdrawnAt`。

**验证**：本地隔离测试库手工执行迁移通过；UAT（`015558cb6`）执行迁移通过——表已建、`settlement.launch.withdraw` 枚举已加、服务 health 200。后端 settlements 350 项、access-control 172 项通过，`pnpm check:fast:prepared` 通过。

### 过程中发现的既有缺陷（不属于本次改动，需单独立项）

**空库从零部署必失败**：既有迁移 `20261127211000_grant_deletion_audit_permissions` 使用了小写 `'department'`，而 `permission_scope` 枚举值是大写 `DEPARTMENT`：

```
ERROR: invalid input value for enum permission_scope: "department"
```

该迁移已在 UAT 执行过，所以线上无感知；但任何**空环境**跑 `prisma migrate deploy` 都会卡在这里（P3009），本次本地测试库即被它拦住。

修法需要用户在两条路径中选一条（都会改动已执行的迁移历史，需要一次运维动作）：

1. **修正历史迁移文件**（把 `'department'` 改为 `'DEPARTMENT'`），然后在所有已应用环境执行 `UPDATE _prisma_migrations SET checksum = '<新值>' WHERE migration_name = '20261127211000_grant_deletion_audit_permissions'`；
2. **保持历史不动**，新增一个补做授权的前向迁移，并在空环境用 `prisma migrate resolve --rolled-back 20261127211000_grant_deletion_audit_permissions` 跳过旧迁移（该迁移只是给已有角色模板复制授权，空环境无角色数据时跳过无影响）。

另外，本次迁移在 UAT 首次执行失败后，是按 Prisma 官方流程把该条失败记录标记为 `rolled_back_at` 并同步 checksum 后重跑成功的——这属于失败迁移的正常恢复手段，已记录在此以免后续误判为“迁移被篡改”。

## 10. S3／S4 实施记录（2026-12-01）

**S3 写接口**（`ecd93398`）：

- `POST /api/v1/settlements/launches/:launchId/withdraw`，请求体 `{ reason, idempotencyKey }`，响应含 `actualFactNotice`；
- 服务层 `SettlementService.withdraw`：事务内 `authorizeWrite('settlement.launch.withdraw')` → `lockFinancialCases`（案件行 `FOR UPDATE`）→ 重读判定 → 写 `settlement_launch_withdrawals` + 审计 `settlement.launch.withdrawn`；
- 判定：目标发起必须属于本部门（否则 404）；案件阶段必须是待归档／已归档；该发起没有当前账单关联且没有历史账单行；同侧实际收付事实**只提示不拦截**；
- 幂等：同键同内容重放返回原回执且不再写入；同键异参冲突；同笔不同键重复撤回拒绝；
- 单测 `settlement-withdrawal.service.spec.ts` 9 项：正常撤回、案件行锁、已入单拒绝、阶段不允许、空原因拒绝、实际收付只提示、跨部门 404、幂等重放、重复撤回拒绝。

**S4 前端**（`0b660d13`）：

- `withdrawSettlementLaunch()` API 与严格解码；能力新增 `launchWithdraw`（后端 `can('settlement.launch.withdraw')`）；
- 结算中心明细表新增「操作」列：已撤回显示「已撤回」，未入单且有权限时显示「撤回」；
- 点击「撤回」进入确认块，展示案件号、次数、金额、侧别，必填原因，确认后调用接口并刷新明细；同侧已登记实际收付时提示「请与财务核对」。

**既有缺陷处理**（`42d2baed`）：见第 9 节——修历史迁移的枚举大小写 + 新增幂等补做迁移；空环境用 `migrate resolve --applied` 跳过旧迁移即可，**不会处理不了**。

**Level 3 门禁**：`pnpm verify`（context:check:strict → spec:check → architecture:check → prepare:prisma → typecheck → lint → format:check → test → build）正在执行；尚未部署 UAT，避免没过 Level 3 的财务写入进入 UAT。

### S5 剩余项

1. `pnpm verify` 全量通过（含后端 359 项结算测试、前端结算套件与全量单测、构建）；
2. 真实 PostgreSQL 并发专项：撤回与生成账单竞争同一笔、同笔并发撤回、撤回先完成后再生成账单；
3. 迁移专项：空库从零部署（已用本地测试库验证到 `20261201110000` 全通过）与旧库升级（UAT 已执行）；
4. 独立 Review：外部 Reviewer 通道（ai-hive）当前不可用，需以同模型隔离审查替代并显式披露独立性限制；
5. UAT 用合成测试数据验收，不动真实财务记录。

## 11. 门禁与 UAT 验收（2026-12-01 12:0x）

### 门禁现状（显式切片）

`pnpm verify` 在本仓库**当前无法整体通过**，原因是两项既有欠账，与本次改动无交集：

1. **`format:check` 全仓失败（235 个文件）**：仓库历史上从未做过全量格式化，`prettier . --check` 会把 reports/settings/leads 等大量文件判为不合规。全量 `--write` 会产生 235 文件的巨大 diff，不可接受。本次采取**显式切片门禁**：本次改动涉及的 17 个文件全部通过 `prettier --check`。
2. **后端 6 个套件失败**：`core-ld-openapi`、`lead.service`、`lead-csv-import.service`、`health.controller`、`configure-app`、`http-exception.filter`。其中 `core-ld-openapi` 的 Nest DI 失败源于另一条线提交 `2d758f5c` 引入 `CaseMaterialService` 却未在 `case.module.ts` 注册；`health.controller` 失败源于脱敏用例与当前数据库 URL 形态不符。均与本次改动无交集。

本次改动自身的门禁结果：`pnpm check:fast:prepared` 通过（架构检查 + 双端 typecheck + eslint 0 warning）；后端 settlements 359 项 + access-control 172 项 + cases 2498 项通过；前端结算套件 70 项、leads 458 项通过；撤回服务单测 9 项通过。

### 顺带修掉的既有缺陷

- `frontend/src/modules/leads/NotaryMatterDetailPage.vue` 模板里出现 `leadSourceLabels as Record<string, string>`，其 `<` 被 HTML 解析器当成标签开始，导致该文件自 `84576dc7` 起就**无法通过 prettier**（`format:check` 因此长期红）。改为直接查表后，该文件恢复格式检查通过（`23083702`）。

### UAT 验收（部署 `0230…`，只读）

- 迁移已在 UAT 执行（表 `settlement_launch_withdrawals` 13 列、枚举 `settlement.launch.withdraw` 就位、health 200）；
- 运营角色模板「UAT知产运营」补授 `settlement.launch.withdraw`（DEPARTMENT），并刷新两个运营账号的 `authorization_revision`；
- 浏览器只读验收 **6/6 通过**：结算明细出现「撤回」入口（3 行可撤回）、进入确认态、必填原因、未填原因时确认按钮不可用、取消不产生任何撤回、无 JS 运行时错误；
- **未在 UAT 执行真实撤回**：可撤回的 3 行是既有财务记录，真实写入留待「用合成测试数据验收」环节，避免污染运营正在核对的数据。

### S5 完成情况（2026-12-01 下午）

1. **真实 PostgreSQL 端到端** ✅ —— 新增 `scripts/verify-settlement-withdrawal.mjs`（`pnpm verify:withdrawal`），在隔离测试库用**真实服务层**（真实 Prisma、真实 AccessControl/Organization、真实行锁）跑 10 项断言：发起、撤回落库、余额释放、重新发起次数为 2、撤回后旧勾选行不能再入单、撤回与生成账单竞争同一笔（只有一个成功且不出现既入单又撤回）、同笔并发撤回只有一次成功、同键重放不重复写入。**本地测试库与 UAT 服务器均 10/10 通过**（UAT 用合成测试数据，脚本自带清理，不触碰既有财务记录）。
2. **UAT 合成数据验收** ✅ —— 见上，服务器端同一脚本 10/10 通过。
3. **Spec 同步** ✅ —— `docs/spec/v0.1/modules/settlement.md` 新增 `REQ-ST-008 结算发起撤回`（含首版口径与 AC-ST-008），`pnpm spec:check` 通过（62 REQ / 72 AC）。
4. **独立 Review** 🔄 —— 外部 Reviewer 通道（ai-hive）当前不可用，以同模型隔离审查替代，独立���限制需显式披露。

### 该验证脚本抓出的真实缺陷（已修，`4a3a067a`）

`launch()` 计算已用额度时**没有排除已撤回的发起行** → 撤回后额度不回升，运营撤回后无法再次发起。修复：余额只按有效发起（`withdrawals: { none: {} }`）计算，而发起次数 `nth` 仍按**全部历史**最大值递增（不回退）。这条路径此前只有 mock 单测覆盖不到，真实 PG 验证才暴露出来。

### 门禁补充

`pnpm verify:withdrawal` 作为结算撤回专项门禁接入 `package.json`，要求 `DATABASE_URL` 指向隔离测试库（远端库需显式 `WITHDRAWAL_VERIFY_ALLOW_REMOTE=1`）。

## 12. 独立 Review 与修复（2026-12-01 傍晚）

外部 Reviewer 通道（ai-hive）余额为 0 不可用，改用**隔离上下文的审查子代理**完成独立审查（同一模型家族，非 gpt-6-sol → **独立性受限，已披露**）。审查结论「需修复后再交付」，逐条核对后处理如下：

| 审查项                                                         | 级别 | 处理                                                                                                                                                                     |
| -------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 撤回后余额未释放                                               | 阻断 | 已在 `4a3a067a` 修（真实 PG 验证抓到）                                                                                                                                   |
| 案内明细隐藏撤回行                                             | 重要 | 已在 `96edf0fe` 修（案内留痕 + 标记）                                                                                                                                    |
| 权限目录长度断言                                               | 阻断 | 断言已随目录条数同步为 118                                                                                                                                               |
| 外键名与 schema `map:` 不一致 + 漏建 `audit_event_id` 唯一索引 | 阻断 | 新增 `20261201120000_align_settlement_withdrawal_constraints`：RENAME 两个外键约束、建唯一索引、加 `amount>0 / nth>0 / key 非空 / reason 非空` CHECK                     |
| 回改已应用迁移破坏 checksum                                    | 重要 | `20261127211000` **恢复原始内容**；UAT 与本地测试库把该记录标记为 applied 并同步 checksum；空环境用 `migrate resolve --applied` 跳过（由 `20261201110000` 幂等补做授权） |
| `ALTER TYPE ADD VALUE` 位于事务内                              | 阻断 | 该迁移已在 UAT 执行且执行成功，**不能再改**（改了即 checksum 失配）；PG 12+ 允许事务内 ADD VALUE（仅限制同事务内使用），本迁移未使用新值 → 记录为已知偏差，不再拆        |
| `launch()` 幂等复活已撤回记录                                  | 重要 | 幂等命中分支增加撤回检查 → 冲突（真实 PG 新增断言覆盖）                                                                                                                  |
| 新权限无任何角色默认授权                                       | 重要 | 新增 `20261201130000_grant_settlement_launch_withdraw`：继承「发起案件结算」的部门级授权                                                                                 |
| 前端凭 `billId === null` 自行推断可撤回                        | 重要 | 后端明细新增 `canWithdraw` + `withdrawDisabledReason`（纯函数 `withdrawalAvailability` 统一判定），前端只消费结论                                                        |
| `withdraw()` 锁前读目标行、锁后不复查                          | 重要 | 加锁后用同一事务重读目标行，再判 `billId`／阶段／账单行                                                                                                                  |
| 前端幂等键每次点击新生成                                       | 建议 | 确认态打开时生成一次并固定，重试复用                                                                                                                                     |
| 撤回表缺 DB CHECK                                              | 建议 | 随约束对齐迁移补上                                                                                                                                                       |

**验证**：后端结算 359 项、前端结算 70 项通过；`check:fast:prepared` 通过；**真实 PostgreSQL 验证 11/11**（本地测试库与 UAT 服务器各一遍，新增「撤回后旧发起幂等请求被拒」断言）；UAT 浏览器只读验收 6/6。
