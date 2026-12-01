import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { THEME_OPTIONS, type Theme } from '../context/useTheme';
import { SUPPORTED_LANGUAGES } from '../utils/languageResolver';
import { GlobalAiModeSelector } from '../components/common/GlobalAiModeSelector';
import { UsageSummary } from '../components/usage/Usage';
import type { ReactNode } from 'react';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="tron-panel min-w-0 p-4 sm:p-5">
    <h2 className="mb-3 font-display text-lg font-semibold">{title}</h2>
    {children}
  </section>;
}

export function SettingsPage() {
  const { user, uiLocale, selectedLanguage, setSelectedLanguage, theme, setTheme,
    standaloneVoiceMode, setStandaloneVoiceMode, preferencesSyncFailed, logout } = useApp();
  const ja = uiLocale === 'ja';
  const themeLabels: Record<Theme, string> = {
    light: ja ? 'ライト' : 'Light',
    dark: ja ? 'ダーク' : 'Dark',
    system: ja ? '端末設定に従う' : 'System',
  };
  const providers = user?.authProviders?.map((provider) => provider === 'GOOGLE' ? 'Google'
    : provider === 'PASSWORD' ? (ja ? 'パスワード' : 'Password') : null).filter(Boolean);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{ja ? '設定' : 'Settings'}</h1>
      {preferencesSyncFailed && <p role="status" className="rounded-lg bg-tron-warning-bg p-3 text-sm text-tron-warning">
        {ja ? 'この端末に保存しました。アカウントとの同期に失敗しました。'
          : 'Saved on this device. Account sync could not be completed.'}
      </p>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title={ja ? 'アカウント' : 'Account'}>
          <p className="break-words font-medium">{user?.name}</p>
          <p className="break-all text-sm text-tron-muted">{user?.email}</p>
          {providers?.length ? <p className="mt-2 text-sm text-tron-muted">{ja ? '認証方法' : 'Sign-in method'} · {providers.join(' / ')}</p> : null}
          <Link className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-tron-ink-accent underline underline-offset-4" to="/profile">
            {ja ? 'プロフィールを表示' : 'View profile'}
          </Link>
        </Section>
        <Section title={ja ? '外観' : 'Appearance'}>
          <div role="group" aria-label={ja ? 'カラーテーマ' : 'Color theme'} className="flex flex-wrap gap-2">
            {THEME_OPTIONS.map((option) => <button key={option} type="button" aria-pressed={theme === option}
              className="tron-control aria-pressed:bg-tron-selected aria-pressed:text-tron-ink-accent"
              onClick={() => setTheme(option)}>{themeLabels[option]}</button>)}
          </div>
        </Section>
        <Section title={ja ? 'AI体験' : 'AI experience'}>
          <GlobalAiModeSelector />
          <p className="mt-2 text-sm text-tron-muted">{ja ? '新しいチャットと音声セッションに適用されます。'
            : 'Applies to new chat and voice sessions.'}</p>
        </Section>
        <Section title={ja ? '言語' : 'Language'}>
          <div role="group" aria-label={ja ? '表示言語' : 'Display language'} className="flex flex-wrap gap-2">
            {SUPPORTED_LANGUAGES.map((language) => <button key={language.code} type="button" lang={language.code}
              aria-pressed={selectedLanguage === language.code} className="tron-control aria-pressed:bg-tron-selected aria-pressed:text-tron-ink-accent"
              onClick={() => setSelectedLanguage(language.code)}>{language.nativeName}</button>)}
          </div>
          <p className="mt-2 text-sm text-tron-muted">{ja ? '画面表示と新しい会話の既定の言語です。' : 'Sets the interface and the default for new conversations.'}</p>
        </Section>
        <Section title={ja ? '音声とマイク' : 'Voice & audio'}>
          <p className="mb-2 text-sm text-tron-muted">{ja ? '音声チャットの開始モード' : 'Default standalone voice mode'}</p>
          <div role="group" aria-label={ja ? '既定の音声モード' : 'Default voice mode'} className="flex flex-wrap gap-2">
            {(['auto', 'manual'] as const).map((mode) => <button key={mode} type="button"
              aria-pressed={standaloneVoiceMode === mode} className="tron-control aria-pressed:bg-tron-selected aria-pressed:text-tron-ink-accent"
              onClick={() => setStandaloneVoiceMode(mode)}>
              {mode === 'auto' ? (ja ? '自動' : 'Auto') : (ja ? '手動' : 'Manual')}
            </button>)}
          </div>
          <Link to="/help#voice" className="mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-tron-ink-accent underline underline-offset-4">
            {ja ? 'マイクの許可と音声再生のヘルプ' : 'Microphone permissions and playback help'}
          </Link>
        </Section>
        <Section title={ja ? '利用状況と上限' : 'Usage & limits'}><UsageSummary /></Section>
        <Section title={ja ? 'プライバシーとセキュリティ' : 'Privacy & security'}>
          <p className="mb-3 text-sm text-tron-muted">{ja ? 'このブラウザーのログインセッションを終了します。' : 'End your sign-in session on this browser.'}</p>
          <button type="button" className="tron-control text-tron-danger" onClick={() => { void logout(); }}>
            {ja ? 'ログアウト' : 'Sign out'}
          </button>
        </Section>
      </div>
    </div>
  );
}
