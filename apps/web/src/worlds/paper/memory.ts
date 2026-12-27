/**
 * What stays. Three places: the square (a pencil or paper mark for each kind of capture, tape at the second,
 * worn through at the third), the table beside the book (the fallen, put to bed in rows), and the margin
 * (one pencilled remark for each great event). All of it is worked out from the beats, never from a scene.
 */
import type { Beat, Color, PieceSymbol, Square } from '@chess/core';
import { Matrix4, Vector3 } from 'three';
import { rng } from '../kit/timeline';
import type { Bed, Spot } from './acting';
import { ANKLE, manner, rip, tuckIn } from './captures';
import type { Deck, Slip } from './cards';
import type { Role } from './cast';
import { Figure } from './figure';
import { Thing, type Manner, type Note } from './props';
import { TABLE } from './set';

export const flat = (x: number, y: number, z: number, turn = 0) =>
  new Matrix4().makeTranslation(x, y, z).multiply(new Matrix4().makeRotationY(turn)).multiply(new Matrix4().makeRotationX(-Math.PI / 2));

export function noteFor(b: Beat): Note | null {
  const f = b.facts;
  if (b.promotion) return 'grown';
  if (f.includes('firstBlood')) return 'first';
  if (f.includes('kingAlone')) return 'alone';
  if (f.includes('firstQueenFall')) return 'queen';
  if (f.includes('doubleCheck')) return 'both';
  if (b.capture?.enPassant) return 'passing';
  if (f.includes('veteran')) return 'veteran';
  if (f.includes('giantFalls')) return 'giant';
  if (f.includes('siege')) return 'again';
  if (f.includes('kingWalks')) return 'walks';
  if (b.castle) return 'castle';
  if (f.includes('longHush')) return 'hush';
  return null;
}
/** Free places between the trees of the two margins. */
const PLACES = [[5.12, -2.46], [-5.14, -0.7], [5.12, 1.62], [-5.12, 1.38], [5.12, -0.46], [-5.14, -2.72], [5.12, 3.66], [-5.12, 3.5], [5.12, 4.3], [-5.12, 4.2], [5.12, 5.0], [-5.12, 4.95]] as const;

type Kept = { key: string; slips: Slip[]; figures: Figure[]; things: Thing[] };
export type Home = { deck: Deck; prints: Deck; cast: Record<Color, Record<PieceSymbol, Role>>; flipped(): boolean; spot(s: Square): Spot };

export class Memory {
  private kept = new Map<string, Kept>();
  constructor(private readonly home: Home) {}

  figures() { return [...this.kept.values()].flatMap((k) => k.figures); }
  things() { return [...this.kept.values()].flatMap((k) => k.things); }
  /** Marks on the squares only exist on an open page. */
  visible(open: boolean, narrow = false) {
    for (const [place, k] of this.kept) if (place[0] !== 'b') {
      // On a phone the margin is cut off by the edge of the screen: half a remark is worse than none.
      for (const x of k.slips) x.on = open && !(narrow && place[0] === 'n');
      for (const x of k.things) x.on = open;
      for (const x of k.figures) x.hide = !open;
    }
  }
  clear() {
    for (const k of this.kept.values()) this.drop(k);
    this.kept.clear();
  }
  /** Everybody who lies beside the book, and where. */
  beds(): (Figure | Thing)[] { return [...this.kept].filter(([place]) => place[0] === 'b').map(([, k]) => k.figures[0] ?? k.things[0]!); }
  private drop(k: Kept) {
    k.slips.forEach((s) => s.remove());
    k.figures.forEach((f) => f.remove());
    k.things.forEach((t) => t.remove());
  }
  private keep(place: string, key: string, make: (k: Kept) => void) {
    const old = this.kept.get(place);
    if (old?.key === key) return;
    if (old) this.drop(old);
    const k: Kept = { key, slips: [], figures: [], things: [] };
    this.kept.set(place, k);
    make(k);
  }
  private prune(prefix: string, wanted: Set<string>) {
    for (const [place, k] of this.kept) if (place.startsWith(prefix) && !wanted.has(place)) {
      this.drop(k);
      this.kept.delete(place);
    }
  }

  /** The squares: while a scene still runs this already changes the page. */
  squares(past: readonly Beat[]) {
    const wanted = new Set<string>();
    const by = new Map<Square, Beat[]>();
    for (const b of past) if (b.capture) by.set(b.capture.square, [...(by.get(b.capture.square) ?? []), b]);
    for (const [square, beats] of by) {
      wanted.add(`s${square}`);
      const last = beats.at(-1)!;
      const how = manner(last, past);
      this.keep(`s${square}`, `${last.ply}${beats.length}${how}`, (k) => this.mark(k, square, beats, how));
    }
    this.prune('s', wanted);
  }
  private mark(k: Kept, square: Square, beats: Beat[], how: Manner) {
    const { deck, prints } = this.home;
    const { x, z } = this.home.spot(square);
    const b = beats.at(-1)!;
    const victim = b.victim!;
    const role = this.home.cast[victim.color][b.capture!.type];
    const r = rng(`${b.ply}${victim.id}mark`);
    const print = (name: string, y: number, turn = 0, dx = 0, dz = 0) => {
      const s = prints.deal(name);
      s.m.copy(flat(x + dx, y, z + dz, turn));
      k.slips.push(s);
    };
    if (beats.length >= 3) {
      print('siege', 0.021, (Math.floor(r() * 4) * Math.PI) / 2);
      for (let i = 0; i < Math.min(8, beats.length); i++) print('notch', 0.023, i % 5 === 4 ? 1.1 : 0, -0.3 + (i % 5) * (i % 5 === 4 ? 0.04 : 0.075) + (i > 4 ? 0.4 : 0), 0.4);
      return;
    }
    const turn = how === 'post' || how === 'tab' || how === 'snip' || how === 'press' ? 0 : (r() - 0.5) * 0.5;
    print(`mark-${how}`, 0.021, turn);
    if (beats.length === 2) print('taped', 0.023);
    else if (b.facts.includes('firstBlood')) print('tape', 0.023, 0.2);
    if (how === 'tear') {
      // One strip of the coat, printed as it was, a hand wide.
      const card = b.capture!.type === 'r' ? `${victim.color}rFace` : role.limbs.find((l) => l.name === (b.capture!.type === 'q' ? 'skirt' : 'body'))!.card;
      const scrap = deck.deal(card);
      const at = role.height * (b.capture!.type === 'p' || b.capture!.type === 'q' ? 0.24 : 0.42);
      const side = r() < 0.5 ? -1 : 1;
      Object.assign(scrap, { lo: at - 0.17, hi: at + 0.19, angle: Math.PI / 2 + (r() - 0.5) * 0.4, seed: r() * 40, curl: 0.16 });
      scrap.m.copy(flat(x + side * 0.16, 0.036, z + 0.23, side * 0.3 + (r() - 0.5) * 0.4)).multiply(new Matrix4().makeTranslation(0, -at, 0)).scale(new Vector3(0.92, 0.92, 1));
      k.slips.push(scrap);
    }
    if (how === 'slip') {
      const paper = new Thing(deck, 'erratum', { x, y: 0.07, z: z - 0.02, tilt: 90, roll: 3, size: 0.88 });
      k.things.push(paper);
      // He was corrected in a hurry: the feet still show.
      k.figures.push(this.feet(b, role, { x, z: z + 0.06, lean: 87.4 - role.lean, lift: 0.02 }));
    }
    if (how === 'snip') k.figures.push(this.feet(b, role, { x, z: z + 0.02, lean: 0, lift: 0 }));
  }
  /** What is left below the scissors: one pair of shoes, or a rocker. */
  private feet(b: Beat, role: Role, at: { x: number; z: number; lean: number; lift: number }) {
    const f = new Figure(this.home.deck, this.home.prints, role, { id: b.capture!.id, color: b.victim!.color, type: b.capture!.type, square: b.to });
    f.rest();
    Object.assign(f, at);
    f.grounded = at.lean === 0;
    f.tear(-99, at.lean ? ANKLE + 0.06 : ANKLE, Math.PI / 2, -1);
    if (b.capture!.type === 'r' && at.lean) Object.assign(f, { lean: 0, rise: 0.02 });
    return f;
  }

  /** Morning's fallen lie to the left of White's chair, Evening's to the right, in the order they came. */
  bed(beat: Beat, past: readonly Beat[]): Bed {
    const color = beat.victim!.color;
    const i = past.filter((b) => b.capture && b.ply < beat.ply && b.victim!.color === color).length;
    const r = rng(`${beat.ply}${beat.victim!.id}bed`);
    const side = (color === 'w') !== this.home.flipped() ? -1 : 1;
    const col = i % 2;
    return { side, x: side * (7.15 + col * 1.25), z: -3.5 + (i >> 1) * 1.3 + col * 0.5, yaw: (r() - 0.5) * 24, lift: TABLE + 0.03 + i * 0.012 };
  }
  all(past: readonly Beat[]) {
    this.squares(past);
    const wanted = new Set<string>();
    const { deck, prints, cast } = this.home;
    for (const b of past) {
      if (!b.capture) continue;
      const how = manner(b, past);
      if (how === 'box' || how === 'slip') continue;
      const place = `b${b.ply}`;
      wanted.add(place);
      this.keep(place, `${b.capture.id}${how}`, (k) => {
        const color = b.victim!.color;
        const { type, id } = b.capture!;
        const g = this.bed(b, past);
        if (how === 'dart' || how === 'boat') {
          k.things.push(new Thing(deck, `${color}${how === 'dart' ? 'Dart' : 'Boat'}`, how === 'dart'
            ? { x: g.x, y: g.lift + 0.05, z: g.z, tilt: 90, turn: g.yaw + g.side * -40, size: 0.86 }
            : { x: g.x, y: g.lift, z: g.z, turn: g.yaw, size: 0.95 }));
          return;
        }
        const f = new Figure(deck, prints, cast[color][type], { id, color, type, square: b.to });
        tuckIn(f, g);
        if (how === 'tear') {
          const line = rip(b, f.role.height);
          f.tear(line.at, 99, line.angle, line.seed);
          f.z += 0.3;
        }
        if (how === 'press') f.pleat = 0.8;
        if (how === 'snip') f.tear(ANKLE, 99, Math.PI / 2, -1);
        if (how === 'ball') Object.assign(f, { crush: 1, lift: g.lift + 0.02, lean: -f.role.lean, z: g.z - 0.3, roll: g.side * 70, rise: 1 });
        k.figures.push(f);
      });
    }
    this.prune('b', wanted);
    this.notes(past);
  }
  private notes(past: readonly Beat[]) {
    const wanted = new Set<string>();
    const used = new Set<Note>();
    for (const b of past) {
      const note = noteFor(b);
      if (!note || used.has(note) || used.size >= PLACES.length) continue;
      const [x, z] = PLACES[used.size]!;
      used.add(note);
      wanted.add(`n${b.ply}`);
      this.keep(`n${b.ply}`, note, (k) => {
        const s = this.home.prints.deal(`note-${note}`);
        s.m.copy(flat(x, 0.02, z, (rng(note)() - 0.5) * 0.2));
        k.slips.push(s);
      });
    }
    this.prune('n', wanted);
  }
}
