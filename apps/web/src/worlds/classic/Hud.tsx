/** What a player at a tournament has at hand: names, clocks, the score of the game, and a few words to say. */
import type { Color, PieceSymbol, PromotionPiece } from '@chess/core';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ActionButton } from '../../ui/ActionButton';
import { formatTime } from '../../ui/format';
import { useWide } from '../../ui/useWide';
import type { HudAction, HudProps, HudSide, PromotionProps } from '../types';
import { drawPiece } from './set';
import { WORD } from './words';
import './classic.css';

const ICON: Record<string, ReactNode> = {
  'sound-on': <path d="M4 9.500h3.500L12 5.500v13L7.500 14.500H4zM15 9.500c1.300 1.500 1.300 3.500 0 5M17.500 7c2.700 3 2.700 7 0 10" />,
  'sound-off': <path d="M4 9.500h3.500L12 5.500v13L7.500 14.500H4zM15.500 9.500l5 5M20.500 9.500l-5 5" />,
  'plain-off': <path d="M4.500 4.500h15v15h-15zM4.500 12h15M12 4.500v15" />,
  'plain-on': <path d="M4.500 4.500h15v15h-15zM8 16.500h8M9.500 16.500l1-5h3l1 5M12 11.500a2 2 0 1 0 .01 0" />,
  settings: <path d="M4 7.500h9M17 7.500h3M15 5.500v4M4 16.500h3M11 16.500h9M9 14.500v4" />,
  flip: <path d="M7 20V5M7 5L3.500 8.500M7 5l3.500 3.500M17 4v15M17 19l-3.500-3.500M17 19l3.500-3.500" />,
  signs: <path d="M5 5.500h14v10h-8l-4 3.500v-3.500H5z" />,
  focus: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />,
};
const SHORT: Record<string, string> = { 'plain-off': 'Plain', 'plain-on': 'Wood', settings: 'Settings', flip: 'Turn', focus: 'Full' };
const Icon = ({ id }: { id: string }) => <svg viewBox="0 0 24 24" className="cl-icon" aria-hidden="true">{ICON[id] ?? ICON.settings}</svg>;

/** One piece of the set as a small picture. */
function Piece({ type, color }: { type: PieceSymbol; color: Color }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!, size = (c.width = c.height = Math.max(1, Math.round(c.clientWidth * (devicePixelRatio || 1))));
    g.scale(size / 100, size / 100);
    drawPiece(g, type, color);
  }, [type, color]);
  return <canvas ref={ref} className="cl-piece" aria-hidden="true" />;
}

function Player({ side }: { side: HudSide }) {
  const taken = [...side.taken].sort((a, b) => 'qrbnp'.indexOf(a.type) - 'qrbnp'.indexOf(b.type));
  const kinds = [...new Set(taken.map((t) => t.type))];
  const said = kinds.map((t) => { const n = taken.filter((o) => o.type === t).length; return `${n} ${WORD[t]}${n > 1 ? 's' : ''}`; }).join(', ');
  return (
    <section className={`cl-player ${side.active ? 'active' : ''}`} aria-label={side.name}>
      {side.face ? <div className="cl-face">{side.face}</div> : <i className={`cl-dot ${side.color}`} aria-hidden="true" />}
      <div className="cl-who">
        <p className="cl-name"><span>{side.name}</span>{side.check && <b>Check</b>}</p>
        {side.status ? <p className="cl-status">{side.status}</p> : (taken.length > 0 || side.lead > 0) && (
          <p className="cl-taken" role="img" aria-label={`Has taken ${said}`}>
            {kinds.map((t) => <span key={t}>{taken.filter((o) => o.type === t).map((o) => <Piece key={o.id} type={t} color={o.id[0] as 'w' | 'b'} />)}</span>)}{side.lead > 0 && <b className="lead">+{side.lead}</b>}
          </p>
        )}
      </div>
      {side.time !== null && <p className={`cl-clock ${side.time < 20_000 ? 'low' : ''}`} role="timer">{formatTime(side.time)}</p>}
    </section>
  );
}

/** The score sheet: two columns beside the board, one line below it. */
function Score({ moves, view, onView, wide }: Pick<HudProps, 'moves' | 'view' | 'onView'> & { wide: boolean }) {
  const box = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const b = box.current!, now = b.querySelector<HTMLElement>('[aria-current]');
    if (!now) { b.scrollTo(0, 0); return; }
    const o = b.getBoundingClientRect(), n = now.getBoundingClientRect();
    b.scrollBy(wide ? 0 : n.left - o.left - (o.width - n.width) / 2, wide ? n.top - o.top - (o.height - n.height) / 2 : 0);
  }, [view, moves.length, wide]);
  const move = (ply: number) => moves[ply - 1] && (
    <button type="button" key={ply} aria-current={ply === view ? 'step' : undefined} onClick={() => onView(ply)}
      aria-label={`Move ${Math.ceil(ply / 2)}, ${ply % 2 ? 'White' : 'Black'}: ${moves[ply - 1]}`}>{moves[ply - 1]}</button>
  );
  return (
    <ol className="cl-score" ref={box} aria-label="Moves">
      {!moves.length && <li className="cl-none">No moves yet</li>}
      {Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => <li key={i}><span>{i + 1}.</span>{move(i * 2 + 1)}{move(i * 2 + 2)}</li>)}
    </ol>
  );
}

export function Hud({ top, bottom, actions, tools, gestures, notice, moves, view, onView, walk }: HudProps) {
  const wide = useWide();
  const [signs, setSigns] = useState(false);
  const tool = (a: HudAction) => <ActionButton key={a.id} action={a} className="cl-tool"><Icon id={a.id} /><span>{SHORT[a.id] ?? a.label}</span></ActionButton>;
  const small = (
    <div className="cl-tools">
      {gestures && <button type="button" className="action cl-tool" aria-expanded={signs} aria-label="Make a sign" onClick={() => setSigns(!signs)}><Icon id="signs" /><span>Signs</span></button>}
      {tools.map(tool)}
    </div>
  );
  const middle = notice ? <div className="cl-notice">{notice}</div>
    : gestures && signs ? <div className="cl-signs" role="group" aria-label="Signs">{gestures.map((s) => <button key={s.id} type="button" className="action" onClick={() => { s.run(); setSigns(false); }}>{s.label}</button>)}</div>
      : <Score {...{ moves, view, onView, wide }} />;
  const words = <div className="cl-actions" style={{ '--n': actions.length } as CSSProperties}>{actions.map((a) => <ActionButton key={a.id} action={a} />)}</div>;
  if (wide) return (
    <div className="cl wide">
      <aside className="cl-panel" data-edge="right"><Player side={top} />{middle}<Player side={bottom} />{walk}{words}{small}</aside>
    </div>
  );
  return (
    <div className="cl tall">
      <div className="cl-top" data-edge="top"><Player side={top} /></div>
      <div className="cl-bottom" data-edge="bottom"><Player side={bottom} />{walk}<div className="cl-line">{middle}{small}</div>{words}</div>
    </div>
  );
}

const CHOICE: PromotionPiece[] = ['q', 'r', 'b', 'n'];
export function Promotion({ color, onChoose, onCancel }: PromotionProps) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = box.current!;
    if (!d.open) d.showModal();
    d.querySelector('button')?.focus();
  }, []);
  const key = (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...box.current!.querySelectorAll('button')];
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length]!.focus();
  };
  return (
    <dialog ref={box} className="cl-choice" aria-labelledby="cl-choice" onKeyDown={key}
      onCancel={(e) => { e.preventDefault(); onCancel(); }} onPointerDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div>
        <h2 id="cl-choice">Promote to</h2>
        <div className="cl-four">
          {CHOICE.map((t) => (
            <button key={t} type="button" onClick={() => onChoose(t)}>
              <i><Piece type={t} color={color} /></i>{WORD[t][0]!.toUpperCase() + WORD[t].slice(1)}
            </button>
          ))}
        </div>
        <button type="button" className="action" onClick={onCancel}>Cancel</button>
      </div>
    </dialog>
  );
}
