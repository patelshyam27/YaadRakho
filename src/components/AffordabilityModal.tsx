import React, { useState } from 'react';
import { X, ShoppingBag, CheckCircle2, AlertTriangle, XCircle, Clock } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrencyFromPaise, rupeesToPaise } from '../shared/calculations.ts';
import { detectExpenseCategory } from '../shared/expense-calculations.ts';
import { EXPENSE_CATEGORIES, type AffordabilityResult } from '../shared/types.ts';
import { useExperience } from './ExperienceProvider.tsx';
import { WalletMascotSvg } from './WalletMascot.tsx';
import {
  formatWorkHours,
  getAmountEasterEgg,
  loadWorkRate,
  markAffordabilityChecked,
  pickFunnyLine,
  saveWorkRate,
  type WorkRateConfig,
} from '../lib/experience.ts';

interface AffordabilityModalProps {
  open: boolean;
  onClose: () => void;
  onAddAsExpense: (draft: { title: string; amountPaise: number; category: string }) => void;
}

export function AffordabilityModal({ open, onClose, onAddAsExpense }: AffordabilityModalProps) {
  const [item, setItem] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AffordabilityResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [intent, setIntent] = useState<'need' | 'want' | 'bored' | null>(null);
  const [workRate, setWorkRate] = useState<WorkRateConfig>(() => loadWorkRate());
  const { prefs, playSound, spawnConfetti, showReaction } = useExperience();

  if (!open) return null;

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const pricePaise = rupeesToPaise(amount);
    if (!item.trim() || pricePaise < 100) {
      setError('Enter an item name and valid price (₹1 or more).');
      return;
    }
    setLoading(true);
    try {
      const chosenCat = category || detectExpenseCategory(item) || 'Shopping';
      const res = await authFetch('/api/expenses/can-i-buy', {
        method: 'POST',
        body: JSON.stringify({ item: item.trim(), pricePaise, category: chosenCat }),
      });
      const data = (await res.json()) as { result?: AffordabilityResult; error?: string };
      if (!res.ok || !data.result) throw new Error(data.error || 'Could not evaluate purchase.');
      setResult(data.result);
      if (data.result.status === 'GREEN') {
        playSound('successChime');
      } else if (data.result.status === 'YELLOW') {
        playSound('warningBeep');
      } else {
        playSound('errorReject');
      }
      const firstTime = markAffordabilityChecked();
      if (firstTime && prefs.achievementsEnabled) {
        window.setTimeout(() => {
          playSound('achievement');
          spawnConfetti();
          showReaction({
            variant: 'achievement',
            title: 'Achievement Unlocked: Smart Shopper!',
            detailLine: 'You checked affordability before spending.',
            funnyLine: 'Future you is proud!',
          });
        }, 700);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Can I Afford It?</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Rule-based check against budget &amp; reserved bills
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleCheck(e)} className="p-5 space-y-3.5">
          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              What do you want to buy?
            </label>
            <input
              type="text"
              value={item}
              onChange={(e) => setItem(e.target.value)}
              placeholder="e.g. Headphones, Shoes, Jacket"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Price (₹)
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1000"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">Auto-detect</option>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="interactive-press w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-60"
          >
            {loading ? 'Checking...' : 'Check Affordability'}
          </button>

          {/* Optional Working-Time Converter */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3 py-2.5 space-y-2">
            <p className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Convert Price Into Working Hours (Optional)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                placeholder="Monthly income ₹"
                value={workRate.monthlyIncomeRupees || ''}
                onChange={(e) => {
                  const next = { ...workRate, monthlyIncomeRupees: Math.max(0, Number(e.target.value) || 0) };
                  setWorkRate(next);
                  saveWorkRate(next);
                }}
                className="px-2.5 py-1.5 text-[11.5px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
              />
              <input
                type="number"
                min="1"
                placeholder="Work hrs/mo (180)"
                value={workRate.monthlyHours || ''}
                onChange={(e) => {
                  const next = { ...workRate, monthlyHours: Math.max(1, Number(e.target.value) || 180) };
                  setWorkRate(next);
                  saveWorkRate(next);
                }}
                className="px-2.5 py-1.5 text-[11.5px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
              />
            </div>
          </div>

          {result && (
            <div
              className={`rounded-xl border p-4 space-y-3 transition-transform ${
                result.status === 'GREEN'
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 elevator-drop'
                  : result.status === 'YELLOW'
                    ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30'
                    : 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 mascot-shake [animation-iteration-count:1]'
              }`}
            >
              <div className="flex items-start gap-3">
                {prefs.mascotEnabled ? (
                  <WalletMascotSvg
                    mood={
                      result.status === 'GREEN'
                        ? 'happy'
                        : result.status === 'YELLOW'
                          ? 'worried'
                          : 'shocked'
                    }
                    size={54}
                  />
                ) : result.status === 'GREEN' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : result.status === 'YELLOW' ? (
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{result.headline}</p>
                  {prefs.funnyMessages && (
                    <p
                      className={`text-xs font-extrabold mt-0.5 ${
                        result.status === 'GREEN'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : result.status === 'YELLOW'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {pickFunnyLine(
                        result.status === 'GREEN'
                          ? 'safeBuy'
                          : result.status === 'YELLOW'
                            ? 'cautionBuy'
                            : 'unsafeBuy',
                      )}
                    </p>
                  )}
                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">{result.explanation}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-black/5 dark:border-white/10 text-xs tabular-nums">
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Safe Available</p>
                  <p className="font-bold text-slate-900 dark:text-white">{formatCurrencyFromPaise(result.safeAvailablePaise)}</p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Recommended Max</p>
                  <p className="font-bold text-slate-900 dark:text-white">{formatCurrencyFromPaise(result.recommendedMaxPaise)}</p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">Reserved Bills</p>
                  <p className="font-semibold text-slate-800 dark:text-slate-200">{formatCurrencyFromPaise(result.reservedPaymentsPaise)}</p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">After Purchase</p>
                  <p className={`font-bold ${result.remainingAfterPurchasePaise < 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>
                    {formatCurrencyFromPaise(result.remainingAfterPurchasePaise)}
                  </p>
                </div>
              </div>

              {(() => {
                const workStr = formatWorkHours(result.pricePaise, workRate);
                const egg = getAmountEasterEgg(result.pricePaise);
                return (
                  <>
                    {workStr && (
                      <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-700 px-3 py-2 flex items-center gap-2 text-xs text-slate-800 dark:text-slate-100">
                        <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span>
                          This purchase costs <strong className="font-mono tabular-nums">{workStr}</strong> of your work. Still worth it?
                        </span>
                      </div>
                    )}
                    {egg && prefs.funnyMessages && (
                      <p className="text-[11px] font-semibold italic text-blue-600 dark:text-blue-400">
                        &ldquo;{egg}&rdquo;
                      </p>
                    )}
                  </>
                );
              })()}

              {/* Want vs Need quick reflection */}
              <div className="space-y-1.5 pt-1">
                <p className="text-[10.5px] font-bold text-slate-600 dark:text-slate-400">
                  Be honest: Want or Need?
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'need', label: 'Need it', cls: 'bg-emerald-600 text-white' },
                    { id: 'want', label: 'Just want', cls: 'bg-amber-500 text-white' },
                    { id: 'bored', label: 'Bored buy', cls: 'bg-red-500 text-white' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setIntent(opt.id)}
                      className={`interactive-press py-1.5 px-2 rounded-lg text-[10.5px] font-bold border transition-colors ${
                        intent === opt.id
                          ? `${opt.cls} border-transparent`
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {intent === 'bored' && prefs.funnyMessages && (
                  <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                    So ja bhai, shopping kal kar lena — skip and save {formatCurrencyFromPaise(result.pricePaise)}!
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onAddAsExpense({
                      title: result.item,
                      amountPaise: result.pricePaise,
                      category: result.category || 'Shopping',
                    });
                    onClose();
                  }}
                  className="flex-1 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold hover:opacity-90"
                >
                  Add as Expense
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
