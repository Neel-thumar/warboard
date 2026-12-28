/**
 * The black hole, as it would really look (after Luminet, 1979): every pixel follows its ray of light back round the hole to
 * the point of the disc it came from. That map is made once per size; turning the disc is then only a table lookup.
 * Lengths are in units of the hole's mass: the shadow has a radius of 5.196, the disc reaches from 6 to 21.
 */
type G = CanvasRenderingContext2D;
export const SHADOW = 5.196;
const INNER = 6, OUTER = 21, TILT = 1.39, HALF_W = 22, HALF_H = 12.5;
const NB = 900, NF = 170, STEP = 0.04, BMAX = 26;

let rays: Float32Array | null = null;
/** 1/r along the ray, for each distance b at which it was aimed past the hole. -1: gone; 9: fallen in. */
function trace() {
  if (rays) return rays;
  rays = new Float32Array(NB * NF);
  for (let i = 0; i < NB; i++) {
    let u = 0, v = 1 / Math.max(0.02, (i / (NB - 1)) * BMAX), end = 0;
    for (let k = 0; k < NF; k++) {
      rays[i * NF + k] = end || u;
      if (end) continue;
      for (let s = 0; s < 4; s++) { v += (3 * u * u - u) * (STEP / 4); u += v * (STEP / 4); }
      if (u > 0.5) end = 9; else if (u < 0) end = -1;
    }
  }
  return rays;
}

/** Gas drawn out into streaks: long along the orbit, thin across it. */
const TR = 64, TA = 1024;
let gas: Float32Array | null = null;
function streaks() {
  if (gas) return gas;
  gas = new Float32Array(TR * TA);
  let s = 77;
  const r = () => ((s = (s * 16807) % 2147483647) & 0xffff) / 0x10000;
  for (let n = 0; n < 1500; n++) {
    const row = r() * TR, a = r() * TA, long = 28 + r() * r() * 300, thin = 0.5 + r() * 1.5, k = (r() - 0.42) * 0.8;
    for (let j = Math.max(0, Math.floor(row - 3 * thin)); j < Math.min(TR, row + 3 * thin); j++) {
      const w = Math.exp(-(((j - row) / thin) ** 2)) * k;
      for (let i = 0; i < long; i++) { const at = j * TA + ((Math.floor(a) + i) % TA); gas[at]! += w * Math.sin((i / long) * Math.PI); }
    }
  }
  for (let i = 0; i < gas.length; i++) gas[i] = Math.max(0.12, Math.min(2, 0.85 + gas[i]! * 1.15));
  return gas;
}

/** From the cool outer edge to the hot inner one: brown, ember, warm white. Never a pure colour. */
const RAMP = (() => {
  const stops: [number, number, number, number][] = [[0, 58, 27, 18], [0.22, 126, 56, 32], [0.46, 206, 106, 54], [0.7, 238, 176, 112], [1, 255, 238, 208]], out = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const u = i / 255, k = Math.max(1, stops.findIndex((q) => q[0] >= u)), a = stops[k - 1]!, b = stops[k]!, t = (u - a[0]) / (b[0] - a[0]);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = a[c + 1]! + (b[c + 1]! - a[c + 1]!) * t;
  }
  return out;
})();

type Hits = { at: Int32Array; light: Float32Array; row: Float32Array; turn: Float32Array; speed: Float32Array; black: [number, number][]; back: Uint8Array };
type Map_ = { w: number; h: number; hits: Hits; pic: HTMLCanvasElement; data: ImageData; drawn: string; when: number };
const maps = new Map<number, Map_>();
function mapOf(q: number): Map_ {
  const steps = holeSteps(q);
  for (;;) { const s = steps.next(); if (s.done) return s.value; }
}
/** Quality of the map for a hole of this size, for `holeSteps` and `grown`. */
export const holeSize = (R: number, ratio: number) => Math.min(14, Math.max(2.5, Math.ceil((R / SHADOW) * ratio * 1.25 * 2) / 2));
/** Makes a map a little at a time, for a page that is moving meanwhile. */
export function* holeSteps(q: number): Generator<void, Map_> {
  let m = maps.get(q);
  if (m) return m;
  const w = Math.ceil(HALF_W * 2 * q), h = Math.ceil(HALF_H * 2 * q), path = trace(), sinI = Math.sin(TILT), cosI = Math.cos(TILT);
  const at: number[] = [], light: number[] = [], row: number[] = [], turn: number[] = [], speed: number[] = [], black: [number, number][] = [], back: number[] = [];
  yield;
  streaks();
  for (let j = 0; j < h; j++) { if (j % 3 === 2) yield; for (let i = 0; i < w; i++) {
    const x = (i + 0.5) / q - HALF_W, y = HALF_H - (j + 0.5) / q, b = Math.hypot(x, y), n = j * w + i;
    if (b >= BMAX) continue;
    const sinA = x / b, cosA = y / b, dark = Math.min(1, Math.max(0, (SHADOW - b) * q + 0.5));
    if (dark > 0) black.push([n, dark]);
    let first = Math.atan2(cosI, -sinI * cosA);
    if (first < 0) first += Math.PI;
    const bi = Math.min(NB - 1.001, (b / BMAX) * (NB - 1)), b0 = Math.floor(bi), bf = bi - b0;
    for (let order = 0; order < 2; order++) {
      const f = (first + order * Math.PI) / STEP, f0 = Math.floor(f);
      if (f0 >= NF - 1) break;
      const read = (bb: number) => { const p = path[bb * NF + f0]!, r = path[bb * NF + f0 + 1]!; return p < 0 || r < 0 ? -1 : p > 1 || r > 1 ? 9 : p + (r - p) * (f - f0); };
      const ua = read(b0), ub = read(b0 + 1);
      let u = ua < 0 || ua > 1 ? ub : ub < 0 || ub > 1 ? ua : ua + (ub - ua) * bf;
      if (u <= 0 || u > 1) { u = 0; }
      const r = u ? 1 / u : 0;
      if (r < INNER || r > OUTER) continue;
      const phi = first + order * Math.PI, px = r * Math.sin(phi) * sinA, py = r * (Math.cos(phi) * sinI - Math.sin(phi) * cosA * cosI);
      const omega = r ** -1.5, shift = Math.sqrt(1 - 3 / r) / (1 + omega * b * sinI * sinA);
      const edge = Math.min(1, (OUTER - r) / 7) ** 1.3;
      const flux = (1 - Math.sqrt(INNER / r) * 0.93) * (9 / r) ** 1.5 * edge * shift ** 2.2 * 4.6 * (order ? 0.9 : 1);
      if (flux < 0.012) continue;
      at.push(n); light.push(flux); row.push(Math.min(TR - 1.01, ((r - INNER) / (OUTER - INNER)) * TR)); turn.push(((Math.atan2(py, px) / (2 * Math.PI) + 1) % 1) * TA); speed.push(omega); back.push(order ? 1 : y > 0 && b < SHADOW ? 0 : 0);
    }
  } }
  const pic = Object.assign(document.createElement('canvas'), { width: w, height: h });
  m = { w, h, pic, data: pic.getContext('2d')!.createImageData(w, h), drawn: '', when: 0, hits: { at: Int32Array.from(at), light: Float32Array.from(light), row: Float32Array.from(row), turn: Float32Array.from(turn), speed: Float32Array.from(speed), black, back: Uint8Array.from(back) } };
  if (maps.size > 5) { const old = maps.keys().next().value!; maps.get(old)!.pic.width = 0; maps.delete(old); }
  maps.set(q, m);
  return m;
}
/** The disc winds itself up as it turns, so two pictures of it take turns and each begins anew while the other is seen. */
const TURN = 170;

/** Makes the map for a hole that is about to open, while nothing moves yet; the size goes into `grown`. */
export function holeAhead(R: number, ratio: number) { const q = Math.min(10, Math.max(2.5, Math.ceil((R / SHADOW) * ratio * 2) / 2)); mapOf(q); streaks(); return q; }
/** `grown`: one map for all sizes of a hole that opens. `t`: how far the disc has turned; `heat`: 1 at rest, more when something has fallen in, 0 when all is over. */
export function paintHole(g: G, x: number, y: number, R: number, lean: number, t: number, heat = 1, ratio = 1, grown = 0) {
  if (R < 1) return;
  // Sizes come in steps, so that a growing hole does not need a new map in every frame.
  const m = mapOf(grown || holeSize(R, ratio)), key = `${t.toFixed(2)}|${heat.toFixed(2)}`;
  // Half the frames are enough for gas; the other half belongs to the pieces.
  const now = performance.now();
  if (m.drawn !== key && now - m.when > (m.w > 330 ? 48 : 26)) {
    m.drawn = key; m.when = now;
    const { data, hits: { at, light, row, turn, speed, black } } = m, d = data.data, tex = streaks();
    d.fill(0);
    for (const [n, a] of black) { d[n * 4] = 3; d[n * 4 + 1] = 5; d[n * 4 + 2] = 10; d[n * 4 + 3] = a * 255; }
    const ta = ((t % TURN) + TURN) % TURN, tb = (ta + TURN / 2) % TURN, wa = 1 - Math.abs(ta / TURN - 0.5) * 2, wb = 1 - wa, k = TA / (2 * Math.PI);
    for (let i = 0; i < at.length; i++) {
      // Between two rows of the gas, or the thin streaks get teeth.
      const l = row[i]!, l0 = l | 0, lf = l - l0, line = l0 * TA, a = turn[i]!, s = speed[i]! * k, pa = line + ((a + s * ta) & (TA - 1)), pb = line + ((a + s * tb + 400) & (TA - 1));
      const v = light[i]! * heat * ((tex[pa]! * (1 - lf) + tex[pa + TA]! * lf) * wa + (tex[pb]! * (1 - lf) + tex[pb + TA]! * lf) * wb);
      const p = at[i]! * 4, c = Math.min(255, (v / (0.55 + v)) * 285) | 0, alpha = Math.min(1, v * 1.9), under = (d[p + 3]! / 255) * (1 - alpha), sum = alpha + under;
      if (sum <= 0) continue;
      for (let o = 0; o < 3; o++) d[p + o] = (RAMP[c * 3 + o]! * alpha + d[p + o]! * under) / sum;
      d[p + 3] = sum * 255;
    }
    m.pic.getContext('2d')!.putImageData(data, 0, 0);
  }
  const u = R / SHADOW;
  g.save();
  g.translate(x, y); g.rotate(lean);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  // The last light that still escapes: a hairline, always sharp. The near side of the disc lies in front of it.
  g.strokeStyle = `rgba(255,232,200,${0.5 * Math.min(1, heat)})`; g.lineWidth = Math.max(0.6, R * 0.022);
  g.beginPath(); g.arc(0, 0, R * 1.02, 0, 7); g.stroke();
  g.drawImage(m.pic, -HALF_W * u, -HALF_H * u, HALF_W * 2 * u, HALF_H * 2 * u);
  g.restore();
}
