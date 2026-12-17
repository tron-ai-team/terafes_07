package com.tronai.usage;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "ai_user_usage_overrides")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AiUserUsageOverrideEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false, unique = true)
    private Long userId;

    @Column(name = "restricted", nullable = false)
    @Builder.Default
    private boolean restricted = false;

    @Column(name = "restriction_reason", length = 255)
    private String restrictionReason;

    @Column(name = "unlimited_quota", nullable = false)
    @Builder.Default
    private boolean unlimitedQuota = false;

    @Column(name = "chat_daily_limit")
    private Integer chatDailyLimit;

    @Column(name = "chat_daily_credits")
    private Integer chatDailyCredits;

    @Column(name = "deep_chat_daily_limit")
    private Integer deepChatDailyLimit;

    @Column(name = "voice_daily_limit")
    private Integer voiceDailyLimit;

    @Column(name = "interview_daily_limit")
    private Integer interviewDailyLimit;

    @Column(name = "cv_ai_daily_limit")
    private Integer cvAiDailyLimit;

    @Column(name = "pdf_export_daily_limit")
    private Integer pdfExportDailyLimit;

    @Column(name = "web_search_daily_limit")
    private Integer webSearchDailyLimit;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }
}
