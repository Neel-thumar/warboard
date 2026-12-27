/** The pop-up book, the same as in its world (measures in docs/design/paper.md), and the crown that does not fit into it. */
import { DoubleSide, Group, Path, PlaneGeometry, RepeatWrapping, Shape, ShapeGeometry } from 'three';
import { stuff } from '../light';
import { noises } from '../noises';
import { clothPlain, cover, leaves, page } from '../paint';
import { fuse, mesh, mix } from '../parts';
import { block, sheet } from '../shape';
import type { Kind } from './kind';

export const paper: Kind = { spring: [60, 9], dive: { up: 0.25, near: 0.77, tilt: -0.4, shift: [0.1, 0.36, -0.3] }, noise: () => noises.paper() };

/** Paper crown, flat (bend 0) or closed to a ring (bend 1). */
export function crown() {
  const W = 1.0, H = 0.46;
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
        const a = (u - 0.5) * Math.PI * 2, r = 0.3 + h * 0.2;
        p.set(Math.sin(a) * r, h * 0.9, Math.cos(a) * r);
      });
    },
  });
}

export const BOOK = { w: 1.24, d: 2.44, h: 0.27 };
export function book() {
  const { w, d, h } = BOOK, root = new Group(), hinge = new Group(), T = 0.055;
  const clothMap = clothPlain();
  clothMap.wrapS = clothMap.wrapT = RepeatWrapping;
  clothMap.repeat.set(2, 4);
  const cloth = stuff({ map: clothMap, roughness: 0.86 }), front = cover();
  const face = stuff({ map: front, bumpMap: front, bumpScale: 1.4, roughness: 0.84 });
  const edges = leaves();
  edges.wrapS = RepeatWrapping;
  const cut = stuff({ map: edges, bumpMap: edges, bumpScale: 3, roughness: 0.95 });
  const paper = stuff({ map: page(), roughness: 0.92 }), lining = stuff({ color: '#d8c49a', roughness: 0.9 });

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
  // Back: round and smooth.
  const back = sheet(4, 14, (u, v, p) => {
    const a = (v - 0.5) * Math.PI;
    p.set(-w / 2 + 0.03 - Math.cos(a) * 0.12, T + h / 2 + Math.sin(a) * (h / 2 + T), (u - 0.5) * d);
  });
  mesh(back, stuff({ map: clothMap, roughness: 0.86, side: DoubleSide }), root);
  // The cover turns on the back; its outside is one printed picture.
  hinge.position.set(-w / 2 + 0.02, T + h + 0.004, 0);
  const board = mesh(block(w, T, d, 0.022), cloth, hinge);
  board.position.set(w / 2, T / 2, 0);
  const pic = mesh(new PlaneGeometry(w - 0.02, d - 0.02), face, hinge, false);
  pic.rotation.x = -Math.PI / 2;
  pic.position.set(w / 2, T + 0.0015, 0);
  const inner = mesh(new PlaneGeometry(w - 0.09, d - 0.09), lining, hinge, false);
  inner.rotation.x = Math.PI / 2;
  inner.position.set(w / 2, -0.002, 0);
  root.add(hinge);
  fuse(root);
  // What stands up when it opens: two card houses.
  const pop = new Group(), tints = ['#efe2c2', '#2f4a52', '#b0402c'];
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
  tower(-0.38, -0.5, 0.26, 0.42, 0, true); tower(-0.14, -0.54, 0.22, 0.62, 0, true); tower(0.12, -0.54, 0.22, 0.58, 1, false); tower(0.36, -0.5, 0.25, 0.42, 1, false);
  tower(0, -0.26, 0.32, 0.2, 2, false);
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
