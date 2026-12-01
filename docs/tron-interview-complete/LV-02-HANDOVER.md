# LV-02 — AI Intelligence Handover

## Three official modes

| Mode | Persona | Default pool | Follow-ups/topic |
|---|---|---|---|
| `FRIENDLY` | Supportive, beginner-friendly, one gentle hint on stall | QUICK | 4 |
| `PROFESSIONAL` | Realistic company/university interview, balanced | BALANCED | 3 |
| `BOSS_BATTLE` | Senior final-round, challenges contradictions and weak evidence | DEEP | 5 |

Legacy values map as `beginner→FRIENDLY`, `intermediate→PROFESSIONAL`, `advanced→BOSS_BATTLE`.

## Changes

- `interview/engine/InterviewDifficultyMode.java` — mode enum, strict parse, lenient stored
  parse, persona text (JA/EN), opening style, follow-up depth.
- `InterviewTurnEngine` — routes with `.pool(mode.pool())` and the pool's legacy mode
  (QUICK/FAST, BALANCED/SMART, DEEP/ULTRA), injects the persona into the interviewer system
  prompt, and enforces the per-mode follow-up cap.
- `InterviewQuestionGenerator` — distinct opening questions per mode in Japanese and English,
  including a final-round opening for BOSS_BATTLE. Unsupported languages were removed.
- Conversation memory was already durable (`engine_state_json`, `interview_messages`); the
  engine still receives active topic, coverage, previously asked questions, last 12 turns and
  the latest answer. Repeated-question detection remains in `normalizeDecision`.
- Structured JSON output is parsed and validated; malformed output falls back to the
  transparent heuristic engine and marks `aiUnavailable=true`.
- Internal providers/models are no longer serialized to clients.

## Tests

- `InterviewDifficultyModeTest` — 4 tests: pool mapping, legacy aliases, unknown handling,
  distinct personas/depth.
- `InterviewEndpointTest.startCanonicalizesDifficultyAndReturnsQuota` — `advanced` becomes
  `BOSS_BATTLE` and the English opening is the final-round variant.
- Existing `InterviewTurnEngineTest` (11) and `InterviewQuestionGeneratorTest` (5) still pass.

## Not verified

Live model quality per pool (no real credentials in this environment). Routing correctness is
covered structurally; provider responses are mocked/fallback.
