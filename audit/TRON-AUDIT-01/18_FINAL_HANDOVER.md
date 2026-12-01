# 18 — Final Handover

**Mission:** TRON-AUDIT-01 — Complete TRON AI System Investigation
**Mode:** Audit only. No implementation, commit, push, merge, deployment, migration or production change.
**Commit:** `07ede197c47012551dd2c943908e60fabb38a30b` on `feature/tron-next-upgrade` (= `origin/main`)

---

## 1. What TRON AI currently is

A bilingual (Japanese-first) career support product for international students in Japan:

- **React 19 SPA** (Vite, Tailwind) served by Vercel/Cloudflare and Nginx.
- **Spring Boot 4.1.1 API** (Java 21) on an Ubuntu host behind Cloudflare Tunnel, with MySQL 8, MinIO/local object storage, Gotenberg PDF, private SearXNG, and a RabbitMQ-capable queue layer.
- **AI Gateway** that routes FAST/SMART/CLOUD/ULTRA/AUTO across two local Ollama nodes (GTX/RTX via Tailscale Serve) and cloud providers (Groq, OpenRouter, Mistral, Cloudflare Workers AI, Gemini).
- **Voice pipeline** (Groq/remote Whisper STT → LLM → Gemini/ElevenLabs/Groq/VOICEVOX TTS).
- **Interview engine** with durable per-session memory, adaptive turns, scoring with deterministic fallback, and PDF reports.
- **Japanese 履歴書 CV builder** with AI magic fill, profile sync, HTML/PDF/XLSX export.
- **A large hidden surface:** job finder, company analysis, career dashboard, job matching, applications, desktop agent, agent task orchestration, supervisor, native agent engines.

It is an **exhibition-grade product with production infrastructure**, not a prototype.

---

## 2. What a user can actually do today

From the published UI:

1. Browse the landing page and sign up / sign in (email or Google).
2. Chat with the AI in FAST/SMART/CLOUD/ULTRA/AUTO (subject to provider availability).
3. Talk to the AI in voice mode and hear spoken replies.
4. Practise a job interview (text or voice), get scores, feedback and a PDF report.
5. Review interview history.
6. Build and edit a Japanese CV, upload an existing CV, export PDF/XLSX.
7. Maintain a candidate profile with photo and AI-assisted text.
8. Manage account settings and language.
9. Admins: view users, suspend/restore, adjust platform AI controls.

**Current blocker:** production's own `/health` reports **every AI profile unavailable**, so items 2–7 may fail until operators restore providers.

---

## 3. What works, what does not, what is disabled

### Implemented and structurally sound
- Auth, JWT refresh, ownership isolation, admin authorization (backend tests pass).
- AI gateway routing and quotas (tests pass).
- Interview engine/memory/analysis (tests pass).
- CV builder rendering/contracts (tests pass; PDF not executed).
- Voice/TTS/STT provider routing (unit tests pass; not exercised).
- Frontend build, TypeScript, four contract scripts.

### Confirmed defects (reachable UI)
| ID | Defect |
|---|---|
| G-07 | Chat delete is client-only; server conversation returns after reload |
| G-08 | CV document delete is client-only |
| G-09 | Interview history duplicated between localStorage and MySQL |
| G-10 | `/admin` not route-guarded (backend still enforces role) |
| G-11 | `updateUserSettings` PUT vs backend PATCH (latent 405) |
| G-12 | `careerAgentClient` calls non-existent endpoints |

### Deliberately disabled / hidden
- `/workspace*`, `/agent`, `/mentor`, `/career/jobs`, `/career/company-analysis`, `/career/interview-agent`.
- FAST mode (GTX flag off) and RTX SMART mode (flag off) by default.
- Desktop Agent and multi-step agent tasks.

### Missing entirely
- Password reset, email verification, MFA.
- Sinhala locale.
- Rate limiting.
- Pagination on list endpoints.
- Chat streaming.

---

## 4. Backend capabilities not exposed to users

| Capability | Endpoints | State |
|---|---:|---|
| Career dashboard | 1 | no UI |
| CV ↔ job matching | 2 | no UI |
| Job applications + status history | 5 | no UI |
| Job finder (Mynavi/CareerMap) | 7 | UI hidden |
| Company analysis + CV transfer | 5 | UI hidden |
| Interview agent runs | 5 | UI hidden |
| Desktop agent devices/pairing | 12 | mostly hidden |
| Agent tasks incl. SSE | 12 | hidden |
| Supervisor plans | 4 | no consumer |
| Native agent engines | 8 | no consumer |
| Admin audit log | 1 | no view |
| CV primary flag | 1 | no UI |
| Interview repeat/delete | 2 | no UI |
| Chat session delete | 1 | unused |

**63 endpoints have no frontend consumer at all; 39 more are consumed only by unreachable pages.**

---

## 5. Frontend components that are incomplete or unreachable

- Unreachable pages (10): `WorkspaceDashboardPage`, `AgentPage`, `ActiveTasksPage`, `AgentHistoryPage`, `AgentTaskDetailPage`, `CodingAgentPage`, `CareerSearchAgentPage`, `CompanyAnalysisPage`, `AIMentorPage`, `DevicesPage`.
- Mock/demo data inside them: `MOCK_PREVIEW_TASK`, `MOCK_PREVIEW_MESSAGES`, `DEMO_CAREER_RESULTS/STEPS/METRICS`.
- `careerAgentClient` dead.
- Single 1.38 MB bundle including all of the above.
- `AppContext` (1,059 LOC) as the global state hub.

---

## 6. Biggest architectural problems

1. **Two products in one repository** — a small published core and a large hidden platform. There is no explicit feature-flag layer, only route substitution.
2. **Two CV data models and services** (`cv_documents` vs `cv_builder_drafts`) causing duplicate logic and inconsistent semantics.
3. **Three agent execution models** (`agent_runs`, `agent_tasks`, `agent_engine_sessions`) with one partially wired UI.
4. **Fat layers** — 1,000+ LOC services/pages, controllers performing STT/LLM/TTS.
5. **No streaming** for the primary AI surface.
6. **Docs describe a different system** than the code.

---

## 7. Biggest security problems

1. **No rate limiting** on login, AI, voice or uploads (P0).
2. **CSRF disabled** while refresh uses a cookie.
3. **SSRF** via redirects in `SafeUrlFetcher`.
4. **Upload MIME trust** without signature checks.
5. **Swagger public** in production.
6. Operational visibility gap: production AI reported unavailable with no alert evidenced.

**Strong areas to preserve:** in-memory access tokens, HttpOnly refresh cookie, DB-backed suspension checks, per-user ownership predicates, role-guarded admin, explicit CORS, prod startup secret validation, desktop approval MACs.

---

## 8. Technical debt summary

| Class | Count | Notable |
|---|---:|---|
| Production-critical | 2 | prod AI unavailable, no rate limiting |
| P1 | 9 | delete flows, SSRF, test portability, docs, retries |
| P2 | 17 | CSRF, uploads, streaming, CV/agent duplication, bundle |
| P3 | 23 | fat classes, prompts, dead endpoints, pagination, MFA |

Full register: `16_TECHNICAL_DEBT_REGISTER.md` and `issues-register.csv` (51 items).

---

## 9. What can be reused

- Auth/security stack, AI gateway, provider abstractions, interview engine, CV renderer, migration history, CI/CD protections, deploy scripts, and the hidden career/desktop backends.
- The `FeatureUnavailablePage` pattern is a reasonable stop-gap and should be reused as the mechanism until publishing decisions are made.

## 10. What should be improved

- Reliability: retries/circuit breakers, health endpoint cost, streaming.
- Integration: finish delete flows, publish or retire hidden features.
- Frontend: code splitting, context split, accessibility, Sinhala locale.
- Operations: rate limiting, monitoring of AI availability, build-env pinning.

## 11. What should not be touched

- Flyway V1–V22 and production schema history.
- `AiModelRouter` no-silent-fallback policy.
- JWT/refresh security design.
- Protected-main / OIDC / pinned-SSH release pipeline.
- Production environment variables, databases, Nginx/Cloudflare configs.
- `FeatureUnavailablePage` routes until a product decision is recorded.

---

## 12. Recommended upgrade order

1. **P0:** restore production AI routing (confirm `/health` degraded state); add rate limiting.
2. **P1:** fix `/health` latency and deploy gate; persist chat/CV deletes; fix SSRF; portable tests; frontend unit runner; correct docs.
3. **P2:** publish-or-retire decision for hidden features; then landing-page alignment.
4. **P2:** AI streaming, retry/circuit breaker, search visibility.
5. **P3:** bundle splitting, AppContext split, CV stack consolidation, dead-code removal.

Details and dependencies: `17_UPGRADE_ROADMAP.md`.

---

## 13. Audit completeness

**Examined:** repository/branches/PRs, frontend routes/pages/clients/state, all 25 controllers and 144 endpoints, services/packages, AI routing/providers/voice/search, all 22 migrations and entity mapping, security config/filters/uploads/SSRF, CI workflows and deploy scripts, 82 docs, tests, build, dependency audit, public health.

**Not examined or not verifiable — explicitly not claimed:**
- Live AI provider behaviour and model quality (no paid/private calls).
- Desktop agent runtime (not built or executed; JavaFX UI untested).
- MySQL/Flyway runtime, Gotenberg PDF conversion, SearXNG live queries (no Docker daemon/DB).
- Browser E2E, responsive layouts, screenshots, accessibility measurements.
- Branch-protection settings, environment reviewers, Cloudflare/Nginx live config.
- The 34 unmerged remote branches (only their existence and theme were recorded).

No major module in the current tree was left unexamined. The unverified items above require an isolated environment or operator access, and are reported as blockers rather than silently assumed.

---

## 14. Final Git status

```
$ git rev-parse --abbrev-ref HEAD
feature/tron-next-upgrade

$ git rev-parse HEAD
07ede197c47012551dd2c943908e60fabb38a30b

$ git status --porcelain
?? audit/
```

- **Tracked files modified: 0.**
- **Staged changes: 0.**
- **Commits created: 0. Pushes: 0. Deployments: 0.**
- Only `audit/TRON-AUDIT-01/` was created (34 files: 19 reports, 3 machine-readable inventories, 12 evidence files).
- Local, gitignored build outputs (`frontend/node_modules`, `frontend/dist`) exist from running the verification build.
- A test-generated `_cp03b_magic_evidence/` folder created during the backend run was removed to restore the pre-audit tree; this is documented in doc 14.
- No ignored or hidden files were added inside the audit folder (all 34 are visible to Git; evidence logs were renamed from `.log` to `.txt` because `.gitignore` excludes `*.log`).

---

## 15. Deliverables

| File | Purpose |
|---|---|
| `00_EXECUTIVE_SUMMARY.md` | Findings, risks, Sinhala summary |
| `01_REPOSITORY_INVENTORY.md` | Git baseline, structure, docs contradictions |
| `02_SYSTEM_ARCHITECTURE.md` | 7 Mermaid diagrams, configured vs verified |
| `03_FRONTEND_AUDIT.md` | Routes, pages, clients, state, mocks |
| `04_BACKEND_AUDIT.md` | Packages, controllers, filters, integrations |
| `05_API_INVENTORY.md` | All 144 endpoints with consumers/status |
| `06_FRONTEND_BACKEND_GAP_MATRIX.md` | Integration matrix, intentional hiding vs bugs |
| `07_FEATURE_STATUS_MATRIX.md` | 48 features with status and confidence |
| `08_AI_ECOSYSTEM_AUDIT.md` | Modes, routing, privacy, voice, search |
| `09_DATABASE_AUDIT.md` | Migrations, schema, integrity, isolation |
| `10_SECURITY_AUDIT.md` | 15 findings with severity and mitigation |
| `11_CODE_QUALITY_AUDIT.md` | Layering, god classes, duplication, dead code |
| `12_PERFORMANCE_AUDIT.md` | Measured bundle, hot paths, production probes |
| `13_UI_UX_AUDIT.md` | Navigation, states, i18n, accessibility |
| `14_TEST_RESULTS.md` | Exact commands, exit codes, counts, blockers |
| `15_PRODUCTION_CICD_AUDIT.md` | Workflows, release chain, live probes |
| `16_TECHNICAL_DEBT_REGISTER.md` | 34 debt items with priority |
| `17_UPGRADE_ROADMAP.md` | Classification, phases, complexity |
| `18_FINAL_HANDOVER.md` | This document |
| `feature-inventory.json` | 48 features, machine-readable |
| `api-inventory.json` | 144 endpoints, machine-readable |
| `issues-register.csv` | 51 issues with priority/confidence |
| `evidence/` | Sanitised commands, logs, probes, generators |

---

## 16. සිංහල අවසන් සාරාංශය

TRON AI යනු ජපානයේ රැකියා සහ සම්මුඛ පරීක්ෂණ සඳහා සහාය දෙන, React frontend එකක් සහ Spring Boot backend එකක් සහිත AI යෙදුමකි. මෙම විග්‍රහයෙන් පසු පැහැදිලි වන්නේ:

- **නිෂ්පාදනයට නිකුත් කර ඇත්තේ කුඩා කොටසක් පමණි.** පිටු 32න් 10ක් කිසිදු මාර්ගයකින් ළඟා කරගත නොහැක; මාර්ග 9ක් "මෙම විශේෂාංගය තවම ප්‍රකාශයට පත් නොකර ඇත" යන පිටුව පෙන්වයි.
- **API 144ක් ඇති නමුත් 42ක් පමණක් පෙනෙන UI සමඟ සම්බන්ධයි.** 63ක් සඳහා frontend භාවිතයක් නැත.
- **වඩාත්ම බරපතල ගැටලුව:** production `/health` අනුව සියලුම AI මාදිලි unavailable ය. `/health/ready` සහ frontend ක්‍රියාත්මක වුවත් AI සේවාව අක්‍රීය තත්ත්වයක් ඇත. මෙය ඉහළම ප්‍රමුඛතාවයයි.
- **ආරක්ෂාව:** rate limiting නැත; CSRF අක්‍රීය; SSRF redirect අවදානම; upload වර්ග පරීක්ෂාව දුර්වල; Swagger පොදුය.
- **තාක්ෂණික ණය:** CV models දෙකක්, agent models තුනක්, 1,000+ පේළි සේවා සහ පිටු, streaming නැත, bundle එක 1.38 MB.
- **පරීක්ෂණ:** frontend build සාර්ථක (exit 0); backend පරීක්ෂණ 467ක් ධාවනය වූ අතර 0 failures, 3 errors (hard-coded Windows මාර්ග), 8 skipped; build exit 1.
- **ලේඛන විශ්වාස කළ නොහැක:** README, ARCHITECTURE, CURRENT_STATUS වර්තමාන කේතයට නොගැලපේ.
- **නිර්දේශිත අනුපිළිවෙල:** production AI නිවැරදි කිරීම → rate limiting → delete/SSRF/පරීක්ෂණ → සඟවා ඇති features ප්‍රකාශයට පත් කරනවාද යන්න තීරණය → streaming සහ performance.
- **කිසිදු කේතයක් වෙනස් නොකර, commit/push/deploy නොකර** මෙම විග්‍රහය සම්පූර්ණ කරන ලදී. නිර්මාණය කළේ `audit/TRON-AUDIT-01/` පමණි.
