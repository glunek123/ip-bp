BEGIN;

CREATE TABLE "ai_extraction_logs" (
    "id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "target_type" VARCHAR(32) NOT NULL,
    "target_id" UUID NOT NULL,
    "scene_key" VARCHAR(64) NOT NULL,
    "provider_model" VARCHAR(128) NOT NULL,
    "page_count" INTEGER NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "error_code" VARCHAR(64),
    "duration_ms" INTEGER NOT NULL,
    "prompt_tokens" INTEGER,
    "completion_tokens" INTEGER,
    "extracted_keys" JSONB,
    "has_case_mismatch" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_extraction_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ai_extraction_logs_department_id_created_at_idx"
    ON "ai_extraction_logs" ("department_id", "created_at");

CREATE INDEX "ai_extraction_logs_department_id_target_type_target_id_cre_idx"
    ON "ai_extraction_logs" ("department_id", "target_type", "target_id", "created_at");

COMMIT;
