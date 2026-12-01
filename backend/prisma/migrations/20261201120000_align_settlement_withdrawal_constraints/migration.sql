-- 对齐结算撤回表的约束名与唯一索引，并补上金额/次数的数据库兜底。
--
-- 20261201090000 建立的约束名与 schema.prisma 的 map: 声明不一致，
-- 且漏建 audit_event_id 的唯一索引，这里一次性对齐。

BEGIN;

ALTER TABLE "settlement_launch_withdrawals"
  RENAME CONSTRAINT "settlement_launch_withdrawals_actor_user_id_fkey"
  TO "settlement_launch_withdrawal_actor_user_fk";

ALTER TABLE "settlement_launch_withdrawals"
  RENAME CONSTRAINT "settlement_launch_withdrawals_actor_user_id_department_id_fkey"
  TO "settlement_launch_withdrawal_actor_membership_fk";

CREATE UNIQUE INDEX IF NOT EXISTS "settlement_launch_withdrawals_audit_event_id_key"
  ON "settlement_launch_withdrawals" ("audit_event_id");

DO $$
BEGIN
  ALTER TABLE "settlement_launch_withdrawals"
    ADD CONSTRAINT "settlement_launch_withdrawals_values_check"
    CHECK (
      "amount" > 0
      AND "nth" > 0
      AND LENGTH(BTRIM("idempotency_key")) > 0
      AND LENGTH(BTRIM("reason")) > 0
    );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

COMMIT;
