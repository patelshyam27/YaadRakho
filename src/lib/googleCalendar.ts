import { formatCurrencyFromPaise } from '../shared/calculations.ts';
import type { SubscriptionItem, UserProfile } from '../shared/types.ts';

const GCAL_API_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const MAX_GCAL_REMINDER_MINUTES = 40_320; // Google Calendar API max = 4 weeks (28 days)

export type ReminderPresetMode = 'plan' | '1d_same' | '7d_1d_same';

export interface GoogleCalendarSyncOptions {
  recurring: boolean;
  reminderMode: ReminderPresetMode;
}

export interface GoogleCalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  htmlLink?: string;
  status?: string;
  start?: {
    date?: string;
    dateTime?: string;
    timeZone?: string;
  };
  extendedProperties?: {
    private?: Record<string, string>;
  };
}

export class CalendarAuthError extends Error {
  constructor(message = 'Your Google Calendar session expired. Please reconnect to continue.') {
    super(message);
    this.name = 'CalendarAuthError';
  }
}

async function gcalFetch<T>(
  accessToken: string,
  url: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    throw new CalendarAuthError();
  }
  if (res.status === 403) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    const reason = errBody.error?.message || '';
    if (reason.toLowerCase().includes('insufficient') || reason.toLowerCase().includes('scope')) {
      throw new CalendarAuthError(
        'Calendar permission is missing. Please reconnect Google Calendar and allow event access.',
      );
    }
    throw new Error(reason || 'Google Calendar denied this request.');
  }
  if (res.status === 204) {
    return undefined as T;
  }
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(errBody.error?.message || `Google Calendar error (${res.status}).`);
  }
  return (await res.json()) as T;
}

/**
 * Compute up to 5 popup notification offsets (Google Calendar limit) in minutes before the event.
 */
function buildReminderOverrides(
  sub: SubscriptionItem,
  profile: UserProfile,
  reminderMode: ReminderPresetMode,
): Array<{ method: 'popup'; minutes: number }> {
  let minuteSet = new Set<number>();

  if (reminderMode === '1d_same') {
    minuteSet.add(0);
    minuteSet.add(24 * 60);
  } else if (reminderMode === '7d_1d_same') {
    minuteSet.add(0);
    minuteSet.add(24 * 60);
    minuteSet.add(7 * 24 * 60);
  } else {
    // Use the subscription's configured days (or user defaults), capped to Google Calendar's 28-day max.
    const days = [
      ...(sub.reminderPreferences?.presetDays ?? []),
      ...(sub.reminderPreferences?.customDays ?? []),
    ];
    const sourceDays = days.length > 0 ? days : profile.defaultReminderDays?.length ? profile.defaultReminderDays : [7, 1, 0];
    for (const d of sourceDays) {
      if (!Number.isFinite(d) || d < 0) continue;
      const mins = Math.min(Math.round(d * 24 * 60), MAX_GCAL_REMINDER_MINUTES);
      minuteSet.add(mins);
    }
    if (minuteSet.size === 0) {
      minuteSet.add(0);
      minuteSet.add(24 * 60);
    }
  }

  return Array.from(minuteSet)
    .sort((a, b) => a - b)
    .slice(0, 5)
    .map((minutes) => ({ method: 'popup' as const, minutes }));
}

function addMinutesToTimeStr(dateStr: string, timeStr: string, addMinutes: number): string {
  const safeTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '09:00';
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = safeTime.split(':').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm + addMinutes));
  const outY = dt.getUTCFullYear();
  const outM = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const outD = String(dt.getUTCDate()).padStart(2, '0');
  const outH = String(dt.getUTCHours()).padStart(2, '0');
  const outMin = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${outY}-${outM}-${outD}T${outH}:${outMin}:00`;
}

export function buildEventPayload(
  sub: SubscriptionItem,
  profile: UserProfile,
  options: GoogleCalendarSyncOptions,
) {
  const amountLabel = formatCurrencyFromPaise(sub.amountPaise, sub.currency);
  const timeZone = sub.reminderPreferences?.timezone || profile.timezone || 'Asia/Kolkata';
  const notificationTime =
    sub.reminderPreferences?.notificationTime || profile.defaultReminderTime || '09:00';
  const safeTime = /^\d{2}:\d{2}$/.test(notificationTime) ? notificationTime : '09:00';

  const startLocal = `${sub.nextRenewalDate}T${safeTime}:00`;
  const endLocal = addMinutesToTimeStr(sub.nextRenewalDate, safeTime, 30);

  const lines = [
    `Subscription: ${sub.subscriptionName}`,
    `Amount: ${amountLabel} (${sub.billingCycle})`,
    `Category: ${sub.category}`,
    `Payment Method: ${sub.paymentMethod || 'Not specified'}`,
    `Auto-Renewal: ${sub.autoRenewal ? 'Enabled' : 'Disabled'}`,
    sub.notes ? `Notes: ${sub.notes}` : null,
    '',
    'Synced by YaadRakho — Smart Subscription Tracker & Renewal Alerts',
  ].filter((line): line is string => line !== null);

  const payload: Record<string, unknown> = {
    summary: `Renewal: ${sub.subscriptionName} (${amountLabel})`,
    description: lines.join('\n'),
    start: {
      dateTime: startLocal,
      timeZone,
    },
    end: {
      dateTime: endLocal,
      timeZone,
    },
    colorId: sub.billingCycle === 'yearly' ? '3' : '9',
    reminders: {
      useDefault: false,
      overrides: buildReminderOverrides(sub, profile, options.reminderMode),
    },
    extendedProperties: {
      private: {
        yaadrakhoApp: 'true',
        yaadrakhoSubId: String(sub.id),
      },
    },
  };

  if (options.recurring) {
    payload.recurrence = [
      sub.billingCycle === 'yearly' ? 'RRULE:FREQ=YEARLY' : 'RRULE:FREQ=MONTHLY',
    ];
  } else {
    payload.recurrence = [];
  }

  return payload;
}

export async function listSyncedYaadRakhoEvents(
  accessToken: string,
): Promise<GoogleCalendarEvent[]> {
  const params = new URLSearchParams({
    privateExtendedProperty: 'yaadrakhoApp=true',
    singleEvents: 'false',
    maxResults: '250',
  });
  const data = await gcalFetch<{ items?: GoogleCalendarEvent[] }>(
    accessToken,
    `${GCAL_API_BASE}?${params.toString()}`,
  );
  return (data.items ?? []).filter((evt) => evt.status !== 'cancelled');
}

export async function syncSubscriptionToCalendar(
  accessToken: string,
  sub: SubscriptionItem,
  profile: UserProfile,
  existingEvent: GoogleCalendarEvent | undefined,
  options: GoogleCalendarSyncOptions,
): Promise<{ event: GoogleCalendarEvent; action: 'created' | 'updated' }> {
  const body = JSON.stringify(buildEventPayload(sub, profile, options));

  if (existingEvent?.id) {
    const event = await gcalFetch<GoogleCalendarEvent>(
      accessToken,
      `${GCAL_API_BASE}/${encodeURIComponent(existingEvent.id)}`,
      { method: 'PATCH', body },
    );
    return { event, action: 'updated' };
  }

  const event = await gcalFetch<GoogleCalendarEvent>(accessToken, GCAL_API_BASE, {
    method: 'POST',
    body,
  });
  return { event, action: 'created' };
}

export async function deleteCalendarEvent(
  accessToken: string,
  eventId: string,
): Promise<void> {
  await gcalFetch<void>(
    accessToken,
    `${GCAL_API_BASE}/${encodeURIComponent(eventId)}`,
    { method: 'DELETE' },
  );
}
