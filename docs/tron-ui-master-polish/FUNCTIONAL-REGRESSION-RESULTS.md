# Functional regression results

| Check | Evidence |
| --- | --- |
| Frontend contracts | AI mode migration, return paths, core routes, Chat errors and voice contracts pass as part of the production build. |
| Backend | The local JDK 21 Maven suite reported 513 tests, zero failures, and three skips. A subsequent focused quota suite passed its six cases, including a new configured-timezone reset test. |
| Browser | The existing PR #38 voice suite covers Auto and Manual, EN and JA, retry/fallback, playback, and interview progression. The UI polish suite adds preferences, history hydration, message pool locking, quota exhaustion, app navigation and dialog focus. |
| Live dependencies | Auth, production provider responses, PDF generation, and device behaviour require evidence from their respective checks. Mocked journeys are browser regression coverage. |

Vite's baseline entry JavaScript measured 1,403.82 kB minified and 392.60 kB gzip. The first split build loaded about 141.45 kB gzip across the entry and its two preloads. The measurements describe build output. End-user rendering latency depends on route, cache, and network.
