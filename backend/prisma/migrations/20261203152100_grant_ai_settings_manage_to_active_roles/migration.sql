-- 授权所有启用中的内部角色模板「配置大模型」（ai.settings.manage，部门级），
-- 使运营及管理员账号均可无代码进入「设置 -> 大模型配置」，并支持在人员与权限页继续按角色微调。

BEGIN;

WITH "targets" AS (
  SELECT t."id" AS "role_template_id"
  FROM "role_templates" t
  WHERE t."active"
), "inserted" AS (
  INSERT INTO "role_grants" ("id", "role_template_id", "action", "scope")
  SELECT (
    SUBSTR(MD5(tg."role_template_id"::text || ':ai.settings.manage:all-roles'), 1, 8) || '-' ||
    SUBSTR(MD5(tg."role_template_id"::text || ':ai.settings.manage:all-roles'), 9, 4) || '-4' ||
    SUBSTR(MD5(tg."role_template_id"::text || ':ai.settings.manage:all-roles'), 14, 3) || '-8' ||
    SUBSTR(MD5(tg."role_template_id"::text || ':ai.settings.manage:all-roles'), 18, 3) || '-' ||
    SUBSTR(MD5(tg."role_template_id"::text || ':ai.settings.manage:all-roles'), 21, 12)
  )::UUID,
  tg."role_template_id",
  'ai.settings.manage'::"permission_action",
  'DEPARTMENT'::"permission_scope"
  FROM "targets" tg
  ON CONFLICT ("role_template_id", "action", "scope") DO NOTHING
  RETURNING "role_template_id"
), "affected_templates" AS (
  UPDATE "role_templates"
  SET "version" = "version" + 1, "updated_at" = CURRENT_TIMESTAMP
  WHERE "id" IN (SELECT DISTINCT "role_template_id" FROM "inserted")
  RETURNING "id"
)
UPDATE "user_accounts"
SET "authorization_revision" = "authorization_revision" + 1, "updated_at" = CURRENT_TIMESTAMP
WHERE "id" IN (
  SELECT ra."user_id"
  FROM "role_assignments" ra
  JOIN "affected_templates" t ON t."id" = ra."role_template_id"
  WHERE ra."active"
);

COMMIT;
