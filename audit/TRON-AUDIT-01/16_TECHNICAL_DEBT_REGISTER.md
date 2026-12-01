# 16 — Technical Debt Register

Ordered by business risk, not by tidiness. Every item has a source reference. Effort is relative (S ≤ 1 day, M ≤ 3 days, L ≤ 1 week, XL > 1 week for one experienced developer).

---

## A. Production-critical debt

| ID | Area | Debt | Evidence | Impact | Effort | Priority |
|---|---|---|---|---|---|---|
| TD-01 | Ops | Production reports **all AI profiles unavailable** | `GET https://api.tronai.tech/health` payload, 2026-11-29 | Product cannot serve its core function | S–M (diagnose + tunnel/key fix) | **P0** |
| TD-02 | Ops | `/health` takes ~14 s and performs live provider probes | same probe; `HealthController` | Deploy gate unreliable; monitoring noise | S | P1 |
| TD-03 | Security | No rate limiting anywhere | no limiter dependency/filter | Cost abuse, brute force, DoS | M | P0 |
| TD-04 | Frontend | Chat and CV deletes are client-only while backend supports delete | `AppContext.tsx:834`, `CVManagementPage` | Silent data divergence; user trust | S | P1 |
| TD-05 | Docs | Authoritative docs contradict code (V1–V18 vs V22, "no .git", missing master report, Workspace/Job Finder listed as working) | doc 01 §5 | Wrong decisions, onboarding cost | S | P1 |

---

## B. Architecture debt

| ID | Area | Debt | Evidence | Impact | Effort | Priority |
|---|---|---|---|---|---|---|
| TD-06 | Data model | Two CV stacks (`cv_documents` vs `cv_builder_drafts`) | V2/V16/V17 schema; `CvService` vs `CvBuilderService` | Duplicate logic, inconsistent delete/profile-sync behaviour | L | P2 |
| TD-07 | Agents | Three agent models (`agent_runs`, `agent_tasks`, `agent_engine_sessions`) | V3/V6/V14 | Confusing ownership, three test surfaces | L | P2 |
| TD-08 | Frontend | Two AI settings surfaces + static availability defaults | `GlobalAiModeSelector`, `AdvancedAiSettingsModal`, `config/aiModes.ts` | Inconsistent truth to user | S | P2 |
| TD-09 | Frontend | `AppContext` god-object (1,059 LOC) | `context/AppContext.tsx` | Re-render cost, hard to test | M | P2 |
| TD-10 | Frontend | 10 unreachable page components shipped | doc 03 §2 | Bundle bloat, dead maintenance | S | P2 |
| TD-11 | Backend | Fat controllers (interview/voice/CV) | `InterviewController` 90-line voice handler | Hard to test, duplicated orchestration | M | P3 |
| TD-12 | Backend | Inline unversioned prompts across services | `InterviewAnalysisService`, `CvMagicFillService`, etc. | Behaviour changes unreviewable | M | P3 |
| TD-13 | Backend | 12 endpoints with no consumer (`supervisor`, `agent-engines`) | doc 05 | Dead surface, security exposure | S (retire) or L (productise) | P3 |
| TD-14 | DB | `desktop_device_access` table with no entity/reference | doc 09 §3 | Schema confusion | S | P3 |
| TD-15 | Frontend | `careerAgentClient` targets non-existent endpoints | `careerAgentClient.ts:20` | Dead code / 404 trap | S | P3 |

---

## C. Reliability debt

| ID | Area | Debt | Evidence | Impact | Effort | Priority |
|---|---|---|---|---|---|---|
| TD-16 | AI | No central retry/circuit breaker; one bad provider costs a full timeout | `AiModelRouter`, providers | Latency spikes, user-visible failures | M | P1 |
| TD-17 | AI | Chat is non-streaming; 60 s client / 180 s server timeouts | `chatClient.ts`, config | Feels broken on local GPUs | M | P2 |
| TD-18 | AI | `num_ctx=4096` silently truncates | `application.yml` | Degraded CV/interview answers | S (config) | P2 |
| TD-19 | Tests | 3 tests hard-code `C:/Users/engrm/...` | doc 14 §5 | Non-portable test suite; red builds off one machine | S | P1 |
| TD-20 | Tests | Frontend `__tests__` never run (no Vitest) | `package.json` | Security-critical refresh logic unverified | S–M | P1 |
| TD-21 | Tests | Career journeys and live agent tests excluded from release gate | `ci.yml` backend command | Regressions ship undetected | M | P2 |
| TD-22 | Backend | No pagination on history/list endpoints | controllers | Degrades with data volume | M | P3 |

---

## D. Security debt

| ID | Area | Debt | Evidence | Impact | Effort | Priority |
|---|---|---|---|---|---|---|
| TD-23 | Security | CSRF disabled with cookie refresh | `SecurityConfig` | Cross-site refresh/logout abuse | S–M | P2 |
| TD-24 | Security | SSRF via redirects in `SafeUrlFetcher` | `SafeUrlFetcher.java:18–29` | Internal network reachability | S | P1 |
| TD-25 | Security | Upload MIME trusted, no magic-byte check | `CandidateProfileService`, `CvService` | Malicious file storage | M | P2 |
| TD-26 | Security | Swagger public in prod | `SecurityConfig` | API surface disclosure | S | P2 |
| TD-27 | Security | No admin audit UI | `GET /admin/audit` unused | Poor accountability | S | P3 |
| TD-28 | Security | No account lockout / reset / MFA | absence | Account takeover resilience | L | P3 |

---

## E. Test/verification debt

| ID | Area | Debt | Evidence | Impact | Effort | Priority |
|---|---|---|---|---|---|---|
| TD-29 | Frontend | No E2E in CI; Playwright specs exist unused | `ci.yml` | UI regressions undetected | M | P2 |
| TD-30 | Desktop | No CI for desktop agent tests | `.github/workflows` | Agent regressions invisible | M | P3 |
| TD-31 | Infra | No MySQL migration test in the release path here | doc 14 §7 | Schema drift risk | S | P2 |

---

## F. Documentation debt

| ID | Area | Debt | Evidence | Impact | Effort | Priority |
|---|---|---|---|---|---|---|
| TD-32 | Docs | 21 root mission reports + 38 docs, several obsolete/contradictory | doc 01 §5 | Onboarding and decision risk | M | P2 |
| TD-33 | Docs | No current API reference matching 144 endpoints | `docs/API_REFERENCE.md` exists but unverified | Integrator friction | M | P2 |
| TD-34 | Docs | No operator runbook for AI mode flags (RTX/GTX/CLOUD) | config + docs | Misconfiguration causes OPS-01-class incidents | S | P1 |

---

## Summary by priority

| Priority | Count | Items |
|---|---:|---|
| P0 | 2 | TD-01 (prod AI unavailable), TD-03 (rate limiting) |
| P1 | 7 | TD-02, TD-04, TD-05, TD-16, TD-19, TD-20, TD-24, TD-34 |
| P2 | 15 | architecture, CSRF, uploads, streaming, tests, docs |
| P3 | 10 | fat classes, prompts, dead endpoints, pagination, MFA |
