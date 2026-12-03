BEGIN;

CREATE TABLE "ai_provider_configs" (
    "key" VARCHAR(32) NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "provider_preset" VARCHAR(40) NOT NULL DEFAULT 'dashscope',
    "base_url" VARCHAR(500) NOT NULL DEFAULT '',
    "model" VARCHAR(120) NOT NULL DEFAULT '',
    "api_key_encrypted" TEXT,
    "api_key_mask" VARCHAR(40),
    "enable_thinking" BOOLEAN NOT NULL DEFAULT false,
    "max_pages" INTEGER NOT NULL DEFAULT 8,
    "timeout_ms" INTEGER NOT NULL DEFAULT 45000,
    "updated_by_user_id" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_provider_configs_pkey" PRIMARY KEY ("key")
);

COMMIT;
