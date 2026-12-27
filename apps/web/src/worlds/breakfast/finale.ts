/** The four ways a night like this can end. Each scene leaves the table in its last picture; `show()` tidies it. */
import { Color, Vector3 } from 'three';
import type { Beat, Color as Side, Result } from '@chess/core';
import { mixView, type View } from '../kit/stage3d';
import { inOut, inQuad, linear, mix, outBack, outCubic, outQuad, ring, rng, type Scene } from '../kit/timeline';
import type { Post } from './camera';
import { TALL, squash, tip, type Actor } from './actors';
import { way, type Acts } from './acts';
import { RISE, type Cat } from './cat';
import { PIVOT } from './measure';

type Stage = { a: Acts; s: Scene; cat: Cat; past: readonly Beat[]; close: boolean; film: boolean };
const EDGE = 4.72;

export function finale(e: Stage, result: Result): number {
  const kings = { w: e.a.t.actors.get('wke1'), b: e.a.t.actors.get('bke8') };
  const loser = result.winner ? kings[result.winner === 'w' ? 'b' : 'w'] : undefined;
  if (loser && result.winner) {
    if (result.reason === 'checkmate') return mate(e, loser, kings[result.winner]);
    if (result.reason === 'timeout') return late(e, loser);
    return bedtime(e, loser);
  }
  return breakfast(e, kings.w, kings.b);
}
const others = (a: Acts, not: (Actor | undefined)[]) => [...a.t.actors.values()].filter((o) => o.visible && !not.includes(o));
/** Tweens the camera from wherever it is. */
function look(e: Stage, t: number, dur: number, to: () => View, ease = inOut) {
  if (!e.close) return;
  let from: View | null = null;
  const { stage } = e.a.t;
  e.s.tween(t, dur, (v) => { from ??= stage.view; stage.view = mixView(from, to(), v); }, ease);
}
const towards = (e: Stage, p: Vector3, zoom: number, pitch: number) => (): View => {
  const h = e.a.t.stage.home();
  return { ...h, target: h.target.clone().multiplyScalar(0.25).add(p.clone().multiplyScalar(0.75)).setY(0.4), distance: h.distance * zoom, pitch: h.pitch * pitch };
};

/** The cat's face at `x` (as the player sees it), as something that has to fit into the picture. */
const catAt = (x: number, f: number): Post => ({ at: new Vector3(x * f, -0.35, -6.15 * f), tall: 2.75, wide: 1.25 });
/** The last picture. The film's bars leave less room than the game does, and the cat must not lose its head to them. */
const last = (e: Stage, x: () => number) => (): View => {
  const h = e.a.t.stage.home();
  if (!e.film) return h;
  const corner = (px: number, pz: number): Post => ({ at: new Vector3(px, 0, pz), tall: 0.9, wide: 0.5 });
  return e.a.t.front([corner(-3.6, -3.6), corner(3.6, -3.6), corner(-3.6, 3.6), corner(3.6, 3.6), catAt(x(), h.yaw ? -1 : 1)], h.pitch * 0.82, { w: 0.98, h: 0.95 });
};

/** Checkmate. The rules have done what they can; the rest is up to the cat. */
function mate(e: Stage, king: Actor, winner?: Actor) {
  const { a, s, cat } = e;
  // The cat and its paw live in the player's space, which may be the other way round from the board's.
  const f = a.t.stage.home().yaw ? -1 : 1;
  const c = king.root.position.clone().setY(0), px = c.x * f, pz = c.z * f;
  const side = px >= 0 ? 1 : -1, rest = others(a, [king]);
  if (a.t.calm()) {
    cat.go(s, 200, 900, { y: RISE.face, x: px * 0.5 });
    cat.watch(s, 900, 400, px, pz);
    s.tween(1400, 900, (v) => tip(king.body, 0, f, 1.42 * v), inOut);
    a.cue(s, 2250, king.side === 'w' ? 'china' : 'iron', 0.5, c.x);
    for (const o of rest) { const w = way(o.root.position, c); s.tween(1500, 700, (v) => tip(o.lean, w.dx, w.dz, 0.12 * v), inOut); }
    cat.stare(s, 2500, 500);
    cat.blink(s, 3100, true);
    return 4400;
  }
  // Everybody turns. Then everybody hears something behind them.
  for (const o of rest) { const w = way(o.root.position, c); s.tween(80 + w.dist * 30, 320, (v) => tip(o.lean, w.dx, w.dz, 0.15 * v), inOut); }
  s.tween(140, 700, (_, u) => tip(king.body, 1, 0, Math.sin(u * 50) * 0.02), linear);
  const x0 = Math.max(-2.6, Math.min(2.6, px - side * 0.9));
  // Both in the picture all the time: he who falls and she who pushes.
  const both = (kx: number, cx: number) => (): View => {
    const h = a.t.stage.home();
    return a.t.front([{ at: new Vector3(kx * f, 0, c.z), tall: TALL.k, wide: 0.5 }, catAt(cx, f)], h.pitch * 0.72, { w: 0.92, h: 0.84 }, h.distance * 0.58);
  };
  look(e, 250, 1000, both(px, x0));
  cat.go(s, 380, 420, { y: RISE.away, tail: 0 }, inQuad);
  cat.go(s, 801, 1, { x: x0 });
  cat.go(s, 830, 900, { y: RISE.face, tail: 1, pupil: 0.8, open: 1 }, outCubic);
  a.cue(s, 900, 'purr', 0.8, x0 * f);
  for (const o of rest) { s.tween(1250 + rng(o.id)() * 160, 160, (v) => { tip(o.lean, 0, f, 0.14 * v); }, outCubic); }
  cat.watch(s, 1500, 420, px, pz);
  s.tween(1650, 260, (_, u) => tip(king.parts.crank!, 1, 0, Math.sin(u * 30) * 0.06), linear);
  cat.stare(s, 2350, 380);

  // A paw. It is put down beside the king with great care.
  const paw = cat.paw, gap = 0.66, yaw = Math.max(-0.75, Math.min(0.75, Math.atan2(px - side * gap - x0, pz + 6.2) * 0.8));
  const hold = new Vector3(px - side * gap, 0, pz - 0.12);
  s.tween(2500, 700, (v, u) => {
    paw.out = 1; paw.yaw = yaw;
    paw.at.set(mix(x0 + side * 0.4, hold.x, v), mix(1.1, 0.0, u * u) + 1.5 * Math.sin(Math.PI * Math.min(1, u * 1.05)), mix(-5.6, hold.z, v));
    paw.roll = 0.35 * (1 - v);
    cat.update();
  }, outQuad);
  a.cue(s, 3180, 'pad', 0.8, c.x);
  cat.watch(s, 2900, 260, px, pz);

  // It pushes. It stops. It looks at us. It pushes.
  const goal = side * (EDGE + 0.02) - px, legs = [0.3, 0.36, 0.34];
  let t = 3500, done = 0;
  const blockers = rest.filter((o) => Math.abs(o.root.position.z - c.z) < 0.35 && (o.root.position.x * f - px) * side > 0.2);
  const shift = (o: Actor, k: number) => { o.root.position.z = o0.get(o)! + (c.z * f > 2.8 ? -1 : 1) * 0.72 * k * f; o.root.position.y = 0.1 * Math.sin(Math.PI * k); };
  const o0 = new Map(blockers.map((o) => [o, o.root.position.z]));
  legs.forEach((part, i) => {
    const from = done, to = done + part * goal, dur = 340 + Math.abs(part * goal) * 170;
    for (const o of blockers) {
      // Anyone in the way remembers something they had to do one square further down.
      const d = o.root.position.x * f - px;
      if (Math.abs(d) - 0.95 < Math.abs(to) && Math.abs(d) - 0.95 >= Math.abs(from) - 0.01) {
        const when = t + Math.max(0, ((Math.abs(d) - 0.95 - Math.abs(from)) / Math.abs(to - from)) * dur - 120);
        s.tween(when, 210, (v) => shift(o, v), inOut);
      }
    }
    a.cue(s, t, 'slide', 0.6, (px + from) * f);
    s.tween(t, dur, (v, u) => {
      const x = px + mix(from, to, v);
      king.root.position.x = x * f;
      tip(king.body, side * f, 0, 0.1 * Math.sin(Math.PI * Math.min(1, u * 1.6)));
      paw.at.x = x - side * (gap - 0.05 * Math.sin(Math.PI * u));
      cat.pose.x = x0 + (x - px) * 0.35;
      paw.yaw = yaw + side * 0.12 * (x - px) / 4;
      cat.update();
    }, inOut);
    t += dur;
    done = to;
    if (i < 2) {
      cat.stare(s, t + 60, 240);
      if (i === 1) { cat.go(s, t + 330, 180, { tilt: 0.16 }); t += 190; }
      cat.watch(s, t + 380, 200, px + done, pz);
      t += 470;
    }
  });
  look(e, 3700, t - 3700, both(side * (EDGE + 0.75), x0 + goal * 0.35));
  // On the edge, for as long as an edge allows.
  const brink = t;
  s.tween(brink, 620, (_, u) => tip(king.body, side * f, 0, 0.12 + Math.sin(u * 9) * 0.1 + 0.16 * u), linear);
  s.tween(brink, 620, (_, u) => { king.parts.crank!.rotation.y = u * 2.5; }, linear);
  cat.stare(s, brink + 60, 260);
  // Still looking at us:
  const poke = brink + 700;
  s.tween(poke, 90, (v) => { paw.at.x = side * (EDGE + 0.02) - side * (gap - 0.22 * v); cat.update(); }, inQuad);
  a.cue(s, poke + 40, 'pad', 0.6, c.x);
  s.tween(poke + 40, 760, (_, u) => {
    king.root.position.x = (side * (EDGE + 0.05 + 0.75 * u)) * f;
    king.root.position.y = -9 * u * u;
    tip(king.body, side * f, 0, 0.3 + 3.4 * u);
    if (u >= 1) king.visible = false;
  }, linear);
  // One waits for it.
  const land = poke + 1020;
  a.cue(s, land, king.side === 'w' ? 'far-china' : 'far-iron', 1, side * 4 * f);
  for (const o of others(a, [king])) {
    s.tween(land + rng(o.id)() * 40, 190, (_, u) => { o.root.position.y = 0.06 * Math.sin(Math.PI * u); }, linear);
  }
  s.tween(land + 60, 460, (v) => { paw.at.x = side * (EDGE - 0.4) - side * 1.6 * v; paw.at.y = 1.3 * Math.sin(Math.PI * 0.5 * v); paw.at.z = mix(pz - 0.12, -5.4, v); paw.out = v < 1 ? 1 : 0; cat.update(); }, inOut);
  cat.blink(s, land + 480, true);
  look(e, land + 200, 1100, last(e, () => cat.pose.x));
  for (const o of others(a, [king])) s.tween(land + 700, 400, (v) => { tip(o.lean, 0, f, 0.14 * (1 - v)); if (o0.has(o)) shift(o, 1 - v); }, inOut);
  if (winner) crankOnce(a, s, land + 900, winner);
  cat.go(s, land + 1300, 500, { y: RISE.eyes + 0.3, open: 0.55, tilt: 0 });
  return land + 1700;
}
function crankOnce(a: Acts, s: Scene, t: number, king: Actor) {
  const crank = king.parts.crank!, c0 = crank.rotation.y;
  a.cue(s, t, 'crank', 0.7, king.root.position.x);
  s.tween(t, 620, (v) => { crank.rotation.y = c0 + v * Math.PI * 2; }, outBack(1.2));
}

/** Resignation. He bows; somebody puts a tea towel over him, as one does with a parrot. */
function bedtime(e: Stage, king: Actor) {
  const { a, s, cat } = e, c = king.root.position.clone().setY(0), f = a.t.stage.home().yaw ? -1 : 1;
  const calm = a.t.calm();
  a.hush(s, 0, c, 0.25, 1500, [king]);
  look(e, 100, 800, towards(e, c, 0.6, 0.75));
  crankOnce(a, s, 150, king);
  s.tween(760, 420, (v) => tip(king.body, 0, f, 0.34 * v), inOut);
  s.tween(1420, 260, (v) => tip(king.body, 0, f, 0.34 * (1 - v)), inOut);
  const cloth = a.bit('towel'), t = 1700;
  const size = 1.2;
  s.tween(t, calm ? 700 : 520, (v, u) => {
    cloth.node.visible = true;
    cloth.node.position.set(c.x, calm ? 0.04 * (1 - v) : 2.6 * (1 - u * u), c.z);
    cloth.node.rotation.y = 0.5 * (1 - v) + 0.3;
    const k = calm ? mix(0.02, 1, v) : 1;
    // It comes down as a square of linen and arrives as a ghost.
    cloth.node.scale.set(size * mix(1.55, 1, v), size * mix(0.45, 1, v) * k, size * mix(1.55, 1, v));
  }, calm ? inOut : linear);
  s.call(t + (calm ? 700 : 520), () => { king.visible = false; });
  a.cue(s, t + 480, 'cloth', 0.9, c.x);
  s.tween(t + (calm ? 701 : 521), 420, (_, u) => { const k = ring(1.6, 3)(u) * 0.12; cloth.node.scale.set(size * (1 + k), size * (1 - k), size * (1 + k)); }, linear);
  // A small snore; the towel rises and falls once.
  s.tween(t + 1050, 900, (_, u) => { const k = Math.sin(Math.PI * u) * 0.035; cloth.node.scale.set(size * (1 - k * 0.5), size * (1 + k), size * (1 - k * 0.5)); }, linear);
  a.cue(s, t + 1050, 'snore', 0.6, c.x);
  for (const o of others(a, [king])) {
    const w = way(o.root.position, c), when = t + 700 + w.dist * 60;
    s.tween(when, 380, (v) => tip(o.lean, w.dx, w.dz, 0.17 * v), inOut);
    s.tween(when + 620, 420, (v) => tip(o.lean, w.dx, w.dz, 0.17 * (1 - v)), inOut);
  }
  look(e, t + 1100, 1000, () => a.t.stage.home());
  cat.watch(s, t + 500, 400, c.x * f, c.z * f);
  return t + 2300;
}

/** Time. Somebody set the egg timer at the beginning, and everybody forgot. */
function late(e: Stage, king: Actor) {
  const { a, s, cat } = e, c = king.root.position.clone().setY(0), f = a.t.stage.home().yaw ? -1 : 1;
  const calm = a.t.calm(), crank = king.parts.crank!, c0 = crank.rotation.y;
  // He sinks sideways, to where there is room, so that it can be seen over whoever stands in front.
  const lean = c.x > 0 ? -1 : 1;
  a.cue(s, 60, 'timer', 1, 2);
  for (const o of others(a, [])) {
    const r = rng(o.id)();
    if (!calm) s.tween(70 + r * 60, 300, (_, u) => { o.root.position.y = (0.26 + r * 0.16) * Math.sin(Math.PI * u) * (o.type === 'r' ? 0.3 : 1); tip(o.body, r - 0.5, 0.4, Math.sin(Math.PI * u) * 0.1); }, linear);
    if (o.parts.lid) s.tween(70, 500, (_, u) => { o.parts.lid!.position.y = PIVOT.lid + Math.abs(Math.sin(u * 14)) * 0.12 * (1 - u); }, linear);
    a.step(s, 370 + r * 60, o, 0.4);
  }
  look(e, 500, 900, towards(e, c, 0.4, 0.72));
  // The mainspring lets go; the handle runs backwards, slower and slower, and there is no more king in him.
  s.tween(700, 1700, (v) => { crank.rotation.y = c0 - v * Math.PI * 9; }, outCubic);
  for (let i = 0; i < 11; i++) a.cue(s, 700 + 1700 * (1 - (1 - i / 11) ** 0.4), 'crank', 0.6, c.x);
  s.tween(1500, 1100, (v) => { squash(king.body, 1 - 0.09 * v); tip(king.body, lean, f * 0.35, 0.4 * v); }, inOut);
  a.cue(s, 2500, 'sigh', 0.6, c.x);
  s.tween(2450, 520, (v) => tip(crank, lean, f * 0.35, 0.34 * v), outBack(2.4));
  for (const o of others(a, [king])) { const w = way(o.root.position, c); s.tween(1500 + w.dist * 60, 420, (v) => tip(o.lean, w.dx, w.dz, 0.12 * v), inOut); }
  look(e, 2900, 900, () => a.t.stage.home());
  cat.go(s, 300, 160, { y: Math.max(RISE.ears, cat.pose.y), open: 1, pupil: 1 }, outCubic);
  cat.go(s, 2600, 600, { pupil: 0.3 });
  return 3800;
}

/** A draw: nobody has won, it is morning, and somebody has to have breakfast. Both of them, then. */
function breakfast(e: Stage, white?: Actor, black?: Actor) {
  const { a, s, cat } = e, { place } = a.t, f = a.t.stage.home().yaw ? -1 : 1;
  const calm = a.t.calm(), d0 = place.dawn, l0 = place.light;
  look(e, 0, 900, () => { const h = a.t.stage.home(); return { ...h, distance: h.distance * 0.86, pitch: h.pitch * 0.72 }; });
  // Somebody turns off the lamp, because one can see without it.
  a.cue(s, 500, 'lamp', 0.7, -3);
  s.tween(500, 120, (v) => { place.light = l0 * (1 - v); place.relight(); }, linear);
  s.tween(560, 2600, (v) => { place.dawn = mix(d0, 1, v); place.relight(); }, inOut);
  for (let i = 0; i < 3; i++) a.cue(s, 900 + i * 900, 'bird', 0.7, i * 2 - 2);
  // The kings look at one another across all this. One nods. The other nods.
  const pair = [white, black].filter((k): k is Actor => !!k);
  pair.forEach((k, i) => {
    const o = pair[1 - i];
    const w = o ? way(k.root.position, o.root.position) : { dx: 0, dz: 1 };
    s.tween(1000 + i * 480, 640, (_, u) => tip(k.body, w.dx, w.dz, 0.3 * Math.sin(Math.PI * u)), inOut);
    crankOnce(a, s, 1000 + i * 480, k);
  });
  // The toasters have been waiting for this all night.
  for (const o of others(a, [])) {
    if (o.type === 'r') {
      a.cue(s, 2100, 'pop', 0.8, o.root.position.x);
      for (const [n, y] of [['s1', PIVOT.slice], ['s2', PIVOT.slice - 0.02]] as const) s.tween(2100, 620, (_, u) => { o.parts[n]!.position.y = y + (calm ? 0.12 : 0.75) * Math.sin(Math.PI * Math.min(1, u * 1.3)) * (u < 0.77 ? 1 : 0); }, linear);
    }
    if (o.type === 'q') for (let i = 0; i < 6; i++) a.puff(s, 1500 + i * 420, o.root.position.clone().setY(1), 0.4, 0.9, 0.28, 1, 1500);
  }
  // Two plates, one egg each, toast in halves. The hand that brings them is not seen.
  const taken = new Set(others(a, []).map((o) => `${Math.round(o.root.position.x + 3.5)},${Math.round(o.root.position.z + 3.5)}`));
  pair.forEach((k, i) => {
    const c = k.root.position, r = rng(k.id);
    let best = new Vector3(c.x, 0, c.z > 0 ? 4.3 : -4.3), near = 9;
    for (let x = 0; x < 8; x++) for (let z = 0; z < 8; z++) {
      const p = new Vector3(x - 3.5, 0, z - 3.5), d = p.distanceTo(c) + (k.side === 'w' ? -z : z) * 0.02;
      if (!taken.has(`${x},${z}`) && d < near) { near = d; best = p; }
    }
    taken.add(`${Math.round(best.x + 3.5)},${Math.round(best.z + 3.5)}`);
    const plate = a.bit('plate', new Color('#f2efe6')), egg = a.bit(`p${k.side === 'w' ? 'b' : 'w'}:egg`), one = a.bit(`r${k.side}:slice`), two = a.bit(`r${k.side}:slice`);
    const at = 2500 + i * 330, turn = r() * 6;
    const put = (y: number) => {
      plate.node.position.set(best.x, y, best.z); plate.node.scale.setScalar(1.12);
      egg.node.position.set(best.x - 0.14, y + 0.17, best.z - 0.04 * f); egg.node.scale.setScalar(0.95); tip(egg.node, 1, 0.5, 1.45);
      one.node.position.set(best.x + 0.17, y + 0.07, best.z + 0.05 * f); one.node.scale.setScalar(0.72); one.node.rotation.set(-1.45, 0, turn);
      two.node.position.set(best.x + 0.14, y + 0.125, best.z + 0.02); two.node.scale.setScalar(0.72); two.node.rotation.set(-1.4, 0.1, turn + 0.7);
      for (const b of [plate, egg, one, two]) b.node.visible = true;
    };
    s.tween(at, calm ? 500 : 620, (v) => { const n = calm ? 0 : 2.6 * (1 - v); put(n); if (calm) for (const b of [plate, egg, one, two]) b.node.scale.multiplyScalar(Math.max(0.01, v)); }, outCubic);
    a.cue(s, at + 560, 'plate', 0.8, best.x);
    for (let j = 0; j < 4; j++) a.puff(s, at + 700 + j * 330, best.clone().setY(0.25), 0.3, 0.6, 0.2, 1, 1100);
    s.tween(at + 620, 300, (_, u) => { const w = way(k.root.position, best); tip(k.lean, w.dx, w.dz, 0.2 * outQuad(u)); }, linear);
  });
  cat.go(s, 1700, 900, { y: RISE.face - 0.15, tail: 1, pupil: 0.12 });
  cat.blink(s, 3400, true);
  look(e, 3600, 1100, last(e, () => cat.pose.x));
  return 4900;
}
