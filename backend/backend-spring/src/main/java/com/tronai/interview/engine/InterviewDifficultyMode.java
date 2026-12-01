package com.tronai.interview.engine;

import com.tronai.ai.pool.AiPool;

import java.util.Locale;

/**
 * The three official Interview Practice difficulty modes (TRON-INTERVIEW-COMPLETE-01).
 *
 * <p>Each mode owns its routing pool and its interviewer persona. Legacy difficulty
 * values ({@code beginner}, {@code intermediate}, {@code advanced}) are still accepted
 * so previously stored sessions keep working without a data migration.</p>
 */
public enum InterviewDifficultyMode {

    /** Supportive interviewer, beginner-friendly questions and hints. Routes to QUICK. */
    FRIENDLY(AiPool.QUICK),

    /** Realistic company/university interview with balanced depth. Routes to BALANCED. */
    PROFESSIONAL(AiPool.BALANCED),

    /** Advanced, challenging interview with deep technical follow-ups. Routes to DEEP. */
    BOSS_BATTLE(AiPool.DEEP);

    private final AiPool pool;

    InterviewDifficultyMode(AiPool pool) {
        this.pool = pool;
    }

    public AiPool pool() {
        return pool;
    }

    /** Extra follow-ups are allowed in harder modes; friendly mode keeps the pace gentle. */
    public int maxFollowUpsPerTopic() {
        return switch (this) {
            case FRIENDLY -> 4;
            case PROFESSIONAL -> 3;
            case BOSS_BATTLE -> 5;
        };
    }

    /**
     * Strict parsing used for new requests. Unknown values are rejected so the API
     * fails with a clear validation error instead of silently downgrading a mode.
     */
    public static InterviewDifficultyMode parse(String value) {
        if (value == null || value.isBlank()) {
            return PROFESSIONAL;
        }
        String clean = value.trim().toUpperCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
        return switch (clean) {
            case "FRIENDLY", "BEGINNER", "EASY" -> FRIENDLY;
            case "PROFESSIONAL", "INTERMEDIATE", "STANDARD", "NORMAL" -> PROFESSIONAL;
            case "BOSS_BATTLE", "BOSS", "ADVANCED", "HARD", "EXPERT" -> BOSS_BATTLE;
            default -> throw new IllegalArgumentException(
                    "Unsupported interview difficulty: '" + value
                            + "'. Allowed: FRIENDLY, PROFESSIONAL, BOSS_BATTLE");
        };
    }

    /** Lenient parsing for values already persisted by older clients. */
    public static InterviewDifficultyMode fromStored(String value) {
        try {
            return parse(value);
        } catch (IllegalArgumentException ex) {
            return PROFESSIONAL;
        }
    }

    public static boolean isSupported(String value) {
        try {
            parse(value);
            return true;
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }

    /**
     * Persona instructions injected into the interviewer system prompt.
     * These never reveal provider, model or key details.
     */
    public String personaInstruction(boolean japanese) {
        if (japanese) {
            return switch (this) {
                case FRIENDLY -> """
                        あなたは温かく支援的な面接官です。初心者にも分かりやすい言葉で質問してください。
                        候補者が緊張している場合は励まし、答えに詰まったら具体例やヒントを1つだけ優しく出してください。
                        回答を否定せず、短い回答でも内容が正しければ受け止め、穏やかに深掘りしてください。""";
                case PROFESSIONAL -> """
                        あなたは企業・大学の採用面接官として現実的な面接を行います。
                        職種と企業文脈に即した質問をし、直前の回答内容に基づく自然な深掘りをしてください。
                        難易度はバランスを取り、候補者の実際の発話だけを根拠に評価してください。""";
                case BOSS_BATTLE -> """
                        あなたは上級技術面接官です。高度で挑戦的な質問をし、技術的・論理的な深掘りを重ねてください。
                        根拠の弱い主張、矛盾した説明、曖昧な設計判断には、敬意を保ちつつ厳しく質問してください。
                        候補者が言い淀んだ場合は前提を確認し、トレードオフや失敗時の挙動まで追及してください。
                        ただし人格を否定する表現や侮辱は禁止です。""";
            };
        }
        return switch (this) {
            case FRIENDLY -> """
                    You are a warm, supportive interviewer. Ask beginner-friendly questions in plain language.
                    Encourage a nervous candidate and offer exactly one gentle hint or concrete example when they stall.
                    Never reject an answer outright; acknowledge correct short answers and probe gently.""";
            case PROFESSIONAL -> """
                    You are a realistic company or university interviewer.
                    Ask role- and company-relevant questions and follow up naturally on the candidate's previous answer.
                    Keep the difficulty balanced and ground every judgement in what the candidate actually said.""";
            case BOSS_BATTLE -> """
                    You are a senior technical interviewer running a challenging final-round interview.
                    Ask advanced questions and drill into technical and logical depth.
                    Challenge weak evidence, contradictions and vague design decisions strictly but respectfully.
                    Probe trade-offs, failure behaviour and assumptions. Never insult or demean the candidate.""";
        };
    }

    /** Opening-question style hint used by the question generator. */
    public String openingStyle(boolean japanese) {
        if (japanese) {
            return switch (this) {
                case FRIENDLY -> "やさしく自己紹介を促し、緊張をほぐす一言を添える";
                case PROFESSIONAL -> "標準的な自己紹介と職務経歴の概要を依頼する";
                case BOSS_BATTLE -> "最終面接として、最も技術的に誇れる取り組みを簡潔に説明するよう求める";
            };
        }
        return switch (this) {
            case FRIENDLY -> "warmly ask for a short self-introduction and put the candidate at ease";
            case PROFESSIONAL -> "ask for a standard self-introduction and background overview";
            case BOSS_BATTLE -> "open a final-round interview by asking for the candidate's most technically demanding project";
        };
    }
}
