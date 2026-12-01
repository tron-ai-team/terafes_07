# 00 — Executive Summary

**Mission:** TRON-AUDIT-01 — Complete TRON AI System Investigation
**Mode:** Audit only. No code changed, nothing committed, pushed, deployed or reconfigured.
**Commit audited:** `07ede197c47012551dd2c943908e60fabb38a30b` (`feature/tron-next-upgrade`, identical to `origin/main`)
**Date:** 2026-11-29

---

## 1. What was done

- Full read-only inventory of 1,224 tracked files: 459 backend Java files (48,621 LOC), 41,015 frontend LOC, a 55-file JavaFX desktop agent, 22 Flyway migrations, 5 CI workflows and 51 deployment files.
- Every one of the **144 backend endpoints** mapped to controller, source line, authorization and frontend consumer.
- Every one of the **61 frontend routes** classified as real / guarded / redirect / hidden.
- Production build executed, backend test suite executed under the project's Java 21, `npm audit` run, and three public production endpoints probed read-only.
- 82 existing markdown documents checked against current source; contradictions recorded.

---

## 2. The single most important finding

**At audit time, production's own health endpoint reports that no AI profile is available.**

```
GET https://api.tronai.tech/health  → 200 after 14.30 s
status=degraded, database=reachable, stt=reachable, storage=reachable,
ollama=unreachable, tts=unreachable, queue=unreachable, cloudAi=disabled,
aiProfiles={FAST:unavailable, SMART:unavailable, CLOUD:unavailable,
            ULTRA:unavailable, AUTO:unavailable, QUALITY:unavailable}
```
Meanwhile `https://api.tronai.tech/health/ready` returns 200 and `https://www.tronai.tech/` serves HTML. If the payload is accurate, the SPA is live but **chat, voice, interview and CV AI cannot be served**. This must be confirmed by an operator before any upgrade work (see doc 15, OPS-01).

---

## 3. What TRON AI actually is today

A React SPA + Spring Boot API for Japanese job-seeking support, with:
- JWT + Google OAuth accounts,
- AI chat and voice (STT → LLM → TTS),
- interview practice with durable session memory, scoring and PDF reports,
- a Japanese 履歴書 CV builder with AI fill and PDF/XLSX export,
- candidate profile management,
- an AI gateway that routes FAST/SMART/CLOUD/ULTRA across local and cloud providers,
- a large but **hidden** surface: job finder, company analysis, career dashboard, desktop agent, agent task management, supervisor.

---

## 4. Verified state by layer

| Layer | State | Evidence |
|---|---|---|
| Frontend | **Builds successfully**, 4 contract scripts pass, TypeScript clean | `npm run build` exit 0 (doc 14) |
| Frontend bundle | 1,383.69 kB JS / 386.14 kB gzip, **single chunk**, 10 dead pages included | Vite output |
| Backend | **Compiles and runs** under Java 21 | Maven |
| Backend tests | **467 run, 0 failures, 3 errors, 8 skipped → exit 1** | doc 14 §5 |
| Test errors | 3 tests hard-code `C:/Users/engrm/...` evidence paths | test sources |
| Database | 22 migrations, 51 tables, 50 entities, 62 FKs, 48 indexes | source only — **not executed** |
| Production | API + DB + storage alive; **AI degraded/unavailable** | public probes |
| Desktop agent | Code present; not built or tested here | source only |
| Security scan | 0 npm production vulnerabilities; no committed secrets found | `npm audit` |

---

## 5. Feature surface: the core imbalance

| Bucket | Count |
|---|---:|
| Endpoints with a reachable frontend consumer | **42 of 144** |
| Endpoints consumed only by hidden/unreachable UI | **39** |
| Endpoints with **no** frontend consumer | **63** |
| Pages shipped but unreachable | **10 of 32** |
| Routes replaced by `FeatureUnavailablePage` | **9** |

**The product shipped is much smaller than the product built.** The backend is ahead of the UI in jobs, career dashboard, applications, matching, company analysis, agent runs and desktop automation.

This is mostly **intentional hiding** (`App.tsx:36–41`, `docs/CURRENT_STATUS.md`), not breakage — but the landing page still advertises some of those areas, which creates a promise/availability mismatch.

---

## 6. Confirmed bugs (reachable surface)

| ID | Bug | Impact |
|---|---|---|
| G-07 | Chat conversation delete only mutates React state | Deleted chats reappear after reload |
| G-08 | CV document delete only mutates React state | Uploads reappear; storage never freed |
| G-09 | Interview history duplicated in localStorage + MySQL | Duplicate/stale history rows |
| G-10 | `/admin` route not auth-guarded (backend still 403) | Guest sees admin shell |
| G-11 | `authApi.updateUserSettings` uses PUT, backend has PATCH | Latent 405 |
| G-12 | `careerAgentClient` targets `/agents/career` (does not exist) | Dead code |

---

## 7. Security posture

**Good:** in-memory access token, HttpOnly refresh cookie, DB-backed suspension checks, per-user ownership predicates, role-guarded admin, explicit CORS with `*` rejection, prod startup validation of secrets, SSRF host blocklist, desktop approval MACs and command policy.

**Gaps:**
- **No rate limiting anywhere** (P0 for a public exhibition).
- CSRF disabled with cookie-based refresh.
- `SafeUrlFetcher` follows redirects after validating only the first host (SSRF bypass).
- Upload validation trusts client `Content-Type`.
- Swagger public in production.

---

## 8. Documentation is not trustworthy

`README.md` claims the folder has no `.git`; `docs/ARCHITECTURE.md` says migrations go to V18 (they go to V22); `docs/CURRENT_STATUS.md` lists Workspace and Job Finder as working when both routes are hidden; both link a "master release readiness report" that does not exist. Historical completion reports must not be used as evidence.

---

## 9. Recommended upgrade order (no implementation)

1. **P0:** restore production AI routing; add rate limiting; fix `/health` latency and the deploy gate.
2. **P1:** persist chat/CV deletes; fix SSRF; make tests portable; wire frontend unit tests; correct docs.
3. **P2:** decide publish-or-retire for the hidden surface; then align the landing page.
4. **P2:** AI streaming + provider retry/circuit breaker.
5. **P3:** bundle splitting, context decomposition, CV stack consolidation.

Full sequencing: `17_UPGRADE_ROADMAP.md`.

---

## 10. Confidence statement

| Claim type | Confidence |
|---|---|
| Repository structure, routes, endpoints, schema, config | **HIGH** — read directly |
| Frontend build and contract tests | **HIGH** — executed, exit 0 |
| Backend test counts | **HIGH** — executed, exit 1 |
| Feature working end-to-end | **MEDIUM/LOW** — no live E2E |
| Production AI unavailability | **MEDIUM** — server's own payload, single probe window |
| Desktop agent behaviour | **LOW** — not executed |

No percentage completeness figures are claimed anywhere in this audit.

---

## 11. සිංහල සාරාංශය (Sinhala executive summary)

TRON AI යනු ජපානයේ රැකියා සහ සම්මුඛ පරීක්ෂණ සඳහා සහාය දෙන AI යෙදුමකි. මෙම විග්‍රහයේදී ප්‍රධාන කරුණු මෙසේය:

- **සැබවින්ම භාවිත කළ හැක්කේ** AI Chat, Voice, Interview Practice, CV Builder, Profile සහ Settings පමණි. Desktop Agent, Job Finder, Company Analysis සහ Mentor යන පිටු UI එකෙන් සම්පූර්ණයෙන් සඟවා ඇත.
- **Backend එකේ API 144ක්** ඇති නමුත්, පෙනෙන UI එකක් සමඟ සම්බන්ධ වන්නේ **42ක් පමණි**. 63ක් සඳහා frontend භාවිතයක් නැත.
- **Frontend build එක සාර්ථකය** (exit 0), නමුත් JavaScript bundle එක 1.38 MB වන අතර භාවිත නොකරන පිටු 10ක් ද එයට ඇතුළත් වේ.
- **Backend පරීක්ෂණ 467** ක් ධාවනය විය: 0 failures, 3 errors, 8 skipped. Errors සියල්ලම පරීක්ෂණ කේතවල hard-code කළ `C:/Users/engrm/...` මාර්ග නිසා සිදු වේ.
- **වඩාත්ම බරපතල කරුණ:** production `/health` අනුව සියලුම AI මාදිලි (FAST, SMART, CLOUD, ULTRA, AUTO) **unavailable** ය. එනම් SPA එක ක්‍රියාත්මක වුවත් AI ක්‍රියාකාරීත්වය සේවා නොකරන තත්ත්වයක් ඇත.
- **ආරක්ෂාව:** rate limiting කිසිවක් නැත; CSRF අක්‍රීයයි; SSRF redirect අවදානමක් ඇත. Access token memory එකේ තබා refresh cookie HttpOnly කිරීම නිවැරදි ය.
- **ලේඛන විශ්වාස කළ නොහැක:** README, ARCHITECTURE සහ CURRENT_STATUS යන ලේඛන වර්තමාන කේතයට නොගැලපේ.
- **නිර්දේශිත අනුපිළිවෙල:** 1) production AI නිවැරදි කිරීම සහ rate limiting; 2) delete ක්‍රියාකාරකම් සුරැකීම, SSRF, පරීක්ෂණ; 3) සඟවා ඇති features ප්‍රකාශයට පත් කරනවාද නැද්ද යන්න තීරණය කිරීම; 4) AI streaming සහ reliability; 5) performance සහ code quality.

කිසිදු කේතයක් වෙනස් නොකර, commit/push/deploy නොකර මෙම විග්‍රහය සිදු කරන ලදී.
