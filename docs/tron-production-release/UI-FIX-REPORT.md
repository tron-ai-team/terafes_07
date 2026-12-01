# AI Model Selector — UI Fix Report

## Problem

The legacy selector rendered a translucent panel (`bg-white/98`, `backdrop-blur-2xl`)
that let page content show through, mixed `z-50` with surrounding glass layers, and
displayed legacy tiers plus provider/model/GPU names (`AUTO`, `FAST`, `SMART`,
`CLOUD`, `ULTRA`, "GTX 1070", "RTX 4060", `qwen3:8b`, `gemma3:12b`, Groq,
OpenRouter, Cloudflare, Mistral, Gemini, Ollama).

## Fix

| Requirement | Implementation |
|---|---|
| Opaque dropdown | `bg-white dark:bg-slate-900`, solid border, no backdrop filter on the panel |
| Contrast and readability | `text-slate-900` / `dark:text-slate-100`, `text-slate-600` secondary copy, 2px borders, solid accent chips |
| z-index / overlay | panel uses `z-[120]` and the trigger container sets `isolation: isolate` |
| No show-through | fully opaque surface + solid shadow (`shadow-2xl`) |
| Positioning and scrolling | `absolute` with `left-0`/`right-0` alignment, `max-w-[calc(100vw-1.5rem)]`, `max-h-[min(60vh,20rem)]`, `overflow-y-auto overscroll-contain` |
| Desktop and mobile | compact trigger, viewport-capped width, touch `touchstart` outside-click handling |
| Light and dark theme | explicit `dark:` variants for surface, border, text and hover |
| TRON design | rounded-2xl panels, TRON blue/cyan accents, `#008CFF` focus ring |

## Public options

Only three entries remain, in this order:

1. **Quick** — Fast everyday responses.
2. **Balanced** — Balanced intelligence and speed.
3. **Deep** — Advanced reasoning.

## Synchronization

`AppContext` owns `selectedAiPool` (persisted under `tron_selected_ai_pool`).
`GlobalAiModeSelector` (top navigation) and `AiProfileSelector` (chat composer) both
read and write that state. Legacy `tron_selected_ai_mode` values are normalized on
load (`FAST → QUICK`, `SMART/CLOUD/AUTO/QUALITY → BALANCED`, `ULTRA → DEEP`).

## Files changed

- `frontend/src/config/aiPools.ts` (new)
- `frontend/src/components/common/AiProfileSelector.tsx` (rewritten)
- `frontend/src/components/common/GlobalAiModeSelector.tsx` (rewritten)
- `frontend/src/components/settings/AdvancedAiSettingsModal.tsx` (legacy catalogue removed)
- `frontend/src/components/landing/AiModelsSection.tsx` (three experiences, no providers)
- `frontend/src/context/AppContext.tsx` (shared pool state, removal of internal model names)
- `frontend/src/pages/ChatModePage.tsx` (composer selector synced, model badge removed)
- `frontend/src/config/aiModes.ts` (pool names forwarded to the backend)
- `backend/.../ai/profile/AiProfile.java` (public aliases)
- `backend/.../ai/pool/AiPool.java` (`fromPublicName`, `fromProfile`)
- `backend/.../chat/ChatService.java` (pool routing)
- `backend/.../ai/gateway/AiGatewayController.java` (provider-free public descriptions)
- `backend/.../resources/application-prod.yml` (Springdoc and health details)

## Verification

`npm run build` passes (contracts + TypeScript + production bundle). The selector was
not visually inspected in a browser in this session; it must be checked on the live
site after deployment.
