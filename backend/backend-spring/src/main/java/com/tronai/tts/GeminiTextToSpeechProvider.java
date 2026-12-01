package com.tronai.tts;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tronai.language.ExperienceLanguage;
import com.tronai.voice.VoiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Primary TRON AI TTS: Google Gemini Algenib robotic voice (EN + JA).
 * <p>
 * Primary path uses the Interactions SSE API ({@code gemini-3.8-flash-lite-tts} with
 * {@code Algenib}, 24 kHz L16 PCM, {@code speech_metadata} style annotation).
 * If the primary model hits per-day or per-minute quotas or transient errors, falls back
 * per-model across configured Gemini Algenib TTS models ({@code gemini-3.8-flash-tts} via
 * Interactions SSE, then {@code gemini-3.1-flash-tts-preview} /
 * {@code gemini-2.5-flash-preview-tts} via {@code :generateContent}).
 */
@Component
public class GeminiTextToSpeechProvider {

    public static final String ID = "gemini-algenib";

    private static final Logger log = LoggerFactory.getLogger(GeminiTextToSpeechProvider.class);
    private static final String DEFAULT_ENDPOINT =
            "https://generativelanguage.googleapis.com/v1beta/interactions";
    private static final Set<ExperienceLanguage> SUPPORTED = Set.of(
            ExperienceLanguage.EN, ExperienceLanguage.JA);
    private static final Pattern SAMPLE_RATE_PATTERN = Pattern.compile("rate=(\\d+)");

    private final GeminiTtsProperties properties;
    private final ObjectMapper objectMapper;
    private final Map<String, Long> modelCooldownUntilMs = new ConcurrentHashMap<>();

    public GeminiTextToSpeechProvider(GeminiTtsProperties properties) {
        this.properties = properties;
        this.objectMapper = new ObjectMapper();
    }

    public boolean isConfigured() {
        return properties.isEnabled()
                && hasText(properties.getApiKey())
                && !candidateModels().isEmpty()
                && hasText(properties.getVoice());
    }

    public boolean supports(ExperienceLanguage language) {
        return isConfigured()
                && language != null
                && SUPPORTED.contains(language)
                && !isCoolingDown();
    }

    public boolean isCoolingDown() {
        List<String> models = candidateModels();
        if (models.isEmpty()) {
            return true;
        }
        long now = System.currentTimeMillis();
        for (String model : models) {
            if (now >= modelCooldownUntilMs.getOrDefault(model, 0L)) {
                return false;
            }
        }
        return true;
    }

    public byte[] synthesize(String text, ExperienceLanguage language) {
        if (!isConfigured() || language == null || !SUPPORTED.contains(language)) {
            throw new VoiceException(
                    HttpStatus.UNPROCESSABLE_ENTITY,
                    "Gemini Algenib TTS is not configured or does not support language '"
                            + (language == null ? "?" : language.code()) + "'");
        }
        if (!properties.isStream()) {
            throw new VoiceException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Gemini Algenib TTS requires stream=true SSE mode");
        }
        if (isCoolingDown()) {
            throw new VoiceException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Gemini Algenib TTS is temporarily skipped after a recent failure");
        }

        String spoken = normalize(text);
        if (spoken.isBlank()) {
            throw new VoiceException(HttpStatus.BAD_REQUEST, "Text to synthesize cannot be empty");
        }

        List<String> models = candidateModels();
        VoiceException firstFailure = null;
        for (String model : models) {
            if (isModelCoolingDown(model)) {
                continue;
            }
            long started = System.nanoTime();
            try {
                byte[] wav = usesGenerateContent(model)
                        ? synthesizeGenerateContent(model, spoken)
                        : synthesizeStreaming(model, spoken);
                long totalMs = (System.nanoTime() - started) / 1_000_000L;
                log.info("Gemini Algenib TTS ok model={} lang={} bytes={} totalMs={}",
                        model, language.code(), wav.length, totalMs);
                return wav;
            } catch (VoiceException ex) {
                markModelFailure(model, ex);
                if (firstFailure == null) {
                    firstFailure = ex;
                }
                log.warn("Gemini Algenib TTS model={} failed (HTTP {}): {}",
                        model, ex.getStatus().value(), ex.getMessage());
            } catch (Exception ex) {
                VoiceException wrapped = new VoiceException(
                        HttpStatus.SERVICE_UNAVAILABLE, "Gemini Algenib TTS is unavailable", ex);
                markModelFailure(model, wrapped);
                if (firstFailure == null) {
                    firstFailure = wrapped;
                }
                log.warn("Gemini Algenib TTS model={} failed: {}", model, ex.getMessage());
            }
        }

        if (firstFailure != null) {
            throw firstFailure;
        }
        throw new VoiceException(HttpStatus.SERVICE_UNAVAILABLE,
                "Gemini Algenib TTS is temporarily skipped after recent failures");
    }

    private List<String> candidateModels() {
        Set<String> ordered = new LinkedHashSet<>();
        if (hasText(properties.getModel())) {
            ordered.add(properties.getModel().trim());
        }
        if (properties.getFallbackModels() != null) {
            for (String candidate : properties.getFallbackModels()) {
                if (hasText(candidate)) {
                    ordered.add(candidate.trim());
                }
            }
        }
        return List.copyOf(ordered);
    }

    private boolean isModelCoolingDown(String model) {
        return System.currentTimeMillis() < modelCooldownUntilMs.getOrDefault(model, 0L);
    }

    private static boolean usesGenerateContent(String model) {
        String lower = model.toLowerCase(Locale.ROOT);
        return lower.contains("preview-tts") || lower.endsWith("-tts-preview");
    }

    private String resolveGenerateContentEndpoint(String model) {
        String base = hasText(properties.getEndpoint()) ? properties.getEndpoint().trim() : DEFAULT_ENDPOINT;
        if (base.matches(".*/v1beta/interactions/?$")) {
            return base.replaceFirst("/v1beta/interactions/?$", "/v1beta/models/" + model + ":generateContent");
        }
        return null;
    }

    private byte[] synthesizeStreaming(String model, String spoken) throws IOException {
        Map<String, Object> textPart = new LinkedHashMap<>();
        textPart.put("type", "text");
        textPart.put("text", spoken);
        String style = properties.getStyle() == null || properties.getStyle().isBlank()
                ? GeminiTtsProperties.APPROVED_ROBOTIC_STYLE
                : properties.getStyle().trim();
        List<Map<String, Object>> annotations = new ArrayList<>();
        Map<String, Object> styleAnnotation = new LinkedHashMap<>();
        styleAnnotation.put("type", "speech_metadata");
        styleAnnotation.put("style", style);
        annotations.add(styleAnnotation);
        textPart.put("annotations", annotations);

        Map<String, Object> userInput = new LinkedHashMap<>();
        userInput.put("type", "user_input");
        userInput.put("content", List.of(textPart));

        Map<String, Object> responseFormat = new LinkedHashMap<>();
        responseFormat.put("type", "audio");
        responseFormat.put("mime_type", "audio/l16");
        responseFormat.put("sample_rate", Math.max(8000, properties.getSampleRate()));

        Map<String, Object> speechConfig = new LinkedHashMap<>();
        speechConfig.put("voice", properties.getVoice().trim());

        Map<String, Object> generationConfig = new LinkedHashMap<>();
        generationConfig.put("speech_config", List.of(speechConfig));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("input", List.of(userInput));
        body.put("response_format", responseFormat);
        body.put("generation_config", generationConfig);
        body.put("stream", properties.isStream());
        body.put("store", false);

        byte[] payload = objectMapper.writeValueAsBytes(body);
        String endpoint = hasText(properties.getEndpoint()) ? properties.getEndpoint().trim() : DEFAULT_ENDPOINT;
        URL url = URI.create(endpoint).toURL();
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        connection.setUseCaches(false);
        connection.setConnectTimeout((int) Duration.ofSeconds(10).toMillis());
        connection.setReadTimeout((int) Duration.ofSeconds(Math.max(5, properties.getTimeoutSeconds())).toMillis());
        connection.setRequestProperty("Content-Type", "application/json");
        connection.setRequestProperty("Accept", "text/event-stream");
        connection.setRequestProperty("x-goog-api-key", properties.getApiKey().trim());
        connection.setRequestProperty("Connection", "keep-alive");

        try (OutputStream out = connection.getOutputStream()) {
            out.write(payload);
        }

        int status = connection.getResponseCode();
        InputStream raw = status >= 200 && status < 300
                ? connection.getInputStream()
                : connection.getErrorStream();
        if (raw == null) {
            throw new VoiceException(HttpStatus.BAD_GATEWAY, "Gemini TTS returned empty response body");
        }

        if (status != 200) {
            String errBody = readLimited(raw, 65536);
            throw new VoiceException(resolveStatus(status), extractErrorMessage(errBody));
        }

        String contentType = connection.getContentType() == null ? "" : connection.getContentType();
        if (!contentType.contains("text/event-stream") && properties.isStream()) {
            throw new VoiceException(HttpStatus.BAD_GATEWAY, "Gemini TTS did not return an SSE stream");
        }

        byte[] pcm = readPcmFromSse(raw);
        int sampleRate = Math.max(8000, properties.getSampleRate());
        return wrapValidatedPcm(pcm, sampleRate);
    }

    private byte[] synthesizeGenerateContent(String model, String spoken) throws IOException {
        String endpoint = resolveGenerateContentEndpoint(model);
        if (!hasText(endpoint)) {
            throw new VoiceException(HttpStatus.SERVICE_UNAVAILABLE,
                    "GenerateContent endpoint is unavailable for model " + model);
        }

        Map<String, Object> part = Map.of("text", spoken);
        Map<String, Object> content = Map.of("parts", List.of(part));
        Map<String, Object> prebuiltVoice = Map.of("voiceName", properties.getVoice().trim());
        Map<String, Object> voiceConfig = Map.of("prebuiltVoiceConfig", prebuiltVoice);
        Map<String, Object> speechConfig = Map.of("voiceConfig", voiceConfig);
        Map<String, Object> generationConfig = new LinkedHashMap<>();
        generationConfig.put("responseModalities", List.of("AUDIO"));
        generationConfig.put("speechConfig", speechConfig);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("contents", List.of(content));
        body.put("generationConfig", generationConfig);

        byte[] payload = objectMapper.writeValueAsBytes(body);
        URL url = URI.create(endpoint).toURL();
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        connection.setUseCaches(false);
        connection.setConnectTimeout((int) Duration.ofSeconds(10).toMillis());
        connection.setReadTimeout((int) Duration.ofSeconds(Math.max(5, properties.getTimeoutSeconds())).toMillis());
        connection.setRequestProperty("Content-Type", "application/json");
        connection.setRequestProperty("x-goog-api-key", properties.getApiKey().trim());

        try (OutputStream out = connection.getOutputStream()) {
            out.write(payload);
        }

        int status = connection.getResponseCode();
        InputStream raw = status >= 200 && status < 300
                ? connection.getInputStream()
                : connection.getErrorStream();
        if (raw == null) {
            throw new VoiceException(HttpStatus.BAD_GATEWAY, "Gemini TTS returned empty response body");
        }

        String responseBody = readLimited(raw, 8 * 1024 * 1024);
        if (status != 200) {
            throw new VoiceException(resolveStatus(status), extractErrorMessage(responseBody));
        }

        JsonNode root = objectMapper.readTree(responseBody);
        if (root.has("error")) {
            throw new VoiceException(HttpStatus.BAD_GATEWAY, extractErrorMessage(responseBody));
        }

        JsonNode parts = root.path("candidates").path(0).path("content").path("parts");
        String base64Audio = "";
        String mimeType = "";
        if (parts.isArray()) {
            for (JsonNode item : parts) {
                JsonNode inline = item.path("inlineData");
                if (inline.hasNonNull("data") && !inline.get("data").asText("").isBlank()) {
                    base64Audio = inline.get("data").asText();
                    mimeType = inline.path("mimeType").asText("");
                    break;
                }
            }
        }
        if (base64Audio.isBlank()) {
            throw new VoiceException(HttpStatus.BAD_GATEWAY, "Gemini generateContent TTS returned no audio data");
        }

        byte[] pcm = Base64.getDecoder().decode(base64Audio);
        int sampleRate = Math.max(8000, properties.getSampleRate());
        Matcher rateMatcher = SAMPLE_RATE_PATTERN.matcher(mimeType);
        if (rateMatcher.find()) {
            try {
                sampleRate = Math.max(8000, Integer.parseInt(rateMatcher.group(1)));
            } catch (NumberFormatException ignored) {
            }
        }
        return wrapValidatedPcm(pcm, sampleRate);
    }

    private byte[] wrapValidatedPcm(byte[] pcm, int sampleRate) {
        // Require at least ~50 ms of 16-bit mono PCM (short spoken replies are valid).
        int minBytes = Math.max(2, (sampleRate / 20) * 2);
        if (pcm.length < minBytes) {
            throw new VoiceException(HttpStatus.BAD_GATEWAY, "Gemini TTS returned insufficient PCM audio");
        }
        if (pcm.length % 2 != 0) {
            throw new VoiceException(HttpStatus.BAD_GATEWAY, "Gemini TTS returned misaligned PCM audio");
        }
        return WavAudioSupport.wrapPcm16LeMono(pcm, sampleRate);
    }

    private byte[] readPcmFromSse(InputStream raw) throws IOException {
        ByteAccumulator audio = new ByteAccumulator();
        Long firstAudioAt = null;
        boolean completed = false;
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(raw, StandardCharsets.UTF_8))) {
            StringBuilder data = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.isEmpty()) {
                    if (data.length() == 0) {
                        continue;
                    }
                    String event = data.toString();
                    data.setLength(0);
                    if ("[DONE]".equals(event)) {
                        continue;
                    }
                    JsonNode payload = objectMapper.readTree(event);
                    String kind = textOrEmpty(payload, "event_type");
                    if ("error".equals(kind) || "interaction.failed".equals(kind)
                            || "interaction.incomplete".equals(kind) || payload.has("error")) {
                        throw new VoiceException(HttpStatus.BAD_GATEWAY,
                                "Gemini TTS stream failed: " + kind);
                    }
                    JsonNode delta = payload.get("delta");
                    if ("step.delta".equals(kind) && delta != null
                            && "audio".equals(textOrEmpty(delta, "type"))
                            && delta.hasNonNull("data")) {
                        byte[] chunk = Base64.getDecoder().decode(delta.get("data").asText());
                        if (chunk.length > 0) {
                            if (firstAudioAt == null) {
                                firstAudioAt = System.nanoTime();
                            }
                            audio.write(chunk);
                        }
                    }
                    if ("interaction.completed".equals(kind)) {
                        JsonNode interaction = payload.get("interaction");
                        String status = interaction == null ? "completed"
                                : textOrEmpty(interaction, "status");
                        if (!status.isBlank() && !"completed".equals(status)) {
                            throw new VoiceException(HttpStatus.BAD_GATEWAY,
                                    "Gemini TTS interaction status=" + status);
                        }
                        completed = true;
                    }
                } else if (line.startsWith("data:")) {
                    if (data.length() > 0) {
                        data.append('\n');
                    }
                    data.append(line.substring(5).stripLeading());
                }
            }
        }
        if (!completed || audio.size() == 0) {
            throw new VoiceException(HttpStatus.BAD_GATEWAY,
                    "Gemini TTS stream ended without completed audio");
        }
        if (firstAudioAt != null) {
            log.debug("Gemini Algenib first audio chunk received");
        }
        return audio.toByteArray();
    }

    private void markModelFailure(String model, VoiceException ex) {
        int baseCooldown = Math.max(0, properties.getFailureCooldownSeconds());
        if (baseCooldown <= 0) {
            return;
        }
        String msg = ex != null && ex.getMessage() != null ? ex.getMessage().toLowerCase(Locale.ROOT) : "";
        int status = ex != null && ex.getStatus() != null ? ex.getStatus().value() : 503;
        boolean dailyOrPermanentModelError = (status == 429 && (msg.contains("per day") || msg.contains("daily")))
                || status == 404 || status == 400;
        int cooldownSec = dailyOrPermanentModelError
                ? Math.max(baseCooldown, properties.getDailyQuotaCooldownSeconds())
                : baseCooldown;
        modelCooldownUntilMs.put(model, System.currentTimeMillis() + cooldownSec * 1000L);
        log.warn("Gemini Algenib TTS cooldown active for model={} ({}s)", model, cooldownSec);
    }

    String normalize(String text) {
        if (text == null) {
            return "";
        }
        String cleaned = text.replaceAll("\\s+", " ").trim();
        int max = Math.max(1, properties.getMaxInputChars());
        if (cleaned.length() <= max) {
            return cleaned;
        }
        throw new VoiceException(
                HttpStatus.UNPROCESSABLE_ENTITY,
                "Text to synthesize exceeds Gemini max length (" + max + " chars). "
                        + "Split the reply instead of truncating spoken content.");
    }

    private String extractErrorMessage(String responseBody) {
        if (responseBody == null || responseBody.isBlank()) {
            return "Gemini TTS request failed";
        }
        try {
            JsonNode node = objectMapper.readTree(responseBody);
            JsonNode error = node.get("error");
            if (error != null && error.has("message")) {
                return error.get("message").asText("Gemini TTS request failed");
            }
            if (node.has("message")) {
                return node.get("message").asText("Gemini TTS request failed");
            }
        } catch (Exception ignored) {
        }
        return "Gemini TTS request failed";
    }

    private static HttpStatus resolveStatus(int status) {
        HttpStatus resolved = HttpStatus.resolve(status);
        return resolved != null ? resolved : HttpStatus.SERVICE_UNAVAILABLE;
    }

    private static String readLimited(InputStream in, int limit) throws IOException {
        byte[] buf = in.readNBytes(Math.max(1, limit));
        return new String(buf, StandardCharsets.UTF_8);
    }

    private static String textOrEmpty(JsonNode node, String field) {
        if (node == null || !node.has(field) || node.get(field).isNull()) {
            return "";
        }
        return node.get(field).asText("");
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    /** Small growable byte buffer to avoid ByteArrayOutputStream sync overhead. */
    private static final class ByteAccumulator {
        private byte[] buf = new byte[8192];
        private int size;

        void write(byte[] chunk) {
            ensure(size + chunk.length);
            System.arraycopy(chunk, 0, buf, size, chunk.length);
            size += chunk.length;
        }

        int size() {
            return size;
        }

        byte[] toByteArray() {
            byte[] out = new byte[size];
            System.arraycopy(buf, 0, out, 0, size);
            return out;
        }

        private void ensure(int needed) {
            if (needed <= buf.length) {
                return;
            }
            int next = buf.length;
            while (next < needed) {
                next *= 2;
            }
            byte[] grown = new byte[next];
            System.arraycopy(buf, 0, grown, 0, size);
            buf = grown;
        }
    }
}
