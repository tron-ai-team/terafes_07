# Mission 03 — Future RTX / GTX Slots

**Status:** PARTIAL (preserved, not extended)
**Depends on:** Mission 02

## Current state (verified)

- `TRON_AI_RTX_SMART_MODE` and `TRON_AI_GTX_FAST_MODE` remain `false` by default and were not changed.
- `GatewayProviderId.OLLAMA` and `OLLAMA_GTX` adapters still exist and are untouched.
- Pool routing filters `OLLAMA_GTX` out while `gtxFastModeEnabled=false` (`AiPoolService.isProviderUsable`).
- No pool bootstrap entry references a GPU provider, so a fresh install routes cloud-only.
- Cloud pools are independent of both GPU flags.

## What was NOT done

- No dedicated "future slot" configuration object beyond the existing provider entries.
- **No test proving zero GPU calls while disabled.** Existing Ollama adapters may still be probed by the legacy `/health` path exactly as before this session. This is the audit's OPS-01 complaint, not a new regression.
- No enable control in the admin UI (provider-level flags only).
- No documentation of GTX/RTX onboarding beyond the audit.

## Guardrails respected

No Tailscale change, SSH, Ollama install, model download, GPU endpoint call or server development.

## Next safe step

Add an explicit `managed`/`future` flag on pool entries and assert with a mock that a disabled GPU entry performs zero outbound calls, then expose the flag in the admin API.
