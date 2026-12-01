# Mission 01 — AI Foundation

**Status:** PARTIAL (credential foundation + bounded failover implemented; live smoke BLOCKED)
**Branch:** `feature/tron-next-upgrade`, working tree from `07ede197`
**Depends on:** Mission 00 (baseline verified)

## What changed

| File | Change |
|---|---|
| `ai/pool/AiCredentialCipher.java` | AES-256-GCM secret encryption; master key only from `TRON_AI_SECRET_MASTER_KEY` |
| `ai/pool/AiCredentialService.java` | Resolves PROPERTY / ENV / ENCRYPTED slots; masked views; invalid-marking |
| `ai/pool/AiCredentialSlotEntity.java` | New table `ai_credential_slots` (V23) |
| `ai/pool/AiPoolBootstrap.java` | Seeds placeholder slots once (no fake keys) |
| `gateway/provider/GroqGatewayProvider.java` | Key from managed slots, property fallback |
| `gateway/provider/MistralGatewayProvider.java` | Same |
| `gateway/provider/OpenRouterGatewayProvider.java` | Multi-key list from managed slots, rotation preserved |
| `gateway/provider/GeminiGatewayProvider.java` | Multi-key list from managed slots, rotation preserved |
| `gateway/provider/CloudflareWorkersAiProvider.java` | Token from managed slots, account id still config |

## Behaviour

- A provider is configured only when a slot resolves to a non-blank secret.
- Auth failures (401/403) mark the slot `INVALID` and cool the entry down for 10 minutes; the key is never retried in a loop.
- Rate limits cool the entry down; `Retry-After` is not yet parsed (documented gap).
- Secrets never enter logs, responses or Git. Admin views expose `****last4` only.
- Encrypted-secret writes fail closed with HTTP 409 + `SECRET_STORAGE_UNAVAILABLE` when no master key is present.

## Tests

| Check | Result |
|---|---|
| `AiCredentialCipherTest` | 3/3 pass (roundtrip, fail-closed, tamper rejection) |
| `AiPoolExecutorTest` | 3/3 pass (failover, exhaustion, invalid credential) |
| `mvnw -B compile` | exit 0 |

## Acceptance gate

| Requirement | Result |
|---|---|
| Mocked adapter/error-path tests pass | PASS |
| No credentials exposed | PASS (code inspection + tests) |
| Missing credentials yield honest status | PASS (`MISSING` slot status, provider `DISABLED`) |
| Health endpoint bounded / independent of slow probes | **NOT DONE** — `/health` still probes providers serially (audit OPS-01) |
| Authorized live EN/JA smoke | **BLOCKED** — no local credentials supplied; no paid spend authorized |

## Blockers / next safe step

1. Wire cached provider health into `/health` (Mission 13/OPS-01).
2. Add `Retry-After` parsing in `OpenAiCompatibleClient` error mapping.
3. Live smoke after the owner provisions a development key through the admin API.
