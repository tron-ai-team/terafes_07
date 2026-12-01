package com.tronai.usage;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Defaults for the usage policy row. Production defaults are provisional fixtures and
 * require owner approval; test profiles raise the interview cap so existing endpoint
 * tests are not quota-blocked.
 */
@Component
@ConfigurationProperties(prefix = "tron.usage")
public class UsagePolicyProperties {

    private int guestChatLimit = 5;
    private String guestResetScope = "TRIAL_ONCE";
    private int registeredChatDailyLimit = 0;
    private int interviewDailyLimit = 3;
    private String quotaTimezone = "Asia/Tokyo";
    private boolean guestChatEnabled = true;

    public int getGuestChatLimit() { return guestChatLimit; }
    public void setGuestChatLimit(int guestChatLimit) { this.guestChatLimit = guestChatLimit; }
    public String getGuestResetScope() { return guestResetScope; }
    public void setGuestResetScope(String guestResetScope) { this.guestResetScope = guestResetScope; }
    public int getRegisteredChatDailyLimit() { return registeredChatDailyLimit; }
    public void setRegisteredChatDailyLimit(int registeredChatDailyLimit) {
        this.registeredChatDailyLimit = registeredChatDailyLimit;
    }
    public int getInterviewDailyLimit() { return interviewDailyLimit; }
    public void setInterviewDailyLimit(int interviewDailyLimit) { this.interviewDailyLimit = interviewDailyLimit; }
    public String getQuotaTimezone() { return quotaTimezone; }
    public void setQuotaTimezone(String quotaTimezone) { this.quotaTimezone = quotaTimezone; }
    public boolean isGuestChatEnabled() { return guestChatEnabled; }
    public void setGuestChatEnabled(boolean guestChatEnabled) { this.guestChatEnabled = guestChatEnabled; }
}
