package com.tronai.auth.oauth2;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.client.web.AuthorizationRequestRepository;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

/**
 * Stores OAuth2 authorization requests in short-lived, HMAC-SHA256 signed JSON HttpOnly cookies
 * to maintain a stateless architecture without server-side HTTP sessions or unsafe Java deserialization.
 */
@Component
public class HttpCookieOAuth2AuthorizationRequestRepository implements AuthorizationRequestRepository<OAuth2AuthorizationRequest> {

    public static final String OAUTH2_AUTHORIZATION_REQUEST_COOKIE_NAME = "tron_oauth2_auth_request";
    private static final int COOKIE_EXPIRE_SECONDS = 180;
    private static final String HMAC_ALG = "HmacSHA256";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final byte[] hmacKey;

    @Autowired
    public HttpCookieOAuth2AuthorizationRequestRepository(@Value("${jwt.secret:}") String jwtSecret) {
        this.hmacKey = deriveHmacKey(jwtSecret);
    }

    public HttpCookieOAuth2AuthorizationRequestRepository() {
        this("");
    }

    private static byte[] deriveHmacKey(String secret) {
        try {
            byte[] raw;
            if (secret != null && !secret.isBlank()) {
                raw = secret.getBytes(StandardCharsets.UTF_8);
            } else {
                raw = new byte[32];
                new SecureRandom().nextBytes(raw);
            }
            return MessageDigest.getInstance("SHA-256").digest(raw);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to initialize OAuth2 cookie HMAC key", e);
        }
    }

    @Override
    public OAuth2AuthorizationRequest loadAuthorizationRequest(HttpServletRequest request) {
        Cookie cookie = getCookie(request, OAUTH2_AUTHORIZATION_REQUEST_COOKIE_NAME);
        if (cookie == null || cookie.getValue() == null || cookie.getValue().isBlank()) {
            return null;
        }
        return deserialize(cookie.getValue());
    }

    @Override
    public void saveAuthorizationRequest(OAuth2AuthorizationRequest authorizationRequest,
                                         HttpServletRequest request,
                                         HttpServletResponse response) {
        if (authorizationRequest == null) {
            deleteCookie(request, response, OAUTH2_AUTHORIZATION_REQUEST_COOKIE_NAME);
            return;
        }
        String serialized = serialize(authorizationRequest);
        Cookie cookie = new Cookie(OAUTH2_AUTHORIZATION_REQUEST_COOKIE_NAME, serialized);
        cookie.setPath("/");
        cookie.setHttpOnly(true);
        cookie.setMaxAge(COOKIE_EXPIRE_SECONDS);
        cookie.setSecure(request.isSecure());
        response.addCookie(cookie);
    }

    @Override
    public OAuth2AuthorizationRequest removeAuthorizationRequest(HttpServletRequest request,
                                                                 HttpServletResponse response) {
        OAuth2AuthorizationRequest current = loadAuthorizationRequest(request);
        deleteCookie(request, response, OAUTH2_AUTHORIZATION_REQUEST_COOKIE_NAME);
        return current;
    }

    private static Cookie getCookie(HttpServletRequest request, String name) {
        Cookie[] cookies = request.getCookies();
        if (cookies != null) {
            for (Cookie cookie : cookies) {
                if (name.equals(cookie.getName())) {
                    return cookie;
                }
            }
        }
        return null;
    }

    private static void deleteCookie(HttpServletRequest request, HttpServletResponse response, String name) {
        Cookie cookie = new Cookie(name, "");
        cookie.setPath("/");
        cookie.setHttpOnly(true);
        cookie.setMaxAge(0);
        cookie.setSecure(request.isSecure());
        response.addCookie(cookie);
    }

    String serialize(OAuth2AuthorizationRequest object) {
        try {
            Payload payload = Payload.from(object);
            byte[] jsonBytes = MAPPER.writeValueAsBytes(payload);
            String encodedPayload = Base64.getUrlEncoder().withoutPadding().encodeToString(jsonBytes);
            String signature = sign(encodedPayload);
            return encodedPayload + "." + signature;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize OAuth2AuthorizationRequest", e);
        }
    }

    OAuth2AuthorizationRequest deserialize(String value) {
        try {
            int dot = value.indexOf('.');
            if (dot <= 0 || dot == value.length() - 1) {
                return null;
            }
            String encodedPayload = value.substring(0, dot);
            String providedSig = value.substring(dot + 1);
            String expectedSig = sign(encodedPayload);
            if (!MessageDigest.isEqual(
                    providedSig.getBytes(StandardCharsets.UTF_8),
                    expectedSig.getBytes(StandardCharsets.UTF_8))) {
                return null;
            }
            byte[] jsonBytes = Base64.getUrlDecoder().decode(encodedPayload);
            Payload payload = MAPPER.readValue(jsonBytes, Payload.class);
            return payload.toAuthorizationRequest();
        } catch (Exception e) {
            return null;
        }
    }

    private String sign(String data) throws Exception {
        Mac mac = Mac.getInstance(HMAC_ALG);
        mac.init(new SecretKeySpec(hmacKey, HMAC_ALG));
        byte[] sigBytes = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(sigBytes);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    static final class Payload {
        public String authorizationUri;
        public String clientId;
        public String redirectUri;
        public Set<String> scopes;
        public String state;
        public Map<String, Object> additionalParameters;
        public String authorizationRequestUri;
        public Map<String, Object> attributes;

        static Payload from(OAuth2AuthorizationRequest req) {
            Payload p = new Payload();
            p.authorizationUri = req.getAuthorizationUri();
            p.clientId = req.getClientId();
            p.redirectUri = req.getRedirectUri();
            p.scopes = req.getScopes() != null ? new LinkedHashSet<>(req.getScopes()) : Set.of();
            p.state = req.getState();
            p.additionalParameters = req.getAdditionalParameters() != null
                    ? new LinkedHashMap<>(req.getAdditionalParameters()) : Map.of();
            p.authorizationRequestUri = req.getAuthorizationRequestUri();
            p.attributes = req.getAttributes() != null
                    ? new LinkedHashMap<>(req.getAttributes()) : Map.of();
            return p;
        }

        OAuth2AuthorizationRequest toAuthorizationRequest() {
            OAuth2AuthorizationRequest.Builder builder = OAuth2AuthorizationRequest.authorizationCode()
                    .authorizationUri(authorizationUri)
                    .clientId(clientId)
                    .redirectUri(redirectUri)
                    .scopes(scopes != null ? scopes : Set.of())
                    .state(state)
                    .additionalParameters(additionalParameters != null ? additionalParameters : Map.of())
                    .attributes(attributes != null ? attributes : Map.of());
            if (authorizationRequestUri != null && !authorizationRequestUri.isBlank()) {
                builder.authorizationRequestUri(authorizationRequestUri);
            }
            return builder.build();
        }
    }
}
