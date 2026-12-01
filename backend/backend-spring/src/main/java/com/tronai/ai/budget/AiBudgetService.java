package com.tronai.ai.budget;

import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.usage.AiUsageEventRepository;
import com.tronai.ai.pool.AiPoolService;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

/**
 * Daily spend guard for AI routing.
 *
 * <p>Providers do not return a cost, so TRON estimates spend from the token counts it
 * already records in {@code ai_usage_events}: tokens × {@code tron.ai.cents-per-1k-tokens}.
 * The estimate is deliberately conservative (default 1 cent per 1,000 tokens) and is
 * configurable, so the owner can align it with the real price list without a code change.
 * A cap of 0 or less disables that guard.</p>
 */
@Service
public class AiBudgetService {

    private final AiUsageEventRepository usageEvents;
    private final AiGatewayProperties properties;

    public AiBudgetService(AiUsageEventRepository usageEvents, AiGatewayProperties properties) {
        this.usageEvents = usageEvents;
        this.properties = properties;
    }

    /** Start of the current UTC day (the ledger day used by AI cost estimates). */
    public static Instant dayStartUtc() {
        return LocalDate.now(ZoneOffset.UTC).atStartOfDay(ZoneOffset.UTC).toInstant();
    }

    /** Estimated spend today across every provider, in cents. */
    public long spentCentsToday() {
        return cents(usageEvents.totalTokensSince(dayStartUtc(), "SUCCESS"));
    }

    /** Estimated spend today for one provider/model pair, in cents. */
    public long spentCentsToday(String provider, String modelId) {
        if (provider == null || modelId == null) {
            return 0L;
        }
        return cents(usageEvents.totalTokensSinceForProviderModel(
                dayStartUtc(), "SUCCESS", provider, modelId));
    }

    /** True when the global daily cap is reached; a non-positive cap disables the guard. */
    public boolean globalBudgetExhausted() {
        long cap = properties.getGlobalDailyBudgetUsdCents();
        return cap > 0 && spentCentsToday() >= cap;
    }

    /** True when this pool entry's own daily cap is reached (no cap means unlimited). */
    public boolean entryBudgetExhausted(AiPoolService.PoolRoute route) {
        if (route == null || route.dailyBudgetCents() == null || route.dailyBudgetCents() <= 0) {
            return false;
        }
        return spentCentsToday(route.provider().name(), route.modelId()) >= route.dailyBudgetCents();
    }

    long cents(long tokens) {
        int rate = Math.max(0, properties.getCentsPer1kTokens());
        if (tokens <= 0 || rate <= 0) {
            return 0L;
        }
        return Math.floorDiv(tokens * (long) rate, 1000L);
    }
}
