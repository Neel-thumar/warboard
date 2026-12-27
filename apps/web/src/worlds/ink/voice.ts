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

type Say = (h: string, v: string, b: Beat) => string;
const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n: number) => COUNT[n] ?? 'many';
const king = (b: Beat) => (b.color === 'w' ? 'the old man in black' : 'the old man in white');
const own = (b: Beat) => (b.color === 'w' ? 'the old man in white' : 'the old man in black');

/** The first that applies and still has a line wins. The number is how often it speaks at all. */
const TELL: [string, (b: Beat) => boolean, number, Say[]][] = [
  ['first', (b) => b.ply === 1, 1, [
    (h) => `${h} takes the first step. The paper is very white.`,
    (h) => `Somebody has to begin. It is ${h}.`,
    (h) => `${h} goes first, and does not look back.`,
    () => 'The first line. It can’t be taken back; it is ink.',
  ]],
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
  ]],
  ['double', (b) => b.facts.includes('doubleCheck'), 1, [
    (_h, _v, b) => `${king(b)} is held by two at once. The seal comes down twice.`,
    () => 'Two of them have him in the same moment. One had only to step aside.',
  ]],
  ['veteran', (b) => b.facts.includes('veteran'), 1, [
    (h, v) => `${v} is the third. ${h} ties a sash, and does not talk about it.`,
    (h) => `Three have gone into the water before ${h}. From now on it shows.`,
    (h) => `${h} has a sash now. Nobody asked for it.`,
  ]],
  ['blood', (b) => b.facts.includes('firstBlood'), 1, [
    (_h, v) => `${v} was here a moment ago. The paper remembers everything, it is made for that.`,
    (h, v) => `${h} takes ${v}. So it is that kind of picture.`,
    (_h, v) => `The first water. ${v} runs out over the edge of the square and becomes something else.`,
    (_h, v) => `Now it has begun. ${v} grows up there, if you look.`,
  ]],
  ['passing', (b) => !!b.capture?.enPassant, 1, [
    (h, v) => `${h} only walked past. ${v} was gone from the wind of it.`,
    (h, v) => `${v} went two steps to be safe. ${h} hardly touched him.`,
  ]],
  ['revenge', (b) => b.facts.includes('revenge') && !!b.avenges, 0.9, [
    (h, v, b) => `${v} took ${called(b.avenges!)}. ${h} had not forgotten.`,
    (h, _v, b) => `That was for ${called(b.avenges!)}. ${h} would never say so.`,
    (_h, v, b) => `${called(b.avenges!)} and ${v} are in the same landscape now.`,
    (h, v, b) => `${called(b.avenges!)}, then ${v}. ${h} wipes the brush.`,
  ]],
  ['giant', (b) => b.facts.includes('giantFalls'), 0.9, [
    (h, v) => `${v} did not look down. ${h} was down there.`,
    (h, v) => `${h}, of all people. ${v} leaves a very large stain.`,
    (h, v) => `${v} falls, and ${h} seems more surprised than anyone.`,
  ]],
  ['siege', (b) => b.facts.includes('siege'), 0.8, [
    (_h, _v, b) => `${count(b.fallenHere)} have gone into this one square. It will never be quite dry.`,
    (_h, _v, b) => `Again ${b.to}. The paper is getting thin there.`,
    () => 'Always the same place. As if something were buried under it.',
  ]],
  ['castle', (b) => !!b.castle, 0.9, [
    (_h, _v, b) => `${own(b)} moves house. The wall walks round him and shuts the door.`,
    (_h, _v, b) => `${own(b)} and ${called(b.castle!.rookId)} share one line of ground now.`,
    (_h, _v, b) => `${called(b.castle!.rookId)} has waited all this time to be of use.`,
    () => 'A wall jumps over an old man. It is allowed once.',
  ]],
  ['walks', (b) => b.facts.includes('kingWalks'), 0.9, [
    (_h, _v, b) => `${own(b)} has gone out without his coat.`,
    (_h, _v, b) => `${own(b)} walks where he has no business. He seems to like it.`,
  ]],
  ['kind', (b) => b.facts.includes('lastOfKind') && b.capture?.type !== 'q', 0.8, [
    (_h, v, b) => `${v} was the last ${WORD[b.capture!.type]} of ${SIDES[b.capture!.id[0] as Color]}.`,
    (_h, v, b) => `With ${v} goes the last ${WORD[b.capture!.type]} on that side. One hears it.`,
  ]],
  ['threshold', (b) => b.facts.includes('threshold'), 0.8, [
    (h) => `${h} can see the edge of the paper from there.`,
    (h) => `One step of paper is left in front of ${h}.`,
    (h) => `${h} has come very far for somebody with such short legs.`,
  ]],
  ['home', (b) => b.facts.includes('homecoming'), 0.8, [
    (h) => `${h} is back where it was painted. The place has kept its shape.`,
    (h) => `${h} comes home. Nothing has been moved.`,
  ]],
  ['hush', (b) => b.facts.includes('longHush'), 1, [
    () => 'Nobody has fallen for a long time. The water is drying in the bowl.',
    () => 'So quiet that one can hear the paper.',
    () => 'They go round each other like two people in a small kitchen.',
  ]],
  ['stand', (b) => b.facts.includes('lastStand'), 0.9, [
    (_h, _v, b) => `${count(b.left)} are left. There is a lot of white between them.`,
    () => 'More of them are up in the hills now than down here.',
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
    (_h, v) => `${v} never took a step. Now it’s all the way up there.`,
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
  ['pawn', (b) => b.capture?.type === 'p', 0.45, [
    (_h, v) => `${v} is a reed now. It bends well.`,
    (h, v) => `${h} meets ${v}. It is a short acquaintance.`,
    (_h, v) => `There was a drop of water, and there was ${v}.`,
    (_h, v) => `Goodbye, ${v}.`,
    (_h, v) => `${v} had a scarf like the others.`,
  ]],
  ['horse', (b) => b.capture?.type === 'n', 0.8, [
    (_h, v) => `${v} lies down and is a hill.`,
    (_h, v) => `They will ride over ${v} one day without knowing.`,
    (h, v) => `${h} stops ${v}. The mane goes on for a little.`,
  ]],
  ['pilgrim', (b) => b.capture?.type === 'b', 0.8, [
    (_h, v) => `${v} always looked a bit like a heron. There it goes.`,
    (h, v) => `${v} leaves the staff to ${h} and flies.`,
    (_h, v) => `Of ${v} there is only the bird left. Perhaps there was never more.`,
  ]],
  ['wall', (b) => b.capture?.type === 'r', 0.8, [
    (_h, v) => `${v} comes down. It makes a good mountain.`,
    (_h, v) => `It takes a lot of water to wash away ${v}.`,
  ]],
  ['dancer', (b) => b.capture?.type === 'q', 1, [
    (_h, v) => `${v} too. She lies down on the water, under the other one.`,
    () => 'There are two moons now, and one of them is wet.',
  ]],
  // Quiet moves: mostly nothing at all.
  ['early', (b) => !b.capture && b.hero.path.length === 2 && b.piece !== 'p', 0.3, [
    (h) => `${h} has been waiting for somebody to open the door.`,
    (h) => `${h} tries the paper with one foot.`,
    (h) => `${h} was still damp at the edges.`,
    (h) => `Now ${h} is in the picture too.`,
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
    () => 'Somewhere under the table the cat turns round.',
    () => 'The hill he broke off is still broken off.',
  ]],
];

const upper = (s: string) => s.replace(/^./, (c) => c.toUpperCase()).replace(/([.?!] )([a-z])/g, (_, a: string, c: string) => a + c.toUpperCase());
/** Every line of the game so far. The same moves always tell the same story, and no sentence comes twice. */
export function lines(beats: readonly Beat[]): string[] {
  const used = new Set<Say>();
  const seed = beats.slice(0, 4).map((b) => b.san).join('');
  let quiet = 9;
  return beats.map((b) => {
    if (b.end) return '';
    // One stream per beat: what is said does not depend on what comes later.
    const r = rng(`${beats[0]!.san}${b.ply > 4 ? seed : ''}${b.ply}${b.san}`);
    for (const [, fits, odds, all] of TELL) {
      if (!fits(b)) continue;
      const left = all.filter((s) => !used.has(s));
      if (!left.length) continue;
      // After a line it keeps silent for a while, unless something happened that must be said.
      if (odds < 0.9 && quiet < 1) break;
      if (r() > odds) break;
      const say = left[Math.floor(r() * left.length)]!;
      used.add(say);
      quiet = 0;
      return upper(say(called(b.id), b.capture ? called(b.capture.id) : '', b));
    }
    quiet++;
    return '';
  });
}
export const narrate = (beats: readonly Beat[]) => lines(beats).at(-1) ?? '';

const OPENINGS = [
  'He left the brush wet, and half a mountain.',
  'Somebody painted this as far as here, and went out.',
  'One hill, and the beginning of another. The rest of the paper is yours.',
  'The brush is still wet. He can’t have gone far.',
];
/** One for this visit: the story and the margin must agree on how it began. */
const begun = OPENINGS[Math.floor(Math.random() * OPENINGS.length)]!;
export const opening = () => begun;

// ---- Afterwards ------------------------------------------------------------------------------------

type Past = (h: string, v: string, b: Beat) => string;
const AFTER: Partial<Record<Moment['why'], Past[]>> = {
  opening: [(h) => `It began with ${h}.`, () => 'The paper was still white then.', (h) => `${h} went first. Somebody had to.`],
  firstBlood: [(_h, v) => `${v} was the first to become landscape.`, (h, v) => `Until ${h} met ${v}, it had only been a walk.`],
  firstQueenFall: [(_h, v) => `That night ${v} became the moon.`, (_h, v) => `${v} danced as far as here.`],
  giantFalls: [(h, v) => `${v} had not seen ${h}. People seldom did.`, (h) => `${h} told this story often, later.`],
  veteran: [(h) => `This is where ${h} got the sash.`, (h) => `The third one for ${h}, who never spoke of it.`],
  revenge: [(h, _v, b) => (b.avenges ? `${h} had been thinking of ${called(b.avenges)}.` : `${h} had not forgotten.`)],
  siege: [(_h, _v, b) => `So many fell on ${b.to} that the paper never dried there.`],
  doubleCheck: [() => 'Two held him at once. The seal came down twice.'],
  kingWalks: [(_h, _v, b) => `${own(b)} went for a walk. Nobody could stop him.`],
  kingAlone: [(_h, _v, b) => `From here on ${king(b)} was alone with the horizon.`],
  lastStand: [() => 'By then there was more paper than people.'],
  lastOfKind: [(_h, v, b) => `${v} was the last ${b.capture ? WORD[b.capture.type] : 'one'} on that side.`],
  threshold: [(h) => `${h} could already see the edge.`],
  homecoming: [(h) => `${h} went home once. This was it.`],
  shield: [(h) => `${h} stood in the way, as one does.`],
  answer: [(h, v) => `${v} held the old man for one breath, until ${h} came.`],
  castle: [(_h, _v, b) => `${own(b)} moved in with a wall.`],
  promotion: [(h, _v, b) => `Here ${h} ran out of paper, and became a ${WORD[b.promotion ?? 'q']}.`, (h) => `The day they painted ${h} again.`],
  check: [(_h, _v, b) => `For a moment ${king(b)} saw red.`, () => ''],
  capture: [(h, v) => (v ? `${h} and ${v} met only this once.` : ''), (_h, v) => (v ? `You can still find ${v}, up there.` : ''), () => ''],
  offering: [(h) => `${h} went there knowing. That is the brushstroke everyone asks about.`, (h) => `${h} was given away here. It didn’t look like a gift.`, (h, _v, b) => `${h} went to ${b.to} and stayed there.`, (h) => `Nobody had asked ${h} to do that.`],
  journey: [(h) => `${h} had walked all this way.`],
  ending: [(h) => `And then ${h} set down the brush.`, () => 'There was one stroke missing. This was it.', (h) => `${h} came last. After that nobody moved.`],
};
export function caption(m: Moment, beats: readonly Beat[]): string {
  const b = beats[m.ply - 1];
  const all = AFTER[m.why];
  if (!b || !all) return '';
  if (m.why === 'ending' && b.end?.kind !== 'checkmate') return b.end ? 'After this there was nothing left to paint.' : 'Here they stopped.';
  // Several scenes of one kind take the lines in turn; when there are none left, the picture speaks.
  const nth = keyMoments(beats).filter((o) => o.why === m.why && o.ply < m.ply).length;
  if (nth >= all.length) return '';
  const first = Math.floor(rng(`${beats.length}${beats[0]!.san}${m.why}`)() * all.length);
  return upper(all[(first + nth) % all.length]!(called(b.id), b.capture ? called(b.capture.id) : '', b));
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
