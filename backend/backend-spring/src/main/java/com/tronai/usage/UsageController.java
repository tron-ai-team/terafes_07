package com.tronai.usage;

import com.tronai.auth.SecurityUtils;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/usage")
@Tag(name = "Usage", description = "Server-authoritative usage summary and quota status")
public class UsageController {

    private final UsagePolicyService usagePolicyService;

    public UsageController(UsagePolicyService usagePolicyService) {
        this.usagePolicyService = usagePolicyService;
    }

    @GetMapping("/summary")
    @Operation(summary = "Get authenticated user's daily usage summary across all features and credits")
    public ResponseEntity<Map<String, Object>> summary() {
        Long userId = SecurityUtils.getRequiredUserId();
        return ResponseEntity.ok(usagePolicyService.fullUsageSummary(userId));
    }
}
