import React, { useMemo, useState } from 'react';
import { X, Plus, Trash2, Calendar, Clock, AlertTriangle, CheckCircle2, Bell } from 'lucide-react';
import {
  buildReminderSchedule,
  DEFAULT_PRESET_DAYS,
  DEFAULT_REMINDER_TIME,
  DEFAULT_TIMEZONE,
  formatDateTimeInTz,
  getTodayInTimezone,
  KNOWN_SERVICES,
  paiseToRupeesInput,
  rupeesToPaise,
  addDaysToDateOnly,
} from '../shared/calculations.ts';
import {
  CATEGORIES,
  PAYMENT_METHODS,
  PRESET_REMINDER_OPTIONS,
  SUPPORTED_TIMEZONES,
  type BillingCycle,
  type CustomDateTimeReminder,
  type PaymentMethod,
  type ReminderPreferences,
  type SubscriptionItem,
  type SubscriptionStatus,
  type UserProfile,
} from '../shared/types.ts';
import { ServiceIcon } from './BrandMark.tsx';

const QUICK_SUGGESTIONS = [
  'Netflix',
  'Spotify',
  'YouTube Premium',
  'ChatGPT Plus',
  'Amazon Prime',
  'Canva Pro',
  'Google One',
  'Microsoft 365',
];

export interface SubscriptionSubmitPayload {
  subscriptionName: string;
  websiteUrl: string | null;
  logoUrl: string | null;
  amountPaise: number;
  currency: string;
  billingCycle: BillingCycle;
  category: string;
  nextRenewalDate: string;
  status: SubscriptionStatus;
  paymentMethod: PaymentMethod | null;
  autoRenewal: boolean;
  notes: string | null;
  remindersEnabled: boolean;
  reminderPreferences: ReminderPreferences;
  demoDelayMinutes?: number;
}

export function SubscriptionModal({
  open,
  editing,
  initialDate,
  profile,
  saving,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editing: SubscriptionItem | null;
  initialDate?: string | null;
  profile: UserProfile;
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: SubscriptionSubmitPayload) => Promise<void>;
}) {
  const defaultTz = profile.timezone || DEFAULT_TIMEZONE;
  const defaultTime = profile.defaultReminderTime || DEFAULT_REMINDER_TIME;
  const defaultDate = initialDate || addDaysToDateOnly(getTodayInTimezone(defaultTz), 7);

  const [name, setName] = useState(editing?.subscriptionName ?? '');
  const [websiteUrl, setWebsiteUrl] = useState(editing?.websiteUrl ?? '');
  const [amount, setAmount] = useState(editing ? paiseToRupeesInput(editing.amountPaise) : '');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(editing?.billingCycle ?? 'monthly');
  const [category, setCategory] = useState(editing?.category ?? 'Entertainment');
  const [customCategory, setCustomCategory] = useState('');
  const [isCustomCategory, setIsCustomCategory] = useState(
    editing ? !CATEGORIES.includes(editing.category as (typeof CATEGORIES)[number]) : false,
  );
  const [nextRenewalDate, setNextRenewalDate] = useState(editing?.nextRenewalDate ?? defaultDate);
  const [status, setStatus] = useState<SubscriptionStatus>(editing?.status ?? 'active');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>(editing?.paymentMethod ?? 'UPI');
  const [autoRenewal, setAutoRenewal] = useState<boolean>(editing?.autoRenewal ?? true);
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [remindersEnabled, setRemindersEnabled] = useState(editing?.remindersEnabled ?? true);

  const [presetDays, setPresetDays] = useState<number[]>(
    editing?.reminderPreferences?.presetDays ?? profile.defaultReminderDays ?? DEFAULT_PRESET_DAYS,
  );
  const [customDays, setCustomDays] = useState<number[]>(
    editing?.reminderPreferences?.customDays ?? [],
  );
  const [customDayInput, setCustomDayInput] = useState('');
  const [customDateTimes, setCustomDateTimes] = useState<CustomDateTimeReminder[]>(
    editing?.reminderPreferences?.customDateTimes ?? [],
  );
  const [newExactDate, setNewExactDate] = useState(defaultDate);
  const [newExactTime, setNewExactTime] = useState(defaultTime);
  const [newExactLabel, setNewExactLabel] = useState('');
  const [newExactRepeat, setNewExactRepeat] = useState(false);

  const [notificationTime, setNotificationTime] = useState(
    editing?.reminderPreferences?.notificationTime ?? defaultTime,
  );
  const [timezone, setTimezone] = useState(editing?.reminderPreferences?.timezone ?? defaultTz);
  const [demoDelayMinutes, setDemoDelayMinutes] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  // Sync custom category input when opening an existing custom category sub
  React.useEffect(() => {
    if (editing && !CATEGORIES.includes(editing.category as (typeof CATEGORIES)[number])) {
      setIsCustomCategory(true);
      setCustomCategory(editing.category);
    }
  }, [editing]);

  const reminderPreferences: ReminderPreferences = useMemo(
    () => ({
      presetDays,
      customDays,
      customDateTimes,
      notificationTime,
      timezone,
      useCustomTime: notificationTime !== defaultTime,
    }),
    [presetDays, customDays, customDateTimes, notificationTime, timezone, defaultTime],
  );

  const schedulePreview = useMemo(
    () => buildReminderSchedule(nextRenewalDate, reminderPreferences),
    [nextRenewalDate, reminderPreferences],
  );

  if (!open) return null;

  const applyQuickPreset = (serviceName: string) => {
    setName(serviceName);
    const meta = KNOWN_SERVICES[serviceName.toLowerCase()];
    if (meta) {
      if (meta.defaultCategory) {
        setIsCustomCategory(false);
        setCategory(meta.defaultCategory);
      }
      if (meta.defaultUrl) setWebsiteUrl(meta.defaultUrl);
      if (meta.defaultAmountRupees && !amount) setAmount(String(meta.defaultAmountRupees));
      if (meta.defaultCycle) setBillingCycle(meta.defaultCycle);
    }
  };

  const togglePresetDay = (day: number) => {
    setPresetDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => b - a),
    );
  };

  const handleAddCustomDay = () => {
    const val = Number(customDayInput.trim());
    if (!Number.isInteger(val) || val < 1 || val > 365) {
      setError('Enter a valid number of days between 1 and 365.');
      return;
    }
    setError(null);
    if (!customDays.includes(val) && !presetDays.includes(val)) {
      setCustomDays((prev) => [...prev, val].sort((a, b) => b - a));
    }
    setCustomDayInput('');
  };

  const handleAddCustomDateTime = () => {
    if (!newExactDate || !newExactTime) {
      setError('Choose both a date and a time for the custom reminder.');
      return;
    }
    setError(null);
    const entry: CustomDateTimeReminder = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: newExactDate,
      time: newExactTime,
      label: newExactLabel.trim() || undefined,
      repeatEveryCycle: newExactRepeat,
      enabled: true,
    };
    setCustomDateTimes((prev) => [...prev, entry]);
    setNewExactLabel('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Please enter a subscription name.');
      return;
    }
    const amountPaise = rupeesToPaise(amount);
    if (amountPaise < 100) {
      setError('Please enter a valid amount of at least ₹1.');
      return;
    }
    const finalCategory = isCustomCategory ? customCategory.trim() : category;
    if (!finalCategory) {
      setError('Please select or enter a category.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextRenewalDate)) {
      setError('Please select a valid renewal date.');
      return;
    }

    try {
      await onSubmit({
        subscriptionName: name.trim(),
        websiteUrl: websiteUrl.trim() || null,
        logoUrl: null,
        amountPaise,
        currency: 'INR',
        billingCycle,
        category: finalCategory,
        nextRenewalDate,
        status,
        paymentMethod: paymentMethod || null,
        autoRenewal,
        notes: notes.trim() || null,
        remindersEnabled,
        reminderPreferences,
        demoDelayMinutes,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save subscription.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/65 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <ServiceIcon name={name || 'S'} size="md" />
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold tracking-tight text-slate-950 dark:text-white truncate">
                {editing ? `Edit ${editing.subscriptionName}` : 'Add Subscription'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure billing details and custom Telegram renewal alerts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Quick Presets */}
          {!editing && (
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                Quick fill popular services
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => applyQuickPreset(s)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      name === s
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Core Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Subscription Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Netflix, Spotify, ChatGPT Plus"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Amount (INR ₹) *
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-500 font-mono">
                  ₹
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="649"
                  className="w-full pl-8 pr-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Billing Cycle *
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                {(['monthly', 'yearly'] as const).map((cycle) => (
                  <button
                    key={cycle}
                    type="button"
                    onClick={() => setBillingCycle(cycle)}
                    className={`py-2 text-xs font-semibold rounded-lg transition-colors capitalize ${
                      billingCycle === cycle
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {cycle}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Category *
              </label>
              <select
                value={isCustomCategory ? '__custom__' : category}
                onChange={(e) => {
                  if (e.target.value === '__custom__') {
                    setIsCustomCategory(true);
                  } else {
                    setIsCustomCategory(false);
                    setCategory(e.target.value);
                  }
                }}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="__custom__">Custom Category...</option>
              </select>
              {isCustomCategory && (
                <input
                  type="text"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="Enter custom category"
                  className="mt-2 w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Next Renewal Date *
              </label>
              <input
                type="date"
                required
                value={nextRenewalDate}
                onChange={(e) => setNextRenewalDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | '')}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              >
                <option value="">Not specified</option>
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Website URL (Optional)
              </label>
              <input
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://www.netflix.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </div>

            <div className="flex items-center justify-between gap-4 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Status</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Paused plans are excluded from burn
                </p>
              </div>
              <div className="flex gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-700/70">
                {(['active', 'paused'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                      status === s
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Auto-Renewal</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Provider charges automatically
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAutoRenewal((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  autoRenewal ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'
                }`}
                aria-label="Toggle auto-renewal"
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    autoRenewal ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Shared with family, cancel before annual billing..."
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-none"
              />
            </div>
          </div>

          {/* Smart Custom Reminder System */}
          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Smart Telegram Reminder System
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Select multiple preset offsets, custom days, or exact dates and times
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRemindersEnabled((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  remindersEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'
                }`}
                aria-label="Enable reminders for this subscription"
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    remindersEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {remindersEnabled && (
              <div className="space-y-4">
                {/* Notification Time & Time Zone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Preferred Notification Time
                    </label>
                    <input
                      type="time"
                      value={notificationTime}
                      onChange={(e) => setNotificationTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Time Zone
                    </label>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60"
                    >
                      {SUPPORTED_TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Preset Days Checkboxes */}
                <div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Preset Reminders
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {PRESET_REMINDER_OPTIONS.map((opt) => {
                      const checked = presetDays.includes(opt.days);
                      return (
                        <label
                          key={opt.days}
                          className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                            checked
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePresetDay(opt.days)}
                            className="accent-blue-600 rounded"
                          />
                          <span className="truncate">
                            {opt.days === 0 ? 'Renewal Day' : `${opt.days}d Before`}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Number of Days */}
                <div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Custom Number of Days Before Renewal
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={customDayInput}
                      onChange={(e) => setCustomDayInput(e.target.value)}
                      placeholder="e.g., 12"
                      className="w-32 px-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomDay}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Days
                    </button>
                  </div>
                  {customDays.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {customDays.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setCustomDays((prev) => prev.filter((x) => x !== d))}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800"
                        >
                          {d} days before
                          <X className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Custom Exact Date & Time */}
                <div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Custom Date and Time
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="date"
                      value={newExactDate}
                      onChange={(e) => setNewExactDate(e.target.value)}
                      className="sm:col-span-4 px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60"
                    />
                    <input
                      type="time"
                      value={newExactTime}
                      onChange={(e) => setNewExactTime(e.target.value)}
                      className="sm:col-span-3 px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60"
                    />
                    <input
                      type="text"
                      value={newExactLabel}
                      onChange={(e) => setNewExactLabel(e.target.value)}
                      placeholder="Label (optional)"
                      className="sm:col-span-3 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomDateTime}
                      className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                  <label className="mt-2 inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newExactRepeat}
                      onChange={(e) => setNewExactRepeat(e.target.checked)}
                      className="accent-blue-600"
                    />
                    Repeat this reminder each billing cycle (otherwise one-time)
                  </label>

                  {customDateTimes.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      {customDateTimes.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={item.enabled}
                              onChange={() =>
                                setCustomDateTimes((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id ? { ...x, enabled: !x.enabled } : x,
                                  ),
                                )
                              }
                              className="accent-blue-600"
                            />
                            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="font-mono tabular-nums">
                              {item.date} {item.time}
                            </span>
                            {item.label && (
                              <span className="text-slate-500 truncate">· {item.label}</span>
                            )}
                            <span className="text-slate-400">
                              · {item.repeatEveryCycle ? 'Repeating' : 'One-time'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setCustomDateTimes((prev) => prev.filter((x) => x.id !== item.id))
                            }
                            className="text-slate-400 hover:text-red-500 transition-colors"
                            aria-label="Remove custom reminder"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Live Schedule Preview */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Live Telegram Reminder Schedule Preview
                    </p>
                    <span className="text-[11px] text-slate-500 font-mono">{timezone}</span>
                  </div>
                  {schedulePreview.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No reminders selected yet. Choose preset days or add a custom date and time above.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {schedulePreview.map((item) => (
                        <li
                          key={item.key}
                          className="flex items-start justify-between gap-3 text-xs leading-relaxed"
                        >
                          <div className="flex items-start gap-2 min-w-0">
                            {item.status === 'scheduled' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            )}
                            <span
                              className={
                                item.status === 'scheduled'
                                  ? 'text-slate-800 dark:text-slate-200'
                                  : 'text-slate-500 line-through'
                              }
                            >
                              {formatDateTimeInTz(item.scheduledDateTime, timezone)} — {item.label}
                            </span>
                          </div>
                          {item.reason && (
                            <span className="text-[11px] text-amber-700 dark:text-amber-400 shrink-0">
                              Skipped: {item.reason}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Hackathon Live Demo Quick Option */}
                {!editing && (
                  <div className="rounded-xl border border-violet-200 dark:border-violet-900/60 bg-violet-50/70 dark:bg-violet-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Clock className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-violet-900 dark:text-violet-200">
                          Hackathon Demo Reminder (Optional)
                        </p>
                        <p className="text-[11px] text-violet-700 dark:text-violet-300/80">
                          Also send a real test alert via the backend scheduler shortly after saving
                        </p>
                      </div>
                    </div>
                    <select
                      value={demoDelayMinutes ?? ''}
                      onChange={(e) =>
                        setDemoDelayMinutes(e.target.value ? Number(e.target.value) : undefined)
                      }
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-violet-300 dark:border-violet-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                    >
                      <option value="">Off</option>
                      <option value="1">Send after 1 minute</option>
                      <option value="2">Send after 2 minutes</option>
                      <option value="5">Send after 5 minutes</option>
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

        </form>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-3 shrink-0 bg-slate-50/70 dark:bg-slate-900">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={(e) => void handleSubmit(e as unknown as React.FormEvent)}
              className="px-5 py-2 text-sm font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Save Subscription'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
