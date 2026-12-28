/** Who stands on the board, and how all plastic is drawn: standing pieces as one mesh each, anything in motion brick by brick. */
import {
  Color as Tint, DynamicDrawUsage, Euler, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry, type Scene,
} from 'three';
import type { Color, PieceState, PieceSymbol, Square } from '@chess/core';
import { at } from '../kit/stage3d';
import { BUILD, TONES, type Part } from './parts';
import { brick, nameOf, seat, whole } from './shapes';

/** The top of the board's plates; pieces stand between its knobs. */
export const TOP = 0;
export const paint = (hex: string) => new Tint(hex);
const PAINT = { w: TONES.w.map(paint), b: TONES.b.map(paint) };
export const toneOf = (color: Color, part: Part) => PAINT[color][part.tone]!;

/** One brick on its own, where nobody's body holds it. */
export type Bit = { part: Part; color: Color; pos: Vector3; quat: Quaternion; scale: number; visible: boolean };

const TYPES: PieceSymbol[] = ['p', 'n', 'b', 'r', 'q', 'k'];
const m = new Matrix4(), base = new Matrix4(), local = new Matrix4(), one = new Vector3(1, 1, 1), v = new Vector3(), q0 = new Quaternion();

class Pool {
  mesh: InstancedMesh;
  used = 0;
  constructor(private readonly scene: Scene, readonly geo: BufferGeometry, private readonly mat: MeshStandardMaterial, private size: number, private readonly tinted: boolean) {
    this.mesh = this.make(size);
  }
  private make(size: number) {
    const o = new InstancedMesh(this.geo, this.mat, size);
    o.instanceMatrix.setUsage(DynamicDrawUsage);
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    if (this.tinted) o.setColorAt(0, PAINT.w[0]!);
    o.count = 0;
    o.visible = false;
    this.scene.add(o);
    return o;
  }
  add(matrix: Matrix4, tint?: Tint) {
    if (this.used === this.size) {
      const old = this.mesh;
      this.size *= 2;
      this.mesh = this.make(this.size);
      (this.mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array);
      if (this.tinted) { this.mesh.setColorAt(this.size - 1, tint!); (this.mesh.instanceColor!.array as Float32Array).set(old.instanceColor!.array); }
      this.scene.remove(old);
      old.dispose();
    }
    this.mesh.setMatrixAt(this.used, matrix);
    if (tint) this.mesh.setColorAt(this.used, tint);
    this.used++;
  }
  finish() {
    this.mesh.count = this.used;
    this.mesh.visible = this.used > 0;
    if (!this.used) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export class Plastic {
  readonly mat: MeshStandardMaterial;
  private readonly standing = new Map<string, Pool>();
  private readonly loose = new Map<string, Pool>();
  constructor(private readonly scene: Scene, private readonly fine: number) {
    this.mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0 });
    for (const t of TYPES) {
      const g = whole(t, fine), tone = g.getAttribute('tone'), dark = g.getAttribute('color');
      for (const c of ['w', 'b'] as const) {
        const o = g.clone(), col = o.getAttribute('color');
        for (let i = 0; i < tone.count; i++) {
          const p = PAINT[c][tone.getX(i)]!, d = dark.getX(i);
          col.setXYZ(i, p.r * d, p.g * d, p.b * d);
        }
        o.deleteAttribute('tone');
        this.standing.set(c + t, new Pool(scene, o, this.mat, t === 'p' ? 8 : 10, false));
      }
      g.dispose();
      for (const part of BUILD[t]) this.pool(part);
    }
  }
  private pool(part: Part) {
    const key = nameOf(part);
    let p = this.loose.get(key);
    if (!p) this.loose.set(key, (p = new Pool(this.scene, brick(part, this.fine), this.mat, 16, true)));
    return p;
  }
  begin() {
    for (const p of this.standing.values()) p.used = 0;
    for (const p of this.loose.values()) p.used = 0;
  }
  piece(color: Color, type: PieceSymbol, matrix: Matrix4) { this.standing.get(color + type)!.add(matrix); }
  part(part: Part, matrix: Matrix4, tint: Tint) { this.pool(part).add(matrix, tint); }
  bit(b: Bit) {
    if (b.visible && b.scale > 0.01) this.part(b.part, m.compose(b.pos, b.quat, v.setScalar(b.scale)), toneOf(b.color, b.part));
  }
  finish() {
    for (const p of this.standing.values()) p.finish();
    for (const p of this.loose.values()) p.finish();
  }
}

/** A brick of a piece, relative to its proper seat. */
type Joint = { p: Vector3; turn: number; roll: number; pitch: number; scale: number; on: boolean };
const face = (color: Color, type: PieceSymbol) => (type === 'n' ? (color === 'w' ? Math.PI * 1.14 : Math.PI * -0.14) : -Math.PI / 2);

export class Actor {
  readonly id: string;
  readonly color: Color;
  type: PieceSymbol;
  square: Square;
  readonly pos = new Vector3();
  yaw = 0;
  /** Leaning towards x and z, around the foot. */
  readonly lean = { x: 0, z: 0 };
  visible = true;
  joints: Joint[] = [];
  /** True while its bricks move against each other; then it is drawn brick by brick. */
  open = false;
  parts: Part[] = [];
  constructor(p: PieceState) {
    this.id = p.id; this.color = p.color; this.type = p.type; this.square = p.square;
    this.dress(p.type);
    this.rest();
  }
  static flipped = false;
  dress(type: PieceSymbol) {
    this.type = type;
    this.parts = BUILD[type];
    this.joints = this.parts.map(() => ({ p: new Vector3(), turn: 0, roll: 0, pitch: 0, scale: 1, on: true }));
  }
  /** Knights show their profile, white to the left and black to the right, and look a little towards the viewer. */
  get facing() { return face(this.color, this.type) + (Actor.flipped ? Math.PI : 0); }
  rest(square = this.square) {
    this.square = square;
    this.pos.copy(at(square, TOP));
    this.yaw = this.facing;
    this.lean.x = this.lean.z = 0;
    this.visible = true;
    this.close();
  }
  close() {
    this.open = false;
    for (const j of this.joints) { j.p.set(0, 0, 0); j.turn = j.roll = j.pitch = 0; j.scale = 1; j.on = true; }
  }
  frame(out: Matrix4) {
    q0.setFromEuler(euler.set(this.lean.z, 0, -this.lean.x)).multiply(qy.setFromAxisAngle(UP, this.yaw));
    return out.compose(this.pos, q0, one);
  }
  /** Where one of its bricks is now, in the room. */
  brickAt(i: number, out: Matrix4) {
    this.frame(base);
    const j = this.joints[i]!;
    out.compose(j.p, qj.setFromEuler(euler.set(j.roll, j.turn, j.pitch)), v.setScalar(j.scale));
    // Offsets are in the piece's own space; turning happens around its axis, so rings spin in place.
    return out.premultiply(base).multiply(seat(this.parts[i]!, local));
  }
  draw(plastic: Plastic) {
    if (!this.visible) return;
    if (!this.open) { plastic.piece(this.color, this.type, this.frame(m)); return; }
    for (let i = 0; i < this.parts.length; i++) {
      if (!this.joints[i]!.on || this.joints[i]!.scale < 0.01) continue;
      plastic.part(this.parts[i]!, this.brickAt(i, m), toneOf(this.color, this.parts[i]!));
    }
  }
}
const UP = new Vector3(0, 1, 0), euler = new Euler(), qy = new Quaternion(), qj = new Quaternion();
