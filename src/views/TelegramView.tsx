import React, { useEffect, useState } from 'react';
import {
  Send,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  FlaskConical,
  Clock,
  Unlink,
  RefreshCw,
  Radio,
  Webhook,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  formatDateTimeInTz,
  formatCurrencyFromPaise,
  formatReadableDate,
} from '../shared/calculations.ts';
import type {
  NotificationHistoryItem,
  ReminderRecord,
  SubscriptionItem,
  TelegramConfigStatus,
  UserProfile,
} from '../shared/types.ts';

type PreviewTab = '7d' | 'custom' | '1d' | 'renewal';

function formatCountdown(targetIso: string, nowMs: number): string {
  const diffSec = Math.floor((new Date(targetIso).getTime() - nowMs) / 1000);
  if (diffSec <= 0) return 'Delivering now...';
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} remaining`;
}

export function TelegramView({
  profile,
  subscriptions,
  telegramStatus,
  reminders,
  notifications,
  onConnectToken,
  onSendTest,
  onDisconnect,
  onToggleNotifications,
  onSetupWebhook,
  onUsePolling,
  onPollNow,
  onLoadSamples,
  onScheduleDemo,
  onSendInstantDemo,
  onRefresh,
  loadingSamples,
}: {
  profile: UserProfile;
  subscriptions: SubscriptionItem[];
  telegramStatus: TelegramConfigStatus | null;
  reminders: ReminderRecord[];
  notifications: NotificationHistoryItem[];
  onConnectToken: () => Promise<{
    deepLink: string | null;
    token: string;
    botUsername: string | null;
    botConfigured: boolean;
  }>;
  onSendTest: () => Promise<void>;
  onDisconnect: () => Promise<void>;
  onToggleNotifications: (enabled: boolean) => Promise<void>;
  onSetupWebhook: () => Promise<void>;
  onUsePolling: () => Promise<void>;
  onPollNow: () => Promise<void>;
  onLoadSamples: () => void;
  onScheduleDemo: (subscriptionId: number, delayMinutes: number) => Promise<void>;
  onSendInstantDemo: (subscriptionId: number) => Promise<void>;
  onRefresh: () => void;
  loadingSamples: boolean;
}) {
  const [linkResult, setLinkResult] = useState<{
    deepLink: string | null;
    token: string;
    botUsername: string | null;
    botConfigured: boolean;
  } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [demoSubId, setDemoSubId] = useState<number>(subscriptions[0]?.id ?? 0);
  const [previewType, setPreviewType] = useState<PreviewTab>('7d');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const pendingDemoReminders = reminders.filter((r) => r.isDemo && r.status === 'pending');

  useEffect(() => {
    if (!demoSubId && subscriptions[0]?.id) {
      setDemoSubId(subscriptions[0].id);
    }
  }, [subscriptions, demoSubId]);

  // 1-second countdown ticker while any demo reminder is queued
  useEffect(() => {
    if (pendingDemoReminders.length === 0) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [pendingDemoReminders.length]);

  // Auto-refresh status every 4s while waiting for user to press START in Telegram
  useEffect(() => {
    if (!linkResult || telegramStatus?.connected) return;
    const id = window.setInterval(() => {
      onRefresh();
    }, 4000);
    return () => window.clearInterval(id);
  }, [linkResult, telegramStatus?.connected, onRefresh]);

  const selectedDemoSub = subscriptions.find((s) => s.id === demoSubId) ?? subscriptions[0] ?? null;
  const firstName = profile.fullName.trim().split(/\s+/)[0] || 'User';

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  const handleConnect = async () => {
    setBusy('connect');
    try {
      const res = await onConnectToken();
      setLinkResult(res);
    } finally {
      setBusy(null);
    }
  };

  const handleDisconnect = async () => {
    setBusy('disconnect');
    try {
      await onDisconnect();
      setLinkResult(null);
    } finally {
      setBusy(null);
    }
  };

  const botModeLabel = !telegramStatus?.botConfigured
    ? 'Waiting for token'
    : telegramStatus.botMode === 'webhook'
      ? 'HTTPS Webhook'
      : telegramStatus.botMode === 'polling'
        ? 'Auto Polling'
        : 'Ready';

  const previewSubName = selectedDemoSub?.subscriptionName ?? 'Netflix';
  const previewAmount = selectedDemoSub
    ? formatCurrencyFromPaise(selectedDemoSub.amountPaise, selectedDemoSub.currency)
    : '₹649';
  const previewDate = selectedDemoSub
    ? formatReadableDate(selectedDemoSub.nextRenewalDate)
    : '30 January 2027';
  const previewCycle = selectedDemoSub?.billingCycle === 'yearly' ? 'Yearly' : 'Monthly';
  const previewCategory = selectedDemoSub?.category ?? 'Entertainment';
  const previewAuto = selectedDemoSub?.autoRenewal === false ? 'Disabled' : 'Enabled';

  const previewBody =
    previewType === '7d'
      ? `Subscription Renewal Reminder

Hello ${firstName}!

Your ${previewSubName} subscription is due for renewal in 7 days.

Service: ${previewSubName}
Amount: ${previewAmount}
Renewal Date: ${previewDate}
Billing Cycle: ${previewCycle}
Category: ${previewCategory}
Days Remaining: 7
Auto-Renewal: ${previewAuto}

Make sure you have sufficient balance or review your subscription before renewal.

YaadRakho | Smart Subscription Manager
[View Plan Details] [Open Menu]`
      : previewType === 'custom'
        ? `Custom Subscription Reminder

Hello ${firstName}, this is your scheduled reminder for ${previewSubName}.

Subscription: ${previewSubName}
Amount: ${previewAmount}
Renewal Date: ${previewDate}
Remaining Time: 5 Days

You requested this reminder 5 days before renewal.

YaadRakho | Smart Subscription Manager
[View Plan Details] [Open Menu]`
        : previewType === '1d'
          ? `Renewal Tomorrow!

Hello ${firstName}, your ${previewSubName} subscription renews tomorrow.

Service: ${previewSubName}
Amount: ${previewAmount}
Renewal Date: ${previewDate}
Billing Cycle: ${previewCycle}
Auto-Renewal: ${previewAuto}

Please review your subscription before payment.

YaadRakho | Smart Subscription Manager
[View Plan Details] [Open Menu]`
          : `Subscription Due Today!

Hello ${firstName}, your ${previewSubName} subscription is due today.

Service: ${previewSubName}
Amount: ${previewAmount}
Due Date: ${previewDate}
Billing Cycle: ${previewCycle}
Auto-Renewal: ${previewAuto}

If you have completed payment, tap "Mark as Renewed" below.

YaadRakho | Smart Subscription Manager
[Mark as Renewed] [Open Dashboard]`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Telegram Bot &amp; Live Demo
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Check renewal dates, manage subscriptions directly inside Telegram, and test real scheduled alerts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {telegramStatus?.botConfigured && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void runAction('poll', onPollNow)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors disabled:opacity-60"
            >
              <Radio className="w-3.5 h-3.5" />
              {busy === 'poll' ? 'Syncing...' : 'Sync Bot Now'}
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Status
          </button>
        </div>
      </div>

      {/* Missing Bot Token Banner */}
      {telegramStatus && !telegramStatus.botConfigured && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-5 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed text-amber-900 dark:text-amber-200 space-y-2">
            <p className="font-semibold text-sm">
              One quick step needed: add your bot token in Settings → Secrets
            </p>
            <p>
              The server currently has no <code className="font-mono font-semibold">TELEGRAM_BOT_TOKEN</code> configured, so live Telegram commands and alerts cannot connect yet.
              For security, open <strong>@BotFather</strong> in Telegram, run <code className="font-mono font-semibold">/revoke</code> if you ever shared your token in chat, then add the fresh token as{' '}
              <code className="font-mono font-semibold">TELEGRAM_BOT_TOKEN</code> in <strong>Settings → Secrets</strong>.
            </p>
            <p className="text-amber-800 dark:text-amber-300">
              Your bot username and 19-command menu (including <code className="font-mono">/add</code>, <code className="font-mono">/dates</code>, <code className="font-mono">/summary</code>, and <code className="font-mono">/export</code>) are detected and registered automatically once the token is saved.
            </p>
          </div>
        </div>
      )}

      {/* Diagnostics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <DiagnosticCard
          icon={<ShieldCheck className="w-4 h-4" />}
          label="Server Bot Token"
          value={telegramStatus?.botConfigured ? 'Configured' : 'Missing Secret'}
          detail={
            telegramStatus?.botUsername
              ? `@${telegramStatus.botUsername}`
              : telegramStatus?.botConfigured
                ? 'Detecting via getMe...'
                : 'Set TELEGRAM_BOT_TOKEN'
          }
          ok={Boolean(telegramStatus?.botConfigured)}
        />
        <DiagnosticCard
          icon={telegramStatus?.botMode === 'webhook' ? <Webhook className="w-4 h-4" /> : <Radio className="w-4 h-4" />}
          label="Connection Mode"
          value={botModeLabel}
          detail={
            telegramStatus?.botMode === 'polling'
              ? 'Works inside dev preview'
              : telegramStatus?.botMode === 'webhook'
                ? 'HTTPS push updates'
                : 'Auto-starts with token'
          }
          ok={Boolean(telegramStatus?.botConfigured && telegramStatus.botMode !== 'unconfigured')}
        />
        <DiagnosticCard
          icon={<Terminal className="w-4 h-4" />}
          label="Bot Commands Menu"
          value={telegramStatus?.commandsRegistered ? '19 Commands Active' : 'Pending Sync'}
          detail="/add, /dates, /summary, +16 more"
          ok={Boolean(telegramStatus?.commandsRegistered)}
        />
        <DiagnosticCard
          icon={<Clock className="w-4 h-4" />}
          label="Account & Scheduler"
          value={telegramStatus?.connected ? 'Linked & Active' : 'Not Linked Yet'}
          detail={
            telegramStatus?.connected
              ? 'Scheduler checks every 15s'
              : 'Click Connect Telegram below'
          }
          ok={Boolean(telegramStatus?.connected)}
        />
      </div>

      {telegramStatus?.lastPollingError && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Latest Telegram API message: </span>
            {telegramStatus.lastPollingError}
          </div>
        </div>
      )}

      {/* Connection Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#229ED9] flex items-center justify-center shrink-0">
            <Send className="w-6 h-6 text-white -translate-x-0.5 translate-y-0.5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {telegramStatus?.botUsername ? `@${telegramStatus.botUsername}` : 'YaadRakho Telegram Bot'}
              </h2>
              <span
                className={`text-xs font-semibold ${
                  telegramStatus?.connected
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                · {telegramStatus?.connected ? 'Connected' : 'Not Connected'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              {telegramStatus?.connected
                ? `Linked to ${telegramStatus.telegramUsername ? `@${telegramStatus.telegramUsername}` : 'your Telegram chat'}${
                    telegramStatus.connectedAt
                      ? ` since ${formatDateTimeInTz(telegramStatus.connectedAt, profile.timezone)}`
                      : ''
                  }. Open Telegram anytime to check renewal dates, pause tracking, or mark a bill renewed.`
                : 'Generate a secure single-use deep link, open the bot in Telegram, and tap START. Your account connects automatically with no manual Chat ID setup.'}
            </p>
            {telegramStatus?.botConfigured && (
              <div className="pt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void runAction('use-polling', onUsePolling)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  <Radio className="w-3 h-3" />
                  {busy === 'use-polling' ? 'Switching...' : 'Switch to Polling Mode'}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void runAction('webhook', onSetupWebhook)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  <Webhook className="w-3 h-3" />
                  {busy === 'webhook' ? 'Registering...' : 'Activate HTTPS Webhook'}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {telegramStatus?.connected ? (
            <>
              {telegramStatus.botUsername && (
                <a
                  href={`https://t.me/${telegramStatus.botUsername}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
                >
                  Open Bot
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void runAction('test', onSendTest)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {busy === 'test' ? 'Sending...' : 'Send Test Notification'}
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleDisconnect()}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold transition-colors disabled:opacity-60"
              >
                <Unlink className="w-3.5 h-3.5" />
                Disconnect
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleConnect()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#229ED9] hover:bg-[#1b8cc2] text-white text-xs font-semibold transition-colors disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              {busy === 'connect' ? 'Generating link...' : 'Connect Telegram'}
            </button>
          )}
        </div>
      </div>

      {/* Generated Deep Link Panel */}
      {linkResult && !telegramStatus?.connected && (
        <div className="rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 p-5 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-sm font-semibold text-blue-900 dark:text-blue-200">
              <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Secure single-use link generated (expires in 15 minutes)
            </div>
            <span className="text-[11px] font-medium text-blue-700 dark:text-blue-300">
              Checking connection status automatically...
            </span>
          </div>
          {linkResult.deepLink ? (
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={linkResult.deepLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
              >
                Open @{linkResult.botUsername} in Telegram
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <span className="text-xs text-slate-600 dark:text-slate-300">
                Press <strong>START</strong> inside Telegram. This page will flip to <strong>Connected</strong> automatically.
              </span>
            </div>
          ) : (
            <p className="text-xs text-slate-700 dark:text-slate-300">
              Your single-use token is ready, waiting for <code className="font-mono">TELEGRAM_BOT_TOKEN</code> on the server so YaadRakho can detect your bot username and build the <code className="font-mono">https://t.me/...</code> link.
            </p>
          )}
        </div>
      )}

      {/* Notification Preference Toggle */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Automatic Telegram Notifications
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Master toggle for all scheduled renewal alerts ({profile.timezone} · default {profile.defaultReminderTime})
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onToggleNotifications(!profile.telegramNotificationsEnabled)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
            profile.telegramNotificationsEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'
          }`}
          aria-label="Toggle Telegram notifications"
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              profile.telegramNotificationsEnabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Hackathon Live Demo Mode */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-violet-200 dark:border-violet-900/70 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <FlaskConical className="w-5 h-5 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Hackathon Live Demo Mode
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Trigger real server-scheduled Telegram alerts in 1, 2, or 5 minutes — works even if you close this tab. Every test message is clearly tagged.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loadingSamples}
            onClick={onLoadSamples}
            className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            {loadingSamples ? 'Loading...' : 'Load Sample Subscriptions'}
          </button>
        </div>

        {/* Judge Demo Script */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            ['1. Load Data', 'Add 9 realistic INR plans with dynamic renewal dates.'],
            ['2. Link Bot', 'Open the deep link and tap START in Telegram.'],
            ['3. Add & Check', 'Run /add (guided or quick) or /dates directly in Telegram.'],
            ['4. Fire Alert', 'Click Schedule in 1m — watch the countdown & Telegram ping.'],
          ].map(([title, desc]) => (
            <div
              key={title}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1"
            >
              <p className="font-semibold text-slate-900 dark:text-slate-100">{title}</p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Choose Subscription for Demo
              </label>
              <select
                value={demoSubId}
                onChange={(e) => setDemoSubId(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60"
              >
                {subscriptions.length === 0 && <option value={0}>Add or load a subscription first</option>}
                {subscriptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.subscriptionName} — {formatCurrencyFromPaise(s.amountPaise, s.currency)} ({s.billingCycle})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!selectedDemoSub || busy !== null}
                onClick={() =>
                  selectedDemoSub && void runAction('instant', () => onSendInstantDemo(selectedDemoSub.id))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                {busy === 'instant' ? 'Sending...' : 'Send Instant Reminder'}
              </button>
              {[1, 2, 5].map((min) => (
                <button
                  key={min}
                  type="button"
                  disabled={!selectedDemoSub || busy !== null}
                  onClick={() =>
                    selectedDemoSub && void runAction(`sched-${min}`, () => onScheduleDemo(selectedDemoSub.id, min))
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-violet-200 dark:border-violet-800 text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/40 disabled:opacity-50 transition-colors"
                >
                  <Clock className="w-3.5 h-3.5" />
                  {busy === `sched-${min}` ? 'Scheduling...' : `Schedule in ${min}m`}
                </button>
              ))}
            </div>

            {/* Active Countdown Queue */}
            {pendingDemoReminders.length > 0 && (
              <div className="rounded-xl border border-violet-200 dark:border-violet-900 bg-violet-50/70 dark:bg-violet-950/25 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-violet-900 dark:text-violet-200">
                  Live Server Countdown ({pendingDemoReminders.length} queued)
                </p>
                {pendingDemoReminders.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 text-xs bg-white/80 dark:bg-slate-900/70 rounded-lg px-3 py-2 border border-violet-100 dark:border-violet-900/60"
                  >
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {r.subscriptionName}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-violet-700 dark:text-violet-300 shrink-0">
                      {formatCountdown(r.scheduledDateTime, nowMs)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Message Template Preview
              </p>
              <div className="flex flex-wrap gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-700/70">
                {(
                  [
                    ['7d', '7-Day'],
                    ['custom', 'Custom'],
                    ['1d', '1-Day'],
                    ['renewal', 'Renewal Day'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreviewType(key)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                      previewType === key
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <pre className="text-[11px] font-mono whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">
              {previewBody}
            </pre>
          </div>
        </div>
      </div>

      {/* Bot Commands Reference + Live Delivery Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Interactive Bot Commands (19)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Tap inline buttons to edit amount, date, auto-renew, pause, mark renewed, or delete — or quick-add in one line:
            </p>
            <p className="mt-1.5 text-[11px] font-mono bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-300">
              /add Netflix 649 monthly 2027-01-30 Entertainment
            </p>
          </div>
          <dl className="space-y-2 text-xs max-h-96 overflow-y-auto pr-1">
            {[
              ['/add', 'Add a new subscription (guided or quick)'],
              ['/menu', 'Open interactive button menu'],
              ['/summary', 'Spending snapshot & next renewal'],
              ['/dates', 'Renewal dates sorted nearest first'],
              ['/subscriptions', 'Active plans with edit/delete buttons'],
              ['/upcoming', 'Renewals due within next 7 days'],
              ['/today', 'Due today + one-tap mark renewed'],
              ['/alerts', 'Upcoming scheduled Telegram alerts'],
              ['/monthly', 'Monthly burn & category breakdown'],
              ['/yearly', 'Estimated yearly expenses'],
              ['/category', 'Browse & filter plans by category'],
              ['/search <name>', 'Search plans by name, category, notes'],
              ['/paused', 'View & resume paused subscriptions'],
              ['/export', 'Download subscriptions CSV in chat'],
              ['/testalert', 'Preview a live renewal alert card'],
              ['/settings', 'Check reminder time zone & defaults'],
              ['/cancel', 'Cancel any active add/edit wizard'],
              ['/help', 'Show all available commands'],
              ['/stop', 'Pause Telegram notifications'],
            ].map(([cmd, desc]) => (
              <div
                key={cmd}
                className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0 last:pb-0"
              >
                <dt className="font-mono font-semibold text-blue-600 dark:text-blue-400 shrink-0">{cmd}</dt>
                <dd className="text-slate-600 dark:text-slate-400 text-right">{desc}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Live Notification Logs ({notifications.length})
            </h2>
            {pendingDemoReminders.length > 0 && (
              <span className="text-[11px] font-medium text-violet-700 dark:text-violet-300">
                Auto-refreshing every 5s
              </span>
            )}
          </div>
          {notifications.length === 0 && pendingDemoReminders.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No delivery logs yet. Send a test message or schedule a demo reminder above.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {pendingDemoReminders.map((r) => (
                <div
                  key={`pending-${r.id}`}
                  className="p-3 rounded-xl border border-violet-200 dark:border-violet-900 bg-violet-50/50 dark:bg-violet-950/20 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {r.subscriptionName} · {r.label || 'Demo Reminder'}
                    </span>
                    <span className="font-mono tabular-nums text-violet-700 dark:text-violet-300 font-semibold">
                      {formatCountdown(r.scheduledDateTime, nowMs)}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                    Scheduled for {formatDateTimeInTz(r.scheduledDateTime, profile.timezone)}
                  </p>
                </div>
              ))}
              {notifications.slice(0, 12).map((n) => (
                <div
                  key={n.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {n.subscriptionName || n.notificationType} {n.isDemo ? '(Demo)' : ''}
                    </span>
                    <span
                      className={`font-semibold capitalize ${
                        n.deliveryStatus === 'sent'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {n.deliveryStatus}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                    {formatDateTimeInTz(n.sentAt, profile.timezone)}
                  </p>
                  {n.errorMessage && (
                    <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
                      {n.errorMessage}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DiagnosticCard({
  icon,
  label,
  value,
  detail,
  ok,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
  ok: boolean;
}) {
  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
        <span className="text-[11px] font-semibold uppercase tracking-[0.04em]">{label}</span>
        <span className={ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
          {icon}
        </span>
      </div>
      <p
        className={`text-sm font-bold ${
          ok ? 'text-slate-950 dark:text-white' : 'text-amber-700 dark:text-amber-300'
        }`}
      >
        {value}
      </p>
      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{detail}</p>
    </div>
  );
}
