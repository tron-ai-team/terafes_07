package com.tronai.ai.pool;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "ai_pool_entries")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AiPoolEntryEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "pool", nullable = false, length = 16)
    private String pool;

    @Column(name = "position", nullable = false)
    private int position;

    @Column(name = "provider", nullable = false, length = 64)
    private String provider;

    @Column(name = "model_id", nullable = false, length = 128)
    private String modelId;

    @Column(name = "credential_alias", length = 64)
    private String credentialAlias;

    @Column(name = "enabled", nullable = false)
    @Builder.Default
    private boolean enabled = true;

    @Column(name = "timeout_seconds", nullable = false)
    @Builder.Default
    private int timeoutSeconds = 60;

    @Column(name = "max_retries", nullable = false)
    @Builder.Default
    private int maxRetries = 0;

    @Column(name = "cooldown_seconds", nullable = false)
    @Builder.Default
    private int cooldownSeconds = 60;

    @Column(name = "quota_group", length = 64)
    private String quotaGroup;

    @Column(name = "daily_budget_cents")
    private Long dailyBudgetCents;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(name = "version", nullable = false)
    private Long version;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) {
            createdAt = now;
        }
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    public AiPool poolEnum() {
        return AiPool.valueOf(pool);
    }
}
