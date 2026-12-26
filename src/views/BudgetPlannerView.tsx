import React, { useEffect, useState } from 'react';
import {
  Wallet,
  Plus,
  Trash2,
  ShoppingBag,
  Sparkles,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import {
  formatCurrencyFromPaise,
  paiseToRupeesInput,
  rupeesToPaise,
} from '../shared/calculations.ts';
import {
  EXPENSE_CATEGORIES,
  SUPPORTED_TIMEZONES,
  type BudgetConfig,
  type CategoryBudgetItem,
  type ExpenseDashboardSummary,
} from '../shared/types.ts';

interface BudgetPlannerViewProps {
  budget: BudgetConfig | null;
  categoryBudgets: CategoryBudgetItem[];
  summary: ExpenseDashboardSummary;
  onSaveBudget: (payload: {
    monthlyIncomePaise: number | null;
    pocketMoneyPaise: number | null;
    monthlyBudgetPaise: number;
    savingsGoalPaise: number | null;
    dailySpendingLimitPaise: number | null;
    currency: 'INR';
    budgetResetDay: number;
    timezone: string;
    warningThresholds: number[];
    largeExpenseThresholdPaise: number;
  }) => Promise<void>;
  onSaveCategoryBudget: (category: string, amountPaise: number) => Promise<void>;
  onDeleteCategoryBudget: (category: string) => Promise<void>;
  onOpenAffordability: () => void;
  onSetupDemo: () => Promise<void>;
  onSimulateOverspending: () => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export function BudgetPlannerView({
  budget,
  categoryBudgets,
  summary,
  onSaveBudget,
  onSaveCategoryBudget,
  onDeleteCategoryBudget,
  onOpenAffordability,
  onSetupDemo,
  onSimulateOverspending,
  onResetDemo,
}: BudgetPlannerViewProps) {
  const [monthlyBudget, setMonthlyBudget] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [pocketMoney, setPocketMoney] = useState('');
  const [savingsGoal, setSavingsGoal] = useState('');
  const [dailyLimit, setDailyLimit] = useState('');
  const [resetDay, setResetDay] = useState(1);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [largeThreshold, setLargeThreshold] = useState('2000');
  const [thresholdsText, setThresholdsText] = useState('50, 70, 80, 90, 100');
  const [saving, setSaving] = useState(false);

  const [newCat, setNewCat] = useState<string>('Food & Dining');
  const [newCatAmt, setNewCatAmt] = useState('');
  const [demoBusy, setDemoBusy] = useState(false);

  useEffect(() => {
    setMonthlyBudget(budget?.monthlyBudgetPaise ? paiseToRupeesInput(budget.monthlyBudgetPaise) : '');
    setMonthlyIncome(budget?.monthlyIncomePaise ? paiseToRupeesInput(budget.monthlyIncomePaise) : '');
    setPocketMoney(budget?.pocketMoneyPaise ? paiseToRupeesInput(budget.pocketMoneyPaise) : '');
    setSavingsGoal(budget?.savingsGoalPaise ? paiseToRupeesInput(budget.savingsGoalPaise) : '');
    setDailyLimit(budget?.dailySpendingLimitPaise ? paiseToRupeesInput(budget.dailySpendingLimitPaise) : '');
    setResetDay(budget?.budgetResetDay ?? 1);
    setTimezone(budget?.timezone ?? 'Asia/Kolkata');
    setLargeThreshold(paiseToRupeesInput(budget?.largeExpenseThresholdPaise ?? 200_000));
    setThresholdsText((budget?.warningThresholds ?? [50, 70, 80, 90, 100]).join(', '));
  }, [budget]);

  const handleSubmitBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedThresholds = thresholdsText
        .split(',')
        .map((s) => Number(s.trim().replace('%', '')))
        .filter((n) => Number.isInteger(n) && n >= 1 && n <= 200);
      await onSaveBudget({
        monthlyBudgetPaise: rupeesToPaise(monthlyBudget),
        monthlyIncomePaise: monthlyIncome.trim() ? rupeesToPaise(monthlyIncome) : null,
        pocketMoneyPaise: pocketMoney.trim() ? rupeesToPaise(pocketMoney) : null,
        savingsGoalPaise: savingsGoal.trim() ? rupeesToPaise(savingsGoal) : null,
        dailySpendingLimitPaise: dailyLimit.trim() ? rupeesToPaise(dailyLimit) : null,
        currency: 'INR',
        budgetResetDay: Math.min(28, Math.max(1, resetDay)),
        timezone,
        warningThresholds: parsedThresholds.length ? parsedThresholds : [50, 70, 80, 90, 100],
        largeExpenseThresholdPaise: Math.max(100, rupeesToPaise(largeThreshold || '2000')),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddCatBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const paise = rupeesToPaise(newCatAmt);
    if (paise < 100) return;
    await onSaveCategoryBudget(newCat, paise);
    setNewCatAmt('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Expense Tracker
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Budget Planner &amp; Financial Setup
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Students can set a monthly budget without entering salary or income. Syncs instantly with Telegram.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAffordability}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold"
        >
          <ShoppingBag className="w-4 h-4" />
          Can I Afford It?
        </button>
      </div>

      {/* Financial Setup Form */}
      <form
        onSubmit={(e) => void handleSubmitBudget(e)}
        className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 space-y-5"
      >
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Monthly Budget &amp; Setup</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Monthly Spending Budget (₹) *
            </label>
            <input
              type="number"
              min="0"
              value={monthlyBudget}
              onChange={(e) => setMonthlyBudget(e.target.value)}
              placeholder="e.g. 20000"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Monthly Income (Optional)
            </label>
            <input
              type="number"
              min="0"
              value={monthlyIncome}
              onChange={(e) => setMonthlyIncome(e.target.value)}
              placeholder="Optional for students"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Pocket Money (Optional)
            </label>
            <input
              type="number"
              min="0"
              value={pocketMoney}
              onChange={(e) => setPocketMoney(e.target.value)}
              placeholder="e.g. 8000"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Savings Goal (Optional)
            </label>
            <input
              type="number"
              min="0"
              value={savingsGoal}
              onChange={(e) => setSavingsGoal(e.target.value)}
              placeholder="e.g. 10000"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Daily Spending Limit (Optional)
            </label>
            <input
              type="number"
              min="0"
              value={dailyLimit}
              onChange={(e) => setDailyLimit(e.target.value)}
              placeholder="Auto-calculated if empty"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Large Expense Warning (₹)
            </label>
            <input
              type="number"
              min="1"
              value={largeThreshold}
              onChange={(e) => setLargeThreshold(e.target.value)}
              placeholder="2000"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Budget Reset Day (1–28)
            </label>
            <input
              type="number"
              min="1"
              max="28"
              value={resetDay}
              onChange={(e) => setResetDay(Number(e.target.value) || 1)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Preferred Time Zone
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              {SUPPORTED_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>{tz}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Alert Thresholds (%)
            </label>
            <input
              type="text"
              value={thresholdsText}
              onChange={(e) => setThresholdsText(e.target.value)}
              placeholder="50, 70, 80, 90, 100"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Budget Settings'}
          </button>
        </div>
      </form>

      {/* Category Budgets */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Category-wise Budgets</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Set spending caps per category. You can also set them in Telegram using <code className="font-mono">/setcategory food 5000</code>.
          </p>
        </div>

        <form onSubmit={(e) => void handleAddCatBudget(e)} className="flex flex-wrap gap-2.5">
          <select
            value={newCat}
            onChange={(e) => setNewCat(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            type="number"
            min="1"
            value={newCatAmt}
            onChange={(e) => setNewCatAmt(e.target.value)}
            placeholder="Monthly limit (₹)"
            className="w-40 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Set Limit
          </button>
        </form>

        {categoryBudgets.length === 0 ? (
          <p className="text-xs text-slate-400">No category limits set yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {categoryBudgets.map((cb) => {
              const stat = summary.categoryBreakdown.find((c) => c.category === cb.category);
              const spent = stat?.spentPaise ?? 0;
              const pct = cb.amountPaise > 0 ? Math.round((spent / cb.amountPaise) * 1000) / 10 : 0;
              const over = spent > cb.amountPaise;
              return (
                <div key={cb.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{cb.category}</span>
                    <button
                      type="button"
                      onClick={() => void onDeleteCategoryBudget(cb.category)}
                      className="text-slate-400 hover:text-red-500"
                      aria-label={`Remove ${cb.category} budget`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex justify-between text-xs tabular-nums">
                    <span className="text-slate-600 dark:text-slate-300">
                      {formatCurrencyFromPaise(spent)} / {formatCurrencyFromPaise(cb.amountPaise)}
                    </span>
                    <span className={`font-bold ${over ? 'text-red-600 dark:text-red-400' : pct >= 80 ? 'text-orange-600 dark:text-orange-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {pct}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${over ? 'bg-red-600' : pct >= 80 ? 'bg-orange-500' : 'bg-blue-600'}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {over
                      ? `Exceeded by ${formatCurrencyFromPaise(spent - cb.amountPaise)}`
                      : `Remaining: ${formatCurrencyFromPaise(cb.amountPaise - spent)}`}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Hackathon Live Demo Mode */}
      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/50 dark:bg-indigo-950/20 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Hackathon Live Demo Mode (Expense &amp; Shortfall Script)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Sets demo budget to ₹10,000, adds ₹7,500 sample expenses, and reserves ₹2,000 in upcoming demo subscriptions → Safe to Spend: ₹500. Demo records stay tagged separately.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={demoBusy}
            onClick={() => {
              setDemoBusy(true);
              void onSetupDemo().finally(() => setDemoBusy(false));
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Load Demo Scenario (₹10k / ₹7.5k / ₹2k)
          </button>
          <button
            type="button"
            disabled={demoBusy}
            onClick={() => {
              setDemoBusy(true);
              void onSimulateOverspending().finally(() => setDemoBusy(false));
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-60"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Simulate ₹600 Dinner (Triggers 81% &amp; Shortfall)
          </button>
          <button
            type="button"
            disabled={demoBusy}
            onClick={() => {
              setDemoBusy(true);
              void onResetDemo().finally(() => setDemoBusy(false));
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo Data
          </button>
        </div>
        <p className="text-[11px] text-slate-600 dark:text-slate-400">
          Next in Telegram: send <code className="font-mono">/canibuy 1000 shoes</code> (warns ₹500 shortfall) → <code className="font-mono">/add 600 food dinner</code> → <code className="font-mono">/monthly</code> → <code className="font-mono">/export</code>.
        </p>
      </div>
    </div>
  );
}
