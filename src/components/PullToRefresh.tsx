import React, { useRef, useState } from 'react';
import { HAPTIC } from '../lib/haptics.ts';

export function PullToRefresh({
  onRefresh,
  children,
}: {
  onRefresh: () => Promise<void> | void;
  children: React.ReactNode;
}) {
  const startYRef = useRef<number | null>(null);
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY <= 4 && !refreshing) {
      startYRef.current = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null || refreshing) return;
    const delta = e.touches[0].clientY - startYRef.current;
    if (delta > 0 && window.scrollY <= 4) {
      setPullPx(Math.min(76, delta * 0.48));
    }
  };

  const handleTouchEnd = async () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    if (pullPx >= 54 && !refreshing) {
      setRefreshing(true);
      HAPTIC.tap();
      try {
        await onRefresh();
      } finally {
        setTimeout(() => {
          setRefreshing(false);
          setPullPx(0);
        }, 350);
      }
    } else {
      setPullPx(0);
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => void handleTouchEnd()}
      className="relative"
    >
      {(pullPx > 8 || refreshing) && (
        <div
          className="flex items-center justify-center overflow-hidden transition-all duration-150 lg:hidden"
          style={{ height: `${refreshing ? 44 : pullPx}px` }}
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-amber-800 dark:text-amber-300">
            <span className={`inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-400 text-amber-950 text-[10px] font-black ${refreshing ? 'coin-spin' : ''}`}>
              ₹
            </span>
            {refreshing ? 'Refreshing...' : pullPx >= 54 ? 'Release to refresh' : 'Pull to refresh'}
          </div>
        </div>
      )}
      {children}
    </div>
  );
}
