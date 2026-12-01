-- TRON NEXT mission 06: server-side usage policy + atomic daily ledger.
-- Provisional local fixture values only (guest 5 chat requests, 3 interview
-- sessions/day). They are configurable and are NOT approved production policy.

CREATE TABLE ai_usage_policies (
    id BIGINT NOT NULL AUTO_INCREMENT,
    policy_key VARCHAR(32) NOT NULL,
    guest_chat_limit INT NOT NULL DEFAULT 5,
    guest_reset_scope VARCHAR(24) NOT NULL DEFAULT 'TRIAL_ONCE',
    registered_chat_daily_limit INT NOT NULL DEFAULT 0,
    interview_daily_limit INT NOT NULL DEFAULT 3,
    quota_timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Tokyo',
    guest_chat_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at DATETIME(6) NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uk_usage_policy_key (policy_key)
);

CREATE TABLE guest_sessions (
    id BIGINT NOT NULL AUTO_INCREMENT,
    guest_id VARCHAR(64) NOT NULL,
    requests_used INT NOT NULL DEFAULT 0,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    linked_user_id BIGINT NULL,
    created_at DATETIME(6) NOT NULL,
    last_seen_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_guest_sessions_guest_id (guest_id)
);

CREATE TABLE ai_usage_ledger (
    id BIGINT NOT NULL AUTO_INCREMENT,
    principal_type VARCHAR(16) NOT NULL,
    principal_id VARCHAR(64) NOT NULL,
    feature VARCHAR(32) NOT NULL,
    usage_day DATE NOT NULL,
    used INT NOT NULL DEFAULT 0,
    updated_at DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_usage_ledger (principal_type, principal_id, feature, usage_day)
);
