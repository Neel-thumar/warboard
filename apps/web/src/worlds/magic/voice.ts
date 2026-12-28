/** The one who tells it has swept this cellar for years. Nothing surprises them; they only wish somebody would write it down. */
import { keyMoments, type Beat, type Color, type Moment, type PieceSymbol, type Result } from '@chess/core';
import { rng } from '../kit/timeline';
import { becomes, crowned } from './lore';
import type { Kind } from './things';

export const WORD: Record<PieceSymbol, string> = { p: 'apprentice', n: 'horse', b: 'mage', r: 'tower', q: 'witch', k: 'old sorcerer' };
export const SIDES: Record<Color, string> = { w: 'the Chalk', b: 'the Soot' };
const NAMES: Record<Color, Record<PieceSymbol, Record<string, string>>> = {
  w: {
    p: { a: 'Pim', b: 'Odd', c: 'Tansy', d: 'Wick', e: 'Bellwether', f: 'Thimble', g: 'Fenn', h: 'Little Moss' },
    n: { b: 'Quicklime', g: 'Snowdrop' }, b: { c: 'Father Pumice', f: 'Doctor Marl' }, r: { a: 'the North Tower', h: 'the Well Tower' },
    q: { d: 'Madame Alabaster' }, k: { e: 'old Whitlow' },
  },
  b: {
    p: { a: 'Smudge', b: 'Nettle', c: 'Cinder', d: 'Damson', e: 'Tallowby', f: 'Grub', g: 'Sloe', h: 'Ink Nell' },
    n: { b: 'Bramble', g: 'Clinker' }, b: { c: 'Brother Pitch', f: 'Doctor Umber' }, r: { a: 'the Chimney Tower', h: 'the Coal Tower' },
    q: { d: 'Madame Belladonna' }, k: { e: 'old Mortimer' },
  },
};
const called = (id: string) => {
  const [c, t, f] = [id[0] as Color, id[1] as PieceSymbol, id[2]!], known = NAMES[c][t];
  return known[f] ?? (Object.values(known)[f > 'd' ? 1 : 0] ?? Object.values(known)[0]!);
};
/** An apprentice keeps the name, whatever was found under the hat. */
export function character(id: string, type: PieceSymbol) { return id[1] === 'p' && type !== 'p' ? `${called(id)}, now a ${WORD[type]}` : called(id); }

const THINGS: Record<Kind, string> = { frog: 'a frog', toadstool: 'a toadstool', teacup: 'a teacup', feather: 'a feather', moth: 'a moth', turnip: 'a turnip', cloud: 'a small cloud', snail: 'a snail', key: 'a key', swan: 'a swan' };
const what = (b: Beat) => (b.capture ? THINGS[becomes(b)] : 'something');
const an = (t: PieceSymbol) => `a ${WORD[t]}`;

type Say = (h: string, v: string, b: Beat, past: readonly Beat[]) => string;
type If = (b: Beat, past: readonly Beat[]) => boolean;
type Line = Say | [If, Say];
const says = (l: Line) => (typeof l === 'function' ? l : l[1]);
const holds = (l: Line, b: Beat, past: readonly Beat[]) => typeof l === 'function' || l[0](b, past);
const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n: number) => COUNT[n] ?? 'many';
const king = (b: Beat) => (b.color === 'w' ? NAMES.b.k.e! : NAMES.w.k.e!);
const own = (b: Beat) => (b.color === 'w' ? NAMES.w.k.e! : NAMES.b.k.e!);
const kind = (...k: Kind[]): If => (b) => !!b.capture && k.includes(becomes(b));
const frogs = (all: readonly Beat[]) => all.filter((b) => b.capture && becomes(b) === 'frog').length;

const COMMON = new Set(['e4', 'd4', 'c4', 'Nf3', 'e5', 'd5', 'c5', 'e6', 'c6', 'd6', 'Nf6', 'Nc6', 'Nc3']);
const BEGIN: Line[] = [
  (h) => `${h} steps out of the chalk and looks for the page.`,
  (h) => `Nobody has said a wrong word yet. ${h} clears a throat.`,
  (h, _v, b) => `${h} tries ${b.to}. The slate is colder than it looked.`,
  (_h, _v, _b, past) => `${called(past[0]!.id)} began. That will be mentioned later.`,
  (h) => `${h} asks whether this is really allowed. The owl does not say.`,
  [(b) => b.piece === 'n', (h) => `${h} goes in at one star and comes out at another. The hooves arrive a little later.`],
  [(b) => b.ply === 4, () => 'Four moves, and everybody still has the shape they came in.'],
];

const TELL: [string, (b: Beat) => boolean, number, Line[]][] = [
  ['promotion', (b) => !!b.promotion, 1, [
    (h, _v, b) => `Under the hat, when it stops growing, there is ${an(b.promotion!)}. It still answers to ${h}.`,
    (h, _v, b) => `${count(b.hero.path.length - 1)} steps in a hat too small, and one in a hat too large. ${h} is ${an(b.promotion!)} now.`,
    (h, _v, b) => `${h} was looking for a handkerchief in there, and has found ${an(b.promotion!)}.`,
  ]],
  ['alone', (b) => b.facts.includes('kingAlone'), 1, [
    (_h, _v, b) => `${king(b)} counts his people. Then he counts the frogs.`,
    (_h, _v, b) => `${king(b)} is the only one on his side who still needs shoes.`,
  ]],
  ['queen', (b) => b.facts.includes('firstQueenFall'), 1, [
    (_h, v) => `${v} is a swan. Nobody dares to tell her that it was a mistake.`,
    (h, v) => `${h} said it very quietly. ${v} has wings now, and seems to approve.`,
    (_h, v) => `${v} leaves over the slate as if it were a lake. For a moment it is.`,
    (_h, v) => `It was going to be a frog. ${v} looked at it, and it became a swan.`,
  ]],
  ['double', (b) => b.facts.includes('doubleCheck'), 1, [(_h, _v, b) => `Two of them read aloud at once. ${king(b)} hears both.`]],
  ['veteran', (b) => b.facts.includes('veteran'), 1, [
    (h) => `Three, and all by ${h}. There are stars on the hem now.`,
    (h) => `${h} no longer needs to look at the page. That is when one should.`,
    (h) => `${h} has stars on the hem. They came by themselves.`,
  ]],
  ['blood', (b) => b.facts.includes('firstBlood'), 1, [
    [kind('frog'), (h, v) => `${h} reads the line about light. ${v} is a frog. Everybody looks at the page number.`],
    [kind('frog'), (_h, v) => `${v} is a frog. There is a silence. Then the frog says what it thinks.`],
    [kind('frog'), (h, v) => `So that is what the word means. ${h} says sorry to ${v}, who croaks.`],
    [kind('frog'), (_h, v) => `${v} looks left, then right, then down. Green.`],
    (h, v, b) => `${h} has turned ${v} into ${what(b)}. It was meant to open a window.`,
  ]],
  ['passing', (b) => !!b.capture?.enPassant, 1, [
    (h, v, b) => `${h} read it to an empty square. It flew past, and hit ${v}: ${what(b)}.`,
    (_h, v, b) => `${v} was only walking by. One can be turned into ${what(b)} that way too.`,
  ]],
  ['revenge', (b) => b.facts.includes('revenge') && !!b.avenges, 0.9, [
    (h, v, b) => `For ${called(b.avenges!)}, says ${h}, and ${v} is changed too. ${what(b)}, this time.`,
    (_h, v, b) => `${called(b.avenges!)} will want to hear about ${v}.`,
    (h, _v, b) => `${h} had put a finger on the page when ${called(b.avenges!)} went, and kept it there.`,
    (h, v, b) => `${h} and ${called(b.avenges!)} shared a bench once. ${v} did not know that.`,
    [(b, past) => becomes(b) === 'frog' && past.some((o) => o.capture?.id === b.avenges && becomes(o) === 'frog'), (_h, v, b) => `${v} and ${called(b.avenges!)} can discuss it now. They speak the same language.`],
  ]],
  ['giant', (b) => b.facts.includes('giantFalls'), 0.9, [
    (h, v, b) => `${v}, so tall, and now ${what(b)}. ${h} checks the word again.`,
    (h, v) => `${h} had to stand on tiptoe to be heard by ${v}. It was enough.`,
    [(b) => b.capture?.type === 'r', (h, _v, b) => `A tower takes a big voice. ${h} had only a small one, and got ${what(b)}.`],
  ]],
  ['siege', (b) => b.facts.includes('siege'), 0.8, [
    (_h, _v, b) => `${count(b.fallenHere)} have been changed on ${b.to} now. The slate there has stopped being surprised.`,
    (_h, _v, b) => `Again ${b.to}. Somebody should rub that sign out.`,
  ]],
  ['castle', (b) => !!b.castle, 0.9, [
    (_h, _v, b) => `${called(b.castle!.rookId)} takes the way through the cellar below the cellar. ${own(b)} walks, and complains.`,
    (_h, _v, b) => `A door in the floor, and ${own(b)} has a tower beside him. He says he always had.`,
    () => 'A tower goes down here and comes up there. The owl has seen better, but not often.',
  ]],
  ['walks', (b) => b.facts.includes('kingWalks'), 0.9, [(_h, _v, b) => `${own(b)} has gone out in his slippers.`, (_h, _v, b) => `${own(b)} is a long way from his chair, and says so.`]],
  ['kind', (b) => b.facts.includes('lastOfKind') && b.capture?.type !== 'q', 0.7, [(_h, v, b) => `${v} was the last ${WORD[b.capture!.type]} on that side. The last one is always ${what(b)}.`]],
  ['threshold', (b) => b.facts.includes('threshold'), 0.8, [
    (h) => `${h} is one step from the edge, and the hat has begun to itch.`, (h) => `${h} can see the wall of the cellar from there. And the hooks with the larger hats.`,
  ]],
  ['home', (b) => b.facts.includes('homecoming'), 0.7, [(h) => `${h} is back at the old place. The chalk outline still fits.`, (h) => `${h} comes home, and looks under the hat whether everything is there.`]],
  ['hush', (b) => b.facts.includes('longHush'), 1, [() => 'Nobody has read anything aloud for a long time. One can hear the candles.', () => 'The jars have settled. It is almost a tidy cellar.']],
  ['stand', (b) => b.facts.includes('lastStand'), 0.9, [(_h, _v, b) => `${count(b.left)} are still themselves.`]],
  ['answer', (b) => b.facts.includes('answer'), 0.7, [(h, v, b) => `${v} had the circle nearly closed. ${h} was quicker: ${what(b)}.`]],
  ['shield', (b) => b.facts.includes('shield'), 0.7, [(h, _v, b) => `${h} stands in the way of the word, so that ${own(b)} need not hear it.`, (h) => `Somebody has to stand there. ${h} has the hat for it.`]],
  ['kingtakes', (b) => !!b.capture && b.piece === 'k', 0.8, [(_h, v, b) => `${own(b)} still knows that one by heart. ${v}: ${what(b)}.`, (_h, v, b) => `At his age. ${own(b)} did not even take off his slippers for ${v}.`]],
  ['check', (b) => !!b.check, 0.55, [
    (_h, _v, b) => `The circle remembers what it is for. ${king(b)} stands in it.`, (h, _v, b) => `${h} says the first word to ${king(b)}. There are only three.`,
    (_h, _v, b) => `${king(b)} feels a draught, and it is round.`, () => 'Chalk, all the way round the old man.',
  ]],
  ['escape', (b) => b.facts.includes('escape'), 0.3, [(_h, _v, b) => `${own(b)} steps over the line. He was going to do so anyway.`, () => 'One step, and the circle is only chalk again.']],
  ['frogs', (b) => kind('frog')(b, []), 0.5, [
    (_h, v) => `${v}. A frog. One can still tell by the hat.`, (h, v) => `${h} turns the page the right way up, and there it is: frog. ${v} could have said so.`,
    (_h, v) => `${v} hops off without a word, or with one that nobody knows.`, (_h, v) => `Goodbye, ${v}. There is a warm place by the candles.`,
    [(_b, past) => frogs(past) >= 4, (_h, _v, _b, past) => `That makes ${count(frogs(past))} frogs. The owl has begun to look away on purpose.`],
    [(_b, past) => frogs(past) >= 3, (_h, v) => `The others move up a little for ${v}.`],
  ]],
  ['things', (b) => !!b.capture && !kind('frog', 'swan')(b, []), 0.6, [
    [kind('teacup'), (_h, v) => `${v} is a teacup, and full. Nobody asks of what.`], [kind('teacup'), (_h, v) => `A teacup. ${v} always was a little brittle.`],
    [kind('turnip'), (_h, v) => `${v} has become a turnip, and is taking root.`], [kind('turnip'), (h, v) => `${h} wanted something terrible. ${v} is a turnip. It is a good turnip.`],
    [kind('toadstool'), (_h, v) => `Where ${v} stood there is a toadstool now. Please do not eat ${v}.`], [kind('toadstool'), (_h, v) => `${v} feels damp, and then round on top.`],
    [kind('feather'), (_h, v) => `${v} takes it lightly.`], [kind('feather'), (_h, v) => `So little is left when one leaves out the rest. ${v}, a feather.`],
    [kind('moth'), (_h, v) => `${v} is a moth, and has seen the candle.`], [kind('moth'), (_h, v) => `Dust, two wings, and no idea what it was angry about. Good night, ${v}.`],
    [kind('cloud'), (_h, v) => `${v} is a cloud, and cries a little, and then feels better.`], [kind('cloud'), (_h, v) => `It is raining on one square. That is ${v}.`],
    [kind('snail'), (_h, v) => `${v} is a snail now. It will leave as soon as it can.`], [kind('snail'), (_h, v) => `${v} has gone indoors.`],
    [kind('key'), (_h, v) => `${v} is a key. Somewhere there must be a door that is somebody.`], [kind('key'), (_h, v) => `A key. ${v} would have liked to know what for.`],
  ]],
  ['queen2', (b) => b.capture?.type === 'q', 1, [(_h, v) => `${v} too. Two swans, and they do not greet each other.`, (_h, v) => `Another swan. ${v} is sure that she is the first.`]],
  ['early', (b) => !b.capture && b.hero.path.length === 2 && b.piece !== 'p', 0.28, [
    (h) => `${h} rubs the chalk dust off and joins in.`, (h) => `Here is ${h}. The jars rattle a little.`, (h, _v, b) => `${h} had been reading over the others’ shoulders. Now from ${b.to}.`, (h) => `${h} has brought a bookmark. It is the only one.`,
  ]],
  ['worn', (b) => !b.capture && b.hero.path.length >= 7, 0.35, [(h, _v, b) => `${h} again. ${count(b.hero.path.length - 1)} times now, and the chalk is getting short.`, (h) => `One could sweep up ${h}’s signs and have a new piece of chalk.`]],
  ['still', (b) => !b.capture, 0.07, [
    () => 'The wand has written something by itself, and crossed it out.', () => 'A page has turned. There is no wind down here.', (h) => `${h} moves, very quietly. The owl turns its head all the same.`,
    () => 'Somebody upstairs? No. Only the house.', () => 'One of the jars is watching. It is not the one with the eyes.', () => 'The master’s chair has creaked. He is not in it.',
  ]],
];
const upper = (s: string) => s.replace(/^./, (c) => c.toUpperCase()).replace(/([.?!] )([a-z])/g, (_, a: string, c: string) => a + c.toUpperCase());

/** Every line so far. The same moves tell the same story, and no sentence comes twice. */
export function lines(beats: readonly Beat[]): string[] {
  const used = new Set<Line>();
  let quiet = 9, begun = false, moves = '';
  return beats.map((b, i) => {
    moves += b.san;
    if (b.end) return '';
    const past = beats.slice(0, i + 1), r = rng(`magic${moves}`), free = (all: Line[]) => all.filter((l) => !used.has(l) && holds(l, b, past));
    const tell = (all: Line[]) => {
      const left = free(all);
      if (!left.length) return '';
      const l = left[Math.floor(r() * left.length)]!;
      used.add(l); quiet = 0; begun = true;
      return upper(says(l)(called(b.id), b.capture ? called(b.capture.id) : '', b, past));
    };
    if (!begun && b.ply <= 4 && !b.capture && !b.check && (b.ply === 4 || !COMMON.has(b.san))) return tell(BEGIN);
    for (const [, fits, odds, all] of TELL) {
      if (!fits(b) || !free(all).length) continue;
      if (odds < 0.9 && quiet < 1) break;
      if (r() > odds || (b.ply < 4 && odds < 0.9)) break;
      return tell(all);
    }
    quiet++;
    return '';
  });
}
export const narrate = (beats: readonly Beat[]) => lines(beats).at(-1) ?? '';
export const opening = () => 'The master is out until morning. The book is open, and it is the wrong page.';

// ---- Afterwards, when it is known what became of everybody ------------------------------------------
const fate = (b: Beat, all: readonly Beat[]) => all.find((o) => o.ply > b.ply && o.capture?.id === b.id);
const lives: If = (b, all) => !fate(b, all);
const soon: If = (b, all) => { const f = fate(b, all); return !!f && f.ply - b.ply <= 2; };
const later = (b: Beat, all: readonly Beat[]) => { const f = fate(b, all); return f ? what(f) : 'nothing'; };
const AFTER: Partial<Record<Moment['why'], Line[]>> = {
  opening: [
    (h) => `It began with ${h}. ${h} would like that left out.`, (h, _v, b) => `${h} went to ${b.to}, and nobody had said a word yet.`,
    [lives, (h) => `${h} went first, and kept the same shape to the end.`], [(b, all) => !!fate(b, all), (h, _v, b, all) => `${h} went first, and ended as ${later(b, all)}.`],
  ],
  firstBlood: [
    (h, v, b) => `${v} was the first. ${what(b)}. ${h} swore it had been a different word.`, (_h, v, b) => `Up to here it was homework. Then ${v} was ${what(b)}.`,
    [soon, (h, _v, b, all) => `${h} laughed about it for one move. Then: ${later(b, all)}.`],
  ],
  firstQueenFall: [(_h, v) => `${v} left as a swan. She has not written.`, (_h, v) => `It was the most beautiful mistake of the evening. ${v} thinks so too.`],
  giantFalls: [
    (h, v, b) => `${v}, and then ${what(b)}, and in front of it ${h}, out of breath.`, [lives, (h, v) => `${h} still tells everybody about ${v}. The size grows each time.`],
    [soon, (h, _v, b, all) => `${h} had one great moment here. After it came ${later(b, all)}.`],
  ],
  veteran: [(h) => `This is where the stars came to the hem of ${h}.`, (h) => `The third one for ${h}. It had begun to sound like practice.`],
  revenge: [
    (h, v, b) => (b.avenges ? `${v} had once done the same to ${called(b.avenges)}. ${h} had kept the page.` : `${h} had kept the page.`),
    (_h, v, b) => `It came back to ${v} in the end, as ${what(b)}.`,
  ],
  siege: [(_h, _v, b) => `So many were changed on ${b.capture?.square ?? b.to} that something still grows there.`, (_h, v) => `${v} was not the first on that square, and it knew what was coming.`],
  doubleCheck: [(_h, _v, b) => `Two voices, one circle, and ${king(b)} in the middle.`],
  kingWalks: [(_h, _v, b) => `${own(b)} went out in his slippers here.`, (_h, _v, b) => `Nobody could keep ${own(b)} in his chair that night.`],
  kingAlone: [(_h, _v, b) => `From here on ${king(b)} had only the frogs to talk to.`],
  lastStand: [() => 'By then the margin was fuller than the board.'],
  lastOfKind: [(_h, v, b) => `${v} was the last ${b.capture ? WORD[b.capture.type] : 'one'} over there.`, (_h, v) => `After ${v} nobody on that side knew how it was done.`],
  threshold: [(h) => `${h} could already see the hook with the larger hats.`],
  homecoming: [(h) => `${h} went back to its own chalk outline here. It still fitted.`],
  neverLeftHome: [(_h, v, b) => `${v} had never left that square, and left it as ${what(b)}.`, (_h, v) => `${v} had been going to begin tomorrow.`],
  shield: [(h, _v, b) => `${h} stood between the word and ${own(b)}.`],
  answer: [(h, v) => `${v} had the circle nearly shut. ${h} rubbed out the one who drew it.`],
  castle: [(_h, _v, b) => `${called(b.castle?.rookId ?? b.id)} took the stairs that are not there.`, (_h, _v, b) => `${own(b)} had a tower sent up from below.`],
  promotion: [
    (h, _v, b) => `The hat that ${h} had grown into. ${an(b.promotion ?? 'q')}, of all things.`, (h) => `${h} had reached the far wall, and the hat came down.`,
    [soon, (h, _v, b, all) => `${h} was ${an(b.promotion ?? 'q')} for one breath, and then ${later(b, all)}.`],
  ],
  check: [(_h, _v, b) => `The circle closed round ${king(b)} for a moment.`, (h, _v, b) => `${h} had said the first word to ${king(b)}. He pretended to be deaf.`],
  offering: [(h) => `${h} went there knowing what one becomes there.`, (h, _v, b) => `${h} took off the hat before going to ${b.to}.`],
  journey: [(h) => `${h} had walked all this way in that hat.`],
  ending: [(h, _v, b) => `The last word was ${h}’s. ${king(b)} heard it with his feet first.`, (h) => `${h} read it slowly this time, and it was right.`, (_h, _v, b) => `Here ${king(b)} looked down at himself.`],
};
const ANY: Line[] = [
  [(b) => !!b.capture, (_h, v, b) => `If you look for ${v}: ${what(b)}.`], [(b) => !!b.capture, (h, v) => `${h} has apologised to ${v} since. It is hard to tell whether it was accepted.`],
  [(b) => !!b.capture, (_h, v, b) => `On ${b.capture!.square} one can still see the sign that ${v} stood on.`], [(b) => !!b.capture, (_h, v) => `Up to here ${v} had two hands and a plan.`],
  (h, _v, b) => `${h}, on ${b.to}, with chalk on both sleeves.`, (h) => `Here ${h} still had the page open.`, (h) => `The owl remembers this one. It remembers ${h}.`,
  (_h, _v, b) => `There were ${b.left > 12 ? 'still many' : `only ${count(b.left)}`} of them with their own feet then.`, (h, _v, b) => `The candles stood a little higher when ${h} came to ${b.to}.`,
  (h) => `Somebody has drawn ${h} in the margin of the book, quite well.`, () => 'The master would have coughed here. He was out.',
];
/** All captions of a film at once, so that no sentence comes twice in it. */
export function caption(m: Moment, beats: readonly Beat[]): string {
  const used = new Set<Line>(), scenes = keyMoments(beats);
  for (const o of scenes.some((s) => s.ply === m.ply && s.why === m.why) ? scenes : [m]) {
    const b = beats[o.ply - 1], mine = o.ply === m.ply && o.why === m.why;
    if (!b) continue;
    if (o.why === 'ending' && b.end?.kind !== 'checkmate') { if (mine) return b.end ? 'After this the book closed by itself.' : 'Here they put the chalk down.'; continue; }
    const free = (all: Line[]) => all.filter((l) => !used.has(l) && holds(l, b, beats));
    const mineOwn = free(AFTER[o.why] ?? []), told = mineOwn.filter((l) => typeof l !== 'function'), all = told.length ? told : mineOwn.length ? mineOwn : free(ANY);
    const l = all[Math.floor(rng(`${beats.map((q) => q.san).join('')}${o.ply}${o.why}`)() * all.length)] ?? ANY[4]!;
    used.add(l);
    if (mine) return upper(says(l)(called(b.id), b.capture ? called(b.capture.id) : '', b, beats));
  }
  return 'Here they put the chalk down.';
}

export function epilogue({ winner, reason }: Result, beats: readonly Beat[]): { title: string; text: string } {
  const r = rng(`${beats.map((b) => b.san).join('')}${reason}`), pick = (all: [string, string][]) => { const [title, text] = all[Math.floor(r() * all.length)]!; return { title, text: upper(text) }; };
  const n = frogs(beats), toll = n === 0 ? 'Not one frog. The owl will not believe it.' : n === 1 ? 'There is one frog to explain in the morning.' : `There are ${count(n)} frogs to explain in the morning.`;
  if (!winner) {
    if (reason === 'stalemate') return pick([['No word left', 'He may not stay, and there is nowhere he could go. The spell shrugs and lets everybody off.'], ['A very small circle', `It holds him, and does nothing else. ${toll}`]]);
    if (reason === 'repetition') return pick([['Said three times', 'Everybody knows that one must not say it three times. Now it stays like this.'], ['The same page again', `The book has shut itself out of boredom. ${toll}`]]);
    if (reason === 'agreement') return pick([['Both books shut', `Two old sorcerers nod. Each has the other’s cross on his hat, and neither mentions it. ${toll}`], ['Nobody did it', `They have agreed on what to tell the master. ${toll}`]]);
    return pick([['The chalk ran out', `There is not enough left for one more spell. ${toll}`], ['Lights still burning', 'The two spells met in the middle and cancelled out. A little smoke, a little smell of tea.']]);
  }
  const lost = winner === 'w' ? NAMES.b.k.e! : NAMES.w.k.e!, hero = beats.length ? called(beats.at(-1)!.id) : 'somebody';
  if (reason === 'resign') return pick([['He drew himself a door', `${lost} went through it, with dignity, and left the crown for the next one. ${toll}`], ['Out by the wall', `Nobody has turned ${lost} into anything. He did not care to wait for it.`]]);
  if (reason === 'timeout') return pick([['Set like stone', `${lost} thought about it so long that the spell went hard. The moss came at once.`], ['The candle is down', `${lost} still knows the answer. One can see it on his face, if one brings a chisel.`]]);
  const end = crowned(beats), now = end === 'frog' ? 'a toad' : THINGS[end];
  return pick([['The right word, at last', `${hero} said it, and ${lost} is ${now} with a crown. ${toll}`], [end === 'frog' ? 'Long live the toad' : 'Long live the king', `${lost} is ${now}, and has kept the crown. The rest is new. ${toll}`], ['Page four', `It worked, more or less as written. ${lost} is ${now}. Nobody is more surprised than ${hero}.`]]);
}
