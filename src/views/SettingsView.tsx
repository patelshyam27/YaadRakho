import React, { useState } from 'react';
import { Download, Trash2, LogOut, Sun, Moon, Save, Volume2, VolumeX, Sparkles } from 'lucide-react';
import { useExperience } from '../components/ExperienceProvider.tsx';
import { pickFunnyLine, type ExperienceMode } from '../lib/experience.ts';
import { BoltaWalletSettings } from '../components/BoltaWalletSettings.tsx';
import { PWAInstallButton } from '../components/PWAInstall.tsx';
import {
  PRESET_REMINDER_OPTIONS,
  SUPPORTED_TIMEZONES,
  type TelegramConfigStatus,
  type UserProfile,
} from '../shared/types.ts';

export function SettingsView({
  profile,
  telegramStatus,
  darkMode,
  onToggleDarkMode,
  onSaveSettings,
  onExportCsv,
  onClearDemoData,
  onDeleteAccount,
  onLogout,
  onNavigateTelegram,
}: {
  profile: UserProfile;
  telegramStatus: TelegramConfigStatus | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSaveSettings: (payload: {
    fullName: string;
    timezone: string;
    defaultReminderDays: number[];
    defaultReminderTime: string;
    telegramNotificationsEnabled: boolean;
    applyDefaultsToAll: boolean;
  }) => Promise<void>;
  onExportCsv: () => void;
  onClearDemoData: () => void;
  onDeleteAccount: () => void;
  onLogout: () => void;
  onNavigateTelegram: () => void;
}) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [timezone, setTimezone] = useState(profile.timezone);
  const [defaultReminderDays, setDefaultReminderDays] = useState<number[]>(
    profile.defaultReminderDays?.length ? profile.defaultReminderDays : [7],
  );
  const [defaultReminderTime, setDefaultReminderTime] = useState(profile.defaultReminderTime || '09:00');
  const [telegramEnabled, setTelegramEnabled] = useState(profile.telegramNotificationsEnabled);
  const [applyToAll, setApplyToAll] = useState(false);
  const [saving, setSaving] = useState(false);
  const { prefs, updatePrefs, setMode, playSound, spawnCoins, spawnConfetti, showFloatingAmount, showReaction } = useExperience();

  const toggleDay = (d: number) => {
    setDefaultReminderDays((prev) => {
      if (prev.includes(d)) {
        return prev.length > 1 ? prev.filter((x) => x !== d) : prev;
      }
      return [...prev, d].sort((a, b) => b - a);
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSaving(true);
    try {
      await onSaveSettings({
        fullName: fullName.trim(),
        timezone,
        defaultReminderDays,
        defaultReminderTime,
        telegramNotificationsEnabled: telegramEnabled,
        applyDefaultsToAll: applyToAll,
      });
      setApplyToAll(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Manage your profile, reminder defaults, time zone, theme, and account data.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6 space-y-5"
      >
        <h2 className="text-base font-bold text-slate-950 dark:text-white">
          Profile &amp; Preferences
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              disabled
              value={profile.email}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/30 text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Preferred Currency
            </label>
            <input
              type="text"
              disabled
              value="INR (₹) — Indian Rupee"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/30 text-slate-600 dark:text-slate-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Time Zone
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60"
            >
              {SUPPORTED_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default Notification Time
            </label>
            <input
              type="time"
              value={defaultReminderTime}
              onChange={(e) => setDefaultReminderTime(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60"
            />
          </div>

          <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Telegram Alerts
              </p>
              <p className="text-[11px] text-slate-500">
                {telegramStatus?.connected ? 'Connected' : 'Not connected'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTelegramEnabled((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                telegramEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'
              }`}
              aria-label="Enable Telegram alerts"
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  telegramEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Default Reminder Days
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PRESET_REMINDER_OPTIONS.map((opt) => {
              const checked = defaultReminderDays.includes(opt.days);
              return (
                <label
                  key={opt.days}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                    checked
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDay(opt.days)}
                    className="accent-blue-600"
                  />
                  <span>{opt.days === 0 ? 'Renewal Day' : `${opt.days}d Before`}</span>
                </label>
              );
            })}
          </div>
          <label className="mt-3 inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={applyToAll}
              onChange={(e) => setApplyToAll(e.target.checked)}
              className="accent-blue-600"
            />
            Apply these default reminder days and time to all existing subscriptions on save
          </label>
        </div>

        <div className="pt-2 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onNavigateTelegram}
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            Manage Telegram connection
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Install as App (PWA) */}
      <PWAInstallButton />

      {/* Bolta Wallet — Free Hindi Voice Reactions */}
      <BoltaWalletSettings userName={profile.fullName} />

      {/* Experience, Sound Effects & Animations Settings */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              Sound Effects &amp; Experience
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Original synthesized coin &amp; notification sounds (enabled by default at gentle volume), Paisa Buddy mascot, and playful Hinglish reactions.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {([
              { id: 'fun', label: 'Fun Mode' },
              { id: 'silent', label: 'Silent' },
              { id: 'professional', label: 'Professional' },
            ] as Array<{ id: ExperienceMode; label: string }>).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  if (m.id === 'fun') playSound('successChime', true);
                }}
                className={`interactive-press px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  prefs.mode === m.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sound Volume & Preview */}
        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
              {prefs.soundEnabled ? <Volume2 className="w-4 h-4 text-blue-600" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
              Sound Effects
            </label>
            <button
              type="button"
              onClick={() => {
                const next = !prefs.soundEnabled;
                updatePrefs({ soundEnabled: next, mode: next && prefs.mode === 'silent' ? 'fun' : prefs.mode });
                if (next) playSound('coinDrop', true);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                prefs.soundEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'
              }`}
              aria-label="Toggle sound effects"
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  prefs.soundEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-medium text-slate-500 w-14">Volume</span>
            <input
              type="range"
              min="5"
              max="100"
              value={Math.round(prefs.volume * 100)}
              onChange={(e) => updatePrefs({ volume: Number(e.target.value) / 100 })}
              className="flex-1 accent-blue-600"
            />
            <span className="text-[11px] font-bold font-mono tabular-nums text-slate-700 dark:text-slate-200 w-9 text-right">
              {Math.round(prefs.volume * 100)}%
            </span>
          </div>
        </div>

        {/* Visual Toggle Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {([
            { key: 'coinAnimations', label: 'Golden Rupee Coin Animations' },
            { key: 'mascotEnabled', label: 'Paisa Buddy Wallet Mascot' },
            { key: 'funnyMessages', label: 'Playful Hinglish Messages' },
            { key: 'confettiEnabled', label: 'Confetti Celebrations' },
            { key: 'achievementsEnabled', label: 'Achievements & Badges' },
            { key: 'streaksEnabled', label: 'Daily Tracking Streak' },
            { key: 'reducedMotion', label: 'Reduced Motion Mode' },
          ] as Array<{ key: keyof typeof prefs; label: string }>).map((item) => {
            const on = Boolean(prefs[item.key]);
            return (
              <label
                key={item.key}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/70 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{item.label}</span>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => updatePrefs({ [item.key]: !on })}
                  className="accent-blue-600 w-4 h-4"
                />
              </label>
            );
          })}
        </div>

        {/* Live Effects & Sound Preview (does not modify database) */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Preview Effects &amp; Sounds (Demo Only — No Data Changed)
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                playSound('coinDrop', true);
                spawnCoins({ count: 6, mode: 'out' });
                showFloatingAmount('-₹250', false);
                showReaction({
                  variant: 'expense',
                  title: 'Bye Bye Money!',
                  amountLine: '₹250 spent on Pizza (Preview)',
                  detailLine: 'Remaining Budget: ₹4,750',
                  funnyLine: pickFunnyLine('food'),
                });
              }}
              className="interactive-press px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-semibold"
            >
              Coin Drop / Expense
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('subscriptionBell', true);
                spawnCoins({ count: 4, mode: 'out' });
                showReaction({
                  variant: 'subscription',
                  title: 'Subscription Activated!',
                  amountLine: 'Netflix — ₹649/month (Preview)',
                  detailLine: 'Calendar reminder preview.',
                  funnyLine: pickFunnyLine('subscription'),
                });
              }}
              className="interactive-press px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 text-xs font-semibold"
            >
              Sub Bell
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('cashRegister', true);
                spawnCoins({ count: 7, mode: 'rain' });
                showFloatingAmount('+₹1,000', true);
                showReaction({
                  variant: 'delete',
                  title: 'Paisa Wapas!',
                  amountLine: '+₹1,000 returned (Preview)',
                  funnyLine: pickFunnyLine('delete'),
                });
              }}
              className="interactive-press px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold"
            >
              Cash Register / Coins Rain
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('cartoonFall', true);
                showReaction({
                  variant: 'budget',
                  title: 'Budget Exceeded! (Preview)',
                  amountLine: '104% budget used',
                  funnyLine: pickFunnyLine('overspend'),
                });
              }}
              className="interactive-press px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 text-xs font-semibold"
            >
              Overspend Alert
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('achievement', true);
                spawnConfetti();
                showReaction({
                  variant: 'achievement',
                  title: 'Achievement Unlocked! (Preview)',
                  detailLine: 'Budget Guardian · Staying smart with money!',
                  funnyLine: pickFunnyLine('savings'),
                });
              }}
              className="interactive-press px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 text-xs font-semibold"
            >
              Confetti &amp; Achievement
            </button>
          </div>
        </div>
      </div>

      {/* Appearance & Export */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Appearance & Data Management
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            Switch to {darkMode ? 'Light' : 'Dark'} Mode
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Download className="w-4 h-4" />
            Export Subscriptions (CSV)
          </button>
          <button
            type="button"
            onClick={onClearDemoData}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-400 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Clear Demo Data
          </button>
        </div>
      </div>

      {/* Account Actions */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Account Session & Deletion
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Deleting your account permanently removes your tracked subscriptions, reminders, and history.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
          <button
            type="button"
            onClick={onDeleteAccount}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Account
          </button>
        </div>
      </div>
    </div>
  );
}
