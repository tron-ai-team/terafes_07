# LV-06 — Data & History Handover

## MySQL authoritative

- Sessions, messages, engine memory and analysis are persisted in `interview_sessions`,
  `interview_messages`, `engine_state_json` and `interview_analysis`.
- `InterviewSessionManager.getSession` restores an evicted session from MySQL (messages +
  engine state) so restart/interruption does not lose the interview.
- History list, detail, analysis and PDF are owner-scoped via
  `findByIdAndUserId` / ownership checks.

## Resume

- `GET /api/v1/interviews/{id}/resume` returns config, transcript, current index and question
  count for unfinished sessions; finished sessions return `409`.
- History shows a **Resume** action that opens
  `/career/interview/room?interviewId=<id>`; the room hydrates instead of creating a new
  session (no extra quota consumed).

## Deletion and localStorage

- `DELETE /api/v1/interviews/{id}` deletes the owned session (cascade removes messages and
  analysis) and evicts the in-memory session.
- History no longer merges localStorage into server results. On a successful server load the
  legacy `tron_ai_interview_history` key is removed. Deleting also removes the matching local
  entry. A deleted interview therefore cannot reappear after refresh.
- `getInterviewAnalysis` no longer writes duplicate localStorage rows.

## PDF

- `GET /api/v1/interviews/{id}/report.pdf` remains owner-only and requires a finished
  session. It uses the existing Gotenberg production-safe conversion path.
- `InterviewReportEndpointTest` passes (2 tests) with the report service exercised.

## Not verified

- Real MySQL/Flyway runtime (tests use the H2 test schema; Flyway applied V23–V25 cleanly
  there).
- Real Gotenberg PDF rendering.
