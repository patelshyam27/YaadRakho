import crypto from 'node:crypto';
import { and, asc, desc, eq, gt, isNull, lte, ne } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  notificationHistory,
  paymentHistory,
  reminders,
  subscriptions,
  telegramConnections,
  telegramLinkTokens,
  users,
} from '../db/schema.ts';
import {
  addDaysToDateOnly,
  advanceRenewalDate,
  buildReminderSchedule,
  calculateDashboardSummary,
  DEFAULT_REMINDER_TIME,
  DEFAULT_TIMEZONE,
  diffDaysDateOnly,
  formatCurrencyFromPaise,
  formatDateTimeInTz,
  formatReadableDate,
  formatReadableShortDate,
  getMonthlyEquivalentPaise,
  getTodayInTimezone,
  getTimezoneAbbr,
  isSafeHttpUrl,
  parseDateOnly,
  rupeesToPaise,
} from '../shared/calculations.ts';
import { CATEGORIES, type ReminderPreferences, type SubscriptionItem } from '../shared/types.ts';
import { recordSubscriptionRenewalAsExpense } from './expense-engine.ts';
import {
  claimTelegramUpdate,
  clearDbSession,
  executeExpenseCommand,
  handleExpenseCallback,
  handleExpenseSessionText,
  sendExpenseSectionMenu,
  sendUnifiedWelcomeMenu,
  tryHandlePlainQuickExpense,
} from './telegram-expenses.ts';

// Quick presets for Telegram /add wizard
const POPULAR_SUB_NAMES = [
  'Netflix',
  'Spotify',
  'YouTube Premium',
  'ChatGPT Plus',
  'Amazon Prime',
  'Canva Pro',
  'Google One',
  'Microsoft 365',
] as const;

const POPULAR_AMOUNTS_INR = [119, 149, 199, 299, 499, 649, 1499, 1999] as const;

type BotWizardSession =
  | {
      kind: 'add';
      step: 'name' | 'amount' | 'cycle' | 'category' | 'date' | 'reminders' | 'confirm';
      userId: number;
      expiresAt: number;
      draft: {
        name?: string;
        amountPaise?: number;
        billingCycle?: 'monthly' | 'yearly';
        category?: string;
        nextRenewalDate?: string;
        presetDays?: number[];
        remindersEnabled?: boolean;
      };
    }
  | {
      kind: 'edit_amount';
      userId: number;
      subscriptionId: number;
      expiresAt: number;
    }
  | {
      kind: 'edit_date';
      userId: number;
      subscriptionId: number;
      expiresAt: number;
    };

const WIZARD_TTL_MS = 15 * 60 * 1000;
const botSessions = new Map<string, BotWizardSession>();

function getActiveSession(chatId: string, userId: number): BotWizardSession | null {
  const s = botSessions.get(chatId);
  if (!s) return null;
  if (s.userId !== userId || Date.now() > s.expiresAt) {
    botSessions.delete(chatId);
    return null;
  }
  return s;
}

function setSession(chatId: string, session: BotWizardSession) {
  session.expiresAt = Date.now() + WIZARD_TTL_MS;
  botSessions.set(chatId, session);
}

function clearSession(chatId: string) {
  botSessions.delete(chatId);
}

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function parseFlexibleDateInput(raw: string): string | null {
  const s = raw.trim();
  // YYYY-MM-DD
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let y = 0;
  let mo = 0;
  let d = 0;
  if (m) {
    y = Number(m[1]);
    mo = Number(m[2]);
    d = Number(m[3]);
  } else {
    // DD-MM-YYYY or DD/MM/YYYY
    m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (!m) return null;
    d = Number(m[1]);
    mo = Number(m[2]);
    y = Number(m[3]);
  }
  if (y < 2020 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== mo ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function parsePositiveRupeesToPaise(raw: string): number | null {
  const cleaned = raw.replace(/[₹$,\s]/g, '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const paise = rupeesToPaise(cleaned);
  if (paise < 100 || paise > 100_000_000) return null;
  return paise;
}

function guessCategoryFromName(name: string): string {
  const n = name.toLowerCase();
  if (/netflix|prime video|hotstar|jiocinema|disney|sony|zee5|hulu|max|mubi/.test(n)) return 'Entertainment';
  if (/spotify|apple music|gaana|wynk|jiosaavn|tidal|youtube music/.test(n)) return 'Music';
  if (/chatgpt|openai|claude|perplexity|midjourney|cursor|copilot|gemini/.test(n)) return 'Artificial Intelligence';
  if (/google one|icloud|dropbox|onedrive|mega|pcloud|aws|cloud/.test(n)) return 'Cloud Storage';
  if (/canva|notion|figma|adobe|microsoft 365|office|grammarly|slack|linear/.test(n)) return 'Productivity';
  if (/coursera|udemy|duolingo|brilliant|skillshare|leetcode|unacademy/.test(n)) return 'Education';
  if (/xbox|playstation|ps plus|steam|nintendo|discord/.test(n)) return 'Gaming';
  if (/gym|cult|fitbit|strava|myfitnesspal|health/.test(n)) return 'Fitness';
  if (/amazon prime|flipkart|swiggy|zomato|blinkit|myntra/.test(n)) return 'Shopping';
  return 'Other';
}

// In-memory bot info cache (safe metadata only — never stores tokens)
let cachedBotInfo: { username: string; firstName: string; fetchedAt: number } | null = null;
let lastPollingError: string | null = null;
let lastPollingAt: string | null = null;
let pollingOffset = 0;
let pollingActive = false;
let pollingLoopStarted = false;
let commandsRegistered = false;
let currentMode: 'unconfigured' | 'polling' | 'webhook' = 'unconfigured';

export function hashLinkToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function getTelegramEnvConfig() {
  const token = process.env['TELEGRAM_BOT_TOKEN']?.trim() || '';
  const username =
    process.env['TELEGRAM_BOT_USERNAME']?.trim().replace(/^@/, '') ||
    cachedBotInfo?.username ||
    '';
  const configuredSecret = process.env['TELEGRAM_WEBHOOK_SECRET']?.trim() || '';
  // Deterministic fallback so all serverless instances verify the exact same secret
  const webhookSecret =
    configuredSecret ||
    (token
      ? crypto.createHash('sha256').update(`${token}:yaadrakho-webhook-v1`).digest('hex').slice(0, 48)
      : '');
  const appBaseUrl =
    process.env['APP_BASE_URL']?.trim() ||
    process.env['APP_URL']?.trim() ||
    '';

  return {
    token,
    username,
    webhookSecret,
    hasExplicitWebhookSecret: Boolean(configuredSecret),
    appBaseUrl: appBaseUrl.replace(/\/$/, ''),
    isConfigured: Boolean(token),
  };
}

export function getTelegramRuntimeState() {
  return {
    mode: currentMode,
    pollingActive,
    lastPollingAt,
    lastPollingError,
    cachedBotUsername: cachedBotInfo?.username || null,
    commandsRegistered,
  };
}

export interface InlineKeyboardButton {
  text: string;
  url?: string;
  callback_data?: string;
}

export interface TelegramSendResult {
  ok: boolean;
  notConfigured?: boolean;
  error?: string;
  messageId?: number;
}

async function telegramApiCall<T = Record<string, unknown>>(
  method: string,
  payload?: Record<string, unknown>,
): Promise<{ ok: boolean; result?: T; description?: string; notConfigured?: boolean; statusCode?: number }> {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    return {
      ok: false,
      notConfigured: true,
      description: 'Telegram Bot Token is not configured on the server. Add TELEGRAM_BOT_TOKEN in Settings > Secrets.',
    };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${cfg.token}/${method}`, {
      method: payload ? 'POST' : 'GET',
      headers: payload ? { 'Content-Type': 'application/json' } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const data = (await res.json()) as {
      ok?: boolean;
      result?: T;
      description?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      result: data.result,
      description: data.description || (!res.ok ? `Telegram HTTP ${res.status}` : undefined),
      statusCode: res.status,
    };
  } catch (err) {
    return {
      ok: false,
      description: err instanceof Error ? err.message : 'Network error calling Telegram Bot API.',
    };
  }
}

export async function fetchBotInfo(forceRefresh = false): Promise<{
  ok: boolean;
  username?: string;
  firstName?: string;
  error?: string;
  notConfigured?: boolean;
}> {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    return {
      ok: false,
      notConfigured: true,
      error: 'TELEGRAM_BOT_TOKEN is not set in Settings > Secrets.',
    };
  }

  if (
    !forceRefresh &&
    cachedBotInfo &&
    Date.now() - cachedBotInfo.fetchedAt < 10 * 60 * 1000
  ) {
    return { ok: true, username: cachedBotInfo.username, firstName: cachedBotInfo.firstName };
  }

  const res = await telegramApiCall<{ username?: string; first_name?: string }>('getMe');
  if (!res.ok || !res.result?.username) {
    return {
      ok: false,
      notConfigured: res.notConfigured,
      error: res.description || 'Could not verify bot token with Telegram.',
    };
  }

  cachedBotInfo = {
    username: res.result.username,
    firstName: res.result.first_name || 'YaadRakho',
    fetchedAt: Date.now(),
  };

  return { ok: true, username: cachedBotInfo.username, firstName: cachedBotInfo.firstName };
}

export async function registerBotCommands(): Promise<boolean> {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) return false;

  const commands = [
    { command: 'menu', description: 'Open unified Expense & Subscription menu' },
    { command: 'dashboard', description: 'Live budget, expenses & Safe to Spend' },
    { command: 'add', description: 'Quick add expense or subscription' },
    { command: 'addsub', description: 'Add a new subscription (guided wizard)' },
    { command: 'expenses', description: 'View, edit & delete recent expenses' },
    { command: 'today', description: "Today's expenses & renewals due" },
    { command: 'yesterday', description: "Yesterday's expenses" },
    { command: 'weekly', description: 'Weekly spending & trend report' },
    { command: 'monthly', description: 'Monthly financial report & breakdown' },
    { command: 'budget', description: 'Monthly budget & Safe to Spend' },
    { command: 'setbudget', description: 'Set monthly budget (e.g. /setbudget 15000)' },
    { command: 'setcategory', description: 'Set category limit (e.g. /setcategory food 5000)' },
    { command: 'balance', description: 'Remaining budget & reserved bills' },
    { command: 'canibuy', description: 'Check if you can afford a purchase' },
    { command: 'prediction', description: 'Rule-based month-end spending estimate' },
    { command: 'savings', description: 'Estimated savings forecast' },
    { command: 'daily', description: 'Safe daily spending limit' },
    { command: 'subscriptions', description: 'List & manage active subscriptions' },
    { command: 'upcoming', description: 'Renewals due within next 7 days' },
    { command: 'dates', description: 'Check renewal dates for all plans' },
    { command: 'category', description: 'Category-wise spending breakdown' },
    { command: 'payment', description: 'Spending by payment method' },
    { command: 'recurring', description: 'Manage recurring bills' },
    { command: 'top', description: 'Largest expenses & top categories' },
    { command: 'compare', description: 'Compare current vs previous period' },
    { command: 'export', description: 'Download expense CSV report' },
    { command: 'alerts', description: 'Upcoming alerts & notification preferences' },
    { command: 'setalert', description: 'Add budget warning % threshold' },
    { command: 'largeexpense', description: 'Set large expense warning threshold' },
    { command: 'undo', description: 'Review & undo latest expense' },
    { command: 'settings', description: 'Account & notification preferences' },
    { command: 'cancel', description: 'Cancel active flow' },
    { command: 'help', description: 'Show all commands & examples' },
    { command: 'stop', description: 'Pause Telegram notifications' },
    { command: 'enable', description: 'Resume Telegram notifications' },
  ];

  const res = await telegramApiCall('setMyCommands', { commands });
  commandsRegistered = res.ok;
  return res.ok;
}

export async function sendTelegramMessage(params: {
  chatId: string;
  text: string;
  inlineKeyboard?: InlineKeyboardButton[][];
}): Promise<TelegramSendResult> {
  const body: Record<string, unknown> = {
    chat_id: params.chatId,
    text: params.text,
    disable_web_page_preview: true,
  };

  if (params.inlineKeyboard && params.inlineKeyboard.length > 0) {
    const sanitizedRows = params.inlineKeyboard
      .map((row) =>
        row.filter((btn) => {
          if (btn.url) return isSafeHttpUrl(btn.url);
          return Boolean(btn.callback_data);
        }),
      )
      .filter((row) => row.length > 0);
    if (sanitizedRows.length > 0) {
      body['reply_markup'] = { inline_keyboard: sanitizedRows };
    }
  }

  const res = await telegramApiCall<{ message_id?: number }>('sendMessage', body);
  if (!res.ok) {
    return {
      ok: false,
      notConfigured: res.notConfigured,
      error: res.description || 'Telegram API rejected message.',
    };
  }

  return { ok: true, messageId: res.result?.message_id };
}

export async function answerCallbackQuery(callbackQueryId: string, text?: string): Promise<void> {
  await telegramApiCall('answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    text: text?.slice(0, 180),
  });
}

export function verifyWebhookSecret(providedSecret: string | undefined): boolean {
  const { webhookSecret } = getTelegramEnvConfig();
  if (!webhookSecret || !providedSecret) {
    return false;
  }
  const a = Buffer.from(webhookSecret, 'utf8');
  const b = Buffer.from(providedSecret, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function sendTelegramDocument(params: {
  chatId: string;
  filename: string;
  content: string;
  caption?: string;
}): Promise<TelegramSendResult> {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    return {
      ok: false,
      notConfigured: true,
      error: 'TELEGRAM_BOT_TOKEN is not configured on the server.',
    };
  }
  try {
    const form = new FormData();
    form.append('chat_id', params.chatId);
    if (params.caption) form.append('caption', params.caption.slice(0, 1000));
    const blob = new Blob([params.content], { type: 'text/csv;charset=utf-8' });
    form.append('document', blob, params.filename);

    const res = await fetch(`https://api.telegram.org/bot${cfg.token}/sendDocument`, {
      method: 'POST',
      body: form,
    });
    const data = (await res.json()) as { ok?: boolean; result?: { message_id?: number }; description?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `Telegram HTTP ${res.status}` };
    }
    return { ok: true, messageId: data.result?.message_id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to upload document to Telegram.',
    };
  }
}

export function buildMainMenuKeyboard(): InlineKeyboardButton[][] {
  const cfg = getTelegramEnvConfig();
  const rows: InlineKeyboardButton[][] = [
    [
      { text: '+ Add Subscription', callback_data: 'cmd:add' },
      { text: 'Quick Summary', callback_data: 'cmd:summary' },
    ],
    [
      { text: 'All Subscriptions', callback_data: 'cmd:subscriptions' },
      { text: 'Renewal Dates', callback_data: 'cmd:dates' },
    ],
    [
      { text: 'Upcoming (7d)', callback_data: 'cmd:upcoming' },
      { text: 'Due Today', callback_data: 'cmd:today' },
    ],
    [
      { text: 'Monthly Burn', callback_data: 'cmd:monthly' },
      { text: 'By Category', callback_data: 'cmd:category' },
    ],
    [
      { text: 'Scheduled Alerts', callback_data: 'cmd:alerts' },
      { text: 'Paused Plans', callback_data: 'cmd:paused' },
    ],
    [
      { text: 'Export CSV', callback_data: 'cmd:export' },
      { text: 'Settings', callback_data: 'cmd:settings' },
    ],
  ];

  if (cfg.appBaseUrl && isSafeHttpUrl(cfg.appBaseUrl)) {
    rows.push([{ text: 'Open YaadRakho Dashboard', url: cfg.appBaseUrl }]);
  }
  return rows;
}

export function buildWelcomeMessage(params: {
  fullName?: string;
  defaultDays: number[];
  defaultTime: string;
  timezone: string;
}): string {
  const primaryDay = params.defaultDays?.[0] ?? 7;
  const dayText =
    primaryDay === 0
      ? 'On renewal day'
      : primaryDay === 1
        ? '1 day before renewal'
        : `${primaryDay} days before renewal`;
  const tzAbbr = getTimezoneAbbr(params.timezone || DEFAULT_TIMEZONE);
  const name = params.fullName?.trim().split(/\s+/)[0] || 'there';

  return [
    `Welcome to YaadRakho, ${name}!`,
    '',
    'Your Telegram account is now connected and ready.',
    '',
    `Default Reminder: ${dayText}`,
    `Notification Time: ${params.defaultTime || DEFAULT_REMINDER_TIME} ${tzAbbr}`,
    '',
    'Use the buttons below anytime to check renewal dates, upcoming charges, monthly burn, or mark plans renewed.',
    '',
    'Never miss a renewal again!',
  ].join('\n');
}

export function buildReminderMessage(params: {
  fullName: string;
  subscriptionName: string;
  amountPaise: number;
  currency: string;
  billingCycle: string;
  category: string;
  nextRenewalDate: string;
  daysRemaining: number;
  autoRenewal: boolean;
  reminderType: string;
  daysBefore: number | null;
  label: string | null;
  isDemo: boolean;
  subscriptionId?: number;
}): { text: string; inlineKeyboard: InlineKeyboardButton[][] } {
  const cfg = getTelegramEnvConfig();
  const amountStr = formatCurrencyFromPaise(params.amountPaise, params.currency || 'INR');
  const dateStr = formatReadableDate(params.nextRenewalDate);
  const cycleStr = params.billingCycle === 'yearly' ? 'Yearly' : 'Monthly';
  const autoStr = params.autoRenewal ? 'Enabled' : 'Disabled';
  const firstName = params.fullName.trim().split(/\s+/)[0] || 'there';

  const demoPrefix = params.isDemo ? '[DEMO TEST NOTIFICATION]\n' : '';
  let text = '';

  if (params.daysRemaining <= 0) {
    text = [
      `${demoPrefix}Subscription Due Today!`,
      '',
      `Hello ${firstName}, your ${params.subscriptionName} subscription is due today.`,
      '',
      `Service: ${params.subscriptionName}`,
      `Amount: ${amountStr}`,
      `Due Date: ${dateStr}`,
      `Billing Cycle: ${cycleStr}`,
      `Auto-Renewal: ${autoStr}`,
      '',
      'If you have completed payment, tap "Mark as Renewed" below.',
      '',
      'YaadRakho | Smart Subscription Manager',
    ].join('\n');
  } else if (params.daysRemaining === 1) {
    text = [
      `${demoPrefix}Renewal Tomorrow!`,
      '',
      `Hello ${firstName}, your ${params.subscriptionName} subscription renews tomorrow.`,
      '',
      `Service: ${params.subscriptionName}`,
      `Amount: ${amountStr}`,
      `Renewal Date: ${dateStr}`,
      `Billing Cycle: ${cycleStr}`,
      `Auto-Renewal: ${autoStr}`,
      '',
      'Please review your subscription before payment.',
      '',
      'YaadRakho | Smart Subscription Manager',
    ].join('\n');
  } else if (params.reminderType === 'custom_days' || params.reminderType === 'custom_datetime') {
    const requestedText =
      params.daysBefore !== null && params.daysBefore >= 0
        ? `You requested this reminder ${params.daysBefore} day${params.daysBefore === 1 ? '' : 's'} before renewal.`
        : params.label || 'You scheduled this custom reminder.';
    text = [
      `${demoPrefix}Custom Subscription Reminder`,
      '',
      `Hello ${firstName}, this is your scheduled reminder for ${params.subscriptionName}.`,
      '',
      `Subscription: ${params.subscriptionName}`,
      `Amount: ${amountStr}`,
      `Renewal Date: ${dateStr}`,
      `Remaining Time: ${params.daysRemaining} Days`,
      '',
      requestedText,
      '',
      'YaadRakho | Smart Subscription Manager',
    ].join('\n');
  } else {
    text = [
      `${demoPrefix}Subscription Renewal Reminder`,
      '',
      `Hello ${firstName}!`,
      '',
      `Your ${params.subscriptionName} subscription is due for renewal in ${params.daysRemaining} days.`,
      '',
      `Service: ${params.subscriptionName}`,
      `Amount: ${amountStr}`,
      `Renewal Date: ${dateStr}`,
      `Billing Cycle: ${cycleStr}`,
      `Category: ${params.category}`,
      `Days Remaining: ${params.daysRemaining}`,
      `Auto-Renewal: ${autoStr}`,
      '',
      'Make sure you have sufficient balance or review your subscription before renewal.',
      '',
      'YaadRakho | Smart Subscription Manager',
    ].join('\n');
  }

  const buttons: InlineKeyboardButton[][] = [];
  if (params.subscriptionId) {
    buttons.push([
      { text: 'View Plan Details', callback_data: `sub:${params.subscriptionId}` },
      { text: 'Open Menu', callback_data: 'cmd:menu' },
    ]);
  }
  if (cfg.appBaseUrl && isSafeHttpUrl(cfg.appBaseUrl)) {
    buttons.push([{ text: 'Open Dashboard', url: cfg.appBaseUrl }]);
  }

  return { text, inlineKeyboard: buttons };
}

export async function createTelegramLinkToken(userId: number): Promise<{
  token: string;
  deepLink: string | null;
  expiresAt: string;
  botUsername: string | null;
  botConfigured: boolean;
}> {
  const cfg = getTelegramEnvConfig();
  let resolvedUsername = cfg.username;

  if (cfg.isConfigured && !resolvedUsername) {
    const info = await fetchBotInfo(true);
    if (info.ok && info.username) {
      resolvedUsername = info.username;
    }
  }

  const rawToken = crypto.randomBytes(24).toString('base64url');
  const tokenHash = hashLinkToken(rawToken);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  try {
    await db.insert(telegramLinkTokens).values({
      tokenHash,
      userId,
      expiresAt,
    });
  } catch (error) {
    console.error('Failed to store Telegram link token:', error);
    throw new Error('Could not generate Telegram connection link.', { cause: error });
  }

  return {
    token: rawToken,
    deepLink: resolvedUsername ? `https://t.me/${resolvedUsername}?start=${rawToken}` : null,
    expiresAt: expiresAt.toISOString(),
    botUsername: resolvedUsername || null,
    botConfigured: cfg.isConfigured,
  };
}

export async function disconnectTelegramForUser(userId: number): Promise<void> {
  try {
    await db
      .delete(telegramConnections)
      .where(eq(telegramConnections.userId, userId));

    await db
      .update(users)
      .set({ telegramConnected: false, updatedAt: new Date() })
      .where(eq(users.id, userId));
  } catch (error) {
    console.error('Failed to disconnect Telegram:', error);
    throw new Error('Failed to disconnect Telegram account.', { cause: error });
  }
}

export async function logNotification(params: {
  userId: number;
  subscriptionId?: number | null;
  subscriptionName?: string | null;
  notificationType: string;
  message: string;
  deliveryStatus: 'sent' | 'failed' | 'skipped';
  errorMessage?: string | null;
  isDemo?: boolean;
}) {
  try {
    await db.insert(notificationHistory).values({
      userId: params.userId,
      subscriptionId: params.subscriptionId ?? null,
      subscriptionName: params.subscriptionName ?? null,
      notificationType: params.notificationType,
      message: params.message,
      deliveryStatus: params.deliveryStatus,
      errorMessage: params.errorMessage ?? null,
      isDemo: Boolean(params.isDemo),
    });
  } catch (err) {
    console.error('Failed to log notification history:', err);
  }
}

export async function sendTestNotificationForUser(userId: number): Promise<{
  ok: boolean;
  error?: string;
  notConfigured?: boolean;
}> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return { ok: false, error: 'User account not found.' };

  const [conn] = await db
    .select()
    .from(telegramConnections)
    .where(
      and(
        eq(telegramConnections.userId, userId),
        eq(telegramConnections.connectionStatus, 'connected'),
      ),
    )
    .limit(1);

  if (!conn) {
    return { ok: false, error: 'Telegram is not connected for your account.' };
  }

  const msg = [
    '[TEST NOTIFICATION]',
    '',
    `Hello ${user.fullName.trim().split(/\s+/)[0] || 'there'}!`,
    '',
    'Your YaadRakho Telegram alerts are active and working.',
    '',
    `Time Zone: ${user.timezone}`,
    `Default Notification Time: ${user.defaultReminderTime}`,
    '',
    'Tap any button below to check your subscriptions or renewal dates.',
  ].join('\n');

  const result = await sendTelegramMessage({
    chatId: conn.telegramChatId,
    text: msg,
    inlineKeyboard: buildMainMenuKeyboard(),
  });

  await logNotification({
    userId,
    notificationType: 'test',
    message: msg,
    deliveryStatus: result.ok ? 'sent' : 'failed',
    errorMessage: result.error ?? null,
    isDemo: true,
  });

  return result;
}

export async function syncRemindersForSubscription(params: {
  userId: number;
  subscriptionId: number;
  nextRenewalDate: string;
  status: string;
  remindersEnabled: boolean;
  reminderPreferences: ReminderPreferences;
}) {
  try {
    await db
      .update(reminders)
      .set({ status: 'cancelled' })
      .where(
        and(
          eq(reminders.subscriptionId, params.subscriptionId),
          eq(reminders.userId, params.userId),
          eq(reminders.status, 'pending'),
          eq(reminders.isDemo, false),
        ),
      );

    if (params.status !== 'active' || !params.remindersEnabled) {
      return [];
    }

    const schedule = buildReminderSchedule(params.nextRenewalDate, params.reminderPreferences);
    const created: Array<{ id: number; scheduledDateTime: Date; label: string | null }> = [];

    for (const item of schedule) {
      if (item.status !== 'scheduled') continue;
      const uniqueKey = `${params.subscriptionId}:${item.key}`;

      const rows = await db
        .insert(reminders)
        .values({
          userId: params.userId,
          subscriptionId: params.subscriptionId,
          reminderType: item.reminderType,
          daysBefore: item.daysBefore,
          scheduledDateTime: item.scheduledDateTime,
          renewalDate: params.nextRenewalDate,
          timezone: params.reminderPreferences.timezone || DEFAULT_TIMEZONE,
          label: item.label,
          repeatEveryCycle: item.repeatEveryCycle,
          isDemo: false,
          uniqueReminderKey: uniqueKey,
          status: 'pending',
        })
        .onConflictDoNothing({ target: reminders.uniqueReminderKey })
        .returning({
          id: reminders.id,
          scheduledDateTime: reminders.scheduledDateTime,
          label: reminders.label,
        });

      if (rows[0]) {
        created.push(rows[0]);
      }
    }

    return created;
  } catch (error) {
    console.error('Failed to sync reminders for subscription:', error);
    throw new Error('Failed to update scheduled reminders.', { cause: error });
  }
}

async function fetchUserActiveAndPausedSubs(userId: number) {
  const rows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .orderBy(asc(subscriptions.nextRenewalDate));

  return rows.map<SubscriptionItem>((r) => ({
    id: r.id,
    userId: r.userId,
    subscriptionName: r.subscriptionName,
    websiteUrl: r.websiteUrl,
    logoUrl: r.logoUrl,
    amountPaise: r.amountPaise,
    currency: r.currency,
    billingCycle: r.billingCycle === 'yearly' ? 'yearly' : 'monthly',
    category: r.category,
    nextRenewalDate: r.nextRenewalDate,
    originalBillingDay: r.originalBillingDay,
    status: r.status === 'paused' ? 'paused' : 'active',
    paymentMethod: (r.paymentMethod as SubscriptionItem['paymentMethod']) ?? null,
    autoRenewal: r.autoRenewal,
    notes: r.notes,
    remindersEnabled: r.remindersEnabled,
    reminderPreferences: r.reminderPreferences,
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

async function promptWizardStep(
  chatId: string,
  user: typeof users.$inferSelect,
  session: Extract<BotWizardSession, { kind: 'add' }>,
) {
  const today = getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE);
  if (session.step === 'name') {
    const kb: InlineKeyboardButton[][] = [];
    for (let i = 0; i < POPULAR_SUB_NAMES.length; i += 2) {
      kb.push([
        { text: POPULAR_SUB_NAMES[i], callback_data: `wiz:name:${i}` },
        ...(POPULAR_SUB_NAMES[i + 1]
          ? [{ text: POPULAR_SUB_NAMES[i + 1], callback_data: `wiz:name:${i + 1}` }]
          : []),
      ]);
    }
    kb.push([{ text: 'Cancel', callback_data: 'wiz:cancel' }]);
    await sendTelegramMessage({
      chatId,
      text: [
        'Add New Subscription — Step 1 of 6',
        '',
        'Tap a popular service below or type any subscription name:',
        '',
        'Tip: You can also quick-add in one message:',
        '/add Netflix 649 monthly 2027-01-30 Entertainment',
      ].join('\n'),
      inlineKeyboard: kb,
    });
    return;
  }

  if (session.step === 'amount') {
    const kb: InlineKeyboardButton[][] = [];
    for (let i = 0; i < POPULAR_AMOUNTS_INR.length; i += 4) {
      kb.push(
        POPULAR_AMOUNTS_INR.slice(i, i + 4).map((amt) => ({
          text: `₹${amt}`,
          callback_data: `wiz:amt:${amt}`,
        })),
      );
    }
    kb.push([{ text: 'Cancel', callback_data: 'wiz:cancel' }]);
    await sendTelegramMessage({
      chatId,
      text: [
        `Add "${session.draft.name}" — Step 2 of 6`,
        '',
        'Tap a common INR amount or type the exact amount (e.g. 499 or 1299.50):',
      ].join('\n'),
      inlineKeyboard: kb,
    });
    return;
  }

  if (session.step === 'cycle') {
    await sendTelegramMessage({
      chatId,
      text: [
        `Add "${session.draft.name}" (${formatCurrencyFromPaise(session.draft.amountPaise ?? 0, 'INR')}) — Step 3 of 6`,
        '',
        'Choose billing cycle:',
      ].join('\n'),
      inlineKeyboard: [
        [
          { text: 'Monthly', callback_data: 'wiz:cyc:monthly' },
          { text: 'Yearly', callback_data: 'wiz:cyc:yearly' },
        ],
        [{ text: 'Cancel', callback_data: 'wiz:cancel' }],
      ],
    });
    return;
  }

  if (session.step === 'category') {
    const kb: InlineKeyboardButton[][] = [];
    for (let i = 0; i < CATEGORIES.length; i += 2) {
      kb.push([
        { text: CATEGORIES[i], callback_data: `wiz:cat:${i}` },
        ...(CATEGORIES[i + 1]
          ? [{ text: CATEGORIES[i + 1], callback_data: `wiz:cat:${i + 1}` }]
          : []),
      ]);
    }
    kb.push([{ text: 'Cancel', callback_data: 'wiz:cancel' }]);
    await sendTelegramMessage({
      chatId,
      text: [
        `Add "${session.draft.name}" — Step 4 of 6`,
        '',
        'Pick a category (or type one):',
      ].join('\n'),
      inlineKeyboard: kb,
    });
    return;
  }

  if (session.step === 'date') {
    const opts = [
      { label: 'Tomorrow', date: addDaysToDateOnly(today, 1) },
      { label: 'In 3 Days', date: addDaysToDateOnly(today, 3) },
      { label: 'In 7 Days', date: addDaysToDateOnly(today, 7) },
      { label: 'In 15 Days', date: addDaysToDateOnly(today, 15) },
      { label: 'In 30 Days', date: addDaysToDateOnly(today, 30) },
      { label: 'Next Year', date: addDaysToDateOnly(today, 365) },
    ];
    const kb: InlineKeyboardButton[][] = [];
    for (let i = 0; i < opts.length; i += 2) {
      kb.push([
        { text: `${opts[i].label} (${formatReadableShortDate(opts[i].date)})`, callback_data: `wiz:date:${opts[i].date}` },
        { text: `${opts[i + 1].label} (${formatReadableShortDate(opts[i + 1].date)})`, callback_data: `wiz:date:${opts[i + 1].date}` },
      ]);
    }
    kb.push([{ text: 'Cancel', callback_data: 'wiz:cancel' }]);
    await sendTelegramMessage({
      chatId,
      text: [
        `Add "${session.draft.name}" — Step 5 of 6`,
        '',
        'Pick the next renewal date or type YYYY-MM-DD / DD-MM-YYYY:',
      ].join('\n'),
      inlineKeyboard: kb,
    });
    return;
  }

  if (session.step === 'reminders') {
    await sendTelegramMessage({
      chatId,
      text: [
        `Add "${session.draft.name}" — Step 6 of 6`,
        '',
        'Choose automatic Telegram reminders:',
      ].join('\n'),
      inlineKeyboard: [
        [{ text: '7d + 1d + Due Day (Recommended)', callback_data: 'wiz:rem:7_1_0' }],
        [{ text: '30d + 7d + 1d Before', callback_data: 'wiz:rem:30_7_1' }],
        [{ text: '1 Day + Due Day', callback_data: 'wiz:rem:1_0' }],
        [{ text: 'No Reminders', callback_data: 'wiz:rem:none' }],
        [{ text: 'Cancel', callback_data: 'wiz:cancel' }],
      ],
    });
    return;
  }

  // confirm
  const remSummary = session.draft.remindersEnabled
    ? `${(session.draft.presetDays ?? [7]).map((d) => (d === 0 ? 'Due day' : `${d}d`)).join(', ')} at ${user.defaultReminderTime || DEFAULT_REMINDER_TIME}`
    : 'Disabled';

  await sendTelegramMessage({
    chatId,
    text: [
      'Confirm New Subscription',
      '',
      `Service: ${session.draft.name}`,
      `Amount: ${formatCurrencyFromPaise(session.draft.amountPaise ?? 0, 'INR')} (${session.draft.billingCycle === 'yearly' ? 'Yearly' : 'Monthly'})`,
      `Category: ${session.draft.category || 'Other'}`,
      `Next Renewal: ${formatReadableDate(session.draft.nextRenewalDate || today)}`,
      `Reminders: ${remSummary}`,
      '',
      'Tap Save below to add it to your YaadRakho dashboard & scheduler:',
    ].join('\n'),
    inlineKeyboard: [
      [
        { text: 'Save Subscription', callback_data: 'wiz:save' },
        { text: 'Cancel', callback_data: 'wiz:cancel' },
      ],
    ],
  });
}

async function saveDraftSubscription(
  chatId: string,
  user: typeof users.$inferSelect,
  draft: {
    name: string;
    amountPaise: number;
    billingCycle: 'monthly' | 'yearly';
    category: string;
    nextRenewalDate: string;
    presetDays: number[];
    remindersEnabled: boolean;
  },
) {
  const { day } = parseDateOnly(draft.nextRenewalDate);
  const prefs: ReminderPreferences = {
    presetDays: draft.presetDays.length > 0 ? draft.presetDays : [7],
    customDays: [],
    customDateTimes: [],
    notificationTime: user.defaultReminderTime || DEFAULT_REMINDER_TIME,
    timezone: user.timezone || DEFAULT_TIMEZONE,
    useCustomTime: false,
  };

  const [created] = await db
    .insert(subscriptions)
    .values({
      userId: user.id,
      subscriptionName: draft.name.slice(0, 120),
      websiteUrl: null,
      logoUrl: null,
      amountPaise: draft.amountPaise,
      currency: user.preferredCurrency || 'INR',
      billingCycle: draft.billingCycle,
      category: draft.category,
      nextRenewalDate: draft.nextRenewalDate,
      originalBillingDay: day,
      status: 'active',
      paymentMethod: null,
      autoRenewal: true,
      notes: 'Added via Telegram Bot',
      remindersEnabled: draft.remindersEnabled,
      reminderPreferences: prefs,
      isDemo: false,
    })
    .returning();

  const scheduled = await syncRemindersForSubscription({
    userId: user.id,
    subscriptionId: created.id,
    nextRenewalDate: created.nextRenewalDate,
    status: created.status,
    remindersEnabled: created.remindersEnabled,
    reminderPreferences: prefs,
  });

  await sendTelegramMessage({
    chatId,
    text: [
      `Saved ${created.subscriptionName}!`,
      '',
      `Amount: ${formatCurrencyFromPaise(created.amountPaise, created.currency)} (${created.billingCycle === 'yearly' ? 'Yearly' : 'Monthly'})`,
      `Category: ${created.category}`,
      `Next Renewal: ${formatReadableDate(created.nextRenewalDate)}`,
      `Scheduled Alerts: ${scheduled.length}`,
      '',
      'Already synced to your YaadRakho web dashboard.',
    ].join('\n'),
    inlineKeyboard: [
      [
        { text: 'View Plan Card', callback_data: `sub:${created.id}` },
        { text: 'Add Another', callback_data: 'cmd:add' },
      ],
      [
        { text: 'All Dates', callback_data: 'cmd:dates' },
        { text: '⬅️ Subscription Menu', callback_data: 'nav:subscriptions' },
      ],
      [{ text: '🏠 Main Menu', callback_data: 'cmd:menu' }],
    ],
  });
}

function tryParseQuickAddArgs(
  argsText: string,
  user: typeof users.$inferSelect,
): {
  ok: true;
  draft: {
    name: string;
    amountPaise: number;
    billingCycle: 'monthly' | 'yearly';
    category: string;
    nextRenewalDate: string;
    presetDays: number[];
    remindersEnabled: boolean;
  };
} | { ok: false; error: string } {
  const tokens = argsText.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) {
    return { ok: false, error: 'Include at least name and amount.' };
  }

  // Find the first numeric token as the amount; tokens before it form the name
  const amtIdx = tokens.findIndex((t, idx) => idx > 0 && parsePositiveRupeesToPaise(t) !== null);
  if (amtIdx < 1) {
    return { ok: false, error: 'Could not find a valid ₹ amount (e.g. /add Netflix 649 monthly).' };
  }

  const name = tokens.slice(0, amtIdx).join(' ').trim();
  const amountPaise = parsePositiveRupeesToPaise(tokens[amtIdx]);
  if (!name || amountPaise === null) {
    return { ok: false, error: 'Invalid subscription name or amount.' };
  }

  const today = getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE);
  let billingCycle: 'monthly' | 'yearly' = 'monthly';
  let nextRenewalDate: string | null = null;
  let categoryParts: string[] = [];

  for (const tok of tokens.slice(amtIdx + 1)) {
    const low = tok.toLowerCase();
    if (low === 'monthly' || low === 'month' || low === 'mo' || low === 'm') {
      billingCycle = 'monthly';
      continue;
    }
    if (low === 'yearly' || low === 'year' || low === 'yr' || low === 'annual' || low === 'y') {
      billingCycle = 'yearly';
      continue;
    }
    const parsedDate = parseFlexibleDateInput(tok);
    if (parsedDate) {
      nextRenewalDate = parsedDate;
      continue;
    }
    categoryParts.push(tok);
  }

  const rawCat = categoryParts.join(' ').trim();
  const matchedCat = rawCat
    ? CATEGORIES.find((c) => c.toLowerCase().includes(rawCat.toLowerCase())) || 'Other'
    : guessCategoryFromName(name);

  return {
    ok: true,
    draft: {
      name,
      amountPaise,
      billingCycle,
      category: matchedCat,
      nextRenewalDate:
        nextRenewalDate ??
        addDaysToDateOnly(today, billingCycle === 'yearly' ? 365 : 30),
      presetDays: user.defaultReminderDays?.length ? user.defaultReminderDays : [7, 1, 0],
      remindersEnabled: true,
    },
  };
}

async function executeBotCommandForUser(
  chatId: string,
  user: typeof users.$inferSelect,
  rawCommand: string,
  rawArgs = '',
) {
  const command = rawCommand.replace(/^\//, '').split('@')[0].toLowerCase();
  const cfg = getTelegramEnvConfig();
  const allSubs = await fetchUserActiveAndPausedSubs(user.id);
  const activeSubs = allSubs.filter((s) => s.status === 'active');
  const pausedSubs = allSubs.filter((s) => s.status === 'paused');
  const summary = calculateDashboardSummary(allSubs, user.timezone, user.preferredCurrency);
  const today = getTodayInTimezone(user.timezone);

  if (command === 'cancel') {
    clearSession(chatId);
    await clearDbSession(chatId);
    await sendUnifiedWelcomeMenu(chatId, user);
    return;
  }

  if (command === 'menu') {
    clearSession(chatId);
    await clearDbSession(chatId);
    await sendUnifiedWelcomeMenu(chatId, user);
    return;
  }

  if (command === 'submenu' || command === 'subs') {
    clearSession(chatId);
    await clearDbSession(chatId);
    await sendSubscriptionSectionMenu(chatId, user);
    return;
  }

  // Dispatch Expense Tracker, Budget, Affordability, Report & Alert commands first
  const expenseHandled = await executeExpenseCommand(chatId, user, command, rawArgs);
  if (expenseHandled) {
    return;
  }

  if (command === 'add' || command === 'addsub' || command === 'new') {
    clearSession(chatId);
    await clearDbSession(chatId);
    if (command === 'add' && !rawArgs.trim()) {
      await sendTelegramMessage({
        chatId,
        text: 'What would you like to add?\n\nQuick examples:\n• /add 250 food pizza\n• /add 500 petrol\n• /add Netflix 649 monthly',
        inlineKeyboard: [
          [
            { text: '➕ Add Expense', callback_data: 'exp:add' },
            { text: '🔄 Add Subscription', callback_data: 'cmd:addsub' },
          ],
          [{ text: '🏠 Menu', callback_data: 'cmd:menu' }],
        ],
      });
      return;
    }
    if (rawArgs.trim().length > 0) {
      const parsed = tryParseQuickAddArgs(rawArgs, user);
      if (parsed.ok) {
        const session: Extract<BotWizardSession, { kind: 'add' }> = {
          kind: 'add',
          step: 'confirm',
          userId: user.id,
          expiresAt: Date.now() + WIZARD_TTL_MS,
          draft: parsed.draft,
        };
        setSession(chatId, session);
        await promptWizardStep(chatId, user, session);
        return;
      }
      await sendTelegramMessage({
        chatId,
        text: `${parsed.error}\n\nExample: /add Spotify 119 monthly 2027-02-01 Music\nOr follow the guided steps below:`,
      });
    }
    const session: Extract<BotWizardSession, { kind: 'add' }> = {
      kind: 'add',
      step: 'name',
      userId: user.id,
      expiresAt: Date.now() + WIZARD_TTL_MS,
      draft: {},
    };
    setSession(chatId, session);
    await promptWizardStep(chatId, user, session);
    return;
  }

  if (command === 'help') {
    await sendTelegramMessage({
      chatId,
      text: [
        'YaadRakho Bot — Complete Commands',
        '',
        'Expenses & Budgets:',
        '/dashboard — Live overview & Safe to Spend',
        '/add 250 food pizza — Quick expense entry',
        '/expenses — Browse, edit & delete expenses',
        '/today · /yesterday · /weekly · /monthly',
        '/budget · /setbudget 15000 · /setcategory food 5000',
        '/balance · /daily · /savings · /prediction',
        '/canibuy 2500 headphones — Affordability check',
        '/payment · /recurring · /top · /compare · /undo',
        '/export — Download CSV report in chat',
        '/setalert 80 · /largeexpense 2000',
        '',
        'Subscriptions (Preserved):',
        '/addsub — Add a subscription wizard',
        '/subscriptions · /upcoming · /dates · /paused',
        '/summary · /alerts · /search · /testalert',
        '/settings · /stop · /enable · /cancel',
        '',
        'Quick Tip: Send "250 pizza" or "₹200 coffee" anytime for instant expense confirmation, or type a plan name like "Netflix".',
      ].join('\n'),
      inlineKeyboard: [
        [
          { text: '💸 Expense Tracker', callback_data: 'nav:expenses' },
          { text: '🔄 Subscription Tracker', callback_data: 'nav:subscriptions' },
        ],
        [{ text: '🏠 Main Menu', callback_data: 'cmd:menu' }],
      ],
    });
    return;
  }

  if (command === 'summary') {
    const sorted = [...activeSubs].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
    const nextSub = sorted[0] ?? null;
    const catTotals = new Map<string, number>();
    for (const s of activeSubs) {
      if (s.currency !== user.preferredCurrency) continue;
      catTotals.set(s.category, (catTotals.get(s.category) ?? 0) + getMonthlyEquivalentPaise(s));
    }
    const topCat = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1])[0];
    const nextDays = nextSub ? diffDaysDateOnly(nextSub.nextRenewalDate, today) : null;

    await sendTelegramMessage({
      chatId,
      text: [
        'YaadRakho Executive Summary',
        '',
        `Monthly Burn: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}`,
        `Yearly Estimate: ${formatCurrencyFromPaise(summary.totalYearlyExpensesPaise, summary.currency)}`,
        `Active Plans: ${summary.activeCount} (${summary.pausedCount} paused)`,
        `Due in Next 7 Days: ${summary.upcoming7DaysCount} (${formatCurrencyFromPaise(summary.upcoming7DaysTotalPaise, summary.currency)})`,
        topCat
          ? `Top Category: ${topCat[0]} (${formatCurrencyFromPaise(Math.round(topCat[1]), summary.currency, true)}/mo)`
          : 'Top Category: None yet',
        nextSub
          ? `Next Renewal: ${nextSub.subscriptionName} on ${formatReadableShortDate(nextSub.nextRenewalDate)} (${
              nextDays === 0 ? 'Today' : nextDays === 1 ? 'Tomorrow' : nextDays && nextDays < 0 ? `${Math.abs(nextDays)}d overdue` : `in ${nextDays}d`
            })`
          : 'Next Renewal: None scheduled',
      ].join('\n'),
      inlineKeyboard: [
        [
          { text: '+ Add Subscription', callback_data: 'cmd:add' },
          { text: 'Renewal Dates', callback_data: 'cmd:dates' },
        ],
        [
          { text: 'By Category', callback_data: 'cmd:category' },
          { text: '⬅️ Subscription Menu', callback_data: 'nav:subscriptions' },
        ],
        [{ text: '🏠 Main Menu', callback_data: 'cmd:menu' }],
      ],
    });
    return;
  }

  if (command === 'category' || command === 'categories') {
    const catTotals = new Map<string, { paise: number; count: number }>();
    for (const s of activeSubs) {
      const prev = catTotals.get(s.category) ?? { paise: 0, count: 0 };
      catTotals.set(s.category, {
        paise: prev.paise + getMonthlyEquivalentPaise(s),
        count: prev.count + 1,
      });
    }
    if (catTotals.size === 0) {
      await sendTelegramMessage({
        chatId,
        text: 'No active subscriptions yet. Tap + Add Subscription to start tracking.',
        inlineKeyboard: [[{ text: '+ Add Subscription', callback_data: 'cmd:add' }]],
      });
      return;
    }
    const entries = Array.from(catTotals.entries()).sort((a, b) => b[1].paise - a[1].paise);
    const lines = entries.map(
      ([cat, v]) =>
        `• ${cat} (${v.count}): ${formatCurrencyFromPaise(Math.round(v.paise), user.preferredCurrency, true)}/mo`,
    );
    const kb: InlineKeyboardButton[][] = [];
    for (let i = 0; i < entries.length; i += 2) {
      const row: InlineKeyboardButton[] = [];
      for (const [cat] of entries.slice(i, i + 2)) {
        const idx = CATEGORIES.indexOf(cat as (typeof CATEGORIES)[number]);
        if (idx >= 0) {
          row.push({ text: cat, callback_data: `cat:${idx}` });
        }
      }
      if (row.length) kb.push(row);
    }
    kb.push([{ text: 'Main Menu', callback_data: 'cmd:menu' }]);
    await sendTelegramMessage({
      chatId,
      text: ['Spending by Category', '', ...lines, '', 'Tap a category to view its subscriptions:'].join('\n'),
      inlineKeyboard: kb,
    });
    return;
  }

  if (command === 'search') {
    const q = rawArgs.trim().toLowerCase();
    if (!q) {
      await sendTelegramMessage({
        chatId,
        text: 'Type /search followed by a name or category.\nExample: /search Netflix or /search Cloud',
        inlineKeyboard: [[{ text: 'All Subscriptions', callback_data: 'cmd:subscriptions' }]],
      });
      return;
    }
    const matches = allSubs.filter(
      (s) =>
        s.subscriptionName.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.notes ?? '').toLowerCase().includes(q),
    );
    if (matches.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: `No subscriptions matched "${rawArgs.trim()}". Want to add it now?`,
        inlineKeyboard: [
          [{ text: '+ Add Subscription', callback_data: 'cmd:add' }],
          [{ text: 'Main Menu', callback_data: 'cmd:menu' }],
        ],
      });
      return;
    }
    const lines = matches.map(
      (s, i) =>
        `${i + 1}. ${s.subscriptionName} (${s.status}) — ${formatCurrencyFromPaise(s.amountPaise, s.currency)} · ${formatReadableShortDate(s.nextRenewalDate)}`,
    );
    const kb: InlineKeyboardButton[][] = matches.slice(0, 6).map((s) => [
      { text: `${s.subscriptionName} Details`, callback_data: `sub:${s.id}` },
    ]);
    kb.push([{ text: 'Main Menu', callback_data: 'cmd:menu' }]);
    await sendTelegramMessage({
      chatId,
      text: [`Search Results for "${rawArgs.trim()}" (${matches.length})`, '', ...lines].join('\n'),
      inlineKeyboard: kb,
    });
    return;
  }

  if (command === 'export' || command === 'exportsubs') {
    const headers = [
      'Name',
      'Category',
      'Amount (INR)',
      'Currency',
      'Billing Cycle',
      'Next Renewal Date',
      'Status',
      'Payment Method',
      'Auto Renewal',
      'Notes',
    ];
    const csvLines = [headers.map(escapeCsvCell).join(',')];
    for (const s of allSubs) {
      csvLines.push(
        [
          s.subscriptionName,
          s.category,
          (s.amountPaise / 100).toFixed(2),
          s.currency,
          s.billingCycle,
          s.nextRenewalDate,
          s.status,
          s.paymentMethod || '',
          s.autoRenewal ? 'Enabled' : 'Disabled',
          s.notes || '',
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
    const docRes = await sendTelegramDocument({
      chatId,
      filename: `yaadrakho-subscriptions-${today}.csv`,
      content: csvLines.join('\n'),
      caption: `YaadRakho export: ${allSubs.length} subscription(s) | Monthly burn: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}`,
    });
    if (!docRes.ok) {
      await sendTelegramMessage({
        chatId,
        text: `Could not attach CSV file (${docRes.error || 'unknown error'}). Use Export CSV on the Settings page.`,
        inlineKeyboard: [[{ text: 'Main Menu', callback_data: 'cmd:menu' }]],
      });
    }
    return;
  }

  if (command === 'testalert') {
    const target = [...activeSubs].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate))[0];
    if (!target) {
      await sendTelegramMessage({
        chatId,
        text: 'Add an active subscription first, then run /testalert to preview your live renewal notification.',
        inlineKeyboard: [[{ text: '+ Add Subscription', callback_data: 'cmd:add' }]],
      });
      return;
    }
    const daysRem = diffDaysDateOnly(target.nextRenewalDate, today);
    const { text, inlineKeyboard } = buildReminderMessage({
      fullName: user.fullName,
      subscriptionName: target.subscriptionName,
      amountPaise: target.amountPaise,
      currency: target.currency,
      billingCycle: target.billingCycle,
      category: target.category,
      nextRenewalDate: target.nextRenewalDate,
      daysRemaining: daysRem,
      autoRenewal: target.autoRenewal,
      reminderType: 'demo',
      daysBefore: daysRem,
      label: 'On-demand preview from /testalert',
      isDemo: true,
      subscriptionId: target.id,
    });
    await sendTelegramMessage({ chatId, text, inlineKeyboard });
    return;
  }

  if (command === 'stop') {
    await db
      .update(users)
      .set({ telegramNotificationsEnabled: false, updatedAt: new Date() })
      .where(eq(users.id, user.id));
    await sendTelegramMessage({
      chatId,
      text: 'Telegram notifications are now paused for your YaadRakho account. You can re-enable them anytime in Settings.',
      inlineKeyboard: [[{ text: 'Resume in Menu', callback_data: 'cmd:enable' }]],
    });
    return;
  }

  if (command === 'enable') {
    await db
      .update(users)
      .set({ telegramNotificationsEnabled: true, updatedAt: new Date() })
      .where(eq(users.id, user.id));
    await sendTelegramMessage({
      chatId,
      text: 'Telegram notifications are enabled again! You will receive reminders as scheduled.',
      inlineKeyboard: buildMainMenuKeyboard(),
    });
    return;
  }

  if (command === 'settings') {
    const tzAbbr = getTimezoneAbbr(user.timezone);
    const kb: InlineKeyboardButton[][] = [
      [
        user.telegramNotificationsEnabled
          ? { text: 'Pause Alerts', callback_data: 'cmd:stop' }
          : { text: 'Enable Alerts', callback_data: 'cmd:enable' },
        { text: 'Back to Menu', callback_data: 'cmd:menu' },
      ],
    ];
    if (cfg.appBaseUrl && isSafeHttpUrl(cfg.appBaseUrl)) {
      kb.push([{ text: 'Manage in Dashboard', url: cfg.appBaseUrl }]);
    }
    await sendTelegramMessage({
      chatId,
      text: [
        'Your YaadRakho Settings',
        '',
        `Telegram Alerts: ${user.telegramNotificationsEnabled ? 'Enabled' : 'Paused'}`,
        `Time Zone: ${user.timezone} (${tzAbbr})`,
        `Default Time: ${user.defaultReminderTime}`,
        `Default Reminder Days: ${(user.defaultReminderDays ?? [7]).join(', ')} day(s) before`,
        `Tracked Active Plans: ${activeSubs.length}`,
      ].join('\n'),
      inlineKeyboard: kb,
    });
    return;
  }

  if (command === 'monthly') {
    const catTotals = new Map<string, number>();
    for (const s of activeSubs) {
      if (s.currency !== user.preferredCurrency) continue;
      catTotals.set(s.category, (catTotals.get(s.category) ?? 0) + getMonthlyEquivalentPaise(s));
    }
    const catLines = Array.from(catTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .map(
        ([cat, paise]) =>
          `• ${cat}: ${formatCurrencyFromPaise(Math.round(paise), user.preferredCurrency, true)}/mo`,
      );
    await sendTelegramMessage({
      chatId,
      text: [
        `Total Monthly Burn: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}`,
        `Active Subscriptions: ${summary.activeCount}`,
        '',
        'Category Breakdown:',
        ...(catLines.length ? catLines : ['• No active plans yet.']),
      ].join('\n'),
      inlineKeyboard: [
        [
          { text: 'Yearly Cost', callback_data: 'cmd:yearly' },
          { text: 'Renewal Dates', callback_data: 'cmd:dates' },
        ],
        [{ text: 'Main Menu', callback_data: 'cmd:menu' }],
      ],
    });
    return;
  }

  if (command === 'yearly') {
    await sendTelegramMessage({
      chatId,
      text: [
        `Estimated Yearly Expenses: ${formatCurrencyFromPaise(summary.totalYearlyExpensesPaise, summary.currency)}`,
        `Monthly Equivalent: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}/mo`,
        `Active Plans: ${summary.activeCount} (${pausedSubs.length} paused)`,
      ].join('\n'),
      inlineKeyboard: [
        [
          { text: 'Monthly Burn', callback_data: 'cmd:monthly' },
          { text: 'Upcoming (7d)', callback_data: 'cmd:upcoming' },
        ],
        [{ text: 'Main Menu', callback_data: 'cmd:menu' }],
      ],
    });
    return;
  }

  if (command === 'paused') {
    if (pausedSubs.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: 'You have no paused subscriptions right now.',
        inlineKeyboard: [[{ text: 'Main Menu', callback_data: 'cmd:menu' }]],
      });
      return;
    }
    const lines = pausedSubs.map(
      (s, i) =>
        `${i + 1}. ${s.subscriptionName} — ${formatCurrencyFromPaise(s.amountPaise, s.currency)}/${
          s.billingCycle === 'yearly' ? 'yr' : 'mo'
        }`,
    );
    const kb: InlineKeyboardButton[][] = pausedSubs.slice(0, 6).map((s) => [
      { text: `Manage ${s.subscriptionName}`, callback_data: `sub:${s.id}` },
    ]);
    kb.push([
      { text: '⬅️ Subscription Menu', callback_data: 'nav:subscriptions' },
      { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
    ]);
    await sendTelegramMessage({
      chatId,
      text: [
        `Paused Subscriptions (${pausedSubs.length})`,
        '(Excluded from monthly burn & reminders)',
        '',
        ...lines,
      ].join('\n'),
      inlineKeyboard: kb,
    });
    return;
  }

  if (command === 'alerts') {
    const upcomingRems = await db
      .select({
        id: reminders.id,
        subscriptionName: subscriptions.subscriptionName,
        scheduledDateTime: reminders.scheduledDateTime,
        label: reminders.label,
        isDemo: reminders.isDemo,
      })
      .from(reminders)
      .leftJoin(subscriptions, eq(reminders.subscriptionId, subscriptions.id))
      .where(and(eq(reminders.userId, user.id), eq(reminders.status, 'pending')))
      .orderBy(asc(reminders.scheduledDateTime))
      .limit(10);

    if (upcomingRems.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: 'No pending Telegram alerts are scheduled yet. Add or edit a subscription to configure reminder times.',
        inlineKeyboard: [[{ text: 'Main Menu', callback_data: 'cmd:menu' }]],
      });
      return;
    }

    const lines = upcomingRems.map(
      (r, i) =>
        `${i + 1}. ${r.subscriptionName || 'Subscription'}${r.isDemo ? ' (Demo)' : ''}\n   ${formatDateTimeInTz(
          r.scheduledDateTime,
          user.timezone,
        )}${r.label ? ` — ${r.label}` : ''}`,
    );

    await sendTelegramMessage({
      chatId,
      text: ['Upcoming Scheduled Alerts', '', ...lines].join('\n'),
      inlineKeyboard: [[{ text: 'Main Menu', callback_data: 'cmd:menu' }]],
    });
    return;
  }

  if (command === 'today') {
    const dueToday = activeSubs.filter((s) => diffDaysDateOnly(s.nextRenewalDate, today) === 0);
    if (dueToday.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: 'No subscriptions are due today!',
        inlineKeyboard: [
          [{ text: 'Check Next 7 Days', callback_data: 'cmd:upcoming' }],
          [{ text: 'Main Menu', callback_data: 'cmd:menu' }],
        ],
      });
      return;
    }
    const total = dueToday.reduce((acc, s) => acc + s.amountPaise, 0);
    const lines = dueToday.map(
      (s, i) =>
        `${i + 1}. ${s.subscriptionName} — ${formatCurrencyFromPaise(s.amountPaise, s.currency)}`,
    );
    const kb: InlineKeyboardButton[][] = dueToday.slice(0, 6).map((s) => [
      { text: `Mark ${s.subscriptionName} Renewed`, callback_data: `renew:${s.id}` },
    ]);
    kb.push([{ text: 'Main Menu', callback_data: 'cmd:menu' }]);
    await sendTelegramMessage({
      chatId,
      text: [
        'Subscriptions Due Today',
        '',
        ...lines,
        '',
        `Total Due Today: ${formatCurrencyFromPaise(total, user.preferredCurrency)}`,
      ].join('\n'),
      inlineKeyboard: kb,
    });
    return;
  }

  if (command === 'upcoming') {
    const upcoming = activeSubs
      .map((s) => ({ sub: s, days: diffDaysDateOnly(s.nextRenewalDate, today) }))
      .filter((x) => x.days >= 0 && x.days <= 7)
      .sort((a, b) => a.days - b.days);

    if (upcoming.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: 'No renewals are due in the next 7 days.',
        inlineKeyboard: [
          [{ text: 'View All Dates', callback_data: 'cmd:dates' }],
          [
            { text: '⬅️ Subscription Menu', callback_data: 'nav:subscriptions' },
            { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
          ],
        ],
      });
      return;
    }

    const total = upcoming.reduce((acc, x) => acc + x.sub.amountPaise, 0);
    const lines = upcoming.map(
      (x, i) =>
        `${i + 1}. ${x.sub.subscriptionName}\n   ${formatCurrencyFromPaise(x.sub.amountPaise, x.sub.currency)} — ${
          x.days === 0 ? 'Due today' : x.days === 1 ? '1 day remaining' : `${x.days} days remaining`
        } (${formatReadableShortDate(x.sub.nextRenewalDate)})`,
    );
    const kb: InlineKeyboardButton[][] = upcoming.slice(0, 5).map((x) => [
      { text: `${x.sub.subscriptionName} Details`, callback_data: `sub:${x.sub.id}` },
    ]);
    kb.push([
      { text: '⬅️ Subscription Menu', callback_data: 'nav:subscriptions' },
      { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
    ]);

    await sendTelegramMessage({
      chatId,
      text: [
        'Upcoming Renewals (Next 7 Days)',
        '',
        ...lines,
        '',
        `Total Upcoming Payments: ${formatCurrencyFromPaise(total, user.preferredCurrency)}`,
      ].join('\n'),
      inlineKeyboard: kb,
    });
    return;
  }

  if (command === 'dates') {
    if (activeSubs.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: 'You have no active subscriptions tracked yet.',
        inlineKeyboard: [[{ text: 'Main Menu', callback_data: 'cmd:menu' }]],
      });
      return;
    }
    const sorted = [...activeSubs].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
    const lines = sorted.map((s, i) => {
      const days = diffDaysDateOnly(s.nextRenewalDate, today);
      const badge =
        days < 0
          ? `${Math.abs(days)}d overdue`
          : days === 0
            ? 'Today'
            : days === 1
              ? 'Tomorrow'
              : `in ${days}d`;
      return `${i + 1}. ${s.subscriptionName}\n   Date: ${formatReadableDate(s.nextRenewalDate)} (${badge}) — ${formatCurrencyFromPaise(s.amountPaise, s.currency)}`;
    });

    // Quick inline buttons to open any plan card
    const kb: InlineKeyboardButton[][] = [];
    for (let i = 0; i < Math.min(sorted.length, 8); i += 2) {
      const row: InlineKeyboardButton[] = [
        { text: sorted[i].subscriptionName, callback_data: `sub:${sorted[i].id}` },
      ];
      if (sorted[i + 1]) {
        row.push({ text: sorted[i + 1].subscriptionName, callback_data: `sub:${sorted[i + 1].id}` });
      }
      kb.push(row);
    }
    kb.push([
      { text: '⬅️ Subscription Menu', callback_data: 'nav:subscriptions' },
      { text: '🏠 Main Menu', callback_data: 'cmd:menu' },
    ]);

    await sendTelegramMessage({
      chatId,
      text: ['Renewal Dates (Sorted by Nearest)', '', ...lines, '', 'Tap any subscription below for full details:'].join('\n'),
      inlineKeyboard: kb,
    });
    return;
  }

  if (command === 'subscriptions') {
    if (activeSubs.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: 'You have no active subscriptions tracked yet.',
        inlineKeyboard: [[{ text: 'Main Menu', callback_data: 'cmd:menu' }]],
      });
      return;
    }
    const sorted = [...activeSubs].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
    const lines = sorted.map(
      (s, i) =>
        `${i + 1}. ${s.subscriptionName} — ${formatCurrencyFromPaise(s.amountPaise, s.currency)}/${
          s.billingCycle === 'yearly' ? 'yr' : 'mo'
        } (${formatReadableShortDate(s.nextRenewalDate)})`,
    );

    const kb: InlineKeyboardButton[][] = [];
    for (let i = 0; i < Math.min(sorted.length, 8); i += 2) {
      const row: InlineKeyboardButton[] = [
        { text: sorted[i].subscriptionName, callback_data: `sub:${sorted[i].id}` },
      ];
      if (sorted[i + 1]) {
        row.push({ text: sorted[i + 1].subscriptionName, callback_data: `sub:${sorted[i + 1].id}` });
      }
      kb.push(row);
    }
    kb.push([
      { text: '🗓 Renewal Dates', callback_data: 'cmd:dates' },
      { text: '⬅️ Subscription Menu', callback_data: 'nav:subscriptions' },
    ]);
    kb.push([{ text: '🏠 Main Menu', callback_data: 'cmd:menu' }]);

    await sendTelegramMessage({
      chatId,
      text: [
        `Active Subscriptions (${sorted.length})`,
        `Monthly Burn: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}`,
        '',
        ...lines,
        '',
        'Tap a plan below to inspect date, pause, or mark renewed:',
      ].join('\n'),
      inlineKeyboard: kb,
    });
    return;
  }

  // Fallback: check if user typed a subscription name (e.g., "Netflix") to check its renewal date!
  const matched = allSubs.find((s) =>
    s.subscriptionName.toLowerCase().includes(rawCommand.trim().toLowerCase()) &&
    rawCommand.trim().length >= 2,
  );
  if (matched) {
    await sendSubscriptionDetailCard(chatId, user, matched);
    return;
  }

  // Fallback: try rule-based quick expense parser (ignores unrelated chat!)
  const quickExpenseHandled = await tryHandlePlainQuickExpense(chatId, user, rawCommand);
  if (quickExpenseHandled) {
    return;
  }

  await sendUnifiedWelcomeMenu(chatId, user);
}

async function sendSubscriptionSectionMenu(
  chatId: string,
  user: typeof users.$inferSelect,
) {
  const allSubs = await fetchUserActiveAndPausedSubs(user.id);
  const activeSubs = allSubs.filter((s) => s.status === 'active');
  const pausedSubs = allSubs.filter((s) => s.status === 'paused');
  const summary = calculateDashboardSummary(allSubs, user.timezone, user.preferredCurrency);
  const today = getTodayInTimezone(user.timezone);
  const sorted = [...activeSubs].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
  const nextSub = sorted[0] ?? null;
  const nextDays = nextSub ? diffDaysDateOnly(nextSub.nextRenewalDate, today) : null;

  const nextLine = nextSub
    ? `Next Renewal: ${nextSub.subscriptionName} (${formatReadableShortDate(nextSub.nextRenewalDate)} · ${
        nextDays === 0 ? 'Today' : nextDays === 1 ? 'Tomorrow' : nextDays && nextDays < 0 ? `${Math.abs(nextDays)}d overdue` : `in ${nextDays}d`
      })`
    : 'Next Renewal: None scheduled';

  await sendTelegramMessage({
    chatId,
    text: [
      '🔄 Subscription Tracker',
      '──────────────────',
      `📋 Active Plans: ${summary.activeCount} (${pausedSubs.length} paused)`,
      `🔥 Monthly Burn: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}/mo`,
      `📅 Yearly Estimate: ${formatCurrencyFromPaise(summary.totalYearlyExpensesPaise, summary.currency)}`,
      `⏰ Due in 7 Days: ${summary.upcoming7DaysCount} (${formatCurrencyFromPaise(summary.upcoming7DaysTotalPaise, summary.currency)})`,
      nextLine,
      '',
      'Choose a Subscription Tracker action:',
    ].join('\n'),
    inlineKeyboard: [
      [
        { text: '➕ Add Subscription', callback_data: 'cmd:addsub' },
        { text: '📋 All Subscriptions', callback_data: 'cmd:subscriptions' },
      ],
      [
        { text: '⏰ Upcoming (7d)', callback_data: 'cmd:upcoming' },
        { text: '🗓 Renewal Dates', callback_data: 'cmd:dates' },
      ],
      [
        { text: '💰 Spending Summary', callback_data: 'cmd:summary' },
        { text: '⏸ Paused Plans', callback_data: 'cmd:paused' },
      ],
      [
        { text: '🔔 Reminders', callback_data: 'cmd:alerts' },
        { text: '📤 Export CSV', callback_data: 'cmd:exportsubs' },
      ],
      [{ text: '💸 Switch to Expenses', callback_data: 'nav:expenses' }],
      [{ text: '⬅️ Back to Main Menu', callback_data: 'cmd:menu' }],
    ],
  });
}

async function sendSubscriptionDetailCard(
  chatId: string,
  user: typeof users.$inferSelect,
  sub: SubscriptionItem,
) {
  const today = getTodayInTimezone(user.timezone);
  const days = diffDaysDateOnly(sub.nextRenewalDate, today);
  const daysLabel =
    days < 0
      ? `${Math.abs(days)} day(s) overdue`
      : days === 0
        ? 'Due today'
        : days === 1
          ? 'Due tomorrow'
          : `${days} days remaining`;

  const [nextRem] = await db
    .select()
    .from(reminders)
    .where(and(eq(reminders.subscriptionId, sub.id), eq(reminders.status, 'pending')))
    .orderBy(asc(reminders.scheduledDateTime))
    .limit(1);

  const text = [
    `${sub.subscriptionName} — Subscription Details`,
    '',
    `Amount: ${formatCurrencyFromPaise(sub.amountPaise, sub.currency)} (${sub.billingCycle === 'yearly' ? 'Yearly' : 'Monthly'})`,
    `Category: ${sub.category}`,
    `Status: ${sub.status === 'active' ? 'Active' : 'Paused'}`,
    `Next Renewal Date: ${formatReadableDate(sub.nextRenewalDate)}`,
    `Remaining: ${daysLabel}`,
    `Auto-Renewal: ${sub.autoRenewal ? 'Enabled' : 'Disabled'}`,
    `Payment Method: ${sub.paymentMethod || 'Unspecified'}`,
    `Next Alert: ${nextRem ? formatDateTimeInTz(nextRem.scheduledDateTime, user.timezone) : sub.remindersEnabled ? 'None pending' : 'Disabled'}`,
    ...(sub.notes ? ['', `Notes: ${sub.notes}`] : []),
  ].join('\n');

  const kb: InlineKeyboardButton[][] = [
    [
      { text: 'Mark as Renewed', callback_data: `renew:${sub.id}` },
      sub.status === 'active'
        ? { text: 'Pause Tracking', callback_data: `toggle:${sub.id}` }
        : { text: 'Resume Tracking', callback_data: `toggle:${sub.id}` },
    ],
    [
      { text: 'Edit Amount', callback_data: `editamt:${sub.id}` },
      { text: 'Edit Date', callback_data: `editdate:${sub.id}` },
    ],
    [
      {
        text: sub.autoRenewal ? 'Auto-Renew: ON' : 'Auto-Renew: OFF',
        callback_data: `editauto:${sub.id}`,
      },
      { text: 'Preview Alert', callback_data: `alertsub:${sub.id}` },
    ],
    [
      { text: 'Delete Plan', callback_data: `delask:${sub.id}` },
      { text: 'All Dates', callback_data: 'cmd:dates' },
    ],
    [{ text: 'Main Menu', callback_data: 'cmd:menu' }],
  ];

  await sendTelegramMessage({ chatId, text, inlineKeyboard: kb });
}

export async function processTelegramWebhookUpdate(update: Record<string, unknown>): Promise<void> {
  // Deduplicate Telegram updates across retries/webhooks/polling
  const updId = update['update_id'] as number | string | undefined;
  const isNewUpdate = await claimTelegramUpdate(updId);
  if (!isNewUpdate) {
    return;
  }

  // Handle inline button callbacks
  const callbackQuery = update['callback_query'] as
    | {
        id: string;
        data?: string;
        message?: { chat?: { id: number | string } };
      }
    | undefined;

  if (callbackQuery?.id && callbackQuery.data && callbackQuery.message?.chat?.id !== undefined) {
    const chatId = String(callbackQuery.message.chat.id);
    const data = callbackQuery.data;

    const [conn] = await db
      .select()
      .from(telegramConnections)
      .where(
        and(
          eq(telegramConnections.telegramChatId, chatId),
          eq(telegramConnections.connectionStatus, 'connected'),
        ),
      )
      .limit(1);

    if (!conn) {
      await answerCallbackQuery(callbackQuery.id, 'Connect your YaadRakho account first.');
      return;
    }

    const [user] = await db.select().from(users).where(eq(users.id, conn.userId)).limit(1);
    if (!user) {
      await answerCallbackQuery(callbackQuery.id, 'Account not found.');
      return;
    }

    // Route two-level section navigation callbacks
    if (data === 'nav:subscriptions') {
      clearSession(chatId);
      await clearDbSession(chatId);
      await answerCallbackQuery(callbackQuery.id);
      await sendSubscriptionSectionMenu(chatId, user);
      return;
    }

    // Route Expense Tracker callbacks first
    if (
      data === 'nav:expenses' ||
      data.startsWith('exp:') ||
      data.startsWith('bud:') ||
      data.startsWith('rpt:') ||
      data.startsWith('alrt:') ||
      data.startsWith('buy:') ||
      data.startsWith('rec:')
    ) {
      const handled = await handleExpenseCallback({
        chatId,
        user,
        callbackId: callbackQuery.id,
        data,
      });
      if (handled) return;
    }

    if (data === 'wiz:cancel') {
      clearSession(chatId);
      await clearDbSession(chatId);
      await answerCallbackQuery(callbackQuery.id, 'Cancelled');
      await sendSubscriptionSectionMenu(chatId, user);
      return;
    }

    if (data.startsWith('wiz:')) {
      const session = getActiveSession(chatId, user.id);
      if (!session || session.kind !== 'add') {
        await answerCallbackQuery(callbackQuery.id, 'Session expired. Tap + Add to start again.');
        return;
      }

      if (data.startsWith('wiz:name:')) {
        const idx = Number(data.slice('wiz:name:'.length));
        const picked = POPULAR_SUB_NAMES[idx];
        if (!picked) {
          await answerCallbackQuery(callbackQuery.id, 'Invalid choice.');
          return;
        }
        session.draft.name = picked;
        session.draft.category = guessCategoryFromName(picked);
        session.step = 'amount';
        setSession(chatId, session);
        await answerCallbackQuery(callbackQuery.id, picked);
        await promptWizardStep(chatId, user, session);
        return;
      }

      if (data.startsWith('wiz:amt:')) {
        const rupees = Number(data.slice('wiz:amt:'.length));
        const paise = Math.round(rupees * 100);
        if (!Number.isFinite(paise) || paise < 100) {
          await answerCallbackQuery(callbackQuery.id, 'Invalid amount.');
          return;
        }
        session.draft.amountPaise = paise;
        session.step = 'cycle';
        setSession(chatId, session);
        await answerCallbackQuery(callbackQuery.id, `₹${rupees}`);
        await promptWizardStep(chatId, user, session);
        return;
      }

      if (data.startsWith('wiz:cyc:')) {
        const cyc = data.slice('wiz:cyc:'.length) === 'yearly' ? 'yearly' : 'monthly';
        session.draft.billingCycle = cyc;
        session.step = 'category';
        setSession(chatId, session);
        await answerCallbackQuery(callbackQuery.id, cyc);
        await promptWizardStep(chatId, user, session);
        return;
      }

      if (data.startsWith('wiz:cat:')) {
        const idx = Number(data.slice('wiz:cat:'.length));
        session.draft.category = CATEGORIES[idx] ?? 'Other';
        session.step = 'date';
        setSession(chatId, session);
        await answerCallbackQuery(callbackQuery.id, session.draft.category);
        await promptWizardStep(chatId, user, session);
        return;
      }

      if (data.startsWith('wiz:date:')) {
        const parsed = parseFlexibleDateInput(data.slice('wiz:date:'.length));
        if (!parsed) {
          await answerCallbackQuery(callbackQuery.id, 'Invalid date.');
          return;
        }
        session.draft.nextRenewalDate = parsed;
        session.step = 'reminders';
        setSession(chatId, session);
        await answerCallbackQuery(callbackQuery.id, formatReadableShortDate(parsed));
        await promptWizardStep(chatId, user, session);
        return;
      }

      if (data.startsWith('wiz:rem:')) {
        const key = data.slice('wiz:rem:'.length);
        if (key === 'none') {
          session.draft.remindersEnabled = false;
          session.draft.presetDays = [];
        } else {
          session.draft.remindersEnabled = true;
          session.draft.presetDays = key
            .split('_')
            .map((n) => Number(n))
            .filter((n) => Number.isInteger(n) && n >= 0);
        }
        session.step = 'confirm';
        setSession(chatId, session);
        await answerCallbackQuery(callbackQuery.id, 'Updated');
        await promptWizardStep(chatId, user, session);
        return;
      }

      if (data === 'wiz:save') {
        const d = session.draft;
        const today = getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE);
        if (!d.name || !d.amountPaise) {
          await answerCallbackQuery(callbackQuery.id, 'Missing name or amount.');
          return;
        }
        clearSession(chatId);
        await answerCallbackQuery(callbackQuery.id, 'Saving...');
        await saveDraftSubscription(chatId, user, {
          name: d.name,
          amountPaise: d.amountPaise,
          billingCycle: d.billingCycle ?? 'monthly',
          category: d.category ?? 'Other',
          nextRenewalDate: d.nextRenewalDate ?? addDaysToDateOnly(today, 30),
          presetDays: d.presetDays ?? [7, 1, 0],
          remindersEnabled: d.remindersEnabled ?? true,
        });
        return;
      }
    }

    if (data.startsWith('cat:')) {
      const idx = Number(data.slice('cat:'.length));
      const cat = CATEGORIES[idx];
      if (!cat) {
        await answerCallbackQuery(callbackQuery.id, 'Unknown category.');
        return;
      }
      await answerCallbackQuery(callbackQuery.id, cat);
      const allSubs = await fetchUserActiveAndPausedSubs(user.id);
      const filtered = allSubs.filter((s) => s.category === cat);
      const lines = filtered.map(
        (s, i) =>
          `${i + 1}. ${s.subscriptionName} (${s.status}) — ${formatCurrencyFromPaise(s.amountPaise, s.currency)} · ${formatReadableShortDate(s.nextRenewalDate)}`,
      );
      const kb: InlineKeyboardButton[][] = filtered.slice(0, 6).map((s) => [
        { text: `${s.subscriptionName} Details`, callback_data: `sub:${s.id}` },
      ]);
      kb.push([{ text: 'All Categories', callback_data: 'cmd:category' }, { text: 'Main Menu', callback_data: 'cmd:menu' }]);
      await sendTelegramMessage({
        chatId,
        text: [`${cat} Subscriptions (${filtered.length})`, '', ...(lines.length ? lines : ['None yet.'])].join('\n'),
        inlineKeyboard: kb,
      });
      return;
    }

    if (data.startsWith('editamt:')) {
      const subId = Number(data.slice('editamt:'.length));
      const [sub] = await db
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, user.id)))
        .limit(1);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, 'Subscription not found.');
        return;
      }
      setSession(chatId, {
        kind: 'edit_amount',
        userId: user.id,
        subscriptionId: sub.id,
        expiresAt: Date.now() + WIZARD_TTL_MS,
      });
      await answerCallbackQuery(callbackQuery.id);
      const kb: InlineKeyboardButton[][] = [
        POPULAR_AMOUNTS_INR.slice(0, 4).map((a) => ({ text: `₹${a}`, callback_data: `setamt:${sub.id}:${a}` })),
        POPULAR_AMOUNTS_INR.slice(4, 8).map((a) => ({ text: `₹${a}`, callback_data: `setamt:${sub.id}:${a}` })),
        [{ text: 'Cancel', callback_data: 'wiz:cancel' }],
      ];
      await sendTelegramMessage({
        chatId,
        text: `Edit amount for ${sub.subscriptionName}\nCurrent: ${formatCurrencyFromPaise(sub.amountPaise, sub.currency)}\n\nTap a preset or type the new ₹ amount:`,
        inlineKeyboard: kb,
      });
      return;
    }

    if (data.startsWith('setamt:')) {
      const [, idStr, amtStr] = data.split(':');
      const subId = Number(idStr);
      const paise = parsePositiveRupeesToPaise(amtStr);
      if (!Number.isInteger(subId) || paise === null) {
        await answerCallbackQuery(callbackQuery.id, 'Invalid amount.');
        return;
      }
      const [updated] = await db
        .update(subscriptions)
        .set({ amountPaise: paise, updatedAt: new Date() })
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, user.id)))
        .returning();
      clearSession(chatId);
      if (!updated) {
        await answerCallbackQuery(callbackQuery.id, 'Subscription not found.');
        return;
      }
      await answerCallbackQuery(callbackQuery.id, `Updated to ₹${amtStr}`);
      const allSubs = await fetchUserActiveAndPausedSubs(user.id);
      const mapped = allSubs.find((s) => s.id === updated.id);
      if (mapped) await sendSubscriptionDetailCard(chatId, user, mapped);
      return;
    }

    if (data.startsWith('editdate:')) {
      const subId = Number(data.slice('editdate:'.length));
      const [sub] = await db
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, user.id)))
        .limit(1);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, 'Subscription not found.');
        return;
      }
      setSession(chatId, {
        kind: 'edit_date',
        userId: user.id,
        subscriptionId: sub.id,
        expiresAt: Date.now() + WIZARD_TTL_MS,
      });
      const today = getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE);
      await answerCallbackQuery(callbackQuery.id);
      await sendTelegramMessage({
        chatId,
        text: `Edit renewal date for ${sub.subscriptionName}\nCurrent: ${formatReadableDate(sub.nextRenewalDate)}\n\nTap a quick date or type YYYY-MM-DD / DD-MM-YYYY:`,
        inlineKeyboard: [
          [
            { text: '+7 Days', callback_data: `setdate:${sub.id}:${addDaysToDateOnly(today, 7)}` },
            { text: '+15 Days', callback_data: `setdate:${sub.id}:${addDaysToDateOnly(today, 15)}` },
          ],
          [
            { text: '+30 Days', callback_data: `setdate:${sub.id}:${addDaysToDateOnly(today, 30)}` },
            { text: '+1 Year', callback_data: `setdate:${sub.id}:${addDaysToDateOnly(today, 365)}` },
          ],
          [{ text: 'Cancel', callback_data: 'wiz:cancel' }],
        ],
      });
      return;
    }

    if (data.startsWith('setdate:')) {
      const [, idStr, dateStr] = data.split(':');
      const subId = Number(idStr);
      const parsedDate = parseFlexibleDateInput(dateStr);
      if (!Number.isInteger(subId) || !parsedDate) {
        await answerCallbackQuery(callbackQuery.id, 'Invalid date.');
        return;
      }
      const { day } = parseDateOnly(parsedDate);
      const [updated] = await db
        .update(subscriptions)
        .set({ nextRenewalDate: parsedDate, originalBillingDay: day, updatedAt: new Date() })
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, user.id)))
        .returning();
      clearSession(chatId);
      if (!updated) {
        await answerCallbackQuery(callbackQuery.id, 'Subscription not found.');
        return;
      }
      await syncRemindersForSubscription({
        userId: user.id,
        subscriptionId: updated.id,
        nextRenewalDate: updated.nextRenewalDate,
        status: updated.status,
        remindersEnabled: updated.remindersEnabled,
        reminderPreferences: updated.reminderPreferences,
      });
      await answerCallbackQuery(callbackQuery.id, `Date updated: ${formatReadableShortDate(parsedDate)}`);
      const allSubs = await fetchUserActiveAndPausedSubs(user.id);
      const mapped = allSubs.find((s) => s.id === updated.id);
      if (mapped) await sendSubscriptionDetailCard(chatId, user, mapped);
      return;
    }

    if (data.startsWith('editauto:')) {
      const subId = Number(data.slice('editauto:'.length));
      const [sub] = await db
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, user.id)))
        .limit(1);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, 'Subscription not found.');
        return;
      }
      const nextAuto = !sub.autoRenewal;
      await db
        .update(subscriptions)
        .set({ autoRenewal: nextAuto, updatedAt: new Date() })
        .where(eq(subscriptions.id, sub.id));
      await answerCallbackQuery(callbackQuery.id, `Auto-renew ${nextAuto ? 'ON' : 'OFF'}`);
      const allSubs = await fetchUserActiveAndPausedSubs(user.id);
      const mapped = allSubs.find((s) => s.id === sub.id);
      if (mapped) await sendSubscriptionDetailCard(chatId, user, mapped);
      return;
    }

    if (data.startsWith('alertsub:')) {
      const subId = Number(data.slice('alertsub:'.length));
      const allSubs = await fetchUserActiveAndPausedSubs(user.id);
      const sub = allSubs.find((s) => s.id === subId);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, 'Subscription not found.');
        return;
      }
      await answerCallbackQuery(callbackQuery.id, 'Sending alert preview...');
      const today = getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE);
      const daysRem = diffDaysDateOnly(sub.nextRenewalDate, today);
      const { text, inlineKeyboard } = buildReminderMessage({
        fullName: user.fullName,
        subscriptionName: sub.subscriptionName,
        amountPaise: sub.amountPaise,
        currency: sub.currency,
        billingCycle: sub.billingCycle,
        category: sub.category,
        nextRenewalDate: sub.nextRenewalDate,
        daysRemaining: daysRem,
        autoRenewal: sub.autoRenewal,
        reminderType: 'demo',
        daysBefore: daysRem,
        label: 'Preview requested from plan card',
        isDemo: true,
        subscriptionId: sub.id,
      });
      await sendTelegramMessage({ chatId, text, inlineKeyboard });
      return;
    }

    if (data.startsWith('delask:')) {
      const subId = Number(data.slice('delask:'.length));
      const [sub] = await db
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, user.id)))
        .limit(1);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, 'Subscription not found.');
        return;
      }
      await answerCallbackQuery(callbackQuery.id);
      await sendTelegramMessage({
        chatId,
        text: `Delete "${sub.subscriptionName}"?\nThis permanently removes the subscription and cancels its pending reminders.`,
        inlineKeyboard: [
          [
            { text: 'Yes, Delete Permanently', callback_data: `delconfirm:${sub.id}` },
            { text: 'Keep Plan', callback_data: `sub:${sub.id}` },
          ],
        ],
      });
      return;
    }

    if (data.startsWith('delconfirm:')) {
      const subId = Number(data.slice('delconfirm:'.length));
      const deleted = await db
        .delete(subscriptions)
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, user.id)))
        .returning({ name: subscriptions.subscriptionName });
      if (!deleted[0]) {
        await answerCallbackQuery(callbackQuery.id, 'Already deleted.');
        return;
      }
      await answerCallbackQuery(callbackQuery.id, 'Deleted');
      await sendTelegramMessage({
        chatId,
        text: `Deleted ${deleted[0].name} and cancelled any pending reminders.`,
        inlineKeyboard: [
          [
            { text: 'All Subscriptions', callback_data: 'cmd:subscriptions' },
            { text: 'Main Menu', callback_data: 'cmd:menu' },
          ],
        ],
      });
      return;
    }

    if (data.startsWith('cmd:')) {
      clearSession(chatId);
      await answerCallbackQuery(callbackQuery.id);
      await executeBotCommandForUser(chatId, user, data.slice('cmd:'.length));
      return;
    }

    if (data.startsWith('sub:')) {
      const subId = Number(data.slice('sub:'.length));
      const allSubs = await fetchUserActiveAndPausedSubs(user.id);
      const sub = allSubs.find((s) => s.id === subId);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, 'Subscription not found.');
        return;
      }
      await answerCallbackQuery(callbackQuery.id);
      await sendSubscriptionDetailCard(chatId, user, sub);
      return;
    }

    if (data.startsWith('toggle:')) {
      const subId = Number(data.slice('toggle:'.length));
      const [sub] = await db
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, user.id)))
        .limit(1);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, 'Subscription not found.');
        return;
      }
      const nextStatus = sub.status === 'active' ? 'paused' : 'active';
      await db
        .update(subscriptions)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(eq(subscriptions.id, sub.id));

      await syncRemindersForSubscription({
        userId: user.id,
        subscriptionId: sub.id,
        nextRenewalDate: sub.nextRenewalDate,
        status: nextStatus,
        remindersEnabled: sub.remindersEnabled,
        reminderPreferences: sub.reminderPreferences,
      });

      await answerCallbackQuery(
        callbackQuery.id,
        nextStatus === 'paused' ? 'Tracking paused' : 'Tracking resumed',
      );
      await sendTelegramMessage({
        chatId,
        text:
          nextStatus === 'paused'
            ? `Paused tracking & reminders for ${sub.subscriptionName}. (Note: this does not cancel provider billing.)`
            : `Resumed tracking & reminders for ${sub.subscriptionName}.`,
        inlineKeyboard: [
          [{ text: `View ${sub.subscriptionName}`, callback_data: `sub:${sub.id}` }],
          [{ text: 'Main Menu', callback_data: 'cmd:menu' }],
        ],
      });
      return;
    }

    if (data.startsWith('renew:')) {
      const subId = Number(data.slice('renew:'.length));
      if (!Number.isInteger(subId) || subId <= 0) {
        await answerCallbackQuery(callbackQuery.id, 'Invalid subscription.');
        return;
      }

      const [sub] = await db
        .select()
        .from(subscriptions)
        .where(and(eq(subscriptions.id, subId), eq(subscriptions.userId, user.id)))
        .limit(1);

      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, 'Subscription not found.');
        return;
      }

      const newRenewalDate = advanceRenewalDate(
        sub.nextRenewalDate,
        sub.billingCycle === 'yearly' ? 'yearly' : 'monthly',
        sub.originalBillingDay,
      );

      const paymentDate = getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE);
      await db.insert(paymentHistory).values({
        userId: user.id,
        subscriptionId: sub.id,
        subscriptionName: sub.subscriptionName,
        amountPaise: sub.amountPaise,
        currency: sub.currency,
        paymentDate,
        previousRenewalDate: sub.nextRenewalDate,
        nextRenewalDate: newRenewalDate,
        paymentStatus: 'recorded',
      });

      await recordSubscriptionRenewalAsExpense({
        userId: user.id,
        subscriptionId: sub.id,
        subscriptionName: sub.subscriptionName,
        amountPaise: sub.amountPaise,
        currency: sub.currency,
        paymentMethod: sub.paymentMethod,
        previousRenewalDate: sub.nextRenewalDate,
        paymentDate,
        isDemo: sub.isDemo,
      });

      await db
        .update(subscriptions)
        .set({ nextRenewalDate: newRenewalDate, updatedAt: new Date() })
        .where(eq(subscriptions.id, sub.id));

      await syncRemindersForSubscription({
        userId: user.id,
        subscriptionId: sub.id,
        nextRenewalDate: newRenewalDate,
        status: sub.status,
        remindersEnabled: sub.remindersEnabled,
        reminderPreferences: sub.reminderPreferences,
      });

      await answerCallbackQuery(
        callbackQuery.id,
        `${sub.subscriptionName} renewed! Next: ${formatReadableDate(newRenewalDate)}`,
      );
      await sendTelegramMessage({
        chatId,
        text: [
          `Marked ${sub.subscriptionName} as renewed!`,
          `Payment & expense logged: ${formatCurrencyFromPaise(sub.amountPaise, sub.currency)}`,
          `Next renewal date: ${formatReadableDate(newRenewalDate)}`,
          'Upcoming reminders and Safe-to-Spend budget have been updated.',
        ].join('\n'),
        inlineKeyboard: [
          [{ text: 'Check Balance', callback_data: 'bud:balance' }, { text: 'All Dates', callback_data: 'cmd:dates' }],
          [{ text: 'Main Menu', callback_data: 'cmd:menu' }],
        ],
      });
    }
    return;
  }

  // Handle text messages & slash commands
  const message = update['message'] as
    | {
        text?: string;
        chat?: { id: number | string; username?: string };
        from?: { id: number | string; username?: string };
      }
    | undefined;

  if (!message?.text || message.chat?.id === undefined) {
    return;
  }

  const chatId = String(message.chat.id);
  const telegramUserId = message.from?.id !== undefined ? String(message.from.id) : null;
  const telegramUsername = message.from?.username || message.chat.username || null;
  const text = message.text.trim();

  // /start <token>
  if (text.startsWith('/start')) {
    const parts = text.split(/\s+/);
    const token = parts[1];

    if (token) {
      const tokenHash = hashLinkToken(token);
      const now = new Date();
      const [linkRow] = await db
        .select()
        .from(telegramLinkTokens)
        .where(
          and(
            eq(telegramLinkTokens.tokenHash, tokenHash),
            isNull(telegramLinkTokens.usedAt),
            gt(telegramLinkTokens.expiresAt, now),
          ),
        )
        .limit(1);

      if (!linkRow) {
        await sendTelegramMessage({
          chatId,
          text: 'This connection link is invalid or has expired. Open YaadRakho → Telegram Alerts and click "Connect Telegram" to generate a new link.',
        });
        return;
      }

      const [used] = await db
        .update(telegramLinkTokens)
        .set({ usedAt: now })
        .where(and(eq(telegramLinkTokens.id, linkRow.id), isNull(telegramLinkTokens.usedAt)))
        .returning();

      if (!used) {
        await sendTelegramMessage({ chatId, text: 'This connection link has already been used.' });
        return;
      }

      await db.delete(telegramConnections).where(eq(telegramConnections.telegramChatId, chatId));
      await db.delete(telegramConnections).where(eq(telegramConnections.userId, linkRow.userId));

      await db.insert(telegramConnections).values({
        userId: linkRow.userId,
        telegramChatId: chatId,
        telegramUserId,
        telegramUsername,
        connectionStatus: 'connected',
      });

      const [user] = await db
        .update(users)
        .set({
          telegramConnected: true,
          telegramNotificationsEnabled: true,
          updatedAt: now,
        })
        .where(eq(users.id, linkRow.userId))
        .returning();

      const welcomeMsg = buildWelcomeMessage({
        fullName: user?.fullName,
        defaultDays: user?.defaultReminderDays ?? [7],
        defaultTime: user?.defaultReminderTime ?? DEFAULT_REMINDER_TIME,
        timezone: user?.timezone ?? DEFAULT_TIMEZONE,
      });

      const sendRes = await sendTelegramMessage({
        chatId,
        text: welcomeMsg,
        inlineKeyboard: buildMainMenuKeyboard(),
      });

      await logNotification({
        userId: linkRow.userId,
        notificationType: 'welcome',
        message: welcomeMsg,
        deliveryStatus: sendRes.ok ? 'sent' : 'failed',
        errorMessage: sendRes.error ?? null,
      });
      return;
    }

    // Plain /start for already connected user opens the interactive menu
    const [existingConn] = await db
      .select()
      .from(telegramConnections)
      .where(
        and(
          eq(telegramConnections.telegramChatId, chatId),
          eq(telegramConnections.connectionStatus, 'connected'),
        ),
      )
      .limit(1);

    if (existingConn) {
      const [u] = await db.select().from(users).where(eq(users.id, existingConn.userId)).limit(1);
      if (u) {
        await executeBotCommandForUser(chatId, u, 'menu');
        return;
      }
    }

    await sendTelegramMessage({
      chatId,
      text: 'Welcome to YaadRakho!\n\nTo link your account, open the YaadRakho web app → Telegram Alerts → click "Connect Telegram", then press START via that personal link.',
    });
    return;
  }

  // Commands / messages require connected account
  const [conn] = await db
    .select()
    .from(telegramConnections)
    .where(
      and(
        eq(telegramConnections.telegramChatId, chatId),
        eq(telegramConnections.connectionStatus, 'connected'),
      ),
    )
    .limit(1);

  if (!conn) {
    await sendTelegramMessage({
      chatId,
      text: 'Your Telegram account is not connected to YaadRakho yet. Open YaadRakho → Telegram Alerts → click "Connect Telegram" to link it securely.',
    });
    return;
  }

  const [user] = await db.select().from(users).where(eq(users.id, conn.userId)).limit(1);
  if (!user) return;

  // Handle slash commands directly (clears any in-progress wizard except /cancel)
  if (text.startsWith('/')) {
    const spaceIdx = text.indexOf(' ');
    const cmdPart = spaceIdx === -1 ? text : text.slice(0, spaceIdx);
    const argsPart = spaceIdx === -1 ? '' : text.slice(spaceIdx + 1).trim();
    if (!cmdPart.toLowerCase().startsWith('/cancel')) {
      clearSession(chatId);
      await clearDbSession(chatId);
    }
    await executeBotCommandForUser(chatId, user, cmdPart, argsPart);
    return;
  }

  // Handle DB-persisted Expense Tracker wizard/edit sessions first
  const expSessionConsumed = await handleExpenseSessionText(chatId, user, text);
  if (expSessionConsumed) {
    return;
  }

  // Handle active multi-step subscription wizard or inline edit input
  const activeSession = getActiveSession(chatId, user.id);
  if (activeSession) {
    if (activeSession.kind === 'edit_amount') {
      const paise = parsePositiveRupeesToPaise(text);
      if (paise === null) {
        await sendTelegramMessage({
          chatId,
          text: 'Please send a valid amount in ₹ (e.g. 499 or 1299.50), or type /cancel.',
        });
        return;
      }
      const [updated] = await db
        .update(subscriptions)
        .set({ amountPaise: paise, updatedAt: new Date() })
        .where(and(eq(subscriptions.id, activeSession.subscriptionId), eq(subscriptions.userId, user.id)))
        .returning();
      clearSession(chatId);
      if (updated) {
        const allSubs = await fetchUserActiveAndPausedSubs(user.id);
        const mapped = allSubs.find((s) => s.id === updated.id);
        if (mapped) await sendSubscriptionDetailCard(chatId, user, mapped);
      }
      return;
    }

    if (activeSession.kind === 'edit_date') {
      const parsedDate = parseFlexibleDateInput(text);
      if (!parsedDate) {
        await sendTelegramMessage({
          chatId,
          text: 'Please send a valid date like 2027-01-30 or 30-01-2027, or type /cancel.',
        });
        return;
      }
      const { day } = parseDateOnly(parsedDate);
      const [updated] = await db
        .update(subscriptions)
        .set({ nextRenewalDate: parsedDate, originalBillingDay: day, updatedAt: new Date() })
        .where(and(eq(subscriptions.id, activeSession.subscriptionId), eq(subscriptions.userId, user.id)))
        .returning();
      clearSession(chatId);
      if (updated) {
        await syncRemindersForSubscription({
          userId: user.id,
          subscriptionId: updated.id,
          nextRenewalDate: updated.nextRenewalDate,
          status: updated.status,
          remindersEnabled: updated.remindersEnabled,
          reminderPreferences: updated.reminderPreferences,
        });
        const allSubs = await fetchUserActiveAndPausedSubs(user.id);
        const mapped = allSubs.find((s) => s.id === updated.id);
        if (mapped) await sendSubscriptionDetailCard(chatId, user, mapped);
      }
      return;
    }

    if (activeSession.kind === 'add') {
      if (activeSession.step === 'name') {
        const cleanName = text.trim().slice(0, 120);
        if (cleanName.length < 1) {
          await sendTelegramMessage({ chatId, text: 'Enter a subscription name (or type /cancel).' });
          return;
        }
        activeSession.draft.name = cleanName;
        activeSession.draft.category = guessCategoryFromName(cleanName);
        activeSession.step = 'amount';
        setSession(chatId, activeSession);
        await promptWizardStep(chatId, user, activeSession);
        return;
      }
      if (activeSession.step === 'amount') {
        const paise = parsePositiveRupeesToPaise(text);
        if (paise === null) {
          await sendTelegramMessage({
            chatId,
            text: 'Enter a valid ₹ amount between 1 and 10,00,000 (e.g. 649 or 1499), or tap a button above.',
          });
          return;
        }
        activeSession.draft.amountPaise = paise;
        activeSession.step = 'cycle';
        setSession(chatId, activeSession);
        await promptWizardStep(chatId, user, activeSession);
        return;
      }
      if (activeSession.step === 'cycle') {
        const low = text.toLowerCase();
        activeSession.draft.billingCycle =
          low.startsWith('y') || low.startsWith('a') ? 'yearly' : 'monthly';
        activeSession.step = 'category';
        setSession(chatId, activeSession);
        await promptWizardStep(chatId, user, activeSession);
        return;
      }
      if (activeSession.step === 'category') {
        const match = CATEGORIES.find((c) => c.toLowerCase().includes(text.toLowerCase()));
        activeSession.draft.category = match ?? 'Other';
        activeSession.step = 'date';
        setSession(chatId, activeSession);
        await promptWizardStep(chatId, user, activeSession);
        return;
      }
      if (activeSession.step === 'date') {
        const parsedDate = parseFlexibleDateInput(text);
        if (!parsedDate) {
          await sendTelegramMessage({
            chatId,
            text: 'Send a valid date like 2027-01-30 or 30-01-2027, or tap one of the quick buttons above.',
          });
          return;
        }
        activeSession.draft.nextRenewalDate = parsedDate;
        activeSession.step = 'reminders';
        setSession(chatId, activeSession);
        await promptWizardStep(chatId, user, activeSession);
        return;
      }
    }
  }

  await executeBotCommandForUser(chatId, user, text);
}

/**
 * Explicitly registers the HTTPS webhook URL with Telegram (best for published production deployments).
 */
export async function setupTelegramWebhook(targetBaseUrl?: string): Promise<{
  ok: boolean;
  webhookUrl?: string;
  error?: string;
  botUsername?: string;
}> {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not set in Settings > Secrets.' };
  }

  const base = (targetBaseUrl || cfg.appBaseUrl).replace(/\/$/, '');
  if (!base || !base.startsWith('https://')) {
    return {
      ok: false,
      error: 'Webhook requires a public HTTPS URL. Set APP_BASE_URL in Settings > Secrets or use automatic Polling mode.',
    };
  }

  const info = await fetchBotInfo(true);
  await registerBotCommands();

  const webhookUrl = `${base}/api/telegram/webhook`;
  const res = await telegramApiCall('setWebhook', {
    url: webhookUrl,
    secret_token: cfg.webhookSecret,
    allowed_updates: ['message', 'callback_query'],
  });

  if (!res.ok) {
    return { ok: false, error: res.description || 'Failed to register Telegram webhook.' };
  }

  currentMode = 'webhook';
  pollingActive = false;
  lastPollingError = null;
  return { ok: true, webhookUrl, botUsername: info.username || cfg.username };
}

/**
 * Ensures Telegram webhook is registered to this public HTTPS deployment (used on Vercel
 * before generating /start deep links so polling dev servers don't intercept tokens).
 */
export async function ensureVercelWebhook(targetBaseUrl?: string): Promise<void> {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) return;
  const base = (targetBaseUrl || cfg.appBaseUrl).replace(/\/$/, '');
  if (!base.startsWith('https://')) return;

  const expectedUrl = `${base}/api/telegram/webhook`;
  const whInfo = await telegramApiCall<{ url?: string }>('getWebhookInfo');
  if (whInfo.ok && whInfo.result?.url === expectedUrl) {
    currentMode = 'webhook';
    pollingActive = false;
    return;
  }

  await setupTelegramWebhook(base);
}

/**
 * Refreshes runtime mode from Telegram getWebhookInfo on cold serverless starts.
 */
export async function syncTelegramRuntimeState(): Promise<void> {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    currentMode = 'unconfigured';
    return;
  }
  if (currentMode !== 'unconfigured') return;
  const whInfo = await telegramApiCall<{ url?: string }>('getWebhookInfo');
  if (whInfo.ok && whInfo.result?.url) {
    currentMode = 'webhook';
    commandsRegistered = true;
  } else {
    currentMode = 'polling';
  }
}

/**
 * Switches bot into server-side polling mode (getUpdates) so Telegram works
 * reliably inside preview environments where external webhooks may be blocked.
 */
let isSyncingUpdates = false;

export async function syncTelegramUpdatesNow(): Promise<{
  ok: boolean;
  processed: number;
  error?: string;
  mode: string;
}> {
  if (isSyncingUpdates) {
    return { ok: true, processed: 0, mode: currentMode };
  }
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    currentMode = 'unconfigured';
    return { ok: false, processed: 0, error: 'TELEGRAM_BOT_TOKEN is not configured.', mode: currentMode };
  }

  isSyncingUpdates = true;
  try {
    if (!cachedBotInfo) {
      await fetchBotInfo(true);
    }
    if (!commandsRegistered) {
      await registerBotCommands();
    }

    // Check current webhook state; if webhook is set to a URL we can leave it,
    // otherwise pull updates directly via getUpdates.
    const whInfo = await telegramApiCall<{ url?: string }>('getWebhookInfo');
    if (whInfo.ok && whInfo.result?.url) {
      // Webhook is active; we don't delete it automatically during passive sync.
      currentMode = 'webhook';
      return { ok: true, processed: 0, mode: 'webhook' };
    }

    currentMode = 'polling';
    const updRes = await telegramApiCall<Array<Record<string, unknown>>>('getUpdates', {
      offset: pollingOffset,
      limit: 20,
      timeout: 0,
      allowed_updates: ['message', 'callback_query'],
    });

    if (!updRes.ok || !Array.isArray(updRes.result)) {
      lastPollingError = updRes.description || 'getUpdates failed';
      return { ok: false, processed: 0, error: lastPollingError, mode: currentMode };
    }

    lastPollingError = null;
    lastPollingAt = new Date().toISOString();
    let count = 0;

    for (const upd of updRes.result) {
      const updId = Number(upd['update_id']);
      if (Number.isFinite(updId) && updId >= pollingOffset) {
        pollingOffset = updId + 1;
      }
      await processTelegramWebhookUpdate(upd);
      count += 1;
    }

    return { ok: true, processed: count, mode: currentMode };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Polling sync failed.';
    lastPollingError = msg;
    return { ok: false, processed: 0, error: msg, mode: currentMode };
  } finally {
    isSyncingUpdates = false;
  }
}

export async function switchToPollingMode(): Promise<{ ok: boolean; error?: string; botUsername?: string }> {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN is not set in Settings > Secrets.' };
  }
  const info = await fetchBotInfo(true);
  await registerBotCommands();
  const delRes = await telegramApiCall('deleteWebhook', { drop_pending_updates: false });
  if (!delRes.ok) {
    return { ok: false, error: delRes.description || 'Failed to clear webhook for polling mode.' };
  }
  currentMode = 'polling';
  pollingActive = true;
  await syncTelegramUpdatesNow();
  return { ok: true, botUsername: info.username || cfg.username };
}

/**
 * Starts the automatic background polling loop (non-blocking, safe when token missing).
 */
export function startTelegramPollingLoop() {
  if (pollingLoopStarted) return;
  pollingLoopStarted = true;

  const tick = async () => {
    const cfg = getTelegramEnvConfig();
    if (!cfg.token) {
      currentMode = 'unconfigured';
      pollingActive = false;
      setTimeout(() => void tick(), 15_000);
      return;
    }

    try {
      if (!cachedBotInfo) {
        await fetchBotInfo(true);
      }
      if (!commandsRegistered) {
        await registerBotCommands();
      }
      const whInfo = await telegramApiCall<{ url?: string }>('getWebhookInfo');
      if (whInfo.ok && whInfo.result?.url) {
        currentMode = 'webhook';
        pollingActive = false;
        setTimeout(() => void tick(), 30_000);
        return;
      }

      currentMode = 'polling';
      pollingActive = true;
      await syncTelegramUpdatesNow();
    } catch {
      // swallow loop errors so server stays alive
    }
    setTimeout(() => void tick(), 3_500);
  };

  setTimeout(() => void tick(), 5_000);
}

let isProcessingReminders = false;

export async function processDueReminders(): Promise<{ processed: number; sent: number; failed: number }> {
  if (isProcessingReminders) {
    return { processed: 0, sent: 0, failed: 0 };
  }
  isProcessingReminders = true;
  let processed = 0;
  let sent = 0;
  let failed = 0;

  try {
    const now = new Date();
    const dueRows = await db
      .select()
      .from(reminders)
      .where(and(eq(reminders.status, 'pending'), lte(reminders.scheduledDateTime, now)))
      .orderBy(desc(reminders.isDemo), reminders.scheduledDateTime)
      .limit(20);

    for (const rem of dueRows) {
      if (rem.nextRetryAt && rem.nextRetryAt.getTime() > now.getTime()) {
        continue;
      }

      const [claimed] = await db
        .update(reminders)
        .set({ status: 'processing' })
        .where(and(eq(reminders.id, rem.id), eq(reminders.status, 'pending')))
        .returning();

      if (!claimed) continue;
      processed += 1;

      const [sub] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, claimed.subscriptionId))
        .limit(1);

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.id, claimed.userId))
        .limit(1);

      if (!sub || !user) {
        await db
          .update(reminders)
          .set({ status: 'cancelled', errorMessage: 'Subscription or user no longer exists.' })
          .where(eq(reminders.id, claimed.id));
        continue;
      }

      if (sub.status !== 'active') {
        await db
          .update(reminders)
          .set({ status: 'skipped', errorMessage: 'Subscription is paused.' })
          .where(eq(reminders.id, claimed.id));
        continue;
      }

      if (!claimed.isDemo && sub.nextRenewalDate !== claimed.renewalDate) {
        await db
          .update(reminders)
          .set({ status: 'cancelled', errorMessage: 'Renewal date was changed.' })
          .where(eq(reminders.id, claimed.id));
        continue;
      }

      if (!user.telegramNotificationsEnabled || (!claimed.isDemo && !sub.remindersEnabled)) {
        await db
          .update(reminders)
          .set({ status: 'skipped', errorMessage: 'Telegram notifications are disabled.' })
          .where(eq(reminders.id, claimed.id));
        continue;
      }

      if (now.getTime() - claimed.scheduledDateTime.getTime() > 24 * 60 * 60 * 1000) {
        await db
          .update(reminders)
          .set({ status: 'skipped', errorMessage: 'Reminder expired before scheduler resumed.' })
          .where(eq(reminders.id, claimed.id));
        continue;
      }

      const [conn] = await db
        .select()
        .from(telegramConnections)
        .where(
          and(
            eq(telegramConnections.userId, user.id),
            eq(telegramConnections.connectionStatus, 'connected'),
          ),
        )
        .limit(1);

      if (!conn) {
        await db
          .update(reminders)
          .set({ status: 'failed', errorMessage: 'Telegram account is not connected.' })
          .where(eq(reminders.id, claimed.id));
        await logNotification({
          userId: user.id,
          subscriptionId: sub.id,
          subscriptionName: sub.subscriptionName,
          notificationType: claimed.reminderType,
          message: `Skipped reminder for ${sub.subscriptionName}: Telegram disconnected.`,
          deliveryStatus: 'failed',
          errorMessage: 'Telegram account is not connected.',
          isDemo: claimed.isDemo,
        });
        failed += 1;
        continue;
      }

      const today = getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE, now);
      const daysRemaining = diffDaysDateOnly(sub.nextRenewalDate, today);

      const { text, inlineKeyboard } = buildReminderMessage({
        fullName: user.fullName,
        subscriptionName: sub.subscriptionName,
        amountPaise: sub.amountPaise,
        currency: sub.currency,
        billingCycle: sub.billingCycle,
        category: sub.category,
        nextRenewalDate: sub.nextRenewalDate,
        daysRemaining,
        autoRenewal: sub.autoRenewal,
        reminderType: claimed.reminderType,
        daysBefore: claimed.daysBefore,
        label: claimed.label,
        isDemo: claimed.isDemo,
        subscriptionId: sub.id,
      });

      const kb = [...inlineKeyboard];
      if (daysRemaining <= 0) {
        kb.unshift([{ text: 'Mark as Renewed', callback_data: `renew:${sub.id}` }]);
      }

      const delivery = await sendTelegramMessage({
        chatId: conn.telegramChatId,
        text,
        inlineKeyboard: kb,
      });

      if (delivery.ok) {
        await db
          .update(reminders)
          .set({ status: 'sent', sentAt: new Date(), errorMessage: null })
          .where(eq(reminders.id, claimed.id));

        await logNotification({
          userId: user.id,
          subscriptionId: sub.id,
          subscriptionName: sub.subscriptionName,
          notificationType: claimed.isDemo ? 'demo' : claimed.reminderType,
          message: text,
          deliveryStatus: 'sent',
          isDemo: claimed.isDemo,
        });
        sent += 1;
      } else {
        const nextRetryCount = claimed.retryCount + 1;
        const maxRetries = delivery.notConfigured ? 1 : 3;
        if (nextRetryCount < maxRetries) {
          const backoffMs = Math.min(15 * 60_000, nextRetryCount * 2 * 60_000);
          await db
            .update(reminders)
            .set({
              status: 'pending',
              retryCount: nextRetryCount,
              nextRetryAt: new Date(Date.now() + backoffMs),
              errorMessage: delivery.error ?? 'Temporary delivery failure.',
            })
            .where(eq(reminders.id, claimed.id));
        } else {
          await db
            .update(reminders)
            .set({
              status: 'failed',
              retryCount: nextRetryCount,
              errorMessage: delivery.error ?? 'Failed to deliver Telegram notification.',
            })
            .where(eq(reminders.id, claimed.id));
        }

        await logNotification({
          userId: user.id,
          subscriptionId: sub.id,
          subscriptionName: sub.subscriptionName,
          notificationType: claimed.isDemo ? 'demo' : claimed.reminderType,
          message: text,
          deliveryStatus: 'failed',
          errorMessage: delivery.error ?? 'Failed to deliver Telegram message.',
          isDemo: claimed.isDemo,
        });
        failed += 1;
      }
    }

    return { processed, sent, failed };
  } catch (err) {
    console.error('Background reminder scheduler error:', err);
    return { processed, sent, failed };
  } finally {
    isProcessingReminders = false;
  }
}

export async function clearDemoSubscriptionsForUser(userId: number) {
  await db
    .delete(subscriptions)
    .where(and(eq(subscriptions.userId, userId), eq(subscriptions.isDemo, true)));

  await db
    .delete(reminders)
    .where(and(eq(reminders.userId, userId), eq(reminders.isDemo, true)));

  await db
    .delete(notificationHistory)
    .where(and(eq(notificationHistory.userId, userId), eq(notificationHistory.isDemo, true)));
}

export async function ensureDemoSubscriptionsNotDuplicated(userId: number): Promise<number> {
  const existing = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, userId),
        eq(subscriptions.isDemo, true),
        ne(subscriptions.status, 'deleted'),
      ),
    );
  return existing.length;
}
