package com.tronai.admin;

import com.tronai.ai.gateway.AiProviderRegistry;
import com.tronai.ai.gateway.GatewayProviderId;
import com.tronai.ai.pool.AiCredentialService;
import com.tronai.ai.pool.AiPool;
import com.tronai.ai.pool.AiPoolService;
import com.tronai.auth.SecurityUtils;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Owner/admin control plane for the three AI pools and their credential slots.
 * Provider/model metadata is admin-only. Secret values are write-only and never
 * returned; only masked hints leave this API.
 */
@RestController
@RequestMapping("/api/v1/admin/ai")
@PreAuthorize("hasAnyRole('ADMIN','OWNER')")
public class AiPoolAdminController {

    private final AiPoolService pools;
    private final AiCredentialService credentials;
    private final AiProviderRegistry providers;
    private final AdminAuditLogRepository audits;

    public AiPoolAdminController(
            AiPoolService pools,
            AiCredentialService credentials,
            AiProviderRegistry providers,
            AdminAuditLogRepository audits) {
        this.pools = pools;
        this.credentials = credentials;
        this.providers = providers;
        this.audits = audits;
    }

    // ------------------------------------------------------------------ pools

    @GetMapping("/pools")
    public ResponseEntity<Map<String, Object>> pools() {
        List<AiPoolService.EntryView> entries = pools.listEntries();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("entries", entries);
        body.put("pools", List.of(
                poolSummary(AiPool.QUICK, entries),
                poolSummary(AiPool.BALANCED, entries),
                poolSummary(AiPool.DEEP, entries)));
        body.put("providers", providers.healthSnapshots());
        body.put("secretsVisible", false);
        return ResponseEntity.ok(body);
    }

    private Map<String, Object> poolSummary(AiPool pool, List<AiPoolService.EntryView> entries) {
        long enabled = entries.stream()
                .filter(e -> pool.name().equals(e.pool()) && e.enabled())
                .count();
        long routable = entries.stream()
                .filter(e -> pool.name().equals(e.pool()) && e.routable())
                .count();
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("id", pool.name());
        summary.put("enabledEntries", enabled);
        summary.put("routableEntries", routable);
        summary.put("available", pools.isPoolAvailable(pool));
        return summary;
    }

    @PostMapping("/pools/{pool}/entries")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<AiPoolService.EntryView> createEntry(
            @PathVariable String pool, @RequestBody Map<String, Object> body) {
        AiPool target = parsePool(pool);
        GatewayProviderId provider = parseProvider(body.get("provider"));
        String modelId = stringValue(body.get("modelId"));
        String credentialAlias = stringValue(body.get("credentialAlias"));
        AiPoolService.EntryView created = pools.createEntry(
                target,
                provider,
                modelId,
                credentialAlias,
                intValue(body.get("position")),
                intValue(body.get("timeoutSeconds")),
                intValue(body.get("maxRetries")),
                intValue(body.get("cooldownSeconds")),
                stringValue(body.get("quotaGroup")),
                longValue(body.get("dailyBudgetCents")));
        audit("AI_POOL_ENTRY_CREATE", String.valueOf(created.id()),
                target.name() + " " + created.provider() + " " + created.modelId());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PatchMapping("/pools/entries/{id}")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<AiPoolService.EntryView> updateEntry(
            @PathVariable Long id, @RequestBody Map<String, Object> body) {
        AiPoolService.EntryView updated = pools.updateEntry(id, body);
        audit("AI_POOL_ENTRY_UPDATE", String.valueOf(id), "fields=" + body.keySet());
        return ResponseEntity.ok(updated);
    }

    @DeleteMapping("/pools/entries/{id}")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<Map<String, Object>> deleteEntry(@PathVariable Long id) {
        pools.deleteEntry(id);
        audit("AI_POOL_ENTRY_DELETE", String.valueOf(id), null);
        return ResponseEntity.ok(Map.of("deleted", true));
    }

    @PostMapping("/pools/{pool}/reorder")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<List<AiPoolService.EntryView>> reorder(
            @PathVariable String pool, @RequestBody Map<String, Object> body) {
        AiPool target = parsePool(pool);
        Object raw = body.get("entryIds");
        if (!(raw instanceof List<?> list)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "entryIds array is required");
        }
        List<Long> ids = list.stream().map(item -> Long.parseLong(String.valueOf(item))).toList();
        List<AiPoolService.EntryView> ordered = pools.reorder(target, ids);
        audit("AI_POOL_REORDER", target.name(), "order=" + ids);
        return ResponseEntity.ok(ordered);
    }

    /**
     * Zero-cost routing diagnosis: reports which entries would be used and why the
     * others would not. Never calls a provider.
     */
    @GetMapping("/pools/{pool}/diagnose")
    public ResponseEntity<Map<String, Object>> diagnose(@PathVariable String pool) {
        AiPool target = parsePool(pool);
        List<AiPoolService.EntryView> entries = pools.listEntries().stream()
                .filter(e -> target.name().equals(e.pool()))
                .toList();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("pool", target.name());
        body.put("available", pools.isPoolAvailable(target));
        body.put("entries", entries);
        body.put("note", "No provider request was made. Use the entry list to fix credential/model issues.");
        return ResponseEntity.ok(body);
    }

    // -------------------------------------------------------------- credentials

    @GetMapping("/credentials")
    public ResponseEntity<Map<String, Object>> credentials() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("credentials", credentials.listAll());
        body.put("note", "Secrets are write-only. Only masked hints are returned.");
        return ResponseEntity.ok(body);
    }

    @PostMapping("/credentials")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<AiCredentialService.View> createCredential(@RequestBody Map<String, Object> body) {
        GatewayProviderId provider = parseProvider(body.get("provider"));
        String alias = stringValue(body.get("alias"));
        String source = stringValue(body.get("source"));
        String secretRef = stringValue(body.get("secretRef"));
        String secret = stringValue(body.get("secret"));
        AiCredentialService.View created = credentials.create(
                provider, alias, source, secretRef, secret, intValue(body.get("position")));
        audit("AI_CREDENTIAL_CREATE", created.alias(), provider.name() + " source=" + created.source());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/credentials/{id}/secret")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<AiCredentialService.View> replaceSecret(
            @PathVariable Long id, @RequestBody Map<String, Object> body) {
        AiCredentialService.View updated = credentials.replaceSecret(
                id, stringValue(body.get("secret")), stringValue(body.get("secretRef")));
        audit("AI_CREDENTIAL_REPLACE", updated.alias(), "rotated");
        return ResponseEntity.ok(updated);
    }

    @PatchMapping("/credentials/{id}/enabled")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<AiCredentialService.View> setEnabled(
            @PathVariable Long id, @RequestBody Map<String, Object> body) {
        boolean enabled = Boolean.parseBoolean(String.valueOf(body.get("enabled")));
        AiCredentialService.View updated = credentials.setEnabled(id, enabled);
        audit(enabled ? "AI_CREDENTIAL_ENABLE" : "AI_CREDENTIAL_DISABLE", updated.alias(), null);
        return ResponseEntity.ok(updated);
    }

    @PatchMapping("/credentials/{id}/position")
    @PreAuthorize("hasRole('OWNER')")
    public ResponseEntity<AiCredentialService.View> moveCredential(
            @PathVariable Long id, @RequestBody Map<String, Object> body) {
        int position = Integer.parseInt(String.valueOf(body.get("position")));
        AiCredentialService.View updated = credentials.move(id, position);
        audit("AI_CREDENTIAL_REORDER", updated.alias(), "position=" + position);
        return ResponseEntity.ok(updated);
    }

    // ------------------------------------------------------------------ helpers

    private static AiPool parsePool(String value) {
        try {
            return AiPool.fromString(value);
        } catch (RuntimeException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    private static GatewayProviderId parseProvider(Object value) {
        String raw = stringValue(value);
        if (raw == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "provider is required");
        }
        try {
            return GatewayProviderId.valueOf(raw.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown provider: " + raw);
        }
    }

    private static String stringValue(Object value) {
        if (value == null) {
            return null;
        }
        String text = String.valueOf(value).trim();
        return text.isEmpty() ? null : text;
    }

    private static Integer intValue(Object value) {
        return value == null ? null : Integer.parseInt(String.valueOf(value));
    }

    private static Long longValue(Object value) {
        return value == null ? null : Long.parseLong(String.valueOf(value));
    }

    private void audit(String action, String targetId, String detail) {
        Long actor = SecurityUtils.getCurrentUser().map(u -> u.getId()).orElse(null);
        AdminAuditLogEntity entry = new AdminAuditLogEntity();
        entry.setActorUserId(actor);
        entry.setAction(action);
        entry.setTargetType("ai_pool");
        entry.setTargetId(targetId);
        entry.setDetail(detail);
        entry.setCreatedAt(Instant.now());
        audits.save(entry);
    }
}
