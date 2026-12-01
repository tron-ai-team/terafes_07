package com.tronai.ai.pool;

import com.tronai.ai.profile.AiProfile;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Public UI sends QUICK / BALANCED / DEEP. Each must resolve to its own pool and
 * to the legacy routing tier used for temperature, token budget and audit.
 */
class AiPoolPublicAliasTest {

    @Test
    void quickSelectsQuickPoolAndFastTier() {
        assertThat(AiPool.fromPublicName("QUICK")).isEqualTo(AiPool.QUICK);
        assertThat(AiProfile.fromString("QUICK")).isEqualTo(AiProfile.FAST);
        assertThat(AiPool.QUICK.legacyMode()).isEqualTo(com.tronai.ai.gateway.AiMode.FAST);
    }

    @Test
    void balancedSelectsBalancedPoolAndSmartTier() {
        assertThat(AiPool.fromPublicName("balanced")).isEqualTo(AiPool.BALANCED);
        assertThat(AiProfile.fromString("BALANCED")).isEqualTo(AiProfile.SMART);
        assertThat(AiPool.BALANCED.legacyMode()).isEqualTo(com.tronai.ai.gateway.AiMode.SMART);
    }

    @Test
    void deepSelectsDeepPoolAndUltraTier() {
        assertThat(AiPool.fromPublicName("DEEP")).isEqualTo(AiPool.DEEP);
        assertThat(AiProfile.fromString("DEEP")).isEqualTo(AiProfile.ULTRA);
        assertThat(AiPool.DEEP.legacyMode()).isEqualTo(com.tronai.ai.gateway.AiMode.ULTRA);
    }

    @Test
    void legacyValuesDoNotClaimAPublicPool() {
        assertThat(AiPool.fromPublicName("SMART")).isNull();
        assertThat(AiPool.fromPublicName(null)).isNull();
        assertThat(AiProfile.fromString("FAST")).isEqualTo(AiProfile.FAST);
    }
}
