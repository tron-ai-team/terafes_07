-- TRON AI: Usage policy extensions, chat credit accounting, user overrides, and idempotency ledger.
-- Additive, forward-only migration preserving all existing policies and user data.

ALTER TABLE ai_usage_policies ADD COLUMN registered_chat_daily_credits INT NOT NULL DEFAULT 60;
ALTER TABLE ai_usage_policies ADD COLUMN deep_chat_daily_limit INT NOT NULL DEFAULT 5;
ALTER TABLE ai_usage_policies ADD COLUMN voice_daily_limit INT NOT NULL DEFAULT 15;
ALTER TABLE ai_usage_policies ADD COLUMN cv_ai_daily_limit INT NOT NULL DEFAULT 5;
ALTER TABLE ai_usage_policies ADD COLUMN pdf_export_daily_limit INT NOT NULL DEFAULT 10;
ALTER TABLE ai_usage_policies ADD COLUMN web_search_daily_limit INT NOT NULL DEFAULT 10;
ALTER TABLE ai_usage_policies ADD COLUMN interview_max_questions INT NOT NULL DEFAULT 10;
ALTER TABLE ai_usage_policies ADD COLUMN credit_cost_quick INT NOT NULL DEFAULT 1;
ALTER TABLE ai_usage_policies ADD COLUMN credit_cost_balanced INT NOT NULL DEFAULT 2;
ALTER TABLE ai_usage_policies ADD COLUMN credit_cost_deep INT NOT NULL DEFAULT 5;
ALTER TABLE ai_usage_policies ADD COLUMN credit_cost_web_search INT NOT NULL DEFAULT 2;
ALTER TABLE ai_usage_policies ADD COLUMN rate_limit_chat_per_minute INT NOT NULL DEFAULT 5;
ALTER TABLE ai_usage_policies ADD COLUMN rate_limit_api_per_minute INT NOT NULL DEFAULT 60;
ALTER TABLE ai_usage_policies ADD COLUMN max_concurrent_ai_per_user INT NOT NULL DEFAULT 1;
ALTER TABLE ai_usage_policies ADD COLUMN ai_emergency_shutdown BOOLEAN NOT NULL DEFAULT FALSE;

-- Initialize default registered chat limit from provisional 0 (unlimited) to 30/day
-- without overwriting any non-zero administrator-customized value.
UPDATE ai_usage_policies
SET registered_chat_daily_limit = 30
WHERE policy_key = 'default' AND registered_chat_daily_limit = 0;

CREATE TABLE ai_user_usage_overrides (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    restricted BOOLEAN NOT NULL DEFAULT FALSE,
    restriction_reason VARCHAR(255) NULL,
    unlimited_quota BOOLEAN NOT NULL DEFAULT FALSE,
    chat_daily_limit INT NULL,
    chat_daily_credits INT NULL,
    deep_chat_daily_limit INT NULL,
    voice_daily_limit INT NULL,
    interview_daily_limit INT NULL,
    cv_ai_daily_limit INT NULL,
    pdf_export_daily_limit INT NULL,
    web_search_daily_limit INT NULL,
    updated_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_user_usage_override_user_id (user_id)
);

CREATE TABLE ai_usage_idempotency (
    id BIGINT NOT NULL AUTO_INCREMENT,
    principal_type VARCHAR(16) NOT NULL,
    principal_id VARCHAR(64) NOT NULL,
    feature VARCHAR(32) NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    usage_day DATE NOT NULL,
    amount INT NOT NULL DEFAULT 1,
    credits_amount INT NOT NULL DEFAULT 0,
    status VARCHAR(16) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_usage_idem (principal_type, principal_id, feature, idempotency_key)
);

CREATE INDEX idx_usage_idem_status_created ON ai_usage_idempotency (status, created_at);
