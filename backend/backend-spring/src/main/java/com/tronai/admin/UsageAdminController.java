package com.tronai.admin;

import com.tronai.ai.budget.AiBudgetService;
import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.usage.AiUsageEventEntity;
import com.tronai.ai.gateway.usage.AiUsageEventRepository;
import com.tronai.ai.pool.AiPoolEntryEntity;
import com.tronai.ai.pool.AiPoolEntryRepository;
import com.tronai.auth.SecurityUtils;
import com.tronai.usage.AiUsageLedgerEntity;
import com.tronai.usage.AiUsageLedgerRepository;
import com.tronai.usage.AiUsagePolicyEntity;
import com.tronai.usage.AiUsagePolicyRepository;
import com.tronai.usage.AiUserUsageOverrideEntity;
import com.tronai.usage.AiUserUsageOverrideRepository;
import com.tronai.usage.GuestSessionEntity;
import com.tronai.usage.GuestSessionRepository;
import com.tronai.usage.UsagePolicyService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Authoritative usage policy, per-user overrides, usage overview, provider budget,
 * and emergency AI shutdown endpoints. Protected by ADMIN/OWNER role.
 */
@RestController
@RequestMapping("/api/v1/admin/usage")
@PreAuthorize("hasAnyRole('ADMIN','OWNER')")
public class UsageAdminController {

    private static final Set<String> ALLOWED_RESET_FEATURES = Set.of(
            UsagePolicyService.FEATURE_CHAT,
            UsagePolicyService.FEATURE_CHAT_CREDITS,
            UsagePolicyService.FEATURE_DEEP_CHAT,
            UsagePolicyService.FEATURE_VOICE,
            UsagePolicyService.FEATURE_INTERVIEW,
            UsagePolicyService.FEATURE_CV_AI,
            UsagePolicyService.FEATURE_PDF_EXPORT,
            UsagePolicyService.FEATURE_WEB_SEARCH,
            "ALL"
    );

    private final UsagePolicyService usage;
    private final AiUsagePolicyRepository policies;
    private final AdminAuditLogRepository audits;
    private final AiUsageLedgerRepository ledger;
    private final AiUserUsageOverrideRepository overrides;
    private final GuestSessionRepository guests;
    private final AiUsageEventRepository usageEvents;
    private final AiBudgetService budgetService;
    private final AiGatewayProperties gatewayProperties;
    private final AiPoolEntryRepository poolEntries;

    @Autowired
    public UsageAdminController(
            UsagePolicyService usage,
            AiUsagePolicyRepository policies,
            AdminAuditLogRepository audits,
            AiUsageLedgerRepository ledger,
            AiUserUsageOverrideRepository overrides,
            GuestSessionRepository guests,
            AiUsageEventRepository usageEvents,
            AiBudgetService budgetService,
            AiGatewayProperties gatewayProperties,
            AiPoolEntryRepository poolEntries) {
        this.usage = usage;
        this.policies = policies;
        this.audits = audits;
        this.ledger = ledger;
        this.overrides = overrides;
        this.guests = guests;
        this.usageEvents = usageEvents;
        this.budgetService = budgetService;
        this.gatewayProperties = gatewayProperties;
        this.poolEntries = poolEntries;
    }

    @GetMapping("/policy")
    public ResponseEntity<Map<String, Object>> policy() {
        AiUsagePolicyEntity policy = usage.policy();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("guestChatLimit", policy.getGuestChatLimit());
        body.put("guestResetScope", policy.getGuestResetScope());
        body.put("guestChatEnabled", policy.isGuestChatEnabled());
        body.put("registeredChatDailyLimit", policy.getRegisteredChatDailyLimit());
        body.put("registeredChatDailyCredits", policy.getRegisteredChatDailyCredits());
        body.put("deepChatDailyLimit", policy.getDeepChatDailyLimit());
        body.put("voiceDailyLimit", policy.getVoiceDailyLimit());
        body.put("interviewDailyLimit", policy.getInterviewDailyLimit());
        body.put("interviewMaxQuestions", policy.getInterviewMaxQuestions());
        body.put("cvAiDailyLimit", policy.getCvAiDailyLimit());
        body.put("pdfExportDailyLimit", policy.getPdfExportDailyLimit());
        body.put("webSearchDailyLimit", policy.getWebSearchDailyLimit());
        body.put("creditCostQuick", policy.getCreditCostQuick());
        body.put("creditCostBalanced", policy.getCreditCostBalanced());
        body.put("creditCostDeep", policy.getCreditCostDeep());
        body.put("creditCostWebSearch", policy.getCreditCostWebSearch());
        body.put("rateLimitChatPerMinute", policy.getRateLimitChatPerMinute());
        body.put("rateLimitApiPerMinute", policy.getRateLimitApiPerMinute());
        body.put("maxConcurrentAiPerUser", policy.getMaxConcurrentAiPerUser());
        body.put("aiEmergencyShutdown", policy.isAiEmergencyShutdown());
        body.put("quotaTimezone", policy.getQuotaTimezone());
        body.put("today", usage.today(policy).toString());
        body.put("resetAt", usage.nextResetIso(policy));
        body.put("globalDailyBudgetUsdCents", gatewayProperties.getGlobalDailyBudgetUsdCents());
        body.put("spentCentsToday", budgetService.spentCentsToday());
        return ResponseEntity.ok(body);
    }

    @PatchMapping("/policy")
    public ResponseEntity<Map<String, Object>> updatePolicy(@RequestBody Map<String, Object> patch) {
        AiUsagePolicyEntity policy = usage.policy();
        if (patch.containsKey("guestChatLimit")) {
            policy.setGuestChatLimit(clampInt(patch.get("guestChatLimit"), 0, 1000, "guestChatLimit"));
        }
        if (patch.containsKey("registeredChatDailyLimit")) {
            policy.setRegisteredChatDailyLimit(
                    clampInt(patch.get("registeredChatDailyLimit"), 0, 10000, "registeredChatDailyLimit"));
        }
        if (patch.containsKey("registeredChatDailyCredits")) {
            policy.setRegisteredChatDailyCredits(
                    clampInt(patch.get("registeredChatDailyCredits"), 0, 100000, "registeredChatDailyCredits"));
        }
        if (patch.containsKey("deepChatDailyLimit")) {
            policy.setDeepChatDailyLimit(clampInt(patch.get("deepChatDailyLimit"), 0, 1000, "deepChatDailyLimit"));
        }
        if (patch.containsKey("voiceDailyLimit")) {
            policy.setVoiceDailyLimit(clampInt(patch.get("voiceDailyLimit"), 0, 1000, "voiceDailyLimit"));
        }
        if (patch.containsKey("interviewDailyLimit")) {
            policy.setInterviewDailyLimit(clampInt(patch.get("interviewDailyLimit"), 1, 500, "interviewDailyLimit"));
        }
        if (patch.containsKey("interviewMaxQuestions")) {
            policy.setInterviewMaxQuestions(
                    clampInt(patch.get("interviewMaxQuestions"), 1, 50, "interviewMaxQuestions"));
        }
        if (patch.containsKey("cvAiDailyLimit")) {
            policy.setCvAiDailyLimit(clampInt(patch.get("cvAiDailyLimit"), 0, 1000, "cvAiDailyLimit"));
        }
        if (patch.containsKey("pdfExportDailyLimit")) {
            policy.setPdfExportDailyLimit(clampInt(patch.get("pdfExportDailyLimit"), 0, 1000, "pdfExportDailyLimit"));
        }
        if (patch.containsKey("webSearchDailyLimit")) {
            policy.setWebSearchDailyLimit(clampInt(patch.get("webSearchDailyLimit"), 0, 1000, "webSearchDailyLimit"));
        }
        if (patch.containsKey("creditCostQuick")) {
            policy.setCreditCostQuick(clampInt(patch.get("creditCostQuick"), 1, 100, "creditCostQuick"));
        }
        if (patch.containsKey("creditCostBalanced")) {
            policy.setCreditCostBalanced(clampInt(patch.get("creditCostBalanced"), 1, 100, "creditCostBalanced"));
        }
        if (patch.containsKey("creditCostDeep")) {
            policy.setCreditCostDeep(clampInt(patch.get("creditCostDeep"), 1, 100, "creditCostDeep"));
        }
        if (patch.containsKey("creditCostWebSearch")) {
            policy.setCreditCostWebSearch(clampInt(patch.get("creditCostWebSearch"), 0, 100, "creditCostWebSearch"));
        }
        if (patch.containsKey("rateLimitChatPerMinute")) {
            policy.setRateLimitChatPerMinute(
                    clampInt(patch.get("rateLimitChatPerMinute"), 1, 1000, "rateLimitChatPerMinute"));
        }
        if (patch.containsKey("rateLimitApiPerMinute")) {
            policy.setRateLimitApiPerMinute(
                    clampInt(patch.get("rateLimitApiPerMinute"), 5, 10000, "rateLimitApiPerMinute"));
        }
        if (patch.containsKey("maxConcurrentAiPerUser")) {
            policy.setMaxConcurrentAiPerUser(
                    clampInt(patch.get("maxConcurrentAiPerUser"), 1, 20, "maxConcurrentAiPerUser"));
        }
        if (patch.containsKey("aiEmergencyShutdown")) {
            policy.setAiEmergencyShutdown(Boolean.parseBoolean(String.valueOf(patch.get("aiEmergencyShutdown"))));
        }
        if (patch.containsKey("quotaTimezone")) {
            String zone = String.valueOf(patch.get("quotaTimezone"));
            try {
                ZoneId.of(zone);
            } catch (RuntimeException ex) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown timezone: " + zone);
            }
            policy.setQuotaTimezone(zone);
        }
        if (patch.containsKey("guestChatEnabled")) {
            policy.setGuestChatEnabled(Boolean.parseBoolean(String.valueOf(patch.get("guestChatEnabled"))));
        }
        if (patch.containsKey("guestResetScope")) {
            String scope = String.valueOf(patch.get("guestResetScope")).toUpperCase();
            if (!"TRIAL_ONCE".equals(scope) && !"DAILY".equals(scope)) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST, "guestResetScope must be TRIAL_ONCE or DAILY");
            }
            policy.setGuestResetScope(scope);
        }
        policies.save(policy);
        audit("USAGE_POLICY_UPDATE", "default", "fields=" + patch.keySet());
        return policy();
    }

    @PostMapping("/emergency-shutdown")
    public ResponseEntity<Map<String, Object>> emergencyShutdown(@RequestBody Map<String, Object> body) {
        boolean enabled = Boolean.parseBoolean(String.valueOf(body.getOrDefault("enabled", "false")));
        AiUsagePolicyEntity policy = usage.policy();
        policy.setAiEmergencyShutdown(enabled);
        policies.save(policy);
        audit("AI_EMERGENCY_SHUTDOWN", "default", "enabled=" + enabled);
        return ResponseEntity.ok(Map.of("aiEmergencyShutdown", enabled));
    }

    @GetMapping("/overview")
    public ResponseEntity<Map<String, Object>> overview() {
        AiUsagePolicyEntity policy = usage.policy();
        LocalDate day = usage.today(policy);
        List<AiUsageLedgerEntity> todayRows = ledger.findByUsageDayOrderByUpdatedAtDesc(day);

        Map<String, Integer> featureTotals = new LinkedHashMap<>();
        for (AiUsageLedgerEntity row : todayRows) {
            featureTotals.merge(row.getFeature(), row.getUsed(), Integer::sum);
        }

        List<GuestSessionEntity> allGuests = guests.findAll();
        long guestExhausted = allGuests.stream()
                .filter(g -> g.getRequestsUsed() >= Math.max(0, policy.getGuestChatLimit()))
                .count();
        long guestTotalRequests = allGuests.stream().mapToLong(GuestSessionEntity::getRequestsUsed).sum();

        List<AiUserUsageOverrideEntity> allOverrides = overrides.findAllByOrderByUpdatedAtDesc();
        long restrictedCount = allOverrides.stream().filter(AiUserUsageOverrideEntity::isRestricted).count();

        Instant dayStart = AiBudgetService.dayStartUtc();
        List<AiUsageEventEntity> events = usageEvents.findByCreatedAtGreaterThanEqualOrderByCreatedAtDesc(dayStart);
        Map<String, Map<String, Object>> providerStats = new LinkedHashMap<>();
        for (AiUsageEventEntity ev : events) {
            String key = ev.getProvider() + "::" + ev.getModelId();
            Map<String, Object> stat = providerStats.computeIfAbsent(key, k -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("provider", ev.getProvider());
                m.put("modelId", ev.getModelId());
                m.put("requests", 0);
                m.put("failures", 0);
                m.put("tokens", 0L);
                return m;
            });
            stat.put("requests", (int) stat.get("requests") + 1);
            if ("FAILURE".equalsIgnoreCase(ev.getStatus())) {
                stat.put("failures", (int) stat.get("failures") + 1);
            }
            long tok = (long) ev.getPromptTokens() + (long) ev.getCompletionTokens();
            stat.put("tokens", (long) stat.get("tokens") + tok);
        }

        List<Map<String, Object>> poolBudgets = new ArrayList<>();
        for (AiPoolEntryEntity entry : poolEntries.findAll()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", entry.getId());
            m.put("pool", entry.getPool());
            m.put("provider", entry.getProvider());
            m.put("modelId", entry.getModelId());
            m.put("enabled", entry.isEnabled());
            m.put("dailyBudgetCents", entry.getDailyBudgetCents());
            m.put("spentCentsToday", budgetService.spentCentsToday(entry.getProvider(), entry.getModelId()));
            poolBudgets.add(m);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("today", day.toString());
        out.put("resetAt", usage.nextResetIso(policy));
        out.put("aiEmergencyShutdown", policy.isAiEmergencyShutdown());
        out.put("featureTotalsToday", featureTotals);
        out.put("activeUsersToday", todayRows.stream().map(AiUsageLedgerEntity::getPrincipalId).distinct().count());
        out.put("guestStats", Map.of(
                "totalSessions", allGuests.size(),
                "exhaustedSessions", guestExhausted,
                "totalRequestsUsed", guestTotalRequests));
        out.put("overridesCount", allOverrides.size());
        out.put("restrictedUsersCount", restrictedCount);
        out.put("globalDailyBudgetUsdCents", gatewayProperties.getGlobalDailyBudgetUsdCents());
        out.put("spentCentsToday", budgetService.spentCentsToday());
        out.put("providerStats", new ArrayList<>(providerStats.values()));
        out.put("poolBudgets", poolBudgets);
        return ResponseEntity.ok(out);
    }

    @GetMapping("/user/{userId}")
    public ResponseEntity<Map<String, Object>> userUsage(@PathVariable Long userId) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("userId", userId);
        body.put("summary", usage.fullUsageSummary(userId));
        body.put("interview", usage.interviewSnapshot(userId));
        body.put("override", overrides.findByUserId(userId).orElse(null));
        return ResponseEntity.ok(body);
    }

    @PutMapping("/user/{userId}/override")
    public ResponseEntity<AiUserUsageOverrideEntity> upsertUserOverride(
            @PathVariable Long userId,
            @RequestBody Map<String, Object> body) {
        AiUserUsageOverrideEntity entity = overrides.findByUserId(userId)
                .orElseGet(() -> AiUserUsageOverrideEntity.builder().userId(userId).build());
        if (body.containsKey("restricted")) {
            entity.setRestricted(Boolean.parseBoolean(String.valueOf(body.get("restricted"))));
        }
        if (body.containsKey("restrictionReason")) {
            Object r = body.get("restrictionReason");
            entity.setRestrictionReason(r == null ? null : String.valueOf(r));
        }
        if (body.containsKey("unlimitedQuota")) {
            entity.setUnlimitedQuota(Boolean.parseBoolean(String.valueOf(body.get("unlimitedQuota"))));
        }
        if (body.containsKey("chatDailyLimit")) {
            entity.setChatDailyLimit(optionalInt(body.get("chatDailyLimit"), 0, 10000, "chatDailyLimit"));
        }
        if (body.containsKey("chatDailyCredits")) {
            entity.setChatDailyCredits(optionalInt(body.get("chatDailyCredits"), 0, 100000, "chatDailyCredits"));
        }
        if (body.containsKey("deepChatDailyLimit")) {
            entity.setDeepChatDailyLimit(optionalInt(body.get("deepChatDailyLimit"), 0, 1000, "deepChatDailyLimit"));
        }
        if (body.containsKey("voiceDailyLimit")) {
            entity.setVoiceDailyLimit(optionalInt(body.get("voiceDailyLimit"), 0, 1000, "voiceDailyLimit"));
        }
        if (body.containsKey("interviewDailyLimit")) {
            entity.setInterviewDailyLimit(optionalInt(body.get("interviewDailyLimit"), 0, 500, "interviewDailyLimit"));
        }
        if (body.containsKey("cvAiDailyLimit")) {
            entity.setCvAiDailyLimit(optionalInt(body.get("cvAiDailyLimit"), 0, 1000, "cvAiDailyLimit"));
        }
        if (body.containsKey("pdfExportDailyLimit")) {
            entity.setPdfExportDailyLimit(optionalInt(body.get("pdfExportDailyLimit"), 0, 1000, "pdfExportDailyLimit"));
        }
        if (body.containsKey("webSearchDailyLimit")) {
            entity.setWebSearchDailyLimit(optionalInt(body.get("webSearchDailyLimit"), 0, 1000, "webSearchDailyLimit"));
        }
        AiUserUsageOverrideEntity saved = overrides.save(entity);
        audit("USER_USAGE_OVERRIDE", String.valueOf(userId),
                "restricted=" + saved.isRestricted() + ",unlimited=" + saved.isUnlimitedQuota());
        return ResponseEntity.ok(saved);
    }

    @PostMapping("/user/{userId}/reset")
    public ResponseEntity<Map<String, Object>> reset(
            @PathVariable Long userId,
            @RequestParam(name = "feature", defaultValue = "INTERVIEW") String feature) {
        String clean = feature.trim().toUpperCase();
        if (!ALLOWED_RESET_FEATURES.contains(clean)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Unsupported feature: " + clean);
        }
        LocalDate day = usage.today(usage.policy());
        int removed = usage.resetUserFeature(userId, clean);
        audit("USAGE_RESET", String.valueOf(userId), clean + " " + day);
        return ResponseEntity.ok(Map.of("removed", removed, "feature", clean, "day", day.toString()));
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<List<AdminAuditLogEntity>> auditLogs(
            @RequestParam(name = "limit", defaultValue = "30") int limit) {
        int clamped = Math.max(1, Math.min(100, limit));
        return ResponseEntity.ok(audits.findAllByOrderByCreatedAtDesc(PageRequest.of(0, clamped)));
    }

    private static Integer optionalInt(Object value, int min, int max, String field) {
        if (value == null || String.valueOf(value).isBlank()) {
            return null;
        }
        return clampInt(value, min, max, field);
    }

    private static int clampInt(Object value, int min, int max, String field) {
        int parsed;
        try {
            parsed = Integer.parseInt(String.valueOf(value));
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, field + " must be a number");
        }
        if (parsed < min || parsed > max) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, field + " must be between " + min + " and " + max);
        }
        return parsed;
    }

    private void audit(String action, String targetId, String detail) {
        Long actor = SecurityUtils.getCurrentUser().map(u -> u.getId()).orElse(null);
        AdminAuditLogEntity entry = new AdminAuditLogEntity();
        entry.setActorUserId(actor);
        entry.setAction(action);
        entry.setTargetType("usage_policy");
        entry.setTargetId(targetId);
        entry.setDetail(detail);
        entry.setCreatedAt(Instant.now());
        audits.save(entry);
    }
}
