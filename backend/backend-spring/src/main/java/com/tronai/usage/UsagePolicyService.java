package com.tronai.usage;

import com.tronai.ai.pool.AiPool;
import com.tronai.user.User;
import com.tronai.user.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Authoritative quota and credit enforcement. The client never decides remaining quota:
 * every consume is an atomic conditional SQL update inside a transaction.
 */
@Service
public class UsagePolicyService {

    public static final String FEATURE_CHAT = "CHAT";
    public static final String FEATURE_CHAT_CREDITS = "CHAT_CREDITS";
    public static final String FEATURE_DEEP_CHAT = "DEEP_CHAT";
    public static final String FEATURE_VOICE = "VOICE";
    public static final String FEATURE_INTERVIEW = "INTERVIEW";
    public static final String FEATURE_CV_AI = "CV_AI";
    public static final String FEATURE_PDF_EXPORT = "PDF_EXPORT";
    public static final String FEATURE_WEB_SEARCH = "WEB_SEARCH";

    private static final String PRINCIPAL_USER = "USER";
    private static final String PRINCIPAL_GUEST = "GUEST";

    public record QuotaSnapshot(int limit, int used, int remaining, String resetAt, boolean unlimited,
                                String resetsAt, String timezone) {
        public QuotaSnapshot(int limit, int used, int remaining, String resetAt, boolean unlimited) {
            this(limit, used, remaining, resetAt, unlimited, resetAt, "");
        }
    }

    public record UsageReservation(
            Long idempotencyId,
            boolean duplicateHit,
            boolean unlimited,
            Long userId,
            String feature,
            LocalDate day,
            int featureAmount,
            int creditsAmount,
            boolean deepConsumed,
            boolean webSearchReserved,
            int webSearchCreditAmount,
            QuotaSnapshot snapshot) {
        public static UsageReservation unlimited(Long userId, String feature, LocalDate day, QuotaSnapshot snapshot) {
            return new UsageReservation(null, false, true, userId, feature, day, 0, 0, false, false, 0, snapshot);
        }

        public static UsageReservation duplicate(Long userId, String feature, LocalDate day, QuotaSnapshot snapshot) {
            return new UsageReservation(null, true, false, userId, feature, day, 0, 0, false, false, 0, snapshot);
        }
    }

    private final AiUsagePolicyRepository policies;
    private final AiUsageLedgerRepository ledger;
    private final GuestSessionRepository guests;
    private final UsagePolicyProperties defaults;
    private final AiUserUsageOverrideRepository overrides;
    private final AiUsageIdempotencyRepository idempotencies;
    private final UserRepository users;

    @Autowired
    public UsagePolicyService(
            AiUsagePolicyRepository policies,
            AiUsageLedgerRepository ledger,
            GuestSessionRepository guests,
            UsagePolicyProperties defaults,
            AiUserUsageOverrideRepository overrides,
            AiUsageIdempotencyRepository idempotencies,
            UserRepository users) {
        this.policies = policies;
        this.ledger = ledger;
        this.guests = guests;
        this.defaults = defaults;
        this.overrides = overrides;
        this.idempotencies = idempotencies;
        this.users = users;
    }

    @Transactional
    public AiUsagePolicyEntity policy() {
        return policies.findByPolicyKey(AiUsagePolicyEntity.DEFAULT_KEY)
                .orElseGet(() -> policies.save(AiUsagePolicyEntity.builder()
                        .policyKey(AiUsagePolicyEntity.DEFAULT_KEY)
                        .guestChatLimit(defaults.getGuestChatLimit())
                        .guestResetScope(defaults.getGuestResetScope())
                        .registeredChatDailyLimit(defaults.getRegisteredChatDailyLimit())
                        .registeredChatDailyCredits(defaults.getRegisteredChatDailyCredits())
                        .deepChatDailyLimit(defaults.getDeepChatDailyLimit())
                        .voiceDailyLimit(defaults.getVoiceDailyLimit())
                        .interviewDailyLimit(defaults.getInterviewDailyLimit())
                        .interviewMaxQuestions(defaults.getInterviewMaxQuestions())
                        .cvAiDailyLimit(defaults.getCvAiDailyLimit())
                        .pdfExportDailyLimit(defaults.getPdfExportDailyLimit())
                        .webSearchDailyLimit(defaults.getWebSearchDailyLimit())
                        .creditCostQuick(defaults.getCreditCostQuick())
                        .creditCostBalanced(defaults.getCreditCostBalanced())
                        .creditCostDeep(defaults.getCreditCostDeep())
                        .creditCostWebSearch(defaults.getCreditCostWebSearch())
                        .rateLimitChatPerMinute(defaults.getRateLimitChatPerMinute())
                        .rateLimitApiPerMinute(defaults.getRateLimitApiPerMinute())
                        .maxConcurrentAiPerUser(defaults.getMaxConcurrentAiPerUser())
                        .aiEmergencyShutdown(defaults.isAiEmergencyShutdown())
                        .quotaTimezone(defaults.getQuotaTimezone())
                        .guestChatEnabled(defaults.isGuestChatEnabled())
                        .build()));
    }

    @Transactional(readOnly = true)
    public LocalDate today(AiUsagePolicyEntity policy) {
        return LocalDate.now(quotaZone(policy));
    }

    public ZoneId quotaZone(AiUsagePolicyEntity policy) {
        try {
            return ZoneId.of(policy.getQuotaTimezone());
        } catch (RuntimeException ex) {
            return ZoneId.of("Asia/Tokyo");
        }
    }

    public String nextResetIso(AiUsagePolicyEntity policy) {
        ZoneId zone = quotaZone(policy);
        LocalDate day = LocalDate.now(zone);
        return day.plusDays(1).atStartOfDay(zone).toOffsetDateTime().toString();
    }

    // ------------------------------------------------------------------ guests

    @Transactional
    public String createGuest() {
        String guestId = UUID.randomUUID().toString();
        guests.save(GuestSessionEntity.builder().guestId(guestId).build());
        return guestId;
    }

    public boolean guestExists(String guestId) {
        return guestId != null && guests.findByGuestId(guestId).isPresent();
    }

    @Transactional(propagation = Propagation.REQUIRED)
    public QuotaSnapshot consumeGuestChat(String guestId) {
        AiUsagePolicyEntity policy = policy();
        if (policy.isAiEmergencyShutdown()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "AI services are temporarily paused for maintenance.");
        }
        if (!policy.isGuestChatEnabled()) {
            throw new UsageQuotaExceededException(
                    "Guest chat is currently unavailable. Please sign in to continue.",
                    0, 0, "GUEST_CHAT_DISABLED", nextResetIso(policy));
        }
        int limit = Math.max(0, policy.getGuestChatLimit());
        int updated = guests.consumeOne(guestId, limit, Instant.now());
        if (updated == 0) {
            GuestSessionEntity session = guests.findByGuestId(guestId).orElse(null);
            int used = session != null ? session.getRequestsUsed() : limit;
            throw new UsageQuotaExceededException(
                    "You have used all free guest messages. Sign in to keep chatting.",
                    limit,
                    Math.max(0, limit - used),
                    "GUEST_QUOTA_EXCEEDED",
                    "");
        }
        GuestSessionEntity session = guests.findByGuestId(guestId).orElseThrow();
        return new QuotaSnapshot(limit, session.getRequestsUsed(),
                Math.max(0, limit - session.getRequestsUsed()), "", false);
    }

    @Transactional
    public QuotaSnapshot guestSnapshot(String guestId) {
        AiUsagePolicyEntity policy = policy();
        int limit = Math.max(0, policy.getGuestChatLimit());
        int used = guests.findByGuestId(guestId).map(GuestSessionEntity::getRequestsUsed).orElse(0);
        return new QuotaSnapshot(limit, used, Math.max(0, limit - used), "", false);
    }

    @Transactional
    public void refundGuest(String guestId) {
        guests.findByGuestId(guestId).ifPresent(session -> {
            if (session.getRequestsUsed() > 0) {
                session.setRequestsUsed(session.getRequestsUsed() - 1);
                guests.save(session);
            }
        });
    }

    // ------------------------------------------------------------------ users & reservations

    @Transactional
    public UsageReservation reserveChat(
            Long userId,
            AiPool pool,
            boolean webSearchRequested,
            String idempotencyKey) {
        AiUsagePolicyEntity policy = policy();
        assertAiAvailable(policy);
        AiUserUsageOverrideEntity override = overrides.findByUserId(userId).orElse(null);
        assertNotRestricted(override);

        LocalDate day = today(policy);
        String resetAt = nextResetIso(policy);
        if (isUnlimited(userId, override)) {
            return UsageReservation.unlimited(userId, FEATURE_CHAT, day,
                    new QuotaSnapshot(0, 0, 0, resetAt, true, resetAt, quotaZone(policy).getId()));
        }

        String normalizedKey = normalizeKey(idempotencyKey);
        if (normalizedKey != null) {
            Optional<AiUsageIdempotencyEntity> existing = idempotencies
                    .findByPrincipalTypeAndPrincipalIdAndFeatureAndIdempotencyKey(
                            PRINCIPAL_USER, String.valueOf(userId), FEATURE_CHAT, normalizedKey);
            if (existing.isPresent() && !AiUsageIdempotencyEntity.STATUS_RELEASED.equals(existing.get().getStatus())) {
                return UsageReservation.duplicate(userId, FEATURE_CHAT, day,
                        featureSnapshot(userId, FEATURE_CHAT, policy, override));
            }
        }

        int chatLimit = resolveLimit(policy.getRegisteredChatDailyLimit(),
                override != null ? override.getChatDailyLimit() : null);
        int creditLimit = resolveLimit(policy.getRegisteredChatDailyCredits(),
                override != null ? override.getChatDailyCredits() : null);
        int deepLimit = resolveLimit(policy.getDeepChatDailyLimit(),
                override != null ? override.getDeepChatDailyLimit() : null);
        int webSearchLimit = resolveLimit(policy.getWebSearchDailyLimit(),
                override != null ? override.getWebSearchDailyLimit() : null);

        int baseCredits = creditCostForPool(policy, pool);
        int searchCredits = webSearchRequested ? Math.max(0, policy.getCreditCostWebSearch()) : 0;
        int totalCredits = baseCredits + searchCredits;

        // 1. Reserve chat message slot
        QuotaSnapshot chatSnap = null;
        if (chatLimit > 0) {
            chatSnap = consume(userId, FEATURE_CHAT, chatLimit, 1, day, resetAt,
                    "Daily AI chat limit reached (" + chatLimit + "/day). Resets at 00:00 JST.",
                    "CHAT_QUOTA_EXCEEDED");
        }

        // 2. Reserve DEEP request slot if applicable
        boolean deepConsumed = false;
        if (pool == AiPool.DEEP && deepLimit > 0) {
            try {
                consume(userId, FEATURE_DEEP_CHAT, deepLimit, 1, day, resetAt,
                        "Daily Deep AI limit reached (" + deepLimit + "/day). Try Quick or Balanced mode.",
                        "DEEP_QUOTA_EXCEEDED");
                deepConsumed = true;
            } catch (UsageQuotaExceededException ex) {
                if (chatLimit > 0) {
                    ledger.decrementBy(PRINCIPAL_USER, String.valueOf(userId), FEATURE_CHAT, day, 1, Instant.now());
                }
                throw ex;
            }
        }

        // 3. Reserve WEB_SEARCH slot if requested
        boolean searchConsumed = false;
        if (webSearchRequested && webSearchLimit > 0) {
            try {
                consume(userId, FEATURE_WEB_SEARCH, webSearchLimit, 1, day, resetAt,
                        "Daily Web Search limit reached (" + webSearchLimit + "/day).",
                        "WEB_SEARCH_QUOTA_EXCEEDED");
                searchConsumed = true;
            } catch (UsageQuotaExceededException ex) {
                if (deepConsumed) {
                    ledger.decrementBy(PRINCIPAL_USER, String.valueOf(userId), FEATURE_DEEP_CHAT, day, 1, Instant.now());
                }
                if (chatLimit > 0) {
                    ledger.decrementBy(PRINCIPAL_USER, String.valueOf(userId), FEATURE_CHAT, day, 1, Instant.now());
                }
                throw ex;
            }
        }

        // 4. Reserve chat credits atomically
        if (creditLimit > 0 && totalCredits > 0) {
            try {
                consume(userId, FEATURE_CHAT_CREDITS, creditLimit, totalCredits, day, resetAt,
                        "Insufficient daily AI credits (need " + totalCredits + "). Resets at 00:00 JST.",
                        "CREDITS_EXCEEDED");
            } catch (UsageQuotaExceededException ex) {
                if (searchConsumed) {
                    ledger.decrementBy(PRINCIPAL_USER, String.valueOf(userId), FEATURE_WEB_SEARCH, day, 1, Instant.now());
                }
                if (deepConsumed) {
                    ledger.decrementBy(PRINCIPAL_USER, String.valueOf(userId), FEATURE_DEEP_CHAT, day, 1, Instant.now());
                }
                if (chatLimit > 0) {
                    ledger.decrementBy(PRINCIPAL_USER, String.valueOf(userId), FEATURE_CHAT, day, 1, Instant.now());
                }
                throw ex;
            }
        }

        Long idemId = recordIdempotency(userId, FEATURE_CHAT, normalizedKey, day, 1, totalCredits);
        if (chatSnap == null) {
            chatSnap = new QuotaSnapshot(0, 0, 0, resetAt, true, resetAt, quotaZone(policy).getId());
        }
        return new UsageReservation(idemId, false, false, userId, FEATURE_CHAT, day,
                chatLimit > 0 ? 1 : 0, creditLimit > 0 ? totalCredits : 0,
                deepConsumed, searchConsumed, searchCredits, chatSnap);
    }

    @Transactional
    public UsageReservation reserveFeature(Long userId, String feature, String idempotencyKey) {
        AiUsagePolicyEntity policy = policy();
        if (!FEATURE_PDF_EXPORT.equals(feature)) {
            assertAiAvailable(policy);
        }
        AiUserUsageOverrideEntity override = overrides.findByUserId(userId).orElse(null);
        assertNotRestricted(override);

        LocalDate day = today(policy);
        String resetAt = nextResetIso(policy);
        if (isUnlimited(userId, override)) {
            return UsageReservation.unlimited(userId, feature, day,
                    new QuotaSnapshot(0, 0, 0, resetAt, true, resetAt, quotaZone(policy).getId()));
        }

        String normalizedKey = normalizeKey(idempotencyKey);
        if (normalizedKey != null) {
            Optional<AiUsageIdempotencyEntity> existing = idempotencies
                    .findByPrincipalTypeAndPrincipalIdAndFeatureAndIdempotencyKey(
                            PRINCIPAL_USER, String.valueOf(userId), feature, normalizedKey);
            if (existing.isPresent() && !AiUsageIdempotencyEntity.STATUS_RELEASED.equals(existing.get().getStatus())) {
                return UsageReservation.duplicate(userId, feature, day,
                        featureSnapshot(userId, feature, policy, override));
            }
        }

        int limit = limitForFeature(feature, policy, override);
        if (limit <= 0) {
            return UsageReservation.unlimited(userId, feature, day,
                    new QuotaSnapshot(0, 0, 0, resetAt, true, resetAt, quotaZone(policy).getId()));
        }

        String msg = switch (feature) {
            case FEATURE_VOICE -> "Daily voice limit reached (" + limit + "/day). Resets at 00:00 JST.";
            case FEATURE_INTERVIEW -> "Daily interview limit reached (" + limit + "/day). Resets at 00:00 JST.";
            case FEATURE_CV_AI -> "Daily CV AI generation limit reached (" + limit + "/day). Resets at 00:00 JST.";
            case FEATURE_PDF_EXPORT -> "Daily PDF export limit reached (" + limit + "/day). Resets at 00:00 JST.";
            default -> "Daily usage limit reached (" + limit + "/day). Resets at 00:00 JST.";
        };

        QuotaSnapshot snap = consume(userId, feature, limit, 1, day, resetAt, msg, feature + "_QUOTA_EXCEEDED");
        Long idemId = recordIdempotency(userId, feature, normalizedKey, day, 1, 0);
        return new UsageReservation(idemId, false, false, userId, feature, day, 1, 0, false, false, 0, snap);
    }

    @Transactional
    public void settleReservation(UsageReservation res, boolean webSearchExecuted) {
        if (res == null || res.unlimited() || res.duplicateHit()) {
            return;
        }
        if (res.idempotencyId() != null) {
            idempotencies.transitionStatus(
                    res.idempotencyId(),
                    AiUsageIdempotencyEntity.STATUS_RESERVED,
                    AiUsageIdempotencyEntity.STATUS_SETTLED,
                    Instant.now());
        }
        // Refund unused web search reservation if search was requested but did not execute
        if (res.webSearchReserved() && !webSearchExecuted) {
            String pid = String.valueOf(res.userId());
            Instant now = Instant.now();
            ledger.decrementBy(PRINCIPAL_USER, pid, FEATURE_WEB_SEARCH, res.day(), 1, now);
            if (res.webSearchCreditAmount() > 0) {
                ledger.decrementBy(PRINCIPAL_USER, pid, FEATURE_CHAT_CREDITS, res.day(), res.webSearchCreditAmount(), now);
            }
        }
    }

    @Transactional
    public void releaseReservation(UsageReservation res) {
        if (res == null || res.unlimited() || res.duplicateHit()) {
            return;
        }
        if (res.idempotencyId() != null) {
            int changed = idempotencies.transitionStatus(
                    res.idempotencyId(),
                    AiUsageIdempotencyEntity.STATUS_RESERVED,
                    AiUsageIdempotencyEntity.STATUS_RELEASED,
                    Instant.now());
            if (changed == 0) {
                return;
            }
        }
        String pid = String.valueOf(res.userId());
        Instant now = Instant.now();
        if (res.featureAmount() > 0) {
            ledger.decrementBy(PRINCIPAL_USER, pid, res.feature(), res.day(), res.featureAmount(), now);
        }
        if (res.deepConsumed()) {
            ledger.decrementBy(PRINCIPAL_USER, pid, FEATURE_DEEP_CHAT, res.day(), 1, now);
        }
        if (res.webSearchReserved()) {
            ledger.decrementBy(PRINCIPAL_USER, pid, FEATURE_WEB_SEARCH, res.day(), 1, now);
        }
        if (res.creditsAmount() > 0) {
            ledger.decrementBy(PRINCIPAL_USER, pid, FEATURE_CHAT_CREDITS, res.day(), res.creditsAmount(), now);
        }
    }

    /** Consumes one interview session for the day, or throws when the daily cap is reached. */
    @Transactional
    public QuotaSnapshot consumeInterviewSession(Long userId) {
        return reserveFeature(userId, FEATURE_INTERVIEW, null).snapshot();
    }

    @Transactional
    public QuotaSnapshot consumeRegisteredChat(Long userId) {
        return reserveChat(userId, AiPool.QUICK, false, null).snapshot();
    }

    @Transactional
    public QuotaSnapshot interviewSnapshot(Long userId) {
        AiUsagePolicyEntity policy = policy();
        AiUserUsageOverrideEntity override = overrides.findByUserId(userId).orElse(null);
        return featureSnapshot(userId, FEATURE_INTERVIEW, policy, override);
    }

    @Transactional
    public Map<String, Object> fullUsageSummary(Long userId) {
        AiUsagePolicyEntity policy = policy();
        AiUserUsageOverrideEntity override = overrides.findByUserId(userId).orElse(null);
        boolean unlimited = isUnlimited(userId, override);
        String resetAt = nextResetIso(policy);
        String tz = quotaZone(policy).getId();

        QuotaSnapshot chat = featureSnapshot(userId, FEATURE_CHAT, policy, override, unlimited);
        QuotaSnapshot credits = featureSnapshot(userId, FEATURE_CHAT_CREDITS, policy, override, unlimited);
        QuotaSnapshot deep = featureSnapshot(userId, FEATURE_DEEP_CHAT, policy, override, unlimited);
        QuotaSnapshot voice = featureSnapshot(userId, FEATURE_VOICE, policy, override, unlimited);
        QuotaSnapshot interview = featureSnapshot(userId, FEATURE_INTERVIEW, policy, override, unlimited);
        QuotaSnapshot cvAi = featureSnapshot(userId, FEATURE_CV_AI, policy, override, unlimited);
        QuotaSnapshot pdfExport = featureSnapshot(userId, FEATURE_PDF_EXPORT, policy, override, unlimited);
        QuotaSnapshot webSearch = featureSnapshot(userId, FEATURE_WEB_SEARCH, policy, override, unlimited);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("feature", FEATURE_CHAT);
        out.put("limit", chat.limit());
        out.put("used", chat.used());
        out.put("remaining", chat.remaining());
        out.put("credits", Map.of(
                "limit", credits.limit(),
                "used", credits.used(),
                "remaining", credits.remaining(),
                "unlimited", unlimited));
        out.put("resetAt", resetAt);
        out.put("unlimited", unlimited);
        out.put("timezone", tz);
        out.put("emergencyShutdown", policy.isAiEmergencyShutdown());
        out.put("restricted", override != null && override.isRestricted());
        out.put("restrictionReason", override != null ? override.getRestrictionReason() : null);
        out.put("interviewMaxQuestions", policy.getInterviewMaxQuestions());
        out.put("creditCosts", Map.of(
                "QUICK", policy.getCreditCostQuick(),
                "BALANCED", policy.getCreditCostBalanced(),
                "DEEP", policy.getCreditCostDeep(),
                "WEB_SEARCH", policy.getCreditCostWebSearch()));

        Map<String, Object> features = new LinkedHashMap<>();
        features.put(FEATURE_CHAT, snapshotMap(chat));
        features.put(FEATURE_CHAT_CREDITS, snapshotMap(credits));
        features.put(FEATURE_DEEP_CHAT, snapshotMap(deep));
        features.put(FEATURE_VOICE, snapshotMap(voice));
        features.put(FEATURE_INTERVIEW, snapshotMap(interview));
        features.put(FEATURE_CV_AI, snapshotMap(cvAi));
        features.put(FEATURE_PDF_EXPORT, snapshotMap(pdfExport));
        features.put(FEATURE_WEB_SEARCH, snapshotMap(webSearch));
        out.put("features", features);
        return out;
    }

    private Map<String, Object> snapshotMap(QuotaSnapshot s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("limit", s.limit());
        m.put("used", s.used());
        m.put("remaining", s.remaining());
        m.put("resetAt", (s.resetsAt() != null && !s.resetsAt().isBlank()) ? s.resetsAt() : s.resetAt());
        m.put("unlimited", s.unlimited());
        return m;
    }

    public QuotaSnapshot featureSnapshot(Long userId, String feature, AiUsagePolicyEntity policy, AiUserUsageOverrideEntity override) {
        return featureSnapshot(userId, feature, policy, override, isUnlimited(userId, override));
    }

    private QuotaSnapshot featureSnapshot(
            Long userId, String feature, AiUsagePolicyEntity policy, AiUserUsageOverrideEntity override, boolean unlimited) {
        ZoneId zone = quotaZone(policy);
        LocalDate day = LocalDate.now(zone);
        String resetsAt = day.plusDays(1).atStartOfDay(zone).toOffsetDateTime().toString();
        int used = ledger.findByPrincipalTypeAndPrincipalIdAndFeatureAndUsageDay(
                        PRINCIPAL_USER, String.valueOf(userId), feature, day)
                .map(AiUsageLedgerEntity::getUsed)
                .orElse(0);
        if (unlimited) {
            return new QuotaSnapshot(0, used, 0, day.toString(), true, resetsAt, zone.getId());
        }
        int limit = limitForFeature(feature, policy, override);
        if (limit <= 0) {
            return new QuotaSnapshot(0, used, 0, day.toString(), true, resetsAt, zone.getId());
        }
        return new QuotaSnapshot(limit, used, Math.max(0, limit - used), day.toString(), false, resetsAt, zone.getId());
    }

    /** Admin reset of one feature's counter for today (or ALL). */
    @Transactional
    public int resetUserFeature(Long userId, String feature) {
        AiUsagePolicyEntity policy = policy();
        if ("ALL".equalsIgnoreCase(feature)) {
            return ledger.deleteAllForDay(PRINCIPAL_USER, String.valueOf(userId), today(policy));
        }
        return ledger.deleteDay(PRINCIPAL_USER, String.valueOf(userId), feature, today(policy));
    }

    /** Refund used when a system failure prevented the interview from actually starting. */
    @Transactional
    public void refundInterviewSession(Long userId) {
        AiUsagePolicyEntity policy = policy();
        ledger.decrement(PRINCIPAL_USER, String.valueOf(userId), FEATURE_INTERVIEW, today(policy), Instant.now());
    }

    public int creditCostForPool(AiUsagePolicyEntity policy, AiPool pool) {
        if (pool == null) {
            return Math.max(1, policy.getCreditCostBalanced());
        }
        return switch (pool) {
            case QUICK -> Math.max(1, policy.getCreditCostQuick());
            case BALANCED -> Math.max(1, policy.getCreditCostBalanced());
            case DEEP -> Math.max(1, policy.getCreditCostDeep());
        };
    }

    private boolean isUnlimited(Long userId, AiUserUsageOverrideEntity override) {
        if (override != null && override.isUnlimitedQuota()) {
            return true;
        }
        return users.findById(userId)
                .map(u -> "ADMIN".equalsIgnoreCase(u.getRole()) || "OWNER".equalsIgnoreCase(u.getRole()))
                .orElse(false);
    }

    private void assertAiAvailable(AiUsagePolicyEntity policy) {
        if (policy.isAiEmergencyShutdown()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "AI services are temporarily paused by administrator.");
        }
    }

    private void assertNotRestricted(AiUserUsageOverrideEntity override) {
        if (override != null && override.isRestricted()) {
            String reason = override.getRestrictionReason();
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    (reason != null && !reason.isBlank())
                            ? "Your account is restricted: " + reason
                            : "Your account is currently restricted from using this feature.");
        }
    }

    private int limitForFeature(String feature, AiUsagePolicyEntity policy, AiUserUsageOverrideEntity override) {
        return switch (feature) {
            case FEATURE_CHAT -> resolveLimit(policy.getRegisteredChatDailyLimit(), override != null ? override.getChatDailyLimit() : null);
            case FEATURE_CHAT_CREDITS -> resolveLimit(policy.getRegisteredChatDailyCredits(), override != null ? override.getChatDailyCredits() : null);
            case FEATURE_DEEP_CHAT -> resolveLimit(policy.getDeepChatDailyLimit(), override != null ? override.getDeepChatDailyLimit() : null);
            case FEATURE_VOICE -> resolveLimit(policy.getVoiceDailyLimit(), override != null ? override.getVoiceDailyLimit() : null);
            case FEATURE_INTERVIEW -> resolveLimit(policy.getInterviewDailyLimit(), override != null ? override.getInterviewDailyLimit() : null);
            case FEATURE_CV_AI -> resolveLimit(policy.getCvAiDailyLimit(), override != null ? override.getCvAiDailyLimit() : null);
            case FEATURE_PDF_EXPORT -> resolveLimit(policy.getPdfExportDailyLimit(), override != null ? override.getPdfExportDailyLimit() : null);
            case FEATURE_WEB_SEARCH -> resolveLimit(policy.getWebSearchDailyLimit(), override != null ? override.getWebSearchDailyLimit() : null);
            default -> 0;
        };
    }

    private static int resolveLimit(int policyLimit, Integer overrideLimit) {
        if (overrideLimit != null && overrideLimit >= 0) {
            return overrideLimit;
        }
        return Math.max(0, policyLimit);
    }

    private QuotaSnapshot consume(
            Long userId,
            String feature,
            int limit,
            int delta,
            LocalDate day,
            String resetAt,
            String exceededMessage,
            String errorCode) {
        String principalId = String.valueOf(userId);
        Instant now = Instant.now();
        int updated = ledger.incrementByWithinLimit(PRINCIPAL_USER, principalId, feature, day, delta, limit, now);
        if (updated == 0) {
            if (ledger.findByPrincipalTypeAndPrincipalIdAndFeatureAndUsageDay(
                    PRINCIPAL_USER, principalId, feature, day).isEmpty()) {
                if (delta > limit) {
                    throw new UsageQuotaExceededException(exceededMessage, limit, 0, errorCode, resetAt);
                }
                try {
                    ledger.saveAndFlush(AiUsageLedgerEntity.builder()
                            .principalType(PRINCIPAL_USER)
                            .principalId(principalId)
                            .feature(feature)
                            .usageDay(day)
                            .used(delta)
                            .build());
                    return new QuotaSnapshot(limit, delta, Math.max(0, limit - delta), resetAt, false);
                } catch (DataIntegrityViolationException race) {
                    updated = ledger.incrementByWithinLimit(
                            PRINCIPAL_USER, principalId, feature, day, delta, limit, now);
                }
            }
            if (updated == 0) {
                int used = ledger.findByPrincipalTypeAndPrincipalIdAndFeatureAndUsageDay(
                                PRINCIPAL_USER, principalId, feature, day)
                        .map(AiUsageLedgerEntity::getUsed)
                        .orElse(limit);
                throw new UsageQuotaExceededException(
                        exceededMessage,
                        limit,
                        Math.max(0, limit - used),
                        errorCode,
                        resetAt);
            }
        }
        int used = ledger.findByPrincipalTypeAndPrincipalIdAndFeatureAndUsageDay(
                        PRINCIPAL_USER, principalId, feature, day)
                .map(AiUsageLedgerEntity::getUsed)
                .orElse(delta);
        return new QuotaSnapshot(limit, used, Math.max(0, limit - used), resetAt, false);
    }

    private Long recordIdempotency(
            Long userId, String feature, String normalizedKey, LocalDate day, int amount, int creditsAmount) {
        if (normalizedKey == null) {
            return null;
        }
        try {
            AiUsageIdempotencyEntity entity = idempotencies.saveAndFlush(AiUsageIdempotencyEntity.builder()
                    .principalType(PRINCIPAL_USER)
                    .principalId(String.valueOf(userId))
                    .feature(feature)
                    .idempotencyKey(normalizedKey)
                    .usageDay(day)
                    .amount(amount)
                    .creditsAmount(creditsAmount)
                    .status(AiUsageIdempotencyEntity.STATUS_RESERVED)
                    .build());
            return entity.getId();
        } catch (DataIntegrityViolationException race) {
            return null;
        }
    }

    private static String normalizeKey(String key) {
        if (key == null || key.isBlank()) {
            return null;
        }
        String trimmed = key.trim();
        return trimmed.length() > 128 ? trimmed.substring(0, 128) : trimmed;
    }

    /** Release abandoned RESERVED idempotency entries older than 5 minutes. */
    @Transactional
    public int releaseAbandonedReservations() {
        Instant cutoff = Instant.now().minusSeconds(300);
        List<AiUsageIdempotencyEntity> stale = idempotencies.findByStatusAndCreatedAtBefore(
                AiUsageIdempotencyEntity.STATUS_RESERVED, cutoff);
        int released = 0;
        for (AiUsageIdempotencyEntity item : stale) {
            int changed = idempotencies.transitionStatus(
                    item.getId(),
                    AiUsageIdempotencyEntity.STATUS_RESERVED,
                    AiUsageIdempotencyEntity.STATUS_RELEASED,
                    Instant.now());
            if (changed > 0) {
                Instant now = Instant.now();
                if (item.getAmount() > 0) {
                    ledger.decrementBy(item.getPrincipalType(), item.getPrincipalId(),
                            item.getFeature(), item.getUsageDay(), item.getAmount(), now);
                }
                if (item.getCreditsAmount() > 0) {
                    ledger.decrementBy(item.getPrincipalType(), item.getPrincipalId(),
                            FEATURE_CHAT_CREDITS, item.getUsageDay(), item.getCreditsAmount(), now);
                }
                released++;
            }
        }
        return released;
    }
}
