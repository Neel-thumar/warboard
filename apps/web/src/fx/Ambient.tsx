/** Slow weather in the margins behind the board: its own canvas, 30fps, 6 to 14 motes. */
import type { BattlefieldId } from '@chess/core';
import { useEffect, useRef } from 'react';

type Mote = { x: number; y: number; vx: number; vy: number; size: number; alpha: number; phase: number };

const range = (a: number, b: number) => a + Math.random() * (b - a);

/** Velocities are CSS px per second. */
const WEATHER: Record<BattlefieldId, { color: string; streak?: boolean; born(): Omit<Mote, 'x' | 'y' | 'phase'> }> = {
  dawn: { color: '#ffe2ad', born: () => ({ vx: range(4, 14), vy: range(-5, 3), size: range(1, 2.6), alpha: range(0.2, 0.55) }) },
  storm: { color: '#bcd2e8', streak: true, born: () => ({ vx: range(-90, -60), vy: range(520, 700), size: range(0.8, 1.4), alpha: range(0.12, 0.3) }) },
  ember: { color: '#ff8a3d', born: () => ({ vx: range(-8, 12), vy: range(-55, -22), size: range(1, 2.8), alpha: range(0.35, 0.8) }) },
  frost: { color: '#eef8ff', born: () => ({ vx: range(-8, 8), vy: range(18, 42), size: range(1, 3), alpha: range(0.3, 0.7) }) },
};

const RATE = [6, 10, 14] as const;

export function Ambient({ theme, stage, enabled }: { theme: BattlefieldId; stage: 0 | 1 | 2; enabled: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const count = useRef<number>(RATE[stage]);
  count.current = RATE[stage];

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!enabled || !canvas || !ctx) return;
    const weather = WEATHER[theme];
    const motes: Mote[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let previous = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const born = (): Mote => ({ ...weather.born(), x: range(0, width), y: range(0, height), phase: range(0, 7) });

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      // Half rate on 60Hz screens.
      if (now - previous < 30) return;
      const s = Math.min(now - previous, 100) / 1000;
      previous = now;
      while (motes.length < count.current) motes.push(born());
      motes.length = count.current;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = ctx.strokeStyle = weather.color;
      for (const m of motes) {
        m.phase += s;
        m.x = (m.x + (m.vx + Math.sin(m.phase) * 6) * s + width) % width;
        m.y = (m.y + m.vy * s + height) % height;
        ctx.globalAlpha = m.alpha * (0.75 + 0.25 * Math.sin(m.phase * 2));
        ctx.beginPath();
        if (weather.streak) {
          ctx.lineWidth = m.size;
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(m.x - m.vx * 0.03, m.y - m.vy * 0.03);
          ctx.stroke();
        } else {
          ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const run = () => {
      cancelAnimationFrame(frame);
      if (document.hidden) return;
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    };

    resize();
    run();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    document.addEventListener('visibilitychange', run);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', run);
      ctx.clearRect(0, 0, width, height);
    };
  }, [theme, enabled]);

  return enabled ? <canvas ref={ref} className="fx-ambient" aria-hidden="true" /> : null;
}
