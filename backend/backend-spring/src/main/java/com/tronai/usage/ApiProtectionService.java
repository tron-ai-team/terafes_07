package com.tronai.usage;

import org.springframework.stereotype.Service;

import java.time.Clock;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * In-memory burst, concurrency, and auth-attempt protection backed by live policy limits.
 * Uses bounded windows so shared NAT networks are never permanently blocked.
 */
@Service
public class ApiProtectionService {

    public static final int MAX_CHAT_INPUT_CHARS = 8000;
    public static final int MAX_AUDIO_DURATION_SECONDS = 120;
    public static final int MAX_CV_UPLOAD_BYTES = 10 * 1024 * 1024;
    public static final int AUTH_FAIL_LIMIT = 5;
    public static final long AUTH_FAIL_WINDOW_SECONDS = 15 * 60L;
    public static final int GUEST_CREATE_LIMIT_PER_WINDOW = 10;

    private final UsagePolicyService usagePolicy;
    private final Clock clock;

    private final ConcurrentHashMap<String, AtomicInteger> activeAiByPrincipal = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, MinuteWindow> chatWindows = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, MinuteWindow> apiWindows = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, WindowCounter> authFailWindows = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, WindowCounter> guestCreateWindows = new ConcurrentHashMap<>();

    @org.springframework.beans.factory.annotation.Autowired
    public ApiProtectionService(UsagePolicyService usagePolicy) {
        this(usagePolicy, Clock.systemUTC());
    }

    ApiProtectionService(UsagePolicyService usagePolicy, Clock clock) {
        this.usagePolicy = usagePolicy;
        this.clock = clock;
    }

    public ConcurrencyPermit acquireAiConcurrency(String principalKey) {
        AiUsagePolicyEntity policy = usagePolicy.policy();
        int maxConcurrent = Math.max(1, policy.getMaxConcurrentAiPerUser());
        AtomicInteger counter = activeAiByPrincipal.computeIfAbsent(principalKey, ignored -> new AtomicInteger(0));
        while (true) {
            int current = counter.get();
            if (current >= maxConcurrent) {
                throw new RateLimitExceededException(
                        "Another AI request is currently in progress. Please wait for it to finish.",
                        3L);
            }
            if (counter.compareAndSet(current, current + 1)) {
                return () -> {
                    int remaining = counter.decrementAndGet();
                    if (remaining <= 0) {
                        activeAiByPrincipal.remove(principalKey, counter);
                    }
                };
            }
        }
    }

    public void checkChatRateLimit(String principalKey) {
        AiUsagePolicyEntity policy = usagePolicy.policy();
        int limit = Math.max(1, policy.getRateLimitChatPerMinute());
        checkMinuteWindow(chatWindows, principalKey, limit,
                "Too many chat messages sent in a short time. Please wait a moment.");
    }

    public void checkApiRateLimit(String principalKey) {
        AiUsagePolicyEntity policy = usagePolicy.policy();
        int limit = Math.max(1, policy.getRateLimitApiPerMinute());
        checkMinuteWindow(apiWindows, principalKey, limit,
                "Too many API requests. Please slow down and try again shortly.");
    }

    public void checkAuthFailureAllowed(String key) {
        long nowSec = clock.millis() / 1000L;
        WindowCounter counter = authFailWindows.get(key);
        if (counter == null) {
            return;
        }
        synchronized (counter) {
            if (nowSec - counter.windowStartSec >= AUTH_FAIL_WINDOW_SECONDS) {
                authFailWindows.remove(key, counter);
                return;
            }
            if (counter.count >= AUTH_FAIL_LIMIT) {
                long retryAfter = Math.max(1L, AUTH_FAIL_WINDOW_SECONDS - (nowSec - counter.windowStartSec));
                throw new RateLimitExceededException(
                        "Too many failed login attempts. Please try again later.",
                        retryAfter);
            }
        }
    }

    public void recordAuthFailure(String key) {
        long nowSec = clock.millis() / 1000L;
        WindowCounter counter = authFailWindows.computeIfAbsent(key, ignored -> new WindowCounter(nowSec));
        synchronized (counter) {
            if (nowSec - counter.windowStartSec >= AUTH_FAIL_WINDOW_SECONDS) {
                counter.windowStartSec = nowSec;
                counter.count = 1;
            } else {
                counter.count++;
            }
        }
        if (authFailWindows.size() > 10_000) {
            authFailWindows.entrySet().removeIf(e -> nowSec - e.getValue().windowStartSec >= AUTH_FAIL_WINDOW_SECONDS);
        }
    }

    public void clearAuthFailures(String key) {
        authFailWindows.remove(key);
    }

    public void checkGuestCreationAllowed(String clientIp) {
        String key = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp;
        long nowSec = clock.millis() / 1000L;
        WindowCounter counter = guestCreateWindows.computeIfAbsent(key, ignored -> new WindowCounter(nowSec));
        synchronized (counter) {
            if (nowSec - counter.windowStartSec >= AUTH_FAIL_WINDOW_SECONDS) {
                counter.windowStartSec = nowSec;
                counter.count = 1;
            } else {
                counter.count++;
                if (counter.count > GUEST_CREATE_LIMIT_PER_WINDOW) {
                    long retryAfter = Math.max(1L, AUTH_FAIL_WINDOW_SECONDS - (nowSec - counter.windowStartSec));
                    throw new RateLimitExceededException(
                            "Too many guest sessions created from this network. Please sign in or try again later.",
                            retryAfter);
                }
            }
        }
        if (guestCreateWindows.size() > 10_000) {
            guestCreateWindows.entrySet().removeIf(e -> nowSec - e.getValue().windowStartSec >= AUTH_FAIL_WINDOW_SECONDS);
        }
    }

    private void checkMinuteWindow(
            ConcurrentHashMap<String, MinuteWindow> store,
            String key,
            int limit,
            String message) {
        long minute = clock.millis() / 60_000L;
        MinuteWindow window = store.computeIfAbsent(key, ignored -> new MinuteWindow());
        synchronized (window) {
            if (window.minute != minute) {
                window.minute = minute;
                window.count.set(0);
            }
            if (window.count.incrementAndGet() > limit) {
                long retryAfter = Math.max(1L, 60L - ((clock.millis() % 60_000L) / 1000L));
                throw new RateLimitExceededException(message, retryAfter);
            }
        }
        if (store.size() > 10_000) {
            store.entrySet().removeIf(e -> e.getValue().minute < minute - 5);
        }
    }

    @FunctionalInterface
    public interface ConcurrencyPermit extends AutoCloseable {
        @Override
        void close();
    }

    private static final class MinuteWindow {
        private long minute = -1;
        private final AtomicInteger count = new AtomicInteger();
    }

    private static final class WindowCounter {
        private long windowStartSec;
        private int count;

        private WindowCounter(long windowStartSec) {
            this.windowStartSec = windowStartSec;
        }
    }
}
