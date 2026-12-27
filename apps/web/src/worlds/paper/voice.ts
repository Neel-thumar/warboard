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
/** Printer's quotation marks: the straight ones look like closing ones in this face. */
export const curly = (s: string) => s.replace(/(^|[\s(])"/g, '$1“').replace(/"/g, '”').replace(/'/g, '’');
const big = (s: string) => s[0]!.toUpperCase() + s.slice(1);

type Told = { b: Beat; h: Who; v: Who; a: Who; how: Manner | null; king: Who; n: number; house: string; other: string };
type Line = (t: Told) => string;
const POOL: Record<string, Line[]> = {
  first: [
    ({ h, v }) => `${big(h.name)} got to ${v.name} first. Now there is a tear in the book, and one bed made up on the table.`,
    ({ h, v }) => `And that was ${v.name}, out of the story and into bed. ${big(h.name)} looked as if ${h.he} would like to give ${v.him} back.`,
    ({ v }) => `The first one is always the worst. We put ${v.name} at the end of the table, where there is still some light.`,
    ({ v }) => `Oh. That was ${v.name}. Shall I go on? Hold the corner of the page for me.`,
    ({ h, v }) => `${big(h.name)} had asked ${v.name} to tea, only last week. The cups are still out.`,
    ({ v, other }) => `Riiip. That was ${v.name}. In the House of ${other} they laid one place fewer.`,
    ({ h, v }) => `Until then it had all been manners. Then ${h.name} met ${v.name}, and the page got its first tear.`,
    ({ h, v }) => `${big(h.name)} took ${v.name}. I mended the page with tape. ${big(v.name)} I could not mend tonight.`,
  ],
  queen: [
    ({ v, h }) => `${big(v.name)} went without a word, which was not like her. ${big(h.name)} bowed. So did everybody.`,
    ({ v }) => `No more ${v.name}. She had cut every one of those skirts herself, you know, and never told a soul.`,
    ({ v }) => `They turned the lamp down for ${v.name}. It seemed the least that could be done for a queen.`,
    ({ v, other }) => `${big(v.name)} folded up very small. In the House of ${other} somebody stopped the clocks.`,
    ({ v, h }) => `It was ${h.name} who came for ${v.name}. She put down her fan first. She was brought up like that.`,
    ({ v }) => `Good night, ${v.name}. One could hear the skirt settle for quite a while.`,
  ],
  alone: [
    ({ king }) => `${big(king.name)} looked to the left, and to the right. Then he counted himself. One.`,
    ({ king }) => `That was the last of his people. ${big(king.name)} said good evening to an empty row, and it did not answer.`,
    ({ king }) => `Now ${king.name} had the whole house to himself. He had often wished for that. He did not like it.`,
  ],
  queened: [
    ({ h }) => `There was more paper in ${h.name.replace('Queen ', '')} than anybody had thought. Unfold once, unfold again: ${h.name}. She had been in there all along.`,
    ({ h }) => `"I always said so," said ${h.name}, still a little creased. Nobody could remember that she had said anything.`,
    ({ h }) => `Mind the creases, they never quite come out. ${big(h.name)} will not mind. They show how far it was.`,
    ({ h }) => `${big(h.name)} looked down, saw shoes a long way off, and understood that they were hers.`,
  ],
  towered: [
    ({ h }) => `It could have been a queen. It wanted to be a tower. ${big(h.name)}, with windows. Well, why not.`,
    ({ h }) => `Unfold, unfold, and there was a whole house in there. ${big(h.name)} had been carrying it all this way.`,
  ],
  horsed: [
    ({ h }) => `Unfold, unfold, and a horse got up. ${big(h.name)} had asked for a horse every birthday.`,
    ({ h }) => `Not a queen: a horse. "Better," said ${h.name}, and rocked.`,
  ],
  priested: [
    ({ h }) => `Everybody expected a queen. Out came a hat, a staff and a good deal of quiet: ${h.name}.`,
    ({ h }) => `${big(h.name)}, as of today. The hat was in there too, folded eleven times.`,
  ],
  both: [
    ({ king }) => `Two at once, and both at ${king.name}! That is not in every copy of this book.`,
    ({ king }) => `One of them moved, and there were two of them looking at ${king.name}. He did not know which way to be frightened, so he did both.`,
  ],
  giant: [
    ({ h, v }) => `${big(h.name)} is this high. ${big(v.name)} was this high. And yet.`,
    ({ h, v }) => `Nobody had told ${h.name} that one cannot do that to ${v.name}. That is how it is usually done.`,
    ({ h, v }) => `"Was that ${v.name}?" said ${h.name}, quite pale. It was. It had been.`,
    ({ h, v }) => `${big(v.name)} had been looking for somebody larger. Then there was ${h.name}, at about the height of ${v.his} knee.`,
    ({ h, v }) => `Down came ${v.name}. ${big(h.name)} looked behind ${h.him} to see who had done it.`,
    ({ h, v }) => `They will ask ${h.name} to tell the one about ${v.name} every evening from now on. ${big(h.he)} will tell it badly.`,
  ],
  veteran: [
    ({ h, v }) => `With ${v.name} that made three. Somebody pinned a rosette on ${h.name}, who would rather have had a chair.`,
    ({ h }) => `${big(h.name)} has a rosette now. The neighbours are very polite, and stand a little further off.`,
    ({ h }) => `Three. ${big(h.name)} does not count them. The table does.`,
    ({ h, v }) => `First the others, and now ${v.name}. ${big(h.name)} was given a rosette, and wore it on the inside.`,
    ({ h }) => `It is a nice rosette. ${big(h.name)} asked what it was for, and nobody liked to say.`,
  ],
  kingTakes: [
    ({ h, v }) => `${big(h.name)} saw to ${v.name} himself. He has people for that. He looked round for them.`,
    ({ h, v }) => `Kings are not supposed to touch the scissors. ${big(h.name)} says that ${v.name} started it.`,
    ({ h, v }) => `${big(h.name)} got up from his chair for ${v.name}. That is an honour, if you like.`,
    ({ h, v }) => `"Must I do everything myself?" said ${h.name}, and did ${v.name} himself.`,
    ({ h, v }) => `${big(v.name)} had come to see the king. Now ${v.he} had seen him.`,
  ],
  revenge: [
    ({ v, a, h }) => `That was for ${a.name}. ${big(h.name)} did not say so, but ${v.name} knew.`,
    ({ v, a }) => `${big(v.name)} had put ${a.name} to bed. Now they lie on the same table, and I hope that they talk.`,
    ({ a, h, v }) => `When ${v.name} was down, ${h.name} looked over at ${a.name}, on the table. There. Well. It did not help much.`,
    ({ a, v }) => `First ${v.name} came for ${a.name}, and then somebody came for ${v.name}. One could go on like that all night. They do.`,
    ({ a, h, v }) => `${big(h.name)} had promised ${a.name} something. ${big(v.name)} was the something.`,
  ],
  lastOfKind: [
    ({ v, other, b }) => `${big(v.name)} was the last ${PLAIN[b.capture!.type]} in the House of ${other}. They keep the empty place dusted.`,
    ({ v, b }) => `After ${v.name} there is not one ${PLAIN[b.capture!.type]} left over there. The mould is lost.`,
    ({ v, other, b }) => `No more ${PLAIN[b.capture!.type]}s in the House of ${other}. ${big(v.name)} was asked to put out the light.`,
  ],
  siege: [
    ({ v }) => `${big(v.name)} fell on that square again! The page is worn right through there. One can see another story underneath.`,
    ({ n, v }) => `${big(v.name)}, on the same square. That makes ${COUNT[n] ?? 'more than I can count'}. I sewed it up as well as I could, in red, because the brown had run out.`,
    ({ v, n }) => `Why always there? ${big(v.name)} was number ${COUNT[n] ?? 'I do not know what'} on that one square, and everybody had been warned.`,
    ({ h, v }) => `${big(h.name)} took ${v.name} where the paper is thinnest. Do not press on it with your finger.`,
    ({ v }) => `That square has eaten ${v.name} too. It is no bigger than the others. I have measured.`,
  ],
  home: [
    ({ v }) => `${big(v.name)} had not taken a single step yet. The shoes are as good as new.`,
    ({ v }) => `Poor ${v.name}. All dressed, and never once been out.`,
    ({ v }) => `${big(v.name)} was going to go tomorrow. There was already a list.`,
    ({ h, v }) => `${big(v.name)} was still at home when ${h.name} called. One should always look through the little window first.`,
    ({ v }) => `They found ${v.name} exactly where the evening had begun, with the hat still on its peg.`,
  ],
  recapture: [
    ({ h, v }) => `${big(v.name)} stood there for one move. It was a nice view. Then ${h.name} came.`,
    ({ h, v }) => `And straight away ${h.name} took ${v.name} in return. It was getting crowded on the table.`,
    ({ h, v }) => `${big(h.name)} had been waiting for ${v.name} just round the corner, trying not to breathe.`,
    ({ h, v }) => `"My turn," said ${h.name}. ${big(v.name)} had only just sat down.`,
    ({ h, v }) => `That is how it goes: one comes, and then the next one comes. This time it was ${h.name}, and ${v.name} who had to go.`,
    ({ h, v }) => `${big(v.name)} had not even unpacked when ${h.name} stood at the door.`,
  ],
  passing: [
    ({ h, v }) => `${big(v.name)} had gone by quickly and thought that nobody saw. ${big(h.name)} gave the paper one small push, and round it went, and round.`,
    ({ v }) => `There is an old rule about passing. Hardly anybody knows it. ${big(v.name)} knows it now.`,
    ({ h, v }) => `Two steps at once, straight past ${h.name}, without a good evening. ${big(h.name)} took ${v.name} all the same.`,
  ],
  check: [
    ({ king }) => `${big(king.name)} turned over to his other face. He only wears that one when he must.`,
    ({ king, h }) => `${big(h.name)} looked at ${king.name}. It was that kind of look.`,
    ({ king }) => `"Sire," said somebody. "Yes, I see it," said ${king.name}.`,
    ({ king }) => `The crown on ${king.name} slipped a little. It does that when he swallows.`,
    ({ king, h }) => `A draught went through the castle and stopped at ${king.name}. It came from ${h.name}.`,
    ({ h, king }) => `${big(h.name)} coughed, and looked at ${king.name}. In a palace that is enough.`,
    ({ king, h }) => `"Is that for me?" said ${king.name}. It was ${h.name}, and it was for him.`,
    ({ king, h }) => `${big(king.name)} would not say that he was frightened of ${h.name}. He said that it was chilly.`,
  ],
  shield: [
    ({ h, king }) => `${big(h.name)} stepped in between. ${big(king.name)} has never forgotten it, though he has never mentioned it.`,
    ({ h, king }) => `Somebody had to stand in front of ${king.name}, and it was ${h.name}. Paper is thin. It still counts.`,
    ({ h, king }) => `"Behind me, sire," said ${h.name}. ${big(king.name)} was there already.`,
    ({ h }) => `${big(h.name)} made ${h.him}self as wide as ${h.he} could. It is not very wide.`,
  ],
  escape: [
    ({ h }) => `${big(h.name)} moved over by one square, as if he had been meaning to.`,
    ({ h }) => `"I am not running," said ${h.name}, walking faster.`,
    ({ h }) => `${big(h.name)} held on to his hat and went to stand somewhere else.`,
    ({ h }) => `${big(h.name)} remembered something that he had left on the next square.`,
    ({ h }) => `One step to the side. ${big(h.name)} has got out of whole wars like that.`,
    ({ h }) => `${big(h.name)} went on tiptoe. A king on tiptoe is still quite loud.`,
  ],
  answer: [
    ({ h, v }) => `${big(v.name)} had frightened the king. ${big(h.name)} found that rude, and said so.`,
    ({ v }) => `One should not frighten a king and then stand there admiring it, ${v.name}.`,
    ({ h, v }) => `${big(v.name)} said boo to the king. ${big(h.name)} said good night to ${v.name}.`,
    ({ h, v }) => `"Who was that?" said the king. "Nobody, sire. Not any more," said ${h.name}, and folded up ${v.name}.`,
  ],
  castle: [
    ({ h }) => `The tower lay down flat, slid under ${h.name}'s feet, and got up on the other side. They had practised at night.`,
    ({ h }) => `${big(h.name)} moved house. He took the tower and left the good chairs.`,
    ({ h }) => `Up went ${h.name}, under went the tower. It is the only dance that he knows.`,
    ({ h }) => `${big(h.name)} likes a corner. One can only be surprised from two sides.`,
    ({ h }) => `"Mind your head," said the tower. ${big(h.name)} was already over it, and rather pleased with himself.`,
    ({ h }) => `${big(h.name)} changed places with his own tower. It is allowed, but only once.`,
  ],
  walks: [
    ({ h }) => `${big(h.name)} went for a walk in the middle of it all, with his hands behind his back.`,
    ({ h }) => `Kings hardly ever see this part of the page. ${big(h.name)} said that the light was better.`,
    ({ h }) => `Where is ${h.name} off to? Nobody dares to ask him. He does not know either.`,
    ({ h }) => `${big(h.name)} is a long way from his chair. They have sent somebody after him with a scarf.`,
  ],
  threshold: [
    ({ h }) => `${big(h.name)} could read the other house's letters from there. ${big(h.he)} could feel something rustle inside.`,
    ({ h }) => `One more step and there is no more book. ${big(h.name)} looked over the edge. It is dark, and smells of glue.`,
    ({ h }) => `${big(h.name)} had come almost to the end of the page, on those legs. Something in ${h.him} wanted to be unfolded.`,
  ],
  homecoming: [
    ({ h }) => `${big(h.name)} came home and found everything where ${h.he} had left it. ${big(h.he)} did not say where ${h.he} had been.`,
    ({ h }) => `Back where ${h.he} began. ${big(h.name)} says that it looks smaller.`,
    ({ h }) => `${big(h.name)} is home again. The soup was still warm. That is how short a war can be.`,
    ({ h }) => `"I only went to look," said ${h.name}, back on ${h.his} own square.`,
  ],
  hush: [
    () => 'It has been quiet for some time. One can hear the glue dry.',
    () => 'Nobody has touched anybody for ages. Somewhere a page wants to turn, and does not dare.',
    () => 'So quiet. The mouse has started on the corner of chapter two.',
    () => 'They walk round each other so carefully now. It would almost do as a peace.',
  ],
  // -------- how it was done
  tear: [
    ({ h, v }) => `${big(h.name)} took ${v.name} in ${h.his} teeth, and there was a sound that every book is afraid of.`,
    ({ v }) => `Half of ${v.name} noticed at once. The other half needed a moment.`,
    ({ v }) => `I have kept the other half of ${v.name}. One never knows.`,
    ({ h, v }) => `${big(h.name)} says that ${v.name} was like that when ${h.he} found ${v.him}. In two.`,
  ],
  kick: [
    ({ h, v }) => `${big(h.name)} turned round, and ${v.name} thought: good, that is that. It was not.`,
    ({ v }) => `${big(v.name)} went over three hedges and a church. ${big(v.he)} says that the view was worth it.`,
    ({ h, v }) => `One does not stand behind a horse, ${v.name}. ${big(h.name)} has said so before.`,
    ({ h, v }) => `${big(h.name)} did it with the hind legs, so as not to have to look at ${v.name}.`,
  ],
  poke: [
    ({ h, v }) => `${big(h.name)} poked ${v.name} with one careful finger, to see. So that is what happens.`,
    ({ v }) => `The glove came for ${v.name}. It is always very gentle with the collar.`,
    ({ h, v }) => `"Sorry," said ${h.name}. "Don't mention it," said ${v.name}, already up in the air.`,
    ({ h, v }) => `${big(h.name)} only wanted to know whether ${v.name} was glued down. ${big(v.he)} was not.`,
    ({ h, v }) => `Over went ${v.name}. ${big(h.name)} hid the finger behind ${h.his} back.`,
  ],
  ball: [
    ({ h, v }) => `${big(h.name)} made a ball of ${v.name}. ${big(h.he)} was told off. It was quite a good ball.`,
    ({ v }) => `One can iron ${v.name} flat again. One never does.`,
    ({ h, v }) => `Crumple, crumple. ${big(h.name)} had to use both hands for ${v.name}.`,
    ({ h, v }) => `${big(v.name)} went into a very small ball, and ${h.name} looked round to see who was watching. We were.`,
  ],
  post: [
    ({ h, v }) => `${big(h.name)} stamped ${v.name}, second class, and posted ${v.him} through the page.`,
    ({ v }) => `${big(v.name)} was delivered to the table a moment later. The post is better than people say.`,
    ({ h, v }) => `"Any last address?" said ${h.name}. ${big(v.name)} could not think of one, so it was the table.`,
    ({ h, v }) => `Thump, went the stamp, and off went ${v.name}. ${big(h.name)} has beautiful handwriting.`,
  ],
  slip: [
    ({ h, v }) => `ERRATUM. For "${v.name}", read "${h.name}". The printer regrets it.`,
    ({ v }) => `They have pasted a slip over ${v.name}. If you hold the page up to the lamp, ${v.he} is still there.`,
    ({ h, v }) => `${big(h.name)} does not hurt anybody. He corrects them. ${big(v.name)} has been corrected.`,
    ({ h, v }) => `${big(v.name)} was a printing mistake, says ${h.name}. The shoes still look out at the bottom.`,
  ],
  press: [
    ({ h, v }) => `${big(h.name)} sat down on ${v.name}. After that ${v.name} was very good at being short.`,
    ({ v }) => `Press ${v.name} flat, let go, and out of the window. Springs are like that. I had one in a sofa.`,
    ({ h, v }) => `${big(h.name)} did not see ${v.name}. It is hard to look down when one is a tower.`,
    ({ h, v }) => `${big(v.name)} held up ${h.name} for a whole second. Not many can say that.`,
  ],
  box: [
    ({ h, v }) => `${big(h.name)} is a box, when it comes to that. ${big(v.name)} knocked. ${big(v.name)} waved. It was a good box.`,
    ({ h, v }) => `${big(v.name)} lives in ${h.name} now. One hears a little cough, some evenings.`,
    ({ h, v }) => `${big(h.name)} opened, and closed, and where ${v.name} had been there was a tidy square.`,
    ({ h, v }) => `"There is room for one more," said ${h.name}, and it was ${v.name}.`,
  ],
  dart: [
    ({ v }) => `Fold, fold, fold, and ${v.name} could fly. ${big(v.he)} had always wondered whether ${v.he} could.`,
    ({ h, v }) => `${big(h.name)} threw ${v.name} once round the castle. The wrist, she says, it is all in the wrist.`,
    ({ h, v }) => `${big(h.name)} never touches anybody. She folds them, and lets them go. Good flight, ${v.name}.`,
    ({ v }) => `There went ${v.name}, past both towers and under a cloud, and landed almost straight.`,
  ],
  boat: [
    ({ h, v }) => `${big(h.name)} folded ${v.name} into a boat. ${big(v.name)} had always wanted to see the sea.`,
    ({ v }) => `And away sailed ${v.name}, over all our heads, and never got wet once.`,
    ({ h, v }) => `${big(h.name)} waved with her fan until ${v.name} was quite out of sight. That is, on the table.`,
    ({ v }) => `Seven folds, and ${v.name} was seaworthy. There is no sea. We do not tell ${v.him}.`,
  ],
  snip: [
    ({ h, v }) => `Along the dotted line, please, said ${h.name}. ${big(v.name)} left ${v.his} shoes. They are still there, side by side.`,
    ({ v }) => `Snip, snip. ${big(v.name)} looked down and said: oh, those were mine.`,
    ({ h, v }) => `${big(h.name)} only nodded, and the scissors came for ${v.name}. Kings do not run with scissors.`,
  ],
  tab: [
    ({ h, v }) => `${big(h.name)} pulled the tab that says PULL, and it came off in his hand. ${big(v.name)} laughed so much that ${v.he} fell over.`,
    ({ v }) => `The tab never worked, not even in the shop. ${big(v.name)} went down by ${v.him}self, out of politeness.`,
    ({ h, v }) => `${big(h.name)} pulled, and pulled again. In the end ${v.name} felt sorry for him, and lay down.`,
  ],
  // -------- hardly anything
  /** Black's first move, now and then. White's first has its own words, in BEGIN. */
  answered: [
    ({ h }) => `And ${h.name} came out too, so as not to be rude.`,
    ({ h, house }) => `In the House of ${house} they sent ${h.name}. They had drawn lots.`,
    ({ h }) => `"We can do that as well," said ${h.name}.`,
    ({ h }) => `${big(h.name)} had been watching through the curtain. Now ${h.he} came out.`,
    ({ h }) => `${big(h.name)} brought a sandwich, in case it took all evening.`,
    ({ h }) => `Then ${h.name} came forward from the other side. And that was the beginning.`,
  ],
  horse: [
    ({ h }) => `${big(h.name)} went over everybody's heads. ${big(h.he)} has never understood fences.`,
    ({ h }) => `${big(h.name)} jumped, rocked, and looked round for somebody with sugar.`,
    ({ h }) => `Two along and one across: ${h.name} cannot walk straight, and is proud of it.`,
    ({ h }) => `${big(h.name)} was in the back row, and then ${h.he} was not. The children felt a breeze.`,
    ({ h }) => `${big(h.name)} came down with a clop and pretended that it had been the right place all along.`,
  ],
  bishop: [
    ({ h }) => `${big(h.name)} came along sideways. He says that the straight way is for people without thoughts.`,
    ({ h }) => `${big(h.name)} slid out with a small dry sound, like a letter.`,
    ({ h }) => `${big(h.name)} keeps to his own colour. He has never set foot on the other one, and has opinions about it.`,
    ({ h }) => `Somebody had left a gap, and ${h.name} was through it, hat and all.`,
    ({ h }) => `${big(h.name)} went a long way without appearing to move. It is a matter of the hem.`,
  ],
  tower: [
    ({ h }) => `When ${h.name} moves, the cups shake in both houses.`,
    ({ h }) => `${big(h.name)} got up and walked. The families inside held on to the furniture.`,
    ({ h }) => `${big(h.name)} set out. Towers think for a long time, and then they do not turn round.`,
    ({ h }) => `Step, step, step. ${big(h.name)} has only two boots, and they are both left ones.`,
  ],
  lady: [
    ({ h }) => `${big(h.name)} turned round once, and there she was. Nobody has ever seen the walking part.`,
    ({ h }) => `${big(h.name)} went out without a coat.`,
    ({ h }) => `${big(h.name)} may go wherever she likes. She likes to be asked where.`,
    ({ h }) => `There was a rustle, and everybody stood up a little straighter. ${big(h.name)} was out.`,
  ],
  king: [
    ({ h }) => `${big(h.name)} tried the next square with his stick. It held. He took one step, and it was written down.`,
    ({ h }) => `${big(h.name)} moved his chair. A king's chair takes some moving.`,
    ({ h }) => `${big(h.name)} went one square, and had to sit down.`,
    ({ h }) => `${big(h.name)} stretched his legs. There are only two of them, and they are short.`,
  ],
  child: [
    ({ h }) => `${big(h.name)} went one further, because ${h.he} had said that ${h.he} would.`,
    ({ h }) => `${big(h.name)} looked back once. You may not go back, if you are small. It is a silly rule.`,
    ({ h }) => `"Is this far enough?" said ${h.name}. Nobody had told ${h.him} how far.`,
    ({ h }) => `${big(h.name)} can see over the hedge now.`,
    ({ h }) => `${big(h.name)} hummed a little, so as not to hear the quiet.`,
    ({ h }) => `${big(h.name)} came forward and stood very straight, as one does for a photograph.`,
    ({ h }) => `${big(h.name)} was told to stay where somebody could see ${h.him}. Everybody could see ${h.him}.`,
    ({ h }) => `One small step. ${big(h.name)} looked round to see whether it had been noticed.`,
  ],
  small: [
    () => 'I like this page. Nothing happens on it, and everybody is still here.',
    ({ house }) => `In the House of ${house} they had left the light on in the kitchen.`,
    () => 'Wait, I have turned two pages at once. No. No, that was right.',
    () => 'There used to be a coffee ring just here. It was the best moon in the book.',
    ({ b }) => (b.ply < 31 ? '' : 'Are you still awake? Good. So are they.'),
    ({ b }) => (b.ply < 41 ? '' : 'It is getting late in the book. Somebody has lit the windows.'),
  ],
};
const COUNT: Record<number, string> = { 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight' };
/** The very first step. Only that step is known here, so each has its own words, and they are few: they will be heard again. */
const BEGIN: Record<string, string> = {
  wpa: 'Wren went first, close along the edge, where one can hold on.',
  wpb: 'Posy went first, and looked round to see whether it had been allowed.',
  wpc: 'Tam went first. He had tied his red band twice.',
  wpd: 'Basil went first. He had packed for three days.',
  wpe: 'Perkin went first. "I am only going to look," he said.',
  wpf: 'Nell went first. One, she counted.',
  wpg: 'Hob went first, which surprised everybody, and Hob most of all.',
  wph: 'Clover went first. She is the youngest, and nobody had told her that one waits.',
  wnb: 'Biscuit went first, straight over the heads of the children.',
  wng: 'Captain could not wait for the children. He went first, and over the top.',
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
  add(b.ply === 2 && !b.capture, 'answered', 0.3);
  if (!b.capture && !b.check && b.ply > 2) {
    add(b.hero.path.length === 2, { p: 'child', n: 'horse', b: 'bishop', r: 'tower', q: 'lady', k: 'king' }[b.piece], b.piece === 'p' ? 0.12 : 0.26);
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
    const t = told(beats, i);
    const r = rng(`${beats.slice(0, i + 1).map((b) => b.san).join('')}`);
    let line = '';
    if (i === 0) line = BEGIN[beats[0]!.id.slice(0, 3)] ?? '';
    // After a line there is usually a rest, unless something happens that cannot be passed over.
    const talked = memo.lines.slice(-2).filter(Boolean).length;
    for (const [pool, chance] of i ? subjects(t) : []) {
      const free = POOL[pool]!.map((_, k) => `${pool}${k}`).filter((k, n) => !memo.used.has(k) && POOL[pool]![n]!(t));
      if (!free.length || r() > (chance < 1 ? chance * (1 - talked * 0.3) : 1)) continue;
      const key = free[Math.floor(r() * free.length)]!;
      memo.used.add(key);
      line = POOL[pool]![Number(key.slice(pool.length))]!(t);
      break;
    }
    if (beats[i]!.end) line = '';
    memo.beats.push(beats[i]!);
    memo.lines.push(curly(line));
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
/** Short on purpose: on a small phone the card lies over the board. Titles up to 28 letters, texts up to 110. */
export function epilogue(result: Result, beats: readonly Beat[]): { title: string; text: string } {
  const r = rng(`${beats.map((b) => b.san).join('')}end`);
  const card = (titles: string[], texts: string[]) => {
    const [title, text] = [titles, texts].map((list) => curly(list[Math.floor(r() * list.length)]!));
    return { title: title!, text: text! };
  };
  if (!result.winner) return card(['Back on Its Nail', 'Sun and Moon Together'], result.reason === 'stalemate'
    ? ['One had nowhere left to go, and the other had not noticed. They looked at their shoes. Nobody took the crown.', 'He could not take one step more, and nobody was chasing him. So they hung up the crown and helped him sit down.']
    : result.reason === 'agreement'
      ? ['They looked at the crown, and at each other. "Shall we?" It hangs on its nail now, and both may look at it.', '"It would not have fitted you either," said one king. They laughed, and left the crown where it was.']
      : result.reason === 'repetition'
        ? ['They said the same thing three times, like people who are fond of each other. Then they had tea.', 'Round and round and round again. In the end they noticed that it was a dance.']
        : ['Nobody was left who could settle it. Sun and moon stood in the sky together, and the crown stayed up.', 'It went on until nobody knew who had started. Then they left the lamp on for each other.']);
  const win = kingOf(result.winner).name;
  const lost = kingOf(result.winner === 'w' ? 'b' : 'w').name;
  if (result.reason === 'timeout') return card(['Lights Out'], [
    `${lost} was just about to. He had one foot in the air. But it is late, and that is all for tonight.`,
    `${lost} says that he was not asleep. He was thinking with his eyes shut. The crown can wait.`,
  ]);
  if (result.reason === 'resign') return card(['A Letter from the King'], [
    `${lost} folded himself up and left himself as a letter: "You have it. It never fitted. Kind regards."`,
    `It was past bedtime. ${lost} wrote one line, and put out his light. ${win} kept the letter.`,
  ]);
  const child = heirOf(beats, result.winner)?.name;
  if (!child) return card(['Half Each'], ['The crown was too small, and no child was left to give it to. So each king took a half. Neither has worn it.']);
  return card(['It Was Never Too Small'], [
    `It sat on ${win} like an egg cup on a bucket. Then ${child} tried it on. It had been cut for a child.`,
    `${win} pushed and pulled, and it popped off again. So ${child} got it, who had only come to watch. It fitted.`,
    `${win} had won a crown that did not go over his ears. "May I?" said ${child}. That was what it was for.`,
  ]);
}

// ----------------------------------------------------------------------------------------------- the film
type Scene = Told & { last: Career; fell: boolean; b: Beat };
/** Every kind of moment can be told in some words, whatever happened; nobody is given a "later" that they did not have. */
const FILM: Record<Moment['why'], (t: Scene) => string[]> = {
  opening: ({ h }) => [`It began with ${h.name}, who only wanted to see.`, `${big(h.name)} went first. If ${h.he} had stayed at home, we would have had an early night.`, `This is how it was before. Look how tidy. Then ${h.name} took a step.`],
  firstBlood: ({ h, v, fell }) => [
    ...(fell ? [`${big(v.name)} was the first to be put to bed. ${big(h.name)} would not be the last.`, `${big(v.name)} was the first one on the table. ${big(h.name)} did not know yet that ${h.he} would follow.`] : [`${big(v.name)} was the first to be put to bed, and slept through all the rest.`]),
    `Here the page tore, under ${v.name}. It never quite closed again.`, `Up to here everybody was still in the book. Then ${v.name} was not.`],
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
      return curly(lines[k]!);
    }
    return curly(lines[start]!);
  };
  for (const other of keyMoments(beats)) {
    const line = say(other);
    if (other.ply === m.ply && other.why === m.why) return line;
  }
  return say(m);
}
const lastOf = (beats: readonly Beat[], id: string): Career => [...beats].reverse().find((b) => b.hero.id === id)!.hero;
/** Read on its own, and followed by the name of the piece: "Perkin, who asks why, pawn". */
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
  return curly(m ? `${name}, ${m}` : big(name));
};
