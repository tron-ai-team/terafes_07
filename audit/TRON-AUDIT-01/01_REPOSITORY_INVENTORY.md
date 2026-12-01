# 01 — Repository Inventory

**Mission:** TRON-AUDIT-01
**Mode:** AUDIT ONLY (no implementation, no commit, no push)
**Audit date:** 2026-11-29
**Repository:** `https://github.com/tron-ai-team/terafes_07.git`

---

## 1. Git baseline

| Property | Value | Evidence |
|---|---|---|
| Current branch | `feature/tron-next-upgrade` | `git rev-parse --abbrev-ref HEAD` |
| Current commit SHA | `07ede197c47012551dd2c943908e60fabb38a30b` | `git rev-parse HEAD` |
| Remote | `origin` → `https://github.com/tron-ai-team/terafes_07.git` (fetch + push) | `git remote -v` |
| Relationship to `origin/main` | **0 ahead / 0 behind** — branch is identical to `origin/main` | `git rev-list --left-right --count origin/main...HEAD` → `0 0` |
| Merge base | `07ede197…` (same as HEAD) | `git merge-base origin/main HEAD` |
| Working tree | **Clean** at start of audit (`git status --porcelain` empty) | `git status` |
| Total commits in history | 195 | `git rev-list --count HEAD` |
| First commit | 2026-10-09 14:18:41 +0900 | `git log --reverse` |
| Latest commit | 2026-11-15 15:57:22 +0900 | `git log -1` |
| Tags | **None** | `git tag` |
| Local branches | `feature/tron-next-upgrade` (current), `main` | `git branch` |
| Remote branches | 37 (see §7) | `git branch -a` |

**HEAD commit subject:** `Merge pull request #33 from tron-ai-team/hotfix/tron-restore-pre-mobile-ui`

### Interpretation

- The "current development branch" is not ahead of `origin/main`; **no unmerged upgrade work exists on it**. Any upgrade will start from the exact production-equivalent tree.
- The only observable release mechanism is PR merges into `main` (PR #33 is the tip). No tags are used, so releases are identified by commit SHA / container digest.
- The last three commits are a **revert pair**: PR #30 (mobile UI) and PR #31 (its report) were merged, then both reverted by `0df865cf`/`5dfea00e`, then re-merged PR #33 to restore the pre-mobile UI. The mobile UI implementation exists only in history/remote branches, **not** in the current tree.

---

## 2. Repository structure

```
terafes_07/
├── .github/workflows/      5 workflows (CI, backend release, staging, legacy deploy, publish-release)
├── backend/
│   ├── backend-spring/     Spring Boot 4.1.1 / Java 21 (459 main Java files, 48,621 LOC)
│   ├── stt-worker/         Python STT worker
│   └── docs/
├── frontend/               React 19 + Vite (156 src files, ~41,015 LOC)
├── desktop-agent/          JavaFX 21 + OpenCode client (Windows)
├── deploy/                 Compose, Nginx, systemd, Cloudflare, release controller scripts
├── docs/                   38 documentation files (plus 3 evidence folders)
├── evidence/               3 evidence folders (CV, About, CV-v3)
├── scripts/                17 utility scripts
├── tools/                  5 tools
├── voice-samples/          15 sample voice assets
├── docker-compose.yml      local Gotenberg only
└── 21 root-level markdown reports + .cmd/.ps1 startup scripts
```

### Tracked file counts (1,224 tracked files)

| Area | Files |
|---|---|
| `backend/` | 650 |
| `frontend/` | 254 |
| `docs/` | 120 |
| `desktop-agent/` | 55 |
| `deploy/` | 51 |
| `evidence/` | 22 |
| `scripts/` | 17 |
| `voice-samples/` | 15 |
| `tools/` | 5 |
| `.github/` | 5 |

### File types

| Type | Count | Type | Count |
|---|---|---|---|
| `.java` | 621 | `.json` | 21 |
| `.png` | 141 | `.ps1` | 20 |
| `.tsx` | 112 | `.yml` | 17 |
| `.md` | 82 | `.sh` | 13 |
| `.ts` | 46 | `.wav` | 9 |
| `.py` | 25 | `.mjs` | 9 |
| `.sql` | 23 | `.cmd` | 9 |
| `.html` | 6 | `.pdf` | 5 |
| `.css` | 5 | `.properties` | 2 |

---

## 3. Source size

| Metric | Value |
|---|---|
| Backend main Java files | 459 |
| Backend main Java LOC | 48,621 |
| Backend test Java files | 123 |
| Frontend `src` files | 156 |
| Frontend TS/TSX LOC | 41,015 |
| Frontend pages | 32 |
| Frontend routes declared | 61 `<Route>` elements |
| Backend controllers | 25 |
| Backend endpoint mappings | 143 |
| Flyway migrations | 22 (`V1` … `V22`) |
| JPA entities | 50 |
| Database tables created by migrations | 53 |

### Largest source files (technical-debt hotspots)

| LOC | File |
|---:|---|
| 1,859 | `desktop-agent/src/main/java/com/tronai/desktop/app/DesktopAgentApp.java` |
| 1,531 | `frontend/src/pages/CandidateProfilePage.tsx` |
| 1,521 | `frontend/src/pages/InterviewRoomPage.tsx` |
| 1,274 | `desktop-agent/src/main/java/com/tronai/desktop/app/AgentRuntime.java` |
| 1,223 | `frontend/src/pages/CvBuilderPage.tsx` |
| 1,188 | `frontend/src/pages/AgentTaskDetailPage.tsx` |
| 1,059 | `frontend/src/context/AppContext.tsx` |
| 1,045 | `backend/.../career/cvbuilder/CvBuilderService.java` |
| 1,027 | `frontend/src/pages/CareerSearchAgentPage.tsx` |
| 1,014 | `frontend/src/pages/VoiceModePage.tsx` |
| 1,013 | `backend/.../desktopagent/task/DesktopAgentPlanner.java` |
| 993 | `frontend/src/components/cvBuilder/CvEditor.tsx` |
| 923 | `backend/.../career/profile/CandidateProfileService.java` |
| 839 | `backend/.../desktopagent/task/TaskOrchestrator.java` |
| 833 | `frontend/src/templates/rirekishoCanonicalTemplate.ts` |
| 828 | `frontend/src/pages/CVManagementPage.tsx` |
| 828 | `backend/.../interview/engine/InterviewTurnEngine.java` |
| 802 | `backend/.../interview/service/InterviewService.java` |
| 776 | `backend/.../career/cvbuilder/CvHtmlPdfRenderer.java` |
| 762 | `frontend/src/pages/AgentPage.tsx` |

---

## 4. Module structure

### Backend packages (`com.tronai.*`)

`admin`, `agent`, `agentengine`, `ai` (+ `gateway`, `gateway/credential`, `gateway/provider`, `gateway/usage`, `model`, `profile`, `research`, `research/search`, `secrets`), `auth` (+ `identity`, `oauth2`), `career` (+ `company`, `config`, `controller`, `cvbuilder`, `cvbuilder/gotenberg`, `dto`, `entity`, `i18n`, `profile`, `repo`, `service`, `service/provider`, `util`), `chat`, `config`, `cv` (+ `extractor`, `parser`, `service`), `desktopagent` (+ `approval`, `connection`, `device`, `events`, `pairing`, `policy`, `protocol`, `task`), `error`, `hybrid`, `interview` (+ `engine`, `generator`, `service`, `session`), `language`, `queue`, `storage`, `stt`, `supervisor`, `system`, `tts`, `user`, `voice`.

### Frontend structure

`src/pages` (32 pages), `src/components/{about,agent,auth,career,common,cvBuilder,landing,layout,settings}`, `src/services` (5 clients + 2 unit tests), `src/context/AppContext.tsx`, `src/hooks`, `src/locales/{en,ja,bn,ne,my}`, `src/config`, `src/types`, `src/utils`, `src/templates`, `src/data`.

### Desktop agent

JavaFX 21 modules: `app`, `browser`, `filesystem`, `policy`, `process`, `protocol`, `runtime`, `security`, `terminal`, `tools`, plus `playwright-helper` (Node) and PowerShell installer scripts.

---

## 5. Existing documentation (82 markdown files)

Root-level mission reports (21): `AGENTIC_INTERVIEW_AGENT_README.md`, `CODEX_SERVER_START_HERE.md`, `CV_EXCEL_TEMPLATE_MAPPING.md`, `README.md`, `RELEASE_SNAPSHOT_TRON-AI-v1-beta-rc1.md`, `TRON_AI_GATEWAY_API_CONTRACT.md`, `TRON_AUTH_DEVICE_API_CONTRACT.md`, `TRON_DEPLOYMENT_PREPARATION_REPORT.md`, `TRON_DESKTOP_AGENT_ARCHITECTURE.md`, `TRON_DESKTOP_AGENT_FRONTEND_CONTRACT.md`, `TRON_FINAL_FULLSTACK_INTEGRATION_REPORT.md`, `TRON_FRONTEND_BACKEND_API_MATRIX.md`, `TRON_FULLSTACK_E2E_TEST_REPORT.md`, `TRON_GITHUB_INTEGRATION_REPORT.md`, `TRON_GOTENBERG_INTEGRATION_REPORT.md`, `TRON_LEGACY_REMOVAL_AND_CLEANUP_REPORT.md`, `TRON_ONE_CLICK_STARTUP_REPORT.md`, `TRON_PUBLIC_PRODUCT_ARCHITECTURE.md`, `TRON_UBUNTU_SERVER_DEPLOYMENT_GUIDE.md`.

`docs/` (38): architecture, API reference, deployment, CV builder (V2/V3), interview, SearXNG activation, core-polish phase reports, backend-intelligence release gates, mobile rollback report.

### Documentation contradictions found (verified against source)

| # | Document claim | Verified reality | Severity |
|---|---|---|---|
| D1 | `docs/ARCHITECTURE.md`: "Flyway V1–V18" | Migrations run **V1 through V22** (`V19_candidate_profile_master` … `V22_interview_v2_memory`) | Medium |
| D2 | `README.md`: "This folder currently has **no project `.git`**" | A full Git repository exists (195 commits, origin configured) | High (misleading) |
| D3 | `README.md` and `docs/CURRENT_STATUS.md` link `TRON_AI_MASTER_RELEASE_READINESS_REPORT.md` as "authoritative" | **File does not exist anywhere in the repository** | High |
| D4 | `docs/CURRENT_STATUS.md`: "Chat, Settings, **Workspace shell**, AI Gateway" listed as working | `/workspace`, `/workspace/agent`, `/agent`, `/mentor` all render `FeatureUnavailablePage` (`App.tsx:96–102,222,227`) | High |
| D5 | `docs/CURRENT_STATUS.md`: "Job Finder UI (Career V1 only)" | `/career/jobs` renders `FeatureUnavailablePage` (`App.tsx:121`); route is not reachable as a working product | High |
| D6 | `docs/ARCHITECTURE.md`: voice = "Whisper STT worker + VOICEVOX TTS" | Actual router: Groq Whisper / remote Whisper, TTS order Gemini → ElevenLabs → Groq Orpheus → VOICEVOX → browser fallback | Medium |
| D7 | `docs/CURRENT_STATUS.md` "Updated 2026-11-06" | Code changed through 2026-11-15, including a full mobile-UI revert | Medium |
| D8 | Root `TRON_FULLSTACK_E2E_TEST_REPORT.md` / `TRON_FINAL_FULLSTACK_INTEGRATION_REPORT.md` describe completed E2E integration | Current routing hides 8+ feature areas and several backend APIs have no frontend consumer (see doc 06) | High |

**Conclusion:** historical completion reports cannot be trusted as current-state evidence. Every status in this audit was re-derived from source code at `07ede197`.

---

## 6. Existing test suites

| Suite | Location | Count | Notes |
|---|---|---|---|
| Backend JUnit tests | `backend/backend-spring/src/test/java` | 123 files | Mix of unit, `*IT` integration, and `*Live*` tests requiring local runtimes |
| Frontend unit tests | `frontend/src/services/__tests__` | 2 files | `authLifecycle.test.ts`, `refreshSingleFlight.test.ts` (Vitest style, **no test runner configured** in `package.json`) |
| Frontend contract scripts | `frontend/scripts/*.mjs` | 4 scripts | `verify-ai-mode-selection`, `verify-safe-return-to`, `verify-core-nav-contract`, `verify-chat-error-mapping` — wired into `npm run build` |
| Frontend E2E | `frontend/e2e` + `playwright.config.ts` | 2 specs | `guest-routing.spec.ts`, `auth-chat.spec.ts` |
| Deploy tests | `deploy/tests` | 6 Python files | Release manager, migrations, SSH probe, compose validation, smoke tests |
| Desktop agent tests | `desktop-agent/src/test` | Java tests | Not wired into CI |

**Important:** `npm test` does not exist. The `__tests__` files are never executed by any script (see doc 14).

---

## 7. Branches and PR history

Remote branches (37): `Work`, `codex/backend-connectivity-probe`, `codex/backend-production-cicd`, `docs/tron-mobile-ui-final-report-complete`, `feature/cv-builder-v2-backend-complete`, `feature/cv-builder-v3-frontend-redesign`, `feature/frontend-vercel-release-20261109`, `feature/interview-v2-intelligent-engine`, `feature/japanese-cv-builder-canonical`, `feature/japanese-cv-builder-canonical-v2`, `feature/production-docker-modernization`, `feature/solo-upgraded-version`, `feature/thushan-tron-ai-release`, `feature/tron-admin-backend-v1-v3`, `feature/tron-admin-control-center-v1-v3`, `feature/tron-backend-intelligence-v1`, `feature/tron-core-polish-20261114`, `feature/tron-gtx-fast-ai-integration`, `feature/tron-mobile-chat-ui-20261114`, `feature/tron-mobile-core-pages-20261115`, `feature/tron-mobile-home-reference-20261114`, `feature/tron-mobile-ui-final-integration`, `feature/tron-rtx-smart-ai-integration`, `feature/tron-searxng-production-activation`, `feature/voice-intelligence-premium-tts`, `fix/backend-additive-flyway-migrations`, `fix/cv-builder-v3-loading-and-about-restore`, `fix/tron-complete-responsive-ui-ux-audit`, `fix/tron-release-safety-20261026`, `hotfix/tron-restore-pre-mobile-ui`, `integrate/tron-usb-resume-20261026`, `main`, `opu`, `rakib01`, `release/tron-ai-complete-20261110`.

PR history visible in `main` (most recent first): #33 (hotfix restore pre-mobile UI), #31 (mobile report), #30 (mobile UI — reverted), #29 (SearXNG production activation), #28 (backend intelligence v1).

**Observations**
- 34 feature/fix branches are unmerged or unverifiable. Several represent **parallel implementations of the same feature** (three CV-builder branches, three mobile-UI branches, two SearXNG branches, two admin branches). This is a real duplicate-implementation risk.
- The mobile UI was merged, documented as complete, then fully reverted 1 day later. The report branch and implementation branch still exist, so re-merging by mistake is possible.
- No tags → no immutable release markers; rollback depends on image digests (see doc 15).

---

## 8. Working-tree state at audit start

```
$ git status --porcelain
(empty)
```

The working tree was clean. Only `audit/TRON-AUDIT-01/**` was created by this audit (plus local, gitignored `frontend/node_modules/` and `frontend/dist/` produced by the verification build). Final status is reproduced in doc 18.
