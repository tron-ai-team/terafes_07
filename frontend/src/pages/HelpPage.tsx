import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';

export function HelpPage() {
  const { uiLocale } = useApp();
  const ja = uiLocale === 'ja';
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#voice') document.getElementById('voice')?.scrollIntoView({ block: 'start' });
  }, [hash]);

  const difficulty = ja ? [
    ['フレンドリー', '練習を始めたばかりの方向け。ヒントを交えながら進みます。'],
    ['プロフェッショナル', '実際の面接を想定した質問と、回答に応じた追加質問があります。'],
    ['ボスバトル', '難しい質問や深掘りに対応する練習ができます。'],
  ] : [
    ['Friendly', 'A supportive pace with hints as needed.'],
    ['Professional', 'Realistic interview questions and follow-ups based on your answers.'],
    ['Boss Battle', 'More challenging questions and deeper follow-ups.'],
  ];

  return (
    <article className="mx-auto w-full max-w-4xl space-y-5 text-base leading-relaxed">
      <header>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{ja ? 'ヘルプ' : 'Help'}</h1>
        <p className="mt-2 text-tron-muted">{ja ? 'チャット、音声、面接練習は英語と日本語に対応しています。'
          : 'Chat, Voice, and Interview Practice support English and Japanese.'}</p>
      </header>
      <section id="voice" className="tron-panel scroll-mt-4 p-4 sm:p-6">
        <h2 className="font-display text-xl font-semibold">{ja ? '音声とマイク' : 'Voice and microphone'}</h2>
        <p className="mt-2 text-tron-muted">{ja ? '音声チャットでは自由に会話できます。音声面接では質問を聞いて回答します。'
          : 'Use standalone Voice for a conversation. In voice interviews, listen to each interview question and answer aloud.'}</p>
        <dl className="my-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-tron-line bg-tron-well p-3">
            <dt className="font-semibold">{ja ? '自動モード' : 'Auto mode'}</dt>
            <dd className="text-tron-muted">{ja ? '話し終わって少し間を置くと、録音が自動で送信されます。' : 'Pause after speaking to send your recording automatically.'}</dd>
          </div>
          <div className="rounded-lg border border-tron-line bg-tron-well p-3">
            <dt className="font-semibold">{ja ? '手動モード' : 'Manual mode'}</dt>
            <dd className="text-tron-muted">{ja ? 'ボタンで録音を開始・終了します。手動の音声面接では、文字起こしを確認してから回答を送信できます。'
              : 'Start and stop recording with the microphone controls. In manual voice interviews, review the transcript before submitting it.'}</dd>
          </div>
        </dl>
        <h3 className="font-semibold">{ja ? '録音や再生ができない場合' : 'If recording or playback fails'}</h3>
        <ul className="my-2 list-disc space-y-2 ps-5 text-tron-muted">
          <li>{ja ? 'ブラウザーのサイト設定でマイクを許可し、端末の入力先を確認してください。' : 'Allow microphone access in your browser’s site settings, then check the selected input device.'}</li>
          <li>{ja ? '再生ボタンが表示されたらタップしてください。音量と出力先を確認し、必要に応じてもう一度再生してください。'
            : 'If a Play button appears, tap it. Check your volume and output device, then try replaying the audio.'}</li>
          <li>{ja ? '最新版の Chrome、Edge、Safari をお試しください。マイクが使えない場合はテキストで続けられます。'
            : 'Use a current version of Chrome, Edge, or Safari. If microphone access is unavailable, continue by text.'}</li>
        </ul>
      </section>
      <section className="tron-panel p-4 sm:p-6">
        <h2 className="font-display text-xl font-semibold">{ja ? '面接練習' : 'Interview practice'}</h2>
        <dl className="mt-3 space-y-3">
          {difficulty.map(([name, detail]) => <div key={name}>
            <dt className="font-semibold">{name}</dt><dd className="text-tron-muted">{detail}</dd>
          </div>)}
        </dl>
        <p className="mt-4 text-tron-muted">{ja ? '面接ダッシュボードや設定で、本日の残り回数と更新時刻を確認できます。面接履歴では、途中の面接を再開したり、完了した面接の結果を確認したりできます。'
          : 'Check your daily allowance and reset time in the interview dashboard or Settings. Use Interview history to resume an unfinished session or open a completed session’s results.'}</p>
        <p className="mt-2 text-tron-muted">{ja ? '完了した面接では、フィードバックを確認できます。スコアは評価が利用できる場合に表示されます。結果画面からレポートを PDF でダウンロードできます。'
          : 'Completed sessions include feedback. Scores appear when scoring is available, and you can download a PDF report from the results page.'}</p>
        <Link className="mt-3 inline-flex min-h-10 items-center font-semibold text-tron-ink-accent underline underline-offset-4" to="/career/history">
          {ja ? '面接履歴を開く' : 'Open interview history'}
        </Link>
      </section>
    </article>
  );
}
