# 15 — Production and CI/CD Audit

**Method:** read-only inspection of `.github/workflows`, `deploy/`, `frontend/vercel.json`, `deploy/cloudflare/ingress.example.yml`, plus two safe public HTTP probes.
**Nothing was deployed, triggered, merged, or reconfigured.** No production database or secret was accessed.

---

## 1. Workflow inventory

| Workflow | Trigger | Purpose | State |
|---|---|---|---|
| `ci.yml` | PR/push to `main`/`develop`, `workflow_call` | Recovery tests, frontend build, backend tests, security scan, Docker + Compose smoke | Active |
| `backend-production.yml` | push to `main`, `workflow_dispatch` | Connectivity check, gated image publish to GHCR, SSH deploy | Active, **gated by repo variable** |
| `deploy-staging.yml` | manual (`release_run` + confirm phrase) | Deploy a verified bundle over pinned SSH | Active, manual |
| `publish-release.yml` | manual | Build/publish backend image + matched frontend manifest | Active, manual |
| `deploy-production.yml` | manual | **Retired** — always exits 1 | Intentionally disabled |

---

## 2. CI gates (`ci.yml`)

| Job | What it enforces |
|---|---|
| `deployment` | `git merge-base --is-ancestor 43d1f3f1…` on main (preserves a verified production revision), Python release-transaction tests, `bash -n` on deploy scripts, `systemd-analyze verify` on MySQL relay units, isolated Compose render |
| `frontend` | `npm ci` (lockfile), build with `VITE_CORE_API_URL=""` (same-origin), upload `dist` artifact (7 days) |
| `backend` | Maven test with 8 live/journey classes excluded, then `package` |
| `security` | Blocks tracked `.env`/`credentials.json`/`id_rsa`/`.pem`; dependency review on PRs (`continue-on-error: true`) |
| `docker` | Builds backend image (no push), then **disposable Compose smoke with MySQL + PDF**, then production topology smoke |

**Gaps**
- Backend gate excludes `CareerCenterJourneyIT` and three other career ITs → the career-center journey is not release-gated.
- Frontend gate does **not** run Playwright or the two `__tests__` files.
- `dependency-review` is non-blocking.
- `publish-release.yml` uses `actions/checkout@v4` / `docker/*@v6` by tag while `backend-production.yml` pins SHAs — inconsistent supply-chain posture.

---

## 3. Backend release flow (`backend-production.yml`)

```mermaid
flowchart LR
  A[push main / manual] --> B{connectivity mode?}
  B -->|yes| C[require protected main + CD flag false<br/>verify target + Tailscale OIDC + SSH probe]
  B -->|no| D[required-checks → ci.yml]
  D --> E[verify-target]
  E --> F[publish image sha-SHA + attest]
  F --> G[deploy job: environment backend-production]
  G --> H[Tailscale join tag:tron-backend-ci]
  H --> I[pinned OpenSSH forced command]
  I --> J[release-manager.py on Ubuntu]
  J --> K[healthcheck.sh]
  K -->|fail| L[rollback-release.sh]
```

**Controls that are genuinely strong**
- Deployment only on **protected `main`** and only when `vars.TRON_BACKEND_CD_ENABLED == 'true'`.
- Target verified by `verify-backend-release-target.sh` **before** requesting credentials and again before connecting.
- Tailscale OIDC (no long-lived network key), tagged `tag:tron-backend-ci`.
- SSH host must match `^[a-z0-9][a-z0-9.-]+\.ts\.net$`; known-hosts pinned; key written with `umask 077`; forced-command rejection probed.
- Image digest validated as `sha256:[0-9a-f]{64}` and attested (`actions/attest`).
- Concurrency `deploy-production` with `cancel-in-progress: false` prevents overlapping releases.
- Release manager + rollback script are covered by Python tests.

**Residual risks**
- Rollback correctness depends on `rollback-release.sh` + healthcheck; not exercised in this audit.
- The gate variable is a repo variable, so a single settings change enables auto-deploy — no second approver beyond the `backend-production` environment rules (unknown from source).
- `healthcheck.sh` target path unverified; production `/health` takes ~14 s (doc 12), which may trip timeouts.

---

## 4. Frontend deployment

- `frontend/vercel.json`: SPA rewrite `/((?!assets/).*) → /index.html`, immutable cache for `/assets/*`.
- `config/api.ts` resolution:
  - `VITE_CORE_API_URL` set (even empty) → use it (empty = same-origin).
  - unset + production build → **`https://api.tronai.tech`**.
  - unset + dev → `http://localhost:8080`.
- CI and `publish-release.yml` build with `VITE_CORE_API_URL=""` (same-origin), implying a proxy/Nginx serves `/api`. A Vercel build **without** that variable bakes `https://api.tronai.tech` into the bundle.
- **Risk CICD-01:** two production frontends can behave differently depending on whether the env var is set at build time. Nothing in the repo pins Vercel's build env. This must be documented and verified.

---

## 5. Edge / infrastructure (configured)

- `deploy/cloudflare/ingress.example.yml` (tunnel ingress example).
- `deploy/nginx/tron-ai.conf` + `private.conf` (Nginx reverse proxy).
- `deploy/compose.prod.yml`: `mysql:8.4`, `gotenberg:8` (internal only, memory/CPU capped, healthcheck), `backend` from GHCR with healthcheck; MySQL not exposed publicly.
- `deploy/searxng-private/docker-compose.yml` + `settings.yml` for private search.
- `deploy/systemd/tron-ai-mysql.{service,socket}` relay units, validated in CI.
- `deploy/images.lock.json` pins image versions; `deploy/runtime.env.example` documents runtime variables.

---

## 6. Live operational evidence (public probes only)

| Probe | Result | Meaning |
|---|---|---|
| `GET https://api.tronai.tech/health/ready` | 200, `{"database":"reachable","status":"ready","storage":"reachable"}` | API, DB, storage serving |
| `GET https://api.tronai.tech/health` | 200 after 14.30 s, `status:"degraded"`, `ollama/tts/queue unreachable`, `cloudAi:"disabled"`, **all AI profiles unavailable** | **Production AI degraded/unavailable at audit time** |
| `GET https://tronai.tech/` | 308 → `https://www.tronai.tech/` 200 `text/html` | Frontend live behind canonical redirect |

**OPS-01 (P0):** the server's own health payload says no AI mode is available. If accurate, every AI feature (chat, voice, interview, CV assist) fails in production despite a live SPA and healthy DB. This is the highest-priority production item in the audit and must be confirmed by an operator with logs (Ollama tunnel, cloud keys, provider registry). It is consistent with `cloudAi: disabled` and the default flags (`RTX/GTX off`, no cloud key reachable).

**OPS-02 (P1):** `/health` latency ~14 s is unsuitable as a deploy gate and suggests synchronous provider probes on every call.

---

## 7. Branch protection and environments (not verifiable from source)

`backend-production.yml` asserts `github.ref_protected == true` and reads `vars.TRON_BACKEND_CD_ENABLED`, which implies protection rules exist. `deploy-staging.yml` actively checks that the `staging` environment has required reviewers with `prevent_self_review`. The equivalent check for `backend-production` is **not** present in the workflow — it relies on environment configuration outside the repo.

**Recommendation:** add the same `gh api .../environments/backend-production` protection assertion used for staging.

---

## 8. Release identity

- No git tags. Releases are `ghcr.io/tron-ai-team/terafes_07/tron-ai-backend:sha-<commit>` plus digest and attestation.
- `deploy/images.lock.json` provides image pinning for the Compose side.
- Frontend has no immutable version marker exposed (no `version` in `index.html`/build metadata), making it hard to correlate a live SPA with a commit.

---

## 9. Verdict

The CI/CD design is **unusually careful** for an exhibition project: protected-main gating, OIDC, pinned SSH, digest attestation, rollback script, compose smoke tests. The weaknesses are not architectural — they are coverage (career journeys, E2E, frontend unit tests) and **operational truth** (production AI reported unavailable; `/health` slow; frontend build-env ambiguity).

**Nothing in this section was executed or changed.**
