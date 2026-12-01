package com.tronai.voice;

import com.tronai.ai.gateway.AiGateway;
import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.gateway.AiGenerationResult;
import com.tronai.ai.gateway.AiMode;
import com.tronai.ai.gateway.AiRequestContext;
import com.tronai.ai.gateway.GatewayProviderId;
import com.tronai.ai.model.ModelManager;
import com.tronai.ai.pool.AiPool;
import com.tronai.ai.profile.AiProfile;
import com.tronai.ai.profile.AiProfileResolver;
import com.tronai.ai.profile.AiProfileService;
import com.tronai.ai.research.search.SearchOrchestrator;
import com.tronai.ai.research.search.WebSearchProperties;
import com.tronai.chat.LanguageService;
import com.tronai.hybrid.HybridRoutingService;
import com.tronai.stt.SpeechToTextProvider;
import com.tronai.stt.SttTranscriptionResult;
import com.tronai.tts.AudioStoreService;
import com.tronai.tts.SpeechLanguageCapability;
import com.tronai.tts.SpeechSynthesisRouter;
import com.tronai.tts.SynthesisOutcome;
import com.tronai.user.UserRepository;
import com.tronai.voice.dto.V1VoiceTurnResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Method;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class VoicePoolRoutingTest {

    @Mock private SpeechToTextProvider stt;
    @Mock private SpeechSynthesisRouter tts;
    @Mock private AudioStoreService audioStore;
    @Mock private ModelManager modelManager;
    @Mock private AiProfileService profileService;
    @Mock private AiProfileResolver resolver;
    @Mock private AiGateway aiGateway;
    @Mock private HybridRoutingService hybrid;
    @Mock private LanguageService languageService;
    @Mock private VoiceSessionRepository voiceSessionRepo;
    @Mock private UserRepository userRepo;
    @Mock private SearchOrchestrator searchOrchestrator;

    private VoiceService voiceService;

    private static final byte[] WAV = new byte[]{
            'R', 'I', 'F', 'F', 36, 0, 0, 0, 'W', 'A', 'V', 'E', 'f', 'm', 't', ' '
    };

    @BeforeEach
    void setUp() {
        AiGatewayProperties gwProps = new AiGatewayProperties();
        gwProps.setRtxSmartModeEnabled(true);
        gwProps.setGtxFastModeEnabled(true);

        voiceService = new VoiceService(
                stt,
                tts,
                audioStore,
                modelManager,
                profileService,
                resolver,
                aiGateway,
                gwProps,
                hybrid,
                languageService,
                voiceSessionRepo,
                userRepo,
                new VoiceProperties(),
                searchOrchestrator,
                new WebSearchProperties()
        );
    }

    @Test
    @DisplayName("Routes public pools (QUICK / BALANCED / DEEP) via AiPoolExecutor in cloud-only production mode")
    void routesPublicPoolsThroughAiGateway() {
        when(hybrid.selectInferenceRoute()).thenReturn("CLOUD");
        when(hybrid.tryAcquireAiSlot()).thenReturn(true);
        when(voiceSessionRepo.findWithUserById(anyString())).thenReturn(Optional.empty());
        when(searchOrchestrator.orchestrate(anyString(), anyString(), anyString(), any())).thenReturn(null);
        when(stt.transcribe(any(), any(), any(), any(), any()))
                .thenReturn(new SttTranscriptionResult("What is microservices latency?", 1.2, "en"));
        when(tts.capability("en"))
                .thenReturn(new SpeechLanguageCapability("en", true, true, "gemini-algenib", "OK"));
        when(tts.synthesizeBest(anyString(), eq("en")))
                .thenReturn(Optional.of(new SynthesisOutcome(WAV, "gemini-algenib")));
        when(audioStore.storeClip(any())).thenReturn("clip-pool-1");

        when(resolver.resolve("QUICK")).thenReturn(AiProfile.FAST);
        when(resolver.resolve("BALANCED")).thenReturn(AiProfile.SMART);
        when(resolver.resolve("DEEP")).thenReturn(AiProfile.ULTRA);

        AiGenerationResult gwResult = AiGenerationResult.builder()
                .text("Keep service calls short and avoid cascading retries.")
                .provider(GatewayProviderId.GROQ)
                .modelId("openai/gpt-oss-120b")
                .mode(AiMode.SMART)
                .build();
        when(aiGateway.generate(any())).thenReturn(gwResult);

        for (String pool : new String[]{"QUICK", "BALANCED", "DEEP"}) {
            V1VoiceTurnResponse res = voiceService.handleVoiceTurn(
                    WAV, "mic.webm", "audio/webm", "pool-sess-" + pool, "en", pool, "auto");
            assertEquals(pool, res.getAiProfile());
            assertEquals("gemini-algenib", res.getTtsProvider());
        }

        ArgumentCaptor<AiRequestContext> captor = ArgumentCaptor.forClass(AiRequestContext.class);
        verify(aiGateway, times(3)).generate(captor.capture());
        assertEquals(AiPool.QUICK, captor.getAllValues().get(0).getPool());
        assertEquals(AiPool.BALANCED, captor.getAllValues().get(1).getPool());
        assertEquals(AiPool.DEEP, captor.getAllValues().get(2).getPool());
    }

    @Test
    @DisplayName("handleVoiceTurn is NOT annotated @Transactional so long STT/LLM/TTS waits do not hold DB connections")
    void handleVoiceTurnIsNotTransactional() throws NoSuchMethodException {
        Method m = VoiceService.class.getMethod(
                "handleVoiceTurn", byte[].class, String.class, String.class, String.class, String.class, String.class, String.class);
        assertNull(m.getAnnotation(Transactional.class),
                "handleVoiceTurn must not hold a JDBC transaction open across STT/LLM/TTS calls");
    }

    @Test
    @DisplayName("speakable enforces 1150-char budget with language-appropriate trailing punctuation")
    void speakableLanguageAwarePunctuation() {
        String longEn = "word ".repeat(260);
        String outEn = VoiceService.speakable(longEn, "en");
        assertTrue(outEn.length() <= 1150);
        assertTrue(outEn.endsWith("."));
        assertFalse(outEn.endsWith("。"));

        String longJa = "あ".repeat(1300);
        String outJa = VoiceService.speakable(longJa, "ja");
        assertTrue(outJa.length() <= 1150);
        assertTrue(outJa.endsWith("。"));
    }
}
