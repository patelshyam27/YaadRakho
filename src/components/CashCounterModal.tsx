import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, X } from 'lucide-react';
import { formatCurrencyFromPaise } from '../shared/calculations.ts';
import { soundManager } from '../lib/soundManager.ts';
import { voiceReactionManager } from '../lib/voiceReactionManager.ts';

export interface CashCounterData {
  id: string;
  amountPaise: number;
  label: string;
  mode: 'income' | 'expense';
  currency?: string;
}

interface CashCounterModalProps {
  data: CashCounterData | null;
  onDismiss: () => void;
}

function chooseDenomination(rupees: number): number {
  if (rupees >= 500) return 500;
  if (rupees >= 200) return 200;
  if (rupees >= 100) return 100;
  if (rupees >= 50) return 50;
  return 10;
}

export function CashCounterModal({ data, onDismiss }: CashCounterModalProps) {
  const [displayPaise, setDisplayPaise] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!data) return;
    setDisplayPaise(0);
    setDone(false);

    const target = Math.max(0, data.amountPaise);
    const duration = 1150;
    const start = performance.now();
    soundManager.play('cashCount');

    let raf = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayPaise(Math.round(target * eased));
      if (progress < 1) {
        raf = window.requestAnimationFrame(step);
      } else {
        setDone(true);
        soundManager.play('successChime');
        voiceReactionManager.reactCashCounter(data.mode);
      }
    };
    raf = window.requestAnimationFrame(step);

    return () => window.cancelAnimationFrame(raf);
  }, [data?.id]);

  const cur = data?.currency || 'INR';
  const rupees = data ? Math.max(0, data.amountPaise / 100) : 0;
  const denom = chooseDenomination(rupees);
  const totalNotes = Math.max(1, Math.round(rupees / denom));
  const currentNotes = Math.min(totalNotes, Math.max(0, Math.round((displayPaise / 100) / denom)));

  return (
    <AnimatePresence>
      {data && (
        <motion.div
          key={data.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[97] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
          onClick={onDismiss}
        >
          <motion.div
            initial={{ scale: 0.9, y: 24 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-slate-800 to-slate-950 border-2 border-slate-700 shadow-2xl p-5 text-white space-y-4"
            role="dialog"
            aria-label="Digital Cash Counting Machine"
          >
            {/* Header & LED */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className={`w-3 h-3 rounded-full bg-emerald-400 ${done ? 'shadow-[0_0_10px_rgba(16,185,129,0.95)]' : 'atm-led-blink'}`}
                />
                <div>
                  <p className="text-[10px] font-mono font-bold tracking-[0.18em] uppercase text-emerald-400">
                    {done ? 'Count Complete' : 'Counting Notes...'}
                  </p>
                  <p className="text-xs font-bold text-slate-200 truncate max-w-[200px]">
                    {data.label}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Close cash counter"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Digital LED Counter Screen */}
            <div className="rounded-2xl bg-black border border-emerald-500/40 px-4 py-3.5 shadow-inner text-center">
              <p className="text-[10px] font-mono uppercase tracking-widest text-emerald-500/80">
                Digital Total
              </p>
              <p className="text-3xl sm:text-4xl font-mono font-black tabular-nums text-emerald-400 tracking-tight mt-0.5 drop-shadow-[0_0_10px_rgba(16,185,129,0.5)]">
                {formatCurrencyFromPaise(displayPaise, cur)}
              </p>
            </div>

            {/* Animated Roller & Note Bundle Slot */}
            <div className="relative h-24 rounded-2xl bg-slate-900/90 border border-slate-700/80 flex items-center justify-center gap-6 overflow-hidden px-4">
              {/* Feed Hopper */}
              <div className="relative w-28 h-16 flex items-center justify-center">
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-2 bg-slate-700 rounded-full" />
                {!done ? (
                  [0, 1, 2].map((i) => (
                    <div
                      key={i}
                      style={{ animationDelay: `${i * 0.08}s` }}
                      className={`cash-note-whip absolute w-24 h-11 rounded-md border-2 flex items-center justify-between px-2 text-[10px] font-mono font-black shadow-md ${
                        data.mode === 'income'
                          ? 'bg-emerald-100 border-emerald-600 text-emerald-900'
                          : 'bg-amber-100 border-amber-600 text-amber-900'
                      }`}
                    >
                      <span>₹</span>
                      <span>₹{denom}</span>
                      <span>₹</span>
                    </div>
                  ))
                ) : (
                  <motion.div
                    initial={{ scale: 0.75, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="relative"
                  >
                    <div className="w-24 h-12 rounded-md bg-emerald-200 border-2 border-emerald-700 shadow-lg translate-y-1 translate-x-1" />
                    <div className="absolute inset-0 w-24 h-12 rounded-md bg-emerald-100 border-2 border-emerald-600 shadow-md flex items-center justify-between px-2 text-emerald-900 font-mono font-black text-xs">
                      <span>₹{denom}</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-300 text-[9px] text-amber-950">
                        BUNDLE
                      </span>
                    </div>
                  </motion.div>
                )}
              </div>

              <div className="text-left">
                <p className="text-[10px] uppercase tracking-wider text-slate-400 font-mono">
                  Notes
                </p>
                <p className="text-2xl font-mono font-black tabular-nums text-white">
                  {currentNotes}
                </p>
                <p className="text-[10px] text-emerald-400 font-mono">
                  × ₹{denom}
                </p>
              </div>
            </div>

            {/* Structured Machine Display */}
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 divide-y divide-slate-800 text-xs font-mono">
              <div className="flex justify-between px-3 py-2">
                <span className="text-slate-400">Amount</span>
                <span className="font-bold text-white">{formatCurrencyFromPaise(data.amountPaise, cur)}</span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-slate-400">Illustrative Denom.</span>
                <span className="font-bold text-amber-300">₹{denom}</span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="text-slate-400">Notes Counted</span>
                <span className="font-bold text-white">{totalNotes}</span>
              </div>
              <div className="flex justify-between px-3 py-2 items-center">
                <span className="text-slate-400">Status</span>
                <span className={`font-bold inline-flex items-center gap-1 ${done ? 'text-emerald-400' : 'text-amber-300'}`}>
                  {done ? <><CheckCircle2 className="w-3.5 h-3.5" /> Completed</> : 'Counting...'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onDismiss}
              className="interactive-press w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
            >
              Done
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
