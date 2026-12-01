package com.tronai.ai.pool;

import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.AiModelCatalog;
import com.tronai.ai.gateway.AiProviderRegistry;
import com.tronai.ai.gateway.GatewayProviderId;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Service
public class AiPoolService {

    public record PoolRoute(
            Long entryId,
            AiPool pool,
            GatewayProviderId provider,
            String modelId,
            String credentialAlias,
            int timeoutSeconds,
            int maxRetries,
            int cooldownSeconds,
            Long dailyBudgetCents) {
    }

    /** Admin-visible entry (provider/model metadata is never exposed publicly). */
    public record EntryView(
            Long id,
            String pool,
            int position,
            String provider,
            String modelId,
            String credentialAlias,
            boolean enabled,
            int timeoutSeconds,
            int maxRetries,
            int cooldownSeconds,
            String quotaGroup,
            Long dailyBudgetCents,
            boolean routable,
            String routableReason) {
    }

    private final AiPoolEntryRepository repository;
    private final AiProviderRegistry providerRegistry;
    private final AiModelCatalog modelCatalog;
    private final AiCredentialService credentials;
    private final AiGatewayProperties properties;

    public AiPoolService(
            AiPoolEntryRepository repository,
            AiProviderRegistry providerRegistry,
            AiModelCatalog modelCatalog,
            AiCredentialService credentials,
            AiGatewayProperties properties) {
        this.repository = repository;
        this.providerRegistry = providerRegistry;
        this.modelCatalog = modelCatalog;
        this.credentials = credentials;
        this.properties = properties;
    }

    // ------------------------------------------------------------- routing

    @Transactional(readOnly = true)
    public List<PoolRoute> routes(AiPool pool, boolean allowCloud) {
        List<PoolRoute> routes = new ArrayList<>();
        for (AiPoolEntryEntity entry : repository.findByPoolOrderByPositionAsc(pool.name())) {
            if (!entry.isEnabled()) {
                continue;
            }
            GatewayProviderId provider;
            try {
                provider = GatewayProviderId.valueOf(entry.getProvider());
            } catch (IllegalArgumentException ex) {
                continue;
            }
            if (!allowCloud && !provider.isLocalOllama()) {
                continue;
            }
            if (!isProviderUsable(provider)) {
                continue;
            }
            if (!modelCatalog.isAllowed(provider, entry.getModelId())) {
                continue;
            }
            routes.add(new PoolRoute(
                    entry.getId(),
                    pool,
                    provider,
                    entry.getModelId(),
                    entry.getCredentialAlias(),
                    entry.getTimeoutSeconds(),
                    entry.getMaxRetries(),
                    entry.getCooldownSeconds(),
                    entry.getDailyBudgetCents()));
        }
        return routes;
    }

    @Transactional(readOnly = true)
    public boolean isPoolAvailable(AiPool pool) {
        return !routes(pool, true).isEmpty();
    }

    private boolean isProviderUsable(GatewayProviderId provider) {
        if (provider == GatewayProviderId.OLLAMA_GTX && !properties.isGtxFastModeEnabled()) {
            return false;
        }
        if (provider == GatewayProviderId.OLLAMA && !properties.isRtxSmartModeEnabled()
                && !properties.isGtxFastModeEnabled()) {
            // Local Ollama remains an optional fallback entry; only usable when reachable.
        }
        return providerRegistry.find(provider)
                .map(p -> p.isConfigured() || credentials.hasCredential(provider))
                .orElse(false);
    }

    // ------------------------------------------------------------- admin

    @Transactional(readOnly = true)
    public List<EntryView> listEntries() {
        return repository.findAll().stream()
                .sorted(Comparator.comparing(AiPoolEntryEntity::getPool)
                        .thenComparingInt(AiPoolEntryEntity::getPosition))
                .map(this::view)
                .toList();
    }

    @Transactional
    public EntryView createEntry(
            AiPool pool,
            GatewayProviderId provider,
            String modelId,
            String credentialAlias,
            Integer position,
            Integer timeoutSeconds,
            Integer maxRetries,
            Integer cooldownSeconds,
            String quotaGroup,
            Long dailyBudgetCents) {
        validate(provider, modelId, credentialAlias);
        AiPoolEntryEntity entry = AiPoolEntryEntity.builder()
                .pool(pool.name())
                .position(position != null ? Math.max(0, position)
                        : (int) repository.countByPool(pool.name()))
                .provider(provider.name())
                .modelId(modelId.trim())
                .credentialAlias(blankToNull(credentialAlias))
                .enabled(true)
                .timeoutSeconds(timeoutSeconds != null ? clamp(timeoutSeconds, 5, 600) : 60)
                .maxRetries(maxRetries != null ? clamp(maxRetries, 0, 3) : 0)
                .cooldownSeconds(cooldownSeconds != null ? clamp(cooldownSeconds, 0, 3600) : 60)
                .quotaGroup(blankToNull(quotaGroup))
                .dailyBudgetCents(dailyBudgetCents)
                .build();
        return view(repository.save(entry));
    }

    @Transactional
    public EntryView updateEntry(Long id, java.util.Map<String, Object> patch) {
        AiPoolEntryEntity entry = repository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Pool entry not found"));
        if (patch.containsKey("modelId")) {
            String model = String.valueOf(patch.get("modelId")).trim();
            GatewayProviderId provider = GatewayProviderId.valueOf(entry.getProvider());
            if (!modelCatalog.isAllowed(provider, model)) {
                throw new IllegalArgumentException(
                        "Model is not supported by provider " + entry.getProvider() + ": " + model);
            }
            entry.setModelId(model);
        }
        if (patch.containsKey("credentialAlias")) {
            String alias = blankToNull(String.valueOf(patch.get("credentialAlias")));
            if (alias != null && !repositoryAliasExists(alias)) {
                throw new IllegalArgumentException("Unknown credential alias: " + alias);
            }
            entry.setCredentialAlias(alias);
        }
        if (patch.containsKey("enabled")) {
            entry.setEnabled(Boolean.parseBoolean(String.valueOf(patch.get("enabled"))));
        }
        if (patch.containsKey("position")) {
            entry.setPosition(Math.max(0, Integer.parseInt(String.valueOf(patch.get("position")))));
        }
        if (patch.containsKey("timeoutSeconds")) {
            entry.setTimeoutSeconds(clamp(Integer.parseInt(String.valueOf(patch.get("timeoutSeconds"))), 5, 600));
        }
        if (patch.containsKey("maxRetries")) {
            entry.setMaxRetries(clamp(Integer.parseInt(String.valueOf(patch.get("maxRetries"))), 0, 3));
        }
        if (patch.containsKey("cooldownSeconds")) {
            entry.setCooldownSeconds(
                    clamp(Integer.parseInt(String.valueOf(patch.get("cooldownSeconds"))), 0, 3600));
        }
        if (patch.containsKey("quotaGroup")) {
            entry.setQuotaGroup(blankToNull(String.valueOf(patch.get("quotaGroup"))));
        }
        if (patch.containsKey("dailyBudgetCents")) {
            Object value = patch.get("dailyBudgetCents");
            entry.setDailyBudgetCents(value == null ? null : Long.parseLong(String.valueOf(value)));
        }
        return view(repository.save(entry));
    }

    @Transactional
    public void deleteEntry(Long id) {
        if (!repository.existsById(id)) {
            throw new IllegalArgumentException("Pool entry not found");
        }
        repository.deleteById(id);
    }

    /** Reorders a whole pool from an ordered list of entry ids. */
    @Transactional
    public List<EntryView> reorder(AiPool pool, List<Long> orderedIds) {
        List<AiPoolEntryEntity> entries = repository.findByPoolOrderByPositionAsc(pool.name());
        if (orderedIds == null || orderedIds.size() != entries.size()) {
            throw new IllegalArgumentException("Reorder requires every entry id in the pool exactly once");
        }
        List<Long> expected = entries.stream().map(AiPoolEntryEntity::getId).toList();
        if (!expected.containsAll(orderedIds) || orderedIds.stream().distinct().count() != orderedIds.size()) {
            throw new IllegalArgumentException("Reorder requires every entry id in the pool exactly once");
        }
        int position = 0;
        for (Long id : orderedIds) {
            AiPoolEntryEntity entry = entries.stream()
                    .filter(e -> e.getId().equals(id))
                    .findFirst()
                    .orElseThrow();
            entry.setPosition(position++);
            repository.save(entry);
        }
        return listEntries();
    }

    // ------------------------------------------------------------- seeding

    /**
     * Provisions the three pools once, preserving the previously verified cloud
     * routing order. Never overwrites owner edits.
     */
    @Transactional
    public void seedDefaultsIfEmpty() {
        if (repository.count() > 0) {
            return;
        }
        List<Runnable> seeds = new ArrayList<>();
        // Ordering below comes from the 2026-11-30 live provider matrix
        // (docs/tron-interview-complete/evidence/live-provider-matrix.json).
        // Providers whose keys are valid but carry no usable credit are deliberately
        // absent: Mistral, SambaNova, Z.ai, Requesty, Routeway and Ollama Cloud.
        // Cloudflare has no account id configured, so it cannot be routed.

        // QUICK: measured latency first (296 ms → 388 ms → 364 ms → 1051 ms).
        addSeed(AiPool.QUICK, GatewayProviderId.CEREBRAS, properties.getCerebrasModelFast());
        addSeed(AiPool.QUICK, GatewayProviderId.GROQ, properties.getGroqModelFast());
        addSeed(AiPool.QUICK, GatewayProviderId.COHERE, properties.getCohereModelFast());
        addSeed(AiPool.QUICK, GatewayProviderId.GEMINI, properties.getGeminiModelLite());

        // BALANCED: strong mid-size models with sub-second failover.
        addSeed(AiPool.BALANCED, GatewayProviderId.GROQ, properties.getGroqModelSmart());
        addSeed(AiPool.BALANCED, GatewayProviderId.OPENROUTER, properties.getOpenrouterModelSmart());
        addSeed(AiPool.BALANCED, GatewayProviderId.COHERE, properties.getCohereModelSmart());
        addSeed(AiPool.BALANCED, GatewayProviderId.GEMINI, properties.getGeminiModelSmart());

        // DEEP: reasoning-first chain, still cloud-only.
        addSeed(AiPool.DEEP, GatewayProviderId.OPENROUTER, properties.getOpenrouterModelUltra());
        addSeed(AiPool.DEEP, GatewayProviderId.GEMINI, properties.getGeminiModelSmart());
        addSeed(AiPool.DEEP, GatewayProviderId.COHERE, properties.getCohereModelUltra());
        addSeed(AiPool.DEEP, GatewayProviderId.CEREBRAS, properties.getCerebrasModelSmart());
        seeds.forEach(Runnable::run);
    }

    private void addSeed(AiPool pool, GatewayProviderId provider, String modelId) {
        if (modelId == null || modelId.isBlank()) {
            return;
        }
        if (!modelCatalog.isAllowed(provider, modelId)) {
            return;
        }
        int position = (int) repository.countByPool(pool.name());
        repository.save(AiPoolEntryEntity.builder()
                .pool(pool.name())
                .position(position)
                .provider(provider.name())
                .modelId(modelId.trim())
                .enabled(true)
                .timeoutSeconds(60)
                .maxRetries(0)
                .cooldownSeconds(60)
                .build());
    }

    private void validate(GatewayProviderId provider, String modelId, String credentialAlias) {
        if (provider == null) {
            throw new IllegalArgumentException("Provider is required");
        }
        if (modelId == null || modelId.isBlank()) {
            throw new IllegalArgumentException("Model id is required");
        }
        if (!modelCatalog.isAllowed(provider, modelId.trim())) {
            throw new IllegalArgumentException(
                    "Model is not supported by provider " + provider + ": " + modelId.trim());
        }
        if (credentialAlias != null && !credentialAlias.isBlank() && !repositoryAliasExists(credentialAlias)) {
            throw new IllegalArgumentException("Unknown credential alias: " + credentialAlias);
        }
    }

    private boolean repositoryAliasExists(String alias) {
        return credentials.listAll().stream()
                .anyMatch(slot -> slot.alias().equalsIgnoreCase(alias.trim()));
    }

    private EntryView view(AiPoolEntryEntity entry) {
        GatewayProviderId provider;
        try {
            provider = GatewayProviderId.valueOf(entry.getProvider());
        } catch (IllegalArgumentException ex) {
            provider = null;
        }
        boolean routable = false;
        String reason = "Provider id is invalid";
        if (provider != null) {
            if (!entry.isEnabled()) {
                reason = "Disabled by owner";
            } else if (!isProviderUsable(provider)) {
                reason = "Provider is not configured (no credential)";
            } else if (!modelCatalog.isAllowed(provider, entry.getModelId())) {
                reason = "Model is not in the provider allow-list";
            } else {
                routable = true;
                reason = "";
            }
        }
        return new EntryView(
                entry.getId(),
                entry.getPool(),
                entry.getPosition(),
                entry.getProvider(),
                entry.getModelId(),
                entry.getCredentialAlias(),
                entry.isEnabled(),
                entry.getTimeoutSeconds(),
                entry.getMaxRetries(),
                entry.getCooldownSeconds(),
                entry.getQuotaGroup(),
                entry.getDailyBudgetCents(),
                routable,
                reason);
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim().toUpperCase(Locale.ROOT);
    }

    public Optional<AiPoolEntryEntity> findEntry(Long id) {
        return repository.findById(id);
    }
}
