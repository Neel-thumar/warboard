/**
 * Somebody who loves you is reading aloud, and has read this one before. She knows everybody by name, is
 * fair to both houses, says nothing about good moves or who is winning, and very often just turns the page.
 */
import { keyMoments, type Beat, type Career, type Color, type Moment, type PieceSymbol, type Result, type Square } from '@chess/core';
import { rng } from '../kit/timeline';
import { manner } from './captures';
import type { Manner } from './props';

type Who = { name: string; he: 'he' | 'she'; him: 'him' | 'her'; his: 'his' | 'her' };
const he = (name: string): Who => ({ name, he: 'he', him: 'him', his: 'his' });
const she = (name: string): Who => ({ name, he: 'she', him: 'her', his: 'her' });
const CAST: Record<string, Who> = {
  wpa: she('Wren'), wpb: she('Posy'), wpc: he('Tam'), wpd: he('Basil'), wpe: he('Perkin'), wpf: she('Nell'), wpg: he('Hob'), wph: she('Clover'),
  bpa: she('Moth'), bpb: she('Sloe'), bpc: he('Fen'), bpd: he('Ash'), bpe: she('Teasel'), bpf: he('Wick'), bpg: he('Bramble'), bph: she('Nib'),
  wra: he('Old Gable'), wrh: he('Little Gable'), wnb: she('Biscuit'), wng: he('Captain'), wbc: he('Father Candle'), wbf: he('Father Quill'), wqd: she('Queen Marigold'), wke: he('King Barnaby'),
  bra: he('the Tooth'), brh: he('the Other Tooth'), bnb: he('Soot'), bng: she('Nettle'), bbc: he('Father Thimble'), bbf: he('Father Hush'), bqd: she('Queen Damson'), bke: he('King Alder'),
};
const PLAIN: Record<PieceSymbol, string> = { p: 'page', n: 'horse', b: 'bishop', r: 'tower', q: 'queen', k: 'king' };
const HOUSE: Record<Color, string> = { w: 'Morning', b: 'Evening' };
const GROWN: Record<string, (n: string) => string> = { q: (n) => `Queen ${n}`, r: (n) => `Tower ${n}`, b: (n) => `Father ${n}`, n: (n) => `${n} the horse` };

export function who(id: string, type: PieceSymbol = id[1] as PieceSymbol): Who {
  const w = CAST[id.slice(0, 3)] ?? he(`a ${PLAIN[id[1] as PieceSymbol] ?? 'stranger'} of ${HOUSE[id[0] as Color]}`);
  if (id[1] === 'p' && type !== 'p') return { ...w, name: (type === 'b' && w.he === 'she' ? (n: string) => `Mother ${n}` : GROWN[type]!)(w.name) };
  return w;
}
const big = (s: string) => s[0]!.toUpperCase() + s.slice(1);

type Told = { b: Beat; h: Who; v: Who; a: Who; how: Manner | null; king: Who; n: number; house: string; other: string };
type Line = (t: Told) => string;
const POOL: Record<string, Line[]> = {
  first: [
    ({ h, v }) => `${big(h.name)} got to ${v.name} first. That was the first tape of the evening. I did it with my own thumb.`,
    ({ h, v }) => `And that was ${v.name}, out of the story and into bed. ${big(h.name)} looked as if ${h.he} would like to give it back.`,
    ({ v }) => `The first one is always the worst. We put ${v.name} at the end of the table, where there is still some light.`,
    ({ v }) => `Oh. That was ${v.name}. Shall I go on? Hold the corner of the page for me.`,
    ({ h, v }) => `${big(h.name)} had asked ${v.name} to tea, only last week. The cups are still out.`,
    ({ v, other }) => `Riiip. That was ${v.name}. In the House of ${other} they laid one place fewer.`,
    ({ v }) => `The tape is in the second drawer, I said, and somebody fetched it. So that was ${v.name}.`,
    ({ h, v }) => `Until then it had all been manners. Then ${h.name} met ${v.name}, and the page got its first tear.`,
  ],
  queen: [
    ({ v, h }) => `${big(v.name)} went without a word, which was not like her. ${big(h.name)} bowed. So did everybody.`,
    ({ v }) => `No more ${v.name}. She had cut every one of those skirts herself, you know, and never told a soul.`,
    ({ v }) => `They turned the lamp down for ${v.name}. It seemed the least that could be done for a queen.`,
    ({ v, other }) => `${big(v.name)} folded up very small. In the House of ${other} somebody stopped the clocks.`,
  ],
  alone: [
    ({ king }) => `${big(king.name)} looked to the left, and to the right. Then he counted himself. One.`,
    ({ king }) => `That was the last of his people. ${big(king.name)} said good evening to an empty row, and it did not answer.`,
  ],
  queened: [
    ({ h }) => `There was more paper in ${h.name.replace('Queen ', '')} than anybody had thought. Unfold once, unfold again: ${h.name}. She had been in there all along.`,
    ({ h }) => `"I always said so," said ${h.name}, still a little creased. Nobody could remember that she had said anything.`,
    ({ h }) => `Mind the creases, they never quite come out. ${big(h.name)} will not mind. They show how far it was.`,
  ],
  towered: [({ h }) => `It could have been a queen. It wanted to be a tower. ${big(h.name)}, with windows. Well, why not.`],
  horsed: [({ h }) => `Unfold, unfold, and a horse got up. ${big(h.name)} had asked for a horse every birthday.`],
  priested: [({ h }) => `Everybody expected a queen. Out came a hat, a staff and a good deal of quiet: ${h.name}.`],
  both: [
    () => 'Two at once! That is not in every copy of this book.',
    ({ king }) => `One of them moved, and there were two of them looking at ${king.name}. He did not know which way to be frightened, so he did both.`,
  ],
  giant: [
    ({ h, v }) => `${big(h.name)} is this high. ${big(v.name)} was this high. And yet.`,
    ({ h, v }) => `Nobody had told ${h.name} that one cannot do that to ${v.name}. That is how it is usually done.`,
    ({ h, v }) => `"Was that ${v.name}?" said ${h.name}, quite pale. It was. It had been.`,
  ],
  veteran: [
    ({ h }) => `That made three. Somebody pinned a rosette on ${h.name}, who would rather have had a chair.`,
    ({ h }) => `${big(h.name)} has a rosette now. The neighbours are very polite, and stand a little further off.`,
    ({ h }) => `Three. ${big(h.name)} does not count them. The table does.`,
  ],
  kingTakes: [
    ({ h, v }) => `${big(h.name)} saw to ${v.name} himself. He has people for that. He looked round for them.`,
    ({ h, v }) => `Kings are not supposed to touch the scissors. ${big(h.name)} says that ${v.name} started it.`,
  ],
  revenge: [
    ({ v, a, h }) => `That was for ${a.name}. ${big(h.name)} did not say so, but ${v.name} knew.`,
    ({ v, a }) => `${big(v.name)} had put ${a.name} to bed. Now they lie on the same table, and I hope that they talk.`,
    ({ a, h }) => `${big(h.name)} looked over at ${a.name}, on the table. There. Well. It did not help much.`,
  ],
  lastOfKind: [
    ({ v, other, b }) => `${big(v.name)} was the last ${PLAIN[b.capture!.type]} in the House of ${other}. They keep the empty place dusted.`,
    ({ v }) => `After ${v.name} there are no more of that sort. The mould is lost.`,
  ],
  siege: [
    () => 'That square again! The page is worn right through. One can see another story underneath, with a sun in it.',
    ({ n }) => `${n === 3 ? 'Three' : `Another one, that makes ${['four', 'five', 'six', 'seven', 'eight'][n - 4] ?? 'I do not know how many'}`} on the same square. I sewed it up as well as I could, in red, because the brown had run out.`,
  ],
  home: [
    ({ v }) => `${big(v.name)} had not taken a single step yet. The shoes are as good as new.`,
    ({ v }) => `Poor ${v.name}. All dressed, and never once been out.`,
    ({ v }) => `${big(v.name)} was going to go tomorrow. There was already a list.`,
  ],
  recapture: [
    ({ h, v }) => `${big(v.name)} stood there for one move. It was a nice view. Then ${h.name} came.`,
    ({ v }) => `So they changed places, and ${v.name} went to bed too. It was getting crowded on the table.`,
    ({ h }) => `${big(h.name)} had been waiting just round the corner, trying not to breathe.`,
  ],
  passing: [
    ({ h, v }) => `${big(v.name)} had gone by quickly and thought that nobody saw. ${big(h.name)} gave the paper one small push, and round it went, and round.`,
    ({ v }) => `There is an old rule about passing. Hardly anybody knows it. ${big(v.name)} knows it now.`,
  ],
  check: [
    ({ king }) => `${big(king.name)} turned over to his other face. He only wears that one when he must.`,
    ({ king, h }) => `${big(h.name)} looked at ${king.name}. It was that kind of look.`,
    ({ king }) => `"Sire," said somebody. "Yes, I see it," said ${king.name}.`,
    ({ king }) => `The crown on ${king.name} slipped a little. It does that when he swallows.`,
    ({ king }) => `A draught went through the castle and stopped at ${king.name}.`,
    ({ h }) => `${big(h.name)} coughed. In a palace that is enough.`,
  ],
  shield: [
    ({ h, king }) => `${big(h.name)} stepped in between. ${big(king.name)} has never forgotten it, though he has never mentioned it.`,
    ({ h }) => `Somebody had to stand there, and it was ${h.name}. Paper is thin. It still counts.`,
  ],
  escape: [
    ({ h }) => `${big(h.name)} moved over by one square, as if he had been meaning to.`,
    ({ h }) => `"I am not running," said ${h.name}, walking faster.`,
    ({ h }) => `${big(h.name)} held on to his hat and went to stand somewhere else.`,
  ],
  answer: [
    ({ h, v }) => `${big(v.name)} had frightened the king. ${big(h.name)} found that rude, and said so.`,
    ({ v }) => `One should not frighten a king and then stand there admiring it, ${v.name}.`,
  ],
  castle: [
    ({ h }) => `The tower lay down flat, slid under ${h.name}'s feet, and got up on the other side. They had practised at night.`,
    ({ h }) => `${big(h.name)} moved house. He took the tower and left the good chairs.`,
    ({ h }) => `Up went ${h.name}, under went the tower. It is the only dance that he knows.`,
  ],
  walks: [
    ({ h }) => `${big(h.name)} went for a walk in the middle of it all, with his hands behind his back.`,
    ({ h }) => `Kings hardly ever see this part of the page. ${big(h.name)} said that the light was better.`,
  ],
  threshold: [
    ({ h }) => `${big(h.name)} could read the other house's letters from there. ${big(h.he)} could feel something rustle inside.`,
    ({ h }) => `One more step and there is no more book. ${big(h.name)} looked over the edge. It is dark, and smells of glue.`,
  ],
  homecoming: [
    ({ h }) => `${big(h.name)} came home and found everything where ${h.he} had left it. ${big(h.he)} did not say where ${h.he} had been.`,
    ({ h }) => `Back where ${h.he} began. ${big(h.name)} says that it looks smaller.`,
  ],
  hush: [
    () => 'It has been quiet for some time. One can hear the glue dry.',
    () => 'Nobody has touched anybody for ages. Somewhere a page wants to turn, and does not dare.',
    () => 'So quiet. The mouse has started on the corner of chapter two.',
  ],
  // -------- how it was done
  tear: [
    ({ h, v }) => `${big(h.name)} took ${v.name} in ${h.his} teeth, and there was a sound that every book is afraid of.`,
    ({ v }) => `Half of ${v.name} noticed at once. The other half needed a moment.`,
    ({ v }) => `I have kept the other half of ${v.name}. One never knows.`,
  ],
  kick: [
({ h, v }) => `${big(h.name)} turned round, and ${v.name} thought: good, that is that. It was not.`,
    ({ v }) => `${big(v.name)} went over three hedges and a church. ${big(v.he)} says that the view was worth it.`,
  ],
  poke: [
    ({ h, v }) => `${big(h.name)} poked ${v.name} with one careful finger, to see. So that is what happens.`,
    ({ v }) => `The glove came for ${v.name}. It is always very gentle with the collar.`,
    ({ h, v }) => `"Sorry," said ${h.name}. "Don't mention it," said ${v.name}, already up in the air.`,
  ],
  ball: [
    ({ h, v }) => `${big(h.name)} made a ball of ${v.name}. ${big(h.he)} was told off. It was quite a good ball.`,
    ({ v }) => `One can iron ${v.name} flat again. One never does.`,
  ],
  post: [
    ({ h, v }) => `${big(h.name)} stamped ${v.name}, second class, and posted ${v.him} through the page.`,
    ({ v }) => `${big(v.name)} was delivered to the table a moment later. The post is better than people say.`,
  ],
  slip: [
    ({ h, v }) => `ERRATUM. For "${v.name}", read "${h.name}". The printer regrets it.`,
    ({ v }) => `They have pasted a slip over ${v.name}. If you hold the page up to the lamp, ${v.he} is still there.`,
  ],
  press: [
    ({ h, v }) => `${big(h.name)} sat down on ${v.name}. After that ${v.name} was very good at being short.`,
    ({ v }) => `Press ${v.name} flat, let go, and out of the window. Springs are like that. I had one in a sofa.`,
  ],
  box: [
    ({ h, v }) => `${big(h.name)} is a box, when it comes to that. ${big(v.name)} knocked. ${big(v.name)} waved. It was a good box.`,
    ({ h }) => `There is somebody in ${h.name}. One hears a little cough, some evenings.`,
  ],
  dart: [
    ({ v }) => `Fold, fold, fold, and ${v.name} could fly. ${big(v.he)} had always wondered whether ${v.he} could.`,
    ({ h, v }) => `${big(h.name)} threw ${v.name} once round the castle. The wrist, she says, it is all in the wrist.`,
  ],
  boat: [
    ({ h, v }) => `${big(h.name)} folded ${v.name} into a boat. ${big(v.name)} had always wanted to see the sea.`,
    ({ v }) => `And away sailed ${v.name}, over all our heads, and never got wet once.`,
  ],
  snip: [
    ({ h, v }) => `Along the dotted line, please, said ${h.name}. ${big(v.name)} left ${v.his} shoes. They are still there, side by side.`,
    ({ v }) => `Snip, snip. ${big(v.name)} looked down and said: oh, those were mine.`,
  ],
  tab: [
    ({ h, v }) => `${big(h.name)} pulled the tab that says PULL, and it came off in his hand. ${big(v.name)} laughed so much that ${v.he} fell over.`,
    ({ v }) => `The tab never worked, not even in the shop. ${big(v.name)} went down by ${v.him}self, out of politeness.`,
  ],
  // -------- hardly anything
  start: [],
  opening: [
    ({ h }) => `${big(h.name)} went first. Somebody always has to, and ${h.he} was nearest.`,
    ({ h }) => `So ${h.name} took one step, or perhaps two. And that is how it began. That is how it always begins.`,
    ({ h }) => `${big(h.name)} was told to wait until everybody was ready. ${big(h.name)} did not wait.`,
    ({ h }) => `"I am only going to look," said ${h.name}. Remember that ${h.he} said that.`,
  ],
  horse: [
    ({ h }) => `${big(h.name)} went over everybody's heads. ${big(h.he)} has never understood fences.`,
    ({ h }) => `${big(h.name)} jumped, rocked, and looked round for somebody with sugar.`,
  ],
  bishop: [({ h }) => `${big(h.name)} came along sideways. He says that the straight way is for people without thoughts.`, ({ h }) => `${big(h.name)} slid out with a small dry sound, like a letter.`],
  tower: [({ h }) => `When ${h.name} moves, the cups shake in both houses.`, ({ h }) => `${big(h.name)} got up and walked. The families inside held on to the furniture.`],
  lady: [({ h }) => `${big(h.name)} turned round once, and there she was. Nobody has ever seen the walking part.`, ({ h }) => `${big(h.name)} went out without a coat.`],
  king: [({ h }) => `${big(h.name)} took one step. It was written down.`, ({ h }) => `${big(h.name)} moved his chair. A king's chair takes some moving.`],
  child: [
    ({ h }) => `${big(h.name)} went one further, because ${h.he} had said that ${h.he} would.`,
    ({ h }) => `${big(h.name)} looked back once. You may not go back, if you are small. It is a silly rule.`,
    ({ h }) => `"Is this far enough?" said ${h.name}. Nobody had told ${h.him} how far.`,
    ({ h }) => `${big(h.name)} can see over the hedge now.`,
    ({ h }) => `${big(h.name)} hummed a little, so as not to hear the quiet.`,
  ],
  small: [
    () => 'I like this page. Nothing happens on it, and everybody is still here.',
    ({ house }) => `In the House of ${house} they had left the light on in the kitchen.`,
    () => 'Wait, you have turned two pages at once. No. No, that was right.',
    () => 'There used to be a coffee ring just here. It was the best moon in the book.',
    () => 'Are you still awake? Good. So are they.',
  ],
};
/** What there is to say about a beat, most remarkable first: [pool, chance]. */
function subjects(t: Told): [string, number][] {
  const { b } = t;
  const f = new Set(b.facts);
  const out: [string, number][] = [];
  const add = (on: unknown, pool: string, chance = 1) => { if (on) out.push([pool, chance]); };
  add(b.promotion, { q: 'queened', r: 'towered', n: 'horsed', b: 'priested' }[b.promotion ?? 'q'] ?? '');
  add(f.has('firstQueenFall') || b.capture?.type === 'q', 'queen');
  add(f.has('kingAlone'), 'alone');
  add(f.has('firstBlood'), 'first');
  add(f.has('doubleCheck'), 'both');
  add(b.capture?.enPassant, 'passing');
  add(f.has('giantFalls'), 'giant');
  add(f.has('veteran'), 'veteran');
  add(b.castle, 'castle');
  add(f.has('siege'), 'siege');
  add(f.has('kingWalks'), 'walks');
  add(f.has('longHush'), 'hush');
  add(f.has('revenge') && b.avenges, 'revenge', 0.7);
  add(b.piece === 'k' && b.capture, 'kingTakes', 0.6);
  add(f.has('threshold'), 'threshold', 0.8);
  add(f.has('answer') && b.capture, 'answer', 0.6);
  add(f.has('shield') && !b.capture, 'shield', 0.7);
  add(f.has('escape') && !b.capture, 'escape', 0.5);
  add(f.has('lastOfKind'), 'lastOfKind', 0.6);
  add(f.has('neverLeftHome'), 'home', 0.4);
  add(f.has('recapture'), 'recapture', 0.35);
  add(t.how, t.how ?? '', 0.6);
  add(b.check, 'check', 0.65);
  add(f.has('homecoming'), 'homecoming', 0.6);
  add(b.ply === 2 && !b.capture, 'start');
  if (!b.capture && !b.check && b.ply > 2) {
    add(b.hero.path.length === 2, { p: 'child', n: 'horse', b: 'bishop', r: 'tower', q: 'lady', k: 'king' }[b.piece], b.piece === 'p' ? 0.08 : 0.22);
    add(b.piece === 'p', 'child', 0.07);
    add(true, 'small', 0.035);
  }
  return out;
}

const kingOf = (c: Color) => who(c === 'w' ? 'wke1' : 'bke8');
function told(beats: readonly Beat[], i: number): Told {
  const b = beats[i]!;
  const other = b.color === 'w' ? 'b' : 'w';
  return {
    b, h: who(b.id, b.hero.type), v: who(b.capture?.id ?? b.id, b.capture?.type), a: who(b.avenges ?? b.id), n: b.fallenHere,
    how: b.capture ? manner(b, beats) : null, king: b.facts.some((f) => f === 'shield' || f === 'escape') && !b.check ? kingOf(b.color) : kingOf(other), house: HOUSE[b.color], other: HOUSE[other],
  };
}
/** Every line of the game so far; the same game is always told in the same words, and no line comes twice. */
let memo: { beats: Beat[]; lines: string[]; used: Set<string> } = { beats: [], lines: [], used: new Set() };
function story(beats: readonly Beat[]): string[] {
  if (beats.length < memo.beats.length || memo.beats.some((b, i) => b !== beats[i])) memo = { beats: [], lines: [], used: new Set() };
  for (let i = memo.beats.length; i < beats.length; i++) {
    let t = told(beats, i);
    const r = rng(`${beats.slice(0, i + 1).map((b) => b.san).join('')}`);
    let line = '';
    // Who went first is remarked upon after the reply: by then this game differs from the last one.
    const reply = subjects(t);
    if (i === 1 && reply.at(-1)?.[0] === 'start') { reply.splice(0, 99, ['opening', 1]); t = told(beats, 0); }
    // After a line there is usually a rest, unless something happens that cannot be passed over.
    const talked = memo.lines.slice(-2).filter(Boolean).length;
    for (const [pool, chance] of reply) {
      const free = POOL[pool]!.map((_, k) => `${pool}${k}`).filter((k) => !memo.used.has(k));
      if (!free.length || r() > (chance < 1 ? chance * (1 - talked * 0.3) : 1)) continue;
      const key = free[Math.floor(r() * free.length)]!;
      memo.used.add(key);
      line = POOL[pool]![Number(key.slice(pool.length))]!(t);
      break;
    }
    if (beats[i]!.end) line = '';
    memo.beats.push(beats[i]!);
    memo.lines.push(line);
  }
  return memo.lines;
}
export const narrate = (beats: readonly Beat[]) => (beats.length ? story(beats)[beats.length - 1]! : '');

export const opening = () => 'Once there was one paper crown, and two who had measured for it. Are you lying comfortably?';

// -------------------------------------------------------------------------------------------- the ending
/** The child nearest to the winner, as in the scene; null when there are no children left. */
export function heirOf(beats: readonly Beat[], winner: Color): Who | null {
  const at = new Map<string, Square>();
  for (const f of 'abcdefgh') {
    at.set(`wp${f}2`, `${f}2` as Square);
    at.set(`bp${f}7`, `${f}7` as Square);
  }
  let king: Square = winner === 'w' ? 'e1' : 'e8';
  for (const b of beats) {
    if (b.capture) at.delete(b.capture.id);
    if (b.promotion) at.delete(b.id);
    else if (at.has(b.id)) at.set(b.id, b.to);
    if (b.piece === 'k' && b.color === winner) king = b.to;
  }
  const d = (q: Square) => Math.hypot(q.charCodeAt(0) - king.charCodeAt(0), Number(q[1]) - Number(king[1]));
  const first = [...at].sort((a, b) => d(a[1]) - d(b[1]) || a[0].localeCompare(b[0]))[0];
  return first ? who(first[0]) : null;
}
export function epilogue(result: Result, beats: readonly Beat[]): { title: string; text: string } {
  const r = rng(`${beats.map((b) => b.san).join('')}end`);
  const pick = <T,>(list: T[]) => list[Math.floor(r() * list.length)]!;
  const fallen = beats.filter((b) => b.capture).length;
  if (!result.winner) {
    const text = result.reason === 'stalemate'
      ? 'One of them had nowhere left to go, and the other had not noticed. They stood and looked at their shoes. The crown went back on its nail.'
      : result.reason === 'agreement'
        ? 'They looked at the crown, and at each other, and one of them said: "Shall we?" It hangs on its nail now, and on Sundays they both go to look at it.'
        : result.reason === 'repetition'
          ? 'They said the same thing three times, like people who are fond of each other. After that there was nothing for it but to hang up the crown and have tea.'
          : pick([
            'So there was nobody left who could settle it. Sun and moon stood in the sky at the same time, and the crown went back on its nail.',
            'It went on until nobody could remember who had started. Then they hung up the crown, a little crooked, and left the lamp on for each other.',
          ]);
    return { title: pick(['The Crown Goes Back on Its Nail', 'Sun and Moon Together']), text };
  }
  const win = kingOf(result.winner);
  const lost = kingOf(result.winner === 'w' ? 'b' : 'w');
  if (result.reason === 'timeout') return {
    title: 'Lights Out',
    text: pick([
      `${lost.name} was just about to. He had one foot in the air. But it is late, and that is all for tonight. We will never know what he was going to do. He says that it was very good.`,
      `That is enough for one evening. ${lost.name} says that he was not asleep, he was thinking with his eyes shut. The crown can wait. It has waited for so long.`,
    ]),
  };
  if (result.reason === 'resign') return {
    title: 'A Letter from the King',
    text: pick([
      `${lost.name} folded himself up, small and square, and left himself on the table as a letter. It says: "You have it. It never fitted. Kind regards." Then his house lay down, row after row, and slept.`,
      `He might have gone on, but there were children up past their bedtime. So ${lost.name} wrote one line, folded it twice, and put out the light in his own hall. ${win.name} kept the letter.`,
    ]),
  };
  const child = heirOf(beats, result.winner);
  if (!child) return { title: 'Half Each', text: `They tried it on, and it was too small, and there was no child left to give it to. So they tore it down the middle, and each king took a half. It is what they had wanted at the start. They would both rather have had the children.` };
  return {
    title: 'It Was Never Too Small',
    text: pick([
      `They fought for it for ${beats.length > 60 ? 'so many pages' : 'a whole evening'}, and it sat on ${win.name} like an egg cup on a bucket. Then somebody tried it on ${child.name}. It had been cut for a child. It had always been cut for a child.`,
      `${win.name} pushed, and ${win.name} pulled, and it popped off again. In the end ${child.name} got it, who had only come to watch. It fitted. ${fallen > 6 ? 'On the table they sat up to look.' : 'Nobody said anything for a while.'}`,
      `So ${win.name} had won a crown that did not go over his ears. ${child.name} held up both hands and asked: "May I?" And that was what it was for, all along. Good night.`,
    ]),
  };
}

// ----------------------------------------------------------------------------------------------- the film
type Scene = Told & { last: Career; fell: boolean; b: Beat };
/** Every kind of moment can be told in some words, whatever happened; nobody is given a "later" that they did not have. */
const FILM: Record<Moment['why'], (t: Scene) => string[]> = {
  opening: ({ h }) => [`It began with ${h.name}, who only wanted to see.`, `${big(h.name)} went first. If ${h.he} had stayed at home, we would have had an early night.`, `This is how it was before. Look how tidy. Then ${h.name} took a step.`],
  firstBlood: ({ h, v, fell }) => [
    ...(fell ? [`${big(v.name)} was the first to be put to bed. ${big(h.name)} would not be the last.`, `That was the first tape. ${big(h.name)} did not know yet that ${h.he} would lie on that table too.`] : [`${big(v.name)} was the first to be put to bed, and slept through all the rest.`]),
    'That was where the page tore. It never quite closed again.', `Up to here everybody was still in the book. Then ${v.name} was not.`],
  firstQueenFall: ({ v }) => [`The night they turned the lamp down for ${v.name}.`, `${big(v.name)} left, and nobody walked in the middle of the page for a while.`],
  giantFalls: ({ h, v }) => [`${big(h.name)} was so small. ${big(v.name)} had stopped looking down.`, `They still tell the little ones about ${h.name} and ${v.name}.`],
  veteran: ({ h, last }) => [last.taken.length > 3 ? `By then ${h.name} had a rosette. There would be more to regret.` : `This was the evening that ${h.name} got a rosette, and did not know where to put it.`, `Three of them had met ${h.name}. They are all on the table.`],
  lastStand: ({ king }) => [`They all stood round ${king.name} once more, as in the old pictures.`, `The page had become very large round ${king.name}.`],
  kingAlone: ({ king }) => [`And then ${king.name} was the only one left who knew the way home.`],
  siege: () => ['That one square. I had to sew it twice.', 'Always there. One could put a finger through the page.', 'If the book falls open by itself, it falls open here.'],
  revenge: ({ h, a, v, b }) => [b.avenges ? `${big(h.name)} remembered ${a.name}.` : `${big(h.name)} had not forgotten.`, `So ${v.name} was sent to bed as well. It evened nothing out.`],
  doubleCheck: ({ king }) => [`Two at once. ${big(king.name)} dreamed about it for years.`, `Two at once, and only one ${king.name}.`],
  kingWalks: ({ h }) => [`${big(h.name)} went for a walk, and the whole book held its breath.`, `It was no weather for a king. ${big(h.name)} went all the same.`],
  homecoming: ({ h }) => [`${big(h.name)} came home, and it was not over yet.`, `Home again. Somebody had moved the chairs.`],
  threshold: ({ h }) => [`One step from the edge, ${h.name} heard the paper rustle.`, `${big(h.name)} had come to the last line but one.`],
  castle: ({ h }) => [`${big(h.name)} and the tower did their one dance.`, 'They moved house in the middle of a quarrel.', `Up went ${h.name}, under went the tower. They had practised.`],
  promotion: ({ b }) => {
    const { name } = who(b.id);
    const kind = PLAIN[b.promotion ?? 'q'];
    return [`There had been a ${kind} folded up in ${name} from the very first page.`, `${name} was unfolded, and unfolded again, and was a ${kind}. We should have asked.`, `Turn back and look at ${name} on page one. One can see the ${kind}, if one knows.`];
  },
  offering: ({ h }) => [`${big(h.name)} went where ${h.he} knew ${h.he} could not stay. Nobody understood it until later.`, `${big(h.name)} put down ${h.his} things, and went and stood there.`],
  journey: ({ h }) => [`${big(h.name)} had come a long way for this.`],
  check: ({ h, king }) => [`${big(king.name)} looked up, and there was ${h.name}.`, `${big(h.name)} coughed, and ${king.name} went quite white round the edges.`, `They had to turn ${king.name} round to his other face.`, `It was only a look. ${big(king.name)} felt it through three layers of card.`],
  shield: ({ h, king }) => [`${big(h.name)} stood in between.`, `Between ${king.name} and all that there was only ${h.name}, one sheet thick.`],
  escape: ({ h }) => [`${big(h.name)} moved over by one square, and called it a stroll.`, `${big(h.name)} held on to his hat, and went.`],
  answer: ({ h, v }) => ['One does not frighten a king for nothing.', `${big(v.name)} had come too close to the king. ${big(h.name)} mentioned it.`],
  lastOfKind: ({ v }) => [`After ${v.name} there were none of that kind left.`, `They looked for another one like ${v.name}, in the box, under the lid. No.`],
  neverLeftHome: ({ v }) => [`${big(v.name)} never did get out of the front door.`, `${big(v.name)} had only just finished packing.`],
  recapture: ({ h, v }) => [`${big(v.name)} had stood there for one move. Then came ${h.name}.`, `And at once ${h.name} came round the corner, and ${v.name} had to go too.`],
  longHush: () => ['For a long time nobody touched anybody. I liked that part.', 'Here it was so quiet that I read in a whisper.'],
  capture: ({ h, v }) => [
    `${big(h.name)}, and ${v.name}. Neither of them had wanted to come.`, `Here we have to lift out ${v.name}. Mind the corners.`, `${big(v.name)} left a mark on the page. Put your finger there. That is where ${v.he} stood.`,
    `It was ${h.name} who came for ${v.name}. They did not look at each other.`, `And that was the last page with ${v.name} in it.`, `The glove was careful with ${v.name}. It always is.`],
  ending: ({ b, king }) => [b.end?.kind === 'checkmate' ? `So ${king.name} folded himself down, and the crown came off its nail.` : 'And here somebody shut the book, with a finger still in it.'],
} as Record<Moment['why'], (t: Scene) => string[]>;

/** The words for one scene of the film. The whole film is told at once, so that no sentence comes back in it. */
export function caption(m: Moment, beats: readonly Beat[]): string {
  const used = new Set<string>();
  const say = ({ ply, why }: Moment) => {
    const b = beats[ply - 1];
    if (!b) return '';
    const lines = (FILM[why] ?? FILM[b.capture ? 'capture' : 'check'])({
      ...told(beats, ply - 1), last: lastOf(beats, b.id), fell: beats.some((x) => x.ply > ply && x.capture?.id === b.id),
    });
    const start = Math.floor(rng(`${beats.map((x) => x.san).join('')}${ply}caption`)() * lines.length);
    for (let i = 0; i < lines.length; i++) {
      const k = (start + i) % lines.length;
      if (used.has(`${why}${k}`)) continue;
      used.add(`${why}${k}`);
      return lines[k]!;
    }
    return lines[start]!;
  };
  for (const other of keyMoments(beats)) {
    const line = say(other);
    if (other.ply === m.ply && other.why === m.why) return line;
  }
  return say(m);
}
const lastOf = (beats: readonly Beat[], id: string): Career => [...beats].reverse().find((b) => b.hero.id === id)!.hero;
/** Read on its own, and followed by the name of the piece: "Perkin who asks why, pawn". */
export const character = (id: string, type: PieceSymbol) => {
  const more: Record<string, string> = {
    wpa: 'the eldest', wpb: 'with the parting', wpc: 'in the red band', wpd: 'with the curls', wpe: 'who asks why', wpf: 'who counts things', wpg: 'in the other red band', wph: 'the youngest',
    bpa: 'the eldest', bpb: 'who whispers', bpc: 'who collects string', bpd: 'who is never cold', bpe: 'who bites', bpf: 'who sleeps with a light on', bpg: "in somebody's old coat", bph: 'the youngest',
    wnb: 'the rocking horse', wng: 'who wants to be a real one', bnb: 'who is afraid of the wind', bng: 'who kicks',
  };
  const { name } = who(id);
  if (id[1] === 'p' && type !== 'p') return `${name}, unfolded`;
  if (type === 'q' || type === 'k') return `${name.replace(/^(Queen|King) /, '')} of the House of ${HOUSE[id[0] as Color]}`;
  const m = more[id.slice(0, 3)];
  return m ? `${name} ${m}` : big(name);
};
