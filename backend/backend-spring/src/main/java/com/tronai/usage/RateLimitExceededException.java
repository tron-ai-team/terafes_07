package com.tronai.usage;

/**
 * Raised when an authenticated principal exceeds a short-window request rate limit.
 * Distinct from daily quota: this protects the service from bursty or scripted abuse.
 */
public class RateLimitExceededException extends RuntimeException {

    private final long retryAfterSeconds;

    public RateLimitExceededException(String message, long retryAfterSeconds) {
        super(message);
        this.retryAfterSeconds = Math.max(1, retryAfterSeconds);
    }

    public long getRetryAfterSeconds() {
        return retryAfterSeconds;
    }
}
