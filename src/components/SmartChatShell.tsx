import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Copy,
  LayoutGrid,
  Send,
  Trash2,
  X,
  ArrowUpRight,
  ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export interface SmartChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  error?: boolean;
  quickReplies?: string[];
}

export interface SmartInsightCard {
  type: string;
  title: string;
  detail: string;
  tone?: 'default' | 'danger' | 'success' | 'warning';
  prompt?: string;
}

export interface SmartHeaderAction {
  label: string;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  variant?: 'accent' | 'neutral';
}

interface SmartChatShellProps {
  title: string;
  subtitle: string;
  avatarIcon: React.ComponentType<{ className?: string }>;
  welcomeTitle: string;
  welcomeBody: string;
  welcomeButtons: string[];
  suggestedPrompts: string[];
  placeholder: string;
  messages: SmartChatMessage[];
  loading: boolean;
  onSend: (question: string) => void;
  onClear: () => void;
  insights: SmartInsightCard[];
  insightsHeading: string;
  headerActions?: SmartHeaderAction[];
}

function formatNowTime(): string {
  try {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function createChatMessage(
  role: 'user' | 'assistant',
  content: string,
  extra?: Partial<Pick<SmartChatMessage, 'error' | 'quickReplies'>>,
): SmartChatMessage {
  return {
    id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    role,
    content,
    timestamp: formatNowTime(),
    ...extra,
  };
}

function renderInlineEmphasis(text: string): React.ReactNode {
  const tokens = text.split(/(\*\*[^*]+\*\*|\[SAFE\]|\[CAUTION\]|\[OVER BUDGET\]|\[WARNING\]|\[CRITICAL\]|\[SHORTFALL\]|\[NOT SAFE\]|\[HEALTHY\])/gi);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**')) {
      return (
        <strong key={i} className="font-bold text-slate-950 dark:text-white">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    const upper = tok.toUpperCase();
    if (upper === '[SAFE]' || upper === '[HEALTHY]') {
      return (
        <span
          key={i}
          className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold tracking-wide align-middle"
        >
          {upper.slice(1, -1)}
        </span>
      );
    }
    if (upper === '[CAUTION]' || upper === '[WARNING]') {
      return (
        <span
          key={i}
          className="inline-block px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold tracking-wide align-middle"
        >
          {upper.slice(1, -1)}
        </span>
      );
    }
    if (upper === '[OVER BUDGET]' || upper === '[CRITICAL]' || upper === '[SHORTFALL]' || upper === '[NOT SAFE]') {
      return (
        <span
          key={i}
          className="inline-block px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-300 text-[10px] font-bold tracking-wide align-middle"
        >
          {upper.slice(1, -1)}
        </span>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

function StructuredAssistantText({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1 text-[13px] leading-relaxed text-slate-800 dark:text-slate-100 break-words">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={idx} className="h-1.5" />;
        }

        // Heading-like divider line
        if (line.startsWith('###') || (line.endsWith(':') && line.length <= 54 && !line.includes('₹'))) {
          return (
            <p
              key={idx}
              className="pt-1 text-[12px] font-bold text-[#008069] dark:text-[#00A884] tracking-tight"
            >
              {line.replace(/^#+\s*/, '')}
            </p>
          );
        }

        // Bullet line
        if (/^([-•*]|\d+[.)])\s+/.test(line)) {
          const cleaned = line.replace(/^([-•*]|\d+[.)])\s+/, '');
          const bulletMarker = line.match(/^(\d+[.)])/)?.[1];
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="text-[#00A884] font-bold shrink-0 text-[12px] leading-relaxed">
                {bulletMarker ?? '•'}
              </span>
              <span className="flex-1 min-w-0">{renderInlineEmphasis(cleaned)}</span>
            </div>
          );
        }

        // Structured Key: Value line (especially currency/numbers)
        const kvMatch = line.match(/^([^:]{2,36}):\s+(.+)$/);
        if (kvMatch) {
          const [, k, v] = kvMatch;
          const isNumericValue = /[₹\d%/.]/.test(v) && v.length <= 36;
          if (isNumericValue) {
            return (
              <div
                key={idx}
                className="flex items-baseline justify-between gap-3 py-0.5 border-b border-slate-100/90 dark:border-slate-700/40 last:border-b-0"
              >
                <span className="text-[12px] text-slate-500 dark:text-slate-400 shrink-0">
                  {k.trim()}
                </span>
                <span className="text-[12.5px] font-semibold font-mono tabular-nums text-slate-900 dark:text-white text-right">
                  {renderInlineEmphasis(v.trim())}
                </span>
              </div>
            );
          }
        }

        return (
          <p key={idx} className="text-[13px] leading-relaxed">
            {renderInlineEmphasis(line)}
          </p>
        );
      })}
    </div>
  );
}

export function SmartChatShell({
  title,
  subtitle,
  avatarIcon: AvatarIcon,
  welcomeTitle,
  welcomeBody,
  welcomeButtons,
  suggestedPrompts,
  placeholder,
  messages,
  loading,
  onSend,
  onClear,
  insights,
  insightsHeading,
  headerActions = [],
}: SmartChatShellProps) {
  const [input, setInput] = useState('');
  const [promptsOpen, setPromptsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const feedEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const handleSubmit = (text: string) => {
    const clean = text.trim();
    if (!clean || loading) return;
    setInput('');
    setPromptsOpen(false);
    onSend(clean);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      // Clipboard may be blocked in some contexts
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
      {/* Main WhatsApp-Style Chat Window */}
      <section
        aria-label={title}
        className="lg:col-span-8 flex flex-col rounded-2xl overflow-hidden border border-slate-200/90 dark:border-slate-800 shadow-[0_6px_28px_-12px_rgba(15,23,42,0.16)] bg-[#EFEAE2] dark:bg-[#0B141A] h-[calc(100dvh-232px)] min-h-[450px] max-h-[760px] lg:h-[calc(100dvh-148px)]"
      >
        {/* WhatsApp Contact Header */}
        <header className="px-3 sm:px-4 py-2.5 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-slate-200/80 dark:border-slate-700/60 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative w-10 h-10 rounded-full bg-[#00A884] text-white flex items-center justify-center shrink-0 shadow-xs">
              <AvatarIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[14px] sm:text-[15px] font-bold text-slate-900 dark:text-white truncate leading-tight">
                {title}
              </h1>
              <p className="text-[11px] font-medium text-[#008069] dark:text-[#00A884] truncate leading-tight">
                {loading ? 'calculating...' : subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {headerActions.map((act) => {
              const ActionIcon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  title={act.label}
                  className={`interactive-press inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] font-semibold transition-colors ${
                    act.variant === 'accent'
                      ? 'bg-[#00A884]/15 text-[#00745C] dark:text-[#52D9BA] hover:bg-[#00A884]/25'
                      : 'bg-white/80 dark:bg-[#2A3942] text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-[#354650]'
                  }`}
                >
                  <ActionIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline whitespace-nowrap">{act.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setPromptsOpen((v) => !v)}
              aria-label="Toggle quick prompts"
              title="Quick Prompts"
              className={`interactive-press p-2 rounded-full transition-colors ${
                promptsOpen
                  ? 'bg-[#00A884] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#2A3942]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                aria-label="Clear chat"
                title="Clear Chat"
                className="interactive-press p-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-red-100/80 dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-400 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Scrollable WhatsApp Wallpaper Feed */}
        <div className="flex-1 overflow-y-auto wa-chat-bg px-3 sm:px-5 py-4 space-y-3">
          {/* Date Divider Chip */}
          <div className="flex justify-center">
            <span className="px-3 py-1 rounded-lg bg-white/90 dark:bg-[#182229] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 shadow-[0_1px_1px_rgba(0,0,0,0.06)]">
              Today
            </span>
          </div>

          {/* Persistent Welcome Message with Interactive WhatsApp Buttons */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-start max-w-[92%] sm:max-w-[78%]"
          >
            <div className="wa-bubble-in relative rounded-2xl bg-white dark:bg-[#202C33] px-3.5 py-2.5 shadow-[0_1px_1.5px_rgba(11,20,26,0.13)] text-slate-800 dark:text-slate-100">
              <p className="text-[13.5px] font-bold text-slate-950 dark:text-white">
                {welcomeTitle}
              </p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                {welcomeBody}
              </p>
              <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-slate-400 tabular-nums">
                <span>Deterministic · Live DB</span>
              </div>
            </div>

            {/* WhatsApp-style Interactive Reply Buttons */}
            <div className="mt-1.5 w-full grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {welcomeButtons.map((btnLabel) => (
                <button
                  key={btnLabel}
                  type="button"
                  disabled={loading}
                  onClick={() => handleSubmit(btnLabel)}
                  className="interactive-press flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/95 dark:bg-[#202C33] hover:bg-[#E7F8F3] dark:hover:bg-[#1E3B37] text-[#008069] dark:text-[#52D9BA] text-[12px] font-semibold shadow-[0_1px_1.5px_rgba(11,20,26,0.1)] transition-colors text-left disabled:opacity-50"
                >
                  <span className="truncate">{btnLabel}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                </button>
              ))}
            </div>
          </motion.div>

          {/* Conversation Messages */}
          <AnimatePresence initial={false}>
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`group relative max-w-[90%] sm:max-w-[78%] rounded-2xl px-3.5 py-2.5 shadow-[0_1px_1.5px_rgba(11,20,26,0.13)] ${
                      isUser
                        ? 'wa-bubble-out bg-[#D9FDD3] dark:bg-[#005C4B] text-slate-900 dark:text-white'
                        : msg.error
                          ? 'wa-bubble-in bg-red-50 dark:bg-red-950/70 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-200'
                          : 'wa-bubble-in bg-white dark:bg-[#202C33] text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {isUser ? (
                      <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap break-words pr-1">
                        {msg.content}
                      </p>
                    ) : msg.error ? (
                      <p className="text-[13px] leading-relaxed whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                    ) : (
                      <StructuredAssistantText content={msg.content} />
                    )}

                    {/* Message Meta Footer */}
                    <div className="mt-1.5 flex items-center justify-end gap-1.5">
                      {!isUser && !msg.error && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.content)}
                          aria-label="Copy answer"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors mr-auto"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-[#00A884]" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy
                            </>
                          )}
                        </button>
                      )}
                      <span
                        className={`text-[10px] tabular-nums ${
                          isUser ? 'text-slate-600/80 dark:text-emerald-100/75' : 'text-slate-400'
                        }`}
                      >
                        {msg.timestamp}
                      </span>
                      {isUser && <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB] shrink-0" />}
                    </div>
                  </div>

                  {/* Follow-up Quick Buttons under assistant answer */}
                  {!isUser && msg.quickReplies && msg.quickReplies.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[90%] sm:max-w-[78%]">
                      {msg.quickReplies.map((qr) => (
                        <button
                          key={`${msg.id}-${qr}`}
                          type="button"
                          disabled={loading}
                          onClick={() => handleSubmit(qr)}
                          className="interactive-press px-2.5 py-1.5 rounded-full bg-white/95 dark:bg-[#202C33] hover:bg-[#E7F8F3] dark:hover:bg-[#1E3B37] text-[#008069] dark:text-[#52D9BA] text-[11px] font-semibold shadow-[0_1px_1px_rgba(0,0,0,0.08)] transition-colors"
                        >
                          {qr}
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>

          {/* Animated Typing Indicator */}
          {loading && (
            <div className="flex items-start">
              <div className="wa-bubble-in rounded-2xl bg-white dark:bg-[#202C33] px-4 py-3 shadow-[0_1px_1.5px_rgba(11,20,26,0.13)] flex items-center gap-1.5">
                <span className="wa-dot w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500" />
                <span className="wa-dot w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500" />
                <span className="wa-dot w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500" />
              </div>
            </div>
          )}

          <div ref={feedEndRef} />
        </div>

        {/* Expandable Quick Prompts Sheet */}
        <AnimatePresence>
          {promptsOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="bg-[#F0F2F5] dark:bg-[#182229] border-t border-slate-200/80 dark:border-slate-700/60 overflow-hidden shrink-0"
            >
              <div className="p-3 max-h-52 overflow-y-auto">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Tap a Quick Prompt
                  </p>
                  <button
                    type="button"
                    onClick={() => setPromptsOpen(false)}
                    className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-[#2A3942]"
                    aria-label="Close quick prompts"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {suggestedPrompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      disabled={loading}
                      onClick={() => handleSubmit(p)}
                      className="interactive-press flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#202C33] hover:bg-[#E7F8F3] dark:hover:bg-[#1E3B37] border border-slate-200/70 dark:border-slate-700/60 text-left text-[12px] font-medium text-slate-800 dark:text-slate-100 transition-colors"
                    >
                      <span className="truncate">{p}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0 text-[#00A884]" />
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scrollable Quick Reply Chip Strip */}
        <div className="px-2.5 pt-2 pb-1 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-slate-200/70 dark:border-slate-700/50 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {suggestedPrompts.slice(0, 6).map((p) => (
            <button
              key={`strip-${p}`}
              type="button"
              disabled={loading}
              onClick={() => handleSubmit(p)}
              className="interactive-press px-3 py-1 rounded-full bg-white dark:bg-[#2A3942] hover:bg-[#E7F8F3] dark:hover:bg-[#1E3B37] border border-slate-200/80 dark:border-slate-600/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors"
            >
              {p}
            </button>
          ))}
        </div>

        {/* WhatsApp Bottom Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit(input);
          }}
          className="px-2.5 sm:px-3 py-2.5 bg-[#F0F2F5] dark:bg-[#202C33] flex items-center gap-2 shrink-0"
        >
          <div className="flex-1 flex items-center gap-2 bg-white dark:bg-[#2A3942] rounded-full px-3.5 py-2 shadow-[0_1px_1px_rgba(0,0,0,0.06)] border border-slate-200/60 dark:border-transparent focus-within:ring-2 focus-within:ring-[#00A884]/35 transition-shadow">
            <button
              type="button"
              onClick={() => setPromptsOpen((v) => !v)}
              aria-label="Open quick prompts"
              className="text-slate-400 hover:text-[#00A884] transition-colors shrink-0"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={placeholder}
              className="flex-1 min-w-0 bg-transparent text-[13.5px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="interactive-press w-11 h-11 rounded-full bg-[#00A884] hover:bg-[#008F6F] text-white flex items-center justify-center shrink-0 shadow-sm disabled:opacity-45 disabled:hover:bg-[#00A884] transition-colors"
          >
            <Send className="w-4 h-4 ml-0.5" />
          </button>
        </form>
      </section>

      {/* Right Live Insights & Quick Prompts Sidebar (Desktop right, Mobile below chat) */}
      <aside className="lg:col-span-4 space-y-3.5">
        <div className="px-1 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {insightsHeading}
          </h2>
          <span className="text-[11px] font-medium text-[#008069] dark:text-[#00A884]">
            Live snapshot
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
          {insights.map((ins, i) => {
            const toneClass =
              ins.tone === 'danger'
                ? 'border-red-200/90 dark:border-red-900/70 bg-red-50/50 dark:bg-red-950/20'
                : ins.tone === 'success'
                  ? 'border-emerald-200/90 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/20'
                  : 'border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900';

            const labelClass =
              ins.tone === 'danger'
                ? 'text-red-600 dark:text-red-400'
                : ins.tone === 'success'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-[#008069] dark:text-[#00A884]';

            const content = (
              <>
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-[10.5px] font-bold uppercase tracking-[0.06em] ${labelClass}`}>
                    {ins.type}
                  </p>
                  {ins.prompt && (
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#00A884] transition-colors shrink-0" />
                  )}
                </div>
                <h3 className="mt-1.5 text-sm font-bold text-slate-950 dark:text-white leading-snug">
                  {ins.title}
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {ins.detail}
                </p>
              </>
            );

            return ins.prompt ? (
              <button
                key={`${ins.title}-${i}`}
                type="button"
                disabled={loading}
                onClick={() => handleSubmit(ins.prompt!)}
                className={`interactive-card interactive-press group w-full text-left rounded-2xl border p-4 ${toneClass}`}
              >
                {content}
              </button>
            ) : (
              <div key={`${ins.title}-${i}`} className={`rounded-2xl border p-4 ${toneClass}`}>
                {content}
              </div>
            );
          })}
        </div>

        {/* Desktop Full Quick Prompts Card */}
        <div className="hidden lg:block rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            More Smart Questions
          </p>
          <div className="space-y-1">
            {suggestedPrompts.slice(0, 8).map((p) => (
              <button
                key={`side-${p}`}
                type="button"
                disabled={loading}
                onClick={() => handleSubmit(p)}
                className="interactive-press w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#E7F8F3] dark:hover:bg-[#1E3B37] hover:text-[#00745C] dark:hover:text-[#52D9BA] transition-colors"
              >
                <span className="truncate">{p}</span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
