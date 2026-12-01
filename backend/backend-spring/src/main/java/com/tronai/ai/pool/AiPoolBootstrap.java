package com.tronai.ai.pool;

import com.tronai.ai.gateway.GatewayProviderId;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;

/**
 * Provisions empty/placeholder credential slots (never fake keys) and the initial
 * pool ordering once. Existing owner edits are preserved.
 */
@Component
public class AiPoolBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AiPoolBootstrap.class);

    private final AiCredentialSlotRepository credentials;
    private final AiPoolService pools;
    private final Environment environment;

    public AiPoolBootstrap(
            AiCredentialSlotRepository credentials,
            AiPoolService pools,
            Environment environment) {
        this.credentials = credentials;
        this.pools = pools;
        this.environment = environment;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            seedCredentialSlots();
            pools.seedDefaultsIfEmpty();
        } catch (RuntimeException ex) {
            // Booting must not fail because the pool tables are unavailable; the legacy
            // gateway keeps working and the blocker is logged without secret material.
            log.warn("AI pool bootstrap skipped: {}", ex.getClass().getSimpleName());
        }
    }

    private void seedCredentialSlots() {
        seed(GatewayProviderId.GROQ, "GROQ_PRIMARY", "tron.ai.groq-api-key");
        seed(GatewayProviderId.OPENROUTER, "OPENROUTER_1", "tron.ai.openrouter-api-key1");
        seed(GatewayProviderId.OPENROUTER, "OPENROUTER_2", "tron.ai.openrouter-api-key2");
        seed(GatewayProviderId.MISTRAL, "MISTRAL_PRIMARY", "tron.ai.mistral-api-key");
        seed(GatewayProviderId.CLOUDFLARE_WORKERS_AI, "CLOUDFLARE_PRIMARY", "tron.ai.cloudflare-api-token");
        seed(GatewayProviderId.GEMINI, "GEMINI_1", "tron.ai.gemini-api-key1");
        seed(GatewayProviderId.GEMINI, "GEMINI_2", "tron.ai.gemini-api-key2");
        seed(GatewayProviderId.GEMINI, "GEMINI_3", "tron.ai.gemini-api-key3");
        seed(GatewayProviderId.GEMINI, "GEMINI_4", "tron.ai.gemini-api-key4");
        seed(GatewayProviderId.CEREBRAS, "CEREBRAS_PRIMARY", "tron.ai.cerebras-api-key");
        seed(GatewayProviderId.COHERE, "COHERE_PRIMARY", "tron.ai.cohere-api-key");
    }

    private void seed(GatewayProviderId provider, String alias, String propertyName) {
        if (credentials.countByProvider(provider.name()) > 0) {
            return;
        }
        if (credentials.existsByAlias(alias)) {
            return;
        }
        String value = environment.getProperty(propertyName);
        credentials.save(AiCredentialSlotEntity.builder()
                .alias(alias)
                .provider(provider.name())
                .source(AiCredentialService.Source.PROPERTY.name())
                .secretRef(propertyName)
                .maskedHint(mask(value))
                .enabled(true)
                .status(value == null || value.isBlank() ? "MISSING" : "VALID")
                .position(0)
                .lastCheckedAt(Instant.now())
                .build());
        log.info("Seeded AI credential slot {} for {} (source=PROPERTY, present={})",
                alias, provider, value != null && !value.isBlank());
    }

    private static String mask(String secret) {
        if (secret == null || secret.isBlank()) {
            return "";
        }
        String trimmed = secret.trim();
        return trimmed.length() <= 4 ? "****" : "****" + trimmed.substring(trimmed.length() - 4);
    }
}
