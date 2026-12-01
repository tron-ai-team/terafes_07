package com.tronai.ai.pool;

import com.tronai.ai.budget.AiBudgetService;
import com.tronai.ai.gateway.AiGenerationResult;
import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.AiProviderRegistry;
import com.tronai.ai.gateway.AiRequestContext;
import com.tronai.ai.gateway.AiUsageService;
import com.tronai.ai.gateway.provider.GatewayProvider;
import com.tronai.ai.gateway.provider.GatewayProviderException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Priority-ordered failover inside one pool. The public error never names a provider
 * or model; provider identity stays in admin/audit data only.
 */
@Service
public class AiPoolExecutor {

    private static final Logger log = LoggerFactory.getLogger(AiPoolExecutor.class);
    private static final int MAX_ATTEMPTS = 4;

    private final AiPoolService poolService;
    private final AiProviderRegistry providerRegistry;
    private final AiUsageService usageService;
    private final AiCredentialService credentials;
    private final AiGatewayProperties properties;
    private final AiBudgetService budget;

    private final Map<Long, Long> openUntilEpochMs = new ConcurrentHashMap<>();

    public AiPoolExecutor(
            AiPoolService poolService,
            AiProviderRegistry providerRegistry,
            AiUsageService usageService,
            AiCredentialService credentials,
            AiGatewayProperties properties,
            AiBudgetService budget) {
        this.poolService = poolService;
        this.providerRegistry = providerRegistry;
        this.usageService = usageService;
        this.credentials = credentials;
        this.properties = properties;
        this.budget = budget;
    }

    public AiGenerationResult generate(AiRequestContext context, AiPool pool) {
        long now = System.currentTimeMillis();
        if (budget != null && budget.globalBudgetExhausted()) {
            // Fail closed: the provider spend cap must never be exceeded silently.
            log.warn("AI pool {} blocked: global daily budget reached", pool);
            throw unavailable();
        }
        List<AiPoolService.PoolRoute> routes = poolService.routes(pool, context.isAllowCloud())
                .stream()
                .filter(route -> {
                    Long until = openUntilEpochMs.get(route.entryId());
                    return until == null || until <= now;
                })
                .filter(route -> budget == null || !budget.entryBudgetExhausted(route))
                .toList();

        if (routes.isEmpty()) {
            throw unavailable();
        }

        GatewayProviderException lastFailure = null;
        AiPoolService.PoolRoute lastRoute = null;
        int attempts = Math.min(MAX_ATTEMPTS, Math.max(1, routes.size()));
        for (int i = 0; i < attempts; i++) {
            AiPoolService.PoolRoute route = routes.get(i);
            lastRoute = route;
            GatewayProvider provider = providerRegistry.find(route.provider()).orElse(null);
            if (provider == null) {
                continue;
            }
            try {
                AiGenerationResult result = provider.generate(context, route.modelId());
                result.setProvider(route.provider());
                result.setModelId(route.modelId());
                result.setMode(pool.legacyMode());
                result.setFeature(context.getFeature());
                result.setRequestId(context.getRequestId());
                openUntilEpochMs.remove(route.entryId());
                usageService.recordSuccess(context, result, 0);
                return result;
            } catch (GatewayProviderException ex) {
                lastFailure = ex;
                applyFailurePolicy(route, ex, now);
                if (!fallbackEligible(ex)) {
                    break;
                }
            }
        }

        if (lastRoute != null) {
            usageService.recordFailure(
                    context,
                    pool.legacyMode(),
                    lastRoute.provider(),
                    lastRoute.modelId(),
                    lastFailure != null ? lastFailure.getCategory() : GatewayProviderException.UPSTREAM_ERROR,
                    0);
        }
        throw unavailable();
    }

    private void applyFailurePolicy(
            AiPoolService.PoolRoute route, GatewayProviderException failure, long now) {
        String category = failure.getCategory();
        long cooldownMs = Math.max(0, route.cooldownSeconds()) * 1000L;
        if (GatewayProviderException.INVALID_CREDENTIAL.equals(category)) {
            if (route.credentialAlias() != null) {
                credentials.markInvalid(route.credentialAlias());
            }
            cooldownMs = Math.max(cooldownMs, 10 * 60_000L);
        } else if (GatewayProviderException.RATE_LIMITED.equals(category)) {
            cooldownMs = Math.max(cooldownMs, 30_000L);
        } else if (GatewayProviderException.PAYMENT_REQUIRED.equals(category)) {
            cooldownMs = Math.max(cooldownMs, 10 * 60_000L);
        } else if (GatewayProviderException.BAD_REQUEST.equals(category)) {
            // Prompt/config-shaped failure: try the next entry without cooling the provider down.
            cooldownMs = 0;
        }
        if (cooldownMs > 0) {
            openUntilEpochMs.put(route.entryId(), now + cooldownMs);
        }
        log.info("AI pool entry {} failed ({}); fallback continuing: {}",
                route.entryId(), category, failure.getMessage());
    }

    private static boolean fallbackEligible(GatewayProviderException ex) {
        String category = ex.getCategory();
        return GatewayProviderException.UNAVAILABLE.equals(category)
                || GatewayProviderException.RATE_LIMITED.equals(category)
                || GatewayProviderException.TIMEOUT.equals(category)
                || GatewayProviderException.UPSTREAM_ERROR.equals(category)
                || GatewayProviderException.INVALID_CREDENTIAL.equals(category)
                || GatewayProviderException.PAYMENT_REQUIRED.equals(category)
                || GatewayProviderException.BAD_REQUEST.equals(category);
    }

    private GatewayProviderException unavailable() {
        return new GatewayProviderException(
                GatewayProviderException.UNAVAILABLE,
                503,
                "The selected AI experience is temporarily unavailable. Please try again shortly.");
    }

    /** Test/diagnostics hook: clears in-memory cooldowns. */
    public void resetCircuits() {
        openUntilEpochMs.clear();
    }
}
