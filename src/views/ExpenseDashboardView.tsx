import React from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  Wallet,
  TrendingDown,
  ShieldCheck,
  AlertTriangle,
  Plus,
  ShoppingBag,
  Send,
  CalendarClock,
  SlidersHorizontal,
  ArrowRight,
  Sparkles,
  Flame,
  Award,
  Check,
  PieChart as PieChartIcon,
  BellRing,
  Users,
  Printer,
  PiggyBank,
  ChevronDown,
  CalendarDays,
  Upload,
} from 'lucide-react';
import { formatCurrencyFromPaise, formatReadableShortDate } from '../shared/calculations.ts';
import type {
  ExpenseDashboardSummary,
  ExpenseItem,
  TelegramConfigStatus,
} from '../shared/types.ts';
import { useExperience } from '../components/ExperienceProvider.tsx';
import { WalletMascotCard } from '../components/WalletMascot.tsx';
import { AnimatedCurrencyCounter } from '../components/AnimatedCurrencyCounter.tsx';
import {
  claimNewAchievements,
  computeAchievements,
  computeTrackingStreak,
  hasCheckedAffordability,
  loadNoSpendDays,
  markNoSpendDay,
  getFinancialWeather,
} from '../lib/experience.ts';
import { BudgetFuelGauge } from '../components/BudgetFuelGauge.tsx';
import { SavingsAndIncomePanel } from '../components/SavingsAndIncomePanel.tsx';
import { CategoryHeatmap } from '../components/CategoryHeatmap.tsx';
import { MoneyStoryModal } from '../components/MoneyStoryModal.tsx';
import { CategoryBubblesChart } from '../components/CategoryBubblesChart.tsx';
import { ScratchCardModal } from '../components/ScratchCardModal.tsx';

interface ExpenseDashboardViewProps {
  summary: ExpenseDashboardSummary;
  expenses: ExpenseItem[];
  subscriptionsCount?: number;
  telegramStatus: TelegramConfigStatus | null;
  darkMode: boolean;
  onAddExpense: () => void;
  onOpenImport?: () => void;
  onOpenNewSplit?: () => void;
  openSplitsCount?: number;
  onCheckAffordability: () => void;
  onNavigate: (tab: string) => void;
  onSetupDemo: () => void;
  loadingDemo: boolean;
  onLogSplitShare?: (draft: { title: string; amountPaise: number; category: string }) => void;
  userName?: string;
}

export function ExpenseDashboardView({
  summary,
  expenses,
  subscriptionsCount = 0,
  telegramStatus,
  darkMode,
  onAddExpense,
  onOpenImport,
  onOpenNewSplit,
  openSplitsCount = 0,
  onCheckAffordability,
  onNavigate,
  onSetupDemo,
  loadingDemo,
  onLogSplitShare,
  userName,
}: ExpenseDashboardViewProps) {
  const { prefs, playSound, spawnConfetti, showReaction, showCashCounter } = useExperience();
  const [noSpendDays, setNoSpendDays] = React.useState<string[]>(() => loadNoSpendDays());
  const [showSavingsPanel, setShowSavingsPanel] = React.useState(false);
  const [showHeatmap, setShowHeatmap] = React.useState(false);
  const [storyOpen, setStoryOpen] = React.useState(false);
  const [scratchOpen, setScratchOpen] = React.useState(false);
  const [catChartMode, setCatChartMode] = React.useState<'bubbles' | 'pie'>('bubbles');
  const cur = summary.currency;
  const pct = Math.min(100, Math.max(0, summary.percentBudgetUsed));

  const streakInfo = React.useMemo(
    () => computeTrackingStreak(expenses, noSpendDays),
    [expenses, noSpendDays],
  );

  const achievements = React.useMemo(
    () =>
      computeAchievements({
        expenseCount: expenses.length,
        subscriptionCount: subscriptionsCount,
        percentBudgetUsed: summary.percentBudgetUsed,
        monthlyBudgetPaise: summary.monthlyBudgetPaise,
        streak: streakInfo.currentStreak,
        affordChecked: hasCheckedAffordability(),
      }),
    [expenses.length, subscriptionsCount, summary.percentBudgetUsed, summary.monthlyBudgetPaise, streakInfo.currentStreak],
  );

  const handleMarkNoSpend = () => {
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const updated = markNoSpendDay(iso);
    setNoSpendDays(updated);
    playSound('successChime');
    const nextStreak = computeTrackingStreak(expenses, updated);
    showReaction({
      variant: 'streak',
      title: `No-Spend Day Logged! 🔥 ${nextStreak.currentStreak}d Streak`,
      detailLine: 'Saving money counts toward your daily streak too.',
      funnyLine: 'Future you is proud!',
    });
    if (prefs.achievementsEnabled && nextStreak.currentStreak >= 7) {
      const newly = claimNewAchievements(
        computeAchievements({
          expenseCount: expenses.length,
          subscriptionCount: subscriptionsCount,
          percentBudgetUsed: summary.percentBudgetUsed,
          monthlyBudgetPaise: summary.monthlyBudgetPaise,
          streak: nextStreak.currentStreak,
          affordChecked: hasCheckedAffordability(),
        }),
      );
      if (newly.length > 0) {
        spawnConfetti();
        playSound('achievement');
      }
    }
  };

  const healthBadgeClass =
    summary.budgetHealth === 'healthy'
      ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800'
      : summary.budgetHealth === 'caution'
        ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800'
        : summary.budgetHealth === 'warning' || summary.budgetHealth === 'high_risk'
          ? 'text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/50 border-orange-200 dark:border-orange-800'
          : summary.budgetHealth === 'unconfigured'
            ? 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
            : 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800';

  const pieData = summary.categoryBreakdown
    .filter((c) => c.spentPaise > 0)
    .slice(0, 7)
    .map((c) => ({ name: c.category, value: Math.round(c.spentPaise / 100), color: c.color }));

  const compareData = [
    {
      name: 'Other Expenses',
      amount: Math.round(
        Math.max(
          0,
          summary.totalExpensesPaise -
            (summary.categoryBreakdown.find((c) => c.category === 'Subscriptions')?.spentPaise ?? 0),
        ) / 100,
      ),
    },
    {
      name: 'Paid Subs',
      amount: Math.round(
        (summary.categoryBreakdown.find((c) => c.category === 'Subscriptions')?.spentPaise ?? 0) / 100,
      ),
    },
    {
      name: 'Reserved Subs',
      amount: Math.round(summary.upcomingSubscriptionsInPeriodPaise / 100),
    },
    {
      name: 'Reserved Bills',
      amount: Math.round(summary.reservedRecurringBillsPaise / 100),
    },
  ];

  const barChartData = summary.dailySeries.map((d) => ({
    label: d.label,
    amount: Math.round(d.amountPaise / 100),
  }));

  const axisColor = darkMode ? '#94A3B8' : '#64748B';
  const gridColor = darkMode ? '#1E293B' : '#E2E8F0';
  const tooltipBg = darkMode ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = darkMode ? '#334155' : '#E2E8F0';

  const kpis = [
    { label: 'Monthly Budget', value: summary.monthlyBudgetPaise > 0 ? formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur) : 'Not Set', sub: `${formatReadableShortDate(summary.periodStart)} – ${formatReadableShortDate(summary.periodEnd)}` },
    { label: 'Total Expenses', value: formatCurrencyFromPaise(summary.totalExpensesPaise, cur), sub: `${summary.percentBudgetUsed}% of budget` },
    { label: 'Remaining Budget', value: formatCurrencyFromPaise(summary.remainingBudgetPaise, cur), sub: 'Budget − Actual Spent', danger: summary.remainingBudgetPaise < 0 },
    { label: "Today's Spending", value: formatCurrencyFromPaise(summary.todaySpendingPaise, cur), sub: `Yesterday: ${formatCurrencyFromPaise(summary.yesterdaySpendingPaise, cur)}` },
    { label: 'Weekly Spending', value: formatCurrencyFromPaise(summary.weeklySpendingPaise, cur), sub: `Prev week: ${formatCurrencyFromPaise(summary.previousWeeklySpendingPaise, cur)}` },
    { label: 'Monthly Sub Burn', value: formatCurrencyFromPaise(summary.monthlySubscriptionBurnPaise, cur), sub: 'Est. only (not counted as paid)' },
    { label: 'Upcoming Payments', value: formatCurrencyFromPaise(summary.totalReservedPaise, cur), sub: `${summary.upcomingSubscriptionsCount} sub(s) + ${summary.upcomingRecurringItems.length} bill(s)` },
    { label: 'Safe Available Spending', value: formatCurrencyFromPaise(summary.safeToSpendPaise, cur), sub: 'Budget estimate (not bank balance)', highlight: true, danger: summary.safeToSpendPaise < 0 },
    { label: 'Safe Daily Limit', value: formatCurrencyFromPaise(summary.safeDailyLimitPaise, cur), sub: `Over ${summary.remainingDaysInclusive} day(s) incl. today` },
    { label: 'Est. Month-End Spend', value: formatCurrencyFromPaise(summary.projectedMonthEndPaise, cur), sub: summary.projectedOverspendingPaise > 0 ? `Overspend est: ${formatCurrencyFromPaise(summary.projectedOverspendingPaise, cur)}` : 'On track (estimate)', danger: summary.projectedOverspendingPaise > 0 },
    { label: 'Estimated Savings', value: summary.estimatedSavingsPaise !== null ? formatCurrencyFromPaise(summary.estimatedSavingsPaise, cur) : '—', sub: summary.totalIncomeOrPocketPaise !== null ? 'Income/pocket − est. spend' : 'Budget − est. spend' },
    { label: 'Budget Health Status', value: summary.budgetHealthLabel, sub: summary.shortfallPaise > 0 ? `Shortfall: ${formatCurrencyFromPaise(summary.shortfallPaise, cur)}` : 'Active monitoring', badge: true },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Paisa Buddy Mascot */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Expense Tracker
            </p>
            {(() => {
              const weather = getFinancialWeather(summary.percentBudgetUsed, summary.monthlyBudgetPaise > 0);
              return (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${weather.cardClass}`}
                  title={weather.desc}
                >
                  <span>{weather.emoji}</span>
                  <span>{weather.label}</span>
                </span>
              );
            })()}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Financial Overview
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Safe-to-Spend is a deterministic budget estimate based on recorded expenses and upcoming bills, not your bank balance.
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-4">
            <button
              type="button"
              onClick={onAddExpense}
              className="interactive-press inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Add Expense
            </button>
            <button
              type="button"
              onClick={onCheckAffordability}
              className="interactive-press inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ShoppingBag className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Can I Buy?
            </button>
            {onOpenImport && (
              <button
                type="button"
                onClick={onOpenImport}
                className="interactive-press inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/35 text-sm font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50"
              >
                <Upload className="w-4 h-4" />
                Import SMS / CSV
              </button>
            )}
          </div>
        </div>

        {prefs.mascotEnabled && (
          <WalletMascotCard
            percentUsed={summary.percentBudgetUsed}
            budgetConfigured={summary.monthlyBudgetPaise > 0}
            safeToSpendPaise={summary.safeToSpendPaise}
            funnyMessagesEnabled={prefs.funnyMessages}
          />
        )}
      </div>

      {/* Clean Tools Grid — clear spacing & plain labels for mobile & desktop */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: 'Split Bill',
            sub: openSplitsCount > 0 ? `${openSplitsCount} open balance(s)` : 'Share & track UPI',
            icon: Users,
            onClick: () => (onOpenNewSplit ? onOpenNewSplit() : onNavigate('exp-splits')),
            tint: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
          },
          { label: 'Money Story', sub: 'Monthly recap PNG', icon: Sparkles, onClick: () => setStoryOpen(true), tint: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400' },
          { label: 'Piggy Bank', sub: showSavingsPanel ? 'Hide goals & rain' : 'Goals & money rain', icon: PiggyBank, onClick: () => setShowSavingsPanel((s) => !s), tint: showSavingsPanel ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400' },
          { label: 'Split Tracker', sub: 'Settle & remind', icon: SlidersHorizontal, onClick: () => onNavigate('exp-splits'), tint: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400' },
        ].map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.label}
              type="button"
              onClick={tool.onClick}
              className="interactive-press flex items-center gap-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-blue-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tool.tint}`}>
                <Icon className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">
                  {tool.label}
                </p>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {tool.sub}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Expandable Digital Piggy Bank, Money Tree & Income Money Rain */}
      {showSavingsPanel && <SavingsAndIncomePanel />}

      {/* Budget Fuel Gauge, Wallet Weight, Balloon & Safe-to-Spend Today */}
      <BudgetFuelGauge summary={summary} />

      {/* Collapsible 30-Day Spending Heatmap + Print button */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-5 py-3.5">
          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className="flex-1 flex items-center gap-2.5 text-left"
          >
            <CalendarDays className="w-4 h-4 text-blue-500 shrink-0" />
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                30-Day Spending Heatmap
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {showHeatmap ? 'Tap to collapse calendar view' : 'Tap to inspect daily spending colors'}
              </p>
            </div>
            <ChevronDown className={`w-4 h-4 text-slate-400 ml-auto transition-transform ${showHeatmap ? 'rotate-180' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
        </div>
        {showHeatmap && (
          <div className="px-4 pb-4 pt-1">
            <CategoryHeatmap expenses={expenses} timezone="Asia/Kolkata" />
          </div>
        )}
      </div>

      {/* Money Story & Scratch Card Modals */}
      <MoneyStoryModal
        open={storyOpen}
        onClose={() => setStoryOpen(false)}
        summary={summary}
        expenses={expenses}
        monthlySubBurnPaise={summary.monthlySubscriptionBurnPaise}
      />
      <ScratchCardModal
        open={scratchOpen}
        onClose={() => setScratchOpen(false)}
        summary={summary}
        expenseCount={expenses.length}
        streakDays={streakInfo.currentStreak}
        userName={userName}
        onViewReport={() => onNavigate('exp-analytics')}
      />

      {/* Onboarding Banner if budget not set */}
      {summary.monthlyBudgetPaise <= 0 && (
        <div className="rounded-2xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/30 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Complete your Financial Setup to unlock Safe-to-Spend alerts
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Set a monthly budget (income is optional for students) or load the Hackathon Live Demo (₹10,000 budget, ₹7,500 expenses, ₹2,000 reserved).
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('exp-budget')}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              Configure Budget
            </button>
            <button
              type="button"
              onClick={onSetupDemo}
              disabled={loadingDemo}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-60"
            >
              {loadingDemo ? 'Loading...' : 'Load Live Demo'}
            </button>
          </div>
        </div>
      )}

      {/* Monthly Budget Progress Bar with Milestones & Riding Rupee Coin */}
      {summary.monthlyBudgetPaise > 0 && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Monthly Budget Usage
              </span>
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${healthBadgeClass}`}>
                {summary.budgetHealthLabel}
              </span>
            </div>
            <div className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-white">
              <AnimatedCurrencyCounter valuePaise={summary.totalExpensesPaise} currency={cur} />{' '}
              <span className="text-slate-400 font-medium">
                / {formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur)} ({summary.percentBudgetUsed}%)
              </span>
            </div>
          </div>

          <div className="relative pt-2 pb-1">
            <div className="relative h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-visible">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${
                  summary.percentBudgetUsed > 100
                    ? 'bg-gradient-to-r from-red-500 to-rose-700'
                    : summary.percentBudgetUsed >= 90
                      ? 'bg-gradient-to-r from-orange-500 to-red-600'
                      : summary.percentBudgetUsed >= 80
                        ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                        : summary.percentBudgetUsed >= 70
                          ? 'bg-gradient-to-r from-blue-500 to-amber-500'
                          : 'bg-gradient-to-r from-emerald-500 to-blue-600'
                }`}
                style={{ width: `${pct}%` }}
              />
              {/* Milestone Ticks */}
              {[50, 70, 80, 90].map((ms) => (
                <div
                  key={ms}
                  className="absolute top-0 bottom-0 w-px bg-white/80 dark:bg-slate-900/80"
                  style={{ left: `${ms}%` }}
                  title={`${ms}% milestone`}
                />
              ))}
              {/* Gliding Golden Rupee Coin Tip */}
              {prefs.coinAnimations && pct >= 4 && (
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-gradient-to-br from-yellow-200 via-amber-400 to-amber-600 border border-amber-700 shadow-sm flex items-center justify-center text-[10px] font-black text-amber-950 transition-all duration-700 ease-out select-none"
                  style={{ left: `${pct}%` }}
                  aria-hidden="true"
                >
                  ₹
                </div>
              )}
            </div>
            <div className="flex items-center justify-between text-[9.5px] font-semibold text-slate-400 mt-1.5 tabular-nums">
              <span>0%</span>
              <span className={summary.percentBudgetUsed >= 50 ? 'text-amber-600 dark:text-amber-400' : ''}>50%</span>
              <span className={summary.percentBudgetUsed >= 70 ? 'text-amber-600 dark:text-amber-400' : ''}>70%</span>
              <span className={summary.percentBudgetUsed >= 80 ? 'text-orange-600 dark:text-orange-400' : ''}>80%</span>
              <span className={summary.percentBudgetUsed >= 90 ? 'text-red-600 dark:text-red-400' : ''}>90%</span>
              <span className={summary.percentBudgetUsed >= 100 ? 'text-red-600 dark:text-red-400 font-bold' : ''}>100%</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              Remaining: <AnimatedCurrencyCounter valuePaise={summary.remainingBudgetPaise} currency={cur} />
            </span>
            <span>Reserved Upcoming Bills: {formatCurrencyFromPaise(summary.totalReservedPaise, cur)}</span>
            <span className={summary.safeToSpendPaise < 0 ? 'font-bold text-red-600 dark:text-red-400' : 'font-bold text-emerald-600 dark:text-emerald-400'}>
              {summary.safeToSpendPaise < 0 ? 'Expected Shortfall: ' : 'Actually Safe to Spend: '}
              <AnimatedCurrencyCounter valuePaise={Math.abs(summary.safeToSpendPaise)} currency={cur} />
            </span>
          </div>
        </div>
      )}

      {/* Compact Daily Tracking Streak & Achievements Strip */}
      {(prefs.streaksEnabled || prefs.achievementsEnabled) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {prefs.streaksEnabled && (
            <div className={`${prefs.achievementsEnabled ? 'lg:col-span-5' : 'lg:col-span-12'} rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-500 flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {streakInfo.currentStreak} Day Tracking Streak
                    </p>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Best: {streakInfo.longestStreak} day(s)
                    </p>
                  </div>
                </div>
                {!streakInfo.todayLogged ? (
                  <button
                    type="button"
                    onClick={handleMarkNoSpend}
                    className="interactive-press px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 whitespace-nowrap"
                  >
                    No-Spend Day
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    <Check className="w-3.5 h-3.5" /> Today done
                  </span>
                )}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {streakInfo.last7Days.map((d) => (
                  <div
                    key={d.date}
                    className={`rounded-lg py-1.5 text-center text-[10px] font-bold border transition-colors ${
                      d.active
                        ? d.noSpend
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-orange-50 dark:bg-orange-950/40 border-orange-300 dark:border-orange-800 text-orange-700 dark:text-orange-300'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/50 text-slate-400'
                    }`}
                  >
                    {d.label}
                  </div>
                ))}
              </div>
            </div>
          )}

          {prefs.achievementsEnabled && (
            <div className={`${prefs.streaksEnabled ? 'lg:col-span-7' : 'lg:col-span-12'} rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 space-y-2.5`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-500" />
                  Achievements
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums ml-1">
                    {achievements.filter((a) => a.unlocked).length}/{achievements.length}
                  </span>
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScratchOpen(true)}
                    className="interactive-press px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-400 text-amber-950 text-[10.5px] font-extrabold shadow-xs hover:brightness-105 whitespace-nowrap"
                  >
                    🎟️ Scratch Card
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      showCashCounter({
                        amountPaise: summary.totalExpensesPaise,
                        label: 'Monthly Spending Total',
                        mode: 'expense',
                        currency: cur,
                      })
                    }
                    className="interactive-press px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10.5px] font-bold hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    💵 Count Cash
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {achievements.map((a) => (
                  <div
                    key={a.id}
                    className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 transition-colors ${
                      a.unlocked
                        ? 'border-amber-200/90 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/25'
                        : 'border-slate-200/60 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 opacity-60'
                    }`}
                    title={a.desc}
                  >
                    <span className="text-base leading-none shrink-0">{a.emoji}</span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                        {a.title}
                      </p>
                      <p className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">
                        {a.unlocked ? 'Unlocked' : a.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 12 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
        {kpis.map((k) => (
          <div
            key={k.label}
            data-balance-hover={
              k.highlight || k.label === 'Remaining Budget' || k.label === 'Monthly Budget'
                ? 'true'
                : undefined
            }
            className={`interactive-card rounded-2xl border p-3 sm:p-4 ${
              k.highlight
                ? k.danger
                  ? 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30'
                  : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20'
                : 'border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <p className="text-[10.5px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 leading-snug">{k.label}</p>
            <p
              className={`text-base sm:text-xl font-extrabold tracking-tight tabular-nums mt-1 truncate ${
                k.danger ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'
              }`}
            >
              {k.value}
            </p>
            <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Warnings & Prediction Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Proactive Budget Warnings
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('exp-alerts')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
            >
              Alert settings <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {summary.warnings.length === 0 ? (
            <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900 p-4 flex items-center gap-3 text-xs text-emerald-800 dark:text-emerald-300">
              <ShieldCheck className="w-5 h-5 shrink-0" />
              <span>Your spending is currently inside all monthly and category budget limits.</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {summary.warnings.slice(0, 4).map((w, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border p-3.5 text-xs ${
                    w.level === 'critical'
                      ? 'border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-red-900 dark:text-red-200'
                      : w.level === 'warning'
                        ? 'border-orange-200 dark:border-orange-900 bg-orange-50/70 dark:bg-orange-950/30 text-orange-900 dark:text-orange-200'
                        : 'border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <p className="font-bold">{w.title}</p>
                  <p className="mt-0.5 opacity-90">{w.detail}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Rule-Based Spending Forecast
            </h2>
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Estimate</span>
          </div>
          <div className="space-y-2.5 text-xs tabular-nums">
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Avg. Daily Variable Spend</span>
              <span className="font-bold text-slate-900 dark:text-white">{formatCurrencyFromPaise(summary.avgDailyVariablePaise, cur)}/day</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Remaining Future Days</span>
              <span className="font-bold text-slate-900 dark:text-white">{summary.futureDays} day(s)</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Projected Month-End Total</span>
              <span className={`font-extrabold ${summary.projectedOverspendingPaise > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>
                {formatCurrencyFromPaise(summary.projectedMonthEndPaise, cur)}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-500 dark:text-slate-400">Recommended Daily Target</span>
              <span className="font-bold text-blue-600 dark:text-blue-400">
                {formatCurrencyFromPaise(summary.recommendedDailyToStayInBudgetPaise, cur)}/day
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Send className={`w-4 h-4 ${telegramStatus?.connected ? 'text-emerald-500' : 'text-slate-400'}`} />
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {telegramStatus?.connected ? 'Telegram Two-Way Sync Active' : 'Telegram Not Connected'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('telegram')}
              className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
            >
              {telegramStatus?.connected ? 'Manage' : 'Connect'}
            </button>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Category-wise Expenses</h2>
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[10.5px] font-bold">
              <button
                type="button"
                onClick={() => setCatChartMode('bubbles')}
                className={`px-2 py-1 rounded-md transition-colors ${
                  catChartMode === 'bubbles'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                🫧 Bubbles
              </button>
              <button
                type="button"
                onClick={() => setCatChartMode('pie')}
                className={`px-2 py-1 rounded-md transition-colors ${
                  catChartMode === 'pie'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Pie
              </button>
            </div>
          </div>
          {catChartMode === 'bubbles' ? (
            <CategoryBubblesChart
              categories={summary.categoryBreakdown}
              currency={cur}
              onViewTransactions={() => onNavigate('exp-list')}
              onAddExpense={(category) => {
                if (onLogSplitShare) {
                  onLogSplitShare({ title: '', amountPaise: 0, category });
                } else {
                  onAddExpense();
                }
              }}
            />
          ) : pieData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">
              Add expenses to see category distribution.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={84} paddingAngle={2}>
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => [`₹${Number(Array.isArray(val) ? val[0] : (val ?? 0)).toLocaleString('en-IN')}`, 'Spent']}
                    contentStyle={{ backgroundColor: tooltipBg, borderColor: tooltipBorder, borderRadius: 12, fontSize: 12 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Daily Spending (Last 14 Days)</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
                <Tooltip
                  formatter={(val) => [`₹${Number(Array.isArray(val) ? val[0] : (val ?? 0)).toLocaleString('en-IN')}`, 'Spent']}
                  contentStyle={{ backgroundColor: tooltipBg, borderColor: tooltipBorder, borderRadius: 12, fontSize: 12 }}
                />
                <Bar dataKey="amount" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Expense vs Subscription + Recent + Upcoming */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Expenses vs Subscriptions</h2>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={compareData} layout="vertical" margin={{ left: 10, right: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis type="number" tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" tick={{ fill: axisColor, fontSize: 10 }} width={92} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val) => [`₹${Number(Array.isArray(val) ? val[0] : (val ?? 0)).toLocaleString('en-IN')}`, 'Amount']}
                  contentStyle={{ backgroundColor: tooltipBg, borderColor: tooltipBorder, borderRadius: 12, fontSize: 12 }}
                />
                <Bar dataKey="amount" fill="#4F46E5" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Transactions</h2>
            <button type="button" onClick={() => onNavigate('exp-list')} className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">
              View all
            </button>
          </div>
          {expenses.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No expenses recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {expenses.slice(0, 5).map((e) => (
                <div key={e.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{e.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {e.category} · {e.paymentMethod} · {formatReadableShortDate(e.expenseDate)}
                    </p>
                  </div>
                  <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                    {formatCurrencyFromPaise(e.amountPaise, e.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Reserved Upcoming Payments
            </h2>
          </div>
          {summary.upcomingSubscriptionItems.length === 0 && summary.upcomingRecurringItems.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              No unpaid subscriptions or bills due in this budget period.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {summary.upcomingSubscriptionItems.slice(0, 4).map((s) => (
                <div key={`sub-${s.id}`} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{s.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Subscription · due {formatReadableShortDate(s.dueDate)}
                    </p>
                  </div>
                  <span className="text-xs font-bold tabular-nums text-indigo-600 dark:text-indigo-400 shrink-0">
                    {formatCurrencyFromPaise(s.amountPaise, cur)}
                  </span>
                </div>
              ))}
              {summary.upcomingRecurringItems.slice(0, 3).map((r) => (
                <div key={`rec-${r.id}`} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{r.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Recurring bill · due {formatReadableShortDate(r.dueDate)}
                    </p>
                  </div>
                  <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                    {formatCurrencyFromPaise(r.amountPaise, cur)}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> Try Demo
            </span>
            <button
              type="button"
              onClick={onSetupDemo}
              disabled={loadingDemo}
              className="font-semibold text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50"
            >
              {loadingDemo ? 'Setting up...' : 'Load ₹10k Demo Scenario'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
