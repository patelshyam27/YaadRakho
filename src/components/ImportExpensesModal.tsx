import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  MessageSquareText,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatCurrencyFromPaise } from '../shared/calculations.ts';
import {
  parseBankCsvStatement,
  parseUpiSmsMessages,
  type ParsedImportRow,
} from '../shared/import-parser.ts';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  type ExpenseItem,
  type ExpensePaymentMethod,
} from '../shared/types.ts';

const SAMPLE_UPI_SMS = `Dear Customer, Rs.385.00 debited from A/c **4821 on 28-12-2026 to SWIGGY INSTAMART via UPI Ref No 635128492011. Not you? Call 18002586161.
INR 1,299.00 spent on HDFC Credit Card **9012 at AMAZON INDIA on 27-12-2026. Avl Limit INR 48,701.
Sent Rs.140 to ZOMATO@okaxis from Kotak Bank A/c XX3109 on 26/12/2026 UPI Ref 441920112.
Rs.5,000.00 credited to A/c **4821 on 26-12-2026 from RAHUL SHARMA (salary/refund).`;

const SAMPLE_BANK_CSV = `Date,Narration,Withdrawal Amt.,Deposit Amt.,Closing Balance
28/12/2026,UPI/429381234/ZOMATO/zomato@okaxis,420.00,,18450.00
27/12/2026,UPI/429100998/UBER TRIP/uber@axisbank,265.50,,18870.50
26/12/2026,POS 4111XXXX DMART RETAIL BANGALORE,1480.00,,19136.00
25/12/2026,NEFT CR SALARY CREDIT,,35000.00,20616.00`;

interface ImportExpensesModalProps {
  open: boolean;
  onClose: () => void;
  existingExpenses: ExpenseItem[];
  timezone: string;
  onImported: (importedCount: number) => Promise<void> | void;
  onNotify?: (title: string, type?: 'success' | 'error' | 'info', description?: string) => void;
}

interface EditableRow extends ParsedImportRow {
  selected: boolean;
}

export function ImportExpensesModal({
  open,
  onClose,
  existingExpenses,
  timezone,
  onImported,
  onNotify,
}: ImportExpensesModalProps) {
  const [mode, setMode] = useState<'sms' | 'csv'>('sms');
  const [rawText, setRawText] = useState('');
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [skippedCredits, setSkippedCredits] = useState(0);
  const [hasParsed, setHasParsed] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedRows = useMemo(() => rows.filter((r) => r.selected), [rows]);
  const selectedTotalPaise = useMemo(
    () => selectedRows.reduce((acc, r) => acc + r.amountPaise, 0),
    [selectedRows],
  );

  if (!open) return null;

  const handleParse = (overrideText?: string, overrideMode?: 'sms' | 'csv') => {
    const activeMode = overrideMode ?? mode;
    const input = overrideText ?? rawText;
    setErrorMsg(null);

    if (!input.trim()) {
      setErrorMsg(
        activeMode === 'sms'
          ? 'Paste one or more UPI / bank debit SMS alerts first.'
          : 'Upload a CSV file or paste your bank statement CSV lines first.',
      );
      return;
    }

    const res =
      activeMode === 'sms'
        ? parseUpiSmsMessages(input, existingExpenses, timezone)
        : parseBankCsvStatement(input, existingExpenses, timezone);

    setSkippedCredits(res.skippedCredits);
    setRows(
      res.rows.map((r) => ({
        ...r,
        selected: !r.isPossibleDuplicate,
      })),
    );
    setHasParsed(true);
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg('CSV file must be under 2 MB.');
      return;
    }
    const text = await file.text();
    setRawText(text);
    setMode('csv');
    handleParse(text, 'csv');
    e.target.value = '';
  };

  const updateRow = (id: string, patch: Partial<EditableRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const toggleSelectAll = (checked: boolean) => {
    setRows((prev) => prev.map((r) => ({ ...r, selected: checked })));
  };

  const handleCommit = async () => {
    if (selectedRows.length === 0) {
      setErrorMsg('Select at least one transaction to import.');
      return;
    }
    if (selectedRows.length > 100) {
      setErrorMsg('You can import up to 100 transactions per batch.');
      return;
    }

    setCommitting(true);
    setErrorMsg(null);
    try {
      const payload = {
        rows: selectedRows.map((r) => ({
          title: r.title.trim() || 'Imported Expense',
          amountPaise: r.amountPaise,
          category: r.category || 'Other',
          paymentMethod: r.paymentMethod,
          merchantName: r.merchantName,
          expenseDate: r.expenseDate,
          notes: r.notes,
        })),
      };

      const res = await authFetch('/api/expenses/import-commit', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        importedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save imported expenses.');
      }

      const count = data.importedCount ?? selectedRows.length;
      await onImported(count);
      onNotify?.(
        `Imported ${count} expense${count === 1 ? '' : 's'}`,
        'success',
        'Your Safe-to-Spend balance and category totals updated.',
      );
      setRawText('');
      setRows([]);
      setHasParsed(false);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import expenses.';
      setErrorMsg(msg);
      onNotify?.('Import failed', 'error', msg);
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Import UPI SMS or Bank CSV Expenses"
    >
      <div className="w-full max-w-4xl max-h-[92dvh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Fast Bulk Logger
            </p>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
              Import UPI SMS or Bank Statement CSV
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close importer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Mode Switch */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700/60">
              <button
                type="button"
                onClick={() => {
                  setMode('sms');
                  setHasParsed(false);
                  setRows([]);
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  mode === 'sms'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                Paste UPI / Bank SMS
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('csv');
                  setHasParsed(false);
                  setRows([]);
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  mode === 'csv'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Upload / Paste CSV
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {mode === 'csv' && (
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700">
                  <Upload className="w-3.5 h-3.5 text-blue-600" />
                  Choose .CSV File
                  <input
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    onChange={(e) => void handleCsvFileUpload(e)}
                    className="hidden"
                  />
                </label>
              )}
              <button
                type="button"
                onClick={() => {
                  const sample = mode === 'sms' ? SAMPLE_UPI_SMS : SAMPLE_BANK_CSV;
                  setRawText(sample);
                  handleParse(sample, mode);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-800/70 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Try Sample {mode === 'sms' ? 'SMS' : 'CSV'}
              </button>
            </div>
          </div>

          {/* Input Textarea */}
          <div className="space-y-2">
            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={
                mode === 'sms'
                  ? 'Paste HDFC, SBI, ICICI, Axis, Kotak, GPay, PhonePe, or Paytm debit SMS messages here (one or multiple)...'
                  : 'Paste HDFC, SBI, ICICI, Axis, Kotak, or YaadRakho CSV rows here (or click "Choose .CSV File" above)...'
              }
              className="w-full px-3.5 py-2.5 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 focus:border-blue-500 outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                100% deterministic local parsing · Credits &amp; deposits are skipped automatically · Duplicates are flagged before saving.
              </p>
              <button
                type="button"
                onClick={() => handleParse()}
                className="interactive-press px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-bold"
              >
                Parse Transactions
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Review Section */}
          {hasParsed && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70 rounded-xl px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {rows.length} debit{rows.length === 1 ? '' : 's'} detected
                  </span>
                  {skippedCredits > 0 && (
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      · {skippedCredits} credit/refund{skippedCredits === 1 ? '' : 's'} skipped
                    </span>
                  )}
                  {rows.some((r) => r.isPossibleDuplicate) && (
                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                      · Possible duplicates unchecked by default
                    </span>
                  )}
                </div>
                {rows.length > 0 && (
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => toggleSelectAll(selectedRows.length !== rows.length)}
                      className="font-bold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {selectedRows.length === rows.length ? 'Deselect All' : 'Select All'}
                    </button>
                  </div>
                )}
              </div>

              {rows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-8 px-4 text-center space-y-1">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    No debit transactions detected
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Ensure the text contains amounts like Rs.250 / INR 499 / ₹120 or a Debit/Withdrawal column in your CSV.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                  {rows.map((r) => (
                    <div
                      key={r.id}
                      className={`p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center ${
                        r.selected
                          ? 'bg-white dark:bg-slate-900'
                          : 'bg-slate-50/70 dark:bg-slate-900/40 opacity-70'
                      }`}
                    >
                      <div className="md:col-span-4 flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={r.selected}
                          onChange={(e) => updateRow(r.id, { selected: e.target.checked })}
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
                          aria-label={`Select ${r.title}`}
                        />
                        <div className="flex-1 min-w-0 space-y-1">
                          <input
                            type="text"
                            value={r.title}
                            onChange={(e) => updateRow(r.id, { title: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                            aria-label="Expense title"
                          />
                          {r.isPossibleDuplicate && (
                            <p className="text-[10.5px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              Possible duplicate already logged on {r.expenseDate}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="md:col-span-2">
                        <select
                          value={r.category}
                          onChange={(e) => updateRow(r.id, { category: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                          aria-label="Category"
                        >
                          {EXPENSE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <select
                          value={r.paymentMethod}
                          onChange={(e) =>
                            updateRow(r.id, { paymentMethod: e.target.value as ExpensePaymentMethod })
                          }
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                          aria-label="Payment method"
                        >
                          {EXPENSE_PAYMENT_METHODS.map((pm) => (
                            <option key={pm} value={pm}>
                              {pm}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <input
                          type="date"
                          value={r.expenseDate}
                          onChange={(e) => updateRow(r.id, { expenseDate: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                          aria-label="Expense date"
                        />
                      </div>

                      <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2">
                        <span className="text-xs font-extrabold font-mono tabular-nums text-slate-900 dark:text-white">
                          {formatCurrencyFromPaise(r.amountPaise)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeRow(r.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                          aria-label={`Remove ${r.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            {selectedRows.length > 0 ? (
              <>
                <span className="font-bold text-slate-900 dark:text-white">
                  {selectedRows.length} selected
                </span>{' '}
                · Total{' '}
                <span className="font-extrabold text-blue-600 dark:text-blue-400">
                  {formatCurrencyFromPaise(selectedTotalPaise)}
                </span>
              </>
            ) : (
              <span>Parse transactions above to review before importing</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={committing || selectedRows.length === 0}
              onClick={() => void handleCommit()}
              className="interactive-press inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4" />
              {committing
                ? 'Importing...'
                : `Import ${selectedRows.length || ''} Expense${selectedRows.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
