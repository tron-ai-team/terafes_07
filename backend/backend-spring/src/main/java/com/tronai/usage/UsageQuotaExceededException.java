package com.tronai.usage;

public class UsageQuotaExceededException extends RuntimeException {

    private final int limit;
    private final int remaining;
    private final String errorCode;
    private final String resetAt;

    public UsageQuotaExceededException(String message, int limit, int remaining) {
        this(message, limit, remaining, "QUOTA_EXCEEDED", null);
    }

    public UsageQuotaExceededException(String message, int limit, int remaining, String errorCode, String resetAt) {
        super(message);
        this.limit = limit;
        this.remaining = remaining;
        this.errorCode = errorCode != null ? errorCode : "QUOTA_EXCEEDED";
        this.resetAt = resetAt;
    }

    public int getLimit() {
        return limit;
    }

    public int getRemaining() {
        return remaining;
    }

    public String getErrorCode() {
        return errorCode;
    }

    public String getResetAt() {
        return resetAt;
    }
}
