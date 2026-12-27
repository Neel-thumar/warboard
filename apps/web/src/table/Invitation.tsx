/** Setting up a game as one sentence. Every underlined word can be changed; "Begin" is always one tap away. */
import type { Color, TimeControl, WorldId } from '@chess/core';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ONLINE, createRoom, inviteLink, rememberRoom } from '../online/api';
import { Face, OPPONENTS } from '../opponents';
import type { Wish } from '../state/storage';
import { BLURBS } from '../worlds/blurbs';
import type { WorldModule } from '../worlds/types';

const TIMES: (TimeControl | null)[] = [
  null,
  { minutes: 30, increment: 0 }, { minutes: 15, increment: 10 }, { minutes: 10, increment: 0 },
  { minutes: 5, increment: 3 }, { minutes: 3, increment: 2 }, { minutes: 1, increment: 0 },
];
const timeWords = (t: TimeControl | null) =>
  !t ? 'all the time in the world' : `${t.minutes} ${t.minutes === 1 ? 'minute' : 'minutes'} each${t.increment ? `, and ${t.increment} seconds a move` : ''}`;
const same = (a: TimeControl | null, b: TimeControl | null) => a?.minutes === b?.minutes && a?.increment === b?.increment;

type Props = {
  world: WorldId;
  mod: WorldModule | null;
  failed: boolean;
  wish: Wish;
  onRetry(): void;
  onSave(wish: Wish): void;
  onBegin(wish: Wish): void;
  onBack(): void;
};

/** A word in the sentence that opens its alternatives right below. */
function Word<T>({ value, options, name, onChange }: { value: string; name: string; options: { value: T; label: string }[]; onChange(v: T): void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>('[role=option][aria-selected=true]')?.focus();
    const away = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    addEventListener('pointerdown', away, true);
    return () => removeEventListener('pointerdown', away, true);
  }, [open]);
  // Open towards the side with more room, and never past an edge of the screen.
  const list = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const l = list.current;
    if (!l) return;
    const word = box.current!.querySelector('button')!.getBoundingClientRect();
    const below = innerHeight - word.bottom - 12, above = word.top - 12;
    const up = below < l.offsetHeight && above > below;
    l.style.cssText = `max-height:${Math.max(120, up ? above : below)}px;${up ? 'top:auto;bottom:100%;' : ''}`;
    const r = l.getBoundingClientRect();
    l.style.marginLeft = `${Math.min(0, innerWidth - 12 - r.right)}px`;
  }, [open]);
  const move = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setOpen(false);
      box.current?.querySelector('button')?.focus();
    }
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step || !open) return;
    e.preventDefault();
    const all = [...box.current!.querySelectorAll<HTMLElement>('[role=option]')];
    all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus();
  };
  return (
    <span className="word" ref={box} onKeyDown={move}>
      <button type="button" className="word-value" aria-haspopup="listbox" aria-expanded={open} aria-label={`${name}: ${value}`} onClick={() => setOpen(!open)}>{value}</button>
      {open && (
        <span ref={list} className="word-options" role="listbox" aria-label={name}>
          {options.map((o) => (
            <button
              key={o.label} type="button" role="option" aria-selected={o.label === value} tabIndex={-1}
              onClick={() => { onChange(o.value); setOpen(false); }}
            >{o.label}</button>
          ))}
        </span>
      )}
    </span>
  );
}

export function Invitation({ world, mod, failed, wish, onRetry, onSave, onBegin, onBack }: Props) {
  const known = [...OPPONENTS.map((o) => o.id), 'beside', ...(ONLINE ? ['far'] : [])];
  const [w, setWish] = useState<Wish>({ ...wish, against: known.includes(wish.against) ? wish.against : OPPONENTS[0]!.id });
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const sentence = useRef<HTMLParagraphElement>(null);
  const change = (patch: Partial<Wish>) => setWish((old) => ({ ...old, ...patch }));
  const opponent = OPPONENTS.find((o) => o.id === w.against);
  const sides = mod?.sides ?? { w: 'White', b: 'Black' };
  const name = (color: Color, label: string) => (
    <input
      className="word-value" aria-label={label} placeholder={color === 'w' ? 'somebody' : 'somebody else'} maxLength={28} autoComplete="off"
      size={Math.max(8, (w.names[color] || 'somebody else').length)}
      value={w.names[color]} onChange={(e) => change({ names: { ...w.names, [color]: e.target.value } })}
    />
  );
  const lead = (
    <Word
      name="Your side"
      value={w.you === 'random' ? 'whichever side falls to me' : `${sides[w.you]}${w.you === 'w' ? ', who move first' : ''}`}
      options={[
        { value: 'w', label: `${sides.w}, who move first` }, { value: 'b', label: sides.b }, { value: 'random', label: 'whichever side falls to me' },
      ] as { value: Wish['you']; label: string }[]}
      onChange={(you) => change({ you })}
    />
  );
  const clock = (
    <Word
      name="Time" value={timeWords(w.timeControl)}
      options={(TIMES.some((t) => same(t, w.timeControl)) ? TIMES : [...TIMES, w.timeControl]).map((t) => ({ value: t, label: timeWords(t) }))}
      onChange={(timeControl) => change({ timeControl })}
    />
  );

  async function begin(e: React.FormEvent) {
    e.preventDefault();
    if (w.against !== 'far') return onBegin(w);
    setState('busy');
    try {
      const code = await createRoom({ timeControl: w.timeControl, color: w.you, world });
      onSave(w);
      rememberRoom(code);
      location.assign(inviteLink(code));
    } catch {
      setState('failed');
    }
  }

  return (
    <form className="invitation" onSubmit={begin} aria-label="Set up a game">
      <button type="button" className="invitation-back" onClick={onBack}>Put it back</button>
      <div className="invitation-body">
        <h1>{BLURBS[world].title}</h1>
        <p className="invitation-line">{BLURBS[world].line}</p>
        <div className="chairs" role="radiogroup" aria-label="Who sits across from you?">
          {OPPONENTS.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={w.against === o.id} className="chair" onClick={() => change({ against: o.id })}>
              <Face id={o.id} mood={w.against === o.id ? 'pleased' : 'calm'} />
              <span>{o.name}</span>
            </button>
          ))}
          <button type="button" role="radio" aria-checked={w.against === 'beside'} className="chair empty" onClick={() => change({ against: 'beside' })}>
            <svg viewBox="0 0 60 60" aria-hidden="true"><path d="M18 8v28M42 8v28M18 12h24M18 20h24M14 36h32M18 36v16M42 36v16" /></svg>
            <span>Someone beside you</span>
          </button>
          {ONLINE && (
            <button type="button" role="radio" aria-checked={w.against === 'far'} className="chair empty" onClick={() => change({ against: 'far' })}>
              <svg viewBox="0 0 60 60" aria-hidden="true"><path d="M8 18h44v28H8zM8 18l22 16 22-16" /></svg>
              <span>Someone far away</span>
            </button>
          )}
        </div>
        <p className="who">{opponent ? <>{opponent.intro} <em>{opponent.plays}</em></> : w.against === 'far' ? 'You get a link to send. The game waits until they sit down.' : 'One table, two chairs, one device.'}</p>
        <p className="sentence" ref={sentence}>
          {w.against === 'beside'
            ? <>{name('w', 'Name of the first player')} leads {sides.w}, {name('b', 'Name of the second player')} leads {sides.b}, and we have {clock}.</>
            : <>I lead {lead}, against {opponent?.name ?? 'a friend far away'}, and we have {clock}.</>}
          {w.against === 'far' && <> My friend knows me as {name('w', 'Your name')}.</>}
        </p>
        {state === 'failed' && <p role="alert">The post is not running just now. Please try again.</p>}
        {failed && <p role="alert">This world could not be fetched. <button type="button" className="action" onClick={onRetry}>Try again</button></p>}
        <div className="begin-bar"><button type="submit" className="action primary begin" autoFocus disabled={!mod || state === 'busy'}>
          {w.against === 'far' ? 'Write the invitation' : 'Begin'}
        </button>
          {/* On low screens the sentence starts below the edge; this says what it holds and leads there. */}
          <button type="button" className="begin-with" onClick={() => sentence.current?.scrollIntoView({ block: 'center' })}>
            {w.against === 'beside' ? `${w.names.w || 'Somebody'} and ${w.names.b || 'somebody else'}` : opponent?.name ?? 'A friend far away'}, {timeWords(w.timeControl)}
          </button>
        </div>
      </div>
    </form>
  );
}
