import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  budgets,
  categoryBudgets,
  expenseNotificationPrefs,
  expenses,
  recurringExpenses,
  telegramProcessedUpdates,
  telegramSessions,
  users,
} from '../db/schema.ts';
import {
  addDaysToDateOnly,
  DEFAULT_TIMEZONE,
  formatCurrencyFromPaise,
  formatReadableDate,
  formatReadableShortDate,
  getTodayInTimezone,
  isSafeHttpUrl,
  rupeesToPaise,
} from '../shared/calculations.ts';
import {
  advanceRecurringExpenseDate,
  checkPurchaseAffordability,
  detectExpenseCategory,
  getCurrentWeekRange,
  parseQuickExpenseText,
} from '../shared/expense-calculations.ts';
import {
  EXPENSE_CATEGORIES,
  type ExpensePaymentMethod,
} from '../shared/types.ts';
import {
  buildDailyReportText,
  buildMonthlyReportText,
  buildWeeklyReportText,
  createExpenseRecord,
  evaluateAndSendBudgetAlerts,
  fetchUserExpenseContext,
  generateExpensesCsv,
  getOrCreateExpensePrefs,
} from './expense-engine.ts';
import {
  answerCallbackQuery,
  getTelegramEnvConfig,
  sendTelegramDocument,
  sendTelegramMessage,
  type InlineKeyboardButton,
} from './telegram.ts';

const DB_SESSION_TTL_MS = 20 * 60 * 1000;

const QUICK_CATEGORIES: Array<{ label: string; value: string }> = [
  { label: '🍔 Food', value: 'Food & Dining' },
  { label: '🚗 Transport', value: 'Transportation' },
  { label: '🛍 Shopping', value: 'Shopping' },
  { label: '📚 Education', value: 'Education' },
  { label: '🎬 Movies', value: 'Entertainment' },
  { label: '⛽ Fuel', value: 'Fuel' },
  { label: '🏥 Health', value: 'Healthcare' },
  { label: '🛒 Groceries', value: 'Groceries' },
  { label: '📱 Recharge', value: 'Mobile Recharge' },
  { label: '📦 Other', value: 'Other' },
];

const QUICK_PAYMENTS: ExpensePaymentMethod[] = ['Cash', 'UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Wallet', 'Other'];

export async function claimTelegramUpdate(updateId: number | string | undefined): Promise<boolean> {
  if (updateId === undefined || updateId === null) return true;
  const key = String(updateId);
  try {
    const inserted = await db
      .insert(telegramProcessedUpdates)
      .values({ updateId: key, processingStatus: 'processed' })
      .onConflictDoNothing()
      .returning({ updateId: telegramProcessedUpdates.updateId });
    return inserted.length > 0;
  } catch {
    return true;
  }
}

export async function getDbSession(chatId: string, userId: number) {
  const [row] = await db
    .select()
    .from(telegramSessions)
    .where(and(eq(telegramSessions.telegramChatId, chatId), eq(telegramSessions.userId, userId)))
    .limit(1);
  if (!row) return null;
  if (row.expiresAt.getTime() < Date.now()) {
    await db.delete(telegramSessions).where(eq(telegramSessions.telegramChatId, chatId));
    return null;
  }
  return row;
}

export async function saveDbSession(params: {
  chatId: string;
  userId: number;
  sessionKind: string;
  currentStep: string;
  temporaryData: Record<string, unknown>;
}) {
  const expiresAt = new Date(Date.now() + DB_SESSION_TTL_MS);
  await db
    .insert(telegramSessions)
    .values({
      userId: params.userId,
      telegramChatId: params.chatId,
      sessionKind: params.sessionKind,
      currentStep: params.currentStep,
      temporaryData: params.temporaryData,
      expiresAt,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: telegramSessions.telegramChatId,
      set: {
        userId: params.userId,
        sessionKind: params.sessionKind,
        currentStep: params.currentStep,
        temporaryData: params.temporaryData,
        expiresAt,
        updatedAt: new Date(),
      },
    });
}

export async function clearDbSession(chatId: string) {
  await db.delete(telegramSessions).where(eq(telegramSessions.telegramChatId, chatId));
}

function parseRupeesPaise(raw: string): number | null {
  const cleaned = raw.replace(/[₹$,\s]/g, '').replace(/^rs\.?/i, '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const p = rupeesToPaise(cleaned);
  return p >= 100 && p <= 1_000_000_000 ? p : null;
}

function parseDateFlexible(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let y = 0, mo = 0, d = 0;
  if (m) {
    y = Number(m[1]); mo = Number(m[2]); d = Number(m[3]);
  } else {
    m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (!m) return null;
    d = Number(m[1]); mo = Number(m[2]); y = Number(m[3]);
  }
  if (y < 2020 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== mo || dt.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function buildUnifiedMenuKeyboard(): InlineKeyboardButton[][] {
  const cfg = getTelegramEnvConfig();
  const rows: InlineKeyboardButton[][] = [
    [{ text: '💸 Expense Tracker', callback_data: 'nav:expenses' }],
    [{ text: '🔄 Subscription Tracker', callback_data: 'nav:subscriptions' }],
    [
      { text: '⚙️ Settings', callback_data: 'cmd:settings' },
      { text: '❓ Help', callback_data: 'cmd:help' },
    ],
  ];
  if (cfg.appBaseUrl && isSafeHttpUrl(cfg.appBaseUrl)) {
    rows.push([{ text: '🌐 Open Website', url: cfg.appBaseUrl }]);
  }
  return rows;
}

export function buildExpenseMenuKeyboard(): InlineKeyboardButton[][] {
  return [
    [
      { text: '➕ Add Expense', callback_data: 'exp:add' },
      { text: '📋 Expenses', callback_data: 'exp:list:0' },
    ],
    [
      { text: '📅 Today', callback_data: 'exp:today' },
      { text: '📆 This Month', callback_data: 'exp:monthly' },
    ],
    [
      { text: '💰 Budget', callback_data: 'bud:view' },
      { text: '💵 Balance', callback_data: 'bud:balance' },
    ],
    [
      { text: '📊 Analytics', callback_data: 'exp:analytics' },
      { text: '🛒 Can I Buy?', callback_data: 'buy:start' },
    ],
    [
      { text: '🔔 Alerts', callback_data: 'alrt:menu' },
      { text: '📥 Reports', callback_data: 'rpt:menu' },
    ],
    [{ text: '🔄 Switch to Subscriptions', callback_data: 'nav:subscriptions' }],
    [{ text: '⬅️ Back to Main Menu', callback_data: 'cmd:menu' }],
  ];
}

export async function sendExpenseSectionMenu(chatId: string, user: typeof users.$inferSelect) {
  const ctx = await fetchUserExpenseContext(user.id);
  const { summary } = ctx;
  const cur = summary.currency;
  const statusEmoji = summary.safeToSpendPaise < 0 ? '🚨' : summary.percentBudgetUsed >= 80 ? '⚠️' : '🟢';

  const text = [
    '💸 Expense Tracker',
    '──────────────────',
    `💰 Monthly Budget: ${summary.monthlyBudgetPaise > 0 ? formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur) : 'Not set (/setbudget)'}`,
    `💸 Total Spent: ${formatCurrencyFromPaise(summary.totalExpensesPaise, cur)}${summary.monthlyBudgetPaise > 0 ? ` (${summary.percentBudgetUsed}%)` : ''}`,
    `💵 Remaining: ${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}`,
    `🔄 Upcoming Reserved: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
    `${statusEmoji} ${summary.safeToSpendPaise < 0 ? 'Shortfall' : 'Safe to Spend'}: ${formatCurrencyFromPaise(Math.abs(summary.safeToSpendPaise), cur)}`,
    `🎯 Safe Daily Limit: ${formatCurrencyFromPaise(summary.safeDailyLimitPaise, cur)}/day`,
    '',
    'Choose an Expense Tracker action:',
  ].join('\n');

  await sendTelegramMessage({
    chatId,
    text,
    inlineKeyboard: buildExpenseMenuKeyboard(),
  });
}

export async function sendUnifiedWelcomeMenu(chatId: string, user: typeof users.$inferSelect) {
  const ctx = await fetchUserExpenseContext(user.id);
  const { summary } = ctx;
  const cur = summary.currency;
  const firstName = user.fullName.split(' ')[0] || 'there';

  const activeSubs = ctx.subscriptions.filter((s) => s.status === 'active');
  const sortedSubs = [...activeSubs].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
  const nextSub = sortedSubs[0] ?? null;
  const expStatusEmoji = summary.safeToSpendPaise < 0 ? '🚨' : summary.percentBudgetUsed >= 80 ? '⚠️' : '🟢';

  const text = [
    `👋 Welcome back, ${firstName}!`,
    'Choose a section to open its tools:',
    '',
    '💸 Expense Tracker',
    `• Budget: ${summary.monthlyBudgetPaise > 0 ? formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur) : 'Not set'} · Spent: ${formatCurrencyFromPaise(summary.totalExpensesPaise, cur)}`,
    `• ${expStatusEmoji} ${summary.safeToSpendPaise < 0 ? 'Shortfall' : 'Safe to Spend'}: ${formatCurrencyFromPaise(Math.abs(summary.safeToSpendPaise), cur)}`,
    '',
    '🔄 Subscription Tracker',
    `• Active Plans: ${activeSubs.length} · Upcoming (period): ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
    nextSub
      ? `• Next Renewal: ${nextSub.subscriptionName} (${formatReadableShortDate(nextSub.nextRenewalDate)})`
      : '• Next Renewal: None scheduled',
    '',
    'Select a tracker below:',
  ].join('\n');

  await sendTelegramMessage({
    chatId,
    text,
    inlineKeyboard: buildUnifiedMenuKeyboard(),
  });
}

async function promptExpenseWizardStep(
  chatId: string,
  user: typeof users.$inferSelect,
  step: string,
  draft: Record<string, unknown>,
) {
  const tz = user.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);
  const yesterday = addDaysToDateOnly(today, -1);

  if (step === 'amount') {
    await sendTelegramMessage({
      chatId,
      text: '💰 Enter the expense amount in ₹ (e.g. 250 or 1299.50):',
      inlineKeyboard: [
        [
          { text: '₹100', callback_data: 'exp:amt:100' },
          { text: '₹250', callback_data: 'exp:amt:250' },
          { text: '₹500', callback_data: 'exp:amt:500' },
          { text: '₹1000', callback_data: 'exp:amt:1000' },
        ],
        [
          { text: '❌ Cancel', callback_data: 'exp:cancel' },
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
        ],
      ],
    });
    return;
  }

  if (step === 'category') {
    const kb: InlineKeyboardButton[][] = [];
    for (let i = 0; i < QUICK_CATEGORIES.length; i += 2) {
      kb.push([
        { text: QUICK_CATEGORIES[i].label, callback_data: `exp:cat:${i}` },
        ...(QUICK_CATEGORIES[i + 1]
          ? [{ text: QUICK_CATEGORIES[i + 1].label, callback_data: `exp:cat:${i + 1}` }]
          : []),
      ]);
    }
    kb.push([
      { text: '⬅ Back', callback_data: 'exp:step:amount' },
      { text: '❌ Cancel', callback_data: 'exp:cancel' },
    ]);
    await sendTelegramMessage({
      chatId,
      text: `📂 Select a category for ${draft.amountPaise ? formatCurrencyFromPaise(Number(draft.amountPaise)) : 'this expense'}:`,
      inlineKeyboard: kb,
    });
    return;
  }

  if (step === 'title') {
    await sendTelegramMessage({
      chatId,
      text: `📝 Enter the expense name (e.g. Pizza, Petrol, Coffee):`,
      inlineKeyboard: [
        [
          { text: '⬅ Back', callback_data: 'exp:step:category' },
          { text: '❌ Cancel', callback_data: 'exp:cancel' },
        ],
      ],
    });
    return;
  }

  if (step === 'payment') {
    await sendTelegramMessage({
      chatId,
      text: '💳 Select payment method:',
      inlineKeyboard: [
        [
          { text: 'UPI', callback_data: 'exp:pay:UPI' },
          { text: 'Cash', callback_data: 'exp:pay:Cash' },
          { text: 'Credit Card', callback_data: 'exp:pay:Credit Card' },
        ],
        [
          { text: 'Debit Card', callback_data: 'exp:pay:Debit Card' },
          { text: 'Net Banking', callback_data: 'exp:pay:Net Banking' },
          { text: 'Other', callback_data: 'exp:pay:Other' },
        ],
        [
          { text: '⬅ Back', callback_data: 'exp:step:title' },
          { text: '❌ Cancel', callback_data: 'exp:cancel' },
        ],
      ],
    });
    return;
  }

  if (step === 'date') {
    await sendTelegramMessage({
      chatId,
      text: '📅 Select expense date (or type YYYY-MM-DD):',
      inlineKeyboard: [
        [
          { text: 'Today', callback_data: `exp:date:${today}` },
          { text: 'Yesterday', callback_data: `exp:date:${yesterday}` },
        ],
        [
          { text: '⬅ Back', callback_data: 'exp:step:payment' },
          { text: '❌ Cancel', callback_data: 'exp:cancel' },
        ],
      ],
    });
    return;
  }

  // Confirmation step with automatic Large Expense Warning check!
  const ctx = await fetchUserExpenseContext(user.id);
  const amountPaise = Number(draft.amountPaise || 0);
  const largeThreshold = ctx.budget?.largeExpenseThresholdPaise ?? 200_000;
  const isLarge = ctx.prefs.largeExpenseAlerts && amountPaise >= largeThreshold;
  const pctOfBudget =
    ctx.summary.monthlyBudgetPaise > 0
      ? ((amountPaise / ctx.summary.monthlyBudgetPaise) * 100).toFixed(1)
      : null;
  const remainingAfter = ctx.summary.remainingBudgetPaise - amountPaise;

  const lines = [
    isLarge ? '⚠️ Large Expense Detected — Please Confirm' : 'Please confirm your expense:',
    '',
    `📝 Expense: ${String(draft.title || 'Expense')}`,
    `💰 Amount: ${formatCurrencyFromPaise(amountPaise)}`,
    `📂 Category: ${String(draft.category || 'Other')}`,
    `💳 Payment: ${String(draft.paymentMethod || 'UPI')}`,
    `📅 Date: ${draft.expenseDate === today ? 'Today' : draft.expenseDate === yesterday ? 'Yesterday' : formatReadableShortDate(String(draft.expenseDate || today))}`,
  ];
  if (isLarge && ctx.summary.monthlyBudgetPaise > 0) {
    lines.push('');
    if (pctOfBudget) lines.push(`This represents ${pctOfBudget}% of your monthly budget.`);
    lines.push(`Remaining Budget After Purchase: ${formatCurrencyFromPaise(remainingAfter)}`);
  }

  await sendTelegramMessage({
    chatId,
    text: lines.join('\n'),
    inlineKeyboard: [
      [
        { text: '✅ Confirm Expense', callback_data: 'exp:save' },
        { text: '✏️ Edit Category', callback_data: 'exp:step:category' },
      ],
      [
        { text: '✏️ Edit Amount', callback_data: 'exp:step:amount' },
        { text: '❌ Cancel', callback_data: 'exp:cancel' },
      ],
    ],
  });
}

async function sendExpenseListPage(chatId: string, user: typeof users.$inferSelect, page: number) {
  const pageSize = 5;
  const allExp = await db
    .select()
    .from(expenses)
    .where(eq(expenses.userId, user.id))
    .orderBy(desc(expenses.expenseDate), desc(expenses.id));

  if (allExp.length === 0) {
    await sendTelegramMessage({
      chatId,
      text: '📋 No expenses recorded yet.\nTap "➕ Add Expense" or send something like "250 pizza".',
      inlineKeyboard: [
        [{ text: '➕ Add Expense', callback_data: 'exp:add' }],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return;
  }

  const totalPages = Math.max(1, Math.ceil(allExp.length / pageSize));
  const safePage = Math.max(0, Math.min(totalPages - 1, page));
  const slice = allExp.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const lines = slice.map(
    (e, i) => `${i + 1}. ${e.title} — ${formatCurrencyFromPaise(e.amountPaise, e.currency)} (${e.category} · ${formatReadableShortDate(e.expenseDate)})`,
  );

  const numRow: InlineKeyboardButton[] = slice.map((e, i) => ({
    text: `${i + 1}`,
    callback_data: `exp:view:${e.id}`,
  }));
  const navRow: InlineKeyboardButton[] = [];
  if (safePage > 0) navRow.push({ text: '⬅ Previous', callback_data: `exp:list:${safePage - 1}` });
  if (safePage + 1 < totalPages) navRow.push({ text: 'Next ➡', callback_data: `exp:list:${safePage + 1}` });
  navRow.push({ text: '⬅️ Expense Menu', callback_data: 'nav:expenses' });
  navRow.push({ text: '🏠 Main Menu', callback_data: 'cmd:menu' });

  await sendTelegramMessage({
    chatId,
    text: [
      `📋 Recent Expenses (Page ${safePage + 1}/${totalPages})`,
      '',
      ...lines,
      '',
      'Tap a number to view, edit, or delete:',
    ].join('\n'),
    inlineKeyboard: [numRow, navRow],
  });
}

async function sendExpenseDetailCard(chatId: string, userId: number, expenseId: number) {
  const [e] = await db
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, expenseId), eq(expenses.userId, userId)))
    .limit(1);
  if (!e) {
    await sendTelegramMessage({
      chatId,
      text: 'Expense not found.',
      inlineKeyboard: [[{ text: '📋 Expenses', callback_data: 'exp:list:0' }]],
    });
    return;
  }
  await sendTelegramMessage({
    chatId,
    text: [
      '💸 Expense Details',
      '',
      `Name: ${e.title}`,
      `Amount: ${formatCurrencyFromPaise(e.amountPaise, e.currency)}`,
      `Category: ${e.category}`,
      `Payment: ${e.paymentMethod}`,
      `Date: ${formatReadableDate(e.expenseDate)}`,
      `Source: ${e.source}`,
      ...(e.notes ? [`Notes: ${e.notes}`] : []),
    ].join('\n'),
    inlineKeyboard: [
      [
        { text: '✏️ Edit Amount', callback_data: `exp:ed:${e.id}:amount` },
        { text: '✏️ Edit Name', callback_data: `exp:ed:${e.id}:title` },
      ],
      [
        { text: '📂 Category', callback_data: `exp:ed:${e.id}:category` },
        { text: '💳 Payment', callback_data: `exp:ed:${e.id}:payment` },
      ],
      [
        { text: '📅 Edit Date', callback_data: `exp:ed:${e.id}:date` },
        { text: '🗑 Delete', callback_data: `exp:delask:${e.id}` },
      ],
      [
        { text: '⬅ List', callback_data: 'exp:list:0' },
        { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
        { text: '🏠 Main', callback_data: 'cmd:menu' },
      ],
    ],
  });
}

async function sendBalanceCard(chatId: string, user: typeof users.$inferSelect) {
  const ctx = await fetchUserExpenseContext(user.id);
  const { summary } = ctx;
  const cur = summary.currency;
  const reservedLines = [
    ...summary.upcomingSubscriptionItems.map((s) => `• ${s.name}: ${formatCurrencyFromPaise(s.amountPaise, cur)}`),
    ...summary.upcomingRecurringItems.map((r) => `• ${r.name}: ${formatCurrencyFromPaise(r.amountPaise, cur)}`),
  ];

  await sendTelegramMessage({
    chatId,
    text: [
      '💰 Financial Balance (Budget Estimate)',
      '',
      `Monthly Budget: ${formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur)}`,
      `Total Expenses: ${formatCurrencyFromPaise(summary.totalExpensesPaise, cur)}`,
      `Remaining Budget: ${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}`,
      '',
      'Reserved Unpaid Payments:',
      ...(reservedLines.length ? reservedLines : ['• None due inside this budget period']),
      `Total Reserved: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
      '',
      `${summary.safeToSpendPaise < 0 ? '🚨 Expected Shortfall' : '🟢 Safe to Spend'}: ${formatCurrencyFromPaise(Math.abs(summary.safeToSpendPaise), cur)}`,
      `📅 Remaining Days (incl. today): ${summary.remainingDaysInclusive}`,
      `🎯 Safe Daily Limit: ${formatCurrencyFromPaise(summary.safeDailyLimitPaise, cur)}/day`,
      '',
      '(Note: Budget estimate based on recorded entries, not your bank balance.)',
    ].join('\n'),
    inlineKeyboard: [
      [
        { text: '⏰ Upcoming', callback_data: 'cmd:upcoming' },
        { text: '🛒 Check Purchase', callback_data: 'buy:start' },
      ],
      [
        { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
        { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
      ],
    ],
  });
}

async function sendAffordabilityCard(
  chatId: string,
  user: typeof users.$inferSelect,
  pricePaise: number,
  item: string,
) {
  const ctx = await fetchUserExpenseContext(user.id);
  const category = detectExpenseCategory(item);
  const res = checkPurchaseAffordability({ item, pricePaise, category, summary: ctx.summary });
  const cur = ctx.summary.currency;
  const badge =
    res.status === 'GREEN' ? '🟢' : res.status === 'YELLOW' ? '🟡' : '🚨';

  await saveDbSession({
    chatId,
    userId: user.id,
    sessionKind: 'afford_add',
    currentStep: 'confirm',
    temporaryData: {
      title: item,
      amountPaise: pricePaise,
      category: category || 'Shopping',
      paymentMethod: 'UPI',
      expenseDate: getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE),
    },
  });

  await sendTelegramMessage({
    chatId,
    text: [
      '🛒 Purchase Affordability Check',
      '',
      `Item: ${res.item}`,
      `Price: ${formatCurrencyFromPaise(res.pricePaise, cur)}`,
      '',
      `💰 Remaining Budget: ${formatCurrencyFromPaise(res.remainingBudgetPaise, cur)}`,
      `🔄 Reserved Payments: ${formatCurrencyFromPaise(res.reservedPaymentsPaise, cur)}`,
      `🟢 Safe Available Amount: ${formatCurrencyFromPaise(res.safeAvailablePaise, cur)}`,
      '',
      `${badge} ${res.headline}`,
      res.explanation,
      '',
      `Recommended maximum amount: ${formatCurrencyFromPaise(res.recommendedMaxPaise, cur)}`,
    ].join('\n'),
    inlineKeyboard: [
      [
        { text: '✅ Add as Expense', callback_data: 'buy:confirm_add' },
        { text: '❌ Cancel', callback_data: 'exp:cancel' },
      ],
      [
        { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
        { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
      ],
    ],
  });
}

/**
 * Handles Expense Tracker inline callbacks (`exp:`, `bud:`, `rpt:`, `alrt:`, `buy:`).
 * Returns true if the callback was handled.
 */
export async function handleExpenseCallback(params: {
  chatId: string;
  user: typeof users.$inferSelect;
  callbackId: string;
  data: string;
}): Promise<boolean> {
  const { chatId, user, callbackId, data } = params;
  const tz = user.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);

  if (data === 'nav:expenses' || data === 'exp:menu') {
    await clearDbSession(chatId);
    await answerCallbackQuery(callbackId);
    await sendExpenseSectionMenu(chatId, user);
    return true;
  }

  if (data === 'exp:cancel') {
    await clearDbSession(chatId);
    await answerCallbackQuery(callbackId, 'Cancelled');
    await sendExpenseSectionMenu(chatId, user);
    return true;
  }

  if (data === 'exp:add') {
    await clearDbSession(chatId);
    await saveDbSession({ chatId, userId: user.id, sessionKind: 'exp_add', currentStep: 'amount', temporaryData: {} });
    await answerCallbackQuery(callbackId);
    await promptExpenseWizardStep(chatId, user, 'amount', {});
    return true;
  }

  if (data.startsWith('exp:step:')) {
    const step = data.slice('exp:step:'.length);
    const session = await getDbSession(chatId, user.id);
    if (!session || session.sessionKind !== 'exp_add') {
      await answerCallbackQuery(callbackId, 'Session expired.');
      return true;
    }
    await saveDbSession({
      chatId,
      userId: user.id,
      sessionKind: 'exp_add',
      currentStep: step,
      temporaryData: session.temporaryData,
    });
    await answerCallbackQuery(callbackId);
    await promptExpenseWizardStep(chatId, user, step, session.temporaryData);
    return true;
  }

  if (data.startsWith('exp:amt:')) {
    const rupees = Number(data.slice('exp:amt:'.length));
    const session = await getDbSession(chatId, user.id);
    if (!session || session.sessionKind !== 'exp_add') {
      await answerCallbackQuery(callbackId, 'Session expired.');
      return true;
    }
    const nextDraft = { ...session.temporaryData, amountPaise: Math.round(rupees * 100) };
    await saveDbSession({ chatId, userId: user.id, sessionKind: 'exp_add', currentStep: 'category', temporaryData: nextDraft });
    await answerCallbackQuery(callbackId, `₹${rupees}`);
    await promptExpenseWizardStep(chatId, user, 'category', nextDraft);
    return true;
  }

  if (data.startsWith('exp:cat:')) {
    const idx = Number(data.slice('exp:cat:'.length));
    const picked = QUICK_CATEGORIES[idx]?.value || 'Other';
    const session = await getDbSession(chatId, user.id);
    if (!session) {
      await answerCallbackQuery(callbackId, 'Session expired.');
      return true;
    }
    if (session.sessionKind === 'exp_edit' && session.temporaryData.expenseId) {
      const expId = Number(session.temporaryData.expenseId);
      await db.update(expenses).set({ category: picked, updatedAt: new Date() }).where(and(eq(expenses.id, expId), eq(expenses.userId, user.id)));
      await clearDbSession(chatId);
      await answerCallbackQuery(callbackId, `Updated: ${picked}`);
      void evaluateAndSendBudgetAlerts(user.id, { triggerCategory: picked });
      await sendExpenseDetailCard(chatId, user.id, expId);
      return true;
    }
    const nextDraft: Record<string, unknown> = { ...session.temporaryData, category: picked };
    const nextStep = nextDraft.title ? 'confirm' : 'title';
    await saveDbSession({ chatId, userId: user.id, sessionKind: 'exp_add', currentStep: nextStep, temporaryData: nextDraft });
    await answerCallbackQuery(callbackId, picked);
    await promptExpenseWizardStep(chatId, user, nextStep, nextDraft);
    return true;
  }

  if (data.startsWith('exp:pay:')) {
    const method = data.slice('exp:pay:'.length) as ExpensePaymentMethod;
    const session = await getDbSession(chatId, user.id);
    if (!session) {
      await answerCallbackQuery(callbackId, 'Session expired.');
      return true;
    }
    if (session.sessionKind === 'exp_edit' && session.temporaryData.expenseId) {
      const expId = Number(session.temporaryData.expenseId);
      await db.update(expenses).set({ paymentMethod: method, updatedAt: new Date() }).where(and(eq(expenses.id, expId), eq(expenses.userId, user.id)));
      await clearDbSession(chatId);
      await answerCallbackQuery(callbackId, `Updated: ${method}`);
      await sendExpenseDetailCard(chatId, user.id, expId);
      return true;
    }
    const nextDraft = { ...session.temporaryData, paymentMethod: method };
    await saveDbSession({ chatId, userId: user.id, sessionKind: 'exp_add', currentStep: 'date', temporaryData: nextDraft });
    await answerCallbackQuery(callbackId, method);
    await promptExpenseWizardStep(chatId, user, 'date', nextDraft);
    return true;
  }

  if (data.startsWith('exp:date:')) {
    const dStr = parseDateFlexible(data.slice('exp:date:'.length));
    const session = await getDbSession(chatId, user.id);
    if (!session || !dStr) {
      await answerCallbackQuery(callbackId, 'Session expired or invalid date.');
      return true;
    }
    const nextDraft = { ...session.temporaryData, expenseDate: dStr };
    await saveDbSession({ chatId, userId: user.id, sessionKind: 'exp_add', currentStep: 'confirm', temporaryData: nextDraft });
    await answerCallbackQuery(callbackId, formatReadableShortDate(dStr));
    await promptExpenseWizardStep(chatId, user, 'confirm', nextDraft);
    return true;
  }

  if (data === 'exp:save' || data === 'buy:confirm_add') {
    const session = await getDbSession(chatId, user.id);
    if (!session || !session.temporaryData.amountPaise) {
      await answerCallbackQuery(callbackId, 'Session expired.');
      return true;
    }
    const d = session.temporaryData;
    await clearDbSession(chatId);
    await answerCallbackQuery(callbackId, 'Saving expense...');
    const saved = await createExpenseRecord({
      userId: user.id,
      title: String(d.title || 'Expense'),
      amountPaise: Number(d.amountPaise),
      category: String(d.category || 'Other'),
      paymentMethod: (d.paymentMethod as ExpensePaymentMethod) || 'UPI',
      expenseDate: String(d.expenseDate || today),
      source: 'telegram',
    });
    const s = saved.summary;
    const cur = s.currency;
    await sendTelegramMessage({
      chatId,
      text: [
        '✅ Expense Added Successfully!',
        '',
        `📝 ${saved.expense.title} — ${formatCurrencyFromPaise(saved.expense.amountPaise, cur)}`,
        `📂 ${saved.expense.category} · ${saved.expense.paymentMethod}`,
        '',
        '📊 Updated Financial Summary',
        `💸 Monthly Expenses: ${formatCurrencyFromPaise(s.totalExpensesPaise, cur)}`,
        `💰 Monthly Budget: ${formatCurrencyFromPaise(s.monthlyBudgetPaise, cur)}`,
        `💵 Remaining Budget: ${formatCurrencyFromPaise(s.remainingBudgetPaise, cur)}`,
        `🔄 Upcoming Payments: ${formatCurrencyFromPaise(s.totalReservedPaise, cur)}`,
        `${s.safeToSpendPaise < 0 ? '🚨 Expected Shortfall' : '🟢 Safe to Spend'}: ${formatCurrencyFromPaise(Math.abs(s.safeToSpendPaise), cur)}`,
        ...(s.monthlyBudgetPaise > 0
          ? [`\n${s.percentBudgetUsed >= 80 ? '⚠️' : '📈'} You have used ${s.percentBudgetUsed}% of your monthly budget.`]
          : []),
        ...(() => {
          const cat = String(saved.expense.category || '').toLowerCase();
          if (cat.includes('health') || cat.includes('medical') || cat.includes('education')) return [];
          if (s.monthlyBudgetPaise > 0 && s.percentBudgetUsed > 100) return ['\n💀 "Bhai, bas kar! Budget se bahar ja raha hai."'];
          if (s.monthlyBudgetPaise > 0 && s.percentBudgetUsed >= 90) return ['\n😰 "Bas bhai bas! Wallet ko bhi aaram chahiye."'];
          if (cat.includes('food') || cat.includes('dining')) return ['\n💸 "Pet full, wallet thoda empty!"'];
          if (cat.includes('shop')) return ['\n🛍️ "Cart khali, wallet bhi!"'];
          return [];
        })(),
      ].join('\n'),
      inlineKeyboard: [
        [
          { text: '➕ Add Another', callback_data: 'exp:add' },
          { text: '📊 Dashboard', callback_data: 'exp:monthly' },
        ],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (data.startsWith('exp:list:')) {
    await answerCallbackQuery(callbackId);
    const page = Number(data.slice('exp:list:'.length)) || 0;
    await sendExpenseListPage(chatId, user, page);
    return true;
  }

  if (data.startsWith('exp:view:')) {
    await answerCallbackQuery(callbackId);
    await sendExpenseDetailCard(chatId, user.id, Number(data.slice('exp:view:'.length)));
    return true;
  }

  if (data.startsWith('exp:ed:')) {
    const [, , idStr, field] = data.split(':');
    const expId = Number(idStr);
    await saveDbSession({
      chatId,
      userId: user.id,
      sessionKind: 'exp_edit',
      currentStep: field,
      temporaryData: { expenseId: expId },
    });
    await answerCallbackQuery(callbackId);
    if (field === 'category') {
      const kb: InlineKeyboardButton[][] = [];
      for (let i = 0; i < QUICK_CATEGORIES.length; i += 2) {
        kb.push([
          { text: QUICK_CATEGORIES[i].label, callback_data: `exp:cat:${i}` },
          ...(QUICK_CATEGORIES[i + 1]
            ? [{ text: QUICK_CATEGORIES[i + 1].label, callback_data: `exp:cat:${i + 1}` }]
            : []),
        ]);
      }
      kb.push([{ text: '❌ Cancel', callback_data: 'exp:cancel' }]);
      await sendTelegramMessage({ chatId, text: '📂 Pick the new category:', inlineKeyboard: kb });
    } else if (field === 'payment') {
      await sendTelegramMessage({
        chatId,
        text: '💳 Pick the new payment method:',
        inlineKeyboard: [
          QUICK_PAYMENTS.slice(0, 3).map((m) => ({ text: m, callback_data: `exp:pay:${m}` })),
          QUICK_PAYMENTS.slice(3, 6).map((m) => ({ text: m, callback_data: `exp:pay:${m}` })),
          [{ text: '❌ Cancel', callback_data: 'exp:cancel' }],
        ],
      });
    } else {
      await sendTelegramMessage({
        chatId,
        text:
          field === 'amount'
            ? 'Enter the new amount in ₹ (or /cancel):'
            : field === 'title'
              ? 'Enter the new expense name (or /cancel):'
              : 'Enter the new date (YYYY-MM-DD or DD-MM-YYYY):',
      });
    }
    return true;
  }

  if (data.startsWith('exp:delask:')) {
    const expId = Number(data.slice('exp:delask:'.length));
    const [e] = await db.select().from(expenses).where(and(eq(expenses.id, expId), eq(expenses.userId, user.id))).limit(1);
    if (!e) {
      await answerCallbackQuery(callbackId, 'Not found.');
      return true;
    }
    await answerCallbackQuery(callbackId);
    await sendTelegramMessage({
      chatId,
      text: `Delete "${e.title}" (${formatCurrencyFromPaise(e.amountPaise, e.currency)})?`,
      inlineKeyboard: [
        [
          { text: 'Yes, Delete', callback_data: `exp:delok:${e.id}` },
          { text: 'Keep', callback_data: `exp:view:${e.id}` },
        ],
      ],
    });
    return true;
  }

  if (data.startsWith('exp:delok:')) {
    const expId = Number(data.slice('exp:delok:'.length));
    const [deleted] = await db
      .delete(expenses)
      .where(and(eq(expenses.id, expId), eq(expenses.userId, user.id)))
      .returning({ title: expenses.title });
    await answerCallbackQuery(callbackId, deleted ? 'Deleted' : 'Already deleted');
    await sendTelegramMessage({
      chatId,
      text: deleted ? `🗑 Deleted "${deleted.title}". Budgets recalculated.` : 'Expense already deleted.',
      inlineKeyboard: [
        [{ text: '📋 Expenses', callback_data: 'exp:list:0' }],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (data === 'exp:today') {
    await answerCallbackQuery(callbackId);
    const ctx = await fetchUserExpenseContext(user.id);
    await sendTelegramMessage({
      chatId,
      text: buildDailyReportText(ctx),
      inlineKeyboard: [
        [
          { text: '➕ Add Expense', callback_data: 'exp:add' },
          { text: '📋 Recent', callback_data: 'exp:list:0' },
        ],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (data === 'exp:monthly' || data === 'exp:analytics') {
    await answerCallbackQuery(callbackId);
    const ctx = await fetchUserExpenseContext(user.id);
    await sendTelegramMessage({
      chatId,
      text: buildMonthlyReportText(ctx),
      inlineKeyboard: [
        [
          { text: '📂 Categories', callback_data: 'exp:cats' },
          { text: '📥 Download CSV', callback_data: 'rpt:csv:month' },
        ],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (data === 'exp:cats') {
    await answerCallbackQuery(callbackId);
    await executeExpenseCommand(chatId, user, 'expcategory', '');
    return true;
  }

  if (data === 'bud:view') {
    await answerCallbackQuery(callbackId);
    await executeExpenseCommand(chatId, user, 'budget', '');
    return true;
  }

  if (data === 'bud:balance') {
    await answerCallbackQuery(callbackId);
    await sendBalanceCard(chatId, user);
    return true;
  }

  if (data.startsWith('bud:confirm:')) {
    const newPaise = Number(data.slice('bud:confirm:'.length));
    if (!Number.isFinite(newPaise) || newPaise < 100) {
      await answerCallbackQuery(callbackId, 'Invalid budget.');
      return true;
    }
    await db
      .insert(budgets)
      .values({ userId: user.id, monthlyBudgetPaise: newPaise, currency: user.preferredCurrency || 'INR', timezone: tz })
      .onConflictDoUpdate({
        target: budgets.userId,
        set: { monthlyBudgetPaise: newPaise, updatedAt: new Date() },
      });
    await answerCallbackQuery(callbackId, 'Budget updated!');
    await sendBalanceCard(chatId, user);
    return true;
  }

  if (data === 'buy:start') {
    await answerCallbackQuery(callbackId);
    await sendTelegramMessage({
      chatId,
      text: '🛒 Check if you can afford something before buying!\n\nType:\n/canibuy 2500 headphones\nor\n/canibuy 1000 shoes',
      inlineKeyboard: [
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (data === 'rpt:menu') {
    await answerCallbackQuery(callbackId);
    await sendTelegramMessage({
      chatId,
      text: '📥 Financial Reports & CSV Export\nChoose a report or download period:',
      inlineKeyboard: [
        [
          { text: 'Today Report', callback_data: 'exp:today' },
          { text: 'Monthly Report', callback_data: 'exp:monthly' },
        ],
        [
          { text: 'CSV: Today', callback_data: 'rpt:csv:today' },
          { text: 'CSV: This Week', callback_data: 'rpt:csv:week' },
        ],
        [
          { text: 'CSV: This Month', callback_data: 'rpt:csv:month' },
          { text: 'CSV: This Year', callback_data: 'rpt:csv:year' },
        ],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (data.startsWith('rpt:csv:')) {
    const period = data.slice('rpt:csv:'.length) as 'today' | 'week' | 'month' | 'year';
    await answerCallbackQuery(callbackId, 'Preparing CSV...');
    const { csv, filename, count, totalPaise } = await generateExpensesCsv({ userId: user.id, period });
    const res = await sendTelegramDocument({
      chatId,
      filename,
      content: csv,
      caption: `YaadRakho Expenses (${period}): ${count} transaction(s), total ${formatCurrencyFromPaise(totalPaise)}`,
    });
    if (!res.ok) {
      await sendTelegramMessage({ chatId, text: `Could not send CSV (${res.error || 'error'}).` });
    }
    return true;
  }

  if (data === 'alrt:menu') {
    await answerCallbackQuery(callbackId);
    const prefs = await getOrCreateExpensePrefs(user.id, tz);
    await sendTelegramMessage({
      chatId,
      text: [
        '🔔 Smart Alert & Report Preferences',
        '',
        `Budget Warnings: ${prefs.monthlyBudgetAlerts ? 'ON' : 'OFF'}`,
        `Category Alerts: ${prefs.categoryAlerts ? 'ON' : 'OFF'}`,
        `Large Expense Warnings: ${prefs.largeExpenseAlerts ? 'ON' : 'OFF'}`,
        `Overspending Predictions: ${prefs.predictiveAlerts ? 'ON' : 'OFF'}`,
        `Daily Report (${prefs.dailyReportTime}): ${prefs.dailyReportEnabled ? 'ON' : 'OFF'}`,
        `Weekly Report (${prefs.weeklyReportTime}): ${prefs.weeklyReportEnabled ? 'ON' : 'OFF'}`,
        `Monthly Report (${prefs.monthlyReportTime}): ${prefs.monthlyReportEnabled ? 'ON' : 'OFF'}`,
        '',
        'Commands: /setalert 80 · /largeexpense 2000 · /stop · /enable',
      ].join('\n'),
      inlineKeyboard: [
        [
          { text: `Daily Report: ${prefs.dailyReportEnabled ? 'OFF' : 'ON'}`, callback_data: 'alrt:tog:dailyReportEnabled' },
          { text: `Weekly Report: ${prefs.weeklyReportEnabled ? 'OFF' : 'ON'}`, callback_data: 'alrt:tog:weeklyReportEnabled' },
        ],
        [
          { text: `Predictions: ${prefs.predictiveAlerts ? 'OFF' : 'ON'}`, callback_data: 'alrt:tog:predictiveAlerts' },
          { text: 'Send Test Alert', callback_data: 'alrt:test' },
        ],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (data.startsWith('alrt:tog:')) {
    const key = data.slice('alrt:tog:'.length) as 'dailyReportEnabled' | 'weeklyReportEnabled' | 'predictiveAlerts';
    const prefs = await getOrCreateExpensePrefs(user.id, tz);
    const nextVal = !prefs[key];
    await db
      .update(expenseNotificationPrefs)
      .set({ [key]: nextVal, updatedAt: new Date() })
      .where(eq(expenseNotificationPrefs.userId, user.id));
    await answerCallbackQuery(callbackId, `${key}: ${nextVal ? 'ON' : 'OFF'}`);
    await handleExpenseCallback({ chatId, user, callbackId, data: 'alrt:menu' });
    return true;
  }

  if (data === 'alrt:test') {
    await answerCallbackQuery(callbackId, 'Sending test alert...');
    await evaluateAndSendBudgetAlerts(user.id, { forceSendTest: true });
    return true;
  }

  if (data.startsWith('rec:pay:')) {
    const recId = Number(data.slice('rec:pay:'.length));
    const [rec] = await db
      .select()
      .from(recurringExpenses)
      .where(and(eq(recurringExpenses.id, recId), eq(recurringExpenses.userId, user.id)))
      .limit(1);
    if (!rec) {
      await answerCallbackQuery(callbackId, 'Bill not found.');
      return true;
    }
    await createExpenseRecord({
      userId: user.id,
      title: rec.title,
      amountPaise: rec.amountPaise,
      category: rec.category,
      paymentMethod: rec.paymentMethod as ExpensePaymentMethod,
      expenseDate: today,
      expenseType: 'fixed',
      source: 'telegram',
    });
    await db
      .update(recurringExpenses)
      .set({
        nextDueDate: advanceRecurringExpenseDate(rec.nextDueDate, rec.frequency as 'daily' | 'weekly' | 'monthly' | 'yearly'),
        updatedAt: new Date(),
      })
      .where(eq(recurringExpenses.id, rec.id));
    await answerCallbackQuery(callbackId, `Paid ${rec.title}`);
    await sendBalanceCard(chatId, user);
    return true;
  }

  return false;
}

/**
 * Handles active DB-persisted Expense wizard/edit text inputs.
 * Returns true if the message was consumed.
 */
export async function handleExpenseSessionText(
  chatId: string,
  user: typeof users.$inferSelect,
  text: string,
): Promise<boolean> {
  const session = await getDbSession(chatId, user.id);
  if (!session) return false;
  if (session.sessionKind !== 'exp_add' && session.sessionKind !== 'exp_edit') return false;

  if (session.sessionKind === 'exp_edit') {
    const expId = Number(session.temporaryData.expenseId);
    if (!expId) {
      await clearDbSession(chatId);
      return false;
    }
    if (session.currentStep === 'amount') {
      const paise = parseRupeesPaise(text);
      if (!paise) {
        await sendTelegramMessage({ chatId, text: 'Enter a valid ₹ amount (e.g. 250 or 1299.50), or /cancel.' });
        return true;
      }
      await db.update(expenses).set({ amountPaise: paise, updatedAt: new Date() }).where(and(eq(expenses.id, expId), eq(expenses.userId, user.id)));
      await clearDbSession(chatId);
      void evaluateAndSendBudgetAlerts(user.id);
      await sendExpenseDetailCard(chatId, user.id, expId);
      return true;
    }
    if (session.currentStep === 'title') {
      await db.update(expenses).set({ title: text.trim().slice(0, 120), updatedAt: new Date() }).where(and(eq(expenses.id, expId), eq(expenses.userId, user.id)));
      await clearDbSession(chatId);
      await sendExpenseDetailCard(chatId, user.id, expId);
      return true;
    }
    if (session.currentStep === 'date') {
      const parsedDate = parseDateFlexible(text);
      if (!parsedDate) {
        await sendTelegramMessage({ chatId, text: 'Use YYYY-MM-DD or DD-MM-YYYY (e.g. 2026-12-26), or /cancel.' });
        return true;
      }
      await db.update(expenses).set({ expenseDate: parsedDate, updatedAt: new Date() }).where(and(eq(expenses.id, expId), eq(expenses.userId, user.id)));
      await clearDbSession(chatId);
      await sendExpenseDetailCard(chatId, user.id, expId);
      return true;
    }
    return false;
  }

  // exp_add wizard
  const draft = { ...session.temporaryData };
  if (session.currentStep === 'amount') {
    const paise = parseRupeesPaise(text);
    if (!paise) {
      await sendTelegramMessage({ chatId, text: 'Please enter a valid positive ₹ amount (e.g. 250), or tap a quick button.' });
      return true;
    }
    draft.amountPaise = paise;
    await saveDbSession({ chatId, userId: user.id, sessionKind: 'exp_add', currentStep: 'category', temporaryData: draft });
    await promptExpenseWizardStep(chatId, user, 'category', draft);
    return true;
  }
  if (session.currentStep === 'title') {
    draft.title = text.trim().slice(0, 120);
    await saveDbSession({ chatId, userId: user.id, sessionKind: 'exp_add', currentStep: 'payment', temporaryData: draft });
    await promptExpenseWizardStep(chatId, user, 'payment', draft);
    return true;
  }
  if (session.currentStep === 'date') {
    const parsedDate = parseDateFlexible(text);
    if (!parsedDate) {
      await sendTelegramMessage({ chatId, text: 'Send a valid date like 2026-12-26 or 26-12-2026, or tap Today/Yesterday.' });
      return true;
    }
    draft.expenseDate = parsedDate;
    await saveDbSession({ chatId, userId: user.id, sessionKind: 'exp_add', currentStep: 'confirm', temporaryData: draft });
    await promptExpenseWizardStep(chatId, user, 'confirm', draft);
    return true;
  }
  return false;
}

/**
 * Tries to handle Expense/Budget/Report commands. Returns true if handled.
 */
export async function executeExpenseCommand(
  chatId: string,
  user: typeof users.$inferSelect,
  rawCommand: string,
  rawArgs = '',
): Promise<boolean> {
  const command = rawCommand.replace(/^\//, '').split('@')[0].toLowerCase();
  const tz = user.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);

  if (command === 'dashboard') {
    await sendUnifiedWelcomeMenu(chatId, user);
    return true;
  }

  if (command === 'expmenu') {
    await sendExpenseSectionMenu(chatId, user);
    return true;
  }

  if (command === 'addexpense' || (command === 'add' && /^\s*(?:₹|rs\.?|inr)?\s*\d/i.test(rawArgs))) {
    const parsed = parseQuickExpenseText(rawArgs, { explicitAddCommand: true });
    if (parsed.matched && parsed.amountPaise) {
      const draft: Record<string, unknown> = {
        amountPaise: parsed.amountPaise,
        title: parsed.title,
        category: parsed.category || 'Other',
        paymentMethod: parsed.paymentMethod,
        expenseDate: parsed.expenseDate === 'YESTERDAY' ? addDaysToDateOnly(today, -1) : today,
      };
      const step = parsed.category ? 'confirm' : 'category';
      await saveDbSession({ chatId, userId: user.id, sessionKind: 'exp_add', currentStep: step, temporaryData: draft });
      await promptExpenseWizardStep(chatId, user, step, draft);
      return true;
    }
    await saveDbSession({ chatId, userId: user.id, sessionKind: 'exp_add', currentStep: 'amount', temporaryData: {} });
    await promptExpenseWizardStep(chatId, user, 'amount', {});
    return true;
  }

  if (command === 'expenses' || command === 'history' || command === 'edit' || command === 'delete') {
    await sendExpenseListPage(chatId, user, 0);
    return true;
  }

  if (command === 'undo') {
    const [latest] = await db
      .select()
      .from(expenses)
      .where(eq(expenses.userId, user.id))
      .orderBy(desc(expenses.id))
      .limit(1);
    if (!latest) {
      await sendTelegramMessage({ chatId, text: 'No expenses found to undo.' });
      return true;
    }
    await sendTelegramMessage({
      chatId,
      text: `Undo latest expense?\n\n${latest.title} — ${formatCurrencyFromPaise(latest.amountPaise, latest.currency)} (${latest.category})`,
      inlineKeyboard: [
        [
          { text: '🗑 Yes, Undo & Delete', callback_data: `exp:delok:${latest.id}` },
          { text: 'Keep It', callback_data: 'nav:expenses' },
        ],
      ],
    });
    return true;
  }

  if (command === 'yesterday') {
    const yest = addDaysToDateOnly(today, -1);
    const items = await db
      .select()
      .from(expenses)
      .where(and(eq(expenses.userId, user.id), eq(expenses.expenseDate, yest)));
    const total = items.reduce((a, b) => a + b.amountPaise, 0);
    const lines = items.map((e) => `• ${e.title} (${e.category}) — ${formatCurrencyFromPaise(e.amountPaise)}`);
    await sendTelegramMessage({
      chatId,
      text: [
        `📅 Yesterday's Expenses (${formatReadableShortDate(yest)})`,
        '',
        ...(lines.length ? lines : ['No expenses recorded yesterday.']),
        '',
        `💸 Total: ${formatCurrencyFromPaise(total)}`,
      ].join('\n'),
      inlineKeyboard: [
        [{ text: 'Today Report', callback_data: 'exp:today' }],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (command === 'weekly') {
    const ctx = await fetchUserExpenseContext(user.id);
    await sendTelegramMessage({
      chatId,
      text: buildWeeklyReportText(ctx),
      inlineKeyboard: [
        [{ text: '📥 CSV: This Week', callback_data: 'rpt:csv:week' }],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (command === 'expcategory' || command === 'category') {
    const ctx = await fetchUserExpenseContext(user.id);
    const cur = ctx.summary.currency;
    const rows = ctx.summary.categoryBreakdown.filter((c) => c.spentPaise > 0 || c.budgetPaise);
    if (rows.length === 0) return false; // let subscription /category handle if no expenses yet
    const lines = rows.slice(0, 10).map((c) => {
      if (c.budgetPaise) {
        return `• ${c.category}\n  ${formatCurrencyFromPaise(c.spentPaise, cur)} / ${formatCurrencyFromPaise(c.budgetPaise, cur)} — ${c.percentUsed}%`;
      }
      return `• ${c.category}: ${formatCurrencyFromPaise(c.spentPaise, cur)}`;
    });
    await sendTelegramMessage({
      chatId,
      text: ['📊 Category-wise Spending (Current Period)', '', ...lines].join('\n'),
      inlineKeyboard: [
        [{ text: '💰 Balance', callback_data: 'bud:balance' }],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (command === 'payment') {
    const ctx = await fetchUserExpenseContext(user.id);
    const cur = ctx.summary.currency;
    const lines = ctx.summary.paymentBreakdown.map(
      (p) => `• ${p.paymentMethod}: ${formatCurrencyFromPaise(p.amountPaise, cur)} (${p.count} txn)`,
    );
    await sendTelegramMessage({
      chatId,
      text: ['💳 Spending by Payment Method', '', ...(lines.length ? lines : ['No expenses yet.'])].join('\n'),
      inlineKeyboard: [
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (command === 'recurring') {
    const items = await db
      .select()
      .from(recurringExpenses)
      .where(eq(recurringExpenses.userId, user.id));
    if (items.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: 'No recurring bills saved yet. Add rent, electricity, or Wi-Fi bills inside Expense Tracker → Expenses.',
        inlineKeyboard: [
          [
            { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
            { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
          ],
        ],
      });
      return true;
    }
    const lines = items.map(
      (r, i) => `${i + 1}. ${r.title} — ${formatCurrencyFromPaise(r.amountPaise)}/${r.frequency} (due ${formatReadableShortDate(r.nextDueDate)})`,
    );
    const kb: InlineKeyboardButton[][] = items.slice(0, 5).map((r) => [
      { text: `Mark "${r.title}" Paid`, callback_data: `rec:pay:${r.id}` },
    ]);
    kb.push([
      { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
      { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
    ]);
    await sendTelegramMessage({ chatId, text: ['🔁 Recurring Expenses', '', ...lines].join('\n'), inlineKeyboard: kb });
    return true;
  }

  if (command === 'budget') {
    const ctx = await fetchUserExpenseContext(user.id);
    const s = ctx.summary;
    const cur = s.currency;
    await sendTelegramMessage({
      chatId,
      text: [
        '💰 Monthly Budget Overview',
        '',
        `Budget: ${s.monthlyBudgetPaise > 0 ? formatCurrencyFromPaise(s.monthlyBudgetPaise, cur) : 'Not set'}`,
        `Spent: ${formatCurrencyFromPaise(s.totalExpensesPaise, cur)} (${s.percentBudgetUsed}%)`,
        `Remaining: ${formatCurrencyFromPaise(s.remainingBudgetPaise, cur)}`,
        `Reserved Bills: ${formatCurrencyFromPaise(s.totalReservedPaise, cur)}`,
        `${s.safeToSpendPaise < 0 ? '🚨 Shortfall' : '🟢 Safe to Spend'}: ${formatCurrencyFromPaise(Math.abs(s.safeToSpendPaise), cur)}`,
        `🎯 Safe Daily Limit: ${formatCurrencyFromPaise(s.safeDailyLimitPaise, cur)}/day`,
        '',
        'Update: /setbudget 15000\nCategory limit: /setcategory food 5000',
      ].join('\n'),
      inlineKeyboard: [
        [
          { text: '💵 Balance Details', callback_data: 'bud:balance' },
          { text: '📂 Category Limits', callback_data: 'exp:cats' },
        ],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (command === 'setbudget') {
    const newPaise = parseRupeesPaise(rawArgs);
    if (!newPaise) {
      await sendTelegramMessage({ chatId, text: 'Usage: /setbudget 15000' });
      return true;
    }
    const ctx = await fetchUserExpenseContext(user.id);
    const oldAmt = ctx.budget?.monthlyBudgetPaise ?? 0;
    await sendTelegramMessage({
      chatId,
      text: [
        `Your current monthly budget is ${oldAmt > 0 ? formatCurrencyFromPaise(oldAmt) : 'not set'}.`,
        `New monthly budget: ${formatCurrencyFromPaise(newPaise)}`,
        '',
        'Would you like to update it?',
      ].join('\n'),
      inlineKeyboard: [
        [
          { text: '✅ Confirm', callback_data: `bud:confirm:${newPaise}` },
          { text: '❌ Cancel', callback_data: 'exp:cancel' },
        ],
      ],
    });
    return true;
  }

  if (command === 'setcategory') {
    const parts = rawArgs.trim().split(/\s+/);
    const amtTok = parts.pop();
    const catQuery = parts.join(' ').trim();
    const paise = amtTok ? parseRupeesPaise(amtTok) : null;
    if (!catQuery || !paise) {
      await sendTelegramMessage({ chatId, text: 'Usage: /setcategory food 5000' });
      return true;
    }
    const detected =
      detectExpenseCategory(catQuery) ||
      EXPENSE_CATEGORIES.find((c) => c.toLowerCase().includes(catQuery.toLowerCase())) ||
      catQuery;
    await db
      .insert(categoryBudgets)
      .values({ userId: user.id, category: detected, amountPaise: paise, alertThresholds: [70, 80, 90, 100] })
      .onConflictDoUpdate({
        target: [categoryBudgets.userId, categoryBudgets.category],
        set: { amountPaise: paise, updatedAt: new Date() },
      });
    await sendTelegramMessage({
      chatId,
      text: `✅ ${detected} category budget set to ${formatCurrencyFromPaise(paise)}.`,
      inlineKeyboard: [
        [{ text: '📂 View Categories', callback_data: 'exp:cats' }],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (command === 'income' || command === 'goal') {
    const paise = parseRupeesPaise(rawArgs);
    if (!paise) {
      const ctx = await fetchUserExpenseContext(user.id);
      const val = command === 'income' ? ctx.budget?.monthlyIncomePaise : ctx.budget?.savingsGoalPaise;
      await sendTelegramMessage({
        chatId,
        text: `${command === 'income' ? 'Monthly Income' : 'Savings Goal'}: ${val ? formatCurrencyFromPaise(val) : 'Not set (optional)'}\n\nTo update: /${command} 25000`,
      });
      return true;
    }
    const col = command === 'income' ? 'monthlyIncomePaise' : 'savingsGoalPaise';
    await db
      .insert(budgets)
      .values({ userId: user.id, monthlyBudgetPaise: 0, [col]: paise, timezone: tz })
      .onConflictDoUpdate({
        target: budgets.userId,
        set: { [col]: paise, updatedAt: new Date() },
      });
    await sendTelegramMessage({
      chatId,
      text: `✅ ${command === 'income' ? 'Monthly income' : 'Savings goal'} updated to ${formatCurrencyFromPaise(paise)}.`,
    });
    return true;
  }

  if (command === 'balance') {
    await sendBalanceCard(chatId, user);
    return true;
  }

  if (command === 'daily') {
    const ctx = await fetchUserExpenseContext(user.id);
    const s = ctx.summary;
    await sendTelegramMessage({
      chatId,
      text: [
        '🎯 Safe Daily Spending Limit',
        '',
        `Safe to Spend: ${formatCurrencyFromPaise(s.safeToSpendPaise, s.currency)}`,
        `Remaining Days (incl. today): ${s.remainingDaysInclusive}`,
        `Recommended Safe Daily Limit: ${formatCurrencyFromPaise(s.safeDailyLimitPaise, s.currency)}/day`,
        `Spent Today: ${formatCurrencyFromPaise(s.todaySpendingPaise, s.currency)}`,
      ].join('\n'),
    });
    return true;
  }

  if (command === 'savings') {
    const ctx = await fetchUserExpenseContext(user.id);
    const s = ctx.summary;
    await sendTelegramMessage({
      chatId,
      text: [
        '🏦 Estimated Savings (Forecast)',
        '',
        s.totalIncomeOrPocketPaise !== null
          ? `Income / Pocket Money: ${formatCurrencyFromPaise(s.totalIncomeOrPocketPaise, s.currency)}`
          : `Monthly Budget: ${formatCurrencyFromPaise(s.monthlyBudgetPaise, s.currency)}`,
        `Projected Month-End Spending: ${formatCurrencyFromPaise(s.projectedMonthEndPaise, s.currency)}`,
        `Estimated Savings: ${s.estimatedSavingsPaise !== null ? formatCurrencyFromPaise(s.estimatedSavingsPaise, s.currency) : 'Set a budget first'}`,
        ...(s.savingsGoalPaise ? [`Savings Goal: ${formatCurrencyFromPaise(s.savingsGoalPaise, s.currency)}`] : []),
      ].join('\n'),
    });
    return true;
  }

  if (command === 'prediction') {
    const ctx = await fetchUserExpenseContext(user.id);
    const s = ctx.summary;
    await sendTelegramMessage({
      chatId,
      text: [
        '📈 Rule-Based Month-End Prediction (Estimate)',
        '',
        `Actual Expenses So Far: ${formatCurrencyFromPaise(s.totalExpensesPaise, s.currency)}`,
        `Avg Daily Variable Spend: ${formatCurrencyFromPaise(s.avgDailyVariablePaise, s.currency)}/day`,
        `Remaining Future Days: ${s.futureDays}`,
        `Upcoming Reserved Bills: ${formatCurrencyFromPaise(s.totalReservedPaise, s.currency)}`,
        '',
        `Projected Month-End Total: ${formatCurrencyFromPaise(s.projectedMonthEndPaise, s.currency)}`,
        s.projectedOverspendingPaise > 0
          ? `🚨 Estimated Overspending: ${formatCurrencyFromPaise(s.projectedOverspendingPaise, s.currency)}\nTarget ${formatCurrencyFromPaise(s.recommendedDailyToStayInBudgetPaise, s.currency)}/day over the next ${s.futureDays} days.`
          : '🟢 On track to stay within your monthly budget.',
      ].join('\n'),
    });
    return true;
  }

  if (command === 'canibuy') {
    const m = rawArgs.trim().match(/^(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d{1,2})?)\s*(.*)$/i);
    if (!m) {
      await sendTelegramMessage({ chatId, text: 'Usage: /canibuy 2500 headphones' });
      return true;
    }
    const pricePaise = parseRupeesPaise(m[1]);
    const item = m[2]?.trim() || 'Item';
    if (!pricePaise) {
      await sendTelegramMessage({ chatId, text: 'Enter a valid ₹ amount. Example: /canibuy 1000 shoes' });
      return true;
    }
    await sendAffordabilityCard(chatId, user, pricePaise, item);
    return true;
  }

  if (command === 'report') {
    await handleExpenseCallback({ chatId, user, callbackId: '', data: 'rpt:menu' });
    return true;
  }

  if (command === 'analytics') {
    const ctx = await fetchUserExpenseContext(user.id);
    await sendTelegramMessage({
      chatId,
      text: buildMonthlyReportText(ctx),
      inlineKeyboard: [
        [{ text: '📥 Download CSV', callback_data: 'rpt:csv:month' }],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  if (command === 'top') {
    const ctx = await fetchUserExpenseContext(user.id);
    const topExp = ctx.summary.largestExpenses.map(
      (e, i) => `${i + 1}. ${e.title} — ${formatCurrencyFromPaise(e.amountPaise)} (${e.category})`,
    );
    const topCats = ctx.summary.categoryBreakdown
      .filter((c) => c.spentPaise > 0)
      .slice(0, 3)
      .map((c, i) => `${i + 1}. ${c.category} — ${formatCurrencyFromPaise(c.spentPaise)}`);
    await sendTelegramMessage({
      chatId,
      text: [
        '🏆 Top Spending This Period',
        '',
        'Largest Expenses:',
        ...(topExp.length ? topExp : ['• None yet']),
        '',
        'Top Categories:',
        ...(topCats.length ? topCats : ['• None yet']),
      ].join('\n'),
    });
    return true;
  }

  if (command === 'compare') {
    const ctx = await fetchUserExpenseContext(user.id);
    const s = ctx.summary;
    const weekDiff = s.weeklySpendingPaise - s.previousWeeklySpendingPaise;
    const periodDiff = s.totalExpensesPaise - s.previousPeriodExpensesPaise;
    await sendTelegramMessage({
      chatId,
      text: [
        '📊 Period Comparison',
        '',
        `This Week: ${formatCurrencyFromPaise(s.weeklySpendingPaise)}`,
        `Last Week: ${formatCurrencyFromPaise(s.previousWeeklySpendingPaise)} (${weekDiff >= 0 ? '+' : ''}${formatCurrencyFromPaise(weekDiff)})`,
        '',
        `Current Period: ${formatCurrencyFromPaise(s.totalExpensesPaise)}`,
        `Previous Period: ${formatCurrencyFromPaise(s.previousPeriodExpensesPaise)} (${periodDiff >= 0 ? '+' : ''}${formatCurrencyFromPaise(periodDiff)})`,
      ].join('\n'),
    });
    return true;
  }

  if (command === 'setalert') {
    const pct = Number(rawArgs.trim().replace('%', ''));
    if (!Number.isInteger(pct) || pct < 10 || pct > 200) {
      await sendTelegramMessage({ chatId, text: 'Usage: /setalert 80 (sets your custom warning threshold percentage)' });
      return true;
    }
    const ctx = await fetchUserExpenseContext(user.id);
    const existing = ctx.budget?.warningThresholds ?? [50, 70, 80, 90, 100];
    const next = [...new Set([...existing, pct])].sort((a, b) => a - b);
    await db
      .insert(budgets)
      .values({ userId: user.id, monthlyBudgetPaise: ctx.budget?.monthlyBudgetPaise ?? 0, warningThresholds: next, timezone: tz })
      .onConflictDoUpdate({
        target: budgets.userId,
        set: { warningThresholds: next, updatedAt: new Date() },
      });
    await sendTelegramMessage({ chatId, text: `✅ Budget warning thresholds updated: ${next.join('%, ')}%` });
    return true;
  }

  if (command === 'largeexpense') {
    const paise = parseRupeesPaise(rawArgs);
    if (!paise) {
      await sendTelegramMessage({ chatId, text: 'Usage: /largeexpense 2000' });
      return true;
    }
    await db
      .insert(budgets)
      .values({ userId: user.id, monthlyBudgetPaise: 0, largeExpenseThresholdPaise: paise, timezone: tz })
      .onConflictDoUpdate({
        target: budgets.userId,
        set: { largeExpenseThresholdPaise: paise, updatedAt: new Date() },
      });
    await sendTelegramMessage({
      chatId,
      text: `✅ Large expense warning threshold set to ${formatCurrencyFromPaise(paise)}.`,
    });
    return true;
  }

  if (command === 'export') {
    await sendTelegramMessage({
      chatId,
      text: 'Select your report period to download CSV directly in Telegram:',
      inlineKeyboard: [
        [
          { text: 'Today', callback_data: 'rpt:csv:today' },
          { text: 'This Week', callback_data: 'rpt:csv:week' },
        ],
        [
          { text: 'This Month', callback_data: 'rpt:csv:month' },
          { text: 'This Year', callback_data: 'rpt:csv:year' },
        ],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  // Combined /today (shows today's expenses + daily allowance AND any subscriptions due today!)
  if (command === 'today') {
    const ctx = await fetchUserExpenseContext(user.id);
    const dueTodaySubs = ctx.subscriptions.filter((s) => s.status === 'active' && s.nextRenewalDate === today);
    let text = buildDailyReportText(ctx);
    if (dueTodaySubs.length > 0) {
      text += '\n\n🔄 Subscriptions Due Today:\n' + dueTodaySubs.map((s) => `• ${s.subscriptionName} — ${formatCurrencyFromPaise(s.amountPaise, s.currency)}`).join('\n');
    }
    await sendTelegramMessage({
      chatId,
      text,
      inlineKeyboard: [
        [
          { text: '➕ Add Expense', callback_data: 'exp:add' },
          { text: '⏰ Upcoming Subs', callback_data: 'cmd:upcoming' },
        ],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  // Combined /monthly
  if (command === 'monthly') {
    const ctx = await fetchUserExpenseContext(user.id);
    await sendTelegramMessage({
      chatId,
      text: buildMonthlyReportText(ctx),
      inlineKeyboard: [
        [
          { text: '📂 Categories', callback_data: 'exp:cats' },
          { text: '📋 Expenses', callback_data: 'exp:list:0' },
        ],
        [
          { text: '📥 Download CSV', callback_data: 'rpt:csv:month' },
        ],
        [
          { text: '⬅️ Expense Menu', callback_data: 'nav:expenses' },
          { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
        ],
      ],
    });
    return true;
  }

  return false;
}

/**
 * Rule-based quick expense parser for plain non-command messages (e.g., "250 pizza", "₹200 coffee", "500 petrol").
 * Always asks for editable confirmation before saving! Ignores unrelated conversation.
 */
export async function tryHandlePlainQuickExpense(
  chatId: string,
  user: typeof users.$inferSelect,
  text: string,
): Promise<boolean> {
  const parsed = parseQuickExpenseText(text);
  if (!parsed.matched || !parsed.amountPaise) return false;
  const tz = user.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);
  const draft: Record<string, unknown> = {
    amountPaise: parsed.amountPaise,
    title: parsed.title,
    category: parsed.category || 'Other',
    paymentMethod: parsed.paymentMethod,
    expenseDate: parsed.expenseDate === 'YESTERDAY' ? addDaysToDateOnly(today, -1) : today,
  };
  const step = parsed.category ? 'confirm' : 'category';
  await saveDbSession({ chatId, userId: user.id, sessionKind: 'exp_add', currentStep: step, temporaryData: draft });
  await promptExpenseWizardStep(chatId, user, step, draft);
  return true;
}

export { getCurrentWeekRange };
