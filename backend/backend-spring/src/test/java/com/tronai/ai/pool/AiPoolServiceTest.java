package com.tronai.ai.pool;

import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.AiModelCatalog;
import com.tronai.ai.gateway.AiProviderRegistry;
import com.tronai.ai.gateway.GatewayProviderId;
import com.tronai.ai.gateway.provider.GatewayProvider;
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
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AiPoolServiceTest {

    @Mock AiPoolEntryRepository repository;
    @Mock AiProviderRegistry registry;
    @Mock AiModelCatalog catalog;
    @Mock AiCredentialService credentials;
    @Mock GatewayProvider provider;

    AiPoolService service;

    @BeforeEach
    void setUp() {
        service = new AiPoolService(repository, registry, catalog, credentials, new AiGatewayProperties());
        lenient().when(registry.find(any())).thenReturn(Optional.of(provider));
        lenient().when(provider.isConfigured()).thenReturn(true);
        lenient().when(catalog.isAllowed(any(), anyString())).thenReturn(true);
    }

    @Test
    void routesPreserveOwnerOrderAndSkipDisabled() {
        when(repository.findByPoolOrderByPositionAsc("BALANCED")).thenReturn(List.of(
                entry(1L, AiPool.BALANCED, 0, GatewayProviderId.GROQ, "openai/gpt-oss-120b", true),
                entry(2L, AiPool.BALANCED, 1, GatewayProviderId.OPENROUTER, "meta-llama/llama-3.3-70b-instruct", false),
                entry(3L, AiPool.BALANCED, 2, GatewayProviderId.MISTRAL, "mistral-small-latest", true)));

        List<AiPoolService.PoolRoute> routes = service.routes(AiPool.BALANCED, true);

        assertThat(routes).extracting(AiPoolService.PoolRoute::provider)
                .containsExactly(GatewayProviderId.GROQ, GatewayProviderId.MISTRAL);
        assertThat(routes).extracting(AiPoolService.PoolRoute::entryId).containsExactly(1L, 3L);
    }

    @Test
    void localOnlyRequestExcludesCloudEntries() {
        when(repository.findByPoolOrderByPositionAsc("QUICK")).thenReturn(List.of(
                entry(1L, AiPool.QUICK, 0, GatewayProviderId.GROQ, "openai/gpt-oss-20b", true)));

        assertThat(service.routes(AiPool.QUICK, false)).isEmpty();
    }

    @Test
    void unavailableWhenProviderHasNoCredential() {
        when(provider.isConfigured()).thenReturn(false);
        when(repository.findByPoolOrderByPositionAsc("DEEP")).thenReturn(List.of(
                entry(1L, AiPool.DEEP, 0, GatewayProviderId.GEMINI, "gemini-2.5-pro", true)));

        assertThat(service.isPoolAvailable(AiPool.DEEP)).isFalse();
    }

    @Test
    void reorderRejectsIncompleteList() {
        when(repository.findByPoolOrderByPositionAsc("QUICK")).thenReturn(List.of(
                entry(1L, AiPool.QUICK, 0, GatewayProviderId.GROQ, "openai/gpt-oss-20b", true),
                entry(2L, AiPool.QUICK, 1, GatewayProviderId.MISTRAL, "mistral-small-latest", true)));

        assertThatThrownBy(() -> service.reorder(AiPool.QUICK, List.of(1L)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private AiPoolEntryEntity entry(
            Long id, AiPool pool, int position, GatewayProviderId providerId, String model, boolean enabled) {
        return AiPoolEntryEntity.builder()
                .id(id)
                .pool(pool.name())
                .position(position)
                .provider(providerId.name())
                .modelId(model)
                .enabled(enabled)
                .timeoutSeconds(60)
                .cooldownSeconds(60)
                .build();
    }
}
