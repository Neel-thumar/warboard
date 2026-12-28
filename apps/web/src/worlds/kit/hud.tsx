/** Parts an interface of a flat world can be built from. They bring behaviour and names for readers, never a look: style the classes. */
import type { Color, PieceSymbol, PromotionPiece } from '@chess/core';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { HudProps, HudSide, PromotionProps } from '../types';

export type DrawPiece = (g: CanvasRenderingContext2D, type: PieceSymbol, color: Color) => void;
const WORD: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** One piece of the world's set as a small sharp picture. `draw` works in a box of 100 by 100. The size comes from CSS. */
export function Pic({ draw, type, color, className = '' }: { draw: DrawPiece; type: PieceSymbol; color: Color; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current!;
    let done = 0;
    const paint = () => {
      const px = Math.max(1, Math.round(c.clientWidth * Math.max(2, devicePixelRatio || 1)));
      if (done === px) return;
      done = px;
      c.width = c.height = px;
      const g = c.getContext('2d')!;
      g.scale(px / 100, px / 100);
      draw(g, type, color);
    };
    paint();
    const size = new ResizeObserver(paint);
    size.observe(c);
    return () => size.disconnect();
  }, [draw, type, color]);
  return <canvas ref={ref} className={`pic ${className}`} aria-hidden="true" />;
}

/** What a side has taken, strongest first, grouped by kind: .taken > .kind > canvas.pic, then b.lead. */
export function Taken({ side, draw, words = WORD }: { side: HudSide; draw: DrawPiece; words?: Record<PieceSymbol, string> }) {
  if (!side.taken.length && !side.lead) return null;
  const kinds = (['q', 'r', 'b', 'n', 'p'] as const).map((t) => [t, side.taken.filter((o) => o.type === t)] as const).filter(([, l]) => l.length);
  const said = kinds.map(([t, l]) => `${l.length} ${words[t]}${l.length > 1 ? 's' : ''}`).join(', ');
  return (
    <p className="taken">
      <span className="taken-row" role="img" aria-label={said ? `Has taken ${said}` : 'Has taken nothing'}>
        {kinds.map(([t, l]) => <span className="kind" key={t}>{l.map((o) => <Pic key={o.id} draw={draw} type={t} color={o.id[0] as Color} />)}</span>)}
      </span>
      {side.lead > 0 && <b className="lead" aria-label={`${side.lead} ahead`}>+{side.lead}</b>}
    </p>
  );
}

/** The moves; each is a place to go back to. ol.score > li > span (number) + buttons. The current one stays in sight.
 *  `sideways`: one line that scrolls to the side, for phones. */
export function Score({ moves, view, onView, sideways, empty = 'No moves yet' }: Pick<HudProps, 'moves' | 'view' | 'onView'> & { sideways: boolean; empty?: string }) {
  const box = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const b = box.current!, now = b.querySelector<HTMLElement>('[aria-current]');
    if (!now) { b.scrollTo(0, 0); return; }
    const o = b.getBoundingClientRect(), n = now.getBoundingClientRect();
    b.scrollBy(sideways ? n.left - o.left - (o.width - n.width) / 2 : 0, sideways ? 0 : n.top - o.top - (o.height - n.height) / 2);
  }, [view, moves.length, sideways]);
  const move = (ply: number) => moves[ply - 1] && (
    <button type="button" key={ply} aria-current={ply === view ? 'step' : undefined} onClick={() => onView(ply)}
      aria-label={`Move ${Math.ceil(ply / 2)}, ${ply % 2 ? 'White' : 'Black'}: ${moves[ply - 1]}`}>{moves[ply - 1]}</button>
  );
  return (
    <ol className="score" ref={box} aria-label="Moves">
      {!moves.length && <li className="score-none">{empty}</li>}
      {Array.from({ length: Math.ceil(moves.length / 2) }, (_, i) => <li key={i}><span>{i + 1}.</span>{move(i * 2 + 1)}{move(i * 2 + 2)}</li>)}
    </ol>
  );
}

/** The question "what does the pawn become?" as a modal dialog: dialog.choice > div > h2 + .four (4 buttons) + a way out. */
export function Choice({ className, title, later, draw, names, notes, color, onChoose, onCancel, children }: PromotionProps & {
  className: string; title: string; later: string; draw: DrawPiece; names: Record<PromotionPiece, string>; notes?: Record<PromotionPiece, string>; children?: ReactNode;
}) {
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
    <dialog ref={box} className={`choice ${className}`} aria-label={title} onKeyDown={key}
      onCancel={(e) => { e.preventDefault(); onCancel(); }} onPointerDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div>
        <h2>{title}</h2>
        {children}
        <div className="four">
          {(['q', 'r', 'b', 'n'] as const).map((t) => (
            // The accessible name begins with the chess word: a screen reader and the tests ask for it.
            <button key={t} type="button" onClick={() => onChoose(t)} aria-label={`${WORD[t][0]!.toUpperCase()}${WORD[t].slice(1)}${names[t].toLowerCase() === WORD[t] ? '' : `, ${names[t]}`}`}>
              <Pic draw={draw} type={t} color={color} /><b>{names[t]}</b>{notes && <small>{notes[t]}</small>}
            </button>
          ))}
        </div>
        <button type="button" className="later" onClick={onCancel}>{later}</button>
      </div>
    </dialog>
  );
}
