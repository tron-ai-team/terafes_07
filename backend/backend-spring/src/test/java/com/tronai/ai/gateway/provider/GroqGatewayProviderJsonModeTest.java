package com.tronai.ai.gateway.provider;

import com.tronai.ai.ChatMessage;
import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.AiGenerationResult;
import com.tronai.ai.gateway.AiRequestContext;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Groq returns HTTP 400 json_validate_failed when json_object mode is requested but the
 * conversation never mentions JSON. The provider must satisfy that precondition locally.
 */
@ExtendWith(MockitoExtension.class)
class GroqGatewayProviderJsonModeTest {

    @Mock OpenAiCompatibleClient client;

    @Test
    void addsJsonInstructionWhenJsonModePromptNeverMentionsJson() {
        List<ChatMessage> messages = List.of(new ChatMessage("user", "Give me three interview questions."));

        List<ChatMessage> prepared = GroqGatewayProvider.messagesForJsonMode(messages, true);

        assertThat(prepared).hasSize(2);
        assertThat(prepared.get(0).getRole()).isEqualTo("system");
        assertThat(prepared.get(0).getContent().toLowerCase()).contains("json");
        assertThat(prepared.get(1)).isEqualTo(messages.get(0));
    }

    @Test
    void keepsPromptUnchangedWhenItAlreadyMentionsJson() {
        List<ChatMessage> messages = List.of(new ChatMessage("user", "Return JSON with a questions array."));

        assertThat(GroqGatewayProvider.messagesForJsonMode(messages, true)).isSameAs(messages);
    }

    @Test
    void keepsPromptUnchangedOutsideJsonMode() {
        List<ChatMessage> messages = List.of(new ChatMessage("user", "Hello"));

        assertThat(GroqGatewayProvider.messagesForJsonMode(messages, false)).isSameAs(messages);
    }

    @Test
    void recognisesJsonValidationFailuresOnly() {
        assertThat(GroqGatewayProvider.isJsonValidationFailure(new GatewayProviderException(
                GatewayProviderException.BAD_REQUEST, 400,
                "Invalid provider request: {\"code\":\"json_validate_failed\"}"))).isTrue();
        assertThat(GroqGatewayProvider.isJsonValidationFailure(new GatewayProviderException(
                GatewayProviderException.BAD_REQUEST, 400,
                "Invalid provider request: Failed to generate JSON."))).isTrue();
        assertThat(GroqGatewayProvider.isJsonValidationFailure(new GatewayProviderException(
                GatewayProviderException.RATE_LIMITED, 429, "json_validate_failed"))).isFalse();
        assertThat(GroqGatewayProvider.isJsonValidationFailure(new GatewayProviderException(
                GatewayProviderException.BAD_REQUEST, 400, "model does not exist"))).isFalse();
    }

    @Test
    void retriesWithoutJsonModeWhenGroqRejectsGeneratedJson() {
        AiGatewayProperties properties = new AiGatewayProperties();
        properties.setGroqApiKey("test-key");
        GroqGatewayProvider provider = new GroqGatewayProvider(properties, client);

        AiRequestContext context = AiRequestContext.builder()
                .messages(List.of(new ChatMessage("user", "Return JSON for a turn")))
                .jsonMode(true)
                .build();
        when(client.generate(anyString(), anyString(), anyString(), any(), any(), any(),
                eq(true), any(), anyInt(), isNull()))
                .thenThrow(new GatewayProviderException(GatewayProviderException.BAD_REQUEST, 400,
                        "Invalid provider request: {\"code\":\"json_validate_failed\"}"));
        when(client.generate(anyString(), anyString(), anyString(), any(), any(), any(),
                eq(false), any(), anyInt(), isNull()))
                .thenReturn(AiGenerationResult.builder()
                        .text("```json\n{\"nextQuestion\":\"Why?\"}\n```")
                        .build());

        AiGenerationResult result = provider.generate(context, "openai/gpt-oss-120b");

        verify(client, times(1)).generate(anyString(), anyString(), anyString(), any(), any(), any(),
                eq(true), any(), anyInt(), isNull());
        verify(client, times(1)).generate(anyString(), anyString(), anyString(), any(), any(), any(),
                eq(false), any(), anyInt(), isNull());
        assertThat(result.getText()).isEqualTo("{\"nextQuestion\":\"Why?\"}");
        assertThat(result.getProvider()).isEqualTo(com.tronai.ai.gateway.GatewayProviderId.GROQ);
    }

    @Test
    void stripsMarkdownCodeFences() {
        assertThat(GroqGatewayProvider.stripJsonFences("```json\n{\"a\":1}\n```")).isEqualTo("{\"a\":1}");
        assertThat(GroqGatewayProvider.stripJsonFences("  {\"a\":1}  ")).isEqualTo("{\"a\":1}");
        assertThat(GroqGatewayProvider.stripJsonFences(null)).isEmpty();
    }
}
