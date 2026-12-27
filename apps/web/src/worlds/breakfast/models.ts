/**
 * The crockery, as it is sculpted. Not part of the site: `bake.ts` casts these forms into models.bin.
 * The crockery. One square is one unit. Every model stands on y = 0, faces +x, and is cut into the parts that
 * move on their own. Names: `<type><colour>:<part>`, e.g. "qw:lid".
 */
import type { BufferGeometry, Vector3 } from 'three';
import type { Color as Side, PieceSymbol } from '@chess/core';
import { rng } from '../kit/timeline';
import {
  ball, blend, blob, box, c, cut, drum, join, len, limb, put, revolve, sculpt, skin, tube, turn, twin, weld,
  type Corner, type Print, type Sdf, type Skin,
} from './geo';
import { PIVOT, STRIP } from './measure';

type House = { body: Skin; trim: Skin; band: Skin; metal: Skin; dark: Skin; shell: Skin; crust: Skin; crumb: Skin };
const HOUSE: Record<Side, House> = {
  w: {
    body: { ...skin('#f1eee4', 0.13), wear: 0.55 }, trim: skin('#1c4096', 0.14), band: skin('#1c4096', 0.14),
    metal: skin('#eceef0', 0.3, 0.8), dark: skin('#1d1a18', 0.7), shell: skin('#f4e6d2', 0.42),
    crust: skin('#a4602a', 0.85), crumb: skin('#e2ab62', 0.9),
  },
  b: {
    body: skin('#101317', 0.27), trim: { ...skin('#bb6a3a', 0.33, 1), wear: 0 }, band: { ...skin('#a95d33', 0.36, 1), wear: 0 },
    metal: { ...skin('#c27443', 0.3, 1), wear: 0 }, dark: { ...skin('#060505', 0.8), wear: 0 }, shell: { ...skin('#4a2415', 0.36), wear: 0 },
    crust: skin('#5e3216', 0.85), crumb: skin('#b87a3c', 0.9),
  },
};
const print = (strip: readonly [number, number], repeat: number, y0: number, y1: number): Print => ({ v0: strip[0], v1: strip[1], repeat, y0, y1 });

const eggProfile = (n: number): Corner[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = (i / n) * Math.PI;
  const y = 0.245 - Math.cos(a) * 0.245;
  // Fuller below the middle, as real eggs stand in a cup: blunt end down.
  return c(Math.sin(a) * 0.187 * (1 - 0.13 * (y / 0.49 - 0.45)), y, 0.003);
});

function pawn(h: House) {
  const cup = turn([
    c(0, 0, 0, { skin: h.body }), c(0.185, 0, 0.02), c(0.2, 0.035, 0.018, { skin: h.trim }), c(0.165, 0.062, 0.014, { skin: h.body }),
    c(0.07, 0.1, 0.03), c(0.062, 0.135, 0.03), c(0.1, 0.17, 0.02, { skin: h.band }), c(0.125, 0.187, 0.012, { skin: h.body, print: print(STRIP.dots, 1, 0.17, 0.335) }),
    c(0.192, 0.235, 0.05, { print: print(STRIP.dots, 1, 0.185, 0.335) }), c(0.212, 0.335, 0.01, { skin: h.trim }), c(0.216, 0.36, 0.014), c(0.19, 0.362, 0.012, { skin: h.body }),
    c(0.165, 0.26, 0.05), c(0.0, 0.2, 0),
  ], 48);
  const oval = (n: number) => eggProfile(n).map((p) => [p.r, p.y] as [number, number]);
  const egg = revolve(oval(30), 48, h.shell);
  // The same egg with cracks, only seen for the held beat of a blow.
  const cracked = revolve(oval(60), 90, h.shell);
  const r = rng('crack');
  const lines: [number, number, number, number][] = [];
  for (let k = 0; k < 9; k++) {
    let a = (k / 9) * Math.PI * 2 + r() * 0.4, y = 0.36;
    for (let s = 0; s < 7; s++) {
      const na = a + (r() - 0.5) * 0.75, ny = y + (k % 2 ? -1 : 0.42) * (0.02 + r() * 0.035);
      lines.push([a, y, na, ny]);
      a = na; y = ny;
    }
  }
  const pos = cracked.getAttribute('position'), col = cracked.getAttribute('color'), surf = cracked.getAttribute('surf');
  for (let i = 0; i < pos.count; i++) {
    const a = (Math.atan2(pos.getZ(i), pos.getX(i)) + Math.PI * 2) % (Math.PI * 2), y = pos.getY(i);
    let d = 1;
    for (const [a0, y0, a1, y1] of lines) {
      const ax = (((a - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 0.18, bx = (a1 - a0) * 0.18, by = y1 - y0, ay = y - y0;
      const u = Math.min(1, Math.max(0, (ax * bx + ay * by) / (bx * bx + by * by)));
      d = Math.min(d, len(ax - bx * u, ay - by * u));
    }
    if (d < 0.0065) { col.setXYZ(i, 0.09, 0.05, 0.03); surf.setXYZW(i, 0.9, 0, 0, 0); }
  }
  // What is left standing: the lower shell with a torn rim.
  const teeth = Array.from({ length: 13 }, () => r());
  const rim = (a: number) => {
    const t = ((a / (Math.PI * 2)) * 13) % 13, k = Math.floor(t), u = t - k;
    return 0.2 + 0.075 * (teeth[k]! + (teeth[(k + 1) % 13]! - teeth[k]!) * u);
  };
  const inner = { ...skin('#efe6da', 0.6), wear: 0 };
  const low = eggProfile(20).filter((p) => p.y < 0.3);
  const torn = turn([...low, { ...low.at(-1)!, r: low.at(-1)!.r - 0.012, skin: inner }, ...low.slice(0, -1).reverse().map((p) => ({ ...p, r: Math.max(0, p.r - 0.012), y: p.y + 0.012 }))], 52, h.shell,
    (a, rad, y) => (y > rim(a) ? [rad + (y - rim(a)) * 0.1, rim(a)] : [rad, y]));
  // The part that comes off, upside down it is a hat: same torn line, seen from the other side.
  const high = eggProfile(28).filter((p) => p.y > 0.17);
  const lid = turn([...[...high].reverse().map((p) => ({ ...p, r: Math.max(0, p.r - 0.012), y: p.y - 0.012 })), { ...high[0]!, skin: h.shell }, ...high.slice(1)], 52, inner,
    (a, rad, y) => (y < rim(a) ? [rad, rim(a)] : [rad, y]));
  return { cup, egg, cracked, torn, hat: lid };
}

/** Edge of a painted zone: 1 inside (d < 0), 0 outside, soft over one brush width. */
const zone = (d: number, soft = 0.012) => Math.min(1, Math.max(0, 1 - d / soft));

function knight(h: House, iron: boolean) {
  const legs = twin(join(0.05,
    limb([0.13, 0.28, 0.095], 0.09, [0.165, 0.06, 0.125], 0.055), limb([-0.17, 0.3, 0.095], 0.1, [-0.215, 0.06, 0.125], 0.058)));
  const hooves = twin((x, y, z) => Math.min(drum(0.17, 0.035, 0.127, 0.071, 0.036, 0.018)(x, y, z), drum(-0.22, 0.035, 0.127, 0.073, 0.036, 0.018)(x, y, z)));
  // The neck is one arch from the withers to the ears, and the comb of the mane follows it.
  const crest = (u: number): [number, number] => [-0.05 + 0.17 * u, 0.6 + 0.47 * u];
  const mane: Sdf = (x, y, z) => {
    let d = 9;
    for (let i = 0; i < 7; i++) {
      const [mx, my] = crest(i / 6);
      d = Math.min(d, len(x - mx, y - my, z * 1.35) - 0.07);
    }
    return d;
  };
  const eye = twin(ball(0.315, 0.925, 0.092, 0.027));
  const nostril = twin(ball(0.525, 0.72, 0.05, 0.018));
  const solid = join(0.08,
    blob(-0.03, 0.4, 0, 0.3, 0.205, 0.205), blob(0.13, 0.44, 0, 0.18, 0.2, 0.185), blob(-0.19, 0.42, 0, 0.17, 0.19, 0.195),
    limb([0.09, 0.46, 0], 0.19, [0.165, 0.72, 0], 0.145), limb([0.165, 0.72, 0], 0.145, [0.19, 0.94, 0], 0.115));
  const head = join(0.06, solid,
    limb([0.23, 0.95, 0], 0.118, [0.475, 0.755, 0], 0.075, 0.86), twin(ball(0.25, 0.85, 0.045, 0.085)));
  const withLegs = join(0.045, head, legs);
  const ears = twin(limb([0.17, 1.02, 0.06], 0.045, [0.17, 1.17, 0.08], 0.01));
  const tail = tube([[-0.31, 0.5, 0], [-0.43, 0.64, 0], [-0.55, 0.54, 0], [-0.5, 0.32, 0], [-0.32, 0.31, 0]], [0.048, 0.042, 0.04, 0.04, 0.044], 14);
  const well = drum(-0.17, 0.6, 0, 0.105, 0.055, 0.016);
  const form = cut(0.012, cut(0.02, join(0.022, withLegs, mane, ears, hooves, tail, well), drum(-0.17, 0.66, 0, 0.077, 0.12, 0.01)),
    join(0.01, limb([0.505, 0.69, -0.1], 0.012, [0.505, 0.69, 0.1], 0.012), nostril));
  const all = join(0.004, form, eye);
  const milk = { ...skin('#fbf3e2', 0.18), wear: 0 };
  const paint = (p: Vector3): Skin => {
    const { x, y, z } = p;
    const well2 = len(x + 0.17, z);
    if (well2 < 0.086 && y > 0.5 && y < 0.638) return milk;
    let s = h.body;
    // Bridle: a strap over the nose and one behind the jaw.
    const along = (x - 0.23) * 0.78 + (0.95 - y) * 0.62;
    if (x > 0.16 && y > 0.68) s = blend(h.band, s, Math.max(zone(Math.abs(along - 0.19) - 0.013), zone(Math.abs(along - 0.035) - 0.013)));
    if (y > 0.56) s = blend(h.trim, s, zone(mane(x, y, z) - 0.009));
    s = blend(h.trim, s, zone(Math.max(y - 0.07, hooves(x, y, z) - 0.02)));
    s = blend(h.trim, s, zone(Math.max(Math.abs(y - 0.652) - 0.014, well2 - 0.13)));
    s = blend(iron ? { ...h.trim } : { ...h.dark, rough: 0.08 }, s, zone(eye(x, y, z) - 0.001, 0.006));
    return blend(h.dark, s, zone(nostril(x, y, z), 0.006));
  };
  const g = sculpt('knight', [-0.62, -0.02, -0.26], [0.6, 1.2, 0.26], 0.0125, (x, y, z) => Math.max(all(x, y, z), -y), paint,
    (p, n) => [((p.x + 0.05) / 0.36) * 0.25 + 0.125, STRIP.rose[0] + ((p.y - 0.25) / 0.36) * 0.4,
      Math.abs(n.z) > 0.3 && p.y > 0.26 && p.y < 0.6 && Math.abs(p.x + 0.05) < 0.175 ? 1 : 0]);
  return { body: put(g, 0.02, 0, 0, 0.86) };
}

function bishop(h: House, iron: boolean) {
  const body = turn([
    c(0, 0, 0, { skin: h.body }), c(0.235, 0, 0.025), c(0.25, 0.05, 0.02, { skin: h.trim }), c(0.225, 0.085, 0.015, { skin: h.body }),
    c(0.2, 0.13, 0.04, { print: print(STRIP.vine, 1, 0.13, 0.42) }), c(0.158, 0.42, 0.1, { skin: h.band }), c(0.152, 0.445, 0.004, { skin: h.body }), c(0.137, 0.6, 0.06),
    c(0.155, 0.655, 0.02, { skin: h.trim }), c(0.195, 0.67, 0.012), c(0.195, 0.7, 0.012, { skin: h.body }), c(0.15, 0.71, 0.01), c(0.05, 0.712, 0),
  ], 56);
  // The cap is a mitre: a tall bud with one slanted cut, which is where the pepper comes out.
  const bud: Sdf = (x, y, z) => {
    const u = Math.min(1, Math.max(0, (y - 0.69) / 0.4));
    const r = 0.178 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.1)), 0.62) * (1 + 0.32 * Math.sin(u * 2.6)) + 0.004;
    return Math.max((len(x, z) - r) * 0.72, 0.69 - y);
  };
  const slot: Sdf = (x, y, z) => {
    const a = 0.85, px = x - 0.07, py = y - 0.98;
    return Math.max(Math.abs(px * Math.sin(a) - py * Math.cos(a)) - (iron ? 0.04 : 0.028), -(px * Math.cos(a) + py * Math.sin(a)) - 0.105, Math.abs(z) - 0.4);
  };
  const knob = ball(0, 1.115, 0, 0.042);
  const cap = sculpt('cap', [-0.24, 0.66, -0.24], [0.24, 1.18, 0.24], 0.0095, join(0.02, cut(0.012, bud, slot), knob), (p) =>
    // On black iron a dark slot cannot be seen: there it is lined with polished copper.
    blend(iron ? { ...skin('#f09a5c', 0.42, 0.55), wear: 0 } : h.dark, blend(h.trim, blend(h.band, h.body, zone(p.y - 0.722)), zone(knob(p.x, p.y, p.z) - 0.008)), zone(slot(p.x, p.y, p.z) - (iron ? 0.006 : 0), 0.007)));
  return { body, cap };
}

/** One slice with a bread outline, standing on y = 0. */
function slice(h: House) {
  const outline: Sdf = (x, y) => {
    const low = box(0, 0.15, 0, 0.118, 0.15, 9, 0.025)(x, y, 0);
    const ears = Math.min(len((Math.abs(x) - 0.068) / 1.1, y - 0.3) - 0.066, box(0, 0.3, 0, 0.07, 0.06, 9, 0.03)(x, y, 0));
    const k = 0.03, m = Math.max(k - Math.abs(low - ears), 0) / k;
    return Math.min(low, ears) - m * m * k * 0.25;
  };
  const form: Sdf = (x, y, z) => {
    const d = outline(x, y, 0), w = Math.abs(z) - 0.034;
    const b = 0.012;
    const face = w + 0.008 * Math.max(0, Math.min(1, (-d - 0.012) / 0.02));
    return Math.min(0, Math.max(d + b, face + b)) + len(Math.max(d + b, 0), Math.max(face + b, 0)) - b;
  };
  const r = rng('bread');
  return sculpt('slice', [-0.17, -0.02, -0.055], [0.17, 0.39, 0.055], 0.011, form, (p) => {
    const d = outline(p.x, p.y, 0);
    if (d > -0.016) return { ...h.crust, wear: 0 };
    const toast = { ...h.crumb, color: h.crumb.color.clone().lerp(h.crust.color, 0.15 + 0.3 * r() + 0.35 * Math.max(0, 1 + d / 0.06)), wear: 0 };
    return toast;
  });
}

function rook(h: House, iron: boolean) {
  const slots: Sdf = (x, y, z) => box(PIVOT.slotX, 0.6, 0, 0.135, 0.24, 0.052, 0.02)(Math.abs(x), y, z);
  const shellForm: Sdf = (x, y, z) => {
    // A loaf-shaped housing: rounder at the shoulders than at the foot.
    const r = y > 0.35 ? 0.15 : 0.07;
    return box(0, 0.345, 0, 0.385, 0.275, 0.265, r)(x, y, z);
  };
  const ribs: Sdf = (x, y, z) => {
    let d = 9;
    for (const ry of [0.2, 0.255, 0.31]) d = Math.min(d, len(y - ry, Math.max(0, Math.abs(x) - 0.25)) - 0.011);
    return Math.max(d, 0.2 - Math.abs(z));
  };
  const plinth = box(0, 0.07, 0, 0.41, 0.045, 0.29, 0.035);
  const feet: Sdf = (x, y, z) => drum(0.3, 0.02, 0.19, 0.055, 0.03, 0.012)(Math.abs(x), y, Math.abs(z));
  const lever: Sdf = box(0.4, 0.4, 0, 0.012, 0.13, 0.016);
  const dial = (x: number, y: number, z: number) => Math.max(len(x - 0, y - 0.44) - 0.048, Math.abs(Math.abs(z) - 0.27) - 0.022);
  const lip: Sdf = (x, y, z) => Math.max(Math.abs(slots(x, y, z)) - 0.02, Math.abs(y - 0.612) - 0.02);
  // Four small battlements: from above they say "rook" before the toast says "toaster".
  const tower: Sdf = (x, y, z) => box(0.318, 0.625, 0.196, 0.062, 0.085, 0.058, 0.016)(Math.abs(x), y, Math.abs(z));
  const all = cut(0.012, cut(0.014, join(0.012, join(0.02, shellForm, plinth), lip, feet, tower), slots), join(0.004, ribs, lever));
  const form = join(0.006, all, dial);
  return {
    body: sculpt('toaster', [-0.45, -0.02, -0.33], [0.45, 0.74, 0.33], 0.0145, form, (p, n) => {
      const { x, y, z } = p;
      let s = h.body;
      if (!iron) s = blend(h.band, s, zone(Math.abs(y - 0.505) - 0.012));
      s = blend(h.trim, s, zone(Math.max(tower(x, y, z) - 0.003, 0.672 - y)));
      s = blend(h.band, s, zone(y - 0.108));
      s = blend(h.trim, s, Math.max(zone(ribs(x, y, z) - 0.002), zone(y - 0.02)));
      s = blend(h.dark, s, zone(lever(x, y, z) - 0.002));
      s = blend(h.trim, s, zone(dial(x, y, z) - 0.001));
      s = blend(iron ? h.trim : h.metal, s, zone(lip(x, y, z) - 0.002));
      return slots(x, y, z) < 0.004 && n.y < 0.9 ? h.dark : s;
    }),
    slice: slice(h),
    knob: put(sculpt('knob', [-0.05, -0.05, -0.09], [0.07, 0.05, 0.09], 0.012, box(0.01, 0, 0, 0.032, 0.022, 0.068, 0.018), () => h.trim), 0, 0, 0),
  };
}

function queen(h: House, iron: boolean) {
  const belly = blob(0, 0.37, 0, 0.335, 0.275, 0.325);
  const spout = tube([[0.24, 0.28, 0], [0.4, 0.36, 0], [0.46, 0.52, 0], [0.57, 0.65, 0]], [0.1, 0.068, 0.047, 0.04], 12);
  const bore = limb([0.54, 0.61, 0], 0.026, [0.6, 0.7, 0], 0.034);
  const handle = tube([[-0.26, 0.55, 0], [-0.43, 0.64, 0], [-0.56, 0.52, 0], [-0.52, 0.32, 0], [-0.29, 0.24, 0]], [0.045, 0.038, 0.036, 0.036, 0.045], 14);
  const foot = drum(0, 0.045, 0, 0.215, 0.045, 0.022);
  const collar = drum(0, 0.63, 0, 0.185, 0.04, 0.016);
  const lip = tube([[0.545, 0.665, 0], [0.6, 0.655, 0]], [0.045, 0.034], 2);
  const form = cut(0.01, join(0.035, join(0.06, belly, spout, handle), foot, collar, lip), bore);
  const body = sculpt('teapot', [-0.64, -0.02, -0.36], [0.66, 0.74, 0.36], 0.014, (x, y, z) => Math.max(form(x, y, z), -y), (p) => {
    const { x, y, z } = p, rad = len(x, z);
    let s = h.body;
    s = blend(h.band, s, zone(Math.max(Math.abs(y - 0.565) - 0.013, rad - 0.36)));
    s = blend(h.trim, s, Math.max(zone(Math.max(y - 0.088, rad - 0.25)), zone(Math.max(0.52 - x, 0.6 - y)), zone(Math.max(0.622 - y, rad - 0.2))));
    if (x < -0.36) s = blend(h.band, s, zone(Math.abs(z) - 0.012));
    return bore(x, y, z) < 0.004 ? h.dark : s;
  }, (p, n) => [(p.x / 0.44) * 0.25 + 0.125, STRIP.rose[0] + ((p.y - 0.12) / 0.42) * 0.4,
    Math.abs(n.z) > 0.25 && Math.abs(p.x) < 0.215 && p.y > 0.125 && p.y < 0.535 ? 1 : 0]);
  const points = 6;
  const crown = (a: number) => 0.5 + 0.5 * Math.cos(a * points);
  // Larger than a lid needs, and on china paler than the rest of her: it is what one looks for on the board.
  const gold = iron ? h.trim : skin('#8fb0ea', 0.16), big = 1.18;
  const lid = weld(
    turn([c(0, 0.0, 0, { skin: h.body }), c(0.195, 0.0, 0.01, { skin: h.trim }), c(0.198, 0.026, 0.012, { skin: h.body }), c(0.16, 0.075, 0.03), c(0.13, 0.09, 0.02), c(0, 0.1, 0)], 36),
    // The crown: a flared band whose upper edge rises into six points.
    put(turn([
      c(0.125, 0.07, 0, { skin: h.band }), c(0.138, 0.105, 0.012, { skin: h.body }), c(0.145, 0.17, 0.01, { skin: gold }), c(0.19, 0.31, 0.008), c(0.172, 0.31, 0.008), c(0.12, 0.17, 0.02, { skin: h.body }), c(0.1, 0.1, 0),
    ], 72, h.body, (a, r, y) => {
      if (y <= 0.171) return [r, y];
      const t = Math.pow(crown(a), 1.5), u = (y - 0.17) / 0.14;
      return [0.145 + (r - 0.145) * (0.35 + 0.65 * t) - (r < 0.18 && u > 0.5 ? 0 : 0), 0.17 + (0.03 + 0.12 * t) * u];
    }), 0, 0.07 * (1 - big), 0, big),
    ...Array.from({ length: points }, (_, k) => {
      const a = (k / points) * Math.PI * 2;
      return put(turn([c(0, -0.034, 0), c(0.034, -0.034, 0.03), c(0.034, 0.034, 0.03), c(0, 0.034, 0)], 12, gold), Math.cos(a) * 0.186 * big, 0.335 * big + 0.07 * (1 - big), Math.sin(a) * 0.186 * big, big);
    }),
    turn([c(0, 0.09, 0, { skin: h.body }), c(0.09, 0.095, 0.02), c(0.05, 0.22, 0.03), c(0.035, 0.27, 0.01, { skin: h.trim }), c(0.075, 0.31, 0.03), c(0.075, 0.37, 0.035), c(0, 0.395, 0)], 20),
  );
  return { body: put(body, 0, 0, 0, 0.93), lid: put(lid, 0, 0, 0, 0.97) };
}

function king(h: House) {
  const body = turn([
    c(0, 0, 0, { skin: h.body }), c(0.285, 0, 0.025), c(0.3, 0.05, 0.022, { skin: h.trim }), c(0.265, 0.09, 0.015, { skin: h.body }),
    c(0.24, 0.14, 0.05, { print: print(STRIP.dots, 1, 0.12, 0.27) }), c(0.195, 0.27, 0.08), c(0.17, 0.4, 0.08), c(0.185, 0.47, 0.03, { skin: h.band }), c(0.205, 0.485, 0.01), c(0.205, 0.51, 0.01, { skin: h.body }),
    c(0.195, 0.525, 0.02, { print: print(STRIP.vine, 1, 0.52, 0.78) }), c(0.265, 0.66, 0.08, { print: print(STRIP.vine, 1, 0.52, 0.78) }), c(0.25, 0.775, 0.04), c(0.18, 0.8, 0.02, { skin: h.trim }), c(0.2, 0.825, 0.01),
    // Metal dome over the grinding wheel.
    c(0.225, 0.84, 0.01, { skin: h.metal }), c(0.225, 0.87, 0.04), c(0.205, 0.95, 0.08), c(0.13, 1.03, 0.06), c(0.05, 1.05, 0.01), c(0.048, 1.12, 0.01), c(0.075, 1.13, 0.01), c(0.075, 1.15, 0.01), c(0, 1.15, 0),
  ], 60);
  const arm = join(0.03,
    limb([-0.21, 0, 0], 0.042, [0.21, 0, 0], 0.042), drum(0, 0, 0, 0.062, 0.05, 0.015),
    limb([0, 0, 0], 0.046, [0, 0.2, 0], 0.036), ball(0, 0.235, 0, 0.055),
    // Three equal ends: a handle that reads as the king's cross.
    ball(-0.225, 0, 0, 0.052), ball(0.225, 0, 0, 0.052));
  const crank = sculpt('crank', [-0.32, -0.12, -0.1], [0.32, 0.32, 0.1], 0.011, arm, (p) => blend(h.trim, h.metal, Math.max(zone(0.175 - Math.abs(p.x)), zone(0.185 - p.y))));
  return { body, crank };
}


const mirrorX = (a: Sdf): Sdf => (x, y, z) => a(Math.abs(x), y, z);

/** The cat. Head of radius 1 facing +z; a foreleg that comes from far behind; and its bib. */
function cat() {
  const fur = { ...skin('#8f8376', 0.95), wear: 0 }, dark = { ...skin('#3a322b', 0.95), wear: 0 }, white = { ...skin('#f1e9dc', 0.95), wear: 0 };
  const pink = { ...skin('#c67f70', 0.6), wear: 0 };
  const skull = join(0.35, blob(0, 0, 0, 1.02, 0.84, 0.86), mirrorX(ball(0.42, -0.26, 0.4, 0.42)), blob(0, -0.05, 0.62, 0.3, 0.3, 0.3));
  const muzzle = join(0.12, mirrorX(ball(0.17, -0.32, 0.8, 0.235)), ball(0, -0.5, 0.68, 0.2));
  const nose = blob(0, -0.15, 1.0, 0.125, 0.085, 0.09);
  // A cone turned a little outwards and hollowed deeply, with a round tip.
  const ear = mirrorX(limb([0.55, 0.5, -0.08], 0.4, [0.8, 1.27, -0.14], 0.075, 0.82));
  const inner = mirrorX(limb([0.575, 0.6, 0.2], 0.27, [0.785, 1.16, 0.06], 0.03, 0.8));
  const socket = mirrorX(ball(0.38, 0.09, 0.86, 0.2));
  const form = join(0.03, cut(0.08, join(0.14, join(0.12, skull, muzzle), cut(0.05, ear, inner)), socket), nose);
  const head = sculpt('cat', [-1.3, -1.05, -1.0], [1.3, 1.5, 1.2], 0.034, form, (p) => {
    const { x, y, z } = p, ax = Math.abs(x);
    let s: Skin = fur;
    // Tabby: lines over the brow, bars on the cheeks.
    const brow = Math.sin(ax * 23 + 1.4 + y * 2) * (y > 0.26 ? 1 : 0) * (z > -0.2 ? 1 : 0.6);
    s = blend(dark, s, Math.min(1, Math.max(0, (brow - 0.35) * 3)));
    const cheek = Math.sin(y * 15 + ax * 5) * (ax > 0.62 ? 1 : 0);
    s = blend(dark, s, Math.min(1, Math.max(0, (cheek - 0.45) * 3)));
    s = blend(dark, s, z < -0.3 ? Math.min(1, Math.max(0, Math.sin(z * 17) * 2)) : 0);
    s = blend(white, s, zone(muzzle(x, y, z) - 0.02, 0.06));
    s = blend(white, s, zone(Math.max(ax - 0.1 - y * 0.05, y - 0.35, 0.3 - z), 0.06));
    if (inner(x, y, z) < 0.05) s = blend(pink, s, 0.75);
    if (socket(x, y, z) < 0.03) s = dark;
    return blend(pink, s, zone(nose(x, y, z) - 0.02, 0.03));
  });
  const whisk = (side: number, k: number) => {
    const w = put(turn([c(0.012, 0, 0, { skin: white }), c(0.002, 1.15, 0)], 5));
    w.rotateZ(-side * (1.42 + (k - 1) * 0.16)).rotateY(side * 0.35).translate(side * 0.3, -0.3 - (k - 1) * 0.05, 0.92);
    return w;
  };
  const toes: Sdf = (x, y, z) => Math.min(ball(0.14, 0.17, 0.42, 0.155)(Math.abs(x), y, z), ball(0.36, 0.17, 0.28, 0.15)(Math.abs(x), y, z));
  const arm = join(0.12, blob(0, 0.25, 0.05, 0.44, 0.25, 0.42), toes, limb([0, 0.34, -0.15], 0.3, [0, 1.15, -0.95], 0.33));
  const paw = sculpt('paw', [-0.65, -0.05, -1.4], [0.65, 1.6, 0.72], 0.03, (x, y, z) => Math.max(arm(x, y, z), 0.004 - y), ({ x, y, z }) =>
    blend(white, fur, zone(-z - 0.72 + 0.1 * Math.sin(x * 9), 0.1)));
  const bib = sculpt('bib', [-1.6, -3.6, -1.2], [1.6, 0.2, 1.3], 0.07, blob(0, -1.7, 0, 1.45, 1.75, 1.05), ({ x, y, z }) =>
    blend(white, blend(dark, fur, Math.min(1, Math.max(0, Math.sin(y * 7 + Math.abs(x) * 3) * 2 - 0.7))), zone(Math.max(Math.abs(x) - 0.55, 0.3 - z), 0.25)));
  return { head: weld(head, ...[-1, 1].flatMap((s) => [0, 1, 2].map((k) => whisk(s, k)))), paw, bib };
}

/** A tea towel over somebody who has gone to bed. */
function towel() {
  const linen = { ...skin('#ece5d4', 0.95), wear: 0 }, line = { ...skin('#2f4f8c', 0.95), wear: 0 };
  const form: Sdf = (x, y, z) => {
    const a = Math.atan2(z, x), low = Math.max(0, 1.42 - y);
    const r = 0.14 + 0.17 * low + 0.02 * low * low + (0.045 * Math.sin(a * 5 + 0.6) + 0.02 * Math.sin(a * 11)) * Math.min(1, low * 1.3);
    return Math.max(join(0.12, (px, py, pz) => (len(px, pz) - r) * 0.85, () => 9)(x, y, z), y - 1.5 + 1.1 * (x * x + z * z));
  };
  return sculpt('towel', [-0.56, -0.02, -0.56], [0.56, 1.56, 0.56], 0.019, (x, y, z) => Math.max(form(x, y, z), -y), (p) =>
    blend(line, linen, Math.max(zone(Math.abs(p.y - 0.17) - 0.035), zone(Math.abs(p.y - 0.27) - 0.012))));
}

/** The crumb brush: comes out at night, like everybody else. */
function brush() {
  const wood = { ...skin('#9a6a3c', 0.5), wear: 0 }, hair = { ...skin('#d9c8a2', 0.95), wear: 0 };
  const block = join(0.05, box(0, 0.27, 0, 0.42, 0.055, 0.12, 0.05), limb([0.38, 0.27, 0], 0.05, [0.92, 0.36, 0], 0.06, 0.9));
  const hairs: Sdf = (x, y, z) => box(0, 0.12, 0, 0.39, 0.125, 0.1 + 0.02 * Math.sin(x * 60), 0.01)(x, y, z);
  return sculpt('brush', [-0.5, -0.02, -0.18], [1.02, 0.46, 0.18], 0.017, join(0.01, block, hairs), (p) => (p.y < 0.21 ? hair : wood));
}

/** Every form with its two paints. Things that belong to nobody have only the first. */
export function castAll(): Record<string, [BufferGeometry, BufferGeometry?]> {
  const out: Record<string, [BufferGeometry, BufferGeometry?]> = {};
  const [w, b] = (['w', 'b'] as Side[]).map((side) => {
    const h = HOUSE[side], iron = side === 'b';
    return { p: pawn(h), n: knight(h, iron), b: bishop(h, iron), r: rook(h, iron), q: queen(h, iron), k: king(h) } as Record<PieceSymbol, Record<string, BufferGeometry>>;
  });
  for (const [type, parts] of Object.entries(w!)) for (const name of Object.keys(parts)) out[`${type}:${name}`] = [parts[name]!, b![type as PieceSymbol][name]!];
  for (const [name, g] of Object.entries({ ...cat(), towel: towel(), brush: brush() })) out[`x:${name}`] = [g];
  return out;
}
