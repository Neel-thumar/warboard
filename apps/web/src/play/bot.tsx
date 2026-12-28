/** Seats a computer opponent at the table: when it moves, what it says and how its face changes. */
import {
  answerDraw, getPosition, offerDraw, resign, takeBack, timeLeft,
  type Beat, type Color, type Gesture, type Match, type Move,
} from '@chess/core';
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { cast, createVoice, Face, reaction, useOpponent, type Mood, type Occasion, type OpponentId } from '../opponents';
import type { StageHandle } from '../stage/Stage';
import type { Mode } from '../state/storage';

const isOpponent = (id: string): id is OpponentId => id in cast;
/** A saved game may name somebody who no longer lives here. */
const known = (id: string): OpponentId => (isOpponent(id) ? id : 'semolina');
export const nameOf = (id: string) => cast[known(id)].name;

export type Bot = {
  status: string;
  face: ReactNode;
  canTakeBack: boolean;
  takeBack(): void;
  offerDraw(): void;
  greeted(gesture: Gesture): void;
};

type Props = {
  mode: Mode;
  match: Match;
  beats: Beat[];
  stage: RefObject<StageHandle | null>;
  /** False while the player looks at earlier moves or a film. */
  active: boolean;
  /** Speed mode: no long pauses. */
  quick: boolean;
  onMove(move: Move): void;
  onMatch(change: (m: Match) => Match): void;
};

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

export function useBot({ mode, match, beats, stage, active, quick, onMove, onMatch }: Props): Bot | null {
  const solo = mode.kind !== 'duo';
  const id = known(solo ? mode.opponent : '');
  const me: Color = solo ? other(mode.you) : 'b';
  const mind = useOpponent();
  const [voice] = useState(() => createVoice(id, mind.seed));
  const [speech, setSpeech] = useState('');
  const [mood, setMood] = useState<Mood>('calm');
  const [thinking, setThinking] = useState(false);
  /** Goes up to ask again after a question was cancelled by a draw offer. */
  const [again, setAgain] = useState(0);
  const quiet = useRef<ReturnType<typeof setTimeout>>(undefined);
  const total = beats.length;
  const move = useRef(onMove);
  move.current = onMove;

  function react(occasion: Occasion | null, next: Mood, ms = 5200) {
    const words = occasion && voice(occasion);
    clearTimeout(quiet.current);
    if (words) setSpeech(words);
    setMood(next);
    quiet.current = setTimeout(() => {
      setSpeech('');
      setMood('calm');
    }, ms);
  }
  useEffect(() => () => clearTimeout(quiet.current), []);

  useEffect(() => {
    if (solo && total === 0) react('greeting', 'pleased', 7000);
  }, []);

  // React to what has just been seen on the stage, not before it.
  const seen = useRef(total);
  useEffect(() => {
    const grew = total === seen.current + 1;
    seen.current = total;
    if (!solo || !grew || match.result) return;
    const felt = reaction(beats[total - 1]!, me);
    if (!felt) return;
    let gone = false;
    void stage.current?.idle().then(() => !gone && react(felt.occasion, felt.mood));
    return () => { gone = true; };
  }, [total]);
  const ended = useRef(!!match.result);
  useEffect(() => {
    if (!solo || !match.result || ended.current) return;
    ended.current = true;
    const { winner } = match.result;
    react(winner === null ? 'draw' : winner === me ? 'iWin' : 'youWin', 'farewell', 60_000);
  }, [match.result]);

  // Think as soon as it is its turn, but let the running scene end before moving.
  const turn = useMemo(() => getPosition(match.game).turn, [match.game]);
  const paused = !!match.clock?.paused;
  const mine = solo && active && !match.result && !paused && turn === me;
  useEffect(() => {
    if (!mine) return;
    let gone = false;
    setThinking(true);
    const { clock } = match;
    const time = clock && { remaining: timeLeft(clock, me, Date.now()), increment: clock.increment };
    void (async () => {
      const reply = await mind.think(match.game, id, time ?? undefined, quick);
      if (gone || !reply) return;
      // With a clock running the scenes are short, and its time is running too.
      if (!clock) await stage.current?.idle();
      if (gone) return;
      if (reply.resigns) onMatch((m) => resign(m, me, Date.now()));
      else move.current(reply.move);
    })();
    const muse = setTimeout(() => !gone && react('thinking', 'thinking'), 9000);
    return () => {
      gone = true;
      clearTimeout(muse);
      setThinking(false);
      mind.cancel();
    };
  }, [mine, match.game, again, quick]);

  if (!solo) return null;
  const yours = match.game.moves.length - (turn === me ? 1 : 2);
  return {
    status: speech || (thinking ? 'thinking' : ''),
    face: <Face id={id} mood={thinking && mood === 'calm' ? 'thinking' : mood} />,
    canTakeBack: mode.kind === 'solo' && !match.clock && !match.result && yours >= 0,
    takeBack: () => {
      stage.current?.skip();
      onMatch((m) => takeBack(m, turn === me ? 1 : 2));
    },
    offerDraw: () => {
      const { game } = match;
      void mind.answerDraw(game, id, me).then((accepts) => {
        react(accepts ? 'acceptDraw' : 'declineDraw', accepts ? 'pleased' : 'calm');
        onMatch((m) => (m.game === game ? answerDraw(offerDraw(m, other(me)), accepts, Date.now()) : m));
        // The question interrupted its thoughts.
        if (!accepts && turn === me) setAgain((n) => n + 1);
      });
    },
    greeted: (gesture) => {
      react(null, gesture === 'gasp' ? 'surprised' : 'pleased', 2600);
      if (gesture !== 'gasp') setTimeout(() => stage.current?.gesture(me, gesture === 'laugh' ? 'laugh' : 'greet'), 900);
    },
  };
}
