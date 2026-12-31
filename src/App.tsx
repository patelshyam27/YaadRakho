import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  CreditCard,
  CalendarClock,
  CalendarDays,
  BarChart3,
  Send,
  History,
  MessageSquareText,
  Settings,
  LogOut,
  Search,
  Plus,
  Bell,
  Moon,
  Sun,
  Home,
  Wallet,
  Receipt,
  PiggyBank,
  PieChart as PieChartIcon,
  BellRing,
  ShoppingBag,
  Menu,
  X,
  LayoutGrid,
  Eye,
  EyeOff,
  Command,
  MoreHorizontal,
  ShieldCheck,
  Users,
  Upload,
} from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import { isOwnerAdminEmail } from './shared/admin.ts';
import { calculateDashboardSummary } from './shared/calculations.ts';
import type {
  BudgetConfig,
  CategoryBudgetItem,
  CustomExpenseCategory,
  DashboardSummary,
  ExpenseAlertHistoryItem,
  ExpenseDashboardSummary,
  ExpenseItem,
  ExpenseNotificationPrefs,
  ExpenseSplitItem,
  NotificationHistoryItem,
  PaymentHistoryItem,
  RecurringExpenseItem,
  ReminderRecord,
  SplitsSummary,
  SubscriptionItem,
  TelegramConfigStatus,
  UserProfile,
} from './shared/types.ts';
import { YaadRakhoLogo, YaadRakhoWordmark } from './components/BrandMark.tsx';
import { AuthView } from './components/AuthView.tsx';
import {
  SubscriptionModal,
  type SubscriptionSubmitPayload,
} from './components/SubscriptionModal.tsx';
import {
  ConfirmDialog,
  ToastStack,
  type ToastItem,
} from './components/ToastAndDialog.tsx';
import { DashboardView } from './views/DashboardView.tsx';
import { SubscriptionsView } from './views/SubscriptionsView.tsx';
import { UpcomingRenewalsView } from './views/UpcomingRenewalsView.tsx';
import { CalendarView } from './views/CalendarView.tsx';
import { AnalyticsView } from './views/AnalyticsView.tsx';
import { TelegramView } from './views/TelegramView.tsx';
import { NotificationsView } from './views/NotificationsView.tsx';
import { AiAssistantView } from './views/AiAssistantView.tsx';
import { SettingsView } from './views/SettingsView.tsx';
import { ExpenseModal, type ExpenseSubmitPayload } from './components/ExpenseModal.tsx';
import { AffordabilityModal } from './components/AffordabilityModal.tsx';
import { ImportExpensesModal } from './components/ImportExpensesModal.tsx';
import { BillSplitModal, type CreateSplitPayload } from './components/BillSplitModal.tsx';
import { ExpenseDashboardView } from './views/ExpenseDashboardView.tsx';
import { ExpensesView } from './views/ExpensesView.tsx';
import { SplitsView } from './views/SplitsView.tsx';
import { BudgetPlannerView } from './views/BudgetPlannerView.tsx';
import { ExpenseAnalyticsView } from './views/ExpenseAnalyticsView.tsx';
import { SmartAlertsView } from './views/SmartAlertsView.tsx';
import { ExpenseAssistantView } from './views/ExpenseAssistantView.tsx';
import { AdminView } from './views/AdminView.tsx';
import { MobileFeatureHub, MobileQuickAddSheet } from './components/MobileHub.tsx';
import { useExperience } from './components/ExperienceProvider.tsx';
import { formatCurrencyFromPaise } from './shared/calculations.ts';
import {
  categoryToBucket,
  checkAndMarkBudgetMilestone,
  claimNewAchievements,
  computeAchievements,
  computeTrackingStreak,
  hasCheckedAffordability,
  loadNoSpendDays,
  pickFunnyLine,
  getAmountEasterEgg,
  pickSubscriptionLine,
} from './lib/experience.ts';
import { getMonthlyEquivalentPaise } from './shared/calculations.ts';
import {
  addToGraveyard,
  checkDuplicateExpense,
  loadPrivacyBlur,
  savePrivacyBlur,
} from './lib/extrasStore.ts';
import { HAPTIC } from './lib/haptics.ts';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstall.tsx';
import {
  CommandPaletteModal,
  ShortcutsCheatSheetModal,
} from './components/CommandPaletteModal.tsx';
import { UndoSnackbar } from './components/UndoSnackbar.tsx';
import { PullToRefresh } from './components/PullToRefresh.tsx';
import { BoltaWalletOverlay } from './components/BoltaWalletOverlay.tsx';
import { voiceReactionManager } from './lib/voiceReactionManager.ts';

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const raw = await res.text();
  try {
    return (raw ? JSON.parse(raw) : {}) as T;
  } catch {
    throw new Error(
      `Server returned invalid response (${res.status}). Check /api/health?deep=1 and server logs.`,
    );
  }
}

type NavTab =
  | 'exp-dashboard'
  | 'exp-list'
  | 'exp-splits'
  | 'exp-budget'
  | 'exp-analytics'
  | 'exp-alerts'
  | 'exp-assistant'
  | 'dashboard'
  | 'subscriptions'
  | 'upcoming'
  | 'calendar'
  | 'analytics'
  | 'telegram'
  | 'notifications'
  | 'ai'
  | 'settings'
  | 'admin';

const EXPENSE_SIDEBAR_ITEMS: Array<{ id: NavTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'exp-dashboard', label: 'Expense Overview', shortLabel: 'Overview', icon: Wallet },
  { id: 'exp-list', label: 'Expenses', shortLabel: 'Logs', icon: Receipt },
  { id: 'exp-splits', label: 'Split Tracker', shortLabel: 'Splits', icon: Users },
  { id: 'exp-budget', label: 'Budget Planner', shortLabel: 'Budget', icon: PiggyBank },
  { id: 'exp-analytics', label: 'Expense Analytics', shortLabel: 'Charts', icon: PieChartIcon },
  { id: 'exp-alerts', label: 'Smart Alerts', shortLabel: 'Alerts', icon: BellRing },
  { id: 'exp-assistant', label: 'Smart Assistant', shortLabel: 'Chat', icon: MessageSquareText },
];

const SIDEBAR_ITEMS: Array<{ id: NavTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'subscriptions', label: 'My Subscriptions', shortLabel: 'Plans', icon: CreditCard },
  { id: 'upcoming', label: 'Upcoming Renewals', shortLabel: 'Due', icon: CalendarClock },
  { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', icon: CalendarDays },
  { id: 'analytics', label: 'Analytics', shortLabel: 'Charts', icon: BarChart3 },
  { id: 'telegram', label: 'Telegram Alerts', shortLabel: 'Bot', icon: Send },
  { id: 'notifications', label: 'Notification History', shortLabel: 'History', icon: History },
  { id: 'ai', label: 'Smart Assistant', shortLabel: 'Chat', icon: MessageSquareText },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const EMPTY_EXPENSE_SUMMARY: ExpenseDashboardSummary = {
  periodStart: '',
  periodEnd: '',
  periodKey: '',
  elapsedDays: 1,
  remainingDaysInclusive: 1,
  futureDays: 0,
  currency: 'INR',
  monthlyBudgetPaise: 0,
  totalIncomeOrPocketPaise: null,
  savingsGoalPaise: null,
  totalExpensesPaise: 0,
  variableExpensesPaise: 0,
  fixedAndSubExpensesPaise: 0,
  remainingBudgetPaise: 0,
  todaySpendingPaise: 0,
  yesterdaySpendingPaise: 0,
  weeklySpendingPaise: 0,
  previousWeeklySpendingPaise: 0,
  previousPeriodExpensesPaise: 0,
  monthlySubscriptionBurnPaise: 0,
  upcomingSubscriptionsInPeriodPaise: 0,
  upcomingSubscriptionsCount: 0,
  upcomingSubscriptionItems: [],
  reservedRecurringBillsPaise: 0,
  upcomingRecurringItems: [],
  totalReservedPaise: 0,
  safeToSpendPaise: 0,
  shortfallPaise: 0,
  safeDailyLimitPaise: 0,
  customDailyLimitPaise: null,
  avgDailyVariablePaise: 0,
  projectedMonthEndPaise: 0,
  projectedOverspendingPaise: 0,
  recommendedDailyToStayInBudgetPaise: 0,
  hasEnoughHistoryForPrediction: false,
  estimatedSavingsPaise: null,
  percentBudgetUsed: 0,
  budgetHealth: 'unconfigured',
  budgetHealthLabel: 'Budget Not Set',
  categoryBreakdown: [],
  paymentBreakdown: [],
  dailySeries: [],
  largestExpenses: [],
  warnings: [],
};

const EMPTY_SUMMARY: DashboardSummary = {
  totalMonthlyBurnPaise: 0,
  totalYearlyExpensesPaise: 0,
  activeCount: 0,
  pausedCount: 0,
  upcoming7DaysCount: 0,
  upcoming7DaysTotalPaise: 0,
  currency: 'INR',
};

const EMPTY_SPLITS_SUMMARY: SplitsSummary = {
  totalOwedToYouPaise: 0,
  totalYouOwePaise: 0,
  netBalancePaise: 0,
  openSplitsCount: 0,
  openParticipantsCount: 0,
};

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('yaadrakho_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('yaadrakho_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');

  const [loadingData, setLoadingData] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [summary, setSummary] = useState<DashboardSummary>(EMPTY_SUMMARY);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationHistoryItem[]>([]);
  const [payments, setPayments] = useState<PaymentHistoryItem[]>([]);
  const [telegramStatus, setTelegramStatus] = useState<TelegramConfigStatus | null>(null);
  const [aiInsights, setAiInsights] = useState<
    Array<{ title: string; detail: string; type: 'spend' | 'category' | 'overlap' | 'savings' }>
  >([]);
  const [dataError, setDataError] = useState<string | null>(null);

  // Expense Tracker state
  const [expensesList, setExpensesList] = useState<ExpenseItem[]>([]);
  const [recurringList, setRecurringList] = useState<RecurringExpenseItem[]>([]);
  const [budgetConfig, setBudgetConfig] = useState<BudgetConfig | null>(null);
  const [categoryBudgets, setCategoryBudgets] = useState<CategoryBudgetItem[]>([]);
  const [customExpCategories, setCustomExpCategories] = useState<CustomExpenseCategory[]>([]);
  const [expensePrefs, setExpensePrefs] = useState<ExpenseNotificationPrefs | null>(null);
  const [expenseSummary, setExpenseSummary] = useState<ExpenseDashboardSummary>(EMPTY_EXPENSE_SUMMARY);
  const [expenseAlertHistory, setExpenseAlertHistory] = useState<ExpenseAlertHistoryItem[]>([]);

  // Split Tracker state
  const [splitsList, setSplitsList] = useState<ExpenseSplitItem[]>([]);
  const [splitsSummary, setSplitsSummary] = useState<SplitsSummary>(EMPTY_SPLITS_SUMMARY);
  const [userUpiId, setUserUpiId] = useState<string | null>(null);

  // Modal & action state
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<SubscriptionItem | null>(null);
  const [modalInitialDate, setModalInitialDate] = useState<string | null>(null);
  const [savingSub, setSavingSub] = useState(false);
  const [loadingSamples, setLoadingSamples] = useState(false);

  // Expense modals & FAB
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [editingExp, setEditingExp] = useState<ExpenseItem | null>(null);
  const [expInitialDraft, setExpInitialDraft] = useState<{ title?: string; amountPaise?: number; category?: string } | null>(null);
  const [savingExp, setSavingExp] = useState(false);
  const [affordModalOpen, setAffordModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [savingSplit, setSavingSplit] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileAddOpen, setMobileAddOpen] = useState(false);
  const [loadingExpDemo, setLoadingExpDemo] = useState(false);
  const [privacyBlur, setPrivacyBlur] = useState<boolean>(() => loadPrivacyBlur());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [headerMoreOpen, setHeaderMoreOpen] = useState(false);
  const [undoItem, setUndoItem] = useState<ExpenseItem | null>(null);

  useEffect(() => {
    savePrivacyBlur(privacyBlur);
  }, [privacyBlur]);

  // Dynamic mobile browser status bar color based on budget health
  useEffect(() => {
    const meta = document.getElementById('dynamic-theme-color');
    if (!meta) return;
    const configured = expenseSummary.monthlyBudgetPaise > 0;
    const pct = expenseSummary.percentBudgetUsed;
    const color = darkMode
      ? '#0B1120'
      : !configured
        ? '#2563EB'
        : pct > 100
          ? '#DC2626'
          : pct >= 80
            ? '#D97706'
            : '#059669';
    meta.setAttribute('content', color);
  }, [darkMode, expenseSummary.monthlyBudgetPaise, expenseSummary.percentBudgetUsed]);

  // Global keyboard shortcuts (Ctrl+K, E, S, P, /, ?, Esc)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        setPaletteOpen(false);
        setShortcutsOpen(false);
        return;
      }
      if (inInput) return;
      const k = e.key.toLowerCase();
      if (k === 'e') {
        e.preventDefault();
        setEditingExp(null);
        setExpInitialDraft(null);
        setExpModalOpen(true);
      } else if (k === 's') {
        e.preventDefault();
        setEditingSub(null);
        setModalInitialDate(null);
        setSubModalOpen(true);
      } else if (k === 'p') {
        e.preventDefault();
        setPrivacyBlur((v) => !v);
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.key === '/') {
        e.preventDefault();
        const searchEl = document.querySelector<HTMLInputElement>('input[placeholder*="Search"]');
        searchEl?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    action: (() => Promise<void>) | null;
  }>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Confirm',
    action: null,
  });
  const [confirmLoading, setConfirmLoading] = useState(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const {
    prefs: expPrefs,
    playSound,
    spawnCoins,
    spawnConfetti,
    showFloatingAmount,
    showReaction,
    showAtmReceipt,
    launchAirplanes,
    coinBurst,
    setOverspending,
  } = useExperience();

  const pushToast = useCallback(
    (title: string, type: ToastItem['type'] = 'success', description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, type, description }]);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(null);
        setSubscriptions([]);
        setSummary(EMPTY_SUMMARY);
        setReminders([]);
        setNotifications([]);
        setPayments([]);
        setTelegramStatus(null);
        setAiInsights([]);
        setSplitsList([]);
        setSplitsSummary(EMPTY_SPLITS_SUMMARY);
        setUserUpiId(null);
        setDataError(null);
      }
    });
    return () => unsub();
  }, []);

  const applyExpenseOverview = useCallback((d: Record<string, unknown>) => {
    setExpensesList((d.expenses as ExpenseItem[]) ?? []);
    setRecurringList((d.recurringExpenses as RecurringExpenseItem[]) ?? []);
    setBudgetConfig((d.budget as BudgetConfig | null) ?? null);
    setCategoryBudgets((d.categoryBudgets as CategoryBudgetItem[]) ?? []);
    setCustomExpCategories((d.customCategories as CustomExpenseCategory[]) ?? []);
    setExpensePrefs((d.prefs as ExpenseNotificationPrefs | null) ?? null);
    setExpenseSummary((d.summary as ExpenseDashboardSummary) ?? EMPTY_EXPENSE_SUMMARY);
    setExpenseAlertHistory((d.alertHistory as ExpenseAlertHistoryItem[]) ?? []);
  }, []);

  const loadAllData = useCallback(async () => {
    if (!auth.currentUser) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const [meRes, subsRes, remRes, notifRes, payRes, tgRes, aiRes, expRes, splitRes] = await Promise.all([
        authFetch('/api/me'),
        authFetch('/api/subscriptions'),
        authFetch('/api/reminders'),
        authFetch('/api/notifications'),
        authFetch('/api/payments'),
        authFetch('/api/telegram/status'),
        authFetch('/api/ai/insights'),
        authFetch('/api/expenses/overview'),
        authFetch('/api/splits'),
      ]);

      if (!meRes.ok) {
        const errBody = (await meRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Failed to load account.');
      }

      const [meData, subsData, remData, notifData, payData, tgData, aiData, expData, splitData] = await Promise.all([
        meRes.json(),
        subsRes.ok ? subsRes.json() : { subscriptions: [], summary: EMPTY_SUMMARY },
        remRes.ok ? remRes.json() : { reminders: [] },
        notifRes.ok ? notifRes.json() : { notifications: [] },
        payRes.ok ? payRes.json() : { payments: [] },
        tgRes.ok ? tgRes.json() : { status: null },
        aiRes.ok ? aiRes.json() : { insights: [] },
        expRes.ok ? expRes.json() : null,
        splitRes.ok ? splitRes.json() : null,
      ]);

      setProfile(meData.profile);
      setSubscriptions(subsData.subscriptions ?? []);
      setSummary(
        subsData.summary ??
          calculateDashboardSummary(
            subsData.subscriptions ?? [],
            meData.profile?.timezone,
            meData.profile?.preferredCurrency,
          ),
      );
      setReminders(remData.reminders ?? []);
      setNotifications(notifData.notifications ?? []);
      setPayments(payData.payments ?? []);
      setTelegramStatus(tgData.status ?? null);
      setAiInsights(aiData.insights ?? []);
      if (expData) applyExpenseOverview(expData);
      if (splitData) {
        setSplitsList((splitData.splits as ExpenseSplitItem[]) ?? []);
        setSplitsSummary((splitData.summary as SplitsSummary) ?? EMPTY_SPLITS_SUMMARY);
        setUserUpiId((splitData.upiId as string | null) ?? meData.profile?.upiId ?? null);
      } else {
        setUserUpiId(meData.profile?.upiId ?? null);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect to YaadRakho backend.';
      setDataError(msg);
    } finally {
      setLoadingData(false);
    }
  }, [applyExpenseOverview]);

  useEffect(() => {
    if (firebaseUser) {
      void loadAllData();
    }
  }, [firebaseUser, loadAllData]);

  useEffect(() => {
    setOverspending(expenseSummary.monthlyBudgetPaise > 0 && expenseSummary.percentBudgetUsed > 100);
  }, [expenseSummary.monthlyBudgetPaise, expenseSummary.percentBudgetUsed, setOverspending]);

  const refreshLight = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const [subsRes, remRes, notifRes, payRes, tgRes, aiRes, expRes, splitRes] = await Promise.all([
        authFetch('/api/subscriptions'),
        authFetch('/api/reminders'),
        authFetch('/api/notifications'),
        authFetch('/api/payments'),
        authFetch('/api/telegram/status'),
        authFetch('/api/ai/insights'),
        authFetch('/api/expenses/overview'),
        authFetch('/api/splits'),
      ]);
      if (subsRes.ok) {
        const d = await subsRes.json();
        setSubscriptions(d.subscriptions ?? []);
        setSummary(d.summary ?? EMPTY_SUMMARY);
      }
      if (remRes.ok) {
        const d = await remRes.json();
        setReminders(d.reminders ?? []);
      }
      if (notifRes.ok) {
        const d = await notifRes.json();
        setNotifications(d.notifications ?? []);
      }
      if (payRes.ok) {
        const d = await payRes.json();
        setPayments(d.payments ?? []);
      }
      if (tgRes.ok) {
        const d = await tgRes.json();
        setTelegramStatus(d.status ?? null);
      }
      if (aiRes.ok) {
        const d = await aiRes.json();
        setAiInsights(d.insights ?? []);
      }
      if (expRes.ok) {
        const d = await expRes.json();
        applyExpenseOverview(d);
      }
      if (splitRes.ok) {
        const d = await splitRes.json();
        setSplitsList((d.splits as ExpenseSplitItem[]) ?? []);
        setSplitsSummary((d.summary as SplitsSummary) ?? EMPTY_SPLITS_SUMMARY);
        if (d.upiId !== undefined) setUserUpiId(d.upiId as string | null);
      }
    } catch {
      // Non-fatal background refresh
    }
  }, [applyExpenseOverview]);

  useEffect(() => {
    if (!firebaseUser || activeTab !== 'telegram') return;
    const hasPendingDemo = reminders.some((r) => r.isDemo && r.status === 'pending');
    if (!hasPendingDemo) return;
    const timer = window.setInterval(() => {
      void refreshLight();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [firebaseUser, activeTab, reminders, refreshLight]);

  const openAddModal = (initialDate?: string) => {
    setEditingSub(null);
    setModalInitialDate(initialDate ?? null);
    setSubModalOpen(true);
  };

  const openEditModal = (sub: SubscriptionItem) => {
    setEditingSub(sub);
    setModalInitialDate(null);
    setSubModalOpen(true);
  };

  const handleSaveSubscription = async (payload: SubscriptionSubmitPayload) => {
    setSavingSub(true);
    try {
      const url = editingSub ? `/api/subscriptions/${editingSub.id}` : '/api/subscriptions';
      const method = editingSub ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      const data = await parseJsonResponse<{ error?: string }>(res);
      if (!res.ok) {
        throw new Error(data.error || 'Could not save subscription.');
      }
      setSubModalOpen(false);
      setEditingSub(null);
      await refreshLight();
      if (!editingSub) {
        playSound('subscriptionBell');
        spawnCoins({ count: 4, mode: 'out' });
        showReaction({
          variant: 'subscription',
          title: 'Subscription Activated!',
          amountLine: `${payload.subscriptionName} — ₹${(payload.amountPaise / 100).toLocaleString('en-IN')}/${payload.billingCycle}`,
          detailLine: 'Calendar reminder synced. No wallet debit until paid.',
          funnyLine: pickSubscriptionLine(payload.subscriptionName),
        });
        voiceReactionManager.reactSubscriptionAdd({
          userName: profile?.fullName,
          name: payload.subscriptionName,
          amountPaise: payload.amountPaise,
          billingCycle: payload.billingCycle,
          globalPrivacy: privacyBlur,
        });
      } else {
        playSound('softPop');
      }
      pushToast(
        editingSub ? 'Subscription updated' : 'Subscription added',
        'success',
        payload.demoDelayMinutes
          ? `Real demo reminder scheduled in ${payload.demoDelayMinutes} min.`
          : 'Dashboard totals and Telegram reminders recalculated.',
      );
    } finally {
      setSavingSub(false);
    }
  };

  const handleDeleteSubscription = (sub: SubscriptionItem) => {
    setConfirmState({
      open: true,
      title: `Delete ${sub.subscriptionName}?`,
      description:
        'This permanently deletes the subscription and cancels any pending Telegram reminders associated with it.',
      confirmLabel: 'Delete',
      action: async () => {
        const res = await authFetch(`/api/subscriptions/${sub.id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed to delete subscription.');
        addToGraveyard(sub);
        const yearlySaved = Math.round(getMonthlyEquivalentPaise(sub) * 12);
        await refreshLight();
        playSound('celebration');
        spawnConfetti();
        HAPTIC.success();
        showReaction({
          variant: 'achievement',
          title: `Cancelled & Saved ${formatCurrencyFromPaise(yearlySaved, sub.currency)}/yr!`,
          detailLine: `${sub.subscriptionName} moved to Subscription Graveyard.`,
          funnyLine: 'Ek aur recurring kharcha chala gaya!',
        });
        voiceReactionManager.reactSubscriptionCancel(sub.subscriptionName, yearlySaved, privacyBlur);
        pushToast(`${sub.subscriptionName} deleted`, 'info');
      },
    });
  };

  const handleToggleStatus = async (sub: SubscriptionItem) => {
    try {
      const res = await authFetch(`/api/subscriptions/${sub.id}/toggle-status`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to update status.');
      await refreshLight();
      if (sub.status === 'active') {
        playSound('sleep');
        voiceReactionManager.reactSubscriptionPause(sub.subscriptionName);
      } else {
        playSound('wakeup');
      }
      pushToast(
        sub.status === 'active'
          ? `${sub.subscriptionName} paused`
          : `${sub.subscriptionName} resumed`,
        'info',
        sub.status === 'active'
          ? 'Reminders stopped. Remember to cancel billing directly with the provider if needed.'
          : 'Monthly burn and reminders are active again.',
      );
    } catch (err) {
      pushToast('Status update failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleMarkRenewed = async (sub: SubscriptionItem) => {
    try {
      const res = await authFetch(`/api/subscriptions/${sub.id}/mark-renewed`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to record renewal.');
      await refreshLight();
      playSound('coinDrop');
      spawnCoins({ count: 5, mode: 'out' });
      coinBurst('scatter');
      launchAirplanes(sub.amountPaise, sub.subscriptionName);
      showFloatingAmount(`-${formatCurrencyFromPaise(sub.amountPaise, sub.currency)}`, false);
      showAtmReceipt({
        txCode: `SUB-${String(Date.now()).slice(-4)}`,
        userName: profile?.fullName || 'Member',
        title: sub.subscriptionName,
        category: sub.category || 'Subscriptions',
        paymentMethod: 'Auto-Pay / UPI',
        amountPaise: sub.amountPaise,
        remainingBudgetPaise: expenseSummary.monthlyBudgetPaise > 0 ? expenseSummary.remainingBudgetPaise : null,
        currency: sub.currency,
        funnyLine: pickFunnyLine('renewed'),
        isSubscription: true,
        privacyBlur,
      });
      pushToast(
        `${sub.subscriptionName} marked renewed`,
        'success',
        'Payment logged to history and next renewal cycle scheduled.',
      );
    } catch (err) {
      pushToast('Renewal update failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleLoadSamples = async () => {
    setLoadingSamples(true);
    try {
      const res = await authFetch('/api/demo/load-samples', { method: 'POST' });
      const data = (await res.json()) as { loaded?: number; message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to load samples.');
      await refreshLight();
      pushToast(
        data.loaded ? `Loaded ${data.loaded} sample subscriptions` : 'Sample data ready',
        'success',
        data.message || 'No real Telegram alerts were auto-scheduled for sample rows.',
      );
    } catch (err) {
      pushToast('Could not load samples', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoadingSamples(false);
    }
  };

  const handleClearDemoData = () => {
    setConfirmState({
      open: true,
      title: 'Clear all demo data?',
      description:
        'This removes sample subscriptions, demo reminders, and demo notification logs while keeping your real subscriptions.',
      confirmLabel: 'Clear Demo Data',
      action: async () => {
        const res = await authFetch('/api/demo/clear', { method: 'POST' });
        if (!res.ok) throw new Error('Failed to clear demo data.');
        await refreshLight();
        pushToast('Demo data cleared', 'info');
      },
    });
  };

  const handleDeleteAccount = () => {
    setConfirmState({
      open: true,
      title: 'Delete your YaadRakho account?',
      description:
        'This permanently erases all subscriptions, reminder queues, payment logs, and Telegram links from the database.',
      confirmLabel: 'Delete Permanently',
      action: async () => {
        const res = await authFetch('/api/me', { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed to delete account.');
        await logOut();
        pushToast('Account deleted', 'info');
      },
    });
  };

  const handleConnectToken = async () => {
    const res = await authFetch('/api/telegram/connect-token', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      pushToast('Could not create link', 'error', data.error);
      throw new Error(data.error || 'Failed to create token.');
    }
    return data;
  };

  const handleSendTestTelegram = async () => {
    const res = await authFetch('/api/telegram/test', { method: 'POST' });
    const data = (await res.json()) as { error?: string };
    await refreshLight();
    if (!res.ok) {
      pushToast('Test notification failed', 'error', data.error);
      return;
    }
    pushToast('Test notification sent', 'success', 'Check your Telegram app.');
  };

  const handleDisconnectTelegram = async () => {
    const res = await authFetch('/api/telegram/disconnect', { method: 'POST' });
    if (!res.ok) {
      pushToast('Disconnect failed', 'error');
      return;
    }
    await refreshLight();
    pushToast('Telegram disconnected', 'info');
  };

  const handleSetupWebhook = async () => {
    const res = await authFetch('/api/telegram/setup-webhook', {
      method: 'POST',
      body: JSON.stringify({ baseUrl: window.location.origin }),
    });
    const data = (await res.json()) as { error?: string; webhookUrl?: string; botUsername?: string };
    await refreshLight();
    if (!res.ok) {
      pushToast('Webhook setup failed', 'error', data.error);
      return;
    }
    pushToast(
      'HTTPS webhook activated',
      'success',
      data.botUsername ? `@${data.botUsername} is now receiving instant push updates.` : data.webhookUrl,
    );
  };

  const handleUsePolling = async () => {
    const res = await authFetch('/api/telegram/use-polling', { method: 'POST' });
    const data = (await res.json()) as { error?: string; botUsername?: string };
    await refreshLight();
    if (!res.ok) {
      pushToast('Could not switch to polling', 'error', data.error);
      return;
    }
    pushToast(
      'Polling mode enabled',
      'success',
      data.botUsername ? `@${data.botUsername} is syncing automatically.` : 'Bot updates will sync automatically.',
    );
  };

  const handlePollNow = async () => {
    const res = await authFetch('/api/telegram/poll-now', { method: 'POST' });
    const data = (await res.json()) as { error?: string; processed?: number; mode?: string };
    await refreshLight();
    if (!res.ok) {
      pushToast('Bot sync failed', 'error', data.error);
      return;
    }
    pushToast(
      data.mode === 'webhook' ? 'Webhook mode active' : 'Bot synced',
      'success',
      data.processed
        ? `Processed ${data.processed} new Telegram message${data.processed === 1 ? '' : 's'}.`
        : 'All caught up with Telegram.',
    );
  };

  const handleScheduleDemo = async (subscriptionId: number, delayMinutes: number) => {
    const res = await authFetch('/api/demo/schedule-reminder', {
      method: 'POST',
      body: JSON.stringify({ subscriptionId, delayMinutes }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      pushToast('Could not schedule demo', 'error', data.error);
      return;
    }
    await refreshLight();
    pushToast(
      `Demo reminder queued (${delayMinutes}m)`,
      'success',
      'The server scheduler will send this real Telegram message automatically.',
    );
  };

  const handleSendInstantDemo = async (subscriptionId: number) => {
    const res = await authFetch('/api/demo/send-instant', {
      method: 'POST',
      body: JSON.stringify({ subscriptionId }),
    });
    const data = (await res.json()) as { error?: string };
    await refreshLight();
    if (!res.ok) {
      pushToast('Instant reminder failed', 'error', data.error);
      return;
    }
    pushToast('Instant demo reminder sent', 'success', 'Delivered via Telegram Bot API.');
  };

  const handleDeleteReminder = async (id: number) => {
    const res = await authFetch(`/api/reminders/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      pushToast('Failed to remove reminder', 'error');
      return;
    }
    await refreshLight();
    pushToast('Reminder removed', 'info');
  };

  const handleSaveSettings = async (payload: {
    fullName: string;
    timezone: string;
    defaultReminderDays: number[];
    defaultReminderTime: string;
    telegramNotificationsEnabled: boolean;
    applyDefaultsToAll: boolean;
  }) => {
    const res = await authFetch('/api/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { profile?: UserProfile; error?: string };
    if (!res.ok) {
      pushToast('Could not save settings', 'error', data.error);
      return;
    }
    if (data.profile) setProfile(data.profile);
    await refreshLight();
    pushToast('Settings saved', 'success');
  };

  const handleExportCsv = async () => {
    try {
      const res = await authFetch('/api/export/csv');
      if (!res.ok) throw new Error('Export failed.');
      const csv = await res.text();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'yaadrakho-subscriptions.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast('CSV exported', 'success');
    } catch {
      pushToast('Export failed', 'error');
    }
  };

  // Expense Tracker Handlers
  const openAddExpenseModal = (draft?: { title?: string; amountPaise?: number; category?: string }) => {
    setEditingExp(null);
    setExpInitialDraft(draft ?? null);
    setExpModalOpen(true);
  };

  const handleSaveExpense = async (payload: ExpenseSubmitPayload) => {
    setSavingExp(true);
    try {
      const url = editingExp ? `/api/expenses/${editingExp.id}` : '/api/expenses';
      const method = editingExp ? 'PUT' : 'POST';
      const res = await authFetch(url, { method, body: JSON.stringify(payload) });
      const data = await parseJsonResponse<{
        error?: string;
        alertResult?: { alertsSent: number };
        summary?: ExpenseDashboardSummary;
      }>(res);
      if (!res.ok) throw new Error(data.error || 'Could not save expense.');
      const isCreate = !editingExp;
      setExpModalOpen(false);
      setEditingExp(null);
      setExpInitialDraft(null);
      await refreshLight();
      if (isCreate) {
        const nextSummary = data.summary ?? expenseSummary;
        const pct = nextSummary.percentBudgetUsed;
        const remStr = formatCurrencyFromPaise(nextSummary.remainingBudgetPaise, nextSummary.currency);
        const amtStr = formatCurrencyFromPaise(payload.amountPaise, nextSummary.currency);

        if (nextSummary.monthlyBudgetPaise > 0 && pct > 100) {
          playSound('cartoonFall');
        } else {
          playSound('coinDrop');
        }
        spawnCoins({ count: Math.min(8, Math.max(4, Math.round(payload.amountPaise / 25000) + 3)), mode: 'out' });
        coinBurst('scatter');
        launchAirplanes(payload.amountPaise, payload.title);
        showFloatingAmount(`-${amtStr}`, false);

        const egg = getAmountEasterEgg(payload.amountPaise);
        const isDuplicate = checkDuplicateExpense(payload.amountPaise, payload.category);
        HAPTIC.success();
        if (isDuplicate) {
          pushToast('Quick heads-up', 'info', 'Same amount & category logged within 2 mins — double entry toh nahi?');
        }
        const bucket =
          nextSummary.monthlyBudgetPaise > 0 && pct > 100
            ? 'overspend'
            : categoryToBucket(payload.category);

        const txCode = `EXP-${String(1000 + expensesList.length + 1)}`;
        showAtmReceipt({
          txCode,
          userName: profile?.fullName || 'Member',
          title: payload.title,
          category: payload.category,
          paymentMethod: payload.paymentMethod,
          amountPaise: payload.amountPaise,
          remainingBudgetPaise: nextSummary.monthlyBudgetPaise > 0 ? nextSummary.remainingBudgetPaise : null,
          currency: nextSummary.currency,
          funnyLine: egg ?? pickFunnyLine(bucket, payload.category, payload.title),
          privacyBlur,
        });

        // One-time budget milestone check (50 / 80 / 90 / 100 / >100)
        if (nextSummary.monthlyBudgetPaise > 0 && nextSummary.periodKey) {
          const hit = checkAndMarkBudgetMilestone(nextSummary.periodKey, pct);
          if (hit !== null) {
            voiceReactionManager.reactBudgetWarning(pct, privacyBlur);
            window.setTimeout(() => {
              if (hit >= 101) {
                playSound('cartoonFall');
              } else if (hit >= 80) {
                playSound('warningBeep');
              } else {
                playSound('softPop');
              }
            }, 650);
          }
        }

        // Lightweight achievement unlock check
        if (expPrefs.achievementsEnabled) {
          const streakInfo = computeTrackingStreak(
            [...expensesList, { expenseDate: payload.expenseDate } as ExpenseItem],
            loadNoSpendDays(),
          );
          const newly = claimNewAchievements(
            computeAchievements({
              expenseCount: expensesList.length + 1,
              subscriptionCount: subscriptions.length,
              percentBudgetUsed: pct,
              monthlyBudgetPaise: nextSummary.monthlyBudgetPaise,
              streak: streakInfo.currentStreak,
              affordChecked: hasCheckedAffordability(),
            }),
          );
          if (newly.length > 0) {
            const first = newly[0];
            window.setTimeout(() => {
              playSound('achievement');
              spawnConfetti();
              showReaction({
                variant: 'achievement',
                title: `Achievement Unlocked: ${first.emoji} ${first.title}!`,
                detailLine: first.desc,
                funnyLine: pickFunnyLine('savings'),
                durationMs: 3600,
              });
            }, 2400);
          }
        }
      } else {
        playSound('softPop');
      }
      pushToast(
        editingExp ? 'Expense updated' : 'Expense added',
        'success',
        data.alertResult?.alertsSent
          ? 'Safe-to-Spend updated & Telegram alert sent.'
          : 'Synced with budget and Telegram.',
      );
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = (item: ExpenseItem) => {
    setConfirmState({
      open: true,
      title: `Delete "${item.title}"?`,
      description: 'This removes the expense and immediately recalculates your Safe to Spend budget.',
      confirmLabel: 'Delete',
      action: async () => {
        const res = await authFetch(`/api/expenses/${item.id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed to delete expense.');
        await refreshLight();
        setUndoItem(item);
        HAPTIC.tap();
        playSound('reverseCoin');
        spawnCoins({ count: 3, mode: 'rain' });
        showFloatingAmount(`+${formatCurrencyFromPaise(item.amountPaise, item.currency)}`, true);
        showReaction({
          variant: 'delete',
          title: 'Paisa Wapas!',
          amountLine: `+${formatCurrencyFromPaise(item.amountPaise, item.currency)} returned to budget`,
          detailLine: `Removed "${item.title}"`,
          funnyLine: pickFunnyLine('delete'),
        });
        pushToast('Expense deleted', 'info');
      },
    });
  };

  const handleUndoDeleteExpense = async () => {
    if (!undoItem) return;
    const target = undoItem;
    setUndoItem(null);
    try {
      const res = await authFetch('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({
          title: target.title,
          amountPaise: target.amountPaise,
          category: target.category,
          paymentMethod: target.paymentMethod,
          merchantName: target.merchantName,
          expenseDate: target.expenseDate,
          expenseTime: target.expenseTime,
          notes: target.notes,
          expenseType: target.expenseType,
          recurringFrequency: null,
        }),
      });
      if (!res.ok) throw new Error('Could not restore expense.');
      await refreshLight();
      playSound('successChime');
      pushToast(`Restored "${target.title}"`, 'success');
    } catch {
      pushToast('Could not restore expense', 'error');
    }
  };

  const handleCreateCustomCategory = async (name: string) => {
    const res = await authFetch('/api/expenses/categories', {
      method: 'POST',
      body: JSON.stringify({ categoryName: name, color: '#2563EB' }),
    });
    if (res.ok) await refreshLight();
  };

  const handleExportExpensesCsv = async (
    period: 'today' | 'week' | 'month' | 'year' | 'custom',
    start?: string,
    end?: string,
  ) => {
    try {
      const qs = new URLSearchParams({ period });
      if (start) qs.set('start', start);
      if (end) qs.set('end', end);
      const res = await authFetch(`/api/expenses/export/csv?${qs.toString()}`);
      if (!res.ok) throw new Error('Export failed.');
      const csv = await res.text();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `yaadrakho-expenses-${period}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast('Expenses CSV exported', 'success');
    } catch {
      pushToast('CSV export failed', 'error');
    }
  };

  const handleSaveBudget = async (payload: {
    monthlyIncomePaise: number | null;
    pocketMoneyPaise: number | null;
    monthlyBudgetPaise: number;
    savingsGoalPaise: number | null;
    dailySpendingLimitPaise: number | null;
    currency: 'INR';
    budgetResetDay: number;
    timezone: string;
    warningThresholds: number[];
    largeExpenseThresholdPaise: number;
  }) => {
    const res = await authFetch('/api/budgets', { method: 'PUT', body: JSON.stringify(payload) });
    if (!res.ok) {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      pushToast('Could not save budget', 'error', d.error);
      return;
    }
    await refreshLight();
    pushToast('Budget settings saved', 'success');
  };

  const handleSaveCategoryBudget = async (category: string, amountPaise: number) => {
    const res = await authFetch('/api/budgets/categories', {
      method: 'PUT',
      body: JSON.stringify({ category, amountPaise }),
    });
    if (!res.ok) {
      pushToast('Failed to set category budget', 'error');
      return;
    }
    await refreshLight();
    pushToast(`${category} limit updated`, 'success');
  };

  const handleDeleteCategoryBudget = async (category: string) => {
    const res = await authFetch(`/api/budgets/categories/${encodeURIComponent(category)}`, { method: 'DELETE' });
    if (!res.ok) return;
    await refreshLight();
    pushToast(`${category} limit removed`, 'info');
  };

  const handleMarkRecurringPaid = async (item: RecurringExpenseItem) => {
    const res = await authFetch(`/api/recurring-expenses/${item.id}/mark-paid`, { method: 'POST' });
    if (!res.ok) {
      pushToast('Failed to record bill payment', 'error');
      return;
    }
    await refreshLight();
    pushToast(`${item.title} marked paid`, 'success', 'Logged as an expense and advanced to next due date.');
  };

  const handleDeleteRecurring = async (item: RecurringExpenseItem) => {
    const res = await authFetch(`/api/recurring-expenses/${item.id}`, { method: 'DELETE' });
    if (!res.ok) return;
    await refreshLight();
    pushToast(`${item.title} deleted`, 'info');
  };

  const handleSaveExpensePrefs = async (payload: Partial<ExpenseNotificationPrefs>) => {
    const res = await authFetch('/api/expense-alerts/prefs', { method: 'PUT', body: JSON.stringify(payload) });
    if (!res.ok) {
      pushToast('Could not save alert preferences', 'error');
      return;
    }
    await refreshLight();
    pushToast('Alert preferences saved', 'success');
  };

  const handleSendTestBudgetAlert = async () => {
    const res = await authFetch('/api/expense-alerts/test-budget-alert', { method: 'POST' });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    await refreshLight();
    if (!res.ok) {
      pushToast('Test alert failed', 'error', d.error);
      return;
    }
    pushToast('Test budget alert sent', 'success', 'Check Telegram.');
  };

  const handleScheduleTestReport = async () => {
    const res = await authFetch('/api/expense-alerts/schedule-test-report', { method: 'POST' });
    if (!res.ok) {
      pushToast('Could not schedule report', 'error');
      return;
    }
    await refreshLight();
    pushToast('Test report scheduled (1 min)', 'success', 'The server scheduler will send it to Telegram automatically.');
  };

  const handleSetupExpenseDemo = async () => {
    setLoadingExpDemo(true);
    try {
      const res = await authFetch('/api/expense-demo/setup', { method: 'POST', body: JSON.stringify({ includeUpcomingSubs: true }) });
      if (!res.ok) throw new Error('Demo setup failed');
      await refreshLight();
      pushToast('Demo scenario loaded', 'success', 'Budget: ₹10,000 | Expenses: ₹7,500 | Reserved: ₹2,000 | Safe: ₹500');
    } catch {
      pushToast('Could not load demo scenario', 'error');
    } finally {
      setLoadingExpDemo(false);
    }
  };

  const handleSimulateOverspending = async () => {
    const res = await authFetch('/api/expense-demo/simulate-overspending', { method: 'POST' });
    if (!res.ok) {
      pushToast('Simulation failed', 'error');
      return;
    }
    await refreshLight();
    pushToast('Added ₹600 Demo Dinner', 'info', 'Budget is now at 81% with ₹100 projected shortfall.');
  };

  const handleResetExpenseDemo = async () => {
    const res = await authFetch('/api/expense-demo/reset', { method: 'POST' });
    if (!res.ok) return;
    await refreshLight();
    pushToast('Expense demo data cleared', 'info');
  };

  // Split Tracker Handlers
  const handleCreateSplit = async (payload: CreateSplitPayload) => {
    setSavingSplit(true);
    try {
      const res = await authFetch('/api/splits', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await parseJsonResponse<{
        error?: string;
        splits?: ExpenseSplitItem[];
        summary?: SplitsSummary;
        expenseLogged?: boolean;
      }>(res);
      if (!res.ok) throw new Error(data.error || 'Could not save bill split.');
      if (data.splits) setSplitsList(data.splits);
      if (data.summary) setSplitsSummary(data.summary);
      await refreshLight();
      playSound('softPop');
      HAPTIC.success();
      pushToast(
        'Bill split saved',
        'success',
        data.expenseLogged
          ? 'Saved to Split Tracker and logged your share in Expenses.'
          : 'Saved to Split Tracker.',
      );
      setActiveTab('exp-splits');
    } finally {
      setSavingSplit(false);
    }
  };

  const handleSaveUpiId = async (upiId: string | null) => {
    const res = await authFetch('/api/splits/upi-id', {
      method: 'PATCH',
      body: JSON.stringify({ upiId }),
    });
    const data = await parseJsonResponse<{ error?: string; upiId?: string | null }>(res);
    if (!res.ok) {
      pushToast('Could not save UPI ID', 'error', data.error);
      return;
    }
    setUserUpiId(data.upiId ?? null);
    pushToast(data.upiId ? 'UPI ID saved' : 'UPI ID cleared', 'success');
  };

  const handleSettleParticipant = async (splitId: number, participantId: number) => {
    const res = await authFetch(`/api/splits/${splitId}/participants/${participantId}/settle`, {
      method: 'POST',
    });
    const data = await parseJsonResponse<{
      error?: string;
      splits?: ExpenseSplitItem[];
      summary?: SplitsSummary;
    }>(res);
    if (!res.ok) {
      pushToast('Update failed', 'error', data.error);
      return;
    }
    if (data.splits) setSplitsList(data.splits);
    if (data.summary) setSplitsSummary(data.summary);
    playSound('successChime');
    pushToast('Split balance updated', 'success');
  };

  const handleRemindParticipant = async (splitId: number, participantId: number) => {
    const res = await authFetch(`/api/splits/${splitId}/participants/${participantId}/remind`, {
      method: 'POST',
    });
    const data = await parseJsonResponse<{
      error?: string;
      splits?: ExpenseSplitItem[];
      summary?: SplitsSummary;
    }>(res);
    if (!res.ok) {
      pushToast('Telegram reminder failed', 'error', data.error);
      return;
    }
    if (data.splits) setSplitsList(data.splits);
    if (data.summary) setSplitsSummary(data.summary);
    pushToast('Split reminder sent to Telegram', 'success', 'Forwardable message & UPI pay link delivered.');
  };

  const handleDeleteSplit = (split: ExpenseSplitItem) => {
    setConfirmState({
      open: true,
      title: `Delete "${split.title}" split?`,
      description: 'This removes the bill split and all participant balances from Split Tracker.',
      confirmLabel: 'Delete',
      action: async () => {
        const res = await authFetch(`/api/splits/${split.id}`, { method: 'DELETE' });
        const data = await parseJsonResponse<{
          error?: string;
          splits?: ExpenseSplitItem[];
          summary?: SplitsSummary;
        }>(res);
        if (!res.ok) throw new Error(data.error || 'Failed to delete split.');
        if (data.splits) setSplitsList(data.splits);
        if (data.summary) setSplitsSummary(data.summary);
        pushToast(`Deleted "${split.title}" split`, 'info');
      },
    });
  };

  const handleLogout = async () => {
    await logOut();
    setActiveTab('dashboard');
  };

  const executeConfirm = async () => {
    if (!confirmState.action) return;
    setConfirmLoading(true);
    try {
      await confirmState.action();
      setConfirmState((prev) => ({ ...prev, open: false, action: null }));
    } catch (err) {
      pushToast('Action failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setConfirmLoading(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#0B1120] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3.5">
          <YaadRakhoLogo className="w-11 h-11" />
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Loading YaadRakho...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        <AuthView darkMode={darkMode} onToggleDarkMode={() => setDarkMode((v) => !v)} />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const effectiveProfile: UserProfile = profile ?? {
    id: 0,
    uid: firebaseUser.uid,
    fullName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
    email: firebaseUser.email || '',
    photoUrl: firebaseUser.photoURL,
    preferredCurrency: 'INR',
    timezone: 'Asia/Kolkata',
    defaultReminderDays: [7],
    defaultReminderTime: '09:00',
    telegramConnected: false,
    telegramNotificationsEnabled: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const initials = effectiveProfile.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase() || 'YR';

  const isOwnerAdmin = Boolean(profile?.isAdmin && isOwnerAdminEmail(firebaseUser?.email));

  const activeNavLabel =
    activeTab === 'admin' && isOwnerAdmin
      ? 'Admin Console'
      : [...EXPENSE_SIDEBAR_ITEMS, ...SIDEBAR_ITEMS].find((i) => i.id === activeTab)?.label ?? 'Dashboard';

  return (
    <div className={`min-h-screen bg-[#F6F8FB] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex ${privacyBlur ? 'privacy-blur' : ''}`}>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center border-b border-slate-100 dark:border-slate-800/80">
          <YaadRakhoWordmark
            iconClassName="w-8 h-8"
            textClassName="text-[17px] font-extrabold tracking-tight text-slate-900 dark:text-white"
          />
        </div>

        <div className="px-3 pt-4 pb-2">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/60">
            <button
              type="button"
              onClick={() => {
                if (!activeTab.startsWith('exp-')) setActiveTab('exp-dashboard');
              }}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap ${
                activeTab.startsWith('exp-')
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Wallet className="w-3.5 h-3.5 shrink-0" />
              Expenses
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeTab.startsWith('exp-')) setActiveTab('dashboard');
              }}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap ${
                !activeTab.startsWith('exp-')
                  ? 'bg-slate-900 dark:bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5 shrink-0" />
              Plans
            </button>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-2">
          {activeTab.startsWith('exp-') ? (
            <div className="space-y-1">
              <p className="px-3.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Expense Tracker
              </p>
              {EXPENSE_SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className="w-full mt-4 flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
              >
                <span>Open Subscriptions</span>
                <CreditCard className="w-3.5 h-3.5 text-slate-400" />
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="px-3.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Subscription Tracker
              </p>
              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 dark:bg-blue-600/20 text-white dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setActiveTab('exp-dashboard')}
                className="w-full mt-4 flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-dashed border-blue-200 dark:border-blue-900/60 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50/70 dark:hover:bg-blue-950/30 transition-colors"
              >
                <span>Open Expense Tracker</span>
                <Wallet className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
          {isOwnerAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-[13px] font-bold transition-colors ${
                activeTab === 'admin'
                  ? 'bg-slate-900 dark:bg-blue-600 text-white shadow-xs'
                  : 'bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-900/60 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/50'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Admin Console
              </span>
              <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                Owner
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600 dark:hover:text-red-400 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar — Clean, Airy, Plenty of Whitespace */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 px-4 sm:px-5 lg:px-8 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-4">
          {/* Mobile Left: Menu Launcher + Brand + Single Clear Page Title */}
          <div className="flex lg:hidden items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open all features menu"
              className="interactive-press w-10 h-10 -ml-1 rounded-xl border border-slate-200/90 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 transition-colors"
            >
              <LayoutGrid className="w-4.5 h-4.5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <YaadRakhoLogo className="w-7 h-7 shrink-0" />
              <span className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          {/* Desktop Left: Clean Page Title + Search */}
          <div className="hidden lg:flex items-center gap-4 flex-1 min-w-0 max-w-xl">
            <span className="text-sm font-bold text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              {activeNavLabel}
            </span>
            {!activeTab.startsWith('exp-') && (
              <div className="relative flex-1 min-w-0 max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={globalSearch}
                  onChange={(e) => {
                    setGlobalSearch(e.target.value);
                    if (activeTab !== 'subscriptions' && e.target.value.trim().length > 0) {
                      setActiveTab('subscriptions');
                    }
                  }}
                  placeholder="Search subscriptions..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-[#F6F8FB] dark:bg-slate-800/60 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-500 transition-colors"
                />
              </div>
            )}
          </div>

          {/* Right Side: Minimal, Well-Spaced Controls */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => (activeTab.startsWith('exp-') ? openAddExpenseModal() : openAddModal())}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shadow-xs"
            >
              <Plus className="w-4 h-4" />
              {activeTab.startsWith('exp-') ? 'Add Expense' : 'Add Plan'}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab(activeTab.startsWith('exp-') ? 'exp-alerts' : 'notifications')}
              className="relative w-10 h-10 rounded-xl border border-slate-200/90 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
              aria-label="Alerts & Notifications"
              title="Alerts"
            >
              <Bell className="w-4 h-4" />
            </button>

            {/* Desktop "More" Popover (hides secondary icons cleanly) */}
            <div className="relative hidden lg:block">
              <button
                type="button"
                onClick={() => setHeaderMoreOpen((v) => !v)}
                className="w-10 h-10 rounded-xl border border-slate-200/90 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                aria-label="More display & quick options"
                title="More options"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              {headerMoreOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setHeaderMoreOpen(false)} />
                  <div className="absolute right-0 mt-2 w-56 z-50 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-2 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPrivacyBlur((v) => !v);
                        setHeaderMoreOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="inline-flex items-center gap-2">
                        {privacyBlur ? <EyeOff className="w-4 h-4 text-blue-600" /> : <Eye className="w-4 h-4 text-slate-500" />}
                        {privacyBlur ? 'Show Amounts' : 'Hide Amounts'}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">P</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDarkMode((v) => !v);
                        setHeaderMoreOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500" />}
                      {darkMode ? 'Light Mode' : 'Dark Mode'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaletteOpen(true);
                        setHeaderMoreOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Command className="w-4 h-4 text-slate-500" />
                        Quick Jump
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">Ctrl+K</span>
                    </button>
                    <div className="pt-1 border-t border-slate-100 dark:border-slate-800 empty:hidden px-1">
                      <PWAInstallButton compact />
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="flex items-center gap-2 p-1 lg:pr-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              aria-label="Open profile settings"
            >
              {effectiveProfile.photoUrl ? (
                <img
                  src={effectiveProfile.photoUrl}
                  alt={effectiveProfile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-slate-900 dark:bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
                  {initials}
                </div>
              )}
              <span className="hidden lg:inline text-xs font-semibold max-w-[100px] truncate">
                {effectiveProfile.fullName.split(' ')[0]}
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Two-Section Switcher (non-sticky so content gets maximum breathing room while scrolling) */}
        <div className="lg:hidden bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800/80 px-4 py-2.5 space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/60">
            <button
              type="button"
              onClick={() => {
                if (!activeTab.startsWith('exp-')) setActiveTab('exp-dashboard');
              }}
              className={`interactive-press flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab.startsWith('exp-')
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Wallet className="w-4 h-4 shrink-0" />
              <span>Expenses</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeTab.startsWith('exp-')) setActiveTab('dashboard');
              }}
              className={`interactive-press flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                !activeTab.startsWith('exp-')
                  ? 'bg-slate-900 dark:bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>Subscriptions</span>
            </button>
          </div>
        </div>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 py-4 lg:py-6 pb-20 lg:pb-10">
          {dataError && (
            <div className="mb-5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 flex items-center justify-between gap-4 text-xs text-red-700 dark:text-red-300">
              <span>{dataError}</span>
              <button
                type="button"
                onClick={() => void loadAllData()}
                className="font-semibold underline shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          <PullToRefresh onRefresh={refreshLight}>
          <motion.div
            key={loadingData && !profile ? 'skeleton' : activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
          {loadingData && !profile ? (
            <DashboardSkeleton />
          ) : activeTab === 'exp-dashboard' ? (
            <ExpenseDashboardView
              summary={expenseSummary}
              expenses={expensesList}
              subscriptionsCount={subscriptions.length}
              telegramStatus={telegramStatus}
              darkMode={darkMode}
              onAddExpense={() => openAddExpenseModal()}
              onOpenImport={() => setImportModalOpen(true)}
              onOpenNewSplit={() => setSplitModalOpen(true)}
              openSplitsCount={splitsSummary.openSplitsCount}
              onCheckAffordability={() => setAffordModalOpen(true)}
              onNavigate={(tab) => setActiveTab(tab as NavTab)}
              onSetupDemo={() => void handleSetupExpenseDemo()}
              loadingDemo={loadingExpDemo}
              onLogSplitShare={(draft) => openAddExpenseModal(draft)}
              userName={profile?.fullName}
            />
          ) : activeTab === 'exp-list' ? (
            <ExpensesView
              expenses={expensesList}
              recurringExpenses={recurringList}
              budget={budgetConfig}
              timezone={effectiveProfile.timezone}
              onAddExpense={() => openAddExpenseModal()}
              onOpenImport={() => setImportModalOpen(true)}
              onEditExpense={(item) => {
                setEditingExp(item);
                setExpInitialDraft(null);
                setExpModalOpen(true);
              }}
              onDeleteExpense={handleDeleteExpense}
              onExportCsv={(p, s, e) => void handleExportExpensesCsv(p, s, e)}
              onMarkRecurringPaid={(r) => void handleMarkRecurringPaid(r)}
              onDeleteRecurring={(r) => void handleDeleteRecurring(r)}
            />
          ) : activeTab === 'exp-splits' ? (
            <SplitsView
              splits={splitsList}
              summary={splitsSummary}
              userUpiId={userUpiId}
              userName={effectiveProfile.fullName}
              telegramStatus={telegramStatus}
              onNewSplit={() => setSplitModalOpen(true)}
              onSaveUpiId={handleSaveUpiId}
              onSettleParticipant={handleSettleParticipant}
              onRemindParticipant={handleRemindParticipant}
              onDeleteSplit={handleDeleteSplit}
              onNavigateTelegram={() => setActiveTab('telegram')}
              onNotify={pushToast}
            />
          ) : activeTab === 'exp-budget' ? (
            <BudgetPlannerView
              budget={budgetConfig}
              categoryBudgets={categoryBudgets}
              summary={expenseSummary}
              onSaveBudget={handleSaveBudget}
              onSaveCategoryBudget={handleSaveCategoryBudget}
              onDeleteCategoryBudget={handleDeleteCategoryBudget}
              onOpenAffordability={() => setAffordModalOpen(true)}
              onSetupDemo={handleSetupExpenseDemo}
              onSimulateOverspending={handleSimulateOverspending}
              onResetDemo={handleResetExpenseDemo}
            />
          ) : activeTab === 'exp-analytics' ? (
            <ExpenseAnalyticsView
              summary={expenseSummary}
              expenses={expensesList}
              darkMode={darkMode}
              onExportCsv={(p) => void handleExportExpensesCsv(p)}
              onViewCategory={() => setActiveTab('exp-list')}
              onAddExpenseDraft={(category) => openAddExpenseModal({ category })}
            />
          ) : activeTab === 'exp-alerts' ? (
            <SmartAlertsView
              prefs={expensePrefs}
              alertHistory={expenseAlertHistory}
              telegramStatus={telegramStatus}
              onSavePrefs={handleSaveExpensePrefs}
              onSendTestBudgetAlert={handleSendTestBudgetAlert}
              onScheduleTestReport={handleScheduleTestReport}
              onNavigateTelegram={() => setActiveTab('telegram')}
            />
          ) : activeTab === 'exp-assistant' ? (
            <ExpenseAssistantView
              summary={expenseSummary}
              onOpenAffordability={() => setAffordModalOpen(true)}
              onNavigate={(tab) => setActiveTab(tab as NavTab)}
            />
          ) : activeTab === 'dashboard' ? (
            <DashboardView
              profile={effectiveProfile}
              subscriptions={subscriptions}
              summary={summary}
              telegramStatus={telegramStatus}
              notifications={notifications}
              darkMode={darkMode}
              onAddSubscription={() => openAddModal()}
              onEditSubscription={openEditModal}
              onNavigate={(tab) => setActiveTab(tab as NavTab)}
              onLoadSamples={() => void handleLoadSamples()}
              loadingSamples={loadingSamples}
            />
          ) : activeTab === 'subscriptions' ? (
            <SubscriptionsView
              profile={effectiveProfile}
              subscriptions={subscriptions}
              globalSearch={globalSearch}
              onAddSubscription={() => openAddModal()}
              onEditSubscription={openEditModal}
              onDeleteSubscription={handleDeleteSubscription}
              onToggleStatus={(s) => void handleToggleStatus(s)}
              onMarkRenewed={(s) => void handleMarkRenewed(s)}
            />
          ) : activeTab === 'upcoming' ? (
            <UpcomingRenewalsView
              profile={effectiveProfile}
              subscriptions={subscriptions}
              onEditSubscription={openEditModal}
              onMarkRenewed={(s) => void handleMarkRenewed(s)}
            />
          ) : activeTab === 'calendar' ? (
            <CalendarView
              profile={effectiveProfile}
              subscriptions={subscriptions}
              reminders={reminders}
              onAddForDate={(d) => openAddModal(d)}
              onEditSubscription={openEditModal}
              onNotify={pushToast}
            />
          ) : activeTab === 'analytics' ? (
            <AnalyticsView
              profile={effectiveProfile}
              subscriptions={subscriptions}
              summary={summary}
              payments={payments}
              darkMode={darkMode}
            />
          ) : activeTab === 'telegram' ? (
            <TelegramView
              profile={effectiveProfile}
              subscriptions={subscriptions}
              telegramStatus={telegramStatus}
              reminders={reminders}
              notifications={notifications}
              onConnectToken={handleConnectToken}
              onSendTest={handleSendTestTelegram}
              onDisconnect={handleDisconnectTelegram}
              onToggleNotifications={(enabled) =>
                handleSaveSettings({
                  fullName: effectiveProfile.fullName,
                  timezone: effectiveProfile.timezone,
                  defaultReminderDays: effectiveProfile.defaultReminderDays,
                  defaultReminderTime: effectiveProfile.defaultReminderTime,
                  telegramNotificationsEnabled: enabled,
                  applyDefaultsToAll: false,
                })
              }
              onSetupWebhook={handleSetupWebhook}
              onUsePolling={handleUsePolling}
              onPollNow={handlePollNow}
              onLoadSamples={() => void handleLoadSamples()}
              onScheduleDemo={handleScheduleDemo}
              onSendInstantDemo={handleSendInstantDemo}
              onRefresh={() => void refreshLight()}
              loadingSamples={loadingSamples}
            />
          ) : activeTab === 'notifications' ? (
            <NotificationsView
              profile={effectiveProfile}
              reminders={reminders}
              notifications={notifications}
              onDeleteReminder={(id) => void handleDeleteReminder(id)}
              onRefresh={() => void refreshLight()}
            />
          ) : activeTab === 'ai' ? (
            <AiAssistantView insights={aiInsights} />
          ) : activeTab === 'admin' && isOwnerAdmin ? (
            <AdminView
              ownerEmail={effectiveProfile.email}
              darkMode={darkMode}
              onNotify={pushToast}
              onRefreshApp={refreshLight}
            />
          ) : (
            <SettingsView
              profile={effectiveProfile}
              telegramStatus={telegramStatus}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((v) => !v)}
              onSaveSettings={handleSaveSettings}
              onExportCsv={() => void handleExportCsv()}
              onClearDemoData={handleClearDemoData}
              onDeleteAccount={handleDeleteAccount}
              onLogout={() => void handleLogout()}
              onNavigateTelegram={() => setActiveTab('telegram')}
            />
          )}
          </motion.div>
          </PullToRefresh>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200/90 dark:border-slate-800 grid grid-cols-5 items-center shadow-[0_-4px_16px_-10px_rgba(15,23,42,0.12)]"
      >
        {activeTab.startsWith('exp-') ? (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('exp-dashboard')}
              className={`interactive-press relative flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-semibold ${
                activeTab === 'exp-dashboard' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500'
              }`}
            >
              {activeTab === 'exp-dashboard' && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400" />
              )}
              <Wallet className="w-5 h-5" />
              Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('exp-list')}
              className={`interactive-press relative flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-semibold ${
                activeTab === 'exp-list' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500'
              }`}
            >
              {activeTab === 'exp-list' && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400" />
              )}
              <Receipt className="w-5 h-5" />
              Expenses
            </button>
            <button
              type="button"
              onClick={() => setMobileAddOpen(true)}
              className="interactive-press flex items-center justify-center"
              aria-label="Quick add menu"
            >
              <span className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md">
                <Plus className="w-5 h-5" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('exp-assistant')}
              className={`interactive-press relative flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-semibold ${
                activeTab === 'exp-assistant' ? 'text-[#00A884]' : 'text-slate-500'
              }`}
            >
              {activeTab === 'exp-assistant' && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#00A884]" />
              )}
              <MessageSquareText className="w-5 h-5" />
              Chat
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={`interactive-press relative flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-semibold ${
                mobileMenuOpen ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <LayoutGrid className="w-5 h-5" />
              All
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`interactive-press relative flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-semibold ${
                activeTab === 'dashboard' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500'
              }`}
            >
              {activeTab === 'dashboard' && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400" />
              )}
              <Home className="w-5 h-5" />
              Home
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('subscriptions')}
              className={`interactive-press relative flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-semibold ${
                activeTab === 'subscriptions' ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500'
              }`}
            >
              {activeTab === 'subscriptions' && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-blue-600 dark:bg-blue-400" />
              )}
              <CreditCard className="w-5 h-5" />
              Plans
            </button>
            <button
              type="button"
              onClick={() => setMobileAddOpen(true)}
              className="interactive-press flex items-center justify-center"
              aria-label="Quick add menu"
            >
              <span className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md">
                <Plus className="w-5 h-5" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className={`interactive-press relative flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-semibold ${
                activeTab === 'ai' ? 'text-[#00A884]' : 'text-slate-500'
              }`}
            >
              {activeTab === 'ai' && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#00A884]" />
              )}
              <MessageSquareText className="w-5 h-5" />
              Chat
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={`interactive-press relative flex flex-col items-center justify-center gap-0.5 h-full text-[10px] font-semibold ${
                mobileMenuOpen ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <LayoutGrid className="w-5 h-5" />
              All
            </button>
          </>
        )}
      </nav>

      {/* Mobile All-Features Visual Hub */}
      <MobileFeatureHub
        open={mobileMenuOpen}
        activeTab={activeTab}
        onClose={() => setMobileMenuOpen(false)}
        onNavigate={(tab) => setActiveTab(tab as NavTab)}
        onAddExpense={() => openAddExpenseModal()}
        onAddSubscription={() => openAddModal()}
        onOpenAffordability={() => setAffordModalOpen(true)}
        onLogout={() => void handleLogout()}
        privacyBlur={privacyBlur}
        onTogglePrivacy={() => setPrivacyBlur((v) => !v)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        isOwnerAdmin={isOwnerAdmin}
      />

      {/* Mobile Quick Add Action Sheet */}
      <MobileQuickAddSheet
        open={mobileAddOpen}
        onClose={() => setMobileAddOpen(false)}
        onAddExpense={() => openAddExpenseModal()}
        onImportExpenses={() => setImportModalOpen(true)}
        onAddSubscription={() => openAddModal()}
        onOpenAffordability={() => setAffordModalOpen(true)}
        onOpenAllFeatures={() => setMobileMenuOpen(true)}
      />

      {/* Floating Quick Action Button (Desktop only — avoids duplicate + on mobile) */}
      <div className="hidden lg:flex fixed bottom-6 right-6 z-40 flex-col items-end gap-2">
        {fabOpen && (
          <div className="flex flex-col items-end gap-2 mb-1">
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                openAddExpenseModal();
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-slate-800"
            >
              <Receipt className="w-4 h-4 text-blue-600" />
              Add Expense
            </button>
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                setImportModalOpen(true);
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-slate-800"
            >
              <Upload className="w-4 h-4 text-sky-600" />
              Import SMS / CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                setSplitModalOpen(true);
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-slate-800"
            >
              <Users className="w-4 h-4 text-violet-600" />
              Split a Bill
            </button>
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                openAddModal();
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-slate-800"
            >
              <CreditCard className="w-4 h-4 text-indigo-600" />
              Add Subscription
            </button>
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                setAffordModalOpen(true);
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-slate-800"
            >
              <ShoppingBag className="w-4 h-4 text-emerald-600" />
              Check Affordability
            </button>
            <button
              type="button"
              onClick={() => {
                setFabOpen(false);
                setActiveTab('exp-budget');
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-slate-800"
            >
              <PiggyBank className="w-4 h-4 text-amber-600" />
              Set Budget
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setFabOpen((v) => !v)}
          aria-label="Quick actions"
          className="w-12 h-12 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white shadow-xl flex items-center justify-center transition-transform"
        >
          {fabOpen ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
        </button>
      </div>

      {/* Modals & Toasts */}
      {subModalOpen && (
        <SubscriptionModal
          open={subModalOpen}
          editing={editingSub}
          initialDate={modalInitialDate}
          profile={effectiveProfile}
          saving={savingSub}
          onClose={() => {
            setSubModalOpen(false);
            setEditingSub(null);
          }}
          onSubmit={handleSaveSubscription}
        />
      )}

      <ExpenseModal
        open={expModalOpen}
        editing={editingExp}
        timezone={effectiveProfile.timezone}
        budget={budgetConfig}
        summary={expenseSummary}
        customCategories={customExpCategories}
        saving={savingExp}
        initialDraft={expInitialDraft}
        onClose={() => {
          setExpModalOpen(false);
          setEditingExp(null);
          setExpInitialDraft(null);
        }}
        onSubmit={handleSaveExpense}
        onCreateCategory={handleCreateCustomCategory}
      />

      <AffordabilityModal
        open={affordModalOpen}
        onClose={() => setAffordModalOpen(false)}
        onAddAsExpense={(draft) => openAddExpenseModal(draft)}
      />

      <ImportExpensesModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        existingExpenses={expensesList}
        timezone={effectiveProfile.timezone}
        onImported={async () => {
          await refreshLight();
          playSound('coinDrop');
        }}
        onNotify={pushToast}
      />

      <BillSplitModal
        open={splitModalOpen}
        onClose={() => setSplitModalOpen(false)}
        onCreateSplit={handleCreateSplit}
        saving={savingSplit}
        timezone={effectiveProfile.timezone}
      />

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        loading={confirmLoading}
        onConfirm={() => void executeConfirm()}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false, action: null }))}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <UndoSnackbar
        label={undoItem ? `Deleted "${undoItem.title}"` : null}
        onUndo={() => void handleUndoDeleteExpense()}
        onDismiss={() => setUndoItem(null)}
      />
      <OfflineIndicator />
      <BoltaWalletOverlay />
      <CommandPaletteModal
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={[
          { id: 'act-add-exp', label: 'Add New Expense', group: 'Quick Action', shortcut: 'E', onSelect: () => openAddExpenseModal() },
          { id: 'act-import-exp', label: 'Import UPI SMS / Bank CSV', group: 'Quick Action', onSelect: () => setImportModalOpen(true) },
          { id: 'act-new-split', label: 'Split a Bill & Track Balance', group: 'Quick Action', onSelect: () => setSplitModalOpen(true) },
          { id: 'act-add-sub', label: 'Add New Subscription', group: 'Quick Action', shortcut: 'S', onSelect: () => openAddModal() },
          { id: 'act-afford', label: 'Can I Afford It?', group: 'Quick Action', onSelect: () => setAffordModalOpen(true) },
          { id: 'act-privacy', label: privacyBlur ? 'Disable Privacy Blur' : 'Enable Privacy Blur', group: 'Quick Action', shortcut: 'P', onSelect: () => setPrivacyBlur((v) => !v) },
          { id: 'act-shortcuts', label: 'Keyboard Shortcuts', group: 'Help', shortcut: '?', onSelect: () => setShortcutsOpen(true) },
          ...EXPENSE_SIDEBAR_ITEMS.map((item) => ({
            id: `nav-${item.id}`,
            label: item.label,
            group: 'Expense Tracker',
            onSelect: () => setActiveTab(item.id),
          })),
          ...SIDEBAR_ITEMS.map((item) => ({
            id: `nav-${item.id}`,
            label: item.label,
            group: 'Subscription Tracker',
            onSelect: () => setActiveTab(item.id),
          })),
          ...(isOwnerAdmin
            ? [
                {
                  id: 'nav-admin-console',
                  label: 'Owner Admin Console',
                  group: 'Admin',
                  onSelect: () => setActiveTab('admin'),
                },
              ]
            : []),
        ]}
      />
      <ShortcutsCheatSheetModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-8 w-64 rounded-lg bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-48 rounded-lg bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 h-72 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="lg:col-span-5 h-72 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    </div>
  );
}
