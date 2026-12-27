/**
 * What a move looks and sounds like, as data. No DOM: a renderer (web now, mobile later)
 * turns the cues into motion. All times are milliseconds from the start of the move.
 */
import type { PieceSymbol, Square } from 'chess.js';
import { pieceValue, type First, type MoveEvent } from './events';

export type Spectacle = 'epic' | 'calm' | 'off';
export type Rng = () => number;
export type CaptureStyle = 'slash' | 'shatter' | 'shockwave';

/** Draws items in random order, refilling when empty, never the same item twice in a row. */
export class ShuffleBag<T> {
  private left: T[] = [];
  private last: T | undefined;
  constructor(
    private readonly items: readonly T[],
    private readonly rng: Rng = Math.random,
  ) {}

  /** `avoid` defaults to the previous draw; pass another value to share that memory between bags. */
  next(avoid: T | undefined = this.last): T {
    let choices = this.indices(avoid);
    if (!choices.length) {
      this.left.push(...this.items);
      choices = this.indices(avoid);
    }
    // Only possible when every item equals `avoid`.
    const index = choices.length ? choices[Math.floor(this.rng() * choices.length)]! : 0;
    const [item] = this.left.splice(index, 1);
    this.last = item;
    return item!;
  }

  private indices(avoid: T | undefined): number[] {
    const out: number[] = [];
    this.left.forEach((item, i) => item !== avoid && out.push(i));
    return out;
  }
}

export type BannerKey = First | MoveEvent['feats'][number] | 'check' | 'doubleCheck'
  | 'bigCapture' | 'upset' | 'promotion' | 'castle';

const BANNER_LINES: Record<BannerKey, readonly string[]> = {
  firstBlood: ['First blood', 'Steel meets steel', 'The battle is joined'],
  firstQueenFall: ['A queen has fallen', 'The first crown falls', 'A queen leaves the field'],
  lastStand: ['Last stand', 'King and footmen remain', 'The final guard'],
  underpromotion: ['A humble choice', 'Not every hero wears a crown', 'A different calling'],
  kingCaptures: ['The king strikes', 'The king takes the field', 'A royal blow'],
  pawnMate: ['A footman ends it', 'Felled by a pawn', 'The smallest blade'],
  knightMate: ['The knight ends it', 'A leap to victory', 'Hooves at the gate'],
  castleMate: ['The fortress strikes', 'Mate from behind the walls', 'Castle and conquer'],
  smotheredMate: ['Smothered!', 'No room to breathe', 'Walled in'],
  check: ['Check'],
  doubleCheck: ['Double check', 'Two blades at once', 'Twin strike'],
  bigCapture: ['A mighty one falls', 'A heavy loss', 'The line is broken', 'A great piece leaves the field', 'The ground shakes'],
  upset: ['The small strike the mighty', 'A bold exchange', 'No rank is safe', 'A giant is felled', 'Against the odds'],
  promotion: ['A new champion rises', 'Crowned on the far shore', 'The march is complete', 'Raised from the ranks', 'A new banner flies'],
  castle: ['Behind the walls', 'The gates close', 'The king takes shelter', 'Walls are raised', 'Safe in the keep'],
};

const bias: Record<PieceSymbol, CaptureStyle> = {
  p: 'slash', k: 'slash', r: 'shockwave', n: 'shockwave', b: 'shatter', q: 'shatter',
};
const STYLES: readonly CaptureStyle[] = ['slash', 'shatter', 'shockwave'];
/** The capture style used for the final strike, by mating piece. */
export const strikeStyle = (piece: PieceSymbol): CaptureStyle =>
  piece === 'r' ? 'shockwave' : piece === 'b' ? 'shatter' : 'slash';

const TRAVEL_MS: Record<PieceSymbol, number> = { p: 200, n: 260, b: 220, r: 230, q: 240, k: 260 };
export const ANTICIPATION_MS = 70;
export const HITSTOP_MS = 60;
export const SETTLE_MS = 150;

/** Keep one set for the whole session so a rematch does not replay the same sequence. */
export function createBags(rng: Rng = Math.random) {
  const travel = () => new ShuffleBag<0 | 1>([0, 1], rng);
  const style = (p: CaptureStyle) => new ShuffleBag<CaptureStyle>([p, ...STYLES], rng);
  const banners = Object.fromEntries(
    Object.entries(BANNER_LINES).map(([key, lines]) => [key, new ShuffleBag(lines, rng)]),
  ) as Record<BannerKey, ShuffleBag<string>>;
  return {
    travel: { p: travel(), n: travel(), b: travel(), r: travel(), q: travel(), k: travel() },
    style: { slash: style('slash'), shatter: style('shatter'), shockwave: style('shockwave') },
    lastStyle: undefined as CaptureStyle | undefined,
    banners,
  };
}
export type Bags = ReturnType<typeof createBags>;

export type CueSound =
  | 'move' | 'capture' | 'bigCapture' | 'upset' | 'check' | 'doubleCheck' | 'checkShort'
  | 'castle' | 'promotion' | 'feat';

export type Cue = { at: number } & (
  | {
      kind: 'travel';
      id: string; piece: PieceSymbol; from: Square; to: Square;
      variant: 0 | 1; ms: number; tilt: number;
      /** Wind-up, contact hold and settle of a capture. */
      strike: boolean;
    }
  | { kind: 'sound'; sound: CueSound; piece: PieceSymbol }
  | {
      kind: 'impact';
      style: CaptureStyle | 'fade' | 'puff';
      victim: string; victimType: PieceSymbol; square: Square;
      enPassant: boolean; big: boolean; upset: boolean; spark: boolean;
    }
  | { kind: 'trophy'; victim: string; square: Square; ms: number }
  | { kind: 'shake'; px: number; ms: number }
  | { kind: 'dim'; ms: number }
  | { kind: 'castleArc'; from: Square; to: Square; ms: number }
  | { kind: 'checkLines'; king: Square; from: Square[]; ms: number }
  | { kind: 'column'; id: string; square: Square; ms: number }
  | { kind: 'goldRing'; square: Square; ms: number }
  | { kind: 'banner'; key: BannerKey; text: string; square: Square; ms: number }
);

export type PlanOptions = {
  bags: Bags;
  /** The user dragged the piece there: no travel, only the impact. */
  dropped?: boolean;
  /** Reduced motion: fades and short glides only. */
  reduced?: boolean;
  /** Consecutive checks by the mover, counting this one. */
  checkStreak?: number;
  /** Banner lines already shown this game; updated in place. */
  shown?: Set<string>;
};

export function planCues(event: MoveEvent, level: Spectacle, rng: Rng, options: PlanOptions): Cue[] {
  const { bags, dropped = false, reduced = false, checkStreak = 1, shown = new Set<string>() } = options;
  const { capture, castle, check, promotion, piece } = event;
  const mated = event.end?.kind === 'checkmate';
  const simple = level === 'off' || reduced;
  const epic = level === 'epic' && !reduced;
  const cues: Cue[] = [];

  const glide = level === 'off' ? 100 : reduced ? 120 : 0;
  // King and rook move together.
  const ms = glide || (castle ? 420 : Math.round(TRAVEL_MS[piece] * (0.9 + rng() * 0.2)));
  const strike = !!capture && !simple && !dropped;
  const travel = (id: string, type: PieceSymbol, from: Square, to: Square, duration: number, hit: boolean) =>
    cues.push({
      at: 0, kind: 'travel', id, piece: type, from, to, ms: duration, strike: hit,
      variant: epic ? bags.travel[type].next() : 0,
      tilt: simple ? 0 : rng() * 8 - 4,
    });

  if (!dropped) travel(event.id, piece, event.from, event.to, ms, strike);
  if (castle) travel(castle.rookId, 'r', castle.from, castle.to, ms, false);

  const impactAt = dropped || level === 'off' ? 0 : strike ? ANTICIPATION_MS + ms + HITSTOP_MS : ms;
  const sound = (at: number, name: CueSound) => cues.push({ at, kind: 'sound', sound: name, piece });

  if (capture) {
    const big = capture.type === 'q' || capture.type === 'r';
    const upset = piece !== 'k' && pieceValue(piece) < pieceValue(capture.type);
    let style: CaptureStyle | 'fade' | 'puff' = simple ? 'fade' : 'puff';
    if (epic) {
      style = bags.style[bias[piece]].next(bags.lastStyle);
      bags.lastStyle = style;
    }
    cues.push({
      at: impactAt, kind: 'impact', style,
      victim: capture.id, victimType: capture.type, square: capture.square,
      enPassant: capture.enPassant, big, upset, spark: epic && rng() < 0.05,
    });
    sound(impactAt, big ? 'bigCapture' : 'capture');
    if (upset) sound(impactAt, 'upset');
    if (!simple) cues.push({ at: impactAt + 100, kind: 'trophy', victim: capture.id, square: capture.square, ms: 220 });
    if (epic && big) cues.push({ at: impactAt, kind: 'shake', px: 5, ms: 220 }, { at: impactAt, kind: 'dim', ms: 150 });
  } else if (castle) {
    sound(impactAt, 'castle');
    if (!simple) cues.push({ at: 120, kind: 'castleArc', from: event.from, to: event.to, ms: 420 });
  } else {
    sound(impactAt, 'move');
  }

  if (promotion) {
    if (level !== 'off') cues.push({ at: impactAt, kind: 'column', id: event.id, square: event.to, ms: 700 });
    sound(impactAt, 'promotion');
  }

  // The ending (mate, its banner and its sound) belongs to the renderer.
  if (mated) return cues.sort((a, b) => a.at - b.at);

  if (check) {
    const short = checkStreak >= 3;
    const at = impactAt + (capture ? 60 : 0);
    sound(at, short ? 'checkShort' : check.from.length > 1 ? 'doubleCheck' : 'check');
    if (level !== 'off') cues.push({ at, kind: 'checkLines', king: check.king, from: [...check.from], ms: short ? 250 : 450 });
  }

  if (event.feats.length) {
    sound(impactAt + 80, 'feat');
    if (level !== 'off') cues.push({ at: impactAt, kind: 'goldRing', square: event.to, ms: 500 });
  }

  if (level !== 'off') {
    const firsts: First[] = ['lastStand', 'firstQueenFall', 'firstBlood'];
    const key: BannerKey | undefined =
      event.feats[0] ??
      firsts.find((f) => event.firsts.includes(f)) ??
      (check ? (check.from.length > 1 ? 'doubleCheck' : 'check') : undefined) ??
      (event.promotion ? 'promotion'
        : event.castle ? 'castle'
        : !event.capture ? undefined
        : pieceValue(event.capture.type) > pieceValue(event.piece) && event.piece !== 'k' ? 'upset'
        : pieceValue(event.capture.type) >= 5 ? 'bigCapture'
        : undefined);
    if (key) {
      const text = bags.banners[key].next();
      // A line is never repeated within a game; "Check" is only announced the first time.
      if (!shown.has(text)) {
        shown.add(text);
        cues.push({ at: impactAt, kind: 'banner', key, text, square: event.to, ms: 900 });
      }
    }
  }

  return cues.sort((a, b) => a.at - b.at);
}
