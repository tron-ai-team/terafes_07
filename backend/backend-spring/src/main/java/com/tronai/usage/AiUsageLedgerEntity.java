package com.tronai.usage;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(
        name = "ai_usage_ledger",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_usage_ledger",
                columnNames = {"principal_type", "principal_id", "feature", "usage_day"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AiUsageLedgerEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "principal_type", nullable = false, length = 16)
    private String principalType;

    @Column(name = "principal_id", nullable = false, length = 64)
    private String principalId;

    @Column(name = "feature", nullable = false, length = 32)
    private String feature;

    @Column(name = "usage_day", nullable = false)
    private LocalDate usageDay;

    @Column(name = "used", nullable = false)
    @Builder.Default
    private int used = 0;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }
}
