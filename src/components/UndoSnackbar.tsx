import React, { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';

export function UndoSnackbar({
  label,
  durationMs = 5000,
  onUndo,
  onDismiss,
}: {
  label: string | null;
  durationMs?: number;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  const [pct, setPct] = useState(100);

  useEffect(() => {
    if (!label) return;
    setPct(100);
    const start = Date.now();
    const tick = setInterval(() => {
      const elapsed = Date.now() - start;
      const next = Math.max(0, 100 - (elapsed / durationMs) * 100);
      setPct(next);
      if (elapsed >= durationMs) {
        clearInterval(tick);
        onDismiss();
      }
    }, 50);
    return () => clearInterval(tick);
  }, [label, durationMs, onDismiss]);

  if (!label) return null;

  return (
    <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-[95] w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-slate-900 dark:bg-slate-800 text-white shadow-2xl border border-slate-700 overflow-hidden no-print">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <p className="text-xs font-medium truncate">{label}</p>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            Undo
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="p-1 text-slate-400 hover:text-white"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="h-1 w-full bg-slate-800">
        <div
          className="h-full bg-amber-400 transition-[width] duration-75 linear"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
