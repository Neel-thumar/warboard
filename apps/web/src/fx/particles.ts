/** One canvas over the board with a fixed pool. Positions are board fractions (0..1), so resizing is free. */
export type ParticleType = 'spark' | 'shard' | 'dust' | 'ember' | 'ring' | 'line';

export type ParticleSpec = {
  type: ParticleType;
  x: number;
  y: number;
  /** End of a line. */
  x2?: number;
  y2?: number;
  vx?: number;
  vy?: number;
  /** Downward acceleration, board heights per s². */
  g?: number;
  /** ms */
  life: number;
  delay?: number;
  /** Board fraction; the final radius for rings. */
  size: number;
  color: string;
  edge?: string;
  spin?: number;
  /** Lines: draw at full length at once (reduced motion). */
  still?: boolean;
};

type Particle = ParticleSpec & { alive: boolean; age: number; rot: number };

const POOL = 80;
/** The canvas reaches this far past the board on every side. */
const MARGIN = 0.1;

export class Particles {
  private pool: Particle[] = Array.from({ length: POOL }, () => ({
    alive: false, age: 0, rot: 0, type: 'dust' as const, x: 0, y: 0, life: 0, size: 0, color: '',
  }));
  private canvas: HTMLCanvasElement | null = null;
  private observer: ResizeObserver | null = null;
  private frame = 0;
  private previous = 0;
  cap = POOL;

  constructor(private readonly getCanvas: () => HTMLCanvasElement | null) {}

  spawn(spec: ParticleSpec) {
    if (!this.attach()) return;
    let live = 0;
    let free: Particle | undefined;
    for (const p of this.pool) {
      if (p.alive) live++;
      else free ??= p;
    }
    // Lines and rings carry information, so they may exceed the cap while the pool has room.
    if (!free || (live >= this.cap && spec.type !== 'line' && spec.type !== 'ring')) return;
    Object.assign(free, {
      x2: 0, y2: 0, vx: 0, vy: 0, g: 0, delay: 0, spin: 0, edge: undefined, still: false,
      ...spec,
      alive: true,
      age: -(spec.delay ?? 0),
      rot: Math.random() * Math.PI * 2,
    });
    if (!this.frame && !document.hidden) this.start();
  }

  clear() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    for (const p of this.pool) p.alive = false;
    const c = this.canvas;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  }

  destroy() {
    this.clear();
    this.observer?.disconnect();
    this.observer = null;
    this.canvas = null;
    document.removeEventListener('visibilitychange', this.visibility);
  }

  private attach(): boolean {
    const canvas = this.getCanvas();
    if (!canvas) return false;
    if (canvas !== this.canvas) {
      this.destroy();
      this.canvas = canvas;
      this.resize();
      this.observer = new ResizeObserver(this.resize);
      this.observer.observe(canvas);
      document.addEventListener('visibilitychange', this.visibility);
    }
    return true;
  }

  private resize = () => {
    const c = this.canvas;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(c.clientWidth * dpr);
    c.height = Math.round(c.clientHeight * dpr);
  };

  // Effects are short: whatever was running when the tab was hidden is stale.
  private visibility = () => {
    if (document.hidden) this.clear();
  };

  private start() {
    this.previous = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    const c = this.canvas;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return void (this.frame = 0);
    const dt = Math.min(Math.max(now - this.previous, 0), 50);
    this.previous = now;
    ctx.clearRect(0, 0, c.width, c.height);
    const unit = c.width / (1 + MARGIN * 2);
    const px = (v: number) => (v + MARGIN) * unit;
    let alive = false;

    for (const p of this.pool) {
      if (!p.alive) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.alive = false;
        continue;
      }
      alive = true;
      if (p.age < 0) continue;
      const s = dt / 1000;
      p.vy! += p.g! * s;
      p.x += p.vx! * s;
      p.y += p.vy! * s;
      p.rot += p.spin! * s;
      this.draw(ctx, p, p.age / p.life, px, p.size * unit);
    }
    ctx.globalAlpha = 1;
    this.frame = alive ? requestAnimationFrame(this.tick) : 0;
  };

  private draw(ctx: CanvasRenderingContext2D, p: Particle, t: number, px: (v: number) => number, size: number) {
    const x = px(p.x);
    const y = px(p.y);
    ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
    ctx.fillStyle = ctx.strokeStyle = p.color;
    ctx.beginPath();
    switch (p.type) {
      case 'ring':
        ctx.globalAlpha = 1 - t;
        ctx.lineWidth = Math.max(1.5, size * 0.14 * (1 - t));
        ctx.arc(x, y, size * (0.3 + 0.7 * (1 - (1 - t) ** 3)), 0, Math.PI * 2);
        ctx.stroke();
        return;
      case 'line': {
        const reach = p.still ? 1 : Math.min(1, t / 0.3);
        ctx.globalAlpha *= 0.85;
        ctx.lineWidth = size;
        ctx.lineCap = 'round';
        ctx.moveTo(x, y);
        ctx.lineTo(x + (px(p.x2!) - x) * reach, y + (px(p.y2!) - y) * reach);
        ctx.stroke();
        return;
      }
      case 'spark':
        // A streak along its velocity.
        ctx.lineWidth = size * 0.5;
        ctx.lineCap = 'round';
        ctx.moveTo(x, y);
        ctx.lineTo(x - (px(p.vx!) - px(0)) * 0.04, y - (px(p.vy!) - px(0)) * 0.04);
        ctx.stroke();
        return;
      case 'shard': {
        for (let i = 0; i < 3; i++) {
          const a = p.rot + (i * Math.PI * 2) / 3;
          const r = i === 0 ? size * 1.5 : size * 0.8;
          ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        if (p.edge) {
          ctx.lineWidth = 1;
          ctx.strokeStyle = p.edge;
          ctx.stroke();
        }
        return;
      }
      default:
        // dust swells and fades; embers stay small and bright.
        if (p.type === 'dust') ctx.globalAlpha = 0.5 * (1 - t);
        ctx.arc(x, y, p.type === 'dust' ? size * (0.6 + t) : size, 0, Math.PI * 2);
        ctx.fill();
    }
  }
}
