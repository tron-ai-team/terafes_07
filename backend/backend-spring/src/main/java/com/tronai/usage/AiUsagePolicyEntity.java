package com.tronai.usage;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/**
 * Provisional local policy fixture. Values are configurable and require owner
 * approval before any public production activation.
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
    private int registeredChatDailyLimit = 0;

    @Column(name = "interview_daily_limit", nullable = false)
    @Builder.Default
    private int interviewDailyLimit = 3;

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
