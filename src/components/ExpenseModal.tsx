import React, { useEffect, useState } from 'react';
import { X, AlertTriangle, Plus } from 'lucide-react';
import {
  formatCurrencyFromPaise,
  getTodayInTimezone,
  paiseToRupeesInput,
  rupeesToPaise,
} from '../shared/calculations.ts';
import { detectExpenseCategory } from '../shared/expense-calculations.ts';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  type BudgetConfig,
  type CustomExpenseCategory,
  type ExpenseDashboardSummary,
  type ExpenseItem,
  type ExpensePaymentMethod,
  type ExpenseType,
  type RecurringFrequency,
} from '../shared/types.ts';

export interface ExpenseSubmitPayload {
  title: string;
  amountPaise: number;
  category: string;
  paymentMethod: ExpensePaymentMethod;
  merchantName: string | null;
  expenseDate: string;
  expenseTime: string;
  notes: string | null;
  expenseType: ExpenseType;
  recurringFrequency: RecurringFrequency | null;
}

interface ExpenseModalProps {
  open: boolean;
  editing: ExpenseItem | null;
  timezone: string;
  budget: BudgetConfig | null;
  summary: ExpenseDashboardSummary | null;
  customCategories: CustomExpenseCategory[];
  saving: boolean;
  initialDraft?: { title?: string; amountPaise?: number; category?: string } | null;
  onClose: () => void;
  onSubmit: (payload: ExpenseSubmitPayload) => Promise<void>;
  onCreateCategory?: (name: string) => Promise<void>;
}

export function ExpenseModal({
  open,
  editing,
  timezone,
  budget,
  summary,
  customCategories,
  saving,
  initialDraft,
  onClose,
  onSubmit,
  onCreateCategory,
}: ExpenseModalProps) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food & Dining');
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod>('UPI');
  const [merchantName, setMerchantName] = useState('');
  const [expenseDate, setExpenseDate] = useState(getTodayInTimezone(timezone));
  const [expenseTime, setExpenseTime] = useState('12:00');
  const [notes, setNotes] = useState('');
  const [expenseType, setExpenseType] = useState<ExpenseType>('variable');
  const [recurringFrequency, setRecurringFrequency] = useState<RecurringFrequency | ''>('');
  const [newCatName, setNewCatName] = useState('');
  const [showNewCat, setShowNewCat] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedLarge, setConfirmedLarge] = useState(false);

  const QUICK_PRESETS: Array<{ label: string; amount: string; category: string }> = [
    { label: 'Chai ₹20', amount: '20', category: 'Food & Dining' },
    { label: 'Auto ₹50', amount: '50', category: 'Transport' },
    { label: 'Lunch ₹120', amount: '120', category: 'Food & Dining' },
    { label: 'Groceries ₹200', amount: '200', category: 'Groceries' },
    { label: 'Petrol ₹500', amount: '500', category: 'Transport' },
  ];

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmedLarge(false);
    setShowNewCat(false);
    setNewCatName('');
    if (editing) {
      setTitle(editing.title);
      setAmount(paiseToRupeesInput(editing.amountPaise));
      setCategory(editing.category);
      setPaymentMethod(editing.paymentMethod);
      setMerchantName(editing.merchantName ?? '');
      setExpenseDate(editing.expenseDate);
      setExpenseTime(editing.expenseTime || '12:00');
      setNotes(editing.notes ?? '');
      setExpenseType(editing.expenseType);
      setRecurringFrequency('');
    } else {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      setTitle(initialDraft?.title ?? '');
      setAmount(initialDraft?.amountPaise ? paiseToRupeesInput(initialDraft.amountPaise) : '');
      setCategory(initialDraft?.category ?? 'Food & Dining');
      setPaymentMethod('UPI');
      setMerchantName('');
      setExpenseDate(getTodayInTimezone(timezone));
      setExpenseTime(`${hh}:${mm}`);
      setNotes('');
      setExpenseType('variable');
      setRecurringFrequency('');
    }
  }, [open, editing, timezone, initialDraft]);

  if (!open) return null;

  const amountPaise = rupeesToPaise(amount);
  const largeThreshold = budget?.largeExpenseThresholdPaise ?? 200_000;
  const isLargeExpense = !editing && amountPaise >= largeThreshold;
  const pctOfBudget =
    summary && summary.monthlyBudgetPaise > 0
      ? ((amountPaise / summary.monthlyBudgetPaise) * 100).toFixed(1)
      : null;
  const remainingAfter = summary ? summary.remainingBudgetPaise - amountPaise : null;

  const allCategoryOptions = [
    ...EXPENSE_CATEGORIES,
    ...customCategories.map((c) => c.categoryName).filter((n) => !EXPENSE_CATEGORIES.includes(n as (typeof EXPENSE_CATEGORIES)[number])),
  ];

  const handleTitleBlur = () => {
    if (!editing && title.trim()) {
      const detected = detectExpenseCategory(title);
      if (detected) setCategory(detected);
    }
  };

  const handleAddCategory = async () => {
    if (!newCatName.trim() || !onCreateCategory) return;
    await onCreateCategory(newCatName.trim());
    setCategory(newCatName.trim());
    setNewCatName('');
    setShowNewCat(false);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Enter an expense name.');
      return;
    }
    if (amountPaise < 100) {
      setError('Enter a valid amount of at least ₹1.');
      return;
    }
    if (isLargeExpense && !confirmedLarge) {
      setConfirmedLarge(true);
      return;
    }
    try {
      await onSubmit({
        title: title.trim(),
        amountPaise,
        category,
        paymentMethod,
        merchantName: merchantName.trim() || null,
        expenseDate,
        expenseTime,
        notes: notes.trim() || null,
        expenseType,
        recurringFrequency: !editing && recurringFrequency ? recurringFrequency : null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save expense.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {editing ? 'Edit Expense' : 'Add Expense'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Syncs immediately with your budget &amp; Telegram bot.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleFormSubmit(e)} className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {isLargeExpense && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 flex gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  Large Expense Detected ({formatCurrencyFromPaise(amountPaise)})
                </p>
                <p className="text-amber-800 dark:text-amber-300">
                  {pctOfBudget ? `Represents ${pctOfBudget}% of your monthly budget. ` : ''}
                  {remainingAfter !== null
                    ? `Remaining budget after purchase: ${formatCurrencyFromPaise(remainingAfter)}.`
                    : 'Above your configured large expense threshold.'}
                </p>
                {confirmedLarge && (
                  <p className="font-semibold text-amber-900 dark:text-amber-200">
                    Click &quot;Confirm Large Expense&quot; below to save it.
                  </p>
                )}
              </div>
            </div>
          )}

          {!editing && (
            <div className="space-y-2">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Quick Tap Presets
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setTitle(p.label.split(' ')[0]);
                      setAmount(p.amount);
                      setCategory(p.category);
                      setConfirmedLarge(false);
                    }}
                    className="interactive-press px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-900/50 hover:bg-blue-100 dark:hover:bg-blue-900/60"
                  >
                    {p.label}
                  </button>
                ))}
                {[20, 50, 100, 200, 500].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => {
                      setAmount(String(v));
                      setConfirmedLarge(false);
                    }}
                    className="interactive-press px-2 py-1 rounded-lg text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    ₹{v}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Expense Name *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={handleTitleBlur}
                placeholder="e.g. Lunch, Petrol, Groceries, Books"
                required
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Amount (₹ INR) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setConfirmedLarge(false);
                }}
                placeholder="250"
                required
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white tabular-nums focus:border-blue-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Category
                </label>
                {onCreateCategory && (
                  <button
                    type="button"
                    onClick={() => setShowNewCat((v) => !v)}
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" /> Custom
                  </button>
                )}
              </div>
              {showNewCat ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Custom name"
                    className="flex-1 min-w-0 px-2.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddCategory()}
                    className="px-3 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {allCategoryOptions.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Date
              </label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                required
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Time
              </label>
              <input
                type="time"
                value={expenseTime}
                onChange={(e) => setExpenseTime(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {EXPENSE_PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>{pm}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Expense Type
              </label>
              <select
                value={expenseType}
                onChange={(e) => setExpenseType(e.target.value as ExpenseType)}
                className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="variable">Variable (Daily / Flexible)</option>
                <option value="fixed">Fixed Bill (Rent / Utility)</option>
                <option value="subscription">Subscription Payment</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Merchant (Optional)
              </label>
              <input
                type="text"
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                placeholder="e.g. Zomato, DMart"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            {!editing && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Repeat (Optional)
                </label>
                <select
                  value={recurringFrequency}
                  onChange={(e) => setRecurringFrequency(e.target.value as RecurringFrequency | '')}
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">One-time Expense</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add any extra context..."
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white resize-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`px-5 py-2 rounded-xl text-xs font-semibold text-white transition-colors disabled:opacity-60 ${
                isLargeExpense && confirmedLarge
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {saving
                ? 'Saving...'
                : isLargeExpense && confirmedLarge
                  ? 'Confirm Large Expense'
                  : editing
                    ? 'Save Changes'
                    : 'Add Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
