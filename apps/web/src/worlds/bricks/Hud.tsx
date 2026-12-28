/** The instruction booklet beside the board: a step with its number, a framed box of parts, and flat tiles to press. */
import type { Color, PieceSymbol, PromotionPiece } from '@chess/core';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ActionButton } from '../../ui/ActionButton';
import { formatTime } from '../../ui/format';
import { useWide } from '../../ui/useWide';
import { Choice, Pic, Score, type DrawPiece } from '../kit/hud';
import type { HudAction, HudProps, HudSide, PromotionProps } from '../types';
import { drawPiece } from './draw';
import { BUILD } from './parts';
import { SIDES, WORD } from './voice';

const draw: DrawPiece = (g, type, color) => drawPiece(g, type, color);

const ICON: Record<string, ReactNode> = {
  'sound-on': <path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9c1.300 1.700 1.300 4.300 0 6M18.300 6.500c2.600 3.200 2.600 7.800 0 11" />,
  'sound-off': <path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9.500l5 5M20.500 9.500l-5 5" />,
  // The flat drawing of a board; the model of a brick.
  'plain-off': <path d="M4.500 4.500h15v15h-15zM4.500 9.500h15M4.500 14.500h15M9.500 4.500v15M14.500 4.500v15" />,
  'plain-on': <path d="M3.500 10.500L12 14.500l8.500-4V16L12 20.500 3.500 16zM3.500 10.500L12 6.500l8.500 4M12 14.500v6M9.500 10V8.200c0-1.600 5-1.600 5 0V10c0 1.600-5 1.600-5 0" />,
  flip: <path d="M5 9.500A7.500 7.500 0 0 1 18.500 8M19 14.500A7.500 7.500 0 0 1 5.500 16M18.800 3.800V8h-4.200M5.200 20.200V16h4.200" />,
  settings: <path d="M4 7.500h8M16.500 7.500H20M14.200 5.200a2.300 2.300 0 1 0 .01 0M4 16.500h3.500M12 16.500h8M9.800 14.200a2.300 2.300 0 1 0 .01 0" />,
  focus: <path d="M4.500 9V4.500H9M15 4.500h4.500V9M19.500 15v4.500H15M9 19.500H4.500V15M9 9h6v6H9z" />,
  unfocus: <path d="M9 4.500V9H4.500M19.500 9H15V4.500M15 19.500V15h4.500M4.500 15H9v4.500" />,
  view: <path d="M3.500 8.500V5.500h4M16.500 5.500h4v3M20.500 15.500v3h-4M7.500 18.500h-4v-3M12 8.700a3.300 3.300 0 1 0 .01 0M12 11.900v.2" />,
  signs: <path d="M8 12.500V6.300a1.400 1.400 0 0 1 2.800 0V11M10.800 11V4.800a1.400 1.400 0 0 1 2.800 0V11M13.600 11V6.300a1.400 1.400 0 0 1 2.800 0v7.200c0 4-1.900 6.500-5 6.500-2.600 0-3.900-1.300-5.200-3.800l-1.700-3.400c-.6-1.400 1.200-2.300 2.100-1.100L8 13.500" />,
  book: <path d="M12 7c-2.200-1.600-5-2-8.500-2v13c3.500 0 6.300.4 8.500 2 2.200-1.600 5-2 8.500-2V5c-3.500 0-6.300.4-8.500 2zM12 7v13" />,
  other: <path d="M6 12h.01M12 12h.01M18 12h.01" />,
};
const SHORT: Record<string, string> = { 'sound-on': 'Mute', 'sound-off': 'Unmute', 'plain-off': 'Plain', 'plain-on': 'Model', flip: 'Turn', settings: 'Settings', focus: 'Focus', view: 'Reset', signs: 'Signs' };
const Icon = ({ id }: { id: string }) => <svg viewBox="0 0 24 24" className="bb-icon" aria-hidden="true">{ICON[id] ?? ICON.other}</svg>;

/** What a side has taken, as the box of parts at the top of a page: a picture, and how many of them. */
function Parts({ side }: { side: HudSide }) {
  const kinds = (['q', 'r', 'b', 'n', 'p'] as const).map((t) => [t, side.taken.filter((o) => o.type === t)] as const).filter(([, l]) => l.length);
  const said = kinds.map(([t, l]) => `${l.length} ${WORD[t]}${l.length > 1 ? 's' : ''}`).join(', ');
  return (
    <p className={`bb-parts ${kinds.length || side.lead ? '' : 'none'}`}>
      <span className="bb-kinds" role="img" aria-label={said ? `Has taken ${said}` : 'Has taken nothing'}>
        {kinds.map(([t, l]) => <span key={t} className={l.length > 1 ? 'many' : ''}><Pic draw={draw} type={t} color={l[0]!.id[0] as Color} /><i>{l.length}x</i></span>)}
      </span>
      {side.lead > 0 && <b className="bb-lead" aria-label={`${side.lead} ahead`}>+{side.lead}</b>}
    </p>
  );
}
function Player({ side }: { side: HudSide }) {
  const low = side.time !== null && side.time < 20_000, army = SIDES[side.color];
  return (
    <section className={`bb-player ${side.active ? 'active' : ''} ${side.status ? 'speaks' : ''}`} aria-label={side.name}>
      <div className={`bb-face ${side.face ? '' : side.color}`}>{side.face ?? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.500 9V5.500H10V9M14 9V5.500h4.500V9M3 9h18v10.500H3z" /></svg>}</div>
      <p className="bb-name"><span>{side.name}</span>{side.check && <b>Check</b>}</p>
      <p className="bb-status">{side.status || (side.name === army ? '' : army.replace('t', 'T'))}</p>
      <Parts side={side} />
      {side.time !== null && <p className={`bb-clock ${low ? 'low' : ''}`} role="timer">{formatTime(side.time)}</p>}
    </section>
  );
}

const Arrow = ({ takes }: { takes: boolean }) => (
  <svg viewBox="0 0 34 16" className={`bb-arrow ${takes ? 'takes' : ''}`} aria-hidden="true"><path d="M2 8h24" /><path d="M24 2.800L32 8l-8 5.200z" /></svg>
);
/** One move as a drawing: this piece, an arrow, that square. */
function Part({ san, color, now }: { san: string | undefined; color: Color; now: boolean }) {
  if (!san) return <span className="bb-do" />;
  const castles = san.startsWith('O'), kind = /^[KQRBN]/.test(san) ? (san[0]!.toLowerCase() as PieceSymbol) : castles ? 'k' : 'p';
  const to = castles ? san.replace(/[+#]/, '') : san.match(/[a-h][1-8](?=[^a-h1-8]*$)/)?.[0] ?? san, becomes = san.match(/=([QRBN])/)?.[1]?.toLowerCase() as PieceSymbol | undefined;
  // The key: a Pic does not paint again when only its kind changes.
  return (
    <span className={`bb-do ${now ? 'now' : ''}`}>
      <Pic key={kind} draw={draw} type={kind} color={color} /><Arrow takes={san.includes('x')} /><b>{to}</b>
      {becomes && <Pic draw={draw} type={becomes} color={color} />}
    </span>
  );
}
function Step({ moves, view }: Pick<HudProps, 'moves' | 'view'>) {
  const n = Math.max(1, Math.ceil(view / 2)), w = view ? moves[n * 2 - 2] : undefined, b = view >= n * 2 ? moves[n * 2 - 1] : undefined;
  return (
    <div className="bb-step" role="img" aria-label={w ? `Step ${n}: ${w}${b ? `, ${b}` : ''}` : 'Step 1'}>
      <b className="bb-no">{n}</b>
      <span className="bb-page"><Part san={w} color="w" now={!!w && !b} /><Part san={b} color="b" now={!!b} /></span>
    </div>
  );
}
const RANK = ['return', 'ending', 'review', 'hint', 'back', 'draw', 'resign', 'pause', 'leave'];

export function Hud({ top, bottom, line, actions, tools, gestures, notice, moves, view, onView, onHistory, walk }: HudProps) {
  const wide = useWide(), [signs, setSigns] = useState(false), fold = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!signs) return;
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !fold.current?.contains(e.target as Node)) setSigns(false); };
    addEventListener('pointerdown', away); addEventListener('keydown', away);
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', away); };
  }, [signs]);
  const rank = (a: HudAction) => (RANK.indexOf(a.id) + 99) % 99;
  const all = [...actions].sort((a, b) => rank(a) - rank(b));
  const tool = (a: HudAction) => <ActionButton key={a.id} action={a} className="bb-tool"><Icon id={a.id} /><span>{SHORT[a.id] ?? a.label}</span></ActionButton>;
  // Comes and goes. The stylesheet shows it as a tool, or, where there is room, on the floor beside the page.
  const reset = tools.find((t) => t.id === 'view');
  const small = (
    <div className="bb-tools" role="group" aria-label="Tools" ref={fold}>
      {gestures && <button type="button" className="action bb-tool" aria-expanded={signs} aria-label="Make a sign" onClick={() => setSigns(!signs)}><Icon id="signs" /><span>Signs</span></button>}
      {tools.filter((t) => t !== reset).map(tool)}
      {reset && tool(reset)}
      {gestures && signs && <div className="bb-signs" role="group" aria-label="Signs">{gestures.map((s) => <button key={s.id} type="button" className="action bb-tile" onClick={() => { s.run(); setSigns(false); }}>{s.label}</button>)}</div>}
    </div>
  );
  const does = <div className={`bb-actions n${all.length}`} style={{ '--n': all.length } as CSSProperties}>{all.map((a) => <ActionButton key={a.id} action={a} className="bb-tile" />)}</div>;
  const read = notice ? <div className="bb-notice" role="status">{notice}</div> : (
    <button type="button" className={`bb-read ${line.text ? '' : 'quiet'}`} onClick={onHistory} aria-label={line.text ? `${line.text} The story so far` : 'The story so far'}>
      <Icon id="book" /><span key={line.key}>{line.text || 'The story so far'}</span>
    </button>
  );
  if (wide) return (
    <div className="bb wide">
      {reset && <ActionButton action={reset} className="bb-tile bb-reset"><Icon id="view" />Reset view</ActionButton>}
      <aside className="bb-panel" data-edge="right">
        <Player side={top} />
        <Step moves={moves} view={view} />
        <Score {...{ moves, view, onView }} sideways={false} empty="All pieces are on the board." />
        {read}
        <Player side={bottom} />
        {walk}{does}{small}
      </aside>
    </div>
  );
  return (
    <div className="bb tall">
      <div className="bb-top" data-edge="top"><Player side={top} /></div>
      <div className="bb-bottom" data-edge="bottom">
        <Player side={bottom} />
        {walk}
        <div className={`bb-row ${notice || line.text ? 'told' : ''}`}><Step moves={moves} view={view} />{read}</div>
        {does}{small}
      </div>
    </div>
  );
}

const NAMES: Record<PromotionPiece, string> = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
const NOTES = Object.fromEntries((['q', 'r', 'b', 'n'] as const).map((t) => [t, `${BUILD[t].length} bricks`])) as Record<PromotionPiece, string>;
export const Promotion = (props: PromotionProps) => (
  <Choice {...props} className="bb-choice" title="Five bricks, one last step" later="Not yet" draw={draw} names={NAMES} notes={NOTES} />
);
