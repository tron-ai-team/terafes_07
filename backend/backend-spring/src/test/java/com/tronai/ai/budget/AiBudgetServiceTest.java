package com.tronai.ai.budget;

import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.GatewayProviderId;
import com.tronai.ai.gateway.usage.AiUsageEventRepository;
import com.tronai.ai.pool.AiPool;
import com.tronai.ai.pool.AiPoolService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AiBudgetServiceTest {

    @Mock AiUsageEventRepository usageEvents;

    AiGatewayProperties properties;
    AiBudgetService budget;

    @BeforeEach
    void setUp() {
        properties = new AiGatewayProperties();
        properties.setCentsPer1kTokens(2);
        properties.setGlobalDailyBudgetUsdCents(100);
        budget = new AiBudgetService(usageEvents, properties);
    }

    @Test
    void estimatesSpendFromRecordedTokens() {
        when(usageEvents.totalTokensSince(any(Instant.class), eq("SUCCESS"))).thenReturn(5_000L);

        assertThat(budget.spentCentsToday()).isEqualTo(10);
        assertThat(budget.globalBudgetExhausted()).isFalse();
    }

    @Test
    void globalBudgetTripsAtTheCap() {
        when(usageEvents.totalTokensSince(any(Instant.class), eq("SUCCESS"))).thenReturn(50_000L);

        assertThat(budget.spentCentsToday()).isEqualTo(100);
        assertThat(budget.globalBudgetExhausted()).isTrue();
    }

    @Test
    void zeroOrNegativeGlobalCapDisablesTheGuard() {
        properties.setGlobalDailyBudgetUsdCents(0);

        assertThat(budget.globalBudgetExhausted()).isFalse();
    }

    @Test
    void entryBudgetTripsOnlyForItsOwnProviderAndModel() {
        AiPoolService.PoolRoute capped = route(GatewayProviderId.CEREBRAS, "gpt-oss-120b", 5L);
        when(usageEvents.totalTokensSinceForProviderModel(
                any(Instant.class), anyString(), eq("CEREBRAS"), eq("gpt-oss-120b")))
                .thenReturn(3_000L);

        assertThat(budget.entryBudgetExhausted(capped)).isTrue();
        assertThat(budget.entryBudgetExhausted(route(GatewayProviderId.GROQ, "openai/gpt-oss-20b", null)))
                .isFalse();
    }

    @Test
    void zeroPerTokenRateDisablesCostEstimation() {
        properties.setCentsPer1kTokens(0);
        when(usageEvents.totalTokensSince(any(Instant.class), eq("SUCCESS"))).thenReturn(999_999L);

        assertThat(budget.spentCentsToday()).isZero();
        assertThat(budget.globalBudgetExhausted()).isFalse();
    }

    private AiPoolService.PoolRoute route(GatewayProviderId provider, String model, Long dailyBudgetCents) {
        return new AiPoolService.PoolRoute(
                1L, AiPool.QUICK, provider, model, null, 60, 0, 60, dailyBudgetCents);
    }
}
