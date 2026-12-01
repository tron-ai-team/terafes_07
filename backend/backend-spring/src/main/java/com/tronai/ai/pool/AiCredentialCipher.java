package com.tronai.ai.pool;

import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * Authenticated encryption for owner-entered provider keys.
 *
 * <p>The master key is read only from the process environment
 * ({@code TRON_AI_SECRET_MASTER_KEY}, base64 of a 16/24/32-byte AES key). It is
 * never persisted in the database, a config file or Git. When the key is absent,
 * encrypted-secret writes are BLOCKED (the admin API returns 409) while
 * PROPERTY/ENV slots keep working.</p>
 */
@Component
public class AiCredentialCipher {

    public static final String MASTER_KEY_ENV = "TRON_AI_SECRET_MASTER_KEY";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final SecretKeySpec key;

    public AiCredentialCipher() {
        this.key = loadKey(System.getenv(MASTER_KEY_ENV));
    }

    AiCredentialCipher(String base64Key) {
        this.key = loadKey(base64Key);
    }

    private static SecretKeySpec loadKey(String base64Key) {
        if (base64Key == null || base64Key.isBlank()) {
            return null;
        }
        try {
            byte[] raw = Base64.getDecoder().decode(base64Key.trim());
            if (raw.length != 16 && raw.length != 24 && raw.length != 32) {
                return null;
            }
            return new SecretKeySpec(raw, "AES");
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    public boolean isAvailable() {
        return key != null;
    }

    /** @throws IllegalStateException when no master key is configured (callers must fail closed) */
    public String encrypt(String plaintext) {
        if (key == null) {
            throw new AiSecretStorageUnavailableException(
                    "Encrypted credential storage is not configured. Set "
                            + MASTER_KEY_ENV + " on the backend host, or use an ENV/PROPERTY slot.");
        }
        if (plaintext == null || plaintext.isBlank()) {
            throw new IllegalArgumentException("Secret value is required");
        }
        try {
            byte[] iv = new byte[IV_BYTES];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            byte[] ciphertext = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
            byte[] combined = new byte[iv.length + ciphertext.length];
            System.arraycopy(iv, 0, combined, 0, iv.length);
            System.arraycopy(ciphertext, 0, combined, iv.length, ciphertext.length);
            return Base64.getEncoder().encodeToString(combined);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to encrypt credential");
        }
    }

    /** Returns {@code null} when the payload cannot be decrypted (never throws secret material). */
    public String decrypt(String payload) {
        if (key == null || payload == null || payload.isBlank()) {
            return null;
        }
        try {
            byte[] combined = Base64.getDecoder().decode(payload);
            if (combined.length <= IV_BYTES) {
                return null;
            }
            byte[] iv = new byte[IV_BYTES];
            System.arraycopy(combined, 0, iv, 0, IV_BYTES);
            byte[] ciphertext = new byte[combined.length - IV_BYTES];
            System.arraycopy(combined, IV_BYTES, ciphertext, 0, ciphertext.length);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
        } catch (Exception ex) {
            return null;
        }
    }
}
