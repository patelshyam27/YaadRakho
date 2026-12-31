import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { formatCurrencyFromPaise, formatReadableShortDate } from '../shared/calculations.ts';
import type {
  ExpenseSplitItem,
  SplitParticipantItem,
  SplitsSummary,
  TelegramConfigStatus,
} from '../shared/types.ts';

const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/;

function buildSafeUpiPayHref(params: {
  pa: string | null | undefined;
  pn: string;
  amountPaise: number;
  note: string;
}): string | null {
  const pa = (params.pa || '').trim();
  if (!UPI_VPA_REGEX.test(pa)) return null;
  const qs = new URLSearchParams({
    pa,
    pn: params.pn.slice(0, 60),
    am: (params.amountPaise / 100).toFixed(2),
    cu: 'INR',
    tn: params.note.slice(0, 80),
  });
  return `upi://pay?${qs.toString()}`;
}

interface SplitsViewProps {
  splits: ExpenseSplitItem[];
  summary: SplitsSummary;
  userUpiId: string | null;
  userName: string;
  telegramStatus: TelegramConfigStatus | null;
  onNewSplit: () => void;
  onSaveUpiId: (upiId: string | null) => Promise<void>;
  onSettleParticipant: (splitId: number, participantId: number) => Promise<void>;
  onRemindParticipant: (splitId: number, participantId: number) => Promise<void>;
  onDeleteSplit: (split: ExpenseSplitItem) => void;
  onNavigateTelegram: () => void;
  onNotify: (title: string, type?: 'success' | 'error' | 'info', description?: string) => void;
}

export function SplitsView({
  splits,
  summary,
  userUpiId,
  userName,
  telegramStatus,
  onNewSplit,
  onSaveUpiId,
  onSettleParticipant,
  onRemindParticipant,
  onDeleteSplit,
  onNavigateTelegram,
  onNotify,
}: SplitsViewProps) {
  const [filterTab, setFilterTab] = useState<'all' | 'open' | 'settled'>('open');
  const [search, setSearch] = useState('');
  const [upiInput, setUpiInput] = useState(userUpiId ?? '');
  const [savingUpi, setSavingUpi] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    setUpiInput(userUpiId ?? '');
  }, [userUpiId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return splits.filter((s) => {
      if (filterTab === 'open' && s.status !== 'open') return false;
      if (filterTab === 'settled' && s.status !== 'settled') return false;
      if (
        q &&
        !s.title.toLowerCase().includes(q) &&
        !s.category.toLowerCase().includes(q) &&
        !s.participants.some((p) => p.friendName.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [splits, filterTab, search]);

  const handleSaveUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = upiInput.trim();
    if (cleaned && !UPI_VPA_REGEX.test(cleaned)) {
      onNotify('Invalid UPI ID', 'error', 'Enter a valid UPI ID like yourname@okaxis.');
      return;
    }
    setSavingUpi(true);
    try {
      await onSaveUpiId(cleaned || null);
    } finally {
      setSavingUpi(false);
    }
  };

  const handleCopyReminder = async (split: ExpenseSplitItem, p: SplitParticipantItem) => {
    const amtText = formatCurrencyFromPaise(p.sharePaise);
    const dateText = formatReadableShortDate(split.splitDate);
    const payUrl = buildSafeUpiPayHref({
      pa: split.paidByMe ? userUpiId : p.friendUpiId,
      pn: split.paidByMe ? userName : p.friendName,
      amountPaise: p.sharePaise,
      note: `${split.title} split`,
    });

    const msg = split.paidByMe
      ? [
          `Hi ${p.friendName}! Reminder for "${split.title}" (${dateText}) — your share is ${amtText}.`,
          ...(userUpiId ? [`Pay via UPI ID: ${userUpiId}`] : []),
          ...(payUrl ? [`UPI Link: ${payUrl}`] : []),
        ].join('\n')
      : [
          `Paying ${amtText} to ${p.friendName} for "${split.title}" (${dateText}).`,
          ...(payUrl ? [`UPI Link: ${payUrl}`] : []),
        ].join('\n');

    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(p.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === p.id ? null : prev)), 2000);
      onNotify('UPI reminder copied', 'success', 'Ready to paste into WhatsApp or SMS.');
    } catch {
      onNotify('Could not copy to clipboard', 'error');
    }
  };

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Expense Tracker
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Split Tracker &amp; UPI Reminders
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Keep track of who owes you or who you owe, copy WhatsApp-ready UPI pay links, and send Telegram reminders.
          </p>
        </div>

        <button
          type="button"
          onClick={onNewSplit}
          className="interactive-press inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs shrink-0"
        >
          <Plus className="w-4 h-4" />
          New Split
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/25 p-4">
          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            Owed to You
          </p>
          <p className="text-xl font-extrabold font-mono tabular-nums text-emerald-900 dark:text-emerald-100 mt-1">
            {formatCurrencyFromPaise(summary.totalOwedToYouPaise)}
          </p>
          <p className="text-[10.5px] text-emerald-700/80 dark:text-emerald-300/80 mt-0.5">
            Pending reimbursements
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/25 p-4">
          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            You Owe Friends
          </p>
          <p className="text-xl font-extrabold font-mono tabular-nums text-amber-900 dark:text-amber-100 mt-1">
            {formatCurrencyFromPaise(summary.totalYouOwePaise)}
          </p>
          <p className="text-[10.5px] text-amber-700/80 dark:text-amber-300/80 mt-0.5">
            Pending repayments
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Net Split Balance
          </p>
          <p
            className={`text-xl font-extrabold font-mono tabular-nums mt-1 ${
              summary.netBalancePaise > 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : summary.netBalancePaise < 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-900 dark:text-white'
            }`}
          >
            {summary.netBalancePaise >= 0 ? '+' : '−'}
            {formatCurrencyFromPaise(Math.abs(summary.netBalancePaise))}
          </p>
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
            {summary.netBalancePaise >= 0 ? 'Net receivable' : 'Net payable'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Open Balances
          </p>
          <p className="text-xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {summary.openParticipantsCount}
          </p>
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
            Across {summary.openSplitsCount} open bill{summary.openSplitsCount === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Your UPI ID Quick-Save Bar */}
      <form
        onSubmit={(e) => void handleSaveUpi(e)}
        className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              Your UPI ID for Instant Settle Links
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Saved once so copied WhatsApp &amp; Telegram reminders include a pre-filled ₹ amount UPI link.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={upiInput}
            onChange={(e) => setUpiInput(e.target.value)}
            placeholder="yourname@okaxis"
            className="w-52 px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            aria-label="Your UPI ID"
          />
          <button
            type="submit"
            disabled={savingUpi}
            className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50"
          >
            {savingUpi ? 'Saving...' : 'Save UPI'}
          </button>
        </div>
      </form>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(
            [
              { id: 'open', label: 'Open' },
              { id: 'all', label: 'All Splits' },
              { id: 'settled', label: 'Settled' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterTab(t.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                filterTab === t.id
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search friend or bill..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
      </div>

      {/* Splits List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 py-14 px-6 text-center space-y-3">
          <Users className="w-8 h-8 text-blue-600 dark:text-blue-400 mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {splits.length === 0 ? 'No bill splits saved yet' : 'No matching splits in this view'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Split dinners, cabs, rent, or trips with friends. Track every pending ₹ share and nudge on Telegram or WhatsApp.
            </p>
          </div>
          <button
            type="button"
            onClick={onNewSplit}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
          >
            <Plus className="w-4 h-4" />
            Create Your First Split
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((split) => (
            <div
              key={split.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
            >
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {split.title}
                    </h2>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                        split.paidByMe
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {split.paidByMe ? 'Paid by You' : 'Friend Paid'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                        split.status === 'settled'
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                      }`}
                    >
                      {split.status === 'settled' ? 'All Settled' : 'Open'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {formatReadableShortDate(split.splitDate)} · {split.category} · Total:{' '}
                    <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {formatCurrencyFromPaise(split.totalAmountPaise)}
                    </span>{' '}
                    · Your share:{' '}
                    <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {formatCurrencyFromPaise(split.mySharePaise)}
                    </span>
                    {split.notes ? ` · ${split.notes}` : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteSplit(split)}
                  className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                  aria-label={`Delete ${split.title}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {split.participants.map((p) => {
                  const isSettled = p.status === 'settled';
                  const payHref =
                    !split.paidByMe && !isSettled
                      ? buildSafeUpiPayHref({
                          pa: p.friendUpiId,
                          pn: p.friendName,
                          amountPaise: p.sharePaise,
                          note: `${split.title} split`,
                        })
                      : null;

                  return (
                    <div
                      key={p.id}
                      className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {p.friendName}
                          </span>
                          <span
                            className={`text-xs font-extrabold font-mono tabular-nums ${
                              isSettled
                                ? 'line-through text-slate-400'
                                : split.paidByMe
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {split.paidByMe ? 'owes you ' : 'you owe '}
                            {formatCurrencyFromPaise(p.sharePaise)}
                          </span>
                          {isSettled && (
                            <span className="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-0.5">
                              <CheckCircle2 className="w-3 h-3" /> Settled
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-slate-400 mt-0.5">
                          {p.friendUpiId ? `UPI: ${p.friendUpiId}` : ''}
                          {p.friendUpiId && p.lastRemindedAt ? ' · ' : ''}
                          {p.lastRemindedAt
                            ? `Reminded ${new Date(p.lastRemindedAt).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                              })}`
                            : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {payHref && (
                          <a
                            href={payHref}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Pay via UPI
                          </a>
                        )}

                        {!isSettled && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleCopyReminder(split, p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                            >
                              {copiedId === p.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy UPI Reminder
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={busyKey === `rem-${p.id}`}
                              onClick={() => {
                                if (!telegramStatus?.connected) {
                                  onNotify(
                                    'Telegram not connected',
                                    'info',
                                    'Connect your Telegram bot to receive 1-click forwardable split reminders.',
                                  );
                                  onNavigateTelegram();
                                  return;
                                }
                                void runAction(`rem-${p.id}`, () =>
                                  onRemindParticipant(split.id, p.id),
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-[11px] font-bold hover:bg-sky-100 disabled:opacity-50"
                            >
                              <Send className="w-3 h-3" />
                              {busyKey === `rem-${p.id}` ? 'Sending...' : 'Telegram Reminder'}
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          disabled={busyKey === `settle-${p.id}`}
                          onClick={() =>
                            void runAction(`settle-${p.id}`, () =>
                              onSettleParticipant(split.id, p.id),
                            )
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold disabled:opacity-50 ${
                            isSettled
                              ? 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                              : 'bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white'
                          }`}
                        >
                          {isSettled ? (
                            <>
                              <RotateCcw className="w-3 h-3" />
                              Reopen
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              Mark Settled
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
