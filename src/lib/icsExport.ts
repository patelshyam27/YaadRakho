import type { SubscriptionItem } from '../shared/types.ts';
import { formatCurrencyFromPaise } from '../shared/calculations.ts';

function escapeIcsText(val: string): string {
  return val
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function downloadSubscriptionIcs(sub: SubscriptionItem): void {
  const cleanDate = sub.nextRenewalDate.replace(/-/g, '');
  const [y, m, d] = sub.nextRenewalDate.split('-').map(Number);
  const nextDay = new Date(Date.UTC(y, m - 1, d + 1));
  const endStr = `${nextDay.getUTCFullYear()}${String(nextDay.getUTCMonth() + 1).padStart(2, '0')}${String(nextDay.getUTCDate()).padStart(2, '0')}`;
  const rrule = sub.billingCycle === 'yearly' ? 'FREQ=YEARLY' : 'FREQ=MONTHLY';
  const amountText = formatCurrencyFromPaise(sub.amountPaise, sub.currency);
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//YaadRakho//Subscription Renewal//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:yaadrakho-sub-${sub.id}-${cleanDate}@yaadrakho.local`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART;VALUE=DATE:${cleanDate}`,
    `DTEND;VALUE=DATE:${endStr}`,
    `RRULE:${rrule}`,
    `SUMMARY:${escapeIcsText(`${sub.subscriptionName} Renewal (${amountText})`)}`,
    `DESCRIPTION:${escapeIcsText(`Category: ${sub.category}\nAmount: ${amountText} (${sub.billingCycle})\nTracked by YaadRakho`)}`,
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`${sub.subscriptionName} renews tomorrow (${amountText})`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = sub.subscriptionName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'renewal';
  a.href = url;
  a.download = `yaadrakho-${safeName}-renewal.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
