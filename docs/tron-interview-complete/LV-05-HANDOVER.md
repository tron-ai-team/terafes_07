# LV-05 — Evaluation System Handover

## Scoring

- One consistent 0–100 rubric is used for every difficulty; only the expectation level shifts
  (FRIENDLY = fundamentals, PROFESSIONAL = on-the-job depth, BOSS_BATTLE = design and
  trade-offs). The rubric instruction is sent in the evaluator prompt.
- Scores are grounded in the stored dialogue and per-turn assessments. The AI prompt forbids
  inventing experience and requires `not_assessed` + `null` when evidence is missing.
- Deterministic fallback derives scores from candidate answer length, per-turn internal
  scores and heuristic quality labels — no random values.

## Evidence categories

`Answer Relevance`, `Communication Clarity`, `Technical Understanding`, `Problem Solving`,
`Specificity`, `Consistency`, `Role Readiness`, `Answer Structure`, `Language Accuracy`,
`Logical Thinking`. Each carries level (`strong|adequate|weak|not_assessed`), score and
evidence text.

## Guidance

New result fields:

- `improvementSuggestions` — 3 concrete next actions, referencing the weakest category.
- `improvedAnswerExamples` — STAR scaffolds explicitly framed for the candidate to fill with
  their own facts; the deterministic path never invents an answer.

Both are requested from the AI, parsed, and guaranteed by `ensureGuidance` when the AI omits
them or is unavailable.

## Persistence & report

- `V25__interview_analysis_guidance.sql` adds `suggestions_json` / `examples_json`
  (nullable, additive). `InterviewService.persistAnalysis` writes them and
  `mapEntityToAnalysisResult` restores them.
- `InterviewReportService` includes new PDF sections “Improvement Actions” and
  “Improved Answer Examples”.

## Tests

- `InterviewAnalysisServiceTest` asserts the three new categories plus non-empty suggestions
  and examples (`assessmentsFoldedIntoCategories`).
- Existing AI-parsed analysis, malformed-output and gateway-unavailable fallbacks pass.

## Limitation

Deterministic guidance is generic-by-design; personalized quality comes from the AI path,
which requires real provider credentials to validate.
