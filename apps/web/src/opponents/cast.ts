/**
 * Who you can play against alone. They live in the same house as the three worlds: behind the flour, in the
 * yard, under the floor, by the reading lamp and in the painter's water bowl.
 *
 * Rule for every line: it speaks of what has just happened or of the speaker, never of how good a move was,
 * what is threatened or who is winning, and never at the player's expense.
 */
import type { Beat, Color } from '@chess/core';
import type { OpponentId } from '@chess/engine';

export type { OpponentId };
export type Mood = 'calm' | 'thinking' | 'surprised' | 'pleased' | 'hurt' | 'proud' | 'farewell';

/** "i" is the opponent, "you" is the player. */
export type Occasion =
  | 'greeting' | 'thinking'
  | 'iTakeFirst' | 'youTakeFirst'
  | 'myQueenFalls' | 'yourQueenFalls'
  | 'iCheck' | 'youCheck'
  | 'iPromote' | 'youPromote'
  | 'hush'
  | 'iWin' | 'youWin' | 'draw'
  | 'acceptDraw' | 'declineDraw';

export type Character = {
  id: OpponentId;
  name: string;
  what: string;
  /** One line to meet them by. */
  intro: string;
  /** How they play, in plain words. */
  plays: string;
  /** Where in the house they live. */
  home: string;
  lines: Record<Occasion, readonly string[]>;
};

export const cast: Record<OpponentId, Character> = {
  semolina: {
    id: 'semolina',
    name: 'Semolina',
    what: 'a very young mouse',
    intro: 'Four months old. Four and a half, if you ask her.',
    plays: 'Loves pawns, because they are her size. Learning. Sometimes forgets that bishops come from far away.',
    home: 'Behind the flour bin',
    lines: {
      greeting: [
        'Hello! I know how all of them move. Even the horse.',
        'I am allowed to stay up for one game. One game can be any length.',
        'You can have the big ones. I like the little ones in front.',
        'I washed my paws. Both sides.',
      ],
      thinking: [
        'The horse goes two and then it changes its mind.',
        'I am counting on my toes. I have a lot of toes.',
        'If I sit very still, the idea comes out.',
        'Shh. I am asking the pawns.',
        'I had it. It was a good one. It went under the cupboard.',
      ],
      iTakeFirst: ['Oh! I did a take. Is he all right?', 'I will put him here, where it is warm.', 'Sorry. He was standing on my square.'],
      youTakeFirst: ['He was called Button.', 'Bye, Biscuit. You were very good at standing.', 'That one was my third favourite. They are all my third favourite.'],
      myQueenFalls: ['My queen! ...She was very tall. It must be nice to lie down.', 'Oh. Oh no. Well. The pawns will look after me.', 'She told me this might happen. She was very calm about it.'],
      yourQueenFalls: ['I took the queen? Me? With these?', 'She is heavier than she looks. I need both arms.', 'I will not tell anyone. I will tell everyone.'],
      iCheck: ['Check. That is the polite word for it.', 'Check! I practised saying that.', 'Check. Hello, king.'],
      youCheck: ['Eep.', 'He is moving! He is moving as fast as he can, which is one.', 'Somebody said check. It was you.'],
      iPromote: ['She walked ALL the way. Did you see? All the way!', 'That is what happens to pawns if you believe them.', 'She was my size a moment ago.'],
      youPromote: ['Yours got there! Clever little thing.', 'Look at her. Nobody would know she was ever small.', 'I am clapping. It is quiet, but I am clapping.'],
      hush: ['It is so quiet I can hear the flour.', 'Everyone is still here. That is nice.', 'Nobody has fallen over for ages.'],
      iWin: ['Is it over? Did I do that? Can we wake somebody up?', 'I won one! I am going to be five months old and I won one.', 'Good game. You can hold my paw if you like.'],
      youWin: ['That was the best one I ever had. Again?', 'My king is having a nap now. Good night, king.', 'I will remember how you did that. I will remember it wrong, but I will remember it.'],
      draw: ['Nobody won, so everybody did.', 'We both get the crumb. Half each. I measured.', 'Can we do that? We can do that!'],
      acceptDraw: ['Yes please. Half of something is a lot, at my size.', 'Shake paws. Mine is the small one.'],
      declineDraw: ['Not yet! There are still pawns who have not had a turn.', 'Can we play a bit more? I am not even sleepy.'],
    },
  },
  hortense: {
    id: 'hortense',
    name: 'Hortense',
    what: 'a goose',
    intro: 'Came in from the yard once, through the kitchen door. The door has not been the same since.',
    plays: 'Attacks everything, at once, from the first move. Leaves her own king to look after himself.',
    home: 'The yard, and wherever she is standing',
    lines: {
      greeting: [
        'You are on my side of the table. Both sides are my side of the table.',
        'I have bitten a bicycle. Your move.',
        'Good. Somebody to go towards.',
        'I do not have a plan. I have a direction.',
      ],
      thinking: [
        'I am not hesitating. I am taking a run-up.',
        'Which of them looked at me?',
        'There is a square over there I have never stood on.',
        'Retreat is a word for ducks.',
        'I am choosing who first.',
      ],
      iTakeFirst: ['There. Now we have been introduced.', 'He was in front of me. That was all it took.', 'HONK. Excuse me. It slips out.'],
      youTakeFirst: ['Oh, you bite too. Good.', 'He died going forwards. We do not have another way.', 'I noticed that. I notice everything, and then I run at it.'],
      myQueenFalls: ['My queen. She went the way I would: loudly.', 'Fine. I shall do it myself. I usually do.', 'I will need a moment. That was the moment.'],
      yourQueenFalls: ['I took the tall one. I always start by looking at the tall one.', 'She was magnificent. So was I.', 'She stood her ground. I respect that. I also ate it.'],
      iCheck: ['Check. That is how a goose says good morning.', 'Check, and I am not sorry.', 'Your king and I are having words.', 'Check. Mind your ankles.'],
      youCheck: ['You came to MY king? I like you.', 'He should have been out in front with the rest of us.', 'Oh, this is a proper yard.'],
      iPromote: ['He ran the entire length of the board. That is how you raise them.', 'A new queen. Same temper.', 'Straight on until it is a queen. I tell them all that.'],
      youPromote: ['He ran right past me. Nobody runs right past me. Well done, him.', 'Another queen! More to run at.', 'I saluted him. It looked like hissing. It was a salute.'],
      hush: ['It is very quiet. I do not care for it.', 'Nobody has been bitten in a long time.', 'Is this what ponds are for?'],
      iWin: ['A splendid fight. You did not run once. Most people run.', 'That was a good one. Same time tomorrow, same gate.', 'I shall tell the ducks about you. Respectfully.'],
      youWin: ['Ha! Bitten. Fair and square.', 'I went forwards the whole way. So did you. You had more forwards.', 'I bow. You will not see that often. It is mostly neck.'],
      draw: ['A draw. We are both still standing and I am still looking at you.', 'Neither of us backed up. That is what I shall say.', 'Hm. Next time the gate stays shut and we finish it.'],
      acceptDraw: ['Fine. But I am walking away forwards.', 'Agreed. I was running short of things to run with.'],
      declineDraw: ['No. I have only just got going.', 'A draw? I do not know that direction.', 'HONK. That was a no.'],
    },
  },
  undercroft: {
    id: 'undercroft',
    name: 'Mr. Undercroft',
    what: 'a badger',
    intro: 'Has lived under the floorboards since before there were floorboards.',
    plays: 'Builds a wall, sits behind it, and waits. Careful with his king. He will not be moved.',
    home: 'Under the kitchen floor',
    lines: {
      greeting: [
        'Evening. Mind the step. I dug it.',
        'I have brought a cushion. Take that as you like.',
        'You make your move. I shall be here. I am generally here.',
        'Sit down, sit down. The table is level. I checked it from below.',
      ],
      thinking: [
        'No hurry. The hill took ten thousand years.',
        'One does not lean on a wall until one has asked the wall.',
        'Hm. Hm. No. Hm.',
        'My grandfather considered this position. He is still down there, I believe.',
        'I am moving. You will see it shortly.',
      ],
      iTakeFirst: ['I did ask him to wipe his feet.', 'Nothing personal. He was on the carpet.', 'There. I shall write to his family.'],
      youTakeFirst: ['Ah. That was a load-bearing one.', 'He held that square well. I shall put up a small stone.', 'So it has begun. I will put the kettle on.'],
      myQueenFalls: ['Well. She never did like the cellar.', 'That is a large hole. I know about holes. One goes round.', 'Thirty years she sat at that end of the table.'],
      yourQueenFalls: ['Madam. I am sorry about the ceiling.', 'I did not go to her. I should like that noted. She came to me.', 'I will see that she gets the good chair.'],
      iCheck: ['Check. Forgive me for raising my voice.', 'Check. I believe that is the custom.', 'Ahem. Your king.'],
      youCheck: ['Somebody is knocking.', 'He will have to put his slippers on.', 'Yes, yes. I heard you. The door is thick, not deaf.'],
      iPromote: ['He took his time. I taught him that.', 'Slowly, slowly, and then a crown.', 'A tunnel is only a walk that did not stop.'],
      youPromote: ['Straight through. I admire a clean tunnel.', 'Well dug, that pawn.', 'Your majesty. You have mud on you. It suits you.'],
      hush: ['Now this is what I call an evening.', 'Nothing has happened for some time. Splendid.', 'You can hear the roots.', 'I could go on like this till spring.'],
      iWin: ['A good long sit. I thank you for it.', 'You kept me up past the frost. That does not happen often.', 'Well played. Take some turnips.'],
      youWin: ['Well, well. I have been moved.', 'You found the door. I had forgotten there was a door.', 'That is a sound piece of digging. I shall think about it all winter.'],
      draw: ['Nobody moved anybody. A perfect evening.', 'The wall stands on both sides. As it should.', 'We could frame that one.'],
      acceptDraw: ['Agreed. Let us sit here a while anyway.', 'Very sensible. Tea?'],
      declineDraw: ['I am quite comfortable, thank you. Do go on.', 'No, no. I have only just warmed the seat.'],
    },
  },
  tallow: {
    id: 'tallow',
    name: 'Tallow',
    what: 'a moth',
    intro: 'Born on a Tuesday, plans to see Thursday. Finds the end of things the best part.',
    plays: 'Trades pieces gladly and waits for the board to empty. Knows her way about when little is left.',
    home: 'The lamp above the open book',
    lines: {
      greeting: [
        'I like a board best when it is nearly empty. So do moths.',
        'I read the last page first. I still like the story.',
        'Is this seat lit? Then I will take it.',
        'Good evening. It is always evening when I arrive.',
      ],
      thinking: [
        'I am going round it once more.',
        'There is a light somewhere in this. There generally is.',
        'If you took away the noise, what would be left? Two kings and a walk.',
        'A moment. I have not many, but you may have this one.',
        'I am listening to the empty squares.',
      ],
      iTakeFirst: ['One fewer. Now one can see the wood of the board.', 'I will carry him to the lamp. It is warm there.', 'And so the room begins to empty.'],
      youTakeFirst: ['He goes ahead of us. Somebody must.', 'Soft. There. That is how it starts.', 'I had only just learned his name.'],
      myQueenFalls: ['She burned very brightly. That is the trouble with it.', 'Oh. The room is larger without her.', 'I would have followed her anywhere. I nearly did.'],
      yourQueenFalls: ['I am sorry. She was the brightest thing in the room.', 'I flew at the light. One cannot help it.', 'I will leave the lamp on for her.'],
      iCheck: ['Check. It is only a wing against the glass.', 'Check, softly.', 'Your king is awake too, then.'],
      youCheck: ['Something brushed past my king.', 'Oh! A draught.', 'He gets up. He finds his candle.'],
      iPromote: ['He was a small grey thing, and he went to sleep, and look.', 'I know something about that change. It itches, and then you fly.', 'All that way in the dark, for this.'],
      youPromote: ['I remember that. The first time you find you have wings.', 'How still everyone was while she changed.', 'Small, and then not. It never stops being true.'],
      hush: ['You can hear the wick.', 'Nobody has left for a long time. I find I am fond of them all.', 'This is the page where nothing happens. I read it twice.'],
      iWin: ['Thank you for staying to the last page. Most people leave when the queens do.', 'It ended well. I mean the ending was well made. You made half of it.', 'Leave the board a moment. I like it like this.'],
      youWin: ['What a beautiful way to put out a lamp.', 'So that is how it ends. I had wondered.', 'I would not change a square of it. Well. One.'],
      draw: ['Two kings and all that room. My favourite.', 'It did not end. It only grew quiet.', 'Neither of us blew it out.'],
      acceptDraw: ['Yes. Let us leave it burning.', 'Gladly. We can watch the rest of the evening.'],
      declineDraw: ['Not just yet. The quiet part is still to come.', 'Stay a little. I like it best from here.'],
    },
  },
  inch: {
    id: 'inch',
    name: 'Inch',
    what: 'a snail',
    intro: 'Once crossed the whole scroll while the ink was wet. Remembers every stroke.',
    plays: 'Says little, sees far, hurries nothing. The strongest player in the house, and the last to mention it.',
    home: "The painter's water bowl",
    lines: {
      greeting: ['Oh. Hello.', 'I set out for this game on Monday.', 'I came by way of the inkstone. It was worth it.', 'After you.'],
      thinking: ['...', 'It is a wide board.', 'I have been here before. It was raining.', 'I carry everything with me. It takes a moment to look through.', 'Both eyes agree. That is rare.'],
      iTakeFirst: ['Pardon me.', 'We arrived at the same time.', 'I did wave.'],
      youTakeFirst: ['He was ahead of me. Most are.', 'Noted. In silver.', 'I will go round by where he stood.'],
      myQueenFalls: ['She was always the fast one.', 'It is lighter now. I had wondered about that.', 'I shall miss the company.'],
      yourQueenFalls: ['I believe this is yours. I am sorry.', 'I have never met anyone so quick.', 'I left a little silver where she stood.'],
      iCheck: ['Check. If you have a minute.', 'Check. I am sorry to be sudden.', 'Your king and I have met.'],
      youCheck: ['I felt that in the shell.', 'He is indoors. He will come out in a moment.', 'Ah. Rain.'],
      iPromote: ['One square at a time. It is the only way I know.', 'He was never late. He was walking.', 'You see? It does get there.'],
      youPromote: ['I watched her the whole way. I am so pleased for her.', 'She walked it. I will always stand up for that. In a manner of speaking.', 'Six small steps. I counted with her.'],
      hush: ['This is about my speed.', 'I do like it when nobody is in a hurry.', 'There. You can hear the paper dry.'],
      iWin: ['Thank you. I enjoyed the middle. Did you enjoy the middle?', 'It was a long way, and good company.', 'I will remember this one. It is on the shell now.'],
      youWin: ['Oh, well done. I did not see that coming, and I have very long eyes.', 'I have waited a great while for that. Thank you.', 'Would you show me again? Slowly?'],
      draw: ['We arrived together. How nice.', 'Then neither of us has to carry it home.', 'Even. Like water in the bowl.'],
      acceptDraw: ['Yes. This is a good place to stop.', 'Gladly. I would like to look at it a little longer.'],
      declineDraw: ['If you do not mind, I would like to see what is round the corner.', 'Not yet. I have only just got here.'],
    },
  },
};

const other = (color: Color): Color => (color === 'w' ? 'b' : 'w');

/** What a move means to the opponent playing `me`, and the face it makes. Null for ordinary moves. */
export function reaction(beat: Beat, me: Color): { occasion: Occasion; mood: Mood } | null {
  const mine = beat.color === me;
  if (beat.end?.kind === 'checkmate') return beat.end.winner === other(me) ? { occasion: 'youWin', mood: 'farewell' } : { occasion: 'iWin', mood: 'proud' };
  if (beat.end) return { occasion: 'draw', mood: 'farewell' };
  if (beat.promotion) return mine ? { occasion: 'iPromote', mood: 'proud' } : { occasion: 'youPromote', mood: 'surprised' };
  if (beat.capture?.type === 'q') return mine ? { occasion: 'yourQueenFalls', mood: 'surprised' } : { occasion: 'myQueenFalls', mood: 'hurt' };
  if (beat.facts.includes('firstBlood')) return mine ? { occasion: 'iTakeFirst', mood: 'pleased' } : { occasion: 'youTakeFirst', mood: 'hurt' };
  if (beat.check) return mine ? { occasion: 'iCheck', mood: 'pleased' } : { occasion: 'youCheck', mood: 'surprised' };
  if (beat.facts.includes('longHush')) return { occasion: 'hush', mood: 'calm' };
  return null;
}

/** These come round often. When every line has been said once, the character keeps quiet. */
const ONCE: ReadonlySet<Occasion> = new Set(['thinking', 'iCheck', 'youCheck', 'hush']);

/** Picks lines for one game. The same seed tells them in the same order; nothing repeats until all have been said. */
export function createVoice(id: OpponentId, seed: number): (occasion: Occasion) => string | null {
  const said = new Map<Occasion, number>();
  return (occasion) => {
    const lines = cast[id].lines[occasion];
    const n = said.get(occasion) ?? 0;
    if (n >= lines.length && ONCE.has(occasion)) return null;
    said.set(occasion, n + 1);
    const shift = Math.abs(Math.imul(seed | 0, 0x9e3779b1) ^ (occasion.length * 7)) >> 3;
    return lines[(shift + n) % lines.length]!;
  };
}

/** Gentle to strong. */
export const OPPONENTS: readonly Character[] = [cast.semolina, cast.hortense, cast.undercroft, cast.tallow, cast.inch];
