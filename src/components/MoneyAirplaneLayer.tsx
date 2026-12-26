import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export interface AirplaneFlight {
  id: string;
  amountPaise: number;
  label: string;
}

interface MoneyAirplaneLayerProps {
  flights: AirplaneFlight[];
}

function noteColorForAmount(rupees: number): { bg: string; border: string; accent: string; tag: string } {
  if (rupees >= 2000) return { bg: '#FCE7F3', border: '#DB2777', accent: '#9D174D', tag: '₹2000' };
  if (rupees >= 500) return { bg: '#ECFDF5', border: '#059669', accent: '#065F46', tag: '₹500' };
  if (rupees >= 200) return { bg: '#FFEDD5', border: '#EA580C', accent: '#9A3412', tag: '₹200' };
  if (rupees >= 100) return { bg: '#EDE9FE', border: '#7C3AED', accent: '#5B21B6', tag: '₹100' };
  return { bg: '#FEF9C3', border: '#CA8A04', accent: '#854D0E', tag: `₹${Math.max(1, Math.round(rupees))}` };
}

function airplaneCountForAmount(rupees: number): { count: number; scale: number; worriedWallet: boolean } {
  if (rupees > 5000) return { count: 2, scale: 1.45, worriedWallet: true };
  if (rupees >= 2001) return { count: 5, scale: 1.0, worriedWallet: false };
  if (rupees >= 501) return { count: 3, scale: 1.0, worriedWallet: false };
  if (rupees >= 101) return { count: 1, scale: 1.15, worriedWallet: false };
  return { count: 1, scale: 0.85, worriedWallet: false };
}

function PaperPlaneSvg({ color, border, size }: { color: string; border: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className="drop-shadow-lg">
      <path d="M4 34 L60 8 L40 56 L30 38 Z" fill={color} stroke={border} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M60 8 L30 38 L34 48 Z" fill={border} opacity="0.28" />
      <path d="M4 34 L30 38 L60 8" stroke={border} strokeWidth="1.8" strokeLinejoin="round" />
      <text x="32" y="34" fontSize="11" fontWeight="900" fill={border} transform="rotate(-24 32 34)">₹</text>
    </svg>
  );
}

export function MoneyAirplaneLayer({ flights }: MoneyAirplaneLayerProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-[92] overflow-hidden" aria-hidden="true">
      <AnimatePresence>
        {flights.map((flight) => {
          const rupees = flight.amountPaise / 100;
          const note = noteColorForAmount(rupees);
          const { count, scale, worriedWallet } = airplaneCountForAmount(rupees);

          return (
            <React.Fragment key={flight.id}>
              {/* Phase 1: Stylized Currency Note Folding Inward */}
              <motion.div
                initial={{ opacity: 0, scale: 0.65, y: 20 }}
                animate={{ opacity: [0, 1, 1, 0], scale: [0.65, 1.05, 0.85, 0.15] }}
                transition={{ duration: 0.62, times: [0, 0.2, 0.6, 1] }}
                className="fixed left-1/2 bottom-28 -translate-x-1/2"
              >
                <div
                  className="note-fold-morph w-32 h-16 rounded-lg border-2 flex items-center justify-between px-3 shadow-xl font-mono font-black"
                  style={{ backgroundColor: note.bg, borderColor: note.border, color: note.accent }}
                >
                  <span className="text-xs">₹</span>
                  <span className="text-base">{note.tag}</span>
                  <span className="text-[10px]">BYE!</span>
                </div>
              </motion.div>

              {/* Worried wallet pop for > ₹5,000 */}
              {worriedWallet && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.6, y: 12 }}
                  animate={{ opacity: [0, 1, 1, 0], scale: [0.6, 1.15, 1.0, 0.9], y: [12, -16, -24, -40] }}
                  transition={{ duration: 2.1, delay: 0.2 }}
                  className="fixed left-1/2 bottom-24 -translate-x-1/2 px-3 py-1.5 rounded-full bg-rose-600 text-white text-xs font-extrabold shadow-lg flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>😰👛</span> Big flight departing!
                </motion.div>
              )}

              {/* Phase 2: Curved Dotted Trail SVG */}
              <svg
                className="fixed inset-0 w-full h-full"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {Array.from({ length: count }).map((_, i) => {
                  const yEnd = Math.max(8, 28 - i * 5 + (i % 2 === 0 ? -4 : 6));
                  const ctrlY = Math.max(12, 46 - i * 6);
                  return (
                    <motion.path
                      key={`trail-${i}`}
                      d={`M 48 76 Q ${60 + (i - 1) * 8} ${ctrlY}, 102 ${yEnd}`}
                      fill="none"
                      stroke={note.border}
                      strokeWidth="0.38"
                      strokeDasharray="1.4 1.6"
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: [0, 1], opacity: [0, 0.72, 0] }}
                      transition={{ duration: 1.55, delay: 0.38 + i * 0.14, ease: 'easeInOut' }}
                    />
                  );
                })}
              </svg>

              {/* Phase 3: Flying Paper Airplanes */}
              {Array.from({ length: count }).map((_, i) => {
                const spreadY = (i - (count - 1) / 2) * 52;
                return (
                  <motion.div
                    key={`plane-${i}`}
                    initial={{ x: '-4vw', y: 0, opacity: 0, rotate: -14, scale: 0.45 * scale }}
                    animate={{
                      x: ['0vw', '24vw', '56vw'],
                      y: [0, -110 + spreadY * 0.6, -240 + spreadY],
                      opacity: [0, 1, 1, 0],
                      rotate: [-16, -28, -10],
                      scale: [0.55 * scale, 1.05 * scale, 0.75 * scale],
                    }}
                    transition={{
                      duration: 1.55,
                      delay: 0.35 + i * 0.14,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    style={{ position: 'fixed', left: '46vw', bottom: '18vh' }}
                  >
                    <PaperPlaneSvg
                      color={note.bg}
                      border={note.border}
                      size={Math.round(48 * scale)}
                    />
                  </motion.div>
                );
              })}
            </React.Fragment>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
