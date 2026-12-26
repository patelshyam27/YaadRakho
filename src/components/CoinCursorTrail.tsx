import React, { useEffect, useRef } from 'react';
import { soundManager } from '../lib/soundManager.ts';

interface CoinCursorTrailProps {
  active: boolean;
  overspending?: boolean;
}

interface TrailCoin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  spinSpeed: number;
  red: boolean;
  gravity: number;
  attractTarget?: { x: number; y: number };
}

export function triggerCoinBurst(mode: 'scatter' | 'attract' | 'shower', x?: number, y?: number) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('yaadrakho:coin-burst', { detail: { mode, x, y } }));
}

export function CoinCursorTrail({ active, overspending = false }: CoinCursorTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overspendRef = useRef(overspending);

  useEffect(() => {
    overspendRef.current = overspending;
  }, [overspending]);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const coins: TrailCoin[] = [];
    let lastSpawn = 0;
    let lastClickSound = 0;
    let hoverBalanceCenter: { x: number; y: number } | null = null;
    let orbitAngle = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const spawnCoin = (
      x: number,
      y: number,
      opts?: Partial<Omit<TrailCoin, 'x' | 'y'>>,
    ) => {
      if (coins.length > 90) coins.shift();
      coins.push({
        x,
        y,
        vx: opts?.vx ?? (Math.random() - 0.5) * 1.1,
        vy: opts?.vy ?? (-0.6 - Math.random() * 0.9),
        size: opts?.size ?? (9 + Math.random() * 4),
        alpha: opts?.alpha ?? 1,
        phase: Math.random() * Math.PI * 2,
        spinSpeed: opts?.spinSpeed ?? (0.14 + Math.random() * 0.08),
        red: opts?.red ?? overspendRef.current,
        gravity: opts?.gravity ?? 0.04,
        attractTarget: opts?.attractTarget,
      });
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      const target = e.target as HTMLElement | null;
      const balanceEl = target?.closest?.('[data-balance-hover="true"]') as HTMLElement | null;
      if (balanceEl) {
        const rect = balanceEl.getBoundingClientRect();
        hoverBalanceCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      } else {
        hoverBalanceCenter = null;
      }

      if (now - lastSpawn > 38) {
        lastSpawn = now;
        spawnCoin(e.clientX + (Math.random() - 0.5) * 10, e.clientY + (Math.random() - 0.5) * 10, {
          size: e.pointerType === 'touch' ? 11 : 8.5,
          vx: (Math.random() - 0.5) * 1.2,
          vy: -0.5 - Math.random() * 0.7,
        });
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const burstCount = e.pointerType === 'touch' ? 6 : 7;
      for (let i = 0; i < burstCount; i++) {
        const angle = (Math.PI * 2 * i) / burstCount + Math.random() * 0.3;
        const speed = 1.6 + Math.random() * 1.9;
        spawnCoin(e.clientX, e.clientY, {
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.1,
          size: 9 + Math.random() * 3,
          gravity: 0.09,
        });
      }
      const now = Date.now();
      if (now - lastClickSound > 900) {
        lastClickSound = now;
        soundManager.play('click');
      }
    };

    const onBurst = (ev: Event) => {
      const detail = (ev as CustomEvent<{ mode: 'scatter' | 'attract' | 'shower'; x?: number; y?: number }>).detail;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (detail.mode === 'scatter') {
        const cx = detail.x ?? w / 2;
        const cy = detail.y ?? h * 0.6;
        for (let i = 0; i < 18; i++) {
          const ang = (Math.PI * 2 * i) / 18 + Math.random() * 0.25;
          const spd = 2.6 + Math.random() * 3.8;
          spawnCoin(cx, cy, {
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 1.5,
            size: 11 + Math.random() * 4,
            gravity: 0.12,
          });
        }
      } else if (detail.mode === 'attract') {
        const target = { x: w / 2, y: 72 };
        for (let i = 0; i < 20; i++) {
          spawnCoin(Math.random() * w, h * (0.55 + Math.random() * 0.35), {
            vx: 0,
            vy: -2,
            size: 12,
            gravity: 0,
            red: false,
            attractTarget: target,
          });
        }
      } else {
        for (let i = 0; i < 26; i++) {
          spawnCoin(Math.random() * w, -20 - Math.random() * 140, {
            vx: (Math.random() - 0.5) * 1.4,
            vy: 2.2 + Math.random() * 2.5,
            size: 10 + Math.random() * 5,
            gravity: 0.06,
            red: false,
          });
        }
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('yaadrakho:coin-burst', onBurst);

    const drawCoin = (c: TrailCoin) => {
      const rx = Math.max(0.18, Math.abs(Math.cos(c.phase)));
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, c.alpha));
      ctx.translate(c.x, c.y);
      ctx.scale(rx, 1);

      // Edge depth
      ctx.beginPath();
      ctx.arc(0, 1.5, c.size, 0, Math.PI * 2);
      ctx.fillStyle = c.red ? '#7F1D1D' : '#92400E';
      ctx.fill();

      // Face gradient
      const g = ctx.createRadialGradient(-c.size * 0.3, -c.size * 0.3, 1, 0, 0, c.size);
      if (c.red) {
        g.addColorStop(0, '#FCA5A5');
        g.addColorStop(0.55, '#EF4444');
        g.addColorStop(1, '#B91C1C');
      } else {
        g.addColorStop(0, '#FEF08A');
        g.addColorStop(0.5, '#FBBF24');
        g.addColorStop(1, '#D97706');
      }
      ctx.beginPath();
      ctx.arc(0, 0, c.size, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = c.red ? '#991B1B' : '#B45309';
      ctx.stroke();

      // ₹ symbol
      ctx.fillStyle = c.red ? '#450A0A' : '#78350F';
      ctx.font = `900 ${Math.round(c.size * 1.15)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('₹', 0, 0.8);

      ctx.restore();
    };

    const tick = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      // Orbiting coins when hovering balance card
      if (hoverBalanceCenter) {
        orbitAngle += 0.055;
        for (let i = 0; i < 3; i++) {
          const a = orbitAngle + (i * Math.PI * 2) / 3;
          drawCoin({
            x: hoverBalanceCenter.x + Math.cos(a) * 58,
            y: hoverBalanceCenter.y + Math.sin(a) * 24,
            vx: 0,
            vy: 0,
            size: 8.5,
            alpha: 0.9,
            phase: a * 1.4,
            spinSpeed: 0,
            red: overspendRef.current,
            gravity: 0,
          });
        }
      }

      for (let i = coins.length - 1; i >= 0; i--) {
        const c = coins[i];
        c.phase += c.spinSpeed;
        if (c.attractTarget) {
          c.x += (c.attractTarget.x - c.x) * 0.085;
          c.y += (c.attractTarget.y - c.y) * 0.085;
          c.alpha -= 0.015;
          if (Math.hypot(c.attractTarget.x - c.x, c.attractTarget.y - c.y) < 18) {
            c.alpha = 0;
          }
        } else {
          c.x += c.vx;
          c.y += c.vy;
          c.vy += c.gravity;
          c.alpha -= c.red ? 0.028 : 0.019;
          c.size *= 0.992;
        }
        if (c.alpha <= 0.02 || c.size < 2.2) {
          coins.splice(i, 1);
          continue;
        }
        drawCoin(c);
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('yaadrakho:coin-burst', onBurst);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-[85]"
      aria-hidden="true"
    />
  );
}
