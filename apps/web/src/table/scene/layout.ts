/**
 * Where everything lies, in CSS pixels. Words and objects share this one plan: the words are placed before the
 * 3D scene has loaded, and the scene then puts its objects under them, so nothing ever jumps.
 */
import { TABLE_WORLDS } from '../../worlds/blurbs';

/** A world that has an object here. */
export type TableWorld = (typeof TABLE_WORLDS)[number];

export type Thing = TableWorld | 'story';
export type Point = { x: number; y: number };
export type Box = Point & { w: number; h: number };
export type Plan = {
  w: number;
  h: number;
  tall: boolean;
  /** Pixels per table unit (about 10 cm) in the middle of the picture. */
  s: number;
  /** Camera angle in degrees above the table. */
  pitch: number;
  title: Point & { size: number };
  /** The line under the title: what to do here, until somebody has played. */
  tag: Point & { size: number };
  /** More than three worlds: rows of equal places, names below, no brush and seal. */
  many: boolean;
  /** Size of the names, before the reader's own text size. */
  name: number;
  /** Where each object stands on the table. */
  spot: Record<Thing, Point>;
  /** What answers a touch, around the object. */
  hit: Record<Thing, Box>;
  words: Record<Thing, Point & { w: number; right?: boolean }>;
  chain: Point;
  /** Near corner of the chessboard; king and pawn stand on it. */
  board: Point & { turn: number };
  /** What the last finished game left. */
  last: Point & { turn: number };
  /** Free wood: here the brush writes and the seal signs. */
  free: Point;
  stone: Point;
  seal: Point;
  ring: Point;
  knot: Point;
  /** The front edge of the table, and the middle of the drawer. */
  edge: number;
  drawer: number;
};

/** How far the hand may miss: the room an object takes on the screen around its spot, in table units. */
type Size = { left: number; up: number; right: number; down: number };
/** One line for every object on the table; its model and manners are in `objects/`. */
const SIZE: Record<Thing, Size> = {
  breakfast: { left: 0.65, up: 1.5, right: 0.65, down: 0.48 },
  paper: { left: 0.85, up: 1.15, right: 0.8, down: 1.1 },
  ink: { left: 1.5, up: 0.6, right: 1.5, down: 0.8 },
  story: { left: 0.5, up: 0.38, right: 0.48, down: 0.42 },
};
const each = <T>(ids: readonly Thing[], f: (id: Thing, i: number) => T) => Object.fromEntries(ids.map((id, i) => [id, f(id, i)])) as Record<Thing, T>;

/** A number that is another one on every visit: who wakes first, what the drawer holds, where the moth sits down. */
export const TODAY = Math.floor(Math.random() * 60);

/**
 * Three worlds lie where a set designer put them; four to six share the table in rows. For a seventh, do not make them
 * smaller: give the table a second stretch beside this one (plan with ids 7 to 12, camera and words shifted by its width).
 */
export function planFor(w: number, h: number, ids: readonly TableWorld[] = TABLE_WORLDS): Plan {
  const tall = w / h < 1, many = ids.length > 3, all: Thing[] = [...ids, 'story'];
  const at = (x: number, y: number): Point => (tall ? { x: (x / 390) * w, y: (y / 844) * h } : { x: (x / 1280) * w, y: (y / 800) * h });
  const size = tall ? Math.min(w * 0.13, h * 0.068) : Math.min(w * 0.076, h * 0.13);
  const title = { ...at(...(tall ? [24, 28] : [64, 44]) as [number, number]), size };
  const tag = { x: at(tall ? 22 : 52, 0).x, y: title.y + size * 1.04, size: tall ? Math.max(16.5, size * 0.37) : Math.max(16, size * 0.29) };
  const common = { w, h, tall, many, title, tag, drawer: w * 0.5 };
  const reach = (spot: Record<Thing, Point>, s: number) => each(all, (id) => { const p = spot[id], b = SIZE[id]; return { x: p.x - b.left * s, y: p.y - b.up * s, w: (b.left + b.right) * s, h: (b.up + b.down) * s }; });
  if (many) return rows();
  if (tall) {
    const s = Math.min(w / 4.24, h / 9.17), spot = { breakfast: at(92, 276), paper: at(272, 462), ink: at(160, 616), story: at(334, 712) };
    return {
      ...common, s, pitch: 57, spot, name: Math.min(28, Math.max(20, s * 0.25)), hit: reach(spot, s),
      words: {
        breakfast: { ...at(166, 138), w: w * 0.54 }, paper: { ...at(24, 384), w: w * 0.4 },
        ink: { ...at(24, 680), w: w * 0.55 }, story: { x: w - 20, y: spot.story.y + s * 0.24, w: w * 0.38, right: true },
      },
      chain: at(358, 62), board: { ...at(274, 302), turn: -0.86 }, last: { ...at(190, 330), turn: 1.25 }, free: at(74, 556),
      stone: at(340, 584), seal: at(350, 642), ring: at(212, 274), knot: at(48, 536), edge: (762 / 844) * h,
    };
  }
  const s = Math.min(w / 9.7, h / 6.06), spot = { breakfast: at(238, 446), paper: at(604, 426), ink: at(988, 462), story: at(806, 166) };
  // On a low, wide window the names keep their size while the table shrinks: they need their own width.
  const wide = (part: number, least: number) => Math.max(w * part, least);
  return {
    ...common, s, pitch: 49, spot, name: Math.min(42, Math.max(20, s * 0.2)), hit: reach(spot, s),
    words: {
      breakfast: { ...at(126, 514), w: wide(0.21, 210) }, paper: { ...at(500, 572), w: wide(0.23, 210) },
      ink: { ...at(868, 572), w: wide(0.235, 262) }, story: { ...at(872, 134), w: wide(0.13, 124) },
    },
    chain: at(716, 72), board: { ...at(1062, 244), turn: 0.14 }, last: { ...at(952, 284), turn: 0.95 }, free: at(1172, 640),
    stone: at(1200, 322), seal: at(1078, 318), ring: at(382, 276), knot: at(300, 664), edge: (694 / 800) * h,
  };

  function rows(): Plan {
    const top = (tall ? 196 / 844 : 168 / 800) * h, edge = (tall ? 768 / 844 : 694 / 800) * h, spot = {} as Record<Thing, Point>, words = {} as Plan['words'];
    // On a phone the spool is one more place in two columns; on a wide table it keeps its corner.
    const list: Thing[] = tall ? all : [...ids], count = tall ? Math.ceil(list.length / 2) : ids.length > 4 ? 2 : 1;
    const deep = (edge - top) / count, per = Math.ceil(list.length / count);
    const s = tall ? Math.min(w / 6.3, deep / 2.75) : Math.min(w / (per * 2.35 + 1.4), deep / (count > 1 ? 2.45 : 3.1), h / 6.4), name = Math.min(34, Math.max(tall ? 17 : 19, s * 0.21));
    for (let r = 0; r < count; r++) {
      const row = list.slice(r * per, r * per + per), used = row.reduce((a, id) => a + SIZE[id].left + SIZE[id].right, 0) * s, gap = (w - used) / (row.length + 1);
      let x = gap;
      for (const id of row) {
        const b = SIZE[id], y = top + deep * r + (deep - name * 1.5) * (count > 1 || tall ? 0.56 : 0.5) + (count > 1 || tall ? 0 : 0.1 * s);
        spot[id] = { x: x + b.left * s, y };
        const wide = (b.left + b.right) * s + gap * 0.8, right = tall && x > w / 2;
        words[id] = { x: right ? w - 14 : Math.max(14, x), y: y + b.down * s * 0.94, w: Math.max(wide, tall ? w * 0.42 : 150), ...(right && { right }) };
        x += (b.left + b.right) * s + gap;
      }
    }
    if (!tall) { spot.story = at(806, 128); words.story = { ...at(866, 100), w: Math.max(w * 0.13, 124) }; }
    const off: Point = { x: w * 2, y: h * 0.5 };
    return {
      ...common, s, pitch: tall ? 57 : 49, spot, words, name, hit: reach(spot, s),
      chain: at(...(tall ? [358, 62] : [716, 72]) as [number, number]), board: tall ? { ...at(296, 158), turn: -0.5 } : { ...at(1100, 190), turn: 0.14 },
      last: { ...(tall ? at(230, 176) : at(1010, 226)), turn: 0.95 }, free: off, stone: off, seal: off, ring: at(...(tall ? [40, 190] : [560, 230]) as [number, number]), knot: at(...(tall ? [195, 600] : [300, 664]) as [number, number]), edge,
    };
  }
}
