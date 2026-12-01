-- TRON NEXT mission 02/03/04: independent Quick / Balanced / Deep pools and
-- owner-managed credential slots. Additive only; no historical migration is modified.

CREATE TABLE ai_credential_slots (
    id BIGINT NOT NULL AUTO_INCREMENT,
    alias VARCHAR(64) NOT NULL,
    provider VARCHAR(64) NOT NULL,
    source VARCHAR(16) NOT NULL,
    secret_ref VARCHAR(255) NULL,
    encrypted_secret LONGTEXT NULL,
    masked_hint VARCHAR(32) NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(32) NOT NULL DEFAULT 'UNVERIFIED',
    position INT NOT NULL DEFAULT 0,
    last_checked_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uk_ai_credential_alias (alias)
);

CREATE TABLE ai_pool_entries (
    id BIGINT NOT NULL AUTO_INCREMENT,
    pool VARCHAR(16) NOT NULL,
    position INT NOT NULL,
    provider VARCHAR(64) NOT NULL,
    model_id VARCHAR(128) NOT NULL,
    credential_alias VARCHAR(64) NULL,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    timeout_seconds INT NOT NULL DEFAULT 60,
    max_retries INT NOT NULL DEFAULT 0,
    cooldown_seconds INT NOT NULL DEFAULT 60,
    quota_group VARCHAR(64) NULL,
    daily_budget_cents BIGINT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uk_ai_pool_position (pool, position)
);

CREATE INDEX idx_ai_pool_entries_pool ON ai_pool_entries (pool, position);
CREATE INDEX idx_ai_credential_provider ON ai_credential_slots (provider, position);
