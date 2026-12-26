import React, { useMemo, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { formatCurrencyFromPaise, formatReadableShortDate } from '../shared/calculations.ts';
import type { ExpenseItem } from '../shared/types.ts';

export function CategoryHeatmap({
  expenses,
  timezone,
}: {
  expenses: ExpenseItem[];
  timezone: string;
}) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const days = useMemo(() => {
    const now = new Date();
    const tzNow = new Date(now.toLocaleString('en-US', { timeZone: timezone || 'Asia/Kolkata' }));
    const totals = new Map<string, { total: number; items: ExpenseItem[] }>();
    for (const exp of expenses) {
      const prev = totals.get(exp.expenseDate) ?? { total: 0, items: [] };
      prev.total += exp.amountPaise;
      prev.items.push(exp);
      totals.set(exp.expenseDate, prev);
    }

    const list: Array<{ date: string; dayNum: number; totalPaise: number; items: ExpenseItem[] }> = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(tzNow);
      d.setDate(tzNow.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const bucket = totals.get(iso);
      list.push({
        date: iso,
        dayNum: d.getDate(),
        totalPaise: bucket?.total ?? 0,
        items: bucket?.items ?? [],
      });
    }
    return list;
  }, [expenses, timezone]);

  const maxSpend = useMemo(
    () => Math.max(1, ...days.map((d) => d.totalPaise)),
    [days],
  );

  const selectedDay = useMemo(
    () => days.find((d) => d.date === selectedDate) ?? null,
    [days, selectedDate],
  );

  const getCellClass = (totalPaise: number, isSelected: boolean): string => {
    const base = isSelected ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-900 scale-105' : '';
    if (totalPaise === 0) return `bg-slate-100 dark:bg-slate-800/80 text-slate-400 ${base}`;
    const ratio = totalPaise / maxSpend;
    if (ratio < 0.25) return `bg-emerald-200 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200 ${base}`;
    if (ratio < 0.5) return `bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 ${base}`;
    if (ratio < 0.8) return `bg-orange-400 dark:bg-orange-600/80 text-white ${base}`;
    return `bg-rose-500 dark:bg-rose-600 text-white ${base}`;
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <CalendarDays className="w-4 h-4 text-blue-500" />
            30-Day Spending Heatmap
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Darker tiles mean higher spending. Tap any day to see what you spent.
          </p>
        </div>
        <div className="flex items-center gap-1 text-[10px] text-slate-500">
          <span>Zero</span>
          <span className="w-3 h-3 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
          <span className="w-3 h-3 rounded bg-emerald-200 dark:bg-emerald-900/60" />
          <span className="w-3 h-3 rounded bg-amber-200 dark:bg-amber-900/60" />
          <span className="w-3 h-3 rounded bg-orange-400" />
          <span className="w-3 h-3 rounded bg-rose-500" />
          <span>High</span>
        </div>
      </div>

      <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
        {days.map((d) => {
          const isSelected = selectedDate === d.date;
          return (
            <button
              key={d.date}
              type="button"
              onClick={() => setSelectedDate(isSelected ? null : d.date)}
              title={`${formatReadableShortDate(d.date)}: ${formatCurrencyFromPaise(d.totalPaise)}`}
              className={`interactive-press aspect-square rounded-lg flex flex-col items-center justify-center text-[11px] font-bold transition-transform cursor-pointer ${getCellClass(d.totalPaise, isSelected)}`}
            >
              <span>{d.dayNum}</span>
            </button>
          );
        })}
      </div>

      {selectedDay && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-slate-900 dark:text-white">
              {formatReadableShortDate(selectedDay.date)}
            </span>
            <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
              {formatCurrencyFromPaise(selectedDay.totalPaise)}
            </span>
          </div>
          {selectedDay.items.length === 0 ? (
            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              Zero-spend day! Nice discipline.
            </p>
          ) : (
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {selectedDay.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span className="truncate">{item.title} · <span className="text-slate-400">{item.category}</span></span>
                  <span className="font-mono font-semibold shrink-0 ml-2">{formatCurrencyFromPaise(item.amountPaise)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
