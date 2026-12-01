package com.tronai.interview;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tronai.ai.AiProvider;
import com.tronai.ai.ChatGenerationResult;
import com.tronai.interview.dto.InterviewConfigDto;
import com.tronai.interview.dto.InterviewStartResponse;
import com.tronai.stt.SpeechToTextProvider;
import com.tronai.stt.SttTranscriptionResult;
import com.tronai.tts.TextToSpeechProvider;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@org.springframework.security.test.context.support.WithMockUser
class InterviewVoiceAnswerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private com.tronai.auth.JwtService jwtService;

    @Autowired
    private com.tronai.user.UserRepository userRepository;

    private String authHeader;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @MockitoBean
    private SpeechToTextProvider speechToTextProvider;

    @MockitoBean
    private TextToSpeechProvider textToSpeechProvider;

    @MockitoBean
    private AiProvider aiProvider;

    private static final byte[] FAKE_WAV = new byte[]{
            'R', 'I', 'F', 'F', 36, 0, 0, 0, 'W', 'A', 'V', 'E', 'f', 'm', 't', ' '
    };

    @org.junit.jupiter.api.BeforeEach
    void setUp() {
        com.tronai.user.User u = userRepository.findByEmailIgnoreCase("voice-tester@tron.ai")
                .orElseGet(() -> userRepository.save(com.tronai.user.User.builder()
                        .email("voice-tester@tron.ai")
                        .displayName("Voice Tester")
                        .role("USER")
                        .enabled(true)
                        .createdAt(java.time.Instant.now())
                        .updatedAt(java.time.Instant.now())
                        .build()));
        authHeader = "Bearer " + jwtService.generateAccessToken(u.getId(), u.getEmail(), u.getRole(), u.getDisplayName());
        org.mockito.Mockito.lenient().when(textToSpeechProvider.isAvailable()).thenReturn(true);
    }

    @Test
    @DisplayName("Voice answer advances interview question and produces synthesized question audio")
    void voiceAnswerAdvancesQuestion() throws Exception {
        when(aiProvider.generate(any()))
                .thenReturn(ChatGenerationResult.builder()
                        .text("これまでに最も困難だった技術的な課題は何ですか？")
                        .truncated(false)
                        .build());

        when(speechToTextProvider.transcribe(any(), any(), any(), any(), any()))
                .thenReturn(new SttTranscriptionResult("大学でマイクロサービスの開発を経験しました。", 3.0, "ja"));

        when(textToSpeechProvider.synthesize(anyString())).thenReturn(FAKE_WAV);

        // 1. Start interview with 2 questions
        InterviewConfigDto config = new InterviewConfigDto();
        config.setQuestionCount(2);
        config.setCompanyName("LINEヤフー");
        config.setJobPosition("バックエンドエンジニア");

        MvcResult startResult = mockMvc.perform(post("/api/v1/interviews/start")
                        .header("Authorization", authHeader)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(config)))
                .andExpect(status().isOk())
                .andReturn();

        InterviewStartResponse startResponse = objectMapper.readValue(
                startResult.getResponse().getContentAsString(), InterviewStartResponse.class
        );
        String interviewId = startResponse.getInterviewId();

        // 2. Submit voice answer for Q0
        MockMultipartFile file = new MockMultipartFile(
                "file", "answer.wav", "audio/wav", FAKE_WAV
        );

        mockMvc.perform(multipart("/api/v1/interviews/{id}/voice-answer", interviewId)
                        .file(file)
                        .header("Authorization", authHeader)
                        .param("question_index", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.interviewId").value(interviewId))
                .andExpect(jsonPath("$.transcript").value("大学でマイクロサービスの開発を経験しました。"))
                .andExpect(jsonPath("$.nextQuestionIndex").value(1))
                .andExpect(jsonPath("$.isFinished").value(false))
                .andExpect(jsonPath("$.audio_url").isNotEmpty())
                .andExpect(jsonPath("$.audioContentType").value("audio/wav"))
                .andExpect(jsonPath("$.latency_ms.stt").exists())
                .andExpect(jsonPath("$.latency_ms.llm").exists())
                .andExpect(jsonPath("$.latency_ms.tts").exists());

        // 3. Stale index check: submitting Q0 again must fail with 409 Conflict
        mockMvc.perform(multipart("/api/v1/interviews/{id}/voice-answer", interviewId)
                        .file(file)
                        .header("Authorization", authHeader)
                        .param("question_index", "0"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("This interview turn was already submitted"));

        // 4. Submit voice answer for Q1 -> completes the 2-question interview
        mockMvc.perform(multipart("/api/v1/interviews/{id}/voice-answer", interviewId)
                        .file(file)
                        .header("Authorization", authHeader)
                        .param("question_index", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nextQuestionIndex").value(2))
                .andExpect(jsonPath("$.isFinished").value(true))
                .andExpect(jsonPath("$.audio_url").value(""));
    }

    @Test
    @DisplayName("Voice answer rejects empty audio with HTTP 400")
    void voiceAnswerRejectsEmptyAudio() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file", "empty.wav", "audio/wav", new byte[0]
        );

        mockMvc.perform(multipart("/api/v1/interviews/{id}/voice-answer", "test-session")
                        .file(file)
                        .header("Authorization", authHeader)
                        .param("question_index", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("The audio file is empty"));
    }

    @Test
    @DisplayName("Voice answer returns 404 for nonexistent interview")
    void voiceAnswerUnknownInterview404() throws Exception {
        when(speechToTextProvider.transcribe(any(), any(), any(), any(), any()))
                .thenReturn(new SttTranscriptionResult("回答テキスト", 2.0, "ja"));

        MockMultipartFile file = new MockMultipartFile(
                "file", "answer.wav", "audio/wav", FAKE_WAV
        );

        mockMvc.perform(multipart("/api/v1/interviews/{id}/voice-answer", "unknown-id")
                        .file(file)
                        .header("Authorization", authHeader)
                        .param("question_index", "0"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Interview session was not found"));
        verify(speechToTextProvider, never()).transcribe(any(), any(), any(), any(), any());
    }

    @Test
    @DisplayName("POST /voice-transcribe transcribes EN interview using 'en' without standalone AI/TTS or turn advance")
    void voiceTranscribeEnglishUsesSessionLanguageOnly() throws Exception {
        when(speechToTextProvider.transcribe(any(), any(), any(), eq("en"), any()))
                .thenReturn(new SttTranscriptionResult("I built scalable Java microservices.", 2.4, "en"));

        InterviewConfigDto config = new InterviewConfigDto();
        config.setLanguage("english");
        config.setQuestionCount(2);
        config.setCompanyName("Cloud Corp");
        config.setJobPosition("Backend Engineer");

        MvcResult startResult = mockMvc.perform(post("/api/v1/interviews/start")
                        .header("Authorization", authHeader)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(config)))
                .andExpect(status().isOk())
                .andReturn();
        String interviewId = objectMapper.readValue(
                startResult.getResponse().getContentAsString(), InterviewStartResponse.class).getInterviewId();

        org.mockito.Mockito.clearInvocations(aiProvider, textToSpeechProvider);

        MockMultipartFile file = new MockMultipartFile("file", "answer.mp4", "audio/mp4", FAKE_WAV);
        mockMvc.perform(multipart("/api/v1/interviews/{id}/voice-transcribe", interviewId)
                        .file(file)
                        .header("Authorization", authHeader)
                        .param("question_index", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.interviewId").value(interviewId))
                .andExpect(jsonPath("$.transcript").value("I built scalable Java microservices."))
                .andExpect(jsonPath("$.language").value("en"))
                .andExpect(jsonPath("$.latency_ms.llm").value(0))
                .andExpect(jsonPath("$.latency_ms.tts").value(0));

        verify(speechToTextProvider).transcribe(any(), any(), any(), eq("en"), any());
        verify(aiProvider, never()).generate(any());
        verify(textToSpeechProvider, never()).synthesize(anyString());
    }

    @Test
    @DisplayName("POST /voice-transcribe transcribes JA interview using 'ja' and ownership prevents other users")
    void voiceTranscribeJapaneseAndOwnershipGuard() throws Exception {
        when(speechToTextProvider.transcribe(any(), any(), any(), eq("ja"), any()))
                .thenReturn(new SttTranscriptionResult("マイクロサービスの設計を担当しました。", 2.1, "ja"));

        InterviewConfigDto config = new InterviewConfigDto();
        config.setLanguage("japanese");
        config.setQuestionCount(2);
        config.setCompanyName("メルカリ");
        config.setJobPosition("エンジニア");

        MvcResult startResult = mockMvc.perform(post("/api/v1/interviews/start")
                        .header("Authorization", authHeader)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(config)))
                .andExpect(status().isOk())
                .andReturn();
        String interviewId = objectMapper.readValue(
                startResult.getResponse().getContentAsString(), InterviewStartResponse.class).getInterviewId();

        MockMultipartFile file = new MockMultipartFile("file", "answer.webm", "audio/webm", FAKE_WAV);
        mockMvc.perform(multipart("/api/v1/interviews/{id}/voice-transcribe", interviewId)
                        .file(file)
                        .header("Authorization", authHeader)
                        .param("question_index", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.language").value("ja"));

        // Different user attempting to access the interview must fail with 404 BEFORE STT runs
        com.tronai.user.User other = userRepository.findByEmailIgnoreCase("other-voice-user@tron.ai")
                .orElseGet(() -> userRepository.save(com.tronai.user.User.builder()
                        .email("other-voice-user@tron.ai")
                        .displayName("Other User")
                        .role("USER")
                        .enabled(true)
                        .createdAt(java.time.Instant.now())
                        .updatedAt(java.time.Instant.now())
                        .build()));
        String otherHeader = "Bearer " + jwtService.generateAccessToken(
                other.getId(), other.getEmail(), other.getRole(), other.getDisplayName());

        org.mockito.Mockito.clearInvocations(speechToTextProvider);
        mockMvc.perform(multipart("/api/v1/interviews/{id}/voice-transcribe", interviewId)
                        .file(file)
                        .header("Authorization", otherHeader)
                        .param("question_index", "0"))
                .andExpect(status().isNotFound());
        verify(speechToTextProvider, never()).transcribe(any(), any(), any(), any(), any());
    }

    @Test
    @DisplayName("Server TTS failure returns browser fallback flags cleanly and Japanese with English tech words still synthesizes")
    void voiceAnswerTtsFallbackAndMixedJapaneseTechTerms() throws Exception {
        when(speechToTextProvider.transcribe(any(), any(), any(), eq("ja"), any()))
                .thenReturn(new SttTranscriptionResult("Spring Bootを使っています。", 2.0, "ja"));
        when(aiProvider.generate(any()))
                .thenReturn(ChatGenerationResult.builder()
                        .text("Spring BootとDockerの本番運用経験を教えてください。")
                        .truncated(false)
                        .build());

        InterviewConfigDto config = new InterviewConfigDto();
        config.setLanguage("japanese");
        config.setQuestionCount(3);
        config.setCompanyName("Tech JP");
        config.setJobPosition("SRE");

        MvcResult startResult = mockMvc.perform(post("/api/v1/interviews/start")
                        .header("Authorization", authHeader)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(config)))
                .andExpect(status().isOk())
                .andReturn();
        String interviewId = objectMapper.readValue(
                startResult.getResponse().getContentAsString(), InterviewStartResponse.class).getInterviewId();

        // 1. Mixed Japanese + English technical words still synthesize via VOICEVOX/router
        when(textToSpeechProvider.synthesize(anyString())).thenReturn(FAKE_WAV);
        MockMultipartFile file1 = new MockMultipartFile("file", "q0.wav", "audio/wav", FAKE_WAV);
        mockMvc.perform(multipart("/api/v1/interviews/{id}/voice-answer", interviewId)
                        .file(file1)
                        .header("Authorization", authHeader)
                        .param("question_index", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.audio_url").isNotEmpty())
                .andExpect(jsonPath("$.speechSupported").value(true))
                .andExpect(jsonPath("$.browserSpeechFallback").value(false));

        // 2. When TTS throws, answer turn still succeeds with browserSpeechFallback=true
        when(textToSpeechProvider.synthesize(anyString())).thenThrow(new RuntimeException("TTS down"));
        MockMultipartFile file2 = new MockMultipartFile("file", "q1.wav", "audio/wav", FAKE_WAV);
        mockMvc.perform(multipart("/api/v1/interviews/{id}/voice-answer", interviewId)
                        .file(file2)
                        .header("Authorization", authHeader)
                        .param("question_index", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nextQuestionIndex").value(2))
                .andExpect(jsonPath("$.audio_url").value(""))
                .andExpect(jsonPath("$.speechSupported").value(false))
                .andExpect(jsonPath("$.browserSpeechFallback").value(true))
                .andExpect(jsonPath("$.ttsProvider").value("browser"));
    }
}
