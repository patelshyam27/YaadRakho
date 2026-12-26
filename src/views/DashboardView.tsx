import React, { useMemo } from 'react';
import {
  Plus,
  Send,
  CalendarClock,
  CheckCircle2,
  PauseCircle,
  Wallet,
  TrendingUp,
  Bell,
  ArrowRight,
  Database,
  CalendarDays,
  CreditCard,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  formatCurrencyFromPaise,
  formatDateTimeInTz,
  formatReadableShortDate,
  getDaysRemaining,
  getMonthlyEquivalentPaise,
  getUrgencyMeta,
} from '../shared/calculations.ts';
import type {
  DashboardSummary,
  NotificationHistoryItem,
  SubscriptionItem,
  TelegramConfigStatus,
  UserProfile,
} from '../shared/types.ts';
import { ServiceIcon } from '../components/BrandMark.tsx';

const CHART_COLORS = [
  '#2563EB',
  '#4F46E5',
  '#0D9488',
  '#D97706',
  '#0EA5E9',
  '#64748B',
  '#7C3AED',
  '#10B981',
];

export function DashboardView({
  profile,
  subscriptions,
  summary,
  telegramStatus,
  notifications,
  darkMode,
  onAddSubscription,
  onEditSubscription,
  onNavigate,
  onLoadSamples,
  loadingSamples,
}: {
  profile: UserProfile;
  subscriptions: SubscriptionItem[];
  summary: DashboardSummary;
  telegramStatus: TelegramConfigStatus | null;
  notifications: NotificationHistoryItem[];
  darkMode: boolean;
  onAddSubscription: () => void;
  onEditSubscription: (sub: SubscriptionItem) => void;
  onNavigate: (tab: string) => void;
  onLoadSamples: () => void;
  loadingSamples: boolean;
}) {
  const firstName = profile.fullName.trim().split(/\s+/)[0] || 'there';

  const upcomingRenewals = useMemo(() => {
    return subscriptions
      .filter((s) => s.status === 'active')
      .map((s) => ({
        sub: s,
        days: getDaysRemaining(s.nextRenewalDate, profile.timezone),
      }))
      .sort((a, b) => a.days - b.days)
      .slice(0, 6);
  }, [subscriptions, profile.timezone]);

  const recentSubscriptions = useMemo(() => {
    return [...subscriptions]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 5);
  }, [subscriptions]);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of subscriptions) {
      if (s.status !== 'active' || s.currency !== profile.preferredCurrency) continue;
      const monthly = getMonthlyEquivalentPaise(s) / 100;
      map.set(s.category, (map.get(s.category) ?? 0) + monthly);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
      .sort((a, b) => b.value - a.value);
  }, [subscriptions, profile.preferredCurrency]);

  const cycleComparisonData = useMemo(() => {
    const monthlySubs = subscriptions.filter(
      (s) => s.status === 'active' && s.billingCycle === 'monthly' && s.currency === profile.preferredCurrency,
    );
    const yearlySubs = subscriptions.filter(
      (s) => s.status === 'active' && s.billingCycle === 'yearly' && s.currency === profile.preferredCurrency,
    );
    const monthlyEquiv = monthlySubs.reduce((acc, s) => acc + s.amountPaise / 100, 0);
    const yearlyEquivMonthly = yearlySubs.reduce((acc, s) => acc + s.amountPaise / 1200, 0);
    const monthlyAnnualized = monthlySubs.reduce((acc, s) => acc + (s.amountPaise * 12) / 100, 0);
    const yearlyAnnual = yearlySubs.reduce((acc, s) => acc + s.amountPaise / 100, 0);

    return [
      {
        label: 'Monthly Eq.',
        Monthly: Number(monthlyEquiv.toFixed(2)),
        Yearly: Number(yearlyEquivMonthly.toFixed(2)),
      },
      {
        label: 'Annualized',
        Monthly: Number(monthlyAnnualized.toFixed(2)),
        Yearly: Number(yearlyAnnual.toFixed(2)),
      },
    ];
  }, [subscriptions, profile.preferredCurrency]);

  const axisColor = darkMode ? '#94A3B8' : '#64748B';
  const gridColor = darkMode ? '#1E293B' : '#E2E8F0';
  const tooltipBg = darkMode ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = darkMode ? '#334155' : '#E2E8F0';

  const kpiCards = [
    {
      label: 'Total Monthly Burn',
      value: formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true),
      sub: 'Active monthly equivalent',
      icon: Wallet,
      iconColor: 'text-blue-600 dark:text-blue-400',
    },
    {
      label: 'Total Yearly Expenses',
      value: formatCurrencyFromPaise(summary.totalYearlyExpensesPaise, summary.currency),
      sub: 'Estimated annual cost',
      icon: TrendingUp,
      iconColor: 'text-violet-600 dark:text-violet-400',
    },
    {
      label: 'Active Subscriptions',
      value: String(summary.activeCount),
      sub: 'Tracked recurring services',
      icon: CheckCircle2,
      iconColor: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Upcoming Renewals',
      value: String(summary.upcoming7DaysCount),
      sub: 'Due within the next 7 days',
      icon: CalendarClock,
      iconColor: 'text-amber-600 dark:text-amber-400',
    },
    {
      label: 'Upcoming Payments',
      value: formatCurrencyFromPaise(summary.upcoming7DaysTotalPaise, summary.currency),
      sub: 'Actual payable in 7 days',
      icon: Bell,
      iconColor: 'text-red-600 dark:text-red-400',
    },
    {
      label: 'Paused Subscriptions',
      value: String(summary.pausedCount),
      sub: 'Excluded from burn total',
      icon: PauseCircle,
      iconColor: 'text-slate-500 dark:text-slate-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Welcome back, {firstName}!
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Here&apos;s an overview of your subscriptions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('telegram')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            {telegramStatus?.connected ? 'Telegram Connected' : 'Connect Telegram'}
          </button>
          <button
            type="button"
            onClick={onAddSubscription}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Subscription
          </button>
        </div>
      </div>

      {/* Mobile Quick Tools Grid — makes every Subscription feature visible in 1 tap */}
      <div className="lg:hidden grid grid-cols-4 gap-2">
        {[
          { label: 'My Plans', sub: 'Manage', icon: CreditCard, tab: 'subscriptions', tint: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400' },
          { label: 'Upcoming', sub: 'Due soon', icon: CalendarClock, tab: 'upcoming', tint: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400' },
          { label: 'Calendar', sub: 'Google Sync', icon: CalendarDays, tab: 'calendar', tint: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400' },
          { label: 'Telegram', sub: 'Bot alerts', icon: Send, tab: 'telegram', tint: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400' },
        ].map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.label}
              type="button"
              onClick={() => onNavigate(tool.tab)}
              className="interactive-press flex flex-col items-center gap-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-2.5 px-1 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${tool.tint}`}>
                <Icon className="w-4 h-4" />
              </div>
              <span className="text-[10.5px] font-bold text-slate-900 dark:text-white leading-tight">
                {tool.label}
              </span>
              <span className="text-[9px] text-slate-400 leading-none">{tool.sub}</span>
            </button>
          );
        })}
      </div>

      {/* Empty State Onboarding Banner */}
      {subscriptions.length === 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Start tracking your recurring bills
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
              Add your first subscription manually or load 9 sample INR subscriptions with dynamic renewal dates to explore charts, calendars, and demo alerts immediately.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={loadingSamples}
              onClick={onLoadSamples}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-60"
            >
              <Database className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              {loadingSamples ? 'Loading...' : 'Load Sample Data'}
            </button>
            <button
              type="button"
              onClick={onAddSubscription}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Subscription
            </button>
          </div>
        </div>
      )}

      {/* 6 Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="interactive-card rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-3 sm:p-4 flex flex-col justify-between shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 dark:hover:border-slate-700"
            >
              <div className="flex items-start justify-between gap-1.5 sm:gap-2">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.04em] text-slate-500 dark:text-slate-400 leading-snug">
                  {card.label}
                </p>
                <Icon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${card.iconColor}`} />
              </div>
              <p className="mt-2 sm:mt-3 text-base sm:text-xl xl:text-2xl font-extrabold font-mono tabular-nums tracking-tight text-slate-950 dark:text-white truncate">
                {card.value}
              </p>
              <p className="mt-1 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {card.sub}
              </p>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Category-wise Expense Breakdown
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Monthly equivalent spending across active categories
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              View analytics
            </button>
          </div>

          {categoryData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500">
              No active subscription spending to display yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-7 h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={90}
                      paddingAngle={2}
                    >
                      {categoryData.map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown) =>
                        `₹${Number(val).toLocaleString('en-IN', { maximumFractionDigits: 2 })}/mo`
                      }
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        border: `1px solid ${tooltipBorder}`,
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="sm:col-span-5 space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {categoryData.map((item, idx) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="text-slate-700 dark:text-slate-300 truncate">
                        {item.name}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                      ₹{item.value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Monthly vs Yearly Plans
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Active spend split by billing cycle (INR)
            </p>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cycleComparisonData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val: unknown) => `₹${Number(val).toLocaleString('en-IN')}`}
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    border: `1px solid ${tooltipBorder}`,
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="Monthly" fill="#2563EB" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Yearly" fill="#4F46E5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Upcoming Renewals Timeline & Recent Subscriptions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Upcoming Renewals & Payment Timeline
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sorted by nearest renewal date
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('upcoming')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              See all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {upcomingRenewals.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              No active renewals scheduled.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingRenewals.map(({ sub, days }) => {
                const urgency = getUrgencyMeta(sub.nextRenewalDate, sub.status, profile.timezone);
                const urgentBell = days >= 0 && days <= 2;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => onEditSubscription(sub)}
                    className="w-full py-3 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 -mx-2 rounded-xl transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ServiceIcon name={sub.subscriptionName} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {sub.subscriptionName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {sub.category} · {formatReadableShortDate(sub.nextRenewalDate)}
                          {sub.nextScheduledReminder
                            ? ` · Next alert ${formatDateTimeInTz(sub.nextScheduledReminder.scheduledDateTime, profile.timezone).split(',')[0]}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrencyFromPaise(sub.amountPaise, sub.currency)}
                      </p>
                      <p className={`text-xs font-medium inline-flex items-center justify-end gap-1 ${urgency.textClass}`}>
                        {urgentBell && <Bell className="w-3 h-3 bell-ring shrink-0" />}
                        {urgency.label}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Recent Subscriptions + Telegram & Notifications */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent Subscriptions
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('subscriptions')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Manage
              </button>
            </div>
            {recentSubscriptions.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No subscriptions yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentSubscriptions.map((sub) => (
                  <div
                    key={sub.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ServiceIcon name={sub.subscriptionName} size="sm" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {sub.subscriptionName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                          {sub.billingCycle} · {sub.status}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                      {formatCurrencyFromPaise(sub.amountPaise, sub.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Notification Center
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                History
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Telegram:{' '}
              <span className={telegramStatus?.connected ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-400 font-semibold'}>
                {telegramStatus?.connected ? 'Connected' : 'Not connected'}
              </span>
            </p>
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No Telegram alerts delivered yet. Visit Telegram Alerts to connect or run a live demo test.
              </p>
            ) : (
              <div className="space-y-2.5">
                {notifications.slice(0, 3).map((n) => (
                  <div key={n.id} className="text-xs border-t border-slate-100 dark:border-slate-800 pt-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {n.subscriptionName || n.notificationType}
                      </span>
                      <span
                        className={`text-[11px] font-medium capitalize ${
                          n.deliveryStatus === 'sent'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {n.deliveryStatus}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                      {formatDateTimeInTz(n.sentAt, profile.timezone)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
