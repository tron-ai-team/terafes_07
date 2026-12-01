package com.tronai.interview;

import com.tronai.auth.SecurityUtils;
import com.tronai.interview.dto.*;
import com.tronai.interview.service.InterviewService;
import com.tronai.stt.SpeechToTextProvider;
import com.tronai.stt.SttTranscriptionResult;
import com.tronai.language.ExperienceLanguage;
import com.tronai.tts.AudioStoreService;
import com.tronai.tts.SpeechSynthesisRouter;
import com.tronai.voice.VoiceException;
import com.tronai.voice.VoiceService;
import com.tronai.voice.dto.V1InterviewTranscribeResponse;
import com.tronai.voice.dto.V1VoiceAnswerResponse;
import com.tronai.voice.dto.VoiceLatencyDto;
import io.swagger.v3.oas.annotations.Operation;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.regex.Pattern;

/**
 * REST controller for interview lifecycle operations, history, and voice-assisted interview.
 */
@RestController
@RequestMapping("/api/v1/interviews")
@Tag(name = "Interview", description = "Interview simulation, progression, history, and analysis endpoints")
public class InterviewController {

    private static final Logger log = LoggerFactory.getLogger(InterviewController.class);
    private static final int MAX_AUDIO_UPLOAD_BYTES = 10 * 1024 * 1024;
    private static final long VOICE_ANSWER_TTS_BUDGET_MS = 45_000L;

    private final InterviewService interviewService;
    private final SpeechToTextProvider speechToTextProvider;
    private final SpeechSynthesisRouter speechSynthesisRouter;
    private final AudioStoreService audioStoreService;
    private final InterviewRateLimitGuard rateLimit;

    @Autowired
    public InterviewController(InterviewService interviewService,
                               SpeechToTextProvider speechToTextProvider,
                               SpeechSynthesisRouter speechSynthesisRouter,
                               AudioStoreService audioStoreService,
                               InterviewRateLimitGuard rateLimit) {
        this.interviewService = interviewService;
        this.speechToTextProvider = speechToTextProvider;
        this.speechSynthesisRouter = speechSynthesisRouter;
        this.audioStoreService = audioStoreService;
        this.rateLimit = rateLimit;
    }

    @PostMapping("/start")
    @Operation(summary = "Start interview", description = "Initializes an interview session and returns the opening question")
    public ResponseEntity<InterviewStartResponse> startInterview(@RequestBody(required = false) InterviewConfigDto config) {
        rateLimit.checkStart(SecurityUtils.getRequiredUserId());
        InterviewStartResponse response = interviewService.startInterview(config);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{interviewId}/answers")
    @Operation(summary = "Submit interview answer", description = "Submits a candidate answer and advances the interview question")
    public ResponseEntity<InterviewAnswerResponse> submitAnswer(
            @PathVariable("interviewId") String interviewId,
            @RequestBody InterviewAnswerRequest request) {
        rateLimit.checkTurn(SecurityUtils.getRequiredUserId());
        InterviewAnswerResponse response = interviewService.submitAnswer(
                interviewId,
                request != null ? request.getQuestionIndex() : null,
                request != null ? request.getAnswerText() : null
        );
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/{interviewId}/voice-transcribe", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Transcribe interview voice answer (STT only)", description = "Transcribes candidate voice input using the interview's locked language without advancing the interview or invoking standalone chat")
    public ResponseEntity<V1InterviewTranscribeResponse> transcribeVoiceAnswer(
            @PathVariable("interviewId") String interviewId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "question_index", required = false) Integer questionIndexSnake,
            @RequestParam(value = "questionIndex", required = false) Integer questionIndexCamel) {

        Integer questionIndex = questionIndexSnake != null ? questionIndexSnake : questionIndexCamel;
        rateLimit.checkTurn(SecurityUtils.getRequiredUserId());

        if (file == null || file.isEmpty()) {
            throw new VoiceException(HttpStatus.BAD_REQUEST, "The audio file is empty");
        }

        byte[] audioBytes;
        try {
            audioBytes = file.getBytes();
        } catch (IOException ex) {
            throw new VoiceException(HttpStatus.BAD_REQUEST, "Failed to read audio file", ex);
        }
        if (audioBytes.length == 0) {
            throw new VoiceException(HttpStatus.BAD_REQUEST, "The audio file is empty");
        }
        if (audioBytes.length > MAX_AUDIO_UPLOAD_BYTES) {
            throw new VoiceException(HttpStatus.PAYLOAD_TOO_LARGE, "Audio exceeds the 10MB upload limit");
        }

        com.tronai.interview.session.InterviewSession session =
                interviewService.validateVoiceTurnAccess(interviewId, questionIndex);
        com.tronai.ai.profile.AiProfile profile = com.tronai.ai.profile.AiProfile.fromString(session.getAiProfile());
        String sessionLanguage = ExperienceLanguage.parseOrDefault(
                session.getConfig() != null ? session.getConfig().getLanguage() : null,
                ExperienceLanguage.JA).code();

        long sttStarted = System.currentTimeMillis();
        SttTranscriptionResult sttResult = speechToTextProvider.transcribe(
                file.getOriginalFilename(),
                file.getContentType(),
                audioBytes,
                sessionLanguage,
                profile
        );
        int sttMs = (int) (System.currentTimeMillis() - sttStarted);

        String transcript = sttResult.getText() == null ? "" : sttResult.getText().trim();
        if (transcript.isEmpty()) {
            String empty = ExperienceLanguage.JA.code().equals(sessionLanguage)
                    ? "No Japanese speech was recognized"
                    : "No speech was recognized";
            throw new VoiceException(HttpStatus.UNPROCESSABLE_ENTITY, empty);
        }

        return ResponseEntity.ok(new V1InterviewTranscribeResponse(
                interviewId,
                transcript,
                sessionLanguage,
                new VoiceLatencyDto(sttMs, 0, 0, sttMs)
        ));
    }

    @PostMapping(value = "/{interviewId}/voice-answer", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Submit interview voice answer", description = "Transcribes voice answer, advances interview using shared progression engine, and synthesizes next question")
    public ResponseEntity<V1VoiceAnswerResponse> submitVoiceAnswer(
            @PathVariable("interviewId") String interviewId,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "question_index", required = false) Integer questionIndexSnake,
            @RequestParam(value = "questionIndex", required = false) Integer questionIndexCamel) {

        Integer questionIndex = questionIndexSnake != null ? questionIndexSnake : questionIndexCamel;
        rateLimit.checkTurn(SecurityUtils.getRequiredUserId());
        long totalStarted = System.currentTimeMillis();

        if (file == null || file.isEmpty()) {
            throw new VoiceException(HttpStatus.BAD_REQUEST, "The audio file is empty");
        }

        byte[] audioBytes;
        try {
            audioBytes = file.getBytes();
        } catch (IOException ex) {
            throw new VoiceException(HttpStatus.BAD_REQUEST, "Failed to read audio file", ex);
        }
        if (audioBytes.length == 0) {
            throw new VoiceException(HttpStatus.BAD_REQUEST, "The audio file is empty");
        }
        if (audioBytes.length > MAX_AUDIO_UPLOAD_BYTES) {
            throw new VoiceException(HttpStatus.PAYLOAD_TOO_LARGE, "Audio exceeds the 10MB upload limit");
        }

        // 1. Validate ownership and turn index BEFORE calling external STT provider
        com.tronai.interview.session.InterviewSession session =
                interviewService.validateVoiceTurnAccess(interviewId, questionIndex);
        com.tronai.ai.profile.AiProfile profile = com.tronai.ai.profile.AiProfile.fromString(session.getAiProfile());
        String sessionLanguage = ExperienceLanguage.parseOrDefault(
                session.getConfig() != null ? session.getConfig().getLanguage() : null,
                ExperienceLanguage.JA).code();

        long sttStarted = System.currentTimeMillis();
        SttTranscriptionResult sttResult = speechToTextProvider.transcribe(
                file.getOriginalFilename(),
                file.getContentType(),
                audioBytes,
                sessionLanguage,
                profile
        );
        int sttMs = (int) (System.currentTimeMillis() - sttStarted);

        String transcript = sttResult.getText() == null ? "" : sttResult.getText().trim();
        if (transcript.isEmpty()) {
            String empty = ExperienceLanguage.JA.code().equals(sessionLanguage)
                    ? "No Japanese speech was recognized"
                    : "No speech was recognized";
            throw new VoiceException(HttpStatus.UNPROCESSABLE_ENTITY, empty);
        }

        // 2. Submit to shared authoritative InterviewService progression engine
        long llmStarted = System.currentTimeMillis();
        InterviewAnswerResponse answerResponse = interviewService.submitAnswer(
                interviewId,
                questionIndex,
                transcript
        );
        int llmMs = (int) (System.currentTimeMillis() - llmStarted);

        // 3. Synthesize speech if interview continues (using shared SpeechSynthesisRouter without blocking JA+English terms)
        String audioUrl = "";
        int ttsMs = 0;
        boolean speechSupported = false;
        boolean browserSpeechFallback = false;
        String speechDetail = null;
        String ttsProvider = null;

        String nextQuestionText = (answerResponse.getAiFollowUpMessage() != null)
                ? answerResponse.getAiFollowUpMessage().getText()
                : "";

        if (!answerResponse.isFinished() && !nextQuestionText.isBlank()) {
            long elapsedBeforeTts = System.currentTimeMillis() - totalStarted;
            if (elapsedBeforeTts > VOICE_ANSWER_TTS_BUDGET_MS) {
                log.warn("Skipping interview follow-up TTS for session {} after {}ms budget",
                        interviewId, elapsedBeforeTts);
                browserSpeechFallback = true;
                ttsProvider = "browser";
                speechDetail = "Voice synthesis timed out within turn budget. Browser speech or text can be used.";
            } else {
                String spoken = VoiceService.speakable(nextQuestionText, sessionLanguage);
                try {
                    long ttsStarted = System.currentTimeMillis();
                    var outcome = speechSynthesisRouter.synthesizeBest(spoken, sessionLanguage);
                    ttsMs = (int) (System.currentTimeMillis() - ttsStarted);
                    if (outcome.isPresent()) {
                        String clipId = audioStoreService.storeClip(outcome.get().audio());
                        audioUrl = "/api/v1/voice/audio/" + clipId;
                        ttsProvider = outcome.get().providerId();
                        speechSupported = true;
                        speechDetail = "Server speech via " + ttsProvider;
                    } else {
                        browserSpeechFallback = true;
                        ttsProvider = "browser";
                        speechDetail = speechSynthesisRouter.capability(sessionLanguage).detail();
                    }
                } catch (Exception ttsFailure) {
                    // Never let TTS failure destroy a successful interview answer turn, and expose fallback truthfully.
                    log.warn("Interview TTS failed for session {}: {}",
                            interviewId, ttsFailure.getMessage());
                    ttsMs = 0;
                    browserSpeechFallback = true;
                    ttsProvider = "browser";
                    speechDetail = "Server TTS failed; browser speech or text fallback can be used.";
                }
            }
        }

        int totalMs = (int) (System.currentTimeMillis() - totalStarted);
        VoiceLatencyDto latency = new VoiceLatencyDto(sttMs, llmMs, ttsMs, totalMs);

        V1VoiceAnswerResponse response = new V1VoiceAnswerResponse();
        response.setInterviewId(interviewId);
        response.setTranscript(transcript);
        response.setNextQuestionText(nextQuestionText);
        response.setNextQuestionIndex(answerResponse.getNextQuestionIndex());
        response.setFinished(answerResponse.isFinished());
        response.setAudioUrl(audioUrl);
        response.setAudioContentType("audio/wav");
        response.setSpeechSupported(speechSupported);
        response.setSpeechDetail(speechDetail);
        response.setBrowserSpeechFallback(browserSpeechFallback);
        response.setTtsProvider(ttsProvider);
        response.setLatencyMs(latency);

        return ResponseEntity.ok(response);
    }

    @GetMapping("/{interviewId}/analysis")
    @Operation(summary = "Get interview analysis", description = "Returns performance evaluation scores and feedback for the session")
    public ResponseEntity<InterviewAnalysisResultDto> getAnalysis(@PathVariable("interviewId") String interviewId) {
        InterviewAnalysisResultDto response = interviewService.getAnalysis(interviewId);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{interviewId}/report.pdf")
    @Operation(summary = "Download interview PDF report", description = "Returns a PDF performance report for the authenticated owner")
    public ResponseEntity<byte[]> downloadReport(@PathVariable("interviewId") String interviewId) {
        Long userId = SecurityUtils.getRequiredUserId();
        byte[] pdf = interviewService.generateInterviewReportPdf(userId, interviewId);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header("Content-Disposition", "attachment; filename=\"interview-report-" + interviewId + ".pdf\"")
                .body(pdf);
    }

    /** Remaining daily interview sessions (server-authoritative, LV-07). */
    @GetMapping("/quota")
    @Operation(summary = "Get interview quota", description = "Returns the authenticated user's remaining daily interview sessions")
    public ResponseEntity<java.util.Map<String, Object>> getQuota() {
        Long userId = SecurityUtils.getRequiredUserId();
        var snapshot = interviewService.interviewQuota(userId);
        java.util.Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("dailyLimit", snapshot.limit());
        body.put("used", snapshot.used());
        body.put("remainingSessions", snapshot.remaining());
        body.put("resetAt", snapshot.resetAt());
        body.put("unlimited", snapshot.unlimited());
        body.put("resetsAt", snapshot.resetsAt());
        body.put("timezone", snapshot.timezone());
        return ResponseEntity.ok(body);
    }

    /** Resume an interrupted interview owned by the authenticated user (LV-06). */
    @GetMapping("/{interviewId}/resume")
    @Operation(summary = "Resume interview", description = "Returns configuration and transcript so an unfinished session can continue")
    public ResponseEntity<InterviewDetailDto> resumeInterview(@PathVariable("interviewId") String interviewId) {
        Long userId = SecurityUtils.getRequiredUserId();
        return ResponseEntity.ok(interviewService.resumeUserInterview(userId, interviewId));
    }

    @GetMapping
    @Operation(summary = "List user interviews", description = "Retrieves all interview sessions belonging to the authenticated user")
    public ResponseEntity<List<InterviewSummaryDto>> listInterviews() {
        Long userId = SecurityUtils.getRequiredUserId();
        return ResponseEntity.ok(interviewService.listUserInterviews(userId));
    }

    @GetMapping("/{interviewId}")
    @Operation(summary = "Get interview session detail", description = "Retrieves interview configuration and full transcript")
    public ResponseEntity<InterviewDetailDto> getInterviewDetail(@PathVariable("interviewId") String interviewId) {
        Long userId = SecurityUtils.getRequiredUserId();
        return ResponseEntity.ok(interviewService.getUserInterviewDetail(userId, interviewId));
    }

    @DeleteMapping("/{interviewId}")
    @Operation(summary = "Delete interview history", description = "Deletes an interview session owned by the authenticated user")
    public ResponseEntity<java.util.Map<String, String>> deleteInterview(@PathVariable("interviewId") String interviewId) {
        Long userId = SecurityUtils.getRequiredUserId();
        interviewService.deleteUserInterview(userId, interviewId);
        return ResponseEntity.ok(java.util.Map.of("detail", "Interview session deleted successfully"));
    }

    @PostMapping("/{interviewId}/repeat")
    @Operation(summary = "Repeat interview scenario", description = "Starts a new interview using the same CV/job/config as a previous session")
    public ResponseEntity<InterviewStartResponse> repeatInterview(@PathVariable("interviewId") String interviewId) {
        Long userId = SecurityUtils.getRequiredUserId();
        return ResponseEntity.ok(interviewService.repeatInterview(userId, interviewId));
    }
}
