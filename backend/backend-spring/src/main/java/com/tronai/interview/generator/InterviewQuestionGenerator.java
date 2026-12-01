package com.tronai.interview.generator;

import com.tronai.interview.dto.InterviewConfigDto;
import com.tronai.interview.engine.InterviewDifficultyMode;
import com.tronai.interview.engine.InterviewTurnDecision;
import com.tronai.interview.engine.InterviewTurnEngine;
import com.tronai.interview.session.InterviewSession;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Opening-question helper for Interview Mode V2.
 * Follow-up turns are owned by {@link InterviewTurnEngine}.
 */
@Component
public class InterviewQuestionGenerator {

    private final InterviewTurnEngine turnEngine;

    @Autowired
    public InterviewQuestionGenerator(@Autowired(required = false) InterviewTurnEngine turnEngine) {
        this.turnEngine = turnEngine;
    }

    public InterviewQuestionGenerator() {
        this(null);
    }

    /**
     * Generates or selects the first question (Self-introduction).
     */
    public String generateFirstQuestion(InterviewConfigDto config) {
        com.tronai.language.ExperienceLanguage language =
                com.tronai.language.ExperienceLanguage.parseOrDefault(config.getLanguage(), com.tronai.language.ExperienceLanguage.JA);
        boolean isEnglish = language != com.tronai.language.ExperienceLanguage.JA;
        String company = config.getCompanyNameJa() != null && !config.getCompanyNameJa().isBlank()
                ? config.getCompanyNameJa()
                : (config.getCompanyName() != null ? config.getCompanyName() : "");
        InterviewDifficultyMode mode = InterviewDifficultyMode.fromStored(config.getDifficulty());

        // Interview Practice officially supports Japanese and English only.
        if (isEnglish) {
            String withCompany = company.isBlank() ? "" : "Thank you for interviewing with " + company + " today. ";
            return switch (mode) {
                case FRIENDLY -> withCompany
                        + "We want this to be a relaxed conversation. Could you start by introducing yourself and telling us a little about your background?";
                case PROFESSIONAL -> withCompany
                        + "Could you please start by introducing yourself and giving a brief overview of your background?";
                case BOSS_BATTLE -> withCompany
                        + "For this final-round interview, please introduce yourself briefly, then describe the most technically demanding project you have owned.";
            };
        }

        String withCompany = company.isBlank() ? "" : company + "の面接にお越しいただきありがとうございます。";
        return switch (mode) {
            case FRIENDLY -> withCompany
                    + "本日はリラックスしてお話しください。まずは、これまでのご経験を簡単に自己紹介していただけますか？";
            case PROFESSIONAL -> withCompany
                    + "1分程度で自己紹介とこれまでの職務経歴の概要をお願いできますでしょうか？";
            case BOSS_BATTLE -> withCompany
                    + "最終面接として、まず簡単に自己紹介をお願いします。その後、これまでで最も技術的に難しかった取り組みを簡潔に説明してください。";
        };
    }

    /**
     * Compatibility wrapper — Interview V2 uses {@link InterviewTurnEngine#decide}.
     */
    public String generateNextQuestion(InterviewSession session, String latestAnswer) {
        if (turnEngine == null) {
            throw new IllegalStateException("InterviewTurnEngine is required for Interview Mode V2");
        }
        InterviewTurnDecision decision = turnEngine.decide(session, latestAnswer);
        String utterance = decision.interviewerUtterance();
        return utterance != null && !utterance.isBlank() ? utterance : decision.getNextQuestion();
    }
}
