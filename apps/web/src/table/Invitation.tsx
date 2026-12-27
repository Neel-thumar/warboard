/** Setting up a game as one sentence. Every underlined word can be changed; "Begin" is always one tap away. */
import type { Color, TimeControl, WorldId } from '@chess/core';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ONLINE, createRoom, inviteLink, rememberRoom } from '../online/api';
import { Face, OPPONENTS, type OpponentId } from '../opponents';
import type { Wish } from '../state/storage';
import { BLURBS } from '../worlds/blurbs';
import type { Motion, WorldModule } from '../worlds/types';
import { useWide } from '../ui/useWide';
import { useInsets } from '../play/useInsets';
import { Waiting } from '../stage/Waiting';
import type { Way } from './Home';
import { frontInsets } from './Showcase';

const TIMES: (TimeControl | null)[] = [
  null,
  { minutes: 30, increment: 0 }, { minutes: 15, increment: 10 }, { minutes: 10, increment: 0 },
  { minutes: 5, increment: 3 }, { minutes: 3, increment: 2 }, { minutes: 1, increment: 0 },
];
const timeWords = (t: TimeControl | null) =>
  !t ? 'all the time in the world' : `${t.minutes} ${t.minutes === 1 ? 'minute' : 'minutes'} each${t.increment ? `, and ${t.increment} seconds a move` : ''}`;
/** The part of it that is underlined; the rest follows in the sentence. */
const timeWord = (t: TimeControl | null) => timeWords(t).split(',')[0]!;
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
  /** On the plain board the way to play was chosen already. */
  way: Way | null;
  motion: Motion | 'off';
  /** The world itself lies behind this page now; the table is no longer seen. */
  onCovered(): void;
};


/** How strong they are, in the words of a chess club. */
const LEVELS: Record<OpponentId, string> = { semolina: 'beginner', hortense: 'casual', undercroft: 'steady', tallow: 'strong', inch: 'strongest' };
const TITLES: Record<Way, string> = { solo: 'Play the computer', far: 'Invite a friend', beside: 'Pass and play' };

/** A word in the sentence that opens its alternatives right below. */
function Word<T>({ value, options, name, onChange }: { value: string; name: string; options: { value: T; label: string; here: boolean }[]; onChange(v: T): void }) {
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
    // The sheet scrolls, and cuts off whatever sticks out of it.
    const page = l.closest('.invitation-body')?.getBoundingClientRect();
    const bar = l.closest('form')?.querySelector('.begin-bar')?.getBoundingClientRect();
    const below = (bar?.top ?? innerHeight) - word.bottom - 8, above = word.top - Math.max(0, page?.top ?? 0) - 8;
    const up = below < l.offsetHeight && above > below;
    l.style.cssText = `max-height:${Math.max(120, up ? above : below)}px;${up ? 'top:auto;bottom:100%;' : ''}`;
    const r = l.getBoundingClientRect();
    l.style.marginLeft = `${Math.min(0, Math.min(innerWidth, page?.right ?? innerWidth) - 12 - r.right)}px`;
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
              key={o.label} type="button" role="option" aria-selected={o.here} tabIndex={-1}
              onClick={() => { onChange(o.value); setOpen(false); }}
            >{o.label}</button>
          ))}
        </span>
      )}
    </span>
  );
}

export function Invitation({ world, mod, failed, wish, onRetry, onSave, onBegin, onBack, way, motion, onCovered }: Props) {
  const known = [...OPPONENTS.map((o) => o.id), 'beside', ...(ONLINE ? ['far'] : [])];
  const [w, setWish] = useState<Wish>({ ...wish, against: way && way !== 'solo' ? way : known.includes(wish.against) && !(way && ['beside', 'far'].includes(wish.against)) ? wish.against : OPPONENTS[0]!.id });
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const page = useRef<HTMLFormElement>(null);
  const beside = useWide();
  const measured = useInsets(page, false, `${!!mod}${beside}`);
  // The board of the first page stays where it is while the question is asked over it.
  const front = way ? frontInsets.current : null;
  const insets = front ? { ...front, right: Math.max(front.right, measured.right) } : measured;
  // The camera first falls into the object on the table; then the world itself is there.
  const [seen, setSeen] = useState(false);
  const [shown, setShown] = useState(!!way);
  useEffect(() => {
    if (!seen) return;
    const show = setTimeout(() => setShown(true), Math.max(0, (motion === 'full' ? 1000 : 250) - (performance.now() - taken.current)));
    return () => clearTimeout(show);
  }, [seen]);
  const taken = useRef(performance.now());
  useEffect(() => {
    if (!shown) return;
    const covered = setTimeout(onCovered, 520);
    return () => clearTimeout(covered);
  }, [shown]);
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
      value={w.you === 'random' ? 'whichever side falls to me' : sides[w.you]}
      options={[
        { value: 'w', label: `${sides.w}, who move first` }, { value: 'b', label: sides.b }, { value: 'random', label: 'whichever side falls to me' },
      ].map((o) => ({ ...o, here: o.value === w.you })) as { value: Wish['you']; label: string; here: boolean }[]}
      onChange={(you) => change({ you })}
    />
  );
  const clock = (
    <Word
      name="Time" value={timeWord(w.timeControl)}
      options={(TIMES.some((t) => same(t, w.timeControl)) ? TIMES : [...TIMES, w.timeControl]).map((t) => ({ value: t, label: timeWords(t), here: same(t, w.timeControl) }))}
      onChange={(timeControl) => change({ timeControl })}
    />
  );

  const more = timeWords(w.timeControl).slice(timeWord(w.timeControl).length);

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
    <form ref={page} className={`invitation ${shown ? 'shown' : ''} ${way ? 'plain' : ''}`} onSubmit={begin} aria-label="Set up a game">
      {mod && (
        <Waiting
          mod={mod} insets={insets} side={w.you === 'b' && w.against !== 'beside' ? 'b' : 'w'}
          motion={motion === 'full' ? 'full' : 'calm'} still={motion === 'off'} onSeen={() => setSeen(true)}
        />
      )}
      <button type="button" className="invitation-back" onClick={onBack}>{way ? 'Back' : 'Back to the table'}</button>
      {(mod || failed) && <div className="invitation-body" data-edge={beside ? 'right' : 'bottom'}>
        <h1>{way ? TITLES[way] : BLURBS[world].title}</h1>
        {!way && <p className="invitation-line">{BLURBS[world].line}</p>}
        {(!way || way === 'solo') && <div className="chairs" role="radiogroup" aria-label="Who sits across from you?">
          {OPPONENTS.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={w.against === o.id} className="chair" onClick={() => change({ against: o.id })}>
              <Face id={o.id} mood={w.against === o.id ? 'pleased' : 'calm'} />
              <span>{o.name}{way && <small>{LEVELS[o.id]}</small>}</span>
            </button>
          ))}
          {!way && <button type="button" role="radio" aria-checked={w.against === 'beside'} className="chair empty" onClick={() => change({ against: 'beside' })}>
            <svg viewBox="0 0 60 60" aria-hidden="true"><path d="M18 8v28M42 8v28M18 12h24M18 20h24M14 36h32M18 36v16M42 36v16" /></svg>
            <span>Someone beside you</span>
          </button>}
          {ONLINE && !way && (
            <button type="button" role="radio" aria-checked={w.against === 'far'} className="chair empty" onClick={() => change({ against: 'far' })}>
              <svg viewBox="0 0 60 60" aria-hidden="true"><path d="M8 18h44v28H8zM8 18l22 16 22-16" /></svg>
              <span>Someone far away</span>
            </button>
          )}
        </div>}
        <p className="who">{opponent ? <>{!way && opponent.intro} <em>{opponent.plays}</em></> : w.against === 'far' ? 'You get a link to send. The game waits until they sit down.' : 'One table, two chairs, one device.'}</p>
        <p className="sentence" ref={sentence}>
          {w.against === 'beside'
            ? <>{name('w', 'Name of the first player')} {way ? 'plays' : 'leads'} {sides.w}, {name('b', 'Name of the second player')} {way ? 'plays' : 'leads'} {sides.b}, and we have {clock}{more}.</>
            : <>I {way ? 'play' : 'lead'} {lead}{w.you === 'w' && ', who move first'}, against {opponent?.name ?? 'a friend far away'}, and we have {clock}{more}.</>}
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
      </div>}
    </form>
  );
}
