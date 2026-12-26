import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, ListFilter, X } from 'lucide-react';
import { formatCurrencyFromPaise } from '../shared/calculations.ts';
import type { CategorySpendingBreakdown } from '../shared/types.ts';
import { soundManager } from '../lib/soundManager.ts';
import { voiceReactionManager } from '../lib/voiceReactionManager.ts';

interface CategoryBubblesChartProps {
  categories: CategorySpendingBreakdown[];
  currency?: string;
  onViewTransactions?: (category: string) => void;
  onAddExpense?: (category: string) => void;
}

interface SimNode {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dragging: boolean;
}

const BUBBLE_PALETTE: Array<[RegExp, { bg: string; ring: string; emoji: string }]> = [
  [/food|dining|restaurant|cafe|coffee/, { bg: 'from-orange-300 via-orange-500 to-amber-600', ring: 'border-orange-200', emoji: '🍕' }],
  [/grocer/, { bg: 'from-amber-300 via-yellow-500 to-orange-500', ring: 'border-yellow-200', emoji: '🛒' }],
  [/shop|cloth/, { bg: 'from-purple-300 via-purple-500 to-indigo-600', ring: 'border-purple-200', emoji: '🛍️' }],
  [/transport|travel|fuel|petrol|auto/, { bg: 'from-sky-300 via-blue-500 to-indigo-600', ring: 'border-sky-200', emoji: '🚗' }],
  [/entertain|movie|game/, { bg: 'from-pink-300 via-pink-500 to-rose-600', ring: 'border-pink-200', emoji: '🎬' }],
  [/sub/, { bg: 'from-emerald-300 via-emerald-500 to-teal-600', ring: 'border-emerald-200', emoji: '🔄' }],
  [/bill|util|rent|electric/, { bg: 'from-cyan-300 via-cyan-500 to-blue-600', ring: 'border-cyan-200', emoji: '💡' }],
  [/health|medic|doctor/, { bg: 'from-red-300 via-rose-500 to-red-600', ring: 'border-red-200', emoji: '🩺' }],
  [/edu|book|tuition/, { bg: 'from-indigo-300 via-indigo-500 to-violet-600', ring: 'border-indigo-200', emoji: '📚' }],
];

function bubbleStyle(category: string) {
  const lower = category.toLowerCase();
  const match = BUBBLE_PALETTE.find(([re]) => re.test(lower));
  return match
    ? match[1]
    : { bg: 'from-teal-300 via-teal-500 to-emerald-600', ring: 'border-teal-200', emoji: '💸' };
}

export function CategoryBubblesChart({
  categories,
  currency = 'INR',
  onViewTransactions,
  onAddExpense,
}: CategoryBubblesChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const nodesRef = useRef<SimNode[]>([]);
  const bubbleElsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);

  const [hovered, setHovered] = useState<CategorySpendingBreakdown | null>(null);
  const [selected, setSelected] = useState<CategorySpendingBreakdown | null>(null);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.spentPaise > 0).sort((a, b) => b.spentPaise - a.spentPaise).slice(0, 10),
    [categories],
  );

  const maxSpent = useMemo(
    () => Math.max(100, ...activeCategories.map((c) => c.spentPaise)),
    [activeCategories],
  );

  const totalSpent = useMemo(
    () => activeCategories.reduce((sum, c) => sum + c.spentPaise, 0),
    [activeCategories],
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container || activeCategories.length === 0) return;

    const getBounds = () => ({
      w: container.clientWidth || 340,
      h: container.clientHeight || 300,
    });

    const { w, h } = getBounds();
    const minR = w < 420 ? 28 : 32;
    const maxR = w < 420 ? 58 : 74;

    // Sync nodes smoothly when amounts change without resetting positions
    const existing = new Map(nodesRef.current.map((n) => [n.id, n]));
    nodesRef.current = activeCategories.map((c, idx) => {
      const ratio = Math.sqrt(c.spentPaise / maxSpent);
      const r = Math.round(minR + ratio * (maxR - minR));
      const prev = existing.get(c.category);
      if (prev) {
        return { ...prev, r };
      }
      const angle = (idx / Math.max(1, activeCategories.length)) * Math.PI * 2;
      return {
        id: c.category,
        x: w / 2 + Math.cos(angle) * (w * 0.24),
        y: h / 2 + Math.sin(angle) * (h * 0.22),
        vx: (Math.random() - 0.5) * 0.9,
        vy: (Math.random() - 0.5) * 0.9,
        r,
        dragging: false,
      };
    });

    let raf = 0;
    const step = () => {
      const { w: bw, h: bh } = getBounds();
      const nodes = nodesRef.current;
      const cx = bw / 2;
      const cy = bh / 2;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!n.dragging) {
          // Gentle buoyancy drift toward center
          n.vx += (cx - n.x) * 0.00045;
          n.vy += (cy - n.y) * 0.00045;
          n.vx *= 0.988;
          n.vy *= 0.988;
          // Subtle soap bubble float
          n.vy += Math.sin(performance.now() / 900 + i) * 0.008;
          n.x += n.vx;
          n.y += n.vy;
        }

        // Soft wall bounce
        if (n.x - n.r < 6) {
          n.x = 6 + n.r;
          n.vx = Math.abs(n.vx) * 0.72;
        } else if (n.x + n.r > bw - 6) {
          n.x = bw - 6 - n.r;
          n.vx = -Math.abs(n.vx) * 0.72;
        }
        if (n.y - n.r < 6) {
          n.y = 6 + n.r;
          n.vy = Math.abs(n.vy) * 0.72;
        } else if (n.y + n.r > bh - 6) {
          n.y = bh - 6 - n.r;
          n.vy = -Math.abs(n.vy) * 0.72;
        }
      }

      // Natural bubble-to-bubble collisions
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const minDist = a.r + b.r + 5;
          if (dist < minDist) {
            const overlap = (minDist - dist) * 0.5;
            const nx = dx / dist;
            const ny = dy / dist;
            if (!a.dragging) {
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              a.vx -= nx * 0.16;
              a.vy -= ny * 0.16;
            }
            if (!b.dragging) {
              b.x += nx * overlap;
              b.y += ny * overlap;
              b.vx += nx * 0.16;
              b.vy += ny * 0.16;
            }
          }
        }
      }

      // Paint directly to DOM transform (60fps, zero React rerenders)
      for (const n of nodes) {
        const el = bubbleElsRef.current.get(n.id);
        if (el) {
          el.style.width = `${n.r * 2}px`;
          el.style.height = `${n.r * 2}px`;
          el.style.transform = `translate3d(${(n.x - n.r).toFixed(1)}px, ${(n.y - n.r).toFixed(1)}px, 0)`;
        }
      }

      raf = window.requestAnimationFrame(step);
    };

    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [activeCategories, maxSpent]);

  const handlePointerDown = (e: React.PointerEvent, id: string) => {
    const node = nodesRef.current.find((n) => n.id === id);
    if (!node) return;
    node.dragging = true;
    dragRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const node = nodesRef.current.find((n) => n.id === drag.id);
    if (!node) return;
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 6) {
      drag.moved = true;
    }
    node.x += dx;
    node.y += dy;
    node.vx = dx * 0.65;
    node.vy = dy * 0.65;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
  };

  const handlePointerUp = (cat: CategorySpendingBreakdown) => {
    const drag = dragRef.current;
    if (!drag) return;
    const node = nodesRef.current.find((n) => n.id === drag.id);
    if (node) node.dragging = false;
    const wasClick = !drag.moved;
    dragRef.current = null;
    if (wasClick) {
      soundManager.play('bubblePop');
      setSelected(cat);
      voiceReactionManager.reactBubbleCategory(cat.category);
    }
  };

  if (activeCategories.length === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-xs text-slate-400 gap-1">
        <span className="text-3xl">🫧</span>
        <span>Add expenses to inflate your category bubbles!</span>
      </div>
    );
  }

  return (
    <div className="relative">
      <div
        ref={containerRef}
        className="relative h-[300px] sm:h-[340px] w-full rounded-2xl bg-gradient-to-b from-sky-50/70 via-white to-indigo-50/50 dark:from-slate-900 dark:via-slate-900/95 dark:to-slate-800/60 border border-slate-200/70 dark:border-slate-800 overflow-hidden touch-none select-none"
      >
        <p className="pointer-events-none absolute top-2.5 left-3 text-[10px] font-semibold text-slate-400 z-10">
          Drag, throw, or tap any bubble
        </p>

        {activeCategories.map((cat) => {
          const style = bubbleStyle(cat.category);
          const pct = totalSpent > 0 ? Math.round((cat.spentPaise / totalSpent) * 100) : 0;
          return (
            <button
              key={cat.category}
              type="button"
              ref={(el) => {
                if (el) bubbleElsRef.current.set(cat.category, el);
                else bubbleElsRef.current.delete(cat.category);
              }}
              onPointerDown={(e) => handlePointerDown(e, cat.category)}
              onPointerMove={handlePointerMove}
              onPointerUp={() => handlePointerUp(cat)}
              onPointerCancel={() => {
                const drag = dragRef.current;
                if (drag) {
                  const n = nodesRef.current.find((x) => x.id === drag.id);
                  if (n) n.dragging = false;
                  dragRef.current = null;
                }
              }}
              onMouseEnter={() => setHovered(cat)}
              onMouseLeave={() => setHovered((curr) => (curr?.category === cat.category ? null : curr))}
              className={`soap-bubble absolute left-0 top-0 rounded-full bg-gradient-to-br ${style.bg} border-2 ${style.ring} shadow-[inset_0_-10px_20px_rgba(0,0,0,0.18),inset_0_8px_16px_rgba(255,255,255,0.48),0_10px_20px_rgba(15,23,42,0.18)] text-white flex flex-col items-center justify-center p-1 cursor-grab active:cursor-grabbing will-change-transform`}
              aria-label={`${cat.category}: ${formatCurrencyFromPaise(cat.spentPaise, currency)} (${pct}%)`}
            >
              {/* Glossy soap bubble highlight */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-[14%] left-[18%] w-[26%] h-[16%] rounded-full bg-white/55 rotate-[-28deg] blur-[1px]"
              />
              <span className="text-base sm:text-lg leading-none drop-shadow-xs">{style.emoji}</span>
              <span className="text-[9.5px] sm:text-[10.5px] font-extrabold leading-tight truncate max-w-[82%] drop-shadow-xs mt-0.5">
                {cat.category.split(' ')[0]}
              </span>
              <span className="text-[9px] sm:text-[10px] font-mono font-bold opacity-95 drop-shadow-xs">
                ₹{Math.round(cat.spentPaise / 100).toLocaleString('en-IN')}
              </span>
            </button>
          );
        })}

        {/* Hover Pill */}
        {hovered && !selected && (
          <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-full bg-slate-900/90 dark:bg-white/95 text-white dark:text-slate-900 text-[11px] font-semibold shadow-lg whitespace-nowrap">
            {bubbleStyle(hovered.category).emoji} {hovered.category} ·{' '}
            <span className="font-mono font-bold">
              {formatCurrencyFromPaise(hovered.spentPaise, currency)}
            </span>{' '}
            ({totalSpent > 0 ? Math.round((hovered.spentPaise / totalSpent) * 100) : 0}%)
          </div>
        )}
      </div>

      {/* Category Bubble Detail Modal */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelected(null)}
            className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ scale: 0.9, y: 18 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-3xl leading-none">{bubbleStyle(selected.category).emoji}</span>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                      {selected.category}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {selected.percentUsed !== null
                        ? `${selected.percentUsed.toFixed(1)}% of category limit`
                        : `${totalSpent > 0 ? Math.round((selected.spentPaise / totalSpent) * 100) : 0}% of total spending`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 divide-y divide-slate-200/70 dark:divide-slate-700/70 text-xs font-mono">
                <div className="flex justify-between px-3 py-2">
                  <span className="text-slate-500 dark:text-slate-400">Total Spent</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatCurrencyFromPaise(selected.spentPaise, currency)}
                  </span>
                </div>
                <div className="flex justify-between px-3 py-2">
                  <span className="text-slate-500 dark:text-slate-400">Monthly Limit</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {selected.budgetPaise && selected.budgetPaise > 0
                      ? formatCurrencyFromPaise(selected.budgetPaise, currency)
                      : 'Not Set'}
                  </span>
                </div>
                {selected.budgetPaise && selected.budgetPaise > 0 && (
                  <>
                    <div className="flex justify-between px-3 py-2">
                      <span className="text-slate-500 dark:text-slate-400">Remaining</span>
                      <span
                        className={`font-bold ${
                          selected.budgetPaise - selected.spentPaise < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {formatCurrencyFromPaise(selected.budgetPaise - selected.spentPaise, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between px-3 py-2">
                      <span className="text-slate-500 dark:text-slate-400">Budget Used</span>
                      <span className="font-bold text-blue-600 dark:text-blue-400">
                        {((selected.spentPaise / selected.budgetPaise) * 100).toFixed(1)}%
                      </span>
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const catName = selected.category;
                    setSelected(null);
                    onViewTransactions?.(catName);
                  }}
                  className="interactive-press flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ListFilter className="w-3.5 h-3.5" /> View List
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const catName = selected.category;
                    setSelected(null);
                    onAddExpense?.(catName);
                  }}
                  className="interactive-press flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Expense
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
