-- 新增「配置大模型」部门级权限动作。
-- 注意：PostgreSQL 不允许在同一事务里使用刚加入的枚举值，
-- 因此默认授权语句拆分到下一支迁移执行。

BEGIN;

ALTER TYPE "permission_action" ADD VALUE IF NOT EXISTS 'ai.settings.manage';

COMMIT;
