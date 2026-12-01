BEGIN;

-- 结算发起撤回：新增审计事实表，原发起行保留不改。
CREATE TABLE "settlement_launch_withdrawals" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "side" "SettlementSide" NOT NULL,
    "launch_id" UUID NOT NULL,
    "amount" DECIMAL(30, 2) NOT NULL,
    "nth" INTEGER NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(128) NOT NULL,
    "request_fingerprint" CHAR(64) NOT NULL,
    "audit_event_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlement_launch_withdrawals_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "settlement_launch_withdrawals_launch_id_key"
    ON "settlement_launch_withdrawals" ("launch_id");

CREATE UNIQUE INDEX "settlement_launch_withdrawals_department_id_actor_user_id_idempotency_key_key"
    ON "settlement_launch_withdrawals" ("department_id", "actor_user_id", "idempotency_key");

CREATE INDEX "settlement_launch_withdrawals_case_id_side_created_at_idx"
    ON "settlement_launch_withdrawals" ("case_id", "side", "created_at");

ALTER TABLE "settlement_launch_withdrawals"
    ADD CONSTRAINT "settlement_launch_withdrawals_case_id_department_id_fkey"
    FOREIGN KEY ("case_id", "department_id")
    REFERENCES "cases" ("id", "department_id")
    ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "settlement_launch_withdrawals"
    ADD CONSTRAINT "settlement_launch_withdrawals_launch_id_department_id_side_fkey"
    FOREIGN KEY ("launch_id", "department_id", "side")
    REFERENCES "case_settlement_launches" ("id", "department_id", "side")
    ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "settlement_launch_withdrawals"
    ADD CONSTRAINT "settlement_launch_withdrawals_actor_user_id_fkey"
    FOREIGN KEY ("actor_user_id")
    REFERENCES "user_accounts" ("id")
    ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "settlement_launch_withdrawals"
    ADD CONSTRAINT "settlement_launch_withdrawals_actor_user_id_department_id_fkey"
    FOREIGN KEY ("actor_user_id", "department_id")
    REFERENCES "department_memberships" ("user_id", "department_id")
    ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TYPE "permission_action" ADD VALUE 'settlement.launch.withdraw';

COMMIT;
