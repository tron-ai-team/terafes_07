package com.tronai.usage;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Defaults for the usage policy row when first seeded.
 */
@Component
@ConfigurationProperties(prefix = "tron.usage")
public class UsagePolicyProperties {

    private int guestChatLimit = 5;
    private String guestResetScope = "TRIAL_ONCE";
    private int registeredChatDailyLimit = 30;
    private int registeredChatDailyCredits = 60;
    private int deepChatDailyLimit = 5;
    private int voiceDailyLimit = 15;
    private int interviewDailyLimit = 3;
    private int interviewMaxQuestions = 10;
    private int cvAiDailyLimit = 5;
    private int pdfExportDailyLimit = 10;
    private int webSearchDailyLimit = 10;
    private int creditCostQuick = 1;
    private int creditCostBalanced = 2;
    private int creditCostDeep = 5;
    private int creditCostWebSearch = 2;
    private int rateLimitChatPerMinute = 5;
    private int rateLimitApiPerMinute = 60;
    private int maxConcurrentAiPerUser = 1;
    private boolean aiEmergencyShutdown = false;
    private String quotaTimezone = "Asia/Tokyo";
    private boolean guestChatEnabled = true;

    public int getGuestChatLimit() { return guestChatLimit; }
    public void setGuestChatLimit(int guestChatLimit) { this.guestChatLimit = guestChatLimit; }
    public String getGuestResetScope() { return guestResetScope; }
    public void setGuestResetScope(String guestResetScope) { this.guestResetScope = guestResetScope; }
    public int getRegisteredChatDailyLimit() { return registeredChatDailyLimit; }
    public void setRegisteredChatDailyLimit(int registeredChatDailyLimit) { this.registeredChatDailyLimit = registeredChatDailyLimit; }
    public int getRegisteredChatDailyCredits() { return registeredChatDailyCredits; }
    public void setRegisteredChatDailyCredits(int registeredChatDailyCredits) { this.registeredChatDailyCredits = registeredChatDailyCredits; }
    public int getDeepChatDailyLimit() { return deepChatDailyLimit; }
    public void setDeepChatDailyLimit(int deepChatDailyLimit) { this.deepChatDailyLimit = deepChatDailyLimit; }
    public int getVoiceDailyLimit() { return voiceDailyLimit; }
    public void setVoiceDailyLimit(int voiceDailyLimit) { this.voiceDailyLimit = voiceDailyLimit; }
    public int getInterviewDailyLimit() { return interviewDailyLimit; }
    public void setInterviewDailyLimit(int interviewDailyLimit) { this.interviewDailyLimit = interviewDailyLimit; }
    public int getInterviewMaxQuestions() { return interviewMaxQuestions; }
    public void setInterviewMaxQuestions(int interviewMaxQuestions) { this.interviewMaxQuestions = interviewMaxQuestions; }
    public int getCvAiDailyLimit() { return cvAiDailyLimit; }
    public void setCvAiDailyLimit(int cvAiDailyLimit) { this.cvAiDailyLimit = cvAiDailyLimit; }
    public int getPdfExportDailyLimit() { return pdfExportDailyLimit; }
    public void setPdfExportDailyLimit(int pdfExportDailyLimit) { this.pdfExportDailyLimit = pdfExportDailyLimit; }
    public int getWebSearchDailyLimit() { return webSearchDailyLimit; }
    public void setWebSearchDailyLimit(int webSearchDailyLimit) { this.webSearchDailyLimit = webSearchDailyLimit; }
    public int getCreditCostQuick() { return creditCostQuick; }
    public void setCreditCostQuick(int creditCostQuick) { this.creditCostQuick = creditCostQuick; }
    public int getCreditCostBalanced() { return creditCostBalanced; }
    public void setCreditCostBalanced(int creditCostBalanced) { this.creditCostBalanced = creditCostBalanced; }
    public int getCreditCostDeep() { return creditCostDeep; }
    public void setCreditCostDeep(int creditCostDeep) { this.creditCostDeep = creditCostDeep; }
    public int getCreditCostWebSearch() { return creditCostWebSearch; }
    public void setCreditCostWebSearch(int creditCostWebSearch) { this.creditCostWebSearch = creditCostWebSearch; }
    public int getRateLimitChatPerMinute() { return rateLimitChatPerMinute; }
    public void setRateLimitChatPerMinute(int rateLimitChatPerMinute) { this.rateLimitChatPerMinute = rateLimitChatPerMinute; }
    public int getRateLimitApiPerMinute() { return rateLimitApiPerMinute; }
    public void setRateLimitApiPerMinute(int rateLimitApiPerMinute) { this.rateLimitApiPerMinute = rateLimitApiPerMinute; }
    public int getMaxConcurrentAiPerUser() { return maxConcurrentAiPerUser; }
    public void setMaxConcurrentAiPerUser(int maxConcurrentAiPerUser) { this.maxConcurrentAiPerUser = maxConcurrentAiPerUser; }
    public boolean isAiEmergencyShutdown() { return aiEmergencyShutdown; }
    public void setAiEmergencyShutdown(boolean aiEmergencyShutdown) { this.aiEmergencyShutdown = aiEmergencyShutdown; }
    public String getQuotaTimezone() { return quotaTimezone; }
    public void setQuotaTimezone(String quotaTimezone) { this.quotaTimezone = quotaTimezone; }
    public boolean isGuestChatEnabled() { return guestChatEnabled; }
    public void setGuestChatEnabled(boolean guestChatEnabled) { this.guestChatEnabled = guestChatEnabled; }
}
