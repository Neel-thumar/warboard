/** The interface hangs in the same kitchen: jar labels on a shelf edge, a tea towel, an egg timer, and a menu. */
import type { PieceSymbol, PromotionPiece } from '@chess/core';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ActionButton } from '../../ui/ActionButton';
import { formatTime } from '../../ui/format';
import type { HudAction, HudProps, HudSide, PromotionProps } from '../types';
import { WORD } from './story';
import './breakfast.css';

/** The crockery as printed on a label, 24 units high: filled body, then the lines drawn over it. */
const PRINT: Record<PieceSymbol, [body: string, lines: string]> = {
  p: ['M12 2.500c3.300 0 5.600 4.300 5.600 8 0 1.100-.2 2-.6 2.800H7c-.4-.8-.6-1.700-.6-2.800 0-3.700 2.300-8 5.600-8zM6 13.300h12c-.3 3-2 4.700-4.500 5.200v1.300c2 .3 3 .9 3 1.700h-9c0-.8 1-1.400 3-1.700v-1.300C8 18 6.300 16.300 6 13.300z', 'M6 13.300h12'],
  n: ['M10.300 5.600 10.800 2.500l2.300 2.100c4.200.9 6.300 4.600 6.300 9.200 0 1.700-.2 3.200-.6 4.900H8.600c-.2-3 1.300-4.700 3.600-6.900-1.300.6-2.700.9-3.900 1-.6 1.300-1.700 2.200-3 1.800-1.400-.4-1.800-1.900-1-3.100l3.200-4.300c.6-.8 1.600-1.300 2.800-1.600zM7 19.500h12.700v2H7z', 'M14.600 6.800c2 1.500 2.700 4.200 2.400 7.700M9.900 8.100l.1.1'],
  b: ['M12 2.300c.7 0 1 .5 1 1.100 2.300.5 3.700 2.300 3.700 4.600 0 1.300-.4 2.300-1.200 3.200l1.700 8.200c.8.400 1.200 1 1.200 2.100H5.600c0-1.100.4-1.700 1.200-2.100l1.700-8.200C7.700 10.300 7.300 9.300 7.300 8c0-2.300 1.400-4.100 3.700-4.600 0-.6.300-1.100 1-1.100z', 'M8.300 11.300h7.400M10 8.800l4-2.600'],
  r: ['M6 8V4.200c0-1.300 5-1.300 5 0V8h2V4.200c0-1.300 5-1.300 5 0V8c1.700.2 2.500 1.200 2.500 2.800v8.700H22v2H2v-2h1.500v-8.700C3.500 9.200 4.300 8.200 6 8z', 'M4 8.200h16M7 13h10M7 15.500h10'],
  q: ['M12 1.800l1 1.700 1.800-.8-.4 2.400c2.500.5 3.700 1.700 4 3.600l1-.200 2.300-2.700 1 .9-2.900 6.300c-.3 2.700-1.300 4.700-3.100 6.300v2.200H7.300v-2.200c-1.500-1.300-2.400-2.900-2.900-4.900-4-.5-4-7.300.8-6.900.6-1.400 1.900-2.100 3.900-2.400l-.4-2.400 1.800.8z', 'M5.500 8.700h12.800M4.300 12.300c-1.700-.4-1.700-3.400.4-3.300'],
  k: ['M11.200 3.300H7.500v-1.300h9v1.300h-3.700v1.400c2.300.3 3.700 1.700 3.700 3.600 0 1.200-.5 2.200-1.500 2.900 1.500.7 1.700 1.800 1 3 .5 1.700 1.500 3.200 2 5.300H6c.5-2.100 1.500-3.600 2-5.300-.7-1.200-.5-2.300 1-3-1-.7-1.500-1.700-1.500-2.900 0-1.900 1.400-3.300 3.700-3.600zM5.300 19.500h13.400v2H5.300z', 'M8.700 11.200h6.600M8 14.200h8'],
};
export function Print({ type, side, className = '' }: { type: PieceSymbol; side: 'w' | 'b'; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`bk-print ${side} ${className}`} aria-hidden="true">
      <path className="body" d={PRINT[type][0]} /><path className="lines" d={PRINT[type][1]} />
    </svg>
  );
}
const TOOL: Record<string, ReactNode> = {
  // A bell on its spring, ringing or not; the board; the kitchen window; a drawer knob with its marks.
  'sound-on': <path d="M7 16.500c0-7 1.500-10.500 5-10.500s5 3.500 5 10.500zM5 16.500h14M12 6V4M10.500 19h3M3.500 8.500 5 10M20.500 8.500 19 10" />,
  'sound-off': <path d="M7 16.500c0-7 1.500-10.500 5-10.500s5 3.500 5 10.500zM5 16.500h14M12 6V4M10.500 19h3M4 4l16 16" />,
  'plain-off': <path d="M4.500 4.500h15v15h-15zM4.500 9.500h15M4.500 14.500h15M9.500 4.500v15M14.500 4.500v15" />,
  'plain-on': <path d="M5 4h14v14H5zM12 4v14M5 11h14M3 20.500h18" />,
  flip: <path d="M7 20V5M7 5L3.500 8.500M7 5l3.500 3.500M17 4v15M17 19l-3.500-3.500M17 19l3.500-3.500" />,
  settings: <path d="M12 7.500a4.500 4.500 0 1 0 .01 0M12 7.500v3.500M12 2.500v2M5.300 5.300l1.400 1.400M2.500 12h2M19.500 12h2M17.300 6.700l1.400-1.400" />,
};
const SIGN: Record<string, ReactNode> = {
  // What a pepper mill can do: bow, stand to attention, rattle, start.
  greet: <path d="M6 20.500h7M8 20.500c0-4 .5-6 3-9M12.500 20.500c0-3 .5-4.500 2.500-7M13 9.800a3 3 0 1 0 .01 0M17.500 8.500l3-2" />,
  salute: <path d="M8 20.500h8M9 20.500l1-8h4l1 8M12 6.500a3 3 0 1 0 .01 0M8.500 3.500h7M12 3.500v3" />,
  laugh: <path d="M8 20.500h8M9.500 20.500l.5-7h4l.5 7M12 7.500a3 3 0 1 0 .01 0M4.500 8c-1 1.500-1 3.500 0 5M19.500 8c1 1.500 1 3.500 0 5M9 4.500l1 1M15 4.500l-1 1" />,
  gasp: <path d="M8 20.500h8M9.500 20.500l.5-7h4l.5 7M12 7.500a3 3 0 1 0 .01 0M12 1.500v3M6.500 3.500l1.700 2M17.500 3.500l-1.700 2" />,
};
const Icon = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" className="bk-icon" aria-hidden="true">{children}</svg>;

/** On anything wide the towel hangs at the side. */
function useWide() {
  const query = '(min-aspect-ratio: 11/10)';
  const [wide, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query), on = () => set(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

/** The egg timer: its hand goes round once a minute. */
function Timer({ time, active }: { time: number; active: boolean }) {
  const turn = ((time / 1000) % 60) * 6;
  return (
    <p className={`bk-timer ${active ? 'on' : ''} ${time < 20_000 ? 'low' : ''}`} role="timer">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="18" className="rim" />
        <circle cx="20" cy="20" r="14.500" className="dial" />
        {Array.from({ length: 12 }, (_, i) => <path key={i} d="M20 7.500v2.500" transform={`rotate(${i * 30} 20 20)`} className="tick" />)}
        <path d="M20 21.500V9" transform={`rotate(${turn} 20 20)`} className="hand" />
        <circle cx="20" cy="20" r="2.600" className="knob" />
      </svg>
      <span>{formatTime(time)}</span>
    </p>
  );
}

/** Labels, lace and towel hang loose: whoever touches them sets them swinging. */
function swing(e: HTMLElement, far = 1) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  e.animate([0, 1, -0.7, 0.4, -0.2, 0].map((k) => ({ transform: `rotate(${k * 4 * far}deg) translateY(${far < 1 ? 0 : Math.abs(k) * 2}px)` })), { duration: 620, easing: 'ease-in-out' });
}
/** Only the cloth itself, not what lies on it. */
const brush = (e: React.PointerEvent<HTMLElement>) => { if (!(e.target as Element).closest('button, .bk-label')) swing(e.currentTarget, 0.12); };

function Label({ side }: { side: HudSide }) {
  const taken = [...side.taken].sort((a, b) => 'qrbnp'.indexOf(a.type) - 'qrbnp'.indexOf(b.type));
  const words = [...new Set(taken.map((t) => t.type))].map((t) => { const n = taken.filter((o) => o.type === t).length; return `${n} ${WORD[t]}${n > 1 ? 's' : ''}`; });
  return (
    <section className={`bk-side ${side.color} ${side.active ? 'active' : ''} ${side.check ? 'checked' : ''}`} aria-label={side.name}>
      {side.face && <div className="bk-face">{side.face}</div>}
      <div className="bk-who">
        <p className={`bk-label ${side.name.length > 12 ? 'long' : ''} ${side.name.length > 20 ? 'vast' : ''}`} onPointerDown={(e) => swing(e.currentTarget)}><Print type="k" side={side.color} /><span>{side.name}</span></p>
        <div className={`bk-under ${side.status ? 'says' : ''}`}>
          {side.check && <b className="bk-check">Check</b>}
          {side.status && <p className="bk-status">{side.status}</p>}
          {side.lead > 0 && <b className="lead">+{side.lead}</b>}
          {taken.length > 0 && (
            <span className="bk-taken" role="img" aria-label={`Has taken ${words.join(', ')}`} style={{ '--n': taken.length } as CSSProperties}>
              {taken.map((t, i) => <Print key={t.id} type={t.type} side={t.id[0] as 'w' | 'b'} className={i && taken[i - 1]!.type !== t.type ? 'next' : ''} />)}
            </span>
          )}
        </div>
      </div>
      {side.time !== null && <Timer time={side.time} active={side.active} />}
    </section>
  );
}

export function Hud({ top, bottom, line, actions, tools, gestures, onHistory, notice, walk }: HudProps) {
  const wide = useWide();
  const [signs, setSigns] = useState(false);
  const tool = (a: HudAction) => <ActionButton key={a.id} action={a} className="bk-tool"><Icon>{TOOL[a.id] ?? TOOL.settings}</Icon></ActionButton>;
  const sign = gestures && (
    <button type="button" className="bk-tool action" aria-expanded={signs} aria-label="Make a sign" onClick={() => setSigns(!signs)}><Icon>{SIGN.greet}</Icon></button>
  );
  const small = <div className="bk-tools">{wide && sign}{tools.map(tool)}</div>;
  const words = (
    <div className="bk-line">
      {notice ? <div className="bk-notice">{notice}</div> : (
        <button type="button" onClick={onHistory} aria-label={line.text ? `${line.text} Open the story so far` : 'The story so far'}>
          <span key={line.key} className={line.text ? 'said' : 'hint'}>{line.text || 'The story so far'}</span>
        </button>
      )}
    </div>
  );
  const pegs = (
    <div className="bk-actions">{actions.map((a) => <ActionButton key={a.id} action={a} />)}</div>
  );
  const row = gestures && signs && (
    <div className="bk-signs" role="group" aria-label="Signs">
      {gestures.map((g) => (
        <button key={g.id} type="button" onClick={() => { g.run(); setSigns(false); }}><Icon>{SIGN[g.id]}</Icon>{g.label}</button>
      ))}
    </div>
  );
  if (wide) return (
    <div className="bk wide">
      <div className="bk-towel" data-edge="right" onPointerDown={brush}>
        <Label side={top} />
        {words}
        {row}
        <Label side={bottom} />
        {walk}
        {pegs}
        {small}
      </div>
    </div>
  );
  return (
    <div className="bk tall">
      <div className={`bk-shelf ${top.face || top.status ? 'talks' : ''}`} data-edge="top" onPointerDown={brush}><Label side={top} />{small}</div>
      <div className="bk-towel" data-edge="bottom" onPointerDown={brush}>
        <div className="bk-mine"><Label side={bottom} />{sign}</div>
        {walk}
        {row || words}
        {pegs}
      </div>
    </div>
  );
}

const MENU: [PromotionPiece, string, string][] = [
  ['q', 'queen', 'goes everywhere, serves everyone'],
  ['r', 'rook', 'straight, brown on both sides'],
  ['b', 'bishop', 'on the slant, with pepper'],
  ['n', 'knight', 'over the top, chilled'],
];
export function Promotion({ color, onChoose, onCancel }: PromotionProps) {
  const card = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = card.current!;
    if (!d.open) d.showModal();
    d.querySelector('button')?.focus();
  }, []);
  // The browser keeps the focus inside; up and down walk through the menu as well.
  const key = (e: React.KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...card.current!.querySelectorAll('button')];
    all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length]!.focus();
  };
  return (
    <dialog ref={card} className="bk-menu-back" aria-labelledby="bk-menu-title" onKeyDown={key}
      onCancel={(e) => { e.preventDefault(); onCancel(); }} onPointerDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="bk-menu">
        <h2 id="bk-menu-title">What is in the egg?</h2>
        <ul>
          {MENU.map(([type, piece, text]) => (
            <li key={type}>
              <button type="button" onClick={() => onChoose(type)}>
                <Print type={type} side={color} />
                <span><strong>{WORD[type][0]!.toUpperCase() + WORD[type].slice(1)}, the {piece}</strong><small>{text}</small></span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="bk-later" onClick={onCancel}>Not yet</button>
      </div>
    </dialog>
  );
}
