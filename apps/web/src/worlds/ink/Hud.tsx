/** The interface is written on the margins of the scroll: no boxes, only ink, and mist where it must be readable. */
import type { PieceSymbol, PromotionPiece } from '@chess/core';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActionButton } from '../../ui/ActionButton';
import { formatTime } from '../../ui/format';
import type { HudProps, HudSide, PromotionProps } from '../types';

/** The figures as they would be noted in the margin, 24 units high. */
const SIGNS: Record<PieceSymbol, string> = {
  p: 'M12 5.2a3.1 3.1 0 1 0 .1 0M10 11.6C8.2 15 7.6 18 6.6 21.6l10-.3c-.6-4-1.6-7-3.2-9.7M10 12.2c-2.4.8-4 .4-6-.8',
  n: 'M5 21.4c1.6-3.8 1.4-7-.4-9.6L8.4 5l1.4-2.6 1.2 2.8c5 1.2 8 6.2 8.4 16.2M8.4 5 4 10.4l2.4 1.8 4-1.8M12 6c3.6 2 5 5 5.400 8.600',
  b: 'M11 2.400C7.800 7 8 11 7.600 14.600L5.600 21.600h9.200L13.600 13c0-4-.6-7.600-2.600-10.600zM18.400 21.600V7.200c0-2.800 3.400-2.800 3.200-.2',
  r: 'M6 3.400v4.800h12V3.400M10 3.400v3M14 3.400v3M7.600 8.400 7 18.600M16.400 8.400l.6 10.200M4.600 21.400h14.800l-1.800-2.800H6.400z',
  q: 'M12 12C10 9 7.600 7 4.400 5.800M12 12c-1-3.600-1.600-6-2.800-9M12 12c.4-3.600.8-6 1.600-9.400M12 12c1.800-3 4-5.200 7-6.800M12 12c-1 3.600-3 6.600-6 9.400h12.600c-3-2-5-5.400-6.600-9.400z',
  k: 'M12 1.800v6M9.400 3.800h5.200M12 7.800a2.600 2.600 0 1 0 .1 0M11.400 13C7.600 13 6 16.600 5.200 21.600h5.600M12.600 13c4 0 5.400 3.600 6.200 8.600h-5.600',
};
const TOOLS: Record<string, ReactNode> = {
  'sound-on': <path d="M4 9.500v5l4 .3 5 4.200V5L8 9.200zM16 9c1.600 1.800 1.600 4.200 0 6M18.600 6.400c3 3.200 3 8 0 11.200" />,
  'sound-off': <path d="M4 9.500v5l4 .3 5 4.200V5L8 9.200zM16.400 9.600l4.800 5M21 9.400l-4.600 5.400" />,
  // The plain board: a grid. Back to the scroll: a hill.
  'plain-on': <path d="M4 4.600 20 4v16l-16 .4zM4.200 9.600l15.600-.2M4 14.800l16-.2M9.400 4.400v15.800M14.800 4.200V20" />,
  'plain-off': <path d="M2.600 19.400C6 17 7.400 9.400 10.400 5c2.600 3.400 3 8 6 9.600 1.600.6 3 2.600 5 4.600M8.400 11.600l1.400 5M12.400 9.600l1 4.600" />,
  settings: <path d="M4 6.800h9M17.600 6.800H20M4 12h2.600M11 12h9M4 17.200h10.600M19 17.200h1M15.200 4.800v4.200M8.800 9.800v4.400M16.800 15v4.400" />,
};
const Sign = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <svg viewBox="0 0 24 24" className={`ink-sign ${className}`} aria-hidden="true">{children}</svg>
);
/** One pull of the brush, thick at the start and torn at the end. */
const Stroke = ({ className }: { className: string }) => (
  <svg viewBox="0 0 120 8" preserveAspectRatio="none" className={`ink-stroke ${className}`} aria-hidden="true">
    <path d="M1 3.600C14 1.200 38 1.400 62 2.200c20 .6 38 .4 56 1.400-12 .5-20 .6-31 .9 10 .2 14 .4 22 .9-22-.2-40 .6-62 1.300C28 7.300 9 7.200 2 5.900.2 5.400.2 4 1 3.600z" />
  </svg>
);

/** The scroll opens sideways on anything wide: then the margins are left and right. */
function useAcross() {
  const query = '(min-aspect-ratio: 105/100)';
  const [across, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const on = () => set(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return across;
}

const NAMES: Record<PieceSymbol, string> = { p: 'walker', n: 'horse', b: 'pilgrim', r: 'wall', q: 'dancer', k: 'old man' };
function Side({ side, edge, place }: { side: HudSide; edge: string; place: 'far' | 'near' }) {
  const low = side.time !== null && side.time < 20_000;
  const taken = [...side.taken].sort((a, b) => 'qrbnp'.indexOf(a.type) - 'qrbnp'.indexOf(b.type));
  const words = [...new Set(taken.map((t) => t.type))].map((t) => { const n = taken.filter((o) => o.type === t).length; return `${n} ${NAMES[t]}${n > 1 ? 's' : ''}`; });
  return (
    <section data-edge={edge} className={`ink-side ${place} ${side.active ? 'active' : ''}`} aria-label={side.name}>
      {side.face && <div className="ink-face">{side.face}</div>}
      <div className="ink-who">
        <p className="ink-name">
          <span>{side.name}</span>
          <Stroke className="ink-turn" />
        </p>
        <p className="ink-taken" aria-label={taken.length ? `Has taken ${words.join(', ')}` : undefined}>
          {side.check && <b className="ink-check">check</b>}
          {side.status ? <em>{side.status}</em> : null}
          {taken.map((t, i) => (
            <Sign key={t.id} className={`${t.id[0] === 'w' ? 'pale' : 'dark'} ${i && taken[i - 1]!.type !== t.type ? 'next' : ''}`}><path d={SIGNS[t.type]} /></Sign>
          ))}
        </p>
      </div>
      {side.time !== null && <p className={`ink-clock ${low ? 'low' : ''}`} role="timer">{formatTime(side.time)}</p>}
    </section>
  );
}

const SIGN_OF: Record<string, string> = {
  // A bow, a raised brush, three short strokes, one startled drop.
  greet: 'M6 21c0-6 1-9.600 5-12M11 9c3-.8 5 .2 7 2.400M18.600 9.800a2 2 0 1 0 .1 0',
  salute: 'M12 21.600V9.600M12 9.600 9.400 6l2.800-4 2.600 4zM7.600 21.600h9',
  laugh: 'M4.600 14c3 7 12 7 15 0M7.400 9.600 8.600 5M12 9V4M16.600 9.600 15.400 5',
  gasp: 'M12 3c-3.400 5-4.600 7.600-4.600 10a4.600 4.600 0 0 0 9.200 0C16.600 10.600 15.400 8 12 3zM12 20.600v.8',
};

export function InkHud({ top, bottom, line, actions, tools, gestures, onHistory, notice }: HudProps) {
  const across = useAcross();
  const [open, setOpen] = useState(false);
  // With an opponent there are four signs; they fold away behind one.
  const signs = !!gestures?.length;
  useEffect(() => { if (!signs) setOpen(false); }, [signs]);
  const toolbar = (
    <nav className="ink-tools" aria-label="Tools">
      {tools.map((a) => <ActionButton key={a.id} action={a} className="ink-tool"><Sign>{TOOLS[a.id] ?? <path d="M12 5v14M5 12h14" />}</Sign></ActionButton>)}
    </nav>
  );
  const words = (
    <button type="button" className="ink-line" onClick={onHistory} aria-label={line.text ? `${line.text} The story so far` : 'The story so far'}>
      <span key={line.key} className={line.text ? '' : 'silent'}>{line.text || '. . .'}</span>
    </button>
  );
  const foot = (
    <div className="ink-actions">
      {signs && (
        <button type="button" className={`action ink-tool ink-more ${open ? 'open' : ''}`} aria-expanded={open} aria-label="Signs" onClick={() => setOpen(!open)}>
          <Sign><path d={SIGN_OF.salute} /></Sign>
        </button>
      )}
      {open && gestures
        ? gestures.map((g) => (
          <button key={g.id} type="button" className="action ink-gesture" aria-label={g.label} title={g.label} onClick={() => { g.run(); setOpen(false); }}>
            <Sign><path d={SIGN_OF[g.id]} /></Sign><small>{g.label}</small>
          </button>
        ))
        : actions.map((a) => <ActionButton key={a.id} action={a} className="ink-action"><span>{a.label}</span><Stroke className="ink-under" /></ActionButton>)}
    </div>
  );
  if (across) return (
    <div className="ink-hud across">
      <Side side={top} edge="left" place="far" />
      <Side side={bottom} edge="left" place="near" />
      <div className="ink-right-top" data-edge="right">{toolbar}{notice && <div className="ink-notice" role="status">{notice}</div>}</div>
      <div className="ink-right-end" data-edge="right">{words}{foot}</div>
    </div>
  );
  return (
    <div className="ink-hud">
      <header className="ink-top" data-edge="top"><Side side={top} edge="" place="far" />{toolbar}</header>
      {notice && <div className="ink-notice" role="status">{notice}</div>}
      <footer className="ink-foot" data-edge="bottom">
        <Side side={bottom} edge="" place="near" />
        {words}
        {foot}
      </footer>
    </div>
  );
}

const CHOICES: { piece: PromotionPiece; name: string; word: string }[] = [
  { piece: 'q', name: 'Queen', word: 'a dancer' }, { piece: 'n', name: 'Knight', word: 'a horse' },
  { piece: 'r', name: 'Rook', word: 'a wall' }, { piece: 'b', name: 'Bishop', word: 'a pilgrim' },
];
export function InkPromotion({ color, onChoose, onCancel }: PromotionProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} className="ink-promotion" aria-labelledby="ink-promotion" onCancel={(e) => { e.preventDefault(); onCancel(); }} onClick={(e) => { if (e.target === ref.current) onCancel(); }}>
      <div>
        <h2 id="ink-promotion">The paper ends here. What was it all along?</h2>
        <div className="ink-choices">
          {CHOICES.map(({ piece, name, word }, i) => (
            <button key={piece} type="button" autoFocus={!i} onClick={() => onChoose(piece)} style={{ '--i': i } as React.CSSProperties}>
              <Sign className={color === 'w' ? 'pale' : 'dark'}><path d={SIGNS[piece]} /></Sign>
              <b>{word}</b><small>{name}</small>
            </button>
          ))}
        </div>
        <button type="button" className="action ink-back" onClick={onCancel}>Not yet</button>
      </div>
    </dialog>
  );
}
