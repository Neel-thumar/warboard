/** Three inks and a pen. Drawing units: 100 = one square, y grows downwards, (0, 0) is where a figure stands. */
export const PAPER = '#fdf9ee';
export const PETROL = '#1d3340';
export const SLATE = '#3f5c69';
export const SAGE = '#8fa8a4';
export const MIST = '#cfd8cf';
export const MADDER = '#c34d38';
export const STRAW = '#e6c078';

export class Ink {
  /** Default line: petrol on the Morning house, pale on the Evening house. */
  pen = PETROL;
  width = 2.6;
  constructor(readonly g: CanvasRenderingContext2D) {
    g.lineJoin = g.lineCap = 'round';
  }
  private path(d: string | Path2D) { return typeof d === 'string' ? new Path2D(d) : d; }
  /** A printed shape: the colour sits a hair off the line, as in a cheap old print. */
  shape(d: string | Path2D, fill?: string, width = this.width, pen = this.pen) {
    const p = this.path(d);
    const { g } = this;
    if (fill) {
      g.fillStyle = fill;
      g.fill(p);
    }
    if (width) this.line(p, width, pen);
    return this;
  }
  /** A pen line that swells: two strokes, slightly apart. */
  line(d: string | Path2D, width = this.width, pen = this.pen) {
    const p = this.path(d);
    const { g } = this;
    g.strokeStyle = pen;
    g.lineWidth = width * 0.82;
    g.stroke(p);
    g.save();
    g.translate(width * 0.16, width * 0.2);
    g.lineWidth = width * 0.6;
    g.stroke(p);
    g.restore();
    return this;
  }
  oval(x: number, y: number, rx: number, ry = rx, fill?: string, width = this.width, pen = this.pen, turn = 0) {
    const p = new Path2D();
    p.ellipse(x, y, rx, ry, turn, 0, 7);
    return this.shape(p, fill, width, pen);
  }
  /** Fine printed lines inside a shape. */
  hatch(d: string | Path2D, gap = 4, angle = -0.8, width = 0.9, pen = this.pen, span = 110) {
    const { g } = this;
    g.save();
    g.clip(this.path(d));
    g.rotate(angle);
    g.strokeStyle = pen;
    g.lineWidth = width;
    g.beginPath();
    for (let y = -span; y < span; y += gap) {
      g.moveTo(-span, y);
      g.lineTo(span, y);
    }
    g.stroke();
    g.restore();
    return this;
  }
  dots(x: number, y: number, r: number, pen = MADDER, gap = 3) {
    this.g.fillStyle = pen;
    for (let a = -r; a <= r; a += gap) for (let b = -r; b <= r; b += gap) {
      const k = 1 - Math.hypot(a, b) / r;
      if (k <= 0) continue;
      this.g.beginPath();
      this.g.arc(x + a + (Math.round(b / gap) & 1 ? gap / 2 : 0), y + b, 0.5 + k * 1.1, 0, 7);
      this.g.fill();
    }
    return this;
  }
  /** Brass paper fastener. */
  brad(x: number, y: number, r = 3) {
    return this.oval(x, y, r, r, STRAW, 1.3, PETROL).line(`M${x - r * 0.4},${y - r * 0.3}l${r * 0.6},${r * 0.5}`, 0.8, PETROL);
  }
}
export type Draw = (ink: Ink) => void;

/** A row of bumps or teeth from (x0, y) to (x1, y), as path commands continuing a path. */
export const hem = (x0: number, x1: number, y: number, n: number, depth: number, sharp: boolean) => {
  const s = (x1 - x0) / n;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = x0 + s * i;
    d += sharp ? `L${a + s / 2},${y + depth}L${a + s},${y}` : `Q${a + s / 2},${y + depth * 2} ${a + s},${y}`;
  }
  return d;
};
