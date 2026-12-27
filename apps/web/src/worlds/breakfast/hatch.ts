/** Promotion. The egg has walked the whole table, and it turns out that it was never about the walk. */
import { Vector3 } from 'three';
import type { Beat } from '@chess/core';
import { mixView, type View } from '../kit/stage3d';
import { clamp, inOut, inQuad, linear, mix, outBack, outCubic, outQuad, ring, thereAndBack, type Scene } from '../kit/timeline';
import { SIZE, TALL, squash, tip, type Actor } from './actors';
import { fling, type Acts } from './acts';
import { PIVOT } from './measure';
import type { Trace } from './traces';

const EGG = SIZE.p;

/** `t` is when the egg has arrived. Returns the end. `close`: the camera comes and looks; in the film it also stays. */
export function hatch(a: Acts, s: Scene, t: number, hero: Actor, beat: Beat, trace: Trace, close: 'full' | 'film' | null): number {
  const type = beat.promotion!, side = hero.side, o = new Vector3('abcdefgh'.indexOf(beat.to[0]!) - 3.5, 0, 4.5 - Number(beat.to[1]));
  const bits = trace.bits.filter((b) => b.hatch);
  const born = () => {
    const { x, y, z } = hero.root.position;
    hero.dress(type);
    hero.restParts();
    hero.root.position.set(x, y, z);
    for (const n of [hero.lean, hero.body]) { n.position.set(0, 0, 0); n.rotation.set(0, 0, 0); n.scale.setScalar(1); }
    hero.spin.rotation.set(0, hero.facing, 0);
  };
  if (a.t.calm()) {
    // No jumping: the egg grows pale, and somebody else is standing there.
    const { egg, cup } = hero.parts;
    s.tween(t + 380, 320, (_, u) => tip(egg!, 1, 0, Math.sin(u * Math.PI * 4) * 0.07), linear);
    s.call(t + 560, () => { egg!.key = `p${side}:cracked`; });
    // Steam, and behind it one thing becomes another; neither ever shrinks to nothing.
    for (let i = 0; i < 5; i++) a.puff(s, t + 620 + i * 60, o.clone().add(new Vector3((i % 3 - 1) * 0.16, 0.3 + (i % 2) * 0.35, 0.3)), 1.1, 0.45, 0.95, 1, 900);
    s.tween(t + 700, 200, (v) => { for (const p of [egg!, cup!]) p.scale.setScalar(1 - 0.35 * v); }, inOut);
    s.call(t + 901, born);
    s.tween(t + 902, 420, (v) => hero.body.scale.setScalar(0.6 + 0.4 * v), inOut);
    a.cue(s, t + 700, 'crack', 0.5, o.x);
    a.burst(s, t + 760, trace, o, 1, trace.bits.filter((b) => !b.hatch));
    return t + 1600;
  }

  const { stage } = a.t, quick = !!beat.capture;
  const near = close && a.t.frame([{ at: o, tall: TALL[type] + 0.3, wide: 0.5 }], [hero], { round: 24, pitch: 20, steep: 40, fill: stage.width < stage.height ? { w: 0.6, h: 0.4 } : { w: 0.4, h: 0.62 } });
  if (near) {
    let v0: View | null = null;
    s.tween(Math.max(0, t - 160), 640, (v) => { v0 ??= { ...stage.view, target: stage.view.target.clone() }; stage.view = mixView(v0, near, v); }, inOut);
  }

  const egg = hero.parts.egg!;
  const tok = (when: number, k: number, dx: number) => {
    a.cue(s, when, 'tok', 0.5 + k * 0.4, o.x);
    s.tween(when, 260, (_, u) => {
      hero.body.position.y = 0.09 * k * Math.sin(Math.PI * Math.min(1, u * 2)) * (u < 0.5 ? 1 : 0);
      egg.position.y = PIVOT.egg + 0.05 * k * thereAndBack(u);
      tip(egg, dx, 0.4, ring(2, 2.6)(u) * 0.34 * k);
    }, linear);
  };
  // A knock. From inside. After a fight there is no time to wonder about it.
  const knock = t + (quick ? 60 : 420);
  if (!quick) tok(knock, 0.55, 1);
  const second = knock + (quick ? 0 : 400);
  tok(second, 0.9, -1);
  s.call(second, () => { egg.key = `p${side}:cracked`; });
  a.cue(s, second + 10, 'crack', 0.4, o.x);
  tok(second + 170, 1.1, 1);
  // Nothing. Long enough to begin to worry.
  const open = second + (quick ? 480 : 700);

  // The scenery of birth: cup, lower shell, hat.
  const cup = a.bit(`p${side}:cup`), low = a.bit(`p${side}:torn`), hat = a.bit(`p${side}:hat`);
  const shellY = PIVOT.egg * EGG;
  const show = () => {
    for (const b of [cup, low, hat]) { b.node.visible = true; b.node.scale.setScalar(EGG); b.node.position.copy(o); }
    low.node.position.y = hat.node.position.y = shellY;
  };
  /** The new one at size k with its feet at height y; the hat sits on its head. */
  const top = TALL[type];
  let k0 = 0.3;
  const stand = (k: number, y: number) => { k0 = k; hero.body.scale.setScalar(k); hero.body.position.set(0, y, 0); };
  const wear = (k: number, y: number, tilt = 0, lift = 0) => { hat.node.position.set(o.x, Math.max(shellY + lift, y + top * k - 0.34 * EGG + 0.06 + lift), o.z); hat.node.rotation.set(tilt * 0.6, 0, tilt); };
  const inside = shellY + 0.03;
  const small = 0.4 / top;
  s.call(open, () => { born(); show(); stand(small, inside); wear(small, inside); });
  a.cue(s, open, 'crack', 0.8, o.x);

  const find = (key: string) => bits.find((b) => b.key.endsWith(key))!;
  const [hatTrace, lowTrace] = [find(':hat'), find(':torn')], splinters = bits.filter((b) => b !== hatTrace && b !== lowTrace);
  /** The shell gives way: what is left of it flies to where it will stay. */
  const breakOut = (when: number, force = 1) => {
    s.call(when, () => { cup.node.visible = low.node.visible = false; });
    a.cue(s, when, 'smash', 0.35, o.x);
    fling(s, when, 420, lowTrace, o.clone().setY(shellY), 0.35 * force, 1);
    for (const b of splinters) fling(s, when, 340 + b.luck * 200, b, o.clone().setY(0.35), (0.3 + b.luck * 0.4) * force, 1.3);
  };
  const hatOff = (when: number, dur: number, high: number, spins = 1) => {
    const from = new Vector3();
    s.call(when, () => { from.copy(hat.node.position); hat.node.visible = false; });
    // `from` is only known then: the throw starts from the live position.
    fling(s, when + 1, dur, hatTrace, from, high, spins);
    a.cue(s, when + dur * 0.74, 'clink', 0.6, o.x);
  };
  /** It grows the way kittens do: not at all, and then suddenly. */
  const grow = (when: number, steps: number[], gap: number) => {
    let k = small, y = inside;
    steps.forEach((to, i) => {
      const [ka, ya] = [k, y], yb = i >= steps.length - 2 ? 0 : inside * 0.7;
      const a0 = when + i * gap;
      a.cue(s, a0, 'hop', 0.4 + i * 0.25, o.x);
      s.tween(a0, 210, (v) => { const m = mix(ka, to, v); stand(m, mix(ya, yb, clamp(v))); wear(m, mix(ya, yb, clamp(v)), Math.sin(v * 5 + i) * 0.1); }, outBack(2.6));
      k = to; y = yb;
    });
    return when + (steps.length - 1) * gap + 210;
  };
  const peek = (when: number) => {
    // The hat rises by a finger. It looks left. It looks right.
    s.tween(when, 140, (v) => { stand(small, inside + 0.09 * v); wear(small, inside + 0.09 * v); }, outBack(2));
    s.tween(when + 170, 440, (_, u) => {
      const turn = Math.sin(Math.min(1, u * 1.15) * Math.PI * 2) * 0.5;
      hero.spin.rotation.y = hero.facing + turn * 1.6;
      tip(hero.body, Math.sign(turn) || 1, 0, Math.abs(turn) * 0.34);
      wear(small, inside + 0.09, -turn * 0.32);
      hat.node.position.x = o.x + turn * 0.12;
    }, linear);
    return when + 630;
  };

  let done: number;
  if (type === 'q') {
    // First the whistle, very thin; then the steam; then her.
    a.cue(s, open - 380, 'whistle', 0.4, o.x);
    for (let i = 0; i < 10; i++) a.puff(s, open - 380 + i * 110, o.clone().add(new Vector3((i % 3 - 1) * 0.12, 0.62 + i * 0.05, 0)), 0.22 + i * 0.05, 0.7 + i * 0.03, 0.16 + i * 0.03, 1, 900);
    const p = peek(open + 60);
    const g = grow(p, [0.55, 0.78, 1], 230);
    breakOut(p + 240, 1.2);
    // The hat goes up on her steam, and she waits for it to come down before she is a queen.
    s.tween(g, 420, (v, u) => { hat.node.position.y = top - 0.3 + 0.65 * outCubic(u); hat.node.rotation.set(0, v * 5, Math.sin(u * 9) * 0.2); hero.parts.lid!.position.y = PIVOT.lid + Math.abs(Math.sin(u * 20)) * 0.05 * (1 - u); }, linear);
    a.puff(s, g, o.clone().setY(1.15), 0.7, 0.9, 0.4, 1, 900);
    hatOff(g + 420, 520, 0.25);
    done = g + 940;
  } else if (type === 'n') {
    // It kicks. There is a hoof in there, and then there is a good deal more.
    for (const [i, d] of [[0, -1], [1, 1]] as const) {
      const w = open + 60 + i * 210;
      a.cue(s, w, 'tok', 0.9, o.x);
      s.tween(w, 200, (_, u) => { const q = thereAndBack(u); low.node.position.x = o.x + d * 0.05 * q; low.node.rotation.z = -d * 0.28 * q; hat.node.position.x = o.x + d * 0.09 * q; hat.node.rotation.z = -d * 0.4 * q; }, linear);
    }
    const out = open + 520;
    hatOff(out, 560, 0.9, 2);
    breakOut(out, 1.4);
    a.cue(s, out, 'neigh', 0.5, o.x);
    s.tween(out, 260, (v, u) => { stand(mix(small, 0.62, v), mix(inside, 0, u) + 0.5 * Math.sin(Math.PI * u)); }, outQuad);
    // Once round the square on new legs.
    s.tween(out + 260, 620, (_, u) => {
      const an = u * Math.PI * 2, r = 0.24 * Math.sin(Math.PI * Math.min(1, u * 1.3));
      stand(0.62, Math.abs(Math.sin(u * 19)) * 0.09);
      hero.body.position.x = Math.cos(an) * r - 0; hero.body.position.z = Math.sin(an) * r;
      hero.spin.rotation.y = hero.facing - an;
    }, linear);
    for (let i = 0; i < 6; i++) a.cue(s, out + 280 + i * 95, side === 'w' ? 'china' : 'iron', 0.25, o.x);
    // It falls over. It gets up, larger, and would prefer not to discuss it.
    const fall = out + 880;
    s.tween(fall, 150, (v) => { hero.body.position.set(0, 0, 0); hero.spin.rotation.y = hero.facing; tip(hero.body, 0.5, 1, 1.25 * v); }, inQuad);
    a.cue(s, fall + 150, side === 'w' ? 'china' : 'iron', 0.8, o.x);
    s.tween(fall + 420, 300, (v) => { stand(mix(0.62, 1, v), 0); tip(hero.body, 0.5, 1, 1.25 * (1 - v)); }, outBack(1.6));
    done = fall + 760;
  } else if (type === 'b') {
    // The shell opens neatly, on the slant. There is pepper in it.
    const p = peek(open + 60);
    a.cue(s, p, 'ah', 0.5, o.x);
    s.tween(p, 420, (_, u) => { const q = Math.floor(u * 2.99) / 2; stand(small * (1 + 0.16 * q), inside + 0.09 + 0.04 * q); tip(hero.body, -1, 0, 0.16 * q); wear(small * (1 + 0.16 * q), inside + 0.09 + 0.04 * q, 0.16 * q); }, linear);
    const boo = p + 560;
    a.cue(s, boo, 'sneeze', 0.6, o.x);
    a.puff(s, boo, o.clone().setY(0.7), 0.6, 0.3, 0.4, 0.4, 520);
    hatOff(boo, 620, 1.2, 1.5);
    breakOut(boo + 20, 1.1);
    s.tween(boo, 240, (v) => { stand(mix(small * 1.2, 0.8, v), inside * (1 - v)); tip(hero.body, 1, 0, 0.4 * (1 - v)); }, outBack(2.2));
    s.tween(boo + 420, 230, (v) => stand(mix(0.8, 1, v), 0), outBack(2.2));
    // It looks about to see who did that.
    s.tween(boo + 680, 420, (_, u) => { hero.spin.rotation.y = hero.facing + Math.sin(u * Math.PI * 2) * 0.5; }, linear);
    done = boo + 1120;
  } else {
    // First, a slice of toast.
    const p = open + 60, slice = a.bit(`r${side}:slice`);
    s.call(open, () => { hero.body.visible = true; stand(0.2, 0.05); });
    const toast = (y: number) => { slice.node.visible = true; slice.node.scale.setScalar(0.78); slice.node.position.set(o.x, shellY - 0.12 + y, o.z); hat.node.position.y = shellY + y; hat.node.rotation.z = Math.sin(y * 9) * 0.12; };
    a.cue(s, p + 200, 'click', 0.8, o.x);
    s.tween(p + 200, 160, (v) => toast(0.32 * v), outBack(2.4));
    a.cue(s, p + 200, 'pop', 0.5, o.x);
    s.tween(p + 760, 140, (v) => toast(0.32 - 0.22 * v), inOut);
    // The shell gets broader. This was never going to end well for the shell.
    for (const [i, b] of [[0, 1.12], [1, 1.3]] as const) {
      a.cue(s, p + 960 + i * 200, 'crack', 0.6 + i * 0.3, o.x);
      s.tween(p + 960 + i * 200, 130, (v) => { const m = EGG * mix(i ? 1.12 : 1, b, v); low.node.scale.set(m, EGG, m); }, outBack(3));
    }
    const out = p + 1400;
    s.call(out, () => { slice.node.visible = false; });
    breakOut(out, 1.8);
    hatOff(out, 560, 1, 2);
    s.tween(out, 200, (v, u) => stand(mix(0.3, 1, v), 0.35 * Math.sin(Math.PI * u)), outBack(1.2));
    a.cue(s, out + 200, 'thud', 1, o.x);
    a.rattle(s, out + 200, o, 2, [hero]);
    a.kick(s, out + 200, 0.06);
    s.tween(out + 200, 320, (_, u) => { hero.body.position.y = 0; squash(hero.body, 1 - ring(1.5, 3)(u) * 0.22); }, linear);
    done = out + 620;
  }
  // The friends hop, one after another, nearest first; nobody told them to.
  for (const f of a.t.actors.values()) {
    if (f === hero || f.side !== side) continue;
    const d = Math.hypot(f.root.position.x - o.x, f.root.position.z - o.z), when = done - 120 + d * 55;
    s.tween(when, 260, (_, u) => { f.root.position.y = 0.16 * Math.sin(Math.PI * u) * (f.type === 'r' ? 0.3 : 1); }, linear);
    a.step(s, when + 255, f, 0.35);
  }
  // Who looks: everybody. The lamp too, a little.
  a.hush(s, t, o, 0.28, done - t + 300, [hero]);
  if (!near) return done + 420;
  // One has to be allowed to look at it for a while.
  const hold = done + 1100;
  s.tween(t + 500, hold - t - 500, (_, u) => { stage.view = { ...near, distance: near.distance * (1 - 0.06 * u) }; }, linear);
  if (close === 'film') return hold;
  const end = { ...near, distance: near.distance * 0.94 };
  s.tween(hold, 600, (v) => { stage.view = mixView(end, stage.home(), v); }, inOut);
  return hold + 600;
}
