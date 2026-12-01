# Production voice root cause

## Repository and deployment baseline

| Check | Verified result |
|---|---|
| Remote main and PR | Remote HEAD/main is `eee681527b207705adafdf724a38a1721a075839`. PR #37 merged on 1 December 2026 at 11:43:52 GMT. GitHub reports tree `90e70431faee020f45380d4ac49dc66fc8551c67`. [PR #37](https://github.com/tron-ai-team/terafes_07/pull/37) |
| Local | Work began on clean `feature/tron-next-upgrade` at `028b70462cf49b42837670e272070b04f0965b07`, matching its remote and the merge's second parent. Its tree is identical to the merge. Local tracking `origin/main` was stale at `b27abbd9`; local main was `07ede197`. Remote state was read without changing local refs. |
| Frontend | Vercel reports READY, production, main, exact merge SHA. Both frontend aliases are attached to `dpl_9dCJ4HU5cGvhnk5SrE1JCymLeeJj`. Public bundle `/assets/index-BidLGxgB.js` embeds `VITE_CORE_API_URL` and `VITE_LEGACY_API_URL` as `https://api.tronai.tech`. [Vercel deployment](https://vercel.com/tron-ai2/tron-ai/9dCJ4HU5cGvhnk5SrE1JCymLeeJj) |
| Backend | Actions deployment and GitHub environment status succeeded at the merge SHA. Deploy job reported digest `sha256:860c78bd1dd4f511b4f3272b820269747add4c56257a091312afacb4cf19314a`. Live Actuator is UP. Direct running image inspection was unavailable. [Backend deploy](https://github.com/tron-ai-team/terafes_07/actions/runs/46639284933) |
| CI | Run `46639285054` passed, with 521 Maven tests, 0 failures/errors and 9 skipped. Required pipeline checked build, package, Compose, migrations and health. [Main CI](https://github.com/tron-ai-team/terafes_07/actions/runs/46639285054) |

## HTTPS and public API probes

Read-only Windows HTTP probes on 1 December, around 12:11–12:14 GMT, used no session tokens, no audio and no production writes.

- Apex redirected to `https://www.tronai.tech` with 308. The canonical frontend served the Vercel SPA over HTTPS. Both hosts sent HSTS. No CSP or Permissions-Policy was observed on inspected frontend documents. There is no observed header-level microphone denial.
- API `GET /actuator/health` returned 200 with `UP`. A deterministic nonexistent clip returned the expected Spring 404 JSON. `GET /api/v1/interviews/quota` and `GET /demo/voice/speak` returned 401 without authentication. These read-only route checks establish edge/backend reachability and access rules. Neither creates or plays a clip.
- CORS preflights for voice turn and direct speech from `https://www.tronai.tech` returned 200 with exact allowed origin, credentials and authorization/content-type headers. The canonical frontend same-origin audio URL produced SPA HTML, which is expected with its rewrite. The deployed bundle explicitly uses the API host for clip resolution. `audio_url` matches the DTOs and current client. These checks give no evidence of a live URL spelling, CORS or API-origin regression in the primary flow.
- The broad `/health` alias probe timed out once. The documented Actuator endpoint was up. The 30-minute Vercel runtime log query for voice warnings/errors returned no groups. Browser playback errors and Spring provider errors are outside that Vercel log stream.

## Confirmed incident mechanisms

| Condition | Consequence established from released code |
|---|---|
| English Manual interview recording or Enter/Submit during an Auto recording | Requests `ja` on the wrong endpoint, then sends the transcript to the interview separately. V-01. |
| Standalone Manual completes or fails a turn | Returns to active/idle without a next-turn record button. V-02. |
| Browser recorder falls back to MP4/AAC | Frontend labels its bytes WAV. Local worker signature checking rejects the mismatch. V-03. |
| Server WAV exists but playback rejects | Standalone and returned interview clips have missing or silent recovery branches. A server-side WAV PASS can coincide with a silent browser. V-05. |
| Server returns no follow-up clip | Interview re-requests server synthesis and has no browser fallback. Gemini opt-in is absent from production templates and off by default. V-06, V-07. |

These conditions establish failure mechanisms for the released code. The owner's affected browser, exact failing request and provider sequence were unavailable. Gemini opt-in/credential drift is the strongest configuration lead. A stopped or misaddressed local worker, cloud egress or provider-account settings remain unverified. See V-21–V-23.

## Effective configuration and infrastructure

| Area | Source and runtime state |
|---|---|
| Injection | `deploy/compose.prod.yml:84–125` reads `/etc/tron-ai/tron-ai.env` and runs Spring with production settings. `backend-production.py:29,77–83,211–254` uses the existing host file and installs the image revision. Its deploy checks do not verify speech flags. No copy of the installed env was used. |
| Public URLs | Deployed Vite core/legacy origin verified as `https://api.tronai.tech`. `TRON_PUBLIC_API_URL`, `TRON_FRONTEND_URL` and `CORS_ALLOWED_ORIGINS` are production bindings. Effective CORS permits `www`. Host env values for the other settings remain NOT VERIFIED. Relative audio references resolve using the frontend's core URL. |
| STT | `STT_BASE_URL` blank in prod by default, `STT_GROQ_ENABLED=true`, `STT_GROQ_MODEL=whisper-large-v3-turbo`, `STT_PREFER_LOCAL=true`. Loopback in the base/local profile reaches the wrong namespace if copied into a bridge-network backend for a host worker. A loopback mistake was not observed in the running deployment. |
| TTS | `TTS_GEMINI_ENABLED=false` by default, `TTS_GEMINI_MODEL=gemini-3.8-flash-lite-tts`, `TTS_GEMINI_VOICE=Algenib`. Its opt-in is missing from the deploy/runtime templates. `VOICEVOX_BASE_URL` and `MULTILINGUAL_TTS_BASE_URL` are blank by default in prod. Effective flag, model/voice override, fallbacks and outbound access are NOT VERIFIED. |
| Credentials | Production `GROQ_API_KEY`, `GEMINI_API_KEY`, `GEMINI_API_KEY_1`, `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`, `GEMINI_API_KEY_4` and `ELEVENLABS_API_KEY` are each **NOT VERIFIED**. TTS binds the plain key or slot 1. The gateway accepts additional Gemini slots. Historical provider success establishes configured access in the local test process at that time only. |
| Tunnel and proxy | Cloudflare is the live API edge. The checked-in Ubuntu tunnel/proxy examples route to the loopback-published backend and use a 15 MB body cap with 180-second Nginx send/read timeouts. Spring sets 10 MB per multipart file and 15 MB per request. Active Cloudflare rules, body limits and long multipart/timeout behaviour are NOT VERIFIED. |
| Auth and audio | Voice upload, direct speech and interview APIs use bearer auth plus a cookie-backed refresh via `httpClient.ts`. CORS credentials preflight passed. The actual authenticated cookie lifecycle, refresh during audio upload and WAV playback over the edge are BLOCKED in this audit. Clip bytes live in Spring process memory. No audio-specific persistent volume is used. |
| Runtime discrimination | Backend journal and application log (default `/var/log/tron-ai/application.log`), effective env, provider egress, successful clip retrieval and real device audio are BLOCKED without read-only operator telemetry and an authorized browser test. Deployment SSH is a restricted release command with no diagnostic shell. |

## Local-to-production difference

The previous runs used authenticated direct HTTP on `127.0.0.1:8080`. They uploaded generated WAV under the right filename to the dedicated interview voice endpoint and retrieved WAV bytes. Local Gemini TTS was operational, which requires enablement and effective credential in this release lineage. This audit did not recover the exact launch environment. Production deployment reused the existing host env, and its health/CI gate can succeed without working audio. See the [test coverage audit](07-TEST-COVERAGE-GAPS.md) and [deployment runbook](../../deploy/BACKEND_PRODUCTION_CD.md).
