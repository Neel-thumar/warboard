/** The objects on the table. Each one is a group that stands on y = 0 and knows how to move its own parts. */
import {
  CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, Object3D, Path, PlaneGeometry, Quaternion, RepeatWrapping,
  Shape, ShapeGeometry, SphereGeometry, Vector2, Vector3, type BufferGeometry, type Material, type Texture,
} from 'three';
import { stuff } from './light';
import { fuse, mesh } from './parts';
import { china, print, stampFace, wing, type Last } from './paint';
import { block, curve, lump, rng, sheet, tube, turned, type Corner } from './shape';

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

/* ----- chess ----- */
/** Plain turned wood: boxwood or walnut, with a little grain and a waxed shine. */
const turnedWood = (light: boolean) => stuff({ color: light ? '#d3a263' : '#4a2616', roughness: 0.36 }, {
  key: 'turned', head: 'varying vec3 vL;', vertexHead: 'varying vec3 vL;', vertex: 'vL = position;',
  colour: 'float gr = sin((length(vL.xz + vec2(.7, .2)) + sin(vL.y * 2.3) * .05) * 74.); diffuseColor.rgb *= .92 + .12 * gr; diffuseColor.rgb *= .5 + .5 * smoothstep(-.02, .1, vL.y);',
});
const FOOT: Corner[] = [[0, 0], [1, 0, 0.05], [1.02, 0.17, 0.08], [0.9, 0.3, 0.06], [0.88, 0.42, 0.06], [0.62, 0.62, 0.2]];
const foot = (r: number): Corner[] => FOOT.map(([x, y, k]) => [x * r, y * r, (k ?? 0) * r]);

/** The usual club king, 15 cm at the scale of this table: the cross says who he is. */
export function king(light: boolean) {
  const root = new Group(), body = new Group(), wood = turnedWood(light);
  mesh(turned([...foot(0.33), [0.13, 0.52, 0.2], [0.105, 0.86, 0.05], [0.18, 0.895, 0.016], [0.18, 0.925, 0.016], [0.12, 0.945, 0.008], [0.15, 0.975, 0.014], [0.15, 0.995, 0.012], [0.105, 1.015, 0.01], [0.168, 1.26, 0.05], [0.178, 1.285, 0.012], [0.15, 1.315, 0.02], [0.05, 1.375, 0.03], [0.036, 1.4, 0.01], [0, 1.4]], 40), wood, body);
  mesh(block(0.062, 0.235, 0.05, 0.012, 2), wood, body).position.y = 1.5;
  mesh(block(0.185, 0.062, 0.05, 0.012, 2), wood, body).position.y = 1.525;
  root.add(fuse(body));
  return { root, body };
}
const pawnShape: Corner[] = [...foot(0.26), [0.1, 0.36, 0.12], [0.08, 0.53, 0.04], [0.15, 0.56, 0.014], [0.15, 0.58, 0.014], [0.08, 0.605, 0.01], [0.08, 0.64]];
export function pawn(light: boolean) {
  const root = new Group(), wood = turnedWood(light);
  mesh(turned(pawnShape, 36), wood, root);
  mesh(new SphereGeometry(0.142, 28, 18), wood, root).position.y = 0.735;
  return fuse(root);
}

/** A chessboard. Its near left corner is the origin; most of it lies outside the picture. */
export const SQUARE = 0.6, RIM = 0.2, THICK = 0.12;
export function chessboard() {
  const root = new Group(), feet = { value: [new Vector3(), new Vector3()] }, W = SQUARE * 8 + RIM * 2;
  const plank = mesh(block(W, THICK, W, 0.022), stuff({ color: '#3a1c10', roughness: 0.42 }), root);
  plank.position.set(W / 2, THICK / 2, -W / 2);
  const top = mesh(new PlaneGeometry(SQUARE * 8, SQUARE * 8).rotateX(-Math.PI / 2), stuff({ color: '#ffffff', roughness: 0.4 }, {
    key: 'squares', uniforms: { uFeet: feet }, head: 'uniform vec3 uFeet[2]; varying vec2 vQ; varying vec3 vB;', vertexHead: 'varying vec2 vQ; varying vec3 vB;', vertex: 'vQ = uv * 8.; vB = position;',
    colour: `vec2 id = floor(vQ), q = vQ - id; float dark = mod(id.x + id.y + 1., 2.), seed = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5);
      float v = dark > .5 ? q.x : q.y, along = dark > .5 ? q.y : q.x;
      float gr = sin((v + seed * 9. + sin(along * 3. + seed * 20.) * .05) * 31.) * .5 + sin((v * 1.7 + seed * 5.) * 23. + along * 2.) * .5;
      vec3 c = dark > .5 ? vec3(.105, .043, .021) : vec3(.56, .36, .175); c *= (.93 + seed * .14) * (1. + gr * .09);
      vec2 e = min(q, 1. - q); c *= .55 + .45 * smoothstep(.0, .018, min(e.x, e.y));
      vec2 o = min(vQ, 8. - vQ); if (min(o.x, o.y) < .045) c = vec3(.5, .32, .15);
      for (int i = 0; i < 2; i++) { float d = length(vB.xz - uFeet[i].xy); c *= 1. - .7 * uFeet[i].z * (1. - smoothstep(.2, .44, d)); }
      diffuseColor.rgb = c;`,
  }), root, false);
  top.position.set(W / 2, THICK + 0.001, -W / 2);
  return {
    root,
    /** Middle of a square, counted from the near left corner. */
    square: (file: number, rank: number) => new Vector3(RIM + (file + 0.5) * SQUARE, THICK, -(RIM + (rank + 0.5) * SQUARE)),
    /** The dark at the foot of a piece; weaker while it is in the air. */
    foot(i: number, at: Vector3) { feet.value[i]!.set(at.x - W / 2, at.z + W / 2, 1 / (1 + Math.max(0, at.y - THICK) * 9)); },
  };
}

/** The score sheet of the last game, folded once and opened again. */
export function sheetOf(last: Last) {
  const g = sheet(12, 2, (u, v, p) => p.set((u - 0.5) * 1.02, 0.006 + Math.abs(u - 0.5) ** 1.5 * 0.16, (v - 0.5) * 0.76));
  const o = mesh(g, stuff({ map: print(last), roughness: 0.93, side: DoubleSide }));
  g.index!.array.reverse();
  // v runs towards the reader here.
  const uv = g.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  g.computeVertexNormals();
  return o;
}

/** Red prints of the painter's seal. */
export type Print = { x: number; z: number; r: number };
export function stamps(room: number) {
  const o = new InstancedMesh(new PlaneGeometry(0.3, 0.3).rotateX(-Math.PI / 2), stuff({ map: stampFace(), transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3 }), room), m = new Matrix4();
  o.receiveShadow = true;
  o.frustumCulled = false;
  return Object.assign(o, {
    put(list: Print[]) {
      o.count = Math.min(room, list.length);
      list.slice(-room).forEach((d, i) => o.setMatrixAt(i, m.makeRotationY(d.r).setPosition(d.x, 0.004, d.z)));
      o.instanceMatrix.needsUpdate = true;
    },
  });
}

/* ----- the thread ----- */
export function thread(points: [number, number, number][]) {
  const time = { value: 0 }, swing = { value: 0 };
  const m = stuff({ color: '#8e2414', roughness: 0.8 }, {
    key: 'thread', uniforms: { uTime: time, uSwing: swing }, vertexHead: 'uniform float uTime, uSwing; varying vec2 vT;', head: 'varying vec2 vT;',
    vertex: 'vT = uv; float ht = sin(uv.x * 40.) * sin(uv.x * 3.14159); transformed.y += abs(ht * sin(uTime * 34.)) * uSwing * .10; transformed.z += ht * cos(uTime * 34.) * uSwing * .035;',
    colour: 'float tw = fract(vT.x * 420. + vT.y); diffuseColor.rgb *= .55 + .6 * sin(tw * 3.14159);',
  });
  const way = curve(points), o = mesh(tube(way, 0.0135, 420, 6), m);
  return { mesh: o, time, swing, path: way.getSpacedPoints(160) };
}

/* ----- small things ----- */
export type Bit = { x: number; y: number; z: number; r: number; s: number; vx: number; vz: number; vy: number };
/** A handful of equal small things that can be pushed about. */
export function bits(geometry: BufferGeometry, material: Material, list: Bit[], room = list.length) {
  const o = new InstancedMesh(geometry, material, Math.max(1, room));
  o.castShadow = o.receiveShadow = true;
  o.frustumCulled = false;
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), p = new Vector3(), s = new Vector3();
  const place = () => {
    o.count = list.length;
    list.forEach((b, i) => o.setMatrixAt(i, m.compose(p.set(b.x, b.y + b.s * 0.55, b.z), q.setFromAxisAngle(up, b.r), s.setScalar(b.s))));
    o.instanceMatrix.needsUpdate = true;
  };
  place();
  return { mesh: o, list, place };
}
export const crumbs = (list: Bit[]) => bits(lump('crumb'), stuff({ color: '#c08a4c', roughness: 0.95 }), list);
/** Pale curls that jump out of the carved title. */
export const chips = (list: Bit[]) => bits(sheet(6, 1, (u, v, p) => p.set(Math.cos(u * 4) * 0.9, Math.sin(u * 4) * 0.9, (v - 0.5) * 0.9 + u * 0.5)), stuff({ color: '#e0b57c', roughness: 0.9, side: DoubleSide }), list, 40);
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
export function drawer(front: Material, day: number) {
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
  // Somebody keeps putting other things in here: two old pawns, a king with one pawn left, or a game nobody finished.
  const lay = (o: Object3D, x: number, y: number, z: number, yaw: number, size: number) => {
    const roll = new Group();
    o.scale.setScalar(size);
    o.rotation.z = Math.PI / 2;
    roll.add(o);
    roll.position.set(x, -H + y, z);
    roll.rotation.y = yaw;
    root.add(roll);
    return roll;
  };
  const men = day === 1 ? [lay(king(true).root, 0.35, 0.33, -0.5, 0.3, 0.7), lay(pawn(true), -0.55, 0.28, -0.42, -0.9, 0.8)]
    : day === 2 ? [lay(pawn(false), 0.42, 0.29, -0.46, 0.5, 0.8)]
      : [lay(pawn(true), -0.12, 0.28, -0.5, -0.35, 0.8), lay(pawn(false), 0.2, 0.28, -0.42, 2.2, 0.8)];
  if (day === 2) {
    const s = sheetOf({ world: 'paper', result: 'draw' });
    s.position.set(-0.35, -H + 0.09, -0.52);
    s.rotation.y = 0.2;
    root.add(s);
  }
  return { root, men, depth: 0.98 };
}
