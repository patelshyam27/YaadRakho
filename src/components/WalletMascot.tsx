import React, { useEffect, useRef, useState } from 'react';
import { getMascotTips, getMidnightEgg } from '../lib/experience.ts';
import { soundManager } from '../lib/soundManager.ts';
import { formatCurrencyFromPaise } from '../shared/calculations.ts';
import { voiceReactionManager } from '../lib/voiceReactionManager.ts';

export type WalletMood = 'setup' | 'rich' | 'happy' | 'neutral' | 'worried' | 'sweating' | 'crying' | 'shocked';

export function getWalletMoodFromPercent(percentUsed: number, configured: boolean): {
  mood: WalletMood;
  label: string;
  tagline: string;
  accent: string;
} {
  if (!configured) {
    return {
      mood: 'setup',
      label: 'Ready!',
      tagline: 'Set a budget to wake me up!',
      accent: 'text-blue-600 dark:text-blue-400',
    };
  }
  if (percentUsed <= 25) {
    return {
      mood: 'rich',
      label: 'Rich Mood',
      tagline: 'Life is Good!',
      accent: 'text-emerald-600 dark:text-emerald-400',
    };
  }
  if (percentUsed <= 50) {
    return {
      mood: 'happy',
      label: 'Happy',
      tagline: 'Sab Control Mein Hai!',
      accent: 'text-emerald-600 dark:text-emerald-400',
    };
  }
  if (percentUsed <= 70) {
    return {
      mood: 'neutral',
      label: 'Alert',
      tagline: 'Thoda Dhyan Rakho!',
      accent: 'text-amber-600 dark:text-amber-400',
    };
  }
  if (percentUsed <= 85) {
    return {
      mood: 'worried',
      label: 'Worried',
      tagline: 'Ab Thoda Control!',
      accent: 'text-orange-600 dark:text-orange-400',
    };
  }
  if (percentUsed < 100) {
    return {
      mood: 'sweating',
      label: 'Sweating',
      tagline: 'Bas Bhai Bas!',
      accent: 'text-red-500 dark:text-red-400',
    };
  }
  if (percentUsed === 100) {
    return {
      mood: 'crying',
      label: 'Empty',
      tagline: 'Budget Khatam!',
      accent: 'text-red-600 dark:text-red-400',
    };
  }
  return {
    mood: 'shocked',
    label: 'Overspent',
    tagline: 'Budget Se Bahar!',
    accent: 'text-red-700 dark:text-red-400',
  };
}

export function WalletMascotSvg({
  mood,
  size = 78,
  pupilX = 0,
  pupilY = 0,
  helmet = false,
  speaking = false,
}: {
  mood: WalletMood;
  size?: number;
  pupilX?: number;
  pupilY?: number;
  helmet?: boolean;
  speaking?: boolean;
}) {
  const walletFill =
    mood === 'shocked' || mood === 'crying'
      ? '#7F1D1D'
      : mood === 'sweating'
        ? '#9A3412'
        : mood === 'worried'
          ? '#92400E'
          : mood === 'rich' || mood === 'happy'
            ? '#0F766E'
            : '#1E3A5F';

  const flapFill =
    mood === 'shocked' || mood === 'crying'
      ? '#991B1B'
      : mood === 'sweating'
        ? '#C2410C'
        : mood === 'worried'
          ? '#B45309'
          : mood === 'rich' || mood === 'happy'
            ? '#115E59'
            : '#2563EB';

  const animClass =
    mood === 'shocked' || mood === 'sweating' ? 'mascot-shake' : 'mascot-float';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 110 104"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${animClass} select-none shrink-0`}
      aria-hidden="true"
    >
      {/* Ground shadow */}
      <ellipse cx="52" cy="96" rx="30" ry="5" fill="rgba(15,23,42,0.16)" />

      {/* Golden Rupee Coin Companion */}
      <g transform="translate(81, 14)" className="coin-spin" style={{ transformOrigin: '11px 11px' }}>
        <circle cx="11" cy="11" r="10.5" fill="#F59E0B" stroke="#B45309" strokeWidth="1.2" />
        <circle cx="11" cy="11" r="7.8" fill="#FCD34D" opacity="0.85" />
        <text
          x="11"
          y="15"
          textAnchor="middle"
          fontSize="11"
          fontWeight="800"
          fill="#92400E"
          fontFamily="sans-serif"
        >
          ₹
        </text>
      </g>

      {/* Little feet */}
      <ellipse cx="38" cy="88" rx="7" ry="4.5" fill="#334155" />
      <ellipse cx="66" cy="88" rx="7" ry="4.5" fill="#334155" />

      {/* Little waving hands */}
      {mood === 'rich' || mood === 'happy' ? (
        <>
          <path d="M18 54 C9 46 8 37 15 35" stroke="#334155" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M86 54 C95 46 96 37 89 35" stroke="#334155" strokeWidth="5.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M18 58 C11 61 10 68 15 70" stroke="#334155" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M86 58 C93 61 94 68 89 70" stroke="#334155" strokeWidth="5.5" strokeLinecap="round" />
        </>
      )}

      {/* Wallet Body */}
      <rect x="18" y="28" width="68" height="58" rx="14" fill={walletFill} />
      {/* Stitched leather border */}
      <rect
        x="22.5"
        y="32.5"
        width="59"
        height="49"
        rx="10.5"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.4"
        strokeDasharray="3.5 3"
      />
      {/* Top Wallet Flap */}
      <path
        d="M18 42 C18 33.5 24 28 32 28 H72 C80 28 86 33.5 86 42 V44 C86 47 83.5 49 80 49 H24 C20.5 49 18 47 18 44 V42 Z"
        fill={flapFill}
      />
      {/* Safety Helmet Easter Egg */}
      {helmet && (
        <g>
          <path
            d="M24 31 C24 14 40 10 52 10 C64 10 80 14 80 31 Z"
            fill="#FACC15"
            stroke="#CA8A04"
            strokeWidth="2"
          />
          <rect x="49" y="10" width="6" height="19" rx="2" fill="#FEF08A" opacity="0.8" />
          <rect x="20" y="29" width="64" height="5" rx="2.5" fill="#EAB308" stroke="#A16207" strokeWidth="1.2" />
        </g>
      )}
      {/* Metallic Clasp */}
      <rect x="74" y="45" width="16" height="12" rx="6" fill="#FBBF24" stroke="#B45309" strokeWidth="1.2" />
      <circle cx="82" cy="51" r="2.6" fill="#FEF3C7" />

      {/* Eyes (pupils follow cursor!) */}
      <g className="mascot-blink">
        {mood === 'rich' ? (
          <>
            <text x={39 + pupilX * 0.5} y={61 + pupilY * 0.5} textAnchor="middle" fontSize="13" fontWeight="900" fill="#FDE047">₹</text>
            <text x={63 + pupilX * 0.5} y={61 + pupilY * 0.5} textAnchor="middle" fontSize="13" fontWeight="900" fill="#FDE047">₹</text>
          </>
        ) : mood === 'shocked' ? (
          <>
            <circle cx="40" cy="57" r="6" fill="#FFFFFF" />
            <circle cx={40 + pupilX} cy={57 + pupilY} r="2" fill="#0F172A" />
            <circle cx="62" cy="57" r="6" fill="#FFFFFF" />
            <circle cx={62 + pupilX} cy={57 + pupilY} r="2" fill="#0F172A" />
          </>
        ) : mood === 'crying' ? (
          <>
            <path d="M35 58 Q40 53 45 58" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <path d="M57 58 Q62 53 67 58" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <path d="M39 61 Q36 69 39 74" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" className="mascot-sweat" />
            <path d="M63 61 Q66 69 63 74" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" className="mascot-sweat" />
          </>
        ) : (
          <>
            <circle cx="40" cy="57" r="4.8" fill="#FFFFFF" />
            <circle cx={40.4 + pupilX} cy={57.2 + pupilY} r="2.3" fill="#0F172A" />
            <circle cx={39.4 + pupilX} cy={56.2 + pupilY} r="0.9" fill="#FFFFFF" />
            <circle cx="62" cy="57" r="4.8" fill="#FFFFFF" />
            <circle cx={62.4 + pupilX} cy={57.2 + pupilY} r="2.3" fill="#0F172A" />
            <circle cx={61.4 + pupilX} cy={56.2 + pupilY} r="0.9" fill="#FFFFFF" />
          </>
        )}
      </g>

      {/* Eyebrows for worried/sweating */}
      {(mood === 'worried' || mood === 'sweating') && (
        <>
          <path d="M34 50 L44 47" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" opacity="0.9" />
          <path d="M68 50 L58 47" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" opacity="0.9" />
        </>
      )}

      {/* Animated sweat drop */}
      {mood === 'sweating' && (
        <path
          d="M73 36 C73 36 77 41 77 43.5 C77 45.7 75.2 47.5 73 47.5 C70.8 47.5 69 45.7 69 43.5 C69 41 73 36 73 36 Z"
          fill="#38BDF8"
          className="mascot-sweat"
        />
      )}

      {/* Mouth */}
      {speaking ? (
        <ellipse
          cx="51"
          cy="71"
          rx="6.2"
          ry="4.8"
          fill="#0F172A"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          className="mascot-talk"
        />
      ) : mood === 'rich' || mood === 'happy' || mood === 'setup' ? (
        <path d="M43 68 Q51 76 59 68" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      ) : mood === 'neutral' ? (
        <path d="M44 70 H58" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
      ) : mood === 'worried' || mood === 'sweating' ? (
        <path d="M43 73 Q51 67 59 73" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      ) : (
        <ellipse cx="51" cy="72" rx="6" ry="5" fill="#0F172A" stroke="#FFFFFF" strokeWidth="1.8" />
      )}
    </svg>
  );
}

export function WalletMascotCard({
  percentUsed,
  budgetConfigured,
  safeToSpendPaise,
  funnyMessagesEnabled = true,
  onClickTip,
}: {
  percentUsed: number;
  budgetConfigured: boolean;
  safeToSpendPaise: number;
  funnyMessagesEnabled?: boolean;
  onClickTip?: () => void;
}) {
  const { mood, label, tagline, accent } = getWalletMoodFromPercent(percentUsed, budgetConfigured);
  const [customTip, setCustomTip] = useState<string | null>(() => getMidnightEgg());
  const [tipIndex, setTipIndex] = useState(0);
  const [clickCount, setClickCount] = useState(0);
  const [helmetOn, setHelmetOn] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [pupil, setPupil] = useState({ x: 0, y: 0 });
  const cardRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    return voiceReactionManager.subscribe((state) => {
      setSpeaking(Boolean(state?.isSpeaking));
    });
  }, []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      const cx = rect.left + 36;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const max = 2;
      setPupil({
        x: Math.max(-max, Math.min(max, (dx / dist) * max)),
        y: Math.max(-max, Math.min(max, (dy / dist) * max)),
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  const handleTap = () => {
    const nextClicks = clickCount + 1;
    setClickCount(nextClicks);
    soundManager.play('squeak');

    if (nextClicks >= 5) {
      setHelmetOn(true);
      setCustomTip('Bhai, mujhe click karne se paise nahi badhenge!');
      setClickCount(0);
      window.setTimeout(() => setHelmetOn(false), 4500);
      onClickTip?.();
      return;
    }

    const tips = getMascotTips(budgetConfigured ? percentUsed : 0, safeToSpendPaise / 100);
    const nextIdx = (tipIndex + 1) % tips.length;
    setTipIndex(nextIdx);
    setCustomTip(tips[nextIdx] ?? tagline);
    onClickTip?.();
  };

  const handleDoubleClick = () => {
    soundManager.play('softPop');
    setCustomTip(
      budgetConfigured
        ? `Safe to Spend: ${formatCurrencyFromPaise(safeToSpendPaise, 'INR')}`
        : 'Set your monthly budget in Budget Planner!',
    );
  };

  const displayMessage = customTip ?? (funnyMessagesEnabled ? tagline : `${Math.round(percentUsed)}% of monthly budget used.`);

  return (
    <button
      ref={cardRef}
      type="button"
      onClick={handleTap}
      onDoubleClick={handleDoubleClick}
      className="interactive-card interactive-press w-full sm:w-auto flex items-center gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-left shadow-[0_2px_10px_-6px_rgba(15,23,42,0.12)] hover:border-amber-300 dark:hover:border-amber-700/70"
      title="Tap for a tip · Double-tap for Safe balance · Tap 5× for a surprise"
    >
      <WalletMascotSvg mood={mood} size={64} pupilX={pupil.x} pupilY={pupil.y} helmet={helmetOn} speaking={speaking} />
      <div className="min-w-0 max-w-[195px]">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            Paisa Buddy
          </span>
          <span className={`text-[10px] font-bold uppercase tracking-wider ${accent}`}>
            · {helmetOn ? 'Helmet On!' : label}
          </span>
        </div>
        <p className="mt-0.5 text-[11.5px] font-medium text-slate-600 dark:text-slate-300 leading-snug">
          {displayMessage}
        </p>
        <p className="mt-0.5 text-[9.5px] text-slate-400">
          Tap tip · Double-tap balance
        </p>
      </div>
    </button>
  );
}
