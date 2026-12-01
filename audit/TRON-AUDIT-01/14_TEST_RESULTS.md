# 14 — Test and Runtime Verification Results

**Date:** 2026-11-29
**Machine:** user's Windows host (`C:\Projects\terafes_07`), Git Bash.
**Rule applied:** no code was modified to make anything pass. All commands below are reproducible from a clean tree.

---

## 1. Environment discovered

| Tool | Present | Version | Consequence |
|---|---|---|---|
| Java | yes | **25.0.5** active; **21.0.13** and 17 also installed | Project targets Java 21 → must set `JAVA_HOME` |
| Maven | no system `mvn` | wrapper `mvnw` present | Wrapper downloads Maven; works |
| Node.js | yes | **26.13.1** | Suitable for Vite 8 |
| npm | yes | 11.20.0 | `npm ci` succeeded |
| Docker | CLI 29.9.3, **daemon not running** | — | Gotenberg/MySQL/PDF runtime tests impossible |
| MySQL client/server | **not installed** | — | Migration/DB tests impossible |
| `.env` files | only `.env.example` (root, frontend, backend) | — | No credentials available locally |
| `frontend/node_modules` | missing at start | installed via `npm ci` | Build possible |
| `frontend/dist` | absent | produced by build | Build artifact only (gitignored) |

**Isolation check:** no production credentials exist locally, no database was touched, and Docker was not started. Runtime tests requiring production services were skipped and are reported as blockers, not passes.

---

## 2. Frontend production build — PASSED

**Command**
```bash
cd frontend && npm run build
```
`build` = `npm run test:contracts && tsc -b && vite build`

| Check | Result |
|---|---|
| `verify-ai-mode-selection.mjs` | **ok** |
| `verify-safe-return-to.mjs` | **ok** |
| `verify-core-nav-contract.mjs` | **ok** |
| `verify-chat-error-mapping.mjs` | **ok** |
| `tsc -b` (TypeScript 6.0) | **passed** (no diagnostics emitted) |
| Vite production build | **passed**, 2,971 modules, 6.93 s |
| **Exit code** | **0** |

**Output**
```
dist/index.html                  1.44 kB │ gzip:   0.77 kB
dist/assets/index-*.css        135.42 kB │ gzip:  20.15 kB
dist/assets/index-*.js       1,383.69 kB │ gzip: 386.14 kB
(!) Some chunks are larger than 500 kB after minification.
```
Full log: `evidence/02_frontend_build.txt`.

**What this proves:** the frontend compiles, its four contract scripts pass, and it bundles. **It does not prove any page renders or any API integration works.**

---

## 3. Frontend unit tests — NOT RUN (no runner)

- `frontend/src/services/__tests__/authLifecycle.test.ts` and `refreshSingleFlight.test.ts` exist (Vitest-style) but **`package.json` has no `test` script and no Vitest dependency**.
- Therefore these tests are **never executed** by build, CI or any npm script.
- This is a real gap: the most security-sensitive client logic (token refresh single-flight) is untested in CI.

---

## 4. Playwright E2E — NOT RUN (blocked)

`frontend/playwright.config.ts` + `e2e/guest-routing.spec.ts` + `e2e/auth-chat.spec.ts` exist and scripts are defined (`test:e2e`, `test:e2e:guest`, `test:e2e:auth`).

**Blocked because:** E2E requires a running Spring backend, MySQL, and (for auth-chat) valid test credentials. None are available locally, and no isolated DB was provisioned. Running against production would violate the mission rules.

**Not claimed:** no browser, responsive, accessibility or mobile check was performed.

---

## 5. Backend tests — RAN, 467 tests, 3 environment-path errors

### 5.1 First attempt (JDK 25) — FAILED at compile (environment mismatch)

```bash
cd backend/backend-spring && ./mvnw -B test -Dtest='!DesktopAgentControlLiveTest,...'
```
Active JDK 25 → **200 `cannot find symbol` errors** (missing Lombok-generated getters) across 6 files, e.g. `AdminControlService` (108), `HybridRoutingService` (78), `AgentService` (8).

**Interpretation:** Lombok annotation processing does not work with the active JDK 25 in this setup. This is **not** a repository defect — the DTOs do carry `@Getter/@Setter`. Evidence retained: `evidence/03_backend_tests_jdk25_failure.txt`.

### 5.2 Second attempt (JDK 21, project target) — compiled and ran

```bash
export JAVA_HOME="/c/Program Files/Eclipse Adoptium/jdk-21.0.13.10002-hotspot"
export PATH="$JAVA_HOME/bin:$PATH"
cd backend/backend-spring
./mvnw -B test -Dtest='!DesktopAgentControlLiveTest,!DesktopAgentLiveE2ETest,!DesktopAgentThreadLiveTest,!GotenbergLiveConvertIT,!Mission09LiveProviderVerificationIT,!CareerCenterV1BuilderIT,!CareerCenterJourneyIT,!CareerCenterCp03CvBuilderIT'
```

| Metric | Value |
|---|---:|
| Test classes executed | 114 (of 123 total; 8 excluded by command, 1 helper `PdfTestUtils`) |
| **Tests run** | **467** |
| Failures | **0** |
| **Errors** | **3** |
| Skipped | **8** |
| Build result | **BUILD FAILURE** (due to the 3 errors) |
| Process exit code | **1** |

### The 3 errors (all identical root cause)

| Test | Error |
|---|---|
| `Cp03eRirekishoReconstructionIT.longNameAndNoPhotoStillFits` | `AccessDeniedException: c:\Users\engrm` |
| `RirekishoEvidenceWriteTest.writeSampleXlsx` | `AccessDeniedException: c:\Users\engrm` |
| `RirekishoTemplateInspectTest.dumpSheetStructure` | `AccessDeniedException: C:\Users\engrm` |

Cause: hard-coded developer evidence paths in test sources:
```
Cp03eRirekishoReconstructionIT.java:35  Path.of("c:/Users/engrm/OneDrive/Desktop/Group7/evidence/cp03e")
Cp03fHtmlPdfVisualIT.java:33           Path.of("c:/Users/engrm/OneDrive/Desktop/Group7/evidence/cp03f")
Cp03gFormatPolishIT.java:35            Path.of("c:/Users/engrm/OneDrive/Desktop/Group7/evidence/cp03g")
RirekishoEvidenceWriteTest.java:21     Path.of("c:/Users/engrm/OneDrive/.../sample_rirekisho.xlsx")
RirekishoTemplateInspectTest.java:51   "C:/Users/engrm/OneDrive/Desktop/Group7/_career_center_v1_evidence"
GotenbergLiveConvertIT.java:29         Path.of("c:/Users/engrm/OneDrive/...")
```
On Linux CI these become ordinary relative paths containing `c:` and may succeed; on any other Windows machine they fail. **This is a genuine test portability defect (TEST-01)**, not a product defect.

A second artifact-pollution defect was observed: `CareerCenterCp03bMagicFillIT` writes to `../../_cp03b_magic_evidence` relative to the module, creating an untracked directory in the **repository root** during the run (`cp03b_preview_blocked.txt`, `cp03b_rirekisho.xlsx`, 21 KB). The audit removed that generated folder to restore the pre-audit tree; the test itself remains unchanged.

### Skipped (8)

- `GtxFastOllamaLiveIT`, `RtxSmartOllamaLiveIT`, `OllamaTailscaleServeLiveIT` — require live Ollama.
- `Cp03fHtmlPdfVisualIT`, `Cp03gFormatPolishIT`, `CvHtmlPdfGotenbergIT`, `GotenbergHtmlProductionSafeIT` — require Gotenberg.
- `Cp03e…` second case — requires evidence path.

### Excluded by command (8 classes, per CI policy)

`DesktopAgentControlLiveTest`, `DesktopAgentLiveE2ETest`, `DesktopAgentThreadLiveTest`, `GotenbergLiveConvertIT`, `Mission09LiveProviderVerificationIT`, `CareerCenterV1BuilderIT`, `CareerCenterJourneyIT`, `CareerCenterCp03CvBuilderIT`.

**Consequence:** the career-center end-to-end journeys and all live agent flows are **not covered by the command that gates releases**.

### Test suites that did pass (selected, 0 failures)

`AuthIntegrationTest`, `GoogleAuthAndIdentityTest`, `OwnershipAndIsolationTest`, `AdminAuthorizationTest`, `ChatEndpointTest`, `ChatHybridRoutingUnitTest`, `InterviewEndpointTest`, `InterviewSessionTest`, `InterviewTurnEngineTest`, `InterviewAnalysisServiceTest`, `VoiceEndpointTest`, `VoiceIntelligenceTest`, `CvBuilderV2BackendIT`, `CvHtmlPdfRendererTest`, `CvPreviewHtmlContractTest`, `AiModelRouterTest`, `AiModeTest`, `AiQuotaServiceTest`, `FallbackAiProviderTest`, `SearchOrchestratorTest`, `SearxngProductionActivationTest`, `SafeUrlFetcherTest`, `CommandPolicyEngineTest`, `WorkspaceGuardTest`, TTS/STT provider tests.

Full log: `evidence/04_backend_tests_jdk21.txt`.

---

## 6. Backend packaging — not run separately

`./mvnw -DskipTests package` was **not** executed; the test phase failed before packaging. CI performs it after tests.

---

## 7. Docker / Compose / MySQL / Gotenberg — NOT RUN (blocked)

- Docker daemon is not running on this host (`docker info` → cannot connect to `dockerDesktopLinuxEngine`).
- No MySQL server.
- Therefore: `deploy/tests/smoke_compose.py`, `smoke_backend_production.py`, `test_backend_migrations.py`, and all Gotenberg PDF tests were **not run**.
- Starting Docker or installing MySQL would change the host environment; this audit did not do so.

---

## 8. Desktop agent tests — NOT RUN

`desktop-agent/` has a Maven project and tests, but they are JavaFX/UI-adjacent and not part of any CI workflow. No isolated display/runtime was available, so no claim is made about the agent's behaviour.

---

## 9. Dependency and secret scans

| Check | Command | Result |
|---|---|---|
| npm production vulnerabilities | `npm audit --omit=dev --json` | **0** (low/moderate/high/critical all 0), exit 0 — `evidence/npm_audit.json` |
| Backend CVE scan | none configured | not available |
| Committed secret heuristic | `git grep` for `sk-`, `ghp_`, `AKIA`, private keys | 0 real secrets; matches are `task-` substrings, test fixtures and binaries — no values reproduced |
| CI secret gate | `ci.yml` security job | blocks tracked `.env`, `credentials.json`, `id_rsa`, `.pem` |

---

## 10. Production probes (read-only)

| URL | Result |
|---|---|
| `https://api.tronai.tech/health/ready` | **200** in 0.21 s — `{"database":"reachable","status":"ready","storage":"reachable"}` |
| `https://api.tronai.tech/health` | 200 after **14.30 s**, `status:"degraded"`, `ollama/tts/queue unreachable`, `cloudAi disabled`, **all AI profiles unavailable** |
| `https://tronai.tech/` | 308 → `https://www.tronai.tech/` 200 `text/html` |

These are the only live behaviours observed in this audit.

---

## 11. Verification scorecard

| Area | Status |
|---|---|
| Frontend typecheck + bundle + contract scripts | **PASS (exit 0)** |
| Frontend unit tests | **NOT RUN — no runner** |
| Frontend E2E | **NOT RUN — no backend/DB** |
| Backend compile (Java 21) | **PASS** |
| Backend unit/integration suite | **467 run, 0 failures, 3 errors, 8 skipped → exit 1** |
| Backend package | **NOT RUN** |
| Migrations / MySQL / Compose / Gotenberg | **NOT RUN — blocked** |
| Desktop agent | **NOT RUN** |
| Live AI providers | **NOT TESTED** (no paid/private calls) |
| Production health | **read-only probe only** |
| UI rendering / responsive / a11y | **NOT TESTED** |

**No claim of successful end-to-end functionality is made anywhere in this audit.**
