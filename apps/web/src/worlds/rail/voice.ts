/** The announcer. Dry, fond of everybody, never late. Speaks when there is something to announce, and otherwise lets people read. */
import { keyMoments, type Beat, type Color, type Moment, type PieceSymbol, type Result } from '@chess/core';
import { rng } from '../kit/timeline';

export const WORD: Record<PieceSymbol, string> = { p: 'lantern', n: 'iron horse', b: 'signal', r: 'tower', q: 'express', k: 'station master' };
export const SIDES: Record<Color, string> = { w: 'the White Line', b: 'the Night Line' };
const NAMES: Record<Color, Record<PieceSymbol, Record<string, string>>> = {
  w: {
    p: { a: 'Mrs Tally', b: 'young Wick', c: 'Pim the porter', d: 'Tilda with the flag', e: 'Mr Single', f: 'the whistle boy', g: 'Miss Crumb from the buffet', h: 'old Button' },
    n: { b: 'Kettle', g: 'Biscuit' }, b: { c: 'Signal Nine', f: 'the crooked signal' }, r: { a: 'the West Tower', h: 'the East Tower' }, q: { d: 'the Early Duchess' }, k: { e: 'Mr Plumb' },
  },
  b: {
    p: { a: 'Mr Cinder', b: 'Nell the night porter', c: 'Late Larry', d: 'Mrs Ash', e: 'Mr Return', f: 'the lamp boy', g: 'Miss Moth from lost property', h: 'Two-Flask Tom' },
    n: { b: 'Clinker', g: 'Midnight' }, b: { c: 'Signal Thirteen', f: 'the sleepy signal' }, r: { a: 'the Coal Tower', h: 'the Water Tower' }, q: { d: 'the Late Duchess' }, k: { e: 'Mr Dusk' },
  },
};
/** The name somebody came with; a lantern keeps it, whatever is printed on the new ticket. */
const called = (id: string) => {
  const known = NAMES[id[0] as Color][id[1] as PieceSymbol], f = id[2]!;
  return known[f] ?? Object.values(known)[f > 'd' ? 1 : 0] ?? Object.values(known)[0]!;
};
export const character = (id: string, type: PieceSymbol) => (id[1] === 'p' && type !== 'p' ? `${called(id)}, now ${an(WORD[type])}` : called(id));
const an = (word: string) => `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`;

type Say = (h: string, v: string, b: Beat, past: readonly Beat[]) => string;
type If = (b: Beat, past: readonly Beat[]) => boolean;
/** A line, or a line that is only true sometimes. */
type Line = Say | [If, Say];
const says = (l: Line) => (typeof l === 'function' ? l : l[1]);
const holds = (l: Line, b: Beat, past: readonly Beat[]) => typeof l === 'function' || l[0](b, past);
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n: number) => COUNT[n] ?? String(n);
const own = (b: Beat) => (b.color === 'w' ? 'Mr Plumb' : 'Mr Dusk');
const other = (b: Beat) => (b.color === 'w' ? 'Mr Dusk' : 'Mr Plumb');
const line = (c: Color) => SIDES[c];
const theirs = (b: Beat) => line(b.color === 'w' ? 'b' : 'w');
const fell = (t: PieceSymbol) => (b: Beat) => b.capture?.type === t;
const stops = (b: Beat) => b.hero.path.length - 1;
/** The clock on the wall at this move, as the world shows it. */
const clock = (ply: number) => { const m = 22 * 60 + 52 + Math.min(67, Math.floor(ply / 2)); return `${Math.floor(m / 60)}.${String(m % 60).padStart(2, '0')}`; };

const COMMON = new Set(['e4', 'd4', 'c4', 'Nf3', 'e5', 'd5', 'c5', 'e6', 'c6', 'd6', 'Nf6', 'Nc6', 'Nc3']);
const BEGIN: Line[] = [
  (h, _v, b) => `The first service to ${b.to} has arrived. ${h} was the only passenger.`,
  (h) => `${h} is now travelling. Please do not wave, it makes the others nervous.`,
  (_h, _v, b) => `There is now a line to ${b.to}. There was no demand for one, but there it is.`,
  (h) => `The map has a new line on it. ${h} is pretending not to be proud.`,
  (_h, _v, _b, past) => `${called(past[0]!.id)} opened the network this evening. There was no ribbon.`,
  [(b) => b.piece === 'n', (h) => `${h} changes at the corner, as always. Horses do not like straight lines.`],
  [(b) => b.piece === 'b', (h) => `${h} has taken the incline. Please hold on to your hats.`],
  [(b, past) => past.slice(0, 2).every((o) => o.piece === 'p') && b.ply > 1, (_h, _v, _b, past) => `${called(past[0]!.id)} and ${called(past[1]!.id)} are on the platform. They have nodded.`],
  [(b) => b.ply === 4, (_h, _v, b) => `It is ${clock(b.ply)}. Four departures, no complaints.`],
];

/** The first that applies and still has a line wins. The number is how often it speaks at all. */
const TELL: [string, (b: Beat) => boolean, number, Line[]][] = [
  ['promotion', (b) => !!b.promotion, 1, [
    (h, _, b) => `${h} has reached the terminus, and is upgraded to ${WORD[b.promotion!]}. Third class is very quiet.`,
    (h, _, b) => `The ticket of ${h} has been punched. It is now good for ${an(WORD[b.promotion!])}.`,
    (h, _, b) => `${count(stops(b))} stops, on foot, with a lantern. ${h} has earned the seat.`,
    (h, _, b) => `Please note a change of rolling stock. ${h} now runs as ${an(WORD[b.promotion!])}.`,
    [(b) => b.promotion !== 'q', (h, _, b) => `${h} was offered the express, and asked for ${an(WORD[b.promotion!])} instead. We respect that.`],
  ]],
  ['alone', (b) => b.facts.includes('kingAlone'), 1, [
    (_h, _v, b) => `${other(b)} is now the entire staff of ${theirs(b)}. He has put on his good cap.`,
    (_h, _v, b) => `At ${theirs(b)}, all enquiries go to ${other(b)}. There is nobody else.`,
  ]],
  ['queen', (b) => b.facts.includes('firstQueenFall'), 1, [
    (_h, v) => `${v} is cancelled. We have never had to say that before.`,
    (_h, v) => `${v} will not run again tonight. Passengers are asked to remember her at full speed.`,
    (h, v, b) => `${v} was stopped at ${b.capture!.square} by ${h}. The buffet car is being shared out.`,
    (_h, v) => `This is an announcement for passengers waiting for ${v}. Please sit down first.`,
    (_h, v, b) => `The board turned over once, and ${v} was not on it any more. It is ${clock(b.ply)}.`,
    (h, v) => `${h} has taken ${v} out of service. The whole station heard the flaps.`,
  ]],
  ['double', (b) => b.facts.includes('doubleCheck'), 1, [
    (_h, _v, b) => `Two signals at danger, both for ${other(b)}. One would have been enough.`,
    (h, _v, b) => `${h} stepped aside, and there was another train behind. ${other(b)} has seen both.`,
  ]],
  ['veteran', (b) => b.facts.includes('veteran'), 1, [
    (h) => `That is three for ${h}, who now wears three brass pins. Nobody ordered them.`,
    (h, v) => `${v} was the third. ${h} has been given a badge, and does not look at it.`,
    (h) => `${h} has closed three stations this evening. The paperwork is excellent.`,
  ]],
  ['blood', (b) => b.facts.includes('firstBlood'), 1, [
    (h, v, b) => `The station at ${b.capture!.square} is closed. ${h} has the keys, and ${v} has gone home.`,
    (_h, v, b) => `We regret the first closure of the evening: ${v}, at ${b.capture!.square}.`,
    (h, v) => `${h} takes over from ${v}. The sign was still warm.`,
    (_h, v) => `${v} has been taken down. If you look closely, the wall is a little cleaner there.`,
    (h) => `Until now this was a timetable. ${h} has made it a dispute.`,
    (_h, v) => `${v} is no longer a stop. Please change your habits.`,
    [(b) => b.ply < 6, (_h, v) => `${v} had only just opened. The paint was wet.`],
    [(b) => b.ply > 12, (_h, v, b) => `${count(b.ply - 1)} departures without a closure, and then ${v}. It was a good run.`],
    [fell('p'), (_h, v) => `${v} is travelling on by replacement bus. There is always a bus.`],
    [fell('n'), (h, v) => `${v} has been led away by ${h}. There was hay. It was not eaten.`],
    [fell('b'), (_h, v) => `${v} is out. Trains should now look both ways.`],
    [(b) => b.facts.includes('neverLeftHome'), (_h, v) => `${v} was closed without ever having seen another station.`],
  ]],
  ['passing', (b) => !!b.capture?.enPassant, 1, [
    (h, v) => `${v} went straight through without stopping. ${h} is very strict about that.`,
    (h, v) => `${h} only went past. The draught did the rest. ${v} has asked for a witness.`,
  ]],
  ['revenge', (b) => b.facts.includes('revenge') && !!b.avenges, 0.9, [
    (h, v, b) => `${v} had closed ${called(b.avenges!)}. ${h} was on the next train.`,
    (h, _v, b) => `${h} says this has nothing to do with ${called(b.avenges!)}. It is on the form, though.`,
    (_h, v, b) => `${v} and ${called(b.avenges!)} are now on the same bus. We expect a silence.`,
    (h, v, b) => `First ${called(b.avenges!)}, then ${v}. ${h} calls it a connection.`,
    (h, _v, b) => `Somebody kept the lamp of ${called(b.avenges!)} lit. It was ${h}.`,
    (_h, v, b) => `A complaint about ${called(b.avenges!)} has been dealt with. It was addressed to ${v}.`,
    [(b) => b.facts.includes('recapture'), (h, v, b) => `${v} still had the keys of ${called(b.avenges!)} in hand. ${h} has them now.`],
    [(b) => !b.facts.includes('recapture'), (h, v, b) => `It is some time since ${called(b.avenges!)}. ${h} is late, but has arrived. Goodbye, ${v}.`],
    [(b) => b.piece === 'r', (h, _v, b) => `${h} is slow, but it writes everything down. ${called(b.avenges!)} was on page one.`],
    [(b) => b.piece === 'n', (h, _v, b) => `${h} came round the corner for ${called(b.avenges!)}. One hears the hooves for a while.`],
    [(b) => b.piece === 'p', (h, _v, b) => `${h} has swung the lantern twice. Once was for ${called(b.avenges!)}.`],
  ]],
  ['giant', (b) => b.facts.includes('giantFalls'), 0.9, [
    (h, v) => `${v} has been stopped by ${h}. Staff are asked not to applaud.`,
    (h, v) => `${h} is about as tall as a wheel of ${v}. That was tall enough.`,
    (h, v) => `Nobody at head office believes ${h} about ${v}. We have seen it.`,
    (h, v) => `${v} did not look down. We always say: mind ${h}.`,
    (h, v) => `A small delay for ${v}, caused by ${h}. It will be permanent.`,
  ]],
  ['siege', (b) => b.facts.includes('siege'), 0.8, [
    (_h, _v, b) => `${b.capture!.square} has now been closed ${count(b.fallenHere)} times. The screws are wearing out.`,
    (_h, _v, b) => `Passengers for ${b.capture!.square}: please do not get attached to anybody there.`,
    () => 'The same station again. The painter has asked for a chair.',
  ]],
  ['castle', (b) => !!b.castle, 0.9, [
    (_h, _v, b) => `Platform change: ${own(b)} is now standing where ${called(b.castle!.rookId)} was going, and the other way round.`,
    (_h, _v, b) => `The turntable has been used. ${own(b)} got on by himself and got off with a tower.`,
    (_h, _v, b) => `${own(b)} has moved to the quiet end of the platform. ${called(b.castle!.rookId)} keeps the wind off.`,
    (_h, _v, b) => `Two trains, one turntable, no scratches. ${own(b)} has written down the time.`,
    (_h, _v, b) => `${called(b.castle!.rookId)} has moved. One forgets that towers are on wheels here.`,
  ]],
  ['walks', (b) => b.facts.includes('kingWalks'), 0.9, [
    (_h, _v, b) => `${own(b)} has left the office. If you see him, he is fine, he only wants to look.`,
    (_h, _v, b) => `${own(b)} is inspecting the line in person. He has brought sandwiches.`,
  ]],
  ['kind', (b) => b.facts.includes('lastOfKind') && b.capture?.type !== 'q', 0.8, [
    (_h, v, b) => `With ${v}, the last ${WORD[b.capture!.type]} of ${theirs(b)} is out of service.`,
    (_h, v, b) => `${theirs(b)} had one ${WORD[b.capture!.type]} left. It was ${v}.`,
    (_h, v) => `There was only one of ${v}. There is now a gap in the timetable.`,
  ]],
  ['threshold', (b) => b.facts.includes('threshold'), 0.8, [
    (h) => `${h} is one stop from the terminus. Please have your ticket ready.`,
    (h) => `From where ${h} stands, one can see the buffers.`,
    (h) => `The next stop for ${h} is the last one. All change, please.`,
  ]],
  ['home', (b) => b.facts.includes('homecoming'), 0.8, [
    (h) => `${h} is back where the evening began. A return ticket is a sensible thing.`,
    (h) => `${h} has come home. The tea was still on.`,
    (h) => `${h} went all the way out to come all the way back. We call that a service.`,
  ]],
  ['hush', (b) => b.facts.includes('longHush'), 1, [
    (_h, _v, b) => `There have been ${count(b.hush)} departures without a closure. Somebody has started to whistle.`,
    () => 'Everything runs and nothing happens. This is what we train for.',
    () => 'It is very quiet on all lines. One can hear the clock thinking.',
  ]],
  ['stand', (b) => b.facts.includes('lastStand'), 0.9, [
    (_h, _v, b) => `${count(b.left)} stations are open. The others are bus stops now.`,
    (_h, _v, b) => `${theirs(b)} is down to lanterns and ${other(b)}. They are keeping the platform swept.`,
  ]],
  ['answer', (b) => b.facts.includes('answer'), 0.7, [
    (h, v, b) => `${v} was standing in front of ${own(b)}. ${h} has cleared the line.`,
    (h) => `The signal is green again. ${h} saw to it.`,
  ]],
  ['shield', (b) => b.facts.includes('shield'), 0.75, [
    (h, _v, b) => `${h} has stepped between ${own(b)} and the traffic.`,
    (h) => `Somebody has to stand on the line. ${h} is standing on it.`,
    (h, _v, b) => `${own(b)} can see nothing now but ${h}. He finds that restful.`,
  ]],
  ['kingtakes', (b) => !!b.capture && b.piece === 'k', 0.8, [
    (_h, v, b) => `${own(b)} has closed ${v} himself. He used his own screwdriver.`,
    (_h, v, b) => `${own(b)} asked ${v} for a ticket. There was no ticket.`,
  ]],
  ['check', (b) => !!b.check, 0.6, [
    (_h, _v, b) => `Signal at danger for ${other(b)}.`,
    (h, _v, b) => `${other(b)}, please come to the information desk. ${h} is asking for you.`,
    (h, _v, b) => `There is a clear line from ${h} to ${other(b)}. We mention it because he should move.`,
    (_h, _v, b) => `One bell for ${other(b)}. He has put down his tea.`,
    (h, _v, b) => `${h} would like to speak to the station master. That is ${other(b)}.`,
  ]],
  ['escape', (b) => b.facts.includes('escape'), 0.35, [
    (_h, _v, b) => `${own(b)} has changed platforms. He did not run. He walked quickly.`,
    (_h, _v, b) => `${own(b)} has stepped back behind the yellow line.`,
    (_h, _v, b) => `${own(b)} is now one square further along. The signal has been told.`,
  ]],
  ['stayed', (b) => b.facts.includes('neverLeftHome'), 0.6, [
    (_h, v) => `${v} never took a train in all this time. Now it was the bus.`,
    (h, v) => `${h} found ${v} at home. It was not a visit.`,
    (_h, v) => `${v} had been going to travel, one of these days.`,
  ]],
  ['back', (b) => b.facts.includes('recapture'), 0.45, [
    (h, v, b) => `${v} held ${b.to} for the length of one announcement. This one is about ${h}.`,
    (h) => `${h} was already on the next train.`,
    (_h, _v, b) => `The sign at ${b.to} has been changed twice in one minute. We have stopped painting it.`,
  ]],
  ['far', (b) => !!b.capture && (b.victim?.path.length ?? 0) >= 6, 0.8, [
    (_h, v, b) => `${v} had made ${count(b.victim!.path.length - 1)} stops this evening. This was the last.`,
    (_h, v) => `${v} knew the whole network by heart. It is on the map.`,
  ]],
  ['pawn', fell('p'), 0.45, [
    (_h, v) => `A replacement bus is running for ${v}.`,
    (_h, v) => `${v} has handed in the lantern. It has been hung on the third hook.`,
    (h, v) => `${h} thanks ${v} for the service. It was a short speech.`,
    (_h, v, b) => `${b.capture!.square} is no longer served by ${v}.`,
    (_h, v) => `If anybody finds a glove at this stop, it belongs to ${v}.`,
  ]],
  ['horse', fell('n'), 0.8, [
    (_h, v) => `${v} is travelling by horsebox. There is a window seat.`,
    (_h, v) => `${v} is retired to a siding with grass on it.`,
    (h, v) => `${h} has stopped ${v} on the corner. It was always going to be on a corner.`,
  ]],
  ['signal', fell('b'), 0.8, [
    (_h, v) => `${v} has dropped its arm for the last time.`,
    (_h, v) => `From now on, trains must do without the opinion of ${v}.`,
    (h, v) => `${v} was at clear. ${h} took that as an invitation.`,
  ]],
  ['tower', fell('r'), 0.8, [
    (_h, v) => `${v} is being taken away in pieces. It took a long time to put it there.`,
    (_h, v) => `Mind the puddle. That was ${v}.`,
    (h, v) => `${v} is closed, windows and all. ${h} has kept one brick.`,
  ]],
  ['express', fell('q'), 1, [
    (_h, v) => `${v} too. There is no express left on this board.`,
    (_h, v) => `${v} is withdrawn. All remaining trains will stop everywhere.`,
  ]],
  // Quiet moves: mostly nothing at all.
  ['early', (b) => !b.capture && b.hero.path.length === 2 && b.piece !== 'p', 0.28, [
    (h) => `${h} has left the depot. The depot looks larger.`,
    (h, _v, b) => `First run this evening for ${h}, calling at ${b.to} and, we hope, elsewhere.`,
    (h) => `${h} is in service. Please let passengers off first.`,
    (h) => `${h} has been waiting under a sheet all day. Somebody has folded the sheet.`,
    (h, _v, b) => `${h} asked for ${b.to}. It is on the way to everything, apparently.`,
  ]],
  ['worn', (b) => !b.capture && b.hero.path.length >= 7, 0.35, [
    (h, _v, b) => `${h} again. That is stop number ${stops(b)} this evening.`,
    (h) => `One could draw this map from ${h} alone.`,
    (h) => `${h} has stopped asking for directions.`,
  ]],
  ['still', (b) => !b.capture, 0.07, [
    () => 'A small umbrella has been handed in. It is raining, so this is brave of somebody.',
    () => 'The buffet has closed. The bun is still there.',
    (h) => `${h} has moved along one line. Nobody looked up from the newspaper.`,
    (_h, _v, b) => `It is ${clock(b.ply)}, and everything is where it should be. We thought you should know.`,
    () => 'Would the owner of a brown suitcase please open it. It is ticking, and it is only an alarm clock.',
    () => 'There is a pigeon on the platform. She has a ticket.',
  ]],
];
const upper = (s: string) => s.replace(/^./, (c) => c.toUpperCase()).replace(/([.?!] )([a-z])/g, (_, a: string, c: string) => a + c.toUpperCase());

/** Every line of the game so far. The same moves always bring the same announcements, and none comes twice. */
export function lines(beats: readonly Beat[]): string[] {
  const used = new Set<Line>();
  let quiet = 9, begun = false, moves = '';
  return beats.map((b, i) => {
    moves += b.san;
    if (b.end) return '';
    // Out of the moves so far only: what is said does not depend on what comes later.
    const past = beats.slice(0, i + 1), r = rng(`rail${moves}`);
    const tell = (all: Line[]) => {
      const left = all.filter((l) => !used.has(l) && holds(l, b, past));
      if (!left.length) return '';
      const l = left[Math.floor(r() * left.length)]!;
      used.add(l); quiet = 0; begun = true;
      return upper(says(l)(called(b.id), b.capture ? called(b.capture.id) : '', b, past));
    };
    if (!begun && b.ply <= 4 && !b.capture && !b.check && (b.ply === 4 || !COMMON.has(b.san))) return tell(BEGIN);
    for (const [, fits, odds, all] of TELL) {
      if (!fits(b) || !all.some((l) => !used.has(l) && holds(l, b, past))) continue;
      // After an announcement there is a pause, unless something has to be said.
      if (odds < 0.9 && quiet < 1) break;
      if (r() > odds || (b.ply < 4 && odds < 0.9)) break;
      return tell(all);
    }
    quiet++;
    return '';
  });
}
export const narrate = (beats: readonly Beat[]) => lines(beats).at(-1) ?? '';
export const opening = () => 'Good evening. This is the last timetable of the day. Two companies will be running it.';

// ---- Afterwards ------------------------------------------------------------------------------------
/** Now the whole game is known, so what is said of somebody must fit what became of them. `past` is all of it. */
const fate = (b: Beat, all: readonly Beat[]) => all.find((o) => o.ply > b.ply && o.capture?.id === b.id);
const lives: If = (b, all) => !fate(b, all);
const soon: If = (b, all) => { const f = fate(b, all); return !!f && f.ply - b.ply <= 2; };
const dies: If = (b, all) => { const f = fate(b, all); return !!f && f.ply - b.ply > 2; };
const AFTER: Partial<Record<Moment['why'], Line[]>> = {
  opening: [
    (h, _v, b) => `The first line on the map went to ${b.to}. ${h} rode it.`, (h) => `It began with ${h} and an empty platform.`, () => 'The map was only paper then.',
    [lives, (h) => `${h} left first, and was still in service at the end.`], [(b, all) => !!fate(b, all), (h) => `${h} left first, and did not make the last connection.`],
  ],
  firstBlood: [
    (_h, v, b) => `The first station to close was ${b.capture!.square}. It had been ${v}.`, (h, v) => `Until ${h} met ${v}, both companies had been polite.`,
    (_h, v) => `${v} went home by bus that evening. The bus was on time.`, [soon, (h, v) => `${h} closed ${v}, and was closed a minute later.`],
  ],
  firstQueenFall: [(_h, v) => `This was the last run of ${v}.`, (_h, v) => `The board turned over, and ${v} was cancelled.`, (h, v) => `${h} stopped ${v} here. People still ask for her timetable.`],
  giantFalls: [
    (h, v) => `${v} was enormous. ${h} was in the way.`, (h, v) => `This is where ${h} stopped ${v} with one hand.`,
    [lives, (h) => `${h} has told this story on every train since.`], [soon, (h, v, b, all) => `${h} had just stopped ${v}. ${called(fate(b, all)!.id)} was already pulling in.`],
    [dies, (h) => `${h} kept a bolt from it, until the end.`],
  ],
  veteran: [(h) => `Here ${h} was given three brass pins.`, (h, v) => `${v} was the third for ${h}. Nobody else counted. We did.`],
  revenge: [
    (h, v, b) => (b.avenges ? `${v} had closed ${called(b.avenges)}. ${h} had kept the timetable.` : `${h} had kept the timetable.`),
    (h, _v, b) => (b.avenges ? `This connection was for ${called(b.avenges)}. ${h} never said so.` : `This connection was meant. ${h} never said so.`),
    (_h, v, b) => (b.avenges ? `${v} left on the same bus as ${called(b.avenges)}.` : `${v} left by bus.`),
  ],
  siege: [(_h, _v, b) => `So many signs hung at ${b.capture?.square ?? b.to} that the wall was all holes.`, (_h, v, b) => `${v} was not the first to go at ${b.capture?.square ?? b.to}.`],
  doubleCheck: [(_h, _v, b) => `Two trains came for ${other(b)} at the same minute.`, (_h, _v, b) => `${other(b)} looked left, and then he looked right.`],
  kingWalks: [(_h, _v, b) => `${own(b)} walked the line himself that night.`, (_h, _v, b) => `This is the furthest ${own(b)} had ever been from his kettle.`],
  kingAlone: [(_h, _v, b) => `From here on, ${other(b)} did everything himself.`],
  lastStand: [() => 'By then most of the lights on the map were out.', (_h, _v, b) => `${count(b.left)} stations were still open.`],
  lastOfKind: [(_h, v, b) => `${v} was the last ${b.capture ? WORD[b.capture.type] : 'one'} they had.`, (_h, v) => `After ${v}, that service was never run again.`],
  threshold: [(h) => `${h} could already see the terminus.`, (h) => `One more stop, and ${h} had the ticket ready.`],
  homecoming: [(h) => `${h} went home here, for a moment.`, (h) => `${h} had a return ticket, and used it.`],
  neverLeftHome: [(_h, v) => `${v} had never been anywhere else.`, (_h, v) => `${v} had a suitcase packed. It stayed packed.`],
  shield: [(h, _v, b) => `${h} stood on the line for ${own(b)}.`, (h) => `Somebody had to stand there. It was ${h}.`],
  answer: [(h, v) => `${v} held up the traffic, until ${h} came.`],
  castle: [(_h, _v, b) => `The turntable went round once, for ${own(b)}.`, (_h, _v, b) => `Here ${own(b)} changed platforms, and slept better.`],
  promotion: [
    (h, _v, b) => `Here ${h} arrived at the terminus, and left it as ${an(WORD[b.promotion ?? 'q'])}.`, (h) => `The ticket of ${h} hangs in the office now. It has one hole.`,
    [soon, (h, _v, b) => `${h} was ${an(WORD[b.promotion ?? 'q'])} for exactly one stop.`],
  ],
  check: [(_h, _v, b) => `A bell rang, and ${other(b)} put down his tea.`, (h, _v, b) => `${h} had a clear line to ${other(b)}.`],
  offering: [
    (h, _v, b) => `${h} went to ${b.to} on a single ticket.`, (h) => `${h} knew that this train did not come back.`, (h) => `Nobody asked ${h} to do this. It is in the book, underlined.`,
  ],
  journey: [(h) => `${h} had come all this way, stopping everywhere.`],
  ending: [
    (h) => `And then ${h} came in, and it was the last train.`, (h, _v, b) => `The last line on the map goes to ${b.to}. ${h} laid it.`, (_h, _v, b) => `This is where ${other(b)} looked at the clock.`,
    (h) => `${h} was exactly on time.`,
  ],
};
/** True of any scene, for a kind that has nothing left to say. There are more of these than scenes in a film. */
const ANY: Line[] = [
  [(b) => !!b.capture, (h, v) => `${h} and ${v} met once, on this platform.`], [(b) => !!b.capture, (_h, v) => `There is a clean patch on the wall where ${v} used to hang.`],
  [(b) => !!b.capture, (_h, v, b) => `${b.capture!.square} was closed that evening. It had been ${v}.`], [(b) => !!b.capture, (_h, v) => `The bus that night had one more passenger: ${v}.`],
  (h, _v, b) => `You can still find the line to ${b.to} on the map. ${h} laid it.`, (h, _v, b) => `${h}, at ${b.to}. It was ${clock(b.ply)}.`,
  (h) => `Most of what the office knows about ${h} is this.`, (_h, _v, b) => `${b.left > 12 ? 'Many' : upper(count(b.left))} stations were still open then.`,
  (h) => `${h} changed here.`, (_h, _v, b) => `In the timetable there is a small pencil mark beside ${b.to}.`, () => 'We announced this at the time. Nobody was listening.',
];
/** All captions of a film at once, so that no sentence comes twice in it. */
export function caption(m: Moment, beats: readonly Beat[]): string {
  const used = new Set<Line>(), scenes = keyMoments(beats), closing = 'The lights were left on for a while after that.';
  for (const o of scenes.some((s) => s.ply === m.ply && s.why === m.why) ? scenes : [m]) {
    const b = beats[o.ply - 1], mine = o.ply === m.ply;
    if (!b) continue;
    if (o.why === 'ending' && b.end?.kind !== 'checkmate') { if (mine) return b.end ? 'After this no train was sent out.' : 'Here the timetable ends.'; continue; }
    const free = (all: Line[]) => all.filter((l) => !used.has(l) && holds(l, b, beats)), some = free(AFTER[o.why] ?? []), told = some.filter((l) => typeof l !== 'function');
    // What became of somebody is worth more than what one can always say.
    const all = told.length && o.why !== 'opening' ? told : some.length ? some : free(ANY);
    const l = all[Math.floor(rng(`${beats.map((q) => q.san).join('')}${o.ply}${o.why}`)() * all.length)] ?? ANY[4]!;
    used.add(l);
    if (mine) return upper(says(l)(called(b.id), b.capture ? called(b.capture.id) : '', b, beats)) || closing;
  }
  return closing;
}

export function epilogue({ winner, reason }: Result, beats: readonly Beat[]): { title: string; text: string } {
  const r = rng(beats.map((b) => b.san).join('') + reason), pick = (all: [string, string][]) => { const [title, text] = all[Math.floor(r() * all.length)]!; return { title: upper(title), text: upper(text) }; };
  const last = beats.at(-1), n = beats.length, shut = beats.filter((b) => b.capture).length, at = clock(n);
  const map = `The map has ${n === 1 ? 'one line' : `${count(n)} lines`} now${shut ? `, and ${shut === 1 ? 'one closed station' : `${count(shut)} closed stations`}` : ' and every station is open'}.`;
  if (!winner) {
    if (reason === 'stalemate') return pick([['Held at a red signal', `All signals round the station master are red, and none of them is for him. ${map}`], ['Nowhere to go', `He is not in danger. He simply has no train. ${map}`]]);
    if (reason === 'repetition') return pick([['The circle line', `Three times round, and the same faces at the window. ${map}`], ['All change, please', `This train has gone round three times. We are switching off the engine, kindly. ${map}`]]);
    if (reason === 'agreement') return pick([['Timetable suspended', `Mr Plumb and Mr Dusk are sharing a flask. ${map}`], ['Both lines closed', `They shook hands over the fold in the map. ${map}`]]);
    if (reason === 'fifty-move') return pick([['Nothing to report', `Fifty departures, and nobody got on or off. ${map}`]]);
    return pick([['End of service', `There are not enough trains left to have a quarrel with. ${map}`], ['The rails are cooling', `Nobody was beaten. The staff simply ran out. ${map}`]]);
  }
  const lost = winner === 'w' ? 'Mr Dusk' : 'Mr Plumb', won = winner === 'w' ? 'Mr Plumb' : 'Mr Dusk', hero = last ? called(last.id) : won;
  if (reason === 'resign') return pick([['The keys are on the desk', `${lost} has locked up by himself and wished everybody a good night. ${map}`], ['Closed by the management', `${lost} took off his cap at ${at}. ${won} took off his too. ${map}`]]);
  if (reason === 'timeout') return pick([['The train has left', `It left on time. ${lost} was still looking at the map. ${map}`], ['Doors closing', `${lost} was very nearly ready. ${map}`]]);
  return pick([
    ['The last train', `It left at ${at}. ${hero} was on it, and ${lost} was not. ${map}`],
    ['End of the line', `${hero} brought the last train in. ${lost} has turned the clock to the wall. ${map}`],
    ['Good night', `${lost} saw the red lamps for a long time. It is a straight line there. ${map}`],
  ]);
}

// ---- When somebody touches things ------------------------------------------------------------------
const THOUGHTS: Record<PieceSymbol, string[]> = {
  p: ['has polished the lantern and hopes that somebody will notice.', 'knows how many steps it is to the terminus.', 'has a sandwich, and is saving it.', 'would like to be an express. Has not told anybody.'],
  n: ['does not see why one should go straight.', 'runs on coal and compliments.', 'has never been overtaken on a corner.'],
  b: ['says yes with one arm and no with the same arm.', 'has a strong view about diagonals.', 'was put up crooked, and has made a career of it.'],
  r: ['has eleven levers and knows what nine of them do.', 'can see the weather before it arrives.', 'has been here longer than the rails.'],
  q: ['does not stop at stations of this size. She is making an exception.', 'has a dining car, and has never been asked to wait.', 'is always early. It is the others who are punctual.'],
  k: ['has looked at his watch. It is right. It is always right.', 'has written the timetable himself, by hand, twice.', 'walks slowly, because a station master who runs worries people.'],
};
/** What a touched one thinks, in turn. */
export const passenger = (id: string, type: PieceSymbol, n: number) => { const all = THOUGHTS[type]; return upper(`${called(id)} ${all[(n + id.charCodeAt(2)) % all.length]!}`); };
export const SAYS = {
  pigeon: 'She has reached her train. It waited, which we do not normally do. Goodbye, madam.',
  ontime: 'One whole minute, and nobody touched anything. The train that has just passed was on time. It has never happened before.',
  ticket: 'Five holes. This ticket is now good for the whole network, and no longer for keeping soup in.',
  punched: 'Thank you. Please keep the ticket until the end of the evening.',
  points: 'The small train is in the siding, where nobody expected it. The driver is delighted. He has a book with him.',
  lever: 'The points have been thrown. We did not see who it was.',
  compass: 'The compass has given up on north. It points to a station master now.',
  clock: 'Please do not push the hands. They know the way.',
  ferry: 'The ferry runs every few minutes, or when one is nice to it.',
  shoo: 'Please do not hurry the lady. She has to begin again now.',
  title: 'It is called the last train. There has been one every night, so far.',
  halts: ['Long Wait. Change here for a longer one.', 'Tea Halt. The train stops for as long as it takes to drink it.', 'Dither. Trains may go either way.'],
  closed: (n: number) => (n ? `${upper(count(n))} ${n === 1 ? 'station has' : 'stations have'} been closed this evening. We keep the signs.` : 'No station has been closed so far. We have the sign ready, that is all.'),
};
