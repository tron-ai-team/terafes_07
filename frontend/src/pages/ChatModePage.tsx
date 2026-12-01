import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowUp, Check, Copy, Loader2, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TronLogo } from '../components/common/TronLogo';
import { MarkdownContent } from '../components/common/MarkdownContent';
import { AiProfileSelector } from '../components/common/AiProfileSelector';
import { useUsage } from '../components/usage/Usage';

export function ChatModePage() {
  const { activeChatMessages, isChatSending, chatNotice, sendChatMessage, uiLocale, searchMode,
    setSearchMode, addToast, backendStatus, isLoadingChat, chatHistoryFailed, retryChatHistory, chatSessions, activeChatId, selectedAiPool, setSelectedAiPool } = useApp();
  const { refreshUsage } = useUsage();
  const ja = uiLocale === 'ja';
  const activeSession = chatSessions.find((session) => session.id === activeChatId);
  const locked = !!activeSession?.locked;
  const profile = locked ? activeSession?.aiProfile ?? selectedAiPool : selectedAiPool;
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftKey = activeChatId ?? '';
  const input = drafts[draftKey] ?? '';
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const autoFollow = useRef(true);
  const lastSession = useRef(activeChatId);
  const searchLabel = searchMode === 'auto' ? (ja ? '自動' : 'Auto') :
    searchMode === 'on' ? (ja ? 'オン' : 'On') : (ja ? 'オフ' : 'Off');

  useLayoutEffect(() => {
    const thread = threadRef.current;
    if (lastSession.current !== activeChatId) autoFollow.current = true;
    lastSession.current = activeChatId;
    if (thread && autoFollow.current) thread.scrollTop = thread.scrollHeight;
  }, [activeChatId, activeChatMessages.length, isChatSending]);

  useLayoutEffect(() => {
    const composer = composerRef.current;
    if (!composer) return;
    composer.style.height = 'auto';
    composer.style.height = Math.min(composer.scrollHeight, 144) + 'px';
  }, [input]);

  useEffect(() => {
    if (copiedId === null) return;
    const timer = window.setTimeout(() => setCopiedId(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    const text = input.trim();
    if (!text || isChatSending) return;
    autoFollow.current = true;
    setDrafts((previous) => ({ ...previous, [draftKey]: '' }));
    const sent = await sendChatMessage(text);
    if (!sent) {
      setDrafts((previous) => previous[draftKey] ? previous : { ...previous, [draftKey]: text });
    }
    refreshUsage('chat');
  };

  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
    } catch {
      addToast(ja ? 'コピーできませんでした。テキストを選択してコピーしてください。'
        : 'Could not copy. Select the text to copy it manually.', 'error');
    }
  };

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col">
      {backendStatus === 'offline' && (
        <div role="status" className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl bg-tron-warning-bg p-3 text-sm text-tron-warning">
          <span>{ja ? 'TRON AI に接続できません。' : 'TRON AI is temporarily unavailable.'}</span>
          <button type="button" className="tron-control" onClick={() => window.location.reload()}>{ja ? '再試行' : 'Retry'}</button>
        </div>
      )}
      {activeChatMessages.length > 0 && <h1 className="mb-1 truncate px-1 font-display text-base font-semibold">
        {activeSession?.title || (ja ? 'チャット' : 'Chat')}
      </h1>}
      <div ref={threadRef} role="log" aria-label={ja ? '会話' : 'Conversation'}
        className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-1 py-2 sm:px-3"
        onScroll={(event) => {
          const area = event.currentTarget;
          autoFollow.current = area.scrollHeight - area.scrollTop - area.clientHeight < 100;
        }}>
        {isLoadingChat && <p role="status" className="p-3 text-tron-muted">{ja ? '会話を読み込み中…' : 'Loading conversation…'}</p>}
        {chatHistoryFailed && <div role="alert" className="rounded-xl bg-tron-warning-bg p-3 text-sm text-tron-warning">
          <p>{ja ? '会話の履歴を取得できませんでした。' : 'Could not load conversation history.'}</p>
          <button type="button" className="tron-control mt-2" onClick={retryChatHistory}>{ja ? '再試行' : 'Retry'}</button>
        </div>}
        {!isLoadingChat && !chatHistoryFailed && activeChatMessages.length === 0 && (
          <div className="flex min-h-full flex-col items-center justify-center px-3 py-6 text-center">
            <TronLogo size="lg" className="mb-4" />
            <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-5xl">TRON AI</h1>
            <p className="mt-2 text-tron-muted">{ja ? '今日はどのようなお手伝いができますか？' : 'How can I help you today?'}</p>
          </div>
        )}
        {activeChatMessages.map((message) => {
          const own = message.role === 'user';
          return <article key={message.id} aria-label={own ? (ja ? 'あなた' : 'You') : 'TRON AI'}
            className={`flex min-w-0 gap-2 sm:gap-3 ${own ? 'justify-end' : 'justify-start'}`}>
            {!own && <span className="hidden shrink-0 sm:inline"><TronLogo size="sm" /></span>}
            <div className={`min-w-0 max-w-full rounded-2xl border border-tron-line px-3 py-2.5 text-sm [overflow-wrap:anywhere] sm:max-w-[90%] sm:px-4 sm:text-base ${own ? 'bg-tron-selected' : 'bg-tron-raised'}`}>
              <MarkdownContent content={message.content} isUser={own} truncated={message.truncated}
                finishReason={message.finishReason} search={message.search} />
              <div className="mt-2 flex items-center justify-between gap-2 text-xs text-tron-muted">
                <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleTimeString(ja ? 'ja-JP' : 'en-GB', {
                  hour: '2-digit', minute: '2-digit',
                })}</time>
                <button type="button" onClick={() => { void copy(message.id, message.content); }}
                  className="inline-flex min-h-8 items-center gap-1 rounded-md px-2 hover:bg-tron-well"
                  aria-label={copiedId === message.id ? (ja ? 'コピーしました' : 'Copied') : (ja ? 'メッセージをコピー' : 'Copy message')}>
                  {copiedId === message.id ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                </button>
              </div>
            </div>
          </article>;
        })}
        {isChatSending && <p role="status" className="flex items-center gap-2 px-2 text-sm text-tron-muted">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          {ja ? '回答を生成しています…' : 'TRON AI is responding…'}
        </p>}
        {chatNotice && <p role="alert" className="flex items-center gap-2 rounded-xl bg-tron-warning-bg p-3 text-sm text-tron-warning">
          <AlertCircle size={17} className="shrink-0" aria-hidden="true" />{chatNotice}
        </p>}
      </div>
      <form onSubmit={submit} className="tron-panel mt-2 shrink-0 p-2.5 sm:p-3">
        <label className="sr-only" htmlFor="chat-composer">{ja ? 'メッセージ' : 'Message'}</label>
        <textarea id="chat-composer" ref={composerRef} rows={1} value={input}
          onChange={(event) => setDrafts((previous) => ({ ...previous, [draftKey]: event.target.value }))}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
              event.preventDefault();
              void submit();
            }
          }}
          placeholder={ja ? 'TRON AI にメッセージを入力' : 'Message TRON AI'}
          className="block w-full resize-none rounded-md bg-transparent px-1.5 py-1 text-base text-tron-ink placeholder:text-tron-muted" />
        <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:gap-2">
          <AiProfileSelector selectedProfile={profile} onChange={setSelectedAiPool} locked={locked} compact placement="top" />
          <button type="button" className="tron-control inline-flex gap-1.5"
            aria-label={ja ? `ウェブ検索 · ${searchLabel}` : `Web search · ${searchLabel}`}
            onClick={() => setSearchMode(searchMode === 'off' ? 'auto' : searchMode === 'auto' ? 'on' : 'off')}>
            <Search size={15} aria-hidden="true" /><span>{searchLabel}</span>
          </button>
          <button type="submit" disabled={!input.trim() || isChatSending || isLoadingChat || chatHistoryFailed} className="tron-primary ml-auto px-2.5"
            title={ja ? '送信' : 'Send'} aria-label={ja ? '送信' : 'Send'}>
            {isChatSending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <ArrowUp size={20} aria-hidden="true" />}
          </button>
        </div>
      </form>
    </div>
  );
}
