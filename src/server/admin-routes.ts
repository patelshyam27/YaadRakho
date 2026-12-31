import type { Express } from 'express';
import { desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  budgets,
  categoryBudgets,
  customExpenseCategories,
  expenseAlertHistory,
  expenseNotificationPrefs,
  expenses,
  notificationHistory,
  paymentHistory,
  recurringExpenses,
  reminders,
  subscriptions,
  telegramConnections,
  telegramLinkTokens,
  telegramProcessedUpdates,
  telegramSessions,
  users,
} from '../db/schema.ts';
import { requireAdmin, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { isOwnerAdminEmail } from '../shared/admin.ts';
import { getMonthlyEquivalentPaise, getTodayInTimezone } from '../shared/calculations.ts';
import {
  escapeCsvCell,
  processScheduledExpenseReports,
  resetExpenseDemoData,
} from './expense-engine.ts';
import {
  clearDemoSubscriptionsForUser,
  disconnectTelegramForUser,
  fetchBotInfo,
  getTelegramEnvConfig,
  getTelegramRuntimeState,
  logNotification,
  processDueReminders,
  registerBotCommands,
  sendTelegramMessage,
  setupTelegramWebhook,
  switchToPollingMode,
  syncTelegramUpdatesNow,
} from './telegram.ts';

function resolveBaseUrlForAdmin(req: AuthRequest): string | undefined {
  const configured = process.env['APP_BASE_URL']?.trim() || process.env['APP_URL']?.trim();
  if (configured && configured.startsWith('https://')) {
    return configured.replace(/\/$/, '');
  }
  const forwardedHost = req.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || req.get('host')?.trim();
  if (!host || /^(localhost|127\.0\.0\.1)(:|$)/i.test(host)) return undefined;
  const proto = req.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol;
  if (proto === 'https' || Boolean(process.env['VERCEL'])) {
    return `https://${host}`;
  }
  return undefined;
}

const idParamSchema = z.coerce.number().int().positive();

export function registerAdminRoutes(app: Express): void {
  // ----------------------------------------------------
  // 1. Platform Overview, Metrics, Trends & System Health
  // ----------------------------------------------------
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const dbStart = Date.now();
      await db.execute(sql`SELECT 1`);
      const dbLatencyMs = Date.now() - dbStart;

      const [
        allUsers,
        allTgConns,
        allBudgets,
        allExpenses,
        allRecurring,
        allSubs,
        allReminders,
        allNotifs,
        allExpAlerts,
        allPayments,
        catBudgetsCountRow,
        customCatsCountRow,
        linkTokensCountRow,
        sessionsCountRow,
        processedUpdatesCountRow,
      ] = await Promise.all([
        db.select().from(users),
        db.select().from(telegramConnections),
        db.select().from(budgets),
        db
          .select({
            id: expenses.id,
            userId: expenses.userId,
            amountPaise: expenses.amountPaise,
            category: expenses.category,
            expenseDate: expenses.expenseDate,
            source: expenses.source,
            isDemo: expenses.isDemo,
          })
          .from(expenses),
        db
          .select({
            id: recurringExpenses.id,
            status: recurringExpenses.status,
            isDemo: recurringExpenses.isDemo,
          })
          .from(recurringExpenses),
        db
          .select({
            id: subscriptions.id,
            amountPaise: subscriptions.amountPaise,
            billingCycle: subscriptions.billingCycle,
            category: subscriptions.category,
            status: subscriptions.status,
            isDemo: subscriptions.isDemo,
          })
          .from(subscriptions),
        db
          .select({
            id: reminders.id,
            status: reminders.status,
          })
          .from(reminders),
        db
          .select({
            id: notificationHistory.id,
            deliveryStatus: notificationHistory.deliveryStatus,
          })
          .from(notificationHistory),
        db
          .select({
            id: expenseAlertHistory.id,
            deliveryStatus: expenseAlertHistory.deliveryStatus,
          })
          .from(expenseAlertHistory),
        db
          .select({
            id: paymentHistory.id,
            amountPaise: paymentHistory.amountPaise,
          })
          .from(paymentHistory),
        db.select({ count: sql<number>`count(*)::int` }).from(categoryBudgets),
        db.select({ count: sql<number>`count(*)::int` }).from(customExpenseCategories),
        db.select({ count: sql<number>`count(*)::int` }).from(telegramLinkTokens),
        db.select({ count: sql<number>`count(*)::int` }).from(telegramSessions),
        db.select({ count: sql<number>`count(*)::int` }).from(telegramProcessedUpdates),
      ]);

      const nowMs = Date.now();
      const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
      const thirtyDaysAgo = nowMs - 30 * 24 * 60 * 60 * 1000;

      const users7dCount = allUsers.filter((u) => u.createdAt.getTime() >= sevenDaysAgo).length;
      const users30dCount = allUsers.filter((u) => u.createdAt.getTime() >= thirtyDaysAgo).length;
      const telegramConnectedCount = allUsers.filter((u) => u.telegramConnected).length;
      const budgetsConfiguredCount = allBudgets.filter((b) => b.monthlyBudgetPaise > 0).length;

      const expensesTotalPaise = allExpenses.reduce((acc, e) => acc + e.amountPaise, 0);
      const expensesDemoCount = allExpenses.filter((e) => e.isDemo).length;
      const activeSubscriptions = allSubs.filter((s) => s.status === 'active');
      const pausedSubscriptionsCount = allSubs.filter((s) => s.status === 'paused').length;
      const monthlySubBurnPaise = Math.round(
        activeSubscriptions.reduce(
          (acc, s) =>
            acc +
            getMonthlyEquivalentPaise({
              amountPaise: s.amountPaise,
              billingCycle: s.billingCycle === 'yearly' ? 'yearly' : 'monthly',
            }),
          0,
        ),
      );
      const yearlySubVolumePaise = monthlySubBurnPaise * 12;

      const remindersPendingCount = allReminders.filter((r) => r.status === 'pending').length;
      const remindersSentCount = allReminders.filter((r) => r.status === 'sent').length;
      const remindersFailedCount = allReminders.filter((r) => r.status === 'failed').length;

      const notifSentCount = allNotifs.filter((n) => n.deliveryStatus === 'sent').length;
      const notifFailedCount = allNotifs.filter((n) => n.deliveryStatus === 'failed').length;
      const expAlertSentCount = allExpAlerts.filter((a) => a.deliveryStatus === 'sent').length;
      const expAlertFailedCount = allExpAlerts.filter((a) => a.deliveryStatus === 'failed').length;
      const paymentsTotalPaise = allPayments.reduce((acc, p) => acc + p.amountPaise, 0);

      // Build 14-day daily trend in IST
      const todayStr = getTodayInTimezone('Asia/Kolkata');
      const todayDate = new Date(`${todayStr}T00:00:00Z`);
      const trendMap = new Map<
        string,
        { date: string; newUsers: number; expensesCount: number; expensesTotalPaise: number }
      >();
      for (let i = 13; i >= 0; i--) {
        const d = new Date(todayDate.getTime() - i * 24 * 60 * 60 * 1000);
        const key = d.toISOString().slice(0, 10);
        trendMap.set(key, { date: key, newUsers: 0, expensesCount: 0, expensesTotalPaise: 0 });
      }
      for (const u of allUsers) {
        const key = u.createdAt.toISOString().slice(0, 10);
        const slot = trendMap.get(key);
        if (slot) slot.newUsers += 1;
      }
      for (const e of allExpenses) {
        const slot = trendMap.get(e.expenseDate);
        if (slot) {
          slot.expensesCount += 1;
          slot.expensesTotalPaise += e.amountPaise;
        }
      }

      // Top platform categories
      const expCatMap = new Map<string, { category: string; count: number; totalPaise: number }>();
      for (const e of allExpenses) {
        const cur = expCatMap.get(e.category) ?? { category: e.category, count: 0, totalPaise: 0 };
        cur.count += 1;
        cur.totalPaise += e.amountPaise;
        expCatMap.set(e.category, cur);
      }
      const topExpenseCategories = [...expCatMap.values()]
        .sort((a, b) => b.totalPaise - a.totalPaise)
        .slice(0, 8);

      const subCatMap = new Map<string, { category: string; count: number; monthlyPaise: number }>();
      for (const s of activeSubscriptions) {
        const cur = subCatMap.get(s.category) ?? { category: s.category, count: 0, monthlyPaise: 0 };
        cur.count += 1;
        cur.monthlyPaise += Math.round(
          getMonthlyEquivalentPaise({
            amountPaise: s.amountPaise,
            billingCycle: s.billingCycle === 'yearly' ? 'yearly' : 'monthly',
          }),
        );
        subCatMap.set(s.category, cur);
      }
      const topSubscriptionCategories = [...subCatMap.values()]
        .sort((a, b) => b.monthlyPaise - a.monthlyPaise)
        .slice(0, 8);

      // Bot runtime info (never exposing secret token)
      const tgEnv = getTelegramEnvConfig();
      const tgRuntime = getTelegramRuntimeState();
      const botInfo = tgEnv.isConfigured ? await fetchBotInfo() : { ok: false, username: undefined };

      let webhookUrl: string | null = null;
      let webhookPendingUpdates = 0;
      let webhookLastError: string | null = null;
      if (tgEnv.isConfigured) {
        try {
          const whRes = await fetch(`https://api.telegram.org/bot${tgEnv.token}/getWebhookInfo`);
          if (whRes.ok) {
            const whJson = (await whRes.json()) as {
              ok?: boolean;
              result?: {
                url?: string;
                pending_update_count?: number;
                last_error_message?: string;
              };
            };
            if (whJson.ok && whJson.result) {
              webhookUrl = whJson.result.url || null;
              webhookPendingUpdates = whJson.result.pending_update_count ?? 0;
              webhookLastError = whJson.result.last_error_message || null;
            }
          }
        } catch {
          // Ignore Telegram network timeout
        }
      }

      const mem = process.memoryUsage();
      res.json({
        kpis: {
          usersCount: allUsers.length,
          users7dCount,
          users30dCount,
          telegramConnectedCount,
          telegramConnectionsTableCount: allTgConns.length,
          budgetsConfiguredCount,
          expensesCount: allExpenses.length,
          expensesTotalPaise,
          expensesDemoCount,
          recurringCount: allRecurring.length,
          recurringActiveCount: allRecurring.filter((r) => r.status === 'active').length,
          subscriptionsCount: allSubs.length,
          activeSubscriptionsCount: activeSubscriptions.length,
          pausedSubscriptionsCount,
          monthlySubBurnPaise,
          yearlySubVolumePaise,
          remindersPendingCount,
          remindersSentCount,
          remindersFailedCount,
          notifSentCount,
          notifFailedCount,
          expAlertSentCount,
          expAlertFailedCount,
          paymentsCount: allPayments.length,
          paymentsTotalPaise,
        },
        dailyTrend: [...trendMap.values()],
        topExpenseCategories,
        topSubscriptionCategories,
        tableRowCounts: {
          users: allUsers.length,
          subscriptions: allSubs.length,
          expenses: allExpenses.length,
          recurring_expenses: allRecurring.length,
          budgets: allBudgets.length,
          category_budgets: catBudgetsCountRow[0]?.count ?? 0,
          custom_expense_categories: customCatsCountRow[0]?.count ?? 0,
          reminders: allReminders.length,
          notification_history: allNotifs.length,
          expense_alert_history: allExpAlerts.length,
          payment_history: allPayments.length,
          telegram_connections: allTgConns.length,
          telegram_link_tokens: linkTokensCountRow[0]?.count ?? 0,
          telegram_sessions: sessionsCountRow[0]?.count ?? 0,
          telegram_processed_updates: processedUpdatesCountRow[0]?.count ?? 0,
        },
        system: {
          nodeVersion: process.version,
          runtime: process.env['VERCEL'] ? 'Vercel Serverless' : 'Node.js Express',
          uptimeSeconds: Math.round(process.uptime()),
          memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
          memoryHeapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
          dbLatencyMs,
          telegram: {
            isConfigured: tgEnv.isConfigured,
            botUsername: botInfo.username || tgEnv.username || tgRuntime.cachedBotUsername || null,
            mode: tgRuntime.mode,
            pollingActive: tgRuntime.pollingActive,
            lastPollingAt: tgRuntime.lastPollingAt,
            lastPollingError: tgRuntime.lastPollingError,
            commandsRegistered: tgRuntime.commandsRegistered,
            webhookUrl,
            webhookPendingUpdates,
            webhookLastError,
          },
        },
      });
    } catch (err) {
      console.error('Admin overview error:', err);
      res.status(500).json({ error: 'Failed to load admin overview.' });
    }
  });

  // ----------------------------------------------------
  // 2. Users Directory & Deep Per-User Inspection
  // ----------------------------------------------------
  app.get('/api/admin/users', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [allUsers, allConns, allBudgets, allExpenses, allSubs, allRecurring, allExpAlerts] =
        await Promise.all([
          db.select().from(users).orderBy(desc(users.createdAt)),
          db.select().from(telegramConnections),
          db.select().from(budgets),
          db
            .select({
              userId: expenses.userId,
              amountPaise: expenses.amountPaise,
              isDemo: expenses.isDemo,
            })
            .from(expenses),
          db
            .select({
              userId: subscriptions.userId,
              amountPaise: subscriptions.amountPaise,
              billingCycle: subscriptions.billingCycle,
              status: subscriptions.status,
              isDemo: subscriptions.isDemo,
            })
            .from(subscriptions),
          db
            .select({ userId: recurringExpenses.userId, isDemo: recurringExpenses.isDemo })
            .from(recurringExpenses),
          db.select({ userId: expenseAlertHistory.userId }).from(expenseAlertHistory),
        ]);

      const connByUser = new Map(allConns.map((c) => [c.userId, c]));
      const budgetByUser = new Map(allBudgets.map((b) => [b.userId, b]));

      const expAgg = new Map<number, { count: number; totalPaise: number; hasDemo: boolean }>();
      for (const e of allExpenses) {
        const cur = expAgg.get(e.userId) ?? { count: 0, totalPaise: 0, hasDemo: false };
        cur.count += 1;
        cur.totalPaise += e.amountPaise;
        if (e.isDemo) cur.hasDemo = true;
        expAgg.set(e.userId, cur);
      }

      const subAgg = new Map<
        number,
        { count: number; activeCount: number; monthlyBurnPaise: number; hasDemo: boolean }
      >();
      for (const s of allSubs) {
        const cur = subAgg.get(s.userId) ?? {
          count: 0,
          activeCount: 0,
          monthlyBurnPaise: 0,
          hasDemo: false,
        };
        cur.count += 1;
        if (s.status === 'active') {
          cur.activeCount += 1;
          cur.monthlyBurnPaise += Math.round(
            getMonthlyEquivalentPaise({
              amountPaise: s.amountPaise,
              billingCycle: s.billingCycle === 'yearly' ? 'yearly' : 'monthly',
            }),
          );
        }
        if (s.isDemo) cur.hasDemo = true;
        subAgg.set(s.userId, cur);
      }

      const recCount = new Map<number, { count: number; hasDemo: boolean }>();
      for (const r of allRecurring) {
        const cur = recCount.get(r.userId) ?? { count: 0, hasDemo: false };
        cur.count += 1;
        if (r.isDemo) cur.hasDemo = true;
        recCount.set(r.userId, cur);
      }

      const alertCount = new Map<number, number>();
      for (const a of allExpAlerts) {
        alertCount.set(a.userId, (alertCount.get(a.userId) ?? 0) + 1);
      }

      const rows = allUsers.map((u) => {
        const conn = connByUser.get(u.id);
        const bud = budgetByUser.get(u.id);
        const ex = expAgg.get(u.id) ?? { count: 0, totalPaise: 0, hasDemo: false };
        const sb = subAgg.get(u.id) ?? {
          count: 0,
          activeCount: 0,
          monthlyBurnPaise: 0,
          hasDemo: false,
        };
        const rc = recCount.get(u.id) ?? { count: 0, hasDemo: false };

        return {
          id: u.id,
          uid: u.uid,
          fullName: u.fullName,
          email: u.email,
          photoUrl: u.photoUrl,
          isOwner: isOwnerAdminEmail(u.email),
          preferredCurrency: u.preferredCurrency,
          timezone: u.timezone,
          telegramConnected: u.telegramConnected && conn?.connectionStatus === 'connected',
          telegramNotificationsEnabled: u.telegramNotificationsEnabled,
          telegramUsername: conn?.telegramUsername || null,
          telegramChatId: conn?.telegramChatId || null,
          telegramConnectedAt: conn?.connectedAt ? conn.connectedAt.toISOString() : null,
          monthlyBudgetPaise: bud?.monthlyBudgetPaise ?? 0,
          monthlyIncomePaise: bud?.monthlyIncomePaise ?? null,
          expensesCount: ex.count,
          totalSpentPaise: ex.totalPaise,
          subscriptionsCount: sb.count,
          activeSubscriptionsCount: sb.activeCount,
          monthlySubBurnPaise: sb.monthlyBurnPaise,
          recurringCount: rc.count,
          alertsCount: alertCount.get(u.id) ?? 0,
          hasDemoData: ex.hasDemo || sb.hasDemo || rc.hasDemo,
          createdAt: u.createdAt.toISOString(),
          updatedAt: u.updatedAt.toISOString(),
        };
      });

      res.json({ users: rows });
    } catch (err) {
      console.error('Admin users list error:', err);
      res.status(500).json({ error: 'Failed to load users list.' });
    }
  });

  app.get('/api/admin/users/:userId', requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params['userId']);
      if (!parsedId.success) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      const userId = parsedId.data;

      const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const [
        [tgConn],
        [budget],
        catBudgets,
        userSubs,
        userExpenses,
        userRecurring,
        userNotifs,
        userAlerts,
        userPayments,
      ] = await Promise.all([
        db.select().from(telegramConnections).where(eq(telegramConnections.userId, userId)).limit(1),
        db.select().from(budgets).where(eq(budgets.userId, userId)).limit(1),
        db.select().from(categoryBudgets).where(eq(categoryBudgets.userId, userId)),
        db
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.userId, userId))
          .orderBy(desc(subscriptions.createdAt)),
        db
          .select()
          .from(expenses)
          .where(eq(expenses.userId, userId))
          .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt))
          .limit(60),
        db.select().from(recurringExpenses).where(eq(recurringExpenses.userId, userId)),
        db
          .select()
          .from(notificationHistory)
          .where(eq(notificationHistory.userId, userId))
          .orderBy(desc(notificationHistory.sentAt))
          .limit(30),
        db
          .select()
          .from(expenseAlertHistory)
          .where(eq(expenseAlertHistory.userId, userId))
          .orderBy(desc(expenseAlertHistory.sentAt))
          .limit(30),
        db
          .select()
          .from(paymentHistory)
          .where(eq(paymentHistory.userId, userId))
          .orderBy(desc(paymentHistory.createdAt))
          .limit(30),
      ]);

      res.json({
        user: {
          ...user,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString(),
        },
        telegramConnection: tgConn
          ? {
              ...tgConn,
              connectedAt: tgConn.connectedAt.toISOString(),
            }
          : null,
        budget: budget ?? null,
        categoryBudgets: catBudgets,
        subscriptions: userSubs,
        expenses: userExpenses,
        recurringExpenses: userRecurring,
        notificationHistory: userNotifs,
        expenseAlertHistory: userAlerts,
        paymentHistory: userPayments,
      });
    } catch (err) {
      console.error('Admin user detail error:', err);
      res.status(500).json({ error: 'Failed to inspect user.' });
    }
  });

  app.patch('/api/admin/users/:userId', requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params['userId']);
      if (!parsedId.success) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      const schema = z.object({
        telegramNotificationsEnabled: z.boolean().optional(),
        timezone: z.string().trim().min(1).max(64).optional(),
        fullName: z.string().trim().min(1).max(120).optional(),
      });
      const parsedBody = schema.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json({ error: parsedBody.error.issues[0]?.message || 'Invalid user update.' });
        return;
      }

      const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
      if (parsedBody.data.telegramNotificationsEnabled !== undefined) {
        updates.telegramNotificationsEnabled = parsedBody.data.telegramNotificationsEnabled;
      }
      if (parsedBody.data.timezone !== undefined) updates.timezone = parsedBody.data.timezone;
      if (parsedBody.data.fullName !== undefined) updates.fullName = parsedBody.data.fullName;

      const [updated] = await db
        .update(users)
        .set(updates)
        .where(eq(users.id, parsedId.data))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({ ok: true, user: updated });
    } catch (err) {
      console.error('Admin user update error:', err);
      res.status(500).json({ error: 'Failed to update user.' });
    }
  });

  app.post('/api/admin/users/:userId/telegram-dm', requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params['userId']);
      if (!parsedId.success) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      const schema = z.object({
        message: z.string().trim().min(1, 'Message cannot be empty').max(2000),
      });
      const parsedBody = schema.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json({ error: parsedBody.error.issues[0]?.message || 'Invalid message.' });
        return;
      }

      const [conn] = await db
        .select()
        .from(telegramConnections)
        .where(eq(telegramConnections.userId, parsedId.data))
        .limit(1);

      if (!conn || conn.connectionStatus !== 'connected') {
        res.status(400).json({ error: 'User does not have an active Telegram connection.' });
        return;
      }

      const text = `📣 Message from YaadRakho Admin\n\n${parsedBody.data.message}`;
      const delivery = await sendTelegramMessage({
        chatId: conn.telegramChatId,
        text,
      });

      await logNotification({
        userId: parsedId.data,
        subscriptionName: 'Admin Direct Message',
        notificationType: 'admin_dm',
        message: text,
        deliveryStatus: delivery.ok ? 'sent' : 'failed',
        errorMessage: delivery.error ?? null,
      });

      if (!delivery.ok) {
        res.status(delivery.notConfigured ? 503 : 400).json({
          error: delivery.error || 'Telegram delivery failed.',
        });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Admin DM error:', err);
      res.status(500).json({ error: 'Failed to send Telegram message.' });
    }
  });

  app.post('/api/admin/users/:userId/disconnect-telegram', requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params['userId']);
      if (!parsedId.success) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      await disconnectTelegramForUser(parsedId.data);
      res.json({ ok: true });
    } catch (err) {
      console.error('Admin disconnect telegram error:', err);
      res.status(500).json({ error: 'Failed to disconnect user Telegram.' });
    }
  });

  app.post('/api/admin/users/:userId/clear-demo', requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params['userId']);
      if (!parsedId.success) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      await clearDemoSubscriptionsForUser(parsedId.data);
      await resetExpenseDemoData(parsedId.data);
      res.json({ ok: true });
    } catch (err) {
      console.error('Admin clear user demo error:', err);
      res.status(500).json({ error: 'Failed to clear demo data for user.' });
    }
  });

  app.delete('/api/admin/users/:userId', requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params['userId']);
      if (!parsedId.success) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      const [target] = await db
        .select()
        .from(users)
        .where(eq(users.id, parsedId.data))
        .limit(1);

      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (isOwnerAdminEmail(target.email)) {
        res.status(400).json({ error: 'Owner admin account cannot be deleted from the admin panel.' });
        return;
      }

      await db.delete(users).where(eq(users.id, target.id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Admin delete user error:', err);
      res.status(500).json({ error: 'Failed to delete user.' });
    }
  });

  // ----------------------------------------------------
  // 3. Global Ledgers (Expenses, Subscriptions, Payments)
  // ----------------------------------------------------
  app.get('/api/admin/ledgers', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [allUsers, expRows, subRows, payRows] = await Promise.all([
        db.select({ id: users.id, fullName: users.fullName, email: users.email }).from(users),
        db
          .select()
          .from(expenses)
          .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt))
          .limit(250),
        db
          .select()
          .from(subscriptions)
          .orderBy(desc(subscriptions.createdAt))
          .limit(250),
        db
          .select()
          .from(paymentHistory)
          .orderBy(desc(paymentHistory.createdAt))
          .limit(150),
      ]);

      const userById = new Map(allUsers.map((u) => [u.id, u]));
      res.json({
        expenses: expRows.map((e) => ({
          ...e,
          userEmail: userById.get(e.userId)?.email || 'Unknown',
          userName: userById.get(e.userId)?.fullName || 'Unknown',
          createdAt: e.createdAt.toISOString(),
          updatedAt: e.updatedAt.toISOString(),
        })),
        subscriptions: subRows.map((s) => ({
          ...s,
          userEmail: userById.get(s.userId)?.email || 'Unknown',
          userName: userById.get(s.userId)?.fullName || 'Unknown',
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
        })),
        payments: payRows.map((p) => ({
          ...p,
          userEmail: userById.get(p.userId)?.email || 'Unknown',
          userName: userById.get(p.userId)?.fullName || 'Unknown',
          createdAt: p.createdAt.toISOString(),
        })),
      });
    } catch (err) {
      console.error('Admin ledgers error:', err);
      res.status(500).json({ error: 'Failed to load platform ledgers.' });
    }
  });

  app.delete('/api/admin/expenses/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params['id']);
      if (!parsedId.success) {
        res.status(400).json({ error: 'Invalid expense ID.' });
        return;
      }
      await db.delete(expenses).where(eq(expenses.id, parsedId.data));
      res.json({ ok: true });
    } catch (err) {
      console.error('Admin delete expense error:', err);
      res.status(500).json({ error: 'Failed to delete expense.' });
    }
  });

  app.delete('/api/admin/subscriptions/:id', requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params['id']);
      if (!parsedId.success) {
        res.status(400).json({ error: 'Invalid subscription ID.' });
        return;
      }
      await db.delete(subscriptions).where(eq(subscriptions.id, parsedId.data));
      res.json({ ok: true });
    } catch (err) {
      console.error('Admin delete subscription error:', err);
      res.status(500).json({ error: 'Failed to delete subscription.' });
    }
  });

  // ----------------------------------------------------
  // 4. Reminders, Notifications & Expense Alert Logs
  // ----------------------------------------------------
  app.get('/api/admin/logs', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [allUsers, allSubs, remRows, notifRows, alertRows] = await Promise.all([
        db.select({ id: users.id, fullName: users.fullName, email: users.email }).from(users),
        db.select({ id: subscriptions.id, subscriptionName: subscriptions.subscriptionName }).from(subscriptions),
        db
          .select()
          .from(reminders)
          .orderBy(desc(reminders.scheduledDateTime))
          .limit(150),
        db
          .select()
          .from(notificationHistory)
          .orderBy(desc(notificationHistory.sentAt))
          .limit(150),
        db
          .select()
          .from(expenseAlertHistory)
          .orderBy(desc(expenseAlertHistory.sentAt))
          .limit(150),
      ]);

      const userById = new Map(allUsers.map((u) => [u.id, u]));
      const subById = new Map(allSubs.map((s) => [s.id, s.subscriptionName]));

      res.json({
        reminders: remRows.map((r) => ({
          ...r,
          userEmail: userById.get(r.userId)?.email || 'Unknown',
          subscriptionName: subById.get(r.subscriptionId) || 'Deleted Plan',
          scheduledDateTime: r.scheduledDateTime.toISOString(),
          sentAt: r.sentAt ? r.sentAt.toISOString() : null,
          nextRetryAt: r.nextRetryAt ? r.nextRetryAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        })),
        notificationHistory: notifRows.map((n) => ({
          ...n,
          userEmail: userById.get(n.userId)?.email || 'Unknown',
          sentAt: n.sentAt.toISOString(),
        })),
        expenseAlertHistory: alertRows.map((a) => ({
          ...a,
          userEmail: userById.get(a.userId)?.email || 'Unknown',
          sentAt: a.sentAt.toISOString(),
        })),
      });
    } catch (err) {
      console.error('Admin logs error:', err);
      res.status(500).json({ error: 'Failed to load logs.' });
    }
  });

  app.post('/api/admin/reminders/:id/cancel', requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params['id']);
      if (!parsedId.success) {
        res.status(400).json({ error: 'Invalid reminder ID.' });
        return;
      }
      await db
        .update(reminders)
        .set({ status: 'cancelled' })
        .where(eq(reminders.id, parsedId.data));
      res.json({ ok: true });
    } catch (err) {
      console.error('Admin cancel reminder error:', err);
      res.status(500).json({ error: 'Failed to cancel reminder.' });
    }
  });

  app.post('/api/admin/reminders/:id/retry', requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params['id']);
      if (!parsedId.success) {
        res.status(400).json({ error: 'Invalid reminder ID.' });
        return;
      }
      await db
        .update(reminders)
        .set({
          status: 'pending',
          retryCount: 0,
          nextRetryAt: new Date(),
          errorMessage: null,
        })
        .where(eq(reminders.id, parsedId.data));
      res.json({ ok: true });
    } catch (err) {
      console.error('Admin retry reminder error:', err);
      res.status(500).json({ error: 'Failed to requeue reminder.' });
    }
  });

  // ----------------------------------------------------
  // 5. Telegram Broadcast & Runtime Control
  // ----------------------------------------------------
  app.post('/api/admin/telegram/broadcast', requireAuth, requireAdmin, async (req, res) => {
    try {
      const schema = z.object({
        message: z.string().trim().min(1, 'Broadcast message is required').max(2000),
        target: z.enum(['all', 'enabled_only']).default('enabled_only'),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid broadcast payload.' });
        return;
      }

      const tgEnv = getTelegramEnvConfig();
      if (!tgEnv.isConfigured) {
        res.status(503).json({ error: 'TELEGRAM_BOT_TOKEN is not configured on the server.' });
        return;
      }

      const connectedRows = await db
        .select({
          userId: users.id,
          email: users.email,
          notificationsEnabled: users.telegramNotificationsEnabled,
          chatId: telegramConnections.telegramChatId,
          status: telegramConnections.connectionStatus,
        })
        .from(telegramConnections)
        .innerJoin(users, eq(telegramConnections.userId, users.id));

      const targets = connectedRows.filter(
        (r) =>
          r.status === 'connected' &&
          (parsed.data.target === 'all' || r.notificationsEnabled),
      );

      const text = `📢 YaadRakho Announcement\n\n${parsed.data.message}`;
      let sent = 0;
      let failed = 0;
      const errors: string[] = [];

      for (const row of targets) {
        const result = await sendTelegramMessage({ chatId: row.chatId, text });
        await logNotification({
          userId: row.userId,
          subscriptionName: 'Admin Broadcast',
          notificationType: 'admin_broadcast',
          message: text,
          deliveryStatus: result.ok ? 'sent' : 'failed',
          errorMessage: result.error ?? null,
        });
        if (result.ok) {
          sent += 1;
        } else {
          failed += 1;
          errors.push(`${row.email}: ${result.error || 'Failed'}`);
        }
      }

      res.json({ ok: true, totalTargeted: targets.length, sent, failed, errors });
    } catch (err) {
      console.error('Admin broadcast error:', err);
      res.status(500).json({ error: 'Failed to send broadcast.' });
    }
  });

  app.post('/api/admin/telegram/action', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    try {
      const schema = z.object({
        action: z.enum(['webhook', 'polling', 'poll_now', 'register_commands', 'run_scheduler']),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid Telegram action.' });
        return;
      }

      if (parsed.data.action === 'webhook') {
        const result = await setupTelegramWebhook(resolveBaseUrlForAdmin(req));
        res.status(result.ok ? 200 : 400).json(result);
        return;
      }
      if (parsed.data.action === 'polling') {
        const result = await switchToPollingMode();
        res.status(result.ok ? 200 : 400).json(result);
        return;
      }
      if (parsed.data.action === 'poll_now') {
        const result = await syncTelegramUpdatesNow();
        res.json(result);
        return;
      }
      if (parsed.data.action === 'register_commands') {
        const ok = await registerBotCommands();
        res.status(ok ? 200 : 400).json({ ok });
        return;
      }

      const reminderStats = await processDueReminders();
      await processScheduledExpenseReports();
      res.json({ ok: true, reminderStats });
    } catch (err) {
      console.error('Admin telegram action error:', err);
      res.status(500).json({ error: 'Failed to execute Telegram admin action.' });
    }
  });

  // ----------------------------------------------------
  // 6. Maintenance Cleanup, CSV Exports & Full Backup
  // ----------------------------------------------------
  app.post('/api/admin/maintenance/cleanup', requireAuth, requireAdmin, async (req, res) => {
    try {
      const schema = z.object({
        task: z.enum(['expired_tokens', 'old_updates', 'failed_reminders', 'all_demo_data']),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid maintenance task.' });
        return;
      }

      const now = new Date();
      if (parsed.data.task === 'expired_tokens') {
        const deletedTokens = await db
          .delete(telegramLinkTokens)
          .where(lt(telegramLinkTokens.expiresAt, now))
          .returning({ id: telegramLinkTokens.id });
        const deletedSessions = await db
          .delete(telegramSessions)
          .where(lt(telegramSessions.expiresAt, now))
          .returning({ id: telegramSessions.id });
        res.json({
          ok: true,
          deletedCount: deletedTokens.length + deletedSessions.length,
          detail: `Removed ${deletedTokens.length} expired link tokens & ${deletedSessions.length} expired chat sessions.`,
        });
        return;
      }

      if (parsed.data.task === 'old_updates') {
        const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const deleted = await db
          .delete(telegramProcessedUpdates)
          .where(lt(telegramProcessedUpdates.processedAt, cutoff))
          .returning({ id: telegramProcessedUpdates.updateId });
        res.json({
          ok: true,
          deletedCount: deleted.length,
          detail: `Cleared ${deleted.length} processed Telegram update logs older than 7 days.`,
        });
        return;
      }

      if (parsed.data.task === 'failed_reminders') {
        const deleted = await db
          .delete(reminders)
          .where(inArray(reminders.status, ['failed', 'cancelled']))
          .returning({ id: reminders.id });
        res.json({
          ok: true,
          deletedCount: deleted.length,
          detail: `Purged ${deleted.length} failed/cancelled reminder records.`,
        });
        return;
      }

      // all_demo_data
      const [dExp, dSubs, dRec, dNotif, dAlert] = await Promise.all([
        db.delete(expenses).where(eq(expenses.isDemo, true)).returning({ id: expenses.id }),
        db.delete(subscriptions).where(eq(subscriptions.isDemo, true)).returning({ id: subscriptions.id }),
        db.delete(recurringExpenses).where(eq(recurringExpenses.isDemo, true)).returning({ id: recurringExpenses.id }),
        db.delete(notificationHistory).where(eq(notificationHistory.isDemo, true)).returning({ id: notificationHistory.id }),
        db.delete(expenseAlertHistory).where(eq(expenseAlertHistory.isDemo, true)).returning({ id: expenseAlertHistory.id }),
      ]);
      const total = dExp.length + dSubs.length + dRec.length + dNotif.length + dAlert.length;
      res.json({
        ok: true,
        deletedCount: total,
        detail: `Removed ${total} sample/demo rows across expenses, subscriptions, recurring bills & alerts.`,
      });
    } catch (err) {
      console.error('Admin maintenance cleanup error:', err);
      res.status(500).json({ error: 'Cleanup task failed.' });
    }
  });

  app.get('/api/admin/export/csv', requireAuth, requireAdmin, async (req, res) => {
    try {
      const typeParam = String(req.query['type'] || 'users');
      const allUsers = await db.select().from(users).orderBy(desc(users.createdAt));
      const userEmailById = new Map(allUsers.map((u) => [u.id, u.email]));

      if (typeParam === 'expenses') {
        const rows = await db.select().from(expenses).orderBy(desc(expenses.expenseDate));
        const headers = ['ID', 'User Email', 'Date', 'Time', 'Title', 'Category', 'Amount (INR)', 'Method', 'Type', 'Source', 'Demo'];
        const lines = [headers.map(escapeCsvCell).join(',')];
        for (const r of rows) {
          lines.push(
            [
              r.id,
              userEmailById.get(r.userId) || '',
              r.expenseDate,
              r.expenseTime,
              r.title,
              r.category,
              (r.amountPaise / 100).toFixed(2),
              r.paymentMethod,
              r.expenseType,
              r.source,
              r.isDemo ? 'Yes' : 'No',
            ]
              .map(escapeCsvCell)
              .join(','),
          );
        }
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="yaadrakho-admin-expenses.csv"');
        res.send(lines.join('\n'));
        return;
      }

      if (typeParam === 'subscriptions') {
        const rows = await db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt));
        const headers = ['ID', 'User Email', 'Plan Name', 'Category', 'Amount (INR)', 'Cycle', 'Next Renewal', 'Status', 'Method', 'Demo'];
        const lines = [headers.map(escapeCsvCell).join(',')];
        for (const r of rows) {
          lines.push(
            [
              r.id,
              userEmailById.get(r.userId) || '',
              r.subscriptionName,
              r.category,
              (r.amountPaise / 100).toFixed(2),
              r.billingCycle,
              r.nextRenewalDate,
              r.status,
              r.paymentMethod || '',
              r.isDemo ? 'Yes' : 'No',
            ]
              .map(escapeCsvCell)
              .join(','),
          );
        }
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="yaadrakho-admin-subscriptions.csv"');
        res.send(lines.join('\n'));
        return;
      }

      // users
      const headers = ['ID', 'Full Name', 'Email', 'Currency', 'Timezone', 'Telegram Connected', 'TG Alerts', 'Created At'];
      const lines = [headers.map(escapeCsvCell).join(',')];
      for (const u of allUsers) {
        lines.push(
          [
            u.id,
            u.fullName,
            u.email,
            u.preferredCurrency,
            u.timezone,
            u.telegramConnected ? 'Yes' : 'No',
            u.telegramNotificationsEnabled ? 'Enabled' : 'Paused',
            u.createdAt.toISOString(),
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="yaadrakho-admin-users.csv"');
      res.send(lines.join('\n'));
    } catch (err) {
      console.error('Admin CSV export error:', err);
      res.status(500).json({ error: 'Failed to export admin CSV.' });
    }
  });

  app.get('/api/admin/export/backup-json', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [allUsers, allBudgets, allCatBudgets, allSubs, allExpenses, allRecurring, allPayments] =
        await Promise.all([
          db.select().from(users),
          db.select().from(budgets),
          db.select().from(categoryBudgets),
          db.select().from(subscriptions),
          db.select().from(expenses),
          db.select().from(recurringExpenses),
          db.select().from(paymentHistory),
        ]);

      const payload = {
        exportedAt: new Date().toISOString(),
        service: 'YaadRakho',
        data: {
          users: allUsers,
          budgets: allBudgets,
          categoryBudgets: allCatBudgets,
          subscriptions: allSubs,
          expenses: allExpenses,
          recurringExpenses: allRecurring,
          paymentHistory: allPayments,
        },
      };

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="yaadrakho-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      );
      res.send(JSON.stringify(payload, null, 2));
    } catch (err) {
      console.error('Admin JSON backup error:', err);
      res.status(500).json({ error: 'Failed to export backup JSON.' });
    }
  });
}
