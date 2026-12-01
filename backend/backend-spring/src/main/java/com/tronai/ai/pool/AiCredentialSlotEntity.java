package com.tronai.ai.pool;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/**
 * A credential slot never stores a plaintext secret. {@code source} decides how the
 * secret is resolved:
 * PROPERTY -> existing Spring property/env binding name in {@code secretRef}
 * ENV      -> process environment variable name in {@code secretRef}
 * ENCRYPTED-> AES-GCM ciphertext in {@code encryptedSecret}, master key outside DB/Git.
 */
@Entity
@Table(name = "ai_credential_slots")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AiCredentialSlotEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "alias", nullable = false, length = 64, unique = true)
    private String alias;

    @Column(name = "provider", nullable = false, length = 64)
    private String provider;

    @Column(name = "source", nullable = false, length = 16)
    private String source;

    @Column(name = "secret_ref", length = 255)
    private String secretRef;

    @Column(name = "encrypted_secret", columnDefinition = "LONGTEXT")
    private String encryptedSecret;

    @Column(name = "masked_hint", length = 32)
    private String maskedHint;

    @Column(name = "enabled", nullable = false)
    @Builder.Default
    private boolean enabled = true;

    @Column(name = "status", nullable = false, length = 32)
    @Builder.Default
    private String status = "UNVERIFIED";

    @Column(name = "position", nullable = false)
    @Builder.Default
    private int position = 0;

    @Column(name = "last_checked_at")
    private Instant lastCheckedAt;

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
}
