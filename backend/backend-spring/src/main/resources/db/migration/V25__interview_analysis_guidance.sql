-- TRON-INTERVIEW-COMPLETE-01 LV-05: durable evaluation guidance
-- Additive only; existing interview analysis rows keep working with NULL values.
ALTER TABLE interview_analysis ADD COLUMN suggestions_json LONGTEXT NULL;
ALTER TABLE interview_analysis ADD COLUMN examples_json LONGTEXT NULL;
