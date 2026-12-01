package com.tronai.usage;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;

/**
 * Authoritative quota enforcement. The client never decides remaining quota: every
 * consume is a single conditional SQL increment inside a transaction.
 *
 * <p>Policy values are provisional local fixtures (see docs/tron-next/DECISIONS-PENDING.md).</p>
 */
@Service
public class UsagePolicyService {

    public static final String FEATURE_CHAT = "CHAT";
    public static final String FEATURE_INTERVIEW = "INTERVIEW";
    private static final String PRINCIPAL_USER = "USER";
    private static final String PRINCIPAL_GUEST = "GUEST";

    public record QuotaSnapshot(int limit, int used, int remaining, String resetAt, boolean unlimited,
                                String resetsAt, String timezone) {
        public QuotaSnapshot(int limit, int used, int remaining, String resetAt, boolean unlimited) {
            this(limit, used, remaining, resetAt, unlimited, "", "");
        }
    }

    private final AiUsagePolicyRepository policies;
    private final AiUsageLedgerRepository ledger;
    private final GuestSessionRepository guests;
    private final UsagePolicyProperties defaults;

    public UsagePolicyService(
            AiUsagePolicyRepository policies,
            AiUsageLedgerRepository ledger,
            GuestSessionRepository guests,
            UsagePolicyProperties defaults) {
        this.policies = policies;
        this.ledger = ledger;
        this.guests = guests;
        this.defaults = defaults;
    }

    @Transactional
    public AiUsagePolicyEntity policy() {
        return policies.findByPolicyKey(AiUsagePolicyEntity.DEFAULT_KEY)
                .orElseGet(() -> policies.save(AiUsagePolicyEntity.builder()
                        .policyKey(AiUsagePolicyEntity.DEFAULT_KEY)
                        .guestChatLimit(defaults.getGuestChatLimit())
                        .guestResetScope(defaults.getGuestResetScope())
                        .registeredChatDailyLimit(defaults.getRegisteredChatDailyLimit())
                        .interviewDailyLimit(defaults.getInterviewDailyLimit())
                        .quotaTimezone(defaults.getQuotaTimezone())
                        .guestChatEnabled(defaults.isGuestChatEnabled())
                        .build()));
    }

    @Transactional(readOnly = true)
    public LocalDate today(AiUsagePolicyEntity policy) {
        return LocalDate.now(quotaZone(policy));
    }

    private ZoneId quotaZone(AiUsagePolicyEntity policy) {
        try {
            return ZoneId.of(policy.getQuotaTimezone());
        } catch (RuntimeException ex) {
            return ZoneId.of("Asia/Tokyo");
        }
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
        if (!policy.isGuestChatEnabled()) {
            throw new UsageQuotaExceededException(
                    "Guest chat is currently unavailable. Please sign in to continue.",
                    0, 0);
        }
        int limit = Math.max(0, policy.getGuestChatLimit());
        int updated = guests.consumeOne(guestId, limit, Instant.now());
        if (updated == 0) {
            GuestSessionEntity session = guests.findByGuestId(guestId).orElse(null);
            int used = session != null ? session.getRequestsUsed() : limit;
            throw new UsageQuotaExceededException(
                    "You have used all free guest messages. Sign in to keep chatting.",
                    limit,
                    Math.max(0, limit - used));
        }
        GuestSessionEntity session = guests.findByGuestId(guestId).orElseThrow();
        return new QuotaSnapshot(limit, session.getRequestsUsed(),
                Math.max(0, limit - session.getRequestsUsed()), "", false);
    }

    // Not readOnly: policy() creates the default policy row on first use. Under real MySQL a
    // read-only transaction rejects that insert ("Connection is read-only"), so the very first
    // quota request returned 500.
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

    // ------------------------------------------------------------------ users

    /** Consumes one interview session for the day, or throws when the daily cap is reached. */
    @Transactional
    public QuotaSnapshot consumeInterviewSession(Long userId) {
        AiUsagePolicyEntity policy = policy();
        int limit = Math.max(1, policy.getInterviewDailyLimit());
        return consume(userId, FEATURE_INTERVIEW, limit, today(policy));
    }

    @Transactional
    public QuotaSnapshot consumeRegisteredChat(Long userId) {
        AiUsagePolicyEntity policy = policy();
        if (policy.getRegisteredChatDailyLimit() <= 0) {
            return new QuotaSnapshot(0, 0, 0, "", true);
        }
        return consume(userId, FEATURE_CHAT, policy.getRegisteredChatDailyLimit(), today(policy));
    }

    // Not readOnly for the same reason as guestSnapshot: the first call may seed the policy row.
    @Transactional
    public QuotaSnapshot interviewSnapshot(Long userId) {
        AiUsagePolicyEntity policy = policy();
        int limit = Math.max(1, policy.getInterviewDailyLimit());
        ZoneId zone = quotaZone(policy);
        LocalDate day = LocalDate.now(zone);
        int used = ledger.findByPrincipalTypeAndPrincipalIdAndFeatureAndUsageDay(
                        PRINCIPAL_USER, String.valueOf(userId), FEATURE_INTERVIEW, day)
                .map(AiUsageLedgerEntity::getUsed)
                .orElse(0);
        return new QuotaSnapshot(limit, used, Math.max(0, limit - used), day.toString(), false,
                day.plusDays(1).atStartOfDay(zone).toOffsetDateTime().toString(), zone.getId());
    }

    /** Admin reset of one feature's counter for today. */
    @Transactional
    public int resetUserFeature(Long userId, String feature) {
        AiUsagePolicyEntity policy = policy();
        return ledger.deleteDay(PRINCIPAL_USER, String.valueOf(userId), feature, today(policy));
    }

    /** Refund used when a system failure prevented the interview from actually starting. */
    @Transactional
    public void refundInterviewSession(Long userId) {
        AiUsagePolicyEntity policy = policy();
        ledger.decrement(PRINCIPAL_USER, String.valueOf(userId), FEATURE_INTERVIEW, today(policy), Instant.now());
    }

    private QuotaSnapshot consume(Long userId, String feature, int limit, LocalDate day) {
        String principalId = String.valueOf(userId);
        Instant now = Instant.now();
        int updated = ledger.incrementWithinLimit(
                PRINCIPAL_USER, principalId, feature, day, limit, now);
        if (updated == 0) {
            if (ledger.findByPrincipalTypeAndPrincipalIdAndFeatureAndUsageDay(
                    PRINCIPAL_USER, principalId, feature, day).isEmpty()) {
                try {
                    ledger.saveAndFlush(AiUsageLedgerEntity.builder()
                            .principalType(PRINCIPAL_USER)
                            .principalId(principalId)
                            .feature(feature)
                            .usageDay(day)
                            .used(1)
                            .build());
                    return new QuotaSnapshot(limit, 1, Math.max(0, limit - 1), day.toString(), false);
                } catch (DataIntegrityViolationException race) {
                    updated = ledger.incrementWithinLimit(
                            PRINCIPAL_USER, principalId, feature, day, limit, now);
                }
            }
            if (updated == 0) {
                int used = ledger.findByPrincipalTypeAndPrincipalIdAndFeatureAndUsageDay(
                                PRINCIPAL_USER, principalId, feature, day)
                        .map(AiUsageLedgerEntity::getUsed)
                        .orElse(limit);
                throw new UsageQuotaExceededException(
                        FEATURE_INTERVIEW.equals(feature)
                                ? "You have reached today's interview limit. Please continue tomorrow."
                                : "You have reached today's chat limit. Please continue tomorrow.",
                        limit,
                        Math.max(0, limit - used));
            }
        }
        int used = ledger.findByPrincipalTypeAndPrincipalIdAndFeatureAndUsageDay(
                        PRINCIPAL_USER, principalId, feature, day)
                .map(AiUsageLedgerEntity::getUsed)
                .orElse(0);
        return new QuotaSnapshot(limit, used, Math.max(0, limit - used), day.toString(), false);
    }
}
