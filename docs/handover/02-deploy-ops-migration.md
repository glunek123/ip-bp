# 部署、运维与服务器迁移手册（精简版）

## 一、固定运行环境

- **操作系统**：Ubuntu 24.04 LTS x86_64（参考节点规格：`ap-shanghai`）
- **运行时**：Node `24.21.0`（`.node-version`）、pnpm `11.27.0`
- **数据库与服务**：PostgreSQL 16+、Nginx（HTTPS 反向代理）、systemd 服务 `ip-bp-uat`
- **远端关键路径**：
  - 发布目录：`/srv/ip-bp-uat/releases/<commit>`，运行入口软链 `/srv/ip-bp-uat/current`
  - 环境配置：`/etc/ip-bp-uat/backend.env`
  - 数据库备份：`/var/backups/ip-bp-uat/`

## 二、本地开发启动与检查

```powershell
. .\Use-ProjectRuntime.ps1   # 每次新开 PowerShell 须先加载项目固定 Node/pnpm
pnpm db:up                   # 启动 Docker PostgreSQL（dev_cor）
pnpm db:migrate:deploy       # 执行数据库迁移
pnpm dev                     # 启动前端 Vite 与后端 NestJS 开发服务
pnpm check:fast:prepared     # 架构检查（23模块）+ 前后端类型检查 + ESLint
pnpm build:prepared          # 后端编译 + 前端生产打包
```

## 三、服务器迁移到公司账号（两种方式）

### 方式 A：腾讯云自定义镜像共享迁移（推荐，配置最省心）

1. **制作镜像前清理个人敏感信息**：
   - 停止服务并导出兜底备份：`sudo systemctl stop ip-bp-uat`
   - 清理个人 SSH 公钥、shell 历史与临时目录，核查 `git`/`gh`/个人邮箱凭据未留在服务器上。
2. **创建并共享镜像**：在腾讯云控制台为当前实例创建「自定义镜像」，选择 **「共享镜像」** 至公司腾讯云账号（同地域：**上海**），由公司账号用该镜像新建实例。
3. **新实例启动后必做**：
   - **立刻更换全套密钥**（见 `03-accounts-env-dependencies.md`）：数据库密码、`AUTH_THROTTLE_SECRET`、管理员密码、阿里云百炼 API Key、域名解析与 SSL 证书；
   - **重要**：更换 `AUTH_THROTTLE_SECRET` 后，必须登录系统进入 **「设置 → 大模型配置」** 重新粘贴保存一次 API Key；
   - 新实例验收通过后，彻底销毁原个人服务器或重装系统盘。

### 方式 B：标准手工迁移（跨云/新装 Ubuntu 24.04）

迁移时**以下三项资产缺一不可**：

1. **PostgreSQL 全量库**：原服务器 `pg_dump "$DATABASE_URL" -Fc -f db.dump` → 新服务器 `pg_restore`。
2. **私有附件存储目录**（`PRIVATE_FILE_ROOT` 环境变量所指目录）：打包 `tar` 完整复制到新机相同路径并保持属主权限（漏迁会导致历史案件/公证/回款附件全部不可下载）。
3. **运行配置**：`/etc/ip-bp-uat/backend.env`、Nginx 站点配置及 SSL 证书、systemd 服务单元 `ip-bp-uat.service`。

## 四、日常发布、运维与回滚

```bash
# 1. 发布新版本（在本地仓库根目录执行）
git archive --format=tar --prefix=source/ -o src-<commit>.tar <commit>
scp src-<commit>.tar ubuntu@<host>:/home/ubuntu/src-<commit>.tar
ssh ubuntu@<host> 'bash -s -- <commit>' < scripts/deploy-uat.sh

# 2. 查看服务状态与实时日志
sudo systemctl status ip-bp-uat
sudo journalctl -u ip-bp-uat -n 100 -f
curl -sk https://127.0.0.1/api/v1/health

# 3. 紧急回滚到上一版本
sudo ln -sfn /srv/ip-bp-uat/releases/<旧commit> /srv/ip-bp-uat/current
sudo systemctl restart ip-bp-uat
```
