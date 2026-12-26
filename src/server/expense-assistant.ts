import { formatCurrencyFromPaise, formatReadableShortDate, rupeesToPaise } from '../shared/calculations.ts';
import { checkPurchaseAffordability, detectExpenseCategory } from '../shared/expense-calculations.ts';
import type { ExpenseDashboardSummary, ExpenseItem } from '../shared/types.ts';

function parseRupeeAmount(raw: string): number | null {
  const cleaned = raw.replace(/[₹$,\s]/g, '').replace(/^rs\.?/i, '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const p = rupeesToPaise(cleaned);
  return p >= 100 && p <= 1_000_000_000 ? p : null;
}

function fmt(paise: number, cur: string): string {
  return formatCurrencyFromPaise(paise, cur);
}

/**
 * 100% deterministic rule-based Expense Tracker Assistant.
 * Uses zero AI/LLM calls — every answer is computed live from the user's real PostgreSQL records.
 */
export function answerExpenseQuestion(
  rawQuestion: string,
  summary: ExpenseDashboardSummary,
  recentExpenses: ExpenseItem[],
): string {
  const q = rawQuestion.trim();
  const low = q.toLowerCase();
  const cur = summary.currency;

  // 1. Affordability / "Can I buy X for ₹Y?" / "Can I afford 1500 headphones?"
  const buyMatch =
    q.match(/(?:can i (?:buy|afford|spend)|should i buy|is it safe to buy|afford)\s+(?:₹|rs\.?|inr)?\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(.*)/i) ||
    q.match(/(?:can i (?:buy|afford)|should i buy)\s+(.+?)\s+(?:for|at|of|worth)?\s*(?:₹|rs\.?|inr)?\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/i);

  if (buyMatch) {
    let priceStr = buyMatch[1];
    let item = buyMatch[2] || 'Purchase';
    // Handle reversed pattern: "can i buy headphones for 1500"
    if (!parseRupeeAmount(priceStr) && parseRupeeAmount(buyMatch[2] || '')) {
      item = buyMatch[1];
      priceStr = buyMatch[2];
    }
    const pricePaise = parseRupeeAmount(priceStr);
    if (pricePaise) {
      const cleanItem = item.replace(/[?!.]+$/g, '').trim() || 'Item';
      const category = detectExpenseCategory(cleanItem);
      const res = checkPurchaseAffordability({
        item: cleanItem,
        pricePaise,
        category,
        summary,
      });
      const badge = res.status === 'GREEN' ? '[SAFE]' : res.status === 'YELLOW' ? '[CAUTION]' : '[OVER BUDGET]';
      return [
        `${badge} ${res.headline}`,
        `Item: ${res.item} (${fmt(res.pricePaise, cur)})`,
        category ? `Detected Category: ${category}` : '',
        '',
        `Remaining Budget: ${fmt(res.remainingBudgetPaise, cur)}`,
        `Reserved Bills & Subs: ${fmt(res.reservedPaymentsPaise, cur)}`,
        `Safe Available Amount: ${fmt(res.safeAvailablePaise, cur)}`,
        `Recommended Max Purchase: ${fmt(res.recommendedMaxPaise, cur)}`,
        '',
        res.explanation,
      ]
        .filter(Boolean)
        .join('\n');
    }
  }

  // 2. Today / Yesterday
  if (low.includes('yesterday')) {
    const diff = summary.todaySpendingPaise - summary.yesterdaySpendingPaise;
    return [
      'Yesterday vs Today Spending',
      '',
      `Yesterday: ${fmt(summary.yesterdaySpendingPaise, cur)}`,
      `Today: ${fmt(summary.todaySpendingPaise, cur)}`,
      `Safe Daily Limit: ${fmt(summary.safeDailyLimitPaise, cur)}/day`,
      diff > 0
        ? `Today is ${fmt(diff, cur)} higher than yesterday.`
        : diff < 0
          ? `Today is ${fmt(Math.abs(diff), cur)} lower than yesterday.`
          : 'Today matches yesterday exactly.',
    ].join('\n');
  }

  if (low.includes('today') && !low.includes('safe daily')) {
    const remainingToday = summary.safeDailyLimitPaise - summary.todaySpendingPaise;
    return [
      "Today's Spending Summary",
      '',
      `Spent Today: ${fmt(summary.todaySpendingPaise, cur)}`,
      `Yesterday: ${fmt(summary.yesterdaySpendingPaise, cur)}`,
      `Safe Daily Limit: ${fmt(summary.safeDailyLimitPaise, cur)}/day`,
      summary.monthlyBudgetPaise === 0
        ? 'Tip: Set a monthly budget in Budget Planner to unlock your Safe Daily Limit.'
        : remainingToday >= 0
          ? `You still have ${fmt(remainingToday, cur)} left within today's safe daily limit.`
          : `You are ${fmt(Math.abs(remainingToday), cur)} above today's safe daily limit.`,
    ].join('\n');
  }

  // 3. Weekly comparison / this week
  if (low.includes('week') || low.includes('compare')) {
    const delta = summary.weeklySpendingPaise - summary.previousWeeklySpendingPaise;
    const pct =
      summary.previousWeeklySpendingPaise > 0
        ? Math.round((Math.abs(delta) / summary.previousWeeklySpendingPaise) * 100)
        : 0;
    const monthDelta = summary.totalExpensesPaise - summary.previousPeriodExpensesPaise;
    return [
      'Spending Comparison (Period & Week)',
      '',
      `This Week: ${fmt(summary.weeklySpendingPaise, cur)}`,
      `Last Week: ${fmt(summary.previousWeeklySpendingPaise, cur)}`,
      delta === 0
        ? 'Weekly change: No change.'
        : `Weekly change: ${delta > 0 ? '+' : '-'}${fmt(Math.abs(delta), cur)}${pct > 0 ? ` (${pct}%)` : ''}`,
      '',
      `This Period: ${fmt(summary.totalExpensesPaise, cur)}`,
      `Previous Period: ${fmt(summary.previousPeriodExpensesPaise, cur)}`,
      `Period change: ${monthDelta >= 0 ? '+' : '-'}${fmt(Math.abs(monthDelta), cur)}`,
    ].join('\n');
  }

  // 4. Safe to Spend / Daily Limit / Shortfall
  if (
    low.includes('safe') ||
    low.includes('daily limit') ||
    low.includes('shortfall') ||
    low.includes('how much can i spend')
  ) {
    return [
      'Safe-to-Spend & Daily Limit',
      '',
      `Monthly Budget: ${summary.monthlyBudgetPaise > 0 ? fmt(summary.monthlyBudgetPaise, cur) : 'Not set'}`,
      `Total Spent: ${fmt(summary.totalExpensesPaise, cur)}`,
      `Remaining Budget: ${fmt(summary.remainingBudgetPaise, cur)}`,
      `Reserved Bills & Subs: ${fmt(summary.totalReservedPaise, cur)}`,
      '',
      summary.safeToSpendPaise < 0
        ? `Expected Shortfall: ${fmt(Math.abs(summary.safeToSpendPaise), cur)}\nYour upcoming reserved bills exceed your remaining budget.`
        : `Safe to Spend: ${fmt(summary.safeToSpendPaise, cur)}`,
      `Remaining Days (incl. today): ${summary.remainingDaysInclusive}`,
      `Safe Daily Limit: ${fmt(summary.safeDailyLimitPaise, cur)}/day`,
    ].join('\n');
  }

  // 5. Biggest / Largest / Most expensive
  if (
    low.includes('biggest') ||
    low.includes('largest') ||
    low.includes('highest') ||
    low.includes('most expensive') ||
    low.includes('top expense')
  ) {
    if (summary.largestExpenses.length === 0) {
      return 'No expenses recorded in this budget period yet. Add an expense to see your largest transactions.';
    }
    const lines = summary.largestExpenses.slice(0, 5).map(
      (e, i) => `${i + 1}. ${e.title} — ${fmt(e.amountPaise, cur)} (${e.category} · ${formatReadableShortDate(e.expenseDate)})`,
    );
    return ['Largest Expenses (Current Period)', '', ...lines].join('\n');
  }

  // 6. Payment method breakdown
  if (
    low.includes('payment') ||
    low.includes('upi') ||
    low.includes('cash') ||
    low.includes('card') ||
    low.includes('wallet')
  ) {
    if (summary.paymentBreakdown.length === 0) {
      return 'No expenses recorded yet to break down by payment method.';
    }
    const lines = summary.paymentBreakdown.map(
      (p) => `• ${p.paymentMethod}: ${fmt(p.amountPaise, cur)} (${p.count} txn)`,
    );
    return ['Spending by Payment Method', '', ...lines].join('\n');
  }

  // 7. Month-end prediction / forecast / overspending
  if (
    low.includes('predict') ||
    low.includes('forecast') ||
    low.includes('month end') ||
    low.includes('month-end') ||
    low.includes('overspend') ||
    low.includes('on track')
  ) {
    return [
      'Rule-Based Month-End Forecast',
      '',
      `Spent So Far: ${fmt(summary.totalExpensesPaise, cur)}`,
      `Avg Daily Variable Spend: ${fmt(summary.avgDailyVariablePaise, cur)}/day`,
      `Upcoming Reserved Bills: ${fmt(summary.totalReservedPaise, cur)}`,
      `Remaining Future Days: ${summary.futureDays}`,
      '',
      `Projected Month-End Total: ${fmt(summary.projectedMonthEndPaise, cur)}`,
      summary.projectedOverspendingPaise > 0
        ? `Projected Overspending: ${fmt(summary.projectedOverspendingPaise, cur)}\nKeep daily spending under ${fmt(summary.recommendedDailyToStayInBudgetPaise, cur)}/day to stay on budget.`
        : 'Status: On track to finish within your monthly budget.',
    ].join('\n');
  }

  // 8. Upcoming reserved bills & subscriptions
  if (low.includes('upcoming') || low.includes('reserved') || low.includes('bill') || low.includes('subscription')) {
    const subs = summary.upcomingSubscriptionItems.map(
      (s) => `• ${s.name} — ${fmt(s.amountPaise, cur)} (due ${formatReadableShortDate(s.dueDate)})`,
    );
    const recs = summary.upcomingRecurringItems.map(
      (r) => `• ${r.name} — ${fmt(r.amountPaise, cur)} (due ${formatReadableShortDate(r.dueDate)})`,
    );
    return [
      'Upcoming Reserved Payments (This Period)',
      '',
      `Total Reserved: ${fmt(summary.totalReservedPaise, cur)}`,
      ...(subs.length ? ['', 'Subscriptions:', ...subs] : []),
      ...(recs.length ? ['', 'Recurring Bills:', ...recs] : []),
      ...(!subs.length && !recs.length ? ['', 'No unpaid upcoming bills inside this budget period.'] : []),
    ].join('\n');
  }

  // 9. Savings / Income / Pocket Money / Goal
  if (low.includes('saving') || low.includes('goal') || low.includes('income') || low.includes('pocket')) {
    return [
      'Savings & Income Estimate',
      '',
      summary.totalIncomeOrPocketPaise !== null
        ? `Monthly Income / Pocket Money: ${fmt(summary.totalIncomeOrPocketPaise, cur)}`
        : 'Monthly Income / Pocket Money: Not set (optional)',
      `Monthly Budget: ${summary.monthlyBudgetPaise > 0 ? fmt(summary.monthlyBudgetPaise, cur) : 'Not set'}`,
      `Projected Month-End Spending: ${fmt(summary.projectedMonthEndPaise, cur)}`,
      `Estimated Savings: ${summary.estimatedSavingsPaise !== null ? fmt(summary.estimatedSavingsPaise, cur) : 'Set a budget first'}`,
      ...(summary.savingsGoalPaise ? [`Savings Goal: ${fmt(summary.savingsGoalPaise, cur)}`] : []),
    ].join('\n');
  }

  // 10. Specific category check or general category breakdown
  const matchedCategory = summary.categoryBreakdown.find((c) => {
    const cl = c.category.toLowerCase();
    const firstWord = cl.split(/[&\s]+/)[0];
    return low.includes(cl) || (firstWord.length >= 4 && low.includes(firstWord));
  });
  if (matchedCategory && !low.includes('all categor')) {
    return [
      `Category Report: ${matchedCategory.category}`,
      '',
      `Spent (Current Period): ${fmt(matchedCategory.spentPaise, cur)}`,
      matchedCategory.budgetPaise !== null
        ? `Category Budget: ${fmt(matchedCategory.budgetPaise, cur)} (${matchedCategory.percentUsed ?? 0}% used)\nRemaining: ${fmt(matchedCategory.remainingPaise ?? 0, cur)}`
        : 'Category Budget: Not set yet (configure in Budget Planner).',
    ].join('\n');
  }

  if (low.includes('category') || low.includes('categories') || low.includes('most on') || low.includes('where')) {
    const rows = summary.categoryBreakdown.filter((c) => c.spentPaise > 0 || c.budgetPaise !== null);
    if (rows.length === 0) {
      return 'No category spending recorded in this period yet.';
    }
    const lines = rows.slice(0, 8).map((c) => {
      if (c.budgetPaise !== null) {
        return `• ${c.category}: ${fmt(c.spentPaise, cur)} / ${fmt(c.budgetPaise, cur)} (${c.percentUsed ?? 0}%)`;
      }
      return `• ${c.category}: ${fmt(c.spentPaise, cur)}`;
    });
    return ['Category-wise Spending (Current Period)', '', ...lines].join('\n');
  }

  // 11. How to reduce / save / cut spending
  if (low.includes('reduce') || low.includes('cut') || low.includes('tip') || low.includes('advice') || low.includes('save')) {
    const topCats = summary.categoryBreakdown.filter((c) => c.spentPaise > 0).slice(0, 3);
    const lines = [
      'Actionable Rule-Based Saving Suggestions',
      '',
    ];
    if (summary.projectedOverspendingPaise > 0) {
      lines.push(
        `• Projected overspend: ${fmt(summary.projectedOverspendingPaise, cur)}. Cap daily spending at ${fmt(summary.recommendedDailyToStayInBudgetPaise, cur)}/day for the next ${summary.futureDays} days.`,
      );
    }
    if (topCats.length > 0) {
      const top = topCats[0];
      const save15 = Math.round(top.spentPaise * 0.15);
      lines.push(
        `• Highest category is ${top.category} (${fmt(top.spentPaise, cur)}). Trimming it by 15% frees up ${fmt(save15, cur)} this period.`,
      );
    }
    if (summary.shortfallPaise > 0) {
      lines.push(
        `• Upcoming reserved bills create a ${fmt(summary.shortfallPaise, cur)} shortfall. Pause low-priority subscriptions or increase your monthly budget buffer.`,
      );
    }
    if (lines.length === 2) {
      lines.push('• Your spending is within healthy limits! Keep logging daily expenses and review category caps weekly.');
    }
    return lines.join('\n');
  }

  // 12. General budget / status / overview / fallback
  const topCat = summary.categoryBreakdown.find((c) => c.spentPaise > 0);
  return [
    'Expense Tracker Live Snapshot',
    '',
    `Budget Period: ${summary.periodKey || 'Current Month'} (${summary.remainingDaysInclusive} day(s) left)`,
    `Monthly Budget: ${summary.monthlyBudgetPaise > 0 ? fmt(summary.monthlyBudgetPaise, cur) : 'Not set'}`,
    `Total Spent: ${fmt(summary.totalExpensesPaise, cur)} (${summary.percentBudgetUsed}%)`,
    `Remaining Budget: ${fmt(summary.remainingBudgetPaise, cur)}`,
    `Upcoming Reserved: ${fmt(summary.totalReservedPaise, cur)}`,
    summary.safeToSpendPaise < 0
      ? `Expected Shortfall: ${fmt(Math.abs(summary.safeToSpendPaise), cur)}`
      : `Safe to Spend: ${fmt(summary.safeToSpendPaise, cur)}`,
    `Safe Daily Limit: ${fmt(summary.safeDailyLimitPaise, cur)}/day`,
    ...(topCat ? [`Top Category: ${topCat.category} (${fmt(topCat.spentPaise, cur)})`] : []),
    `Recent Transactions Recorded: ${recentExpenses.length}`,
    '',
    'Try asking: "Can I buy 1500 headphones?", "Predict my month-end spending", "What are my biggest expenses?", or "Show my payment breakdown".',
  ].join('\n');
}
