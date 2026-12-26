import {
  addDaysToDateOnly,
  DEFAULT_TIMEZONE,
  daysInMonth,
  diffDaysDateOnly,
  formatCurrencyFromPaise,
  formatDateOnly,
  getMonthlyEquivalentPaise,
  getTodayInTimezone,
  parseDateOnly,
} from './calculations.ts';
import {
  EXPENSE_CATEGORY_COLORS,
  type AffordabilityResult,
  type BudgetConfig,
  type BudgetHealthLevel,
  type CategoryBudgetItem,
  type CategorySpendingBreakdown,
  type ExpenseDashboardSummary,
  type ExpenseItem,
  type ExpensePaymentMethod,
  type ParsedQuickExpense,
  type RecurringExpenseItem,
  type SubscriptionItem,
} from './types.ts';

export interface BudgetPeriodBounds {
  periodStart: string;
  periodEnd: string;
  periodKey: string;
  previousPeriodStart: string;
  previousPeriodEnd: string;
  elapsedDays: number;
  remainingDaysInclusive: number;
  futureDays: number;
  totalDays: number;
}

export function getBudgetPeriodBounds(
  resetDay = 1,
  timezone = DEFAULT_TIMEZONE,
  now = new Date(),
): BudgetPeriodBounds {
  const safeReset = Math.min(28, Math.max(1, Math.round(resetDay || 1)));
  const today = getTodayInTimezone(timezone, now);
  const { year, month, day } = parseDateOnly(today);

  let startYear = year;
  let startMonth = month;
  if (day < safeReset) {
    startMonth -= 1;
    if (startMonth < 1) {
      startMonth = 12;
      startYear -= 1;
    }
  }

  const periodStart = formatDateOnly(
    startYear,
    startMonth,
    Math.min(safeReset, daysInMonth(startYear, startMonth)),
  );

  let endYear = startYear;
  let endMonth = startMonth + 1;
  if (endMonth > 12) {
    endMonth = 1;
    endYear += 1;
  }
  const nextPeriodStart = formatDateOnly(
    endYear,
    endMonth,
    Math.min(safeReset, daysInMonth(endYear, endMonth)),
  );
  const periodEnd = addDaysToDateOnly(nextPeriodStart, -1);

  let prevYear = startYear;
  let prevMonth = startMonth - 1;
  if (prevMonth < 1) {
    prevMonth = 12;
    prevYear -= 1;
  }
  const previousPeriodStart = formatDateOnly(
    prevYear,
    prevMonth,
    Math.min(safeReset, daysInMonth(prevYear, prevMonth)),
  );
  const previousPeriodEnd = addDaysToDateOnly(periodStart, -1);

  const totalDays = Math.max(1, diffDaysDateOnly(periodEnd, periodStart) + 1);
  const elapsedDays = Math.max(1, Math.min(totalDays, diffDaysDateOnly(today, periodStart) + 1));
  const remainingDaysInclusive = Math.max(1, diffDaysDateOnly(periodEnd, today) + 1);
  const futureDays = Math.max(0, diffDaysDateOnly(periodEnd, today));

  return {
    periodStart,
    periodEnd,
    periodKey: `${periodStart}_${periodEnd}`,
    previousPeriodStart,
    previousPeriodEnd,
    elapsedDays,
    remainingDaysInclusive,
    futureDays,
    totalDays,
  };
}

export function getBudgetHealthFromPercent(
  percentUsed: number,
  monthlyBudgetPaise: number,
): { level: BudgetHealthLevel; label: string } {
  if (monthlyBudgetPaise <= 0) {
    return { level: 'unconfigured', label: 'Budget Not Set' };
  }
  if (percentUsed > 100) {
    return { level: 'overspending', label: 'Overspending' };
  }
  if (percentUsed >= 100) {
    return { level: 'reached', label: 'Budget Reached' };
  }
  if (percentUsed >= 90) {
    return { level: 'high_risk', label: 'High Risk' };
  }
  if (percentUsed >= 80) {
    return { level: 'warning', label: 'Warning' };
  }
  if (percentUsed >= 70) {
    return { level: 'caution', label: 'Caution' };
  }
  return { level: 'healthy', label: 'Healthy' };
}

export function getExpenseCategoryColor(category: string, customMap?: Map<string, string>): string {
  if (customMap?.has(category)) return customMap.get(category)!;
  if (EXPENSE_CATEGORY_COLORS[category]) return EXPENSE_CATEGORY_COLORS[category];
  const palette = ['#2563EB', '#0D9488', '#7C3AED', '#EA580C', '#0284C7', '#16A34A', '#4F46E5'];
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = (hash * 31 + category.charCodeAt(i)) % palette.length;
  }
  return palette[Math.abs(hash) % palette.length];
}

export function getCurrentWeekRange(timezone = DEFAULT_TIMEZONE, now = new Date()): {
  start: string;
  end: string;
  prevStart: string;
  prevEnd: string;
} {
  const today = getTodayInTimezone(timezone, now);
  const { year, month, day } = parseDateOnly(today);
  const dt = new Date(Date.UTC(year, month - 1, day));
  const dow = dt.getUTCDay(); // 0=Sun..6=Sat
  const offsetFromMonday = dow === 0 ? 6 : dow - 1;
  const start = addDaysToDateOnly(today, -offsetFromMonday);
  const end = addDaysToDateOnly(start, 6);
  const prevStart = addDaysToDateOnly(start, -7);
  const prevEnd = addDaysToDateOnly(start, -1);
  return { start, end, prevStart, prevEnd };
}

export function advanceRecurringExpenseDate(
  dateStr: string,
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly',
): string {
  if (frequency === 'daily') return addDaysToDateOnly(dateStr, 1);
  if (frequency === 'weekly') return addDaysToDateOnly(dateStr, 7);
  const { year, month, day } = parseDateOnly(dateStr);
  if (frequency === 'monthly') {
    let nm = month + 1;
    let ny = year;
    if (nm > 12) {
      nm = 1;
      ny += 1;
    }
    return formatDateOnly(ny, nm, Math.min(day, daysInMonth(ny, nm)));
  }
  const ny = year + 1;
  return formatDateOnly(ny, month, Math.min(day, daysInMonth(ny, month)));
}

/**
 * Deterministic Safe-to-Spend, Category Budgets, Predictions & Dashboard Metrics.
 * Strictly zero AI/ML — pure integer paise arithmetic and rule-based formulas.
 */
export function calculateExpenseDashboardSummary(params: {
  expenses: ExpenseItem[];
  subscriptions: SubscriptionItem[];
  recurringExpenses: RecurringExpenseItem[];
  budget: BudgetConfig | null;
  categoryBudgets: CategoryBudgetItem[];
  customCategoryColors?: Map<string, string>;
  timezone?: string;
  now?: Date;
}): ExpenseDashboardSummary {
  const {
    expenses,
    subscriptions,
    recurringExpenses,
    budget,
    categoryBudgets,
    customCategoryColors,
    now = new Date(),
  } = params;
  const timezone = budget?.timezone || params.timezone || DEFAULT_TIMEZONE;
  const currency = budget?.currency || 'INR';
  const today = getTodayInTimezone(timezone, now);
  const yesterday = addDaysToDateOnly(today, -1);
  const bounds = getBudgetPeriodBounds(budget?.budgetResetDay ?? 1, timezone, now);
  const weekRange = getCurrentWeekRange(timezone, now);

  const inCurrentPeriod = expenses.filter(
    (e) => e.expenseDate >= bounds.periodStart && e.expenseDate <= bounds.periodEnd,
  );
  const inPrevPeriod = expenses.filter(
    (e) => e.expenseDate >= bounds.previousPeriodStart && e.expenseDate <= bounds.previousPeriodEnd,
  );

  let totalExpensesPaise = 0;
  let variableExpensesPaise = 0;
  let fixedAndSubExpensesPaise = 0;
  let todaySpendingPaise = 0;
  let yesterdaySpendingPaise = 0;
  let weeklySpendingPaise = 0;
  let previousWeeklySpendingPaise = 0;
  let previousPeriodExpensesPaise = 0;

  const catSpend = new Map<string, number>();
  const paymentMap = new Map<string, { amountPaise: number; count: number }>();
  const dailyMap = new Map<string, number>();

  for (const e of expenses) {
    if (e.expenseDate === today) todaySpendingPaise += e.amountPaise;
    if (e.expenseDate === yesterday) yesterdaySpendingPaise += e.amountPaise;
    if (e.expenseDate >= weekRange.start && e.expenseDate <= weekRange.end) {
      weeklySpendingPaise += e.amountPaise;
    }
    if (e.expenseDate >= weekRange.prevStart && e.expenseDate <= weekRange.prevEnd) {
      previousWeeklySpendingPaise += e.amountPaise;
    }
  }

  for (const e of inPrevPeriod) {
    previousPeriodExpensesPaise += e.amountPaise;
  }

  for (const e of inCurrentPeriod) {
    totalExpensesPaise += e.amountPaise;
    if (e.expenseType === 'variable') {
      variableExpensesPaise += e.amountPaise;
    } else {
      fixedAndSubExpensesPaise += e.amountPaise;
    }
    catSpend.set(e.category, (catSpend.get(e.category) ?? 0) + e.amountPaise);
    const pmPrev = paymentMap.get(e.paymentMethod) ?? { amountPaise: 0, count: 0 };
    paymentMap.set(e.paymentMethod, {
      amountPaise: pmPrev.amountPaise + e.amountPaise,
      count: pmPrev.count + 1,
    });
    dailyMap.set(e.expenseDate, (dailyMap.get(e.expenseDate) ?? 0) + e.amountPaise);
  }

  // Monthly subscription burn (informational only — NEVER counted as actual paid expense!)
  const activeSubs = subscriptions.filter((s) => s.status === 'active' && s.currency === currency);
  const monthlySubscriptionBurnPaise = Math.round(
    activeSubs.reduce((acc, s) => acc + getMonthlyEquivalentPaise(s), 0),
  );

  // Paid subscription renewal occurrence IDs to avoid double-reserving a paid renewal
  const paidSubOccurrenceIds = new Set(
    expenses.filter((e) => e.renewalOccurrenceId).map((e) => e.renewalOccurrenceId!),
  );

  // Upcoming unpaid subscriptions whose nextRenewalDate falls within [today, periodEnd]
  // (full payment reserved for annual plans falling in this period)
  const upcomingSubscriptionItems: ExpenseDashboardSummary['upcomingSubscriptionItems'] = [];
  let upcomingSubscriptionsInPeriodPaise = 0;
  for (const s of activeSubs) {
    const occId = `${s.id}:${s.nextRenewalDate}`;
    if (paidSubOccurrenceIds.has(occId)) continue;
    if (s.nextRenewalDate >= today && s.nextRenewalDate <= bounds.periodEnd) {
      upcomingSubscriptionsInPeriodPaise += s.amountPaise;
      upcomingSubscriptionItems.push({
        id: s.id,
        name: s.subscriptionName,
        amountPaise: s.amountPaise,
        dueDate: s.nextRenewalDate,
      });
    }
  }
  upcomingSubscriptionItems.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  // Upcoming unpaid active recurring bills within [today, periodEnd]
  const activeRecurring = recurringExpenses.filter((r) => r.status === 'active');
  const upcomingRecurringItems: ExpenseDashboardSummary['upcomingRecurringItems'] = [];
  let reservedRecurringBillsPaise = 0;
  for (const r of activeRecurring) {
    if (r.nextDueDate >= today && r.nextDueDate <= bounds.periodEnd) {
      reservedRecurringBillsPaise += r.amountPaise;
      upcomingRecurringItems.push({
        id: r.id,
        name: r.title,
        amountPaise: r.amountPaise,
        dueDate: r.nextDueDate,
        category: r.category,
      });
    }
  }
  upcomingRecurringItems.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const monthlyBudgetPaise = budget?.monthlyBudgetPaise ?? 0;
  const remainingBudgetPaise = monthlyBudgetPaise - totalExpensesPaise;
  const totalReservedPaise = upcomingSubscriptionsInPeriodPaise + reservedRecurringBillsPaise;
  const safeToSpendPaise = remainingBudgetPaise - totalReservedPaise;
  const shortfallPaise = safeToSpendPaise < 0 ? Math.abs(safeToSpendPaise) : 0;
  const safeDailyLimitPaise = Math.max(0, Math.round(safeToSpendPaise / bounds.remainingDaysInclusive));

  // Rule-based prediction (strictly excludes fixed/subscription bills from variable daily average)
  const distinctDays = new Set(
    inCurrentPeriod.filter((e) => e.expenseType === 'variable').map((e) => e.expenseDate),
  ).size;
  const hasEnoughHistoryForPrediction = inCurrentPeriod.length >= 2 || bounds.elapsedDays >= 2;
  const avgDailyVariablePaise = Math.round(variableExpensesPaise / bounds.elapsedDays);
  const projectedMonthEndPaise =
    totalExpensesPaise +
    avgDailyVariablePaise * bounds.futureDays +
    reservedRecurringBillsPaise +
    upcomingSubscriptionsInPeriodPaise;
  const projectedOverspendingPaise =
    monthlyBudgetPaise > 0 && projectedMonthEndPaise > monthlyBudgetPaise
      ? projectedMonthEndPaise - monthlyBudgetPaise
      : 0;
  const recommendedDailyToStayInBudgetPaise =
    bounds.futureDays > 0
      ? Math.max(0, Math.round(safeToSpendPaise / bounds.futureDays))
      : Math.max(0, safeToSpendPaise);

  // Income / Pocket Money & Estimated Savings
  const hasIncome = budget?.monthlyIncomePaise !== null && budget?.monthlyIncomePaise !== undefined;
  const hasPocket = budget?.pocketMoneyPaise !== null && budget?.pocketMoneyPaise !== undefined;
  const totalIncomeOrPocketPaise =
    hasIncome || hasPocket
      ? (budget?.monthlyIncomePaise ?? 0) + (budget?.pocketMoneyPaise ?? 0)
      : null;

  const estimatedSavingsPaise =
    totalIncomeOrPocketPaise !== null
      ? totalIncomeOrPocketPaise - projectedMonthEndPaise
      : monthlyBudgetPaise > 0
        ? monthlyBudgetPaise - projectedMonthEndPaise
        : null;

  const percentBudgetUsed =
    monthlyBudgetPaise > 0 ? Math.round((totalExpensesPaise / monthlyBudgetPaise) * 1000) / 10 : 0;
  const health = getBudgetHealthFromPercent(percentBudgetUsed, monthlyBudgetPaise);

  // Category breakdown merged with configured category budgets
  const allCats = new Set<string>([
    ...catSpend.keys(),
    ...categoryBudgets.map((cb) => cb.category),
  ]);
  const cbMap = new Map(categoryBudgets.map((cb) => [cb.category, cb]));
  const categoryBreakdown: CategorySpendingBreakdown[] = Array.from(allCats)
    .map((category) => {
      const spentPaise = catSpend.get(category) ?? 0;
      const cb = cbMap.get(category);
      const budgetPaise = cb ? cb.amountPaise : null;
      const remainingPaise = budgetPaise !== null ? budgetPaise - spentPaise : null;
      const percentUsed =
        budgetPaise !== null && budgetPaise > 0
          ? Math.round((spentPaise / budgetPaise) * 1000) / 10
          : null;
      const status: BudgetHealthLevel =
        budgetPaise !== null && budgetPaise > 0
          ? getBudgetHealthFromPercent(percentUsed ?? 0, budgetPaise).level
          : 'healthy';
      return {
        category,
        spentPaise,
        budgetPaise,
        remainingPaise,
        percentUsed,
        status,
        color: getExpenseCategoryColor(category, customCategoryColors),
      };
    })
    .sort((a, b) => b.spentPaise - a.spentPaise || (b.budgetPaise ?? 0) - (a.budgetPaise ?? 0));

  const paymentBreakdown = Array.from(paymentMap.entries())
    .map(([paymentMethod, v]) => ({ paymentMethod, ...v }))
    .sort((a, b) => b.amountPaise - a.amountPaise);

  // Last 14 days spending graph series
  const dailySeries: ExpenseDashboardSummary['dailySeries'] = [];
  for (let offset = 13; offset >= 0; offset--) {
    const d = addDaysToDateOnly(today, -offset);
    const { month, day } = parseDateOnly(d);
    const label = `${day}/${month}`;
    dailySeries.push({
      date: d,
      label,
      amountPaise: dailyMap.get(d) ?? 0,
      isToday: d === today,
    });
  }

  const largestExpenses = [...inCurrentPeriod]
    .sort((a, b) => b.amountPaise - a.amountPaise)
    .slice(0, 5);

  // Rule-based dashboard warnings
  const warnings: ExpenseDashboardSummary['warnings'] = [];
  if (monthlyBudgetPaise <= 0) {
    warnings.push({
      level: 'info',
      title: 'Set your monthly budget',
      detail: 'Configure a monthly budget in Budget Planner to unlock Safe-to-Spend limits and Telegram alerts.',
    });
  } else {
    if (percentBudgetUsed > 100) {
      warnings.push({
        level: 'critical',
        title: `Over budget (${percentBudgetUsed}%)`,
        detail: `You have exceeded your monthly budget by ${formatCurrencyFromPaise(totalExpensesPaise - monthlyBudgetPaise, currency)}.`,
      });
    } else if (percentBudgetUsed >= 90) {
      warnings.push({
        level: 'critical',
        title: `High risk: ${percentBudgetUsed}% of budget used`,
        detail: `Only ${formatCurrencyFromPaise(Math.max(0, remainingBudgetPaise), currency)} remains in your budget period.`,
      });
    } else if (percentBudgetUsed >= 80) {
      warnings.push({
        level: 'warning',
        title: `Budget warning: ${percentBudgetUsed}% used`,
        detail: 'Review discretionary purchases before making more payments this period.',
      });
    } else if (percentBudgetUsed >= 70) {
      warnings.push({
        level: 'caution',
        title: `Caution: ${percentBudgetUsed}% of monthly budget used`,
        detail: `Safe daily spending limit is ${formatCurrencyFromPaise(safeDailyLimitPaise, currency)}/day.`,
      });
    }

    if (shortfallPaise > 0) {
      warnings.push({
        level: 'critical',
        title: `Upcoming payment shortfall: ${formatCurrencyFromPaise(shortfallPaise, currency)}`,
        detail: `Remaining budget (${formatCurrencyFromPaise(Math.max(0, remainingBudgetPaise), currency)}) cannot fully cover ${formatCurrencyFromPaise(totalReservedPaise, currency)} in reserved upcoming bills.`,
      });
    }

    if (hasEnoughHistoryForPrediction && projectedOverspendingPaise > 0 && distinctDays >= 1) {
      warnings.push({
        level: 'warning',
        title: `Estimated overspending: ${formatCurrencyFromPaise(projectedOverspendingPaise, currency)}`,
        detail: `At your current variable pace (${formatCurrencyFromPaise(avgDailyVariablePaise, currency)}/day), month-end spending is estimated at ${formatCurrencyFromPaise(projectedMonthEndPaise, currency)}.`,
      });
    }

    for (const c of categoryBreakdown) {
      if (c.percentUsed !== null && c.percentUsed >= 85) {
        warnings.push({
          level: c.percentUsed > 100 ? 'critical' : 'warning',
          title: `${c.category}: ${c.percentUsed}% of limit used`,
          detail:
            c.percentUsed > 100
              ? `Exceeded category limit by ${formatCurrencyFromPaise(Math.abs(c.remainingPaise ?? 0), currency)}.`
              : `Only ${formatCurrencyFromPaise(Math.max(0, c.remainingPaise ?? 0), currency)} left in ${c.category}.`,
        });
      }
    }
  }

  return {
    periodStart: bounds.periodStart,
    periodEnd: bounds.periodEnd,
    periodKey: bounds.periodKey,
    elapsedDays: bounds.elapsedDays,
    remainingDaysInclusive: bounds.remainingDaysInclusive,
    futureDays: bounds.futureDays,
    currency,
    monthlyBudgetPaise,
    totalIncomeOrPocketPaise,
    savingsGoalPaise: budget?.savingsGoalPaise ?? null,
    totalExpensesPaise,
    variableExpensesPaise,
    fixedAndSubExpensesPaise,
    remainingBudgetPaise,
    todaySpendingPaise,
    yesterdaySpendingPaise,
    weeklySpendingPaise,
    previousWeeklySpendingPaise,
    previousPeriodExpensesPaise,
    monthlySubscriptionBurnPaise,
    upcomingSubscriptionsInPeriodPaise,
    upcomingSubscriptionsCount: upcomingSubscriptionItems.length,
    upcomingSubscriptionItems,
    reservedRecurringBillsPaise,
    upcomingRecurringItems,
    totalReservedPaise,
    safeToSpendPaise,
    shortfallPaise,
    safeDailyLimitPaise,
    customDailyLimitPaise: budget?.dailySpendingLimitPaise ?? null,
    avgDailyVariablePaise,
    projectedMonthEndPaise,
    projectedOverspendingPaise,
    recommendedDailyToStayInBudgetPaise,
    hasEnoughHistoryForPrediction,
    estimatedSavingsPaise,
    percentBudgetUsed,
    budgetHealth: health.level,
    budgetHealthLabel: health.label,
    categoryBreakdown,
    paymentBreakdown,
    dailySeries,
    largestExpenses,
    warnings,
  };
}

/**
 * Rule-based "Can I Afford It?" purchase checker (zero AI, deterministic math).
 */
export function checkPurchaseAffordability(params: {
  item: string;
  pricePaise: number;
  category?: string | null;
  summary: ExpenseDashboardSummary;
}): AffordabilityResult {
  const { item, pricePaise, summary } = params;
  const currency = summary.currency;
  const category = params.category || null;
  const safeAvailable = summary.safeToSpendPaise;
  const remainingAfter = safeAvailable - pricePaise;
  const recommendedMax = Math.max(0, safeAvailable);

  const catInfo = category
    ? summary.categoryBreakdown.find((c) => c.category.toLowerCase() === category.toLowerCase())
    : undefined;
  const categoryBudgetPaise = catInfo?.budgetPaise ?? null;
  const categorySpentPaise = catInfo?.spentPaise ?? null;
  const categoryRemainingAfterPaise =
    categoryBudgetPaise !== null && categorySpentPaise !== null
      ? categoryBudgetPaise - (categorySpentPaise + pricePaise)
      : null;

  const exceedsCategory = categoryRemainingAfterPaise !== null && categoryRemainingAfterPaise < 0;

  if (summary.monthlyBudgetPaise <= 0) {
    return {
      item: item || 'Purchase',
      pricePaise,
      category,
      status: 'YELLOW',
      headline: 'Set a Monthly Budget First',
      explanation: 'No monthly budget is configured yet. Set a budget in Budget Planner for accurate affordability checks.',
      remainingBudgetPaise: summary.remainingBudgetPaise,
      reservedPaymentsPaise: summary.totalReservedPaise,
      safeAvailablePaise: safeAvailable,
      remainingAfterPurchasePaise: remainingAfter,
      shortfallPaise: 0,
      recommendedMaxPaise: 0,
      categoryBudgetPaise,
      categorySpentPaise,
      categoryRemainingAfterPaise,
    };
  }

  if (pricePaise > safeAvailable || exceedsCategory) {
    const shortfall = Math.max(0, pricePaise - safeAvailable);
    const reasonParts: string[] = [];
    if (shortfall > 0) {
      reasonParts.push(
        `This purchase may leave you ${formatCurrencyFromPaise(shortfall, currency)} short for your upcoming reserved payments.`,
      );
    }
    if (exceedsCategory && category) {
      reasonParts.push(
        `It also exceeds your ${category} category limit by ${formatCurrencyFromPaise(Math.abs(categoryRemainingAfterPaise!), currency)}.`,
      );
    }
    return {
      item: item || 'Purchase',
      pricePaise,
      category,
      status: 'RED',
      headline: 'Purchase Not Recommended',
      explanation: reasonParts.join(' '),
      remainingBudgetPaise: summary.remainingBudgetPaise,
      reservedPaymentsPaise: summary.totalReservedPaise,
      safeAvailablePaise: safeAvailable,
      remainingAfterPurchasePaise: remainingAfter,
      shortfallPaise: shortfall,
      recommendedMaxPaise: recommendedMax,
      categoryBudgetPaise,
      categorySpentPaise,
      categoryRemainingAfterPaise,
    };
  }

  // Yellow if purchase consumes > 60% of safe available budget or leaves < ₹500 (or < 15% of monthly budget)
  const leavesTightBuffer =
    pricePaise > safeAvailable * 0.6 ||
    remainingAfter < Math.min(50000, Math.round(summary.monthlyBudgetPaise * 0.1));

  if (leavesTightBuffer) {
    return {
      item: item || 'Purchase',
      pricePaise,
      category,
      status: 'YELLOW',
      headline: 'Proceed With Caution',
      explanation: `Fits your safe balance, but leaves only ${formatCurrencyFromPaise(remainingAfter, currency)} for the remaining ${summary.remainingDaysInclusive} day(s) of this budget period.`,
      remainingBudgetPaise: summary.remainingBudgetPaise,
      reservedPaymentsPaise: summary.totalReservedPaise,
      safeAvailablePaise: safeAvailable,
      remainingAfterPurchasePaise: remainingAfter,
      shortfallPaise: 0,
      recommendedMaxPaise: recommendedMax,
      categoryBudgetPaise,
      categorySpentPaise,
      categoryRemainingAfterPaise,
    };
  }

  return {
    item: item || 'Purchase',
    pricePaise,
    category,
    status: 'GREEN',
    headline: 'Affordable Within Your Budget',
    explanation: `You will still have ${formatCurrencyFromPaise(remainingAfter, currency)} safely available after reserving upcoming payments.`,
    remainingBudgetPaise: summary.remainingBudgetPaise,
    reservedPaymentsPaise: summary.totalReservedPaise,
    safeAvailablePaise: safeAvailable,
    remainingAfterPurchasePaise: remainingAfter,
    shortfallPaise: 0,
    recommendedMaxPaise: recommendedMax,
    categoryBudgetPaise,
    categorySpentPaise,
    categoryRemainingAfterPaise,
  };
}

// ====================================================
// Rule-Based Quick Expense Parser (Zero AI / Pure Regex + Dictionaries)
// ====================================================

const KEYWORD_CATEGORY_MAP: Array<{ category: string; keywords: string[] }> = [
  {
    category: 'Food & Dining',
    keywords: [
      'food', 'lunch', 'dinner', 'breakfast', 'pizza', 'burger', 'tea', 'chai', 'coffee',
      'cafe', 'restaurant', 'snack', 'snacks', 'swiggy', 'zomato', 'biryani', 'meal',
      'tiffin', 'dosa', 'samosa', 'maggi', 'noodles', 'cake', 'icecream', 'dessert',
      'canteen', 'mess', 'bakery', 'juice', 'milkshake', 'dining', 'momos', 'paneer',
    ],
  },
  {
    category: 'Fuel',
    keywords: ['petrol', 'diesel', 'cng', 'fuel', 'gas', 'hpcl', 'bpcl', 'indian oil'],
  },
  {
    category: 'Transportation',
    keywords: [
      'transport', 'transportation', 'auto', 'rickshaw', 'bus', 'metro', 'train',
      'cab', 'taxi', 'uber', 'ola', 'rapido', 'parking', 'toll', 'commute', 'fare',
    ],
  },
  {
    category: 'Shopping',
    keywords: [
      'shopping', 'amazon', 'flipkart', 'myntra', 'meesho', 'clothes', 'shirt', 'tshirt',
      't-shirt', 'jeans', 'shoes', 'shoe', 'sneakers', 'bag', 'watch', 'jacket',
      'headphones', 'earbuds', 'electronics', 'gift', 'accessories', 'mall', 'ajio',
    ],
  },
  {
    category: 'Groceries',
    keywords: [
      'grocery', 'groceries', 'milk', 'vegetables', 'veggies', 'fruits', 'bread', 'eggs',
      'rice', 'dal', 'sugar', 'oil', 'blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart',
      'kirana', 'ration', 'supermarket',
    ],
  },
  {
    category: 'Education',
    keywords: [
      'education', 'book', 'books', 'college', 'school', 'tuition', 'fees', 'fee',
      'course', 'courses', 'udemy', 'coursera', 'exam', 'stationery', 'notebook', 'pen',
      'library', 'printout', 'xerox', 'photocopy', 'coaching', 'seminar',
    ],
  },
  {
    category: 'Entertainment',
    keywords: [
      'movie', 'movies', 'cinema', 'pvr', 'inox', 'bookmyshow', 'game', 'gaming', 'concert',
      'party', 'club', 'bowling', 'outing', 'fun', 'entertainment', 'show', 'ticket',
    ],
  },
  {
    category: 'Mobile Recharge',
    keywords: ['recharge', 'jio', 'airtel', 'vi', 'bsnl', 'mobile', 'broadband', 'wifi', 'internet', 'data pack'],
  },
  {
    category: 'Healthcare',
    keywords: [
      'health', 'healthcare', 'doctor', 'hospital', 'clinic', 'medicine', 'medicines',
      'pharmacy', 'medical', 'checkup', 'tablet', 'lab', 'test', 'dental', 'chemist',
    ],
  },
  {
    category: 'Rent',
    keywords: ['rent', 'hostel', 'pg', 'flat', 'room', 'deposit', 'maintenance'],
  },
  {
    category: 'Electricity',
    keywords: ['electricity', 'electric', 'power bill', 'light bill', 'water bill', 'utility', 'utilities'],
  },
  {
    category: 'Travel',
    keywords: ['travel', 'flight', 'hotel', 'trip', 'vacation', 'holiday', 'irctc', 'makemytrip', 'redbus', 'booking'],
  },
  {
    category: 'Personal Care',
    keywords: ['haircut', 'salon', 'barber', 'gym', 'skincare', 'cosmetics', 'soap', 'shampoo', 'laundry', 'grooming'],
  },
  {
    category: 'Subscriptions',
    keywords: ['netflix', 'spotify', 'prime', 'hotstar', 'youtube premium', 'chatgpt', 'canva', 'subscription', 'icloud'],
  },
  {
    category: 'Business',
    keywords: ['business', 'domain', 'hosting', 'client', 'office', 'ads', 'software', 'saas', 'freelance'],
  },
];

const PAYMENT_KEYWORDS: Array<{ method: ExpensePaymentMethod; pattern: RegExp }> = [
  { method: 'UPI', pattern: /\b(upi|gpay|phonepe|paytm|bhim)\b/i },
  { method: 'Cash', pattern: /\b(cash|notes)\b/i },
  { method: 'Credit Card', pattern: /\b(credit\s*card|cc)\b/i },
  { method: 'Debit Card', pattern: /\b(debit\s*card|dc|card)\b/i },
  { method: 'Net Banking', pattern: /\b(net\s*banking|neft|imps|bank)\b/i },
  { method: 'Wallet', pattern: /\b(wallet)\b/i },
];

export function detectExpenseCategory(text: string): string | null {
  const lower = text.toLowerCase();
  for (const entry of KEYWORD_CATEGORY_MAP) {
    for (const kw of entry.keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, 'i');
      if (re.test(lower)) return entry.category;
    }
  }
  return null;
}

export function detectPaymentMethod(text: string): ExpensePaymentMethod {
  for (const p of PAYMENT_KEYWORDS) {
    if (p.pattern.test(text)) return p.method;
  }
  return 'UPI';
}

function titleCase(str: string): string {
  return str
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Parses quick text like:
 * - "150 food lunch"
 * - "₹200 coffee"
 * - "500 petrol"
 * - "100 auto"
 * - "300 pizza upi"
 * - "1200 groceries"
 * Returns matched: false for unrelated chat messages so normal conversation is ignored!
 */
export function parseQuickExpenseText(
  rawInput: string,
  options?: { explicitAddCommand?: boolean },
): ParsedQuickExpense {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 160) {
    return { matched: false, confidence: 'low', amountPaise: null, title: '', category: null, paymentMethod: 'UPI', expenseDate: null };
  }

  // Must start with optional ₹/rs/inr + numeric amount (or explicit command can allow number first/anywhere)
  const startAmtMatch = trimmed.match(/^(?:₹|rs\.?|inr)?\s*(\d{1,7}(?:,\d{2,3})*(?:\.\d{1,2})?)\s+(.+)$/i);
  let amountStr = '';
  let rest = '';

  if (startAmtMatch) {
    amountStr = startAmtMatch[1].replace(/,/g, '');
    rest = startAmtMatch[2].trim();
  } else if (options?.explicitAddCommand) {
    const anyAmtMatch = trimmed.match(/^(.*?)\s+(?:₹|rs\.?|inr)?\s*(\d{1,7}(?:,\d{2,3})*(?:\.\d{1,2})?)(?:\s+(.*))?$/i);
    if (anyAmtMatch) {
      amountStr = anyAmtMatch[2].replace(/,/g, '');
      rest = `${anyAmtMatch[1] || ''} ${anyAmtMatch[3] || ''}`.trim();
    }
  }

  if (!amountStr || !rest) {
    return { matched: false, confidence: 'low', amountPaise: null, title: '', category: null, paymentMethod: 'UPI', expenseDate: null };
  }

  const amountNum = Number(amountStr);
  if (!Number.isFinite(amountNum) || amountNum < 1 || amountNum > 10_000_000) {
    return { matched: false, confidence: 'low', amountPaise: null, title: '', category: null, paymentMethod: 'UPI', expenseDate: null };
  }

  // Reject sentences that look like normal English conversation ("2026 is going to be great")
  if (!options?.explicitAddCommand && !/^(?:₹|rs\.?|inr)/i.test(trimmed)) {
    const wordCount = rest.split(/\s+/).length;
    const categoryHit = detectExpenseCategory(rest);
    if (wordCount > 5 || (!categoryHit && amountNum >= 1900 && amountNum <= 2100)) {
      return { matched: false, confidence: 'low', amountPaise: null, title: '', category: null, paymentMethod: 'UPI', expenseDate: null };
    }
    if (!categoryHit && wordCount > 2) {
      return { matched: false, confidence: 'low', amountPaise: null, title: '', category: null, paymentMethod: 'UPI', expenseDate: null };
    }
  }

  const paymentMethod = detectPaymentMethod(rest);
  let cleanedRest = rest;
  for (const p of PAYMENT_KEYWORDS) {
    cleanedRest = cleanedRest.replace(p.pattern, ' ');
  }
  cleanedRest = cleanedRest.replace(/\b(spent|paid|for|on|at|by|today|yesterday)\b/gi, ' ').replace(/\s+/g, ' ').trim();

  const category = detectExpenseCategory(rest);
  let titleTokens = cleanedRest.split(/\s+/).filter(Boolean);
  // If user typed "150 food lunch", use "Lunch" as title while keeping category Food & Dining
  if (titleTokens.length >= 2) {
    const firstIsCatOnly = ['food', 'shopping', 'transport', 'transportation', 'travel', 'health', 'healthcare', 'education', 'entertainment', 'other', 'others', 'groceries', 'grocery', 'fuel', 'rent', 'business'].includes(titleTokens[0].toLowerCase());
    if (firstIsCatOnly) {
      titleTokens = titleTokens.slice(1);
    }
  }
  const title = titleCase(titleTokens.join(' ') || cleanedRest || rest).slice(0, 80);

  return {
    matched: true,
    confidence: category ? 'high' : 'medium',
    amountPaise: Math.round(amountNum * 100),
    title: title || 'Expense',
    category,
    paymentMethod,
    expenseDate: /\byesterday\b/i.test(rest) ? 'YESTERDAY' : null,
  };
}

/**
 * Sample Hackathon Demo dataset matching the exact live demo script:
 * - Monthly budget: ₹10,000
 * - Existing expenses: ₹7,500
 * Combined with ₹2,000 upcoming demo subscriptions -> Remaining: ₹2,500, Reserved: ₹2,000, Safe to Spend: ₹500
 */
export function buildSampleExpensesData(timezone = DEFAULT_TIMEZONE): Array<{
  title: string;
  amountPaise: number;
  category: string;
  paymentMethod: ExpensePaymentMethod;
  expenseDate: string;
  expenseTime: string;
  expenseType: 'variable' | 'fixed';
  merchantName: string;
  notes: string;
}> {
  const today = getTodayInTimezone(timezone);
  const bounds = getBudgetPeriodBounds(1, timezone);
  const safeDay = (offsetFromToday: number) => {
    const candidate = addDaysToDateOnly(today, offsetFromToday);
    if (candidate < bounds.periodStart) return bounds.periodStart;
    if (candidate > today) return today;
    return candidate;
  };

  return [
    {
      title: 'Monthly Groceries',
      amountPaise: 240000, // ₹2,400
      category: 'Groceries',
      paymentMethod: 'UPI',
      expenseDate: safeDay(-6),
      expenseTime: '18:20',
      expenseType: 'variable',
      merchantName: 'DMart',
      notes: 'Rice, dal, vegetables, and essentials (demo)',
    },
    {
      title: 'Room Electricity Bill',
      amountPaise: 120000, // ₹1,200
      category: 'Electricity',
      paymentMethod: 'Net Banking',
      expenseDate: safeDay(-5),
      expenseTime: '11:10',
      expenseType: 'fixed',
      merchantName: 'Torrent Power',
      notes: 'Monthly power bill (demo)',
    },
    {
      title: 'Petrol Refill',
      amountPaise: 85000, // ₹850
      category: 'Fuel',
      paymentMethod: 'UPI',
      expenseDate: safeDay(-4),
      expenseTime: '09:45',
      expenseType: 'variable',
      merchantName: 'HP Petrol Pump',
      notes: 'Full tank commute refill (demo)',
    },
    {
      title: 'College Reference Books',
      amountPaise: 95000, // ₹950
      category: 'Education',
      paymentMethod: 'Debit Card',
      expenseDate: safeDay(-3),
      expenseTime: '14:30',
      expenseType: 'variable',
      merchantName: 'Crossword',
      notes: 'Algorithms & DBMS notes (demo)',
    },
    {
      title: 'Team Lunch & Coffee',
      amountPaise: 65000, // ₹650
      category: 'Food & Dining',
      paymentMethod: 'UPI',
      expenseDate: safeDay(-2),
      expenseTime: '13:15',
      expenseType: 'variable',
      merchantName: 'Cafe Coffee Day',
      notes: 'Hackathon planning lunch (demo)',
    },
    {
      title: 'Casual T-Shirt',
      amountPaise: 70000, // ₹700
      category: 'Shopping',
      paymentMethod: 'Credit Card',
      expenseDate: safeDay(-1),
      expenseTime: '19:40',
      expenseType: 'variable',
      merchantName: 'Flipkart',
      notes: 'Online apparel order (demo)',
    },
    {
      title: 'Mobile Recharge',
      amountPaise: 29900, // ₹299
      category: 'Mobile Recharge',
      paymentMethod: 'UPI',
      expenseDate: safeDay(-1),
      expenseTime: '08:50',
      expenseType: 'fixed',
      merchantName: 'Jio Prepaid',
      notes: '28-day unlimited 5G pack (demo)',
    },
    {
      title: 'Auto Commute & Snacks',
      amountPaise: 25100, // ₹251
      category: 'Transportation',
      paymentMethod: 'Cash',
      expenseDate: today,
      expenseTime: '10:05',
      expenseType: 'variable',
      merchantName: 'Local Auto',
      notes: 'Campus travel (demo)',
    },
    {
      title: 'Evening Tea & Pizza',
      amountPaise: 20000, // ₹200
      category: 'Food & Dining',
      paymentMethod: 'UPI',
      expenseDate: today,
      expenseTime: '17:15',
      expenseType: 'variable',
      merchantName: 'Local Bistro',
      notes: 'Evening snack (demo)',
    },
  ];
  // Total = 2400 + 1200 + 850 + 950 + 650 + 700 + 299 + 251 + 200 = ₹7,500 exact!
}
