# 法务知产案件管理系统

本系统为面向法务与知产运营团队的案件全生命周期管理平台，采用前后端分离架构：

- **前端**：Vue 3 + TypeScript + Vite + Element Plus（位于 `frontend/`）
- **后端**：NestJS + TypeScript + Prisma + PostgreSQL 16+（位于 `backend/`）
- **运行环境**：Node `24.21.0`（见 `.node-version`）、pnpm `11.27.0`（见 `docs/environment-lock.json`）

---

## 目录结构

| 路径                           | 说明                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| `frontend/`                    | 前端源码（内部业务工作台、企业客户门户、公证处协作端、合作律师端）                               |
| `backend/`                     | 后端 NestJS 服务与业务模块（23 个业务模块）                                                      |
| `backend/prisma/schema.prisma` | Prisma 数据模型定义                                                                              |
| `backend/prisma/schema.sql`    | **完整 PostgreSQL 数据库表结构 DDL**（仅结构：表、枚举、约束、索引、函数与触发器，不含业务数据） |
| `backend/prisma/migrations/`   | 全量 370 个增量 SQL 迁移文件（正式部署与库结构升级推荐使用 `pnpm db:migrate:deploy`）            |
| `scripts/`                     | 自动化部署脚本（`scripts/deploy-uat.sh` 等）及架构/格式/校验工具                                 |
| `docs/handover/`               | **工作交接全套说明文档**                                                                         |
| `docs/`                        | 技术基线、开发规范、环境报告及业务设计文档                                                       |

---

## 工作交接文档导航

请接手工程师优先阅读 `docs/handover/` 下的四份交接文档：

1. [系统功能与业务操作手册](docs/handover/01-system-guide.md) — 角色入口、业务主链路及 AI 文书识别功能说明
2. [部署、运维与服务器迁移手册](docs/handover/02-deploy-ops-migration.md) — 生产/UAT 环境路径、镜像/手工迁移三件套、日常发布与回滚命令
3. [账号、环境变量与外部依赖](docs/handover/03-accounts-env-dependencies.md) — 必须配置的环境变量、密钥清单及第三方依赖说明
4. [离职工作交接确认单](docs/handover/04-handover-checklist.md) — 代码、环境、密钥切离与验收核对项

### 交接与上线必读注意事项

- **本仓库不含真实凭据与业务数据**：所有真实 `.env` 文件、数据库账号密码、业务数据及私有附件均未提交进代码库；`backend/prisma/schema.sql` 仅包含数据库表结构与触发器 DDL。
- **服务器迁移三件套缺一不可**：迁移或重建生产/测试环境时，需同步迁移 **PostgreSQL 数据库**、**`PRIVATE_FILE_ROOT` 私有附件存储目录** 与 **运行配置**（`/etc/ip-bp-uat/backend.env`、Nginx 与 systemd 配置），否则历史附件将无法下载。
- **密钥切离与大模型配置**：更换新环境后务必重置数据库密码、`AUTH_THROTTLE_SECRET`、管理员密码及大模型 API Key。注意：更换 `AUTH_THROTTLE_SECRET` 后，需登录系统进入 **「设置 → 大模型配置」** 重新保存一次 API Key。
- **数据库建库与升级方式**：新库或升级库请使用 `pnpm db:migrate:deploy` 执行完整迁移链；`backend/prisma/schema.sql` 可用于快速建空库参考或 DDL 审计（若用其直接导入建库，建议另行参考迁移表状态）。

---

## 本机开发环境准备

### 1. 加载项目固定运行时（Windows PowerShell）

每次新开 PowerShell 会话，在项目根目录先执行：

```powershell
. .\Use-ProjectRuntime.ps1
node --version
pnpm --version
```

确认输出版本与 `.node-version` 及 `docs/environment-lock.json` 一致；详细安装与配置说明见 [环境及版本报告](docs/environment.md)。

### 2. 首次安装与启动

```powershell
pnpm install --frozen-lockfile
pnpm setup:local
pnpm db:up
pnpm db:migrate:deploy
pnpm auth:bootstrap-local --department "知产部" --username admin --display-name "系统管理员" --expected-db-host 127.0.0.1 --expected-db-port 55432 --expected-db-name dev_cor
pnpm dev
```

说明：

- `pnpm setup:local` 会生成本地开发与测试环境配置（根 `.env`、`backend/.env`、`backend/.env.test`，均已 Git 忽略），默认开发库端口为 `55432`，专用测试库端口为 `15433`（仅绑定 `127.0.0.1`）。
- 启动后可访问前端开发服务 `http://127.0.0.1:5173/login`，后端 API 为 `http://127.0.0.1:3000`（健康检查 `/api/v1/health`，OpenAPI `/api/docs`）。
- 后续内部成员与权限通过系统内「设置 → 人员与权限」管理，合作律师账号在「设置 → 律师账号」配置。

---

## 常用开发、检查与构建命令

| 命令                          | 用途                                                 |
| ----------------------------- | ---------------------------------------------------- |
| `pnpm dev`                    | 并行启动前端 Vite 与后端 NestJS 开发服务             |
| `pnpm prepare:prisma`         | 在全新目录或清理缓存后生成 Prisma Client             |
| `pnpm db:migrate:deploy`      | 将仓库内已批准迁移应用到本地开发库                   |
| `pnpm db:test:migrate:deploy` | 将仓库内迁移应用到专用测试库                         |
| `pnpm check:fast:prepared`    | 快速静态门禁：模块架构检查 + 前后端类型检查 + Lint   |
| `pnpm typecheck:prepared`     | 前后端 TypeScript 类型检查                           |
| `pnpm lint`                   | ESLint 检查（零警告要求）                            |
| `pnpm format:check`           | Prettier 格式检查（`pnpm format` 可自动修复）        |
| `pnpm build:prepared`         | 后端编译与前端生产包构建                             |
| `pnpm test`                   | 运行前端 Vitest 与后端 Jest 单元/契约测试            |
| `pnpm test:e2e`               | 对独立测试库启动完整应用并运行 Playwright 端到端测试 |
| `pnpm db:stop`                | 停止本地 Docker PostgreSQL 容器                      |

---

## 参考文档

- [技术基线](docs/architecture.md)
- [开发规范](docs/conventions.md)
- [环境及版本报告](docs/environment.md)
- [功能开发路线图](docs/feature-roadmap.md)
- [当前开发状态](docs/project-status.md)
