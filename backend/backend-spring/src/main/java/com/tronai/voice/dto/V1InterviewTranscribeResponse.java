package com.tronai.voice.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * Response DTO for interview-scoped Speech-to-Text preview transcription.
 * Transcribes candidate audio in the interview's locked language without
 * triggering a standalone conversational AI reply or advancing the interview turn.
 */
public class V1InterviewTranscribeResponse {

    @JsonProperty("interviewId")
    private String interviewId;

    @JsonProperty("transcript")
    private String transcript;

    @JsonProperty("language")
    private String language;

    @JsonProperty("latency_ms")
    private VoiceLatencyDto latencyMs;

    public V1InterviewTranscribeResponse() {
    }

    public V1InterviewTranscribeResponse(
            String interviewId,
            String transcript,
            String language,
            VoiceLatencyDto latencyMs) {
        this.interviewId = interviewId;
        this.transcript = transcript;
        this.language = language;
        this.latencyMs = latencyMs;
    }

    public String getInterviewId() {
        return interviewId;
    }

    public void setInterviewId(String interviewId) {
        this.interviewId = interviewId;
    }

    public String getTranscript() {
        return transcript;
    }

    public void setTranscript(String transcript) {
        this.transcript = transcript;
    }

    public String getLanguage() {
        return language;
    }

    public void setLanguage(String language) {
        this.language = language;
    }

    public VoiceLatencyDto getLatencyMs() {
        return latencyMs;
    }

    public void setLatencyMs(VoiceLatencyDto latencyMs) {
        this.latencyMs = latencyMs;
    }
}
