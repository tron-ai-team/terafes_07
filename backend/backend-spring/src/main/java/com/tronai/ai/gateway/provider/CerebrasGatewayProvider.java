package com.tronai.ai.gateway.provider;

import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.AiGenerationResult;
import com.tronai.ai.gateway.AiRequestContext;
import com.tronai.ai.gateway.GatewayProviderId;
import com.tronai.ai.gateway.ProviderHealthStatus;
import com.tronai.ai.pool.AiCredentialService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * Cerebras Cloud (OpenAI-compatible). Verified live 2026-11-30 with gpt-oss-120b.
 * Fastest verified provider, used first in the QUICK pool.
 */
@Component
public class CerebrasGatewayProvider implements GatewayProvider {

    private static final String BASE_URL = "https://api.cerebras.ai/v1";

    private final AiGatewayProperties properties;
    private final OpenAiCompatibleClient client;
    private final AiCredentialService credentials;

    public CerebrasGatewayProvider(AiGatewayProperties properties, OpenAiCompatibleClient client) {
        this(properties, client, null);
    }

    @Autowired
    public CerebrasGatewayProvider(
            AiGatewayProperties properties, OpenAiCompatibleClient client, AiCredentialService credentials) {
        this.properties = properties;
        this.client = client;
        this.credentials = credentials;
    }

    private String apiKey() {
        if (credentials != null) {
            var managed = credentials.primaryKey(GatewayProviderId.CEREBRAS);
            if (managed.isPresent()) {
                return managed.get();
            }
        }
        String legacy = properties.getCerebrasApiKey();
        return hasText(legacy) ? legacy.trim() : null;
    }

    @Override
    public GatewayProviderId id() {
        return GatewayProviderId.CEREBRAS;
    }

    @Override
    public boolean isConfigured() {
        return apiKey() != null;
    }

    @Override
    public ProviderHealthStatus health() {
        return isConfigured() ? ProviderHealthStatus.CONFIGURED : ProviderHealthStatus.DISABLED;
    }

    @Override
    public List<String> knownModels() {
        return Stream.of(properties.getCerebrasModelFast(), properties.getCerebrasModelSmart())
                .filter(CerebrasGatewayProvider::hasText)
                .distinct()
                .toList();
    }

    @Override
    public AiGenerationResult generate(AiRequestContext context, String modelId) {
        if (!isConfigured()) {
            throw new GatewayProviderException(
                    GatewayProviderException.UNAVAILABLE, 503, "Cerebras is not configured");
        }
        String model = hasText(modelId) ? modelId : properties.getCerebrasModelSmart();
        AiGenerationResult result = client.generate(
                BASE_URL,
                apiKey(),
                model,
                context.getMessages(),
                context.getTemperature(),
                context.getMaxTokens(),
                context.isJsonMode(),
                Map.of(),
                properties.getRequestTimeoutSeconds());
        result.setProvider(GatewayProviderId.CEREBRAS);
        result.setModelId(model);
        result.setMode(context.getMode());
        result.setFeature(context.getFeature());
        result.setRequestId(context.getRequestId());
        return result;
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
