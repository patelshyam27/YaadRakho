import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  budgets,
  categoryBudgets,
  customExpenseCategories,
  expenseAlertHistory,
  expenseNotificationPrefs,
  expenses,
  recurringExpenses,
  subscriptions,
  telegramConnections,
  users,
} from '../db/schema.ts';
import {
  addDaysToDateOnly,
  DEFAULT_TIMEZONE,
  formatCurrencyFromPaise,
  formatReadableShortDate,
  getTodayInTimezone,
} from '../shared/calculations.ts';
import {
  advanceRecurringExpenseDate,
  buildSampleExpensesData,
  calculateExpenseDashboardSummary,
  getBudgetPeriodBounds,
  getCurrentWeekRange,
} from '../shared/expense-calculations.ts';
import {
  DEFAULT_WARNING_THRESHOLDS,
  type BudgetConfig,
  type CategoryBudgetItem,
  type CustomExpenseCategory,
  type ExpenseDashboardSummary,
  type ExpenseItem,
  type ExpenseNotificationPrefs,
  type ExpensePaymentMethod,
  type ExpenseSource,
  type ExpenseType,
  type RecurringExpenseItem,
  type RecurringFrequency,
  type SubscriptionItem,
} from '../shared/types.ts';
import { sendTelegramMessage } from './telegram.ts';

export function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function getCurrentTimeInTimezone(timezone = DEFAULT_TIMEZONE, now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const h = parts.find((p) => p.type === 'hour')?.value ?? '12';
    const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return `${h}:${m}`;
  } catch {
    return now.toISOString().slice(11, 16);
  }
}

export function getDayOfWeekInTimezone(timezone = DEFAULT_TIMEZONE, now = new Date()): number {
  const today = getTodayInTimezone(timezone, now);
  const [y, m, d] = today.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function isWithinQuietHours(
  currentHHmm: string,
  startHHmm: string | null | undefined,
  endHHmm: string | null | undefined,
): boolean {
  if (!startHHmm || !endHHmm) return false;
  if (!/^\d{2}:\d{2}$/.test(startHHmm) || !/^\d{2}:\d{2}$/.test(endHHmm)) return false;
  if (startHHmm === endHHmm) return false;
  if (startHHmm < endHHmm) {
    return currentHHmm >= startHHmm && currentHHmm < endHHmm;
  }
  // Overnight window (e.g., 22:00 to 07:00)
  return currentHHmm >= startHHmm || currentHHmm < endHHmm;
}

function mapExpenseRow(r: typeof expenses.$inferSelect): ExpenseItem {
  return {
    id: r.id,
    userId: r.userId,
    title: r.title,
    amountPaise: r.amountPaise,
    currency: r.currency,
    category: r.category,
    paymentMethod: r.paymentMethod as ExpensePaymentMethod,
    merchantName: r.merchantName,
    expenseDate: r.expenseDate,
    expenseTime: r.expenseTime,
    notes: r.notes,
    expenseType: r.expenseType as ExpenseType,
    source: r.source as ExpenseSource,
    subscriptionId: r.subscriptionId,
    renewalOccurrenceId: r.renewalOccurrenceId,
    recurringExpenseId: r.recurringExpenseId,
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function mapRecurringRow(r: typeof recurringExpenses.$inferSelect): RecurringExpenseItem {
  return {
    id: r.id,
    userId: r.userId,
    title: r.title,
    amountPaise: r.amountPaise,
    category: r.category,
    paymentMethod: r.paymentMethod as ExpensePaymentMethod,
    frequency: r.frequency as RecurringFrequency,
    nextDueDate: r.nextDueDate,
    status: r.status === 'paused' ? 'paused' : 'active',
    notes: r.notes,
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function mapBudgetRow(r: typeof budgets.$inferSelect): BudgetConfig {
  return {
    id: r.id,
    userId: r.userId,
    monthlyIncomePaise: r.monthlyIncomePaise,
    pocketMoneyPaise: r.pocketMoneyPaise,
    monthlyBudgetPaise: r.monthlyBudgetPaise,
    savingsGoalPaise: r.savingsGoalPaise,
    dailySpendingLimitPaise: r.dailySpendingLimitPaise,
    currency: r.currency,
    budgetResetDay: r.budgetResetDay,
    timezone: r.timezone,
    warningThresholds: Array.isArray(r.warningThresholds) && r.warningThresholds.length
      ? r.warningThresholds
      : DEFAULT_WARNING_THRESHOLDS,
    largeExpenseThresholdPaise: r.largeExpenseThresholdPaise,
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function mapPrefsRow(userId: number, timezone: string, r?: typeof expenseNotificationPrefs.$inferSelect): ExpenseNotificationPrefs {
  if (!r) {
    return {
      userId,
      monthlyBudgetAlerts: true,
      categoryAlerts: true,
      dailyAlerts: true,
      largeExpenseAlerts: true,
      predictiveAlerts: true,
      shortfallAlerts: true,
      dailyReportEnabled: false,
      dailyReportTime: '21:00',
      weeklyReportEnabled: false,
      weeklyReportDay: 0,
      weeklyReportTime: '20:00',
      monthlyReportEnabled: false,
      monthlyReportTime: '21:00',
      quietHoursStart: null,
      quietHoursEnd: null,
      timezone,
      pendingTestReportAt: null,
      lastDailyReportDate: null,
      lastWeeklyReportDate: null,
      lastMonthlyReportDate: null,
    };
  }
  return {
    userId: r.userId,
    monthlyBudgetAlerts: r.monthlyBudgetAlerts,
    categoryAlerts: r.categoryAlerts,
    dailyAlerts: r.dailyAlerts,
    largeExpenseAlerts: r.largeExpenseAlerts,
    predictiveAlerts: r.predictiveAlerts,
    shortfallAlerts: r.shortfallAlerts,
    dailyReportEnabled: r.dailyReportEnabled,
    dailyReportTime: r.dailyReportTime,
    weeklyReportEnabled: r.weeklyReportEnabled,
    weeklyReportDay: r.weeklyReportDay,
    weeklyReportTime: r.weeklyReportTime,
    monthlyReportEnabled: r.monthlyReportEnabled,
    monthlyReportTime: r.monthlyReportTime,
    quietHoursStart: r.quietHoursStart,
    quietHoursEnd: r.quietHoursEnd,
    timezone: r.timezone,
    pendingTestReportAt: r.pendingTestReportAt ? r.pendingTestReportAt.toISOString() : null,
    lastDailyReportDate: r.lastDailyReportDate,
    lastWeeklyReportDate: r.lastWeeklyReportDate,
    lastMonthlyReportDate: r.lastMonthlyReportDate,
  };
}

export async function fetchUserExpenseContext(userId: number): Promise<{
  user: typeof users.$inferSelect;
  expenses: ExpenseItem[];
  recurringExpenses: RecurringExpenseItem[];
  subscriptions: SubscriptionItem[];
  budget: BudgetConfig | null;
  categoryBudgets: CategoryBudgetItem[];
  customCategories: CustomExpenseCategory[];
  prefs: ExpenseNotificationPrefs;
  summary: ExpenseDashboardSummary;
}> {
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!userRow) throw new Error('User not found.');

  const [expRows, recRows, subRows, budgetRows, cbRows, customCatRows, prefRows] = await Promise.all([
    db
      .select()
      .from(expenses)
      .where(eq(expenses.userId, userId))
      .orderBy(desc(expenses.expenseDate), desc(expenses.expenseTime), desc(expenses.id)),
    db
      .select()
      .from(recurringExpenses)
      .where(eq(recurringExpenses.userId, userId))
      .orderBy(asc(recurringExpenses.nextDueDate), asc(recurringExpenses.id)),
    db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .orderBy(asc(subscriptions.nextRenewalDate)),
    db.select().from(budgets).where(eq(budgets.userId, userId)).limit(1),
    db
      .select()
      .from(categoryBudgets)
      .where(eq(categoryBudgets.userId, userId))
      .orderBy(asc(categoryBudgets.category)),
    db
      .select()
      .from(customExpenseCategories)
      .where(eq(customExpenseCategories.userId, userId))
      .orderBy(asc(customExpenseCategories.categoryName)),
    db
      .select()
      .from(expenseNotificationPrefs)
      .where(eq(expenseNotificationPrefs.userId, userId))
      .limit(1),
  ]);

  const mappedExpenses = expRows.map(mapExpenseRow);
  const mappedRecurring = recRows.map(mapRecurringRow);
  const mappedSubs: SubscriptionItem[] = subRows.map((s) => ({
    id: s.id,
    userId: s.userId,
    subscriptionName: s.subscriptionName,
    websiteUrl: s.websiteUrl,
    logoUrl: s.logoUrl,
    amountPaise: s.amountPaise,
    currency: s.currency,
    billingCycle: s.billingCycle === 'yearly' ? 'yearly' : 'monthly',
    category: s.category,
    nextRenewalDate: s.nextRenewalDate,
    originalBillingDay: s.originalBillingDay,
    status: s.status === 'paused' ? 'paused' : 'active',
    paymentMethod: (s.paymentMethod as SubscriptionItem['paymentMethod']) ?? null,
    autoRenewal: s.autoRenewal,
    notes: s.notes,
    remindersEnabled: s.remindersEnabled,
    reminderPreferences: s.reminderPreferences,
    isDemo: s.isDemo,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  }));

  const budget = budgetRows[0] ? mapBudgetRow(budgetRows[0]) : null;
  const mappedCb: CategoryBudgetItem[] = cbRows.map((c) => ({
    id: c.id,
    userId: c.userId,
    category: c.category,
    amountPaise: c.amountPaise,
    alertThresholds: Array.isArray(c.alertThresholds) ? c.alertThresholds : [70, 80, 90, 100],
    isDemo: c.isDemo,
  }));
  const mappedCustomCats: CustomExpenseCategory[] = customCatRows.map((c) => ({
    id: c.id,
    userId: c.userId,
    categoryName: c.categoryName,
    color: c.color,
  }));
  const customColorMap = new Map(mappedCustomCats.map((c) => [c.categoryName, c.color]));
  const prefs = mapPrefsRow(userId, budget?.timezone || userRow.timezone || DEFAULT_TIMEZONE, prefRows[0]);

  const summary = calculateExpenseDashboardSummary({
    expenses: mappedExpenses,
    subscriptions: mappedSubs,
    recurringExpenses: mappedRecurring,
    budget,
    categoryBudgets: mappedCb,
    customCategoryColors: customColorMap,
    timezone: prefs.timezone || userRow.timezone || DEFAULT_TIMEZONE,
  });

  return {
    user: userRow,
    expenses: mappedExpenses,
    recurringExpenses: mappedRecurring,
    subscriptions: mappedSubs,
    budget,
    categoryBudgets: mappedCb,
    customCategories: mappedCustomCats,
    prefs,
    summary,
  };
}

export async function getOrCreateExpensePrefs(userId: number, timezone = DEFAULT_TIMEZONE): Promise<ExpenseNotificationPrefs> {
  const [existing] = await db
    .select()
    .from(expenseNotificationPrefs)
    .where(eq(expenseNotificationPrefs.userId, userId))
    .limit(1);
  if (existing) return mapPrefsRow(userId, timezone, existing);

  const [inserted] = await db
    .insert(expenseNotificationPrefs)
    .values({ userId, timezone })
    .onConflictDoNothing()
    .returning();
  if (inserted) return mapPrefsRow(userId, timezone, inserted);

  const [retry] = await db
    .select()
    .from(expenseNotificationPrefs)
    .where(eq(expenseNotificationPrefs.userId, userId))
    .limit(1);
  return mapPrefsRow(userId, timezone, retry);
}

/**
 * Records a subscription renewal as an actual Expense (idempotent via unique renewalOccurrenceId).
 * Triggers budget recalculation & proactive Telegram alerts.
 */
export async function recordSubscriptionRenewalAsExpense(params: {
  userId: number;
  subscriptionId: number;
  subscriptionName: string;
  amountPaise: number;
  currency: string;
  paymentMethod?: string | null;
  previousRenewalDate: string;
  paymentDate: string;
  isDemo?: boolean;
}): Promise<{ created: boolean; expenseId?: number }> {
  const occurrenceId = `${params.subscriptionId}:${params.previousRenewalDate}`;
  const validPaymentMethods: ExpensePaymentMethod[] = [
    'Cash', 'UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Wallet', 'Other',
  ];
  const pm: ExpensePaymentMethod = validPaymentMethods.includes(params.paymentMethod as ExpensePaymentMethod)
    ? (params.paymentMethod as ExpensePaymentMethod)
    : 'UPI';

  try {
    const [inserted] = await db
      .insert(expenses)
      .values({
        userId: params.userId,
        title: `${params.subscriptionName} Renewal`,
        amountPaise: params.amountPaise,
        currency: params.currency || 'INR',
        category: 'Subscriptions',
        paymentMethod: pm,
        merchantName: params.subscriptionName,
        expenseDate: params.paymentDate,
        expenseTime: getCurrentTimeInTimezone(DEFAULT_TIMEZONE),
        notes: `Recorded automatically from subscription renewal (${params.previousRenewalDate})`,
        expenseType: 'subscription',
        source: 'subscription_renewal',
        subscriptionId: params.subscriptionId,
        renewalOccurrenceId: occurrenceId,
        isDemo: Boolean(params.isDemo),
      })
      .onConflictDoNothing()
      .returning({ id: expenses.id });

    if (!inserted) {
      return { created: false };
    }

    void evaluateAndSendBudgetAlerts(params.userId, {
      triggerCategory: 'Subscriptions',
      isDemo: Boolean(params.isDemo),
    });

    return { created: true, expenseId: inserted.id };
  } catch (err) {
    console.error('recordSubscriptionRenewalAsExpense error:', err);
    return { created: false };
  }
}

/**
 * Evaluates monthly budget, category budget, shortfall, and predictive overspending alerts.
 * - Combines multiple crossed thresholds into ONE highest-severity alert.
 * - Strictly deduplicates using uniqueAlertKey in expense_alert_history.
 * - Respects Telegram notification preferences & quiet hours.
 * - Never fakes Telegram delivery if token/chat is missing or Telegram API fails.
 */
export async function evaluateAndSendBudgetAlerts(
  userId: number,
  options?: { triggerCategory?: string; isDemo?: boolean; forceSendTest?: boolean },
): Promise<{ alertsSent: number; alertsSkipped: number; lastMessage?: string; error?: string }> {
  try {
    const ctx = await fetchUserExpenseContext(userId);
    const { user, budget, summary, prefs } = ctx;

    if (!user.telegramConnected || !user.telegramNotificationsEnabled) {
      return { alertsSent: 0, alertsSkipped: 1, error: 'Telegram is disconnected or paused.' };
    }

    const [conn] = await db
      .select()
      .from(telegramConnections)
      .where(and(eq(telegramConnections.userId, userId), eq(telegramConnections.connectionStatus, 'connected')))
      .limit(1);

    if (!conn) {
      return { alertsSent: 0, alertsSkipped: 1, error: 'No active Telegram chat link found.' };
    }

    const currentTime = getCurrentTimeInTimezone(prefs.timezone || user.timezone || DEFAULT_TIMEZONE);
    if (!options?.forceSendTest && isWithinQuietHours(currentTime, prefs.quietHoursStart, prefs.quietHoursEnd)) {
      return { alertsSent: 0, alertsSkipped: 1 };
    }

    const cur = summary.currency;
    const firstName = user.fullName.split(' ')[0] || 'there';

    const dispatchAlert = async (payload: {
      alertType: string;
      category?: string | null;
      threshold?: number | null;
      uniqueAlertKey: string;
      message: string;
      inlineButtons?: Array<Array<{ text: string; callback_data: string }>>;
    }): Promise<{ sent: boolean; error?: string }> => {
      if (!options?.forceSendTest) {
        const [existing] = await db
          .select({ id: expenseAlertHistory.id })
          .from(expenseAlertHistory)
          .where(eq(expenseAlertHistory.uniqueAlertKey, payload.uniqueAlertKey))
          .limit(1);
        if (existing) return { sent: false };
      }

      const sendRes = await sendTelegramMessage({
        chatId: conn.telegramChatId,
        text: payload.message,
        inlineKeyboard: payload.inlineButtons ?? [
          [
            { text: 'View Expenses', callback_data: 'exp:list:0' },
            { text: 'Check Budget', callback_data: 'bud:view' },
          ],
        ],
      });

      await db
        .insert(expenseAlertHistory)
        .values({
          userId,
          alertType: payload.alertType,
          budgetPeriod: summary.periodKey,
          category: payload.category ?? null,
          threshold: payload.threshold ?? null,
          uniqueAlertKey: payload.uniqueAlertKey,
          message: payload.message,
          deliveryStatus: sendRes.ok ? 'sent' : 'failed',
          errorMessage: sendRes.error ?? null,
          isDemo: Boolean(options?.isDemo || options?.forceSendTest),
        })
        .onConflictDoNothing();

      return { sent: sendRes.ok, error: sendRes.error };
    };

    if (options?.forceSendTest) {
      const msg = [
        '⚠️ Monthly Budget Warning (Test Alert)',
        '',
        `Hello ${firstName}!`,
        '',
        summary.monthlyBudgetPaise > 0
          ? `You have used ${summary.percentBudgetUsed}% of your monthly budget.`
          : 'Your Telegram budget alert channel is active and working.',
        `💰 Budget: ${formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur)}`,
        `💸 Spent: ${formatCurrencyFromPaise(summary.totalExpensesPaise, cur)}`,
        `💵 Remaining: ${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}`,
        `🔄 Upcoming Payments: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
        `${summary.safeToSpendPaise < 0 ? '🚨 Expected Shortfall' : '🟢 Safe to Spend'}: ${formatCurrencyFromPaise(Math.abs(summary.safeToSpendPaise), cur)}`,
      ].join('\n');
      const r = await dispatchAlert({
        alertType: 'test',
        uniqueAlertKey: `test:${userId}:${Date.now()}`,
        message: msg,
      });
      return { alertsSent: r.sent ? 1 : 0, alertsSkipped: r.sent ? 0 : 1, lastMessage: msg, error: r.error };
    }

    if (!budget || budget.monthlyBudgetPaise <= 0) {
      return { alertsSent: 0, alertsSkipped: 0 };
    }

    let alertsSent = 0;
    let alertsSkipped = 0;
    let lastMessage: string | undefined;

    // 1. Monthly Budget Threshold Alert (highest crossed threshold only — single combined alert!)
    if (prefs.monthlyBudgetAlerts) {
      const thresholds = [...budget.warningThresholds].filter((t) => t > 0).sort((a, b) => a - b);
      const pct = summary.percentBudgetUsed;
      let highestCrossed: number | null = null;
      if (pct > 100) {
        highestCrossed = 101; // Overspending sentinel
      } else {
        for (const t of thresholds) {
          if (pct >= t) highestCrossed = t;
        }
      }

      if (highestCrossed !== null) {
        const heading =
          highestCrossed === 101
            ? '🚨 Monthly Budget Exceeded!'
            : highestCrossed >= 100
              ? '🚨 Monthly Budget Reached (100%)'
              : highestCrossed >= 90
                ? `🚨 High Risk: ${pct}% of Budget Used`
                : highestCrossed >= 80
                  ? '⚠️ Monthly Budget Warning'
                  : highestCrossed >= 70
                    ? '⚡ Budget Caution Alert'
                    : 'ℹ️ Budget Milestone Reached';

        const shortfallLine =
          summary.shortfallPaise > 0
            ? `🚨 Expected Shortfall: ${formatCurrencyFromPaise(summary.shortfallPaise, cur)}`
            : `🟢 Actually Safe to Spend: ${formatCurrencyFromPaise(summary.safeToSpendPaise, cur)}`;

        const msg = [
          heading,
          '',
          `Hello ${firstName}!`,
          '',
          `You have used ${pct}% of your monthly budget.`,
          '',
          `💰 Budget: ${formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur)}`,
          `💸 Spent: ${formatCurrencyFromPaise(summary.totalExpensesPaise, cur)}`,
          `💵 Remaining: ${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}`,
          `🔄 Upcoming Payments: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
          '',
          shortfallLine,
          '',
          'Please review your spending before making additional purchases.',
        ].join('\n');

        const key = `monthly:${userId}:${summary.periodKey}:${highestCrossed}`;
        const r = await dispatchAlert({
          alertType: 'monthly_budget',
          threshold: highestCrossed,
          uniqueAlertKey: key,
          message: msg,
        });
        if (r.sent) {
          alertsSent += 1;
          lastMessage = msg;
        } else {
          alertsSkipped += 1;
        }
      }
    }

    // 2. Upcoming Payment Shortfall Alert
    if (prefs.shortfallAlerts && summary.shortfallPaise > 0 && summary.totalReservedPaise > 0) {
      const bucket = Math.floor(summary.shortfallPaise / 10000); // dedupe per ₹100 shortfall band
      const msg = [
        '🚨 Upcoming Payment Shortfall Alert',
        '',
        `Hello ${firstName}!`,
        '',
        `Remaining Budget: ${formatCurrencyFromPaise(Math.max(0, summary.remainingBudgetPaise), cur)}`,
        `Reserved Upcoming Bills: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
        `Expected Shortfall: ${formatCurrencyFromPaise(summary.shortfallPaise, cur)}`,
        '',
        'Pause non-essential expenses or review upcoming renewals before the due dates.',
      ].join('\n');

      const r = await dispatchAlert({
        alertType: 'shortfall',
        uniqueAlertKey: `shortfall:${userId}:${summary.periodKey}:${bucket}`,
        message: msg,
        inlineButtons: [
          [
            { text: 'Upcoming Payments', callback_data: 'cmd:upcoming' },
            { text: 'Check Balance', callback_data: 'bud:balance' },
          ],
        ],
      });
      if (r.sent) {
        alertsSent += 1;
        lastMessage = msg;
      }
    }

    // 3. Category Budget Alert (highest crossed threshold for affected category)
    if (prefs.categoryAlerts && options?.triggerCategory) {
      const cb = ctx.categoryBudgets.find(
        (c) => c.category.toLowerCase() === options.triggerCategory!.toLowerCase(),
      );
      const catStats = summary.categoryBreakdown.find(
        (c) => c.category.toLowerCase() === options.triggerCategory!.toLowerCase(),
      );
      if (cb && catStats && catStats.percentUsed !== null) {
        const thresholds = [...cb.alertThresholds].filter((t) => t > 0).sort((a, b) => a - b);
        let highestCat: number | null = null;
        if (catStats.percentUsed > 100) {
          highestCat = 101;
        } else {
          for (const t of thresholds) {
            if (catStats.percentUsed >= t) highestCat = t;
          }
        }
        if (highestCat !== null) {
          const msg = [
            highestCat > 100 ? `🚨 ${cb.category} Budget Exceeded!` : `⚠️ ${cb.category} Budget Alert`,
            '',
            `You have used ${catStats.percentUsed}% of your ${cb.category} budget.`,
            `Spent: ${formatCurrencyFromPaise(catStats.spentPaise, cur)} / ${formatCurrencyFromPaise(cb.amountPaise, cur)}`,
            catStats.remainingPaise !== null && catStats.remainingPaise >= 0
              ? `Remaining: ${formatCurrencyFromPaise(catStats.remainingPaise, cur)}`
              : `Exceeded by: ${formatCurrencyFromPaise(Math.abs(catStats.remainingPaise ?? 0), cur)}`,
          ].join('\n');
          const r = await dispatchAlert({
            alertType: 'category_budget',
            category: cb.category,
            threshold: highestCat,
            uniqueAlertKey: `cat:${userId}:${summary.periodKey}:${cb.category}:${highestCat}`,
            message: msg,
          });
          if (r.sent) {
            alertsSent += 1;
            lastMessage = msg;
          }
        }
      }
    }

    // 4. Rule-based Overspending Prediction Alert (once per day when overspending is projected)
    if (
      prefs.predictiveAlerts &&
      summary.hasEnoughHistoryForPrediction &&
      summary.projectedOverspendingPaise > 0 &&
      summary.futureDays > 0
    ) {
      const today = getTodayInTimezone(prefs.timezone || user.timezone || DEFAULT_TIMEZONE);
      const msg = [
        '🚨 Overspending Predicted! (Estimate)',
        '',
        `Monthly Budget: ${formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur)}`,
        `Expected Month-End Spending: ${formatCurrencyFromPaise(summary.projectedMonthEndPaise, cur)}`,
        `Expected Overspending: ${formatCurrencyFromPaise(summary.projectedOverspendingPaise, cur)}`,
        '',
        `Reduce variable spending to approximately ${formatCurrencyFromPaise(summary.recommendedDailyToStayInBudgetPaise, cur)} per day over the next ${summary.futureDays} day(s) to stay within budget.`,
      ].join('\n');
      const r = await dispatchAlert({
        alertType: 'prediction',
        uniqueAlertKey: `predict:${userId}:${summary.periodKey}:${today}`,
        message: msg,
        inlineButtons: [
          [
            { text: 'View Analytics', callback_data: 'exp:analytics' },
            { text: 'View Budget', callback_data: 'bud:view' },
          ],
        ],
      });
      if (r.sent) {
        alertsSent += 1;
        lastMessage = msg;
      }
    }

    return { alertsSent, alertsSkipped, lastMessage };
  } catch (err) {
    console.error('evaluateAndSendBudgetAlerts error:', err);
    return { alertsSent: 0, alertsSkipped: 0, error: err instanceof Error ? err.message : 'Alert check failed' };
  }
}

export async function createExpenseRecord(params: {
  userId: number;
  title: string;
  amountPaise: number;
  category: string;
  paymentMethod: ExpensePaymentMethod;
  expenseDate: string;
  expenseTime?: string;
  merchantName?: string | null;
  notes?: string | null;
  expenseType?: ExpenseType;
  source?: ExpenseSource;
  isDemo?: boolean;
  recurringFrequency?: RecurringFrequency | null;
}): Promise<{ expense: ExpenseItem; summary: ExpenseDashboardSummary; alertResult?: { alertsSent: number } }> {
  const [userRow] = await db.select().from(users).where(eq(users.id, params.userId)).limit(1);
  const tz = userRow?.timezone || DEFAULT_TIMEZONE;
  const currency = userRow?.preferredCurrency || 'INR';

  let recurringExpenseId: number | null = null;
  if (params.recurringFrequency) {
    const nextDue = advanceRecurringExpenseDate(params.expenseDate, params.recurringFrequency);
    const [rec] = await db
      .insert(recurringExpenses)
      .values({
        userId: params.userId,
        title: params.title,
        amountPaise: params.amountPaise,
        category: params.category,
        paymentMethod: params.paymentMethod,
        frequency: params.recurringFrequency,
        nextDueDate: nextDue,
        status: 'active',
        notes: params.notes ?? null,
        isDemo: Boolean(params.isDemo),
      })
      .returning({ id: recurringExpenses.id });
    recurringExpenseId = rec?.id ?? null;
  }

  const [created] = await db
    .insert(expenses)
    .values({
      userId: params.userId,
      title: params.title,
      amountPaise: params.amountPaise,
      currency,
      category: params.category,
      paymentMethod: params.paymentMethod,
      merchantName: params.merchantName ?? null,
      expenseDate: params.expenseDate,
      expenseTime: params.expenseTime || getCurrentTimeInTimezone(tz),
      notes: params.notes ?? null,
      expenseType: params.expenseType ?? (params.category === 'Subscriptions' ? 'subscription' : params.recurringFrequency ? 'fixed' : 'variable'),
      source: params.source ?? 'web',
      recurringExpenseId,
      isDemo: Boolean(params.isDemo),
    })
    .returning();

  const alertResult = await evaluateAndSendBudgetAlerts(params.userId, {
    triggerCategory: params.category,
    isDemo: Boolean(params.isDemo),
  });

  const ctx = await fetchUserExpenseContext(params.userId);
  return {
    expense: mapExpenseRow(created),
    summary: ctx.summary,
    alertResult: { alertsSent: alertResult.alertsSent },
  };
}

export async function generateExpensesCsv(params: {
  userId: number;
  period: 'today' | 'week' | 'month' | 'year' | 'custom';
  startDate?: string;
  endDate?: string;
}): Promise<{ csv: string; filename: string; count: number; totalPaise: number }> {
  const ctx = await fetchUserExpenseContext(params.userId);
  const tz = ctx.prefs.timezone || ctx.user.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);
  const week = getCurrentWeekRange(tz);
  const bounds = getBudgetPeriodBounds(ctx.budget?.budgetResetDay ?? 1, tz);

  let from = '';
  let to = today;
  let label: string = params.period;

  if (params.period === 'today') {
    from = today;
    to = today;
  } else if (params.period === 'week') {
    from = week.start;
    to = week.end;
  } else if (params.period === 'month') {
    from = bounds.periodStart;
    to = bounds.periodEnd;
  } else if (params.period === 'year') {
    const year = today.slice(0, 4);
    from = `${year}-01-01`;
    to = `${year}-12-31`;
  } else {
    from = params.startDate || '2000-01-01';
    to = params.endDate || '2100-12-31';
    label = `${from}_to_${to}`;
  }

  const filtered = ctx.expenses.filter((e) => e.expenseDate >= from && e.expenseDate <= to);
  const headers = [
    'Date',
    'Time',
    'Title',
    'Category',
    'Amount (INR)',
    'Currency',
    'Payment Method',
    'Type',
    'Merchant',
    'Source',
    'Notes',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  let totalPaise = 0;
  for (const e of filtered) {
    totalPaise += e.amountPaise;
    lines.push(
      [
        e.expenseDate,
        e.expenseTime,
        e.title,
        e.category,
        (e.amountPaise / 100).toFixed(2),
        e.currency,
        e.paymentMethod,
        e.expenseType,
        e.merchantName || '',
        e.source,
        e.notes || '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  return {
    csv: lines.join('\n'),
    filename: `yaadrakho-expenses-${label}.csv`,
    count: filtered.length,
    totalPaise,
  };
}

export function buildDailyReportText(ctx: Awaited<ReturnType<typeof fetchUserExpenseContext>>): string {
  const { summary, expenses: allExpenses, prefs, user } = ctx;
  const tz = prefs.timezone || user.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);
  const cur = summary.currency;
  const todayItems = allExpenses.filter((e) => e.expenseDate === today);

  const lines = todayItems.slice(0, 12).map(
    (e) => `• ${e.title} (${e.category}) — ${formatCurrencyFromPaise(e.amountPaise, cur)}`,
  );
  const dailyAllowance = summary.customDailyLimitPaise ?? summary.safeDailyLimitPaise;
  const overAllowance = summary.todaySpendingPaise > dailyAllowance ? summary.todaySpendingPaise - dailyAllowance : 0;

  return [
    `📅 Today's Expense Report (${formatReadableShortDate(today)})`,
    '',
    ...(lines.length ? lines : ['No expenses recorded today.']),
    '',
    '━━━━━━━━━━━━━━━━━━',
    `💸 Total Spent Today: ${formatCurrencyFromPaise(summary.todaySpendingPaise, cur)}`,
    `🎯 Daily Allowance: ${formatCurrencyFromPaise(dailyAllowance, cur)}`,
    overAllowance > 0
      ? `⚠️ Above Allowance: ${formatCurrencyFromPaise(overAllowance, cur)}`
      : `🟢 Under Allowance by: ${formatCurrencyFromPaise(Math.max(0, dailyAllowance - summary.todaySpendingPaise), cur)}`,
    `💵 Remaining Monthly Budget: ${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}`,
    `🔄 Upcoming Payments: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
    `🟢 Safe to Spend: ${formatCurrencyFromPaise(summary.safeToSpendPaise, cur)}`,
  ].join('\n');
}

export function buildWeeklyReportText(ctx: Awaited<ReturnType<typeof fetchUserExpenseContext>>): string {
  const { summary, expenses: allExpenses, prefs, user } = ctx;
  const tz = prefs.timezone || user.timezone || DEFAULT_TIMEZONE;
  const cur = summary.currency;
  const week = getCurrentWeekRange(tz);
  const weekItems = allExpenses.filter((e) => e.expenseDate >= week.start && e.expenseDate <= week.end);

  const catMap = new Map<string, number>();
  let largest: ExpenseItem | null = null;
  for (const e of weekItems) {
    catMap.set(e.category, (catMap.get(e.category) ?? 0) + e.amountPaise);
    if (!largest || e.amountPaise > largest.amountPaise) largest = e;
  }
  const topCat = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1])[0];
  const diff = summary.weeklySpendingPaise - summary.previousWeeklySpendingPaise;
  const trendLabel =
    diff > 0
      ? `↑ ${formatCurrencyFromPaise(diff, cur)} higher than last week`
      : diff < 0
        ? `↓ ${formatCurrencyFromPaise(Math.abs(diff), cur)} lower than last week`
        : 'Same as last week';

  return [
    `📆 Weekly Expense Report (${formatReadableShortDate(week.start)} – ${formatReadableShortDate(week.end)})`,
    '',
    `💸 This Week: ${formatCurrencyFromPaise(summary.weeklySpendingPaise, cur)} (${weekItems.length} txn)`,
    `📊 Last Week: ${formatCurrencyFromPaise(summary.previousWeeklySpendingPaise, cur)}`,
    `📈 Trend: ${trendLabel}`,
    topCat ? `🏆 Top Category: ${topCat[0]} (${formatCurrencyFromPaise(topCat[1], cur)})` : '🏆 Top Category: None yet',
    largest ? `💸 Largest Expense: ${largest.title} (${formatCurrencyFromPaise(largest.amountPaise, cur)})` : '💸 Largest Expense: None',
    `🔄 Upcoming Reserved Bills: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
  ].join('\n');
}

export function buildMonthlyReportText(ctx: Awaited<ReturnType<typeof fetchUserExpenseContext>>): string {
  const { summary } = ctx;
  const cur = summary.currency;
  const catLines = summary.categoryBreakdown
    .filter((c) => c.spentPaise > 0)
    .slice(0, 8)
    .map((c) => {
      const limitStr = c.budgetPaise ? ` / ${formatCurrencyFromPaise(c.budgetPaise, cur)} (${c.percentUsed}%)` : '';
      return `• ${c.category}: ${formatCurrencyFromPaise(c.spentPaise, cur)}${limitStr}`;
    });

  const overspent =
    summary.monthlyBudgetPaise > 0 && summary.totalExpensesPaise > summary.monthlyBudgetPaise
      ? summary.totalExpensesPaise - summary.monthlyBudgetPaise
      : 0;
  const subSpent = summary.categoryBreakdown.find((c) => c.category === 'Subscriptions')?.spentPaise ?? 0;

  return [
    `📊 Monthly Financial Report (${formatReadableShortDate(summary.periodStart)} – ${formatReadableShortDate(summary.periodEnd)})`,
    '',
    `💰 Monthly Budget: ${formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur)}`,
    `💸 Total Expenses: ${formatCurrencyFromPaise(summary.totalExpensesPaise, cur)}`,
    `🔄 Subscription Payments Paid: ${formatCurrencyFromPaise(subSpent, cur)}`,
    `💵 Remaining Budget: ${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}`,
    `🔄 Upcoming Reserved Payments: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
    `${summary.safeToSpendPaise < 0 ? '🚨 Expected Shortfall' : '🟢 Safe to Spend'}: ${formatCurrencyFromPaise(Math.abs(summary.safeToSpendPaise), cur)}`,
    ...(summary.estimatedSavingsPaise !== null
      ? [`🏦 Estimated Savings (forecast): ${formatCurrencyFromPaise(summary.estimatedSavingsPaise, cur)}`]
      : []),
    ...(overspent > 0 ? [`🚨 Overspending Amount: ${formatCurrencyFromPaise(overspent, cur)}`] : []),
    `📈 Budget Used: ${summary.percentBudgetUsed}%`,
    `📅 Previous Period Spent: ${formatCurrencyFromPaise(summary.previousPeriodExpensesPaise, cur)}`,
    '',
    'Category Breakdown:',
    ...(catLines.length ? catLines : ['• No expenses recorded this period.']),
  ].join('\n');
}

/**
 * Sets up the exact Hackathon Live Demo scenario:
 * - Budget: ₹10,000
 * - Existing sample expenses: ₹7,500
 * - Sample upcoming subscriptions inside current period: ₹2,000 (optional)
 */
export async function setupExpenseHackathonDemo(userId: number, includeUpcomingSubs = true): Promise<ExpenseDashboardSummary> {
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!userRow) throw new Error('User not found.');
  const tz = userRow.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);
  const bounds = getBudgetPeriodBounds(1, tz);

  // Clear previous demo expenses & demo category budgets (never touches real user data!)
  await db.delete(expenses).where(and(eq(expenses.userId, userId), eq(expenses.isDemo, true)));
  await db.delete(categoryBudgets).where(and(eq(categoryBudgets.userId, userId), eq(categoryBudgets.isDemo, true)));
  await db.delete(expenseAlertHistory).where(and(eq(expenseAlertHistory.userId, userId), eq(expenseAlertHistory.isDemo, true)));

  // Upsert demo monthly budget = ₹10,000
  await db
    .insert(budgets)
    .values({
      userId,
      monthlyBudgetPaise: 1_000_000, // ₹10,000
      monthlyIncomePaise: 1_500_000, // ₹15,000 optional sample
      pocketMoneyPaise: null,
      savingsGoalPaise: 300_000, // ₹3,000
      dailySpendingLimitPaise: 50_000, // ₹500
      currency: 'INR',
      budgetResetDay: 1,
      timezone: tz,
      warningThresholds: [50, 70, 80, 90, 100],
      largeExpenseThresholdPaise: 200_000, // ₹2,000
      isDemo: true,
    })
    .onConflictDoUpdate({
      target: budgets.userId,
      set: {
        monthlyBudgetPaise: 1_000_000,
        dailySpendingLimitPaise: 50_000,
        budgetResetDay: 1,
        largeExpenseThresholdPaise: 200_000,
        isDemo: true,
        updatedAt: new Date(),
      },
    });

  // Insert sample category budgets
  const catLimits = [
    { category: 'Food & Dining', amountPaise: 250_000 },
    { category: 'Groceries', amountPaise: 300_000 },
    { category: 'Shopping', amountPaise: 150_000 },
    { category: 'Fuel', amountPaise: 120_000 },
    { category: 'Subscriptions', amountPaise: 220_000 },
  ];
  for (const cl of catLimits) {
    await db
      .insert(categoryBudgets)
      .values({
        userId,
        category: cl.category,
        amountPaise: cl.amountPaise,
        alertThresholds: [70, 80, 90, 100],
        isDemo: true,
      })
      .onConflictDoUpdate({
        target: [categoryBudgets.userId, categoryBudgets.category],
        set: { amountPaise: cl.amountPaise, isDemo: true, updatedAt: new Date() },
      });
  }

  // Insert exact ₹7,500 sample expenses
  const sampleExp = buildSampleExpensesData(tz);
  await db.insert(expenses).values(
    sampleExp.map((e) => ({
      userId,
      title: e.title,
      amountPaise: e.amountPaise,
      currency: 'INR',
      category: e.category,
      paymentMethod: e.paymentMethod,
      merchantName: e.merchantName,
      expenseDate: e.expenseDate,
      expenseTime: e.expenseTime,
      notes: e.notes,
      expenseType: e.expenseType,
      source: 'demo',
      isDemo: true,
    })),
  );

  // Add ₹2,000 in upcoming demo subscriptions inside this period only if none already sum near ₹2,000
  if (includeUpcomingSubs) {
    const dueDate = addDaysToDateOnly(today, 2) <= bounds.periodEnd ? addDaysToDateOnly(today, 2) : bounds.periodEnd;
    const existingDemoExpSubs = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.userId, userId), eq(subscriptions.isDemo, true)));
    const hasExactDemoBundle = existingDemoExpSubs.some((s) => s.notes?.includes('[expense-demo]'));
    if (!hasExactDemoBundle) {
      // Remove any older [expense-demo] subs before adding the ₹2,000 bundle
      await db.insert(subscriptions).values([
        {
          userId,
          subscriptionName: 'Demo Cloud Plan',
          amountPaise: 120_000, // ₹1,200
          currency: 'INR',
          billingCycle: 'monthly',
          category: 'Cloud Storage',
          nextRenewalDate: dueDate,
          originalBillingDay: Number(dueDate.slice(8, 10)),
          status: 'active',
          paymentMethod: 'UPI',
          autoRenewal: true,
          notes: '[expense-demo] Sample upcoming subscription (₹2,000 total bundle)',
          remindersEnabled: false,
          reminderPreferences: {
            presetDays: [7],
            customDays: [],
            customDateTimes: [],
            notificationTime: '09:00',
            timezone: tz,
            useCustomTime: false,
          },
          isDemo: true,
        },
        {
          userId,
          subscriptionName: 'Demo Streaming Pack',
          amountPaise: 80_000, // ₹800
          currency: 'INR',
          billingCycle: 'monthly',
          category: 'Entertainment',
          nextRenewalDate: dueDate,
          originalBillingDay: Number(dueDate.slice(8, 10)),
          status: 'active',
          paymentMethod: 'UPI',
          autoRenewal: true,
          notes: '[expense-demo] Sample upcoming subscription (₹2,000 total bundle)',
          remindersEnabled: false,
          reminderPreferences: {
            presetDays: [7],
            customDays: [],
            customDateTimes: [],
            notificationTime: '09:00',
            timezone: tz,
            useCustomTime: false,
          },
          isDemo: true,
        },
      ]);
    }
  }

  const ctx = await fetchUserExpenseContext(userId);
  return ctx.summary;
}

export async function resetExpenseDemoData(userId: number): Promise<void> {
  await db.delete(expenses).where(and(eq(expenses.userId, userId), eq(expenses.isDemo, true)));
  await db.delete(recurringExpenses).where(and(eq(recurringExpenses.userId, userId), eq(recurringExpenses.isDemo, true)));
  await db.delete(categoryBudgets).where(and(eq(categoryBudgets.userId, userId), eq(categoryBudgets.isDemo, true)));
  await db.delete(expenseAlertHistory).where(and(eq(expenseAlertHistory.userId, userId), eq(expenseAlertHistory.isDemo, true)));
  await db.delete(budgets).where(and(eq(budgets.userId, userId), eq(budgets.isDemo, true)));
  // Also clean up [expense-demo] subscription rows without touching any other subscriptions
  const userSubs = await db
    .select({ id: subscriptions.id, notes: subscriptions.notes })
    .from(subscriptions)
    .where(and(eq(subscriptions.userId, userId), eq(subscriptions.isDemo, true)));
  for (const s of userSubs) {
    if (s.notes?.includes('[expense-demo]')) {
      await db.delete(subscriptions).where(eq(subscriptions.id, s.id));
    }
  }
}

/**
 * Background scheduler tick for Daily, Weekly, Monthly, and 1-Minute Demo Test Reports.
 * Safe to invoke every 15–30s inside server.ts; sends zero messages unless due.
 */
let isProcessingReports = false;

export async function processScheduledExpenseReports(): Promise<void> {
  if (isProcessingReports) return;
  isProcessingReports = true;
  try {
    const allPrefs = await db.select().from(expenseNotificationPrefs);
    if (allPrefs.length === 0) return;

    const now = new Date();
    for (const pref of allPrefs) {
      try {
        const tz = pref.timezone || DEFAULT_TIMEZONE;
        const today = getTodayInTimezone(tz, now);
        const currentHHmm = getCurrentTimeInTimezone(tz, now);
        const dow = getDayOfWeekInTimezone(tz, now);

        const wantsTest = pref.pendingTestReportAt && pref.pendingTestReportAt.getTime() <= now.getTime();
        const wantsDaily =
          pref.dailyReportEnabled &&
          pref.lastDailyReportDate !== today &&
          currentHHmm >= pref.dailyReportTime;
        const wantsWeekly =
          pref.weeklyReportEnabled &&
          dow === pref.weeklyReportDay &&
          pref.lastWeeklyReportDate !== today &&
          currentHHmm >= pref.weeklyReportTime;

        const [budgetRow] = await db.select().from(budgets).where(eq(budgets.userId, pref.userId)).limit(1);
        const bounds = getBudgetPeriodBounds(budgetRow?.budgetResetDay ?? 1, tz, now);
        const isLastDayOfPeriod = today === bounds.periodEnd;
        const wantsMonthly =
          pref.monthlyReportEnabled &&
          isLastDayOfPeriod &&
          pref.lastMonthlyReportDate !== today &&
          currentHHmm >= pref.monthlyReportTime;

        if (!wantsTest && !wantsDaily && !wantsWeekly && !wantsMonthly) continue;

        const [conn] = await db
          .select()
          .from(telegramConnections)
          .where(and(eq(telegramConnections.userId, pref.userId), eq(telegramConnections.connectionStatus, 'connected')))
          .limit(1);
        const [u] = await db.select().from(users).where(eq(users.id, pref.userId)).limit(1);
        if (!conn || !u || !u.telegramNotificationsEnabled) {
          if (wantsTest) {
            await db
              .update(expenseNotificationPrefs)
              .set({ pendingTestReportAt: null, updatedAt: new Date() })
              .where(eq(expenseNotificationPrefs.userId, pref.userId));
          }
          continue;
        }

        const ctx = await fetchUserExpenseContext(pref.userId);

        if (wantsTest) {
          const text = `🧪 Scheduled 1-Minute Demo Report\n\n${buildDailyReportText(ctx)}`;
          const res = await sendTelegramMessage({
            chatId: conn.telegramChatId,
            text,
            inlineKeyboard: [[{ text: 'Open Monthly Report', callback_data: 'exp:monthly' }]],
          });
          await db
            .insert(expenseAlertHistory)
            .values({
              userId: pref.userId,
              alertType: 'test',
              budgetPeriod: ctx.summary.periodKey,
              uniqueAlertKey: `testrpt:${pref.userId}:${Date.now()}`,
              message: text,
              deliveryStatus: res.ok ? 'sent' : 'failed',
              errorMessage: res.error ?? null,
              isDemo: true,
            })
            .onConflictDoNothing();
          await db
            .update(expenseNotificationPrefs)
            .set({ pendingTestReportAt: null, updatedAt: new Date() })
            .where(eq(expenseNotificationPrefs.userId, pref.userId));
        }

        if (wantsDaily) {
          const text = buildDailyReportText(ctx);
          const res = await sendTelegramMessage({ chatId: conn.telegramChatId, text });
          await db
            .insert(expenseAlertHistory)
            .values({
              userId: pref.userId,
              alertType: 'daily_report',
              budgetPeriod: ctx.summary.periodKey,
              uniqueAlertKey: `daily:${pref.userId}:${today}`,
              message: text,
              deliveryStatus: res.ok ? 'sent' : 'failed',
              errorMessage: res.error ?? null,
            })
            .onConflictDoNothing();
          await db
            .update(expenseNotificationPrefs)
            .set({ lastDailyReportDate: today, updatedAt: new Date() })
            .where(eq(expenseNotificationPrefs.userId, pref.userId));
        }

        if (wantsWeekly) {
          const text = buildWeeklyReportText(ctx);
          const res = await sendTelegramMessage({ chatId: conn.telegramChatId, text });
          await db
            .insert(expenseAlertHistory)
            .values({
              userId: pref.userId,
              alertType: 'weekly_report',
              budgetPeriod: ctx.summary.periodKey,
              uniqueAlertKey: `weekly:${pref.userId}:${today}`,
              message: text,
              deliveryStatus: res.ok ? 'sent' : 'failed',
              errorMessage: res.error ?? null,
            })
            .onConflictDoNothing();
          await db
            .update(expenseNotificationPrefs)
            .set({ lastWeeklyReportDate: today, updatedAt: new Date() })
            .where(eq(expenseNotificationPrefs.userId, pref.userId));
        }

        if (wantsMonthly) {
          const text = buildMonthlyReportText(ctx);
          const res = await sendTelegramMessage({ chatId: conn.telegramChatId, text });
          await db
            .insert(expenseAlertHistory)
            .values({
              userId: pref.userId,
              alertType: 'monthly_report',
              budgetPeriod: ctx.summary.periodKey,
              uniqueAlertKey: `monthlyrpt:${pref.userId}:${today}`,
              message: text,
              deliveryStatus: res.ok ? 'sent' : 'failed',
              errorMessage: res.error ?? null,
            })
            .onConflictDoNothing();
          await db
            .update(expenseNotificationPrefs)
            .set({ lastMonthlyReportDate: today, updatedAt: new Date() })
            .where(eq(expenseNotificationPrefs.userId, pref.userId));
        }
      } catch (innerErr) {
        console.error('Scheduled expense report user error:', innerErr);
      }
    }
  } catch (err) {
    console.error('processScheduledExpenseReports error:', err);
  } finally {
    isProcessingReports = false;
  }
}
