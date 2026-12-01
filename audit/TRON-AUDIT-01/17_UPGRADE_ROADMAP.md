# 17 — Product Upgrade Roadmap (Recommendations Only)

**No implementation was performed.** This is a sequencing proposal derived from the evidence in docs 01–16.

---

## 1. Classification of every feature area

| Area | Classification | Why |
|---|---|---|
| Email/password auth + JWT refresh | **KEEP** | Solid, tested, correct token handling |
| Google OAuth | **KEEP** | Implemented and identity-linked; needs credentials only |
| Landing page | **IMPROVE** | Works, but promises hidden features and ships 3D weight |
| AI Chat | **FIX / IMPROVE** | Add streaming; rate limit; pagination |
| AI Gateway + modes | **KEEP** | Best-designed part of the system |
| FAST / SMART RTX/GTX modes | **FIX** | Disabled by default; make availability explicit and operable |
| CLOUD / ULTRA | **KEEP / FIX** | Works; add retry/circuit breaker and clearer credit UX |
| Voice mode, STT, TTS | **IMPROVE** | Composition is right; add stage budgets and fallback visibility |
| Interview practice | **KEEP / IMPROVE** | Core product; split controller, add runtime E2E |
| Interview agent (agentic prep) | **INTEGRATE** | Backend complete; UI hidden — either publish or retire |
| Interview memory/scoring | **KEEP** | Durable memory + honest fallbacks |
| Japanese CV Builder | **KEEP / IMPROVE** | Strongest differentiator; consolidate CV stacks |
| CV Management (uploads) | **FIX** | Delete not persisted; export is `window.print()` |
| PDF export | **KEEP** | Depends on Gotenberg availability |
| Excel export | **IMPROVE** | Template tests are non-portable |
| Job Finder + Mynavi/CareerMap | **INTEGRATE** | Implemented + hidden; scraping reliability unknown |
| Job matching / applications / dashboard | **INTEGRATE** | Backend only, no UI |
| Company analysis | **INTEGRATE** | Backend + frontend exist; route hidden |
| Web search / SearXNG | **KEEP / IMPROVE** | Prod-only activation is sound; surface whether search ran |
| AI Mentor | **REBUILD or CONSIDER_REMOVAL** | Page orphaned, no backend; landing references it |
| Workspace | **CONSIDER_REMOVAL** | Placeholder route; real value is Desktop Agent |
| Desktop Agent | **DEFER** | Complete but product-hidden; needs security review first |
| Device pairing | **KEEP** | Needed if agent ships |
| OpenCode/agent tasks | **DEFER** | Large surface, live tests excluded |
| Admin Control Center | **IMPROVE** | Works; add audit view, guard route |
| Settings | **KEEP** | Fine |
| Localization | **IMPROVE** | Add Sinhala or remove `si` from types |
| Supervisor / native agent engines | **CONSIDER_REMOVAL** | No consumer, no product story |
| Docs | **REBUILD** | Current-state docs are wrong |

---

## 2. Priority definitions

- **P0** — production is not serving the product, or a critical security hole is open.
- **P1** — core feature failure or a correctness/security defect users can hit.
- **P2** — integration, usability, and reliability improvements.
- **P3** — code quality and performance.
- **P4** — optional/new.

---

## 3. Phase 0 — Stabilise production (P0, 1–2 days, no feature work)

| # | Action | Complexity | Depends on |
|---|---|---|---|
| 0.1 | Diagnose why production reports all AI profiles unavailable (Ollama tunnel, cloud keys, `cloudAi: disabled`, provider registry health) | S–M | operator access to logs |
| 0.2 | Decide the intended production AI mode (cloud SMART vs RTX) and set flags/keys accordingly | S | 0.1 |
| 0.3 | Add rate limiting at the edge + app (login, AI, voice) | M | none |
| 0.4 | Move deploy health gate to `/health/ready`; make `/health` cheap or cache probes | S | none |

**Exit criteria:** `/health` reports `status: ok` with at least one AI profile available; login and AI endpoints are rate-limited; deploys gate on readiness.

---

## 4. Phase 1 — Correctness fixes (P1, 3–5 days)

| # | Action | Complexity | Depends on |
|---|---|---|---|
| 1.1 | Persist chat delete (`DELETE /chat/sessions/{id}`) | S | none |
| 1.2 | Persist CV delete (`DELETE /api/v1/cv/{id}`) | S | none |
| 1.3 | Remove localStorage interview history; use `GET /interviews` only | S | none |
| 1.4 | Fix SSRF redirect handling in `SafeUrlFetcher` | S | none |
| 1.5 | Replace hard-coded `C:/Users/engrm/...` test paths with `target/` temp dirs | S | none |
| 1.6 | Wire frontend `__tests__` to Vitest and add `npm test` | S–M | none |
| 1.7 | Write an operator runbook for AI mode flags and provider health | S | 0.1 |
| 1.8 | Correct README/ARCHITECTURE/CURRENT_STATUS to reality | S | none |

**Exit criteria:** no silent state divergence in delete flows; SSRF closed; backend suite green on any machine; docs match source.

---

## 5. Phase 2 — Product integration decisions (P1/P2, 1–2 weeks)

The core question: **publish or retire the hidden surface.** Each hidden area has working backend code; the decision is product, not engineering.

| # | Action | Complexity | Depends on |
|---|---|---|---|
| 2.1 | Decide per hidden feature: publish / keep hidden / remove | S (decision) | stakeholder input |
| 2.2 | If publish Company Analysis: unhide route, add nav entry, runtime test research tools | M | 2.1 |
| 2.3 | If publish Job Finder: validate Mynavi/CareerMap scraping reliability and legal constraints, remove demo fixtures | L | 2.1 |
| 2.4 | If publish Career Dashboard/Applications/Matches: build UI (5 endpoints already exist) | L | 2.1 |
| 2.5 | If publishing Desktop Agent: security review of command policy + device token rotation, then unhide | L | security review |
| 2.6 | Otherwise: delete unreachable pages from routing and bundle, keep backend behind flags | S | 2.1 |
| 2.7 | Reconcile landing copy with the published set | S | 2.1 |

**Exit criteria:** no route renders `FeatureUnavailablePage` for a feature advertised on the landing page.

---

## 6. Phase 3 — AI quality and reliability (P2, 1–2 weeks)

| # | Action | Complexity | Depends on |
|---|---|---|---|
| 3.1 | Stream chat responses (SSE) with the same provider routing | M | 0.1 |
| 3.2 | Add per-provider timeout/retry budget and a simple circuit breaker | M | 0.3 |
| 3.3 | Surface provider/model/fallback used in the chat UI (data already returned) | S | none |
| 3.4 | Make context window configurable per feature; document truncation | S | none |
| 3.5 | Externalise prompts into versioned resources | M | none |
| 3.6 | Add a user-visible "search ran" indicator driven by `search` metadata | S | none |

---

## 7. Phase 4 — Frontend performance and UX (P2/P3, 1 week)

| # | Action | Complexity | Depends on |
|---|---|---|---|
| 4.1 | Route-level `React.lazy` + vendor chunking (three/recharts) | M | 2.6 |
| 4.2 | Split `AppContext` into auth / chat / interview / i18n providers | M | none |
| 4.3 | Replace static AI availability defaults with a loading state until `/ai/modes` returns | S | none |
| 4.4 | Add focus traps + keyboard handlers to modals/cards | M | none |
| 4.5 | Add Sinhala locale or remove `si` | M | translation input |
| 4.6 | Honour `prefers-reduced-motion` | S | none |

---

## 8. Phase 5 — Structural debt (P3, opportunistic)

| # | Action | Complexity | Depends on |
|---|---|---|---|
| 5.1 | Consolidate CV stacks behind one service boundary (no schema merge initially) | L | 2.1 |
| 5.2 | Retire `supervisor` + `agent-engines` if no product owner | M | 2.1 |
| 5.3 | Drop `desktop_device_access` table in a forward migration | S | DBA review |
| 5.4 | Composite indexes for message tables; pagination on list endpoints | M | traffic evidence |
| 5.5 | Split fat controllers (interview voice, CV builder) | M | tests in place |

---

## 9. What must NOT be touched

| Item | Reason |
|---|---|
| Flyway V1–V22 and `flyway_schema_history` | Only record of deployed schema; no resets |
| `AiModelRouter` no-silent-fallback policy | Deliberate exhibition behaviour |
| JWT in-memory + HttpOnly refresh design | Correct security model |
| Protected-main / OIDC / pinned-SSH release chain | Strong, working controls |
| `FeatureUnavailablePage` routing | Intentional launch scope until product decides |
| Production infrastructure, env vars, Cloudflare/nginx configs | Out of scope; mission forbids |

---

## 10. Dependency graph (summary)

```
Phase 0 (prod AI + rate limit + health)
   └─> Phase 1 (correctness + tests + docs)
          └─> Phase 2 (publish/retire decision)
                 ├─> Phase 3 (AI streaming/reliability)
                 ├─> Phase 4 (frontend perf/UX)
                 └─> Phase 5 (structural consolidation)
```

Phases 3–5 can run in parallel after the Phase 2 decision, because they touch different layers.

---

## 11. Effort roll-up (rough)

| Phase | Effort | Risk if skipped |
|---|---|---|
| 0 | 1–2 days | Product stays non-functional in production |
| 1 | 3–5 days | Silent data loss, SSRF, red builds |
| 2 | 1–2 weeks (decision-dependent) | Dead code and broken promises persist |
| 3 | 1–2 weeks | Poor AI UX, cost spikes |
| 4 | ~1 week | Slow first load, a11y debt |
| 5 | ongoing | Compounding maintenance cost |

These are estimates for one experienced developer familiar with the codebase; they are not commitments.
