# Production Configuration — Interview Practice Release

Date: 2026-12-01
Applies to: backend `tronai-backend-0.1.0-SNAPSHOT.jar` (JDK 21, Spring Boot), MySQL 8, frontend
static build, Gotenberg for PDF.

The backend reads configuration from environment variables (see `deploy/runtime.env.example`).
`application.yml` never contains a real secret. The `prod` profile refuses to start when a required
value is missing or unsafe (`ProductionStartupValidator`).

---

## 1. Required environment

| Variable | Required | Current / expected | Notes |
| --- | --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | yes | `prod` | Enables startup validation and prod overrides. |
| `DB_HOST` / `DB_PORT` | yes | `mysql-proxy` / `3306` | Private network only. |
| `DB_NAME` | yes | `tron_ai` | Staging must use `tron_ai_staging`. |
| `DB_USERNAME` / `DB_PASSWORD` | yes | generated | Blank password is refused in prod. |
| `JWT_SECRET` | yes | generated, ≥32 chars | Development default is refused in prod. |
| `CORS_ALLOWED_ORIGINS` | yes | public frontend origin(s) | Must not contain `*`. |
| `COOKIE_SECURE` | yes when HTTPS | `true` | Required `true` when `COOKIE_SAME_SITE=None`. |
| `COOKIE_SAME_SITE` | yes | `Lax` or `None` | `None` requires `COOKIE_SECURE=true`. |
| `TRON_PUBLIC_API_URL` | yes | public API origin | Used in generated links/PDF. |
| `TRON_FRONTEND_URL` | yes | public frontend origin | Used in redirects. |
| `SERVER_PORT` / `SERVER_ADDRESS` | no | `8080` / loopback behind proxy | Keep bound to loopback or the private proxy. |

`ProductionStartupValidator` fails the boot on: blank DB password, blank/weak/development JWT secret,
blank or wildcard CORS, `SameSite=None` without `Secure`.

## 2. AI providers

Only the five verified providers are seeded into pools. Keys may be supplied as environment
variables or as credential slots (section 3).

| Variable | Purpose |
| --- | --- |
| `GROQ_API_KEY` | Groq chat + Whisper STT |
| `OPENROUTER_API_KEY_1`, `OPENROUTER_API_KEY_2` | OpenRouter |
| `GEMINI_API_KEY_1` … `_4` (or `GEMINI_API_KEY`) | Gemini chat + TTS |
| `CEREBRAS_API_KEY` | Cerebras |
| `COHERE_API_KEY` | Cohere |
| `MISTRAL_API_KEY` | Slot retained; billing-blocked, not routed |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | Slot retained; not routed until an account id exists |

Model IDs are environment-overridable without code changes:
`GROQ_MODEL_FAST`, `GROQ_MODEL_SMART`, `OPENROUTER_MODEL_SMART`, `OPENROUTER_MODEL_ULTRA`,
`GEMINI_MODEL_SMART`, `GEMINI_MODEL_ULTRA`, `GEMINI_MODEL_LITE`,
`CEREBRAS_MODEL_FAST`, `CEREBRAS_MODEL_SMART`, `COHERE_MODEL_FAST`, `COHERE_MODEL_SMART`,
`COHERE_MODEL_ULTRA`.

Routing controls:

| Variable | Default | Meaning |
| --- | --- | --- |
| `TRON_AI_PREFER_GROQ_SMART` | `true` | Groq ahead of OpenRouter for the legacy SMART chain |
| `TRON_AI_INTERVIEW_CLOUD_ENABLED` | `true` | Interview features may use cloud pools |
| `TRON_AI_GLOBAL_DAILY_BUDGET_USD_CENTS` | `500` | Global daily spend cap; `0` disables |
| `TRON_AI_CENTS_PER_1K_TOKENS` | `1` | Spend estimate rate; `0` disables estimation |
| `TRON_AI_REQUEST_TIMEOUT_SECONDS` | `90` | Provider request timeout |
| `TRON_AI_ULTRA_ENABLED` | `true` | Ultra mode availability |

Seeded pools (measured ordering; owner-editable via admin):

| Pool | Position | Provider | Model |
| --- | --- | --- | --- |
| QUICK | 0 | CEREBRAS | `gpt-oss-120b` |
| QUICK | 1 | GROQ | `openai/gpt-oss-20b` |
| QUICK | 2 | COHERE | `command-r7b-12-2024` |
| QUICK | 3 | GEMINI | `gemini-flash-lite-latest` |
| BALANCED | 0 | GROQ | `openai/gpt-oss-120b` |
| BALANCED | 1 | OPENROUTER | `meta-llama/llama-3.3-70b-instruct` |
| BALANCED | 2 | COHERE | `command-a-03-2025` |
| BALANCED | 3 | GEMINI | `gemini-3-flash-preview` |
| DEEP | 0 | OPENROUTER | `deepseek/deepseek-chat-v3.1` |
| DEEP | 1 | GEMINI | `gemini-3-flash-preview` |
| DEEP | 2 | COHERE | `command-a-03-2025` |
| DEEP | 3 | CEREBRAS | `gpt-oss-120b` |

Difficulty mapping: FRIENDLY → QUICK, PROFESSIONAL → BALANCED, BOSS_BATTLE → DEEP.

## 3. Credential slots and rotation (no code change)

Slots live in `ai_credential_slots`. Sources:

| Source | Stored | Rotation |
| --- | --- | --- |
| `ENCRYPTED` | AES-GCM ciphertext | Requires `TRON_AI_SECRET_MASTER_KEY`; rotate via admin endpoint |
| `ENV` | Variable name | Change the variable and restart (`POST .../secret` re-reads it) |
| `PROPERTY` | Spring property name | Change the environment value and restart |

Seeded aliases: `GROQ_PRIMARY`, `OPENROUTER_1`, `OPENROUTER_2`, `MISTRAL_PRIMARY`,
`CLOUDFLARE_PRIMARY`, `GEMINI_1` … `GEMINI_4`, `CEREBRAS_PRIMARY`, `COHERE_PRIMARY`.
Bootstrap seeds only providers that have no slot yet, so owner edits and rotations are preserved.

Admin API (ADMIN to read, OWNER to write):

```
GET    /api/v1/admin/ai/pools
GET    /api/v1/admin/ai/pools/{pool}/diagnose
POST   /api/v1/admin/ai/pools/{pool}/entries
PATCH  /api/v1/admin/ai/pools/entries/{id}
POST   /api/v1/admin/ai/pools/{pool}/reorder
GET    /api/v1/admin/ai/credentials
POST   /api/v1/admin/ai/credentials
POST   /api/v1/admin/ai/credentials/{id}/secret
PATCH  /api/v1/admin/ai/credentials/{id}/enabled
```

Secrets are write-only in the API; responses expose only `****last4`. There is no endpoint that
returns a stored secret.

## 4. Quotas and abuse limits

| Variable | Default | Notes |
| --- | --- | --- |
| `TRON_USAGE_INTERVIEW_DAILY_LIMIT` | `3` | Used to seed the policy row; database value wins afterwards |
| `TRON_USAGE_GUEST_CHAT_LIMIT` | `5` | Guest free messages |
| `TRON_USAGE_REGISTERED_CHAT_DAILY_LIMIT` | `0` | `0` = unlimited |
| `TRON_USAGE_QUOTA_TIMEZONE` | `Asia/Tokyo` | Day boundary |
| `TRON_INTERVIEW_RATE_LIMIT_PER_MINUTE` | `60` | Per authenticated user |
| `TRON_INTERVIEW_STARTS_PER_MINUTE` | `10` | Per authenticated user |

Changing the policy row at runtime: `PATCH /api/v1/admin/usage/policy` (ADMIN).

## 5. Voice, PDF and supporting services

| Variable | Default | Notes |
| --- | --- | --- |
| `STT_BASE_URL` | `http://127.0.0.1:8091` | Local STT; Groq Whisper is the cloud path |
| `STT_GROQ_ENABLED` | `true` | Groq Whisper |
| `STT_GROQ_MODEL` | `whisper-large-v3-turbo` | Verified live |
| `TTS_GEMINI_ENABLED` | `false` | **Must be `true`** for Japanese/English server TTS |
| `TTS_GEMINI_MODEL` / `TTS_GEMINI_VOICE` | `gemini-3.8-flash-lite-tts` / `Algenib` | Verified live |
| `VOICEVOX_BASE_URL` | `http://127.0.0.1:50021` | Optional local Japanese fallback |
| `TRON_PDF_ENGINE` | `gotenberg` | PDF reports |
| `GOTENBERG_URL` | `http://localhost:3000` | Private network only |
| `RABBITMQ_LISTENER_ENABLED` | `false` | Queue listener off unless used |
| `TRON_RABBITMQ_ENABLED` | `true` | Set `false` in production compose if unused |

## 6. Operational hardening (release conditions)

| Setting | Required value | Why |
| --- | --- | --- |
| `SPRINGDOC_API_DOCS_ENABLED` | `false` | Do not publish the API schema |
| `SPRINGDOC_SWAGGER_UI_ENABLED` | `false` | Do not publish Swagger UI |
| `MANAGEMENT_HEALTH_SHOW_DETAILS` | `never` | `/actuator/health` is public and currently detailed |
| `JAVA_OPTS` | `-Xms256m -Xmx768m -XX:+UseG1GC -XX:+ExitOnOutOfMemoryError` | Matches the release image |
| Reverse proxy | request rate limit | The in-app limiter is per instance |

## 7. Build and release facts

- JDK 21; `./mvnw -B clean package` produces the jar; Flyway runs at startup.
- Hibernate is `ddl-auto=validate`; the schema is owned by Flyway only.
- Frontend builds with `VITE_CORE_API_URL=""` so the SPA calls the same origin.
- CI (`ci.yml`) builds frontend, runs backend tests, packages, builds the Docker image, and runs
  disposable MySQL/Gotenberg smoke tests.
- `backend-production.yml` publishes an attested image and deploys only from protected `main`
  with `TRON_BACKEND_CD_ENABLED=true`; `deploy-production.yml` is intentionally retired.
- No deployment was performed by this mission.
