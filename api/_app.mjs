var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/server/app.ts
import "dotenv/config";
import express from "express";
import { and as and6, asc as asc3, desc as desc7, eq as eq8, inArray as inArray3 } from "drizzle-orm";
import { z as z4 } from "zod";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  budgets: () => budgets,
  categoryBudgets: () => categoryBudgets,
  customExpenseCategories: () => customExpenseCategories,
  expenseAlertHistory: () => expenseAlertHistory,
  expenseNotificationPrefs: () => expenseNotificationPrefs,
  expenseSplits: () => expenseSplits,
  expenses: () => expenses,
  notificationHistory: () => notificationHistory,
  paymentHistory: () => paymentHistory,
  recurringExpenses: () => recurringExpenses,
  reminders: () => reminders,
  splitParticipants: () => splitParticipants,
  subscriptions: () => subscriptions,
  subscriptionsRelations: () => subscriptionsRelations,
  telegramConnections: () => telegramConnections,
  telegramLinkTokens: () => telegramLinkTokens,
  telegramProcessedUpdates: () => telegramProcessedUpdates,
  telegramSessions: () => telegramSessions,
  users: () => users,
  usersRelations: () => usersRelations
});
import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex
} from "drizzle-orm/pg-core";
var users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull(),
  photoUrl: text("photo_url"),
  preferredCurrency: text("preferred_currency").notNull().default("INR"),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  defaultReminderDays: jsonb("default_reminder_days").$type().notNull().default([7]),
  defaultReminderTime: text("default_reminder_time").notNull().default("09:00"),
  telegramConnected: boolean("telegram_connected").notNull().default(false),
  telegramNotificationsEnabled: boolean("telegram_notifications_enabled").notNull().default(true),
  upiId: text("upi_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});
var telegramConnections = pgTable("telegram_connections", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull().unique(),
  telegramChatId: text("telegram_chat_id").notNull().unique(),
  telegramUserId: text("telegram_user_id"),
  telegramUsername: text("telegram_username"),
  connectionStatus: text("connection_status").notNull().default("connected"),
  connectedAt: timestamp("connected_at", { withTimezone: true }).defaultNow().notNull()
});
var telegramLinkTokens = pgTable("telegram_link_tokens", {
  id: serial("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var subscriptions = pgTable(
  "subscriptions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    subscriptionName: text("subscription_name").notNull(),
    websiteUrl: text("website_url"),
    logoUrl: text("logo_url"),
    amountPaise: integer("amount_paise").notNull(),
    currency: text("currency").notNull().default("INR"),
    billingCycle: text("billing_cycle").notNull().default("monthly"),
    category: text("category").notNull().default("Other"),
    nextRenewalDate: text("next_renewal_date").notNull(),
    // YYYY-MM-DD
    originalBillingDay: integer("original_billing_day").notNull().default(1),
    status: text("status").notNull().default("active"),
    paymentMethod: text("payment_method"),
    autoRenewal: boolean("auto_renewal").notNull().default(true),
    notes: text("notes"),
    remindersEnabled: boolean("reminders_enabled").notNull().default(true),
    reminderPreferences: jsonb("reminder_preferences").$type().notNull(),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("subscriptions_user_id_idx").on(table.userId),
    index("subscriptions_renewal_date_idx").on(table.nextRenewalDate)
  ]
);
var reminders = pgTable(
  "reminders",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    subscriptionId: integer("subscription_id").references(() => subscriptions.id, { onDelete: "cascade" }).notNull(),
    reminderType: text("reminder_type").notNull(),
    daysBefore: integer("days_before"),
    scheduledDateTime: timestamp("scheduled_date_time", { withTimezone: true }).notNull(),
    renewalDate: text("renewal_date").notNull(),
    timezone: text("timezone").notNull().default("Asia/Kolkata"),
    label: text("label"),
    repeatEveryCycle: boolean("repeat_every_cycle").notNull().default(false),
    isDemo: boolean("is_demo").notNull().default(false),
    uniqueReminderKey: text("unique_reminder_key").notNull().unique(),
    status: text("status").notNull().default("pending"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    retryCount: integer("retry_count").notNull().default(0),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true }),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("reminders_status_scheduled_idx").on(table.status, table.scheduledDateTime),
    index("reminders_user_id_idx").on(table.userId),
    index("reminders_subscription_id_idx").on(table.subscriptionId)
  ]
);
var notificationHistory = pgTable(
  "notification_history",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    subscriptionId: integer("subscription_id").references(() => subscriptions.id, {
      onDelete: "set null"
    }),
    subscriptionName: text("subscription_name"),
    notificationType: text("notification_type").notNull(),
    message: text("message").notNull(),
    deliveryStatus: text("delivery_status").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
    errorMessage: text("error_message"),
    isDemo: boolean("is_demo").notNull().default(false)
  },
  (table) => [index("notification_history_user_id_idx").on(table.userId)]
);
var paymentHistory = pgTable(
  "payment_history",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    subscriptionId: integer("subscription_id").references(() => subscriptions.id, {
      onDelete: "set null"
    }),
    subscriptionName: text("subscription_name").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    currency: text("currency").notNull().default("INR"),
    paymentDate: text("payment_date").notNull(),
    previousRenewalDate: text("previous_renewal_date").notNull(),
    nextRenewalDate: text("next_renewal_date").notNull(),
    paymentStatus: text("payment_status").notNull().default("recorded"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("payment_history_user_id_idx").on(table.userId)]
);
var recurringExpenses = pgTable(
  "recurring_expenses",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    title: text("title").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    category: text("category").notNull().default("Other"),
    paymentMethod: text("payment_method").notNull().default("UPI"),
    frequency: text("frequency").notNull().default("monthly"),
    // daily | weekly | monthly | yearly
    nextDueDate: text("next_due_date").notNull(),
    // YYYY-MM-DD
    status: text("status").notNull().default("active"),
    // active | paused
    notes: text("notes"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("recurring_expenses_user_id_idx").on(table.userId),
    index("recurring_expenses_due_date_idx").on(table.nextDueDate)
  ]
);
var expenses = pgTable(
  "expenses",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    title: text("title").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    currency: text("currency").notNull().default("INR"),
    category: text("category").notNull().default("Other"),
    paymentMethod: text("payment_method").notNull().default("UPI"),
    merchantName: text("merchant_name"),
    expenseDate: text("expense_date").notNull(),
    // YYYY-MM-DD
    expenseTime: text("expense_time").notNull().default("12:00"),
    // HH:mm
    notes: text("notes"),
    expenseType: text("expense_type").notNull().default("variable"),
    // variable | fixed | subscription
    source: text("source").notNull().default("web"),
    // web | telegram | subscription_renewal | recurring | demo
    subscriptionId: integer("subscription_id").references(() => subscriptions.id, {
      onDelete: "set null"
    }),
    renewalOccurrenceId: text("renewal_occurrence_id").unique(),
    recurringExpenseId: integer("recurring_expense_id").references(() => recurringExpenses.id, {
      onDelete: "set null"
    }),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("expenses_user_id_idx").on(table.userId),
    index("expenses_user_date_idx").on(table.userId, table.expenseDate),
    index("expenses_category_idx").on(table.userId, table.category)
  ]
);
var budgets = pgTable("budgets", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull().unique(),
  monthlyIncomePaise: integer("monthly_income_paise"),
  pocketMoneyPaise: integer("pocket_money_paise"),
  monthlyBudgetPaise: integer("monthly_budget_paise").notNull().default(0),
  savingsGoalPaise: integer("savings_goal_paise"),
  dailySpendingLimitPaise: integer("daily_spending_limit_paise"),
  currency: text("currency").notNull().default("INR"),
  budgetResetDay: integer("budget_reset_day").notNull().default(1),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  warningThresholds: jsonb("warning_thresholds").$type().notNull().default([50, 70, 80, 90, 100]),
  largeExpenseThresholdPaise: integer("large_expense_threshold_paise").notNull().default(2e5),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});
var categoryBudgets = pgTable(
  "category_budgets",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    category: text("category").notNull(),
    amountPaise: integer("amount_paise").notNull(),
    alertThresholds: jsonb("alert_thresholds").$type().notNull().default([70, 80, 90, 100]),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("category_budgets_user_category_uidx").on(table.userId, table.category)
  ]
);
var customExpenseCategories = pgTable(
  "custom_expense_categories",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    categoryName: text("category_name").notNull(),
    color: text("color").notNull().default("#2563EB"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("custom_expense_categories_user_name_uidx").on(table.userId, table.categoryName)
  ]
);
var telegramSessions = pgTable("telegram_sessions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
  telegramChatId: text("telegram_chat_id").notNull().unique(),
  sessionKind: text("session_kind").notNull(),
  currentStep: text("current_step").notNull().default("start"),
  temporaryData: jsonb("temporary_data").$type().notNull().default({}),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});
var telegramProcessedUpdates = pgTable("telegram_processed_updates", {
  updateId: text("update_id").primaryKey(),
  processingStatus: text("processing_status").notNull().default("processed"),
  processedAt: timestamp("processed_at", { withTimezone: true }).defaultNow().notNull()
});
var expenseNotificationPrefs = pgTable("expense_notification_prefs", {
  userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).primaryKey(),
  monthlyBudgetAlerts: boolean("monthly_budget_alerts").notNull().default(true),
  categoryAlerts: boolean("category_alerts").notNull().default(true),
  dailyAlerts: boolean("daily_alerts").notNull().default(true),
  largeExpenseAlerts: boolean("large_expense_alerts").notNull().default(true),
  predictiveAlerts: boolean("predictive_alerts").notNull().default(true),
  shortfallAlerts: boolean("shortfall_alerts").notNull().default(true),
  dailyReportEnabled: boolean("daily_report_enabled").notNull().default(false),
  dailyReportTime: text("daily_report_time").notNull().default("21:00"),
  weeklyReportEnabled: boolean("weekly_report_enabled").notNull().default(false),
  weeklyReportDay: integer("weekly_report_day").notNull().default(0),
  // 0 = Sunday
  weeklyReportTime: text("weekly_report_time").notNull().default("20:00"),
  monthlyReportEnabled: boolean("monthly_report_enabled").notNull().default(false),
  monthlyReportTime: text("monthly_report_time").notNull().default("21:00"),
  quietHoursStart: text("quiet_hours_start"),
  quietHoursEnd: text("quiet_hours_end"),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  pendingTestReportAt: timestamp("pending_test_report_at", { withTimezone: true }),
  lastDailyReportDate: text("last_daily_report_date"),
  lastWeeklyReportDate: text("last_weekly_report_date"),
  lastMonthlyReportDate: text("last_monthly_report_date"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});
var expenseAlertHistory = pgTable(
  "expense_alert_history",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    alertType: text("alert_type").notNull(),
    // monthly_budget | category_budget | prediction | shortfall | large_expense | daily_report | weekly_report | monthly_report | test
    budgetPeriod: text("budget_period"),
    category: text("category"),
    threshold: integer("threshold"),
    uniqueAlertKey: text("unique_alert_key").notNull().unique(),
    message: text("message").notNull(),
    deliveryStatus: text("delivery_status").notNull().default("sent"),
    // sent | failed | skipped
    errorMessage: text("error_message"),
    isDemo: boolean("is_demo").notNull().default(false),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("expense_alert_history_user_id_idx").on(table.userId),
    index("expense_alert_history_sent_at_idx").on(table.sentAt)
  ]
);
var expenseSplits = pgTable(
  "expense_splits",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    title: text("title").notNull(),
    category: text("category").notNull().default("Food & Dining"),
    totalAmountPaise: integer("total_amount_paise").notNull(),
    mySharePaise: integer("my_share_paise").notNull(),
    paidByMe: boolean("paid_by_me").notNull().default(true),
    splitDate: text("split_date").notNull(),
    // YYYY-MM-DD
    notes: text("notes"),
    expenseId: integer("expense_id").references(() => expenses.id, {
      onDelete: "set null"
    }),
    status: text("status").notNull().default("open"),
    // open | settled
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("expense_splits_user_id_idx").on(table.userId),
    index("expense_splits_status_idx").on(table.userId, table.status)
  ]
);
var splitParticipants = pgTable(
  "split_participants",
  {
    id: serial("id").primaryKey(),
    splitId: integer("split_id").references(() => expenseSplits.id, { onDelete: "cascade" }).notNull(),
    userId: integer("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    friendName: text("friend_name").notNull(),
    friendUpiId: text("friend_upi_id"),
    sharePaise: integer("share_paise").notNull(),
    status: text("status").notNull().default("pending"),
    // pending | settled
    settledAt: timestamp("settled_at", { withTimezone: true }),
    lastRemindedAt: timestamp("last_reminded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("split_participants_split_id_idx").on(table.splitId),
    index("split_participants_user_id_idx").on(table.userId)
  ]
);
var usersRelations = relations(users, ({ many, one }) => ({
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
    references: [budgets.userId]
  }),
  expenseNotificationPrefs: one(expenseNotificationPrefs, {
    fields: [users.id],
    references: [expenseNotificationPrefs.userId]
  }),
  telegramConnection: one(telegramConnections, {
    fields: [users.id],
    references: [telegramConnections.userId]
  })
}));
var subscriptionsRelations = relations(subscriptions, ({ one, many }) => ({
  user: one(users, {
    fields: [subscriptions.userId],
    references: [users.id]
  }),
  reminders: many(reminders),
  payments: many(paymentHistory)
}));

// src/db/index.ts
var { Pool } = pg;
function cleanEnvValue(raw) {
  if (!raw) return void 0;
  const trimmed = raw.trim().replace(/^["']|["']$/g, "").trim();
  return trimmed.length > 0 ? trimmed : void 0;
}
function buildPoolConfig() {
  const databaseUrl = cleanEnvValue(process.env["DATABASE_URL"]);
  const isServerless = Boolean(process.env["VERCEL"]);
  if (databaseUrl) {
    const isLocal = /localhost|127\.0\.0\.1/.test(databaseUrl);
    return {
      connectionString: databaseUrl,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: isServerless ? 3 : 10,
      idleTimeoutMillis: isServerless ? 5e3 : 1e4,
      connectionTimeoutMillis: 15e3,
      keepAlive: true,
      keepAliveInitialDelayMillis: 1e4,
      allowExitOnIdle: true
    };
  }
  return {
    host: cleanEnvValue(process.env["SQL_HOST"]),
    user: cleanEnvValue(process.env["SQL_USER"]),
    password: cleanEnvValue(process.env["SQL_PASSWORD"]),
    database: cleanEnvValue(process.env["SQL_DB_NAME"]),
    max: isServerless ? 3 : 10,
    idleTimeoutMillis: isServerless ? 5e3 : 1e4,
    connectionTimeoutMillis: 15e3,
    keepAlive: true,
    keepAliveInitialDelayMillis: 1e4,
    allowExitOnIdle: true
  };
}
function isTransientIdleDisconnect(err) {
  const msg = (err.message || "").toLowerCase();
  const code = (err.code || "").toUpperCase();
  return msg.includes("connection terminated") || msg.includes("connection reset") || msg.includes("socket closed") || code === "ECONNRESET" || code === "ETIMEDOUT" || code === "EPIPE" || code === "57P01";
}
var createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());
    global._postgresPool.on("error", (err) => {
      if (isTransientIdleDisconnect(err)) {
        console.warn("[db] Idle PostgreSQL connection closed by upstream; pool will reconnect cleanly.");
        return;
      }
      console.error("[db] PostgreSQL pool error:", err.message);
    });
  }
  return global._postgresPool;
};
var pool = createPool();
var db = drizzle(pool, { schema: schema_exports });
var schemaReadyPromise = null;
function ensureExtendedSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      try {
        await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS upi_id TEXT`);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS expense_splits (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title TEXT NOT NULL,
            category TEXT NOT NULL DEFAULT 'Food & Dining',
            total_amount_paise INTEGER NOT NULL,
            my_share_paise INTEGER NOT NULL,
            paid_by_me BOOLEAN NOT NULL DEFAULT TRUE,
            split_date TEXT NOT NULL,
            notes TEXT,
            expense_id INTEGER REFERENCES expenses(id) ON DELETE SET NULL,
            status TEXT NOT NULL DEFAULT 'open',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await pool.query(`CREATE INDEX IF NOT EXISTS expense_splits_user_id_idx ON expense_splits(user_id)`);
        await pool.query(`CREATE INDEX IF NOT EXISTS expense_splits_status_idx ON expense_splits(user_id, status)`);
        await pool.query(`
          CREATE TABLE IF NOT EXISTS split_participants (
            id SERIAL PRIMARY KEY,
            split_id INTEGER NOT NULL REFERENCES expense_splits(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            friend_name TEXT NOT NULL,
            friend_upi_id TEXT,
            share_paise INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            settled_at TIMESTAMPTZ,
            last_reminded_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await pool.query(`CREATE INDEX IF NOT EXISTS split_participants_split_id_idx ON split_participants(split_id)`);
        await pool.query(`CREATE INDEX IF NOT EXISTS split_participants_user_id_idx ON split_participants(user_id)`);
      } catch (err) {
        schemaReadyPromise = null;
        throw err;
      }
    })();
  }
  return schemaReadyPromise;
}

// src/lib/firebase-admin.ts
import fs from "node:fs";
import path from "node:path";
import { createRemoteJWKSet, jwtVerify } from "jose";
var FIREBASE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);
function resolveProjectId() {
  const envId = process.env["FIREBASE_PROJECT_ID"]?.trim().replace(/^["']|["']$/g, "");
  if (envId) return envId;
  try {
    const cfgPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      if (parsed.projectId) return parsed.projectId;
    }
  } catch {
  }
  return "booming-method-w4flp";
}
async function verifyFirebaseIdToken(token) {
  const projectId = resolveProjectId();
  const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ["RS256"],
    clockTolerance: 60
  });
  if (typeof payload.sub !== "string" || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new Error("Invalid Firebase token subject (uid).");
  }
  if (typeof payload["auth_time"] === "number" && payload["auth_time"] > Math.floor(Date.now() / 1e3) + 60) {
    throw new Error("Firebase token auth_time is in the future.");
  }
  return {
    uid: payload.sub,
    email: typeof payload["email"] === "string" ? payload["email"] : void 0,
    emailVerified: payload["email_verified"] === true,
    name: typeof payload["name"] === "string" ? payload["name"] : void 0,
    picture: typeof payload["picture"] === "string" ? payload["picture"] : void 0
  };
}

// src/shared/admin.ts
var OWNER_ADMIN_EMAIL = "shyamweb27@gmail.com";
function isOwnerAdminEmail(email) {
  if (!email) return false;
  return email.trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

// src/middleware/auth.ts
var requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized: Missing authentication token." });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Unauthorized: Empty authentication token." });
    return;
  }
  try {
    req.user = await verifyFirebaseIdToken(token);
    next();
    return;
  } catch (error) {
    console.error("Error verifying Firebase ID token:", error);
    res.status(401).json({ error: "Unauthorized: Invalid or expired session." });
    return;
  }
};
var requireAdmin = (req, res, next) => {
  if (!req.user || !isOwnerAdminEmail(req.user.email)) {
    res.status(403).json({
      error: "Forbidden: Admin access is restricted strictly to the owner account."
    });
    return;
  }
  next();
};

// src/server/users-repo.ts
import { eq } from "drizzle-orm";

// src/shared/calculations.ts
var DEFAULT_TIMEZONE = "Asia/Kolkata";
var DEFAULT_REMINDER_TIME = "09:00";
var DEFAULT_PRESET_DAYS = [7];
function formatINRFromPaise(paise, showDecimals = false) {
  const rupees = paise / 100;
  const hasFraction = Math.abs(paise % 100) !== 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: showDecimals || hasFraction ? 2 : 0,
    maximumFractionDigits: 2
  }).format(rupees);
}
function formatCurrencyFromPaise(paise, currency = "INR", showDecimals = false) {
  if (currency === "INR") {
    return formatINRFromPaise(paise, showDecimals);
  }
  const major = paise / 100;
  const hasFraction = Math.abs(paise % 100) !== 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: showDecimals || hasFraction ? 2 : 0,
    maximumFractionDigits: 2
  }).format(major);
}
function rupeesToPaise(amountInput) {
  const num = typeof amountInput === "string" ? Number(amountInput.replace(/,/g, "").trim()) : amountInput;
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Math.round(num * 100);
}
function getTodayInTimezone(timezone = DEFAULT_TIMEZONE, now = /* @__PURE__ */ new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(now);
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
function parseDateOnly(dateStr) {
  const [y, m, d] = dateStr.split("-").map((n) => Number(n));
  return {
    year: Number.isFinite(y) ? y : 2026,
    month: Number.isFinite(m) ? m : 1,
    day: Number.isFinite(d) ? d : 1
  };
}
function formatDateOnly(year, month, day) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}
function addDaysToDateOnly(dateStr, deltaDays) {
  const { year, month, day } = parseDateOnly(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatDateOnly(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}
function advanceRenewalDate(currentRenewalDate, billingCycle, originalBillingDay) {
  const { year, month, day } = parseDateOnly(currentRenewalDate);
  const anchorDay = originalBillingDay && originalBillingDay >= 1 && originalBillingDay <= 31 ? originalBillingDay : day;
  if (billingCycle === "monthly") {
    let nextMonth = month + 1;
    let nextYear2 = year;
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear2 += 1;
    }
    const maxDay2 = daysInMonth(nextYear2, nextMonth);
    return formatDateOnly(nextYear2, nextMonth, Math.min(anchorDay, maxDay2));
  }
  const nextYear = year + 1;
  const maxDay = daysInMonth(nextYear, month);
  return formatDateOnly(nextYear, month, Math.min(anchorDay, maxDay));
}
function diffDaysDateOnly(targetDate, baseDate) {
  const a = parseDateOnly(targetDate);
  const b = parseDateOnly(baseDate);
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcA - utcB) / 864e5);
}
function localDateTimeToUtc(dateStr, timeStr, timezone = DEFAULT_TIMEZONE) {
  const { year, month, day } = parseDateOnly(dateStr);
  const [rawH, rawM] = (timeStr || "09:00").split(":").map((n) => Number(n));
  const hour = Number.isFinite(rawH) ? Math.min(23, Math.max(0, rawH)) : 9;
  const minute = Number.isFinite(rawM) ? Math.min(59, Math.max(0, rawM)) : 0;
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    });
    const getOffsetMs = (timestamp2) => {
      const parts = formatter.formatToParts(new Date(timestamp2));
      const py = Number(parts.find((p) => p.type === "year")?.value ?? year);
      const pm = Number(parts.find((p) => p.type === "month")?.value ?? month);
      const pd = Number(parts.find((p) => p.type === "day")?.value ?? day);
      const ph = Number(parts.find((p) => p.type === "hour")?.value ?? hour) % 24;
      const pmi = Number(parts.find((p) => p.type === "minute")?.value ?? minute);
      const ps = Number(parts.find((p) => p.type === "second")?.value ?? 0);
      const tzAsUtc = Date.UTC(py, pm - 1, pd, ph, pmi, ps, 0);
      return tzAsUtc - timestamp2;
    };
    const offset1 = getOffsetMs(utcGuess);
    const refined = utcGuess - offset1;
    const offset2 = getOffsetMs(refined);
    return new Date(utcGuess - offset2);
  } catch {
    return new Date(utcGuess);
  }
}
function formatReadableDate(dateStr) {
  const { year, month, day } = parseDateOnly(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  }).format(dt);
}
function formatReadableShortDate(dateStr) {
  const { year, month, day } = parseDateOnly(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(dt);
}
function formatDateTimeInTz(isoOrDate, timezone = DEFAULT_TIMEZONE) {
  const dt = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(dt.getTime())) return "Invalid date";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: timezone
    }).format(dt);
  } catch {
    return dt.toLocaleString("en-IN");
  }
}
function getTimezoneAbbr(timezone = DEFAULT_TIMEZONE) {
  if (timezone === "Asia/Kolkata") return "IST";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      timeZoneName: "short"
    }).formatToParts(/* @__PURE__ */ new Date());
    return parts.find((p) => p.type === "timeZoneName")?.value ?? timezone;
  } catch {
    return timezone;
  }
}
function calculateDashboardSummary(subscriptions2, timezone = DEFAULT_TIMEZONE, preferredCurrency = "INR", now = /* @__PURE__ */ new Date()) {
  const activeSubs = subscriptions2.filter((s) => s.status === "active");
  const pausedCount = subscriptions2.filter((s) => s.status === "paused").length;
  let monthlyBurnExactPaise = 0;
  let yearlyExpensesPaise = 0;
  let upcoming7DaysCount = 0;
  let upcoming7DaysTotalPaise = 0;
  const today = getTodayInTimezone(timezone, now);
  for (const sub of activeSubs) {
    if (sub.currency !== preferredCurrency) {
      continue;
    }
    if (sub.billingCycle === "monthly") {
      monthlyBurnExactPaise += sub.amountPaise;
      yearlyExpensesPaise += sub.amountPaise * 12;
    } else {
      monthlyBurnExactPaise += sub.amountPaise / 12;
      yearlyExpensesPaise += sub.amountPaise;
    }
    const daysRem = diffDaysDateOnly(sub.nextRenewalDate, today);
    if (daysRem >= 0 && daysRem <= 7) {
      upcoming7DaysCount += 1;
      upcoming7DaysTotalPaise += sub.amountPaise;
    }
  }
  return {
    totalMonthlyBurnPaise: Math.round(monthlyBurnExactPaise),
    totalYearlyExpensesPaise: Math.round(yearlyExpensesPaise),
    activeCount: activeSubs.length,
    pausedCount,
    upcoming7DaysCount,
    upcoming7DaysTotalPaise,
    currency: preferredCurrency
  };
}
function getMonthlyEquivalentPaise(sub) {
  return sub.billingCycle === "monthly" ? sub.amountPaise : sub.amountPaise / 12;
}
function buildReminderSchedule(nextRenewalDate, preferences, now = /* @__PURE__ */ new Date()) {
  const tz = preferences.timezone || DEFAULT_TIMEZONE;
  const time = preferences.notificationTime || DEFAULT_REMINDER_TIME;
  const renewalEndInstant = localDateTimeToUtc(nextRenewalDate, "23:59", tz);
  const items = [];
  const seenKeys = /* @__PURE__ */ new Set();
  const relativeDays = [];
  for (const d of preferences.presetDays ?? []) {
    if (Number.isInteger(d) && d >= 0) {
      relativeDays.push({ days: d, type: "preset_days" });
    }
  }
  for (const d of preferences.customDays ?? []) {
    if (Number.isInteger(d) && d >= 0 && !(preferences.presetDays ?? []).includes(d)) {
      relativeDays.push({ days: d, type: "custom_days" });
    }
  }
  for (const entry of relativeDays) {
    const dedupeKey = `rel:${nextRenewalDate}:${entry.days}:${time}:${tz}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    const targetDate = addDaysToDateOnly(nextRenewalDate, -entry.days);
    const scheduled = localDateTimeToUtc(targetDate, time, tz);
    const label = entry.days === 0 ? "Renewal day" : entry.days === 1 ? "1 day remaining" : `${entry.days} days remaining`;
    if (scheduled.getTime() <= now.getTime()) {
      items.push({
        key: dedupeKey,
        reminderType: entry.type,
        daysBefore: entry.days,
        scheduledDateTime: scheduled,
        label,
        repeatEveryCycle: true,
        status: "skipped",
        reason: "This reminder time has already passed."
      });
    } else if (scheduled.getTime() > renewalEndInstant.getTime()) {
      items.push({
        key: dedupeKey,
        reminderType: entry.type,
        daysBefore: entry.days,
        scheduledDateTime: scheduled,
        label,
        repeatEveryCycle: true,
        status: "skipped",
        reason: "Reminder falls after the renewal date."
      });
    } else {
      items.push({
        key: dedupeKey,
        reminderType: entry.type,
        daysBefore: entry.days,
        scheduledDateTime: scheduled,
        label,
        repeatEveryCycle: true,
        status: "scheduled"
      });
    }
  }
  for (const custom of preferences.customDateTimes ?? []) {
    if (!custom.enabled || !custom.date || !custom.time) continue;
    const dedupeKey = `exact:${nextRenewalDate}:${custom.date}:${custom.time}:${tz}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    const scheduled = localDateTimeToUtc(custom.date, custom.time, tz);
    const daysBefore = diffDaysDateOnly(nextRenewalDate, custom.date);
    const label = custom.label?.trim() || (daysBefore === 0 ? "Custom reminder on renewal day" : daysBefore > 0 ? `Custom reminder (${daysBefore}d before)` : "Custom reminder");
    if (scheduled.getTime() <= now.getTime()) {
      items.push({
        key: dedupeKey,
        reminderType: "custom_datetime",
        daysBefore: daysBefore >= 0 ? daysBefore : null,
        scheduledDateTime: scheduled,
        label,
        repeatEveryCycle: Boolean(custom.repeatEveryCycle),
        status: "skipped",
        reason: "Selected date and time is in the past."
      });
    } else if (scheduled.getTime() > renewalEndInstant.getTime()) {
      items.push({
        key: dedupeKey,
        reminderType: "custom_datetime",
        daysBefore: null,
        scheduledDateTime: scheduled,
        label,
        repeatEveryCycle: Boolean(custom.repeatEveryCycle),
        status: "skipped",
        reason: "Custom reminder cannot be after the renewal date."
      });
    } else {
      items.push({
        key: dedupeKey,
        reminderType: "custom_datetime",
        daysBefore: daysBefore >= 0 ? daysBefore : null,
        scheduledDateTime: scheduled,
        label,
        repeatEveryCycle: Boolean(custom.repeatEveryCycle),
        status: "scheduled"
      });
    }
  }
  return items.sort((a, b) => a.scheduledDateTime.getTime() - b.scheduledDateTime.getTime());
}
function isSafeHttpUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function buildSampleSubscriptionsData(timezone = DEFAULT_TIMEZONE) {
  const today = getTodayInTimezone(timezone);
  return [
    {
      subscriptionName: "Netflix",
      websiteUrl: "https://www.netflix.com",
      amountPaise: 64900,
      currency: "INR",
      billingCycle: "monthly",
      category: "Entertainment",
      nextRenewalDate: addDaysToDateOnly(today, 2),
      paymentMethod: "UPI",
      autoRenewal: true,
      notes: "Standard 1080p HD plan (sample data)"
    },
    {
      subscriptionName: "Spotify",
      websiteUrl: "https://open.spotify.com",
      amountPaise: 11900,
      currency: "INR",
      billingCycle: "monthly",
      category: "Music",
      nextRenewalDate: addDaysToDateOnly(today, 0),
      paymentMethod: "UPI",
      autoRenewal: true,
      notes: "Individual monthly plan (sample data)"
    },
    {
      subscriptionName: "Amazon Prime",
      websiteUrl: "https://www.primevideo.com",
      amountPaise: 149900,
      currency: "INR",
      billingCycle: "yearly",
      category: "Shopping",
      nextRenewalDate: addDaysToDateOnly(today, 5),
      paymentMethod: "Credit Card",
      autoRenewal: true,
      notes: "Annual Prime membership (sample data)"
    },
    {
      subscriptionName: "YouTube Premium",
      websiteUrl: "https://www.youtube.com/premium",
      amountPaise: 14900,
      currency: "INR",
      billingCycle: "monthly",
      category: "Entertainment",
      nextRenewalDate: addDaysToDateOnly(today, 1),
      paymentMethod: "UPI",
      autoRenewal: true,
      notes: "Ad-free videos and YouTube Music (sample data)"
    },
    {
      subscriptionName: "ChatGPT Plus",
      websiteUrl: "https://chatgpt.com",
      amountPaise: 199900,
      currency: "INR",
      billingCycle: "monthly",
      category: "Artificial Intelligence",
      nextRenewalDate: addDaysToDateOnly(today, 3),
      paymentMethod: "Credit Card",
      autoRenewal: true,
      notes: "Work & research assistant (sample data)"
    },
    {
      subscriptionName: "Canva Pro",
      websiteUrl: "https://www.canva.com",
      amountPaise: 49900,
      currency: "INR",
      billingCycle: "monthly",
      category: "Productivity",
      nextRenewalDate: addDaysToDateOnly(today, 7),
      paymentMethod: "Debit Card",
      autoRenewal: true,
      notes: "Design templates & brand kit (sample data)"
    },
    {
      subscriptionName: "Google One",
      websiteUrl: "https://one.google.com",
      amountPaise: 13e3,
      currency: "INR",
      billingCycle: "monthly",
      category: "Cloud Storage",
      nextRenewalDate: addDaysToDateOnly(today, 12),
      paymentMethod: "UPI",
      autoRenewal: true,
      notes: "100 GB cloud backup (sample data)"
    },
    {
      subscriptionName: "Microsoft 365",
      websiteUrl: "https://www.microsoft.com/microsoft-365",
      amountPaise: 619900,
      currency: "INR",
      billingCycle: "yearly",
      category: "Productivity",
      nextRenewalDate: addDaysToDateOnly(today, 20),
      paymentMethod: "Credit Card",
      autoRenewal: false,
      notes: "Personal annual license (sample data)"
    },
    {
      subscriptionName: "Cloud Storage",
      websiteUrl: "https://cloud.example.com",
      amountPaise: 29900,
      currency: "INR",
      billingCycle: "monthly",
      category: "Cloud Storage",
      nextRenewalDate: addDaysToDateOnly(today, 30),
      paymentMethod: "Net Banking",
      autoRenewal: false,
      notes: "Secondary backup vault (sample data)"
    }
  ];
}

// src/server/users-repo.ts
async function getOrCreateUser(params) {
  try {
    await ensureExtendedSchema();
    const cleanEmail = params.email || "";
    const fallbackName = cleanEmail ? cleanEmail.split("@")[0] : "YaadRakho User";
    const cleanName = params.fullName?.trim() || fallbackName;
    const existing = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (existing[0]) {
      const [updated] = await db.update(users).set({
        email: cleanEmail || existing[0].email,
        photoUrl: params.photoUrl ?? existing[0].photoUrl,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq(users.id, existing[0].id)).returning();
      return updated;
    }
    const [created] = await db.insert(users).values({
      uid: params.uid,
      fullName: cleanName,
      email: cleanEmail,
      photoUrl: params.photoUrl ?? null,
      preferredCurrency: "INR",
      timezone: DEFAULT_TIMEZONE,
      defaultReminderDays: DEFAULT_PRESET_DAYS,
      defaultReminderTime: DEFAULT_REMINDER_TIME,
      telegramConnected: false,
      telegramNotificationsEnabled: true
    }).onConflictDoUpdate({
      target: users.uid,
      set: {
        email: cleanEmail,
        updatedAt: /* @__PURE__ */ new Date()
      }
    }).returning();
    return created;
  } catch (error) {
    console.error("Database user upsert failed:", error);
    throw new Error("Failed to load your account profile.", { cause: error });
  }
}
async function getUserProfileWithTelegram(userId) {
  try {
    await ensureExtendedSchema();
    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user) return null;
    const [conn] = await db.select({
      telegramUsername: telegramConnections.telegramUsername,
      connectionStatus: telegramConnections.connectionStatus,
      connectedAt: telegramConnections.connectedAt
    }).from(telegramConnections).where(eq(telegramConnections.userId, userId)).limit(1);
    return {
      id: user.id,
      uid: user.uid,
      fullName: user.fullName,
      email: user.email,
      photoUrl: user.photoUrl,
      preferredCurrency: user.preferredCurrency,
      timezone: user.timezone,
      defaultReminderDays: user.defaultReminderDays,
      defaultReminderTime: user.defaultReminderTime,
      telegramConnected: user.telegramConnected && conn?.connectionStatus === "connected",
      telegramNotificationsEnabled: user.telegramNotificationsEnabled,
      telegramUsername: conn?.connectionStatus === "connected" ? conn.telegramUsername : null,
      telegramConnectedAt: conn?.connectionStatus === "connected" ? conn.connectedAt.toISOString() : null,
      upiId: user.upiId ?? null,
      isAdmin: isOwnerAdminEmail(user.email),
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString()
    };
  } catch (error) {
    console.error("Failed to fetch user profile:", error);
    throw new Error("Failed to load user profile.", { cause: error });
  }
}

// src/server/telegram.ts
import crypto from "node:crypto";
import { and as and3, asc as asc2, desc as desc3, eq as eq4, gt, isNull, lte, ne } from "drizzle-orm";

// src/shared/types.ts
var CATEGORIES = [
  "Entertainment",
  "Music",
  "Education",
  "Artificial Intelligence",
  "Productivity",
  "Cloud Storage",
  "Software",
  "Gaming",
  "Fitness",
  "Shopping",
  "Business",
  "Other"
];
var EXPENSE_CATEGORIES = [
  "Food & Dining",
  "Transportation",
  "Shopping",
  "Education",
  "Entertainment",
  "Healthcare",
  "Rent",
  "Electricity",
  "Travel",
  "Groceries",
  "Subscriptions",
  "Personal Care",
  "Mobile Recharge",
  "Fuel",
  "Business",
  "Other"
];
var DEFAULT_WARNING_THRESHOLDS = [50, 70, 80, 90, 100];
var EXPENSE_CATEGORY_COLORS = {
  "Food & Dining": "#EA580C",
  Transportation: "#2563EB",
  Shopping: "#7C3AED",
  Education: "#0D9488",
  Entertainment: "#DB2777",
  Healthcare: "#DC2626",
  Rent: "#475569",
  Electricity: "#D97706",
  Travel: "#0284C7",
  Groceries: "#16A34A",
  Subscriptions: "#4F46E5",
  "Personal Care": "#EC4899",
  "Mobile Recharge": "#0891B2",
  Fuel: "#B45309",
  Business: "#334155",
  Other: "#64748B"
};

// src/server/expense-engine.ts
import { and, asc, desc, eq as eq2 } from "drizzle-orm";

// src/shared/expense-calculations.ts
function getBudgetPeriodBounds(resetDay = 1, timezone = DEFAULT_TIMEZONE, now = /* @__PURE__ */ new Date()) {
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
    Math.min(safeReset, daysInMonth(startYear, startMonth))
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
    Math.min(safeReset, daysInMonth(endYear, endMonth))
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
    Math.min(safeReset, daysInMonth(prevYear, prevMonth))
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
    totalDays
  };
}
function getBudgetHealthFromPercent(percentUsed, monthlyBudgetPaise) {
  if (monthlyBudgetPaise <= 0) {
    return { level: "unconfigured", label: "Budget Not Set" };
  }
  if (percentUsed > 100) {
    return { level: "overspending", label: "Overspending" };
  }
  if (percentUsed >= 100) {
    return { level: "reached", label: "Budget Reached" };
  }
  if (percentUsed >= 90) {
    return { level: "high_risk", label: "High Risk" };
  }
  if (percentUsed >= 80) {
    return { level: "warning", label: "Warning" };
  }
  if (percentUsed >= 70) {
    return { level: "caution", label: "Caution" };
  }
  return { level: "healthy", label: "Healthy" };
}
function getExpenseCategoryColor(category, customMap) {
  if (customMap?.has(category)) return customMap.get(category);
  if (EXPENSE_CATEGORY_COLORS[category]) return EXPENSE_CATEGORY_COLORS[category];
  const palette = ["#2563EB", "#0D9488", "#7C3AED", "#EA580C", "#0284C7", "#16A34A", "#4F46E5"];
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = (hash * 31 + category.charCodeAt(i)) % palette.length;
  }
  return palette[Math.abs(hash) % palette.length];
}
function getCurrentWeekRange(timezone = DEFAULT_TIMEZONE, now = /* @__PURE__ */ new Date()) {
  const today = getTodayInTimezone(timezone, now);
  const { year, month, day } = parseDateOnly(today);
  const dt = new Date(Date.UTC(year, month - 1, day));
  const dow = dt.getUTCDay();
  const offsetFromMonday = dow === 0 ? 6 : dow - 1;
  const start = addDaysToDateOnly(today, -offsetFromMonday);
  const end = addDaysToDateOnly(start, 6);
  const prevStart = addDaysToDateOnly(start, -7);
  const prevEnd = addDaysToDateOnly(start, -1);
  return { start, end, prevStart, prevEnd };
}
function advanceRecurringExpenseDate(dateStr, frequency) {
  if (frequency === "daily") return addDaysToDateOnly(dateStr, 1);
  if (frequency === "weekly") return addDaysToDateOnly(dateStr, 7);
  const { year, month, day } = parseDateOnly(dateStr);
  if (frequency === "monthly") {
    let nm = month + 1;
    let ny2 = year;
    if (nm > 12) {
      nm = 1;
      ny2 += 1;
    }
    return formatDateOnly(ny2, nm, Math.min(day, daysInMonth(ny2, nm)));
  }
  const ny = year + 1;
  return formatDateOnly(ny, month, Math.min(day, daysInMonth(ny, month)));
}
function calculateExpenseDashboardSummary(params) {
  const {
    expenses: expenses2,
    subscriptions: subscriptions2,
    recurringExpenses: recurringExpenses2,
    budget,
    categoryBudgets: categoryBudgets2,
    customCategoryColors,
    now = /* @__PURE__ */ new Date()
  } = params;
  const timezone = budget?.timezone || params.timezone || DEFAULT_TIMEZONE;
  const currency = budget?.currency || "INR";
  const today = getTodayInTimezone(timezone, now);
  const yesterday = addDaysToDateOnly(today, -1);
  const bounds = getBudgetPeriodBounds(budget?.budgetResetDay ?? 1, timezone, now);
  const weekRange = getCurrentWeekRange(timezone, now);
  const inCurrentPeriod = expenses2.filter(
    (e) => e.expenseDate >= bounds.periodStart && e.expenseDate <= bounds.periodEnd
  );
  const inPrevPeriod = expenses2.filter(
    (e) => e.expenseDate >= bounds.previousPeriodStart && e.expenseDate <= bounds.previousPeriodEnd
  );
  let totalExpensesPaise = 0;
  let variableExpensesPaise = 0;
  let fixedAndSubExpensesPaise = 0;
  let todaySpendingPaise = 0;
  let yesterdaySpendingPaise = 0;
  let weeklySpendingPaise = 0;
  let previousWeeklySpendingPaise = 0;
  let previousPeriodExpensesPaise = 0;
  const catSpend = /* @__PURE__ */ new Map();
  const paymentMap = /* @__PURE__ */ new Map();
  const dailyMap = /* @__PURE__ */ new Map();
  for (const e of expenses2) {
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
    if (e.expenseType === "variable") {
      variableExpensesPaise += e.amountPaise;
    } else {
      fixedAndSubExpensesPaise += e.amountPaise;
    }
    catSpend.set(e.category, (catSpend.get(e.category) ?? 0) + e.amountPaise);
    const pmPrev = paymentMap.get(e.paymentMethod) ?? { amountPaise: 0, count: 0 };
    paymentMap.set(e.paymentMethod, {
      amountPaise: pmPrev.amountPaise + e.amountPaise,
      count: pmPrev.count + 1
    });
    dailyMap.set(e.expenseDate, (dailyMap.get(e.expenseDate) ?? 0) + e.amountPaise);
  }
  const activeSubs = subscriptions2.filter((s) => s.status === "active" && s.currency === currency);
  const monthlySubscriptionBurnPaise = Math.round(
    activeSubs.reduce((acc, s) => acc + getMonthlyEquivalentPaise(s), 0)
  );
  const paidSubOccurrenceIds = new Set(
    expenses2.filter((e) => e.renewalOccurrenceId).map((e) => e.renewalOccurrenceId)
  );
  const upcomingSubscriptionItems = [];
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
        dueDate: s.nextRenewalDate
      });
    }
  }
  upcomingSubscriptionItems.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const activeRecurring = recurringExpenses2.filter((r) => r.status === "active");
  const upcomingRecurringItems = [];
  let reservedRecurringBillsPaise = 0;
  for (const r of activeRecurring) {
    if (r.nextDueDate >= today && r.nextDueDate <= bounds.periodEnd) {
      reservedRecurringBillsPaise += r.amountPaise;
      upcomingRecurringItems.push({
        id: r.id,
        name: r.title,
        amountPaise: r.amountPaise,
        dueDate: r.nextDueDate,
        category: r.category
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
  const distinctDays = new Set(
    inCurrentPeriod.filter((e) => e.expenseType === "variable").map((e) => e.expenseDate)
  ).size;
  const hasEnoughHistoryForPrediction = inCurrentPeriod.length >= 2 || bounds.elapsedDays >= 2;
  const avgDailyVariablePaise = Math.round(variableExpensesPaise / bounds.elapsedDays);
  const projectedMonthEndPaise = totalExpensesPaise + avgDailyVariablePaise * bounds.futureDays + reservedRecurringBillsPaise + upcomingSubscriptionsInPeriodPaise;
  const projectedOverspendingPaise = monthlyBudgetPaise > 0 && projectedMonthEndPaise > monthlyBudgetPaise ? projectedMonthEndPaise - monthlyBudgetPaise : 0;
  const recommendedDailyToStayInBudgetPaise = bounds.futureDays > 0 ? Math.max(0, Math.round(safeToSpendPaise / bounds.futureDays)) : Math.max(0, safeToSpendPaise);
  const hasIncome = budget?.monthlyIncomePaise !== null && budget?.monthlyIncomePaise !== void 0;
  const hasPocket = budget?.pocketMoneyPaise !== null && budget?.pocketMoneyPaise !== void 0;
  const totalIncomeOrPocketPaise = hasIncome || hasPocket ? (budget?.monthlyIncomePaise ?? 0) + (budget?.pocketMoneyPaise ?? 0) : null;
  const estimatedSavingsPaise = totalIncomeOrPocketPaise !== null ? totalIncomeOrPocketPaise - projectedMonthEndPaise : monthlyBudgetPaise > 0 ? monthlyBudgetPaise - projectedMonthEndPaise : null;
  const percentBudgetUsed = monthlyBudgetPaise > 0 ? Math.round(totalExpensesPaise / monthlyBudgetPaise * 1e3) / 10 : 0;
  const health = getBudgetHealthFromPercent(percentBudgetUsed, monthlyBudgetPaise);
  const allCats = /* @__PURE__ */ new Set([
    ...catSpend.keys(),
    ...categoryBudgets2.map((cb) => cb.category)
  ]);
  const cbMap = new Map(categoryBudgets2.map((cb) => [cb.category, cb]));
  const categoryBreakdown = Array.from(allCats).map((category) => {
    const spentPaise = catSpend.get(category) ?? 0;
    const cb = cbMap.get(category);
    const budgetPaise = cb ? cb.amountPaise : null;
    const remainingPaise = budgetPaise !== null ? budgetPaise - spentPaise : null;
    const percentUsed = budgetPaise !== null && budgetPaise > 0 ? Math.round(spentPaise / budgetPaise * 1e3) / 10 : null;
    const status = budgetPaise !== null && budgetPaise > 0 ? getBudgetHealthFromPercent(percentUsed ?? 0, budgetPaise).level : "healthy";
    return {
      category,
      spentPaise,
      budgetPaise,
      remainingPaise,
      percentUsed,
      status,
      color: getExpenseCategoryColor(category, customCategoryColors)
    };
  }).sort((a, b) => b.spentPaise - a.spentPaise || (b.budgetPaise ?? 0) - (a.budgetPaise ?? 0));
  const paymentBreakdown = Array.from(paymentMap.entries()).map(([paymentMethod, v]) => ({ paymentMethod, ...v })).sort((a, b) => b.amountPaise - a.amountPaise);
  const dailySeries = [];
  for (let offset = 13; offset >= 0; offset--) {
    const d = addDaysToDateOnly(today, -offset);
    const { month, day } = parseDateOnly(d);
    const label = `${day}/${month}`;
    dailySeries.push({
      date: d,
      label,
      amountPaise: dailyMap.get(d) ?? 0,
      isToday: d === today
    });
  }
  const largestExpenses = [...inCurrentPeriod].sort((a, b) => b.amountPaise - a.amountPaise).slice(0, 5);
  const warnings = [];
  if (monthlyBudgetPaise <= 0) {
    warnings.push({
      level: "info",
      title: "Set your monthly budget",
      detail: "Configure a monthly budget in Budget Planner to unlock Safe-to-Spend limits and Telegram alerts."
    });
  } else {
    if (percentBudgetUsed > 100) {
      warnings.push({
        level: "critical",
        title: `Over budget (${percentBudgetUsed}%)`,
        detail: `You have exceeded your monthly budget by ${formatCurrencyFromPaise(totalExpensesPaise - monthlyBudgetPaise, currency)}.`
      });
    } else if (percentBudgetUsed >= 90) {
      warnings.push({
        level: "critical",
        title: `High risk: ${percentBudgetUsed}% of budget used`,
        detail: `Only ${formatCurrencyFromPaise(Math.max(0, remainingBudgetPaise), currency)} remains in your budget period.`
      });
    } else if (percentBudgetUsed >= 80) {
      warnings.push({
        level: "warning",
        title: `Budget warning: ${percentBudgetUsed}% used`,
        detail: "Review discretionary purchases before making more payments this period."
      });
    } else if (percentBudgetUsed >= 70) {
      warnings.push({
        level: "caution",
        title: `Caution: ${percentBudgetUsed}% of monthly budget used`,
        detail: `Safe daily spending limit is ${formatCurrencyFromPaise(safeDailyLimitPaise, currency)}/day.`
      });
    }
    if (shortfallPaise > 0) {
      warnings.push({
        level: "critical",
        title: `Upcoming payment shortfall: ${formatCurrencyFromPaise(shortfallPaise, currency)}`,
        detail: `Remaining budget (${formatCurrencyFromPaise(Math.max(0, remainingBudgetPaise), currency)}) cannot fully cover ${formatCurrencyFromPaise(totalReservedPaise, currency)} in reserved upcoming bills.`
      });
    }
    if (hasEnoughHistoryForPrediction && projectedOverspendingPaise > 0 && distinctDays >= 1) {
      warnings.push({
        level: "warning",
        title: `Estimated overspending: ${formatCurrencyFromPaise(projectedOverspendingPaise, currency)}`,
        detail: `At your current variable pace (${formatCurrencyFromPaise(avgDailyVariablePaise, currency)}/day), month-end spending is estimated at ${formatCurrencyFromPaise(projectedMonthEndPaise, currency)}.`
      });
    }
    for (const c of categoryBreakdown) {
      if (c.percentUsed !== null && c.percentUsed >= 85) {
        warnings.push({
          level: c.percentUsed > 100 ? "critical" : "warning",
          title: `${c.category}: ${c.percentUsed}% of limit used`,
          detail: c.percentUsed > 100 ? `Exceeded category limit by ${formatCurrencyFromPaise(Math.abs(c.remainingPaise ?? 0), currency)}.` : `Only ${formatCurrencyFromPaise(Math.max(0, c.remainingPaise ?? 0), currency)} left in ${c.category}.`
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
    warnings
  };
}
function checkPurchaseAffordability(params) {
  const { item, pricePaise, summary } = params;
  const currency = summary.currency;
  const category = params.category || null;
  const safeAvailable = summary.safeToSpendPaise;
  const remainingAfter = safeAvailable - pricePaise;
  const recommendedMax = Math.max(0, safeAvailable);
  const catInfo = category ? summary.categoryBreakdown.find((c) => c.category.toLowerCase() === category.toLowerCase()) : void 0;
  const categoryBudgetPaise = catInfo?.budgetPaise ?? null;
  const categorySpentPaise = catInfo?.spentPaise ?? null;
  const categoryRemainingAfterPaise = categoryBudgetPaise !== null && categorySpentPaise !== null ? categoryBudgetPaise - (categorySpentPaise + pricePaise) : null;
  const exceedsCategory = categoryRemainingAfterPaise !== null && categoryRemainingAfterPaise < 0;
  if (summary.monthlyBudgetPaise <= 0) {
    return {
      item: item || "Purchase",
      pricePaise,
      category,
      status: "YELLOW",
      headline: "Set a Monthly Budget First",
      explanation: "No monthly budget is configured yet. Set a budget in Budget Planner for accurate affordability checks.",
      remainingBudgetPaise: summary.remainingBudgetPaise,
      reservedPaymentsPaise: summary.totalReservedPaise,
      safeAvailablePaise: safeAvailable,
      remainingAfterPurchasePaise: remainingAfter,
      shortfallPaise: 0,
      recommendedMaxPaise: 0,
      categoryBudgetPaise,
      categorySpentPaise,
      categoryRemainingAfterPaise
    };
  }
  if (pricePaise > safeAvailable || exceedsCategory) {
    const shortfall = Math.max(0, pricePaise - safeAvailable);
    const reasonParts = [];
    if (shortfall > 0) {
      reasonParts.push(
        `This purchase may leave you ${formatCurrencyFromPaise(shortfall, currency)} short for your upcoming reserved payments.`
      );
    }
    if (exceedsCategory && category) {
      reasonParts.push(
        `It also exceeds your ${category} category limit by ${formatCurrencyFromPaise(Math.abs(categoryRemainingAfterPaise), currency)}.`
      );
    }
    return {
      item: item || "Purchase",
      pricePaise,
      category,
      status: "RED",
      headline: "Purchase Not Recommended",
      explanation: reasonParts.join(" "),
      remainingBudgetPaise: summary.remainingBudgetPaise,
      reservedPaymentsPaise: summary.totalReservedPaise,
      safeAvailablePaise: safeAvailable,
      remainingAfterPurchasePaise: remainingAfter,
      shortfallPaise: shortfall,
      recommendedMaxPaise: recommendedMax,
      categoryBudgetPaise,
      categorySpentPaise,
      categoryRemainingAfterPaise
    };
  }
  const leavesTightBuffer = pricePaise > safeAvailable * 0.6 || remainingAfter < Math.min(5e4, Math.round(summary.monthlyBudgetPaise * 0.1));
  if (leavesTightBuffer) {
    return {
      item: item || "Purchase",
      pricePaise,
      category,
      status: "YELLOW",
      headline: "Proceed With Caution",
      explanation: `Fits your safe balance, but leaves only ${formatCurrencyFromPaise(remainingAfter, currency)} for the remaining ${summary.remainingDaysInclusive} day(s) of this budget period.`,
      remainingBudgetPaise: summary.remainingBudgetPaise,
      reservedPaymentsPaise: summary.totalReservedPaise,
      safeAvailablePaise: safeAvailable,
      remainingAfterPurchasePaise: remainingAfter,
      shortfallPaise: 0,
      recommendedMaxPaise: recommendedMax,
      categoryBudgetPaise,
      categorySpentPaise,
      categoryRemainingAfterPaise
    };
  }
  return {
    item: item || "Purchase",
    pricePaise,
    category,
    status: "GREEN",
    headline: "Affordable Within Your Budget",
    explanation: `You will still have ${formatCurrencyFromPaise(remainingAfter, currency)} safely available after reserving upcoming payments.`,
    remainingBudgetPaise: summary.remainingBudgetPaise,
    reservedPaymentsPaise: summary.totalReservedPaise,
    safeAvailablePaise: safeAvailable,
    remainingAfterPurchasePaise: remainingAfter,
    shortfallPaise: 0,
    recommendedMaxPaise: recommendedMax,
    categoryBudgetPaise,
    categorySpentPaise,
    categoryRemainingAfterPaise
  };
}
var KEYWORD_CATEGORY_MAP = [
  {
    category: "Food & Dining",
    keywords: [
      "food",
      "lunch",
      "dinner",
      "breakfast",
      "pizza",
      "burger",
      "tea",
      "chai",
      "coffee",
      "cafe",
      "restaurant",
      "snack",
      "snacks",
      "swiggy",
      "zomato",
      "biryani",
      "meal",
      "tiffin",
      "dosa",
      "samosa",
      "maggi",
      "noodles",
      "cake",
      "icecream",
      "dessert",
      "canteen",
      "mess",
      "bakery",
      "juice",
      "milkshake",
      "dining",
      "momos",
      "paneer"
    ]
  },
  {
    category: "Fuel",
    keywords: ["petrol", "diesel", "cng", "fuel", "gas", "hpcl", "bpcl", "indian oil"]
  },
  {
    category: "Transportation",
    keywords: [
      "transport",
      "transportation",
      "auto",
      "rickshaw",
      "bus",
      "metro",
      "train",
      "cab",
      "taxi",
      "uber",
      "ola",
      "rapido",
      "parking",
      "toll",
      "commute",
      "fare"
    ]
  },
  {
    category: "Shopping",
    keywords: [
      "shopping",
      "amazon",
      "flipkart",
      "myntra",
      "meesho",
      "clothes",
      "shirt",
      "tshirt",
      "t-shirt",
      "jeans",
      "shoes",
      "shoe",
      "sneakers",
      "bag",
      "watch",
      "jacket",
      "headphones",
      "earbuds",
      "electronics",
      "gift",
      "accessories",
      "mall",
      "ajio"
    ]
  },
  {
    category: "Groceries",
    keywords: [
      "grocery",
      "groceries",
      "milk",
      "vegetables",
      "veggies",
      "fruits",
      "bread",
      "eggs",
      "rice",
      "dal",
      "sugar",
      "oil",
      "blinkit",
      "zepto",
      "instamart",
      "bigbasket",
      "dmart",
      "kirana",
      "ration",
      "supermarket"
    ]
  },
  {
    category: "Education",
    keywords: [
      "education",
      "book",
      "books",
      "college",
      "school",
      "tuition",
      "fees",
      "fee",
      "course",
      "courses",
      "udemy",
      "coursera",
      "exam",
      "stationery",
      "notebook",
      "pen",
      "library",
      "printout",
      "xerox",
      "photocopy",
      "coaching",
      "seminar"
    ]
  },
  {
    category: "Entertainment",
    keywords: [
      "movie",
      "movies",
      "cinema",
      "pvr",
      "inox",
      "bookmyshow",
      "game",
      "gaming",
      "concert",
      "party",
      "club",
      "bowling",
      "outing",
      "fun",
      "entertainment",
      "show",
      "ticket"
    ]
  },
  {
    category: "Mobile Recharge",
    keywords: ["recharge", "jio", "airtel", "vi", "bsnl", "mobile", "broadband", "wifi", "internet", "data pack"]
  },
  {
    category: "Healthcare",
    keywords: [
      "health",
      "healthcare",
      "doctor",
      "hospital",
      "clinic",
      "medicine",
      "medicines",
      "pharmacy",
      "medical",
      "checkup",
      "tablet",
      "lab",
      "test",
      "dental",
      "chemist"
    ]
  },
  {
    category: "Rent",
    keywords: ["rent", "hostel", "pg", "flat", "room", "deposit", "maintenance"]
  },
  {
    category: "Electricity",
    keywords: ["electricity", "electric", "power bill", "light bill", "water bill", "utility", "utilities"]
  },
  {
    category: "Travel",
    keywords: ["travel", "flight", "hotel", "trip", "vacation", "holiday", "irctc", "makemytrip", "redbus", "booking"]
  },
  {
    category: "Personal Care",
    keywords: ["haircut", "salon", "barber", "gym", "skincare", "cosmetics", "soap", "shampoo", "laundry", "grooming"]
  },
  {
    category: "Subscriptions",
    keywords: ["netflix", "spotify", "prime", "hotstar", "youtube premium", "chatgpt", "canva", "subscription", "icloud"]
  },
  {
    category: "Business",
    keywords: ["business", "domain", "hosting", "client", "office", "ads", "software", "saas", "freelance"]
  }
];
var PAYMENT_KEYWORDS = [
  { method: "UPI", pattern: /\b(upi|gpay|phonepe|paytm|bhim)\b/i },
  { method: "Cash", pattern: /\b(cash|notes)\b/i },
  { method: "Credit Card", pattern: /\b(credit\s*card|cc)\b/i },
  { method: "Debit Card", pattern: /\b(debit\s*card|dc|card)\b/i },
  { method: "Net Banking", pattern: /\b(net\s*banking|neft|imps|bank)\b/i },
  { method: "Wallet", pattern: /\b(wallet)\b/i }
];
function detectExpenseCategory(text2) {
  const lower = text2.toLowerCase();
  for (const entry of KEYWORD_CATEGORY_MAP) {
    for (const kw of entry.keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`\\b${escaped}\\b`, "i");
      if (re.test(lower)) return entry.category;
    }
  }
  return null;
}
function detectPaymentMethod(text2) {
  for (const p of PAYMENT_KEYWORDS) {
    if (p.pattern.test(text2)) return p.method;
  }
  return "UPI";
}
function titleCase(str) {
  return str.trim().split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" ");
}
function parseQuickExpenseText(rawInput, options) {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 160) {
    return { matched: false, confidence: "low", amountPaise: null, title: "", category: null, paymentMethod: "UPI", expenseDate: null };
  }
  const startAmtMatch = trimmed.match(/^(?:₹|rs\.?|inr)?\s*(\d{1,7}(?:,\d{2,3})*(?:\.\d{1,2})?)\s+(.+)$/i);
  let amountStr = "";
  let rest = "";
  if (startAmtMatch) {
    amountStr = startAmtMatch[1].replace(/,/g, "");
    rest = startAmtMatch[2].trim();
  } else if (options?.explicitAddCommand) {
    const anyAmtMatch = trimmed.match(/^(.*?)\s+(?:₹|rs\.?|inr)?\s*(\d{1,7}(?:,\d{2,3})*(?:\.\d{1,2})?)(?:\s+(.*))?$/i);
    if (anyAmtMatch) {
      amountStr = anyAmtMatch[2].replace(/,/g, "");
      rest = `${anyAmtMatch[1] || ""} ${anyAmtMatch[3] || ""}`.trim();
    }
  }
  if (!amountStr || !rest) {
    return { matched: false, confidence: "low", amountPaise: null, title: "", category: null, paymentMethod: "UPI", expenseDate: null };
  }
  const amountNum = Number(amountStr);
  if (!Number.isFinite(amountNum) || amountNum < 1 || amountNum > 1e7) {
    return { matched: false, confidence: "low", amountPaise: null, title: "", category: null, paymentMethod: "UPI", expenseDate: null };
  }
  if (!options?.explicitAddCommand && !/^(?:₹|rs\.?|inr)/i.test(trimmed)) {
    const wordCount = rest.split(/\s+/).length;
    const categoryHit = detectExpenseCategory(rest);
    if (wordCount > 5 || !categoryHit && amountNum >= 1900 && amountNum <= 2100) {
      return { matched: false, confidence: "low", amountPaise: null, title: "", category: null, paymentMethod: "UPI", expenseDate: null };
    }
    if (!categoryHit && wordCount > 2) {
      return { matched: false, confidence: "low", amountPaise: null, title: "", category: null, paymentMethod: "UPI", expenseDate: null };
    }
  }
  const paymentMethod = detectPaymentMethod(rest);
  let cleanedRest = rest;
  for (const p of PAYMENT_KEYWORDS) {
    cleanedRest = cleanedRest.replace(p.pattern, " ");
  }
  cleanedRest = cleanedRest.replace(/\b(spent|paid|for|on|at|by|today|yesterday)\b/gi, " ").replace(/\s+/g, " ").trim();
  const category = detectExpenseCategory(rest);
  let titleTokens = cleanedRest.split(/\s+/).filter(Boolean);
  if (titleTokens.length >= 2) {
    const firstIsCatOnly = ["food", "shopping", "transport", "transportation", "travel", "health", "healthcare", "education", "entertainment", "other", "others", "groceries", "grocery", "fuel", "rent", "business"].includes(titleTokens[0].toLowerCase());
    if (firstIsCatOnly) {
      titleTokens = titleTokens.slice(1);
    }
  }
  const title = titleCase(titleTokens.join(" ") || cleanedRest || rest).slice(0, 80);
  return {
    matched: true,
    confidence: category ? "high" : "medium",
    amountPaise: Math.round(amountNum * 100),
    title: title || "Expense",
    category,
    paymentMethod,
    expenseDate: /\byesterday\b/i.test(rest) ? "YESTERDAY" : null
  };
}
function buildSampleExpensesData(timezone = DEFAULT_TIMEZONE) {
  const today = getTodayInTimezone(timezone);
  const bounds = getBudgetPeriodBounds(1, timezone);
  const safeDay = (offsetFromToday) => {
    const candidate = addDaysToDateOnly(today, offsetFromToday);
    if (candidate < bounds.periodStart) return bounds.periodStart;
    if (candidate > today) return today;
    return candidate;
  };
  return [
    {
      title: "Monthly Groceries",
      amountPaise: 24e4,
      // ₹2,400
      category: "Groceries",
      paymentMethod: "UPI",
      expenseDate: safeDay(-6),
      expenseTime: "18:20",
      expenseType: "variable",
      merchantName: "DMart",
      notes: "Rice, dal, vegetables, and essentials (demo)"
    },
    {
      title: "Room Electricity Bill",
      amountPaise: 12e4,
      // ₹1,200
      category: "Electricity",
      paymentMethod: "Net Banking",
      expenseDate: safeDay(-5),
      expenseTime: "11:10",
      expenseType: "fixed",
      merchantName: "Torrent Power",
      notes: "Monthly power bill (demo)"
    },
    {
      title: "Petrol Refill",
      amountPaise: 85e3,
      // ₹850
      category: "Fuel",
      paymentMethod: "UPI",
      expenseDate: safeDay(-4),
      expenseTime: "09:45",
      expenseType: "variable",
      merchantName: "HP Petrol Pump",
      notes: "Full tank commute refill (demo)"
    },
    {
      title: "College Reference Books",
      amountPaise: 95e3,
      // ₹950
      category: "Education",
      paymentMethod: "Debit Card",
      expenseDate: safeDay(-3),
      expenseTime: "14:30",
      expenseType: "variable",
      merchantName: "Crossword",
      notes: "Algorithms & DBMS notes (demo)"
    },
    {
      title: "Team Lunch & Coffee",
      amountPaise: 65e3,
      // ₹650
      category: "Food & Dining",
      paymentMethod: "UPI",
      expenseDate: safeDay(-2),
      expenseTime: "13:15",
      expenseType: "variable",
      merchantName: "Cafe Coffee Day",
      notes: "Hackathon planning lunch (demo)"
    },
    {
      title: "Casual T-Shirt",
      amountPaise: 7e4,
      // ₹700
      category: "Shopping",
      paymentMethod: "Credit Card",
      expenseDate: safeDay(-1),
      expenseTime: "19:40",
      expenseType: "variable",
      merchantName: "Flipkart",
      notes: "Online apparel order (demo)"
    },
    {
      title: "Mobile Recharge",
      amountPaise: 29900,
      // ₹299
      category: "Mobile Recharge",
      paymentMethod: "UPI",
      expenseDate: safeDay(-1),
      expenseTime: "08:50",
      expenseType: "fixed",
      merchantName: "Jio Prepaid",
      notes: "28-day unlimited 5G pack (demo)"
    },
    {
      title: "Auto Commute & Snacks",
      amountPaise: 25100,
      // ₹251
      category: "Transportation",
      paymentMethod: "Cash",
      expenseDate: today,
      expenseTime: "10:05",
      expenseType: "variable",
      merchantName: "Local Auto",
      notes: "Campus travel (demo)"
    },
    {
      title: "Evening Tea & Pizza",
      amountPaise: 2e4,
      // ₹200
      category: "Food & Dining",
      paymentMethod: "UPI",
      expenseDate: today,
      expenseTime: "17:15",
      expenseType: "variable",
      merchantName: "Local Bistro",
      notes: "Evening snack (demo)"
    }
  ];
}

// src/server/expense-engine.ts
function escapeCsvCell(val) {
  const s = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}
function getCurrentTimeInTimezone(timezone = DEFAULT_TIMEZONE, now = /* @__PURE__ */ new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(now);
    const h = parts.find((p) => p.type === "hour")?.value ?? "12";
    const m = parts.find((p) => p.type === "minute")?.value ?? "00";
    return `${h}:${m}`;
  } catch {
    return now.toISOString().slice(11, 16);
  }
}
function getDayOfWeekInTimezone(timezone = DEFAULT_TIMEZONE, now = /* @__PURE__ */ new Date()) {
  const today = getTodayInTimezone(timezone, now);
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
function isWithinQuietHours(currentHHmm, startHHmm, endHHmm) {
  if (!startHHmm || !endHHmm) return false;
  if (!/^\d{2}:\d{2}$/.test(startHHmm) || !/^\d{2}:\d{2}$/.test(endHHmm)) return false;
  if (startHHmm === endHHmm) return false;
  if (startHHmm < endHHmm) {
    return currentHHmm >= startHHmm && currentHHmm < endHHmm;
  }
  return currentHHmm >= startHHmm || currentHHmm < endHHmm;
}
function mapExpenseRow(r) {
  return {
    id: r.id,
    userId: r.userId,
    title: r.title,
    amountPaise: r.amountPaise,
    currency: r.currency,
    category: r.category,
    paymentMethod: r.paymentMethod,
    merchantName: r.merchantName,
    expenseDate: r.expenseDate,
    expenseTime: r.expenseTime,
    notes: r.notes,
    expenseType: r.expenseType,
    source: r.source,
    subscriptionId: r.subscriptionId,
    renewalOccurrenceId: r.renewalOccurrenceId,
    recurringExpenseId: r.recurringExpenseId,
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString()
  };
}
function mapRecurringRow(r) {
  return {
    id: r.id,
    userId: r.userId,
    title: r.title,
    amountPaise: r.amountPaise,
    category: r.category,
    paymentMethod: r.paymentMethod,
    frequency: r.frequency,
    nextDueDate: r.nextDueDate,
    status: r.status === "paused" ? "paused" : "active",
    notes: r.notes,
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString()
  };
}
function mapBudgetRow(r) {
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
    warningThresholds: Array.isArray(r.warningThresholds) && r.warningThresholds.length ? r.warningThresholds : DEFAULT_WARNING_THRESHOLDS,
    largeExpenseThresholdPaise: r.largeExpenseThresholdPaise,
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString()
  };
}
function mapPrefsRow(userId, timezone, r) {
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
      dailyReportTime: "21:00",
      weeklyReportEnabled: false,
      weeklyReportDay: 0,
      weeklyReportTime: "20:00",
      monthlyReportEnabled: false,
      monthlyReportTime: "21:00",
      quietHoursStart: null,
      quietHoursEnd: null,
      timezone,
      pendingTestReportAt: null,
      lastDailyReportDate: null,
      lastWeeklyReportDate: null,
      lastMonthlyReportDate: null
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
    lastMonthlyReportDate: r.lastMonthlyReportDate
  };
}
async function fetchUserExpenseContext(userId) {
  const [userRow] = await db.select().from(users).where(eq2(users.id, userId)).limit(1);
  if (!userRow) throw new Error("User not found.");
  const [expRows, recRows, subRows, budgetRows, cbRows, customCatRows, prefRows] = await Promise.all([
    db.select().from(expenses).where(eq2(expenses.userId, userId)).orderBy(desc(expenses.expenseDate), desc(expenses.expenseTime), desc(expenses.id)),
    db.select().from(recurringExpenses).where(eq2(recurringExpenses.userId, userId)).orderBy(asc(recurringExpenses.nextDueDate), asc(recurringExpenses.id)),
    db.select().from(subscriptions).where(eq2(subscriptions.userId, userId)).orderBy(asc(subscriptions.nextRenewalDate)),
    db.select().from(budgets).where(eq2(budgets.userId, userId)).limit(1),
    db.select().from(categoryBudgets).where(eq2(categoryBudgets.userId, userId)).orderBy(asc(categoryBudgets.category)),
    db.select().from(customExpenseCategories).where(eq2(customExpenseCategories.userId, userId)).orderBy(asc(customExpenseCategories.categoryName)),
    db.select().from(expenseNotificationPrefs).where(eq2(expenseNotificationPrefs.userId, userId)).limit(1)
  ]);
  const mappedExpenses = expRows.map(mapExpenseRow);
  const mappedRecurring = recRows.map(mapRecurringRow);
  const mappedSubs = subRows.map((s) => ({
    id: s.id,
    userId: s.userId,
    subscriptionName: s.subscriptionName,
    websiteUrl: s.websiteUrl,
    logoUrl: s.logoUrl,
    amountPaise: s.amountPaise,
    currency: s.currency,
    billingCycle: s.billingCycle === "yearly" ? "yearly" : "monthly",
    category: s.category,
    nextRenewalDate: s.nextRenewalDate,
    originalBillingDay: s.originalBillingDay,
    status: s.status === "paused" ? "paused" : "active",
    paymentMethod: s.paymentMethod ?? null,
    autoRenewal: s.autoRenewal,
    notes: s.notes,
    remindersEnabled: s.remindersEnabled,
    reminderPreferences: s.reminderPreferences,
    isDemo: s.isDemo,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString()
  }));
  const budget = budgetRows[0] ? mapBudgetRow(budgetRows[0]) : null;
  const mappedCb = cbRows.map((c) => ({
    id: c.id,
    userId: c.userId,
    category: c.category,
    amountPaise: c.amountPaise,
    alertThresholds: Array.isArray(c.alertThresholds) ? c.alertThresholds : [70, 80, 90, 100],
    isDemo: c.isDemo
  }));
  const mappedCustomCats = customCatRows.map((c) => ({
    id: c.id,
    userId: c.userId,
    categoryName: c.categoryName,
    color: c.color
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
    timezone: prefs.timezone || userRow.timezone || DEFAULT_TIMEZONE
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
    summary
  };
}
async function getOrCreateExpensePrefs(userId, timezone = DEFAULT_TIMEZONE) {
  const [existing] = await db.select().from(expenseNotificationPrefs).where(eq2(expenseNotificationPrefs.userId, userId)).limit(1);
  if (existing) return mapPrefsRow(userId, timezone, existing);
  const [inserted] = await db.insert(expenseNotificationPrefs).values({ userId, timezone }).onConflictDoNothing().returning();
  if (inserted) return mapPrefsRow(userId, timezone, inserted);
  const [retry] = await db.select().from(expenseNotificationPrefs).where(eq2(expenseNotificationPrefs.userId, userId)).limit(1);
  return mapPrefsRow(userId, timezone, retry);
}
async function recordSubscriptionRenewalAsExpense(params) {
  const occurrenceId = `${params.subscriptionId}:${params.previousRenewalDate}`;
  const validPaymentMethods = [
    "Cash",
    "UPI",
    "Credit Card",
    "Debit Card",
    "Net Banking",
    "Wallet",
    "Other"
  ];
  const pm = validPaymentMethods.includes(params.paymentMethod) ? params.paymentMethod : "UPI";
  try {
    const [inserted] = await db.insert(expenses).values({
      userId: params.userId,
      title: `${params.subscriptionName} Renewal`,
      amountPaise: params.amountPaise,
      currency: params.currency || "INR",
      category: "Subscriptions",
      paymentMethod: pm,
      merchantName: params.subscriptionName,
      expenseDate: params.paymentDate,
      expenseTime: getCurrentTimeInTimezone(DEFAULT_TIMEZONE),
      notes: `Recorded automatically from subscription renewal (${params.previousRenewalDate})`,
      expenseType: "subscription",
      source: "subscription_renewal",
      subscriptionId: params.subscriptionId,
      renewalOccurrenceId: occurrenceId,
      isDemo: Boolean(params.isDemo)
    }).onConflictDoNothing().returning({ id: expenses.id });
    if (!inserted) {
      return { created: false };
    }
    void evaluateAndSendBudgetAlerts(params.userId, {
      triggerCategory: "Subscriptions",
      isDemo: Boolean(params.isDemo)
    });
    return { created: true, expenseId: inserted.id };
  } catch (err) {
    console.error("recordSubscriptionRenewalAsExpense error:", err);
    return { created: false };
  }
}
async function evaluateAndSendBudgetAlerts(userId, options) {
  try {
    const ctx = await fetchUserExpenseContext(userId);
    const { user, budget, summary, prefs } = ctx;
    if (!user.telegramConnected || !user.telegramNotificationsEnabled) {
      return { alertsSent: 0, alertsSkipped: 1, error: "Telegram is disconnected or paused." };
    }
    const [conn] = await db.select().from(telegramConnections).where(and(eq2(telegramConnections.userId, userId), eq2(telegramConnections.connectionStatus, "connected"))).limit(1);
    if (!conn) {
      return { alertsSent: 0, alertsSkipped: 1, error: "No active Telegram chat link found." };
    }
    const currentTime = getCurrentTimeInTimezone(prefs.timezone || user.timezone || DEFAULT_TIMEZONE);
    if (!options?.forceSendTest && isWithinQuietHours(currentTime, prefs.quietHoursStart, prefs.quietHoursEnd)) {
      return { alertsSent: 0, alertsSkipped: 1 };
    }
    const cur = summary.currency;
    const firstName = user.fullName.split(" ")[0] || "there";
    const dispatchAlert = async (payload) => {
      if (!options?.forceSendTest) {
        const [existing] = await db.select({ id: expenseAlertHistory.id }).from(expenseAlertHistory).where(eq2(expenseAlertHistory.uniqueAlertKey, payload.uniqueAlertKey)).limit(1);
        if (existing) return { sent: false };
      }
      const sendRes = await sendTelegramMessage({
        chatId: conn.telegramChatId,
        text: payload.message,
        inlineKeyboard: payload.inlineButtons ?? [
          [
            { text: "View Expenses", callback_data: "exp:list:0" },
            { text: "Check Budget", callback_data: "bud:view" }
          ]
        ]
      });
      await db.insert(expenseAlertHistory).values({
        userId,
        alertType: payload.alertType,
        budgetPeriod: summary.periodKey,
        category: payload.category ?? null,
        threshold: payload.threshold ?? null,
        uniqueAlertKey: payload.uniqueAlertKey,
        message: payload.message,
        deliveryStatus: sendRes.ok ? "sent" : "failed",
        errorMessage: sendRes.error ?? null,
        isDemo: Boolean(options?.isDemo || options?.forceSendTest)
      }).onConflictDoNothing();
      return { sent: sendRes.ok, error: sendRes.error };
    };
    if (options?.forceSendTest) {
      const msg = [
        "\u26A0\uFE0F Monthly Budget Warning (Test Alert)",
        "",
        `Hello ${firstName}!`,
        "",
        summary.monthlyBudgetPaise > 0 ? `You have used ${summary.percentBudgetUsed}% of your monthly budget.` : "Your Telegram budget alert channel is active and working.",
        `\u{1F4B0} Budget: ${formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur)}`,
        `\u{1F4B8} Spent: ${formatCurrencyFromPaise(summary.totalExpensesPaise, cur)}`,
        `\u{1F4B5} Remaining: ${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}`,
        `\u{1F504} Upcoming Payments: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
        `${summary.safeToSpendPaise < 0 ? "\u{1F6A8} Expected Shortfall" : "\u{1F7E2} Safe to Spend"}: ${formatCurrencyFromPaise(Math.abs(summary.safeToSpendPaise), cur)}`
      ].join("\n");
      const r = await dispatchAlert({
        alertType: "test",
        uniqueAlertKey: `test:${userId}:${Date.now()}`,
        message: msg
      });
      return { alertsSent: r.sent ? 1 : 0, alertsSkipped: r.sent ? 0 : 1, lastMessage: msg, error: r.error };
    }
    if (!budget || budget.monthlyBudgetPaise <= 0) {
      return { alertsSent: 0, alertsSkipped: 0 };
    }
    let alertsSent = 0;
    let alertsSkipped = 0;
    let lastMessage;
    if (prefs.monthlyBudgetAlerts) {
      const thresholds = [...budget.warningThresholds].filter((t) => t > 0).sort((a, b) => a - b);
      const pct = summary.percentBudgetUsed;
      let highestCrossed = null;
      if (pct > 100) {
        highestCrossed = 101;
      } else {
        for (const t of thresholds) {
          if (pct >= t) highestCrossed = t;
        }
      }
      if (highestCrossed !== null) {
        const heading = highestCrossed === 101 ? "\u{1F6A8} Monthly Budget Exceeded!" : highestCrossed >= 100 ? "\u{1F6A8} Monthly Budget Reached (100%)" : highestCrossed >= 90 ? `\u{1F6A8} High Risk: ${pct}% of Budget Used` : highestCrossed >= 80 ? "\u26A0\uFE0F Monthly Budget Warning" : highestCrossed >= 70 ? "\u26A1 Budget Caution Alert" : "\u2139\uFE0F Budget Milestone Reached";
        const shortfallLine = summary.shortfallPaise > 0 ? `\u{1F6A8} Expected Shortfall: ${formatCurrencyFromPaise(summary.shortfallPaise, cur)}` : `\u{1F7E2} Actually Safe to Spend: ${formatCurrencyFromPaise(summary.safeToSpendPaise, cur)}`;
        const msg = [
          heading,
          "",
          `Hello ${firstName}!`,
          "",
          `You have used ${pct}% of your monthly budget.`,
          "",
          `\u{1F4B0} Budget: ${formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur)}`,
          `\u{1F4B8} Spent: ${formatCurrencyFromPaise(summary.totalExpensesPaise, cur)}`,
          `\u{1F4B5} Remaining: ${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}`,
          `\u{1F504} Upcoming Payments: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
          "",
          shortfallLine,
          "",
          "Please review your spending before making additional purchases."
        ].join("\n");
        const key = `monthly:${userId}:${summary.periodKey}:${highestCrossed}`;
        const r = await dispatchAlert({
          alertType: "monthly_budget",
          threshold: highestCrossed,
          uniqueAlertKey: key,
          message: msg
        });
        if (r.sent) {
          alertsSent += 1;
          lastMessage = msg;
        } else {
          alertsSkipped += 1;
        }
      }
    }
    if (prefs.shortfallAlerts && summary.shortfallPaise > 0 && summary.totalReservedPaise > 0) {
      const bucket = Math.floor(summary.shortfallPaise / 1e4);
      const msg = [
        "\u{1F6A8} Upcoming Payment Shortfall Alert",
        "",
        `Hello ${firstName}!`,
        "",
        `Remaining Budget: ${formatCurrencyFromPaise(Math.max(0, summary.remainingBudgetPaise), cur)}`,
        `Reserved Upcoming Bills: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
        `Expected Shortfall: ${formatCurrencyFromPaise(summary.shortfallPaise, cur)}`,
        "",
        "Pause non-essential expenses or review upcoming renewals before the due dates."
      ].join("\n");
      const r = await dispatchAlert({
        alertType: "shortfall",
        uniqueAlertKey: `shortfall:${userId}:${summary.periodKey}:${bucket}`,
        message: msg,
        inlineButtons: [
          [
            { text: "Upcoming Payments", callback_data: "cmd:upcoming" },
            { text: "Check Balance", callback_data: "bud:balance" }
          ]
        ]
      });
      if (r.sent) {
        alertsSent += 1;
        lastMessage = msg;
      }
    }
    if (prefs.categoryAlerts && options?.triggerCategory) {
      const cb = ctx.categoryBudgets.find(
        (c) => c.category.toLowerCase() === options.triggerCategory.toLowerCase()
      );
      const catStats = summary.categoryBreakdown.find(
        (c) => c.category.toLowerCase() === options.triggerCategory.toLowerCase()
      );
      if (cb && catStats && catStats.percentUsed !== null) {
        const thresholds = [...cb.alertThresholds].filter((t) => t > 0).sort((a, b) => a - b);
        let highestCat = null;
        if (catStats.percentUsed > 100) {
          highestCat = 101;
        } else {
          for (const t of thresholds) {
            if (catStats.percentUsed >= t) highestCat = t;
          }
        }
        if (highestCat !== null) {
          const msg = [
            highestCat > 100 ? `\u{1F6A8} ${cb.category} Budget Exceeded!` : `\u26A0\uFE0F ${cb.category} Budget Alert`,
            "",
            `You have used ${catStats.percentUsed}% of your ${cb.category} budget.`,
            `Spent: ${formatCurrencyFromPaise(catStats.spentPaise, cur)} / ${formatCurrencyFromPaise(cb.amountPaise, cur)}`,
            catStats.remainingPaise !== null && catStats.remainingPaise >= 0 ? `Remaining: ${formatCurrencyFromPaise(catStats.remainingPaise, cur)}` : `Exceeded by: ${formatCurrencyFromPaise(Math.abs(catStats.remainingPaise ?? 0), cur)}`
          ].join("\n");
          const r = await dispatchAlert({
            alertType: "category_budget",
            category: cb.category,
            threshold: highestCat,
            uniqueAlertKey: `cat:${userId}:${summary.periodKey}:${cb.category}:${highestCat}`,
            message: msg
          });
          if (r.sent) {
            alertsSent += 1;
            lastMessage = msg;
          }
        }
      }
    }
    if (prefs.predictiveAlerts && summary.hasEnoughHistoryForPrediction && summary.projectedOverspendingPaise > 0 && summary.futureDays > 0) {
      const today = getTodayInTimezone(prefs.timezone || user.timezone || DEFAULT_TIMEZONE);
      const msg = [
        "\u{1F6A8} Overspending Predicted! (Estimate)",
        "",
        `Monthly Budget: ${formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur)}`,
        `Expected Month-End Spending: ${formatCurrencyFromPaise(summary.projectedMonthEndPaise, cur)}`,
        `Expected Overspending: ${formatCurrencyFromPaise(summary.projectedOverspendingPaise, cur)}`,
        "",
        `Reduce variable spending to approximately ${formatCurrencyFromPaise(summary.recommendedDailyToStayInBudgetPaise, cur)} per day over the next ${summary.futureDays} day(s) to stay within budget.`
      ].join("\n");
      const r = await dispatchAlert({
        alertType: "prediction",
        uniqueAlertKey: `predict:${userId}:${summary.periodKey}:${today}`,
        message: msg,
        inlineButtons: [
          [
            { text: "View Analytics", callback_data: "exp:analytics" },
            { text: "View Budget", callback_data: "bud:view" }
          ]
        ]
      });
      if (r.sent) {
        alertsSent += 1;
        lastMessage = msg;
      }
    }
    return { alertsSent, alertsSkipped, lastMessage };
  } catch (err) {
    console.error("evaluateAndSendBudgetAlerts error:", err);
    return { alertsSent: 0, alertsSkipped: 0, error: err instanceof Error ? err.message : "Alert check failed" };
  }
}
async function createExpenseRecord(params) {
  const [userRow] = await db.select().from(users).where(eq2(users.id, params.userId)).limit(1);
  const tz = userRow?.timezone || DEFAULT_TIMEZONE;
  const currency = userRow?.preferredCurrency || "INR";
  let recurringExpenseId = null;
  if (params.recurringFrequency) {
    const nextDue = advanceRecurringExpenseDate(params.expenseDate, params.recurringFrequency);
    const [rec] = await db.insert(recurringExpenses).values({
      userId: params.userId,
      title: params.title,
      amountPaise: params.amountPaise,
      category: params.category,
      paymentMethod: params.paymentMethod,
      frequency: params.recurringFrequency,
      nextDueDate: nextDue,
      status: "active",
      notes: params.notes ?? null,
      isDemo: Boolean(params.isDemo)
    }).returning({ id: recurringExpenses.id });
    recurringExpenseId = rec?.id ?? null;
  }
  const [created] = await db.insert(expenses).values({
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
    expenseType: params.expenseType ?? (params.category === "Subscriptions" ? "subscription" : params.recurringFrequency ? "fixed" : "variable"),
    source: params.source ?? "web",
    recurringExpenseId,
    isDemo: Boolean(params.isDemo)
  }).returning();
  const alertResult = await evaluateAndSendBudgetAlerts(params.userId, {
    triggerCategory: params.category,
    isDemo: Boolean(params.isDemo)
  });
  const ctx = await fetchUserExpenseContext(params.userId);
  return {
    expense: mapExpenseRow(created),
    summary: ctx.summary,
    alertResult: { alertsSent: alertResult.alertsSent }
  };
}
async function generateExpensesCsv(params) {
  const ctx = await fetchUserExpenseContext(params.userId);
  const tz = ctx.prefs.timezone || ctx.user.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);
  const week = getCurrentWeekRange(tz);
  const bounds = getBudgetPeriodBounds(ctx.budget?.budgetResetDay ?? 1, tz);
  let from = "";
  let to = today;
  let label = params.period;
  if (params.period === "today") {
    from = today;
    to = today;
  } else if (params.period === "week") {
    from = week.start;
    to = week.end;
  } else if (params.period === "month") {
    from = bounds.periodStart;
    to = bounds.periodEnd;
  } else if (params.period === "year") {
    const year = today.slice(0, 4);
    from = `${year}-01-01`;
    to = `${year}-12-31`;
  } else {
    from = params.startDate || "2000-01-01";
    to = params.endDate || "2100-12-31";
    label = `${from}_to_${to}`;
  }
  const filtered = ctx.expenses.filter((e) => e.expenseDate >= from && e.expenseDate <= to);
  const headers = [
    "Date",
    "Time",
    "Title",
    "Category",
    "Amount (INR)",
    "Currency",
    "Payment Method",
    "Type",
    "Merchant",
    "Source",
    "Notes"
  ];
  const lines = [headers.map(escapeCsvCell).join(",")];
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
        e.merchantName || "",
        e.source,
        e.notes || ""
      ].map(escapeCsvCell).join(",")
    );
  }
  return {
    csv: lines.join("\n"),
    filename: `yaadrakho-expenses-${label}.csv`,
    count: filtered.length,
    totalPaise
  };
}
function buildDailyReportText(ctx) {
  const { summary, expenses: allExpenses, prefs, user } = ctx;
  const tz = prefs.timezone || user.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);
  const cur = summary.currency;
  const todayItems = allExpenses.filter((e) => e.expenseDate === today);
  const lines = todayItems.slice(0, 12).map(
    (e) => `\u2022 ${e.title} (${e.category}) \u2014 ${formatCurrencyFromPaise(e.amountPaise, cur)}`
  );
  const dailyAllowance = summary.customDailyLimitPaise ?? summary.safeDailyLimitPaise;
  const overAllowance = summary.todaySpendingPaise > dailyAllowance ? summary.todaySpendingPaise - dailyAllowance : 0;
  return [
    `\u{1F4C5} Today's Expense Report (${formatReadableShortDate(today)})`,
    "",
    ...lines.length ? lines : ["No expenses recorded today."],
    "",
    "\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501",
    `\u{1F4B8} Total Spent Today: ${formatCurrencyFromPaise(summary.todaySpendingPaise, cur)}`,
    `\u{1F3AF} Daily Allowance: ${formatCurrencyFromPaise(dailyAllowance, cur)}`,
    overAllowance > 0 ? `\u26A0\uFE0F Above Allowance: ${formatCurrencyFromPaise(overAllowance, cur)}` : `\u{1F7E2} Under Allowance by: ${formatCurrencyFromPaise(Math.max(0, dailyAllowance - summary.todaySpendingPaise), cur)}`,
    `\u{1F4B5} Remaining Monthly Budget: ${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}`,
    `\u{1F504} Upcoming Payments: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
    `\u{1F7E2} Safe to Spend: ${formatCurrencyFromPaise(summary.safeToSpendPaise, cur)}`
  ].join("\n");
}
function buildWeeklyReportText(ctx) {
  const { summary, expenses: allExpenses, prefs, user } = ctx;
  const tz = prefs.timezone || user.timezone || DEFAULT_TIMEZONE;
  const cur = summary.currency;
  const week = getCurrentWeekRange(tz);
  const weekItems = allExpenses.filter((e) => e.expenseDate >= week.start && e.expenseDate <= week.end);
  const catMap = /* @__PURE__ */ new Map();
  let largest = null;
  for (const e of weekItems) {
    catMap.set(e.category, (catMap.get(e.category) ?? 0) + e.amountPaise);
    if (!largest || e.amountPaise > largest.amountPaise) largest = e;
  }
  const topCat = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1])[0];
  const diff = summary.weeklySpendingPaise - summary.previousWeeklySpendingPaise;
  const trendLabel = diff > 0 ? `\u2191 ${formatCurrencyFromPaise(diff, cur)} higher than last week` : diff < 0 ? `\u2193 ${formatCurrencyFromPaise(Math.abs(diff), cur)} lower than last week` : "Same as last week";
  return [
    `\u{1F4C6} Weekly Expense Report (${formatReadableShortDate(week.start)} \u2013 ${formatReadableShortDate(week.end)})`,
    "",
    `\u{1F4B8} This Week: ${formatCurrencyFromPaise(summary.weeklySpendingPaise, cur)} (${weekItems.length} txn)`,
    `\u{1F4CA} Last Week: ${formatCurrencyFromPaise(summary.previousWeeklySpendingPaise, cur)}`,
    `\u{1F4C8} Trend: ${trendLabel}`,
    topCat ? `\u{1F3C6} Top Category: ${topCat[0]} (${formatCurrencyFromPaise(topCat[1], cur)})` : "\u{1F3C6} Top Category: None yet",
    largest ? `\u{1F4B8} Largest Expense: ${largest.title} (${formatCurrencyFromPaise(largest.amountPaise, cur)})` : "\u{1F4B8} Largest Expense: None",
    `\u{1F504} Upcoming Reserved Bills: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`
  ].join("\n");
}
function buildMonthlyReportText(ctx) {
  const { summary } = ctx;
  const cur = summary.currency;
  const catLines = summary.categoryBreakdown.filter((c) => c.spentPaise > 0).slice(0, 8).map((c) => {
    const limitStr = c.budgetPaise ? ` / ${formatCurrencyFromPaise(c.budgetPaise, cur)} (${c.percentUsed}%)` : "";
    return `\u2022 ${c.category}: ${formatCurrencyFromPaise(c.spentPaise, cur)}${limitStr}`;
  });
  const overspent = summary.monthlyBudgetPaise > 0 && summary.totalExpensesPaise > summary.monthlyBudgetPaise ? summary.totalExpensesPaise - summary.monthlyBudgetPaise : 0;
  const subSpent = summary.categoryBreakdown.find((c) => c.category === "Subscriptions")?.spentPaise ?? 0;
  return [
    `\u{1F4CA} Monthly Financial Report (${formatReadableShortDate(summary.periodStart)} \u2013 ${formatReadableShortDate(summary.periodEnd)})`,
    "",
    `\u{1F4B0} Monthly Budget: ${formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur)}`,
    `\u{1F4B8} Total Expenses: ${formatCurrencyFromPaise(summary.totalExpensesPaise, cur)}`,
    `\u{1F504} Subscription Payments Paid: ${formatCurrencyFromPaise(subSpent, cur)}`,
    `\u{1F4B5} Remaining Budget: ${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}`,
    `\u{1F504} Upcoming Reserved Payments: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
    `${summary.safeToSpendPaise < 0 ? "\u{1F6A8} Expected Shortfall" : "\u{1F7E2} Safe to Spend"}: ${formatCurrencyFromPaise(Math.abs(summary.safeToSpendPaise), cur)}`,
    ...summary.estimatedSavingsPaise !== null ? [`\u{1F3E6} Estimated Savings (forecast): ${formatCurrencyFromPaise(summary.estimatedSavingsPaise, cur)}`] : [],
    ...overspent > 0 ? [`\u{1F6A8} Overspending Amount: ${formatCurrencyFromPaise(overspent, cur)}`] : [],
    `\u{1F4C8} Budget Used: ${summary.percentBudgetUsed}%`,
    `\u{1F4C5} Previous Period Spent: ${formatCurrencyFromPaise(summary.previousPeriodExpensesPaise, cur)}`,
    "",
    "Category Breakdown:",
    ...catLines.length ? catLines : ["\u2022 No expenses recorded this period."]
  ].join("\n");
}
async function setupExpenseHackathonDemo(userId, includeUpcomingSubs = true) {
  const [userRow] = await db.select().from(users).where(eq2(users.id, userId)).limit(1);
  if (!userRow) throw new Error("User not found.");
  const tz = userRow.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);
  const bounds = getBudgetPeriodBounds(1, tz);
  await db.delete(expenses).where(and(eq2(expenses.userId, userId), eq2(expenses.isDemo, true)));
  await db.delete(categoryBudgets).where(and(eq2(categoryBudgets.userId, userId), eq2(categoryBudgets.isDemo, true)));
  await db.delete(expenseAlertHistory).where(and(eq2(expenseAlertHistory.userId, userId), eq2(expenseAlertHistory.isDemo, true)));
  await db.insert(budgets).values({
    userId,
    monthlyBudgetPaise: 1e6,
    // ₹10,000
    monthlyIncomePaise: 15e5,
    // ₹15,000 optional sample
    pocketMoneyPaise: null,
    savingsGoalPaise: 3e5,
    // ₹3,000
    dailySpendingLimitPaise: 5e4,
    // ₹500
    currency: "INR",
    budgetResetDay: 1,
    timezone: tz,
    warningThresholds: [50, 70, 80, 90, 100],
    largeExpenseThresholdPaise: 2e5,
    // ₹2,000
    isDemo: true
  }).onConflictDoUpdate({
    target: budgets.userId,
    set: {
      monthlyBudgetPaise: 1e6,
      dailySpendingLimitPaise: 5e4,
      budgetResetDay: 1,
      largeExpenseThresholdPaise: 2e5,
      isDemo: true,
      updatedAt: /* @__PURE__ */ new Date()
    }
  });
  const catLimits = [
    { category: "Food & Dining", amountPaise: 25e4 },
    { category: "Groceries", amountPaise: 3e5 },
    { category: "Shopping", amountPaise: 15e4 },
    { category: "Fuel", amountPaise: 12e4 },
    { category: "Subscriptions", amountPaise: 22e4 }
  ];
  for (const cl of catLimits) {
    await db.insert(categoryBudgets).values({
      userId,
      category: cl.category,
      amountPaise: cl.amountPaise,
      alertThresholds: [70, 80, 90, 100],
      isDemo: true
    }).onConflictDoUpdate({
      target: [categoryBudgets.userId, categoryBudgets.category],
      set: { amountPaise: cl.amountPaise, isDemo: true, updatedAt: /* @__PURE__ */ new Date() }
    });
  }
  const sampleExp = buildSampleExpensesData(tz);
  await db.insert(expenses).values(
    sampleExp.map((e) => ({
      userId,
      title: e.title,
      amountPaise: e.amountPaise,
      currency: "INR",
      category: e.category,
      paymentMethod: e.paymentMethod,
      merchantName: e.merchantName,
      expenseDate: e.expenseDate,
      expenseTime: e.expenseTime,
      notes: e.notes,
      expenseType: e.expenseType,
      source: "demo",
      isDemo: true
    }))
  );
  if (includeUpcomingSubs) {
    const dueDate = addDaysToDateOnly(today, 2) <= bounds.periodEnd ? addDaysToDateOnly(today, 2) : bounds.periodEnd;
    const existingDemoExpSubs = await db.select().from(subscriptions).where(and(eq2(subscriptions.userId, userId), eq2(subscriptions.isDemo, true)));
    const hasExactDemoBundle = existingDemoExpSubs.some((s) => s.notes?.includes("[expense-demo]"));
    if (!hasExactDemoBundle) {
      await db.insert(subscriptions).values([
        {
          userId,
          subscriptionName: "Demo Cloud Plan",
          amountPaise: 12e4,
          // ₹1,200
          currency: "INR",
          billingCycle: "monthly",
          category: "Cloud Storage",
          nextRenewalDate: dueDate,
          originalBillingDay: Number(dueDate.slice(8, 10)),
          status: "active",
          paymentMethod: "UPI",
          autoRenewal: true,
          notes: "[expense-demo] Sample upcoming subscription (\u20B92,000 total bundle)",
          remindersEnabled: false,
          reminderPreferences: {
            presetDays: [7],
            customDays: [],
            customDateTimes: [],
            notificationTime: "09:00",
            timezone: tz,
            useCustomTime: false
          },
          isDemo: true
        },
        {
          userId,
          subscriptionName: "Demo Streaming Pack",
          amountPaise: 8e4,
          // ₹800
          currency: "INR",
          billingCycle: "monthly",
          category: "Entertainment",
          nextRenewalDate: dueDate,
          originalBillingDay: Number(dueDate.slice(8, 10)),
          status: "active",
          paymentMethod: "UPI",
          autoRenewal: true,
          notes: "[expense-demo] Sample upcoming subscription (\u20B92,000 total bundle)",
          remindersEnabled: false,
          reminderPreferences: {
            presetDays: [7],
            customDays: [],
            customDateTimes: [],
            notificationTime: "09:00",
            timezone: tz,
            useCustomTime: false
          },
          isDemo: true
        }
      ]);
    }
  }
  const ctx = await fetchUserExpenseContext(userId);
  return ctx.summary;
}
async function resetExpenseDemoData(userId) {
  await db.delete(expenses).where(and(eq2(expenses.userId, userId), eq2(expenses.isDemo, true)));
  await db.delete(recurringExpenses).where(and(eq2(recurringExpenses.userId, userId), eq2(recurringExpenses.isDemo, true)));
  await db.delete(categoryBudgets).where(and(eq2(categoryBudgets.userId, userId), eq2(categoryBudgets.isDemo, true)));
  await db.delete(expenseAlertHistory).where(and(eq2(expenseAlertHistory.userId, userId), eq2(expenseAlertHistory.isDemo, true)));
  await db.delete(budgets).where(and(eq2(budgets.userId, userId), eq2(budgets.isDemo, true)));
  const userSubs = await db.select({ id: subscriptions.id, notes: subscriptions.notes }).from(subscriptions).where(and(eq2(subscriptions.userId, userId), eq2(subscriptions.isDemo, true)));
  for (const s of userSubs) {
    if (s.notes?.includes("[expense-demo]")) {
      await db.delete(subscriptions).where(eq2(subscriptions.id, s.id));
    }
  }
}
var isProcessingReports = false;
async function processScheduledExpenseReports() {
  if (isProcessingReports) return;
  isProcessingReports = true;
  try {
    const allPrefs = await db.select().from(expenseNotificationPrefs);
    if (allPrefs.length === 0) return;
    const now = /* @__PURE__ */ new Date();
    for (const pref of allPrefs) {
      try {
        const tz = pref.timezone || DEFAULT_TIMEZONE;
        const today = getTodayInTimezone(tz, now);
        const currentHHmm = getCurrentTimeInTimezone(tz, now);
        const dow = getDayOfWeekInTimezone(tz, now);
        const wantsTest = pref.pendingTestReportAt && pref.pendingTestReportAt.getTime() <= now.getTime();
        const wantsDaily = pref.dailyReportEnabled && pref.lastDailyReportDate !== today && currentHHmm >= pref.dailyReportTime;
        const wantsWeekly = pref.weeklyReportEnabled && dow === pref.weeklyReportDay && pref.lastWeeklyReportDate !== today && currentHHmm >= pref.weeklyReportTime;
        const [budgetRow] = await db.select().from(budgets).where(eq2(budgets.userId, pref.userId)).limit(1);
        const bounds = getBudgetPeriodBounds(budgetRow?.budgetResetDay ?? 1, tz, now);
        const isLastDayOfPeriod = today === bounds.periodEnd;
        const wantsMonthly = pref.monthlyReportEnabled && isLastDayOfPeriod && pref.lastMonthlyReportDate !== today && currentHHmm >= pref.monthlyReportTime;
        if (!wantsTest && !wantsDaily && !wantsWeekly && !wantsMonthly) continue;
        const [conn] = await db.select().from(telegramConnections).where(and(eq2(telegramConnections.userId, pref.userId), eq2(telegramConnections.connectionStatus, "connected"))).limit(1);
        const [u] = await db.select().from(users).where(eq2(users.id, pref.userId)).limit(1);
        if (!conn || !u || !u.telegramNotificationsEnabled) {
          if (wantsTest) {
            await db.update(expenseNotificationPrefs).set({ pendingTestReportAt: null, updatedAt: /* @__PURE__ */ new Date() }).where(eq2(expenseNotificationPrefs.userId, pref.userId));
          }
          continue;
        }
        const ctx = await fetchUserExpenseContext(pref.userId);
        if (wantsTest) {
          const text2 = `\u{1F9EA} Scheduled 1-Minute Demo Report

${buildDailyReportText(ctx)}`;
          const res = await sendTelegramMessage({
            chatId: conn.telegramChatId,
            text: text2,
            inlineKeyboard: [[{ text: "Open Monthly Report", callback_data: "exp:monthly" }]]
          });
          await db.insert(expenseAlertHistory).values({
            userId: pref.userId,
            alertType: "test",
            budgetPeriod: ctx.summary.periodKey,
            uniqueAlertKey: `testrpt:${pref.userId}:${Date.now()}`,
            message: text2,
            deliveryStatus: res.ok ? "sent" : "failed",
            errorMessage: res.error ?? null,
            isDemo: true
          }).onConflictDoNothing();
          await db.update(expenseNotificationPrefs).set({ pendingTestReportAt: null, updatedAt: /* @__PURE__ */ new Date() }).where(eq2(expenseNotificationPrefs.userId, pref.userId));
        }
        if (wantsDaily) {
          const text2 = buildDailyReportText(ctx);
          const res = await sendTelegramMessage({ chatId: conn.telegramChatId, text: text2 });
          await db.insert(expenseAlertHistory).values({
            userId: pref.userId,
            alertType: "daily_report",
            budgetPeriod: ctx.summary.periodKey,
            uniqueAlertKey: `daily:${pref.userId}:${today}`,
            message: text2,
            deliveryStatus: res.ok ? "sent" : "failed",
            errorMessage: res.error ?? null
          }).onConflictDoNothing();
          await db.update(expenseNotificationPrefs).set({ lastDailyReportDate: today, updatedAt: /* @__PURE__ */ new Date() }).where(eq2(expenseNotificationPrefs.userId, pref.userId));
        }
        if (wantsWeekly) {
          const text2 = buildWeeklyReportText(ctx);
          const res = await sendTelegramMessage({ chatId: conn.telegramChatId, text: text2 });
          await db.insert(expenseAlertHistory).values({
            userId: pref.userId,
            alertType: "weekly_report",
            budgetPeriod: ctx.summary.periodKey,
            uniqueAlertKey: `weekly:${pref.userId}:${today}`,
            message: text2,
            deliveryStatus: res.ok ? "sent" : "failed",
            errorMessage: res.error ?? null
          }).onConflictDoNothing();
          await db.update(expenseNotificationPrefs).set({ lastWeeklyReportDate: today, updatedAt: /* @__PURE__ */ new Date() }).where(eq2(expenseNotificationPrefs.userId, pref.userId));
        }
        if (wantsMonthly) {
          const text2 = buildMonthlyReportText(ctx);
          const res = await sendTelegramMessage({ chatId: conn.telegramChatId, text: text2 });
          await db.insert(expenseAlertHistory).values({
            userId: pref.userId,
            alertType: "monthly_report",
            budgetPeriod: ctx.summary.periodKey,
            uniqueAlertKey: `monthlyrpt:${pref.userId}:${today}`,
            message: text2,
            deliveryStatus: res.ok ? "sent" : "failed",
            errorMessage: res.error ?? null
          }).onConflictDoNothing();
          await db.update(expenseNotificationPrefs).set({ lastMonthlyReportDate: today, updatedAt: /* @__PURE__ */ new Date() }).where(eq2(expenseNotificationPrefs.userId, pref.userId));
        }
      } catch (innerErr) {
        console.error("Scheduled expense report user error:", innerErr);
      }
    }
  } catch (err) {
    console.error("processScheduledExpenseReports error:", err);
  } finally {
    isProcessingReports = false;
  }
}

// src/server/telegram-expenses.ts
import { and as and2, desc as desc2, eq as eq3 } from "drizzle-orm";
var DB_SESSION_TTL_MS = 20 * 60 * 1e3;
var QUICK_CATEGORIES = [
  { label: "\u{1F354} Food", value: "Food & Dining" },
  { label: "\u{1F697} Transport", value: "Transportation" },
  { label: "\u{1F6CD} Shopping", value: "Shopping" },
  { label: "\u{1F4DA} Education", value: "Education" },
  { label: "\u{1F3AC} Movies", value: "Entertainment" },
  { label: "\u26FD Fuel", value: "Fuel" },
  { label: "\u{1F3E5} Health", value: "Healthcare" },
  { label: "\u{1F6D2} Groceries", value: "Groceries" },
  { label: "\u{1F4F1} Recharge", value: "Mobile Recharge" },
  { label: "\u{1F4E6} Other", value: "Other" }
];
var QUICK_PAYMENTS = ["Cash", "UPI", "Credit Card", "Debit Card", "Net Banking", "Wallet", "Other"];
async function claimTelegramUpdate(updateId) {
  if (updateId === void 0 || updateId === null) return true;
  const key = String(updateId);
  try {
    const inserted = await db.insert(telegramProcessedUpdates).values({ updateId: key, processingStatus: "processed" }).onConflictDoNothing().returning({ updateId: telegramProcessedUpdates.updateId });
    return inserted.length > 0;
  } catch {
    return true;
  }
}
async function getDbSession(chatId, userId) {
  const [row] = await db.select().from(telegramSessions).where(and2(eq3(telegramSessions.telegramChatId, chatId), eq3(telegramSessions.userId, userId))).limit(1);
  if (!row) return null;
  if (row.expiresAt.getTime() < Date.now()) {
    await db.delete(telegramSessions).where(eq3(telegramSessions.telegramChatId, chatId));
    return null;
  }
  return row;
}
async function saveDbSession(params) {
  const expiresAt = new Date(Date.now() + DB_SESSION_TTL_MS);
  await db.insert(telegramSessions).values({
    userId: params.userId,
    telegramChatId: params.chatId,
    sessionKind: params.sessionKind,
    currentStep: params.currentStep,
    temporaryData: params.temporaryData,
    expiresAt,
    updatedAt: /* @__PURE__ */ new Date()
  }).onConflictDoUpdate({
    target: telegramSessions.telegramChatId,
    set: {
      userId: params.userId,
      sessionKind: params.sessionKind,
      currentStep: params.currentStep,
      temporaryData: params.temporaryData,
      expiresAt,
      updatedAt: /* @__PURE__ */ new Date()
    }
  });
}
async function clearDbSession(chatId) {
  await db.delete(telegramSessions).where(eq3(telegramSessions.telegramChatId, chatId));
}
function parseRupeesPaise(raw) {
  const cleaned = raw.replace(/[₹$,\s]/g, "").replace(/^rs\.?/i, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const p = rupeesToPaise(cleaned);
  return p >= 100 && p <= 1e9 ? p : null;
}
function parseDateFlexible(raw) {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let y = 0, mo = 0, d = 0;
  if (m) {
    y = Number(m[1]);
    mo = Number(m[2]);
    d = Number(m[3]);
  } else {
    m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (!m) return null;
    d = Number(m[1]);
    mo = Number(m[2]);
    y = Number(m[3]);
  }
  if (y < 2020 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== mo || dt.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function buildUnifiedMenuKeyboard() {
  const cfg = getTelegramEnvConfig();
  const rows = [
    [{ text: "\u{1F4B8} Expense Tracker", callback_data: "nav:expenses" }],
    [{ text: "\u{1F504} Subscription Tracker", callback_data: "nav:subscriptions" }],
    [
      { text: "\u2699\uFE0F Settings", callback_data: "cmd:settings" },
      { text: "\u2753 Help", callback_data: "cmd:help" }
    ]
  ];
  if (cfg.appBaseUrl && isSafeHttpUrl(cfg.appBaseUrl)) {
    rows.push([{ text: "\u{1F310} Open Website", url: cfg.appBaseUrl }]);
  }
  return rows;
}
function buildExpenseMenuKeyboard() {
  return [
    [
      { text: "\u2795 Add Expense", callback_data: "exp:add" },
      { text: "\u{1F4CB} Expenses", callback_data: "exp:list:0" }
    ],
    [
      { text: "\u{1F4C5} Today", callback_data: "exp:today" },
      { text: "\u{1F4C6} This Month", callback_data: "exp:monthly" }
    ],
    [
      { text: "\u{1F4B0} Budget", callback_data: "bud:view" },
      { text: "\u{1F4B5} Balance", callback_data: "bud:balance" }
    ],
    [
      { text: "\u{1F4CA} Analytics", callback_data: "exp:analytics" },
      { text: "\u{1F6D2} Can I Buy?", callback_data: "buy:start" }
    ],
    [
      { text: "\u{1F514} Alerts", callback_data: "alrt:menu" },
      { text: "\u{1F4E5} Reports", callback_data: "rpt:menu" }
    ],
    [{ text: "\u{1F504} Switch to Subscriptions", callback_data: "nav:subscriptions" }],
    [{ text: "\u2B05\uFE0F Back to Main Menu", callback_data: "cmd:menu" }]
  ];
}
async function sendExpenseSectionMenu(chatId, user) {
  const ctx = await fetchUserExpenseContext(user.id);
  const { summary } = ctx;
  const cur = summary.currency;
  const statusEmoji = summary.safeToSpendPaise < 0 ? "\u{1F6A8}" : summary.percentBudgetUsed >= 80 ? "\u26A0\uFE0F" : "\u{1F7E2}";
  const text2 = [
    "\u{1F4B8} Expense Tracker",
    "\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500",
    `\u{1F4B0} Monthly Budget: ${summary.monthlyBudgetPaise > 0 ? formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur) : "Not set (/setbudget)"}`,
    `\u{1F4B8} Total Spent: ${formatCurrencyFromPaise(summary.totalExpensesPaise, cur)}${summary.monthlyBudgetPaise > 0 ? ` (${summary.percentBudgetUsed}%)` : ""}`,
    `\u{1F4B5} Remaining: ${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}`,
    `\u{1F504} Upcoming Reserved: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
    `${statusEmoji} ${summary.safeToSpendPaise < 0 ? "Shortfall" : "Safe to Spend"}: ${formatCurrencyFromPaise(Math.abs(summary.safeToSpendPaise), cur)}`,
    `\u{1F3AF} Safe Daily Limit: ${formatCurrencyFromPaise(summary.safeDailyLimitPaise, cur)}/day`,
    "",
    "Choose an Expense Tracker action:"
  ].join("\n");
  await sendTelegramMessage({
    chatId,
    text: text2,
    inlineKeyboard: buildExpenseMenuKeyboard()
  });
}
async function sendUnifiedWelcomeMenu(chatId, user) {
  const ctx = await fetchUserExpenseContext(user.id);
  const { summary } = ctx;
  const cur = summary.currency;
  const firstName = user.fullName.split(" ")[0] || "there";
  const activeSubs = ctx.subscriptions.filter((s) => s.status === "active");
  const sortedSubs = [...activeSubs].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
  const nextSub = sortedSubs[0] ?? null;
  const expStatusEmoji = summary.safeToSpendPaise < 0 ? "\u{1F6A8}" : summary.percentBudgetUsed >= 80 ? "\u26A0\uFE0F" : "\u{1F7E2}";
  const text2 = [
    `\u{1F44B} Welcome back, ${firstName}!`,
    "Choose a section to open its tools:",
    "",
    "\u{1F4B8} Expense Tracker",
    `\u2022 Budget: ${summary.monthlyBudgetPaise > 0 ? formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur) : "Not set"} \xB7 Spent: ${formatCurrencyFromPaise(summary.totalExpensesPaise, cur)}`,
    `\u2022 ${expStatusEmoji} ${summary.safeToSpendPaise < 0 ? "Shortfall" : "Safe to Spend"}: ${formatCurrencyFromPaise(Math.abs(summary.safeToSpendPaise), cur)}`,
    "",
    "\u{1F504} Subscription Tracker",
    `\u2022 Active Plans: ${activeSubs.length} \xB7 Upcoming (period): ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
    nextSub ? `\u2022 Next Renewal: ${nextSub.subscriptionName} (${formatReadableShortDate(nextSub.nextRenewalDate)})` : "\u2022 Next Renewal: None scheduled",
    "",
    "Select a tracker below:"
  ].join("\n");
  await sendTelegramMessage({
    chatId,
    text: text2,
    inlineKeyboard: buildUnifiedMenuKeyboard()
  });
}
async function promptExpenseWizardStep(chatId, user, step, draft) {
  const tz = user.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);
  const yesterday = addDaysToDateOnly(today, -1);
  if (step === "amount") {
    await sendTelegramMessage({
      chatId,
      text: "\u{1F4B0} Enter the expense amount in \u20B9 (e.g. 250 or 1299.50):",
      inlineKeyboard: [
        [
          { text: "\u20B9100", callback_data: "exp:amt:100" },
          { text: "\u20B9250", callback_data: "exp:amt:250" },
          { text: "\u20B9500", callback_data: "exp:amt:500" },
          { text: "\u20B91000", callback_data: "exp:amt:1000" }
        ],
        [
          { text: "\u274C Cancel", callback_data: "exp:cancel" },
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" }
        ]
      ]
    });
    return;
  }
  if (step === "category") {
    const kb = [];
    for (let i = 0; i < QUICK_CATEGORIES.length; i += 2) {
      kb.push([
        { text: QUICK_CATEGORIES[i].label, callback_data: `exp:cat:${i}` },
        ...QUICK_CATEGORIES[i + 1] ? [{ text: QUICK_CATEGORIES[i + 1].label, callback_data: `exp:cat:${i + 1}` }] : []
      ]);
    }
    kb.push([
      { text: "\u2B05 Back", callback_data: "exp:step:amount" },
      { text: "\u274C Cancel", callback_data: "exp:cancel" }
    ]);
    await sendTelegramMessage({
      chatId,
      text: `\u{1F4C2} Select a category for ${draft.amountPaise ? formatCurrencyFromPaise(Number(draft.amountPaise)) : "this expense"}:`,
      inlineKeyboard: kb
    });
    return;
  }
  if (step === "title") {
    await sendTelegramMessage({
      chatId,
      text: `\u{1F4DD} Enter the expense name (e.g. Pizza, Petrol, Coffee):`,
      inlineKeyboard: [
        [
          { text: "\u2B05 Back", callback_data: "exp:step:category" },
          { text: "\u274C Cancel", callback_data: "exp:cancel" }
        ]
      ]
    });
    return;
  }
  if (step === "payment") {
    await sendTelegramMessage({
      chatId,
      text: "\u{1F4B3} Select payment method:",
      inlineKeyboard: [
        [
          { text: "UPI", callback_data: "exp:pay:UPI" },
          { text: "Cash", callback_data: "exp:pay:Cash" },
          { text: "Credit Card", callback_data: "exp:pay:Credit Card" }
        ],
        [
          { text: "Debit Card", callback_data: "exp:pay:Debit Card" },
          { text: "Net Banking", callback_data: "exp:pay:Net Banking" },
          { text: "Other", callback_data: "exp:pay:Other" }
        ],
        [
          { text: "\u2B05 Back", callback_data: "exp:step:title" },
          { text: "\u274C Cancel", callback_data: "exp:cancel" }
        ]
      ]
    });
    return;
  }
  if (step === "date") {
    await sendTelegramMessage({
      chatId,
      text: "\u{1F4C5} Select expense date (or type YYYY-MM-DD):",
      inlineKeyboard: [
        [
          { text: "Today", callback_data: `exp:date:${today}` },
          { text: "Yesterday", callback_data: `exp:date:${yesterday}` }
        ],
        [
          { text: "\u2B05 Back", callback_data: "exp:step:payment" },
          { text: "\u274C Cancel", callback_data: "exp:cancel" }
        ]
      ]
    });
    return;
  }
  const ctx = await fetchUserExpenseContext(user.id);
  const amountPaise = Number(draft.amountPaise || 0);
  const largeThreshold = ctx.budget?.largeExpenseThresholdPaise ?? 2e5;
  const isLarge = ctx.prefs.largeExpenseAlerts && amountPaise >= largeThreshold;
  const pctOfBudget = ctx.summary.monthlyBudgetPaise > 0 ? (amountPaise / ctx.summary.monthlyBudgetPaise * 100).toFixed(1) : null;
  const remainingAfter = ctx.summary.remainingBudgetPaise - amountPaise;
  const lines = [
    isLarge ? "\u26A0\uFE0F Large Expense Detected \u2014 Please Confirm" : "Please confirm your expense:",
    "",
    `\u{1F4DD} Expense: ${String(draft.title || "Expense")}`,
    `\u{1F4B0} Amount: ${formatCurrencyFromPaise(amountPaise)}`,
    `\u{1F4C2} Category: ${String(draft.category || "Other")}`,
    `\u{1F4B3} Payment: ${String(draft.paymentMethod || "UPI")}`,
    `\u{1F4C5} Date: ${draft.expenseDate === today ? "Today" : draft.expenseDate === yesterday ? "Yesterday" : formatReadableShortDate(String(draft.expenseDate || today))}`
  ];
  if (isLarge && ctx.summary.monthlyBudgetPaise > 0) {
    lines.push("");
    if (pctOfBudget) lines.push(`This represents ${pctOfBudget}% of your monthly budget.`);
    lines.push(`Remaining Budget After Purchase: ${formatCurrencyFromPaise(remainingAfter)}`);
  }
  await sendTelegramMessage({
    chatId,
    text: lines.join("\n"),
    inlineKeyboard: [
      [
        { text: "\u2705 Confirm Expense", callback_data: "exp:save" },
        { text: "\u270F\uFE0F Edit Category", callback_data: "exp:step:category" }
      ],
      [
        { text: "\u270F\uFE0F Edit Amount", callback_data: "exp:step:amount" },
        { text: "\u274C Cancel", callback_data: "exp:cancel" }
      ]
    ]
  });
}
async function sendExpenseListPage(chatId, user, page) {
  const pageSize = 5;
  const allExp = await db.select().from(expenses).where(eq3(expenses.userId, user.id)).orderBy(desc2(expenses.expenseDate), desc2(expenses.id));
  if (allExp.length === 0) {
    await sendTelegramMessage({
      chatId,
      text: '\u{1F4CB} No expenses recorded yet.\nTap "\u2795 Add Expense" or send something like "250 pizza".',
      inlineKeyboard: [
        [{ text: "\u2795 Add Expense", callback_data: "exp:add" }],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return;
  }
  const totalPages = Math.max(1, Math.ceil(allExp.length / pageSize));
  const safePage = Math.max(0, Math.min(totalPages - 1, page));
  const slice = allExp.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const lines = slice.map(
    (e, i) => `${i + 1}. ${e.title} \u2014 ${formatCurrencyFromPaise(e.amountPaise, e.currency)} (${e.category} \xB7 ${formatReadableShortDate(e.expenseDate)})`
  );
  const numRow = slice.map((e, i) => ({
    text: `${i + 1}`,
    callback_data: `exp:view:${e.id}`
  }));
  const navRow = [];
  if (safePage > 0) navRow.push({ text: "\u2B05 Previous", callback_data: `exp:list:${safePage - 1}` });
  if (safePage + 1 < totalPages) navRow.push({ text: "Next \u27A1", callback_data: `exp:list:${safePage + 1}` });
  navRow.push({ text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" });
  navRow.push({ text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" });
  await sendTelegramMessage({
    chatId,
    text: [
      `\u{1F4CB} Recent Expenses (Page ${safePage + 1}/${totalPages})`,
      "",
      ...lines,
      "",
      "Tap a number to view, edit, or delete:"
    ].join("\n"),
    inlineKeyboard: [numRow, navRow]
  });
}
async function sendExpenseDetailCard(chatId, userId, expenseId) {
  const [e] = await db.select().from(expenses).where(and2(eq3(expenses.id, expenseId), eq3(expenses.userId, userId))).limit(1);
  if (!e) {
    await sendTelegramMessage({
      chatId,
      text: "Expense not found.",
      inlineKeyboard: [[{ text: "\u{1F4CB} Expenses", callback_data: "exp:list:0" }]]
    });
    return;
  }
  await sendTelegramMessage({
    chatId,
    text: [
      "\u{1F4B8} Expense Details",
      "",
      `Name: ${e.title}`,
      `Amount: ${formatCurrencyFromPaise(e.amountPaise, e.currency)}`,
      `Category: ${e.category}`,
      `Payment: ${e.paymentMethod}`,
      `Date: ${formatReadableDate(e.expenseDate)}`,
      `Source: ${e.source}`,
      ...e.notes ? [`Notes: ${e.notes}`] : []
    ].join("\n"),
    inlineKeyboard: [
      [
        { text: "\u270F\uFE0F Edit Amount", callback_data: `exp:ed:${e.id}:amount` },
        { text: "\u270F\uFE0F Edit Name", callback_data: `exp:ed:${e.id}:title` }
      ],
      [
        { text: "\u{1F4C2} Category", callback_data: `exp:ed:${e.id}:category` },
        { text: "\u{1F4B3} Payment", callback_data: `exp:ed:${e.id}:payment` }
      ],
      [
        { text: "\u{1F4C5} Edit Date", callback_data: `exp:ed:${e.id}:date` },
        { text: "\u{1F5D1} Delete", callback_data: `exp:delask:${e.id}` }
      ],
      [
        { text: "\u2B05 List", callback_data: "exp:list:0" },
        { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
        { text: "\u{1F3E0} Main", callback_data: "cmd:menu" }
      ]
    ]
  });
}
async function sendBalanceCard(chatId, user) {
  const ctx = await fetchUserExpenseContext(user.id);
  const { summary } = ctx;
  const cur = summary.currency;
  const reservedLines = [
    ...summary.upcomingSubscriptionItems.map((s) => `\u2022 ${s.name}: ${formatCurrencyFromPaise(s.amountPaise, cur)}`),
    ...summary.upcomingRecurringItems.map((r) => `\u2022 ${r.name}: ${formatCurrencyFromPaise(r.amountPaise, cur)}`)
  ];
  await sendTelegramMessage({
    chatId,
    text: [
      "\u{1F4B0} Financial Balance (Budget Estimate)",
      "",
      `Monthly Budget: ${formatCurrencyFromPaise(summary.monthlyBudgetPaise, cur)}`,
      `Total Expenses: ${formatCurrencyFromPaise(summary.totalExpensesPaise, cur)}`,
      `Remaining Budget: ${formatCurrencyFromPaise(summary.remainingBudgetPaise, cur)}`,
      "",
      "Reserved Unpaid Payments:",
      ...reservedLines.length ? reservedLines : ["\u2022 None due inside this budget period"],
      `Total Reserved: ${formatCurrencyFromPaise(summary.totalReservedPaise, cur)}`,
      "",
      `${summary.safeToSpendPaise < 0 ? "\u{1F6A8} Expected Shortfall" : "\u{1F7E2} Safe to Spend"}: ${formatCurrencyFromPaise(Math.abs(summary.safeToSpendPaise), cur)}`,
      `\u{1F4C5} Remaining Days (incl. today): ${summary.remainingDaysInclusive}`,
      `\u{1F3AF} Safe Daily Limit: ${formatCurrencyFromPaise(summary.safeDailyLimitPaise, cur)}/day`,
      "",
      "(Note: Budget estimate based on recorded entries, not your bank balance.)"
    ].join("\n"),
    inlineKeyboard: [
      [
        { text: "\u23F0 Upcoming", callback_data: "cmd:upcoming" },
        { text: "\u{1F6D2} Check Purchase", callback_data: "buy:start" }
      ],
      [
        { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
        { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
      ]
    ]
  });
}
async function sendAffordabilityCard(chatId, user, pricePaise, item) {
  const ctx = await fetchUserExpenseContext(user.id);
  const category = detectExpenseCategory(item);
  const res = checkPurchaseAffordability({ item, pricePaise, category, summary: ctx.summary });
  const cur = ctx.summary.currency;
  const badge = res.status === "GREEN" ? "\u{1F7E2}" : res.status === "YELLOW" ? "\u{1F7E1}" : "\u{1F6A8}";
  await saveDbSession({
    chatId,
    userId: user.id,
    sessionKind: "afford_add",
    currentStep: "confirm",
    temporaryData: {
      title: item,
      amountPaise: pricePaise,
      category: category || "Shopping",
      paymentMethod: "UPI",
      expenseDate: getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE)
    }
  });
  await sendTelegramMessage({
    chatId,
    text: [
      "\u{1F6D2} Purchase Affordability Check",
      "",
      `Item: ${res.item}`,
      `Price: ${formatCurrencyFromPaise(res.pricePaise, cur)}`,
      "",
      `\u{1F4B0} Remaining Budget: ${formatCurrencyFromPaise(res.remainingBudgetPaise, cur)}`,
      `\u{1F504} Reserved Payments: ${formatCurrencyFromPaise(res.reservedPaymentsPaise, cur)}`,
      `\u{1F7E2} Safe Available Amount: ${formatCurrencyFromPaise(res.safeAvailablePaise, cur)}`,
      "",
      `${badge} ${res.headline}`,
      res.explanation,
      "",
      `Recommended maximum amount: ${formatCurrencyFromPaise(res.recommendedMaxPaise, cur)}`
    ].join("\n"),
    inlineKeyboard: [
      [
        { text: "\u2705 Add as Expense", callback_data: "buy:confirm_add" },
        { text: "\u274C Cancel", callback_data: "exp:cancel" }
      ],
      [
        { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
        { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
      ]
    ]
  });
}
async function handleExpenseCallback(params) {
  const { chatId, user, callbackId, data } = params;
  const tz = user.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);
  if (data === "nav:expenses" || data === "exp:menu") {
    await clearDbSession(chatId);
    await answerCallbackQuery(callbackId);
    await sendExpenseSectionMenu(chatId, user);
    return true;
  }
  if (data === "exp:cancel") {
    await clearDbSession(chatId);
    await answerCallbackQuery(callbackId, "Cancelled");
    await sendExpenseSectionMenu(chatId, user);
    return true;
  }
  if (data === "exp:add") {
    await clearDbSession(chatId);
    await saveDbSession({ chatId, userId: user.id, sessionKind: "exp_add", currentStep: "amount", temporaryData: {} });
    await answerCallbackQuery(callbackId);
    await promptExpenseWizardStep(chatId, user, "amount", {});
    return true;
  }
  if (data.startsWith("exp:step:")) {
    const step = data.slice("exp:step:".length);
    const session = await getDbSession(chatId, user.id);
    if (!session || session.sessionKind !== "exp_add") {
      await answerCallbackQuery(callbackId, "Session expired.");
      return true;
    }
    await saveDbSession({
      chatId,
      userId: user.id,
      sessionKind: "exp_add",
      currentStep: step,
      temporaryData: session.temporaryData
    });
    await answerCallbackQuery(callbackId);
    await promptExpenseWizardStep(chatId, user, step, session.temporaryData);
    return true;
  }
  if (data.startsWith("exp:amt:")) {
    const rupees = Number(data.slice("exp:amt:".length));
    const session = await getDbSession(chatId, user.id);
    if (!session || session.sessionKind !== "exp_add") {
      await answerCallbackQuery(callbackId, "Session expired.");
      return true;
    }
    const nextDraft = { ...session.temporaryData, amountPaise: Math.round(rupees * 100) };
    await saveDbSession({ chatId, userId: user.id, sessionKind: "exp_add", currentStep: "category", temporaryData: nextDraft });
    await answerCallbackQuery(callbackId, `\u20B9${rupees}`);
    await promptExpenseWizardStep(chatId, user, "category", nextDraft);
    return true;
  }
  if (data.startsWith("exp:cat:")) {
    const idx = Number(data.slice("exp:cat:".length));
    const picked = QUICK_CATEGORIES[idx]?.value || "Other";
    const session = await getDbSession(chatId, user.id);
    if (!session) {
      await answerCallbackQuery(callbackId, "Session expired.");
      return true;
    }
    if (session.sessionKind === "exp_edit" && session.temporaryData.expenseId) {
      const expId = Number(session.temporaryData.expenseId);
      await db.update(expenses).set({ category: picked, updatedAt: /* @__PURE__ */ new Date() }).where(and2(eq3(expenses.id, expId), eq3(expenses.userId, user.id)));
      await clearDbSession(chatId);
      await answerCallbackQuery(callbackId, `Updated: ${picked}`);
      void evaluateAndSendBudgetAlerts(user.id, { triggerCategory: picked });
      await sendExpenseDetailCard(chatId, user.id, expId);
      return true;
    }
    const nextDraft = { ...session.temporaryData, category: picked };
    const nextStep = nextDraft.title ? "confirm" : "title";
    await saveDbSession({ chatId, userId: user.id, sessionKind: "exp_add", currentStep: nextStep, temporaryData: nextDraft });
    await answerCallbackQuery(callbackId, picked);
    await promptExpenseWizardStep(chatId, user, nextStep, nextDraft);
    return true;
  }
  if (data.startsWith("exp:pay:")) {
    const method = data.slice("exp:pay:".length);
    const session = await getDbSession(chatId, user.id);
    if (!session) {
      await answerCallbackQuery(callbackId, "Session expired.");
      return true;
    }
    if (session.sessionKind === "exp_edit" && session.temporaryData.expenseId) {
      const expId = Number(session.temporaryData.expenseId);
      await db.update(expenses).set({ paymentMethod: method, updatedAt: /* @__PURE__ */ new Date() }).where(and2(eq3(expenses.id, expId), eq3(expenses.userId, user.id)));
      await clearDbSession(chatId);
      await answerCallbackQuery(callbackId, `Updated: ${method}`);
      await sendExpenseDetailCard(chatId, user.id, expId);
      return true;
    }
    const nextDraft = { ...session.temporaryData, paymentMethod: method };
    await saveDbSession({ chatId, userId: user.id, sessionKind: "exp_add", currentStep: "date", temporaryData: nextDraft });
    await answerCallbackQuery(callbackId, method);
    await promptExpenseWizardStep(chatId, user, "date", nextDraft);
    return true;
  }
  if (data.startsWith("exp:date:")) {
    const dStr = parseDateFlexible(data.slice("exp:date:".length));
    const session = await getDbSession(chatId, user.id);
    if (!session || !dStr) {
      await answerCallbackQuery(callbackId, "Session expired or invalid date.");
      return true;
    }
    const nextDraft = { ...session.temporaryData, expenseDate: dStr };
    await saveDbSession({ chatId, userId: user.id, sessionKind: "exp_add", currentStep: "confirm", temporaryData: nextDraft });
    await answerCallbackQuery(callbackId, formatReadableShortDate(dStr));
    await promptExpenseWizardStep(chatId, user, "confirm", nextDraft);
    return true;
  }
  if (data === "exp:save" || data === "buy:confirm_add") {
    const session = await getDbSession(chatId, user.id);
    if (!session || !session.temporaryData.amountPaise) {
      await answerCallbackQuery(callbackId, "Session expired.");
      return true;
    }
    const d = session.temporaryData;
    await clearDbSession(chatId);
    await answerCallbackQuery(callbackId, "Saving expense...");
    const saved = await createExpenseRecord({
      userId: user.id,
      title: String(d.title || "Expense"),
      amountPaise: Number(d.amountPaise),
      category: String(d.category || "Other"),
      paymentMethod: d.paymentMethod || "UPI",
      expenseDate: String(d.expenseDate || today),
      source: "telegram"
    });
    const s = saved.summary;
    const cur = s.currency;
    await sendTelegramMessage({
      chatId,
      text: [
        "\u2705 Expense Added Successfully!",
        "",
        `\u{1F4DD} ${saved.expense.title} \u2014 ${formatCurrencyFromPaise(saved.expense.amountPaise, cur)}`,
        `\u{1F4C2} ${saved.expense.category} \xB7 ${saved.expense.paymentMethod}`,
        "",
        "\u{1F4CA} Updated Financial Summary",
        `\u{1F4B8} Monthly Expenses: ${formatCurrencyFromPaise(s.totalExpensesPaise, cur)}`,
        `\u{1F4B0} Monthly Budget: ${formatCurrencyFromPaise(s.monthlyBudgetPaise, cur)}`,
        `\u{1F4B5} Remaining Budget: ${formatCurrencyFromPaise(s.remainingBudgetPaise, cur)}`,
        `\u{1F504} Upcoming Payments: ${formatCurrencyFromPaise(s.totalReservedPaise, cur)}`,
        `${s.safeToSpendPaise < 0 ? "\u{1F6A8} Expected Shortfall" : "\u{1F7E2} Safe to Spend"}: ${formatCurrencyFromPaise(Math.abs(s.safeToSpendPaise), cur)}`,
        ...s.monthlyBudgetPaise > 0 ? [`
${s.percentBudgetUsed >= 80 ? "\u26A0\uFE0F" : "\u{1F4C8}"} You have used ${s.percentBudgetUsed}% of your monthly budget.`] : [],
        ...(() => {
          const cat = String(saved.expense.category || "").toLowerCase();
          if (cat.includes("health") || cat.includes("medical") || cat.includes("education")) return [];
          if (s.monthlyBudgetPaise > 0 && s.percentBudgetUsed > 100) return ['\n\u{1F480} "Bhai, bas kar! Budget se bahar ja raha hai."'];
          if (s.monthlyBudgetPaise > 0 && s.percentBudgetUsed >= 90) return ['\n\u{1F630} "Bas bhai bas! Wallet ko bhi aaram chahiye."'];
          if (cat.includes("food") || cat.includes("dining")) return ['\n\u{1F4B8} "Pet full, wallet thoda empty!"'];
          if (cat.includes("shop")) return ['\n\u{1F6CD}\uFE0F "Cart khali, wallet bhi!"'];
          return [];
        })()
      ].join("\n"),
      inlineKeyboard: [
        [
          { text: "\u2795 Add Another", callback_data: "exp:add" },
          { text: "\u{1F4CA} Dashboard", callback_data: "exp:monthly" }
        ],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (data.startsWith("exp:list:")) {
    await answerCallbackQuery(callbackId);
    const page = Number(data.slice("exp:list:".length)) || 0;
    await sendExpenseListPage(chatId, user, page);
    return true;
  }
  if (data.startsWith("exp:view:")) {
    await answerCallbackQuery(callbackId);
    await sendExpenseDetailCard(chatId, user.id, Number(data.slice("exp:view:".length)));
    return true;
  }
  if (data.startsWith("exp:ed:")) {
    const [, , idStr, field] = data.split(":");
    const expId = Number(idStr);
    await saveDbSession({
      chatId,
      userId: user.id,
      sessionKind: "exp_edit",
      currentStep: field,
      temporaryData: { expenseId: expId }
    });
    await answerCallbackQuery(callbackId);
    if (field === "category") {
      const kb = [];
      for (let i = 0; i < QUICK_CATEGORIES.length; i += 2) {
        kb.push([
          { text: QUICK_CATEGORIES[i].label, callback_data: `exp:cat:${i}` },
          ...QUICK_CATEGORIES[i + 1] ? [{ text: QUICK_CATEGORIES[i + 1].label, callback_data: `exp:cat:${i + 1}` }] : []
        ]);
      }
      kb.push([{ text: "\u274C Cancel", callback_data: "exp:cancel" }]);
      await sendTelegramMessage({ chatId, text: "\u{1F4C2} Pick the new category:", inlineKeyboard: kb });
    } else if (field === "payment") {
      await sendTelegramMessage({
        chatId,
        text: "\u{1F4B3} Pick the new payment method:",
        inlineKeyboard: [
          QUICK_PAYMENTS.slice(0, 3).map((m) => ({ text: m, callback_data: `exp:pay:${m}` })),
          QUICK_PAYMENTS.slice(3, 6).map((m) => ({ text: m, callback_data: `exp:pay:${m}` })),
          [{ text: "\u274C Cancel", callback_data: "exp:cancel" }]
        ]
      });
    } else {
      await sendTelegramMessage({
        chatId,
        text: field === "amount" ? "Enter the new amount in \u20B9 (or /cancel):" : field === "title" ? "Enter the new expense name (or /cancel):" : "Enter the new date (YYYY-MM-DD or DD-MM-YYYY):"
      });
    }
    return true;
  }
  if (data.startsWith("exp:delask:")) {
    const expId = Number(data.slice("exp:delask:".length));
    const [e] = await db.select().from(expenses).where(and2(eq3(expenses.id, expId), eq3(expenses.userId, user.id))).limit(1);
    if (!e) {
      await answerCallbackQuery(callbackId, "Not found.");
      return true;
    }
    await answerCallbackQuery(callbackId);
    await sendTelegramMessage({
      chatId,
      text: `Delete "${e.title}" (${formatCurrencyFromPaise(e.amountPaise, e.currency)})?`,
      inlineKeyboard: [
        [
          { text: "Yes, Delete", callback_data: `exp:delok:${e.id}` },
          { text: "Keep", callback_data: `exp:view:${e.id}` }
        ]
      ]
    });
    return true;
  }
  if (data.startsWith("exp:delok:")) {
    const expId = Number(data.slice("exp:delok:".length));
    const [deleted] = await db.delete(expenses).where(and2(eq3(expenses.id, expId), eq3(expenses.userId, user.id))).returning({ title: expenses.title });
    await answerCallbackQuery(callbackId, deleted ? "Deleted" : "Already deleted");
    await sendTelegramMessage({
      chatId,
      text: deleted ? `\u{1F5D1} Deleted "${deleted.title}". Budgets recalculated.` : "Expense already deleted.",
      inlineKeyboard: [
        [{ text: "\u{1F4CB} Expenses", callback_data: "exp:list:0" }],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (data === "exp:today") {
    await answerCallbackQuery(callbackId);
    const ctx = await fetchUserExpenseContext(user.id);
    await sendTelegramMessage({
      chatId,
      text: buildDailyReportText(ctx),
      inlineKeyboard: [
        [
          { text: "\u2795 Add Expense", callback_data: "exp:add" },
          { text: "\u{1F4CB} Recent", callback_data: "exp:list:0" }
        ],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (data === "exp:monthly" || data === "exp:analytics") {
    await answerCallbackQuery(callbackId);
    const ctx = await fetchUserExpenseContext(user.id);
    await sendTelegramMessage({
      chatId,
      text: buildMonthlyReportText(ctx),
      inlineKeyboard: [
        [
          { text: "\u{1F4C2} Categories", callback_data: "exp:cats" },
          { text: "\u{1F4E5} Download CSV", callback_data: "rpt:csv:month" }
        ],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (data === "exp:cats") {
    await answerCallbackQuery(callbackId);
    await executeExpenseCommand(chatId, user, "expcategory", "");
    return true;
  }
  if (data === "bud:view") {
    await answerCallbackQuery(callbackId);
    await executeExpenseCommand(chatId, user, "budget", "");
    return true;
  }
  if (data === "bud:balance") {
    await answerCallbackQuery(callbackId);
    await sendBalanceCard(chatId, user);
    return true;
  }
  if (data.startsWith("bud:confirm:")) {
    const newPaise = Number(data.slice("bud:confirm:".length));
    if (!Number.isFinite(newPaise) || newPaise < 100) {
      await answerCallbackQuery(callbackId, "Invalid budget.");
      return true;
    }
    await db.insert(budgets).values({ userId: user.id, monthlyBudgetPaise: newPaise, currency: user.preferredCurrency || "INR", timezone: tz }).onConflictDoUpdate({
      target: budgets.userId,
      set: { monthlyBudgetPaise: newPaise, updatedAt: /* @__PURE__ */ new Date() }
    });
    await answerCallbackQuery(callbackId, "Budget updated!");
    await sendBalanceCard(chatId, user);
    return true;
  }
  if (data === "buy:start") {
    await answerCallbackQuery(callbackId);
    await sendTelegramMessage({
      chatId,
      text: "\u{1F6D2} Check if you can afford something before buying!\n\nType:\n/canibuy 2500 headphones\nor\n/canibuy 1000 shoes",
      inlineKeyboard: [
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (data === "rpt:menu") {
    await answerCallbackQuery(callbackId);
    await sendTelegramMessage({
      chatId,
      text: "\u{1F4E5} Financial Reports & CSV Export\nChoose a report or download period:",
      inlineKeyboard: [
        [
          { text: "Today Report", callback_data: "exp:today" },
          { text: "Monthly Report", callback_data: "exp:monthly" }
        ],
        [
          { text: "CSV: Today", callback_data: "rpt:csv:today" },
          { text: "CSV: This Week", callback_data: "rpt:csv:week" }
        ],
        [
          { text: "CSV: This Month", callback_data: "rpt:csv:month" },
          { text: "CSV: This Year", callback_data: "rpt:csv:year" }
        ],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (data.startsWith("rpt:csv:")) {
    const period = data.slice("rpt:csv:".length);
    await answerCallbackQuery(callbackId, "Preparing CSV...");
    const { csv, filename, count, totalPaise } = await generateExpensesCsv({ userId: user.id, period });
    const res = await sendTelegramDocument({
      chatId,
      filename,
      content: csv,
      caption: `YaadRakho Expenses (${period}): ${count} transaction(s), total ${formatCurrencyFromPaise(totalPaise)}`
    });
    if (!res.ok) {
      await sendTelegramMessage({ chatId, text: `Could not send CSV (${res.error || "error"}).` });
    }
    return true;
  }
  if (data === "alrt:menu") {
    await answerCallbackQuery(callbackId);
    const prefs = await getOrCreateExpensePrefs(user.id, tz);
    await sendTelegramMessage({
      chatId,
      text: [
        "\u{1F514} Smart Alert & Report Preferences",
        "",
        `Budget Warnings: ${prefs.monthlyBudgetAlerts ? "ON" : "OFF"}`,
        `Category Alerts: ${prefs.categoryAlerts ? "ON" : "OFF"}`,
        `Large Expense Warnings: ${prefs.largeExpenseAlerts ? "ON" : "OFF"}`,
        `Overspending Predictions: ${prefs.predictiveAlerts ? "ON" : "OFF"}`,
        `Daily Report (${prefs.dailyReportTime}): ${prefs.dailyReportEnabled ? "ON" : "OFF"}`,
        `Weekly Report (${prefs.weeklyReportTime}): ${prefs.weeklyReportEnabled ? "ON" : "OFF"}`,
        `Monthly Report (${prefs.monthlyReportTime}): ${prefs.monthlyReportEnabled ? "ON" : "OFF"}`,
        "",
        "Commands: /setalert 80 \xB7 /largeexpense 2000 \xB7 /stop \xB7 /enable"
      ].join("\n"),
      inlineKeyboard: [
        [
          { text: `Daily Report: ${prefs.dailyReportEnabled ? "OFF" : "ON"}`, callback_data: "alrt:tog:dailyReportEnabled" },
          { text: `Weekly Report: ${prefs.weeklyReportEnabled ? "OFF" : "ON"}`, callback_data: "alrt:tog:weeklyReportEnabled" }
        ],
        [
          { text: `Predictions: ${prefs.predictiveAlerts ? "OFF" : "ON"}`, callback_data: "alrt:tog:predictiveAlerts" },
          { text: "Send Test Alert", callback_data: "alrt:test" }
        ],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (data.startsWith("alrt:tog:")) {
    const key = data.slice("alrt:tog:".length);
    const prefs = await getOrCreateExpensePrefs(user.id, tz);
    const nextVal = !prefs[key];
    await db.update(expenseNotificationPrefs).set({ [key]: nextVal, updatedAt: /* @__PURE__ */ new Date() }).where(eq3(expenseNotificationPrefs.userId, user.id));
    await answerCallbackQuery(callbackId, `${key}: ${nextVal ? "ON" : "OFF"}`);
    await handleExpenseCallback({ chatId, user, callbackId, data: "alrt:menu" });
    return true;
  }
  if (data === "alrt:test") {
    await answerCallbackQuery(callbackId, "Sending test alert...");
    await evaluateAndSendBudgetAlerts(user.id, { forceSendTest: true });
    return true;
  }
  if (data.startsWith("rec:pay:")) {
    const recId = Number(data.slice("rec:pay:".length));
    const [rec] = await db.select().from(recurringExpenses).where(and2(eq3(recurringExpenses.id, recId), eq3(recurringExpenses.userId, user.id))).limit(1);
    if (!rec) {
      await answerCallbackQuery(callbackId, "Bill not found.");
      return true;
    }
    await createExpenseRecord({
      userId: user.id,
      title: rec.title,
      amountPaise: rec.amountPaise,
      category: rec.category,
      paymentMethod: rec.paymentMethod,
      expenseDate: today,
      expenseType: "fixed",
      source: "telegram"
    });
    await db.update(recurringExpenses).set({
      nextDueDate: advanceRecurringExpenseDate(rec.nextDueDate, rec.frequency),
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq3(recurringExpenses.id, rec.id));
    await answerCallbackQuery(callbackId, `Paid ${rec.title}`);
    await sendBalanceCard(chatId, user);
    return true;
  }
  return false;
}
async function handleExpenseSessionText(chatId, user, text2) {
  const session = await getDbSession(chatId, user.id);
  if (!session) return false;
  if (session.sessionKind !== "exp_add" && session.sessionKind !== "exp_edit") return false;
  if (session.sessionKind === "exp_edit") {
    const expId = Number(session.temporaryData.expenseId);
    if (!expId) {
      await clearDbSession(chatId);
      return false;
    }
    if (session.currentStep === "amount") {
      const paise = parseRupeesPaise(text2);
      if (!paise) {
        await sendTelegramMessage({ chatId, text: "Enter a valid \u20B9 amount (e.g. 250 or 1299.50), or /cancel." });
        return true;
      }
      await db.update(expenses).set({ amountPaise: paise, updatedAt: /* @__PURE__ */ new Date() }).where(and2(eq3(expenses.id, expId), eq3(expenses.userId, user.id)));
      await clearDbSession(chatId);
      void evaluateAndSendBudgetAlerts(user.id);
      await sendExpenseDetailCard(chatId, user.id, expId);
      return true;
    }
    if (session.currentStep === "title") {
      await db.update(expenses).set({ title: text2.trim().slice(0, 120), updatedAt: /* @__PURE__ */ new Date() }).where(and2(eq3(expenses.id, expId), eq3(expenses.userId, user.id)));
      await clearDbSession(chatId);
      await sendExpenseDetailCard(chatId, user.id, expId);
      return true;
    }
    if (session.currentStep === "date") {
      const parsedDate = parseDateFlexible(text2);
      if (!parsedDate) {
        await sendTelegramMessage({ chatId, text: "Use YYYY-MM-DD or DD-MM-YYYY (e.g. 2026-12-26), or /cancel." });
        return true;
      }
      await db.update(expenses).set({ expenseDate: parsedDate, updatedAt: /* @__PURE__ */ new Date() }).where(and2(eq3(expenses.id, expId), eq3(expenses.userId, user.id)));
      await clearDbSession(chatId);
      await sendExpenseDetailCard(chatId, user.id, expId);
      return true;
    }
    return false;
  }
  const draft = { ...session.temporaryData };
  if (session.currentStep === "amount") {
    const paise = parseRupeesPaise(text2);
    if (!paise) {
      await sendTelegramMessage({ chatId, text: "Please enter a valid positive \u20B9 amount (e.g. 250), or tap a quick button." });
      return true;
    }
    draft.amountPaise = paise;
    await saveDbSession({ chatId, userId: user.id, sessionKind: "exp_add", currentStep: "category", temporaryData: draft });
    await promptExpenseWizardStep(chatId, user, "category", draft);
    return true;
  }
  if (session.currentStep === "title") {
    draft.title = text2.trim().slice(0, 120);
    await saveDbSession({ chatId, userId: user.id, sessionKind: "exp_add", currentStep: "payment", temporaryData: draft });
    await promptExpenseWizardStep(chatId, user, "payment", draft);
    return true;
  }
  if (session.currentStep === "date") {
    const parsedDate = parseDateFlexible(text2);
    if (!parsedDate) {
      await sendTelegramMessage({ chatId, text: "Send a valid date like 2026-12-26 or 26-12-2026, or tap Today/Yesterday." });
      return true;
    }
    draft.expenseDate = parsedDate;
    await saveDbSession({ chatId, userId: user.id, sessionKind: "exp_add", currentStep: "confirm", temporaryData: draft });
    await promptExpenseWizardStep(chatId, user, "confirm", draft);
    return true;
  }
  return false;
}
async function executeExpenseCommand(chatId, user, rawCommand, rawArgs = "") {
  const command = rawCommand.replace(/^\//, "").split("@")[0].toLowerCase();
  const tz = user.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);
  if (command === "dashboard") {
    await sendUnifiedWelcomeMenu(chatId, user);
    return true;
  }
  if (command === "expmenu") {
    await sendExpenseSectionMenu(chatId, user);
    return true;
  }
  if (command === "addexpense" || command === "add" && /^\s*(?:₹|rs\.?|inr)?\s*\d/i.test(rawArgs)) {
    const parsed = parseQuickExpenseText(rawArgs, { explicitAddCommand: true });
    if (parsed.matched && parsed.amountPaise) {
      const draft = {
        amountPaise: parsed.amountPaise,
        title: parsed.title,
        category: parsed.category || "Other",
        paymentMethod: parsed.paymentMethod,
        expenseDate: parsed.expenseDate === "YESTERDAY" ? addDaysToDateOnly(today, -1) : today
      };
      const step = parsed.category ? "confirm" : "category";
      await saveDbSession({ chatId, userId: user.id, sessionKind: "exp_add", currentStep: step, temporaryData: draft });
      await promptExpenseWizardStep(chatId, user, step, draft);
      return true;
    }
    await saveDbSession({ chatId, userId: user.id, sessionKind: "exp_add", currentStep: "amount", temporaryData: {} });
    await promptExpenseWizardStep(chatId, user, "amount", {});
    return true;
  }
  if (command === "expenses" || command === "history" || command === "edit" || command === "delete") {
    await sendExpenseListPage(chatId, user, 0);
    return true;
  }
  if (command === "undo") {
    const [latest] = await db.select().from(expenses).where(eq3(expenses.userId, user.id)).orderBy(desc2(expenses.id)).limit(1);
    if (!latest) {
      await sendTelegramMessage({ chatId, text: "No expenses found to undo." });
      return true;
    }
    await sendTelegramMessage({
      chatId,
      text: `Undo latest expense?

${latest.title} \u2014 ${formatCurrencyFromPaise(latest.amountPaise, latest.currency)} (${latest.category})`,
      inlineKeyboard: [
        [
          { text: "\u{1F5D1} Yes, Undo & Delete", callback_data: `exp:delok:${latest.id}` },
          { text: "Keep It", callback_data: "nav:expenses" }
        ]
      ]
    });
    return true;
  }
  if (command === "yesterday") {
    const yest = addDaysToDateOnly(today, -1);
    const items = await db.select().from(expenses).where(and2(eq3(expenses.userId, user.id), eq3(expenses.expenseDate, yest)));
    const total = items.reduce((a, b) => a + b.amountPaise, 0);
    const lines = items.map((e) => `\u2022 ${e.title} (${e.category}) \u2014 ${formatCurrencyFromPaise(e.amountPaise)}`);
    await sendTelegramMessage({
      chatId,
      text: [
        `\u{1F4C5} Yesterday's Expenses (${formatReadableShortDate(yest)})`,
        "",
        ...lines.length ? lines : ["No expenses recorded yesterday."],
        "",
        `\u{1F4B8} Total: ${formatCurrencyFromPaise(total)}`
      ].join("\n"),
      inlineKeyboard: [
        [{ text: "Today Report", callback_data: "exp:today" }],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (command === "weekly") {
    const ctx = await fetchUserExpenseContext(user.id);
    await sendTelegramMessage({
      chatId,
      text: buildWeeklyReportText(ctx),
      inlineKeyboard: [
        [{ text: "\u{1F4E5} CSV: This Week", callback_data: "rpt:csv:week" }],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (command === "expcategory" || command === "category") {
    const ctx = await fetchUserExpenseContext(user.id);
    const cur = ctx.summary.currency;
    const rows = ctx.summary.categoryBreakdown.filter((c) => c.spentPaise > 0 || c.budgetPaise);
    if (rows.length === 0) return false;
    const lines = rows.slice(0, 10).map((c) => {
      if (c.budgetPaise) {
        return `\u2022 ${c.category}
  ${formatCurrencyFromPaise(c.spentPaise, cur)} / ${formatCurrencyFromPaise(c.budgetPaise, cur)} \u2014 ${c.percentUsed}%`;
      }
      return `\u2022 ${c.category}: ${formatCurrencyFromPaise(c.spentPaise, cur)}`;
    });
    await sendTelegramMessage({
      chatId,
      text: ["\u{1F4CA} Category-wise Spending (Current Period)", "", ...lines].join("\n"),
      inlineKeyboard: [
        [{ text: "\u{1F4B0} Balance", callback_data: "bud:balance" }],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (command === "payment") {
    const ctx = await fetchUserExpenseContext(user.id);
    const cur = ctx.summary.currency;
    const lines = ctx.summary.paymentBreakdown.map(
      (p) => `\u2022 ${p.paymentMethod}: ${formatCurrencyFromPaise(p.amountPaise, cur)} (${p.count} txn)`
    );
    await sendTelegramMessage({
      chatId,
      text: ["\u{1F4B3} Spending by Payment Method", "", ...lines.length ? lines : ["No expenses yet."]].join("\n"),
      inlineKeyboard: [
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (command === "recurring") {
    const items = await db.select().from(recurringExpenses).where(eq3(recurringExpenses.userId, user.id));
    if (items.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: "No recurring bills saved yet. Add rent, electricity, or Wi-Fi bills inside Expense Tracker \u2192 Expenses.",
        inlineKeyboard: [
          [
            { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
            { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
          ]
        ]
      });
      return true;
    }
    const lines = items.map(
      (r, i) => `${i + 1}. ${r.title} \u2014 ${formatCurrencyFromPaise(r.amountPaise)}/${r.frequency} (due ${formatReadableShortDate(r.nextDueDate)})`
    );
    const kb = items.slice(0, 5).map((r) => [
      { text: `Mark "${r.title}" Paid`, callback_data: `rec:pay:${r.id}` }
    ]);
    kb.push([
      { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
      { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
    ]);
    await sendTelegramMessage({ chatId, text: ["\u{1F501} Recurring Expenses", "", ...lines].join("\n"), inlineKeyboard: kb });
    return true;
  }
  if (command === "budget") {
    const ctx = await fetchUserExpenseContext(user.id);
    const s = ctx.summary;
    const cur = s.currency;
    await sendTelegramMessage({
      chatId,
      text: [
        "\u{1F4B0} Monthly Budget Overview",
        "",
        `Budget: ${s.monthlyBudgetPaise > 0 ? formatCurrencyFromPaise(s.monthlyBudgetPaise, cur) : "Not set"}`,
        `Spent: ${formatCurrencyFromPaise(s.totalExpensesPaise, cur)} (${s.percentBudgetUsed}%)`,
        `Remaining: ${formatCurrencyFromPaise(s.remainingBudgetPaise, cur)}`,
        `Reserved Bills: ${formatCurrencyFromPaise(s.totalReservedPaise, cur)}`,
        `${s.safeToSpendPaise < 0 ? "\u{1F6A8} Shortfall" : "\u{1F7E2} Safe to Spend"}: ${formatCurrencyFromPaise(Math.abs(s.safeToSpendPaise), cur)}`,
        `\u{1F3AF} Safe Daily Limit: ${formatCurrencyFromPaise(s.safeDailyLimitPaise, cur)}/day`,
        "",
        "Update: /setbudget 15000\nCategory limit: /setcategory food 5000"
      ].join("\n"),
      inlineKeyboard: [
        [
          { text: "\u{1F4B5} Balance Details", callback_data: "bud:balance" },
          { text: "\u{1F4C2} Category Limits", callback_data: "exp:cats" }
        ],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (command === "setbudget") {
    const newPaise = parseRupeesPaise(rawArgs);
    if (!newPaise) {
      await sendTelegramMessage({ chatId, text: "Usage: /setbudget 15000" });
      return true;
    }
    const ctx = await fetchUserExpenseContext(user.id);
    const oldAmt = ctx.budget?.monthlyBudgetPaise ?? 0;
    await sendTelegramMessage({
      chatId,
      text: [
        `Your current monthly budget is ${oldAmt > 0 ? formatCurrencyFromPaise(oldAmt) : "not set"}.`,
        `New monthly budget: ${formatCurrencyFromPaise(newPaise)}`,
        "",
        "Would you like to update it?"
      ].join("\n"),
      inlineKeyboard: [
        [
          { text: "\u2705 Confirm", callback_data: `bud:confirm:${newPaise}` },
          { text: "\u274C Cancel", callback_data: "exp:cancel" }
        ]
      ]
    });
    return true;
  }
  if (command === "setcategory") {
    const parts = rawArgs.trim().split(/\s+/);
    const amtTok = parts.pop();
    const catQuery = parts.join(" ").trim();
    const paise = amtTok ? parseRupeesPaise(amtTok) : null;
    if (!catQuery || !paise) {
      await sendTelegramMessage({ chatId, text: "Usage: /setcategory food 5000" });
      return true;
    }
    const detected = detectExpenseCategory(catQuery) || EXPENSE_CATEGORIES.find((c) => c.toLowerCase().includes(catQuery.toLowerCase())) || catQuery;
    await db.insert(categoryBudgets).values({ userId: user.id, category: detected, amountPaise: paise, alertThresholds: [70, 80, 90, 100] }).onConflictDoUpdate({
      target: [categoryBudgets.userId, categoryBudgets.category],
      set: { amountPaise: paise, updatedAt: /* @__PURE__ */ new Date() }
    });
    await sendTelegramMessage({
      chatId,
      text: `\u2705 ${detected} category budget set to ${formatCurrencyFromPaise(paise)}.`,
      inlineKeyboard: [
        [{ text: "\u{1F4C2} View Categories", callback_data: "exp:cats" }],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (command === "income" || command === "goal") {
    const paise = parseRupeesPaise(rawArgs);
    if (!paise) {
      const ctx = await fetchUserExpenseContext(user.id);
      const val = command === "income" ? ctx.budget?.monthlyIncomePaise : ctx.budget?.savingsGoalPaise;
      await sendTelegramMessage({
        chatId,
        text: `${command === "income" ? "Monthly Income" : "Savings Goal"}: ${val ? formatCurrencyFromPaise(val) : "Not set (optional)"}

To update: /${command} 25000`
      });
      return true;
    }
    const col = command === "income" ? "monthlyIncomePaise" : "savingsGoalPaise";
    await db.insert(budgets).values({ userId: user.id, monthlyBudgetPaise: 0, [col]: paise, timezone: tz }).onConflictDoUpdate({
      target: budgets.userId,
      set: { [col]: paise, updatedAt: /* @__PURE__ */ new Date() }
    });
    await sendTelegramMessage({
      chatId,
      text: `\u2705 ${command === "income" ? "Monthly income" : "Savings goal"} updated to ${formatCurrencyFromPaise(paise)}.`
    });
    return true;
  }
  if (command === "balance") {
    await sendBalanceCard(chatId, user);
    return true;
  }
  if (command === "daily") {
    const ctx = await fetchUserExpenseContext(user.id);
    const s = ctx.summary;
    await sendTelegramMessage({
      chatId,
      text: [
        "\u{1F3AF} Safe Daily Spending Limit",
        "",
        `Safe to Spend: ${formatCurrencyFromPaise(s.safeToSpendPaise, s.currency)}`,
        `Remaining Days (incl. today): ${s.remainingDaysInclusive}`,
        `Recommended Safe Daily Limit: ${formatCurrencyFromPaise(s.safeDailyLimitPaise, s.currency)}/day`,
        `Spent Today: ${formatCurrencyFromPaise(s.todaySpendingPaise, s.currency)}`
      ].join("\n")
    });
    return true;
  }
  if (command === "savings") {
    const ctx = await fetchUserExpenseContext(user.id);
    const s = ctx.summary;
    await sendTelegramMessage({
      chatId,
      text: [
        "\u{1F3E6} Estimated Savings (Forecast)",
        "",
        s.totalIncomeOrPocketPaise !== null ? `Income / Pocket Money: ${formatCurrencyFromPaise(s.totalIncomeOrPocketPaise, s.currency)}` : `Monthly Budget: ${formatCurrencyFromPaise(s.monthlyBudgetPaise, s.currency)}`,
        `Projected Month-End Spending: ${formatCurrencyFromPaise(s.projectedMonthEndPaise, s.currency)}`,
        `Estimated Savings: ${s.estimatedSavingsPaise !== null ? formatCurrencyFromPaise(s.estimatedSavingsPaise, s.currency) : "Set a budget first"}`,
        ...s.savingsGoalPaise ? [`Savings Goal: ${formatCurrencyFromPaise(s.savingsGoalPaise, s.currency)}`] : []
      ].join("\n")
    });
    return true;
  }
  if (command === "prediction") {
    const ctx = await fetchUserExpenseContext(user.id);
    const s = ctx.summary;
    await sendTelegramMessage({
      chatId,
      text: [
        "\u{1F4C8} Rule-Based Month-End Prediction (Estimate)",
        "",
        `Actual Expenses So Far: ${formatCurrencyFromPaise(s.totalExpensesPaise, s.currency)}`,
        `Avg Daily Variable Spend: ${formatCurrencyFromPaise(s.avgDailyVariablePaise, s.currency)}/day`,
        `Remaining Future Days: ${s.futureDays}`,
        `Upcoming Reserved Bills: ${formatCurrencyFromPaise(s.totalReservedPaise, s.currency)}`,
        "",
        `Projected Month-End Total: ${formatCurrencyFromPaise(s.projectedMonthEndPaise, s.currency)}`,
        s.projectedOverspendingPaise > 0 ? `\u{1F6A8} Estimated Overspending: ${formatCurrencyFromPaise(s.projectedOverspendingPaise, s.currency)}
Target ${formatCurrencyFromPaise(s.recommendedDailyToStayInBudgetPaise, s.currency)}/day over the next ${s.futureDays} days.` : "\u{1F7E2} On track to stay within your monthly budget."
      ].join("\n")
    });
    return true;
  }
  if (command === "canibuy") {
    const m = rawArgs.trim().match(/^(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d{1,2})?)\s*(.*)$/i);
    if (!m) {
      await sendTelegramMessage({ chatId, text: "Usage: /canibuy 2500 headphones" });
      return true;
    }
    const pricePaise = parseRupeesPaise(m[1]);
    const item = m[2]?.trim() || "Item";
    if (!pricePaise) {
      await sendTelegramMessage({ chatId, text: "Enter a valid \u20B9 amount. Example: /canibuy 1000 shoes" });
      return true;
    }
    await sendAffordabilityCard(chatId, user, pricePaise, item);
    return true;
  }
  if (command === "report") {
    await handleExpenseCallback({ chatId, user, callbackId: "", data: "rpt:menu" });
    return true;
  }
  if (command === "analytics") {
    const ctx = await fetchUserExpenseContext(user.id);
    await sendTelegramMessage({
      chatId,
      text: buildMonthlyReportText(ctx),
      inlineKeyboard: [
        [{ text: "\u{1F4E5} Download CSV", callback_data: "rpt:csv:month" }],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (command === "top") {
    const ctx = await fetchUserExpenseContext(user.id);
    const topExp = ctx.summary.largestExpenses.map(
      (e, i) => `${i + 1}. ${e.title} \u2014 ${formatCurrencyFromPaise(e.amountPaise)} (${e.category})`
    );
    const topCats = ctx.summary.categoryBreakdown.filter((c) => c.spentPaise > 0).slice(0, 3).map((c, i) => `${i + 1}. ${c.category} \u2014 ${formatCurrencyFromPaise(c.spentPaise)}`);
    await sendTelegramMessage({
      chatId,
      text: [
        "\u{1F3C6} Top Spending This Period",
        "",
        "Largest Expenses:",
        ...topExp.length ? topExp : ["\u2022 None yet"],
        "",
        "Top Categories:",
        ...topCats.length ? topCats : ["\u2022 None yet"]
      ].join("\n")
    });
    return true;
  }
  if (command === "compare") {
    const ctx = await fetchUserExpenseContext(user.id);
    const s = ctx.summary;
    const weekDiff = s.weeklySpendingPaise - s.previousWeeklySpendingPaise;
    const periodDiff = s.totalExpensesPaise - s.previousPeriodExpensesPaise;
    await sendTelegramMessage({
      chatId,
      text: [
        "\u{1F4CA} Period Comparison",
        "",
        `This Week: ${formatCurrencyFromPaise(s.weeklySpendingPaise)}`,
        `Last Week: ${formatCurrencyFromPaise(s.previousWeeklySpendingPaise)} (${weekDiff >= 0 ? "+" : ""}${formatCurrencyFromPaise(weekDiff)})`,
        "",
        `Current Period: ${formatCurrencyFromPaise(s.totalExpensesPaise)}`,
        `Previous Period: ${formatCurrencyFromPaise(s.previousPeriodExpensesPaise)} (${periodDiff >= 0 ? "+" : ""}${formatCurrencyFromPaise(periodDiff)})`
      ].join("\n")
    });
    return true;
  }
  if (command === "setalert") {
    const pct = Number(rawArgs.trim().replace("%", ""));
    if (!Number.isInteger(pct) || pct < 10 || pct > 200) {
      await sendTelegramMessage({ chatId, text: "Usage: /setalert 80 (sets your custom warning threshold percentage)" });
      return true;
    }
    const ctx = await fetchUserExpenseContext(user.id);
    const existing = ctx.budget?.warningThresholds ?? [50, 70, 80, 90, 100];
    const next = [.../* @__PURE__ */ new Set([...existing, pct])].sort((a, b) => a - b);
    await db.insert(budgets).values({ userId: user.id, monthlyBudgetPaise: ctx.budget?.monthlyBudgetPaise ?? 0, warningThresholds: next, timezone: tz }).onConflictDoUpdate({
      target: budgets.userId,
      set: { warningThresholds: next, updatedAt: /* @__PURE__ */ new Date() }
    });
    await sendTelegramMessage({ chatId, text: `\u2705 Budget warning thresholds updated: ${next.join("%, ")}%` });
    return true;
  }
  if (command === "largeexpense") {
    const paise = parseRupeesPaise(rawArgs);
    if (!paise) {
      await sendTelegramMessage({ chatId, text: "Usage: /largeexpense 2000" });
      return true;
    }
    await db.insert(budgets).values({ userId: user.id, monthlyBudgetPaise: 0, largeExpenseThresholdPaise: paise, timezone: tz }).onConflictDoUpdate({
      target: budgets.userId,
      set: { largeExpenseThresholdPaise: paise, updatedAt: /* @__PURE__ */ new Date() }
    });
    await sendTelegramMessage({
      chatId,
      text: `\u2705 Large expense warning threshold set to ${formatCurrencyFromPaise(paise)}.`
    });
    return true;
  }
  if (command === "export") {
    await sendTelegramMessage({
      chatId,
      text: "Select your report period to download CSV directly in Telegram:",
      inlineKeyboard: [
        [
          { text: "Today", callback_data: "rpt:csv:today" },
          { text: "This Week", callback_data: "rpt:csv:week" }
        ],
        [
          { text: "This Month", callback_data: "rpt:csv:month" },
          { text: "This Year", callback_data: "rpt:csv:year" }
        ],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (command === "today") {
    const ctx = await fetchUserExpenseContext(user.id);
    const dueTodaySubs = ctx.subscriptions.filter((s) => s.status === "active" && s.nextRenewalDate === today);
    let text2 = buildDailyReportText(ctx);
    if (dueTodaySubs.length > 0) {
      text2 += "\n\n\u{1F504} Subscriptions Due Today:\n" + dueTodaySubs.map((s) => `\u2022 ${s.subscriptionName} \u2014 ${formatCurrencyFromPaise(s.amountPaise, s.currency)}`).join("\n");
    }
    await sendTelegramMessage({
      chatId,
      text: text2,
      inlineKeyboard: [
        [
          { text: "\u2795 Add Expense", callback_data: "exp:add" },
          { text: "\u23F0 Upcoming Subs", callback_data: "cmd:upcoming" }
        ],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  if (command === "monthly") {
    const ctx = await fetchUserExpenseContext(user.id);
    await sendTelegramMessage({
      chatId,
      text: buildMonthlyReportText(ctx),
      inlineKeyboard: [
        [
          { text: "\u{1F4C2} Categories", callback_data: "exp:cats" },
          { text: "\u{1F4CB} Expenses", callback_data: "exp:list:0" }
        ],
        [
          { text: "\u{1F4E5} Download CSV", callback_data: "rpt:csv:month" }
        ],
        [
          { text: "\u2B05\uFE0F Expense Menu", callback_data: "nav:expenses" },
          { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
        ]
      ]
    });
    return true;
  }
  return false;
}
async function tryHandlePlainQuickExpense(chatId, user, text2) {
  const parsed = parseQuickExpenseText(text2);
  if (!parsed.matched || !parsed.amountPaise) return false;
  const tz = user.timezone || DEFAULT_TIMEZONE;
  const today = getTodayInTimezone(tz);
  const draft = {
    amountPaise: parsed.amountPaise,
    title: parsed.title,
    category: parsed.category || "Other",
    paymentMethod: parsed.paymentMethod,
    expenseDate: parsed.expenseDate === "YESTERDAY" ? addDaysToDateOnly(today, -1) : today
  };
  const step = parsed.category ? "confirm" : "category";
  await saveDbSession({ chatId, userId: user.id, sessionKind: "exp_add", currentStep: step, temporaryData: draft });
  await promptExpenseWizardStep(chatId, user, step, draft);
  return true;
}

// src/server/telegram.ts
var POPULAR_SUB_NAMES = [
  "Netflix",
  "Spotify",
  "YouTube Premium",
  "ChatGPT Plus",
  "Amazon Prime",
  "Canva Pro",
  "Google One",
  "Microsoft 365"
];
var POPULAR_AMOUNTS_INR = [119, 149, 199, 299, 499, 649, 1499, 1999];
var WIZARD_TTL_MS = 15 * 60 * 1e3;
var botSessions = /* @__PURE__ */ new Map();
function getActiveSession(chatId, userId) {
  const s = botSessions.get(chatId);
  if (!s) return null;
  if (s.userId !== userId || Date.now() > s.expiresAt) {
    botSessions.delete(chatId);
    return null;
  }
  return s;
}
function setSession(chatId, session) {
  session.expiresAt = Date.now() + WIZARD_TTL_MS;
  botSessions.set(chatId, session);
}
function clearSession(chatId) {
  botSessions.delete(chatId);
}
function escapeCsvCell2(val) {
  const s = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}
function parseFlexibleDateInput(raw) {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  let y = 0;
  let mo = 0;
  let d = 0;
  if (m) {
    y = Number(m[1]);
    mo = Number(m[2]);
    d = Number(m[3]);
  } else {
    m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (!m) return null;
    d = Number(m[1]);
    mo = Number(m[2]);
    y = Number(m[3]);
  }
  if (y < 2020 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() + 1 !== mo || check.getUTCDate() !== d) {
    return null;
  }
  return `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function parsePositiveRupeesToPaise(raw) {
  const cleaned = raw.replace(/[₹$,\s]/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const paise = rupeesToPaise(cleaned);
  if (paise < 100 || paise > 1e8) return null;
  return paise;
}
function guessCategoryFromName(name) {
  const n = name.toLowerCase();
  if (/netflix|prime video|hotstar|jiocinema|disney|sony|zee5|hulu|max|mubi/.test(n)) return "Entertainment";
  if (/spotify|apple music|gaana|wynk|jiosaavn|tidal|youtube music/.test(n)) return "Music";
  if (/chatgpt|openai|claude|perplexity|midjourney|cursor|copilot|gemini/.test(n)) return "Artificial Intelligence";
  if (/google one|icloud|dropbox|onedrive|mega|pcloud|aws|cloud/.test(n)) return "Cloud Storage";
  if (/canva|notion|figma|adobe|microsoft 365|office|grammarly|slack|linear/.test(n)) return "Productivity";
  if (/coursera|udemy|duolingo|brilliant|skillshare|leetcode|unacademy/.test(n)) return "Education";
  if (/xbox|playstation|ps plus|steam|nintendo|discord/.test(n)) return "Gaming";
  if (/gym|cult|fitbit|strava|myfitnesspal|health/.test(n)) return "Fitness";
  if (/amazon prime|flipkart|swiggy|zomato|blinkit|myntra/.test(n)) return "Shopping";
  return "Other";
}
var cachedBotInfo = null;
var lastPollingError = null;
var lastPollingAt = null;
var pollingOffset = 0;
var pollingActive = false;
var commandsRegistered = false;
var currentMode = "unconfigured";
function hashLinkToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}
function getTelegramEnvConfig() {
  const token = process.env["TELEGRAM_BOT_TOKEN"]?.trim() || "";
  const username = process.env["TELEGRAM_BOT_USERNAME"]?.trim().replace(/^@/, "") || cachedBotInfo?.username || "";
  const configuredSecret = process.env["TELEGRAM_WEBHOOK_SECRET"]?.trim() || "";
  const webhookSecret = configuredSecret || (token ? crypto.createHash("sha256").update(`${token}:yaadrakho-webhook-v1`).digest("hex").slice(0, 48) : "");
  const appBaseUrl = process.env["APP_BASE_URL"]?.trim() || process.env["APP_URL"]?.trim() || "";
  return {
    token,
    username,
    webhookSecret,
    hasExplicitWebhookSecret: Boolean(configuredSecret),
    appBaseUrl: appBaseUrl.replace(/\/$/, ""),
    isConfigured: Boolean(token)
  };
}
function getTelegramRuntimeState() {
  return {
    mode: currentMode,
    pollingActive,
    lastPollingAt,
    lastPollingError,
    cachedBotUsername: cachedBotInfo?.username || null,
    commandsRegistered
  };
}
async function telegramApiCall(method, payload) {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    return {
      ok: false,
      notConfigured: true,
      description: "Telegram Bot Token is not configured on the server. Add TELEGRAM_BOT_TOKEN in Settings > Secrets."
    };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${cfg.token}/${method}`, {
      method: payload ? "POST" : "GET",
      headers: payload ? { "Content-Type": "application/json" } : void 0,
      body: payload ? JSON.stringify(payload) : void 0
    });
    const data = await res.json();
    return {
      ok: Boolean(res.ok && data.ok),
      result: data.result,
      description: data.description || (!res.ok ? `Telegram HTTP ${res.status}` : void 0),
      statusCode: res.status
    };
  } catch (err) {
    return {
      ok: false,
      description: err instanceof Error ? err.message : "Network error calling Telegram Bot API."
    };
  }
}
async function fetchBotInfo(forceRefresh = false) {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    return {
      ok: false,
      notConfigured: true,
      error: "TELEGRAM_BOT_TOKEN is not set in Settings > Secrets."
    };
  }
  if (!forceRefresh && cachedBotInfo && Date.now() - cachedBotInfo.fetchedAt < 10 * 60 * 1e3) {
    return { ok: true, username: cachedBotInfo.username, firstName: cachedBotInfo.firstName };
  }
  const res = await telegramApiCall("getMe");
  if (!res.ok || !res.result?.username) {
    return {
      ok: false,
      notConfigured: res.notConfigured,
      error: res.description || "Could not verify bot token with Telegram."
    };
  }
  cachedBotInfo = {
    username: res.result.username,
    firstName: res.result.first_name || "YaadRakho",
    fetchedAt: Date.now()
  };
  return { ok: true, username: cachedBotInfo.username, firstName: cachedBotInfo.firstName };
}
async function registerBotCommands() {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) return false;
  const commands = [
    { command: "menu", description: "Open unified Expense & Subscription menu" },
    { command: "dashboard", description: "Live budget, expenses & Safe to Spend" },
    { command: "add", description: "Quick add expense or subscription" },
    { command: "addsub", description: "Add a new subscription (guided wizard)" },
    { command: "expenses", description: "View, edit & delete recent expenses" },
    { command: "today", description: "Today's expenses & renewals due" },
    { command: "yesterday", description: "Yesterday's expenses" },
    { command: "weekly", description: "Weekly spending & trend report" },
    { command: "monthly", description: "Monthly financial report & breakdown" },
    { command: "budget", description: "Monthly budget & Safe to Spend" },
    { command: "setbudget", description: "Set monthly budget (e.g. /setbudget 15000)" },
    { command: "setcategory", description: "Set category limit (e.g. /setcategory food 5000)" },
    { command: "balance", description: "Remaining budget & reserved bills" },
    { command: "canibuy", description: "Check if you can afford a purchase" },
    { command: "prediction", description: "Rule-based month-end spending estimate" },
    { command: "savings", description: "Estimated savings forecast" },
    { command: "daily", description: "Safe daily spending limit" },
    { command: "subscriptions", description: "List & manage active subscriptions" },
    { command: "upcoming", description: "Renewals due within next 7 days" },
    { command: "dates", description: "Check renewal dates for all plans" },
    { command: "category", description: "Category-wise spending breakdown" },
    { command: "payment", description: "Spending by payment method" },
    { command: "recurring", description: "Manage recurring bills" },
    { command: "top", description: "Largest expenses & top categories" },
    { command: "compare", description: "Compare current vs previous period" },
    { command: "export", description: "Download expense CSV report" },
    { command: "alerts", description: "Upcoming alerts & notification preferences" },
    { command: "setalert", description: "Add budget warning % threshold" },
    { command: "largeexpense", description: "Set large expense warning threshold" },
    { command: "undo", description: "Review & undo latest expense" },
    { command: "settings", description: "Account & notification preferences" },
    { command: "cancel", description: "Cancel active flow" },
    { command: "help", description: "Show all commands & examples" },
    { command: "stop", description: "Pause Telegram notifications" },
    { command: "enable", description: "Resume Telegram notifications" }
  ];
  const res = await telegramApiCall("setMyCommands", { commands });
  commandsRegistered = res.ok;
  return res.ok;
}
async function sendTelegramMessage(params) {
  const body = {
    chat_id: params.chatId,
    text: params.text,
    disable_web_page_preview: true
  };
  if (params.inlineKeyboard && params.inlineKeyboard.length > 0) {
    const sanitizedRows = params.inlineKeyboard.map(
      (row) => row.filter((btn) => {
        if (btn.url) return isSafeHttpUrl(btn.url);
        return Boolean(btn.callback_data);
      })
    ).filter((row) => row.length > 0);
    if (sanitizedRows.length > 0) {
      body["reply_markup"] = { inline_keyboard: sanitizedRows };
    }
  }
  const res = await telegramApiCall("sendMessage", body);
  if (!res.ok) {
    return {
      ok: false,
      notConfigured: res.notConfigured,
      error: res.description || "Telegram API rejected message."
    };
  }
  return { ok: true, messageId: res.result?.message_id };
}
async function answerCallbackQuery(callbackQueryId, text2) {
  await telegramApiCall("answerCallbackQuery", {
    callback_query_id: callbackQueryId,
    text: text2?.slice(0, 180)
  });
}
function verifyWebhookSecret(providedSecret) {
  const { webhookSecret } = getTelegramEnvConfig();
  if (!webhookSecret || !providedSecret) {
    return false;
  }
  const a = Buffer.from(webhookSecret, "utf8");
  const b = Buffer.from(providedSecret, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
async function sendTelegramDocument(params) {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    return {
      ok: false,
      notConfigured: true,
      error: "TELEGRAM_BOT_TOKEN is not configured on the server."
    };
  }
  try {
    const form = new FormData();
    form.append("chat_id", params.chatId);
    if (params.caption) form.append("caption", params.caption.slice(0, 1e3));
    const blob = new Blob([params.content], { type: "text/csv;charset=utf-8" });
    form.append("document", blob, params.filename);
    const res = await fetch(`https://api.telegram.org/bot${cfg.token}/sendDocument`, {
      method: "POST",
      body: form
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.description || `Telegram HTTP ${res.status}` };
    }
    return { ok: true, messageId: data.result?.message_id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to upload document to Telegram."
    };
  }
}
function buildMainMenuKeyboard() {
  const cfg = getTelegramEnvConfig();
  const rows = [
    [
      { text: "+ Add Subscription", callback_data: "cmd:add" },
      { text: "Quick Summary", callback_data: "cmd:summary" }
    ],
    [
      { text: "All Subscriptions", callback_data: "cmd:subscriptions" },
      { text: "Renewal Dates", callback_data: "cmd:dates" }
    ],
    [
      { text: "Upcoming (7d)", callback_data: "cmd:upcoming" },
      { text: "Due Today", callback_data: "cmd:today" }
    ],
    [
      { text: "Monthly Burn", callback_data: "cmd:monthly" },
      { text: "By Category", callback_data: "cmd:category" }
    ],
    [
      { text: "Scheduled Alerts", callback_data: "cmd:alerts" },
      { text: "Paused Plans", callback_data: "cmd:paused" }
    ],
    [
      { text: "Export CSV", callback_data: "cmd:export" },
      { text: "Settings", callback_data: "cmd:settings" }
    ]
  ];
  if (cfg.appBaseUrl && isSafeHttpUrl(cfg.appBaseUrl)) {
    rows.push([{ text: "Open YaadRakho Dashboard", url: cfg.appBaseUrl }]);
  }
  return rows;
}
function buildWelcomeMessage(params) {
  const primaryDay = params.defaultDays?.[0] ?? 7;
  const dayText = primaryDay === 0 ? "On renewal day" : primaryDay === 1 ? "1 day before renewal" : `${primaryDay} days before renewal`;
  const tzAbbr = getTimezoneAbbr(params.timezone || DEFAULT_TIMEZONE);
  const name = params.fullName?.trim().split(/\s+/)[0] || "there";
  return [
    `Welcome to YaadRakho, ${name}!`,
    "",
    "Your Telegram account is now connected and ready.",
    "",
    `Default Reminder: ${dayText}`,
    `Notification Time: ${params.defaultTime || DEFAULT_REMINDER_TIME} ${tzAbbr}`,
    "",
    "Use the buttons below anytime to check renewal dates, upcoming charges, monthly burn, or mark plans renewed.",
    "",
    "Never miss a renewal again!"
  ].join("\n");
}
function buildReminderMessage(params) {
  const cfg = getTelegramEnvConfig();
  const amountStr = formatCurrencyFromPaise(params.amountPaise, params.currency || "INR");
  const dateStr = formatReadableDate(params.nextRenewalDate);
  const cycleStr = params.billingCycle === "yearly" ? "Yearly" : "Monthly";
  const autoStr = params.autoRenewal ? "Enabled" : "Disabled";
  const firstName = params.fullName.trim().split(/\s+/)[0] || "there";
  const demoPrefix = params.isDemo ? "[DEMO TEST NOTIFICATION]\n" : "";
  let text2 = "";
  if (params.daysRemaining <= 0) {
    text2 = [
      `${demoPrefix}Subscription Due Today!`,
      "",
      `Hello ${firstName}, your ${params.subscriptionName} subscription is due today.`,
      "",
      `Service: ${params.subscriptionName}`,
      `Amount: ${amountStr}`,
      `Due Date: ${dateStr}`,
      `Billing Cycle: ${cycleStr}`,
      `Auto-Renewal: ${autoStr}`,
      "",
      'If you have completed payment, tap "Mark as Renewed" below.',
      "",
      "YaadRakho | Smart Subscription Manager"
    ].join("\n");
  } else if (params.daysRemaining === 1) {
    text2 = [
      `${demoPrefix}Renewal Tomorrow!`,
      "",
      `Hello ${firstName}, your ${params.subscriptionName} subscription renews tomorrow.`,
      "",
      `Service: ${params.subscriptionName}`,
      `Amount: ${amountStr}`,
      `Renewal Date: ${dateStr}`,
      `Billing Cycle: ${cycleStr}`,
      `Auto-Renewal: ${autoStr}`,
      "",
      "Please review your subscription before payment.",
      "",
      "YaadRakho | Smart Subscription Manager"
    ].join("\n");
  } else if (params.reminderType === "custom_days" || params.reminderType === "custom_datetime") {
    const requestedText = params.daysBefore !== null && params.daysBefore >= 0 ? `You requested this reminder ${params.daysBefore} day${params.daysBefore === 1 ? "" : "s"} before renewal.` : params.label || "You scheduled this custom reminder.";
    text2 = [
      `${demoPrefix}Custom Subscription Reminder`,
      "",
      `Hello ${firstName}, this is your scheduled reminder for ${params.subscriptionName}.`,
      "",
      `Subscription: ${params.subscriptionName}`,
      `Amount: ${amountStr}`,
      `Renewal Date: ${dateStr}`,
      `Remaining Time: ${params.daysRemaining} Days`,
      "",
      requestedText,
      "",
      "YaadRakho | Smart Subscription Manager"
    ].join("\n");
  } else {
    text2 = [
      `${demoPrefix}Subscription Renewal Reminder`,
      "",
      `Hello ${firstName}!`,
      "",
      `Your ${params.subscriptionName} subscription is due for renewal in ${params.daysRemaining} days.`,
      "",
      `Service: ${params.subscriptionName}`,
      `Amount: ${amountStr}`,
      `Renewal Date: ${dateStr}`,
      `Billing Cycle: ${cycleStr}`,
      `Category: ${params.category}`,
      `Days Remaining: ${params.daysRemaining}`,
      `Auto-Renewal: ${autoStr}`,
      "",
      "Make sure you have sufficient balance or review your subscription before renewal.",
      "",
      "YaadRakho | Smart Subscription Manager"
    ].join("\n");
  }
  const buttons = [];
  if (params.subscriptionId) {
    buttons.push([
      { text: "View Plan Details", callback_data: `sub:${params.subscriptionId}` },
      { text: "Open Menu", callback_data: "cmd:menu" }
    ]);
  }
  if (cfg.appBaseUrl && isSafeHttpUrl(cfg.appBaseUrl)) {
    buttons.push([{ text: "Open Dashboard", url: cfg.appBaseUrl }]);
  }
  return { text: text2, inlineKeyboard: buttons };
}
async function createTelegramLinkToken(userId) {
  const cfg = getTelegramEnvConfig();
  let resolvedUsername = cfg.username;
  if (cfg.isConfigured && !resolvedUsername) {
    const info = await fetchBotInfo(true);
    if (info.ok && info.username) {
      resolvedUsername = info.username;
    }
  }
  const rawToken = crypto.randomBytes(24).toString("base64url");
  const tokenHash = hashLinkToken(rawToken);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1e3);
  try {
    await db.insert(telegramLinkTokens).values({
      tokenHash,
      userId,
      expiresAt
    });
  } catch (error) {
    console.error("Failed to store Telegram link token:", error);
    throw new Error("Could not generate Telegram connection link.", { cause: error });
  }
  return {
    token: rawToken,
    deepLink: resolvedUsername ? `https://t.me/${resolvedUsername}?start=${rawToken}` : null,
    expiresAt: expiresAt.toISOString(),
    botUsername: resolvedUsername || null,
    botConfigured: cfg.isConfigured
  };
}
async function disconnectTelegramForUser(userId) {
  try {
    await db.delete(telegramConnections).where(eq4(telegramConnections.userId, userId));
    await db.update(users).set({ telegramConnected: false, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(users.id, userId));
  } catch (error) {
    console.error("Failed to disconnect Telegram:", error);
    throw new Error("Failed to disconnect Telegram account.", { cause: error });
  }
}
async function logNotification(params) {
  try {
    await db.insert(notificationHistory).values({
      userId: params.userId,
      subscriptionId: params.subscriptionId ?? null,
      subscriptionName: params.subscriptionName ?? null,
      notificationType: params.notificationType,
      message: params.message,
      deliveryStatus: params.deliveryStatus,
      errorMessage: params.errorMessage ?? null,
      isDemo: Boolean(params.isDemo)
    });
  } catch (err) {
    console.error("Failed to log notification history:", err);
  }
}
async function sendTestNotificationForUser(userId) {
  const [user] = await db.select().from(users).where(eq4(users.id, userId)).limit(1);
  if (!user) return { ok: false, error: "User account not found." };
  const [conn] = await db.select().from(telegramConnections).where(
    and3(
      eq4(telegramConnections.userId, userId),
      eq4(telegramConnections.connectionStatus, "connected")
    )
  ).limit(1);
  if (!conn) {
    return { ok: false, error: "Telegram is not connected for your account." };
  }
  const msg = [
    "[TEST NOTIFICATION]",
    "",
    `Hello ${user.fullName.trim().split(/\s+/)[0] || "there"}!`,
    "",
    "Your YaadRakho Telegram alerts are active and working.",
    "",
    `Time Zone: ${user.timezone}`,
    `Default Notification Time: ${user.defaultReminderTime}`,
    "",
    "Tap any button below to check your subscriptions or renewal dates."
  ].join("\n");
  const result = await sendTelegramMessage({
    chatId: conn.telegramChatId,
    text: msg,
    inlineKeyboard: buildMainMenuKeyboard()
  });
  await logNotification({
    userId,
    notificationType: "test",
    message: msg,
    deliveryStatus: result.ok ? "sent" : "failed",
    errorMessage: result.error ?? null,
    isDemo: true
  });
  return result;
}
async function syncRemindersForSubscription(params) {
  try {
    await db.update(reminders).set({ status: "cancelled" }).where(
      and3(
        eq4(reminders.subscriptionId, params.subscriptionId),
        eq4(reminders.userId, params.userId),
        eq4(reminders.status, "pending"),
        eq4(reminders.isDemo, false)
      )
    );
    if (params.status !== "active" || !params.remindersEnabled) {
      return [];
    }
    const schedule = buildReminderSchedule(params.nextRenewalDate, params.reminderPreferences);
    const created = [];
    for (const item of schedule) {
      if (item.status !== "scheduled") continue;
      const uniqueKey = `${params.subscriptionId}:${item.key}`;
      const rows = await db.insert(reminders).values({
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
        status: "pending"
      }).onConflictDoNothing({ target: reminders.uniqueReminderKey }).returning({
        id: reminders.id,
        scheduledDateTime: reminders.scheduledDateTime,
        label: reminders.label
      });
      if (rows[0]) {
        created.push(rows[0]);
      }
    }
    return created;
  } catch (error) {
    console.error("Failed to sync reminders for subscription:", error);
    throw new Error("Failed to update scheduled reminders.", { cause: error });
  }
}
async function fetchUserActiveAndPausedSubs(userId) {
  const rows = await db.select().from(subscriptions).where(eq4(subscriptions.userId, userId)).orderBy(asc2(subscriptions.nextRenewalDate));
  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    subscriptionName: r.subscriptionName,
    websiteUrl: r.websiteUrl,
    logoUrl: r.logoUrl,
    amountPaise: r.amountPaise,
    currency: r.currency,
    billingCycle: r.billingCycle === "yearly" ? "yearly" : "monthly",
    category: r.category,
    nextRenewalDate: r.nextRenewalDate,
    originalBillingDay: r.originalBillingDay,
    status: r.status === "paused" ? "paused" : "active",
    paymentMethod: r.paymentMethod ?? null,
    autoRenewal: r.autoRenewal,
    notes: r.notes,
    remindersEnabled: r.remindersEnabled,
    reminderPreferences: r.reminderPreferences,
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString()
  }));
}
async function promptWizardStep(chatId, user, session) {
  const today = getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE);
  if (session.step === "name") {
    const kb = [];
    for (let i = 0; i < POPULAR_SUB_NAMES.length; i += 2) {
      kb.push([
        { text: POPULAR_SUB_NAMES[i], callback_data: `wiz:name:${i}` },
        ...POPULAR_SUB_NAMES[i + 1] ? [{ text: POPULAR_SUB_NAMES[i + 1], callback_data: `wiz:name:${i + 1}` }] : []
      ]);
    }
    kb.push([{ text: "Cancel", callback_data: "wiz:cancel" }]);
    await sendTelegramMessage({
      chatId,
      text: [
        "Add New Subscription \u2014 Step 1 of 6",
        "",
        "Tap a popular service below or type any subscription name:",
        "",
        "Tip: You can also quick-add in one message:",
        "/add Netflix 649 monthly 2027-01-30 Entertainment"
      ].join("\n"),
      inlineKeyboard: kb
    });
    return;
  }
  if (session.step === "amount") {
    const kb = [];
    for (let i = 0; i < POPULAR_AMOUNTS_INR.length; i += 4) {
      kb.push(
        POPULAR_AMOUNTS_INR.slice(i, i + 4).map((amt) => ({
          text: `\u20B9${amt}`,
          callback_data: `wiz:amt:${amt}`
        }))
      );
    }
    kb.push([{ text: "Cancel", callback_data: "wiz:cancel" }]);
    await sendTelegramMessage({
      chatId,
      text: [
        `Add "${session.draft.name}" \u2014 Step 2 of 6`,
        "",
        "Tap a common INR amount or type the exact amount (e.g. 499 or 1299.50):"
      ].join("\n"),
      inlineKeyboard: kb
    });
    return;
  }
  if (session.step === "cycle") {
    await sendTelegramMessage({
      chatId,
      text: [
        `Add "${session.draft.name}" (${formatCurrencyFromPaise(session.draft.amountPaise ?? 0, "INR")}) \u2014 Step 3 of 6`,
        "",
        "Choose billing cycle:"
      ].join("\n"),
      inlineKeyboard: [
        [
          { text: "Monthly", callback_data: "wiz:cyc:monthly" },
          { text: "Yearly", callback_data: "wiz:cyc:yearly" }
        ],
        [{ text: "Cancel", callback_data: "wiz:cancel" }]
      ]
    });
    return;
  }
  if (session.step === "category") {
    const kb = [];
    for (let i = 0; i < CATEGORIES.length; i += 2) {
      kb.push([
        { text: CATEGORIES[i], callback_data: `wiz:cat:${i}` },
        ...CATEGORIES[i + 1] ? [{ text: CATEGORIES[i + 1], callback_data: `wiz:cat:${i + 1}` }] : []
      ]);
    }
    kb.push([{ text: "Cancel", callback_data: "wiz:cancel" }]);
    await sendTelegramMessage({
      chatId,
      text: [
        `Add "${session.draft.name}" \u2014 Step 4 of 6`,
        "",
        "Pick a category (or type one):"
      ].join("\n"),
      inlineKeyboard: kb
    });
    return;
  }
  if (session.step === "date") {
    const opts = [
      { label: "Tomorrow", date: addDaysToDateOnly(today, 1) },
      { label: "In 3 Days", date: addDaysToDateOnly(today, 3) },
      { label: "In 7 Days", date: addDaysToDateOnly(today, 7) },
      { label: "In 15 Days", date: addDaysToDateOnly(today, 15) },
      { label: "In 30 Days", date: addDaysToDateOnly(today, 30) },
      { label: "Next Year", date: addDaysToDateOnly(today, 365) }
    ];
    const kb = [];
    for (let i = 0; i < opts.length; i += 2) {
      kb.push([
        { text: `${opts[i].label} (${formatReadableShortDate(opts[i].date)})`, callback_data: `wiz:date:${opts[i].date}` },
        { text: `${opts[i + 1].label} (${formatReadableShortDate(opts[i + 1].date)})`, callback_data: `wiz:date:${opts[i + 1].date}` }
      ]);
    }
    kb.push([{ text: "Cancel", callback_data: "wiz:cancel" }]);
    await sendTelegramMessage({
      chatId,
      text: [
        `Add "${session.draft.name}" \u2014 Step 5 of 6`,
        "",
        "Pick the next renewal date or type YYYY-MM-DD / DD-MM-YYYY:"
      ].join("\n"),
      inlineKeyboard: kb
    });
    return;
  }
  if (session.step === "reminders") {
    await sendTelegramMessage({
      chatId,
      text: [
        `Add "${session.draft.name}" \u2014 Step 6 of 6`,
        "",
        "Choose automatic Telegram reminders:"
      ].join("\n"),
      inlineKeyboard: [
        [{ text: "7d + 1d + Due Day (Recommended)", callback_data: "wiz:rem:7_1_0" }],
        [{ text: "30d + 7d + 1d Before", callback_data: "wiz:rem:30_7_1" }],
        [{ text: "1 Day + Due Day", callback_data: "wiz:rem:1_0" }],
        [{ text: "No Reminders", callback_data: "wiz:rem:none" }],
        [{ text: "Cancel", callback_data: "wiz:cancel" }]
      ]
    });
    return;
  }
  const remSummary = session.draft.remindersEnabled ? `${(session.draft.presetDays ?? [7]).map((d) => d === 0 ? "Due day" : `${d}d`).join(", ")} at ${user.defaultReminderTime || DEFAULT_REMINDER_TIME}` : "Disabled";
  await sendTelegramMessage({
    chatId,
    text: [
      "Confirm New Subscription",
      "",
      `Service: ${session.draft.name}`,
      `Amount: ${formatCurrencyFromPaise(session.draft.amountPaise ?? 0, "INR")} (${session.draft.billingCycle === "yearly" ? "Yearly" : "Monthly"})`,
      `Category: ${session.draft.category || "Other"}`,
      `Next Renewal: ${formatReadableDate(session.draft.nextRenewalDate || today)}`,
      `Reminders: ${remSummary}`,
      "",
      "Tap Save below to add it to your YaadRakho dashboard & scheduler:"
    ].join("\n"),
    inlineKeyboard: [
      [
        { text: "Save Subscription", callback_data: "wiz:save" },
        { text: "Cancel", callback_data: "wiz:cancel" }
      ]
    ]
  });
}
async function saveDraftSubscription(chatId, user, draft) {
  const { day } = parseDateOnly(draft.nextRenewalDate);
  const prefs = {
    presetDays: draft.presetDays.length > 0 ? draft.presetDays : [7],
    customDays: [],
    customDateTimes: [],
    notificationTime: user.defaultReminderTime || DEFAULT_REMINDER_TIME,
    timezone: user.timezone || DEFAULT_TIMEZONE,
    useCustomTime: false
  };
  const [created] = await db.insert(subscriptions).values({
    userId: user.id,
    subscriptionName: draft.name.slice(0, 120),
    websiteUrl: null,
    logoUrl: null,
    amountPaise: draft.amountPaise,
    currency: user.preferredCurrency || "INR",
    billingCycle: draft.billingCycle,
    category: draft.category,
    nextRenewalDate: draft.nextRenewalDate,
    originalBillingDay: day,
    status: "active",
    paymentMethod: null,
    autoRenewal: true,
    notes: "Added via Telegram Bot",
    remindersEnabled: draft.remindersEnabled,
    reminderPreferences: prefs,
    isDemo: false
  }).returning();
  const scheduled = await syncRemindersForSubscription({
    userId: user.id,
    subscriptionId: created.id,
    nextRenewalDate: created.nextRenewalDate,
    status: created.status,
    remindersEnabled: created.remindersEnabled,
    reminderPreferences: prefs
  });
  await sendTelegramMessage({
    chatId,
    text: [
      `Saved ${created.subscriptionName}!`,
      "",
      `Amount: ${formatCurrencyFromPaise(created.amountPaise, created.currency)} (${created.billingCycle === "yearly" ? "Yearly" : "Monthly"})`,
      `Category: ${created.category}`,
      `Next Renewal: ${formatReadableDate(created.nextRenewalDate)}`,
      `Scheduled Alerts: ${scheduled.length}`,
      "",
      "Already synced to your YaadRakho web dashboard."
    ].join("\n"),
    inlineKeyboard: [
      [
        { text: "View Plan Card", callback_data: `sub:${created.id}` },
        { text: "Add Another", callback_data: "cmd:add" }
      ],
      [
        { text: "All Dates", callback_data: "cmd:dates" },
        { text: "\u2B05\uFE0F Subscription Menu", callback_data: "nav:subscriptions" }
      ],
      [{ text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }]
    ]
  });
}
function tryParseQuickAddArgs(argsText, user) {
  const tokens = argsText.trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) {
    return { ok: false, error: "Include at least name and amount." };
  }
  const amtIdx = tokens.findIndex((t, idx) => idx > 0 && parsePositiveRupeesToPaise(t) !== null);
  if (amtIdx < 1) {
    return { ok: false, error: "Could not find a valid \u20B9 amount (e.g. /add Netflix 649 monthly)." };
  }
  const name = tokens.slice(0, amtIdx).join(" ").trim();
  const amountPaise = parsePositiveRupeesToPaise(tokens[amtIdx]);
  if (!name || amountPaise === null) {
    return { ok: false, error: "Invalid subscription name or amount." };
  }
  const today = getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE);
  let billingCycle = "monthly";
  let nextRenewalDate = null;
  let categoryParts = [];
  for (const tok of tokens.slice(amtIdx + 1)) {
    const low = tok.toLowerCase();
    if (low === "monthly" || low === "month" || low === "mo" || low === "m") {
      billingCycle = "monthly";
      continue;
    }
    if (low === "yearly" || low === "year" || low === "yr" || low === "annual" || low === "y") {
      billingCycle = "yearly";
      continue;
    }
    const parsedDate = parseFlexibleDateInput(tok);
    if (parsedDate) {
      nextRenewalDate = parsedDate;
      continue;
    }
    categoryParts.push(tok);
  }
  const rawCat = categoryParts.join(" ").trim();
  const matchedCat = rawCat ? CATEGORIES.find((c) => c.toLowerCase().includes(rawCat.toLowerCase())) || "Other" : guessCategoryFromName(name);
  return {
    ok: true,
    draft: {
      name,
      amountPaise,
      billingCycle,
      category: matchedCat,
      nextRenewalDate: nextRenewalDate ?? addDaysToDateOnly(today, billingCycle === "yearly" ? 365 : 30),
      presetDays: user.defaultReminderDays?.length ? user.defaultReminderDays : [7, 1, 0],
      remindersEnabled: true
    }
  };
}
async function executeBotCommandForUser(chatId, user, rawCommand, rawArgs = "") {
  const command = rawCommand.replace(/^\//, "").split("@")[0].toLowerCase();
  const cfg = getTelegramEnvConfig();
  const allSubs = await fetchUserActiveAndPausedSubs(user.id);
  const activeSubs = allSubs.filter((s) => s.status === "active");
  const pausedSubs = allSubs.filter((s) => s.status === "paused");
  const summary = calculateDashboardSummary(allSubs, user.timezone, user.preferredCurrency);
  const today = getTodayInTimezone(user.timezone);
  if (command === "cancel") {
    clearSession(chatId);
    await clearDbSession(chatId);
    await sendUnifiedWelcomeMenu(chatId, user);
    return;
  }
  if (command === "menu") {
    clearSession(chatId);
    await clearDbSession(chatId);
    await sendUnifiedWelcomeMenu(chatId, user);
    return;
  }
  if (command === "submenu" || command === "subs") {
    clearSession(chatId);
    await clearDbSession(chatId);
    await sendSubscriptionSectionMenu(chatId, user);
    return;
  }
  const expenseHandled = await executeExpenseCommand(chatId, user, command, rawArgs);
  if (expenseHandled) {
    return;
  }
  if (command === "add" || command === "addsub" || command === "new") {
    clearSession(chatId);
    await clearDbSession(chatId);
    if (command === "add" && !rawArgs.trim()) {
      await sendTelegramMessage({
        chatId,
        text: "What would you like to add?\n\nQuick examples:\n\u2022 /add 250 food pizza\n\u2022 /add 500 petrol\n\u2022 /add Netflix 649 monthly",
        inlineKeyboard: [
          [
            { text: "\u2795 Add Expense", callback_data: "exp:add" },
            { text: "\u{1F504} Add Subscription", callback_data: "cmd:addsub" }
          ],
          [{ text: "\u{1F3E0} Menu", callback_data: "cmd:menu" }]
        ]
      });
      return;
    }
    if (rawArgs.trim().length > 0) {
      const parsed = tryParseQuickAddArgs(rawArgs, user);
      if (parsed.ok) {
        const session2 = {
          kind: "add",
          step: "confirm",
          userId: user.id,
          expiresAt: Date.now() + WIZARD_TTL_MS,
          draft: parsed.draft
        };
        setSession(chatId, session2);
        await promptWizardStep(chatId, user, session2);
        return;
      }
      await sendTelegramMessage({
        chatId,
        text: `${parsed.error}

Example: /add Spotify 119 monthly 2027-02-01 Music
Or follow the guided steps below:`
      });
    }
    const session = {
      kind: "add",
      step: "name",
      userId: user.id,
      expiresAt: Date.now() + WIZARD_TTL_MS,
      draft: {}
    };
    setSession(chatId, session);
    await promptWizardStep(chatId, user, session);
    return;
  }
  if (command === "help") {
    await sendTelegramMessage({
      chatId,
      text: [
        "YaadRakho Bot \u2014 Complete Commands",
        "",
        "Expenses & Budgets:",
        "/dashboard \u2014 Live overview & Safe to Spend",
        "/add 250 food pizza \u2014 Quick expense entry",
        "/expenses \u2014 Browse, edit & delete expenses",
        "/today \xB7 /yesterday \xB7 /weekly \xB7 /monthly",
        "/budget \xB7 /setbudget 15000 \xB7 /setcategory food 5000",
        "/balance \xB7 /daily \xB7 /savings \xB7 /prediction",
        "/canibuy 2500 headphones \u2014 Affordability check",
        "/payment \xB7 /recurring \xB7 /top \xB7 /compare \xB7 /undo",
        "/export \u2014 Download CSV report in chat",
        "/setalert 80 \xB7 /largeexpense 2000",
        "",
        "Subscriptions (Preserved):",
        "/addsub \u2014 Add a subscription wizard",
        "/subscriptions \xB7 /upcoming \xB7 /dates \xB7 /paused",
        "/summary \xB7 /alerts \xB7 /search \xB7 /testalert",
        "/settings \xB7 /stop \xB7 /enable \xB7 /cancel",
        "",
        'Quick Tip: Send "250 pizza" or "\u20B9200 coffee" anytime for instant expense confirmation, or type a plan name like "Netflix".'
      ].join("\n"),
      inlineKeyboard: [
        [
          { text: "\u{1F4B8} Expense Tracker", callback_data: "nav:expenses" },
          { text: "\u{1F504} Subscription Tracker", callback_data: "nav:subscriptions" }
        ],
        [{ text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }]
      ]
    });
    return;
  }
  if (command === "summary") {
    const sorted = [...activeSubs].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
    const nextSub = sorted[0] ?? null;
    const catTotals = /* @__PURE__ */ new Map();
    for (const s of activeSubs) {
      if (s.currency !== user.preferredCurrency) continue;
      catTotals.set(s.category, (catTotals.get(s.category) ?? 0) + getMonthlyEquivalentPaise(s));
    }
    const topCat = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1])[0];
    const nextDays = nextSub ? diffDaysDateOnly(nextSub.nextRenewalDate, today) : null;
    await sendTelegramMessage({
      chatId,
      text: [
        "YaadRakho Executive Summary",
        "",
        `Monthly Burn: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}`,
        `Yearly Estimate: ${formatCurrencyFromPaise(summary.totalYearlyExpensesPaise, summary.currency)}`,
        `Active Plans: ${summary.activeCount} (${summary.pausedCount} paused)`,
        `Due in Next 7 Days: ${summary.upcoming7DaysCount} (${formatCurrencyFromPaise(summary.upcoming7DaysTotalPaise, summary.currency)})`,
        topCat ? `Top Category: ${topCat[0]} (${formatCurrencyFromPaise(Math.round(topCat[1]), summary.currency, true)}/mo)` : "Top Category: None yet",
        nextSub ? `Next Renewal: ${nextSub.subscriptionName} on ${formatReadableShortDate(nextSub.nextRenewalDate)} (${nextDays === 0 ? "Today" : nextDays === 1 ? "Tomorrow" : nextDays && nextDays < 0 ? `${Math.abs(nextDays)}d overdue` : `in ${nextDays}d`})` : "Next Renewal: None scheduled"
      ].join("\n"),
      inlineKeyboard: [
        [
          { text: "+ Add Subscription", callback_data: "cmd:add" },
          { text: "Renewal Dates", callback_data: "cmd:dates" }
        ],
        [
          { text: "By Category", callback_data: "cmd:category" },
          { text: "\u2B05\uFE0F Subscription Menu", callback_data: "nav:subscriptions" }
        ],
        [{ text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }]
      ]
    });
    return;
  }
  if (command === "category" || command === "categories") {
    const catTotals = /* @__PURE__ */ new Map();
    for (const s of activeSubs) {
      const prev = catTotals.get(s.category) ?? { paise: 0, count: 0 };
      catTotals.set(s.category, {
        paise: prev.paise + getMonthlyEquivalentPaise(s),
        count: prev.count + 1
      });
    }
    if (catTotals.size === 0) {
      await sendTelegramMessage({
        chatId,
        text: "No active subscriptions yet. Tap + Add Subscription to start tracking.",
        inlineKeyboard: [[{ text: "+ Add Subscription", callback_data: "cmd:add" }]]
      });
      return;
    }
    const entries = Array.from(catTotals.entries()).sort((a, b) => b[1].paise - a[1].paise);
    const lines = entries.map(
      ([cat, v]) => `\u2022 ${cat} (${v.count}): ${formatCurrencyFromPaise(Math.round(v.paise), user.preferredCurrency, true)}/mo`
    );
    const kb = [];
    for (let i = 0; i < entries.length; i += 2) {
      const row = [];
      for (const [cat] of entries.slice(i, i + 2)) {
        const idx = CATEGORIES.indexOf(cat);
        if (idx >= 0) {
          row.push({ text: cat, callback_data: `cat:${idx}` });
        }
      }
      if (row.length) kb.push(row);
    }
    kb.push([{ text: "Main Menu", callback_data: "cmd:menu" }]);
    await sendTelegramMessage({
      chatId,
      text: ["Spending by Category", "", ...lines, "", "Tap a category to view its subscriptions:"].join("\n"),
      inlineKeyboard: kb
    });
    return;
  }
  if (command === "search") {
    const q = rawArgs.trim().toLowerCase();
    if (!q) {
      await sendTelegramMessage({
        chatId,
        text: "Type /search followed by a name or category.\nExample: /search Netflix or /search Cloud",
        inlineKeyboard: [[{ text: "All Subscriptions", callback_data: "cmd:subscriptions" }]]
      });
      return;
    }
    const matches = allSubs.filter(
      (s) => s.subscriptionName.toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || (s.notes ?? "").toLowerCase().includes(q)
    );
    if (matches.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: `No subscriptions matched "${rawArgs.trim()}". Want to add it now?`,
        inlineKeyboard: [
          [{ text: "+ Add Subscription", callback_data: "cmd:add" }],
          [{ text: "Main Menu", callback_data: "cmd:menu" }]
        ]
      });
      return;
    }
    const lines = matches.map(
      (s, i) => `${i + 1}. ${s.subscriptionName} (${s.status}) \u2014 ${formatCurrencyFromPaise(s.amountPaise, s.currency)} \xB7 ${formatReadableShortDate(s.nextRenewalDate)}`
    );
    const kb = matches.slice(0, 6).map((s) => [
      { text: `${s.subscriptionName} Details`, callback_data: `sub:${s.id}` }
    ]);
    kb.push([{ text: "Main Menu", callback_data: "cmd:menu" }]);
    await sendTelegramMessage({
      chatId,
      text: [`Search Results for "${rawArgs.trim()}" (${matches.length})`, "", ...lines].join("\n"),
      inlineKeyboard: kb
    });
    return;
  }
  if (command === "export" || command === "exportsubs") {
    const headers = [
      "Name",
      "Category",
      "Amount (INR)",
      "Currency",
      "Billing Cycle",
      "Next Renewal Date",
      "Status",
      "Payment Method",
      "Auto Renewal",
      "Notes"
    ];
    const csvLines = [headers.map(escapeCsvCell2).join(",")];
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
          s.paymentMethod || "",
          s.autoRenewal ? "Enabled" : "Disabled",
          s.notes || ""
        ].map(escapeCsvCell2).join(",")
      );
    }
    const docRes = await sendTelegramDocument({
      chatId,
      filename: `yaadrakho-subscriptions-${today}.csv`,
      content: csvLines.join("\n"),
      caption: `YaadRakho export: ${allSubs.length} subscription(s) | Monthly burn: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}`
    });
    if (!docRes.ok) {
      await sendTelegramMessage({
        chatId,
        text: `Could not attach CSV file (${docRes.error || "unknown error"}). Use Export CSV on the Settings page.`,
        inlineKeyboard: [[{ text: "Main Menu", callback_data: "cmd:menu" }]]
      });
    }
    return;
  }
  if (command === "testalert") {
    const target = [...activeSubs].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate))[0];
    if (!target) {
      await sendTelegramMessage({
        chatId,
        text: "Add an active subscription first, then run /testalert to preview your live renewal notification.",
        inlineKeyboard: [[{ text: "+ Add Subscription", callback_data: "cmd:add" }]]
      });
      return;
    }
    const daysRem = diffDaysDateOnly(target.nextRenewalDate, today);
    const { text: text2, inlineKeyboard } = buildReminderMessage({
      fullName: user.fullName,
      subscriptionName: target.subscriptionName,
      amountPaise: target.amountPaise,
      currency: target.currency,
      billingCycle: target.billingCycle,
      category: target.category,
      nextRenewalDate: target.nextRenewalDate,
      daysRemaining: daysRem,
      autoRenewal: target.autoRenewal,
      reminderType: "demo",
      daysBefore: daysRem,
      label: "On-demand preview from /testalert",
      isDemo: true,
      subscriptionId: target.id
    });
    await sendTelegramMessage({ chatId, text: text2, inlineKeyboard });
    return;
  }
  if (command === "stop") {
    await db.update(users).set({ telegramNotificationsEnabled: false, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(users.id, user.id));
    await sendTelegramMessage({
      chatId,
      text: "Telegram notifications are now paused for your YaadRakho account. You can re-enable them anytime in Settings.",
      inlineKeyboard: [[{ text: "Resume in Menu", callback_data: "cmd:enable" }]]
    });
    return;
  }
  if (command === "enable") {
    await db.update(users).set({ telegramNotificationsEnabled: true, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(users.id, user.id));
    await sendTelegramMessage({
      chatId,
      text: "Telegram notifications are enabled again! You will receive reminders as scheduled.",
      inlineKeyboard: buildMainMenuKeyboard()
    });
    return;
  }
  if (command === "settings") {
    const tzAbbr = getTimezoneAbbr(user.timezone);
    const kb = [
      [
        user.telegramNotificationsEnabled ? { text: "Pause Alerts", callback_data: "cmd:stop" } : { text: "Enable Alerts", callback_data: "cmd:enable" },
        { text: "Back to Menu", callback_data: "cmd:menu" }
      ]
    ];
    if (cfg.appBaseUrl && isSafeHttpUrl(cfg.appBaseUrl)) {
      kb.push([{ text: "Manage in Dashboard", url: cfg.appBaseUrl }]);
    }
    await sendTelegramMessage({
      chatId,
      text: [
        "Your YaadRakho Settings",
        "",
        `Telegram Alerts: ${user.telegramNotificationsEnabled ? "Enabled" : "Paused"}`,
        `Time Zone: ${user.timezone} (${tzAbbr})`,
        `Default Time: ${user.defaultReminderTime}`,
        `Default Reminder Days: ${(user.defaultReminderDays ?? [7]).join(", ")} day(s) before`,
        `Tracked Active Plans: ${activeSubs.length}`
      ].join("\n"),
      inlineKeyboard: kb
    });
    return;
  }
  if (command === "monthly") {
    const catTotals = /* @__PURE__ */ new Map();
    for (const s of activeSubs) {
      if (s.currency !== user.preferredCurrency) continue;
      catTotals.set(s.category, (catTotals.get(s.category) ?? 0) + getMonthlyEquivalentPaise(s));
    }
    const catLines = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1]).map(
      ([cat, paise]) => `\u2022 ${cat}: ${formatCurrencyFromPaise(Math.round(paise), user.preferredCurrency, true)}/mo`
    );
    await sendTelegramMessage({
      chatId,
      text: [
        `Total Monthly Burn: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}`,
        `Active Subscriptions: ${summary.activeCount}`,
        "",
        "Category Breakdown:",
        ...catLines.length ? catLines : ["\u2022 No active plans yet."]
      ].join("\n"),
      inlineKeyboard: [
        [
          { text: "Yearly Cost", callback_data: "cmd:yearly" },
          { text: "Renewal Dates", callback_data: "cmd:dates" }
        ],
        [{ text: "Main Menu", callback_data: "cmd:menu" }]
      ]
    });
    return;
  }
  if (command === "yearly") {
    await sendTelegramMessage({
      chatId,
      text: [
        `Estimated Yearly Expenses: ${formatCurrencyFromPaise(summary.totalYearlyExpensesPaise, summary.currency)}`,
        `Monthly Equivalent: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}/mo`,
        `Active Plans: ${summary.activeCount} (${pausedSubs.length} paused)`
      ].join("\n"),
      inlineKeyboard: [
        [
          { text: "Monthly Burn", callback_data: "cmd:monthly" },
          { text: "Upcoming (7d)", callback_data: "cmd:upcoming" }
        ],
        [{ text: "Main Menu", callback_data: "cmd:menu" }]
      ]
    });
    return;
  }
  if (command === "paused") {
    if (pausedSubs.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: "You have no paused subscriptions right now.",
        inlineKeyboard: [[{ text: "Main Menu", callback_data: "cmd:menu" }]]
      });
      return;
    }
    const lines = pausedSubs.map(
      (s, i) => `${i + 1}. ${s.subscriptionName} \u2014 ${formatCurrencyFromPaise(s.amountPaise, s.currency)}/${s.billingCycle === "yearly" ? "yr" : "mo"}`
    );
    const kb = pausedSubs.slice(0, 6).map((s) => [
      { text: `Manage ${s.subscriptionName}`, callback_data: `sub:${s.id}` }
    ]);
    kb.push([
      { text: "\u2B05\uFE0F Subscription Menu", callback_data: "nav:subscriptions" },
      { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
    ]);
    await sendTelegramMessage({
      chatId,
      text: [
        `Paused Subscriptions (${pausedSubs.length})`,
        "(Excluded from monthly burn & reminders)",
        "",
        ...lines
      ].join("\n"),
      inlineKeyboard: kb
    });
    return;
  }
  if (command === "alerts") {
    const upcomingRems = await db.select({
      id: reminders.id,
      subscriptionName: subscriptions.subscriptionName,
      scheduledDateTime: reminders.scheduledDateTime,
      label: reminders.label,
      isDemo: reminders.isDemo
    }).from(reminders).leftJoin(subscriptions, eq4(reminders.subscriptionId, subscriptions.id)).where(and3(eq4(reminders.userId, user.id), eq4(reminders.status, "pending"))).orderBy(asc2(reminders.scheduledDateTime)).limit(10);
    if (upcomingRems.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: "No pending Telegram alerts are scheduled yet. Add or edit a subscription to configure reminder times.",
        inlineKeyboard: [[{ text: "Main Menu", callback_data: "cmd:menu" }]]
      });
      return;
    }
    const lines = upcomingRems.map(
      (r, i) => `${i + 1}. ${r.subscriptionName || "Subscription"}${r.isDemo ? " (Demo)" : ""}
   ${formatDateTimeInTz(
        r.scheduledDateTime,
        user.timezone
      )}${r.label ? ` \u2014 ${r.label}` : ""}`
    );
    await sendTelegramMessage({
      chatId,
      text: ["Upcoming Scheduled Alerts", "", ...lines].join("\n"),
      inlineKeyboard: [[{ text: "Main Menu", callback_data: "cmd:menu" }]]
    });
    return;
  }
  if (command === "today") {
    const dueToday = activeSubs.filter((s) => diffDaysDateOnly(s.nextRenewalDate, today) === 0);
    if (dueToday.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: "No subscriptions are due today!",
        inlineKeyboard: [
          [{ text: "Check Next 7 Days", callback_data: "cmd:upcoming" }],
          [{ text: "Main Menu", callback_data: "cmd:menu" }]
        ]
      });
      return;
    }
    const total = dueToday.reduce((acc, s) => acc + s.amountPaise, 0);
    const lines = dueToday.map(
      (s, i) => `${i + 1}. ${s.subscriptionName} \u2014 ${formatCurrencyFromPaise(s.amountPaise, s.currency)}`
    );
    const kb = dueToday.slice(0, 6).map((s) => [
      { text: `Mark ${s.subscriptionName} Renewed`, callback_data: `renew:${s.id}` }
    ]);
    kb.push([{ text: "Main Menu", callback_data: "cmd:menu" }]);
    await sendTelegramMessage({
      chatId,
      text: [
        "Subscriptions Due Today",
        "",
        ...lines,
        "",
        `Total Due Today: ${formatCurrencyFromPaise(total, user.preferredCurrency)}`
      ].join("\n"),
      inlineKeyboard: kb
    });
    return;
  }
  if (command === "upcoming") {
    const upcoming = activeSubs.map((s) => ({ sub: s, days: diffDaysDateOnly(s.nextRenewalDate, today) })).filter((x) => x.days >= 0 && x.days <= 7).sort((a, b) => a.days - b.days);
    if (upcoming.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: "No renewals are due in the next 7 days.",
        inlineKeyboard: [
          [{ text: "View All Dates", callback_data: "cmd:dates" }],
          [
            { text: "\u2B05\uFE0F Subscription Menu", callback_data: "nav:subscriptions" },
            { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
          ]
        ]
      });
      return;
    }
    const total = upcoming.reduce((acc, x) => acc + x.sub.amountPaise, 0);
    const lines = upcoming.map(
      (x, i) => `${i + 1}. ${x.sub.subscriptionName}
   ${formatCurrencyFromPaise(x.sub.amountPaise, x.sub.currency)} \u2014 ${x.days === 0 ? "Due today" : x.days === 1 ? "1 day remaining" : `${x.days} days remaining`} (${formatReadableShortDate(x.sub.nextRenewalDate)})`
    );
    const kb = upcoming.slice(0, 5).map((x) => [
      { text: `${x.sub.subscriptionName} Details`, callback_data: `sub:${x.sub.id}` }
    ]);
    kb.push([
      { text: "\u2B05\uFE0F Subscription Menu", callback_data: "nav:subscriptions" },
      { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
    ]);
    await sendTelegramMessage({
      chatId,
      text: [
        "Upcoming Renewals (Next 7 Days)",
        "",
        ...lines,
        "",
        `Total Upcoming Payments: ${formatCurrencyFromPaise(total, user.preferredCurrency)}`
      ].join("\n"),
      inlineKeyboard: kb
    });
    return;
  }
  if (command === "dates") {
    if (activeSubs.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: "You have no active subscriptions tracked yet.",
        inlineKeyboard: [[{ text: "Main Menu", callback_data: "cmd:menu" }]]
      });
      return;
    }
    const sorted = [...activeSubs].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
    const lines = sorted.map((s, i) => {
      const days = diffDaysDateOnly(s.nextRenewalDate, today);
      const badge = days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `in ${days}d`;
      return `${i + 1}. ${s.subscriptionName}
   Date: ${formatReadableDate(s.nextRenewalDate)} (${badge}) \u2014 ${formatCurrencyFromPaise(s.amountPaise, s.currency)}`;
    });
    const kb = [];
    for (let i = 0; i < Math.min(sorted.length, 8); i += 2) {
      const row = [
        { text: sorted[i].subscriptionName, callback_data: `sub:${sorted[i].id}` }
      ];
      if (sorted[i + 1]) {
        row.push({ text: sorted[i + 1].subscriptionName, callback_data: `sub:${sorted[i + 1].id}` });
      }
      kb.push(row);
    }
    kb.push([
      { text: "\u2B05\uFE0F Subscription Menu", callback_data: "nav:subscriptions" },
      { text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }
    ]);
    await sendTelegramMessage({
      chatId,
      text: ["Renewal Dates (Sorted by Nearest)", "", ...lines, "", "Tap any subscription below for full details:"].join("\n"),
      inlineKeyboard: kb
    });
    return;
  }
  if (command === "subscriptions") {
    if (activeSubs.length === 0) {
      await sendTelegramMessage({
        chatId,
        text: "You have no active subscriptions tracked yet.",
        inlineKeyboard: [[{ text: "Main Menu", callback_data: "cmd:menu" }]]
      });
      return;
    }
    const sorted = [...activeSubs].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
    const lines = sorted.map(
      (s, i) => `${i + 1}. ${s.subscriptionName} \u2014 ${formatCurrencyFromPaise(s.amountPaise, s.currency)}/${s.billingCycle === "yearly" ? "yr" : "mo"} (${formatReadableShortDate(s.nextRenewalDate)})`
    );
    const kb = [];
    for (let i = 0; i < Math.min(sorted.length, 8); i += 2) {
      const row = [
        { text: sorted[i].subscriptionName, callback_data: `sub:${sorted[i].id}` }
      ];
      if (sorted[i + 1]) {
        row.push({ text: sorted[i + 1].subscriptionName, callback_data: `sub:${sorted[i + 1].id}` });
      }
      kb.push(row);
    }
    kb.push([
      { text: "\u{1F5D3} Renewal Dates", callback_data: "cmd:dates" },
      { text: "\u2B05\uFE0F Subscription Menu", callback_data: "nav:subscriptions" }
    ]);
    kb.push([{ text: "\u{1F3E0} Main Menu", callback_data: "cmd:menu" }]);
    await sendTelegramMessage({
      chatId,
      text: [
        `Active Subscriptions (${sorted.length})`,
        `Monthly Burn: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}`,
        "",
        ...lines,
        "",
        "Tap a plan below to inspect date, pause, or mark renewed:"
      ].join("\n"),
      inlineKeyboard: kb
    });
    return;
  }
  const matched = allSubs.find(
    (s) => s.subscriptionName.toLowerCase().includes(rawCommand.trim().toLowerCase()) && rawCommand.trim().length >= 2
  );
  if (matched) {
    await sendSubscriptionDetailCard(chatId, user, matched);
    return;
  }
  const quickExpenseHandled = await tryHandlePlainQuickExpense(chatId, user, rawCommand);
  if (quickExpenseHandled) {
    return;
  }
  await sendUnifiedWelcomeMenu(chatId, user);
}
async function sendSubscriptionSectionMenu(chatId, user) {
  const allSubs = await fetchUserActiveAndPausedSubs(user.id);
  const activeSubs = allSubs.filter((s) => s.status === "active");
  const pausedSubs = allSubs.filter((s) => s.status === "paused");
  const summary = calculateDashboardSummary(allSubs, user.timezone, user.preferredCurrency);
  const today = getTodayInTimezone(user.timezone);
  const sorted = [...activeSubs].sort((a, b) => a.nextRenewalDate.localeCompare(b.nextRenewalDate));
  const nextSub = sorted[0] ?? null;
  const nextDays = nextSub ? diffDaysDateOnly(nextSub.nextRenewalDate, today) : null;
  const nextLine = nextSub ? `Next Renewal: ${nextSub.subscriptionName} (${formatReadableShortDate(nextSub.nextRenewalDate)} \xB7 ${nextDays === 0 ? "Today" : nextDays === 1 ? "Tomorrow" : nextDays && nextDays < 0 ? `${Math.abs(nextDays)}d overdue` : `in ${nextDays}d`})` : "Next Renewal: None scheduled";
  await sendTelegramMessage({
    chatId,
    text: [
      "\u{1F504} Subscription Tracker",
      "\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500",
      `\u{1F4CB} Active Plans: ${summary.activeCount} (${pausedSubs.length} paused)`,
      `\u{1F525} Monthly Burn: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, summary.currency, true)}/mo`,
      `\u{1F4C5} Yearly Estimate: ${formatCurrencyFromPaise(summary.totalYearlyExpensesPaise, summary.currency)}`,
      `\u23F0 Due in 7 Days: ${summary.upcoming7DaysCount} (${formatCurrencyFromPaise(summary.upcoming7DaysTotalPaise, summary.currency)})`,
      nextLine,
      "",
      "Choose a Subscription Tracker action:"
    ].join("\n"),
    inlineKeyboard: [
      [
        { text: "\u2795 Add Subscription", callback_data: "cmd:addsub" },
        { text: "\u{1F4CB} All Subscriptions", callback_data: "cmd:subscriptions" }
      ],
      [
        { text: "\u23F0 Upcoming (7d)", callback_data: "cmd:upcoming" },
        { text: "\u{1F5D3} Renewal Dates", callback_data: "cmd:dates" }
      ],
      [
        { text: "\u{1F4B0} Spending Summary", callback_data: "cmd:summary" },
        { text: "\u23F8 Paused Plans", callback_data: "cmd:paused" }
      ],
      [
        { text: "\u{1F514} Reminders", callback_data: "cmd:alerts" },
        { text: "\u{1F4E4} Export CSV", callback_data: "cmd:exportsubs" }
      ],
      [{ text: "\u{1F4B8} Switch to Expenses", callback_data: "nav:expenses" }],
      [{ text: "\u2B05\uFE0F Back to Main Menu", callback_data: "cmd:menu" }]
    ]
  });
}
async function sendSubscriptionDetailCard(chatId, user, sub) {
  const today = getTodayInTimezone(user.timezone);
  const days = diffDaysDateOnly(sub.nextRenewalDate, today);
  const daysLabel = days < 0 ? `${Math.abs(days)} day(s) overdue` : days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `${days} days remaining`;
  const [nextRem] = await db.select().from(reminders).where(and3(eq4(reminders.subscriptionId, sub.id), eq4(reminders.status, "pending"))).orderBy(asc2(reminders.scheduledDateTime)).limit(1);
  const text2 = [
    `${sub.subscriptionName} \u2014 Subscription Details`,
    "",
    `Amount: ${formatCurrencyFromPaise(sub.amountPaise, sub.currency)} (${sub.billingCycle === "yearly" ? "Yearly" : "Monthly"})`,
    `Category: ${sub.category}`,
    `Status: ${sub.status === "active" ? "Active" : "Paused"}`,
    `Next Renewal Date: ${formatReadableDate(sub.nextRenewalDate)}`,
    `Remaining: ${daysLabel}`,
    `Auto-Renewal: ${sub.autoRenewal ? "Enabled" : "Disabled"}`,
    `Payment Method: ${sub.paymentMethod || "Unspecified"}`,
    `Next Alert: ${nextRem ? formatDateTimeInTz(nextRem.scheduledDateTime, user.timezone) : sub.remindersEnabled ? "None pending" : "Disabled"}`,
    ...sub.notes ? ["", `Notes: ${sub.notes}`] : []
  ].join("\n");
  const kb = [
    [
      { text: "Mark as Renewed", callback_data: `renew:${sub.id}` },
      sub.status === "active" ? { text: "Pause Tracking", callback_data: `toggle:${sub.id}` } : { text: "Resume Tracking", callback_data: `toggle:${sub.id}` }
    ],
    [
      { text: "Edit Amount", callback_data: `editamt:${sub.id}` },
      { text: "Edit Date", callback_data: `editdate:${sub.id}` }
    ],
    [
      {
        text: sub.autoRenewal ? "Auto-Renew: ON" : "Auto-Renew: OFF",
        callback_data: `editauto:${sub.id}`
      },
      { text: "Preview Alert", callback_data: `alertsub:${sub.id}` }
    ],
    [
      { text: "Delete Plan", callback_data: `delask:${sub.id}` },
      { text: "All Dates", callback_data: "cmd:dates" }
    ],
    [{ text: "Main Menu", callback_data: "cmd:menu" }]
  ];
  await sendTelegramMessage({ chatId, text: text2, inlineKeyboard: kb });
}
async function processTelegramWebhookUpdate(update) {
  const updId = update["update_id"];
  const isNewUpdate = await claimTelegramUpdate(updId);
  if (!isNewUpdate) {
    return;
  }
  const callbackQuery = update["callback_query"];
  if (callbackQuery?.id && callbackQuery.data && callbackQuery.message?.chat?.id !== void 0) {
    const chatId2 = String(callbackQuery.message.chat.id);
    const data = callbackQuery.data;
    const [conn2] = await db.select().from(telegramConnections).where(
      and3(
        eq4(telegramConnections.telegramChatId, chatId2),
        eq4(telegramConnections.connectionStatus, "connected")
      )
    ).limit(1);
    if (!conn2) {
      await answerCallbackQuery(callbackQuery.id, "Connect your YaadRakho account first.");
      return;
    }
    const [user2] = await db.select().from(users).where(eq4(users.id, conn2.userId)).limit(1);
    if (!user2) {
      await answerCallbackQuery(callbackQuery.id, "Account not found.");
      return;
    }
    if (data === "nav:subscriptions") {
      clearSession(chatId2);
      await clearDbSession(chatId2);
      await answerCallbackQuery(callbackQuery.id);
      await sendSubscriptionSectionMenu(chatId2, user2);
      return;
    }
    if (data === "nav:expenses" || data.startsWith("exp:") || data.startsWith("bud:") || data.startsWith("rpt:") || data.startsWith("alrt:") || data.startsWith("buy:") || data.startsWith("rec:")) {
      const handled = await handleExpenseCallback({
        chatId: chatId2,
        user: user2,
        callbackId: callbackQuery.id,
        data
      });
      if (handled) return;
    }
    if (data === "wiz:cancel") {
      clearSession(chatId2);
      await clearDbSession(chatId2);
      await answerCallbackQuery(callbackQuery.id, "Cancelled");
      await sendSubscriptionSectionMenu(chatId2, user2);
      return;
    }
    if (data.startsWith("wiz:")) {
      const session = getActiveSession(chatId2, user2.id);
      if (!session || session.kind !== "add") {
        await answerCallbackQuery(callbackQuery.id, "Session expired. Tap + Add to start again.");
        return;
      }
      if (data.startsWith("wiz:name:")) {
        const idx = Number(data.slice("wiz:name:".length));
        const picked = POPULAR_SUB_NAMES[idx];
        if (!picked) {
          await answerCallbackQuery(callbackQuery.id, "Invalid choice.");
          return;
        }
        session.draft.name = picked;
        session.draft.category = guessCategoryFromName(picked);
        session.step = "amount";
        setSession(chatId2, session);
        await answerCallbackQuery(callbackQuery.id, picked);
        await promptWizardStep(chatId2, user2, session);
        return;
      }
      if (data.startsWith("wiz:amt:")) {
        const rupees = Number(data.slice("wiz:amt:".length));
        const paise = Math.round(rupees * 100);
        if (!Number.isFinite(paise) || paise < 100) {
          await answerCallbackQuery(callbackQuery.id, "Invalid amount.");
          return;
        }
        session.draft.amountPaise = paise;
        session.step = "cycle";
        setSession(chatId2, session);
        await answerCallbackQuery(callbackQuery.id, `\u20B9${rupees}`);
        await promptWizardStep(chatId2, user2, session);
        return;
      }
      if (data.startsWith("wiz:cyc:")) {
        const cyc = data.slice("wiz:cyc:".length) === "yearly" ? "yearly" : "monthly";
        session.draft.billingCycle = cyc;
        session.step = "category";
        setSession(chatId2, session);
        await answerCallbackQuery(callbackQuery.id, cyc);
        await promptWizardStep(chatId2, user2, session);
        return;
      }
      if (data.startsWith("wiz:cat:")) {
        const idx = Number(data.slice("wiz:cat:".length));
        session.draft.category = CATEGORIES[idx] ?? "Other";
        session.step = "date";
        setSession(chatId2, session);
        await answerCallbackQuery(callbackQuery.id, session.draft.category);
        await promptWizardStep(chatId2, user2, session);
        return;
      }
      if (data.startsWith("wiz:date:")) {
        const parsed = parseFlexibleDateInput(data.slice("wiz:date:".length));
        if (!parsed) {
          await answerCallbackQuery(callbackQuery.id, "Invalid date.");
          return;
        }
        session.draft.nextRenewalDate = parsed;
        session.step = "reminders";
        setSession(chatId2, session);
        await answerCallbackQuery(callbackQuery.id, formatReadableShortDate(parsed));
        await promptWizardStep(chatId2, user2, session);
        return;
      }
      if (data.startsWith("wiz:rem:")) {
        const key = data.slice("wiz:rem:".length);
        if (key === "none") {
          session.draft.remindersEnabled = false;
          session.draft.presetDays = [];
        } else {
          session.draft.remindersEnabled = true;
          session.draft.presetDays = key.split("_").map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 0);
        }
        session.step = "confirm";
        setSession(chatId2, session);
        await answerCallbackQuery(callbackQuery.id, "Updated");
        await promptWizardStep(chatId2, user2, session);
        return;
      }
      if (data === "wiz:save") {
        const d = session.draft;
        const today = getTodayInTimezone(user2.timezone || DEFAULT_TIMEZONE);
        if (!d.name || !d.amountPaise) {
          await answerCallbackQuery(callbackQuery.id, "Missing name or amount.");
          return;
        }
        clearSession(chatId2);
        await answerCallbackQuery(callbackQuery.id, "Saving...");
        await saveDraftSubscription(chatId2, user2, {
          name: d.name,
          amountPaise: d.amountPaise,
          billingCycle: d.billingCycle ?? "monthly",
          category: d.category ?? "Other",
          nextRenewalDate: d.nextRenewalDate ?? addDaysToDateOnly(today, 30),
          presetDays: d.presetDays ?? [7, 1, 0],
          remindersEnabled: d.remindersEnabled ?? true
        });
        return;
      }
    }
    if (data.startsWith("cat:")) {
      const idx = Number(data.slice("cat:".length));
      const cat = CATEGORIES[idx];
      if (!cat) {
        await answerCallbackQuery(callbackQuery.id, "Unknown category.");
        return;
      }
      await answerCallbackQuery(callbackQuery.id, cat);
      const allSubs = await fetchUserActiveAndPausedSubs(user2.id);
      const filtered = allSubs.filter((s) => s.category === cat);
      const lines = filtered.map(
        (s, i) => `${i + 1}. ${s.subscriptionName} (${s.status}) \u2014 ${formatCurrencyFromPaise(s.amountPaise, s.currency)} \xB7 ${formatReadableShortDate(s.nextRenewalDate)}`
      );
      const kb = filtered.slice(0, 6).map((s) => [
        { text: `${s.subscriptionName} Details`, callback_data: `sub:${s.id}` }
      ]);
      kb.push([{ text: "All Categories", callback_data: "cmd:category" }, { text: "Main Menu", callback_data: "cmd:menu" }]);
      await sendTelegramMessage({
        chatId: chatId2,
        text: [`${cat} Subscriptions (${filtered.length})`, "", ...lines.length ? lines : ["None yet."]].join("\n"),
        inlineKeyboard: kb
      });
      return;
    }
    if (data.startsWith("editamt:")) {
      const subId = Number(data.slice("editamt:".length));
      const [sub] = await db.select().from(subscriptions).where(and3(eq4(subscriptions.id, subId), eq4(subscriptions.userId, user2.id))).limit(1);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, "Subscription not found.");
        return;
      }
      setSession(chatId2, {
        kind: "edit_amount",
        userId: user2.id,
        subscriptionId: sub.id,
        expiresAt: Date.now() + WIZARD_TTL_MS
      });
      await answerCallbackQuery(callbackQuery.id);
      const kb = [
        POPULAR_AMOUNTS_INR.slice(0, 4).map((a) => ({ text: `\u20B9${a}`, callback_data: `setamt:${sub.id}:${a}` })),
        POPULAR_AMOUNTS_INR.slice(4, 8).map((a) => ({ text: `\u20B9${a}`, callback_data: `setamt:${sub.id}:${a}` })),
        [{ text: "Cancel", callback_data: "wiz:cancel" }]
      ];
      await sendTelegramMessage({
        chatId: chatId2,
        text: `Edit amount for ${sub.subscriptionName}
Current: ${formatCurrencyFromPaise(sub.amountPaise, sub.currency)}

Tap a preset or type the new \u20B9 amount:`,
        inlineKeyboard: kb
      });
      return;
    }
    if (data.startsWith("setamt:")) {
      const [, idStr, amtStr] = data.split(":");
      const subId = Number(idStr);
      const paise = parsePositiveRupeesToPaise(amtStr);
      if (!Number.isInteger(subId) || paise === null) {
        await answerCallbackQuery(callbackQuery.id, "Invalid amount.");
        return;
      }
      const [updated] = await db.update(subscriptions).set({ amountPaise: paise, updatedAt: /* @__PURE__ */ new Date() }).where(and3(eq4(subscriptions.id, subId), eq4(subscriptions.userId, user2.id))).returning();
      clearSession(chatId2);
      if (!updated) {
        await answerCallbackQuery(callbackQuery.id, "Subscription not found.");
        return;
      }
      await answerCallbackQuery(callbackQuery.id, `Updated to \u20B9${amtStr}`);
      const allSubs = await fetchUserActiveAndPausedSubs(user2.id);
      const mapped = allSubs.find((s) => s.id === updated.id);
      if (mapped) await sendSubscriptionDetailCard(chatId2, user2, mapped);
      return;
    }
    if (data.startsWith("editdate:")) {
      const subId = Number(data.slice("editdate:".length));
      const [sub] = await db.select().from(subscriptions).where(and3(eq4(subscriptions.id, subId), eq4(subscriptions.userId, user2.id))).limit(1);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, "Subscription not found.");
        return;
      }
      setSession(chatId2, {
        kind: "edit_date",
        userId: user2.id,
        subscriptionId: sub.id,
        expiresAt: Date.now() + WIZARD_TTL_MS
      });
      const today = getTodayInTimezone(user2.timezone || DEFAULT_TIMEZONE);
      await answerCallbackQuery(callbackQuery.id);
      await sendTelegramMessage({
        chatId: chatId2,
        text: `Edit renewal date for ${sub.subscriptionName}
Current: ${formatReadableDate(sub.nextRenewalDate)}

Tap a quick date or type YYYY-MM-DD / DD-MM-YYYY:`,
        inlineKeyboard: [
          [
            { text: "+7 Days", callback_data: `setdate:${sub.id}:${addDaysToDateOnly(today, 7)}` },
            { text: "+15 Days", callback_data: `setdate:${sub.id}:${addDaysToDateOnly(today, 15)}` }
          ],
          [
            { text: "+30 Days", callback_data: `setdate:${sub.id}:${addDaysToDateOnly(today, 30)}` },
            { text: "+1 Year", callback_data: `setdate:${sub.id}:${addDaysToDateOnly(today, 365)}` }
          ],
          [{ text: "Cancel", callback_data: "wiz:cancel" }]
        ]
      });
      return;
    }
    if (data.startsWith("setdate:")) {
      const [, idStr, dateStr] = data.split(":");
      const subId = Number(idStr);
      const parsedDate = parseFlexibleDateInput(dateStr);
      if (!Number.isInteger(subId) || !parsedDate) {
        await answerCallbackQuery(callbackQuery.id, "Invalid date.");
        return;
      }
      const { day } = parseDateOnly(parsedDate);
      const [updated] = await db.update(subscriptions).set({ nextRenewalDate: parsedDate, originalBillingDay: day, updatedAt: /* @__PURE__ */ new Date() }).where(and3(eq4(subscriptions.id, subId), eq4(subscriptions.userId, user2.id))).returning();
      clearSession(chatId2);
      if (!updated) {
        await answerCallbackQuery(callbackQuery.id, "Subscription not found.");
        return;
      }
      await syncRemindersForSubscription({
        userId: user2.id,
        subscriptionId: updated.id,
        nextRenewalDate: updated.nextRenewalDate,
        status: updated.status,
        remindersEnabled: updated.remindersEnabled,
        reminderPreferences: updated.reminderPreferences
      });
      await answerCallbackQuery(callbackQuery.id, `Date updated: ${formatReadableShortDate(parsedDate)}`);
      const allSubs = await fetchUserActiveAndPausedSubs(user2.id);
      const mapped = allSubs.find((s) => s.id === updated.id);
      if (mapped) await sendSubscriptionDetailCard(chatId2, user2, mapped);
      return;
    }
    if (data.startsWith("editauto:")) {
      const subId = Number(data.slice("editauto:".length));
      const [sub] = await db.select().from(subscriptions).where(and3(eq4(subscriptions.id, subId), eq4(subscriptions.userId, user2.id))).limit(1);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, "Subscription not found.");
        return;
      }
      const nextAuto = !sub.autoRenewal;
      await db.update(subscriptions).set({ autoRenewal: nextAuto, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(subscriptions.id, sub.id));
      await answerCallbackQuery(callbackQuery.id, `Auto-renew ${nextAuto ? "ON" : "OFF"}`);
      const allSubs = await fetchUserActiveAndPausedSubs(user2.id);
      const mapped = allSubs.find((s) => s.id === sub.id);
      if (mapped) await sendSubscriptionDetailCard(chatId2, user2, mapped);
      return;
    }
    if (data.startsWith("alertsub:")) {
      const subId = Number(data.slice("alertsub:".length));
      const allSubs = await fetchUserActiveAndPausedSubs(user2.id);
      const sub = allSubs.find((s) => s.id === subId);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, "Subscription not found.");
        return;
      }
      await answerCallbackQuery(callbackQuery.id, "Sending alert preview...");
      const today = getTodayInTimezone(user2.timezone || DEFAULT_TIMEZONE);
      const daysRem = diffDaysDateOnly(sub.nextRenewalDate, today);
      const { text: text3, inlineKeyboard } = buildReminderMessage({
        fullName: user2.fullName,
        subscriptionName: sub.subscriptionName,
        amountPaise: sub.amountPaise,
        currency: sub.currency,
        billingCycle: sub.billingCycle,
        category: sub.category,
        nextRenewalDate: sub.nextRenewalDate,
        daysRemaining: daysRem,
        autoRenewal: sub.autoRenewal,
        reminderType: "demo",
        daysBefore: daysRem,
        label: "Preview requested from plan card",
        isDemo: true,
        subscriptionId: sub.id
      });
      await sendTelegramMessage({ chatId: chatId2, text: text3, inlineKeyboard });
      return;
    }
    if (data.startsWith("delask:")) {
      const subId = Number(data.slice("delask:".length));
      const [sub] = await db.select().from(subscriptions).where(and3(eq4(subscriptions.id, subId), eq4(subscriptions.userId, user2.id))).limit(1);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, "Subscription not found.");
        return;
      }
      await answerCallbackQuery(callbackQuery.id);
      await sendTelegramMessage({
        chatId: chatId2,
        text: `Delete "${sub.subscriptionName}"?
This permanently removes the subscription and cancels its pending reminders.`,
        inlineKeyboard: [
          [
            { text: "Yes, Delete Permanently", callback_data: `delconfirm:${sub.id}` },
            { text: "Keep Plan", callback_data: `sub:${sub.id}` }
          ]
        ]
      });
      return;
    }
    if (data.startsWith("delconfirm:")) {
      const subId = Number(data.slice("delconfirm:".length));
      const deleted = await db.delete(subscriptions).where(and3(eq4(subscriptions.id, subId), eq4(subscriptions.userId, user2.id))).returning({ name: subscriptions.subscriptionName });
      if (!deleted[0]) {
        await answerCallbackQuery(callbackQuery.id, "Already deleted.");
        return;
      }
      await answerCallbackQuery(callbackQuery.id, "Deleted");
      await sendTelegramMessage({
        chatId: chatId2,
        text: `Deleted ${deleted[0].name} and cancelled any pending reminders.`,
        inlineKeyboard: [
          [
            { text: "All Subscriptions", callback_data: "cmd:subscriptions" },
            { text: "Main Menu", callback_data: "cmd:menu" }
          ]
        ]
      });
      return;
    }
    if (data.startsWith("cmd:")) {
      clearSession(chatId2);
      await answerCallbackQuery(callbackQuery.id);
      await executeBotCommandForUser(chatId2, user2, data.slice("cmd:".length));
      return;
    }
    if (data.startsWith("sub:")) {
      const subId = Number(data.slice("sub:".length));
      const allSubs = await fetchUserActiveAndPausedSubs(user2.id);
      const sub = allSubs.find((s) => s.id === subId);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, "Subscription not found.");
        return;
      }
      await answerCallbackQuery(callbackQuery.id);
      await sendSubscriptionDetailCard(chatId2, user2, sub);
      return;
    }
    if (data.startsWith("toggle:")) {
      const subId = Number(data.slice("toggle:".length));
      const [sub] = await db.select().from(subscriptions).where(and3(eq4(subscriptions.id, subId), eq4(subscriptions.userId, user2.id))).limit(1);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, "Subscription not found.");
        return;
      }
      const nextStatus = sub.status === "active" ? "paused" : "active";
      await db.update(subscriptions).set({ status: nextStatus, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(subscriptions.id, sub.id));
      await syncRemindersForSubscription({
        userId: user2.id,
        subscriptionId: sub.id,
        nextRenewalDate: sub.nextRenewalDate,
        status: nextStatus,
        remindersEnabled: sub.remindersEnabled,
        reminderPreferences: sub.reminderPreferences
      });
      await answerCallbackQuery(
        callbackQuery.id,
        nextStatus === "paused" ? "Tracking paused" : "Tracking resumed"
      );
      await sendTelegramMessage({
        chatId: chatId2,
        text: nextStatus === "paused" ? `Paused tracking & reminders for ${sub.subscriptionName}. (Note: this does not cancel provider billing.)` : `Resumed tracking & reminders for ${sub.subscriptionName}.`,
        inlineKeyboard: [
          [{ text: `View ${sub.subscriptionName}`, callback_data: `sub:${sub.id}` }],
          [{ text: "Main Menu", callback_data: "cmd:menu" }]
        ]
      });
      return;
    }
    if (data.startsWith("renew:")) {
      const subId = Number(data.slice("renew:".length));
      if (!Number.isInteger(subId) || subId <= 0) {
        await answerCallbackQuery(callbackQuery.id, "Invalid subscription.");
        return;
      }
      const [sub] = await db.select().from(subscriptions).where(and3(eq4(subscriptions.id, subId), eq4(subscriptions.userId, user2.id))).limit(1);
      if (!sub) {
        await answerCallbackQuery(callbackQuery.id, "Subscription not found.");
        return;
      }
      const newRenewalDate = advanceRenewalDate(
        sub.nextRenewalDate,
        sub.billingCycle === "yearly" ? "yearly" : "monthly",
        sub.originalBillingDay
      );
      const paymentDate = getTodayInTimezone(user2.timezone || DEFAULT_TIMEZONE);
      await db.insert(paymentHistory).values({
        userId: user2.id,
        subscriptionId: sub.id,
        subscriptionName: sub.subscriptionName,
        amountPaise: sub.amountPaise,
        currency: sub.currency,
        paymentDate,
        previousRenewalDate: sub.nextRenewalDate,
        nextRenewalDate: newRenewalDate,
        paymentStatus: "recorded"
      });
      await recordSubscriptionRenewalAsExpense({
        userId: user2.id,
        subscriptionId: sub.id,
        subscriptionName: sub.subscriptionName,
        amountPaise: sub.amountPaise,
        currency: sub.currency,
        paymentMethod: sub.paymentMethod,
        previousRenewalDate: sub.nextRenewalDate,
        paymentDate,
        isDemo: sub.isDemo
      });
      await db.update(subscriptions).set({ nextRenewalDate: newRenewalDate, updatedAt: /* @__PURE__ */ new Date() }).where(eq4(subscriptions.id, sub.id));
      await syncRemindersForSubscription({
        userId: user2.id,
        subscriptionId: sub.id,
        nextRenewalDate: newRenewalDate,
        status: sub.status,
        remindersEnabled: sub.remindersEnabled,
        reminderPreferences: sub.reminderPreferences
      });
      await answerCallbackQuery(
        callbackQuery.id,
        `${sub.subscriptionName} renewed! Next: ${formatReadableDate(newRenewalDate)}`
      );
      await sendTelegramMessage({
        chatId: chatId2,
        text: [
          `Marked ${sub.subscriptionName} as renewed!`,
          `Payment & expense logged: ${formatCurrencyFromPaise(sub.amountPaise, sub.currency)}`,
          `Next renewal date: ${formatReadableDate(newRenewalDate)}`,
          "Upcoming reminders and Safe-to-Spend budget have been updated."
        ].join("\n"),
        inlineKeyboard: [
          [{ text: "Check Balance", callback_data: "bud:balance" }, { text: "All Dates", callback_data: "cmd:dates" }],
          [{ text: "Main Menu", callback_data: "cmd:menu" }]
        ]
      });
    }
    return;
  }
  const message = update["message"];
  if (!message?.text || message.chat?.id === void 0) {
    return;
  }
  const chatId = String(message.chat.id);
  const telegramUserId = message.from?.id !== void 0 ? String(message.from.id) : null;
  const telegramUsername = message.from?.username || message.chat.username || null;
  const text2 = message.text.trim();
  if (text2.startsWith("/start")) {
    const parts = text2.split(/\s+/);
    const token = parts[1];
    if (token) {
      const tokenHash = hashLinkToken(token);
      const now = /* @__PURE__ */ new Date();
      const [linkRow] = await db.select().from(telegramLinkTokens).where(
        and3(
          eq4(telegramLinkTokens.tokenHash, tokenHash),
          isNull(telegramLinkTokens.usedAt),
          gt(telegramLinkTokens.expiresAt, now)
        )
      ).limit(1);
      if (!linkRow) {
        await sendTelegramMessage({
          chatId,
          text: 'This connection link is invalid or has expired. Open YaadRakho \u2192 Telegram Alerts and click "Connect Telegram" to generate a new link.'
        });
        return;
      }
      const [used] = await db.update(telegramLinkTokens).set({ usedAt: now }).where(and3(eq4(telegramLinkTokens.id, linkRow.id), isNull(telegramLinkTokens.usedAt))).returning();
      if (!used) {
        await sendTelegramMessage({ chatId, text: "This connection link has already been used." });
        return;
      }
      await db.delete(telegramConnections).where(eq4(telegramConnections.telegramChatId, chatId));
      await db.delete(telegramConnections).where(eq4(telegramConnections.userId, linkRow.userId));
      await db.insert(telegramConnections).values({
        userId: linkRow.userId,
        telegramChatId: chatId,
        telegramUserId,
        telegramUsername,
        connectionStatus: "connected"
      });
      const [user2] = await db.update(users).set({
        telegramConnected: true,
        telegramNotificationsEnabled: true,
        updatedAt: now
      }).where(eq4(users.id, linkRow.userId)).returning();
      const welcomeMsg = buildWelcomeMessage({
        fullName: user2?.fullName,
        defaultDays: user2?.defaultReminderDays ?? [7],
        defaultTime: user2?.defaultReminderTime ?? DEFAULT_REMINDER_TIME,
        timezone: user2?.timezone ?? DEFAULT_TIMEZONE
      });
      const sendRes = await sendTelegramMessage({
        chatId,
        text: welcomeMsg,
        inlineKeyboard: buildMainMenuKeyboard()
      });
      await logNotification({
        userId: linkRow.userId,
        notificationType: "welcome",
        message: welcomeMsg,
        deliveryStatus: sendRes.ok ? "sent" : "failed",
        errorMessage: sendRes.error ?? null
      });
      return;
    }
    const [existingConn] = await db.select().from(telegramConnections).where(
      and3(
        eq4(telegramConnections.telegramChatId, chatId),
        eq4(telegramConnections.connectionStatus, "connected")
      )
    ).limit(1);
    if (existingConn) {
      const [u] = await db.select().from(users).where(eq4(users.id, existingConn.userId)).limit(1);
      if (u) {
        await executeBotCommandForUser(chatId, u, "menu");
        return;
      }
    }
    await sendTelegramMessage({
      chatId,
      text: 'Welcome to YaadRakho!\n\nTo link your account, open the YaadRakho web app \u2192 Telegram Alerts \u2192 click "Connect Telegram", then press START via that personal link.'
    });
    return;
  }
  const [conn] = await db.select().from(telegramConnections).where(
    and3(
      eq4(telegramConnections.telegramChatId, chatId),
      eq4(telegramConnections.connectionStatus, "connected")
    )
  ).limit(1);
  if (!conn) {
    await sendTelegramMessage({
      chatId,
      text: 'Your Telegram account is not connected to YaadRakho yet. Open YaadRakho \u2192 Telegram Alerts \u2192 click "Connect Telegram" to link it securely.'
    });
    return;
  }
  const [user] = await db.select().from(users).where(eq4(users.id, conn.userId)).limit(1);
  if (!user) return;
  if (text2.startsWith("/")) {
    const spaceIdx = text2.indexOf(" ");
    const cmdPart = spaceIdx === -1 ? text2 : text2.slice(0, spaceIdx);
    const argsPart = spaceIdx === -1 ? "" : text2.slice(spaceIdx + 1).trim();
    if (!cmdPart.toLowerCase().startsWith("/cancel")) {
      clearSession(chatId);
      await clearDbSession(chatId);
    }
    await executeBotCommandForUser(chatId, user, cmdPart, argsPart);
    return;
  }
  const expSessionConsumed = await handleExpenseSessionText(chatId, user, text2);
  if (expSessionConsumed) {
    return;
  }
  const activeSession = getActiveSession(chatId, user.id);
  if (activeSession) {
    if (activeSession.kind === "edit_amount") {
      const paise = parsePositiveRupeesToPaise(text2);
      if (paise === null) {
        await sendTelegramMessage({
          chatId,
          text: "Please send a valid amount in \u20B9 (e.g. 499 or 1299.50), or type /cancel."
        });
        return;
      }
      const [updated] = await db.update(subscriptions).set({ amountPaise: paise, updatedAt: /* @__PURE__ */ new Date() }).where(and3(eq4(subscriptions.id, activeSession.subscriptionId), eq4(subscriptions.userId, user.id))).returning();
      clearSession(chatId);
      if (updated) {
        const allSubs = await fetchUserActiveAndPausedSubs(user.id);
        const mapped = allSubs.find((s) => s.id === updated.id);
        if (mapped) await sendSubscriptionDetailCard(chatId, user, mapped);
      }
      return;
    }
    if (activeSession.kind === "edit_date") {
      const parsedDate = parseFlexibleDateInput(text2);
      if (!parsedDate) {
        await sendTelegramMessage({
          chatId,
          text: "Please send a valid date like 2027-01-30 or 30-01-2027, or type /cancel."
        });
        return;
      }
      const { day } = parseDateOnly(parsedDate);
      const [updated] = await db.update(subscriptions).set({ nextRenewalDate: parsedDate, originalBillingDay: day, updatedAt: /* @__PURE__ */ new Date() }).where(and3(eq4(subscriptions.id, activeSession.subscriptionId), eq4(subscriptions.userId, user.id))).returning();
      clearSession(chatId);
      if (updated) {
        await syncRemindersForSubscription({
          userId: user.id,
          subscriptionId: updated.id,
          nextRenewalDate: updated.nextRenewalDate,
          status: updated.status,
          remindersEnabled: updated.remindersEnabled,
          reminderPreferences: updated.reminderPreferences
        });
        const allSubs = await fetchUserActiveAndPausedSubs(user.id);
        const mapped = allSubs.find((s) => s.id === updated.id);
        if (mapped) await sendSubscriptionDetailCard(chatId, user, mapped);
      }
      return;
    }
    if (activeSession.kind === "add") {
      if (activeSession.step === "name") {
        const cleanName = text2.trim().slice(0, 120);
        if (cleanName.length < 1) {
          await sendTelegramMessage({ chatId, text: "Enter a subscription name (or type /cancel)." });
          return;
        }
        activeSession.draft.name = cleanName;
        activeSession.draft.category = guessCategoryFromName(cleanName);
        activeSession.step = "amount";
        setSession(chatId, activeSession);
        await promptWizardStep(chatId, user, activeSession);
        return;
      }
      if (activeSession.step === "amount") {
        const paise = parsePositiveRupeesToPaise(text2);
        if (paise === null) {
          await sendTelegramMessage({
            chatId,
            text: "Enter a valid \u20B9 amount between 1 and 10,00,000 (e.g. 649 or 1499), or tap a button above."
          });
          return;
        }
        activeSession.draft.amountPaise = paise;
        activeSession.step = "cycle";
        setSession(chatId, activeSession);
        await promptWizardStep(chatId, user, activeSession);
        return;
      }
      if (activeSession.step === "cycle") {
        const low = text2.toLowerCase();
        activeSession.draft.billingCycle = low.startsWith("y") || low.startsWith("a") ? "yearly" : "monthly";
        activeSession.step = "category";
        setSession(chatId, activeSession);
        await promptWizardStep(chatId, user, activeSession);
        return;
      }
      if (activeSession.step === "category") {
        const match = CATEGORIES.find((c) => c.toLowerCase().includes(text2.toLowerCase()));
        activeSession.draft.category = match ?? "Other";
        activeSession.step = "date";
        setSession(chatId, activeSession);
        await promptWizardStep(chatId, user, activeSession);
        return;
      }
      if (activeSession.step === "date") {
        const parsedDate = parseFlexibleDateInput(text2);
        if (!parsedDate) {
          await sendTelegramMessage({
            chatId,
            text: "Send a valid date like 2027-01-30 or 30-01-2027, or tap one of the quick buttons above."
          });
          return;
        }
        activeSession.draft.nextRenewalDate = parsedDate;
        activeSession.step = "reminders";
        setSession(chatId, activeSession);
        await promptWizardStep(chatId, user, activeSession);
        return;
      }
    }
  }
  await executeBotCommandForUser(chatId, user, text2);
}
async function setupTelegramWebhook(targetBaseUrl) {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    return { ok: false, error: "TELEGRAM_BOT_TOKEN is not set in Settings > Secrets." };
  }
  const base = (targetBaseUrl || cfg.appBaseUrl).replace(/\/$/, "");
  if (!base || !base.startsWith("https://")) {
    return {
      ok: false,
      error: "Webhook requires a public HTTPS URL. Set APP_BASE_URL in Settings > Secrets or use automatic Polling mode."
    };
  }
  const info = await fetchBotInfo(true);
  await registerBotCommands();
  const webhookUrl = `${base}/api/telegram/webhook`;
  const res = await telegramApiCall("setWebhook", {
    url: webhookUrl,
    secret_token: cfg.webhookSecret,
    allowed_updates: ["message", "callback_query"]
  });
  if (!res.ok) {
    return { ok: false, error: res.description || "Failed to register Telegram webhook." };
  }
  currentMode = "webhook";
  pollingActive = false;
  lastPollingError = null;
  return { ok: true, webhookUrl, botUsername: info.username || cfg.username };
}
async function ensureVercelWebhook(targetBaseUrl) {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) return;
  const base = (targetBaseUrl || cfg.appBaseUrl).replace(/\/$/, "");
  if (!base.startsWith("https://")) return;
  const expectedUrl = `${base}/api/telegram/webhook`;
  const whInfo = await telegramApiCall("getWebhookInfo");
  if (whInfo.ok && whInfo.result?.url === expectedUrl) {
    currentMode = "webhook";
    pollingActive = false;
    return;
  }
  await setupTelegramWebhook(base);
}
async function syncTelegramRuntimeState() {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    currentMode = "unconfigured";
    return;
  }
  if (currentMode !== "unconfigured") return;
  const whInfo = await telegramApiCall("getWebhookInfo");
  if (whInfo.ok && whInfo.result?.url) {
    currentMode = "webhook";
    commandsRegistered = true;
  } else {
    currentMode = "polling";
  }
}
var isSyncingUpdates = false;
async function syncTelegramUpdatesNow() {
  if (isSyncingUpdates) {
    return { ok: true, processed: 0, mode: currentMode };
  }
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    currentMode = "unconfigured";
    return { ok: false, processed: 0, error: "TELEGRAM_BOT_TOKEN is not configured.", mode: currentMode };
  }
  isSyncingUpdates = true;
  try {
    if (!cachedBotInfo) {
      await fetchBotInfo(true);
    }
    if (!commandsRegistered) {
      await registerBotCommands();
    }
    const whInfo = await telegramApiCall("getWebhookInfo");
    if (whInfo.ok && whInfo.result?.url) {
      currentMode = "webhook";
      return { ok: true, processed: 0, mode: "webhook" };
    }
    currentMode = "polling";
    const updRes = await telegramApiCall("getUpdates", {
      offset: pollingOffset,
      limit: 20,
      timeout: 0,
      allowed_updates: ["message", "callback_query"]
    });
    if (!updRes.ok || !Array.isArray(updRes.result)) {
      lastPollingError = updRes.description || "getUpdates failed";
      return { ok: false, processed: 0, error: lastPollingError, mode: currentMode };
    }
    lastPollingError = null;
    lastPollingAt = (/* @__PURE__ */ new Date()).toISOString();
    let count = 0;
    for (const upd of updRes.result) {
      const updId = Number(upd["update_id"]);
      if (Number.isFinite(updId) && updId >= pollingOffset) {
        pollingOffset = updId + 1;
      }
      await processTelegramWebhookUpdate(upd);
      count += 1;
    }
    return { ok: true, processed: count, mode: currentMode };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Polling sync failed.";
    lastPollingError = msg;
    return { ok: false, processed: 0, error: msg, mode: currentMode };
  } finally {
    isSyncingUpdates = false;
  }
}
async function switchToPollingMode() {
  const cfg = getTelegramEnvConfig();
  if (!cfg.token) {
    return { ok: false, error: "TELEGRAM_BOT_TOKEN is not set in Settings > Secrets." };
  }
  const info = await fetchBotInfo(true);
  await registerBotCommands();
  const delRes = await telegramApiCall("deleteWebhook", { drop_pending_updates: false });
  if (!delRes.ok) {
    return { ok: false, error: delRes.description || "Failed to clear webhook for polling mode." };
  }
  currentMode = "polling";
  pollingActive = true;
  await syncTelegramUpdatesNow();
  return { ok: true, botUsername: info.username || cfg.username };
}
var isProcessingReminders = false;
async function processDueReminders() {
  if (isProcessingReminders) {
    return { processed: 0, sent: 0, failed: 0 };
  }
  isProcessingReminders = true;
  let processed = 0;
  let sent = 0;
  let failed = 0;
  try {
    const now = /* @__PURE__ */ new Date();
    const dueRows = await db.select().from(reminders).where(and3(eq4(reminders.status, "pending"), lte(reminders.scheduledDateTime, now))).orderBy(desc3(reminders.isDemo), reminders.scheduledDateTime).limit(20);
    for (const rem of dueRows) {
      if (rem.nextRetryAt && rem.nextRetryAt.getTime() > now.getTime()) {
        continue;
      }
      const [claimed] = await db.update(reminders).set({ status: "processing" }).where(and3(eq4(reminders.id, rem.id), eq4(reminders.status, "pending"))).returning();
      if (!claimed) continue;
      processed += 1;
      const [sub] = await db.select().from(subscriptions).where(eq4(subscriptions.id, claimed.subscriptionId)).limit(1);
      const [user] = await db.select().from(users).where(eq4(users.id, claimed.userId)).limit(1);
      if (!sub || !user) {
        await db.update(reminders).set({ status: "cancelled", errorMessage: "Subscription or user no longer exists." }).where(eq4(reminders.id, claimed.id));
        continue;
      }
      if (sub.status !== "active") {
        await db.update(reminders).set({ status: "skipped", errorMessage: "Subscription is paused." }).where(eq4(reminders.id, claimed.id));
        continue;
      }
      if (!claimed.isDemo && sub.nextRenewalDate !== claimed.renewalDate) {
        await db.update(reminders).set({ status: "cancelled", errorMessage: "Renewal date was changed." }).where(eq4(reminders.id, claimed.id));
        continue;
      }
      if (!user.telegramNotificationsEnabled || !claimed.isDemo && !sub.remindersEnabled) {
        await db.update(reminders).set({ status: "skipped", errorMessage: "Telegram notifications are disabled." }).where(eq4(reminders.id, claimed.id));
        continue;
      }
      if (now.getTime() - claimed.scheduledDateTime.getTime() > 24 * 60 * 60 * 1e3) {
        await db.update(reminders).set({ status: "skipped", errorMessage: "Reminder expired before scheduler resumed." }).where(eq4(reminders.id, claimed.id));
        continue;
      }
      const [conn] = await db.select().from(telegramConnections).where(
        and3(
          eq4(telegramConnections.userId, user.id),
          eq4(telegramConnections.connectionStatus, "connected")
        )
      ).limit(1);
      if (!conn) {
        await db.update(reminders).set({ status: "failed", errorMessage: "Telegram account is not connected." }).where(eq4(reminders.id, claimed.id));
        await logNotification({
          userId: user.id,
          subscriptionId: sub.id,
          subscriptionName: sub.subscriptionName,
          notificationType: claimed.reminderType,
          message: `Skipped reminder for ${sub.subscriptionName}: Telegram disconnected.`,
          deliveryStatus: "failed",
          errorMessage: "Telegram account is not connected.",
          isDemo: claimed.isDemo
        });
        failed += 1;
        continue;
      }
      const today = getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE, now);
      const daysRemaining = diffDaysDateOnly(sub.nextRenewalDate, today);
      const { text: text2, inlineKeyboard } = buildReminderMessage({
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
        subscriptionId: sub.id
      });
      const kb = [...inlineKeyboard];
      if (daysRemaining <= 0) {
        kb.unshift([{ text: "Mark as Renewed", callback_data: `renew:${sub.id}` }]);
      }
      const delivery = await sendTelegramMessage({
        chatId: conn.telegramChatId,
        text: text2,
        inlineKeyboard: kb
      });
      if (delivery.ok) {
        await db.update(reminders).set({ status: "sent", sentAt: /* @__PURE__ */ new Date(), errorMessage: null }).where(eq4(reminders.id, claimed.id));
        await logNotification({
          userId: user.id,
          subscriptionId: sub.id,
          subscriptionName: sub.subscriptionName,
          notificationType: claimed.isDemo ? "demo" : claimed.reminderType,
          message: text2,
          deliveryStatus: "sent",
          isDemo: claimed.isDemo
        });
        sent += 1;
      } else {
        const nextRetryCount = claimed.retryCount + 1;
        const maxRetries = delivery.notConfigured ? 1 : 3;
        if (nextRetryCount < maxRetries) {
          const backoffMs = Math.min(15 * 6e4, nextRetryCount * 2 * 6e4);
          await db.update(reminders).set({
            status: "pending",
            retryCount: nextRetryCount,
            nextRetryAt: new Date(Date.now() + backoffMs),
            errorMessage: delivery.error ?? "Temporary delivery failure."
          }).where(eq4(reminders.id, claimed.id));
        } else {
          await db.update(reminders).set({
            status: "failed",
            retryCount: nextRetryCount,
            errorMessage: delivery.error ?? "Failed to deliver Telegram notification."
          }).where(eq4(reminders.id, claimed.id));
        }
        await logNotification({
          userId: user.id,
          subscriptionId: sub.id,
          subscriptionName: sub.subscriptionName,
          notificationType: claimed.isDemo ? "demo" : claimed.reminderType,
          message: text2,
          deliveryStatus: "failed",
          errorMessage: delivery.error ?? "Failed to deliver Telegram message.",
          isDemo: claimed.isDemo
        });
        failed += 1;
      }
    }
    return { processed, sent, failed };
  } catch (err) {
    console.error("Background reminder scheduler error:", err);
    return { processed, sent, failed };
  } finally {
    isProcessingReminders = false;
  }
}
async function clearDemoSubscriptionsForUser(userId) {
  await db.delete(subscriptions).where(and3(eq4(subscriptions.userId, userId), eq4(subscriptions.isDemo, true)));
  await db.delete(reminders).where(and3(eq4(reminders.userId, userId), eq4(reminders.isDemo, true)));
  await db.delete(notificationHistory).where(and3(eq4(notificationHistory.userId, userId), eq4(notificationHistory.isDemo, true)));
}
async function ensureDemoSubscriptionsNotDuplicated(userId) {
  const existing = await db.select({ id: subscriptions.id }).from(subscriptions).where(
    and3(
      eq4(subscriptions.userId, userId),
      eq4(subscriptions.isDemo, true),
      ne(subscriptions.status, "deleted")
    )
  );
  return existing.length;
}

// src/server/insights.ts
function buildDeterministicQuickInsights(params) {
  const { subscriptions: subscriptions2, timezone, currency } = params;
  const active = subscriptions2.filter((s) => s.status === "active" && s.currency === currency);
  const summary = calculateDashboardSummary(subscriptions2, timezone || DEFAULT_TIMEZONE, currency);
  if (active.length === 0) {
    return [
      {
        title: "Add subscriptions to unlock insights",
        detail: "Once you track active subscriptions, YaadRakho calculates category share, overlapping tools, and annual savings automatically.",
        type: "spend"
      }
    ];
  }
  const insights = [];
  const catTotals = {};
  for (const sub of active) {
    const entry = catTotals[sub.category] ?? { paise: 0, count: 0, names: [] };
    entry.paise += getMonthlyEquivalentPaise(sub);
    entry.count += 1;
    entry.names.push(sub.subscriptionName);
    catTotals[sub.category] = entry;
  }
  const topCat = Object.entries(catTotals).sort((a, b) => b[1].paise - a[1].paise)[0];
  if (topCat && summary.totalMonthlyBurnPaise > 0) {
    const pct = Math.round(topCat[1].paise / summary.totalMonthlyBurnPaise * 100);
    insights.push({
      title: `${topCat[0]} leads your spending`,
      detail: `You spend ${formatCurrencyFromPaise(Math.round(topCat[1].paise), currency, true)}/month on ${topCat[0]} (${pct}% of your total monthly burn).`,
      type: "category"
    });
  }
  const duplicateCats = Object.entries(catTotals).filter(([, v]) => v.count >= 2);
  if (duplicateCats.length > 0) {
    const [cat, info] = duplicateCats.sort((a, b) => b[1].count - a[1].count)[0];
    insights.push({
      title: `${info.count} active ${cat.toLowerCase()} plans`,
      detail: `You are subscribed to ${info.names.join(", ")}. Reviewing overlapping plans could cut recurring waste.`,
      type: "overlap"
    });
  }
  const topSub = [...active].sort((a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a))[0];
  if (topSub) {
    const yearlySavings = Math.round(getMonthlyEquivalentPaise(topSub) * 12);
    insights.push({
      title: `Highest cost: ${topSub.subscriptionName}`,
      detail: `At ${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(topSub)), currency, true)}/month equivalent, cancelling ${topSub.subscriptionName} would save ${formatCurrencyFromPaise(yearlySavings, currency)} annually.`,
      type: "savings"
    });
  }
  return insights;
}
function answerWithDeterministicAssistant(params) {
  const { question, subscriptions: subscriptions2, payments, timezone, currency } = params;
  const q = question.trim().toLowerCase();
  const active = subscriptions2.filter((s) => s.status === "active" && s.currency === currency);
  const paused = subscriptions2.filter((s) => s.status === "paused" && s.currency === currency);
  const summary = calculateDashboardSummary(subscriptions2, timezone || DEFAULT_TIMEZONE, currency);
  const today = getTodayInTimezone(timezone || DEFAULT_TIMEZONE);
  if (subscriptions2.length === 0) {
    return {
      answer: "You do not have any subscriptions tracked yet. Add a subscription or load sample data from the Dashboard to see instant spending answers."
    };
  }
  const matchedSubs = active.filter((s) => q.includes(s.subscriptionName.toLowerCase()));
  if (matchedSubs.length > 0 && (q.includes("save") || q.includes("cancel") || q.includes("drop") || q.includes("remove") || q.includes("stop"))) {
    const monthlySaved = matchedSubs.reduce((acc, s) => acc + getMonthlyEquivalentPaise(s), 0);
    const yearlySaved = monthlySaved * 12;
    const names = matchedSubs.map((s) => s.subscriptionName).join(" and ");
    const breakdown = matchedSubs.map(
      (s) => `\u2022 ${s.subscriptionName}: ${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(s)), currency, true)}/mo eq. (${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(s) * 12), currency)}/yr)`
    );
    return {
      answer: [
        `If you cancel ${names}:`,
        "",
        ...breakdown,
        "",
        `Estimated Monthly Savings: ${formatCurrencyFromPaise(Math.round(monthlySaved), currency, true)}`,
        `Estimated Yearly Savings: ${formatCurrencyFromPaise(Math.round(yearlySaved), currency)}`
      ].join("\n")
    };
  }
  if (q.includes("top two") || q.includes("top 2") || q.includes("save") && q.includes("cancelling")) {
    const topTwo = [...active].sort((a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a)).slice(0, 2);
    if (topTwo.length === 0) {
      return { answer: "No active subscriptions found to calculate cancellation savings." };
    }
    const monthlySaved = topTwo.reduce((acc, s) => acc + getMonthlyEquivalentPaise(s), 0);
    const lines = topTwo.map(
      (s) => `\u2022 ${s.subscriptionName}: ${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(s)), currency, true)}/mo eq.`
    );
    return {
      answer: [
        "Cancelling your two highest-cost active subscriptions:",
        "",
        ...lines,
        "",
        `Monthly Savings: ${formatCurrencyFromPaise(Math.round(monthlySaved), currency, true)}`,
        `Yearly Savings: ${formatCurrencyFromPaise(Math.round(monthlySaved * 12), currency)}`
      ].join("\n")
    };
  }
  if (matchedSubs.length === 1 && !q.includes("reduce") && !q.includes("upcoming")) {
    const s = matchedSubs[0];
    const days = diffDaysDateOnly(s.nextRenewalDate, today);
    const monthlyEq = Math.round(getMonthlyEquivalentPaise(s));
    return {
      answer: [
        `${s.subscriptionName} Details`,
        "",
        `\u2022 Price: ${formatCurrencyFromPaise(s.amountPaise, currency)} (${s.billingCycle})`,
        `\u2022 Monthly Equivalent: ${formatCurrencyFromPaise(monthlyEq, currency, true)}/mo`,
        `\u2022 Category: ${s.category}`,
        `\u2022 Next Renewal: ${formatReadableShortDate(s.nextRenewalDate)} (${days === 0 ? "due today" : days < 0 ? `${Math.abs(days)}d overdue` : `in ${days} days`})`,
        `\u2022 Auto-Renewal: ${s.autoRenewal ? "Enabled" : "Disabled"}`,
        `\u2022 Payment Method: ${s.paymentMethod || "Unspecified"}`
      ].join("\n")
    };
  }
  if (q.includes("next week") || q.includes("upcoming") || q.includes("soon") || q.includes("due") || q.includes("renew") || q.includes("7 day") || q.includes("today") || q.includes("tomorrow")) {
    const maxDays = q.includes("today") ? 0 : q.includes("tomorrow") ? 1 : q.includes("30") ? 30 : 7;
    const dueList = active.map((s) => ({ s, days: diffDaysDateOnly(s.nextRenewalDate, today) })).filter((x) => x.days >= 0 && x.days <= maxDays).sort((a, b) => a.days - b.days);
    if (dueList.length === 0) {
      return {
        answer: `You have no active subscriptions renewing within the next ${maxDays === 0 ? "day (today)" : `${maxDays} days`}.`
      };
    }
    const total = dueList.reduce((acc, x) => acc + x.s.amountPaise, 0);
    const lines = dueList.map(
      (x) => `\u2022 ${x.s.subscriptionName}: ${formatCurrencyFromPaise(x.s.amountPaise, currency)} \u2014 ${x.days === 0 ? "Due today" : x.days === 1 ? "Tomorrow" : `In ${x.days} days`} (${formatReadableShortDate(x.s.nextRenewalDate)})`
    );
    return {
      answer: [
        `Upcoming Renewals (${maxDays === 0 ? "Today" : `Next ${maxDays} Days`}):`,
        "",
        ...lines,
        "",
        `Total Actual Payable: ${formatCurrencyFromPaise(total, currency)}`
      ].join("\n")
    };
  }
  if (q.includes("next month") || q.includes("forecast")) {
    const now = /* @__PURE__ */ new Date();
    const nextMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const targetMonth = nextMonthDate.getUTCMonth() + 1;
    const monthName = new Intl.DateTimeFormat("en-IN", {
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    }).format(nextMonthDate);
    const monthlyDue = active.filter((s) => s.billingCycle === "monthly");
    const yearlyDue = active.filter((s) => {
      if (s.billingCycle !== "yearly") return false;
      const [, m] = s.nextRenewalDate.split("-").map(Number);
      return m === targetMonth;
    });
    const total = [...monthlyDue, ...yearlyDue].reduce((acc, s) => acc + s.amountPaise, 0);
    const lines = [...monthlyDue, ...yearlyDue].map(
      (s) => `\u2022 ${s.subscriptionName}: ${formatCurrencyFromPaise(s.amountPaise, currency)} (${s.billingCycle})`
    );
    return {
      answer: [
        `Estimated Charges for ${monthName}:`,
        "",
        ...lines.length ? lines : ["\u2022 No active charges scheduled."],
        "",
        `Estimated Total Payable: ${formatCurrencyFromPaise(total, currency)}`,
        "(Forecast based on active billing cycles; excludes paused subscriptions.)"
      ].join("\n")
    };
  }
  if (q.includes("expensive") || q.includes("highest") || q.includes("costliest") || q.includes("biggest")) {
    const sorted = [...active].sort(
      (a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a)
    );
    if (sorted.length === 0) {
      return { answer: "You have no active subscriptions right now." };
    }
    const top = sorted.slice(0, 3).map(
      (s, i) => `${i + 1}. ${s.subscriptionName} \u2014 ${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(s)), currency, true)}/mo eq. (${formatCurrencyFromPaise(s.amountPaise, currency)}/${s.billingCycle})`
    );
    return {
      answer: ["Your most expensive active subscriptions:", "", ...top].join("\n")
    };
  }
  if (q.includes("cheapest") || q.includes("lowest")) {
    const sorted = [...active].sort(
      (a, b) => getMonthlyEquivalentPaise(a) - getMonthlyEquivalentPaise(b)
    );
    if (sorted.length === 0) {
      return { answer: "You have no active subscriptions right now." };
    }
    const low = sorted.slice(0, 3).map(
      (s, i) => `${i + 1}. ${s.subscriptionName} \u2014 ${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(s)), currency, true)}/mo eq.`
    );
    return {
      answer: ["Your lowest-cost active subscriptions:", "", ...low].join("\n")
    };
  }
  if (q.includes("reduce") || q.includes("cut") || q.includes("optimize") || q.includes("waste") || q.includes("lower")) {
    const catMap = /* @__PURE__ */ new Map();
    for (const s of active) {
      const list = catMap.get(s.category) ?? [];
      list.push(s);
      catMap.set(s.category, list);
    }
    const suggestions = [];
    const overlaps = Array.from(catMap.entries()).filter(([, list]) => list.length >= 2);
    for (const [cat, list] of overlaps) {
      const sorted = [...list].sort((a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a));
      const cheapestSave = Math.round(getMonthlyEquivalentPaise(sorted[sorted.length - 1]) * 12);
      suggestions.push(
        `\u2022 Overlapping ${cat} plans (${list.map((s) => s.subscriptionName).join(", ")}): removing one could save up to ${formatCurrencyFromPaise(cheapestSave, currency)}/year.`
      );
    }
    const topSub = [...active].sort((a, b) => getMonthlyEquivalentPaise(b) - getMonthlyEquivalentPaise(a))[0];
    if (topSub) {
      suggestions.push(
        `\u2022 Review your largest plan, ${topSub.subscriptionName} (${formatCurrencyFromPaise(Math.round(getMonthlyEquivalentPaise(topSub) * 12), currency)}/year estimated).`
      );
    }
    const autoCount = active.filter((s) => s.autoRenewal).length;
    if (autoCount > 0) {
      suggestions.push(
        `\u2022 ${autoCount} active plan${autoCount === 1 ? " has" : "s have"} auto-renewal enabled. Make sure your Telegram reminders are on before charges hit.`
      );
    }
    return {
      answer: [
        "Ways to reduce your recurring subscription spend:",
        "",
        ...suggestions.length ? suggestions : ["\u2022 Your current subscriptions have no category overlaps."]
      ].join("\n")
    };
  }
  if (q.includes("category") || q.includes("breakdown") || q.includes("where")) {
    const catTotals = /* @__PURE__ */ new Map();
    for (const s of active) {
      catTotals.set(s.category, (catTotals.get(s.category) ?? 0) + getMonthlyEquivalentPaise(s));
    }
    const lines = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1]).map(([cat, paise]) => {
      const pct = summary.totalMonthlyBurnPaise > 0 ? (paise / summary.totalMonthlyBurnPaise * 100).toFixed(1) : "0.0";
      return `\u2022 ${cat}: ${formatCurrencyFromPaise(Math.round(paise), currency, true)}/mo (${pct}%)`;
    });
    return {
      answer: ["Monthly equivalent spending by category:", "", ...lines.length ? lines : ["\u2022 None"]].join("\n")
    };
  }
  if (q.includes("paused") || q.includes("inactive")) {
    if (paused.length === 0) {
      return { answer: "You have no paused subscriptions." };
    }
    const lines = paused.map(
      (s) => `\u2022 ${s.subscriptionName} \u2014 ${formatCurrencyFromPaise(s.amountPaise, currency)}/${s.billingCycle}`
    );
    return {
      answer: [
        `Paused Subscriptions (${paused.length}, excluded from monthly burn):`,
        "",
        ...lines,
        "",
        "Reminder: pausing inside YaadRakho stops alerts only and does not cancel provider billing."
      ].join("\n")
    };
  }
  if (q.includes("history") || q.includes("paid") || q.includes("recorded")) {
    const recordedTotal = payments.filter((p) => p.currency === currency).reduce((acc, p) => acc + p.amountPaise, 0);
    return {
      answer: [
        `Recorded Past Payments: ${formatCurrencyFromPaise(recordedTotal, currency)} across ${payments.length} confirmed renewal${payments.length === 1 ? "" : "s"}.`,
        `Estimated Future Monthly Burn: ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, currency, true)}`
      ].join("\n")
    };
  }
  const next7 = addDaysToDateOnly(today, 7);
  return {
    answer: [
      "Here is your current subscription summary:",
      "",
      `\u2022 Total Monthly Burn (active eq.): ${formatCurrencyFromPaise(summary.totalMonthlyBurnPaise, currency, true)}`,
      `\u2022 Estimated Yearly Expenses: ${formatCurrencyFromPaise(summary.totalYearlyExpensesPaise, currency)}`,
      `\u2022 Active Subscriptions: ${summary.activeCount} (${summary.pausedCount} paused)`,
      `\u2022 Upcoming Payments (through ${formatReadableShortDate(next7)}): ${formatCurrencyFromPaise(summary.upcoming7DaysTotalPaise, currency)} (${summary.upcoming7DaysCount} due)`,
      "",
      'Try asking: "Which subscription is the most expensive?", "What renews next week?", "Show my category breakdown", or "How much can I save by cancelling Netflix?"'
    ].join("\n")
  };
}

// src/server/expense-routes.ts
import { and as and4, desc as desc4, eq as eq5 } from "drizzle-orm";
import { z } from "zod";

// src/server/expense-assistant.ts
function parseRupeeAmount(raw) {
  const cleaned = raw.replace(/[₹$,\s]/g, "").replace(/^rs\.?/i, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const p = rupeesToPaise(cleaned);
  return p >= 100 && p <= 1e9 ? p : null;
}
function fmt(paise, cur) {
  return formatCurrencyFromPaise(paise, cur);
}
function answerExpenseQuestion(rawQuestion, summary, recentExpenses) {
  const q = rawQuestion.trim();
  const low = q.toLowerCase();
  const cur = summary.currency;
  const buyMatch = q.match(/(?:can i (?:buy|afford|spend)|should i buy|is it safe to buy|afford)\s+(?:₹|rs\.?|inr)?\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(.*)/i) || q.match(/(?:can i (?:buy|afford)|should i buy)\s+(.+?)\s+(?:for|at|of|worth)?\s*(?:₹|rs\.?|inr)?\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/i);
  if (buyMatch) {
    let priceStr = buyMatch[1];
    let item = buyMatch[2] || "Purchase";
    if (!parseRupeeAmount(priceStr) && parseRupeeAmount(buyMatch[2] || "")) {
      item = buyMatch[1];
      priceStr = buyMatch[2];
    }
    const pricePaise = parseRupeeAmount(priceStr);
    if (pricePaise) {
      const cleanItem = item.replace(/[?!.]+$/g, "").trim() || "Item";
      const category = detectExpenseCategory(cleanItem);
      const res = checkPurchaseAffordability({
        item: cleanItem,
        pricePaise,
        category,
        summary
      });
      const badge = res.status === "GREEN" ? "[SAFE]" : res.status === "YELLOW" ? "[CAUTION]" : "[OVER BUDGET]";
      return [
        `${badge} ${res.headline}`,
        `Item: ${res.item} (${fmt(res.pricePaise, cur)})`,
        category ? `Detected Category: ${category}` : "",
        "",
        `Remaining Budget: ${fmt(res.remainingBudgetPaise, cur)}`,
        `Reserved Bills & Subs: ${fmt(res.reservedPaymentsPaise, cur)}`,
        `Safe Available Amount: ${fmt(res.safeAvailablePaise, cur)}`,
        `Recommended Max Purchase: ${fmt(res.recommendedMaxPaise, cur)}`,
        "",
        res.explanation
      ].filter(Boolean).join("\n");
    }
  }
  if (low.includes("yesterday")) {
    const diff = summary.todaySpendingPaise - summary.yesterdaySpendingPaise;
    return [
      "Yesterday vs Today Spending",
      "",
      `Yesterday: ${fmt(summary.yesterdaySpendingPaise, cur)}`,
      `Today: ${fmt(summary.todaySpendingPaise, cur)}`,
      `Safe Daily Limit: ${fmt(summary.safeDailyLimitPaise, cur)}/day`,
      diff > 0 ? `Today is ${fmt(diff, cur)} higher than yesterday.` : diff < 0 ? `Today is ${fmt(Math.abs(diff), cur)} lower than yesterday.` : "Today matches yesterday exactly."
    ].join("\n");
  }
  if (low.includes("today") && !low.includes("safe daily")) {
    const remainingToday = summary.safeDailyLimitPaise - summary.todaySpendingPaise;
    return [
      "Today's Spending Summary",
      "",
      `Spent Today: ${fmt(summary.todaySpendingPaise, cur)}`,
      `Yesterday: ${fmt(summary.yesterdaySpendingPaise, cur)}`,
      `Safe Daily Limit: ${fmt(summary.safeDailyLimitPaise, cur)}/day`,
      summary.monthlyBudgetPaise === 0 ? "Tip: Set a monthly budget in Budget Planner to unlock your Safe Daily Limit." : remainingToday >= 0 ? `You still have ${fmt(remainingToday, cur)} left within today's safe daily limit.` : `You are ${fmt(Math.abs(remainingToday), cur)} above today's safe daily limit.`
    ].join("\n");
  }
  if (low.includes("week") || low.includes("compare")) {
    const delta = summary.weeklySpendingPaise - summary.previousWeeklySpendingPaise;
    const pct = summary.previousWeeklySpendingPaise > 0 ? Math.round(Math.abs(delta) / summary.previousWeeklySpendingPaise * 100) : 0;
    const monthDelta = summary.totalExpensesPaise - summary.previousPeriodExpensesPaise;
    return [
      "Spending Comparison (Period & Week)",
      "",
      `This Week: ${fmt(summary.weeklySpendingPaise, cur)}`,
      `Last Week: ${fmt(summary.previousWeeklySpendingPaise, cur)}`,
      delta === 0 ? "Weekly change: No change." : `Weekly change: ${delta > 0 ? "+" : "-"}${fmt(Math.abs(delta), cur)}${pct > 0 ? ` (${pct}%)` : ""}`,
      "",
      `This Period: ${fmt(summary.totalExpensesPaise, cur)}`,
      `Previous Period: ${fmt(summary.previousPeriodExpensesPaise, cur)}`,
      `Period change: ${monthDelta >= 0 ? "+" : "-"}${fmt(Math.abs(monthDelta), cur)}`
    ].join("\n");
  }
  if (low.includes("safe") || low.includes("daily limit") || low.includes("shortfall") || low.includes("how much can i spend")) {
    return [
      "Safe-to-Spend & Daily Limit",
      "",
      `Monthly Budget: ${summary.monthlyBudgetPaise > 0 ? fmt(summary.monthlyBudgetPaise, cur) : "Not set"}`,
      `Total Spent: ${fmt(summary.totalExpensesPaise, cur)}`,
      `Remaining Budget: ${fmt(summary.remainingBudgetPaise, cur)}`,
      `Reserved Bills & Subs: ${fmt(summary.totalReservedPaise, cur)}`,
      "",
      summary.safeToSpendPaise < 0 ? `Expected Shortfall: ${fmt(Math.abs(summary.safeToSpendPaise), cur)}
Your upcoming reserved bills exceed your remaining budget.` : `Safe to Spend: ${fmt(summary.safeToSpendPaise, cur)}`,
      `Remaining Days (incl. today): ${summary.remainingDaysInclusive}`,
      `Safe Daily Limit: ${fmt(summary.safeDailyLimitPaise, cur)}/day`
    ].join("\n");
  }
  if (low.includes("biggest") || low.includes("largest") || low.includes("highest") || low.includes("most expensive") || low.includes("top expense")) {
    if (summary.largestExpenses.length === 0) {
      return "No expenses recorded in this budget period yet. Add an expense to see your largest transactions.";
    }
    const lines = summary.largestExpenses.slice(0, 5).map(
      (e, i) => `${i + 1}. ${e.title} \u2014 ${fmt(e.amountPaise, cur)} (${e.category} \xB7 ${formatReadableShortDate(e.expenseDate)})`
    );
    return ["Largest Expenses (Current Period)", "", ...lines].join("\n");
  }
  if (low.includes("payment") || low.includes("upi") || low.includes("cash") || low.includes("card") || low.includes("wallet")) {
    if (summary.paymentBreakdown.length === 0) {
      return "No expenses recorded yet to break down by payment method.";
    }
    const lines = summary.paymentBreakdown.map(
      (p) => `\u2022 ${p.paymentMethod}: ${fmt(p.amountPaise, cur)} (${p.count} txn)`
    );
    return ["Spending by Payment Method", "", ...lines].join("\n");
  }
  if (low.includes("predict") || low.includes("forecast") || low.includes("month end") || low.includes("month-end") || low.includes("overspend") || low.includes("on track")) {
    return [
      "Rule-Based Month-End Forecast",
      "",
      `Spent So Far: ${fmt(summary.totalExpensesPaise, cur)}`,
      `Avg Daily Variable Spend: ${fmt(summary.avgDailyVariablePaise, cur)}/day`,
      `Upcoming Reserved Bills: ${fmt(summary.totalReservedPaise, cur)}`,
      `Remaining Future Days: ${summary.futureDays}`,
      "",
      `Projected Month-End Total: ${fmt(summary.projectedMonthEndPaise, cur)}`,
      summary.projectedOverspendingPaise > 0 ? `Projected Overspending: ${fmt(summary.projectedOverspendingPaise, cur)}
Keep daily spending under ${fmt(summary.recommendedDailyToStayInBudgetPaise, cur)}/day to stay on budget.` : "Status: On track to finish within your monthly budget."
    ].join("\n");
  }
  if (low.includes("upcoming") || low.includes("reserved") || low.includes("bill") || low.includes("subscription")) {
    const subs = summary.upcomingSubscriptionItems.map(
      (s) => `\u2022 ${s.name} \u2014 ${fmt(s.amountPaise, cur)} (due ${formatReadableShortDate(s.dueDate)})`
    );
    const recs = summary.upcomingRecurringItems.map(
      (r) => `\u2022 ${r.name} \u2014 ${fmt(r.amountPaise, cur)} (due ${formatReadableShortDate(r.dueDate)})`
    );
    return [
      "Upcoming Reserved Payments (This Period)",
      "",
      `Total Reserved: ${fmt(summary.totalReservedPaise, cur)}`,
      ...subs.length ? ["", "Subscriptions:", ...subs] : [],
      ...recs.length ? ["", "Recurring Bills:", ...recs] : [],
      ...!subs.length && !recs.length ? ["", "No unpaid upcoming bills inside this budget period."] : []
    ].join("\n");
  }
  if (low.includes("saving") || low.includes("goal") || low.includes("income") || low.includes("pocket")) {
    return [
      "Savings & Income Estimate",
      "",
      summary.totalIncomeOrPocketPaise !== null ? `Monthly Income / Pocket Money: ${fmt(summary.totalIncomeOrPocketPaise, cur)}` : "Monthly Income / Pocket Money: Not set (optional)",
      `Monthly Budget: ${summary.monthlyBudgetPaise > 0 ? fmt(summary.monthlyBudgetPaise, cur) : "Not set"}`,
      `Projected Month-End Spending: ${fmt(summary.projectedMonthEndPaise, cur)}`,
      `Estimated Savings: ${summary.estimatedSavingsPaise !== null ? fmt(summary.estimatedSavingsPaise, cur) : "Set a budget first"}`,
      ...summary.savingsGoalPaise ? [`Savings Goal: ${fmt(summary.savingsGoalPaise, cur)}`] : []
    ].join("\n");
  }
  const matchedCategory = summary.categoryBreakdown.find((c) => {
    const cl = c.category.toLowerCase();
    const firstWord = cl.split(/[&\s]+/)[0];
    return low.includes(cl) || firstWord.length >= 4 && low.includes(firstWord);
  });
  if (matchedCategory && !low.includes("all categor")) {
    return [
      `Category Report: ${matchedCategory.category}`,
      "",
      `Spent (Current Period): ${fmt(matchedCategory.spentPaise, cur)}`,
      matchedCategory.budgetPaise !== null ? `Category Budget: ${fmt(matchedCategory.budgetPaise, cur)} (${matchedCategory.percentUsed ?? 0}% used)
Remaining: ${fmt(matchedCategory.remainingPaise ?? 0, cur)}` : "Category Budget: Not set yet (configure in Budget Planner)."
    ].join("\n");
  }
  if (low.includes("category") || low.includes("categories") || low.includes("most on") || low.includes("where")) {
    const rows = summary.categoryBreakdown.filter((c) => c.spentPaise > 0 || c.budgetPaise !== null);
    if (rows.length === 0) {
      return "No category spending recorded in this period yet.";
    }
    const lines = rows.slice(0, 8).map((c) => {
      if (c.budgetPaise !== null) {
        return `\u2022 ${c.category}: ${fmt(c.spentPaise, cur)} / ${fmt(c.budgetPaise, cur)} (${c.percentUsed ?? 0}%)`;
      }
      return `\u2022 ${c.category}: ${fmt(c.spentPaise, cur)}`;
    });
    return ["Category-wise Spending (Current Period)", "", ...lines].join("\n");
  }
  if (low.includes("reduce") || low.includes("cut") || low.includes("tip") || low.includes("advice") || low.includes("save")) {
    const topCats = summary.categoryBreakdown.filter((c) => c.spentPaise > 0).slice(0, 3);
    const lines = [
      "Actionable Rule-Based Saving Suggestions",
      ""
    ];
    if (summary.projectedOverspendingPaise > 0) {
      lines.push(
        `\u2022 Projected overspend: ${fmt(summary.projectedOverspendingPaise, cur)}. Cap daily spending at ${fmt(summary.recommendedDailyToStayInBudgetPaise, cur)}/day for the next ${summary.futureDays} days.`
      );
    }
    if (topCats.length > 0) {
      const top = topCats[0];
      const save15 = Math.round(top.spentPaise * 0.15);
      lines.push(
        `\u2022 Highest category is ${top.category} (${fmt(top.spentPaise, cur)}). Trimming it by 15% frees up ${fmt(save15, cur)} this period.`
      );
    }
    if (summary.shortfallPaise > 0) {
      lines.push(
        `\u2022 Upcoming reserved bills create a ${fmt(summary.shortfallPaise, cur)} shortfall. Pause low-priority subscriptions or increase your monthly budget buffer.`
      );
    }
    if (lines.length === 2) {
      lines.push("\u2022 Your spending is within healthy limits! Keep logging daily expenses and review category caps weekly.");
    }
    return lines.join("\n");
  }
  const topCat = summary.categoryBreakdown.find((c) => c.spentPaise > 0);
  return [
    "Expense Tracker Live Snapshot",
    "",
    `Budget Period: ${summary.periodKey || "Current Month"} (${summary.remainingDaysInclusive} day(s) left)`,
    `Monthly Budget: ${summary.monthlyBudgetPaise > 0 ? fmt(summary.monthlyBudgetPaise, cur) : "Not set"}`,
    `Total Spent: ${fmt(summary.totalExpensesPaise, cur)} (${summary.percentBudgetUsed}%)`,
    `Remaining Budget: ${fmt(summary.remainingBudgetPaise, cur)}`,
    `Upcoming Reserved: ${fmt(summary.totalReservedPaise, cur)}`,
    summary.safeToSpendPaise < 0 ? `Expected Shortfall: ${fmt(Math.abs(summary.safeToSpendPaise), cur)}` : `Safe to Spend: ${fmt(summary.safeToSpendPaise, cur)}`,
    `Safe Daily Limit: ${fmt(summary.safeDailyLimitPaise, cur)}/day`,
    ...topCat ? [`Top Category: ${topCat.category} (${fmt(topCat.spentPaise, cur)})`] : [],
    `Recent Transactions Recorded: ${recentExpenses.length}`,
    "",
    'Try asking: "Can I buy 1500 headphones?", "Predict my month-end spending", "What are my biggest expenses?", or "Show my payment breakdown".'
  ].join("\n");
}

// src/server/expense-routes.ts
var dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");
var timeOnlySchema = z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:mm");
var paymentMethodSchema = z.enum([
  "Cash",
  "UPI",
  "Credit Card",
  "Debit Card",
  "Net Banking",
  "Wallet",
  "Other"
]);
var frequencySchema = z.enum(["daily", "weekly", "monthly", "yearly"]);
var expenseInputSchema = z.object({
  title: z.string().trim().min(1, "Expense name is required").max(120),
  amountPaise: z.number().int().min(100, "Amount must be at least \u20B91").max(1e9),
  category: z.string().trim().min(1).max(60).default("Other"),
  paymentMethod: paymentMethodSchema.default("UPI"),
  merchantName: z.string().trim().max(120).nullable().optional(),
  expenseDate: dateOnlySchema,
  expenseTime: timeOnlySchema.optional(),
  notes: z.string().trim().max(1e3).nullable().optional(),
  expenseType: z.enum(["variable", "fixed", "subscription"]).default("variable"),
  recurringFrequency: frequencySchema.nullable().optional()
});
var budgetInputSchema = z.object({
  monthlyIncomePaise: z.number().int().min(0).max(1e9).nullable().optional(),
  pocketMoneyPaise: z.number().int().min(0).max(1e9).nullable().optional(),
  monthlyBudgetPaise: z.number().int().min(0).max(1e9),
  savingsGoalPaise: z.number().int().min(0).max(1e9).nullable().optional(),
  dailySpendingLimitPaise: z.number().int().min(0).max(1e9).nullable().optional(),
  currency: z.enum(["INR"]).default("INR"),
  budgetResetDay: z.number().int().min(1).max(28).default(1),
  timezone: z.string().trim().min(1).max(64).default("Asia/Kolkata"),
  warningThresholds: z.array(z.number().int().min(1).max(200)).min(1).max(10).default([50, 70, 80, 90, 100]),
  largeExpenseThresholdPaise: z.number().int().min(100).max(1e9).default(2e5)
});
async function resolveUser(req) {
  const decoded = req.user;
  return getOrCreateUser({
    uid: decoded.uid,
    email: decoded.email ?? "",
    fullName: typeof decoded.name === "string" ? decoded.name : void 0,
    photoUrl: typeof decoded.picture === "string" ? decoded.picture : null
  });
}
function registerExpenseRoutes(app2) {
  app2.get("/api/expenses/overview", requireAuth, async (req, res) => {
    try {
      const user = await resolveUser(req);
      const ctx = await fetchUserExpenseContext(user.id);
      const alertRows = await db.select().from(expenseAlertHistory).where(eq5(expenseAlertHistory.userId, user.id)).orderBy(desc4(expenseAlertHistory.sentAt)).limit(100);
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
          sentAt: a.sentAt.toISOString()
        }))
      });
    } catch (err) {
      console.error("GET /api/expenses/overview error:", err);
      res.status(500).json({ error: "Failed to load Expense Tracker data." });
    }
  });
  app2.get("/api/expenses", requireAuth, async (req, res) => {
    try {
      const user = await resolveUser(req);
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ expenses: ctx.expenses, summary: ctx.summary });
    } catch (err) {
      console.error("GET /api/expenses error:", err);
      res.status(500).json({ error: "Failed to load expenses." });
    }
  });
  app2.post("/api/expenses", requireAuth, async (req, res) => {
    try {
      const parsed = expenseInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid expense details." });
        return;
      }
      const user = await resolveUser(req);
      const result = await createExpenseRecord({
        userId: user.id,
        ...parsed.data,
        source: "web"
      });
      res.status(201).json(result);
    } catch (err) {
      console.error("POST /api/expenses error:", err);
      res.status(500).json({ error: "Failed to save expense." });
    }
  });
  app2.put("/api/expenses/:id", requireAuth, async (req, res) => {
    try {
      const id = Number(req.params["id"]);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid expense ID." });
        return;
      }
      const parsed = expenseInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid expense details." });
        return;
      }
      const user = await resolveUser(req);
      const d = parsed.data;
      const [updated] = await db.update(expenses).set({
        title: d.title,
        amountPaise: d.amountPaise,
        category: d.category,
        paymentMethod: d.paymentMethod,
        merchantName: d.merchantName ?? null,
        expenseDate: d.expenseDate,
        expenseTime: d.expenseTime ?? "12:00",
        notes: d.notes ?? null,
        expenseType: d.expenseType,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and4(eq5(expenses.id, id), eq5(expenses.userId, user.id))).returning();
      if (!updated) {
        res.status(404).json({ error: "Expense not found." });
        return;
      }
      void evaluateAndSendBudgetAlerts(user.id, { triggerCategory: d.category });
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({
        expense: {
          ...updated,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString()
        },
        summary: ctx.summary
      });
    } catch (err) {
      console.error("PUT /api/expenses/:id error:", err);
      res.status(500).json({ error: "Failed to update expense." });
    }
  });
  app2.delete("/api/expenses/:id", requireAuth, async (req, res) => {
    try {
      const id = Number(req.params["id"]);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid expense ID." });
        return;
      }
      const user = await resolveUser(req);
      const [deleted] = await db.delete(expenses).where(and4(eq5(expenses.id, id), eq5(expenses.userId, user.id))).returning({ id: expenses.id });
      if (!deleted) {
        res.status(404).json({ error: "Expense not found." });
        return;
      }
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ ok: true, summary: ctx.summary });
    } catch (err) {
      console.error("DELETE /api/expenses/:id error:", err);
      res.status(500).json({ error: "Failed to delete expense." });
    }
  });
  app2.post("/api/expenses/categories", requireAuth, async (req, res) => {
    try {
      const parsed = z.object({
        categoryName: z.string().trim().min(2).max(40),
        color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#2563EB")
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Enter a valid category name (2\u201340 chars)." });
        return;
      }
      const user = await resolveUser(req);
      const [created] = await db.insert(customExpenseCategories).values({
        userId: user.id,
        categoryName: parsed.data.categoryName,
        color: parsed.data.color
      }).onConflictDoNothing().returning();
      res.status(201).json({ category: created ?? parsed.data });
    } catch (err) {
      console.error("POST /api/expenses/categories error:", err);
      res.status(500).json({ error: "Failed to create category." });
    }
  });
  app2.get("/api/expenses/export/csv", requireAuth, async (req, res) => {
    try {
      const user = await resolveUser(req);
      const rawPeriod = String(req.query["period"] || "month");
      const period = ["today", "week", "month", "year", "custom"].includes(rawPeriod) ? rawPeriod : "month";
      const startDate = typeof req.query["start"] === "string" ? req.query["start"] : void 0;
      const endDate = typeof req.query["end"] === "string" ? req.query["end"] : void 0;
      const { csv, filename } = await generateExpensesCsv({ userId: user.id, period, startDate, endDate });
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (err) {
      console.error("GET /api/expenses/export/csv error:", err);
      res.status(500).json({ error: "Failed to export expenses CSV." });
    }
  });
  app2.post("/api/expenses/can-i-buy", requireAuth, async (req, res) => {
    try {
      const parsed = z.object({
        item: z.string().trim().min(1).max(120),
        pricePaise: z.number().int().min(100).max(1e9),
        category: z.string().trim().max(60).nullable().optional()
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Enter a valid item name and amount." });
        return;
      }
      const user = await resolveUser(req);
      const ctx = await fetchUserExpenseContext(user.id);
      const result = checkPurchaseAffordability({
        item: parsed.data.item,
        pricePaise: parsed.data.pricePaise,
        category: parsed.data.category ?? null,
        summary: ctx.summary
      });
      res.json({ result });
    } catch (err) {
      console.error("POST /api/expenses/can-i-buy error:", err);
      res.status(500).json({ error: "Failed to check affordability." });
    }
  });
  app2.get("/api/budgets", requireAuth, async (req, res) => {
    try {
      const user = await resolveUser(req);
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ budget: ctx.budget, categoryBudgets: ctx.categoryBudgets, summary: ctx.summary });
    } catch (err) {
      console.error("GET /api/budgets error:", err);
      res.status(500).json({ error: "Failed to load budget settings." });
    }
  });
  app2.put("/api/budgets", requireAuth, async (req, res) => {
    try {
      const parsed = budgetInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid budget values." });
        return;
      }
      const user = await resolveUser(req);
      const d = parsed.data;
      const sortedThresholds = [...new Set(d.warningThresholds)].sort((a, b) => a - b);
      await db.insert(budgets).values({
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
        isDemo: false
      }).onConflictDoUpdate({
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
          updatedAt: /* @__PURE__ */ new Date()
        }
      });
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ budget: ctx.budget, summary: ctx.summary });
    } catch (err) {
      console.error("PUT /api/budgets error:", err);
      res.status(500).json({ error: "Failed to save budget settings." });
    }
  });
  app2.put("/api/budgets/categories", requireAuth, async (req, res) => {
    try {
      const parsed = z.object({
        category: z.string().trim().min(1).max(60),
        amountPaise: z.number().int().min(100).max(1e9),
        alertThresholds: z.array(z.number().int().min(1).max(200)).min(1).max(10).default([70, 80, 90, 100])
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid category budget." });
        return;
      }
      const user = await resolveUser(req);
      await db.insert(categoryBudgets).values({
        userId: user.id,
        category: parsed.data.category,
        amountPaise: parsed.data.amountPaise,
        alertThresholds: [...new Set(parsed.data.alertThresholds)].sort((a, b) => a - b),
        isDemo: false
      }).onConflictDoUpdate({
        target: [categoryBudgets.userId, categoryBudgets.category],
        set: {
          amountPaise: parsed.data.amountPaise,
          alertThresholds: [...new Set(parsed.data.alertThresholds)].sort((a, b) => a - b),
          isDemo: false,
          updatedAt: /* @__PURE__ */ new Date()
        }
      });
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ categoryBudgets: ctx.categoryBudgets, summary: ctx.summary });
    } catch (err) {
      console.error("PUT /api/budgets/categories error:", err);
      res.status(500).json({ error: "Failed to save category budget." });
    }
  });
  app2.delete("/api/budgets/categories/:category", requireAuth, async (req, res) => {
    try {
      const category = decodeURIComponent(String(req.params["category"] || "")).trim();
      const user = await resolveUser(req);
      await db.delete(categoryBudgets).where(and4(eq5(categoryBudgets.userId, user.id), eq5(categoryBudgets.category, category)));
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ categoryBudgets: ctx.categoryBudgets, summary: ctx.summary });
    } catch (err) {
      console.error("DELETE /api/budgets/categories error:", err);
      res.status(500).json({ error: "Failed to delete category budget." });
    }
  });
  app2.post("/api/recurring-expenses", requireAuth, async (req, res) => {
    try {
      const parsed = z.object({
        title: z.string().trim().min(1).max(120),
        amountPaise: z.number().int().min(100).max(1e9),
        category: z.string().trim().min(1).max(60).default("Other"),
        paymentMethod: paymentMethodSchema.default("UPI"),
        frequency: frequencySchema.default("monthly"),
        nextDueDate: dateOnlySchema,
        status: z.enum(["active", "paused"]).default("active"),
        notes: z.string().trim().max(500).nullable().optional()
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid recurring bill." });
        return;
      }
      const user = await resolveUser(req);
      await db.insert(recurringExpenses).values({
        userId: user.id,
        ...parsed.data,
        notes: parsed.data.notes ?? null
      });
      const ctx = await fetchUserExpenseContext(user.id);
      res.status(201).json({ recurringExpenses: ctx.recurringExpenses, summary: ctx.summary });
    } catch (err) {
      console.error("POST /api/recurring-expenses error:", err);
      res.status(500).json({ error: "Failed to add recurring expense." });
    }
  });
  app2.post("/api/recurring-expenses/:id/mark-paid", requireAuth, async (req, res) => {
    try {
      const id = Number(req.params["id"]);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid ID." });
        return;
      }
      const user = await resolveUser(req);
      const [rec] = await db.select().from(recurringExpenses).where(and4(eq5(recurringExpenses.id, id), eq5(recurringExpenses.userId, user.id))).limit(1);
      if (!rec) {
        res.status(404).json({ error: "Recurring expense not found." });
        return;
      }
      const today = getTodayInTimezone(user.timezone || DEFAULT_TIMEZONE);
      await createExpenseRecord({
        userId: user.id,
        title: rec.title,
        amountPaise: rec.amountPaise,
        category: rec.category,
        paymentMethod: rec.paymentMethod,
        expenseDate: today,
        expenseType: "fixed",
        source: "recurring",
        notes: `Paid recurring ${rec.frequency} bill (due ${rec.nextDueDate})`
      });
      const nextDueDate = advanceRecurringExpenseDate(
        rec.nextDueDate,
        rec.frequency
      );
      await db.update(recurringExpenses).set({ nextDueDate, updatedAt: /* @__PURE__ */ new Date() }).where(eq5(recurringExpenses.id, rec.id));
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ recurringExpenses: ctx.recurringExpenses, expenses: ctx.expenses, summary: ctx.summary });
    } catch (err) {
      console.error("POST /api/recurring-expenses/:id/mark-paid error:", err);
      res.status(500).json({ error: "Failed to record recurring payment." });
    }
  });
  app2.delete("/api/recurring-expenses/:id", requireAuth, async (req, res) => {
    try {
      const id = Number(req.params["id"]);
      const user = await resolveUser(req);
      await db.delete(recurringExpenses).where(and4(eq5(recurringExpenses.id, id), eq5(recurringExpenses.userId, user.id)));
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ recurringExpenses: ctx.recurringExpenses, summary: ctx.summary });
    } catch (err) {
      console.error("DELETE /api/recurring-expenses/:id error:", err);
      res.status(500).json({ error: "Failed to delete recurring expense." });
    }
  });
  app2.put("/api/expense-alerts/prefs", requireAuth, async (req, res) => {
    try {
      const parsed = z.object({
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
        timezone: z.string().trim().min(1).max(64).optional()
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid alert preference settings." });
        return;
      }
      const user = await resolveUser(req);
      await getOrCreateExpensePrefs(user.id, user.timezone || DEFAULT_TIMEZONE);
      await db.update(expenseNotificationPrefs).set({ ...parsed.data, updatedAt: /* @__PURE__ */ new Date() }).where(eq5(expenseNotificationPrefs.userId, user.id));
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ prefs: ctx.prefs });
    } catch (err) {
      console.error("PUT /api/expense-alerts/prefs error:", err);
      res.status(500).json({ error: "Failed to update alert preferences." });
    }
  });
  app2.post("/api/expense-alerts/test-budget-alert", requireAuth, async (req, res) => {
    try {
      const user = await resolveUser(req);
      const result = await evaluateAndSendBudgetAlerts(user.id, { forceSendTest: true });
      if (result.alertsSent === 0) {
        res.status(400).json({ error: result.error || "Could not deliver test alert via Telegram." });
        return;
      }
      res.json({ ok: true, message: "Test budget alert sent to Telegram." });
    } catch (err) {
      console.error("POST /api/expense-alerts/test-budget-alert error:", err);
      res.status(500).json({ error: "Failed to send test budget alert." });
    }
  });
  app2.post("/api/expense-alerts/schedule-test-report", requireAuth, async (req, res) => {
    try {
      const user = await resolveUser(req);
      await getOrCreateExpensePrefs(user.id, user.timezone || DEFAULT_TIMEZONE);
      const fireAt = new Date(Date.now() + 6e4);
      await db.update(expenseNotificationPrefs).set({ pendingTestReportAt: fireAt, updatedAt: /* @__PURE__ */ new Date() }).where(eq5(expenseNotificationPrefs.userId, user.id));
      res.json({ ok: true, scheduledAt: fireAt.toISOString() });
    } catch (err) {
      console.error("POST /api/expense-alerts/schedule-test-report error:", err);
      res.status(500).json({ error: "Failed to schedule 1-minute test report." });
    }
  });
  app2.post("/api/expense-demo/setup", requireAuth, async (req, res) => {
    try {
      const user = await resolveUser(req);
      const includeSubs = req.body?.includeUpcomingSubs !== false;
      const summary = await setupExpenseHackathonDemo(user.id, includeSubs);
      res.json({ ok: true, summary });
    } catch (err) {
      console.error("POST /api/expense-demo/setup error:", err);
      res.status(500).json({ error: "Failed to set up demo scenario." });
    }
  });
  app2.post("/api/expense-demo/simulate-overspending", requireAuth, async (req, res) => {
    try {
      const user = await resolveUser(req);
      const tz = user.timezone || DEFAULT_TIMEZONE;
      const today = getTodayInTimezone(tz);
      const bounds = getBudgetPeriodBounds(1, tz);
      const targetDate = today >= bounds.periodStart && today <= bounds.periodEnd ? today : bounds.periodStart;
      const result = await createExpenseRecord({
        userId: user.id,
        title: "Demo Dinner Outing",
        amountPaise: 6e4,
        // ₹600 -> moves ₹7,500 to ₹8,100 (81% used, ₹100 shortfall against ₹2,000 reserved)
        category: "Food & Dining",
        paymentMethod: "UPI",
        expenseDate: targetDate,
        notes: "Hackathon demo overspending simulation",
        source: "demo",
        isDemo: true
      });
      res.json(result);
    } catch (err) {
      console.error("POST /api/expense-demo/simulate-overspending error:", err);
      res.status(500).json({ error: "Failed to simulate overspending." });
    }
  });
  app2.post("/api/expenses/assistant/ask", requireAuth, async (req, res) => {
    try {
      const parsed = z.object({
        question: z.string().trim().min(1, "Please enter a question.").max(300)
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid question." });
        return;
      }
      const user = await resolveUser(req);
      const ctx = await fetchUserExpenseContext(user.id);
      const answer = answerExpenseQuestion(parsed.data.question, ctx.summary, ctx.expenses);
      res.json({ answer });
    } catch (err) {
      console.error("POST /api/expenses/assistant/ask error:", err);
      res.status(500).json({ error: "Failed to answer question." });
    }
  });
  app2.post("/api/expenses/import-commit", requireAuth, async (req, res) => {
    try {
      const importItemSchema = z.object({
        title: z.string().trim().min(1, "Expense title is required").max(120),
        amountPaise: z.number().int().min(100, "Amount must be at least \u20B91").max(1e9),
        category: z.string().trim().min(1).max(60).default("Other"),
        paymentMethod: paymentMethodSchema.default("UPI"),
        merchantName: z.string().trim().max(120).nullable().optional(),
        expenseDate: dateOnlySchema,
        notes: z.string().trim().max(500).nullable().optional()
      });
      const parsed = z.object({
        rows: z.array(importItemSchema).min(1, "Select at least one transaction to import").max(100)
      }).safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid import rows." });
        return;
      }
      const user = await resolveUser(req);
      const tz = user.timezone || DEFAULT_TIMEZONE;
      const currency = user.preferredCurrency || "INR";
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
          expenseType: r.category === "Subscriptions" ? "subscription" : "variable",
          source: "import",
          isDemo: false
        }))
      );
      void evaluateAndSendBudgetAlerts(user.id, {
        triggerCategory: parsed.data.rows[0]?.category
      });
      const ctx = await fetchUserExpenseContext(user.id);
      res.status(201).json({
        ok: true,
        importedCount: parsed.data.rows.length,
        expenses: ctx.expenses,
        summary: ctx.summary
      });
    } catch (err) {
      console.error("POST /api/expenses/import-commit error:", err);
      res.status(500).json({ error: "Failed to import expenses." });
    }
  });
  app2.post("/api/expense-demo/reset", requireAuth, async (req, res) => {
    try {
      const user = await resolveUser(req);
      await resetExpenseDemoData(user.id);
      const ctx = await fetchUserExpenseContext(user.id);
      res.json({ ok: true, summary: ctx.summary });
    } catch (err) {
      console.error("POST /api/expense-demo/reset error:", err);
      res.status(500).json({ error: "Failed to reset demo data." });
    }
  });
}

// src/server/admin-routes.ts
import { desc as desc5, eq as eq6, inArray, lt, sql } from "drizzle-orm";
import { z as z2 } from "zod";
function resolveBaseUrlForAdmin(req) {
  const configured = process.env["APP_BASE_URL"]?.trim() || process.env["APP_URL"]?.trim();
  if (configured && configured.startsWith("https://")) {
    return configured.replace(/\/$/, "");
  }
  const forwardedHost = req.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || req.get("host")?.trim();
  if (!host || /^(localhost|127\.0\.0\.1)(:|$)/i.test(host)) return void 0;
  const proto = req.get("x-forwarded-proto")?.split(",")[0]?.trim() || req.protocol;
  if (proto === "https" || Boolean(process.env["VERCEL"])) {
    return `https://${host}`;
  }
  return void 0;
}
var idParamSchema = z2.coerce.number().int().positive();
function registerAdminRoutes(app2) {
  app2.get("/api/admin/overview", requireAuth, requireAdmin, async (_req, res) => {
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
        processedUpdatesCountRow
      ] = await Promise.all([
        db.select().from(users),
        db.select().from(telegramConnections),
        db.select().from(budgets),
        db.select({
          id: expenses.id,
          userId: expenses.userId,
          amountPaise: expenses.amountPaise,
          category: expenses.category,
          expenseDate: expenses.expenseDate,
          source: expenses.source,
          isDemo: expenses.isDemo
        }).from(expenses),
        db.select({
          id: recurringExpenses.id,
          status: recurringExpenses.status,
          isDemo: recurringExpenses.isDemo
        }).from(recurringExpenses),
        db.select({
          id: subscriptions.id,
          amountPaise: subscriptions.amountPaise,
          billingCycle: subscriptions.billingCycle,
          category: subscriptions.category,
          status: subscriptions.status,
          isDemo: subscriptions.isDemo
        }).from(subscriptions),
        db.select({
          id: reminders.id,
          status: reminders.status
        }).from(reminders),
        db.select({
          id: notificationHistory.id,
          deliveryStatus: notificationHistory.deliveryStatus
        }).from(notificationHistory),
        db.select({
          id: expenseAlertHistory.id,
          deliveryStatus: expenseAlertHistory.deliveryStatus
        }).from(expenseAlertHistory),
        db.select({
          id: paymentHistory.id,
          amountPaise: paymentHistory.amountPaise
        }).from(paymentHistory),
        db.select({ count: sql`count(*)::int` }).from(categoryBudgets),
        db.select({ count: sql`count(*)::int` }).from(customExpenseCategories),
        db.select({ count: sql`count(*)::int` }).from(telegramLinkTokens),
        db.select({ count: sql`count(*)::int` }).from(telegramSessions),
        db.select({ count: sql`count(*)::int` }).from(telegramProcessedUpdates)
      ]);
      const nowMs = Date.now();
      const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1e3;
      const thirtyDaysAgo = nowMs - 30 * 24 * 60 * 60 * 1e3;
      const users7dCount = allUsers.filter((u) => u.createdAt.getTime() >= sevenDaysAgo).length;
      const users30dCount = allUsers.filter((u) => u.createdAt.getTime() >= thirtyDaysAgo).length;
      const telegramConnectedCount = allUsers.filter((u) => u.telegramConnected).length;
      const budgetsConfiguredCount = allBudgets.filter((b) => b.monthlyBudgetPaise > 0).length;
      const expensesTotalPaise = allExpenses.reduce((acc, e) => acc + e.amountPaise, 0);
      const expensesDemoCount = allExpenses.filter((e) => e.isDemo).length;
      const activeSubscriptions = allSubs.filter((s) => s.status === "active");
      const pausedSubscriptionsCount = allSubs.filter((s) => s.status === "paused").length;
      const monthlySubBurnPaise = Math.round(
        activeSubscriptions.reduce(
          (acc, s) => acc + getMonthlyEquivalentPaise({
            amountPaise: s.amountPaise,
            billingCycle: s.billingCycle === "yearly" ? "yearly" : "monthly"
          }),
          0
        )
      );
      const yearlySubVolumePaise = monthlySubBurnPaise * 12;
      const remindersPendingCount = allReminders.filter((r) => r.status === "pending").length;
      const remindersSentCount = allReminders.filter((r) => r.status === "sent").length;
      const remindersFailedCount = allReminders.filter((r) => r.status === "failed").length;
      const notifSentCount = allNotifs.filter((n) => n.deliveryStatus === "sent").length;
      const notifFailedCount = allNotifs.filter((n) => n.deliveryStatus === "failed").length;
      const expAlertSentCount = allExpAlerts.filter((a) => a.deliveryStatus === "sent").length;
      const expAlertFailedCount = allExpAlerts.filter((a) => a.deliveryStatus === "failed").length;
      const paymentsTotalPaise = allPayments.reduce((acc, p) => acc + p.amountPaise, 0);
      const todayStr = getTodayInTimezone("Asia/Kolkata");
      const todayDate = /* @__PURE__ */ new Date(`${todayStr}T00:00:00Z`);
      const trendMap = /* @__PURE__ */ new Map();
      for (let i = 13; i >= 0; i--) {
        const d = new Date(todayDate.getTime() - i * 24 * 60 * 60 * 1e3);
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
      const expCatMap = /* @__PURE__ */ new Map();
      for (const e of allExpenses) {
        const cur = expCatMap.get(e.category) ?? { category: e.category, count: 0, totalPaise: 0 };
        cur.count += 1;
        cur.totalPaise += e.amountPaise;
        expCatMap.set(e.category, cur);
      }
      const topExpenseCategories = [...expCatMap.values()].sort((a, b) => b.totalPaise - a.totalPaise).slice(0, 8);
      const subCatMap = /* @__PURE__ */ new Map();
      for (const s of activeSubscriptions) {
        const cur = subCatMap.get(s.category) ?? { category: s.category, count: 0, monthlyPaise: 0 };
        cur.count += 1;
        cur.monthlyPaise += Math.round(
          getMonthlyEquivalentPaise({
            amountPaise: s.amountPaise,
            billingCycle: s.billingCycle === "yearly" ? "yearly" : "monthly"
          })
        );
        subCatMap.set(s.category, cur);
      }
      const topSubscriptionCategories = [...subCatMap.values()].sort((a, b) => b.monthlyPaise - a.monthlyPaise).slice(0, 8);
      const tgEnv = getTelegramEnvConfig();
      const tgRuntime = getTelegramRuntimeState();
      const botInfo = tgEnv.isConfigured ? await fetchBotInfo() : { ok: false, username: void 0 };
      let webhookUrl = null;
      let webhookPendingUpdates = 0;
      let webhookLastError = null;
      if (tgEnv.isConfigured) {
        try {
          const whRes = await fetch(`https://api.telegram.org/bot${tgEnv.token}/getWebhookInfo`);
          if (whRes.ok) {
            const whJson = await whRes.json();
            if (whJson.ok && whJson.result) {
              webhookUrl = whJson.result.url || null;
              webhookPendingUpdates = whJson.result.pending_update_count ?? 0;
              webhookLastError = whJson.result.last_error_message || null;
            }
          }
        } catch {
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
          recurringActiveCount: allRecurring.filter((r) => r.status === "active").length,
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
          paymentsTotalPaise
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
          telegram_processed_updates: processedUpdatesCountRow[0]?.count ?? 0
        },
        system: {
          nodeVersion: process.version,
          runtime: process.env["VERCEL"] ? "Vercel Serverless" : "Node.js Express",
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
            webhookLastError
          }
        }
      });
    } catch (err) {
      console.error("Admin overview error:", err);
      res.status(500).json({ error: "Failed to load admin overview." });
    }
  });
  app2.get("/api/admin/users", requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [allUsers, allConns, allBudgets, allExpenses, allSubs, allRecurring, allExpAlerts] = await Promise.all([
        db.select().from(users).orderBy(desc5(users.createdAt)),
        db.select().from(telegramConnections),
        db.select().from(budgets),
        db.select({
          userId: expenses.userId,
          amountPaise: expenses.amountPaise,
          isDemo: expenses.isDemo
        }).from(expenses),
        db.select({
          userId: subscriptions.userId,
          amountPaise: subscriptions.amountPaise,
          billingCycle: subscriptions.billingCycle,
          status: subscriptions.status,
          isDemo: subscriptions.isDemo
        }).from(subscriptions),
        db.select({ userId: recurringExpenses.userId, isDemo: recurringExpenses.isDemo }).from(recurringExpenses),
        db.select({ userId: expenseAlertHistory.userId }).from(expenseAlertHistory)
      ]);
      const connByUser = new Map(allConns.map((c) => [c.userId, c]));
      const budgetByUser = new Map(allBudgets.map((b) => [b.userId, b]));
      const expAgg = /* @__PURE__ */ new Map();
      for (const e of allExpenses) {
        const cur = expAgg.get(e.userId) ?? { count: 0, totalPaise: 0, hasDemo: false };
        cur.count += 1;
        cur.totalPaise += e.amountPaise;
        if (e.isDemo) cur.hasDemo = true;
        expAgg.set(e.userId, cur);
      }
      const subAgg = /* @__PURE__ */ new Map();
      for (const s of allSubs) {
        const cur = subAgg.get(s.userId) ?? {
          count: 0,
          activeCount: 0,
          monthlyBurnPaise: 0,
          hasDemo: false
        };
        cur.count += 1;
        if (s.status === "active") {
          cur.activeCount += 1;
          cur.monthlyBurnPaise += Math.round(
            getMonthlyEquivalentPaise({
              amountPaise: s.amountPaise,
              billingCycle: s.billingCycle === "yearly" ? "yearly" : "monthly"
            })
          );
        }
        if (s.isDemo) cur.hasDemo = true;
        subAgg.set(s.userId, cur);
      }
      const recCount = /* @__PURE__ */ new Map();
      for (const r of allRecurring) {
        const cur = recCount.get(r.userId) ?? { count: 0, hasDemo: false };
        cur.count += 1;
        if (r.isDemo) cur.hasDemo = true;
        recCount.set(r.userId, cur);
      }
      const alertCount = /* @__PURE__ */ new Map();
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
          hasDemo: false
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
          telegramConnected: u.telegramConnected && conn?.connectionStatus === "connected",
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
          updatedAt: u.updatedAt.toISOString()
        };
      });
      res.json({ users: rows });
    } catch (err) {
      console.error("Admin users list error:", err);
      res.status(500).json({ error: "Failed to load users list." });
    }
  });
  app2.get("/api/admin/users/:userId", requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params["userId"]);
      if (!parsedId.success) {
        res.status(400).json({ error: "Invalid user ID." });
        return;
      }
      const userId = parsedId.data;
      const [user] = await db.select().from(users).where(eq6(users.id, userId)).limit(1);
      if (!user) {
        res.status(404).json({ error: "User not found." });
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
        userPayments
      ] = await Promise.all([
        db.select().from(telegramConnections).where(eq6(telegramConnections.userId, userId)).limit(1),
        db.select().from(budgets).where(eq6(budgets.userId, userId)).limit(1),
        db.select().from(categoryBudgets).where(eq6(categoryBudgets.userId, userId)),
        db.select().from(subscriptions).where(eq6(subscriptions.userId, userId)).orderBy(desc5(subscriptions.createdAt)),
        db.select().from(expenses).where(eq6(expenses.userId, userId)).orderBy(desc5(expenses.expenseDate), desc5(expenses.createdAt)).limit(60),
        db.select().from(recurringExpenses).where(eq6(recurringExpenses.userId, userId)),
        db.select().from(notificationHistory).where(eq6(notificationHistory.userId, userId)).orderBy(desc5(notificationHistory.sentAt)).limit(30),
        db.select().from(expenseAlertHistory).where(eq6(expenseAlertHistory.userId, userId)).orderBy(desc5(expenseAlertHistory.sentAt)).limit(30),
        db.select().from(paymentHistory).where(eq6(paymentHistory.userId, userId)).orderBy(desc5(paymentHistory.createdAt)).limit(30)
      ]);
      res.json({
        user: {
          ...user,
          createdAt: user.createdAt.toISOString(),
          updatedAt: user.updatedAt.toISOString()
        },
        telegramConnection: tgConn ? {
          ...tgConn,
          connectedAt: tgConn.connectedAt.toISOString()
        } : null,
        budget: budget ?? null,
        categoryBudgets: catBudgets,
        subscriptions: userSubs,
        expenses: userExpenses,
        recurringExpenses: userRecurring,
        notificationHistory: userNotifs,
        expenseAlertHistory: userAlerts,
        paymentHistory: userPayments
      });
    } catch (err) {
      console.error("Admin user detail error:", err);
      res.status(500).json({ error: "Failed to inspect user." });
    }
  });
  app2.patch("/api/admin/users/:userId", requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params["userId"]);
      if (!parsedId.success) {
        res.status(400).json({ error: "Invalid user ID." });
        return;
      }
      const schema = z2.object({
        telegramNotificationsEnabled: z2.boolean().optional(),
        timezone: z2.string().trim().min(1).max(64).optional(),
        fullName: z2.string().trim().min(1).max(120).optional()
      });
      const parsedBody = schema.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json({ error: parsedBody.error.issues[0]?.message || "Invalid user update." });
        return;
      }
      const updates = { updatedAt: /* @__PURE__ */ new Date() };
      if (parsedBody.data.telegramNotificationsEnabled !== void 0) {
        updates.telegramNotificationsEnabled = parsedBody.data.telegramNotificationsEnabled;
      }
      if (parsedBody.data.timezone !== void 0) updates.timezone = parsedBody.data.timezone;
      if (parsedBody.data.fullName !== void 0) updates.fullName = parsedBody.data.fullName;
      const [updated] = await db.update(users).set(updates).where(eq6(users.id, parsedId.data)).returning();
      if (!updated) {
        res.status(404).json({ error: "User not found." });
        return;
      }
      res.json({ ok: true, user: updated });
    } catch (err) {
      console.error("Admin user update error:", err);
      res.status(500).json({ error: "Failed to update user." });
    }
  });
  app2.post("/api/admin/users/:userId/telegram-dm", requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params["userId"]);
      if (!parsedId.success) {
        res.status(400).json({ error: "Invalid user ID." });
        return;
      }
      const schema = z2.object({
        message: z2.string().trim().min(1, "Message cannot be empty").max(2e3)
      });
      const parsedBody = schema.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json({ error: parsedBody.error.issues[0]?.message || "Invalid message." });
        return;
      }
      const [conn] = await db.select().from(telegramConnections).where(eq6(telegramConnections.userId, parsedId.data)).limit(1);
      if (!conn || conn.connectionStatus !== "connected") {
        res.status(400).json({ error: "User does not have an active Telegram connection." });
        return;
      }
      const text2 = `\u{1F4E3} Message from YaadRakho Admin

${parsedBody.data.message}`;
      const delivery = await sendTelegramMessage({
        chatId: conn.telegramChatId,
        text: text2
      });
      await logNotification({
        userId: parsedId.data,
        subscriptionName: "Admin Direct Message",
        notificationType: "admin_dm",
        message: text2,
        deliveryStatus: delivery.ok ? "sent" : "failed",
        errorMessage: delivery.error ?? null
      });
      if (!delivery.ok) {
        res.status(delivery.notConfigured ? 503 : 400).json({
          error: delivery.error || "Telegram delivery failed."
        });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      console.error("Admin DM error:", err);
      res.status(500).json({ error: "Failed to send Telegram message." });
    }
  });
  app2.post("/api/admin/users/:userId/disconnect-telegram", requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params["userId"]);
      if (!parsedId.success) {
        res.status(400).json({ error: "Invalid user ID." });
        return;
      }
      await disconnectTelegramForUser(parsedId.data);
      res.json({ ok: true });
    } catch (err) {
      console.error("Admin disconnect telegram error:", err);
      res.status(500).json({ error: "Failed to disconnect user Telegram." });
    }
  });
  app2.post("/api/admin/users/:userId/clear-demo", requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params["userId"]);
      if (!parsedId.success) {
        res.status(400).json({ error: "Invalid user ID." });
        return;
      }
      await clearDemoSubscriptionsForUser(parsedId.data);
      await resetExpenseDemoData(parsedId.data);
      res.json({ ok: true });
    } catch (err) {
      console.error("Admin clear user demo error:", err);
      res.status(500).json({ error: "Failed to clear demo data for user." });
    }
  });
  app2.delete("/api/admin/users/:userId", requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params["userId"]);
      if (!parsedId.success) {
        res.status(400).json({ error: "Invalid user ID." });
        return;
      }
      const [target] = await db.select().from(users).where(eq6(users.id, parsedId.data)).limit(1);
      if (!target) {
        res.status(404).json({ error: "User not found." });
        return;
      }
      if (isOwnerAdminEmail(target.email)) {
        res.status(400).json({ error: "Owner admin account cannot be deleted from the admin panel." });
        return;
      }
      await db.delete(users).where(eq6(users.id, target.id));
      res.json({ ok: true });
    } catch (err) {
      console.error("Admin delete user error:", err);
      res.status(500).json({ error: "Failed to delete user." });
    }
  });
  app2.get("/api/admin/ledgers", requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [allUsers, expRows, subRows, payRows] = await Promise.all([
        db.select({ id: users.id, fullName: users.fullName, email: users.email }).from(users),
        db.select().from(expenses).orderBy(desc5(expenses.expenseDate), desc5(expenses.createdAt)).limit(250),
        db.select().from(subscriptions).orderBy(desc5(subscriptions.createdAt)).limit(250),
        db.select().from(paymentHistory).orderBy(desc5(paymentHistory.createdAt)).limit(150)
      ]);
      const userById = new Map(allUsers.map((u) => [u.id, u]));
      res.json({
        expenses: expRows.map((e) => ({
          ...e,
          userEmail: userById.get(e.userId)?.email || "Unknown",
          userName: userById.get(e.userId)?.fullName || "Unknown",
          createdAt: e.createdAt.toISOString(),
          updatedAt: e.updatedAt.toISOString()
        })),
        subscriptions: subRows.map((s) => ({
          ...s,
          userEmail: userById.get(s.userId)?.email || "Unknown",
          userName: userById.get(s.userId)?.fullName || "Unknown",
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString()
        })),
        payments: payRows.map((p) => ({
          ...p,
          userEmail: userById.get(p.userId)?.email || "Unknown",
          userName: userById.get(p.userId)?.fullName || "Unknown",
          createdAt: p.createdAt.toISOString()
        }))
      });
    } catch (err) {
      console.error("Admin ledgers error:", err);
      res.status(500).json({ error: "Failed to load platform ledgers." });
    }
  });
  app2.delete("/api/admin/expenses/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params["id"]);
      if (!parsedId.success) {
        res.status(400).json({ error: "Invalid expense ID." });
        return;
      }
      await db.delete(expenses).where(eq6(expenses.id, parsedId.data));
      res.json({ ok: true });
    } catch (err) {
      console.error("Admin delete expense error:", err);
      res.status(500).json({ error: "Failed to delete expense." });
    }
  });
  app2.delete("/api/admin/subscriptions/:id", requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params["id"]);
      if (!parsedId.success) {
        res.status(400).json({ error: "Invalid subscription ID." });
        return;
      }
      await db.delete(subscriptions).where(eq6(subscriptions.id, parsedId.data));
      res.json({ ok: true });
    } catch (err) {
      console.error("Admin delete subscription error:", err);
      res.status(500).json({ error: "Failed to delete subscription." });
    }
  });
  app2.get("/api/admin/logs", requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [allUsers, allSubs, remRows, notifRows, alertRows] = await Promise.all([
        db.select({ id: users.id, fullName: users.fullName, email: users.email }).from(users),
        db.select({ id: subscriptions.id, subscriptionName: subscriptions.subscriptionName }).from(subscriptions),
        db.select().from(reminders).orderBy(desc5(reminders.scheduledDateTime)).limit(150),
        db.select().from(notificationHistory).orderBy(desc5(notificationHistory.sentAt)).limit(150),
        db.select().from(expenseAlertHistory).orderBy(desc5(expenseAlertHistory.sentAt)).limit(150)
      ]);
      const userById = new Map(allUsers.map((u) => [u.id, u]));
      const subById = new Map(allSubs.map((s) => [s.id, s.subscriptionName]));
      res.json({
        reminders: remRows.map((r) => ({
          ...r,
          userEmail: userById.get(r.userId)?.email || "Unknown",
          subscriptionName: subById.get(r.subscriptionId) || "Deleted Plan",
          scheduledDateTime: r.scheduledDateTime.toISOString(),
          sentAt: r.sentAt ? r.sentAt.toISOString() : null,
          nextRetryAt: r.nextRetryAt ? r.nextRetryAt.toISOString() : null,
          createdAt: r.createdAt.toISOString()
        })),
        notificationHistory: notifRows.map((n) => ({
          ...n,
          userEmail: userById.get(n.userId)?.email || "Unknown",
          sentAt: n.sentAt.toISOString()
        })),
        expenseAlertHistory: alertRows.map((a) => ({
          ...a,
          userEmail: userById.get(a.userId)?.email || "Unknown",
          sentAt: a.sentAt.toISOString()
        }))
      });
    } catch (err) {
      console.error("Admin logs error:", err);
      res.status(500).json({ error: "Failed to load logs." });
    }
  });
  app2.post("/api/admin/reminders/:id/cancel", requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params["id"]);
      if (!parsedId.success) {
        res.status(400).json({ error: "Invalid reminder ID." });
        return;
      }
      await db.update(reminders).set({ status: "cancelled" }).where(eq6(reminders.id, parsedId.data));
      res.json({ ok: true });
    } catch (err) {
      console.error("Admin cancel reminder error:", err);
      res.status(500).json({ error: "Failed to cancel reminder." });
    }
  });
  app2.post("/api/admin/reminders/:id/retry", requireAuth, requireAdmin, async (req, res) => {
    try {
      const parsedId = idParamSchema.safeParse(req.params["id"]);
      if (!parsedId.success) {
        res.status(400).json({ error: "Invalid reminder ID." });
        return;
      }
      await db.update(reminders).set({
        status: "pending",
        retryCount: 0,
        nextRetryAt: /* @__PURE__ */ new Date(),
        errorMessage: null
      }).where(eq6(reminders.id, parsedId.data));
      res.json({ ok: true });
    } catch (err) {
      console.error("Admin retry reminder error:", err);
      res.status(500).json({ error: "Failed to requeue reminder." });
    }
  });
  app2.post("/api/admin/telegram/broadcast", requireAuth, requireAdmin, async (req, res) => {
    try {
      const schema = z2.object({
        message: z2.string().trim().min(1, "Broadcast message is required").max(2e3),
        target: z2.enum(["all", "enabled_only"]).default("enabled_only")
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid broadcast payload." });
        return;
      }
      const tgEnv = getTelegramEnvConfig();
      if (!tgEnv.isConfigured) {
        res.status(503).json({ error: "TELEGRAM_BOT_TOKEN is not configured on the server." });
        return;
      }
      const connectedRows = await db.select({
        userId: users.id,
        email: users.email,
        notificationsEnabled: users.telegramNotificationsEnabled,
        chatId: telegramConnections.telegramChatId,
        status: telegramConnections.connectionStatus
      }).from(telegramConnections).innerJoin(users, eq6(telegramConnections.userId, users.id));
      const targets = connectedRows.filter(
        (r) => r.status === "connected" && (parsed.data.target === "all" || r.notificationsEnabled)
      );
      const text2 = `\u{1F4E2} YaadRakho Announcement

${parsed.data.message}`;
      let sent = 0;
      let failed = 0;
      const errors = [];
      for (const row of targets) {
        const result = await sendTelegramMessage({ chatId: row.chatId, text: text2 });
        await logNotification({
          userId: row.userId,
          subscriptionName: "Admin Broadcast",
          notificationType: "admin_broadcast",
          message: text2,
          deliveryStatus: result.ok ? "sent" : "failed",
          errorMessage: result.error ?? null
        });
        if (result.ok) {
          sent += 1;
        } else {
          failed += 1;
          errors.push(`${row.email}: ${result.error || "Failed"}`);
        }
      }
      res.json({ ok: true, totalTargeted: targets.length, sent, failed, errors });
    } catch (err) {
      console.error("Admin broadcast error:", err);
      res.status(500).json({ error: "Failed to send broadcast." });
    }
  });
  app2.post("/api/admin/telegram/action", requireAuth, requireAdmin, async (req, res) => {
    try {
      const schema = z2.object({
        action: z2.enum(["webhook", "polling", "poll_now", "register_commands", "run_scheduler"])
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid Telegram action." });
        return;
      }
      if (parsed.data.action === "webhook") {
        const result = await setupTelegramWebhook(resolveBaseUrlForAdmin(req));
        res.status(result.ok ? 200 : 400).json(result);
        return;
      }
      if (parsed.data.action === "polling") {
        const result = await switchToPollingMode();
        res.status(result.ok ? 200 : 400).json(result);
        return;
      }
      if (parsed.data.action === "poll_now") {
        const result = await syncTelegramUpdatesNow();
        res.json(result);
        return;
      }
      if (parsed.data.action === "register_commands") {
        const ok = await registerBotCommands();
        res.status(ok ? 200 : 400).json({ ok });
        return;
      }
      const reminderStats = await processDueReminders();
      await processScheduledExpenseReports();
      res.json({ ok: true, reminderStats });
    } catch (err) {
      console.error("Admin telegram action error:", err);
      res.status(500).json({ error: "Failed to execute Telegram admin action." });
    }
  });
  app2.post("/api/admin/maintenance/cleanup", requireAuth, requireAdmin, async (req, res) => {
    try {
      const schema = z2.object({
        task: z2.enum(["expired_tokens", "old_updates", "failed_reminders", "all_demo_data"])
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: "Invalid maintenance task." });
        return;
      }
      const now = /* @__PURE__ */ new Date();
      if (parsed.data.task === "expired_tokens") {
        const deletedTokens = await db.delete(telegramLinkTokens).where(lt(telegramLinkTokens.expiresAt, now)).returning({ id: telegramLinkTokens.id });
        const deletedSessions = await db.delete(telegramSessions).where(lt(telegramSessions.expiresAt, now)).returning({ id: telegramSessions.id });
        res.json({
          ok: true,
          deletedCount: deletedTokens.length + deletedSessions.length,
          detail: `Removed ${deletedTokens.length} expired link tokens & ${deletedSessions.length} expired chat sessions.`
        });
        return;
      }
      if (parsed.data.task === "old_updates") {
        const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1e3);
        const deleted = await db.delete(telegramProcessedUpdates).where(lt(telegramProcessedUpdates.processedAt, cutoff)).returning({ id: telegramProcessedUpdates.updateId });
        res.json({
          ok: true,
          deletedCount: deleted.length,
          detail: `Cleared ${deleted.length} processed Telegram update logs older than 7 days.`
        });
        return;
      }
      if (parsed.data.task === "failed_reminders") {
        const deleted = await db.delete(reminders).where(inArray(reminders.status, ["failed", "cancelled"])).returning({ id: reminders.id });
        res.json({
          ok: true,
          deletedCount: deleted.length,
          detail: `Purged ${deleted.length} failed/cancelled reminder records.`
        });
        return;
      }
      const [dExp, dSubs, dRec, dNotif, dAlert] = await Promise.all([
        db.delete(expenses).where(eq6(expenses.isDemo, true)).returning({ id: expenses.id }),
        db.delete(subscriptions).where(eq6(subscriptions.isDemo, true)).returning({ id: subscriptions.id }),
        db.delete(recurringExpenses).where(eq6(recurringExpenses.isDemo, true)).returning({ id: recurringExpenses.id }),
        db.delete(notificationHistory).where(eq6(notificationHistory.isDemo, true)).returning({ id: notificationHistory.id }),
        db.delete(expenseAlertHistory).where(eq6(expenseAlertHistory.isDemo, true)).returning({ id: expenseAlertHistory.id })
      ]);
      const total = dExp.length + dSubs.length + dRec.length + dNotif.length + dAlert.length;
      res.json({
        ok: true,
        deletedCount: total,
        detail: `Removed ${total} sample/demo rows across expenses, subscriptions, recurring bills & alerts.`
      });
    } catch (err) {
      console.error("Admin maintenance cleanup error:", err);
      res.status(500).json({ error: "Cleanup task failed." });
    }
  });
  app2.get("/api/admin/export/csv", requireAuth, requireAdmin, async (req, res) => {
    try {
      const typeParam = String(req.query["type"] || "users");
      const allUsers = await db.select().from(users).orderBy(desc5(users.createdAt));
      const userEmailById = new Map(allUsers.map((u) => [u.id, u.email]));
      if (typeParam === "expenses") {
        const rows = await db.select().from(expenses).orderBy(desc5(expenses.expenseDate));
        const headers2 = ["ID", "User Email", "Date", "Time", "Title", "Category", "Amount (INR)", "Method", "Type", "Source", "Demo"];
        const lines2 = [headers2.map(escapeCsvCell).join(",")];
        for (const r of rows) {
          lines2.push(
            [
              r.id,
              userEmailById.get(r.userId) || "",
              r.expenseDate,
              r.expenseTime,
              r.title,
              r.category,
              (r.amountPaise / 100).toFixed(2),
              r.paymentMethod,
              r.expenseType,
              r.source,
              r.isDemo ? "Yes" : "No"
            ].map(escapeCsvCell).join(",")
          );
        }
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", 'attachment; filename="yaadrakho-admin-expenses.csv"');
        res.send(lines2.join("\n"));
        return;
      }
      if (typeParam === "subscriptions") {
        const rows = await db.select().from(subscriptions).orderBy(desc5(subscriptions.createdAt));
        const headers2 = ["ID", "User Email", "Plan Name", "Category", "Amount (INR)", "Cycle", "Next Renewal", "Status", "Method", "Demo"];
        const lines2 = [headers2.map(escapeCsvCell).join(",")];
        for (const r of rows) {
          lines2.push(
            [
              r.id,
              userEmailById.get(r.userId) || "",
              r.subscriptionName,
              r.category,
              (r.amountPaise / 100).toFixed(2),
              r.billingCycle,
              r.nextRenewalDate,
              r.status,
              r.paymentMethod || "",
              r.isDemo ? "Yes" : "No"
            ].map(escapeCsvCell).join(",")
          );
        }
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", 'attachment; filename="yaadrakho-admin-subscriptions.csv"');
        res.send(lines2.join("\n"));
        return;
      }
      const headers = ["ID", "Full Name", "Email", "Currency", "Timezone", "Telegram Connected", "TG Alerts", "Created At"];
      const lines = [headers.map(escapeCsvCell).join(",")];
      for (const u of allUsers) {
        lines.push(
          [
            u.id,
            u.fullName,
            u.email,
            u.preferredCurrency,
            u.timezone,
            u.telegramConnected ? "Yes" : "No",
            u.telegramNotificationsEnabled ? "Enabled" : "Paused",
            u.createdAt.toISOString()
          ].map(escapeCsvCell).join(",")
        );
      }
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="yaadrakho-admin-users.csv"');
      res.send(lines.join("\n"));
    } catch (err) {
      console.error("Admin CSV export error:", err);
      res.status(500).json({ error: "Failed to export admin CSV." });
    }
  });
  app2.get("/api/admin/export/backup-json", requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [allUsers, allBudgets, allCatBudgets, allSubs, allExpenses, allRecurring, allPayments] = await Promise.all([
        db.select().from(users),
        db.select().from(budgets),
        db.select().from(categoryBudgets),
        db.select().from(subscriptions),
        db.select().from(expenses),
        db.select().from(recurringExpenses),
        db.select().from(paymentHistory)
      ]);
      const payload = {
        exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
        service: "YaadRakho",
        data: {
          users: allUsers,
          budgets: allBudgets,
          categoryBudgets: allCatBudgets,
          subscriptions: allSubs,
          expenses: allExpenses,
          recurringExpenses: allRecurring,
          paymentHistory: allPayments
        }
      };
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="yaadrakho-backup-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.json"`
      );
      res.send(JSON.stringify(payload, null, 2));
    } catch (err) {
      console.error("Admin JSON backup error:", err);
      res.status(500).json({ error: "Failed to export backup JSON." });
    }
  });
}

// src/server/split-routes.ts
import { and as and5, desc as desc6, eq as eq7, inArray as inArray2 } from "drizzle-orm";
import { z as z3 } from "zod";
var UPI_VPA_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/;
var DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
function sanitizeOptionalVpa(raw) {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!UPI_VPA_REGEX.test(trimmed)) return null;
  return trimmed;
}
function buildSafeUpiPayLink(params) {
  if (!UPI_VPA_REGEX.test(params.pa)) return null;
  const qs = new URLSearchParams({
    pa: params.pa,
    pn: params.pn.slice(0, 60),
    am: (params.amountPaise / 100).toFixed(2),
    cu: "INR",
    tn: params.note.slice(0, 80)
  });
  return `upi://pay?${qs.toString()}`;
}
var createSplitSchema = z3.object({
  title: z3.string().trim().min(1, "Split title is required").max(120),
  category: z3.string().trim().min(1).max(60).default("Food & Dining"),
  totalAmountPaise: z3.number().int().min(100, "Total must be at least \u20B91").max(1e9),
  mySharePaise: z3.number().int().min(0).max(1e9),
  paidByMe: z3.boolean().default(true),
  splitDate: z3.string().regex(DATE_ONLY_REGEX, "Date must be YYYY-MM-DD"),
  notes: z3.string().trim().max(500).nullable().optional(),
  logMyShare: z3.boolean().default(true),
  participants: z3.array(
    z3.object({
      friendName: z3.string().trim().min(1, "Friend name is required").max(80),
      sharePaise: z3.number().int().min(100, "Participant share must be at least \u20B91").max(1e9),
      friendUpiId: z3.string().trim().max(100).nullable().optional().refine((val) => !val || UPI_VPA_REGEX.test(val), {
        message: "Enter a valid UPI ID like friend@okaxis"
      })
    })
  ).min(1, "Add at least one friend to split with").max(30)
});
var updateUpiSchema = z3.object({
  upiId: z3.string().trim().max(100).nullable().optional().refine((val) => !val || UPI_VPA_REGEX.test(val), {
    message: "Enter a valid UPI ID like yourname@okaxis"
  })
});
async function resolveUser2(req) {
  const decoded = req.user;
  return getOrCreateUser({
    uid: decoded.uid,
    email: decoded.email ?? "",
    fullName: typeof decoded.name === "string" ? decoded.name : void 0,
    photoUrl: typeof decoded.picture === "string" ? decoded.picture : null
  });
}
function mapParticipant(r) {
  return {
    id: r.id,
    splitId: r.splitId,
    friendName: r.friendName,
    friendUpiId: r.friendUpiId ?? null,
    sharePaise: r.sharePaise,
    status: r.status === "settled" ? "settled" : "pending",
    settledAt: r.settledAt ? r.settledAt.toISOString() : null,
    lastRemindedAt: r.lastRemindedAt ? r.lastRemindedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString()
  };
}
async function fetchUserSplitsBundle(userId) {
  await ensureExtendedSchema();
  const splitRows = await db.select().from(expenseSplits).where(eq7(expenseSplits.userId, userId)).orderBy(desc6(expenseSplits.splitDate), desc6(expenseSplits.id));
  if (splitRows.length === 0) {
    return {
      splits: [],
      summary: {
        totalOwedToYouPaise: 0,
        totalYouOwePaise: 0,
        netBalancePaise: 0,
        openSplitsCount: 0,
        openParticipantsCount: 0
      }
    };
  }
  const splitIds = splitRows.map((s) => s.id);
  const participantRows = await db.select().from(splitParticipants).where(and5(eq7(splitParticipants.userId, userId), inArray2(splitParticipants.splitId, splitIds)));
  const bySplit = /* @__PURE__ */ new Map();
  for (const p of participantRows) {
    const arr = bySplit.get(p.splitId) ?? [];
    arr.push(mapParticipant(p));
    bySplit.set(p.splitId, arr);
  }
  let totalOwedToYouPaise = 0;
  let totalYouOwePaise = 0;
  let openSplitsCount = 0;
  let openParticipantsCount = 0;
  const splits = splitRows.map((s) => {
    const parts = bySplit.get(s.id) ?? [];
    const pendingParts = parts.filter((p) => p.status === "pending");
    if (pendingParts.length > 0) {
      openSplitsCount += 1;
      openParticipantsCount += pendingParts.length;
      for (const p of pendingParts) {
        if (s.paidByMe) {
          totalOwedToYouPaise += p.sharePaise;
        } else {
          totalYouOwePaise += p.sharePaise;
        }
      }
    }
    return {
      id: s.id,
      userId: s.userId,
      title: s.title,
      category: s.category,
      totalAmountPaise: s.totalAmountPaise,
      mySharePaise: s.mySharePaise,
      paidByMe: s.paidByMe,
      splitDate: s.splitDate,
      notes: s.notes ?? null,
      expenseId: s.expenseId ?? null,
      status: s.status === "settled" ? "settled" : "open",
      participants: parts,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString()
    };
  });
  return {
    splits,
    summary: {
      totalOwedToYouPaise,
      totalYouOwePaise,
      netBalancePaise: totalOwedToYouPaise - totalYouOwePaise,
      openSplitsCount,
      openParticipantsCount
    }
  };
}
function registerSplitRoutes(app2) {
  app2.get("/api/splits", requireAuth, async (req, res) => {
    try {
      await ensureExtendedSchema();
      const user = await resolveUser2(req);
      const bundle = await fetchUserSplitsBundle(user.id);
      res.json({
        ...bundle,
        upiId: user.upiId ?? null
      });
    } catch (err) {
      console.error("GET /api/splits error:", err);
      res.status(500).json({ error: "Failed to load bill splits." });
    }
  });
  app2.patch("/api/splits/upi-id", requireAuth, async (req, res) => {
    try {
      await ensureExtendedSchema();
      const parsed = updateUpiSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid UPI ID format." });
        return;
      }
      const user = await resolveUser2(req);
      const cleanUpi = sanitizeOptionalVpa(parsed.data.upiId ?? null);
      await db.update(users).set({ upiId: cleanUpi, updatedAt: /* @__PURE__ */ new Date() }).where(eq7(users.id, user.id));
      res.json({ ok: true, upiId: cleanUpi });
    } catch (err) {
      console.error("PATCH /api/splits/upi-id error:", err);
      res.status(500).json({ error: "Failed to save UPI ID." });
    }
  });
  app2.post("/api/splits", requireAuth, async (req, res) => {
    try {
      await ensureExtendedSchema();
      const parsed = createSplitSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid split details." });
        return;
      }
      const user = await resolveUser2(req);
      const d = parsed.data;
      let linkedExpenseId = null;
      let expenseLogged = false;
      if (d.logMyShare && d.mySharePaise >= 100) {
        const expRes = await createExpenseRecord({
          userId: user.id,
          title: `${d.title} (my share)`,
          amountPaise: d.mySharePaise,
          category: d.category,
          paymentMethod: "UPI",
          expenseDate: d.splitDate,
          notes: d.notes ? `${d.notes} \xB7 Split with ${d.participants.map((p) => p.friendName).join(", ")}` : `Split with ${d.participants.map((p) => p.friendName).join(", ")}`,
          source: "web"
        });
        linkedExpenseId = expRes.expense.id;
        expenseLogged = true;
      }
      const [createdSplit] = await db.insert(expenseSplits).values({
        userId: user.id,
        title: d.title,
        category: d.category,
        totalAmountPaise: d.totalAmountPaise,
        mySharePaise: d.mySharePaise,
        paidByMe: d.paidByMe,
        splitDate: d.splitDate,
        notes: d.notes ?? null,
        expenseId: linkedExpenseId,
        status: "open"
      }).returning();
      await db.insert(splitParticipants).values(
        d.participants.map((p) => ({
          splitId: createdSplit.id,
          userId: user.id,
          friendName: p.friendName,
          friendUpiId: sanitizeOptionalVpa(p.friendUpiId ?? null),
          sharePaise: p.sharePaise,
          status: "pending"
        }))
      );
      const bundle = await fetchUserSplitsBundle(user.id);
      const createdItem = bundle.splits.find((s) => s.id === createdSplit.id) ?? null;
      res.status(201).json({
        split: createdItem,
        splits: bundle.splits,
        summary: bundle.summary,
        expenseLogged
      });
    } catch (err) {
      console.error("POST /api/splits error:", err);
      res.status(500).json({ error: "Failed to create bill split." });
    }
  });
  app2.post("/api/splits/:splitId/participants/:participantId/settle", requireAuth, async (req, res) => {
    try {
      await ensureExtendedSchema();
      const splitId = Number(req.params["splitId"]);
      const participantId = Number(req.params["participantId"]);
      if (!Number.isInteger(splitId) || splitId <= 0 || !Number.isInteger(participantId) || participantId <= 0) {
        res.status(400).json({ error: "Invalid split or participant ID." });
        return;
      }
      const user = await resolveUser2(req);
      const [participant] = await db.select().from(splitParticipants).where(
        and5(
          eq7(splitParticipants.id, participantId),
          eq7(splitParticipants.splitId, splitId),
          eq7(splitParticipants.userId, user.id)
        )
      ).limit(1);
      if (!participant) {
        res.status(404).json({ error: "Split participant not found." });
        return;
      }
      const nextStatus = participant.status === "settled" ? "pending" : "settled";
      await db.update(splitParticipants).set({
        status: nextStatus,
        settledAt: nextStatus === "settled" ? /* @__PURE__ */ new Date() : null
      }).where(
        and5(
          eq7(splitParticipants.id, participantId),
          eq7(splitParticipants.splitId, splitId),
          eq7(splitParticipants.userId, user.id)
        )
      );
      const siblings = await db.select({ status: splitParticipants.status }).from(splitParticipants).where(and5(eq7(splitParticipants.splitId, splitId), eq7(splitParticipants.userId, user.id)));
      const allSettled = siblings.length > 0 && siblings.every((s) => s.status === "settled");
      await db.update(expenseSplits).set({
        status: allSettled ? "settled" : "open",
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and5(eq7(expenseSplits.id, splitId), eq7(expenseSplits.userId, user.id)));
      const bundle = await fetchUserSplitsBundle(user.id);
      const split = bundle.splits.find((s) => s.id === splitId) ?? null;
      res.json({ ok: true, split, splits: bundle.splits, summary: bundle.summary });
    } catch (err) {
      console.error("POST /api/splits/:splitId/participants/:participantId/settle error:", err);
      res.status(500).json({ error: "Failed to update settlement status." });
    }
  });
  app2.post("/api/splits/:splitId/participants/:participantId/remind", requireAuth, async (req, res) => {
    try {
      await ensureExtendedSchema();
      const splitId = Number(req.params["splitId"]);
      const participantId = Number(req.params["participantId"]);
      if (!Number.isInteger(splitId) || splitId <= 0 || !Number.isInteger(participantId) || participantId <= 0) {
        res.status(400).json({ error: "Invalid split or participant ID." });
        return;
      }
      const user = await resolveUser2(req);
      const [split] = await db.select().from(expenseSplits).where(and5(eq7(expenseSplits.id, splitId), eq7(expenseSplits.userId, user.id))).limit(1);
      if (!split) {
        res.status(404).json({ error: "Split not found." });
        return;
      }
      const [participant] = await db.select().from(splitParticipants).where(
        and5(
          eq7(splitParticipants.id, participantId),
          eq7(splitParticipants.splitId, splitId),
          eq7(splitParticipants.userId, user.id)
        )
      ).limit(1);
      if (!participant) {
        res.status(404).json({ error: "Split participant not found." });
        return;
      }
      const [conn] = await db.select().from(telegramConnections).where(
        and5(
          eq7(telegramConnections.userId, user.id),
          eq7(telegramConnections.connectionStatus, "connected")
        )
      ).limit(1);
      if (!conn) {
        res.status(400).json({
          error: "Connect your Telegram bot first to send split settle reminders."
        });
        return;
      }
      const amtText = formatCurrencyFromPaise(participant.sharePaise, user.preferredCurrency || "INR");
      const dateText = formatReadableShortDate(split.splitDate);
      const targetVpa = split.paidByMe ? user.upiId : participant.friendUpiId;
      const payeeName = split.paidByMe ? user.fullName : participant.friendName;
      const upiUri = targetVpa ? buildSafeUpiPayLink({
        pa: targetVpa,
        pn: payeeName || "YaadRakho",
        amountPaise: participant.sharePaise,
        note: `${split.title} split`
      }) : null;
      const forwardCopyText = split.paidByMe ? [
        `Hi ${participant.friendName}! Friendly reminder for "${split.title}" (${dateText}): your share is ${amtText}.`,
        ...user.upiId ? [`UPI ID: ${user.upiId}`] : [],
        ...upiUri ? [`Pay link: ${upiUri}`] : []
      ].join("\n") : `Reminder: Pay ${amtText} to ${participant.friendName} for "${split.title}" (${dateText}).${upiUri ? `
UPI Link: ${upiUri}` : ""}`;
      const telegramText = [
        split.paidByMe ? "\u{1F4B8} Bill Split Settle Reminder" : "\u{1F91D} Pending Split Payment Reminder",
        "",
        split.paidByMe ? `${participant.friendName} owes you ${amtText} for "${split.title}" (${dateText}).` : `You owe ${participant.friendName} ${amtText} for "${split.title}" (${dateText}).`,
        "",
        ...targetVpa ? [`UPI ID: ${targetVpa}`] : ["Tip: Add your UPI ID in Split Tracker to include a 1-tap pay link."],
        ...upiUri ? [`UPI Pay Link: ${upiUri}`] : [],
        "",
        "Forward this text to settle quickly:",
        forwardCopyText
      ].join("\n");
      const delivery = await sendTelegramMessage({
        chatId: conn.telegramChatId,
        text: telegramText
      });
      await logNotification({
        userId: user.id,
        subscriptionName: split.title,
        notificationType: "split_reminder",
        message: telegramText,
        deliveryStatus: delivery.ok ? "sent" : "failed",
        errorMessage: delivery.error ?? null,
        isDemo: false
      });
      if (!delivery.ok) {
        res.status(delivery.notConfigured ? 503 : 400).json({
          error: delivery.error || "Could not send Telegram reminder."
        });
        return;
      }
      const now = /* @__PURE__ */ new Date();
      await db.update(splitParticipants).set({ lastRemindedAt: now }).where(and5(eq7(splitParticipants.id, participantId), eq7(splitParticipants.userId, user.id)));
      const bundle = await fetchUserSplitsBundle(user.id);
      res.json({
        ok: true,
        lastRemindedAt: now.toISOString(),
        reminderText: forwardCopyText,
        splits: bundle.splits,
        summary: bundle.summary
      });
    } catch (err) {
      console.error("POST /api/splits/:splitId/participants/:participantId/remind error:", err);
      res.status(500).json({ error: "Failed to send split reminder." });
    }
  });
  app2.delete("/api/splits/:splitId", requireAuth, async (req, res) => {
    try {
      await ensureExtendedSchema();
      const splitId = Number(req.params["splitId"]);
      if (!Number.isInteger(splitId) || splitId <= 0) {
        res.status(400).json({ error: "Invalid split ID." });
        return;
      }
      const user = await resolveUser2(req);
      const [deleted] = await db.delete(expenseSplits).where(and5(eq7(expenseSplits.id, splitId), eq7(expenseSplits.userId, user.id))).returning({ id: expenseSplits.id });
      if (!deleted) {
        res.status(404).json({ error: "Split not found." });
        return;
      }
      const bundle = await fetchUserSplitsBundle(user.id);
      res.json({ ok: true, splits: bundle.splits, summary: bundle.summary });
    } catch (err) {
      console.error("DELETE /api/splits/:splitId error:", err);
      res.status(500).json({ error: "Failed to delete split." });
    }
  });
}

// src/server/app.ts
var app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));
var dateOnlySchema2 = z4.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");
var timeOnlySchema2 = z4.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:mm");
var customDateTimeSchema = z4.object({
  id: z4.string().min(1).max(80),
  date: dateOnlySchema2,
  time: timeOnlySchema2,
  label: z4.string().max(120).optional(),
  repeatEveryCycle: z4.boolean().optional(),
  enabled: z4.boolean()
});
var reminderPreferencesSchema = z4.object({
  presetDays: z4.array(z4.number().int().min(0).max(365)).max(15).default([7]),
  customDays: z4.array(z4.number().int().min(0).max(365)).max(15).default([]),
  customDateTimes: z4.array(customDateTimeSchema).max(20).default([]),
  notificationTime: timeOnlySchema2.default("09:00"),
  timezone: z4.string().min(1).max(64).default("Asia/Kolkata"),
  useCustomTime: z4.boolean().default(false)
});
var subscriptionInputSchema = z4.object({
  subscriptionName: z4.string().trim().min(1, "Subscription name is required").max(120),
  websiteUrl: z4.string().trim().max(500).nullable().optional(),
  logoUrl: z4.string().trim().max(500).nullable().optional(),
  amountPaise: z4.number().int().min(100, "Amount must be at least \u20B91").max(1e9),
  currency: z4.string().trim().min(3).max(3).default("INR"),
  billingCycle: z4.enum(["monthly", "yearly"]).default("monthly"),
  category: z4.string().trim().min(1).max(60).default("Other"),
  nextRenewalDate: dateOnlySchema2,
  status: z4.enum(["active", "paused"]).default("active"),
  paymentMethod: z4.enum(["UPI", "Credit Card", "Debit Card", "Net Banking", "Other"]).nullable().optional(),
  autoRenewal: z4.boolean().default(true),
  notes: z4.string().trim().max(1e3).nullable().optional(),
  remindersEnabled: z4.boolean().default(true),
  reminderPreferences: reminderPreferencesSchema.optional(),
  demoDelayMinutes: z4.number().int().min(1).max(60).optional()
});
function sanitizeOptionalUrl(raw) {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return isSafeHttpUrl(candidate) ? candidate : null;
}
function escapeCsvCell3(val) {
  const s = String(val ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}
function resolveRequestBaseUrl(req) {
  const configured = process.env["APP_BASE_URL"]?.trim() || process.env["APP_URL"]?.trim();
  if (configured && configured.startsWith("https://")) {
    return configured.replace(/\/$/, "");
  }
  const forwardedHost = req.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || req.get("host")?.trim();
  if (!host || /^(localhost|127\.0\.0\.1)(:|$)/i.test(host)) {
    return void 0;
  }
  const proto = req.get("x-forwarded-proto")?.split(",")[0]?.trim() || req.protocol;
  if (proto === "https" || Boolean(process.env["VERCEL"])) {
    return `https://${host}`;
  }
  return void 0;
}
async function resolveDbUser(req) {
  const decoded = req.user;
  return getOrCreateUser({
    uid: decoded.uid,
    email: decoded.email ?? "",
    fullName: typeof decoded.name === "string" ? decoded.name : void 0,
    photoUrl: typeof decoded.picture === "string" ? decoded.picture : null
  });
}
function mapSubRow(r, nextRem) {
  return {
    id: r.id,
    userId: r.userId,
    subscriptionName: r.subscriptionName,
    websiteUrl: r.websiteUrl,
    logoUrl: r.logoUrl,
    amountPaise: r.amountPaise,
    currency: r.currency,
    billingCycle: r.billingCycle === "yearly" ? "yearly" : "monthly",
    category: r.category,
    nextRenewalDate: r.nextRenewalDate,
    originalBillingDay: r.originalBillingDay,
    status: r.status === "paused" ? "paused" : "active",
    paymentMethod: r.paymentMethod ?? null,
    autoRenewal: r.autoRenewal,
    notes: r.notes,
    remindersEnabled: r.remindersEnabled,
    reminderPreferences: r.reminderPreferences,
    isDemo: r.isDemo,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    nextScheduledReminder: nextRem ?? null
  };
}
async function fetchUserSubscriptions(userId) {
  const subRows = await db.select().from(subscriptions).where(eq8(subscriptions.userId, userId)).orderBy(asc3(subscriptions.nextRenewalDate), desc7(subscriptions.createdAt));
  if (subRows.length === 0) return [];
  const subIds = subRows.map((s) => s.id);
  const pendingRemRows = await db.select().from(reminders).where(
    and6(
      eq8(reminders.userId, userId),
      inArray3(reminders.subscriptionId, subIds),
      eq8(reminders.status, "pending")
    )
  ).orderBy(asc3(reminders.scheduledDateTime));
  const nextRemBySub = /* @__PURE__ */ new Map();
  for (const rem of pendingRemRows) {
    if (!nextRemBySub.has(rem.subscriptionId)) {
      nextRemBySub.set(rem.subscriptionId, {
        id: rem.id,
        scheduledDateTime: rem.scheduledDateTime.toISOString(),
        reminderType: rem.reminderType,
        daysBefore: rem.daysBefore,
        label: rem.label,
        status: rem.status
      });
    }
  }
  return subRows.map((s) => mapSubRow(s, nextRemBySub.get(s.id)));
}
app.get("/api/health", async (req, res) => {
  const dbConfigured = Boolean(
    process.env["DATABASE_URL"]?.trim() || process.env["SQL_HOST"]?.trim() && process.env["SQL_DB_NAME"]?.trim()
  );
  const telegramConfigured = Boolean(process.env["TELEGRAM_BOT_TOKEN"]?.trim());
  if (req.query["deep"] !== "1") {
    res.json({ ok: true, service: "YaadRakho", dbConfigured, telegramConfigured });
    return;
  }
  let dbConnected = false;
  let dbError;
  let dbHint;
  const rawDbUrl = process.env["DATABASE_URL"]?.trim().replace(/^["']|["']$/g, "").trim();
  if (rawDbUrl) {
    try {
      const parsedUrl = new URL(rawDbUrl);
      const rawPw = parsedUrl.password || "";
      let decodedPw = rawPw;
      try {
        decodedPw = decodeURIComponent(rawPw);
      } catch {
      }
      dbHint = {
        mode: "DATABASE_URL",
        host: parsedUrl.hostname,
        port: parsedUrl.port || "5432",
        user: parsedUrl.username,
        hasPassword: decodedPw.length > 0,
        hasBracketsAroundPassword: decodedPw.startsWith("[") && decodedPw.endsWith("]"),
        passwordIsPlaceholder: /YOUR[-_].*PASSWORD/i.test(decodedPw)
      };
    } catch {
      dbHint = {
        mode: "DATABASE_URL",
        urlParseValid: false
      };
    }
  }
  if (dbConfigured) {
    try {
      await pool.query("SELECT 1");
      dbConnected = true;
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : "Database connection failed";
      dbError = rawMsg.replace(/postgres(?:ql)?:\/\/\S+/gi, "[redacted-uri]").slice(0, 180);
    }
  } else {
    dbError = "DATABASE_URL is not configured in environment variables.";
  }
  res.status(dbConnected ? 200 : 503).json({
    ok: dbConnected,
    service: "YaadRakho",
    dbConfigured,
    dbConnected,
    ...dbError ? { dbError } : {},
    ...!dbConnected && dbHint ? { dbHint } : {},
    telegramConfigured
  });
});
app.get("/api/cron/tick", async (req, res) => {
  const cronSecret = process.env["CRON_SECRET"];
  if (cronSecret) {
    const authHeader = req.header("authorization") || "";
    if (authHeader !== `Bearer ${cronSecret}`) {
      res.status(401).json({ error: "Unauthorized cron call." });
      return;
    }
  } else if (process.env["VERCEL"]) {
    res.status(403).json({ error: "CRON_SECRET must be set on Vercel to run scheduled reminders." });
    return;
  }
  try {
    await processDueReminders();
    await processScheduledExpenseReports();
    res.json({ ok: true, ranAt: (/* @__PURE__ */ new Date()).toISOString() });
  } catch (err) {
    console.error("Cron tick error:", err);
    res.status(500).json({ error: "Cron tick failed." });
  }
});
app.post("/api/telegram/webhook", async (req, res) => {
  const providedSecret = req.header("x-telegram-bot-api-secret-token");
  if (!verifyWebhookSecret(providedSecret)) {
    res.status(401).json({ error: "Invalid webhook secret." });
    return;
  }
  try {
    await processTelegramWebhookUpdate(req.body ?? {});
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Telegram webhook processing error:", err);
    res.status(200).json({ ok: true });
  }
});
app.get("/api/me", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const profile = await getUserProfileWithTelegram(dbUser.id);
    res.json({ profile });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to load profile.";
    res.status(500).json({ error: msg });
  }
});
var updateProfileSchema = z4.object({
  fullName: z4.string().trim().min(1).max(120).optional(),
  preferredCurrency: z4.enum(["INR"]).optional(),
  timezone: z4.string().trim().min(1).max(64).optional(),
  defaultReminderDays: z4.array(z4.number().int().min(0).max(365)).min(1).max(10).optional(),
  defaultReminderTime: timeOnlySchema2.optional(),
  telegramNotificationsEnabled: z4.boolean().optional(),
  applyDefaultsToAll: z4.boolean().optional()
});
app.patch("/api/me", requireAuth, async (req, res) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid profile settings." });
      return;
    }
    const dbUser = await resolveDbUser(req);
    const updates = { updatedAt: /* @__PURE__ */ new Date() };
    if (parsed.data.fullName !== void 0) updates.fullName = parsed.data.fullName;
    if (parsed.data.preferredCurrency !== void 0) updates.preferredCurrency = parsed.data.preferredCurrency;
    if (parsed.data.timezone !== void 0) updates.timezone = parsed.data.timezone;
    if (parsed.data.defaultReminderDays !== void 0) updates.defaultReminderDays = parsed.data.defaultReminderDays;
    if (parsed.data.defaultReminderTime !== void 0) updates.defaultReminderTime = parsed.data.defaultReminderTime;
    if (parsed.data.telegramNotificationsEnabled !== void 0) {
      updates.telegramNotificationsEnabled = parsed.data.telegramNotificationsEnabled;
    }
    const [updatedUser] = await db.update(users).set(updates).where(eq8(users.id, dbUser.id)).returning();
    if (parsed.data.applyDefaultsToAll && updatedUser) {
      const userSubs = await db.select().from(subscriptions).where(eq8(subscriptions.userId, dbUser.id));
      for (const sub of userSubs) {
        const nextPrefs = {
          presetDays: updatedUser.defaultReminderDays,
          customDays: sub.reminderPreferences.customDays ?? [],
          customDateTimes: sub.reminderPreferences.customDateTimes ?? [],
          notificationTime: updatedUser.defaultReminderTime,
          timezone: updatedUser.timezone,
          useCustomTime: false
        };
        await db.update(subscriptions).set({ reminderPreferences: nextPrefs, updatedAt: /* @__PURE__ */ new Date() }).where(eq8(subscriptions.id, sub.id));
        await syncRemindersForSubscription({
          userId: dbUser.id,
          subscriptionId: sub.id,
          nextRenewalDate: sub.nextRenewalDate,
          status: sub.status,
          remindersEnabled: sub.remindersEnabled,
          reminderPreferences: nextPrefs
        });
      }
    }
    const profile = await getUserProfileWithTelegram(dbUser.id);
    res.json({ profile });
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).json({ error: "Failed to update settings." });
  }
});
app.delete("/api/me", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    await db.delete(users).where(eq8(users.id, dbUser.id));
    res.json({ ok: true });
  } catch (err) {
    console.error("Delete account error:", err);
    res.status(500).json({ error: "Failed to delete account data." });
  }
});
app.get("/api/subscriptions", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const items = await fetchUserSubscriptions(dbUser.id);
    const summary = calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency);
    res.json({ subscriptions: items, summary });
  } catch (err) {
    console.error("Fetch subscriptions error:", err);
    res.status(500).json({ error: "Failed to load subscriptions." });
  }
});
app.post("/api/subscriptions", requireAuth, async (req, res) => {
  try {
    const parsed = subscriptionInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid subscription details." });
      return;
    }
    const dbUser = await resolveDbUser(req);
    const data = parsed.data;
    const { day } = parseDateOnly(data.nextRenewalDate);
    const prefs = data.reminderPreferences ?? {
      presetDays: dbUser.defaultReminderDays ?? DEFAULT_PRESET_DAYS,
      customDays: [],
      customDateTimes: [],
      notificationTime: dbUser.defaultReminderTime ?? DEFAULT_REMINDER_TIME,
      timezone: dbUser.timezone ?? DEFAULT_TIMEZONE,
      useCustomTime: false
    };
    const [created] = await db.insert(subscriptions).values({
      userId: dbUser.id,
      subscriptionName: data.subscriptionName,
      websiteUrl: sanitizeOptionalUrl(data.websiteUrl),
      logoUrl: sanitizeOptionalUrl(data.logoUrl),
      amountPaise: data.amountPaise,
      currency: data.currency || "INR",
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
      isDemo: false
    }).returning();
    await syncRemindersForSubscription({
      userId: dbUser.id,
      subscriptionId: created.id,
      nextRenewalDate: created.nextRenewalDate,
      status: created.status,
      remindersEnabled: created.remindersEnabled,
      reminderPreferences: prefs
    });
    if (data.demoDelayMinutes) {
      const scheduledAt = new Date(Date.now() + data.demoDelayMinutes * 6e4);
      await db.insert(reminders).values({
        userId: dbUser.id,
        subscriptionId: created.id,
        reminderType: "demo",
        daysBefore: diffDaysDateOnly(created.nextRenewalDate, getTodayInTimezone(dbUser.timezone)),
        scheduledDateTime: scheduledAt,
        renewalDate: created.nextRenewalDate,
        timezone: dbUser.timezone,
        label: `Demo reminder in ${data.demoDelayMinutes} min`,
        repeatEveryCycle: false,
        isDemo: true,
        uniqueReminderKey: `${created.id}:demo:${Date.now()}`,
        status: "pending"
      });
    }
    const items = await fetchUserSubscriptions(dbUser.id);
    const createdItem = items.find((i) => i.id === created.id) ?? mapSubRow(created);
    res.status(201).json({
      subscription: createdItem,
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency)
    });
  } catch (err) {
    console.error("Create subscription error:", err);
    res.status(500).json({ error: "Failed to save subscription." });
  }
});
app.put("/api/subscriptions/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params["id"]);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid subscription ID." });
      return;
    }
    const parsed = subscriptionInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid subscription details." });
      return;
    }
    const dbUser = await resolveDbUser(req);
    const [existing] = await db.select().from(subscriptions).where(and6(eq8(subscriptions.id, id), eq8(subscriptions.userId, dbUser.id))).limit(1);
    if (!existing) {
      res.status(404).json({ error: "Subscription not found." });
      return;
    }
    const data = parsed.data;
    const { day } = parseDateOnly(data.nextRenewalDate);
    const prefs = data.reminderPreferences ?? existing.reminderPreferences;
    const [updated] = await db.update(subscriptions).set({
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
      updatedAt: /* @__PURE__ */ new Date()
    }).where(and6(eq8(subscriptions.id, id), eq8(subscriptions.userId, dbUser.id))).returning();
    await syncRemindersForSubscription({
      userId: dbUser.id,
      subscriptionId: updated.id,
      nextRenewalDate: updated.nextRenewalDate,
      status: updated.status,
      remindersEnabled: updated.remindersEnabled,
      reminderPreferences: prefs
    });
    const items = await fetchUserSubscriptions(dbUser.id);
    const updatedItem = items.find((i) => i.id === updated.id) ?? mapSubRow(updated);
    res.json({
      subscription: updatedItem,
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency)
    });
  } catch (err) {
    console.error("Update subscription error:", err);
    res.status(500).json({ error: "Failed to update subscription." });
  }
});
app.delete("/api/subscriptions/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params["id"]);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid subscription ID." });
      return;
    }
    const dbUser = await resolveDbUser(req);
    const deleted = await db.delete(subscriptions).where(and6(eq8(subscriptions.id, id), eq8(subscriptions.userId, dbUser.id))).returning({ id: subscriptions.id });
    if (!deleted[0]) {
      res.status(404).json({ error: "Subscription not found." });
      return;
    }
    const items = await fetchUserSubscriptions(dbUser.id);
    res.json({
      ok: true,
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency)
    });
  } catch (err) {
    console.error("Delete subscription error:", err);
    res.status(500).json({ error: "Failed to delete subscription." });
  }
});
app.post("/api/subscriptions/:id/toggle-status", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params["id"]);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid subscription ID." });
      return;
    }
    const dbUser = await resolveDbUser(req);
    const [existing] = await db.select().from(subscriptions).where(and6(eq8(subscriptions.id, id), eq8(subscriptions.userId, dbUser.id))).limit(1);
    if (!existing) {
      res.status(404).json({ error: "Subscription not found." });
      return;
    }
    const nextStatus = existing.status === "active" ? "paused" : "active";
    const [updated] = await db.update(subscriptions).set({ status: nextStatus, updatedAt: /* @__PURE__ */ new Date() }).where(and6(eq8(subscriptions.id, id), eq8(subscriptions.userId, dbUser.id))).returning();
    await syncRemindersForSubscription({
      userId: dbUser.id,
      subscriptionId: updated.id,
      nextRenewalDate: updated.nextRenewalDate,
      status: updated.status,
      remindersEnabled: updated.remindersEnabled,
      reminderPreferences: updated.reminderPreferences
    });
    const items = await fetchUserSubscriptions(dbUser.id);
    res.json({
      subscription: items.find((i) => i.id === updated.id) ?? mapSubRow(updated),
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency)
    });
  } catch (err) {
    console.error("Toggle subscription status error:", err);
    res.status(500).json({ error: "Failed to update subscription status." });
  }
});
app.post("/api/subscriptions/:id/mark-renewed", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params["id"]);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid subscription ID." });
      return;
    }
    const dbUser = await resolveDbUser(req);
    const [existing] = await db.select().from(subscriptions).where(and6(eq8(subscriptions.id, id), eq8(subscriptions.userId, dbUser.id))).limit(1);
    if (!existing) {
      res.status(404).json({ error: "Subscription not found." });
      return;
    }
    const newRenewalDate = advanceRenewalDate(
      existing.nextRenewalDate,
      existing.billingCycle === "yearly" ? "yearly" : "monthly",
      existing.originalBillingDay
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
      paymentStatus: "recorded"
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
      isDemo: existing.isDemo
    });
    const [updated] = await db.update(subscriptions).set({ nextRenewalDate: newRenewalDate, updatedAt: /* @__PURE__ */ new Date() }).where(and6(eq8(subscriptions.id, id), eq8(subscriptions.userId, dbUser.id))).returning();
    await syncRemindersForSubscription({
      userId: dbUser.id,
      subscriptionId: updated.id,
      nextRenewalDate: updated.nextRenewalDate,
      status: updated.status,
      remindersEnabled: updated.remindersEnabled,
      reminderPreferences: updated.reminderPreferences
    });
    const items = await fetchUserSubscriptions(dbUser.id);
    res.json({
      subscription: items.find((i) => i.id === updated.id) ?? mapSubRow(updated),
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency)
    });
  } catch (err) {
    console.error("Mark renewed error:", err);
    res.status(500).json({ error: "Failed to mark subscription as renewed." });
  }
});
app.get("/api/reminders", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const rows = await db.select({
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
      createdAt: reminders.createdAt
    }).from(reminders).leftJoin(subscriptions, eq8(reminders.subscriptionId, subscriptions.id)).where(eq8(reminders.userId, dbUser.id)).orderBy(asc3(reminders.scheduledDateTime)).limit(200);
    res.json({
      reminders: rows.map((r) => ({
        ...r,
        subscriptionName: r.subscriptionName || "Subscription",
        scheduledDateTime: r.scheduledDateTime.toISOString(),
        sentAt: r.sentAt ? r.sentAt.toISOString() : null,
        nextRetryAt: r.nextRetryAt ? r.nextRetryAt.toISOString() : null,
        createdAt: r.createdAt.toISOString()
      }))
    });
  } catch (err) {
    console.error("Fetch reminders error:", err);
    res.status(500).json({ error: "Failed to load scheduled reminders." });
  }
});
app.delete("/api/reminders/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params["id"]);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid reminder ID." });
      return;
    }
    const dbUser = await resolveDbUser(req);
    await db.delete(reminders).where(and6(eq8(reminders.id, id), eq8(reminders.userId, dbUser.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error("Delete reminder error:", err);
    res.status(500).json({ error: "Failed to remove reminder." });
  }
});
app.get("/api/notifications", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const rows = await db.select().from(notificationHistory).where(eq8(notificationHistory.userId, dbUser.id)).orderBy(desc7(notificationHistory.sentAt)).limit(150);
    res.json({
      notifications: rows.map((n) => ({
        ...n,
        sentAt: n.sentAt.toISOString()
      }))
    });
  } catch (err) {
    console.error("Fetch notification history error:", err);
    res.status(500).json({ error: "Failed to load notification history." });
  }
});
app.get("/api/payments", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const rows = await db.select().from(paymentHistory).where(eq8(paymentHistory.userId, dbUser.id)).orderBy(desc7(paymentHistory.createdAt)).limit(150);
    res.json({
      payments: rows.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString()
      }))
    });
  } catch (err) {
    console.error("Fetch payments error:", err);
    res.status(500).json({ error: "Failed to load payment history." });
  }
});
app.get("/api/telegram/status", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const cfg = getTelegramEnvConfig();
    if (cfg.isConfigured && !cfg.username) {
      await fetchBotInfo(false);
    }
    await syncTelegramRuntimeState();
    const refreshedCfg = getTelegramEnvConfig();
    const runtime = getTelegramRuntimeState();
    const [conn] = await db.select().from(telegramConnections).where(and6(eq8(telegramConnections.userId, dbUser.id), eq8(telegramConnections.connectionStatus, "connected"))).limit(1);
    res.json({
      status: {
        botConfigured: refreshedCfg.isConfigured,
        botUsername: refreshedCfg.username || runtime.cachedBotUsername || null,
        webhookConfigured: runtime.mode === "webhook" || refreshedCfg.hasExplicitWebhookSecret,
        connected: Boolean(conn && dbUser.telegramConnected),
        notificationsEnabled: dbUser.telegramNotificationsEnabled,
        telegramUsername: conn?.telegramUsername ?? null,
        connectedAt: conn?.connectedAt.toISOString() ?? null,
        schedulerActive: true,
        botMode: refreshedCfg.isConfigured ? runtime.mode : "unconfigured",
        commandsRegistered: runtime.commandsRegistered,
        lastPollingError: runtime.lastPollingError,
        appBaseUrl: refreshedCfg.appBaseUrl || null
      }
    });
  } catch (err) {
    console.error("Telegram status error:", err);
    res.status(500).json({ error: "Failed to check Telegram connection status." });
  }
});
app.post("/api/telegram/setup-webhook", requireAuth, async (req, res) => {
  try {
    const bodySchema = z4.object({
      baseUrl: z4.string().trim().max(300).optional()
    });
    const parsed = bodySchema.safeParse(req.body ?? {});
    const targetUrl = parsed.success && parsed.data.baseUrl || resolveRequestBaseUrl(req) || void 0;
    const result = await setupTelegramWebhook(targetUrl);
    if (!result.ok) {
      res.status(400).json({ error: result.error || "Could not register Telegram webhook." });
      return;
    }
    res.json(result);
  } catch (err) {
    console.error("Setup Telegram webhook error:", err);
    res.status(500).json({ error: "Failed to register Telegram webhook." });
  }
});
app.post("/api/telegram/use-polling", requireAuth, async (_req, res) => {
  try {
    const result = await switchToPollingMode();
    if (!result.ok) {
      res.status(400).json({ error: result.error || "Could not switch bot to polling mode." });
      return;
    }
    res.json(result);
  } catch (err) {
    console.error("Switch to polling error:", err);
    res.status(500).json({ error: "Failed to activate polling mode." });
  }
});
app.post("/api/telegram/poll-now", requireAuth, async (_req, res) => {
  try {
    const result = await syncTelegramUpdatesNow();
    if (!result.ok) {
      res.status(result.mode === "unconfigured" ? 503 : 400).json({
        error: result.error || "Could not sync Telegram updates.",
        mode: result.mode
      });
      return;
    }
    res.json(result);
  } catch (err) {
    console.error("Telegram poll-now error:", err);
    res.status(500).json({ error: "Failed to sync Telegram updates." });
  }
});
app.post("/api/telegram/connect-token", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    if (process.env["VERCEL"]) {
      await ensureVercelWebhook(resolveRequestBaseUrl(req)).catch((err) => {
        console.warn("Auto-webhook setup warning:", err);
      });
    }
    const result = await createTelegramLinkToken(dbUser.id);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to generate Telegram link.";
    res.status(500).json({ error: msg });
  }
});
app.post("/api/telegram/test", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const result = await sendTestNotificationForUser(dbUser.id);
    if (!result.ok) {
      res.status(result.notConfigured ? 503 : 400).json({
        error: result.error || "Failed to send test notification.",
        notConfigured: Boolean(result.notConfigured)
      });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("Telegram test error:", err);
    res.status(500).json({ error: "Failed to send test notification." });
  }
});
app.post("/api/telegram/disconnect", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    await disconnectTelegramForUser(dbUser.id);
    res.json({ ok: true });
  } catch (err) {
    console.error("Telegram disconnect error:", err);
    res.status(500).json({ error: "Failed to disconnect Telegram." });
  }
});
app.post("/api/demo/load-samples", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const existingDemoCount = await ensureDemoSubscriptionsNotDuplicated(dbUser.id);
    if (existingDemoCount > 0) {
      const items2 = await fetchUserSubscriptions(dbUser.id);
      res.json({
        subscriptions: items2,
        summary: calculateDashboardSummary(items2, dbUser.timezone, dbUser.preferredCurrency),
        loaded: 0,
        message: "Sample subscriptions are already loaded."
      });
      return;
    }
    const samples = buildSampleSubscriptionsData(dbUser.timezone || DEFAULT_TIMEZONE);
    for (const s of samples) {
      const { day } = parseDateOnly(s.nextRenewalDate);
      const prefs = {
        presetDays: dbUser.defaultReminderDays ?? DEFAULT_PRESET_DAYS,
        customDays: [],
        customDateTimes: [],
        notificationTime: dbUser.defaultReminderTime ?? DEFAULT_REMINDER_TIME,
        timezone: dbUser.timezone ?? DEFAULT_TIMEZONE,
        useCustomTime: false
      };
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
        status: "active",
        paymentMethod: s.paymentMethod,
        autoRenewal: s.autoRenewal,
        notes: s.notes,
        remindersEnabled: false,
        reminderPreferences: prefs,
        isDemo: true
      });
    }
    const items = await fetchUserSubscriptions(dbUser.id);
    res.json({
      subscriptions: items,
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency),
      loaded: samples.length
    });
  } catch (err) {
    console.error("Load sample data error:", err);
    res.status(500).json({ error: "Failed to load sample subscriptions." });
  }
});
app.post("/api/demo/clear", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    await clearDemoSubscriptionsForUser(dbUser.id);
    const items = await fetchUserSubscriptions(dbUser.id);
    res.json({
      subscriptions: items,
      summary: calculateDashboardSummary(items, dbUser.timezone, dbUser.preferredCurrency)
    });
  } catch (err) {
    console.error("Clear demo data error:", err);
    res.status(500).json({ error: "Failed to clear demo data." });
  }
});
app.post("/api/demo/schedule-reminder", requireAuth, async (req, res) => {
  try {
    const schema = z4.object({
      subscriptionId: z4.number().int().positive(),
      delayMinutes: z4.number().int().min(1).max(60)
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Select a valid subscription and delay (1\u201360 minutes)." });
      return;
    }
    const dbUser = await resolveDbUser(req);
    const [sub] = await db.select().from(subscriptions).where(and6(eq8(subscriptions.id, parsed.data.subscriptionId), eq8(subscriptions.userId, dbUser.id))).limit(1);
    if (!sub) {
      res.status(404).json({ error: "Subscription not found." });
      return;
    }
    const scheduledAt = new Date(Date.now() + parsed.data.delayMinutes * 6e4);
    const today = getTodayInTimezone(dbUser.timezone);
    const [rem] = await db.insert(reminders).values({
      userId: dbUser.id,
      subscriptionId: sub.id,
      reminderType: "demo",
      daysBefore: diffDaysDateOnly(sub.nextRenewalDate, today),
      scheduledDateTime: scheduledAt,
      renewalDate: sub.nextRenewalDate,
      timezone: dbUser.timezone,
      label: `Demo alert in ${parsed.data.delayMinutes} min`,
      repeatEveryCycle: false,
      isDemo: true,
      uniqueReminderKey: `${sub.id}:demo:${Date.now()}:${parsed.data.delayMinutes}`,
      status: "pending"
    }).returning();
    res.status(201).json({
      reminder: {
        ...rem,
        subscriptionName: sub.subscriptionName,
        scheduledDateTime: rem.scheduledDateTime.toISOString(),
        sentAt: null,
        nextRetryAt: null,
        createdAt: rem.createdAt.toISOString()
      }
    });
  } catch (err) {
    console.error("Schedule demo reminder error:", err);
    res.status(500).json({ error: "Failed to schedule demo reminder." });
  }
});
app.post("/api/demo/send-instant", requireAuth, async (req, res) => {
  try {
    const schema = z4.object({
      subscriptionId: z4.number().int().positive()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Select a valid subscription." });
      return;
    }
    const dbUser = await resolveDbUser(req);
    const [conn] = await db.select().from(telegramConnections).where(and6(eq8(telegramConnections.userId, dbUser.id), eq8(telegramConnections.connectionStatus, "connected"))).limit(1);
    if (!conn) {
      res.status(400).json({ error: "Connect your Telegram account first to send a real instant reminder." });
      return;
    }
    const [sub] = await db.select().from(subscriptions).where(and6(eq8(subscriptions.id, parsed.data.subscriptionId), eq8(subscriptions.userId, dbUser.id))).limit(1);
    if (!sub) {
      res.status(404).json({ error: "Subscription not found." });
      return;
    }
    const today = getTodayInTimezone(dbUser.timezone);
    const daysRemaining = diffDaysDateOnly(sub.nextRenewalDate, today);
    const { text: text2, inlineKeyboard } = buildReminderMessage({
      fullName: dbUser.fullName,
      subscriptionName: sub.subscriptionName,
      amountPaise: sub.amountPaise,
      currency: sub.currency,
      billingCycle: sub.billingCycle,
      category: sub.category,
      nextRenewalDate: sub.nextRenewalDate,
      daysRemaining,
      autoRenewal: sub.autoRenewal,
      reminderType: "demo",
      daysBefore: daysRemaining,
      label: "Instant demo reminder",
      isDemo: true,
      subscriptionId: sub.id
    });
    const delivery = await sendTelegramMessage({
      chatId: conn.telegramChatId,
      text: text2,
      inlineKeyboard
    });
    await logNotification({
      userId: dbUser.id,
      subscriptionId: sub.id,
      subscriptionName: sub.subscriptionName,
      notificationType: "demo",
      message: text2,
      deliveryStatus: delivery.ok ? "sent" : "failed",
      errorMessage: delivery.error ?? null,
      isDemo: true
    });
    if (!delivery.ok) {
      res.status(delivery.notConfigured ? 503 : 400).json({
        error: delivery.error || "Telegram rejected the message.",
        notConfigured: Boolean(delivery.notConfigured)
      });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error("Send instant demo reminder error:", err);
    res.status(500).json({ error: "Failed to send instant Telegram reminder." });
  }
});
app.get("/api/ai/insights", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const items = await fetchUserSubscriptions(dbUser.id);
    const insights = buildDeterministicQuickInsights({
      subscriptions: items,
      timezone: dbUser.timezone,
      currency: dbUser.preferredCurrency
    });
    res.json({ insights });
  } catch (err) {
    console.error("Insights error:", err);
    res.status(500).json({ error: "Failed to compute insights." });
  }
});
app.post("/api/ai/ask", requireAuth, async (req, res) => {
  try {
    const schema = z4.object({
      question: z4.string().trim().min(2).max(500)
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Enter a clear question about your subscriptions." });
      return;
    }
    const dbUser = await resolveDbUser(req);
    const items = await fetchUserSubscriptions(dbUser.id);
    const payRows = await db.select().from(paymentHistory).where(eq8(paymentHistory.userId, dbUser.id)).orderBy(desc7(paymentHistory.createdAt)).limit(100);
    const payments = payRows.map((p) => ({
      ...p,
      createdAt: p.createdAt.toISOString()
    }));
    const result = answerWithDeterministicAssistant({
      question: parsed.data.question,
      fullName: dbUser.fullName,
      subscriptions: items,
      payments,
      timezone: dbUser.timezone,
      currency: dbUser.preferredCurrency
    });
    res.json(result);
  } catch (err) {
    console.error("Smart Assistant error:", err);
    res.status(500).json({ error: "Unable to analyze your subscriptions right now." });
  }
});
app.get("/api/export/csv", requireAuth, async (req, res) => {
  try {
    const dbUser = await resolveDbUser(req);
    const items = await fetchUserSubscriptions(dbUser.id);
    const headers = [
      "Name",
      "Category",
      "Amount (INR)",
      "Currency",
      "Billing Cycle",
      "Next Renewal Date",
      "Status",
      "Payment Method",
      "Auto Renewal",
      "Website",
      "Notes"
    ];
    const lines = [headers.map(escapeCsvCell3).join(",")];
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
          s.paymentMethod || "",
          s.autoRenewal ? "Enabled" : "Disabled",
          s.websiteUrl || "",
          s.notes || ""
        ].map(escapeCsvCell3).join(",")
      );
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="yaadrakho-subscriptions.csv"');
    res.send(lines.join("\n"));
  } catch (err) {
    console.error("CSV export error:", err);
    res.status(500).json({ error: "Failed to export CSV." });
  }
});
registerExpenseRoutes(app);
registerSplitRoutes(app);
registerAdminRoutes(app);
app.use((err, _req, res, _next) => {
  console.error("Unhandled API error:", err);
  if (res.headersSent) return;
  const message = err instanceof SyntaxError && "body" in err ? "Invalid JSON request body." : "Internal server error.";
  res.status(err instanceof SyntaxError ? 400 : 500).json({ error: message });
});
var app_default = app;
export {
  app,
  app_default as default
};
