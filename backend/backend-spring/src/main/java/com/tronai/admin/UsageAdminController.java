package com.tronai.admin;

import com.tronai.auth.SecurityUtils;
import com.tronai.usage.AiUsagePolicyEntity;
import com.tronai.usage.AiUsagePolicyRepository;
import com.tronai.usage.UsagePolicyService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Provisional policy values are editable by ADMIN/OWNER and audited. Production
 * activation of these numbers still requires owner approval.
 */
@RestController
@RequestMapping("/api/v1/admin/usage")
@PreAuthorize("hasAnyRole('ADMIN','OWNER')")
public class UsageAdminController {

    private final UsagePolicyService usage;
    private final AiUsagePolicyRepository policies;
    private final AdminAuditLogRepository audits;

    public UsageAdminController(
            UsagePolicyService usage,
            AiUsagePolicyRepository policies,
            AdminAuditLogRepository audits) {
        this.usage = usage;
        this.policies = policies;
        this.audits = audits;
    }

    @GetMapping("/policy")
    public ResponseEntity<Map<String, Object>> policy() {
        AiUsagePolicyEntity policy = usage.policy();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("guestChatLimit", policy.getGuestChatLimit());
        body.put("guestResetScope", policy.getGuestResetScope());
        body.put("registeredChatDailyLimit", policy.getRegisteredChatDailyLimit());
        body.put("interviewDailyLimit", policy.getInterviewDailyLimit());
        body.put("quotaTimezone", policy.getQuotaTimezone());
        body.put("guestChatEnabled", policy.isGuestChatEnabled());
        body.put("today", usage.today(policy).toString());
        body.put("provisional", true);
        body.put("note", "Local fixture values. Owner approval is required before production activation.");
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
        if (patch.containsKey("interviewDailyLimit")) {
            policy.setInterviewDailyLimit(
                    clampInt(patch.get("interviewDailyLimit"), 1, 100, "interviewDailyLimit"));
        }
        if (patch.containsKey("quotaTimezone")) {
            String zone = String.valueOf(patch.get("quotaTimezone"));
            try {
                java.time.ZoneId.of(zone);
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

    @GetMapping("/user/{userId}")
    public ResponseEntity<Map<String, Object>> userUsage(@PathVariable Long userId) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("userId", userId);
        body.put("interview", usage.interviewSnapshot(userId));
        return ResponseEntity.ok(body);
    }

    @PostMapping("/user/{userId}/reset")
    public ResponseEntity<Map<String, Object>> reset(
            @PathVariable Long userId,
            @RequestParam(name = "feature", defaultValue = "INTERVIEW") String feature) {
        String clean = feature.trim().toUpperCase();
        if (!UsagePolicyService.FEATURE_INTERVIEW.equals(clean)
                && !UsagePolicyService.FEATURE_CHAT.equals(clean)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "feature must be INTERVIEW or CHAT");
        }
        LocalDate day = usage.today(usage.policy());
        int removed = usage.resetUserFeature(userId, clean);
        audit("USAGE_RESET", String.valueOf(userId), clean + " " + day);
        return ResponseEntity.ok(Map.of("removed", removed, "feature", clean, "day", day.toString()));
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
