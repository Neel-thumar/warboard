/** The master's cabinet: drawers with paper labels, a slate for the storyteller, and one candle for whoever is to move. */
import type { PieceSymbol } from '@chess/core';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { ActionButton } from '../../ui/ActionButton';
import { formatTime } from '../../ui/format';
import { useWide } from '../../ui/useWide';
import { Choice, Score, Taken, type DrawPiece } from '../kit/hud';
import type { HudAction, HudProps, HudSide, PromotionProps } from '../types';
import { drawPiece } from './pieces';
import { WORD } from './voice';
import './magic.css';

const ICON: Record<string, ReactNode> = {
  'sound-on': <path d="M6 16.500c0-6 1.500-9.500 6-9.500s6 3.500 6 9.500zM4.500 16.500h15M10.500 19.500q1.500 1 3 0M12 7V5M20 7.500q1.500 2 1 4.500M4 7.500q-1.500 2-1 4.500" />,
  'sound-off': <path d="M6 16.500c0-6 1.500-9.500 6-9.500s6 3.500 6 9.500zM4.500 16.500h15M10.500 19.500q1.500 1 3 0M12 7V5M4 5l16 15" />,
  'plain-off': <path d="M4.500 4.500h15v15h-15zM4.500 9.500h15M4.500 14.500h15M9.500 4.500v15M14.500 4.500v15" />,
  'plain-on': <path d="M6.500 19.500L15 8M15 4v5M12.500 6.500h5M19 11v3M17.500 12.500h3M8.500 4.500v3M7 6h3" />,
  flip: <path d="M7 4.500v14M4 15.500l3 3.500 3-3.500M17 19.500v-14M14 8.500L17 5l3 3.500" />,
  settings: <path d="M10 4.500h4M11 4.500v5L5.500 18q-.8 1.500 1 1.500h11q1.800 0 1-1.500L13 9.500v-5M8.500 14.500h7" />,
  signs: <path d="M4.500 5.500h15v10h-8l-4 3.500v-3.500h-3zM12 7.500l1 2 2.200.2-1.600 1.500.5 2.200-2.100-1.100-2.100 1.100.5-2.200-1.600-1.500 2.200-.2z" />,
  story: <path d="M12 7Q8 4.500 3.500 6v12Q8 16.500 12 19q4-2.500 8.500-1V6Q16 4.500 12 7zM12 7v12" />,
};
const SHORT: Record<string, string> = { 'sound-on': 'Sound', 'sound-off': 'Sound', 'plain-off': 'Plain', 'plain-on': 'Magic', flip: 'Turn', settings: 'Settings', signs: 'Signs', story: 'Story' };
const Icon = ({ id }: { id: string }) => <svg viewBox="0 0 24 24" className="mg-icon" aria-hidden="true">{ICON[id] ?? ICON.settings}</svg>;
const draw: DrawPiece = (g, type, color) => drawPiece(g, type, color);

function Side({ side }: { side: HudSide }) {
  return (
    <section className={`mg-side ${side.active ? 'active' : ''}`} aria-label={side.name}>
      {side.face ? <div className="mg-face">{side.face}</div> : null}
      <svg viewBox="0 0 16 34" className="mg-candle" aria-hidden="true"><path className="mg-flame" d="M8 1C11 6 12 9 8 13C4 9 5 6 8 1Z" /><path className="mg-wax" d="M4.500 15Q8 13.500 11.500 15V30H4.500Z" /><path className="mg-tray" d="M1 29.500H15Q14 33 11.500 33H4.500Q2 33 1 29.500Z" /></svg>
      <div className="mg-who">
        <p className="mg-name"><i className={side.color} aria-hidden="true" /><span>{side.name}</span>{side.check && <b>Check</b>}</p>
        {side.status ? <p className="mg-status">{side.status}</p> : <Taken side={side} draw={draw} words={WORD as Record<PieceSymbol, string>} />}
      </div>
      {side.time !== null && <p className={`mg-clock ${side.time < 20_000 ? 'low' : ''}`} role="timer">{formatTime(side.time)}</p>}
    </section>
  );
}

export function Hud({ top, bottom, line, actions, tools, gestures, notice, moves, view, onView, onHistory, walk }: HudProps) {
  const wide = useWide();
  const [signs, setSigns] = useState(false);
  const plain = (id: string, label: string, run: () => void, extra = {}) => <button type="button" key={id} className={`mg-tool mg-${id}`} aria-label={label} onClick={run} {...extra}><Icon id={id} /><span>{SHORT[id]}</span></button>;
  const small = (
    <div className="mg-tools">
      {!wide && plain('story', 'The story so far', onHistory)}
      {gestures && plain('signs', 'Make a sign', () => setSigns(!signs), { 'aria-expanded': signs })}
      {tools.map((a: HudAction) => <ActionButton key={a.id} action={a} className="mg-tool"><Icon id={a.id} /><span>{SHORT[a.id] ?? a.label}</span></ActionButton>)}
    </div>
  );
  const said = notice ? <div className="mg-notice" role="status">{notice}</div>
    : gestures && signs ? <div className="mg-signs" role="group" aria-label="Signs">{gestures.map((s) => <button key={s.id} type="button" onClick={() => { s.run(); setSigns(false); }}>{s.label}</button>)}</div>
      : <button type="button" className="mg-line" onClick={onHistory} aria-label={line.text ? undefined : 'The story so far'}><span key={line.key} className={line.text ? '' : 'none'}>{line.text || (wide ? 'Nothing to report.' : 'The story so far')}</span></button>;
  const drawers = <div className="mg-actions" style={{ '--n': actions.length } as CSSProperties}>{actions.map((a) => <ActionButton key={a.id} action={a} className="mg-drawer"><span>{a.label}</span></ActionButton>)}</div>;
  if (wide) return (
    <div className="mg wide">
      <aside className="mg-cabinet" data-edge="right">
        <Side side={top} />
        <div className="mg-slate">{said}<Score moves={moves} view={view} onView={onView} sideways={false} empty="Nobody has moved yet" /></div>
        <Side side={bottom} />{walk}{drawers}{small}
      </aside>
    </div>
  );
  return (
    <div className="mg tall">
      <div className="mg-top" data-edge="top"><Side side={top} /></div>
      <div className={`mg-bottom ${notice || (gestures && signs) ? 'urgent' : ''}`} data-edge="bottom"><Side side={bottom} />{walk}<div className="mg-slate">{said}</div>{drawers}{small}</div>
    </div>
  );
}

export function Promotion(p: PromotionProps) {
  return (
    <Choice {...p} className="mg-choice" title="Who is under the hat?" later="Not yet" draw={draw}
      names={{ q: 'Witch', r: 'Tower', b: 'Mage', n: 'Horse' }} notes={{ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }} />
  );
}
