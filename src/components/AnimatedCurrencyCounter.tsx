import React, { useEffect, useRef, useState } from 'react';
import { formatCurrencyFromPaise } from '../shared/calculations.ts';
import { prefersSystemReducedMotion } from '../lib/experience.ts';

interface AnimatedCurrencyCounterProps {
  valuePaise: number;
  currency?: string;
  showDecimals?: boolean;
  className?: string;
  durationMs?: number;
}

export function AnimatedCurrencyCounter({
  valuePaise,
  currency = 'INR',
  showDecimals = false,
  className,
  durationMs = 460,
}: AnimatedCurrencyCounterProps) {
  const [displayPaise, setDisplayPaise] = useState(valuePaise);
  const prevRef = useRef(valuePaise);

  useEffect(() => {
    const from = prevRef.current;
    const to = valuePaise;
    prevRef.current = to;

    if (from === to || prefersSystemReducedMotion()) {
      setDisplayPaise(to);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayPaise(Math.round(from + (to - from) * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [valuePaise, durationMs]);

  return (
    <span className={className}>
      {formatCurrencyFromPaise(displayPaise, currency, showDecimals)}
    </span>
  );
}
