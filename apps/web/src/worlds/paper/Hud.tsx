/** The interface is stationery: a torn strip above, an index card below, page tabs, stickers, a stamp. */
import type { Color, PieceSymbol, PromotionPiece } from '@chess/core';
import { useEffect, useRef, useState } from 'react';
import { ActionButton } from '../../ui/ActionButton';
import { formatTime } from '../../ui/format';
import type { HudAction, HudProps, HudSide, PromotionProps } from '../types';
import { portrait } from './cast';
import { Ink } from './ink';
import '@fontsource/patrick-hand/latin-400.css';
import '@fontsource/sorts-mill-goudy/latin-400.css';
import '@fontsource/sorts-mill-goudy/latin-400-italic.css';
import './paper.css';

/** A printed figure on a small canvas, cut out with a white margin, as on the stage. */
function Doll({ color, type, who = 0, width, height, mood }: { color: Color; type: PieceSymbol; who?: number; width: number; height: number; mood?: 'calm' | 'fright' }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const dpr = Math.min(3, Math.max(2, devicePixelRatio || 1));
    c.width = width * dpr;
    c.height = height * dpr;
    const art = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height });
    const a = art.getContext('2d')!;
    const tall: Record<PieceSymbol, number> = { p: 108, n: 136, b: 158, r: 116, q: 154, k: 156 };
    const s = Math.min(c.height / (tall[type] + 6), c.width / 104);
    a.setTransform(s, 0, 0, s, c.width / 2 - (type === 'n' ? 4 * s : 0), c.height - 6 * s);
    portrait(new Ink(a), color, type, who, mood);
    const g = c.getContext('2d')!;
    const edge = Math.max(1.4, 2.4 * s);
    for (let i = 0; i < 12; i++) g.drawImage(art, Math.cos(i * 0.524) * edge, Math.sin(i * 0.524) * edge);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#fffdf6';
    g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'source-over';
    g.drawImage(art, 0, 0);
  }, [color, type, who, width, height, mood]);
  return <canvas ref={ref} style={{ width, height }} aria-hidden="true" />;
}

const file = (id: string) => 'abcdefgh'.indexOf(id[2] ?? 'a') % 4;
const NAMES: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

function Side({ side, place }: { side: HudSide; place: 'top' | 'bottom' }) {
  const { color, name, time, active, check, taken, status, face } = side;
  const other = color === 'w' ? 'b' : 'w';
  const late = time !== null && time < 20_000;
  const counts = taken.map((t) => NAMES[t.type]).join(', ');
  return (
    <section className={`paper-side is-${place}`} data-color={color} data-active={active || undefined} aria-label={`${name}${active ? ', to move' : ''}${check ? ', in check' : ''}`}>
      <span className="paper-ribbon" aria-hidden="true" />
      {face ? <span className="paper-photo">{face}</span> : <span className="paper-photo is-seal" aria-hidden="true"><Doll color={color} type="k" width={34} height={42} mood={check ? 'fright' : 'calm'} /></span>}
      <div className="paper-who">
        <strong title={name}>{name}</strong>
        {status ? <small>{status}</small> : null}
        <span className="paper-taken" role="img" aria-label={taken.length ? `Has taken: ${counts}` : 'Has taken nothing'} style={{ '--n': taken.length } as React.CSSProperties}>
          {taken.map((t) => <Doll key={t.id} color={other} type={t.type} who={file(t.id)} width={20} height={26} />)}
          {side.lead > 0 && <b className="lead">+{side.lead}</b>}
        </span>
      </div>
      {check ? <b className="paper-check">Check</b> : null}
      {time !== null ? <time className="paper-clock" data-late={late || undefined}>{formatTime(time)}</time> : null}
    </section>
  );
}

const ICONS: Record<string, string> = {
  'sound-on': 'M5 12h4l6-5v14l-6-5H5zM18 10q3 4 0 8M21 7q5 7 0 14',
  'sound-off': 'M5 12h4l6-5v14l-6-5H5zM19 11l6 6M25 11l-6 6',
  'plain-off': 'M6 6h16v16H6zM14 6v16M6 14h16M6 6h8v8H6zM14 14h8v8h-8z',
  'plain-on': 'M5 22V12l5-4 4 4 4-4 5 4v10zM12 22v-5h4v5M10 8V5M18 8V5',
  flip: 'M8 23V6M8 6l-4 4M8 6l4 4M20 5v17M20 22l-4-4M20 22l4-4',
  settings: 'M9 6v16M9 6a2.6 2.6 0 1 0 .1 0M19 22V6M19 22a2.6 2.6 0 1 0-.1 0M14 5v18',
  signs: 'M9 22v-7l-3-4 2-1 3 3V6h2v6-8h2v8-7h2v8-5h2v9l-2 5z',
};
const Icon = ({ id }: { id: string }) => <svg viewBox="0 0 28 28" aria-hidden="true"><path d={ICONS[id] ?? ICONS.settings} /></svg>;
const Sticker = ({ tool }: { tool: HudAction }) => <ActionButton action={tool} className="paper-sticker"><Icon id={tool.id} /></ActionButton>;

const SIGN: Record<string, React.ReactNode> = {
  greet: <path d="M14 34C10 26 8 18 12 17l3 6-3-14q3-2 4 1l3 10-1-12q3-2 4 0l1 12 2-10q3-1 4 1l-2 13 4-4q3 0 2 3l-6 11z M33 6q4 3 4 7M37 3q6 4 6 11" />,
  salute: <path d="M24 5a6 6 0 1 1-.1 0M10 36q0-16 14-15M38 36q0-10-6-13M30 9L14 14l8 6" />,
  laugh: <path d="M24 5a16 16 0 1 1-.1 0M14 17q3-4 6 0M28 17q3-4 6 0M14 23h20q-2 10-10 10t-10-10z" />,
  gasp: <path d="M24 5a16 16 0 1 1-.1 0M17 14v5M31 14v5M24 24a4 5 0 1 1-.1 0" />,
};

export function PaperHud({ top, bottom, line, actions, tools, gestures, onHistory, notice, walk }: HudProps) {
  const [signs, setSigns] = useState(false);
  // She pauses often; the last thing she said stays on the card, paler, until she speaks again.
  const said = useRef(line);
  if (line.text) said.current = line;
  const now = line.text ? line : said.current;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!signs) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setSigns(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setSigns(false);
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', key);
    };
  }, [signs]);
  return (
    <div className="paper-hud">
      <header className="paper-top">
        <Side side={top} place="top" />
        <div className="paper-tools">{tools.map((t) => <Sticker key={t.id} tool={t} />)}</div>
      </header>
      <footer className="paper-card">
        <button type="button" className="paper-line" onClick={onHistory} title="The story so far">
          <span key={now.key} role="status" className={line.text ? '' : 'is-past'}>{now.text || <i>The story so far</i>}</span>
        </button>
        <Side side={bottom} place="bottom" />
        {walk}
      </footer>
      <nav className="paper-tabs" aria-label="Game">
        {gestures?.length ? (
          <div className="paper-signs" ref={box}>
            <button type="button" className="action" aria-expanded={signs} onClick={() => setSigns(!signs)}>Signs</button>
            {signs ? (
              <div className="paper-fan" role="group" aria-label="Silent signs">
                {gestures.map((g) => (
                  <button key={g.id} type="button" onClick={() => { g.run(); setSigns(false); }}><svg viewBox="0 0 48 40" aria-hidden="true">{SIGN[g.id]}</svg><small>{g.label}</small></button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        {actions.map((a) => <ActionButton key={a.id} action={a} />)}
      </nav>
      {notice ? <div className="paper-notice" role="status">{notice}</div> : null}
      {/* What the board must stay clear of; measured by the app. */}
      <i className="paper-edge is-top" data-edge="top" /><i className="paper-edge is-bottom" data-edge="bottom" />
      <i className="paper-edge is-left" data-edge="left" /><i className="paper-edge is-right" data-edge="right" />
    </div>
  );
}

const CHOICES: [PromotionPiece, string, string][] = [['q', 'Queen', 'full skirt'], ['n', 'Knight', 'with rockers'], ['r', 'Rook', 'a whole house'], ['b', 'Bishop', 'and his staff']];
/** Four folded notes from the same pocket. The pawn is all of them, until one is opened. */
export function PaperPromotion({ color, onChoose, onCancel }: PromotionProps) {
  const first = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
      if (e.key !== 'Tab') return;
      const all = [...root.current!.querySelectorAll('button')];
      const end = e.shiftKey ? all[0] : all.at(-1);
      if (document.activeElement !== end) return;
      e.preventDefault();
      (e.shiftKey ? all.at(-1)! : all[0]!).focus();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onCancel]);
  return (
    <div className="paper-promotion" onPointerDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div ref={root} role="dialog" aria-modal="true" aria-labelledby="paper-unfold" className="paper-pocket">
        <h2 id="paper-unfold">Unfold into</h2>
        <div className="paper-notes" data-color={color}>
          {CHOICES.map(([type, name, note], i) => (
            <button key={type} type="button" ref={i ? undefined : first} onClick={() => onChoose(type)}>
              <span className="paper-flap" aria-hidden="true" />
              <Doll color={color} type={type} width={74} height={104} />
              <b>{name}</b>{' '}
              <small>{note}</small>
            </button>
          ))}
        </div>
        <button type="button" className="paper-later" onClick={onCancel}>Not this move</button>
      </div>
    </div>
  );
}
