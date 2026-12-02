# UI audit

The baseline was main at `50729e0cc6f0ddcee50491808d2447e0b6d8cd2c`, PR #38. Vercel associated the production alias with that commit. GitHub recorded the matching backend deployment as successful and the health endpoint returned `UP`.

| Area | Baseline finding |
| --- | --- |
| App shell | Bright chamber art competed with thin text and translucent surfaces. The header and sidebar repeated product navigation. The account row showed a default JLPT level. |
| Chat | A fabricated welcome exchange obscured the empty state. New conversations showed four promotional prompts. Sending could use a stale pool, and the session list never loaded message details. |
| Selectors | Chat and the header used separate popup layouts. Voice could change a pool locally. Settings still rendered legacy model cards and browser-only audio controls. |
| Interview | The dashboard showed a decorative hero, a CV promotion and a generic composer. Usage lived on the setup page. Results exposed a legacy model name. |
| Support and account | Help used obsolete difficulty labels. The landing page and candidate profile mixed English and Japanese labels and the candidate profile clipped on narrow screens. |
| Standalone Voice | Main controls worked. The sidebar showed a microphone readiness claim unrelated to the browser permission state. |

The audit covered public landing and auth routes, the authenticated Chat, Voice, Interview, CV and profile flows, and shared Help and About surfaces. Baseline captures used a detached PR #38 worktree and synthetic account fixtures. Legacy device routes, admin tools, provider identifiers and compatibility mappings remain subject to their existing route access and operational contracts.

The white-first recovery compared PR #38's light visual reference with production PR #39 and the recovered PR #40 branch. A clean Chromium session with a dark OS rendered the chat shell as `#0C1727` and the picker as `#1A2B41` on desktop and mobile. Both the initial HTML and React resolved an unset preference as System. The captured routes rendered normally, and the unwanted colors reproduced without a browser exception.
