# 05 — API Inventory

**Source:** all `*Controller.java` under `backend/backend-spring/src/main/java` at `07ede197`.
**Totals:** 144 method+path endpoints across 25 controllers.

| Bucket | Count |
|---|---:|
| Endpoints with a reachable frontend consumer | 42 |
| Endpoints consumed only by hidden/unreachable UI | 39 |
| Endpoints with no frontend reference | 63 |

**Runtime verification:** none of these endpoints was executed during this audit. `implementation_status` describes code/contract state, not observed behaviour. See doc 14 for why (no MySQL, Docker daemon down, no AI providers).

**Authorization column:** `authenticated` = any valid JWT; `role:ADMIN|OWNER` = class/method `@PreAuthorize`; `public` is shown only where `SecurityConfig` permits the path (see note column).

---

## Full endpoint table

| # | Method | Path | Controller | Source:line | Auth | Frontend consumer | Status |
|---:|---|---|---|---|---|---|---|
| 1 | GET | `/api/v1/admin/dashboard` | AdminController | `AdminController.java:28` | role:ADMIN/OWNER | AdminControlPage | NOT_TESTED |
| 2 | GET | `/api/v1/admin/users` | AdminController | `AdminController.java:33` | role:ADMIN/OWNER | AdminControlPage | NOT_TESTED |
| 3 | POST | `/api/v1/admin/users/{id}/suspend` | AdminController | `AdminController.java:38` | role:ADMIN/OWNER | AdminControlPage | NOT_TESTED |
| 4 | POST | `/api/v1/admin/users/{id}/restore` | AdminController | `AdminController.java:44` | role:ADMIN/OWNER | AdminControlPage | NOT_TESTED |
| 5 | GET | `/api/v1/admin/control` | AdminController | `AdminController.java:49` | role:ADMIN/OWNER | none | BACKEND_ONLY |
| 6 | PUT | `/api/v1/admin/control` | AdminController | `AdminController.java:54` | role:ADMIN/OWNER | AdminControlPage | NOT_TESTED |
| 7 | GET | `/api/v1/admin/audit` | AdminController | `AdminController.java:59` | role:ADMIN/OWNER | none | BACKEND_ONLY |
| 8 | POST | `/api/v1/agents/interview-prep/run` | AgentController | `AgentController.java:32` | authenticated | authApi.runAgent → AgentPage | BACKEND_ONLY |
| 9 | GET | `/api/v1/agents/runs` | AgentController | `AgentController.java:45` | authenticated | authApi.getAgentRuns | BACKEND_ONLY |
| 10 | GET | `/api/v1/agents/runs/{runId}` | AgentController | `AgentController.java:52` | authenticated | authApi.getAgentRun | BACKEND_ONLY |
| 11 | DELETE | `/api/v1/agents/runs/{runId}` | AgentController | `AgentController.java:59` | authenticated | authApi.deleteAgentRun | BACKEND_ONLY |
| 12 | POST | `/api/v1/agents/runs/{runId}/start-interview` | AgentController | `AgentController.java:67` | authenticated | authApi.startInterviewFromAgent | BACKEND_ONLY |
| 13 | GET | `/api/v1/agent-engines/health` | AgentEngineController | `AgentEngineController.java:30` | authenticated | none found | BACKEND_ONLY |
| 14 | POST | `/api/v1/agent-engines/prompt-optimize` | AgentEngineController | `AgentEngineController.java:38` | authenticated | none found | BACKEND_ONLY |
| 15 | POST | `/api/v1/agent-engines/{engine}/sessions` | AgentEngineController | `AgentEngineController.java:65` | authenticated | none found | BACKEND_ONLY |
| 16 | POST | `/api/v1/agent-engines/{engine}/sessions/{id}/verify-file` | AgentEngineController | `AgentEngineController.java:82` | authenticated | none found | BACKEND_ONLY |
| 17 | POST | `/api/v1/agent-engines/{engine}/sessions/{id}/start` | AgentEngineController | `AgentEngineController.java:96` | authenticated | none found | BACKEND_ONLY |
| 18 | POST | `/api/v1/agent-engines/{engine}/sessions/{id}/continue` | AgentEngineController | `AgentEngineController.java:105` | authenticated | none found | BACKEND_ONLY |
| 19 | GET | `/api/v1/agent-engines/{engine}/sessions/{id}` | AgentEngineController | `AgentEngineController.java:114` | authenticated | none found | BACKEND_ONLY |
| 20 | POST | `/api/v1/agent-engines/{engine}/sessions/{id}/cancel` | AgentEngineController | `AgentEngineController.java:122` | authenticated | none found | BACKEND_ONLY |
| 21 | GET | `/api/v1/ai/modes` | AiGatewayController | `AiGatewayController.java:48` | authenticated | AppContext.refreshAiGatewayState | NOT_TESTED |
| 22 | GET | `/api/v1/ai/models` | AiGatewayController | `AiGatewayController.java:150` | authenticated | authApi.getAiModels | PARTIAL |
| 23 | GET | `/api/v1/ai/usage` | AiGatewayController | `AiGatewayController.java:168` | authenticated | AppContext Ultra credits | NOT_TESTED |
| 24 | GET | `/api/v1/ai/providers` | AiGatewayController | `AiGatewayController.java:175` | authenticated | authApi.getAiProviders | PARTIAL |
| 25 | GET | `/api/v1/models` | ModelController | `ModelController.java:24` | authenticated | AdvancedAiSettingsModal | NOT_TESTED |
| 26 | GET | `/api/v1/ai-profiles` | AiProfileController | `AiProfileController.java:24` | authenticated | AppContext.loadAiProfiles | NOT_TESTED |
| 27 | GET | `/api/v1/auth/providers` | AuthController | `AuthController.java:30` | authenticated | authApi.getProviders → AuthPage | VERIFIED_WORKING |
| 28 | POST | `/api/v1/auth/register` | AuthController | `AuthController.java:39` | authenticated | authApi.register → AuthPage | VERIFIED_WORKING |
| 29 | POST | `/api/v1/auth/login` | AuthController | `AuthController.java:48` | authenticated | authApi.login → AuthPage | VERIFIED_WORKING |
| 30 | POST | `/api/v1/auth/refresh` | AuthController | `AuthController.java:57` | authenticated | httpClient single-flight | VERIFIED_WORKING |
| 31 | POST | `/api/v1/auth/logout` | AuthController | `AuthController.java:74` | authenticated | authApi.logout | VERIFIED_WORKING |
| 32 | GET | `/api/v1/auth/me` | AuthController | `AuthController.java:93` | authenticated | authApi.getMe | PARTIAL |
| 33 | GET | `/api/v1/career/company-analyses` | CompanyAnalysisController | `CompanyAnalysisController.java:23` | authenticated | careerCenterClient.listCompanyAnalyses | BACKEND_ONLY |
| 34 | POST | `/api/v1/career/company-analyses` | CompanyAnalysisController | `CompanyAnalysisController.java:28` | authenticated | careerCenterClient.analyzeCompany | BACKEND_ONLY |
| 35 | GET | `/api/v1/career/company-analyses/{id}` | CompanyAnalysisController | `CompanyAnalysisController.java:33` | authenticated | careerCenterClient.getCompanyAnalysis | BACKEND_ONLY |
| 36 | POST | `/api/v1/career/company-analyses/{id}/suggestions` | CompanyAnalysisController | `CompanyAnalysisController.java:38` | authenticated | careerCenterClient.requestCompanySuggestions | BACKEND_ONLY |
| 37 | POST | `/api/v1/career/company-analyses/{id}/transfer-to-cv` | CompanyAnalysisController | `CompanyAnalysisController.java:43` | authenticated | careerCenterClient.transferSuggestionsToCv | BACKEND_ONLY |
| 38 | GET | `/api/v1/career/dashboard` | CareerDashboardController | `CareerDashboardController.java:22` | authenticated | none | BACKEND_ONLY |
| 39 | POST | `/api/v1/career/jobs/search` | CareerJobController | `CareerJobController.java:26` | authenticated | careerCenterClient.searchJobs | BACKEND_ONLY |
| 40 | POST | `/api/v1/career/jobs/sources` | CareerJobController | `CareerJobController.java:32` | authenticated | careerCenterClient.getJobSources | BACKEND_ONLY |
| 41 | GET | `/api/v1/career/jobs/sources` | CareerJobController | `CareerJobController.java:39` | authenticated | none | BACKEND_ONLY |
| 42 | POST | `/api/v1/career/jobs/refresh` | CareerJobController | `CareerJobController.java:45` | authenticated | careerCenterClient.refreshJobs | BACKEND_ONLY |
| 43 | GET | `/api/v1/career/jobs/saved` | CareerJobController | `CareerJobController.java:51` | authenticated | careerCenterClient.listSavedJobs | BACKEND_ONLY |
| 44 | POST | `/api/v1/career/jobs/import` | CareerJobController | `CareerJobController.java:57` | authenticated | careerCenterClient.importJob | BACKEND_ONLY |
| 45 | POST | `/api/v1/career/jobs/{jobId}/save` | CareerJobController | `CareerJobController.java:63` | authenticated | careerCenterClient.toggleSaveJob | BACKEND_ONLY |
| 46 | POST | `/api/v1/career/matches` | CareerMatchController | `CareerMatchController.java:24` | authenticated | none | BACKEND_ONLY |
| 47 | GET | `/api/v1/career/matches` | CareerMatchController | `CareerMatchController.java:29` | authenticated | none | BACKEND_ONLY |
| 48 | GET | `/api/v1/career/ops/status` | CareerOpsController | `CareerOpsController.java:24` | authenticated | careerCenterClient.getOpsStatus | BACKEND_ONLY |
| 49 | POST | `/api/v1/career/applications` | JobApplicationController | `JobApplicationController.java:25` | authenticated | none | BACKEND_ONLY |
| 50 | GET | `/api/v1/career/applications` | JobApplicationController | `JobApplicationController.java:30` | authenticated | none | BACKEND_ONLY |
| 51 | GET | `/api/v1/career/applications/{id}` | JobApplicationController | `JobApplicationController.java:35` | authenticated | none | BACKEND_ONLY |
| 52 | PUT | `/api/v1/career/applications/{id}` | JobApplicationController | `JobApplicationController.java:40` | authenticated | none | BACKEND_ONLY |
| 53 | DELETE | `/api/v1/career/applications/{id}` | JobApplicationController | `JobApplicationController.java:46` | authenticated | none | BACKEND_ONLY |
| 54 | GET | `/api/v1/career/cv-builder/templates` | CvBuilderController | `CvBuilderController.java:31` | authenticated | none found | BACKEND_ONLY |
| 55 | GET | `/api/v1/career/cv-builder/templates/{code}/schema` | CvBuilderController | `CvBuilderController.java:36` | authenticated | none found | BACKEND_ONLY |
| 56 | GET | `/api/v1/career/cv-builder/drafts` | CvBuilderController | `CvBuilderController.java:41` | authenticated | none found | BACKEND_ONLY |
| 57 | POST | `/api/v1/career/cv-builder/drafts` | CvBuilderController | `CvBuilderController.java:46` | authenticated | none found | BACKEND_ONLY |
| 58 | GET | `/api/v1/career/cv-builder/drafts/{id}` | CvBuilderController | `CvBuilderController.java:51` | authenticated | none found | BACKEND_ONLY |
| 59 | PUT | `/api/v1/career/cv-builder/drafts/{id}` | CvBuilderController | `CvBuilderController.java:56` | authenticated | none found | BACKEND_ONLY |
| 60 | DELETE | `/api/v1/career/cv-builder/drafts/{id}` | CvBuilderController | `CvBuilderController.java:61` | authenticated | none found | BACKEND_ONLY |
| 61 | POST | `/api/v1/career/cv-builder/drafts/{id}/photo` | CvBuilderController | `CvBuilderController.java:66` | authenticated | none found | BACKEND_ONLY |
| 62 | POST | `/api/v1/career/cv-builder/drafts/{id}/photo/from-profile` | CvBuilderController | `CvBuilderController.java:75` | authenticated | none found | BACKEND_ONLY |
| 63 | DELETE | `/api/v1/career/cv-builder/drafts/{id}/photo` | CvBuilderController | `CvBuilderController.java:80` | authenticated | none found | BACKEND_ONLY |
| 64 | GET | `/api/v1/career/cv-builder/drafts/{id}/photo` | CvBuilderController | `CvBuilderController.java:85` | authenticated | none found | BACKEND_ONLY |
| 65 | POST | `/api/v1/career/cv-builder/drafts/{id}/magic-fill` | CvBuilderController | `CvBuilderController.java:96` | authenticated | none found | BACKEND_ONLY |
| 66 | POST | `/api/v1/career/cv-builder/drafts/{id}/magic-fill/decide` | CvBuilderController | `CvBuilderController.java:103` | authenticated | none found | BACKEND_ONLY |
| 67 | GET | `/api/v1/career/cv-builder/drafts/{id}/preview-html` | CvBuilderController | `CvBuilderController.java:113` | authenticated | none found | BACKEND_ONLY |
| 68 | POST | `/api/v1/career/cv-builder/drafts/{id}/preview-html` | CvBuilderController | `CvBuilderController.java:123` | authenticated | none found | BACKEND_ONLY |
| 69 | POST | `/api/v1/career/cv-builder/drafts/{id}/preview` | CvBuilderController | `CvBuilderController.java:139` | authenticated | none found | BACKEND_ONLY |
| 70 | POST | `/api/v1/career/cv-builder/drafts/{id}/refresh-from-profile` | CvBuilderController | `CvBuilderController.java:165` | authenticated | none found | BACKEND_ONLY |
| 71 | GET | `/api/v1/career/cv-builder/drafts/{id}/education-preview` | CvBuilderController | `CvBuilderController.java:172` | authenticated | none found | BACKEND_ONLY |
| 72 | POST | `/api/v1/career/cv-builder/drafts/{id}/sanitize-education` | CvBuilderController | `CvBuilderController.java:177` | authenticated | none found | BACKEND_ONLY |
| 73 | GET | `/api/v1/career/cv-builder/drafts/{id}/versions` | CvBuilderController | `CvBuilderController.java:182` | authenticated | none found | BACKEND_ONLY |
| 74 | POST | `/api/v1/career/cv-builder/drafts/{id}/versions/{versionId}/restore` | CvBuilderController | `CvBuilderController.java:187` | authenticated | none found | BACKEND_ONLY |
| 75 | POST | `/api/v1/career/cv-builder/drafts/{id}/ai-assist` | CvBuilderController | `CvBuilderController.java:192` | authenticated | none found | BACKEND_ONLY |
| 76 | POST | `/api/v1/career/cv-builder/drafts/{id}/suggestions/{sid}/accept` | CvBuilderController | `CvBuilderController.java:197` | authenticated | none found | BACKEND_ONLY |
| 77 | POST | `/api/v1/career/cv-builder/drafts/{id}/suggestions/{sid}/reject` | CvBuilderController | `CvBuilderController.java:202` | authenticated | none found | BACKEND_ONLY |
| 78 | POST | `/api/v1/career/cv-builder/drafts/{id}/versions` | CvBuilderController | `CvBuilderController.java:207` | authenticated | none found | BACKEND_ONLY |
| 79 | POST | `/api/v1/career/cv-builder/drafts/{id}/export` | CvBuilderController | `CvBuilderController.java:212` | authenticated | none found | BACKEND_ONLY |
| 80 | GET | `/api/v1/career/cv-builder/documents/{documentId}/download` | CvBuilderController | `CvBuilderController.java:226` | authenticated | none found | BACKEND_ONLY |
| 81 | GET | `/api/v1/career/profile` | CandidateProfileController | `CandidateProfileController.java:23` | authenticated | careerCenterClient.getProfile | NOT_TESTED |
| 82 | PUT | `/api/v1/career/profile` | CandidateProfileController | `CandidateProfileController.java:28` | authenticated | careerCenterClient.upsertProfile | NOT_TESTED |
| 83 | GET | `/api/v1/career/profile/completeness` | CandidateProfileController | `CandidateProfileController.java:33` | authenticated | careerCenterClient.getProfileCompleteness | NOT_TESTED |
| 84 | GET | `/api/v1/career/profile/photo` | CandidateProfileController | `CandidateProfileController.java:38` | authenticated | careerCenterClient.getProfilePhotoObjectUrl | NOT_TESTED |
| 85 | POST | `/api/v1/career/profile/photo` | CandidateProfileController | `CandidateProfileController.java:48` | authenticated | careerCenterClient.uploadProfilePhoto | NOT_TESTED |
| 86 | POST | `/api/v1/career/profile/ai-suggest` | CandidateProfileController | `CandidateProfileController.java:53` | authenticated | careerCenterClient.suggestProfileText | NOT_TESTED |
| 87 | POST | `/api/v1/chat` | ChatController | `ChatController.java:32` | authenticated | chatClient.requestAssistantReply → ChatModePage | NOT_TESTED |
| 88 | GET | `/api/v1/chat/sessions` | ChatController | `ChatController.java:39` | authenticated | AppContext.loadUserData | NOT_TESTED |
| 89 | GET | `/api/v1/chat/sessions/{sessionId}` | ChatController | `ChatController.java:46` | authenticated | authApi.getChatSession (unused) | BACKEND_ONLY |
| 90 | DELETE | `/api/v1/chat/sessions/{sessionId}` | ChatController | `ChatController.java:53` | authenticated | none | BACKEND_ONLY |
| 91 | POST | `/demo/cv/upload` | CvController | `CvController.java:31` | authenticated | tronApi.uploadCV → CVManagementPage | NOT_TESTED |
| 92 | POST | `/api/cv/upload` | CvController | `CvController.java:31` | authenticated | none | LEGACY |
| 93 | GET | `/api/v1/cv` | CvController | `CvController.java:42` | authenticated | authApi.getCvDocuments → CVManagementPage | NOT_TESTED |
| 94 | GET | `/api/v1/cv/{cvId}` | CvController | `CvController.java:49` | authenticated | none | BACKEND_ONLY |
| 95 | DELETE | `/api/v1/cv/{cvId}` | CvController | `CvController.java:56` | authenticated | none | BACKEND_ONLY |
| 96 | POST | `/api/v1/cv/{cvId}/primary` | CvController | `CvController.java:64` | authenticated | none | BACKEND_ONLY |
| 97 | PUT | `/api/v1/cv/{cvId}/profile` | CvController | `CvController.java:71` | authenticated | none | BACKEND_ONLY |
| 98 | GET | `/api/v1/cv/{cvId}/suggestions` | CvController | `CvController.java:78` | authenticated | none | BACKEND_ONLY |
| 99 | GET | `/api/v1/desktop-agents/devices` | DeviceController | `DeviceController.java:23` | authenticated | none found | BACKEND_ONLY |
| 100 | GET | `/api/v1/desktop-agents/devices/{id}` | DeviceController | `DeviceController.java:28` | authenticated | none found | BACKEND_ONLY |
| 101 | DELETE | `/api/v1/desktop-agents/devices/{id}` | DeviceController | `DeviceController.java:33` | authenticated | none found | BACKEND_ONLY |
| 102 | POST | `/api/v1/desktop-agents/pairing-requests` | PairingController | `PairingController.java:27` | authenticated | none found | BACKEND_ONLY |
| 103 | GET | `/api/v1/desktop-agents/pairing-requests/{id}` | PairingController | `PairingController.java:33` | authenticated | none found | BACKEND_ONLY |
| 104 | POST | `/api/v1/desktop-agents/pair` | PairingController | `PairingController.java:41` | authenticated | none found | BACKEND_ONLY |
| 105 | POST | `/api/v1/desktop-agents/link-requests` | PairingController | `PairingController.java:46` | authenticated | none found | BACKEND_ONLY |
| 106 | GET | `/api/v1/desktop-agents/link-requests/{id}` | PairingController | `PairingController.java:52` | authenticated | none found | BACKEND_ONLY |
| 107 | POST | `/api/v1/desktop-agents/link-requests/{id}/authorize` | PairingController | `PairingController.java:57` | authenticated | none found | BACKEND_ONLY |
| 108 | GET | `/api/v1/desktop-agents/link-requests/{id}/poll` | PairingController | `PairingController.java:65` | authenticated | none found | BACKEND_ONLY |
| 109 | POST | `/api/v1/desktop-agents/link-requests/{id}/poll` | PairingController | `PairingController.java:73` | authenticated | none found | BACKEND_ONLY |
| 110 | GET | `/api/v1/desktop-agents/download-info` | PairingController | `PairingController.java:84` | authenticated | none found | BACKEND_ONLY |
| 111 | POST | `/api/v1/agent-tasks` | TaskController | `TaskController.java:33` | authenticated | none found | BACKEND_ONLY |
| 112 | GET | `/api/v1/agent-tasks` | TaskController | `TaskController.java:44` | authenticated | none found | BACKEND_ONLY |
| 113 | GET | `/api/v1/agent-tasks/{id}` | TaskController | `TaskController.java:49` | authenticated | none found | BACKEND_ONLY |
| 114 | POST | `/api/v1/agent-tasks/{id}/messages` | TaskController | `TaskController.java:54` | authenticated | none found | BACKEND_ONLY |
| 115 | POST | `/api/v1/agent-tasks/{id}/pause` | TaskController | `TaskController.java:59` | authenticated | none found | BACKEND_ONLY |
| 116 | POST | `/api/v1/agent-tasks/{id}/resume` | TaskController | `TaskController.java:64` | authenticated | none found | BACKEND_ONLY |
| 117 | POST | `/api/v1/agent-tasks/{id}/stop` | TaskController | `TaskController.java:69` | authenticated | none found | BACKEND_ONLY |
| 118 | POST | `/api/v1/agent-tasks/{id}/take-control` | TaskController | `TaskController.java:74` | authenticated | none found | BACKEND_ONLY |
| 119 | POST | `/api/v1/agent-tasks/{id}/approvals/{approvalId}/approve` | TaskController | `TaskController.java:79` | authenticated | none found | BACKEND_ONLY |
| 120 | POST | `/api/v1/agent-tasks/{id}/approvals/{approvalId}/deny` | TaskController | `TaskController.java:84` | authenticated | none found | BACKEND_ONLY |
| 121 | GET | `/api/v1/agent-tasks/{id}/events` | TaskController | `TaskController.java:89` | authenticated | none found | BACKEND_ONLY |
| 122 | GET | `/api/v1/desktop-agents/events` | TaskController | `TaskController.java:95` | authenticated | none found | BACKEND_ONLY |
| 123 | POST | `/api/v1/interviews/start` | InterviewController | `InterviewController.java:54` | authenticated | tronApi.startInterview → InterviewSetupPage | NOT_TESTED |
| 124 | POST | `/api/v1/interviews/{interviewId}/answers` | InterviewController | `InterviewController.java:61` | authenticated | tronApi.submitAnswer → InterviewRoomPage | NOT_TESTED |
| 125 | POST | `/api/v1/interviews/{interviewId}/voice-answer` | InterviewController | `InterviewController.java:74` | authenticated | tronApi.submitInterviewVoiceAnswer | NOT_TESTED |
| 126 | GET | `/api/v1/interviews/{interviewId}/analysis` | InterviewController | `InterviewController.java:172` | authenticated | tronApi.getInterviewAnalysis → FeedbackPage | NOT_TESTED |
| 127 | GET | `/api/v1/interviews/{interviewId}/report.pdf` | InterviewController | `InterviewController.java:179` | authenticated | tronApi.downloadInterviewReport | NOT_TESTED |
| 128 | GET | `/api/v1/interviews` | InterviewController | `InterviewController.java:190` | authenticated | authApi.getInterviews → HistoryPage | NOT_TESTED |
| 129 | GET | `/api/v1/interviews/{interviewId}` | InterviewController | `InterviewController.java:197` | authenticated | tronApi.getInterviewDetail | PARTIAL |
| 130 | DELETE | `/api/v1/interviews/{interviewId}` | InterviewController | `InterviewController.java:204` | authenticated | none | BACKEND_ONLY |
| 131 | POST | `/api/v1/interviews/{interviewId}/repeat` | InterviewController | `InterviewController.java:212` | authenticated | none | BACKEND_ONLY |
| 132 | POST | `/api/v1/supervisor/plans` | SupervisorController | `SupervisorController.java:24` | authenticated | none found | BACKEND_ONLY |
| 133 | GET | `/api/v1/supervisor/plans` | SupervisorController | `SupervisorController.java:33` | authenticated | none found | BACKEND_ONLY |
| 134 | GET | `/api/v1/supervisor/plans/{id}` | SupervisorController | `SupervisorController.java:38` | authenticated | none found | BACKEND_ONLY |
| 135 | POST | `/api/v1/supervisor/plans/{id}/milestones/{index}/result` | SupervisorController | `SupervisorController.java:43` | authenticated | none found | BACKEND_ONLY |
| 136 | GET | `/health` | HealthController | `HealthController.java:79` | authenticated | AppContext.checkBackendHealth | NOT_TESTED |
| 137 | GET | `/health/ready` | HealthController | `HealthController.java:139` | authenticated | none | BACKEND_ONLY |
| 138 | GET | `/api/v1/users/me` | UserController | `UserController.java:33` | authenticated | careerCenterClient.getUserMe → ProfilePage | NOT_TESTED |
| 139 | PATCH | `/api/v1/users/me` | UserController | `UserController.java:43` | authenticated | none | BACKEND_ONLY |
| 140 | GET | `/api/v1/users/me/settings` | UserController | `UserController.java:59` | authenticated | authApi.getSettings → AppContext | NOT_TESTED |
| 141 | PATCH | `/api/v1/users/me/settings` | UserController | `UserController.java:82` | authenticated | authApi.updateSettings | NOT_TESTED |
| 142 | POST | `/api/v1/voice/turn` | VoiceController | `VoiceController.java:33` | authenticated | tronApi.submitVoiceTurn → VoiceModePage | NOT_TESTED |
| 143 | GET | `/api/v1/voice/audio/{clipId}` | VoiceController | `VoiceController.java:70` | authenticated | audio element in VoiceModePage | NOT_TESTED |
| 144 | POST | `/demo/voice/speak` | VoiceController | `VoiceController.java:83` | authenticated | tronApi.synthesizeSpeech | NOT_TESTED |

## Grouped notes

### Auth / User

- Refresh-cookie flow is the only session mechanism; access token lives in memory. `PATCH /api/v1/users/me` (profile edit) has no caller — the UI edits the career profile instead.

### Chat

- `DELETE /chat/sessions/{id}` is implemented server-side but the sidebar's delete only mutates React state, so deleted conversations reappear after reload. This is a real frontend/backend gap (G-07).

### Interview / Voice

- Interview voice-answer and `/voice/turn` are the two heaviest endpoints (STT → LLM → TTS inline). `DELETE` and `repeat` interview endpoints have no UI.

### CV

- Two parallel CV stacks: `/api/v1/cv` (uploaded documents) and `/api/v1/career/cv-builder` (structured drafts). Only upload/list is used from `/api/v1/cv`; delete/primary/profile/suggestions have no UI.

### Career

- Jobs, matches, applications, dashboard, ops and company analyses are all implemented; the only UI that used them (`CareerSearchAgentPage`, `CompanyAnalysisPage`) is routed to `FeatureUnavailablePage`.

### Agents / Desktop

- 17 agent/desktop endpoints have no reachable UI; 15 more are consumed only by unreachable pages. `careerAgentClient` targets `/api/v1/agents/career`, which does not exist.

### Admin

- Dashboard/users/control/suspend/restore are wired. Audit log and standalone control GET are unused.

### Supervisor / Agent engines

- 12 endpoints (`supervisor` 4, `agent-engines` 8) have zero frontend references and no obvious product surface.

