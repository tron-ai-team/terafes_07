package com.tronai.interview;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Configurable Interview Practice limits (TRON-INTERVIEW-COMPLETE-01, LV-07).
 * Defaults preserve the historical behaviour of the interview engine.
 */
@Component
@ConfigurationProperties(prefix = "tron.interview")
public class InterviewProperties {

    /** Maximum questions a single session may ask (also the default cap). */
    private int maxQuestions = 15;
    /** Question count used when the client sends none. */
    private int defaultQuestions = 5;
    /** Hard wall-clock limit; an interview closes gracefully when it is exceeded. */
    private int maxDurationMinutes = 45;
    /** Maximum characters accepted for a single text answer. */
    private int maxAnswerChars = 4000;

    public int getMaxQuestions() {
        return maxQuestions;
    }

    public void setMaxQuestions(int maxQuestions) {
        this.maxQuestions = maxQuestions;
    }

    public int getDefaultQuestions() {
        return defaultQuestions;
    }

    public void setDefaultQuestions(int defaultQuestions) {
        this.defaultQuestions = defaultQuestions;
    }

    public int getMaxDurationMinutes() {
        return maxDurationMinutes;
    }

    public void setMaxDurationMinutes(int maxDurationMinutes) {
        this.maxDurationMinutes = maxDurationMinutes;
    }

    public int getMaxAnswerChars() {
        return maxAnswerChars;
    }

    public void setMaxAnswerChars(int maxAnswerChars) {
        this.maxAnswerChars = maxAnswerChars;
    }
}
