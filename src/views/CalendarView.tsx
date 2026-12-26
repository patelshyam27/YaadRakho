import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Bell,
  CalendarCheck2,
  CalendarPlus,
  RefreshCw,
  Trash2,
  ExternalLink,
  AlertCircle,
  Unlink,
} from 'lucide-react';
import {
  daysInMonth,
  formatCurrencyFromPaise,
  formatDateOnly,
  formatDateTimeInTz,
  formatReadableDate,
  getTodayInTimezone,
} from '../shared/calculations.ts';
import type { ReminderRecord, SubscriptionItem, UserProfile } from '../shared/types.ts';
import { ServiceIcon } from '../components/BrandMark.tsx';
import { ConfirmDialog } from '../components/ToastAndDialog.tsx';
import {
  clearGoogleCalendarAccessToken,
  connectGoogleCalendar,
  getGoogleCalendarAccessToken,
} from '../lib/firebase.ts';
import {
  CalendarAuthError,
  deleteCalendarEvent,
  listSyncedYaadRakhoEvents,
  syncSubscriptionToCalendar,
  type GoogleCalendarEvent,
  type ReminderPresetMode,
} from '../lib/googleCalendar.ts';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  variant: 'primary' | 'danger';
  run: () => Promise<void>;
}

function GoogleIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function CalendarView({
  profile,
  subscriptions,
  reminders,
  onAddForDate,
  onEditSubscription,
  onNotify,
}: {
  profile: UserProfile;
  subscriptions: SubscriptionItem[];
  reminders: ReminderRecord[];
  onAddForDate: (dateStr: string) => void;
  onEditSubscription: (sub: SubscriptionItem) => void;
  onNotify?: (title: string, type?: 'success' | 'error' | 'info', description?: string) => void;
}) {
  const todayStr = getTodayInTimezone(profile.timezone);
  const [todayYear, todayMonth] = todayStr.split('-').map(Number);

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth); // 1-12
  const [selectedDate, setSelectedDate] = useState(todayStr);

  // Google Calendar state (token lives strictly in memory via firebase.ts)
  const [gcalConnected, setGcalConnected] = useState<boolean>(() => Boolean(getGoogleCalendarAccessToken()));
  const [syncedEvents, setSyncedEvents] = useState<GoogleCalendarEvent[]>([]);
  const [gcalLoading, setGcalLoading] = useState(false);
  const [gcalBusy, setGcalBusy] = useState<string | null>(null);
  const [gcalError, setGcalError] = useState<string | null>(null);
  const [reminderMode, setReminderMode] = useState<ReminderPresetMode>('7d_1d_same');
  const [recurring, setRecurring] = useState<boolean>(true);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [confirmWorking, setConfirmWorking] = useState(false);

  const notify = useCallback(
    (title: string, type: 'success' | 'error' | 'info' = 'info', description?: string) => {
      if (onNotify) onNotify(title, type, description);
    },
    [onNotify],
  );

  const syncedBySubId = useMemo(() => {
    const map = new Map<number, GoogleCalendarEvent>();
    for (const evt of syncedEvents) {
      const subIdRaw = evt.extendedProperties?.private?.yaadrakhoSubId;
      const subId = subIdRaw ? Number(subIdRaw) : NaN;
      if (Number.isFinite(subId)) {
        map.set(subId, evt);
      }
    }
    return map;
  }, [syncedEvents]);

  const handleAuthExpiry = useCallback((err: unknown) => {
    if (err instanceof CalendarAuthError) {
      clearGoogleCalendarAccessToken();
      setGcalConnected(false);
      setSyncedEvents([]);
      setGcalError(err.message);
      return true;
    }
    return false;
  }, []);

  const loadSyncedEvents = useCallback(
    async (explicitToken?: string) => {
      const token = explicitToken ?? getGoogleCalendarAccessToken();
      if (!token) {
        setGcalConnected(false);
        return;
      }
      setGcalLoading(true);
      setGcalError(null);
      try {
        const events = await listSyncedYaadRakhoEvents(token);
        setSyncedEvents(events);
        setGcalConnected(true);
      } catch (err) {
        if (!handleAuthExpiry(err)) {
          setGcalError(
            err instanceof Error ? err.message : 'Could not fetch synced Google Calendar events.',
          );
        }
      } finally {
        setGcalLoading(false);
      }
    },
    [handleAuthExpiry],
  );

  useEffect(() => {
    const existingToken = getGoogleCalendarAccessToken();
    if (existingToken) {
      void loadSyncedEvents(existingToken);
    }
  }, [loadSyncedEvents]);

  const handleConnectGcal = async () => {
    setGcalBusy('connect');
    setGcalError(null);
    try {
      const token = await connectGoogleCalendar();
      setGcalConnected(true);
      await loadSyncedEvents(token);
      notify(
        'Google Calendar connected',
        'success',
        'You can now sync renewal events with device notifications.',
      );
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Could not connect Google Calendar.';
      if (raw.includes('auth/popup-closed-by-user')) {
        setGcalError('Connection window was closed before granting Google Calendar permission.');
      } else if (raw.includes('auth/popup-blocked')) {
        setGcalError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
      } else {
        setGcalError(raw.replace(/^Firebase:\s*/i, '').replace(/\s*\(auth\/[^)]+\)\.?/i, ''));
      }
    } finally {
      setGcalBusy(null);
    }
  };

  const handleDisconnectGcal = () => {
    clearGoogleCalendarAccessToken();
    setGcalConnected(false);
    setSyncedEvents([]);
    setGcalError(null);
    notify('Google Calendar disconnected', 'info', 'Existing events on your calendar were left intact.');
  };

  const runSyncSingle = async (sub: SubscriptionItem, existing?: GoogleCalendarEvent) => {
    const token = getGoogleCalendarAccessToken();
    if (!token) {
      setGcalConnected(false);
      setGcalError('Please connect Google Calendar first.');
      return;
    }
    setGcalBusy(`sub-${sub.id}`);
    setGcalError(null);
    try {
      const res = await syncSubscriptionToCalendar(token, sub, profile, existing, {
        recurring,
        reminderMode,
      });
      await loadSyncedEvents(token);
      notify(
        res.action === 'updated'
          ? `${sub.subscriptionName} updated on Google Calendar`
          : `${sub.subscriptionName} added to Google Calendar`,
        'success',
        'Device pop-up notification reminders are set on your primary calendar.',
      );
    } catch (err) {
      if (!handleAuthExpiry(err)) {
        const msg = err instanceof Error ? err.message : 'Sync failed.';
        setGcalError(msg);
        notify('Google Calendar sync failed', 'error', msg);
      }
    } finally {
      setGcalBusy(null);
    }
  };

  const handleSyncSingleClick = (sub: SubscriptionItem) => {
    const existing = syncedBySubId.get(sub.id);
    if (existing) {
      setPendingConfirm({
        title: `Update ${sub.subscriptionName} on Google Calendar?`,
        description: `This will update the existing Google Calendar event for ${sub.subscriptionName} with the latest renewal date (${formatReadableDate(sub.nextRenewalDate)}), amount (${formatCurrencyFromPaise(sub.amountPaise, sub.currency)}), recurrence setting, and device notification reminders.`,
        confirmLabel: 'Update Event',
        variant: 'primary',
        run: () => runSyncSingle(sub, existing),
      });
      return;
    }
    void runSyncSingle(sub);
  };

  const handleRemoveSingleClick = (sub: SubscriptionItem, event: GoogleCalendarEvent) => {
    setPendingConfirm({
      title: `Remove ${sub.subscriptionName} from Google Calendar?`,
      description: `This permanently deletes the synced renewal event "${event.summary || sub.subscriptionName}" from your Google Calendar. Your subscription inside YaadRakho will not be deleted.`,
      confirmLabel: 'Remove Event',
      variant: 'danger',
      run: async () => {
        const token = getGoogleCalendarAccessToken();
        if (!token) {
          setGcalConnected(false);
          setGcalError('Please reconnect Google Calendar first.');
          return;
        }
        setGcalBusy(`del-${sub.id}`);
        try {
          await deleteCalendarEvent(token, event.id);
          await loadSyncedEvents(token);
          notify(`${sub.subscriptionName} removed from Google Calendar`, 'info');
        } catch (err) {
          if (!handleAuthExpiry(err)) {
            const msg = err instanceof Error ? err.message : 'Could not delete event.';
            setGcalError(msg);
            notify('Removal failed', 'error', msg);
          }
        } finally {
          setGcalBusy(null);
        }
      },
    });
  };

  const activeSubs = useMemo(
    () => subscriptions.filter((s) => s.status === 'active'),
    [subscriptions],
  );

  const handleSyncAllClick = () => {
    if (activeSubs.length === 0) {
      notify('No active subscriptions to sync', 'info');
      return;
    }
    let toCreate = 0;
    let toUpdate = 0;
    for (const sub of activeSubs) {
      if (syncedBySubId.has(sub.id)) toUpdate += 1;
      else toCreate += 1;
    }
    const modeDesc =
      reminderMode === '7d_1d_same'
        ? '7 days before, 1 day before, and on renewal'
        : reminderMode === '1d_same'
          ? '1 day before and on renewal'
          : 'each plan’s configured reminder days (up to 28 days before)';

    setPendingConfirm({
      title: `Sync ${activeSubs.length} active subscription${activeSubs.length === 1 ? '' : 's'} to Google Calendar?`,
      description: `YaadRakho will create ${toCreate} new event${toCreate === 1 ? '' : 's'} and update ${toUpdate} existing event${toUpdate === 1 ? '' : 's'} on your primary Google Calendar with pop-up device notifications (${modeDesc})${recurring ? ', repeating automatically every billing cycle' : ''}.`,
      confirmLabel: `Sync ${activeSubs.length} Plan${activeSubs.length === 1 ? '' : 's'}`,
      variant: 'primary',
      run: async () => {
        const token = getGoogleCalendarAccessToken();
        if (!token) {
          setGcalConnected(false);
          setGcalError('Please reconnect Google Calendar first.');
          return;
        }
        setGcalBusy('sync-all');
        setGcalError(null);
        let created = 0;
        let updated = 0;
        let failed = 0;
        try {
          for (const sub of activeSubs) {
            try {
              const res = await syncSubscriptionToCalendar(
                token,
                sub,
                profile,
                syncedBySubId.get(sub.id),
                { recurring, reminderMode },
              );
              if (res.action === 'created') created += 1;
              else updated += 1;
            } catch (err) {
              if (handleAuthExpiry(err)) return;
              failed += 1;
            }
          }
          await loadSyncedEvents(token);
          if (failed > 0) {
            notify(
              `Synced ${created + updated} of ${activeSubs.length} plans`,
              'info',
              `${created} created, ${updated} updated, ${failed} failed.`,
            );
          } else {
            notify(
              'Google Calendar synced',
              'success',
              `${created} created and ${updated} updated with device notifications.`,
            );
          }
        } finally {
          setGcalBusy(null);
        }
      },
    });
  };

  const handleRemoveAllClick = () => {
    if (syncedEvents.length === 0) return;
    setPendingConfirm({
      title: `Remove all ${syncedEvents.length} YaadRakho events from Google Calendar?`,
      description: `This permanently deletes ${syncedEvents.length} synced subscription event${syncedEvents.length === 1 ? '' : 's'} created by YaadRakho from your primary Google Calendar. Other personal events on your calendar are untouched, and your plans stay saved in YaadRakho.`,
      confirmLabel: `Remove ${syncedEvents.length} Event${syncedEvents.length === 1 ? '' : 's'}`,
      variant: 'danger',
      run: async () => {
        const token = getGoogleCalendarAccessToken();
        if (!token) {
          setGcalConnected(false);
          setGcalError('Please reconnect Google Calendar first.');
          return;
        }
        setGcalBusy('remove-all');
        let deleted = 0;
        let failed = 0;
        try {
          for (const evt of syncedEvents) {
            try {
              await deleteCalendarEvent(token, evt.id);
              deleted += 1;
            } catch (err) {
              if (handleAuthExpiry(err)) return;
              failed += 1;
            }
          }
          await loadSyncedEvents(token);
          notify(
            `Removed ${deleted} event${deleted === 1 ? '' : 's'} from Google Calendar`,
            failed > 0 ? 'info' : 'success',
            failed > 0 ? `${failed} could not be removed.` : undefined,
          );
        } finally {
          setGcalBusy(null);
        }
      },
    });
  };

  const executeConfirm = async () => {
    if (!pendingConfirm) return;
    setConfirmWorking(true);
    try {
      await pendingConfirm.run();
      setPendingConfirm(null);
    } finally {
      setConfirmWorking(false);
    }
  };

  const monthLabel = new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(viewYear, viewMonth - 1, 1)));

  const firstWeekday = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
  const totalDays = daysInMonth(viewYear, viewMonth);

  const renewalsByDate = useMemo(() => {
    const map = new Map<string, SubscriptionItem[]>();
    for (const sub of subscriptions) {
      const list = map.get(sub.nextRenewalDate) ?? [];
      list.push(sub);
      map.set(sub.nextRenewalDate, list);
    }
    return map;
  }, [subscriptions]);

  const remindersByDate = useMemo(() => {
    const map = new Map<string, ReminderRecord[]>();
    for (const rem of reminders) {
      if (rem.status !== 'pending' && rem.status !== 'sent') continue;
      const dateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: profile.timezone || 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(rem.scheduledDateTime));
      const list = map.get(dateStr) ?? [];
      list.push(rem);
      map.set(dateStr, list);
    }
    return map;
  }, [reminders, profile.timezone]);

  const monthTotalPaise = useMemo(() => {
    let total = 0;
    const prefix = `${String(viewYear).padStart(4, '0')}-${String(viewMonth).padStart(2, '0')}`;
    for (const sub of subscriptions) {
      if (
        sub.status === 'active' &&
        sub.currency === profile.preferredCurrency &&
        sub.nextRenewalDate.startsWith(prefix)
      ) {
        total += sub.amountPaise;
      }
    }
    return total;
  }, [subscriptions, viewYear, viewMonth, profile.preferredCurrency]);

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectedRenewals = renewalsByDate.get(selectedDate) ?? [];
  const selectedReminders = remindersByDate.get(selectedDate) ?? [];

  const cells: Array<{ day: number | null; dateStr: string | null }> = [];
  for (let i = 0; i < firstWeekday; i++) {
    cells.push({ day: null, dateStr: null });
  }
  for (let d = 1; d <= totalDays; d++) {
    cells.push({ day: d, dateStr: formatDateOnly(viewYear, viewMonth, d) });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Renewal Calendar
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Inspect upcoming payment days, Telegram alerts, and sync renewals to Google Calendar for device notifications.
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
            Expected in {monthLabel}
          </p>
          <p className="text-2xl md:text-3xl font-extrabold font-mono tabular-nums text-slate-950 dark:text-white">
            {formatCurrencyFromPaise(monthTotalPaise, profile.preferredCurrency)}
          </p>
        </div>
      </div>

      {/* Google Calendar Sync Bar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 flex items-center justify-center shrink-0">
              <GoogleIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                  Google Calendar Device Notifications
                </h2>
                <span
                  className={`text-xs font-semibold ${
                    gcalConnected
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  ·{' '}
                  {gcalConnected
                    ? `Connected (${syncedEvents.length} synced)`
                    : 'Not connected'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                {gcalConnected
                  ? 'Synced renewal events carry built-in pop-up reminders that automatically notify your phone, tablet, and desktop.'
                  : 'Connect your Google account to add renewals to Google Calendar with automatic pop-up reminders on all your devices.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!gcalConnected ? (
              <button
                type="button"
                disabled={gcalBusy !== null}
                onClick={() => void handleConnectGcal()}
                className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-xs font-semibold text-slate-900 dark:text-slate-100 shadow-xs transition-colors disabled:opacity-60"
              >
                <GoogleIcon className="w-4 h-4 shrink-0" />
                {gcalBusy === 'connect' ? 'Connecting...' : 'Connect Google Calendar'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={gcalBusy !== null || gcalLoading || activeSubs.length === 0}
                  onClick={handleSyncAllClick}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-60"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  {gcalBusy === 'sync-all' ? 'Syncing...' : `Sync All Active (${activeSubs.length})`}
                </button>
                <button
                  type="button"
                  disabled={gcalBusy !== null || gcalLoading}
                  onClick={() => void loadSyncedEvents()}
                  title="Refresh Google Calendar status"
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                  aria-label="Refresh Google Calendar status"
                >
                  <RefreshCw className={`w-4 h-4 ${gcalLoading ? 'animate-spin' : ''}`} />
                </button>
                {syncedEvents.length > 0 && (
                  <button
                    type="button"
                    disabled={gcalBusy !== null}
                    onClick={handleRemoveAllClick}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove All
                  </button>
                )}
                <button
                  type="button"
                  disabled={gcalBusy !== null}
                  onClick={handleDisconnectGcal}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  Disconnect
                </button>
              </>
            )}
          </div>
        </div>

        {/* Reminder Settings Row when connected */}
        {gcalConnected && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-slate-500 dark:text-slate-400 font-medium">
                Device Notification Timing
              </label>
              <select
                value={reminderMode}
                onChange={(e) => setReminderMode(e.target.value as ReminderPresetMode)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F6F8FB] dark:bg-slate-800 text-slate-800 dark:text-slate-100"
              >
                <option value="7d_1d_same">7 days before, 1 day before &amp; renewal time</option>
                <option value="1d_same">1 day before &amp; renewal time</option>
                <option value="plan">Match each subscription&apos;s reminder days</option>
              </select>
            </div>
            <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={recurring}
                onChange={(e) => setRecurring(e.target.checked)}
                className="accent-blue-600 rounded"
              />
              Repeat automatically every month / year
            </label>
          </div>
        )}

        {gcalError && (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs text-red-700 dark:text-red-300">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{gcalError}</span>
            </div>
            {!gcalConnected && (
              <button
                type="button"
                onClick={() => void handleConnectGcal()}
                className="font-semibold underline shrink-0"
              >
                Reconnect
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Calendar Grid */}
        <div className="xl:col-span-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {monthLabel}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setViewYear(todayYear);
                  setViewMonth(todayMonth);
                  setSelectedDate(todayStr);
                }}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={goPrevMonth}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-2 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((cell, idx) => {
              if (!cell.day || !cell.dateStr) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="h-20 sm:h-24 rounded-xl bg-slate-50/40 dark:bg-slate-800/20"
                  />
                );
              }

              const dayRenewals = renewalsByDate.get(cell.dateStr) ?? [];
              const dayReminders = remindersByDate.get(cell.dateStr) ?? [];
              const hasSyncedGcal = dayRenewals.some((s) => syncedBySubId.has(s.id));
              const daySum = dayRenewals
                .filter((s) => s.status === 'active')
                .reduce((acc, s) => acc + s.amountPaise, 0);
              const isHighExpense = daySum >= 100_000; // ₹1,000+
              const isSelected = cell.dateStr === selectedDate;
              const isToday = cell.dateStr === todayStr;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr!)}
                  className={`h-20 sm:h-24 p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                      : isHighExpense
                        ? 'border-amber-300 dark:border-amber-800/80 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-slate-100 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-mono tabular-nums font-semibold ${
                        isToday
                          ? 'text-blue-600 dark:text-blue-400 underline underline-offset-2'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {cell.day}
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {hasSyncedGcal && (
                        <CalendarCheck2
                          className="w-3 h-3 text-emerald-600 dark:text-emerald-400"
                          aria-label="Synced to Google Calendar"
                        />
                      )}
                      {dayReminders.length > 0 && (
                        <Bell
                          className="w-3 h-3 text-violet-600 dark:text-violet-400"
                          aria-label="Scheduled reminder"
                        />
                      )}
                    </div>
                  </div>

                  {dayRenewals.length > 0 && (
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-0.5 overflow-hidden">
                        {dayRenewals.slice(0, 2).map((s) => (
                          <ServiceIcon key={s.id} name={s.subscriptionName} size="sm" />
                        ))}
                        {dayRenewals.length > 2 && (
                          <span className="text-[10px] font-mono text-slate-500">
                            +{dayRenewals.length - 2}
                          </span>
                        )}
                      </div>
                      {daySum > 0 && (
                        <p className="text-[10px] font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {formatCurrencyFromPaise(daySum, profile.preferredCurrency)}
                        </p>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <CalendarCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Synced to Google Calendar
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
              Scheduled Telegram reminder
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm border border-amber-400 bg-amber-50 dark:bg-amber-950/30" />
              High-expense day (₹1,000+)
            </span>
          </div>
        </div>

        {/* Selected Day Drawer */}
        <div className="xl:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                Selected Date
              </p>
              <h3 className="text-base font-bold text-slate-950 dark:text-white">
                {formatReadableDate(selectedDate)}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onAddForDate(selectedDate)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Here
            </button>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
              Renewals ({selectedRenewals.length})
            </h4>
            {selectedRenewals.length === 0 ? (
              <p className="text-xs text-slate-500">No subscription renewals on this day.</p>
            ) : (
              <div className="space-y-2.5">
                {selectedRenewals.map((sub) => {
                  const gcalEvent = syncedBySubId.get(sub.id);
                  const isBusy = gcalBusy === `sub-${sub.id}` || gcalBusy === `del-${sub.id}`;
                  return (
                    <div
                      key={sub.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => onEditSubscription(sub)}
                        className="w-full flex items-center justify-between gap-3 text-left hover:opacity-85 transition-opacity"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ServiceIcon name={sub.subscriptionName} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {sub.subscriptionName}
                            </p>
                            <p className="text-[11px] text-slate-500 capitalize">
                              {sub.billingCycle} · {sub.status}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-mono tabular-nums font-semibold shrink-0">
                          {formatCurrencyFromPaise(sub.amountPaise, sub.currency)}
                        </span>
                      </button>

                      {gcalConnected && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
                          {gcalEvent ? (
                            <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium min-w-0">
                              <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">Synced</span>
                              {gcalEvent.htmlLink && (
                                <a
                                  href={gcalEvent.htmlLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-slate-400 hover:text-blue-600 transition-colors shrink-0"
                                  aria-label={`Open ${sub.subscriptionName} in Google Calendar`}
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">Not synced yet</span>
                          )}

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy || gcalBusy !== null}
                              onClick={() => handleSyncSingleClick(sub)}
                              className="px-2 py-1 rounded-md font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors disabled:opacity-50"
                            >
                              {isBusy
                                ? 'Saving...'
                                : gcalEvent
                                  ? 'Update'
                                  : 'Add to Calendar'}
                            </button>
                            {gcalEvent && (
                              <button
                                type="button"
                                disabled={isBusy || gcalBusy !== null}
                                onClick={() => handleRemoveSingleClick(sub, gcalEvent)}
                                className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors disabled:opacity-50"
                                aria-label={`Remove ${sub.subscriptionName} from Google Calendar`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
              Scheduled Telegram Reminders ({selectedReminders.length})
            </h4>
            {selectedReminders.length === 0 ? (
              <p className="text-xs text-slate-500">No alerts scheduled for this date.</p>
            ) : (
              <div className="space-y-2">
                {selectedReminders.map((rem) => (
                  <div
                    key={rem.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {rem.subscriptionName}
                      </span>
                      <span className="text-[11px] capitalize text-violet-600 dark:text-violet-400 font-medium">
                        {rem.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 font-mono">
                      {formatDateTimeInTz(rem.scheduledDateTime, profile.timezone)}
                    </p>
                    {rem.label && (
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        {rem.label}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Explicit confirmation dialog for all Google Calendar update/delete operations */}
      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? ''}
        description={pendingConfirm?.description ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel ?? 'Confirm'}
        variant={pendingConfirm?.variant ?? 'primary'}
        loading={confirmWorking}
        onConfirm={() => void executeConfirm()}
        onCancel={() => {
          if (!confirmWorking) setPendingConfirm(null);
        }}
      />
    </div>
  );
}
