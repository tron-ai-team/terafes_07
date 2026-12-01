# LV-08 — Local Verification Handover

## Commands run

```bash
# JDK 21
export JAVA_HOME="/c/Program Files/Eclipse Adoptium/jdk-21.0.13.10002-hotspot"
export PATH="$JAVA_HOME/bin:$PATH"

cd backend/backend-spring && ./mvnw -B -DskipTests compile
./mvnw -B test -Dtest='InterviewDifficultyModeTest,InterviewEndpointTest,InterviewAnalysisServiceTest,InterviewTurnEngineTest,InterviewQuestionGeneratorTest,InterviewReportServiceTest,InterviewSessionTest'
./mvnw -B test -Dtest='InterviewReportEndpointTest,InterviewVoiceAnswerTest,InterviewSessionManagerEngineStateTest,AiPoolExecutorTest,UsagePolicyServiceTest'
./mvnw -B test        # full suite, evidence file

cd frontend && npm run build
```

## Results

| Check | Result |
|---|---|
| Java 21 compile | PASS |
| Focused interview tests | 42 run, 0 failures |
| Report/voice/pool/quota tests | 14 run, 0 failures |
| Frontend contract scripts + TS + production build | PASS (exit 0) |
| Flyway V23–V25 on test schema | PASS (25 migrations applied) |
| Full backend suite | see `evidence/lv08-full-backend-suite.txt` / `TEST-RESULTS.md` |

## Checks not run (blocked)

| Check | Reason |
|---|---|
| Real provider / mock-vs-real AI interview | No API credentials in workspace; owner will supply temporary keys |
| MySQL 8 runtime + migration on real MySQL | No MySQL/Docker service available; H2 Flyway run only |
| Browser E2E (auth, quota, resume, delete) | No running full stack / seeded MySQL; UI built and type-checked only |
| Desktop & mobile viewport screenshots | Same; no visual verification performed |
| Real STT/TTS and Gotenberg PDF | External services not running locally |

## Reproducible defect fixes found during this level

- Frontend build failed on `resolveInterviewLanguage` returning `string` after the
  language-union restriction. Fixed by typing it `'japanese' | 'english'` and mapping
  unsupported UI languages to English. Build then passed.
