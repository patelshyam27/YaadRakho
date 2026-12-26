import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, Share2, X, CheckCircle2 } from 'lucide-react';
import { formatCurrencyFromPaise } from '../shared/calculations.ts';
import { soundManager } from '../lib/soundManager.ts';
import { voiceReactionManager } from '../lib/voiceReactionManager.ts';

export interface AtmReceiptData {
  id: string;
  txCode: string;
  userName: string;
  title: string;
  category: string;
  paymentMethod: string;
  amountPaise: number;
  remainingBudgetPaise: number | null;
  currency?: string;
  funnyLine?: string;
  isSubscription?: boolean;
  privacyBlur?: boolean;
}

interface AtmReceiptModalProps {
  receipt: AtmReceiptData | null;
  onDismiss: () => void;
}

function downloadReceiptCanvas(r: AtmReceiptData) {
  const cur = r.currency || 'INR';
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 860;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Warm paper background
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top accent
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, canvas.width, 18);

  // Outer dashed frame
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(28, 40, canvas.width - 56, canvas.height - 80);
  ctx.setLineDash([]);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('YAADRAKHO ATM', canvas.width / 2, 100);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(r.isSubscription ? 'SUBSCRIPTION RECEIPT' : 'EXPENSE RECEIPT', canvas.width / 2, 148);

  ctx.strokeStyle = '#CBD5E1';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(64, 184);
  ctx.lineTo(canvas.width - 64, 184);
  ctx.stroke();
  ctx.setLineDash([]);

  const rows: Array<[string, string]> = [
    ['Transaction ID', r.txCode],
    ['Name', r.userName || 'Member'],
    [r.isSubscription ? 'Plan' : 'Expense', r.title],
    ['Category', r.category],
    ['Payment', r.paymentMethod],
    ['Amount', formatCurrencyFromPaise(r.amountPaise, cur)],
    [
      'Remaining Budget',
      r.remainingBudgetPaise !== null ? formatCurrencyFromPaise(r.remainingBudgetPaise, cur) : 'Not Set',
    ],
  ];

  let y = 248;
  ctx.textAlign = 'left';
  for (const [k, v] of rows) {
    ctx.fillStyle = '#64748B';
    ctx.font = '600 21px monospace';
    ctx.fillText(k, 68, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = k === 'Amount' ? '#0F172A' : '#1E293B';
    ctx.font = k === 'Amount' ? 'bold 26px monospace' : 'bold 21px monospace';
    const trimmed = v.length > 22 ? `${v.slice(0, 21)}…` : v;
    ctx.fillText(trimmed, canvas.width - 68, y);
    ctx.textAlign = 'left';
    y += 58;
  }

  ctx.strokeStyle = '#CBD5E1';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(64, y + 6);
  ctx.lineTo(canvas.width - 64, y + 6);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#059669';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('✓ Transaction Recorded', canvas.width / 2, y + 62);

  ctx.fillStyle = '#475569';
  ctx.font = 'italic 20px sans-serif';
  ctx.fillText('Thank you for spending responsibly!', canvas.width / 2, y + 106);

  if (r.funnyLine) {
    ctx.fillStyle = '#2563EB';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`"${r.funnyLine.slice(0, 48)}"`, canvas.width / 2, y + 152);
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = '15px monospace';
  ctx.fillText(new Date().toLocaleString('en-IN'), canvas.width / 2, canvas.height - 62);

  const link = document.createElement('a');
  link.download = `YaadRakho-Receipt-${r.txCode}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function AtmReceiptModal({ receipt, onDismiss }: AtmReceiptModalProps) {
  const [phase, setPhase] = useState<'processing' | 'printed'>('processing');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!receipt) return;
    setPhase('processing');
    setCopied(false);

    soundManager.play('atmBeep');
    const t1 = window.setTimeout(() => {
      setPhase('printed');
      soundManager.play('printer', { force: false });
      voiceReactionManager.reactAtmReceipt(receipt.amountPaise, receipt.privacyBlur);
    }, 520);

    return () => window.clearTimeout(t1);
  }, [receipt?.id]);

  const handleShare = async () => {
    if (!receipt) return;
    const cur = receipt.currency || 'INR';
    const text = [
      `🧾 YaadRakho ${receipt.isSubscription ? 'Subscription' : 'Expense'} Receipt`,
      `Transaction ID: ${receipt.txCode}`,
      `Item: ${receipt.title} (${receipt.category})`,
      `Amount: ${formatCurrencyFromPaise(receipt.amountPaise, cur)}`,
      receipt.remainingBudgetPaise !== null
        ? `Remaining Budget: ${formatCurrencyFromPaise(receipt.remainingBudgetPaise, cur)}`
        : '',
      `✅ Transaction Recorded — Thank you for spending responsibly!`,
    ]
      .filter(Boolean)
      .join('\n');

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: `YaadRakho Receipt ${receipt.txCode}`, text });
        return;
      } catch {
        // fallback to clipboard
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
      {receipt && (
        <motion.div
          key={receipt.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[96] flex items-end sm:items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]"
          onClick={onDismiss}
        >
          <motion.div
            initial={{ y: 80, scale: 0.92 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 60, opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[340px] flex flex-col items-center"
            role="dialog"
            aria-label="ATM Expense Receipt"
          >
            {/* Miniature ATM Head Body */}
            <div className="w-full rounded-t-3xl rounded-b-xl bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 border-2 border-slate-700 shadow-2xl p-4 relative z-20">
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full bg-emerald-400 ${phase === 'processing' ? 'atm-led-blink' : 'shadow-[0_0_8px_rgba(16,185,129,0.9)]'}`}
                  />
                  <span className="text-[10px] font-mono font-bold tracking-widest uppercase text-slate-300">
                    YaadRakho ATM
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="Close ATM receipt"
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Illuminated Screen */}
              <div className="rounded-xl bg-slate-950 border border-emerald-500/35 px-3 py-2.5 font-mono text-[11px] flex items-center justify-between text-emerald-400 shadow-inner">
                <span>
                  {phase === 'processing' ? 'PROCESSING TXN...' : 'RECEIPT DISPENSED'}
                </span>
                <span className="font-bold text-emerald-300">{receipt.txCode}</span>
              </div>

              {/* Receipt Dispenser Slot */}
              <div className="mt-3.5 h-2.5 w-[90%] mx-auto rounded-full bg-black border border-slate-700 shadow-inner" />
            </div>

            {/* Paper Receipt Sliding Out of Slot */}
            <div className="w-[86%] overflow-hidden -mt-1.5 relative z-10 pb-2">
              {phase === 'printed' && (
                <div className="atm-receipt-slide rounded-b-xl bg-[#FFFDF7] dark:bg-slate-900 border-x border-b border-dashed border-slate-300 dark:border-slate-700 shadow-2xl px-4 pt-4 pb-3.5 text-slate-900 dark:text-slate-100">
                  <div className="text-center border-b border-dashed border-slate-300 dark:border-slate-700 pb-2">
                    <p className="text-[10px] font-mono font-bold tracking-[0.18em] uppercase text-slate-400">
                      🧾 {receipt.isSubscription ? 'Subscription' : 'Expense'} Receipt
                    </p>
                    <p className="text-sm font-black tracking-tight mt-0.5">YaadRakho</p>
                  </div>

                  <div className="py-2.5 space-y-1.5 font-mono text-[11px] tabular-nums">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Txn ID</span>
                      <span className="font-bold">{receipt.txCode}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Name</span>
                      <span className="font-semibold truncate max-w-[140px]">{receipt.userName || 'Member'}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">{receipt.isSubscription ? 'Plan' : 'Expense'}</span>
                      <span className="font-semibold truncate max-w-[140px]">{receipt.title}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Category</span>
                      <span className="truncate max-w-[140px]">{receipt.category}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Payment</span>
                      <span>{receipt.paymentMethod}</span>
                    </div>
                    <div className="flex justify-between gap-2 pt-1 border-t border-dashed border-slate-200 dark:border-slate-700">
                      <span className="font-bold text-slate-700 dark:text-slate-200">Amount</span>
                      <span className="font-extrabold text-sm text-slate-950 dark:text-white">
                        {formatCurrencyFromPaise(receipt.amountPaise, receipt.currency || 'INR')}
                      </span>
                    </div>
                    {receipt.remainingBudgetPaise !== null && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">Remaining</span>
                        <span
                          className={`font-bold ${
                            receipt.remainingBudgetPaise < 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {formatCurrencyFromPaise(receipt.remainingBudgetPaise, receipt.currency || 'INR')}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-dashed border-slate-300 dark:border-slate-700 text-center space-y-1">
                    <p className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Transaction Recorded
                    </p>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      Thank you for spending responsibly!
                    </p>
                    {receipt.funnyLine && (
                      <p className="text-[11px] italic font-semibold text-blue-600 dark:text-blue-400 pt-0.5">
                        &ldquo;{receipt.funnyLine}&rdquo;
                      </p>
                    )}
                  </div>

                  {/* Receipt Actions */}
                  <div className="grid grid-cols-3 gap-1.5 mt-3 pt-2.5 border-t border-dashed border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => downloadReceiptCanvas(receipt)}
                      className="interactive-press flex items-center justify-center gap-1 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10.5px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                    >
                      <Download className="w-3 h-3" /> Save
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShare()}
                      className="interactive-press flex items-center justify-center gap-1 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[10.5px] font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-100"
                    >
                      <Share2 className="w-3 h-3" /> {copied ? 'Copied!' : 'Share'}
                    </button>
                    <button
                      type="button"
                      onClick={onDismiss}
                      className="interactive-press flex items-center justify-center py-2 rounded-lg bg-slate-900 dark:bg-white text-[10.5px] font-bold text-white dark:text-slate-900"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
