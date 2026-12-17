package com.tronai.usage;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(
        name = "ai_usage_idempotency",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_usage_idem",
                columnNames = {"principal_type", "principal_id", "feature", "idempotency_key"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AiUsageIdempotencyEntity {

    public static final String STATUS_RESERVED = "RESERVED";
    public static final String STATUS_SETTLED = "SETTLED";
    public static final String STATUS_RELEASED = "RELEASED";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "principal_type", nullable = false, length = 16)
    private String principalType;

    @Column(name = "principal_id", nullable = false, length = 64)
    private String principalId;

    @Column(name = "feature", nullable = false, length = 32)
    private String feature;

    @Column(name = "idempotency_key", nullable = false, length = 128)
    private String idempotencyKey;

    @Column(name = "usage_day", nullable = false)
    private LocalDate usageDay;

    @Column(name = "amount", nullable = false)
    @Builder.Default
    private int amount = 1;

    @Column(name = "credits_amount", nullable = false)
    @Builder.Default
    private int creditsAmount = 0;

    @Column(name = "status", nullable = false, length = 16)
    private String status;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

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
}
