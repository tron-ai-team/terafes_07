package com.tronai.interview;

import com.tronai.ai.pool.AiPool;
import com.tronai.interview.engine.InterviewDifficultyMode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class InterviewDifficultyModeTest {

    @Test
    @DisplayName("Official modes route FRIENDLY→QUICK, PROFESSIONAL→BALANCED, BOSS_BATTLE→DEEP")
    void modesOwnTheirPools() {
        assertThat(InterviewDifficultyMode.FRIENDLY.pool()).isEqualTo(AiPool.QUICK);
        assertThat(InterviewDifficultyMode.PROFESSIONAL.pool()).isEqualTo(AiPool.BALANCED);
        assertThat(InterviewDifficultyMode.BOSS_BATTLE.pool()).isEqualTo(AiPool.DEEP);
    }

    @Test
    @DisplayName("Legacy difficulty values map to the three official modes")
    void legacyValuesAreCanonicalized() {
        assertThat(InterviewDifficultyMode.parse("beginner")).isEqualTo(InterviewDifficultyMode.FRIENDLY);
        assertThat(InterviewDifficultyMode.parse("INTERMEDIATE")).isEqualTo(InterviewDifficultyMode.PROFESSIONAL);
        assertThat(InterviewDifficultyMode.parse("advanced")).isEqualTo(InterviewDifficultyMode.BOSS_BATTLE);
        assertThat(InterviewDifficultyMode.parse("Boss Battle")).isEqualTo(InterviewDifficultyMode.BOSS_BATTLE);
        assertThat(InterviewDifficultyMode.parse(null)).isEqualTo(InterviewDifficultyMode.PROFESSIONAL);
    }

    @Test
    @DisplayName("Unknown difficulty is rejected for new requests but tolerated for stored values")
    void unknownDifficultyHandling() {
        assertThatThrownBy(() -> InterviewDifficultyMode.parse("nightmare"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("FRIENDLY, PROFESSIONAL, BOSS_BATTLE");
        assertThat(InterviewDifficultyMode.isSupported("nightmare")).isFalse();
        assertThat(InterviewDifficultyMode.fromStored("nightmare")).isEqualTo(InterviewDifficultyMode.PROFESSIONAL);
    }

    @Test
    @DisplayName("Each mode has a distinct persona and follow-up depth")
    void personasDiffer() {
        String friendlyJa = InterviewDifficultyMode.FRIENDLY.personaInstruction(true);
        String bossJa = InterviewDifficultyMode.BOSS_BATTLE.personaInstruction(true);
        assertThat(friendlyJa).contains("ヒント");
        assertThat(bossJa).contains("矛盾");
        assertThat(friendlyJa).isNotEqualTo(bossJa);
        assertThat(InterviewDifficultyMode.FRIENDLY.maxFollowUpsPerTopic())
                .isLessThan(InterviewDifficultyMode.BOSS_BATTLE.maxFollowUpsPerTopic());
    }
}
