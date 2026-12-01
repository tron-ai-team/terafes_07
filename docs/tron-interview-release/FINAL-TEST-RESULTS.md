# TRON-INTERVIEW-FINAL-GATE-03 — Final Test Results

Date: 2026-12-01
Branch: `feature/tron-next-upgrade` (HEAD `07ede197`, all work uncommitted)
Scope: interview practice plus the AI gateway, quota, migration, and release gates.

Live environment used for every "LIVE" row below:

| Component | Value |
| --- | --- |
| Backend | packaged jar `tronai-backend-0.1.0-SNAPSHOT.jar`, `127.0.0.1:8080` |
| Database | MySQL 8.0.46 container `tron-mysql-verify`, `127.0.0.1:3307/tron_ai` |
| PDF | Gotenberg container `tron-gotenberg`, `127.0.0.1:3000` |
| Frontend | Vite dev server `127.0.0.1:5174` (same-origin `/api` proxy) |
| Browser | installed Google Chrome via Playwright `channel: 'chrome'` |

No production system, database, or credential was touched. Nothing was pushed or deployed.

---

## 1. Provider matrix (12 providers, live bounded requests)

Full evidence: `docs/tron-interview-complete/evidence/live-provider-matrix.json`.

| Provider | Result | Evidence |
| --- | --- | --- |
| Groq | **OK** | models discovered, chat 200 |
| Gemini | **OK** | models discovered, chat 200 |
| OpenRouter | **OK** | models discovered, chat 200 |
| Cerebras | **OK** | chat 200 (new adapter) |
| Cohere | **OK** | chat 200 (new adapter) |
| Mistral | BILLING_BLOCKED | HTTP 402 subscription required |
| SambaNova | BILLING_BLOCKED | HTTP 402 payment method |
| Z.ai | BILLING_BLOCKED | HTTP 429 code 1113 |
| Requesty | BILLING_BLOCKED | HTTP 402 balance |
| Ollama Cloud | BILLING_BLOCKED | HTTP 402 credits |
| Routeway | BILLING_BLOCKED | HTTP 402 then read timeout |
| Cloudflare Workers AI | FAILED | `CLOUDFLARE_ACCOUNT_ID` empty |

Only providers with a **measured, usable** response are seeded into the pools. The seven blocked
providers remain outside routing; no payment was made and none is required for this mission.

Of those seven, Mistral and Cloudflare have adapters and retained credential slots (`MISTRAL_PRIMARY`,
`CLOUDFLARE_PRIMARY`) that stay configured but unrouted. SambaNova, Z.ai, Requesty, Routeway and
Ollama Cloud are external matrix candidates with no adapter in this codebase, so there is no slot to
preserve; their temporary keys remain in the ignored key file for re-testing when funded.

### Groq HTTP 400 (root cause and fix)

Two distinct Groq 400s were observed during pool routing:

1. `'messages' must contain the word 'json' in some form, to use 'response_format' of type 'json_object'`
2. `json_validate_failed` when the model emitted prose or a Markdown fence despite JSON mode.

Bound live probe (`docs/tron-interview-release/evidence/live-groq-json-mode.json`):

| Request | Status | Latency |
| --- | --- | --- |
| JSON mode, prompt never mentions JSON (old shape) | 400 | 209 ms |
| Same prompt + explicit JSON-only system instruction (fix) | **200** | 1,088 ms |

Fix in `GroqGatewayProvider`: inject the JSON instruction when the prompt does not mention JSON,
retry once without `response_format` on `json_validate_failed`, and strip Markdown fences.
Covered by 6 unit tests, including the retry path.

---

## 2. Interview combinations — six of six, LIVE

Evidence:
`docs/tron-interview-complete/evidence/live-interview-e2e.json`
`docs/tron-interview-release/evidence/live-interview-e2e-remaining.json`

| Combination | Difficulty | Language | Start | Answers | `aiUnavailable` | Analysis | PDF |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Friendly / EN | FRIENDLY | english | 200 | 5/5 × 200 | 5× false | 200, score 93 | 200, 168,532 B |
| Friendly / JA | FRIENDLY | japanese | 200 | 5/5 × 200 | 5× false | 200, score 76 | 200, 205,754 B |
| Professional / EN | PROFESSIONAL | english | 200 | 5/5 × 200 | 5× false | 200, score 67 | 200, 118,153 B |
| Professional / JA | PROFESSIONAL | japanese | 200 | 5/5 × 200 | 5× false | 200, score 76 | 200, 214,792 B |
| Boss Battle / EN | BOSS_BATTLE | english | 200 | 5/5 × 200 | 5× false | 200, score 58 | 200, 116,349 B |
| Boss Battle / JA | BOSS_BATTLE | japanese | 200 | 5/5 × 200 | 5× false | 200, score 45 | 200, 197,044 B |

**30/30 turns were real AI turns.** Every turn returned a follow-up question; no template fallback
was used. PDFs are valid `%PDF` documents.

During the first pass, Japanese turns 1–3 in Friendly/JA fell back because the provider JSON was
truncated at `max_tokens=700` ("Unexpected end-of-input … expecting closing quote"). The turn budget
is now 1200 tokens for Japanese headroom and the whole matrix was re-run — all six combinations are
clean.

Quota/ownership behaviour observed in each run (independent user per set):

| Check | Result |
| --- | --- |
| Quota before | remaining 3 of 3 |
| After three sessions | remaining 0 |
| Fourth start | HTTP 429 `QUOTA_EXCEEDED` |
| Delete own session | HTTP 200 |
| GET deleted session | HTTP 404 |
| List after delete | 200, two sessions |

---

## 3. Japanese voice — real audio round trip, LIVE

Evidence: `docs/tron-interview-release/evidence/live-voice-ja-e2e.json`.

The Windows host has no Japanese SAPI voice (only Hazel en-GB and Zira en-US), so the input is the
application's own real Japanese speech, not a stub:

| Step | Result |
| --- | --- |
| Japanese input TTS (`/demo/voice/speak`) | 200, 565,484 B RIFF, 2,791 ms |
| Japanese STT (Groq Whisper via voice-answer) | 200, 1,108 ms |
| Transcript | 62 chars, 54 Japanese characters, matches the spoken sentence |
| AI turn | 897 ms, Japanese follow-up (77 Japanese chars) |
| Japanese output TTS | 200, 716,684 B RIFF |
| End-to-end | 4,886 ms |

`pass: true`. English STT/TTS was verified previously (784 ms STT, 2,795 ms TTS, 706 KB WAV).

---

## 4. Routing, retry, cooldown, accounting and budget

| Requirement | Verification | Result |
| --- | --- | --- |
| Priority failover | `AiPoolExecutorTest.fallsBackToNextEntryInPriorityOrder` | PASS |
| Friendly error, no provider leak | `exhaustionReturnsFriendlyErrorWithoutProviderLeak` | PASS |
| Invalid credential handling | `authFailureMarksCredentialInvalidAndStopsRetryingIt` | PASS |
| Rate-limit cooldown (30 s) | `rateLimitedEntryIsCooledDownAndSkippedOnTheNextRequest` | PASS |
| 400 does not cool the provider down | `badRequestDoesNotCoolTheProviderDown` | PASS |
| Global daily budget fails closed | `globalBudgetExhaustionFailsClosedWithoutCallingAProvider` | PASS |
| Per-entry daily budget | `entryOverItsOwnBudgetIsSkipped` + `AiBudgetServiceTest` (5 tests) | PASS |
| Token accounting | `ai_usage_events` in MySQL records prompt/completion tokens per call | PASS (live data) |
| Rate limits | new guard, 60 requests/min and 10 starts/min per user, 5 unit tests | PASS |
| Daily quota + guest trial | `UsagePolicyServiceTest` (5 tests), live 429 above | PASS |

Live token accounting sample after the runs:

| Provider | Model | Events | Prompt tokens | Completion tokens |
| --- | --- | --- | --- | --- |
| GROQ | openai/gpt-oss-120b | 35 | 43,708 | 19,912 |
| CEREBRAS | gpt-oss-120b | 15 | 15,251 | 8,219 |
| OPENROUTER | deepseek/deepseek-chat-v3.1 | 12 | 14,178 | 4,439 |
| OPENROUTER | meta-llama/llama-3.3-70b-instruct | 11 | 17,131 | 7,177 |
| GROQ | openai/gpt-oss-20b | 2 | 3,599 | 5,108 |

Budgets are enforced from these tokens at `TRON_AI_CENTS_PER_1K_TOKENS` (default 1), capped globally
by `TRON_AI_GLOBAL_DAILY_BUDGET_USD_CENTS` (default 500) and optionally per pool entry.

---

## 5. Authentication, authorization and abuse protection

| Check | Result |
| --- | --- |
| Anonymous answer POST (live curl) | **401** |
| Non-admin `GET /api/v1/admin/ai/pools` (live curl with a normal user token) | **403** |
| Cross-user interview read/resume/PDF/repeat/delete | `findByIdAndUserId` → 404, covered by endpoint tests |
| Cross-user answer/analysis | owner compared to the authenticated principal → 404 |
| Admin pool/credential endpoints | `@PreAuthorize` ADMIN read / OWNER write |
| Quota enforcement | server-side conditional increment; 429 with `X-Quota-*` |
| Burst protection | 429 `RATE_LIMITED` + `Retry-After` |
| Guest trial | 5 messages then sign-in required; refund cannot add free requests |
| JWT | access token in memory only, HttpOnly refresh cookie, 15 min access / 7 day refresh |
| CORS | no `*` with credentials; prod profile refuses wildcard |

---

## 6. Migration verification

`FlywayV22ToLatestUpgradeIT` against isolated schema `tron_ai_v22`:

| Step | Result |
| --- | --- |
| Clean schema, migrate to V22 | 22 migrations, 8.0 s |
| Insert representative V22 data | user, session with `engine_state_json`, 2 messages, 1 analysis |
| Migrate V22 → latest | 3 migrations (V23, V24, V25), 0.34 s |
| Legacy user row | preserved (1) |
| Legacy session config | preserved (`Legacy session`) |
| Legacy messages / analysis | preserved (2 / 1) |
| New tables | present and empty (pools, credential slots, usage ledger) |
| V25 nullable guidance columns | legacy analysis still readable, `suggestions_json` NULL |
| `flyway_schema_history` | 25 successful rows |
| Hibernate `ddl-auto=validate` on startup | PASS |

Details: `MIGRATION-VERIFICATION.md`.

---

## 7. Backend suite

Final run on the finished code (`logs/full-suite-final4.log`): **493 tests, 0 failures, 0 errors,
3 skipped, BUILD SUCCESS**.

The two formerly failing tests (`RirekishoEvidenceWriteTest`, `RirekishoTemplateInspectTest`) were
caused by another developer's hard-coded `C:/Users/engrm/...` path. They now write to
`${tron.evidence.dir:-<java.io.tmpdir>/tron-evidence/...}`; every original assertion is unchanged.

Focused slices:

| Slice | Result |
| --- | --- |
| Pool, budget, usage, interview, Groq (11 classes) | 51/51 PASS |
| Groq + executor after the final fix | 13/13 PASS |
| Migration IT | 1/1 PASS |

---

## 8. Frontend

| Check | Result |
| --- | --- |
| `npm run build` (contract tests + `tsc -b` + Vite build) | PASS |
| Contract tests (`ai-mode`, `safe-return`, `core-nav`, `chat-errors`) | PASS (part of build) |
| Playwright full suite | **72 passed, 1 skipped, 0 failed** (2.9 m) |
| Interview browser journey | PASS (1.8 m): signup → setup → 5 answers → scored feedback |
| Interview layout 320/390/768/1024/1440 px | PASS, no horizontal overflow |
| Home + guest chat at 320/360/375/390/430/768/1024/1440 px | PASS (16 tests) |
| Desktop verification | Real Chrome window at 1440×900 |
| Mobile verification | **Viewport emulation only** (320–430 px). No physical phone or tablet was used. |

The interview journey test was hardened during this mission: it now waits for each turn's own 200
response and uses Enter-to-send, because fixed sleeps and an early click could silently skip a turn
while a live provider call was still running. Assertions were not weakened.

---

## 9. Defects fixed in this mission

1. Interview turn JSON truncated for Japanese (`max_tokens` 700 → 1200).
2. Groq JSON-mode 400 (`json` precondition, `json_validate_failed` retry, fence stripping).
3. Two tests depended on `C:/Users/engrm/...`.
4. Spend budgets were stored but never enforced (global + per-entry guard added).
5. No burst rate limit on AI-backed interview endpoints (guard added).
6. PII (email) in session-start logs (now user id).
7. `react-router-dom` 7.18.4 had 2 high advisories (upgraded to 7.18.7, `npm audit` clean).

## 10. Not verified / limitations

- No physical mobile device was available; mobile is viewport emulation only.
- The seven blocked providers were not re-tested for interview routing (they have no credit or
  account configuration).
- Groq Orpheus English TTS remains blocked by model terms; Gemini TTS is used.
- Budgets are token-based estimates, not provider invoices.
- Maven dependency CVE scanning was not run offline; CI uses `dependency-review-action` on PRs.
- Production MySQL, production credentials, and the deployed host were not accessed.
