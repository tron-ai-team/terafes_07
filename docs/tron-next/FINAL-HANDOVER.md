# TRON NEXT — Final Handover

**Session:** autonomous development while the owner is offline
**Branch:** `feature/tron-next-upgrade`
**Start SHA:** `07ede197c47012551dd2c943908e60fabb38a30b` (= `origin/main`)
**End state:** uncommitted working-tree changes on the authorized branch. No new commit was created.
**Remote writes / deployments:** **NONE.** No push, PR, merge, tag, workflow dispatch, SSH, Vercel action, production DB or secret change.

---

## 1. Mission status

| Mission | Status | Evidence |
|---|---|---|
| 00 Audit baseline | **COMPLETE** | Baseline recorded; `audit/` untouched |
| 01 AI foundation | **PARTIAL** | Managed credential resolution, cipher, invalid marking; `/health` fix and live smoke missing |
| 02 Three pools | **IMPLEMENTED (backend)** | 7 pool tests pass |
| 03 RTX/GTX future slots | **PARTIAL** | Flags preserved; GTX filtered when disabled; no zero-call proof yet |
| 04 Admin foundation | **PARTIAL (API)** | 11 admin endpoints + audit; React panel missing |
| 05 User management | **NOT STARTED** | — |
| 06 Usage control | **PARTIAL** | Guest 5 + interview 3/day atomic; UI and chat cap pending |
| 07 EN/JA only | **NOT STARTED** | — |
| 08 AI chat | **PARTIAL** | Guest chat live path; selector/mode wiring pending |
| 09 Voice | **NOT STARTED** | Credentials unavailable |
| 10 Interview engine | **PARTIAL** | Quota enforced; difficulty logic untouched |
| 11 Interview experience | **NOT STARTED** | — |
| 12 Analytics | **NOT STARTED** | — |
| 13 Monitoring | **NOT STARTED** | — |
| 14 CV builder | **NOT STARTED** | — |
| 15 Remaining features | **NOT STARTED** | — |
| 16 Clean code | **NOT STARTED** | — |
| 17 UI/UX performance | **NOT STARTED** | — |
| 18 Security | **NOT STARTED** | — |
| 19 Full testing | **PARTIAL** | Maven suite 459 run / 0 failures / 2 pre-existing path errors; no Playwright/live provider |
| 20 Release prep | **BLOCKED** | `RELEASE-CHECKLIST.md` |

**Repo state**

```
branch: feature/tron-next-upgrade
HEAD:   07ede197
origin/main: 07ede197 (0 ahead / 0 behind)
changes: 12 modified tracked files, 10 new paths (2 migrations, 3 packages, 3 test dirs, docs)
```

---

## 2. Feature matrix (this session's contribution)

| Area | State | Evidence |
|---|---|---|
| Guest chat | **Works (API)** — 5 requests enforced atomically, refund on failure | `UsagePolicyServiceTest` 5/5 |
| Authentication | Unchanged, still the only route for product features | `AdminAuthorizationTest` 3/3 |
| Admin bans | Unchanged (suspend/restore, owner protected) | Existing tests pass |
| Three pools | Routable backend, ordered, cooldown, honest 503 | `AiPoolServiceTest`, `AiPoolExecutorTest` |
| Credentials | Add/replace/disable/reorder slots; encrypted storage fail-closed | `AiCredentialCipherTest` |
| Quotas | Interview 3/day; guest 5; admin policy + reset | `UsagePolicyServiceTest` |
| EN/JA | No change | — |
| Chat (authenticated) | No change; still legacy routing | — |
| Voice | No change | — |
| Interview | Quota added at start | `InterviewEndpointTest` 6/6 |
| CV | No change (client-only delete defect remains) | — |
| Career | No change | — |
| Monitoring | No change (`/health` still slow) | — |
| Security | Guest surface added; no rate limit yet | Review notes |

---

## 3. Tests actually run

Commands used JDK 21 (`C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot`), Maven wrapper, `-B`.

| Run | Result |
|---|---|
| `mvnw -B -q compile -DskipTests` | exit 0 |
| Focused new tests (cipher, pool service, pool executor, quota) | **15 run, 0 failures, 0 errors, 0 skipped** |
| Regression slice (admin auth, router, quota, health, readiness, usage) | **42 run, 0 failures, 0 errors** |
| Interview regression after quota fix | **13 run, 0 failures, 0 errors** |
| Full suite | **459 run, 0 failures, 2 errors, 3 skipped, BUILD FAILURE (exit 1)** — both errors are the pre-existing hard-coded `c:\Users\engrm` paths in `RirekishoEvidenceWriteTest` / `RirekishoTemplateInspectTest`; log: `evidence/06-full-suite.txt` |

**Live provider verification: NONE.** No local credential was present (`.env` absent; only `.env.example`), and no paid spend was authorized. All provider behaviour above is mocked or deterministic.

**Not run:** Playwright/browser journeys, MySQL/Gotenberg runtime, OAuth flow, real STT/TTS, live AI smoke, frontend build (no frontend file changed).

---

## 4. Provider and slot setup for the owner

### Names only — never paste values in chat

| Provider | Existing variable name(s) |
|---|---|
| Groq | `GROQ_API_KEY` (bound as `tron.ai.groq-api-key`) |
| OpenRouter | `OPENROUTER_API_KEY_1`, `OPENROUTER_API_KEY_2` |
| Mistral | `MISTRAL_API_KEY` |
| Cloudflare Workers AI | `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` |
| Gemini | `GEMINI_API_KEY_1` … `_4` |
| New (optional) | `TRON_AI_SECRET_MASTER_KEY` — base64 32-byte AES key for encrypted slot storage |

### How to add, replace, disable and reorder

1. Read masked slots: `GET /api/v1/admin/ai/credentials`.
2. Add: `POST /api/v1/admin/ai/credentials` with `{provider, alias, source, secretRef | secret}`.
   - `source=ENV` + `secretRef=MY_ENV_NAME` (no secret in the request).
   - `source=ENCRYPTED` + `secret` (requires the master key; otherwise HTTP 409 `SECRET_STORAGE_UNAVAILABLE`).
   - `source=PROPERTY` + `secretRef=tron.ai.groq-api-key` (uses the existing Spring binding).
3. Replace/rotate: `POST /api/v1/admin/ai/credentials/{id}/secret`.
4. Disable/enable: `PATCH /api/v1/admin/ai/credentials/{id}/enabled`.
5. Reorder: `PATCH /api/v1/admin/ai/credentials/{id}/position`.
6. Pool order: `POST /api/v1/admin/ai/pools/{QUICK|BALANCED|DEEP}/reorder` with the complete id list.
7. Add a pool entry: `POST /api/v1/admin/ai/pools/{pool}/entries` (OWNER only).
8. Diagnose without spending: `GET /api/v1/admin/ai/pools/{pool}/diagnose`.

**Current slot state:** placeholder PROPERTY slots are seeded once per provider; they read existing configuration and show `MISSING` when no value is present. No fake keys exist.

**Missing credentials:** all five cloud providers. Nothing was invented or purchased.

---

## 5. Remaining bugs, decisions and next action

### Newly introduced limitations (honest)

- Authenticated chat still uses legacy routing; pools are not yet the default path.
- Per-entry timeout and daily budget are stored but not enforced.
- No streaming failover; no `Retry-After` parsing.
- Guest token rotation is not rate-limited.
- Interview start has no idempotency key.

### Pre-existing issues still open

`/health` 14 s degradation, chat/CV delete client-only, SSRF redirect gap, no rate limiting, CSRF disabled, upload MIME trust, Swagger public, 3 non-portable tests, frontend single 1.38 MB chunk, CV/agent duplication, hidden-surface documentation drift.

### Decisions needed

See `DECISIONS-PENDING.md` (guest reset scope, registered chat cap, budget, timezone, pool model assignment, ownership matrix).

### Next exact action

1. Wire `ChatService.generateViaGateway` to map FAST→QUICK, SMART/CLOUD→BALANCED, ULTRA→DEEP behind a characterization test.
2. Enforce `timeoutSeconds` per entry and a spend ledger for `daily_budget_cents`.
3. Build the admin pool/credential panel against the documented API.
4. Add interview-start idempotency, then guest chat UI.
5. Fix OPS-01 (`/health` cached, bounded) before any monitoring work.

### Release

Proposed plan only: PR title/body in `RELEASE-CHECKLIST.md`. **Status: `RELEASE BLOCKED — NOT DEPLOYED`.**

---

## 6. සිංහල සාරාංශය

මෙම සැසියේදී කළේ **පදනම පමණි**:

- **සාර්ථක:** AI provider යතුරු සඳහා කළමනාකරණය කළ slot පද්ධතියක් (එකතු කිරීම, මාරු කිරීම, අක්‍රීය කිරීම, පිළිවෙල වෙනස් කිරීම) සහ Quick / Balanced / Deep යන AI තට්ටු තුනක පසුබැසීම (failover) පද්ධතියක්. පරීක්ෂණ 15ක් සමත්.
- **සාර්ථක:** අමුත්තන්ට නොමිලේ ඉල්ලීම් 5ක් සහ ලියාපදිංචි පරිශීලකයන්ට දිනකට සම්මුඛ පරීක්ෂණ 3ක් — සේවාදායකයේම ගණන් කරයි; පරීක්ෂණ 5ක් සමත්.
- **නොකළ:** පරිශීලක කළමනාකරණය, හඬ (voice), සම්මුඛ පරීක්ෂණ UI, CV builder, analytics, monitoring, ආරක්ෂක දෝෂ.
- **පරිගණක යතුරු නොමැති බැවින්** සැබෑ AI සේවාවන් සමඟ පරීක්ෂා කළේ නැත; ඒවා mock පමණි.
- **කිසිදු** commit, push, merge හෝ deploy කළේ නොමැත. වෙනස්කම් `feature/tron-next-upgrade` ශාඛාවේ පමණි.
