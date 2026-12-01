# 03 — Frontend Audit

**Scope:** every route, page, service, context, hook, component and data source in `frontend/src` at `07ede197`.
**Stack:** React 19.2, TypeScript 6.0, Vite 8.3, Tailwind 3.4, react-router-dom 7.18, framer-motion, three.js, recharts.

---

## 1. Routing model

`App.tsx` declares **61 `<Route>` elements**, of which:

| Kind | Count | Notes |
|---|---:|---|
| Real, auth-guarded pages | 15 | chat, voice, career core, CV, interview, settings, profile |
| Real public pages | 10 | landing variants, auth, callback, connect-device, about, help, 404 |
| `FeatureUnavailablePage` routes | 9 | workspace (5), career/jobs, career/interview-agent, career/company-analysis, agent, mentor |
| Redirects (Navigate) | 22 | backward compatibility + legacy deep links |
| Catch-all 404 | 1 | `path="*"` |
| Layout wrapper | 1 | `<Route element={<AppLayout />}>` |

**Explicit statement in source (`App.tsx:36–41`):**
> "Workspace / Desktop Agent / Job Finder / Company Analysis / Mentor / Interview Agent page modules remain in `src/pages/` for future development. Public routes intentionally render `FeatureUnavailablePage` instead of deleting those implementations."

This is **intentional feature hiding**, not a bug — but it is the single largest source of frontend/backend divergence.

---

## 2. Page inventory

| Page | Source | Route(s) | Nav visible | Auth | API dependency | Data | Status | Problems |
|---|---|---|---|---|---|---|---|---|
| LandingPage | `pages/LandingPage.tsx` | `/`, `/landing`, `/features`, `/models`, `/pricing` | yes (logo) | no | none | static | Working (static) | Pricing "coming soon"; heavy 3D hero |
| AuthPage | `pages/AuthPage.tsx` | `/auth` | yes (sign in/up) | no | `/auth/login`, `/auth/register`, `/auth/providers` | real | Working (code) | Google button depends on backend config |
| AuthCallbackPage | `pages/AuthCallbackPage.tsx` | `/auth/callback` | no | no | `/auth/refresh` | real | Working (code) | — |
| ChatModePage | `pages/ChatModePage.tsx` | `/chat`, `/chat/:conversationId` | yes (session list in Sidebar) | RequireAuth | `POST /api/v1/chat`, `GET /chat/sessions` | real + welcome sample | Implemented | No streaming (single JSON reply); session delete is client-side only; 60 s client timeout |
| VoiceModePage | `pages/VoiceModePage.tsx` | `/voice` | yes | RequireAuth | `/voice/turn`, `/voice/audio/{id}` | real | Implemented | Mic/TTS not runtime-tested |
| CareerCenterPage | `pages/CareerCenterPage.tsx` | `/career` | yes | RequireAuth | none (navigation hub) | static | Working | It is a launcher, not a dashboard |
| CandidateProfilePage | `pages/CandidateProfilePage.tsx` | `/career/profile` | yes | RequireAuth | `/career/profile`, `/photo`, `/ai-suggest` | real | Implemented | 1,531 LOC single component |
| DashboardPage | `pages/DashboardPage.tsx` | `/career/interview` | yes | RequireAuth | none directly | static | Working | Interview scores shown only after a session |
| InterviewSetupPage | `pages/InterviewSetupPage.tsx` | `/career/interview/setup` | yes | RequireAuth | `/interviews/start`, `/api/v1/cv` | real | Implemented | 650 LOC |
| InterviewRoomPage | `pages/InterviewRoomPage.tsx` | `/career/interview/room` | yes | RequireAuth | `/interviews/{id}/answers`, `/voice-answer` | real | Implemented | 1,521 LOC; mic/VAD not runtime-tested |
| FeedbackPage | `pages/FeedbackPage.tsx` | `/career/interview/feedback` | yes | RequireAuth | `/interviews/{id}/analysis`, `/report.pdf` | real | Implemented | Depends on in-memory `lastAnalysis`; direct reload needs `interviewId` |
| HistoryPage | `pages/HistoryPage.tsx` | `/career/history` | yes | RequireAuth | `GET /interviews` + localStorage | mixed | Partial | Merges local + server; local entries can duplicate server ones |
| CVManagementPage | `pages/CVManagementPage.tsx` | `/career/cv` | yes | RequireAuth | `/demo/cv/upload`, `/api/v1/cv` | real | Partial | "Generate revised CV" is an explicit unavailable toast; PDF export = `window.print()` |
| CvBuilderPage | `pages/CvBuilderPage.tsx` | `/career/cv-builder` | yes | RequireAuth | 25+ cv-builder endpoints | real | Implemented | 1,223 LOC; very large state machine |
| ProfilePage | `pages/ProfilePage.tsx` | `/profile` | yes | RequireAuth | `/users/me`, profile photo | real | Working | Overlaps CandidateProfilePage |
| SettingsPage | `pages/SettingsPage.tsx` | `/settings` | yes | RequireAuth | `PATCH /users/me/settings` | real | Working | AI mode also editable globally |
| AdminControlPage | `pages/AdminControlPage.tsx` | `/admin` | only for ADMIN/OWNER | **not guarded by RequireAuth** | `/admin/*` | real | Implemented | Page renders for guests then shows sign-in prompt; `/admin/audit` unused |
| AboutPage | `pages/AboutPage.tsx` | `/about` | yes | no | none | static | Working | — |
| HelpPage | `pages/HelpPage.tsx` | `/help` | yes | no | none | static | Working | — |
| ConnectDevicePage | `pages/ConnectDevicePage.tsx` | `/connect-device`, `/devices/connect/:requestId` | no | no | `/desktop-agents/link-requests/*` | real | Implemented | Backend reachable; agent feature hidden |
| NotFoundPage | `pages/NotFoundPage.tsx` | `/404`, `*` | — | no | none | static | Working | — |
| FeatureUnavailablePage | `pages/FeatureUnavailablePage.tsx` | 9 routes | — | no | none | static | Working | — |
| **Orphaned but compiled** | | | | | | | | |
| WorkspaceDashboardPage | `pages/WorkspaceDashboardPage.tsx` | none | no | n/a | none | static | **Unreachable** | Dead UI |
| AgentPage | `pages/AgentPage.tsx` | none (replaced) | no | n/a | `/agents/interview-prep/run` | real | **Unreachable** | Backend works, UI hidden |
| ActiveTasksPage | `pages/ActiveTasksPage.tsx` | none | no | n/a | `/agent-tasks` | real | **Unreachable** | — |
| AgentHistoryPage | `pages/AgentHistoryPage.tsx` | none | no | n/a | `/agent-tasks` | real | **Unreachable** | — |
| AgentTaskDetailPage | `pages/AgentTaskDetailPage.tsx` | none | no | n/a | `/agent-tasks/{id}`, SSE | real + **mock fallback** | **Unreachable** | Contains `MOCK_PREVIEW_TASK`/`MOCK_PREVIEW_MESSAGES` |
| CodingAgentPage | `pages/CodingAgentPage.tsx` | none | no | n/a | `/desktop-agents/devices`, `/agent-tasks` | real | **Unreachable** | — |
| CareerSearchAgentPage | `pages/CareerSearchAgentPage.tsx` | none | no | n/a | `/career/jobs/*`, `/career/ops/status` | real + **demo data** | **Unreachable** | Imports `DEMO_CAREER_RESULTS`, `DEMO_CAREER_STEPS`, `DEMO_CAREER_METRICS` |
| CompanyAnalysisPage | `pages/CompanyAnalysisPage.tsx` | none | no | n/a | `/career/company-analyses/*` | real | **Unreachable** | Backend complete |
| AIMentorPage | `pages/AIMentorPage.tsx` | none | no | n/a | likely chat | real | **Unreachable** | — |
| DevicesPage | `pages/DevicesPage.tsx` | none | no | n/a | `/desktop-agents/devices` | real | **Unreachable** | — |
| InterviewSetup/Room/etc. legacy routes | same components | `/interview/*` | — | RequireAuth (partly) | — | — | Working alias | `/interview` itself redirects |

**Pages shipped in the bundle but unreachable: 10.** They add weight and maintenance cost while providing no user value today.

---

## 3. Navigation availability

`components/layout/Sidebar.tsx` exposes only:

- Primary: `/chat`, `/voice`, `/career/interview`, `/career/cv-builder`, `/profile`
- Career group: `/career`, `/career/interview`, `/career/cv-builder`, `/career/profile`, `/career/history`
- Support: `/`, `/about`, `/help`, `/settings`, `/admin` (role-gated), sign-in/sign-up

No sidebar entry exists for `/workspace`, `/career/jobs`, `/mentor`, `/agent`, `/career/company-analysis` or `/career/interview-agent`. Combined with the `FeatureUnavailablePage` routes, **no user-discoverable path leads to them**.

---

## 4. API clients

| Client | Responsibility | Endpoints | Notes |
|---|---|---:|---|
| `services/httpClient.ts` | base `apiFetch`, auth, token refresh, sessions, CV list, interviews, agents, AI gateway, settings | 30 | Token in memory; single-flight refresh; `updateUserSettings()` uses **PUT** (backend only has PATCH) — unused, latent bug |
| `services/careerCenterClient.ts` | profile, CV builder, jobs, company analyses | 40 | Most complete client; all paths verified to match controllers |
| `services/api.ts` (`tronApi`) | interviews, voice, TTS, CV upload, **localStorage history** | 8 | Contains `submitAnswer` with unused `_audioBlob`; history persisted client-side |
| `services/chatClient.ts` | chat send | 1 | 60 s timeout; maps 401/429/503 to honest labels |
| `services/careerAgentClient.ts` | `/api/v1/agents/career` | 3 | **Path does not exist in `AgentController`** (only `/interview-prep/run`) — dead client |
| `services/desktopAgentClient.ts` | devices, pairing, tasks, approvals | 15+ | Backend paths verified |
| `services/agentRealtimeClient.ts` | SSE task events | 1 | Used only by unreachable `AgentTaskDetailPage` |

### Endpoint mismatch found

`careerAgentClient.ts` posts to `/api/v1/agents/career`, `/api/v1/agents/career/{id}`. `AgentController` exposes `/api/v1/agents/interview-prep/run`, `/runs`, `/runs/{id}`, `/runs/{id}/start-interview`. **The whole `careerAgentClient` is dead code**; its consumers (if any) would receive 404.

---

## 5. Authentication guards

- `RequireAuth` distinguishes three states: loading (spinner), guest (sign-in card with `returnTo`), authenticated (children). It never renders 404 for auth states — good UX.
- `returnTo` is sanitized through `utils/safeReturnTo.ts`; a contract test (`verify-safe-return-to.mjs`) asserts open-redirect safety.
- **`/admin` bypasses `RequireAuth`** and self-checks `user.role`; backend still enforces `hasAnyRole('ADMIN','OWNER')`, so no data exposure, but guests see an admin shell and an error toast.
- `AppContext` bootstrap calls refresh silently; guest mounts do not trigger the session-invalid handler (`httpClient.ts` `hadAccessToken` guard) — correct.

---

## 6. State management

Single React context (`AppContext`, 1,059 LOC) holds: user/session, auth loading, chat sessions & messages, interview config/analysis, AI mode, preferred profile, Ultra credits, search mode, language/translations, toasts, backend health, advanced-modal flags.

Consequences:
- Any context update re-renders every consumer (chat, layout, pages).
- No server-state cache (no React Query/SWR); each page re-fetches manually.
- Interview history is duplicated between localStorage and MySQL (`api.ts` writes localStorage; `HistoryPage` merges both).
- Chat sessions are **loaded from the backend** (`AppContext.tsx:554` → `GET /api/v1/chat/sessions`) and listed in the Sidebar with select/delete. When the server returns none, the UI falls back to `initialSampleChatSession` (`AppContext.tsx:131`), a static welcome message labelled as not a model reply with the id `session-default-1`.
- `deleteChat` must be checked against the backend contract: `httpClient` exposes `GET` sessions but **no DELETE wrapper**, so deletion is local-state only unless `AppContext` calls the API directly (see doc 06, gap G-07).

---

## 7. Loading states, errors, mocks

| Area | Loading | Error handling | Mock/fallback |
|---|---|---|---|
| Auth | yes | `ApiError` + toast | none |
| Chat | yes (sending indicator) | explicit 401/429/503/timeout mapping | no silent fallback (good) |
| Interview | yes | toasts; analysis falls back server-side | server has deterministic fallback scoring |
| CV Builder | yes | `ApiError` + toasts | none |
| CV Management | yes | toasts; "not implemented" warning | `window.print()` for PDF |
| Admin | yes | toast + guest prompt | none |
| Desktop agent task detail | yes | toast | **mock task/messages** |
| Career search (hidden) | yes | toast | **demo results** |

Hardcoded values: AI mode availability defaults (`config/aiModes.ts` marks SMART/CLOUD/ULTRA "Available" until `/ai/modes` returns), provider catalogue, default interview company ("LINEヤフー株式会社"), `DEFAULT_ULTRA_CREDITS {remaining: 5}`.

---

## 8. Components: unused and duplicated

- **Unused page-level components:** 10 (see table).
- **Duplicated concepts:** `ProfilePage` vs `CandidateProfilePage`; `DevicesPage` vs `/workspace/agent/devices`; `AgentPage` vs `/workspace/agent`; two AI-mode selectors (`GlobalAiModeSelector`, `AdvancedAiSettingsModal`) plus `AiProfileSelector`.
- **Large components:** `CandidateProfilePage` 1,531, `InterviewRoomPage` 1,521, `CvBuilderPage` 1,223, `AgentTaskDetailPage` 1,188, `AppContext` 1,059, `CvEditor` 993, `CareerSearchAgentPage` 1,027, `VoiceModePage` 1,014.

---

## 9. Localization

Locale packs: `en`, `ja`, `bn`, `ne`, `my` (+ `aboutTranslations`). Types reference `si`/Sinhala but **no Sinhala pack exists** — confirmed by `docs/CURRENT_STATUS.md` and by directory listing. UI language resolution falls back through `languageResolver.ts`.

---

## 10. Responsive, accessibility, performance

- Responsive: Tailwind breakpoints used throughout; mobile UI was merged then reverted (PR #30 → revert), so current mobile behaviour is the pre-mobile implementation, not the "cohesive mobile experience" described in historical reports.
- Accessibility: semantic headings and `aria-hidden` on decorative icons in audited components; several interactive `div`s with `onClick` (e.g. AI-mode chips) lack `role`/`tabIndex`; no automated a11y suite.
- Performance: production bundle is **one 1,383.69 kB JS chunk (386.14 kB gzip)** plus 135.42 kB CSS; Vite warns >500 kB. No route-level code splitting, though 10 unreachable pages are still bundled. Heavy dependencies (`three`, `framer-motion`, `recharts`) are imported eagerly.

---

## 11. Frontend conclusions

1. The **shipped product surface is much smaller than the codebase**: 15 working authenticated pages vs 32 page files.
2. The strongest integrations are CV Builder, Candidate Profile, Interview and Career Center clients — their paths match the backend.
3. The weakest are chat history (client-only), CV Management export (`window.print()`), career agent client (dead), and the entire hidden workspace/agent/job/mentor surface.
4. The bundle is un-split and includes dead UI; this is the clearest P3 performance item.
