# 06 — Frontend / Backend Gap Matrix

**Method:** for every user-visible feature, the chain `UI → API client → Controller → Service → Repository/provider → response → UI` was traced in source. A gap is recorded only where the break is visible in code.

**Distinction used throughout:**
- **INTENTIONAL_HIDING** — the feature is deliberately not published (`FeatureUnavailablePage`, disabled flags). Not a bug, but a product decision that must be confirmed.
- **BUG** — code intends to work but the contract or state handling is wrong.
- **INCOMPLETE** — scaffolding exists on one side only.

---

## 1. Summary

| Class | Count | Examples |
|---|---:|---|
| INTENTIONAL_HIDING (routes) | 9 | workspace, agent, jobs, company analysis, interview agent, mentor |
| BUG (contract/state) | 6 | chat delete, settings PUT, career agent paths, CV delete, history duplication, admin guard |
| INCOMPLETE / ORPHANED | 4 | search-mode persistence, CV suggestions, AI audit view, session detail |

The dominant pattern is **not broken code — it is withheld code**. The backend is frequently ahead of the published UI.

---

## 2. Integration matrix (reachable product surface)

| # | Feature | UI | API client | Controller | Service / provider | Response used | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | Sign in / sign up | AuthPage | `authApi` | `AuthController` | `AuthService`, `UserRepository`, BCrypt | token + user | Wired |
| 2 | Google OAuth | AuthPage → redirect | — | `OAuth2SuccessHandler` | `GoogleIdentityService` | refresh cookie → `/auth/callback` | Wired (needs Google creds) |
| 3 | Session refresh | AppContext | `refreshSessionSingleFlight` | `AuthController.refresh` | `RefreshTokenRepository` | new access token | Wired |
| 4 | Chat reply | ChatModePage | `chatClient` | `ChatController` | `ChatService` → `AiGateway` | `reply`, `model`, `search` | Wired, JSON only |
| 5 | Chat sessions | Sidebar | `authApi.getChatSessions` | `ChatController` | `ChatSessionRepository` | summaries + messages | Wired |
| 6 | Chat delete | Sidebar | **none** | `DELETE /chat/sessions/{id}` | — | — | **BUG G-07** |
| 7 | AI mode switch | Global selector | `authApi.updateSettings` | `UserController` PATCH | `UserSettingsRepository` | settings | Wired |
| 8 | AI mode availability | selector | `authApi.getAiModes` | `AiGatewayController.modes` | `AiModelRouter` | `fastAvailable` etc. | Wired |
| 9 | Voice turn | VoiceModePage | `tronApi.submitVoiceTurn` | `VoiceController.turn` | STT → gateway → TTS | transcript, reply, audio url | Wired |
| 10 | Candidate profile | CandidateProfilePage | `careerCenterClient` | `CandidateProfileController` | `CandidateProfileService` | profile JSON | Wired |
| 11 | Profile photo | CandidateProfilePage | `careerCenterClient` | same | MinIO/local storage | blob | Wired |
| 12 | Profile AI suggest | CandidateProfilePage | `suggestProfileText` | `/ai-suggest` | `CandidateProfileService` → gateway | suggestions | Wired |
| 13 | CV builder drafts | CvBuilderPage | `careerCenterClient` | `CvBuilderController` | `CvBuilderService` | draft JSON | Wired |
| 14 | CV magic fill | CvBuilderPage | `magicFill` | `/magic-fill` | `CvMagicFillService` → gateway | suggestions | Wired |
| 15 | CV AI assist | CvEditor | `aiAssist` | `/ai-assist` | `CvAiAssistService` | suggestion | Wired |
| 16 | CV preview HTML | CvLivePreview | `previewHtml` | `/preview-html` POST | `CvHtmlPdfRenderer` | HTML blob | Wired |
| 17 | CV export PDF/XLSX | CvBuilderPage | `exportDraft` + `downloadDocument` | `/export`, `/documents/{id}/download` | Gotenberg / POI | file | Wired (needs Gotenberg) |
| 18 | CV upload + parse | CVManagementPage | `tronApi.uploadCV` | `/demo/cv/upload` | `CvService`, extractors | parsed summary | Wired |
| 19 | CV list | CVManagementPage | `authApi.getCvDocuments` | `CvController` | `CvDocumentRepository` | list | Wired |
| 20 | CV delete | CVManagementPage | **none** | `DELETE /api/v1/cv/{id}` | — | — | **BUG G-08** (local-only removal) |
| 21 | "Generate revised CV" | CVManagementPage | — | — | — | — | Explicit "not implemented" toast (honest) |
| 22 | Interview start | InterviewSetupPage | `tronApi.startInterview` | `InterviewController.start` | `InterviewService`, generator | questions | Wired |
| 23 | Interview answer | InterviewRoomPage | `submitAnswer` | `/answers` | `InterviewTurnEngine` | next question | Wired |
| 24 | Interview voice answer | InterviewRoomPage | `submitInterviewVoiceAnswer` | `/voice-answer` | STT + engine + TTS | transcript + audio | Wired |
| 25 | Interview analysis | FeedbackPage | `getInterviewAnalysis` | `/analysis` | `InterviewAnalysisService` | scores | Wired |
| 26 | Interview PDF report | FeedbackPage | `downloadInterviewReport` | `/report.pdf` | PDF service | PDF | Wired |
| 27 | Interview history | HistoryPage | `authApi.getInterviews` + localStorage | `GET /interviews` | repo | list | Wired, **BUG G-09** duplication |
| 28 | Interview delete/repeat | none | — | backend only | — | — | BACKEND_ONLY |
| 29 | Settings | SettingsPage | `authApi.updateSettings` | PATCH settings | repo | settings | Wired |
| 30 | Profile page | ProfilePage | `careerCenterClient.getUserMe` | `UserController` | repo | user+candidate | Wired |
| 31 | Admin | AdminControlPage | `apiFetch` | `AdminController` | `AdminControlService` | data | Wired, **BUG G-10** guard |
| 32 | Device connect | ConnectDevicePage | `desktopAgentClient` | `PairingController` | pairing service | link state | Wired, feature hidden |

---

## 3. Intentional hiding (not bugs)

| Route | Page component status | Why this is intentional (evidence) |
|---|---|---|
| `/workspace`, `/workspace/agent`, `/workspace/agent/devices`, `/workspace/agent/tasks`, `/workspace/agent/tasks/:id`, `/workspace/agent/history` | full implementations exist | `App.tsx:36–41` comment; `docs/CURRENT_STATUS.md` "Desktop Agent … disabled / unsafe for public beta messaging" |
| `/agent` | `AgentPage` + `/agents/interview-prep/run` | same comment |
| `/career/jobs` | `CareerSearchAgentPage` + full job API | comment + `CURRENT_STATUS.md` "Job Finder demo fixtures … keep separate from live search UX" |
| `/career/company-analysis` | `CompanyAnalysisPage` + 5 endpoints | comment |
| `/career/interview-agent` | agent prep flow | comment |
| `/mentor` | `AIMentorPage` | comment |

**However:** the code is still compiled and shipped, and `FeatureUnavailablePage` copy says "not published yet", which implies future availability. Product must decide: publish, or remove from the bundle.

---

## 4. Confirmed bugs

| ID | Bug | Evidence | Impact | Severity |
|---|---|---|---|---|
| G-07 | Chat conversation delete is client-only | `AppContext.tsx:834–843` filters state; no API call; backend `DELETE /api/v1/chat/sessions/{id}` exists | Deleted chats return after reload; user cannot remove server data | Medium |
| G-08 | CV document delete is client-only | `CVManagementPage` shows "CV removed" toast; `httpClient` has no delete wrapper; backend DELETE exists | Uploaded CV reappears after reload; storage never freed | Medium |
| G-09 | Interview history duplicated | `api.ts` writes localStorage on analysis; `HistoryPage` merges local + server | Duplicate rows, stale local scores | Low/Medium |
| G-10 | `/admin` not wrapped in `RequireAuth` | `App.tsx:236`; page self-checks role | Guest sees admin shell; backend still 401/403 | Low |
| G-11 | `authApi.updateUserSettings` uses PUT | `httpClient.ts:613` PUT vs `UserController` `@PatchMapping` | Dead function; 405 if ever called | Low (latent) |
| G-12 | `careerAgentClient` targets non-existent endpoints | `/api/v1/agents/career` vs `AgentController` paths | Any future use fails with 404 | Low (dead code) |

---

## 5. Incomplete integrations

| ID | Item | What exists | What is missing |
|---|---|---|---|
| I-01 | Search mode toggle | button cycles off/auto/on, sent as `searchMode` | no persistence; backend prod-profile only; user cannot tell whether search actually ran except via `search` metadata |
| I-02 | CV suggestions | `GET /api/v1/cv/{id}/suggestions` + `CvSuggestionsResponse` | no UI surface for legacy CV documents |
| I-03 | Chat session detail | `GET /chat/sessions/{id}` + client wrapper | no caller; messages come from the list payload instead |
| I-04 | Admin audit | `GET /admin/audit` | no view |
| I-05 | Career dashboard / matches / applications | 8 endpoints | no UI at all (not even a hidden page) |
| I-06 | Supervisor + native agent engines | 12 endpoints | no UI, no documented consumer |
| I-07 | CV primary flag | `POST /api/v1/cv/{id}/primary` | no UI |
| I-08 | Interview repeat/delete | 2 endpoints | no UI |
| I-09 | Sinhala locale | `SupportedLanguage` mentions `si` | no locale pack |

---

## 6. Silent failure analysis

| Scenario | What the user sees | Actual behaviour |
|---|---|---|
| Search toggle ON when prod search disabled | normal reply | `searchMode` ignored server-side; no disclosure |
| CV delete | "CV removed" toast | only React state changes |
| Chat delete | conversation disappears | server copy persists |
| Settings save while unauthenticated | toast | 401 swallowed in `AppContext` (`catch(() => {})`) |
| AI mode saved as preference | mode chip changes | settings PATCH may 401 silently for guests |
| Interview analyse on refresh without `interviewId` | empty state | `lastAnalysis` is in-memory |
| Feedback report for id `tron-inv-none` | download disabled | guarded in code (good) |

---

## 7. Why integrations are incomplete (evidence-based)

1. **Exhibition time pressure** — commit history shows repeated "final integration report" commits followed by reverts (mobile UI merged then reverted within a day).
2. **Deliberate risk reduction** — `docs/CURRENT_STATUS.md` explicitly marks Desktop Agent and live job scraping as "unsafe for public beta messaging"; the router change is the implementation of that decision.
3. **Parallel implementations never consolidated** — 34 unmerged branches produce duplicate services (two CV document models, three agent systems).
4. **Frontend-first shutdown** — some features (`career/matches`, `applications`, `dashboard`, `supervisor`, `agent-engines`) were built backend-first and never got UI.
