/** The cast. Actors are empty skeletons; every visible part is drawn in one batch per kind (instancing). */
import {
  Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Vector3,
  type BufferGeometry, type Material, type Scene,
} from 'three';
import type { Color as Side, PieceState, PieceSymbol, Square } from '@chess/core';
import { at } from '../kit/stage3d';
import { rng } from '../kit/timeline';
import { PIVOT, type Models } from './models';
import type { Surfaces } from './surface';

const WHITE = new Color(1, 1, 1);

/** Draws any number of copies of each named shape. Filled again every frame. */
export class Props {
  private readonly pools = new Map<string, { mesh: InstancedMesh; n: number }>();
  constructor(private readonly scene: Scene) {}

  add(key: string, geometry: BufferGeometry, material: Material, capacity: number, opts: { shadow?: boolean; receive?: boolean; order?: number; tint?: boolean } = {}) {
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = opts.shadow ?? true;
    mesh.receiveShadow = opts.receive ?? true;
    mesh.renderOrder = opts.order ?? 0;
    mesh.count = 0;
    mesh.visible = false;
    if (opts.tint) for (let i = 0; i < capacity; i++) mesh.setColorAt(i, WHITE);
    this.pools.set(key, { mesh, n: 0 });
    this.scene.add(mesh);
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
      if (!p.n) continue;
      p.mesh.instanceMatrix.needsUpdate = true;
      if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
    }
  }
}

export function makeProps(scene: Scene, models: Models, s: Surfaces) {
  const props = new Props(scene);
  for (const [key, g] of Object.entries(models.house)) props.add(key, g, key[1] === 'w' ? s.china : s.iron, key[0] === 'p' ? 24 : 16);
  props.add('shard', models.shard, new MeshStandardMaterial({ roughness: 0.25 }), 200, { tint: true });
  const crumb = models.shard.clone().scale(1, 2.4, 1);
  props.add('crumb', crumb, new MeshStandardMaterial({ roughness: 0.9 }), 400, { tint: true });
  props.add('wet', models.puddle, new MeshStandardMaterial({ roughness: 0.09 }), 90, { tint: true, shadow: false });
  props.add('yolk', models.yolk, new MeshStandardMaterial({ roughness: 0.08, emissive: '#7a2c00', emissiveIntensity: 0.16 }), 40, { tint: true, shadow: false });
  props.add('film', models.puddle, new MeshStandardMaterial({ roughness: 0.06, transparent: true, opacity: 0.5, depthWrite: false }), 40, { tint: true, shadow: false, order: 2 });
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
const SIZE: Record<PieceSymbol, number> = { p: 1.24, n: 1.14, b: 1.14, r: 1.1, q: 1.12, k: 1.12 };
/** Radius of the foot, for the contact shadow, and height. */
export const FOOT: Record<PieceSymbol, number> = { p: 0.25, n: 0.33, b: 0.28, r: 0.45, q: 0.29, k: 0.33 };
export const TALL: Record<PieceSymbol, number> = { p: 0.85, n: 1.1, b: 1.3, r: 0.95, q: 1.2, k: 1.65 };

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
