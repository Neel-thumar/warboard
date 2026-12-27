/** The scroll: pale paper on dark rods, painted as far as somebody has looked. */
import { CylinderGeometry, DoubleSide, Group, type Texture } from 'three';
import { stuff } from '../light';
import { noises } from '../noises';
import { landscape } from '../paint';
import { fuse, mesh } from '../parts';
import { sheet, turned, type Corner } from '../shape';
import type { Kind } from './kind';

export const ink: Kind = { spring: [38, 10], dive: { up: 0.25, near: 0.86, tilt: 0.3 }, noise: () => noises.roll() };

export const SCROLL = { w: 2.1, r: 0.215, length: 2.1 };
export function scroll(noise: Texture) {
  const { w, r, length } = SCROLL, root = new Group(), roll = new Group();
  const seen = { uGrown: { value: 0 }, uLen: { value: 0 }, uMap: { value: landscape() }, uNoise: { value: noise } };
  const wood = stuff({ color: '#1d0f0a', roughness: 0.22 }), silk = stuff({ color: '#d6cfbb', roughness: 0.9 });
  const paper = stuff({ color: '#e9e3d2', roughness: 0.93, side: DoubleSide }, {
    key: 'scroll', uniforms: seen, head: 'uniform sampler2D uMap, uNoise; uniform float uGrown, uLen; varying vec2 vP;', vertexHead: 'varying vec2 vP;', vertex: 'vP = uv;',
    colour: `
      float fib = texture2D(uNoise, vP * vec2(9., 2.)).y * .5 + texture2D(uNoise, vP * vec2(2., 13.)).x * .5; diffuseColor.rgb *= .9 + fib * .16;
      vec2 e = min(vP, 1. - vP); if (e.x < .045) diffuseColor.rgb *= .8 + .12 * fib;
      vec2 q = vec2((vP.x - .5) * 1.12 + .5, vP.y * 1.05);
      vec4 k = texture2D(uMap, q + (texture2D(uNoise, vP * 2.).xy - .5) * .004);
      float t = k.g / max(k.r, .02), front = uGrown * 1.35 - .1 + (texture2D(uNoise, vP * 3.).z - .5) * .22;
      float here = smoothstep(t - .02, t + .12, front) * step(.05, e.x), wet = smoothstep(.2, .0, abs(front - t - .05));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.028, .027, .03), clamp(k.r * 1.25, 0., .96) * here * (1. - wet * .15));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.50, .035, .02), k.b * smoothstep(1.05, 1.1, uGrown * 1.12) * step(k.r, .3));
      if (vP.y > uLen) diffuseColor.rgb = vec3(.62, .58, .48) * (.86 + fib * .28);`,
  });
  const spiral = stuff({ color: '#cbbd9a', roughness: 0.95 }, {
    key: 'spiral', head: 'varying vec3 vL;', vertexHead: 'varying vec3 vL;', vertex: 'vL = position;',
    colour: 'float sr = length(vL.yz), sa = atan(vL.z, vL.y) / 6.2831853; float sp = fract(sr * 62. + sa); diffuseColor.rgb *= .45 + .6 * smoothstep(0., .5, sp);',
  });
  const line = stuff({ color: '#8f8570', roughness: 0.9 });
  // The rolled part: many turns of paper, seen from the end as a spiral.
  mesh(new CylinderGeometry(r, r, w, 48, 1, true).rotateZ(Math.PI / 2), silk, roll);
  for (const s of [-1, 1]) {
    mesh(new CylinderGeometry(r * 1.004, r * 1.004, w * 0.012, 48, 1, true).rotateZ(Math.PI / 2), line, roll, false).position.x = s * w * 0.46;
    const end = mesh(new CylinderGeometry(r, r, 0.004, 48).rotateZ(Math.PI / 2), spiral, roll, false);
    end.position.x = (s * w) / 2;
    const knob: Corner[] = [[0, 0], [0.075, 0], [0.075, 0.13, 0.012], [0.12, 0.15, 0.02], [0.135, 0.22, 0.03], [0.1, 0.28, 0.03], [0, 0.29]];
    const k = mesh(turned(knob, 32), wood, roll);
    k.rotation.z = (-s * Math.PI) / 2;
    k.position.x = (s * w) / 2;
  }
  fuse(roll);
  // The painter's slip on the back: a name nobody can read, and his seal.
  mesh(sheet(4, 6, (u, v, p) => { const a = 0.5 - v * 1.1, q = r * 1.03; p.set(-w * 0.33 + u * 0.2, Math.sin(a + 0.6) * q, Math.cos(a + 0.6) * q); }), stuff({ color: '#e9dcbb', roughness: 0.9, side: DoubleSide }, {
    key: 'slip', head: 'varying vec2 vS;', vertexHead: 'varying vec2 vS;', vertex: 'vS = uv;',
    colour: `vec2 q = vS; float ink = step(abs(q.x - .5 + sin(q.y * 60.) * .13), .09 + .05 * sin(q.y * 97.)) * step(.1, q.y) * step(q.y, .66) * step(.22, fract(q.y * 7.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.04), ink); if (abs(q.x - .5) < .27 && abs(q.y - .82) < .09) diffuseColor.rgb = vec3(.5, .035, .02);`,
  }), roll, false);
  root.add(roll);
  let out = -1;
  const flat = sheet(24, 40, () => {});
  const set = (v: number) => {
    if (v === out) return;
    out = v;
    const l = v * length, z0 = 0.34;
    flat.bend((x, t, p) => {
      // From the loose front edge, over the table, up around the roll.
      const wrap = 0.62, s = t * (l + wrap) , back = s - l, X = (x - 0.5) * w;
      const curl = Math.max(0, 0.26 - s) / 0.26;
      if (back <= 0) p.set(X, 0.008 + curl * curl * 0.13 + Math.sin(x * 9 + s * 3) * 0.004, z0 - s);
      else { const a = back / r; p.set(X, r - Math.cos(a) * (r + 0.004) + 0.004, z0 - l - Math.sin(a) * (r + 0.004)); }
    });
    const uv = flat.attributes.uv!;
    for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * (l + 0.62)) / (length + 0.1));
    uv.needsUpdate = true;
    seen.uLen.value = (l + 0.05) / (length + 0.1);
    roll.position.set(0, r + 0.004, z0 - l);
    roll.rotation.x = -l / r;
  };
  set(0.12);
  mesh(flat, paper, root);
  return {
    root, seen,
    get out() { return out; }, set out(v: number) { set(v); },
    get grown() { return seen.uGrown.value; }, set grown(v: number) { seen.uGrown.value = v; },
  };
}
