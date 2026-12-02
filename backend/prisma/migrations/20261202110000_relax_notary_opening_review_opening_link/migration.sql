-- 放宽开立复核决定到开立记录的外键。
--
-- 复核决定原先用 (matter_id, department_id) 复合外键指向开立记录，
-- 于是「历史回填、没有开立记录」的事项在补建前置出证决定锚点时必然违反外键，
-- 出证接口报 500。既有规则要求这类事项同样可以出证，因此把关联改为可选：
-- 新增可空的 opening_id 列，能对应上的存量行回填，对应不上的保持为空。

BEGIN;

ALTER TABLE "notary_opening_review_decisions"
  ADD COLUMN IF NOT EXISTS "opening_id" uuid;

UPDATE "notary_opening_review_decisions" r
SET "opening_id" = o."matter_id"
FROM "notary_matter_opening" o
WHERE o."matter_id" = r."matter_id"
  AND o."department_id" = r."department_id"
  AND r."opening_id" IS NULL;

ALTER TABLE "notary_opening_review_decisions"
  DROP CONSTRAINT IF EXISTS "notary_opening_review_decisions_opening_fkey";

ALTER TABLE "notary_opening_review_decisions"
  ADD CONSTRAINT "notary_opening_review_decisions_opening_fkey"
  FOREIGN KEY ("opening_id") REFERENCES "notary_matter_opening"("matter_id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

COMMIT;
