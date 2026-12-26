import React from 'react';
import { Flame, Fuel, Wallet } from 'lucide-react';
import { formatCurrencyFromPaise } from '../shared/calculations.ts';
import type { ExpenseDashboardSummary } from '../shared/types.ts';

export function BudgetFuelGauge({ summary }: { summary: ExpenseDashboardSummary }) {
  const configured = summary.monthlyBudgetPaise > 0;
  const pctUsed = configured ? Math.max(0, summary.percentBudgetUsed) : 0;
  const pctLeft = configured ? Math.max(0, Math.min(100, 100 - pctUsed)) : 100;
  const overspent = configured && pctUsed > 100;

  // Needle sweeps from -90deg (Empty) to +90deg (Full)
  const needleDeg = -90 + (pctLeft / 100) * 180;

  const statusLabel = !configured
    ? 'Set Budget'
    : overspent
      ? 'Empty! Burning'
      : pctLeft <= 15
        ? 'Reserve Tank'
        : pctLeft <= 35
          ? 'Getting Low'
          : pctLeft <= 65
            ? 'Half Tank'
            : 'Full Tank';

  const statusColor = !configured
    ? 'text-slate-500'
    : overspent
      ? 'text-red-600 dark:text-red-400'
      : pctLeft <= 15
        ? 'text-orange-600 dark:text-orange-400'
        : pctLeft <= 35
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-emerald-600 dark:text-emerald-400';

  // Wallet thickness shrinks from 100% down to 22% as budget is consumed
  const walletThicknessPct = configured ? Math.max(22, Math.round(pctLeft)) : 100;
  // Balloon radius shrinks smoothly as spending rises
  const balloonScale = configured ? Math.max(0.42, 1 - Math.min(100, pctUsed) * 0.0058) : 1;

  const safeTodayPaise = configured
    ? Math.max(0, Math.round(summary.safeDailyLimitPaise))
    : 0;
  const spentTodayPaise = Math.max(0, Math.round(summary.todaySpendingPaise));
  const safeTodayRemaining = safeTodayPaise - spentTodayPaise;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
      {/* 1. Car-Style Budget Fuel Meter */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Fuel className="w-3.5 h-3.5 text-blue-500" />
            Budget Fuel
          </span>
          <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${statusColor}`}>
            {overspent && <Flame className="w-3.5 h-3.5 flame-flicker text-orange-500" />}
            {statusLabel}
          </span>
        </div>

        <div className="flex items-center justify-center py-1">
          <svg viewBox="0 0 180 102" className="w-44 h-24 overflow-visible" aria-label={`Budget fuel gauge at ${Math.round(pctLeft)} percent remaining`}>
            {/* Track arc */}
            <path
              d="M 20 88 A 70 70 0 0 1 160 88"
              fill="none"
              stroke="currentColor"
              strokeWidth="12"
              strokeLinecap="round"
              className="text-slate-200 dark:text-slate-800"
            />
            {/* Colored arc zones */}
            <path d="M 20 88 A 70 70 0 0 1 52 30" fill="none" stroke="#EF4444" strokeWidth="10" strokeLinecap="round" opacity="0.85" />
            <path d="M 55 28 A 70 70 0 0 1 125 28" fill="none" stroke="#F59E0B" strokeWidth="10" strokeLinecap="round" opacity="0.85" />
            <path d="M 128 30 A 70 70 0 0 1 160 88" fill="none" stroke="#10B981" strokeWidth="10" strokeLinecap="round" opacity="0.85" />
            {/* Needle */}
            <g
              transform={`translate(90 88) rotate(${needleDeg})`}
              style={{ transition: 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            >
              <line x1="0" y1="4" x2="0" y2="-56" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" className="text-slate-900 dark:text-white" />
              <circle cx="0" cy="0" r="6" className="fill-slate-900 dark:fill-white" />
            </g>
            <text x="16" y="100" fontSize="10" fontWeight="700" className="fill-red-500">E</text>
            <text x="155" y="100" fontSize="10" fontWeight="700" className="fill-emerald-500">F</text>
          </svg>
        </div>

        <p className="text-center text-xs text-slate-600 dark:text-slate-400">
          {configured ? (
            <>
              <span className="font-mono font-bold text-slate-900 dark:text-white">{Math.round(pctLeft)}%</span> fuel left for{' '}
              <span className="font-semibold">{summary.remainingDaysInclusive}d</span>
            </>
          ) : (
            'Set a monthly budget to activate the gauge.'
          )}
        </p>
      </div>

      {/* 2. Wallet Weight & Deflating Budget Balloon */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Wallet className="w-3.5 h-3.5 text-indigo-500" />
            Wallet Weight
          </span>
          <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300">
            {walletThicknessPct}% full
          </span>
        </div>

        <div className="flex items-center justify-around gap-3 py-1">
          {/* Wallet visual thickness */}
          <div className="flex flex-col items-center gap-1.5 flex-1">
            <div className="w-full max-w-[116px] h-14 flex items-center justify-center">
              <div
                className={`w-full rounded-xl border-2 flex items-center justify-between px-3 transition-all duration-500 ${
                  overspent
                    ? 'border-red-500 bg-red-50 dark:bg-red-950/40'
                    : pctLeft <= 25
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40'
                      : 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
                }`}
                style={{ height: `${Math.round(18 + (walletThicknessPct / 100) * 34)}px` }}
              >
                <span className="text-[10px] font-extrabold text-slate-700 dark:text-slate-200">
                  {overspent ? '💀' : pctLeft <= 25 ? '🪶' : '₹₹₹'}
                </span>
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-amber-600" />
              </div>
            </div>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">
              {overspent ? 'Paper thin!' : pctLeft <= 30 ? 'Getting light' : 'Healthy heft'}
            </span>
          </div>

          {/* Budget Balloon */}
          <div className="flex flex-col items-center gap-1">
            <div className="w-16 h-14 flex items-end justify-center">
              <svg viewBox="0 0 60 66" className="w-14 h-14 overflow-visible" aria-label="Budget balloon">
                <path d="M 30 48 Q 27 56 30 64" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-slate-400" />
                <g
                  transform={`translate(30 44) scale(${balloonScale}) translate(-30 -44)`}
                  style={{ transition: 'transform 500ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                >
                  <ellipse
                    cx="30"
                    cy="24"
                    rx="18"
                    ry="21"
                    className={
                      overspent
                        ? 'fill-red-500'
                        : pctLeft <= 30
                          ? 'fill-amber-400'
                          : 'fill-sky-500'
                    }
                  />
                  <ellipse cx="23" cy="16" rx="4" ry="7" fill="white" opacity="0.3" />
                  <polygon points="27,44 33,44 30,48" className={overspent ? 'fill-red-600' : pctLeft <= 30 ? 'fill-amber-500' : 'fill-sky-600'} />
                </g>
              </svg>
            </div>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">
              {overspent ? 'Popped!' : 'Budget Balloon'}
            </span>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
          {configured
            ? `${Math.round(pctUsed)}% used · ${overspent ? 'Over budget!' : 'Stay steady.'}`
            : 'Shrinks visually as you spend.'}
        </p>
      </div>

      {/* 3. Safe-to-Spend Today Gauge */}
      <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/60 dark:from-emerald-950/40 dark:to-slate-900 border border-emerald-200/80 dark:border-emerald-900/50 p-4 flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Safe-to-Spend Today
          </span>
          {overspent && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 dark:text-red-400">
              <Flame className="w-3 h-3 flame-flicker" /> Hot!
            </span>
          )}
        </div>

        <div>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-900 dark:text-emerald-200 elevator-drop" key={safeTodayPaise}>
            {configured ? formatCurrencyFromPaise(safeTodayPaise, summary.currency) : '—'}
          </p>
          <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80 mt-1">
            {!configured ? (
              'Add your monthly budget to unlock daily allowance.'
            ) : safeTodayRemaining >= 0 ? (
              <>
                Spent <span className="font-mono font-semibold">{formatCurrencyFromPaise(spentTodayPaise, summary.currency)}</span> today ·{' '}
                <span className="font-mono font-bold">{formatCurrencyFromPaise(safeTodayRemaining, summary.currency)}</span> left today
              </>
            ) : (
              <>
                Over today&apos;s pace by{' '}
                <span className="font-mono font-bold text-red-600 dark:text-red-400">
                  {formatCurrencyFromPaise(Math.abs(safeTodayRemaining), summary.currency)}
                </span>
              </>
            )}
          </p>
        </div>

        {configured && (
          <div className="h-2 w-full rounded-full bg-emerald-200/70 dark:bg-emerald-950 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                safeTodayRemaining < 0 ? 'bg-red-500' : 'bg-emerald-600 dark:bg-emerald-400'
              }`}
              style={{
                width: `${safeTodayPaise > 0 ? Math.min(100, Math.round((spentTodayPaise / safeTodayPaise) * 100)) : 100}%`,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
