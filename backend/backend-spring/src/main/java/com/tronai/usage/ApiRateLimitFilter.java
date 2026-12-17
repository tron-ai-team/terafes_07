package com.tronai.usage;

import com.tronai.auth.SecurityUtils;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Optional;

/**
 * General authenticated API burst protection (default 60 req/min per user).
 */
@Component
public class ApiRateLimitFilter extends OncePerRequestFilter {

    private final ApiProtectionService protection;

    public ApiRateLimitFilter(ApiProtectionService protection) {
        this.protection = protection;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        if (path == null || !path.startsWith("/api/v1/")) {
            return true;
        }
        return path.startsWith("/api/v1/auth/")
                || path.equals("/api/v1/chat/usage")
                || path.equals("/api/v1/usage/summary");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        Optional<Long> userId = SecurityUtils.getCurrentUser().map(u -> u.getId());
        if (userId.isPresent()) {
            try {
                protection.checkApiRateLimit("USER:" + userId.get());
            } catch (RateLimitExceededException ex) {
                response.setStatus(429);
                response.setHeader("Retry-After", String.valueOf(ex.getRetryAfterSeconds()));
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                response.getWriter().write(
                        "{\"detail\":\"" + ex.getMessage().replace("\"", "'")
                                + "\",\"code\":\"RATE_LIMITED\",\"retryAfterSeconds\":" + ex.getRetryAfterSeconds() + "}");
                return;
            }
        }
        filterChain.doFilter(request, response);
    }
}
