import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { TronLogo } from '../components/common/TronLogo';
import { MarkdownContent } from '../components/common/MarkdownContent';
import { AiProfileSelector } from '../components/common/AiProfileSelector';
import { normalizeToPool } from '../config/aiPools';
import { ArrowUp, Loader2, Copy, Check, AlertCircle } from 'lucide-react';

export const ChatModePage: React.FC = () => {
  const {
    activeChatMessages,
    isChatSending,
    chatNotice,
    sendChatMessage,
    uiLanguage,
    addToast,
    backendStatus,
    chatSessions,
    activeChatId,
    updateSessionProfile,
    selectedAiPool,
    setSelectedAiPool,
    chatUsage,
  } = useApp();

  const activeSession = chatSessions.find((s) => s.id === activeChatId) || chatSessions[0];
  // The synthetic onboarding note is never real conversation history.
  const visibleMessages = activeChatMessages.filter((m) => m.id !== 'msg-welcome-ai');
  const isLocked = visibleMessages.length > 0 || !!activeSession?.locked;
  // Unlocked sessions follow the globally synced pool; locked sessions keep their own.
  const currentProfile = isLocked ? activeSession?.aiProfile || selectedAiPool : selectedAiPool;

  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, isChatSending]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = input.trim();
    if (!text || isChatSending) return;

    // Clear composer optimistically; restore on failure so the user never loses typed text.
    setInput('');
    const ok = await sendChatMessage(text);
    if (!ok) {
      setInput(text);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      addToast(
        uiLanguage === 'ja' ? 'クリップボードにコピーしました' : 'Message copied to clipboard',
        'info',
      );
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      addToast(
        uiLanguage === 'ja'
          ? 'コピーに失敗しました。手動で選択してコピーしてください。'
          : 'Copy failed. Select the text and copy manually.',
        'error',
      );
    }
  };

  const getPlaceholderText = () => {
    if (uiLanguage === 'ja') {
      return 'メッセージを入力してください... (Enterで送信, Shift+Enterで改行)';
    }
    return 'Message TRON AI... (Enter to send, Shift+Enter for new line)';
  };

  return (
    <div className="relative flex-1 flex flex-col max-w-4xl mx-auto w-full min-w-0 h-[calc(100dvh-5.25rem)] md:h-[calc(100dvh-6rem)] select-none">
      {/* Backend connection banner if offline */}
      {backendStatus === 'offline' && (
        <div className="mb-2 p-2.5 rounded-2xl bg-amber-50/90 border border-amber-200/80 text-amber-800 text-xs flex items-center justify-between gap-2 shadow-xs shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="min-w-0">
              <strong>{uiLanguage === 'ja' ? '接続できません:' : 'Temporarily unavailable:'}</strong>{' '}
              {uiLanguage === 'ja'
                ? 'TRON AIに接続できません。しばらくしてからお試しください。'
                : 'TRON AI is temporarily unavailable. Please try again.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="shrink-0 text-[10px] font-semibold text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-md hover:bg-amber-100"
          >
            {uiLanguage === 'ja' ? '再試行' : 'Retry'}
          </button>
        </div>
      )}

      {/* Chat Session Header — hidden on the empty welcome screen */}
      {visibleMessages.length > 0 && (
      <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-white/70 border border-[#E2EEF8] backdrop-blur-md mb-2 shrink-0 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-bold text-slate-700 truncate max-w-[240px] md:max-w-md">
            {activeSession?.title || 'New Conversation'}
          </span>
        </div>
        {isLocked && (
          <span className="text-[10px] text-slate-400 font-medium hidden sm:inline-flex items-center gap-1 shrink-0">
            <span>{uiLanguage === 'ja' ? 'セッション固定' : 'Session locked'}</span>
          </span>
        )}
      </div>
      )}

      {/* Main Chat Conversation Scroll Area */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2 py-3 space-y-4 chat-scroll-area">
        {visibleMessages.length === 0 ? (
          /* Empty state: original animated logo + concise welcome only */
          <div className="h-full min-h-[8rem] sm:min-h-[18rem] flex flex-col items-center justify-center text-center px-4 py-2 sm:py-6">
            <TronLogo size="xl" showGlow className="mb-4" />
            <h1 className="font-display text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
              TRON AI <span className="text-[#008CFF]">Chat</span>
            </h1>
            <p className="mt-2 text-sm md:text-base font-semibold text-slate-700">
              {uiLanguage === 'ja'
                ? '今日は何をお手伝いしましょうか？'
                : 'How can I help you today?'}
            </p>
            <p className="mt-2 text-xs md:text-sm text-slate-500 max-w-md leading-relaxed">
              {uiLanguage === 'ja'
                ? '学習、プログラミング、キャリア相談、日常の質問をAIがサポートします。'
                : 'Your AI assistant for learning, coding, career guidance and everyday questions.'}
            </p>
          </div>
        ) : (
          /* Message List Thread */
          visibleMessages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 max-w-3xl min-w-0 ${
                msg.role === 'user' ? 'ml-auto justify-end' : 'mr-auto justify-start'
              }`}
            >
              {msg.role === 'assistant' && (
                <div className="shrink-0 mt-1">
                  <TronLogo size="sm" showGlow={false} />
                </div>
              )}

              <div
                className={`group relative p-3.5 sm:p-4 rounded-2xl text-xs leading-relaxed min-w-0 max-w-[90%] md:max-w-[85%] overflow-hidden break-words ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-r from-[#008CFF] to-[#0066FF] text-white shadow-sm shadow-blue-500/20'
                    : 'bg-white/95 border border-[#E2EEF8] text-slate-800 shadow-xs'
                }`}
              >
                {/* Rich Markdown & Code Formatter */}
                <MarkdownContent
                  content={msg.content}
                  isUser={msg.role === 'user'}
                  truncated={msg.truncated}
                  finishReason={msg.finishReason}
                  search={msg.search}
                />

                {/* Message action controls */}
                <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-black/5 text-[10px] opacity-70">
                  <div className="flex items-center gap-2">
                    <span>
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {msg.language && (
                      <span className="uppercase text-[9px] font-mono bg-blue-50 text-blue-600 px-1 rounded">
                        {msg.language}
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => handleCopy(msg.id, msg.content)}
                    className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:underline transition-opacity ml-3"
                    title="Copy full message"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))
        )}

        {/* Typing indicator */}
        {isChatSending && (
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <TronLogo size="sm" showGlow />
            <div className="p-3.5 rounded-2xl bg-white border border-[#E2EEF8] flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
              <span>
                {uiLanguage === 'ja' ? 'TRON AIが回答を生成しています…' : 'TRON AI is generating a response…'}
              </span>
            </div>
          </div>
        )}

        {chatNotice && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{chatNotice}</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Bottom Floating Input Bar */}
      <div className="shrink-0 pt-2">
        {chatUsage.status === 'ready' && !chatUsage.unlimited && chatUsage.limit !== null && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-1.5 text-[11px] text-slate-500">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`font-semibold ${
                (chatUsage.remaining ?? 0) <= 0 ? 'text-rose-600' : 'text-slate-600'
              }`}>
                {uiLanguage === 'ja'
                  ? `チャット残り ${chatUsage.remaining}/${chatUsage.limit}`
                  : `Chats: ${chatUsage.remaining}/${chatUsage.limit}`}
              </span>
              {chatUsage.credits && (
                <span className={`font-semibold ${
                  chatUsage.credits.remaining <= 0 ? 'text-rose-600' : 'text-blue-600'
                }`}>
                  · {uiLanguage === 'ja'
                    ? `クレジット ${chatUsage.credits.remaining}/${chatUsage.credits.limit}`
                    : `Credits: ${chatUsage.credits.remaining}/${chatUsage.credits.limit}`}
                </span>
              )}
            </div>
            <span className="text-[10px] text-slate-400">
              {uiLanguage === 'ja'
                ? `${currentProfile}: ${chatUsage.creditCosts?.[currentProfile] ?? (currentProfile === 'QUICK' ? 1 : currentProfile === 'DEEP' ? 5 : 2)}cr`
                : `${currentProfile}: ${chatUsage.creditCosts?.[currentProfile] ?? (currentProfile === 'QUICK' ? 1 : currentProfile === 'DEEP' ? 5 : 2)} cr`}
            </span>
          </div>
        )}
        <form
          onSubmit={handleSubmit}
          className="relative flex items-center rounded-3xl bg-white/95 backdrop-blur-2xl border border-[#D6E6F7] shadow-lg shadow-blue-500/8 px-2 sm:px-4 py-1.5 sm:py-2 transition-all focus-within:border-[#008CFF] focus-within:ring-2 focus-within:ring-blue-500/20 gap-1 sm:gap-2"
        >
          {/* Quick / Balanced / Deep selector */}
          <AiProfileSelector
            selectedProfile={currentProfile}
            onChange={(p) => {
              const pool = normalizeToPool(p);
              setSelectedAiPool(pool);
              if (activeSession && !isLocked) {
                updateSessionProfile(activeSession.id, pool);
              }
            }}
            locked={isLocked}
            placement="top"
            compact
            className="shrink-0"
          />

          {/* Textarea Input (16px on mobile to prevent iOS Safari auto-zoom) */}
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={getPlaceholderText()}
            className="flex-1 min-w-0 bg-transparent border-none outline-none px-1 sm:px-2 text-base sm:text-sm text-slate-800 placeholder:text-slate-400 resize-none max-h-32"
          />

          {/* Submit Button */}
          <button
            type="submit"
            disabled={!input.trim() || isChatSending}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-tr from-[#008CFF] to-[#0066FF] text-white flex items-center justify-center shadow-md shadow-blue-500/25 hover:brightness-105 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed transition-all shrink-0 ml-0.5 sm:ml-1"
            title="Send"
          >
            {isChatSending ? (
              <Loader2 className="w-4 h-4 animate-spin text-white" />
            ) : (
              <ArrowUp className="w-4 h-4" />
            )}
          </button>
        </form>

        <p className="text-center text-[10px] sm:text-[11px] text-slate-400 mt-2 px-2 leading-relaxed [@media(max-height:520px)]:hidden">
          {uiLanguage === 'ja'
            ? 'TRON AIは大規模言語モデルを使用しており、リアルタイムのウェブ検索には対応していません。回答が不正確な場合や、情報が古い場合があります。'
            : 'TRON AI uses large language models without live web search. Responses may be inaccurate or outdated.'}
        </p>
      </div>
    </div>
  );
};
