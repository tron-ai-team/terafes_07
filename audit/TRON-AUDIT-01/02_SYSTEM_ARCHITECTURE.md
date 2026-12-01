# 02 — System Architecture Map

**Basis:** source code at `07ede197`. Diagrams separate **configured** architecture (what code/config declares) from **verified runtime** (what was actually executed during this audit).

---

## 1. Entire system architecture

```mermaid
graph TB
    subgraph Client
        B[Browser SPA<br/>React 19 + Vite + Tailwind]
        D[Desktop Agent<br/>JavaFX 21 + OpenCode<br/>Windows only]
    end

    subgraph Edge
        CF[Cloudflare Tunnel / DNS<br/>tronai.tech + api.tronai.tech]
        NG[Nginx<br/>TLS termination, SPA static]
        VC[Vercel<br/>SPA hosting + rewrites]
    end

    subgraph App
        BE[Spring Boot 4.1.1<br/>port 8080 / 18080]
        GOT[Gotenberg 8<br/>HTML to PDF]
        SX[SearXNG private<br/>search]
        STT[STT worker<br/>Python, port 8091]
        RMQ[(RabbitMQ<br/>optional)]
    end

    subgraph Data
        DB[(MySQL 8<br/>schema tron_ai)]
        MIN[(MinIO / local object store)]
    end

    subgraph AI
        GTX[GTX Ollama<br/>qwen3:8b]
        RTX[RTX Ollama<br/>qwen3.5:9b]
        CLOUD[Cloud providers<br/>Groq / OpenRouter / Mistral / Cloudflare / Gemini]
        TAV[Tavily / Firecrawl]
    end

    B -->|HTTPS| CF
    B -.->|alt deploy| VC
    CF --> NG
    NG --> BE
    NG --> B
    D -->|WSS + HTTPS pairing| CF
    BE --> DB
    BE --> MIN
    BE --> GOT
    BE --> SX
    BE --> STT
    BE -. optional .-> RMQ
    BE -->|Tailscale Serve HTTPS| GTX
    BE -->|Tailscale Serve HTTPS| RTX
    BE -->|HTTPS| CLOUD
    BE -->|HTTPS| TAV
```

**Configured vs verified:** every arrow above is declared in code/config. Only the browser→Spring path was exercised locally during this audit (build + static analysis); no AI provider, MySQL, Gotenberg, SearXNG or Tailscale endpoint was contacted.

---

## 2. Frontend architecture

```mermaid
graph TB
    M[main.tsx] --> A[App.tsx<br/>61 Route elements]
    A --> P[AppProvider / AppContext<br/>1059 LOC: auth, AI mode, chat, interview, i18n, toasts]
    A --> L[AppLayout<br/>Sidebar + TopBar]
    L --> G[RequireAuth<br/>route guard]
    G --> PG[32 page components]
    PG --> C[components/...<br/>landing, cvBuilder, agent, career, common]
    PG --> S[services]
    S --> HC[httpClient.ts<br/>in-memory JWT, single-flight refresh]
    S --> CC[careerCenterClient.ts]
    S --> CH[chatClient.ts]
    S --> CA[careerAgentClient.ts]
    S --> DA[desktopAgentClient.ts]
    S --> AR[agentRealtimeClient.ts<br/>SSE]
    HC --> API[(Spring API)]
    PG --> LOC[localStorage<br/>interview history, AI mode, language]
```

**Key structural facts**
- Routing is a single flat `App.tsx`; 8 feature areas are replaced by `FeatureUnavailablePage`, while their page components remain compiled into the bundle.
- All authenticated HTTP goes through `apiFetch`, which holds the access token **in memory only** and relies on an HttpOnly refresh cookie.
- `AppContext` is a god-object: 1,059 LOC combining auth, AI-mode state, chat sessions, interview config, i18n, toasts, backend health.

---

## 3. Backend architecture

```mermaid
graph TB
    subgraph Web
        SEC[SecurityFilterChain<br/>JwtAuthenticationFilter → controllers]
        CT[25 @RestController<br/>143 mappings]
    end
    subgraph Domain
        SVC[Services<br/>Chat, Interview, Voice, CvBuilder, Career, Interview, DesktopAgent, Admin]
        AI[AI Gateway<br/>AiModelRouter + providers]
        INT[Interview V2 engine + memory]
        DA[Desktop agent<br/>planner/orchestrator/policy/approval]
    end
    subgraph Persistence
        REPO[Spring Data repositories]
        FLY[Flyway V1..V22]
        MY[(MySQL)]
    end
    subgraph External
        OLL[Ollama GTX / RTX]
        CLD[Groq / OpenRouter / Mistral / Cloudflare / Gemini]
        GOT[Gotenberg]
        SX[SearXNG / Serper / Tavily / Firecrawl]
        S3[MinIO]
        MQ[RabbitMQ / storage queue]
    end

    SEC --> CT --> SVC
    SVC --> AI --> OLL
    AI --> CLD
    SVC --> INT
    SVC --> DA
    SVC --> REPO --> MY
    FLY --> MY
    SVC --> GOT
    SVC --> SX
    SVC --> S3
    SVC -.-> MQ
```

**Layering reality:** controller → service → repository is mostly respected, but several controllers contain business logic (e.g. `InterviewController.submitVoiceAnswer` performs STT, orchestration and TTS inline, 90+ lines), and `CvBuilderService` (1,045 LOC) mixes persistence, AI prompting, HTML rendering and document generation.

---

## 4. AI request routing

```mermaid
flowchart TD
    Q[Request with aiProfile / mode] --> R{AiModelRouter.resolveRoute}
    R -->|FAST| F{GTX enabled?}
    F -->|yes| F1[GTX Ollama only<br/>no fallback]
    F -->|no| F2{RTX smart mode on?}
    F2 -->|yes| F3[Unavailable error<br/>FAST stays offline]
    F2 -->|no| F4[Ollama → Groq → Cloudflare]

    R -->|SMART / QUALITY| S{RTX smart mode on?}
    S -->|yes| S1[RTX Ollama only]
    S -->|no| S2[Groq → OpenRouter → Mistral → Ollama]

    R -->|CLOUD| C[Groq → OpenRouter → Mistral → Cloudflare]
    R -->|ULTRA| U[Gemini → OpenRouter → Mistral<br/>quota-gated]
    R -->|AUTO| AU{feature}
    AU -->|CHAT| F
    AU -->|VOICE_REASONING / CV / RESEARCH| S
    AU -->|AGENTS| AU2[SMART if JSON or >800 chars else FAST]

    F1 --> P[GatewayProvider.generate]
    S1 --> P
    S2 --> P
    C --> P
    U --> P
    P --> OUT[Reply + provider/model metadata]
```

**Critical configured behaviour (`AiModelRouter.java`)**
- When `TRON_AI_RTX_SMART_MODE=true`, **SMART is locked to RTX Ollama and has no cloud fallback**; if RTX is down, SMART returns an explicit error.
- When `TRON_AI_GTX_FAST_MODE=true`, **FAST is locked to GTX Ollama**; if GTX is down, FAST errors.
- When RTX mode is on but GTX mode is off, **FAST is deliberately unavailable**.
- Default config (`application.yml`): `rtx-smart-mode-enabled=false`, `gtx-fast-mode-enabled=false`, `prefer-groq-for-smart=true`, `ultra-enabled=true`, `daily-ultra-credits=5`.
- Production profile (`application-prod.yml`) does **not** override the mode flags, so production routing defaults to cloud SMART/FAST unless environment variables set RTX/GTX.

---

## 5. Authentication flow

```mermaid
sequenceDiagram
    participant U as Browser
    participant SPA as React SPA
    participant API as Spring API
    participant DB as MySQL
    participant G as Google OAuth

    U->>SPA: open protected route
    SPA->>SPA: RequireAuth: isLoadingAuth
    SPA->>API: POST /api/v1/auth/refresh (HttpOnly cookie)
    alt cookie valid
        API->>DB: validate refresh token
        API-->>SPA: accessToken (15 min) + user
        SPA->>SPA: keep token in memory only
    else no cookie
        API-->>SPA: 401
        SPA-->>U: "Sign in required" card
    end
    U->>SPA: sign in (email/password)
    SPA->>API: POST /api/v1/auth/login
    API->>DB: verify BCrypt hash
    API-->>SPA: accessToken + Set-Cookie refresh
    U->>SPA: Google sign-in
    SPA->>API: /oauth2/authorization/google
    API->>G: redirect
    G-->>API: /login/oauth2/code/google
    API->>DB: upsert user + user_identities
    API-->>SPA: redirect to /auth/callback
    SPA->>API: POST /auth/refresh → session
```

**Verified in source:** JWT filter re-checks the user row on every request and rejects suspended/disabled accounts (`JwtAuthenticationFilter.java`); refresh tokens persisted in `refresh_tokens`; CSRF disabled (`SecurityConfig.java`); rate limiting absent.

---

## 6. Database relationships (logical)

```mermaid
erDiagram
    USERS ||--o{ REFRESH_TOKENS : owns
    USERS ||--o{ USER_IDENTITIES : links
    USERS ||--|| USER_SETTINGS : has
    USERS ||--o| CANDIDATE_PROFILES : has
    USERS ||--o{ CHAT_SESSIONS : owns
    CHAT_SESSIONS ||--o{ CHAT_MESSAGES : contains
    USERS ||--o{ INTERVIEW_SESSIONS : owns
    INTERVIEW_SESSIONS ||--o{ INTERVIEW_MESSAGES : contains
    INTERVIEW_SESSIONS ||--o| INTERVIEW_ANALYSIS : produces
    USERS ||--o{ CV_DOCUMENTS : uploads
    CV_DOCUMENTS ||--o| CV_PROFILES : parses_to
    USERS ||--o{ CV_BUILDER_DRAFTS : edits
    CV_BUILDER_DRAFTS ||--o{ CV_BUILDER_VERSIONS : versions
    CV_BUILDER_DRAFTS ||--o{ CV_AI_SUGGESTIONS : suggests
    CV_BUILDER_DRAFTS ||--o{ CV_GENERATED_DOCUMENTS : exports
    USERS ||--o{ COMPANY_ANALYSES : runs
    COMPANY_ANALYSES ||--o{ COMPANY_RESEARCH_SOURCES : cites
    COMPANY_ANALYSES ||--o{ COMPANY_CV_SUGGESTIONS : yields
    USERS ||--o{ CAREER_JOBS : scrapes
    CAREER_JOBS ||--o{ CAREER_JOB_SAVES : saved_as
    CAREER_JOBS ||--o{ JOB_APPLICATIONS : applies_to
    JOB_APPLICATIONS ||--o{ JOB_APPLICATION_STATUS_HISTORY : history
    USERS ||--o{ AGENT_RUNS : runs
    AGENT_RUNS ||--o{ AGENT_STEPS : traces
    AGENT_RUNS ||--o| AGENT_RESULTS : result
    USERS ||--o{ DESKTOP_DEVICES : pairs
    DESKTOP_DEVICES ||--o{ AGENT_TASKS : executes
    AGENT_TASKS ||--o{ AGENT_TASK_MESSAGES : messages
    AGENT_TASKS ||--o{ AGENT_TASK_STEPS : steps
    AGENT_TASKS ||--o{ AGENT_APPROVALS : approvals
    AGENT_TASKS ||--o{ AGENT_ACTION_EXECUTIONS : actions
    AGENT_TASKS ||--o{ AGENT_BROWSER_SESSIONS : browser
    AGENT_TASKS ||--o{ AGENT_FILE_CHANGES : diffs
    USERS ||--o{ AI_USAGE_EVENTS : consumes
    AI_USAGE_EVENTS ||--o{ AI_QUOTA_RESERVATIONS : reserves
    USERS ||--o{ VOICE_SESSIONS : speaks
    USERS ||--o{ SUPERVISOR_PLANS : plans
    SUPERVISOR_PLANS ||--o{ SUPERVISOR_MILESTONES : milestones
    SUPERVISOR_PLANS ||--o{ SUPERVISOR_EVENTS : events
```

Full column/FK/index detail is in doc 09. All user-owned tables carry `user_id`; repository methods use `findBy…UserId…` for isolation, with spot-checked exceptions noted in doc 10.

---

## 7. Production deployment flow

```mermaid
flowchart TD
    DEV[push to main] --> CI[ci.yml]
    CI --> D1[deployment recovery tests]
    CI --> D2[frontend build + contracts]
    CI --> D3[backend Maven tests]
    CI --> D4[secret heuristic + dependency review]
    CI --> D5[docker build + compose/MySQL/PDF smoke]

    MAIN[push main or manual release] --> BP[backend-production.yml]
    BP --> POL{protected main<br/>CD flag = false?}
    POL -->|connectivity| TS1[Tailscale OIDC + SSH probe]
    BP --> GATE{TRON_BACKEND_CD_ENABLED = true}
    GATE -->|no| STOP[no deployment]
    GATE -->|yes| RC[required-checks → ci.yml]
    RC --> VT[verify-target<br/>verify-backend-release-target.sh]
    VT --> PUB[publish image<br/>ghcr.io/.../tron-ai-backend:sha-SHA<br/>+ provenance attestation]
    PUB --> DEP[deploy job<br/>environment backend-production]
    DEP --> TS[Tailscale join tag:tron-backend-ci]
    TS --> SSH[pinned SSH forced-command]
    SSH --> RM[release-manager.py on Ubuntu]
    RM --> HC[healthcheck.sh]
    HC -->|fail| RB[rollback-release.sh]
    HC -->|pass| LIVE[live]

    LEG[deploy-production.yml] --> BLOCK[hard-fail: retired]
```

**Notes**
- `deploy-production.yml` is intentionally retired and always fails.
- Frontend is not part of the backend release; Vercel builds from `frontend/vercel.json` (SPA rewrite, immutable assets). CI's `VITE_CORE_API_URL=""` builds same-origin, while `config/api.ts` defaults production builds to `https://api.tronai.tech` when the variable is absent — **two different production behaviours depending on build environment** (see doc 15).
- Release gating depends on repo variable `TRON_BACKEND_CD_ENABLED`; with it unset the release workflow only performs connectivity checks.

---

## 8. Configured vs verified runtime

| Layer | Configured | Verified during this audit |
|---|---|---|
| Frontend build | `npm run build` = contracts + `tsc -b` + `vite build` | **Verified**: exit 0, 4 contract checks pass, 1,383.69 kB JS |
| Frontend dev server | Vite, port 5174 | Not started (no backend/database available) |
| Backend compile/tests | Maven, Java 21 | Attempted (see doc 14) |
| MySQL schema | Flyway V1–V22, `ddl-auto=validate` | **Not verified** — no MySQL server/daemon locally |
| AI providers (GTX/RTX/cloud) | Tailscale Serve + provider registry | **Not verified** — would require paid/private endpoints |
| Gotenberg PDF | Docker, localhost:3000 | **Not verified** — Docker daemon not running |
| SearXNG | private host, prod profile | **Not verified** |
| Desktop agent | JavaFX WSS client | **Not verified** — no Maven run/build |
| Deployment | GitHub Actions + Ubuntu controller | **Not verified live** — read-only source inspection only |

No claim in this audit should be read as "runtime verified" unless it appears in doc 14 with a command and exit code.
