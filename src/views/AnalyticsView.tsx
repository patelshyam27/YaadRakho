import React, { useMemo, useState } from 'react';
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
import { Calculator, Pause, Play, TrendingUp } from 'lucide-react';
import {
  formatCurrencyFromPaise,
  formatReadableShortDate,
  getMonthlyEquivalentPaise,
} from '../shared/calculations.ts';
import type {
  DashboardSummary,
  PaymentHistoryItem,
  SubscriptionItem,
  UserProfile,
} from '../shared/types.ts';
import { ServiceIcon } from '../components/BrandMark.tsx';

const COLORS = ['#2563EB', '#4F46E5', '#0D9488', '#D97706', '#0EA5E9', '#64748B', '#7C3AED'];

export function AnalyticsView({
  profile,
  subscriptions,
  summary,
  payments,
  darkMode,
}: {
  profile: UserProfile;
  subscriptions: SubscriptionItem[];
  summary: DashboardSummary;
  payments: PaymentHistoryItem[];
  darkMode: boolean;
}) {
  const [selectedForCancel, setSelectedForCancel] = useState<number[]>([]);
  const [orbitPaused, setOrbitPaused] = useState(false);
  const [selectedPlanetId, setSelectedPlanetId] = useState<number | null>(null);

  const activeSubs = useMemo(
    () => subscriptions.filter((s) => s.status === 'active' && s.currency === profile.preferredCurrency),
    [subscriptions, profile.preferredCurrency],
  );

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of activeSubs) {
      map.set(s.category, (map.get(s.category) ?? 0) + getMonthlyEquivalentPaise(s) / 100);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
      .sort((a, b) => b.value - a.value);
  }, [activeSubs]);

  const topSubscriptions = useMemo(() => {
    return [...activeSubs]
      .sort((a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a))
      .slice(0, 6)
      .map((s) => ({
        name: s.subscriptionName.length > 14 ? `${s.subscriptionName.slice(0, 13)}…` : s.subscriptionName,
        monthly: Number((getMonthlyEquivalentPaise(s) / 100).toFixed(2)),
      }));
  }, [activeSubs]);

  const mostExpensive = useMemo(() => {
    return [...activeSubs].sort((a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a))[0] ?? null;
  }, [activeSubs]);

  const solarPlanets = useMemo(() => {
    const sorted = [...activeSubs]
      .sort((a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a))
      .slice(0, 8);
    const totalBurn = Math.max(
      1,
      activeSubs.reduce((acc, s) => acc + getMonthlyEquivalentPaise(s), 0),
    );
    const maxEq = Math.max(1, sorted[0] ? getMonthlyEquivalentPaise(sorted[0]) : 1);
    return sorted.map((s, idx) => {
      const monthlyEqPaise = getMonthlyEquivalentPaise(s);
      const sharePct = Math.round((monthlyEqPaise / totalBurn) * 100);
      const ratio = monthlyEqPaise / maxEq;
      const sizePx = Math.round(34 + ratio * 16); // 34px to 50px planet scale
      const ring: 0 | 1 = sorted.length <= 4 ? 0 : idx < 3 ? 0 : 1;
      return { sub: s, monthlyEqPaise, sharePct, sizePx, ring };
    });
  }, [activeSubs]);

  const activePlanet = useMemo(() => {
    if (!solarPlanets.length) return null;
    if (selectedPlanetId !== null) {
      return solarPlanets.find((p) => p.sub.id === selectedPlanetId) ?? solarPlanets[0];
    }
    return solarPlanets[0];
  }, [solarPlanets, selectedPlanetId]);

  const monthlyCount = activeSubs.filter((s) => s.billingCycle === 'monthly').length;
  const yearlyCount = activeSubs.filter((s) => s.billingCycle === 'yearly').length;

  const monthlySavingsPaise = useMemo(() => {
    return activeSubs
      .filter((s) => selectedForCancel.includes(s.id))
      .reduce((acc, s) => acc + getMonthlyEquivalentPaise(s), 0);
  }, [activeSubs, selectedForCancel]);

  const recordedTotalPaise = useMemo(() => {
    return payments
      .filter((p) => p.currency === profile.preferredCurrency)
      .reduce((acc, p) => acc + p.amountPaise, 0);
  }, [payments, profile.preferredCurrency]);

  // 6-month estimated forecast based on active subscription cycles
  const forecastData = useMemo(() => {
    const out: Array<{ month: string; estimated: number }> = [];
    const now = new Date();
    for (let i = 0; i < 6; i++) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1));
      const label = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(d);
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      let total = 0;
      for (const s of activeSubs) {
        if (s.billingCycle === 'monthly') {
          total += s.amountPaise / 100;
        } else {
          const [, sm] = s.nextRenewalDate.split('-').map(Number);
          if (sm === m) total += s.amountPaise / 100;
        }
      }
      out.push({ month: `${label} '${String(y).slice(-2)}`, estimated: Number(total.toFixed(0)) });
    }
    return out;
  }, [activeSubs]);

  const toggleCancelSelect = (id: number) => {
    setSelectedForCancel((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const axisColor = darkMode ? '#94A3B8' : '#64748B';
  const gridColor = darkMode ? '#1E293B' : '#E2E8F0';
  const tooltipBg = darkMode ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = darkMode ? '#334155' : '#E2E8F0';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
          Analytics & Expense Insights
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Understand where your recurring money goes. Estimated future costs are clearly separated from recorded past payments.
        </p>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-slate-500 dark:text-slate-400">
            Estimated Monthly Burn
          </p>
          <p className="mt-2.5 text-2xl font-extrabold font-mono tabular-nums text-slate-950 dark:text-white">
            {formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Projected from active plans</p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-slate-500 dark:text-slate-400">
            Estimated Annual Spend
          </p>
          <p className="mt-2.5 text-2xl font-extrabold font-mono tabular-nums text-slate-950 dark:text-white">
            {formatCurrencyFromPaise(summary.totalYearlyExpensesPaise, summary.currency)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {monthlyCount} monthly · {yearlyCount} yearly plans
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-slate-500 dark:text-slate-400">
            Most Expensive Plan
          </p>
          <p className="mt-2.5 text-lg font-bold text-slate-950 dark:text-white truncate">
            {mostExpensive ? mostExpensive.subscriptionName : 'None'}
          </p>
          <p className="mt-1 text-xs font-mono tabular-nums text-blue-600 dark:text-blue-400">
            {mostExpensive
              ? `${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(mostExpensive)), mostExpensive.currency, true)}/mo eq.`
              : 'Add active plans'}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-slate-500 dark:text-slate-400">
            Actual Recorded Payments
          </p>
          <p className="mt-2.5 text-2xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatCurrencyFromPaise(recordedTotalPaise, profile.preferredCurrency)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {payments.length} confirmed renewal record{payments.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Interactive Subscription Solar System */}
      {solarPlanets.length > 0 && (
        <div className="rounded-2xl bg-gradient-to-br from-indigo-50/90 via-white to-sky-50/70 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/70 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Subscription Solar System
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Bigger planets cost more per month. Tap any service to inspect its share of your monthly burn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOrbitPaused((p) => !p)}
              className="interactive-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors"
              aria-label={orbitPaused ? 'Resume orbit animation' : 'Pause orbit animation'}
            >
              {orbitPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {orbitPaused ? 'Play Orbit' : 'Pause Orbit'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 flex items-center justify-center py-2">
              <div className="relative w-[290px] h-[290px] sm:w-[340px] sm:h-[340px] shrink-0 select-none">
                {/* Ambient starlight glow behind sun */}
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-32 h-32 rounded-full bg-amber-400/20 dark:bg-amber-400/15 blur-2xl pointer-events-none" />

                {/* Inner ring track */}
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[176px] h-[176px] sm:w-[200px] sm:h-[200px] rounded-full border border-dashed border-indigo-300/80 dark:border-indigo-500/35 pointer-events-none" />
                {/* Outer ring track (only if > 4 active plans) */}
                {solarPlanets.some((p) => p.ring === 1) && (
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[262px] h-[262px] sm:w-[306px] sm:h-[306px] rounded-full border border-dashed border-slate-300/90 dark:border-slate-700/80 pointer-events-none" />
                )}

                {/* Central Sun: Total Monthly Burn */}
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-[104px] h-[104px] sm:w-[114px] sm:h-[114px] rounded-full bg-gradient-to-br from-amber-300 via-orange-400 to-rose-500 dark:from-amber-400 dark:via-orange-500 dark:to-rose-600 shadow-lg shadow-orange-500/25 flex flex-col items-center justify-center text-center p-2 border-2 border-white/70 dark:border-amber-200/30">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-amber-950/80 dark:text-white/90">
                    Monthly Burn
                  </span>
                  <span className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-slate-950 dark:text-white leading-tight mt-0.5">
                    {formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency)}
                  </span>
                  <span className="text-[9px] font-semibold text-amber-950/75 dark:text-white/80 mt-0.5">
                    {activeSubs.length} active
                  </span>
                </div>

                {/* Inner Orbiting Planets */}
                {(() => {
                  const inner = solarPlanets.filter((p) => p.ring === 0);
                  const outer = solarPlanets.filter((p) => p.ring === 1);
                  const renderRing = (
                    items: typeof solarPlanets,
                    ringClass: string,
                    radiusPct: number,
                  ) => (
                    <div
                      className={`orbit-ring motion-reduce:animate-none ${ringClass} ${
                        orbitPaused ? '[animation-play-state:paused]' : ''
                      } absolute inset-0 pointer-events-none`}
                    >
                      {items.map((planet, idx) => {
                        const angleDeg = (360 / items.length) * idx - 90;
                        const angleRad = (angleDeg * Math.PI) / 180;
                        const leftPct = 50 + radiusPct * Math.cos(angleRad);
                        const topPct = 50 + radiusPct * Math.sin(angleRad);
                        const isSelected = activePlanet?.sub.id === planet.sub.id;
                        return (
                          <div
                            key={planet.sub.id}
                            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-auto"
                            style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedPlanetId(planet.sub.id)}
                              onMouseEnter={() => setSelectedPlanetId(planet.sub.id)}
                              aria-label={`${planet.sub.subscriptionName}: ${formatCurrencyFromPaise(Math.round(planet.monthlyEqPaise), planet.sub.currency)} per month (${planet.sharePct}%)`}
                              style={{ width: `${planet.sizePx}px`, height: `${planet.sizePx}px` }}
                              className={`orbit-planet-upright motion-reduce:animate-none ${ringClass} ${
                                orbitPaused ? '[animation-play-state:paused]' : ''
                              } flex items-center justify-center rounded-full bg-white dark:bg-slate-900 shadow-md transition-transform cursor-pointer ${
                                isSelected
                                  ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-indigo-50 dark:ring-offset-slate-950 scale-110'
                                  : 'border border-slate-200 dark:border-slate-700 hover:scale-110'
                              }`}
                            >
                              <ServiceIcon name={planet.sub.subscriptionName} size="sm" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                  return (
                    <>
                      {inner.length > 0 && renderRing(inner, '[animation-duration:26s]', 30)}
                      {outer.length > 0 && renderRing(outer, '[animation-duration:40s]', 45)}
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Selected Planet Readout & Quick Planet Picker */}
            <div className="lg:col-span-5 space-y-3">
              {activePlanet && (
                <div className="rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <ServiceIcon name={activePlanet.sub.subscriptionName} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {activePlanet.sub.subscriptionName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {activePlanet.sub.category} · {activePlanet.sub.billingCycle}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-extrabold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                        {formatCurrencyFromPaise(Math.round(activePlanet.monthlyEqPaise), activePlanet.sub.currency)}/mo
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {activePlanet.sharePct}% of burn
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(4, activePlanet.sharePct))}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {solarPlanets.map((planet) => {
                  const isSelected = activePlanet?.sub.id === planet.sub.id;
                  return (
                    <button
                      key={planet.sub.id}
                      type="button"
                      onClick={() => setSelectedPlanetId(planet.sub.id)}
                      className={`interactive-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        isSelected
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-blue-400'
                      }`}
                    >
                      <span className="truncate max-w-[110px]">{planet.sub.subscriptionName}</span>
                      <span className={`font-mono text-[10px] ${isSelected ? 'text-blue-100' : 'text-slate-400'}`}>
                        {planet.sharePct}%
                      </span>
                    </button>
                  );
                })}
              </div>
              {activeSubs.length > 8 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Showing your top 8 highest-cost active subscriptions.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Category Spending Share
          </h2>
          <p className="text-xs text-slate-500 mb-4">Estimated monthly equivalent (INR)</p>
          {categoryData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-xs text-slate-500">
              No active plans yet.
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={86}
                    paddingAngle={2}
                  >
                    {categoryData.map((entry, idx) => (
                      <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(v: unknown) => `₹${Number(v).toLocaleString('en-IN')}/mo`}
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
          )}
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Highest Cost Subscriptions
          </h2>
          <p className="text-xs text-slate-500 mb-4">Monthly equivalent spend per service (INR)</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topSubscriptions} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v: unknown) => `₹${Number(v).toLocaleString('en-IN')}/mo`}
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    border: `1px solid ${tooltipBorder}`,
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="monthly" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 6-Month Cash Flow Forecast */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex items-center gap-2 mb-1">
          <TrendingUp className="w-4 h-4 text-violet-600 dark:text-violet-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            6-Month Upcoming Payment Forecast
          </h2>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          Estimated cash outflow by calendar month based on current renewal dates (excludes paused plans).
        </p>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={forecastData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis dataKey="month" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(v: unknown) => `₹${Number(v).toLocaleString('en-IN')}`}
                contentStyle={{
                  backgroundColor: tooltipBg,
                  border: `1px solid ${tooltipBorder}`,
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="estimated" fill="#4F46E5" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Interactive Potential Savings Calculator */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div className="flex items-start gap-2.5">
            <Calculator className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Potential Savings Calculator
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select subscriptions below to estimate how much you save by cancelling them.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-6 shrink-0">
            <div>
              <p className="text-[11px] text-slate-500">Monthly Savings</p>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatCurrencyFromPaise(Math.round(monthlySavingsPaise), profile.preferredCurrency, true)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Yearly Savings</p>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatCurrencyFromPaise(Math.round(monthlySavingsPaise * 12), profile.preferredCurrency)}
              </p>
            </div>
          </div>
        </div>

        {activeSubs.length === 0 ? (
          <p className="text-xs text-slate-500">Add active subscriptions to simulate savings.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {activeSubs.map((sub) => {
              const checked = selectedForCancel.includes(sub.id);
              return (
                <label
                  key={sub.id}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    checked
                      ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCancelSelect(sub.id)}
                      className="accent-emerald-600 shrink-0"
                    />
                    <ServiceIcon name={sub.subscriptionName} size="sm" />
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {sub.subscriptionName}
                    </span>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                    {formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(sub)), sub.currency)}/mo
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Actual Recorded Payment History */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
          Recorded Renewal Payment History
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Payments explicitly recorded when you click &ldquo;Mark as Renewed&rdquo; (actual historical spend).
        </p>

        {payments.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No renewal payments recorded yet. Mark any subscription as renewed after paying to log it here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Service</th>
                  <th className="py-2.5 pr-4 font-medium">Payment Date</th>
                  <th className="py-2.5 pr-4 font-medium">Previous Due</th>
                  <th className="py-2.5 pr-4 font-medium">Next Due</th>
                  <th className="py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-slate-100">
                      {p.subscriptionName}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {formatReadableShortDate(p.paymentDate)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-500">
                      {formatReadableShortDate(p.previousRenewalDate)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {formatReadableShortDate(p.nextRenewalDate)}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatCurrencyFromPaise(p.amountPaise, p.currency)}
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
