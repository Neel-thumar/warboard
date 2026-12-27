/** The dark table: composition, light, and everything that answers a touch. Words live in Table.tsx. */
import {
  ACESFilmicToneMapping, BasicShadowMap, Color, DirectionalLight, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Plane, PointLight,
  Quaternion, Raycaster, Scene as World3, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer, Object3D, type SpotLight, type Texture,
} from 'three';
import type { WorldId } from '@chess/core';
import { TABLE_WORLDS } from '../../worlds/blurbs';
import { Scenes, inOut, outCubic, ring as wobble, rng, thereAndBack } from '../../worlds/kit/timeline';
import { Runner } from '../../worlds/runner';
import { TODAY, type Plan, type Thing } from './layout';
import { Shade, TABLE, lamp as makeLamp, room, stuff, uniforms } from './light';
import { hum, noises } from './noises';
import { KINDS } from './objects';
import { egg } from './objects/breakfast';
import { SCROLL, scroll } from './objects/ink';
import type { Unit } from './objects/kind';
import { BOOK, book, crown } from './objects/paper';
import { spool } from './objects/story';
import { canvas, carved, noise, type Last } from './paint';
import { sheet } from './shape';
import * as make from './things';
import { Marks, bakeWood, strokes, type WoodMaps } from './wood';

export type Motion = 'full' | 'calm' | 'off';
export type Options = {
  motion: Motion;
  found: string[];
  unfinished: WorldId | null;
  /** The last finished game: its loser still lies here. */
  last: Last | null;
  /** The words move with the table while the drawer is open. */
  onShift(px: number, ms: number): void;
  onReady(): void;
  onLost(): void;
  /** The wood of the chessboard was touched, not a piece. */
  onBoard(): void;
};
/** One line of the page to be cut into the wood: where it is, and how it is set. */
export type Line = { text: string; font: string; size: number; x: number; y: number; w: number; h: number; base: number };
const THINGS: Thing[] = [...TABLE_WORLDS, 'story'];
/** Objects without a part of their own in this file: `objects/` says all about them. */
const OTHERS = THINGS.filter((t) => KINDS[t].make);

/** What has happened on this table since the page was opened. It survives a game and coming back. */
const visit = { lamp: 0, nights: 0, grown: 0, crumbs: null as make.Bit[] | null, chips: [] as make.Bit[], stamps: [] as make.Print[], strokes: 0, pawn: 0, rolled: 0, drawer: false, inside: null as Thing | null };

class Spring {
  x = 0; v = 0; goal = 0;
  constructor(public k: number, public c: number) {}
  /** True while moving. */
  step(dt: number, motion: Motion) {
    if (this.x === this.goal && !this.v) return false;
    if (motion === 'off') { this.x = this.goal; this.v = 0; return true; }
    const k = motion === 'calm' ? 16 : this.k, c = motion === 'calm' ? 8 : this.c;
    for (let i = 0; i < 2; i++) { this.v += ((this.goal - this.x) * k - this.v * c) * dt / 2; this.x += (this.v * dt) / 2; }
    if (Math.abs(this.goal - this.x) < 0.0006 && Math.abs(this.v) < 0.004) { this.x = this.goal; this.v = 0; }
    return true;
  }
}

/** Something that jumps when the table is struck: how readily, how high it is now, how fast. */
type Loose = { o: Object3D; ease: number; y: number; v: number };
/** Where a carried thing is, and how it is held. */
type Pose = { at: Vector3; q: Quaternion };
const pose = (x: number, y: number, z: number, yaw: number, turn: 'x' | 'z', a: number): Pose => ({
  at: new Vector3(x, y, z), q: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(+(turn === 'x'), 0, +(turn === 'z')), a)),
});

/** Lets the page breathe when this piece of work has taken long enough. */
const breath = () => { let from = performance.now(); return async () => { if (performance.now() - from < 14) return; await new Promise((done) => setTimeout(done)); from = performance.now(); }; };
/** The objects, modelled one after the other so that no step holds the page for long. */
const MAKERS = {
  noise, egg, crown, book, stone: make.inkstone, brush: make.brush, seal: make.seal, spool, moth: make.moth, chain: make.chain,
  board: make.chessboard, pawn: () => make.pawn(false), white: () => make.king(true), black: () => make.king(false), scroll, mill: make.mill,
};
type Parts = { [K in keyof typeof MAKERS]: ReturnType<(typeof MAKERS)[K]> };
/** How finely the picture is drawn, from the best down: pixel ratio, shadow samples, search samples, size of the table's shadow picture. */
const FINE = [[1.75, 9, 8, 0.9], [1.25, 9, 8, 0.8], [1, 9, 8, 0.65], [0.8, 9, 8, 0.5], [0.62, 8, 7, 0.4]] as const;

const sharpness = (p: Plan, level: number) => Math.min(devicePixelRatio, FINE[level]![0], Math.sqrt(1.7e6 / (p.w * p.h)));

const FOV = 26;
/** Somebody did not quite close the drawer. */
const AJAR = 0.13;
/** The light of the still picture that stands in until the scene is ready. */
const DIM = 0.1;
/** How a right hand holds the brush. */
const WRITE = -0.7;

export class TableScene {
  private readonly gl: WebGLRenderer;
  private readonly world = new World3();
  private readonly camera = new PerspectiveCamera(FOV, 1, 1, 60);
  private readonly noise: Texture;
  private readonly env: Texture;
  private readonly lamp: SpotLight;
  private readonly shade: Shade;
  private readonly fill = new HemisphereLight('#8fa3c8', '#3a2213', 0.22);
  /** The night at the window behind you: it only opens up the shadows. */
  private readonly night = new DirectionalLight('#86a2d6', 0.4);
  private readonly ember = new PointLight('#ffab5e', 0, 4.6, 1.2);
  private readonly cookies: { lamp: Texture; moon: Texture };
  private readonly scenes = new Scenes();
  private readonly runner: Runner;
  private readonly ray = new Raycaster();
  private readonly tableUniforms = {
    uMarks: { value: null as Texture | null }, uShade: { value: null as Texture | null }, uCookie: { value: null as Texture | null }, uTexel: { value: new Vector2() },
    uRegion: { value: new Vector4() }, uLamp: { value: new Matrix4() }, uLampAt: { value: new Vector3() }, uLampTo: { value: new Vector3() }, uLampLight: { value: new Color() },
    uCone: { value: new Vector2() }, uEmberAt: { value: new Vector3() }, uEmber: { value: new Color() }, uNight: { value: new Color() }, uShine: { value: 0.55 },
  };

  private readonly egg: Parts['egg'];
  private readonly crown: Parts['crown'];
  private readonly book: Parts['book'];
  private readonly scroll: Parts['scroll'];
  private readonly stone: Parts['stone'];
  private readonly brush: Parts['brush'];
  private readonly seal: Parts['seal'];
  private readonly spool: Parts['spool'];
  private readonly moth: Parts['moth'];
  private readonly chain: Parts['chain'];
  private readonly mill: Mesh;
  private readonly others = new Map<Thing, Unit>();
  private readonly board: Parts['board'];
  private readonly kings: Record<'w' | 'b', Parts['white']>;
  private readonly pawn: Parts['pawn'];
  /** Everything that jumps a little when the wood is struck. */
  private readonly loose: Loose[];
  private readonly eggJump: Loose = { o: new Object3D(), ease: 0.8, y: 0, v: 0 };
  private readonly home = { brush: pose(0, 0, 0, 0, 'z', 0), seal: pose(0, 0, 0, 0, 'x', 0) };
  private sheet: { mesh: Mesh; key: string } | null = null;
  private lines: Line[] = [];

  /** Rebuilt when the window changes: table top, title, thread, crumbs. */
  private set: { root: Group; wood: WoodMaps; marks: Marks; thread: ReturnType<typeof make.thread>; drawer: ReturnType<typeof make.drawer>; stamps: ReturnType<typeof make.stamps>; chips: ReturnType<typeof make.bits>; bits: ReturnType<typeof make.bits>[]; crumbs: ReturnType<typeof make.bits>; front: number } | null = null;
  /** Resolves when the programs of the objects are built. Until then every call to the graphics card would wait. */
  readonly built: Promise<unknown>;
  private plan: Plan | null = null;
  private place = {} as Record<Thing | 'stone' | 'ring' | 'chain' | 'board' | 'last' | 'free' | 'seal' | 'knot', Vector3>;
  private distance = 20;
  private level = 0;
  private owed = false;
  private beat = 0;

  private readonly wakes = Object.fromEntries(THINGS.map((t) => [t, new Spring(...KINDS[t].spring)])) as Record<Thing, Spring>;
  private awake: Thing | null = null;
  private inkGoal = visit.grown;
  /** Camera: 0 = the whole table, 1 = inside the object. */
  private near = 0;
  private toward: Thing | null = null;
  private lean = { x: 0, y: 0, gx: 0, gy: 0 };
  private arrive = 0;
  private glow = 1;
  /** The lamp is switched on when the table appears. */
  private on = 0;
  /** The spool turns when somebody pulls its thread. */
  private spin = { x: 0, v: 0 };
  private moon = false;
  private darkFor = 0;
  private swing = { x: 0, y: 0, vx: 0, vy: 0, held: false };
  private open = new Spring(46, 11);
  private buzz = 0;
  private roll = 0;
  private hop = 0;
  private squash = 0;
  private jolt = 0;
  private still = false;
  private stopped = false;
  private shadows = true;
  private dirty = true;
  private quiet = 0;
  private idle = 7000;
  private clock = 0;
  private seen = 0;
  private flight = { on: false, sits: false, at: new Vector3(0, 3, 0), from: new Vector3(), to: new Vector3(), u: 0, ms: 1, where: '' as '' | 'book' | 'egg' | 'away', sat: 0 };
  private knocks: number[] = [];
  private drag: { what: 'wood' | 'ink' | 'ring' | 'seal' | 'thread' | 'king' | 'pawn' | 'board'; x: number; y: number; at: Vector3; moved: number; ink: number; turn: number; hum: ReturnType<typeof hum> } | null = null;

  /** Models everything in small steps. `off` tells when nobody wants it any more. */
  static async make(host: HTMLElement, plan: () => Plan, o: () => Options, off: () => boolean) {
    const parts = {} as Record<string, unknown>, rest = breath();
    for (const [k, f] of Object.entries(MAKERS)) { parts[k] = (f as (n: unknown) => unknown)(parts.noise); await rest(); if (off()) return null; }
    const wait = () => new Promise((done) => setTimeout(done));
    await wait();
    // The canvas, its size and the room are three separate waits for the graphics card.
    const gl = new WebGLRenderer({ antialias: devicePixelRatio < 1.5, powerPreference: 'high-performance' }), p = plan();
    gl.setPixelRatio(sharpness(p, 0));
    gl.setSize(p.w, p.h);
    await wait();
    const env = off() ? null : room(gl);
    await wait();
    if (!env || off()) { env?.dispose(); gl.dispose(); gl.forceContextLoss(); return null; }
    return new TableScene(host, plan(), o(), parts as Parts, gl, env);
  }

  private constructor(private readonly host: HTMLElement, plan: Plan, private readonly o: Options, parts: Parts, gl0: WebGLRenderer, env: Texture) {
    this.plan = plan;
    ({ noise: this.noise, egg: this.egg, crown: this.crown, book: this.book, stone: this.stone, brush: this.brush, seal: this.seal, spool: this.spool, moth: this.moth, chain: this.chain, board: this.board, pawn: this.pawn, scroll: this.scroll } = parts);
    this.kings = { w: parts.white, b: parts.black };
    for (const t of OTHERS) this.others.set(t, KINDS[t].make!());
    this.gl = gl0;
    this.env = env;
    // Before anything is drawn: a canvas that changes size later waits for the graphics card.
    this.size();
    const { gl, world } = this;
    // Asked now, remembered later: any question after the programs are ordered waits for all of them.
    gl.capabilities.getMaxAnisotropy();
    // Reading the logs would wait for the card once per program.
    gl.debug.checkShaderErrors = false;
    gl.toneMapping = ACESFilmicToneMapping;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = BasicShadowMap;
    gl.domElement.setAttribute('aria-hidden', 'true');
    gl.domElement.addEventListener('webglcontextlost', this.lost);
    host.append(gl.domElement);
    world.environment = this.env;
    world.background = new Color('#080605');
    this.cookies = {
      lamp: canvas(256, 256, (g) => {
        const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
        r.addColorStop(0, '#fff'); r.addColorStop(0.42, '#f3f3f3'); r.addColorStop(0.62, '#a9a096'); r.addColorStop(0.8, '#453d36'); r.addColorStop(1, '#171310');
        g.fillStyle = r; g.fillRect(0, 0, 256, 256);
      }),
      moon: canvas(256, 256, (g) => {
        g.fillStyle = '#0c0c0c'; g.fillRect(0, 0, 256, 256);
        g.filter = 'blur(3px)'; g.fillStyle = '#fff';
        for (const x of [70, 134]) for (const y of [44, 101, 158]) g.fillRect(x, y, 52, 48);
      }),
    };
    this.lamp = makeLamp(1536);
    this.lamp.map = this.cookies.lamp;
    this.shade = new Shade(this.lamp);
    this.tableUniforms.uShade.value = this.shade.target.texture;
    this.tableUniforms.uLamp.value = this.lamp.shadow.matrix;
    // Large pixels need finer shadows, and there are fewer of them.
    uniforms.uTaps.value = devicePixelRatio < 1.4 ? 14 : 9;
    uniforms.uSeek.value = devicePixelRatio < 1.4 ? 12 : 8;
    this.mill = new Mesh(parts.mill, new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: 2 }));
    this.mill.castShadow = true;
    this.moth.root.visible = false;
    this.moth.root.scale.setScalar(0.85);
    this.night.position.set(2.5, 3, 6);
    world.add(this.lamp, this.lamp.target, this.night, this.fill, this.ember, this.egg.root, this.book.root, this.scroll.root, this.stone, this.brush, this.seal, this.spool.root, this.moth.root, this.chain, this.mill, this.board.root, this.kings.w.root, this.kings.b.root);
    this.board.root.add(this.pawn);
    const jumps = (o: Object3D, ease: number): Loose => ({ o, ease, y: 0, v: 0 });
    this.loose = [jumps(this.kings.w.root, 1), jumps(this.kings.b.root, 1), jumps(this.pawn, 1.3), jumps(this.seal, 0.9), jumps(this.brush, 0.8), jumps(this.stone, 0.35), jumps(this.spool.root, 0.8), jumps(this.scroll.root, 0.5), jumps(this.book.root, 0.3)];
    for (const u of this.others.values()) { world.add(u.root); this.loose.push(jumps(u.root, 0.6)); }
    this.scroll.grown = visit.grown;
    if (visit.drawer) this.open.goal = this.open.x = 1;
    this.lamp.intensity = 0;
    this.runner = new Runner(this, () => {});
    host.addEventListener('pointerdown', this.down);
    addEventListener('pointermove', this.move, { passive: true });
    addEventListener('pointerup', this.up);
    addEventListener('pointercancel', this.cancel);
    host.addEventListener('touchstart', this.grip, { passive: false });
    this.built = this.warm();
    if (import.meta.env.DEV) (window as unknown as { table: TableScene }).table = this;
  }

  /** Under two million pixels are enough for a picture this soft, and all that a small graphics chip can carry. */
  private sharp() { return sharpness(this.plan!, this.level); }
  private size() {
    const { gl } = this, { w, h } = this.plan!, ratio = this.sharp(), c = gl.domElement;
    if (c.width === Math.floor(w * ratio) && c.height === Math.floor(h * ratio)) return;
    gl.setPixelRatio(ratio);
    gl.setSize(w, h);
  }
  private lost = (e: Event) => { e.preventDefault(); if (!this.stopped) this.o.onLost(); };
  /** Steps down until something is really gained; far too slow means two steps at once. */
  private slower(steps: number) {
    const was = this.sharp();
    while (this.level < FINE.length - 1 && (steps-- > 0 || this.sharp() >= was)) this.level++;
    const [, taps, seek, shade] = FINE[this.level]!;
    uniforms.uTaps.value = taps; uniforms.uSeek.value = seek;
    this.shade.finer(shade);
    this.tableUniforms.uTexel.value.set(1 / this.shade.target.width, 1 / this.shade.target.height);
    this.shadows = true;
    this.size();
    this.wake();
  }
  private wake() { this.dirty = true; this.runner.wake(); }

  /* ----- composition ----- */

  private aim() {
    const p = this.plan!, pitch = (p.pitch * Math.PI) / 180, c = this.camera, n = this.near;
    const to = new Vector3(0, 0, this.open.x * 0.62);
    let d = this.distance, tilt = pitch;
    if (this.toward && n) {
      const dive = KINDS[this.toward].dive, goal = this.place[this.toward].clone();
      goal.y = dive.up;
      if (dive.shift) goal.add(new Vector3(...dive.shift));
      to.lerp(goal, 1 - (1 - n) ** 2);
      d *= 1 - n * dive.near;
      tilt += n * dive.tilt;
    }
    d *= 1 - 0.045 * this.arrive;
    const yaw = this.lean.x * 0.022;
    tilt = Math.min(1.5, tilt + this.lean.y * 0.014);
    c.position.set(to.x + Math.sin(yaw) * Math.cos(tilt) * d, to.y + Math.sin(tilt) * d, to.z + Math.cos(yaw) * Math.cos(tilt) * d);
    c.lookAt(to);
    c.updateMatrixWorld(true);
  }
  private ground(x: number, y: number, height = 0) {
    const p = this.plan!;
    this.ray.setFromCamera(new Vector2((x / p.w) * 2 - 1, 1 - (y / p.h) * 2), this.camera);
    return this.ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -height), new Vector3()) ?? new Vector3();
  }

  private cuts = new Map<string, ReturnType<typeof carved>>();
  private cut(line: Line) {
    const small = line.size < 40, k = Math.min(small ? 2.4 : 1.75, Math.max(1.25, this.sharp() * (small ? 1.6 : 1.15))), pad = line.size * 0.12;
    const key = `${line.text}${line.size}${line.w}${k}`, tw = line.w + pad * 2, th = line.h + pad * 2;
    let c = this.cuts.get(key);
    if (!c) this.cuts.set(key, c = carved(line.text, `400 ${line.size * k}px ${line.font}`, Math.round(tw * k), Math.round(th * k), pad * k, (line.base + pad) * k, line.size * k * 0.055));
    return { ...c, pad, tw, th, small };
  }
  /** The slow half of `layout`, done before in steps: afterwards it finds the letters already cut. */
  async carve(plan: Plan, lines: Line[]) {
    this.plan = plan;
    for (const l of lines) { this.cut(l); await new Promise((done) => setTimeout(done)); }
  }

  layout(plan: Plan, lines: Line[]) {
    this.plan = plan;
    this.lines = lines;
    const { camera } = this, s = plan.s;
    this.size();
    camera.aspect = plan.w / plan.h;
    camera.updateProjectionMatrix();
    this.distance = plan.h / (2 * Math.tan((FOV * Math.PI) / 360) * s);
    const keep = [this.near, this.lean, this.arrive, this.open.x] as const;
    this.near = 0; this.lean = { x: 0, y: 0, gx: 0, gy: 0 }; this.arrive = 0; this.open.x = 0;
    this.aim();
    for (const t of THINGS) this.place[t] = this.ground(plan.spot[t].x, plan.spot[t].y);
    for (const k of ['stone', 'ring', 'board', 'last', 'free', 'seal', 'knot'] as const) this.place[k] = this.ground(plan[k].x, plan[k].y);
    this.place.chain = this.ground(plan.chain.x, plan.chain.y, 2.2);
    this.build(plan, lines);
    [this.near, this.lean, this.arrive, this.open.x] = keep;
    this.shadows = true;
    this.wake();
  }

  private build(plan: Plan, lines: Line[]) {
    this.clear();
    const root = new Group(), { gl, world } = this;
    const a = this.ground(0, 0), b = this.ground(plan.w, 0), front = this.ground(0, plan.edge).z;
    const region = new Vector4(a.x - 0.4, a.z - 0.4, b.x - a.x + 0.8, front - a.z + 1.5);
    this.tableUniforms.uRegion.value = region;
    const { knot, ring } = this.place;
    const wood = bakeWood(gl, this.noise, region, plan.tall, new Vector2(knot.x, knot.z), new Vector2(ring.x, ring.z), gl.capabilities.maxTextureSize < 4096);
    const marks = new Marks(gl, this.noise, region);
    marks.update();
    this.tableUniforms.uMarks.value = marks.target.texture;

    this.shade.region(region, plan.tall ? 1 : 0.95, FINE[this.level]![3]);
    this.tableUniforms.uTexel.value.set(1 / this.shade.target.width, 1 / this.shade.target.height);
    const top = this.tableStuff(wood);
    const R = 0.1, rows: [number, number, number][] = [[region.y, 0, 0], [front - 2, 0, 0], [front - R, 0, 0]];
    for (let i = 1; i <= 6; i++) { const t = (i / 6) * (Math.PI / 2); rows.push([front - R + R * t, Math.sin(t) * R, R - Math.cos(t) * R]); }
    rows.push([front + 0.2, R, 0.2], [front + 1.1, R, 1.1]);
    const slab = sheet(1, rows.length - 1, (u, v, p) => {
      const [, z, y] = rows[Math.round(v * (rows.length - 1))]!, k = Math.round(v * (rows.length - 1));
      p.set(region.x + u * region.z, -y, k < 2 ? rows[k]![0] : front - R + z);
    });
    slab.index!.array.reverse();
    slab.computeVertexNormals();
    const uv = slab.attributes.uv!;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (rows[Math.floor(i / 2)]![0] - region.y) / region.w);
    const board = new Mesh(slab, top);
    board.receiveShadow = true;
    // Drawn last, behind everything that already covers it.
    board.renderOrder = 5;
    board.onBeforeRender = () => this.shade.update(gl);
    root.add(board);

    const drawer = make.drawer(top, TODAY % 3);
    const mid = this.ground(plan.drawer, plan.edge);
    drawer.root.position.set(mid.x, -0.17, front - 0.03);
    const dg = (drawer.root.getObjectByName('front') as Mesh).geometry, dp = dg.attributes.position!, du = dg.attributes.uv!;
    for (let i = 0; i < dp.count; i++) du.setXY(i, (mid.x + dp.getX(i) - region.x) / region.z, 1 - (front + 0.5 - dp.getY(i) - region.y) / region.w);
    root.add(drawer.root);

    this.cuts.forEach((c, k) => { if (!lines.some((l) => k.startsWith(l.text + l.size + l.w))) { c.colour.dispose(); c.normal.dispose(); this.cuts.delete(k); } });
    // The words of the page, cut into the wood exactly where they were.
    for (const line of lines) {
      const cut = this.cut(line), { pad, tw, th, small } = cut, x0 = line.x - pad, y0 = line.y - pad;
      const g = sheet(12, 6, (u, v, p) => p.copy(this.ground(x0 + u * tw, y0 + (1 - v) * th)).setY(0.0025));
      const m = new Mesh(g, stuff({ map: cut.colour, normalMap: cut.normal, roughness: 0.8, emissive: '#ffffff', emissiveMap: cut.colour, emissiveIntensity: small ? 0.42 : plan.tall ? 0.4 : 0.16, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.receiveShadow = true;
      root.add(m);
    }

    const { breakfast: e, paper: b2, ink: i2, story: t2 } = this.place, r = rng('lay');
    const yaw = plan.tall ? 0.16 : 0.13;
    this.book.root.position.copy(b2); this.book.root.rotation.y = yaw;
    this.scroll.root.position.copy(i2); this.scroll.root.rotation.y = plan.tall ? 0.1 : -0.14;
    if (plan.tall) this.scroll.root.scale.setScalar(0.94);
    this.stone.position.copy(this.place.stone); this.stone.rotation.y = plan.tall ? 0.12 : -0.3;
    this.spool.root.position.copy(t2); this.spool.root.rotation.y = plan.tall ? 0.7 : -0.5;
    const st = this.place.stone, se = this.place.seal, small = plan.tall ? 0.8 : 1;
    for (const l of [...this.loose, this.eggJump]) l.y = l.v = 0;
    this.book.root.position.y = this.scroll.root.position.y = this.spool.root.position.y = this.stone.position.y = 0;
    // The brush rests on the edge of the stone, its tip over the pool.
    this.home.brush = pose(st.x - 0.12 * small, 0.3 * small + 0.02, st.z - 0.12, plan.tall ? 1.95 : -1.0, 'z', -0.135);
    this.home.seal = pose(se.x, 0, se.z, plan.tall ? -0.5 : 0.5, 'x', 0);
    this.brush.scale.setScalar(plan.tall ? 0.74 : 1);
    this.stone.scale.setScalar(small);
    this.seal.scale.setScalar(small);
    this.spool.root.scale.setScalar(plan.tall ? 0.82 : 1);
    this.book.root.scale.setScalar(plan.tall ? 0.94 : 1);
    for (const [t, u] of this.others) { u.root.position.copy(this.place[t]); u.root.rotation.y = 0.12; }
    this.brush.visible = this.stone.visible = this.seal.visible = !plan.many;
    this.hold('brush', this.home.brush);
    this.hold('seal', this.home.seal);
    this.board.root.position.copy(this.place.board); this.board.root.rotation.y = plan.board.turn;
    this.board.root.scale.setScalar(plan.tall ? 0.82 : 1);
    this.chain.position.copy(this.place.chain);

    // One red thread runs through all three.
    const y = 0.017;
    const path: [number, number, number][] = plan.tall
      ? [[t2.x - 0.1, 0.05, t2.z - 0.22], [t2.x - 0.5, y, t2.z - 0.5], [i2.x + 0.6, y, i2.z + 0.72], [i2.x - 0.7, y, i2.z + 0.62], [i2.x - 1.45, y, i2.z + 0.1], [i2.x - 1.3, y, i2.z - 0.62], [b2.x - 1.55, y, b2.z + 0.72], [b2.x - 0.7, y, b2.z + 0.5], [b2.x + 0.3, y, b2.z - 0.4], [b2.x + 0.2, y, b2.z - 1.32], [e.x + 0.75, y, e.z + 0.75], [e.x + 0.15, y, e.z + 0.52], [e.x - 0.42, y, e.z + 0.28], [e.x - 0.4, y, e.z - 0.32], [e.x + 0.3, y, e.z - 0.38], [e.x + 0.62, y, e.z + 0.1], [e.x + 0.95, y, e.z + 0.3]]
      : [[t2.x, 0.05, t2.z + 0.24], [t2.x - 0.3, y, t2.z + 0.66], [b2.x + 1.2, y, b2.z - 1.6], [b2.x + 0.5, y, b2.z - 1.0], [b2.x - 0.5, y, b2.z + 0.35], [b2.x - 1.35, y, b2.z + 0.72], [e.x + 0.95, y, e.z + 0.4], [e.x + 0.35, y, e.z + 0.5], [e.x - 0.15, y, e.z + 0.5], [e.x - 0.5, y, e.z + 0.1], [e.x - 0.3, y, e.z - 0.4], [e.x + 0.3, y, e.z - 0.42], [e.x + 0.56, y, e.z + 0.1], [e.x + 0.6, y, e.z + 0.9], [e.x + 1.7, y, e.z + 1.62], [b2.x + 0.2, y, b2.z + 1.72], [i2.x - 1.9, y, i2.z + 1.0], [i2.x - 1.15, -0.012, i2.z + 0.3], [i2.x - 0.3, -0.012, i2.z - 0.1], [i2.x + 0.8, -0.012, i2.z], [i2.x + 1.3, y, i2.z + 0.42], [i2.x + 2.3, y, i2.z + 0.9], [i2.x + 2.05, y, i2.z + 1.3]];
    const loop = (t: Thing): [number, number, number][] => { const p = this.place[t]; return [[p.x + 0.9, y, p.z + 0.1], [p.x + 0.2, y, p.z + 0.62], [p.x - 0.8, y, p.z + 0.3]]; };
    const thread = make.thread(plan.many ? [[t2.x - 0.1, 0.05, t2.z + 0.2], [t2.x - 0.6, y, t2.z + 0.6], ...[...TABLE_WORLDS].reverse().flatMap(loop)] : path);
    root.add(thread.mesh);

    // The way the crumbs went: from the egg to where the shadow comes from.
    const dir = this.quarrel();
    visit.crumbs ??= Array.from({ length: 54 }, (_, k) => {
      const u = k / 53, off = (r() - 0.5) * (0.3 + u * 0.7), far = 0.62 + u * 1.9;
      return { x: -dir.x * far - dir.z * off, y: 0, z: -dir.z * far + dir.x * off + 0.25 * (1 - u), r: r() * 6, s: 0.012 + r() ** 3 * 0.05, vx: 0, vz: 0, vy: 0 };
    });
    const crumbs = make.crumbs(visit.crumbs);
    crumbs.mesh.position.copy(e);
    root.add(crumbs.mesh);
    const chips = make.chips(visit.chips);
    root.add(chips.mesh);
    const stamps = make.stamps(16);
    stamps.put(visit.stamps);
    root.add(stamps);
    // Found details leave something here, each world its own.
    const list = [crumbs], count = (w: WorldId) => Math.min(9, this.o.found.filter((f) => f.startsWith(`${w}:`)).length);
    const around = (c: Vector3, n: number, rx: number, rz: number, size: number, seed: string): make.Bit[] => {
      const q = rng(seed);
      return Array.from({ length: n }, (_, k) => { const t = 0.4 + k * 2.4 + q(); return { x: c.x + Math.cos(t) * rx * (1 + q() * 0.25), y: 0.004, z: c.z + Math.sin(t) * rz * (1 + q() * 0.25), r: q() * 6, s: size * (0.7 + q() * 0.6), vx: 0, vz: 0, vy: 0 }; });
    };
    if (count('breakfast')) list.push(make.shards(around(e, count('breakfast'), 0.8, 0.7, 0.085, 'shards')));
    if (count('paper')) list.push(make.scraps(around(b2, count('paper'), 1.12, 1.36, 0.1, 'scraps')));
    list.slice(1).forEach((x) => root.add(x.mesh));
    const q = rng('birds');
    if (!strokes.some((d) => d.seed < 0)) for (let k = 0; k < count('ink'); k++) {
      const x = i2.x - 0.5 + k * 0.24 + q() * 0.14, z = i2.z - 1.25 + q() * 0.34 + (plan.tall ? 0.45 : 0);
      // A small bird of two strokes, as on the scroll.
      for (let j = -12; j <= 12; j++) { const t = j / 12, a = Math.abs(t); strokes.push({ x: x + t * 0.11, z: z - Math.sin(a * 2.4) * 0.05 - t * 0.02, r: 0.009 + 0.012 * Math.sin(a * 3.1), ink: 0.9, rub: 0, seed: -1 - k }); }
    }
    marks.update();
    world.add(root);
    this.set = { root, wood, marks, thread, drawer, stamps, chips, bits: list, crumbs, front };
    this.state();
  }

  private tableStuff(wood: WoodMaps) {
    return new ShaderMaterial({
      vertexShader: TABLE.vertex, fragmentShader: TABLE.fragment,
      uniforms: { ...this.tableUniforms, uColour: { value: wood.colour }, uNormal: { value: wood.normal }, uRoom: uniforms.uRoom },
    });
  }

  private clear() {
    const s = this.set;
    if (!s) return;
    this.world.remove(s.root);
    free(s.root);
    s.wood.dispose();
    s.marks.dispose();
    this.set = null;
  }

  /** Puts lasting things where they belong: the interrupted game, and what happened in the dark. */
  private state() {
    const p = this.plan;
    if (!p) return;
    const u = this.o.unfinished, n = visit.nights % 4, e = this.place.breakfast;
    this.egg.tip(u === 'breakfast');
    for (const [t, x] of this.others) x.unfinished?.(u === t);
    this.men();
    this.egg.root.position.set(e.x + n * 0.05, 0, e.z + (n === 2 ? 0.06 : 0));
    this.egg.root.rotation.y = [0.12, 0.75, -0.5, 0.35][n]!;
    this.egg.root.scale.setScalar(p.tall ? 1 : 1.06);
    const worn = n === 3;
    this.crown.removeFromParent();
    if (worn) {
      this.crown.ring(1);
      this.egg.cap.add(this.crown);
      this.crown.position.set(0, 0.2, 0.3);
      this.crown.rotation.set(0.1, 0, -0.16);
    } else {
      this.crown.ring(0);
      this.book.root.add(this.crown);
      if (u === 'paper') { this.crown.position.set(0.15, 0.37, 0.82); this.crown.rotation.set(0, 0.25, 0); }
      else { this.crown.position.set(0.2 + n * 0.04, 0.23, -BOOK.d / 2 + 0.05 - n * 0.05); this.crown.rotation.set(-0.16, -0.06 - n * 0.06, 0); }
    }
    // The mill: its outline lies on the table as a shadow; the caster hangs in the way of the light, unseen.
    const l = this.lampAt(), dir = this.quarrel(), gap = [0.5, 0.2, -0.05, 0.85][n]!;
    const side = new Vector3(-dir.z, 0, dir.x), foot = e.clone().addScaledVector(dir, -3.7 - gap), t = 0.1;
    const pos = this.mill.geometry.attributes.position!, flat = (this.mill.userData.flat ??= Float32Array.from(pos.array)) as Float32Array;
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.copy(foot).addScaledVector(side, -flat[i * 3]! * 1.5).addScaledVector(dir, flat[i * 3 + 1]! * 1.5).lerp(l, t);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
    this.mill.geometry.computeBoundingSphere();
    this.touchGround();
    this.shadows = true;
  }

  /** The pieces: a king and a pawn on the board, and beside it whoever lost the last game, on its score sheet. */
  private men() {
    const { last } = this.o, p = this.plan!, tall = p.tall, at = this.place.last, B = this.board, k = tall ? 0.82 : 1;
    const up = last?.result === 'b' ? 'b' : 'w', other = up === 'w' ? 'b' : 'w';
    const king = this.kings[up], gone = this.kings[other];
    for (const m of [king, gone]) { m.root.scale.setScalar(k); m.body.position.set(0, 0, 0); m.body.rotation.set(0, 0, 0); m.root.rotation.set(0, 0, 0); }
    B.root.updateMatrixWorld();
    king.root.position.copy(B.root.localToWorld(B.square(1, 0)));
    king.root.rotation.y = 0.24;
    this.pawn.position.copy(B.square(0, visit.pawn));
    this.pawn.rotation.set(0, 0, 0);
    gone.root.visible = !!last;
    if (last?.result === 'draw') { gone.root.position.set(at.x, 0, at.z); gone.root.rotation.y = -0.3; }
    else if (last) {
      // He lies on the rim of his foot and on his crown, as he fell.
      gone.root.position.set(at.x, 0, at.z);
      gone.root.rotation.y = p.last.turn;
      gone.body.rotation.z = -Math.PI / 2 - 0.115;
      gone.body.position.set(-0.7, 0.325, 0);
    }
    const key = last ? last.world + last.result : '';
    if (key !== (this.sheet?.key ?? '')) {
      if (this.sheet) { this.world.remove(this.sheet.mesh); free(this.sheet.mesh); }
      this.sheet = last ? { mesh: make.sheetOf(last), key } : null;
      if (this.sheet) this.world.add(this.sheet.mesh);
    }
    if (this.sheet) {
      const m = this.sheet.mesh;
      m.scale.setScalar(tall ? 0.74 : 1);
      m.position.set(at.x + (tall ? -0.1 : -0.16), 0, at.z + (tall ? 0.1 : 0.12));
      m.rotation.y = tall ? -0.2 : 0.16;
    }
  }
  private hold(what: 'brush' | 'seal', p: Pose) { this[what].position.copy(p.at); this[what].quaternion.copy(p.q); }

  private touchGround() {
    const p = this.place, c = this.shade, b = this.book.root, s = this.scroll, e = this.egg.root.position, k = this.scroll.root.scale.x, sy = s.root.rotation.y;
    if (this.o.unfinished === 'breakfast') c.set(0, e.x + 0.02, e.z + 0.05, 0.52, 0.62, 0, 0.5, 0.45, this.hop);
    else c.set(0, e.x, e.z, 0.37, 0.37, 0, 0.42, 0.36, this.hop);
    c.set(1, b.position.x - 0.04, b.position.z, BOOK.w / 2 + 0.06, BOOK.d / 2, b.rotation.y, 0.34, 0.03);
    const z = 0.34 - s.out * SCROLL.length;
    c.set(2, s.root.position.x + Math.sin(sy) * z * k, s.root.position.z + Math.cos(sy) * z * k, 1.05 * k, 0.09, sy, 0.3, 0.08);
    c.set(3, p.stone.x, p.stone.z, 0.45, 0.61, this.stone.rotation.y, 0.17, 0.12);
    const { last } = this.o, { tall } = this.plan!, up = this.seal.position.y;
    c.set(4, this.seal.position.x, this.seal.position.z, up > 0.02 ? 0.13 : 0.13, up > 0.02 ? 0.13 : 0.3, tall ? -0.5 : 0.5, 0.2, 0.03, up);
    const B = this.board, w = (make.SQUARE * 4 + make.RIM) * B.root.scale.x, turn = B.root.rotation.y, on = this.kings[last?.result === 'b' ? 'b' : 'w'].root;
    c.set(6, B.root.position.x + (Math.cos(turn) - Math.sin(turn)) * w, B.root.position.z - (Math.sin(turn) + Math.cos(turn)) * w, w, w, turn, 0.3, 0.02);
    B.foot(0, B.root.worldToLocal(on.position.clone()));
    B.foot(1, this.pawn.position);
    const l = this.place.last, k2 = tall ? 0.82 : 1, a = this.plan!.last.turn;
    if (!last) { c.set(7, 0, 0, 0, 0, 0, 1, 0); c.set(8, 0, 0, 0, 0, 0, 1, 0); }
    else if (last.result === 'draw') { c.set(7, l.x, l.z, 0.3 * k2, 0.3 * k2, 0, 0.26, 0.29 * k2); c.set(8, 0, 0, 0, 0, 0, 1, 0); }
    else { c.set(7, l.x, l.z, 0.7 * k2, 0.05, a, 0.26, 0.05); c.set(8, l.x - Math.cos(a) * 0.66 * k2, l.z + Math.sin(a) * 0.66 * k2, 0.06, 0.26 * k2, a, 0.2, 0.05); }
    [...this.others].forEach(([t], i) => { const f = KINDS[t].foot; if (f) c.set(9 + i, p[t].x, p[t].z, f.w, f.d, 0.12, 0.26, f.round); });
    if (this.plan!.many) { c.set(3, 0, 0, 0, 0, 0, 1, 0); c.set(4, 0, 0, 0, 0, 0, 1, 0); }
    c.set(5, p.story.x, p.story.z, 0.38, 0.08, this.spool.root.rotation.y, 0.26, 0.06);
  }

  /** Where the other side of the quarrel stands: the shadow and the crumbs come from there. */
  private quarrel() { return this.plan!.tall ? new Vector3(0.42, 0, 0.9) : new Vector3(0.64, 0, 0.77); }
  private lampAt() {
    const p = this.plan!, W = p.w / p.s;
    return p.tall ? new Vector3(-W * 0.98, 7.2, -3.6) : new Vector3(-W * 0.64, 6.8, -2.3);
  }

  private light() {
    const glow = this.glow * this.on;
    const p = this.plan!, l = this.lamp, W = p.w / p.s, D = p.h / p.s / Math.sin((p.pitch * Math.PI) / 180);
    l.map = this.moon ? this.cookies.moon : this.cookies.lamp;
    this.mill.visible = !this.moon;
    if (this.moon) {
      l.position.set(W * 0.5 + 3, 8.5, -3.4);
      l.target.position.set(-0.5, 0, 0.1);
      l.angle = Math.min(0.85, Math.atan((Math.max(W, D * 0.8) * 0.56) / 9.5));
      l.color.set('#8fb0e6');
      l.intensity = 40 * glow;
    } else {
      const s = this.swing;
      l.position.copy(this.lampAt()).add(new Vector3(s.x * 1.7, 0, s.y * 1.7));
      l.target.position.set((p.tall ? 0.35 : -0.25) + s.x * 2.6, 0, (p.tall ? -0.5 : 0.1) + s.y * 2.6);
      l.angle = p.tall ? 0.72 : 0.76;
      l.color.set(glow < 0.6 ? '#ff9f52' : '#ffd3a4').lerp(new Color('#ffd3a4'), glow);
      l.intensity = (p.tall ? 98 : 96) * glow * (0.8 + 0.2 * this.arrive);
    }
    uniforms.uSoft.value = (this.moon ? 0.014 : 0.026) / Math.tan(l.angle);
    this.fill.intensity = this.moon ? 0.5 : 0.05 + 0.1 * glow;
    this.world.environmentIntensity = this.moon ? 0.12 : 0.06 + 0.13 * glow;
    this.ember.intensity = Math.min(0.55, this.book.open) * 7;
    const b = this.book.root;
    this.ember.position.set(0.16, 0.78, 0.1).applyAxisAngle(new Vector3(0, 1, 0), b.rotation.y).add(b.position);
    // What a rough thing receives from the dim room.
    uniforms.uRoom.value.set(this.moon ? '#5f76a6' : '#a79aa8').multiplyScalar(this.moon ? 0.62 : 0.3 + 0.75 * glow);
    const t = this.tableUniforms;
    t.uCookie.value = l.map;
    t.uLampAt.value.copy(l.position);
    t.uLampTo.value.copy(l.position).sub(l.target.position).normalize();
    t.uLampLight.value.copy(l.color).multiplyScalar(l.intensity);
    t.uCone.value.set(Math.cos(l.angle), Math.cos(l.angle * (1 - l.penumbra)));
    t.uEmberAt.value.copy(this.ember.position);
    t.uEmber.value.copy(this.ember.color).multiplyScalar(this.ember.intensity);
    t.uNight.value.copy(this.night.color).multiplyScalar(this.night.intensity);
  }

  /* ----- from the page ----- */

  /** Builds the programs beside the page, also for what is hidden now: it must not stop the picture when it appears. */
  private async warm() {
    const list: Object3D[] = [], hidden: Object3D[] = [], rest = breath(), seen = new Set<unknown>(), { gl } = this;
    this.world.traverse((o) => { const m = (o as Mesh).material; if (m && !seen.has(m)) { seen.add(m); list.push(o); } });
    for (const o of list) {
      if (this.stopped) return;
      hidden.length = 0;
      o.traverse((x) => { if (!x.visible) { x.visible = true; hidden.push(x); } });
      this.orders.push(gl.compileAsync(o, this.camera, this.world));
      for (const x of hidden) x.visible = false;
      await rest();
    }
    const orders = this.orders;
    this.orders = [];
    await Promise.all(orders);
    // The pictures go to the card one by one, not all with the first frame.
    for (const m of seen) for (const x of [m].flat()) for (const t of Object.values(x as object)) if ((t as Texture | null)?.isTexture && !(t as { isRenderTargetTexture?: boolean }).isRenderTargetTexture) {
      if (this.stopped) return;
      gl.initTexture(t as Texture);
      await rest();
    }
  }
  private orders: Promise<unknown>[] = [];

  start() {
    // Shaders are built beside the page, not in its way; then the lamp comes up.
    this.light();
    this.aim();
    return this.warm().then(async () => {
      if (this.stopped) return;
      // Some cards finish a program only when it draws. Everything is drawn once in a corner, hidden things too, before anybody looks.
      const { gl } = this, unseen: Object3D[] = [];
      this.world.traverse((o) => { if (!o.visible) { o.visible = true; unseen.push(o); } });
      gl.setScissorTest(true);
      gl.setScissor(0, 0, 2, 2);
      this.lamp.shadow.needsUpdate = this.shade.stale = true;
      gl.render(this.world, this.camera);
      gl.setScissorTest(false);
      for (const o of unseen) o.visible = false;
      this.shadows = true;
      await new Promise((done) => setTimeout(done));
      if (this.stopped) return;
      this.still = true;
      const s = this.scenes.start(), from = visit.inside;
      visit.inside = null;
      if (this.o.motion === 'full') {
        s.tween(0, 2600, (v) => { this.arrive = v; }, outCubic);
        // Back from a game: the lamp still burns, and you come out of the thing you went into.
        if (from) { this.on = 1; this.toward = from; this.near = 1; s.call(120, () => this.take(null)); }
        // The filament catches, sinks, and then it is evening.
        else s.tween(0, 110, (v) => { this.on = DIM + v * 0.5; }).tween(110, 150, (v) => { this.on = DIM + (1 - v) * 0.5; }).tween(330, 900, (v) => { this.on = DIM + (1 - DIM) * v; }, outCubic);
      } else { this.arrive = 1; if (this.o.motion === 'off') this.on = 1; else s.tween(0, 700, (v) => { this.on = DIM + (1 - DIM) * v; }); }
      this.on ||= DIM;
      this.wake();
      requestAnimationFrame(() => !this.stopped && this.o.onReady());
    });
  }

  attend(thing: Thing | null) {
    if (thing === this.awake) return;
    const old = this.awake, calm = this.o.motion !== 'full';
    this.awake = thing;
    for (const t of THINGS) this.wakes[t].goal = t === thing ? 1 : 0;
    if (old === 'paper') noises.paper(0.5);
    if (thing === 'breakfast' && !calm) {
      this.scenes.start()
        .tween(0, 90, (v) => { this.squash = v * 0.07; }).tween(90, 120, (v) => { this.squash = 0.07 - v * 0.11; })
        .tween(90, 250, (v) => { this.hop = v * 0.2; }, thereAndBack)
        .effect(335, () => noises.clink()).tween(335, 420, (v) => { this.hop = 0; this.squash = v * 0.09; this.jolt = v * 0.05; }, wobble(2.5, 3));
    }
    if (thing && (thing !== 'breakfast' || calm)) KINDS[thing].noise(calm);
    if (thing === 'ink') { this.inkGoal = Math.min(1, Math.max(0.62, this.inkGoal + 0.25)); }
    if (thing === 'story') { this.buzz = calm ? 0 : 1; }
    this.wake();
  }

  /** The object is picked up (the camera falls to it), or put back. */
  take(thing: Thing | null) {
    if (thing === this.toward && (thing ? this.near > 0 : true)) return;
    if (!thing && !this.near) { this.toward = null; return; }
    const from = this.near;
    if (thing) { this.toward = thing; noises.dip(); }
    if (this.o.motion !== 'full') { this.near = 0; this.wake(); if (!thing) this.toward = null; else this.pause(700); return; }
    this.scenes.skip();
    // Skipping may have finished the way in, which ends with an order to rest.
    clearTimeout(this.timer);
    this.scenes.start().tween(0, thing ? 950 : 800, (v) => { this.near = from + ((thing ? 1 : 0) - from) * v; }, thing ? (u) => u * u * (3 - 2 * u) * (0.35 + 0.65 * u) : inOut)
      .call(thing ? 950 : 800, () => { if (thing) this.pause(500); else { this.toward = null; this.jolt = 0.05; noises.thud(); this.scenes.start().tween(0, 300, (v) => { this.jolt = v * 0.04; }, wobble(2, 3)); } });
    this.paused = false;
    this.wake();
  }
  private paused = false;
  /** Scrolled out of sight: nothing is drawn. */
  private away = false;
  show(on: boolean) { this.away = !on; if (on) this.wake(); }
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pause(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (this.toward) this.paused = true; }, ms);
  }
  resume() { clearTimeout(this.timer); this.paused = false; this.wake(); }

  update(o: Partial<Pick<Options, 'motion' | 'found' | 'unfinished' | 'last'>>) {
    Object.assign(this.o, o);
    if (this.set) this.state();
    this.wake();
  }

  /** A game begins behind the picture: fall the rest of the way, then rest until somebody comes back. */
  leave(world: Thing | null) {
    visit.inside = world;
    if (world && !this.toward) this.take(world);
    this.up();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { this.paused = true; if (world && this.o.motion === 'full') { this.scenes.skip(); this.toward = world; this.near = 1; } }, 1000);
  }
  /** Out of the thing again, into the light. */
  back() { visit.inside = null; this.resume(); this.take(null); }

  /** Full, low, out. In the dark, the things on this table do not keep still. */
  pull() {
    visit.lamp = (visit.lamp + 1) % 3;
    noises.click();
    const out = visit.lamp === 2, goal = [1, 0.34, 0.85][visit.lamp]!, quick = this.o.motion === 'off', from = this.glow, s = this.scenes.start();
    if (out || this.moon) {
      s.tween(0, quick ? 0 : 170, (v) => { this.glow = from * (1 - v); this.shadows = true; })
        .call(quick ? 0 : 180, () => {
          this.moon = out;
          if (!out) {
            if (this.darkFor > 1100) { visit.nights++; this.state(); }
            this.darkFor = 0;
          }
        })
        .tween(quick ? 1 : 200, quick ? 0 : out ? 1500 : 260, (v) => { this.glow = goal * v; }, outCubic);
    } else s.tween(0, quick ? 0 : 260, (v) => { this.glow = from + (goal - from) * v; });
    if (this.o.motion === 'full') this.swing.vy += 0.5;
    this.wake();
  }
  tug(dx: number, dy: number, held: boolean) {
    if (this.o.motion !== 'full') return;
    this.swing.held = held;
    const lim = (v: number) => Math.max(-0.8, Math.min(0.8, v));
    if (held) { this.swing.x = lim(dx); this.swing.y = lim(dy); this.swing.vx = this.swing.vy = 0; }
    this.wake();
  }

  slide() {
    visit.drawer = !visit.drawer;
    this.open.goal = visit.drawer ? 1 : 0;
    noises.drag();
    if (!visit.drawer) setTimeout(() => noises.thud(), 420);
    this.o.onShift(visit.drawer ? this.plan!.s * 0.62 * Math.sin((this.plan!.pitch * Math.PI) / 180) : 0, this.o.motion === 'off' ? 0 : 650);
    this.wake();
  }

  /* ----- fingers ----- */

  private down = (e: PointerEvent) => {
    if (!this.plan || this.near || e.button > 0) return;
    this.quiet = 0;
    const box = this.host.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top, at = this.ground(x, y), p = this.place;
    const spare = { x, y, at, moved: 0, ink: 0, turn: 0, hum: null };
    if (this.flight.sits && Math.hypot(at.x - this.flight.at.x, at.z - this.flight.at.z) < 0.6) { this.shoo(); return; }
    if (y > this.plan.edge - 4 || (visit.drawer && y > this.plan.edge - this.plan.s * 0.5)) return this.slide();
    const what = this.pick(x, y, at, e.pointerType === 'mouse' ? 1 : 1.5);
    this.drag = { ...spare, what, ink: what === 'ink' ? 1 : 0, hum: what === 'ring' ? hum() : null };
    if (what === 'ink') noises.dip();
    if (what === 'thread') { this.pluck(); this.spin.v += 2.4; }
    if (what === 'wood' || what === 'ring') this.flick(at, 0, 0);
    this.wake();
  };
  /** On empty wood a thumb scrolls the page. On a thing that can be led, it leads the thing. */
  private grip = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!this.plan || this.near || e.touches.length > 1 || !t) return;
    const box = this.host.getBoundingClientRect(), x = t.clientX - box.left, y = t.clientY - box.top;
    if (['pawn', 'king', 'seal', 'ink', 'ring'].includes(this.pick(x, y, this.ground(x, y), 1.5))) e.preventDefault();
  };
  /** The page took the finger: nothing was touched. */
  private cancel = () => {
    const d = this.drag;
    this.drag = null;
    d?.hum?.stop();
    if (d?.what === 'ink' && !this.busy.brush) this.hold('brush', this.home.brush);
    if (d?.what === 'seal' && !this.busy.seal) this.hold('seal', this.home.seal);
    if (d?.what === 'pawn') this.pawn.position.copy(this.board.square(0, visit.pawn));
    if (d) this.wake();
  };
  /** What lies under the finger. Small things first, and a thumb may miss by a little. */
  private pick(x: number, y: number, at: Vector3, slack: number): NonNullable<typeof this.drag>['what'] {
    const p = this.place, s = this.plan!.s, v = new Vector3();
    const off = (o: Object3D, height: number, r: number) => { v.set(0, height, 0).applyMatrix4(o.matrixWorld).project(this.camera); return Math.hypot((v.x * 0.5 + 0.5) * this.plan!.w - x, (0.5 - v.y * 0.5) * this.plan!.h - y) / Math.max(22, r * s) / slack; };
    const near = (o: Object3D, height: number, r: number) => off(o, height, r) < 1;
    // They stand side by side: the nearer one was meant.
    const pawn = off(this.pawn, 0.35, 0.34), king = Math.min(...[this.kings.w, this.kings.b].filter((k) => k.root.visible).flatMap((k) => [off(k.body, 0.25, 0.32), off(k.body, 0.75, 0.25), off(k.body, 1.25, 0.25)]));
    if (Math.min(pawn, king) < 1) return pawn < king ? 'pawn' : 'king';
    const on = this.board.root.worldToLocal(this.ground(x, y, 0.12 * this.board.root.scale.x)), W = make.SQUARE * 8 + make.RIM * 2;
    if (on.x > 0 && on.x < W && on.z < 0 && on.z > -W) return 'board';
    if (!this.plan!.many && near(this.seal, 0.13, 0.3)) return 'seal';
    if (!this.plan!.many && Math.abs(p.stone.x - at.x) < 0.55 && Math.abs(p.stone.z - at.z) < 0.72) return 'ink';
    if (!this.plan!.many) for (const d of [0.6, 1.2, 1.8, 2.4]) { v.set(d, 0, 0).applyMatrix4(this.brush.matrixWorld); if (Math.hypot(v.x - at.x, v.z - at.z) < 0.18 * slack) return 'ink'; }
    if (this.set!.thread.path.some((q) => Math.hypot(q.x - at.x, q.z - at.z) < 0.1 * slack)) return 'thread';
    if (Math.abs(Math.hypot(at.x - p.ring.x, at.z - p.ring.z) - 0.4) < 0.24) return 'ring';
    return 'wood';
  }

  private move = (e: PointerEvent) => {
    const p = this.plan;
    if (!p) return;
    this.quiet = 0;
    const box = this.host.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    if (e.pointerType === 'mouse' && this.o.motion === 'full') {
      this.lean.gx = (x / p.w) * 2 - 1;
      this.lean.gy = (y / p.h) * 2 - 1;
      this.runner.wake();
    }
    const eye = p.spot.breakfast;
    this.gaze = { x: Math.max(-0.75, Math.min(0.75, (x - eye.x) / (p.s * 2.6))), y: Math.max(-0.55, Math.min(0.4, (y - eye.y + p.s * 0.7) / (p.s * 2.6) - 0.28)) };
    if (this.egg.open > 0.02) this.runner.wake();
    const d = this.drag;
    if (!d) return;
    const at = this.ground(x, y), step = Math.hypot(at.x - d.at.x, at.z - d.at.z);
    if (step < 0.012) return;
    d.moved += step;
    this.flick(at, at.x - d.at.x, at.z - d.at.z);
    if (d.what === 'thread') { this.spin.v = Math.min(14, this.spin.v + step * 9); this.buzz = Math.max(this.buzz, 0.5); }
    if (d.what === 'seal' && d.moved > 0.08) this.hold('seal', pose(at.x, 0.62, at.z, this.plan!.tall ? -0.2 : 0.2, 'x', Math.PI / 2));
    if (d.what === 'pawn' && d.moved > 0.08 && !this.fallen) this.pawn.position.copy(this.board.root.worldToLocal(at.clone())).setY(0.42);
    if (d.what === 'ink' && d.moved > 0.08) this.hold('brush', pose(at.x, 0.03, at.z, WRITE, 'z', 0.85));
    if (d.what === 'ring') {
      const c = this.place.ring, a = Math.atan2(at.z - c.z, at.x - c.x) - Math.atan2(d.at.z - c.z, d.at.x - c.x);
      d.turn += Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      d.hum?.level(d.turn > 2 ? Math.min(1, (d.turn - 2) / 6) : 0);
      if (d.turn > 14 && this.buzz < 0.5) { this.buzz = 0.6; this.wakes.breakfast.v += 1.5; }
    }
    if ((d.what === 'ink' || d.what === 'wood' || d.what === 'ring') && strokes.length < 1400 && at.z < this.set!.front - 0.1) {
      const n = Math.max(1, Math.ceil(step / 0.02));
      for (let i = 1; i <= n; i++) {
        const u = i / n, px = d.at.x + (at.x - d.at.x) * u, pz = d.at.z + (at.z - d.at.z) * u;
        if (d.what === 'ink') { if (d.ink > 0.05) strokes.push({ x: px, z: pz, r: 0.03 + 0.055 * d.ink * (1 - Math.min(0.5, step)), ink: Math.min(1, d.ink * 1.6), rub: 0, seed: (strokes.length * 0.013) % 1 }); d.ink -= step * 0.18 / n; }
        else if (i % 2) strokes.push({ x: px, z: pz, r: 0.085, ink: 0, rub: 0.4, seed: (strokes.length * 0.013) % 1 });
      }
    }
    d.at = at;
    this.wake();
  };

  private up = () => {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    d.hum?.stop();
    const far = d.moved > 0.08;
    if (d.what === 'pawn') {
      // Dragged: he takes the square ahead if that is where he was put, and no other.
      const at = this.board.root.worldToLocal(d.at.clone()), next = this.board.square(0, (visit.pawn + 1) % 3);
      return this.push(!far || Math.hypot(at.x - next.x, at.z - next.z) < 0.5);
    }
    if (d.what === 'seal') return this.stamp(far ? d.at : null);
    if (d.what === 'ink') return far ? this.carry('brush', [[260, { ...this.home.brush, at: this.home.brush.at.clone().setY(0.7) }], [220, this.home.brush]]) : this.write();
    if (far) return;
    if (d.what === 'thread') return;

    if (d.what === 'king') return this.bow(d.x, d.y);
    if (d.what === 'board') { noises.place(0.7); this.thump(this.place.board, 0.03); return this.o.onBoard(); }
    this.strike(d.at, d.what === 'ring', d.x, d.y);
  };

  /** Knuckles on the wood: it sounds, everything near jumps, and what is special about this place answers. */
  private strike(at: Vector3, ring: boolean, x: number, y: number) {
    const knot = at.distanceTo(this.place.knot) < 0.42, line = this.lines.find((l) => x > l.x && x < l.x + l.w && y > l.y && y < l.y + l.h);
    if (ring) this.wet();
    else if (line) { noises.chip(); this.chip(at, line.size > 40 ? 5 : 3); }
    else if (knot) { noises.hollow(); this.scenes.start().effect(640, () => { noises.hollow(); this.thump(at, 0.085); }); }
    else noises.knock();
    if (!line) strokes.push({ x: at.x, z: at.z, r: 0.1, ink: 0, rub: 0.55, seed: Math.random() });
    this.thump(at, ring ? 0.03 : 0.06);
    const now = performance.now();
    this.knocks = [...this.knocks.filter((t) => now - t < 2600), now];
    if (this.knocks.length >= 3) { this.knocks = []; this.answer(); } else if (!ring) this.stir();
    this.wake();
  }
  /** The old ring of the cup is wet again, all the way round. */
  private wet() {
    const c = this.place.ring;
    let k = 0;
    noises.ping();
    this.scenes.start().tween(0, 620, (v) => { for (; k < v * 46; k++) { const a = (k / 46) * Math.PI * 2 - 2; strokes.push({ x: c.x + Math.cos(a) * 0.43, z: c.z + Math.sin(a) * 0.43, r: 0.045, ink: 0, rub: 0.95, seed: k * 0.02 }); } }, inOut);
  }
  /** Pale curls fly out of the letters. */
  private chip(at: Vector3, n: number) {
    for (let i = 0; i < n; i++) visit.chips.push({ x: at.x, y: 0.02, z: at.z, r: Math.random() * 6, s: 0.02 + Math.random() * 0.03, vx: Math.random() * 2.2 - 1.1, vz: Math.random() * 1.6 - 0.3, vy: 1.3 + Math.random() * 1.3 });
    visit.chips.splice(0, visit.chips.length - 40);
  }
  private pluck() { noises.pluck(); if (this.o.motion === 'full') this.buzz = 1; }

  /** Carries the brush or the seal from hold to hold. */
  private carry(what: 'brush' | 'seal', way: [ms: number, to: Pose, done?: () => void][]) {
    const s = this.scenes.start(), quick = this.o.motion === 'off';
    let t = 0, at: Pose = { at: this[what].position.clone(), q: this[what].quaternion.clone() };
    for (const [ms, to, done] of way) {
      const a = at, n = quick ? 0 : ms;
      s.tween(t, n, (v) => { this[what].position.lerpVectors(a.at, to.at, v); this[what].quaternion.slerpQuaternions(a.q, to.q, v); }, inOut);
      t += n;
      if (done) s.call(t, done);
      at = to;
    }
    this.wake();
  }
  private busy = { brush: false, seal: false };
  /** The painter signs. Without a place of your own choosing, he signs beside his strokes. */
  private stamp(at: Vector3 | null) {
    if (this.busy.seal) return;
    this.busy.seal = true;
    const k = visit.stamps.length, f = this.place.free, tall = this.plan!.tall, size = tall ? 0.8 : 1;
    const x = at?.x ?? f.x + (tall ? 0.42 : 0.28) + Math.sin(k * 2.4) * 0.16, z = Math.min(this.set!.front - 0.25, at?.z ?? f.z + 0.12 + Math.cos(k * 2.4) * 0.16), yaw = (at ? 0.1 : -0.1) + Math.sin(k * 5) * 0.16;
    const over = pose(x, 0.85, z, yaw, 'x', Math.PI / 2), down = pose(x, 0.327 * size, z, yaw, 'x', Math.PI / 2), h = this.home.seal;
    this.carry('seal', [[at ? 90 : 430, over], [130, down, () => {
      noises.stamp();
      // Under the block the print waits until it is lifted.
      visit.stamps.push({ x, z: z - 0.135 * size, r: yaw });
      visit.stamps.splice(0, visit.stamps.length - 16);
      this.set!.stamps.put(visit.stamps);
      this.thump(new Vector3(x, 0, z), 0.05);
    }], [240, down], [200, over], [430, { at: h.at.clone().setY(0.4), q: h.q }], [150, h, () => { this.busy.seal = false; noises.place(0.5); }]]);
  }
  /** The brush gets up, writes one thing and lies down again. */
  private write() {
    if (this.busy.brush) return;
    this.busy.brush = true;
    const n = visit.strokes++, f = this.place.free, k = this.plan!.tall ? 0.8 : 1, cx = f.x + Math.sin(n * 2.1) * 0.1 * (n > 2 ? 2 : 1), cz = f.z - 0.12 + Math.cos(n * 1.7) * 0.1;
    // A circle in one breath; a bird; a line with a hook, like the first letter anybody learns.
    const way = [
      (u: number) => { const a = -1.2 - u * 5.7; return [Math.cos(a) * 0.3, Math.sin(a) * 0.25, 0.052 * (1 - u * 0.72)] as const; },
      (u: number) => { const t = u * 2 - 1, a = Math.abs(t); return [t * 0.38, -Math.sin(a * 2.4) * 0.17 + 0.05, 0.012 + 0.04 * Math.sin(a * 3)] as const; },
      (u: number) => (u < 0.82 ? [-0.36 + u * 0.88, Math.sin(u * 3) * -0.04, 0.03 + 0.03 * Math.abs(Math.cos(u * 3.8))] : [0.36 - (u - 0.82) * 0.5, (u - 0.82) * 1.1 - 0.02, 0.05 * (1 - (u - 0.82) * 4.6)]) as [number, number, number],
    ][n % 3]!;
    const tip = (u: number, up = 0.03) => { const [x, z] = way(u); return pose(cx + x * k, up, cz + z * k, WRITE + u * 0.1, 'z', 0.92 - u * 0.1); };
    const h = this.home.brush, still = this.o.motion === 'off', ms = still ? 0 : 640;
    let done = 0;
    const ink = (v: number) => { for (; done <= v * 60; done++) { const [x, z, r] = way(done / 60); strokes.push({ x: cx + x * k, z: cz + z * k, r: r * k, ink: 0.95, rub: 0, seed: (n * 0.31 + done * 0.004) % 1 }); } };
    this.carry('brush', [[170, { at: h.at.clone().setY(0.75), q: h.q }], [420, tip(0, 0.25)], [110, tip(0), () => {
      noises.stroke(0.6);
      this.scenes.start().tween(0, ms, (v) => { ink(v); this.hold('brush', tip(v)); }, inOut).call(ms, () => {
        this.carry('brush', [[150, tip(1, 0.35)], [440, { at: h.at.clone().setY(0.6), q: h.q }], [170, h, () => { this.busy.brush = false; noises.dip(); }]]);
      });
    }]]);
  }
  /** One square ahead, and from the end of what can be seen, home again. Somebody always watches. */
  private push(ahead = true) {
    const B = this.board, from = this.pawn.position.clone(), rank = visit.pawn;
    if (ahead) visit.pawn = rank < 2 ? rank + 1 : 0;
    const to = B.square(0, visit.pawn), s = this.scenes.start(), full = this.o.motion === 'full', ms = this.o.motion === 'off' ? 0 : 340;
    s.tween(0, ms, (v) => { this.pawn.position.lerpVectors(from, to, v); if (full) this.pawn.position.y += Math.sin(v * Math.PI) * 0.3; }, inOut).call(ms, () => { noises.place(); this.thump(this.place.board, 0.02); });
    if (ahead) this.look(520);
    this.wake();
  }
  private get standing() { return this.kings[this.o.last?.result === 'b' ? 'b' : 'w']; }
  private turning = false;
  /** The king turns to the pawn, bends a little over it, and turns back. */
  private look(after: number) {
    if (this.turning || this.fallen) return;
    const k = this.standing, home = 0.24, quiet = this.o.motion !== 'full', lean = visit.pawn === 1 ? 0.16 : 0.1;
    this.turning = true;
    const at = (v: number) => { k.root.rotation.y = home + v * 0.95; if (!quiet && !this.fallen) k.body.rotation.set(0, 0, v * lean); };
    this.scenes.start().tween(after, 380, at, inOut).effect(after + 300, () => noises.place(0.4)).tween(after + 1250, 420, (v) => at(1 - v), inOut).call(after + 1700, () => { this.turning = false; });
  }
  private fallen = false;
  /** A push: the king falls over his foot, the pawn comes to look, and he stands up again. */
  private bow(x: number, y: number) {
    const { last } = this.o, k = this.standing, v = new Vector3(0, 0.6, 0).applyMatrix4(k.body.matrixWorld).project(this.camera);
    const stands = Math.hypot((v.x * 0.5 + 0.5) * this.plan!.w - x, (0.5 - v.y * 0.5) * this.plan!.h - y) < this.plan!.s * 0.8, full = this.o.motion === 'full', s = this.scenes.start();
    if (!stands) {
      // The loser of the last game lies where he fell and only rolls.
      const l = this.kings[k === this.kings.w ? 'b' : 'w'], { x: x0, z: z0 } = l.root.position, a = l.root.rotation.y;
      noises.place();
      if (full && last && last.result !== 'draw') s.tween(0, 1500, (u) => { l.body.rotation.x = u * 0.9; l.root.position.set(x0 + Math.sin(a) * u * 0.26, 0, z0 + Math.cos(a) * u * 0.26); }, wobble(1.5, 2)).effect(420, () => noises.tick()).effect(860, () => noises.tick());
      return this.wake();
    }
    if (this.fallen) return noises.place(0.4);
    this.fallen = true;
    // Away from the pawn's feet: towards you on a wide table, up the board on a phone. A quiet table only lets him lean.
    const way = this.plan!.tall ? -1 : 1, axis = new Vector3(way, 0, 0.35).normalize(), out = new Vector3(-axis.z, 0, axis.x).multiplyScalar(0.33), end = full ? Math.PI / 2 + 0.115 : 0.22;
    const fall = (u: number) => { const t = u * end; k.body.quaternion.setFromAxisAngle(axis, t); k.body.position.set(out.x * (1 - Math.cos(t)), 0.33 * Math.sin(t), out.z * (1 - Math.cos(t))); };
    noises.tick();
    const drop = full ? 520 : 700, home = this.board.square(0, visit.pawn), side = this.pawn.rotation.y;
    s.tween(0, drop, fall, (u) => u ** 2.4)
      .effect(drop, () => { if (full) { noises.place(1.2); noises.thud(); this.thump(this.place.board, 0.05); } })
      .tween(drop, full ? 420 : 1, (v) => { if (full) fall(1 - v * 0.05); }, wobble(1, 3));
    if (full) s.tween(drop + 420, 340, (v) => { this.pawn.position.copy(home).add(new Vector3(0.16 * v, Math.sin(v * Math.PI) * 0.26, 0)); this.pawn.rotation.z = -0.13 * v; }, inOut).effect(drop + 760, () => noises.place(0.6));
    const up = drop + (full ? 1700 : 500);
    s.tween(up, 760, (v) => fall(1 - v), inOut).effect(up + 740, () => noises.place(0.8));
    if (full) s.tween(up + 900, 340, (v) => { this.pawn.position.copy(home).add(new Vector3(0.16 * (1 - v), Math.sin(v * Math.PI) * 0.26, 0)); this.pawn.rotation.z = -0.13 * (1 - v); }, inOut).effect(up + 1240, () => noises.place(0.5));
    s.call(up + 1300, () => { fall(0); this.pawn.rotation.set(0, side, 0); this.fallen = false; });
    this.wake();
  }

  /* ----- the objects know each other ----- */
  private calmUntil = 0;
  /** A knock wakes the egg; its lid rattles; a crumb rolls off and all the way to the pawn, who looks at it. */
  private stir() {
    const now = performance.now(), full = this.o.motion === 'full', w = this.wakes.breakfast;
    if (now < this.calmUntil || this.awake === 'breakfast') return;
    this.calmUntil = now + 9000;
    const s = this.scenes.start(), e = this.place.breakfast, cap = this.egg.cap;
    s.call(260, () => { w.goal = 0.34; this.gaze = { x: 0.5, y: -0.2 }; }).effect(420, () => noises.clink(0.35))
      .call(2300, () => { if (this.awake !== 'breakfast') w.goal = 0; });
    if (!full || this.o.unfinished === 'breakfast') return;
    s.tween(380, 620, (v) => { cap.rotation.z = v * 0.16; }, wobble(4, 2)).effect(560, () => noises.clink(0.25)).effect(720, () => noises.clink(0.18));
    const list = this.set!.crumbs.list, c = list[visit.rolled++ % 12]!, to = this.board.root.localToWorld(this.board.square(0, 0).setX(-0.12)).sub(e), from = new Vector3(0.3, 0.86, 0.1), tall = this.plan!.tall;
    const bend = new Vector3((from.x + to.x) / 2 - (tall ? 0.1 : 0.3), 0, Math.min(from.z, to.z) - (tall ? -0.5 : 0.35)), p = new Vector3();
    s.tween(760, 330, (v) => { c.x = from.x + v * 0.24; c.z = from.z - v * 0.1; c.y = from.y * (1 - v * v); c.s = 0.05; c.vx = c.vz = c.vy = 0; })
      .effect(1090, () => noises.tick())
      .tween(1090, 2100, (v) => {
        const a = p.set(from.x + 0.24, 0, from.z - 0.1).multiplyScalar((1 - v) ** 2).addScaledVector(bend, 2 * v * (1 - v)).addScaledVector(to, v * v);
        c.x = a.x; c.z = a.z; c.y = Math.abs(Math.sin(v * 16)) * 0.06 * (1 - v); c.r += 0.25; this.set!.crumbs.place();
      }, (u) => 1 - (1 - u) ** 1.8)
      .effect(3150, () => noises.tick())
      .tween(3260, 700, (v) => { if (!this.fallen) this.pawn.rotation.x = v * 0.3; }, thereAndBack).call(3980, () => { if (!this.fallen) this.pawn.rotation.x = 0; });
    this.wake();
  }

  /** Knock three times, and somebody under the table knocks back. */
  private answer() {
    const s = this.scenes.start();
    for (const t of [1100, 1430, 1900]) s.effect(t, () => { noises.knock(0, 1.25); this.thump(null, 0.09); });
    s.effect(2500, () => { this.wakes.breakfast.goal = 1; this.gaze = { x: 0, y: 0.55 }; }).call(4200, () => { if (this.awake !== 'breakfast') this.wakes.breakfast.goal = 0; });
  }
  private thump(at: Vector3 | null, k: number) {
    if (this.o.motion !== 'full') return;
    for (const c of this.set!.crumbs.list) {
      const d = at ? Math.hypot(c.x + this.place.breakfast.x - at.x, c.z + this.place.breakfast.z - at.z) : 0.4;
      if (d < 1.4) c.vy = k * 22 * (1 - d / 1.4) * (0.6 + c.r * 0.08);
    }
    const p = new Vector3();
    for (const l of [...this.loose, this.eggJump]) {
      const far = at ? (l === this.eggJump ? this.place.breakfast : l.o.getWorldPosition(p)).distanceTo(at) : 1;
      if (far < 2.8 && !l.y) l.v = k * 24 * (1 - far / 2.8) * l.ease;
    }
    const near = at ? Math.max(0, 1 - at.distanceTo(this.place.breakfast) / 2.5) : 1;
    if (near) this.scenes.start().tween(0, 380, (v) => { this.jolt = v * k * 1.6 * near; }, wobble(3, 4));
  }
  private flick(at: Vector3, dx: number, dz: number) {
    const e = this.place.breakfast;
    let hit = false;
    for (const c of this.set!.crumbs.list) {
      const x = c.x + e.x - at.x, z = c.z + e.z - at.z, d = Math.hypot(x, z);
      const tap = !dx && !dz;
      if (d > (tap ? 0.3 : 0.17)) continue;
      const push = tap ? 2.4 - d * 4 : 1;
      if (tap) c.vy = 0.8 + c.s * 12;
      c.vx += ((x / (d + 0.02)) * 0.8 + dx * 12) * push; c.vz += ((z / (d + 0.02)) * 0.8 + dz * 12) * push;
      hit = true;
    }
    if (hit) { noises.tick(); this.wake(); }
  }

  private gaze = { x: 0.12, y: -0.3 };

  /* ----- the moth ----- */

  private fly(where: 'book' | 'egg' | 'away') {
    const f = this.flight, b = this.place.paper, e = this.place.breakfast;
    if (!f.on) { f.at.set(b.x + 4, 4.5, b.z - 5); f.on = true; }
    f.from.copy(f.at);
    // It has another favourite place on every visit: the book, the king's cross, the spool.
    const top = this.standing.root.getWorldPosition(new Vector3()), sp = this.place.story;
    const rest = [new Vector3(b.x - 0.25, BOOK.h + 0.13, b.z + 0.62), top.add(new Vector3(0, 1.62 * (this.plan!.tall ? 0.82 : 1), 0)), new Vector3(sp.x, this.plan!.tall ? 0.48 : 0.58, sp.z)][(TODAY >> 2) % 3]!;
    f.to.copy(where === 'book' ? rest : where === 'egg' ? new Vector3(e.x, 1.7, e.z + 0.02) : new Vector3(b.x + 3, 6, b.z - 6));
    f.u = 0; f.where = where; f.sits = false; f.sat = 0;
    f.ms = where === 'away' ? 1700 : where === 'egg' ? 2600 : 4200;
    noises.flutter();
  }
  private shoo() { this.fly('away'); this.quiet = 0; }
  private flutter(dt: number) {
    const f = this.flight, m = this.moth;
    m.root.visible = f.on;
    if (!f.on) return false;
    if (!f.sits) {
      f.u = Math.min(1, f.u + dt / f.ms);
      const u = f.u, k = inOut(u), w = Math.sin(u * Math.PI), old = f.at.clone();
      f.at.lerpVectors(f.from, f.to, k).add(new Vector3(Math.sin(u * 19) * 0.6 * w, w * 1.1 + Math.sin(u * 31) * 0.22 * w, Math.cos(u * 14) * 0.6 * w));
      m.flap(Math.sin(this.clock * 0.055) * 1.05 * (u > 0.97 ? 0.4 : 1));
      if (old.distanceTo(f.at) > 1e-4) m.root.rotation.y += (Math.atan2(old.x - f.at.x, old.z - f.at.z) - m.root.rotation.y) * 0.15;
      if (u === 1) { if (f.where === 'away') { f.on = false; m.root.visible = false; } else f.sits = true; }
      m.root.position.copy(f.at);
      return true;
    }
    f.sat += dt;
    // Sits with its wings half closed and opens them once in a while.
    const beat = f.sat % 5200;
    m.flap(beat < 900 ? 0.12 + 0.5 * Math.sin((beat / 900) * Math.PI) ** 2 : 0.12);
    return beat < 900;
  }

  /* ----- one moment ----- */

  frame(ms: number): number {
    if (this.stopped || !this.still || !this.set || this.paused || this.away) return Infinity;
    const dt = ms / 1000, { motion } = this.o, set = this.set;
    this.clock += ms;
    // While the table rests, frames are rare and `ms` is short: patience is measured in real time.
    const now = performance.now(), real = Math.min(400, now - this.seen);
    this.seen = now;
    let busy = this.scenes.active() || this.dirty;
    this.scenes.update(ms);
    let cast = this.shadows;
    this.shadows = this.dirty = false;

    // Objects
    for (const t of THINGS) if (this.wakes[t].step(dt, motion)) busy = cast = true;
    const w = this.wakes, u = this.o.unfinished;
    for (const [t, x] of this.others) x.wake?.(w[t].x);
    this.egg.open = Math.max(0, w.breakfast.x);
    if (this.egg.open > 0.02) {
      const l = this.egg.look, g = this.flight.sits && this.flight.where === 'egg' ? { x: 0, y: -0.6 } : this.gaze, turn = this.egg.root.rotation.y;
      const dx = g.x - turn * 0.8 - l.x, dy = g.y - l.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.004) { const k = 1 - Math.exp(-dt * 11); l.x += dx * k; l.y += dy * k; busy = true; }
      this.egg.apply();
    }
    const e = this.egg.root;
    for (const l of [...this.loose, this.eggJump]) {
      if (!l.y && !l.v) continue;
      const old = l.y;
      l.v -= 9.8 * dt;
      l.y = Math.max(0, l.y + l.v * dt);
      if (!l.y) { l.v = l.v < -0.6 ? -l.v * 0.32 : 0; if (this.o.motion === 'full' && l.v) noises.tick(); }
      l.o.position.y += l.y - old;
      busy = cast = true;
    }
    e.position.y = this.hop + this.eggJump.y;
    e.scale.y = (this.plan!.tall ? 1 : 1.06) * (1 - this.squash);
    e.rotation.z = this.jolt;
    this.spool.root.rotation.x = this.jolt * 0.6;
    this.book.open = (u === 'paper' ? (this.plan!.tall ? 0.68 : 0.8) : 0) + w.paper.x * (u === 'paper' ? 0.12 : 0.52);
    // Falling into it opens it the rest of the way.
    if (this.toward === 'paper') this.book.open += (0.92 - this.book.open) * this.near;
    // On a phone the book lies close behind: the scroll must stop before it.
    const { tall } = this.plan!;
    this.scroll.out = Math.max(0.06, (u === 'ink' ? (tall ? 0.5 : 0.56) : 0.12) + w.ink.x * (u !== 'ink' ? (tall ? 0.3 : 0.4) : tall ? 0.03 : 0.2));
    if (u === 'ink') this.inkGoal = Math.max(0.8, this.inkGoal);
    if (this.scroll.grown < this.inkGoal && (w.ink.goal || u === 'ink')) {
      this.scroll.grown = visit.grown = motion === 'off' ? this.inkGoal : Math.min(this.inkGoal, this.scroll.grown + dt * 0.3);
      busy = true;
    }
    if (this.buzz > 0.01) { this.buzz *= Math.exp(-dt * 3.2); set.thread.time.value += dt; busy = true; } else this.buzz = 0;
    set.thread.swing.value = this.buzz;
    if (this.spin.v > 0.02) { this.spin.v *= Math.exp(-dt * 2.6); this.spin.x += this.spin.v * dt; busy = cast = true; } else this.spin.v = 0;
    const roll = w.story.x * 0.9 + this.spin.x;
    if (roll !== this.roll) { this.roll = roll; this.spool.roll.rotation.x = roll; }

    // Lamp
    const s = this.swing;
    if (!s.held && (Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.vx) + Math.abs(s.vy) > 0.002)) {
      s.vx += (-s.x * 13 - s.vx * 0.85) * dt; s.vy += (-s.y * 13 - s.vy * 0.85) * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      busy = cast = true;
    } else if (!s.held) s.x = s.y = s.vx = s.vy = 0;
    else cast = true;
    const c = this.chain, L = 5;
    c.rotation.set(-s.y * 0.2, 0, s.x * 0.2);
    c.position.copy(this.place.chain).add(new Vector3(-Math.sin(-s.x * 0.2) * L, L - Math.cos(s.x * 0.2) * Math.cos(s.y * 0.2) * L, Math.sin(s.y * 0.2) * L));
    if (this.moon) this.darkFor += real;

    // Drawer
    if (this.open.step(dt, motion)) busy = cast = true;
    set.drawer.root.position.z = set.front - 0.03 + AJAR + this.open.x * (set.drawer.depth - AJAR);
    set.drawer.men.forEach((m, i) => { m.children[0]!.rotation.x = this.open.x * (i ? 2.4 : -3.1); });

    // Crumbs
    let moving = false;
    for (const b of [...set.crumbs.list, ...set.chips.list]) {
      if (!b.vx && !b.vz && !b.vy && !b.y) continue;
      moving = true;
      b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; b.r += (Math.abs(b.vx) + Math.abs(b.vz)) * dt * 9;
      const drag = Math.exp(-dt * (b.y > 0 ? 0.6 : 6));
      b.vx *= drag; b.vz *= drag;
      b.vy -= 9 * dt;
      if (b.y <= 0) { b.y = 0; b.vy = b.vy < -0.5 ? -b.vy * 0.3 : 0; if (Math.abs(b.vx) + Math.abs(b.vz) < 0.02) b.vx = b.vz = 0; }
    }
    if (moving) { set.crumbs.place(); set.chips.place(); busy = cast = true; }

    // Patience
    const watching = !this.toward && !this.drag;
    if (watching) this.quiet += real;
    if (this.flutter(this.flight.sits ? real : ms)) busy = cast = true;
    const f = this.flight;
    if (motion === 'full' && watching && !this.moon) {
      if (!f.on && this.quiet > 16000) this.fly('book');
      else if (f.sits && f.where === 'book' && f.sat > 24000) this.fly('egg');
      else if (f.sits && f.where === 'egg' && f.sat > 600 && f.sat < 6000) { w.breakfast.goal = 0.8; }
      else if (f.sits && f.where === 'egg' && f.sat > 9000) { this.shoo(); if (this.awake !== 'breakfast') w.breakfast.goal = 0; }
    }
    if (f.sits && f.where === 'book' && w.paper.goal > 0.5) this.shoo();
    if (f.sits && f.where === 'egg' && this.awake === 'breakfast' && this.hop > 0.01) this.shoo();
    if (this.moon && f.sits) this.shoo();
    this.idle -= real;
    if (this.idle < 0 && watching) {
      this.idle = 6000 + Math.random() * 6000;
      if (motion === 'full' && !this.awake) {
        if (Math.random() < 0.55) { w.breakfast.goal = 0.3; this.gaze = { x: Math.random() * 1.2 - 0.6, y: -0.25 }; this.scenes.start(true).call(1100, () => { if (this.awake !== 'breakfast') w.breakfast.goal = 0; }); }
        else if (Math.random() < 0.6) { w.paper.goal = 0.07; this.scenes.start(true).call(420, () => { if (this.awake !== 'paper') w.paper.goal = 0; }); }
        else this.scenes.start(true).tween(0, 700, (v) => { this.jolt = v * 0.03; }, wobble(2, 3));
        busy = true;
      }
    }

    // Leaning in with the pointer
    const n = this.lean, k = 1 - Math.exp(-dt * 4);
    if (Math.abs(n.gx - n.x) + Math.abs(n.gy - n.y) > 0.004) { n.x += (n.gx - n.x) * k; n.y += (n.gy - n.y) * k; busy = true; }

    if (set.marks.update()) busy = true;
    if (busy) {
      if (cast || this.hop) this.touchGround();
      this.light();
      this.aim();
      // Shadows cost more than everything else together: on a card that struggles they follow every second frame, or every third.
      if (cast || this.scenes.active()) this.owed = true;
      if (this.owed && ++this.beat % Math.min(3, this.level + 1) === 0) { this.owed = false; this.lamp.shadow.needsUpdate = this.shade.stale = true; }
      if (this.owed) this.dirty = true;
      this.measure();
      this.gl.render(this.world, this.camera);
      return 0;
    }
    // Nothing moves: sleep until the next small thing.
    return f.on ? 90 : 250;
  }

  /** Frames over whole seconds, long stops included: a graphics card that falls behind takes frames quickly and then blocks. */
  private pace = { from: 0, n: 0, last: 0 };
  private measure() {
    const p = this.pace, now = performance.now();
    if (now - p.last > 900) { p.from = now; p.n = 0; }
    p.last = now;
    p.n++;
    if (now - p.from < 1200) return;
    const fps = (p.n * 1000) / (now - p.from);
    p.from = now; p.n = 0;
    // The first steps are cheap to give and come early; after them, 30 is the floor.
    if (this.level < FINE.length - 1 && fps < (this.level < 2 ? 42 : 34)) this.slower(fps < 24 ? 2 : 1);
  }

  get info() { return { calls: this.gl.info.render.calls, triangles: this.gl.info.render.triangles, pace: this.runner.pace, ratio: this.gl.getPixelRatio(), programs: this.gl.info.programs?.length }; }

  dispose() {
    if (this.stopped) return;
    this.stopped = true;
    clearTimeout(this.timer);
    this.runner.stop();
    this.drag?.hum?.stop();
    this.host.removeEventListener('pointerdown', this.down);
    removeEventListener('pointermove', this.move);
    removeEventListener('pointerup', this.up);
    removeEventListener('pointercancel', this.cancel);
    this.host.removeEventListener('touchstart', this.grip);
    this.gl.domElement.removeEventListener('webglcontextlost', this.lost);
    this.clear();
    free(this.world);
    for (const t of [this.noise, this.env, this.cookies.lamp, this.cookies.moon]) t.dispose();
    this.scroll.seen.uMap.value.dispose();
    this.shade.dispose();
    this.lamp.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
    this.gl.domElement.remove();
  }
}

/** Development: the still picture for the first moment, made by the scene itself. In the console: `await table.picture()`. */
if (import.meta.env.DEV) Object.assign(TableScene.prototype, {
  async picture(this: { gl: WebGLRenderer; world: World3; camera: PerspectiveCamera; on: number; arrive: number; near: number; set: { root: Group }; light(): void; aim(): void; lamp: SpotLight; plan: Plan }) {
    this.on = 0.2; this.arrive = 0; this.near = 0;
    // Without the carved words: the page writes them itself until the lamp is on.
    const words = this.set.root.children.filter((o) => ((o as Mesh).material as { emissiveMap?: Texture })?.emissiveMap);
    for (const o of words) o.visible = false;
    this.light(); this.aim();
    this.lamp.shadow.needsUpdate = true;
    this.gl.render(this.world, this.camera);
    const { w, h } = this.plan, c = document.createElement('canvas'), k = 640 / Math.max(w, h);
    c.width = w * k; c.height = h * k;
    const g = c.getContext('2d')!;
    g.filter = 'blur(2.2px)';
    g.drawImage(this.gl.domElement, 0, 0, c.width, c.height);
    for (const o of words) o.visible = true;
    return c.toDataURL('image/webp', 0.5);
  },
});

function free(root: Object3D) {
  root.traverse((o) => {
    const m = o as Mesh;
    m.geometry?.dispose();
    for (const x of [m.material].flat()) {
      if (!x) continue;
      for (const v of Object.values(x)) (v as Texture | null)?.isTexture && (v as Texture).dispose();
      x.dispose();
    }
  });
}
