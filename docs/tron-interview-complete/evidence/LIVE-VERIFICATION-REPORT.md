# Live verification report — 2026-11-30

Branch `feature/tron-next-upgrade` · uncommitted · nothing pushed, merged or deployed.
Owner-supplied temporary credentials were used for bounded test calls. No key value appears in
this report or any repository file; values live only in the untracked, git-ignored
`temporary-provider-keys.env`.

## 1. Provider matrix — all 12 tested individually

Harness: `scripts/live-provider-matrix.py` (Python stdlib, masked output).
Evidence: `docs/tron-interview-complete/evidence/live-provider-matrix.json`.

| # | Provider | Key var | Result | Working model (measured latency) |
|---|---|---|---|---|
| 1 | groq | `GROQ_API_KEY` | OK | `openai/gpt-oss-120b` (420 ms), `openai/gpt-oss-20b` (388 ms) |
| 2 | mistral | `MISTRAL_API_KEY` | BILLING_BLOCKED | — (HTTP 402 `billing_no_api_budget_configured`) |
| 3 | gemini | `GEMINI_API_KEY` | OK | `gemini-3-flash-preview` (1085 ms), `gemini-flash-lite-latest` (1051 ms) |
| 4 | cloudflare | `CLOUDFLARE_API_TOKEN` | FAILED | — (`CLOUDFLARE_ACCOUNT_ID` is empty; requests route to `/accounts/ai/run`) |
| 5 | sambanova | `SAMBANOVA_API_KEY` | BILLING_BLOCKED | — (HTTP 402 `PAYMENT_METHOD_REQUIRED`) |
| 6 | openrouter | `OPENROUTER_API_KEY` | OK | `deepseek/deepseek-chat-v3.1` (1592 ms), `google/gemini-3-flash-preview` (807 ms), `openai/gpt-4o-mini` (678 ms), `meta-llama/llama-3.3-70b-instruct` (352 ms) |
| 7 | zai | `ZAI_API_KEY` | BILLING_BLOCKED | — (HTTP 429 code 1113, insufficient balance) |
| 8 | cerebras | `CEREBRAS_API_KEY` | OK | `gpt-oss-120b` (296 ms) |
| 9 | cohere | `COHERE_API_KEY` | OK | `command-a-03-2025` (417 ms), `command-r-plus-08-2024` (764 ms), `command-r7b-12-2024` (364 ms) |
| 10 | requesty | `REQUESTY_API_KEY` | BILLING_BLOCKED | — (HTTP 402, organization balance too low) |
| 11 | routeway | `ROUTEWAY_API_KEY` | FAILED | — (first sweep HTTP 402 insufficient balance; second sweep read timeout) |
| 12 | ollama-cloud | `OLLAMA_CLOUD_API_KEY` | BILLING_BLOCKED | — (HTTP 402, add usage credits) |

**5 of 12 providers answered a real chat completion; 7 are unusable with these credentials**
(6 billing/balance, 1 missing account id, plus Routeway's transient timeout on a
balance-exhausted account).

Provider-specific findings that shaped the code:

- Groq blocks default HTTP clients at its edge (Cloudflare 1010). The backend and harness now send
  a normal `User-Agent`; without it every Groq call returned 403.
- Gemini retired `gemini-2.5-flash` / `gemini-2.5-pro` for new keys. Live models are
  `gemini-3-flash-preview`, `gemini-flash-latest`, `gemini-flash-lite-latest`.
- SambaNova's TLS chain fails in Python's store but resolves through the OS store; the harness
  retries with curl. The key is valid — the account simply has no payment method.

## 2. Pool assignment (from measured data, not invented IDs)

| Pool | Order | Measured |
|---|---|---|
| QUICK | `cerebras/gpt-oss-120b` → `groq/openai/gpt-oss-20b` → `cohere/command-r7b-12-2024` → `gemini/gemini-flash-lite-latest` | 296 → 388 → 364 → 1051 ms |
| BALANCED | `groq/openai/gpt-oss-120b` → `openrouter/meta-llama/llama-3.3-70b-instruct` → `cohere/command-a-03-2025` → `gemini/gemini-3-flash-preview` | 420 → 352 → 417 → 1085 ms |
| DEEP | `openrouter/deepseek/deepseek-chat-v3.1` → `gemini/gemini-3-flash-preview` → `cohere/command-a-03-2025` → `cerebras/gpt-oss-120b` | 1592 → 1085 → 417 → 296 ms |

Implementation:

- New `CEREBRAS` and `COHERE` providers (`CerebrasGatewayProvider` via the OpenAI-compatible
  client, `CohereGatewayProvider` via Chat v2), credential slots `CEREBRAS_PRIMARY` /
  `COHERE_PRIMARY`, model properties, and `AiModelRouter` coverage.
- `AiPoolService.seedDefaultsIfEmpty` seeds the table above and deliberately excludes
  Mistral and Cloudflare (no usable credit / no account id).
- `AiPoolSeedTest` locks the ordering and the exclusion of billing-blocked providers.

Live failover observed during the interview run: Cerebras 429 → Groq 400
(`Failed to validate JSON`) → next entry succeeded with `aiUnavailable=false`.

## 3. Interview practice, end to end

Driver: `scripts/live-interview-e2e.py`. Evidence: `evidence/live-interview-e2e.json`.

| Check | Result |
|---|---|
| Register → start ×3 (FRIENDLY/EN, PROFESSIONAL/JA, BOSS_BATTLE/EN) | 200, 200, 200 |
| 5 real AI turns per session | 15/15 HTTP 200, `aiUnavailable=false` on every turn |
| Language behaviour | JA session replied in formal Japanese; EN sessions in English |
| Difficulty behaviour | FRIENDLY supportive, BOSS_BATTLE challenges and redirects to specifics |
| Analysis | 200 with AI scoring, scores differ by session (85 / 87 / 65 overall) |
| PDF report | 200, `%PDF`, 137 KB / 183 KB / 117 KB (Gotenberg 8) |
| Resume while in progress | 200, 5 transcript messages, `currentQuestionIndex=2` |
| Resume after completion | 409 "This interview has already ended" (expected) |
| Quota | 3 → 0 remaining; 4th start 429 `QUOTA_EXCEEDED` |
| Delete | 200, then GET 404, list count 3 → 2, rows removed from MySQL |
| MySQL persistence | `interview_sessions.provider_type` = GROQ / OPENROUTER with real model ids |

## 4. MySQL, migrations, PDF

- MySQL 8.0 container on `127.0.0.1:3307` (isolated name `tron-mysql-verify`, non-default port).
- Flyway applied **25 migrations** (V1→V25) to an empty schema in 7.2 s; Hibernate `validate` passed.
- Gotenberg (`docker compose up -d gotenberg`) served the interview PDF.

## 5. Browser journey (Playwright, installed Chrome)

Spec: `frontend/e2e/interview-practice.spec.ts`, config `frontend/playwright.live.config.ts`.

| Test | Result |
|---|---|
| Signup → setup form → start → 5 answers → feedback page with a score | PASS (44.1 s) |
| Setup/room layout at 320/390/768/1024/1440 px: no horizontal overflow, CTA inside viewport | PASS |

Local-only setup: `frontend/.env.local` sets an empty `VITE_CORE_API_URL` so the browser uses the
Vite proxy instead of `http://localhost:8080`. Without it the refresh cookie is written for
`localhost` while the page runs on `127.0.0.1`, so every reload lost the session.

## 6. Voice

Driver: `scripts/live-voice-e2e.py`, real spoken WAV from Windows SAPI
(`scripts/make-voice-sample.ps1`).

| Stage | Result |
|---|---|
| STT (Groq `whisper-large-v3-turbo`) | 784 ms, transcript accurate ("p95" heard as "95p") |
| Interview turn on the transcript | 1133 ms, AI follow-up returned |
| TTS (Gemini Algenib) | 2795 ms, `audio_url` returned, fetched 706 KB WAV with RIFF header |
| Total | 4712 ms |

TTS note: the Groq Orpheus fallback is blocked until the org accepts the model terms
(`canopylabs/orpheus-v1-english`, HTTP 400 from Groq). Gemini TTS works and was used instead.

## 7. Defects found and fixed

| # | Defect | Fix |
|---|---|---|
| 1 | AI analysis always fell back to deterministic scoring (identical scores for every session) | Rubric JSON was truncated at 800 tokens; raised to 2600 (`InterviewAnalysisService`) |
| 2 | Follow-up turns asked the same question twice | Prompt rule "do not put the question in spokenReply" + `InterviewTurnDecision.endsWithQuestion` guard (EN `?`, JA `か。`/`ください。`/`でしょうか。`) |
| 3 | First `GET /api/v1/interviews/quota` returned 500 on MySQL ("Connection is read-only") | Policy row is now seeded by `UsagePolicyBootstrap`; snapshot methods no longer run read-only |
| 4 | Interview TTS storage failures were swallowed silently | `InterviewController` now logs the TTS failure instead of dropping it |
| 5 | Groq 403 on every call | Normal `User-Agent` sent by the OpenAI-compatible client path used for Groq/Cerebras |

## 8. Test results

| Check | Result |
|---|---|
| Backend focused pool/interview tests | 25/25 pass (`AiPoolSeedTest`, `AiPoolServiceTest`, `AiPoolExecutorTest`, `InterviewEndpointTest`, `InterviewAnalysisServiceTest`, `InterviewDifficultyModeTest`) |
| Backend full suite | **473 run, 0 failures, 2 errors, 3 skipped** — both errors are pre-existing `AccessDenied C:\Users\engrm` in `RirekishoEvidenceWriteTest` / `RirekishoTemplateInspectTest` |
| Frontend build | PASS (contracts + tsc + vite build) |
| Live provider matrix | 12 tested, 5 OK |
| Live interview E2E | PASS (3 sessions, 15 turns, analysis, PDF, resume, quota, delete) |
| Live voice E2E | PASS (STT + turn + TTS audio) |
| Browser E2E | 2/2 PASS |

## 9. Not verified / blocked

- **Cloudflare Workers AI** — `CLOUDFLARE_ACCOUNT_ID` is empty in the supplied credentials.
- **Mistral, SambaNova, Z.ai, Requesty, Ollama Cloud, Routeway** — valid keys, no usable credit.
- **Groq Orpheus TTS** — org must accept the model terms.
- **Japanese voice answer** — only the English SAPI sample was synthesised; STT/TTS language
  routing for JA is covered by unit tests, not by a live recording.
- **Physical mobile devices** — browser checks used desktop Chromium emulation at 320–1440 px.
- **Production deployment** — out of scope by instruction (no push, merge or deploy).
