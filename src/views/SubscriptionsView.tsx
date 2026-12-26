import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  LayoutGrid,
  List,
  Pencil,
  Trash2,
  Pause,
  Play,
  RefreshCw,
  ExternalLink,
  Bell,
  CalendarPlus,
} from 'lucide-react';
import {
  formatCurrencyFromPaise,
  formatDateTimeInTz,
  formatReadableShortDate,
  getDaysRemaining,
  getMonthlyEquivalentPaise,
  getUrgencyMeta,
  isSafeHttpUrl,
} from '../shared/calculations.ts';
import { CATEGORIES, type SubscriptionItem, type UserProfile } from '../shared/types.ts';
import { ServiceIcon } from '../components/BrandMark.tsx';
import { downloadSubscriptionIcs } from '../lib/icsExport.ts';
import {
  clearGraveyardItem,
  loadGraveyard,
  loadUsesMap,
  setUsesForSub,
  type GraveyardItem,
} from '../lib/extrasStore.ts';
import { SubscriptionGraveyard } from '../components/SubscriptionExtrasWidgets.tsx';

export function SubscriptionsView({
  profile,
  subscriptions,
  globalSearch,
  onAddSubscription,
  onEditSubscription,
  onDeleteSubscription,
  onToggleStatus,
  onMarkRenewed,
}: {
  profile: UserProfile;
  subscriptions: SubscriptionItem[];
  globalSearch: string;
  onAddSubscription: () => void;
  onEditSubscription: (sub: SubscriptionItem) => void;
  onDeleteSubscription: (sub: SubscriptionItem) => void;
  onToggleStatus: (sub: SubscriptionItem) => void;
  onMarkRenewed: (sub: SubscriptionItem) => void;
}) {
  const [localSearch, setLocalSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [cycleFilter, setCycleFilter] = useState<'all' | 'monthly' | 'yearly'>('all');
  const [sortBy, setSortBy] = useState<'renewal' | 'amount_desc' | 'amount_asc' | 'name'>('renewal');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [usesMap, setUsesMap] = useState<Record<string, number>>(() => loadUsesMap());
  const [graveyard, setGraveyard] = useState<GraveyardItem[]>(() => loadGraveyard());
  const [openCpuId, setOpenCpuId] = useState<number | null>(null);

  React.useEffect(() => {
    setGraveyard(loadGraveyard());
  }, [subscriptions.length]);

  const combinedSearch = (localSearch || globalSearch).trim().toLowerCase();

  const availableCategories = useMemo(() => {
    const set = new Set<string>(CATEGORIES);
    subscriptions.forEach((s) => set.add(s.category));
    return Array.from(set);
  }, [subscriptions]);

  const filtered = useMemo(() => {
    const list = subscriptions.filter((s) => {
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (cycleFilter !== 'all' && s.billingCycle !== cycleFilter) return false;
      if (combinedSearch) {
        const hay = `${s.subscriptionName} ${s.category} ${s.notes || ''} ${s.paymentMethod || ''}`.toLowerCase();
        if (!hay.includes(combinedSearch)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'amount_desc') return b.amountPaise - a.amountPaise;
      if (sortBy === 'amount_asc') return a.amountPaise - b.amountPaise;
      if (sortBy === 'name') return a.subscriptionName.localeCompare(b.subscriptionName);
      return a.nextRenewalDate.localeCompare(b.nextRenewalDate);
    });
  }, [subscriptions, categoryFilter, statusFilter, cycleFilter, combinedSearch, sortBy]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            My Subscriptions
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {subscriptions.length} tracked · Pausing a subscription here stops alerts only and does not cancel billing with the provider.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddSubscription}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Add Subscription
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-3.5 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter by name, category, note..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-[#F6F8FB] dark:bg-slate-800/60 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-500 transition-colors"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="all">All Categories</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'paused')}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
          </select>

          <select
            value={cycleFilter}
            onChange={(e) => setCycleFilter(e.target.value as 'all' | 'monthly' | 'yearly')}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="all">All Cycles</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'renewal' | 'amount_desc' | 'amount_asc' | 'name')
            }
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            <option value="renewal">Sort: Renewal Date</option>
            <option value="amount_desc">Sort: Highest Amount</option>
            <option value="amount_asc">Sort: Lowest Amount</option>
            <option value="name">Sort: Name</option>
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`p-1.5 rounded-lg transition-colors ${
              viewMode === 'grid'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
            aria-label="Grid view"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`p-1.5 rounded-lg transition-colors ${
              viewMode === 'list'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
            aria-label="List view"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No matching subscriptions found.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try adjusting your filters or add a new subscription.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((sub) => {
            const urgency = getUrgencyMeta(sub.nextRenewalDate, sub.status, profile.timezone);
            return (
              <div
                key={sub.id}
                className={`rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 ${
                  sub.status === 'paused' ? 'opacity-75' : ''
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ServiceIcon name={sub.subscriptionName} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {sub.subscriptionName}
                          </h3>
                          {sub.status === 'paused' && (
                            <span
                              className="inline-flex items-center text-[10px] font-bold text-indigo-500 dark:text-indigo-400 zzz-float shrink-0"
                              aria-label="Sleeping paused subscription"
                              title="Paused — sleeping"
                            >
                              Zzz
                            </span>
                          )}
                          {sub.websiteUrl && isSafeHttpUrl(sub.websiteUrl) && (
                            <a
                              href={sub.websiteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-slate-400 hover:text-blue-600 transition-colors shrink-0"
                              aria-label={`Visit ${sub.subscriptionName}`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {sub.category} · {sub.paymentMethod || 'Unspecified'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrencyFromPaise(sub.amountPaise, sub.currency)}
                      </p>
                      <p className="text-[11px] text-slate-500 capitalize">
                        per {sub.billingCycle === 'yearly' ? 'year' : 'month'}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span>Next renewal</span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatReadableShortDate(sub.nextRenewalDate)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span>Schedule status</span>
                      <span className={`font-semibold ${urgency.textClass}`}>{urgency.label}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Bell className="w-3 h-3" />
                        Telegram alert
                      </span>
                      <span className="text-slate-700 dark:text-slate-300 truncate max-w-[170px]">
                        {sub.status === 'paused'
                          ? 'Paused'
                          : !sub.remindersEnabled
                            ? 'Disabled'
                            : sub.nextScheduledReminder
                              ? formatDateTimeInTz(sub.nextScheduledReminder.scheduledDateTime, profile.timezone).split(',')[0]
                              : 'None upcoming'}
                      </span>
                    </div>

                    {/* Subscription Life Bar (Game-Style Countdown) */}
                    {sub.status === 'active' && (() => {
                      const days = getDaysRemaining(sub.nextRenewalDate, profile.timezone);
                      const cycleLen = sub.billingCycle === 'yearly' ? 365 : 30;
                      const lifePct = Math.max(4, Math.min(100, Math.round((Math.max(0, days) / cycleLen) * 100)));
                      const barClass = days <= 3 ? 'bg-rose-500' : days <= 7 ? 'bg-amber-500' : 'bg-emerald-500';
                      const yearlyEq = Math.round(getMonthlyEquivalentPaise(sub) * 12);
                      const uses = usesMap[String(sub.id)] ?? 0;
                      const monthlyEq = Math.round(getMonthlyEquivalentPaise(sub));
                      return (
                        <div className="pt-2 space-y-2">
                          <div>
                            <div className="flex items-center justify-between text-[10px] mb-1">
                              <span className="text-slate-400 font-medium">Renewal Life Bar</span>
                              <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">
                                {days < 0 ? 'Overdue' : days === 0 ? 'Due today' : `${days}d left`}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div className={`h-full rounded-full transition-all duration-500 ${barClass}`} style={{ width: `${lifePct}%` }} />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">
                              {sub.billingCycle === 'monthly'
                                ? `Est. yearly: ${formatCurrencyFromPaise(yearlyEq, sub.currency)} (annual saves ~15%)`
                                : `Eq. ${formatCurrencyFromPaise(monthlyEq, sub.currency)}/mo`}
                            </span>
                            <button
                              type="button"
                              onClick={() => setOpenCpuId(openCpuId === sub.id ? null : sub.id)}
                              className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                            >
                              {uses > 0 ? `${formatCurrencyFromPaise(Math.round(monthlyEq / uses), sub.currency)}/use` : 'Cost/use'}
                            </button>
                          </div>

                          {openCpuId === sub.id && (
                            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-2 space-y-1">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="font-semibold text-slate-600 dark:text-slate-300">Uses / month: {uses}</span>
                                <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                                  {uses > 0 ? `${formatCurrencyFromPaise(Math.round(monthlyEq / uses), sub.currency)} / use` : 'Slide →'}
                                </span>
                              </div>
                              <input
                                type="range"
                                min="0"
                                max="60"
                                value={uses}
                                onChange={(e) => setUsesMap(setUsesForSub(sub.id, Number(e.target.value)))}
                                className="w-full accent-blue-600"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => onMarkRenewed(sub)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Renewed
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => downloadSubscriptionIcs(sub)}
                      title="Export renewal to phone/Google calendar (.ics)"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      aria-label={`Export ${sub.subscriptionName} calendar file`}
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleStatus(sub)}
                      title={sub.status === 'active' ? 'Pause tracking' : 'Resume tracking'}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      {sub.status === 'active' ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditSubscription(sub)}
                      title="Edit subscription & reminders"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSubscription(sub)}
                      title="Delete subscription"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-4">Service</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Cycle</th>
                  <th className="py-3 px-4">Renewal Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filtered.map((sub) => {
                  const urgency = getUrgencyMeta(sub.nextRenewalDate, sub.status, profile.timezone);
                  return (
                    <tr
                      key={sub.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <ServiceIcon name={sub.subscriptionName} size="sm" />
                          <span className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {sub.subscriptionName}
                          </span>
                          {sub.status === 'paused' && (
                            <span
                              className="inline-flex items-center text-[10px] font-bold text-indigo-500 dark:text-indigo-400 zzz-float shrink-0"
                              aria-label="Sleeping paused subscription"
                              title="Paused — sleeping"
                            >
                              Zzz
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {sub.category}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrencyFromPaise(sub.amountPaise, sub.currency)}
                      </td>
                      <td className="py-3 px-4 capitalize text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {sub.billingCycle}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatReadableShortDate(sub.nextRenewalDate)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`font-semibold ${urgency.textClass}`}>
                          {urgency.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onMarkRenewed(sub)}
                            className="px-2 py-1 text-[11px] font-semibold rounded-md text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                          >
                            Renewed
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleStatus(sub)}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            aria-label="Toggle pause"
                          >
                            {sub.status === 'active' ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditSubscription(sub)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            aria-label="Edit"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSubscription(sub)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            aria-label="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Subscription Graveyard */}
      <SubscriptionGraveyard
        items={graveyard}
        onRemoveItem={(id) => setGraveyard(clearGraveyardItem(id))}
      />
    </div>
  );
}
