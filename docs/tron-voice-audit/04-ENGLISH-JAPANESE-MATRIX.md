# English and Japanese capability matrix

“Implemented” describes release source. “Local evidence” refers to the historical authenticated HTTP runs with generated WAV. Production microphone-to-speaker acceptance remains open.

| Capability | English | Japanese | Root cause and evidence |
|---|---|---|---|
| Microphone recording | Shared implementation, mobile unverified | Same | `audioRecorder.ts:22–81` captures PCM and a MediaRecorder backup. Capture is language-neutral. V-03, V-04. |
| Audio upload | Shared multipart, fallback filename defect | Same | `api.ts:248–307` uses `file` and forces `.wav` for every non-WebM MIME. Two adapters rebuild multipart. V-03. |
| STT | Local HTTP evidence via Groq. Standalone and Auto interview can send `en`. Manual interview sends `ja`. | Local HTTP evidence via Groq. Standalone and Auto can send `ja`. Manual happens to send the matching hint. | `VoiceService.java:124–191`, `InterviewController.java:103–118`, `InterviewRoomPage.tsx:771–777`. |
| AI response | Prompted EN in standalone and interview. Local interview text/API evidence. Manual preview wastes an unrelated standalone inference. | Prompted JA in both. Local interview text/API evidence. Same unnecessary Manual inference. | `VoiceService.java:218–249, 329–347`, `InterviewTurnEngine.java:81–166`. The transcript language and provider result may differ from the intended language. |
| TTS | Gemini, Supertonic and ElevenLabs can route EN. Groq Orpheus is EN-only here and had a historical terms failure. Gemini locally returned WAV. | Gemini, Supertonic and ElevenLabs can route JA. VOICEVOX optional. Gemini locally returned WAV. | `SpeechSynthesisRouter.java:105–170`, `application-prod.yml:67–104`; V-06, V-07, V-15, V-21. |
| Audio playback | Same transport and player limitations | Same transport and player limitations | Both return `audio_url` for clips. Interview direct TTS uses a Blob URL. Rejected play, missing replay and unverified physical speakers limit end-to-end evidence. V-05, V-18, V-22. |
| Standalone voice | Auto code path exists. Manual cannot conduct a second turn in the same session through the UI. | Same | `VoiceModePage.tsx:474–484, 665–667, 831–940`. Provider and real browser chain remain unverified. |
| Interview voice | Auto honours stored EN. Manual has a hard-coded JA STT hint. | Auto honours stored JA. Manual language happens to match, but uses the wrong endpoint and adds unnecessary work. | `InterviewController.java:82–179`, `InterviewRoomPage.tsx:749–801, 806–969`. Audio output has shared/fallback defects. |

## Language policy

- Interview setup exposes English and Japanese. `InterviewService.startInterview` rejects recognized languages outside EN/JA. The parser returns null for absent, blank or unrecognized values, and the service defaults those to JA. The modern frontend initializes interview language from the global locale resolver and has an explicit EN/JA choice. Older input defaults in `api.ts` still point to Japanese.
- Standalone supplies the global selected language and its service currently accepts other recognized experience languages. Add a voice-only EN/JA boundary, including canonical BCP-47 mapping for browser speech. Keep the unrelated multilingual UI and chat intact.
- VOICEVOX is Japanese-only in the router. Groq Orpheus is English-only in this code. Gemini and other bilingual routes provide an existing EN/JA option if enabled. The approved Japanese and English samples demonstrate provider audio, with no claim about the current production provider selection. [Provider investigation](05-PROVIDER-INVESTIGATION.md)
