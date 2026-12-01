# 08 — AI Ecosystem Audit

**Scope:** mode semantics, provider routing, health, streaming, fallback, timeouts/retries, quota, token management, memory, prompts, voice pipeline, search, privacy.
**Sources:** `AiModelRouter.java`, `AiGatewayController.java`, `AiGatewayProperties`, `AiMode`, provider classes, `application*.yml`, `ChatService`, `VoiceService`, `InterviewTurnEngine`, `InterviewAnalysisService`, `CvMagicFillService`, `config/aiModes.ts`, `AppContext.tsx`.

No paid or private provider was called during this audit.

---

## 1. Mode model

| Mode | Meaning in code | Routing (defaults) | Routing (exhibition flags on) | UI label |
|---|---|---|---|---|
| `FAST` | low latency | Ollama → Groq fast → Cloudflare | GTX Ollama only, **no fallback** | "Fast — GTX 1070" |
| `SMART` | balanced | Groq smart → OpenRouter → Mistral → Ollama | RTX Ollama only, **no fallback** | "Smart — RTX 4060" |
| `QUALITY` | legacy alias | same as SMART | same as SMART | not exposed |
| `CLOUD` | explicit cloud | Groq → OpenRouter → Mistral → Cloudflare | same | "Cloud" |
| `ULTRA` | highest quality, credit-gated | Gemini → OpenRouter ultra → Mistral ultra | same | "Ultra Pro Max" |
| `AUTO` | feature-based | CHAT→FAST; VOICE/CV/RESEARCH→SMART; AGENTS→SMART if JSON or >800 chars else FAST | same | "Auto" |

**Default flags (`application.yml`):**
```
TRON_AI_RTX_SMART_MODE=false
TRON_AI_GTX_FAST_MODE=false
TRON_AI_PREFER_GROQ_SMART=true
TRON_AI_ULTRA_ENABLED=true
TRON_AI_DAILY_ULTRA_CREDITS=5
```
`application-prod.yml` changes **none** of these, so production behaves as the default column unless env vars are set.

---

## 2. Does the frontend mode match backend routing?

**Yes, at the contract level; with two caveats.**

1. `mapAiModeToBackendProfile()` sends `FAST|SMART|CLOUD|ULTRA|AUTO` unchanged; the backend parses the same enum values (`AiProfile.fromString` / `AiMode`).
2. `AppContext.refreshAiGatewayState()` calls `GET /api/v1/ai/modes` and overwrites `AI_MODES.FAST/SMART/CLOUD.available` (and ULTRA availability) from the response. This is the correct source of truth.
3. **Caveat A — cold-start defaults.** `config/aiModes.ts` ships `FAST.available=false`, `SMART/CLOUD/ULTRA/AUTO=true`. Until `/ai/modes` returns, the selector states a static availability. If that call fails (guest, offline), SMART/CLOUD/ULTRA keep showing "Available" although the server may be unable to route them. This is a **display-truth gap**, not a routing bug.
4. **Caveat B — ULTRA.** `AiGatewayController` computes `ultraAvailable` both from the flag and from route resolution, and the UI reads it. But `AppContext` also initialises `DEFAULT_ULTRA_CREDITS = {remaining: 5}` from localStorage before `/ai/usage` arrives, so credit count can be stale.

**No evidence** was found of the UI selecting a provider the router would refuse, other than the cold-start display case.

---

## 3. Providers and credentials

| Provider ID | Wire name | Used for | Credential | Configured check |
|---|---|---|---|---|
| `OLLAMA` | RTX Ollama | SMART (RTX mode), local fallback | none (private network) | `ollama.base-url`, health `/api/tags` |
| `OLLAMA_GTX` | GTX Ollama | FAST (GTX mode) | none | `gtx.ollama.base-url` |
| `GROQ` | Groq | SMART/CLOUD, STT, TTS Orpheus | `GROQ_API_KEY` | property non-blank |
| `OPENROUTER` | OpenRouter | SMART/ULTRA | `OPENROUTER_API_KEY_1/2` | property non-blank |
| `MISTRAL` | Mistral | SMART/ULTRA | `MISTRAL_API_KEY` | property non-blank |
| `CLOUDFLARE_WORKERS_AI` | Cloudflare | FAST/CLOUD | `CLOUDFLARE_API_TOKEN` + account | both set |
| `GEMINI` | Gemini | ULTRA + TTS | `GEMINI_API_KEY_1..4` | property non-blank |

Model allowlists live in `AiModelCatalog`; overrides are validated (`isAllowed`) and can be blocked by privacy (`allowCloud=false`).

---

## 4. Health checks

- `AiProviderHealthService` exposes `publicViews()` → `provider`, `status`, `detail`, `configured`, `knownModels`. `GET /api/v1/ai/providers` returns them plus privacy flags, research tool health and Infisical status.
- Routing only accepts `CONFIGURED` or `AVAILABLE` health states.
- Ollama liveness for hybrid control is separate: `tron.hybrid.ollama-health-url` (default `127.0.0.1:11434/api/tags`), with `AiModelRouter` consulting `HybridRoutingService.allowsLocalInference()` so an admin `FORCE_OFFLINE` blocks local routing even if the socket is up.
- **No scheduled refresh** of provider health was found; health is computed on demand.

---

## 5. Streaming, fallback, timeouts, retries

| Aspect | Reality |
|---|---|
| Streaming | **Not implemented for chat.** `ChatController` returns one JSON `ChatResponse`; no SSE/WebSocket for chat. SSE exists only for desktop agent task events. |
| Fallback | Mode-dependent and explicit. Default chains fall through configured providers; exhibition locks deliberately **disable** fallback (FAST→GTX, SMART→RTX). No silent downgrade to cloud. |
| Per-request `allowCloud` | `AiRequestContext.allowCloud` blocks cloud overrides and cloud candidates; used by local-only CV paths. |
| Timeouts | Chat client 60 s; Ollama 180 s; STT 30 s (Groq 60 s); TTS 30–45 s (Gemini 45 s); Gotenberg 5 s connect / 120 s read; SearXNG 1.5 s connect / 6 s read; interview PDF etc. server defaults. |
| Retries | Gotenberg `max-retries: 1`; provider-level retry not implemented centrally. Frontend does **not** retry AI calls; it surfaces errors. |
| Circuit breaking | Gemini TTS has `failure-cooldown-seconds: 30`; no general circuit breaker. |

---

## 6. Quotas and token management

- `AiQuotaService` + `ai_usage_events` + `ai_quota_reservations` (V12) implement a per-user daily Ultra credit allowance (default 5). `GET /api/v1/ai/usage` returns the summary; ULTRA requests consume credits by feature (`chat 1`, `interview 2`, `codingAgent 2`, `browserAgent 2`, `cvReview 1` in the frontend constants).
- Model context: `OLLAMA_NUM_CTX=4096` default (small), `num_predict` clamped per feature; chat history trimmed by `TRON_SEARCH_MAX_CHAT_HISTORY=24` for search context.
- **No global rate limiting** exists (see doc 10, SEC-04).

---

## 7. Conversation context and memory

| Store | Mechanism | Survives restart? |
|---|---|---|
| Chat messages | `chat_messages` table + in-request history | Yes |
| Chat session profile | `ai_profile`, provider trace (`V5`) | Yes |
| Interview turn engine | `engine_state_json` LONGTEXT (`V22`) | Yes |
| Interview analysis | `interview_analysis` | Yes |
| Voice | `voice_sessions` + in-memory audio clips (TTL 600 s, max 20) | Session yes, audio **no** |
| Search cache | in-memory with TTL 300 s | No |
| Serper budget | file ledger (`data/serper-daily-budget.ledger`) | Yes (if path absolute) |

**AI "memory" is therefore per-feature persistence, not a unified memory service.** There is no cross-feature user memory.

---

## 8. Prompt management

- Prompts are **inline Java strings** in services (`InterviewAnalysisService`, `InterviewTurnEngine`, `CvMagicFillService`, `CvAiAssistService`, `CandidateProfileService`, company analysis, search orchestration).
- No prompt registry, versioning, or externalized templates.
- Japanese prompts include explicit anti-hallucination instructions (e.g. `"発話にない架空の経歴や資格は言及しないでください"`, `InterviewAnalysisService.java:141`), and require `not_assessed`/`score:null` when evidence is missing. This is a genuinely good practice.

---

## 9. Voice pipeline

```
mic → MediaRecorder (webm/wav) → POST /api/v1/voice/turn (multipart)
    → SpeechToTextProvider.transcribe(language, profile)
        → local Whisper worker (STT_BASE_URL) if prefer-local
        → Groq Whisper (whisper-large-v3-turbo)
    → VoiceService → AiGateway (SMART default for VOICE_REASONING)
    → SpeechSynthesisRouter.synthesizeBest(text, language)
        → Gemini Algenib → ElevenLabs → Groq Orpheus (EN only) → VOICEVOX → browser speech
    → WAV stored in AudioStore (UUID, 10 min TTL, max 20 clips)
    → response {transcript, reply, audio_url, latency_ms{stt,llm,tts,total}}
```

- Frontend falls back to `browserSpeechFallback` / Web Speech API when server TTS is unavailable — honest degradation.
- Interview voice answers use the **same router** but advance the interview engine before TTS.
- **Not verified at runtime**: microphone capture, STT accuracy, TTS audio, Japanese handling.

---

## 10. Search integration

- `tron.search.web-search-v1-enabled=false` globally; **true only in `application-prod.yml`**, with private SearXNG at `http://tron-searxng:8080`, paid fallbacks hard-off.
- `SearchOrchestrator` decides whether to search (policy + routing lock + cache) and injects bounded context (`max-context-chars 3500`).
- `SearchResultSanitizer` strips unsafe content; `SafeUrlFetcher` blocks private/loopback/link-local hosts (SSRF guard) for company research.
- Tool health is exposed at `/api/v1/ai/providers` (`researchTools`). The UI shows only an ON/AUTO/OFF toggle and does not surface whether a search actually ran.

---

## 11. Privacy controls

| Flag | Default | Effect |
|---|---|---|
| `TRON_AI_CV_CLOUD_ENABLED` | true | CV magic fill / assist may use cloud |
| `TRON_AI_COMPANY_CLOUD_ENABLED` | true | company analysis may use cloud |
| `TRON_AI_INTERVIEW_CLOUD_ENABLED` | true | interview may use cloud |
| `localOnly` request flag | — | blocks cloud providers at router |
| `allowCloud` context | true | gates cloud overrides |

`GET /api/v1/ai/providers` publishes these flags. There is **no user-facing privacy setting** in the UI to force local-only; the flags are operator-side only.

---

## 12. Findings

| ID | Finding | Severity |
|---|---|---|
| AI-01 | Chat has no streaming; long local generations block up to 60 s (client) / 180 s (server) | P2 usability |
| AI-02 | Static cold-start availability in `config/aiModes.ts` can claim SMART/CLOUD/ULTRA available when the gateway cannot route them | P3 |
| AI-03 | FAST is unavailable by default and, when RTX mode is on, structurally unavailable — yet remains in the primary selector order | P2 product |
| AI-04 | No central retry/circuit breaker for cloud providers; a failing provider costs a full timeout per request | P2 reliability |
| AI-05 | No global rate limiting or per-provider budget except Serper and Ultra credits | P1 security/cost |
| AI-06 | Prompts are inline and unversioned, making behaviour changes hard to review | P3 |
| AI-07 | `num_ctx=4096` default truncates long CV/interview context silently | P2 quality |
