package com.tronai.usage;

public class UsageQuotaExceededException extends RuntimeException {

    private final int limit;
    private final int remaining;

    public UsageQuotaExceededException(String message, int limit, int remaining) {
        super(message);
        this.limit = limit;
        this.remaining = remaining;
    }

    public int getLimit() {
        return limit;
    }

    public int getRemaining() {
        return remaining;
    }
}
