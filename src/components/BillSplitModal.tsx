import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Users, X } from 'lucide-react';
import { HAPTIC } from '../lib/haptics.ts';
import {
  formatCurrencyFromPaise,
  getTodayInTimezone,
  rupeesToPaise,
} from '../shared/calculations.ts';
import { EXPENSE_CATEGORIES } from '../shared/types.ts';

export interface CreateSplitPayload {
  title: string;
  category: string;
  totalAmountPaise: number;
  mySharePaise: number;
  paidByMe: boolean;
  splitDate: string;
  notes?: string | null;
  logMyShare: boolean;
  participants: Array<{
    friendName: string;
    sharePaise: number;
    friendUpiId?: string | null;
  }>;
}

interface FriendDraft {
  id: string;
  friendName: string;
  friendUpiId: string;
  customRupees: string;
}

const UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/;

function createFriendRow(idx: number, defaultName?: string): FriendDraft {
  return {
    id: `f-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    friendName: defaultName ?? `Friend ${idx}`,
    friendUpiId: '',
    customRupees: '',
  };
}

export function BillSplitModal({
  open,
  onClose,
  onCreateSplit,
  saving = false,
  timezone = 'Asia/Kolkata',
}: {
  open: boolean;
  onClose: () => void;
  onCreateSplit: (payload: CreateSplitPayload) => Promise<void> | void;
  saving?: boolean;
  timezone?: string;
}) {
  const today = useMemo(() => getTodayInTimezone(timezone), [timezone]);
  const [title, setTitle] = useState('Group Dinner');
  const [category, setCategory] = useState('Food & Dining');
  const [splitDate, setSplitDate] = useState(today);
  const [totalRupees, setTotalRupees] = useState('1200');
  const [tipPct, setTipPct] = useState(0);
  const [paidByMe, setPaidByMe] = useState(true);
  const [mode, setMode] = useState<'equal' | 'custom'>('equal');
  const [myCustomShare, setMyCustomShare] = useState('');
  const [logMyShare, setLogMyShare] = useState(true);
  const [notes, setNotes] = useState('');
  const [friends, setFriends] = useState<FriendDraft[]>([
    createFriendRow(1, 'Aarav'),
    createFriendRow(2, 'Priya'),
  ]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSplitDate(getTodayInTimezone(timezone));
      setErrorMsg(null);
    }
  }, [open, timezone]);

  const calc = useMemo(() => {
    const basePaise = rupeesToPaise(totalRupees);
    const totalWithTip = Math.round(basePaise * (1 + tipPct / 100));
    const peopleCount = Math.max(2, friends.length + 1);
    const equalSharePaise = Math.round(totalWithTip / peopleCount);

    const mySharePaise =
      mode === 'custom' && rupeesToPaise(myCustomShare) >= 0 && myCustomShare.trim() !== ''
        ? rupeesToPaise(myCustomShare)
        : equalSharePaise;

    const computedFriends = friends.map((f, idx) => {
      let sharePaise = equalSharePaise;
      if (mode === 'custom') {
        const parsed = rupeesToPaise(f.customRupees);
        if (parsed >= 100) {
          sharePaise = parsed;
        } else if (!paidByMe && idx === 0) {
          sharePaise = mySharePaise;
        } else {
          const remaining = Math.max(0, totalWithTip - mySharePaise);
          sharePaise = Math.round(remaining / Math.max(1, friends.length));
        }
      } else if (!paidByMe && idx === 0) {
        sharePaise = mySharePaise;
      }
      return { ...f, sharePaise };
    });

    const participantsTotalPaise = computedFriends.reduce((acc, f) => acc + f.sharePaise, 0);

    return {
      totalWithTip,
      peopleCount,
      equalSharePaise,
      mySharePaise,
      computedFriends,
      participantsTotalPaise,
    };
  }, [totalRupees, tipPct, friends, mode, myCustomShare, paidByMe]);

  if (!open) return null;

  const handleAddFriend = () => {
    if (friends.length >= 20) return;
    setFriends((prev) => [...prev, createFriendRow(prev.length + 1)]);
  };

  const handleRemoveFriend = (id: string) => {
    if (friends.length <= 1) return;
    setFriends((prev) => prev.filter((f) => f.id !== id));
  };

  const updateFriend = (id: string, patch: Partial<FriendDraft>) => {
    setFriends((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg('Enter what you split (e.g., Dinner, Goa Cab, Flat Wi-Fi).');
      return;
    }
    if (calc.totalWithTip < 100) {
      setErrorMsg('Total bill amount must be at least ₹1.');
      return;
    }

    const activeParticipants = paidByMe
      ? calc.computedFriends
      : calc.computedFriends.slice(0, 1);

    for (const p of activeParticipants) {
      if (!p.friendName.trim()) {
        setErrorMsg('Every friend in the split needs a name.');
        return;
      }
      if (p.sharePaise < 100) {
        setErrorMsg(`Share for ${p.friendName} must be at least ₹1.`);
        return;
      }
      if (p.friendUpiId.trim() && !UPI_VPA_REGEX.test(p.friendUpiId.trim())) {
        setErrorMsg(`"${p.friendUpiId.trim()}" does not look like a valid UPI ID (e.g. name@okaxis).`);
        return;
      }
    }

    try {
      HAPTIC.success();
      await onCreateSplit({
        title: title.trim(),
        category,
        totalAmountPaise: calc.totalWithTip,
        mySharePaise: calc.mySharePaise,
        paidByMe,
        splitDate,
        notes: notes.trim() || null,
        logMyShare,
        participants: activeParticipants.map((p) => ({
          friendName: p.friendName.trim(),
          sharePaise: p.sharePaise,
          friendUpiId: p.friendUpiId.trim() || null,
        })),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save bill split.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Create Bill Split"
    >
      <div className="w-full max-w-lg max-h-[92dvh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Split Bill &amp; Track Balances
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Paid By Toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setPaidByMe(true)}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                paidByMe
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              I Paid (Friends Owe Me)
            </button>
            <button
              type="button"
              onClick={() => setPaidByMe(false)}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
                !paidByMe
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Friend Paid (I Owe)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                What did you split?
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Dinner, Cab, Goa Trip..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Total Bill (₹)
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={totalRupees}
                onChange={(e) => setTotalRupees(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Split Date
              </label>
              <input
                type="date"
                value={splitDate}
                onChange={(e) => setSplitDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">Tip:</span>
              {[0, 5, 10, 15].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setTipPct(pct)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                    tipPct === pct
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setMode('equal')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                  mode === 'equal'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Equal
              </button>
              <button
                type="button"
                onClick={() => setMode('custom')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                  mode === 'custom'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Custom Shares
              </button>
            </div>
          </div>

          {mode === 'custom' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Your Share (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder={`Default: ${Math.round(calc.equalSharePaise / 100)}`}
                value={myCustomShare}
                onChange={(e) => setMyCustomShare(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          )}

          {/* Friends List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {paidByMe
                  ? `Friends Who Owe You (${friends.length})`
                  : 'Friend Who Paid (You Owe)'}
              </label>
              {paidByMe && (
                <button
                  type="button"
                  onClick={handleAddFriend}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Friend
                </button>
              )}
            </div>

            <div className="space-y-2">
              {(paidByMe ? calc.computedFriends : calc.computedFriends.slice(0, 1)).map((f) => (
                <div
                  key={f.id}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/50 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={f.friendName}
                      onChange={(e) => updateFriend(f.id, { friendName: e.target.value })}
                      placeholder="Friend name"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                    {mode === 'custom' && paidByMe ? (
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        value={f.customRupees}
                        onChange={(e) => updateFriend(f.id, { customRupees: e.target.value })}
                        placeholder={`₹${Math.round(f.sharePaise / 100)}`}
                        className="w-24 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    ) : (
                      <span className="text-xs font-extrabold font-mono tabular-nums text-slate-900 dark:text-white px-2">
                        {formatCurrencyFromPaise(f.sharePaise)}
                      </span>
                    )}
                    {paidByMe && friends.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveFriend(f.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                        aria-label={`Remove ${f.friendName}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {!paidByMe && (
                    <input
                      type="text"
                      value={f.friendUpiId}
                      onChange={(e) => updateFriend(f.id, { friendUpiId: e.target.value })}
                      placeholder="Friend's UPI ID (optional, e.g. friend@okaxis for 1-tap Pay)"
                      className="w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note (e.g., Restaurant name or trip leg)"
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />

          <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={logMyShare}
              onChange={(e) => setLogMyShare(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Also log my share ({formatCurrencyFromPaise(calc.mySharePaise)}) in Expenses &amp; Budget
          </label>

          {/* Summary Box */}
          <div className="rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 p-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                {paidByMe ? 'Owed To You' : 'You Owe Friend'}
              </p>
              <p className="text-xl font-extrabold font-mono tabular-nums text-blue-900 dark:text-blue-100">
                {formatCurrencyFromPaise(
                  paidByMe
                    ? calc.participantsTotalPaise
                    : calc.computedFriends[0]?.sharePaise ?? calc.mySharePaise,
                )}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold text-blue-700/80 dark:text-blue-300/80">
                Your share: {formatCurrencyFromPaise(calc.mySharePaise)}
              </p>
              <p className="text-[10.5px] text-blue-700/70 dark:text-blue-300/70">
                Total {formatCurrencyFromPaise(calc.totalWithTip)} ·{' '}
                {paidByMe ? `${calc.peopleCount} ways` : '1 friend'}
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving || calc.totalWithTip < 100}
            className="interactive-press w-full rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 py-2.5 text-sm font-bold text-white shadow-sm"
          >
            {saving
              ? 'Saving Split...'
              : logMyShare
                ? 'Save Split & Log My Share'
                : 'Save to Split Tracker'}
          </button>
        </form>
      </div>
    </div>
  );
}
