/** A puppet: a card figure on a hinge, its limbs on paper fasteners, and the hands-on values that pose it. */
import type { Color, PieceState, PieceSymbol } from '@chess/core';
import { Matrix4, Vector3 } from 'three';
import { clamp } from '../kit/timeline';
import type { Deck, Slip } from './cards';
import type { Limb, Role } from './cast';

const RAD = Math.PI / 180;
/** Figures stand near the front edge of their square, so the leaning card covers its middle. */
export const FOOT = 0.31;
const tmp = new Matrix4();
const SIZE = new Vector3();
const tmp2 = new Matrix4();

/** Where a rosette is pinned on. */
const PIN: Record<PieceSymbol, [number, number, number]> = {
  p: [-0.13, 0.24, 0.12], n: [-0.14, 0.6, 0.12], b: [-0.12, 0.52, 0.13], r: [-0.2, 0.68, 0.42], q: [-0.14, 0.62, 0.13], k: [-0.2, 0.56, 0.13],
};
export type LimbName = Limb['name'];
export class Figure {
  /** `back`: the calm face for when the figure looks to the left. */
  readonly slips: { limb: Limb; slip: Slip; back?: boolean }[];
  readonly shadow: Slip;
  /** Where its square is, in the reader's space. */
  homeX = 0;
  homeZ = 0;
  x = 0;
  z = 0;
  lift = 0;
  /** Degrees. lean: extra tilt backwards; turn: round its own long axis; yaw: round the vertical; roll: in the card's plane. */
  lean = 0;
  turn = 0;
  yaw = 0;
  roll = 0;
  /** 1 standing, 0 folded flat on the page. */
  rise = 1;
  bend = 0;
  curl = 0;
  shade = 1;
  pleat = 0;
  /** Folded along its two creases, in degrees; positive folds the upper part towards the reader. */
  foldA = 0;
  foldB = 0;
  crush = 0;
  /** This one was folded inside a pawn for most of its life. */
  creased = 0;
  fade = 0;
  /** Paper rosettes pinned on by the stagehand: one at the third capture, another at the fifth. */
  private pins: Slip[] = [];
  /** Point of the card that x, z, lift and the rotations refer to; the foot unless it was torn off. */
  pivotX = 0;
  pivotY = 0;
  joints: Partial<Record<LimbName, number>> = {};
  /** 0..180: the head turned over to its frightened side. */
  head = 0;
  grounded = true;
  /** Out of sight without leaving the company. */
  hide = false;
  busy = false;
  readonly root = new Matrix4();

  constructor(readonly deck: Deck, prints: Deck, readonly role: Role, public piece: PieceState) {
    const own = (card: string) => deck.deal(card.replace('pHead0', `pHead${'abcdefgh'.indexOf(piece.id[2]!) % 4}`));
    this.slips = role.limbs.flatMap((limb) => (limb.name === 'head' ? [{ limb, slip: own(limb.card), back: false }, { limb, slip: own(`${limb.card}~`), back: true }] : [{ limb, slip: own(limb.card) }]));
    this.shadow = prints.deal('shade');
  }
  get type(): PieceSymbol { return this.piece.type; }
  get color(): Color { return this.piece.color; }

  /** Back to how it stands when nothing happens. */
  rest() {
    this.x = this.homeX;
    this.z = this.homeZ;
    this.lift = this.lean = this.turn = this.yaw = this.roll = this.bend = this.curl = this.head = this.pivotX = this.pivotY = 0;
    this.pleat = this.foldA = this.foldB = this.crush = this.fade = 0;
    this.rise = this.shade = 1;
    this.joints = {};
    this.grounded = true;
    this.busy = this.hide = false;
  }
  decorate(count: number) {
    while (this.pins.length > count) this.pins.pop()!.remove();
    while (this.pins.length < count) this.pins.push(this.deck.deal('rosette'));
  }
  get rosettes() { return this.pins.length; }
  tear(lo: number, hi: number, angle: number, seed: number) {
    for (const { slip } of this.slips) Object.assign(slip, { lo, hi, angle, seed });
  }
  /** Moves the reference point up the card without moving the card. */
  hold(x: number, y: number) {
    const lean = (this.role.lean + this.lean) * RAD;
    this.x += x * this.role.size;
    this.pivotX = x;
    const { size } = this.role;
    this.lift += y * size * Math.cos(lean);
    this.z -= y * size * Math.sin(lean);
    this.pivotY = y;
  }

  update(page: { left: Matrix4; right: Matrix4 }) {
    const { root, role } = this;
    const side = this.x < 0 ? page.left : page.right;
    const roll = this.roll * RAD;
    // Rocking on a corner lifts the middle; the horse stands on a rocker and needs no help.
    const corner = this.pivotY || this.type === 'n' ? 0 : role.half * 0.92 * Math.abs(Math.sin(roll));
    root.makeTranslation(this.x, this.lift + corner + 0.02, this.z + (this.type === 'r' ? 0.02 : FOOT));
    if (this.type === 'r') {
      // The tower folds like a box: walls and floor stay parallel while it sinks backwards.
      const fold = (1 - this.rise) * 88 * RAD;
      root.multiply(tmp.makeRotationY((role.yaw + this.yaw) * RAD)).multiply(tmp.makeRotationX(-(role.lean + this.lean) * RAD * clamp(this.rise)));
      tmp.set(1, 0, 0, 0, 0, Math.cos(fold), 0, 0, 0, -Math.sin(fold), 1, 0, 0, 0, 0, 1);
      root.multiply(tmp);
    } else {
      const lean = 87.4 + (role.lean - 87.4) * this.rise + this.lean;
      root.multiply(tmp.makeRotationY((role.yaw + this.yaw) * RAD)).multiply(tmp.makeRotationX(-lean * RAD));
    }
    root.multiply(tmp.makeRotationY(this.turn * RAD)).multiply(tmp.makeRotationZ(roll));
    if (this.pivotY || this.pivotX) root.multiply(tmp.makeTranslation(-this.pivotX * role.size, -this.pivotY * role.size, 0));
    root.scale(SIZE.setScalar(role.size));
    root.premultiply(side);

    const away = Math.cos(this.turn * RAD) < 0;
    for (const { limb, slip, back } of this.slips) {
      slip.on = !this.hide && (back === undefined || back === away);
      const [px, py] = limb.pivot;
      const angle = (this.joints[limb.name] ?? 0) * RAD;
      if (this.type === 'r' && limb.name !== 'body') {
        // Boots walk on the page, whatever the tower does above them.
        const step = Math.max(0, Math.sin(angle));
        slip.m.copy(root).multiply(tmp.makeTranslation(px, 0.005 + step * 0.16, limb.z + 0.12 + step * 0.05)).multiply(tmp2.makeRotationZ(-step * 0.5));
      } else {
        slip.m.copy(root);
        const body = (this.joints.body ?? 0) * RAD;
        if (body && limb.on) slip.m.multiply(tmp.makeRotationZ(body));
        slip.m.multiply(tmp.makeTranslation(px, py, limb.z)).multiply(tmp.makeRotationZ(angle));
        if (limb.name === 'head' && this.head) slip.m.multiply(tmp.makeRotationY(this.head * RAD));
        slip.m.multiply(tmp.makeTranslation(-px, -py, 0));
      }
      slip.bend = this.bend;
      slip.curl = limb.name === 'body' || limb.name === 'skirt' ? this.curl : 0;
      slip.shade = this.shade;
      slip.pleat = this.pleat;
      slip.foldA = this.foldA * RAD;
      slip.foldB = this.foldB * RAD;
      slip.layer = limb.z;
      slip.crush = this.crush;
      slip.creased = this.creased;
      slip.fade = this.fade;
    }
    this.pins.forEach((pin, i) => {
      const [x, y, z] = PIN[this.type];
      pin.m.copy(root).multiply(tmp.makeTranslation(x + i * 0.07, y - i * 0.17, z + i * 0.02)).multiply(tmp.makeRotationZ(-0.12 + i * 0.3));
      pin.shade = this.shade;
      pin.on = !this.hide && !this.crush && !this.pleat && !this.foldA && !this.foldB;
    });
    this.shadow.on = !this.hide && this.grounded && this.rise > 0.5;
    this.shadow.shade = clamp(1 - this.lift * 2.2) * clamp(this.rise * 2 - 1);
    const w = role.half * 2.5;
    this.shadow.m.makeRotationX(-Math.PI / 2).scale(SIZE.set(w, 1, 1)).setPosition(this.x, 0.03, this.z + (this.type === 'r' ? 0.2 : FOOT - 0.02)).premultiply(side);
  }

  /** Where a ray from the reader's eye meets the standing card, in the figure's own units. */
  hit(origin: Vector3, direction: Vector3): boolean {
    const inverse = tmp.copy(this.root).invert();
    const o = origin.clone().applyMatrix4(inverse);
    const d = direction.clone().transformDirection(inverse);
    if (Math.abs(d.z) < 1e-4) return false;
    const u = -o.z / d.z;
    const y = o.y + d.y * u;
    return u > 0 && Math.abs(o.x + d.x * u) < this.role.half + 0.04 && y > 0 && y < this.role.height;
  }
  remove() {
    for (const { slip } of this.slips) slip.remove();
    this.pins.forEach((p) => p.remove());
    this.shadow.remove();
  }
}
