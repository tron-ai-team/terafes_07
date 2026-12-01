package com.tronai.usage;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("test")
class UsagePolicyServiceTest {

    @Autowired UsagePolicyService usage;
    @Autowired AiUsageLedgerRepository ledger;
    @Autowired GuestSessionRepository guests;
    @Autowired AiUsagePolicyRepository policies;

    @BeforeEach
    void clean() {
        ledger.deleteAll();
        guests.deleteAll();
        policies.deleteAll();
        // This class exercises the provisional production default (3/day); the shared
        // test profile uses a higher cap so endpoint suites are not quota-blocked.
        var policy = usage.policy();
        policy.setInterviewDailyLimit(3);
        policies.save(policy);
    }

    @AfterEach
    void restoreProfileDefaults() {
        policies.deleteAll();
    }

    @Test
    void interviewQuotaAllowsThreeSessionsThenDeniesFourth() {
        Long userId = 77L;
        assertThat(usage.consumeInterviewSession(userId).remaining()).isEqualTo(2);
        assertThat(usage.consumeInterviewSession(userId).remaining()).isEqualTo(1);
        assertThat(usage.consumeInterviewSession(userId).remaining()).isZero();

        assertThatThrownBy(() -> usage.consumeInterviewSession(userId))
                .isInstanceOf(UsageQuotaExceededException.class)
                .hasMessageContaining("interview limit");
        assertThat(usage.interviewSnapshot(userId).used()).isEqualTo(3);
    }

    @Test
    void interviewQuotaIsIsolatedPerUser() {
        assertThat(usage.consumeInterviewSession(1L).remaining()).isEqualTo(2);
        assertThat(usage.interviewSnapshot(2L).used()).isZero();
    }

    @Test
    void interviewResetUsesThePolicyTimezoneAndPreservesTheUsageDay() {
        var policy = usage.policy();
        policy.setQuotaTimezone("Pacific/Auckland");
        policies.save(policy);

        var snapshot = usage.interviewSnapshot(42L);
        var zone = ZoneId.of("Pacific/Auckland");
        var day = LocalDate.parse(snapshot.resetAt());
        assertThat(snapshot.timezone()).isEqualTo(zone.getId());
        assertThat(OffsetDateTime.parse(snapshot.resetsAt()))
                .isEqualTo(day.plusDays(1).atStartOfDay(zone).toOffsetDateTime());
        assertThat(snapshot.remaining()).isEqualTo(snapshot.limit());
    }

    @Test
    void guestTrialAllowsFiveThenSignInRequired() {
        String guestId = usage.createGuest();

        for (int i = 0; i < 5; i++) {
            UsagePolicyService.QuotaSnapshot snapshot = usage.consumeGuestChat(guestId);
            assertThat(snapshot.remaining()).isEqualTo(4 - i);
        }

        assertThatThrownBy(() -> usage.consumeGuestChat(guestId))
                .isInstanceOf(UsageQuotaExceededException.class)
                .hasMessageContaining("Sign in");
    }

    @Test
    void guestRefundDoesNotGrantExtraFreeRequests() {
        String guestId = usage.createGuest();
        usage.consumeGuestChat(guestId);
        usage.refundGuest(guestId);
        assertThat(usage.guestSnapshot(guestId).used()).isZero();
        assertThat(usage.guestSnapshot(guestId).remaining()).isEqualTo(5);
    }

    @Test
    void adminResetClearsTodaysInterviewUsage() {
        usage.consumeInterviewSession(5L);
        assertThat(usage.interviewSnapshot(5L).used()).isEqualTo(1);

        assertThat(usage.resetUserFeature(5L, UsagePolicyService.FEATURE_INTERVIEW)).isEqualTo(1);
        assertThat(usage.interviewSnapshot(5L).used()).isZero();
    }
}
