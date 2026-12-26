import React, { useEffect, useState } from 'react';
import { BellRing, Send, Clock, History } from 'lucide-react';
import { formatDateTimeInTz } from '../shared/calculations.ts';
import type {
  ExpenseAlertHistoryItem,
  ExpenseNotificationPrefs,
  TelegramConfigStatus,
} from '../shared/types.ts';

interface SmartAlertsViewProps {
  prefs: ExpenseNotificationPrefs | null;
  alertHistory: ExpenseAlertHistoryItem[];
  telegramStatus: TelegramConfigStatus | null;
  onSavePrefs: (payload: Partial<ExpenseNotificationPrefs>) => Promise<void>;
  onSendTestBudgetAlert: () => Promise<void>;
  onScheduleTestReport: () => Promise<void>;
  onNavigateTelegram: () => void;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function SmartAlertsView({
  prefs,
  alertHistory,
  telegramStatus,
  onSavePrefs,
  onSendTestBudgetAlert,
  onScheduleTestReport,
  onNavigateTelegram,
}: SmartAlertsViewProps) {
  const [form, setForm] = useState<ExpenseNotificationPrefs | null>(prefs);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(prefs);
  }, [prefs]);

  if (!form) {
    return <div className="text-xs text-slate-400 py-12 text-center">Loading alert preferences...</div>;
  }

  const toggleItems: Array<{ key: keyof ExpenseNotificationPrefs; label: string; desc: string }> = [
    { key: 'monthlyBudgetAlerts', label: 'Monthly Budget Alerts', desc: 'Warn when total spending crosses 50%, 70%, 80%, 90%, 100%, or exceeds budget.' },
    { key: 'categoryAlerts', label: 'Category Budget Alerts', desc: 'Notify when an individual category approaches or exceeds its limit.' },
    { key: 'dailyAlerts', label: 'Daily Spending Alerts', desc: 'Include daily spending allowance checks in reports and summaries.' },
    { key: 'largeExpenseAlerts', label: 'Large Expense Warnings', desc: 'Warn before confirming single expenses above your threshold.' },
    { key: 'predictiveAlerts', label: 'Overspending Predictions', desc: 'Rule-based warning when current pace is projected to exceed your budget.' },
    { key: 'shortfallAlerts', label: 'Upcoming Payment Shortfall Alerts', desc: 'Alert if remaining budget cannot cover reserved unpaid subscriptions & bills.' },
  ];

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSavePrefs({
        monthlyBudgetAlerts: form.monthlyBudgetAlerts,
        categoryAlerts: form.categoryAlerts,
        dailyAlerts: form.dailyAlerts,
        largeExpenseAlerts: form.largeExpenseAlerts,
        predictiveAlerts: form.predictiveAlerts,
        shortfallAlerts: form.shortfallAlerts,
        dailyReportEnabled: form.dailyReportEnabled,
        dailyReportTime: form.dailyReportTime,
        weeklyReportEnabled: form.weeklyReportEnabled,
        weeklyReportDay: form.weeklyReportDay,
        weeklyReportTime: form.weeklyReportTime,
        monthlyReportEnabled: form.monthlyReportEnabled,
        monthlyReportTime: form.monthlyReportTime,
        quietHoursStart: form.quietHoursStart || null,
        quietHoursEnd: form.quietHoursEnd || null,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Expense Tracker
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Smart Alerts &amp; Scheduled Reports
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Automated background Telegram alerts — works even when the website is closed.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void onSendTestBudgetAlert()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Send className="w-3.5 h-3.5 text-blue-600" />
            Send Test Budget Alert
          </button>
          <button
            type="button"
            onClick={() => void onScheduleTestReport()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <Clock className="w-3.5 h-3.5" />
            Schedule Test Report (1 min)
          </button>
        </div>
      </div>

      {!telegramStatus?.connected && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-4 flex items-center justify-between gap-4 text-xs text-amber-900 dark:text-amber-200">
          <span>Connect your Telegram account to receive proactive budget warnings and scheduled reports.</span>
          <button type="button" onClick={onNavigateTelegram} className="font-bold underline shrink-0">
            Connect Telegram
          </button>
        </div>
      )}

      {/* Alert Toggles */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <BellRing className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Proactive Warning Types
        </h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {toggleItems.map((t) => (
            <label key={String(t.key)} className="py-3 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">{t.label}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(form[t.key])}
                onChange={(e) => setForm({ ...form, [t.key]: e.target.checked })}
                className="w-4 h-4 accent-blue-600 rounded shrink-0"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Scheduled Reports & Quiet Hours */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Scheduled Telegram Reports &amp; Quiet Hours
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
            <label className="flex items-center justify-between text-xs font-bold">
              <span>Daily Report</span>
              <input
                type="checkbox"
                checked={form.dailyReportEnabled}
                onChange={(e) => setForm({ ...form, dailyReportEnabled: e.target.checked })}
                className="w-4 h-4 accent-blue-600"
              />
            </label>
            <input
              type="time"
              value={form.dailyReportTime}
              onChange={(e) => setForm({ ...form, dailyReportTime: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
            <label className="flex items-center justify-between text-xs font-bold">
              <span>Weekly Report</span>
              <input
                type="checkbox"
                checked={form.weeklyReportEnabled}
                onChange={(e) => setForm({ ...form, weeklyReportEnabled: e.target.checked })}
                className="w-4 h-4 accent-blue-600"
              />
            </label>
            <div className="flex gap-2">
              <select
                value={form.weeklyReportDay}
                onChange={(e) => setForm({ ...form, weeklyReportDay: Number(e.target.value) })}
                className="flex-1 px-2 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {WEEKDAYS.map((day, idx) => (
                  <option key={day} value={idx}>{day}</option>
                ))}
              </select>
              <input
                type="time"
                value={form.weeklyReportTime}
                onChange={(e) => setForm({ ...form, weeklyReportTime: e.target.value })}
                className="w-24 px-2 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
            <label className="flex items-center justify-between text-xs font-bold">
              <span>Monthly Report</span>
              <input
                type="checkbox"
                checked={form.monthlyReportEnabled}
                onChange={(e) => setForm({ ...form, monthlyReportEnabled: e.target.checked })}
                className="w-4 h-4 accent-blue-600"
              />
            </label>
            <input
              type="time"
              value={form.monthlyReportTime}
              onChange={(e) => setForm({ ...form, monthlyReportTime: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <p className="text-[10px] text-slate-400">Sent on last day of budget period.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Quiet Hours Start
              </label>
              <input
                type="time"
                value={form.quietHoursStart ?? ''}
                onChange={(e) => setForm({ ...form, quietHoursStart: e.target.value || null })}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Quiet Hours End
              </label>
              <input
                type="time"
                value={form.quietHoursEnd ?? ''}
                onChange={(e) => setForm({ ...form, quietHoursEnd: e.target.value || null })}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Alert Settings'}
          </button>
        </div>
      </div>

      {/* Alert Delivery History */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <History className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Budget &amp; Report Alert History</h2>
        </div>
        {alertHistory.length === 0 ? (
          <p className="text-xs text-slate-400 py-10 text-center">No budget alerts delivered yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Time</th>
                  <th className="py-2.5 px-4 font-semibold">Type</th>
                  <th className="py-2.5 px-4 font-semibold">Message Preview</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {alertHistory.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 px-4 whitespace-nowrap text-slate-500 dark:text-slate-400">
                      {formatDateTimeInTz(a.sentAt, form.timezone)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-semibold capitalize text-slate-800 dark:text-slate-200">
                      {a.alertType.replace(/_/g, ' ')}
                    </td>
                    <td className="py-2.5 px-4 max-w-md truncate text-slate-600 dark:text-slate-300">
                      {a.message.replace(/\s+/g, ' ')}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          a.deliveryStatus === 'sent'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {a.deliveryStatus}
                      </span>
                      {a.errorMessage && (
                        <span className="block text-[10px] text-red-500 mt-0.5">{a.errorMessage}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
