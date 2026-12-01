package com.tronai.interview;

import com.tronai.usage.RateLimitExceededException;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class InterviewRateLimitGuardTest {

    private static final long MINUTE = 60_000L;

    @Test
    void turnBurstOverLimitIsRejectedForTheSameUser() {
        InterviewRateLimitGuard guard = new InterviewRateLimitGuard(3, 10, Clock.fixed(
                Instant.ofEpochMilli(MINUTE * 10), ZoneOffset.UTC));
        guard.checkTurn(1L);
        guard.checkTurn(1L);
        guard.checkTurn(1L);

        assertThatThrownBy(() -> guard.checkTurn(1L))
                .isInstanceOf(RateLimitExceededException.class)
                .hasMessageContaining("Too many interview requests");
    }

    @Test
    void startBurstUsesTheStricterStartLimit() {
        InterviewRateLimitGuard guard = new InterviewRateLimitGuard(60, 2, Clock.fixed(
                Instant.ofEpochMilli(MINUTE * 10), ZoneOffset.UTC));
        guard.checkStart(5L);
        guard.checkStart(5L);

        assertThatThrownBy(() -> guard.checkStart(5L))
                .isInstanceOf(RateLimitExceededException.class);
    }

    @Test
    void limitsAreIsolatedPerUser() {
        InterviewRateLimitGuard guard = new InterviewRateLimitGuard(1, 1, Clock.fixed(
                Instant.ofEpochMilli(MINUTE * 10), ZoneOffset.UTC));
        guard.checkTurn(7L);
        // The second call already exceeded this user's total of 1.
        assertThatThrownBy(() -> guard.checkStart(7L))
                .isInstanceOf(RateLimitExceededException.class);

        // A different authenticated user still has a fresh window.
        assertThatCode(() -> guard.checkTurn(8L)).doesNotThrowAnyException();
    }

    @Test
    void windowResetsOnTheNextMinute() {
        MutableClock clock = new MutableClock(Instant.ofEpochMilli(MINUTE * 10));
        InterviewRateLimitGuard guard = new InterviewRateLimitGuard(1, 1, clock);
        guard.checkTurn(3L);
        clock.advance(MINUTE);

        assertThatCode(() -> guard.checkTurn(3L)).doesNotThrowAnyException();
    }

    @Test
    void nullUserIsNeverLimited() {
        InterviewRateLimitGuard guard = new InterviewRateLimitGuard(1, 1, Clock.systemUTC());

        assertThatCode(() -> guard.checkTurn(null)).doesNotThrowAnyException();
    }

    private static final class MutableClock extends Clock {
        private Instant now;

        private MutableClock(Instant now) {
            this.now = now;
        }

        void advance(long millis) {
            now = now.plusMillis(millis);
        }

        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
