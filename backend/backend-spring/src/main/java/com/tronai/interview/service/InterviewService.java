package com.tronai.interview.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tronai.ai.GenerationTrace;
import com.tronai.ai.GenerationTraceHolder;
import com.tronai.ai.model.ModelProfile;
import com.tronai.ai.profile.AiProfile;
import com.tronai.ai.profile.AiProfileService;
import com.tronai.auth.SecurityUtils;
import com.tronai.auth.UserPrincipal;
import com.tronai.career.company.CompanyAnalysisEntity;
import com.tronai.career.company.CompanyAnalysisRepository;
import com.tronai.career.profile.CandidateProfileEntity;
import com.tronai.career.profile.CandidateProfileService;
import com.tronai.interview.*;
import com.tronai.interview.dto.*;
import com.tronai.interview.engine.InterviewDifficultyMode;
import com.tronai.interview.engine.InterviewTurnAction;
import com.tronai.interview.engine.InterviewTurnDecision;
import com.tronai.interview.engine.InterviewTurnEngine;
import com.tronai.interview.generator.InterviewQuestionGenerator;
import com.tronai.interview.session.InterviewSession;
import com.tronai.interview.session.InterviewSessionManager;
import com.tronai.career.cvbuilder.gotenberg.GotenbergPdfClient;
import com.tronai.queue.BackgroundJobPublisher;
import com.tronai.user.User;
import com.tronai.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * Core interview progression engine (Interview Mode V2).
 * Uses {@link InterviewTurnEngine} for answer-aware follow-ups and cloud SMART routing.
 * All states are durable in MySQL and survive application restarts.
 */
@Service
public class InterviewService {

    private static final Logger log = LoggerFactory.getLogger(InterviewService.class);

    private final InterviewSessionManager sessionManager;
    private final InterviewQuestionGenerator questionGenerator;
    private final InterviewTurnEngine turnEngine;
    private final InterviewAnalysisService analysisService;
    private final InterviewSessionRepository interviewSessionRepository;
    private final InterviewMessageRepository interviewMessageRepository;
    private final InterviewAnalysisRepository interviewAnalysisRepository;
    private final UserRepository userRepository;
    private final BackgroundJobPublisher backgroundJobPublisher;
    private final AiProfileService aiProfileService;
    private final com.tronai.ai.profile.AiProfileResolver aiProfileResolver;
    private final CompanyAnalysisRepository companyAnalysisRepository;
    private final CandidateProfileService candidateProfileService;
    private final ObjectMapper objectMapper;
    private final InterviewReportService interviewReportService;
    private final GotenbergPdfClient gotenbergPdfClient;
    private final com.tronai.usage.UsagePolicyService usagePolicyService;
    private final com.tronai.interview.InterviewProperties interviewProperties;

    private static final String FOLLOW_UP_CARD_JA = "次の質問は、回答後に下の文字起こしへ追加されます。";
    private static final String FOLLOW_UP_CARD_EN = "The next question will appear in the transcript below after your answer.";
    private static final String CONCLUDING_MESSAGE_JA = "面接は以上となります。お疲れ様でした。回答の分析結果をご確認ください。";
    private static final String CONCLUDING_MESSAGE_EN = "That concludes our interview session today. Thank you for your time. You can now view your comprehensive analysis.";

    public InterviewService(InterviewSessionManager sessionManager,
                            InterviewQuestionGenerator questionGenerator,
                            InterviewTurnEngine turnEngine,
                            InterviewAnalysisService analysisService,
                            InterviewSessionRepository interviewSessionRepository,
                            InterviewMessageRepository interviewMessageRepository,
                            InterviewAnalysisRepository interviewAnalysisRepository,
                            UserRepository userRepository,
                            BackgroundJobPublisher backgroundJobPublisher,
                            AiProfileService aiProfileService,
                            com.tronai.ai.profile.AiProfileResolver aiProfileResolver,
                            CompanyAnalysisRepository companyAnalysisRepository,
                            CandidateProfileService candidateProfileService,
                            ObjectMapper objectMapper,
                            InterviewReportService interviewReportService,
                            GotenbergPdfClient gotenbergPdfClient,
                            com.tronai.usage.UsagePolicyService usagePolicyService,
                            com.tronai.interview.InterviewProperties interviewProperties) {
        this.sessionManager = sessionManager;
        this.questionGenerator = questionGenerator;
        this.turnEngine = turnEngine;
        this.analysisService = analysisService;
        this.interviewSessionRepository = interviewSessionRepository;
        this.interviewMessageRepository = interviewMessageRepository;
        this.interviewAnalysisRepository = interviewAnalysisRepository;
        this.userRepository = userRepository;
        this.backgroundJobPublisher = backgroundJobPublisher;
        this.aiProfileService = aiProfileService;
        this.aiProfileResolver = aiProfileResolver;
        this.companyAnalysisRepository = companyAnalysisRepository;
        this.candidateProfileService = candidateProfileService;
        this.objectMapper = objectMapper;
        this.interviewReportService = interviewReportService;
        this.gotenbergPdfClient = gotenbergPdfClient;
        this.usagePolicyService = usagePolicyService;
        this.interviewProperties = interviewProperties;
    }

    /**
     * Initializes and starts a new interview session.
     * Locks the AI Profile immediately.
     */
    @Transactional
    public InterviewStartResponse startInterview(InterviewConfigDto config) {
        if (config == null) {
            config = new InterviewConfigDto();
        }

        int policyMaxQ = Math.max(1, usagePolicyService.policy().getInterviewMaxQuestions());
        int maxQuestions = Math.min(Math.max(1, interviewProperties.getMaxQuestions()), policyMaxQ);
        int questionCount = config.getQuestionCount() != null
                ? config.getQuestionCount()
                : Math.min(interviewProperties.getDefaultQuestions(), maxQuestions);
        questionCount = Math.max(1, Math.min(maxQuestions, questionCount));
        config.setQuestionCount(questionCount);

        // Interview Practice officially supports English and Japanese only (LV-04).
        com.tronai.language.ExperienceLanguage selectedLanguage =
                com.tronai.language.ExperienceLanguage.parse(config.getLanguage());
        if (selectedLanguage == null) {
            selectedLanguage = com.tronai.language.ExperienceLanguage.JA;
        }
        if (selectedLanguage != com.tronai.language.ExperienceLanguage.JA
                && selectedLanguage != com.tronai.language.ExperienceLanguage.EN) {
            throw new InterviewException(HttpStatus.BAD_REQUEST,
                    "Interview Practice supports English and Japanese only");
        }
        config.setLanguage(selectedLanguage.code());
        if (config.getType() == null || config.getType().isBlank()) {
            config.setType("technical");
        }
        // Three official difficulty modes; legacy aliases are canonicalized for storage.
        InterviewDifficultyMode difficultyMode;
        try {
            difficultyMode = InterviewDifficultyMode.parse(config.getDifficulty());
        } catch (IllegalArgumentException ex) {
            throw new InterviewException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
        config.setDifficulty(difficultyMode.name());
        if (config.getMode() == null || config.getMode().isBlank()) {
            config.setMode("manual");
        }

        boolean japaneseCards = selectedLanguage == com.tronai.language.ExperienceLanguage.JA;

        // Interview V2: prefer cloud SMART via AiGateway (do not lock to dead local FAST/Ollama).
        AiProfile requested = aiProfileResolver.resolve(config.getAiProfile());
        AiProfile profile = InterviewTurnEngine.resolveInterviewRoutingProfile(requested.name());
        config.setAiProfile(profile.name());
        ModelProfile modelProfile = resolveInterviewModelProfile(profile);

        // Resolve or create user for interview ownership
        User user = resolveCurrentUser();

        // LV-07: server-enforced daily interview quota (3 sessions/day by default).
        // Runs in the same transaction, so a failed start rolls the reservation back.
        com.tronai.usage.UsagePolicyService.QuotaSnapshot quota =
                usagePolicyService.consumeInterviewSession(user.getId());

        // Hydrate company-specific interview context from Career Center analysis (owned by user)
        applyCompanyAnalysisContext(user.getId(), config);
        // Append Candidate Profile facts for question generation (education/skills/projects/self PR)
        applyCandidateProfileContext(user.getId(), config);

        // Create in-memory session container with locked profile
        InterviewSession session = sessionManager.createSession(config, questionCount, profile.name(), modelProfile.getId());
        String interviewId = session.getInterviewId();

        // Generate opening question
        String firstQuestion = questionGenerator.generateFirstQuestion(config);
        session.setActiveTopic("self_intro");
        session.recordAskedQuestion(firstQuestion, "self_intro");
        session.addTurn("interviewer", firstQuestion);

        // Create initial transcript
        TranscriptMessageDto initialMessage = new TranscriptMessageDto(
                "ai-" + System.nanoTime(),
                "ai",
                firstQuestion,
                InterviewSession.currentClock(),
                false
        );
        if (!japaneseCards) {
            initialMessage.setTextEn(firstQuestion);
        }
        session.addTranscriptMessage(initialMessage);

        // Build question cards
        List<InterviewQuestionDto> questions = new ArrayList<>();
        questions.add(new InterviewQuestionDto(
                "q-1",
                1,
                questionCount,
                japaneseCards ? "自己紹介" : "Self-Introduction",
                "自己紹介",
                firstQuestion,
                japaneseCards ? "" : firstQuestion,
                config.getDifficulty()
        ));

        for (int i = 2; i <= questionCount; i++) {
            questions.add(new InterviewQuestionDto(
                    "q-" + i,
                    i,
                    questionCount,
                    japaneseCards ? "会話" : "Experience",
                    "会話",
                    FOLLOW_UP_CARD_JA,
                    FOLLOW_UP_CARD_EN,
                    config.getDifficulty()
            ));
        }
        session.setQuestions(questions);

        // Persist session to MySQL with locked AI profile and model trace
        String configJson = serializeJson(config);
        InterviewSessionEntity sessionEntity = InterviewSessionEntity.builder()
                .id(interviewId)
                .user(user)
                .cvDocumentId(config.getCvDocumentId())
                .jobId(config.getJobId())
                .companyAnalysisId(config.getCompanyAnalysisId())
                .language(selectedLanguage.code())
                .configJson(configJson)
                .currentQuestionIndex(0)
                .questionCount(questionCount)
                .finished(false)
                .aiProfile(profile.name())
                .modelId(modelProfile.getId())
                .providerType("LOCAL")
                .actualModelId(modelProfile.getProviderModelName())
                .startedAt(Instant.now())
                .build();
        applyProviderTrace(sessionEntity);
        sessionEntity.setEngineStateJson(sessionManager.serializeEngineState(session));
        sessionEntity = interviewSessionRepository.save(sessionEntity);

        // Persist initial message
        InterviewMessageEntity msgEntity = InterviewMessageEntity.builder()
                .session(sessionEntity)
                .role("interviewer")
                .questionIndex(0)
                .messageType("質問")
                .text(firstQuestion)
                .createdAt(Instant.now())
                .build();
        interviewMessageRepository.save(msgEntity);

        log.info("Started interview session [{}] in MySQL with {} questions, aiProfile={}, model={}, userId={}",
                interviewId, questionCount, profile.name(), modelProfile.getId(), user.getId());

        InterviewStartResponse response = new InterviewStartResponse(
                interviewId,
                config,
                questions,
                0,
                session.getTranscript(),
                profile.name(),
                true
        );
        response.setDailyLimit(quota.limit());
        response.setRemainingSessions(quota.remaining());
        response.setQuotaResetAt(quota.resetAt());
        return response;
    }

    /**
     * Submits an answer to the interview session with optimistic concurrency control.
     */
    @Transactional
    public InterviewAnswerResponse submitAnswer(String interviewId, Integer clientQuestionIndex, String answerText) {
        InterviewSession session = sessionManager.getSession(interviewId);
        boolean isEnglish = com.tronai.language.ExperienceLanguage.parseOrDefault(
                session.getConfig().getLanguage(), com.tronai.language.ExperienceLanguage.JA)
                != com.tronai.language.ExperienceLanguage.JA;

        session.getLock().lock();
        try {
            // Guard: Interview already finished
            if (session.isFinished()) {
                throw new InterviewException(HttpStatus.CONFLICT, "This interview has already ended");
            }

            // Guard: Stale or mismatched question index
            if (clientQuestionIndex == null || clientQuestionIndex != session.getCurrentQuestionIndex()) {
                log.warn("Stale index received for session [{}]. Client sent {}, Server current is {}",
                        interviewId, clientQuestionIndex, session.getCurrentQuestionIndex());
                throw new InterviewException(HttpStatus.CONFLICT, "This interview turn was already submitted");
            }

            // Guard: Empty answer text
            if (answerText == null || answerText.trim().isEmpty()) {
                throw new InterviewException(HttpStatus.UNPROCESSABLE_ENTITY, "Answer text cannot be empty");
            }
            if (answerText.trim().length() > Math.max(100, interviewProperties.getMaxAnswerChars())) {
                throw new InterviewException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "Answer is too long (max " + interviewProperties.getMaxAnswerChars() + " characters)");
            }

            // Fetch DB session entity for optimistic locking and ownership enforcement
            InterviewSessionEntity sessionEntity = interviewSessionRepository.findById(interviewId)
                    .orElseThrow(() -> new InterviewException(HttpStatus.NOT_FOUND, "Interview session was not found"));

            Optional<UserPrincipal> optUser = SecurityUtils.getCurrentUser();
            if (optUser.isPresent() && sessionEntity.getUser() != null && !sessionEntity.getUser().getId().equals(optUser.get().getId())) {
                throw new InterviewException(HttpStatus.NOT_FOUND, "Interview session was not found");
            }

            if (sessionEntity.getCurrentQuestionIndex() != clientQuestionIndex) {
                throw new InterviewException(HttpStatus.CONFLICT, "This interview turn was already submitted");
            }

            String cleanAnswer = answerText.trim();

            // Record candidate turn
            session.addTurn("candidate", cleanAnswer);
            TranscriptMessageDto userMessage = new TranscriptMessageDto(
                    "user-" + System.nanoTime(),
                    "user",
                    cleanAnswer,
                    InterviewSession.currentClock(),
                    false
            );
            session.addTranscriptMessage(userMessage);

            // Persist candidate message to MySQL
            InterviewMessageEntity userMsgEntity = InterviewMessageEntity.builder()
                    .session(sessionEntity)
                    .role("candidate")
                    .questionIndex(clientQuestionIndex)
                    .messageType("回答")
                    .text(cleanAnswer)
                    .createdAt(Instant.now())
                    .build();
            interviewMessageRepository.save(userMsgEntity);

            int nextIndex = session.getCurrentQuestionIndex() + 1;
            InterviewTurnDecision decision = turnEngine.decide(session, cleanAnswer);
            // Configurable wall-clock limit: close gracefully instead of rejecting the turn.
            boolean durationExceeded = Duration.between(session.getStartedAt(), Instant.now()).toMinutes()
                    >= Math.max(1, interviewProperties.getMaxDurationMinutes());
            if (durationExceeded) {
                decision.setNextAction(InterviewTurnAction.CLOSE);
            }
            boolean isFinished = decision.getNextAction() == InterviewTurnAction.CLOSE
                    || nextIndex >= session.getQuestionCount();

            String interviewerText;
            if (isFinished) {
                interviewerText = decision.getNextAction() == InterviewTurnAction.CLOSE
                        && decision.interviewerUtterance() != null
                        && !decision.interviewerUtterance().isBlank()
                        ? decision.interviewerUtterance()
                        : (isEnglish ? CONCLUDING_MESSAGE_EN : CONCLUDING_MESSAGE_JA);
            } else {
                interviewerText = decision.interviewerUtterance();
                if (interviewerText == null || interviewerText.isBlank()) {
                    interviewerText = decision.getNextQuestion();
                }
            }

            session.addTurn("interviewer", interviewerText);

            List<InterviewQuestionDto> currentQuestions = session.getQuestions();
            if (nextIndex < currentQuestions.size()) {
                InterviewQuestionDto targetCard = currentQuestions.get(nextIndex);
                targetCard.setTextJa(interviewerText);
                if (isEnglish) {
                    targetCard.setTextEn(interviewerText);
                }
                if (decision.getCurrentTopic() != null && !decision.getCurrentTopic().isBlank()) {
                    targetCard.setCategory(decision.getCurrentTopic());
                    targetCard.setCategoryJa(decision.getCurrentTopic());
                }
                session.setQuestions(currentQuestions);
            }

            TranscriptMessageDto aiFollowUpMessage = new TranscriptMessageDto(
                    "ai-" + System.nanoTime(),
                    "ai",
                    interviewerText,
                    InterviewSession.currentClock(),
                    true
            );
            session.addTranscriptMessage(aiFollowUpMessage);

            InterviewMessageEntity followUpMsgEntity = InterviewMessageEntity.builder()
                    .session(sessionEntity)
                    .role("interviewer")
                    .questionIndex(nextIndex)
                    .messageType(isFinished ? "終了" : "質問")
                    .text(interviewerText)
                    .createdAt(Instant.now())
                    .build();
            interviewMessageRepository.save(followUpMsgEntity);

            session.setCurrentQuestionIndex(nextIndex);
            sessionEntity.setCurrentQuestionIndex(nextIndex);
            if (decision.getModelId() != null && !decision.getModelId().isBlank()) {
                sessionEntity.setActualModelId(decision.getModelId());
            }
            if (decision.getProvider() != null && !decision.getProvider().isBlank()) {
                sessionEntity.setProviderType(decision.getProvider());
            }
            applyProviderTrace(sessionEntity);
            sessionEntity.setEngineStateJson(sessionManager.serializeEngineState(session));

            InterviewAnswerResponse response = new InterviewAnswerResponse(
                    userMessage, aiFollowUpMessage, nextIndex, isFinished);
            response.setNextAction(decision.getNextAction().name());
            response.setAnswerQuality(decision.getAnswerQuality().name());
            response.setAiUnavailable(decision.isAiUnavailable());
            response.setProvider(decision.getProvider());
            response.setModelId(decision.getModelId());

            if (isFinished) {
                session.setFinished(true);
                sessionEntity.setFinished(true);
                sessionEntity.setCompletedAt(Instant.now());
                interviewSessionRepository.save(sessionEntity);

                try {
                    InterviewAnalysisResultDto analysisResult = analysisService.analyze(session);
                    persistAnalysis(sessionEntity, analysisResult);
                    backgroundJobPublisher.publishInterviewCompleted(
                            sessionEntity.getUser().getId(),
                            interviewId,
                            analysisResult.getOverallScore()
                    );
                } catch (Exception e) {
                    log.error("Failed to generate/persist analysis on interview completion: {}", e.getMessage(), e);
                }

                log.info("Interview session [{}] completed after {} turns action={} quality={} ai={}",
                        interviewId, nextIndex, decision.getNextAction(), decision.getAnswerQuality(), decision.isUsedAi());
                return response;
            }

            interviewSessionRepository.save(sessionEntity);
            log.info("Interview session [{}] progressed to index {} action={} quality={} provider={} model={}",
                    interviewId, nextIndex, decision.getNextAction(), decision.getAnswerQuality(),
                    decision.getProvider(), decision.getModelId());
            return response;
        } finally {
            session.getLock().unlock();
        }
    }

    private ModelProfile resolveInterviewModelProfile(AiProfile profile) {
        if (profile == AiProfile.SMART || profile == AiProfile.ULTRA || profile == AiProfile.AUTO) {
            return ModelProfile.builder()
                    .id("gateway-" + profile.name().toLowerCase())
                    .provider(com.tronai.ai.model.ModelProviderType.OLLAMA)
                    .providerModelName("gateway-" + profile.name().toLowerCase())
                    .displayName("Interview " + profile.name())
                    .enabled(true)
                    .build();
        }
        try {
            return aiProfileService.resolveModel(profile);
        } catch (org.springframework.web.server.ResponseStatusException ex) {
            return ModelProfile.builder()
                    .id("gateway-smart")
                    .provider(com.tronai.ai.model.ModelProviderType.OLLAMA)
                    .providerModelName("gateway-smart")
                    .displayName("Interview SMART")
                    .enabled(true)
                    .build();
        }
    }

    /**
     * Generates or fetches performance analysis for an interview session.
     */
    @Transactional
    public InterviewAnalysisResultDto getAnalysis(String interviewId) {
        // Enforce ownership if authenticated
        Optional<UserPrincipal> user = SecurityUtils.getCurrentUser();
        if (user.isPresent()) {
            InterviewSessionEntity entity = interviewSessionRepository.findById(interviewId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Interview session was not found"));
            if (!entity.getUser().getId().equals(user.get().getId())) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Interview session was not found");
            }
        }

        // Check if analysis is already persisted in MySQL
        Optional<InterviewAnalysisEntity> optAnalysis = interviewAnalysisRepository.findBySessionId(interviewId);
        if (optAnalysis.isPresent()) {
            InterviewSession session = sessionManager.getSession(interviewId);
            return mapEntityToAnalysisResult(optAnalysis.get(), session);
        }

        InterviewSession session = sessionManager.getSession(interviewId);
        session.getLock().lock();
        try {
            if (!session.isFinished()) {
                session.setFinished(true);
            }
            InterviewAnalysisResultDto result = analysisService.analyze(session);

            // Persist to MySQL
            InterviewSessionEntity sessionEntity = interviewSessionRepository.findById(interviewId).orElse(null);
            if (sessionEntity != null) {
                persistAnalysis(sessionEntity, result);
            }
            return result;
        } finally {
            session.getLock().unlock();
        }
    }

    public InterviewSession getSession(String interviewId) {
        return sessionManager.getSession(interviewId);
    }

    /**
     * Validates ownership and current turn index BEFORE calling Speech-to-Text
     * so unauthorized, nonexistent, finished, or stale requests cannot consume STT quota.
     */
    @Transactional(readOnly = true)
    public InterviewSession validateVoiceTurnAccess(String interviewId, Integer clientQuestionIndex) {
        InterviewSessionEntity sessionEntity = interviewSessionRepository.findById(interviewId)
                .orElseThrow(() -> new InterviewException(HttpStatus.NOT_FOUND, "Interview session was not found"));

        Optional<UserPrincipal> optUser = SecurityUtils.getCurrentUser();
        if (optUser.isPresent()
                && sessionEntity.getUser() != null
                && !sessionEntity.getUser().getId().equals(optUser.get().getId())) {
            throw new InterviewException(HttpStatus.NOT_FOUND, "Interview session was not found");
        }

        InterviewSession session = sessionManager.getSession(interviewId);
        session.getLock().lock();
        try {
            if (session.isFinished() || sessionEntity.isFinished()) {
                throw new InterviewException(HttpStatus.CONFLICT, "This interview has already ended");
            }
            if (clientQuestionIndex != null && clientQuestionIndex != session.getCurrentQuestionIndex()) {
                log.warn("Pre-STT stale index rejected for session [{}]. Client sent {}, Server current is {}",
                        interviewId, clientQuestionIndex, session.getCurrentQuestionIndex());
                throw new InterviewException(HttpStatus.CONFLICT, "This interview turn was already submitted");
            }
            return session;
        } finally {
            session.getLock().unlock();
        }
    }

    @Transactional(readOnly = true)
    public List<InterviewSummaryDto> listUserInterviews(Long userId) {
        List<InterviewSessionEntity> sessions = interviewSessionRepository.findByUserIdOrderByStartedAtDesc(userId);
        List<InterviewSummaryDto> results = new ArrayList<>();

        for (InterviewSessionEntity s : sessions) {
            InterviewConfigDto cfg = deserializeConfig(s.getConfigJson());
            Integer overallScore = null;
            if (s.getAnalysis() != null) {
                overallScore = s.getAnalysis().getOverallScore();
            }

            results.add(InterviewSummaryDto.builder()
                    .id(s.getId())
                    .companyName(cfg.getCompanyName())
                    .jobPosition(cfg.getJobPosition())
                    .interviewType(cfg.getType())
                    .difficulty(cfg.getDifficulty())
                    .currentQuestionIndex(s.getCurrentQuestionIndex())
                    .questionCount(s.getQuestionCount())
                    .finished(s.isFinished())
                    .overallScore(overallScore)
                    .aiProfile(s.getAiProfile() != null ? s.getAiProfile() : "FAST")
                    .modelId(s.getModelId() != null ? s.getModelId() : "tron-fast")
                    .locked(true)
                    .startedAt(s.getStartedAt())
                    .completedAt(s.getCompletedAt())
                    .build());
        }
        return results;
    }

    @Transactional(readOnly = true)
    public byte[] generateInterviewReportPdf(Long userId, String interviewId) {
        InterviewSessionEntity entity = interviewSessionRepository.findByIdAndUserId(interviewId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Interview session not found"));
        if (!entity.isFinished()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Interview is not completed yet");
        }

        InterviewAnalysisResultDto analysis;
        if (entity.getAnalysis() != null) {
            InterviewSession session = sessionManager.getSession(interviewId);
            analysis = mapEntityToAnalysisResult(entity.getAnalysis(), session);
        } else {
            analysis = getAnalysis(interviewId);
        }

        byte[] html = interviewReportService.buildReportHtml(analysis);
        try {
            // Production Gotenberg disables Chromium routes — use LibreOffice-first path.
            return gotenbergPdfClient.convertHtmlProductionSafe(html);
        } catch (Exception e) {
            log.error("Interview PDF generation failed for [{}]: {}", interviewId, e.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "PDF report generation is temporarily unavailable");
        }
    }

    @Transactional(readOnly = true)
    public InterviewDetailDto getUserInterviewDetail(Long userId, String interviewId) {
        InterviewSessionEntity s = interviewSessionRepository.findByIdAndUserId(interviewId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Interview session not found"));

        InterviewConfigDto cfg = deserializeConfig(s.getConfigJson());
        InterviewSession session = sessionManager.getSession(interviewId);

        InterviewAnalysisResultDto analysis = null;
        if (s.getAnalysis() != null) {
            analysis = mapEntityToAnalysisResult(s.getAnalysis(), session);
        }

        return InterviewDetailDto.builder()
                .id(s.getId())
                .config(cfg)
                .cvDocumentId(s.getCvDocumentId())
                .jobId(s.getJobId())
                .companyAnalysisId(s.getCompanyAnalysisId())
                .language(s.getLanguage() != null ? s.getLanguage() : (cfg != null ? cfg.getLanguage() : null))
                .currentQuestionIndex(s.getCurrentQuestionIndex())
                .questionCount(s.getQuestionCount())
                .finished(s.isFinished())
                .aiProfile(s.getAiProfile() != null ? s.getAiProfile() : "FAST")
                .modelId(s.getModelId() != null ? s.getModelId() : "tron-fast")
                .locked(true)
                .startedAt(s.getStartedAt())
                .completedAt(s.getCompletedAt())
                .transcript(session.getTranscript())
                .analysis(analysis)
                .build();
    }

    @Transactional
    public void deleteUserInterview(Long userId, String interviewId) {
        InterviewSessionEntity s = interviewSessionRepository.findByIdAndUserId(interviewId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Interview session not found"));
        interviewSessionRepository.delete(s);
        sessionManager.removeSession(interviewId);
    }

    /**
     * Starts a new practice session using the same CV/job/config as a previous interview.
     */
    @Transactional
    public InterviewStartResponse repeatInterview(Long userId, String interviewId) {
        InterviewSessionEntity previous = interviewSessionRepository.findByIdAndUserId(interviewId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Interview session not found"));
        InterviewConfigDto cfg = deserializeConfig(previous.getConfigJson());
        if (cfg == null) {
            cfg = new InterviewConfigDto();
        }
        if (previous.getCvDocumentId() != null) {
            cfg.setCvDocumentId(previous.getCvDocumentId());
        }
        if (previous.getJobId() != null) {
            cfg.setJobId(previous.getJobId());
        }
        if (previous.getLanguage() != null && (cfg.getLanguage() == null || cfg.getLanguage().isBlank())) {
            cfg.setLanguage(previous.getLanguage());
        }
        return startInterview(cfg);
    }

    private void persistAnalysis(InterviewSessionEntity sessionEntity, InterviewAnalysisResultDto result) {
        try {
            InterviewAnalysisEntity analysisEntity = InterviewAnalysisEntity.builder()
                    .session(sessionEntity)
                    .overallScore(result.getOverallScore())
                    .communicationScore(result.getCommunicationScore())
                    .japaneseScore(result.getJapaneseScore())
                    .technicalScore(result.getTechnicalScore())
                    .confidenceScore(result.getConfidenceScore())
                    .radarJson(serializeJson(result.getRadarData()))
                    .strongPointsJson(serializeJson(result.getStrongPoints()))
                    .weakPointsJson(serializeJson(result.getWeakPoints()))
                    .feedback(result.getAiOverallFeedback())
                    .starJson(serializeJson(result.getStarSuggestion()))
                    .suggestionsJson(serializeJson(result.getImprovementSuggestions()))
                    .examplesJson(serializeJson(result.getImprovedAnswerExamples()))
                    .createdAt(Instant.now())
                    .build();

            interviewAnalysisRepository.save(analysisEntity);
        } catch (Exception e) {
            log.warn("Could not save interview analysis entity: {}", e.getMessage());
        }
    }

    private InterviewAnalysisResultDto mapEntityToAnalysisResult(InterviewAnalysisEntity entity, InterviewSession session) {
        InterviewAnalysisResultDto dto = new InterviewAnalysisResultDto();
        dto.setInterviewId(entity.getSession().getId());
        InterviewConfigDto cfg = session.getConfig();
        if (cfg != null) {
            dto.setCompanyName(cfg.getCompanyName());
            dto.setJobPosition(cfg.getJobPosition());
            dto.setInterviewType(cfg.getType());
            dto.setDifficulty(cfg.getDifficulty());
        }
        dto.setOverallScore(entity.getOverallScore());
        dto.setCommunicationScore(entity.getCommunicationScore());
        dto.setJapaneseScore(entity.getJapaneseScore());
        dto.setTechnicalScore(entity.getTechnicalScore());
        dto.setConfidenceScore(entity.getConfidenceScore());
        dto.setAiOverallFeedback(entity.getFeedback());
        dto.setTranscript(session.getTranscript());

        try {
            dto.setRadarData(objectMapper.readValue(entity.getRadarJson(), objectMapper.getTypeFactory().constructCollectionType(List.class, RadarDataDto.class)));
            dto.setStrongPoints(objectMapper.readValue(entity.getStrongPointsJson(), objectMapper.getTypeFactory().constructCollectionType(List.class, String.class)));
            dto.setWeakPoints(objectMapper.readValue(entity.getWeakPointsJson(), objectMapper.getTypeFactory().constructCollectionType(List.class, String.class)));
            if (entity.getStarJson() != null && !entity.getStarJson().isBlank()) {
                dto.setStarSuggestion(objectMapper.readValue(entity.getStarJson(), StarSuggestionDto.class));
            }
            if (entity.getSuggestionsJson() != null && !entity.getSuggestionsJson().isBlank()) {
                dto.setImprovementSuggestions(objectMapper.readValue(entity.getSuggestionsJson(),
                        objectMapper.getTypeFactory().constructCollectionType(List.class, String.class)));
            }
            if (entity.getExamplesJson() != null && !entity.getExamplesJson().isBlank()) {
                dto.setImprovedAnswerExamples(objectMapper.readValue(entity.getExamplesJson(),
                        objectMapper.getTypeFactory().constructCollectionType(List.class, String.class)));
            }
        } catch (Exception e) {
            // keep defaults
        }

        return dto;
    }

    /**
     * When {@code companyAnalysisId} is set, load owned analysis and enrich interview config.
     * Does not invent confidential interview questions — only uses published research JSON.
     */
    private void applyCompanyAnalysisContext(Long userId, InterviewConfigDto config) {
        if (config.getCompanyAnalysisId() == null || config.getCompanyAnalysisId().isBlank()) {
            return;
        }
        CompanyAnalysisEntity analysis = companyAnalysisRepository
                .findByIdAndUser_Id(config.getCompanyAnalysisId(), userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Company analysis not found for current user"));
        if (config.getCompanyName() == null || config.getCompanyName().isBlank()) {
            config.setCompanyName(analysis.getCompanyName());
        }
        if (config.getCompanyNameJa() == null || config.getCompanyNameJa().isBlank()) {
            config.setCompanyNameJa(analysis.getCompanyName());
        }
        StringBuilder ctx = new StringBuilder();
        if (config.getJobDescription() != null && !config.getJobDescription().isBlank()) {
            ctx.append(config.getJobDescription()).append("\n");
        }
        ctx.append("Company analysis id=").append(analysis.getId())
                .append("; website=").append(analysis.getWebsiteUrl());
        if (analysis.getPreparationJson() != null && !analysis.getPreparationJson().isBlank()) {
            ctx.append("; preparation=").append(analysis.getPreparationJson());
        }
        if (analysis.getComparisonJson() != null && !analysis.getComparisonJson().isBlank()) {
            ctx.append("; comparison=").append(analysis.getComparisonJson());
        }
        config.setJobDescription(ctx.toString());
        if (config.getType() == null || config.getType().isBlank() || "general".equalsIgnoreCase(config.getType())) {
            config.setType("company-specific");
        }
    }

    /**
     * Enrich interview jobDescription with authenticated user's Candidate Profile.
     * Does not invent experience; only appends stored profile facts.
     */
    private void applyCandidateProfileContext(Long userId, InterviewConfigDto config) {
        Optional<CandidateProfileEntity> opt = candidateProfileService.findEntity(userId);
        if (opt.isEmpty()) {
            return;
        }
        CandidateProfileEntity p = opt.get();
        StringBuilder ctx = new StringBuilder();
        if (config.getJobDescription() != null && !config.getJobDescription().isBlank()) {
            ctx.append(config.getJobDescription()).append("\n");
        }
        ctx.append("Candidate profile facts (verified stored data only): ");
        if (p.getFullName() != null && !p.getFullName().isBlank()) ctx.append("name=").append(p.getFullName()).append("; ");
        if (p.getNameJa() != null && !p.getNameJa().isBlank()) ctx.append("nameJa=").append(p.getNameJa()).append("; ");
        if (p.getEducationJson() != null && !p.getEducationJson().isBlank() && !"[]".equals(p.getEducationJson())) {
            ctx.append("education=").append(trimForContext(p.getEducationJson(), 800)).append("; ");
        }
        if (p.getSkillsJson() != null && !p.getSkillsJson().isBlank() && !"[]".equals(p.getSkillsJson())) {
            ctx.append("skills=").append(trimForContext(p.getSkillsJson(), 500)).append("; ");
        }
        if (p.getProjectsJson() != null && !p.getProjectsJson().isBlank() && !"[]".equals(p.getProjectsJson())) {
            ctx.append("projects=").append(trimForContext(p.getProjectsJson(), 800)).append("; ");
        }
        if (p.getSelfPr() != null && !p.getSelfPr().isBlank()) {
            ctx.append("selfPr=").append(trimForContext(p.getSelfPr(), 600)).append("; ");
        }
        if (p.getCareerGoals() != null && !p.getCareerGoals().isBlank()) {
            ctx.append("careerGoals=").append(trimForContext(p.getCareerGoals(), 400)).append("; ");
        }
        config.setJobDescription(ctx.toString());
    }

    private static String trimForContext(String value, int max) {
        if (value == null) return "";
        String t = value.trim();
        return t.length() <= max ? t : t.substring(0, max) + "…";
    }

    /**
     * Interview Practice requires a signed-in, active account (LV-07).
     * Guest ownership is never synthesized: it would bypass quotas and data isolation.
     */
    private User resolveCurrentUser() {
        Optional<UserPrincipal> current = SecurityUtils.getCurrentUser();
        if (current.isEmpty()) {
            throw new InterviewException(HttpStatus.UNAUTHORIZED, "Sign in to start an interview");
        }
        UserPrincipal principal = current.get();
        User user = null;
        if (principal.getId() != null) {
            user = userRepository.findById(principal.getId()).orElse(null);
        }
        if (user == null && principal.getEmail() != null) {
            user = userRepository.findByEmailIgnoreCase(principal.getEmail()).orElse(null);
        }
        if (user == null) {
            throw new InterviewException(HttpStatus.UNAUTHORIZED, "Sign in to start an interview");
        }
        if (!user.isEnabled() || user.getSuspendedAt() != null) {
            throw new InterviewException(HttpStatus.FORBIDDEN, "Account is disabled");
        }
        return user;
    }

    /** Server-authoritative remaining-session counter for the dashboard (LV-07). */
    @Transactional(readOnly = true)
    public com.tronai.usage.UsagePolicyService.QuotaSnapshot interviewQuota(Long userId) {
        return usagePolicyService.interviewSnapshot(userId);
    }

    /**
     * Loads an unfinished session for resume. MySQL is authoritative; the in-memory
     * engine state is rebuilt from persisted messages when the process restarted.
     */
    @Transactional(readOnly = true)
    public InterviewDetailDto resumeUserInterview(Long userId, String interviewId) {
        InterviewDetailDto detail = getUserInterviewDetail(userId, interviewId);
        if (detail.isFinished()) {
            throw new InterviewException(HttpStatus.CONFLICT, "This interview has already ended");
        }
        return detail;
    }

    private String serializeJson(Object obj) {
        if (obj == null) return "{}";
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            return "{}";
        }
    }

    private void applyProviderTrace(InterviewSessionEntity entity) {
        GenerationTrace trace = GenerationTraceHolder.current();
        if (trace == null || entity == null) {
            return;
        }
        entity.setProviderType(trace.providerType().name());
        entity.setActualModelId(trace.actualModelId());
    }

    private InterviewConfigDto deserializeConfig(String json) {
        if (json == null || json.isBlank()) return new InterviewConfigDto();
        try {
            return objectMapper.readValue(json, InterviewConfigDto.class);
        } catch (Exception e) {
            return new InterviewConfigDto();
        }
    }
}
