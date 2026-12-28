/** The margin of the atlas: names, notes and two small orreries that keep the time. No boxes, only the edge of the sheet. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ActionButton } from '../../ui/ActionButton';
import { formatTime } from '../../ui/format';
import { useWide } from '../../ui/useWide';
import { Choice, Score, Taken, type DrawPiece } from '../kit/hud';
import type { HudAction, HudProps, HudSide, PromotionProps } from '../types';
import { drawPiece } from './pieces';
import { WORD } from './voice';

const ICON: Record<string, ReactNode> = {
  // A star that rings, and one that does not.
  'sound-on': <path d="M12 9.500a2.5 2.5 0 1 0 .01 0M6.8 6.800a7.3 7.3 0 0 0 0 10.400M17.2 6.800a7.3 7.3 0 0 1 0 10.400M4 4a11.3 11.3 0 0 0 0 16M20 4a11.3 11.3 0 0 1 0 16" />,
  'sound-off': <path d="M12 9.500a2.5 2.5 0 1 0 .01 0M5 5l14 14" />,
  'plain-off': <path d="M4.5 4.500h15v15h-15zM4.5 9.500h15M4.5 14.500h15M9.5 4.500v15M14.5 4.500v15" />,
  'plain-on': <path d="M12 7.500a4.5 4.5 0 1 0 .01 0M7.9 13.900C4.6 15.7 2.5 17.3 3 18.200c.8 1.3 5.6-.3 10.7-3.400s8.5-6.8 7.7-8.100c-.5-.9-2.9-.4-6 .9" />,
  flip: <path d="M5 9.500A7.5 7.5 0 0 1 18.5 8M19 14.500A7.5 7.5 0 0 1 5.5 16M18.8 3.800V8h-4.200M5.2 20.200V16h4.2" />,
  settings: <path d="M12 9a3 3 0 1 0 .01 0M12 3.500v3M12 17.500v3M3.5 12h3M17.5 12h3M6 6l2.1 2.100M15.9 15.900L18 18M18 6l-2.1 2.100M8.1 15.900L6 18" />,
  signs: <path d="M12 3.500l1.8 5.7 5.7 1.8-5.7 1.800L12 18.500l-1.8-5.700L4.5 11l5.7-1.800zM18 17.500v4M16 19.500h4" />,
  more: <path d="M6 10.800a1.2 1.2 0 1 0 .01 0M12 10.800a1.2 1.2 0 1 0 .01 0M18 10.800a1.2 1.2 0 1 0 .01 0" />,
};
const SHORT: Record<string, string> = { 'sound-on': 'Mute', 'sound-off': 'Unmute', 'plain-off': 'Plain', 'plain-on': 'Sky', flip: 'Turn', settings: 'Settings' };
const Icon = ({ id }: { id: string }) => <svg viewBox="0 0 24 24" className="co-icon" aria-hidden="true">{ICON[id] ?? ICON.settings}</svg>;
const draw: DrawPiece = (g, type, color) => drawPiece(g, type, color);

/** One planet, once round in a minute; the hours stand in the middle. */
function Orrery({ time, active }: { time: number; active: boolean }) {
  const low = time < 20_000, text = formatTime(time), turn = -((Math.ceil(time / 1000) % 60) * 6);
  return (
    <div className={`co-clock ${active ? 'active' : ''} ${low ? 'low' : ''}`}>
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="28" className="co-orbit" />
        <path className="co-ticks" d={Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, k = i % 3 ? 26 : 24.5; return `M${(32 + Math.sin(a) * 28).toFixed(2)} ${(32 - Math.cos(a) * 28).toFixed(2)}L${(32 + Math.sin(a) * k).toFixed(2)} ${(32 - Math.cos(a) * k).toFixed(2)}`; }).join('')} />
        <g transform={`rotate(${turn} 32 32)`}><circle cx="32" cy="4" r="3.4" className="co-planet" /></g>
      </svg>
      <p role="timer" className={text.length > 5 ? 'long' : ''}>{text}</p>
    </div>
  );
}
function Side({ side, children, edge }: { side: HudSide; children?: ReactNode; edge?: string }) {
  return (
    <section className={`co-side ${side.active ? 'active' : ''}`} aria-label={side.name} data-edge={edge}>
      {side.face ? <div className="co-face">{side.face}</div> : <i className={`co-dot ${side.color}`} aria-hidden="true" />}
      <div className="co-who">
        <p className="co-name"><span>{side.name}</span>{side.check && <b>Check</b>}</p>
        {side.status ? <p className="co-status">{side.status}</p> : <Taken side={side} draw={draw} words={WORD} />}
      </div>
      {side.time !== null && <Orrery time={side.time} active={side.active} />}
      {children}
    </section>
  );
}
const RANK = ['return', 'ending', 'review', 'hint', 'back', 'draw', 'resign', 'pause', 'leave', 'flip'];

export function Hud({ top, bottom, line, actions, tools, gestures, onHistory, notice, moves, view, onView, walk }: HudProps) {
  const wide = useWide(), [open, setOpen] = useState(false), fold = useRef<HTMLDivElement>(null);
  // Turning the board is a tool; it is not needed twice.
  const all = actions.filter((a) => a.id !== 'flip' || !tools.some((t) => t.id === 'flip')).sort((a, b) => RANK.indexOf(a.id) - RANK.indexOf(b.id));
  const shown = wide ? all : all.slice(0, 5), rest = wide ? [] : all.slice(5);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !fold.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('pointerdown', away); addEventListener('keydown', away);
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', away); };
  }, [open]);
  const tool = (a: HudAction, close = false) => <ActionButton key={a.id} action={close ? { ...a, run: () => { setOpen(false); a.run(); } } : a} className="co-tool"><Icon id={a.id} /><span>{SHORT[a.id] ?? a.label}</span></ActionButton>;
  const signs = gestures && <div className="co-signs" role="group" aria-label="Signs">{gestures.map((s) => <button key={s.id} type="button" className="action" onClick={() => { s.run(); setOpen(false); }}>{s.label}</button>)}</div>;
  const words = (
    <button type="button" className="co-line" onClick={onHistory} aria-label={line.text ? `${line.text} The story so far` : 'The story so far'}>
      {line.text && <span key={line.key}>{line.text}</span>}
    </button>
  );
  const does = <div className="co-actions" style={{ '--n': shown.length } as CSSProperties}>{shown.map((a) => <ActionButton key={a.id} action={a} />)}</div>;
  if (wide) return (
    <div className="co wide">
      <aside className="co-panel" data-edge="right">
        <Side side={top} />
        {notice && <div className="co-notice" role="status">{notice}</div>}
        <Score {...{ moves, view, onView }} sideways={false} empty="No entries yet" />
        {words}
        <Side side={bottom} />
        {walk}
        {does}
        <div className="co-tools" ref={fold}>
          {gestures && <button type="button" className="action co-tool" aria-expanded={open} aria-label="Make a sign" onClick={() => setOpen(!open)}><Icon id="signs" /><span>Signs</span></button>}
          {tools.map((a) => tool(a))}
          {open && signs && <div className="co-slip">{signs}</div>}
        </div>
      </aside>
    </div>
  );
  const sound = tools.find((a) => a.id.startsWith('sound'));
  return (
    <div className="co tall">
      <header className="co-top" data-edge="top">
        <Side side={top}>
          <div className="co-corner" ref={fold}>
            {sound && tool(sound)}
            <button type="button" className="action co-tool" aria-expanded={open} aria-label="More" onClick={() => setOpen(!open)}><Icon id="more" /></button>
            {open && (
              <div className="co-slip">
                <div className="co-tools">{tools.filter((a) => a !== sound).map((a) => tool(a, true))}</div>
                {signs}
                {rest.map((a) => <ActionButton key={a.id} action={{ ...a, run: () => { setOpen(false); a.run(); } }} />)}
              </div>
            )}
          </div>
        </Side>
      </header>
      <footer className="co-bottom" data-edge="bottom">
        <Side side={bottom} />
        {walk}
        {notice ? <div className="co-notice" role="status">{notice}</div> : words}
        {does}
      </footer>
    </div>
  );
}

export const Promotion = (p: PromotionProps) => (
  <Choice {...p} className="co-choice" title="Dust, heat, light. And then?" later="Not yet" draw={draw}
    names={{ q: 'Queen', r: 'Tower', b: 'Comet', n: 'Horse' }} notes={{ q: 'a star with a ring', r: 'a red giant', b: 'long, and slanting', n: 'dots, joined' }} />
);
