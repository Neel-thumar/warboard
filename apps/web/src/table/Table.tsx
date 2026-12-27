/** The dark table with three objects. The words are real buttons and stand on their own; the scene arrives behind them. */
import { WORLD_IDS, type WorldId } from '@chess/core';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MotionSetting } from '../state/storage';
import { CHAPTERS } from '../story/chapters';
import { BLURBS } from '../worlds/blurbs';
import { planFor, type Thing } from './scene/layout';
import type { TableScene } from './scene';
import './scene/table.css';

export type TableProps = {
  /** The object that was picked up, while its question is on screen. */
  held: WorldId | null;
  /** A game has begun: fade away. */
  gone: boolean;
  /** Hidden details found so far, as "world:secret". */
  found: string[];
  motion: MotionSetting;
  unfinished: { world: WorldId; resume(): void } | null;
  onTake(world: WorldId): void;
  onStory(): void;
};

const CALM = matchMedia('(prefers-reduced-motion: reduce)');
const pause = () => new Promise<void>((done) => setTimeout(done));
const size = () => ({ w: Math.max(280, innerWidth), h: Math.max(280, innerHeight) });

export function Table({ held, gone, found, motion, unfinished, onTake, onStory }: TableProps) {
  const [view, setView] = useState(size);
  const [stage, setStage] = useState<'words' | 'lit' | 'plain'>('words');
  const [cut, setCut] = useState(false);
  const [awake, setAwake] = useState<Thing | null>(null);
  const [calm, setCalm] = useState(CALM.matches);
  const host = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const scene = useRef<TableScene | null>(null);
  const plan = useMemo(() => planFor(view.w, view.h), [view]);
  const mode = motion ?? (calm ? 'calm' : 'full');
  const things: Thing[] = CHAPTERS.length ? [...WORLD_IDS, 'story'] : [...WORLD_IDS];
  const latest = useRef({ plan, mode, found, unfinished, held });
  latest.current = { plan, mode, found, unfinished, held };

  useEffect(() => {
    const change = () => setCalm(CALM.matches);
    let timer: ReturnType<typeof setTimeout>;
    // The table is laid again once the window has come to rest.
    const resize = () => { clearTimeout(timer); timer = setTimeout(() => setView((v) => { const n = size(); return n.w === v.w && n.h === v.h ? v : n; }), 120); };
    CALM.addEventListener('change', change);
    addEventListener('resize', resize);
    return () => { clearTimeout(timer); CALM.removeEventListener('change', change); removeEventListener('resize', resize); };
  }, []);

  /** Where the heading is, so that the scene can cut it into the wood at the same place. */
  const lettering = useCallback(() => {
    const el = title.current;
    if (!el) return null;
    const { plan: p } = latest.current, range = document.createRange();
    range.selectNodeContents(el);
    const g = document.createElement('canvas').getContext('2d')!, style = getComputedStyle(el);
    g.font = `400 ${p.title.size}px ${style.fontFamily}`;
    const m = g.measureText('Small Wars'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
    return { font: style.fontFamily, size: p.title.size, x: p.title.x, y: p.title.y, w: range.getBoundingClientRect().width, h: p.title.size, base: (p.title.size - up - down) / 2 + up };
  }, []);

  useEffect(() => {
    let off = false, made: TableScene | null = null;
    const fail = () => { if (!off) { made?.dispose(); scene.current = null; setCut(false); setStage('plain'); } };
    const begin = async () => {
      try {
        const [{ TableScene }] = await Promise.all([import('./scene'), document.fonts.load('400 40px "Young Serif"').catch(() => {})]);
        if (off || !host.current) return;
        const now = latest.current;
        performance.mark('table-begin');
        made = scene.current = new TableScene(host.current, now.plan, {
          motion: now.mode, found: now.found, unfinished: now.unfinished?.world ?? null,
          onShift: (px, ms) => { words.current?.style.setProperty('--slide', `${ms}ms`); if (words.current) words.current.style.transform = px ? `translateY(${-px}px)` : ''; },
          onReady: () => { if (off) return; performance.mark('table-lit'); setStage('lit'); setCut(true); },
          onLost: fail,
        });
        // In pieces, so that the words answer meanwhile.
        await made.built;
        if (off) return;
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
  }, []);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    scene.current?.layout(plan, lettering());
  }, [plan]);
  useEffect(() => scene.current?.update({ motion: mode, found, unfinished: unfinished?.world ?? null }), [mode, found, unfinished?.world]);
  useEffect(() => { scene.current?.attend(awake); }, [awake, stage]);
  useEffect(() => { if (gone) scene.current?.leave(); }, [gone]);

  // Picked up, or put back where it was: the keyboard returns to the same object.
  const was = useRef<WorldId | null>(null);
  useLayoutEffect(() => {
    const s = scene.current;
    if (held) { s?.take(held); setAwake(held); }
    else if (was.current) {
      s?.resume();
      s?.take(null);
      setAwake(null);
      if (document.activeElement === document.body) words.current?.querySelector<HTMLElement>(`[data-thing=${was.current}]`)?.focus({ preventScroll: true });
    }
    was.current = held;
  }, [held]);

  // Until somebody touches something, the objects stir by themselves, each once.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (touched || held || gone || stage !== 'lit') return;
    let i = 0, timer: ReturnType<typeof setTimeout>;
    const next = () => {
      setAwake(WORLD_IDS[i++]!);
      timer = setTimeout(() => { setAwake(null); if (i < WORLD_IDS.length) timer = setTimeout(next, 900); }, 3600);
    };
    timer = setTimeout(next, 1700);
    return () => clearTimeout(timer);
  }, [touched, held, gone, stage]);
  const wake = (t: Thing) => { setTouched(true); setAwake(t); };
  const sleep = (t: Thing) => { if (!latest.current.held) setAwake((a) => (a === t ? null : a)); };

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
    <main className={`table ${stage} ${cut ? 'cut' : ''} ${gone ? 'gone' : ''}`} inert={gone || !!held}>
      {stage !== 'plain' && <div className="table-scene" ref={host} />}
      <div className="table-words" ref={words} style={{ '--size': `${plan.title.size}px`, '--name': `${plan.s * (plan.tall ? 0.25 : 0.2)}px` } as React.CSSProperties}>
        <h1 ref={title} style={{ left: plan.title.x, top: plan.title.y }}>Small Wars</h1>
        {things.map((id) => {
          const hit = plan.hit[id], at = plan.words[id], story = id === 'story', open = unfinished?.world === id;
          const blurb = story ? null : BLURBS[id];
          return (
            <button
              key={id} type="button" data-thing={id} className={`thing ${id} ${awake === id ? 'awake' : ''}`}
              aria-label={blurb ? `${blurb.object}: ${blurb.title}. ${blurb.line}` : 'A spool of thread: a longer story, in chapters'}
              style={{ left: hit.x, top: hit.y, width: hit.w, height: hit.h }}
              onPointerEnter={() => wake(id)} onPointerDown={() => wake(id)} onPointerLeave={() => sleep(id)} onPointerCancel={() => sleep(id)}
              onFocus={() => wake(id)} onBlur={() => sleep(id)}
              onClick={() => (story ? onStory() : onTake(id))}
            >
              <span className={`thing-words ${at.right ? 'right' : ''}`} style={{ left: at.x - hit.x, top: at.y - hit.y, width: at.w, ...(at.right && { left: at.x - hit.x - at.w }) }}>
                {!open && <b><span>{blurb?.title ?? 'A longer story'}</span></b>}
                {blurb && !open && <span className="thing-line">{blurb.line}</span>}
              </span>
            </button>
          );
        })}
        {unfinished && (
          <button type="button" className="go-back" style={{ left: plan.words[unfinished.world].x, top: plan.words[unfinished.world].y }} onClick={unfinished.resume}>
            Go back to <b>{BLURBS[unfinished.world].title}</b>
          </button>
        )}
        <button type="button" className="handle" aria-label="The lamp: dim it or put it out" style={{ left: plan.chain.x - 24, top: 0, width: 48, height: Math.max(48, plan.chain.y + 14) }} {...chain} />
        <button type="button" className="handle" aria-label="A drawer" style={{ left: plan.drawer - plan.s * 1.1, top: plan.edge + 4, width: plan.s * 2.2, height: Math.max(44, plan.h - plan.edge) }} onClick={() => scene.current?.slide()} />
      </div>
    </main>
  );
}
