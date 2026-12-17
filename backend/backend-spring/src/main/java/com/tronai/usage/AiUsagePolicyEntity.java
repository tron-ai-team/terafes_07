package com.tronai.usage;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/**
 * Server-authoritative usage policy configuration. Editable at runtime by ADMIN/OWNER.
 */
@Entity
@Table(name = "ai_usage_policies")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AiUsagePolicyEntity {

    public static final String DEFAULT_KEY = "default";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "policy_key", nullable = false, length = 32, unique = true)
    private String policyKey;

    @Column(name = "guest_chat_limit", nullable = false)
    @Builder.Default
    private int guestChatLimit = 5;

    @Column(name = "guest_reset_scope", nullable = false, length = 24)
    @Builder.Default
    private String guestResetScope = "TRIAL_ONCE";

    @Column(name = "registered_chat_daily_limit", nullable = false)
    @Builder.Default
    private int registeredChatDailyLimit = 30;

    @Column(name = "registered_chat_daily_credits", nullable = false)
    @Builder.Default
    private int registeredChatDailyCredits = 60;

    @Column(name = "deep_chat_daily_limit", nullable = false)
    @Builder.Default
    private int deepChatDailyLimit = 5;

    @Column(name = "voice_daily_limit", nullable = false)
    @Builder.Default
    private int voiceDailyLimit = 15;

    @Column(name = "interview_daily_limit", nullable = false)
    @Builder.Default
    private int interviewDailyLimit = 3;

    @Column(name = "interview_max_questions", nullable = false)
    @Builder.Default
    private int interviewMaxQuestions = 10;

    @Column(name = "cv_ai_daily_limit", nullable = false)
    @Builder.Default
    private int cvAiDailyLimit = 5;

    @Column(name = "pdf_export_daily_limit", nullable = false)
    @Builder.Default
    private int pdfExportDailyLimit = 10;

    @Column(name = "web_search_daily_limit", nullable = false)
    @Builder.Default
    private int webSearchDailyLimit = 10;

    @Column(name = "credit_cost_quick", nullable = false)
    @Builder.Default
    private int creditCostQuick = 1;

    @Column(name = "credit_cost_balanced", nullable = false)
    @Builder.Default
    private int creditCostBalanced = 2;

    @Column(name = "credit_cost_deep", nullable = false)
    @Builder.Default
    private int creditCostDeep = 5;

    @Column(name = "credit_cost_web_search", nullable = false)
    @Builder.Default
    private int creditCostWebSearch = 2;

    @Column(name = "rate_limit_chat_per_minute", nullable = false)
    @Builder.Default
    private int rateLimitChatPerMinute = 5;

    @Column(name = "rate_limit_api_per_minute", nullable = false)
    @Builder.Default
    private int rateLimitApiPerMinute = 60;

    @Column(name = "max_concurrent_ai_per_user", nullable = false)
    @Builder.Default
    private int maxConcurrentAiPerUser = 1;

    @Column(name = "ai_emergency_shutdown", nullable = false)
    @Builder.Default
    private boolean aiEmergencyShutdown = false;

    @Column(name = "quota_timezone", nullable = false, length = 64)
    @Builder.Default
    private String quotaTimezone = "Asia/Tokyo";

    @Column(name = "guest_chat_enabled", nullable = false)
    @Builder.Default
    private boolean guestChatEnabled = true;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(name = "version", nullable = false)
    private Long version;

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }
}
