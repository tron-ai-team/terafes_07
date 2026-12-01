# Production Verification

## Status

**NOT PERFORMED.** No deployment occurred in this mission, so no production check was
run. The live site and API remain on their previous revision.

## Checks still required after a successful deployment

| Check | Status |
|---|---|
| https://tronai.tech availability | pending |
| https://api.tronai.tech readiness and health | pending |
| Registration and login | pending |
| Google OAuth configuration | pending |
| Quick / Balanced / Deep chat modes with real AI replies | pending |
| Provider failover | pending |
| Interview Practice — Friendly / Professional / Boss Battle | pending |
| English and Japanese interview turns | pending |
| AI scoring and feedback | pending |
| Daily interview quota (3 per user per day) | pending |
| Interview history, resume, delete | pending |
| PDF report generation | pending |
| Microphone permission over HTTPS | pending |
| STT and TTS endpoints | pending |
| Mobile responsive layout | pending |
| Browser console clean | pending |
| No unexpected 401/403/404/500 in normal flows | pending |

## What can be asserted today (local only)

- The frontend production bundle builds and all frontend contract scripts pass.
- The backend compiles on JDK 21 and its full hermetic test suite reports
  0 test failures.
- Chat requests carrying `QUICK`, `BALANCED` or `DEEP` resolve to the matching pool
  (`AiPoolPublicAliasTest`), and interview difficulty still maps onto the same pools
  (`InterviewDifficultyModeTest`, `InterviewEndpointTest`).
- `application-prod.yml` disables Springdoc and pins health details to `never`.

These are local results, not production evidence.
