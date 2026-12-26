import type {
  BillingCycle,
  DashboardSummary,
  ReminderPreferences,
  SubscriptionItem,
} from './types.ts';

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const DEFAULT_REMINDER_TIME = '09:00';
export const DEFAULT_PRESET_DAYS = [7];

export function formatINRFromPaise(paise: number, showDecimals = false): string {
  const rupees = paise / 100;
  const hasFraction = Math.abs(paise % 100) !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals || hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatCurrencyFromPaise(
  paise: number,
  currency = 'INR',
  showDecimals = false,
): string {
  if (currency === 'INR') {
    return formatINRFromPaise(paise, showDecimals);
  }
  const major = paise / 100;
  const hasFraction = Math.abs(paise % 100) !== 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: showDecimals || hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(major);
}

export function rupeesToPaise(amountInput: string | number): number {
  const num = typeof amountInput === 'string' ? Number(amountInput.replace(/,/g, '').trim()) : amountInput;
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Math.round(num * 100);
}

export function paiseToRupeesInput(paise: number): string {
  if (paise % 100 === 0) {
    return String(paise / 100);
  }
  return (paise / 100).toFixed(2);
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in the specified IANA time zone.
 */
export function getTodayInTimezone(timezone = DEFAULT_TIMEZONE, now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/**
 * Parses a YYYY-MM-DD string into integer year, month (1-12), day (1-31).
 */
export function parseDateOnly(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.split('-').map((n) => Number(n));
  return {
    year: Number.isFinite(y) ? y : 2026,
    month: Number.isFinite(m) ? m : 1,
    day: Number.isFinite(d) ? d : 1,
  };
}

export function formatDateOnly(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDaysToDateOnly(dateStr: string, deltaDays: number): string {
  const { year, month, day } = parseDateOnly(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatDateOnly(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Advances a subscription renewal date forward by 1 calendar month or 1 calendar year,
 * preserving the original billing day (clamping to month end for short months & leap years).
 */
export function advanceRenewalDate(
  currentRenewalDate: string,
  billingCycle: BillingCycle,
  originalBillingDay?: number,
): string {
  const { year, month, day } = parseDateOnly(currentRenewalDate);
  const anchorDay = originalBillingDay && originalBillingDay >= 1 && originalBillingDay <= 31
    ? originalBillingDay
    : day;

  if (billingCycle === 'monthly') {
    let nextMonth = month + 1;
    let nextYear = year;
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    const maxDay = daysInMonth(nextYear, nextMonth);
    return formatDateOnly(nextYear, nextMonth, Math.min(anchorDay, maxDay));
  }

  const nextYear = year + 1;
  const maxDay = daysInMonth(nextYear, month);
  return formatDateOnly(nextYear, month, Math.min(anchorDay, maxDay));
}

/**
 * Exact difference in calendar days: targetDate - baseDate.
 * Positive = future, 0 = today, Negative = overdue.
 */
export function diffDaysDateOnly(targetDate: string, baseDate: string): number {
  const a = parseDateOnly(targetDate);
  const b = parseDateOnly(baseDate);
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcA - utcB) / 86_400_000);
}

export function getDaysRemaining(
  nextRenewalDate: string,
  timezone = DEFAULT_TIMEZONE,
  now = new Date(),
): number {
  const today = getTodayInTimezone(timezone, now);
  return diffDaysDateOnly(nextRenewalDate, today);
}

/**
 * Converts a local wall-clock date + time (YYYY-MM-DD, HH:mm) in a given IANA timezone
 * into an exact UTC Date instant. Handles DST and half-hour offsets like Asia/Kolkata (+05:30).
 */
export function localDateTimeToUtc(dateStr: string, timeStr: string, timezone = DEFAULT_TIMEZONE): Date {
  const { year, month, day } = parseDateOnly(dateStr);
  const [rawH, rawM] = (timeStr || '09:00').split(':').map((n) => Number(n));
  const hour = Number.isFinite(rawH) ? Math.min(23, Math.max(0, rawH)) : 9;
  const minute = Number.isFinite(rawM) ? Math.min(59, Math.max(0, rawM)) : 0;

  // Initial UTC guess matching the wall clock numbers
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });

    const getOffsetMs = (timestamp: number): number => {
      const parts = formatter.formatToParts(new Date(timestamp));
      const py = Number(parts.find((p) => p.type === 'year')?.value ?? year);
      const pm = Number(parts.find((p) => p.type === 'month')?.value ?? month);
      const pd = Number(parts.find((p) => p.type === 'day')?.value ?? day);
      const ph = Number(parts.find((p) => p.type === 'hour')?.value ?? hour) % 24;
      const pmi = Number(parts.find((p) => p.type === 'minute')?.value ?? minute);
      const ps = Number(parts.find((p) => p.type === 'second')?.value ?? 0);
      const tzAsUtc = Date.UTC(py, pm - 1, pd, ph, pmi, ps, 0);
      return tzAsUtc - timestamp;
    };

    const offset1 = getOffsetMs(utcGuess);
    const refined = utcGuess - offset1;
    const offset2 = getOffsetMs(refined);
    return new Date(utcGuess - offset2);
  } catch {
    return new Date(utcGuess);
  }
}

export function formatReadableDate(dateStr: string): string {
  const { year, month, day } = parseDateOnly(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatReadableShortDate(dateStr: string): string {
  const { year, month, day } = parseDateOnly(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatDateTimeInTz(isoOrDate: string | Date, timezone = DEFAULT_TIMEZONE): string {
  const dt = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(dt.getTime())) return 'Invalid date';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: timezone,
    }).format(dt);
  } catch {
    return dt.toLocaleString('en-IN');
  }
}

export function getTimezoneAbbr(timezone = DEFAULT_TIMEZONE): string {
  if (timezone === 'Asia/Kolkata') return 'IST';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      timeZoneName: 'short',
    }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? timezone;
  } catch {
    return timezone;
  }
}

/**
 * Computes exact dashboard burn & expense metrics from subscriptions.
 * Keeps integer minor units (paise) internally; rounds only final displayed values.
 * Excludes paused subscriptions. Keeps actual upcoming payments separate from monthly burn.
 */
export function calculateDashboardSummary(
  subscriptions: SubscriptionItem[],
  timezone = DEFAULT_TIMEZONE,
  preferredCurrency = 'INR',
  now = new Date(),
): DashboardSummary {
  const activeSubs = subscriptions.filter((s) => s.status === 'active');
  const pausedCount = subscriptions.filter((s) => s.status === 'paused').length;

  let monthlyBurnExactPaise = 0;
  let yearlyExpensesPaise = 0;
  let upcoming7DaysCount = 0;
  let upcoming7DaysTotalPaise = 0;

  const today = getTodayInTimezone(timezone, now);

  for (const sub of activeSubs) {
    if (sub.currency !== preferredCurrency) {
      // Never combine different currencies without conversion.
      continue;
    }

    if (sub.billingCycle === 'monthly') {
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
    currency: preferredCurrency,
  };
}

export function getMonthlyEquivalentPaise(sub: { amountPaise: number; billingCycle: BillingCycle }): number {
  return sub.billingCycle === 'monthly' ? sub.amountPaise : sub.amountPaise / 12;
}

export function getUrgencyMeta(
  nextRenewalDate: string,
  status: 'active' | 'paused',
  timezone = DEFAULT_TIMEZONE,
): {
  level: 'overdue' | 'today' | 'critical' | 'soon' | 'upcoming' | 'paused';
  label: string;
  daysRemaining: number;
  textClass: string;
  dotClass: string;
} {
  if (status === 'paused') {
    return {
      level: 'paused',
      label: 'Paused',
      daysRemaining: getDaysRemaining(nextRenewalDate, timezone),
      textClass: 'text-slate-500 dark:text-slate-400',
      dotClass: 'bg-slate-400',
    };
  }

  const days = getDaysRemaining(nextRenewalDate, timezone);
  if (days < 0) {
    return {
      level: 'overdue',
      label: `${Math.abs(days)}d overdue`,
      daysRemaining: days,
      textClass: 'text-red-600 dark:text-red-400',
      dotClass: 'bg-red-500',
    };
  }
  if (days === 0) {
    return {
      level: 'today',
      label: 'Due today',
      daysRemaining: 0,
      textClass: 'text-red-600 dark:text-red-400',
      dotClass: 'bg-red-500',
    };
  }
  if (days === 1) {
    return {
      level: 'critical',
      label: 'Tomorrow',
      daysRemaining: 1,
      textClass: 'text-orange-600 dark:text-orange-400',
      dotClass: 'bg-orange-500',
    };
  }
  if (days <= 3) {
    return {
      level: 'critical',
      label: `In ${days} days`,
      daysRemaining: days,
      textClass: 'text-orange-600 dark:text-orange-400',
      dotClass: 'bg-orange-500',
    };
  }
  if (days <= 7) {
    return {
      level: 'soon',
      label: `In ${days} days`,
      daysRemaining: days,
      textClass: 'text-amber-600 dark:text-amber-400',
      dotClass: 'bg-amber-500',
    };
  }
  return {
    level: 'upcoming',
    label: `In ${days} days`,
    daysRemaining: days,
    textClass: 'text-emerald-600 dark:text-emerald-400',
    dotClass: 'bg-emerald-500',
  };
}

export interface ScheduledReminderPreview {
  key: string;
  reminderType: 'preset_days' | 'custom_days' | 'custom_datetime';
  daysBefore: number | null;
  scheduledDateTime: Date;
  label: string;
  repeatEveryCycle: boolean;
  status: 'scheduled' | 'skipped';
  reason?: string;
}

/**
 * Computes the exact scheduled reminder preview & backend scheduling entries
 * from a subscription's renewal date and reminder preferences.
 * Prevents duplicates, skips past reminders, and prevents reminders after the renewal date.
 */
export function buildReminderSchedule(
  nextRenewalDate: string,
  preferences: ReminderPreferences,
  now = new Date(),
): ScheduledReminderPreview[] {
  const tz = preferences.timezone || DEFAULT_TIMEZONE;
  const time = preferences.notificationTime || DEFAULT_REMINDER_TIME;
  const renewalEndInstant = localDateTimeToUtc(nextRenewalDate, '23:59', tz);

  const items: ScheduledReminderPreview[] = [];
  const seenKeys = new Set<string>();

  const relativeDays: Array<{ days: number; type: 'preset_days' | 'custom_days' }> = [];
  for (const d of preferences.presetDays ?? []) {
    if (Number.isInteger(d) && d >= 0) {
      relativeDays.push({ days: d, type: 'preset_days' });
    }
  }
  for (const d of preferences.customDays ?? []) {
    if (Number.isInteger(d) && d >= 0 && !(preferences.presetDays ?? []).includes(d)) {
      relativeDays.push({ days: d, type: 'custom_days' });
    }
  }

  for (const entry of relativeDays) {
    const dedupeKey = `rel:${nextRenewalDate}:${entry.days}:${time}:${tz}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const targetDate = addDaysToDateOnly(nextRenewalDate, -entry.days);
    const scheduled = localDateTimeToUtc(targetDate, time, tz);
    const label =
      entry.days === 0
        ? 'Renewal day'
        : entry.days === 1
          ? '1 day remaining'
          : `${entry.days} days remaining`;

    if (scheduled.getTime() <= now.getTime()) {
      items.push({
        key: dedupeKey,
        reminderType: entry.type,
        daysBefore: entry.days,
        scheduledDateTime: scheduled,
        label,
        repeatEveryCycle: true,
        status: 'skipped',
        reason: 'This reminder time has already passed.',
      });
    } else if (scheduled.getTime() > renewalEndInstant.getTime()) {
      items.push({
        key: dedupeKey,
        reminderType: entry.type,
        daysBefore: entry.days,
        scheduledDateTime: scheduled,
        label,
        repeatEveryCycle: true,
        status: 'skipped',
        reason: 'Reminder falls after the renewal date.',
      });
    } else {
      items.push({
        key: dedupeKey,
        reminderType: entry.type,
        daysBefore: entry.days,
        scheduledDateTime: scheduled,
        label,
        repeatEveryCycle: true,
        status: 'scheduled',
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
    const label =
      custom.label?.trim() ||
      (daysBefore === 0
        ? 'Custom reminder on renewal day'
        : daysBefore > 0
          ? `Custom reminder (${daysBefore}d before)`
          : 'Custom reminder');

    if (scheduled.getTime() <= now.getTime()) {
      items.push({
        key: dedupeKey,
        reminderType: 'custom_datetime',
        daysBefore: daysBefore >= 0 ? daysBefore : null,
        scheduledDateTime: scheduled,
        label,
        repeatEveryCycle: Boolean(custom.repeatEveryCycle),
        status: 'skipped',
        reason: 'Selected date and time is in the past.',
      });
    } else if (scheduled.getTime() > renewalEndInstant.getTime()) {
      items.push({
        key: dedupeKey,
        reminderType: 'custom_datetime',
        daysBefore: null,
        scheduledDateTime: scheduled,
        label,
        repeatEveryCycle: Boolean(custom.repeatEveryCycle),
        status: 'skipped',
        reason: 'Custom reminder cannot be after the renewal date.',
      });
    } else {
      items.push({
        key: dedupeKey,
        reminderType: 'custom_datetime',
        daysBefore: daysBefore >= 0 ? daysBefore : null,
        scheduledDateTime: scheduled,
        label,
        repeatEveryCycle: Boolean(custom.repeatEveryCycle),
        status: 'scheduled',
      });
    }
  }

  return items.sort((a, b) => a.scheduledDateTime.getTime() - b.scheduledDateTime.getTime());
}

/**
 * Curated known service catalog for brand monogram colors & quick-add presets.
 * Zero fragile external logo hotlinks — clean deterministic brand identity badges.
 */
export interface BrandIdentity {
  bg: string;
  text: string;
  initials: string;
  defaultCategory?: string;
  defaultUrl?: string;
  defaultAmountRupees?: number;
  defaultCycle?: BillingCycle;
}

export const KNOWN_SERVICES: Record<string, BrandIdentity> = {
  netflix: { bg: '#E50914', text: '#FFFFFF', initials: 'N', defaultCategory: 'Entertainment', defaultUrl: 'https://www.netflix.com', defaultAmountRupees: 649, defaultCycle: 'monthly' },
  spotify: { bg: '#1DB954', text: '#FFFFFF', initials: 'S', defaultCategory: 'Music', defaultUrl: 'https://open.spotify.com', defaultAmountRupees: 119, defaultCycle: 'monthly' },
  'youtube premium': { bg: '#FF0000', text: '#FFFFFF', initials: 'YT', defaultCategory: 'Entertainment', defaultUrl: 'https://www.youtube.com/premium', defaultAmountRupees: 149, defaultCycle: 'monthly' },
  'chatgpt plus': { bg: '#10A37F', text: '#FFFFFF', initials: 'AI', defaultCategory: 'Artificial Intelligence', defaultUrl: 'https://chatgpt.com', defaultAmountRupees: 1999, defaultCycle: 'monthly' },
  'amazon prime': { bg: '#00A8E1', text: '#FFFFFF', initials: 'AP', defaultCategory: 'Shopping', defaultUrl: 'https://www.primevideo.com', defaultAmountRupees: 1499, defaultCycle: 'yearly' },
  'canva pro': { bg: '#00C4CC', text: '#FFFFFF', initials: 'C', defaultCategory: 'Productivity', defaultUrl: 'https://www.canva.com', defaultAmountRupees: 499, defaultCycle: 'monthly' },
  'google one': { bg: '#2563EB', text: '#FFFFFF', initials: 'G1', defaultCategory: 'Cloud Storage', defaultUrl: 'https://one.google.com', defaultAmountRupees: 130, defaultCycle: 'monthly' },
  'microsoft 365': { bg: '#D83B01', text: '#FFFFFF', initials: 'M3', defaultCategory: 'Productivity', defaultUrl: 'https://www.microsoft.com/microsoft-365', defaultAmountRupees: 6199, defaultCycle: 'yearly' },
  'cloud storage': { bg: '#475569', text: '#FFFFFF', initials: 'CS', defaultCategory: 'Cloud Storage', defaultAmountRupees: 299, defaultCycle: 'monthly' },
  hotstar: { bg: '#1E3A8A', text: '#FFFFFF', initials: 'JH', defaultCategory: 'Entertainment', defaultUrl: 'https://www.hotstar.com', defaultAmountRupees: 1499, defaultCycle: 'yearly' },
  'apple music': { bg: '#FA243C', text: '#FFFFFF', initials: 'AM', defaultCategory: 'Music', defaultAmountRupees: 99, defaultCycle: 'monthly' },
  claude: { bg: '#D97757', text: '#FFFFFF', initials: 'CL', defaultCategory: 'Artificial Intelligence', defaultAmountRupees: 1850, defaultCycle: 'monthly' },
  notion: { bg: '#0F172A', text: '#FFFFFF', initials: 'NO', defaultCategory: 'Productivity', defaultUrl: 'https://www.notion.so', defaultAmountRupees: 850, defaultCycle: 'monthly' },
  figma: { bg: '#7C3AED', text: '#FFFFFF', initials: 'FG', defaultCategory: 'Software', defaultUrl: 'https://www.figma.com', defaultAmountRupees: 1200, defaultCycle: 'monthly' },
  'github copilot': { bg: '#24292F', text: '#FFFFFF', initials: 'GH', defaultCategory: 'Artificial Intelligence', defaultUrl: 'https://github.com/features/copilot', defaultAmountRupees: 850, defaultCycle: 'monthly' },
  icloud: { bg: '#3B82F6', text: '#FFFFFF', initials: 'iC', defaultCategory: 'Cloud Storage', defaultAmountRupees: 75, defaultCycle: 'monthly' },
  gym: { bg: '#16A34A', text: '#FFFFFF', initials: 'GY', defaultCategory: 'Fitness', defaultAmountRupees: 1500, defaultCycle: 'monthly' },
};

export function getBrandIdentity(name: string): BrandIdentity {
  const normalized = name.trim().toLowerCase();
  for (const [key, identity] of Object.entries(KNOWN_SERVICES)) {
    if (normalized === key || normalized.includes(key)) {
      return identity;
    }
  }
  const palette = ['#2563EB', '#7C3AED', '#0D9488', '#D97706', '#DC2626', '#4F46E5', '#0284C7', '#334155'];
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) % palette.length;
  }
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = words.length >= 2
    ? `${words[0][0]}${words[1][0]}`.toUpperCase()
    : name.trim().slice(0, 2).toUpperCase() || 'SR';
  return {
    bg: palette[Math.abs(hash) % palette.length],
    text: '#FFFFFF',
    initials,
  };
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSafeAppBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return '';
}

export function buildSampleSubscriptionsData(timezone = DEFAULT_TIMEZONE): Array<{
  subscriptionName: string;
  websiteUrl: string;
  amountPaise: number;
  currency: string;
  billingCycle: BillingCycle;
  category: string;
  nextRenewalDate: string;
  paymentMethod: 'UPI' | 'Credit Card' | 'Debit Card' | 'Net Banking' | 'Other';
  autoRenewal: boolean;
  notes: string;
}> {
  const today = getTodayInTimezone(timezone);
  return [
    {
      subscriptionName: 'Netflix',
      websiteUrl: 'https://www.netflix.com',
      amountPaise: 64900,
      currency: 'INR',
      billingCycle: 'monthly',
      category: 'Entertainment',
      nextRenewalDate: addDaysToDateOnly(today, 2),
      paymentMethod: 'UPI',
      autoRenewal: true,
      notes: 'Standard 1080p HD plan (sample data)',
    },
    {
      subscriptionName: 'Spotify',
      websiteUrl: 'https://open.spotify.com',
      amountPaise: 11900,
      currency: 'INR',
      billingCycle: 'monthly',
      category: 'Music',
      nextRenewalDate: addDaysToDateOnly(today, 0),
      paymentMethod: 'UPI',
      autoRenewal: true,
      notes: 'Individual monthly plan (sample data)',
    },
    {
      subscriptionName: 'Amazon Prime',
      websiteUrl: 'https://www.primevideo.com',
      amountPaise: 149900,
      currency: 'INR',
      billingCycle: 'yearly',
      category: 'Shopping',
      nextRenewalDate: addDaysToDateOnly(today, 5),
      paymentMethod: 'Credit Card',
      autoRenewal: true,
      notes: 'Annual Prime membership (sample data)',
    },
    {
      subscriptionName: 'YouTube Premium',
      websiteUrl: 'https://www.youtube.com/premium',
      amountPaise: 14900,
      currency: 'INR',
      billingCycle: 'monthly',
      category: 'Entertainment',
      nextRenewalDate: addDaysToDateOnly(today, 1),
      paymentMethod: 'UPI',
      autoRenewal: true,
      notes: 'Ad-free videos and YouTube Music (sample data)',
    },
    {
      subscriptionName: 'ChatGPT Plus',
      websiteUrl: 'https://chatgpt.com',
      amountPaise: 199900,
      currency: 'INR',
      billingCycle: 'monthly',
      category: 'Artificial Intelligence',
      nextRenewalDate: addDaysToDateOnly(today, 3),
      paymentMethod: 'Credit Card',
      autoRenewal: true,
      notes: 'Work & research assistant (sample data)',
    },
    {
      subscriptionName: 'Canva Pro',
      websiteUrl: 'https://www.canva.com',
      amountPaise: 49900,
      currency: 'INR',
      billingCycle: 'monthly',
      category: 'Productivity',
      nextRenewalDate: addDaysToDateOnly(today, 7),
      paymentMethod: 'Debit Card',
      autoRenewal: true,
      notes: 'Design templates & brand kit (sample data)',
    },
    {
      subscriptionName: 'Google One',
      websiteUrl: 'https://one.google.com',
      amountPaise: 13000,
      currency: 'INR',
      billingCycle: 'monthly',
      category: 'Cloud Storage',
      nextRenewalDate: addDaysToDateOnly(today, 12),
      paymentMethod: 'UPI',
      autoRenewal: true,
      notes: '100 GB cloud backup (sample data)',
    },
    {
      subscriptionName: 'Microsoft 365',
      websiteUrl: 'https://www.microsoft.com/microsoft-365',
      amountPaise: 619900,
      currency: 'INR',
      billingCycle: 'yearly',
      category: 'Productivity',
      nextRenewalDate: addDaysToDateOnly(today, 20),
      paymentMethod: 'Credit Card',
      autoRenewal: false,
      notes: 'Personal annual license (sample data)',
    },
    {
      subscriptionName: 'Cloud Storage',
      websiteUrl: 'https://cloud.example.com',
      amountPaise: 29900,
      currency: 'INR',
      billingCycle: 'monthly',
      category: 'Cloud Storage',
      nextRenewalDate: addDaysToDateOnly(today, 30),
      paymentMethod: 'Net Banking',
      autoRenewal: false,
      notes: 'Secondary backup vault (sample data)',
    },
  ];
}
