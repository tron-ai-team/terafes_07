package com.tronai.ai.pool;

import com.tronai.ai.ChatMessage;
import com.tronai.ai.budget.AiBudgetService;
import com.tronai.ai.gateway.AiFeature;
import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.AiGenerationResult;
import com.tronai.ai.gateway.AiProviderRegistry;
import com.tronai.ai.gateway.AiRequestContext;
import com.tronai.ai.gateway.AiUsageService;
import com.tronai.ai.gateway.GatewayProviderId;
import com.tronai.ai.gateway.provider.GatewayProvider;
import com.tronai.ai.gateway.provider.GatewayProviderException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AiPoolExecutorTest {

    @Mock AiPoolService poolService;
    @Mock AiProviderRegistry registry;
    @Mock AiUsageService usageService;
    @Mock AiCredentialService credentials;
    @Mock GatewayProvider first;
    @Mock GatewayProvider second;
    @Mock AiBudgetService budget;

    AiPoolExecutor executor;

    @BeforeEach
    void setUp() {
        executor = new AiPoolExecutor(
                poolService, registry, usageService, credentials, new AiGatewayProperties(), budget);
    }

    @Test
    void fallsBackToNextEntryInPriorityOrder() {
        AiPoolService.PoolRoute firstRoute = route(1L, GatewayProviderId.GROQ, "GROQ_PRIMARY");
        AiPoolService.PoolRoute secondRoute = route(2L, GatewayProviderId.MISTRAL, "MISTRAL_PRIMARY");
        when(poolService.routes(AiPool.BALANCED, true)).thenReturn(List.of(firstRoute, secondRoute));
        when(registry.find(GatewayProviderId.GROQ)).thenReturn(Optional.of(first));
        when(registry.find(GatewayProviderId.MISTRAL)).thenReturn(Optional.of(second));
        when(first.generate(any(), anyString()))
                .thenThrow(new GatewayProviderException(
                        GatewayProviderException.RATE_LIMITED, 429, "Provider rate limited"));
        when(second.generate(any(), anyString()))
                .thenReturn(AiGenerationResult.builder().text("ok").build());
        when(budget.entryBudgetExhausted(any())).thenReturn(false);

        AiGenerationResult result = executor.generate(context(), AiPool.BALANCED);

        assertThat(result.getText()).isEqualTo("ok");
        assertThat(result.getProvider()).isEqualTo(GatewayProviderId.MISTRAL);
        verify(second).generate(any(), eq("mistral-small-latest"));
        verify(usageService).recordSuccess(any(), any(), eq(0));
    }

    @Test
    void exhaustionReturnsFriendlyErrorWithoutProviderLeak() {
        when(poolService.routes(AiPool.QUICK, true))
                .thenReturn(List.of(route(1L, GatewayProviderId.GROQ, "GROQ_PRIMARY")));
        when(registry.find(GatewayProviderId.GROQ)).thenReturn(Optional.of(first));
        when(first.generate(any(), anyString()))
                .thenThrow(new GatewayProviderException(
                        GatewayProviderException.UNAVAILABLE, 503, "Groq upstream is down"));
        when(budget.entryBudgetExhausted(any())).thenReturn(false);

        assertThatThrownBy(() -> executor.generate(context(), AiPool.QUICK))
                .isInstanceOf(GatewayProviderException.class)
                .satisfies(ex -> {
                    GatewayProviderException gpe = (GatewayProviderException) ex;
                    assertThat(gpe.getHttpStatus()).isEqualTo(503);
                    assertThat(gpe.getMessage()).doesNotContain("Groq");
                    assertThat(gpe.getMessage()).contains("temporarily unavailable");
                });
    }

    @Test
    void rateLimitedEntryIsCooledDownAndSkippedOnTheNextRequest() {
        AiPoolService.PoolRoute firstRoute = route(1L, GatewayProviderId.GROQ, "GROQ_PRIMARY");
        AiPoolService.PoolRoute secondRoute = route(2L, GatewayProviderId.GEMINI, "GEMINI_1");
        when(poolService.routes(AiPool.BALANCED, true)).thenReturn(List.of(firstRoute, secondRoute));
        when(registry.find(GatewayProviderId.GROQ)).thenReturn(Optional.of(first));
        when(registry.find(GatewayProviderId.GEMINI)).thenReturn(Optional.of(second));
        when(first.generate(any(), anyString()))
                .thenThrow(new GatewayProviderException(
                        GatewayProviderException.RATE_LIMITED, 429, "Provider rate limited"));
        when(second.generate(any(), anyString()))
                .thenReturn(AiGenerationResult.builder().text("ok").build());

        executor.generate(context(), AiPool.BALANCED);
        executor.generate(context(), AiPool.BALANCED);

        // The 30s cooldown keeps the rate-limited entry out of the second request.
        verify(first, times(1)).generate(any(), anyString());
        verify(second, times(2)).generate(any(), anyString());
    }

    @Test
    void badRequestDoesNotCoolTheProviderDown() {
        AiPoolService.PoolRoute firstRoute = route(1L, GatewayProviderId.GROQ, "GROQ_PRIMARY");
        AiPoolService.PoolRoute secondRoute = route(2L, GatewayProviderId.GEMINI, "GEMINI_1");
        when(poolService.routes(AiPool.BALANCED, true)).thenReturn(List.of(firstRoute, secondRoute));
        when(registry.find(GatewayProviderId.GROQ)).thenReturn(Optional.of(first));
        when(registry.find(GatewayProviderId.GEMINI)).thenReturn(Optional.of(second));
        when(first.generate(any(), anyString()))
                .thenThrow(new GatewayProviderException(
                        GatewayProviderException.BAD_REQUEST, 400, "Invalid provider request"));
        when(second.generate(any(), anyString()))
                .thenReturn(AiGenerationResult.builder().text("ok").build());

        executor.generate(context(), AiPool.BALANCED);
        executor.generate(context(), AiPool.BALANCED);

        // A prompt-shaped 400 is retried on the next request instead of cooling down.
        verify(first, times(2)).generate(any(), anyString());
    }

    @Test
    void globalBudgetExhaustionFailsClosedWithoutCallingAProvider() {
        when(budget.globalBudgetExhausted()).thenReturn(true);

        assertThatThrownBy(() -> executor.generate(context(), AiPool.BALANCED))
                .isInstanceOf(GatewayProviderException.class)
                .satisfies(ex -> assertThat(((GatewayProviderException) ex).getHttpStatus()).isEqualTo(503));
        verifyNoInteractions(first, second);
        verify(registry, never()).find(any());
    }

    @Test
    void entryOverItsOwnBudgetIsSkipped() {
        AiPoolService.PoolRoute capped = route(1L, GatewayProviderId.GROQ, "GROQ_PRIMARY");
        AiPoolService.PoolRoute secondRoute = route(2L, GatewayProviderId.GEMINI, "GEMINI_1");
        when(poolService.routes(AiPool.BALANCED, true)).thenReturn(List.of(capped, secondRoute));
        when(registry.find(GatewayProviderId.GEMINI)).thenReturn(Optional.of(second));
        when(second.generate(any(), anyString()))
                .thenReturn(AiGenerationResult.builder().text("ok").build());
        when(budget.entryBudgetExhausted(capped)).thenReturn(true);
        when(budget.entryBudgetExhausted(secondRoute)).thenReturn(false);

        AiGenerationResult result = executor.generate(context(), AiPool.BALANCED);

        assertThat(result.getProvider()).isEqualTo(GatewayProviderId.GEMINI);
        verify(registry, never()).find(GatewayProviderId.GROQ);
    }

    @Test
    void authFailureMarksCredentialInvalidAndStopsRetryingIt() {
        when(poolService.routes(AiPool.DEEP, true))
                .thenReturn(List.of(route(9L, GatewayProviderId.OPENROUTER, "OPENROUTER_1")));
        when(registry.find(GatewayProviderId.OPENROUTER)).thenReturn(Optional.of(first));
        when(first.generate(any(), anyString()))
                .thenThrow(new GatewayProviderException(
                        GatewayProviderException.INVALID_CREDENTIAL, 401, "Invalid provider credentials"));
        when(budget.entryBudgetExhausted(any())).thenReturn(false);

        assertThatThrownBy(() -> executor.generate(context(), AiPool.DEEP))
                .isInstanceOf(GatewayProviderException.class);
        verify(credentials).markInvalid("OPENROUTER_1");
        verify(usageService).recordFailure(any(), any(), any(), any(), anyString(), eq(0));
    }

    private AiRequestContext context() {
        return AiRequestContext.builder()
                .feature(AiFeature.CHAT)
                .pool(AiPool.BALANCED)
                .messages(List.of(new ChatMessage("user", "hello")))
                .build();
    }

    private AiPoolService.PoolRoute route(Long id, GatewayProviderId provider, String alias) {
        return new AiPoolService.PoolRoute(
                id, AiPool.BALANCED, provider,
                provider == GatewayProviderId.MISTRAL ? "mistral-small-latest" : "model-x",
                alias, 60, 0, 30, null);
    }
}
