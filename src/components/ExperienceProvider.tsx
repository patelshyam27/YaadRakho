import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Award, CalendarClock, Flame, RefreshCw, Sparkles, TrendingDown, X } from 'lucide-react';
import {
  loadExperiencePrefs,
  prefersSystemReducedMotion,
  saveExperiencePrefs,
  type ExperienceMode,
  type ExperiencePrefs,
} from '../lib/experience.ts';
import { soundManager, type SoundEffectName } from '../lib/soundManager.ts';
import { AtmReceiptModal, type AtmReceiptData } from './AtmReceiptModal.tsx';
import { MoneyAirplaneLayer, type AirplaneFlight } from './MoneyAirplaneLayer.tsx';
import { CashCounterModal, type CashCounterData } from './CashCounterModal.tsx';
import { CoinCursorTrail, triggerCoinBurst } from './CoinCursorTrail.tsx';

interface CoinParticle {
  id: string;
  startX: number; // vw %
  startY: number; // vh %
  dx: number;
  dy: number;
  delay: number;
  duration: number;
  size: number;
}

interface ConfettiParticle {
  id: string;
  x: number;
  color: string;
  dx: number;
  rotate: number;
  delay: number;
}

interface FloatingAmount {
  id: string;
  text: string;
  positive: boolean;
}

export interface ReactionPopup {
  id: string;
  variant: 'expense' | 'subscription' | 'delete' | 'renew' | 'budget' | 'achievement' | 'streak';
  title: string;
  amountLine?: string;
  detailLine?: string;
  funnyLine?: string;
  durationMs?: number;
}

export interface ExperienceContextValue {
  prefs: ExperiencePrefs;
  updatePrefs: (patch: Partial<ExperiencePrefs>) => void;
  setMode: (mode: ExperienceMode) => void;
  playSound: (name: SoundEffectName, force?: boolean) => void;
  spawnCoins: (opts?: { count?: number; mode?: 'out' | 'rain' }) => void;
  spawnConfetti: () => void;
  showFloatingAmount: (text: string, positive?: boolean) => void;
  showReaction: (popup: Omit<ReactionPopup, 'id'>) => void;
  showAtmReceipt: (receipt: Omit<AtmReceiptData, 'id'>) => void;
  launchAirplanes: (amountPaise: number, label: string) => void;
  showCashCounter: (data: Omit<CashCounterData, 'id'>) => void;
  coinBurst: (mode: 'scatter' | 'attract' | 'shower', x?: number, y?: number) => void;
  setOverspending: (flag: boolean) => void;
}

const ExperienceContext = createContext<ExperienceContextValue | null>(null);

export function useExperience(): ExperienceContextValue {
  const ctx = useContext(ExperienceContext);
  if (!ctx) {
    throw new Error('useExperience must be used inside ExperienceProvider');
  }
  return ctx;
}

const CONFETTI_COLORS = ['#2563EB', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#06B6D4'];

function GoldenRupeeCoin({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" className="drop-shadow-md">
      <defs>
        <radialGradient id="yrCoinGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#B45309" />
        </radialGradient>
      </defs>
      {/* Metallic thickness edge */}
      <circle cx="18" cy="19.5" r="16" fill="#92400E" />
      <circle cx="18" cy="17.5" r="16" fill="url(#yrCoinGrad)" stroke="#D97706" strokeWidth="1.2" />
      <circle cx="18" cy="17.5" r="12.2" fill="none" stroke="#FEF3C7" strokeWidth="1" opacity="0.7" />
      {/* Gloss reflection */}
      <path d="M9 11 Q16 6 24 9" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" opacity="0.55" />
      <text
        x="18"
        y="23"
        textAnchor="middle"
        fontSize="16"
        fontWeight="900"
        fill="#78350F"
        fontFamily="sans-serif"
      >
        ₹
      </text>
    </svg>
  );
}

export function ExperienceProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<ExperiencePrefs>(() => loadExperiencePrefs());
  const [coins, setCoins] = useState<CoinParticle[]>([]);
  const [confetti, setConfetti] = useState<ConfettiParticle[]>([]);
  const [floats, setFloats] = useState<FloatingAmount[]>([]);
  const [popup, setPopup] = useState<ReactionPopup | null>(null);
  const [atmReceipt, setAtmReceipt] = useState<AtmReceiptData | null>(null);
  const [flights, setFlights] = useState<AirplaneFlight[]>([]);
  const [cashCounter, setCashCounter] = useState<CashCounterData | null>(null);
  const [overspending, setOverspending] = useState(false);
  const popupTimerRef = useRef<number | null>(null);

  useEffect(() => {
    soundManager.unlockOnUserGesture();
  }, []);

  const updatePrefs = useCallback((patch: Partial<ExperiencePrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveExperiencePrefs(next);
      return next;
    });
  }, []);

  const setMode = useCallback((mode: ExperienceMode) => {
    if (mode === 'professional') {
      updatePrefs({
        mode,
        soundEnabled: false,
        coinAnimations: false,
        mascotEnabled: false,
        funnyMessages: false,
        confettiEnabled: false,
      });
    } else if (mode === 'silent') {
      updatePrefs({
        mode,
        soundEnabled: false,
        coinAnimations: true,
        mascotEnabled: true,
        funnyMessages: true,
        confettiEnabled: true,
      });
    } else {
      updatePrefs({
        mode,
        soundEnabled: true,
        coinAnimations: true,
        mascotEnabled: true,
        funnyMessages: true,
        confettiEnabled: true,
      });
    }
  }, [updatePrefs]);

  const playSound = useCallback((name: SoundEffectName, force?: boolean) => {
    soundManager.play(name, force ? { force: true } : undefined);
  }, []);

  const spawnCoins = useCallback(
    (opts?: { count?: number; mode?: 'out' | 'rain' }) => {
      if (!prefs.coinAnimations || prefs.reducedMotion || prefersSystemReducedMotion()) return;
      const count = opts?.count ?? 6;
      const isRain = opts?.mode === 'rain';
      const batchId = `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

      const created: CoinParticle[] = Array.from({ length: count }).map((_, i) => ({
        id: `${batchId}-${i}`,
        startX: isRain ? 18 + Math.random() * 64 : 44 + (Math.random() - 0.5) * 16,
        startY: isRain ? 6 : 62,
        dx: isRain ? (Math.random() - 0.5) * 60 : (Math.random() - 0.5) * 260,
        dy: isRain ? 360 + Math.random() * 140 : -(120 + Math.random() * 140),
        delay: i * 0.055,
        duration: isRain ? 1.1 + Math.random() * 0.35 : 0.95 + Math.random() * 0.3,
        size: 24 + Math.round(Math.random() * 10),
      }));

      setCoins((prev) => [...prev.slice(-16), ...created]);
      window.setTimeout(() => {
        setCoins((prev) => prev.filter((c) => !c.id.startsWith(batchId)));
      }, 1750);
    },
    [prefs.coinAnimations, prefs.reducedMotion],
  );

  const spawnConfetti = useCallback(() => {
    if (!prefs.confettiEnabled || prefs.reducedMotion || prefersSystemReducedMotion()) return;
    const batchId = `cf-${Date.now()}`;
    const pieces: ConfettiParticle[] = Array.from({ length: 24 }).map((_, i) => ({
      id: `${batchId}-${i}`,
      x: 20 + Math.random() * 60,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      dx: (Math.random() - 0.5) * 220,
      rotate: (Math.random() - 0.5) * 540,
      delay: Math.random() * 0.18,
    }));
    setConfetti((prev) => [...prev.slice(-24), ...pieces]);
    window.setTimeout(() => {
      setConfetti((prev) => prev.filter((p) => !p.id.startsWith(batchId)));
    }, 1700);
  }, [prefs.confettiEnabled, prefs.reducedMotion]);

  const showFloatingAmount = useCallback(
    (text: string, positive = false) => {
      if (prefs.reducedMotion || prefersSystemReducedMotion()) return;
      const id = `fl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      setFloats((prev) => [...prev.slice(-2), { id, text, positive }]);
      window.setTimeout(() => {
        setFloats((prev) => prev.filter((f) => f.id !== id));
      }, 1350);
    },
    [prefs.reducedMotion],
  );

  const showReaction = useCallback(
    (incoming: Omit<ReactionPopup, 'id'>) => {
      const id = `rx-${Date.now()}`;
      setPopup({ ...incoming, id });
      if (popupTimerRef.current) {
        window.clearTimeout(popupTimerRef.current);
      }
      popupTimerRef.current = window.setTimeout(() => {
        setPopup((curr) => (curr?.id === id ? null : curr));
      }, incoming.durationMs ?? 2900);
    },
    [],
  );

  const showAtmReceipt = useCallback((receipt: Omit<AtmReceiptData, 'id'>) => {
    const id = `atm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setAtmReceipt({ ...receipt, id });
  }, []);

  const launchAirplanes = useCallback(
    (amountPaise: number, label: string) => {
      if (!prefs.coinAnimations || prefs.reducedMotion || prefersSystemReducedMotion()) return;
      const id = `air-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      setFlights((prev) => [...prev.slice(-2), { id, amountPaise, label }]);
      soundManager.play('paperAirplane');
      window.setTimeout(() => {
        setFlights((prev) => prev.filter((f) => f.id !== id));
      }, 3200);
    },
    [prefs.coinAnimations, prefs.reducedMotion],
  );

  const showCashCounter = useCallback((data: Omit<CashCounterData, 'id'>) => {
    const id = `cash-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setCashCounter({ ...data, id });
  }, []);

  const coinBurst = useCallback(
    (mode: 'scatter' | 'attract' | 'shower', x?: number, y?: number) => {
      if (prefs.mode !== 'fun' || !prefs.coinAnimations || prefs.reducedMotion || prefersSystemReducedMotion()) {
        return;
      }
      triggerCoinBurst(mode, x, y);
    },
    [prefs.mode, prefs.coinAnimations, prefs.reducedMotion],
  );

  const value = useMemo<ExperienceContextValue>(
    () => ({
      prefs,
      updatePrefs,
      setMode,
      playSound,
      spawnCoins,
      spawnConfetti,
      showFloatingAmount,
      showReaction,
      showAtmReceipt,
      launchAirplanes,
      showCashCounter,
      coinBurst,
      setOverspending,
    }),
    [
      prefs,
      updatePrefs,
      setMode,
      playSound,
      spawnCoins,
      spawnConfetti,
      showFloatingAmount,
      showReaction,
      showAtmReceipt,
      launchAirplanes,
      showCashCounter,
      coinBurst,
    ],
  );

  const popupIcon =
    popup?.variant === 'achievement' ? (
      <Award className="w-5 h-5 text-amber-500 shrink-0" />
    ) : popup?.variant === 'subscription' ? (
      <CalendarClock className="w-5 h-5 text-indigo-500 shrink-0" />
    ) : popup?.variant === 'renew' ? (
      <RefreshCw className="w-5 h-5 text-emerald-500 shrink-0" />
    ) : popup?.variant === 'streak' ? (
      <Flame className="w-5 h-5 text-orange-500 shrink-0" />
    ) : popup?.variant === 'budget' ? (
      <TrendingDown className="w-5 h-5 text-red-500 shrink-0" />
    ) : (
      <Sparkles className="w-5 h-5 text-amber-500 shrink-0" />
    );

  return (
    <ExperienceContext.Provider value={value}>
      {children}

      {/* Fixed Non-Blocking Effects Layer */}
      <div className="pointer-events-none fixed inset-0 z-[90] overflow-hidden" aria-hidden="true">
        {/* Golden Indian Rupee Coins */}
        {coins.map((c) => (
          <motion.div
            key={c.id}
            initial={{ x: 0, y: 0, opacity: 1, scale: 0.65 }}
            animate={{
              x: c.dx,
              y: [0, c.dy, c.dy + 190],
              opacity: [1, 1, 0],
              scale: [0.65, 1.08, 0.88],
            }}
            transition={{ duration: c.duration, delay: c.delay, ease: [0.22, 1, 0.36, 1] }}
            style={{ position: 'fixed', left: `${c.startX}vw`, top: `${c.startY}vh` }}
          >
            <div className="coin-spin">
              <GoldenRupeeCoin size={c.size} />
            </div>
          </motion.div>
        ))}

        {/* Confetti Burst */}
        {confetti.map((p) => (
          <motion.div
            key={p.id}
            initial={{ y: '18vh', x: 0, opacity: 1, rotate: 0 }}
            animate={{ y: '78vh', x: p.dx, opacity: [1, 1, 0], rotate: p.rotate }}
            transition={{ duration: 1.35, delay: p.delay, ease: 'easeOut' }}
            style={{
              position: 'fixed',
              left: `${p.x}vw`,
              top: 0,
              width: 8,
              height: 12,
              borderRadius: 2,
              backgroundColor: p.color,
            }}
          />
        ))}

        {/* Floating Amount (-₹250 / +₹250) */}
        <AnimatePresence>
          {floats.map((f) => (
            <motion.div
              key={f.id}
              initial={{ opacity: 0, y: 12, scale: 0.85 }}
              animate={{ opacity: 1, y: -56, scale: 1.15 }}
              exit={{ opacity: 0, y: -92 }}
              transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
              className={`fixed left-1/2 top-1/2 -translate-x-1/2 font-extrabold font-mono tabular-nums text-3xl sm:text-4xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.22)] ${
                f.positive ? 'text-emerald-500' : 'text-red-500'
              }`}
            >
              {f.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Funny Reaction Popup / Digital Printed Receipt (non-blocking, auto-dismiss) */}
      <AnimatePresence>
        {popup && popup.variant === 'expense' ? (
          <motion.div
            key={popup.id}
            initial={{ opacity: 0, y: 40, scaleY: 0.7 }}
            animate={{ opacity: 1, y: 0, scaleY: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: 'bottom center' }}
            role="status"
            aria-live="polite"
            className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[95] w-[calc(100vw-32px)] max-w-[300px] shadow-2xl"
          >
            {/* Mini printer slot bar */}
            <div className="h-2.5 w-3/4 mx-auto rounded-t-full bg-slate-800 dark:bg-slate-600" />
            <div className="rounded-b-xl bg-[#FFFDF7] dark:bg-slate-900 border-x border-b border-dashed border-slate-300 dark:border-slate-700 px-4 py-3 text-slate-900 dark:text-slate-100">
              <div className="flex items-start justify-between gap-2 border-b border-dashed border-slate-300 dark:border-slate-700 pb-2">
                <div>
                  <p className="text-[9.5px] font-mono font-bold tracking-widest uppercase text-slate-400">
                    YaadRakho Receipt
                  </p>
                  <p className="text-sm font-extrabold leading-tight mt-0.5">{popup.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPopup(null)}
                  aria-label="Dismiss receipt"
                  className="p-1 rounded-md text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="py-2 space-y-1 font-mono text-[11.5px] tabular-nums">
                {popup.amountLine && (
                  <p className="font-bold text-slate-950 dark:text-white">{popup.amountLine}</p>
                )}
                {popup.detailLine && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">{popup.detailLine}</p>
                )}
              </div>
              {popup.funnyLine && prefs.funnyMessages && (
                <p className="pt-2 border-t border-dashed border-slate-300 dark:border-slate-700 text-[11px] italic font-semibold text-blue-600 dark:text-blue-400 text-center">
                  &ldquo;{popup.funnyLine}&rdquo;
                </p>
              )}
            </div>
          </motion.div>
        ) : popup ? (
          <motion.div
            key={popup.id}
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[95] w-[calc(100vw-24px)] max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-4 flex items-start gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 flex items-center justify-center shrink-0">
              {popupIcon}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-extrabold text-slate-950 dark:text-white leading-snug">
                {popup.title}
              </p>
              {popup.amountLine && (
                <p className="mt-0.5 text-xs font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                  {popup.amountLine}
                </p>
              )}
              {popup.detailLine && (
                <p className="mt-0.5 text-[11.5px] text-slate-600 dark:text-slate-400">
                  {popup.detailLine}
                </p>
              )}
              {popup.funnyLine && prefs.funnyMessages && (
                <p className="mt-1.5 text-[11.5px] italic font-semibold text-blue-600 dark:text-blue-400">
                  &ldquo;{popup.funnyLine}&rdquo;
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPopup(null)}
              aria-label="Dismiss popup"
              className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {/* Fun Mode Golden ₹ Coin Cursor & Touch Trail */}
      <CoinCursorTrail
        active={prefs.mode === 'fun' && prefs.coinAnimations && !prefs.reducedMotion}
        overspending={overspending}
      />

      {/* Money Notes Folding Into Paper Airplanes */}
      <MoneyAirplaneLayer flights={flights} />

      {/* Miniature ATM Receipt Dispenser */}
      <AtmReceiptModal receipt={atmReceipt} onDismiss={() => setAtmReceipt(null)} />

      {/* Digital Bank Cash-Counting Machine */}
      <CashCounterModal data={cashCounter} onDismiss={() => setCashCounter(null)} />
    </ExperienceContext.Provider>
  );
}
