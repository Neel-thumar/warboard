/** The departure board beside the map: flaps, a loudspeaker, and tickets to press. */
import type { PieceSymbol, PromotionPiece } from '@chess/core';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { ActionButton } from '../../ui/ActionButton';
import { formatTime } from '../../ui/format';
import { useWide } from '../../ui/useWide';
import { Choice, Score, Taken, type DrawPiece } from '../kit/hud';
import { rng } from '../kit/timeline';
import type { HudAction, HudProps, HudSide, PromotionProps } from '../types';
import { drawPiece } from './pieces';

const draw: DrawPiece = (g, type, color) => drawPiece(g, type, color);
const KIND: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

const ICON: Record<string, ReactNode> = {
  'sound-on': <path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4zM15.5 9c1.400 1.700 1.400 4.300 0 6M18.300 6.5c2.700 3.200 2.700 7.800 0 11" />,
  'sound-off': <path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4zM15.5 9.5l5 5M20.5 9.5l-5 5" />,
  'plain-off': <path d="M4.5 4.5h15v15h-15zM4.5 12h15M12 4.5v15" />,
  'plain-on': <path d="M5 18V9.5C5 6 8 4.5 12 4.5s7 1.5 7 5V18M5 12.5h14M8 21l2-3h4l2 3M8.5 15.5h.01M15.5 15.5h.01" />,
  flip: <path d="M4.5 10a8 8 0 0 1 14-2.5M19.5 3.5v4.5H15M19.5 14a8 8 0 0 1-14 2.5M4.5 20.5V16H9" />,
  settings: <path d="M4 7.5h9M17 7.5h3M15 5.5v4M4 16.5h3M11 16.5h9M9 14.5v4" />,
  signs: <path d="M6 21V4M6 4.5l12 2v7l-12-1.5" />,
};
const SHORT: Record<string, string> = { 'plain-off': 'Plain', 'plain-on': 'Map', 'sound-on': 'Mute', 'sound-off': 'Sound', flip: 'Turn', settings: 'Settings', signs: 'Signs' };
const Icon = ({ id }: { id: string }) => <svg viewBox="0 0 24 24" className="rl-icon" aria-hidden="true">{ICON[id] ?? ICON.settings}</svg>;

const LETTERS = 'abcdefghKQRBN12345678x-';
/** Little flaps. A letter that changes runs through a few others first, one flap after the next. */
function Flaps({ text, n, turn = true, className = '' }: { text: string; n: number; turn?: boolean; className?: string }) {
  const r = rng(text);
  return (
    <span className={`rl-flaps ${className}`} aria-hidden="true">
      {Array.from({ length: Math.max(n, text.length) }, (_, i) => {
        const c = text[i] ?? ' ';
        return (
          <i key={i} className={c === ':' || c === '.' ? 'thin' : ''}>
            {turn ? <b key={c} style={{ '--i': i } as CSSProperties}>{[c, ...Array.from({ length: 4 }, () => LETTERS[Math.floor(r() * LETTERS.length)]!)].map((l, k) => <span key={k}>{l}</span>)}</b> : <b className="set"><span>{c}</span></b>}
          </i>
        );
      })}
    </span>
  );
}

function Player({ side }: { side: HudSide }) {
  const low = side.time !== null && side.time < 20_000;
  return (
    <section className={`rl-player ${side.color} ${side.active ? 'active' : ''}`} aria-label={side.name}>
      {side.face ? <div className="rl-face">{side.face}</div> : <i className="rl-line" aria-hidden="true" />}
      <div className="rl-who">
        <p className="rl-name"><span>{side.name}</span>{side.check && <b>Check</b>}</p>
        {side.status ? <p className="rl-status">{side.status}</p> : <Taken side={side} draw={draw} words={KIND} />}
      </div>
      {side.time !== null && <p className={`rl-clock ${low ? 'low' : ''}`} role="timer" aria-label={formatTime(side.time)}><Flaps text={formatTime(side.time)} n={0} turn={false} /></p>}
    </section>
  );
}

export function Hud({ top, bottom, line, actions, tools, gestures, notice, moves, view, onView, onHistory, walk }: HudProps) {
  const wide = useWide();
  const [signs, setSigns] = useState(false);
  const tool = (a: HudAction) => <ActionButton key={a.id} action={a} className="rl-tool"><Icon id={a.id} /><span>{SHORT[a.id] ?? a.label}</span></ActionButton>;
  const small = (
    <div className="rl-tools" role="group" aria-label="Tools">
      {gestures && <button type="button" className="action rl-tool" aria-expanded={signs} aria-label="Make a sign" onClick={() => setSigns(!signs)}><Icon id="signs" /><span>Signs</span></button>}
      {tools.map(tool)}
    </div>
  );
  const said = (
    <button type="button" className="rl-said" onClick={onHistory} aria-label={line.text ? `${line.text} The story so far` : 'The story so far'}>
      <svg viewBox="0 0 24 24" className="rl-icon" aria-hidden="true"><path d="M4 10v4h3l8 4.5v-13L7 10zM18 9.5c1.200 1.5 1.200 3.5 0 5M7.5 14.5l1 5h2.5l-1-4" /></svg>
      <span key={line.key}>{line.text || (actions.some((a) => a.id === 'ending' || a.id === 'review') ? 'That was the last train. Good night.' : 'No announcements.')}</span>
    </button>
  );
  const middle = notice ? <div className="rl-notice" role="status">{notice}</div>
    : gestures && signs ? <div className="rl-signs" role="group" aria-label="Signs">{gestures.map((s) => <button key={s.id} type="button" className="action rl-ticket" onClick={() => { s.run(); setSigns(false); }}>{s.label}</button>)}</div> : null;
  const words = <div className="rl-actions" style={{ '--n': actions.length } as CSSProperties}>{actions.map((a) => <ActionButton key={a.id} action={a} className="rl-ticket" />)}</div>;
  const now = view ? moves[view - 1]! : '';
  if (wide) return (
    <div className="rl wide">
      <aside className="rl-panel" data-edge="right">
        <Player side={top} />
        <div className="rl-board">
          <p className="rl-head"><span>{view ? `Move ${Math.ceil(view / 2)}, ${view % 2 ? 'White' : 'Night'} Line` : 'Departures'}</span><Flaps text={now} n={7} className="big" /></p>
          {middle ?? <Score {...{ moves, view, onView }} sideways={false} empty="The first train is waiting." />}
        </div>
        {said}
        <Player side={bottom} />
        {walk}{words}{small}
      </aside>
    </div>
  );
  return (
    <div className="rl tall">
      <div className="rl-top" data-edge="top"><Player side={top} /></div>
      <div className="rl-bottom" data-edge="bottom">
        <Player side={bottom} />
        {walk}
        <div className="rl-row">{middle ?? <><Flaps text={now} n={0} className="now" />{said}</>}</div>
        {words}{small}
      </div>
    </div>
  );
}

const NAMES: Record<PromotionPiece, string> = { q: 'Express', r: 'Tower', b: 'Signal', n: 'Iron horse' };
const NOTES: Record<PromotionPiece, string> = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
export const Promotion = (props: PromotionProps) => (
  <Choice {...props} className="rl-choice" title="Your ticket is good for an upgrade" later="Not yet" draw={draw} names={NAMES} notes={NOTES} />
);
