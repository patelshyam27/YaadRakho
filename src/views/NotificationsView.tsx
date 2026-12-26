import React, { useState } from 'react';
import { Trash2, RefreshCw } from 'lucide-react';
import { formatDateTimeInTz } from '../shared/calculations.ts';
import type {
  NotificationHistoryItem,
  ReminderRecord,
  UserProfile,
} from '../shared/types.ts';

export function NotificationsView({
  profile,
  reminders,
  notifications,
  onDeleteReminder,
  onRefresh,
}: {
  profile: UserProfile;
  reminders: ReminderRecord[];
  notifications: NotificationHistoryItem[];
  onDeleteReminder: (id: number) => void;
  onRefresh: () => void;
}) {
  const [tab, setTab] = useState<'history' | 'scheduled'>('history');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            Notification History &amp; Queue
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Review every Telegram delivery result and manage upcoming scheduled reminders.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      <div className="inline-flex gap-1 p-1 rounded-xl bg-slate-200/60 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
            tab === 'history'
              ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Delivery History ({notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('scheduled')}
          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
            tab === 'scheduled'
              ? 'bg-white dark:bg-slate-900 text-slate-950 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Scheduled Queue ({reminders.length})
        </button>
      </div>

      {tab === 'history' ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          {notifications.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">
              No notifications have been sent yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.map((n) => (
                <div key={n.id} className="p-4 sm:p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {n.subscriptionName || n.notificationType}
                      <span className="ml-2 text-xs font-normal text-slate-500 capitalize">
                        · {n.notificationType.replace('_', ' ')}
                        {n.isDemo ? ' · Demo Test' : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="font-mono text-slate-500">
                        {formatDateTimeInTz(n.sentAt, profile.timezone)}
                      </span>
                      <span
                        className={`font-semibold capitalize ${
                          n.deliveryStatus === 'sent'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : n.deliveryStatus === 'failed'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {n.deliveryStatus}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap line-clamp-4 leading-relaxed">
                    {n.message}
                  </p>
                  {n.errorMessage && (
                    <p className="text-xs font-medium text-red-600 dark:text-red-400">
                      Error: {n.errorMessage}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          {reminders.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">
              No scheduled reminders in the queue.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 bg-slate-50/70 dark:bg-slate-800/40">
                    <th className="py-3 px-4 font-medium">Subscription</th>
                    <th className="py-3 px-4 font-medium">Scheduled Time</th>
                    <th className="py-3 px-4 font-medium">Type</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {reminders.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {r.subscriptionName}
                        {r.isDemo ? <span className="ml-1.5 text-violet-600 dark:text-violet-400 font-normal">· Demo</span> : null}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatDateTimeInTz(r.scheduledDateTime, profile.timezone)}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {r.label || r.reminderType.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold capitalize ${
                            r.status === 'sent'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : r.status === 'pending'
                                ? 'text-blue-600 dark:text-blue-400'
                                : r.status === 'failed'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-slate-500'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onDeleteReminder(r.id)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="Delete reminder"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
