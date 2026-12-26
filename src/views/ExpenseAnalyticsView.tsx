import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from 'recharts';
import { Download } from 'lucide-react';
import { formatCurrencyFromPaise, formatReadableShortDate } from '../shared/calculations.ts';
import type { ExpenseDashboardSummary, ExpenseItem } from '../shared/types.ts';
import { CategoryBubblesChart } from '../components/CategoryBubblesChart.tsx';

interface ExpenseAnalyticsViewProps {
  summary: ExpenseDashboardSummary;
  expenses: ExpenseItem[];
  darkMode: boolean;
  onExportCsv: (period: 'today' | 'week' | 'month' | 'year') => void;
  onViewCategory?: (category: string) => void;
  onAddExpenseDraft?: (category: string) => void;
}

export function ExpenseAnalyticsView({
  summary,
  expenses,
  darkMode,
  onExportCsv,
  onViewCategory,
  onAddExpenseDraft,
}: ExpenseAnalyticsViewProps) {
  const cur = summary.currency;
  const axisColor = darkMode ? '#94A3B8' : '#64748B';
  const gridColor = darkMode ? '#1E293B' : '#E2E8F0';
  const tooltipBg = darkMode ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = darkMode ? '#334155' : '#E2E8F0';

  const catBudgetVsActual = summary.categoryBreakdown
    .filter((c) => c.spentPaise > 0 || (c.budgetPaise ?? 0) > 0)
    .slice(0, 8)
    .map((c) => ({
      category: c.category.length > 12 ? `${c.category.slice(0, 11)}…` : c.category,
      actual: Math.round(c.spentPaise / 100),
      budget: Math.round((c.budgetPaise ?? 0) / 100),
    }));

  const pieData = summary.categoryBreakdown
    .filter((c) => c.spentPaise > 0)
    .map((c) => ({ name: c.category, value: Math.round(c.spentPaise / 100), color: c.color }));

  const paymentData = summary.paymentBreakdown.map((p) => ({
    method: p.paymentMethod,
    amount: Math.round(p.amountPaise / 100),
    count: p.count,
  }));

  const periodCompare = [
    { label: 'Previous Period', amount: Math.round(summary.previousPeriodExpensesPaise / 100) },
    { label: 'Current Period', amount: Math.round(summary.totalExpensesPaise / 100) },
    { label: 'Est. Month-End', amount: Math.round(summary.projectedMonthEndPaise / 100) },
  ];

  // Build simple 28-day intensity grid heatmap
  const spendByDate = new Map<string, number>();
  for (const e of expenses) {
    spendByDate.set(e.expenseDate, (spendByDate.get(e.expenseDate) ?? 0) + e.amountPaise);
  }
  const heatmapDays = summary.dailySeries.map((d) => {
    const val = d.amountPaise;
    const max = Math.max(10000, ...summary.dailySeries.map((x) => x.amountPaise));
    const ratio = val / max;
    const cls =
      val === 0
        ? 'bg-slate-100 dark:bg-slate-800'
        : ratio > 0.75
          ? 'bg-blue-700'
          : ratio > 0.45
            ? 'bg-blue-500'
            : ratio > 0.2
              ? 'bg-blue-300 dark:bg-blue-800'
              : 'bg-blue-100 dark:bg-blue-950';
    return { ...d, cls };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Expense Tracker
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Expense Analytics &amp; Reports
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            All metrics and month-end estimates are computed using deterministic formulas.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['today', 'week', 'month', 'year'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onExportCsv(p)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 capitalize"
            >
              <Download className="w-3.5 h-3.5" />
              {p} CSV
            </button>
          ))}
        </div>
      </div>

      {/* Top Snapshot Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Avg. Daily Variable Spend</p>
          <p className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
            {formatCurrencyFromPaise(summary.avgDailyVariablePaise, cur)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Est. Month-End Spend</p>
          <p className={`text-xl font-extrabold tabular-nums mt-1 ${summary.projectedOverspendingPaise > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>
            {formatCurrencyFromPaise(summary.projectedMonthEndPaise, cur)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">This Week vs Last Week</p>
          <p className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
            {formatCurrencyFromPaise(summary.weeklySpendingPaise, cur)}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Last week: {formatCurrencyFromPaise(summary.previousWeeklySpendingPaise, cur)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Estimated Savings</p>
          <p className="text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {summary.estimatedSavingsPaise !== null ? formatCurrencyFromPaise(summary.estimatedSavingsPaise, cur) : '—'}
          </p>
        </div>
      </div>

      {/* Interactive Floating Category Bubbles */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>🫧</span> Floating Category Bubbles
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bubble size reflects actual spending. Drag, throw, or tap any bubble for details.
            </p>
          </div>
        </div>
        <CategoryBubblesChart
          categories={summary.categoryBreakdown}
          currency={cur}
          onViewTransactions={onViewCategory}
          onAddExpense={onAddExpenseDraft}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Budget vs Actual by Category</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={catBudgetVsActual}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="category" tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} width={48} />
                <Tooltip contentStyle={{ backgroundColor: tooltipBg, borderColor: tooltipBorder, borderRadius: 12, fontSize: 12 }} />
                <Bar dataKey="budget" name="Budget (₹)" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                <Bar dataKey="actual" name="Spent (₹)" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Category Share</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={56} outerRadius={90} paddingAngle={2}>
                  {pieData.map((d, i) => (
                    <Cell key={i} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v) => [`₹${Number(Array.isArray(v) ? v[0] : (v ?? 0)).toLocaleString('en-IN')}`, 'Spent']}
                  contentStyle={{ backgroundColor: tooltipBg, borderColor: tooltipBorder, borderRadius: 12, fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Daily Trend (14 Days)</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={summary.dailySeries.map((d) => ({ label: d.label, amount: Math.round(d.amountPaise / 100) }))}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} width={45} />
                <Tooltip contentStyle={{ backgroundColor: tooltipBg, borderColor: tooltipBorder, borderRadius: 12, fontSize: 12 }} />
                <Line type="monotone" dataKey="amount" name="Spent (₹)" stroke="#2563EB" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">Period Comparison &amp; Forecast</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={periodCompare}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
                <Tooltip contentStyle={{ backgroundColor: tooltipBg, borderColor: tooltipBorder, borderRadius: 12, fontSize: 12 }} />
                <Bar dataKey="amount" name="Amount (₹)" fill="#0D9488" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Heatmap + Payment Methods + Largest Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Spending Intensity (Last 14 Days)</h2>
          <div className="grid grid-cols-7 gap-2">
            {heatmapDays.map((d) => (
              <div
                key={d.date}
                title={`${formatReadableShortDate(d.date)}: ${formatCurrencyFromPaise(d.amountPaise)}`}
                className={`aspect-square rounded-lg ${d.cls} flex items-center justify-center text-[10px] font-semibold text-slate-700 dark:text-slate-200`}
              >
                {d.date.slice(8, 10)}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Darker squares represent higher daily spending. Hover any day for the exact amount.
          </p>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Payment Method Breakdown</h2>
          {paymentData.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No transactions yet.</p>
          ) : (
            <div className="space-y-2.5">
              {paymentData.map((p) => (
                <div key={p.method} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{p.method}</p>
                    <p className="text-[11px] text-slate-400">{p.count} transaction(s)</p>
                  </div>
                  <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                    ₹{p.amount.toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Largest Expenses</h2>
          {summary.largestExpenses.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No transactions in current period.</p>
          ) : (
            <div className="space-y-2.5">
              {summary.largestExpenses.map((e) => (
                <div key={e.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <div className="min-w-0 pr-2">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">{e.title}</p>
                    <p className="text-[11px] text-slate-400">{e.category} · {formatReadableShortDate(e.expenseDate)}</p>
                  </div>
                  <span className="font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                    {formatCurrencyFromPaise(e.amountPaise)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
