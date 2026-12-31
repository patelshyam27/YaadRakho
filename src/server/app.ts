import 'dotenv/config';
import express from 'express';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db, pool } from '../db/index.ts';
import {
  notificationHistory,
  paymentHistory,
  reminders,
  subscriptions,
  telegramConnections,
  users,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { getOrCreateUser, getUserProfileWithTelegram } from '../server/users-repo.ts';
import {
  buildReminderMessage,
  clearDemoSubscriptionsForUser,
  createTelegramLinkToken,
  disconnectTelegramForUser,
  ensureDemoSubscriptionsNotDuplicated,
  fetchBotInfo,
  getTelegramEnvConfig,
  getTelegramRuntimeState,
  logNotification,
  processDueReminders,
  processTelegramWebhookUpdate,
  sendTelegramMessage,
  sendTestNotificationForUser,
  setupTelegramWebhook,
  switchToPollingMode,
  syncRemindersForSubscription,
  syncTelegramRuntimeState,
  syncTelegramUpdatesNow,
  ensureVercelWebhook,
  verifyWebhookSecret,
} from '../server/telegram.ts';
import {
  answerWithDeterministicAssistant,
  buildDeterministicQuickInsights,
} from '../server/insights.ts';
import {
  processScheduledExpenseReports,
  recordSubscriptionRenewalAsExpense,
} from '../server/expense-engine.ts';
import { registerExpenseRoutes } from '../server/expense-routes.ts';
import { registerAdminRoutes } from '../server/admin-routes.ts';
import { registerSplitRoutes } from '../server/split-routes.ts';
import {
  advanceRenewalDate,
  buildSampleSubscriptionsData,
  calculateDashboardSummary,
  DEFAULT_PRESET_DAYS,
  DEFAULT_REMINDER_TIME,
  DEFAULT_TIMEZONE,
  diffDaysDateOnly,
  getTodayInTimezone,
  isSafeHttpUrl,
  parseDateOnly,
} from '../shared/calculations.ts';
import type { PaymentHistoryItem, ReminderPreferences, SubscriptionItem } from '../shared/types.ts';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Helper schemas
const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const timeOnlySchema = z.string().regex(/^\d{2}:\d{2}$/, 'Time must be HH:mm');

const customDateTimeSchema = z.object({
  id: z.string().min(1).max(80),
  date: dateOnlySchema,
  time: timeOnlySchema,
  label: z.string().max(120).optional(),
  repeatEveryCycle: z.boolean().optional(),
  enabled: z.boolean(),
});

const reminderPreferencesSchema = z.object({
  presetDays: z.array(z.number().int().min(0).max(365)).max(15).default([7]),
  customDays: z.array(z.number().int().min(0).max(365)).max(15).default([]),
  customDateTimes: z.array(customDateTimeSchema).max(20).default([]),
  notificationTime: timeOnlySchema.default('09:00'),
  timezone: z.string().min(1).max(64).default('Asia/Kolkata'),
  useCustomTime: z.boolean().default(false),
});

const subscriptionInputSchema = z.object({
  subscriptionName: z.string().trim().min(1, 'Subscription name is required').max(120),
  websiteUrl: z.string().trim().max(500).nullable().optional(),
  logoUrl: z.string().trim().max(500).nullable().optional(),
  amountPaise: z.number().int().min(100, 'Amount must be at least ₹1').max(1_000_000_000),
  currency: z.string().trim().min(3).max(3).default('INR'),
  billingCycle: z.enum(['monthly', 'yearly']).default('monthly'),
  category: z.string().trim().min(1).max(60).default('Other'),
  nextRenewalDate: dateOnlySchema,
  status: z.enum(['active', 'paused']).default('active'),
  paymentMethod: z.enum(['UPI', 'Credit Card', 'Debit Card', 'Net Banking', 'Other']).nullable().optional(),
  autoRenewal: z.boolean().default(true),
  notes: z.string().trim().max(1000).nullable().optional(),
  remindersEnabled: z.boolean().default(true),
  reminderPreferences: reminderPreferencesSchema.optional(),
  demoDelayMinutes: z.number().int().min(1).max(60).optional(),
});

function sanitizeOptionalUrl(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return isSafeHttpUrl(candidate) ? candidate : null;
}

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  const s = String(val ?? '');
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function resolveRequestBaseUrl(req: AuthRequest): string | undefined {
  const configured = process.env['APP_BASE_URL']?.trim() || process.env['APP_URL']?.trim();
  if (configured && configured.startsWith('https://')) {
    return configured.replace(/\/$/, '');
  }
  const forwardedHost = req.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || req.get('host')?.trim();
  if (!host || /^(localhost|127\.0\.0\.1)(:|$)/i.test(host)) {
    return undefined;
  }
  const proto = req.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol;
  if (proto === 'https' || Boolean(process.env['VERCEL'])) {
    return `https://${host}`;
  }
  return undefined;
}

async function resolveDbUser(req: AuthRequest) {
  const decoded = req.user!;
  return getOrCreateUser({
    uid: decoded.uid,
    email: decoded.email ?? '',
    fullName: typeof decoded.name === 'string' ? decoded.name : undefined,
    photoUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
  });
}

function mapSubRow(
  r: typeof subscriptions.$inferSelect,
  nextRem?: SubscriptionItem['nextScheduledReminder'],
): SubscriptionItem {
  return {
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
    nextScheduledReminder: nextRem ?? null,
  };
}

async function fetchUserSubscriptions(userId: number): Promise<SubscriptionItem[]> {
  const subRows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .orderBy(asc(subscriptions.nextRenewalDate), desc(subscriptions.createdAt));

  if (subRows.length === 0) return [];

  const subIds = subRows.map((s) => s.id);
  const pendingRemRows = await db
    .select()
    .from(reminders)
    .where(
      and(
        eq(reminders.userId, userId),
        inArray(reminders.subscriptionId, subIds),
        eq(reminders.status, 'pending'),
      ),
    )
    .orderBy(asc(reminders.scheduledDateTime));

  const nextRemBySub = new Map<number, SubscriptionItem['nextScheduledReminder']>();
  for (const rem of pendingRemRows) {
    if (!nextRemBySub.has(rem.subscriptionId)) {
      nextRemBySub.set(rem.subscriptionId, {
        id: rem.id,
        scheduledDateTime: rem.scheduledDateTime.toISOString(),
        reminderType: rem.reminderType as NonNullable<SubscriptionItem['nextScheduledReminder']>['reminderType'],
        daysBefore: rem.daysBefore,
        label: rem.label,
        status: rem.status as NonNullable<SubscriptionItem['nextScheduledReminder']>['status'],
      });
    }
  }

  return subRows.map((s) => mapSubRow(s, nextRemBySub.get(s.id)));
}

// ====================================================
// Public Health & Telegram Webhook
// ====================================================

app.get('/api/health', async (req, res) => {
  const dbConfigured = Boolean(
    process.env['DATABASE_URL']?.trim() ||
      (process.env['SQL_HOST']?.trim() && process.env['SQL_DB_NAME']?.trim()),
  );
  const telegramConfigured = Boolean(process.env['TELEGRAM_BOT_TOKEN']?.trim());

  if (req.query['deep'] !== '1') {
    res.json({ ok: true, service: 'YaadRakho', dbConfigured, telegramConfigured });
    return;
  }

  let dbConnected = false;
  let dbError: string | undefined;
  let dbHint: Record<string, string | boolean> | undefined;

  const rawDbUrl = process.env['DATABASE_URL']?.trim().replace(/^["']|["']$/g, '').trim();
  if (rawDbUrl) {
    try {
      const parsedUrl = new URL(rawDbUrl);
      const rawPw = parsedUrl.password || '';
      let decodedPw = rawPw;
      try {
        decodedPw = decodeURIComponent(rawPw);
      } catch {
        // keep rawPw if malformed percent-encoding
      }
      dbHint = {
        mode: 'DATABASE_URL',
        host: parsedUrl.hostname,
        port: parsedUrl.port || '5432',
        user: parsedUrl.username,
        hasPassword: decodedPw.length > 0,
        hasBracketsAroundPassword: decodedPw.startsWith('[') && decodedPw.endsWith(']'),
        passwordIsPlaceholder: /YOUR[-_].*PASSWORD/i.test(decodedPw),
      };
    } catch {
      dbHint = {
        mode: 'DATABASE_URL',
        urlParseValid: false,
      };
    }
  }

  if (dbConfigured) {
    try {
      await pool.query('SELECT 1');
      dbConnected = true;
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Database connection failed';
      // Strip anything resembling credentials or connection URIs
      dbError = rawMsg.replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted-uri]').slice(0, 180);
    }
  } else {
    dbError = 'DATABASE_URL is not configured in environment variables.';
  }

  res.status(dbConnected ? 200 : 503).json({
    ok: dbConnected,
    service: 'YaadRakho',
    dbConfigured,
    dbConnected,
    ...(dbError ? { dbError } : {}),
    ...(!dbConnected && dbHint ? { dbHint } : {}),
    telegramConfigured,
  });
});

// Vercel Cron / external scheduler endpoint for reminders & scheduled expense reports
app.get('/api/cron/tick', async (req, res) => {
  const cronSecret = process.env['CRON_SECRET'];
  if (cronSecret) {
    const authHeader = req.header('authorization') || '';
    if (authHeader !== `Bearer ${cronSecret}`) {
      res.status(401).json({ error: 'Unauthorized cron call.' });
      return;
    }
  } else if (process.env['VERCEL']) {
    res.status(403).json({ error: 'CRON_SECRET must be set on Vercel to run scheduled reminders.' });
    return;
  }
  try {
    await processDueReminders();
    await processScheduledExpenseReports();
    res.json({ ok: true, ranAt: new Date().toISOString() });
  } catch (err) {
    console.error('Cron tick error:', err);
    res.status(500).json({ error: 'Cron tick failed.' });
  }
});

app.post('/api/telegram/webhook', async (req, res) => {
  const providedSecret = req.header('x-telegram-bot-api-secret-token');
  if (!verifyWebhookSecret(providedSecret)) {
    res.status(401).json({ error: 'Invalid webhook secret.' });
    return;
  }

  try {
    await processTelegramWebhookUpdate((req.body ?? {}) as Record<string, unknown>);
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Telegram webhook processing error:', err);
    res.status(200).json({ ok: true });
  }
});

// ====================================================
// Account / Profile Routes
// ====================================================

app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const profile = await getUserProfileWithTelegram(dbUser.id);
    res.json({ profile });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load profile.';
    res.status(500).json({ error: msg });
  }
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(1).max(120).optional(),
  preferredCurrency: z.enum(['INR']).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  defaultReminderDays: z.array(z.number().int().min(0).max(365)).min(1).max(10).optional(),
  defaultReminderTime: timeOnlySchema.optional(),
  telegramNotificationsEnabled: z.boolean().optional(),
  applyDefaultsToAll: z.boolean().optional(),
});

app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile settings.' });
      return;
    }

    const dbUser = await resolveDbUser(req);
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.fullName !== undefined) updates.fullName = parsed.data.fullName;
    if (parsed.data.preferredCurrency !== undefined) updates.preferredCurrency = parsed.data.preferredCurrency;
    if (parsed.data.timezone !== undefined) updates.timezone = parsed.data.timezone;
    if (parsed.data.defaultReminderDays !== undefined) updates.defaultReminderDays = parsed.data.defaultReminderDays;
    if (parsed.data.defaultReminderTime !== undefined) updates.defaultReminderTime = parsed.data.defaultReminderTime;
    if (parsed.data.telegramNotificationsEnabled !== undefined) {
      updates.telegramNotificationsEnabled = parsed.data.telegramNotificationsEnabled;
    }

    const [updatedUser] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, dbUser.id))
      .returning();

    if (parsed.data.applyDefaultsToAll && updatedUser) {
      const userSubs = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.userId, dbUser.id));

      for (const sub of userSubs) {
        const nextPrefs: ReminderPreferences = {
          presetDays: updatedUser.defaultReminderDays,
          customDays: sub.reminderPreferences.customDays ?? [],
          customDateTimes: sub.reminderPreferences.customDateTimes ?? [],
          notificationTime: updatedUser.defaultReminderTime,
          timezone: updatedUser.timezone,
          useCustomTime: false,
        };
        await db
          .update(subscriptions)
          .set({ reminderPreferences: nextPrefs, updatedAt: new Date() })
          .where(eq(subscriptions.id, sub.id));

        await syncRemindersForSubscription({
          userId: dbUser.id,
          subscriptionId: sub.id,
          nextRenewalDate: sub.nextRenewalDate,
          status: sub.status,
          remindersEnabled: sub.remindersEnabled,
          reminderPreferences: nextPrefs,
        });
      }
    }

    const profile = await getUserProfileWithTelegram(dbUser.id);
    res.json({ profile });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});

app.delete('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    await db.delete(users).where(eq(users.id, dbUser.id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete account error:', err);
    res.status(500).json({ error: 'Failed to delete account data.' });
  }
});

// ====================================================
// Subscriptions CRUD
// ====================================================

app.get('/api/subscriptions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const items = await fetchUserSubscriptions(dbUser.id);
    const summary = calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency);
    res.json({ subscriptions: items, summary });
  } catch (err) {
    console.error('Fetch subscriptions error:', err);
    res.status(500).json({ error: 'Failed to load subscriptions.' });
  }
});

app.post('/api/subscriptions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = subscriptionInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid subscription details.' });
      return;
    }

    const dbUser = await resolveDbUser(req);
    const data = parsed.data;
    const { day } = parseDateOnly(data.nextRenewalDate);

    const prefs: ReminderPreferences = data.reminderPreferences ?? {
      presetDays: dbUser.defaultReminderDays ?? DEFAULT_PRESET_DAYS,
      customDays: [],
      customDateTimes: [],
      notificationTime: dbUser.defaultReminderTime ?? DEFAULT_REMINDER_TIME,
      timezone: dbUser.timezone ?? DEFAULT_TIMEZONE,
      useCustomTime: false,
    };

    const [created] = await db
      .insert(subscriptions)
      .values({
        userId: dbUser.id,
        subscriptionName: data.subscriptionName,
        websiteUrl: sanitizeOptionalUrl(data.websiteUrl),
        logoUrl: sanitizeOptionalUrl(data.logoUrl),
        amountPaise: data.amountPaise,
        currency: data.currency || 'INR',
        billingCycle: data.billingCycle,
        category: data.category,
        nextRenewalDate: data.nextRenewalDate,
        originalBillingDay: day,
        status: data.status,
        paymentMethod: data.paymentMethod ?? null,
        autoRenewal: data.autoRenewal,
        notes: data.notes ?? null,
        remindersEnabled: data.remindersEnabled,
        reminderPreferences: prefs,
        isDemo: false,
      })
      .returning();

    await syncRemindersForSubscription({
      userId: dbUser.id,
      subscriptionId: created.id,
      nextRenewalDate: created.nextRenewalDate,
      status: created.status,
      remindersEnabled: created.remindersEnabled,
      reminderPreferences: prefs,
    });

    if (data.demoDelayMinutes) {
      const scheduledAt = new Date(Date.now() + data.demoDelayMinutes * 60_000);
      await db.insert(reminders).values({
        userId: dbUser.id,
        subscriptionId: created.id,
        reminderType: 'demo',
        daysBefore: diffDaysDateOnly(created.nextRenewalDate, getTodayInTimezone(dbUser.timezone)),
        scheduledDateTime: scheduledAt,
        renewalDate: created.nextRenewalDate,
        timezone: dbUser.timezone,
        label: `Demo reminder in ${data.demoDelayMinutes} min`,
        repeatEveryCycle: false,
        isDemo: true,
        uniqueReminderKey: `${created.id}:demo:${Date.now()}`,
        status: 'pending',
      });
    }

    const items = await fetchUserSubscriptions(dbUser.id);
    const createdItem = items.find((i) => i.id === created.id) ?? mapSubRow(created);
    res.status(201).json({
      subscription: createdItem,
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency),
    });
  } catch (err) {
    console.error('Create subscription error:', err);
    res.status(500).json({ error: 'Failed to save subscription.' });
  }
});

app.put('/api/subscriptions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid subscription ID.' });
      return;
    }

    const parsed = subscriptionInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid subscription details.' });
      return;
    }

    const dbUser = await resolveDbUser(req);
    const [existing] = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, dbUser.id)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Subscription not found.' });
      return;
    }

    const data = parsed.data;
    const { day } = parseDateOnly(data.nextRenewalDate);
    const prefs = data.reminderPreferences ?? existing.reminderPreferences;

    const [updated] = await db
      .update(subscriptions)
      .set({
        subscriptionName: data.subscriptionName,
        websiteUrl: sanitizeOptionalUrl(data.websiteUrl),
        logoUrl: sanitizeOptionalUrl(data.logoUrl),
        amountPaise: data.amountPaise,
        currency: data.currency || existing.currency,
        billingCycle: data.billingCycle,
        category: data.category,
        nextRenewalDate: data.nextRenewalDate,
        originalBillingDay: day,
        status: data.status,
        paymentMethod: data.paymentMethod ?? null,
        autoRenewal: data.autoRenewal,
        notes: data.notes ?? null,
        remindersEnabled: data.remindersEnabled,
        reminderPreferences: prefs,
        updatedAt: new Date(),
      })
      .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, dbUser.id)))
      .returning();

    await syncRemindersForSubscription({
      userId: dbUser.id,
      subscriptionId: updated.id,
      nextRenewalDate: updated.nextRenewalDate,
      status: updated.status,
      remindersEnabled: updated.remindersEnabled,
      reminderPreferences: prefs,
    });

    const items = await fetchUserSubscriptions(dbUser.id);
    const updatedItem = items.find((i) => i.id === updated.id) ?? mapSubRow(updated);
    res.json({
      subscription: updatedItem,
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency),
    });
  } catch (err) {
    console.error('Update subscription error:', err);
    res.status(500).json({ error: 'Failed to update subscription.' });
  }
});

app.delete('/api/subscriptions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid subscription ID.' });
      return;
    }

    const dbUser = await resolveDbUser(req);
    const deleted = await db
      .delete(subscriptions)
      .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, dbUser.id)))
      .returning({ id: subscriptions.id });

    if (!deleted[0]) {
      res.status(404).json({ error: 'Subscription not found.' });
      return;
    }

    const items = await fetchUserSubscriptions(dbUser.id);
    res.json({
      ok: true,
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency),
    });
  } catch (err) {
    console.error('Delete subscription error:', err);
    res.status(500).json({ error: 'Failed to delete subscription.' });
  }
});

app.post('/api/subscriptions/:id/toggle-status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid subscription ID.' });
      return;
    }

    const dbUser = await resolveDbUser(req);
    const [existing] = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, dbUser.id)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Subscription not found.' });
      return;
    }

    const nextStatus = existing.status === 'active' ? 'paused' : 'active';
    const [updated] = await db
      .update(subscriptions)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, dbUser.id)))
      .returning();

    await syncRemindersForSubscription({
      userId: dbUser.id,
      subscriptionId: updated.id,
      nextRenewalDate: updated.nextRenewalDate,
      status: updated.status,
      remindersEnabled: updated.remindersEnabled,
      reminderPreferences: updated.reminderPreferences,
    });

    const items = await fetchUserSubscriptions(dbUser.id);
    res.json({
      subscription: items.find((i) => i.id === updated.id) ?? mapSubRow(updated),
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency),
    });
  } catch (err) {
    console.error('Toggle subscription status error:', err);
    res.status(500).json({ error: 'Failed to update subscription status.' });
  }
});

app.post('/api/subscriptions/:id/mark-renewed', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid subscription ID.' });
      return;
    }

    const dbUser = await resolveDbUser(req);
    const [existing] = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, dbUser.id)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Subscription not found.' });
      return;
    }

    const newRenewalDate = advanceRenewalDate(
      existing.nextRenewalDate,
      existing.billingCycle === 'yearly' ? 'yearly' : 'monthly',
      existing.originalBillingDay,
    );

    const paymentDate = getTodayInTimezone(dbUser.timezone);
    await db.insert(paymentHistory).values({
      userId: dbUser.id,
      subscriptionId: existing.id,
      subscriptionName: existing.subscriptionName,
      amountPaise: existing.amountPaise,
      currency: existing.currency,
      paymentDate,
      previousRenewalDate: existing.nextRenewalDate,
      nextRenewalDate: newRenewalDate,
      paymentStatus: 'recorded',
    });

    await recordSubscriptionRenewalAsExpense({
      userId: dbUser.id,
      subscriptionId: existing.id,
      subscriptionName: existing.subscriptionName,
      amountPaise: existing.amountPaise,
      currency: existing.currency,
      paymentMethod: existing.paymentMethod,
      previousRenewalDate: existing.nextRenewalDate,
      paymentDate,
      isDemo: existing.isDemo,
    });

    const [updated] = await db
      .update(subscriptions)
      .set({ nextRenewalDate: newRenewalDate, updatedAt: new Date() })
      .where(and(eq(subscriptions.id, id), eq(subscriptions.userId, dbUser.id)))
      .returning();

    await syncRemindersForSubscription({
      userId: dbUser.id,
      subscriptionId: updated.id,
      nextRenewalDate: updated.nextRenewalDate,
      status: updated.status,
      remindersEnabled: updated.remindersEnabled,
      reminderPreferences: updated.reminderPreferences,
    });

    const items = await fetchUserSubscriptions(dbUser.id);
    res.json({
      subscription: items.find((i) => i.id === updated.id) ?? mapSubRow(updated),
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency),
    });
  } catch (err) {
    console.error('Mark renewed error:', err);
    res.status(500).json({ error: 'Failed to mark subscription as renewed.' });
  }
});

// ====================================================
// Reminders, Notifications & Payment History
// ====================================================

app.get('/api/reminders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const rows = await db
      .select({
        id: reminders.id,
        userId: reminders.userId,
        subscriptionId: reminders.subscriptionId,
        subscriptionName: subscriptions.subscriptionName,
        reminderType: reminders.reminderType,
        daysBefore: reminders.daysBefore,
        scheduledDateTime: reminders.scheduledDateTime,
        renewalDate: reminders.renewalDate,
        timezone: reminders.timezone,
        label: reminders.label,
        repeatEveryCycle: reminders.repeatEveryCycle,
        isDemo: reminders.isDemo,
        uniqueReminderKey: reminders.uniqueReminderKey,
        status: reminders.status,
        sentAt: reminders.sentAt,
        retryCount: reminders.retryCount,
        nextRetryAt: reminders.nextRetryAt,
        errorMessage: reminders.errorMessage,
        createdAt: reminders.createdAt,
      })
      .from(reminders)
      .leftJoin(subscriptions, eq(reminders.subscriptionId, subscriptions.id))
      .where(eq(reminders.userId, dbUser.id))
      .orderBy(asc(reminders.scheduledDateTime))
      .limit(200);

    res.json({
      reminders: rows.map((r) => ({
        ...r,
        subscriptionName: r.subscriptionName || 'Subscription',
        scheduledDateTime: r.scheduledDateTime.toISOString(),
        sentAt: r.sentAt ? r.sentAt.toISOString() : null,
        nextRetryAt: r.nextRetryAt ? r.nextRetryAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Fetch reminders error:', err);
    res.status(500).json({ error: 'Failed to load scheduled reminders.' });
  }
});

app.delete('/api/reminders/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid reminder ID.' });
      return;
    }

    const dbUser = await resolveDbUser(req);
    await db
      .delete(reminders)
      .where(and(eq(reminders.id, id), eq(reminders.userId, dbUser.id)));

    res.json({ ok: true });
  } catch (err) {
    console.error('Delete reminder error:', err);
    res.status(500).json({ error: 'Failed to remove reminder.' });
  }
});

app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const rows = await db
      .select()
      .from(notificationHistory)
      .where(eq(notificationHistory.userId, dbUser.id))
      .orderBy(desc(notificationHistory.sentAt))
      .limit(150);

    res.json({
      notifications: rows.map((n) => ({
        ...n,
        sentAt: n.sentAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Fetch notification history error:', err);
    res.status(500).json({ error: 'Failed to load notification history.' });
  }
});

app.get('/api/payments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const rows = await db
      .select()
      .from(paymentHistory)
      .where(eq(paymentHistory.userId, dbUser.id))
      .orderBy(desc(paymentHistory.createdAt))
      .limit(150);

    res.json({
      payments: rows.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Fetch payments error:', err);
    res.status(500).json({ error: 'Failed to load payment history.' });
  }
});

// ====================================================
// Telegram Integration Endpoints
// ====================================================

app.get('/api/telegram/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const cfg = getTelegramEnvConfig();
    if (cfg.isConfigured && !cfg.username) {
      await fetchBotInfo(false);
    }
    await syncTelegramRuntimeState();
    const refreshedCfg = getTelegramEnvConfig();
    const runtime = getTelegramRuntimeState();

    const [conn] = await db
      .select()
      .from(telegramConnections)
      .where(and(eq(telegramConnections.userId, dbUser.id), eq(telegramConnections.connectionStatus, 'connected')))
      .limit(1);

    res.json({
      status: {
        botConfigured: refreshedCfg.isConfigured,
        botUsername: refreshedCfg.username || runtime.cachedBotUsername || null,
        webhookConfigured: runtime.mode === 'webhook' || refreshedCfg.hasExplicitWebhookSecret,
        connected: Boolean(conn && dbUser.telegramConnected),
        notificationsEnabled: dbUser.telegramNotificationsEnabled,
        telegramUsername: conn?.telegramUsername ?? null,
        connectedAt: conn?.connectedAt.toISOString() ?? null,
        schedulerActive: true,
        botMode: refreshedCfg.isConfigured ? runtime.mode : 'unconfigured',
        commandsRegistered: runtime.commandsRegistered,
        lastPollingError: runtime.lastPollingError,
        appBaseUrl: refreshedCfg.appBaseUrl || null,
      },
    });
  } catch (err) {
    console.error('Telegram status error:', err);
    res.status(500).json({ error: 'Failed to check Telegram connection status.' });
  }
});

app.post('/api/telegram/setup-webhook', requireAuth, async (req: AuthRequest, res) => {
  try {
    const bodySchema = z.object({
      baseUrl: z.string().trim().max(300).optional(),
    });
    const parsed = bodySchema.safeParse(req.body ?? {});
    const targetUrl =
      (parsed.success && parsed.data.baseUrl) || resolveRequestBaseUrl(req) || undefined;
    const result = await setupTelegramWebhook(targetUrl);
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Could not register Telegram webhook.' });
      return;
    }
    res.json(result);
  } catch (err) {
    console.error('Setup Telegram webhook error:', err);
    res.status(500).json({ error: 'Failed to register Telegram webhook.' });
  }
});

app.post('/api/telegram/use-polling', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const result = await switchToPollingMode();
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Could not switch bot to polling mode.' });
      return;
    }
    res.json(result);
  } catch (err) {
    console.error('Switch to polling error:', err);
    res.status(500).json({ error: 'Failed to activate polling mode.' });
  }
});

app.post('/api/telegram/poll-now', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const result = await syncTelegramUpdatesNow();
    if (!result.ok) {
      res.status(result.mode === 'unconfigured' ? 503 : 400).json({
        error: result.error || 'Could not sync Telegram updates.',
        mode: result.mode,
      });
      return;
    }
    res.json(result);
  } catch (err) {
    console.error('Telegram poll-now error:', err);
    res.status(500).json({ error: 'Failed to sync Telegram updates.' });
  }
});

app.post('/api/telegram/connect-token', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    if (process.env['VERCEL']) {
      await ensureVercelWebhook(resolveRequestBaseUrl(req)).catch((err) => {
        console.warn('Auto-webhook setup warning:', err);
      });
    }
    const result = await createTelegramLinkToken(dbUser.id);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to generate Telegram link.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/telegram/test', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const result = await sendTestNotificationForUser(dbUser.id);
    if (!result.ok) {
      res.status(result.notConfigured ? 503 : 400).json({
        error: result.error || 'Failed to send test notification.',
        notConfigured: Boolean(result.notConfigured),
      });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Telegram test error:', err);
    res.status(500).json({ error: 'Failed to send test notification.' });
  }
});

app.post('/api/telegram/disconnect', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    await disconnectTelegramForUser(dbUser.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('Telegram disconnect error:', err);
    res.status(500).json({ error: 'Failed to disconnect Telegram.' });
  }
});

// ====================================================
// Hackathon Live Demo Mode Endpoints
// ====================================================

app.post('/api/demo/load-samples', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const existingDemoCount = await ensureDemoSubscriptionsNotDuplicated(dbUser.id);
    if (existingDemoCount > 0) {
      const items = await fetchUserSubscriptions(dbUser.id);
      res.json({
        subscriptions: items,
        summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency),
        loaded: 0,
        message: 'Sample subscriptions are already loaded.',
      });
      return;
    }

    const samples = buildSampleSubscriptionsData(dbUser.timezone || DEFAULT_TIMEZONE);
    for (const s of samples) {
      const { day } = parseDateOnly(s.nextRenewalDate);
      const prefs: ReminderPreferences = {
        presetDays: dbUser.defaultReminderDays ?? DEFAULT_PRESET_DAYS,
        customDays: [],
        customDateTimes: [],
        notificationTime: dbUser.defaultReminderTime ?? DEFAULT_REMINDER_TIME,
        timezone: dbUser.timezone ?? DEFAULT_TIMEZONE,
        useCustomTime: false,
      };
      // Reminders intentionally disabled on sample rows so real Telegram alerts
      // are never sent automatically without explicit user action.
      await db.insert(subscriptions).values({
        userId: dbUser.id,
        subscriptionName: s.subscriptionName,
        websiteUrl: s.websiteUrl,
        logoUrl: null,
        amountPaise: s.amountPaise,
        currency: s.currency,
        billingCycle: s.billingCycle,
        category: s.category,
        nextRenewalDate: s.nextRenewalDate,
        originalBillingDay: day,
        status: 'active',
        paymentMethod: s.paymentMethod,
        autoRenewal: s.autoRenewal,
        notes: s.notes,
        remindersEnabled: false,
        reminderPreferences: prefs,
        isDemo: true,
      });
    }

    const items = await fetchUserSubscriptions(dbUser.id);
    res.json({
      subscriptions: items,
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency),
      loaded: samples.length,
    });
  } catch (err) {
    console.error('Load sample data error:', err);
    res.status(500).json({ error: 'Failed to load sample subscriptions.' });
  }
});

app.post('/api/demo/clear', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    await clearDemoSubscriptionsForUser(dbUser.id);
    const items = await fetchUserSubscriptions(dbUser.id);
    res.json({
      subscriptions: items,
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency),
    });
  } catch (err) {
    console.error('Clear demo data error:', err);
    res.status(500).json({ error: 'Failed to clear demo data.' });
  }
});

app.post('/api/demo/schedule-reminder', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      subscriptionId: z.number().int().positive(),
      delayMinutes: z.number().int().min(1).max(60),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select a valid subscription and delay (1–60 minutes).' });
      return;
    }

    const dbUser = await resolveDbUser(req);
    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.id, parsed.data.subscriptionId), eq(subscriptions.userId, dbUser.id)))
      .limit(1);

    if (!sub) {
      res.status(404).json({ error: 'Subscription not found.' });
      return;
    }

    const scheduledAt = new Date(Date.now() + parsed.data.delayMinutes * 60_000);
    const today = getTodayInTimezone(dbUser.timezone);
    const [rem] = await db
      .insert(reminders)
      .values({
        userId: dbUser.id,
        subscriptionId: sub.id,
        reminderType: 'demo',
        daysBefore: diffDaysDateOnly(sub.nextRenewalDate, today),
        scheduledDateTime: scheduledAt,
        renewalDate: sub.nextRenewalDate,
        timezone: dbUser.timezone,
        label: `Demo alert in ${parsed.data.delayMinutes} min`,
        repeatEveryCycle: false,
        isDemo: true,
        uniqueReminderKey: `${sub.id}:demo:${Date.now()}:${parsed.data.delayMinutes}`,
        status: 'pending',
      })
      .returning();

    res.status(201).json({
      reminder: {
        ...rem,
        subscriptionName: sub.subscriptionName,
        scheduledDateTime: rem.scheduledDateTime.toISOString(),
        sentAt: null,
        nextRetryAt: null,
        createdAt: rem.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Schedule demo reminder error:', err);
    res.status(500).json({ error: 'Failed to schedule demo reminder.' });
  }
});

app.post('/api/demo/send-instant', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      subscriptionId: z.number().int().positive(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select a valid subscription.' });
      return;
    }

    const dbUser = await resolveDbUser(req);
    const [conn] = await db
      .select()
      .from(telegramConnections)
      .where(and(eq(telegramConnections.userId, dbUser.id), eq(telegramConnections.connectionStatus, 'connected')))
      .limit(1);

    if (!conn) {
      res.status(400).json({ error: 'Connect your Telegram account first to send a real instant reminder.' });
      return;
    }

    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.id, parsed.data.subscriptionId), eq(subscriptions.userId, dbUser.id)))
      .limit(1);

    if (!sub) {
      res.status(404).json({ error: 'Subscription not found.' });
      return;
    }

    const today = getTodayInTimezone(dbUser.timezone);
    const daysRemaining = diffDaysDateOnly(sub.nextRenewalDate, today);
    const { text, inlineKeyboard } = buildReminderMessage({
      fullName: dbUser.fullName,
      subscriptionName: sub.subscriptionName,
      amountPaise: sub.amountPaise,
      currency: sub.currency,
      billingCycle: sub.billingCycle,
      category: sub.category,
      nextRenewalDate: sub.nextRenewalDate,
      daysRemaining,
      autoRenewal: sub.autoRenewal,
      reminderType: 'demo',
      daysBefore: daysRemaining,
      label: 'Instant demo reminder',
      isDemo: true,
      subscriptionId: sub.id,
    });

    const delivery = await sendTelegramMessage({
      chatId: conn.telegramChatId,
      text,
      inlineKeyboard,
    });

    await logNotification({
      userId: dbUser.id,
      subscriptionId: sub.id,
      subscriptionName: sub.subscriptionName,
      notificationType: 'demo',
      message: text,
      deliveryStatus: delivery.ok ? 'sent' : 'failed',
      errorMessage: delivery.error ?? null,
      isDemo: true,
    });

    if (!delivery.ok) {
      res.status(delivery.notConfigured ? 503 : 400).json({
        error: delivery.error || 'Telegram rejected the message.',
        notConfigured: Boolean(delivery.notConfigured),
      });
      return;
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('Send instant demo reminder error:', err);
    res.status(500).json({ error: 'Failed to send instant Telegram reminder.' });
  }
});

// ====================================================
// Smart Insights & Deterministic Static Assistant
// ====================================================

app.get('/api/ai/insights', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const items = await fetchUserSubscriptions(dbUser.id);
    const insights = buildDeterministicQuickInsights({
      subscriptions: items,
      timezone: dbUser.timezone,
      currency: dbUser.preferredCurrency,
    });
    res.json({ insights });
  } catch (err) {
    console.error('Insights error:', err);
    res.status(500).json({ error: 'Failed to compute insights.' });
  }
});

app.post('/api/ai/ask', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      question: z.string().trim().min(2).max(500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a clear question about your subscriptions.' });
      return;
    }

    const dbUser = await resolveDbUser(req);
    const items = await fetchUserSubscriptions(dbUser.id);
    const payRows = await db
      .select()
      .from(paymentHistory)
      .where(eq(paymentHistory.userId, dbUser.id))
      .orderBy(desc(paymentHistory.createdAt))
      .limit(100);

    const payments: PaymentHistoryItem[] = payRows.map((p) => ({
      ...p,
      createdAt: p.createdAt.toISOString(),
    }));

    const result = answerWithDeterministicAssistant({
      question: parsed.data.question,
      fullName: dbUser.fullName,
      subscriptions: items,
      payments,
      timezone: dbUser.timezone,
      currency: dbUser.preferredCurrency,
    });

    res.json(result);
  } catch (err) {
    console.error('Smart Assistant error:', err);
    res.status(500).json({ error: 'Unable to analyze your subscriptions right now.' });
  }
});

// ====================================================
// CSV Export
// ====================================================

app.get('/api/export/csv', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const items = await fetchUserSubscriptions(dbUser.id);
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
      'Website',
      'Notes',
    ];
    const lines = [headers.map(escapeCsvCell).join(',')];
    for (const s of items) {
      lines.push(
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
          s.websiteUrl || '',
          s.notes || '',
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="yaadrakho-subscriptions.csv"');
    res.send(lines.join('\n'));
  } catch (err) {
    console.error('CSV export error:', err);
    res.status(500).json({ error: 'Failed to export CSV.' });
  }
});

// Register Expense Tracker, Budget, Affordability & Alert Routes
registerExpenseRoutes(app);
// Register Persistent Split Tracker & UPI Settle Reminder Routes
registerSplitRoutes(app);
// Register Owner-Only Admin Console Routes (enforced strictly via shyamweb27@gmail.com)
registerAdminRoutes(app);

// Ensure unexpected server errors always return JSON instead of HTML/plain text
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled API error:', err);
  if (res.headersSent) return;
  const message =
    err instanceof SyntaxError && 'body' in err
      ? 'Invalid JSON request body.'
      : 'Internal server error.';
  res.status(err instanceof SyntaxError ? 400 : 500).json({ error: message });
});

export { app };
export default app;
