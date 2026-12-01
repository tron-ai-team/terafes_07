package com.tronai.ai.pool;

import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.AiModelCatalog;
import com.tronai.ai.gateway.AiProviderRegistry;
import com.tronai.ai.gateway.GatewayProviderId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Guards the pool ordering that was verified against live provider responses on
 * 2026-11-30. Providers that returned 402 (valid key, no credit) must never be
 * seeded into a user-facing pool.
 */
@ExtendWith(MockitoExtension.class)
class AiPoolSeedTest {

    @Mock AiPoolEntryRepository repository;
    @Mock AiProviderRegistry registry;
    @Mock AiModelCatalog catalog;
    @Mock AiCredentialService credentials;

    AiPoolService service;

    @BeforeEach
    void setUp() {
        service = new AiPoolService(repository, registry, catalog, credentials, new AiGatewayProperties());
        lenient().when(catalog.isAllowed(any(), anyString())).thenReturn(true);
        lenient().when(repository.countByPool(anyString())).thenReturn(0L);
    }

    @Test
    void seedsMeasuredLatencyFirstOrderingForEveryPool() {
        when(repository.count()).thenReturn(0L);
        List<AiPoolEntryEntity> saved = new ArrayList<>();
        when(repository.save(any(AiPoolEntryEntity.class))).thenAnswer(invocation -> {
            AiPoolEntryEntity entry = invocation.getArgument(0);
            saved.add(entry);
            return entry;
        });

        service.seedDefaultsIfEmpty();

        assertThat(modelsOf(saved, AiPool.QUICK)).containsExactly(
                "gpt-oss-120b", "openai/gpt-oss-20b", "command-r7b-12-2024", "gemini-flash-lite-latest");
        assertThat(providersOf(saved, AiPool.QUICK)).containsExactly(
                GatewayProviderId.CEREBRAS, GatewayProviderId.GROQ,
                GatewayProviderId.COHERE, GatewayProviderId.GEMINI);
        assertThat(modelsOf(saved, AiPool.BALANCED)).containsExactly(
                "openai/gpt-oss-120b", "meta-llama/llama-3.3-70b-instruct",
                "command-a-03-2025", "gemini-3-flash-preview");
        assertThat(modelsOf(saved, AiPool.DEEP)).containsExactly(
                "deepseek/deepseek-chat-v3.1", "gemini-3-flash-preview",
                "command-a-03-2025", "gpt-oss-120b");
    }

    @Test
    void billingBlockedProvidersAreNeverSeeded() {
        when(repository.count()).thenReturn(0L);
        List<AiPoolEntryEntity> saved = new ArrayList<>();
        when(repository.save(any(AiPoolEntryEntity.class))).thenAnswer(invocation -> {
            AiPoolEntryEntity entry = invocation.getArgument(0);
            saved.add(entry);
            return entry;
        });

        service.seedDefaultsIfEmpty();

        assertThat(saved).extracting(AiPoolEntryEntity::getProvider)
                .doesNotContain(
                        GatewayProviderId.MISTRAL.name(),
                        GatewayProviderId.CLOUDFLARE_WORKERS_AI.name());
    }

    @Test
    void ownerEditsArePreservedOncePoolsExist() {
        when(repository.count()).thenReturn(3L);

        service.seedDefaultsIfEmpty();

        verify(repository, never()).save(any());
    }

    private static List<String> modelsOf(List<AiPoolEntryEntity> entries, AiPool pool) {
        return entries.stream()
                .filter(e -> pool.name().equals(e.getPool()))
                .map(AiPoolEntryEntity::getModelId)
                .toList();
    }

    private static List<GatewayProviderId> providersOf(List<AiPoolEntryEntity> entries, AiPool pool) {
        return entries.stream()
                .filter(e -> pool.name().equals(e.getPool()))
                .map(e -> GatewayProviderId.valueOf(e.getProvider()))
                .toList();
    }
}
