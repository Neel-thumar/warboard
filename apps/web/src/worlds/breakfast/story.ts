/**
 * The voice of a serious war documentary. It never winks, never advises, and never says who is winning.
 * Each line is written out; which one is said depends on the game so far, so that the same game is always told
 * in the same way and no line comes twice.
 */
import { keyMoments, type Beat, type Color, type Moment, type PieceSymbol, type Result } from '@chess/core';
import { rng } from '../kit/timeline';

const EGGS: Record<string, string> = { a: 'Dot', b: 'Percy', c: 'Small Agnes', d: 'Benedict', e: 'Humphrey', f: 'Florentine', g: 'Pip', h: 'the Late Riser' };
const DARK: Record<string, string> = { a: 'Coal', b: 'Bruno', c: 'Nutkin', d: 'Maran', e: 'Old Penny', f: 'Smudge', g: 'Tar', h: 'Clinker' };
const REST: Record<string, string> = {
  wnb: 'Buttermilk', wng: 'Clotted Jack', wbc: 'the Dean', wbf: 'Father Salt', wra: 'the Duchess of Crumpet', wrh: 'Sir Two-Slice', wqd: 'Queen Assam', wke: 'King Peppercorn',
  bnb: 'Dregs', bng: 'Sour Molly', bbc: 'the Inspector', bbf: 'Brother Cayenne', bra: 'the Foundry', brh: 'Big Element', bqd: 'the Black Kettle', bke: 'Old Grindstone',
};
const name = (id: string) => (id[1] === 'p' ? (id[0] === 'w' ? EGGS : DARK)[id[2]!] : REST[id.slice(0, 3)]) ?? 'somebody';
export const WORD: Record<PieceSymbol, string> = { p: 'egg', n: 'creamer', b: 'shaker', r: 'toaster', q: 'teapot', k: 'pepper mill' };
const SIDE: Record<Color, string> = { w: 'the China', b: 'the Iron' };
const Cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
/** Said alone, for whoever is being touched: "The Duchess of Crumpet", or "Dot the teapot" once hatched. */
export const character = (id: string, type: PieceSymbol) => (id[1] === 'p' && type !== 'p' ? `${Cap(name(id))} the ${WORD[type]}` : Cap(name(id)));

export const opening = () => 'Twenty to six. The house is asleep. The question is who will serve breakfast, and nobody has asked the house.';

type Told = {
  b: Beat;
  /** Mover and fallen, by name; H and V at the start of a sentence. */
  h: string; H: string; v: string; V: string;
  /** Their side and the other one. */
  us: string; Us: string; them: string; Them: string;
  king: string; foe: string;
  sq: string; n: number;
  /** Of each side: pieces still standing after this move, king included; and teapots on the whole table. */
  mine: number; theirs: number; pots: number;
  /** Is this the first check this king has ever heard? */
  news: boolean;
};
/** null = would not be true of this game, so it is not said. */
type Line = string | ((t: Full) => string | null);
/** Where each house lives. */
const HOME: Record<Color, string> = { w: 'in the cupboard', b: 'on the shelf' };

const LINES: Record<string, Line[]> = {
  first: [
    (t) => `${t.H} went first. Somebody has to, and it is usually an egg.`,
    (t) => `${t.H} stepped off the hem. The cloth had been washed on Tuesday.`,
    (t) => `At twenty to six ${t.h} moved. Historians agree on that much.`,
    (t) => `${t.H} moved, and it was no longer a set table.`,
    (t) => `The first to move was ${t.h}. There had been no order. There had been a draught.`,
    (t) => `${t.H} went to ${t.sq}. It did not look like the beginning of anything.`,
    (t) => `Nobody had touched ${t.h}. That is the first thing everybody said.`,
    (t) => `It was ${t.h} who started. It says that ${t.them} started.`,
  ],
  quiet: [
    'Somewhere above, a floorboard. Everyone waited until it had finished.',
    'The clock said twenty to six. It had said so before.',
    'Nothing was broken in this minute. It is worth recording.',
    (t) => `${t.H} moved and did not explain.`,
    'The tap dripped. Both sides claimed it.',
    (t) => `From here ${t.h} could see the window for the first time.`,
    'It is hard to describe the quiet between two pieces of crockery that are not speaking.',
    'A moth crossed the table. It was not challenged.',
    'The refrigerator has been neutral since it was delivered.',
    (t) => `${t.H} left a ring on the cloth. It will be there longer than any of us.`,
    'The spoons were asked to take part. The spoons remained in the drawer.',
    (t) => `${t.Us} wrote no letters home. Home is ${HOME[t.b.color]}, and can be seen from here.`,
    'Outside, the neighbour turned a page.',
    (t) => `${t.H} moved up in good order, handle to the rear.`,
    'A crumb from Sunday was found, and left where it lay.',
    'Nobody remembers who said that breakfast needed a leader.',
    (t) => `On ${t.sq} the cloth is thin. It has been darned there once already.`,
    'The dishwasher is mentioned only in whispers.',
  ],
  eggMoves: [
    (t) => `${t.H} was laid on a Monday. This is a long way from Monday.`,
    (t) => (Math.abs(Number(t.b.to[1]) - Number(t.b.from[1])) === 1 ? `${t.H} took one step. For an egg that is a policy.` : null),
    (t) => `They do not go back, eggs. It has been pointed out to them.`,
    (t) => `${t.H} went forward with nothing but a cup.`,
  ],
  knightMoves: [
    (t) => `${t.H} went over their heads and spilled a little on all of them.`,
    (t) => `${t.H} landed on ${t.sq}. The milk landed shortly after.`,
    (t) => `Nobody has ever seen ${t.h} arrive by the shortest way.`,
  ],
  bishopMoves: [
    (t) => `${t.H} has only ever walked on one colour, and considers the other a rumour.`,
    (t) => `${t.H} crossed the table at a slant, greeting no one.`,
  ],
  rookMoves: [
    (t) => `When ${t.h} moves, the drawer below it moves too.`,
    (t) => `${t.H} was plugged in once. It does not talk about it.`,
  ],
  queenMoves: [
    (t) => `${t.H} moved, and the cups on both sides stood up straighter.`,
    (t) => `${t.H} has been warm since midnight.`,
  ],
  kingMoves: [
    (t) => `${t.H} moved one square, which took what it took.`,
    (t) => `${t.H} turned his handle, looked at the result, and went there.`,
  ],
  firstBlood: [
    (t) => `${t.V} was the first. The table had been laid for thirty-two.`,
    (t) => `At ${t.sq}, ${t.v}. Until then it could still have been called an argument.`,
    (t) => `The first crack of the morning was ${t.v}. The cat heard it.`,
    (t) => `${t.V} had been wished good night by everybody, some hours before.`,
    (t) => `So it was ${t.v}. One always wonders who it will be, and then it is somebody.`,
    (t) => `${t.H} and ${t.v} had been dried with the same cloth. It is on record.`,
    (t) => `${t.V} lay on ${t.sq} in several places. Nobody had thought that it could really happen.`,
    (t) => `It was a small noise, on ${t.sq}. Then all the other noises stopped.`,
  ],
  eggEgg: [
    (t) => `They bowed, and they tapped. ${t.V} opened first.`,
    (t) => `At Easter this is a game. ${t.V} was told that it was a game.`,
    (t) => `Same farm, ${t.h} and ${t.v}. Different boxes.`,
    (t) => `${t.H} checked itself for cracks. There were none. It checked again.`,
    'Two eggs met. It has never been known to end with two eggs.',
  ],
  eggTakes: [
    (t) => `${t.H} ran at ${t.v} with its head down. It was mostly head to begin with.`,
    (t) => `${t.V} had not been watching the eggs. Nobody watches the eggs.`,
    (t) => `${t.H} weighs sixty grams. ${t.V} is reported to have said nothing.`,
    (t) => `Afterwards ${t.h} was seen shaking. It may have been the table.`,
  ],
  knightTakes: [
    (t) => `${t.H} rose up in front of ${t.v}, and for a moment that was all.`,
    (t) => `${t.V} could stand almost anything. One cannot stand in milk.`,
    (t) => `${t.H} came over the top. ${t.V} had been looking at the front.`,
  ],
  bishopTakes: [
    (t) => `${t.H} did not touch ${t.v}. The report is very clear on this.`,
    (t) => `A little pepper. That was the whole of it. ${t.V} did the rest unaided.`,
    (t) => `${t.V} was asked whether there were any last words, and there was one, and it was a sneeze.`,
  ],
  rookTakes: [
    (t) => `${t.H} was set to four. It is usually set to two.`,
    (t) => `One heard the lever first. ${t.V} had time to hear the lever.`,
    (t) => `${t.H} went to ${t.sq}. ${t.V} was already there, and then was not.`,
  ],
  queenTakes: [
    (t) => `${t.H} asked ${t.v} whether it took milk. It was not a question.`,
    (t) => `She had been about to boil for some time. ${t.V} was simply nearest.`,
    (t) => `${t.V} was served.`,
  ],
  kingTakes: [
    (t) => `${t.H} dealt with ${t.v} himself. Three turns of the handle.`,
    (t) => `They forget that ${t.h} was made for grinding. ${t.V} was reminded.`,
    (t) => (t.mine === 1 ? `There was nobody else to send. ${t.H} went.` : null),
    (t) => (t.mine > 1 ? `There were others he could have sent. ${t.H} went.` : null),
    (t) => `${t.H} sat down on ${t.sq}. ${t.V} had been standing there.`,
  ],
  recapture: [
    (t) => `The answer came to the same square before the pieces had stopped turning.`,
    (t) => `${t.H} took the place on ${t.sq} while it was still warm.`,
    (t) => `One for one. Someone ought to have been writing the names down. We have.`,
    (t) => `${t.V} held ${t.sq} for exactly as long as it takes to say so.`,
    (t) => `Nobody had told ${t.v} that ${t.sq} was already spoken for.`,
    (t) => `${t.H} had been watching ${t.sq}. It is good to have something to watch.`,
    (t) => `The dust on ${t.sq} had to begin again from the top.`,
    (t) => `${t.V} was still being congratulated. ${t.H} came in without knocking.`,
    (t) => `The square ${t.sq} changed hands. It had not yet cooled from the last ones.`,
  ],
  siege: [
    (t) => `${Cap(count(t.b.fallenHere))} have now been lost on ${t.sq}. It is ten centimetres across.`,
    (t) => `They swept ${t.sq} again. It will want bleach.`,
    (t) => `${Cap(count(t.b.fallenHere))} on ${t.sq} so far. Somebody has begun to call it the front.`,
    (t) => `The dustpan has stopped going back to its hook. It waits beside ${t.sq}.`,
    (t) => `Again ${t.sq}. The thread there is not holding up well either.`,
    (t) => `One cannot stand on ${t.sq} without standing on somebody.`,
    (t) => `The laundry will ask about ${t.sq}. It has been agreed to say beetroot.`,
    (t) => `${t.V} went down on ${t.sq}, among ${t.b.fallenHere > 2 ? 'the others' : 'what was left of the first'}.`,
    (t) => `Nobody can say any more what ${t.sq} was for.`,
  ],
  giant: [
    (t) => `${t.V} was brought down by ${t.h}. Both of them seemed surprised, one of them briefly.`,
    (t) => `They will tell it ${HOME[t.b.color]} for years, and make ${t.h} taller each time.`,
    (t) => `${t.V} had been afraid of a good many things. ${t.H} had never been one of them.`,
    (t) => `One could have put ${t.h} inside ${t.v}. It is too late to try.`,
    (t) => `${t.H} looked round to see who had done it.`,
    (t) => `It was ${t.h}. They have been asked to write it down twice, and they have written it down twice.`,
    (t) => `${t.V} fell the way large things do: all at once, and for some time.`,
    (t) => `${t.H}, against ${t.v}. The saucers have asked us to check this. We have checked it.`,
  ],
  home: [
    (t) => `${t.V} never left its place. It had been polished for today.`,
    (t) => `${t.V} died where it was put down last night, facing the front.`,
    (t) => `They found the mark of ${t.v}'s foot on the cloth. Only the one mark.`,
  ],
  lastOfKind: [
    (t) => `${t.V} was the last ${WORD[t.b.capture!.type]} of ${t.them}. The word can be taken off the list.`,
    (t) => `${t.Them} have no ${WORD[t.b.capture!.type]} left. There is a gap ${HOME[t.b.capture!.id[0] as Color]} in that shape.`,
  ],
  veteran: [
    (t) => `Three, for ${t.h}. Somebody put a little jam on it. It did not ask for any.`,
    (t) => `${t.H} was decorated on ${t.sq}. Strawberry, with seeds.`,
  ],
  queenFalls: [
    (t) => (t.pots === 0 ? `${t.V} is broken. There will be no tea this morning, whoever wins.` : null),
    (t) => (t.pots === 1 ? `${t.V} is broken. There is one teapot left, and it has all the breakfast to itself.` : null),
    (t) => (t.b.capture!.id[1] === 'q' ? `Nobody moved for a while. It was ${t.v}, after all; half of them had been filled by her.` : null),
    (t) => (t.b.capture!.id[1] === 'q' ? `${t.V} had belonged to a grandmother. The lid rolled a long way.` : null),
    (t) => `The lid of ${t.v} went round and round on the cloth. Everybody waited for it to finish.`,
    (t) => `${t.V} was still warm. That was what nobody could get over.`,
    (t) => (t.b.capture!.id[1] === 'p' ? `${t.V} had been a teapot for a short time only, and had liked it very much.` : null),
  ],
  check: [
    (t) => `${Cap(t.foe)} was addressed directly.`,
    (t) => `${t.H} cleared its throat. It has no throat. ${Cap(t.foe)} heard it all the same.`,
    (t) => `Every handle on the table was pointing at ${t.foe}.`,
    (t) => `${Cap(t.foe)} had thought that he was standing behind somebody.`,
    (t) => `One word, from ${t.b.to}. ${Cap(t.foe)} stopped turning.`,
    (t) => (t.news ? null : `They said it to ${t.foe} again. One does not get used to it.`),
    (t) => (t.news ? null : `${Cap(t.foe)} has been asked to move so often that he has stopped unpacking.`),
    (t) => `The word was said, politely, across the cloth. ${Cap(t.foe)}'s handle turned by itself.`,
    (t) => `${t.H} had a clear view of ${t.foe}, and wished him to know it.`,
    (t) => (t.news ? `${Cap(t.foe)} is thirty years old and has never been spoken to in that tone.` : null),
    'A small red ring appeared around the king. Nobody has admitted to the jam.',
  ],
  doubleCheck: [
    (t) => `Two at once. ${Cap(t.foe)} turned to answer one of them and there was the other.`,
    (t) => `${t.H} stepped aside, and it became clear who had been standing behind.`,
  ],
  escape: [
    (t) => `${t.H} left. He did not run; mills cannot.`,
    (t) => `${t.H} withdrew one square, with his handle held high.`,
  ],
  shield: [
    (t) => `${t.H} stood in between. It is the kind of thing one does before thinking.`,
    (t) => `${t.H} went and stood in the way. No one had given that order.`,
  ],
  answer: [
    (t) => `The threat to ${t.king} lasted one move. ${t.V} had been the threat.`,
    (t) => `${t.V} had said check. ${t.H} disagreed.`,
  ],
  castle: [
    (t) => `${t.King} and the toaster changed places. It lowered its toast as it passed, as one lifts a hat.`,
    (t) => `${t.King} has moved in behind something heavy. At his age one feels the draught.`,
    'A king went two steps, and a toaster went round. It is the only dance they know.',
  ],
  threshold: [
    (t) => `${t.H} can see the far hem. Something inside ${t.h} moved.`,
    (t) => `One more step and there is no more table. ${t.H} has never thought about what comes after the table.`,
    (t) => `A knocking was heard from ${t.h}. ${t.H} had not knocked.`,
  ],
  hatchQ: [
    (t) => `All that way, ${t.h} had been carrying a teapot. It might have said.`,
    (t) => `${t.H} walked across a war in an egg cup, and came out a queen.`,
    (t) => `First the whistle, then the steam, then she. The old name is still ${t.h}; use it carefully.`,
  ],
  hatchOther: [
    (t) => `It could have been anything. It was a ${WORD[t.b.promotion!]}. ${t.H} seems quite content.`,
    (t) => `${t.H} had been offered a crown, and hatched into a ${WORD[t.b.promotion!]} instead. One does not ask.`,
  ],
  hatchN: [
    (t) => `It had hooves the whole time. ${t.H} fell over, got up, and would like this forgotten.`,
    (t) => `${t.H} hatched as a creamer. It is forty seconds old and has already kicked a cup.`,
  ],
  kingWalks: [
    (t) => `${t.King} is out on the open cloth, in his good coat.`,
    (t) => `${t.King} has not been this far from the wall since he was unwrapped.`,
  ],
  homecoming: [
    (t) => `${t.H} is back where it began. The mark on the cloth still fits.`,
    (t) => `${t.H} came home. Nobody asked how it had been.`,
  ],
  hush: [
    'It has been so quiet for so long that a tea towel has begun to hope.',
    'Many moves now without a crack. Some of the younger eggs think that it is over.',
    'They go round and round one another like people looking for a light switch.',
    'The sweeping has stopped. There has been nothing to sweep.',
  ],
  kingAlone: [
    (t) => `${Cap(t.alone)} is by himself now. He still stands in the middle of his square, as he was taught.`,
    (t) => `${Cap(t.alone)} turned his handle. Nothing came out. There is nobody left to season.`,
  ],
  lastStand: [
    'There is more cloth than crockery now. One can see the pattern again.',
    'So few are left that they have begun to use first names.',
  ],
  dawn: [
    'The window has turned grey. Grey is not a side.',
    'A bird, somewhere. It has not been told.',
    'There is light on the cloth, in four squares, and it is not asking anybody to move.',
    'One can see the stains by daylight now. There are more than anyone had said.',
  ],
  mate: [
    (t) => `${Cap(t.foe)} looked at every square there was. Then everybody heard the cat.`,
    (t) => `There was nowhere left to stand. ${Cap(t.foe)} stood there.`,
    (t) => `${t.H} did not need to come any closer.`,
    (t) => `${Cap(t.foe)} had one move left, and it was not his.`,
    (t) => `By the rules it was over. The cat has never read the rules.`,
  ],
  stale: [
    'There was not a single step left to take, and nothing wrong with that.',
    'Everybody stopped. It took a moment to see that it was for good.',
  ],
};
function count(n: number): string { if (n > 20 && n < 40) return ['twenty', 'thirty'][Math.floor(n / 10) - 2]! + (n % 10 ? `-${count(n % 10)}` : ''); return ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'][n] ?? String(n); }

type Full = Told & { King: string; alone: string };
/** `before` = everything up to and including this beat, or the whole game: only what came earlier is read. */
function facts(b: Beat, game: readonly Beat[]): Full {
  let pots = 2, news = true;
  const men = { w: 16, b: 16 };
  for (const o of game) {
    if (o.ply > b.ply) break;
    if (o.capture) { men[o.capture.id[0] as Color]--; if (o.capture.type === 'q') pots--; }
    if (o.promotion === 'q') pots++;
    if (o.ply < b.ply && o.check && o.color === b.color) news = false;
  }
  const other: Color = b.color === 'w' ? 'b' : 'w', h = name(b.id), v = b.capture ? name(b.capture.id) : '';
  const king = b.color === 'w' ? REST.wke! : REST.bke!, foe = b.color === 'w' ? REST.bke! : REST.wke!;
  return {
    b, h, H: Cap(h), v, V: v && Cap(v), us: SIDE[b.color], Us: Cap(SIDE[b.color]), them: SIDE[other], Them: Cap(SIDE[other]), king, foe, King: king,
    alone: foe, mine: men[b.color], theirs: men[other], pots, news, sq: b.capture?.square ?? b.to, n: b.ply,
  };
}

/** What this beat is about, most remarkable first; and how likely it is that anybody speaks. */
function topics(b: Beat): [string, number][] {
  const has = (f: Beat['facts'][number]) => b.facts.includes(f), out: [string, number][] = [];
  const add = (k: string, p = 1) => out.push([k, p]);
  if (b.end?.kind === 'checkmate') return [['mate', 1]];
  if (b.end) return [['stale', 1]];
  if (b.promotion) add(b.promotion === 'q' ? 'hatchQ' : b.promotion === 'n' ? 'hatchN' : 'hatchOther');
  if (has('firstQueenFall') || b.capture?.type === 'q') add('queenFalls');
  if (has('kingAlone')) add('kingAlone');
  if (has('doubleCheck')) add('doubleCheck');
  if (has('veteran')) add('veteran');
  if (has('giantFalls')) add('giant');
  if (has('firstBlood')) add('firstBlood');
  if (has('siege')) add('siege', 0.8);
  if (has('answer')) add('answer', 0.8);
  if (has('lastOfKind')) add('lastOfKind', 0.8);
  if (has('neverLeftHome')) add('home', 0.7);
  if (has('recapture')) add('recapture', 0.55);
  if (b.capture) add({ p: b.capture.type === 'p' ? 'eggEgg' : 'eggTakes', n: 'knightTakes', b: 'bishopTakes', r: 'rookTakes', q: 'queenTakes', k: 'kingTakes' }[b.hero.type === b.piece ? b.piece : b.hero.born], 0.75);
  if (b.castle) add('castle');
  if (has('threshold')) add('threshold');
  if (has('kingWalks')) add('kingWalks');
  if (has('escape')) add('escape', 0.4);
  if (has('shield')) add('shield', 0.6);
  if (b.check) add('check', 0.65);
  if (has('longHush')) add('hush');
  if (has('homecoming')) add('homecoming', 0.4);
  if (has('lastStand')) add('lastStand', 0.8);
  if (!out.length) {
    if (b.ply === 1) add('first');
    else {
      add({ p: 'eggMoves', n: 'knightMoves', b: 'bishopMoves', r: 'rookMoves', q: 'queenMoves', k: 'kingMoves' }[b.piece], 0.09);
      add('quiet', 0.08);
      if (b.left <= 19) add('dawn', 0.12);
    }
  }
  return out;
}

/** Tells the game from the start, so that every line knows what has already been said. */
function tell(beats: readonly Beat[]): string {
  const used = new Set<Line>();
  let trail = '', said = '', silent = 9;
  for (const b of beats) {
    const t = facts(b, beats);
    trail += b.san;
    const r = rng(trail);
    said = '';
    const quiet = !b.capture && !b.check && !b.castle && !b.promotion && b.ply > 1;
    for (const [topic, chance] of topics(b)) {
      if (r() > chance || (quiet && chance < 0.2 && silent < 4)) continue;
      const free = LINES[topic]!.filter((l) => !used.has(l) && (typeof l === 'string' || l(t) !== null));
      if (!free.length) continue;
      const line = free[Math.floor(r() * free.length)]!;
      used.add(line);
      said = typeof line === 'string' ? line : line(t)!;
      break;
    }
    silent = said ? 0 : silent + 1;
  }
  return said;
}
export const narrate = (beats: readonly Beat[]) => (beats.length ? tell(beats) : '');

// The film ---------------------------------------------------------------------------------------------------

type Past = Full & { won: Color | null; survived: boolean };
/** null = not true of this game: nobody is remembered as living who was swept up a little later. */
type Shot = (t: Past) => string | null;
const FILM: Record<string, Shot[]> = {
  opening: [
    (t) => (t.b.piece === 'p' ? 'It began at twenty to six, with an egg.' : 'It began at twenty to six, and not even with an egg.'),
    () => 'This was the table, that morning, while it was still a table.',
    () => 'There were thirty-two of them. They had been washed together the night before.',
    () => 'Nobody had planned it. That is what they all say, and they say it in the same words.',
    () => 'The lamp was on. It should not have been on.',
    () => 'Every one of them can still point to the square where he stood.',
  ],
  firstBlood: [
    (t) => `${t.V} was the first. Later they could not agree on what it had said.`,
    (t) => `After ${t.v}, nobody called it an argument any more.`,
    (t) => `Up to here it could have been put back. Then ${t.v}, on ${t.sq}.`,
    (t) => `They kept the largest piece of ${t.v}. It is not very large.`,
  ],
  firstQueenFall: [
    (t) => `This is where ${t.v} was lost. They still leave the place empty.`,
    (t) => `${t.V}. One could hear the lid for a long time.`,
  ],
  promotion: [
    (t) => `${t.H} had crossed the whole cloth in an egg cup. This is what had been inside.`,
    (t) => `Nobody had asked ${t.h} what it wanted to be. It turned out to have an answer.`,
    (t) => `The knocking from ${t.h} was explained here.`,
    (t) => `${t.H} arrived at the hem as an egg. That was the last time.`,
    (t) => `One ${WORD[t.b.promotion!]} more. ${t.H} was as surprised as anybody.`,
  ],
  check: [
    (t) => `${Cap(t.foe)} was spoken to. He remembered it to the end.`,
    () => 'They could all hear that handle turning.',
    (t) => `${t.H} looked at ${t.foe}, and nobody looked at anything else.`,
    (t) => `Here ${t.foe} learned that the word could be said to him.`,
    (t) => `The jam around ${t.foe} was never explained.`,
  ],
  doubleCheck: [(t) => `There were two of them, and ${t.foe} had only one front.`],
  castle: [
    (t) => `${t.King} moved in with the toaster. It seemed sensible at the time.`,
    () => 'They passed each other here, king and toaster, on the way to somewhere safe.',
    (t) => `${t.King} went to stand behind something heavy. One would.`,
  ],
  veteran: [(t) => `It was here that ${t.h} was given the jam.`, (t) => (t.survived ? `${t.H} has never spoken about the three.` : null)],
  giantFalls: [
    (t) => (t.survived ? `${t.H} brought down ${t.v}. It is ${HOME[t.b.color]} today, and does not boast.` : `${t.H} brought down ${t.v}. It did not live to boast.`),
    (t) => `Nobody had been watching ${t.h}. Least of all ${t.v}.`,
  ],
  revenge: [(t) => `${t.V} had something on its conscience. ${t.H} had come about that.`, (t) => `${t.H} had not forgotten. ${t.V} had.`],
  siege: [(t) => `This is ${t.sq}. ${Cap(count(t.b.fallenHere))} went down here for one square of cotton.`],
  kingAlone: [(t) => `From here on ${t.foe} was alone. He kept good posture.`],
  threshold: [(t) => `One step from the edge, ${t.h} heard the knocking.`],
  kingWalks: [(t) => `${t.King} went out himself. The cloth was cold.`, (t) => `${t.King}, far from the wall, in his good coat.`],
  longHush: [() => 'For a long while nothing broke. They would speak of it afterwards as the good part.'],
  lastStand: [() => 'By then there was more cloth than crockery.'],
  neverLeftHome: [(t) => `${t.V} had never been anywhere. It was here, and then it was not.`],
  offering: [(t) => `${t.H} went to ${t.sq} and stood there. Everybody could see what that would cost.`],
  journey: [(t) => `${t.H} had come a long way to stand on ${t.b.to}.`],
  capture: [
    (t) => `${t.V} fell at ${t.sq}. ${t.H} waited until it had been swept.`,
    (t) => `${t.H} and ${t.v} had shared a shelf once, in the shop.`,
    (t) => `${t.V}, at ${t.sq}. Somewhere a clock said twenty to six.`,
    (t) => (t.survived ? `${t.H} would describe it differently.` : null),
    (t) => `This was ${t.v}. Here one can still see the pattern.`,
    (t) => `${t.H} reached ${t.sq}, and there was one cup fewer to fill.`,
    (t) => `${t.V} is on the list. It is written very neatly.`,
  ],
  other: [
    (t) => `${t.H} went to ${t.b.to}. It is the kind of thing one only sees later.`,
    (t) => `This was ${t.b.to}. ${t.H} stood here, and it mattered.`,
    (t) => `Nothing was broken in this one. Watch ${t.h} all the same.`,
    () => 'They were all looking at the wrong end of the table.',
    (t) => `This is ${t.h}, just before anybody knew.`,
    () => 'One can see the lamp move. Nobody has said who touched it.',
  ],
  ending: [
    (t) => (t.won ? 'Then there was nothing left to decide, and the cat decided it.' : 'And then nobody had won, and it was morning.'),
    (t) => (t.won ? `${Cap(SIDE[t.won])} served breakfast. It was a quiet breakfast.` : 'They laid two places.'),
    (t) => (t.won ? 'That was all of it. Somebody came down at seven, and wanted toast.' : 'Somebody came down at seven. There was enough for both.'),
  ],
};
export function caption(moment: Moment, beats: readonly Beat[]): string {
  const last = beats.at(-1);
  if (!last) return '';
  const won = last.end?.kind === 'checkmate' ? last.color : null, used = new Set<Shot>(), r = rng(beats.map((b) => b.san).join(''));
  // The film is told from its first picture every time, so that nothing in it is said twice.
  const film = keyMoments(beats);
  for (const m of film.some((o) => o.ply === moment.ply && o.why === moment.why) ? film : [...film, moment]) {
    const b = beats[Math.max(0, m.ply - 1)]!, mine = m.ply === moment.ply && m.why === moment.why;
    const t: Past = { ...facts(b, beats), won, survived: !beats.some((o) => o.ply > b.ply && o.capture?.id === b.id) };
    let said = '';
    for (const key of [m.why, ...(b.capture ? ['capture'] : []), 'other']) {
      const free = (FILM[key] ?? []).filter((l) => !used.has(l) && l(t) !== null);
      if (!free.length) continue;
      const line = free[Math.floor(r() * free.length)]!;
      used.add(line);
      said = line(t)!;
      break;
    }
    if (mine) return said;
  }
  return '';
}

// Afterwards -------------------------------------------------------------------------------------------------

export function epilogue(result: Result, beats: readonly Beat[]) {
  const r = rng(beats.map((b) => b.san).join('') + result.reason), pick = <T,>(l: T[]) => l[Math.floor(r() * l.length)]!;
  const lost = beats.filter((b) => b.capture), left = beats.at(-1)?.left ?? 32;
  const tally = new Map<string, number>();
  for (const b of lost) tally.set(b.id, (tally.get(b.id) ?? 0) + 1);
  // Only those who are still there can be seen by the window.
  const lives = (id: string) => !beats.some((b) => b.capture?.id === id);
  const [ace, most] = [...tally].filter(([id]) => lives(id)).sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  const hatched = beats.find((b) => b.promotion && lives(b.id));
  const winner = result.winner, W = winner && Cap(SIDE[winner]), loser = winner && (winner === 'w' ? REST.bke! : REST.wke!);
  const toll = lost.length === 0 ? pick(['Not one piece was broken, which has never happened before and was put down to the hour.', 'All thirty-two are back where they are kept. They are not talking about it.'])
    : lost.length < 5 ? pick([`${Cap(count(lost.length))} broken. The rest were put away wet.`, `${Cap(count(lost.length))} of them did not have to be put away.`])
      : pick([`${Cap(count(lost.length))} of thirty-two were swept into one dustpan, where nobody asked them which side they had been on.`, `${Cap(count(left))} are still standing. The other ${count(lost.length)} fit into a shoebox, with the lid on.`, `They counted ${count(lost.length)} broken, and then counted again, for something to do.`]);
  const one = hatched ? pick([`${Cap(name(hatched.id))} was seen by the window, turning in the light to look at its own handle.`, `${Cap(name(hatched.id))} kept a piece of the shell.`])
    : most >= 3 ? `${Cap(name(ace))} still has the jam on, and will not be washed.`
      : pick([...(lost.length ? ['The stain on the cloth is explained to visitors as beetroot.'] : []), 'The cat was not questioned.', 'At seven somebody came down, and saw a table, and thought nothing of it.', 'The clock still says twenty to six.']);
  if (!winner) {
    const why: Partial<Record<Result['reason'], string[]>> = {
      stalemate: ['Nobody could take another step, and so nobody did.'], repetition: ['They had begun to say everything three times.'],
      'fifty-move': ['For fifty moves nothing had been broken, and one can get used to that.'], material: ['There were no longer enough of them to call it a war.'],
      agreement: ['Two pepper mills nodded to each other across the cloth.'],
    };
    return { title: pick(['Breakfast for both', 'Two places were laid', 'Nobody will serve']), text: `${pick(why[result.reason] ?? ['It was morning, and nobody had won.'])} ${toll} ${one}` };
  }
  if (result.reason === 'resign') return { title: `${W} will serve breakfast`, text: `${loser} bowed, and asked for the light to be put out. Somebody found a tea towel. ${toll} ${one}` };
  if (result.reason === 'timeout') return { title: `${W} will serve breakfast`, text: `Somebody had set it at the beginning, and everybody had forgotten. ${loser} ran down in the middle of a thought. ${toll} ${one}` };
  return {
    // The same words every time: one must not have to work out who has won.
    title: `${W} will serve breakfast`,
    text: `${pick([`${loser} had nowhere left to stand, and then not even that.`, `The rules only said that ${loser} was lost. The rest was the cat.`, `${loser} went over the edge at a walking pace, upright, and was heard to land.`])} ${toll} ${one}`,
  };
}
