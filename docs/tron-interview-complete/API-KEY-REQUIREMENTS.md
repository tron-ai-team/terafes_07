# API Key Requirements — Interview Practice

No credentials were added to the repository. The owner will supply **temporary** credentials
for real integration testing after LV-08; they must be replaced before production.

## Credential slots (replaceable without code changes)

Configured through `AiPoolBootstrap` / `AiCredentialService`:

| Provider | Property slot (config file or env) | Used by pool |
|---|---|---|
| Groq | `tron.ai.groq-api-key` / `GROQ_API_KEY` | QUICK, BALANCED |
| Cloudflare Workers AI | `tron.ai.cloudflare-api-key` (+ account id) | QUICK |
| OpenRouter | `tron.ai.openrouter-api-key` / `OPENROUTER_API_KEY` | BALANCED, DEEP |
| Mistral | `tron.ai.mistral-api-key` / `MISTRAL_API_KEY` | BALANCED, DEEP |
| Gemini | `tron.ai.gemini-api-key` / `GEMINI_API_KEY` | DEEP |

Slots also support:

- multiple entries per provider (add/replace/disable/reorder via the admin API),
- `ENV` sources,
- `ENCRYPTED` sources protected by `TRON_AI_SECRET_MASTER_KEY` (base64 32-byte AES key).

## Interview routing

| Difficulty | Pool | First-choice providers (seeded) |
|---|---|---|
| FRIENDLY | QUICK | Groq fast, Cloudflare fast |
| PROFESSIONAL | BALANCED | Groq smart, OpenRouter smart, Mistral smart |
| BOSS_BATTLE | DEEP | OpenRouter ultra, Mistral ultra, Gemini ultra |

Failover walks the pool's ordered entries; exhausted entries fall through to the next.
If no credential is present, the interview still runs with the transparent heuristic engine
(`aiUnavailable=true`) and labels the turn honestly.

## Configuration (no secrets)

```properties
tron.interview.max-questions=15
tron.interview.default-questions=5
tron.interview.max-duration-minutes=45
tron.interview.max-answer-chars=4000
tron.usage.interview-daily-limit=3
tron.usage.quota-timezone=Asia/Tokyo
```

## Rules

- Never commit keys or paste them into chat.
- Use an untracked `.env` / secret store; `.env.example` only lists names.
- Temporary test keys must be rotated/replaced before production.
