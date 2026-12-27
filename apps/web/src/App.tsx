import {
  BANNERS, answerDraw, escalationStage, legalTargets, materialBalance, needsPromotion, newMatch, offerDraw,
  playMove, resign, setPaused, getPosition,
  type ClientMessage, type Color, type Match, type Player, type Move, type PieceSymbol, type Square,
} from '@chess/core';
import { Chess } from 'chess.js';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArmyDefs, Backdrop } from './art';
import { audio } from './audio';
import { Board, cell, type ShownPiece } from './board/Board';
import { chronicleLine, recap, resultText } from './chronicle';
import type { Director } from './contract';
import { Ambient, createDirector } from './fx';
import { colorName, pieceName } from './names';
import { ONLINE, leaveRoom } from './online/api';
import { InviteCard } from './online/InviteCard';
import { OnlineSheet } from './online/OnlineSheet';
import type { Net } from './online/useRoom';
import { HoldButton } from './panels/HoldButton';
import { Modal } from './panels/Modal';
import { formatTime, PlayerPlate } from './panels/PlayerPlate';
import { PromotionDialog } from './panels/PromotionDialog';
import { ResultCard } from './panels/ResultCard';
import { SettingsSheet } from './panels/SettingsSheet';
import { SetupSheet } from './panels/SetupSheet';
import { SidePanel } from './panels/SidePanel';
import { addScore, readScore, resetScore, type Settings } from './state/storage';
import { surprise, useGame } from './useGame';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

const emptySeat: Player = { name: '', army: 'iron', banner: 'ivory', sigil: 'star' };

/** `net` is set for a game against a friend on another device. */
export function App({ net }: { net?: Net }) {
  const g = useGame(net);
  // Online, the looks and names come from the room, and the one-device options do not apply.
  const settings: Settings = net
    ? {
        ...g.settings,
        players: { w: net.state.players.w ?? emptySeat, b: net.state.players.b ?? emptySeat },
        autoFlip: false,
        tabletop: false,
      }
    : g.settings;
  const { setSettings, match, setMatch, timeline, field, flipped, setFlipped } = g;
  const { events } = timeline;
  const total = events.length;
  const level = settings.level ?? (reducedMotion.matches ? 'calm' : 'epic');

  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<(Pick<Move, 'from' | 'to'> & { dropped: boolean }) | null>(null);
  const [review, setReview] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'setup' | 'settings' | 'history' | 'online' | 'invite' | null>(
    net && !net.state.players[net.you === 'w' ? 'b' : 'w'] ? 'invite' : null,
  );
  const [announcement, setAnnouncement] = useState<{ text: string; key: number; top: boolean } | null>(null);
  const [showResult, setShowResult] = useState(!!match.result);
  const [gameId, setGameId] = useState(0);

  const view = review ?? total;
  const position = useMemo(() => getPosition(match.game), [match.game]);
  const turn = position.turn;
  const playing = !match.result;
  const opponent = net && net.state.players[other(net.you)];
  /** Whose draw, resign and move buttons these are. */
  const mover = net?.you ?? turn;
  const canAct = !net || (net.live && !!opponent);
  const paused = playing && !!match.clock?.paused;
  const names: Record<Color, string> = {
    w: settings.players.w.name.trim() || colorName.w,
    b: settings.players.b.name.trim() || colorName.b,
  };
  const banners = { w: BANNERS[settings.players.w.banner], b: BANNERS[settings.players.b.banner] };
  const army = { w: settings.players.w.army, b: settings.players.b.army };

  const shown: ShownPiece[] = useMemo(() => {
    const kills = new Map<string, number>();
    const fallen: ShownPiece[] = [];
    events.slice(0, view).forEach((e, i) => {
      if (!e.capture) return;
      kills.set(e.id, (kills.get(e.id) ?? 0) + 1);
      const victim = timeline.pieces[i]!.find((p) => p.id === e.capture!.id)!;
      fallen.push({ ...victim, captured: true, pips: 0 });
    });
    return [...timeline.pieces[view]!.map((p) => ({ ...p, captured: false, pips: 0 })), ...fallen]
      .map((p) => ({ ...p, pips: Math.min(3, kills.get(p.id) ?? 0) }))
      // A stable order, so React never moves a node that is animating.
      .sort((a, b) => a.id.localeCompare(b.id));
  }, [timeline, events, view]);

  const targets = useMemo(
    () => (selected && playing && review === null ? legalTargets(match.game, selected) : []),
    [match.game, selected, playing, review],
  );
  const lastEvent = events[view - 1];
  const scars = useMemo(
    () =>
      settings.scars && level === 'epic'
        ? events.slice(0, view).flatMap((e) => (e.capture ? [{ square: e.capture.square, ply: e.ply }] : []))
        : [],
    [events, view, settings.scars, level],
  );
  const stage = escalationStage(timeline.pieces[view]!);

  // ----- effects director -----
  const frameRef = useRef<HTMLDivElement>(null);
  const director = useRef<Director>(null);
  const latest = useRef({ settings, level, flipped });
  latest.current = { settings, level, flipped };

  useLayoutEffect(() => {
    const find = <T extends Element>(selector: string) => frameRef.current?.querySelector<T>(selector) ?? null;
    const d = createDirector(
      {
        frame: () => frameRef.current,
        motion: (id) => find<HTMLElement>(`.slot[data-id="${id}"] .motion`),
        overlay: () => find<HTMLElement>('.fx-overlay'),
        canvas: () => find<HTMLCanvasElement>('.fx-canvas'),
        center: (square) => {
          const { col, row } = cell(square, latest.current.flipped);
          return { x: (col + 0.5) / 8, y: (row + 0.5) / 8 };
        },
        level: () => latest.current.level,
        motionAllowed: () => latest.current.settings.level !== null || !reducedMotion.matches,
        army: (color) => latest.current.settings.players[color].army,
        banner: (color) => BANNERS[latest.current.settings.players[color].banner],
        announce: (text, destination, ms) => {
          if (!latest.current.settings.banners) return;
          const top = destination !== null && cell(destination, latest.current.flipped).row >= 4;
          const key = performance.now();
          setAnnouncement({ text, key, top });
          setTimeout(() => setAnnouncement((a) => (a?.key === key ? null : a)), Math.max(ms, 900));
        },
      },
      audio,
    );
    director.current = d;
    return () => {
      d.destroy();
      introDone.current = g.resumed ? 0 : -1;
    };
  }, []);

  useEffect(() => {
    audio.setVolume(settings.volume);
    audio.setMuted(!settings.sound);
  }, [settings.volume, settings.sound]);

  // Pieces march in at the start of each new game (not when a saved game is restored).
  const introDone = useRef(g.resumed ? 0 : -1);
  useLayoutEffect(() => {
    if (introDone.current === gameId) return;
    introDone.current = gameId;
    director.current?.intro(timeline.pieces[0]!);
  }, [gameId, timeline]);

  // Animate only moves and results that happen now, never restored or reviewed ones.
  const seen = useRef({ ply: total, result: match.result });
  const dropped = useRef(false);
  const resultTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useLayoutEffect(() => {
    if (total === seen.current.ply + 1) director.current?.play(events[total - 1]!, { dropped: dropped.current });
    seen.current.ply = total;
    dropped.current = false;

    const result = match.result;
    if (result && !seen.current.result) {
      const loser = result.winner && other(result.winner);
      const pieces = timeline.pieces[total]!;
      director.current?.end(result, {
        loserKing: pieces.find((p) => p.type === 'k' && p.color === loser)?.id ?? null,
        winners: pieces.filter((p) => p.color === result.winner).map((p) => p.id),
      });
      setSelected(null);
      setPromotion(null);
      setReview(null);
      const { w, b } = settings.players;
      if (!net && w.name.trim() && b.name.trim() && w.name.trim() !== b.name.trim()) {
        addScore(w.name.trim(), b.name.trim(), result.winner && names[result.winner]);
      }
      const delay = level === 'off' ? 300 : result.reason === 'checkmate' ? 2500 : 1300;
      resultTimer.current = setTimeout(() => setShowResult(true), delay);
    }
    seen.current.result = result;
  }, [total, match.result]);

  // ----- auto flip -----
  const flipTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  function flipTo(value: boolean) {
    clearTimeout(flipTimer.current);
    flipTimer.current = undefined;
    director.current?.finishAll();
    setFlipped(value);
    frameRef.current?.classList.add('flipping');
    setTimeout(() => frameRef.current?.classList.remove('flipping'), 160);
  }
  const autoFlip = settings.autoFlip && !settings.tabletop;
  useEffect(() => {
    if (!autoFlip || !playing || flipped === (turn === 'b')) return;
    // Late enough for a capture to finish.
    flipTimer.current = setTimeout(() => flipTo(turn === 'b'), 900);
    return () => {
      clearTimeout(flipTimer.current);
      flipTimer.current = undefined;
    };
    // gameId: a rematch turns the board even when it is still the same colour's turn.
  }, [turn, autoFlip, playing, gameId]);

  // ----- any press fast-forwards running effects -----
  const state = useRef({ turn, autoFlip });
  state.current = { turn, autoFlip };
  useEffect(() => {
    const skip = (event: Event) => {
      audio.unlock();
      let consume = director.current?.finishAll() ?? false;
      if (consume) {
        clearTimeout(resultTimer.current);
        setShowResult(true);
      }
      if (flipTimer.current !== undefined && state.current.autoFlip) {
        flipTo(state.current.turn === 'b');
        consume = true;
      }
      if (consume) {
        event.stopPropagation();
        event.preventDefault();
      }
    };
    window.addEventListener('pointerdown', skip, true);
    window.addEventListener('keydown', skip, true);
    return () => {
      window.removeEventListener('pointerdown', skip, true);
      window.removeEventListener('keydown', skip, true);
    };
  }, []);

  // ----- arrow keys review the game (inside the board they move the focus instead) -----
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      const target = event.target as Element;
      if (!step || event.altKey || event.ctrlKey || event.metaKey || target.closest('.board, input, dialog')) return;
      setSelected(null);
      setReview((r) => {
        const next = Math.max(0, Math.min(total, (r ?? total) + step));
        return next === total ? null : next;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total]);

  // ----- low time tick -----
  const running = match.clock?.running;
  const left = running ? g.time(running)! : Infinity;
  const lowMark = left <= 10_000 ? 2 : left <= 20_000 ? 1 : 0;
  useEffect(() => {
    if (playing && lowMark) audio.play('lowTime');
  }, [lowMark, running]);

  // ----- actions -----
  // One path for both kinds of game: apply locally, or ask the server and show it at once.
  function dispatch(message: ClientMessage, change: (match: Match) => Match) {
    if (!net) return setMatch(change);
    if (!canAct) return;
    net.send(message);
    net.predict(change(match));
  }

  function play(move: Move, wasDropped: boolean) {
    dropped.current = wasDropped;
    dispatch({ type: 'move', move, ply: total }, (m) => playMove(m, move, Date.now()));
    setSelected(null);
    setPromotion(null);
  }

  function move(from: Square, to: Square, wasDropped: boolean) {
    if (needsPromotion(match.game, from, to)) setPromotion({ from, to, dropped: wasDropped });
    else play({ from, to }, wasDropped);
  }

  function select(square: Square | null) {
    setSelected(square);
    const id = square && timeline.pieces[total]!.find((p) => p.square === square)?.id;
    if (id) director.current?.select(id);
  }

  function start(next: Settings, flip: boolean) {
    director.current?.finishAll();
    clearTimeout(resultTimer.current);
    setSettings(next);
    setMatch(newMatch(next.timeControl));
    g.setField(next.battlefield === 'surprise' ? surprise(field) : next.battlefield);
    seen.current = { ply: 0, result: null };
    setFlipped(flip);
    setSelected(null);
    setPromotion(null);
    setReview(null);
    setSheet(null);
    setShowResult(false);
    setAnnouncement(null);
    setGameId((id) => id + 1);
  }

  // Colours swap and the board turns, so both players keep their seats.
  const rematch = () =>
    net ? net.send({ type: 'rematch' }) : start({ ...settings, players: { w: settings.players.b, b: settings.players.w } }, !flipped);

  function changeSettings(patch: Partial<Settings>) {
    director.current?.finishAll();
    setSettings((s) => ({ ...s, ...patch }));
    if (patch.battlefield && patch.battlefield !== 'surprise') g.setField(patch.battlefield);
  }

  const openSetup = () => (net ? leaveRoom() : setSheet('setup'));
  const rematchLabel = net?.state.rematch[net.you]
    ? 'Waiting for opponent…'
    : net && net.state.rematch[other(net.you)]
      ? 'Accept rematch'
      : 'Rematch';
  const notice = !net
    ? null
    : !net.live
      ? 'Reconnecting…'
      : !opponent
        ? 'Waiting for your opponent'
        : !net.state.connected[other(net.you)]
          ? 'Your opponent is disconnected'
          : null;
  const answerDrawWith = (accept: boolean) =>
    dispatch({ type: 'answerDraw', accept }, (m) => answerDraw(m, accept, Date.now()));

  // ----- view -----
  const bottom: Color = flipped ? 'b' : 'w';
  const plate = (color: Color) => {
    const taken: PieceSymbol[] = shown.filter((p) => p.captured && p.color !== color).map((p) => p.type);
    const balance = materialBalance(timeline.pieces[view]!);
    const isTop = color !== bottom;
    return (
      <PlayerPlate
        color={color}
        name={names[color]}
        player={settings.players[color]}
        active={playing && turn === color}
        checked={!!lastEvent?.check && lastEvent.color !== color}
        time={g.time(color)}
        taken={taken}
        takenArmy={army[other(color)]}
        lead={color === 'w' ? balance : -balance}
        announcement={announcement && (settings.tabletop || announcement.top === isTop) ? announcement : null}
        turned={settings.tabletop && isTop}
      />
    );
  };

  const latestLine = events.map(chronicleLine).filter(Boolean).at(-1) ?? 'The armies take the field.';
  const said = lastEvent
    ? `${colorName[lastEvent.color]} ${pieceName[lastEvent.piece]} ${lastEvent.from} to ${lastEvent.to}` +
      (lastEvent.capture ? `, captures ${pieceName[lastEvent.capture.type]}` : '') +
      (lastEvent.check ? ', check' : '')
    : '';
  const result = match.result && resultText(match.result, names);

  const [w, b] = [settings.players.w.name.trim(), settings.players.b.name.trim()];
  const score = !net && match.result && w && b && w !== b ? readScore(w, b) : null;
  const [, rerender] = useState(0);

  const pgn = () => {
    const chess = new Chess();
    for (const m of match.game.moves) chess.move(m);
    chess.setHeader('White', names.w);
    chess.setHeader('Black', names.b);
    return chess.pgn();
  };

  const history = <SidePanel events={events} view={view} onView={(p) => {
    setSelected(null);
    setReview(p === total ? null : p);
    setSheet((s) => (s === 'history' ? null : s));
  }} />;

  return (
    <>
      <ArmyDefs colors={banners} />
      <Backdrop theme={field} stage={stage} />
      <Ambient theme={field} stage={stage} enabled={level === 'epic' && !reducedMotion.matches} />
      <header>
        <h1>Warboard</h1>
        <div>
          {ONLINE && !net && (
            <button type="button" onClick={() => setSheet('online')}>Play online</button>
          )}
          <button type="button" aria-label={settings.sound ? 'Mute' : 'Unmute'} onClick={() => changeSettings({ sound: !settings.sound })}>
            {settings.sound ? '🔊' : '🔇'}
          </button>
          <button type="button" aria-label="Settings" onClick={() => setSheet('settings')}>⚙</button>
        </div>
      </header>

      <main style={{ '--light': `var(--${field}-light)`, '--dark': `var(--${field}-dark)` } as React.CSSProperties} className={`field-${field}`}>
        <div className="arena">
          {notice && (
            <p className="notice" role="status">
              {notice}
              {net && !opponent && <button type="button" onClick={() => setSheet('invite')}>Invite link</button>}
            </p>
          )}
          {plate(other(bottom))}
          <Board
            frameRef={frameRef}
            pieces={shown}
            army={army}
            turn={turn}
            flipped={flipped}
            tabletop={settings.tabletop}
            coords={settings.coords}
            hints={settings.hints}
            interactive={playing && !paused && review === null && canAct && turn === mover}
            selected={selected}
            targets={targets}
            lastMove={lastEvent ?? null}
            check={lastEvent?.check?.king ?? null}
            scars={scars}
            onSelect={select}
            onMove={move}
          />
          {plate(bottom)}
        </div>

        <aside>
          <div className="wide">{history}</div>
          <button type="button" className="ticker" onClick={() => setSheet('history')}>{latestLine}</button>
          {review !== null && (
            <button type="button" className="primary return" onClick={() => setReview(null)}>Return to battle</button>
          )}
          <div className="bar">
            {playing ? (
              <>
                <button
                  type="button"
                  disabled={!canAct || !!match.drawOffer || match.offeredAt[mover] === total || review !== null}
                  onClick={() => dispatch({ type: 'offerDraw' }, (m) => offerDraw(m, mover))}
                >
                  Offer draw
                </button>
                <HoldButton
                  label="Resign"
                  disabled={total === 0 || !canAct}
                  onConfirm={() => dispatch({ type: 'resign' }, (m) => resign(m, mover, Date.now()))}
                />
                {!net && match.clock?.running && (
                  <button type="button" onClick={() => setMatch((m) => setPaused(m, !paused, Date.now()))}>
                    {paused ? 'Continue' : 'Pause'}
                  </button>
                )}
              </>
            ) : (
              <>
                <button type="button" className="primary" disabled={!!net?.state.rematch[net.you]} onClick={rematch}>
                  {rematchLabel}
                </button>
                <button type="button" onClick={() => setShowResult(true)}>Result</button>
              </>
            )}
            <button type="button" onClick={() => flipTo(!flipped)}>Flip</button>
            <button type="button" onClick={openSetup}>{net ? 'Leave' : 'New battle'}</button>
          </div>
        </aside>
      </main>

      <p className="sr-only" role="status">
        {said}. {result ? `${result.title} ${result.detail}` : `${colorName[turn]} to move`}
        {match.clock && running ? `, ${formatTime(left).split(':')[0]} minutes` : ''}
      </p>

      {paused && !sheet && (
        <Modal title="Battle paused" onClose={() => setMatch((m) => setPaused(m, false, Date.now()))}>
          <div className="actions">
            <button type="button" onClick={openSetup}>New battle</button>
            <button type="button" className="primary" onClick={() => setMatch((m) => setPaused(m, false, Date.now()))}>Continue</button>
          </div>
        </Modal>
      )}
      {match.drawOffer && playing && match.drawOffer !== net?.you && (
        <Modal
          title={`${names[other(match.drawOffer)]}, do you accept a draw?`}
          className={settings.tabletop && other(match.drawOffer) !== bottom ? 'turned' : ''}
          onClose={() => answerDrawWith(false)}
        >
          <div className="actions">
            <button type="button" onClick={() => answerDrawWith(false)}>Decline</button>
            <button type="button" className="primary" onClick={() => answerDrawWith(true)}>Accept</button>
          </div>
        </Modal>
      )}
      {promotion && (
        <PromotionDialog
          color={turn}
          army={army[turn]}
          turned={settings.tabletop && turn !== bottom}
          onChoose={(piece) => play({ from: promotion.from, to: promotion.to, promotion: piece }, promotion.dropped)}
          onCancel={() => {
            setPromotion(null);
            setSelected(null);
          }}
        />
      )}
      {showResult && result && !sheet && (
        <ResultCard
          title={result.title}
          detail={result.detail}
          facts={recap(events, timeline.pieces)}
          honoured={match.result!.winner ? [settings.players[match.result!.winner]] : [settings.players.w, settings.players.b]}
          score={
            score && {
              text: `${w} ${(score[w] ?? 0) / 2} - ${(score[b] ?? 0) / 2} ${b}`,
              onReset: () => {
                resetScore(w, b);
                rerender((n) => n + 1);
              },
            }
          }
          pgn={pgn()}
          onRematch={rematch}
          rematchLabel={rematchLabel}
          newLabel={net ? 'Leave' : 'New battle'}
          onNew={openSetup}
          onClose={() => setShowResult(false)}
        />
      )}
      {sheet === 'online' && (
        <OnlineSheet
          settings={g.settings}
          onSave={(player, timeControl) =>
            g.remember({ ...g.settings, timeControl, players: { ...g.settings.players, w: player } })
          }
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'invite' && net && !opponent && <InviteCard code={net.code} onClose={() => setSheet(null)} />}
      {sheet === 'setup' && <SetupSheet settings={settings} onStart={(s) => start(s, false)} onClose={() => setSheet(null)} />}
      {sheet === 'settings' && <SettingsSheet settings={settings} level={level} onChange={changeSettings} onClose={() => setSheet(null)} />}
      {sheet === 'history' && (
        <Modal title="The battle so far" onClose={() => setSheet(null)}>
          {history}
          <div className="actions">
            <button type="button" className="primary" onClick={() => setSheet(null)}>Close</button>
          </div>
        </Modal>
      )}
    </>
  );
}
