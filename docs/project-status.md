# 2026-12-08 UAT 体验收口、外部门户清零、全端改密与高频提效（已部署 UAT）

- **案件详情与界面体验集中优化（`ded4f545`、`0a86d7ad`）**：
  - 删除一审补录 4 枚无效按钮；移除案件信息卡片冗余联系电话/联系地址/被告展示、冗余「立案提交日」与「律师交起诉状日」，并将诉状确认日/提交立案日/预交费日按办案 SOP 顺序调整到一审卡；开放被告「类型」在线修改。
  - 「披露信息」拆分文字「披露信息」与附件「披露文件」（上传与独立卡片展示），线索卡去重避免重复渲染，披露文本增加 `white-space: pre-wrap`。
  - 涉案商品表与公证批次商品表数字列防折行、长链接截断（完整 URL 留 `title` 悬停）；隐藏未接入的 `重要节点 · 未接入` 日历图例；未上传文件统一展示「暂无文件」。
- **角色模板权限编辑契约修复与搜索增强（`a22f24dc`、`53795714`）**：
  - 补全 `frontend/src/api/organization.ts` 缺失动作 `SETTLEMENT_LAUNCH_WITHDRAW`，并增加 `AI`、`DELETION`、`LAWYER` 分组标签，修复 `/settings/people-access` HTTP 200 下误报契约失败；`RoleTemplateEditor.vue` 权限搜索现同时支持中文标签、下划线及点分代码（如 `case.routine.edit`）。
- **企业客户端 UAT 实测与 5 项修复（`e70a9d19`）**：
  - 允许 `executionMailing.files` 空数组，映射 `ISSUE`/`NO_ISSUE` 为中文「出证／不出证」，补充列表主 Tab 高亮、路由参数守卫、商品外链截断与 `ClientCaseDetailPage.vue` 摘要卡片/空材料提示，并收口 `ClientLeadDetailPage.vue`/`ClientNotaryDetailPage.vue` 到 `../leads` 模块公共出口的边界引用。
- **全端自助修改密码与前端分包瘦身（`d31eaa52`）**：
  - 新增 `POST /api/v1/auth/password`（当前密码错误返回 `400 CURRENT_PASSWORD_INVALID` 避免触发全局登出；更新密码哈希并保留当前会话、撤销同账号其余活跃会话）与 `/settings/password` 页面，覆盖内部、客户端、公证处、律师四端入口。
  - 将 `router.ts` 页面组件改为路由级懒加载，并在 `vite.config.ts` 拆分 `vendor-vue`、`vendor-element-plus`、`vendor-pdf`；修复 `scripts/deploy-uat.sh` 第 8 步清理 heredoc（改为 `bash -c`），部署后需以原始 UTF-8 字节流传入（`cmd /c "type scripts\deploy-uat.sh"`）。
- **运营高频提效：全局快速搜索、提醒展开与公证细节打磨（`53795714` 及本轮）**：
  - 顶部栏接入 `GlobalSearchDialog.vue`（`Ctrl+K` / 点击触发，并行检索案件、公证、线索、客户并支持键盘跳转）；顶部「到期提醒」面板新增「展开查看全部 / 收起部分提醒」与「仅看未读」过滤；公证详情顶部链接增加间距并统一摘要出证日期为 `YYYY-MM-DD`；修复 `CaseDetailPage.vue` 案件信息卡取消内联编辑时未清空草稿缓存的缺陷。
- **全量门禁与双端校验基线**：`spec:check`（62 REQ / 72 AC / 11 BQ / 66 SD）、`architecture:check`（23 模块 / 227 模型）、`typecheck:prepared`、`lint`（0 warning）、`format:check`、`test:context`（23 份 / 421 项）、前端 `vitest`（237 活跃文件 / 4,100 项，另有 2 个既有跳过文件 / 109 项跳过）及 `build:prepared` 全部通过；后端 `jest --runInBand` 345/347 套件 / 4,543 项通过（`core-nt-006-migration.spec.ts` 与 `case-early-archive-origin-migration.spec.ts` 需本地 `backend/.env.test` 测试库）；`context:check` 存在 `6a331551` 清理历史过程文档遗留的断链提示。

# 2026-12-02 两条线合并（案件流程线 0016af67 汇入主线）

- **合并方式**：另一条线（案件流程、律师改派、日历、文件与报表 UI）在当前分支上直接提交 `0016af67`（基线 `71542465`，64 个文件、2380 行新增、360 行删除）→ **线性叠加，git 层面零冲突**；主线的公证出证修复（`da6e64cb`）与文档未受任何影响（`schema.prisma`、`notary-certificate.service.ts`、`NotaryPortalWorkflowPanel.vue`、`project-status.md` 零触碰）。
- **合并前阻塞已清除**：该线此前遗留的前端 4 个套件 8 项失败（投诉/诉状确认链路）已修复 → 前端全量 4053 项通过、后端全量 4511 项通过。
- **匹配律师可改选覆盖（本次用户诉求）**：案件已有律师时，匹配弹窗现在也展示候选承办律师，可改选并**覆盖**原主办（后端结束旧关系 `endedAt` + 建新关系；前端提示改为「可直接沿用或在下方改选其他承办律师」）。原先的失败模式是：改选他人时后端抛 `LAWYER_ALREADY_ASSIGNED`，而前端 `match()` 的 `catch` 为空实现、错误又渲染在匹配表单上方 → 用户只看到"点了不动"。现已在匹配表单内就地显示失败原因。
- **验证**：后端 cases 162 套件 / 1976 项、前端 cases 72 文件 / 1282 项、`check:fast:prepared`、`architecture:check`（23 模块 / 225 模型）、全仓 `prettier --check` 全绿；无新增迁移；UAT 已发布 `0016af676`（health 200），公证撤回入口只读验收 6/6。

# 2026-12-02 公证出证 500 与界面卡死（根因定位与修复）

- **现象**：公证案件列表「填写出证」提交后出现红色错误提示、无法继续流转，且界面表现为卡死。
- **根因（UAT 日志铁证）**：`POST /api/v1/notary-matters/:id/proxy-certificate` 返回 **500**，`errorCode P2003` / `databaseErrorCode 23503`，外键 `notary_opening_review_decisions_opening_fkey` 违反。复核决定原先用 `(matter_id, department_id)` 复合外键指向开立记录，而**历史回填/导入产生的事项没有开立记录**（`NT-20261126-213` 的 `notary_matter_opening` 计数为 0，阶段已是 `WAITING_CERTIFICATE`），出证时补建「前置出证决定锚点」必然违反外键。
- **卡死与不让流转的机制**：后端 5xx 被前端归为「提交结果暂时未知」→ 提示改用相同请求键重试 → 重试必然再次 500，形成死循环；同时 `unknown`/`blocked` 状态下再次点击提交会被静默拦截（无任何反馈），用户感知为卡死。
- **修复**（`da6e64cb`）：
  - 迁移 `20261202110000_relax_notary_opening_review_opening_link`：复核决定到开立记录的外键改为**可选**（新增可空 `opening_id`，存量行回填，对应不上的保持为空）。既有规则本就要求「无开立记录的事项也能出证」（`legacy-workflow-unblock` 用例），此前只是被 mock 测试掩盖了真实外键。
  - 服务层：补建锚点时带上开立记录（`openingId`），没有则留空，不再阻断出证。
  - 前端：带业务错误码的服务端失败**不再**当作「结果未知」；提交按钮在 `blocked`/`unknown` 时禁用，不再出现「点了没反应」。
- **验证**：后端 342 套件 / 4511 项、前端 notary 19 项通过；**UAT 真实数据探针通过**（约束已为可空外键，且对无开立记录的事项插入复核决定成功，探针在事务内回滚，无副作用）；迁移已在 UAT 真实数据上执行成功。UAT 已发布该修复，可重新提交出证。
- **遗留**：前端 `cases/` 下 4 个套件失败来自另一条线在途改动，与本次无关；另一条线正在修改 notary 相关文件，本次 schema 改动（开立关联由一对一改为一对多）需其 rebase 后确认。

# 2026-12-01 案件办理修复与结算发起可撤回（Level 3）

- **图一 · 待匹配案件已指派律师时无法推进**（`fab17c81`）：匹配事务、改派能力读取与改派写入统一按「未结束的关系」判定当前主办，历史已结束的指派不再阻断匹配与改派；仍拒绝在匹配时换人。列表与详情的匹配入口在已有主办律师时显示「当前承办律师」并直接提交该律师，主按钮为「完成匹配」。UAT 只读验收 7/7。
- **图四 · 移除无实际版本的跳转按钮**（同上）：「律师交起诉状日」是日期字段，不再被「起诉状」字样误判为文件字段而渲染版本跳转。
- **图六 · 收起案件详情底部三块空卡片**（`20a03c54`）：诉讼退费保留初次读取但无来源时不占版面、入口进「更多操作 → 诉讼退费」；案件证物台账不再单独占卡片，改为「更多操作 → 登记或编辑证物」；执行申请后续资料仅在有可办动作、历史或待恢复请求时渲染。UAT 只读验收 5/5。
- **图二／图三 · 客户与律师结算发起可撤回**（`e0e4c4c4` 起至 `12d81e24`）：新增 `settlement_launch_withdrawals` 审计事实表与 `settlement.launch.withdraw` 权限动作；撤回写事实、不改原发起行，撤回后额度释放、可重新发起且发起次数不回退；已入单、跨部门与阶段不允许均被拒，同侧实际收付事实只提示不拦截。前端结算中心与案内面板都按后端给出的 `canWithdraw` 结论展示入口与原因。
- **Level 3 验证**：新增 `pnpm verify:withdrawal` 真实 PostgreSQL 脚本（隔离测试库与 UAT 服务器各 11/11 通过，覆盖余额释放、重新发起、撤回与账单竞争同一笔、同笔并发撤回、幂等重放、旧幂等不复活）；`docs/spec/v0.1/modules/settlement.md` 新增 `REQ-ST-008`；UAT 浏览器只读验收 6/6。
- **独立审查的独立性限制**：外部 Reviewer 通道（ai-hive）余额为 0 不可用，本轮改用**隔离上下文的同模型子代理**完成审查（同一模型家族，非 gpt-6-sol）。审查给出「需修复后再交付」，其阻断与重要项已逐条修复并在 `docs/superpowers/plans/2026-12-01-settlement-launch-withdrawal-technical-design.md` 第 12 节留痕；**该审查不等同于方案要求的 Level 3 独立 Review**。
- **顺带修复的既有缺陷**：公证详情页模板中的泛型断言 `as Record<string, string>` 让 HTML 解析器把 `<` 当成标签，该文件自 `84576dc7` 起无法通过 `prettier`（`23083702`）；删除留痕授权迁移 `20261127211000` 的 `permission_scope` 大小写错误使空环境部署必失败——已恢复该迁移原始内容，改由 `20261201110000` 幂等补做授权，空环境用 `migrate resolve --applied` 跳过旧迁移。
- **顺带修复的既有回归**：测试模块未提供 `CaseMaterialService` 导致 `core-ld-openapi` 无法启动；错误日志把任意异常消息原样写入 `databaseMessage` 导致请求内容与凭据外泄——现仅数据库类错误留痕并做凭据脱敏。
- **格式欠账已清零**（`c76ed7a3`）：仓库历史上从未做全量格式化，235 个已跟踪文件与 Prettier 规则漂移，`pnpm verify` 的 `format:check` 因此长期红、完整门禁无法跑通。现已对全部已跟踪文件执行格式化（140 个文件入库，纯排版、不改行为），并把不属于项目源码的 `.workbuddy` AI 私有目录加入 `.prettierignore`（它不受版本控制，永远无法被修好）。后端套件在格式化前后一致（4495/4501），前端 4043 项全绿。
- **线索幂等回放修复**（`3e1e…` 系列，2026-12-01）：`94f0309b` 给线索产品补齐 12 个旧卡片字段（`orderStatus`／`orderTracking`／`returnAmount`／`returnShipping`／`tortNotes`／`exhibit*`／`order*`／`legacyTortId`）时，只改了详情组装，漏了幂等回执的快照与还原 → **同一创建意图重放时返回的对象与首次不一致**（少 12 个字段）。已修：create 回执快照写入这 12 个字段；回放对旧回执按 `null` 补齐，保证历史回执仍能回放；csv 回执按契约仍只存 8 个原始字段，但还原端兼容两种形态。
- **CSV 导入 DTO 管道修复**（`2026-12-01`）：产品 DTO 暴露了旧卡片字段后，经过真实 `ValidationPipe` 的请求会带着这些键（值为 `undefined`）进入服务层，被 CSV 导入的产品键白名单判成"未知字段"拒绝 → **凡是走 DTO 管道的 CSV 导入都会被拒**。已按"以 DTO 为准放宽服务层校验"处理：服务层只拒绝**带真实值**的键，未填的键一律放行；真正提供了产品 id 或截图的请求仍然被拒（既有断言全部保留，未改测试）。
- **完整门禁现状**：`pnpm verify` 首次一路跑通 `context:check:strict`、`spec:check`、`architecture:check`、`prepare:prisma`、`typecheck`、`lint`、`format:check`，并最终在 `test` 阶段全绿：后端 **342 套件 / 4501 项全过**、前端 **4043 项全过**、`format:check` 通过。空环境迁移路径也已复验：`migrate deploy` 会在历史迁移 `20261127211000`（枚举大小写缺陷，已恢复原始内容）失败 → 需先 `migrate resolve --rolled-back` 再 `--applied` 标记跳过，随后剩余迁移（含 `20261201110000` 幂等补做删除留痕授权）全部执行成功。

# 2026-11-30 提前结案金额输入简化

- UAT `986af8b6` 基于已运行的合并版本 `0d10cdac`，仅发布提前结案表单及其回归用例。取消「结案金额状态」下拉框，留空提交 `PENDING` 和 `null`，有效金额（含 `0`）提交 `KNOWN` 和原金额。沿用现网后端产物和数据库结构。
- 本地前后端 635 项相关测试与快速门禁通过。Linux 候选的 30 项表单与面板测试、前端构建通过，服务健康 200。候选测试改用构建账号私有临时目录后正常运行。
- 运营浏览器在案件 `23202607312` 打开提前结案，确认下拉框已移除、金额输入默认空且可输入 `0` 和正金额。页面验收未提交业务操作。切换前备份 `/var/backups/ip-bp-uat/early-closure-amount-986af8b6.cNf9wQhi`。

# 2026-11-30 下午：两条线合并收口并重新发布 UAT（披露列 + 案件来源兼容 + 卡片原位编辑）

- **两线合并**：内部案件列表「披露法人单位名称」列（另一条线，先以 `a4a2cdd9` 单独发布）与历史案件来源兼容修复（`f83861be`）此前分两次发布，后者在 `b1137bdb` 基线上做，**UAT 切到 `f83861be` 后披露列一度丢失**。本分支 `6316f521` 已同时包含两者，与本线的卡片原位编辑（`b1137bdb` 及之前）合并为单一发布候选，避免两次发布互相回退。
- **陈旧断言修复（`98f182bb`）**：`filing-court.service.spec.ts` 仍按旧结构断言（未含 `province`），自 `3c485c31` 起一直失败；已对齐服务真实 select，后端案件套件除需本地测试库的 `case-early-archive-origin-migration.spec.ts` 外全绿。
- **验证**：合并后 `pnpm check:fast:prepared` 通过；后端案件模块 160 套件通过（2 例环境/历史原因）；前端 cases/leads/settlements 108 文件 1797 项通过。

# 2026-11-30 历史案件结案更新加载修复

- UAT `f83861be` 从线上 `b1137bdb` 单独发布案件来源兼容修复，复用线上前端产物与数据库结构。历史 NocoBase 来源仅提取标准 9 字段，并校验三个已知迁移附加字段的类型。
- 本地 7 套件 261 项及快速门禁通过。UAT 2,220 条历史来源快照只读验证全部可读。发布候选通过 Linux 后端构建和真实解析器回归，切换后服务健康 200。
- UAT 运营会话打开 `23202607313` 的「结案更新」，详情响应从原 409 恢复为 200，结案日期、金额、付款和退费表单正常显示。此次验收仅加载，未提交业务操作。切换前备份 `/var/backups/ip-bp-uat/closure-source-f83861be.8UYAIJaB`。

# 2026-11-30 历史案件被告姓名更正

- UAT `dev_cor_uat` 的 2,220 件历史案件按旧库 ID、案件编号和披露字段与 11 月 17 日备份逐案对齐。1,161 件原迁移占位被告采用披露经营者姓名，195 件仅有法人单位名称，864 件两列均为空。
- 1,161 件以应用角色做事务预演并回滚，独立审查无未关闭问题。正式事务只更新目标被告姓名与资料修订号，提交后独立查库确认 1,161 件全部一致，UAT 案件列表抽查 3 件均显示个人姓名。备份与逐行更正清单保存在 UAT 受保护目录 `/var/backups/ip-bp-uat/defendant-operator-repair-20261130.6mgtqPNc`。
- 内部案件列表已在本地加入可配置的「披露法人单位名称」列，案件详情披露卡分别展示经营者和单位名称。应用改动通过后端 68 项及前端 628 项聚焦测试、`pnpm check:fast:prepared` 和 `pnpm spec:check`。前端另有 4 项既有跳过。
- UAT 已部署 `a4a2cdd9`，候选基于当时线上 `a46b5046`，增加独立披露列及历史占位值处理。列表和当前筛选导出省略精确匹配的 1,045 个未编辑迁移占位被告，底层记录继续供案件流程使用。披露空值在列表以灰色「—」显示。浏览器实测两项均有、仅单位有和两项均空三种情况。Linux 双端构建通过，服务健康 200，备份 `/var/backups/ip-bp-uat/disclosure-list-a4a2cdd9.midl7wL5`。

# 2026-11-30 下午：补齐二审/判决/结案三卡内联编辑、删除详情页「编辑资料」入口、公证详情改卡片式（本地已过门禁，未部署）

- **删除案件详情页头部「编辑资料」按钮（`9684f1aa`）**：该按钮把线索信息卡的例行编辑器打开在一张默认折叠的卡片里，编辑区不可见且与内联编辑状态互相打架。现在编辑入口只保留在各卡片右上角；点「编辑」时 `CaseWorkspaceSection` 自动展开该卡（新增 `editing` 属性），线索卡片与其它卡片互斥进入编辑。
- **二审／判决／结案三卡原位更正（`629a3bd7`）**：
  - 新增 `PATCH /api/v1/cases/:id/section-edits`（`case-section-inline-edit.service.ts` + `.controller.ts`）：只接受内部身份，先 `authorizeCase('case.routine.edit')`，`section` 与 `fields` 按分区白名单校验（跨卡字段直接 400），事务内比对改前快照并写 `case.section.edited` 审计事件（逐字段 before/after + 修改原因），**不触碰 stage／archiveState／closureState 等工作流状态字段**。
  - 新增 `cases` 补充列（二审法院/案号/承办法官/受理日/开庭日/备注、判决结果/日期/生效日/判赔金额、结案方式/日期/和解金额/备注，金额单位为元），迁移 `20261130130000_add_case_section_inline_fact_columns`；读模型在对应卡片新增「补录事实」分组，仅在真正登记过时显示。
  - 七张卡片共用 `CaseLegacyFactsInlineEditor`，提交时只带本卡字段，并可填写修改原因。
  - 金额比较按两位小数归一（Prisma Decimal 的 `1500.5` 与文本 `1500.50` 视为同值），避免每次保存都产生假变更。
- **公证详情改卡片式（`84576dc7`）**：删除「编辑公证与寄件信息」独立弹窗，卡片在只读摘要与内联表单之间切换，枚举下拉与历史值兜底逻辑保留。
- **验证**：`pnpm check:fast:prepared` 通过；Backend `case-section-inline-edit.service.spec.ts`（8/8）与 `case-legacy-facts.service.spec.ts`（9/9）；Frontend cases/leads/settlements/calendar 共 114 文件、1872 通过；新增集成用例覆盖「判决卡原位编辑只提交本卡字段」。
- **操作记录展示（`fa183724`）**：新增只读接口 `GET /api/v1/cases/:id/section-edits`（仅内部账号，走 `case.read` 授权），返回卡片更正留痕；时间线按「【卡片更正·判决信息】运营甲 修改内容「改前 → 改后」（原因）」渲染。
- **自查修复（`0c732df0`）**：金额比较按两位小数归一（Prisma Decimal 的 `1500.5` 与文本 `1500.50` 视为同值，避免每次保存都产生假变更）；卡片编辑器只在卡片切换或服务端值真的变化时重置草稿，页面刷新不再抹掉正在输入的内容。
- **独立审查发现并修复**：
  - P0：`submitRegisterOn` 在共享字段表里被当成文本解析，但对应列是 `date`，保存会整单失败 —— 改回日期解析并补回归用例。
  - P0：卡片保存整段全量提交，取不到初值的键会被写成 null 覆盖库里已有值 —— 前端改为**只提交改动过的字段**，没有改动直接提示「没有需要保存的改动」。
  - P1：外部身份拦截补上公证处账号（`notaryOfficeId`），写接口与只读留痕接口一致。
  - P1：金额按 `NUMERIC(16,2)` 的真实容量收紧到 14 位整数（超出直接 400，不再等数据库报错）；`legacy_customer_settlement`／`legacy_lawyer_settlement`／`legacy_sender_address` 的长度按库内实际 varchar(500) 收紧。
  - P2：先比对再写，提交值与库内一致时不再执行 UPDATE，也不写空审计。
- **UAT 部署与验收（`a46b5046`，2026-11-30）**：已部署到 `111.231.164.248`，发布目录 `/srv/ip-bp-uat/releases/a46b5046`，health 200；迁移 `20261130130000_add_case_section_inline_fact_columns` 已应用，19 个新列实库核对一致；接口级验收 11 项全部符合预期（正常写入、跨分区字段/金额超限/非法日期/未知分区均 400、律师/客户/公证处均 403、未登录 401、同值提交不写审计、留痕可读），自测数据已清空并保留 6 条审计证据。详见 `docs/operations/uat-2026-11-30-a46b5046.md`。
- **权限现状需业务确认**：UAT 仅「A/B/C 运营试测补充权限」持有 `case.routine.edit`，「UAT品维运营」没有——该账号卡片更正返回 403（授权模型正确生效）。若要让品维运营在 UAT 使用卡片内编辑，需给该角色补 `case.routine.edit`（SELF），本次未擅自变更授权。
- **未完成／待办**：浏览器交互回归（公证卡片式编辑、删除「编辑资料」按钮后的卡片展开）尚未人工点验；新增迁移未在本地库执行（开发机 Docker 未启动），仅在 UAT 库验证；本地 `filing-court.service.spec.ts`（立案法院省份断言）与 `case-early-archive-origin-migration.spec.ts`（需要测试库）为既有问题/环境原因，与本轮改动无关。

本轮对应《案件详情、公证、结算与日历体验与功能改进技术方案》，基线 `94f0309b`，分支 `codex/case-cards-20261110`。

- **WS1 标的额单位（`def75f06`）**：`case-workspace-read-model.ts` 的 `money()` 增加单位参数，标的额三处来源（已确认诉请／原诉请／立案确认）统一输出 `万元`；单测同步断言 `100.00 万元`。
- **WS2 文件管理 16 分类卡片接入历史附件（`495921dd`）**：`case-file-catalog.service.ts` 新增 `legacyCategoryToCaseGroup` 映射与 `legacyFiles`/`otherLegacyFiles`/`summary`，`sizeBytes` 由 BigInt 安全转 number；前端 `CaseWorkspaceFiles.vue` 卡片内直接列出历史附件并支持预览/下载/留痕删除，顶部统计区分系统材料与迁移附件；案件页 `#files` 重复的 `LegacyAttachmentsSection` 已移除。
- **WS4 结算面板（`8c9c0aef`）**：空公式不再抛解析错误（`settlement-preview.ts` 空 `formula`/空 `splitPercent` 返回 `{amount:null,error:null}`），`CaseSettlementPanel.vue` 新增 `formatYuan()`，未登记金额统一显示「待定」而非「待定 元」。
- **WS5 日历个人事项删除（`bdf96549`）**：新增 `DELETE /calendar/personal/:id`（仅本人／本部门，外部身份拒绝），前端编辑区与列表均提供二次确认删除并即时刷新。
- **WS6 枚举下拉（`b8f03446`）**：`legacy-enums.ts` 新增 `legacyEnumOptions()`，公证详情「编辑公证与寄件信息」的公证类型、公证平台、公证处（主数据）、取证审核意见、取证审核结论改为下拉，历史自由文本作为首个兜底选项保留。
- **WS3 补充字段留痕与卡片内联编辑（`f3aa854c`）**：
  - 后端 `CaseLegacyFactsService` 改为表驱动写入，`update()`/`updateLegacyProducts()` 在同一事务内比对改前快照，写入 `case.legacy_facts.edited` / `case.legacy_products.edited` 审计事件（逐字段 before/after，无变更不写空日志）。
  - 全系统下线「编辑补充信息」独立弹窗：38 个 `legacy_*` 字段按归属拆入四张卡片的原位编辑区（案件信息：立案/诉状/预交费/诉讼费/双方结算；线索信息：线索沿革/公证收寄/取证审核；一审：诉调号与开庭日；执行：执行案号与日期），保存时只提交本卡片字段，避免跨卡片清空。
  - 修复多被告内联编辑缺陷：`CaseDetailsSections.vue` 的 `update-field` 键补 `@被告ID`，两名被告的联系方式不再互相覆盖。
- **验证**：`pnpm check:fast:prepared`（23 模块 / 224 模型 + 双端 typecheck + eslint 0 warning）、Backend `case-legacy-facts.service.spec.ts`（9/9）、Frontend cases/leads/settlements/calendar（112 文件 / 1868 passed）。
- **未完成／待决策**：二审、判决、结案三张卡仍只走既有版本化更正入口（无 `legacy_*` 列，需先定是否新增通用章节写接口）；公证详情「编辑公证与寄件信息」仍是独立弹窗（已改下拉，未并入卡片）；尚未部署 UAT 实库复验。

- **外部门户验证与修复（UAT `https://111.231.164.248`，`eb2196ac`）**：
  - **测试账号创建**：使用运营账号创建并绑定律师端测试账号 `uat_lawyer_20261128`（绑定至 `UAT测试律师-20261128-A` / `00120261128001`）与公证处端测试账号 `uat_notary_20261128`（`明川公证处`）；客户端账号因当前运营账号无 `CUSTOMER_ACCOUNT_CREATE`（`canCreate: false`）未创建，待有权限账号创建后复测。
  - **律师端修复（`frontend/src/api/cases.ts`、`LawyerCaseDetailPage.vue`）**：放宽 `lawyerCertificate` 对 0 附件及 `needDisclose` 附件数强制校验，并增加 `id` 路由参数空值守卫；上线后登录 `uat_lawyer_20261128` 实测 `/lawyer/cases/7b0b36d9-5aac-4e62-b28c-aba3de61c684`（`00120261128001`）正常渲染（0 条 `/undefined` 请求、登出 `204`）。
  - **公证处端修复（`frontend/src/api/notary-portal.ts`）**：放宽 `validOpening`/`validCertificate` 附件与可选字段校验及历史 `WAITING_CERTIFICATE` 阶段快照前置检查；上线后登录 `uat_notary_20261128` 实测 `NT-20261128-001` 详情与 `NT-20261126-213`「登记公证书」抽屉均正常加载（登出 `204`）。
- **阿里云 OSS 桶权限评估**：后端代理 `/api/v1/legacy-attachments/:id/content` 已接管鉴权且前端已移除裸直链；现阶段保持桶策略不变不影响日常使用，已于 `docs/operations/production-cutover-runbook.md` 标为可选后续安全加固项。
- **全仓库工程门禁与主干合入**：修复全部 42 处既有 ESLint 告警/报错后，`pnpm check:fast:prepared`（`architecture:check` 23 模块 / 224 模型 + 双端/根 `typecheck` + `eslint --max-warnings 0`）、`pnpm build:prepared`、Backend `case-delete.service.spec.ts`（10/10）与 Frontend `notary-portal`/`cases`/`NotaryMatter*`（497/497）全部通过；分支 `codex/case-cards-20261110` 以严格 fast-forward 合入并推送至 `origin/main`。

# 2026-11-28 夜间：生产切换准备（P0 全链写入验通 / P1 每日自动备份 / P2 切换 Runbook）

- **P0 真实写入闭环与删除留痕实测（UAT `https://111.231.164.248`，`ae8605a5`）**：
  - **测试客户软删除与留痕**：在页面软删除测试客户 `UAT复验测试客户-20261128`（编号 `880`），返回 `201`，活跃列表隐藏，`/settings/deletion-audit-logs` 与实库 `deletion_audit_logs` 同步写入完整留痕；
  - **测试案 `00120261128001` 真实流转与分角精度结算**：依次在浏览器真实上传 PDF、保存并提交 **`上传诉状`（1.25 万元）→ `确认诉状` → `提前结案`（2026-11-28 / 1.00 元，进入 `WAITING_ARCHIVE`）→ `发起第 1 次律师结算`（`1.23 元`）**（注：首次 `POST /launches` 超时中断后，界面正常触发幂等恢复并使用`用原请求重试发起`返回 `201`，实库 `case_settlement_launches` 落库 `a8bb98c3-ffa0-442b-8c02-39494a8c25b4`、`1.23`）；`归档案件` 按规则识别缺失结案评估/付款/退费清单并阻断提前归档。
- **P1 服务器每日自动数据库备份**：在 `ubuntu@111.231.164.248` 安装 `/usr/local/sbin/ip-bp-uat-daily-backup.sh` 与 `/etc/cron.d/ip-bp-uat-daily-backup`（每日 03:00 执行 `pg_dump -Fc`，保留 14 天），并完成首次实测转储（`dev_cor_uat-20261128-215342.dump`，12M）。
- **P2 生产切换手册**：新增 `docs/operations/production-cutover-runbook.md`，沉淀停写窗口增量回放、OSS 私有读签名前置、测试数据清理与 `codex/case-cards-20261110` 合入检查步骤。
- **P3 待业务/运维协同收口项**：外部三端门户（客户/律师/公证处账号）实测、停写窗口取最新老库增量包、配置阿里云 OSS 只读 RAM AK/SK 后再切桶私有读、以及确认合入 `main` 并推送部署授权。

# 2026-11-28 深夜：库内孤儿外键与 CHECK 收口、历史 OSS 附件鉴权代理与数据归属核查（已部署 `ae8605a5`，UAT 验证通过）

- **历史附件、费用与证物归属实库核查**：
  - `legacy_attachments` 57,297 条绑定 0 孤儿；针对此前盘点出的 1,858 个未绑定旧附件 ID 逐表核查旧库（63 张 `ip_t_*` 中间表）：1,450 个在旧库任何中间表都未引用（历史孤立上传/未保存草稿），408 个落在未迁移或已排除的次要/测试中间表；
  - `fee_records` 1,844 条全部具备案件（1,843）或公证（11）归属，`0` 条悬空；`evidence_group_versions` 715 组 `0` 孤儿，`evidence_items` 729 条中仅 29 条因尚未移交立案而 `case_id` 为空，属业务阶段正常态。
- **数据库孤儿清理与 5 项 CHECK 约束恢复（`20261128213000_clean_orphan_fk_rows_and_restore_checks`）**：按先子表后父表顺序清理造成 20 项外键冲突的全部历史孤儿行（含 `case_csv_imported_rows` 2,911、`case_trial_rounds` 407、`rights_holder_command_receipts` 49、`material_references` 17 等），并幂等恢复全部 5 项曾被移除的 CHECK 约束。
- **历史 OSS 附件后端鉴权代理**：`LegacyAttachmentsService.resolveContent` 与 `GET /legacy-attachments/:id/content` 校验内部身份、同部门与主体读取权限及 `https://*.aliyuncs.com` 白名单后代理拉取流；前端 `LegacyAttachmentsSection.vue` 缩略图、预览与下载全部切换为 `/api/v1/legacy-attachments/:id/content`。
- **部署脚本修复**：将 `scripts/deploy-uat.sh` 第 8 步 `prune` 改用单引号 heredoc（消除原嵌套双引号导致的结尾语法错）。
- **验证结果**：
  - 本地：`pnpm architecture:check`（23 模块 / 224 模型）、`backend tsc --noEmit`、`jest legacy-attachments.service.spec.ts`（5/5）、`frontend vue-tsc --noEmit`、`vitest LegacyAttachmentsSection.spec.ts`（2/2）与 `CaseDetailPage.spec.ts`（21/21）全部通过。
  - UAT（`ae8605a5`）：`prisma migrate status` 358 项全部最新；5 项 CHECK 约束均为 `convalidated = t`，20 项孤儿外键检查全部归零；未登录请求 `/api/v1/legacy-attachments/:id/content` 返回 `401`；已登录浏览器访问案件 `692026062636`（318 份历史附件）确认 317/317 缩略图与 318/318 下载链接全部走 `/api/v1/legacy-attachments/:id/content` 且图片 `200` 正常预览。

# 2026-11-28 晚间：全系统只读按钮巡检与 4 项前端契约/路由竞态修复（已部署 `b2941c2c`，UAT 复验通过）

- **全系统巡检发现并清零的 4 项问题**：
  1. **结算中心 → `诉讼退费`（`frontend/src/api/litigation-refunds.ts`）**：`isRow` 使用严格精确键集拒绝了后端正常返回的 `executionCaseNo` 与 `payee`，导致 HTTP 200 下误报“服务返回了无效的诉讼退费数据”。已改为允许这两个可选字段并校验其类型与枚举。
  2. **数据报表中心（`frontend/src/api/reports.ts`）**：`getReportsCenter` 仍校验元口径区间边界（`100000.00`/`300000.00`/`500000.00`），与后端已切换的万元口径（`10.00`/`30.00`/`50.00`）不一致，导致 `/reports` HTTP 200 下误报“报表读取失败，请重试。”。已同步更新为万元边界。
  3. **人员与权限页（`frontend/src/api/organization.ts`）**：`permissionActionValues` 及目录校验缺少后端已上线的 6 个权限动作（`CUSTOMER_DELETE`、`CUSTOMER_RESTORE`、`LAWYER_PROFILE_READ`、`LAWYER_PROFILE_MANAGE`、`CASE_DELETE`、`DELETION_AUDIT_READ`），导致 `/settings/people-access` HTTP 200 下误报“人员管理暂时无法加载”。已补全动作定义及部门级作用域校验。
  4. **公证详情切出路由竞态（`frontend/src/modules/leads/NotaryMatterDetailPage.vue`）**：从 `/notary-matters/:id` 切回 `/notary-matters` 列表瞬态时 `route.params.id` 为 `undefined`，触发一次 `GET /api/v1/notary-matters/undefined`（`net::ERR_ABORTED`）。已增加 `currentMatterId()` 守卫并在空值时中止旧请求、跳过加载。
- **验证与上线结果**：
  - 本地：`pnpm architecture:check`（23 模块 / 224 模型）、`pnpm --dir frontend exec vue-tsc --noEmit` 与 9 组前端 Vitest 套件（335 passed | 1 existing skipped）全部通过。
  - UAT（`ubuntu@111.231.164.248`）：部署 `b2941c2c` 至 `/srv/ip-bp-uat/releases/b2941c2c`，`ip-bp-uat` 为 `active`，`/api/v1/health` 返回 `200`，前端构建产物 `index-DIyycnuw.js` 已生效。
  - 真实浏览器复验（`https://111.231.164.248`）：`诉讼退费` 正常加载 4 笔退费与合计（未退 `¥336.00` / 应退 `¥558.00`）；`/reports` 个人与部门视图正常渲染全部指标、万元分档（`656/378/62/47`）并启用 `导出报表`；`/settings/people-access` 正常加载 11 位成员、5 个角色模板与团队；公证详情↔列表多路径切换 50 次请求中 `GET /api/v1/notary-matters/undefined` 为 0 次。

# 2026-11-28 傍晚：UAT 验收闭环 6 项流程缺陷修复、权限与库内函数收口并部署验证（`6c129785`）

- **P0 新建客户编号冲突（`20261128160000_sync_customer_counter_and_revoke_definer_public` + `business-numbering.service.ts`）**：迁移将 UAT 共享库 `customer_business_number_counters.last_value` 同步至客户表最大数字编号 `879`；同时调整 `allocateCustomerBusinessId(tx)` 为读取 `GREATEST("last_value", MAX("business_id"::bigint)) + 1`，避免导入或跳号后再次触发 409 冲突。
- **P1 出证后详情及历史在途公证抽屉加载失败（`notary-detail-read.ts`、`frontend/src/api/notary.ts`、`frontend/src/api/cases.ts`）**：
  - 允许出证阶段无强制公证书/披露附件（解除 `NT-20261128-001` 等无附件归档批次详情拒载）。
  - 历史快照（`legacyId` 或 `source === 'NOCOBASE'`）在 `readNotaryDetailFacts` 中统一标记为 `snapshotState: 'UNKNOWN_LEGACY'`；前端校验放宽历史快照在各在途阶段的物流、开箱照与阶段决定匹配校验，覆盖 `NT-20261126-080`、`NT-20261126-195`、`（2024）赣洪江证内字第 3299 号` 等批次。
- **P1 提前结案表单加载失败（`frontend/src/modules/cases/CaseListWorkflowPanel.vue`）**：移除列表工作流抽屉内对 `early-closure` 的前端 `owner.id` 硬编码拦截，改以服务端下发的 `canEarlyClose` 能力为准，使代办/非主办内部角色（如 `00120261128001` 协作场景）可正常加载提前结案表单。
- **P1 案内手工结算金额精确到分（`frontend/src/modules/settlements/settlement-preview.ts`）**：将 `roundManualSettlement` 从整元舍入改为规范化保留两位小数（如 `1.23 -> 1.23`、`1 -> 1.00`），与后端 `SETTLEMENT_V2` 分角精度一致。
- **P2 证物导航列表读取失败（`backend/src/modules/evidence/evidence-source-read.ts`、`evidence.service.ts`）**：兼容 UAT 存量 29 组尚无公证书记录的 `NOTARY_MATTER` 证物组及缺少 `externalEntry` 的历史导入案件，并在列表分页聚合中跳过缺失来源，避免 404/500 阻断整个页面。
- **安全与权限收口**：`CaseLegacyFactsService` 补齐 `AccessControlService.authorizeCase(actor, 'case.routine.edit', ...)`；数据库迁移 `20261128160000` 删除 `public.update_case_legacy_facts(...)` 并收回 `PUBLIC` 对 `public.revoke_case_archive(...)` 的执行权限。
- **验证与上线结果**：
  - 本地：`pnpm architecture:check` 通过（23 模块 / 224 模型）；`backend` `tsc --noEmit` 与 7 个 Jest 测试套件（54 个用例）全部通过；`frontend` `vue-tsc --noEmit` 与 8 个 Vitest 文件（537 passed | 4 skipped）全部通过。
  - UAT（`ubuntu@111.231.164.248`）：已部署 `6c129785` 至 `/srv/ip-bp-uat/releases/6c129785`，`ip-bp-uat` 为 `active`，`https://127.0.0.1/api/v1/health` 返回 `200`，`prisma migrate status` 显示 357 个迁移全部最新；`update_case_legacy_facts` 已删除、`revoke_case_archive` 已收回 `PUBLIC` 权限。
  - 真实浏览器 UAT 复验（`https://111.231.164.248`，已登录运营会话 + 实库交叉核对）6/6 全部通过：
    1. P0 新建客户：创建 `UAT复验测试客户-20261128` 返回 `201`，分配编号 `880`（`c32f917e-17c6-4250-be9a-1c07b06de44f`），实库 `customer_business_number_counters.last_value = 880`；
    2. P1 出证后公证详情：打开 `NT-20261128-001`（`9040db32-...`）正常加载来源线索、公证书与开箱记录；
    3. P1 历史在途公证办理抽屉：只读打开 `NT-20261126-080`（`审核开箱`）与 `NT-20261126-195`（`填写出证`）均正常加载表单，未提交；
    4. P1 提前结案表单：打开 `00120261128001`（`7b0b36d9-...`）`提前结案` 表单正常加载（未提交，状态保持 `WAITING_COMPLAINT`）；
    5. P1 案内手工结算精确到分：`00120261128001` 保存律师手工结算金额 `1.23` 元返回 `200`，页面摘要与刷新均显示 `1.23 元`，实库 `case_settlement_terms`（`version = 2`）落库为 `1.23`；
    6. P2 证物导航：`/evidence` 导航统计（全部 729 / 686 案）与表格全部 `200` 正常加载。

# 2026-11-28 下午：修复 `audit_events`/`upload_drafts` 触发器故障、打通在途迁移流转与原生卡片融合（已部署 `d87fef51`）

- **P0 触发器故障修复（`20261128140000_restore_actor_path_trigger`）**：排查发现 `20261127150000` 批量放宽触发器时将 `public.enforce_case_client_mailing_actor_path()` 替换为空实现，导致 `audit_events` 与 `upload_drafts` 在内部用户写入时不自动回填 `internal_actor_user_id`，进而使客户、线索、上传草稿等全部新增／流转触发 `23514`（`audit_events_actor_path_check`）失败。已前向重建该函数：保留内部操作人自动回填与三端互斥校验，同时不恢复严格阶段异常校验，并在 UAT 数据库 `BEGIN ... ROLLBACK` 实测确认写入通过。
- **在途迁移线索／公证流转打通与回放修复**：
  - 修复 `LeadService.responseSnapshot` / `receiptResult` 漏同步 6 个 `legacy*` 字段导致 `lead.service.spec.ts` 创建幂等回放失败的缺陷；
  - `ClientLeadService`（`review` / `batchProxyReview`）放行 `creationChannel === 'HISTORICAL'` 且缺失 `pushedAt`/`pushedByUserId` 的待审核线索（代审时自动补填推送信息）；
  - `LeadService`（`canDecideEvidence`、`writeEvidenceDecision`、`confirmProxyEvidence`）与 `LeadNotaryService`（`transfer` / `createBatch`）放行缺失 `activeReviewDecisionId` 的 `HISTORICAL` 待取证决策线索，并在外键要求时同事务补建 `LeadReviewDecision` 锚点；
  - `notary-display-read.ts`、`notary-list.service.ts`、`notary-opening-review.service.ts`、`notary-issuance-decision.service.ts`、`notary-certificate.service.ts`、`notary-return-archive.service.ts` 对历史回填公证事项全面开放待开箱／开箱审核／出证决定／待出证／待退货能力与流转（缺前置表且遇外键约束时同事务补建 `notary_matter_evidence` / `notary_opening_review_decisions` / `notary_issuance_decisions` 锚点，使原生 `initializeNotaryEvidence` 与 `initializeNotaryFees` 正常运行）。
- **原生卡片深度融合**：`CaseDetailsSections.vue` 增加 `#tools-<sectionKey>` 与 `#section-<sectionKey>` 插槽；移除 `CaseDetailPage.vue` 中 3 个独立 `.legacy-panel` 卡片及“仅供查阅”隔离提示，将「编辑补充信息／撤销归档」并入原生 `case-info` 卡片头部，将「涉案商品明细／披露信息」并入原生 `lead-info` 卡片，将「补充实收流水」并入原生 `closure-info` 卡片；同步合并 `LeadDetailPage.vue` 客户审核记录并去除 `NotaryMatterDetailPage.vue` 隔离提示。
- **验证与上线**：`pnpm architecture:check`（23 模块、224 模型）、`backend tsc --noEmit`、`frontend vue-tsc --noEmit`、11 组后端 Jest 套件（含新增 `legacy-workflow-unblock.spec.ts` 4/4，共 334 项全通过）及 7 组前端 Vitest 套件（214 通过 / 15 既有跳过）全绿。`scripts/deploy-uat.sh d87fef51` 部署成功（356 项迁移含 `20261128140000_restore_actor_path_trigger` 全部就位，双端构建成功，`ip-bp-uat` 为 `active`，`/api/v1/health` 200）。

# 2026-11-28 午后：旧库迁移收口、留痕全实体接入与历史字段／附件完善（已部署 `49aee54d`）

- **全实体删除留痕与日志页**：抽取独立共享模块 `DeletionAuditModule`；新增 `/settings/deletion-audit-logs` 页面与导航入口；接入线索、公证取证批次（`lead-notary-delete.service.ts` / `.controller.ts`）、客户软删除（`customer-lifecycle.service.ts`）与历史附件（`LEGACY_ATTACHMENT`）同事务删除留痕；公证批次清理补全 `notary_return_amounts.source_evidence_matter_id`。
- **历史 OSS 附件展示与删除**：新增 `LegacyAttachmentsService` / `Controller`（`GET/DELETE /legacy-attachments`）及前端 `LegacyAttachmentsSection.vue`，已在案件、公证批次、线索与客户详情页挂载并支持分类折叠、直接打开 OSS 与留痕删除。
- **案件／线索／公证历史字段补全与直接编辑**：`CaseLegacyFactsService` 改用 Prisma `case.update` 直接维护 14 个补充字段（含调解号、历史开庭日、历史公证号、历史执行案号/日期与客户/律师结算备注）；`case-read.service.ts`、`CaseDetailPage.vue` 与 `case-workspace-read-model.ts` 补齐 `legacyProducts` 采购/物流/证物/退货全列及历史公证/取证/寄件/线索展示；线索审核意见无 `legacyApprovedOn` 亦可回退显示。
- **缺陷修复**：修复 `cases.ts`、`leads.ts`、`notary.ts` 中 6 处 `requestJson` 重复 `JSON.stringify` 参数问题；`case-list-display-read.ts` 在保留跨部门/源头校验拦截的前提下对缺失 `sourceLead`/`externalEntry` 的历史案件记录告警并安全降级，避免列表整页 500；同步修复 `CaseFilingPanel.spec.ts` `province: null` 断言。
- **验证**：`pnpm architecture:check`（23 模块、224 模型）、前后端 TypeScript 类型检查（`tsc --noEmit` / `vue-tsc --noEmit`）、7 组后端 Jest 单测（37 项）与受影响前端 Vitest 套件（含 `CaseDetailPage.spec.ts` 21/21、`CaseWorkspaceIntegration.spec.ts` 57 通过 / 10 既有跳过、`api/cases.spec.ts` 351/351、`api/leads.spec.ts` 32/32、`api/notary.spec.ts` 34/34 等）均已通过。
- **发布状态**：线上 `/srv/ip-bp-uat/current` → `/srv/ip-bp-uat/releases/49aee54d`；UAT 部署备份（13M）、无待执行迁移（355 项）、Prisma 生成与双端构建均成功，`ip-bp-uat` 服务 `active`，`/api/v1/health` 返回 200，`legacy-attachments`／`deletion-audit-logs`／`cases`／`leads`／`notary-matters` 与 SPA `/settings/deletion-audit-logs` 实测响应正常。

# 2026-11-28 凌晨：案件删除留痕端到端（已上线，UAT 验收通过）

V2 目标四「可删且留痕、日志可查、禁止删除被拦截、留痕与业务同事务」完成首类实体（案件）的闭环。

- **留痕与删除**：删除案件与写入 `deletion_audit_logs` 在同一事务内完成，留痕落库失败则删除一并回滚；事务内先锁案件行并校验 `expectedVersion`，权限校验也在事务内复核。留痕记录部门、实体类型、业务编号、可读标题、删除原因、操作人账号与姓名、当时所属角色、被删数据摘要（阶段、客户、负责人、创建时间、来源种类、既有审计事件索引）与删除时间。
- **业务门禁**：费用、历史付款、结案付款、结算、退款申请，以及已确认诉状、立案提交、正式立案任一存在即拒绝删除并说明命中事实；外键只作兜底（证物、被告、回执等附属记录由外键拦截）。删除原因必填 1 至 500 字。
- **权限**新增 `case.delete` 与 `deletion.audit.read` 两个部门级权限位，授权继承部门级「删除客户」的角色范围（是否改为独立授权待业务确认）；越权账号删除与查日志均 403。
- **只追加**：留痕表属主改为 postgres，应用角色仅保留 SELECT 与 INSERT，已无法修改或删除留痕；三个历史删除函数收回 PUBLIC 执行权（应用仅保留 `delete_legacy_case`），SQL 见 `docs/operations/sql/20261127-restrict-legacy-delete-functions.sql`。
- **查询接口**：`GET /deletion-audit-logs` 按部门范围返回 `{items,total,page,pageSize}`，支持实体类型与删除时间范围过滤，非法参数 400。前端日志页面与线索／公证／客户三类删除入口尚未接入。
- **实测**：UAT 真实删除一条空白测试案件返回 200，留痕记录操作人 `zhichan`／徐梦梦、角色 `["A/B/C 运营试测补充权限","UAT知产运营"]`、原因与摘要完整，查询接口可查，案件详情随后 404；有退款与诉讼流程事实的案件删除被拒并逐项说明；缺原因 400、版本过期 409、非法 entityType 与 page 400；无授权账号 403。
- **新发现（非本轮引入）**：`cases` 表允许插入来源为空白的案件，但案件列表读取会因「案件摘要来源不完整」整体 500——数据层约束与读模型约束不一致，造数与迁移脚本需注意；已清理探针数据，列表恢复正常。
- **验证**：后端新增两个 spec 共 14 项通过，受影响套件 51 项通过（均在服务器发布目录执行）；前端 372 项通过；服务器构建通过。
- **发布状态**：线上 `/srv/ip-bp-uat/current` → `98e23064`（`d944243f` 首次实现、`08ea5c87` 审查修复、`5371b7f1` 错误码与 Spec、`98e23064` 留痕查询拒绝码）。

# 2026-11-27 夜：客户开票档案缺口对账与补迁（4 家已补，UAT 实测通过）

V2 对账中「客户开票档案 27 套」一项完成对账与补迁。

- **对账结论**：旧库 25 个客户有开票抬头（另有 1 条占位主体），新库原有 20 套档案。差额两类：一是新库存在 12 组半角／全角同名重复客户（旧库只有 1 个），归属判据取「与旧库写法一致且承载案件线索」者（名创优品全角 33 案／半角 0，百事通全角 11 案 8 线索／半角 0）；二是旧库「嘉厚所（技术测试）」仅抬头、无税号与银行且新库无对应主体，登记待核不建档；旧库「北京金洪恩教育科技有限公司」的新库客户已软删除，不补建。
- **补迁**：新增 `scripts/legacy-import/sql/20261127-backfill-invoice-profiles.sql`，为百事通（技术测试）、名创优品（横琴）、快看世界（北京）、圣戈班舒热佳（青岛）补开票档案并恢复 4 条主体↔客户关联。口径与既有 20 套一致（抬头／税号／`bank` 拼接银行+账号+地址电话／类型「历史迁移开票资料」／审计事件 `customer.invoice_profile.save`）。
- **执行**：应用角色下事务干跑后正式执行，档案 20 → 24、版本 24、审计 24、关联 4；重跑计数不变（幂等）。`GET /customers/:id/invoice-profile` 四家 200 且字段与旧库一致。
- **顺带核实**：V2 的「清理假执行记录」一项在共享库已完成——外录执行收尾 37 条、执行立案 49 条全部有旧库事实支撑（执行日期 26 ∪ 执行案号 31 = 49），无伪造残留；其中 12 条「有案号未执行完」只有执行立案，无收尾记录，分层正确。
- **遗留**：开票档案仍有 2 家未建（嘉厚所待核、北京金洪恩已软删除），与 V2 的 27 套口径差 3 套，差异原因已留档。

# 2026-11-27 晚间：标的额单位统一为「万元」（已上线 e7b610ae，UAT 验收通过）

V2 四步对账中「标的额万元口径与报表口径」一项完成。旧库迁入的案件标的额本就是万元（0.1~800），但原生案件按元录入、报表分档又按元阈值实现，同一张报表里混着两套单位，迁移后历史案件会整体落进第一档。

- **数据换算**：新增前向迁移 `20261127160000_normalize_claim_amount_to_wan`，把原生案件（线索／公证来源）按元录入的存量标的额换算为万元——案件级 `cases.complaint_amount` 16 条（10000 元 → 1.00 万元）、诉状确认 `case_complaint_confirmations.amount` 15 条、提交立案 `case_filing_submissions.claim_amount` 0 条；历史外录案件的 1,127 条原值未动。换算在应用角色下事务执行，触发器放行，改前已在事务内干跑验证。
- **报表口径**：`report-money-metrics` 的分档边界由元口径 100000／300000／500000 改为万元口径 10／30／50，与报表 Spec 早已写明的「10／30／50万元分档」一致；累计标的额与已归档平均标的额的页面、导出表头统一标注万元。
- **前端标注**：标的额录入表单、案件列表列、详情卡、日历、客户侧与批量立案统一标注「（万元）」；诉状提交的金额示例由「如 6500」改为「如 6.5」。
- **实测**：UAT 报表中心 department 视图 1,143 件已知标的额分布为 0~~10 万 656 件、10~~30 万 378 件、30~50 万 62 件、50 万以上 47 件，累计 15379.11 万元（换算前全部落第一档）；导出 CSV 表头为「累计标的额（万元）」；原生样本 `86120261026014` 标的额显示 1.00 万元。案件列表与详情回归（all／待开庭／待判决／执行中／已归档）无失败。
- **验证**：后端报表三套件 58／58（在服务器发布目录执行，本地 Prisma 生成客户端受限）、前端报表与案件等 85 个文件 1518 项通过 1 跳过，前端 `vue-tsc` 与服务器 `tsc` 构建通过。
- **发布状态**：线上 `/srv/ip-bp-uat/current` → `e7b610ae`（`18018762` 数据与后端口径、`faa103e9` 前端标注与 Spec、`e7b610ae` 测试夹具）。其中最后一条只改测试夹具，运行时与 `faa103e9` 一致。
- **遗留**：`CaseFilingPanel.spec.ts` 的「registers a real court…」用例在 HEAD 即失败（组件多传 `province` 字段），已用单文件 stash 在 HEAD 复现，属既存失败，未在本轮处理。

# 2026-11-27 傍晚：案件阶段列表与详情读取修复（已上线 f0883398，UAT 验收通过）

上一条「历史补迁接续」留下的最高优先级故障已收口。12 个阶段列表此前整页被前端拒收（外录快照 `known` 键集与契约不一致），详情另有独立故障；三个根因各自独立，均已在共享 UAT 上修复并实测。

- **列表契约**：后端列表与详情共用 `normalizeExternalKnown`，按 9 键契约投影外录快照（缺键补 null，多余键丢弃）。此前只有详情使用，列表直接回传原始 JSON。
- **开庭记录 id 版本**：本轮补迁的 367 条原生开庭记录使用 UUID v5，前端严格校验要求 v4，导致待开庭／待判决／待执行立案／执行中详情被整体拒收。在共享库原地把 367 条 id 改为 v4、359 个案件指针清空后恢复（外键为 `ON UPDATE RESTRICT`，需三步绕开）；`audit_event_id` 未动，改前 367 行已备份到服务器证据目录。改后待开庭、待执行立案、执行中详情样本全部通过。
- **已归档详情 404**：后端归档读守卫要求结案→归档链带执行收尾或早结案锚，历史「外录时即 ARCHIVED」案件（876 条，全部 `HISTORICAL_BACKFILL`）不满足而返回 404。守卫只对 `initialStage=ARCHIVED` 的外录案件豁免该锚要求，原生案件校验与其余链条公式不变。
- **案号校验**：外录案件无受理记录时，案号可能落在案件级字段（576 条无正式立案日的案件），前端原校验要求与外录快照严格相等。改为快照有案号时要求相等、快照无案号时接受合法案号字符串。
- **部署障碍**：`deletion_audit_logs` 与 `legacy_attachments` 由管理员身份建表，属主是 postgres，应用角色无任何权限，`pg_dump` 备份步骤直接失败。已把两表属主对齐为 `ipbp_uat_app`，删除留痕表额外 `REVOKE UPDATE, DELETE` 保持只追加。
- **验证**：后端 `case-read.service` 90／90、`case-read.controller` 36／36、`lead-notary.service` 20／20；前端 `api/cases` 351／351、`case-workspace-read-model` 29／29、三个页面组件 108 通过 1 跳过；前端 `vue-tsc` 通过，服务器端 `tsc` 构建通过。UAT 实测：17 个阶段列表全部可解码、每阶段详情样本全部通过、分页三页正常（合计 2,243 件）、`692026062654`（案件级案号）与 `692026062663`／`692026062662`（原 404 归档件）均正常。服务 active、健康 200，日志无 23514 与 ERROR。
- **发布状态**：线上 `/srv/ip-bp-uat/current` → `f0883398`（本次三个提交：`3e47d44e` 迁移与 schema、`195ecac3` 读取修复、`f0883398` 文档）。分支 `codex/case-cards-20261110` 尚未合入 `main`，按授权口径另行安排。

# 2026-11-27 历史补迁接续（服务器隔离演练，待发布）

UAT 已应用 `20261127150000_relax_guards_and_native_legacy`。按旧 ID 和现有案件归属核实了 385 条诉调号、367 条开庭日期、862 条旧公证书编号、31 条执行案号和 26 条执行日期。案件审级、当前受理、当前判决分别有 2,220、394、251 条指针。沿源线索旧 ID 核实公证商品关联 203 条。附件表统计 57,297 条绑定，与导入脚本条数一致，应用角色缺读取权限，文件可用性和业务归属待逐项核验。详情在现有接口和卡片内读取已核实的案件字段，公证内部详情识别补迁后的来源标记及商品 ID。

本地 Codex 已通过 SSH 复用服务器入口。服务器空基线重放了 353 条迁移，逐份匹配 UAT 校验和。单独的诊断副本已恢复迁移改动的 361 个触发器函数和移除的 5 个 CHECK，全部定义与基线一致，恢复前后数据导出哈希一致。完整恢复仍被 20 个存量外键冲突阻断，补迁前备份已复现全部冲突。恢复守卫后，861 条已归档案件符合归档来源链不一致条件，样本的普通 UPDATE 被拒绝。线上发布仍为 `25d6caea`。

案件详情已补历史日期和案号的响应校验。附件按旧 ID 核对，35,134 个旧附件中 33,276 个已有绑定，还有 1,858 个待核归属。服务器抽检 7 类 OSS 样本可读且字节数与元数据一致，应用侧受控预览和下载待接入。完整恢复、历史写入兼容、结算及删除留痕仍待处理。详见[本次演练证据](operations/uat-legacy-card-followup.md#2026-11-27-服务器隔离演练)。

# 2026-11-23～24：律师库与无账号律师指派（已上线 dac3008e，验收通过）

用户确认「指派不应要求律师有账号、无账号交付走线下」，本轮按方案 S-0～S-2 实施并部署到 UAT。核心是把承办主体从登录账号切到律师档案：`LawyerProfile` 加 `email`／`barNumber`／`law_firm_credit_code`／`region`／`status`／`source`／`version`／`updated_at` 与两个枚举，两支迁移已 apply（枚举与列，权限按 `lawyer.account.manage` 的 DEPARTMENT 授权复制）；`GET /cases/:id/lawyer-accounts` 保留路径但改查档案，返回 `hasAccount`／`accountStatus`；指派与匹配命令改为档案校验，`lawyerProfileId` 与 `lawyerAccountId` 至少其一，账号存在与否不参与；`capability` 不再把无绑定／停用账号判为冲突；幂等指纹改按档案，历史回执按旧公式双兼容重放。新增 `lawyer.profile.read/manage` 与 `lawyer-profiles` 控制器（列表／详情／新建／编辑／停用／开通账号），前端新增「律师库」页面与菜单，账号页补邮箱／手机／角色／用户类型／律所，指派抽屉、批量面板、匹配表单均改按档案选人并标注「未开通账号」。部署中发现并修复两个既有缺陷：前端匹配前置校验仍强制 `lawyerAccountId`（`74d0dbbb`）、后端 `normalize` 丢弃匹配时的结算约定（`dac3008e`）。UAT 实测四条链路通过：律师库建档、待匹配一次完成指派＋约定、诉讼阶段补指派不改阶段、无账号律师结算 100.00 照录；回填 7614 条档案（LEGACY_MATCH 7613／ACCOUNT_CREATE 1）。2026-11-24 追加：按用户决定把律师库读写放开给所有运营角色（迁移 `20261124091500` 给 5 个启用模板补 `lawyer.profile.read/manage`，`admin`／`manager`／`pinwei`／`zhichan` 实测可用），并修复「设置」分组原先只按人员／公证／账号权限显示、导致 `admin` 有权限却无菜单入口的问题（`164ae904`）。新增只读体检脚本 `backend/scripts/check-case-guards.mjs`，全量体检 1977 个未指派案件：可通过 1208（诉讼阶段全部健康），受阻 769（待归档 33、执行中 53、待执行文书 16、已归档 666）。用户选方案 C：用 `backend/scripts/backfill-external-closures.mjs` 依老系统 MySQL 备份补录 21 件外部结案（审计标注迁移补录与原案号），并以迁移 `20261124103000` 放宽结算前置，允许无律师案件先录条件、先发起（`lawyer_id` 记 NULL，界面标「待归集」）；`01920261118018` 实测 100.00 发起成功。遗留：补指派对待归档案件仍不可用（版本冻结），无律师结算尚未实现自动归集，12 件缺结案日期或多义的案件待业务确认。既存问题：`case-read.controller.spec` 在 HEAD 即失败（缺 `CaseMaterialService` provider）。验收记录见 [律师库与无账号律师指派验收](operations/uat-2026-11-23-lawyer-library.md)，体检与补录口径见 [未指派案件的守卫健康体检](operations/2026-11-24-case-guard-health.md)，方案见 [律师库与无账号律师指派方案](superpowers/specs/2026-11-23-lawyer-library-unbound-assignment.md)。

# 2026-11-23 傍晚：律师结算与客户结算操作验收（线上 bc443bf4）

用户要求验收两侧结算发起操作。自动化测试：前端结算页 39 通过 / 4 跳过、后端结算模块 350/350。UAT 以 zhichan 实测案件 00920261118140（待归档、律师曹月已指派）：客户侧与律师侧摘要卡「发起结算」均真实发起成功，客户 5600.00／律师 1400.00 各自 nth=1 并带真实 lawyerId，两侧余额隔离、发起后按钮置灰并给出原因；无律师案件 04320261118824 的律师侧置灰并提示「该案件未指派律师，无法发起律师结算。」。原「律师卡点击无反应」缺陷确认已修复，两侧放行。本轮在 UAT 真实写入 2 条 launch（客户 ba7c411d、律师 64fc06c7），保留为验收证据，撤销方式见回执。遗留测试债：双摘要卡整组用例仍为 it.skip。回执见 [两侧结算操作验收](operations/uat-2026-11-23-settlement-acceptance.md)。

# 2026-11-23 下午：放宽承办律师补指派窗口（已部署 13672a99 / bc443bf4）

用户确认方案 A。口径改为「锁定已建立的承办关系，不是空缺本身」：当前无承办律师时，任意阶段（含已归档，归档后仍可录律师结算）都可补指派，只递增案件版本、不推进阶段；已有承办律师的变更仍限待匹配／待写诉状／确认诉状，正式立案后不得改派。待匹配仍走匹配表单，避免先指派再匹配时静默丢结算约定。改动覆盖 `case-lawyer-assignable.ts`、`case-lawyer-assignment.service.ts`／DTO、候选律师接口、详情入口判定、前端解码白名单与批量面板受阻文案；同步登记 DECISIONS 与 cases.md。验证：指派服务 17/17、账号服务 15/15、后端案件模块 156 套件通过（2 套件 21 例为 HEAD 既存，基线复跑确认）、前端案件模块 72 文件通过、详情页 21/21、vue-tsc 与测试环境构建通过。线上 `current` → `bc443bf4`，健康 200。实测 `00320261118513`（待正式立案）capability 200、候选列表 200 显示「顾言」、抽屉可打开到「确认指派」；未做真实写入。相对首轮新放开 1412 件无律师案件，待匹配 319 件仍走匹配表单。回执见 [放宽承办律师补指派窗口](operations/uat-2026-11-23-13672a99.md)。

# 2026-11-23 下午：案件详情指派律师入口（已部署 f518dba4）

详情页在 `WAITING_COMPLAINT` / `WAITING_COMPLAINT_CONFIRMATION` 且服务端 `capability.canAssign=true` 时给出「指派律师」（无承办律师）或「变更承办律师」入口，抽屉内按姓名搜索候选、提交后刷新详情；指派不推进阶段。后端首次指派推进版本时不再写死 `stage='PENDING_MATCH'`，改按 `LAWYER_ASSIGNABLE_STAGES` 校验，已过匹配阶段的案件可补指派。`PENDING_MATCH` 仍走匹配表单（那里同时落结算约定）。验证：指派服务 15/15、案件模块前端 72 文件 1255 通过、详情页 20/20、vue-tsc 与测试环境后端构建通过；线上 `current` → `f518dba4`，产物 `index-CbwlrebE.js`，能力接口实测负责人 200／非负责人 403。已知边界：无律师案件中 378 件待正式立案、192 件待提交立案、666 件已归档、33 件待归档仍锁定不可指派，待归档案件依旧无法发起律师结算。回执见 [案件详情指派律师入口](operations/uat-2026-11-23-f518dba4.md)。

# 2026-11-23 上午：客户删除与重复校验（已部署 adb463e1）

客户模块新增软删除：详情页「删除客户」先读关联数量（线索/案件/协议/结算/资产/账号），准入客户必须填原因，删除后从列表/详情/隐藏，「已删除客户」名单可恢复；数据全保留，已删除客户的既有线索与案件仍可继续办理，但不能新增。配套三条迁移：新增 `customer.delete`/`customer.restore` 权限并按草稿权限补授权、删除 `customers_deleted_never_admitted_check`、重写两个删除守卫与 `customers_deleted_state_check`。新建客户改为名称与证件号同时相同即 409 `CUSTOMER_DUPLICATE` 拒绝，不再提供「同名继续原因」。验证：客户模块后端 251/251、前端 278 通过、vue-tsc 与 ESLint 通过；UAT 三条迁移已应用，事务内实测准入客户删除→恢复、已删除客户案件仍可更新、新增线索被拒。已知边界：详情页按钮尚未接服务端 `capabilities.delete` 投影。回执见 [客户删除与重复校验](operations/uat-2026-11-23-customer-delete.md)。

# 2026-11-23 上午：线索详情页卡内编辑（已部署 cdf7f727）

按运营截图标注改三处：删除详情页顶部「编辑线索」入口；基础信息卡「编辑」改为卡内全字段表单（案件类型／来源／平台／发现日期／店铺名／店铺 ID／侵权类型／披露标记／备注，客户与权利主体与运营只读）；商品信息卡增加「新增商品」，商品行改为卡内增删改。具备 `edit` 用 `PATCH /leads/:id` 整包提交，仅 `routineEdit` 时仍走 `routine-profile` 窄通道，行为与改前一致；未放宽「仅待推送可改业务字段」规则。新增商品必须由前端生成 UUIDv4，否则后端「全有或全无」商品校验会返回 409。验证：详情页组件 38/38、线索模块 452 通过、vue-tsc／ESLint／Prettier 通过；`architecture:check` 的 3 项失败为既存问题。线上 324 迁移无待应用，健康 200，产物 `index-4Z2TYQLO.js`。回执见 [线索详情页卡内编辑](operations/uat-2026-11-23-cdf7f727.md)。

# 2026-11-13 下午：联系人表格化（已部署 ff5bbbf2）

客户基本信息「联系人关系」改为表格式：表头（联系人/联系方式/登记时间/操作）、首字母头像、主要联系人胶囊标签、右对齐编辑删除；空列表不渲染表头。权利主体原就是表格，本轮沿用统一表头与行高。线上用「上海新创华文化发展有限公司」4 位联系人核对。回执见 [联系人表格化](operations/uat-2026-11-13-ff5bbbf2.md)。

# 2026-11-13 下午：案件筛选布局与公证进展列（已部署 e4bbceed）

案件筛选面板由八列横排改为三列栅格（标签左、输入右），面板宽 980px，按钮右对齐，窄屏两列；字段未删。公证列表移除「已流转诉讼 · 阶段」蓝色链接及配套映射。线上核对：筛选面板 980×255，公证列表 linked-case 为 0。回执见 [案件筛选布局与公证进展列](operations/uat-2026-11-13-e4bbceed.md)。

# 2026-11-13 下午：服务器环境后端单测（已部署 4630f5e8）

在 UAT 服务器发布目录直接跑 jest（绕开本地 prisma generate 限制）。首次 10 项失败：软删过滤改变查询形状；修正期望后 3 项仍失败，因模拟行缺 `unlinkedAt`，服务改为 `== null` 缺省视为有效关联。最终 customers 模块 19 套件 / 251 项全部通过。回执见 [服务器环境后端单测](operations/uat-2026-11-13-4630f5e8.md)。

# 2026-11-13 下午：权利主体解除关联闭环（已部署 1e0ab674）

关联表新增 `unlinked_at` 软删；不删唯一键，重新关联复用原行复活，避免重复对。DELETE 校验在用资产（>0 返回 409），列表/详情/可关联查询统一过滤。线上 DELETE 200、关联消失、编辑仍 200。迁移首次因索引被资产外键依赖失败两次，最终只加列并补回 pair 唯一索引。验证脚本误解除真实主体关联，已 SQL 恢复并清理测试主体。回执见 [权利主体解除关联闭环](operations/uat-2026-11-13-1e0ab674.md)。

# 2026-11-13 下午：权利主体编辑上线、解除关联回退（已部署 88d77333）

新增 PATCH 权利主体接口与编辑弹层（共用资料，改动影响所有关联客户），线上 PATCH 200、版本递增、审计写入。解除关联首版 DELETE 触发 P2003：关联行被权利资产与命令回执 Restrict 引用，无法物理删除；已回退接口与按钮，待加 `unlinked_at` 软删与部分唯一键迁移后再做。回执见 [权利主体编辑上线、解除关联回退](operations/uat-2026-11-13-88d77333.md)。

# 2026-11-13 中午：权利资产列表视觉（已部署 59608b32）

权利资产子页补齐视觉：紫色摘要条（数量、全部有效/部分待核对、最近到期与年限）、类型着色标签、表头浅底与紧凑行高、行悬停。字段、列顺序、编辑弹层、批量上传与视图切换未动。线上用「上海新创华文化发展有限公司」1 条商标核对；摘要显示「部分待核对/暂无到期日期登记」因该资产状态与有效期未登记。回执见 [权利资产列表视觉](operations/uat-2026-11-13-59608b32.md)。

# 2026-11-13 中午：退费确认说明（已部署 f69ee875）

诉讼退费的「确认已登记完整」在无清单时置灰，现于下拉下方补一行 11px 浅灰说明：「确认已登记完整」需先登记并保存退费清单。有清单的案件不显示。线上 003/019 对照验证，样式与显隐正确。回执见 [退费确认说明文案](operations/uat-2026-11-13-f69ee875.md)。

# 2026-11-13 上午：客户资料栅格收紧（已部署 9aee315b）

客户详情「客户资料」卡从三列改为两列、标签列 168px、行分隔线整行化，窄屏回落单列；其余区块暂未改。另外复核：待归档操作与字段流转未发现新缺陷；「确认已登记完整」需先登记过退费清单（后端 `confirmationNeedsPriorInventory` 明确要求 expectedVersionId），属规则设计而非 bug。回执见 [客户资料栅格收紧](operations/uat-2026-11-13-9aee315b.md)。

# 2026-11-13 上午：金额待确认并入结案表单（已部署 e9a273c6）

结案金额为 UNKNOWN 时不再先勾确认框，直接渲染表单；表单内「金额待确认」勾选决定提交状态，取消后可输入金额（含 0）。过程中发现并修复一个真实缺陷：此前尝试漏删 `abandonPreparation` 内的 `confirmedUnknownAmount` 引用，点击「放弃旧上传准备」会抛 ReferenceError，导致未知上传无法放弃；现已清除并通过两个上传安全用例。UAT 四条案件金额均为已知，未知路径由单测覆盖。回执见 [金额待确认并入结案表单](operations/uat-2026-11-13-e9a273c6.md)。

# 2026-11-13 上午：结案卡按钮与刷新（已部署 1008b3ea）

卡片底部去掉重复的「取消」，只保留「保存」，关闭统一走抽屉底部；结算保存成功后通过 `done` 事件触发 `refresh()` 重新读取案件与列表。金额待确认并入表单的尝试两次触发上传安全用例失败（放弃原草稿提示路径被改变），已回退，留待单独一轮处理；当前四条案件金额均为 KNOWN，不受影响。回执见 [结案卡按钮与刷新](operations/uat-2026-11-13-1008b3ea.md)。

# 2026-11-13 上午：付款类型并入结案表单（已部署 090e2f06）

待归档 3 条案件付款类型为 UNKNOWN，原逻辑要先单独选类型才出表单，导致同按钮两种画面。现改为表单内字段：下拉含「请选择付款类型」，未选时保存被拦并提示，选择后随结算命令一并提交（命令本就带 paymentType，无需改后端）。线上四行均显示 16 字段完整表单。安全用例按新交互改写，未放宽「不得推断缺失事实」。回执见 [付款类型并入结案表单](operations/uat-2026-11-13-090e2f06.md)。

# 2026-11-13 上午：结案卡改为单张平铺表单（已部署 13923b7e）

待归档「结案更新」去掉结案信息摘要、版本历史与「更正结案资料」按钮，直接展示一张表单：结案日期/金额、客户与律师结算金额、付款类型与文书、付款记录表、已付款合计、诉讼退费、是否涉及结算。仅无结算权限时回退结案资料表单。付款类型为「待确认」的案件仍需先选类型——测试禁止推断缺失事实，自动推断已回退。回执见 [结案卡改为单张平铺表单](operations/uat-2026-11-13-13923b7e.md)。

# 2026-11-13 上午：待归档统一结案卡（已部署 202a8ab4）

第 2、3 行「结案更新」打开不同卡片的根因：待归档有 settlement-update / record-closure / correct-closure 三条路径，各自渲染结算面板或结案表单。现合并为同一分支：顶部固定结案信息，下方按权限渲染「结算与回款」段，并删除独立结算分支。线上四行段落结构一致，数据差异只体现在退费数据与付款类型前置步骤。回执见 [待归档统一结案卡修复](operations/uat-2026-11-13-202a8ab4.md)。

# 2026-11-12 傍晚：结案卡并入结算与回款段（已部署 36a79251）

待归档「结案更新」卡在可更正且可更新结算的案件上，同卡下方渲染「结算与回款」段（付款记录/诉讼退费/实际回款），两段各自保存。未登记案件不显示；当前 UAT 无同时具备两种权限的待归档案件，双段视图待在真实数据确认。回执见 [结案卡并入结算与回款段](operations/uat-2026-11-12-36a79251.md)。

# 2026-11-12 傍晚：待归档统一结案卡（已部署 e9ee6480）

待归档列表主操作统一为「结案更新」，未登记与已登记都打开同一张结案资料卡：未登记为登记模式，已登记为更正模式，字段与首次登记一致且全部可编辑。有结案动作时不再并列结算入口；结算与回款仍在详情页「更多操作」。线上三行核对：入口、标题一致，字段 8/8、16/16、3/3 可编辑。回执见 [待归档统一结案卡](operations/uat-2026-11-12-e9ee6480.md)。

# 2026-11-12 傍晚：结案更新改名（已部署 343fd942）

「结算更新」统一更名为「结案更新」：待归档列表按钮、抽屉标题、继续按钮、详情更多操作、归档提示与保存成功提示。已登记结案资料与未登记仍分别使用结算面板与结案资料面板，两卡合并涉及两套提交/幂等/版本校验，本轮未夹带，建议下一轮以「登记结案资料」卡为宿主合并。回执见 [结案更新改名](operations/uat-2026-11-12-343fd942.md)。

# 2026-11-12 下午：结算更新入口与退费登记权限（已部署 eb95997b）

待归档列表把 `record-closure` 也显示成「结算更新」，导致同一按钮打开结算卡片和登记结案资料两张不同页面。取消重命名：有结案资料显示「结算更新」，缺失时显示「登记结案资料」。退费申请登记按用户决定放宽为负责人可登记：移除动作级 `case.refund.application.record` 校验，保留负责人与部门校验；线上实测保存返回 201。回执见 [结算更新入口与退费登记权限修复](operations/uat-2026-11-12-eb95997b.md)。

# 2026-11-12 下午：逐案结案与提醒登记修复（已部署 8c268dd3）

「继续逐案结案／归档」在取消后仍停留并指向同一件：队列只在成功时出队，改为关闭未成功即清空整批，按钮随之消失，归档/结案同规则，重复 closed 去重。提醒里「登记已申请」保存失败：线上复现为 403 `CASE_ACTION_FORBIDDEN`，角色缺 `case.refund.application.record` 权限；错误已移到表单内并对 403 给出可执行提示，真正放行仍需管理员授权。诉讼退费行改为三列等宽、行高与下拉一致；行内改状态与详情页卡片内联编辑未在本次夹带。回执见 [逐案结案与提醒登记修复](operations/uat-2026-11-12-8c268dd3.md)。

# 2026-11-12 下午：排列对齐与面板布局收口（已部署 9e949610）

运营截图指出同一卡片里「标签+下拉」既有左右排列又有上下排列，框左边缘和宽度不一致。`是否涉及结算` 改为与退费操作一致的上下排列，两个下拉统一 320px 宽、同一左边缘（线上实测均为 x=740、w=320）。同时收口三处面板布局：判决抽屉文件区改 8px 固定节距并清零提示外边距；客户准入在抽屉内去掉 28px 内边距与粗顶边、分区改细线 12px 节距；两个费用弹窗宽度 1180→960、920→760，并接入统一卡片间距。只动样式类与容器，字段与校验未改。回执见 [布局对齐与面板收口](operations/uat-2026-11-12-9e949610.md)。

# 2026-11-12 下午：第三批文案收尾（已部署 43d401b2）

最后一批说明性文案 27 处（22 个文件），覆盖登录页、案件合并/提前结案/执行确认与补交/案件转入/承办变更/客户删除、新建客户、线索评估、公证处维护/退回归档/门户、报表金额、费用录入、退费导出。**只改 `<p>` 文本**：label、input、select、textarea、form、fieldset 零改动，接口字段、DTO、校验规则、数据库结构未触碰；5 条断言只同步文本，未放宽校验。回执见 [第三批文案收尾](operations/uat-2026-11-12-43d401b2.md)。

# 2026-11-12 下午：第二批文案收敛（已部署 fb084daa）

覆盖公证、线索、客户与案件外围面板 20 处说明性文案：立案、诉状提交、批量立案、二审受理、补充材料、案件费用、付款截图工作区、新建客户、客户准入、权利资产、线索预览、无线索证据批量、公证开箱/导入/退回/门户、代客取证。操作约束（格式、份数、列数、幂等与版本冲突）和状态提示保留。同步更新 7 条断言。回执见 [第二批文案收敛](operations/uat-2026-11-12-fb084daa.md)。

# 2026-11-12 下午：侧栏说明文案收敛（已部署 10681fae）

按「操作用系统、不要说明文字」的口径，把 17 个侧栏面板的解释性长句压成一句操作提示，覆盖开庭、判决、判决后续、批量指派、诉状导出、执行提交、诉讼退费、实际回款、付款截图后补、客户账号、合作协议、办理组、记录更正、付款更正等；状态、校验、版本冲突类提示原样保留。同步更新 7 条前端断言与 1 条 E2E 断言，未放宽任何业务校验。另把 `file` 选择器按钮收成 28px 发丝线控件。回执见 [文案收敛与控件收尾](operations/uat-2026-11-12-10681fae.md)。

# 2026-11-12 下午：侧栏卡片统一视觉层（已部署 2be02a62）

按运营要求把全部右侧抽屉拉到结算更新卡片的视觉语言：新增 `styles/drawer-card.css`，挂在 `ActionDrawer`、`ListWorkflowDrawer`、`OperationDrawer` 以及案件/客户页面内直接使用的 `ElDrawer` 上。统一 12px 标签、32px 控件、细线分区、表格式记录与右对齐操作；抽屉内的 `fieldset`、`.form-section`、`.demo-card` 不再套第二层卡片。结算卡片本身改用设计令牌，主按钮与全站同为靛蓝。

同步收敛说明性文案：结算抽屉顶部说明压成一句，移除合计免责与付款后补说明段落；删除文案后修正两条断言。四个代表性抽屉（结算、确认诉状、新建客户、线索审核）在测试环境逐一打开核对，期间修掉样式层覆盖主按钮、textarea 被压到 32px、客户表单分区仍为盒子三个问题。回执见 [侧栏卡片统一视觉层上线回执](operations/uat-2026-11-12-2be02a62.md)。

# 2026-11-12 中午：结算更新卡片按截图改版（已部署 235ae004）

运营提供目标排版后重做结算更新卡片，只动前端：付款记录由逐笔卡片改为表格，已保存付款作为只读行并入同表并以服务端条目数标示截图；主体两列栅格（结案日期｜结案金额、客户｜律师金额、付款类型｜结案文书），金额待确认收进标签，文书改瓦片上传，退费收为只读一行，合计行改为「已付款合计」主行 + 已保存／本次新增明细。历史付款类型确认后隐藏确认下拉，避免与表单内同名控件重复；面板内 `fieldset` 默认边框清零。

验证：前端全量 220 文件／4118 项、`vue-tsc`、`eslint`、`prettier` 通过；线上以待归档案件 00320261111001 打开卡片核对排版与数据。首次部署 `969ed340` 在安装阶段因 SSH 连接重置中断、未切 `current`，重跑后以 `235ae004` 完成切换，298 项迁移无待应用。回执见 [2026-11-12 测试环境更新](operations/uat-2026-11-12-235ae004.md)。

# 2026-11-11 下午：变更承办律师（已确认方案，待实现）

需求：一个律师可接多个案件；已匹配案件允许变更承办律师。允许阶段：待匹配、诉状待提交、诉状待确认（进入正式立案后锁定）。

已定位需同步修改的 6 处：

1. `lawyer-account.service.ts` `authorizeMatch()`：`stage !== 'PENDING_MATCH'` 改为阶段集合校验。
2. `case-lawyer-assignment.service.ts` `canAssign` 计算：`stage === 'PENDING_MATCH' && matchedAt === null` 放宽为阶段集合 + 允许已匹配。
3. 同文件事务内校验：同上；`current` 存在且目标不同 → 结束旧指派（endedAt）、新建 PRIMARY、outcome `REASSIGNED`、审计 `case.lawyer.reassign.succeeded`；不推进阶段。
4. 同文件 `readReceipt()`：receipt 快照里 `row.stage === 'PENDING_MATCH'` 硬校验需按阶段集合放宽，并识别 `REASSIGNED`。
5. `case-lawyer-assignment.dto.ts` outcome 枚举增加 `REASSIGNED`；前端对应解码放宽。
6. 列表投影 `row.stage === 'PENDING_MATCH'`（canMatch）改为阶段集合，使列表/抽屉出现「匹配律师」入口。

风险点：`caseLawyerAssignmentReceipt` 快照含 stage/outcome，历史 receipt 的兼容读取要一并回归；写入侧要禁止新旧律师相同（现为 NO_CHANGE）。

# 2026-11-11 下午：线索决定卡改为真正侧栏内容（未提交）

上一版只在外层套了侧栏，但 LeadDecisionPanel 内部是 ElDialog，实际仍以居中弹窗盖在空侧栏上。现改为内联 section + 自定义标题栏（关闭按钮），放进 ActionDrawer 后在右侧铺开；线索详情页的同一处也一并套上侧栏。ActionDrawer 的标题改为可选，避免与面板自带标题重复。

# 2026-11-11 下午：修复线索侧栏默认弹出（未提交）

极严重回归：线索列表一进页面就铺满一个空的「线索办理」侧栏，整页点不了。原因 decision 声明为 ref<{...}>()（初始 undefined），抽屉用 decision !== null 判断，undefined !== null 恒为 true。已改为 !!decision，并补用例断言进页面时没有 .action-drawer。

# 2026-11-11 下午：线索操作卡统一为侧栏（未提交）

新增 ActionDrawer 外壳（右侧滑出、宽 min(720px,100vw)，与案件抽屉同款视觉），把线索列表的「线索决定」「批量推送」「无证据批量」三块内联卡片改为侧栏弹出；快捷操作本来就是 ListWorkflowDrawer，未改动。外壳使用本地 DOM 而非 teleport，避免影响列表页既有交互与测试。

# 2026-11-11 中午：出证归档允许无证书文件（未提交）

上一版放开材料校验后，归档仍 500：证据初始化 initializeNotaryEvidence 对 facts.files 要求至少 1 份，空数组直接 invalidSource。现已允许 0 份，证据组与纸质证书记录照常建立，只是不写证书文件引用。

# 2026-11-11 上午：出证允许无证书文件（未提交）

「填写出证」提交后报「材料内容、格式或元数据无效」（MATERIAL_VERSION_INVALID）。两处后端硬校验未同步：assertAvailableVersions 的 NOTARY_CERTIFICATE 仍要求 minCount=1，且 freezeReferences 对空 facts 直接抛错。已改为 minCount=0、无冻结材料时跳过冻结引用。

# 2026-11-11 上午：修复出证提交被「无法保留原请求」拦截（未提交）

「填写出证」提交时报「无法保留原请求」。原因是面板写入前自检 validPending 仍要求公证书文件 ≥1、金额必须两位小数，与放宽后的卡片不符，自检失败后直接返回。已允许证书文件为空、金额 1～2 位小数，且 money() 统一补足两位（11 → 11.00）。

# 2026-11-11 上午：上传诉状去掉金额状态判断（未提交）

列表抽屉的「上传诉状」不再要求先选金额状态，也不再强制授权材料：进入卡片就是三个字段（上传诉状日期、授权委托书／起诉状、标的额），提交统一按已确认登记。此前抽屉的 complaint() 仍校验 authorizationFiles，导致只上传合并后的起诉状会被拦下并提示「请先上传授权材料」，这是上传后不流转的直接原因。确认诉状卡片同时移除只读的权利主体与被告两项。

# 2026-11-11 上午：待出证卡片按截图收口（未提交）

「填写出证」只保留截图中的 7 项：公证书编号、出证日期、公证费、样品费、是否需要披露、披露文件、披露信息。移除公证书文件上传、调查费、披露费三块；金额放宽为最多两位小数（此前强制两位，运营填 1111 直接卡住）。并修复「确认出证并归档」始终不可点的根因：前端接口校验同样要求至少一份证书文件且金额两位小数，导致请求根本发不出去。后端同步放宽证书文件数量（可为 0）与金额精度。

# 2026-11-11 凌晨：待正式立案发起缴费与起诉状卡片简化（未提交）

按运营确认：待正式立案卡片新增「发起缴费」（费用类型固定诉讼费、金额必填，确认后在费用中心生成状态为发起的支出记录，复用 POST /fees 与 fee.create 权限）；授权委托书与起诉状合并为一个上传控件，后端授权材料改为可选；上传诉状去掉金额状态与待补充原因，只留必填标的额；确认诉状默认选中最新版本。

# 2026-11-10 夜间：起诉状两步补齐截图字段（未提交）

按运营截图补齐起诉状两处：上传诉状新增「上传诉状日期」（业务日期，迁移 298 加 `cases.complaint_submitted_on`），确认诉状新增「在线预览并修改」正文快照（`case_complaint_confirmations.body_text`）。两字段为空时不影响既有请求，`submittedOn` 缺省取北京时间今天；列表抽屉的受理载荷 schema 已同步放行。

# 2026-11-10 夜间：待正式立案卡片补开庭与法院披露（未提交）

运营要求在「待正式立案」卡片上直接登记**开庭日期、开庭地点、法院披露数据、法院披露附件**。「承办人」经确认系统中无对应字段，本次不实现。

落库复用既有结构，未新增表：开庭沿用 `CaseHearingArrangement`（`hearingAt`／`hearingPlace`，`source=SCHEDULE`）并回写 `currentHearingArrangementId`；披露沿用 `COURT_DISCLOSURE` 补充材料（附件逐条成链、文本作链头，`reason` 固定为“正式立案登记时录入法院披露”）。受理事实、开庭安排、披露条目、审计与回执同一 Serializable 事务同成同败。规格原文「本动作不提前实现开庭安排」已收窄为“未填写开庭日期／地点时不提前实现”，记录见 [案件模块规格](spec/v0.1/modules/cases.md)。

两处必要的连带修正：① 请求指纹只在新字段非空时纳入，历史回执仍按原请求重放；② 详情页「披露数据附件」改为读该轮次该类别的整条链（去重），否则一次登记多份附件只会显示链头一份。

# 2026-11-10 夜间：待开庭阶段动作收口（已部署 87abb5f8）

运营口径要求「待开庭阶段不提供任何操作」。`90ed098c` 已收口详情页上传入口与 `CaseWorkspaceFiles` 开关，但列表页 `resolveCaseListActions` 仍把开庭日期补录／更正装配成快捷操作，`primaryCaseAction` 也仍把 `WAITING_HEARING` 映射到 `hearing`。本轮移除两处装配，并把两条旧语义断言改为「待开庭不产出列表动作」（`CasePages.spec.ts` 能力矩阵、`CaseListDisplay.spec.ts` 快捷操作用例）。

会话因沙箱故障中断，恢复记录见 [2026-11-10 夜间交接单](operations/handoff-20261110-night.md)。门禁分步执行而非单次 `pnpm verify`（整串会因工具 120 秒上限被中断）：上下文严格检查、Spec、架构、`prisma generate`、双端类型检查、Lint、Prettier 全部通过；后端 333 套件／4383 项、前端 219 文件／4112 项、工具链 23 文件／421 项全部通过；双端构建通过。后端两条迁移探针用例需要独立测试库，已用 `pnpm db:test:up` + `pnpm db:test:migrate:deploy` 恢复环境后转绿。

同日 22:53 部署 `87abb5f8`：迁移仍为 297 项（无待应用），服务 active，健康 200，`current → releases/87abb5f8`，线上产物 `index-BMXqdWXo.js`。

已知残留（待产品确认，未改）：详情页 `resolveCaseDetailActions` 在 `WAITING_HEARING` 且 `canScheduleHearing` 时仍产出 `hearing`，即「开庭日期在系统内没有入口」并不成立；若要求待开庭彻底无入口，需再收口该分支。

# 2026-11-09 第四轮：上线验收与缺陷收口

本轮以真实浏览器遍历内部端与三个外部端，覆盖案件主链路（诉状→立案→受理→开庭→判决→二审→执行→结算→归档）、结算中心、证物管理、客户/律师/公证三端及外部转入案件，并验证开庭次日自动推进。验收标准与上线放行条件见 [上线验收标准](operations/release-readiness.md)，逐项实测证据见 `.local/qa/FINDINGS.md`。

本轮修复 11 项：律师端案件列表因摘要校验漏列 `canConsolidate` 而整页不可用（P0）；合并主案匹配律师被合并快照拦截；有历史条款案件首次保存结算必 409；结算业务拒绝以 500 返回；二审无变更重复保存 500；诉状校验文案笼统；邮寄"核对"无内容；判决禁用无原因；生成账单缺二次确认；诉状金额状态控件重复；案件详情只读事务在并发下偶发超时。改动集中在案件、结算前端与 `case-match`、`case-second-instance`、`closure-settlement-terms-draft`、`settlement-assessment-draft` 四个后端文件，均未提交。

原本未覆盖的三项已同日补测通过：二审「发回重审」（→ 待正式立案）与「改判」（→ 准备执行文书）两条分支、执行立案后的法院反馈与补交材料、已归档案件的更正与两版本留史。代码已按后端修复、前端修复、外壳修复、文档四组提交（共 8 个提交）；`pnpm verify` 全量通过（后端 333 套件／4379 项、前端 219 文件／4108 项、双端构建、格式与 Lint）。已推送远端 main（`e61b2443`）并部署至测试环境（同日 23:53:48，回执见 [2026-11-09 测试环境更新：缺陷收口与上线验收](operations/uat-2026-11-09-release-e61b2443.md)）。

# 案件模块本批优化 · 集成候选

2026-11-09 在独立工作区 `codex/integrate-optimized-modules-20261109` 汇总案件主线已发布成果，以及线索、权利资产／证物／部门案件、客户／协议和公证候选。各原始工作区与成果均保留。该组合已于同日完成集成收口、完整门禁与合并，并部署至测试环境（程序 `ceb37e8a`，295 项迁移），实际回执见 [2026-11-09 测试环境更新](operations/uat-2026-11-09.md)。

案件本批在前序候选的列表、待匹配、诉状、立案、开庭、判决及退费流程验收已完成；最终组合状态以后续集成验收记录为准。

本次合入候选的原专项证据：线索独立验收与历史备份升级见 [验证记录](spec/v0.1/VALIDATION.md#2026-11-08-线索模块优化)；权利资产、证物及部门案件见同文对应章节；公证阶段及历史备份验收见同文对应章节；客户详情及协议浏览器定向测试见该任务工作区交付记录。

# 2026-11-09 集成批次：公证／客户／线索／权利资产（已合并并部署）

集成分支 `codex/integrate-optimized-modules-20261109`（提交 `2d7cd4e1`）基于 main `42d48b07`，含14个提交，合并11-08三条工作面：公证开卷审核／费用来源／归档草稿，客户详情与协议／权利资产登记状态，线索审核确认／复活／无证据批量归档；客户门户线索截图与公证详情页同步调整。

改动159个文件（后端`backend/src`68、前端`frontend/src`62、E2E11、`backend/prisma`8、`docs/spec`6、测试支持2、脚本1及本文件），新增7项前向迁移，迁移层级288→295：`20261108010000_lead_archive_date_and_revival`、`20261108011000_lead_no_evidence_batch_archive_fields`、`20261108020000_nullable_notary_handoff_details`、`20261108030000_notary_opening_review_flow`、`20261108031000_notary_fee_sources`、`20261108032000_notary_archive_and_drafts`、`20261108090000_right_asset_registration_status`。依赖与锁文件未变。

集成收口时补入 `case-workflow-20261109` 工作树遗留的 12 个未提交文件（客户线索截图白名单含产品级版本及相关夹具），并修正 4 处因界面改版而过期的断言：公证门户样件费改为输入框取值、披露开关由复选框改为下拉、来源披露文案、费用中心接口字段改为 `matchingSources`。完整 `pnpm verify` 退出 0：后端 333 套件／4379 项、前端 219 文件／4103 项，类型、Lint、格式与双端构建通过。最终提交 `ceb37e8a`，[PR #4](https://github.com/glunek123/ip-bp/pull/4) 已由 main 快进包含并标记合并。

测试环境已于 2026-11-09 15:04:50—15:04:55（北京时间）切换至 `ceb37e8a`，正式库由 288 项迁移至 295 项，原 288 项校验和逐项一致，业务表行数迁移前后相同。备份位于 `/var/backups/ip-bp-uat/case-20261109-ceb37e8a`。本地 `dev_cor` 已同步至 295，`ceb37e8a` 与云端 main 相同。回执见 [2026-11-09 测试环境更新](operations/uat-2026-11-09.md)。

## 环境位置更正（2026-11-09核实）

测试环境`current`软链已于2026-11-09 11:34切换至`1b066c6f9dada6cd81b0904af2cd54d7a8c5faf9`，其tree`900c20cd…`与云端main`42d48b07`完全相同，线上库288项迁移、末项`20261109123000_case_list_mine_preferences`。下文旧条目所述`5e3343b8`／281为2026-11-06历史状态，保留原证据不覆盖。

# 测试环境已更新：5e3343b8／281迁移，可运营人工试测

2026-11-06已按用户授权更新原 `111.231.164.248` 测试环境，程序候选 `5e3343b8f5eed006ed33cde1cdf1199ad7d01764` 已同步main。前端、API进程目录、正式281项迁移与交付包一致，健康200，配置不变。独立源码、部署控制及实际回执三阶段审查均ACCEPTED，最终C0/I0/M0。225张旧表的数据在迁移时完整保留；精确授权后仅3张IAM表预期变化，其他222张摘要一致。原96项角色保留，独立试测角色原4项加3项SELF，未授予新版代办标记。生产环境未操作。

北京时间12:09:01停写、12:09:18切换核验完成；新配套备份、私有材料恢复比对、克隆库271→281及授权演练、正式迁移与授权均有实际回执。zhichan真实浏览器登录／原合成线索备注保存刷新通过：仅1次PATCH200、版本4→5、审计4→5、线索总36不增、发现时间及商品摘要不变。原合成案件16类文件页与费用／双栏结算页加载后只读核验通过；空费用及待定／未记录保持实际语义，未登记财务事实。全部验收会话通过正式logout退出。初次脚本选择器、提醒遮挡与隐藏草稿校验误判均留档，没有业务重试写入。执行后观察未见5xx。

完整回执见 [2026-11-06测试环境更新](operations/uat-2026-11-06.md)，本地证据 `.local/uat-explicit-proxy-20261106/`。以下修复准备记录保留历史时点；旧标准补录E2E在完整终态数据下的清理限制仍BLOCKED，完整数据库E2E未跑，不称完整Release通过。后续只追加部署记录与快照，不改变5e程序／迁移候选或重复已通过的业务检查。

# 显式部门代办授权修复：准备记录

用户已授权更新原测试环境，并为 zhichan 的独立试测角色追加律师分配、普通资料编辑、案件内结算更新三项 SELF，原96+4项权限保留，不自动开放新版代办能力。部署前只读检查发现：原96项已有结案与归档的 DEPARTMENT，新版会使其自动启用新增的非负责人归属豁免，与授权边界冲突。用户于2026-11-06明确选择先修复为“部门代办须显式开通”，验证后继续更新。普通正式结案／归档在旧271版本已经支持部门范围，保留该既有能力，不把新增标记追溯为旧权限撤销。

修复从 main `4eabca5e` 在 `codex/fix-explicit-department-proxy-20261106` 继续。采用独立代办许可与具体动作部门授权同时成立的条件，不自动给现有角色回填，不修改已执行迁移，新增前向迁移。只补受影响权限、迁移与页面验证，复用仍有效的既有业务证据。原待部署包、审查失败及现场证据保留在 `.local/uat-update-20261106/`，新尝试在 `.local/uat-explicit-proxy-20261106/`。截至开工，目标仍为 `78d522ba`／271迁移、服务在线；尚未停写、正式迁移、追加权限或切换版本。生产环境不在本次范围。

本地必要定向验证已通过：原空标准测试库执行279项正式链，再执行两项增量至281，原279校验和不变、无代办Grant回填；9项代理PG专项首轮8通过，遗留权限前置修正后原失败1项通过，随后追加本人附记断言的该项与律师分配纵向共2项通过。类型、局部Lint／格式、架构／Spec与双端构建通过。旧标准补录用例在本次完整终态链下因清理依赖受阻，未到业务、不标通过；本人补录新增附记路径改用真实API创建／同键重放／刷新唯一记录验证，原未变轮次／材料断言保留前次输入证据。完整数据库E2E未运行；不重跑无关8000余项。下一步固定候选、复审、核包及目标克隆迁移／权限演练，全部通过后按已授权范围更新原测试环境，执行结果另存本地部署回执。

# 定向补录 E2E 准备修复：已通过并合入 main，未部署

用户要求先修复并跑通受阻的定向E2E，仅运行修改影响的范围。本轮基线main `4a29d24e`，修复候选 `86c8ee06`／分支 `codex/fix-case-supplement-e2e-20261105`；沿用用户对本批推送、合并的授权，经 [PR #2](https://github.com/glunek123/ip-bp/pull/2) 合入main，合并提交 `b91223b87936e48e13e4e13d3d4aa55893d51faa` 的tree与候选完全一致。其后只补记集成状态，不重跑已通过且输入未变的两项E2E。未修改生产代码、正式迁移或原手测库，未部署。此前全部优化和验收证据保留，见下文。

根因是旧CORE测试夹具清理清单落后于真实来源链：遗漏自动费用、受理回执／版本、证物依赖、受保护审计和客户每日编号。现仅对原固定两部门按依赖顺序清理；费用及证物等触发器沿用原事务内关闭／恢复，审计只处理两枚明确命名的删除guard，不改触发器定义，不重置全局客户业务编号。新增回归在真实API来源链产生费用后再次reset，断言原费用清零及旧案404；原补录业务断言保留。

实际通过：`case-supplement-workspace.spec.ts` 1项（18.2s，含重复准备回归），共享helper的立案来源链1项（13.9s）；定向Lint、根测试类型、格式及独立静态审查Spec／Quality ACCEPTED、C0/I0/M0。只读后核67个相关触发器均启用、279迁移checksum未变，原194份验收文件哈希未变，原手测容器保持退出。证据 `.local/case-supplement-e2e-fix-20261105/verified.log`、`filing-verified.log`、`postflight.json`；旧失败和本轮中间失败保留。编号基础设施仅在重启后确认空的标准tmpfs测试库初始化；没有重建原合成手测资料。此次执行的补录和立案链未发现新的业务缺陷。该定向缺口已关闭，不表示整套数据库E2E已运行或通过；3份不完整合成PDF仍保留原失败记录。

# 案件详情、文件与费用优化：已合入 main，未部署

当前任务为 **CORE-OPS-004**，开发分支 `codex/ui-toolbar-batch1-20261104`，开工HEAD `dda1527a`／业务基线 `abf651b4`。用户已确认本批结果，并明确授权推送及合入main，暂不部署。[PR #1](https://github.com/glunek123/ip-bp/pull/1) 已于2026-11-05合并，提交 `ef90a308c05f5e5be0485b443469dd6faba7d2a9`；当前开发工作区已安全同步main，未使用D盘旧工作树代码。原 CORE-OPS-003、工具栏三批和此前全部优化与验收证据保留，不修改真实账号或目标环境。

集成核验：远端原main `08139d22` 是候选 `845b6955` 的祖先，完整保留11项提交；合并tree `835951b680b7e4048f9d450ec9788defb385ba33` 与候选完全相同，累计没有跟踪文件删除。基础门禁、前端恢复键及ZIP补丁的分层证据继续按实际输入复用，不冒称合并HEAD重跑完整检查；本次只补记非执行性结果并检查文档／Spec／严格上下文。GitHub CodeRabbit为SKIPPED，不算新增独立审查或CI通过。194份本机验收文件的合并前哈希保存在 `.local/case-detail-implementation-20261105/merge-evidence-preservation.json`；原始截图、失败日志、私有备份及凭据不整体上传公开仓库。本轮未部署或执行目标库迁移。

范围：八区主摘要与补充历史入口、16类五列文件和逐版本选择／ZIP、费用明细在上及双栏结算；新增法院资料、执行正式受理、退费来源关联和内部附记的最小补录。用户已允许归档后追加资料／附记，必须保存真实人、时间和原因，不改阶段、归档日期或原财务事实；优先复用原普通资料维护及已批准部门代办范围。客户开票、律师实际打款等新财务登记不纳入，缺可靠来源保持未记录。结案／归档和实际收付款计算规则不变。

并行写集：`detail_supplements`独占schema、正式增量迁移、新补录API／面板及必要材料白名单；`detail_files`负责新文件目录／ZIP和文件页；`detail_ui_finance`负责费用布局与已有事实接线。根负责接口协调、全案原始费用统计、主详情集成、权威文档及统一环境／验收。共享迁移、Prisma生成、构建和实际库写入由根串行组织；普通定向组件测试可以独立运行。详情字段业务读投影另协调所有权，不允许多个写入者覆盖。

开工隔离副本 `closure_case_stage_20261104`／OID242321由277正式增量升级至279；升级时225张旧业务表的原列摘要不变，之后验收新增资料另计。227表3159行开工摘要及约3MB dump保存在本机 `.local/case-detail-implementation-20261105/`，备份SHA256 `557cdef1cd0329ffd0238c595600b05103bc552cca79ee7ab1f8f856c3eb8a96`。六项IAM表及118份旧材料最终只读对照不变；原库OID185042和真实测试服务器未操作。该目录含私有备份，不可整体公开。

七类补录均已有当前后端 `b1ce36d4…` 输入指纹的真实HTTP、只读SQL及原请求／来源／并发证据。真实DTO拒绝缺省字段及Serializable冲突500已修，后者原key回查后复验409；并发仅一份事实及审计。两入口、备注保存刷新、归档附记响应500恢复且仅一次POST、归档文书上传／刷新／精确下载、十四类费用新增与凭证上传下载／移除／仅新费用软删、费用筛选及全案计数、760×900三个页签均已实际操作。当前无真实账号增权。

工程验证已通过：基础组合tree `1b86e8afb7d05de6ed849c0f2434d29cecba9328` 完整 `pnpm verify` 退出0，工具421、前端4058、后端4328，共8807项及双构建。随后仅对补录恢复键做前端最小修复，避免授权版本变化后丢失原body/key；受影响前端整套215文件4060项、前端类型、局部Lint、架构／Spec／严格上下文及前端构建通过。后端源码与1208个构建文件仍与运行API的 `b1ce36d4…` 指纹完全一致，后端4328及未变工具421复用，不把最终源码说成实跑过前一tree的完整命令。

授权回读race及恢复键跨revision重挂反例均通过，独立终审规格／质量ACCEPTED，C0/I0/M0。旧15项失败、审查发现及修复日志保留；旧8774没有被冒充为本组合结果。标准数据库E2E仍被旧费用外键清理链阻断，本轮以原合成副本真实API／SQL纵向证据区分记录，不宣称该E2E命令成功。

已从原账号交付记录找回本机 `ops.full` 凭据并通过真实页面登录，未重置密码或修改权限。补验发现中文文件元数据写入HTTP响应头导致ZIP500，补丁 `6feaa17b` 仅保留响应头中的ID、状态及原因，完整名称仍在ZIP清单。原失败证据保留，直接控制器／服务5项、后端类型／局部Lint／架构／构建通过，独立审查C0/I0/M0。当前API生产输入指纹 `43c6a339…`，279项迁移未变；与上一运行输入相比仅该控制器及两个对应构建文件变化，其他输入和此前可信验证按影响范围复用。

获权页面选定10个文件版本，ZIP实际下载200，逐文件字节数及SHA一致；部分失败仍导出可用文件，跨案版本被排除。同部门非本人案件附记保存刷新通过；补丁后先回查原回执，再重放原body/key，返回同记录且零新增写入，阶段／归档／财务及6项IAM表不变。当前API还回读核对11份事实、7类补录，未重建正向数据。证据为 `authorized-ops-results.json`、`authorized-zip-results.json`、`zip-patch-impact.json`。普通账号ZIP403、只读写403、跨部门404已验证。

后续获权补验仅查看文件，程序输入未变：内置浏览器不能读取blob预览，改用本机Edge独立会话。有效诉状PDF实际显示1/1页及正文，609字节、SHA与先前明选ZIP版本一致；12项业务／IAM表前后摘要相同，用户原登录会话保留。`pdf-render-results.json`及 `ops-pdf-native-viewer-1280x720.png` 记录实际结果。早前保全／披露／调档的合成样本各仅51字节，缺少PDF页结构；保全样本实际显示无法打开，原文件及失败截图保留，不冒称可预览，也不重写附件造成功。有效PDF代表场景通过不等于所有格式和所有旧材料已逐份验证。223条清单、20组1280×720前后图、额外结算与窄窗图及证据入口见 `.local/case-detail-implementation-20261105/report.html`。本轮仅按最新授权推送和合并，不部署。

# 案件阶段与批量办理：开发验收完成，等待人工检查（上一任务）

当前任务为 **CORE-OPS-003**，保留独立分支 `codex/ui-toolbar-batch1-20261104`。业务候选 `abf651b4b8eb5839673bfd3d5544e16a84ef2fc1`，tree `019ac8d7339fc20d4f55df2fc5818c621bcc6cdf`；后续收口仅文档与上下文记录。`main`／本地`origin/main`仍`08139d22`，本轮没有推送、合并、连接测试服务器或部署。`78d522ba`与此前工具栏三批基线`7e6710dc`均为祖先；本轮没有跟踪文件删除，此前线索、公证和五个工具页优化未被回退。

操作栏、待归档补资料及显式继续、逐案批量立案、现有诉状版本ZIP、律师分配与部门代办均已实现。开发入口仍为 `http://localhost:5176`，同一工作区API构建连接原隔离容器内合成副本`closure_case_stage_20261104`／OID242321／277正式迁移。原合成库OID185042仍271；案件、开庭、协议、日历及权限只读摘要与开工一致。副本271→277升级时225张旧业务表2729行及旧列摘要一致；之后实际验收产生的合成数据另计。仅在该副本追加独立试测角色3项DEPARTMENT的5条IAM夹具及合成账号授权版本，原角色不改，真实账号不动。

最终源码独立审查Spec／Quality ACCEPTED，C0/I0/M0；最终完整`pnpm verify`退出0：工具421、前端4036、后端4317，共8774项，静态、格式和构建通过。早期失败的旧详情选择器／权限预期已修正，只修测试；最后页面发现的成功队列跨无关阶段占空白已最小修复及补审，未删除恢复记录。每次失败和候选分开留存，不冒称旧8598适用于新组合。

当前候选实际页面已通过：两案各自法院／日期／材料立案及清勾恢复；律师分配后不推进阶段；两案诉状上传／确认／邮寄；三案四PDF的ZIP（明确选版本、同名不覆盖、缺材料不造空文件）；选中两案／筛选六案CSV、清勾保留搜索、清筛后42案及第二页；详情备注保存刷新；缺结案资料引导、实际提前结案及正式归档分别单条回执。13组桌面前后图逐对同尺寸，五类760×900现版本检查无整页水平溢出。原窄屏前图尺寸不同，不算同尺寸前后证据。

真实数据库专项：代理7项、1630直接SQL负向1项、分配／ZIP纵向1项，以及立案现成6项分别通过。立案连续运行先被旧执行夹具清理依赖、再被费用清理依赖阻断，保留失败及原库／dump后，按干净277基线逐项运行原用例；没有改业务代码或放宽断言。立案通过范围含精确材料、权限、重复请求、移交与撤权／停用后的重放、4处真实500完整回滚、并发仅一条事实。该套旧清理脚本连续运行兼容性仍登记后续修复，不称整套命令成功。

未验证：无合成样本阶段的完整后续办理、真实浏览器断网／超时注入、真实主管／运营账号授权、所有大批量阈值和设备组合。相关恢复／权限／并发由聚焦组件、服务与真实API专项覆盖；本轮不据此称全系统所有业务已验。旧资源包体积提示后移。截图与去秘密业务核对在`.local/case-stage-bulk-20261104/comparison.html`；详细范围见[验证记录](spec/v0.1/VALIDATION.md)。该目录另有私有会话及数据库dump，不应整目录公开打包。下一步由用户在开发环境人工检查，再明确决定是否推送／合并／部署。

# 案件阶段与批量办理：已集成，冻结候选进行最终验收（历史）

当前任务为 **CORE-OPS-003**。主树已按权威文件所有者集成后台、三项批量前端、部门代办和277项迁移，保留此前A/B/C及工具栏三批优化；无已跟踪文件删除。两个高风险子片及最终组合源码独立审查均为Spec／Quality ACCEPTED、未闭C0/I0/M0，实际页面发现的空选择立案恢复明细问题也已修复并补审。共享权限目录、材料办理和错误详情处理有变化，原旧候选全套结果不能代表本组合；接下来只在固定候选集中执行一次项目Level 3完整门禁，不逐步重复全套。

本机开发入口 `http://localhost:5176` 已启动，API为当前主树构建，连接同一原隔离容器内新合成副本 `closure_case_stage_20261104`／OID242321／277正式迁移。原库OID185042仍271、未修改。副本实际271→277升级成功，225张旧业务表的2729行及旧列摘要逐项一致；新增律师分配回执表初始为空。1605在原271定义上通过前置，事务内故意漂移一函数后23514拒绝，回滚后8定义与账本原样。页面验收随后仅为合成试测号追加独立3项DEPARTMENT角色夹具（5新行及本人授权版本），旧账号／角色／Grant逐项保留，不动真实权限。

真实数据库专项：代理7项API通过，另1630直接SQL负向1项通过；新分配与ZIP纵向API1项通过，包括正常分配后完整匹配、提前结案、律师访问及拒绝、原键重放与ZIP逐文件失败。前期静态“分配后必阻断提前结案”判断被实际PG纠正，不新增不必要迁移。页面已实际登录，律师分配后仍待匹配，刷新后关系／回执／审计各1、无匹配日期或匹配回执；两案不同法院／日期／材料准备、清勾恢复后统一立案及刷新，各1事实／回执／审计且字段精确对应。诉状队列、ZIP、各阶段截图及最终门禁仍在收尾，未把未测项目写为通过。详细本机证据在 `.local/case-stage-bulk-20261104/`，代码候选与最终门禁结果以[验证记录](spec/v0.1/VALIDATION.md)为准。仍不推送、合并、部署，不操作测试服务器或真实业务数据。

# 案件阶段与批量办理已恢复，尚未集成验收（历史）

当前任务为 **CORE-OPS-003**。用户已说“继续”。已核主树及两个独立树的HEAD／未提交现场与暂停记录一致，主树仍为 `codex/ui-toolbar-batch1-20261104`／`7e6710dc`。三个恢复任务分别处理批量恢复审查问题、诉状逐案队列接线，以及部门代办／提前结案超时；文件写集按原独立目录隔离。原持久合成库OID185042及新副本OID242321均271迁移、37案件／27线索，副本25会话与原复制回执一致。自动测试库使用tmpfs，关机后确认为空库，已按正式入口重建274迁移；不得假称关机前账本／业务回执仍在。普通上下文检查已通过，列出的主树漂移均属本任务；不刷新快照掩盖在途修改。继续不推送、合并、部署或更改真实账号权限。

# 2026-11-04 用户关机暂停：案件阶段与批量办理断点（历史）

用户明确要求暂停，等其说“继续”后恢复。当前分支 `codex/ui-toolbar-batch1-20261104`、HEAD `7e6710dc6b893cef6a5a8dea8f2dc630ad050de7`，本任务全部新增内容尚未提交、推送、合并或部署。此前工具栏三批与历史证据保留；三个工作区已停止实现和新验收。根通过既有stop入口停止开发服务，关机后不能盲目执行旧版本锁定的启动器。

主工作区保留第一批操作栏／筛选、详情原功能承接及待归档补资料引导。134项首轮、152项第二轮以及受改动影响的69项定向组件检查为重叠范围，不能相加。根静态检查曾发现测试类型问题并已作修正，尚未复验。暂停前又加入诉状逐案队列脚本，**尚无模板接线和测试，当前不是可交付候选**。真实页面仅核筛选空态／条件回显／清除，以及打开待归档结案资料表单；未提交业务写入。截图与日志在 `.local/case-stage-bulk-20261104/`。

独立 `case-lawyer-assign-20261104/dev_cor` 树保留分配命令、schema／160000迁移、单案匹配复用、批量分配／立案前端及诉状ZIP。最近聚焦后端43项、前端70项和双端类型检查通过，真实PG尚待。独立审查因暂停未完成，已确认 C0／I4／M1：锁获取迟到回调可能丢失释放器；无原勾选案件时立案准备／失败批次不可编辑；同名诉状版本不可区分；损坏成功回执校验不足；诉状可导出／缺材料未分两栏。必须修复并补审，不能将这些面板直接集成视为通过。

独立 `case-proxy-20261104/dev_cor` 树保留部门代办服务与161000／162000迁移、专用真实API测试。普通编辑、案内复合结算、付款补录／凭证、SELF拒绝／撤权／跨部门拒绝，以及提前结案文书预上传已有真实通过证据。提前结案正向与owner对照均遇PG57014：`normal_pending_early_terminal`在约束检查时超时；原失败事务已核零业务／回执／审计写入。162000等价helper边界未解决超时，保留其正式应用记录与失败trace，恢复后先定位，不放宽校验、不盲重试、不删除已应用迁移。测试库当前274项成功迁移，162000另有首次失败后rolled-back记录。标准测试库15433／3101／5174验收租约逻辑归代理任务，任务已停止且无运行E2E；恢复先核进程与账本再移交。

原手测库 `closure_ops_bc_20261103`／OID185042仍271迁移，备份已保存。新合成副本 `closure_case_stage_20261104`／OID242321恢复271基线，108份私有合成材料独立复制并核摘要；尚未迁移或接入服务。不得把新后端直接连接原271库。更详细任务、文件所有权、迁移与证据见[实施记录](superpowers/plans/2026-11-04-case-stage-bulk.md)及本机 `PAUSE.md`。恢复先核三个工作树差异和运行环境，再修已知审查问题／超时，随后串行集成、真实API／页面、最终Review及正式门禁。不修改真实账号，不推送／合并／部署。

# 案件阶段操作栏与批量办理已获准实施（暂停前记录）

用户已确认案件阶段toolbar、逐案批量立案、已有诉状预览／ZIP导出、仅分配律师不推进阶段、待归档缺资料引导，以及复用现有角色授权的本部门代办范围。当前基线 `7e6710dc`，沿用 `codex/ui-toolbar-batch1-20261104`，前述工具栏 UI 三批保留。当前第一批已实现入口迁移与补资料引导，诉状逐案队列在接线；新分配／立案／ZIP在独立树实现及审查，代理在另一独立树执行真实API检查。代理普通编辑及案内复合结算已有真实通过证据；提前结案遇到数据库校验超时，owner对照亦失败且已核零写，尚未通过。原手测库271迁移不变，已备份并复制独立合成副本供后续集成。具体顺序、未决边界和写入者登记见[实施记录](superpowers/plans/2026-11-04-case-stage-bulk.md)。不改真实账号权限，不推送、合并或部署；未将新增批量能力整体标为验收通过。

# 工具栏 UI 第三批日历与数据报表已完成（历史记录）

用户已确认第二批并要求继续第三批，沿用独立分支 `codex/ui-toolbar-batch1-20261104`，本批基线 `b1349c7a`。本批只修改日历三个组件、报表四个组件的局部样式，统一标题、卡片、间距、工具区和字号。日历保留七列月视图、事件提示、月份导航和个人事项表单；报表保留四项指标、两列分布图、本人／部门范围、统计口径和导出。七个组件的脚本和模板逐字保持，未改接口、权限、金额计算、业务流程、共享样式或数据库迁移。前两批源码及证据均保留。

七个相关组件测试文件共 160 项通过，静态检查（复用未变的 Prisma 生成输入）、前端构建、相关格式检查通过。累计工具栏 UI 组合经独立源码审查 ACCEPTED、无未关闭问题。真实页面通过日历切月／今天／返回本月／刷新、统计范围展开、事件键盘提示及 Enter 跳转关联案件、个人事项输入与关闭；报表通过本人空态／部门数据切换、统计口径展开／收起、刷新和真实 CSV 导出。部门原显示 37 件／累计 900.00 元／平均 100.00 元，修改后页面三项一致；CSV 的案件数 37 件和累计标的额 900.00 元与页面一致。未知金额说明保留。案件、开庭安排、协议、个人事项与权限只读摘要前后一致。检查期间后端监听重启曾使一次报表刷新显示失败，服务恢复后只读刷新／导出通过，原失败未作为通过证据。

桌面 1280×720、窄窗口 760×900 前后截图和验收记录在 `.local/ui-toolbar-batch3-20261104/`，对照册 `comparison.html`。两页窄窗口无整页横向溢出，日历七列和工具区保留，个人事项动作可见。个人事项实际保存／编辑既有事项、真实低权限账号组合及协议到期事件实物样本未在本轮页面执行；对应未变行为由现有组件检查覆盖，不能据此称全部业务已实测。前端既有资源体积提示仍后移处理。

当前三批 UI 均仅在本地独立分支交付，开发入口继续为 `http://localhost:5176`，原隔离合成库 OID185042／271迁移不变。`main`／`origin/main` 仍为 `08139d22`。本轮未连接测试服务器，未推送、合并或部署；下一步等待用户检查第三批页面，后续集成按新的明确授权执行。

# 工具栏 UI 第二批结算中心在开发分支完成（历史记录）

用户已要求继续第二批，沿用独立分支 `codex/ui-toolbar-batch1-20261104`，本批基线 `7e5aa146`。本批程序只修改 `frontend/src/modules/settlements/SettlementCenterPage.vue` 的局部样式，紧凑客户结算、律师结算和费用中心的指标、筛选、表格、工具条、分页及费用弹窗间距。脚本和模板逐字保留；账单日期、备注、编号预览、两套独立查询和原生表单关联保留。共用费用面板源码、全局样式、接口、金额规则、权限和数据库迁移不变；费用局部穿透样式以结算中心宿主限定。

结算组件 34 项、静态检查、前端构建及相关格式检查通过，独立源码审查 ACCEPTED、无未关闭问题。本轮真实页面通过客户明细空查询／清除／勾选保留及取消、生成按钮启用但未提交、账单独立查询与 Enter 打开既有撤销账单、律师空态、费用方向筛选／清除／勾选／展示列、新增费用弹窗打开关闭和取消记录入口。桌面 1280×720、窄窗口 760×900 前后截图在 `.local/ui-toolbar-batch2-20261104/`；窄窗口表格仅容器横滚、弹窗动作未遮挡。案件详情中同一费用组件的字号、间距和行高前后完全一致。结算／费用／权限只读摘要前后一致；原合成库 OID185042／271迁移保持。开发服务恢复至 `http://localhost:5176`，继续使用原隔离合成环境。

实际创建／撤销账单、费用发起／删除／支付／凭证上传、真实低权限账号组合未在本轮页面执行；现有样本仅单页，跨页由组件测试覆盖。前端构建的既有大资源包提示后移处理。证据、检查限制和对照册见本机 `browser-checks.json`、`comparison.html`。第一批源码与证据保留；不重跑原第一批已适用的 44 项组件检查，也不重跑全套工程检查。

当前仅本地分支交付，`main`／`origin/main` 仍为 `08139d22`，本轮未连接测试服务器、未推送、合并或部署。第三批日历和数据报表尚未开始，等待用户确认第二批后再推进。

# 工具栏 UI 第一批在开发分支完成（历史记录）

当前开发分支 `codex/ui-toolbar-batch1-20261104`，基线 `08139d22`。用户已确认仅实施客户管理和证物管理的视觉与布局调整，先验收本批，再决定第二批。本批只改两页及对应测试，客户关键词复用顶栏搜索，合作筛选与右侧操作同行；证物筛选重排、表格和原生弹层局部样式统一。共享 CSS、接口、权限、业务脚本和第二批页面未修改。现有开发工作区与 `http://localhost:5176` 继续使用原本机隔离合成库。

客户组件 15 项、证物组件 29 项通过，静态检查和最终前端构建通过，独立审查 ACCEPTED。真实页面通过查询、筛选、清空、详情、勾选、Enter、抽屉／弹层打开和取消；760×900 下检查三类证物弹层底部动作与表格横滚。客户、证物、公证书、版本和权限记录只读摘要前后一致。实际保存、批量状态提交及导出下载未在本轮页面执行；分页超过单页及权限分支由组件测试覆盖。桌面 1280×720 与窄窗口 760×900 前后截图、检查记录在 `.local/ui-toolbar-batch1-20261104/`，对照册 `comparison.html`。

本批仅本地分支交付。`main`／`origin/main` 仍为 `08139d22`，测试环境仍为已发布程序 `78d522ba`。下一步等待用户确认本批页面效果；推送、合并、部署和第二批需按用户后续指令执行。

# 线索发现时间精度补丁已发布到测试环境（历史记录）

经用户确认，同一测试环境于 2026-11-04 10:19:51（北京时间）从 `892bf029` 切换至 `78d522ba`。线上前端三个文件与隔离验收构建逐字节一致，健康检查返回 200。`zhichan` 登录并打开原合成线索 `00120261104001` 的编辑页，页面加载了新构建。原线索仍为版本 2，编辑审计仍为一条。后端构建、配置、271 项迁移和 `zhichan` 的 96＋4 项权限均经比对保持一致。原本机隔离合成场景已完成两次页面保存及刷新，各新增一条审计，32 项定向测试、静态检查和前端构建通过。详细证据见 `.local/ops-abc-release/lead-time-78d522ba-result.md` 和 `.local/ops-abc-release/uat-lead-time-78d522ba-result.md`。

用户已确认将测试环境、本机开发代码与远端 Git 统一。业务程序以已发布的 `78d522ba` 为共同基线，包含 A/B/C 和后续两项线索编辑补丁。远端 `main` 在本轮开始核对为 `57928d8a`，其后仅两项已验补丁，无其他新增组合。现有 106 项服务测试、32 项前端测试、静态检查、构建、隔离数据库和页面证据按相同程序输入复用，当前收口仅补发布记录和上下文快照。后续开发使用当前 C 盘工作区 `C:/Users/97830/.codex/worktrees/ops-batch-a-20261103/dev_cor`，原本机隔离合成库 `closure_ops_bc_20261103`。本机开发入口为 `http://localhost:5176`，前后端采用开发监听模式，开箱识别继续使用 mock。目标测试环境账号与业务数据分别保留。

# 测试环境已切换 A/B/C，线索编辑补丁单独验证（历史记录）

用户已批准目标测试环境部署及 zhichan 四项本人权限。北京时间 2026-11-04 09:31:56 停写，09:37:53 切换至 `57928d8ac9b9230d9bda97b8abbd92b6522dadc9`，进程目录与版本一致。Linux 重建后端 1182 个文件及前端 3 个文件与包内逐项一致，公网 HTTPS 健康 200、前端资源字节一致。

同窗备份 `/var/backups/ip-bp-uat/abc-57928d8a-20261104` 含库、私有文件、配置及角色核对，SHA256SUMS 摘要 `d60dcefcfc995cfe7ffa01ef607c19bcee135b0897c1d6397d4b44ad35d6bb41`。隔离恢复副本及正式库均通过 191→271 迁移、194 张旧表旧列摘要核对。因新增权限没有可转授的应用账号，通过已在副本核验的维护事务仅为 zhichan 加独立四项 SELF，旧 96 项及既有角色逐行保留，授权版本更新。审计留在服务器受限的 `live-role-receipt.txt`，不冒用应用内人员审计。

本轮合成冒烟通过登录、导入 API、线索搜索及清勾、客户审核／取证确认／撤回代办 API、两案合并 API 与回读，以及开箱真实页面上传／预览／确认／刷新、第二窗口只读及一份开箱材料回读。标准线索编辑页失败：编辑上下文缺 `operators`，编辑保存另因暂存负排序违反 `lead_products_identity_check` 返回 500，回读合成线索 `00120261104001` 仍版本 1、备注未改变，原请求保留。已在独立分支修复上下文和正数临时排序，两项失败有回归断言，线索服务 106 项通过，Lint／后端构建通过。修复程序尚未部署至 UAT，隔离库真实复验另记本机回执。当前仅报告已通过的试测范围，编辑项待修复候选交付及确认。

本机部署和冒烟证据位于 `.local/ops-abc-release/`。发布记录与后续修复分开保留，真实模型和真实面单不进入本轮验收。

# A/B/C 已合入 main（部署前准备记录）

用户2026-11-04已明确批准：zhichan独立试测角色增加第4项 lead.evidence.confirm.proxy 的SELF权限，原96项不变，可单独撤销；仅记录方案，实际授权仍等待部署确认。此前只读报告保留其观察时点，不改写旧证据。

用户已明确批准推送及合并。远端main、独立分支及本地main已核为合并提交 `5d369088144f7a7dd6c13eafe326a7bd5e17d7ec`；合并只补远端5份历史部署文档，冲突仅为自动生成快照，保留双方历史后重新记录并严格核验。相对已验程序 `023f1253` 仅7个非执行docs文件，优化、程序、271项迁移及后端／前端构建输入保持不变；不重跑原全套。当前工作区已切main，无D盘旧源码取用；原de4工作树／旧包及全部验收证据继续保留。

本轮只读UAT观察为北京时间2026-11-03 23:52–23:54：current与PID均fc2a888d、服务active、工具版本匹配、UTC／OID16385／191项前缀对271逐项匹配，待80项；HTTPS健康200、证书至11月9日11:56:48有效。配置及私有目录核对通过，旧10月28日备份六项hash通过且可读，但本次一致备份／271项隔离恢复演练仍未执行。zhichan原96项保持，原批准独立三SELF尚未追加；B取证代理是否作为第四SELF另待用户决定。去秘密观察报告 `.local/ops-abc-release/uat-readiness.json`，不打包私有逐项输出。

部署及保留优化的回退方案见 [A/B/C部署计划](operations/uat-abc-2026-11-03.md)。新版包从最终干净main及已验构建生成，准确源码／构建／271项清单、文件哈希、导出例外和产物路径以包内VERSION及本机交付回执为准，不将含密码的历史手测交接、env、凭据、数据库／材料和验收私有现场带入包。包完整性不代表服务器部署成功；目标平台构建复现、新停写配套备份、同机隔离恢复／升级演练、正式迁移／角色／切换及实际页面均等待部署授权。不默认恢复到fc2、de4或缺少A/B/C的旧候选；必要时停写并向前修复。

Current为CORE-UX-007本轮新版交付与部署确认；Next为用户批准准确包、目标及权限后执行部署计划。真实模型／面单／外发／费用／Key及真实资料留存仍未批准，不自动追加任务。以下保留合并前专项及失败证据，旧“未推送／待合并”仅说明当时状态。

# 2026-11-03 A/B/C 专项完成（合并前验收点）

程序候选 `023f12537460a30aa65286bbb6e5cf262ee4f917`，实际运行绑定 `a324f3893163d4bbb3a0d3e19c1c45f996fc95c2`，两者仅状态／快照文档不同；当前独立分支仍为 `codex/ops-batch-a-20261103`。后端构建树 `36a02aaf10285fc20b19e9b90547e7cd06f982dcbef19e1b1788dae6b8353c00`，新前端构建树 `4623c79e146d5846e322a3abcd83529af7147abb1a3d8406c1fe7dcbe94e39ce`；原隔离克隆库 OID185042／271迁移／MOCK绑定一致。本节收口只改文档，不新称程序候选或重跑已适用结果。

C原批次已由真实页面补完duplicate、recognition-failed、no-match：逐项预览、人工指定、保存核对、显式确认；刷新六项均COMMITTED，六个目标各1材料／1开箱／1确认回执，阶段UNBOX_REVIEW、版本3。第二窗口只读、关闭原窗口后新窗口可恢复原批次接续；原body/key持久化与冲突保护由87个不同聚焦用例和独立审查支持（86/86后新增一项、Panel7/7复测，不重复加总）。只读权限投影探针使用真实PG和进程内模拟收窄范围，目标隐藏、已提交历史保留、数据库行摘要不变，不冒称实际IAM撤权。最终15项API回核及A/B页面回核通过，覆盖跨页搜索／导出、勾选清除、两位金额／待定、代理决定／日期／历史、来源审核、来源快照与当前资料、普通字段三列及跨部门／未登录拒绝。

独立终审 `/root/bc_final_review`：Spec ACCEPTED、Quality ACCEPTED，C0/I0/M0=0。永久证据 `C:\Users\97830\.codex\acceptance\ops-batch-c-20261103-023f1253`，46文件逐项SHA核验；SUMMARY SHA256 `2316bcd75ecc845eac0f296d782ae62e8f90300fff2f5e074c77c1536b274d65`。工程边界：正式verify原exit1保留；前端3970／工具421通过，后端4276／4279；目录断言35／35补测、两旧迁移同SQL／断言的获批克隆入口适配探针exit0，旧公共目录／账本／226表摘要不变。恢复修复后类型／Lint／格式、前端构建通过，未变后端和其他检查复用。不能称正式verify单次全绿。

非阻塞观察：C确认后列表／侧栏计数可能需刷新，选中详情偶回首组；刷新后已核待开箱4、待审核6，逐组结果不丢。整批READY标签在全部组完成后仍显示待处理；不为这些视觉交互扩大本轮。真实模型／面单、图片外发／成本／Key、真实资料留存及物理暂存清理仍未批准或验证；当前结论限合成MOCK。目标UAT服务器本轮未新核版本／配置／备份，不能据此宣称新A/B/C已可在该服务器直接部署；部署前还须核HTTPS及Web Locks可用、正式迁移和材料持久化条件。

拟推当前分支，合并目标 `main`，刚核远端 `87a66e21631cbf0e97984016a500681194f6eafa`，仅5个历史部署／上下文文档未在本分支，批准后需保留该历史记录。原待部署候选 `de4b600ba7471c7180408accdfa19c48134d74c8` 仍干净、原包SHA `1b5ede7d4f6133330a78d22e9bb7e3d0679182295d820ce227cdc66aef1e0f5f` 未变。当前没有新A/B/C部署包，验收证据目录不是部署包；未推送、合并或部署。下一步仅等待用户确认推送／合并，再依最终批准候选准备新交付包及部署计划，不回退优化。

# 2026-11-03 继续 B/C 收口（历史过程）

用户已要求继续。当前程序候选 `023f12537460a30aa65286bbb6e5cf262ee4f917`，仍为 A 独立分支；原待部署候选和包未变，不推送、合并或部署。恢复时确认暂停后只有文档变化，原隔离容器恢复完成，库 OID185042／271项正式迁移逐项校验和一致；原批次六项状态、版本和目标均与暂停相同。partial-failure 的原 body/key 恢复返回历史同一结果，批次前后不变。只读核对3个已提交项各1材料／开箱／回执、3个未提交项均0；A样品费111.00／111.10／PENDING空值保留。

关机使浏览器页签和 sessionStorage 丢失，暴露页面无法手工找回批次的实际缺口。最小修复仅改6个C前端文件：按既有批次编号只读找回；原请求持久保存并兼容旧会话；同账号单窗口办理，其他窗口只读；冲突或损坏时保留原请求并停止新办理。无服务端、权限或迁移变更。聚焦测试与类型／Lint／格式通过，独立源码窄审 C0/I0/M0=0；真实双窗口、恢复后三个未完成组和最终A/B/C回读尚待执行，不能算通过。前端将重新构建，后端未变构建与既有可信工程结果复用，不重跑全套。

保留优化依据 `.local/ops-bc/preserved-base-resume.json`：de4b600为祖先、无已跟踪文件删除、原269迁移逐字不变、案件／费用／结算／数据库等337个文件逐字不变。此字节核对不代替改动模块的业务验收。暂停备份和旧失败证据继续保留；真实模型、真实面单、未知请求的人工清理及真实资料留存策略不在本轮合成试测授权内。

# 2026-11-03 用户关机暂停：断点已保存（历史恢复点）

用户明确要求暂停并保存断点。程序／构建候选为 `0ad43ae86e77c556a5ef70d54a11ba06cb471d93`，分支 `codex/ops-batch-a-20261103`，工作树仍为 `C:\Users\97830\.codex\worktrees\ops-batch-a-20261103\dev_cor`。本段及对应快照只记录暂停，不改变程序。原待部署候选 `de4b600ba7471c7180408accdfa19c48134d74c8` 和原包 SHA256 `1b5ede7d4f6133330a78d22e9bb7e3d0679182295d820ce227cdc66aef1e0f5f` 再核未变；未推送、合并或部署。

B 已通过专项验收。C 已实现，克隆库 OID185042 已正式271迁移；真实 ZIP 原键恢复、预览前零正式材料、单组页面成功、人工改号重匹配、部分冲突、真实晚失败回滚及原命令成功／重放已验。当前批次 `fff4a1cc-185d-4c0e-b847-eae7eb1dd8da` 为3项COMMITTED（unique、partial-failure、manual-correction），3项READY（duplicate、recognition-failed、no-match）。不能把尚未操作的3项写成页面通过。

工程结果：正式 `pnpm verify` 保留exit1记录（`.local/ops-bc/abc-verify-stable.log`）；前端3970／工具421通过，后端初轮4276／4279通过。旧权限数102断言已按唯一新增 `LEAD_EVIDENCE_CONFIRM_PROXY` 修为103，组织服务35／35补测通过；另两项旧迁移因默认`.env.test`入口不适用于获批环境，已由独立审查核对同SQL／断言的克隆库强身份适配探针exit0，公共目录／账本／226表数据摘要不变。不得表述为原verify单次全绿。最后仅后端该测试及快照变化，其他未变输入结果复用；双构建通过，见 `.local/ops-bc/abc-catalog-focused.log`、`abc-build-complete.log`。C源码独立审查问题已关闭，但最终功能／组合签收仍待页面复验。

暂停时5174／3101、5175／3102、5176／3103本轮应用服务均已停止并核对无监听。Docker合成数据库及数据卷保留。完整私有断点 `.local/ops-bc/PAUSE-20261103.json`；已另存受限权限的关机恢复目录 `C:\Users\97830\.codex\local-recovery\ops-bc-20261103-shutdown-private`，含当前源码归档、B/C数据库一致快照、私有材料与原证据。数据库备份SHA256 `83a7466a7a6ad25a6ca754ca7eff5bd5ad72dded18cae452dc2792e87e2ab6a9`。该目录含本机合成凭据，**不是交付包，不得推送或外发**。

恢复时只读核实当前Git差异、原CID／新库OID185042和271迁移、材料根及已保存请求；只用当前分支，不取D盘旧工作树。已有构建绑定在 `.local/ops-bc/c-build-runtime-binding-final.json`；旧launcher固定旧HEAD且有stop标记，不直接重启。核实暂停文档之外无程序漂移后，用现有 `prepare-runtime.cjs` 创建新后缀的本机运行绑定，继续localhost5176／API3103、同一克隆库和MOCK模式。若身份不符先只读排查，不重置或改守卫。

剩余必要任务：①完成最终构建上的3项人工指定／页面验证和A/B/C受影响复验；②先通过页面给duplicate选择真实可办目标，再执行只读范围收窄投影探针（输入 `.local/ops-bc/c-read-projection-input.json`，模板在worker `.local/ops-bc/probe-c-read-projection.cjs`，尚未运行）；③整理C永久证据与最终独立签收，报告拟推送分支、main目标及版本／风险，等用户确认再推送合并。已完成的回滚探针输入对应事项现已COMMITTED，不重跑该写入生成探针；只能按保存的原body/key核对。批次有效期至2026-11-04 17:21（北京时间），过期先查事实，不改库延长。真实模型／真实面单仍不启用，物理暂存清理策略仍列后续确认。

# 2026-11-03 B 专项通过，C 开始：不推送、不合并、不部署

B 专项候选 `61ade7c6187ce52e4f7f92ab96363c1e06bed17f` 已通过真实API、数据库回滚／重放／权限、正式270项迁移及详情页面验证，独立审查 ACCEPTED，未关闭C0/I0/M0；准确版本复用与未验证项见[验证记录](spec/v0.1/VALIDATION.md)。永久证据 `C:\Users\97830\.codex\acceptance\ops-batch-b-20261103-61ade7c6`，摘要SHA256 `c090f4804faf2c6321b147b18047f08ee91f64fbf496ceddc3712f3c8b43e2ef`。B/C预览 `http://localhost:5176`，API3103，新合成库OID185042／270迁移，独立私有材料；运行绑定以 `.local/ops-bc/b-build-runtime-binding-verified.json` 为准。原库不变，原5174保留。

Current为 C ZIP批量开箱的服务端接口／私有暂存／模拟识别／人工确认；先固定合同，再并行页面。Next为C实际验收、A/B/C受影响集成回归、固定组合独立审查及一次完整工程门禁。完整门禁尚未执行，不将B专项通过写成三批交付完成。最终仍先报告分支、目标、版本与风险，等待用户确认后推送／合并。以下开工及历史记录保留。

# 2026-11-03 B/C 继续：B 已实现，隔离验收进行中

继续 A 独立分支 `codex/ops-batch-a-20261103`，工作树 `C:\Users\97830\.codex\worktrees\ops-batch-a-20261103\dev_cor`。用户确认 A 页面效果，授权先 B 后 C；三批验收后先报告拟推送分支、合并目标、最终版本及风险，确认后才推送／合并，不部署。B 新增客户取证选择代办权限，取证只记录确认，不取证沿用原归档；详情区分快照／当前来源和未知费用，历史不回填。当前 B 工作者测试已通过，两处独立审查发现已修复；真实数据库和页面验收尚未完成，不标记 B 完成。

用户批准在原本机隔离容器中复制 `closure_ops_bc_20261103`，OID185042，保留原库 OID97226。269项迁移与102个合成材料文件（50300字节）复制校验一致；未复制会话和限流数据。凭据及材料在仓库外／本机私有目录，复制回执位于 `.local/ops-bc/clone-receipt.json`。B 新迁移尚待临时 schema 验证和正式应用到新合成库。A 的5175/3102已受控停止，原5174/3101保留；B/C 将使用独立端口及新库，避免前后端混版。

C 尚未实施，仅批准模拟识别和可配置服务端接口；不外发图片、不调用付费模型、不填写真实 Key。执行计划见 [B/C 计划](superpowers/plans/2026-11-03-ops-bc.md)。原待部署候选仍为 `de4b600ba7471c7180408accdfa19c48134d74c8`，原交付包不动。以下保留 A 与原候选历史证据，不能算作 B/C 验收。

# 2026-11-03 A 批独立完成：未纳入原测试交付候选

A 批程序验收候选为 `b0330adfe7ad6da7187759623e07502690b73cf6`，分支 `codex/ops-batch-a-20261103`，工作树 `C:\Users\97830\.codex\worktrees\ops-batch-a-20261103\dev_cor`。基于完整优化候选 `de4b600ba7471c7180408accdfa19c48134d74c8` 独立开发；三个任务分别使用独立工作树并行，单独审查后仅集成到 A 分支。已完成两列表综合搜索与旧条件可见移除、仅清行勾选、公证无动作隐藏列／有动作88px列宽、样品费失焦及首次提交补两位。未改变共享权限、schema、迁移、B 批详情或 C 批识别。B 批两项决定仅记在 [A 批计划](superpowers/plans/2026-11-03-ops-batch-a.md)的延后段。

聚焦测试、组合静态检查与构建、独立审查、真实 API／页面及只读数据库核对已完成，准确候选与结果边界见 [验证记录](spec/v0.1/VALIDATION.md)。原8598项未重跑且不冒称 A 批实跑。永久非秘密证据位于 `C:\Users\97830\.codex\acceptance\ops-batch-a-20261103-b0330adf`，摘要 SHA256 为 `0865538cc72eb0f0238b06cbb9764d4c2725668eb3bc31aff85f874b27bb7fc1`。

A 本机独立预览为 `http://127.0.0.1:5175`（API3102，owner42316／backend44684），保留 `ops.full` 原权限。仅连接原合成库 OID97226／publicOID2200，269迁移账本未变；新增5条有 A 批标记的合成线索、3个公证事项及其页面取证记录，未清理历史数据。所有账号／凭据／成员／角色／授权行的前后摘要一致。原 `5174/3101` 继续运行，两个入口使用同一原合成库；不是数据库隔离或测试服务器部署。

原待部署工作树保持 `de4b600` 且干净，原交付包 SHA256 `1b5ede7d4f6133330a78d22e9bb7e3d0679182295d820ce227cdc66aef1e0f5f` 未变。A 未合入交付候选、未生成部署包、未推送、未部署，生产和测试服务器均未操作。待用户另行决定是否将 A 纳入后续候选。

以下测试环境交付记录是保留的原候选历史，不代表 A 已获部署授权。

---

# 2026-11-03 测试环境交付候选：必要业务代表场景已验证，等待部署确认

当前程序候选为 `edc743917f65fe016ffcfa87caf10f652c3211a7`，工作树为 `C:\Users\97830\.codex\worktrees\batch2-username\dev_cor`，分支为 `codex/uat-client-ack-20261103`。本轮未改变正式程序、迁移、依赖或测试配置，没有退回改版前版本；保留既有全部优化。最终交付提交可以只追加本节、验证记录、交接说明和上下文快照；程序与构建对应关系须由包内 `VERSION.json` 明示，不能把文档提交冒充重新执行业务验收。

当前候选已实际通过 8598 项工程检查（工具421、前端3935、后端4242）、269项迁移与构建。结果 `ac48b97b31010a7b53dc2cf3e2cf328e58f4444feb7ddc6c1ddd3fd81356a026`；构建回执 `d62f6332b410b9b3ba997402f84cda89e5cb5b1f1af3d4e7cb1734f2ca59375f`。相同程序及输入复用这些结果，未重跑全套。EA25的8597项仅为其历史记录。

已实际验证的必要代表场景：原500请求按原body/key恢复、重复不增写、冲突409及越权403；四项真实事务失败回滚；开庭资料更正及跨部门404；登录、三模块编辑保存与重登回显、超限文件拒绝、单行导入与推送、客户审核代办；独立SELF合成账号两案页面合并；同一零金额合成案的页面提前结案、声明无退费、作废归档与刷新；归档后费用代表场景，以及原结算申请重放、入单、撤销及幂等复放。具体版本、结果、失败与边界见[验证记录](spec/v0.1/VALIDATION.md)。不能据此宣称Common21全量或所有业务组合通过。

所有正向案件与账务操作均走当前真实API／页面，数据库用于只读核对。用户另行明确批准了本机固定9条权限夹具，以及精确撤销一条因工具失败遗留的自有会话；后者只改该行注销时间并核对其他会话完整行及版本不变，不用于构造业务成功。没有修改目标服务器权限。

最后本机运行已正常停止：`STOPPED_VERIFIED`，自有API及预览端口释放，owner38436实际退出0。原Root2972的退出保持未知；其进程不存在、端口释放及精确自有锁核销有独立观察，不补造原九阶段通过。旧工具失败、旧结算中间全图缺失及各次原请求保留；当前通过由后续真实证据证明。

目标UAT文件／服务最后观察为2026-11-03 09:40（北京时间），仍为 `fc2a888d12be41eee178ad873994b5925b1ac2d4`；数据库／权限观察为07:04，191项迁移与候选269项前缀校验和一致，预计待78项，执行前须重核。旧备份不是本次部署窗口的一致备份。部署、迁移和真实账号授权均未执行，生产未操作。为zhichan附加独立三项SELF试测角色的方案已获批准，实际执行仍等待部署确认，原96项角色不变。完整步骤与保留优化的恢复方案见[测试环境交接](operations/uat-candidate-batch2-2026-10-28.md)。

交付包内容、实际位置和完整性以最终 `VERSION.json`、文件清单及SHA256为准。非阻塞视觉、额外设备适配和资源优化后移；更多更正／代办组合、原始导入工作簿和公网图片不算本轮通过。

以下历史正文按各自候选保留；最新状态以上节及实际证据为准。

---

# 2026-11-03 回执超时修复：已结束旧运行，正在固定新候选

当前源码基线为`ea25af15ce1814e14a01ad93fdf0b2fb8aeb55eb`，工作目录为`C:\Users\97830\.codex\worktrees\batch2-username\dev_cor`，分支为`codex/uat-client-ack-20261103`。保留用户已确认的改版和优化；不使用D盘旧工作树，不部署、不操作生产环境或真实业务数据。当前尚不具备最终可部署证明。

本轮正式代码修复仅涉及DatabaseService及其既有测试：禁用pg客户端读取计时器（query_timeout:0），保留服务端statement_timeout3000、连接期限3000、池大小5和Prisma原有期限。已定位的机制是客户端计时器可先拒绝请求、随后数据库提交回执仍到达；旧日志未记录具体SQL阶段，不能声称已精确复现历史COMMIT路径。网络断连等结果未知仍依赖原body/key恢复。

已实际验证：新测试在旧5000配置下3失败/2通过，包含Query read timeout；应用0后5/5通过，后端类型、受影响文件Lint和格式检查通过。此为开发期聚焦结果，新候选完整门禁、构建和业务验收仍未执行。原ea25的8597项结果保留为其确切输入的证据，不直接改写为新候选通过。

旧ea25受控运行已实际完成原500请求的原body/key恢复、结束资料更正及重放/版本冲突/幂等冲突/越权拒绝，并确认两自有会话关闭。外部Native仅反馈登记、反馈更正2/4完成真实回滚及全public/xmin/catalog/files一致性；补充材料提交在PUT前因验收PDF标签含下划线被本地严格标签函数拒绝。H和fee未执行。不能将旧候选结果或前置HTTP成功算作新0策略通过。

原Root已受控停止，原Native阶段从未执行业务，保留coreOwnResourcesConfirmed=false。所有自有连接与会话关闭、进程和端口释放、测试环境原字节恢复、父库身份与269迁移均已核验；两把自有遗留锁经原字节备份和独立审查后释放。原报告、失败图及数据保留。待续合成案为`9fce82a3-1f05-4c9d-8a17-a627fb1a56f6`，filing为`0f0522d6-0774-47b3-9405-708f6c56e5c2`，草稿`de8a2da9-759c-428a-8c78-525f89ade91c`在原失败图为OPEN且无内容，不能盲目重新POST或重建案件。

下一步：固定新源码/构建/context，使用适用于生产源码变化的新scope运行正式门禁；在0策略下复用上述合法前驱完成4项真实回滚，然后补历史资料更正、归档后费用及结算、登录权限、三模块资料编辑、客户审核代办、合并、正常导入、提前结案归档与最终页面验证。PDF只修私有标签，正式严格helper不放宽。当前fee探针不含settlement API，结算须另按真实余额及锚点验证；不造金额、回款或发票。Common21旧88项失败保留，优先按已授权主路径补证据，不无条件重跑。

交付包尚未生成。打包须排除含具体试测凭据的`docs/operations/operations-trial-handoff.md`，清单明示该非程序文档排除；原文档不改。目标UAT只读核为fc2a888d/191迁移，前缀checksum匹配；备份hash及目录可读不等于恢复演练或本次窗口新备份。权限补齐方案仍待用户确认，未改服务器角色；部署/回退方案须在最终结果后提交确认，默认保留优化版本、停写并向前修复。

完整私有恢复指针：`C:\Users\97830\AppData\Local\Temp\dev-cor-closure-flow-20261030-1f9e329d-ca0e-40f0-afd4-45bc1c1e0665\worktree-removal-preservation-20261102-2304\latest-continuation-checkpoint.json`。下文为保留的历史记录，仅适用于各自候选。

---

# 2026-11-02 最终组合准备：回执超时与运行恢复仍待收口

正式源码仍为`195f3d38714eb187e60708dd4f879da28e494415`，正式迁移269项。本轮仅使用已授权本机合成环境；没有推送、部署、访问云端业务库或修改真实账号。用户确认的日期待定规则及工具兼容修复已完成18项源码候选，连同4项文档为22个路径，最终集成、构建和验收尚未完成。

已有实际证据：十三项权限场景全部通过并确认关闭；四个原请求已分别以原body/key核对重放，不增写；126项数据库反例均拒绝并回滚。F4七案和财务八场景为各自运行版本的分层证据，不能统称最终组合重跑通过。隔离源码副本上的292项定向检查和前后端类型检查已通过；它不替代最终组合的完整verify、数据库或页面验收。

执行结束续测出现新的已提交但返回错误案例：原案件`c7946415-7b95-4149-81bf-f3748e077c00`的原键更正请求返回500，日志为PG_CLIENT_QUERY_READ_TIMEOUT，耗时5225毫秒；随后完整捕获显示案件已到WAITING_ARCHIVE、版本4，执行结束事实、回执和对应审计各一条。原HTTP请求、响应与失败后图均保留，不能当作回滚重新建案或换键。现有5秒客户端期限未消除该现象，原键恢复及原因排查仍是阻塞。

历史资料更正H三项只完成首案正向及部分拒绝检查；同部门无权限响应的旧脚本预期码错误已定位，尚未完成剩余续测。旧首案未持久化完整成功后图，不补造历史基线。EF原生四项回滚尚未执行：只读连接预检通过，正式入口在打开业务会话或原生连接前停止。11:40核对时原后端和预览进程均不存在，运行目录没有终止记录，退出原因未知；不得把旧READY或离线审查当作当前运行可用。

下一步按最小必要范围收口：恢复稳定验收运行并核对上述原请求；完成H/EF及费用、三模块普通资料编辑、用户名兼容、运营代办、CSV与商品截图的缺失原子验证；在固定最终组合上执行一次正式完整verify及受影响数据库/浏览器回归，保留实际截图、提交、构建及迁移清单。已通过且直接输入未变的证据复用，不重做历史验收平台。当前仍不具备可部署测试环境的完成证明。

以下历史正文完整保留；历史结果只适用于各自记录的输入和运行版本。

---

# 2026-11-01 当前恢复点：归档回执超时修复与最终验收继续

本轮继续使用独立本机合成环境 dev-cor-closure-flow-20261030（127.0.0.1:15445），正式迁移账本为269项。未部署、未推送，未操作真实账号、真实开发库或云端业务库。本机原运行版本的证据与后续重建版本分开保存。

最新确认的问题是：合成案件5f7e848d-458b-4dff-9126-cb55069dc4b1归档请求返回500，日志分类为PG_CLIENT_QUERY_READ_TIMEOUT；事务已经提交，案件为ARCHIVED、版本20，归档记录、归档版本及资金快照各一条。原请求、回执指纹、审计及完整关联事实已核对并保存；原会话已按精确会话注销。该次失败不能当作回滚后重新建案或换请求键。

本次修复候选只将数据库客户端等待回执期限由3秒调整为5秒，服务端语句和连接期限仍为3秒；同时移除不可达的旧批量提前归档前端链。两项均已完成固定范围的源码审查与候选定向测试，尚需在实际集成版本上验证。旧失败现场保留，不能把较早两次500追溯认定为相同的唯一根因。

已具备的证据：269项正式迁移、干净全链及本轮自有191/266历史合成库升级和恢复；两个正常来源完整结案归档场景；公证无效批量操作禁用的真实页面；案件选择、整行进详情、编辑取消及刷新保留。各证据仅适用于其记录的源码和运行版本。客户端短期限可能先报错而服务端已提交的隔离机制实验通过，公共222张表保持不变；该实验不替代真实业务验收。

尚未完成：本次修复后的同请求重放及新归档、其余正常来源更正/重审场景、归档财务与权限矩阵、完整工程门禁、受影响数据库及浏览器回归、最终组合审查和截图。现阶段不能标记为可部署验收完成；服务端部署由另一个任务处理。

当前下一步：固定本次真实源码与构建，先验证已提交归档的原请求重放不增写，再完成剩余业务场景、权限、财务和最终门禁。所有未通过或未执行的项目分别记录，不通过跳过约束、改快照或伪造业务事实取得通过。

---

## 2026-10-31 最新口径已确认，最终269项候选待集成验收

本轮继续CORE-UX-007运营优化及结案／归档交付前修复。用户最新确认：客户或律师单侧应结金额明确为0时，该项直接通过，不登记虚构回款或发票；零金额结案仍核对诉讼退费，明确无退费或金额为0可通过，非零退费须已回款或合法转成本，未知金额不能当0。提前结案允许具备结案登记或归档任一权限的当前案件负责人办理，保留有效内部身份、案件查看及部门范围校验，只能进入待归档，不直接归档。正式规则见结案与归档Spec及cases模块Spec，不修改真实账号授权。

正式集成前源码候选为ce1bd7e5620b27b13c181fcebfb47ea824ecaf3f3f5626e5e89ed212840bcfd4，合成业务库仍是266项正式迁移。此前真实API已通过零金额外录、非零分期及按分补齐客户回款／律师开票、正常来源待匹配和真实二审提前结案到归档。旧规则下的零金额成功不代表新退费口径已验收。页面独立保存与取消已核对审计、原始来源和历史证据；正式组合仍须重新运行受影响验证。

本轮真实反例发现：正常来源发回重审后提前结案成功，但正式归档在提交时仍被执行确认守卫拒绝。案件保持待归档，归档事实、回执和资金快照均未写入。原请求和失败现场已保留；新增267项迁移修复候选已通过回滚编译，完整业务复验尚未通过。268项候选处理明确零应结与逐笔退费金额，269项候选补齐提前结案的接口、材料和数据库权限判断。新迁移仅向前追加，旧账本、历史审计和证据不改写；未经真实迁移和完整事务复验，不标记修复完成。

当前自有本机应用已正常停止，3101／5174端口已核对空闲，准备一次集成上述修复及工程门禁修复后重新构建。验收限获准的一次性本机合成环境，保留旧构建、迁移、业务和截图证据。完整pnpm verify此前在架构检查处失败，尚未通过；数据库／浏览器最终受影响回归、权限与并发、最终截图及独立收口审查仍待完成。未提交、推送、服务器部署、真实数据迁移或真实账号增权，不将当前候选称为可部署测试版本。

以下为保留的历史检查点；与本节冲突时，以本节及对应固定证据为准。

## 2026-10-31 固定交付字节，最终验收继续

已保留旧原始文件、构建及合成库证据，并完成 32 项迁移 SQL 和 Prisma schema 的严格 CRLF→LF 转换；其余 Git 文件、索引与旧资源清单保持不变。迁移 194 转换后的文件与 HEAD 原文相同。转换回执见 `.local/canonical-newline-plan-20261031/apply-result-root.json`。

旧 266 项迁移、业务、恢复及页面结果只证明各自当时的原始输入，不代表最终 Git 文件已经验收。当前按规范化后的文件准备全新合成库、真实迁移链、构建、完整工程门禁及受影响业务和页面复验；尚未完成这些最终检查，未提交、推送或部署，不改旧库迁移账本。单侧应结为零及提前结案权限两项业务口径仍待确认。

以下保留历史检查点，以本节及对应固定证据解释当前进度。

## 2026-10-31 迁移与配套恢复已通过，最终门禁仍待完成

正式迁移仍为266项，未改动已安装的迁移文件。四个全新隔离库的 `public` 已实际通过空库全链、191项历史样本备份恢复、191→266升级、266恢复及重复恢复预期失败后的账本／样本不变检查。旧执行器在非 `public` schema被3061范围保护拒绝的现场保留；修正的是验收上下文，不是取消正式保护。公开结果：`.local/closure-flow-acceptance-20261030/final-migration-v2-root-public-result.json`。

本轮业务合成库与私有文件配套恢复实际通过：221张表全部数据及序列一致，133个可用文件和6个双重冻结截图样本均核对路径与内容哈希，源库完整行版本及目录、源文件保持不变。恢复后的35项目录反解析写法差异完整保留，并在仅新恢复库事务内以PostgreSQL原生解析逐项核对；探针完整回滚，恢复库原始目录／数据／行版本不变。不使用宽松文本归一化，也不将本机合成恢复等同服务器恢复。公开结果：`.local/closure-flow-acceptance-20261030/business-files-native-recovery-v2-public-result.json`；原错误和中途工具参数错误的现场保留。

全量前端201个文件、3920项测试通过。后端全量预检因两个数据库探针缺少正确验收环境而被目标校验拦住，未连接该目标库，已停止并保留日志；另三份旧测试断言已按现行契约修正，历史V1整元、V2手工保分及权限拒绝断言均保留，定向54项通过并完成不同主体窄审。其余后端全量结果及完整工程门禁尚未通过，不将定向结果充作全量成功。125项数据库／浏览器E2E的实际调用已核对无遗漏，新的受控准入与普通运行入口已通过离线审查；部分旧环境夹具、历史输入与专用入口仍在适配，尚不能称125项已运行或通过。

当前本机应用已停止，准备固定最终组合及专用测试环境。仍待两项业务口径答复、完整工程门禁、数据库／浏览器受影响回归、最终页面截图和最终集成审查。没有提交、推送、服务器部署、真实数据迁移或真实账号增权。

以下为保留的先前检查点，完成态以本节及其固定证据为准。

## 2026-10-31 恢复续测：退款状态修复，尚未完成交付门禁

本轮隔离合成库仍为 `dev-cor-closure-flow-20261030`／`127.0.0.1:15445`，正式266项迁移及账本未变。退款验收发现实际缺陷：Decimal的正零也满足 `isPositive()`，足额退款仍误显示部分退款。仅修正严格大于零的投影判断；相关3组27项测试、格式和Lint、不同主体窄审通过。新运行 `1793395813411-51ad50a1ae` 的后端dist为 `51ad50a1ae` 开头；原案件实际读取已恢复全额退款状态，没有重复登记三笔退款或修数。

归档后费用及结算实际续测通过：核实支付6元、2＋3＋1三笔退款、超额及无权拒绝、剩余6元入单、旧账单取消与原请求重放、新账单重开。原费用／实付／退款／应结事实逐行不变，原归档快照、回执及审计保留；公开结果见 `.local/closure-flow-acceptance-20261030/finance-resume-v4-root-20261031-public-result.json`。中间脚本因跨部门404错误码预期写错而停止，失败材料保留；接口实际 `RESOURCE_NOT_FOUND` 与既有契约一致，未将其当成产品缺陷。旧账单创建不代表真实银行回款或开票。

266新运行的正常判决更正／上诉撤销两条原请求重放及两条全新正常来源完整流程也已通过，111项案件来源与线索／公证／证书根保持。应用现已按所有者记录正常停止，准备收掉结算页技术说明，并执行干净全链、191历史升级、合成业务库与文件配套恢复。完整工程门禁尚未执行；其本身不包含完整数据库／浏览器E2E。旧E2E存在特定环境准入及历史fixture限制，正在适配真实新环境，不能用跳过或假冒旧身份取得通过。两项业务口径（单侧应结明确0、提前结案权限Action）仍待回复，不自行决定。尚未提交、推送、部署或修改真实账号。

以下为保留的先前检查点，完成态以本节及其固定证据为准。

## 2026-10-31 当前检查点：正式266项，尚未完成交付门禁

本轮一次性合成环境 `dev-cor-closure-flow-20261030`／`127.0.0.1:15445` 已由正式 Prisma 账本安装266项迁移，末项为 `20261030610000_case_judgment_choice_head_trigger`（SHA256 `c38fa3ac8dfb941b9c35a1bb90f2ceda705d80ac971712105c41ac6952e1d983`）。本轮自有应用已正常停止，旧运行 `1793391393202-533ad73d2a` 的证据不能冒充后续新运行。关机未丢失在途代码；现有工作树未提交，不访问真实开发库、云端业务或真实账号，尚未部署。

当前实际已通过的范围：3058覆盖的七个正常判前阶段、五个正常执行阶段原失败请求均归档成功并重放不增写，60项来源反例被拒；3060的“判决更正后上诉”和“上诉撤销后重选”两条原失败请求也真实归档成功，原111张案件前驱表及线索、公证、证书来源保持不变。新增反例发现仅修改流程选择指针时旧触发器漏检；3061仅补该触发列，保留所有原函数。其独立审查、真实回滚编译、14项新增反例、旧60项反例和完整目录／265项账本回滚前后校验均通过，随后已正式安装；新266运行的正常更正／撤销和原请求复验仍待完成。

付款更正／撤销已接正式接口、页面和3059写入链。265候选的实际HTTP更正、撤销、原请求重放、旧文件和归档快照保留已通过；真实服务的四组竞争均仅新增一套付款版本／回执／审计，捕获真实40001后按原策略重试。四组提前执行延迟约束后的32项非法写入被拒，整命令回滚快照一致；其中8项由3059新封存保护拒绝，其余24项由已存在的不可改写保护拒绝，未混称同一验证层。

实际资金分配265候选已通过真实跨案登记、客户回款和律师开票、余额限制、权限及重放。强制竞争观察到精确本部门锁等待→资金事实行等待→专用持锁连接的完整链，释放后150成功、另一150冲突；新50补足后仅1笔真实事实、2条分配共200.00元，原来源与回执不变。旧“双事实行等待”探针因忽略既有部门排他锁而停止，旧失败材料保留，不能把它写成产品故障或双事实行等待通过。

归档／预检锁竞争进一步修复了SQL的NOWAIT作用范围。原失败案件在真实持锁时预检和归档分别返回明确409且不增写；释放后原请求实际归档、重放成功，历史来源不变。页面实际验证了客户12.34元回款、待分配2元再分配、取消付款草稿不保存、100→99.99→100三版历史保留；另一有律师案件通过页面登记客户12.34元、律师4.56元后正式归档至版本5，四项资料、原子回执和非零资金快照均经数据库复核。未开票案件的页面归档核查拒绝提交。

页面证据均为本机合成数据、1920×1080窗口及100%缩放。线索多商品与截图归属、线索／公证／案件独立普通资料更正的真实页面和原来源保留已有证据。证物开庭日期范围的两端在同一行，阶段多选面板内部滚动；公证、线索、案件和证物实际截图保存在 `.local/closure-flow-acceptance-20261030/`。这些证据各自固定265源码与运行，不代替最终组合全部回归。

剩余交付条件：应结单项明确为0的归档口径、提前结案权限Action仍待用户答复；266正式运行复验、归档后旧费用与结算定向API验收、干净全链及适用191历史升级、合成业务数据库与私有文件配套恢复、最终完整 `pnpm verify` 及独立补审尚未全部执行。格式预检发现47项在途文件问题，已仅对该47项执行规范化并重新构建，不能将这次构建当作完整门禁通过。真实UAT最后只读记录仍为 `fc2a888d`／191项，当前没有再次核实实时变化、备份、迁移或部署；由部署任务另行处理。

以下是保留的历史检查点；与本节冲突时以本节及实际固定证据为准。

## 2026-10-31 关机恢复：结案与归档交付验收继续

最新恢复点：本轮本机应用已按所有者记录正常停止，原运行 `1793386986201-2c9a353e7d`；数据库仍为正式 262 项，不访问真实库。正常来源七个判前阶段及五个执行阶段的真实前驱、提前结案已成功，但独立归档均复现旧终态守卫拒绝。统一 3058 修复已通过独立静态审查及完整回滚编译／目录还原，原字节 SHA `102ece67125831e5cbc8f60cb85dd644119180a29013e4219ad3e5f4b2d894c1` 已加入正式目录，尚未安装、未完成十二条原请求重放。原失败现场和输入保留，不能称已修复通过。

独立整批审查新增三项 Important（`.local/final-integration-review-20261031/REVIEW.md`）：付款更正／撤销未接正式接口、页面和数据库写入链；同一资金事实跨案分配未接正式入口；归档和预检遇到锁竞争可能返回 500。前两项并行实施，付款纠错新 3059 仅草稿；第三项已复用共同冲突识别器修复，五条回归先失败、修复后两组 75 项通过，真实锁竞争脚本已准备但未运行。已归档实际回款／开票入口 v2 已正式采纳，原生三组 41 项及前端类型通过；公证与案件独立普通资料编辑的实际浏览器和数据库核对已通过，来源、流程及证据不变，审计只追加。应结金额明确为零的单项校验和提前结案权限口径已发用户确认，等待答复，不阻塞其他已明确项。

恢复后的当前检查点：专用合成环境 `dev-cor-closure-flow-20261030`／127.0.0.1:15445 已通过正式 262 项迁移账本核对；当前应用运行 `1793386986201-2c9a353e7d`，后端 dist 树 `2c9a353e7d5c4b13278b01fb572600303427609e8c9a1b94cd9acaff8235a430`。真实 API 已通过零金额、非零分期、客户实际回款与律师开票按分补足、原请求回放、截图真实上传／冻结／独立后补／清理保留以及事务竞争。3056 的三条外录原失败案件及六条结案金额更正后归档均实际提交成功；3057 的正常来源待匹配和真实一审上诉二审两条原失败案件亦以原请求成功正式归档，历史来源没有补造。具体范围与原失败现场保存在 `.local/closure-flow-acceptance-20261030/` 及私有合成证据中，不将单元测试或辅助函数结果替代完整事务。

尚未交付：正常来源其他主要阶段矩阵、已归档实际回款／开票界面、当前最终组合的其他受影响回归、最终干净全链与旧库升级／恢复、独立最终审查及完整门禁仍在进行。已验证的 262 项候选不能代表后续新修改自动通过。真实 UAT 只读复核仍运行旧 `fc2a888d` 发布及 191 项迁移；本轮没有部署、真实数据迁移或真实账号增权。当前全部子 Agent 按用户要求使用 `gpt-6.1-sol`。

本轮主任务与并行实施、独审继续使用 `gpt-6.1-sol`。工作树基线仍为 `b4a9ec5`，现有未提交改动保留，尚未部署或更改真实账号。恢复时 3101/5174 及本轮旧合成数据库均未运行；暂停前最后两项检查没有可恢复结果，不计为通过。原有历史材料按各自候选解释，不能覆盖当前组合版本。

3050 已完成正式 257 项链与真实材料清理 worker／PNG 定向验收并精确清理：两次 runOnce、删除失败和 PURGED 写入失败重试、活动及 89 天截图保留、四项非法引用拒绝；合法付款冻结父链和清理并发尚未覆盖。记录见 `.local/proof-worker-acceptance-20261030/execution-summary-v4.json`。

恢复后正式 259 项链在全新 15445 合成库首次执行时，于 3053 的裸 CASE/THEN 表达式发生语法错误，257 项已完成、3053 整体回滚，未启动应用或准备业务数据。已保留失败账本及日志并清理该数据库容器、卷和网络。最小括号修复及其 3054/3055 精确前置哈希派生经独审；三项修订已在同一隔离库的回滚事务中实际编译通过，尚待全新库完整正式链。没有将临时编译或失败账本标成正式迁移通过。

当前正式候选已包括 3053 首批付款、3054 原子结算更新及非零归档选择器、3055 真实付款截图上传／初始冻结／独立后补。3054 定向服务／静态契约检查 46 项在语法修正前通过；修正后须复验，实际 HTTP、完整资金、文件、正常来源二审、并发及新页面仍未完成。3054 的金额审计永久封存与同事务提前执行约束后的金额改写保护已独审；不能以此代替 PostgreSQL 行为证明。下一步用新合成库正式安装、基础身份及编号初始化、真实 API/浏览器走通，再完成历史升级、最终审查与完整门禁。

## 2026-10-30 结案与归档：历史检查点

用户最新要求全部改用 `gpt-6.1-sol`。主任务、实施、审查与验收均已切换；原代理中断现场保留，新代理接续。当前仍不可宣称完整交付。

当前待收口：3052 的 257 项正式迁移与真实零金额提前结案→独立归档服务已在全新库通过并清理；非零资金、正式API新建及真实轮次/二审的完整场景仍待验。付款截图界面已关闭新后补并保留内存恢复，原测试已从会话记录找回并迁移，三个完整测试文件83项和前端类型/格式检查通过，尚待新页面复验。3050 已补实际材料锁、真实目标引用保护与独立proof逐条清理路径，材料模块15组473项通过，真实worker/PNG验收仍在准备。3053 非零及待确认金额的初始付款候选仅在 `.local`，14项离线契约通过、两项审查finding已静态关闭，尚未进入正式链/数据库。最终候选、完整门禁、正式旧库升级与服务器备份恢复尚未完成。

用户要求完成运营测试环境交付前验收，并区分已确认缺陷、未测风险与环境准备。2026-10-30 本次只读核验测试服务器：应用、nginx 和 PostgreSQL 服务为 active；运行进程的工作目录、当前发布链接和构建记录均对应 `fc2a888d12be41eee178ad873994b5925b1ac2d4`。服务器 `dev_cor_uat` 的迁移账本显示 191 项完成、0 项未完成，逐项与当前发布目录迁移文件 checksum 一致；服务器备份恢复尚未验证。没有修改服务器、部署或读取真实业务记录。当前工作树有大量在途未提交改动，历史测试结果不自动适用于最终组合版本。

只读配置核实服务器私有文件驱动为本地存储，目录 `/var/lib/ip-bp-uat/private`；服务器自身通过证书验证请求 HTTPS 首页返回 200，本机直接访问超时，因此不能据此确认外部网络可达或运营账号权限。服务器备份及恢复演练尚未完成。

本轮新建并清理的 `dev-cor-delivery-20261030`／127.0.0.1:15444 合成库，用正式 Prisma migrate deploy 在空库安装 256 项；另一份自生成第 196 项合成历史库经 pg_dump/pg_restore 到独立库后升级到 256 项，账本逐项匹配，选定 11 张表历史字段一致。记录见 `.local/closure-delivery-20261030/EXECUTION.md`；不覆盖真实旧库、资金/截图历史或业务正向与并发，门禁未解除。当前已新增 3051 实轮次来源修复及材料清理中间保护，付款截图仍未实现完整合法清理，正式业务写入仍受封闭门禁阻止。

本轮用户另行授权的隔离合成环境已完成 249 项迁移安装及一条外录待匹配历史从第 196 项升级至第 249 项的有限检查。临时库中按专项审查方案替代部分封闭门禁，并追加 3044、3045 两项来源校验修复后，真实服务已将一条零金额合成案件提前结案到待归档；记录、回执和审计均已核对。浏览器已展示结案表单和结算更新面板。

此前验收中，新合成外录待匹配案件通过浏览器提前结案并进入待归档；3046 来源保护的 18 项指定反例通过，其他真实来源阶段和并发未覆盖。3047 针对受理前缺少审理轮次的窄修复安装后，归档仍被另一判决阶段约束阻断；后续 3048 修订及同案成功结果见下文。旧合成记录没有自动补造来源证明。

3048 是仅覆盖受理前且没有判决等事实的窄修复草稿，不代表其他阶段通过。3050 增加付款截图的草稿与存储标识绑定及内容保护，正式上传门禁仍关闭；并发、历史兼容和完整授权链尚未证明。当前候选曾通过快速静态门禁及 Spec 检查，后续新增迁移后仍需对最终代码复验。

用户独立复核发现 3048 漏掉 250900 正常来源二审保护及旧函数正文格式不一致；已按本次合成库实际函数正文修正并经独立复审。3048 已在临时库安装，窄只读正反例通过。使用重新构建并重启的 v5 应用，合成案件 04780 的原请求实际归档成功：提前结案 v1→v2、结案 v2→v3、归档 v3→v4，相关事实、回执、零金额核验快照和三条审计各一且关联一致。早期 v4 应用与后续重建 dist 不同，不能混用证据。该正例只覆盖外录待匹配且结案金额为零；其他阶段、非零资金、真实正常来源二审、跨部门及并发仍需验证，临时替代的业务门禁不代表正式可用。

待归档旧合成案件的同部门无权限接口请求实际返回 403；独立跨部门合成账号有本部门归档权限，对该案的请求实际返回 404。两项探针列出的 24 张业务表前后快照一致；不代表全库或认证会话没有写入。为方便用户查看当前隔离环境，合成主账号仅新增公证、结算和证物读取权限，独立 HTTP 和浏览器验证三个入口可见；公证和证物当前为空。真实账号没有改动。用户正在使用该临时应用，验收资源暂保持运行，完成后须按授权精确清理；不得因本次成功正例宣称正式迁移或所有财务写入已完成。

新增跨部门合成账号和私有凭据，验收结束时需先核验身份并用本轮专用脚本精确清理该凭据，再清理原合成凭据、应用和数据库资源；不得递归删除或影响用户数据。正式外录到待正式受理会建立真实外录审理轮次，3048 无轮次例外不能覆盖该路径；另有仅在 `.local` 的待审候选，未修改正式迁移。正常来源二审未有完整合成前驱，尚未实测。临时库编号计数器尚未初始化，项目现有完整编号切换是待审草稿，会改变现有两条合成案件编号且需停写；用户正在使用当前页面，未执行切换或伪造编号。付款截图清理兼容亦仍有已识别缺口，3050 不可据此开放。

在 3048 修订前，零金额归档被外录案件旧终态约束拒绝，事务没有产生归档记录；后续同案成功结果见上文。3046 增加来源阶段的行锁验证并保留旧记录的严格分支，旧合成事实未自动标记；它仍需验证各阶段正向和反例。正式迁移链的付款、截图、结算及归档快照写入门禁仍关闭；合成库中的临时替代不代表正式开放。付款截图历史关联表在正常封闭迁移链下应为空，3039 对非空数据的拒绝仍需保留，不能凭旧附件自动补造关系。完整资金正向、并发及最终门禁均未完成，当前现场不可部署。

用户授权的一次性合成环境已完成 241 项封闭迁移与有限历史升级检查，并已清理；结果和覆盖范围见下文。后续新增的 3036–3039 四项证据、审计与清理保护草稿已另在一次性合成库通过安装及有限升级检查，未完成其独立行为或并发验证。Prisma 模型已声明 3039 的冻结标记；当前封闭门禁仍会阻止冻结所需更新，完整写入链尚不可用。3039 遇到已有付款证据时会中止升级，不能用于已有相关数据的迁移，必须先完成历史处理方案及验证。

过期付款截图草稿清理保留待删除标记并重复清理，以避免并发上传留下无法追踪的文件；该方案会长期保留标记并产生周期性清理成本，尚缺真实并发验证和安全的收尾方案。最新候选的数据库正向流程、并发、页面截图及完整门禁均未完成；旧检查仅证明其当时的候选。不得部署当前现场或对真实数据执行迁移。

为处理 3038 材料门禁与 3039 截图冻结之间的确定冲突，新增 3040 受控兼容迁移草稿。它仅针对同事务、同案件及当前文件的冻结标记更新，付款文书和上传等业务门禁依然关闭。3040 是第 246 项，未在 PostgreSQL 执行；245 项合成库验收结果不覆盖它。真实 trigger 次序、反例和并发仍待另行授权的隔离验收。

恢复后针对材料清理及 3036、3037、3039 的 5 组模拟测试共 357 项通过，`pnpm check:fast` 与 `pnpm spec:check` 通过；为 245 项封闭迁移准备的新探针另有 17 项模拟测试通过。用户另行批准后，一次性合成环境 `dev-cor-closure-followup-20261030`／127.0.0.1:15442 完成空库 245 项迁移和一条外录待匹配案件及其合成依赖从第 196 项升级至第 245 项；选取的 11 表／11 行历史快照一致。最终 catalog 有 719 项 guard，公用 schema 与升级 schema 对应目录一致；付款文书空写被原有 draft gate 直接拒绝，付款版本空写先被金融权限守卫拒绝。3036–3039 的独立行为反例、数据库并发、真实存储和业务正向仍未测试；所有业务写入门禁保持关闭。运行及清理结果保存在 `.local/closure-followup-20261030/probe-report.json` 和 `orchestrator-result.json`；容器、网络及卷已核实清理。包含验收编排脚本的快速检查已通过，但不能将迁移安装当作业务验收。

## 2026-10-29 关机后恢复：结案与归档仍在开发

本次恢复后补齐的源码草稿包括手工金额精确到分、本人负责案件的结算金额修改、合案来源实际金额脱敏汇总、原子登记事实及分配的审计守卫，以及历史结案附件跨次保留。聚焦测试与静态复核已运行，但真实数据库、接口和页面尚未验收。新迁移 197 以后仍未经执行；实际事实、提前结案、结算更新表单和上传仍缺正式接线，当前现场不可部署。

付款截图后补采用独立追加事件草稿，原付款文书集合保持不变以保留原命令回执；上传写入门禁仍关闭。合案来源不同负责人时，主案只返回脱敏汇总，原案账目独立办理；财务事实、锁竞争、权限变动和审计读取仍需真实数据库验收。

本次新增结案工作区只读查询及 3032–3035 封闭迁移草稿，分别处理显式原子登记完整性、截图后补独立存证结构、提前结案首笔付款的来源绑定和截图材料引用；既有草稿写入门禁仍关闭。提前结案、结算更新、截图后补、实际结算登记、结算文书上传和归档逐项预检的服务/API 已在源码接线，案件列表、结算工作区和归档面板已有相应入口；这些接口依赖尚未实库验证的迁移，仍不可部署。页面和服务的 mock 测试不能代表 PostgreSQL、真实上传或浏览器验收；此前候选的快速检查通过，后续源码新增后最终候选仍需复验。此前误认为首笔付款会因阶段必然被拒，源码复核已纠正：真实事务先推进到待归档，需补强的是来源和回执绑定。

截图上传在源码中重新检查当前账号、权限及案件；已完成草稿可按原文件内容回放。待归档及已归档均有独立付款截图入口；候选版本变化与结果不明的恢复路径已有模拟测试。当前仍有封闭上传及事务门禁，尚未测试完整数据库约束、存储、并发和浏览器页面。迁移计划／资源身份与门禁接续计划见 `scripts/closure-acceptance-plan.md` 和 `superpowers/plans/2026-10-29-closure-gate-readiness.md`，不得把离线检查当成环境授权或验证。

本次集成检查：在当前候选上 `pnpm check:fast`、`pnpm spec:check` 通过；后端受影响 9 组共 604 项、前端受影响 6 组共 200 项模拟测试通过。归档预检、未知请求恢复、付款截图上传及逐案列表的直接测试另有覆盖；隔离验收准备脚本 37 项离线模拟测试通过。未执行完整 `pnpm verify` 或页面截图验收。用户另外授权全新一次性项目 `dev-cor-closure-accept-20261030`、127.0.0.1:15441，仅合成数据、241项封闭迁移/历史升级和保护验证；不启动应用或解除保护。

用户授权的临时库验收已执行并清理：空库 241 项迁移通过；独立 schema 中一条合成外录待匹配案件及其依赖、审计与回执从第196项升级至第241项后，所选字段快照一致。两个付款草稿门禁均核实存在且启用；文书表空写入被草稿门禁直接拒绝，付款版本表空写入先被金融权限守卫拒绝，不能称为直接测到该表门禁。记录见 `.local/closure-accept-20261030/probe-report-v7.json`；容器、卷、网络和临时秘密已按创建身份精确清理。旧提前归档、真实结案归档、付款退款和合案历史未包含在上述夹具；数据库并发、真实上传、业务正向及页面截图均未测，所有新业务写入门禁仍关闭。

恢复时确认原工作区分支和未提交改动仍在，运行时版本匹配；上下文检查报告 153 项已有差异，未刷新快照。新临时数据库没有运行，也未访问已有数据库。恢复后的独立检查发现并修复提前结案归档后更正、律师回执重验锁序、首次付款审计与回执不一致；对应源码和聚焦测试已复核。新增未注册的结算更新事务草稿及测试，写入 gate 仍关闭。恢复初期的 `pnpm check:fast` 已通过，后续源码有变化，最终候选仍需重新检查；这些证据不能代替实际 PostgreSQL、并发或页面验收。

正式归档代码现已有资金核查和证据快照的接线草稿，但快照等写入门禁尚未解除，真实新归档不可使用；结算更新尚未接入正式 API 和页面。不能部署当前工作区。当前待完成项包括必要的数据库授权与一致性守卫、全部事务和页面接线、获得新授权后的隔离数据库验收及新版截图。

用户确认负责案件且有该案查看权限的有效内部账号可默认修改结算金额；手工金额保留到分，自动金额仍按原规则取整。已有新旧计算版本草稿及针对测试，历史记录不回填；数据库公式差分仍未执行。结算更新文书上传目标及默认权限守卫均为未启用草稿，需继续核对失效团队、撤权和同事务证据链。

静态核对确认现有结算中心的发起及账单不证明实际回款或开票；案件实际事实／分配服务仍未注册，页面和读模型缺失。正在准备真实事实与本案分配的原子命令，不得用账单或发起金额替代实际资金事实。

恢复后审查还发现原先只有快照校验，没有从新归档反向要求快照；已新增封闭前向约束草稿，要求新归档绑定同事务、来源完整且通过的资金核验快照。旧归档不补造快照，更正路径不受该新增约束追溯。该迁移及其与旧入口的联动未经 PostgreSQL 验证，不能直接执行或部署。

## 2026-10-29 结案与归档新规则：此前检查点

用户要求以提前结案进入待归档，待归档补充结算更新，正式归档前校验结清、退费、客户回款和律师开票。用户确认按有效付款记录合计判断结清，明确零金额免三项校验，未知金额先确认；确实不涉及的项目须明确标记，历史提前归档保持原样。补充截图明确三个操作及字段，详见[需求检查点](superpowers/specs/2026-10-29-case-closure-archive.md)与[实施草案](superpowers/plans/2026-10-29-early-closure-implementation.md)。旧提前归档单件及批量新请求已在本地代码停用，保留历史回执；新结案流程及资金状态尚未接通，因此此现场不可部署。归档备注、金额和状态独立计算、付款组件及旧入口定向测试已运行；新提前结案迁移、完整门禁、实际业务链及页面验收均未完成，旧证据不适用于新规则。

用户另行批准一次性合成库 `dev-cor-closure-archive-20261029` 后，空库实际执行 196 项迁移，随机隔离 schema 重新执行前 194 项及本轮两项备注迁移，均通过；首轮 schema 搜索路径配置错误导致旧迁移失败，调整隔离路径后复验通过。已核实际备注列及 guard 定义；带历史业务记录升级、guard 行为、回滚及新提前结案仍未验证。数据库约束定义和日志保存在 `.local/closure-archive-20261029/`；临时容器、网络、卷和配置已按标识精确清理。未访问现有库、真实账号或部署。

后续新增 197 提前结案来源结构草稿及字段协议，197 默认禁止新增事实，尚未执行或验证。实际业务入口需另行接续各阶段约束、结案／归档来源链、审计回执和资金记录；详细未完成项见实施草案。197 不在本次临时库授权范围内，不能将前述 196 项迁移证据套用到它。

用户进一步确认：文书和付款截图允许后补；回款与律师开票按案件分配实际金额；独立案件逐案办理，合案主案一次办理；新合案仅限案件待匹配阶段，既有其他阶段合案历史保留。合案服务、能力投影和页面已按新规则调整，198 约束迁移仅为草稿，尚未实库或页面验收；本轮仍不可部署。

运营默认可在本人负责案件范围登记真实回款和律师开票，不另配置真实账号；合案主案的应结金额已包含原案，归档校验只汇总原案实际回款和开票分配记录，不重复累加应结金额；原账保留，同一分配记录只计算一次。此确认覆盖此前“只展示、不计入”口径。实际事实、按案分配及 199、200 迁移仅为草稿，未开放 API 或验证 PostgreSQL。独立复核发现来源编号跨表并发及汇总读取旧快照的风险，正在修正；不能将草稿汇总作为正式归档依据。

来源编号草稿已改用共同唯一记录，并补充首尾空白校验；金额汇总明确标记为仅供展示。独立静态复核未发现新的确定缺口，但唯一约束、延迟触发器和并发仍未在 PostgreSQL 验证；编号的真实业务范围仍需在开放录入前核对。201–208 提前结案迁移包括转换前置谓词、诉讼事实停写、父守卫、源阶段检查、部分结案版本链和后补上传草稿；经静态复核未发现确定问题，但真实 PostgreSQL 迁移、正常路径及竞争行为均未验证。旧的写入封锁仍有效；首次随结案上传、归档来源链、结算更新、资金校验和页面提交尚未接通。新增表单与组合计算仅有组件／单元测试，不能代替浏览器和数据库验收。

后续草稿补充了首次预上传、归档来源和独立付款版本结构，均未执行 PostgreSQL；付款草稿仍禁止写入。真实结案命令必须同时保存被告等付款与准确截图引用，不能混用客户回款账本。用户确认多笔实际到账采用分期；归档后有权限的运营可以更正或撤销付款，保留历史，当前条件不足时提示核查但不自动更改归档状态。两段版本推进、付款有效性与授权审计、归档时核验记录和当前状态、正式资金校验仍需实现并验证。

用户确认诉讼退费可逐笔登记，运营确认清单完整；没有退费时明确标为不涉及。新增退费清单和结算金额评估草稿均继续禁止写入，尚未接入归档；已有条款会被覆盖，因而未来必须记录实际计算输入，不能仅凭条款版本号追溯。退费状态变化不要求重新确认相同事项清单，但增删或改变事项后须重新确认完整。

新增付款截图分类、证据关联与归档核验快照等草稿均保持写入封锁；截图冻结及回执的源码反例已补充，尚未运行新迁移或真实上传。核验快照要求逐案事务先准备全部来源、组装完成后再检查约束；旧提前归档及直接外录归档缺少新来源链，截图更正范围尚未通过实际验证。当前结果只是开发检查点，不是可部署版本。

未注册的提前结案原子事务服务草稿已包含阶段、付款、文书及截图协调；审查发现的数据库时间、回放检查和 UUID 大小写问题已修复并静态复核。服务依然受数据库写入封锁，尚未在 PostgreSQL 验证回滚、约束与并发，也未接入页面。付款更正、退费、结算评估和归档核验目前仍缺真实事务适配器或最终接线，不能以单元测试证明可办理。

退费清单与结算评估已各有未注册的 PostgreSQL 事务适配器草稿；授权、幂等、UUID 和时间问题经源码复核修正。写入门禁仍在，SQL、真实权限、回放、并发和事务回滚均未在数据库执行。归档命令尚未接入权威资金校验；前述草稿及旧正式归档均不能代表新规则已经生效。

付款更正草稿已在同一事务读取逐项资金状态及合案原案分配，范围不足不返回原案来源；统一结算更新的总回执与子命令关联仍是封闭草稿。正式归档仍存在两个共同调用旧服务的入口，旧服务尚未检查新资金条件。新的归档范围锁草稿保留主案原有运营／律师授权，并只返回脱敏的逐项结果；快照自动公式仍无法由 SQL 独立核验，只能标 UNKNOWN。禁止把当前候选交给部署任务。

用户此前指出的线索店铺名单行、证物日期横向范围和结算工具栏位置已在当前代码中实现；现存旧截图不是该版本的页面证据。当前代码仍需使用合成数据取得同尺寸真实页面截图，不应引用旧截图宣称新版验收通过。

## 2026-10-29 列表与同阶段合并起诉：本机验收

本轮基于 `ee820512`，调整列表工具栏、行详情及筛选；用户确认合并起诉扩展至准备起诉文书的三个具体阶段，各案须处于同一具体阶段且主办律师一致，原案文书、材料和账务独立保留。内部线索、公证、案件资料编辑及既有权限边界沿用。人员权限页面使用嵌套管理卡片，卡片内角色和账号操作保留，未冒称全部上移。

用户单独批准的一次性本机 `dev-cor-list-unify-20261028`／127.0.0.1:15440 合成环境完成 194 项迁移、四个同阶段合案约束、混阶段／律师／版本反例及并发探针；真实页面完成合成线索推送、同阶段合案及案件详情录入首件证物。代码候选 `215c9152` 完整门禁通过；具体截图、证据及未测范围见[验证记录](spec/v0.1/VALIDATION.md)。临时容器、网络、独立检查工作区及本轮合成上传文件已清理；日志和截图保留。未访问现有开发库、云端和真实账号，未推送或部署。

## 2026-10-28 列表、工具栏与搜索精简：本地验收完成

本轮基于 `dde48d46`，按截图调整线索、公证和案件列表；案件每行只保留一个推进入口，其余适用操作集中工具栏。客户及权利主体改为单控件搜索选择；空店铺 ID 保持空白。用户另确认新增公证关键词，按公证编号、线索编号和当前店铺匹配，与阶段及其他筛选共同作用，导出保持相同条件及权限。筛选名称恢复通过同范围精确 ID 查询，不扩大可见范围。

已在用户授权的本轮一次性 `dev-cor-list-layout-20261028`／127.0.0.1:15440 合成库验证关键词、组合筛选、数量、CSV 与跨部门隔离；浏览器已验证三模块有数据截图、搜索清空和案件单选编辑／多选限制。受影响前端测试 471 项、后端专项 48 项、快速静态检查及后端/API 独立范围审查通过；同尺寸真实页面截图已保留。临时容器和网络已清理；自动审批拒绝删除本轮临时配置文件，文件仍保留。未部署、未访问真实数据库或账号。

## 2026-10-28 列表与资料编辑优化：本地验收完成

当前 worktree 分支 `codex/ops-list-detail-polish`，基于 `0ca30d63`。线索、公证和案件分别编辑普通资料，包含已归档事项；内部账号仍受部门及案件负责人范围约束，已有证据、关键关联和流程状态受保护。案件列表每行仅保留一个推进按钮，其他操作由详情进入。正式记录更正原因选填。已归档公证寄件联系方式通过追加更正历史修改，取证记录保持既有阶段规则。

仅在用户批准的 `dev-cor-routine-20261028` 临时环境和合成数据中完成 193 项迁移、接口与浏览器验收。提前归档既有约束缺陷已修复，并验证待匹配及待提交诉状案件；独立审查发现的商品继承与归档联系方式缺口已修复并获复审接受。固定业务候选 `bb00edc` 的完整门禁通过；临时容器和网络已清理，但自动审批拒绝删除本轮临时附件、测试环境配置及脚本，文件仍保留。未部署；真实数据库迁移、真实账号授权和部署仍需单独授权。详细证据见 [验证记录](spec/v0.1/VALIDATION.md)。

## 2026-10-28 第二批运营优化：已合入远端主线

> 2026-10-28 上海运营测试环境已按用户授权从 c12a76a9／178 升级至 fc2a888d12be41eee178ad873994b5925b1ac2d4／191。隔离恢复演练、备份、旧数据投影及附件指纹核对通过，50个旧号别名保留；页面只读检查和会话退出已完成。运行细节及限制见 [UAT环境记录](operations/uat-environment.md) 和 [运营交接](operations/operations-trial-handoff.md)。不代表新版全流程均已人工验收。

用户明确授权推送并合并第二批代码。远端`main`从`f6cb0997`快速更新至`fc2a888d12be41eee178ad873994b5925b1ac2d4`，推送后已直接核对远端提交；原开发目录及本地`main`已对齐该提交。完整门禁固定在`66ba3d8f`，至`fc2a888d`仅增加验收及交接文档，业务代码与已验证构建一致。测试候选包以`fc2a888d`及包内校验清单识别。测试环境部署由另一个任务处理，本次未访问服务器、执行真实迁移或修改真实账号授权。

## 2026-10-28 第二批运营优化：本地验收交付检查点

当前任务仍为CORE-UX-007。仅在用户单独批准的`dev-cor-ops-batch2-20261027`／127.0.0.1:15440临时库及3101／5174应用端口，使用合成数据、账号、角色和PNG／PDF验收。185至190独有schema探针及首次public完整190迁移已通过；空库客户编号仅初始化一次。用户另批的191前向迁移已通过190→191回滚／重试和19项历史谓词反例，并已应用于同一临时库；重审撤销后重新登记的真实流程复验通过。

实际HTTP／浏览器验收已覆盖用户名兼容、运营代办、个人日历和退费提醒、合案材料链与原账独立办理，并完成受控图片导入3项验证。搜索／分页／计数／导出在合案套中按合成案件验证；这些范围不代表全系统所有操作均已实测。原始《线索导入模板.xlsx》未提供，按已明确的19列生成的合成文件已测，原文件兼容仍待核验；图片下载使用受控解析与传输替身，未访问公网图片。详细范围和日志见[真实验收检查点](spec/v0.1/VALIDATION.md#2026-10-27-第二批运营优化真实隔离验收检查点)。

真实执行中发现的迁移、合案并发、页面接口及导入问题已修复并作定向复验；相关独立审查和证据分别绑定实际候选。固定提交`66ba3d8f0f7b74d668ce161a521e4c8828e37266`的完整`pnpm verify`已通过：工具158项、前端3440项、后端3107项及构建通过。此门禁不代表所有业务操作均已实际页面验收。授权的临时容器、唯一网络、派生环境配置及私有测试目录已精确清理，日志与截图保留。交付包以独立版本清单和校验结果为准；未访问现有开发库、旧测试库、云端或真实账号，未修改真实授权、推送／合并主线或部署。以下保留此前阶段记录。

## 2026-10-27 第二批运营优化：源码集成与验收准备（历史检查点）

用户已正式授权实施[第二批完整整合稿](superpowers/specs/2026-10-27-operations-batch2.md)，覆盖原稿暂不开工限制。基线`f6cb0997`保留第一批v6和主线零基础费修复，开工无业务源码差异，仅原未跟踪`.pnpm-store/`。按[实施计划](superpowers/plans/2026-10-27-operations-batch2.md)并行开展搜索筛选/主体、用户名及直接流转/运营代办，后续统一导入/图片、真正合案、日历/提醒。当前处于分片实施和自测，未完成整批验收。

源码在隔离集成目录`C:/Users/97830/.codex/worktrees/batch2-username/dev_cor`、分支`codex/ops-batch2-integration`汇总。原开发目录保留文档检查点及原缓存，不覆盖现场。搜索／筛选、用户名、运营代办、导入图片、合案、日历提醒已集成；指定其他运营负责人、中文导入行提示及无客户账号推送的源码问题已补审关闭。`b4bba563`快速静态检查退出0；其后`e9a41b5f`线索／导入／图片／批推送4套150项退出0，集成后端构建退出0。合法约束开启的真实账号／编号／材料／业务流程验收稿及189／190升级探针已完成分片审查，R完整最小生命周期和合案后原账继续部分退款的验收也已补审接受。当前待整批累计Final Review、实际迁移／HTTP／页面及完整门禁，分片证据不等于整批通过，详情见[集成检查点](spec/v0.1/VALIDATION.md#2026-10-27-第二批运营优化集成候选验收准备)。

用户暂停后已于本会话明确恢复。用户已另批全新一次性`dev-cor-ops-batch2-20261027`（127.0.0.1:15440，应用3101／5174），仅合成数据／账号／角色／PNG／PDF及受控图片传输替身，验证184→190、迁移／回滚／并发、HTTP／浏览器及完整`pnpm verify`，允许同环境内修复后定向复验；结束精确清理并保留日志和截图。条件是源码和脚本审查通过后执行。目前该环境未创建，未迁移public、未启动应用；启动前须完成整组合审查、环境配置只读预检，然后先执行独有owned-schema探针，再首次迁移public及空库一次编号初始化。图片套必须用其独有配置，运行器会在启动Playwright前拒绝误用默认worker。禁止现有开发库、旧测试库、云端、真实账号授权、真实公网图片下载和服务器部署，旧临时库授权不续用。

主案默认最早创建且可手动指定、逐案补齐确认被告身份及合案财务/主体边界已确认：同客户/实际被告/关联权利主体，允许已有支付/退款/结算关联，原案及原账关联保留、原账独立办理，主案仅列来源，不重复生成费用、不搬移或重算金额；不真正合并账单，覆盖此前较严的阻止建议。图片失败已确认保留线索和商品、失败截图待补；退费生命周期已确认一审/二审/重审、撤销/重新登记、转负责人未读与真实已申请登记。按用户要求参考Demo、保持简单路径。GitHub两条原v6分支最近已核均为`f6cb0997`；本批尚未推送、合并主线或部署。原目录上下文仍被旧缓存链接阻断，缓存保留，隔离候选验证。

## 2026-10-27 主线与v6源码整合验收完成

用户要求同步GitHub与本地代码。原v6提交`a0ee7001`与主线`78fc4389`的组合已独立审查，两轴ACCEPTED、C0／I0／M0；主线零基础费修复及v6归档后结算规则均保留。门禁业务tree`e2bb5f16a7a69126a3ccf6a4fa5b29d412316b9c`完整`pnpm verify`退出0（工具139、前端3413、后端2994，共6546项）；另完成生产前端构建。详见[同步验收](spec/v0.1/VALIDATION.md#2026-10-27-主线与v6代码同步检查点)。

另批的一次性`dev-cor-v6-sync-20261027`／15440仅供完整门禁及NT006三个owned schema，已精确清理；public业务表／迁移均0，无应用启动或现有库访问。原v6五组PG／两条UI及c12页面证据各保留原候选范围，本轮不冒称重新运行全部页面。版本文档已把c12最近已核记录与f6／ad8历史时点区分，不代表本次读过服务器。

GitHub投递结果由本轮`.local/sync-main-20261027/git-delivery.json`及实际分支refs核对；部署包以新VERSION.json和SHA清单识别。原`a0ee7001`包缺主线零基础费修复，部署须使用本次同步后的替代包。本轮只做源码同步，不升级服务器、迁移真实库或给真实账号增权。下面为双方历史交付记录，不据旧段落推导当前Git或运行版本。

## 2026-10-27 v6 优化验收完成，离线交付

用户已确认的[v6业务需求](superpowers/specs/2026-10-26-v6-operations-optimization.md)已实施：紧凑分组与办理抽屉、客户资料整合、新编号、商品行截图、准入代办与企业账号权限拆分、案件CSV／选中导出／批量提前归档、费用作废及分次退款。多模态与仿真数据导入不在本轮。

独立Review两轴ACCEPTED、C0／I0／M0。固定业务候选tree`26104675323ee5d273774681beb72f84d8dce71e`完整`pnpm verify`退出0（6543项工具／前后端测试）；5组真实PG和2条真实HTTP／页面验收通过，1440px／390px关键布局已确认，另完成生产模式前端构建。详细候选、修复与证据边界见[当前验证记录](spec/v0.1/VALIDATION.md#2026-10-27-v6组合验收检查点)。本次不是全系统所有操作的穷尽验收。

授权的一次性`dev-cor-v6-followups-20261026`／15440库及其唯一网络、候选中的私有合成测试文件已精确删除，3101／5174／15440无监听；日志与截图保留。原`.pnpm-store`符号链接及旧库／卷／私有资料均保留。完整门禁在逐blob核对的独立候选执行；原目录context入口仍受该缓存阻断。

本轮交付独立源码／构建包和[部署交接](operations/uat-candidate-v6-2026-10-27.md)，版本与SHA以包内清单为准。旧`f6ae58ad`包不改。本轮没有连接云端、执行现有库迁移／历史改号、给真实账号增权或推送部署；目标测试环境的迁移、编号初始化及权限配置须另按准确目标授权。以下保留历史记录。

## 2026-10-26 各阶段仿真数据与结算样本完成

批准范围内新增26线索／22公证／16正常来源案件；服务器总量31／25／19，覆盖全部16案件主阶段、7公证主阶段和4线索待办状态。原0001…0003仍待匹配v1，其他用户资料保留。6人工费＋3自动公证来源费、客户／律师共4发起与各1账单已核；未伪造实收付。新样本负责人zhichan、律师顾言，账号／权限不变；沿用现有口令和服务，原Edge会话不注销。逐阶段编号和试测方式见[运营交接](operations/operations-trial-handoff.md#2026-10-26-各阶段与结算仿真数据)。

造数中发现UAT-ST-001：全风险律师基础费0被Decimal.isPositive误拒绝；只改为gt(0)，产品提交c12a76a9a40e58d76786dcea1d27ef2e080a60ac，已Linux构建运行，current／PID cwd和receipt核实。36专项、静态／格式／Spec及独立审查通过，真实页面保存0基础／30%分成及刷新持久化通过；固定费、未知和零金额相邻路径正常。178账本不变，无新迁移；DB／附件／配置切换前备份保留。运行前端与f6相同，只有settlement.service.js/.map变化。费用平台英文枚举UAT-UX-002可延后。

CSV／业务API负责批量准备，页面负责观察列表、匹配保存、金额／账单和刷新核对，不能称每条记录的所有操作均人工通过。127份纯合成材料成功上传；特殊二审／重审分支、所有文件逐件下载、普通低权限完整矩阵及实际财务／发票未扩大验收。现有较广权限zhichan不是低权限对照。证据、限制、收尾和Git回执见[本轮验证](spec/v0.1/VALIDATION.md#2026-10-26-上海各阶段及结算仿真样本)；最终Git文档提交与实际运行c12分别记录，不将文档HEAD冒充新构建。

## 2026-10-26 16:44 上海UAT更新完成（历史部署记录）

用户明确授权将固定本地候选部署到既有测试服务器。实际运行源码已从ad8e0818更新为f6ae58ad5649c422afed6e10c08369a691a6ae42，tree42bdf173d8d8c988c6a12461f47c3c91b2330265；公网仍为https://111.231.164.248/。包SHA d7d54b4a7d532162498652514b2a4dc633a5c78010be80645780f6ba28595793；Linux冻结安装、Prisma生成和构建成功，965个产物逐项重现包内hash，公网实际JS/CSS为index-CrjZY2xE.js/index-DtxvY7NT.css，后端PID工作目录及current均指向新发布目录。当前构建回执SHA a6cd609412b9deb9f05ec0a6df29fecbfcc685f864beb16227a239cada14d58e；旧回执、旧应用及新包已保留。

只部署新增178可空settlement_formula文字列及约束，未reset、清库或覆盖既有业务。切换前停后端取得DB/附件/配置一致备份；迁移前后174个业务表记录数和行内容指纹一致，3客户/5线索/3公证/3案/7账号/164Grant保留，UTC不变。该基线包含用户此前新增资料和角色调整，不套用最初1客户/3线索/127Grant。zhichan的96项角色、准入与部门匹配授权在发布前已存在；pinwei仍59项且匹配SELF。本轮不增权、不改口令或分派、不注销用户现有会话，不能把当前高权限zhichan当低权限对照。

真实页面核新系统名称、完整客户建档与合作协议字段、全选内部权限按钮、部门三案及原公证材料关联；表单仅打开/取消，不新增或推进业务。原全量及23专项证据按f6候选复用，未重跑全系统页面。备份在/var/backups/ip-bp-uat/upgrade-f6ae58ad5649c422afed6e10c08369a691a6ae42-20261026T084409Z，校验通过；服务active。实际回退未触发，若回退只换旧应用并保留178列，不自动恢复覆盖运行库。证据在原server-uat-20261026/upgrade-f6ae58ad；正常Git组合仅增加部署文档，产品/测试/构建输入与f6逐项相同，最终三方SHA以该目录git-delivery.json为准。下方本地候选“未部署”及ad8首次部署均为历史记录。

## 2026-10-26 测试环境候选代码与验收完成（部署前）

用户要求一个运营账号具有准入及全部内部权限，并交付可部署版本；仿真数据由另一个测试环境任务直接准备，本轮不做数据导入或云端操作。角色模板已增加“选择全部内部权限”，不新建准入主管身份或更改后端鉴权；部署后由现有管理账号给指定运营分配该角色，本轮没有修改真实账号。前序页面／中文／品牌／完整客户资料改动一并交付，审查中修复空合作资料误建空协议问题。独立审查两轴ACCEPTED、C0/I0/M0；完整工程测试6386项通过，最终23项PG／页面E2E及快速静态门禁通过。候选与复用边界见[本轮验证](spec/v0.1/VALIDATION.md#2026-10-26-测试环境候选版本交付)，操作说明见[测试环境版本交接](operations/uat-candidate-2026-10-26.md)。交付以固定本地提交及包内VERSION.json／SHA-256为准；不推送远端、不连接服务器。

本轮独立候选逐blob核对源码，保留原`.pnpm-store`不删不改；候选在无该缓存的导出目录完成严格context检查，已审变更后同步快照。主目录该缓存符号链接仍会阻断context命令。临时`dev-cor-uat-candidate-20261026`／15440数据库和网络已删除，最终账本178项、仅public schema，3101／5174／15440无监听；旧测试容器、持久卷及前序私有资料保留。

## 2026-10-26 本地第一版优化：新建客户完整资料完成

当前主目录分支`codex/chinese-business-labels`，保留此前中文显示、侧栏排版和系统更名未提交修改。新建客户已补齐截图主体／合作字段，“协议”改称“合作协议”；可先保存合作信息，文件后补。客户经理仍为独立姓名资料，运营复用真实账号／既有权限，结算条件只记录约定文字，不自动计算。相关单元292项、新增创建／真实页面／迁移及既有回归18项通过；详细证据与边界见[本轮验证](spec/v0.1/VALIDATION.md#2026-10-26-本地第一版客户创建优化)。真实数据库检查仅使用本轮新建的`dev-cor-customer-v1-20261026`临时项目／15440端口，旧15433／15439测试现场未启动。普通context检查被原有`.pnpm-store`符号链接阻断，目录和快照未改。本轮未提交、推送、部署或操作云端业务库，不续用下方历史人工验收授权；将来部署本轮代码时需先按正式流程应用178迁移。

本轮临时数据库容器和网络已删除，owned schema剩余0，3101／5174／15440无监听；原有测试容器和持久卷保留。

## 2026-10-26 上海UAT追加律师账号完成

用户明确要求补齐律师账号并写入原交接文件。复用既有正式API新增虚构律师顾言（lvshi）、远泽律师事务所和运营部单一有效档案绑定；口令仅补入原受限“运营试测账号.txt”，原六个口令未改。账号共7个启用，律师无内部成员或运营Grant；admin为创建临时增加的LAWYER_ACCOUNT_MANAGE/DEPARTMENT已按原ID撤回，仍为原7项，全库Grant仍127。

真实浏览器验证lvshi登录与未分派0条空态；pinwei逐案打开0001/0002/0003匹配表单，均自动选中唯一候选“顾言（lvshi）”，关闭表单未保存。最终只读核三案仍PENDING_MATCH/v1、本轮会话均登出、服务持续运行。运营可从pinwei匹配开始，再以lvshi办理已分派案件；后续诉讼尚未在本轮重跑，不表示完整流程已通过。运行源码仍ad8e0818，无源码/schema/迁移/正式权限规则修改。证据在原server-uat-20261026的lawyer-account-intent.json、lawyer-final-audit.json和页面截图/AX记录；详情见[当前交接](operations/operations-trial-handoff.md)。下方六账号/缺律师为追加授权前的历史检查点。

## 2026-10-26 上海独立UAT：三组正常来源样本已交付（追加律师前）

公网入口为[运营试测系统](https://111.231.164.248/)。服务器lhins-o53t3rpq（物理metadata ins-km5z09rh），Ubuntu24.04；Node24.21.0、pnpm11.27.0、PostgreSQL17.11、Nginx1.24.0、Certbot5.8.0已实际安装。运行源码为ad8e081855de3bab0ad471c29f54b6c2538c1025，发布目录/srv/ip-bp-uat/releases/ad8e081855de3bab0ad471c29f54b6c2538c1025，current指向该目录。Linux后端962/前端3产物与同源本机逐项一致，回执08b17327f1e60c1349ea27b2126f035c1a6cb00fea0cafdea977071f2bc736a0。当前仅同步部署记录，不纳入主目录另一任务的未提交前端修改。

新建独立dev_cor_uat及私有附件根，已部署现有177份迁移，未搬用本机15439库、身份或材料。公网HTTPS、普通运营登录、health ok/database up、证书模拟续期及Nginx重载已验证；80/443公开，3101/5432只回环。证书UTC到期11月1日18:07:15（北京时间11月2日02:07:15），Certbot自动续期timer已配置。服务和六个账号持续保留，未设置人工次数额度或自动停用；长期SSH按用户要求保留，凭据不进入Git或聊天。

本次仅建一个运营部，品维/知产为同部门不同业务称谓，不新增业务分类或公司模型。admin纯管理7项、manager客户读取/准入2项、pinwei/zhichan各59项，案件部门读/本人办理，金额与导出分别显式授权。客户chenghe与公证mingchuan通过正式账号API开通；admin为此增加的2项Grant已精确撤销，角色恢复原7项。当前6账号启用、127 Grant；GPT页面和辅助会话均正常退出，未撤销会话0。

真实页面完成唯一虚构客户/权利主体/主管准入、7份合成PNG上传，以及三组CSV→推送→客户确认→公证取证/开箱/审核/出证→正常来源案件。三组编号分别为LD-20261026-001/002/003、NT-20261026-001/002/003、CA-20261026-0001/0002/0003；均以新UAT的UUID区分旧本机同编号。刷新和重进核对保存结果、证书与案件关联；三案均PENDING_MATCH/v1，未办理匹配、诉讼、结算或归档。来源费用待定/null，收付款、人工费用、结算与账单均未新增。

pinwei本人列表/详情/材料/待定费用可读，可打开匹配表单；zhichan默认本人0条，部门列表3条可读，详情明确不能办理。格式合法匹配反例403，版本/阶段不变；不把不存在的律师账号当正向匹配验证。新UAT仅1部门，跨部门负例未重测；原M同源码隔离证据保留。三条线索已移交，因此线索库默认0条，来源记录仍在，不能据此认定数据丢失。

部署环境缺陷UAT-ENV-001已定位/修复/原页面复测：PG默认Asia/Shanghai时，adapter-pg7.10把timestamptz的+08重标为+00，CSV回执foundAt偏8小时而23514/500，事务完整回滚为0条。仅设置本UAT数据库UTC并重启连接，纯只读同适配器对照正确；原请求恢复后仅生成3条且刷新正确。未改守卫、历史迁移或业务数据。首次客户保存超时和一次办理资料加载超时经界面恢复成功，根因未证实，不伪称产品修复；CSV预览技术枚举/说明过密为待优化项。

一致性备份已在短暂停后端的静止窗口取得并下载本机受限目录；一个隔离数据库及附件副本恢复后关键数量一致、7文件hash全匹配，副本精确清理，主服务恢复。该验证不等于整机重建/公网切换演练。证据在主目录.local/server-uat-20261026、既有coverage.csv、[VALIDATION](spec/v0.1/VALIDATION.md)及[运营交接](operations/operations-trial-handoff.md)。文档门禁与最终Git三方SHA以本轮实际回执为准。

可开始客户/线索/公证和案件查看的小范围试测。三案后续办理缺有效律师账号；按用户批准“仅律师主体、不建登录”的范围，本轮未额外开通律师，不能宣称完整诉讼流程已在新UAT通过。新账号开通、更多主数据、全部权限/页面矩阵与并发均未覆盖。下方SSH等待及M/K/J均为历史检查点，不代表当前服务或授权状态。

## 2026-10-26 上海公网IP部署准备：等待用户完成SSH接入（历史检查点）

用户已购上海实例lhins-o53t3rpq／111.231.164.248（Ubuntu24.04／2核4G／60GB），授权部署独立运营试测环境。新分支codex/uat-public-ip-20261026从ad8e081855de3bab0ad471c29f54b6c2538c1025开始，正确工作目录仍为本仓库.local/worktrees/reports-core-integration。远端仅执行过TAT只读检查，未安装应用／数据库，也未写入长期SSH公钥，不能宣称已部署。

最新用户范围为一个“运营部”内的品维／知产业务、长期SSH、无额外次数配额或自动停用、易读且满足现有最低要求的口令、自然名称的3线索／3公证／3案件。独立UAT不搬本机旧库／身份；空库仍须部署现有177建表迁移。完整当前决定、样本前置及下一步见[原交付计划上海阶段](superpowers/plans/2026-10-25-operations-trial-delivery.md#2026-10-26-上海公网ip独立uat部署已确认最简范围等待手动接入)。

用户要求操作指南，现已在云控制台该实例的“执行命令”草稿填入审查通过的长期公钥追加脚本，等待用户明确选中实例后手动执行。源脚本、固定源归档／最小初始化、运行环境安装候选和独立审查均在主目录.local/server-uat-20261026，尚未执行；SSH脚本SHA00820b001f34948d98c8fb6caf6a01d210e1405ca26d742d0ab90734c9e4ecf5。长期私钥只在本机用户.ssh目录，未输出到聊天／Git。下一步读取用户执行结果中的主机公钥与指纹，验证后用SSH上传固定源码和安装，不重新做浏览器逐项配置。下方M为上一阶段已完成记录，本轮不复用其额度或账号。

## 2026-10-26 M批准入补验完成：同记录闭环与普通运营权限

起点为本地main／集成分支／远端main一致的71793868527f05b4c9ac0c7de8c895b730ad9f18；执行源码未改，保留原.pnpm-store/及旧stash。用户批准call_a658d7c864374404856bfa540dda404d的新独立M范围，详见[既有交付计划增量](superpowers/plans/2026-10-25-operations-trial-delivery.md#2026-10-26-两项准入补验已批准并关闭不续jk)。当前仅做实际完成记录及组织口径澄清，不续J/K或M额度。

现行SD-39与源码确认案件部门读、本人办理；原公证费用摘要不等于完整费用账，后者仍受fee.read约束，本次没有据误判改投影或放宽权限。品维、知产为同一公司两部门，Department模型与该范围一致，无需公司模型或迁移；组织文字及服务器最小交付清单已补原运营文档，Spec检查通过。

原15439同容器／卷及177完整账本、public-only、五账号闭合基线均先核验。pnpm build:prepared exit0，855源码／962后端输出及实际前端DRmgpDbo／Ccdq_iei绑定到build-admission-m-20261026.json。M于26日01:24:57启动、02:58:52全部关闭，未延长04:24:57期限；实际1087/1500 API、14/14登录尝试、10/10材料成功、10/12尝试，旧21/21封存。L只供匹配，未登录。

用户另批call_76d60a61a9b946768d8ca36fef73b336，仅W重设一次口令；专项脚本独立审查后已成功，W49→50，口令只存本机ACL保护私有文件，不在Git／日志中输出。R/C/N已从原accounts.mjs规则只读核验并复用，未改口令；期限／权限／额度不延长。

同一条CSV线索LD-20261026-001→C确认侵权→NT-20261026-001公证出证→正常NOTARY来源CA-20261026-0001，已由真实页面完成一审、执行申请、合成和解撤回执行、结案100、50%客户结算50、账单2026102600001及和解归档v18。关键节点刷新／重进持久化；10月1日历史开庭由真实后台于26日补跑，不称观察自然跨日。归档不表示结清，实收实付未登记。材料10个分类／精确版本、仅1笔自动公证费1.23、已知诉讼费0和其他待定、同链关联及旧10案核心未变由最终只读审计21项通过。

W普通临时角色本人办理通过；R同部门列表／详情／来源公证书可读、本人筛选不含W案，合法匹配及导出403；切既有B部门后列表排除，直链／材料／匹配404。W两CSV正向实页落盘；仅撤金额与两项导出Grant后详情200、报表中心与两导出403，新会话登出204。R辅助探针一次DTO400和一次缺部门登录失败均是测试准备问题，未作权限通过或产品Bug。完整角色／动作矩阵、律师发票等仍未开放。详见[M最终记录与限制](spec/v0.1/VALIDATION.md#m批最终收尾与两项准入结论)。

W52/R55/C14/N8/L14均停用，临时Grant／未撤销会话0，原绑定恢复、临时角色／分配及R外部部门成员停用；应用与原DB停止，3101/5174/15439无监听，卷／资料保留，M CLOSED。两项限定准入已解决，可进入服务器UAT交付准备；服务器、网址、人工账号和备份恢复演练尚未交付，当前不能直接登录。最终正常合并／推送以admission-m-git-delivery.json实际回执为准；不部署生产。下方K及更早记录是历史时点，不构成新授权。

## 2026-10-26 K批收尾：重审正常跨日与本轮判决实页通过

按独立K授权，在北京时间26日00:05一次接续；实际启动原15439／同一持久卷，核d5749d3645d22de2ce00fe1ba5c085589aebaf66与855源码／962后端输出／前端产物完全匹配后复用，不重建旧数据或重复迁移。后台预检唯一候选为0001第3轮25日安排，draft／material候选0。正常SYSTEM调度于00:07:01执行v19→20进入待判决；W通过列表弹窗登记26日判决，复用本案既有JUDGMENT精确版本，两项金额待定null，00:08:43保存v21。列表刷新、详情重进／再刷新均保留第3轮判决、26日、原文件和待确认金额，旧第1轮事实仍在。

只读断言1次推进／1次判决／1回执，其他9案核心指针不变，新案件／材料／草稿／费用0，上传0且原21/21不重置。独立双轴复核ACCEPTED C0/I0/M0；原源码／门禁证据仍匹配，本批不冒称新完整verify或全系统验收。详见[本批验证与边界](spec/v0.1/VALIDATION.md#k批最终收尾与运营试测范围)、[运营交接](operations/operations-trial-handoff.md)。

K实际75/200请求、1/2登录、原60分内收尾；W48停用，原绑定active31，临时assignment inactive26／role inactive27，Grant／未撤销会话0，R52/L12/C12/N6未启。浏览器登出、应用helper退出、端口无监听、00:12:48原数据库容器恢复停止，卷／资料保留；177账本全部checksum不变、仅public。K范围CLOSED，余量不可续用，原一次接续完成后删除。主集成目录仍D:\工作项目\品维and知产\dev_cor\.local\worktrees\reports-core-integration。

限定已测流程可供下一批运营试测准备；当前账号／环境关闭，不能直接登录。独立UAT服务器尚未租用，仍无可交付的独立网址。新轮判决后上诉／执行／归档不在K范围，其他角色、原未测页面动作、自然错误恢复和原生确认工具边界仍保留。最后仅同步完成记录／交接／快照，经文档专项后正常合并推送main，最终SHA以resume-k-git-delivery.json实际回执为准；不部署生产。下方J及更早段落为历史时点，不作为新授权或当前运行状态。

## 2026-10-25 J批收尾：运营试用补验与工具栏导航

从远端main的0de80d74继续，复用现有两案／材料；新增计划见[10月26日交付准备](superpowers/plans/2026-10-25-operations-trial-delivery.md)，运营交接见[首次试测说明](operations/operations-trial-handoff.md)。用户确认尚未租服务器，当前只有本机验收，不存在已交付的独立运营测试网址。

W SAVE-only清空并恢复法官、刷新重进通过，0003仅新增两条进展到v21；撤权／撤会话后旧草稿提交回登录，未多写。0001第3轮截止日null→26日→null、开庭地点／法官清空→原值共4次独立更正，刷新／历史正确，阶段仍待开庭v19。R外录案只读页面无可更正动作，一条格式正确的结果POST在阶段／材料检查前返回403且无业务回执。本人报表CSV实际落盘378B，8案／23客户／累计标的额1000.00／公证在办0，与只读事实一致；未知6件仍单列。

唯一产品改动把结算中心、证物管理、客户管理连续放入左侧工具栏，保留权限／路由／active／移动端关闭规则。源码候选893df778bf6cc1dbaeb6e545b2be78a5b964a32f；新JS index-DRmgpDbo.js、CSS index-Ccdq_iei.css已在真实页面核对，855输入和未变后端962输出匹配。W权限内客户入口位置与active实页通过；另两入口本批未获读取权，三项共显只由组件测试覆盖。初始命令误触发全前端3337通过后改为明确文件入口，最终AppShell 113、受影响类型／Lint／格式、check:fast通过，独立双轴ACCEPTED C0/I0/M0；不重复整套业务验收。

J实际262/500请求、5/5登录、上传0，原21/21不重置；账本仍177且全checksum一致，仅public schema。W46/R52停用，临时Grant／未撤销会话0，原绑定恢复；L12/C12/N6未启。22:57前应用／helper全部退出、原15439容器恢复停止，卷和历史保留。J范围CLOSED，不续剩余额度。恢复目录仍D:\工作项目\品维and知产\dev_cor\.local\worktrees\reports-core-integration。

独立K批已获用户批准，仅北京时间26日实际到达后：原15439／3101／5174，W仅案件部门读＋判决登记SELF，新2登录／200请求／60分钟、上传0；只允许0001第3轮正常跨日推进及1次既有材料判决，金额／诉讼费待定，无新对象／费用／迁移。尚未启动，不能写通过；缺材料或出现其他后台候选时阻塞。J结果见[最终收尾](spec/v0.1/VALIDATION.md#j批最终收尾与运营交付边界)，最终远端SHA以resume-j-git-delivery.json回执为准；本批不部署生产。

## 2026-10-25 I批收尾：四项修复与重审主流程补验完成

从388666ee继续，客户403提示MAN-CU-001、证物中文标签MAN-EV-002、二审RESULT独立表单MAN-CA-010、列表受理／开庭字段适配MAN-CA-011均已完成必要修复与相关真实页面复测。源码候选0873a1e7b2553516191aece3b82f081264c5ba27／tree0038ecb8515b125c2e6f037a7dee352f3d19da34；定向客户13、二审34、证物21、列表114按匹配源码复用，最终check:fast／格式／Spec／strict context／新构建通过，独立双轴ACCEPTED C0/I0/M0。旧架构失败及修复前RED保留，不称全仓verify或完整系统验收。详情见[本批最终收尾](spec/v0.1/VALIDATION.md#i批最终收尾与未测边界)。

W在既有0001完成唯一新发回、第3轮受理和开庭安排，刷新及L查看一致；当前待开庭v19，民再1025I号、25日及合成法庭／法官保存，旧第2轮仍撤销。0003仍二审v19，其他9案不变。实际日期到26日并恢复服务后，才能验证正常跨日补跑及新判决；不改时间、阶段或旧历史。报表CSV正例缺LEAD_READ未测，其他原未覆盖项继续保留。

本批使用294/600 API、6/6登录（用户另批L加1），原90分钟内结束；上传0、原21/21保留，schema0、迁移仍177且checksum不变。W43/R50/L12均停用，临时Grant／未撤销会话0，原绑定恢复；C/N未启。浏览器登出，应用及helper全部退出、原15439容器恢复停止、卷和资料保留。I范围已CLOSED，不续用剩余额度或旧helper。正确集成源码目录仍D:\工作项目\品维and知产\dev_cor\.local\worktrees\reports-core-integration；本批不部署生产。

收口只补非执行性文档／已核快照，完成文档专项后按独立授权正常快进并推送main；最终完整SHA及三方一致性以resume-i-git-delivery.json实际回执为准。主目录.pnpm-store/、旧stash和其他任务工作区均保留。下方I开工／历史批次不是当前运行或授权状态。

## 2026-10-25 运营试用准备继续：388666ee后的增量批次（历史开工点）

用户明确继续优化，不以关机为目标。已核本地main／GitHub main和原集成候选为388666eed1982f9cd06251b048ad390b6c659772；主目录原.pnpm-store/及旧stash保留。复用集成目录，新分支codex/operations-trial-next-20261025，接现有未测断点，不重启全量UAT。分工、完成标准及新测试授权申请见[最小增量计划](superpowers/plans/2026-10-25-operations-trial-next-batch.md)。主任务统一数据库、账号和浏览器，Luna在独立工作树仅定位／修复客户页403错误提示；Sol只读核权限及重审前置。现有G/H授权已清理；用户已批准I新批原15439、W/R/L最小范围，后补L登录1次，总6登录／600请求／90分钟、上传0。I统一起点2026-10-25T07:25:55.143Z，不重置旧账。W/R新会话已运行，L尚未启；服务因增量修复暂关闭，账号生命周期helper保留在原时限内，结束按批准范围全部收尾。

现阶段优先重审后续合法流程、低权限写入拒绝、未测证物／报表操作和已记录交互问题。SD-39现有案件域为部门读取且页面默认本人；没有CASE_READ/SELF本身不是已证Bug，不擅自扩改权限模型。当前0001旧第2轮已撤销，新重审必须经合法发回；无上传额度，不新增案或复用撤销轮绕过规则。上一批通过、收尾及Git回执保留在下面历史记录和VALIDATION中。本批客户403提示W正常／R拒绝及刷新实页通过；证物读取、选择器、全选取消、已有证书下载及报表均值刷新已补。新发现MAN-EV-002技术枚举外露、MAN-CA-010结果权限被进展权限总模板误挡，均已有最小源码候选；CA010审查发现的权限切换旧草稿P2已修，尚待最新组合门禁／构建与原W页面复测。main仍388666ee，不把源码检查当页面通过。

## 2026-10-25 Resume G/H：必要门禁与断点验收完成，环境已关闭

固定候选1dd6fcbbde1247b13fcf471cd05af27943d94002（tree d121373b3d15fbc3cc3a5f281d571ea24e9915b2）完整verify exit0：工具139、前端3319、后端2898全部通过；177后真实PG专项1/1通过。旧公证迁移测试的受管绑定遗漏已纠正，旧失败保留为历史；本次未重复部署迁移、清库或修改业务数据制造通过。原3＋专项2个owned schema均已精确清理，账本仍177且checksum未变。

真实浏览器完成R空Grant拒绝、部门只读／无报表金额及导出对照，W正常案撤销改判、原步骤保存进展并刷新重进、二审受理清空与恢复，外录案撤销发回和相邻进展保存。G额度300请求用尽时立即收尾；用户另批独立H尾验，使用40/150请求、1/1登录，完成外录保存刷新及可空字段清空后刷新重进。两案现均二审：0003 v19、0001 v16，外录空子轮已撤销，其他8案不变。MAN-CA-007/008相关复测通过；MAN-CA-009复用此前L真实页面通过证据，未重复上传。详见[最终验证与未测边界](spec/v0.1/VALIDATION.md#2026-10-25-resume-gh最终门禁与断点验收收尾)。

G/H新授权全部结束：W41/R47/L10/N6/C12均停用，临时Grant0、未撤销会话0、原绑定恢复；浏览器登出，3101/5174服务无监听，原15439容器已恢复停止，持久卷和历史保留。上传本轮0、原21/21不重置。不能直接登录测试，后续需重新批准最小启用范围。覆盖清单保留历史，不代表全系统完成；SELF读取能力、旧原生确认工具问题和其他未测分支不标通过。

独立审查Spec／质量ACCEPTED，C0/I0/M0。源码相对8ceb1e1d不变；当前仅补写非执行性收尾记录及已核快照，按项目例外完成文档专项检查后，执行用户已授权的正常快进／推送main，并以最终Git回执核对完整SHA。不强推、不覆盖其他窗口修改、不部署生产。主目录原.pnpm-store/及旧stash保留。以下G/F段落均是历史检查点，不是最新账号、门禁或未测结论。

## 2026-10-25 Resume G：23f80d7b恢复并获新最小测试授权（历史开工点）

现场验收分支23f80d7bee3d43ce4561cd8582ae663f6f964440干净，远端备份一致；本地/远端main仍64251f4a，原.pnpm-store/保留。离线strict context、Spec、177纯边界1/1及855份源码/产物hash核对通过，相对已测源码8ceb1e1d仅非执行文档/快照变化。旧verify确已exit1：CORE-NT-006缺受管测试库绑定，在连接前失败，不是已证明的产品断言失败；最终组合完整verify及177后最新helper专项此前均未执行，不能写整体通过。

用户本轮已批准[新的最小测试范围](superpowers/plans/2026-10-25-ca008-final-acceptance-minimum.md)，与已撤销旧授权分账：只启动原15439持久卷容器、最多5个owned schema（旧3+CA008后置2，同时最多2）；W仅部门读+3项SELF（二审进展保存/结果撤销/受理更正），R空Grant→仅部门读；不启L/C/N、不改口令。新会话4次登录/300请求/60分钟、上传0（旧21/21保留），只复用0003/0001；结束撤本批权限/会话、恢复绑定、停应用并将本次启动的DB容器恢复停止，卷和资料保留。当前仅启动原DB，账号尚未启用。Git正常合并/推送main已由用户独立授权；必要门禁/相关页面验收通过前不集成，不强推或部署生产。

先固定候选完成一次最终verify（含旧3schema），再运行177后CA008专项2schema；通过后从R负例/只读和两案撤销、进展、更正断点继续。客户经理、L已通过改判/复选/下载等不重测。下面Resume F为历史收尾，不能用于恢复旧会话或旧额度。

## 2026-10-25 MAN-CA-008续验本批已收尾，剩余项待授权

现场main64251f4a、验收分支c024e981且干净，原.pnpm-store/保留；当前在原codex/manual-uat-post-ui-20261025分支继续。c024已有日期读取修复，不含正常来源二审进展数据库守卫修复。新增177迁移仅将原外录同源条件限定到本案同部门确有外录来源时执行，其余守卫文本/触发器不变，旧迁移不改。

用户已批准[本轮最小范围](superpowers/plans/2026-10-25-ca008-manual-acceptance-resume.md)。177已正常部署，账本177条成功且checksum逐项一致；迁移前后案件状态/版本/指针及二审进展/回执数不变。W预检发现清单误列CASE_READ/SELF（实际目录仅DEPARTMENT），保护检查拒绝，未启用W或写入无效授权；R也未启用。L按批准原绑定启用，正常新登录，保存0003进展、刷新/重进、清空刷新成功；随后L完成改判并刷新，0003现执行准备v17、2条进展历史、1条CHANGE；改判200.01/已缴费0.00持久保存。总上传已21/21，唯一补充PDF已在本案，禁止重传。

原176上的聚焦PG专项exit0（1/1，12.8s），独立Sol审查ACCEPTED；DO来源条件专项不冒称完整保存事务。初次verify有139工具、3313前端、2897后端通过，旧公证迁移测试因缺受管绑定在连接前失败1项，build:prepared另行exit0，不写成全门禁通过。等待集中补充授权：旧测试3个owned schema＋177后CA008重跑2个（合计5，任意时刻最多2）；W部门读取＋5项SELF写、R无案件权限→部门只读。之前两个不完整数量问题由最新合并问题替代，未获批不执行依赖部分。

真实页面新发现MAN-CA-009：二审上传文书取消勾选后候选也消失，刷新不能选回未登记的既有文书。组件局部修复将候选/选择分离，并提供受权限及本案精确版本过滤的“选择已有裁判文书”入口；补读列表/上传互斥及权限修订清草稿反例，29项组件测试、独立复核和L真实页面复选/改判/刷新/精确下载均通过。服务已关闭、浏览器登出，L停用rev10/binding停用v10，W37/R44未启用、Grant0/session0；累计64请求/1登录，90分钟和上传21不重置。完整门禁与必要相邻验收未完成，先正常推送已审任务分支留档，main不伪称已合并。详细中途证据见VALIDATION最新Resume F节，不预写未测项通过。

## 2026-10-25 UI已同步main，恢复C/E批人工验收及收尾

UI交付64251f4a6c39e9d87df91ba770bd98317b3f716e已从codex/operations-ui-efficiency正常快进到本地主目录main并推送GitHub main；三者提交一致。未强推、重置、整仓暂存或部署。主目录原未跟踪.pnpm-store/和已有stash保留。下方“仅本地”是此前检查点，不代表本次同步结果。

本批先在该提交重新编译后端与前端，核对855份源码输入、页面实际JS DAxSkGv4/CSS Cx6ghnr8及隔离绑定15439，再通过可见真实浏览器操作。随后发现判决资料更正与二审日期校验不一致，新增本地修复922fbba3d5ff4b39add4a668d0554665cbf1d805、629b7dac4b1c3349c9056592de339b3d64b9519c，位于codex/manual-uat-post-ui-20261025，尚未合并/推送。这两项后端增量不属于已推送UI交付；受理原步骤复测通过，正常来源进展仍受下述独立数据库缺陷阻塞，不能标整体修复完成。最终验收运行revision manual-resume-e-20261025-second-dates：后端重建，前端未变且输入/产物hash核对后复用。

22条新增/明确化记录已追加既有coverage.csv：14通过、3次失败、1阻塞、4未测试；这是本批操作记录，含修复前RED，不是22个互不重复功能，也不计算全系统通过率。正常主案0003完成判决零元/待定、独立更正、执行准备选择及撤销、双方上诉、二审受理，现SECOND_INSTANCE v14；二审进展仍0条。既有外录案0001完成未知金额判决、被告单方上诉、二审进展、维持原判、撤销维持、发回重审并刷新，现WAITING_FORMAL_ACCEPTANCE v13/第2轮；原轮事实保留。没有新增案件、账号或费用；必要文件上传由17/20到20/20，预算用尽。已通过客户经理等未重跑。

MAN-CA-007/P2：二审受理及进展服务读取原判决日期，忽略独立有效更正。4个新增反例在旧代码失败；两文件合计54项定向测试、check:fast、格式及后端构建通过。受理日期24原步骤页面复测成功；进展复测被MAN-CA-008阻塞，不冒充通过。MAN-CA-008/P1：check_case_second_instance_final在正常来源进展分支无条件要求外部转入的choice/judgment来源，真实保存返回500/23514；只读确认事务回滚、主案version14、进展/回执均0。真实外录分支成功不能代替正常来源通过。此缺陷需独立的前向迁移、正常/外部来源反例及数据库审查，本批未改旧迁移或执行新迁移。判决/二审低权限、改判、进展清空、发回撤销及其余原未测项继续保留；原生确认工具阻塞仍未解决。

用户选择“按原约定收尾，结束时关闭”。已退出页面登录、恢复视口、停用W37、恢复原binding active21，temporary role/assignment inactive16，Grant0/session0；R44/L8/N6/C12均停用，外部绑定保持停用。服务/helper退出，3101/5174/5175无监听；15439及175/176账本保留，无迁移/清库。收尾快照resume-e-after-close-20261025.json；业务事实resume-e-final-business-facts.json；明细resume-e-uat-results.json、coverage.csv及[本批验证记录](spec/v0.1/VALIDATION.md#2026-10-25-main同步恢复ce批判决与二审人工验收)。证据目录仍为.local/manual-acceptance-90708add-20261023。

下次恢复先核对HEAD/差异、运行时、隔离绑定及账号当前版本；旧W启用helper的35/19/14常量已过期，不能照搬。按最新源码重新构建并核对实际运行版本；当前只有read-only快照helper可直接复用。不重复建案或上传，20份材料额度已满；normal主案进展从MAN-CA-008阻塞点继续，外录案从第2轮真实受理条件继续，不修改时间或跳阶段。

## 2026-10-25 九类UI改造完成，业务验收继续待办

修改前归档ba487d0f601515dbb6bc88f51abbaf8385ace363已正常合并/推送main，远端备份codex/pre-ui-efficiency-20261024一致，原有改动全部保留。新UI位于codex/operations-ui-efficiency，产品提交f8abfa18e5f60af4e69b8ab037545337f8ba585f及d30ad2100abf70630f12bd1163cbfe64a5e0bd77，仅本地、未推送/部署。正确源码目录D:\工作项目\品维and知产\dev_cor\.local\worktrees\reports-core-integration。

MAN-UI-001至009已按本轮观察范围修复：按需组件样式/弹窗、宽工作区/分栏/按钮层级、中文业务名称/简短提示、筛选收纳、权限检索、文件用途/版本去重及客户同页抽屉。安全确认、未知/零元、权限、版本和最小PATCH不改；保存未决禁止关闭。真实观察25处及1024桌面，集中修正残留后只复查受影响处；完整UAT未完成。详见[最新UI复查](spec/v0.1/VALIDATION.md#2026-10-25-九类ui改造与真实页面复查)。

最终check:fast、定向测试、受影响格式及前端构建通过，两批独立集成审查ACCEPTED。revision ui-efficiency-final-20261025，manifest build-ui-efficiency-final-20261025.json，352前端输入hash核实，实际JS DAxSkGv4/CSS Cx6ghnr8。后端无改动、输出hash核实后复用；未重跑整套UAT或迁移，浏览器error/warn为空。证据仍在.local/manual-acceptance-90708add-20261023。

真实25日后，原24日开庭的CA20261023-0001/0003由正常后台任务00:05:29进入WAITING_JUDGMENT v7/v10；没有改时间/stage或登记判决/二审。后续按实际阶段接续。原生脏确认/移除等工具阻塞保留；低权限和外部角色、本页新建实际保存及后续业务本批未重验。

本批业务新增0，无上传/导出/删除；经理临时改值后通过页面恢复空值。已登出/恢复视口；W disabled35、原binding active19、temporary role/assignment inactive14、Grant0/session0；R44/L8/N6/C12仍停用。3101/5174/5175无监听，helper退出；15439和175/176保留。原W helper常量过期，下次按现场校准后再启用。回执ui-final-after-20261025.json、ui-fix-w-close.json。

## 2026-10-24 UI改造前归档与实施边界

用户授权先将当前成果提交、正常合并和推送留档，再修MAN-UI-001至009。归档候选为90708add加原42份tracked修改和fee-launch.spec.ts；产品源码尚未做UI改造。14个直接前端文件426项、2个后端文件12项及check:fast通过；只读审查ACCEPTED，无产品阻塞，修正两处过期完成态文字。已知UI缺陷、原生确认工具问题和未完成UAT均保留，不把归档称验收通过。

旧快照124项漂移已核对：90项涉及此前已提交变更，34项仅为本批待归档变化，无无法解释项；核对记录pre-ui-archive-context-audit.json。本次刷新仅记录已经检查的实际源码，不回退或覆盖任何差异。未启动服务、改账号或迁移数据库。归档远端成功后才开始UI源码修改。

UI实施保持业务字段、接口、权限、金额未知语义、日期条件和安全确认；先补齐按需组件样式，再统一宽布局、分栏和操作层级，清理技术文字，减少日常编辑／新建跳转。沿用原工作树与合成数据，修后真实页面复查；不以组件测试替代页面证据。

## 2026-10-24 真实页面UI审查完成（未修改界面）

按用户要求，通过真实浏览器正常登录W，逐页点击、展开、滚动及打开／取消未改动表单，查看25处内部页面、页签与弹层，另查看登录页。主要视口1440×900，另保留初始窄屏客户截图。发现MAN-UI-001至009，详见[真实页面UI审查](spec/v0.1/VALIDATION.md#2026-10-24-真实页面ui审查)。优先问题是缺少Element Plus组件样式：新增费用弹窗透明、static定位且铺到屏幕左上方；运行样式表中el-dialog规则0。其次为英文状态／技术说明外露、表单宽度不一致、按钮与字段层次混乱、筛选和说明过密。案件列表既有抽屉办理应保留，不能把所有页面跳转都机械改为弹窗。

复用已核验的manual-resume-b-20261024构建；相对build-current的sourceDrift只有此前专项新增取消反例的SettlementPages.spec.ts，没有被审产品源码漂移。没有产品修改、重新构建、业务表单提交、迁移、上传或造数；此前功能验收结论不变。本批只记录UI问题，未把观察界面计为业务流程通过。

已正常登出、恢复浏览器临时视口，W停用rev33、原binding active v17、temporary assignment和role均inactive v12，Grant0、未撤销会话0；其他批准账号维持停用。3101／5174／5175无监听，服务及账号helper已退出。部门案件阶段、版本与开庭日期和检查前一致。最终回执ui-review-final-receipt-20261024.json。未提交或推送；原42份tracked修改和1份untracked文件保留。旧费用确认事件归因仍阻塞，本次没有重删或处理原生确认框。

## 2026-10-24 费用确认框专项排查（未恢复业务验收）

只读核对发现：实际源码及此前运行构建均在原生confirm返回false时立即退出，随后才创建pending请求并调用费用删除接口；该次已显示原生确认文案，不能用未知请求重试分支解释。新增单行／批量取消组件反例共2项，与原相邻移除测试合计4项通过；取消不调用API、不写待重试请求、再次点击仍确认。仅增加测试，未改产品逻辑；不替代真实页面取消验收。

无业务依赖的127.0.0.1:5175隔离诊断页复现确认框出现后读取事件／页面状态均在Emulation.setFocusEmulationEnabled超时。旧业务页保留事件返回truncated=true且无确认事件，无法追溯旧框关闭来源。工具阻塞已复现，但“工具自动确认旧删除”尚无直接证据。用户在隔离诊断期间说“我点击了确认”，与旧事件“没有点击”的回执分开保留；已请求澄清所指，未据此改写旧结论。原费用确认项继续阻塞；不重删、不恢复费用、不修改确认逻辑。

隔离诊断标签与5175服务已关闭；业务3101/5174未启动，账号未操作。详细证据见VALIDATION的“费用确认框专项排查”及原证据目录中的confirm-diagnostic-investigation-20261024.json、confirm-old-tab-buffered-events-20261024.json、confirm-cancel-component-test-20261024.log。后续先核清用户回执指向及可用的确认框处理途径，再继续依赖确认框的验收。

## 2026-10-24 最终收尾检查点（Resume B）

本批真实页面工作已收尾，整体UAT仍未完成。最终回执`resume-b-final-receipt-20261024.json`记录时间2026-10-24T13:53:34.700Z，HEAD `90708adda34247f8299b713e8b1f601f0a28cc6a`，37份源码输入hash与构建一致、sourceDrift为空；42个tracked修改和1个untracked `backend/src/modules/settlements/fee-launch.spec.ts`均保留，未提交或推送。没有本轮产品代码改动。

最终账号状态：W disabled rev31、原binding active v15、temporary assignment inactive v10、Grant0、session0；R44、L8、N6、C12均disabled，C/N/L外部binding仍inactive。浏览器已登出（`resume-b-browser-logged-out.txt`）。3101/5174 application listeners为空；backend helper PID41060与frontend PID20756均已不存在。服务先返回`SERVICES_CLOSED`，再以Ctrl-C结束残留事件循环；authhelper也已退出。只读关闭快照见`resume-b-close-snapshot-20261024.json/.log`及`w-b-flow-close.json`。

本批新增并核对的窄范围UI结果见[当前结果索引](spec/v0.1/VALIDATION.md#本轮当前结果索引2026-10-24)和各RUN：证物进展多选/并集/清除及单条所选CSV；健康页正常状态与重新检查；既有商标证明v3/v4当前和历史版本；既有协议附件v3/v4当前和历史版本；CA21-0001两条执行补交历史E1/E2分别下载。客户及律师账单链接、费用行案件链接、费用类型筛选等也已按对应RUN完成。本批增加商标证明和协议附件上传各1次，server材料17/20；权利资产2/2、协议1/1、CSV本地选择5次。费用一条2.34元记录已软删除但历史保留，当前活动3条、历史总4条；预算不返还。确认框处理来源不明的费用移除交互继续保留为阻塞；其他native-confirm动作未因本批完成而外推通过。

用户回执补充：用户明确表示没有点击约21:21的2.34元费用移除确认框。工具调用记录也没有执行accept或dismiss；因此排除“用户手动确认”的解释，确认完成的来源及原因仍未查明。该项继续阻塞，不记取消通过或认定产品缺陷。本次只补充证据，不恢复账号、服务或页面操作；证据`resume-b-fee-confirm-human-reply.json`。

当前数据库15439/dev_cor_test，成功账本175/176。主案6207仍WAIT_HEARING v9、开庭日2026-10-24；03d案件仍WAIT_HEARING、开庭日2026-10-24。判决、二审及真实日期推进尚未测试。

下一次继续时先只读核验HEAD、dirty tree、数据库和账号/绑定版本、Node/pnpm、服务与材料/到期开庭候选。`resume-b-w-flow.mjs`按旧baseline29编写，不能直接运行；需核对live W rev31、role、assignment10及原binding15。现有`services-only.mjs`的三小时lookahead可能在10月25日前提前命中这两条潜在开庭候选，但这不表示日期前置已满足。真实日期到10月25日后，先只读核验恰为主案6207和03d两案及各自实际日期，再最小调整guard，使其只接纳这两条合法候选；其他draft/material候选必须仍为0。不得盲目绕过guard。按正常应用流程推进，不改系统时间、不直接修改数据库stage。完整UAT与跨企业/跨公证处隔离仍未完成。

## 历史暂停检查点（2026-10-24，CA-006页面复测完成）

本批按用户要求暂停。最终暂停回执`pause-final-receipt-20261024.json`生成于2026-10-24T08:04:45.8749818Z：HEAD为`90708adda34247f8299b713e8b1f601f0a28cc6a`，sourceMatchesBuild=true、sourceDrift=[]；42个tracked文件修改、1个untracked文件`backend/src/modules/settlements/fee-launch.spec.ts`；applicationListeners=[]，所有测试账号已停用，临时Grant和未撤销会话均为0；代码未提交、未推送。Git状态另见`pause-git-status-20261024.txt`。

最终候选revision`manual-resume-20261024-hearing-notice`，manifest`build-hearing-notice-20261024.json`。frontend build exit0，index SHA256`f2ea46f98a75be38d98375e826d0658f2b43ffe405be7b96db5c3743ff39d916`、JS`gDCEx-dt`、CSS`CQOm-QR-`；37份源码/Spec输入hash。backend fee/notary输出沿fee-zero候选未变并已核对。浏览器runtime和实际script一致，见`browser-observed-hearing-notice-build.json`。MAN-CA-006最小文案“开庭命令已受理。”的定向Spec 25项、类型、Lint、格式检查通过；L原`CA20261023-0001`路径上保存、清除、恢复和刷新均已实测通过。旧失败保留；此页面证据不外推W的注入UI路径。

本批其余已验项目和边界见[当前结果索引](spec/v0.1/VALIDATION.md#本轮当前结果索引2026-10-24)。受理通知书补传仍在`CA20261023-0001`，材料15/20，CSV本地文件选择5次。用户协助保存的通知PDF为650B且SHA与原件一致。费用现4条：原2笔人工2.34/1.11、原自动公证1.23，以及新增自动样品0.00；1.23已发起，0.00仍未发起。其余此前预算和测试数据沿VALIDATION中最近RUN记录。

暂停现场核验：W账号disabled rev29，C disabled rev12，N disabled rev6，L disabled rev8，R保持disabled rev44；原W/R bindings active 13/5，外部C/N/L bindings inactive 12/6/8，临时Grant总数0，会话总数0。数据库15439保留175/176成功账本，主案仍WAIT_HEARING v9／hearing24。服务16520关闭，3101/5174无监听，后台helper正常退出；Edge已logout。只读快照为`pause-snapshot-20261024.json/.log`，账号回执为`w-flow-close.json`、`cn-flow-close.json`、`lawyer-flow-close.json`，浏览器状态为`pause-20261024-browser-logged-out.txt`。

下一次继续前重新核实HEAD、差异、绑定数据库、Node/pnpm runtime、服务状态和到期开庭候选；旧resume helper中的账号版本常量已过期，不能直接复用。不得在暂停状态下启动服务、恢复账号或推进业务数据。主案判决、二审和跨日推进仍未测试。

## 历史检查点（2026-10-24零元费用稳定候选与页面复测）

稳定候选 revision manual-resume-20261024-fee-zero，HEAD 90708add，40份tracked修改+1份untracked新fee-launch.spec；35份源码/Spec输入hash。新测试无用import导致首轮checkfast lint失败，已移除且无业务断言变化；对应文件lint/Prettier通过，既有5项断言测试结果可复用。context/spec exit 0，backend build:prepared和frontend bundle exit 0；全checkfast重跑结果尚未确认。root review完成。manifest build-fee-zero-20261024.json；frontend index SHA256 2793df1f88a9a00d438e683938ad336fce21b02d42875b0efbe96555d94f62b7，JS BC6UOx6_、CSS CQOm-QR-；backend fee output SHA256 8be956f5ad4d0752bec02b0c8f491eae530a4c252d13ebb05b0acce4f7abd185。浏览器runtime和实际script已核。服务27429 PID35756／FE39492于2026-10-24T07:33:04.267Z启动，后台候选0；绑定15439未变，W28/C11/N5/L7 active、R44 disabled。

零元全选后批量按钮禁用并显示规则提示；单行发起Option禁用；刷新后零元行仍未发起。混选零元+原自动公证1.23后按钮enabled，点击弹出原生confirm。插件点击超时，getJsDialog确认原生confirm存在；root已请用户确认“零元跳过”并点击确定。混选提交尚未完成，不能记录为通过。用户保存公证导出CSV仍待回执。以上为窄范围验收，不表示所有零元发起路径均完成。

## 历史检查点（2026-10-24零元发起实现与公证CSV导出，页面复测前）

MAN-FE-001规则已获批，定向实现和测试完成：FeeService批量LAUNCH仅发起金额>0；单行update拒绝0元；发起CAS要求金额>0。费用中心全0选择集禁用并提示、单行发起Option禁用、混选说明会跳过零元。原body/key语义保持。backend fee-launch.spec 5/5，SettlementPages 21/21，4个直接文件格式检查通过，root diff review无阻塞。集成门禁/checkfast和新build仍在运行，尚无真实页面复测结果；73367旧服务已停止。MAN-FE-001不倒推为规则澄清前的历史缺陷。

公证处导出真实预览全部4条后确认下载。待保存CSV为1458B，SHA256 EFB20D5B894C78B08FD6FF599BFE299EFA21A24966F3FD3F8B04C6FCA9E3AE1C；20列与Demo一致。NT22-002样品0.00、其余三费空；NT23-001公证费1.23、其他费空；NT22-001和NT24-001未知金额为空，且无证书/出证日期。浏览器文件仍为crdownload，已请求用户保存；当前只确认预览和文件内容，不称正式保存通过。多行物流未测。

## 历史检查点（2026-10-24零元发起规则与NT001不侵权分支）

用户已正式确认SD-26零元费用发起行为：费用记录保留，单笔零元不得发起或经单行状态入口标记已发起；批量发起跳过零元项；选中项全为零元时阻止并提示。MAN-FE-001从待澄清进入实施阶段，不倒推为既有bug。源码Agent正在修FeeService批量与单行状态入口、FeeCenterPanel和直接spec；代码、测试、门禁及真实页面复测未完成，规则已写入fees Spec和Decision。先前零元行按钮enabled的RUN保留为规则澄清前历史。

复用既有线索C（bfee8dd1…／LD20261024-003），W单项推送、C确认侵权后，W移交现有RP001，取证样品PENDING、公司/单号NONE。生成新公证事项1eb6b48b-be76-432a-9cd6-dab02931763a／NT20261024-001；W上传既有PNG #14并开箱，C提交NO_INFRINGEMENT后页面显示归档、审核人RP001合成客户、时间2026-10-24 15:20:36及合成原因，普通页面无撤回表单。新证据已核：C端硬刷新后结论/原因/审核人/时间保留，审核队列0条；N已出证队列不含NT22-001/NT24-001无证归档，N直访同一公证处的无证NT22-001被拒。lead-C不侵权分支后验现已通过；不扩展为跨公证处隔离证明。此分支未增加线索、账号、人工/已知费用或退款source。线索4/6、案件2/3、公证2/3、server材料14/20、CSV本地选择5次；费用现4行（原3条：人工2.34/1.11及自动公证1.23，另加自动样品0.00一条），没有新增known费用。旧MAN-FE-001零元选择观察仍只作为规则澄清前事实，原流程预算保持。

## 历史检查点（2026-10-24 NT002审核出证与零元费用核对）

NT002公证闭环已完成到证书归档；原MAN-NT-003读取失败保留，金额线修复候选上的读取通过另列。C对NT002审核时未选结论被拒；选“不侵权”但原因空白被native required拦截；改“确认侵权”提交成功，硬刷新后审核人C、时间15:00:33和下一步运营决定均保留。不侵权结论成功归档未测试。W决定是否出证时未选direction被拒，选择出证后状态WAIT_CERT。N证书表单沿用样品KNOWN 0.00且不可改，其他三项费用保留PENDING；填写证书TEST-MAN1024-零样品001、日期24并上传既有纯合成650B PDF，未勾选提交disabled、勾选后启用，正常确认后出证归档。队列待出证为空，已出证2项（主案与本案）；详情证书/日期/文件正确，硬刷新一致。新案CA20261024-0003，case ID 911dd00d-389a-40d5-ac97-d94eb4b0ba3e，PENDING_MATCH；来源NT002、原负责人R及同客户/权利主体信息保留，W mine仍8符合R负责范围，未判为缺陷。

W费用中心现4行：新增的唯一自动样品费为支出0.00、未发起、日期24、NT002店铺并关联CA20261024-0003；总支出3.57、收入1.11、待付0、已发起0。其他三项待确认费用仍为PENDING，没有按0造费用行。额外自动费授权1/1已用；原费用额度3/3由2笔人工费用2.34和1.11、1笔自动公证费1.23组成；本轮另新增1笔自动样品费0.00，四行中没有其他新增已知费用。仅选择0元费用时批量发起按钮enabled，随后取消选择，未提交。零元是否允许本地标记发起的规则待业务答复，记MAN-FE-001待澄清，不据按钮可用判产品bug或通过。

当前业务预算：案件2/3（新增CA20261024-0003）；server材料上传12/20；本地CSV选择5次；线索4/6；新公证事项1/3。N已退出，W重新登录。账号W28/C11/N5/L7 active、R44 disabled；服务73367 PID39376／FE31208，3101/5174监听，后台候选0。NT002新案财务页显示样品KNOWN 0.00、其他公证/调查/披露费用PENDING；诉状/判决/结案未登记，结算基数/金额/余额待定，已发起0.00且无发起记录，零与未知区分正确。费用中心选择唯一零元行时发起按钮enabled，取消选择、未提交；MAN-FE-001待业务澄清。随后复用既有NT001完成sample PENDING取证、W运营开箱与审核、不出证后KEEP归档；原费用3条加额外零元自动费用1条保持不变，无新增known费用或退款source。归档详情保留原因、W操作人、KEEP方式、退款/运费不适用、样品待定、无证书和无关联案件。更正原因textarea仍enabled，但更正提交入口不存在；仅记界面建议。当前复用既有线索C计划走不侵权公证分支，尚未创建或操作。详见最新VALIDATION RUN与ignored coverage.csv。

## 历史检查点（2026-10-24公证金额线修复与开箱复测）

候选 manual-resume-20261024-notary-money-wire，36份tracked修改未提交／未推送。MAN-NT-003后端以Decimal.toFixed(2)序列化金额；真实Prisma.Decimal 0.00/12.30先RED后GREEN，backend 7/7；前端API严格保留两位金额并验证NONE/null共12/12。前端兼容绕过已精确撤销，无diff。root review完成；check:fast、backend build:prepared、frontend bundle均exit 0。日志 check-fast-notary-money-wire-20261024.log、build-notary-money-wire-backend-20261024.log、build-notary-money-wire-frontend-20261024.log。manifest build-notary-money-wire-20261024.json；revision同名，JS/CSS仍为B9ir0XyM/CUGf3gro、frontend index SHA256 8670ee95ad2f4c3f998a5018e8e6bd1679f9aa7a24233f1cd4f37f47d7e6f057；backend service输出SHA256 46be2e8fc68ca842115d7ea27491f81bec057b86450598454f3eb2958bccee14。浏览器runtime已核，服务73367 PID39376、FE31208运行，3101/5174监听，后台候选0；W28/C11/N5/L7 active、R44 disabled。

MAN-NT-003旧失败保留；新构建下N仅绑定RP001，重新读取NT002开箱表单和事项详情均成功，硬刷新详情仍成功。N随后上传一份既有4607B合成PNG；未勾选时提交disabled，勾选后恢复。填写合成寄件人和地址、电话留空后提交开箱成功，进入UNBOX_REVIEW；刷新后照片1份、电话未登记、无再次提交按钮。server材料上传11/20。N已正常退出，C正在正常登录进行后续审核；尚未客户审核、出证、新case或新增feeRecord。获批自动来源零元费用仅完成notary事项登记，费用行须待出证后在费用中心确认。详细证据与旧失败历史见最新VALIDATION RUN及ignored coverage.csv。

## 历史检查点（2026-10-24 lead-uat候选及线索UI复测）

当前候选`manual-resume-20261024-lead-uat`，33份tracked修改未提交／未推送。root已review四项窄diff；`check:fast`和frontend `build:bundle`均exit 0。manifest `build-lead-uat-20261024.json`；index SHA256 `8670ee95ad2f4c3f998a5018e8e6bd1679f9aa7a24233f1cd4f37f47d7e6f057`，JS `B9ir0XyM`、CSS `CUGf3gro`，29份frontend输入hash已核；backend entry `95d9…`不变。浏览器runtime和实际script与manifest一致。服务51855 PID6416／FE37208运行，3101/5174监听，后台候选0；W28/C11/N5/L7 active、R44 disabled。启动后首个非TTY进程因stdin EOF自行关闭已处理，非产品故障。

W对A/B两条WAITING_PUSH线索查看同客户2条批量推送预览后取消，二者仍WAITING_PUSH且选中数2；重开后批量推送成功，进入WAITING_REVIEW，侧栏待推送0／待审核2即时更新。C看到待审核2条，先确认A，刷新后客户记录保留，pending仅剩B；随后确认B，pending显示“暂无待审核线索”，processed表A/B均“已确认侵权”，既有main等已进入公证的数据保留。W随后对A/B批量执行不取证：逐条原因必填且拒绝纯空格，整体确认未勾选时禁用；取消后两条仍待确认，重开时原因和确认状态清空。重新填写独立原因并确认后一次提交成功，无需刷新，侧栏待确认0／已归档2；硬刷新后A仍归档，A/B详情各自保留原因和C确认记录，归档时间14:27:53、v4。旧构建中的MAN-LD-003历史错标及MAN-LD-005撤回入口误显失败保留为历史；新构建中运营端和C端不取证历史均正确，列表A/B撤回入口为0。C端刷新后仍显示“不取证并归档”、W姓名、各自原因/时间及正确历史类型，旧客户审核记录保留。未触发review或撤回确认。无现存NO_INFRINGEMENT归档行，撤回正例真实UI未测；单独归档分支未测。

原RUN-LD-006／008的空单价与侧栏陈旧失败保留为历史；新候选已复测修复通过。原MAN-LD-003失败仍保留，运营端和客户端历史映射本轮均通过。MAN-LD-005撤回入口误显修复后，NO_EVIDENCE运营列表真实复测通过；无NO_INFRINGEMENT现有行，正例真实UI未测。MAN-LD-004导航文案待核：processed页breadcrumb为“待审核线索”，h1为“已处理线索”；尚未核Spec，不据此判定产品缺陷或擅自改名。MAN-LD-001空价CSV预览三行全无效且取消未导入；-0.01、1.001单价和-1销量均无效不可选。空主体行有效符合合同的唯一主体默认规则。单独显式0/0.00行CSV新增C `bfee8dd1-44cd-4be8-85b2-382fa2c3020a`／LD20261024-003，WAITING_PUSH；无需刷新列表3、待推1、归档2，刷新后保持。线索预算4/6；server材料上传10/20，CSV本地文件选择累计5次。A店名搜索1条、NONE空态、清除恢复3条；归档筛选2条且不显示撤回入口。待推送筛选显示C一条，证据`lead-waiting-push-filter-one-c.txt`。主客户协议历史显示v1/v2两版但均无附件；权利资产页显示合成商标v2及2条历史，当前无已登记证明。案件6207当前费用凭证由用户协助保存后核对为650B且SHA与原纯合成PDF一致；工具download事件超时保留，未验证历史版本下载。未写入费用或新增上传，材料上传仍10/20。案件6207文件页核对五份材料的原案来源与精确版本，未下载；立案/受理材料补录表单显示已有日期23日、案号更2号及3类可后补项，取消后案件仍WAITING_HEARING，未新增上传。NT20261022-002获批0.00样品费后已完成取证登记并刷新核对，进入待开箱；自动来源费用行尚未在全局费用中心核实。N正常登录后可见NT002待开箱，但开箱drawer与详情GET均失败，重载一次仍失败；N未上传或POST。W同记录仍可读；console无相关应用错误，MAN-NT-003 P2根因待定位，不判为权限或数据问题。N已正常退出，W重新登录检查费用中心后自动来源费用行仍未确认；server材料上传仍10/20。NT002新案财务页显示样品KNOWN 0.00、其他公证/调查/披露费用PENDING；诉状/判决/结案未登记，结算基数/金额/余额待定，已发起0.00且无发起记录，零与未知区分正确。费用中心选择唯一零元行时发起按钮enabled，取消选择、未提交；MAN-FE-001待业务澄清。随后复用既有NT001完成sample PENDING取证、W运营开箱与审核、不出证后KEEP归档；原费用3条加额外零元自动费用1条保持不变，无新增known费用或退款source。归档详情保留原因、W操作人、KEEP方式、退款/运费不适用、样品待定、无证书和无关联案件。更正原因textarea仍enabled，但更正提交入口不存在；仅记界面建议。当前复用既有线索C计划走不侵权公证分支，尚未创建或操作。详见最新VALIDATION RUN与ignored coverage.csv。

## 历史检查点（2026-10-24空价规则答复前、批量推送前）

沿用`manual-resume-20261024-group-receipt`构建，服务已关闭，待新候选构建与页面复测，W28/C11/N5/L7 active、R44 disabled；本轮没有变更权限、服务或账号revision。33份tracked修改未提交／未推送。

原空数值版CSV（2有效+1缺店名无效）在预览中把空单价显示为0，随后取消、未导入。MAN-LD-001是规则与实现冲突：当前导入合同将空白默认成0，但用户要求未知金额不能按0；建议拒绝空价的异步问题尚未收到答复，未改代码。该业务判断阻塞，不据当前显示判定规则通过。

随后选择真实已知0/0.00单价CSV，预览2有效+1无效，缺店名行不可选。确认所选线索后实际直接提交成功两条：A `cbd45dc3-c83d-4317-9951-74f473bea01a`／LD-20261024-001，B `59f4caeb-1d26-4a53-94fd-926cc7ff8e03`／LD-20261024-002，均为WAITING_PUSH。导入后侧栏计数仍为0，硬刷新后列表和侧栏显示2；MAN-LD-002 P2失败未修复。线索预算3/6（既有main 1条加本轮2条）。尚未批量推送、客户确认或不取证。CSV通过本地文件选择和解析，不是server材料上传；材料上传额度仍10/20。本轮没有新增批量动作。证据与RUN见VALIDATION和ignored `coverage.csv`。

## 历史检查点（2026-10-24 CSV导入前：客户C日历与空预览）

沿用`manual-resume-20261024-group-receipt`构建和服务：服务79258、FE3184；W28/C11/N5/L7 active、R44 disabled，账号revision未变。26份tracked修改仍未提交／未推送。客户C已正常退出，W已正常重新登录。

C在`/client/calendar`当月显示2条合法开庭事件；30天待办1、开庭总数2。协议到期无查看权限，缴费和重要节点未接入。20日事件进入CA20261022-0001，已归档且本企业已推送，可读known 0.00标的额、历史材料和邮寄记录；24日事件进入CA20261023-0003，待开庭、标的1000、本企业已确认材料。两条事件的本企业归属与跳转正确；当前没有额外企业事件数据，因此未验证跨企业事件排除。

线索列表原0条时打开CSV导入空预览并取消，返回原0条列表；没有选择、上传或输入文件，也没有新增线索。已批准额度内的2条有效+1条无效CSV预览及后续批量不取证流程仍未执行；离线fixture准备中，不记导入通过或新线索。既有预算与权限状态未变化。详见VALIDATION和ignored `coverage.csv`。

## 2026-10-24 最新恢复检查点（办理组修复复验、日历与公证取证）

当前候选为`manual-resume-20261024-group-receipt`，HEAD `90708adda34247f8299b713e8b1f601f0a28cc6a`，26份tracked修改未提交／未推送。`CaseHandlingGroupDetailPanel`已改为观察多源primitive字段。父子deferred回归先RED（pending signal被误abort），修复后CaseHandlingGroupsPage相关44/44、typecheck、prettier、`check:fast`和frontend build均exit 0，root独立diff review完成。构建manifest为`build-group-receipt-20261024.json`；浏览器实际核对runtime和脚本：JS `PhuZaGq0`、CSS `DGRTSzC4`，index SHA256 `afdb8ade3d386bbf1be734a0c7c965552a256e8e4895d6c5cf010298166e87a4`；后端entry未变。旧服务关闭后，新服务79258 PID29172、FE3184运行，后台候选0。W28/C11/N5/L7 active，R44 disabled。

MAN-CG-001修复构建复验通过，旧失败历史仍保留。先用原组`a5a827c2-ad98-4600-81f7-9b8a58ab8292`页面原body/key核对解除请求，成功toast后硬刷新为DISSOLVED、两源案保留、无stale/pending。用户另批准并仅创建一组`6d34ca82-bbee-4c66-8cba-9eb9059848fc`，成员仍为原案03d896与6207；未勾选创建确认时提交disabled、勾选后enabled。查看资源与5份材料后首次确认解除即成功，无reload、重试或陈旧反馈；刷新后已解除、两源案保留、无pending/stale。两组额度各1/1已满。解除后的a5a组完整费用仍可读，三笔均归属6207原案。第一次旧构建失败仍由旧RUN记录；新构建修复结果另列PASS。

W的日历10月有20日和24日两项开庭，30天待办1、全部开庭2、协议0。11月事件为空、统计不随月份切换；硬刷新保留11月。9月为空；回到本月后事件恢复，刷新仍有2项。费用截止和重要节点未接入，未测。24日事件跳转主案的观察来自旧构建：直接进入6207主案详情，标题更2、待开庭，没有弹窗；不外推到新构建。

公证导出无选择时预览禁用，选择主案预览1条后取消、清空为0；全部筛选预览3条并导出。用户协助完成保存：正式`notary-matters.csv`为951B、SHA256 `E5295A7EBE6151996FBE4FF2FD276E4A732E148A59DC881B128A4F73435A6D6B`，与pending副本匹配；20列名顺序与`demo/app.js`第7601–7602行一致，3行对应列表001/old002/old001，已知费用1.23，未知金额为空，不含附件。真实0金额与多行物流换行未测。取证事项NT20261022-002：空日期被原生必填拦截；样品金额-1和1.001均拒绝；公司和单号空值分别触发必填。取消后重开默认字段为空，仍待取证；未登记、未新增费用或推进阶段。

额度：客户2/2、联系人2/2、权利资产2/2、上传10/20；费用3/3、人工台账2/2、协议1/1、开票档案1/1、结算发起2/2、账单2/2；办理组原预算1/1及额外批准预算1/1均已用满。未新增客户、费用、账号、密码、绑定或公证处。本轮RUN与窄映射见VALIDATION及ignored `coverage.csv`。

## 2026-10-24 最新恢复检查点（办理组解除反馈缺陷）

沿用最终adapter候选及身份状态：HEAD `90708adda34247f8299b713e8b1f601f0a28cc6a`，24份tracked修改未提交／未推送；服务与W28/C11/N5/L7 active、R44 disabled均未变化。客户/联系人预算2/2、权利资产2/2、上传10/20。本轮实际新建办理组`a5a827c2-ad98-4600-81f7-9b8a58ab8292`（办理中），仅含原案`CA20261023-0001`与`CA20261023-0003`，办理组额度1/1已满；没有新增案件、费用或第二组。

MAN-CG-001（P2）暂未修复：对新组勾选解除后确认，界面提示身份、组或页面已变化并要求重新读取，组成员详情消失，只剩保留原请求/关闭；没有重发。硬刷新后GET显示新组已解除、两源案仍保留，但解除请求仍待核。实际解除已持久化不等于页面交互完成，因此验收状态为失败；根继续只读；停止盲目重试，不发新幂等键；修复后仅通过页面原请求核对。只读诊断已定位为pending prop替换造成getter数组引用变化，从而误判stale并中断回执；修复代码正在调整为仅观察多源primitive字段。当前尚无新测试或构建结果。

新组资源核对确认3条费用均来自CA20261023-0003，5份当前材料也均来自该案；公证摘要含已知1.23与3项金额未知。旧已解除组`31429b9e…`仍关联2个旧源案，4份材料来自旧870b案当前版本；公证摘要和完整费用为空。公证处/账号与律师账号本轮均只读核查，没有新账号、密码、绑定或公证处。最新结果见VALIDATION和ignored `coverage.csv`。

## 2026-10-24 最新恢复检查点（第二客户准入与权属单行登记）

沿用最终adapter构建`manual-resume-20261024-list-adapter-counter`及运行检查点；HEAD `90708adda34247f8299b713e8b1f601f0a28cc6a`，24份tracked修改未提交／未推送，W28/C11/N5/L7 active、R44 disabled。新增第二客户`4a9604c8-2650-4c9a-9de0-a6474b0648b5`／`MAN1024-准入流程B合成客户`，准入成功并关联原holder `10e98058…`；创建时第2联系人`MAN1024-流程B合成联系人`／`man1024-flow-b@example.invalid`（无电话）。客户2/2、联系人2/2额度已满。第二客户仅新增一个权利资产，权利资产2/2；复用650B合成PDF两次后上传额度10/20。无新holder、企业账号、协议、开票档案、结算记录或额外资金操作。

客户B登记组织类型、兼容证件与活动联系人，日期逆序先正确拒绝，清空开始日期、证件类型改为未注明后准入成功；硬刷新后仍已准入。材料区域只读，显示现有PDF及下载入口，但本轮未点击下载。客户B关联原holder后硬刷新仍只有该主体，holder详情只读；未新建holder。第2权利资产通过批量上传界面仅登记一行，类型OTHER、权利人文字和日期为空、期限UNKNOWN，材料为650B合成PDF；完成单行登记，硬刷新仍显示1条。本结果不代表多行批量登记能力，也未做OCR或撤下／删除。

期间意外打开的合作表单未填写或确认即取消，客户状态保持COOPERATING；记录为页面重绘/工具时序观察，不认定产品缺陷。当前浏览器仍停留在首个客户草稿准入页；缺少主体类型、兼容证件、证件号、活动联系人和完整材料时提示缺项，客户仍为草稿。更新后的全部独立RUN见VALIDATION和ignored `coverage.csv`。

## 2026-10-24 最新恢复检查点（CSV保存及客户草稿闭环）

最终adapter候选状态沿用上个检查点：`manual-resume-20261024-list-adapter-counter`，fast/frontend build exit0，浏览器核`index-CITELThS.js`／SHA256 `323f8335ca79e13e533532a4e23ec0bc63969252254f98839783c6eb5a8166ea`；服务6699 PID19156、FE20748；24份tracked修改未提交、未推送。W28/C11/N5/L7 active，R44 disabled。

用户已协助保存两份CSV。正式`case-list.csv`为307B，SHA256 `2d8357fc76d0b09aabeb1d3d44f2a002c1faaeff3e62be563a89ed6be9ede77a`；`案件报表_2026-10-24.csv`为225B，SHA256 `8097b4ac53656e7bc7dd7079d024e371ba8cc95eaed7b90f3776120abf46ebef`。两份文件均与各自pending副本逐字节匹配，回执`csv-final-save-receipt-20261024.json`。历史crdownload/待确认阻塞保留；这次记录为用户协助保存成功，不称浏览器工具独立完成。

用户已确认未保存草稿离开。原生confirm被手动确认后页面回到客户列表，没有创建`MAN1024-取消`客户；此前工具dismiss超时作为历史保留。之后新建唯一客户草稿`342376f7-1ecc-43c5-9f35-e9423cb274cf`／`MAN1024-专用可删除恢复草稿`，新客户预算1/2。该草稿没有新增联系人、准入或文件，已测试必填提示、取消/软删除/恢复、合作状态操作和不完整准入提示。当前页面在该草稿准入页；输入缺失项提示后仍为草稿。细节按独立RUN和证据记在VALIDATION/ignored coverage。

## 2026-10-24 最新恢复检查点（adapter候选页面复测）

当前目录 `.local/worktrees/reports-core-integration`，HEAD `90708adda34247f8299b713e8b1f601f0a28cc6a`；24份tracked修改未提交、未推送。最终列表adapter候选 `manual-resume-20261024-list-adapter-counter` 已执行`check:fast`及frontend build，均exit 0；manifest `build-list-adapter-counter-20261024.json`，页面资源`frontend/dist/assets/index-CITELThS.js`（CSS `CQfGY1P2`），index SHA256 `323f8335ca79e13e533532a4e23ec0bc63969252254f98839783c6eb5a8166ea`。浏览器已核`runtime-version`与script。服务6699 PID19156、frontend 20748运行；W28/C11/N5/L7 active，R44 disabled。

MAN-CA-005在最终adapter候选页面复测通过：新增获批外录案`89ae88b4-076f-47d7-a752-b9cc1869092e`／`CA20261024-0002`仅用于执行结束和计数，列表0行，侧栏EXECUTING 0／WAIT_ARCHIVE 2即时更新，未刷新。额外外录额度1/1已用，原批外录案1/1也已用。随后在旧案`870b1871-b61b-4db0-a462-1ae50c5c22ff`归档，列表与计数即时更新；未对新案做其他业务、费用或结算操作。

报表业务数据增长后，W默认mine 8案／进行中4案、已知标的额2案共1000.00、未知6案、归档4案／结案率50%；显式部门9案／进行中5案、已知3案合计101000.01、未知6案、归档4案／结案率44%；刷新仍回mine8。未知金额未按0计入。客户新建流程目前停在未保存草稿的浏览器原生confirm；浏览器工具已检测到confirm，但dismiss因Emulation焦点操作超时，正在等待用户手动取消。新客户未保存；空名称尝试只读到`nativevalidationMessage=''`，未观察AX反馈，不能记客户名必填通过。两项CSV浏览器保存仍待确认，临时文件为crdownload，未记下载通过。

最新细节和保留的失败历史见`docs/spec/v0.1/VALIDATION.md`与ignored `coverage.csv`。不得把父消息中的候选文件、manifest或预算数量误写为实际完成；本检查点已按浏览器、运行回执及来源证据核实。

## 2026-10-24 最新恢复检查点（MAN-CA-005／MAN-ST-001页面复测）

当前目录仍为`.local/worktrees/reports-core-integration`，HEAD `90708adda34247f8299b713e8b1f601f0a28cc6a`；当前24份tracked修改未提交、未推送。已浏览器核对页面构建`frontend/dist/assets/index-C6hnOnHW.js`，index SHA256 `5d09ed16011c9a2576a4876b7e3b04947acae4ca3b35cf71954ffb6a9ffbb7aa`；该构建的`check:fast`和`build:bundle`均exit 0，manifest为`build-workflow-basis-sync-20261024.json`。这次C6构建不含后来新增的列表adapter事件修复；根正在会话2267构建/检查新adapter候选，不能把C6门禁结果套用到新源码。 列表adapter源码定向spec 51/51、前端typecheck和两文件格式检查已通过，源码尚未进入新的浏览器构建。证据日志在ignored `man-ca-005/adapter-green.log`、`typecheck.log`及`format.log`。服务当前已关闭，浏览器复测账号W28/C11/N5/L7 active、R44 disabled。

C6构建的MAN-CA-005复测仍失败：唯一原批获批外录案`e454a06b-9b9a-4761-9fb8-5958086ca5ec`／`CA20261024-0001`真实创建于EXECUTING，执行结束成功后列表0行，但侧栏仍为强制执行中1／待归档1；预期0／2，只有切换刷新后才显示正确。原批外录复测额度1/1已用完。新增可用额度为最多1件外录复测案，仅允许执行结束与计数复测；尚未创建，不含账号或费用操作。

MAN-ST-001在同一C6构建通过即时更新复测：登记结案金额2.00后，费用金额与结算基数同页均即时显示2.00，50%公式预览1.00且保留；刷新后更正结案资料为4.00，基数和预览即时变为4.00／2.00，手调草稿7.00和50%公式保留，阶段仍WAIT_ARCHIVE。未知网络body保护只由既有组件测试（19项加精确2项）证明，未做UI网络故障演练。

外录案后续律师结算已使用本轮第2/2次发起额度和第2/2张账单额度；账单及律师settlement细节、归档与页面能力观察见VALIDATION新增RUN。费用3/3、手工台账2/2、协议1/1、invoice profile1/1、上传8/20。当前不将已用尽额度的外录案混入新增的1件复测额度。来源盘点1397仍是候选，不是已测数量；所有真实页面证据与失败历史见`docs/spec/v0.1/VALIDATION.md`和ignored `coverage.csv`。

# 当前开发状态

## 2026-10-24 13:07 最新恢复检查点

当前目录仍为`.local/worktrees/reports-core-integration`，HEAD `90708adda34247f8299b713e8b1f601f0a28cc6a`；24份tracked修改均未提交、未推送。新构建尚未运行，当前浏览器仍是既有GR构建；根check:fast/build执行中等待新候选，服务已关闭，3101/5174均无监听。W28/C11/N5/L7仍active，R disabled rev44。今天新增的公证处/律师只读、客户协议与开票版本历史、客户收付款台账、结案归档、执行结束、客户结算账单及费用页操作均为合成数据验收，逐项RUN见`docs/spec/v0.1/VALIDATION.md`及ignored `coverage.csv`。

两项新UI缺陷仍待新构建复测：MAN-CA-005执行结束后侧栏强制执行中/待归档计数未即时更新，刷新后正确；执行结束组件最小修复已由定向spec 43/43、前端typecheck及格式检查验证，但未做新构建页面复测。MAN-ST-001结案登记后费用页结案金额已更新、结算基数仍显示待定，刷新后正确；独立前端修复及其定向19项、精确2项GREEN、初轮范围较宽的RED、类型和格式证据均已归档于`.local/man-st-001/20261024-settlement-basis-refresh.md`，源文件已精确恢复；仍待集成构建页面复测。当前不要将这两项UI验收标为通过。费用预算3/3已满；结算发起1/2、账单1/2，各剩1次。撤销账单、批量费用发起及移除凭证受已知native confirm工具限制，本轮未重试，记为阻塞；账单“关闭”另已实际成功多次。来源盘点1397项仍是候选数，不是已测数量。

## 2026-10-24 12:41 最新恢复检查点

当前集成目录 `.local/worktrees/reports-core-integration`，HEAD `90708adda34247f8299b713e8b1f601f0a28cc6a`；19份tracked修改均未提交、未推送。MAN-RP-001修复后的`check:fast`与`build:bundle`均exit 0，浏览器核对构建资源`frontend/dist/assets/index-GR7UCLeA.js`及报告SHA256 `f2ab88f4d69a87c60868c29d8414f2064956b26764a4b31e7a8531d828410eae`。R首次及刷新默认本人负责1案/100000.01，显式部门7案/101000.01；导出范围交集仍只含本人数据。40项ReportsPage spec通过。旧RUN-NT-007失败历史保留；本日另有公证员面包屑复测通过。W确认诉状抽屉检查对象为R的CA-20261022-0002（`9742c316-d04c-4115-8643-62fa7b4af656`），不是主案CA0003。

组织页真实UI验收已完成：创建团队`aa93292e-2b85-4c73-8f63-e6976f746605`（MAN1024-UI验收组）、仅`CUSTOMER_READ/SELF`角色`45f438d3-1f56-433b-8592-236fe44b4717`（MAN1024-UI客户只读）及绑定`R5687e318-43e5-4ff3-ba62-d04f83eb5dd2`。空名/无权限提示、取消复制、团队分组、绑定、启用R、既有口令登录后客户SELF仅1条、组织页拒绝、角色改名修订后恢复V3并刷新均有UI证据。原共享`CASE_READ/DEPARTMENT`绑定未改，故不能概括R总体只具客户权限。UI停用账号／绑定／团队受原生confirm工具故障阻塞；角色页没有停用入口。随后仅执行严格对象、版本和目标守卫的auth-only teardown：R disabled rev44，原三绑定布尔值及版本不变，team=null，新binding inactive v2、新role inactive v4/Grant0、新team INACTIVE、新R sessions 0。此为受限teardown回执，不记为UI停用通过。刷新页面确认R停用、未分组、新角色恢复、团队停用。证据见VALIDATION及ignored `org-ui-*`文件。当前W28/C11/N5/L7 active，服务61621运行。1397项仍只是未测候选数。

## 2026-10-24 12:23 最新恢复检查点

当前集成目录为 `.local/worktrees/reports-core-integration`，HEAD 为 `90708adda34247f8299b713e8b1f601f0a28cc6a`。19 份 tracked 修改均未提交、未推送；本次仍未提交或推送。MAN-RP-001 默认本人负责修复已在此候选上完成 `check:fast` 与 `build:bundle`，两者 exit 0。构建产物为 `frontend/dist/assets/index-GR7UCLeA.js`，浏览器已核对本轮 `build-report-default-20261024.json`、`runtime-version`、HEAD、构建输入和 `frontendIndexSHA256=f2ab88f4d69a87c60868c29d8414f2064956b26764a4b31e7a8531d828410eae`。

MAN-RP-001 在 R 账号已复测：首次进入及刷新后均为“本人负责”1 案，累计标的额100000.01，无归档均值显示“暂无数据”；显式切换“本部门全部”后为7案、101000.01。无金额权限时拒绝返回报表数据并禁用导出；只有金额SELF权限时仍为1案且导出禁用；金额SELF与导出DEPARTMENT交叉后仍只有本人视图可选，导出CSV为3列、7条数据行，仅含本人1案及本人范围客户／公证统计，未扩大范围。CSV内容已由ignored副本核对，浏览器原生保存仍待完成。权限准备中一次尝试的CASE_READ／EVIDENCE_READ SELF范围不受目录支持，导致的403不记为产品失败；随后改用获批部门范围继续检查。原R当前已停用rev37，原绑定active/v5、Grant 0、新会话0；硬刷新后回到登录页。详细证据及受限边界见 `docs/spec/v0.1/VALIDATION.md` 与ignored `coverage.csv`。

本轮其他真实页面复测：公证员待出证／已出证队列面包屑正确（MAN-NT-002）；律师详情承办律师标题正确，直接访问非本人承办案被拒绝（MAN-CA-001）；客户端待盖章列表为空、已登记2案可见，主案记录为只读，直接访问未确认案被拒绝；W在R案CA-20261022-0002（`9742c316-d04c-4115-8643-62fa7b4af656`）确认诉状抽屉核对旧邮寄提示已消失，关闭时未提交（MAN-CA-002）。律师日历只显示当前承办主案24日事件，未混入W的旧案20日事件。证物复测只更新原有合成证物：编辑取消备注后重开仍为空，保存编号`MAN1024-EV-001`／货架`SYN-A-01`／合成备注后刷新持久；批量空选及未指定状态均有提示，唯一原证物可批量改为`MAILED_TO_LAWYER`，在库筛选为空、全部筛选恢复1条；详情显示来源`notary.certificate_issued`及主案更2关联。未新增或删除证物，台账状态不代表实际物流。费用删除的浏览器原生confirm仍受工具限制；用户已手动取消，2.34费用仍在，不再记录为等待用户关闭。详细截图及AX证据见本节末尾新RUN条目。

本轮组织页scope测试尚未开始。用户额外批准的范围仅包括创建1个`MAN1024-UI验收组`团队和1个“仅客户SELF”角色，以及R临时团队／角色／账号启停；不含新账号、口令或共享角色。完成后必须停用R并恢复原绑定和团队；新增团队及角色保留为停用。费用原生confirm、CASECSV和报表CSV的浏览器保存不是已完成项目验收。当前W28／C11／N5／L7 active，R disabled；服务已安全重启到新构建，3101／5174监听，后台预检0，数据库仍176且本轮未迁移。来源盘点生成的1397项仍是待验候选数，不是已测数。

2026-10-24 11:46（Asia/Shanghai）用户开机后明确恢复人工验收。集成目录仍为 `.local/worktrees/reports-core-integration`，HEAD90708adda34247f8299b713e8b1f601f0a28cc6a及昨日17份未提交修改保留；没有新提交／推送。Edge插件已连接，15439原测试容器已恢复，未迁移／重建／清库。昨日实际主链已从原线索经公证出证转为CA-20261023-0003，完成匹配、起诉书、律师确认、邮寄、立案提交、受理及两次开庭资料更正／两次案号更正，当前WAITING_HEARING，开庭日期2026-10-24；按规则次日才可自动推进，不能修改系统时间或绕过。五项筛选各自正反例已测，同条件导出尚未测。用户照片下载成功反馈已补记为用户辅助确认通过，原插件下载事件超时记录保留。

暂停收尾回执：W停用rev27、原绑定active／v11、临时Grant0；企业停用rev10、公证员停用rev4、律师停用rev6且绑定停用v6；R停用rev31，原绑定恢复；本轮新会话0、3101／5174关闭。今日只按已批准身份及剩余额度恢复，不重置口令或重复造数。累计新增1联系人、1资产、1线索、1公证、1流程案、6次合成文件上传、1笔自动公证费1.23，其余未消耗预算保留。客户经理通过项不重测。

当前待办：返回列表丢失查询条件MAN-CA-004已作窄修、83项定向测试通过，但暂停前check:fast因新增测试href可空类型报错，最新修复尚未构建／页面复测；先修准确测试类型、运行必要检查并重建，再恢复真实登录。MAN-NT-002面包屑、MAN-CA-001承办律师标题、MAN-CA-002陈旧邮寄提示已修待页面复测；MAN-CA-003商品序号已页面复测。完整页面／低权限／互斥分支／费用结算报表仍大量未测，不称全面验收完成。最新详证见VALIDATION及ignored coverage.csv，历史段落仅代表各自时间点。

2026-10-23 17:55（Asia/Shanghai）恢复：用户要求取消当前“确认侵权”的二次确认；仅移除企业线索详情该入口的原生确认框，保留旁边后果提示、提交禁用、版本和幂等校验。以90708add为基线的未提交候选已重新构建，前端资源index-CMNL2D9E.js；30项详情组件测试、check:fast、Spec及受影响格式通过。用户手动取消并关闭旧阻塞标签后，GPT在新Edge标签正常登录原企业账号，对原LD-20261023-001单击提交成功；整页刷新仍为线索待确认，审核历史仅1条，待审核队列空、已处理队列可见。原确认框工具故障仍未修复，不能据此把其他确认操作写为通过。企业账号已退出并停用rev8、本轮会话0；沿已批准范围恢复W临时部门全权限继续原线索，不新增相同数据。代码未提交／未推送，全面验收未完成；详细证据见VALIDATION及ignored验收目录。

2026-10-23 17:33（Asia/Shanghai）人工式验收断点：最终提交90708adda34247f8299b713e8b1f601f0a28cc6a已重新运行pnpm build成功，浏览器实际读取新构建版本。GPT在原已准入合成客户上完成经理保存／刷新、清空／刷新、名称必填和经理101字拒绝；联系人新增／设为主要、商标资产新增／修订至第2版及历史入口已操作。新线索b6fb4965-7e3b-4411-91ff-0b2268b7c2a1由列表推送后，企业客户端可见，仍为WAITING_REVIEW／v2；确认侵权未完成。浏览器确认框通道失败后，电脑工具因无法可靠识别Windows浏览器URL而明确终止本轮；这是工具阻塞，不认定产品故障，不绕过。收尾：Wdisabled23、原binding active／v7；Rdisabled31、企业客户disabled4、律师disabled4、新公证员39326a12-2c44-4fa2-9307-01defdffce81 disabled2，临时Grant0、本轮活动会话0、3101／5174关闭，public仍176。用户已批准额外身份与有限合成数据范围，本轮实际仅新增1联系人、1资产、1线索及1测试公证账号；不得重建成功对象或沿用旧账号基线。详细证据在ignored `.local/manual-acceptance-90708add-20261023/`；后续从确认框工具能力恢复，全面验收尚未完成。

2026-10-23 09:07 UTC 新验收窗口按用户后续指令转为代码同步，未登录、未进行页面业务操作。此前已获单独授权临时启用W并配置所在测试部门96项权限；现已完成收尾：W停用rev21、原binding active／v5、临时Grant0、新会话0，3101／5174关闭，15439仍176。下文rev19／v3是前轮历史，不能作为后续账号准入基线。证据见ignored `.local/manual-acceptance-20261023/close.json`。本轮只交付代码，客户经理修复仍待真实页面复测，后续页面尚未完成验收；后续须从最终提交重新构建并核对运行版本，不复用旧构建或已消费的claim。

2026-10-23 08:35 UTC 页面冒烟首停：源码候选87f98a62在用户电脑的Google Chrome155.0.8059.85可见临时context中由Playwright程序驱动，未冒充GPT看屏幕的人工式视觉操作。原15439已备份并一次正式升级public175／176，现为176；下文“public仍174／未升级”仅对应此前隔离PG历史。客户21条的分页、查询和清除通过，首次保存客户经理PATCH返回409后立即停止，其余线索、公证、一审、专项筛选CSV及账单页面未运行。实际80HTTP、1会话、88次INSERT／UPSERT尝试（不是88条净新增）；本轮唯一会话额度已耗尽，不自动续跑。

本轮收尾cleanupErrors＝0：W停用rev19、原binding恢复active／v3，新增role及binding停用、临时Grant清零，本轮会话撤销；合成律师及binding停用，Chrome、3101／5174、自有连接及锁关闭，R／H42／R2未动。备样与备份保留。旧合成客户缓存与当前完整PATCH的冲突已由87真实编译服务4项离线回归复现，现场响应code未留，仍不称唯一现场根因；原FE两文件dirty-only修复已精确整合为Root87上的本地修复候选，19项真实组件测试及类型／Lint／格式通过，原Reviewer已ACCEPTED（Spec／Quality C/I/M均0）；后端产品及迁移未改，页面复测待完成。ignored验收脚本仍有I-DIAG-01：全局response观察器会抢先首停而丢失API code／requestId，未闭合且不作为产品修复交付。当前作者与Runner均停写；后续现场由用户另开窗口接手，不再委派视觉验收或调查插件。缺陷与证据见VALIDATION最新节，不推送未闭合片段，不重复迁移或造样。

2026-10-23 Demo 对齐优化：用户已批准按审计建议实施系统优化。当前集成分支 `codex/demo-alignment-optimization` 从已正常推送的 main `81dcea7430f091c83cde78ea9e97b886ce716eb4` 起步；五个隔离工作树分别负责客户／线索前端、同模块后端、公证20列导出、账单可读信息、一审关键资料与共享schema。原 FE／BE和原 Reviewer继续，失效旧任务路由未启动后才替换三位专职作者，未覆盖原有未提交成果。完整顺序只维护在[路线图](feature-roadmap.md#current-slice)。

本轮五片源码已独立窄审，基础组合ace56c76的快速检查与双构建通过；一审176 v4进一步修复外部来源案件连续更正案号时的旧守卫冲突，仅在尚未正式部署的176草稿前向替换函数，没有177。固定6b6153d7的隔离PG已PASS：空库176、174升级175／176、整份176故障回滚、资料继承／清空、连续案号更正、旧键重放和10个反例均通过。两个临时schema全部清理，public仍174，没有凭据、会话或业务HTTP；PG通过不代表页面验收或public升级。用户先本人本地人工试用、修改功能和前端，再租服务器运营测试；H42权限／R2升级仍后置。下列旧恢复／暂停段落保留为历史，不是当前执行顺序。

本地源码组合为51ce0c72：6b6153d7的两项守卫／直接回归差异，与专项筛选92b8a7c7的20文件差异共同起于ace56c76，路径没有重叠，组合后逐项保持原冻结字节。筛选已实现店铺、被告、法院、律师、案件类型五项及相同CSV条件；原BE83项、FE437项纯测试和筛选组合快速检查、Spec、双构建通过，未重复运行旧套件。独立审查及各候选／证据边界见VALIDATION；没有把两组结果写成一次完整verify。真实页面及175／176正式测试区升级尚未执行，未推送；先核收最小页面范围与必要身份／数据授权。披露附件、调档及日历余项仍排队，没有重开结算／证物已实现功能。

2026-10-23恢复：用户明确继续开发及原并行任务页，取代昨晚收口后暂停。现场核对本树与远端main均为bc3d9e3aa4e7e708f5471c91ec078af67dcfb915，原1456文件context检查无漂移；昨日报表CSV、174及前段验收继续复用，不重开或沿用已结束的运行额度。主目录既有feature-roadmap修改及.pnpm-store现场保留，未合入本树。

当前并行仅为运营测试离线准备：原后端线程01a15384-ba4a-7902-8d44-b206731d58b3独占backend/.env.uat.example与docs/operations/uat-environment.md；原前端线程01a15385-5820-7511-96ed-ce69daf42633独占docs/operations/operator-trial.md；唯一原Runner线程01a13e67-4068-778b-a1e9-9d808ecb50e8只生成ignored固定版本源码／前端输入包。Root负责权威状态、集成与Git；不重复创建作者，不重新开发已有结算／证物内部MVP。

用户已明确开发完成后自行租服务器作测试环境，当前不等待选型、不采购云服务、不部署其电脑。实际运营部署仍未批准。原后端已完成PRIVATE_BLOB_STORAGE_DRIVER=local的显式E02接线：production默认仍不可用，开发／测试旧行为保留，原路径、内容算法与授权不变；环境／实际模块工厂38项直接测试先RED后GREEN，后端类型、定向Lint／格式及原Reviewer窄审通过，Root独立编译960文件和架构20模块／174模型检查通过。适用范围先为单后端实例与独立本地私有目录，不承诺对象存储或多实例共享盘。

本轮代码、模板和手册可在本地候选交付；旧bc3源码／前端包只保留为已验基线，新增存储候选的最终输入包必须按新提交重新标识，不能把旧包当成新增能力完成后的部署包。代码／离线文件测试通过不代表真实服务器已验证：目录／ACL／符号链接、持久化、HTTPS／代理、静态加密及备份恢复仍在服务器就绪后处理。未执行真实部署、DB连接／迁移、账号／Grant／会话／HTTP；人工测试账号增权仍最后，H42／R2不动，原已停用技术身份不启用。

2026-10-22 16:40 UTC 最新：本批内部报表中心与即时CSV已完成约定的隔离技术验收，代码候选为120560ca97ca88c10d1f75ecf278839e058432a2。当前仅做Git代码／文档交付；远端核实后全部项目任务暂停，不启动下一项，不部署UAT／生产，不处理人工H42增权或R2升级。以下旧的待批准、未运行和Next记录均为历史断点，不构成继续执行授权。

本批复用已通过的6130项标准verify／双构建、174迁移12场景真实PG回归（46次临时新增、12次强制回滚）及正式174部署、九次业务201和报表API验证。CSV原生Blob MIME误拒已在120560ca最小修复，36项直接测试、前端类型／构建和独立窄审通过。最后一次真实尾段exit0：浏览器下载362bytes，与200响应逐字节及SHA一致；删除原R部门导出Grant后，新会话读取200、导出403，金额读取授权保留。

本轮实际29请求／2会话／2新增会话行；B计额链累计151请求／8会话／195个成功新增主键行，删除一条Grant后净保留194行。R停用rev29，专属角色／绑定停用v9／v8；W保持停用rev16。旧会话与原15文件保持，本轮会话、自有服务、连接及锁全部收尾，错误0。终态回执SHA为3fa5bf835fce50f344ad2f3e05fc31c92db3219645034a36577a303f5dbe58e2，详见[验证记录](spec/v0.1/VALIDATION.md)。旧FAIL保留，不冒称整条流程一次通过或完整AC／生产验收。

2026-10-22当前：main已实核465abbc966f8bb393c0489346b495328f8ca9a41，CG／EF本批交付完成，源码与真实验收边界见VALIDATION。当前B在独立分支合原报表546与CG注销修复；仅离线组合及受影响检查，不推B、不运行173／Grant／账号／HTTP／数据库。v2执行账本已绑定R20／W12、A的88行收尾，B原106HTTP／4会话／190新增唯一行／31Grant／11份584byte文件范围保持待批准；新组合完整verify的NT006三个自有schema与报表owned一个schema均须列入新批准，不沿用A已耗额度。

2026-10-22最终门禁已通过：固定5e7376ec03055acd05ffdea3014466fa7c8ace2a／treefd4b09013230b1a645a5366e2a08a7ea03d7c031，一次标准pnpm verify exit0、5分46秒；工具139＋后端2564＋前端2961＝5664项，双构建通过。NT006三个自有schema已清理，public172和所核安全前后相同，Rdisabled20／Wdisabled12，连接／锁关闭；回执SHA576b294ac4e029fc23e54c14178de0f2913c246fa77848615d98acbc7c08107f。此前门禁Pending记录保留为历史。本次后续差异仅补完成状态和对应snapshot，源码／测试／依赖／运行配置与已验5e完全一致，复用该门禁，不重新跑页面或全量检查。按已授权普通快进交付main，实际远端SHA见交付回执；不声称已部署，报表B173及增权仍未运行。

最终集成门禁状态（2026-10-22）：业务最小闭环已验，尚未推送／合并。本次Final Review确认741完整verify不能跨172源码／直接spec和logout四文件差异覆盖940；最终固定候选仍需一次标准`pnpm verify`。涉及既有15439库中NT006三个自有临时schema的创建／写入／清理，原一次授权已消费，须新的具体授权。当前只完成不受影响的收口文档与严格context检查，不擅自重跑或声称最终集成ACCEPTED；报表B继续仅离线绑定。

2026-10-22 本批CG／EF最小内部闭环与注销页面已分段真实收口。固定代码候选940264623e104c70867c47feeef34e48155aedc6／tree b90398d529392f71483591ce891be6c30f2cf3d7；建组／原键重放、摘要／台账／四材料、解除实际提交及同键重放／刷新、R历史／三精确403、API注销旧cookie401、正常注销重登及失效注销204／Back／受保护硬加载均有各自证据，旧失败不改写。最新尾段正式exit0，28HTTP／1session／1row；该计额链累计232／9／88，Rdisabled20／Wdisabled12，本轮session、应用服务、连接和锁全部关闭；public172、旧11Grant及原文件／业务保持。准确SHA和未验边界见VALIDATION本日记录。当前仅收口代码到main，不宣称已部署；主目录未提交路线图和.pnpm-store现场保留。

Next只转入已有报表B的技术验收批准：546d5a96源码／纯检查保留在独立树，未混本次代码；执行包按本次R20／W12收尾更新，173／新角色31Grant／106HTTP／4session／11PDF及190新增成功行均未执行、不复用A额度。人工账号H42及R2升级仍最后处理、零操作。PRIMARY／公证非空／并发和运营独立部署／备份等边界仍明确保留。

2026-10-21恢复后，CORE-RP-001内部center、金额／导出独立SELF／DEPARTMENT权限及即时CSV已在独立reports-core-integration组合：后端37源、前端12源，原Reviewer累计Spec／Quality ACCEPTED、C/I/M0，源码／Spec原字节已核。新CSV组合实际后端7套159项、前端2文件73项通过；模块测试随后仅修两处跨模块导入，以原作者1/1补证，本树失败fast重跑和双构建均exit0，未重复159／73。前一34源218／221及工程通过单独保留，不冒称覆盖后来的CSV。实际能力含同一合法RR范围内总数／分布、已知累计及分档／未知数量、归档均值、Demo“结案率”，并按各域真实权限导出Demo三列六类汇总；运营新配置默认SELF，部门全部需额外提权，不自动改旧Grant。新增173仅SQL文本，完整verify／NT006、真实PG／HTTP／浏览器及外部客户／律师／公证处报表尚未验证；未推送合并或部署。详见[验证记录](spec/v0.1/VALIDATION.md)。

Current仍为CORE-CG-002／EF资源页断点收口：原两案、四CV、补交与建组成功事实保留，attempt2在首次资源摘要空态附近失败，现有证据不能唯一归因。三页签等待／timeout／安全观测已纯回归并获原Reviewer C/I/M0；唯一原Runner仅离线接线。新拟尾段仅资源核对→解除及原键重放→W刷新／退出→R读取／403／退出，上限90HTTP、两新会话、最多5新行且累计76→81，禁止重做A/B/C、上传、补交、下载和建组；未取得本次具体批准前不启账号或正式运行。H42只完成历史165→173影响和账号专属两部门权限分析，R2仍冻结、零操作；不把普通恢复开发当成迁移或增权许可。

2026-10-21 RP001前后端生产接线已独立组合至860fb78280e4955fca70fb207bb4eeab88691254／treed0d6af934f8a63119e611a91808ba31a912e9e16：后端3077b8b8、前端57a6f5a8及原Panel92fcc821共25源，逐项raw一致，原Reviewer累计Spec／Quality ACCEPTED、C/I/M0。本组合实际后端5套49项、前端5文件240项纯测试通过；check:fast:prepared（20模块／174模型、前后端及根类型、全仓Lint）和双构建均exit0，Vite大chunk警告保留。报表已有内部部门capability／overview、导航及页面；实际实现总数／进行中／归档计数和批准的归档已知标的额均值。Demo其余分布、累计金额、结案率与导出仍按字段矩阵集中核定，不以占位关闭完整报表中心。组合工程证据在独立reports-core-integration树.local/rp001-validation/combo-860fb782-20261021；完整verify／NT006、PG／HTTP／页面未执行，未推送合并或部署。原CG／EF树保持c705df98及原业务build输入，未混入报表导航新增GET；D-only离线接口已交付13项受影响回归，候选绑定及身份回执仍由原Runner／Reviewer窄补闭，外部178HTTP／2新session／79行及账号维护尚待批准。

2026-10-21 RP001后端已独立提交3077b8b80ae208ea638a71778651bb86a75647ca／treee9b1ea041c2795dfaedfc86494683d5350e7c83f，15源哈希全匹配、作者树clean。原Reviewer累计Spec／Quality ACCEPTED、C/I/M0，两项错误码Minor关闭；原45项不同纯测试复用，新增4项使用真实ACL／过滤器通过，不冒称一次49项全跑。DTO稳定，前端继续API／导航生产接线；已有Panel22和注入式Page13结果不等于组合或真实报表验收。Root当前树尚未混入报表源，CG／EF D-only外部恢复未批；原Runner通道由父窗口cloud续接，不再重复本地派单。

2026-10-21 用户明确批准新残留恢复及报表推荐口径后，restart3实际RECOVER／A／B／C均PASS：原OID42255／42256精确回收；完整345文件调用、3个负例及两schema清理通过；官方部署一次升至public172并保护旧行；25行fixture／11Grant保留。D在两案、邮寄／立案及2份PDF完成后报EXECUTOR_FAILURE首停，最后成功保护点为steps139来源核对，补交／办理组事实均0。原steps catch丢失内层error，orchestrate又未保留失败budget，精确HTTP总数未知、仅能证下界12，不能推断原预算余量；这是证据缺陷，不证明原页面失败仅属脚本或产品。E已停用2个新账号、撤销实际1session，连接／锁释放、端口空闲，成功数据保留，不重做A/B/C或不确定HTTP。原Runner和原前端各修所属最小cause／budget失败回执及实际入口反例；D-only恢复需另列现有对象、账号／临时口令／新会话和单轮预算。RP001前后端已沿原两窗并行实际实施，按新SD-62和Demo逐项对齐，不混入当前验收树；原独立Reviewer接续，不增加审查层。

2026-10-21 原snapshot作者已固定最小修复：原RR READ ONLY事务内collect前增加SET LOCAL search_path TO public，原函数比较保留；实际入口RED 7过1失败→8/8，新增控制语句影响的deadline单例1/1及两文件syntax通过，检查组实际423ms，原Reviewer三文件窄补审ACCEPTED、Spec／Quality C/I/M0。新两残留一次目录SELECT／30ms已核：cg_core_empty_a0b8aed8935b59e4／OID42255／174表、cg_core_upgrade_16f4014b4e79fa73／OID42256／0表，owner均dev_cor_test，public成功账本170；连接和锁释放，无写入。当前正式链仍停止，只待用户对这两个新对象恢复的明确决定，不把只读调查或离线通过记为正式验收。

2026-10-21 函数摘要首停已由原Runner一次窄只读对照定因：同15439、同RR READ ONLY事务中2条相同SELECT耗62ms，267个public函数原始pg_proc目录hash均c01b178e75c245745047f8bfd7a10128；仅切换public／owned search_path即精确复现6314…2fb6a／884d…76260。故此次PUBLIC_SUMMARY_CHANGED来自snapshot的pg_get_functiondef渲染上下文，不是这次观察到的目录变化；原失败和摘要保留，不改成正式PASS。原snapshot作者正在两文件最小修复：仅在快照事务内固定public渲染上下文，提交／回滚恢复调用方路径，函数完整比较保留。正式A／B／CDE和新残留删除仍停止，未重复只读对照或全仓门禁；改进仅按相关变更触发，不让普通UI额外跑PG。

2026-10-21 恢复轮已实际执行并再次按首异常停止：924ba9b7／tree2e861f6e及v7冻结包经原Reviewer累计窄审ACCEPTED、C/I/M0，42/42输入匹配。RECOVER只回收原登记OID35011／35012两schema，单事务提交且public保护通过；随后restart2 A于07:17:03.406–07:17:06.835UTC执行空schema全部172迁移文件成功（含修复后的172），但在随后public函数摘要比较报PUBLIC_SUMMARY_CHANGED。已保存快照的171张旧表行身份／xmin、170账本、catalog、enum、sequence、counter均相同，只有functions聚合hash及派生fingerprint不同；尚不能判定是函数真实改写还是search_path下的deparse差异。新登记cg_core_empty_a0b8aed8935b59e4／cg_core_upgrade_16f4014b4e79fa73的清理未获证明，保留现场，连接和锁释放；B／CDE、fixture、Grant、会话、HTTP、服务均0，不push／merge。原Runner只用现有证据继续定位，不自动DROP或重跑。CORE-RP-001纯Panel已独立提交92fcc821、22/22及类型静态通过；后端已交短合同，期间／未知分母／空集／精度／报表授权待用户裁定，未接生产API。持久防复发约定及已执行／未执行边界见conventions与VALIDATION本日恢复记录。

2026-10-21 阻塞最小源码修复已接入本地924ba9b7／tree2e861f6e：172仅给receipt.command的CASE增加两个括号，逆删精确恢复旧c445全文，其余1～171不变；新raw2969be9fbf63d75ef092c331eb59868e30e3c8d750c6c7d5c5a81578c242896d，原作者源码回归旧1失败→新1通过，原Reviewer窄补审Spec／Quality C/I/M0。该测试仅保护源码结构，不是PG解析／迁移通过。25P02执行器问题单独由原Owner修复：锁定pg可能先拒query promise、后到ReadyForQuery才更新事务状态，不能凭缓存I发下一SET／清理；原Runner与helper作者分别独占直接驱动等待及已确认E回滚路径，均仅离线。两个真实残留保留、正式后续继续停止，未push／main合并。下一模块CORE-RP-001的注入式ReportSummaryPanel及直接测试已在原前端独立树完成，22/22、类型／Lint／格式通过，未接生产统计；时间／无值／空集／均值精度和授权合同仍待核定。

2026-10-21 CG／EF获准一次正式重跑后，restart1 A于06:30:42.296–06:30:45.610UTC再次首停：172文件第1次调用SQLSTATE42601，前171次成功；未进入官方public升级、fixture、HTTP、会话或服务。清理在失败事务后报25P02，连接与自有锁已释放，无自动重跑或DROP。唯一Runner补做3条只读SELECT，证实登记的`cg_core_empty_357c598b77d3418d`确有170张表、`cg_core_upgrade_f3c4cd8a7eb05501`存在且0表，public仍170条成功账本；未完成全量public after，不称旧行保护全PASS。原PG位置9079经主控离线重建原日志、剥仅PG／Docker格式后，与冻结172全文SHA完全相同，落源码133行IF内未括号CASE的内部THEN，排除包装器改写。原作者仅修未发布172的两个括号并准备离线反例，原Reviewer接续；残留清理和再次正式运行保持停止，当前不符合“无问题后推送合并”条件。下一独立CORE-RP-001已沿原前后端并行核定合同，前端仅新增注入式ReportSummaryPanel及直接测试，后端指标时段／空集／精度待决，不擅自接生产统计或新增Grant。原两份文档WIP保护，本批不混入报表源。

2026-10-21 CG／EF已批准最小轮次在正式A初始基线采集失败并首停：候选245f8065／treed366361d，v5执行器独立审查ACCEPTED、Spec／Quality C/I/M0及37/37文件绑定通过；05:58:32.827–05:58:34.223UTC实际A一次exit1／ERR_ASSERTION，原因是自有snapshot标识符校验误拒真实表名`_prisma_migrations`。实际3条SELECT、BEGIN／ROLLBACK各1，尚未创建临时schema或调用迁移文件；B官方升级、fixture、HTTP、会话及应用服务均0，连接与自有锁已释放。原失败保留于`.local/cg-ef-minimal-245f8065-20261021/evidence/runtime-stop-summary-v5.json`及同目录manifest；未用修复覆盖失败或自动重跑。原Runner仅将标识符首字符规则放行下划线，实际snapshot入口回归RED 4过1失败→GREEN 5/5，两文件语法通过；原Reviewer窄补审ACCEPTED、Spec／Quality C/I/M0，主控回读修复证据13/13匹配。原v5／失败及修前字节保留，未建新运行冻结，正式重跑待单独确认。原5656项完整门禁结论保持其原树边界，不能称本轮PG或页面通过。

2026-10-21 CG／EF只读资格核验完成：唯一原Runner在b4eeee7c／tree756e6fc9、既有15439执行7条SELECT，READ ONLY事务正常提交，SQL失败0，连接与自有锁已释放。public完整170账本与源码前缀相符；案件、外部转入、EXECUTING本地filing均0，关联账号／PRIMARY／材料／费用查询按无候选短路，不能称这些对象全库不存在。16份普通证据bytes／SHA已核；本次没有登录、服务、迁移、Grant、文件或业务写入。原两作者清单已收取并合为[待批准最小范围](superpowers/plans/2026-10-21-next-business-acceptance-scope.md)：2自有schema后官方171／172一次、25行基础fixture／11Grant／2临时账号、正常两案／单组／内部补交、188HTTP／2会话／4份各≤1KiB PDF，精确新账号失效收尾；不重复资格／verify，不叠跑API和页面版。旧existing-object／64HTTP不可执行；PRIMARY及公证非空仍另列，尚未运行新单。

2026-10-21 CORE-CG-001／002最终组合完整工程门禁通过：唯一原Runner在干净741a4b0e／treefc962826正常pnpm verify仅1次，03:07:29–03:13:08UTC exit0；工具139、前端157文件2954、后端177套2563，共5656项及双构建通过。原15439容器同CID／卷／端口一次启动恢复后healthy，NT006三个实际schema清理、标准锁释放，有限public账本／catalog／namespace前后保持，账本仍170。主控已核21份普通证据bytes／SHA，私密原日志未读；源码20源审C/I/M0及原文档保全，不重跑该树。新171／172、真实组业务／文件页面、EF补交／PRIMARY剩余边界仍未验，原R2／public升级／Grant／HTTP业务均未操作。后续只读资格12SELECT及有限CG／EF子集均待新批准，见[最小范围](superpowers/plans/2026-10-21-next-business-acceptance-scope.md)；没有另一个已冻结可独立增写的功能，不为持续扩大需求。

2026-10-21 范围复核已由原Reviewer裁定不构成CG002实现finding：当前CASE_READ目录和SD39仅允许DEPARTMENT，TEAM／DEPARTMENT分别是组建立／解除的范围；通用scope分支及SELF／TEAM mock过滤测试不证明正式案件／附件资源读取已支持这些组合。保留原详情、材料及下载政策，不改目录或实际Grant，20源累计ACCEPTED及工程检查结论有效。原后端已补PG准备说明，原前端已形成EF001补交／PRIMARY剩余页面方案；其中拟64HTTP／4session／4文件只是待批上限，内部反馈页面已有2026-10-19历史实证，不重复申请其已用额度。

2026-10-21 用户已明确批准一次标准verify，仅既有隔离15439／dev_cor_test及NT006自有empty／upgrade／guard三个schema的创建、写入和清理。主控已核唯一原Runner idle、没有本批verify运行记录，现冻结实际候选并交原Runner执行；尚未启动前不记通过。schema实际后缀由探针生成，隔离身份和自身资源锁须现场核实；失败首停保留证据，不手工盲清或扩为多轮。R2、public升级、Grant／账号、真实业务／页面及推送部署仍不在此批准内。

2026-10-21 CORE-CG-002源码与纯工程收口：固定干净46106349／tree292fb067在02:37:53–02:39:00UTC正常check:fast:prepared及本树后端／前端构建均exit0，18模块／174模型、两端及根类型、全仓Lint通过，原Vite大chunk警告保留。20源累计两轴ACCEPTED、C/I/M0，原Reviewer又核组合20raw一致；后台308＋DTO11、前端API57／Page41／Panel16按固定输入复用，不重跑。后续仅结果文档／快照收口，不借文档HEAD冒称重跑。完整verify内NT006需真实PG的3个自有schema及fixture／清理，本批尚无新增运行授权；迁移171／172、真实组Command／页面及文件字节均未验，未推送或部署。原作者已并行只读准备CG风险验收范围和Next EF001写入式页面／PRIMARY剩余边界，不重造身份或恢复额度，正式运行仍须具体批准。

2026-10-21 CORE-CG-002源码累计20源两轴ACCEPTED、C/I/M0：后台bd79007a接入c5e50b4c，前端defdb0b0接入89bb73e6，20份raw哈希逐项一致。唯一M-CG002-01已在原API两文件修复并由原Reviewer关闭，4项RED后API57／57，未变Page41／Panel16复用；后台308项及DTO11项、各自类型静态通过。原三份文档差异保留并同步本片合同，现准备固定组合树工程检查，尚未记为通过。材料和费用读取已生产接线，但完整verify、PG／HTTP／页面和发布未执行；CG001原候选0d68603c及文档aef6c933保持。

2026-10-21 CORE-CG-002两文件DTO小基线已稳定：原后端bb565e8f、主控b23c3e17、原前端9cb7bbb7为同补丁；11项直接纯测试及类型／静态通过，原Reviewer仅此微合同两轴ACCEPTED、C/I/M0。前端注入式资源Panel16项纯测通过，现继续严格API与页面按需接线；后端继续真实read／helper／controller，联合响应的fees类型问题由原Owner处理，不新增授权。此前六处后端WIP及两份Panel保留，原四份文档／快照已提交aef6c933；此阶段不表示资源端点、完整聚合或组合门禁已通过，运行限制不变。

2026-10-21 已在原三窗启动CORE-CG-002材料／费用只读聚合：三个干净原目录从0d68603c分别建立case-group-aggregation-backend／frontend／integration分支，原分支和成果保留。后端负责真实read／DTO及最小接线，先固定小基线；前端先做注入式资源Panel，生产API待稳定SHA，文件不重叠；原Reviewer独立预审边界与固定候选。只沿SD-27／FE-005保留源案、原材料CV和原费用身份，费用摘要与完整账分区、fee.read独立，不加支付／迁移／权限。具体范围见[只读聚合计划](superpowers/plans/2026-10-21-case-group-read-aggregation.md)。上一片源码最终候选0d68603c／tree89b726b4仍保留，未推送、部署或真实验收；原运行限制与旧额度保持。

2026-10-21 CORE-CG-001首片源码与纯工程收口完成：从7241927f及原5文档／空暂存恢复，无新增漂移或成果覆盖；沿原3窗gpt-6.1-sol修复并关闭唯一M-CG-API-01，32源累计Spec／Quality均ACCEPTED、C/I/M0。修复bdcb5ee7接入462e1eaa后冻结c5a33611／tree af8ae892；该干净候选正常check:fast:prepared及本树双构建均exit0，Vite大chunk警告保留。后台149、原前端218复用，受影响API31／31含4新增反例及类型静态通过，不重复计数；源码／文档与真实验收的边界见VALIDATION。首片材料费用仍只链接原案，完整聚合AC和真实PG／页面未验；不称完整verify、已推送或上线。R2、DB写入、迁移执行、Grant及正式验收授权均不扩大，旧额度不恢复；main为最后已核06eb。

2026-10-20 已按用户“提交、合并、推送后继续并行开发”完成上一批交付：4份LD008收口文档提交06eb56a0，main从b14752ca正常快进至06eb56a03a07e0d0eb1f58fcb5698b96a8fcef9e，远端main及codex/minimal-page-actor-admission均已核相同SHA。固定tree dd8570c4经累计404文件／250提交独立两轴ACCEPTED、C/I/M0；一次正常完整verify工具139、前端2787、后端2479共5405项及双构建通过，NT006真实owned探针、锁释放和有限public前后保持有证据。CI workflow／check run／commit status均0，不称服务器验证通过；只推代码文档，无部署或R2操作。具体记录见VALIDATION。

CORE-CG-001案件合并办理组首片已形成完整源码候选：后台1d84a285（18源／149纯测／原两轴审C/I/M0），前端a9a66b66（14源／218纯测／类型静态通过），主控组合7241927f，候选待原独立窗口Final Review及组合工程检查。三窗当前turn_context均已核gpt-6.1-sol；原前端通信审批已解除，未重复消息或另开作者。原案身份／阶段／Case.version／材料费用归属不写，材料费用仅链接原案，完整聚合AC未关闭。本片DB／迁移执行／Grant／真实HTTP或页面验收均未执行，旧额度不恢复。[实施边界](superpowers/plans/2026-10-20-case-handling-groups.md)为唯一入口；远端main仍06eb56a0，当前本地源码候选没有自动合并／推送或上线，旧客户详情和案件列表WIP保留。

2026-10-20 LD008用户批准的最小核心真实验收已PASS：固定c92ad7ae／tree5254bb35，唯一正式场景expected1、unexpected／skip／flaky／retry0。真实页面取消零Command；两条合法来源线索归档为ARCHIVED／v4，原body／key复核201、结果一致且无重复事实。HTTP38／44、累计SELECT66／128；170单次部署、18行有限fixture、单角色6项DEPARTMENT Grant及684bytes合成PDF保留，两会话正常退出，3101／5174空闲、自身锁释放、源码clean。原Runner08:05:06–08:05:56UTC完成，本批不再追加运行；主控已核29份普通结果文件，原失败和私密证据均保留。仅核心闭环通过，完整verify／NT006／回滚竞争及额外负例未验；5次已计额GET缺独立响应事件、旧closure累计14的元数据勘误均见[验证记录](spec/v0.1/VALIDATION.md#2026-10-20-ld008最小核心真实验收通过)。Current保留本批收口，Next不自动启动，旧额度不恢复。

2026-10-20 LD008 v2原窗口补审已关闭I-MODULE-01，Spec／Quality均ACCEPTED C/I/M0，v2 35／35与原版17／17哈希匹配；主控已回读33份普通文件，私密payload未读。已按用户“离线通过然后正式验收”同一批准向唯一原Runner发阶段二GO，未等待重复批准：只用v2固定执行器和c92源码，从现有170＋15fixture继续，新窗口15min准备／30min应用／总45min，首正式异常停；不重迁移／重建／重置凭据。GO发出时正式结果尚未回报，不能称页面或归档通过；历史SELECT35／128、44HTTP未消费，以Runner实际新回执更新。

2026-10-20 阶段一原source-only复核定位唯一I-MODULE-01：Playwright worker／loader重载core.config会重复创建application-start.json并EEXIST；Spec C/I/M0/0/0、Quality0/1/0，原发现green不能代替正式worker加载验证。原Runner已在同一用户离线完整修复授权内窄修整个main初始化段，worker只校验复用原计时／锁证据，不刷新期限；不启动正式场景、不新增测试权限或业务写入。补齐实际配置重加载回归后仍由原窗口仅补diff，不另建验收工程。

2026-10-20 LD008验收执行器完整兼容修复已离线通过并冻结，尚未正式运行：原生Node导入／显式CLI加载均PASS，实际受保护Playwright发现恰1项、exit0，callback／webServer／PG／业务HTTP均0。业务用例、snapshot／fixture、时间守卫字节保持，c92源码clean；原Runner新清单SHA3b80d02d…203d，主控已逐项核15份普通文件，未读私密payload。旧import.meta及后续顶层await两次发现失败保留。用户最新明确允许先完整修复并离线迭代通过，再正式验收；已交原独立窗口source-only补核，闭合后按同授权给原Runner阶段二GO，无需重复询问。保持170＋已提交15fixture断点，不重迁移或重建；累计SELECT35／128、HTTP0／44，正式新窗口15min准备＋30min应用／总45min，旧绝对截止不冒作新窗口。详见VALIDATION；正式业务仍未通过。

2026-10-20 LD008 restart2已在测试发现首异常停止：真实时间守卫离线PASS，169→170官方单次exit0、首15fixture（1INTERNAL／1角色／6DEPARTMENT Grant等）提交，S1完整170及限定对象通过。collection exit1／0测试，state.mjs的import.meta在Playwright加载模式下报Cannot use import.meta outside a module；callback／webServer0，CLIENT三行、登录、上传、源业务、页面归档、原键复核均未执行。累计SELECT35/128（历史14＋新S0/S1共21），44HTTP全未消费；连接锁释放、服务未启动，170与15行不得重做／重建。旧失败保持，父级已报告用户并申请仅模块加载修复及断点恢复，尚待批准；主控只记录，不修复、不重试、不新增DB检查。

2026-10-20 LD008 restart1再次按首异常停止：离线阶段分支PASS且0运行时调用，真实S0用11SELECT通过169／空业务／后台0核验，累计含旧3为14/128；随后preflight-and-migrate.ps1第15行把ConvertFrom-Json已生成的DateTime转文化字符串再Parse.ToUniversalTime，错误将07:27UTC判成前一日23:27，误触准备超时。实际窗口未到期；原STOPPED_PREPARATION_DEADLINE摘要保留，由diagnostic-addendum纠正为执行器时间解析错误。170／fixture／login／upload／HTTP／services／页面／原键复核全0，连接和锁释放。主控仅核现成9份manifest与附录，未修复或重跑；父级已报告用户，新恢复尚未批准。

2026-10-20 LD008核心验收已在S0首异常停止：原Runner06:54:26UTC开始，候选自身Prisma生成／prepared双构建exit0；07:01:02只读计数UNION提前引用170才新增的lead_no_evidence_batch_receipts，触发42P01。现有169账本已读取匹配，但空业务／后台核验未完成，不能称S0通过。该错误归ignored执行器阶段查询，不是已测业务或170 SQL失败；170尝试0、fixture0、所有HTTP／登录／上传／服务／页面／原键复核0，仅已发SELECT3/128（含失败句）。连接与自身标准锁释放，原库卷与失败证据保留，未修后重试。主控已核8份停止证据bytes／SHA；详情见VALIDATION。本轮停止，原期限未延长，后续修正和恢复须明确指派。

2026-10-20 用户已正式批准LD008最小核心验收（Sentinel_c2d579d8ee7c8191b097f31609854f8e）。主控已核原Runner idle，唯一验收目录从7bef正常fast-forward到固定c92ad7ae／tree5254bb35并保持clean，完整批准原文已交原“验收独立环境快捷操作”任务；不是第二执行者。原Runner06:54:26UTC开始15min准备，候选自身正常生成／prepared构建均exit0；170迁移、18行fixture、登录、真实页面和原键复核结果尚未出，不预写通过。仅新15439、两身份／1角色6Grant、2合法线索／684bytes PDF、44HTTP与128只读SELECT，应用3101／5174最多30min、总体45min，首异常停，原R2和旧额度不动。批准提案正文与manifest保持固定原字节；下条“待新批准”为此前提案阶段记录。

2026-10-20 LD008最小核心真实验收提案仅离线固定：候选c92ad7ae、新15439库169→170一次、1INTERNAL＋1CLIENT、1角色6项DEPARTMENT Grant、最多18行有限fixture、两条合法源线索一次归档并原key复核。唯一纯合成PDF684bytes已本地固定，未上传；拟44程序HTTP、4有限只读快照，应用3101／5174生命周期最多30min、总业务45min。准确对象manifest／材料hash／范围与停止边界见[固定提案](superpowers/plans/2026-10-20-real-acceptance-run-plan.md#2026-10-20-ld008最小核心验收固定提案待用户一次确认)。本轮无账号／口令／Grant／DB／服务／登录／真实API操作，不新增开发或测试工程；仅待用户新批准，旧3身份48请求草案被本核心范围取代。

2026-10-20 CORE-LD-008已完成已批准的离线源码／纯测试／独立复审：主控固定b14d6840／tree5bc84c69，后11＋前8精确接入，最终两轴ACCEPTED C/I/M0，版本上界M-LD008-01已补红绿并关闭。主控实际后端12套309项、前端10文件151项及Prisma／快速静态／17源格式通过；本树后端prepared与前端bundle双构建亦通过，Vite大chunk警告保留。169原SQL未改，170仅文本未执行；单条、批推、CSV及原ca015保持。新15439另一获批范围已一次官方deploy169成功并保留，业务账号／Grant／session均0，不重复运行；精确回执与未批准的下一次身份／Action／合法源／请求范围见[验证记录](spec/v0.1/VALIDATION.md#2026-10-20-线索批量不取证归档离线交付与新169环境)和[后续草案](superpowers/plans/2026-10-20-real-acceptance-run-plan.md#2026-10-20-新15439环境结果与批量不取证归档后续申请草案)。真实归档／170／页面尚未验证，旧额度不恢复。

2026-10-20 用户确认CORE-LD-008线索批量不取证归档的代码／纯测试／独立复审，与固定7bef339f新隔离169迁移并行。两个原作者已分别切独立7bef分支，原Runner获指定新acceptance目录；三条派发均成功，模型参数gpt-6.1-sol，实际进程／结果待各窗口回执。Current已统一LD008，微合同见路线图。业务作者不执行DB，新170文本不混入169；Runner仅dev-cor-csv-export-acceptance／127.0.0.1:15439／独占卷，原R2／账号／Grant／服务／登录／测试额度不动，任何冲突或首异常停。

2026-10-20 CORE-CL-002导出与SD-61公证已完成独立开发树源码组合，固定业务候选41d8a921／tree19881826；原独立Sol累计Spec／Quality均C/I/M0，三finding已闭合。主控实际后端303项、前端405项、check:fast:prepared、48源格式及双构建通过，Prisma仅validate／generate。源码／纯检查交付，不表示真实导出或迁移验收；准确证据和剩余权限／数据范围见[验证记录](spec/v0.1/VALIDATION.md#2026-10-20-公证与案件csv导出组合离线交付)。ca015／R2／旧CL与CSV准入不变，未授Grant或复用旧额度。

2026-10-20 公证原d8ab9b3e已在原窗口完成与开发34b1560c的离线源码组合：625项不同纯测试、三处prepared类型和静态通过，独立source-only审C0/I0/M0。主控现接入原39源及SD-61文档；三处源码自动组合，五份状态文档逐项保留开发主线与公证契约。开发34b至接入前仅五文档变化，不借此声称当前含导出新源码已测；后续最终组合另核。迁移当前仅文件168，新增导出后为169，旧真实165/166/167准入不放宽。原公证树和ca015/R2不动，无迁移／Grant／服务／真实页面验收。

2026-10-20 用户05:06:56 UTC明确同意案件列表CSV导出首片，现CORE-CL-002（UXQ-04B首片）由原后端Sol与原UI Luna在独立case-list-csv-export-backend／frontend工作树并行实施；共同base34b1560c，旧CL成果／ca015／公证不动。冻结[最小合同](superpowers/specs/2026-10-20-case-list-csv-export-contract.md)：内部现有可见范围＋独立case.export、同步同快照最多1000行、七业务列、公式注入／编码／转义保护，新增权限目录0Grant，不做新统计或通用导出平台。原独立Sol已核接口合同无阻断矛盾，代码固定后补审；纯实现进行中，未执行真实导出／迁移／环境／权限变更。该条为开工记录；公证后续原窗口恢复、已测组合与本轮收口以顶部新记录为准。

2026-10-20 固定v5只读资格已按用户04:51:17批准完成：原Runner04:54:03–06 UTC实际10SELECT、S08因数据不足跳过，QUALIFICATION_MISSING／exit2，无SQL异常。原R2／165账本／H42 active84Grant和rev2／96CV元数据匹配，观察窗内清理／调度候选0；原会话差异保持。缺的是3个forbidden候选的获准凭据引用，以及23案（mine3）法院案号全null和字面字符正样本0，完整query／page期望未生成。连接／锁释放、登录／服务／写入／迁移／权限／copy0；不继续盘点空字段，不改真实留存案，特殊字符边界不阻塞其他核心用例或无关模块。summary8b09db00…1687、manifest939d6506…245均本地核同。详情见[执行结果及下一步](superpowers/plans/2026-10-20-real-acceptance-run-plan.md)。

CL源码仍clean aa0e33d76ed4b482687783c1b34eef46c03cfa90／tree7966e1b9da97cee7e9db5d6469a39f83689c83cd，六文件增量两轴0、18/18纯测及类型静态通过；本树先前正常build及874产物按编译输入不变复用，pin=null，未接ca015／main。CSV原目录clean9c04严格166原raw保持。并行原公证d8ab离线集成检查派发因AbsolutePathBuf路由错误未送达，不换路径重做；用户须在原公证窗口恢复。独立reports_business_scope已完成报表业务只读边界核对：现有列表计数／结算／证物不重做，受权筛选清单导出还需权限／字段／快照三项裁定，未编码新规则。原CL作者正只读拆分可先验核心与隔离合成数据方案，不新建验收框架或消耗旧额度。

2026-10-20 原R2已在原验收窗口直接人工授权后正常启动一次healthy，旧锁可恢复归档，Copilot和其它锁未动。只读快照核165表5711行：164表PK／行hash一致，auth_sessions同一旧行变化1、无增删；165成功迁移及唯一resolved历史失败、序列一致。另批1SELECT定位原H42会话当前已过期且整行仍匹配after哈希；历史字段及请求因果不可还原，原差异继续保留，不覆盖／回滚基线。随后获批的剩余结构／材料只读已PASS：冻结catalog及四材料表一致，96个登记CV与377个物理文件stream SHA／size匹配，281个未登记文件原样保留。结果20fbf07a…84a26、manifest aaf51db8…0bd03由主控读回匹配，连接／锁释放；多窗口不是同一原子快照，未重采全165表，也未盘点CL真实数据资格。当前仅离线整理并审查合并执行单，列清NT006、CSV／CL隔离目标、登录／会话维护、构建／服务／HTTP／页面及保留预算，不是运行授权。具体证据及准确缺口见[验收阻塞交接](superpowers/plans/2026-10-20-acceptance-blockers.md)。

2026-10-20 CSV用户人工发现脚本七项hash及Node24.21.0／pnpm11.27.0匹配，恰1文件1测试、exit0，原Temp配置保留；只关闭人工加载发现卡点，Agent原两次策略拒绝仍记录、不再换路／重试，未执行CSV迁移回调／业务。CL167、公证独立166并集为168，不能混链。完整verify含NT006真实owned DDL／fixture／清理，新真实测试额度仍须单独批准，旧耗尽额度不复用。

2026-10-19 客户详情二级内容及按钮语义已离线交付：原UI唯一作者两文件，首审M-01同页书签外层可见性已补红绿并由原独立Sol关闭，Spec／Quality均ACCEPTED、C/I/M0。主控固定90bc74d6／tree d35e4e53实际11份相关组件183/183、check:fast:prepared及格式／Spec／严格context／diff全exit0；后续只补结果文档和快照。联系人与权利主体按原窗口回报的人类选择合并，两个旧hash保留；合作与负责人仍常驻、各组权限／草稿／pending／unknown保持。原CL六WIP保留，实际证据和未验边界见[验证记录](spec/v0.1/VALIDATION.md#客户详情二级内容与按钮语义2026-10-19离线交付)。无DB／环境／真实页面验收或新增额度；其他详情总体队列、CL真实验证、CSV拒绝均不因此关闭。

2026-10-19 CL原验收任务的只读前置计划已完成并读回，SHA5a35c711…56e1b及五个源码锚点匹配，准确缺口已同步[验证准备](superpowers/plans/2026-10-19-case-list-query-preferences-validation.md)：完整verify内NT006真实DDL／fixture尚无新运行授权，CL167／CSV166需分开，专属helper／spec／config／数据与请求预算尚缺。仅ignored计划，不是运行授权。下一项拟选客户详情真正二级内容，向原UI任务的只读派发被自动审批拒绝，用户具体批准待回复，未启动／未换路重试；不能称新批并行开发已运行。

2026-10-19断连任务对账已核原三任务、候选／WIP、CSV阻塞、公证d8ab、ca015和Demo后续队列，详见[任务对账](superpowers/plans/2026-10-19-task-reconciliation.md)。排队／未加载不当作丢失；执行结束日期历史倒序数量未找到后续成功回执，补记待核而非0；其他详情页层级、按钮语义与字段对齐仍须各模块交付前验收，不随本片关闭。对账未执行任何运行时动作。

2026-10-19 CORE-CL-001（UXQ-04A）离线源码候选已收口：固定f2551344f2914b3f75b8cfefb8a6521ed7e5975a／tree423cb4262632ed530f108c80bf2515455aa88413，后端17、API4、UI6及兼容纯测试2共29源累计独立Spec／Quality均ACCEPTED、C/I/M0，M-01与I-01已由原窗口关闭。最终组合11份前端489项、前端／根类型、架构、27源Lint／格式及双构建均通过；后端8a63的Prisma校验／生成、后端类型、6套180项和两份纯测试49项在795份相关输入逐hash完全相同时限定复用，不冒新HEAD重跑。原API系统max_output_tokens故障已同任务同模型恢复；321为案件API单文件，另5偏好测试，总326，旧325后仅新增1测试，字节核对无删除／覆盖。迁移167仅文本，旧CSV166／EF161／HTTP165真实helper与旧SQL不改。完整verify／NT006、PG／迁移升级／真实HTTP／浏览器尚未运行，不能标功能正式验收；运行边界与CSV策略阻塞不变，H42、人工数据、公证d8ab和ca015保持。证据及新额度待批范围见VALIDATION和[验证准备](superpowers/plans/2026-10-19-case-list-query-preferences-validation.md)。

2026-10-19 HTTP两文件候选原独立窗口已正式ACCEPTED C0/I0/M0，已按精确raw接入开发集成树；作者49/49，开发组合HTTP/auth/store/CSV API/列表页5文件121/121，前端/根类型均通过。原CSV API/宿主两项早已关闭，未重复实施。下条“HTTP待补审”为本轮较早记录，以本条及VALIDATION最新证据为准。CSV discovery依然两次拒绝后的BLOCKED，人工交接只准备不代跑，ca015及真实验收环境不变。

2026-10-19 CSV discovery 原动作及用户批准后的唯一重试均在进程创建前被策略拒绝，状态仍为 BLOCKED，临时配置/发现/callback 均未执行；不换 Task、包装或额外提权重试。已只读核对完整 import 顶层行为，并准备[用户人工发现交接](superpowers/plans/2026-10-19-csv-discovery-manual-check.md)：7 项原工作树哈希、唯一 spec、独立 Temp 配置、`--list`、精确单文件清理和无秘密回报；仅准备，没有代跑。HTTP 会话隔离原作者已冻结 http.ts/spec，两文件 raw 45e57e0a…e91b91 / d56e4436…745795，RED5→HTTP/auth/store49/49、前端/根类型及定向静态通过，已交原独立窗口补审，尚未取得结论。EF 文件名换行旧批准补丁 2fd84bd2 已仅接入开发集成树为 2a5a84fc（两文件），21/21 组件测试通过；此前“已集成”的范围描述不准确，本次已实核并接入，但 ca015 运行树未接，不称390px浏览器验收通过。未执行数据库、迁移、HTTP、浏览器或新真实验收。

2026-10-19人工测试后只读基线续办完成：原runner首次自有查询误用不存在的material_references.ref_count而42703停止，原失败保留；依据真实schema修正后仅续材料小集合/物理字节和后台候选，未重做已完成165表哈希。当前全库快照为88Case、231Lead、96CV；材料续办96CV/110真实引用、377物理文件stream SHA/size及reparse检查完成，281未登记文件原样保留，材料四表与前次完整快照一致并明确两个时间窗口。开庭与材料清理四分支候选均0，H42保持84Grant、role/authrev2；0数据写入、清理、服务停启。续办summary SHA02f080c7600a50cd200b196924ab2c4dd50e5bf55168e458c85b86a25c0af4ee，manifest SHAb275935a2e2d0092dd5377f618fd669832a8fe6740f30cb5f328fb0e083e9d7e，证据在ca015的.local/manual-test/post-manual-baseline-20261019/continuation/。用户手测反馈问题尚未给细节，未记验收通过。后续实际实施另派原API窗口，仅http.ts/http.spec.ts修已登记迟到401与CSRF跨会话竞态；旧leads WIP保留，不改公证39源或运行环境。公证只读准备由独立子任务完成初稿，迁移语义/字面hash表达式勘误单独v2中，未以未冻结POST示意预算申请真实执行。

2026-10-19 CSV owned-schema辅助四文件已在原作者修复后由原窗口补审通过，Spec/Quality ACCEPTED、C0/I0/M0；初审三项Important（URL凭据泄露、回滚覆盖首错、累计预算缺失）均关闭，原REJECTED与红色反例保留。已核四份raw一致并接入，作者15/15纯测试、根类型及定向静态通过；每场景2分钟/整体6分钟、原连接终止和真实PG回滚效果仍须未来有限实库验证。新候选native Playwright --list整条临时配置命令被自动审批blocked by policy且进程未创建，未换入口重试、未借旧发现冒充当前通过；需明确批准原动作后才能补发现。用户已结束人工测试并反馈有问题但细节待提供，本轮不记人工验收PASS；原runner只读重新封存当前数据/材料，全部保留用户变化，不回滚旧snapshot。公证独立只读验收准备另由notary_acceptance_readiness负责，39源不改，未混入CSV或ca015；原可见公证续办窗口因AbsolutePathBuf路由失败未送达。隔离工程方案已提交0443cf7b，仅申请优先复用停止开发容器/独立卷，未启动或创建数据库、凭据及权限。

2026-10-19人工测试账号业务权限已实际补齐并独立读回：原R2/public165、ca015 f6e3a82f和原H42专用角色不变，仅追加42项DEPARTMENT业务Grant，原42项ID/行完整保留，总84；role version与该用户authorization_revision均1→2。其他安全行、凭据、assignment、membership、session保持，未假造管理员业务audit；无服务重启、迁移、自动登录或业务POST。用户需用原账号退出重登；结算中心/证物已有独立路由和导航，缺权限导致入口隐藏，不是尚无页面。新增角色/团队/凭据安全管理权限未开放，权限补齐不代表所有模块已真实验收。提交回执SHA f39c27e07119f29a9f43c0d4f96a4263ae2659bd5f9517e04ee37f7f6ba1a2cc，独立读回SHA 324b300f0fd2f03b53f3912966c86fc0d1a435f5a97d55f4baffe86c8e8bb0a0；普通证据在ca015的.local/manual-test/h42-business-permission-apply-20261019/。开发/人工环境仅代码与构建目录独立：当前人工服务使用R2 15438；主开发配置55432但未运行，不能声称已具备两个同时可写的独立运行库。人工窗口期间只并行离线源码/纯测试，绑定R2的PG/完整verify内NT006/迁移/第二服务仍暂停。CSV owned helper四文件由原后台Task离线实施，未执行SQL；公证未混入当前版本。

2026-10-19原“复审线索CSV原子导入候选”窗口已实际完成固定8533c47abfb2654b515fbaf6d05016e342270398／tree51652a8d764e2ab25d8831aa1042581237f50744补审，Spec与Quality均ACCEPTED、C0/I0/M0；I-CSV-RESPONSE01及I-CSV-RECOVERY02正式关闭，无新增finding。四源冻结哈希与交接一致，其余21源未变；原API27/27、页面45/45（含恢复8/8）、组合前端／根类型及定向静态／文档检查通过，不冒称新全前端集合重跑。原39的REJECTED、红绿失败及83份原证据保留，补审回执与精确复用在.local/csv-review-followup/。此后只补四份收口文档及snapshot，业务源码不变；CSV代码修复与源审交付完成，但完整verify含NT006／真实SQL／回滚竞争／登录和页面仍未执行，不能标完整Level3业务验收。无待用户处理的代码修复／派发权限阻塞，后续真实验收仍须另批有限方案，旧额度仍0；未push、未合ca015或公证。

2026-10-19按用户明确授权完成原两Task最小修复并接入：API严格接纳真实新建投影evidenceDecision:null、缺项／额外项／非null仍拒；恢复的所有未确认成功拒绝保留原body/key及互斥，只有当前身份／授权／路由一致的真实成功才结算。原API真实shape RED7失败→27/27，原页面RED3失败→恢复8/8及整页45/45，各自类型／Lint／格式通过；主控首次组合前端和根类型均exit0。仅四份前端源变化，后台／SQL／依赖不变，原后端132结果按输入不变复用，不伪称新全前端集合已重跑。待原独立窗口对固定新候选补审，不能把作者修复报告记为finding关闭；本轮真实库／HTTP／登录／页面／迁移／Grant／服务／push均0，ca015和公证保持独立。原REJECTED和全部失败／83份封存证据保留，补充证据在.local/csv-review-followup/。

2026-10-19最新独立复审已审最终39b6367d，Spec／Quality均REJECTED（同两项Important，合计C0/I2/M0）：CSV成功白名单漏后端必返evidenceDecision:null；原成功批次失权恢复409可能错误清除原body/key。两项已只读核实，原2613／132测试通过事实保留但未覆盖此组合，不再以降级C/I/M0代表当前已通过。CSV从未迁移或真实运行，ca015／公证未改，暂无已完成业务受影响证据。原API修复派发被自动审批拒绝（缺用户明确派发授权，未送达），其余作者／复审不重派；主控仅保存具体修复提示与证据，待明确授权后按原作者最小修复及原窗口补审。真实额度仍0，禁止合入ca015、push、迁移或页面验收。

2026-10-19完整CSV代码准备已完成无DB检查，最终源码 `bfa3da4f2f190b9a9e44909c46d8d8ed844678c4`／tree `24517fc44ad04b0449772fea31ce3022c009ac73`，相对4885共25源。原两卡点（回执关联、变换前90KiB）及后续日期／来源兼容、规范化响应、未知请求／路由互斥、URL边界均补闭；隔离同模型家族降级审C/I/M0，外部独立Sol最近一次因容量失败、尚无成功回执，仍Pending。Root前端142文件2613项及bundle、后台最终5套132项、类型／Lint／格式／架构／Spec／strict context、正常Prisma校验／生成和后端构建通过；最后仅SQL／直接spec两源变化，前端及构建按精确差异复用，详见VALIDATION。无待用户处理的权限或依赖阻塞；完整verify含NT006未运行，SQL／真实回滚竞争及页面未验。真实额度0，ca015和公证不动；后续有限草案须另批，不恢复旧额度。

2026-10-19用户已批准继续Demo完整CSV导入代码准备，以4885c334为基线。最小字段／名称／原子提交合同已冻结，见同日lead-csv-import-contract计划；复用原解析5530（新adapter2）、原预览9784（名称2＋API2）、原宿主b4e5（host／recovery／列表各2）并新增唯一后台Sol任务01a152ae-0eae-79a2-b438-82aaf0a3bbb2。三个原树均由Root安全保全旧源并同步基线，后台独占lead-csv-import-batch；Root只协调、独立审、Git及正式文档。此为实施派发，不是功能或门禁通过。ca015／公证保持独立，真实库／登录额度0、不得推送或删除依赖缓存；旧安装失败和处置限制继续保留。

2026-10-19 CSV三项纯准备已交付到独立集成候选 `8f4db1ec95ea2bf0ca8cb61aa22960f23450651e`（tree `b2add38943091d0dbef1220f150e93353a7b6ceb`）：词法解析、唯一预览会话／面板和注入解析器的宿主共8源。最终累计Spec、Standards均ACCEPTED、C/I/M0；宿主测试类型三处错误修正后，前端类型、140文件2571项Vitest、前端Lint、8源格式与bundle实际通过，前后输入不变。原C树安装失败和宿主诊断结果保留，不以本D树结果回填；本地缓存删除偏差与历史影响证据限制见VALIDATION。只交纯准备，不含业务列／身份／多商品适配、可读名称、生产挂载及批量写；ca015仍clean f6e3a82f，公证d8ab独立，真实运行额度仍0。下文待审批／未过门禁均为较早阶段记录，以本条及固定候选验证记录为准。

2026-10-19CSV修正静态补审已关闭原两项finding：固定面板raw `6f51bc6c...f5f65`／spec `bdf05628...a8485`，独立Standards及Spec均ACCEPTED、C/I/M0；仅静态结论，真实组件事件测试和最终标准前端集合待原Task正式沙箱审批，不借旧输入类型结果。解析Task `01a15278-9adf-7ea1-8ecb-449f7d2805b5`（5530树）独占新parser两文件，先做带显式资源界限的纯UTF-8／CSV词法层；宿主Task `01a15278-e298-7641-b60e-f64fe9433256`（b4e5树）独占新ImportPanel两文件，以注入parseFile接口和原会话模型准备取消／换文件／迟回调／明确选择，不接业务写。两树均由Root干净快进c83d5972；多商品、身份映射、疑似重复和批量事务仍须最小合同，不冒称完整CSV或复用已耗R2额度。

2026-10-19离线补证已完成：封存的e684实际165表快照、精确两Lead主键映射、counter与closure共8输入经原hash核验后，旧比较函数仍报CASE_DIFF，修后函数通过，5个内存反例继续拒绝。独立Spec／Quality两轴ACCEPTED、C/I/M0；仅关闭此次检验器误报，原正式exit1不改，不声称新tree整段页面通过。登录／HTTP／DB／capture／服务／新增业务及材料文件均0，原Runner继续停止；无需为此补开真实只读登录额度。CSV累计4源的独立Spec通过，Standards提出上海时区显示与Element Plus控件两项，原Task正在两文件最小修复；离线冻结依赖安装已实际exit0，最终标准前端集合待修后稳定输入。解析适配与宿主各独立Task先冻结接口／唯一文件所有权，不动共享API／schema或真实库，公证d8ab9b3e保持独立。

2026-10-19独立CSV准备交付：模型9659a600／23纯测，纯预览面板c83d5972／15组件测试及定向类型、Lint、格式通过；四源独立，未合ca015。作者自审＋主控定点复核关闭选择快照伪造及三种旧VNode回调串批次问题，未配置独立完整CSV功能Review。原树依赖网络装配失败保留，使用同锁参考工具链的结果不代表标准frontend门禁；CSV字节／列、客户主体可读名称、宿主与批量写事务仍未冻结。CASE_DIFF补证仅规划：优先零登录／零HTTP／零DB的封存快照离线重放；若需要真实页面只读补证，另申请1登录、0新业务对象／0业务写／0文件，复用原两Lead，准确范围见原一次性清单。本轮未运行任何补证或追加权限。

2026-10-19最终页面断点：EF原案1/1已通过；Lead在e6845104完成2创建＋1批推，三业务响应均201，列表／详情／刷新待审核v2及正常退出均通过，但dispose检验器误用EF的CASE身份锚，正式结果仍FAIL／exit1。独立closure核165旧行、权限、96登记CV／377物理文件保持，仅获批2Lead及关联事实／回执／4审计／1已撤会话和当天计数行增量。原两页所有登录／业务额度已耗尽，原Runner已停、端口和锁释放，不再运行。最小helper修复仅将CASE身份条件限定EF，保留Lead零新增Case及旧行／LeadID／counter守卫；RED→25/25纯测、定向检查及独立双轴C/I/M0，不追改原正式FAIL。新增真实操作必须先另定准确额度。CSV纯预览UI仍在原独立Task准备，不依赖验收库。

2026-10-19最新实际结果：固定2bf4b14b的原案EF页面1/1通过，额外1登录及2反馈POST已消耗并封存，当前反馈revision2；Case仍EXECUTING/v3、来源不变，新session正常退出。165旧行仅增加获批的1session、2反馈版本、2回执、2审计；96登记CV及本轮全377物理文件保持。随后Lead在服务前报PRESERVED_EF_ROWS，0登录／0POST／0Lead，原H42的1登录、2Lead、3POST仍未消耗。两阶段closure通过、端口及锁释放。已定位Playwright子进程重载配置丢失本进程argv选择器，原配置回退同时校验EF；helper的Lead分支本身不走EF checkpoint。正在固定Lead专用配置，不放宽旧行守卫、不重跑EF。证据与限制见VALIDATION。

独立CSV纯预览模型已提交9659a600（仅两源），23项纯测试和同锁参考工具链的定向类型／Lint／格式通过；原目录依赖安装因网络失败，标准前端／context门禁未通过。取消、换文件和迟回调隔离，以及不可伪造的明确选择快照已实现；CSV字节／列、多商品表示和最终批量写事务仍待冻结，不代表完整CSV导入交付。该候选与公证d8ab9b3e均未混入当前165验收树。

2026-10-19文件准入接续：2ff863a9的真实只读probe已通过原案LIVE，停于PRESERVED_EF_FILES；96份登记CV字节仍全部吻合，私有根另含281份未在该登记集合的旧物理文件，共377份。helper误把全根计数等同96；只移除此等式并强化封存ID唯一性，仍逐项核96个DB路径／SHA，完整保留本轮全377 before／after及新增0。281文件mtime均为10月15日且无reparse，但缺原运行时刻全集封存，不能声称自原run不变；不删文件、不补数据。三源pure24/24、类型／Lint／格式及原Reviewer C/I/M0，真实前置仍待原Runner确认。独立CSV契约Task已创建并使用独立工作树，先仅新增纯预览会话模型／测试；当前165验收、公证166和导入后续事务各自隔离。

用户日常主线已再次确认：运营内部导入线索并关联客户→运营推送对应客户→客户审核确认→运营继续公证和案件→结束结算归档。客户不提供线索；手工录入不冒充CSV导入已验。逐阶段实现／待验／缺失及继承、追溯要求统一并入原一次性验收清单，不增外部角色、迁移或真实写入额度。

2026-10-19精确根因：0cd41fc4的受保护只读probe已越过源链／capture／PG／ledger／actor／165行，明确在PRESERVED_EF_LIVE拒绝；摘要e84c0473917ff845cfcc6c99e47d14e8b30ff2b75ccdc611579974ef1544acb9及closure已核，0服务／session／HTTP／写入。原Owner与Reviewer独立确认helper把material_references筛选和断言误写为大写CASE，实际mailing／filing两强freeze均写小写case；audit_events的大写CASE是另一表契约。8份既有私密facts hash及其余Case／来源／回执锚点均吻合，无需新查询或修改数据。仅修helper两处精确字面值并补实际读SQL／生产契约回归，仍拒大写／混合类型／错Case或CV；审查固定后再由原Runner只读确认，成功才恢复未消耗页面额度。

2026-10-19前置诊断接续：固定22cd51e8已交原Runner；第一次在自有普通Node前置额外调用受保护prepare被拒，修正后正常protected入口仍于webServer／回调前报告通用MINIMAL_PAGE_PREFLIGHT。两次均0新session／0HTTP／0业务写入，165表旧行／catalog／sequence和96文件保护收尾通过，原剩余额度不变。已实读授权、封存证据、源链、普通proof和既有fingerprint key均通过；现有catch丢失底层错误且stderr整段正则排除数字码，尚不能认定DB或产品根因。原Owner只补phase／code／causeCode白名单诊断及纯反例，原Reviewer定向补审；下一步原Runner仅在protected入口做强制list、无服务／回调的只读probe，取得精确根因并修复后才恢复EF及后续Lead，不盲重试、不重复询问未消耗的登录授权。

2026-10-19 checkpoint代码已固定8c1bc8c761a726b4a187e6daf6b5c0863cca9e54，仅原五份验收文件；独立Sol对最终五raw终核C/I/M0，关闭额外表漏检、分页GET误拦与文案编码问题。直接pure26/26一轮、最后helper18/18、root类型及定向Lint／格式通过；原EF入口现为已保存Case专用，来源／上传链不再可执行。下一步封存文档／快照后固定完整候选，生成绑定真实批准／五hash／HEAD／tree的ignored receipt，再交原Runner今日前置和先EF后Lead；新增登录尚未执行。公证166链只做独立准备，不混当前165。Demo五包和M00–M10证据边界已同步路线图，长期／待核范围不计本轮新增任务。

2026-10-19授权已补齐：用户02:01:49 UTC消息Sentinel_99b86fc7c7ac81918193c5af43f85438明确允许补1次EF测试登录会话，父级已完整转交原文。用途仅复用原Case／filing／文件完成原剩余2反馈POST，不新增账号／Grant／Case／文件／上传，不挪用H42原1session／2Lead／3POST。完整证据已交原Runner并注明暂非GO；主控继续等待checkpoint纯验证、独立审查及精确候选，今日前置通过才由其先EF后线索、首异常停。此前“缺额外登录批准”为历史断点，不再重复申请。

2026-10-19准备续办：父级明确批准在等待额外EF会话答复期间继续原案checkpoint代码／纯验证／独立审查，以及公证d8ab9b3e独立集成准备与最小真实验收计划。原EF失败只停止该次运行，不暂停这些已批准准备工作。checkpoint必须绑定原摘要566b1f70、精确Case／filing／三来源回执／两文件与当次after，区分真实priorConsumed和当前发送；缺额外登录授权回执仍在capture／webServer前拒绝。本轮仅允许准备，ca015保持dadb，不执行新登录、HTTP、迁移、Grant或公证记录写入；Demo差异和其余模块按实际证据层级补核，不扩简化业务范围。

2026-10-19 EF测试流程窄修已固定：本地提交a4bf37923b4162c8aca6369bccd0e648a0306adf仅改原页面spec及直接纯测试。来源准备成功后点击现有“刷新”，先监听新列表GET，再等待该Request自身response为200，保留原精确案号可见断言，避免接受刷新前慢请求的响应。实际纯测试4/4、两文件Lint／格式、frontend及root类型、diff检查通过；整体typecheck尝试在backend Prisma generate的用户级engine utime EPERM停止，未重试生成或改缓存。未执行浏览器／DB／HTTP，也未更新ca015的dadb候选。修复不允许整份spec重跑；原Case／来源／文件额度已消耗，真实续验仍须严格checkpoint与额外1个EF登录会话授权，保留线索原会话额度。

2026-10-19公证提交结果：用户在原窗口明确授权这一次require_escalated，原Owner正常提交d8ab9b3eb3700f9e3fc67b2f33b0e2ca27da2361／tree dfd7bc7517a012602d05928bc915ea9180dc14a3，parent cfb3d2b3。主控已只读复核commit恰39路径、39源hash全同已审manifest6537c55c、原树clean；没有删锁、改ACL或换目录／账号。格式M1已关，静态C0/I0/M0，不当作真实DB／HTTP／页面或迁移通过。公证所有子任务已结束，主控仅登记交付，未合入ca015、未启动后续实施；此前权限阻塞保留为已解决历史。当前开发仅准备EF测试编排窄修，真实原案续验仍待额外EF会话及严格checkpoint固定，不自动复跑。

2026-10-19真实断点：原R2正常start一次healthy、今日全前置通过后，EF先完成1案合法来源（Case6c151c42-3054-466b-9a0e-a8daaf99fbde／CA-20261019-0001，EXECUTING/v3）、3次来源业务POST及两43byte文件的4上传阶段；列表案号定位超时即停，反馈POST0、线索未开始。原session已logout204并精确撤销，旧行／94原文件／权限／六EXPIRED保持，服务端口锁释放，dadb clean；摘要566b1f70原hash已核。只读trace显示两次成功列表GET均早于创建，立案后至断言无新成功列表GET；spec只点当前/cases侧栏便找新案，产品已有显式刷新load，现证据支持测试流程陈旧列表假设，不定性产品过滤／持久化bug。拟在独立准备树仅修E2E刷新编排及直接纯回归，冻结运行树不动。真实续验须复用原Case／filing／三成功回执／两文件，不能重跑来源；原2会话已用1且退出，剩余H42会话保留，恢复EF需要额外明确1个登录session授权，业务尚余5POST且上传余额0。精确续验草案见原一次性计划的当日断点段，不自动运行。

2026-10-19口径与公证更新：此前“至少15包”混入长期／延期／外部集成，不作为本次运营Demo剩余数量，已在路线图撤回并按原11项逐项标来源和是否阻塞。已知产品差异下限为5包（CSV、合法批归档、误建删除／确认后撤销、案件合并组、服务端列表能力），另有报表、模板／整包数据、本地费用退款、其他批量动作等范围待核实；不以队列充当本轮新授权。用户已在原公证窗口恢复：格式M1与原Reviewer补审完成、C0/I0/M0，新39文件清单6537c55c逐项核准，仅格式文件新hash3079d188、其余38原样，staged0／无新SHA。只读权限诊断确认index.lock不存在，文件／目录非ReadOnly，.git执行器配置只读且可见继承Deny写规则；当前普通令牌不是支持Git元数据写入的审批执行上下文。最小处理是原目录精确39文件通过正常require_escalated审批暂存／提交，不改ACL、不删锁、不换目录／账号；本轮仅诊断未执行该写动作。原Runner恢复在途，不因口径盘点或公证阻塞重复派发。

2026-10-19后续：原Runner已完成ignored绝对testDir修正，原生离线恰2项、callback0／webServer0；首轮今日前置因原R2 running=false停止，未启容器、未连DB、额度0，摘要a438f60a保留。主控已向同一原Runner送达一次受限恢复续单：先核完整CID／镜像／卷／15438原绑定，正常支持方式只启动同一个原容器，healthy后重做今日全部前置；不能新建、重置、迁移、重复六行过期或自动清理，异常停。续单当前active但尚无实际命令／healthy回执，不声称容器已恢复或两页通过。公证提示词已由父级交用户，等待原窗口直接恢复，主控不重复派发。全域盘点按功能包给保守下界：至少15包未闭环（11待开发／待冻结＋4待补验），7组待核实另列；现有2条已批工作线与待验包重叠不另加，16能力域不是16个任务，生产发布条件单列。

2026-10-19恢复：用户明确恢复并行开发及原未消耗两页验收。主控今日实核ca015仍clean dadb0989、独立文档树54d97fee，公证cfb3d2b3的39文件逐项符合原manifest efea8516、staged0；昨日六草稿已成功过期，不重复写。原消息工具初始未暴露，随后恢复；已确认两原Task昨日idle后，唯一Runner续单成功送达。公证格式修复续单被自动审批以昨日暂停边界拒绝、未送达；安全替代的只读核对消息又报AbsolutePathBuf deserialized without a base path，未成功启动。不创建替代Task绕过，需用户在原公证窗口直接恢复。独立全系统Demo盘点已完成，覆盖01–27及M00–M10；最新有限验收优先于旧矩阵Pending，真实余项与依赖汇总于路线图同日总览。下一步由原窗口接单：公证只修格式／补闭审查并正常固化候选，真实DB另批；Runner先修自有ignored绝对testDir、离线恰2项callback0，再重新核今日日期／R2／165／身份／旧行文件／后台候选／端口锁及真实窗口，全部通过才沿原两页额度执行，首异常停。主控本轮未连接DB、写Grant、登录、启动服务、迁移或push；不将昨日零候选及预算状态当今日准入证明。

2026-10-18暂停收口：用户单独批准六指定upload_drafts过期，原Runner已精确提交OPEN→EXPIRED及updated_at，保留行和文件；独立后核仅六行获批字段变化，其余165表旧行／序列／身份权限／账本保持，并保存新基线，94份原文件字节通过。随后EF受保护命令因Runner ignored证据配置遗漏绝对testDir报No tests found／exit1、callback0，线索页未启动；不是产品验收失败或通过，未修配置重跑。页面新增会话／Case／线索／文件／业务POST／上传均0，原额度未用；无待注销session，本批应用进程／端口／标准锁已释放，R2保留。ca015仍clean dadb0989，公证改动未混入。公证原Task及三个子任务已暂停：cfb3d2b3基线上39文件未提交、staged0，逐文件hash与manifest efea8516全部一致；508项不同纯测试和快速静态门禁通过，但一处service.spec格式失败保留，最终context未执行，独立审查C0/I0/M1、非完整ACCEPTED。普通暂存因index.lock权限拒绝，未绕权或代提交；实际DB／Grant／迁移／HTTP／浏览器均0，无已知本Task常驻进程／服务／锁。两原Task均idle。只保存断点和文档，不启动下一批、扩展修复、追加push或迁移。

2026-10-18接续：用户已在原Runner直接批准恢复基础配置并继续原两页范围；正常capture已确认基础15433模板＋受保护覆盖实际仅R2 15438、完整165成功迁移及唯一已解决历史。首身份前置在登录前停止：EF当前授权revision3、两条active assignment，与旧helper的1／1不符，登录／业务／上传均0，原额度未消耗，服务未启动、锁已释放。只读证据已精确对应Demo A获批有限扩权及末端撤权：额外角色inactive/v2、原分配行与14 Grant保留，当前逐行hash与原回执全符。仅隔离分支准备严格身份准入修复，不修改任何数据库身份或权限；两源候选0901ffac已获不同Sol两轴ACCEPTED、C/I/M0，pure11/11及根类型／静态／离线发现2项通过；文档固定后交原Runner，不直接复跑。公证原Task已恢复可用，按独立cfb3d2b3规格分支实施纯代码／测试，公共API28项已过、UI已启动，未部署；两路不混写。原2284验收候选保持，真实新页面仍未完成；本地增量不自动追加到远端0b90e9c3。

下一批页面入口实现（2026-10-17）：EF 法院反馈初记/更正与两线索页面新建/批量推送两条真实页面测试已经落到独立入口，共用严格 R2/165、既有身份、请求体和会话收尾辅助模块。组合根类型、架构、纯回归及原生 Playwright 离线发现两文件恰好两项已通过；未绑定会话也正常退出一次后始终失败的收尾分支已补，八源累计独立复审两轴ACCEPTED、C/I/M0。当前仅代码与离线准备，未连接数据库、读取私密口令载荷、登录、启动服务或执行页面；旧额度仍为0。正式运行需另批精确两会话/1案/2线索/2份86bytes来源文件及唯一Runner的R2配置，新增账号/Grant为0。唯一执行范围、身份/权限、动作上限、私密证据和公证三项建议见[一次性清单](superpowers/plans/2026-10-17-next-batch-acceptance-readiness.md)。本地准备提交不追加到已备份远端0b90e9c3。

下一批最小页面方案（2026-10-17）：已撤回“两个API块／11会话”申请，改为EF既有activeSource反馈初记→原因更正、H42两线索页面创建→批量推送两条真实页面路径。拟新额度0身份/Grant、1案、2线索、2份86bytes来源文件、2正常会话及仅其精确撤销；旧权限不变，不先跑旧14／8项。每session的正常logout、失败guarded收尾已固定静态步骤，两轴计划审ACCEPTED C/I/M0。只读Docker实核R2原完整CID/15438/镜像/卷healthy，四目录配置仍15433未改；未连接DB、登录或启动服务。工程入口尚未实现，新运行额度未批准；公证三项最简推荐与依据统一见[一次性清单](superpowers/plans/2026-10-17-next-batch-acceptance-readiness.md)，冻结前不实施新语义。下文为此前状态。

下一批准备补充（2026-10-17）：原EF resolve三件已在 `ef001-integration` 找到且原hash／证明吻合，只是当前ignored路径未接入，不再resolve；线索terminal创建回执未找到，不能认定旧计划已执行。独立审查发现旧v1/161模板不能描述public165的新创建，已由原Owner补严格v2、13纯例和受限补审C/I/M0，未创建对象或回执。当前几个运行目录的.env.test均为15433，与R2固定15438不符，配置和live状态未改／未查。一次性新额度、末端角色／会话状态及公证UXQ-02最小待决见[下一批确认清单](superpowers/plans/2026-10-17-next-batch-acceptance-readiness.md)；未获授权的真实验收仍停止，新本地提交不自动公开上传。

最新交付备份（2026-10-17）：用户明确允许公开仓库代码备份后，已普通推送到 `glunek123/ip-bp` 的现有 `codex/ui003-quick-actions-integration` 分支；远端实核 `0b90e9c3e28f7a1a3cf6cd195728f6a6da43cc52`，166个提交已备份，main保持 `b14752cad1f60cd98c609d0a2b436d7ec1d72cef`。661份历史文本的敏感产物检查未发现密钥／令牌或数据库、环境、登录状态文件；固定口令仅见合成测试及其隔离fixture，不展示其值、不尝试登录。不是发布或部署。下一批仅并行准备EF续办与线索批量推送的严格165准入和纯回归，按路线图既有范围推进；不连接R2、不创建身份／Grant，不复用已耗尽的业务、浏览器或登录额度。详细检查和后续门禁边界见VALIDATION。

最新本批闭合（2026-10-17）：Demo A在2ef6a739/tree50effa54按原批准范围分段完成34成功请求、13预期拒绝写、6失败GET、1导出、4正常登录，额度全用完，不再重跑。最终protected只读保护1/1 PASS，原87案/92CV及两端184次文件校验保持；两份新凭证各105bytes，真正完成下载与落盘SHA一致，仅本轮sourceRole inactive/v2且assignment未改，服务/锁释放。完成摘要SHA4bcf781247d3a54b72fe411d0a1673ee3756b2d4043163c449e33bff6a6ca91d，主控已核26份manifest和54观察/财务三组原键重放。最后managed用例因G06脚本误预期FORBIDDEN而exit1保留；实际403/CUSTOMER_ACTION_FORBIDDEN与冻结内部授权路径一致，离线原响应核对后仅补最终只读检查，无重发。F12/F15二进制原请求与上传响应体未采集，如实保留，不能用实际文件一致性冒充完整原报文证据。此为有限内部流程闭合，非全量Demo/生产发布；多客户跨案合单、PRIMARY/门户、真实并发/流中回滚和新出证多文件等仍未覆盖。B既有3/3及4/4会话独立封存。以下均为此前执行断点。

最新E07断点（2026-10-17）：c1e56d8d完整verify139/2510/2347、NT006及双构建PASS。原F06同body/key页面retry201，唯一账单/2明细/100元及占用审计核准；F07撤销/F08重建201，累计2账单4明细。预定E07已占用来源应409却500，未多建账单；根因为billSelection普通领域错误未映射。原Owner仅在旧key回执之后、编号和写入之前增加精确billId占用→409检查，19直接例/类型/静态过，原两轴审C/I/M0；未知错误仍原样，原成功key重放不变。新候选门禁后仅恢复E07原请求和剩链，不重F06/F07/F08。余15成功写/5预定失败写/6失败GET/2登录，role未撤权、export无余额。旧事实/92文件保持；下文为先前断点。

最新实际断点（2026-10-17）：A在clean643d1e8e完整verify139/2510/2347、owned165单项、新161备份/92份禁止覆盖复制、官方public165及独立保持核、3role/3assignment20Grant均PASS。真实证物13项累计完成，两下载各46bytes且SHA精确；财务条款v1和60/40两发起已成，F06账单POST500、账单和明细0，原body/key保留，选择/日期及结果未确认重试入口仍在。原Owner离线真实Prisma复现nested items多传departmentId/side导致SQL前拒绝；两文件最小修复15例/类型/静态过，原两轴窄审C/I/M0，待新候选门禁后原Runner按原请求恢复，不重做已成阶段。累计16成功写，余18成功写/5预定失败写/6失败GET/2登录；export已用、role未撤权。旧行/92文件保持，生产与人工预览不动。以下为此前历史。

最新执行断点（2026-10-17）：B已在047d256c真实3/3 PASS、skip/retry/flaky0，390px document宽390、历史/两精确下载/刷新重登/预填取消及readonly/revoked均过；独立153表/87案/92CV保护PASS，仅批准正常会话累计4/4，业务写0，服务退出/锁释放。B不再重跑或借用会话。A原owned165 adapter两处finding已由原作者修复并17纯例/类型/Lint格式/离线list1 callback0验证，两原Reviewer补闭C/I/M0；四文件原作者提交ead5b400、主控同raw集成a9ffb2d3，原135产品源不变。A候选现在固定最终快照，唯一Runner随后一次正常完整verify、protected owned165，再按原批准顺序备份/正常部署/保留核/限定角色与真实页面。当前A尚未DB/HTTP/Grant，操作员体验随原34成功写记录，协议反例不冒页面纠错体验；无新用户或写入预算。

最新授权与串行恢复（2026-10-17）：用户07:50UTC明确“允许，都允许”，对应冻结Demo最小申请fc74d558与原运行树接2fd84bd2后的同批只读回归，两范围均已批准，不再等待人类。先核原Runner idle、clean a6、无锁和服务，再在原ef001-integration一次pick为clean047d256c/tree9355d51c；原S1现场有效，累计1/4，原Runner已恢复只读3项，Demo暂不占R2槽。原shared Task准备独占4文件owned165 adapter，原evidence Task准备原13请求页面交接，均仅离线；A的最终候选/窄审/完整verify、owned风险、161新备份/public165、限定3role20Grant与34成功写依批准计划依次执行，尚未开始。EF14不重跑，失败与旧回执保留，不动生产或人工预览。下文Pending表述为此前历史。

最新续办（2026-10-17）：a6真实窄屏续验已越过菜单、历史和两次精确旧/当前文件下载，发现390px视口的document.scrollWidth为454。一次只读DOM专项1/1确认Panel右沿380，历史文件按钮右沿454.34，按钮及span的nowrap造成溢出。原Panel Task经本地通道恢复，无新增作者或工作树；两文件局部换行修复已冻结提交2fd84bd2/tree343b62fb，完整文件名和下载参数保留，21/21及类型/静态通过，窄Spec/Standards审C/I/M0。运行树仍clean a6ff789，实际修复后的390px复验尚未批准或执行；累计仅S1一个正常会话，业务写0，旧153表/87案/92文件保护保持。给原作者发提交回执被自动审批拒绝，未送达且未重试；不影响源码提交。Demo完整执行申请仍待用户回复，不挪用EF许可。下文按历史保留。

最新续办（2026-10-17）：用户已直接允许原ef001-integration解除本次代码冻结、建指定分支并接75a4。原命令在新证据后仅执行一次成功，现clean a6ff7895/treea75f1d26；旧676及两次未执行的审批拒绝保留。受影响前端225/225、类型/Lint格式通过，protected发现3项。正式首项在冷390正常登录/列表200之后，因辅助getByRole退出按钮未匹配而停，另2项未执行；保护核153旧表/87案/92文件保持，仅1正常session，0业务写。主控已实际查看原trace最后截图及DOM：sidebar data-open=false、logout节点存在但visibility:hidden；确定辅助假设桌面入口可访问，未认产品bug。父级已给真实打开菜单路径窄续验，原Runner仅修ignored helper并优先恢复本次S1，累计仍≤4session；实际新结果Pending，不加timeout、不改产品、保留首失败/129证据且不重包。

结算／证物离线执行申请已确定：财务21+证物13=34成功写（含4上传/5重放/2no-op），另只读导出1，48余额14封存；0新用户/凭据/Case，3现案，3新角色/20Grant/3assignment及指定最多4次authrev变化；正常登录4session。对象收缩为1terms、2launch、2bill/4items/1cancel、3fee、2tinyPDF≤2KiB、1新证物组/3累计物品/0手工paper；只更新1300本轮两paper投影。owned固定2schema/4fault/4原字节重试/334文件发送；忠实镜像用既有复制事务内SET LOCAL replica、只写owned/public仅SELECT，恢复origin后才迁移，须纳用户审批。public165自动Q0/N2共8证物行，4新ledger；全部仍是未批准申请，未执行Demo登录/扩权/迁移/业务，不挪用EF只读许可。多客户/律师/门户/KNOWN自动源/新出证及多CV等缺口保留。以下旧断点按时间留存。

Demo累计源码候选已闭合（2026-10-17）：结算35源2b8dd5e8、证物前后端/出证双initializer与已验EF源码已在本地主控组合；四文件导航修复44ab891e逐raw接入，真实/evidence路由及菜单可达，结算/证物独立403拒绝和非403主动GET恢复，原案件导航/CSS保持。两原Sol在实际主树累计Final Review均ACCEPTED，C/I/M0。原组合正常Prisma generate、check:fast:prepared过；最终主宿主AppShell/router/CasePages三文件259/259、前端类型、四文件Lint/格式过。只有源码/静态候选闭合，新的165迁移链完整verify、owned风险、public部署、真实财务/证物HTTP与页面仍未执行，不称完整Demo验收或发布。

真实只读盘点已核（2026-10-17）：原67625b9/R2/public161，单次标准锁内34 SELECT/READ ONLY，22份artifact逐bytes/hash复核，0新session/HTTP/业务/Grant。现87案PRIMARY律师0，主部门22案同一客户、激活LAWYER账户0；已知门户凭据引用缺失。冻结1200投影Q0，8个PENDING排除；1300完整源N2，预期2组/2物品/2纸本/2审计共8行，两源各单CV。单客户现案/人工费用/历史证物可提出最小后续申请，但多客户/律师侧、KNOWN自动费用和新出证双initializer/同证书多文件仍有确切合法来源缺口。新3角色/20Grant/最多4次指定授权版本变化、业务对象/文件/备份/165部署均只是待审申请，旧EF21/171/16/60预算余额0，不借用。

原冻结运行树仍clean67625b9：同一branch+pick75a4命令经父级补充证据后仅重试一次仍被自动审批拒绝，原两次拒绝均已知未执行；用户针对该树精确修改的确认仍待回。主控只推进不依赖该操作的源码候选/只读证据，不另建目录绕过；旧真实浏览器2PASS/1FAIL及全部失败/审查记录保留。生产、推送、人工预览和任何新数据写入均未执行。以下记录按时间保留，不以历史“待修/待集成”覆盖本段最新源码状态。

导航源码补闭及运行阻断（2026-10-17）：原UI三文件新hash b984fb70/2c38cb25/2fafce97经原Spec/Standards两轴补审C/I/M0，非403有明确错误/主动GET重试且保留已验证入口，初次失败不假授权，403/迟响应隔离与侧栏关闭修复保留；新增5反例RED→82专项/types/Lint格式/diff通过。已代提交75a4e611并接主控3e6dcb33。将该提交接到原ef001-integration新分支的命令被自动审批按“运行树仍冻结，应另树”拒绝，已知未执行；只读复核原树仍clean67625b9/treef6b18e96，未重试/绕过/启动服务。需父级明确解除本次已停运行树冻结或指定独立验收树后，才继续既有三身份/现案的只读真实点击；旧2PASS/1FAIL和像素缺口未冒关闭。

结算v2核收（2026-10-17）：manifest49bc708a的9替换+原26字节不变、full35 fingerprint a462d10a逐项核准，原两轴均补闭C/I/M0。案内返回原始费用，中心净额只读且原100/退20身份/状态/凭证与动作保留，零净额原行可查，跨页按真实ID/原额确认；六fees端点响应补齐。18后端/25前端、类型/静态通过，旧v1拒收及失败保留。已精确35代提交2b8dd5e8/tree8e485a1a、共享树clean；证物前后端及双initializer已在该开发组合，尚待与主控最新EF/导航修复累计集成、Final Review/新组合门禁及明确真实验收方案，不称完整Demo完成，无新R2预算/Grant/迁移/预览。

只读浏览器新结果（2026-10-17）：固定67625b9真实3项为2PASS/1FAIL，skip/retry/flaky0；source历史/两个精确tiny版本按钮下载/刷新重登/预填取消、readonly入口均过。撤权身份登录200、案件GET403且无EF内容/按钮，唯一失败是案件菜单仍显示，不据此认定数据越权；390×844截图另见导航遮挡。主控实看两张PNG并核101份封存证据，summary SHA7fd57cf75cc56bd501cf03be8379a93963c9fae3d759e260332f9482a771566e；153表旧行/87案/92CV及全部字节保持，仅4获准正常session，无业务/Grant增量，锁/端口释放。原UI干净树已切到03329e64的独立shell-fix分支，限定AppShell两文件和app-shell.css核合同并窄修；发送遇AbsolutePathBuf未送达，须父级有效恢复，不能称实施中。新单SHA48feb01224859ab944ba6fe6d5728afefa63177ac54e93475bfd5d74535eece1，原运行树不动，后续只读回归不新增业务对象。

本地集成新状态（2026-10-17）：已验EF源码已在主控03329e64/tree6b141504合入，1090非docs raw与67625b9相同。证物前端9文件空CSV异常finding已原Standards关闭，Spec原范围通过，受影响27/27及静态证据成立；源5320ac11已单接共享组合1c3c1026，结算35个冻结WIP逐raw保留，未混提交。结算35文件manifest49d2265d审后暂拒收：Standards I2，Spec窄核修正I1（其余原通过保留）；费用新增端点缺响应schema，样品100/退款20净额80却以首笔ID实操作100，违反BD-05净额仅展示/真实源行分别操作。已返还原Owner最窄费用/API/页面/纯投影文件修复，旧清单/失败保留，不先提交。真实DB/HTTP/页面未验；当前public161与已用满业务预算不变。人工预览/推送继续冻结。

EF分段HTTP覆盖已核收（2026-10-17）：原67625b9/treef6b18e96的正式T1/1+N9/9、两独立保持核均PASS，skip/retry/flaky0；final-summary SHAb27a126b771c3834038d348b9c998d1aade1d816f40dc660aa434cc9a887edf0及最终/补seal共134份证据逐raw回读匹配。原14场景通过初场景已提交事实+同案完成、此前3PASS、权限原部分断言+T尾段、N9分段覆盖，不是重新整跑14；原400fixture/409门户及PostMigrate BLOCKED均保留。角色b3fa20e6仅批准active/version/updated_at变为inactivev2，assignment不改；N旧行仅2026-10-17案号计数正常5→16/updated_at变化；完整161+原resolved历史、H42/终端/dadd/Part1/全部原字节保持，故障对象残留0/锁释放/端口空闲。

对象预算已用满：累计21身份、171自身角色Grant、16案、60成功文件（59tiny+1份50MiB），原新增业务对象余额0。新只读浏览器GO a37c66f3…2bf86已送达原Runner，复用原source/readonly/revoked三身份及两现案，真实浏览/刷新/正常退出重登、未提交表单取消/权限入口、两个已有tiny版本真实按钮读取；只允许必要的新正常session最多4，不新增任何业务事实、上传、角色或Grant。真实浏览器结果待回执，当前仍不能称页面/写入式UI或PRIMARY真实律师正向、真实24h超时及流中争用等缺口通过；写入式页面需另列具体事实/文件需求，超原预算先取得所需许可。人工预览继续冻结。

集成边界：已验EF候选已在本地主控分支合入，1090份非docs原始输入与67625b9逐项同字节；仅4个状态/路线图/验证/快照重叠保留主控最新记录，不改冻结运行树、不push远端。结算/证物已审模型、材料proof、证物后端与出证双initializer已在各自独立开发组合交叉接入（共享树5b5c23a2、证物树0cbb9d41），尚非main完整Demo交付。待集成：结算领域/API/UI和公共module/router/menu最终冻结；证物前端9文件空CSV异常成功finding窄修/复审后接入。待真实验收：上述新模块迁移风险/新组合门禁、明确合法身份与新增Action只目录0Grant、真实DB/HTTP/页面；当前public161未安装1150/1200/1300，不借用已用满EF预算写入这些新模块。
EF新门禁实过并正式续验已派（2026-10-17）：67625b9正常完整verify仅一次exit0/296.8秒，工具139/前端2378/后端2172含双构建和真实标准锁，前后153表4837旧行及原字节保持；gate summary SHA11527980…ba9f4c，原collection最终1/9均exit0/callback0。主控已实际读审并核6份prepared source raw（manifest a3500456…c9fe27），单role执行器9048d09a严格钉原case/run/角色/唯一user/assignment/membership/成功回执，先真实wrong portal403及readonlyfalse才允许角色true/v1→false/v2，assignment不改。正式GO065f557d…01c181已成功送达原Runner：只原权限尾段T，T与保持核PASS后N原9项，workers1/retries0/maxFailures1，已过4场景不重跑、不重复门禁/构建/迁移/resolve，无新预算或Grant。当前T/N实际结果仍待回执。证物前端9文件已冻结117项及类型/静态过，已交原两Sol审；共享Owner多笔费用/页面定向22过，未报真实浏览器。

出证双初始化接线已审入（2026-10-17）：证物Owner两文件费用hook以同原TX真实五源锚接证物之后/成功receipt之前，RED3→定向组合302/302、正常generate/类型/架构/Lint格式通过；两轴原Sol均C/I/M0，源0cbb9d41，已单接共享树5b5c23a2（此前证物28单接4edc9b04），两树页面/结算服务WIP保留。真实PG回滚/HTTP/页面仍未证明；共享Owner不再等待后端依赖，可继续最终模块和页面组合。EF67625完整门禁单已送达原Runner，但03:19:40UTC读取turn01a147da-e9ca仅userMessage、尚无命令回执，不把排队当verify执行；业务续验GO仍0，预算和角色未改。

门户修复已固定（2026-10-17）：原E v2六文件manifest9f043a99经两轴Sol补审C/I/M0，错误主体先于领域/材料委托403，律师5个operationId唯一且内部ID/十路径不改。源提交28c8d617，运行树单pick85fcd292+context后clean67625b96991e4fcc2f966b0c8df4c2b70e74e5d7/treef6b18e96。旧strict161 helper、原14spec/SQL/DTO/domain未改。原Runner短READ ONLY已PASS：153表4837旧PK行、四身份全部真实关联、原唯一fact/receipt及旧32+新11bytes保持，补齐membership且原operator角色仅其一人持有。未来原场景撤权对象明确为新role_templates true/v1→false/v2，assignment不改；目前未写。新单f7bc2599…e9580已成功送达，只准一次正常full verify及ignored同案尾段/9项collection准备，正式HTTP/撤权仍待具体脚本核收后另GO。

证物后端已接受并接依赖（2026-10-17）：日期finding按Demo可见提示修复，RED6→GREEN16、类型/Lint/格式通过；原Standards核28raw和其余24不变后关闭，Spec原安全/来源范围通过。仅28后端代提交9f2f9cf2，未混前端WIP；证物树又单接费用/材料5ddaa361+bd6b06ed，原Owner实施同原出证TX的费用initializer最小hook及组合编译。共享Owner待短暂停源后接该后端依赖，结算多笔费用/恢复及页面继续；PG/真实文件授权HTTP/页面均未验收，无新迁移部署。

协调恢复（2026-10-17）：父级已确认原E权限修复turn01a147c3-996b启动，先前未送达为历史状态，不等于已修复。父级补用户原话后，向原结算Task原目标原消息仅重试一次已成功；原拒绝保留。证物日期Important已实际交原Owner，仅按Demo当前二审取二审日期作最小修复，尚未提交接受。原Runner只收到基于已保存证据的离线同案续验准备单，不capture/连接DB/HTTP/服务/权限，尚无新的真实运行准入。

最新实际验收（2026-10-17）：固定2d670509/tree3c260ec1的原首案续验1/1 PASS：明确依据说明后finish201至WAITING_ARCHIVE/v4，四原body/key仍201同回执、四新key409，未新造首案。余13发现通过，实际3PASS/1FAIL/9未运行；失败为内部身份请求lawyer前缀，预期403却409 VERSION_CONFLICT（request a33b7653-299f-4f42-9d10-e2b2d3678335）。只读发现EF双前缀controller缺既有律师主体门槛，不能据此断言越权写入；原E定向修复派发AbsolutePathBuf未送达，现是待父级有效转交而非执行中。运行停止、锁/端口释放，累计9身份/66Grant/5案/11tiny，余预算12身份/105Grant/11案/49文件（含1份50MiB），不得重造已过或失败场景。parts-final-summary SHA26764e5ef25baf73554b0dee27ca2f7ec2a2ba7c8006032b811d513f299bdaea及safe failure SHAb20cd7a83fec6ab5eb7857c0c4a47eb9488c8ca2b7dc492988714d9af6a49623保留；未再resolve/deploy。

并行源码（2026-10-17）：费用自动来源/凭证与材料精确授权28文件经原Spec及Standards两轴C/I/M0，枚举准备单独e00c94fe、其余27文件64cd8028提交，未混入结算领域/页面WIP；未执行1150/1200/1300迁移或真实材料HTTP。证物首后端28文件已冻结，51/51与类型/构建/静态通过；Spec审通过，Standards发现一审/二审日期OR合并会丢二审筛选/显示，准确期望口径仍核实际Demo，候选未提交。页面WIP、公共注册和费用initializer hook仍待接线。完整Demo未验收。结算routine冻结确认消息曾被自动审批按未识别明确消息授权拒绝，未送达且未重试，不影响已完成只读审查与固定文件Git提交。

后续源码和独立开发（2026-10-17）：父级有效通道已恢复原E，单spec补足结束依据，原8正负例/2纯例、类型/Lint/格式及离线发现14通过；主控窄审并代提交0fb861a，运行树接入1aa90d54后仅受影响类型/Lint/格式/严格上下文通过，最终clean2d670509/tree3c260ec1。未重复成功的verify/resolve/deploy。原Runner已完整恢复私密原两actor/四请求key及结果，首案不新造；精确续单bae7ef6e…960809先现案1项全过才余13。首发现又因新PS5子壳误把Node警告当终止错误而未完成，formal/finish/fixture仍0；只准回用先前成功的PS7正常启动、保留stderr和真实非0退出，源和预算不变。结算Owner报告有效金额/事务授权等26项定向通过，中心/案内/费用UI继续；证物Owner报告持久服务、初始化与原出证hook19项通过，页面混合备注与多纸本选择继续。两项业务尚未独审/真实点击，材料凭证/精确证书下载与自动费用initializer列为明确共享接线，不让EF修复阻断代码开发。

HTTP14首场景已实跑并按错停（2026-10-17）：父级恢复通道并重申原本机R2授权后，主控仅一次成功转交续单；protected发现14项exit0，正式一次maxFailures1/retry0，首项在execution-finish返回400 VALIDATION_ERROR，其余13项未运行。现成trace与源码闭合fixture缺口：spec finish()给basisNote:null和附件[]，正式cases Spec399及原服务要求非空依据说明或真实依据附件，reason不能替代依据，故原服务正确拒绝；不改产品/SQL来放宽。此前四种EF写入各201、原键重放/冲突、刷新重登/当前历史及原新文件下载已越过，跨finish重放尚未做，整项仍FAIL。收尾摘要SHA03863629447296347b744694c6bed7506bd99b12af8d2f2c470e368200c866b1由主控核读：153表72案36文件，新增仅2身份/15Grant/1案/4tiny文件，旧149行/71案/H42/terminal inactive v2/dadd rev1/32旧bytes均保持，锁释放端口空闲，PG日志0次。剩余原预算19身份/156Grant/15新案/56文件；不得自动重跑全14制造第17案。原E窄修消息遇AbsolutePathBuf未送达，已备仅一spec依据说明修复及原案续验方案relay，需父级有效通道交原Owner，无新用户审批缺口。结算/证物原Task继续源码，不占DB槽。

恢复与保持核已闭合（2026-10-17）：EF1832的实际补充摘要SHA325cd832fad8b587478b938bac94c6c30eb0707310075a4809565cace6419c49及12份指向proof由主控逐项回读，原Standards/Spec两Sol均ACCEPTED C/I/M0。原PostMigrate的BLOCKED/exit1保留；严格离线仅解释触发器事件顺序，一次锁内READ ONLY补齐其余检查。现账本161成功+唯一保留resolved失败共162，原159成功行、149旧PK投影、71案/H42/terminal inactive v2、32份现文件及22原源均保持，4新表空/4新列null；无新Actor/Grant/业务。原正常verify实测工具139/前端2378/后端2124含NT006和双构建、owned1、官方resolve一次、正常deploy一次均PASS，不重跑。HTTP14发现和正式仍0；主控已备仅续Phase4的新单raw91270f774f554a611c4a3f546e20162974f91782945416ef472b6951ef05248a，但Codex app发送/读取均Transport closed，已知未送达，需父级原有效路由交接，不是缺新用户批准。完整Demo与真实点击继续待验，预览未动。

当前实际进度（2026-10-17）：EF固定1832d991的正常完整verify、whole-file owned风险专项、唯一原失败official resolve及正常官方deploy均已实际exit0；部署后独立保护核在触发器定义比较处停止，HTTP14未启动。已保存目录的纯离线诊断显示首个差异是PostgreSQL将事件顺序呈现为DELETE OR UPDATE，冻结DDL写UPDATE OR DELETE；仅允许逐表/函数/时点/参数不变的事件集合精确解释，原BLOCKED保留，其余比较及未到达保护项仍待Runner完成，不能据部署成功称功能验收通过。结算/证物共享13文件V3的同案子行及真实金融操作者约束已由原两Sol复审关闭，精确提交9da6febf；原证物树单一接入5c58bd99（同tree78bf1f72），各自领域WIP保留。两个原Task继续完整Demo实现，未执行1200/1300迁移或真实页面点击。

候选更新（2026-10-17）：EF七文件修复95d9399/snapshot73d7284经独立Standards/Spec各C/I/M0后进入原Runner，但短只读前置发现原PG started_at真实值为2026-10-16 09:36:04.56343+00，旧报告/fixture曾截到毫秒而误拒；verify/owned/resolve/deploy/HTTP均未运行。原S两文件精度修复d0bcbbb绑定完整原文、拒相邻微秒和截断值，31纯测与同两Reviewer窄补审0；最终clean1832d991/treecd42cb4e已快进原运行树，新顺序单e02929c3…47d10下发，真实部署结果待Runner。共享13文件V2另经独审：证物子行同组案件一致性及金融操作者真实FK两项退回共享Owner修，Spec核实际Demo撤回纸本公证书号伪造定性，保留真实certificate_no；结算/证物继续原Task，尚未称完整功能或点击通过。

恢复断点（2026-10-17）：用户明确“现在继续”。主控核昨天暂停记录：五树HEAD及未提交文件清单一致，主控clean d708f60；结算23项、证物14项、S七项WIP保留，未见断点之后文件改写，WIP未封完整raw故不冒称历史字节证明。原S通过父级有效通道恢复七文件修复，结算/证物原可见Task已实际恢复，所有权不变。原R2先见exited255，唯一Runner核原fullCID/镜像/卷/15438与退出日志后仅start一次并healthy；单锁READ ONLY快照核149全部旧PK行、71案、32文件、H42/terminal inactive v2及159成功+唯一failed1000完全同，五enum/新DDL未提交，result.json rawSHA cae5aefb39196c4b17e292c35945d571b305c4f31065d6669f3c793ab4144838主控已核。环境恢复不等于账本恢复，写槽仍关闭；待固定候选/独审及准确单后才按已批准范围官方resolve和deploy。真实HTTP14/点击尚未执行，人工预览未动。

最新断点（2026-10-16）：原EF候选1a98的正常官方deploy首次失败，unsafe use of new enum EXECUTION_SUPPLEMENT；实际159成功+唯一failed1000（id9f547970-6eaa-4628-a670-f505590482e9、0步/未finished/未rolledback），五enum/新表/新列均未提交，149表71案32CV/旧安全与文件保持。HTTP14未启动。旧owned以prefix/body两query回放曾人为提交，不能作正式入口事务证据。原S已接手1a98独占修复分支，限定七文件，0950独立枚举准备保原1000bytes。用户09:50UTC已具体批准复核零部分提交后，官方resolve将唯一失败行标记rolled-back并保留历史，再正常部署0950及原1000；须源码固定、正式入口风险验证和独立审查成立后交原Runner，当前尚未执行恢复。结算/证物两个可见Task已实际写计算/规则/DTO及测试源码，结算Client生成原EPERM经原审批exit0后继续；仍不碰DB，目录所有权保持。

最新范围变更（2026-10-16）：用户已用“直接按demo的功能完成对齐”覆盖先前结算／证物最小首版。SD-60及完整功能对照已冻结，已创建可见Task：结算01a1440a-beeb-7a90-888c-705ec4df9494（demo-settlement-alignment）与证物01a1440b-a0a8-7111-8993-1baabae691b0（demo-evidence-alignment），均源自clean e48760d2。结算是本轮两模块共享schema／1200和1300迁移／权限目录／公共路由唯一Owner，证物不争写；加入0950后成功链序号为163–164。实际源码进度见上条，不把创建Task记为实现完成；原Demo能力保留，未表达的高风险分歧才问。原Runner终端d3d真实1/1PASS已收到c8100072…a1b12摘要，并入EF前当前保护基线，不等待新模块。

最新收口（2026-10-16）：终端exact5补丁已关闭LIVE01/CANDIDATE02，独立Spec/Quality ACCEPTED C/I/M0；228纯测及最终类型/Lint/格式通过。原Runner树已从5922clean快进d3d06b95/tree486490f8，同三source raw，历史terminal run原bytes不变，尚未实际新增customer.read或续验。唯一续单见主控`.local/ui003-evidence/runner-terminal403-exact5-increment-20261016.md`；只原身份单条增量及原定1案1文件，仍public159。多文件产品源码另树固定0aeb8e63（业务提交b13a8e6），82组件测试/前端类型/Lint/格式过，未混入本轮Runner候选。用户09:14已同意结算人工金额账单/律师发票及证物独立编号/入库/库位/历史的最小首版；必要Spec和两个可见实施任务待据Demo真实差异冻结，不扩大自动公式、付款退款或借还销毁范围。

恢复更新（2026-10-16）：5922终端专用身份和原四Grant已实际创建；首次external-entry因缺customer.read返回403，案/文件仍0，尚未达到目标撤权保存403。原Runner已留存用户直接批准，仅原role新增customer.read/DEPARTMENT一条，不新建身份、改其它角色。实际增量尚未执行；exact5准入纯补丁正在独占terminal-five-grant-admission实施，须审定后由原Runner单行补权并续同一单项。原四项proof及首次403原字节保持，public159不升级。并行独立产品切片为已批准REQ-SH-003多文件顺序上传，Luna只改更正Panel及直接spec，已开始源码；结算/实物证物两份调查已完成，只待最小业务范围确认，不计作产品实现。

并行验收准备已固定：EF160在clean1a98fc7/tree dc167da6正常完整verify实际通过（工具139、前2378、后2124及真实NT006/双构建），owned专项1/1通过五checks/五enum，public159和149旧行/70案/H42/dadd唯一rev1/31文件保持。主控执行单误写内存文件64bytes，冻结源码与真实附件均60；独立核证确认纯文案差异，补证接受且原BLOCKED/exit1保留，不重跑。父级已安排先严格159的终端403，再正常部署160/HTTP14。批量8项及161风险四文件已组合固定clean e48760d/tree e557760e，风险纯7/7、离线发现1项及独立源码审0；枚举原字节分段、完整快照、原子清理及三checks证据finding均闭，未实跑或部署161。新UI终端候选5922e24已审0，尚无真实结果。原十五项派发自动审批拒绝及未送达状态保留，父级持直接用户授权独立安排，不阻塞其余开发。

原案最新实证：e9ee2e03在R2/public159用原279bytes body/key两次201、完整同回执，仅新增唯一更正/回执并使mailing revision0→1，原500已实际关闭。后续独立只读页面验收1/1通过：正常取消关闭抽屉及遮罩、退出密码重登、有效值预填与历史、四份精确CV下载及真实邮寄按钮文件字节均通过，没有再发业务保存或上传。原超时与CASE/case采集误断言保留；本次仅新增正常登录session，149表旧行、70案/H42/31文件、159账本及两个旧失败schema保持。此窄闭环不代表全部16项UI通过。

当前源码交付：UXQ-03原子批量推送已提交19文件f99dc920，必要Spec已同步，稳定候选为ui003-lead-list-workflow/codex/uxq03-lead-batch-push clean ad16e858/tree d0a01a78。原Sol累计源码审C/I/M0；原直接测试/架构、strict上下文、Spec与本树双构建通过。最终新组合非DB切片实际通过：两端及根类型、全量Lint/格式、工具139项、前端2392项、9个已核实fake-DB后台文件502项。源码有完整161链；此切片未运行完整后台、NT006或正常完整verify，真实PG/HTTP/迁移/页面尚未运行，不把源码接受说成业务验收或发布。EF160和批量161均未部署；后续UI余项、EF160及批量161按各自准确写入/权限预算独立准入，原案许可不扩大解释。

上一阶段已证：af6ec55/tree dd28af91的真实owned PostgreSQL专项A、正常官方158迁移B和C独立历史保持全部通过；149表旧PK行、68Case头及序列、42权限、26文件与旧22来源字节保持，旧157账本只加158成功行，五函数变量替换之外的OID/签名/owner/ACL/触发器保持。85份证据已封存并由主控逐项核bytes/hash；UI严格158准入5a06fcf随后单一接入并固定b563271，原Sol均C/I/M0，未重备环境或重build；真实业务结果按上段最新失败处理。

## 历史恢复断点

以下保留各旧候选的原始阶段，不覆盖上方最新实际结论。

5ac最新真实结果：同字节TS proof protected发现恰1通过，但原案原body/key首次HTTP重试仍500（requestId beafe9d6-bab1-4678-b098-d83e63fa6d11，03:02:20 UTC）。新PG明确record r无material_id，原S只读确认五个156材料更正guard中receipt复合变量r遮蔽material_references同名别名；与旧原因23514不同，已审trim保留。第二次幂等重放和浏览器读取未执行，runner停止，149全部旧PK行/68案/42权限/157/sequence/26字节保持，仅正常session新增。主控核61+2份bytes/hash，独立窄任务从5ac新增0900前向158仅修五函数receipt变量并编写真正PG路径回归，不改已部署156/157或业务门槛；EF1000独占目录保持、组合顺序相应159。原500/发现失败/本次失败各自保留，未DB修复或再次运行。EF API259及共享read六文件已冻结待窄审，不等待此修复。

原因修复最新断点：隔离两文件2d1ef085已完成三路RED→GREEN78/78、后台类型/Lint/格式，原Sol源码和累计增量C/I/M0；原运行目录另分支固定clean5ac18c148bb60ecb8b3f17a29b4d724ca384498c/tree582ac97ca39a7bd2dd566c13ca4065db2aedd14a，只多已审service/spec与快照。runner仅一次重建后台及同案只读前置通过（当前68案/26文件、原案ARCHIVED/v6、revision0、原key无成功回执），ignored MJS proof发现0项因命名导出加载失败，未POST/应用/UI；已准许只复制同字节.spec.ts及匹配配置续发现/唯一正式项，旧错误保留，不改tracked support或重做准备。父级批准最小同案原body/key API重试+同参回执，再真实浏览器刷新/重登/回填/下载，明确不冒称UI UNKNOWN恢复。terminal撤权须最后，500尚未实际关闭。EF领域be19ee0已审108/108，S接3196cd86，四路由/材料组合初轮347/347、材料新反例218/218；F-API独占树已实施八显式内部/律师入口258/258，静态收尾中，read/158/真实功能未验。

2026-10-16最新实证：同一clean165ee1bd/tree99564dbe已完成当前根22文件3886bytes精确无覆盖复制并复用未变构建，首条execution-mailing真实UI已通过登录、自身来源案准备、预填、取消零写入与重新编辑；保存返回500，数据库23514明确命中case_execution_mailing_record_correctio_correction_reason_check。原S只读已闭合根因：DTO接受非空首尾空格，E原样存储，与既有btrim约束不一致；H已有规范化。已另设隔离窄修复，只改旧E service/spec的原因canonical值，保留客户端原body/key及约束，原E继续EF；修复尚未交付，runner停止无重试。67旧Case头、旧安全/42Grant、157账本及22旧材料保持，新准备案和事实保留；案件计数器正常递增，原取证器分类false另留说明，不列第二产品故障。主控已核67+2份证据bytes/hash，详细见VALIDATION。EF001不等待：S材料v2三文件208/208、原SolC/I/M0已正式提交f9c0d1d，单一接入E树609e6417并保留领域两文件WIP，恢复四方法验证；158/SQLproof/上传与功能仍待验。新feedbackOn/submittedOn仅严格日期或null，不新增today或先后门槛。

2026-10-16首UI最新断点：已审组合165ee1bd/tree99564dbe（test-runtime-stability树、h42-vertical-acceptance分支）通过root类型、128 UI准入/61 H恢复/54入口纯测，原Sol组合C/I/M0。唯一runner已正常install/context/generate/build0，但执行单错误要求复用2a材料根，与现有validator强制当前树测试根冲突，故capture前BLOCKED，DB/服务/discovery/UI均0，非业务失败。21份证据主控hash核准；修正单runner-ui-165ee1b-storage-root-correction-20261016.md（12a5ea...56ed）审C/I/M0：只改当前.env的PRIVATE_FILE_ROOT、只读盘点后22/3886bytes精确missing-only复制、源/旧库/权限不变，从capture续跑，复用已成产物不重装/生成/build。原H503备用不并发。EF首19文件已提交b12b41bc、原SolC/I/M0；S继续158/材料，原E独占ef001-domain树已从b12创建、待父级续办两文件领域服务。原环境Owner另树做现validator与managed helper共享材料根派生，当前165不改源、不等该小修。尚无真实UI结果。

2026-10-16最新断点：原R2持久卷容器已正常启动一次并healthy；用户六项及另三项更正权限均已明确批准，唯一既有H主角色两事务35→39→42，恰追加7条DEPARTMENT Grant。原35/149表旧行/全部旧安全关联/67案/21推进/915审计/157账本/sequence/22两端材料保持，旧凭据私密恢复且hash复核，无重置/新actor/HTTP。主控与原Sol逐55份证据bytes/hash核准，授权与实际范围审C/I/M0；本结论不是业务验收。UI/H已成功收到回执与私密引用metadata，继续严格既有actor恢复/manifest纯实现；固定候选后唯一runner先真实登录和一条纵向，正向完成后最后终结失权场景。E65秒及旧门禁复用，预览/日期规则不动。

H恢复四文件9bdb23f的I-H-RESTORE01已由原Owner补丁70ac1d9关闭，真实七Grant记录摘要与两事务独立重算一致、42定向纯测通过。独立closeout已接累计修复并固定503b9806/tree0865c03c，组合root类型/61相关纯测/定向静态/context strict通过，backend/依赖/156157与2a99字节相同；原Sol条件化首条纵向Scope ACCEPTED C/I/M0，不重跑旧verify/E65。唯一runner运行单runner-h-503b980-first-vertical-20261016.md已就绪：先在webServer前核两负例原创建manifest/身份/旧credential，缺则立即BLOCKED不得新造；通过再fresh锁/capture/157/42/22bytes/cleanup15min、正常本树构建/同源3101、protected list1→H首项1/1。真实业务仍未运行，M-H-RESTORE02实际proof不假关。

并行开发：CORE-EF-001“执行申请后续办理”原S已经父级有效通道实际接单，在ef001-shared-contract树从ce3794d实施DTO/schema/158/Action小基线及受控材料合同；四追加模型、反馈/补交各登记与更正、route精确filing根，运营/当前PRIMARY律师，0真实Grant，不含法院账号/API。领域E待稳定签名SHA、前端另派，不争当前UI/C2或当前R2。环境优化三文件已提交c34bf23+0f6b3b7，4纯测及实际defineConfig消费通过，原Sol关闭接口I1（C0/I0/M1）；UI唯一入口Owner已成功收到稳定SHA与直接消费factory、禁止额外server.env覆盖约束，待独立接线，不把纯helper当环境完成。UI原manifest/固定H身份恢复首轮126+49纯测、类型通过，正在冻结十文件；真实16仍Pending。详细证据见VALIDATION。

实际并行已恢复（2026-10-16，六项获批后）：父级通过有效通道启动原runner/UI/H，主控随后追加边界消息均确认送达。runner唯一实际DB写入Owner，先核已有manifest主写角色及六项existing/missing；foreign/只读/撤权负例不补成可写。UI恢复精确准入、H补已有actor严格复用接口可并行纯代码，原Reviewer待固定输入窄审；不把已派方案称正在实跑，不新建Task。新增权限必须仅六项缺失DEPARTMENT且对象/旧安全行差异核准；真实验收统一串行，原同树可信门禁不重做。

恢复与新授权（2026-10-16，01:02 UTC）：用户在明确六项隔离测试部门权限询问后回复“补齐”（消息Sentinel_fdf4b7a29e488191a3002876ccc91fa7）。只准为本轮manifest中R2隔离角色补实际缺失的case.complaint.mail、case.filing.submit、case.acceptance.register、case.hearing.schedule、case.execution.submit、case.external-entry.create，DEPARTMENT/本轮合成来源，不扩旧角色/正式账号/其他Grant。恢复现场root62e54d6、独立ce3794d/tree08f8c1ce、运行2a99、H a6d3d59、UI212b270均clean且context通过；旧验收结果复用。原runner先只读既有actor/role/缺失清单，原UI/H先恢复精确准入与已有actor复用契约，窄审后唯一runner写缺失项并统一真实验收，未开始写Grant/服务。原三个Task发送均遇AbsolutePathBuf，需父级原有效通道接力，具体单在ignored six-action-original-owner-relay-20261016.md；不新建runner。下文“六项待批”是旧断点，已由此精确授权替代；人工预览及日期硬规则hold未解除。

H纯修复收口：原H基线f83fc130仅两测试文件提交a6d3d59b91f437eee8badc6557a184c508d03970，专项origin/baseURL及局部adapter统一3101，内部actor映射、门户独立context、body/key/CSRF不变。旧配置纯RED两失败→47/47及类型/Lint/格式通过，原Reviewer窄审C/I/M0；仅关闭测试准备Origin错误，未HTTP/DB或业务重跑，缺三Action及全部真实分栏验收仍Pending。已接独立section-record-test-safety-closeout为af749d38，后续仅文档/快照与纯静态收口；冻结运行2a99和已追加actor保持，不推送/发布。

本轮收口断点（2026-10-15，20:53 UTC后）：H修正runner cwd后首项真实登录403 ORIGIN_FORBIDDEN（3101请求/5174 Origin），尚未到业务权限或资料API；57份证据经主控/原Sol核hash C/I/M0。只留下新合成actor/role及35个冻结factory Grant，Case/Lead0，旧149表原行/157链/结构/sequence/22文件保持，端口/锁释放。E65秒已证结果复用。原H Owner仅静态诊断合法同源入口，发送因AbsolutePathBuf失败待父级中转；禁止放宽Origin、补权或再跑已知缺权限准备链。已从2a99另建section-record-test-safety-closeout，接c11/212已审测试安全修正与本轮文档形成独立未发布候选；分栏产品仍未验收，真实UI16/业务权限继续hold。

最新服务与UI准入断点（2026-10-15，20:43 UTC后）：v6续办E已真实健康65446ms、总74115ms通过，149表当前全行/29Case列/全安全/157账本/sequence/22两端bytes均不变，advance21/audit915保持；主控核32份E证据。H第一次只在webServer启动前因ignored配置缺cwd而MODULE_NOT_FOUND，未进入API/actor/Grant，原失败保留。原runner已成功收到窄续办：仅ignored新配置显式项目cwd、先保存锁proof，fresh安全窗口后仅H首项，403即停无补权；不重E/verify。UI212b270八文件入口修复已原Sol审C/I/M0，主控核30份源码/证据，关闭受保护runner与默认root config提前启动Important；16真实业务及五项权限仍Pending，不合入正在运行的2a99。

服务续办断点（2026-10-15，20:24 UTC）：同clean2a99bba，四cleanup类别当前候选及非时间条件对象均0；正常后台已将唯一旧due案d16c2ee8合法v5→v6/WAITING_JUDGMENT，只新增advance5203c56f与SYSTEM audit1e801808各1。原执行单误要求不存在的cases.updated_at，原E exit1保留；按真实29列只读复核4644/4644，其余旧行/安全/157账本/22两端bytes保持。仅健康运行约5.2秒，60秒周期未证，H未跑；不得回退/重造v5。主控新v6续办单经原Reviewer C/I/M0，重新盘点清理期限后只补health后至少65秒不重复观察，再仅H首API项；直接发送原runner遇路径路由错误，待父级原通道接力。UI六个共享入口修复文件已授原Owner，实际16及全部待批权限仍hold。

R2正式前向升级及历史保留已证（2026-10-15，19:53 UTC后）：同clean2a99bba/tree3f594e58，22旧文件3886bytes已按精确清单无覆盖复制，原source保留；一次正常pnpm db:test:migrate:deploy实际exit0，156/157成功、public账本157。137旧表4336行旧列/全部67Case/9安全表/原155完整账本/sequence/22两端bytes保持，新12表空、6新列null、四旧函数精确替换；旧due案仍v5未调度。原只读后检3788/3789、唯一目录分类FAIL原样保留；严格离线补证将36约束触发器逐项映射冻结SQL，主控与原Reviewer核52份证据后综合接受C/I/M0，不伪称原检查全过。后续只读清理期限盘点、真实自然调度及H首API单正在准备，不重跑同树完整门禁。E/156bridge/S现工厂也含hold外部Grant，不能因名称独立就执行；合并最小权限申请已落ignored主控目录。UI c11四文件仅封闭unsafe factory，79纯回归/发现16通过；真实16仍Pending，Playwright在beforeAll甚至load前启动webServer的独立准入阻断保持，c11暂不合入。预览81ebfed/150及日期规则不变。

下一运行单已审但未送达（2026-10-15，19:35 UTC后）：父级明确批准精确22 missing-only本机复制后，在服务不启动时正常Prisma前向部署R2 156/157并验证旧列/全部安全/22真实bytes保持；主控已将18份最终manifest及copy清单raw815c23...00e7固定到runner-2a99bba-copy-public-upgrade-admission.md（SHA887ad053...16aeca），原Reviewer准入C/I/M0。根发原runner接口返回AbsolutePathBuf错误，未确认送达、不重试，故复制/正式部署仍未执行；需同一原任务经有效恢复通道接单，不新建runner。旧due1未来服务启动的合法自动推进已由父级裁定为独立预期业务变化：先记录精确头/安排/advance/audit，再证明只应到期案变化且不重复推进，不改日期/删案/禁用规则。当前单仍禁止启动服务，UI Grant和消息自动审批阻断另行保留。

历史只读预检完成（2026-10-15，19:28 UTC）：同clean2a99bba/tree3f594e58，public仍155/137表4336行，全部旧列/PK逐行hash、完整安全行及baseline3用户/3角色/66Grant、结构/sequence、备份对应摘要前后保持。22CV全部AVAILABLE且在批准根内真实stream SHA/size匹配，来源列表16/公证4/开庭2，无缺失冲突；当前验收根0/22，封存22项共3886bytes的missing-only复制清单，尚未copy或正式Prisma升级。主控核原50及新18份证据hash，原Reviewer核只读边界；详细索引见VALIDATION。服务启动另有1个真实旧due开庭候选，须将其可能合法推进与迁移保持证明分开记录，当前未启动服务。新发现I-SECTION-UI-GRANT01：现五kind UI16也复用会写hold外部转入Grant的S actor及external-only来源，故不能按“不依赖新Grant”运行，须原UI准备正常合法建案来源；不扩大为产品源码质量失败。向原UI发送续办消息被自动审批拒绝，理由为当前发送授权证据不足，未送达、未重试或代发绕过；修复说明及copy/升级草案已落ignored主控证据目录。只读预检不受此消息阻塞影响，public部署/16UI/预览仍未执行。

完整门禁及owned-schema风险专项通过（2026-10-15，19:11 UTC）：clean2a99bba578a0a98743302478c8312d4a36a9bf8c/tree3f594e58ebe0eda47accad405725e280da090692正常完整verify实际exit0（工具94/前端2207/后端1850与双构建），protected发现1项及正式唯一专项1/1均通过，无skip/flaky/retry。source157六checks、156三enum独立staging/157空、两失败原字节重试、四旧函数精确替换、最小旧155投影/ACL/文件metadata均有真实attachment；64-byte内存文件不覆盖真实旧Case/blob。主控及原独立Reviewer核50份证据hash，阶段Spec/Quality ACCEPTED C/I/M0，I-S-MIG02/03源码与本风险运行阻塞关闭。两个自有schema安全清理，public仍155/137表4336行，事实/安全/结构/sequence/指纹保持。父级已明确按既有R2开发授权推进历史保留前向升级及不依赖新Grant的五kind UI16；下一独立执行单先只读全旧列/Case回执/安全及全CV状态与指定根真实bytes，已审C/I/M0，尚未执行。根发原runner续办被AbsolutePathBuf路由错误拒绝，非缺少工程授权；需原有效通道恢复同一任务，不建新runner。查清实际文件缺失copy清单后根给精确copy/正常Prisma升级边界，不再为正常步骤请求重复批准；public部署/16UI/预览未执行，external-entry新Grant仍待用户。

新候选门禁通过、157实际回放阻塞（2026-10-15，18:52 UTC）：clean524dc060bb34f2f1ecce991246caeecbc4d32d7e/tree9a0178f264f0b92ba6d23150a264f2b03ac3b4a7正常完整verify真实exit0，工具94、前端2207、后端120套1850、全部静态/Prisma与双构建通过，NT006实际owner已观察。protected发现恰1项通过，唯一owned-schema专项已越过156旧enum错误，但在原157回放报syntax error at end of input，character14066精确落在157:196 IF条件内未加括号CASE的THEN；checks/enumStaging空，故不称156风险矩阵验收通过，157仍失败。主控逐项核53份证据hash，原Reviewer确认I-S-MIG03 Important；helper仅创建并安全清理1个自有schema，public仍155/137表4336行，事实/结构/安全摘要及指纹保持。原S已由父级恢复，主控复用其原目录从524建立codex/section-record-upload-sql-syntax-fix，独占157必要语法修正及strict raw pin/直接测试，同型扫描后再固定候选复审/实跑；15610760和旧155不改。历史保留后续准入草案已审，仅作准备，不授权public升级/文件搬运/恢复/Grant/16UI。预览和备份保持。

完整门禁通过、迁移实际回放阻塞（2026-10-15，18:30 UTC）：clean48d5bbe2cc3c6db39161a8a32e1ff88ba2882af0/treea3ff7341f7e2ee4824e4c53cc9f0d366f2177b2b正常pnpm verify实际exit0，工具94、前端124套2207、后端120套1850及所有静态、Prisma和双构建全过，NT006实际锁已观察并释放。首次protected发现因runner自有ignored reporter静态导入run-e2e触发模块加载失败；A/B/C离线诊断已定位，原始锁回执实际捕获PID6184，不能再称onBegin未执行。仅修ignored reporter后发现恰1项通过，唯一S真实执行在empty链156报case_judgment_kind不能接受HEARING而FAIL，157/后续故障矩阵未到达。主控核新39份证据hash，独立Reviewer确认I-S-MIG02 Important，迁移验收REJECTED；1197份tracked输入及737份构建产物不变，限定复用48d完整门禁，未重跑全仓。自有empty schema按受审保护清理1个、upgrade未创建，public仍155/137表4336行、事实/结构/安全摘要不变。原S已由父级有效通道恢复，主控在其原干净目录从48d建立独占codex/section-record-migration-enum-fix，修未发布156函数参数消歧及严格raw hash/直接测试；冻结运行树不改，旧155/157不改，不扩枚举或日期门槛。修正后须固定候选复审并由唯一runner重验；public升级/Grant/16UI/预览仍未执行。

独立组合门禁实际阻塞（2026-10-15，17:09 UTC）：固定clean ebba08631e3065a214a9f16a4221525d51f2fc11/tree1e4060cb9558330dd18007fbf6ec64fcff0f51c2正常完整pnpm verify一次exit1。工具94/94；前端124套中123过1失败、2207项中2206过1失败，CaseClosureDetailIntegration.spec.ts:469点击分栏后未找到旧closure-amount。源Prisma生成、两端/根类型、Lint、格式通过；后端被递归流程终止、无完成计数，NT006未证实执行，双构建未到达。阶段2发现与owned-schema专项均未运行。前后public155/137表4336行/安全摘要/指纹保持，schema均仅public，端口与锁已释放。主控核28份证据hash，失败原样保留。原UI已由父级有效通道恢复，仅该兼容spec诊断旧workflow入口与新record编辑语义；保留根App恢复消息AbsolutePathBuf拒绝未送的历史，不改运行树、不自行放宽断言。新增Grant继续hold，预览不变。

最新准备收口（2026-10-15，16:49 UTC）：R2仍为155；只读pg_dump归档及pg_restore --list通过，主控核20份原证据哈希，137表4336行及原安全基线摘要前后一致。归档/私密TOC已移至工作区外的用户Temp独占目录，主控再次核两文件大小与哈希不变、旧位置不存在；仅证明备份生成和目录可读，未实际还原，也不含库外blob。S迁移风险四文件修复I-S-MIG01后累计源审C/I/M0、18项纯测试及静态通过，原任务固定e9ccaddd615d948ef508967ff2772d37627bc30f，接入后续组合841956f97c6cb081b1b6a36229897f10d2b9bc9f；正式157 raw字节218b230...2296的只读157源计划通过，未capture/连接DB。四文件owned-schema重放尚未运行，不等同Prisma部署。UI正在准备五类编辑/五类上传；第六类开庭及旧外部CORRECT所需单一新合成角色case.external-entry.create授权被自动审批拒绝，等待用户明确确认，未写Grant；旧受理/联系方式兼容另有缺口。未执行156/157、未更新持久预览，也未把准备结果称作最终浏览器或迁移验收。

最新接续验收（2026-10-15，16:21 UTC）：独立155开庭候选c4c06820355b6ff7b2bbde34e8c6a6e3912814fd/treea0850faff5a568988f53884eb584a601720965ce正常本树生成/构建通过，protected DB-only唯一专项实际1/1，无skip/flaky/retry，原独立Reviewer核证据Spec/Quality C/I/M0，原155开庭实跑阻塞关闭。schedule-first实际走严格40001安全退出及新独立null重扫，其余三组竞争实际取得锁；这些结果由实际通过的断言和冻结源码hash证明，没有另存完整raw return。旧8案事实逐字段不变，新9案保留，155/R2身份/指纹保持、标准锁释放，主控核37份证据哈希。旧a539/d4b/9ba失败保留；此结果不代表main已含该产品、不覆盖156/157或后续完整门禁。

后续完整源固定270150a5e72334fa7c62f63f62e4cff0462487b0，源/测试增量审查C/I/M0，67a阶段fast prepared及270标准快照strict通过，真实156/157尚未运行。原S已恢复准备四文件迁移风险专项，尚不连接数据库；六栏逐项真实点击/五kind浏览器选文件尚缺独立专项，已为原UI保留c253分支并在原目录建codex/section-record-ui-browser-acceptance（clean270），新四文件brief落.local/ui003-evidence/section-record-ui-browser-acceptance-brief.md。App恢复原UI与runner备份准备的消息报AbsolutePathBuf，未启动这些动作，待父级有效通道转交；现有S继续，不因单项通知失败暂停其他工作。持久预览继续冻结。

接续集成检查点（2026-10-15，16:00 UTC）：155三列表已原子推送main与任务分支，远端双ref及本地主main实核b39b90e89b3c1fd2cdc8258162e28553b613a07f，主仓既有.pnpm-store保留。产品验收仍绑定下述19a，b39仅四份非执行文档/快照收口，原Sol允许限定复用。六栏/上传源组合已接E69ac113、Hf83fc13测试修复为1e84c60ad15b57fcd3140b7d46d6eb86d93c032b；原Reviewer核八文件增量Spec/Quality C/I/M0，关闭E固定15437及H泛准入/修改既有roleA Grant两项测试Important。E纯40/H纯46及类型静态通过，只是源码/离线证据；156/157尚未迁移或运行专项。

开庭155在clean9ba66d3正常生成/构建后仅诊断一次，真实仍FAIL；本次直接捕获P2010、nested SQLSTATE40001、TransactionWriteConflict，事件为first取得锁→second尝试→first释放屏障→second拒绝，未将缺second取得锁视为通过。主控核32份证据哈希，4新增合成案保留、155/指纹保持、锁释放。原Owner仅修测试结果矩阵：扫描器第二方明确40001可证明安全abort及后续新扫描；未来/null不推进，过去有效日期需恰一次推进后幂等；人工Command/其它异常仍严格。生产/隔离/即时重试不改，待固定候选补审及唯一runner重验。原d4b无数字SQLSTATE与本次9ba直接元数据须分开记录。

最新正式验收（2026-10-15，15:50 UTC）：155三列表固定候选19a0df2ba97d9acaa3b55b5d732570dc55351167/treef8d9d6b20437141c5ab9afe3a80421cb7abdb5f2已完成正常完整verify和同树三suite真实9/9，均exit0。工具94、前端2006、后端1532及双构建通过，真实NT006探针包含在后端115套全量测试中，资源锁已观察并释放。9项无skip/flaky/retry，正常3101/5174服务退出；R2完整身份、155迁移名称/checksum/完成状态与标准指纹保持，原public事实保留、无baseline重跑/清理。主控核53份原始证据哈希及9份trace，回执.local/ui003-evidence/formal-155-19a-receipt.json；限定三列表累计源码/文档审C/I/M0。三列表原位办理、精确未知请求恢复及当前分页筛选保持已完成验收，按既有授权收口交付；完整证据见VALIDATION。

接续工作仍未完成：六栏/上传独立源组合由4b81beb接E测试准入69ac113为6b6a1bbd57a4a970d6f1cdc2fc68ac88ae781166；E四文件40项纯测试/类型静态及原Sol0通过，真实156/157未运行。H正在仅专项中改用独立合成actor/role，禁止改既有66 Grant和安全行。开庭155诊断9ba66d3/156诊断d995be2只补安全错误观察、原锁断言不变；原d4b实库失败仍开放，runner在三列表之后仅受控复诊155。随树C/e6详情编辑独立浏览器验收仍Pending，旧破坏性辅助suite不得在保留R2运行。持久预览81ebfed/150及5186/3206/15436未操作；本批三列表验收不扩大为六栏、上传、开庭或生产交付。以下恢复检查点保留历史候选与失败边界。

最新恢复检查点（2026-10-15，155三列表独立候选）：远端main/任务分支最后实核b318411，本地主控已仅快进0de7b8f1865dcddb06ac64195f7cd27419b15526，保留远端历史而未推送本批产品。该155候选后端相对已交付269c73c逐文件零差异，没有156/157或新六栏API；R2 baseline实际追加批准102行通过，随后L+C2在482f真实6/6、N在b388真实3/3，均无跳过/重试，155完整/指纹保持，正常服务和标准锁退出。主控核baseline25份、L/C2 40份、N56份证据哈希；两运行树backend/scripts/config/shared app/API逐文件一致。限定三列表累计Spec/Quality源码审C/I/M0，正固定候选执行verify及三suite组合验收后交付，不把既有9项称合并tree同次实跑。随树C/e6详情编辑依赖不计本批浏览器验收，其辅助破坏性fixture禁止运行、独立验收Pending。

接续六栏/上传源码组合4b81beb99d635ecf39dde4d8394dce70485203bc/treee0e518db11cc89043b7660db4756c9853e9fbbb7，含S9352e5f的17文件、N绑定、C2上传宿主416d622及两套联系人夹具，累计产品静态Spec/Quality C/I/M0。9b两端/根类型通过，C2增量48组件及作者两类型/静态通过，未称4b完整verify。157提交仅CRLF规范为LF，正式SHA218b2309215b418c0e6ec3a5c072cb3f16034946002dbf69a6dad07f11f02296，另16文件与冻结哈希一致；旧155/冻结156不变。E hard15437及H generic准入/向baseline roleA补Grant分别为测试Important阻塞，待原E/H只改专项；H需本轮独立合成actor/role，不改原66 Grant和安全行。156/157尚未执行。

独立开庭d4b重验越过联系人夹具后，锁竞争缺second:acquired并记P2010而FAIL，合成案0→4保留，155/指纹及锁释放保持；实际SQLSTATE尚未知。原Owner只读诊断，优先请求唯一runner读取已有PG stderr，未写新诊断/放宽断言或改隔离/生产即时重试。该树不在155列表候选，不阻已通过列表。旧库与持久预览未操作；父级已恢复runner/C2/N，E/H及PG日志待转达集中在.local/ui003-evidence/eh-r2-test-readiness-relay.md与hearing-d4b-failure-relay.md。下文旧未prepare/未提交/未运行说明为历史，不覆盖本段。

最新恢复检查点（2026-10-15，14:41 UTC后）：上次远端main/任务分支与本地主main实核1dd4034，仍只是文档交付，产品边界269c73c不变。R2首次155独立开庭专项在a539ae4/tree48eae422实际执行exit1；生成及本树构建通过，前后clean、标准指纹及155完整名称/checksum/完成状态不变，实例healthy、标准锁正常释放。失败是seedOwner合成客户缺少联系人兼容投影关联触发既有23514，案件0→0，未到开庭或竞争验证。原开庭Owner已由父级恢复修专属fixture；禁止修改生产约束迁就夹具。原失败及trace保留，未重跑、未执行156/157，旧库及持久预览未操作。

C2原文件更正列表候选35055d37c11cd49586a567f10521432e3266e146/tree274bb276a406cd8ba3de6c902a466d0d9bbbb245已按五文件哈希代提交、clean；作者真实组件128/128、两类型及静态通过，原Reviewer终核C/I/M0。两个registered record浏览器场景尚未运行且只适用156。已审hook d584+740、材料API3db、C2及上传UI c253接源码组合afb0f4b2865f5b78f380ab7352ceb153bb3835c7/treee697bcbda763fe306aa3fbbf4af9ae09195fa7b1，无该组合最终门禁。上传UI两文件增量原Sol补审C/I/M0、作者213项聚焦通过；C2目录已仅接API与Panel为clean5499b44，上传prep宿主仍需独立续接，发送接口AbsolutePathBuf拒绝，未声称已启动。

追加式R2 baseline6825d52三文件已审、7项离线通过，接独立155列表组合482f56e64f3525c56f936467d468a24d4e837475/treef8e6c803cc1dfde6d83d0bc61f2a0cdb31b2c58c。此组合原无node_modules，已正常离线冻结安装自己的依赖exit0；原baseline实施树的三个node_modules是指向主仓的junction，未在其上安装。baseline实际prepare未执行，可与开庭fixture解耦，由唯一runner串行调度；prepare自身持标准锁，外层不得重入。发runner续办也被AbsolutePathBuf拒绝，完整runner/C2/N续办指令已留.local/ui003-evidence/runtime-and-upload-host-relay-20261015.md供父级有效通道转交。N精确R2绑定仍待回执。

S上传157仍WIP、未迁移：三阶段权限与首次消费闭环实施/源码审持续，律师材料list/open及案件JUDGMENT availableFiles旁路已由S独占最小过滤，后者37项读取测试通过。PUT保持原200、新POST201；专用三类待选池精确当前冻结证明排除及外部证明前隐藏边界已写正式上传合同，普通无context路径不变。尚无最终S候选、157 SQL实际验证或真实上传字节证据，I-SECTION-MAT-01不关闭。下文旧“未启动/未构建/未运行”是历史检查点，不能覆盖本段实际回执。

最新恢复检查点（2026-10-15，R2实际155与上传合同冻结）：远端main和任务分支、本地主main已核d72dd4c，最近仅文档检查点交付，产品仍为已验收269c73c边界。R2项目dev-cor-ui003-r2已实际healthy，完整新容器45addc0179e929dd1dcd4f835b6c6c14c36c2ac4aed5e6cd5842648bf5db5236，唯一loopback15438、持久卷dev-cor-ui003-r2-pgdata、无tmpfs；新空库155/155正常部署exit0，完整名称/checksum/完成状态匹配，实际指纹87ddb629496fbfadd83a201c2518d2ed3406badfff2fd3843d2804f93e18cd42前后一致。主控已核runner回执及六日志哈希，未重新运行DB。尚未seed、构建或suite，156/157未执行。旧15437 tmpfs停止且事实不能声明保留，未start/up/rebuild/delete，预览及用户数据未操作。原runner继续唯一环境/实际执行Owner，追加式baseline/纯disconnect新模块分配ui003-r2-baseline独占树；实际启动待父级通道回执，不调用旧dropFaults链。155开庭专项自建随机owner且纯断连，可在R2绑定补审/源码构建后独立先跑，不依赖列表baseline。

源集成进展：三列表I-LNC-01源码finding关闭，L/C2的R2重绑已审并分别代提交562e4c5/d5835ef，接三列表652aaee；N重绑待回执，真实列表验收未跑。开庭有效日期bridge2db96c7源码审C0/I0/M1，155/156 support精确R2重绑及持久纯反例由原开庭Owner续办，不改变产品/旧链。六栏API最终143f744的217项/两类型/Lint/格式与原Sol0已回执，原body/key及POST abort未知恢复保持；连同已审UI及R2准入增量接全源码组合6b73451，尚无组合门禁。原UI候选a46f593九文件350项/类型/Lint/格式/build已回执，累计独立源码审ACCEPTED C0/I0/M0并接组合；新上传/列表入口/真实浏览器未完成，截图未物化。材料上传合同C4647435经原Sol补审关闭I-UMAT01/02，已同步[精确上传正式合同](superpowers/specs/2026-10-15-case-section-record-upload-contract.md)，S可在新树0d44b52实施157及四E/H新service/spec五处target接线，API仅新增materials两文件、UI随后接线；发送失败由父级转达，未声称实施启动或完成。专用版本首次消费必须精确匹配目标/revision/closure锚，全部20消费表闭合current捷径；旧规则、Grant、stage/Case.version不变。真正功能缺口I-SECTION-MAT-01仍待实现/运行验收关闭。

11:57 UTC用户“继续”后的权威恢复指针：A/B已原子交付远端main与任务分支269c73c，恢复只读核实一致，本地主main已仅快进同SHA；不重跑已交付A/B。L/N/C2、S、开庭及E/H均在原Task／原独占worktree实际恢复，保留暂停WIP。W共享壳fc0cbd3已交接到共同开发基线779ae56；三模块候选尚未整体验收。S材料稳定9a78e55仅两文件，已接E c7393a6／H1d61e36，S路由编译仍待两域稳定服务提交；S有效读取cbc2a2e已冻结；路由／迁移仍WIP，待最终组合。开庭7cbdec2仅修三测试文件，I-HCHAIN01独立源审已关闭，仍待正式155专项，不称DB通过。SD-59最小[执行后续规格](superpowers/specs/2026-10-15-execution-filing-followup-contract.md)入队CORE-EF-001，等待共享文件交接；不新增执行结束日期比较规则。持久预览81ebfed／150及原数据继续冻结，下文旧“待交付”等为本次回执前历史，不覆盖此指针。

更新日期：2026-10-15。本文件只保留恢复当前工作的最小事实；历史状态见[历史状态](project-status-history-through-2026-09-18.md)，候选证据与集成事实见[验证记录](spec/v0.1/VALIDATION.md)。

SD-58文档0c202fa已接入；W共享壳fc0cbd3已交可编译微合同和25项直接测试。L/N/C2从共同开发基线779ae56接手原独占文件与已交接Panel，开发与验收按各候选推进。独立S首合同8b18c85、材料9a78e55已冻结；新列表及后台产品不混已交付A/B验收树。

## 当前阶段

**2026-10-27当前：** v6已确认需求实现与本机验收完成，现为离线候选交付。下方旧断点保留历史，不恢复旧权限、会话或运行额度。

最终恢复断点（12:45 UTC前后）：正式合同／SD-59文档0a6af4f已正常原子推送，远端main与任务分支及本地主main核实相同，产品仍为269c73c内容。三列表55cd453产品源审C/I/M0、I-UXQ-C01和I-UXQ-D01关闭，但整体Quality被I-LNC-01阻断：L新E2E未做UI003精确准入且afterAll走旧全局dropFaults；C2 support未钉本批dev-cor-ui003／15437／dev_cor_test。原L/C2修复发送工具失败，待父级原通道恢复，禁止调度这两新suite或旧破坏性专项。S路由／156迁移d0ff2d6及H专项405c849已冻结并接成S f5e5bfa，未PG；scheduler仍读原hearingAt是另一个组合阻断。为原开庭Owner预备独占hearing-effective-date-bridge／codex同名，HEAD a99c93b8e87d1ce5ffd2ccca277b061a3b6f645b（tree80ccaa66a27048208fd2be47b450061bc4dfdcf2），仅S稳定组合＋已审d11/7cb，尚未编译／验收；原155候选目录保留7cb。父级需沿原通道恢复开庭Owner在新bridge只补effective候选／锁内读取与竞争反例，原纠错／取消／SD-06／回执条件不变。先验155开庭及三列表，再迁156，不重置保留实例。前端严格decoder／六栏接口UI接线仍待独占Owner，不能称分栏完整交付。持久预览81ebfed／150及原数据始终冻结。

最新稳定候选：L7b5d230、N2cf6c5c、C2063603b已代提交且原目录干净，开发组合55cd453仍待最终审查与真实门禁。S有效读cbc2a2e已冻结，E最小日期修正与H稳定六文件已接入S fa55f9d解编译依赖；路由／迁移WIP待S验证。六栏[正式更正合同](superpowers/specs/2026-10-15-case-section-record-edit-contract.md)已回填，E新增三Action不自动Grant、H复用既有三Action及严格内部范围；不改变旧开庭纠错的阶段／判决后阻断。不新增执行／结案／归档互相比较或执行终端日期对审理反向上界。

CORE-UI-003 A/B已验收并原子交付269c73c，远端双ref及本地主main已核实；接续为三列表原位办理及分栏／开庭补缺并行。人工预览source81ebfed／150保持，CA019占位未冻结；新反馈补交CORE-EF-001仅独立最小Spec排队，不混A/B交付。

实际验收：20877386352f700652f08b505ec8d18e432bd2f8／tree004c8acba7c40264979d01bf33c04e901b9a863a于09:46:02～09:46:51 UTC B-only1/1 exit0、retry/skipped/flaky0；真实POST201丢响应→刷新→原body/version/key恢复，阶段只推进一次、审计/回执各1，保留第2页筛选及编辑取消/保存。A在da37实际通过；A正文/公共seed与运行输入不变，工具94/NT0062及eb367前后端单元/双构建按11组相同输入限定复用，未称同树fullverify或同次A+B双项浏览器。独立累计Spec/Quality ACCEPTED，新增C/I/M0；I核4日志/1trace哈希、完整容器/155历史/前后指纹匹配。收口只文档，预览不部署。GitHub Actions workflow实查0，不宣称远端CI通过。

并行所有权：L01a13ef4-7a94-711b-b872-e704edad900b、N01a13ef4-c67e-70c6-9886-6ab55e035008、C201a13ef5-18fa-74b4-ad9d-59d049a7f011的独立worktree经正式审批代建、准确779ae56且clean，均读回接手；未改ACL/删锁。E01a13ef6-25e5-73c8-a06a-477d92c62035、H01a13ef6-7833-7574-822e-b3d8660d3008已自行正式审批建8b18c85独立目录，S独占共享接线。开庭Task01a13ee7-9270-7502-99e0-c4fab53be006独占旧service/spec及专属support/E2E，d11c26c产品源审通过、测试I-HCHAIN01待原Owner修；均非A/B交付前提，均未接本运行树。

da37f88实际通过工具94/94、真实NT0062/2及A浏览器共用原因/归档刷新重登，B旧URL正则失败保留。断言c25987d接d4be97a后，fa16b9d2aab2f4cb98bd86cf7506dd4143a9d758／tree a56a62978404d435e9edfe0605dbad47acf7f7a0于09:22:22～09:23:13 UTC真实仅B重验仍exit1：快捷编辑、取消/保存返回第2页筛选和后端字段/版本已过，第518行在重试入口可见但仍disabled时commands0；同一upstream随后201。刷新/原body/key重放/单一事实审计回执未验，整项未过。I核4日志/1trace哈希匹配，指纹与155历史保持，无reset。原测试Owner只加四行启用态/命令完成poll，4207f44861408c48ed81603865808e5518f922bd接15c993a17f491210927730ee10405b77ae479e70，A/公共seed/原断言不改。下一冻结仍仅跑B，原94/2/A及历史同输入单元/双构建限定复用，不宣称新树完整verify。

最近正式全门禁实际在eb367f05806a6394e3415b65b107c2e694f63cbb／tree1e360de44d2c8557d2aef9362382083273c9ddbf通过：新15437空库155/155、失败聚焦20/20，正常pnpm verify工具92／前端1887／后端1532及双构建exit0。浏览器收集因case-judgment support仍默认15433失败，A/B执行0、trace0，不能称产品验收。运行任务01a13e67-4068-778b-a1e9-9d808ecb50e8已停，容器dbb1cbd29c6d65b5aa4fd85317c96167fbd94310c34946edc033fc4f2f9d3695保留；I核14日志哈希全部一致。旧fc4两轮失败保留于VALIDATION，不替换为通过。

Docker正式审批路径和既有测试配置内存注入已实际可用，未改ACL／用户组／配置／通道或生成凭据。原runner父级成功恢复turn01a13eb9-cce3-71fa-94e6-43a3319ed004，现已完成并停止；I的app发送曾报AbsolutePathBuf且未启动，历史错误不等于目前仍idle未运行。后续仍由父级原通道恢复同任务，仅核保留实例和新冻结候选后运行B，原94/2/A证据限定复用；旧eb367f0完整单元/双构建输入保持。NT006外层不重入同锁，不回15433/清历史/禁约束，预览冻结。

C“补齐案件列表办理入口”01a13e59-3cad-70a0-806c-aaede131b0cb在uxq01-c-case-action-entry／codex/uxq01-c-case-action-entry；D“补齐跨模块流程交接”01a13e59-b7fb-71f0-8f13-a802319830ea在uxq01-d-workflow-handoff／codex/uxq01-d-workflow-handoff，均从1f375ea独立worktree实施。C b40225a只读审查报I-UXQ-C01及C-UXQ-C02（误标只读／旧15433清理夹具），D a1bfc53报I-UXQ-D01（正式GET无关联仍留回执直链），均暂不接纳、交原Task修复；六项／两项浏览器未运行。主控仅指挥、验收、合并及权威文档，实施归子任务，具体所有权见路线图。

用户新增案件分栏编辑错误由独立01a13ea6-b164-746d-9c69-7f99b23de0c1实施；基于C的b40225a，I正式审批路径创建section-record-edit-fix／codex/section-record-edit-fix，原ref lock创建拒绝已解除，无ACL变更或覆盖C。编辑只修改该栏已登记信息且阶段不变，流程另行办理；须逐栏真实点击、修改、保存、刷新核字段／阶段，取消无写入及独立流程按钮，未适用栏解释原因。C与此增量同批验收，D择机组合，当前均未修复验收。原Task报告执行邮寄／立案／结束无独立更正、开庭correct会改阶段、跨后续阶段更正受限，须父级裁定后台Task，不以流程Command冒充编辑。截图Library helper因Windows os.setxattr不可用未产出可读文件，未作截图结论。

分栏候选e6c4260a6fb15431ac360b2645a3ad910ee5e35d相对b402精确23文件，clean，源无后台/schema/文档/依赖越界；原Reviewer完整复审新增产品源Spec/Quality C/I/M0，315组合及末尾Closure51只按作者输入限定记录，未真正逐栏PG/浏览器。五个专项仍走旧TRUNCATE/reset/replica清理，C-SECTION-E2E01阻断运行，原C“只读”误导未关闭，不接当前A/B树。I审批开发期check:fast虽曾exit0但期间源变化，不能冒充e6最终门禁。

S共享后端任务01a13eba-6a0b-74af-9ef0-852b446e40c0的首合同已独立冻结8b18c85e66cd6ba59d4e6f93de99dfc205ca07d4／tree3f1adbc0bb123a2db7dca138c97832dc6780a05f，可供父级创建E/H独立目录。精确10文件为schema、共享DTO/spec、六ACL及模型归属registry；实际Prisma validate/generate0关闭C-S00，S补必填expectedClosureVersionId/32项DTO测试及精确锁内比较/幂等合同后，原Reviewer关闭I-S01，六ACL源审C/I/M0、registry仅12模型归cases。S自报后端类型/相关Lint格式通过；真实H命令与DB未实现验收。读取/日历/摘要/新迁移WIP原样保留未入首提交，不接B树；materials/material.service.ts及直接测试独占S。新增两摘要sourceType仍需前端API decoder唯一Owner同步，不称跨端已兼容。

用户最新列表验收要求覆盖线索/公证/案件：操作列用明确下一节点主按钮，在列表内填表提交，成功刷新原行并保持筛选分页；同一步多分支在表单明确选择，无默认/万能stage切换，资料编辑独立。判决可先保存而暂不决定后续，不强造二审受理。当前B仅待推送快捷、C跳详情、D交接导航不等于该新范围已实现；接续独立列表任务及共享弹层Owner由父级创建，当前原功能验收不打断。

## 当前任务

**CORE-OPS-003｜结案、归档及运营优化交付前验收（实施中）。** 当前目标是完成规范化后最终版本的迁移、构建、完整门禁及受影响业务与页面验证。第一、第二批及后续列表成果保留；待确认规则和实际证据见本页顶部及[验证记录](spec/v0.1/VALIDATION.md)，唯一 Current／Next 见[路线图](feature-roadmap.md#current-slice)。以下为历史，不恢复旧授权。

**CORE-OPS-001｜v6离线版本交付完成。** 实现及本机验收已完成，实际测试环境操作等待准确目标授权；业务范围以[v6业务基线](superpowers/specs/2026-10-26-v6-operations-optimization.md)和[唯一Current／Next](feature-roadmap.md#current-slice)为准，当前作者、授权及未验边界见本页顶部；下面旧任务为历史。

**DEMO-OPT-001｜首批 Demo 对齐优化。** 客户分页查询／线索查询与独立客户经理、公证CSV20列、一审缴费截止日／开庭地点／承办法官、账单案件单号／发起日期并行实施。Root单一集成与文档，作者只改各自白名单；共享schema由一审作者独占，175先给客户经理类型，176另处理一审事实／更正／守卫。当前只有175薄片窄审通过，不把作者直接测试等同最终组合或真实业务验收。下一批 DEMO-OPT-002为案件披露资料／调档／专项筛选；财务回填和线下调查排后续，效率候选未启动。具体状态、依赖、权限边界见[路线图](feature-roadmap.md#current-slice)。

以下 CORE 任务保留交付及恢复历史，不构成多个 Current。

**CORE-CG-002｜案件组内材料与费用只读聚合。** 承接已交付首片和既有SD-27／REQ-FE-005，沿原前后端Owner及独立Reviewer并行，最小稳定合同先交接，当前仅代码／纯验证；禁止运行范围见[实施计划](superpowers/plans/2026-10-21-case-group-read-aggregation.md)。下列CG001及更早段落保留历史，不构成多个Current。

**CORE-CG-001｜案件合并办理组首片。** 原前后端并行实现，原独立Reviewer按固定合同和完整候选分段source-only审。源案归属／阶段／版本不改，当前仅代码和纯测试，未开展本片DB／Grant／真实验收；唯一Owner与具体边界见[开工计划](superpowers/plans/2026-10-20-case-handling-groups.md)。下列原切片段落保留交付与恢复历史，不构成多个Current。

**CORE-LD-008｜上一阶段线索批量不取证归档（UXQ-03-B）交付历史。** 范围与Owner见[最小合同](superpowers/specs/2026-10-20-lead-no-evidence-batch-contract.md)，实际170部署／最小核心页面验收及main交付以本页顶部和VALIDATION的新记录为准。批推／CSV和单条不取证不重做，旧额度不恢复。

**CORE-UI-003｜接续六栏已登记资料更正／精确附件上传（155三列表已验收交付）。** 远端main与任务分支、本地主main均实核b39b90e；155正常完整verify及同树9项通过仅覆盖三列表。后续独立section-record-edit-frontend-integration保留六目标精确Command/原body-key恢复、closure双锚、有效读取及专用附件首次消费闭环，E/H测试准入源审已关闭；156/157迁移及真实PG/浏览器仍未验收，开庭扫描竞争测试按本次明确40001诊断补矩阵。不得放宽人工Command或其它异常，不改生产隔离/即时重试/日期规则，预览81ebfed/150继续冻结。

**CORE-CA-018｜外部转入／历史案件录入：已验收并原子交付main及任务分支。** I独占集成、权威文档和DB操作；最终源码／测试7236c8e968e633613db2abd0d72580bc9fb3d4d0／tree75e7cfba61aafe5ac1b79624bb9aa76130ace23b，同干净候选PG／Chromium22/22及工具80/80实际通过。真实独立来源16阶段、后续合法Command、材料冻结／字节、金额未知、并发／回滚及撤权最小投影已验收。新155前向修复真实REMAND子轮受理后的守卫衔接，150→155空链／旧事实保持／失败原子及重试1/1，官方隔离15433 public155/155；旧142／150～154不改。完整verify实际2fc8ee8通过80工具／1862前端／1531后端及双构建，330后台／256前台／34工具配置逐blob一致限定复用单元／构建，79a严格context／Spec／全类型／Lint／格式实跑通过，不称723或收口HEAD完整verify。独立最终Spec／Quality ACCEPTED，未闭C/I/M0；2026-10-15 05:58 UTC两远端实核79a76d5，最终末次SHA见回执。详细候选、失败及证据只见VALIDATION。5186／3206／15436保持source81ebfed，原进程健康200，未重启／迁移／替换／增CA018真实Grant；历史2案／6凭据不冒充人工测试后的当前数量。OPS-01-A～E按用户要求仅设计入队，INPUT-016／UXQ-01～06仍未实施；CA019仍占位未冻结。

**CORE-CE-002｜二审受理字段补缺：已完成验收和持久预览同步，已正常原子交付main与任务分支。** 稳定源码／测试候选81ebfedc41967ea76e113c748ca1bd426b6743e7（treef3cc0ec1f20c14a135b1918e5b51c95f59fdd268）独立双轴ACCEPTED、C/I/M0；22项PG／Chromium边界按原19项＋旧2项相同输入证据＋本次律师1项实跑闭合，迁移专项1/1通过，不称同一HEAD单组22全过。完整verify实际597bace通过80工具／1819前端／1473后端、静态及双构建，后续仅测试夹具／操作等待和文档变更，按已核输入限定复用。真实APPEAL根下受理日期／法院案号可登记、带原因更正及清空，资料revision独立；不改Case版本／阶段／一审案号／归档锚。持久预览5186／3206／15436为source81ebfed、150迁移，原2案／6凭据、130张原非会话表、授权／材料／配置保持；原账号旧两编辑Action继续可用，case.second-instance-acceptance.update于2026-10-15 01:39 UTC按用户明确授权仅授予原测试账号、原部门DEPARTMENT范围；132项保持检查通过。两案无真实APPEAL来源，权限允许但表单不符合登记条件，未造数据；五分钟只读会话已撤销。证据见VALIDATION及本机ce002-evidence／预览runtime；CA018当时暂停，现已按Current恢复；其他详情UI两条待办仍在各模块功能交付前验收。

**CORE-CE-001案件字段编辑补缺｜已验收并同步持久预览，已原子交付main与任务分支。** I独占ca015-integration／codex/case-record-edit-integration及权威文档，全部实现作者停写。依据SD-55交付被告电话／地址普通保存、一审含发回受理日期／法院案号带原因更正；独立资料revision，不推进Case.version／stage，不改归档锚、原事实／回执／冻结文书，不自动增权。二审独立受理字段留下一小步，CA018暂停。

最终源码／测试候选90ca244df2ffb95917026226411978dc2197a569／tree8ef42b4b8fd5e69797e15a0bbcc2577e1ec683ae，同干净候选11/11真实PG／Chromium于2026-10-14 14:43:56～14:45:33 UTC exit0；覆盖新7项和旧兼容4项。独立累计Spec／Quality ACCEPTED C/I/M0。完整verify实际fa6a38e于13:06:57～13:12:07通过80工具／1814前端／1467后端、静态及双构建；后续仅E2E日期／入口／当前服务snapshot临时schema准备和恢复文档／快照变化，产品／单元／构建输入完全相同，明确限定复用，不宣称最终HEAD全仓实跑。148链及146旧资料迁移专项959eb312于13:00:27～13:00:51先真实1/1通过，随后15433 public前向148成功。失败、分类修复、自动审批拒绝未执行与聚焦GREEN均保留，准确证据只见VALIDATION及ignored ce001-evidence，不拼接通过。

持久预览source90ca244、678个后端构建文件与已验fa6逐字节一致，5186／3206健康200，15436已前向146→148。新完整146备份1114390字节、SHA256 79f257e240b7a1d54ac603b4404d317d9ada76eaafc8ebdac60d930c897a12a6，TOC可读、未演练恢复；旧备份／dist保留。升级阶段127张原业务／凭据／授权表、2案／6凭据、材料、配置与原146迁移行保持；正常原私密账号两案×桌面／手机只读通过、0业务写入，当时两个新Action明确禁用且有原因，未自动授予Grant；升级没有reset／seed／改密码或生产操作。主仓原.pnpm-store／stash及其他工作树保留；2026-10-14 14:53:52～14:53:55 UTC正常原子push exit0，main／codex/case-record-edit-integration及本地主main均实核d626334a7a789b0a8d6e03460e32c8659b157482。首次推送后ls-remote遇GitHub443短暂超时，只重试只读核对后两SHA相同；未重推或覆盖。末次仅补本回执与快照，产品／测试输入不变，最终SHA见ignored回执及交付报告。

### CE001本地测试账号明确授权

用户随后明确同意“测试账户可以开通”，15:11:26 UTC仅为唯一原测试账号ca013_preview_admin（CA013 Preview Administrator）增加case.defendant-contact.update与case.acceptance.correct，沿用CA013 preview部门既有DEPARTMENT案件范围。原角色所有历史／当前分配均仅该账号，未新增管理员／账号、未改其他账号／角色或密码；role版本2→3、目标authorizationRevision2→3并记本机审计。15:14:54两案真实后端均有两Action，两个表单逐案打开／正常取消通过，业务写入0；五分钟临时内存验证会话已撤销，没有读取密码或创建长期凭据，也不把此轮称为正常密码登录。126张非权限／审计表及其他用户／角色两个子集共128项保持，原Grant／审计整行另核不变，仅新增两Grant和一授权审计及正常会话活动，原2案／6凭据、材料／配置／148迁移和产品源码不变。精确回滚只移除两新增Grant并递增角色／用户revision、追加撤销审计，不降revision或删历史；须另获回滚授权，未执行。证据和回滚脚本见P本机runtime/ce001-permission-{granted,before,after,browser,session-cleanup,after-verification,final}.json及ce001-permission-rollback.sql。

**CORE-UI-002后续展示小修复｜已验收，持久预览已同步；已原子交付main与修复分支。** 从原交付eccd28e独占codex/ui002-record-label-followup。全前端58处命中文件按真实阶段、最新记录、选择态和普通语句分类核对；误导步骤“（当前）”直接去掉，不用“本轮”替代，历史标记和真实stage保留，三处成功提示描述完成时结果。轮次／截图／文件版本及费用来源ID移默认折叠详情，真实来源、金额状态和精确旧版本保留。稳定源码be71b5b，独立Spec／Quality ACCEPTED、C/I/M0；108项原候选定向测试、5/5真实PG及审查后32项受影响复验的精确边界见VALIDATION，不冒称最终tree重跑旧14／完整verify。11:19恢复只读核实3b已提交、5项10:07完成、无残留测试；未落盘的预览脚本已补，死亡PID状态保全后原start恢复。正常私密登录三页／三tab×三宽、两案实际stage和详情开合通过，0业务写入。最新146备份另存且TOC可读，2案／6凭据、业务表、授权、配置、材料及迁移与最新基线保持；不迁移／重置／扩权。Next先冻结案件编辑补缺，CA018仍只读暂停；11:30:54～11:30:58 UTC正常原子push exit0，main／修复分支与本地主main均实核d843a62515ea848040296a85a987dd41d1091aa3；末次仅回填实际回执与快照，最终SHA见ignored回执及交付报告。

**CORE-UI-002｜案件工作页已验收，持久预览已同步；已原子交付main与任务分支。** I复用ca015-integration／codex/ui002-case-workspace-integration，唯一集成及权威文档作者；实现Worker均停写。稳定源码／测试候选`648faa1da8a625a7d450a8d999ab7e292deaa446`／tree`6ecd8aef04afa4df8c33882c7a0fc8a23dd29b57`；八栏默认关闭、三页签、真实生命周期分段、字段三／二／一列与分组切换、主／次／危险／禁用动作语义及未知原请求恢复已交付到候选。只复用现有合法Command；联系方式普通保存、受理日／法院案号受控更正、手工时间轴和完整案件收付未实现。

完整verify实际在4419c10cc9461a1ece4f1c71a5ab1934ab72244d通过80工具／1779前端／1451后端、静态及双构建；17组产品／单元／构建／运行输入逐字相同，限定复用到稳定候选，不是稳定候选实跑全仓。独立累计Spec／Quality ACCEPTED、C/I/M0，根静态、格式、strict、Spec实际通过；最终同干净候选PG／Chromium14/14 exit0，时间及证据边界只见[UI002最终验证](spec/v0.1/VALIDATION.md#ui002八栏与抽屉最终组合验收2026-10-14)。

08:40 UTC终端真实恢复，代码和原日志未丢；断连检查点补丁未落盘已补记。旧11项中断、15组合11/1/2和b73聚焦2/1均保全log／trace；两处仅等待真实成功自动关闭的测试断言已独立审查和聚焦验证，未加sleep／force click／放宽原body、key或回执。全部成功后切换调用点已只读核对；只在稳定候选做一次最终14项，不把中断或失败拼作通过。

持久预览5186／3206／15436已同步稳定源码及真实drawer CSS，正常私密账号三页／三tab×三屏宽、原两案合法主动作打开与取消均通过，0业务写入。146链不重复迁移；124张原业务／凭据／授权表、2案／6凭据、材料、配置与旧144迁移行保持，归档新事实0。146全库备份`1113990`字节、SHA256 `ef27cb222f02c0afb7eff51d16cbdf121dc8a934c0220abf05af51274f1b65b5`，TOC可读、未演练恢复；旧备份、dist、主仓stash和.pnpm-store保留。未reset／seed／改密码／扩权或生产部署。精确预览恢复仍见本机README。

应用交付回执：09:22:36～09:22:43 UTC正常原子push exit0，远端main与codex/ui002-case-workspace-integration均实核bac9a2642f239190afd95340d1f24bfea438e15b，本地主main同SHA。末次仅补本段实际回执及快照，产品／测试输入不变；最终末次SHA见ignored最终远端回执及交付报告。原stash和.pnpm-store保留；未查询CI，不称CI通过。

### 已完成CA016恢复证据

**CORE-CA-016＋案件字段摘要＋N2已验收、集成并更新持久预览。** 2026-10-14实际终端／文件恢复；原I目录`.local/worktrees/ca015-integration`、分支`codex/ca016-closure-display-integration`、HEAD`8cc3a8e88a9ce7305e4dee7714f05b81e8268cd2`干净且与最终证据一致，没有挂起文档改动或运行中本片验证。所有Worker已停止；主仓只有已知未跟踪.pnpm-store，原恢复stash保留。

固定候选tree`3a7e0054218b08d4405939ba6bd48c3ed6ff607c`同树PG／Chromium9/9、五项静态实际通过，独立Spec／Quality ACCEPTED，未关闭C/I/M0/0/0。完整verify在fc0a514实跑80工具／1586前端／1411后端及双构建，通过后只有E2E增量和非执行性记录；17组工程输入逐字一致，复用经独立审查接受，不能称8cc或收口HEAD实跑完整verify。失败／修复及准确UTC、tree见[CA016验证记录](spec/v0.1/VALIDATION.md#core-ca-016最小结案资料案件摘要与n2集成2026-10-13)及ignored `.local/ca016-evidence/`。

登记／带原因更正仍WAITING_ARCHIVE，未知日期null，结案额KNOWN／PENDING与实收独立；内部14列真实来源摘要、真实courtCaseNo与N2路由已验收。新两迁移不增真实Grant／Boundary，不改旧142文件。CA017、实收／结清、历史补录、资金发起及生产仍未完成。本次只交付CA016并给CA017简报。

恢复时远端main1471bfa，未含本片；持久预览b26cdfe源码干净，旧进程和15436库均未运行，已按原README恢复专用数据库供备份核验。仅备份、原数据校验及前向升级，不reset／seed／初始化／改密码／扩权；实际原子推送main／任务分支至299cd7c已核，5186／3206为200，15436前向142→144成功；升级前122张原表及原142迁移记录逐字保持，正常私密登录只读三页后120张业务／凭据／授权原表仍一致（仅会话／限流表按登录变动），原2案／6凭据、材料字节及私密配置保持。未新增结案事实、未扩真实新Action授权；完整备份及恢复入口见本机预览README，具体回执只见VALIDATION。禁止触及Demo8123、其他库或生产。

### 已完成CORE-UI-001恢复证据

**CORE-UI-001｜运营字段与列表已验收并集成，持久预览已更新。** I目录`.local/worktrees/ca015-integration`、分支`codex/demo-list-display-alignment`；稳定源码／测试候选`5ad06d1fd4dd7294fab227ea73f56052bf839453`／tree`5ef3342d2d6bc4e8b8ebe292b05bc9ed70325f49`。完整verify在`ed3dc291`实际通过80工具／1443前端／1375后端及双构建；后续仅旧E2E商品summary定位及文档/context，14组产品／单元／构建／依赖／运行输入Git blob/tree相同，独立审查明确接受限定复用；新树根E2E类型／Lint／格式、strict与Spec通过，不能称新tree实跑完整verify。独立Sol两轴ACCEPTED，未关C/I/M=0/0/0；作者实际模型标识未核，不假称。

同17项PG／Chromium统一组合已在上述干净候选exit0，精确UTC／退出码／tree／环境HMAC、首轮失败及最终截图只见VALIDATION和ignored `.local/ui-evidence/`。已读三视口图片：业务宽表在容器内横滚、页面无横向溢出，准确业务编号和日期不拆竖排，原详情／分页／范围／权限保持；长摘要可展开，CSS只限定业务列表。本批没有schema／迁移或新业务Command，不扩大为全部Demo完成。已按明确授权原子推送main与任务分支、主仓快进至应用收口b26cdfe。5186／3206／15436已备份并保留数据更新，121表哈希／计数与6账号凭据一致，2案保留、142迁移未变；真实私密账号只读三页exit0、无业务写入。末次仅补实际回执文档／快照，不再运行已通过门禁；恢复stash与.pnpm-store保留，生产不操作。

### 已完成CA015＋N1恢复证据

**CORE-CA-015＋N1已验收并快进集成main，最后同步实际集成记录。** 唯一I目录`.local/worktrees/ca015-integration`，分支`codex/ca015-execution-finish-integration`；稳定代码/测试候选`8c2f45efd0491d4d4edfc2dab4a83cbe3c423c9c`／tree`537ffac310d70ccb922ab3a80a36edcd7d7b579c`。E1源d2a769c、E2源b2d4ddd、E3自身73986ac＋7457885、N1最终a9083b2均已接纳，原作者停止写入；具体对应与失败留痕只在VALIDATION。

独立Review两轴ACCEPTED、未关闭C/I/M=0/0/0。58fbd5d完整verify于09:05:23～09:09:36 UTC exit0（工具80／前端1337／后端1345及双构建）；8c2f45e只修改旧导航E2E及快照，产品／单元／构建输入未变，独立审查限定复用上述结果。8c2f45e实际check:fast:prepared＋全格式＋严格context＋Spec exit0，09:19:18～09:20:40；同5项标准PG／浏览器组合5/5 exit0，09:19:24～09:21:17，前后环境指纹一致且干净。首次4/5、动态导入、来源身份与登录URL断言等失败保留，不能拼称此前组合通过。

范围仅执行中→待归档的真实结束事实、日期／原因／说明或精确附件，原执行链与回执/字节保留；内部/当前PRIMARY律师办理、客户最小阶段可读。N1落实既有平级两文书组、模块/流程顺序、范围计数、旧原子书签和非法URL拦截。不是全部Demo或16阶段闭环：CA016/017归档／更正、重开、资金发起、历史补录及全面字段／展示对齐未实施。

中央依赖为正常pnpm离线冻结安装、自身store，Node24.21.0／pnpm11.27.0，未关闭预检。只有backend/.env.test的15433测试库应用两新迁移（142文件），未reset，标准入口独占锁已释放。66b85ce／tree662a13d相对8c2f45e仅五份文档/快照，文档专项通过后原子push exit0；远端main与任务分支均实核66b85ce，本地主main于09:32:22 UTC ff至同一SHA/tree，仅既有未跟踪.pnpm-store，原stash仍存在。当前末次记录仍仅文档，不混入产品改动；CI状态未查询，不称CI通过。

预览已按用户授权原位升级：旧ca013-014-integration固定detached66b85ce，5186／3206／15436不变。09:43:35～09:43:59 UTC升级exit0，迁移140→142；114张原业务表计数／内容哈希相同，两条案件、原账号／私密配置保留，未reset／seed／创建账号／改密码。09:45:06 UTC登录页及health均200；随后可见Edge原会话重新加载，模块和两个文书分组顺序、两案及分组计数正常。备份已校验可读，恢复见旧preview的.local/ca013-preview/README.md及runtime/ca015-*.json。Demo8123、共享15433与生产未操作。主目录原cases.ts stash b07482c2c6130baa39cc43658f3dadb17cf81551及未跟踪.pnpm-store/仍保留。

下一批仅按既有路线图排运营Demo字段与展示对齐，公证优先、线索／案件随后。只读审计01a13475-5465-773e-9173-b7d97424a00a已完成，不是验收证据或当前收口前置；案件API/列表/详情与本批共享文件，须从收口后的基线再派唯一作者。

### 已集成分页批次（2026-10-13）

| 任务            | 线程／分支／实际worktree                                                                                                                 | 当前事实与下一步                                                                                                                                                                                                                                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| U1 内部案件列表 | 01a133cb-c9e7-749c-af40-992386d5c01d；`codex/u1-internal-case-pagination`；`.local/worktrees/u1-internal-case-pagination`，基线`953ae33` | 白名单实现已完成。最终源SHA`9d93abc4e819fce1c3d751a6ea24a8d37eed4cc3`／tree`ad1b51a0697d60a1625875fe7a46662708455c56`；完整证据已核其ignored `.local/u1-evidence/report.json`，56/56、frontend类型／Lint／格式exit0，已由I接纳为`2a8b8d0`。URL只存page，每页固定20，无新增筛选契约；真实21条双端普通密码两页组合验收2/2通过，已快进集成。 |
| U2 客户案件列表 | 01a133cc-2794-7575-830b-1f6d93427014；`codex/u2-client-case-pagination`；`.local/worktrees/u2-client-case-pagination`，基线`953ae33`     | 实际本地候选`025694b43eee9fbcfd7aa9a49f144472112af08c`／tree`94358ecc5c6a2545e7f1914480b8751baaa6b7d2`，已核提交只含两个白名单文件。最终证据已核其ignored `.local/u2-evidence/checks.json`，36/36、类型／Lint／格式exit0；I接纳为`2c7d4ff`，真实客户21条两页组合验收通过，已快进集成。                                                    |

两线隔离依赖的pnpm元数据校验异常已报告；未修改锁文件／patch／pnpm策略或.pnpm-store，作者使用已核项目Node直接运行已有CLI。作者报告不代替I最终组合证据；I正常pnpm门禁已通过且未跳过依赖预检。现有预览于UTC06:29只读登录页及health均200，来源摘要仍只确认两条不同案件；21条双端证明来自固定15433合成测试库的普通来源API和真实密码会话。账号／来源链仍在既有私密runtime目录，不在聊天传密码。两线无需改环境或新造数据，I已在稳定组合候选上完成真实两页验证；原测试库准备器仅供固定15433合成验收库，不得用于持久15436预览。

D1报告已收到，只作为历史补录技术建议，不是分页或历史补录验证证据；其关于B13／B15仍未决的基线描述已被本轮SD-54批准替代，以当前Decision／Spec为准。可靠外部身份缺失时的疑似重复处理，以及前序日期未知时的接续校验，留历史补录技术冻结时最小确认，不重问B12。

### 并行恢复位置（2026-10-13）

| 线  | 分支／worktree与已提交代码                                                                                                                                                                                                                    | 组件／接线／正式验收及合入状态                                                                                                               | 下一动作／阻塞                                                                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| A   | `codex/ca013-014-integration`；`.local/worktrees/ca013-014-integration`；`ada40f9`主实现、`4ae29e9`源键索引、`0c7be16`NULL引用守卫修复与严格回归                                                                                              | CA-013／014端到端实现及本地正式验收通过；已推送并快进集成main                                                                                | 原A及日历／台账组合均已验收并集成；原证据边界保留                                                         |
| B   | B1 `codex/parallel-b-funds-read-foundation`／`.local/worktrees/b-funds-read-foundation`，`afc8ba61`两文件；B2 `codex/b2-customer-settlement-loop`／`.local/worktrees/b2-customer-settlement-loop`（任务01a132ef-49c9-771d-a333-fa7cc4eb700f） | B1只读人工事实表与13项聚焦测试完成；B2 `60ecf1c`接线完成，I接纳为`c3af081`；97项本线及正常浏览器通过，已纳入最终组合验收；不是完整费用中心   | 沿现有客户API登记→刷新→逐笔→更正→历史，保留权限／未知请求恢复；本批不发起支付，B18～21／E03仍开放         |
| C   | C1 `codex/parallel-c-calendar-month-view`／`.local/worktrees/c-calendar-month-view`，`67364cc`＋`cc795abc`四文件；C2 `codex/c2-calendar-page`／`.local/worktrees/c2-calendar-page`（任务01a132f0-0b7b-7163-b50c-35bf24b89016）                | C1回本月／今日／图例／悬浮／精确ID组件47项完成；C2 `b4b2531`接线完成，I接纳为`d90675e`；77项本线与真实来源／三角色浏览器通过，最终组合已验收 | I提供冻结calendar接口、真实一二审与当前协议源、同范围统计及路由；缴费／其他节点按用户决定未接入，不造期限 |

暂停恢复：用户10-12明确暂停、10-13明确继续；今日复核HEAD／tree／上下文／活动写入者和资源，原测试容器从停止恢复健康，保全并释放已核PID及子进程均不存在的旧资源锁。新组合日志`.local/ca013-014-evidence/formal-e2e-20261013-093551.log`已完成，未重跑已匹配静态门禁。后续发生中断时先核本表实际工作树、候选及最新门禁结果，再恢复未完成部分，不从头调查。

2026-10-12已按用户新授权快进main并原子推送CA-012及附属反馈分支，首次集成`e6c53d1`／tree`05d5c48287edea2735a7cf015667683ea5762b9d`与已核收口一致；真实远端SHA和包含业务`5b77d00`／流程`eab6494`均核实。CA-012已完成已集成，CA-013未领取；证据候选和门禁边界保留，之后仅四份集成状态文档专项收口，不改执行输入、不重跑完整门禁。远端无保护／ruleset／Actions工作流／check-run／commit status，不冒称CI通过；详见[集成记录](spec/v0.1/VALIDATION.md#ca-012与开发反馈优化集成2026-10-12)。可复用工作区回到main并保留；未部署或创建试用账号，人工／开发／生产库未操作。

2026-10-12用户授权CA-012推送／集成并复盘优化。现场干净，从收口`5b77d00`建立附属`codex/ca012-development-feedback`；真实origin/main核实仍为`d57b359`，main未保护、rulesets为空、Actions workflows为0，未冒称CI通过。实际流程候选`eab6494`经独立非实现Sol两轴ACCEPTED、未关闭C/I/M0，完整verify退出0（工具80、前端998、后端1222及双构建）；扩展契约127＋159项与兼容4/4均退出0，候选／环境前后一致。只补既有预检的权限页面／旧重提选测、范围护栏及恢复锚点，未改业务／迁移；证据与效率结论见[本轮记录](spec/v0.1/VALIDATION.md#ca-012开发反馈优化与效率对照2026-10-12)。完成文档收口后按授权集成并核远端；Current仍CA-012已完成待集成，CA-013未领取，不部署。

运营试用只读核对（2026-10-12）：本机人工前端5182登录页和后端3202健康GET此次均失败，不能以历史账号／合成数据验收记录宣称当前可访问，未启动、部署或创建账号。未找到可供运营直接访问的共享测试地址证据；最小试用需明确本机或远程、隔离环境／版本／迁移、运营权限、合成数据及冒烟，已完成前段能力可组织小范围试用，不必等CA-013～017及外部／历史补录全部完成。访问方式、环境负责人和试用范围未定，不按单片耗时乘切片数承诺日期。

2026-10-12用户授权开发CORE-CA-012，基线main`d57b359`，分支`codex/core-ca-012-execution-confirmation`，本地已验收待授权集成。按SD-52确认整套不可变执行提交；运营／当前PRIMARY律师办理，客户不扩大材料读取。实际候选`e5ccf8c`／tree`dded001ee691915813078033f64a4c6375559a48`通过独立非实现Sol Task／Final及修复补审，两轴ACCEPTED、I-01关闭、未关闭C/I/M0；完整verify退出0（工具77、前端998、后端1222及双构建），36文件隔离PG／Chromium163/163退出0，前后候选及环境一致。确认前重提保留、确认后服务／SQL阻断已验证，测试库前向升级至136条。正式门禁UTC06:30:36完成，完整证据、真实耗时、失败与收口边界见[CA-012验证记录](spec/v0.1/VALIDATION.md#core-ca-012-确认执行材料2026-10-12)及ignored `.local/case-execution-confirmation/`；不推送、合并main、部署或操作人工／开发／生产库。

2026-10-12附属效率优化已本地验证，分支`codex/ca011-development-feedback`：CA-011会话明确结束、收口`fbe3b9a`且现场干净后，增加两个按需案件兼容预检入口及选测范围护栏，不改业务实现、迁移、原断言、正式门禁或Current／Next。实际规则／脚本候选`5303dce`经独立非实现Sol终审及补审两轴ACCEPTED、未关闭C/I/M0，完整verify退出0；契约预检126＋103项通过约14秒，三项PG／Chromium兼容冒烟通过约29秒。入口实测合计约43.5秒，同等切片总耗时与返工下降尚未证明，不阻塞交接；完整范围、失败修复与收口边界见[效率优化记录](spec/v0.1/VALIDATION.md#ca-011开发期兼容反馈优化2026-10-12)。已随CA-011按本轮授权推送并集成main；组合tree见[集成记录](spec/v0.1/VALIDATION.md#ca-011与开发反馈入口集成2026-10-12)。未部署或领取CA-012。

2026-10-11附属任务已验收并随CA-010推送、集成：最小完善既有前置契约反馈、旧测试兼容和交接规则，未改业务范围、测试覆盖或门禁脚本。实际规则候选`26b4f23`通过独立非实现6 Sol Review两轴ACCEPTED、C/I/M0及一次完整verify；结果和证据边界见[前置反馈修复记录](spec/v0.1/VALIDATION.md#切片前置反馈最小修复2026-10-11)。实际提速未量化。

唯一Current为**CORE-CA-012｜确认执行材料（已完成，已集成）**，Next为CORE-CA-013未领取；指针与范围以[路线图](feature-roadmap.md#current-slice)为准。分支`codex/core-ca-011-execution-materials`从main`caba39d`建立，按SD-51交付运营／当前承办律师首次提交、确认前留原因重提、精确历史下载与执行准备组导航；客户只兼容新阶段，不获取未确认材料。实际候选`f206df0`／tree`0c20e04f184c6d0ff85849be87ee0f70ce2e6921`通过独立非实现Sol终审及补审、完整verify和34文件隔离PG／Chromium158/158，未关闭C/I/M0；完整证据、失败历史和文档收口边界见[CA-011验证记录](spec/v0.1/VALIDATION.md#core-ca-011-上传执行材料2026-10-12)。仅测试库应用四份前向迁移至134条，未改已执行SQL；人工／开发／生产库未操作。2026-10-12已按授权推送并快进集成main，组合tree见[集成记录](spec/v0.1/VALIDATION.md#ca-011与开发反馈入口集成2026-10-12)。未部署或领取CA-012。

2026-10-11实际业务候选`38c7ab98dad1717bdaeeb9956208291f96ba49ce`／tree`53309640bdc258ea29eec4dade1d3784b01bb1b4`已通过独立非实现6 Sol Task／Final Review及修复补审，两轴ACCEPTED、未关闭C/I/M0。完整verify退出0，工具74/74、前端963/963、后端1206/1206及双构建；适用31文件隔离PG／Chromium147/147退出0，无跳过／重试，包含本片5条真实浏览器流程和130条迁移链。正式命令前后候选与环境一致。失败历史、累计文档收口和证据边界只见[CA-010验证记录](spec/v0.1/VALIDATION.md#core-ca-010-二审办理与结果2026-10-11)，完整报告在ignored `.local/case-second-instance/`。只升级15433独立测试库，人工／开发／生产库未操作。前任律师参与期历史查看仍属SD-44后续；当前承办结束后的拒读有真实PG服务证据，不冒称浏览器已有结束承办入口。历史外部异模型Pending不追认。

实际候选5cc84c1/tree2dd737a完整verify通过：工具74/74、前端892/892（84文件）、后端1171/1171（93 suites）及双构建；全库隔离PG/Chromium293/293通过，覆盖完整112条迁移链、旧事实/回执、SQL负例、失败原子及重试。原非实现Sol对八片累计及最终回归补审Spec compliance/Quality均ACCEPTED、未关闭C/I/M0/0/0；同模型隔离独立性不足，外部异模型Review Pending。原首轮4f851d9完整verify虽通过，全库为289/293、4项失败；5873d7d最小修复后原审查者补审关闭，保留原失败、trace、RED/GREEN及审查历史，不把旧结果标为新候选通过。完整候选、证据和限制见[验证记录](spec/v0.1/VALIDATION.md)。

人工测试发现的删除拒绝误报版本冲突、批量登记成功文案矛盾已由d659f1b修复，并统一客户页面的业务系统样式。前端Level 1增量实际通过客户组件225/225、check:fast、格式、构建及独立浏览器复测；提交前后16个源码文件校验值一致。2026-10-10按用户授权推送并快进集成main至b719857，远端main与任务分支均已核实；本增量未重跑完整verify或数据库E2E。证据及原高风险门禁的适用边界见验证记录。

最新独立人工入口http://localhost:5182/login，后端127.0.0.1:3202，PG127.0.0.1:15435/dev_cor_manual_cu008_20261009，独立账号及密码保存在ignored .local/manual-test-cu008-20261009/credentials.txt。已核112条迁移名称/checksum/完成态、真实密码会话及浏览器cookie/CSRF创建客户、登记台账和刷新；保留一笔明确标识的合成验收数据。旧5181/3201/15434及原持久卷保留旧构建/91迁移，不重置。E2E仍只使用backend/.env.test的15433测试库和5174/3101；新旧人工数据库、账号、端口及私有文件目录均与其分离，物理主机CPU/内存仍共享。本轮已推送并快进合并；未执行开发/生产迁移或部署。

## 已实现

**2026-10-27当前：** 本轮v6功能与证据见本页顶部及VALIDATION最新检查点；下方为既有模块的历史实现记录。

CA-012整套执行材料确认已验收并集成；具体证据只见当前任务引用。CA-011执行材料提交及确认前重提已验收并集成；上传与推进分开、历史冻结版本保留、上游撤销阻断、撤权清敏感资料及列表正确阶段／办理标识已验证，不重复维护动态台账。

CA-010二审结果、同案分轮重审和受控撤销已验收并集成；具体边界及证据见上方当前任务与验证记录。未将进入执行准备称为已申请执行，未扩展财务或后续执行办理。

CA-009正常选择进入二审或待写执行材料，保留双方／多被告稳定身份快照；有权运营可留原因撤销并回到待判决，更正后重新选择，全部历史及冻结文件保留。撤权、承办失效、原键回执、竞争和失败整笔回滚均已验证；客户只读取原企业允许投影和新阶段，不获取内部判决／选择详情。仅独立测试库升级至117条迁移，开发／生产迁移与部署未执行。

CU008真实人工结算台账已本地验收：逐笔登记实际结算、开票、回款事实，未知与零分开；金额精确到分、更正留史、独立读/登记/更正权限，当前统计与列表同一快照。原键重试、撤权清敏感资料、跨业务冻结及超收显示已验证，不套比例公式、不发起支付。

CU007真实协议及开票资料已本地验收：独立读改权限、不可变版本及精确历史附件，暂停/终止可按当前权限维护；上传未知先存最小标记，撤权清敏感投影并保留恢复入口，人工下载核对后选用。跨业务未知请求冻结保留，旧权利资产恢复仅当前页面内存，不称跨整页刷新保证。

CU006多联系人维护已本地验收：最多一位主要、可无主要，结束关系保留历史；旧平铺接口/回执兼容，准入显式选择活动联系人并冻结独立快照。真实会话的未知原请求、撤权清资料、分页恢复和跨客户迟到响应均已验证，联系人不自动获得账号权限。

CU004仅允许从未准入且无业务关联的草稿软删除和按独立权限恢复原ID；曾准入锁存、身份唯一占用、所有普通入口拒绝已删除客户、不可变审计/事实/回执及未知请求原键恢复已验收。

CU003接通PDF/JPEG/PNG真实权属证明、不可变资产版本的精确文件引用和历史下载，以及逐行人工核对的批量登记。上传成功与登记成功分开显示；每版最多10份，历史冻结不占当前待登记池。未知结果保留原请求，未知上传通过下载核对已有证明恢复，不按文件名猜测或盲重传。若证明池没有可核对版本，保留未知并由管理员核查。

CA-008增加判决事实／精确版本／幂等回执及当前指针，九份前向迁移、两内部Command和一律师登记Command、共享表单与历史下载；运营权限和当前PRIMARY律师范围均由后端校验。累计冻结历史不占未冻结上传池，单次最多10份；冲突草稿不能静默套用新版本，未知结果保留原请求重试。详情刷新／重登和企业隔离已验证，登记／更正均不改变待判决阶段。

CA-007增加真实开庭日期登记／修改／清除、北京时间次日零点自动推进及重启补跑、受控纠错、不可变历史和六份前向迁移。运营及当前承办律师可办理正常安排，有权运营填写原因纠错；未来或未定安排返回待开庭，已到期更正仍待判决，均保留原推进。客户只读本企业原允许投影及新阶段，不获得内部原因或Command。“待判决”不代表法院已判决。

CA-006增加正式立案登记、受理事实／冻结版本／幂等回执、四份前向迁移、运营与承办律师共享表单、待开庭侧栏和三类可后补材料。只推进“待正式立案→待开庭”；客户端只增加阶段识别，不增加内部受理事实或附件。真实账号登记、刷新／重登、精确文件下载与待开庭后补已通过本切片验收。

CA-005增加真实法院目录入口、提交Command／不可变事实、三份前向迁移、运营表单及待正式立案导航；只推进待提交立案到待正式立案，客户不获取内部提交事实／文件。已集成的CA-004保持原验收结论。

SD-44增加独立LAWYER账号身份、外部身份与内部权限隔离、律师档案永久账号锚和五份前向迁移；正式页面可建号、绑定历史未绑定档案、停用及重置密码。运营按真实用户名匹配，律师本人工作台可办理CA-002～005及下载本案获准精确附件；分页、迟到响应与撤权下一请求失效均已验证。

## 未决与限制

**2026-10-27当前：** 当前未决为目标测试环境的正式迁移／编号初始化、真实角色配置及服务器验收，均未执行。本机合成数据验收不等于目标库恢复演练或全操作覆盖；下方为历史限制。

CA-008没有剩余业务验收阻塞。非实现子Agent的同模型隔离终审ACCEPTED，未关闭C／I／M为0；独立性不足，外部异模型独立Review仍Pending（本轮未执行），不表述为外部Review通过。自动测试、工程门禁及同模型审查结果分别见[VALIDATION](spec/v0.1/VALIDATION.md)；原始证据／Review在`.local/case-judgment/`。仅测试public升级至91条，开发／生产迁移和部署未执行。

CA-007～010已集成，已补二审／重审同案锁及撤销／判决更正阻断。退费明细及办理状态仍属B18财务范围；后续执行、外部案件补录和完整财务未实现。CA-011执行提交与上游撤销阻断及阶段守卫已验收并集成；CA-012已补齐确认后重提阻断及同案竞争验证并集成main。后续正式事实仍须增量补齐其阻断与竞争验证，不能以缺少未来表证明未来安全。原有大chunk与pg弃用警告为非阻断。

## 最近验证

**2026-10-27当前：** 固定tree`26104675323ee5d273774681beb72f84d8dce71e`完整verify退出0，6543项工具／单元、5组PG及2条真实页面路径通过。非执行性收口只补实际结果、状态及核对后的快照，详细引用见VALIDATION；下方为历史结果。

2026-10-08完成最小仓库整理及历史迁移探针修复，随后按当时授权推送并快进集成main；详细范围、实际候选、检查结果和律师历史复验限制见[整理验证记录](spec/v0.1/VALIDATION.md#仓库整理与历史迁移探针修复2026-10-08)。当时业务Current／Next不变，随后优先实施客户切片；独立人工测试环境未清理或停止。最新任务以上方当前任务为准。

CA-008实际业务候选`9092414`完成Level 3：完整verify退出0（后端1078/1078、前端706/706、工具74/74），全量隔离PostgreSQL／Chromium192/192退出0；终审finding已全部关闭。候选、环境、失败历史、收口差异及报告位置集中见[VALIDATION](spec/v0.1/VALIDATION.md)，不称文档收口HEAD实跑旧候选门禁。

2026-10-08按授权推送CA-008并快进main至`dac6b1c`，远端两分支已核实；组合tree与收口tree完全一致，累计差异只有状态／证据／对应快照，环境指纹一致。集成专项记录见[VALIDATION](spec/v0.1/VALIDATION.md)，按现行例外保留原业务证据，不声称远端CI或收口HEAD实跑完整门禁。

## 下一步

**2026-10-27当前：** 交付本轮离线包；用户明确目标及所需授权后，再由相应任务办理测试环境迁移、编号初始化、角色配置与部署验收。不自动开展多模态或其他历史任务。

从本工程冻结提交派发N2／B1／P1／F1／D1，准确所有权及依赖只见路线图。先正常聚焦候选、B1独立Review，再固定组合终审／相应门禁；不把准备任务或旧门禁当作CA016已完成。CA017保持后续未实施。

## Resume F已安全收尾，等待新增范围确认

本批14条新增覆盖：8通过、1修复前失败、5阻塞；旧1710行保留、当前coverage.csv共1724行，含来源盘点/历史重复，非全系统通过率。L已完成正常进展保存/刷新/重进/清空、既有第21份裁判文书复选、改判核对取消后真实登记、刷新及650B精确下载；MAN-CA-009页面复测通过。新UI代码8ceb1e1d，实际JS B-f71r1I；check:fast、前端构建及29组件测试通过，独立双轴Review C0/I0/M0 ACCEPTED。完整verify仍因旧公证迁移缺绑定1失败，补充5个owned schema与W/R合法读取范围更正尚待用户确认；不能合并main或称全部验收完成。

已正常登出，W37/R44未启用，L disabled10/binding inactive10，临时Grant0、session0；3101/5174无监听、helpers已退出；15439保留177及资料。本轮累计64请求/1登录、总上传21/21不重置。0003执行准备v17/2进展/1CHANGE，0001第2轮待正式立案v13不变；外录回归、发回撤销、W/R对照仍阻塞。详细证据与断点见VALIDATION最新Resume F收尾表及resume-f-journal.md。按用户关机留档意图，先正常推送当前任务分支备份，main保持64251f4a，待门禁与相邻验收通过后再正常快进推送main；最终远端完整SHA由Git回执记录。
