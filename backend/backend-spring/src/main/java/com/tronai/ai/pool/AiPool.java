package com.tronai.ai.pool;

import com.tronai.ai.gateway.AiMode;

/**
 * User-facing experience pools (mission 02). Public clients only ever see these
 * three identifiers plus availability — never provider or model names.
 */
public enum AiPool {

    QUICK("Fast, low-latency answers for everyday chat and voice."),
    BALANCED("Balanced quality for analysis, CV assistance and interviews."),
    DEEP("Highest-quality reasoning for demanding tasks.");

    private final String publicDescription;

    AiPool(String publicDescription) {
        this.publicDescription = publicDescription;
    }

    public String publicDescription() {
        return publicDescription;
    }

    /** Legacy routing mode used for quota, audit and response metadata. */
    public AiMode legacyMode() {
        return switch (this) {
            case QUICK -> AiMode.FAST;
            case BALANCED -> AiMode.SMART;
            case DEEP -> AiMode.ULTRA;
        };
    }

    /** Legacy routing tier for a given pool (used by quotas, audit and result metadata). */
    public static AiPool fromProfile(com.tronai.ai.profile.AiProfile profile) {
        if (profile == null) {
            return BALANCED;
        }
        return switch (profile) {
            case FAST -> QUICK;
            case SMART, QUALITY, CLOUD, AUTO -> BALANCED;
            case ULTRA -> DEEP;
        };
    }

    /**
     * Resolves the public experience name (QUICK / BALANCED / DEEP), or {@code null}
     * when the client did not request one of the public pools.
     */
    public static AiPool fromPublicName(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String clean = value.trim().toUpperCase();
        for (AiPool pool : values()) {
            if (pool.name().equals(clean)) {
                return pool;
            }
        }
        return null;
    }

    public static AiPool fromString(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String clean = value.trim().toUpperCase();
        for (AiPool pool : values()) {
            if (pool.name().equals(clean)) {
                return pool;
            }
        }
        // Tolerate legacy internal mode names from already-deployed clients.
        return switch (clean) {
            case "FAST", "QUICK_MODE" -> QUICK;
            case "SMART", "QUALITY", "CLOUD", "AUTO" -> BALANCED;
            case "ULTRA" -> DEEP;
            default -> throw new IllegalArgumentException(
                    "Unknown AI pool: '" + value + "'. Allowed: QUICK, BALANCED, DEEP");
        };
    }
}
