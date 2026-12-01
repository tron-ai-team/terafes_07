# Evidence Index — TRON-AUDIT-01

Sanitised evidence collected on 2026-11-29 from `C:\Projects\terafes_07` at commit `07ede197`.
No secret values are stored here. No production system was modified.

| File | Content | How produced |
|---|---|---|
| `01_environment.txt` | OS, JDKs available, Node/npm, Maven wrapper, Docker daemon state, MySQL absence, tracked `.env` count | shell capture |
| `02_frontend_build.txt` | Full `npm run build` output (contracts, `tsc -b`, Vite bundle sizes) | `cd frontend && npm run build` |
| `03_backend_tests_jdk25_failure.txt` | Maven output under active JDK 25: 200 Lombok-related compile errors | `./mvnw -B test …` with default JDK |
| `04_backend_tests_jdk21.txt` | Maven output under JDK 21: 467 tests, 0 failures, 3 errors, 8 skipped | same command with `JAVA_HOME` = JDK 21 |
| `05_public_probes.txt` | Read-only HTTP probes of `/health/ready`, `/health`, and the site redirect | `curl` |
| `npm_audit.json` | `npm audit --omit=dev` result (0 vulnerabilities) | `npm audit` |
| `npm_audit_stderr.txt` | audit stderr (empty) | — |
| `generate_api_inventory.py` | Read-only parser that extracts endpoints from `*Controller.java` | authored for this audit |
| `merge_api_inventory.py` | Merges endpoints with frontend-consumer mapping; emits `../api-inventory.json` and `../05_API_INVENTORY.md` | authored for this audit |
| `api_inventory_raw.json` | Raw parsed endpoints (144) | generator output |
| `api_inventory_count.txt` | Generator stderr count | — |

## Reproduction

```bash
# frontend
cd frontend && npm ci && npm run build

# backend (must use the project's Java 21)
export JAVA_HOME="/c/Program Files/Eclipse Adoptium/jdk-21.0.13.10002-hotspot"
export PATH="$JAVA_HOME/bin:$PATH"
cd backend/backend-spring
./mvnw -B test -Dtest='!DesktopAgentControlLiveTest,!DesktopAgentLiveE2ETest,!DesktopAgentThreadLiveTest,!GotenbergLiveConvertIT,!Mission09LiveProviderVerificationIT,!CareerCenterV1BuilderIT,!CareerCenterJourneyIT,!CareerCenterCp03CvBuilderIT'

# inventories
cd audit/TRON-AUDIT-01/evidence
python generate_api_inventory.py > api_inventory_raw.json
python merge_api_inventory.py
```

## Known limitations of this evidence

- No MySQL/Docker/STT/TTS/AI provider was available or contacted, so no integration test, migration or AI call is evidenced here.
- The backend suite result depends on the developer's hard-coded Windows evidence paths; this is a defect, not an environment fault.
- `/health` probes are single-sample from one network; treat as signals requiring operator confirmation.
