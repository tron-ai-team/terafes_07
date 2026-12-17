package com.tronai.chat;

import com.tronai.ai.ChatMessage;
import com.tronai.ai.gateway.AiFeature;
import com.tronai.ai.gateway.AiGenerationResult;
import com.tronai.ai.gateway.AiRequestContext;
import com.tronai.ai.pool.AiPool;
import com.tronai.ai.pool.AiPoolExecutor;
import com.tronai.usage.ApiProtectionService;
import com.tronai.usage.UsagePolicyService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Guest chat (mission 06/08). A guest may send at most the configured number of free
 * requests; every request is counted server-side before the provider is called and
 * refunded only when the system itself fails.
 *
 * <p>Guest history is intentionally not persisted for anonymous visitors.</p>
 */
@RestController
@RequestMapping("/api/v1/chat/guest")
@Tag(name = "Guest Chat", description = "Anonymous chat with an enforced free-request limit")
public class GuestChatController {

    public static final String GUEST_HEADER = "X-Guest-Token";
    private static final int MAX_MESSAGE_CHARS = ApiProtectionService.MAX_CHAT_INPUT_CHARS;

    private final UsagePolicyService quotas;
    private final AiPoolExecutor poolExecutor;
    private final ApiProtectionService protection;

    @Autowired
    public GuestChatController(
            UsagePolicyService quotas,
            AiPoolExecutor poolExecutor,
            ApiProtectionService protection) {
        this.quotas = quotas;
        this.poolExecutor = poolExecutor;
        this.protection = protection;
    }

    public record GuestChatPayload(String message, String pool) {
    }

    @GetMapping("/session")
    @Operation(summary = "Create or resume an anonymous guest chat session")
    public ResponseEntity<Map<String, Object>> session(
            @RequestHeader(name = GUEST_HEADER, required = false) String token,
            HttpServletRequest request) {
        String guestId;
        if (validToken(token)) {
            guestId = token.trim();
        } else {
            if (protection != null) {
                protection.checkGuestCreationAllowed(clientIp(request));
            }
            guestId = quotas.createGuest();
        }
        UsagePolicyService.QuotaSnapshot snapshot = quotas.guestSnapshot(guestId);
        return ResponseEntity.ok(body(guestId, snapshot, null));
    }

    @PostMapping("/messages")
    @Operation(summary = "Send one guest chat message")
    public ResponseEntity<Map<String, Object>> message(
            @RequestHeader(name = GUEST_HEADER, required = false) String token,
            @RequestBody(required = false) GuestChatPayload payload) {
        if (!validToken(token)) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED, "Guest session token is required");
        }
        String cleanToken = token.trim();
        String text = payload == null || payload.message() == null ? "" : payload.message().trim();
        if (text.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message is required");
        }
        if (text.length() > MAX_MESSAGE_CHARS) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Message is too long (max " + MAX_MESSAGE_CHARS + " characters)");
        }
        AiPool pool = AiPool.fromString(payload.pool());
        if (pool == null) {
            pool = AiPool.BALANCED;
        }
        if (pool == AiPool.DEEP) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Sign in to use the Deep experience.");
        }

        String principalKey = "GUEST:" + cleanToken;
        if (protection != null) {
            protection.checkChatRateLimit(principalKey);
        }

        try (ApiProtectionService.ConcurrencyPermit ignored = protection != null
                ? protection.acquireAiConcurrency(principalKey)
                : () -> {}) {
            UsagePolicyService.QuotaSnapshot snapshot = quotas.consumeGuestChat(cleanToken);
            AiRequestContext context = AiRequestContext.builder()
                    .feature(AiFeature.CHAT)
                    .pool(pool)
                    .messages(List.of(
                            new ChatMessage("system",
                                    "You are TRON AI, a concise and friendly assistant. "
                                            + "Answer in the language of the user's message."),
                            new ChatMessage("user", text)))
                    .maxTokens(700)
                    .build();
            AiGenerationResult result;
            try {
                result = poolExecutor.generate(context, pool);
            } catch (RuntimeException ex) {
                // System/provider failure must not burn a free request.
                quotas.refundGuest(cleanToken);
                throw ex;
            }
            return ResponseEntity.ok(body(cleanToken,
                    new UsagePolicyService.QuotaSnapshot(
                            snapshot.limit(), snapshot.used(), snapshot.remaining(), snapshot.resetAt(), false),
                    result.getText()));
        }
    }

    private boolean validToken(String token) {
        return token != null && !token.isBlank() && quotas.guestExists(token.trim());
    }

    private static String clientIp(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }

    private Map<String, Object> body(
            String token, UsagePolicyService.QuotaSnapshot snapshot, String reply) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("guestToken", token);
        body.put("limit", snapshot.limit());
        body.put("used", snapshot.used());
        body.put("remaining", snapshot.remaining());
        body.put("requiresSignIn", snapshot.remaining() <= 0);
        if (reply != null) {
            body.put("reply", reply);
        }
        return body;
    }
}
