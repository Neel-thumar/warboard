/** The one who tells it: an old astronomer with cold tea and all the time there is. Has seen everything twice. Dry, and kind. */
import { keyMoments, type Beat, type Color, type Moment, type PieceSymbol, type Result } from '@chess/core';
import { rng } from '../kit/timeline';

export const WORD: Record<PieceSymbol, string> = { p: 'moon', n: 'horse', b: 'comet', r: 'tower', q: 'queen', k: 'sun' };
export const SIDES: Record<Color, string> = { w: 'the Day', b: 'the Night' };
/** The pawns' names fit their faces in pieces.ts. */
const NAMES: Record<Color, Record<PieceSymbol, Record<string, string>>> = {
  w: {
    p: { a: 'Crumb', b: 'Marble', c: 'the Twins', d: 'Old Rusty', e: 'Pebble', f: 'the Wanderer', g: 'Small Blue', h: 'Hoop' },
    n: { b: 'Early Mane', g: 'Quickstep' }, b: { c: 'the Punctual Comet', f: 'the Late Comet' }, r: { a: 'the Morning Tower', h: 'the Noon Tower' },
    q: { d: 'Lady Meridian' }, k: { e: 'the Old Sun' },
  },
  b: {
    p: { a: 'Cinder', b: 'Smudge', c: 'the Quiet Two', d: 'Little Frost', e: 'Dimple', f: 'Slant', g: 'Far Blue', h: 'Number Nine' },
    n: { b: 'Hollow Mane', g: 'Long Shadow' }, b: { c: 'the Lost Comet', f: 'the Cold Comet' }, r: { a: 'the Dusk Tower', h: 'the Midnight Tower' },
    q: { d: 'Lady Umbra' }, k: { e: 'the Dark Sun' },
  },
};
/** What it was called when it was first seen; a moon keeps its name whatever it becomes. */
const called = (id: string) => {
  const [c, t, f] = [id[0] as Color, id[1] as PieceSymbol, id[2]!], known = NAMES[c][t];
  return known[f] ?? (Object.values(known)[f > 'd' ? 1 : 0] ?? Object.values(known)[0]!);
};
const two = (id: string) => /^the (Twins|Quiet Two)$/.test(called(id));
export const character = (id: string, type: PieceSymbol) => (id[1] === 'p' && type !== 'p' ? `${called(id)}, now a ${WORD[type]}` : called(id));

/** `past` is everything up to and including this beat: while the game runs, nobody knows more than that. */
type Say = (h: string, v: string, b: Beat, past: readonly Beat[]) => string;
type If = (b: Beat, past: readonly Beat[]) => boolean;
type Line = Say | [If, Say];
const says = (l: Line) => (typeof l === 'function' ? l : l[1]);
const holds = (l: Line, b: Beat, past: readonly Beat[]) => typeof l === 'function' || l[0](b, past);
const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n: number) => COUNT[n] ?? 'many';
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const king = (b: Beat) => (b.color === 'w' ? 'the Dark Sun' : 'the Old Sun');
const own = (b: Beat) => (b.color === 'w' ? 'the Old Sun' : 'the Dark Sun');
const fell = (t: PieceSymbol) => (b: Beat) => b.capture?.type === t;
const upper = (s: string) => s.replace(/^./, (c) => c.toUpperCase()).replace(/([.?!] )([a-z])/g, (_, a: string, c: string) => a + c.toUpperCase());

/** Everybody begins with the same few moves, so the first line waits until this game has become its own. */
const COMMON = new Set(['e4', 'd4', 'c4', 'Nf3', 'e5', 'd5', 'c5', 'e6', 'c6', 'd6', 'Nf6', 'Nc6', 'Nc3']);
const BEGIN: Line[] = [
  (_h, _v, _b, past) => `${called(past[0]!.id)} moved first. I have written down the time.`,
  (h) => `There goes ${h}. I had just cleaned the lens.`,
  (h, _v, b) => `${h}, now at ${b.to}. All orbits look harmless at this distance.`,
  (h) => `Every sky begins like this. ${h} thinks it is the first time.`,
  () => 'They keep a polite distance. So did the last ones.',
  (h) => `${h} has left the chart I drew yesterday. I will draw another.`,
  () => 'Clear night, cold tea. Good conditions.',
  [(b) => b.piece === 'n', (h) => `${h} goes by the stars, not by the roads.`],
  [(b) => b.ply === 4, () => 'Four small lights have changed their place. Nobody down there will notice.'],
];
/** The first that applies and still has a line wins. The number is how often it speaks at all. */
const TELL: [string, If, number, Line[]][] = [
  ['promotion', (b) => !!b.promotion, 1, [
    (h, _v, b) => `Dust, then heat, then light. ${h} is a ${WORD[b.promotion!]} now. It usually takes ten million years.`,
    (h, _v, b) => `${count(b.hero.path.length - 1)} small steps, and ${h} catches fire. I will correct the catalogue: ${WORD[b.promotion!]}.`,
    (h) => `This is how it is done, by the way. All of them were dust like ${h} once.`,
    (h, _v, b) => `A new ${WORD[b.promotion!]}. I remember when ${h} was only a dot on the plate.`,
  ]],
  ['alone', (b) => b.facts.includes('kingAlone'), 1, [
    (_h, _v, b) => `${king(b)} has nobody left to shine on.`,
    (_h, _v, b) => `One light over there, and a great deal of dark. ${king(b)} does not seem to mind.`,
  ]],
  ['queen', (b) => b.facts.includes('firstQueenFall'), 1, [
    (_h, v) => `${v} is still falling, if you ask her. From here it is already over.`,
    (h, v) => `${h} only pushed a little. The rest was done by the thing at the edge. ${v} kept her crown on.`,
    (_h, v) => `I have seen it twice now, and I took off my glasses both times. Goodbye, ${v}.`,
    (_h, v) => `They all felt that. When somebody as heavy as ${v} goes, the whole sheet moves.`,
    (_h, v) => `${v} went round once and a half, and then she was a line. It was a very fine line.`,
    (_h, v) => `Look at the rim. ${v} will stand there for ever, a little redder every night.`,
  ]],
  ['double', (b) => b.facts.includes('doubleCheck'), 1, [
    (_h, _v, b) => `Two pulls on ${king(b)} at the same time. The sums get difficult here.`,
    () => 'Two orbits closed at once. One had only to step out of the light.',
  ]],
  ['veteran', (b) => b.facts.includes('veteran'), 1, [
    (h, v) => `${v} was the third. ${h} has a small companion now; these things collect dust.`,
    (h) => `Three have gone down before ${h}. That is enough mass to keep a moon.`,
    (h) => `${h} has caught a moon. I do not think anybody meant it as a medal.`,
  ]],
  ['blood', (b) => b.facts.includes('firstBlood'), 1, [
    (_h, v) => `${v} went in feet last. So that is what it is, at the edge.`,
    (h, v) => `${h} touched ${v}, and the dark place at the edge did the rest.`,
    (_h, v) => `There. It has noticed them. ${v} was the first to notice it.`,
    (_h, v) => `${v} became very long, then very red, then a matter of opinion.`,
    (_h, v) => `I had marked that spot as empty. I will put ${v} beside it, in pencil.`,
    (_h, v) => `The first one always takes the longest. Look, ${v} is still there, if you know where.`,
    [(b) => b.ply > 12, (h, v) => `They went round each other for a long while. Then ${h} was too near ${v}, and it was gravity after that.`],
    [(b) => b.ply < 6, (_h, v) => `So early in the evening. ${v} had hardly risen.`],
    [(b) => b.piece === 'p' && b.capture?.type === 'p', (h, v) => `Two small moons met. ${h} is still here. ${v} is on the way.`],
  ]],
  ['passing', (b) => !!b.capture?.enPassant, 1, [
    (h, v) => `${h} only passed in front. When it was light again, ${v} was not there.`,
    (h, v) => `An eclipse, quite a short one. ${h} came out of it. ${v} did not.`,
  ]],
  ['revenge', (b) => b.facts.includes('revenge') && !!b.avenges, 0.85, [
    (_h, v, b) => `${v} was on my list, beside the name of ${called(b.avenges!)}.`,
    (h, v, b) => `First ${called(b.avenges!)}, then ${v}. Things out there come round. ${h} came round.`,
    (h, _v, b) => `${h} used to share an orbit with ${called(b.avenges!)}. I say no more.`,
    (h, v, b) => `The light of ${called(b.avenges!)} had only just arrived when ${h} set out for ${v}.`,
    (_h, v, b) => `${v} and ${called(b.avenges!)} are in the same column of the catalogue now.`,
    (h, v, b) => `Old light: ${v}, taking ${called(b.avenges!)}. New light: ${h}.`,
    (h, _v, b) => `Somebody remembered ${called(b.avenges!)}. It was ${h}.`,
    (_h, v, b) => `What ${v} did to ${called(b.avenges!)} has come back, as most orbits do.`,
  ]],
  ['giant', (b) => b.facts.includes('giantFalls'), 0.9, [
    (h, v) => `${v} was much the larger body. ${h} was much the nearer one.`,
    (h, v) => `Size is no protection. I tell my students so, and now I can tell them about ${h} and ${v}.`,
    (h, v) => `A pebble can move ${v}, if it comes at the right moment. ${h} did.`,
    (h, v) => `${h} looks round to see who did that to ${v}.`,
  ]],
  ['siege', (b) => b.facts.includes('siege'), 0.8, [
    (_h, _v, b) => `${count(b.fallenHere)} have gone from ${b.to}. I have given the place a name of its own.`,
    (_h, _v, b) => `Again ${b.to}. Some places are simply heavier than others.`,
    (_h, _v, b) => `My pencil has made a hole in the chart at ${b.to}.`,
  ]],
  ['castle', (b) => !!b.castle, 0.9, [
    (_h, _v, b) => `${own(b)} and ${called(b.castle!.rookId)} go once round each other. A double star, for a moment.`,
    (_h, _v, b) => `They change places without letting go. ${own(b)} is behind a wall now.`,
    (_h, _v, b) => `Two bodies, one middle. ${called(b.castle!.rookId)} took the outside.`,
  ]],
  ['walks', (b) => b.facts.includes('kingWalks'), 0.9, [
    (_h, _v, b) => `${own(b)} has left the middle of things. The others will have to work out what they are going round.`,
    (_h, _v, b) => `I have never seen ${own(b)} so far from home. I have opened a new page.`,
  ]],
  ['kind', (b) => b.facts.includes('lastOfKind') && b.capture?.type !== 'q', 0.8, [
    (_h, v, b) => `${v} was the last ${WORD[b.capture!.type]} on that side of the sky.`,
    (_h, v, b) => `No more ${WORD[b.capture!.type]}s over there. ${v} closed the list.`,
  ]],
  ['threshold', (b) => b.facts.includes('threshold'), 0.8, [
    (h) => `${h} feels warm at the edges. One more step and I will need the dark glass.`,
    (h) => `${h} has nearly crossed the whole chart, and on foot.`,
  ]],
  ['home', (b) => b.facts.includes('homecoming'), 0.8, [
    (h) => `${h} is back where I first found it. Periodic, then. I will note the period.`,
    (h) => `Out and back again. ${h} was only an orbit after all.`,
  ]],
  ['hush', (b) => b.facts.includes('longHush'), 1, [
    () => 'Nothing has fallen for a long time. This is what most of the sky does, most of the time.',
    () => 'They circle. I have had time to make new tea, and to let it get cold.',
    () => 'So still that I checked whether the clockwork was running.',
  ]],
  ['stand', (b) => b.facts.includes('lastStand'), 0.9, [
    (_h, _v, b) => `${count(b.left)} lights left. One can see the lines between them better now.`,
    () => 'There is more night than anything else now. There always was.',
  ]],
  ['answer', (b) => b.facts.includes('answer'), 0.7, [
    (h, v) => `${v} had closed an orbit round the sun. ${h} opened it again.`,
    (h, v) => `It was tight for a breath. Then ${h}, and no more ${v}.`,
  ]],
  ['shield', (b) => b.facts.includes('shield'), 0.75, [
    (h, _v, b) => `${h} steps before ${own(b)}. Somebody has to be the moon.`,
    (h) => `${h} stands in the line. A small eclipse, on purpose.`,
  ]],
  ['kingtakes', (b) => !!b.capture && b.piece === 'k', 0.8, [
    (_h, v, b) => `${v} came too near ${own(b)}. One forgets that he is also hot.`,
    (_h, v, b) => `${own(b)} did it himself, slowly. ${v} had time to think.`,
  ]],
  ['check', (b) => !!b.check, 0.55, [
    (_h, _v, b) => `An orbit closes round ${king(b)}.`,
    (h, _v, b) => `${h} has a clear line of sight to ${king(b)}.`,
    (_h, _v, b) => `${king(b)} feels a pull.`,
    () => 'Something has him by the edge.',
    (h, _v, b) => `${h} and ${king(b)}, with nothing but dark between them.`,
  ]],
  ['escape', (b) => b.facts.includes('escape'), 0.35, [
    (_h, _v, b) => `${own(b)} moves one place. In his case that is news.`,
    () => 'He steps out of the ring, and it goes on without him for a little.',
  ]],
  ['stayed', (b) => b.facts.includes('neverLeftHome'), 0.6, [
    (_h, v) => `${v} never left the place where I found it. Until now.`,
    (h, v) => `${v} was a fixed star, or thought so. Then ${h}.`,
  ]],
  ['back', (b) => b.facts.includes('recapture'), 0.45, [
    (h, v) => `${v} had the place for one turn of the wheel. Then ${h}.`,
    (h) => `${h} was already on the way. Light is slow, that is all.`,
    () => 'One after the other into the same dark. I count twice, to be sure.',
  ]],
  ['far', (b) => !!b.capture && (b.victim?.path.length ?? 0) >= 6, 0.8, [
    (_h, v, b) => `${count(b.victim!.path.length - 1)} positions of ${v} in my book. The next line stays empty.`,
    (_h, v) => `I had followed ${v} all evening.`,
  ]],
  ['pawn', fell('p'), 0.42, [
    (_h, v) => `${v} was small, and I had it down as important anyway.`,
    (h, v) => `${h} met ${v}. One small light less, or one more, depending where you look.`,
    (_h, v) => `Of ${v} there is a mark on the chart. That is more than most get.`,
    (_h, v) => `Goodbye, ${v}. You were never late.`,
    (_h, v) => `I will leave the name of ${v} where it is.`,
  ]],
  ['horse', fell('n'), 0.8, [
    (_h, v) => `${v} goes back to being only stars, with lines somebody imagined.`,
    (h, v) => `${h} has taken ${v} apart. One can still see the horse, if one was told.`,
  ]],
  ['comet', fell('b'), 0.8, [
    (_h, v) => `${v} will not come round again. I had promised it to my grandchildren.`,
    (_h, v) => `A comet knows how to leave. ${v} did it well.`,
  ]],
  ['tower', fell('r'), 0.8, [
    (_h, v) => `${v} is down. Somebody up there was looking back at me, I always thought.`,
    (_h, v) => `They have put out the lamp in ${v}.`,
  ]],
  ['dancer', fell('q'), 1, [
    (_h, v) => `${v} too. There are two of them at the rim now, not speaking to each other.`,
    (_h, v) => `The second time is not easier. ${v} went the same way round.`,
  ]],
  ['early', (b) => !b.capture && b.hero.path.length === 2 && b.piece !== 'p', 0.28, [
    (h) => `${h} rises.`,
    (h, _v, b) => `First sighting of ${h} at ${b.to}.`,
    (h) => `And there is ${h}, exactly where I had not looked.`,
    (h) => `${h} has come out from behind the others. The seeing is good tonight.`,
    (h) => `${h} moves off. The place it had stays dark for a while.`,
  ]],
  ['worn', (b) => !b.capture && b.hero.path.length >= 7, 0.4, [
    (h, _v, b) => `${h} for the ${nth(b.hero.path.length - 1)} time. I have started a second page.`,
    (h) => `${h} gets about. The chart is mostly ${h} by now.`,
  ]],
  ['still', (b) => !b.capture, 0.07, [
    (h) => `${h} shifts a little. So does everything, always.`,
    () => 'A satellite went by. It did not stop.',
    () => 'Somewhere a dog barks at the moon. The moon has other worries.',
    () => 'I have wound the clock. It is the only thing here that needs me.',
    () => 'The dome creaks when it gets colder. It is getting colder.',
  ]],
];

/** Every line of the game so far. The same moves always tell the same story, and no sentence comes twice. */
export function lines(beats: readonly Beat[]): string[] {
  const used = new Set<Line>();
  let quiet = 9, begun = false, moves = '';
  return beats.map((b, i) => {
    moves += b.san;
    if (b.end) return '';
    const past = beats.slice(0, i + 1), r = rng(moves), free = (all: Line[]) => all.filter((l) => !used.has(l) && holds(l, b, past));
    const tell = (all: Line[]) => {
      const left = free(all);
      if (!left.length) return '';
      const l = left[Math.floor(r() * left.length)]!;
      used.add(l); quiet = 0; begun = true;
      return tidy(says(l)(called(b.id), b.capture ? called(b.capture.id) : '', b, past), b);
    };
    if (!begun && b.ply <= 4 && !b.capture && !b.check && (b.ply === 4 || !COMMON.has(b.san))) return tell(BEGIN);
    for (const [, fits, odds, all] of TELL) {
      if (!fits(b, past) || !free(all).length) continue;
      // After a line there is silence for a while, unless something happened that must be said.
      if ((odds < 0.9 && quiet < 1) || r() > odds || (b.ply < 4 && odds < 0.9)) break;
      return tell(all);
    }
    quiet++;
    return '';
  });
}
/** Two of the moons are double: they need the plural. Their own sentences are kept simple enough for this. */
const PLURAL: [RegExp, string][] = [['was', 'were'], ['is', 'are'], ['has', 'have'], ['goes', 'go'], ['went', 'went'], ['feels', 'feel'], ['looks', 'look'], ['steps', 'step'], ['stands', 'stand'], ['rises', 'rise'], ['moves', 'move'], ['shifts', 'shift'], ['gets', 'get'], ['thinks', 'think'], ['comes', 'come'], ['had', 'had'], ['does', 'do']].map(([a, b]) => [new RegExp(`(the Twins|the Quiet Two)( only| also| still)? ${a}\\b`, 'gi'), `$1$2 ${b}`]);
function tidy(text: string, b: Beat) {
  let t = text;
  if (two(b.id) || (b.capture && two(b.capture.id)) || (b.avenges && two(b.avenges))) for (const [a, to] of PLURAL) t = t.replace(a, to);
  return upper(t);
}
export const narrate = (beats: readonly Beat[]) => lines(beats).at(-1) ?? '';
export const opening = () => 'I have been watching these two for a long time. Take the warm chair.';

// ---- Afterwards ------------------------------------------------------------------------------------
/** Now the whole game is known, so what is said of somebody must fit what became of them. */
const fate = (b: Beat, all: readonly Beat[]) => all.find((o) => o.ply > b.ply && o.capture?.id === b.id);
const lives: If = (b, all) => !fate(b, all);
const soon: If = (b, all) => { const f = fate(b, all); return !!f && f.ply - b.ply <= 2; };
const AFTER: Partial<Record<Moment['why'], Line[]>> = {
  opening: [
    (h) => `The first entry that night was ${h}.`, (h, _v, b) => `It began with ${h}, and with a small step to ${b.to}.`,
    [lives, (h) => `${h} moved first, and was still shining when I closed the dome.`],
    [(b, all) => !!fate(b, all), (h) => `${h} moved first, and did not see the morning.`],
  ],
  firstBlood: [
    (_h, v) => `${v} was the first to find out what stood at the edge.`, (_h, v) => `Until ${v}, I had taken the dark place for a fault in the glass.`,
    (_h, v, b) => `At ${b.capture!.square} it began to pull. It was ${v} who felt it first.`,
    [soon, (h, v) => `${h} took ${v}, and had very little time to think about it.`],
  ],
  firstQueenFall: [(_h, v) => `This is the plate with ${v} on it. I do not show it often.`, (_h, v) => `${v} went, and everything moved a little.`, (_h, v) => `She is still there at the rim. Time is slow for ${v} now.`],
  giantFalls: [
    (h, v) => `Nobody had worked out what ${h} could do to ${v}. It was a small sum.`, (h, v) => `${v} was the brighter. ${h} was the closer.`,
    [lives, (h, v) => `${h} spoke about ${v} for years.`], [soon, (h, v) => `The great hour of ${h}, who met ${v}. It was a short hour.`],
  ],
  veteran: [(h) => `Here ${h} caught a moon.`, (h) => `After the third, ${h} never travelled alone.`],
  revenge: [
    (h, v, b) => (b.avenges ? `${v} had put out ${called(b.avenges)}. ${h} had written it down.` : `${h} had written it down.`),
    (h, _v, b) => (b.avenges ? `That was for ${called(b.avenges)}. ${h} denied it.` : `${h} denied everything.`), (_h, v) => `What ${v} had started came round again.`,
  ],
  siege: [(_h, _v, b) => `So many went from ${b.capture?.square ?? b.to} that the needle still shakes there.`, (_h, v) => `${v} was not the first to vanish in that place.`],
  doubleCheck: [() => 'Two pulls at once. I checked the figures in the morning. They were right.'],
  kingWalks: [(_h, _v, b) => `${own(b)} went out by himself. The planets were not told.`, (_h, _v, b) => `The night ${own(b)} moved.`],
  kingAlone: [(_h, _v, b) => `From here on ${king(b)} had the dark to himself.`],
  lastStand: [() => 'By then one could count them without a glass.'],
  lastOfKind: [(_h, v, b) => `${v} was the last ${b.capture ? WORD[b.capture.type] : 'one'} on that side.`],
  threshold: [(h) => `${h} was already warm here. One could feel it through the glass.`],
  homecoming: [(h) => `${h} came home once. I had the period wrong by a day.`],
  neverLeftHome: [(_h, v) => `${v} had only one place in the sky, and this was it.`, (_h, v) => `I never saw ${v} move at all.`],
  shield: [(h, _v, b) => `Between ${own(b)} and the dark there was only ${h}.`],
  answer: [(h, v) => `${v} held on to the sun for one breath, until ${h} came.`],
  castle: [(_h, _v, b) => `${own(b)} and ${called(b.castle?.rookId ?? b.id)} went once round each other here.`, (_h, _v, b) => `${own(b)} found a wall to stand behind.`],
  promotion: [
    (h, _v, b) => `This is where ${h} lit up. A ${WORD[b.promotion ?? 'q']}, of all things.`, (h) => `Everybody remembers where they stood when ${h} caught fire.`,
    [soon, (h) => `${h} burned for one breath. Very bright.`],
  ],
  check: [(_h, _v, b) => `For a moment something had hold of ${king(b)}.`, (h, _v, b) => `${h} looked straight at ${king(b)} here.`],
  offering: [(h, _v, b) => `${h} went to ${b.to}, and knew the sums. One does not see that twice.`, (h) => `${h} let go here. It took me years to understand why.`, (h) => `They still ask me about ${h}. I still have no better word than brave.`],
  journey: [(h) => `${h} had crossed half the sky by then.`],
  ending: [
    (h) => `${h} was the last to move. Then it opened.`, (_h, _v, b) => `This is the last I saw of ${king(b)}. He took his time.`,
    (h, _v, b) => `The last line in the book: ${h}, ${b.to}. After that I only watched.`,
  ],
};
/** True of any scene, for a kind that has nothing left to say. There are more of these than scenes in a film. */
const ANY: Line[] = [
  [(b) => !!b.capture, (h, v) => `${h} and ${v}, on one plate. There is no second.`],
  [(b) => !!b.capture, (_h, v) => `The mark on the chart just here is ${v}.`],
  [(b) => !!b.capture, (_h, v) => `The light of ${v} is still on its way to somebody.`],
  [(b) => !!b.capture, (_h, v, b) => `At ${b.capture!.square} I have written ${v}, and the hour.`],
  (h, _v, b) => `${h}, at ${b.to}. Seeing: good. Tea: cold.`,
  (h) => `I made a note about ${h} here, and cannot read it.`,
  (h, _v, b) => `If you hold the chart against the lamp, you can see ${h} go to ${b.to}.`,
  (_h, _v, b) => `There were ${b.left > 12 ? 'still many' : `only ${count(b.left)}`} of them up at that hour.`,
  (h) => `Here I stopped writing for a while, and only looked at ${h}.`,
  (h) => `Most of what we know about ${h} comes from this night.`,
  () => 'I have seen this plate many times. It is still a good one.',
];
/** All captions of a film at once, so that no sentence comes twice in it. */
export function caption(m: Moment, beats: readonly Beat[]): string {
  const used = new Set<Line>(), scenes = keyMoments(beats), seed = beats.map((q) => q.san).join('');
  for (const o of scenes.some((s) => s.ply === m.ply && s.why === m.why) ? scenes : [m]) {
    const b = beats[o.ply - 1], mine = o.ply === m.ply;
    if (!b) continue;
    if (o.why === 'ending' && b.end?.kind !== 'checkmate') { if (mine) return b.end ? 'After this nothing more could happen, and nothing did.' : 'Here the clouds came in.'; continue; }
    const free = (all: Line[]) => all.filter((l) => !used.has(l) && holds(l, b, beats)), mineOwn = free(AFTER[o.why] ?? []), told = mineOwn.filter((l) => typeof l !== 'function');
    const all = told.length && o.why !== 'opening' ? told : mineOwn.length ? mineOwn : free(ANY), l = all[Math.floor(rng(`${seed}${o.ply}${o.why}`)() * all.length)] ?? ANY[4]!;
    used.add(l);
    if (mine) return tidy(says(l)(called(b.id), b.capture ? called(b.capture.id) : '', b, beats), b);
  }
  return 'Here the clouds came in.';
}

/** Short: one line of title, two of text. */
export function epilogue({ winner, reason }: Result, beats: readonly Beat[]): { title: string; text: string } {
  const r = rng(beats.map((b) => b.san).join('') + reason), last = beats.at(-1), fallen = beats.filter((b) => b.capture).length;
  const pick = (all: { title: string; text: string }[]) => { const e = all[Math.floor(r() * all.length)]!; return { title: upper(e.title), text: upper(e.text) }; };
  const list = fallen === 0 ? 'Nothing fell tonight.' : fallen === 1 ? 'One name to add to the catalogue.' : `${upper(count(fallen))} names to add to the catalogue.`;
  if (!winner) {
    if (reason === 'stalemate') return pick([
      { title: 'Nowhere left to fall', text: 'He is not held, and he cannot move. It happens to very old stars. They simply stay.' },
      { title: 'A point of balance', text: 'Every pull has another against it. One could put a cup down there.' },
    ]);
    if (reason === 'repetition') return pick([{ title: 'Three times round', text: 'I noted the period and went to bed. They were still at it.' }, { title: 'It is an orbit', text: `The third time one may call it a law. ${list}` }]);
    if (reason === 'agreement') return pick([{ title: 'A stable pair', text: `They have found the distance at which it holds. ${list}` }, { title: 'Day and Night', text: 'Neither without the other. We knew that, but it is good to have it checked.' }]);
    if (reason === 'material') return pick([{ title: 'Too little to burn', text: 'What is left cannot light a fire any more. It will be a clear, quiet sky.' }]);
    if (reason === 'fifty-move') return pick([{ title: 'Nothing falls any more', text: 'Fifty times round, and nothing was lost. The book calls that finished.' }]);
    return pick([{ title: 'Two lights, far apart', text: `It ends without a winner. ${list}` }]);
  }
  const loser: Color = winner === 'w' ? 'b' : 'w', lost = called(`${loser}ke1`), won = SIDES[winner];
  if (reason === 'resign') return pick([
    { title: 'A sunset', text: `${lost} went down by himself, and it was a good colour. He has done it before.` },
    { title: 'He knew the hour', text: `${lost} looked at the sky and did not need me to explain it. ${list}` },
  ]);
  if (reason === 'timeout') return pick([
    { title: 'The last degree', text: `It got late, and then it got cold. ${lost} still had an idea.` },
    { title: 'Out of time', text: 'Even suns have only so much. The lamps go out one by one, and nobody is to blame.' },
  ]);
  const hero = last ? called(last.id) : 'Somebody';
  return pick([
    { title: 'Beyond the horizon', text: `${hero} came close, and the sheet gave way. ${lost} went last, and slowly. There is one star more.` },
    { title: 'One more star', text: `I counted twice. ${won} has the sky, and there is one light in it that was not there before.` },
    { title: 'And then it was quiet', text: `${lost} is still falling, by his own clock. ${list}` },
  ]);
}

/** What is said when the sky itself is touched. */
export const inSky = {
  hole: ['Please do not lean on that.', 'It is not a thing. It is where the things went.', 'It turns only while something happens. I have the same habit.'],
  rim: (id: string) => upper(`${called(id)}. ${two(id) ? 'Still falling, by their' : 'Still falling, by its'} own clock. Nobody has ever been seen to arrive.`),
  first: 'It took that. It will take anything, once.',
  gift: 'That is not possible. It has given something back.',
  egg: 'An egg cup. With an egg. It must have come from quite another war.',
  moon: 'You have pushed too hard. That one had been going round since before breakfast.',
  comet: 'There you are. Seventy-six years, and I nearly made tea.',
  figure: (name: string) => `${upper(name)}. People always see something, if they wait and join the dots.`,
  again: (name: string) => `Yes, that is still ${name}.`,
  wrong: 'One begins with the first. That is what the first is for.',
  eclipse: 'For once they stand in the same place. Do not look without a glass.',
};
