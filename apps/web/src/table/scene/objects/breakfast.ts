/** The egg in its cup, and somebody inside. */
import { DoubleSide, Group, Mesh, RepeatWrapping, SphereGeometry } from 'three';
import { stuff } from '../light';
import { noises } from '../noises';
import { china, shell } from '../paint';
import { fuse, mesh, mix } from '../parts';
import { rng, sheet, turned, type Corner } from '../shape';
import type { Kind } from './kind';

export const breakfast: Kind = { spring: [190, 13], dive: { up: 0.95, near: 0.86, tilt: -0.42 }, noise: (calm) => { if (calm) noises.clink(0.5); } };

const EGG = { r: 0.375, h: 1.02, crack: 0.56 };
const CRACK = Array.from({ length: 22 }, (_, i) => (i % 2 ? 1 : -1) * (0.012 + rng(`crack${i}`)() * 0.03));
const crackAt = (u: number) => {
  const t = (((u % 1) + 1) % 1) * 22, k = Math.floor(t);
  return EGG.crack + mix(CRACK[k]!, CRACK[(k + 1) % 22]!, t - k);
};
const eggR = (y: number) => {
  const a = Math.acos(Math.min(1, Math.max(-1, 1 - (2 * y) / EGG.h)));
  return EGG.r * Math.sin(a) * (1.045 - 0.17 * (y / EGG.h) + 0.03 * Math.sin(a));
};
function half(top: boolean) {
  // v runs along the outside from the pole to the crack, over the broken edge, and back inside.
  return sheet(66, 30, (u, v, p) => {
    const a = u * Math.PI * 2, edge = crackAt(top ? u : 0.5 - u), out = v < 0.6, t = out ? v / 0.6 : (1 - v) / 0.4;
    const y = top ? EGG.h - (EGG.h - edge) * (1 - Math.cos((Math.min(1, t) * Math.PI) / 2)) : edge * (1 - Math.cos((Math.min(1, t) * Math.PI) / 2));
    const r = Math.max(0, eggR(y) - (out ? 0 : 0.018));
    p.set(Math.cos(a) * r * (top ? 1 : -1), y, Math.sin(a) * r);
  });
}

export function egg() {
  const root = new Group(), cup = new Group(), body = new Group(), cap = new Group(), eyes = new Group();
  const glaze = stuff({ color: '#f1ede2', roughness: 0.14 });
  const pattern = china();
  pattern.wrapS = RepeatWrapping;
  const printed = stuff({ map: pattern, roughness: 0.14 });
  const blue = stuff({ color: '#1b3a80', roughness: 0.16 });
  const foot: Corner[] = [[0, 0.03], [0.28, 0.02, 0.01], [0.33, 0, 0.02], [0.345, 0.045, 0.02], [0.28, 0.08, 0.05], [0.13, 0.15, 0.08], [0.1, 0.23, 0.05], [0.15, 0.28, 0.03]];
  mesh(turned(foot), glaze, cup);
  mesh(turned([[0.32, 0.055], [0.343, 0.05, 0.01], [0.332, 0.072]]), blue, cup, false);
  mesh(turned([[0.105, 0.235], [0.135, 0.25, 0.012], [0.108, 0.268]]), blue, cup, false);
  const bowl: Corner[] = [];
  for (let i = 0; i <= 14; i++) { const u = i / 14; bowl.push([0.14 + 0.315 * Math.sin((u * Math.PI) / 2) ** 0.6, 0.27 + 0.53 * u ** 1.5]); }
  mesh(turned(bowl, 64), printed, cup);
  mesh(turned([[0.455, 0.8], [0.468, 0.825, 0.012], [0.45, 0.838, 0.008], [0.43, 0.815, 0.02], [0.33, 0.56, 0.1], [0, 0.42]], 64), glaze, cup);
  mesh(turned([[0.462, 0.806], [0.471, 0.825, 0.008], [0.456, 0.839, 0.006], [0.446, 0.834]], 64), blue, cup, false);
  root.add(fuse(cup));

  const skin = stuff({ map: shell(), roughness: 0.46, side: DoubleSide }, {
    key: 'shell', colour: 'if (!gl_FrontFacing) diffuseColor.rgb = vec3(.62, .52, .43);',
  });
  const lower = half(false), upper = half(true);
  // Shell texture: around and along the height, the same on both parts.
  for (const g of [lower, upper]) {
    const p = g.attributes.position!, uv = g.attributes.uv!;
    for (let i = 0; i < p.count; i++) uv.setY(i, p.getY(i) / EGG.h);
  }
  mesh(lower, skin, body);
  upper.translate(0, -EGG.crack, 0.3);
  cap.position.set(0, EGG.crack, -0.3);
  mesh(upper, skin, cap);
  body.add(cap);
  const inside = mesh(new SphereGeometry(0.33, 24, 12), stuff({ color: '#0d0705', roughness: 0.95 }), body, false);
  inside.scale.y = 1.05;
  inside.position.y = 0.4;
  const white = stuff({ color: '#f7f1e4', roughness: 0.12, emissive: '#6b5a44', emissiveIntensity: 0.55 }), dark = stuff({ color: '#0c0806', roughness: 0.06 });
  const ball = new SphereGeometry(0.098, 24, 16), pupil = new SphereGeometry(0.06, 20, 12);
  for (const x of [-0.112, 0.112]) {
    const eye = new Group();
    mesh(ball, white, eye, false);
    const q = mesh(pupil, dark, eye, false);
    q.scale.z = 0.42;
    q.position.z = 0.083;
    eye.position.set(x, 0, 0);
    eyes.add(eye);
  }
  body.add(eyes);
  body.position.y = 0.42;
  root.add(body);

  let open = 0;
  const look = { x: 0, y: 0 };
  const apply = () => {
    cap.position.y = EGG.crack + open * 0.17;
    cap.rotation.x = -open * 0.34;
    eyes.visible = inside.visible = open > 0.02;
    eyes.position.set(0, mix(0.4, 0.66, Math.min(1, open * 1.25)), 0.225);
    for (const e of eyes.children) e.rotation.set(look.y, look.x, 0);
  };
  apply();
  return {
    root, cup, body, cap, look, apply,
    /** 0 closed, 1 looking out. */
    get open() { return open; },
    set open(v: number) { open = v; apply(); },
    /** Lying down: the cup has fallen, the egg has rolled out. */
    tip(on: boolean) {
      cup.rotation.set(0, on ? 0.5 : 0, on ? 1.62 : 0);
      cup.position.set(on ? 0.12 : 0, on ? 0.42 : 0, on ? -0.3 : 0);
      body.position.set(on ? 0.06 : 0, on ? 0.02 : 0.42, on ? 0.38 : 0);
      body.rotation.set(on ? 0.26 : 0, on ? 0.12 : 0, on ? -0.32 : 0);
    },
  };
}
