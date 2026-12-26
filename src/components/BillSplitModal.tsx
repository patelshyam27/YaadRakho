import React, { useMemo, useState } from 'react';
import { Users, X } from 'lucide-react';
import { formatCurrencyFromPaise, rupeesToPaise } from '../shared/calculations.ts';
import { HAPTIC } from '../lib/haptics.ts';

export function BillSplitModal({
  open,
  onClose,
  onLogShare,
}: {
  open: boolean;
  onClose: () => void;
  onLogShare: (draft: { title: string; amountPaise: number; category: string }) => void;
}) {
  const [title, setTitle] = useState('Group Dinner');
  const [totalRupees, setTotalRupees] = useState('1200');
  const [people, setPeople] = useState(4);
  const [tipPct, setTipPct] = useState(0);
  const [mode, setMode] = useState<'equal' | 'custom'>('equal');
  const [customShare, setCustomShare] = useState('');

  const calc = useMemo(() => {
    const basePaise = rupeesToPaise(totalRupees);
    const totalWithTip = Math.round(basePaise * (1 + tipPct / 100));
    const safePeople = Math.max(2, Math.min(30, people));
    const equalSharePaise = Math.round(totalWithTip / safePeople);
    const mySharePaise =
      mode === 'custom' && rupeesToPaise(customShare) >= 100
        ? rupeesToPaise(customShare)
        : equalSharePaise;
    return { totalWithTip, safePeople, equalSharePaise, mySharePaise };
  }, [totalRupees, people, tipPct, mode, customShare]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Bill Split Calculator</h2>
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

        <div className="p-5 space-y-4">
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Total Bill (₹)
              </label>
              <input
                type="number"
                min="1"
                value={totalRupees}
                onChange={(e) => setTotalRupees(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                People
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPeople((p) => Math.max(2, p - 1))}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold"
                >
                  −
                </button>
                <span className="flex-1 text-center font-mono font-bold text-slate-900 dark:text-white">
                  {calc.safePeople}
                </span>
                <button
                  type="button"
                  onClick={() => setPeople((p) => Math.min(30, p + 1))}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold"
                >
                  +
                </button>
              </div>
            </div>
          </div>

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

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode('equal')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border ${
                mode === 'equal'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              Equal Split
            </button>
            <button
              type="button"
              onClick={() => setMode('custom')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border ${
                mode === 'custom'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              My Custom Share
            </button>
          </div>

          {mode === 'custom' && (
            <input
              type="number"
              min="1"
              placeholder="Enter your share (₹)"
              value={customShare}
              onChange={(e) => setCustomShare(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          )}

          <div className="rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 p-4 text-center">
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              Your Share
            </p>
            <p className="text-3xl font-extrabold font-mono tabular-nums text-blue-900 dark:text-blue-100 mt-0.5">
              {formatCurrencyFromPaise(calc.mySharePaise)}
            </p>
            <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80 mt-1">
              Total with tip: {formatCurrencyFromPaise(calc.totalWithTip)} split {calc.safePeople} ways
            </p>
          </div>

          <button
            type="button"
            disabled={calc.mySharePaise < 100}
            onClick={() => {
              HAPTIC.success();
              onLogShare({
                title: `${title.trim() || 'Shared Bill'} (my share)`,
                amountPaise: calc.mySharePaise,
                category: 'Food & Dining',
              });
              onClose();
            }}
            className="interactive-press w-full rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 py-2.5 text-sm font-bold text-white shadow-sm"
          >
            Log My Share as Expense
          </button>
        </div>
      </div>
    </div>
  );
}
