package com.tronai.ai.gateway.provider;

import com.tronai.ai.ChatMessage;
import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.AiGenerationResult;
import com.tronai.ai.gateway.AiRequestContext;
import com.tronai.ai.gateway.GatewayProviderId;
import com.tronai.ai.gateway.ProviderHealthStatus;
import com.tronai.ai.pool.AiCredentialService;
import com.tronai.ai.research.search.CloudNativeSearchSupport;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Stream;

@Component
public class GroqGatewayProvider implements GatewayProvider {

    private static final String BASE_URL = "https://api.groq.com/openai/v1";

    private final AiGatewayProperties properties;
    private final OpenAiCompatibleClient client;
    private final AiCredentialService credentials;

    public GroqGatewayProvider(AiGatewayProperties properties, OpenAiCompatibleClient client) {
        this(properties, client, null);
    }

    @Autowired
    public GroqGatewayProvider(
            AiGatewayProperties properties, OpenAiCompatibleClient client, AiCredentialService credentials) {
        this.properties = properties;
        this.client = client;
        this.credentials = credentials;
    }

    private String apiKey() {
        if (credentials != null) {
            var managed = credentials.primaryKey(GatewayProviderId.GROQ);
            if (managed.isPresent()) {
                return managed.get();
            }
        }
        String legacy = properties.getGroqApiKey();
        return hasText(legacy) ? legacy.trim() : null;
    }

    @Override
    public GatewayProviderId id() {
        return GatewayProviderId.GROQ;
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
        return Stream.of(properties.getGroqModelFast(), properties.getGroqModelSmart())
                .filter(GroqGatewayProvider::hasText)
                .distinct()
                .toList();
    }

    @Override
    public AiGenerationResult generate(AiRequestContext context, String modelId) {
        if (!isConfigured()) {
            throw new GatewayProviderException(GatewayProviderException.UNAVAILABLE, 503, "Groq is not configured");
        }
        String model = hasText(modelId) ? modelId : properties.getGroqModelSmart();
        List<Map<String, Object>> tools = null;
        // browser_search is Exa-backed and only valid on compatible GPT-OSS models.
        if (context.isEnableNativeWebSearch()
                && "GROQ_BROWSER_SEARCH".equalsIgnoreCase(context.getNativeWebSearchProvider())
                && CloudNativeSearchSupport.isGroqBrowserCompatibleModel(model)
                && !context.isJsonMode()) {
            tools = List.of(Map.of("type", "browser_search"));
        }
        AiGenerationResult result;
        try {
            result = client.generate(
                    BASE_URL,
                    apiKey(),
                    model,
                    messagesForJsonMode(context.getMessages(), context.isJsonMode()),
                    context.getTemperature(),
                    context.getMaxTokens(),
                    context.isJsonMode(),
                    Map.of(),
                    properties.getRequestTimeoutSeconds(),
                    tools);
        } catch (GatewayProviderException ex) {
            // Groq validates structured output strictly. Even when the prompt names JSON, the
            // model sometimes emits prose or a Markdown fence, and Groq answers 400
            // json_validate_failed instead of returning the text. Retry once without the
            // response_format constraint so the application's own parser decides.
            if (!context.isJsonMode() || !isJsonValidationFailure(ex)) {
                throw ex;
            }
            result = client.generate(
                    BASE_URL,
                    apiKey(),
                    model,
                    messagesForJsonMode(context.getMessages(), false),
                    context.getTemperature(),
                    context.getMaxTokens(),
                    false,
                    Map.of(),
                    properties.getRequestTimeoutSeconds(),
                    tools);
        }
        if (context.isJsonMode()) {
            result.setText(stripJsonFences(result.getText()));
        }
        enrich(result, context, model);
        return result;
    }

    /**
     * Groq rejects {@code response_format=json_object} with HTTP 400
     * ({@code json_validate_failed}) when the conversation never mentions JSON.
     * Some TRON prompts describe the schema without naming the format, so the
     * precondition is satisfied locally instead of failing over to another provider.
     */
    static List<ChatMessage> messagesForJsonMode(List<ChatMessage> messages, boolean jsonMode) {
        if (messages == null) {
            return List.of();
        }
        if (!jsonMode || mentionsJson(messages)) {
            return messages;
        }
        List<ChatMessage> out = new ArrayList<>(messages.size() + 1);
        out.add(new ChatMessage("system",
                "Return only a single valid JSON object. Do not wrap it in Markdown and do not add commentary."));
        out.addAll(messages);
        return out;
    }

    static boolean isJsonValidationFailure(GatewayProviderException ex) {
        if (!GatewayProviderException.BAD_REQUEST.equals(ex.getCategory()) || ex.getMessage() == null) {
            return false;
        }
        String message = ex.getMessage();
        return message.contains("json_validate_failed")
                || message.contains("Failed to generate JSON")
                || message.contains("Failed to validate JSON");
    }

    /** Removes a Markdown code fence so downstream JSON parsing sees the object itself. */
    static String stripJsonFences(String text) {
        if (text == null) {
            return "";
        }
        String trimmed = text.trim();
        if (trimmed.startsWith("```")) {
            int firstNewline = trimmed.indexOf('\n');
            if (firstNewline > 0) {
                trimmed = trimmed.substring(firstNewline + 1);
            }
            if (trimmed.endsWith("```")) {
                trimmed = trimmed.substring(0, trimmed.length() - 3);
            }
        }
        return trimmed.trim();
    }

    private static boolean mentionsJson(List<ChatMessage> messages) {
        for (ChatMessage message : messages) {
            if (message != null && message.getContent() != null
                    && message.getContent().toLowerCase(Locale.ROOT).contains("json")) {
                return true;
            }
        }
        return false;
    }

    private void enrich(AiGenerationResult result, AiRequestContext context, String model) {
        result.setProvider(GatewayProviderId.GROQ);
        result.setModelId(model);
        result.setMode(context.getMode());
        result.setFeature(context.getFeature());
        result.setRequestId(context.getRequestId());
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
