package com.tronai.usage;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Creates the default usage-policy row once at startup.
 *
 * <p>Quota reads are annotated {@code @Transactional(readOnly = true)}. Without a seeded
 * policy row the first read lazily inserted the default policy inside that read-only
 * transaction, which real MySQL rejects ("Connection is read-only"), returning 500 on the
 * very first {@code /api/v1/interviews/quota} call.</p>
 */
@Component
public class UsagePolicyBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(UsagePolicyBootstrap.class);

    private final UsagePolicyService usagePolicy;

    public UsagePolicyBootstrap(UsagePolicyService usagePolicy) {
        this.usagePolicy = usagePolicy;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            AiUsagePolicyEntity policy = usagePolicy.policy();
            log.info("Usage policy ready: interviewDailyLimit={} timezone={}",
                    policy.getInterviewDailyLimit(), policy.getQuotaTimezone());
        } catch (RuntimeException ex) {
            // Boot must not fail if the policy table is unavailable; quota calls will surface it.
            log.warn("Usage policy bootstrap skipped: {}", ex.getClass().getSimpleName());
        }
    }
}
