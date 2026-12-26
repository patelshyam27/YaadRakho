import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Sparkles, X } from 'lucide-react';
import { formatCurrencyFromPaise } from '../shared/calculations.ts';
import type { ExpenseDashboardSummary, ExpenseItem } from '../shared/types.ts';
import { loadNoSpendDays } from '../lib/experience.ts';

interface StorySlide {
  badge: string;
  title: string;
  bigValue: string;
  subtitle: string;
  gradient: string;
}

export function MoneyStoryModal({
  open,
  onClose,
  summary,
  expenses,
  monthlySubBurnPaise,
}: {
  open: boolean;
  onClose: () => void;
  summary: ExpenseDashboardSummary;
  expenses: ExpenseItem[];
  monthlySubBurnPaise: number;
}) {
  const [idx, setIdx] = useState(0);

  const slides: StorySlide[] = useMemo(() => {
    const topCat = [...summary.categoryBreakdown].sort((a, b) => b.spentPaise - a.spentPaise)[0];
    const biggest = [...expenses].sort((a, b) => b.amountPaise - a.amountPaise)[0];
    const noSpendCount = loadNoSpendDays().length;
    return [
      {
        badge: 'Monthly Money Story',
        title: 'Your Total Spend So Far',
        bigValue: formatCurrencyFromPaise(summary.totalExpensesPaise, summary.currency),
        subtitle:
          summary.monthlyBudgetPaise > 0
            ? `${Math.round(summary.percentBudgetUsed)}% of your ${formatCurrencyFromPaise(summary.monthlyBudgetPaise, summary.currency)} budget.`
            : 'Keep logging to unlock your full monthly story!',
        gradient: 'from-blue-600 via-indigo-600 to-violet-700',
      },
      {
        badge: 'Top Category',
        title: topCat ? topCat.category : 'Still Warming Up',
        bigValue: topCat ? formatCurrencyFromPaise(topCat.spentPaise, summary.currency) : '₹0',
        subtitle: topCat ? 'Where most of your rupees went this cycle.' : 'Log a few expenses to reveal your #1 category.',
        gradient: 'from-emerald-600 via-teal-600 to-cyan-700',
      },
      {
        badge: 'Biggest Single Spend',
        title: biggest ? biggest.title : 'No Big Spend Yet',
        bigValue: biggest ? formatCurrencyFromPaise(biggest.amountPaise, summary.currency) : '₹0',
        subtitle: biggest ? `${biggest.category} · ${biggest.expenseDate}` : 'Your wallet is proudly calm.',
        gradient: 'from-orange-500 via-rose-500 to-pink-600',
      },
      {
        badge: 'Discipline & Plans',
        title: `${noSpendCount} No-Spend Day${noSpendCount === 1 ? '' : 's'}`,
        bigValue: `${formatCurrencyFromPaise(monthlySubBurnPaise, summary.currency)}/mo`,
        subtitle: 'Active recurring subscription burn tracked by YaadRakho.',
        gradient: 'from-slate-800 via-indigo-900 to-blue-900',
      },
    ];
  }, [summary, expenses, monthlySubBurnPaise]);

  if (!open) return null;

  const slide = slides[idx] ?? slides[0];

  const handleDownloadPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 720, 1080);
    grad.addColorStop(0, '#1E3A8A');
    grad.addColorStop(0.5, '#4338CA');
    grad.addColorStop(1, '#0EA5E9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 720, 1080);

    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(620, 180, 180, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#E0F2FE';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('YAADRAKHO • MONEY STORY', 64, 110);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText(slide.badge, 64, 340);

    ctx.font = 'bold 88px monospace';
    ctx.fillText(slide.bigValue, 64, 480);

    ctx.font = '600 34px sans-serif';
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(slide.title.slice(0, 32), 64, 570);

    ctx.font = '400 26px sans-serif';
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText(slide.subtitle.slice(0, 48), 64, 635);

    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 22px sans-serif';
    ctx.fillText('Track Every Rupee. Never Miss a Renewal.', 64, 1010);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `yaadrakho-money-story-${idx + 1}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-sm space-y-3">
        <div className={`relative rounded-3xl bg-gradient-to-br ${slide.gradient} p-7 text-white shadow-2xl min-h-[420px] flex flex-col justify-between overflow-hidden`}>
          {/* Story Progress Bars */}
          <div className="flex gap-1.5 mb-6">
            {slides.map((_, i) => (
              <div key={i} className="h-1 flex-1 rounded-full bg-white/30 overflow-hidden">
                <div className={`h-full bg-white transition-all duration-300 ${i <= idx ? 'w-full' : 'w-0'}`} />
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="absolute top-6 right-5 p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white"
            aria-label="Close Money Story"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="my-auto space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              {slide.badge}
            </span>
            <p className="text-4xl font-extrabold font-mono tabular-nums tracking-tight leading-none">
              {slide.bigValue}
            </p>
            <h3 className="text-xl font-bold">{slide.title}</h3>
            <p className="text-sm text-white/85 leading-relaxed">{slide.subtitle}</p>
          </div>

          <div className="flex items-center justify-between pt-6 border-t border-white/15">
            <button
              type="button"
              onClick={() => setIdx((p) => (p - 1 + slides.length) % slides.length)}
              className="p-2 rounded-full bg-white/15 hover:bg-white/25"
              aria-label="Previous slide"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-slate-900 text-xs font-bold hover:bg-slate-100"
            >
              <Download className="w-3.5 h-3.5" />
              Share PNG
            </button>
            <button
              type="button"
              onClick={() => setIdx((p) => (p + 1) % slides.length)}
              className="p-2 rounded-full bg-white/15 hover:bg-white/25"
              aria-label="Next slide"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
