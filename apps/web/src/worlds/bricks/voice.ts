/** Somebody who reads instruction booklets aloud: patient, exact, fond of small parts. Knows when a picture needs no words. */
import { keyMoments, type Beat, type Color, type Moment, type PieceSymbol, type Result } from '@chess/core';
import { rng } from '../kit/timeline';
import { BUILD, TALL } from './parts';

export const SIDES: Record<Color, string> = { w: 'the Booklet', b: 'the Leftovers' };
export const WORD: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** The Booklet goes by what is printed; the Leftovers by what they were before the box was emptied. */
const STEPS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
const WERE = ['Doorstep', 'Drainpipe', 'Flowerpot', 'Lamppost', 'Chimney', 'Letterbox', 'Mudguard', 'Anchor'];
const NAMES: Record<string, string> = {
  wra1: 'the Front Cover', wnb1: 'the Left Horse', wbc1: 'the Dotted Line', wqd1: 'the Big Picture', wke1: 'Page One', wbf1: 'the Thin Arrow', wng1: 'the Right Horse', wrh1: 'the Back Cover',
  bra8: 'the Lighthouse', bnb8: 'Wheelbarrow', bbc8: 'the Periscope', bqd8: 'the Pirate Ship', bke8: 'Captain Sundry', bbf8: 'the Umbrella', bng8: 'Rocking Chair', brh8: 'the Garage',
};
/** A chapter may begin with anybody anywhere, so whoever has no printed name gets one from the first square. */
const called = (id: string) => {
  const c = id[0] as Color, t = id[1] as PieceSymbol, file = id.charCodeAt(2) - 97;
  if (t === 'k') return c === 'w' ? 'Page One' : 'Captain Sundry';
  if (t === 'p') return `${id[3] === (c === 'w' ? '2' : '7') ? '' : 'spare '}${c === 'w' ? `Step ${STEPS[file]}` : WERE[file]}`;
  return NAMES[id] ?? `the ${WORD[t]} from ${id.slice(2)}`;
};
export const character = (id: string, type: PieceSymbol) => (id[1] === 'p' && type !== 'p' ? `${called(id)}, rebuilt` : called(id));

type Say = (h: string, v: string, b: Beat, past: readonly Beat[]) => string;
type If = (b: Beat, past: readonly Beat[]) => boolean;
/** A line, or a line that is only true sometimes. */
type Line = Say | [If, Say];
const says = (l: Line) => (typeof l === 'function' ? l : l[1]);
const holds = (l: Line, b: Beat, past: readonly Beat[]) => typeof l === 'function' || l[0](b, past);
/** Said of the Booklet only, or of the Leftovers only: they do not do things in the same way. */
const page = (say: Say): Line => [(b) => b.color === 'w', say];
const box = (say: Say): Line => [(b) => b.color === 'b', say];
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n: number) => COUNT[n] ?? String(n);
const own = (b: Beat) => (b.color === 'w' ? 'Page One' : 'Captain Sundry');
const other = (b: Beat) => (b.color === 'w' ? 'Captain Sundry' : 'Page One');
const us = (b: Beat) => SIDES[b.color];
const them = (b: Beat) => SIDES[b.color === 'w' ? 'b' : 'w'];
const fell = (t: PieceSymbol) => (b: Beat) => b.capture?.type === t;
/** A rook is worth more than a knight, but not taller. */
const bigger: If = (b) => !!b.capture && TALL[b.capture.type] > TALL[b.piece] + 1;
/** Nobody has moved as often as this one. */
const most: If = (b, past) => { const n = (id: string) => past.filter((o) => o.id === id).length; return past.every((o) => o.id === b.id || n(o.id) < n(b.id)); };
const an = (word: string) => `a ${word}`;
/** How many bricks the fallen one was made of. */
const parts = (b: Beat) => count(BUILD[b.capture?.type ?? 'p'].length);
/** All the bricks this side has taken so far. */
const heap = (b: Beat, past: readonly Beat[]) => past.reduce((n, o) => n + (o.color === b.color && o.capture ? BUILD[o.capture.type].length : 0), 0);
const step = (b: Beat) => Math.ceil(b.ply / 2);

const COMMON = new Set(['e4', 'd4', 'c4', 'Nf3', 'e5', 'd5', 'c5', 'e6', 'c6', 'd6', 'Nf6', 'Nc6', 'Nc3']);
const BEGIN: Line[] = [
  (h, _v, b) => `Take ${h}. Place on ${b.to}. Press down gently.`,
  (h, _v, b) => `The first arrow points to ${b.to}. ${h} has followed it.`,
  (h) => `${h} has clicked into place. That is a good sound.`,
  [(b, past) => b.ply > 1 && past.every((o) => o.piece === 'p'), (_h, _v, _b, past) => `${called(past[0]!.id)} and ${called(past[1]!.id)} are out of the bag. Nothing is missing so far.`],
  [(b) => b.color === 'b', (h) => `${h} has no page of its own, and has moved anyway.`],
  [(b) => b.piece === 'n', (h) => `${h} goes two along and one across. There is a small drawing of this.`],
  [(b) => b.ply === 4, () => 'Two steps done. Please check them against the picture.'],
];

/** The first that applies and still has a line wins. The number is how often it speaks at all. */
const TELL: [string, If, number, Line[]][] = [
  ['promotion', (b) => !!b.promotion, 1, [
    (h, _v, b) => `${h} has been taken apart with care, and put together again as ${an(WORD[b.promotion!])}.`,
    (h, _v, b) => `${count(BUILD[b.promotion!].length)} bricks, where there were five. ${h} is ${an(WORD[b.promotion!])} now.`,
    (h) => `${h} has reached the last row, and turns out to have had instructions on the back.`,
    page((h, _v, b) => `The last page folds out. It shows ${h} as ${an(WORD[b.promotion!])}.`),
    box((h, _v, b) => `There was no plan for this. There was ${h}, and now there is ${an(WORD[b.promotion!])}.`),
    [(b) => b.promotion !== 'q', (h, _v, b) => `The picture shows a queen. ${h} has looked at it, and become ${an(WORD[b.promotion!])}.`],
  ]],
  ['alone', (b) => b.facts.includes('kingAlone'), 1, [
    (_h, _v, b) => `${other(b)} is now the whole set.`,
    (_h, _v, b) => `Contents of ${them(b)}: one king. Please check that it is there.`,
  ]],
  ['queen', (b) => b.facts.includes('firstQueenFall'), 1, [
    (_h, v, b) => `${v} came to ${parts(b)} bricks in the end. It had looked like more.`,
    (h, v) => `${h} has taken ${v} apart. I will stop reading for a moment.`,
    (_h, v) => `${v} is in the parts box now. It does not quite fit.`,
    [(b) => b.capture?.id === 'wqd1', () => 'The Big Picture is gone. From here on, one has to imagine it.'],
    [(b) => b.capture?.id === 'bqd8', () => 'The Pirate Ship took a whole rainy Sunday to invent. It took one move to put away.'],
  ]],
  ['double', (b) => b.facts.includes('doubleCheck'), 1, [
    (_h, _v, b) => `Two arrows, and both of them point at ${other(b)}.`,
    (h) => `${h} moved aside, and there was a second arrow behind it.`,
  ]],
  ['veteran', (b) => b.facts.includes('veteran'), 1, [
    (h) => `That is the third one for ${h}. The first took longer.`,
    (h, v) => `${v} makes three for ${h}. Three small heaps, by date.`,
    (h, _v, b, past) => `${h} has fetched three. Beside the board they are using ${count(heap(b, past))} bricks by now.`,
  ]],
  ['blood', (b) => b.facts.includes('firstBlood'), 1, [
    (_h, v, b) => `${v} is ${parts(b)} bricks again. That is how everybody began.`,
    (h, v) => `${h} has opened ${v}. The bricks are already being carried off.`,
    (_h, v) => `Something is being built beside the board. The first of it used to be ${v}.`,
    (h, v) => `Until now all the pieces were in one piece. Then ${h} met ${v}.`,
    [(b) => b.color === 'b', (_h, v) => `${v} came with a page number. The Leftovers have not kept the page.`],
    [(b) => b.color === 'w', (_h, v) => `The Booklet does not say what ${v} was. It says where the bricks go now.`],
    [(b) => b.ply < 6, (_h, v) => `${v} had hardly been put down.`],
    [(b) => b.ply > 12, (_h, v, b) => `${count(b.ply - 1)} moves, and nothing came loose. Then ${v} did.`],
  ]],
  ['passing', (b) => !!b.capture?.enPassant, 1, [
    (h, v) => `${h} went past, and ${v} came apart. This is allowed. There is a footnote.`,
    (h, v) => `${v} took two squares at once. ${h} has read the small print about that.`,
  ]],
  ['revenge', (b) => b.facts.includes('revenge') && !!b.avenges, 0.9, [
    [(b) => !b.facts.includes('recapture'), (h, v, b) => `${v} once took ${called(b.avenges!)} apart. ${h} had made a note of it.`],
    (h, _v, b) => `${h} says it was only the next step. It was also for ${called(b.avenges!)}.`,
    (_h, v, b) => `First ${called(b.avenges!)}, then ${v}. The same floor, in the end.`,
    (h, _v, b) => `${called(b.avenges!)} would have liked to see that. ${h} did it slowly.`,
    (_h, v, b) => `${v} still had a brick of ${called(b.avenges!)} stuck to one side.`,
    (h, v) => `${v} knew how this is done. So did ${h}.`,
    [(b) => !b.facts.includes('recapture'), (h, _v, b) => `It is some pages since ${called(b.avenges!)}. ${h} had folded down the corner.`],
    [(b) => b.piece === 'n', (h, _v, b) => `${h} came round the corner, and ${called(b.avenges!)} was mentioned.`],
    [(b) => b.piece === 'p', (h, _v, b) => `${h} is five bricks tall. One of them was for ${called(b.avenges!)}.`],
    [(b) => b.color === 'b', (h, _v, b) => `The Leftovers throw nothing away. ${h} went for ${called(b.avenges!)}.`],
  ]],
  ['giant', (b) => b.facts.includes('giantFalls'), 0.9, [
    (h, v, b) => `${v} was ${parts(b)} bricks. ${h} started at the bottom.`,
    [bigger, (h, v) => `${v} is much larger than ${h}. Drawings are not to scale.`],
    (h, v) => `${h} pulled out one brick, and ${v} did the rest.`,
    (h, v) => `Small parts, it says on the box. ${v} had not thought of ${h}.`,
    (h, _v, b, past) => `${h} is carrying more than it weighs. That makes ${count(heap(b, past))} bricks for ${us(b)}.`,
  ]],
  ['siege', (b) => b.facts.includes('siege'), 0.8, [
    (_h, _v, b) => `${count(b.fallenHere)} have come apart on ${b.capture!.square}. The knobs there are getting smooth.`,
    (_h, _v, b) => `If you are missing a brick, look near ${b.capture!.square}.`,
    (_h, _v, b) => `${b.capture!.square} again. I have stopped reading that page aloud.`,
  ]],
  ['castle', (b) => !!b.castle, 0.9, [
    (_h, _v, b) => `${own(b)} and ${called(b.castle!.rookId)} have passed each other. Both at once, as drawn.`,
    page((_h, _v, b) => `Turn the page. Page One is now behind ${called(b.castle!.rookId)}.`),
    page((_h, _v, b) => `This step moves two things. ${called(b.castle!.rookId)} has practised.`),
    box((_h, _v, b) => `Captain Sundry has moved in beside ${called(b.castle!.rookId)}. There was room.`),
    box((_h, _v, b) => `${called(b.castle!.rookId)} went round the back. Nobody drew this, and yet it fits exactly.`),
  ]],
  ['walks', (b) => b.facts.includes('kingWalks'), 0.9, [
    page(() => 'Page One is a long way from the cover now.'),
    page(() => 'Page One has come loose, and seems to be enjoying it.'),
    box(() => 'Captain Sundry has gone for a walk, to see what else is lying about.'),
    box(() => 'Captain Sundry is a long way from the box.'),
  ]],
  ['kind', (b) => b.facts.includes('lastOfKind') && b.capture?.type !== 'q', 0.8, [
    (_h, v, b) => `${v} was the last ${WORD[b.capture!.type]} in the bag.`,
    (_h, v, b) => `Number of ${WORD[b.capture!.type]}s left to ${them(b)}: none. ${v} was that one.`,
    (_h, v) => `There is no second one of ${v}. There never is, of the last one.`,
  ]],
  ['threshold', (b) => b.facts.includes('threshold'), 0.8, [
    (h) => `${h} is one square from the edge. After that the booklet has only a photograph.`,
    (h) => `There is one step left for ${h}. It is a short one.`,
    (h) => `${h} can see the floor from there.`,
  ]],
  ['home', (b) => b.facts.includes('homecoming'), 0.8, [
    (h) => `${h} is back where it was first put down. It still fits.`,
    (h) => `See step one. ${h} did.`,
    (h) => `${h} has gone out, looked, and come home.`,
  ]],
  ['hush', (b) => b.facts.includes('longHush'), 1, [
    (_h, _v, b) => `${count(b.hush)} moves, and nothing has come loose. This is good building.`,
    () => 'Nobody has lost a brick for some time. The light has moved a little along the floor.',
    () => 'Still nothing broken. I am reading more quietly now.',
  ]],
  ['stand', (b) => b.facts.includes('lastStand'), 0.9, [
    (_h, _v, b) => `All that is left to ${other(b)} is small and round and knows the way forward.`,
    (_h, _v, b) => `${other(b)}, and pawns. It is a small set, but it is a set.`,
  ]],
  ['answer', (b) => b.facts.includes('answer'), 0.7, [
    (h, v, b) => `${v} was pointing at ${own(b)}. ${h} has taken the arrow away.`,
    (h, v) => `There was one thing to take out first, and that was ${v}. ${h} did it.`,
  ]],
  ['shield', (b) => b.facts.includes('shield'), 0.75, [
    (h, _v, b) => `${h} has been put in front of ${own(b)}.`,
    (h, _v, b) => `Place ${h} on ${b.to}, to keep the draught off ${own(b)}.`,
    (h) => `There was a gap. It was exactly the size of ${h}.`,
  ]],
  ['kingtakes', (b) => !!b.capture && b.piece === 'k', 0.8, [
    (_h, v, b) => `${own(b)} took ${v} apart personally, and stacked the bricks by size.`,
    (_h, v, b) => `${own(b)} does not often do this. ${v} did not often have it done.`,
    (_h, v) => `No help was needed with ${v}. Help was offered.`,
  ]],
  ['check', (b) => !!b.check, 0.6, [
    (h, _v, b) => `There is an arrow from ${h} to ${other(b)}.`,
    (_h, _v, b) => `${other(b)}, please see the drawing.`,
    (h, _v, b) => `${h} is looking at ${other(b)}. One can check that with a ruler.`,
    box(() => 'There is an exclamation mark beside Page One.'),
    page(() => 'Captain Sundry has been underlined.'),
  ]],
  ['escape', (b) => b.facts.includes('escape'), 0.35, [
    (_h, _v, b) => `${own(b)} has moved over by one.`,
    (_h, _v, b) => `${own(b)} fits on ${b.to} as well.`,
    (_h, _v, b) => `The arrow still points to ${b.from}. ${own(b)} is on ${b.to}.`,
  ]],
  ['stayed', (b) => b.facts.includes('neverLeftHome'), 0.6, [
    (_h, v) => `${v} was still exactly where it had been put.`,
    (h, v) => `${h} found ${v} at home, not yet used.`,
    (_h, v) => `${v} had been waiting for its step. This was not the step.`,
  ]],
  ['back', (b) => b.facts.includes('recapture'), 0.45, [
    (h, v, b) => `${v} was on ${b.to} for one move. Now ${h} is.`,
    (h) => `And ${h}, straight after. It is a double page.`,
    (_h, v) => `${v} had only just put the bricks down.`,
    (h, v) => `Now take ${v} off again, it says. ${h} has done so.`,
  ]],
  ['far', (b) => !!b.capture && (b.victim?.path.length ?? 0) >= 6, 0.8, [
    (_h, v, b) => `${v} had been moved ${count(b.victim!.path.length - 1)} times. It was a well used toy.`,
    (_h, v) => `${v} had been all over this board. The corners were quite round.`,
  ]],
  ['pawn', fell('p'), 0.4, [
    (_h, v) => `${v}, five bricks. Thank you.`,
    (_h, v) => `${v} has gone into the parts box, with the lid open.`,
    (h, v) => `${h} has put ${v} beside the board, where it will be useful.`,
    [(b) => b.color === 'w', (_h, v) => `${v} is a leftover again. It has experience in that.`],
    [(b) => b.color === 'w', (_h, v) => `${v} will now be sorted by colour. It never was before.`],
    [(b) => b.color === 'b', (_h, v) => `${v} has been skipped. I have put a pencil mark there.`],
    [(b) => b.color === 'b', (_h, v) => `${v} is no longer part of this model. It is part of another one.`],
  ]],
  ['horse', fell('n'), 0.8, [
    (_h, v, b) => `${v} is ${parts(b)} bricks, and two of them are ears.`,
    (h, v) => `${h} has stopped ${v}. The mane comes off in four pieces.`,
    (_h, v) => `${v} is being carried off. The eyes go in the bag with the small parts.`,
  ]],
  ['slant', fell('b'), 0.8, [
    (_h, v, b) => `${v} was ${parts(b)} bricks, and not one of them went straight ahead.`,
    (_h, v) => `The pointed hat of ${v} has rolled under something.`,
    (h, v) => `${h} has taken ${v} down. The slanting squares are quieter.`,
  ]],
  ['tower', fell('r'), 0.8, [
    (_h, v, b) => `${v} is down. ${parts(b)} bricks, and most of them were the top.`,
    (h, v) => `${v} was well made. ${h} had to use a fingernail.`,
    (_h, v, b, past) => `With ${v}, that makes ${count(heap(b, past))} bricks beside the board for ${us(b)}.`,
  ]],
  ['lady', fell('q'), 1, [
    (_h, v, b) => `${v} too. That is another ${parts(b)} bricks.`,
    (_h, v) => `${v} is off the board. The crown went first, it usually does.`,
  ]],
  // Quiet moves: mostly nothing at all.
  ['early', (b) => !b.capture && b.hero.path.length === 2 && b.piece !== 'p', 0.26, [
    (h, _v, b) => `Add ${h}. It goes on ${b.to}.`,
    (h) => `${h} has been used for the first time. It is a little stiff.`,
    page((h) => `${h} is drawn on this page with a thin blue line round it. That means new.`),
    page((h) => `${h}, as shown.`),
    box((h) => `${h} was at the bottom of the box. Now it is not.`),
    box((h) => `Nobody can say which set ${h} came with. It moves very well.`),
  ]],
  ['worn', (b) => !b.capture && b.hero.path.length >= 7, 0.3, [
    (h, _v, b) => `${h} again. That was move ${count(b.hero.path.length - 1)} for the same few bricks.`,
    (h) => `${h} has been picked up so often that it is warm.`,
    [most, (h) => `There are more arrows for ${h} than for anybody else.`],
  ]],
  ['still', (b) => !b.capture, 0.07, [
    () => 'There is a brick under the bed. It is not one of ours.',
    () => 'Downstairs somebody has asked for the salt.',
    (_h, _v, b) => `Step ${step(b)}. No words on this page, only a hand and an arrow.`,
    () => 'The sun has reached the skirting board.',
    (h) => `${h} has been turned a little, so that it stands straight.`,
    () => 'Please do not walk here without shoes.',
    () => 'I have found a page that was stuck to another page. It was blank.',
    page((h) => `${h} has been compared with the drawing. It is the same.`),
    box((h) => `${h} has a knob on one side that nobody can explain.`),
  ]],
];
const upper = (s: string) => s.replace(/^./, (c) => c.toUpperCase()).replace(/([.?!] )([a-z])/g, (_, a: string, c: string) => a + c.toUpperCase());

/** Every line of the game so far. The same moves always bring the same words, and no line comes twice. */
export function lines(beats: readonly Beat[]): string[] {
  const used = new Set<Line>();
  let quiet = 9, begun = false, moves = '';
  return beats.map((b, i) => {
    moves += b.san;
    if (b.end) return '';
    // Out of the moves so far only: what is said does not depend on what comes later.
    const past = beats.slice(0, i + 1), r = rng(`bricks${moves}`);
    const free = (all: Line[]) => all.filter((l) => !used.has(l) && holds(l, b, past));
    const tell = (left: Line[]) => {
      const l = left[Math.floor(r() * left.length)]!;
      used.add(l); quiet = 0; begun = true;
      return upper(says(l)(called(b.id), b.capture ? called(b.capture.id) : '', b, past));
    };
    const first = !begun && b.ply <= 4 && !b.capture && !b.check && (b.ply === 4 || !COMMON.has(b.san)) ? free(BEGIN) : [];
    if (first.length) return tell(first);
    for (const [, fits, odds, all] of TELL) {
      if (!fits(b, past)) continue;
      const left = free(all);
      if (!left.length) continue;
      // After a sentence there is a pause, unless something has to be said.
      if (odds < 0.9 && quiet < 1) break;
      if (r() > odds || (b.ply < 4 && odds < 0.9)) break;
      return tell(left);
    }
    quiet++;
    return '';
  });
}
export const narrate = (beats: readonly Beat[]) => lines(beats).at(-1) ?? '';
export const opening = () => 'Step one. Check that nothing is missing. The child is at dinner, so there is time.';

// ---- Afterwards ------------------------------------------------------------------------------------
const lived: If = (b, all) => !all.some((o) => o.ply > b.ply && o.capture?.id === b.id);
const taken: If = (b) => !!b.capture;
const where = (b: Beat) => b.capture?.square ?? b.to;
/** Past tense, and the whole game is known: `past` is all of it. */
const AFTER: Partial<Record<Moment['why'], Line[]>> = {
  opening: [(h, _v, b) => `It began with ${h}, on ${b.to}.`, (h) => `Step one was ${h}.`, [lived, (h) => `${h} went first, and was still standing at the end.`]],
  firstBlood: [(_h, v, b) => `${v} was the first to come apart. It was ${parts(b)} bricks.`, (h, v) => `Until ${h} met ${v}, nothing had been broken.`],
  firstQueenFall: [(_h, v, b) => `This was ${v}, before it was ${parts(b)} bricks.`, (h, v) => `Here ${h} put ${v} back in the box.`],
  giantFalls: [[bigger, (h, v) => `${v} was much bigger than ${h}. It did not help.`], (h, v) => `${v} had not expected ${h}.`, (h, v) => `${h} pulled out one brick, and ${v} followed.`],
  veteran: [(h) => `This was the third one for ${h}.`, (h, v) => `${v} made it three for ${h}.`],
  revenge: [
    [(b) => !!b.avenges, (h, _v, b) => `${h} did this one for ${called(b.avenges!)}.`], [(b) => !!b.avenges, (_h, v, b) => `${v} had once taken ${called(b.avenges!)} apart.`],
    (h, v) => `${v} had done this to others. ${h} did it to ${v}.`,
  ],
  siege: [(_h, _v, b) => `By then nobody wanted to stand on ${where(b)}.`, (_h, v, b) => `${v} was not the first to come apart on ${where(b)}.`],
  doubleCheck: [(_h, _v, b) => `Two arrows pointed at ${other(b)} here.`],
  kingWalks: [(_h, _v, b) => `This was as far from home as ${own(b)} had ever been.`, (_h, _v, b) => `${own(b)} went to see for once.`],
  kingAlone: [(_h, _v, b) => `After this, ${other(b)} was the whole set.`],
  lastStand: [(_h, _v, b) => `From here on, ${other(b)} had only pawns.`, (_h, _v, b) => `${b.left} pieces were still in one piece.`],
  lastOfKind: [(_h, v, b) => `${v} was the last ${WORD[b.capture?.type ?? 'p']} they had.`],
  threshold: [(h) => `${h} had one square left to go.`, (h) => `From here ${h} could see the edge.`],
  homecoming: [(h) => `${h} came home here, and still fitted.`],
  neverLeftHome: [(_h, v) => `${v} had never been moved before this.`],
  shield: [(h, _v, b) => `${h} stood in front of ${own(b)}.`, (h) => `There was a gap, and ${h} was the right size.`],
  answer: [(h, v, b) => `${v} was pointing at ${own(b)}, until ${h} came.`],
  castle: [(_h, _v, b) => `Here ${own(b)} moved in behind ${b.castle ? called(b.castle.rookId) : 'a tower'}.`, (_h, _v, b) => `Two things moved at once, and one was ${own(b)}.`],
  promotion: [(h, _v, b) => `Here ${h} was rebuilt as ${an(WORD[b.promotion ?? 'q'])}.`, (h) => `${h} had been five bricks until this page.`],
  check: [(h, _v, b) => `There was an arrow here, from ${h} to ${other(b)}.`, (_h, _v, b) => `${other(b)} looked up.`],
  offering: [(h, _v, b) => `${h} went to ${b.to}, and did not come back.`, (h) => `${h} was given away here. It was on purpose, I think.`],
  journey: [(h) => `${h} had come a long way by then.`],
  ending: [(h, _v, b) => `The last arrow went to ${b.to}. ${h} followed it.`, (h) => `${h} was the last thing to click into place.`],
};
/** True of any scene, for a kind that has nothing left to say. There are more of these than scenes in a film. */
const ANY: Line[] = [
  [taken, (h, v) => `${h} met ${v} here. Only one of them was still a model afterwards.`], [taken, (_h, v, b) => `${v} came to ${parts(b)} bricks.`],
  [taken, (_h, v) => `Some of ${v} was built into something else that afternoon.`], [taken, (_h, v, b) => `This was the end of ${v}, on ${where(b)}.`],
  (_h, _v, b) => `This was step ${step(b)}.`, (h, _v, b) => `${h} went to ${b.to}.`, (h, _v, b) => `The drawing shows ${h}, and an arrow to ${b.to}.`,
  (_h, _v, b) => `There were ${b.left} pieces on the board then.`, () => 'Nobody said anything on this page.', (h) => `${h} was here.`, () => 'The light was already a little lower.',
];
/** All captions of a film at once, so that no sentence comes twice in it. */
export function caption(m: Moment, beats: readonly Beat[]): string {
  const used = new Set<Line>(), scenes = keyMoments(beats), closing = 'After that, the floor was quiet.';
  for (const o of scenes.some((s) => s.ply === m.ply && s.why === m.why) ? scenes : [m]) {
    const b = beats[o.ply - 1], mine = o.ply === m.ply;
    if (!b) continue;
    if (o.why === 'ending' && b.end?.kind !== 'checkmate') { if (mine) return b.end ? 'After this there were no more steps.' : 'Here somebody closed the booklet.'; continue; }
    const free = (all: Line[]) => all.filter((l) => !used.has(l) && holds(l, b, beats)), some = free(AFTER[o.why] ?? []), all = some.length ? some : free(ANY);
    const l = all[Math.floor(rng(`${beats.map((q) => q.san).join('')}${o.ply}${o.why}`)() * all.length)] ?? ANY[4]!;
    used.add(l);
    if (mine) return upper(says(l)(called(b.id), b.capture ? called(b.capture.id) : '', b, beats)) || closing;
  }
  return closing;
}

export function epilogue({ winner, reason }: Result, beats: readonly Beat[]): { title: string; text: string } {
  const r = rng(beats.map((b) => b.san).join('') + reason), pick = (all: [string, string][]) => { const [title, text] = all[Math.floor(r() * all.length)]!; return { title: upper(title), text: upper(text) }; };
  const steps = Math.ceil(beats.length / 2), loose = beats.reduce((n, b) => n + (b.capture ? BUILD[b.capture.type].length : 0), 0);
  const sum = `${count(steps)} ${steps === 1 ? 'step' : 'steps'}, and ${loose ? `${loose} bricks used for something else` : 'not one brick came loose'}.`;
  if (!winner) {
    if (reason === 'stalemate') return pick([['It does not move', `Nothing is pointing at the king, and there is nowhere to put it. ${sum}`], ['Stuck fast', `Every square is the wrong one, and staying is not a step. ${sum}`]]);
    if (reason === 'repetition') return pick([['See above', `The same picture, three times. We may stop turning the page. ${sum}`]]);
    if (reason === 'agreement') return pick([['Both halves fit', `Page One and Captain Sundry have agreed to leave it as it is. ${sum}`]]);
    if (reason === 'fifty-move') return pick([['Many blank pages', `Fifty steps in a row without a pawn moved or a brick lost. ${sum}`]]);
    if (reason === 'timeout') return pick([['Dinner is over', `The time ran out, but there were too few pieces left to win with. ${sum}`]]);
    return pick([['Not enough parts', `With what is left, this model cannot be finished. Nobody is to blame. ${sum}`]]);
  }
  const lost = winner === 'w' ? 'Captain Sundry' : 'Page One', last = beats.at(-1);
  if (reason === 'resign') return pick([['Put away neatly', `${lost} has been laid down on one side, by a careful hand. ${sum}`], ['The lid goes on', `${lost} would like to be put away now. ${sum}`]]);
  if (reason === 'timeout') return pick([['Feet on the stairs', `The time ran out, and ${lost} had not finished reading. ${sum}`]]);
  return pick(winner === 'w'
    ? [['As shown on the box', `${last ? called(last.id) : 'Page One'} was the last step. It looks exactly like the picture. ${sum}`], ['Finished model', `Captain Sundry has no square left. The Booklet has no page left. ${sum}`]]
    : [['Not in the booklet', `${last ? called(last.id) : 'Captain Sundry'} was the last step, and no page shows it. ${sum}`], ['Made from leftovers', `Page One has no square left. Nothing was missing from the box after all. ${sum}`]]);
}
