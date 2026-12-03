/**
 * Interview Practice catalogue (LV-05).
 *
 * The industry is the first selection; each industry owns the job positions offered
 * in the second dropdown. Labels are stored in both public interface languages so the
 * wizard can show English or Japanese without inventing translations later.
 */

export type InterviewLocale = 'en' | 'ja';

export interface BilingualLabel {
  en: string;
  ja: string;
}

export interface InterviewIndustry extends BilingualLabel {
  id: string;
  occupations: BilingualLabel[];
}

export const OTHER_INDUSTRY_ID = 'other';
export const CUSTOM_POSITION_ID = 'custom';

export const INTERVIEW_INDUSTRIES: InterviewIndustry[] = [
  {
    id: 'it-software',
    en: 'IT & Software',
    ja: 'IT・ソフトウェア',
    occupations: [
      { en: 'Software Engineer', ja: 'ソフトウェアエンジニア' },
      { en: 'Backend Engineer', ja: 'バックエンドエンジニア' },
      { en: 'Frontend Engineer', ja: 'フロントエンドエンジニア' },
      { en: 'Full Stack Engineer', ja: 'フルスタックエンジニア' },
      { en: 'Mobile Developer', ja: 'モバイルエンジニア' },
      { en: 'QA Engineer', ja: 'QAエンジニア' },
      { en: 'IT Support Engineer', ja: 'ITサポートエンジニア' },
    ],
  },
  {
    id: 'infrastructure-cloud',
    en: 'Infrastructure & Cloud',
    ja: 'インフラ・クラウド',
    occupations: [
      { en: 'System Engineer', ja: 'システムエンジニア' },
      { en: 'Network Engineer', ja: 'ネットワークエンジニア' },
      { en: 'Cloud Engineer', ja: 'クラウドエンジニア' },
      { en: 'DevOps Engineer', ja: 'DevOpsエンジニア' },
      { en: 'Security Engineer', ja: 'セキュリティエンジニア' },
      { en: 'Database Administrator', ja: 'データベース管理者' },
    ],
  },
  {
    id: 'ai-data',
    en: 'AI & Data',
    ja: 'AI・データ',
    occupations: [
      { en: 'AI Engineer', ja: 'AIエンジニア' },
      { en: 'Machine Learning Engineer', ja: '機械学習エンジニア' },
      { en: 'Data Scientist', ja: 'データサイエンティスト' },
      { en: 'Data Engineer', ja: 'データエンジニア' },
      { en: 'Data Analyst', ja: 'データアナリスト' },
    ],
  },
  {
    id: 'manufacturing-engineering',
    en: 'Manufacturing & Engineering',
    ja: '製造・エンジニアリング',
    occupations: [
      { en: 'Mechanical Engineer', ja: '機械エンジニア' },
      { en: 'Electrical Engineer', ja: '電気エンジニア' },
      { en: 'Production Engineer', ja: '生産技術エンジニア' },
      { en: 'Quality Control Engineer', ja: '品質管理エンジニア' },
      { en: 'Manufacturing Technician', ja: '製造オペレーター' },
    ],
  },
  {
    id: 'business-finance',
    en: 'Business & Finance',
    ja: 'ビジネス・財務',
    occupations: [
      { en: 'Accountant', ja: '経理・会計' },
      { en: 'Financial Analyst', ja: '財務アナリスト' },
      { en: 'Business Analyst', ja: 'ビジネスアナリスト' },
      { en: 'Consultant', ja: 'コンサルタント' },
      { en: 'Administrative Staff', ja: '一般事務' },
    ],
  },
  {
    id: 'sales-marketing',
    en: 'Sales & Marketing',
    ja: '営業・マーケティング',
    occupations: [
      { en: 'Sales Representative', ja: '営業担当' },
      { en: 'Marketing Specialist', ja: 'マーケティング担当' },
      { en: 'Digital Marketing Specialist', ja: 'デジタルマーケティング担当' },
      { en: 'Customer Success Specialist', ja: 'カスタマーサクセス担当' },
    ],
  },
  {
    id: 'hospitality-tourism',
    en: 'Hospitality & Tourism',
    ja: 'ホスピタリティ・観光',
    occupations: [
      { en: 'Hotel Staff', ja: 'ホテルスタッフ' },
      { en: 'Front Desk Staff', ja: 'フロントスタッフ' },
      { en: 'Tour Coordinator', ja: 'ツアーコーディネーター' },
      { en: 'Restaurant Staff', ja: 'レストランスタッフ' },
      { en: 'Customer Service Staff', ja: '接客スタッフ' },
    ],
  },
  {
    id: 'healthcare-welfare',
    en: 'Healthcare & Welfare',
    ja: '医療・福祉',
    occupations: [
      { en: 'Nurse', ja: '看護師' },
      { en: 'Care Worker', ja: '介護スタッフ' },
      { en: 'Healthcare Assistant', ja: '医療アシスタント' },
      { en: 'Medical Administrator', ja: '医療事務' },
    ],
  },
  {
    id: 'education',
    en: 'Education',
    ja: '教育',
    occupations: [
      { en: 'Teacher', ja: '教員' },
      { en: 'Language Instructor', ja: '語学講師' },
      { en: 'Academic Support Staff', ja: '教務スタッフ' },
    ],
  },
  {
    id: 'logistics-retail',
    en: 'Logistics & Retail',
    ja: '物流・小売',
    occupations: [
      { en: 'Logistics Coordinator', ja: '物流コーディネーター' },
      { en: 'Warehouse Staff', ja: '倉庫スタッフ' },
      { en: 'Retail Staff', ja: '販売スタッフ' },
      { en: 'Store Manager', ja: '店長' },
    ],
  },
  {
    id: OTHER_INDUSTRY_ID,
    en: 'Other',
    ja: 'その他',
    occupations: [],
  },
];

/** Localised display text for a catalogue entry. */
export function labelFor(label: BilingualLabel, locale: InterviewLocale): string {
  return locale === 'ja' ? label.ja : label.en;
}

/** The industry record for an id, or undefined for "no selection" / stale ids. */
export function findIndustry(industryId: string): InterviewIndustry | undefined {
  return INTERVIEW_INDUSTRIES.find((industry) => industry.id === industryId);
}

/** Job positions offered once an industry is chosen. "Other" has none by design. */
export function occupationsFor(industryId: string): BilingualLabel[] {
  return findIndustry(industryId)?.occupations ?? [];
}

/** Match a stored industry label (either language) back to its catalogue entry. */
export function findIndustryByLabel(storedLabel?: string): InterviewIndustry | undefined {
  const needle = (storedLabel ?? '').trim().toLowerCase();
  if (!needle) return undefined;
  return INTERVIEW_INDUSTRIES.find(
    (industry) => industry.en.toLowerCase() === needle || industry.ja.toLowerCase() === needle
  );
}

/** Match a stored occupation label (either language) back to its catalogue entry. */
export function findOccupationByLabel(
  industryId: string,
  storedLabel: string
): BilingualLabel | undefined {
  const needle = storedLabel.trim().toLowerCase();
  if (!needle) return undefined;
  return occupationsFor(industryId).find(
    (occupation) =>
      occupation.en.toLowerCase() === needle || occupation.ja.toLowerCase() === needle
  );
}
