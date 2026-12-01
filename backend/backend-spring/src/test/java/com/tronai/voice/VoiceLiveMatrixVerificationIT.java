package com.tronai.voice;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.tronai.auth.JwtService;
import com.tronai.interview.dto.InterviewAnswerRequest;
import com.tronai.interview.dto.InterviewConfigDto;
import com.tronai.interview.dto.InterviewStartResponse;
import com.tronai.user.User;
import com.tronai.user.UserRepository;
import com.tronai.voice.dto.V1InterviewTranscribeResponse;
import com.tronai.voice.dto.V1VoiceAnswerResponse;
import com.tronai.voice.dto.V1VoiceTurnResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Bounded live AI provider acceptance verification for the 16-row Bilingual Voice Matrix
 * (Levels 13 & 14). Disabled by default in CI; enabled explicitly via
 * {@code -Dtron.live.voice.matrix=true}.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@EnabledIfSystemProperty(named = "tron.live.voice.matrix", matches = "true")
@TestPropertySource(properties = {
        "stt.base-url=",
        "stt.prefer-local=false",
        "stt.groq-enabled=true",
        "stt.groq-model=whisper-large-v3-turbo",
        "stt.groq-timeout-seconds=60",
        "tts.gemini.enabled=true",
        "tts.gemini.model=gemini-3.8-flash-lite-tts",
        "tts.gemini.voice=Algenib",
        "tts.gemini.timeout-seconds=45",
        "tts.groq.enabled=false",
        "voicevox.base-url=",
        "tron.ai.rtx-smart-mode-enabled=true",
        "tron.ai.gtx-fast-mode-enabled=true",
        "tron.hybrid.assume-local-healthy=false",
        "tron.usage.interview-daily-limit=3"
})
class VoiceLiveMatrixVerificationIT {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private UserRepository userRepository;

    private final ObjectMapper objectMapper = new ObjectMapper().enable(SerializationFeature.INDENT_OUTPUT);

    private String authFor(String email) {
        User u = userRepository.findByEmailIgnoreCase(email)
                .orElseGet(() -> userRepository.save(User.builder()
                        .email(email)
                        .displayName(email.split("@")[0])
                        .role("USER")
                        .enabled(true)
                        .createdAt(Instant.now())
                        .updatedAt(Instant.now())
                        .build()));
        return "Bearer " + jwtService.generateAccessToken(u.getId(), u.getEmail(), u.getRole(), u.getDisplayName());
    }

    private byte[] loadProbeWav(String propName) throws Exception {
        String path = System.getProperty(propName);
        assertThat(path).as("System property %s must point to spoken probe WAV", propName).isNotBlank();
        byte[] bytes = Files.readAllBytes(Path.of(path));
        assertThat(bytes.length).isGreaterThan(1000);
        return bytes;
    }

    private static void pauseForProvider() throws InterruptedException {
        Thread.sleep(1500);
    }

    private byte[] assertWavClipDownloadable(String audioUrl, String authHeader) throws Exception {
        assertThat(audioUrl).isNotBlank().startsWith("/api/v1/voice/audio/");
        MvcResult audioRes = mockMvc.perform(get(audioUrl).header("Authorization", authHeader))
                .andExpect(status().isOk())
                .andReturn();
        byte[] wav = audioRes.getResponse().getContentAsByteArray();
        assertThat(wav.length).isGreaterThan(4096);
        assertThat(new String(wav, 0, 4)).isEqualTo("RIFF");
        assertThat(new String(wav, 8, 4)).isEqualTo("WAVE");
        return wav;
    }

    @Test
    void executesFullSixteenRowLiveBilingualVoiceMatrix() throws Exception {
        byte[] enWav = loadProbeWav("tron.probe.en.wav");
        byte[] jaWav = loadProbeWav("tron.probe.ja.wav");

        // 0. Health verification under production-equivalent flags
        MvcResult healthRes = mockMvc.perform(get("/health")).andExpect(status().isOk()).andReturn();
        JsonNode healthJson = objectMapper.readTree(healthRes.getResponse().getContentAsString());
        assertThat(healthJson.path("stt").asText()).isEqualTo("reachable");
        assertThat(healthJson.path("tts").asText()).isEqualTo("reachable");

        List<Map<String, Object>> rows = new ArrayList<>();
        String standaloneAuth = authFor("matrix-standalone@tronai.local");

        // 1-4: Standalone Voice x {en, ja} x {auto, manual}, 2 consecutive turns each
        String[][] standaloneCases = {
                {"Standalone Voice", "en", "auto", "BALANCED"},
                {"Standalone Voice", "en", "manual", "QUICK"},
                {"Standalone Voice", "ja", "auto", "BALANCED"},
                {"Standalone Voice", "ja", "manual", "DEEP"}
        };
        for (String[] sc : standaloneCases) {
            String lang = sc[1];
            String mode = sc[2];
            String pool = sc[3];
            byte[] wavInput = "en".equals(lang) ? enWav : jaWav;

            // Turn 1
            long t1Start = System.currentTimeMillis();
            MvcResult r1 = mockMvc.perform(multipart("/api/v1/voice/turn")
                            .file(new MockMultipartFile("file", "mic.wav", "audio/wav", wavInput))
                            .param("language", lang)
                            .param("aiProfile", pool)
                            .header("Authorization", standaloneAuth))
                    .andExpect(status().isOk())
                    .andReturn();
            long t1Wall = System.currentTimeMillis() - t1Start;
            V1VoiceTurnResponse v1 = objectMapper.readValue(r1.getResponse().getContentAsString(), V1VoiceTurnResponse.class);
            assertThat(v1.getTranscript()).isNotBlank();
            assertThat(v1.getReply()).isNotBlank();
            assertThat(v1.getLanguage()).isEqualTo(lang);
            assertThat(v1.isSpeechSupported()).isTrue();
            byte[] wav1 = assertWavClipDownloadable(v1.getAudioUrl(), standaloneAuth);

            pauseForProvider();

            // Turn 2 reusing sessionId (proves consecutive turns in Auto and Manual modes)
            long t2Start = System.currentTimeMillis();
            MvcResult r2 = mockMvc.perform(multipart("/api/v1/voice/turn")
                            .file(new MockMultipartFile("file", "mic.wav", "audio/wav", wavInput))
                            .param("sessionId", v1.getSessionId())
                            .param("language", lang)
                            .param("aiProfile", pool)
                            .header("Authorization", standaloneAuth))
                    .andExpect(status().isOk())
                    .andReturn();
            long t2Wall = System.currentTimeMillis() - t2Start;
            V1VoiceTurnResponse v2 = objectMapper.readValue(r2.getResponse().getContentAsString(), V1VoiceTurnResponse.class);
            assertThat(v2.getSessionId()).isEqualTo(v1.getSessionId());
            assertThat(v2.getTranscript()).isNotBlank();
            assertThat(v2.getReply()).isNotBlank();
            byte[] wav2 = assertWavClipDownloadable(v2.getAudioUrl(), standaloneAuth);

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("experience", sc[0]);
            row.put("language", lang);
            row.put("mode", mode);
            row.put("pool", pool);
            row.put("turnsCompleted", 2);
            row.put("turn1Transcript", v1.getTranscript());
            row.put("turn1Reply", v1.getReply());
            row.put("turn1AudioBytes", wav1.length);
            row.put("turn1LatencyMs", v1.getLatencyMs());
            row.put("turn1WallMs", t1Wall);
            row.put("turn2AudioBytes", wav2.length);
            row.put("turn2LatencyMs", v2.getLatencyMs());
            row.put("turn2WallMs", t2Wall);
            row.put("ttsProvider", v1.getTtsProvider());
            row.put("engineModel", v1.getEngineModel());
            row.put("provider", v1.getProvider());
            rows.add(row);
            pauseForProvider();
        }

        // 5-16: Interview Practice x {FRIENDLY, PROFESSIONAL, BOSS_BATTLE} x {en, ja} x {auto, manual}
        // Isolated test users respect the strict 3-session daily quota cleanly.
        String[] difficulties = {"FRIENDLY", "PROFESSIONAL", "BOSS_BATTLE"};
        int userIdx = 1;
        int sessionsStartedForCurrentUser = 0;
        String currentInterviewAuth = authFor("matrix-iv-" + userIdx + "@tronai.local");

        for (String diff : difficulties) {
            for (String lang : new String[]{"en", "ja"}) {
                for (String mode : new String[]{"auto", "manual"}) {
                    if (sessionsStartedForCurrentUser >= 3) {
                        // Also prove the 4th start on user 1 enforces daily quota (429)
                        if (userIdx == 1) {
                            InterviewConfigDto overQuota = new InterviewConfigDto();
                            overQuota.setCompanyName("TRON Quota Check");
                            overQuota.setJobPosition("Backend Engineer");
                            overQuota.setDifficulty(diff);
                            overQuota.setMode(mode);
                            overQuota.setLanguage("en".equals(lang) ? "english" : "japanese");
                            overQuota.setQuestionCount(2);
                            mockMvc.perform(post("/api/v1/interviews/start")
                                            .header("Authorization", currentInterviewAuth)
                                            .contentType(MediaType.APPLICATION_JSON)
                                            .content(objectMapper.writeValueAsString(overQuota)))
                                    .andExpect(status().isTooManyRequests());
                        }
                        userIdx += 1;
                        sessionsStartedForCurrentUser = 0;
                        currentInterviewAuth = authFor("matrix-iv-" + userIdx + "@tronai.local");
                    }

                    InterviewConfigDto cfg = new InterviewConfigDto();
                    cfg.setCompanyName("TRON Cloud Inc.");
                    cfg.setJobPosition("Software Engineer");
                    cfg.setType("technical");
                    cfg.setDifficulty(diff);
                    cfg.setMode(mode);
                    cfg.setAnswerMode("voice");
                    cfg.setLanguage("en".equals(lang) ? "english" : "japanese");
                    cfg.setQuestionCount(2);

                    MvcResult startRes = mockMvc.perform(post("/api/v1/interviews/start")
                                    .header("Authorization", currentInterviewAuth)
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(objectMapper.writeValueAsString(cfg)))
                            .andExpect(status().isOk())
                            .andReturn();
                    sessionsStartedForCurrentUser += 1;
                    InterviewStartResponse started = objectMapper.readValue(
                            startRes.getResponse().getContentAsString(), InterviewStartResponse.class);
                    String interviewId = started.getInterviewId();
                    byte[] wavInput = "en".equals(lang) ? enWav : jaWav;

                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("experience", diff + " Interview");
                    row.put("language", lang);
                    row.put("mode", mode);
                    row.put("interviewId", interviewId);

                    if ("auto".equals(mode)) {
                        // Turn 1 via /voice-answer
                        long t1 = System.currentTimeMillis();
                        MvcResult a1 = mockMvc.perform(multipart("/api/v1/interviews/" + interviewId + "/voice-answer")
                                        .file(new MockMultipartFile("file", "mic.wav", "audio/wav", wavInput))
                                        .param("questionIndex", "0")
                                        .header("Authorization", currentInterviewAuth))
                                .andExpect(status().isOk())
                                .andReturn();
                        long t1Wall = System.currentTimeMillis() - t1;
                        V1VoiceAnswerResponse r1 = objectMapper.readValue(
                                a1.getResponse().getContentAsString(), V1VoiceAnswerResponse.class);
                        assertThat(r1.getTranscript()).isNotBlank();
                        assertThat(r1.getNextQuestionText()).isNotBlank();
                        assertThat(r1.getNextQuestionIndex()).isEqualTo(1);
                        assertThat(r1.isFinished()).isFalse();
                        byte[] clip1 = assertWavClipDownloadable(r1.getAudioUrl(), currentInterviewAuth);

                        pauseForProvider();

                        // Turn 2 via /voice-answer -> completes session
                        long t2 = System.currentTimeMillis();
                        MvcResult a2 = mockMvc.perform(multipart("/api/v1/interviews/" + interviewId + "/voice-answer")
                                        .file(new MockMultipartFile("file", "mic.wav", "audio/wav", wavInput))
                                        .param("questionIndex", "1")
                                        .header("Authorization", currentInterviewAuth))
                                .andExpect(status().isOk())
                                .andReturn();
                        long t2Wall = System.currentTimeMillis() - t2;
                        V1VoiceAnswerResponse r2 = objectMapper.readValue(
                                a2.getResponse().getContentAsString(), V1VoiceAnswerResponse.class);
                        assertThat(r2.getTranscript()).isNotBlank();
                        assertThat(r2.isFinished()).isTrue();

                        MvcResult analysisRes = mockMvc.perform(get("/api/v1/interviews/" + interviewId + "/analysis")
                                        .header("Authorization", currentInterviewAuth))
                                .andExpect(status().isOk())
                                .andReturn();
                        JsonNode analysisJson = objectMapper.readTree(analysisRes.getResponse().getContentAsString());
                        assertThat(analysisJson.path("overallScore").asInt()).isGreaterThan(0);

                        row.put("turnsCompleted", 2);
                        row.put("turn1Transcript", r1.getTranscript());
                        row.put("nextQuestionText", r1.getNextQuestionText());
                        row.put("turn1AudioBytes", clip1.length);
                        row.put("ttsProvider", r1.getTtsProvider());
                        row.put("turn1LatencyMs", r1.getLatencyMs());
                        row.put("turn1WallMs", t1Wall);
                        row.put("turn2WallMs", t2Wall);
                        row.put("overallScore", analysisJson.path("overallScore").asInt());
                    } else {
                        // Manual Mode: STT-only /voice-transcribe -> /answers -> /demo/voice/speak
                        long sttStart = System.currentTimeMillis();
                        MvcResult sttRes = mockMvc.perform(multipart("/api/v1/interviews/" + interviewId + "/voice-transcribe")
                                        .file(new MockMultipartFile("file", "mic.wav", "audio/wav", wavInput))
                                        .param("questionIndex", "0")
                                        .header("Authorization", currentInterviewAuth))
                                .andExpect(status().isOk())
                                .andReturn();
                        long sttWall = System.currentTimeMillis() - sttStart;
                        V1InterviewTranscribeResponse sttDto = objectMapper.readValue(
                                sttRes.getResponse().getContentAsString(), V1InterviewTranscribeResponse.class);
                        assertThat(sttDto.getTranscript()).isNotBlank();
                        assertThat(sttDto.getLanguage()).isEqualTo(lang);
                        assertThat(sttDto.getLatencyMs().getLlm()).isEqualTo(0);
                        assertThat(sttDto.getLatencyMs().getTts()).isEqualTo(0);

                        long llmStart = System.currentTimeMillis();
                        MvcResult ans1 = mockMvc.perform(post("/api/v1/interviews/" + interviewId + "/answers")
                                        .header("Authorization", currentInterviewAuth)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(
                                                new InterviewAnswerRequest(0, sttDto.getTranscript()))))
                                .andExpect(status().isOk())
                                .andReturn();
                        long llmWall = System.currentTimeMillis() - llmStart;
                        JsonNode ans1Json = objectMapper.readTree(ans1.getResponse().getContentAsString());
                        String nextQ = ans1Json.path("aiFollowUpMessage").path("text").asText();
                        assertThat(nextQ).isNotBlank();

                        long ttsStart = System.currentTimeMillis();
                        MvcResult speakRes = mockMvc.perform(post("/demo/voice/speak")
                                        .header("Authorization", currentInterviewAuth)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(
                                                Map.of("text", nextQ, "language", lang))))
                                .andExpect(status().isOk())
                                .andReturn();
                        long ttsWall = System.currentTimeMillis() - ttsStart;
                        byte[] speakWav = speakRes.getResponse().getContentAsByteArray();
                        assertThat(speakWav.length).isGreaterThan(4096);
                        assertThat(new String(speakWav, 0, 4)).isEqualTo("RIFF");

                        pauseForProvider();

                        // Turn 2 via /voice-transcribe -> /answers -> completes session
                        MvcResult sttRes2 = mockMvc.perform(multipart("/api/v1/interviews/" + interviewId + "/voice-transcribe")
                                        .file(new MockMultipartFile("file", "mic.wav", "audio/wav", wavInput))
                                        .param("questionIndex", "1")
                                        .header("Authorization", currentInterviewAuth))
                                .andExpect(status().isOk())
                                .andReturn();
                        V1InterviewTranscribeResponse sttDto2 = objectMapper.readValue(
                                sttRes2.getResponse().getContentAsString(), V1InterviewTranscribeResponse.class);
                        assertThat(sttDto2.getTranscript()).isNotBlank();

                        MvcResult ans2 = mockMvc.perform(post("/api/v1/interviews/" + interviewId + "/answers")
                                        .header("Authorization", currentInterviewAuth)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(objectMapper.writeValueAsString(
                                                new InterviewAnswerRequest(1, sttDto2.getTranscript()))))
                                .andExpect(status().isOk())
                                .andReturn();
                        JsonNode ans2Json = objectMapper.readTree(ans2.getResponse().getContentAsString());
                        assertThat(ans2Json.path("isFinished").asBoolean()).isTrue();

                        MvcResult analysisRes = mockMvc.perform(get("/api/v1/interviews/" + interviewId + "/analysis")
                                        .header("Authorization", currentInterviewAuth))
                                .andExpect(status().isOk())
                                .andReturn();
                        JsonNode analysisJson = objectMapper.readTree(analysisRes.getResponse().getContentAsString());
                        assertThat(analysisJson.path("overallScore").asInt()).isGreaterThan(0);

                        row.put("turnsCompleted", 2);
                        row.put("turn1Transcript", sttDto.getTranscript());
                        row.put("nextQuestionText", nextQ);
                        row.put("turn1AudioBytes", speakWav.length);
                        row.put("sttWallMs", sttWall);
                        row.put("llmWallMs", llmWall);
                        row.put("ttsWallMs", ttsWall);
                        row.put("totalWallMs", sttWall + llmWall + ttsWall);
                        row.put("overallScore", analysisJson.path("overallScore").asInt());
                    }

                    rows.add(row);
                    pauseForProvider();
                }
            }
        }

        assertThat(rows).hasSize(16);
        Map<String, Object> report = new LinkedHashMap<>();
        report.put("timestamp", Instant.now().toString());
        report.put("health", healthJson);
        report.put("rowsPassed", rows.size());
        report.put("rows", rows);
        Path reportPath = Path.of("target", "live-voice-matrix-report.json");
        Files.createDirectories(reportPath.getParent());
        Files.writeString(reportPath, objectMapper.writeValueAsString(report));
    }
}
