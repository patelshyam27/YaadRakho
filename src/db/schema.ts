import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { ReminderPreferences } from '../shared/types.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  photoUrl: text('photo_url'),
  preferredCurrency: text('preferred_currency').notNull().default('INR'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  defaultReminderDays: jsonb('default_reminder_days').$type<number[]>().notNull().default([7]),
  defaultReminderTime: text('default_reminder_time').notNull().default('09:00'),
  telegramConnected: boolean('telegram_connected').notNull().default(false),
  telegramNotificationsEnabled: boolean('telegram_notifications_enabled').notNull().default(true),
  upiId: text('upi_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const telegramConnections = pgTable('telegram_connections', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  telegramChatId: text('telegram_chat_id').notNull().unique(),
  telegramUserId: text('telegram_user_id'),
  telegramUsername: text('telegram_username'),
  connectionStatus: text('connection_status').notNull().default('connected'),
  connectedAt: timestamp('connected_at', { withTimezone: true }).defaultNow().notNull(),
});

export const telegramLinkTokens = pgTable('telegram_link_tokens', {
  id: serial('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    subscriptionName: text('subscription_name').notNull(),
    websiteUrl: text('website_url'),
    logoUrl: text('logo_url'),
    amountPaise: integer('amount_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    billingCycle: text('billing_cycle').notNull().default('monthly'),
    category: text('category').notNull().default('Other'),
    nextRenewalDate: text('next_renewal_date').notNull(), // YYYY-MM-DD
    originalBillingDay: integer('original_billing_day').notNull().default(1),
    status: text('status').notNull().default('active'),
    paymentMethod: text('payment_method'),
    autoRenewal: boolean('auto_renewal').notNull().default(true),
    notes: text('notes'),
    remindersEnabled: boolean('reminders_enabled').notNull().default(true),
    reminderPreferences: jsonb('reminder_preferences').$type<ReminderPreferences>().notNull(),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('subscriptions_user_id_idx').on(table.userId),
    index('subscriptions_renewal_date_idx').on(table.nextRenewalDate),
  ],
);

export const reminders = pgTable(
  'reminders',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    subscriptionId: integer('subscription_id')
      .references(() => subscriptions.id, { onDelete: 'cascade' })
      .notNull(),
    reminderType: text('reminder_type').notNull(),
    daysBefore: integer('days_before'),
    scheduledDateTime: timestamp('scheduled_date_time', { withTimezone: true }).notNull(),
    renewalDate: text('renewal_date').notNull(),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    label: text('label'),
    repeatEveryCycle: boolean('repeat_every_cycle').notNull().default(false),
    isDemo: boolean('is_demo').notNull().default(false),
    uniqueReminderKey: text('unique_reminder_key').notNull().unique(),
    status: text('status').notNull().default('pending'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    retryCount: integer('retry_count').notNull().default(0),
    nextRetryAt: timestamp('next_retry_at', { withTimezone: true }),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('reminders_status_scheduled_idx').on(table.status, table.scheduledDateTime),
    index('reminders_user_id_idx').on(table.userId),
    index('reminders_subscription_id_idx').on(table.subscriptionId),
  ],
);

export const notificationHistory = pgTable(
  'notification_history',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    subscriptionId: integer('subscription_id').references(() => subscriptions.id, {
      onDelete: 'set null',
    }),
    subscriptionName: text('subscription_name'),
    notificationType: text('notification_type').notNull(),
    message: text('message').notNull(),
    deliveryStatus: text('delivery_status').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).defaultNow().notNull(),
    errorMessage: text('error_message'),
    isDemo: boolean('is_demo').notNull().default(false),
  },
  (table) => [index('notification_history_user_id_idx').on(table.userId)],
);

export const paymentHistory = pgTable(
  'payment_history',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    subscriptionId: integer('subscription_id').references(() => subscriptions.id, {
      onDelete: 'set null',
    }),
    subscriptionName: text('subscription_name').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    paymentDate: text('payment_date').notNull(),
    previousRenewalDate: text('previous_renewal_date').notNull(),
    nextRenewalDate: text('next_renewal_date').notNull(),
    paymentStatus: text('payment_status').notNull().default('recorded'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('payment_history_user_id_idx').on(table.userId)],
);

// ====================================================
// Expense Tracker & Two-Way Telegram State Tables
// (All monetary values stored in integer paise)
// ====================================================

export const recurringExpenses = pgTable(
  'recurring_expenses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    category: text('category').notNull().default('Other'),
    paymentMethod: text('payment_method').notNull().default('UPI'),
    frequency: text('frequency').notNull().default('monthly'), // daily | weekly | monthly | yearly
    nextDueDate: text('next_due_date').notNull(), // YYYY-MM-DD
    status: text('status').notNull().default('active'), // active | paused
    notes: text('notes'),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('recurring_expenses_user_id_idx').on(table.userId),
    index('recurring_expenses_due_date_idx').on(table.nextDueDate),
  ],
);

export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    currency: text('currency').notNull().default('INR'),
    category: text('category').notNull().default('Other'),
    paymentMethod: text('payment_method').notNull().default('UPI'),
    merchantName: text('merchant_name'),
    expenseDate: text('expense_date').notNull(), // YYYY-MM-DD
    expenseTime: text('expense_time').notNull().default('12:00'), // HH:mm
    notes: text('notes'),
    expenseType: text('expense_type').notNull().default('variable'), // variable | fixed | subscription
    source: text('source').notNull().default('web'), // web | telegram | subscription_renewal | recurring | demo
    subscriptionId: integer('subscription_id').references(() => subscriptions.id, {
      onDelete: 'set null',
    }),
    renewalOccurrenceId: text('renewal_occurrence_id').unique(),
    recurringExpenseId: integer('recurring_expense_id').references(() => recurringExpenses.id, {
      onDelete: 'set null',
    }),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('expenses_user_id_idx').on(table.userId),
    index('expenses_user_date_idx').on(table.userId, table.expenseDate),
    index('expenses_category_idx').on(table.userId, table.category),
  ],
);

export const budgets = pgTable('budgets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  monthlyIncomePaise: integer('monthly_income_paise'),
  pocketMoneyPaise: integer('pocket_money_paise'),
  monthlyBudgetPaise: integer('monthly_budget_paise').notNull().default(0),
  savingsGoalPaise: integer('savings_goal_paise'),
  dailySpendingLimitPaise: integer('daily_spending_limit_paise'),
  currency: text('currency').notNull().default('INR'),
  budgetResetDay: integer('budget_reset_day').notNull().default(1),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  warningThresholds: jsonb('warning_thresholds').$type<number[]>().notNull().default([50, 70, 80, 90, 100]),
  largeExpenseThresholdPaise: integer('large_expense_threshold_paise').notNull().default(200000),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const categoryBudgets = pgTable(
  'category_budgets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    category: text('category').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    alertThresholds: jsonb('alert_thresholds').$type<number[]>().notNull().default([70, 80, 90, 100]),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('category_budgets_user_category_uidx').on(table.userId, table.category),
  ],
);

export const customExpenseCategories = pgTable(
  'custom_expense_categories',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    categoryName: text('category_name').notNull(),
    color: text('color').notNull().default('#2563EB'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('custom_expense_categories_user_name_uidx').on(table.userId, table.categoryName),
  ],
);

export const telegramSessions = pgTable('telegram_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  telegramChatId: text('telegram_chat_id').notNull().unique(),
  sessionKind: text('session_kind').notNull(),
  currentStep: text('current_step').notNull().default('start'),
  temporaryData: jsonb('temporary_data').$type<Record<string, unknown>>().notNull().default({}),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const telegramProcessedUpdates = pgTable('telegram_processed_updates', {
  updateId: text('update_id').primaryKey(),
  processingStatus: text('processing_status').notNull().default('processed'),
  processedAt: timestamp('processed_at', { withTimezone: true }).defaultNow().notNull(),
});

export const expenseNotificationPrefs = pgTable('expense_notification_prefs', {
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .primaryKey(),
  monthlyBudgetAlerts: boolean('monthly_budget_alerts').notNull().default(true),
  categoryAlerts: boolean('category_alerts').notNull().default(true),
  dailyAlerts: boolean('daily_alerts').notNull().default(true),
  largeExpenseAlerts: boolean('large_expense_alerts').notNull().default(true),
  predictiveAlerts: boolean('predictive_alerts').notNull().default(true),
  shortfallAlerts: boolean('shortfall_alerts').notNull().default(true),
  dailyReportEnabled: boolean('daily_report_enabled').notNull().default(false),
  dailyReportTime: text('daily_report_time').notNull().default('21:00'),
  weeklyReportEnabled: boolean('weekly_report_enabled').notNull().default(false),
  weeklyReportDay: integer('weekly_report_day').notNull().default(0), // 0 = Sunday
  weeklyReportTime: text('weekly_report_time').notNull().default('20:00'),
  monthlyReportEnabled: boolean('monthly_report_enabled').notNull().default(false),
  monthlyReportTime: text('monthly_report_time').notNull().default('21:00'),
  quietHoursStart: text('quiet_hours_start'),
  quietHoursEnd: text('quiet_hours_end'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  pendingTestReportAt: timestamp('pending_test_report_at', { withTimezone: true }),
  lastDailyReportDate: text('last_daily_report_date'),
  lastWeeklyReportDate: text('last_weekly_report_date'),
  lastMonthlyReportDate: text('last_monthly_report_date'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const expenseAlertHistory = pgTable(
  'expense_alert_history',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    alertType: text('alert_type').notNull(), // monthly_budget | category_budget | prediction | shortfall | large_expense | daily_report | weekly_report | monthly_report | test
    budgetPeriod: text('budget_period'),
    category: text('category'),
    threshold: integer('threshold'),
    uniqueAlertKey: text('unique_alert_key').notNull().unique(),
    message: text('message').notNull(),
    deliveryStatus: text('delivery_status').notNull().default('sent'), // sent | failed | skipped
    errorMessage: text('error_message'),
    isDemo: boolean('is_demo').notNull().default(false),
    sentAt: timestamp('sent_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('expense_alert_history_user_id_idx').on(table.userId),
    index('expense_alert_history_sent_at_idx').on(table.sentAt),
  ],
);

export const expenseSplits = pgTable(
  'expense_splits',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    category: text('category').notNull().default('Food & Dining'),
    totalAmountPaise: integer('total_amount_paise').notNull(),
    mySharePaise: integer('my_share_paise').notNull(),
    paidByMe: boolean('paid_by_me').notNull().default(true),
    splitDate: text('split_date').notNull(), // YYYY-MM-DD
    notes: text('notes'),
    expenseId: integer('expense_id').references(() => expenses.id, {
      onDelete: 'set null',
    }),
    status: text('status').notNull().default('open'), // open | settled
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('expense_splits_user_id_idx').on(table.userId),
    index('expense_splits_status_idx').on(table.userId, table.status),
  ],
);

export const splitParticipants = pgTable(
  'split_participants',
  {
    id: serial('id').primaryKey(),
    splitId: integer('split_id')
      .references(() => expenseSplits.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    friendName: text('friend_name').notNull(),
    friendUpiId: text('friend_upi_id'),
    sharePaise: integer('share_paise').notNull(),
    status: text('status').notNull().default('pending'), // pending | settled
    settledAt: timestamp('settled_at', { withTimezone: true }),
    lastRemindedAt: timestamp('last_reminded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('split_participants_split_id_idx').on(table.splitId),
    index('split_participants_user_id_idx').on(table.userId),
  ],
);

export const usersRelations = relations(users, ({ many, one }) => ({
  subscriptions: many(subscriptions),
  reminders: many(reminders),
  notificationHistory: many(notificationHistory),
  paymentHistory: many(paymentHistory),
  expenses: many(expenses),
  recurringExpenses: many(recurringExpenses),
  categoryBudgets: many(categoryBudgets),
  customExpenseCategories: many(customExpenseCategories),
  expenseAlertHistory: many(expenseAlertHistory),
  budget: one(budgets, {
    fields: [users.id],
    references: [budgets.userId],
  }),
  expenseNotificationPrefs: one(expenseNotificationPrefs, {
    fields: [users.id],
    references: [expenseNotificationPrefs.userId],
  }),
  telegramConnection: one(telegramConnections, {
    fields: [users.id],
    references: [telegramConnections.userId],
  }),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one, many }) => ({
  user: one(users, {
    fields: [subscriptions.userId],
    references: [users.id],
  }),
  reminders: many(reminders),
  payments: many(paymentHistory),
}));

