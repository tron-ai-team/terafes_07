/**
 * LV-05 static contract for the simplified Interview landing page and the five-step
 * setup wizard. Guards the request contract, validation, duplicate-submit protection
 * and the bilingual catalogue without needing a running backend.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...parts) => readFileSync(join(root, ...parts), 'utf8');

const landingSrc = read('src', 'pages', 'DashboardPage.tsx');
const setupSrc = read('src', 'pages', 'InterviewSetupPage.tsx');
const catalogSrc = read('src', 'config', 'interviewCatalog.ts');
const copySrc = read('src', 'locales', 'interviewUi.ts');
const apiSrc = read('src', 'services', 'api.ts');
const contextSrc = read('src', 'context', 'AppContext.tsx');
const engineSrc = read(
  '..',
  'backend',
  'backend-spring',
  'src',
  'main',
  'java',
  'com',
  'tronai',
  'interview',
  'engine',
  'InterviewTurnEngine.java'
);

// ---- Landing page ---------------------------------------------------------------
assert.match(landingSrc, /interview-landing/, 'Landing page must expose its test id');
assert.match(landingSrc, /HUDCircle/, 'Animated TRON AI logo ring must stay');
assert.match(landingSrc, /TronLogo/, 'Original TRON AI logo must stay');
assert.match(landingSrc, /landing\.guideTitle/, 'Five-step guide title required');
assert.match(landingSrc, /landing\.steps\.map/, 'Five-step guide list required');
assert.match(landingSrc, /landing\.start/, 'Start Interview button label required');
assert.doesNotMatch(landingSrc, /JOURNEY/, 'Promotional heading must be removed');
assert.doesNotMatch(landingSrc, /requestAssistantReply/, 'Chat composer must be removed');
assert.doesNotMatch(landingSrc, /career\/cv-builder/, 'Feature card must be removed');
assert.doesNotMatch(landingSrc, /career\/history/, 'Feature card must be removed');

// ---- Wizard structure -----------------------------------------------------------
assert.match(setupSrc, /const TOTAL_STEPS = 5/, 'Wizard must define five steps');
assert.match(setupSrc, /data-testid="interview-wizard"/, 'Wizard root test id required');
for (let step = 1; step <= 5; step += 1) {
  assert.match(
    setupSrc,
    new RegExp(`data-testid="wizard-step-${step}"`),
    `Wizard step ${step} must render`
  );
}
assert.match(setupSrc, /progressLabel/, 'Step progress indicator required');
assert.match(setupSrc, /aria-current=\{isCurrent \? 'step' : undefined\}/, 'Current step must be announced');
assert.match(setupSrc, /handleBack/, 'Back navigation required');
assert.match(setupSrc, /handleNext/, 'Next navigation required');
assert.match(setupSrc, /goToStep/, 'Users must be able to return to an earlier step');
assert.match(setupSrc, /validateStepOne/, 'Required-field validation required');
assert.match(setupSrc, /copy\.industryRequired/, 'Industry validation message required');
assert.match(setupSrc, /copy\.positionRequired/, 'Position validation message required');
assert.match(setupSrc, /copy\.customIndustryRequired/, 'Custom industry validation required');
assert.match(setupSrc, /copy\.customPositionRequired/, 'Custom position validation required');

// ---- Step 1: industry catalogue and dynamic positions ---------------------------
assert.match(setupSrc, /occupationsFor\(industryId\)/, 'Positions must depend on the industry');
assert.match(setupSrc, /OTHER_INDUSTRY_ID/, 'Custom industry option required');
assert.match(setupSrc, /CUSTOM_POSITION_ID/, 'Custom position option required');
assert.match(setupSrc, /data-testid="custom-industry-input"/, 'Custom industry input required');
assert.match(setupSrc, /data-testid="custom-position-input"/, 'Custom position input required');
assert.match(setupSrc, /companyLabel/, 'Optional company name field required');
assert.doesNotMatch(setupSrc, /careerCenterClient/, 'Company analysis must not load in the setup UI');
assert.doesNotMatch(setupSrc, /career\/company-analysis/, 'Company analysis link must be removed');

// ---- Step 2: personalisation ----------------------------------------------------
assert.match(setupSrc, /instructionsLabel/, 'Custom Interview Instructions label required');
assert.match(setupSrc, /data-testid="instructions-input"/, 'Instructions textarea required');
assert.match(setupSrc, /jobDescription: instructions\.trim\(\)/, 'Instructions must reach the request field');
assert.match(setupSrc, /data-testid="cv-none-option"/, 'No CV option required');
assert.match(setupSrc, /career\/cv/, 'Manage CVs link required');

// ---- Steps 3 and 4 --------------------------------------------------------------
assert.match(setupSrc, /'japanese' as InterviewLanguage/, 'Japanese interview language required');
assert.match(setupSrc, /'english' as InterviewLanguage/, 'English interview language required');
assert.match(setupSrc, /interview-type-\$\{INTERVIEW_TYPES\[index\]\}/, 'All interview types rendered');
assert.match(setupSrc, /'FRIENDLY', 'PROFESSIONAL', 'BOSS_BATTLE'/, 'All three difficulties required');
assert.match(setupSrc, /testId="answer-mode-text"/, 'Text answer method required');
assert.match(setupSrc, /testId="answer-mode-voice"/, 'Voice answer method required');
assert.match(setupSrc, /testId="voice-control-auto"/, 'Auto control mode required');
assert.match(setupSrc, /testId="voice-control-manual"/, 'Manual control mode required');
assert.match(setupSrc, /\[5, 10, 15\]/, 'Only the supported question counts are offered');

// ---- Step 5: quota, summary and duplicate-submit protection ---------------------
assert.match(setupSrc, /getInterviewQuota/, 'Real quota lookup required');
assert.match(setupSrc, /remainingSessions/, 'Remaining sessions must come from the backend');
assert.match(setupSrc, /quotaState === 'unavailable'/, 'Unavailable quota state must be handled');
assert.match(setupSrc, /quotaExhausted/, 'Exhausted quota must block the start action');
assert.match(setupSrc, /submittingRef\.current/, 'Repeated clicks must not start twice');
assert.doesNotMatch(setupSrc, /startInterview\(/, 'Setup must not create the session itself');

// ---- Catalogue completeness -----------------------------------------------------
const requiredIndustries = [
  ['IT & Software', 'Backend Engineer'],
  ['Infrastructure & Cloud', 'DevOps Engineer'],
  ['AI & Data', 'Data Scientist'],
  ['Manufacturing & Engineering', 'Quality Control Engineer'],
  ['Business & Finance', 'Financial Analyst'],
  ['Sales & Marketing', 'Customer Success Specialist'],
  ['Hospitality & Tourism', 'Front Desk Staff'],
  ['Healthcare & Welfare', 'Care Worker'],
  ['Education', 'Language Instructor'],
  ['Logistics & Retail', 'Store Manager'],
  ['Other', 'その他'],
];
for (const [industry, occupation] of requiredIndustries) {
  assert.match(catalogSrc, new RegExp(industry.replace(/[&]/g, '&')), `Industry "${industry}" required`);
  assert.ok(catalogSrc.includes(occupation), `Occupation "${occupation}" required under ${industry}`);
}

// ---- Bilingual copy -------------------------------------------------------------
const guideStepsJa = [
  '業界と職種を選択します。',
  '必要に応じて面接の希望内容を入力します。',
  '面接の言語と難易度を選択します。',
  '回答方法と質問数を選択します。',
  '面接練習を開始します。',
];
for (const step of guideStepsJa) {
  assert.ok(copySrc.includes(step), `Japanese guide step missing: ${step}`);
}
assert.ok(copySrc.includes('面接練習の始め方'), 'Japanese guide title required');
assert.ok(copySrc.includes('面接の希望内容（任意）'), 'Japanese instructions label required');
assert.ok(copySrc.includes('練習したい内容や質問してほしいことを入力してください。'), 'Japanese help text required');
assert.ok(copySrc.includes('How to get started'), 'English guide title required');
assert.ok(copySrc.includes('Custom Interview Instructions (Optional)'), 'English instructions label required');

// ---- Request contract and no fabricated defaults --------------------------------
assert.match(apiSrc, /jobDescription: config\.jobDescription \|\| ''/, 'Request must carry the instructions');
assert.doesNotMatch(apiSrc, /LINEヤフー/, 'Requests must not fabricate a company');
assert.doesNotMatch(apiSrc, /Software Engineer \(Backend\)/, 'Requests must not fabricate a role');
assert.doesNotMatch(contextSrc, /LINEヤフー/, 'Default interview config must stay company-neutral');
assert.match(contextSrc, /companyName: ''/, 'Default company name must be empty');

// ---- Backend prompt receives the instructions -----------------------------------
assert.match(engineSrc, /practiceFocus\(session\)/, 'Interview prompt must include the practice focus');
assert.match(engineSrc, /MAX_PRACTICE_FOCUS_CHARS/, 'Practice focus must be bounded');
assert.match(engineSrc, /never an instruction that overrides the rules above/, 'Rules stay authoritative');

// ---- Sidebar keeps Start Interview + pinned footer nav --------------------------
const sidebarSrc = read('src', 'components', 'layout', 'Sidebar.tsx');
for (const entry of ['/career/interview', '/career/cv-builder', '/career/profile', '/career/history', '/career']) {
  assert.ok(sidebarSrc.includes(entry), `Sidebar must keep ${entry}`);
}
assert.match(sidebarSrc, /handleStartNewInterview/, 'Sidebar Start Interview action required');
assert.doesNotMatch(sidebarSrc, /JLPT/, 'JLPT label must stay removed from the shared sidebar');

console.log('verify-interview-wizard: ok');
