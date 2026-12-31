import type { Express } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  budgets,
  categoryBudgets,
  customExpenseCategories,
  expenseAlertHistory,
  expenseNotificationPrefs,
  expenses,
  recurringExpenses,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { getOrCreateUser } from './users-repo.ts';
import {
  advanceRecurringExpenseDate,
  checkPurchaseAffordability,
  getBudgetPeriodBounds,
} from '../shared/expense-calculations.ts';
import { DEFAULT_TIMEZONE, getTodayInTimezone } from '../shared/calculations.ts';
import {
  createExpenseRecord,
  evaluateAndSendBudgetAlerts,
  fetchUserExpenseContext,
  generateExpensesCsv,
  getCurrentTimeInTimezone,
  getOrCreateExpensePrefs,
  resetExpenseDemoData,
  setupExpenseHackathonDemo,
} from './expense-engine.ts';
import { answerExpenseQuestion } from './expense-assistant.ts';

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const timeOnlySchema = z.string().regex(/^\d{2}:\d{2}$/, 'Time must be HH:mm');
const paymentMethodSchema = z.enum([
  'Cash',
  'UPI',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Wallet',
  'Other',
]);
const frequencySchema = z.enum(['daily', 'weekly', 'monthly', 'yearly']);

const expenseInputSchema = z.object({
  title: z.string().trim().min(1, 'Expense name is required').max(120),
  amountPaise: z.number().int().min(100, 'Amount must be at least ₹1').max(1_000_000_000),
  category: z.string().trim().min(1).max(60).default('Other'),
  paymentMethod: paymentMethodSchema.default('UPI'),
  merchantName: z.string().trim().max(120).nullable().optional(),
  expenseDate: dateOnlySchema,
  expenseTime: timeOnlySchema.optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  expenseType: z.enum(['variable', 'fixed', 'subscription']).default('variable'),
  recurringFrequency: frequencySchema.nullable().optional(),
});

const budgetInputSchema = z.object({
  monthlyIncomePaise: z.number().int().min(0).max(1_000_000_000).nullable().optional(),
  pocketMoneyPaise: z.number().int().min(0).max(1_000_000_000).nullable().optional(),
  monthlyBudgetPaise: z.number().int().min(0).max(1_000_000_000),
  savingsGoalPaise: z.number().int().min(0).max(1_000_000_000).nullable().optional(),
  dailySpendingLimitPaise: z.number().int().min(0).max(1_000_000_000).nullable().optional(),
  currency: z.enum(['INR']).default('INR'),
  budgetResetDay: z.number().int().min(1).max(28).default(1),
  timezone: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
  warningThresholds: z.array(z.number().int().min(1).max(200)).min(1).max(10).default([50, 70, 80, 90, 100]),
  largeExpenseThresholdPaise: z.number().int().min(100).max(1_000_000_000).default(200000),
});

async function resolveUser(req: AuthRequest) {
  const decoded = req.user!;
  return getOrCreateUser({
    uid: decoded.uid,
    email: decoded.email ?? '',
    fullName: typeof decoded.name === 'string' ? decoded.name : undefined,
    photoUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
  });
}

export function registerExpenseRoutes(app: Express) {
  // Full Expense Tracker bundle (single fast query roundtrip)
  app.get('/api/expenses/overview', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const ctx = await fetchUserExpenseContext(user.id);
      const alertRows = await db
        .select()
        .from(expenseAlertHistory)
        .where(eq(expenseAlertHistory.userId, user.id))
        .orderBy(desc(expenseAlertHistory.sentAt))
        .limit(100);

      res.json({
        expenses: ctx.expenses,
        recurringExpenses: ctx.recurringExpenses,
        budget: ctx.budget,
        categoryBudgets: ctx.categoryBudgets,
        customCategories: ctx.customCategories,
        prefs: ctx.prefs,
        summary: ctx.summary,
        alertHistory: alertRows.map((a) => ({
          ...a,
          sentAt: a.sentAt.toISOString(),
        })),
      });
    } catch (err) {
      console.error('GET /api/expenses/overview error:', err);
      res.status(500).json({ error: 'Failed to load Expense Tracker data.' });
    }
  });

  app.get('/api/expenses', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ expenses: ctx.expenses, summary: ctx.summary });
    } catch (err) {
      console.error('GET /api/expenses error:', err);
      res.status(500).json({ error: 'Failed to load expenses.' });
    }
  });

  app.post('/api/expenses', requireAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = expenseInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid expense details.' });
        return;
      }
      const user = await resolveUser(req);
      const result = await createExpenseRecord({
        userId: user.id,
        ...parsed.data,
        source: 'web',
      });
      res.status(201).json(result);
    } catch (err) {
      console.error('POST /api/expenses error:', err);
      res.status(500).json({ error: 'Failed to save expense.' });
    }
  });

  app.put('/api/expenses/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid expense ID.' });
        return;
      }
      const parsed = expenseInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid expense details.' });
        return;
      }
      const user = await resolveUser(req);
      const d = parsed.data;
      const [updated] = await db
        .update(expenses)
        .set({
          title: d.title,
          amountPaise: d.amountPaise,
          category: d.category,
          paymentMethod: d.paymentMethod,
          merchantName: d.merchantName ?? null,
          expenseDate: d.expenseDate,
          expenseTime: d.expenseTime ?? '12:00',
          notes: d.notes ?? null,
          expenseType: d.expenseType,
          updatedAt: new Date(),
        })
        .where(and(eq(expenses.id, id), eq(expenses.userId, user.id)))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Expense not found.' });
        return;
      }

      void evaluateAndSendBudgetAlerts(user.id, { triggerCategory: d.category });
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({
        expense: {
          ...updated,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
        summary: ctx.summary,
      });
    } catch (err) {
      console.error('PUT /api/expenses/:id error:', err);
      res.status(500).json({ error: 'Failed to update expense.' });
    }
  });

  app.delete('/api/expenses/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid expense ID.' });
        return;
      }
      const user = await resolveUser(req);
      const [deleted] = await db
        .delete(expenses)
        .where(and(eq(expenses.id, id), eq(expenses.userId, user.id)))
        .returning({ id: expenses.id });

      if (!deleted) {
        res.status(404).json({ error: 'Expense not found.' });
        return;
      }
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ ok: true, summary: ctx.summary });
    } catch (err) {
      console.error('DELETE /api/expenses/:id error:', err);
      res.status(500).json({ error: 'Failed to delete expense.' });
    }
  });

  // Custom Expense Categories
  app.post('/api/expenses/categories', requireAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = z
        .object({
          categoryName: z.string().trim().min(2).max(40),
          color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#2563EB'),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Enter a valid category name (2–40 chars).' });
        return;
      }
      const user = await resolveUser(req);
      const [created] = await db
        .insert(customExpenseCategories)
        .values({
          userId: user.id,
          categoryName: parsed.data.categoryName,
          color: parsed.data.color,
        })
        .onConflictDoNothing()
        .returning();
      res.status(201).json({ category: created ?? parsed.data });
    } catch (err) {
      console.error('POST /api/expenses/categories error:', err);
      res.status(500).json({ error: 'Failed to create category.' });
    }
  });

  // CSV Export (today | week | month | year | custom)
  app.get('/api/expenses/export/csv', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const rawPeriod = String(req.query['period'] || 'month');
      const period = ['today', 'week', 'month', 'year', 'custom'].includes(rawPeriod)
        ? (rawPeriod as 'today' | 'week' | 'month' | 'year' | 'custom')
        : 'month';
      const startDate = typeof req.query['start'] === 'string' ? req.query['start'] : undefined;
      const endDate = typeof req.query['end'] === 'string' ? req.query['end'] : undefined;

      const { csv, filename } = await generateExpensesCsv({ userId: user.id, period, startDate, endDate });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (err) {
      console.error('GET /api/expenses/export/csv error:', err);
      res.status(500).json({ error: 'Failed to export expenses CSV.' });
    }
  });

  // Can I Afford It? (deterministic rule-based check)
  app.post('/api/expenses/can-i-buy', requireAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = z
        .object({
          item: z.string().trim().min(1).max(120),
          pricePaise: z.number().int().min(100).max(1_000_000_000),
          category: z.string().trim().max(60).nullable().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Enter a valid item name and amount.' });
        return;
      }
      const user = await resolveUser(req);
      const ctx = await fetchUserExpenseContext(user.id);
      const result = checkPurchaseAffordability({
        item: parsed.data.item,
        pricePaise: parsed.data.pricePaise,
        category: parsed.data.category ?? null,
        summary: ctx.summary,
      });
      res.json({ result });
    } catch (err) {
      console.error('POST /api/expenses/can-i-buy error:', err);
      res.status(500).json({ error: 'Failed to check affordability.' });
    }
  });

  // Financial Setup & Monthly Budget
  app.get('/api/budgets', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ budget: ctx.budget, categoryBudgets: ctx.categoryBudgets, summary: ctx.summary });
    } catch (err) {
      console.error('GET /api/budgets error:', err);
      res.status(500).json({ error: 'Failed to load budget settings.' });
    }
  });

  app.put('/api/budgets', requireAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = budgetInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid budget values.' });
        return;
      }
      const user = await resolveUser(req);
      const d = parsed.data;
      const sortedThresholds = [...new Set(d.warningThresholds)].sort((a, b) => a - b);

      await db
        .insert(budgets)
        .values({
          userId: user.id,
          monthlyIncomePaise: d.monthlyIncomePaise ?? null,
          pocketMoneyPaise: d.pocketMoneyPaise ?? null,
          monthlyBudgetPaise: d.monthlyBudgetPaise,
          savingsGoalPaise: d.savingsGoalPaise ?? null,
          dailySpendingLimitPaise: d.dailySpendingLimitPaise ?? null,
          currency: d.currency,
          budgetResetDay: d.budgetResetDay,
          timezone: d.timezone,
          warningThresholds: sortedThresholds,
          largeExpenseThresholdPaise: d.largeExpenseThresholdPaise,
          isDemo: false,
        })
        .onConflictDoUpdate({
          target: budgets.userId,
          set: {
            monthlyIncomePaise: d.monthlyIncomePaise ?? null,
            pocketMoneyPaise: d.pocketMoneyPaise ?? null,
            monthlyBudgetPaise: d.monthlyBudgetPaise,
            savingsGoalPaise: d.savingsGoalPaise ?? null,
            dailySpendingLimitPaise: d.dailySpendingLimitPaise ?? null,
            currency: d.currency,
            budgetResetDay: d.budgetResetDay,
            timezone: d.timezone,
            warningThresholds: sortedThresholds,
            largeExpenseThresholdPaise: d.largeExpenseThresholdPaise,
            isDemo: false,
            updatedAt: new Date(),
          },
        });

      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ budget: ctx.budget, summary: ctx.summary });
    } catch (err) {
      console.error('PUT /api/budgets error:', err);
      res.status(500).json({ error: 'Failed to save budget settings.' });
    }
  });

  // Category Budgets CRUD
  app.put('/api/budgets/categories', requireAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = z
        .object({
          category: z.string().trim().min(1).max(60),
          amountPaise: z.number().int().min(100).max(1_000_000_000),
          alertThresholds: z.array(z.number().int().min(1).max(200)).min(1).max(10).default([70, 80, 90, 100]),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category budget.' });
        return;
      }
      const user = await resolveUser(req);
      await db
        .insert(categoryBudgets)
        .values({
          userId: user.id,
          category: parsed.data.category,
          amountPaise: parsed.data.amountPaise,
          alertThresholds: [...new Set(parsed.data.alertThresholds)].sort((a, b) => a - b),
          isDemo: false,
        })
        .onConflictDoUpdate({
          target: [categoryBudgets.userId, categoryBudgets.category],
          set: {
            amountPaise: parsed.data.amountPaise,
            alertThresholds: [...new Set(parsed.data.alertThresholds)].sort((a, b) => a - b),
            isDemo: false,
            updatedAt: new Date(),
          },
        });
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ categoryBudgets: ctx.categoryBudgets, summary: ctx.summary });
    } catch (err) {
      console.error('PUT /api/budgets/categories error:', err);
      res.status(500).json({ error: 'Failed to save category budget.' });
    }
  });

  app.delete('/api/budgets/categories/:category', requireAuth, async (req: AuthRequest, res) => {
    try {
      const category = decodeURIComponent(String(req.params['category'] || '')).trim();
      const user = await resolveUser(req);
      await db
        .delete(categoryBudgets)
        .where(and(eq(categoryBudgets.userId, user.id), eq(categoryBudgets.category, category)));
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ categoryBudgets: ctx.categoryBudgets, summary: ctx.summary });
    } catch (err) {
      console.error('DELETE /api/budgets/categories error:', err);
      res.status(500).json({ error: 'Failed to delete category budget.' });
    }
  });

  // Recurring Expenses CRUD
  app.post('/api/recurring-expenses', requireAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = z
        .object({
          title: z.string().trim().min(1).max(120),
          amountPaise: z.number().int().min(100).max(1_000_000_000),
          category: z.string().trim().min(1).max(60).default('Other'),
          paymentMethod: paymentMethodSchema.default('UPI'),
          frequency: frequencySchema.default('monthly'),
          nextDueDate: dateOnlySchema,
          status: z.enum(['active', 'paused']).default('active'),
          notes: z.string().trim().max(500).nullable().optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid recurring bill.' });
        return;
      }
      const user = await resolveUser(req);
      await db.insert(recurringExpenses).values({
        userId: user.id,
        ...parsed.data,
        notes: parsed.data.notes ?? null,
      });
      const ctx = await fetchUserExpenseContext(user.id);
      res.status(201).json({ recurringExpenses: ctx.recurringExpenses, summary: ctx.summary });
    } catch (err) {
      console.error('POST /api/recurring-expenses error:', err);
      res.status(500).json({ error: 'Failed to add recurring expense.' });
    }
  });

  app.post('/api/recurring-expenses/:id/mark-paid', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid ID.' });
        return;
      }
      const user = await resolveUser(req);
      const [rec] = await db
        .select()
        .from(recurringExpenses)
        .where(and(eq(recurringExpenses.id, id), eq(recurringExpenses.userId, user.id)))
        .limit(1);
      if (!rec) {
        res.status(404).json({ error: 'Recurring expense not found.' });
        return;
      }

      const today = getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE);
      await createExpenseRecord({
        userId: user.id,
        title: rec.title,
        amountPaise: rec.amountPaise,
        category: rec.category,
        paymentMethod: rec.paymentMethod as 'UPI',
        expenseDate: today,
        expenseType: 'fixed',
        source: 'recurring',
        notes: `Paid recurring ${rec.frequency} bill (due ${rec.nextDueDate})`,
      });

      const nextDueDate = advanceRecurringExpenseDate(
        rec.nextDueDate,
        rec.frequency as 'daily' | 'weekly' | 'monthly' | 'yearly',
      );
      await db
        .update(recurringExpenses)
        .set({ nextDueDate, updatedAt: new Date() })
        .where(eq(recurringExpenses.id, rec.id));

      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ recurringExpenses: ctx.recurringExpenses, expenses: ctx.expenses, summary: ctx.summary });
    } catch (err) {
      console.error('POST /api/recurring-expenses/:id/mark-paid error:', err);
      res.status(500).json({ error: 'Failed to record recurring payment.' });
    }
  });

  app.delete('/api/recurring-expenses/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params['id']);
      const user = await resolveUser(req);
      await db
        .delete(recurringExpenses)
        .where(and(eq(recurringExpenses.id, id), eq(recurringExpenses.userId, user.id)));
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ recurringExpenses: ctx.recurringExpenses, summary: ctx.summary });
    } catch (err) {
      console.error('DELETE /api/recurring-expenses/:id error:', err);
      res.status(500).json({ error: 'Failed to delete recurring expense.' });
    }
  });

  // Alert Preferences & History
  app.put('/api/expense-alerts/prefs', requireAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = z
        .object({
          monthlyBudgetAlerts: z.boolean().optional(),
          categoryAlerts: z.boolean().optional(),
          dailyAlerts: z.boolean().optional(),
          largeExpenseAlerts: z.boolean().optional(),
          predictiveAlerts: z.boolean().optional(),
          shortfallAlerts: z.boolean().optional(),
          dailyReportEnabled: z.boolean().optional(),
          dailyReportTime: timeOnlySchema.optional(),
          weeklyReportEnabled: z.boolean().optional(),
          weeklyReportDay: z.number().int().min(0).max(6).optional(),
          weeklyReportTime: timeOnlySchema.optional(),
          monthlyReportEnabled: z.boolean().optional(),
          monthlyReportTime: timeOnlySchema.optional(),
          quietHoursStart: z.string().nullable().optional(),
          quietHoursEnd: z.string().nullable().optional(),
          timezone: z.string().trim().min(1).max(64).optional(),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid alert preference settings.' });
        return;
      }
      const user = await resolveUser(req);
      await getOrCreateExpensePrefs(user.id, user.timezone || DEFAULT_TIMEZONE);
      await db
        .update(expenseNotificationPrefs)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(expenseNotificationPrefs.userId, user.id));

      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ prefs: ctx.prefs });
    } catch (err) {
      console.error('PUT /api/expense-alerts/prefs error:', err);
      res.status(500).json({ error: 'Failed to update alert preferences.' });
    }
  });

  app.post('/api/expense-alerts/test-budget-alert', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const result = await evaluateAndSendBudgetAlerts(user.id, { forceSendTest: true });
      if (result.alertsSent === 0) {
        res.status(400).json({ error: result.error || 'Could not deliver test alert via Telegram.' });
        return;
      }
      res.json({ ok: true, message: 'Test budget alert sent to Telegram.' });
    } catch (err) {
      console.error('POST /api/expense-alerts/test-budget-alert error:', err);
      res.status(500).json({ error: 'Failed to send test budget alert.' });
    }
  });

  app.post('/api/expense-alerts/schedule-test-report', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      await getOrCreateExpensePrefs(user.id, user.timezone || DEFAULT_TIMEZONE);
      const fireAt = new Date(Date.now() + 60_000);
      await db
        .update(expenseNotificationPrefs)
        .set({ pendingTestReportAt: fireAt, updatedAt: new Date() })
        .where(eq(expenseNotificationPrefs.userId, user.id));
      res.json({ ok: true, scheduledAt: fireAt.toISOString() });
    } catch (err) {
      console.error('POST /api/expense-alerts/schedule-test-report error:', err);
      res.status(500).json({ error: 'Failed to schedule 1-minute test report.' });
    }
  });

  // Hackathon Live Demo Endpoints (separate demo data; never touches real records)
  app.post('/api/expense-demo/setup', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const includeSubs = req.body?.includeUpcomingSubs !== false;
      const summary = await setupExpenseHackathonDemo(user.id, includeSubs);
      res.json({ ok: true, summary });
    } catch (err) {
      console.error('POST /api/expense-demo/setup error:', err);
      res.status(500).json({ error: 'Failed to set up demo scenario.' });
    }
  });

  app.post('/api/expense-demo/simulate-overspending', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const tz = user.timezone || DEFAULT_TIMEZONE;
      const today = getTodayInTimezone(tz);
      const bounds = getBudgetPeriodBounds(1, tz);
      const targetDate = today >= bounds.periodStart && today <= bounds.periodEnd ? today : bounds.periodStart;
      const result = await createExpenseRecord({
        userId: user.id,
        title: 'Demo Dinner Outing',
        amountPaise: 60_000, // ₹600 -> moves ₹7,500 to ₹8,100 (81% used, ₹100 shortfall against ₹2,000 reserved)
        category: 'Food & Dining',
        paymentMethod: 'UPI',
        expenseDate: targetDate,
        notes: 'Hackathon demo overspending simulation',
        source: 'demo',
        isDemo: true,
      });
      res.json(result);
    } catch (err) {
      console.error('POST /api/expense-demo/simulate-overspending error:', err);
      res.status(500).json({ error: 'Failed to simulate overspending.' });
    }
  });

  app.post('/api/expenses/assistant/ask', requireAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = z
        .object({
          question: z.string().trim().min(1, 'Please enter a question.').max(300),
        })
        .safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid question.' });
        return;
      }
      const user = await resolveUser(req);
      const ctx = await fetchUserExpenseContext(user.id);
      const answer = answerExpenseQuestion(parsed.data.question, ctx.summary, ctx.expenses);
      res.json({ answer });
    } catch (err) {
      console.error('POST /api/expenses/assistant/ask error:', err);
      res.status(500).json({ error: 'Failed to answer question.' });
    }
  });

  app.post('/api/expenses/import-commit', requireAuth, async (req: AuthRequest, res) => {
    try {
      const importItemSchema = z.object({
        title: z.string().trim().min(1, 'Expense title is required').max(120),
        amountPaise: z.number().int().min(100, 'Amount must be at least ₹1').max(1_000_000_000),
        category: z.string().trim().min(1).max(60).default('Other'),
        paymentMethod: paymentMethodSchema.default('UPI'),
        merchantName: z.string().trim().max(120).nullable().optional(),
        expenseDate: dateOnlySchema,
        notes: z.string().trim().max(500).nullable().optional(),
      });

      const parsed = z
        .object({
          rows: z.array(importItemSchema).min(1, 'Select at least one transaction to import').max(100),
        })
        .safeParse(req.body);

      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid import rows.' });
        return;
      }

      const user = await resolveUser(req);
      const tz = user.timezone || DEFAULT_TIMEZONE;
      const currency = user.preferredCurrency || 'INR';
      const currentTime = getCurrentTimeInTimezone(tz);

      await db.insert(expenses).values(
        parsed.data.rows.map((r) => ({
          userId: user.id,
          title: r.title,
          amountPaise: r.amountPaise,
          currency,
          category: r.category,
          paymentMethod: r.paymentMethod,
          merchantName: r.merchantName ?? null,
          expenseDate: r.expenseDate,
          expenseTime: currentTime,
          notes: r.notes ?? null,
          expenseType: r.category === 'Subscriptions' ? 'subscription' : 'variable',
          source: 'import',
          isDemo: false,
        })),
      );

      void evaluateAndSendBudgetAlerts(user.id, {
        triggerCategory: parsed.data.rows[0]?.category,
      });

      const ctx = await fetchUserExpenseContext(user.id);
      res.status(201).json({
        ok: true,
        importedCount: parsed.data.rows.length,
        expenses: ctx.expenses,
        summary: ctx.summary,
      });
    } catch (err) {
      console.error('POST /api/expenses/import-commit error:', err);
      res.status(500).json({ error: 'Failed to import expenses.' });
    }
  });

  app.post('/api/expense-demo/reset', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      await resetExpenseDemoData(user.id);
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ ok: true, summary: ctx.summary });
    } catch (err) {
      console.error('POST /api/expense-demo/reset error:', err);
      res.status(500).json({ error: 'Failed to reset demo data.' });
    }
  });
}
