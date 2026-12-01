# 07 — Feature Status Matrix

**Status vocabulary (one primary status per feature):** `VERIFIED_WORKING`, `BACKEND_ONLY`, `FRONTEND_ONLY`, `PARTIAL`, `MOCK`, `BROKEN`, `DISABLED`, `LEGACY`, `NOT_TESTED`, `MISSING`.

**Evidence rules used here**
- `VERIFIED_WORKING` is used only when an automated check **ran in this audit** or the feature is exercised by a passing backend test **and** the UI path exists. It does **not** mean a human used it.
- `PARTIAL` = implemented on both sides but with a documented gap, or not executable in this environment.
- No feature was executed in a live browser against a live backend during this audit (see doc 14).

---

## 1. Matrix

| # | Feature | Primary status | Frontend | Backend | Integration | Runtime test | Evidence | Confidence |
|---:|---|---|---|---|---|---|---|---|
| 1 | Landing page | PARTIAL | Implemented | n/a | n/a | Not viewed | `LandingPage.tsx`, 3D hero, `PricingSection.tsx:32` "coming soon" | HIGH |
| 2 | Email/password auth | VERIFIED_WORKING | Implemented | Implemented | Wired | Backend tests pass | `AuthIntegrationTest`, `AuthController` 6 endpoints, `httpClient` | HIGH |
| 3 | Google OAuth | PARTIAL | Implemented | Implemented | Wired | Not tested (no creds) | `GoogleAuthAndIdentityTest` (unit) passes; `SecurityConfig` conditional `oauth2Login` | MEDIUM |
| 4 | Session refresh / JWT | VERIFIED_WORKING | Implemented | Implemented | Wired | Backend tests pass; TS unit tests **not executed** | `refreshSingleFlight.test.ts` (unwired), `JwtAuthenticationFilter` | HIGH |
| 5 | User profile (account) | PARTIAL | Implemented | Implemented | Wired | Not tested | `ProfilePage` → `/users/me` | MEDIUM |
| 6 | Candidate profile | PARTIAL | Implemented | Implemented | Wired | IT excluded/unverified | `CandidateProfileController` 6 endpoints | MEDIUM |
| 7 | AI Chat | PARTIAL | Implemented | Implemented | Wired | Not tested live | `ChatController` + `ChatService`; JSON only | HIGH |
| 8 | FAST AI (GTX) | DISABLED | Implemented | Implemented | Wired | Not tested | `TRON_AI_GTX_FAST_MODE:false`; router locks FAST when RTX mode on | HIGH |
| 9 | SMART AI (RTX) | DISABLED (for RTX route) | Implemented | Implemented | Wired | Not tested | `TRON_AI_RTX_SMART_MODE:false`; production uses cloud chain | HIGH |
| 10 | CLOUD AI | PARTIAL | Implemented | Implemented | Wired | Not tested | `tryGroqSmart → OpenRouter → Mistral → Cloudflare` | HIGH |
| 11 | ULTRA mode | PARTIAL | Implemented | Implemented | Wired | Not tested | `ultra-enabled:true`, 5 credits/day, Gemini→OpenRouter→Mistral | MEDIUM |
| 12 | Chat history | PARTIAL | Implemented | Implemented | **Broken delete** | Not tested | Sidebar list from `/chat/sessions`; delete local-only | HIGH |
| 13 | AI Gateway | VERIFIED_WORKING | Implemented | Implemented | Wired | Router/quota unit tests pass | `AiModelRouterTest`, `AiModeTest`, `AiQuotaServiceTest` | HIGH |
| 14 | Voice mode | PARTIAL | Implemented | Implemented | Wired | Mic not exercised | `VoiceController.turn`; `VoiceEndpointTest` passes | MEDIUM |
| 15 | Speech-to-text | PARTIAL | via voice | Implemented | Wired | Provider unit tests pass | `RoutingSpeechToTextProviderTest`, Groq/remote tests | HIGH |
| 16 | Text-to-speech | PARTIAL | via voice | Implemented | Wired | Provider unit tests pass | Gemini/ElevenLabs/Groq/VOICEVOX tests; robotic processor test | HIGH |
| 17 | Interview practice | PARTIAL | Implemented | Implemented | Wired | Backend tests pass | `InterviewEndpointTest`, `InterviewSessionTest`, `InterviewTurnEngineTest` | HIGH |
| 18 | Interview agent (agentic prep) | BACKEND_ONLY | Implemented but hidden | Implemented | UI unreachable | `AgentIntegrationTest` passes | `/agent` → `FeatureUnavailablePage`; `AgentController` 5 endpoints | HIGH |
| 19 | Interview memory (V2) | PARTIAL | n/a | Implemented | Wired | Tests pass | `V22__interview_v2_memory.sql`, `InterviewSessionManagerEngineStateTest` | HIGH |
| 20 | Interview scoring | PARTIAL | Implemented | Implemented | Wired | Analysis tests pass | `InterviewAnalysisServiceTest`; deterministic fallback at `InterviewAnalysisService.java:119` | HIGH |
| 21 | Interview feedback | PARTIAL | Implemented | Implemented | Wired | Not tested | `FeedbackPage` uses in-memory `lastAnalysis` + `?interviewId` | MEDIUM |
| 22 | Interview history | PARTIAL | Implemented | Implemented | Wired | Not tested | `HistoryPage` merges localStorage + `GET /interviews` | HIGH |
| 23 | Japanese CV builder | PARTIAL | Implemented | Implemented | Wired | Renderer/contract tests pass; Gotenberg skipped | `CvHtmlPdfRendererTest`, `CvPreviewHtmlContractTest` | HIGH |
| 24 | CV management (uploads) | PARTIAL | Implemented | Implemented | Wired, delete broken | Not tested | `CVManagementPage`, `CvService` | HIGH |
| 25 | PDF export | PARTIAL | Implemented | Implemented | Wired | **Not verified** (Docker/Gotenberg down) | `CvHtmlPdfGotenbergIT` skipped | MEDIUM |
| 26 | Excel export | PARTIAL | Implemented | Implemented | Wired | Template tests error (hard-coded path) | `RirekishoTemplateInspectTest` error, `RirekishoEvidenceWriteTest` error | MEDIUM |
| 27 | Job Finder | DISABLED | Implemented but hidden | Implemented | UI unreachable | Not tested | `/career/jobs` → `FeatureUnavailablePage`; 7 job endpoints | HIGH |
| 28 | Mynavi integration | PARTIAL | hidden | Implemented | Flag on, scraping fragile | Not tested | `CAREER_JOBS_MYNAVI_ENABLED:true`, `CAREER_JOBS_CAREERMAP_MAX_FETCHES` | MEDIUM |
| 29 | CareerMap integration | PARTIAL | hidden | Implemented | Flag on, OAuth off | Not tested | `career.jobs.careermap.oauth-enabled:false` | MEDIUM |
| 30 | Job matching | BACKEND_ONLY | **MISSING** | Implemented | No client | `SkillMatchEngineTest` passes | `/career/matches`; 0 FE refs | HIGH |
| 31 | Job applications | BACKEND_ONLY | **MISSING** | Implemented | No client | Not tested | 5 endpoints; 0 FE refs | HIGH |
| 32 | Career dashboard | BACKEND_ONLY | **MISSING** | Implemented | No client | Not tested | `/career/dashboard`; 0 FE refs | HIGH |
| 33 | Company analysis | BACKEND_ONLY | Implemented but hidden | Implemented | UI unreachable | Not tested | 5 endpoints; route hidden | HIGH |
| 34 | Web search | PARTIAL | toggle only | Implemented | Prod profile only | Search tests pass | `application-prod.yml` enables SearXNG; base yml disables | HIGH |
| 35 | SearXNG | PARTIAL | n/a | Implemented | Compose sidecar | Config/boot tests pass | `SearxngProductionActivationTest`, `SearxngProductionConfigBootTest` | HIGH |
| 36 | AI Mentor | DISABLED | Orphaned page | **MISSING** | Route → unavailable | Not tested | `/mentor` → `FeatureUnavailablePage`; `AIMentorPage.tsx` unreachable | HIGH |
| 37 | Workspace | DISABLED | Orphaned pages | Partial | Routes hidden | Not tested | `App.tsx:96–102` | HIGH |
| 38 | Desktop Agent | BACKEND_ONLY | Orphaned pages | Implemented | UI unreachable | Live tests excluded | 55 files, JavaFX; CI excludes `*Live*` | HIGH |
| 39 | Device pairing | PARTIAL | Connect page reachable | Implemented | Wired | Not tested | `PairingController` 9 endpoints; `ConnectDevicePage` | MEDIUM |
| 40 | OpenCode integration | PARTIAL | hidden | Desktop runtime | Wired | Not tested | `OpenCodeLocalService` (586 LOC) | MEDIUM |
| 41 | Agent task management | BACKEND_ONLY | Orphaned pages | Implemented | UI unreachable | Live tests excluded | `TaskController` 12 endpoints incl. SSE | HIGH |
| 42 | Admin Control Center | PARTIAL | Implemented | Implemented | Wired | `AdminAuthorizationTest` passes | 7 endpoints, role-guarded | HIGH |
| 43 | Settings | PARTIAL | Implemented | Implemented | Wired | Not tested | `SettingsPage` PATCH | MEDIUM |
| 44 | Localization | PARTIAL | 5 locales | n/a | n/a | Not tested | en/ja/bn/ne/my; no `si` | HIGH |
| 45 | Supervisor | BACKEND_ONLY | **MISSING** | Implemented | No client | Unit test passes | 4 endpoints; `SupervisorServiceUnitTest` | HIGH |
| 46 | Native agent engines | BACKEND_ONLY | **MISSING** | Implemented | No client | `NativeAgentRouterTest` passes | 8 endpoints; 0 FE refs | HIGH |
| 47 | File storage | PARTIAL | via CV/profile | Implemented | Wired | Not tested | MinIO client + `tron.storage.local.path` | MEDIUM |
| 48 | Excel template (履歴書) | PARTIAL | n/a | Implemented | Wired | Template tests error | `履歴書フォーマット.xlsx` at root, `CvExcelFiller` | MEDIUM |

---

## 2. Status totals

| Status | Count | Features |
|---|---:|---|
| VERIFIED_WORKING | 3 | email/password auth, session refresh, AI gateway |
| PARTIAL | 31 | landing, OAuth, profiles, chat, AI modes, voice, interview, CV, search, admin… |
| BACKEND_ONLY | 9 | interview agent, job matching, applications, career dashboard, company analysis, desktop agent, agent tasks, supervisor, native agent engines |
| DISABLED | 5 | FAST, SMART (RTX route), Job Finder, Workspace, AI Mentor |
| BROKEN | 0 | no reachable feature is broken end-to-end |
| MOCK | 0 | no feature's *primary* status is MOCK; demo fixtures exist only inside the hidden career page (row 27) |
| MISSING | 0 | absence is recorded inside the owning row (e.g. job matching has no UI) |
| **Total** | **48** | |

> Note: counts overlap where a row carries a secondary note (e.g. Job Finder is `DISABLED` and its providers are `PARTIAL`). The machine-readable `feature-inventory.json` contains one status per feature.

---

## 3. What this means

- The **core exhibition product** is: landing → auth → chat/voice → interview → CV → profile. All of it is implemented; none of it was end-to-end runtime-verified here.
- The **AI mode story shipped to users** (FAST/SMART/CLOUD) does not match production defaults: FAST is off unless GTX is configured; SMART is cloud unless RTX flags are on. The UI reflects this through live `/ai/modes`, which is the right design.
- The **largest implemented-but-invisible assets** are the job/career pipeline, company analysis, and desktop agent. These are candidates for publishing rather than rebuilding.
