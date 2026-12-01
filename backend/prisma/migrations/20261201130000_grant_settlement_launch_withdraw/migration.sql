-- 授权新增的撤回结算发起权限。
-- 授权对象继承「发起案件结算」权限：已获准部门级发起结算的角色模板，
-- 同时获得部门级的撤回结算发起权限，不新增额外角色。
-- 只复制部门级范围：撤回与发起同样是部门级动作，
-- 复制 SELF/TEAM 会产生界面可见但服务端永远拒绝的授权。

BEGIN;

INSERT INTO "role_grants" ("id", "role_template_id", "action", "scope")
SELECT gen_random_uuid(), g."role_template_id", 'settlement.launch.withdraw'::permission_action, g.scope
FROM "role_grants" g
WHERE g.action = 'settlement.launch'
  AND g.scope = 'DEPARTMENT'
ON CONFLICT ("role_template_id", "action", "scope") DO NOTHING;

COMMIT;
