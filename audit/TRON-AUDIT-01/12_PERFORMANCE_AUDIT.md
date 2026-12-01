# 12 — Performance Audit

**Evidence base:** production build output (measured), source inspection (static), two read-only production probes. No load test was run.

---

## 1. Frontend bundle (measured)

`npm run build` (Vite 8.3.4, 2,971 modules):

| Asset | Raw | Gzip | Notes |
|---|---:|---:|---|
| `dist/assets/index-*.js` | **1,383.69 kB** | **386.14 kB** | Single chunk; Vite warns > 500 kB |
| `dist/assets/index-*.css` | 135.42 kB | 20.15 kB | Tailwind output |
| `dist/index.html` | 1.44 kB | 0.77 kB | — |

**Findings**
- **PERF-01 (P2):** zero route-level code splitting. Landing, chat, CV builder, three.js hero, recharts and 10 unreachable pages all load in the first chunk.
- **PERF-02 (P2):** dead UI is shipped: 10 unreachable pages plus `demoCareerResults`, mock agent fixtures, and the full CV builder.
- **PERF-03 (P3):** `three`, `framer-motion`, `recharts` are eager dependencies; the landing hero alone pulls 3D code needed only above the fold.
- **PERF-04 (P3):** no preconnect/dns-prefetch to the API host in `index.html` (cross-origin API `api.tronai.tech` in the Vercel path).

**Quick wins (not implemented):** `React.lazy` per route, split `three`/`recharts` behind dynamic import, drop unreachable pages from the route table (or lazy-load), set `manualChunks`.

---

## 2. Backend hot paths (static analysis)

| Path | Cost profile |
|---|---|
| `POST /api/v1/chat` | One LLM call; 60 s client timeout, 180 s Ollama timeout; full history sent per request |
| `POST /api/v1/voice/turn` | STT + LLM + TTS sequentially; latency reported per stage |
| `POST /api/v1/interviews/{id}/voice-answer` | STT + engine + TTS in one request; TTS failures swallowed |
| `POST /api/v1/interviews/start` | Question generation; may call AI synchronously |
| `POST /career/cv-builder/drafts/{id}/export` | POI + Gotenberg; 120 s read timeout |
| `POST /career/jobs/search` | Outbound scraping (Mynavi/CareerMap) with 250 ms delay/fetch, max 40 fetches → up to ~10 s + parsing |
| `POST /career/company-analyses` | Tavily/Firecrawl + AI synthesis |

**Findings**
- **PERF-05:** the two multipart voice endpoints do three network round-trips inline with no async job/queue; a slow TTS blocks the HTTP response. No timeout budget is enforced across stages (each stage has its own).
- **PERF-06:** chat sends the entire message list each turn; no token budgeting on the client (server trims only for search context).
- **PERF-07:** `OLLAMA_NUM_CTX=4096` caps context, trading quality for memory — appropriate for a 1070/4060 but should be explicit in product copy.
- **PERF-08:** no HTTP caching for read-only catalogue endpoints (`/ai/models`, `/ai/profiles`, CV templates), which the SPA re-fetches on mount.

---

## 3. Database performance

- 48 indexes for 51 tables; user-scoped FKs are indexed (`chat_sessions(user_id)`, `interview_sessions(user_id)`, `cv_documents(user_id)`).
- Message tables index `session_id` but not `(session_id, created_at)`, so long transcripts incur a filesort.
- Large `LONGTEXT` JSON columns (`engine_state_json`) are read/written on every interview turn; acceptable at beta volume, risky with concurrent sessions.
- No pagination found on `/api/v1/interviews`, `/api/v1/cv`, `/api/v1/chat/sessions` — all return full lists.
- **PERF-09 (P3):** unbounded list endpoints will degrade as history grows.

---

## 4. Production probes (read-only, 2026-11-29)

| Endpoint | Result | Interpretation |
|---|---|---|
| `GET https://api.tronai.tech/health/ready` | **200**, `{"database":"reachable","status":"ready","storage":"reachable"}` in 0.21 s | API, MySQL and storage are live |
| `GET https://api.tronai.tech/health` | first attempt **timed out at 12 s**; retry returned **200 after 14.30 s** with `status:"degraded"` | Detailed health does live provider probes and is very slow |
| `GET https://tronai.tech/` | **308** redirect (`text/plain`) → `https://www.tronai.tech/` **200 text/html** in 0.32 s | Canonical redirect to `www`; site reachable |
| `GET https://www.tronai.tech/` | **200 text/html** | Frontend is live |

**Observed `/health` payload (redacted to status fields only):**
```
status=degraded, service=tron-ai-spring, database=reachable, ollama=unreachable,
stt=reachable, tts=unreachable, storage=reachable, queue=unreachable,
cloudAi=disabled,
aiProfiles={FAST:unavailable, QUALITY:unavailable, SMART:unavailable,
            CLOUD:unavailable, ULTRA:unavailable, AUTO:unavailable}
```

**PERF-10 / OPS-01 (P0):** At audit time the **production API reports every AI profile unavailable** while `database`, `stt` and `storage` are reachable. `ollama`, `tts`, `queue` are unreachable and `cloudAi` is disabled. If the health computation is accurate, **no AI feature can be served in production**, even though the SPA is live and `/health/ready` returns 200. This must be confirmed by an operator and, if real, is the top production incident.

**PERF-11 (P1):** `/health` performs live outbound probes and takes ~14 s, exceeding a 12 s client timeout. `deploy/scripts/healthcheck.sh` (source) probes health during release; if it uses `/health` with a short timeout, deploy gating is either slow or unreliable. `/health/ready` (0.21 s) is the correct liveness/readiness signal.

> Caveat: one external probe cannot fully distinguish server state from edge behaviour, and health endpoints may report conservatively. The payload above is verbatim server output, so the AI-unavailable state is the server's own claim — still to be confirmed operationally.

---

## 5. Frontend runtime considerations

- `AppContext` re-renders every consumer on any change (chat stream, toasts, language, AI mode). During voice/interview updates this can cause layout-wide re-renders.
- Waveform/VAD uses `AudioContext` + `requestAnimationFrame`-style loops; cleanup exists on unmount (`audioContextRef.current.close()`), reducing leak risk.
- Images: 141 tracked PNGs; landing assets (`hero.png`, `tron-bg.jpg`, video files) are large. No responsive `srcset` or modern formats in code; `public/videos/tron-ai-hero.mp4` and `tron-robot.webm` ship unoptimised.

---

## 6. Performance priorities

| Priority | Item |
|---|---|
| P0 | Confirm why production reports all AI profiles unavailable and restore AI routing |
| P1 | Fix `/health` latency (14 s) and align the deploy gate on `/health/ready` |
| P2 | Route-level code splitting; remove or lazy-load dead pages |
| P2 | Add pagination to list endpoints |
| P3 | Cache catalogue endpoints; add HTTP caching headers |
| P3 | Split vendor chunks (three/recharts) |
| P3 | Composite message indexes if history grows |
