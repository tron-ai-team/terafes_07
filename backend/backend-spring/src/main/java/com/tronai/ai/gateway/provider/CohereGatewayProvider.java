package com.tronai.ai.gateway.provider;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tronai.ai.ChatMessage;
import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.AiGenerationResult;
import com.tronai.ai.gateway.AiRequestContext;
import com.tronai.ai.gateway.GatewayProviderId;
import com.tronai.ai.gateway.ProviderHealthStatus;
import com.tronai.ai.pool.AiCredentialService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.net.SocketTimeoutException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

/**
 * Cohere Chat v2 API. Verified live 2026-11-30 with command-a-03-2025.
 *
 * Cohere's v2 endpoint is not OpenAI-compatible, so it has its own small adapter.
 * Structured responses rely on the prompt contract rather than a response_format
 * switch (Cohere only accepts json_object when the prompt itself mentions JSON).
 */
@Component
public class CohereGatewayProvider implements GatewayProvider {

    private static final Logger log = LoggerFactory.getLogger(CohereGatewayProvider.class);
    private static final String BASE = "https://api.cohere.com";

    private final AiGatewayProperties properties;
    private final ObjectMapper objectMapper;
    private final AiCredentialService credentials;

    public CohereGatewayProvider(AiGatewayProperties properties, ObjectMapper objectMapper) {
        this(properties, objectMapper, null);
    }

    @Autowired
    public CohereGatewayProvider(
            AiGatewayProperties properties, ObjectMapper objectMapper, AiCredentialService credentials) {
        this.properties = properties;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.credentials = credentials;
    }

    @Override
    public GatewayProviderId id() {
        return GatewayProviderId.COHERE;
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
        return Stream.of(
                        properties.getCohereModelFast(),
                        properties.getCohereModelSmart(),
                        properties.getCohereModelUltra())
                .filter(CohereGatewayProvider::hasText)
                .distinct()
                .toList();
    }

    @Override
    public AiGenerationResult generate(AiRequestContext context, String modelId) {
        String key = apiKey();
        if (key == null) {
            throw new GatewayProviderException(
                    GatewayProviderException.UNAVAILABLE, 503, "Cohere is not configured");
        }
        String model = hasText(modelId) ? modelId : properties.getCohereModelSmart();
        return callCohere(context, model, key);
    }

    @SuppressWarnings("unchecked")
    private AiGenerationResult callCohere(AiRequestContext context, String model, String apiKey) {
        long started = System.currentTimeMillis();
        int timeout = properties.getRequestTimeoutSeconds();
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(Math.min(10, timeout)));
        factory.setReadTimeout(Duration.ofSeconds(timeout));

        RestClient client = RestClient.builder().baseUrl(BASE).requestFactory(factory).build();

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("messages", toCohereMessages(context.getMessages()));
        if (context.getTemperature() != null) {
            body.put("temperature", context.getTemperature());
        }
        if (context.getMaxTokens() != null && context.getMaxTokens() > 0) {
            body.put("max_tokens", context.getMaxTokens());
        }

        try {
            String raw = client.post()
                    .uri("/v2/chat")
                    .contentType(MediaType.APPLICATION_JSON)
                    .headers(h -> h.setBearerAuth(apiKey))
                    .body(body)
                    .retrieve()
                    .body(String.class);

            long latency = System.currentTimeMillis() - started;
            Map<String, Object> root = objectMapper.readValue(raw, Map.class);
            String text = extractText(root);
            String finishReason = root.get("finish_reason") == null
                    ? "COMPLETE" : root.get("finish_reason").toString();
            int promptTokens = extractBilledUsage(root, "input_tokens");
            int completionTokens = extractBilledUsage(root, "output_tokens");

            return AiGenerationResult.builder()
                    .text(text)
                    .finishReason(finishReason)
                    .truncated("MAX_TOKENS".equalsIgnoreCase(finishReason))
                    .promptTokens(promptTokens)
                    .completionTokens(completionTokens)
                    .latencyMs(latency)
                    .provider(GatewayProviderId.COHERE)
                    .modelId(model)
                    .mode(context.getMode())
                    .feature(context.getFeature())
                    .requestId(context.getRequestId())
                    .build();
        } catch (RestClientResponseException e) {
            throw mapHttpError(e);
        } catch (ResourceAccessException e) {
            if (e.getCause() instanceof SocketTimeoutException) {
                throw new GatewayProviderException(
                        GatewayProviderException.TIMEOUT, 408, "Cohere timed out", e);
            }
            throw new GatewayProviderException(
                    GatewayProviderException.UNAVAILABLE, 503, "Cohere unreachable", e);
        } catch (GatewayProviderException e) {
            throw e;
        } catch (Exception e) {
            log.warn("Cohere request failed: {}", e.getMessage());
            throw new GatewayProviderException(
                    GatewayProviderException.UPSTREAM_ERROR, 502, "Cohere request failed", e);
        }
    }

    @SuppressWarnings("unchecked")
    private static String extractText(Map<String, Object> root) {
        Map<String, Object> message = (Map<String, Object>) root.get("message");
        if (message == null) {
            return "";
        }
        List<Map<String, Object>> content = (List<Map<String, Object>>) message.get("content");
        if (content == null) {
            return "";
        }
        StringBuilder text = new StringBuilder();
        for (Map<String, Object> block : content) {
            if (block != null && block.get("text") != null) {
                text.append(block.get("text"));
            }
        }
        return text.toString();
    }

    @SuppressWarnings("unchecked")
    private static int extractBilledUsage(Map<String, Object> root, String field) {
        Map<String, Object> usage = (Map<String, Object>) root.get("usage");
        if (usage == null) {
            return 0;
        }
        Map<String, Object> billed = (Map<String, Object>) usage.get("billed_units");
        if (billed != null && billed.get(field) instanceof Number n) {
            return n.intValue();
        }
        Map<String, Object> tokens = (Map<String, Object>) usage.get("tokens");
        if (tokens != null && tokens.get(field) instanceof Number n) {
            return n.intValue();
        }
        return 0;
    }

    private static List<Map<String, String>> toCohereMessages(List<ChatMessage> messages) {
        List<Map<String, String>> out = new ArrayList<>();
        if (messages == null) {
            return out;
        }
        for (ChatMessage message : messages) {
            if (message == null) {
                continue;
            }
            String role = message.getRole() != null ? message.getRole().trim().toLowerCase() : "user";
            String cohereRole = switch (role) {
                case "assistant", "model" -> "assistant";
                case "system" -> "system";
                default -> "user";
            };
            out.add(Map.of("role", cohereRole,
                    "content", message.getContent() != null ? message.getContent() : ""));
        }
        return out;
    }

    private String apiKey() {
        if (credentials != null) {
            var managed = credentials.primaryKey(GatewayProviderId.COHERE);
            if (managed.isPresent()) {
                return managed.get();
            }
        }
        String legacy = properties.getCohereApiKey();
        return hasText(legacy) ? legacy.trim() : null;
    }

    private GatewayProviderException mapHttpError(RestClientResponseException e) {
        int status = e.getStatusCode().value();
        if (status == 401 || status == 403) {
            return new GatewayProviderException(
                    GatewayProviderException.INVALID_CREDENTIAL, status, "Invalid Cohere credentials");
        }
        if (status == 429) {
            return new GatewayProviderException(
                    GatewayProviderException.RATE_LIMITED, status, "Cohere rate limited");
        }
        if (status == 402) {
            return new GatewayProviderException(
                    GatewayProviderException.PAYMENT_REQUIRED, status, "Cohere payment required");
        }
        if (status == 400) {
            return new GatewayProviderException(
                    GatewayProviderException.BAD_REQUEST, status, "Invalid Cohere request");
        }
        return new GatewayProviderException(
                GatewayProviderException.UPSTREAM_ERROR, status, "Cohere HTTP error");
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
