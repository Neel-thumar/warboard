/** The cast. Actors are empty skeletons; every visible part is drawn in one batch per kind (instancing). */
import {
  BufferGeometry, Color, ConeGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh, LatheGeometry, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Object3D, OctahedronGeometry, PlaneGeometry, SphereGeometry, TorusGeometry,
  Vector2, Vector3, type Material, type Scene,
} from 'three';
import type { Color as Side, PieceState, PieceSymbol, Square } from '@chess/core';
import { at } from '../kit/stage3d';
import { rng } from '../kit/timeline';
import { PIVOT } from './measure';
import { JAM } from './traces';
import type { Form, Models } from './shapes';
import type { Surfaces } from './surface';

const WHITE = new Color(1, 1, 1);

type Pool = { mesh: InstancedMesh; shade: InstancedMesh | null; form: Form | null; n: number };
const UNSEEN = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/** Draws any number of copies of each named shape. Filled again every frame. */
export class Props {
  private readonly pools = new Map<string, Pool>();
  private near = false;
  constructor(private readonly scene: Scene) {}

  add(key: string, shape: BufferGeometry | Form, material: Material, capacity: number, opts: { shadow?: boolean; receive?: boolean; order?: number; tint?: boolean } = {}) {
    const form = shape instanceof BufferGeometry ? null : shape;
    const mesh = new InstancedMesh(form ? form.play : (shape as BufferGeometry), material, capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = !form && (opts.shadow ?? true);
    mesh.receiveShadow = opts.receive ?? true;
    mesh.renderOrder = opts.order ?? 0;
    mesh.count = 0;
    mesh.visible = false;
    if (opts.tint) for (let i = 0; i < capacity; i++) mesh.setColorAt(i, WHITE);
    let shade: InstancedMesh | null = null;
    const pool: Pool = { mesh, shade, form, n: 0 };
    if (form && (opts.shadow ?? true)) {
      // A light stand-in that exists only while shadows are drawn.
      shade = pool.shade = new InstancedMesh(form.shade, UNSEEN, capacity);
      shade.instanceMatrix = mesh.instanceMatrix;
      shade.frustumCulled = false;
      shade.castShadow = true;
      shade.visible = false;
      shade.onBeforeShadow = () => { pool.shade!.count = pool.n; };
      shade.onBeforeRender = () => { pool.shade!.count = 0; };
      this.scene.add(shade);
    }
    this.pools.set(key, pool);
    this.scene.add(mesh);
  }
  /** Close shots show every bevel; at playing distance nobody could see the difference. */
  detail(near: boolean) {
    if (near === this.near) return;
    this.near = near;
    for (const p of this.pools.values()) if (p.form) p.mesh.geometry = near ? p.form.near : p.form.play;
  }
  begin() { for (const p of this.pools.values()) p.n = 0; }
  draw(key: string, matrix: Matrix4, tint?: Color) {
    const p = this.pools.get(key);
    if (!p || p.n >= p.mesh.instanceMatrix.count) return;
    if (tint) p.mesh.setColorAt(p.n, tint);
    p.mesh.setMatrixAt(p.n++, matrix);
  }
  finish() {
    for (const p of this.pools.values()) {
      p.mesh.count = p.n;
      p.mesh.visible = p.n > 0;
      if (p.shade) p.shade.visible = p.n > 0;
      if (!p.n) continue;
      for (const a of [p.mesh.instanceMatrix, p.mesh.instanceColor]) {
        if (!a) continue;
        a.clearUpdateRanges();
        a.addUpdateRange(0, p.n * a.itemSize);
        a.needsUpdate = true;
      }
    }
  }
}

/** A heap of something ground: never smooth, never one colour. */
function lumpy() {
  const g = new ConeGeometry(1, 1, 40, 16).translate(0, 0.5, 0), p = g.getAttribute('position'), r = rng('heap');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = 1 + (r() - 0.5) * 0.09, round = 1 + 0.35 * Math.sin(Math.PI * y);
    p.setXYZ(i, p.getX(i) * k * round, y * (1 - 0.12 * y) + (r() - 0.5) * 0.02 * (y > 0.02 ? 1 : 0), p.getZ(i) * k * round);
  }
  const flat = g.toNonIndexed().deleteAttribute('normal');
  g.dispose();
  const n = flat.getAttribute('position').count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) { const v = r() < 0.2 ? 4 + r() * 6 : 0.8 + r() * 1.8; col.fill(v, i * 3, i * 3 + 9); }
  flat.setAttribute('color', new Float32BufferAttribute(col, 3));
  flat.computeVertexNormals();
  return flat;
}

export function makeProps(scene: Scene, models: Models, s: Surfaces) {
  const props = new Props(scene);
  for (const [key, form] of Object.entries(models.forms)) if (key[0] !== 'x') props.add(key, form, key[1] === 'w' ? s.china : s.iron, key[0] === 'p' ? 24 : 16);
  props.add('towel', models.forms['x:towel']!, s.cloth, 2);
  props.add('brush', models.forms['x:brush']!, s.cloth, 1);
  props.add('shard', models.shard, new MeshStandardMaterial({ roughness: 0.25 }), 200, { tint: true });
  props.add('crumb', new OctahedronGeometry(0.5).scale(1, 0.7, 0.8), new MeshStandardMaterial({ roughness: 0.9, flatShading: true }), 500, { tint: true });
  props.add('wet', models.puddle, new MeshStandardMaterial({ roughness: 0.09 }), 90, { tint: true, shadow: false });
  props.add('yolk', models.yolk, new MeshStandardMaterial({ roughness: 0.08, emissive: '#7a2c00', emissiveIntensity: 0.16 }), 40, { tint: true, shadow: false });
  props.add('film', models.puddle, new MeshStandardMaterial({ roughness: 0.06, transparent: true, opacity: 0.5, depthWrite: false }), 60, { tint: true, shadow: false, order: 2 });
  // What has dried is a rim with hardly anything inside, as every tablecloth knows; a full patch would be a thing.
  const dried = (inside: number, rim: number, roughness: number) => {
    const m = new MeshStandardMaterial({ roughness, transparent: true, depthWrite: false });
    m.customProgramCacheKey = () => `dried-${inside}`;
    m.onBeforeCompile = (p) => {
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying float vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIn = uv.x;');
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vIn;')
        .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.a = mix(${inside.toFixed(2)}, ${rim.toFixed(2)}, smoothstep(.72, .95, vIn)) * (1. - smoothstep(.975, 1., vIn));`);
    };
    return m;
  };
  props.add('stain', models.puddle, dried(0.13, 0.4, 0.95), 40, { tint: true, shadow: false });
  props.add('tea', models.puddle, dried(0.55, 0.85, 0.5), 40, { tint: true, shadow: false });
  props.add('plate', new LatheGeometry([[0, 0.012], [0.2, 0.012], [0.23, 0], [0.25, 0.012], [0.4, 0.06], [0.42, 0.07], [0.41, 0.08], [0.26, 0.032], [0, 0.028]].map(([a, b]) => new Vector2(a, b)), 36), new MeshStandardMaterial({ roughness: 0.15, side: DoubleSide }), 4, { tint: true });
  props.add('drop', new SphereGeometry(1, 10, 7), new MeshStandardMaterial({ roughness: 0.1 }), 90, { tint: true });
  props.add('ring', new TorusGeometry(0.2, 0.045, 8, 14, Math.PI * 1.35), new MeshStandardMaterial({ roughness: 0.2 }), 8, { tint: true });
  props.add('heap', lumpy(), new MeshStandardMaterial({ roughness: 1, flatShading: true, vertexColors: true }), 2, { tint: true });
  // Steam and dust: soft round breaths that always face the eye (the caller turns them).
  const breath = new MeshBasicMaterial({ transparent: true, depthWrite: false });
  breath.onBeforeCompile = (p) => {
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = position.xy * 2.;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vC;')
      // The tint carries the strength in its brightness against the fixed colour of breath.
      .replace('#include <color_fragment>', 'float cd = 1. - smoothstep(0., 1., length(vC)); diffuseColor = vec4(vec3(.92, .93, .95) * mix(.35, 1., vColor.g), vColor.r * cd * cd);');
  };
  props.add('steam', new PlaneGeometry(1, 1), breath, 90, { tint: true, shadow: false, receive: false, order: 3 });
  // The dark, soft touch between a thing and the cloth.
  const contact = new MeshBasicMaterial({ color: '#0a0c14', transparent: true, depthWrite: false });
  contact.onBeforeCompile = (p) => {
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = position.xz * 2.;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vC;')
      .replace('#include <color_fragment>', 'float cd = length(vC); diffuseColor.a = .74 * pow(1. - smoothstep(.25, 1., cd), 1.5);');
  };
  props.add('contact', new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), contact, 80, { shadow: false, receive: false, order: 1 });
  return props;
}

/** Which way each kind looks when it is at ease. Models face +x. */
const FACING: Record<PieceSymbol, Record<Side, number>> = {
  p: { w: 0, b: 0 }, n: { w: 0.22, b: Math.PI + 0.42 }, b: { w: -0.75, b: Math.PI + 0.8 }, r: { w: 0, b: 0 }, q: { w: 0.3, b: Math.PI + 0.3 }, k: { w: 0, b: 0 },
};
/** Drawn size: as large as a square allows. */
export const SIZE: Record<PieceSymbol, number> = { p: 1.24, n: 1.14, b: 1.14, r: 1.1, q: 1.12, k: 1.12 };
/** Radius of the foot, for the contact shadow, and height. */
export const FOOT: Record<PieceSymbol, number> = { p: 0.25, n: 0.33, b: 0.28, r: 0.45, q: 0.29, k: 0.33 };
export const TALL: Record<PieceSymbol, number> = { p: 0.85, n: 1.1, b: 1.3, r: 0.95, q: 1.2, k: 1.65 };

/** Where the jam goes: distance from the axis and height. */
const MEDAL: Record<PieceSymbol, [number, number]> = { p: [0.235, 0.27], n: [0.2, 0.5], b: [0.2, 0.62], r: [0.33, 0.4], q: [0.31, 0.4], k: [0.21, 0.62] };

export class Actor {
  readonly id: string;
  readonly side: Side;
  type: PieceSymbol;
  square: Square;
  /** Where it stands. */
  readonly root = new Object3D();
  /** Reactions to others. */
  readonly lean = new Object3D();
  /** Its own acting: tilt and squash. */
  readonly body = new Object3D();
  /** Turning on the spot. */
  readonly spin = new Object3D();
  parts: Record<string, Object3D & { key?: string }> = {};
  visible = true;
  /** 0..1, how hot the wires are (toaster only). */
  heat = 0;
  /** A dab of jam, for services rendered: three captures. */
  medal = 0;
  private readonly look: number;

  constructor(p: PieceState) {
    this.id = p.id;
    this.side = p.color;
    this.type = p.type;
    this.square = p.square;
    this.look = (rng(p.id)() - 0.5) * 0.24;
    this.root.add(this.lean.add(this.body.add(this.spin)));
    this.dress(p.type);
    this.rest(p.square);
  }

  dress(type: PieceSymbol) {
    this.type = type;
    for (const o of Object.values(this.parts)) o.removeFromParent();
    this.parts = {};
    const part = (name: string, shape = name) => {
      const o: Object3D & { key?: string } = new Object3D();
      o.key = `${type}${this.side}:${shape}`;
      this.spin.add((this.parts[name] = o));
    };
    if (type === 'p') { part('cup'); part('egg'); }
    if (type === 'n') part('body');
    if (type === 'b') { part('body'); part('cap'); }
    if (type === 'r') { part('body'); part('s1', 'slice'); part('s2', 'slice'); part('knob'); }
    if (type === 'q') { part('body'); part('lid'); }
    if (type === 'k') { part('body'); part('crank'); }
  }

  /** The board is seen from the other side: shakers turn, so that their slot stays visible. */
  static flipped = false;
  get facing() { return FACING[this.type][this.side] + this.look + (this.type === 'b' && Actor.flipped ? Math.PI : 0); }

  /** Standing at ease on a square: every scene must end exactly here. */
  rest(square: Square = this.square) {
    this.square = square;
    this.visible = true;
    this.heat = 0;
    this.root.position.copy(at(square));
    for (const o of [this.root, this.lean, this.body, this.spin]) {
      if (o !== this.root) o.position.set(0, 0, 0);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(1);
    }
    this.spin.rotation.y = this.facing;
    this.restParts();
  }
  restParts() {
    this.spin.scale.setScalar(SIZE[this.type]);
    for (const [name, o] of Object.entries(this.parts)) {
      o.visible = true;
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(1);
      o.position.set(0, 0, 0);
      if (name === 'egg') { o.position.y = PIVOT.egg; o.key = `p${this.side}:egg`; }
      if (name === 'lid') o.position.y = PIVOT.lid;
      if (name === 'crank') { o.position.y = PIVOT.crank; o.rotation.y = this.look; }
      if (name === 's1') o.position.set(-PIVOT.slotX, PIVOT.slice, 0);
      if (name === 's2') o.position.set(PIVOT.slotX, PIVOT.slice - 0.02, 0);
      if (name === 'knob') o.position.set(0.43, 0.46, 0);
    }
  }

  private static readonly m = new Matrix4();
  private static readonly v = new Vector3();
  draw(props: Props) {
    if (!this.visible) return;
    this.root.updateMatrixWorld(true);
    for (const o of Object.values(this.parts)) if (o.visible) props.draw(o.key!, o.matrixWorld);
    const { m, v } = Actor;
    if (this.medal > 0) {
      const [r, y] = MEDAL[this.type];
      for (const z of [-1, 1]) {
        m.makeScale(0.082 * this.medal, 0.074 * this.medal, 0.034 * this.medal).setPosition(0, y, z * r);
        props.draw('drop', m.premultiply(this.body.matrixWorld), JAM);
      }
    }
    v.setFromMatrixPosition(this.body.matrixWorld);
    const size = FOOT[this.type] * 2.9 * Math.max(0.55, 1 - v.y * 0.5);
    if (v.y < 1.1) {
      m.makeScale(size * (this.type === 'r' ? 1.05 : 1), 1, size * (this.type === 'r' ? 0.82 : 1)).setPosition(v.x, 0.012, v.z);
      props.draw('contact', m);
    }
  }
}

const axis = new Vector3();
/** Tips a node so that its top moves towards (dx, dz). */
export function tip(o: Object3D, dx: number, dz: number, angle: number) {
  const l = Math.hypot(dx, dz) || 1;
  o.quaternion.setFromAxisAngle(axis.set(dz / l, 0, -dx / l), angle);
}
/** Squash and stretch that keeps the volume. China and iron give very little: the eye should feel it, not see it. */
export const squash = (o: Object3D, y: number) => { const k = 1 + (y - 1) * 0.45; o.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k)); };
