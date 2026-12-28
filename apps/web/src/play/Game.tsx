/** The game screen: one world on the stage, its interface on top, and the rules of who may do what. */
import {
  answerDraw, getPosition, materialBalance, legalTargets, needsPromotion, offerDraw, plannedTargets, playMove, premoved, resign, setPaused, takeBack, toPgn,
  type ClientMessage, type Color, type Gesture, type Match, type Move, type PieceState, type PieceSymbol, type Square,
} from '@chess/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Net } from '../online/useRoom';
import { InviteSheet } from '../online/InviteSheet';
import { Board } from '../stage/Board';
import { TopView, hasTop, type Ghost, type TopHandle } from '../stage/TopView';
import { Stage, type StageHandle } from '../stage/Stage';
import type { Settings } from '../state/storage';
import { formatTime, resultFact } from '../ui/format';
import { useWide } from '../ui/useWide';
import { Sheet } from '../ui/Sheet';
import type { HudAction, HudSide, Marks, Pace, WorldModule } from '../worlds/types';
import { useBot } from './bot';
import { askHint } from './coach';
import { EvalBar, ReviewPanel, useLookback, useReport } from './Review';
import { Ending } from './Ending';
import { FocusHud, useFocusMode } from './Focus';
import { useMatch, type Session } from './session';
import { PosterSheet, SettingsSheet, StorySheet } from './sheets';
import { soundOf, sounds } from './sounds';
import { useInsets } from './useInsets';
import { Walk } from './Walk';

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
const WORDS: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const SIDE: Record<Color, string> = { w: 'White', b: 'Black' };
export const GESTURE_WORDS: Record<Gesture, string> = { greet: 'Greet', salute: 'Well played', laugh: 'Laugh', gasp: 'Gasp' };
/** Moves that follow each other faster than this are shown briefly. */
const FAST_MS = 1300;
const MAX_PREMOVES = 10;

/** From the middle of one square to the middle of another; `size` is a square's side. */
function BestArrow({ x1, y1, x2, y2, size }: { x1: number; y1: number; x2: number; y2: number; size: number }) {
  const length = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / length, uy = (y2 - y1) / length;
  const head = size * 0.42, bx = x2 - ux * head, by = y2 - uy * head, w = head * 0.62;
  return (
    <svg className="rv-arrow" aria-hidden="true">
      <line x1={x1 + ux * size * 0.2} y1={y1 + uy * size * 0.2} x2={bx} y2={by} strokeWidth={size * 0.16} />
      <polygon points={`${x2},${y2} ${bx - uy * w},${by + ux * w} ${bx + uy * w},${by - ux * w}`} />
    </svg>
  );
}

type Props = {
  session: Session;
  mod: WorldModule;
  settings: Settings;
  net?: Net | undefined;
  onSettings(patch: Partial<Settings>): void;
  onMatch(change: (m: Match) => Match): void;
  onFlip(flipped: boolean): void;
  onFound(secret: string): void;
  /** Another game with the same people, colours swapped. */
  onAgain(): void;
  onLeave(): void;
  /** Story mode: the button after a finished chapter. */
  next?: { label: string; run(): void } | undefined;
  /** Story mode: words before and after the chapter. */
  prologue?: string | undefined;
  /** A chapter of the longer story: told on a card before it begins. */
  chapter?: { title: string; goal: string };
};

export function Game({ session, mod, settings, net, onSettings, onMatch, onFlip, onFound, onAgain, onLeave, next, prologue, chapter }: Props) {
  const { match, mode, flipped, names } = session;
  const { beats, pieces, time } = useMatch(match, !!net, onMatch);
  const total = beats.length;
  const position = useMemo(() => getPosition(match.game), [match.game]);
  const turn = position.turn;
  const playing = !match.result;
  const you: Color | null = net ? net.you : mode.kind === 'duo' ? null : mode.you;
  const mover = you ?? turn;
  const rival = net && net.state.players[other(net.you)];
  const canAct = !net || (net.live && !!rival);
  const paused = playing && !!match.clock?.paused;

  const stage = useRef<StageHandle>(null);
  const shell = useRef<HTMLDivElement>(null);
  const [reduced, setReduced] = useState(reducedQuery.matches);
  useEffect(() => {
    const change = () => setReduced(reducedQuery.matches);
    reducedQuery.addEventListener('change', change);
    return () => reducedQuery.removeEventListener('change', change);
  }, []);
  const motion = settings.motion ?? (reduced ? 'calm' : 'full');
  const [plain, setPlain] = useState(false); // no WebGL
  const tactical = settings.tactical || plain;
  /** The plain board of a 3D world is its own board seen from above. */
  const topped = tactical && hasTop(mod.id), top = useRef<TopHandle>(null);
  const painted = useMemo(() => ({ drag: (g: Ghost) => top.current?.drag(g), poke: (s: Square) => top.current?.poke(s) }), []);

  const [selected, setSelected] = useState<Square | null>(null);
  const [focus, setFocus] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<Pick<Move, 'from' | 'to'> | null>(null);
  const [review, setReview] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'settings' | 'story' | 'invite' | 'leave' | 'resign' | null>(net && !rival ? 'invite' : null);
  /** A hint that was asked for. */
  const [shownMove, setShownMove] = useState<{ from: Square; to: Square; view: number } | null>(null);
  /** Premoves, made while the other side thinks: each is played as soon as it is allowed, or all are forgotten. */
  const [plans, setPlans] = useState<{ from: Square; to: Square }[]>([]);
  const [asking, setAsking] = useState(false);
  const [ending, setEnding] = useState(!!match.result);
  /** The game review of a finished game is open. */
  const [reviewing, setReviewing] = useState(false);
  const [arrowWanted, setArrowWanted] = useState(true);
  const [focusMode, setFocusMode] = useFocusMode();
  const wide = useWide();
  const speed = settings.speed;
  const [poster, setPoster] = useState<HTMLCanvasElement | null>(null);
  const view = review ?? total;
  const shown = beats[view - 1];
  /** The board with the premoves made on it. */
  const preview = useMemo(() => (plans.length && you && review === null ? premoved(pieces[view]!, you, plans) : null), [plans, pieces, view, you, review]);
  const onBoard = preview ?? pieces[view]!;

  // ----- how long scenes may take -----
  const lastMove = useRef(0);
  const cut = useRef(0); // scenes the player ended early, in a row
  const pace: Pace = motion === 'off' || tactical || speed || document.hidden
    ? 'instant'
    : review !== null || match.clock?.running || cut.current >= 3
      ? 'brisk'
      : 'full';
  const paceNow = useRef(pace);
  if (paceNow.current !== pace) paceNow.current = pace;

  const [card, setCard] = useState(!!chapter && session.fresh && total === 0);

  // ----- narration -----
  const [line, setLine] = useState(() => ({ text: chapter ? chapter.goal : total ? '' : mod.opening(), key: 0 }));
  const say = (text: string) => setLine((l) => ({ text, key: l.key + 1 }));
  const told = useRef(total);
  useEffect(() => {
    if (total === told.current) return;
    const grew = total > told.current;
    told.current = total;
    say(grew ? mod.narrate(beats) : '');
  }, [total]);

  // ----- moves -----
  /** One path for both kinds of game: apply locally, or ask the server and show it at once. */
  function dispatch(message: ClientMessage, change: (m: Match) => Match) {
    if (!net) return onMatch(change);
    if (!canAct) return;
    net.send(message);
    net.predict(change(match));
  }
  /** `queued`: not made by the hand just now (a premove, the computer). The hand may be on the next one, which must not be dropped. */
  function commit(move: Move, queued = false) {
    const now = performance.now();
    if (now - lastMove.current < FAST_MS) cut.current = Math.max(cut.current, 3);
    lastMove.current = now;
    setShownMove(null);
    dispatch({ type: 'move', move, ply: total }, (m) => playMove(m, move, Date.now()));
    if (!queued) setSelected(null);
    setPromotion(null);
  }
  function attempt(from: Square, to: Square) {
    if (!needsPromotion(match.game, from, to)) commit({ from, to });
    else if (speed) commit({ from, to, promotion: 'q' });
    else setPromotion({ from, to });
  }
  const interactive = playing && !paused && review === null && canAct && turn === mover && !promotion;
  const planning = playing && !paused && review === null && canAct && you !== null && turn !== you && settings.plan;
  const targets = useMemo(() => (!selected || !playing ? [] : planning ? plannedTargets(match.game, selected, onBoard) : legalTargets(match.game, selected)), [match.game, selected, playing, planning, onBoard]);
  const premove = (from: Square, to: Square) => { setPlans((p) => (p.length < MAX_PREMOVES ? [...p, { from, to }] : p)); setSelected(null); };

  /** Everybody here has a name; touching somebody is how you learn it. */
  const sans = useMemo(() => beats.map((b) => b.san), [beats]);
  const look = (ply: number) => { setSelected(null); setShownMove(null); setReview(ply === total ? null : ply); setEnding(false); };
  const introduce = (p: PieceState) => {
    const name = mod.character(p.id, p.type);
    const who = name ? `${name}, ${WORDS[p.type]}` : `${WORDS[p.type]}, ${p.square}`;
    return who[0]!.toUpperCase() + who.slice(1);
  };
  const chosen = selected ? onBoard.find((p) => p.square === selected) : undefined;

  function press(square: Square): 'drag' | 'done' | 'none' {
    // A touch on the board ends the scene and still counts.
    if (stage.current?.skip()) cut.current++;
    else cut.current = 0;
    const seen = onBoard.find((p) => p.square === square);
    setShownMove(null);
    if (planning) {
      if (selected && targets.includes(square)) { premove(selected, square); return 'done'; }
      if (seen?.color === you && selected !== square) { setSelected(square); return 'drag'; }
      // A touch elsewhere with nothing picked up takes the premoves back.
      if (!selected) setPlans([]);
      setSelected(null);
      return 'none';
    }
    if (!interactive) {
      if (seen) say(introduce(seen));
      return 'none';
    }
    const piece = position.pieces.find((p) => p.square === square);
    if (selected && targets.includes(square)) {
      attempt(selected, square);
      return 'done';
    }
    if (piece?.color === turn) {
      if (selected === square) {
        setSelected(null);
        return 'done';
      }
      setSelected(square);
      return 'drag';
    }
    setSelected(null);
    if (seen) say(introduce(seen));
    return 'none';
  }
  const drop = (from: Square, to: Square | null) => {
    if (planning && to && to !== from && plannedTargets(match.game, from, onBoard).includes(to)) return premove(from, to);
    if (interactive && to && to !== from && legalTargets(match.game, from).includes(to)) attempt(from, to);
  };

  // A premove is played when its turn comes, after the scene of the answer, or at once when time is running.
  useEffect(() => {
    const plan = plans[0];
    if (!plan || !interactive) return;
    let gone = false;
    const go = () => {
      if (gone) return;
      // One that can no longer be made takes the later ones with it: they were built on it.
      if (!legalTargets(match.game, plan.from).includes(plan.to)) { setPlans([]); return say('That premove is no longer possible.'); }
      setPlans((p) => p.slice(1));
      commit({ ...plan, ...(needsPromotion(match.game, plan.from, plan.to) && { promotion: 'q' as const }) }, true);
    };
    if (match.clock) go(); else void stage.current?.idle().then(go);
    return () => { gone = true; };
  }, [plans, interactive, match.game]);
  // Looking back, a game taken back or a finished one forgets them.
  const plies = useRef(total);
  useEffect(() => {
    if (review !== null || !playing || total < plies.current) setPlans([]);
    plies.current = total;
  }, [review, playing, total]);
  // Nothing of it survives a take back, a new game or a change of the position.
  useEffect(() => { setShownMove((m) => (m && m.view !== (review ?? total) ? null : m)); }, [total, review]);

  // A right click takes the premoves back.
  useEffect(() => {
    const cancel = () => { setPlans([]); setSelected(null); };
    addEventListener('contextmenu', cancel);
    return () => removeEventListener('contextmenu', cancel);
  }, []);

  const marks: Marks = useMemo(() => {
    const at = new Set(onBoard.map((p) => p.square)), two = shownMove;
    if (two) return { selected: two.from, targets: [{ square: two.to, capture: at.has(two.to) }], last: shown ? { from: shown.from, to: shown.to } : null, check: shown?.check?.king ?? null, focus };
    return {
      selected,
      targets: settings.hints
        ? targets.map((square) => ({
            square,
            capture: at.has(square) || (square[0] !== selected![0] && onBoard.some((p) => p.square === selected && p.type === 'p')),
          }))
        : [],
      last: shown ? { from: shown.from, to: shown.to } : null,
      check: shown?.check?.king ?? null,
      focus,
    };
  }, [selected, targets, shown, focus, settings.hints, shownMove, onBoard]);

  // ----- sound: a move as it is made, or as it is stepped forward through -----
  const heard = useRef({ total, view });
  useEffect(() => {
    const was = heard.current;
    heard.current = { total, view };
    if (total === was.total + 1) soundOf(beats[total - 1]!);
    else if (total === was.total && view === was.view + 1) soundOf(beats[view - 1]!);
  }, [total, view]);
  // Once a game for each side that somebody here plays: ten seconds in a one-minute game, twenty in the longer ones.
  const warned = useRef(new Set<Color>());
  const clockColor = match.clock?.running ?? null;
  const short = !!clockColor && playing && !paused && (you === null || you === clockColor)
    && time(clockColor)! < Math.min(20_000, (match.timeControl?.minutes ?? 5) * 10_000);
  useEffect(() => {
    if (!short || warned.current.has(clockColor!)) return;
    warned.current.add(clockColor!);
    sounds.lowTime();
  }, [short, clockColor]);

  // A piece that was picked up and has been taken since is let go.
  useEffect(() => {
    setSelected((s) => (s && onBoard.find((p) => p.square === s)?.color !== (you ?? turn) ? null : s));
  }, [onBoard, turn]);

  // ----- the computer opponent -----
  const bot = useBot({ mode, match, beats, stage, active: playing && review === null && !card, quick: speed, onMove: (move) => commit(move, true), onMatch });

  // ----- the end -----
  const over = useRef(!!match.result);
  useEffect(() => {
    if (!match.result) {
      over.current = false;
      return;
    }
    if (over.current) return;
    over.current = true;
    setSelected(null);
    setPromotion(null);
    setReview(null);
    setSheet(null);
    let gone = false;
    void stage.current?.idle().then(() => setTimeout(() => !gone && setEnding(true), pace === 'instant' ? 100 : 400));
    return () => {
      gone = true;
      over.current = false;
    };
  }, [match.result]);

  // Outside the board, a press or key ends the arrival.
  const longScene = useRef(false);
  longScene.current = total === 0;
  useEffect(() => {
    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent && ['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      if (longScene.current && !(e.target as Element).closest?.('.stage, .board')) stage.current?.skip();
    };
    addEventListener('pointerdown', skip, true);
    addEventListener('keydown', skip, true);
    return () => {
      removeEventListener('pointerdown', skip, true);
      removeEventListener('keydown', skip, true);
    };
  }, []);

  // ----- turning the table -----
  const byTurns = mode.kind === 'duo' && !net;
  useEffect(() => {
    if (!settings.autoFlip || !byTurns || !playing || flipped === (turn === 'b')) return;
    let gone = false;
    void stage.current?.idle().then(() => setTimeout(() => !gone && onFlip(turn === 'b'), 250));
    return () => { gone = true; };
  }, [turn, settings.autoFlip, playing]);

  // ----- arrow keys walk through the game -----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (e.key === 'Escape') { setSelected(null); setPlans([]); setShownMove(null); }
      if (!step || e.altKey || e.ctrlKey || e.metaKey || (e.target as Element).closest('.board, input, dialog')) return;
      setSelected(null);
      setShownMove(null);
      setReview((r) => {
        const to = Math.max(0, Math.min(total, (r ?? total) + step));
        return to === total ? null : to;
      });
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [total]);

  // ----- gestures -----
  const sent = useRef(0);
  const [resting, setResting] = useState(false);
  function gesture(id: Gesture) {
    if (Date.now() - sent.current < 2500) return;
    sent.current = Date.now();
    setResting(true);
    setTimeout(() => setResting(false), 2500);
    stage.current?.gesture(mover, id);
    net?.send({ type: 'gesture', gesture: id });
    bot?.greeted(id);
  }
  useEffect(() => net?.onGesture((id) => {
    stage.current?.gesture(other(net.you), id);
    setStatus({ text: GESTURE_WORDS[id], until: Date.now() + 4000 });
  }), [!!net]);
  const [status, setStatus] = useState<{ text: string; until: number } | null>(null);
  useEffect(() => {
    if (!status) return;
    const t = setTimeout(() => setStatus(null), Math.max(0, status.until - Date.now()));
    return () => clearTimeout(t);
  }, [status]);

  // ----- hint and looking back -----
  const stopHint = useRef(() => {});
  useEffect(() => () => { stopHint.current(); setAsking(false); }, [match.game]);
  const [wantsReview, setWantsReview] = useState(false);
  const lookback = useLookback(match.game, wantsReview && !!match.result);
  useEffect(() => { if (!match.result) { setWantsReview(false); setReviewing(false); } }, [match.result]);
  const report = useReport(match.game, beats, lookback.judged, match.result);
  const openReview = () => { setWantsReview(true); setReviewing(true); look(0); };
  const closeReview = () => { setReviewing(false); setReview(null); setEnding(true); };
  const inReview = reviewing && !!match.result;

  // ----- the interface -----
  const focused = focusMode && mod.id === 'classic' && !inReview;
  const covered = useInsets(shell, !!match.result && !inReview && !focused, `${mod.id}${plain}${inReview}${focused}${wide}`);
  const insets = focused ? { ...covered, tight: true } : covered;

  /** The middle and side of a square on screen. The world knows its squares; the plain board is measured instead. */
  const whereIs = (square: string) => {
    if (!tactical) return stage.current?.project(square as Square);
    const origin = shell.current!.getBoundingClientRect(), r = shell.current!.querySelector(`[data-square="${square}"]`)?.getBoundingClientRect();
    return r && { x: r.left - origin.left + r.width / 2, y: r.top - origin.top + r.height / 2, size: r.width };
  };

  // ----- the best move, drawn over the board -----
  const best = inReview && arrowWanted ? lookback.judged[view]?.best : undefined;
  const [arrow, setArrow] = useState<{ x1: number; y1: number; x2: number; y2: number; size: number } | null>(null);
  const [sized, setSized] = useState(0);
  /** The player looks at the board from somewhere else (worlds in the round). */
  const [turnedView, setTurnedView] = useState(false);
  useEffect(() => {
    const resized = () => setSized((n) => n + 1);
    addEventListener('resize', resized);
    return () => removeEventListener('resize', resized);
  }, []);
  useEffect(() => {
    setArrow(null);
    if (!best) return;
    let gone = false, frame = 0;
    const draw = () => {
      if (gone) return;
      const a = whereIs(best.from), b = whereIs(best.to);
      if (a && b) setArrow({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, size: a.size });
    };
    void stage.current?.idle().then(() => { frame = requestAnimationFrame(draw); });
    return () => { gone = true; cancelAnimationFrame(frame); };
  }, [best?.from, best?.to, view, flipped, tactical, sized, insets.top, insets.right, insets.bottom, insets.left]);
  const [premoveSquares, setPremoveSquares] = useState<{ x: number; y: number; size: number }[]>([]);
  useEffect(() => {
    // After the frame in which the board was put in place.
    const frame = requestAnimationFrame(() => setPremoveSquares([...new Set(plans.flatMap((p) => [p.from, p.to]))].flatMap((q) => whereIs(q) ?? [])));
    return () => cancelAnimationFrame(frame);
  }, [plans, flipped, tactical, sized, insets.top, insets.right, insets.bottom, insets.left]);
  const bottom: Color = flipped ? 'b' : 'w';
  const lead = useMemo(() => materialBalance(pieces[view]!), [pieces, view]);
  const side = (color: Color): HudSide => {
    const isRival = you !== null && color !== you;
    return {
      color,
      name: names[color] || mod.sides[color],
      time: time(color),
      active: playing && turn === color,
      check: !(match.result && view === total) && shown?.check !== undefined && shown.color !== color,
      taken: beats.slice(0, view).flatMap((b) => (b.capture && b.color === color ? [{ id: b.capture.id, type: b.victim!.type }] : [])),
      lead: Math.max(0, lead * (color === 'w' ? 1 : -1)),
      ...(isRival && bot && { status: bot.status, face: bot.face }),
      ...(isRival && status && { status: status.text }),
    };
  };
  const [drawTold, setDrawTold] = useState(false);
  const actions: HudAction[] = [];
  const add = (id: string, label: string, run: () => void, extra: Partial<HudAction> = {}) => actions.push({ id, label, run, ...extra });
  if (review !== null) add('return', 'Return to now', () => setReview(null), { primary: true });
  if (playing) {
    // Only against the computer: between people it would not be fair.
    if (bot && mode.kind === 'solo' && review === null) add('hint', asking ? 'Thinking' : 'Hint', () => {
      setAsking(true);
      stopHint.current = askHint(match.game, (m) => {
        setAsking(false);
        if (!m) return say('No idea. Honestly.');
        const p = position.pieces.find((x) => x.square === m.from)!;
        setSelected(null);
        setShownMove({ from: m.from, to: m.to, view: total });
        say(`Perhaps the ${WORDS[p.type]} to ${m.to}.`);
      });
    }, { disabled: asking || !interactive });
    if (bot?.canTakeBack) add('back', 'Take back', () => { setSelected(null); bot.takeBack(); });
    add('draw', bot && drawTold ? 'Draw offered' : 'Offer a draw', () => {
      if (bot) {
        setDrawTold(true);
        setTimeout(() => setDrawTold(false), 4000);
        bot.offerDraw();
      } else dispatch({ type: 'offerDraw' }, (m) => offerDraw(m, mover));
    }, { disabled: !canAct || total < 2 || !!match.drawOffer || match.offeredAt[mover] === total || review !== null || drawTold });
    add('resign', 'Resign', () => setSheet('resign'), { disabled: total === 0 || !canAct });
    if (!net && match.clock?.running) add('pause', paused ? 'Go on' : 'Pause', () => onMatch((m) => setPaused(m, !paused, Date.now())));
  } else {
    add('ending', 'Result', () => setEnding(true), { primary: true });
    if (total > 1) add('review', 'Game review', openReview);
  }
  // Leaving the table also leaves the full screen.
  const leave = () => { setFocusMode(false); onLeave(); };
  add('leave', 'Leave', () => (net && playing && total > 1 ? setSheet('leave') : leave()));

  const tools: HudAction[] = [
    { id: settings.sound ? 'sound-on' : 'sound-off', label: settings.sound ? 'Mute' : 'Unmute', run: () => onSettings({ sound: !settings.sound }) },
    ...(plain ? [] : [{ id: tactical ? 'plain-on' : 'plain-off', label: tactical ? 'Show the world' : hasTop(mod.id) ? 'Top view' : 'Plain board', run: () => onSettings({ tactical: !settings.tactical }) }]),
    { id: 'flip', label: 'Turn the board', run: () => onFlip(!flipped) },
    ...(turnedView && !tactical ? [{ id: 'view', label: 'Reset the view', run: () => stage.current?.unturn() }] : []),
    { id: 'settings', label: 'Settings', run: () => setSheet('settings') },
    ...(mod.id === 'classic' ? [{ id: 'focus', label: 'Focus mode (full screen)', run: () => setFocusMode(true) }] : []),
  ];
  const focusActions: HudAction[] = [
    ...actions,
    { id: 'speed', label: speed ? 'Speed: on' : 'Speed: off', run: () => onSettings({ speed: !speed }) },
    tools[0]!,
    { id: 'flip', label: 'Turn the board', run: () => onFlip(!flipped) },
    { id: 'settings', label: 'Settings', run: () => setSheet('settings') },
    { id: 'unfocus', label: 'Exit focus', run: () => setFocusMode(false) },
  ];

  const notice = !net ? null : !net.live ? 'Reconnecting…' : !rival ? (
    <>Waiting for the other player <button type="button" className="action" onClick={() => setSheet('invite')}>Invite link</button></>
  ) : !net.state.connected[other(net.you)] ? 'The other player is away' : null;

  const result = match.result;
  const fullNames = { w: names.w || mod.sides.w, b: names.b || mod.sides.b };
  const epilogue = useMemo(() => (result ? mod.epilogue(result, beats) : null), [result, beats, mod]);
  const fact = result ? resultFact(result, fullNames) : '';
  const again = net?.state.rematch[net.you] ? 'Waiting…' : net?.state.rematch[other(net.you)] ? 'Accept another game' : next ? next.label : 'Again';
  const endActions: HudAction[] = [];
  if (result) {
    if (total > 1) endActions.push({ id: 'review', label: 'Game review', run: openReview });
    if (!plain) endActions.push({ id: 'keep', label: 'Keep the picture', run: () => void stage.current?.poster().then((p) => p && setPoster(p)) });
    endActions.push({
      id: 'again', label: again, primary: true, disabled: !!net?.state.rematch[net.you],
      run: () => (net ? net.send({ type: 'rematch' }) : next ? next.run() : onAgain()),
    });
    endActions.push({ id: 'leave', label: 'Leave', run: leave });
  }

  const copy = async () => {
    const d = new Date(), text = toPgn(match.game, fullNames, result, `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`);
    try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
  };
  const label = (square: Square, piece: PieceState | undefined) => {
    const state = [
      selected === square && 'selected',
      marks.targets.some((t) => t.square === square) && 'can move here',
      marks.check === square && 'in check',
    ].filter(Boolean).join(', ');
    return `${square}${piece ? `, ${SIDE[piece.color]} ${WORDS[piece.type]}` : ', empty'}${state ? `, ${state}` : ''}`;
  };
  const latest = beats.at(-1);
  const said = latest
    ? `${SIDE[latest.color]} ${WORDS[latest.piece]} ${latest.from} to ${latest.to}` +
      (latest.capture ? `, takes ${WORDS[latest.victim!.type]}` : '') +
      (latest.promotion ? `, becomes a ${WORDS[latest.promotion]}` : '') + (latest.check && !result ? ', check' : '')
    : 'The game begins';
  const running = match.clock?.running;
  const yours = playing && review === null && canAct && turn === mover && !paused;
  const turnWords = review !== null ? `Move ${view} of ${total}` : result ? 'Game over' : paused ? 'Paused' : !canAct ? 'Waiting'
    : plans.length ? (plans.length > 1 ? `${plans.length} premoves` : 'Premove set') : you === null ? `${SIDE[turn]}’s turn` : turn === you ? 'Your turn' : 'Their turn';

  return (
    <div
      ref={shell}
      className={`game ${tactical ? 'is-tactical' : ''} ${topped ? 'is-top' : ''} ${speed ? 'is-speed' : ''} ${focused ? 'is-focus' : ''} ${inReview ? 'is-review' : ''} ${ending && result && !inReview ? 'is-ended' : ''}`}
      data-motion={motion === 'full' && !speed ? undefined : 'calm'}
    >
      <Stage
        ref={stage}
        mod={mod}
        gameKey={`${session.key}${card}`}
        beats={beats}
        pieces={pieces}
        preview={preview}
        view={view}
        marks={marks}
        pace={pace}
        motion={motion === 'full' && !topped ? 'full' : 'calm'}
        flipped={flipped}
        insets={insets}
        arrive={session.fresh && !card}
        onPress={press}
        onDrop={drop}
        onHover={() => {}}
        onSay={say}
        onFound={onFound}
        onFail={() => setPlain(true)}
        onTurn={(turned) => { setTurnedView(turned); setSized((n) => n + 1); }}
      />
      {topped && (
        <TopView ref={top} id={mod.id} pieces={onBoard} marks={marks} flipped={flipped} view={view} beat={preview ? undefined : shown}
          still={motion !== 'full' || speed || !!preview} place={`${insets.top},${insets.right},${insets.bottom},${insets.left}`} />
      )}
      <div className="board-place" style={{ top: insets.top, right: insets.right, bottom: insets.bottom, left: insets.left }}>
        <Board
          pieces={onBoard}
          marks={marks}
          flipped={flipped}
          visible={tactical}
          coords={settings.coords}
          {...(topped && { painted })}
          label={label}
          onPress={press}
          onDrop={drop}
          onFocus={setFocus}
        />
      </div>
      {arrow && best && <BestArrow {...arrow} />}
      {premoveSquares.length > 0 && (
        <svg className="premoves" aria-hidden="true">
          {premoveSquares.map((q, i) => <rect key={i} x={q.x - q.size / 2} y={q.y - q.size / 2} width={q.size} height={q.size} rx={q.size * 0.08} />)}
        </svg>
      )}
      {inReview ? (
        <>
          <EvalBar score={report.scores[view]} flipped={flipped} bottom={insets.bottom} />
          <ReviewPanel
            report={report} beats={beats} found={lookback} view={view} names={fullNames}
            arrow={arrowWanted} onArrow={setArrowWanted} onView={look} onCopy={copy} onClose={closeReview}
            walk={<Walk sign={turnWords} color={null} yours={false} low={false} view={view} total={total}
              idle={() => stage.current?.idle() ?? Promise.resolve()} onView={look} />}
          />
        </>
      ) : focused ? (
        <FocusHud top={side(other(bottom))} bottom={side(bottom)} actions={focusActions} notice={notice}
          walk={<Walk sign={turnWords} color={review !== null || result ? null : turn} yours={yours} low={yours && (time(turn) ?? 1e9) < 20_000} view={view} total={total}
            idle={() => stage.current?.idle() ?? Promise.resolve()} onView={look} />} />
      ) : (
        <mod.Hud
          top={side(other(bottom))}
          bottom={side(bottom)}
          line={chosen ? { text: introduce(chosen), key: -1 - pieces[view]!.indexOf(chosen) } : line}
          actions={actions}
          tools={tools}
          moves={sans}
          view={view}
          onView={look}
          onHistory={() => setSheet('story')}
          walk={<Walk sign={turnWords} color={review !== null || result ? null : turn} yours={yours} low={yours && (time(turn) ?? 1e9) < 20_000} view={view} total={total}
            idle={() => stage.current?.idle() ?? Promise.resolve()} onView={look} />}
          {...((net ? rival : bot) && playing && {
            gestures: (Object.keys(GESTURE_WORDS) as Gesture[]).map((id) => ({ id, label: GESTURE_WORDS[id], run: () => !resting && gesture(id) })),
          })}
          {...(notice && { notice })}
        />
      )}
      <p className="sr-only" role="status">
        {said}. {result ? fact : `${SIDE[turn]} to move`}{running ? `, ${formatTime(time(running)!)} left` : ''}
      </p>

      {promotion && (
        <mod.Promotion
          color={turn}
          onChoose={(piece) => commit({ ...promotion, promotion: piece })}
          onCancel={() => { setPromotion(null); setSelected(null); }}
        />
      )}
      {paused && !sheet && (
        <Sheet title="Paused" onClose={() => onMatch((m) => setPaused(m, false, Date.now()))}>
          <div className="actions">
            <button type="button" className="action" onClick={leave}>Leave</button>
            <button type="button" className="action primary" data-autofocus onClick={() => onMatch((m) => setPaused(m, false, Date.now()))}>Go on</button>
          </div>
        </Sheet>
      )}
      {match.drawOffer && playing && match.drawOffer !== you && (
        <Sheet
          title={`${fullNames[other(match.drawOffer)]}, will you agree to a draw?`}
          onClose={() => dispatch({ type: 'answerDraw', accept: false }, (m) => answerDraw(m, false, Date.now()))}
        >
          <div className="actions">
            <button type="button" className="action" onClick={() => dispatch({ type: 'answerDraw', accept: false }, (m) => answerDraw(m, false, Date.now()))}>Play on</button>
            <button type="button" className="action primary" onClick={() => dispatch({ type: 'answerDraw', accept: true }, (m) => answerDraw(m, true, Date.now()))}>Agree</button>
          </div>
        </Sheet>
      )}
      {card && chapter && (
        <Sheet title={chapter.title} onClose={() => setCard(false)}>
          <p>{prologue}</p>
          <p className="goal">{chapter.goal}</p>
          <div className="actions">
            <button type="button" className="action" onClick={onLeave}>Not this one</button>
            <button type="button" className="action primary" data-autofocus onClick={() => setCard(false)}>Begin</button>
          </div>
        </Sheet>
      )}
      {sheet === 'leave' && (
        <Sheet title="Leave the table?" onClose={() => setSheet(null)}>
          <p>The other player will be left waiting. You can come back with the same link.</p>
          <div className="actions">
            <button type="button" className="action" onClick={() => setSheet(null)}>Stay</button>
            <button type="button" className="action primary" data-autofocus onClick={leave}>Leave</button>
          </div>
        </Sheet>
      )}
      {sheet === 'resign' && playing && (
        <Sheet title="Give up this game?" onClose={() => setSheet(null)}>
          <div className="actions">
            <button type="button" className="action" data-autofocus onClick={() => setSheet(null)}>Play on</button>
            <button type="button" className="action primary" onClick={() => { setSheet(null); dispatch({ type: 'resign' }, (m) => resign(m, you ?? turn, Date.now())); }}>Resign</button>
          </div>
        </Sheet>
      )}
      {sheet === 'invite' && net && !rival && <InviteSheet code={net.code} onClose={() => setSheet(null)} />}
      {sheet === 'settings' && <SettingsSheet settings={settings} reduced={reduced} onChange={onSettings} onClose={() => setSheet(null)} />}
      {sheet === 'story' && (
        <StorySheet
          mod={mod}
          opening={prologue ?? mod.opening()}
          goal={chapter?.goal}
          beats={beats}
          view={view}
          onClose={() => setSheet(null)}
          onView={(ply) => { look(ply); setSheet(null); }}
          onCopy={copy}
        />
      )}
      {ending && result && !inReview && review === null && <Ending title={fact} actions={endActions} onClose={() => setEnding(false)} />}
      {poster && epilogue && (
        <PosterSheet
          picture={poster}
          text={{ title: epilogue.title, names: `${fullNames.w} and ${fullNames.b}`, fact, moves: Math.ceil(total / 2) }}
          onClose={() => setPoster(null)}
        />
      )}
    </div>
  );
}
