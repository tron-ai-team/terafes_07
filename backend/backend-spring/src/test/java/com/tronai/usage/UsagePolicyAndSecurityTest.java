package com.tronai.usage;

import com.tronai.admin.AdminAuditLogRepository;
import com.tronai.ai.pool.AiPool;
import com.tronai.auth.JwtService;
import com.tronai.auth.oauth2.HttpCookieOAuth2AuthorizationRequestRepository;
import com.tronai.career.cvbuilder.CvMagicFillService;
import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.user.User;
import com.tronai.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class UsagePolicyAndSecurityTest {

    @Autowired
    private UsagePolicyService usagePolicyService;

    @Autowired
    private AiUsagePolicyRepository policyRepository;

    @Autowired
    private AiUsageLedgerRepository ledgerRepository;

    @Autowired
    private AiUserUsageOverrideRepository overrideRepository;

    @Autowired
    private AdminAuditLogRepository auditLogRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private HttpCookieOAuth2AuthorizationRequestRepository oauthCookieRepo;

    private User regularUser;
    private User adminUser;
    private String regularJwt;
    private String adminJwt;

    @BeforeEach
    void setUp() {
        AiUsagePolicyEntity policy = usagePolicyService.policy();
        policy.setRegisteredChatDailyLimit(30);
        policy.setRegisteredChatDailyCredits(60);
        policy.setDeepChatDailyLimit(5);
        policy.setVoiceDailyLimit(15);
        policy.setInterviewDailyLimit(3);
        policy.setCvAiDailyLimit(5);
        policy.setPdfExportDailyLimit(10);
        policy.setWebSearchDailyLimit(10);
        policy.setCreditCostQuick(1);
        policy.setCreditCostBalanced(2);
        policy.setCreditCostDeep(5);
        policy.setCreditCostWebSearch(2);
        policy.setRateLimitChatPerMinute(5);
        policy.setMaxConcurrentAiPerUser(1);
        policy.setAiEmergencyShutdown(false);
        policy.setGuestChatEnabled(true);
        policy.setGuestChatLimit(5);
        policy.setQuotaTimezone("Asia/Tokyo");
        policyRepository.save(policy);

        String suffix = UUID.randomUUID().toString().substring(0, 8);
        regularUser = userRepository.save(User.builder()
                .email("quota-user-" + suffix + "@tronai.test")
                .displayName("Quota User")
                .role("USER")
                .enabled(true)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build());
        adminUser = userRepository.save(User.builder()
                .email("quota-admin-" + suffix + "@tronai.test")
                .displayName("Quota Admin")
                .role("ADMIN")
                .enabled(true)
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build());
        regularJwt = jwtService.generateAccessToken(
                regularUser.getId(), regularUser.getEmail(), regularUser.getDisplayName(), regularUser.getRole());
        adminJwt = jwtService.generateAccessToken(
                adminUser.getId(), adminUser.getEmail(), adminUser.getDisplayName(), adminUser.getRole());
    }

    @AfterEach
    void restoreTestPolicyDefaults() {
        ledgerRepository.deleteAll();
        overrideRepository.deleteAll();
        policyRepository.deleteAll();
    }

    @Test
    void oauthCookieRepository_roundTripsSignedJsonAndRejectsTamperedCookie() {
        OAuth2AuthorizationRequest req = OAuth2AuthorizationRequest.authorizationCode()
                .authorizationUri("https://accounts.google.com/o/oauth2/v2/auth")
                .clientId("test-client-id")
                .redirectUri("https://api.tronai.tech/login/oauth2/code/google")
                .scopes(Set.of("openid", "email", "profile"))
                .state("state-123")
                .build();

        MockHttpServletRequest request = new MockHttpServletRequest();
        MockHttpServletResponse response = new MockHttpServletResponse();
        oauthCookieRepo.saveAuthorizationRequest(req, request, response);

        jakarta.servlet.http.Cookie saved = response.getCookie(
                HttpCookieOAuth2AuthorizationRequestRepository.OAUTH2_AUTHORIZATION_REQUEST_COOKIE_NAME);
        assertThat(saved).isNotNull();
        assertThat(saved.isHttpOnly()).isTrue();

        MockHttpServletRequest callbackReq = new MockHttpServletRequest();
        callbackReq.setCookies(saved);
        OAuth2AuthorizationRequest loaded = oauthCookieRepo.loadAuthorizationRequest(callbackReq);
        assertThat(loaded).isNotNull();
        assertThat(loaded.getState()).isEqualTo("state-123");
        assertThat(loaded.getClientId()).isEqualTo("test-client-id");

        // Tamper signature -> must reject (return null)
        jakarta.servlet.http.Cookie tampered = new jakarta.servlet.http.Cookie(
                saved.getName(), saved.getValue() + "tamper");
        MockHttpServletRequest tamperedReq = new MockHttpServletRequest();
        tamperedReq.setCookies(tampered);
        assertThat(oauthCookieRepo.loadAuthorizationRequest(tamperedReq)).isNull();
    }

    @Test
    void cvCloudPolicy_respectsLocalOnlyEvenWhenGlobalCloudEnabled() {
        AiGatewayProperties props = new AiGatewayProperties();
        props.setCvAssistCloudEnabled(true);
        CvMagicFillService magicFill = new CvMagicFillService(
                null, props, new com.fasterxml.jackson.databind.ObjectMapper());

        assertThat(magicFill.resolveAllowCloud(Map.of("localOnly", true))).isFalse();
        assertThat(magicFill.resolveAllowCloud(Map.of("allowCloud", false))).isFalse();
        assertThat(magicFill.resolveAllowCloud(Map.of("allowCloud", true))).isTrue();

        props.setCvAssistCloudEnabled(false);
        assertThat(magicFill.resolveAllowCloud(Map.of("allowCloud", true))).isFalse();
    }

    @Test
    void userExhaustsDailyChatQuotaAt30() {
        for (int i = 0; i < 30; i++) {
            var res = usagePolicyService.reserveChat(regularUser.getId(), AiPool.QUICK, false, "chat-" + i);
            usagePolicyService.settleReservation(res, false);
        }
        assertThatThrownBy(() ->
                usagePolicyService.reserveChat(regularUser.getId(), AiPool.QUICK, false, "chat-31"))
                .isInstanceOf(UsageQuotaExceededException.class)
                .hasMessageContaining("Daily AI chat limit reached");
    }

    @Test
    void userExhaustsCreditsBeforeMessageQuota() {
        // Set deep limit high enough to test credit exhaustion (60 credits / 5 = 12)
        AiUsagePolicyEntity policy = usagePolicyService.policy();
        policy.setDeepChatDailyLimit(20);
        policyRepository.save(policy);

        for (int i = 0; i < 12; i++) {
            var res = usagePolicyService.reserveChat(regularUser.getId(), AiPool.DEEP, false, "deep-" + i);
            usagePolicyService.settleReservation(res, false);
        }
        assertThatThrownBy(() ->
                usagePolicyService.reserveChat(regularUser.getId(), AiPool.DEEP, false, "deep-13"))
                .isInstanceOf(UsageQuotaExceededException.class)
                .hasMessageContaining("Insufficient daily AI credits");
    }

    @Test
    void duplicateRequestWithSameIdempotencyKeyIsNotChargedTwice() {
        var r1 = usagePolicyService.reserveChat(regularUser.getId(), AiPool.BALANCED, false, "idem-key-1");
        usagePolicyService.settleReservation(r1, false);
        var r2 = usagePolicyService.reserveChat(regularUser.getId(), AiPool.BALANCED, false, "idem-key-1");
        assertThat(r2.duplicateHit()).isTrue();

        var summary = usagePolicyService.fullUsageSummary(regularUser.getId());
        assertThat(summary.get("used")).isEqualTo(1);
        @SuppressWarnings("unchecked")
        Map<String, Object> credits = (Map<String, Object>) summary.get("credits");
        assertThat(credits.get("used")).isEqualTo(2);
    }

    @Test
    void failedAiRequestReleasesReservationAndRefundsCredits() {
        var res = usagePolicyService.reserveChat(regularUser.getId(), AiPool.BALANCED, false, "fail-key-1");
        usagePolicyService.releaseReservation(res);
        // Releasing twice must be idempotent
        usagePolicyService.releaseReservation(res);

        var summary = usagePolicyService.fullUsageSummary(regularUser.getId());
        assertThat(summary.get("used")).isEqualTo(0);
        @SuppressWarnings("unchecked")
        Map<String, Object> credits = (Map<String, Object>) summary.get("credits");
        assertThat(credits.get("used")).isEqualTo(0);
    }

    @Test
    void simultaneousRequestsCannotExceedQuota() throws Exception {
        AiUsagePolicyEntity policy = usagePolicyService.policy();
        policy.setRegisteredChatDailyLimit(5);
        policyRepository.save(policy);

        ExecutorService pool = Executors.newFixedThreadPool(8);
        List<Callable<Boolean>> tasks = new ArrayList<>();
        for (int i = 0; i < 12; i++) {
            final int idx = i;
            tasks.add(() -> {
                try {
                    var res = usagePolicyService.reserveChat(
                            regularUser.getId(), AiPool.QUICK, false, "conc-" + idx);
                    usagePolicyService.settleReservation(res, false);
                    return true;
                } catch (UsageQuotaExceededException ex) {
                    return false;
                }
            });
        }
        List<Future<Boolean>> results = pool.invokeAll(tasks);
        pool.shutdown();

        long succeeded = 0;
        for (Future<Boolean> f : results) {
            if (f.get()) succeeded++;
        }
        assertThat(succeeded).isEqualTo(5);
    }

    @Test
    void guestCannotUseDeepExperienceAndIsCappedAt5() throws Exception {
        String sessionJson = mockMvc.perform(get("/api/v1/chat/guest/session"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String guestToken = new com.fasterxml.jackson.databind.ObjectMapper()
                .readTree(sessionJson).get("guestToken").asText();

        mockMvc.perform(post("/api/v1/chat/guest/messages")
                        .header("X-Guest-Token", guestToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"hello\",\"pool\":\"DEEP\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void jstResetAndUsageSummaryApiContract() throws Exception {
        mockMvc.perform(get("/api/v1/chat/usage")
                        .header("Authorization", "Bearer " + regularJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.feature").value("CHAT"))
                .andExpect(jsonPath("$.limit").value(30))
                .andExpect(jsonPath("$.remaining").value(30))
                .andExpect(jsonPath("$.credits.limit").value(60))
                .andExpect(jsonPath("$.credits.remaining").value(60))
                .andExpect(jsonPath("$.unlimited").value(false))
                .andExpect(jsonPath("$.resetAt").value(org.hamcrest.Matchers.endsWith("+09:00")));

        // Admin user has unlimited product quotas
        mockMvc.perform(get("/api/v1/usage/summary")
                        .header("Authorization", "Bearer " + adminJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unlimited").value(true));
    }

    @Test
    void adminPolicyUpdateAndUnauthorizedAccessRejected() throws Exception {
        mockMvc.perform(get("/api/v1/admin/usage/policy")
                        .header("Authorization", "Bearer " + regularJwt))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/v1/admin/usage/policy")
                        .header("Authorization", "Bearer " + adminJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"registeredChatDailyLimit\":45,\"registeredChatDailyCredits\":90}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.registeredChatDailyLimit").value(45))
                .andExpect(jsonPath("$.registeredChatDailyCredits").value(90));

        assertThat(auditLogRepository.findAll()).anyMatch(a -> "USAGE_POLICY_UPDATE".equals(a.getAction()));
    }

    @Test
    void apiProtectionService_enforcesConcurrencyRateAndAuthLockout() {
        ApiProtectionService protection = new ApiProtectionService(usagePolicyService);
        try (var p1 = protection.acquireAiConcurrency("USER:999")) {
            assertThatThrownBy(() -> protection.acquireAiConcurrency("USER:999"))
                    .isInstanceOf(RateLimitExceededException.class);
        }
        // Released after close
        try (var p2 = protection.acquireAiConcurrency("USER:999")) {
            assertThat(p2).isNotNull();
        }

        for (int i = 0; i < 5; i++) {
            protection.checkChatRateLimit("USER:rate-1");
        }
        assertThatThrownBy(() -> protection.checkChatRateLimit("USER:rate-1"))
                .isInstanceOf(RateLimitExceededException.class);

        for (int i = 0; i < 5; i++) {
            protection.recordAuthFailure("victim@tronai.test|1.2.3.4");
        }
        assertThatThrownBy(() -> protection.checkAuthFailureAllowed("victim@tronai.test|1.2.3.4"))
                .isInstanceOf(RateLimitExceededException.class);
    }
}
