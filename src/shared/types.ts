export type BillingCycle = 'monthly' | 'yearly';
export type SubscriptionStatus = 'active' | 'paused';
export type PaymentMethod = 'UPI' | 'Credit Card' | 'Debit Card' | 'Net Banking' | 'Other';
export type ReminderType = 'preset_days' | 'custom_days' | 'custom_datetime' | 'demo';
export type ReminderStatus = 'pending' | 'processing' | 'sent' | 'failed' | 'cancelled' | 'skipped';

export interface CustomDateTimeReminder {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  label?: string;
  repeatEveryCycle?: boolean;
  enabled: boolean;
}

export interface ReminderPreferences {
  presetDays: number[]; // subset of [30, 15, 7, 5, 3, 2, 1, 0]
  customDays: number[]; // arbitrary positive integers
  customDateTimes: CustomDateTimeReminder[];
  notificationTime: string; // HH:mm (e.g. "09:00")
  timezone: string; // e.g. "Asia/Kolkata"
  useCustomTime: boolean;
}

export interface UserProfile {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  photoUrl: string | null;
  preferredCurrency: string;
  timezone: string;
  defaultReminderDays: number[];
  defaultReminderTime: string;
  telegramConnected: boolean;
  telegramNotificationsEnabled: boolean;
  telegramUsername?: string | null;
  telegramConnectedAt?: string | null;
  upiId?: string | null;
  isAdmin?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionItem {
  id: number;
  userId: number;
  subscriptionName: string;
  websiteUrl: string | null;
  logoUrl: string | null;
  amountPaise: number;
  currency: string;
  billingCycle: BillingCycle;
  category: string;
  nextRenewalDate: string; // YYYY-MM-DD
  originalBillingDay: number;
  status: SubscriptionStatus;
  paymentMethod: PaymentMethod | null;
  autoRenewal: boolean;
  notes: string | null;
  remindersEnabled: boolean;
  reminderPreferences: ReminderPreferences;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  nextScheduledReminder?: {
    id: number;
    scheduledDateTime: string;
    reminderType: ReminderType;
    daysBefore: number | null;
    label: string | null;
    status: ReminderStatus;
  } | null;
}

export interface ReminderRecord {
  id: number;
  userId: number;
  subscriptionId: number;
  subscriptionName?: string;
  reminderType: ReminderType;
  daysBefore: number | null;
  scheduledDateTime: string;
  renewalDate: string;
  timezone: string;
  label: string | null;
  repeatEveryCycle: boolean;
  isDemo: boolean;
  uniqueReminderKey: string;
  status: ReminderStatus;
  sentAt: string | null;
  retryCount: number;
  nextRetryAt: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface NotificationHistoryItem {
  id: number;
  userId: number;
  subscriptionId: number | null;
  subscriptionName: string | null;
  notificationType: string;
  message: string;
  deliveryStatus: 'sent' | 'failed' | 'skipped';
  sentAt: string;
  errorMessage: string | null;
  isDemo: boolean;
}

export interface PaymentHistoryItem {
  id: number;
  userId: number;
  subscriptionId: number | null;
  subscriptionName: string;
  amountPaise: number;
  currency: string;
  paymentDate: string;
  previousRenewalDate: string;
  nextRenewalDate: string;
  paymentStatus: string;
  createdAt: string;
}

export interface TelegramConfigStatus {
  botConfigured: boolean;
  botUsername: string | null;
  webhookConfigured: boolean;
  connected: boolean;
  notificationsEnabled: boolean;
  telegramUsername: string | null;
  connectedAt: string | null;
  schedulerActive: boolean;
  botMode?: 'unconfigured' | 'polling' | 'webhook';
  commandsRegistered?: boolean;
  lastPollingError?: string | null;
  appBaseUrl?: string | null;
}

export interface DashboardSummary {
  totalMonthlyBurnPaise: number;
  totalYearlyExpensesPaise: number;
  activeCount: number;
  pausedCount: number;
  upcoming7DaysCount: number;
  upcoming7DaysTotalPaise: number;
  currency: string;
}

export const CATEGORIES = [
  'Entertainment',
  'Music',
  'Education',
  'Artificial Intelligence',
  'Productivity',
  'Cloud Storage',
  'Software',
  'Gaming',
  'Fitness',
  'Shopping',
  'Business',
  'Other',
] as const;

export const PAYMENT_METHODS: PaymentMethod[] = [
  'UPI',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Other',
];

export const PRESET_REMINDER_OPTIONS: Array<{ days: number; label: string }> = [
  { days: 30, label: '30 Days Before Renewal' },
  { days: 15, label: '15 Days Before Renewal' },
  { days: 7, label: '7 Days Before Renewal' },
  { days: 5, label: '5 Days Before Renewal' },
  { days: 3, label: '3 Days Before Renewal' },
  { days: 2, label: '2 Days Before Renewal' },
  { days: 1, label: '1 Day Before Renewal' },
  { days: 0, label: 'On Renewal Day' },
];

export const SUPPORTED_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
] as const;

// ====================================================
// Expense Tracker Shared Types & Constants
// ====================================================

export type ExpenseType = 'variable' | 'fixed' | 'subscription';
export type ExpenseSource = 'web' | 'telegram' | 'subscription_renewal' | 'recurring' | 'import' | 'demo';
export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type ExpensePaymentMethod =
  | 'Cash'
  | 'UPI'
  | 'Credit Card'
  | 'Debit Card'
  | 'Net Banking'
  | 'Wallet'
  | 'Other';

export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Transportation',
  'Shopping',
  'Education',
  'Entertainment',
  'Healthcare',
  'Rent',
  'Electricity',
  'Travel',
  'Groceries',
  'Subscriptions',
  'Personal Care',
  'Mobile Recharge',
  'Fuel',
  'Business',
  'Other',
] as const;

export const EXPENSE_PAYMENT_METHODS: ExpensePaymentMethod[] = [
  'Cash',
  'UPI',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Wallet',
  'Other',
];

export const DEFAULT_WARNING_THRESHOLDS = [50, 70, 80, 90, 100];

export const EXPENSE_CATEGORY_COLORS: Record<string, string> = {
  'Food & Dining': '#EA580C',
  Transportation: '#2563EB',
  Shopping: '#7C3AED',
  Education: '#0D9488',
  Entertainment: '#DB2777',
  Healthcare: '#DC2626',
  Rent: '#475569',
  Electricity: '#D97706',
  Travel: '#0284C7',
  Groceries: '#16A34A',
  Subscriptions: '#4F46E5',
  'Personal Care': '#EC4899',
  'Mobile Recharge': '#0891B2',
  Fuel: '#B45309',
  Business: '#334155',
  Other: '#64748B',
};

export interface ExpenseItem {
  id: number;
  userId: number;
  title: string;
  amountPaise: number;
  currency: string;
  category: string;
  paymentMethod: ExpensePaymentMethod;
  merchantName: string | null;
  expenseDate: string; // YYYY-MM-DD
  expenseTime: string; // HH:mm
  notes: string | null;
  expenseType: ExpenseType;
  source: ExpenseSource;
  subscriptionId: number | null;
  renewalOccurrenceId: string | null;
  recurringExpenseId: number | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecurringExpenseItem {
  id: number;
  userId: number;
  title: string;
  amountPaise: number;
  category: string;
  paymentMethod: ExpensePaymentMethod;
  frequency: RecurringFrequency;
  nextDueDate: string;
  status: 'active' | 'paused';
  notes: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetConfig {
  id: number;
  userId: number;
  monthlyIncomePaise: number | null;
  pocketMoneyPaise: number | null;
  monthlyBudgetPaise: number;
  savingsGoalPaise: number | null;
  dailySpendingLimitPaise: number | null;
  currency: string;
  budgetResetDay: number;
  timezone: string;
  warningThresholds: number[];
  largeExpenseThresholdPaise: number;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryBudgetItem {
  id: number;
  userId: number;
  category: string;
  amountPaise: number;
  alertThresholds: number[];
  isDemo: boolean;
}

export interface CustomExpenseCategory {
  id: number;
  userId: number;
  categoryName: string;
  color: string;
}

export interface ExpenseNotificationPrefs {
  userId: number;
  monthlyBudgetAlerts: boolean;
  categoryAlerts: boolean;
  dailyAlerts: boolean;
  largeExpenseAlerts: boolean;
  predictiveAlerts: boolean;
  shortfallAlerts: boolean;
  dailyReportEnabled: boolean;
  dailyReportTime: string;
  weeklyReportEnabled: boolean;
  weeklyReportDay: number;
  weeklyReportTime: string;
  monthlyReportEnabled: boolean;
  monthlyReportTime: string;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  timezone: string;
  pendingTestReportAt: string | null;
  lastDailyReportDate: string | null;
  lastWeeklyReportDate: string | null;
  lastMonthlyReportDate: string | null;
}

export interface ExpenseAlertHistoryItem {
  id: number;
  userId: number;
  alertType: string;
  budgetPeriod: string | null;
  category: string | null;
  threshold: number | null;
  uniqueAlertKey: string;
  message: string;
  deliveryStatus: 'sent' | 'failed' | 'skipped';
  errorMessage: string | null;
  isDemo: boolean;
  sentAt: string;
}

export type BudgetHealthLevel =
  | 'unconfigured'
  | 'healthy'
  | 'caution'
  | 'warning'
  | 'high_risk'
  | 'reached'
  | 'overspending';

export interface CategorySpendingBreakdown {
  category: string;
  spentPaise: number;
  budgetPaise: number | null;
  remainingPaise: number | null;
  percentUsed: number | null;
  status: BudgetHealthLevel;
  color: string;
}

export interface ExpenseDashboardSummary {
  periodStart: string;
  periodEnd: string;
  periodKey: string;
  elapsedDays: number;
  remainingDaysInclusive: number;
  futureDays: number;
  currency: string;
  monthlyBudgetPaise: number;
  totalIncomeOrPocketPaise: number | null;
  savingsGoalPaise: number | null;
  totalExpensesPaise: number;
  variableExpensesPaise: number;
  fixedAndSubExpensesPaise: number;
  remainingBudgetPaise: number;
  todaySpendingPaise: number;
  yesterdaySpendingPaise: number;
  weeklySpendingPaise: number;
  previousWeeklySpendingPaise: number;
  previousPeriodExpensesPaise: number;
  monthlySubscriptionBurnPaise: number;
  upcomingSubscriptionsInPeriodPaise: number;
  upcomingSubscriptionsCount: number;
  upcomingSubscriptionItems: Array<{
    id: number;
    name: string;
    amountPaise: number;
    dueDate: string;
  }>;
  reservedRecurringBillsPaise: number;
  upcomingRecurringItems: Array<{
    id: number;
    name: string;
    amountPaise: number;
    dueDate: string;
    category: string;
  }>;
  totalReservedPaise: number;
  safeToSpendPaise: number;
  shortfallPaise: number;
  safeDailyLimitPaise: number;
  customDailyLimitPaise: number | null;
  avgDailyVariablePaise: number;
  projectedMonthEndPaise: number;
  projectedOverspendingPaise: number;
  recommendedDailyToStayInBudgetPaise: number;
  hasEnoughHistoryForPrediction: boolean;
  estimatedSavingsPaise: number | null;
  percentBudgetUsed: number;
  budgetHealth: BudgetHealthLevel;
  budgetHealthLabel: string;
  categoryBreakdown: CategorySpendingBreakdown[];
  paymentBreakdown: Array<{ paymentMethod: string; amountPaise: number; count: number }>;
  dailySeries: Array<{ date: string; label: string; amountPaise: number; isToday: boolean }>;
  largestExpenses: ExpenseItem[];
  warnings: Array<{
    level: 'info' | 'caution' | 'warning' | 'critical';
    title: string;
    detail: string;
  }>;
}

export interface AffordabilityResult {
  item: string;
  pricePaise: number;
  category: string | null;
  status: 'GREEN' | 'YELLOW' | 'RED';
  headline: string;
  explanation: string;
  remainingBudgetPaise: number;
  reservedPaymentsPaise: number;
  safeAvailablePaise: number;
  remainingAfterPurchasePaise: number;
  shortfallPaise: number;
  recommendedMaxPaise: number;
  categoryBudgetPaise: number | null;
  categorySpentPaise: number | null;
  categoryRemainingAfterPaise: number | null;
}

export interface ParsedQuickExpense {
  matched: boolean;
  confidence: 'high' | 'medium' | 'low';
  amountPaise: number | null;
  title: string;
  category: string | null;
  paymentMethod: ExpensePaymentMethod;
  expenseDate: string | null;
  reason?: string;
}

export interface SplitParticipantItem {
  id: number;
  splitId: number;
  friendName: string;
  friendUpiId: string | null;
  sharePaise: number;
  status: 'pending' | 'settled';
  settledAt: string | null;
  lastRemindedAt: string | null;
  createdAt: string;
}

export interface ExpenseSplitItem {
  id: number;
  userId: number;
  title: string;
  category: string;
  totalAmountPaise: number;
  mySharePaise: number;
  paidByMe: boolean;
  splitDate: string;
  notes: string | null;
  expenseId: number | null;
  status: 'open' | 'settled';
  participants: SplitParticipantItem[];
  createdAt: string;
  updatedAt: string;
}

export interface SplitsSummary {
  totalOwedToYouPaise: number;
  totalYouOwePaise: number;
  netBalancePaise: number;
  openSplitsCount: number;
  openParticipantsCount: number;
}
