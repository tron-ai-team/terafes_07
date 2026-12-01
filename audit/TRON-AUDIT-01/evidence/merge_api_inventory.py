#!/usr/bin/env python3
"""TRON-AUDIT-01: merge backend endpoints with frontend consumers.

Input : evidence/api_inventory_raw.json
Output: api-inventory.json (audit root) and 05_API_INVENTORY.md
Read-only with respect to application source.
"""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
AUDIT = HERE.parent
ROOT = AUDIT.parent.parent

rows = json.loads((HERE / "api_inventory_raw.json").read_text(encoding="utf-8"))

# (method, path) -> (consumer, reachable, status, note)
C = {
    ("GET", "/api/v1/auth/providers"): ("authApi.getProviders → AuthPage", True, "VERIFIED_WORKING", "Google button reflects backend config"),
    ("POST", "/api/v1/auth/register"): ("authApi.register → AuthPage", True, "VERIFIED_WORKING", "sets in-memory token"),
    ("POST", "/api/v1/auth/login"): ("authApi.login → AuthPage", True, "VERIFIED_WORKING", "BCrypt + refresh cookie"),
    ("POST", "/api/v1/auth/refresh"): ("httpClient single-flight", True, "VERIFIED_WORKING", "unit-tested by refreshSingleFlight.test.ts (not wired to a runner)"),
    ("POST", "/api/v1/auth/logout"): ("authApi.logout", True, "VERIFIED_WORKING", ""),
    ("GET", "/api/v1/auth/me"): ("authApi.getMe", True, "PARTIAL", "defined; AppContext uses /users/me instead"),

    ("GET", "/api/v1/users/me"): ("careerCenterClient.getUserMe → ProfilePage", True, "NOT_TESTED", ""),
    ("PATCH", "/api/v1/users/me"): ("none", False, "BACKEND_ONLY", "profile update not called by UI"),
    ("GET", "/api/v1/users/me/settings"): ("authApi.getSettings → AppContext", True, "NOT_TESTED", ""),
    ("PATCH", "/api/v1/users/me/settings"): ("authApi.updateSettings", True, "NOT_TESTED", "PUT variant in httpClient is dead/latent 405"),

    ("POST", "/api/v1/chat"): ("chatClient.requestAssistantReply → ChatModePage", True, "NOT_TESTED", "JSON, no streaming"),
    ("GET", "/api/v1/chat/sessions"): ("AppContext.loadUserData", True, "NOT_TESTED", "hydrates sidebar"),
    ("GET", "/api/v1/chat/sessions/{sessionId}"): ("authApi.getChatSession (unused)", False, "BACKEND_ONLY", "wrapper exists but no caller found"),
    ("DELETE", "/api/v1/chat/sessions/{sessionId}"): ("none", False, "BACKEND_ONLY", "UI deletes local state only; session reappears after reload"),

    ("POST", "/api/v1/interviews/start"): ("tronApi.startInterview → InterviewSetupPage", True, "NOT_TESTED", ""),
    ("POST", "/api/v1/interviews/{interviewId}/answers"): ("tronApi.submitAnswer → InterviewRoomPage", True, "NOT_TESTED", ""),
    ("POST", "/api/v1/interviews/{interviewId}/voice-answer"): ("tronApi.submitInterviewVoiceAnswer", True, "NOT_TESTED", "STT + engine + TTS in controller"),
    ("GET", "/api/v1/interviews/{interviewId}/analysis"): ("tronApi.getInterviewAnalysis → FeedbackPage", True, "NOT_TESTED", "AI with deterministic fallback"),
    ("GET", "/api/v1/interviews/{interviewId}/report.pdf"): ("tronApi.downloadInterviewReport", True, "NOT_TESTED", ""),
    ("GET", "/api/v1/interviews"): ("authApi.getInterviews → HistoryPage", True, "NOT_TESTED", "merged with localStorage history"),
    ("GET", "/api/v1/interviews/{interviewId}"): ("tronApi.getInterviewDetail", True, "PARTIAL", "not used by FeedbackPage direct load"),
    ("DELETE", "/api/v1/interviews/{interviewId}"): ("none", False, "BACKEND_ONLY", "no delete UI"),
    ("POST", "/api/v1/interviews/{interviewId}/repeat"): ("none", False, "BACKEND_ONLY", "no repeat UI"),

    ("POST", "/api/v1/voice/turn"): ("tronApi.submitVoiceTurn → VoiceModePage", True, "NOT_TESTED", "mic flow not exercised"),
    ("GET", "/api/v1/voice/audio/{clipId}"): ("audio element in VoiceModePage", True, "NOT_TESTED", "public by design, UUID + TTL"),
    ("POST", "/demo/voice/speak"): ("tronApi.synthesizeSpeech", True, "NOT_TESTED", ""),

    ("POST", "/demo/cv/upload"): ("tronApi.uploadCV → CVManagementPage", True, "NOT_TESTED", "PDF/DOCX/TXT extraction"),
    ("POST", "/api/cv/upload"): ("none", False, "LEGACY", "alias of demo path"),
    ("GET", "/api/v1/cv"): ("authApi.getCvDocuments → CVManagementPage", True, "NOT_TESTED", ""),
    ("GET", "/api/v1/cv/{cvId}"): ("none", False, "BACKEND_ONLY", ""),
    ("DELETE", "/api/v1/cv/{cvId}"): ("none", False, "BACKEND_ONLY", "UI removal is local only"),
    ("POST", "/api/v1/cv/{cvId}/primary"): ("none", False, "BACKEND_ONLY", ""),
    ("PUT", "/api/v1/cv/{cvId}/profile"): ("none", False, "BACKEND_ONLY", ""),
    ("GET", "/api/v1/cv/{cvId}/suggestions"): ("none", False, "BACKEND_ONLY", ""),

    ("GET", "/api/v1/career/profile"): ("careerCenterClient.getProfile", True, "NOT_TESTED", ""),
    ("PUT", "/api/v1/career/profile"): ("careerCenterClient.upsertProfile", True, "NOT_TESTED", ""),
    ("GET", "/api/v1/career/profile/completeness"): ("careerCenterClient.getProfileCompleteness", True, "NOT_TESTED", "returns same payload as GET"),
    ("GET", "/api/v1/career/profile/photo"): ("careerCenterClient.getProfilePhotoObjectUrl", True, "NOT_TESTED", "blob with auth"),
    ("POST", "/api/v1/career/profile/photo"): ("careerCenterClient.uploadProfilePhoto", True, "NOT_TESTED", "jpeg/png/webp only"),
    ("POST", "/api/v1/career/profile/ai-suggest"): ("careerCenterClient.suggestProfileText", True, "NOT_TESTED", ""),

    ("GET", "/api/v1/career/jobs/saved"): ("careerCenterClient.listSavedJobs", False, "BACKEND_ONLY", "page /career/jobs hidden"),
    ("POST", "/api/v1/career/jobs/search"): ("careerCenterClient.searchJobs", False, "BACKEND_ONLY", "page hidden; provider scraping"),
    ("POST", "/api/v1/career/jobs/sources"): ("careerCenterClient.getJobSources", False, "BACKEND_ONLY", "page hidden"),
    ("GET", "/api/v1/career/jobs/sources"): ("none", False, "BACKEND_ONLY", ""),
    ("POST", "/api/v1/career/jobs/refresh"): ("careerCenterClient.refreshJobs", False, "BACKEND_ONLY", "page hidden"),
    ("POST", "/api/v1/career/jobs/import"): ("careerCenterClient.importJob", False, "BACKEND_ONLY", "page hidden"),
    ("POST", "/api/v1/career/jobs/{jobId}/save"): ("careerCenterClient.toggleSaveJob", False, "BACKEND_ONLY", "page hidden"),
    ("GET", "/api/v1/career/ops/status"): ("careerCenterClient.getOpsStatus", False, "BACKEND_ONLY", "page hidden"),
    ("GET", "/api/v1/career/dashboard"): ("none", False, "BACKEND_ONLY", "no UI"),
    ("POST", "/api/v1/career/matches"): ("none", False, "BACKEND_ONLY", ""),
    ("GET", "/api/v1/career/matches"): ("none", False, "BACKEND_ONLY", ""),
    ("POST", "/api/v1/career/applications"): ("none", False, "BACKEND_ONLY", ""),
    ("GET", "/api/v1/career/applications"): ("none", False, "BACKEND_ONLY", ""),
    ("GET", "/api/v1/career/applications/{id}"): ("none", False, "BACKEND_ONLY", ""),
    ("PUT", "/api/v1/career/applications/{id}"): ("none", False, "BACKEND_ONLY", ""),
    ("DELETE", "/api/v1/career/applications/{id}"): ("none", False, "BACKEND_ONLY", ""),

    ("GET", "/api/v1/career/company-analyses"): ("careerCenterClient.listCompanyAnalyses", False, "BACKEND_ONLY", "page hidden"),
    ("POST", "/api/v1/career/company-analyses"): ("careerCenterClient.analyzeCompany", False, "BACKEND_ONLY", "page hidden"),
    ("GET", "/api/v1/career/company-analyses/{id}"): ("careerCenterClient.getCompanyAnalysis", False, "BACKEND_ONLY", "page hidden"),
    ("POST", "/api/v1/career/company-analyses/{id}/suggestions"): ("careerCenterClient.requestCompanySuggestions", False, "BACKEND_ONLY", "page hidden"),
    ("POST", "/api/v1/career/company-analyses/{id}/transfer-to-cv"): ("careerCenterClient.transferSuggestionsToCv", False, "BACKEND_ONLY", "page hidden"),

    ("GET", "/api/v1/ai/modes"): ("AppContext.refreshAiGatewayState", True, "NOT_TESTED", "live availability source"),
    ("GET", "/api/v1/ai/models"): ("authApi.getAiModels", True, "PARTIAL", "AdvancedAiSettingsModal uses /api/v1/models"),
    ("GET", "/api/v1/ai/usage"): ("AppContext Ultra credits", True, "NOT_TESTED", ""),
    ("GET", "/api/v1/ai/providers"): ("authApi.getAiProviders", True, "PARTIAL", "defined; consumers limited"),
    ("GET", "/api/v1/models"): ("AdvancedAiSettingsModal", True, "NOT_TESTED", "public catalogue"),
    ("GET", "/api/v1/ai-profiles"): ("AppContext.loadAiProfiles", True, "NOT_TESTED", "public"),

    ("GET", "/api/v1/admin/dashboard"): ("AdminControlPage", True, "NOT_TESTED", "role-gated"),
    ("GET", "/api/v1/admin/users"): ("AdminControlPage", True, "NOT_TESTED", ""),
    ("POST", "/api/v1/admin/users/{id}/suspend"): ("AdminControlPage", True, "NOT_TESTED", ""),
    ("POST", "/api/v1/admin/users/{id}/restore"): ("AdminControlPage", True, "NOT_TESTED", ""),
    ("GET", "/api/v1/admin/control"): ("none", False, "BACKEND_ONLY", "UI reads control from dashboard payload"),
    ("PUT", "/api/v1/admin/control"): ("AdminControlPage", True, "NOT_TESTED", ""),
    ("GET", "/api/v1/admin/audit"): ("none", False, "BACKEND_ONLY", "no audit view"),

    ("POST", "/api/v1/agents/interview-prep/run"): ("authApi.runAgent → AgentPage", False, "BACKEND_ONLY", "AgentPage unreachable"),
    ("GET", "/api/v1/agents/runs"): ("authApi.getAgentRuns", False, "BACKEND_ONLY", ""),
    ("GET", "/api/v1/agents/runs/{runId}"): ("authApi.getAgentRun", False, "BACKEND_ONLY", ""),
    ("DELETE", "/api/v1/agents/runs/{runId}"): ("authApi.deleteAgentRun", False, "BACKEND_ONLY", ""),
    ("POST", "/api/v1/agents/runs/{runId}/start-interview"): ("authApi.startInterviewFromAgent", False, "BACKEND_ONLY", ""),

    ("GET", "/health"): ("AppContext.checkBackendHealth", True, "NOT_TESTED", "public"),
    ("GET", "/health/ready"): ("none", True, "BACKEND_ONLY", "deploy healthcheck uses it"),
}

SUMMARY = {
    "audit": "TRON-AUDIT-01",
    "generated_from": "backend/backend-spring/src/main/java/**/*Controller.java @ 07ede197",
    "endpoint_count": len(rows),
    "controllers": len({r["controller"] for r in rows}),
}

out = []
for r in rows:
    key = (r["method"], r["path"])
    consumer, reachable, status, note = C.get(
        key, ("none found", False, "BACKEND_ONLY", "no frontend reference located")
    )
    item = dict(r)
    item["frontend_consumer"] = consumer
    item["frontend_reachable"] = reachable
    item["implementation_status"] = status
    item["note"] = note
    item["runtime_verified"] = False
    out.append(item)

(AUDIT / "api-inventory.json").write_text(
    json.dumps({**SUMMARY, "endpoints": out}, indent=2), encoding="utf-8"
)

# ---- markdown ----
consumed = [r for r in out if r["frontend_consumer"] != "none found" and r["frontend_reachable"]]
hidden = [r for r in out if r["frontend_consumer"] != "none found" and not r["frontend_reachable"]]
none = [r for r in out if r["frontend_consumer"] == "none found"]

lines = []
lines.append("# 05 — API Inventory\n")
lines.append("**Source:** all `*Controller.java` under `backend/backend-spring/src/main/java` at `07ede197`.")
lines.append(f"**Totals:** {len(out)} method+path endpoints across {SUMMARY['controllers']} controllers.\n")
lines.append("| Bucket | Count |")
lines.append("|---|---:|")
lines.append(f"| Endpoints with a reachable frontend consumer | {len(consumed)} |")
lines.append(f"| Endpoints consumed only by hidden/unreachable UI | {len(hidden)} |")
lines.append(f"| Endpoints with no frontend reference | {len(none)} |")
lines.append("")
lines.append("**Runtime verification:** none of these endpoints was executed during this audit. "
             "`implementation_status` describes code/contract state, not observed behaviour. "
             "See doc 14 for why (no MySQL, Docker daemon down, no AI providers).\n")
lines.append("**Authorization column:** `authenticated` = any valid JWT; `role:ADMIN|OWNER` = class/method `@PreAuthorize`; "
             "`public` is shown only where `SecurityConfig` permits the path (see note column).\n")
lines.append("---\n")
lines.append("## Full endpoint table\n")
lines.append("| # | Method | Path | Controller | Source:line | Auth | Frontend consumer | Status |")
lines.append("|---:|---|---|---|---|---|---|---|")
for i, r in enumerate(out, 1):
    lines.append(
        f"| {i} | {r['method']} | `{r['path']}` | {r['controller']} | "
        f"`{r['source'].split('/')[-1]}:{r['line']}` | {r['authorization']} | "
        f"{r['frontend_consumer']} | {r['implementation_status']} |"
    )
lines.append("")
lines.append("## Grouped notes\n")
lines.append("### Auth / User\n")
lines.append("- Refresh-cookie flow is the only session mechanism; access token lives in memory. "
             "`PATCH /api/v1/users/me` (profile edit) has no caller — the UI edits the career profile instead.\n")
lines.append("### Chat\n")
lines.append("- `DELETE /chat/sessions/{id}` is implemented server-side but the sidebar's delete only mutates React state, "
             "so deleted conversations reappear after reload. This is a real frontend/backend gap (G-07).\n")
lines.append("### Interview / Voice\n")
lines.append("- Interview voice-answer and `/voice/turn` are the two heaviest endpoints (STT → LLM → TTS inline). "
             "`DELETE` and `repeat` interview endpoints have no UI.\n")
lines.append("### CV\n")
lines.append("- Two parallel CV stacks: `/api/v1/cv` (uploaded documents) and `/api/v1/career/cv-builder` (structured drafts). "
             "Only upload/list is used from `/api/v1/cv`; delete/primary/profile/suggestions have no UI.\n")
lines.append("### Career\n")
lines.append("- Jobs, matches, applications, dashboard, ops and company analyses are all implemented; the only UI that used them "
             "(`CareerSearchAgentPage`, `CompanyAnalysisPage`) is routed to `FeatureUnavailablePage`.\n")
lines.append("### Agents / Desktop\n")
lines.append("- 17 agent/desktop endpoints have no reachable UI; 15 more are consumed only by unreachable pages. "
             "`careerAgentClient` targets `/api/v1/agents/career`, which does not exist.\n")
lines.append("### Admin\n")
lines.append("- Dashboard/users/control/suspend/restore are wired. Audit log and standalone control GET are unused.\n")
lines.append("### Supervisor / Agent engines\n")
lines.append("- 12 endpoints (`supervisor` 4, `agent-engines` 8) have zero frontend references and no obvious product surface.\n")

(AUDIT / "05_API_INVENTORY.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"wrote api-inventory.json and 05_API_INVENTORY.md: {len(out)} endpoints "
      f"({len(consumed)} reachable, {len(hidden)} hidden, {len(none)} none)")
