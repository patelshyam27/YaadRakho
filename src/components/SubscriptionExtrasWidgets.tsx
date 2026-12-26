import React, { useMemo, useState } from 'react';
import { ChevronDown, Flag, Radar, Skull, TrainFront, Trash2 } from 'lucide-react';
import {
  formatCurrencyFromPaise,
  formatReadableShortDate,
  getDaysRemaining,
} from '../shared/calculations.ts';
import type { SubscriptionItem } from '../shared/types.ts';
import type { GraveyardItem } from '../lib/extrasStore.ts';
import { ServiceIcon } from './BrandMark.tsx';

export function SubscriptionRadarAndRace({
  subscriptions,
  timezone,
  onSelectSubscription,
}: {
  subscriptions: SubscriptionItem[];
  timezone: string;
  onSelectSubscription: (sub: SubscriptionItem) => void;
}) {
  const upcoming = useMemo(() => {
    return subscriptions
      .filter((s) => s.status === 'active')
      .map((sub) => ({
        sub,
        days: getDaysRemaining(sub.nextRenewalDate, timezone),
      }))
      .filter((x) => x.days >= 0 && x.days <= 30)
      .sort((a, b) => a.days - b.days);
  }, [subscriptions, timezone]);

  if (upcoming.length === 0) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* 1. Renewal Radar Sweep */}
      <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/90 border border-emerald-900/50 p-5 text-white flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5 text-emerald-300">
              <Radar className="w-4 h-4" />
              Renewal Radar (30d)
            </h3>
            <p className="text-[11px] text-slate-400">
              Closer to center = renewing sooner.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-emerald-400">
            {upcoming.length} blip{upcoming.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex items-center justify-center py-2">
          <div className="relative w-52 h-52 rounded-full border border-emerald-500/40 bg-emerald-950/40 overflow-hidden">
            {/* Concentric rings: 7d, 15d, 30d */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[34%] h-[34%] rounded-full border border-emerald-500/35" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[66%] h-[66%] rounded-full border border-emerald-500/25" />
            <div className="absolute inset-x-0 top-1/2 h-px bg-emerald-500/20" />
            <div className="absolute inset-y-0 left-1/2 w-px bg-emerald-500/20" />

            {/* Rotating Sweep Wedge */}
            <div
              className="radar-sweep motion-reduce:animate-none absolute inset-0 rounded-full pointer-events-none"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(16,185,129,0.38) 0deg, rgba(16,185,129,0.02) 55deg, transparent 56deg)',
              }}
            />

            {/* Blips */}
            {upcoming.slice(0, 10).map(({ sub, days }, idx) => {
              const angleRad = ((idx * 137.5) % 360) * (Math.PI / 180);
              const rPct = 10 + Math.min(30, days) * 1.15; // 10% to 44.5%
              const leftPct = 50 + rPct * Math.cos(angleRad);
              const topPct = 50 + rPct * Math.sin(angleRad);
              const colorClass =
                days <= 3
                  ? 'bg-rose-400 shadow-rose-400/70'
                  : days <= 7
                    ? 'bg-amber-400 shadow-amber-400/70'
                    : 'bg-emerald-400 shadow-emerald-400/70';
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onSelectSubscription(sub)}
                  title={`${sub.subscriptionName} — in ${days}d (${formatCurrencyFromPaise(sub.amountPaise, sub.currency)})`}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full shadow-md ring-2 ring-slate-950 hover:scale-150 transition-transform cursor-pointer ${colorClass}`}
                  aria-label={`${sub.subscriptionName} renewing in ${days} days`}
                />
              );
            })}

            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-emerald-300" />
          </div>
        </div>

        <div className="flex items-center justify-center gap-4 text-[10px] text-slate-300">
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-400" /> 0–3d</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" /> 4–7d</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400" /> 8–30d</span>
        </div>
      </div>

      {/* 2. Subscription Race & Train Timeline */}
      <div className="lg:col-span-7 space-y-4">
        {/* Subscription Race */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Flag className="w-4 h-4 text-rose-500" />
                Subscription Race to Renewal
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Closer to the finish flag = debiting soonest.
              </p>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-500">Finish</span>
          </div>
          <div className="space-y-2.5">
            {upcoming.slice(0, 5).map(({ sub, days }) => {
              const progressPct = Math.max(8, Math.min(100, Math.round(((30 - days) / 30) * 100)));
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onSelectSubscription(sub)}
                  className="w-full text-left group space-y-1 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate group-hover:text-blue-600">
                      {sub.subscriptionName}
                    </span>
                    <span className={`font-mono font-bold text-[11px] shrink-0 ${days <= 3 ? 'text-rose-600 dark:text-rose-400' : days <= 7 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {days === 0 ? 'TODAY' : `${days}d left`}
                    </span>
                  </div>
                  <div className="relative h-6 rounded-full bg-slate-100 dark:bg-slate-800 border border-dashed border-slate-300 dark:border-slate-700 overflow-hidden px-1 flex items-center">
                    <div
                      className={`absolute inset-y-0 left-0 rounded-full transition-all duration-700 ${
                        days <= 3
                          ? 'bg-rose-500/20'
                          : days <= 7
                            ? 'bg-amber-500/20'
                            : 'bg-blue-500/15'
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                    <div
                      className="relative z-10 transition-all duration-700"
                      style={{ marginLeft: `calc(${progressPct}% - 22px)` }}
                    >
                      <ServiceIcon name={sub.subscriptionName} size="sm" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Subscription Train Timeline */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <TrainFront className="w-3.5 h-3.5 text-indigo-500" />
            Renewal Train Timeline
          </h3>
          <div className="relative overflow-x-auto pb-2">
            <div className="flex items-start gap-4 min-w-max relative pt-2">
              <div className="absolute left-0 right-0 top-[26px] h-1 bg-gradient-to-r from-rose-400 via-amber-400 to-emerald-400 rounded-full opacity-50" />
              {upcoming.slice(0, 8).map(({ sub, days }) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => onSelectSubscription(sub)}
                  className="interactive-press relative z-10 flex flex-col items-center gap-1 w-20 text-center cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-full bg-white dark:bg-slate-900 border-2 border-indigo-500 shadow-sm flex items-center justify-center">
                    <ServiceIcon name={sub.subscriptionName} size="sm" />
                  </div>
                  <span className="text-[10px] font-bold text-slate-800 dark:text-slate-200 truncate w-full">
                    {sub.subscriptionName}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    {formatReadableShortDate(sub.nextRenewalDate)}
                  </span>
                  <span className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400">
                    {days === 0 ? 'Today' : `+${days}d`}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SubscriptionGraveyard({
  items,
  onRemoveItem,
}: {
  items: GraveyardItem[];
  onRemoveItem: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);

  if (items.length === 0) return null;

  const yearlySavedPaise = items.reduce((acc, it) => acc + it.monthlyEquivalentPaise * 12, 0);

  return (
    <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/40 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Skull className="w-4 h-4 text-slate-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate">
              Subscription Graveyard ({items.length})
            </p>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
              Estimated yearly savings: {formatCurrencyFromPaise(yearlySavedPaise)}/year
            </p>
          </div>
        </div>
        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="px-5 pb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-slate-200/70 dark:border-slate-800 pt-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl bg-white dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3 flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200 line-through truncate">
                    🪦 {item.name}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {formatCurrencyFromPaise(item.amountPaise, item.currency)}/{item.billingCycle === 'yearly' ? 'yr' : 'mo'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveItem(item.id)}
                  className="text-slate-400 hover:text-red-500"
                  aria-label="Remove tombstone"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] italic text-slate-500 dark:text-slate-400">
                &ldquo;{item.farewell}&rdquo;
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
