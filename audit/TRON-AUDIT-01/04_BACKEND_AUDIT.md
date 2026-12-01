# 04 — Backend Audit

**Stack:** Spring Boot 4.1.1, Java 21, Spring Security, Spring Data JPA, Flyway, MySQL 8, JJWT 0.12.6, MinIO 8.5, RabbitMQ (optional), PDFBox 3.0.4, Apache POI 5.4 (includes WMF/EMF), jsoup 1.18.3, springdoc 3.1.1.
**Size:** 459 main Java files / 48,621 LOC, 25 controllers, 143 endpoint mappings, 50 JPA entities, 22 migrations, 123 test classes.

---

## 1. Package map and responsibilities

| Package | Responsibility | Health |
|---|---|---|
| `auth` | register/login/refresh/logout, JWT, OAuth2 Google, identities | Strong; ownership + suspension checks present |
| `user` | profile + settings | Small, clean |
| `chat` | chat send, sessions, persistence, gateway call | Functional; no streaming |
| `ai.gateway` | mode/model routing, providers, quotas, health, credentials | Dense but coherent; core of product |
| `ai.research` | Tavily/Firecrawl/SearXNG/Serper search + sanitization | Feature-flagged; prod profile enables SearXNG only |
| `ai.model` / `ai.profile` | model catalogue, AI profiles | Read-only APIs |
| `interview` | sessions, turn engine, question generation, analysis, report | Largest business area |
| `voice` | voice turn (STT→LLM→TTS), audio clips | Works by composition |
| `stt` / `tts` | provider routing (Groq Whisper / remote Whisper; Gemini/ElevenLabs/Groq/VOICEVOX/Supertonic) | Well-factored interfaces |
| `career.profile` | candidate master profile | 923 LOC service |
| `career.cvbuilder` | drafts, versions, suggestions, HTML→PDF, XLSX | 1,045 LOC service + 776 LOC renderer |
| `career.controller` | jobs, matches, dashboard, applications, ops | Mostly **unconsumed** by FE |
| `career.company` | company analysis + research + CV transfer | Complete, UI hidden |
| `cv` | CV upload/parse/extract/suggestions/storage | Functional |
| `desktopagent` | pairing, devices, tasks, approvals, policy, WS, SSE | Complete but product-hidden |
| `agent` / `agentengine` | interview-prep agent runs; native engine sessions | `agent` used by hidden AgentPage; `agentengine` unused by FE |
| `supervisor` | plan/milestone orchestration | No UI, no obvious consumer |
| `admin` | dashboard, users, suspend/restore, platform control, audit | Role-guarded |
| `hybrid` | platform control, load gate, local/cloud routing toggle | Used by AI router |
| `storage` / `queue` | object storage abstraction, queue | MinIO/local |
| `error` | `GlobalExceptionHandler` | Central error contract |
| `system` | `/health`, `/health/ready` | Public |

---

## 2. Controllers and endpoint distribution

| Controller | Base path | Mappings | Notes |
|---|---|---:|---|
| `AdminController` | `/api/v1/admin` | 7 | class-level `@PreAuthorize("hasAnyRole('ADMIN','OWNER')")` |
| `AgentController` | `/api/v1/agents` | 5 | all use `SecurityUtils.getRequiredUserId()` |
| `AgentEngineController` | `/api/v1/agent-engines` | 8 | **no FE consumer** |
| `AiGatewayController` | `/api/v1/ai` | 4 | GET only; modes/models public |
| `ModelController` | `/api/v1` | 1 | `GET /models` public |
| `AiProfileController` | `/api/v1/ai-profiles` | 1 | public |
| `AuthController` | `/api/v1/auth` | 6 | register/login/refresh/logout/me/providers |
| `CompanyAnalysisController` | `/api/v1/career/company-analyses` | 5 | complete; UI hidden |
| `CareerDashboardController` | `/api/v1/career/dashboard` | 1 | **no FE consumer** |
| `CareerJobController` | `/api/v1/career/jobs` | 8 | search/sources/refresh/saved/import/save |
| `CareerMatchController` | `/api/v1/career/matches` | 2 | **no FE consumer** |
| `CareerOpsController` | `/api/v1/career/ops` | 1 | used by hidden career page |
| `JobApplicationController` | `/api/v1/career/applications` | 5 | **no FE consumer** |
| `CvBuilderController` | `/api/v1/career/cv-builder` | 28 | fully consumed by CV Builder |
| `CandidateProfileController` | `/api/v1/career/profile` | 6 | fully consumed |
| `ChatController` | `/api/v1/chat` | 4 | POST + session list/detail/delete |
| `CvController` | (mixed) | 7 | `/demo/cv/upload`, `/api/cv/upload`, `/api/v1/cv…` |
| `DeviceController` | `/api/v1/desktop-agents/devices` | 3 | hidden feature |
| `PairingController` | `/api/v1/desktop-agents` | 9 | partially public by design |
| `TaskController` | `/api/v1/agent-tasks` | 11 (+2 SSE) | hidden feature |
| `InterviewController` | `/api/v1/interviews` | 9 | core |
| `SupervisorController` | `/api/v1/supervisor` | 4 | **no FE consumer** |
| `HealthController` | `/health`, `/health/ready` | 2 | public |
| `UserController` | `/api/v1/users` | 4 | me + settings |
| `VoiceController` | `/api/v1/voice`, `/demo/voice` | 3 | turn, audio, speak |

Full method-by-method inventory: `05_API_INVENTORY.md` and `api-inventory.json`.

---

## 3. Security filters and configuration

- `SecurityConfig`: stateless sessions, CSRF **disabled**, CORS from `CorsConfig`, method security enabled.
  - Public: health, auth register/login/refresh/logout/providers, OAuth endpoints, `/api/v1/models`, `/api/v1/ai-profiles`, `GET /api/v1/ai/modes`, `GET /api/v1/ai/models`, `/api/v1/voice/audio/**`, Swagger, desktop pairing start/poll, `GET /api/v1/desktop-agents/download-info`, `/api/v1/desktop-agent/ws`.
  - `/api/v1/admin/**` → `hasAnyRole("ADMIN","OWNER")`.
  - Everything else authenticated.
- `JwtAuthenticationFilter`: parses bearer token, reloads the user from DB, rejects disabled/suspended accounts with 403 even if the token is valid.
- `ProductionStartupValidator`: fails startup in `prod` when DB password, JWT secret (<32 chars), CORS (`*` or blank) or cookie security is invalid.
- `GlobalExceptionHandler`: single advice; returns `{"detail": …}` matching the frontend parser.
- `CorsConfig`: explicit origins, credentials allowed, `*` rejected.

**Absent:** rate limiting, request throttling, CSRF protection, audit logging for non-admin actions, per-IP abuse controls. See doc 10.

---

## 4. Scheduled tasks and async

| Mechanism | Location | Notes |
|---|---|---|
| `@Scheduled(fixedDelay = 15000)` | `desktopagent/device/DevicePresenceMonitor.java:20` | Marks devices offline after heartbeat timeout |
| SSE | `desktopagent/events/AgentEventBus.java`, `TaskController` (`/agent-tasks/{id}/events`, `/desktop-agents/events`) | Realtime agent task events |
| WebSocket | `desktopagent/connection/DesktopAgentWebSocketConfig/Handler`, `DeviceHandshakeInterceptor` | Device channel; `permitAll` at HTTP layer, device credential checked in handshake |
| RabbitMQ | `spring-boot-starter-amqp`, `queue` package | `tron.rabbitmq.enabled` default true locally, **false in prod** |

No schedulers exist for AI quotas, job refresh, cleanup of audio clips (TTL is handled in-memory), or CV document retention.

---

## 5. External integrations

| Integration | Config | Failure mode |
|---|---|---|
| GTX Ollama | `gtx.ollama.*`, Tailscale Serve + pinned connect IP | FAST unavailable (no fallback when enabled) |
| RTX Ollama | `ollama.*` | SMART unavailable when RTX mode on |
| Groq (LLM + Whisper + Orpheus) | `GROQ_API_KEY` | Falls through route chain / STT router |
| OpenRouter | `OPENROUTER_API_KEY_1/2` | Falls through |
| Mistral | `MISTRAL_API_KEY` | Falls through |
| Cloudflare Workers AI | `CLOUDFLARE_API_TOKEN/ACCOUNT_ID` | Falls through |
| Gemini | `GEMINI_API_KEY_1..4` | ULTRA / Gemini TTS |
| ElevenLabs | `ELEVENLABS_API_KEY` | TTS fallback |
| VOICEVOX | `VOICEVOX_BASE_URL` | TTS fallback |
| Gotenberg | `GOTENBERG_URL` | PDF export fails; LibreOffice fallback only when allowed (prod: false) |
| SearXNG | prod profile, `http://tron-searxng:8080` | Search degrades to no-search |
| Serper / Tavily / Firecrawl | keys + flags | Search tools unavailable |
| MinIO / local FS | `MINIO_*` or `tron.storage.local.path` | Upload/export fails |
| Infisical | disabled by default | Secrets must come from env |

---

## 6. Business logic implemented but not exposed to the frontend

| Capability | Endpoints | Evidence |
|---|---|---|
| Career dashboard | `GET /api/v1/career/dashboard` | 0 frontend references |
| CV ↔ job matching | `POST/GET /api/v1/career/matches` | 0 frontend references |
| Job application pipeline + status history | 5 endpoints | 0 frontend references |
| Supervisor plans/milestones | 4 endpoints | 0 frontend references |
| Native agent engines (OpenCode/OpenClaw sessions) | 8 endpoints | 0 frontend references |
| Career agent client | `careerAgentClient.ts` points at `/agents/career` | endpoint does not exist |
| Admin audit log | `GET /api/v1/admin/audit` | 0 frontend references |
| CV mark-primary | `POST /api/v1/cv/{id}/primary` | 0 frontend references |
| Interview repeat | `POST /api/v1/interviews/{id}/repeat` | 0 frontend references |
| Chat session delete | `DELETE /api/v1/chat/sessions/{id}` | FE deletes local state only |
| Desktop agent whole surface | pairing/devices/tasks/SSE | UI routes replaced by `FeatureUnavailablePage` |

---

## 7. Backend implementation quality notes

- **Strengths:** consistent constructor injection; typed DTO records/classes; `SecurityUtils.getRequiredUserId()` used broadly; ownership checks in chat, interview, CV, CV builder, company analysis, agent runs; provider interfaces (`GatewayProvider`, `SpeechToTextProvider`, `TextToSpeechProvider`) are clean and testable; `AiModelRouter` encodes explicit, documented routing policy.
- **Concentration risks:** `CvBuilderService` (1,045), `CandidateProfileService` (923), `DesktopAgentPlanner` (1,013), `TaskOrchestrator` (839), `InterviewTurnEngine` (828), `InterviewService` (802), `CvHtmlPdfRenderer` (776).
- **Layering leaks:** `InterviewController` performs STT, interview advancement and TTS; `CvController` mixes demo and v1 paths; `CvBuilderController` mixes preview/export/versioning.
- **Duplication:** two CV document models (`cv_documents` vs `cv_builder_drafts`) with separate services and suggestion tables; two agent systems (`agent` interview-prep runs vs `desktopagent` tasks vs `agentengine` sessions); two AI profile concepts (`ai_profiles` table/API and `AiProfile` enum).
- **Config:** extensive env-driven settings with safe defaults; `application.yml` contains a development JWT secret fallback guarded by the prod validator.
