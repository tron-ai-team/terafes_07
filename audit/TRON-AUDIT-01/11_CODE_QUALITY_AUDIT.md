# 11 — Code Quality and Technical Debt Audit

**Basis:** 48,621 backend LOC, 41,015 frontend LOC, 55 desktop-agent files. Findings are tied to source, not style preference.

---

## 1. Layering and dependency direction

**Healthy**
- `controller → service → repository` is the dominant flow; repositories are Spring Data interfaces.
- External systems sit behind interfaces: `GatewayProvider`, `SpeechToTextProvider`, `TextToSpeechProvider`, `ObjectStorageService`, `DocumentTextExtractor`.
- AI routing policy is centralised in one class (`AiModelRouter`) instead of being scattered across features — a real strength.
- DTOs are separated from entities in the mature areas (`career`, `cv`, `interview`).

**Violations**
| Location | Problem |
|---|---|
| `InterviewController.submitVoiceAnswer` | Controller performs STT, interview progression and TTS (≈90 lines) |
| `CvBuilderController` | Preview HTML, export, versions, suggestions, photo all in one controller (28 mappings) |
| `CvController` | Serves both `/demo/*` demo paths and `/api/v1/*` product paths with different conventions |
| `AgentController` vs `careerAgentClient` | Frontend expects a path the backend never had |
| `ChatService` | Business logic + prompt assembly + persistence + gateway call in one 500+ LOC service |

---

## 2. God classes / oversized units

| LOC | Unit | Why it matters |
|---:|---|---|
| 1,859 | `DesktopAgentApp` | UI + runtime wiring + protocol in one class |
| 1,531 | `CandidateProfilePage.tsx` | Form, validation, photo, AI suggest, i18n in one component |
| 1,521 | `InterviewRoomPage.tsx` | Recorder, VAD, transcript, progression, TTS playback, UI |
| 1,274 | `AgentRuntime` | Execution loop + tools + approvals |
| 1,223 | `CvBuilderPage.tsx` | Draft lifecycle, autosave, modals, export, conflict resolution |
| 1,059 | `AppContext.tsx` | Auth + chat + interview + AI + i18n + toasts |
| 1,045 | `CvBuilderService` | Persistence + prompting + rendering + exports |
| 1,013 | `DesktopAgentPlanner` | Planning + parsing |
| 923 | `CandidateProfileService` | Profile CRUD + photo + AI suggest + completeness |
| 839 | `TaskOrchestrator` | Task state machine + tools + approvals |
| 828 | `InterviewTurnEngine` | Prompting + scoring + topic inference + fallback |
| 802 | `InterviewService` | Session lifecycle + persistence + analysis + PDF |

None of these is unmaintainable today, but all are change magnets: a single edit touches multiple concerns and needs broad regression testing.

---

## 3. Duplication

| Duplicate | Evidence | Recommendation class |
|---|---|---|
| Two CV stacks | `CvService`/`cv_documents` vs `CvBuilderService`/`cv_builder_drafts` | Consolidate later |
| Three agent models | `agent_runs`, `agent_tasks`, `agent_engine_sessions` | Keep desktop separate; retire unused |
| Two profile pages | `ProfilePage` vs `CandidateProfilePage` | Merge UX |
| Two AI settings surfaces | `GlobalAiModeSelector`, `AdvancedAiSettingsModal`, `AiProfileSelector` | Consolidate |
| Two AI availability sources | static `AI_MODES` defaults + `/ai/modes` | Single source |
| Interview history in two stores | localStorage (`api.ts`) + MySQL | Drop localStorage |
| Provider routing repeated per feature | `ChatService`, `VoiceService`, `InterviewAnalysisService`, `CvMagicFillService` each assemble `AiRequestContext` | Extract helper (not urgent) |

---

## 4. Dead / unreachable code

| Item | Evidence |
|---|---|
| 10 page components unreachable | doc 03 §2 |
| `careerAgentClient.ts` (3 endpoints) | paths do not exist |
| `authApi.updateUserSettings` (PUT) | 405 latent |
| `authApi.getChatSession` | no caller |
| `useTranslation` hook and locale packs partly unused by pages | pages use `AppContext.t` |
| `WorkspaceDashboardPage`, `DevicesPage`, `AIMentorPage` | no route |
| `agentengine` (8 endpoints), `supervisor` (4 endpoints) | no consumer |
| `desktop_device_access` table | no entity/reference |
| `PolicyProbe.class` committed at `desktop-agent/PolicyProbe.class` | build artifact in VCS |

---

## 5. Naming and consistency

- Backend: package-per-feature, `*Controller/*Service/*Repository/*Entity/*Dto` conventions are consistent.
- Frontend: page naming is inconsistent (`CvBuilderPage` vs `CVManagementPage` vs `CandidateProfilePage`), and AI mode is called "profile" in some code (`aiProfile`) and "mode" in others (`selectedAiMode`), which forces `mapAiModeToBackendProfile`.
- API paths mix conventions: `/api/v1/career/cv-builder/...` (product) vs `/demo/cv/upload` and `/demo/voice/speak` (demo) vs `/api/cv/upload` (legacy alias). This is the clearest public-contract inconsistency.

---

## 6. Error handling

**Good**
- `GlobalExceptionHandler` produces a uniform `{"detail": ...}` body; frontend `parseErrorDetail` matches it.
- AI errors are mapped to honest user labels (no fake success): 401/429/503/timeout.
- TTS failure does not destroy a successful interview turn (`InterviewController` try/catch).
- Some silent catches are deliberate and commented (`AppContext` settings save).

**Weak**
- Many `catch { /* ignore */ }` blocks in `AppContext` (`loadUserData`, language/AI settings) hide server errors from the user.
- `httpClient` swallows refresh failure and returns the original 401; callers must handle.
- No correlation id / request id in logs or responses.

---

## 7. Configuration quality

- Strong: everything is env-driven with safe defaults; prod validator; no secrets in YAML.
- Weak: 200+ environment knobs across AI/search/voice/CV; no single documented `.env` contract for operators (`deploy/runtime.env.example` exists but drift is likely).
- Hardcoded product values in frontend: default interview company/job, AI model catalogue, credit costs.

---

## 8. Maintainability assessment by module

| Module | Grade | Rationale |
|---|---|---|
| Auth/security | A− | Clear, defensive, tested |
| AI gateway | B+ | Dense but coherent; needs rate limiting & retries |
| CV builder | B− | Feature-rich, huge service, dual stack |
| Interview | B− | Good engine separation, fat controller/service |
| Career/jobs | C+ | Implemented, untested live, no UI |
| Desktop agent | C | Large classes, live tests excluded, product-hidden |
| Frontend | C+ | Strong clients, giant pages, dead surfaces |
| Docs | D | Contradict current code (doc 01 §5) |

---

## 9. What should NOT be "cleaned up" blindly

- Do not delete `FeatureUnavailablePage` routes or orphaned pages without a product decision — they are the fallback for an intentional launch scope.
- Do not merge the three agent models without understanding device-bound execution semantics.
- Do not refactor `AiModelRouter` policy: the "no silent fallback" rules are deliberate exhibition behaviour.
- Do not reset Flyway or squash migrations: production history is the only record of deployed schema.
