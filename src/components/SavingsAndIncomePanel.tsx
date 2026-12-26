import React, { useMemo, useState } from 'react';
import { Coins, Plus, Sparkles, Trash2 } from 'lucide-react';
import { formatCurrencyFromPaise, rupeesToPaise } from '../shared/calculations.ts';
import {
  loadIncomeEntries,
  loadSavingsGoals,
  saveIncomeEntries,
  saveSavingsGoals,
  type IncomeEntry,
  type SavingsGoal,
} from '../lib/extrasStore.ts';
import { useExperience } from './ExperienceProvider.tsx';
import { soundManager } from '../lib/soundManager.ts';
import { HAPTIC } from '../lib/haptics.ts';

function MoneyTreeSvg({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const stage =
    clamped >= 100 ? 4 : clamped >= 70 ? 3 : clamped >= 40 ? 2 : clamped >= 15 ? 1 : 0;

  return (
    <svg viewBox="0 0 120 120" className="w-24 h-24 mx-auto" aria-label={`Money tree at ${Math.round(clamped)} percent growth`}>
      {/* Soil mound */}
      <ellipse cx="60" cy="106" rx="34" ry="8" className="fill-amber-800/30 dark:fill-amber-900/50" />
      <rect x="44" y="98" width="32" height="10" rx="5" className="fill-amber-700/70" />
      {/* Trunk grows with stage */}
      <path
        d={`M 56 100 Q 57 ${78 - stage * 7} 56 ${76 - stage * 9} L 64 ${76 - stage * 9} Q 63 ${78 - stage * 7} 64 100 Z`}
        className="fill-amber-800 dark:fill-amber-700 transition-all duration-500"
      />
      {/* Leaves & Canopy */}
      {stage === 0 && (
        <>
          <circle cx="56" cy="74" r="6" className="fill-emerald-400" />
          <circle cx="64" cy="72" r="5" className="fill-emerald-500" />
        </>
      )}
      {stage >= 1 && (
        <circle cx="60" cy={64 - stage * 5} r={14 + stage * 4} className="fill-emerald-500/90 transition-all duration-500" />
      )}
      {stage >= 2 && (
        <>
          <circle cx="42" cy={64 - stage * 3} r={11 + stage * 2} className="fill-emerald-600/90" />
          <circle cx="78" cy={64 - stage * 3} r={11 + stage * 2} className="fill-emerald-600/90" />
        </>
      )}
      {stage >= 3 && (
        <>
          <circle cx="60" cy={42 - stage * 2} r={13} className="fill-emerald-400" />
          <circle cx="46" cy="48" r="6" className="fill-amber-400" />
          <text x="46" y="51" fontSize="8" fontWeight="bold" textAnchor="middle" className="fill-amber-900">₹</text>
          <circle cx="74" cy="46" r="6" className="fill-amber-400" />
          <text x="74" y="49" fontSize="8" fontWeight="bold" textAnchor="middle" className="fill-amber-900">₹</text>
        </>
      )}
      {stage === 4 && (
        <>
          <circle cx="60" cy="28" r="7" className="fill-amber-300" />
          <text x="60" y="31" fontSize="9" fontWeight="bold" textAnchor="middle" className="fill-amber-950">₹</text>
          <circle cx="34" cy="58" r="5" className="fill-yellow-300 animate-pulse" />
          <circle cx="86" cy="58" r="5" className="fill-yellow-300 animate-pulse" />
        </>
      )}
    </svg>
  );
}

export function SavingsAndIncomePanel() {
  const experience = useExperience();
  const [goals, setGoals] = useState<SavingsGoal[]>(() => loadSavingsGoals());
  const [incomeLog, setIncomeLog] = useState<IncomeEntry[]>(() => loadIncomeEntries());

  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [depositMap, setDepositMap] = useState<Record<string, string>>({});

  const [incLabel, setIncLabel] = useState('');
  const [incAmount, setIncAmount] = useState('');

  const totals = useMemo(() => {
    const saved = goals.reduce((acc, g) => acc + g.savedPaise, 0);
    const target = goals.reduce((acc, g) => acc + g.targetPaise, 0);
    const pct = target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0;
    const totalIncome = incomeLog.reduce((acc, e) => acc + e.amountPaise, 0);
    return { saved, target, pct, totalIncome };
  }, [goals, incomeLog]);

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const targetPaise = rupeesToPaise(goalTarget);
    if (!goalTitle.trim() || targetPaise < 10000) return;
    const goal: SavingsGoal = {
      id: `g-${Date.now()}`,
      title: goalTitle.trim(),
      targetPaise,
      savedPaise: 0,
      emoji: '🐷',
      createdAt: new Date().toISOString(),
    };
    const next = [goal, ...goals];
    setGoals(next);
    saveSavingsGoals(next);
    setGoalTitle('');
    setGoalTarget('');
    soundManager.play('softPop');
    HAPTIC.tap();
  };

  const handleDeposit = (goalId: string, presetRupees?: number) => {
    const addPaise = presetRupees ? presetRupees * 100 : rupeesToPaise(depositMap[goalId] ?? '');
    if (addPaise < 100) return;
    let hitComplete = false;
    const next = goals.map((g) => {
      if (g.id !== goalId) return g;
      const updated = g.savedPaise + addPaise;
      if (g.savedPaise < g.targetPaise && updated >= g.targetPaise) {
        hitComplete = true;
      }
      return { ...g, savedPaise: updated };
    });
    setGoals(next);
    saveSavingsGoals(next);
    setDepositMap((m) => ({ ...m, [goalId]: '' }));
    HAPTIC.success();
    if (hitComplete) {
      soundManager.play('celebration');
      experience.spawnConfetti();
      experience.spawnCoins({ count: 14, mode: 'rain' });
      experience.coinBurst('shower');
      experience.showReaction({
        variant: 'achievement',
        title: 'Goal Unlocked! Financial Rockstar!',
        detailLine: 'Your Money Tree just hit full bloom!',
        funnyLine: 'Future You Says Thanks!',
      });
    } else {
      soundManager.play('coinsJingle');
      experience.spawnCoins({ count: 8, mode: 'rain' });
      experience.showReaction({
        variant: 'streak',
        title: `Saved ${formatCurrencyFromPaise(addPaise)}!`,
        detailLine: 'Piggy bank filled up a bit more.',
        funnyLine: 'Future You Says Thanks!',
      });
    }
  };

  const handleDeleteGoal = (id: string) => {
    const next = goals.filter((g) => g.id !== id);
    setGoals(next);
    saveSavingsGoals(next);
    soundManager.play('click');
  };

  const handleLogIncome = (e: React.FormEvent) => {
    e.preventDefault();
    const amountPaise = rupeesToPaise(incAmount);
    if (amountPaise < 100) return;
    const entry: IncomeEntry = {
      id: `inc-${Date.now()}`,
      label: incLabel.trim() || 'Income / Pocket Money',
      amountPaise,
      date: new Date().toISOString().slice(0, 10),
    };
    const next = [entry, ...incomeLog];
    setIncomeLog(next);
    saveIncomeEntries(next);
    setIncLabel('');
    setIncAmount('');
    soundManager.play('cashRegister');
    HAPTIC.success();
    experience.spawnCoins({ count: 16, mode: 'rain' });
    experience.coinBurst('attract');
    experience.showCashCounter({
      amountPaise,
      label: entry.label,
      mode: 'income',
    });
    experience.showReaction({
      variant: 'achievement',
      title: `+${formatCurrencyFromPaise(amountPaise)} Received!`,
      detailLine: entry.label,
      funnyLine: 'Paisa Aa Gaya! Treat yourself responsibly.',
    });
  };

  const handleRemoveIncome = (id: string) => {
    const next = incomeLog.filter((i) => i.id !== id);
    setIncomeLog(next);
    saveIncomeEntries(next);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Digital Piggy Bank & Money Tree */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>🐷</span> Digital Piggy Bank &amp; Money Tree
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Saved locally on this device to grow your tree without touching your expense totals.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
            {totals.pct}%
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 items-center rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-100 dark:border-emerald-900/40 p-3">
          {/* Transparent Piggy Bank Fill */}
          <div className="flex flex-col items-center">
            <div className="relative w-24 h-20 rounded-3xl border-2 border-pink-400 dark:border-pink-500/70 bg-white/60 dark:bg-slate-900/50 overflow-hidden shadow-inner">
              <div
                className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-amber-500 via-amber-400 to-yellow-300/90 transition-all duration-700"
                style={{ height: `${Math.max(6, totals.pct)}%` }}
              />
              <div className="relative z-10 w-full h-full flex flex-col items-center justify-center text-center px-1">
                <span className="text-[10px] font-extrabold text-slate-900 drop-shadow-xs">
                  {formatCurrencyFromPaise(totals.saved)}
                </span>
                {totals.target > 0 && (
                  <span className="text-[9px] font-semibold text-slate-800/80">
                    of {formatCurrencyFromPaise(totals.target)}
                  </span>
                )}
              </div>
            </div>
            <span className="mt-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">Piggy Bank</span>
          </div>

          {/* Growing Money Tree */}
          <div className="flex flex-col items-center">
            <MoneyTreeSvg pct={totals.pct} />
            <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
              {totals.pct >= 100
                ? 'Golden Bloom!'
                : totals.pct >= 70
                  ? 'Fruiting Tree'
                  : totals.pct >= 40
                    ? 'Growing Strong'
                    : totals.pct >= 15
                      ? 'Young Sapling'
                      : 'Fresh Sprout'}
            </span>
          </div>
        </div>

        <form onSubmit={handleAddGoal} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={goalTitle}
            onChange={(e) => setGoalTitle(e.target.value)}
            placeholder="Goal name (e.g. Goa Trip)"
            className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
          <input
            type="number"
            min="100"
            value={goalTarget}
            onChange={(e) => setGoalTarget(e.target.value)}
            placeholder="Target ₹"
            className="w-full sm:w-28 px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            className="interactive-press inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </form>

        <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
          {goals.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-2">
              Create your first savings goal to start growing your Money Tree!
            </p>
          ) : (
            goals.map((g) => {
              const gPct = Math.min(100, Math.round((g.savedPaise / Math.max(1, g.targetPaise)) * 100));
              return (
                <div
                  key={g.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 bg-slate-50/70 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {g.emoji} {g.title}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                        {formatCurrencyFromPaise(g.savedPaise)} / {formatCurrencyFromPaise(g.targetPaise)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteGoal(g.id)}
                        className="text-slate-400 hover:text-red-500"
                        aria-label={`Remove ${g.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${gPct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[100, 500].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => handleDeposit(g.id, amt)}
                        className="interactive-press px-2 py-1 rounded-lg text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-900"
                      >
                        +₹{amt}
                      </button>
                    ))}
                    <input
                      type="number"
                      min="1"
                      placeholder="Custom ₹"
                      value={depositMap[g.id] ?? ''}
                      onChange={(e) => setDepositMap((m) => ({ ...m, [g.id]: e.target.value }))}
                      className="w-20 px-2 py-1 text-[10px] font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeposit(g.id)}
                      className="interactive-press px-2 py-1 rounded-lg text-[10px] font-semibold bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                    >
                      Save
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Quick Income / Money Rain Log */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-amber-500" />
              Quick Income &amp; Money Rain
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Log salary, pocket money, or cashback to trigger a golden ₹ coin rain!
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-amber-600 dark:text-amber-400 shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
            {formatCurrencyFromPaise(totals.totalIncome)}
          </span>
        </div>

        <form onSubmit={handleLogIncome} className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={incLabel}
              onChange={(e) => setIncLabel(e.target.value)}
              placeholder="Source (e.g. Pocket Money, Cashback)"
              className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <input
              type="number"
              min="1"
              value={incAmount}
              onChange={(e) => setIncAmount(e.target.value)}
              placeholder="₹ Amount"
              className="w-full sm:w-28 px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            className="interactive-press w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold shadow-xs"
          >
            <Coins className="w-3.5 h-3.5" />
            Log Income &amp; Make It Rain
          </button>
        </form>

        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {incomeLog.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              No income entries logged yet. Add one to trigger the golden coin rain!
            </p>
          ) : (
            incomeLog.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-amber-100 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">{item.label}</p>
                  <p className="text-[10px] text-slate-500 font-mono">{item.date}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    +{formatCurrencyFromPaise(item.amountPaise)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveIncome(item.id)}
                    className="text-slate-400 hover:text-red-500"
                    aria-label="Remove income entry"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
