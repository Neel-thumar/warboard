/** The objects on the table. Each one is a group that stands on y = 0 and knows how to move its own parts. */
import {
  CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, Object3D, Path, PlaneGeometry, Quaternion, RepeatWrapping,
  Shape, ShapeGeometry, SphereGeometry, Vector2, Vector3, type BufferGeometry, type Material, type Texture,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stuff } from './light';
import { china, clothPlain, cover, landscape, leaves, page, shell, wing } from './paint';
import { block, curve, lump, rng, sheet, tube, turned, type Corner } from './shape';

const mesh = (g: BufferGeometry, m: Material | Material[], parent?: Object3D, cast = true) => {
  const o = new Mesh(g, m);
  o.castShadow = cast;
  o.receiveShadow = true;
  parent?.add(o);
  return o;
};
/** Joins the parts of a group that never move against each other and share a material: fewer things to draw. */
function fuse<T extends Object3D>(root: T): T {
  const same = new Map<string, Mesh[]>();
  for (const o of root.children) {
    if (!(o instanceof Mesh) || o instanceof InstancedMesh || Array.isArray(o.material)) continue;
    const key = `${(o.material as Material).uuid}${o.castShadow}`;
    same.set(key, [...(same.get(key) ?? []), o]);
  }
  for (const list of same.values()) {
    if (list.length < 2) continue;
    const parts = list.map((o) => {
      o.updateMatrix();
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      return g;
    });
    const one = mesh(mergeGeometries(parts), list[0]!.material as Material, undefined, list[0]!.castShadow);
    for (const o of list) { o.removeFromParent(); o.geometry.dispose(); }
    root.add(one);
  }
  return root;
}
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

/* ----- the egg ----- */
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

/** Paper crown, flat (bend 0) or closed to a ring (bend 1). */
export function crown() {
  const W = 1.16, H = 0.5;
  const top = (u: number) => { const t = u * 5, k = t - Math.floor(t); return mix(1, 0.46, 1 - Math.abs(k * 2 - 1)) * (Math.floor(t + 0.5) % 2 ? 0.9 : 1); };
  const g = sheet(60, 6, (u, v, p) => p.set((u - 0.5) * W, 0, -v * H * top(u)));
  const m = stuff({ color: '#d9ad55', roughness: 0.82, side: DoubleSide }, {
    key: 'crown', head: 'varying vec2 vC;', vertexHead: 'varying vec2 vC;', vertex: 'vC = uv;',
    // Coloured pencil: a line above the hem and a berry under every point.
    colour: `vec2 q = vec2(fract(vC.x * 5. + .5) - .5, vC.y); float hem = smoothstep(.03, .0, abs(vC.y - .17)) + smoothstep(.02, .0, abs(vC.y - .26));
      float berry = smoothstep(.13, .10, length(q * vec2(1.35, 1.) - vec2(0., .52))); float scribble = .72 + .28 * sin((vC.x * 90. + vC.y * 34.) * 2.);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .055, .03), clamp(hem * .75 + berry * scribble, 0., 1.)); `,
  });
  const o = mesh(g, m);
  return Object.assign(o, {
    ring(bend: number) {
      g.bend((u, v, p) => {
        const h = v * H * top(u);
        if (!bend) return void p.set((u - 0.5) * W, Math.sin(u * 3.1) * 0.018 + h * 0.04, -h);
        const a = (u - 0.5) * Math.PI * 2, r = 0.315 + h * 0.2;
        p.set(Math.sin(a) * r, h * 0.9, Math.cos(a) * r);
      });
    },
  });
}

/* ----- the book ----- */
export const BOOK = { w: 1.72, d: 2.24, h: 0.3 };
export function book() {
  const { w, d, h } = BOOK, root = new Group(), hinge = new Group(), T = 0.055;
  const clothMap = clothPlain();
  clothMap.wrapS = clothMap.wrapT = RepeatWrapping;
  clothMap.repeat.set(2, 3);
  const cloth = stuff({ map: clothMap, roughness: 0.86 }), front = cover();
  const face = stuff({ map: front, bumpMap: front, bumpScale: 2.2, roughness: 0.84 });
  const edges = leaves();
  edges.wrapS = RepeatWrapping;
  const cut = stuff({ map: edges, bumpMap: edges, bumpScale: 3, roughness: 0.95 });
  const paper = stuff({ map: page(), roughness: 0.92 }), lining = stuff({ color: '#8f4a33', roughness: 0.9 });

  mesh(block(w, T, d, 0.02), cloth, root).position.y = T / 2;
  // Pages: a block whose fore-edge is hollow, as in a sewn book.
  const pages = sheet(24, 8, (u, v, p) => {
    const s = u * 3, k = Math.min(2, Math.floor(s)), t = s - k, bow = Math.sin(v * Math.PI) * 0.035, X = w / 2 - 0.07, Z = d / 2 - 0.06;
    if (k === 0) p.set(mix(-w / 2 + 0.06, X, t) - bow * t, 0, Z);
    else if (k === 1) p.set(X - bow, 0, mix(Z, -Z, t));
    else p.set(mix(X, -w / 2 + 0.06, t) - bow * (1 - t), 0, -Z);
    p.y = T + v * h;
  });
  mesh(pages, cut, root);
  const leaf = mesh(new PlaneGeometry(w - 0.13, d - 0.12), paper, root);
  leaf.rotation.x = -Math.PI / 2;
  leaf.position.set(-0.005, T + h - 0.001, 0);
  // Back: round, with raised cords.
  const back = sheet(4, 14, (u, v, p) => {
    const a = (v - 0.5) * Math.PI;
    p.set(-w / 2 + 0.03 - Math.cos(a) * 0.12, T + h / 2 + Math.sin(a) * (h / 2 + T), (u - 0.5) * d);
  });
  mesh(back, stuff({ map: clothMap, roughness: 0.86, side: DoubleSide }), root);
  for (const z of [-0.66, -0.22, 0.22, 0.66]) {
    const cord = sheet(4, 14, (u, v, p) => {
      const a = (v - 0.5) * Math.PI, r = Math.sin(u * Math.PI) * 0.028;
      p.set(-w / 2 + 0.03 - Math.cos(a) * (0.12 + r), T + h / 2 + Math.sin(a) * (h / 2 + T + r), (z + (u - 0.5) * 0.09) * (d / 2.24));
    });
    mesh(cord, cloth, root, false);
  }
  // The cover turns on the back; its outside is one printed picture.
  hinge.position.set(-w / 2 + 0.02, T + h + 0.004, 0);
  const board = mesh(block(w, T, d, 0.022), cloth, hinge);
  board.position.set(w / 2, T / 2, 0);
  const pic = mesh(new PlaneGeometry(w - 0.035, d - 0.035), face, hinge, false);
  pic.rotation.x = -Math.PI / 2;
  pic.position.set(w / 2, T + 0.0015, 0);
  const inner = mesh(new PlaneGeometry(w - 0.09, d - 0.09), lining, hinge, false);
  inner.rotation.x = Math.PI / 2;
  inner.position.set(w / 2, -0.002, 0);
  root.add(hinge);
  fuse(root);
  // What stands up when it opens: two card houses.
  const pop = new Group(), tints = ['#efe2c2', '#33474a', '#a4553a'];
  const card = tints.map((c) => stuff({ color: c, roughness: 0.9, side: DoubleSide }));
  const tower = (x: number, z: number, W: number, H: number, c: number, round: boolean) => {
    const s = new Shape();
    s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H);
    if (round) s.absarc(0, H, W / 2, 0, Math.PI, false);
    else { s.lineTo(W * 0.68, H); s.lineTo(0, H + W * 1.1); s.lineTo(-W * 0.68, H); s.lineTo(-W / 2, H); }
    const win = new Path();
    win.absarc(0, H * 0.72, W * 0.14, 0, Math.PI * 2, true);
    s.holes.push(win);
    const o = mesh(new ShapeGeometry(s, 10), card[c]!, pop);
    o.position.set(x, 0, z);
  };
  tower(-0.36, -0.42, 0.3, 0.42, 0, true); tower(-0.1, -0.46, 0.24, 0.6, 0, true); tower(0.2, -0.46, 0.24, 0.56, 1, false); tower(0.45, -0.42, 0.28, 0.4, 1, false);
  tower(0.05, -0.2, 0.34, 0.2, 2, false);
  pop.position.set(-0.02, T + h + 0.002, 0.1);
  root.add(pop);
  let open = 0;
  const set = (v: number) => {
    open = v;
    hinge.rotation.z = v * Math.PI * 0.58;
    pop.visible = v > 0.02;
    for (const o of pop.children) o.rotation.x = -Math.PI / 2 * (1 - Math.min(1, v * 1.7));
  };
  set(0);
  return { root, hinge, get open() { return open; }, set open(v: number) { set(v); } };
}

/* ----- the scroll ----- */
export const SCROLL = { w: 2.1, r: 0.215, length: 2.1 };
export function scroll(noise: Texture) {
  const { w, r, length } = SCROLL, root = new Group(), roll = new Group();
  const seen = { uGrown: { value: 0 }, uLen: { value: 0 }, uMap: { value: landscape() }, uNoise: { value: noise } };
  const wood = stuff({ color: '#1d0f0a', roughness: 0.22 }), silk = stuff({ color: '#9b9f8d', roughness: 0.8 });
  const paper = stuff({ color: '#e6dcc3', roughness: 0.93, side: DoubleSide }, {
    key: 'scroll', uniforms: seen, head: 'uniform sampler2D uMap, uNoise; uniform float uGrown, uLen; varying vec2 vP;', vertexHead: 'varying vec2 vP;', vertex: 'vP = uv;',
    colour: `
      float fib = texture2D(uNoise, vP * vec2(9., 2.)).y * .5 + texture2D(uNoise, vP * vec2(2., 13.)).x * .5; diffuseColor.rgb *= .9 + fib * .16;
      vec2 e = min(vP, 1. - vP); if (e.x < .045) diffuseColor.rgb = mix(vec3(.17, .19, .15), vec3(.26, .27, .20), fib);
      vec2 q = vec2((vP.x - .5) * 1.12 + .5, vP.y * 1.05);
      vec4 k = texture2D(uMap, q + (texture2D(uNoise, vP * 2.).xy - .5) * .004);
      float t = k.g / max(k.r, .02), front = uGrown * 1.35 - .1 + (texture2D(uNoise, vP * 3.).z - .5) * .22;
      float here = smoothstep(t - .02, t + .12, front) * step(.05, e.x), wet = smoothstep(.2, .0, abs(front - t - .05));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.028, .027, .03), clamp(k.r * 1.25, 0., .96) * here * (1. - wet * .15));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.50, .035, .02), k.b * smoothstep(1.05, 1.1, uGrown * 1.12) * step(k.r, .3));
      if (vP.y > uLen) diffuseColor.rgb = vec3(.32, .345, .27) * (.86 + fib * .28);`,
  });
  const spiral = stuff({ color: '#cbbd9a', roughness: 0.95 }, {
    key: 'spiral', head: 'varying vec3 vL;', vertexHead: 'varying vec3 vL;', vertex: 'vL = position;',
    colour: 'float sr = length(vL.yz), sa = atan(vL.z, vL.y) / 6.2831853; float sp = fract(sr * 62. + sa); diffuseColor.rgb *= .45 + .6 * smoothstep(0., .5, sp);',
  });
  // The rolled part: many turns of paper, seen from the end as a spiral.
  mesh(new CylinderGeometry(r, r, w, 48, 1, true).rotateZ(Math.PI / 2), silk, roll);
  for (const s of [-1, 1]) {
    mesh(new CylinderGeometry(r * 1.004, r * 1.004, w * 0.045, 48, 1, true).rotateZ(Math.PI / 2), wood, roll, false).position.x = s * w * 0.42;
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

export function inkstone() {
  const root = new Group(), W = 0.92, D = 1.24, H = 0.17;
  const slate = stuff({ color: '#23262a', roughness: 0.62 }), ink = stuff({ color: '#050506', roughness: 0.04 });
  const round = (s: Shape | Path, w: number, d: number, r: number, cx = 0, cy = 0) => {
    s.moveTo(cx - w / 2 + r, cy - d / 2); s.lineTo(cx + w / 2 - r, cy - d / 2); s.quadraticCurveTo(cx + w / 2, cy - d / 2, cx + w / 2, cy - d / 2 + r);
    s.lineTo(cx + w / 2, cy + d / 2 - r); s.quadraticCurveTo(cx + w / 2, cy + d / 2, cx + w / 2 - r, cy + d / 2); s.lineTo(cx - w / 2 + r, cy + d / 2);
    s.quadraticCurveTo(cx - w / 2, cy + d / 2, cx - w / 2, cy + d / 2 - r); s.lineTo(cx - w / 2, cy - d / 2 + r); s.quadraticCurveTo(cx - w / 2, cy - d / 2, cx - w / 2 + r, cy - d / 2);
  };
  const s = new Shape(), hole = new Path();
  round(s, W - 0.05, D - 0.05, 0.12);
  round(hole, W - 0.24, D - 0.24, 0.16);
  s.holes.push(hole);
  const g = new ExtrudeGeometry(s, { depth: H - 0.05, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 10 });
  mesh(g.rotateX(-Math.PI / 2).translate(0, 0.025, 0), slate, root);
  // The floor slopes down to the pool at the back.
  const floor = sheet(8, 16, (u, v, p) => p.set((u - 0.5) * (W - 0.2), H - 0.035 - 0.11 * Math.min(1, Math.max(0, (0.72 - v) * 2.4)) ** 1.5, (v - 0.5) * (D - 0.2)));
  floor.index!.array.reverse();
  floor.computeVertexNormals();
  mesh(floor, slate, root);
  const pool = new Shape();
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; pool[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.345 * (1 + 0.02 * Math.sin(a * 5)), Math.sin(a) * 0.36 * (1 + 0.05 * Math.sin(a * 3 + 1))); }
  mesh(new ShapeGeometry(pool, 4).rotateX(-Math.PI / 2).translate(0, 0.093, -0.15), ink, root, false);
  return fuse(root);
}

/** Bamboo, a horn collar, and hair that is still wet. The tip points to -x at y = 0. */
export function brush() {
  const root = new Group();
  const cane: Corner[] = [];
  for (let i = 0; i <= 3; i++) { const y = 0.62 + i * 0.62; cane.push([0.052, y - 0.02], [0.058, y, 0.008], [0.05, y + 0.022]); }
  mesh(turned([[0, 0.5], [0.05, 0.5, 0.01], ...cane, [0.052, 2.5, 0.01], [0, 2.52]], 20), stuff({ color: '#b3894c', roughness: 0.42 }), root);
  mesh(turned([[0.05, 0.4], [0.068, 0.42, 0.01], [0.064, 0.53, 0.01], [0.05, 0.54]], 20), stuff({ color: '#17100c', roughness: 0.2 }), root);
  mesh(turned([[0, 0], [0.012, 0.04], [0.05, 0.16], [0.07, 0.28], [0.058, 0.41]], 20), stuff({ color: '#070708', roughness: 0.16 }), root);
  const o = new Group();
  root.rotation.z = -Math.PI / 2;
  o.add(root);
  return o;
}

/** The painter's stone seal, lying down, its red face turned to you. */
export function seal() {
  const root = new Group();
  mesh(block(0.27, 0.27, 0.62, 0.035), stuff({ color: '#9aa386', roughness: 0.3 }), root).position.y = 0.135;
  mesh(block(0.235, 0.235, 0.05, 0.012), stuff({ color: '#a5160c', roughness: 0.55 }), root, false).position.set(0, 0.135, 0.3);
  return root;
}

/* ----- the thread ----- */
export function spool() {
  const root = new Group(), roll = new Group();
  const wood = stuff({ color: '#a87b48', roughness: 0.55 });
  const hole = stuff({ color: '#1a0e07', roughness: 1 });
  const side: Corner[] = [[0.06, 0], [0.27, 0, 0.012], [0.285, 0.05, 0.018], [0.15, 0.13, 0.03], [0.13, 0.16]];
  for (const s of [1, -1]) {
    const o = mesh(turned(side, 36), wood, roll);
    o.scale.y = s;
    o.position.y = s * -0.36;
    mesh(new CylinderGeometry(0.062, 0.062, 0.002, 16), hole, roll, false).position.y = s * -0.3605;
  }
  mesh(turned([[0.13, -0.24], [0.235, -0.22, 0.03], [0.24, 0, 0.1], [0.235, 0.22, 0.03], [0.13, 0.24]], 36), stuff({ color: '#8e2414', roughness: 0.7 }, {
    key: 'wound', head: 'varying vec3 vL;', vertexHead: 'varying vec3 vL;', vertex: 'vL = position;',
    colour: 'float th = fract(vL.y * 34. + atan(vL.z, vL.x) / 6.2831853 + sin(vL.y * 21.) * .35); diffuseColor.rgb *= .42 + .75 * sin(th * 3.14159);',
  }), roll);
  fuse(roll);
  roll.rotation.z = Math.PI / 2;
  roll.position.y = 0.285;
  root.add(roll);
  return { root, roll };
}

export function thread(points: [number, number, number][]) {
  const time = { value: 0 }, swing = { value: 0 };
  const m = stuff({ color: '#8e2414', roughness: 0.8 }, {
    key: 'thread', uniforms: { uTime: time, uSwing: swing }, vertexHead: 'uniform float uTime, uSwing; varying vec2 vT;', head: 'varying vec2 vT;',
    vertex: 'vT = uv; float ht = sin(uv.x * 40.) * sin(uv.x * 3.14159); transformed.y += abs(ht * sin(uTime * 34.)) * uSwing * .10; transformed.z += ht * cos(uTime * 34.) * uSwing * .035;',
    colour: 'float tw = fract(vT.x * 420. + vT.y); diffuseColor.rgb *= .55 + .6 * sin(tw * 3.14159);',
  });
  const o = mesh(tube(curve(points), 0.0135, 420, 6), m);
  return { mesh: o, time, swing };
}

/* ----- small things ----- */
export type Bit = { x: number; y: number; z: number; r: number; s: number; vx: number; vz: number; vy: number };
/** A handful of equal small things that can be pushed about. */
export function bits(geometry: BufferGeometry, material: Material, list: Bit[]) {
  const o = new InstancedMesh(geometry, material, Math.max(1, list.length));
  o.count = list.length;
  o.castShadow = o.receiveShadow = true;
  o.frustumCulled = false;
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), p = new Vector3(), s = new Vector3();
  const place = () => {
    list.forEach((b, i) => o.setMatrixAt(i, m.compose(p.set(b.x, b.y + b.s * 0.55, b.z), q.setFromAxisAngle(up, b.r), s.setScalar(b.s))));
    o.instanceMatrix.needsUpdate = true;
  };
  place();
  return { mesh: o, list, place };
}
export const crumbs = (list: Bit[]) => bits(lump('crumb'), stuff({ color: '#c08a4c', roughness: 0.95 }), list);
export const shards = (list: Bit[]) => bits(sheet(1, 1, (u, v, p) => p.set((u - 0.5) * 2 * (1 - v * 0.7), Math.sin(u * 3) * 0.12, v * 1.7 - 0.8)), stuff({ map: china(), roughness: 0.15, side: DoubleSide }), list);
export const scraps = (list: Bit[]) => {
  const s = new Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.45 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  return bits(new ShapeGeometry(s).rotateX(-Math.PI / 2), stuff({ color: '#e4cf9c', roughness: 0.9, side: DoubleSide }), list);
};

/** The outline of a pepper mill, standing on its foot, about 2.6 high. Only its shadow is ever seen. */
export function mill() {
  const s = new Shape(), side: [number, number][] = [[0.44, 0], [0.46, 0.2], [0.27, 0.62], [0.3, 1.1], [0.41, 1.34], [0.41, 1.52], [0.27, 1.62], [0.25, 1.86], [0.08, 2.02], [0.05, 2.3]];
  s.moveTo(-0.44, 0);
  s.lineTo(0.44, 0);
  s.splineThru(side.slice(1).map(([x, y]) => new Vector2(x, y)));
  s.splineThru([new Vector2(0.4, 2.36), new Vector2(0.62, 2.28)]);
  s.absarc(0.7, 2.34, 0.12, -2.6, 2.4, false);
  s.splineThru([new Vector2(0.36, 2.47), new Vector2(-0.05, 2.4)]);
  s.lineTo(-0.05, 2.3);
  s.splineThru(side.slice(0, -1).reverse().map(([x, y]) => new Vector2(-x, y)));
  return new ShapeGeometry(s, 8);
}

export function moth() {
  const root = new Group(), map = wing();
  const m = stuff({ map, roughness: 0.9, side: DoubleSide, alphaTest: 0.4 });
  const wings = [1, -1].map((s) => {
    const g = new Group(), o = mesh(new PlaneGeometry(0.34, 0.26).translate(0.17, 0, 0).rotateX(-Math.PI / 2), m, g);
    o.scale.x = s;
    root.add(g);
    return g;
  });
  const body = mesh(new SphereGeometry(0.035, 12, 8), stuff({ color: '#6d5236', roughness: 1 }), root);
  body.scale.set(0.8, 0.8, 3);
  body.position.z = 0.01;
  return { root, flap(a: number) { wings[0]!.rotation.z = a; wings[1]!.rotation.z = -a; } };
}

/** The pull chain of the lamp, hanging into the picture from above. Its lowest point is the origin. */
export function chain(length = 5) {
  const root = new Group(), brass = stuff({ color: '#a98552', roughness: 0.34, metalness: 0.9 });
  const n = Math.round(length / 0.075), beads = new InstancedMesh(new SphereGeometry(0.028, 8, 6), brass, n), m = new Matrix4();
  for (let i = 0; i < n; i++) beads.setMatrixAt(i, m.makeTranslation(0, 0.3 + i * 0.075, 0));
  beads.castShadow = true;
  beads.frustumCulled = false;
  root.add(beads);
  mesh(turned([[0, 0], [0.05, 0.005, 0.02], [0.075, 0.08, 0.03], [0.05, 0.2, 0.04], [0.02, 0.27, 0.01], [0, 0.29]], 20), stuff({ color: '#6b2a18', roughness: 0.3 }), root);
  return root;
}

/** The drawer, its brass knob, and what somebody put away in it. Origin: middle of the front, top edge. */
export function drawer(front: Material) {
  const root = new Group(), W = 2.3, H = 0.52, D = 1.5;
  const bare = stuff({ color: '#6e4c2e', roughness: 0.85 });
  const f = mesh(block(W, H, 0.09, 0.025), front, root);
  f.position.set(0, -H / 2, 0);
  f.name = 'front';
  const add = (w: number, h: number, d: number, x: number, y: number, z: number) => mesh(block(w, h, d, 0.012, 2), bare, root).position.set(x, y, z);
  add(W - 0.16, 0.03, D, 0, -H + 0.06, -D / 2); add(0.05, H - 0.12, D, -W / 2 + 0.09, -H / 2, -D / 2); add(0.05, H - 0.12, D, W / 2 - 0.09, -H / 2, -D / 2);
  fuse(root);
  const knob = mesh(turned([[0, 0], [0.05, 0], [0.04, 0.06, 0.02], [0.095, 0.1, 0.03], [0.1, 0.15, 0.03], [0, 0.18]], 24), stuff({ color: '#a98552', roughness: 0.32, metalness: 0.9 }), root);
  knob.rotation.x = Math.PI / 2;
  knob.position.set(0, -H / 2, 0.045);
  // Two old wooden pawns, one of each side. They have shared a drawer for a long time.
  const pawn: Corner[] = [[0, 0], [0.19, 0, 0.02], [0.19, 0.07, 0.03], [0.13, 0.12, 0.04], [0.07, 0.32, 0.1], [0.12, 0.37, 0.015], [0.07, 0.41, 0.01]];
  const men = ['#d8b27a', '#2a1a12'].map((c, i) => {
    const g = new Group(), m = stuff({ color: c, roughness: 0.4 });
    mesh(turned(pawn, 28), m, g);
    mesh(new SphereGeometry(0.115, 20, 14), m, g).position.y = 0.49;
    fuse(g);
    g.rotation.z = Math.PI / 2;
    const o = new Group();
    o.add(g);
    o.position.set(i ? 0.2 : -0.12, -H + 0.25, i ? -0.42 : -0.5);
    o.rotation.y = i ? 2.2 : -0.35;
    root.add(o);
    return o;
  });
  return { root, men, depth: 0.98 };
}
