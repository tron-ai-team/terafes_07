package com.tronai.chat;

import com.tronai.ai.pool.AiPool;
import com.tronai.auth.SecurityUtils;
import com.tronai.chat.dto.ChatMessageIn;
import com.tronai.chat.dto.ChatRequest;
import com.tronai.chat.dto.ChatResponse;
import com.tronai.chat.dto.ChatSessionDetailDto;
import com.tronai.chat.dto.ChatSessionSummaryDto;
import com.tronai.error.ChatValidationException;
import com.tronai.usage.ApiProtectionService;
import com.tronai.usage.UsagePolicyService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * REST controller for general conversation chat and persistent chat sessions.
 */
@RestController
@RequestMapping("/api/v1/chat")
@Tag(name = "Chat", description = "AI conversational chat and chat history endpoints")
public class ChatController {

    private final ChatService chatService;
    private final UsagePolicyService usagePolicyService;
    private final ApiProtectionService apiProtectionService;

    @Autowired
    public ChatController(
            ChatService chatService,
            UsagePolicyService usagePolicyService,
            ApiProtectionService apiProtectionService) {
        this.chatService = chatService;
        this.usagePolicyService = usagePolicyService;
        this.apiProtectionService = apiProtectionService;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Send chat message", description = "Generates assistant reply using active LLM and persists turn for authenticated user")
    public ResponseEntity<ChatResponse> chat(
            @Valid @RequestBody ChatRequest request,
            @RequestHeader(name = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestHeader(name = "X-Request-Id", required = false) String requestId) {
        validateInputLength(request);

        Long userId = SecurityUtils.getCurrentUser().map(u -> u.getId()).orElse(null);
        if (userId == null) {
            return ResponseEntity.ok(chatService.processChat(request));
        }

        String principalKey = "USER:" + userId;
        apiProtectionService.checkChatRateLimit(principalKey);

        AiPool pool = AiPool.fromPublicName(request.getAiProfile());
        if (pool == null) {
            pool = AiPool.BALANCED;
        }
        boolean webSearchRequested = "on".equalsIgnoreCase(request.getSearchMode())
                || "force".equalsIgnoreCase(request.getSearchMode());
        String key = (idempotencyKey != null && !idempotencyKey.isBlank()) ? idempotencyKey : requestId;

        try (ApiProtectionService.ConcurrencyPermit ignored = apiProtectionService.acquireAiConcurrency(principalKey)) {
            UsagePolicyService.UsageReservation reservation = usagePolicyService.reserveChat(
                    userId, pool, webSearchRequested, key);
            try {
                ChatResponse response = chatService.processChat(request);
                boolean searchPerformed = response.getSearch() != null && response.getSearch().isPerformed();
                usagePolicyService.settleReservation(reservation, searchPerformed);
                return ResponseEntity.ok(response);
            } catch (RuntimeException ex) {
                usagePolicyService.releaseReservation(reservation);
                throw ex;
            }
        }
    }

    private static void validateInputLength(ChatRequest request) {
        if (request == null || request.getMessages() == null) {
            return;
        }
        for (ChatMessageIn msg : request.getMessages()) {
            if ("user".equalsIgnoreCase(msg.getRole())
                    && msg.getContent() != null
                    && msg.getContent().length() > ApiProtectionService.MAX_CHAT_INPUT_CHARS) {
                throw new ChatValidationException(
                        "Message is too long (max " + ApiProtectionService.MAX_CHAT_INPUT_CHARS + " characters)");
            }
        }
    }

    @GetMapping("/usage")
    @Operation(summary = "Read the signed-in user's daily chat allowance and credits")
    public ResponseEntity<Map<String, Object>> getUsage() {
        Long userId = SecurityUtils.getRequiredUserId();
        return ResponseEntity.ok(usagePolicyService.fullUsageSummary(userId));
    }

    @GetMapping("/sessions")
    @Operation(summary = "List chat sessions", description = "Retrieves all chat sessions belonging to the authenticated user")
    public ResponseEntity<List<ChatSessionSummaryDto>> getSessions() {
        Long userId = SecurityUtils.getRequiredUserId();
        return ResponseEntity.ok(chatService.getSessionsForUser(userId));
    }

    @GetMapping("/sessions/{sessionId}")
    @Operation(summary = "Get chat session detail", description = "Retrieves full message history of a specific session owned by user")
    public ResponseEntity<ChatSessionDetailDto> getSessionDetail(@PathVariable("sessionId") String sessionId) {
        Long userId = SecurityUtils.getRequiredUserId();
        return ResponseEntity.ok(chatService.getSessionDetailForUser(userId, sessionId));
    }

    @DeleteMapping("/sessions/{sessionId}")
    @Operation(summary = "Delete chat session", description = "Deletes a specific chat session owned by the authenticated user")
    public ResponseEntity<Map<String, String>> deleteSession(@PathVariable("sessionId") String sessionId) {
        Long userId = SecurityUtils.getRequiredUserId();
        chatService.deleteSessionForUser(userId, sessionId);
        return ResponseEntity.ok(Map.of("detail", "Chat session deleted successfully"));
    }
}
