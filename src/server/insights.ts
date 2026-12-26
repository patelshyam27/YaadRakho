import {
  addDaysToDateOnly,
  calculateDashboardSummary,
  DEFAULT_TIMEZONE,
  diffDaysDateOnly,
  formatCurrencyFromPaise,
  formatReadableShortDate,
  getMonthlyEquivalentPaise,
  getTodayInTimezone,
} from '../shared/calculations.ts';
import type { PaymentHistoryItem, SubscriptionItem } from '../shared/types.ts';

export interface SmartInsightCard {
  title: string;
  detail: string;
  type: 'spend' | 'category' | 'overlap' | 'savings';
}

export function buildDeterministicQuickInsights(params: {
  subscriptions: SubscriptionItem[];
  timezone: string;
  currency: string;
}): SmartInsightCard[] {
  const { subscriptions, timezone, currency } = params;
  const active = subscriptions.filter((s) => s.status === 'active' && s.currency === currency);
  const summary = calculateDashboardSummary(subscriptions, timezone || DEFAULT_TIMEZONE, currency);

  if (active.length === 0) {
    return [
      {
        title: 'Add subscriptions to unlock insights',
        detail:
          'Once you track active subscriptions, YaadRakho calculates category share, overlapping tools, and annual savings automatically.',
        type: 'spend',
      },
    ];
  }

  const insights: SmartInsightCard[] = [];

  const catTotals: Record<string, { paise: number; count: number; names: string[] }> = {};
  for (const sub of active) {
    const entry = catTotals[sub.category] ?? { paise: 0, count: 0, names: [] };
    entry.paise += getMonthlyEquivalentPaise(sub);
    entry.count += 1;
    entry.names.push(sub.subscriptionName);
    catTotals[sub.category] = entry;
  }

  const topCat = Object.entries(catTotals).sort((a, b) => b[1].paise - a[1].paise)[0];
  if (topCat && summary.totalMonthlyBurnPaise > 0) {
    const pct = Math.round((topCat[1].paise / summary.totalMonthlyBurnPaise) * 100);
    insights.push({
      title: `${topCat[0]} leads your spending`,
      detail: `You spend ${formatCurrencyFromPaise(Math.round(topCat[1].paise), currency, true)}/month on ${topCat[0]} (${pct}% of your total monthly burn).`,
      type: 'category',
    });
  }

  const duplicateCats = Object.entries(catTotals).filter(([, v]) => v.count >= 2);
  if (duplicateCats.length > 0) {
    const [cat, info] = duplicateCats.sort((a, b) => b[1].count - a[1].count)[0];
    insights.push({
      title: `${info.count} active ${cat.toLowerCase()} plans`,
      detail: `You are subscribed to ${info.names.join(', ')}. Reviewing overlapping plans could cut recurring waste.`,
      type: 'overlap',
    });
  }

  const topSub = [...active].sort((a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a))[0];
  if (topSub) {
    const yearlySavings = Math.round(getMonthlyEquivalentPaise(topSub) * 12);
    insights.push({
      title: `Highest cost: ${topSub.subscriptionName}`,
      detail: `At ${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(topSub)), currency, true)}/month equivalent, cancelling ${topSub.subscriptionName} would save ${formatCurrencyFromPaise(yearlySavings, currency)} annually.`,
      type: 'savings',
    });
  }

  return insights;
}

/**
 * Rule-based static Smart Assistant grounded 100% in verified database records.
 * Runs instantaneously with zero external API keys.
 */
export function answerWithDeterministicAssistant(params: {
  question: string;
  fullName: string;
  subscriptions: SubscriptionItem[];
  payments: PaymentHistoryItem[];
  timezone: string;
  currency: string;
}): { answer: string } {
  const { question, subscriptions, payments, timezone, currency } = params;
  const q = question.trim().toLowerCase();
  const active = subscriptions.filter((s) => s.status === 'active' && s.currency === currency);
  const paused = subscriptions.filter((s) => s.status === 'paused' && s.currency === currency);
  const summary = calculateDashboardSummary(subscriptions, timezone || DEFAULT_TIMEZONE, currency);
  const today = getTodayInTimezone(timezone || DEFAULT_TIMEZONE);

  if (subscriptions.length === 0) {
    return {
      answer:
        'You do not have any subscriptions tracked yet. Add a subscription or load sample data from the Dashboard to see instant spending answers.',
    };
  }

  // 1. Check cancellation savings for specific named subscriptions
  const matchedSubs = active.filter((s) => q.includes(s.subscriptionName.toLowerCase()));
  if (
    matchedSubs.length > 0 &&
    (q.includes('save') || q.includes('cancel') || q.includes('drop') || q.includes('remove') || q.includes('stop'))
  ) {
    const monthlySaved = matchedSubs.reduce((acc, s) => acc + getMonthlyEquivalentPaise(s), 0);
    const yearlySaved = monthlySaved * 12;
    const names = matchedSubs.map((s) => s.subscriptionName).join(' and ');
    const breakdown = matchedSubs.map(
      (s) =>
        `• ${s.subscriptionName}: ${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(s)), currency, true)}/mo eq. (${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(s) * 12), currency)}/yr)`,
    );
    return {
      answer: [
        `If you cancel ${names}:`,
        '',
        ...breakdown,
        '',
        `Estimated Monthly Savings: ${formatCurrencyFromPaise(Math.round(monthlySaved), currency, true)}`,
        `Estimated Yearly Savings: ${formatCurrencyFromPaise(Math.round(yearlySaved), currency)}`,
      ].join('\n'),
    };
  }

  // 2. Top two savings simulation
  if (q.includes('top two') || q.includes('top 2') || (q.includes('save') && q.includes('cancelling'))) {
    const topTwo = [...active]
      .sort((a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a))
      .slice(0, 2);
    if (topTwo.length === 0) {
      return { answer: 'No active subscriptions found to calculate cancellation savings.' };
    }
    const monthlySaved = topTwo.reduce((acc, s) => acc + getMonthlyEquivalentPaise(s), 0);
    const lines = topTwo.map(
      (s) =>
        `• ${s.subscriptionName}: ${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(s)), currency, true)}/mo eq.`,
    );
    return {
      answer: [
        'Cancelling your two highest-cost active subscriptions:',
        '',
        ...lines,
        '',
        `Monthly Savings: ${formatCurrencyFromPaise(Math.round(monthlySaved), currency, true)}`,
        `Yearly Savings: ${formatCurrencyFromPaise(Math.round(monthlySaved * 12), currency)}`,
      ].join('\n'),
    };
  }

  // 3. Specific single subscription lookup
  if (matchedSubs.length === 1 && !q.includes('reduce') && !q.includes('upcoming')) {
    const s = matchedSubs[0];
    const days = diffDaysDateOnly(s.nextRenewalDate, today);
    const monthlyEq = Math.round(getMonthlyEquivalentPaise(s));
    return {
      answer: [
        `${s.subscriptionName} Details`,
        '',
        `• Price: ${formatCurrencyFromPaise(s.amountPaise, currency)} (${s.billingCycle})`,
        `• Monthly Equivalent: ${formatCurrencyFromPaise(monthlyEq, currency, true)}/mo`,
        `• Category: ${s.category}`,
        `• Next Renewal: ${formatReadableShortDate(s.nextRenewalDate)} (${days === 0 ? 'due today' : days < 0 ? `${Math.abs(days)}d overdue` : `in ${days} days`})`,
        `• Auto-Renewal: ${s.autoRenewal ? 'Enabled' : 'Disabled'}`,
        `• Payment Method: ${s.paymentMethod || 'Unspecified'}`,
      ].join('\n'),
    };
  }

  // 4. Upcoming / next week / today / tomorrow
  if (
    q.includes('next week') ||
    q.includes('upcoming') ||
    q.includes('soon') ||
    q.includes('due') ||
    q.includes('renew') ||
    q.includes('7 day') ||
    q.includes('today') ||
    q.includes('tomorrow')
  ) {
    const maxDays = q.includes('today') ? 0 : q.includes('tomorrow') ? 1 : q.includes('30') ? 30 : 7;
    const dueList = active
      .map((s) => ({ s, days: diffDaysDateOnly(s.nextRenewalDate, today) }))
      .filter((x) => x.days >= 0 && x.days <= maxDays)
      .sort((a, b) => a.days - b.days);

    if (dueList.length === 0) {
      return {
        answer: `You have no active subscriptions renewing within the next ${maxDays === 0 ? 'day (today)' : `${maxDays} days`}.`,
      };
    }

    const total = dueList.reduce((acc, x) => acc + x.s.amountPaise, 0);
    const lines = dueList.map(
      (x) =>
        `• ${x.s.subscriptionName}: ${formatCurrencyFromPaise(x.s.amountPaise, currency)} — ${
          x.days === 0 ? 'Due today' : x.days === 1 ? 'Tomorrow' : `In ${x.days} days`
        } (${formatReadableShortDate(x.s.nextRenewalDate)})`,
    );

    return {
      answer: [
        `Upcoming Renewals (${maxDays === 0 ? 'Today' : `Next ${maxDays} Days`}):`,
        '',
        ...lines,
        '',
        `Total Actual Payable: ${formatCurrencyFromPaise(total, currency)}`,
      ].join('\n'),
    };
  }

  // 5. Next month forecast
  if (q.includes('next month') || q.includes('forecast')) {
    const now = new Date();
    const nextMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const targetMonth = nextMonthDate.getUTCMonth() + 1;
    const monthName = new Intl.DateTimeFormat('en-IN', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(nextMonthDate);

    const monthlyDue = active.filter((s) => s.billingCycle === 'monthly');
    const yearlyDue = active.filter((s) => {
      if (s.billingCycle !== 'yearly') return false;
      const [, m] = s.nextRenewalDate.split('-').map(Number);
      return m === targetMonth;
    });

    const total = [...monthlyDue, ...yearlyDue].reduce((acc, s) => acc + s.amountPaise, 0);
    const lines = [...monthlyDue, ...yearlyDue].map(
      (s) => `• ${s.subscriptionName}: ${formatCurrencyFromPaise(s.amountPaise, currency)} (${s.billingCycle})`,
    );

    return {
      answer: [
        `Estimated Charges for ${monthName}:`,
        '',
        ...(lines.length ? lines : ['• No active charges scheduled.']),
        '',
        `Estimated Total Payable: ${formatCurrencyFromPaise(total, currency)}`,
        '(Forecast based on active billing cycles; excludes paused subscriptions.)',
      ].join('\n'),
    };
  }

  // 6. Most expensive / highest / cheapest
  if (q.includes('expensive') || q.includes('highest') || q.includes('costliest') || q.includes('biggest')) {
    const sorted = [...active].sort(
      (a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a),
    );
    if (sorted.length === 0) {
      return { answer: 'You have no active subscriptions right now.' };
    }
    const top = sorted.slice(0, 3).map(
      (s, i) =>
        `${i + 1}. ${s.subscriptionName} — ${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(s)), currency, true)}/mo eq. (${formatCurrencyFromPaise(s.amountPaise, currency)}/${s.billingCycle})`,
    );
    return {
      answer: ['Your most expensive active subscriptions:', '', ...top].join('\n'),
    };
  }

  if (q.includes('cheapest') || q.includes('lowest')) {
    const sorted = [...active].sort(
      (a, b) => getMonthlyEquivalentPaise(a) - getMonthlyEquivalentPaise(b),
    );
    if (sorted.length === 0) {
      return { answer: 'You have no active subscriptions right now.' };
    }
    const low = sorted.slice(0, 3).map(
      (s, i) =>
        `${i + 1}. ${s.subscriptionName} — ${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(s)), currency, true)}/mo eq.`,
    );
    return {
      answer: ['Your lowest-cost active subscriptions:', '', ...low].join('\n'),
    };
  }

  // 7. How to reduce expenses / optimize / save money
  if (q.includes('reduce') || q.includes('cut') || q.includes('optimize') || q.includes('waste') || q.includes('lower')) {
    const catMap = new Map<string, SubscriptionItem[]>();
    for (const s of active) {
      const list = catMap.get(s.category) ?? [];
      list.push(s);
      catMap.set(s.category, list);
    }

    const suggestions: string[] = [];
    const overlaps = Array.from(catMap.entries()).filter(([, list]) => list.length >= 2);
    for (const [cat, list] of overlaps) {
      const sorted = [...list].sort((a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a));
      const cheapestSave = Math.round(getMonthlyEquivalentPaise(sorted[sorted.length - 1]) * 12);
      suggestions.push(
        `• Overlapping ${cat} plans (${list.map((s) => s.subscriptionName).join(', ')}): removing one could save up to ${formatCurrencyFromPaise(cheapestSave, currency)}/year.`,
      );
    }

    const topSub = [...active].sort((a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a))[0];
    if (topSub) {
      suggestions.push(
        `• Review your largest plan, ${topSub.subscriptionName} (${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(topSub) * 12), currency)}/year estimated).`,
      );
    }

    const autoCount = active.filter((s) => s.autoRenewal).length;
    if (autoCount > 0) {
      suggestions.push(
        `• ${autoCount} active plan${autoCount === 1 ? ' has' : 's have'} auto-renewal enabled. Make sure your Telegram reminders are on before charges hit.`,
      );
    }

    return {
      answer: [
        'Ways to reduce your recurring subscription spend:',
        '',
        ...(suggestions.length ? suggestions : ['• Your current subscriptions have no category overlaps.']),
      ].join('\n'),
    };
  }

  // 8. Category breakdown
  if (q.includes('category') || q.includes('breakdown') || q.includes('where')) {
    const catTotals = new Map<string, number>();
    for (const s of active) {
      catTotals.set(s.category, (catTotals.get(s.category) ?? 0) + getMonthlyEquivalentPaise(s));
    }
    const lines = Array.from(catTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([cat, paise]) => {
        const pct =
          summary.totalMonthlyBurnPaise > 0
            ? ((paise / summary.totalMonthlyBurnPaise) * 100).toFixed(1)
            : '0.0';
        return `• ${cat}: ${formatCurrencyFromPaise(Math.round(paise), currency, true)}/mo (${pct}%)`;
      });

    return {
      answer: ['Monthly equivalent spending by category:', '', ...(lines.length ? lines : ['• None'])].join('\n'),
    };
  }

  // 9. Paused subscriptions
  if (q.includes('paused') || q.includes('inactive')) {
    if (paused.length === 0) {
      return { answer: 'You have no paused subscriptions.' };
    }
    const lines = paused.map(
      (s) => `• ${s.subscriptionName} — ${formatCurrencyFromPaise(s.amountPaise, currency)}/${s.billingCycle}`,
    );
    return {
      answer: [
        `Paused Subscriptions (${paused.length}, excluded from monthly burn):`,
        '',
        ...lines,
        '',
        'Reminder: pausing inside YaadRakho stops alerts only and does not cancel provider billing.',
      ].join('\n'),
    };
  }

  // 10. Recorded payment history
  if (q.includes('history') || q.includes('paid') || q.includes('recorded')) {
    const recordedTotal = payments
      .filter((p) => p.currency === currency)
      .reduce((acc, p) => acc + p.amountPaise, 0);
    return {
      answer: [
        `Recorded Past Payments: ${formatCurrencyFromPaise(recordedTotal, currency)} across ${payments.length} confirmed renewal${payments.length === 1 ? '' : 's'}.`,
        `Estimated Future Monthly Burn: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, currency, true)}`,
      ].join('\n'),
    };
  }

  // Default: complete deterministic summary
  const next7 = addDaysToDateOnly(today, 7);
  return {
    answer: [
      'Here is your current subscription summary:',
      '',
      `• Total Monthly Burn (active eq.): ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, currency, true)}`,
      `• Estimated Yearly Expenses: ${formatCurrencyFromPaise(summary.totalYearlyExpensesPaise, currency)}`,
      `• Active Subscriptions: ${summary.activeCount} (${summary.pausedCount} paused)`,
      `• Upcoming Payments (through ${formatReadableShortDate(next7)}): ${formatCurrencyFromPaise(summary.upcoming7DaysTotalPaise, currency)} (${summary.upcoming7DaysCount} due)`,
      '',
      'Try asking: "Which subscription is the most expensive?", "What renews next week?", "Show my category breakdown", or "How much can I save by cancelling Netflix?"',
    ].join('\n'),
  };
}
