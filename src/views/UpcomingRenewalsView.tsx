import React, { useMemo, useState } from 'react';
import { Bell, CalendarRange } from 'lucide-react';
import {
  formatCurrencyFromPaise,
  formatDateTimeInTz,
  formatReadableShortDate,
  getDaysRemaining,
  getTodayInTimezone,
  getUrgencyMeta,
} from '../shared/calculations.ts';
import type { SubscriptionItem, UserProfile } from '../shared/types.ts';
import { ServiceIcon } from '../components/BrandMark.tsx';
import { SubscriptionRadarAndRace } from '../components/SubscriptionExtrasWidgets.tsx';

type RangeFilter = 'today' | 'tomorrow' | '3d' | '7d' | '15d' | '30d' | 'overdue' | 'custom' | 'all';

const FILTER_TABS: Array<{ id: RangeFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Due Today' },
  { id: 'tomorrow', label: 'Tomorrow' },
  { id: '3d', label: 'Within 3 Days' },
  { id: '7d', label: 'Within 7 Days' },
  { id: '15d', label: 'Within 15 Days' },
  { id: '30d', label: 'Within 30 Days' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'custom', label: 'Custom Range' },
];

export function UpcomingRenewalsView({
  profile,
  subscriptions,
  onEditSubscription,
  onMarkRenewed,
}: {
  profile: UserProfile;
  subscriptions: SubscriptionItem[];
  onEditSubscription: (sub: SubscriptionItem) => void;
  onMarkRenewed: (sub: SubscriptionItem) => void;
}) {
  const today = getTodayInTimezone(profile.timezone);
  const [filter, setFilter] = useState<RangeFilter>('7d');
  const [customStart, setCustomStart] = useState(today);
  const [customEnd, setCustomEnd] = useState(today);

  const items = useMemo(() => {
    return subscriptions
      .map((s) => ({
        sub: s,
        days: getDaysRemaining(s.nextRenewalDate, profile.timezone),
      }))
      .filter(({ sub, days }) => {
        if (filter === 'all') return true;
        if (sub.status === 'paused') return false;
        if (filter === 'overdue') return days < 0;
        if (filter === 'today') return days === 0;
        if (filter === 'tomorrow') return days === 1;
        if (filter === '3d') return days >= 0 && days <= 3;
        if (filter === '7d') return days >= 0 && days <= 7;
        if (filter === '15d') return days >= 0 && days <= 15;
        if (filter === '30d') return days >= 0 && days <= 30;
        if (filter === 'custom') {
          return sub.nextRenewalDate >= customStart && sub.nextRenewalDate <= customEnd;
        }
        return true;
      })
      .sort((a, b) => a.days - b.days);
  }, [subscriptions, profile.timezone, filter, customStart, customEnd]);

  const totalPayablePaise = useMemo(() => {
    return items
      .filter(({ sub }) => sub.status === 'active' && sub.currency === profile.preferredCurrency)
      .reduce((acc, { sub }) => acc + sub.amountPaise, 0);
  }, [items, profile.preferredCurrency]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Upcoming Renewals
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Actual upcoming charges separated from monthly equivalent burn.
          </p>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
            Total payable in selection
          </p>
          <p className="text-2xl md:text-3xl font-extrabold font-mono tabular-nums text-slate-950 dark:text-white">
            {formatCurrencyFromPaise(totalPayablePaise, profile.preferredCurrency)}
          </p>
        </div>
      </div>

      {/* Interactive Renewal Radar Sweep, Subscription Race & Train Timeline */}
      <SubscriptionRadarAndRace
        subscriptions={subscriptions}
        timezone={profile.timezone}
        onSelectSubscription={onEditSubscription}
      />

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-slate-200/60 dark:bg-slate-800/80">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
              filter === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filter === 'custom' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center gap-3">
          <CalendarRange className="w-4 h-4 text-slate-400" />
          <label className="text-xs text-slate-500">From</label>
          <input
            type="date"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            className="px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <label className="text-xs text-slate-500">To</label>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            className="px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
      )}

      {/* Urgency Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
        <span className="text-red-600 dark:text-red-400 font-medium">Red: Due today or overdue</span>
        <span className="text-orange-600 dark:text-orange-400 font-medium">Orange: 1–3 days</span>
        <span className="text-amber-600 dark:text-amber-400 font-medium">Amber: 4–7 days</span>
        <span className="text-emerald-600 dark:text-emerald-400 font-medium">Green: 8+ days</span>
        <span className="text-slate-500 font-medium">Gray: Paused</span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No renewals match this window.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map(({ sub }) => {
            const urgency = getUrgencyMeta(sub.nextRenewalDate, sub.status, profile.timezone);
            return (
              <div
                key={sub.id}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <ServiceIcon name={sub.subscriptionName} size="md" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {sub.subscriptionName}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {sub.category} · <span className="capitalize">{sub.billingCycle}</span>
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrencyFromPaise(sub.amountPaise, sub.currency)}
                    </p>
                    <p className={`text-xs font-semibold ${urgency.textClass}`}>{urgency.label}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
                  <div>
                    Renewal:{' '}
                    <span className="font-mono text-slate-900 dark:text-slate-100">
                      {formatReadableShortDate(sub.nextRenewalDate)}
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>
                      {sub.status === 'paused'
                        ? 'Alert paused'
                        : !sub.remindersEnabled
                          ? 'Alert disabled'
                          : sub.nextScheduledReminder
                            ? `Next: ${formatDateTimeInTz(sub.nextScheduledReminder.scheduledDateTime, profile.timezone)}`
                            : 'No pending alert'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  {sub.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => onMarkRenewed(sub)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                    >
                      Mark as Renewed
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onEditSubscription(sub)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity"
                  >
                    Manage
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
