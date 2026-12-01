package com.tronai.ai.pool;

import org.junit.jupiter.api.Test;

import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AiCredentialCipherTest {

    private static final String KEY = Base64.getEncoder()
            .encodeToString("0123456789abcdef0123456789abcdef".getBytes());

    @Test
    void encryptsAndDecryptsWithoutEchoingPlaintext() {
        AiCredentialCipher cipher = new AiCredentialCipher(KEY);
        String payload = cipher.encrypt("gsk_test_key_123456");

        assertThat(payload).doesNotContain("gsk_test_key_123456");
        assertThat(cipher.decrypt(payload)).isEqualTo("gsk_test_key_123456");
    }

    @Test
    void failsClosedWithoutMasterKey() {
        AiCredentialCipher cipher = new AiCredentialCipher(null);

        assertThat(cipher.isAvailable()).isFalse();
        assertThatThrownBy(() -> cipher.encrypt("secret"))
                .isInstanceOf(AiSecretStorageUnavailableException.class);
        assertThat(cipher.decrypt("anything")).isNull();
    }

    @Test
    void rejectsTamperedCiphertext() {
        AiCredentialCipher cipher = new AiCredentialCipher(KEY);
        String payload = cipher.encrypt("secret-value");
        String tampered = payload.substring(0, payload.length() - 4) + "AAAA";

        assertThat(cipher.decrypt(tampered)).isNull();
    }
}
