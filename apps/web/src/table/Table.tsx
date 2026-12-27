/** The dark table with the worlds on it, the second panel of the home page. The words are real buttons and stand on their own; the scene arrives behind them. */
import type { WorldId } from '@chess/core';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MotionSetting } from '../state/storage';
import { CHAPTERS } from '../story/chapters';
import { BLURBS, TABLE_WORLDS } from '../worlds/blurbs';
import { planFor, TODAY, type TableWorld, type Thing } from './scene/layout';
import type { Line, TableScene } from './scene';
import stillTall from './scene/still-tall.webp?inline';
import stillWide from './scene/still-wide.webp?inline';
import './scene/table.css';

export type TableProps = {
  /** The object that was picked up, while its question is on screen. */
  held: WorldId | null;
  /** A game has begun: fade away and rest. False again: come back out of the object. */
  gone: boolean;
  /** Hidden details found so far, as "world:secret". */
  found: string[];
  motion: MotionSetting;
  unfinished: { world: WorldId; resume(): void } | null;
  /** The last finished game. Its traces stay on the table until the next one ends. */
  last?: { world: WorldId; result: 'w' | 'b' | 'draw' };
  onTake(world: WorldId): void;
  onStory(): void;
  /** Somebody touched the chessboard's wood: back up to the first screen. */
  onBoard?(): void;
};

const CALM = matchMedia('(prefers-reduced-motion: reduce)');
const pause = () => new Promise<void>((done) => setTimeout(done));
const least = (w: number, h: number) => ({ w: Math.max(280, Math.round(w)), h: Math.max(280, Math.round(h)) });
const onTable = (id: WorldId | null | undefined): TableWorld | null => TABLE_WORLDS.find((x) => x === id) ?? null;
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const QUARREL = `a story in ${NUMBERS[CHAPTERS.length] ?? CHAPTERS.length} chapters`;
/** Once somebody has touched something, the objects need not show themselves again. */
let known = false;
/** On every visit somebody else is awake first. */
const ORDER = TABLE_WORLDS.map((_, i) => TABLE_WORLDS[(i + TODAY) % TABLE_WORLDS.length]!);

export function Table({ held: taken, gone, found, motion, unfinished: open, last, onTake, onStory, onBoard }: TableProps) {
  // The plain board has no object here: its games neither open nor mark anything on this table.
  const held = onTable(taken), rests = onTable(open?.world), unfinished = useMemo(() => (rests && open ? { world: rests, resume: open.resume } : null), [rests, open?.resume]);
  const root = useRef<HTMLElement>(null);
  // One guess for the first paint; from then on the panel's own size counts.
  const [view, setView] = useState(() => least(document.documentElement.clientWidth, innerHeight));
  /** Near enough to be built, and on screen right now. */
  const [near, setNear] = useState(false);
  const [seen, setSeen] = useState(false);
  const [stage, setStage] = useState<'words' | 'lit' | 'plain'>('words');
  const [cut, setCut] = useState(false);
  const [awake, setAwake] = useState<Thing | null>(null);
  const [calm, setCalm] = useState(CALM.matches);
  const host = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  /** The graphics card may drop the scene while a game is played: once, it is built again. */
  const [round, setRound] = useState(0);
  const words = useRef<HTMLDivElement>(null);
  const scene = useRef<TableScene | null>(null);
  const plan = useMemo(() => planFor(view.w, view.h), [view]);
  const mode = motion ?? (calm ? 'calm' : 'full');
  const played = !!last || !!unfinished || found.length > 0;
  const things: Thing[] = CHAPTERS.length ? [...TABLE_WORLDS, 'story'] : [...TABLE_WORLDS];
  const latest = useRef({ plan, mode, found, unfinished, held, gone, last, onBoard, seen });
  latest.current = { plan, mode, found, unfinished, held, gone, last, onBoard, seen };

  useEffect(() => {
    const change = () => setCalm(CALM.matches);
    CALM.addEventListener('change', change);
    return () => CALM.removeEventListener('change', change);
  }, []);
  useLayoutEffect(() => {
    const el = root.current!;
    let timer: ReturnType<typeof setTimeout>;
    const measure = () => setView((v) => {
      const n = least(el.clientWidth, el.clientHeight);
      // A phone's address bar comes and goes while the page scrolls: that is not worth laying the table again.
      return n.w === v.w && (n.h === v.h || (matchMedia('(pointer: coarse)').matches && Math.abs(n.h - v.h) < 100)) ? v : n;
    });
    measure();
    // The table is laid again once the window has come to rest.
    const size = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(measure, 120); });
    size.observe(el);
    const sight = new IntersectionObserver(([e]) => setSeen(e!.isIntersecting), { threshold: 0.01 });
    const soon = new IntersectionObserver(([e]) => { if (e!.isIntersecting) setNear(true); }, { rootMargin: '50% 0px' });
    sight.observe(el);
    soon.observe(el);
    // Nobody scrolls yet: the time is used.
    const idle = setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(() => setNear(true)) : setNear(true)), 2500);
    return () => { clearTimeout(timer); clearTimeout(idle); size.disconnect(); sight.disconnect(); soon.disconnect(); };
  }, []);

  /** Where the heading is, so that the scene can cut it into the wood at the same place. */
  const lettering = useCallback((): Line[] => {
    const el = title.current;
    if (!el) return [];
    const g = document.createElement('canvas').getContext('2d')!, at = latest.current.plan.title, style = getComputedStyle(el), px = parseFloat(style.fontSize), text = el.textContent!;
    g.font = `400 ${px}px ${style.fontFamily}`;
    const m = g.measureText(text), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
    return [{ text, font: style.fontFamily, size: px, x: at.x, y: at.y, w: m.width, h: px * 1.1, base: (px - up - down) / 2 + up }];
  }, []);

  useEffect(() => {
    if (!near) return;
    let off = false, made: TableScene | null = null;
    const lost = () => { if (off) return; if (round) fail(); else { setCut(false); setStage('words'); setRound(1); } };
    const fail = () => { if (!off) { made?.dispose(); scene.current = null; setCut(false); setStage('plain'); } };
    const begin = async () => {
      try {
        const [{ TableScene }] = await Promise.all([import('./scene'), document.fonts.load('400 40px "Young Serif"').catch(() => {})]);
        if (off || !host.current) return;
        performance.mark('table-begin');
        const built = await TableScene.make(host.current, () => latest.current.plan, () => ({
          motion: latest.current.mode, found: latest.current.found, unfinished: latest.current.unfinished?.world ?? null, last: latest.current.last ?? null,
          onShift: (px, ms) => { words.current?.style.setProperty('--slide', `${ms}ms`); if (words.current) words.current.style.transform = px ? `translateY(${-px}px)` : ''; },
          onReady: () => { if (off) return; performance.mark('table-lit'); setStage('lit'); setCut(true); },
          onLost: lost,
          onBoard: () => latest.current.onBoard?.(),
        }), () => off);
        if (!built) return;
        made = scene.current = built;
        // In pieces, so that the words answer meanwhile.
        await made.built;
        if (off) return;
        await made.carve(latest.current.plan, lettering());
        if (off) return;
        made.show(latest.current.seen);
        made.layout(latest.current.plan, lettering());
        await pause();
        if (!off) await made.start();
      } catch (e) {
        if (!off) console.warn('The table is shown without its scene.', e);
        fail();
      }
    };
    // First the words, painted; then everything else.
    const id = requestAnimationFrame(() => setTimeout(() => !off && void begin()));
    return () => { off = true; cancelAnimationFrame(id); made?.dispose(); scene.current = null; };
  }, [round, near]);
  useEffect(() => { scene.current?.show(seen); }, [seen]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    scene.current?.layout(plan, lettering());
  }, [plan]);
  useEffect(() => scene.current?.update({ motion: mode, found, unfinished: unfinished?.world ?? null, last: last ?? null }), [mode, found, unfinished?.world, last?.world, last?.result]);
  useEffect(() => { scene.current?.attend(awake); }, [awake, stage]);

  // Picked up, or put back where it was: the keyboard returns to the same object.
  const was = useRef<{ thing: TableWorld | null; gone: boolean }>({ thing: null, gone: false });
  useLayoutEffect(() => {
    const s = scene.current, before = was.current, thing = held ?? (gone ? before.thing ?? unfinished?.world ?? null : null);
    was.current = { thing, gone };
    if (held && !gone) { if (before.gone) s?.resume(); s?.take(held); setAwake(held); }
    else if (gone) { if (!before.gone) s?.leave(thing); }
    else if (before.gone || before.thing) {
      s?.back();
      setAwake(null);
      if (before.thing && document.activeElement === document.body) words.current?.querySelector<HTMLElement>(`[data-thing=${before.thing}]`)?.focus({ preventScroll: true });
    }
  }, [held, gone]);

  // Until somebody touches something, the objects stir by themselves, each once.
  const [touched, setTouched] = useState(known);
  useEffect(() => {
    if (touched || held || gone || !seen || stage !== 'lit') return;
    let i = 0, timer: ReturnType<typeof setTimeout>;
    const next = () => {
      setAwake(ORDER[i++]!);
      timer = setTimeout(() => { setAwake(null); if (i < ORDER.length) timer = setTimeout(next, 900); }, 3600);
    };
    timer = setTimeout(next, 1700);
    return () => clearTimeout(timer);
  }, [touched, held, gone, seen, stage]);
  const wake = (t: Thing) => { known = true; setTouched(true); setAwake(t); };
  const sleep = (t: Thing) => { if (!latest.current.held) setAwake((a) => (a === t ? null : a)); };

  // Large type, long words: nothing may leave the window or run into the next object's words.
  useLayoutEffect(() => {
    const box = words.current!;
    const fit = () => {
      if (box.closest('.plain')) return;
      const page = root.current!.getBoundingClientRect(), list = [...box.querySelectorAll<HTMLElement>('.thing-words, .go-back')];
      for (const el of list) el.style.translate = '';
      for (const el of list) {
        const r = el.getBoundingClientRect(), up = Math.min(0, page.bottom - 6 - r.bottom), left = Math.min(0, page.right - 8 - r.right), right = Math.max(0, page.left + 8 - r.left);
        if (up || left || right) el.style.translate = `${left || right}px ${up}px`;
      }
    };
    const watch = new ResizeObserver(fit);
    box.querySelectorAll('.thing-words, .go-back').forEach((el) => watch.observe(el));
    return () => watch.disconnect();
  }, [plan, stage, unfinished?.world]);

  // The pull chain: a press dims the lamp, a pull to the side sets it swinging.
  const pull = useRef<{ x: number; y: number; far: boolean } | null>(null);
  const chain = {
    onPointerDown(e: React.PointerEvent) { e.currentTarget.setPointerCapture(e.pointerId); pull.current = { x: e.clientX, y: e.clientY, far: false }; },
    onPointerMove(e: React.PointerEvent) {
      const p = pull.current;
      if (!p) return;
      const dx = (e.clientX - p.x) / 170, dy = (e.clientY - p.y) / 170;
      if (Math.hypot(dx, dy) > 0.06) p.far = true;
      if (p.far) scene.current?.tug(dx, dy, true);
    },
    onPointerUp() { if (pull.current?.far) scene.current?.tug(0, 0, false); },
    onPointerCancel() { scene.current?.tug(0, 0, false); pull.current = null; },
    onClick() { const far = pull.current?.far; pull.current = null; if (!far) scene.current?.pull(); },
  };

  return (
    <section ref={root} aria-label="The worlds" className={`table ${stage} ${plan.many ? 'many' : ''} ${plan.tall ? 'tall' : ''} ${cut ? 'cut' : ''} ${gone ? 'gone' : ''}`} inert={gone || !!held}>
      {stage !== 'plain' && <img className="table-still" src={plan.tall ? stillTall : stillWide} alt="" />}
      {stage !== 'plain' && <div className="table-scene" ref={host} key={round} />}
      <div className="table-words" ref={words} style={{ '--size': `${plan.title.size}px`, '--name': `${plan.name / 16}rem`, '--name-most': `${plan.tall ? Math.min(view.w * 0.092, view.h * 0.046) : Math.min(view.w * 0.034, view.h * 0.06)}px` } as React.CSSProperties}>
        <h2 ref={title} style={{ left: plan.title.x, top: plan.title.y }}>The worlds</h2>
        {!played && <p className="table-hint" style={{ left: plan.tag.x, top: plan.tag.y }}>Pick something up to play</p>}
        {things.map((id) => {
          const hit = plan.hit[id], at = plan.words[id], story = id === 'story', paused = unfinished?.world === id;
          const blurb = story ? null : BLURBS[id];
          return (
            <button
              key={id} type="button" data-thing={id} className={`thing ${id} ${awake === id ? 'awake' : ''}`}
              aria-label={blurb ? `${blurb.object}: ${blurb.title}. ${blurb.line}` : `A spool of thread: The Quarrel, ${QUARREL}`}
              style={{ left: hit.x, top: hit.y, width: hit.w, height: hit.h }}
              onPointerEnter={() => wake(id)} onPointerDown={() => wake(id)} onPointerLeave={() => sleep(id)} onPointerCancel={() => sleep(id)}
              onFocus={() => wake(id)} onBlur={() => sleep(id)}
              onClick={() => (story ? onStory() : onTake(id))}
            >
              <span className={`thing-words ${at.right ? 'right' : ''}`} style={{ left: at.x - hit.x, top: at.y - hit.y, width: at.w, ...(at.right && { left: at.x - hit.x - at.w }) }}>
                {!paused && <b><span>{blurb?.title ?? 'The Quarrel,'}</span><em aria-hidden="true"><i>{story ? 'Open' : 'Play'}</i></em></b>}
                {story && <span className="thing-what">{QUARREL}</span>}
                {blurb && !paused && <span className="thing-line">{blurb.line}</span>}
              </span>
            </button>
          );
        })}
        {unfinished && (
          <button type="button" className="go-back" style={{ left: plan.words[unfinished.world].x, top: plan.words[unfinished.world].y }} onClick={unfinished.resume}>
            Go back to <b>{BLURBS[unfinished.world].title}</b>
          </button>
        )}
        {last && <p className="sr-only">Beside the board lies the score sheet of the last game, {BLURBS[last.world].title}: {last.result === 'draw' ? 'a draw' : last.result === 'w' ? 'White won' : 'Black won'}.</p>}
        <button type="button" className="handle" aria-label="The lamp: dim it or put it out" style={{ left: plan.chain.x - 24, top: 0, width: 48, height: Math.max(48, plan.chain.y + 14) }} {...chain} />
        {onBoard && <button type="button" className="handle by-key" aria-label="The chessboard: back to the first page" style={{ left: Math.min(plan.board.x, plan.w - 120), top: plan.board.y - 60, width: 110, height: 56 }} onClick={onBoard} />}
        <button type="button" className="handle drawer" aria-label="A drawer" style={{ left: plan.drawer - plan.s * 1.1, top: plan.edge + 4, width: plan.s * 2.2, height: Math.max(44, plan.h - plan.edge) }} onClick={() => scene.current?.slide()} />
      </div>
    </section>
  );
}
