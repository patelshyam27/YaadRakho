import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileJson,
  FileSpreadsheet,
  Filter,
  History,
  Info,
  Megaphone,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
  UserCheck,
  Users,
  Wallet,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { OWNER_ADMIN_EMAIL } from '../shared/admin.ts';
import { formatCurrencyFromPaise } from '../shared/calculations.ts';
import { SUPPORTED_TIMEZONES } from '../shared/types.ts';
import { ConfirmDialog } from '../components/ToastAndDialog.tsx';

type AdminSubTab = 'overview' | 'users' | 'ledgers' | 'telegram' | 'logs' | 'maintenance';

interface AdminOverviewResponse {
  kpis: {
    usersCount: number;
    users7dCount: number;
    users30dCount: number;
    telegramConnectedCount: number;
    telegramConnectionsTableCount: number;
    budgetsConfiguredCount: number;
    expensesCount: number;
    expensesTotalPaise: number;
    expensesDemoCount: number;
    recurringCount: number;
    recurringActiveCount: number;
    subscriptionsCount: number;
    activeSubscriptionsCount: number;
    pausedSubscriptionsCount: number;
    monthlySubBurnPaise: number;
    yearlySubVolumePaise: number;
    remindersPendingCount: number;
    remindersSentCount: number;
    remindersFailedCount: number;
    notifSentCount: number;
    notifFailedCount: number;
    expAlertSentCount: number;
    expAlertFailedCount: number;
    paymentsCount: number;
    paymentsTotalPaise: number;
  };
  dailyTrend: Array<{
    date: string;
    newUsers: number;
    expensesCount: number;
    expensesTotalPaise: number;
  }>;
  topExpenseCategories: Array<{ category: string; count: number; totalPaise: number }>;
  topSubscriptionCategories: Array<{ category: string; count: number; monthlyPaise: number }>;
  tableRowCounts: Record<string, number>;
  system: {
    nodeVersion: string;
    runtime: string;
    uptimeSeconds: number;
    memoryRssMb: number;
    memoryHeapUsedMb: number;
    dbLatencyMs: number;
    telegram: {
      isConfigured: boolean;
      botUsername: string | null;
      mode: string;
      pollingActive: boolean;
      lastPollingAt: string | null;
      lastPollingError: string | null;
      commandsRegistered: boolean;
      webhookUrl: string | null;
      webhookPendingUpdates: number;
      webhookLastError: string | null;
    };
  };
}

interface AdminUserRow {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  photoUrl: string | null;
  isOwner: boolean;
  preferredCurrency: string;
  timezone: string;
  telegramConnected: boolean;
  telegramNotificationsEnabled: boolean;
  telegramUsername: string | null;
  telegramChatId: string | null;
  telegramConnectedAt: string | null;
  monthlyBudgetPaise: number;
  monthlyIncomePaise: number | null;
  expensesCount: number;
  totalSpentPaise: number;
  subscriptionsCount: number;
  activeSubscriptionsCount: number;
  monthlySubBurnPaise: number;
  recurringCount: number;
  alertsCount: number;
  hasDemoData: boolean;
  createdAt: string;
  updatedAt: string;
}

interface AdminUserDetailResponse {
  user: AdminUserRow;
  telegramConnection: {
    telegramChatId: string;
    telegramUsername: string | null;
    telegramFirstName: string | null;
    connectionStatus: string;
    connectedAt: string;
  } | null;
  budget: {
    monthlyBudgetPaise: number;
    monthlyIncomePaise: number | null;
    pocketMoneyPaise: number | null;
    savingsGoalPaise: number | null;
    dailySpendingLimitPaise: number | null;
    budgetResetDay: number;
    largeExpenseThresholdPaise: number;
  } | null;
  categoryBudgets: Array<{ id: number; category: string; amountPaise: number }>;
  subscriptions: Array<{
    id: number;
    subscriptionName: string;
    amountPaise: number;
    billingCycle: string;
    category: string;
    nextRenewalDate: string;
    status: string;
    isDemo: boolean;
  }>;
  expenses: Array<{
    id: number;
    title: string;
    amountPaise: number;
    category: string;
    paymentMethod: string;
    expenseDate: string;
    source: string;
    isDemo: boolean;
  }>;
  recurringExpenses: Array<{
    id: number;
    title: string;
    amountPaise: number;
    frequency: string;
    nextDueDate: string;
    status: string;
  }>;
  notificationHistory: Array<{
    id: number;
    subscriptionName: string | null;
    notificationType: string;
    deliveryStatus: string;
    sentAt: string;
    message: string;
  }>;
  expenseAlertHistory: Array<{
    id: number;
    alertType: string;
    category: string | null;
    deliveryStatus: string;
    sentAt: string;
    message: string;
  }>;
  paymentHistory: Array<{
    id: number;
    subscriptionName: string;
    amountPaise: number;
    paymentDate: string;
    paymentStatus: string;
  }>;
}

interface AdminLedgersResponse {
  expenses: Array<{
    id: number;
    userId: number;
    userEmail: string;
    userName: string;
    title: string;
    amountPaise: number;
    category: string;
    paymentMethod: string;
    expenseDate: string;
    expenseTime: string;
    source: string;
    isDemo: boolean;
  }>;
  subscriptions: Array<{
    id: number;
    userId: number;
    userEmail: string;
    userName: string;
    subscriptionName: string;
    amountPaise: number;
    billingCycle: string;
    category: string;
    nextRenewalDate: string;
    status: string;
    isDemo: boolean;
  }>;
  payments: Array<{
    id: number;
    userId: number;
    userEmail: string;
    userName: string;
    subscriptionName: string;
    amountPaise: number;
    paymentDate: string;
    previousRenewalDate: string;
    nextRenewalDate: string;
    paymentStatus: string;
    createdAt: string;
  }>;
}

interface AdminLogsResponse {
  reminders: Array<{
    id: number;
    userId: number;
    userEmail: string;
    subscriptionName: string;
    reminderType: string;
    scheduledDateTime: string;
    renewalDate: string;
    label: string | null;
    status: string;
    retryCount: number;
    errorMessage: string | null;
    isDemo: boolean;
  }>;
  notificationHistory: Array<{
    id: number;
    userId: number;
    userEmail: string;
    subscriptionName: string | null;
    notificationType: string;
    message: string;
    deliveryStatus: string;
    errorMessage: string | null;
    sentAt: string;
    isDemo: boolean;
  }>;
  expenseAlertHistory: Array<{
    id: number;
    userId: number;
    userEmail: string;
    alertType: string;
    category: string | null;
    threshold: number | null;
    message: string;
    deliveryStatus: string;
    errorMessage: string | null;
    sentAt: string;
    isDemo: boolean;
  }>;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatUptime(sec: number): string {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${rem}s`;
  return `${rem}s`;
}

export function AdminView({
  ownerEmail,
  darkMode,
  onNotify,
  onRefreshApp,
}: {
  ownerEmail: string;
  darkMode: boolean;
  onNotify: (title: string, type?: 'success' | 'error' | 'info', description?: string) => void;
  onRefreshApp: () => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<AdminSubTab>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [ledgers, setLedgers] = useState<AdminLedgersResponse | null>(null);
  const [logs, setLogs] = useState<AdminLogsResponse | null>(null);

  // Filters & search
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'telegram' | 'budget' | 'demo' | 'paused_tg'>('all');
  const [ledgerKind, setLedgerKind] = useState<'expenses' | 'subscriptions' | 'payments'>('expenses');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerDemoFilter, setLedgerDemoFilter] = useState<'all' | 'real' | 'demo'>('all');
  const [logKind, setLogKind] = useState<'reminders' | 'notifications' | 'alerts'>('reminders');
  const [logStatusFilter, setLogStatusFilter] = useState<'all' | 'sent' | 'failed' | 'pending' | 'cancelled'>('all');

  // Inspector Drawer / Modal
  const [inspectingUserId, setInspectingUserId] = useState<number | null>(null);
  const [inspectDetail, setInspectDetail] = useState<AdminUserDetailResponse | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [dmText, setDmText] = useState('');
  const [sendingDm, setSendingDm] = useState(false);
  const [editTimezone, setEditTimezone] = useState('Asia/Kolkata');
  const [editFullName, setEditFullName] = useState('');
  const [savingUserEdit, setSavingUserEdit] = useState(false);

  // Broadcast & Bot actions
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastTarget, setBroadcastTarget] = useState<'enabled_only' | 'all'>('enabled_only');
  const [broadcasting, setBroadcasting] = useState(false);
  const [lastBroadcastResult, setLastBroadcastResult] = useState<{
    totalTargeted: number;
    sent: number;
    failed: number;
    errors: string[];
  } | null>(null);
  const [runningBotAction, setRunningBotAction] = useState<string | null>(null);
  const [runningCleanup, setRunningCleanup] = useState<string | null>(null);
  const [downloadingExport, setDownloadingExport] = useState<string | null>(null);

  // Confirm Dialog
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    action: (() => Promise<void>) | null;
  }>({ open: false, title: '', description: '', confirmLabel: 'Confirm', action: null });
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadAdminData = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const [ovRes, usrRes, ledRes, logRes] = await Promise.all([
        authFetch('/api/admin/overview'),
        authFetch('/api/admin/users'),
        authFetch('/api/admin/ledgers'),
        authFetch('/api/admin/logs'),
      ]);

      if (!ovRes.ok) {
        const err = (await ovRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || `Admin authorization failed (${ovRes.status}).`);
      }

      const [ovJson, usrJson, ledJson, logJson] = await Promise.all([
        ovRes.json() as Promise<AdminOverviewResponse>,
        usrRes.ok ? (usrRes.json() as Promise<{ users: AdminUserRow[] }>) : Promise.resolve({ users: [] }),
        ledRes.ok ? (ledRes.json() as Promise<AdminLedgersResponse>) : Promise.resolve(null),
        logRes.ok ? (logRes.json() as Promise<AdminLogsResponse>) : Promise.resolve(null),
      ]);

      setOverview(ovJson);
      setUsers(usrJson.users ?? []);
      if (ledJson) setLedgers(ledJson);
      if (logJson) setLogs(logJson);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin console.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminData(false);
  }, [loadAdminData]);

  const openInspector = async (userId: number) => {
    setInspectingUserId(userId);
    setInspectLoading(true);
    setInspectDetail(null);
    setDmText('');
    try {
      const res = await authFetch(`/api/admin/users/${userId}`);
      const data = (await res.json()) as AdminUserDetailResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to inspect user.');
      setInspectDetail(data);
      setEditTimezone(data.user.timezone || 'Asia/Kolkata');
      setEditFullName(data.user.fullName || '');
    } catch (err) {
      onNotify('Inspection failed', 'error', err instanceof Error ? err.message : undefined);
      setInspectingUserId(null);
    } finally {
      setInspectLoading(false);
    }
  };

  const handleSaveUserMeta = async () => {
    if (!inspectDetail) return;
    setSavingUserEdit(true);
    try {
      const res = await authFetch(`/api/admin/users/${inspectDetail.user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: editFullName.trim(),
          timezone: editTimezone,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Could not update user.');
      onNotify('User profile updated', 'success');
      await Promise.all([loadAdminData(true), openInspector(inspectDetail.user.id)]);
    } catch (err) {
      onNotify('Update failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingUserEdit(false);
    }
  };

  const handleToggleUserTgAlerts = async (userRow: AdminUserRow) => {
    try {
      const res = await authFetch(`/api/admin/users/${userRow.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          telegramNotificationsEnabled: !userRow.telegramNotificationsEnabled,
        }),
      });
      if (!res.ok) throw new Error('Failed to toggle Telegram alerts.');
      onNotify(
        !userRow.telegramNotificationsEnabled ? 'Telegram alerts enabled' : 'Telegram alerts paused',
        'info',
        userRow.email,
      );
      await loadAdminData(true);
      if (inspectDetail?.user.id === userRow.id) {
        await openInspector(userRow.id);
      }
    } catch (err) {
      onNotify('Toggle failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleSendUserDm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectDetail || !dmText.trim()) return;
    setSendingDm(true);
    try {
      const res = await authFetch(`/api/admin/users/${inspectDetail.user.id}/telegram-dm`, {
        method: 'POST',
        body: JSON.stringify({ message: dmText.trim() }),
      });
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(d.error || 'Could not send Telegram DM.');
      setDmText('');
      onNotify('Direct message delivered', 'success', `Sent to ${inspectDetail.user.email}`);
      await Promise.all([loadAdminData(true), openInspector(inspectDetail.user.id)]);
    } catch (err) {
      onNotify('Telegram DM failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSendingDm(false);
    }
  };

  const handleDisconnectUserTg = (userId: number, email: string) => {
    setConfirmState({
      open: true,
      title: `Disconnect Telegram for ${email}?`,
      description: 'This unlinks their Telegram chat ID so alerts stop until they reconnect.',
      confirmLabel: 'Disconnect',
      action: async () => {
        const res = await authFetch(`/api/admin/users/${userId}/disconnect-telegram`, { method: 'POST' });
        if (!res.ok) throw new Error('Failed to disconnect Telegram.');
        onNotify('Telegram disconnected', 'info', email);
        await loadAdminData(true);
        if (inspectingUserId === userId) await openInspector(userId);
      },
    });
  };

  const handleClearUserDemo = (userId: number, email: string) => {
    setConfirmState({
      open: true,
      title: `Clear demo records for ${email}?`,
      description: 'Removes sample expenses, subscriptions, recurring bills, and demo alert logs for this user.',
      confirmLabel: 'Clear Demo',
      action: async () => {
        const res = await authFetch(`/api/admin/users/${userId}/clear-demo`, { method: 'POST' });
        if (!res.ok) throw new Error('Failed to clear user demo data.');
        onNotify('User demo data cleared', 'success', email);
        await Promise.all([loadAdminData(true), onRefreshApp()]);
        if (inspectingUserId === userId) await openInspector(userId);
      },
    });
  };

  const handleDeleteUser = (userRow: AdminUserRow) => {
    setConfirmState({
      open: true,
      title: `Delete account ${userRow.email}?`,
      description:
        'Permanently deletes this user and all their expenses, subscriptions, budgets, reminders, and Telegram links.',
      confirmLabel: 'Delete Permanently',
      action: async () => {
        const res = await authFetch(`/api/admin/users/${userRow.id}`, { method: 'DELETE' });
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(d.error || 'Failed to delete user.');
        onNotify('Account deleted', 'info', userRow.email);
        if (inspectingUserId === userRow.id) setInspectingUserId(null);
        await loadAdminData(true);
      },
    });
  };

  const handleDeleteExpenseRow = (id: number, title: string) => {
    setConfirmState({
      open: true,
      title: `Remove expense "${title}"?`,
      description: 'Deletes this expense record permanently from PostgreSQL.',
      confirmLabel: 'Delete Expense',
      action: async () => {
        const res = await authFetch(`/api/admin/expenses/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed to delete expense.');
        onNotify('Expense deleted', 'info', title);
        await Promise.all([loadAdminData(true), onRefreshApp()]);
      },
    });
  };

  const handleDeleteSubRow = (id: number, name: string) => {
    setConfirmState({
      open: true,
      title: `Remove subscription "${name}"?`,
      description: 'Deletes this subscription and cancels its scheduled reminders.',
      confirmLabel: 'Delete Plan',
      action: async () => {
        const res = await authFetch(`/api/admin/subscriptions/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed to delete subscription.');
        onNotify('Subscription deleted', 'info', name);
        await Promise.all([loadAdminData(true), onRefreshApp()]);
      },
    });
  };

  const handleReminderAction = async (id: number, op: 'cancel' | 'retry') => {
    try {
      const res = await authFetch(`/api/admin/reminders/${id}/${op}`, { method: 'POST' });
      if (!res.ok) throw new Error(`Failed to ${op} reminder.`);
      onNotify(op === 'retry' ? 'Reminder requeued' : 'Reminder cancelled', 'success');
      await loadAdminData(true);
    } catch (err) {
      onNotify('Reminder update failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastMessage.trim()) return;
    setBroadcasting(true);
    setLastBroadcastResult(null);
    try {
      const res = await authFetch('/api/admin/telegram/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          message: broadcastMessage.trim(),
          target: broadcastTarget,
        }),
      });
      const d = (await res.json()) as {
        error?: string;
        totalTargeted?: number;
        sent?: number;
        failed?: number;
        errors?: string[];
      };
      if (!res.ok) throw new Error(d.error || 'Broadcast failed.');
      setLastBroadcastResult({
        totalTargeted: d.totalTargeted ?? 0,
        sent: d.sent ?? 0,
        failed: d.failed ?? 0,
        errors: d.errors ?? [],
      });
      setBroadcastMessage('');
      onNotify('Broadcast finished', 'success', `Delivered ${d.sent ?? 0} of ${d.totalTargeted ?? 0} messages.`);
      await loadAdminData(true);
    } catch (err) {
      onNotify('Broadcast error', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBroadcasting(false);
    }
  };

  const handleTelegramBotAction = async (
    action: 'webhook' | 'polling' | 'poll_now' | 'register_commands' | 'run_scheduler',
    label: string,
  ) => {
    setRunningBotAction(action);
    try {
      const res = await authFetch('/api/admin/telegram/action', {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        error?: string;
        processed?: number;
        reminderStats?: { sent?: number; failed?: number };
      };
      if (!res.ok) throw new Error(d.error || `${label} failed.`);
      let desc: string | undefined;
      if (typeof d.processed === 'number') desc = `Processed ${d.processed} Telegram updates.`;
      if (d.reminderStats) {
        desc = `Scheduler ran: ${d.reminderStats.sent ?? 0} reminders sent, ${d.reminderStats.failed ?? 0} failed.`;
      }
      onNotify(`${label} completed`, 'success', desc);
      await loadAdminData(true);
    } catch (err) {
      onNotify(`${label} failed`, 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setRunningBotAction(null);
    }
  };

  const handleCleanupTask = (
    task: 'expired_tokens' | 'old_updates' | 'failed_reminders' | 'all_demo_data',
    title: string,
    description: string,
  ) => {
    setConfirmState({
      open: true,
      title,
      description,
      confirmLabel: 'Run Cleanup',
      action: async () => {
        setRunningCleanup(task);
        try {
          const res = await authFetch('/api/admin/maintenance/cleanup', {
            method: 'POST',
            body: JSON.stringify({ task }),
          });
          const d = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
          if (!res.ok) throw new Error(d.error || 'Cleanup failed.');
          onNotify('Cleanup completed', 'success', d.detail);
          await Promise.all([loadAdminData(true), onRefreshApp()]);
        } finally {
          setRunningCleanup(null);
        }
      },
    });
  };

  const handleDownloadExport = async (endpoint: string, filename: string, key: string) => {
    setDownloadingExport(key);
    try {
      const res = await authFetch(endpoint);
      if (!res.ok) throw new Error('Export failed.');
      const text = await res.text();
      const mime = filename.endsWith('.json')
        ? 'application/json;charset=utf-8;'
        : 'text/csv;charset=utf-8;';
      const blob = new Blob([text], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify('Download started', 'success', filename);
    } catch (err) {
      onNotify('Export failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDownloadingExport(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'telegram' && !u.telegramConnected) return false;
      if (userFilter === 'budget' && u.monthlyBudgetPaise <= 0) return false;
      if (userFilter === 'demo' && !u.hasDemoData) return false;
      if (userFilter === 'paused_tg' && u.telegramNotificationsEnabled) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.telegramUsername && u.telegramUsername.toLowerCase().includes(q)) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userFilter]);

  const filteredLedgers = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!ledgers) return { expenses: [], subscriptions: [], payments: [] };

    const expensesFiltered = ledgers.expenses.filter((e) => {
      if (ledgerDemoFilter === 'real' && e.isDemo) return false;
      if (ledgerDemoFilter === 'demo' && !e.isDemo) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.userEmail.toLowerCase().includes(q) ||
        e.userName.toLowerCase().includes(q)
      );
    });

    const subsFiltered = ledgers.subscriptions.filter((s) => {
      if (ledgerDemoFilter === 'real' && s.isDemo) return false;
      if (ledgerDemoFilter === 'demo' && !s.isDemo) return false;
      if (!q) return true;
      return (
        s.subscriptionName.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.userEmail.toLowerCase().includes(q) ||
        s.userName.toLowerCase().includes(q)
      );
    });

    const paysFiltered = ledgers.payments.filter((p) => {
      if (!q) return true;
      return (
        p.subscriptionName.toLowerCase().includes(q) ||
        p.userEmail.toLowerCase().includes(q) ||
        p.userName.toLowerCase().includes(q)
      );
    });

    return { expenses: expensesFiltered, subscriptions: subsFiltered, payments: paysFiltered };
  }, [ledgers, ledgerSearch, ledgerDemoFilter]);

  const filteredLogs = useMemo(() => {
    if (!logs) return { reminders: [], notifications: [], alerts: [] };
    const statusMatch = (s: string) => logStatusFilter === 'all' || s === logStatusFilter;
    return {
      reminders: logs.reminders.filter((r) => statusMatch(r.status)),
      notifications: logs.notificationHistory.filter((n) => statusMatch(n.deliveryStatus)),
      alerts: logs.expenseAlertHistory.filter((a) => statusMatch(a.deliveryStatus)),
    };
  }, [logs, logStatusFilter]);

  const chartTrendData = useMemo(() => {
    if (!overview) return [];
    return overview.dailyTrend.map((d) => ({
      ...d,
      label: d.date.slice(5),
      spentInr: Math.round(d.expensesTotalPaise / 100),
    }));
  }, [overview]);

  if (loading && !overview) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-6 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-red-600 mx-auto" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Admin Console Unavailable</h2>
        <p className="text-xs text-red-700 dark:text-red-300 max-w-md mx-auto">{error}</p>
        <button
          type="button"
          onClick={() => void loadAdminData(false)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry Connection
        </button>
      </div>
    );
  }

  const kpis = overview?.kpis;
  const sys = overview?.system;

  return (
    <div className="space-y-6">
      {/* Owner Header Banner */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-blue-600/20 text-white dark:text-blue-300 text-[11px] font-bold tracking-wide">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            OWNER ADMIN CONSOLE · EXCLUSIVE ACCESS
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            YaadRakho Platform Control Center
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Authenticated strictly as <span className="font-semibold text-slate-800 dark:text-slate-200">{ownerEmail || OWNER_ADMIN_EMAIL}</span> · Live PostgreSQL, Telegram Bot, Users, Ledgers &amp; Maintenance
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadAdminData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Syncing...' : 'Refresh All'}
          </button>
          <button
            type="button"
            onClick={() => void handleTelegramBotAction('run_scheduler', 'Scheduler Tick')}
            disabled={runningBotAction !== null}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors shadow-xs"
          >
            <Play className="w-3.5 h-3.5" />
            {runningBotAction === 'run_scheduler' ? 'Running...' : 'Run Scheduler Now'}
          </button>
          <button
            type="button"
            onClick={() =>
              void handleDownloadExport(
                '/api/admin/export/backup-json',
                `yaadrakho-backup-${new Date().toISOString().slice(0, 10)}.json`,
                'json',
              )
            }
            disabled={downloadingExport !== null}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-semibold border border-slate-800 dark:border-slate-700 transition-colors"
          >
            <FileJson className="w-3.5 h-3.5 text-emerald-400" />
            {downloadingExport === 'json' ? 'Exporting...' : 'Full Backup JSON'}
          </button>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'overview', label: 'Overview & Health', icon: Activity },
            { id: 'users', label: `Users (${users.length})`, icon: Users },
            { id: 'ledgers', label: 'Global Ledgers', icon: Wallet },
            { id: 'telegram', label: 'Telegram & Broadcast', icon: Bot },
            { id: 'logs', label: 'Reminders & Logs', icon: History },
            { id: 'maintenance', label: 'DB & Maintenance', icon: Wrench },
          ] as Array<{ id: AdminSubTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors ${
                active
                  ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ============================================================
          TAB 1: OVERVIEW & HEALTH
          ============================================================ */}
      {subTab === 'overview' && kpis && sys && (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              icon={Users}
              label="Total Registered Users"
              value={String(kpis.usersCount)}
              sub={`+${kpis.users7dCount} in 7d · +${kpis.users30dCount} in 30d`}
              tint="blue"
            />
            <KpiCard
              icon={Send}
              label="Telegram Connected"
              value={`${kpis.telegramConnectedCount} / ${kpis.usersCount}`}
              sub={`${kpis.budgetsConfiguredCount} budgets configured`}
              tint="sky"
            />
            <KpiCard
              icon={Wallet}
              label="Total Expenses Tracked"
              value={formatCurrencyFromPaise(kpis.expensesTotalPaise, 'INR')}
              sub={`${kpis.expensesCount} entries (${kpis.expensesDemoCount} demo)`}
              tint="emerald"
            />
            <KpiCard
              icon={CreditCard}
              label="Active Monthly Sub Burn"
              value={formatCurrencyFromPaise(kpis.monthlySubBurnPaise, 'INR')}
              sub={`${kpis.activeSubscriptionsCount} active · ${kpis.pausedSubscriptionsCount} paused`}
              tint="indigo"
            />
            <KpiCard
              icon={Bell}
              label="Reminder Queue"
              value={`${kpis.remindersPendingCount} pending`}
              sub={`${kpis.remindersSentCount} sent · ${kpis.remindersFailedCount} failed`}
              tint="amber"
            />
            <KpiCard
              icon={CheckCircle2}
              label="Alert Deliveries"
              value={`${kpis.notifSentCount + kpis.expAlertSentCount} sent`}
              sub={`${kpis.notifFailedCount + kpis.expAlertFailedCount} failed across TG`}
              tint="teal"
            />
            <KpiCard
              icon={Sparkles}
              label="Recorded Renewals"
              value={formatCurrencyFromPaise(kpis.paymentsTotalPaise, 'INR')}
              sub={`${kpis.paymentsCount} payments · ${kpis.recurringActiveCount} active bills`}
              tint="violet"
            />
            <KpiCard
              icon={Server}
              label="Database Latency"
              value={`${sys.dbLatencyMs} ms`}
              sub={`${sys.runtime} · RAM ${sys.memoryRssMb} MB`}
              tint="slate"
            />
          </div>

          {/* 14-Day Activity Chart + System Health Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    14-Day Platform Expense Activity (INR)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Daily expense volume &amp; entry count across all users (IST)
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                  {kpis.expensesCount} total logs
                </span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartTrendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="adminSpendGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563EB" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={darkMode ? '#1E293B' : '#E2E8F0'}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: darkMode ? '#94A3B8' : '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: darkMode ? '#94A3B8' : '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `₹${v}`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
                        borderColor: darkMode ? '#1E293B' : '#E2E8F0',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(value: unknown) => [`₹${Number(value).toLocaleString('en-IN')}`, 'Spent']}
                    />
                    <Area
                      type="monotone"
                      dataKey="spentInr"
                      stroke="#2563EB"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#adminSpendGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* System & Telegram Runtime Card */}
            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Bot className="w-4 h-4 text-blue-600" />
                  Runtime &amp; Bot Health
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                    sys.telegram.isConfigured
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                  }`}
                >
                  {sys.telegram.isConfigured ? sys.telegram.mode : 'Unconfigured'}
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <HealthRow label="Bot Handle" value={sys.telegram.botUsername ? `@${sys.telegram.botUsername}` : '—'} />
                <HealthRow label="Runtime" value={`${sys.runtime} (${sys.nodeVersion})`} />
                <HealthRow label="Process Uptime" value={formatUptime(sys.uptimeSeconds)} />
                <HealthRow label="Memory (RSS / Heap)" value={`${sys.memoryRssMb} MB / ${sys.memoryHeapUsedMb} MB`} />
                <HealthRow label="DB Query Latency" value={`${sys.dbLatencyMs} ms`} />
                <HealthRow label="Commands Menu" value={sys.telegram.commandsRegistered ? 'Registered' : 'Pending'} />
                <HealthRow label="Pending TG Updates" value={String(sys.telegram.webhookPendingUpdates)} />
              </div>

              {sys.telegram.webhookUrl && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3 text-[11px] space-y-1">
                  <p className="font-semibold text-slate-600 dark:text-slate-300">Active Webhook URL</p>
                  <p className="font-mono text-slate-500 dark:text-slate-400 break-all">
                    {sys.telegram.webhookUrl}
                  </p>
                </div>
              )}

              {(sys.telegram.webhookLastError || sys.telegram.lastPollingError) && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-3 text-[11px] text-amber-800 dark:text-amber-300">
                  {sys.telegram.webhookLastError || sys.telegram.lastPollingError}
                </div>
              )}
            </div>
          </div>

          {/* Top Categories Across Platform */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                Top Expense Categories (Platform-Wide)
              </h3>
              {overview.topExpenseCategories.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">No expenses recorded yet.</p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={overview.topExpenseCategories.map((c) => ({
                        name: c.category,
                        inr: Math.round(c.totalPaise / 100),
                      }))}
                      layout="vertical"
                      margin={{ top: 0, right: 16, left: 16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={darkMode ? '#1E293B' : '#E2E8F0'} horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: darkMode ? '#94A3B8' : '#64748B' }} tickFormatter={(v) => `₹${v}`} />
                      <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 11, fill: darkMode ? '#CBD5E1' : '#334155' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
                          borderColor: darkMode ? '#1E293B' : '#E2E8F0',
                          borderRadius: '12px',
                          fontSize: '12px',
                        }}
                        formatter={(v: unknown) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Total']}
                      />
                      <Bar dataKey="inr" fill="#2563EB" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
                Top Active Subscription Categories (Monthly Burn)
              </h3>
              {overview.topSubscriptionCategories.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">No active subscriptions yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {overview.topSubscriptionCategories.map((c) => {
                    const max = Math.max(1, overview.topSubscriptionCategories[0]?.monthlyPaise ?? 1);
                    const pct = Math.round((c.monthlyPaise / max) * 100);
                    return (
                      <div key={c.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {c.category} <span className="text-slate-400 font-normal">({c.count})</span>
                          </span>
                          <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatCurrencyFromPaise(c.monthlyPaise, 'INR')}/mo
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full rounded-full bg-indigo-600" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          TAB 2: USERS DIRECTORY & DEEP INSPECTOR
          ============================================================ */}
      {subTab === 'users' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by name, email, @telegram or UID..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Users' },
                  { id: 'telegram', label: 'Telegram Linked' },
                  { id: 'budget', label: 'Has Budget' },
                  { id: 'demo', label: 'Has Demo Data' },
                  { id: 'paused_tg', label: 'TG Paused' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setUserFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    userFilter === f.id
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  void handleDownloadExport('/api/admin/export/csv?type=users', 'yaadrakho-admin-users.csv', 'users-csv')
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[11px] font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Users CSV
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-bold">User</th>
                    <th className="px-4 py-3 font-bold">Telegram</th>
                    <th className="px-4 py-3 font-bold">Budget</th>
                    <th className="px-4 py-3 font-bold">Expenses</th>
                    <th className="px-4 py-3 font-bold">Subscriptions</th>
                    <th className="px-4 py-3 font-bold">Joined</th>
                    <th className="px-4 py-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        No users match your current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            {u.photoUrl ? (
                              <img
                                src={u.photoUrl}
                                alt={u.fullName}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center font-bold text-slate-700 dark:text-slate-200 shrink-0">
                                {u.fullName.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-slate-900 dark:text-white truncate max-w-[160px]">
                                  {u.fullName}
                                </span>
                                {u.isOwner && (
                                  <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-extrabold uppercase">
                                    OWNER
                                  </span>
                                )}
                                {u.hasDemoData && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[9px] font-bold">
                                    DEMO
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 truncate max-w-[200px]">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {u.telegramConnected ? (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {u.telegramUsername ? `@${u.telegramUsername}` : 'Linked'}
                              </span>
                              <p className="text-[10px] text-slate-400">
                                Alerts: {u.telegramNotificationsEnabled ? 'ON' : 'Paused'}
                              </p>
                            </div>
                          ) : (
                            <span className="text-slate-400">Not linked</span>
                          )}
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          {u.monthlyBudgetPaise > 0 ? (
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {formatCurrencyFromPaise(u.monthlyBudgetPaise, 'INR')}
                            </span>
                          ) : (
                            <span className="text-slate-400">Not set</span>
                          )}
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatCurrencyFromPaise(u.totalSpentPaise, 'INR')}
                          </span>
                          <p className="text-[10px] text-slate-400">{u.expensesCount} logs</p>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatCurrencyFromPaise(u.monthlySubBurnPaise, 'INR')}/mo
                          </span>
                          <p className="text-[10px] text-slate-400">
                            {u.activeSubscriptionsCount}/{u.subscriptionsCount} active
                          </p>
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(u.createdAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void openInspector(u.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold hover:bg-blue-100"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Inspect
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleUserTgAlerts(u)}
                              title={u.telegramNotificationsEnabled ? 'Pause TG alerts' : 'Resume TG alerts'}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {u.telegramNotificationsEnabled ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {!u.isOwner && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                title="Delete user account"
                                className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          TAB 3: GLOBAL LEDGERS & CSV EXPORTS
          ============================================================ */}
      {subTab === 'ledgers' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'expenses', label: `Expenses (${ledgers?.expenses.length ?? 0})` },
                  { id: 'subscriptions', label: `Subscriptions (${ledgers?.subscriptions.length ?? 0})` },
                  { id: 'payments', label: `Payments (${ledgers?.payments.length ?? 0})` },
                ] as const
              ).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setLedgerKind(k.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                    ledgerKind === k.id
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Filter by title, email, category..."
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs w-56"
                />
              </div>

              {ledgerKind !== 'payments' && (
                <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800 text-[11px]">
                  {(['all', 'real', 'demo'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setLedgerDemoFilter(f)}
                      className={`px-2.5 py-1 rounded-lg font-semibold capitalize ${
                        ledgerDemoFilter === f
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  void handleDownloadExport(
                    '/api/admin/export/csv?type=expenses',
                    'yaadrakho-admin-expenses.csv',
                    'exp-csv',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                Expenses CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleDownloadExport(
                    '/api/admin/export/csv?type=subscriptions',
                    'yaadrakho-admin-subscriptions.csv',
                    'sub-csv',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
                Subs CSV
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              {ledgerKind === 'expenses' && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Date</th>
                      <th className="px-4 py-3 font-bold">Title</th>
                      <th className="px-4 py-3 font-bold">User</th>
                      <th className="px-4 py-3 font-bold">Category</th>
                      <th className="px-4 py-3 font-bold">Source</th>
                      <th className="px-4 py-3 font-bold text-right">Amount</th>
                      <th className="px-4 py-3 font-bold text-right">Moderate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredLedgers.expenses.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                          No matching expenses found.
                        </td>
                      </tr>
                    ) : (
                      filteredLedgers.expenses.map((e) => (
                        <tr key={e.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-2.5 whitespace-nowrap text-slate-500 tabular-nums">
                            {e.expenseDate}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                            {e.title}
                            {e.isDemo && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[9px] font-bold">
                                DEMO
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-slate-500">{e.userEmail}</td>
                          <td className="px-4 py-2.5">{e.category}</td>
                          <td className="px-4 py-2.5 uppercase text-[10px] font-semibold text-slate-400">
                            {e.source}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatCurrencyFromPaise(e.amountPaise, 'INR')}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteExpenseRow(e.id, e.title)}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                              title="Delete expense"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {ledgerKind === 'subscriptions' && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Plan</th>
                      <th className="px-4 py-3 font-bold">User</th>
                      <th className="px-4 py-3 font-bold">Category</th>
                      <th className="px-4 py-3 font-bold">Next Renewal</th>
                      <th className="px-4 py-3 font-bold">Status</th>
                      <th className="px-4 py-3 font-bold text-right">Amount</th>
                      <th className="px-4 py-3 font-bold text-right">Moderate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredLedgers.subscriptions.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                          No matching subscriptions found.
                        </td>
                      </tr>
                    ) : (
                      filteredLedgers.subscriptions.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                            {s.subscriptionName}
                            {s.isDemo && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[9px] font-bold">
                                DEMO
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-slate-500">{s.userEmail}</td>
                          <td className="px-4 py-2.5">{s.category}</td>
                          <td className="px-4 py-2.5 tabular-nums">{s.nextRenewalDate}</td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                s.status === 'active'
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                              }`}
                            >
                              {s.status}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                            {formatCurrencyFromPaise(s.amountPaise, 'INR')}/{s.billingCycle === 'yearly' ? 'yr' : 'mo'}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteSubRow(s.id, s.subscriptionName)}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                              title="Delete subscription"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {ledgerKind === 'payments' && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Date</th>
                      <th className="px-4 py-3 font-bold">Subscription</th>
                      <th className="px-4 py-3 font-bold">User</th>
                      <th className="px-4 py-3 font-bold">Cycle Shift</th>
                      <th className="px-4 py-3 font-bold">Status</th>
                      <th className="px-4 py-3 font-bold text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredLedgers.payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                          No payment records found.
                        </td>
                      </tr>
                    ) : (
                      filteredLedgers.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-2.5 tabular-nums text-slate-500">{p.paymentDate}</td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                            {p.subscriptionName}
                          </td>
                          <td className="px-4 py-2.5 text-slate-500">{p.userEmail}</td>
                          <td className="px-4 py-2.5 text-[11px] text-slate-500 tabular-nums">
                            {p.previousRenewalDate} → {p.nextRenewalDate}
                          </td>
                          <td className="px-4 py-2.5 uppercase text-[10px] font-bold text-emerald-600">
                            {p.paymentStatus}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                            {formatCurrencyFromPaise(p.amountPaise, 'INR')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          TAB 4: TELEGRAM BOT CONTROLS & BROADCAST
          ============================================================ */}
      {subTab === 'telegram' && sys && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Broadcast Composer */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Megaphone className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Broadcast Announcement via Telegram Bot
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Send a real message from @{sys.telegram.botUsername || 'yaadrakho_web_bot'} to connected users
                </p>
              </div>
            </div>

            <form onSubmit={handleBroadcast} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBroadcastTarget('enabled_only')}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    broadcastTarget === 'enabled_only'
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Alerts Enabled Only</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Respects users who paused TG alerts</p>
                </button>
                <button
                  type="button"
                  onClick={() => setBroadcastTarget('all')}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    broadcastTarget === 'all'
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-white">All Connected Users</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    All {kpis?.telegramConnectedCount ?? 0} linked accounts
                  </p>
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Announcement Message
                </label>
                <textarea
                  rows={5}
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                  maxLength={2000}
                  placeholder="Write an announcement, feature update, or reminder notice..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-xs focus:border-blue-500 focus:outline-none"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                  <span>Prefixed automatically with: 📢 YaadRakho Announcement</span>
                  <span>{broadcastMessage.length}/2000</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={broadcasting || !broadcastMessage.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs"
              >
                <Send className="w-4 h-4" />
                {broadcasting ? 'Delivering Broadcast...' : 'Send Broadcast Now'}
              </button>
            </form>

            {lastBroadcastResult && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 text-xs space-y-1">
                <p className="font-bold text-emerald-800 dark:text-emerald-300">
                  Broadcast Summary: {lastBroadcastResult.sent}/{lastBroadcastResult.totalTargeted} delivered (
                  {lastBroadcastResult.failed} failed)
                </p>
                {lastBroadcastResult.errors.length > 0 && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    Errors: {lastBroadcastResult.errors.join(' · ')}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Bot Runtime Controls */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bot className="w-4 h-4 text-indigo-600" />
              Telegram Bot Operations
            </h2>

            <div className="grid grid-cols-1 gap-2.5">
              <BotActionButton
                label="Run Reminder & Report Scheduler"
                desc="Processes due subscription reminders & daily/weekly/monthly expense reports immediately"
                loading={runningBotAction === 'run_scheduler'}
                onClick={() => void handleTelegramBotAction('run_scheduler', 'Scheduler Tick')}
              />
              <BotActionButton
                label="Sync Incoming Bot Updates Now"
                desc="Pulls any pending /start or conversational messages from Telegram"
                loading={runningBotAction === 'poll_now'}
                onClick={() => void handleTelegramBotAction('poll_now', 'Sync Updates')}
              />
              <BotActionButton
                label="Activate HTTPS Webhook Mode"
                desc="Recommended for Vercel production instant push delivery"
                loading={runningBotAction === 'webhook'}
                onClick={() => void handleTelegramBotAction('webhook', 'Activate Webhook')}
              />
              <BotActionButton
                label="Switch to Polling Mode"
                desc="Deletes webhook and switches to local/dev long-polling"
                loading={runningBotAction === 'polling'}
                onClick={() => void handleTelegramBotAction('polling', 'Polling Mode')}
              />
              <BotActionButton
                label="Register Bot Slash Commands"
                desc="Updates /start, /help, /spend, /budget, /subs commands in Telegram menu"
                loading={runningBotAction === 'register_commands'}
                onClick={() => void handleTelegramBotAction('register_commands', 'Register Commands')}
              />
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          TAB 5: REMINDERS & DELIVERY LOGS
          ============================================================ */}
      {subTab === 'logs' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'reminders', label: `Scheduled Queue (${logs?.reminders.length ?? 0})` },
                  { id: 'notifications', label: `Bot Notifications (${logs?.notificationHistory.length ?? 0})` },
                  { id: 'alerts', label: `Expense Alerts (${logs?.expenseAlertHistory.length ?? 0})` },
                ] as const
              ).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setLogKind(k.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
                    logKind === k.id
                      ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              {(['all', 'pending', 'sent', 'failed', 'cancelled'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setLogStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize border ${
                    logStatusFilter === st
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              {logKind === 'reminders' && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Scheduled For</th>
                      <th className="px-4 py-3 font-bold">User</th>
                      <th className="px-4 py-3 font-bold">Plan</th>
                      <th className="px-4 py-3 font-bold">Type</th>
                      <th className="px-4 py-3 font-bold">Status</th>
                      <th className="px-4 py-3 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredLogs.reminders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                          No reminders match this status.
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.reminders.map((r) => (
                        <tr key={r.id}>
                          <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">
                            {formatDateTime(r.scheduledDateTime)}
                          </td>
                          <td className="px-4 py-2.5 text-slate-500">{r.userEmail}</td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-white">
                            {r.subscriptionName}
                            {r.label && <p className="text-[10px] font-normal text-slate-400">{r.label}</p>}
                          </td>
                          <td className="px-4 py-2.5 uppercase text-[10px] font-semibold text-slate-500">
                            {r.reminderType}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={r.status} error={r.errorMessage} />
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                            {r.status !== 'sent' && (
                              <button
                                type="button"
                                onClick={() => void handleReminderAction(r.id, 'retry')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-[11px] font-semibold"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Retry
                              </button>
                            )}
                            {r.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => void handleReminderAction(r.id, 'cancel')}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 text-[11px] font-semibold"
                              >
                                <XCircle className="w-3 h-3" />
                                Cancel
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {logKind === 'notifications' && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Sent At</th>
                      <th className="px-4 py-3 font-bold">User</th>
                      <th className="px-4 py-3 font-bold">Context</th>
                      <th className="px-4 py-3 font-bold">Status</th>
                      <th className="px-4 py-3 font-bold">Preview</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredLogs.notifications.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                          No bot notification logs match this status.
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.notifications.map((n) => (
                        <tr key={n.id}>
                          <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-slate-500">
                            {formatDateTime(n.sentAt)}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{n.userEmail}</td>
                          <td className="px-4 py-2.5 font-semibold">
                            {n.subscriptionName || n.notificationType}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={n.deliveryStatus} error={n.errorMessage} />
                          </td>
                          <td className="px-4 py-2.5 text-slate-500 max-w-md truncate">{n.message}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {logKind === 'alerts' && (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Sent At</th>
                      <th className="px-4 py-3 font-bold">User</th>
                      <th className="px-4 py-3 font-bold">Alert Type</th>
                      <th className="px-4 py-3 font-bold">Status</th>
                      <th className="px-4 py-3 font-bold">Message</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredLogs.alerts.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                          No expense alerts match this status.
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.alerts.map((a) => (
                        <tr key={a.id}>
                          <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-slate-500">
                            {formatDateTime(a.sentAt)}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{a.userEmail}</td>
                          <td className="px-4 py-2.5 font-semibold uppercase text-[11px]">
                            {a.alertType}
                            {a.category ? ` · ${a.category}` : ''}
                            {a.threshold ? ` (${a.threshold}%)` : ''}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={a.deliveryStatus} error={a.errorMessage} />
                          </td>
                          <td className="px-4 py-2.5 text-slate-500 max-w-md truncate">{a.message}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          TAB 6: DATABASE TABLE COUNTS, CLEANUP & BACKUPS
          ============================================================ */}
      {subTab === 'maintenance' && overview && (
        <div className="space-y-6">
          {/* 15 PostgreSQL Tables Overview */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  PostgreSQL Table Row Counts (15 Tables)
                </h2>
              </div>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                DB Latency: {overview.system.dbLatencyMs} ms
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {Object.entries(overview.tableRowCounts).map(([tableName, count]) => (
                <div
                  key={tableName}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3"
                >
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {tableName}
                  </p>
                  <p className="mt-1 text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {count.toLocaleString('en-IN')}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Maintenance Tasks & Backups */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <CleanupCard
              title="Purge Expired Telegram Tokens & Sessions"
              description="Removes expired one-time connect links and stale chat session state."
              badge={`${(overview.tableRowCounts.telegram_link_tokens ?? 0) + (overview.tableRowCounts.telegram_sessions ?? 0)} rows`}
              busy={runningCleanup === 'expired_tokens'}
              onRun={() =>
                handleCleanupTask(
                  'expired_tokens',
                  'Purge expired tokens & sessions?',
                  'Deletes all expired telegram_link_tokens and telegram_sessions rows.',
                )
              }
            />
            <CleanupCard
              title="Purge Old Bot Update Logs (>7 days)"
              description="Cleans telegram_processed_updates deduplication logs older than 7 days."
              badge={`${overview.tableRowCounts.telegram_processed_updates ?? 0} total`}
              busy={runningCleanup === 'old_updates'}
              onRun={() =>
                handleCleanupTask(
                  'old_updates',
                  'Purge processed update logs older than 7 days?',
                  'Safely trims old update IDs without affecting active users.',
                )
              }
            />
            <CleanupCard
              title="Purge Failed & Cancelled Reminders"
              description="Clears historical failed/cancelled rows from the reminders queue table."
              badge={`${kpis?.remindersFailedCount ?? 0} failed`}
              busy={runningCleanup === 'failed_reminders'}
              onRun={() =>
                handleCleanupTask(
                  'failed_reminders',
                  'Purge failed & cancelled reminders?',
                  'Permanently removes failed and cancelled reminder rows.',
                )
              }
            />
            <CleanupCard
              title="Purge All Demo Data Platform-Wide"
              description="Deletes all sample/demo expenses, subscriptions, recurring bills & demo alerts across every user."
              badge={`${kpis?.expensesDemoCount ?? 0} demo expenses`}
              danger
              busy={runningCleanup === 'all_demo_data'}
              onRun={() =>
                handleCleanupTask(
                  'all_demo_data',
                  'Purge ALL demo data across all users?',
                  'Removes every row flagged isDemo=true while keeping all real user records untouched.',
                )
              }
            />
          </div>

          {/* Export & Backup Strip */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Platform Exports &amp; Full JSON Snapshot
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Download spreadsheet-safe CSVs or a complete structured JSON backup of users, budgets, expenses &amp; plans.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void handleDownloadExport('/api/admin/export/csv?type=users', 'yaadrakho-admin-users.csv', 'u-csv')
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                Users CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleDownloadExport(
                    '/api/admin/export/csv?type=expenses',
                    'yaadrakho-admin-expenses.csv',
                    'e-csv',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                Expenses CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleDownloadExport(
                    '/api/admin/export/csv?type=subscriptions',
                    'yaadrakho-admin-subscriptions.csv',
                    's-csv',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                Subscriptions CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleDownloadExport(
                    '/api/admin/export/backup-json',
                    `yaadrakho-backup-${new Date().toISOString().slice(0, 10)}.json`,
                    'full-json',
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-bold"
              >
                <FileJson className="w-3.5 h-3.5" />
                Download Backup JSON
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          USER DEEP INSPECTOR MODAL
          ============================================================ */}
      {inspectingUserId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserCheck className="w-5 h-5 text-blue-600 shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    {inspectDetail ? inspectDetail.user.fullName : 'Loading user profile...'}
                  </h2>
                  <p className="text-[11px] text-slate-500 truncate">
                    {inspectDetail ? `${inspectDetail.user.email} · ID #${inspectDetail.user.id}` : 'Fetching records'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectingUserId(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                aria-label="Close inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {inspectLoading || !inspectDetail ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-24 rounded-xl bg-slate-100 dark:bg-slate-800" />
                  <div className="h-40 rounded-xl bg-slate-100 dark:bg-slate-800" />
                </div>
              ) : (
                <>
                  {/* Profile Edit & Quick Actions */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">Full Name</label>
                        <input
                          type="text"
                          value={editFullName}
                          onChange={(e) => setEditFullName(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">Timezone</label>
                        <select
                          value={editTimezone}
                          onChange={(e) => setEditTimezone(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        >
                          {SUPPORTED_TIMEZONES.map((tz) => (
                            <option key={tz} value={tz}>
                              {tz}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleSaveUserMeta()}
                        disabled={savingUserEdit}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold"
                      >
                        {savingUserEdit ? 'Saving...' : 'Save Profile Changes'}
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleClearUserDemo(inspectDetail.user.id, inspectDetail.user.email)
                          }
                          className="px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-semibold"
                        >
                          Clear User Demo
                        </button>
                        {inspectDetail.telegramConnection && (
                          <button
                            type="button"
                            onClick={() =>
                              handleDisconnectUserTg(inspectDetail.user.id, inspectDetail.user.email)
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-semibold"
                          >
                            <Unlink className="w-3.5 h-3.5" />
                            Unlink TG
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Direct Telegram DM */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Send className="w-3.5 h-3.5 text-sky-600" />
                        Direct Telegram Message
                      </h3>
                      {inspectDetail.telegramConnection ? (
                        <span className="text-[11px] font-semibold text-emerald-600">
                          Linked ({inspectDetail.telegramConnection.telegramUsername ? `@${inspectDetail.telegramConnection.telegramUsername}` : inspectDetail.telegramConnection.telegramChatId})
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">Telegram not connected</span>
                      )}
                    </div>
                    {inspectDetail.telegramConnection && (
                      <form onSubmit={handleSendUserDm} className="flex gap-2">
                        <input
                          type="text"
                          value={dmText}
                          onChange={(e) => setDmText(e.target.value)}
                          placeholder="Send direct support or reminder message..."
                          className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={sendingDm || !dmText.trim()}
                          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold"
                        >
                          {sendingDm ? 'Sending...' : 'Send DM'}
                        </button>
                      </form>
                    )}
                  </div>

                  {/* Budget & Category Limits Snapshot */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">Budget Snapshot</h3>
                    {inspectDetail.budget ? (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                          <p className="text-[10px] text-slate-500">Monthly Budget</p>
                          <p className="font-bold tabular-nums">
                            {formatCurrencyFromPaise(inspectDetail.budget.monthlyBudgetPaise, 'INR')}
                          </p>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                          <p className="text-[10px] text-slate-500">Monthly Income</p>
                          <p className="font-bold tabular-nums">
                            {inspectDetail.budget.monthlyIncomePaise
                              ? formatCurrencyFromPaise(inspectDetail.budget.monthlyIncomePaise, 'INR')
                              : '—'}
                          </p>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                          <p className="text-[10px] text-slate-500">Savings Goal</p>
                          <p className="font-bold tabular-nums">
                            {inspectDetail.budget.savingsGoalPaise
                              ? formatCurrencyFromPaise(inspectDetail.budget.savingsGoalPaise, 'INR')
                              : '—'}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No budget configured yet.</p>
                    )}
                  </div>

                  {/* User Subscriptions & Recent Expenses */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                        Subscriptions ({inspectDetail.subscriptions.length})
                      </h3>
                      <div className="max-h-56 overflow-y-auto space-y-1.5">
                        {inspectDetail.subscriptions.length === 0 ? (
                          <p className="text-xs text-slate-400">None</p>
                        ) : (
                          inspectDetail.subscriptions.map((s) => (
                            <div
                              key={s.id}
                              className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold truncate">{s.subscriptionName}</p>
                                <p className="text-[10px] text-slate-400">
                                  Due {s.nextRenewalDate} · {s.status}
                                </p>
                              </div>
                              <span className="font-bold tabular-nums shrink-0">
                                {formatCurrencyFromPaise(s.amountPaise, 'INR')}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                        Recent Expenses ({inspectDetail.expenses.length})
                      </h3>
                      <div className="max-h-56 overflow-y-auto space-y-1.5">
                        {inspectDetail.expenses.length === 0 ? (
                          <p className="text-xs text-slate-400">None</p>
                        ) : (
                          inspectDetail.expenses.slice(0, 20).map((ex) => (
                            <div
                              key={ex.id}
                              className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold truncate">{ex.title}</p>
                                <p className="text-[10px] text-slate-400">
                                  {ex.expenseDate} · {ex.category}
                                </p>
                              </div>
                              <span className="font-bold tabular-nums shrink-0">
                                {formatCurrencyFromPaise(ex.amountPaise, 'INR')}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Action Modal */}
      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        loading={confirmBusy}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false, action: null }))}
        onConfirm={async () => {
          if (!confirmState.action) return;
          setConfirmBusy(true);
          try {
            await confirmState.action();
            setConfirmState((prev) => ({ ...prev, open: false, action: null }));
          } catch (err) {
            onNotify('Action failed', 'error', err instanceof Error ? err.message : undefined);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
  tint,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub: string;
  tint: 'blue' | 'sky' | 'emerald' | 'indigo' | 'amber' | 'teal' | 'violet' | 'slate';
}) {
  const tintClasses: Record<typeof tint, string> = {
    blue: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
    sky: 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
    indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
    teal: 'bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-400',
    violet: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400',
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{label}</p>
        <p className="mt-1 text-xl font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-white truncate">
          {value}
        </p>
        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">{sub}</p>
      </div>
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tintClasses[tint]}`}>
        <Icon className="w-4 h-4" />
      </div>
    </div>
  );
}

function HealthRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className="font-semibold text-slate-900 dark:text-white tabular-nums text-right">{value}</span>
    </div>
  );
}

function BotActionButton({
  label,
  desc,
  loading,
  onClick,
}: {
  label: string;
  desc: string;
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-3 disabled:opacity-60"
    >
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-900 dark:text-white">{label}</p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">{desc}</p>
      </div>
      <ExternalLink className={`w-3.5 h-3.5 text-slate-400 shrink-0 ${loading ? 'animate-spin' : ''}`} />
    </button>
  );
}

function StatusBadge({ status, error }: { status: string; error?: string | null }) {
  const styles: Record<string, string> = {
    sent: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    pending: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    processing: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    failed: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
    cancelled: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
    skipped: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  };
  return (
    <div className="inline-flex flex-col gap-0.5">
      <span
        className={`inline-block w-fit px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
          styles[status] || styles.skipped
        }`}
      >
        {status}
      </span>
      {error && (
        <span className="text-[10px] text-red-600 dark:text-red-400 truncate max-w-[180px]" title={error}>
          {error}
        </span>
      )}
    </div>
  );
}

function CleanupCard({
  title,
  description,
  badge,
  danger,
  busy,
  onRun,
}: {
  title: string;
  description: string;
  badge: string;
  danger?: boolean;
  busy: boolean;
  onRun: () => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-slate-900 dark:text-white">{title}</h3>
          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
            {badge}
          </span>
        </div>
        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{description}</p>
      </div>
      <div className="flex items-center justify-between pt-1">
        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
          <Info className="w-3 h-3" />
          Owner-only database operation
        </span>
        <button
          type="button"
          onClick={onRun}
          disabled={busy}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
            danger
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 text-white'
          }`}
        >
          {busy ? 'Running...' : 'Execute'}
        </button>
      </div>
    </div>
  );
}
