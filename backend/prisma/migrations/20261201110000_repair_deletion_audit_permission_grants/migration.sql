-- 补做删除留痕相关的角色授权。
--
-- 既有迁移 20261127211000_grant_deletion_audit_permissions 在空环境执行会失败：
-- 它按小写 'department' 比较 permission_scope，而该枚举的实际取值是大写
-- 'DEPARTMENT'，导致 invalid input value for enum permission_scope。
-- 该迁移在已有环境早已执行成功，这里以等价且幂等的方式补做，
-- 让空环境跳过旧迁移后仍能获得同样的授权结果。

BEGIN;

INSERT INTO "role_grants" ("id", "role_template_id", "action", "scope")
SELECT gen_random_uuid(), g."role_template_id", v.action::permission_action, g.scope
FROM "role_grants" g
CROSS JOIN (VALUES ('case.delete'::permission_action), ('deletion.audit.read'::permission_action))
  AS v(action)
WHERE g.action = 'customer.delete'
  AND g.scope = 'DEPARTMENT'
ON CONFLICT ("role_template_id", "action", "scope") DO NOTHING;

COMMIT;
