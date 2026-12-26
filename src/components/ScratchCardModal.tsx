import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Award, BarChart3, RotateCcw, Share2, X } from 'lucide-react';
import { formatCurrencyFromPaise } from '../shared/calculations.ts';
import type { ExpenseDashboardSummary } from '../shared/types.ts';
import { loadGraveyard, loadSavingsGoals } from '../lib/extrasStore.ts';
import { soundManager } from '../lib/soundManager.ts';
import { voiceReactionManager } from '../lib/voiceReactionManager.ts';
import { useExperience } from './ExperienceProvider.tsx';

interface ScratchCardModalProps {
  open: boolean;
  onClose: () => void;
  summary: ExpenseDashboardSummary;
  expenseCount: number;
  streakDays: number;
  userName?: string;
  onViewReport: () => void;
}

interface RewardCard {
  badge: string;
  emoji: string;
  headline: string;
  subtitle: string;
  amountLabel: string;
  amountValue: string;
  xp: number;
  positive: boolean;
}

function computeReward(
  summary: ExpenseDashboardSummary,
  expenseCount: number,
  streakDays: number,
  userName?: string,
): RewardCard {
  const name = (userName || 'Champion').trim().split(' ')[0].toUpperCase();
  const goals = loadSavingsGoals();
  const goalAchieved = goals.some((g) => g.targetPaise > 0 && g.savedPaise >= g.targetPaise);
  const graveyard = loadGraveyard();

  if (summary.monthlyBudgetPaise > 0 && summary.remainingBudgetPaise >= 0 && expenseCount >= 1) {
    return {
      badge: 'Budget Champion',
      emoji: '🏆',
      headline: `CONGRATULATIONS ${name}!`,
      subtitle: 'You stayed within your monthly spending limit!',
      amountLabel: 'Monthly Budget Remaining',
      amountValue: formatCurrencyFromPaise(summary.remainingBudgetPaise, summary.currency),
      xp: 100,
      positive: true,
    };
  }
  if (streakDays >= 30) {
    return {
      badge: 'Financial Legend',
      emoji: '👑',
      headline: `LEGENDARY ${name}!`,
      subtitle: `${streakDays}-day tracking streak unlocked!`,
      amountLabel: 'Tracking Consistency',
      amountValue: `${streakDays} Days`,
      xp: 250,
      positive: true,
    };
  }
  if (goalAchieved) {
    return {
      badge: 'Golden Trophy',
      emoji: '🥇',
      headline: `GOAL CRUSHED, ${name}!`,
      subtitle: 'You achieved a personal savings goal!',
      amountLabel: 'Goal Milestone',
      amountValue: '100% Complete',
      xp: 150,
      positive: true,
    };
  }
  if (graveyard.length > 0) {
    const savedYearly = graveyard.reduce((acc, item) => acc + item.monthlyEquivalentPaise * 12, 0);
    return {
      badge: 'Smart Saver Badge',
      emoji: '✂️',
      headline: `SMART MOVE, ${name}!`,
      subtitle: `Cancelled ${graveyard.length} unused subscription(s)!`,
      amountLabel: 'Estimated Yearly Savings',
      amountValue: formatCurrencyFromPaise(savedYearly, summary.currency),
      xp: 120,
      positive: true,
    };
  }
  if (streakDays >= 7) {
    return {
      badge: 'Consistency Badge',
      emoji: '🔥',
      headline: `ON FIRE, ${name}!`,
      subtitle: '7+ days of consistent expense tracking!',
      amountLabel: 'Current Streak',
      amountValue: `${streakDays} Days`,
      xp: 90,
      positive: true,
    };
  }
  if (expenseCount >= 1) {
    return {
      badge: 'Beginner Badge',
      emoji: '🪙',
      headline: `NICE START, ${name}!`,
      subtitle:
        summary.monthlyBudgetPaise > 0 && summary.remainingBudgetPaise < 0
          ? 'Track tightly next cycle to bounce back under budget!'
          : 'You recorded your expenses and took control of your money!',
      amountLabel:
        summary.monthlyBudgetPaise > 0 ? 'Budget Status' : 'Expenses Recorded',
      amountValue:
        summary.monthlyBudgetPaise > 0
          ? formatCurrencyFromPaise(summary.remainingBudgetPaise, summary.currency)
          : `${expenseCount} logged`,
      xp: 50,
      positive: summary.monthlyBudgetPaise <= 0 || summary.remainingBudgetPaise >= 0,
    };
  }
  return {
    badge: 'Saver Starter',
    emoji: '🎟️',
    headline: `READY, ${name}?`,
    subtitle: 'Add your first expense to start unlocking virtual badges!',
    amountLabel: 'Next Milestone',
    amountValue: 'First Expense',
    xp: 25,
    positive: true,
  };
}

export function ScratchCardModal({
  open,
  onClose,
  summary,
  expenseCount,
  streakDays,
  userName,
  onViewReport,
}: ScratchCardModalProps) {
  const { spawnConfetti, playSound } = useExperience();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchingRef = useRef(false);
  const lastSoundRef = useRef(0);
  const [percentScratched, setPercentScratched] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [resetKey, setResetKey] = useState(0);

  const reward = useMemo(
    () => computeReward(summary, expenseCount, streakDays, userName),
    [summary, expenseCount, streakDays, userName],
  );

  useEffect(() => {
    if (!open) return;
    setPercentScratched(0);
    setRevealed(false);
    setCopied(false);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.globalCompositeOperation = 'source-over';

    // Metallic brushed gold coating
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#FDE047');
    grad.addColorStop(0.28, '#EAB308');
    grad.addColorStop(0.5, '#FEF08A');
    grad.addColorStop(0.75, '#CA8A04');
    grad.addColorStop(1, '#FACC15');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle sparkle dots
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 42; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Coating label
    ctx.fillStyle = '#713F12';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🎟️ SCRATCH HERE', w / 2, h / 2 - 12);
    ctx.font = '600 12px sans-serif';
    ctx.fillStyle = '#854D0E';
    ctx.fillText('Reveal Your Financial Achievement!', w / 2, h / 2 + 12);
    ctx.font = '500 10px sans-serif';
    ctx.fillText('Drag finger or mouse across gold foil', w / 2, h / 2 + 34);
  }, [open, resetKey]);

  const computeClearedPct = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let cleared = 0;
    const totalPixels = img.length / 16; // sample every 4th pixel for speed
    for (let i = 3; i < img.length; i += 16) {
      if (img[i] < 128) cleared++;
    }
    return Math.min(100, Math.round((cleared / totalPixels) * 100));
  };

  const scratchAt = (clientX: number, clientY: number) => {
    if (revealed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fill();

    const now = Date.now();
    if (now - lastSoundRef.current > 110) {
      lastSoundRef.current = now;
      soundManager.play('scratch');
      const pct = computeClearedPct(canvas);
      setPercentScratched(pct);
      if (pct >= 60) {
        setRevealed(true);
        setPercentScratched(100);
        if (reward.positive) {
          spawnConfetti();
          playSound('celebration');
        } else {
          playSound('softPop');
        }
        voiceReactionManager.reactScratchCard(userName, reward.positive);
      }
    }
  };

  const handleShare = async () => {
    const text = `🎉 ${reward.headline}\n${reward.emoji} ${reward.badge} (+${reward.xp} XP)\n${reward.amountLabel}: ${reward.amountValue}\nTracked with YaadRakho`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: 'YaadRakho Achievement', text });
        return;
      } catch {
        // fallback copy
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[97] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-amber-300/60 dark:border-amber-700/50 shadow-2xl p-5 space-y-4"
            role="dialog"
            aria-label="Golden Scratch Card"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500" />
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Golden Scratch Card
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {revealed ? 'Milestone revealed!' : `${percentScratched}% scratched (60% reveals)`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close scratch card"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Card Stack */}
            <div className="relative h-[220px] w-full rounded-2xl overflow-hidden border-2 border-amber-400 shadow-lg bg-gradient-to-br from-amber-50 via-yellow-50 to-emerald-50 dark:from-slate-800 dark:via-slate-900 dark:to-emerald-950/60">
              {/* Hidden Revealed Achievement Underneath */}
              <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center space-y-1.5">
                <p className="text-[11px] font-black tracking-wider text-amber-600 dark:text-amber-400">
                  🎉 {reward.headline}
                </p>
                <p className="text-3xl font-mono font-black tabular-nums text-slate-900 dark:text-white">
                  {reward.amountValue}
                </p>
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {reward.amountLabel}
                </p>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700 text-xs font-extrabold text-amber-800 dark:text-amber-300 mt-1">
                  <span>{reward.emoji}</span>
                  <span>{reward.badge}</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 pt-0.5">
                  {reward.subtitle}
                </p>
                <p className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  ⭐ +{reward.xp} XP
                </p>
              </div>

              {/* Scratchable Gold Foil Canvas */}
              {!revealed && (
                <canvas
                  ref={canvasRef}
                  width={340}
                  height={220}
                  onPointerDown={(e) => {
                    scratchingRef.current = true;
                    (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
                    scratchAt(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (!scratchingRef.current) return;
                    scratchAt(e.clientX, e.clientY);
                  }}
                  onPointerUp={() => {
                    scratchingRef.current = false;
                  }}
                  onPointerCancel={() => {
                    scratchingRef.current = false;
                  }}
                  className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
                />
              )}
            </div>

            <p className="text-[10px] text-center text-slate-400">
              Virtual badges &amp; XP only. Savings reflect your recorded budget data.
            </p>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleShare()}
                className="interactive-press flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold"
              >
                <Share2 className="w-3.5 h-3.5" /> {copied ? 'Copied!' : 'Share Badge'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewReport();
                }}
                className="interactive-press flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
              >
                <BarChart3 className="w-3.5 h-3.5" /> View Report
              </button>
            </div>

            {revealed && (
              <button
                type="button"
                onClick={() => setResetKey((k) => k + 1)}
                className="w-full flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              >
                <RotateCcw className="w-3 h-3" /> Scratch Again
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
