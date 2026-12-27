/** The one who tells it: dry, tender, mostly silent. It knows everybody by name, because it has painted them. */
import { keyMoments, type Beat, type Color, type Moment, type PieceSymbol, type Result } from '@chess/core';
import { rng } from '../kit/timeline';

export const WORD: Record<PieceSymbol, string> = { p: 'walker', n: 'horse', b: 'pilgrim', r: 'wall', q: 'dancer', k: 'old man' };
export const SIDES: Record<Color, string> = { w: 'the Pale', b: 'the Dark' };
const NAMES: Record<Color, Record<PieceSymbol, Record<string, string>>> = {
  w: {
    p: { a: 'the ferryman’s son', b: 'the salt seller', c: 'the letter carrier', d: 'the orphan', e: 'the eldest', f: 'the groom', g: 'the goose girl', h: 'the well digger' },
    n: { b: 'Thaw', g: 'Hail' }, b: { c: 'the tall pilgrim', f: 'the silent pilgrim' }, r: { a: 'the mossy wall', h: 'the patient wall' },
    q: { d: 'the heron dancer' }, k: { e: 'the old man in white' },
  },
  b: {
    p: { a: 'the reed cutter', b: 'the lamplighter', c: 'the pear thief', d: 'the deserter', e: 'the stubborn one', f: 'the doorkeeper', g: 'the net mender', h: 'the one who coughs' },
    n: { b: 'Soot', g: 'Night Rain' }, b: { c: 'the barefoot pilgrim', f: 'the blind pilgrim' }, r: { a: 'the burnt wall', h: 'the leaning wall' },
    q: { d: 'the storm dancer' }, k: { e: 'the old man in black' },
  },
};
/** What it was called when it was painted; a walker keeps its name whatever it becomes. */
const called = (id: string) => {
  const [c, t, f] = [id[0] as Color, id[1] as PieceSymbol, id[2]!];
  const known = NAMES[c][t];
  return known[f] ?? (Object.values(known)[f > 'd' ? 1 : 0] ?? Object.values(known)[0]!);
};
export function character(id: string, type: PieceSymbol) {
  return id[1] === 'p' && type !== 'p' ? `${called(id)}, now a ${WORD[type]}` : called(id);
}

/** `past` is everything up to and including this beat: while the game runs, nobody knows more than that. */
type Say = (h: string, v: string, b: Beat, past: readonly Beat[]) => string;
type If = (b: Beat, past: readonly Beat[]) => boolean;
/** A line, or a line that is only true sometimes. */
type Line = Say | [If, Say];
const says = (l: Line) => (typeof l === 'function' ? l : l[1]);
const holds = (l: Line, b: Beat, past: readonly Beat[]) => typeof l === 'function' || l[0](b, past);
const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n: number) => COUNT[n] ?? 'many';
const king = (b: Beat) => (b.color === 'w' ? 'the old man in black' : 'the old man in white');
const own = (b: Beat) => (b.color === 'w' ? 'the old man in white' : 'the old man in black');
const fell = (t: PieceSymbol) => (b: Beat) => b.capture?.type === t;

/** How it began. Everybody begins with the same few moves, so the line waits until this game has become its own. */
const COMMON = new Set(['e4', 'd4', 'c4', 'Nf3', 'e5', 'd5', 'c5', 'e6', 'c6', 'd6', 'Nf6', 'Nc6', 'Nc3']);
const BEGIN: Line[] = [
  (_h, _v, _b, past) => `${called(past[0]!.id)} went first, and did not look back.`,
  (h) => `${h} comes out to see who is there.`,
  (h) => `Everybody behaves as if they were only going for a walk. ${h} too.`,
  (h) => `The paper was white up to here. ${h} is almost sorry.`,
  (h) => `One can still see where he ruled the lines. ${h} walks on them.`,
  (h, _v, b) => `Nobody had been to ${b.to} yet. ${h} says it is damp.`,
  (_h, _v, b) => `A line to ${b.to}. It can’t be taken back; it is ink.`,
  (_h, _v, b) => `${count(b.ply)} ${b.ply === 1 ? 'line' : 'lines'} so far. The brush is getting used to the hand.`,
  [(b) => b.piece === 'n', (h) => `${h} jumps over the others without waking them.`],
  [(b, past) => b.ply > 1 && past.slice(0, 2).every((o) => o.piece === 'p'), (_h, _v, _b, past) => `${called(past[0]!.id)} and ${called(past[1]!.id)} have seen each other now.`],
  [(b) => b.ply === 4, () => 'Two lines from each side. They are still being polite.'],
];

/** The first that applies and still has a line wins. The number is how often it speaks at all. */
const TELL: [string, (b: Beat) => boolean, number, Line[]][] = [
  ['promotion', (b) => !!b.promotion, 1, [
    (h, _, b) => `${h} has reached the edge of the paper, and gets up a ${WORD[b.promotion!]}. The scarf stays.`,
    (h, _, b) => `${count(b.hero.path.length - 1)} steps on foot. The brush looks at ${h} for a while, and paints a ${WORD[b.promotion!]}.`,
    (h) => `There is no more paper to walk on. So ${h} is painted again.`,
    (h, _, b) => `Look closely at the new ${WORD[b.promotion!]}. That is still ${h}.`,
  ]],
  ['alone', (b) => b.facts.includes('kingAlone'), 1, [
    (_h, _v, b) => `${king(b)} has the whole horizon to himself.`,
    (_h, _v, b) => `Everybody ${king(b)} ever knew is landscape now.`,
  ]],
  ['queen', (b) => b.facts.includes('firstQueenFall'), 1, [
    (_h, v) => `${v} has stopped dancing. That is the moon.`,
    (h, v) => `${h} has taken ${v}. Nobody says anything. It gets light above the hills.`,
    (_h, v) => `Where ${v} was, the paper is wet. Look up.`,
    (_h, v) => `${v} goes up. From now on it is night, but a bright one.`,
    (h, v) => `${h} came to ${v} in the middle of a turn. The sky will finish it.`,
    (_h, v) => `They will tell each other later that ${v} only went to see the hills from above.`,
    (_h, v, b) => `Dark on ${b.capture!.square}, and suddenly light everywhere else. ${v} always knew how to leave.`,
    (_h, v) => `They all look at the place where ${v} was. The light comes from somewhere else.`,
  ]],
  ['double', (b) => b.facts.includes('doubleCheck'), 1, [
    (_h, _v, b) => `${king(b)} is held by two at once. The seal comes down twice.`,
    () => 'Two of them have him in the same moment. One had only to step aside.',
  ]],
  ['veteran', (b) => b.facts.includes('veteran'), 1, [
    (h, v) => `${v}, and two others before that. ${h} ties a sash, and does not talk about it.`,
    (h) => `Three have gone into the water before ${h}. From now on it shows.`,
    (h) => `${h} has a sash now. Nobody asked for it.`,
    (h) => `Somebody has painted a sash on ${h}. It took three to earn it.`,
  ]],
  ['blood', (b) => b.facts.includes('firstBlood'), 1, [
    (h, v) => `${h} takes ${v}. So it is that kind of picture.`,
    (_h, v) => `The first water. ${v} runs out over the edge of the square and becomes something else.`,
    (_h, v) => `It was a landscape with people. Now ${v} is on the side of the landscape.`,
    (_h, v) => `${v} looks surprised, then grey, then far away.`,
    (h) => `${h} did not want to be the first. Somebody always is.`,
    (_h, v) => `So that is what the water is for. ${v} knew it a moment before the others.`,
    (_h, v) => `They all heard it. ${v} makes hardly any sound, only wet paper.`,
    [(b) => b.ply >= 6 && b.ply <= 12, (_h, v, b) => `${count(b.ply - 1)} lines without a drop, and then ${v}.`],
    [(b) => b.ply > 12, (h, v) => `They have walked round each other for so long. Then ${h}, then ${v}, then water.`],
    [(b) => b.ply < 6, (_h, v) => `So early. ${v} had hardly been painted.`],
    [fell('p'), (_h, v) => `${v} bends, and is a reed. One has to look down by the water now.`],
    [(b) => b.piece === 'p' && b.capture?.type === 'p', (h, v) => `Two walkers on a narrow path. ${h} goes on, ${v} stays in the grass.`],
    [fell('n'), (_h, v) => `The first hill is ${v}. One can still see the back.`],
    [fell('b'), (_h, v) => `${v} leaves by air. So that is possible.`],
    [fell('r'), () => 'The first one to go is a whole wall.'],
    [(b) => b.facts.includes('neverLeftHome'), (_h, v) => `${v} had not even gone out yet, and is already part of the view.`],
  ]],
  ['passing', (b) => !!b.capture?.enPassant, 1, [
    (h, v) => `${h} only walked past. ${v} was gone from the wind of it.`,
    (h, v) => `${v} took two steps at once. ${h} was only passing, and that was enough.`,
  ]],
  ['revenge', (b) => b.facts.includes('revenge') && !!b.avenges, 0.9, [
    (_h, v, b) => `${v} still had ${called(b.avenges!)} on the brush.`,
    (h, v, b) => `${called(b.avenges!)} fell to ${v}. If anyone asks ${h}: that was a coincidence.`,
    (h, v, b) => `First ${called(b.avenges!)}, then ${v}. ${h} tells it in one stroke.`,
    (_h, v, b) => `${called(b.avenges!)} and ${v} will have to share a hillside.`,
    (h, v, b) => `There was something open between ${v} and ${called(b.avenges!)}. ${h} closes it.`,
    (h, _v, b) => `Somewhere in the landscape ${called(b.avenges!)} looks up, and sees ${h}.`,
    [(b) => b.facts.includes('recapture'), (h, v, b) => `${v} was still bent over ${called(b.avenges!)}. Then ${h}.`],
    [(b) => !b.facts.includes('recapture'), (h, v, b) => `It is a while since ${called(b.avenges!)}. ${h} looks at ${v}, and it is yesterday.`],
    (_h, v, b) => `${v} was going to say something about ${called(b.avenges!)}.`,
    (h, v, b) => `The stain of ${called(b.avenges!)} is not quite dry, and here is ${v}. ${h} waits until both have settled.`,
    (h, _v, b) => `${h} and ${called(b.avenges!)} were painted with the same brush. That is all there is to say.`,
    (_h, v, b) => `Now nobody can ask ${v} about ${called(b.avenges!)}.`,
    [(b) => b.piece === 'r', (h, _v, b) => `${h} is slow, but it remembers ${called(b.avenges!)}.`],
    [(b) => b.piece === 'q' && b.id[1] === 'q', (h, _v, b) => `She used to dance with ${called(b.avenges!)}. ${h} takes one turn, and it is done.`],
    [(b) => b.piece === 'n', (h, _v, b) => `${h} has come over all their heads for ${called(b.avenges!)}.`],
    [(b) => b.piece === 'b', (h, _v, b) => `${h} says a short word for ${called(b.avenges!)}, and draws a line under it.`],
    [(b) => b.piece === 'p', (h, _v, b) => `${h} pulls the scarf tighter. That was for ${called(b.avenges!)}.`],
  ]],
  ['giant', (b) => b.facts.includes('giantFalls'), 0.9, [
    (h, v) => `${v} did not look down. ${h} was down there.`,
    (h, v) => `${h}, of all people. ${v} leaves a very large stain.`,
    (h, v) => `${v} falls, and ${h} seems more surprised than anyone.`,
    (h, v) => `It takes a lot of water for ${v}. ${h} had just enough.`,
    (h, v) => `${h} stands where ${v} stood, and fills about a third of it.`,
    (h, v) => `Nobody will believe ${h} about ${v}.`,
  ]],
  ['siege', (b) => b.facts.includes('siege'), 0.8, [
    (_h, _v, b) => `${count(b.fallenHere)} have gone into this one square. It will never be quite dry.`,
    (_h, _v, b) => `Again ${b.to}. The paper is getting thin there.`,
    () => 'Always the same place. As if something were buried under it.',
  ]],
  ['castle', (b) => !!b.castle, 0.9, [
    (_h, _v, b) => `${own(b)} moves house. The wall walks round him and shuts the door.`,
    (_h, _v, b) => `${own(b)} and ${called(b.castle!.rookId)} share one line of ground now.`,
    (_h, _v, b) => `${called(b.castle!.rookId)} gets up. One forgets that walls can.`,
    (_h, _v, b) => `${own(b)} wanted a wall on the other side. It came at once.`,
    () => 'A wall jumps over an old man. It is allowed once.',
  ]],
  ['walks', (b) => b.facts.includes('kingWalks'), 0.9, [
    (_h, _v, b) => `${own(b)} has gone out without his coat.`,
    (_h, _v, b) => `${own(b)} is a long way from his chair.`,
  ]],
  ['kind', (b) => b.facts.includes('lastOfKind') && b.capture?.type !== 'q', 0.8, [
    (_h, v, b) => `${v} was the last ${WORD[b.capture!.type]} of ${SIDES[b.capture!.id[0] as Color]}.`,
    (_h, v, b) => `With ${v} goes the last ${WORD[b.capture!.type]} on that side. One hears it.`,
    (_h, v, b) => `There was one ${WORD[b.capture!.type]} left over there, and it was ${v}.`,
  ]],
  ['threshold', (b) => b.facts.includes('threshold'), 0.8, [
    (h) => `${h} can see the edge of the paper from there.`,
    (h) => `One step of paper is left in front of ${h}.`,
    (h) => `${h} has come very far for somebody with such short legs.`,
  ]],
  ['home', (b) => b.facts.includes('homecoming'), 0.8, [
    (h) => `${h} is back where it was painted. The place has kept its shape.`,
    (h) => `${h} comes home. Nothing has been moved.`,
    (h) => `${h} has seen enough, and sits down in the old place.`,
  ]],
  ['hush', (b) => b.facts.includes('longHush'), 1, [
    () => 'Nobody has fallen for a long time. The water is drying in the bowl.',
    () => 'So quiet that one can hear the paper.',
    () => 'They go round each other like two people in a small kitchen.',
  ]],
  ['stand', (b) => b.facts.includes('lastStand'), 0.9, [
    (_h, _v, b) => `${count(b.left)} are left. There is a lot of white between them.`,
    () => 'More of them are out in the landscape now than in here.',
  ]],
  ['answer', (b) => b.facts.includes('answer'), 0.7, [
    (h, v) => `${v} had the old man for one breath. Then came ${h}.`,
    (h, v) => `The seal lifts. ${h} has seen to ${v}.`,
  ]],
  ['shield', (b) => b.facts.includes('shield'), 0.75, [
    (h, _v, b) => `${h} steps in front of ${own(b)}, and says nothing about it.`,
    (h) => `Somebody has to stand there. ${h} stands there.`,
    (h, _v, b) => `${own(b)} sees only the back of ${h}. It is a good back.`,
  ]],
  ['kingtakes', (b) => !!b.capture && b.piece === 'k', 0.8, [
    (_h, v, b) => `${own(b)} does it himself. ${v} gets a bow.`,
    (_h, v, b) => `At his age. ${own(b)} puts ${v} out like a lamp.`,
  ]],
  ['check', (b) => !!b.check, 0.6, [
    (_h, _v, b) => `The seal comes down on ${king(b)}.`,
    (h, _v, b) => `${h} has a clear view of ${king(b)}.`,
    (_h, _v, b) => `${king(b)} feels something red.`,
    (h) => `One line, from ${h} straight to the old man.`,
    () => 'Red, for a moment.',
  ]],
  ['escape', (b) => b.facts.includes('escape'), 0.35, [
    (_h, _v, b) => `${own(b)} takes one step aside. It takes him a while.`,
    (_h, _v, b) => `${own(b)} moves over. The red stays where he was, then goes.`,
    () => 'One step. The old man counts it as a journey.',
  ]],
  ['stayed', (b) => b.facts.includes('neverLeftHome'), 0.6, [
    (_h, v) => `${v} never took a step, and has now gone further than most.`,
    (_h, v) => `${v} had been going to leave tomorrow.`,
    (h, v) => `${h} finds ${v} at home.`,
  ]],
  ['back', (b) => b.facts.includes('recapture'), 0.45, [
    (h, v) => `${v} had the square for as long as the ink was wet. Then ${h}.`,
    (h) => `${h} has been standing behind it the whole time.`,
    () => 'One stain runs into the other.',
  ]],
  ['far', (b) => !!b.capture && (b.victim?.path.length ?? 0) >= 6, 0.8, [
    (_h, v, b) => `${v} had come ${count(b.victim!.path.length - 1)} steps to be here.`,
    (_h, v) => `${v} had seen most of this paper.`,
  ]],
  ['pawn', fell('p'), 0.45, [
    (_h, v) => `${v} goes back into the water, scarf and all.`,
    (h, v) => `${h} meets ${v}. It is a short acquaintance.`,
    (_h, v) => `There was a drop of water, and there was ${v}.`,
    (_h, v) => `Goodbye, ${v}.`,
    (_h, v) => `${v} had a scarf like the others.`,
  ]],
  ['horse', fell('n'), 0.8, [
    (_h, v) => `${v} lies down and is a hill.`,
    (_h, v) => `They will ride over ${v} one day without knowing.`,
    (h, v) => `${h} stops ${v}. The mane goes on for a little.`,
  ]],
  ['pilgrim', fell('b'), 0.8, [
    (_h, v) => `${v} always looked a bit like a heron. There it goes.`,
    (h, v) => `${v} leaves the staff to ${h} and flies.`,
    (_h, v) => `Of ${v} there is only the bird left. Perhaps there was never more.`,
  ]],
  ['wall', fell('r'), 0.8, [
    (_h, v) => `${v} comes down. It makes a good mountain.`,
    (_h, v) => `It takes a lot of water to wash away ${v}.`,
  ]],
  ['dancer', fell('q'), 1, [
    (_h, v) => `${v} too. She lies down on the water, under the other one.`,
    () => 'There are two moons now, and one of them is wet.',
  ]],
  // Quiet moves: mostly nothing at all.
  ['early', (b) => !b.capture && b.hero.path.length === 2 && b.piece !== 'p', 0.3, [
    (h) => `${h} gets up. The place stays warm for a while.`,
    (h) => `${h} tries the paper with one foot.`,
    (h) => `${h} was still damp at the edges.`,
    (h) => `Now ${h} is in the picture too.`,
    (h) => `${h} asks which way the river is, and goes the other way.`,
    (h) => `${h} has been standing on one leg all this time. Now the other one.`,
    (h) => `Here is ${h}, for those who have not met.`,
    (h, _v, b) => `${h} had been looking at ${b.to} since it was painted.`,
  ]],
  ['worn', (b) => !b.capture && b.hero.path.length >= 7, 0.4, [
    (h, _v, b) => `${h} again. ${count(b.hero.path.length - 1)} times now.`,
    (h) => `One could follow ${h} by the lines alone.`,
  ]],
  ['still', (b) => !b.capture, 0.07, [
    (h) => `${h} moves over a little. The painter would have liked that.`,
    () => 'A fly has walked across the lower corner. It left nothing.',
    () => 'The light has moved one square.',
    (h) => `Nobody noticed ${h}.`,
    () => 'Somebody ought to change the water in the bowl.',
    () => 'The hill he broke off is still broken off.',
  ]],
];
const upper = (s: string) => s.replace(/^./, (c) => c.toUpperCase()).replace(/([.?!:] )([a-z])/g, (_, a: string, c: string) => a + (a[0] === ':' ? c : c.toUpperCase()));
/** Every line of the game so far. The same moves always tell the same story, and no sentence comes twice. */
export function lines(beats: readonly Beat[]): string[] {
  const used = new Set<Line>();
  let quiet = 9;
  let begun = false;
  let moves = '';
  return beats.map((b, i) => {
    moves += b.san;
    if (b.end) return '';
    const past = beats.slice(0, i + 1);
    // One stream per beat, out of all moves so far: what is said does not depend on what comes later.
    const r = rng(moves);
    const tell = (all: Line[]) => {
      const left = all.filter((l) => !used.has(l) && holds(l, b, past));
      if (!left.length) return null;
      const l = left[Math.floor(r() * left.length)]!;
      used.add(l);
      quiet = 0;
      begun = true;
      return upper(says(l)(called(b.id), b.capture ? called(b.capture.id) : '', b, past));
    };
    if (!begun && b.ply <= 4 && !b.capture && !b.check && (b.ply === 4 || !COMMON.has(b.san))) return tell(BEGIN) ?? '';
    for (const [, fits, odds, all] of TELL) {
      if (!fits(b) || !all.some((l) => !used.has(l) && holds(l, b, past))) continue;
      // After a line it keeps silent for a while, unless something happened that must be said.
      if (odds < 0.9 && quiet < 1) break;
      if (r() > odds || b.ply < 4 && odds < 0.9) break;
      return tell(all) ?? '';
    }
    quiet++;
    return '';
  });
}
export const narrate = (beats: readonly Beat[]) => lines(beats).at(-1) ?? '';

/** Before the first move there is no game to choose by, so it is always the same sentence. */
export const opening = () => 'Somebody painted this as far as here, and went out.';

// ---- Afterwards ------------------------------------------------------------------------------------

/** Now the whole game is known, so what is said of somebody must fit what became of them. `past` is all of it. */
const fate = (b: Beat, all: readonly Beat[]) => all.find((o) => o.ply > b.ply && o.capture?.id === b.id);
const lives: If = (b, all) => !fate(b, all);
const soon: If = (b, all) => { const f = fate(b, all); return !!f && f.ply - b.ply <= 2; };
const dies: If = (b, all) => { const f = fate(b, all); return !!f && f.ply - b.ply > 2; };
const AFTER: Partial<Record<Moment['why'], Line[]>> = {
  opening: [
    (h) => `It began with ${h}.`, () => 'The paper was still white then.', (h) => `${h} went first. Somebody had to.`,
    (h, _v, b) => `On the first morning ${h} walked to ${b.to}.`,
    [lives, (h) => `${h} went first, and is still there in the last picture.`],
    [(b, all) => !!fate(b, all), (h) => `${h} went first, and did not see the end.`],
  ],
  firstBlood: [
    (_h, v) => `${v} was the first to become landscape.`, (h, v) => `Until ${h} met ${v}, it had only been a walk.`,
    (_h, v, b) => `The first water fell on ${b.capture!.square}. It was ${v}.`, (_h, v) => `Before ${v}, the brush had only been dipped in ink.`,
    [soon, (h, v) => `${h} took ${v}, and was next.`],
  ],
  firstQueenFall: [(_h, v) => `That night ${v} became the moon.`, (_h, v) => `${v} danced as far as here.`, (_h, v) => `The light in the last picture is ${v}.`],
  giantFalls: [
    (h, v) => `${v} had not seen ${h}. People seldom did.`,
    (h, v) => `Something very large fell here: ${v}. ${h} was standing next to it.`,
    (h, v) => `${h} came up to about the knee of ${v}.`,
    [lives, (h) => `${h} told this story often, later.`],
    [lives, (h, v) => `Ask ${h} about ${v}. There will be time.`],
    [soon, (h) => `The great day of ${h}. It was a short one.`],
    [soon, (h, v, b, all) => `${h} had just taken ${v}. ${called(fate(b, all)!.id)} was already on the way.`],
    [dies, (h) => `${h} meant to tell this story later. There was no later.`],
  ],
  veteran: [(h) => `This is where ${h} got the sash.`, (h) => `The third one for ${h}, who never spoke of it.`, (h) => `${h} tied the sash here, and walked on.`],
  revenge: [
    (h, v, b) => (b.avenges ? `${v} had taken ${called(b.avenges)}. ${h} had counted.` : `${h} had counted.`),
    (h, _v, b) => (b.avenges ? `This one was for ${called(b.avenges)}, whatever ${h} says.` : `This one was meant, whatever ${h} says.`),
    (h, v) => `${h} and ${v} had not spoken for some time.`,
    (_h, v, b) => (b.avenges ? `${v} went the same way as ${called(b.avenges)}.` : `Nobody was sorry for ${v} that evening.`),
  ],
  siege: [(_h, _v, b) => `So many fell on ${b.capture?.square ?? b.to} that the paper never dried there.`, (_h, v) => `${v} was not the first to go in just there.`],
  doubleCheck: [() => 'Two held him at once. The seal came down twice.', (_h, _v, b) => `${king(b)} did not know which way to look.`],
  kingWalks: [(_h, _v, b) => `${own(b)} went for a walk. Nobody could stop him.`, (_h, _v, b) => `This is the furthest ${own(b)} had been in years.`],
  kingAlone: [(_h, _v, b) => `From here on ${king(b)} was alone with the horizon.`],
  lastStand: [() => 'By then there was more paper than people.'],
  lastOfKind: [(_h, v, b) => `${v} was the last ${b.capture ? WORD[b.capture.type] : 'one'} on that side.`, (_h, v) => `After ${v} there was nobody left who could do it.`],
  threshold: [(h) => `${h} could already see the edge.`, (h) => `From ${h} to the end of the paper it was one step.`],
  homecoming: [(h) => `${h} went home once. This was it.`, (h) => `${h} wanted to see whether the place was still there.`],
  neverLeftHome: [(_h, v) => `${v} never got to see the rest of the paper.`, (_h, v) => `${v} was painted here, and stayed here.`, (_h, v) => `It was the only square ${v} ever knew.`],
  shield: [(h) => `${h} stood in the way, as one does.`, (h, _v, b) => `Between ${own(b)} and the red there was only ${h}.`],
  answer: [(h, v) => `${v} held the old man for one breath, until ${h} came.`],
  castle: [(_h, _v, b) => `${own(b)} moved in with a wall.`, (_h, _v, b) => `${own(b)} had the wall brought round.`],
  promotion: [
    (h, _v, b) => `Here ${h} ran out of paper, and became a ${WORD[b.promotion ?? 'q']}.`, (h) => `The day they painted ${h} again.`,
    (h) => `${h} was allowed to keep the scarf.`,
    [soon, (h, _v, b) => `${h} was a ${WORD[b.promotion ?? 'q']} for one breath.`],
  ],
  check: [(_h, _v, b) => `For a moment ${king(b)} saw red.`, (h, _v, b) => `${h} had only wanted to say good evening to ${king(b)}.`],
  offering: [
    (h) => `${h} went there knowing. That is the brushstroke everyone asks about.`, (h) => `${h} was given away here. It didn’t look like a gift.`,
    (h, _v, b) => `${h} went to ${b.to} and stayed there.`, (h) => `Nobody had asked ${h} to do that.`,
  ],
  journey: [(h) => `${h} had walked all this way.`],
  ending: [
    (h) => `And then ${h} set down the brush.`, () => 'There was one stroke missing. This was it.', (h) => `${h} came last. After that nobody moved.`,
    (h, _v, b) => `The last line of the figures goes to ${b.to}. ${h} drew it.`, (_h, _v, b) => `This is where ${king(b)} looked up.`,
  ],
};
/** True of any scene, for a kind that has nothing left to say. There are more of these than scenes in a film. */
const ANY: Line[] = [
  [(b) => !!b.capture, (h, v) => `${h} and ${v} met only this once.`],
  [(b) => !!b.capture, (_h, v) => `If you look for ${v}, look in the landscape.`],
  [(b) => !!b.capture, (_h, v, b) => `The stain on ${b.capture!.square} is ${v}.`],
  [(b) => !!b.capture, (_h, v) => `Up to here ${v} was somebody.`],
  (h, _v, b) => `The line to ${b.to} is still there, if one tilts the paper. ${h} left it.`,
  (h, _v, b) => `${h}, on ${b.to}. The ink was wet all evening.`,
  (h) => `Here the brush followed ${h}.`,
  (_h, _v, b) => `There were ${b.left > 12 ? 'still many' : `only ${count(b.left)}`} of them on the paper then.`,
  (h) => `Most of what is known about ${h} is this.`,
  (h, _v, b) => `Somebody has written ${b.to} in the margin here, and nothing else. It must have been ${h}.`,
  () => 'The painter would have stopped here to look.',
];
/** All captions of a film at once, so that no sentence comes twice in it. */
export function caption(m: Moment, beats: readonly Beat[]): string {
  const used = new Set<Line>();
  const scenes = keyMoments(beats);
  for (const o of scenes.some((s) => s.ply === m.ply && s.why === m.why) ? scenes : [m]) {
    const b = beats[o.ply - 1];
    const mine = o.ply === m.ply;
    if (!b) continue;
    if (o.why === 'ending' && b.end?.kind !== 'checkmate') {
      if (mine) return b.end ? 'After this there was nothing left to paint.' : 'Here they stopped.';
      continue;
    }
    const free = (all: Line[]) => all.filter((l) => !used.has(l) && holds(l, b, beats));
    // What became of somebody is worth more than what one can always say.
    const own = free(AFTER[o.why] ?? []);
    const told = own.filter((l) => typeof l !== 'function');
    const all = told.length && o.why !== 'opening' ? told : own.length ? own : free(ANY);
    const l = all[Math.floor(rng(`${beats.map((q) => q.san).join('')}${o.ply}${o.why}`)() * all.length)] ?? ANY[4]!;
    used.add(l);
    if (mine) return upper(says(l)(called(b.id), b.capture ? called(b.capture.id) : '', b, beats));
  }
  return 'Here they stopped.';
}

export function epilogue({ winner, reason }: Result, beats: readonly Beat[]): { title: string; text: string } {
  const r = rng(beats.map((b) => b.san).join('') + reason);
  const pick = (all: { title: string; text: string }[]) => { const e = all[Math.floor(r() * all.length)]!; return { title: upper(e.title), text: upper(e.text) }; };
  const last = beats.at(-1);
  const fallen = beats.filter((b) => b.capture).length;
  const hill = fallen === 0 ? 'Nobody had to become a hill for it.' : fallen === 1 ? 'One of them is in the landscape now.' : `${fallen > 12 ? 'Most' : upper(count(fallen))} of them are in the landscape now.`;
  if (!winner) {
    if (reason === 'stalemate') return pick([
      { title: 'Nowhere to put the brush', text: `An old man stands on dry paper with wet ink all round him. Nobody touches him, and he can’t go anywhere. They call it finished.` },
      { title: 'The last white square', text: 'There is still paper, but no step that leads there. The seal is pressed without red.' },
    ]);
    if (reason === 'repetition') return pick([
      { title: 'The same line, three times', text: 'After the third time one may call it a pattern. The seal is pressed without red.' },
      { title: 'Round and round', text: `They have walked this bit so often that it is a path. ${hill}` },
    ]);
    if (reason === 'agreement') return pick([
      { title: 'Enough', text: `Both put the brush down at the same moment. ${hill}` },
      { title: 'Two old men bow', text: 'Neither wanted the last stroke, so they made it together. It is a little pale. It holds.' },
    ]);
    return pick([
      { title: 'It dried by itself', text: `Nobody painted the last stroke. One day it was simply there. ${hill}` },
      { title: 'A quiet scroll', text: 'The brushes are washed. There is no red on this one, one has to tilt it to the light.' },
    ]);
  }
  const lost = winner === 'w' ? NAMES.b.k.e! : NAMES.w.k.e!;
  if (reason === 'resign') return pick([
    { title: 'He finished it himself', text: `${lost} bowed, went up into the hills, and became the line that was missing. His place on the paper is still a little warm.` },
    { title: 'The old man has gone', text: `He did not wait for the last stroke. He was the last stroke. ${hill}` },
  ]);
  if (reason === 'timeout') return pick([
    { title: 'The ink has dried', text: `${lost} was still thinking. The brush was not.` },
    { title: 'Too long over the paper', text: `Nobody struck ${lost}. The water in the bowl was gone, that was all.` },
  ]);
  const hero = last ? called(last.id) : 'somebody';
  return pick([
    { title: 'The scroll is finished', text: `${hero} did it. ${lost} lay down on his side, and with the ink that was left somebody drew the mountain to its end.` },
    { title: 'The mountain has its other side', text: `It took ${beats.length > 1 ? `${Math.ceil(beats.length / 2)} moves and ` : ''}one old man. ${hill}` },
    { title: 'One seal, pressed once', text: `${lost} looked up, saw ${hero}, and gave way. The painter would not have dared that line.` },
  ]);
}
