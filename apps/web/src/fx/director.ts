import { ShuffleBag } from '@chess/core';
/**
 * Turns cues from core into WAAPI animations, particles and sound. Imperative on purpose:
 * nothing here causes a React render. Everything it starts is tracked so finishAll can end it.
 */
import {
  createBags, planCues, SETTLE_MS, SIDE_METAL, strikeStyle,
  type CaptureStyle, type Color, type Cue, type MoveEvent, type PieceSymbol, type Result, type Square,
} from '@chess/core';
import type { AudioEngine, Director, DirectorHost } from '../contract';
import { travelFrames } from './motions';
import { Particles } from './particles';

/** Module level, so shuffle bags carry over between games in one session. */
const bags = createBags();

const GOLD = '#ffce5c';
const DUST = '#d8c4a0';
const STEEL = '#fff4d6';
const DANGER = '#ff5a45';
/** Size of one square as a board fraction. */
const SQ = 0.125;
const PIECE_WORD: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const COLOR_WORD: Record<Color, string> = { w: 'White', b: 'Black' };
const DRAW_WORD: Partial<Record<Result['reason'], string>> = {
  stalemate: 'Stalemate', repetition: 'Draw by repetition', 'fifty-move': 'Draw by the fifty-move rule',
  material: 'Draw: too little to fight with', agreement: 'Draw agreed', resign: 'Draw', timeout: 'Draw',
};

type Point = { x: number; y: number };
type Mode = 'epic' | 'calm' | 'still' | 'off';

// The opening march differs from one game to the next.
const marches = new ShuffleBag<(file: number) => number>([
  (file) => file,
  (file) => 7 - file,
  (file) => Math.abs(file - 3.5) * 1.8,
  (file) => (3.5 - Math.abs(file - 3.5)) * 1.8,
]);

export function createDirector(host: DirectorHost, audio: AudioEngine): Director {
  const anims = new Set<Animation>();
  /** Poses that outlive their animation (a toppled king). */
  const holds = new Set<Animation>();
  const nodes = new Set<Element>();
  const timers = new Map<number, { run: () => void; flush: boolean }>();
  const particles = new Particles(() => host.canvas());

  let lastEvent: MoveEvent | undefined;
  let lastResult: Result | undefined;
  let lastPly = 0;
  let moveDoneAt = 0;
  let resultUntil = 0;
  const shown = new Set<string>();
  const checks: Record<Color, number> = { w: 0, b: 0 };
  /** The art of the last selected piece, so a promoting pawn can still look like a pawn. */
  let selected: { id: string; art: Node } | undefined;

  /** 'still' is reduced motion: fades and short glides. */
  const mode = (): Mode => {
    const level = host.level();
    return level === 'off' ? 'off' : host.motionAllowed() ? level : 'still';
  };
  const moving = () => mode() === 'epic' || mode() === 'calm';

  // ---------- tracked primitives ----------
  function after(ms: number, run: () => void, flush = false) {
    if (ms <= 0) return run();
    const id = window.setTimeout(() => {
      timers.delete(id);
      run();
    }, ms);
    timers.set(id, { run, flush });
  }

  function anim(el: Element | null | undefined, frames: Keyframe[], options: KeyframeAnimationOptions, done?: () => void) {
    if (!el) return;
    const a = el.animate(frames, options);
    anims.add(a);
    a.onfinish = () => {
      anims.delete(a);
      done?.();
    };
    return a;
  }

  function hold(el: Element | null, frames: Keyframe[], options: KeyframeAnimationOptions) {
    if (el) holds.add(el.animate(frames, { ...options, fill: 'both' }));
  }

  function releaseHolds() {
    for (const a of holds) a.cancel();
    holds.clear();
  }

  /** `flush` runs what the player should still hear and read (the move's sound and banner). */
  function stopEffects(flush: boolean) {
    const pending = [...timers];
    timers.clear();
    for (const [id, timer] of pending) {
      window.clearTimeout(id);
      if (flush && timer.flush) timer.run();
    }
    for (const a of anims) a.cancel();
    anims.clear();
    for (const node of nodes) node.remove();
    nodes.clear();
    particles.clear();
  }

  // ---------- overlay elements ----------
  /** An invisible element centred on a point; it shows only while animated, then is removed. */
  function element(className: string, at: Point, w: number, h = w): HTMLDivElement | undefined {
    const overlay = host.overlay();
    if (!overlay) return;
    const el = document.createElement('div');
    el.className = `fx-el ${className}`;
    Object.assign(el.style, {
      left: `${(at.x - w / 2) * 100}%`,
      top: `${(at.y - h / 2) * 100}%`,
      width: `${w * 100}%`,
      height: `${h * 100}%`,
    });
    overlay.append(el);
    nodes.add(el);
    return el;
  }

  function show(el: HTMLElement | undefined, frames: Keyframe[], duration: number, delay = 0, easing = 'linear') {
    if (!el) return;
    const remove = () => {
      el.remove();
      nodes.delete(el);
    };
    anim(el, frames, { duration, delay, easing }, remove);
  }

  const artOf = (id: string) => host.motion(id)?.querySelector('.art') ?? null;

  function copy(art: Node | null, at: Point): HTMLDivElement | undefined {
    if (!art) return;
    const el = element('fx-piece', at, SQ);
    el?.append(art.cloneNode(true));
    return el;
  }

  function goldRing(at: Point, delay: number, ms = 500, color = GOLD) {
    const el = element('fx-ring', at, SQ * 1.5);
    if (el) el.style.color = color;
    show(el, [
      { opacity: 0, transform: 'scale(.4)' },
      { opacity: 1, transform: 'scale(.85)', offset: 0.25 },
      { opacity: 0, transform: 'scale(1.25)' },
    ], ms, delay, 'ease-out');
  }

  function burst(
    type: 'spark' | 'shard' | 'dust' | 'ember', at: Point, count: number, color: string,
    { delay = 0, speed = 0.4, size = 0.01, life = 300, g = 0, up = 0, edge = '' } = {},
  ) {
    const turn = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const angle = turn + (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const v = speed * (0.5 + Math.random() * 0.7);
      particles.spawn({
        type, color, delay, g, edge: edge || undefined,
        x: at.x, y: at.y,
        vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - up,
        size: size * (0.7 + Math.random() * 0.6),
        life: life * (0.75 + Math.random() * 0.25),
        spin: (Math.random() - 0.5) * 14,
      });
    }
  }

  const ring = (at: Point, delay: number, radius: number, color: string, life = 280) =>
    particles.spawn({ type: 'ring', x: at.x, y: at.y, size: radius, color, delay, life });

  const dust = (at: Point, delay: number, count: number) =>
    burst('dust', { x: at.x, y: at.y + SQ * 0.35 }, count, DUST, { delay, speed: 0.22, size: 0.014, life: 260 });

  function slashArc(at: Point, delay: number) {
    const angle = -35 + Math.random() * 12;
    show(element('fx-slash', at, SQ * 1.5, SQ * 0.14), [
      { opacity: 0, transform: `rotate(${angle}deg) scaleX(.1)` },
      { opacity: 1, transform: `rotate(${angle}deg) scaleX(1)`, offset: 0.35 },
      { opacity: 0, transform: `rotate(${angle}deg) scaleX(1.15) scaleY(.3)` },
    ], 200, delay, 'ease-out');
  }

  const shards = (at: Point, color: Color, delay: number) =>
    burst('shard', at, 14, SIDE_METAL[color].body, {
      delay, speed: 0.4, size: 0.012, life: 340, g: 1.6, up: 0.18, edge: SIDE_METAL[color].outline,
    });

  function shake(px: number, ms: number, delay: number) {
    const move = (x: number, y: number) => ({ transform: `translate(${x}px, ${y}px)` });
    anim(host.frame(), [move(0, 0), move(px, -px * 0.6), move(-px * 0.8, px * 0.5), move(px * 0.5, px * 0.3), move(-px * 0.3, -px * 0.2), move(0, 0)],
      { duration: ms, delay });
  }

  function dim(ms: number, delay: number, depth = 0.24) {
    show(element('fx-dim', { x: 0.5, y: 0.5 }, 1), [{ opacity: 0 }, { opacity: depth, offset: 0.35 }, { opacity: 0 }], ms, delay);
  }

  function flag(at: Point, color: string, lower: boolean, delay = 0, ms = 1150) {
    const el = element('fx-flag', at, SQ * 1.1, SQ * 2);
    if (el) el.style.color = color;
    const still = mode() === 'still';
    const from = still ? 'none' : lower ? 'translateY(-35%)' : 'scaleY(0)';
    const to = still || !lower ? 'none' : 'translateY(30%)';
    show(el, [
      { opacity: 0, transform: from },
      { opacity: 0.92, transform: still || !lower ? 'none' : 'translateY(-10%)', offset: 0.25 },
      { opacity: 0.92, transform: to, offset: 0.8 },
      { opacity: 0, transform: to },
    ], ms, delay, 'ease-out');
  }

  // ---------- the move ----------
  function travel(cue: Extract<Cue, { kind: 'travel' }>, event: MoveEvent) {
    const motion = host.motion(cue.id);
    if (!motion) return;
    const m = mode();
    const from = host.center(cue.from);
    const to = host.center(cue.to);
    const dx = (from.x - to.x) * 800;
    const dy = (from.y - to.y) * 800;
    const full = m === 'epic' || m === 'calm';
    const path = travelFrames({ ...cue, dx, dy, strike: cue.strike, style: full ? 'full' : 'glide' });

    // A promoting pawn travels as a pawn; the new piece forms afterwards (see `column`).
    if (event.promotion && cue.id === event.id && full && selected?.id === cue.id) {
      const ghost = copy(selected.art, to);
      if (ghost) {
        // A wrapper takes the motion: tabletop mode rotates .art, which would turn the path around.
        const body = document.createElement('div');
        body.className = 'fx-body';
        body.append(...ghost.childNodes);
        ghost.append(body);
        const arrive = cue.strike ? path.duration - SETTLE_MS : cue.ms;
        show(ghost, [{ opacity: 1 }, { opacity: 1 }], arrive + 220);
        anim(body, path.frames, { duration: path.duration, fill: 'forwards' });
        anim(body, [{ scale: '1', opacity: 1 }, { scale: '0.3', opacity: 0 }], { duration: 220, delay: arrive, fill: 'forwards' });
        anim(motion, [{ opacity: 0 }, { opacity: 0 }], { duration: arrive + 180 });
        anim(motion, path.frames.map(({ offset, transform }) => ({ offset, transform })), { duration: path.duration });
        return;
      }
    }

    // Keep the mover above whatever it passes.
    anim(motion.parentElement, [{ zIndex: 4 }, { zIndex: 4 }], { duration: path.duration });
    anim(motion, path.frames, { duration: path.duration });
    if (m !== 'epic') return;

    const lead = cue.strike ? 70 : 0;
    const landed = lead + cue.ms + (cue.strike ? 60 : 0);
    if (cue.piece === 'r') {
      if (cue.variant === 1) {
        for (let i = 1; i < 4; i++) {
          const at = { x: from.x + ((to.x - from.x) * i) / 4, y: from.y + ((to.y - from.y) * i) / 4 };
          dust(at, lead + (cue.ms * i) / 5, 2);
        }
      }
      dust(to, landed, 8);
    } else if (cue.piece === 'n') {
      dust(to, landed, 5);
    } else if (cue.piece === 'b' && cue.variant === 1) {
      for (let i = 1; i <= 2; i++) {
        const after = copy(artOf(cue.id), to);
        show(after, [
          { opacity: 0.45 / i, transform: `translate(${dx}%, ${dy}%)` },
          { opacity: 0.25 / i, transform: `translate(${dx * 0.3}%, ${dy * 0.3}%)`, offset: 0.7 },
          { opacity: 0, transform: 'translate(0%, 0%)' },
        ], cue.ms, lead + i * 35);
      }
    } else if (cue.piece === 'q') {
      if (cue.variant === 0) {
        for (let i = 0; i < 9; i++) {
          const t = i / 9;
          burst('spark', { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * SQ * 0.2 },
            2, GOLD, { delay: lead + cue.ms * t, speed: 0.1, size: 0.008, life: 220 });
        }
      } else {
        particles.spawn({ type: 'line', x: from.x, y: from.y, x2: to.x, y2: to.y, size: 0.022, color: host.banner(event.color), delay: lead + cue.ms * 0.2, life: cue.ms * 0.8 });
        burst('spark', from, 6, STEEL, { delay: lead + cue.ms * 0.15, life: 200, speed: 0.25 });
        burst('spark', to, 8, STEEL, { delay: lead + cue.ms * 0.75, life: 220 });
      }
    }
  }

  function impact(cue: Extract<Cue, { kind: 'impact' }>, event: MoveEvent) {
    const color: Color = event.color === 'w' ? 'b' : 'w';
    const slot = host.motion(cue.victim)?.parentElement;
    const at = host.center(cue.square);
    const delay = cue.at;
    // The victim is already hidden by the board; keep it visible until it is struck.
    const stay = () => delay > 0 && anim(slot, [{ opacity: 1 }, { opacity: 1 }], { duration: delay });
    if (mode() === 'off') return;

    if (cue.style === 'fade' || cue.style === 'puff') {
      anim(slot, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, delay, fill: 'backwards' });
      if (cue.style === 'puff') dust(at, delay, 6);
    } else {
      stay();
      const art = artOf(cue.victim);
      if (cue.enPassant && cue.style !== 'slash') slashArc(at, Math.max(0, delay - 60));
      if (cue.style === 'slash') {
        slashArc(at, cue.enPassant ? Math.max(0, delay - 60) : delay);
        const halves = [
          ['polygon(0 0, 100% 0, 100% 34%, 0 70%)', 'translate(-18%, -24%) rotate(-16deg)'],
          ['polygon(0 70%, 100% 34%, 100% 100%, 0 100%)', 'translate(16%, 20%) rotate(12deg)'],
        ] as const;
        for (const [clipPath, end] of halves) {
          const half = copy(art, at);
          if (!half) continue;
          half.style.clipPath = clipPath;
          show(half, [{ opacity: 1, transform: 'none' }, { opacity: 0.9, offset: 0.4 }, { opacity: 0, transform: end }], 250, delay, 'ease-out');
        }
        burst('spark', at, 7, STEEL, { delay, speed: 0.55, life: 220 });
      } else if (cue.style === 'shatter') {
        show(copy(art, at), [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.2)' }], 110, delay);
        shards(at, color, delay);
        ring(at, delay, SQ * 0.55, STEEL, 200);
      } else {
        const side = Math.random() < 0.5 ? -1 : 1;
        show(copy(art, at), [
          { opacity: 1, transform: 'none' },
          { opacity: 0.9, transform: `translate(${side * 12}%, 14%) rotate(${side * 82}deg)`, offset: 0.55 },
          { opacity: 0, transform: `translate(${side * 14}%, 40%) rotate(${side * 90}deg) scale(.7)` },
        ], 260, delay, 'ease-in');
        ring(at, delay, SQ * 0.8, STEEL);
        dust(at, delay, 10);
      }
    }

    if (cue.upset && moving()) {
      goldRing(at, delay, 450);
      if (mode() === 'epic') burst('ember', at, 6, GOLD, { delay, speed: 0.18, up: 0.2, size: 0.007, life: 380 });
    }
    if (cue.spark) {
      show(element('fx-star', at, SQ * 1.5), [
        { opacity: 0, transform: 'scale(.3) rotate(0deg)' },
        { opacity: 1, transform: 'scale(1) rotate(40deg)', offset: 0.35 },
        { opacity: 0, transform: 'scale(1.2) rotate(80deg)' },
      ], 320, delay);
    }
  }

  /** The fallen flies off the captor's edge of the board, towards their tray. */
  function trophy(cue: Extract<Cue, { kind: 'trophy' }>, event: MoveEvent) {
    const at = host.center(cue.square);
    const home = host.center(event.color === 'w' ? 'e1' : 'e8').y > 0.5 ? 1.06 : -0.06;
    show(copy(artOf(cue.victim), at), [
      { opacity: 0, transform: 'translate(0%, 0%) scale(.6)' },
      { opacity: 0.95, transform: `translate(0%, ${(home - at.y) * 200}%) scale(.55)`, offset: 0.25 },
      { opacity: 0, transform: `translate(0%, ${(home - at.y) * 800}%) scale(.35)` },
    ], cue.ms, cue.at, 'ease-in');
  }

  function column(cue: Extract<Cue, { kind: 'column' }>, event: MoveEvent) {
    const at = host.center(cue.square);
    const banner = host.banner(event.color);
    const beam = element('fx-column', { x: at.x, y: at.y - SQ }, SQ, SQ * 3);
    show(beam, [
      { opacity: 0, transform: 'scaleX(.3)' },
      { opacity: 0.85, transform: 'scaleX(1)', offset: 0.17 },
      { opacity: 0.7, transform: 'scaleX(.9)', offset: 0.6 },
      { opacity: 0, transform: 'scaleX(.2)' },
    ], cue.ms, cue.at);
    if (!moving()) return;
    anim(artOf(cue.id), [
      { opacity: 0, transform: 'scale(.3)' },
      { opacity: 1, transform: 'scale(1.18)', offset: 0.65 },
      { opacity: 1, transform: 'scale(1)' },
    ], { duration: 320, delay: cue.at + 180, fill: 'backwards', easing: 'ease-out' });
    goldRing(at, cue.at + 350, 350, banner);
    if (mode() !== 'epic') return;
    for (let i = 0; i < 14; i++) {
      particles.spawn({
        type: 'ember', color: i % 3 ? GOLD : banner,
        x: at.x + (Math.random() - 0.5) * SQ * 0.9, y: at.y + SQ * 0.35,
        vy: -0.2 - Math.random() * 0.2, size: 0.006, delay: cue.at + i * 22, life: 380,
      });
    }
  }

  function castleArc(cue: Extract<Cue, { kind: 'castleArc' }>) {
    const a = host.center(cue.from);
    const b = host.center(cue.to);
    const el = element('fx-arc', { x: (a.x + b.x) / 2, y: a.y - SQ * 0.15 }, Math.abs(a.x - b.x) + SQ, SQ * 1.3);
    if (!el) return;
    el.innerHTML =
      '<svg viewBox="0 0 100 50" preserveAspectRatio="none"><path d="M3 48C10 -12 90 -12 97 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
    show(el, [
      { opacity: 0, transform: 'scale(.6)' },
      { opacity: 1, transform: 'scale(1)', offset: 0.4 },
      { opacity: 0, transform: 'scale(1.1)' },
    ], cue.ms, cue.at, 'ease-out');
  }

  function checkLines(cue: Extract<Cue, { kind: 'checkLines' }>) {
    const king = host.center(cue.king);
    const still = mode() === 'still';
    for (const square of cue.from) {
      const from = host.center(square);
      particles.spawn({ type: 'line', x: from.x, y: from.y, x2: king.x, y2: king.y, size: 0.013, color: DANGER, delay: cue.at, life: cue.ms, still });
    }
    ring(king, cue.at + (still ? 0 : cue.ms * 0.25), SQ * 0.8, DANGER, cue.ms * 0.75);
  }

  function run(cue: Cue, event: MoveEvent) {
    switch (cue.kind) {
      case 'travel':
        return travel(cue, event);
      case 'sound':
        return after(cue.at, () => audio.play(cue.sound, { army: host.army(event.color), piece: cue.piece }), true);
      case 'banner':
        return after(cue.at, () => host.announce(cue.text, cue.square, cue.ms), true);
      case 'impact':
        return impact(cue, event);
      case 'trophy':
        return trophy(cue, event);
      case 'shake':
        return shake(cue.px, cue.ms, cue.at);
      case 'dim':
        return dim(cue.ms, cue.at);
      case 'castleArc':
        return castleArc(cue);
      case 'checkLines':
        return checkLines(cue);
      case 'column':
        return column(cue, event);
      case 'goldRing':
        return goldRing(host.center(cue.square), cue.at, cue.ms);
    }
  }

  function newGame() {
    shown.clear();
    checks.w = checks.b = 0;
    lastResult = undefined;
    resultUntil = moveDoneAt = 0;
  }

  // ---------- endings ----------
  /** Where a piece stands, read from the screen (resign and timeout carry no square). */
  function pointOf(id: string | null): Point | null {
    const slot = id ? host.motion(id)?.parentElement : null;
    const overlay = host.overlay();
    if (!slot || !overlay) return null;
    const a = slot.getBoundingClientRect();
    const b = overlay.getBoundingClientRect();
    return b.width ? { x: (a.left + a.width / 2 - b.left) / b.width, y: (a.top + a.height / 2 - b.top) / b.height } : null;
  }

  function mate(result: Result, loserKing: string | null, winners: string[], wait: number) {
    const m = mode();
    const winner = result.winner!;
    const event = lastEvent?.end ? lastEvent : undefined;
    const piece: PieceSymbol = event?.promotion ?? event?.piece ?? 'q';
    const square: Square | null = event?.check?.king ?? null;
    const king = square ? host.center(square) : (pointOf(loserKing) ?? { x: 0.5, y: 0.5 });
    const banner = host.banner(winner);

    // The cue opens with its own 300 ms of silence.
    after(wait, () => {
      audio.stopAll();
      audio.play('mate', { army: host.army(winner), piece });
    });
    const feat = event?.feats.find((f) => f === 'smotheredMate' || f === 'castleMate' || f === 'pawnMate' || f === 'knightMate');
    const title = feat ? `Checkmate. ${bags.banners[feat].next()}` : event ? `Checkmate by the ${PIECE_WORD[piece]}` : 'Checkmate';
    after(wait + (m === 'off' ? 0 : 900), () => host.announce(title, square, 1500), true);
    if (m === 'off') return 900;

    const fallen = loserKing ? host.motion(loserKing) : null;
    if (m === 'still') {
      hold(fallen, [{ opacity: 1 }, { opacity: 0.4 }], { duration: 500, delay: wait + 300 });
      return 1500;
    }

    const strike = wait + 300;
    const style: CaptureStyle = strikeStyle(piece);
    const side = king.x < 0.5 ? 1 : -1;
    dim(1600, wait, 0.3);
    if (style === 'slash') slashArc(king, strike);
    else if (style === 'shatter') {
      if (m === 'epic') shards(king, winner, strike);
      ring(king, strike, SQ, STEEL);
    } else {
      ring(king, strike, SQ * 1.6, STEEL, 420);
      dust(king, strike, 10);
    }
    goldRing(king, strike, 600, banner);
    if (m === 'epic') shake(6, 250, strike);
    anim(fallen?.parentElement, [{ zIndex: 4 }, { zIndex: 4 }], { duration: wait + 2400 });
    hold(fallen, [
      { transform: 'rotate(0deg)', easing: 'ease-in' },
      { transform: `rotate(${-side * 7}deg)`, offset: 0.25, easing: 'ease-in' },
      { transform: `translateY(12%) rotate(${side * 84}deg) scale(.72)`, offset: 0.75, easing: 'ease-out' },
      { transform: `translateY(12%) rotate(${side * 74}deg) scale(.72)`, offset: 0.87, easing: 'ease-in' },
      { transform: `translateY(12%) rotate(${side * 80}deg) scale(.72)` },
    ], { duration: 750, delay: strike });
    if (m === 'epic') dust({ x: king.x + side * SQ * 0.5, y: king.y }, strike + 560, 8);

    // The winners rise in a wave that spreads from the fallen king.
    winners
      .map((id) => ({ id, at: pointOf(id) }))
      .filter((w) => w.at)
      .sort((a, b) => Math.hypot(a.at!.x - king.x, a.at!.y - king.y) - Math.hypot(b.at!.x - king.x, b.at!.y - king.y))
      .forEach(({ id }, i) => {
        anim(host.motion(id), [
          { transform: 'none' },
          { transform: 'translateY(-14%) scale(1.06)', offset: 0.4 },
          { transform: 'translateY(2%) scale(1.03, .96)', offset: 0.75 },
          { transform: 'none' },
        ], { duration: 420, delay: wait + 800 + i * 55, easing: 'ease-in-out' });
      });

    for (let i = 0; i < 40; i++) {
      particles.spawn({
        type: i % 4 ? 'ember' : 'shard', color: i % 3 ? banner : GOLD,
        x: Math.random(), y: -0.08 + Math.random() * 0.2,
        vx: (Math.random() - 0.5) * 0.15, vy: 0.2 + Math.random() * 0.3, spin: 6,
        size: 0.007 + Math.random() * 0.005, delay: wait + 900 + Math.random() * 500, life: 1000,
      });
    }
    // Only the last embers are still falling after this.
    return 2000;
  }

  function otherEnding(result: Result, loserKing: string | null, wait: number) {
    const m = mode();
    const loser: Color | null = result.winner && (result.winner === 'w' ? 'b' : 'w');
    after(wait, () => audio.play(loser ? 'defeat' : 'draw', { army: host.army(loser ?? 'w') }), true);
    const text = !loser
      ? (DRAW_WORD[result.reason] ?? 'Draw')
      : result.reason === 'timeout'
        ? `${COLOR_WORD[loser]} is out of time`
        : `${COLOR_WORD[loser]} resigns`;
    after(wait, () => host.announce(text, null, 1200), true);
    if (m === 'off') return 400;
    if (loser) {
      const at = pointOf(loserKing) ?? { x: 0.5, y: 0.5 };
      // The banner sinks over the king, which stays upright.
      flag({ x: at.x, y: Math.min(Math.max(at.y - SQ, SQ), 1 - SQ) }, host.banner(loser), true, wait);
      if (moving()) dim(900, wait);
    } else {
      // Both banners lower together.
      flag({ x: 0.28, y: 0.45 }, host.banner('w'), true, wait);
      flag({ x: 0.72, y: 0.45 }, host.banner('b'), true, wait);
    }
    return 1200;
  }

  // ---------- public ----------
  return {
    play(event, options) {
      if (event === lastEvent) return;
      if (event.ply <= lastPly) newGame();
      lastEvent = event;
      lastPly = event.ply;
      // Fast players: the previous move ends at once, nothing queues.
      stopEffects(true);
      releaseHolds();
      resultUntil = 0;

      const m = mode();
      particles.cap = m === 'calm' ? 30 : 80;
      checks[event.color] = event.check ? checks[event.color] + 1 : 0;
      const cues = planCues(event, host.level(), Math.random, {
        bags, shown, dropped: options?.dropped, reduced: m === 'still', checkStreak: checks[event.color],
      });
      for (const cue of cues) run(cue, event);

      // A dropped piece has already travelled: just the landing.
      if (options?.dropped && moving()) {
        anim(host.motion(event.id), [{ transform: 'scale(1.1)' }, { transform: 'scale(1.12, .88)', offset: 0.45 }, { transform: 'none' }], { duration: 150 });
        if (m === 'epic') dust(host.center(event.to), 0, 5);
      }

      let landing = 0;
      for (const cue of cues) {
        if (cue.kind === 'impact') landing = Math.max(landing, cue.at + 150);
        if (cue.kind === 'travel') landing = Math.max(landing, cue.ms + (cue.strike ? 280 : 60));
      }
      moveDoneAt = performance.now() + landing;
    },

    intro(pieces) {
      stopEffects(false);
      releaseHolds();
      newGame();
      lastEvent = undefined;
      lastPly = 0;
      selected = undefined;
      const m = mode();
      // Deferred so that a repeated call (StrictMode) sounds only once.
      after(1, () => audio.play('start', { army: host.army('w') }));
      if (m === 'off') return;
      particles.cap = m === 'calm' ? 30 : 80;
      const march = marches.next();
      for (const { id, square } of pieces) {
        const file = square.charCodeAt(0) - 97;
        const rank = Number(square[1]);
        const delay = march(file) * 60 + (rank === 1 || rank === 8 ? 0 : 150);
        const frames =
          m === 'still'
            ? [{ opacity: 0 }, { opacity: 1 }]
            : [
                { opacity: 0, transform: 'translateY(-180%) scale(1.15)', easing: 'cubic-bezier(.5,0,.9,.5)' },
                { opacity: 1, transform: 'translateY(0%) scale(1.14, .86)', offset: 0.7, easing: 'ease-out' },
                { opacity: 1, transform: 'translateY(-6%) scale(.98, 1.03)', offset: 0.85 },
                { opacity: 1, transform: 'none' },
              ];
        anim(host.motion(id), frames, { duration: m === 'still' ? 250 : 380, delay: m === 'still' ? 0 : delay, fill: 'backwards' });
        if (m === 'epic' && (rank === 1 || rank === 8)) dust(host.center(square), delay + 260, 2);
      }
      if (m !== 'still') {
        flag({ x: -0.01, y: 0.5 }, host.banner('w'), false, 100, 1050);
        flag({ x: 1.01, y: 0.5 }, host.banner('b'), false, 100, 1050);
      }
    },

    end(result, { loserKing, winners }) {
      if (result === lastResult) return;
      lastResult = result;
      // Let a move in flight land first.
      const wait = Math.max(0, moveDoneAt - performance.now());
      const length = result.reason === 'checkmate' && result.winner
        ? mate(result, loserKing, winners, wait)
        : otherEnding(result, loserKing, wait);
      resultUntil = performance.now() + wait + length;
    },

    select(id) {
      const art = artOf(id);
      selected = art ? { id, art: art.cloneNode(true) } : undefined;
      const color = id[0] as Color;
      audio.play('select', { army: host.army(color), piece: id[1] as PieceSymbol });
      if (!moving()) return;
      // `translate` and `scale`, not `transform`: a drag starting now sets transform and must still follow.
      anim(host.motion(id), [
        { translate: '0 0', scale: '1' },
        { translate: '0 -9%', scale: '1.07', offset: 0.45 },
        { translate: '0 1%', scale: '1.02 0.97', offset: 0.8 },
        { translate: '0 0', scale: '1' },
      ], { duration: 170, easing: 'ease-out' });
    },

    finishAll() {
      const skipped = performance.now() < resultUntil;
      resultUntil = moveDoneAt = 0;
      if (skipped) {
        // Jump to the final pose; the next press stands the king up again.
        for (const a of holds) a.finish();
        stopEffects(false);
        audio.stopAll();
      } else {
        releaseHolds();
        stopEffects(true);
      }
      return skipped;
    },

    // The director stays usable afterwards (StrictMode mounts, destroys and mounts again).
    destroy() {
      stopEffects(false);
      releaseHolds();
      particles.destroy();
      newGame();
      lastEvent = undefined;
      lastPly = 0;
      selected = undefined;
    },
  };
}
