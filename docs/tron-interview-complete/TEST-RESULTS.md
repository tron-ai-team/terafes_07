# TRON-INTERVIEW-COMPLETE-01 — Test Results

Date: 2026-11-30 · JDK 21 · branch `feature/tron-next-upgrade`
Evidence: `docs/tron-interview-complete/evidence/lv08-full-backend-suite.txt`

## Real (executed) checks

| Check | Command | Result |
|---|---|---|
| Backend compile | `./mvnw -B -DskipTests compile` | PASS |
| Interview core tests | `-Dtest='InterviewDifficultyModeTest,InterviewEndpointTest,InterviewAnalysisServiceTest,InterviewTurnEngineTest,InterviewQuestionGeneratorTest,InterviewReportServiceTest,InterviewSessionTest'` | **42 run, 0 failures, 0 errors, 0 skipped** |
| Report/voice/pool/quota tests | `-Dtest='InterviewReportEndpointTest,InterviewVoiceAnswerTest,InterviewSessionManagerEngineStateTest,AiPoolExecutorTest,UsagePolicyServiceTest'` | **14 run, 0 failures, 0 errors, 0 skipped** |
| Combined interview-focused suite | `evidence/lv08-interview-focused.txt` | **48 run, 0 failures, 0 errors, 0 skipped** |
| Full backend suite | `./mvnw -B test` | **470 run, 0 failures, 2 errors, 3 skipped — BUILD FAILURE (exit 1)** |
| Frontend contract scripts | `npm run build` (runs `test:contracts`) | PASS |
| Frontend TypeScript | part of `npm run build` (`tsc -b`) | PASS |
| Frontend production bundle | `vite build` | PASS (exit 0) |
| Flyway migrations on test schema | logs of full suite | V23, V24, V25 applied; schema at v25 |

### The 2 full-suite errors (pre-existing, unrelated)

- `com.tronai.career.cvbuilder.RirekishoEvidenceWriteTest.writeSampleXlsx`
- `com.tronai.career.v1.RirekishoTemplateInspectTest.dumpSheetStructure`

Both fail with `AccessDeniedException: c:\Users\engrm` because the tests hard-code another
machine's home directory. They are not interview tests and were not modified.

## Mocked checks

- AI turn generation and analysis are exercised with a mocked `AiGateway`; the provider
  fallback path is the deterministic/heuristic engine (`aiUnavailable=true`).
- STT voice-answer tests use the existing mocked `SpeechToTextProvider`.
- Pool failover is exercised by `AiPoolExecutorTest` without real provider calls.

## Skipped

- 3 tests skipped by the existing suite (unrelated to interviews).

## Blocked / not executed

| Check | Status | Why |
|---|---|---|
| Real Quick/Balanced/Deep provider interview | BLOCKED | No API credentials in workspace; temporary owner keys come after LV-08 |
| MySQL 8 migration/runtime test | BLOCKED | No MySQL or Docker service available; H2 Flyway run only |
| Browser E2E (login, quota, resume, delete, PDF download) | BLOCKED | No running full stack with seeded MySQL |
| Desktop/mobile viewport visual checks | BLOCKED | Same |
| Real English/Japanese STT + TTS | BLOCKED | External services not configured |
| Real Gotenberg PDF | BLOCKED | Service not running |

## Conclusion

Implementation-level verification passes. The clean gate status is **not** claimed because
browser E2E and real-provider integration were not executable in this environment.
