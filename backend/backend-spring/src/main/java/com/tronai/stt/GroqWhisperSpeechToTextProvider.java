package com.tronai.stt;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tronai.ai.gateway.AiGatewayProperties;
import com.tronai.ai.profile.AiProfile;
import com.tronai.voice.VoiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.net.SocketTimeoutException;
import java.time.Duration;
import java.util.Locale;

/**
 * Cloud Speech-to-Text via Groq Whisper ({@code /openai/v1/audio/transcriptions}).
 * Uses the existing {@code GROQ_API_KEY}. Multilingual (JA/EN and more).
 * Does not replace the local faster-whisper worker — see {@link RoutingSpeechToTextProvider}.
 */
@Component
public class GroqWhisperSpeechToTextProvider {

    private static final Logger log = LoggerFactory.getLogger(GroqWhisperSpeechToTextProvider.class);
    private static final String BASE_URL = "https://api.groq.com/openai/v1";
    private static final int MAX_AUDIO_BYTES = 25 * 1024 * 1024;

    private final SttProperties sttProperties;
    private final AiGatewayProperties gatewayProperties;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;

    public GroqWhisperSpeechToTextProvider(SttProperties sttProperties, AiGatewayProperties gatewayProperties) {
        this.sttProperties = sttProperties;
        this.gatewayProperties = gatewayProperties;
        this.objectMapper = new ObjectMapper();

        int timeoutSeconds = Math.max(sttProperties.getGroqTimeoutSeconds(), 5);
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(10));
        factory.setReadTimeout(Duration.ofSeconds(timeoutSeconds));
        this.restClient = RestClient.builder()
                .baseUrl(BASE_URL)
                .requestFactory(factory)
                .build();
    }

    public boolean isConfigured() {
        return sttProperties.isGroqEnabled() && hasText(gatewayProperties.getGroqApiKey());
    }

    public boolean isAvailable() {
        return isConfigured();
    }

    public SttTranscriptionResult transcribe(
            String filename,
            String contentType,
            byte[] data,
            String language,
            AiProfile profile) {
        if (!isConfigured()) {
            throw new VoiceException(HttpStatus.SERVICE_UNAVAILABLE, "Cloud STT (Groq Whisper) is not configured");
        }
        if (data == null || data.length == 0) {
            throw new VoiceException(HttpStatus.BAD_REQUEST, "The audio file is empty");
        }
        if (data.length > MAX_AUDIO_BYTES) {
            throw new VoiceException(HttpStatus.PAYLOAD_TOO_LARGE, "Audio exceeds the 25MB Groq STT limit");
        }

        ResolvedPart audioPart = resolveAudioPart(filename, contentType);
        String safeLanguage = normalizeLanguage(language);
        String model = sttProperties.getGroqModel();
        if (!hasText(model)) {
            model = "whisper-large-v3-turbo";
        }

        ByteArrayResource resource = new ByteArrayResource(data) {
            @Override
            public String getFilename() {
                return audioPart.filename();
            }
        };

        HttpHeaders partHeaders = new HttpHeaders();
        partHeaders.setContentType(audioPart.mediaType());
        HttpEntity<ByteArrayResource> fileEntity = new HttpEntity<>(resource, partHeaders);

        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", fileEntity);
        body.add("model", model);
        body.add("response_format", "verbose_json");
        if (hasText(safeLanguage)) {
            body.add("language", safeLanguage);
        }
        // profile is accepted for API symmetry with local STT; Groq Whisper has one cloud model.
        if (profile != null) {
            log.debug("Groq Whisper STT profile hint ignored for model selection: {}", profile.name());
        }

        try {
            String responseJson = restClient.post()
                    .uri("/audio/transcriptions")
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .header("Authorization", "Bearer " + gatewayProperties.getGroqApiKey().trim())
                    .body(body)
                    .retrieve()
                    .body(String.class);

            JsonNode root = objectMapper.readTree(responseJson == null ? "{}" : responseJson);
            String text = root.path("text").asText("").trim();
            if (text.isBlank()) {
                if ("ja".equalsIgnoreCase(safeLanguage)) {
                    throw new VoiceException(HttpStatus.UNPROCESSABLE_ENTITY, "No Japanese speech was recognized");
                }
                throw new VoiceException(HttpStatus.UNPROCESSABLE_ENTITY, "No speech was recognized");
            }

            double duration = root.path("duration").asDouble(0.0);
            String detected = root.path("language").asText(safeLanguage != null ? safeLanguage : "");
            if (!hasText(detected)) {
                detected = safeLanguage != null ? safeLanguage : "";
            }
            return new SttTranscriptionResult(text, duration, detected);

        } catch (VoiceException ex) {
            throw ex;
        } catch (RestClientResponseException ex) {
            String detail = extractDetail(ex.getResponseBodyAsString(), "Speech transcription failed");
            int rawCode = ex.getStatusCode().value();
            HttpStatus status;
            if (rawCode == 401 || rawCode == 403) {
                // Never pass upstream provider auth failure as HTTP 401 (would trigger client session logout).
                status = HttpStatus.SERVICE_UNAVAILABLE;
                detail = "Cloud STT provider authentication or permission failed";
            } else if (rawCode == 429) {
                status = HttpStatus.TOO_MANY_REQUESTS;
            } else {
                status = HttpStatus.resolve(rawCode);
                if (status == null) {
                    status = HttpStatus.SERVICE_UNAVAILABLE;
                }
            }
            log.warn("Groq Whisper HTTP {}: {}", rawCode, detail);
            throw new VoiceException(status, detail, ex);
        } catch (ResourceAccessException ex) {
            log.error("Groq Whisper connection or timeout: {}", ex.getMessage());
            if (ex.getCause() instanceof SocketTimeoutException) {
                throw new VoiceException(HttpStatus.GATEWAY_TIMEOUT, "STT service timed out", ex);
            }
            throw new VoiceException(HttpStatus.SERVICE_UNAVAILABLE, "STT service is unavailable", ex);
        } catch (Exception ex) {
            log.error("Groq Whisper unexpected error: {}", ex.getMessage(), ex);
            throw new VoiceException(HttpStatus.INTERNAL_SERVER_ERROR, "Speech transcription failed", ex);
        }
    }

    static ResolvedPart resolveAudioPart(String filename, String contentType) {
        String baseMime = contentType == null ? "" : contentType.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        String cleanName = filename == null ? "" : filename.trim();
        int dot = cleanName.lastIndexOf('.');
        String ext = dot >= 0 ? cleanName.substring(dot).toLowerCase(Locale.ROOT) : "";

        if (baseMime.contains("mp4") || baseMime.contains("m4a") || baseMime.contains("aac")
                || ".mp4".equals(ext) || ".m4a".equals(ext)) {
            String resolvedName = (".m4a".equals(ext) || ".mp4".equals(ext)) ? cleanName : "audio.mp4";
            MediaType mt = ".m4a".equals(ext) ? MediaType.parseMediaType("audio/mp4") : MediaType.parseMediaType("audio/mp4");
            return new ResolvedPart(resolvedName, mt);
        }
        if (baseMime.contains("webm") || ".webm".equals(ext)) {
            return new ResolvedPart(cleanName.endsWith(".webm") ? cleanName : "audio.webm",
                    MediaType.parseMediaType("audio/webm"));
        }
        if (baseMime.contains("ogg") || ".ogg".equals(ext)) {
            return new ResolvedPart(cleanName.endsWith(".ogg") ? cleanName : "audio.ogg",
                    MediaType.parseMediaType("audio/ogg"));
        }
        if (baseMime.contains("flac") || ".flac".equals(ext)) {
            return new ResolvedPart(cleanName.endsWith(".flac") ? cleanName : "audio.flac",
                    MediaType.parseMediaType("audio/flac"));
        }
        if (baseMime.contains("mpeg") || baseMime.contains("mp3") || ".mp3".equals(ext)) {
            return new ResolvedPart(cleanName.endsWith(".mp3") ? cleanName : "audio.mp3",
                    MediaType.parseMediaType("audio/mpeg"));
        }
        return new ResolvedPart(cleanName.endsWith(".wav") ? cleanName : "audio.wav",
                MediaType.parseMediaType("audio/wav"));
    }

    record ResolvedPart(String filename, MediaType mediaType) {}

    static String normalizeLanguage(String language) {
        if (language == null || language.isBlank()) {
            return null;
        }
        String code = language.trim().toLowerCase(Locale.ROOT);
        // Whisper expects ISO-639-1; map common aliases.
        return switch (code) {
            case "jp", "ja", "japanese" -> "ja";
            case "en", "english" -> "en";
            default -> code.length() > 2 ? code.substring(0, 2) : code;
        };
    }

    private String extractDetail(String responseBody, String defaultMsg) {
        if (responseBody == null || responseBody.isBlank()) {
            return defaultMsg;
        }
        try {
            JsonNode node = objectMapper.readTree(responseBody);
            if (node.has("error") && node.get("error").has("message")) {
                return node.get("error").get("message").asText(defaultMsg);
            }
            if (node.has("detail") && !node.get("detail").isNull()) {
                return node.get("detail").asText(defaultMsg);
            }
        } catch (Exception ignored) {
        }
        return defaultMsg;
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
