# TRON Production Release 04 — Final Release Report

**Mission:** TRON-PRODUCTION-RELEASE-04
**Branch:** `feature/tron-next-upgrade`
**Code commit:** `465457d8ce73d14e9524ac5a71aa52785c71d599`
**Branch head:** `c1b06a03` (merge commit superseding the parallel `main` lineage)
**Pushed:** yes — `origin/feature/tron-next-upgrade`
**PR:** not created (the supplied token has `pull_requests=read` only — see §4)
**Deployment:** **NOT DEPLOYED**
**Status:** `CODE COMPLETE AND VERIFIED — RELEASE BLOCKED ON OWNER INPUT`

---

## 1. What was delivered

### 1.1 AI model selector UI (complete)

- Replaced the legacy `AUTO / FAST / SMART / CLOUD / ULTRA` selector with exactly three
  public experiences: **Quick — Fast everyday responses**, **Balanced — Balanced
  intelligence and speed**, **Deep — Advanced reasoning**.
- One app-level pool state (`selectedAiPool` in `AppContext`) feeds both the top
  navigation selector (`GlobalAiModeSelector`) and the chat composer selector
  (`AiProfileSelector`), so changing one changes the other immediately.
- Menus are fully opaque (`bg-white` / `dark:bg-slate-900`), use `z-[120]`, explicit
  borders, capped height with `overflow-y-auto overscroll-contain`, a viewport-safe
  width (`max-w-[calc(100vw-1.5rem)]`) and light/dark contrast variants.
- Removed provider, model and GPU names from all public surfaces: selector menus,
  chat session header, landing page "models" section and the advanced AI settings
  modal. The legacy provider/model catalogue is no longer rendered anywhere.
- Legacy values still held in `localStorage` are normalized to a pool on load.

### 1.2 Three-pool routing (complete)

- `AiPool.fromPublicName()` resolves `QUICK / BALANCED / DEEP`; `AiProfile.fromString()`
  accepts the same names as aliases so stored sessions and old clients do not break.
- `ChatService` detects a public pool in the request, and passes it into the
  `AiRequestContext`, so `AiGateway` uses the ordered `AiPoolExecutor` (three pools,
  failover, cooldown, budget checks) instead of the legacy single-route path.
- Requests that do not name a public pool (internal features, old clients) keep the
  previous routing path unchanged.
- Pool seeding/ordering was not modified: it still comes from
  `docs/tron-interview-complete/evidence/live-provider-matrix.json` (Groq, Gemini,
  OpenRouter, Cerebras, Cohere; disabled slots preserved for the other providers).

### 1.3 Interview Practice (unchanged, preserved)

No interview code path was rebuilt. Difficulty routing already maps
`FRIENDLY → QUICK`, `PROFESSIONAL → BALANCED`, `BOSS_BATTLE → DEEP`; that mapping and
the quota/ownership/report code were left intact and covered by the test run below.

### 1.4 Production security configuration (code)

`application-prod.yml` now pins:

```dotenv
SPRINGDOC_API_DOCS_ENABLED=false
SPRINGDOC_SWAGGER_UI_ENABLED=false
MANAGEMENT_HEALTH_SHOW_DETAILS=never
```

Existing JWT/cookie/CORS/OAuth/credential-encryption settings were not changed.
The server-side environment still has to be deployed with these values (see §4).

---

## 2. Verification actually run

| Check | Command | Result |
|---|---|---|
| Frontend TypeScript + contracts + production build | `npm run build` | **PASS** (4 contract scripts, `tsc -b`, Vite build, 3.82 s) |
| Backend compile (JDK 21) | `./mvnw -B -q compile -DskipTests` | **PASS** |
| Focused pools / chat / interview tests | `mvnw test -Dtest=AiPoolPublicAliasTest,AiPoolSeedTest,AiPoolServiceTest,AiPoolExecutorTest,ChatHybridRoutingUnitTest,InterviewEndpointTest,InterviewDifficultyModeTest` | **40 run, 0 failures, 0 errors** |
| Full backend suite (CI exclusions) | `mvnw -B test -Dtest='!DesktopAgent…,!CareerCenter…'` | **517 run, 0 failures, 4 errors, 4 skipped** |
| Secret scan of the diff and new docs | regex scan for `sk-`, `AIza`, `ghp_`, private keys | **no matches** |
| Git tracked secret files | `git ls-files` scan | only `*.example` files; `temporary-provider-keys.env` is git-ignored and untracked |

The 4 remaining errors are `Cp03eRirekishoReconstructionIT` (×2),
`Cp03fHtmlPdfVisualIT`, `Cp03gFormatPolishIT`. They assert against a hard-coded
`c:/Users/engrm/OneDrive/Desktop/Group7/evidence/...` path and only execute when a
local Gotenberg is listening on `:3000`; otherwise they skip. They are pre-existing
non-portable evidence tests unrelated to this change. The matching CI job skips them.

Not run in this session: browser Playwright journeys, live provider calls, live
STT/TTS, production health checks — all of which require the deployment that is
blocked below.

---

## 3. Production URLs

- Frontend: https://tronai.tech
- Backend: https://api.tronai.tech

Both remain on the previously deployed revision. **No production change happened.**

---

## 4. Exact blockers

### B1 — GitHub token lacks Pull requests write

The CLI is authenticated as `tt25304025-dev`, and the repository grants `admin` to that
account. Two fine-grained tokens were supplied; both can read PRs (`pull_requests=read`)
but creating a PR returns:

```text
GraphQL: Resource not accessible by personal access token (createPullRequest)
```

The same 403 appears on `POST /repos/.../pulls`, and Actions variables are unreadable.
The token needs, for repository `tron-ai-team/terafes_07`:

- **Pull requests: Read and write**
- **Contents: Read and write**
- **Actions: Read and write**
- **Workflows: Read and write**
- **Variables: Read** (to confirm `TRON_BACKEND_CD_ENABLED`)

Alternatively create the PR in the browser at
`https://github.com/tron-ai-team/terafes_07/pull/new/feature/tron-next-upgrade` and
report its number.

> The token was pasted into the chat by the owner. Rotate it once the release is done.

### B2 — `origin/main` was force-updated to a parallel lineage

While this branch was based on `07ede197`, `origin/main` was force-pushed to
`b27abbd9` ("Merge pull request #36 from tron-ai-team/Opu"). It is a parallel fork:
`07ede197` is **not** an ancestor, `main` holds 22 Flyway migrations (V1–V22) while
this branch adds V23–V25, and a trial merge produces **123 conflicting files**.

That conflict set cannot be resolved safely without knowing which lineage is
authoritative. Merging the wrong way could remove either the parallel work on `main`
or the interview/AI-pool stack on this branch. Owner decision required.

### B3 — Deployment switches

The backend production workflow only publishes and deploys when the protected `main`
push has `TRON_BACKEND_CD_ENABLED=true`, the `backend-production` environment has the
Tailscale/SSH secrets, and the GHCR package grants write access. None of these can be
inspected without `gh` authentication.

---

## 5. Honest status

The UI fix, three-pool wiring, security configuration and local verification are
complete and pushed. Production deployment, live verification and mobile handover
**did not happen** because of B1–B3. Nothing in this report should be read as a
successful deployment.
