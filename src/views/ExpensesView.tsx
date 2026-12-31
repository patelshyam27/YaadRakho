import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Pencil,
  Trash2,
  Repeat,
  CheckCircle2,
  Upload,
} from 'lucide-react';
import {
  addDaysToDateOnly,
  formatCurrencyFromPaise,
  formatReadableShortDate,
  getTodayInTimezone,
} from '../shared/calculations.ts';
import { getBudgetPeriodBounds, getCurrentWeekRange } from '../shared/expense-calculations.ts';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  type BudgetConfig,
  type ExpenseItem,
  type RecurringExpenseItem,
} from '../shared/types.ts';

interface ExpensesViewProps {
  expenses: ExpenseItem[];
  recurringExpenses: RecurringExpenseItem[];
  budget: BudgetConfig | null;
  timezone: string;
  onAddExpense: () => void;
  onOpenImport?: () => void;
  onEditExpense: (item: ExpenseItem) => void;
  onDeleteExpense: (item: ExpenseItem) => void;
  onExportCsv: (period: 'today' | 'week' | 'month' | 'year' | 'custom', start?: string, end?: string) => void;
  onMarkRecurringPaid: (item: RecurringExpenseItem) => void;
  onDeleteRecurring: (item: RecurringExpenseItem) => void;
}

export function ExpensesView({
  expenses,
  recurringExpenses,
  budget,
  timezone,
  onAddExpense,
  onOpenImport,
  onEditExpense,
  onDeleteExpense,
  onExportCsv,
  onMarkRecurringPaid,
  onDeleteRecurring,
}: ExpensesViewProps) {
  const [periodTab, setPeriodTab] = useState<'all' | 'today' | 'week' | 'month' | 'year'>('month');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');
  const [dateFilter, setDateFilter] = useState('');

  const today = getTodayInTimezone(timezone);
  const week = getCurrentWeekRange(timezone);
  const bounds = getBudgetPeriodBounds(budget?.budgetResetDay ?? 1, timezone);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses
      .filter((e) => {
        if (periodTab === 'today' && e.expenseDate !== today) return false;
        if (periodTab === 'week' && (e.expenseDate < week.start || e.expenseDate > week.end)) return false;
        if (periodTab === 'month' && (e.expenseDate < bounds.periodStart || e.expenseDate > bounds.periodEnd)) return false;
        if (periodTab === 'year' && !e.expenseDate.startsWith(today.slice(0, 4))) return false;
        if (dateFilter && e.expenseDate !== dateFilter) return false;
        if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
        if (paymentFilter !== 'All' && e.paymentMethod !== paymentFilter) return false;
        if (
          q &&
          !e.title.toLowerCase().includes(q) &&
          !e.category.toLowerCase().includes(q) &&
          !(e.merchantName ?? '').toLowerCase().includes(q) &&
          !(e.notes ?? '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'amount_desc') return b.amountPaise - a.amountPaise;
        if (sortBy === 'amount_asc') return a.amountPaise - b.amountPaise;
        if (sortBy === 'date_asc') return a.expenseDate.localeCompare(b.expenseDate) || a.id - b.id;
        return b.expenseDate.localeCompare(a.expenseDate) || b.id - a.id;
      });
  }, [expenses, periodTab, today, week.start, week.end, bounds.periodStart, bounds.periodEnd, dateFilter, categoryFilter, paymentFilter, search, sortBy]);

  const totalPaise = filtered.reduce((acc, e) => acc + e.amountPaise, 0);
  const categories = Array.from(new Set([...EXPENSE_CATEGORIES, ...expenses.map((e) => e.category)]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Expense Tracker
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Expenses &amp; History
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {filtered.length} transaction(s) · Total:{' '}
            <span className="font-bold text-slate-900 dark:text-white tabular-nums">
              {formatCurrencyFromPaise(totalPaise)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {onOpenImport && (
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/40 text-xs font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50"
            >
              <Upload className="w-4 h-4" />
              Import SMS / CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => onExportCsv(periodTab === 'all' ? 'custom' : periodTab, periodTab === 'all' ? '2000-01-01' : undefined, periodTab === 'all' ? addDaysToDateOnly(today, 365) : undefined)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onAddExpense}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Add Expense
          </button>
        </div>
      </div>

      {/* Period Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'today', label: 'Daily (Today)' },
            { id: 'week', label: 'Weekly' },
            { id: 'month', label: 'Monthly' },
            { id: 'year', label: 'Yearly' },
            { id: 'all', label: 'All History' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setPeriodTab(t.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              periodTab === t.id
                ? 'bg-slate-900 dark:bg-blue-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, merchant..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F6F8FB] dark:bg-slate-800"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        >
          <option value="All">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        >
          <option value="All">All Payment Methods</option>
          {EXPENSE_PAYMENT_METHODS.map((pm) => (
            <option key={pm} value={pm}>{pm}</option>
          ))}
        </select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        />
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        >
          <option value="date_desc">Newest First</option>
          <option value="date_asc">Oldest First</option>
          <option value="amount_desc">Highest Amount</option>
          <option value="amount_asc">Lowest Amount</option>
        </select>
      </div>

      {/* Expense Table */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">No expenses found</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add an expense here or message your YaadRakho Telegram bot like &quot;250 pizza&quot;.
            </p>
          </div>
        ) : (
          <>
          {/* Mobile Swipeable Rows (swipe left: Delete, swipe right: Edit) */}
          <div className="lg:hidden divide-y divide-slate-100 dark:divide-slate-800">
            <p className="px-4 py-1.5 text-[10px] font-medium text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
              Tip: Swipe left to delete, swipe right to edit
            </p>
            {filtered.map((e) => (
              <div
                key={e.id}
                onTouchStart={(ev) => {
                  ev.currentTarget.dataset.startX = String(ev.touches[0].clientX);
                }}
                onTouchEnd={(ev) => {
                  const startX = Number(ev.currentTarget.dataset.startX || 0);
                  const endX = ev.changedTouches[0].clientX;
                  const delta = endX - startX;
                  if (delta < -70) onDeleteExpense(e);
                  else if (delta > 70) onEditExpense(e);
                }}
                className="px-4 py-3 flex items-center justify-between gap-3 active:bg-slate-50 dark:active:bg-slate-800/50 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{e.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {e.category} · {e.paymentMethod} · {formatReadableShortDate(e.expenseDate)}
                  </p>
                </div>
                <div className="text-right shrink-0 flex items-center gap-2">
                  <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatCurrencyFromPaise(e.amountPaise, e.currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onEditExpense(e)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600"
                    aria-label={`Edit ${e.title}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteExpense(e)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                    aria-label={`Delete ${e.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Date</th>
                  <th className="py-3 px-4 font-semibold">Expense</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Payment</th>
                  <th className="py-3 px-4 font-semibold">Source</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                      {formatReadableShortDate(e.expenseDate)}
                      <span className="block text-[10px] text-slate-400">{e.expenseTime}</span>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {e.title}
                        {e.isDemo && (
                          <span className="ml-2 px-1.5 py-0.5 text-[10px] rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold">
                            Demo
                          </span>
                        )}
                      </p>
                      {(e.merchantName || e.notes) && (
                        <p className="text-[11px] text-slate-400 truncate max-w-xs">
                          {[e.merchantName, e.notes].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">{e.category}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">{e.paymentMethod}</td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap capitalize">
                      {e.source.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                      {formatCurrencyFromPaise(e.amountPaise, e.currency)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditExpense(e)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                          aria-label={`Edit ${e.title}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(e)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          aria-label={`Delete ${e.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Recurring Bills Section */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Repeat className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Recurring Expenses &amp; Bills
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Unpaid bills falling inside this budget period are automatically reserved from Safe to Spend.
            </p>
          </div>
        </div>
        {recurringExpenses.length === 0 ? (
          <p className="text-xs text-slate-400">
            Tip: Set &quot;Repeat&quot; when adding an expense (e.g., Rent, Wi-Fi, Electricity) to track recurring bills here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recurringExpenses.map((r) => (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{r.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {r.category} · {r.frequency} · Next due: {formatReadableShortDate(r.nextDueDate)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white mr-2">
                    {formatCurrencyFromPaise(r.amountPaise)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onMarkRecurringPaid(r)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-100"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Mark Paid
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecurring(r)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                    aria-label={`Delete ${r.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
