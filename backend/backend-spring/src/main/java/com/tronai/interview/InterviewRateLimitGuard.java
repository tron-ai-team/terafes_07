package com.tronai.interview;

import com.tronai.usage.RateLimitExceededException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Burst protection for AI-backed interview calls.
 *
 * <p>Daily quota (see {@code UsagePolicyService}) limits how many interviews a user may
 * start; this guard additionally limits request bursts per authenticated user so one
 * client cannot hammer the answer or voice endpoints and multiply provider spend.
 * Fixed one-minute windows keep the implementation dependency-free; multi-instance
 * deployments should also keep a reverse-proxy rate limit.</p>
 */
@Service
public class InterviewRateLimitGuard {

    private final int requestsPerMinute;
    private final int startsPerMinute;
    private final Clock clock;
    private final ConcurrentHashMap<Long, Window> windows = new ConcurrentHashMap<>();

    @Autowired
    public InterviewRateLimitGuard(
            @Value("${tron.interview.rate-limit.requests-per-minute:60}") int requestsPerMinute,
            @Value("${tron.interview.rate-limit.starts-per-minute:10}") int startsPerMinute) {
        this(requestsPerMinute, startsPerMinute, Clock.systemUTC());
    }

    InterviewRateLimitGuard(int requestsPerMinute, int startsPerMinute, Clock clock) {
        this.requestsPerMinute = Math.max(1, requestsPerMinute);
        this.startsPerMinute = Math.max(1, startsPerMinute);
        this.clock = clock;
    }

    public void checkStart(Long userId) {
        check(userId, true);
    }

    public void checkTurn(Long userId) {
        check(userId, false);
    }

    private void check(Long userId, boolean start) {
        if (userId == null) {
            return;
        }
        long minute = clock.millis() / 60_000L;
        Window window = windows.computeIfAbsent(userId, ignored -> new Window());
        synchronized (window) {
            if (window.minute != minute) {
                window.minute = minute;
                window.total.set(0);
                window.starts.set(0);
            }
            int nextTotal = window.total.incrementAndGet();
            int nextStarts = start ? window.starts.incrementAndGet() : window.starts.get();
            if (nextTotal > requestsPerMinute || nextStarts > startsPerMinute) {
                throw new RateLimitExceededException(
                        "Too many interview requests. Please wait a moment and try again.",
                        60 - (clock.millis() % 60_000L) / 1000L);
            }
        }
        // Bounded memory: opportunistic cleanup of idle users.
        if (windows.size() > 10_000) {
            windows.entrySet().removeIf(entry -> entry.getValue().minute < minute - 5);
        }
    }

    private static final class Window {
        private long minute = -1;
        private final AtomicInteger total = new AtomicInteger();
        private final AtomicInteger starts = new AtomicInteger();
    }
}
