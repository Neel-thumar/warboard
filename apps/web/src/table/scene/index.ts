/** The dark table: composition, light, and everything that answers a touch. Words live in Table.tsx. */
import {
  ACESFilmicToneMapping, BasicShadowMap, Color, DirectionalLight, Group, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Plane, PointLight,
  Raycaster, Scene as World3, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer, type Object3D, type SpotLight, type Texture,
} from 'three';
import type { WorldId } from '@chess/core';
import { Scenes, inOut, outCubic, ring as wobble, rng, thereAndBack } from '../../worlds/kit/timeline';
import { Runner } from '../../worlds/runner';
import type { Plan, Thing } from './layout';
import { Shade, TABLE, lamp as makeLamp, room, stuff, uniforms } from './light';
import { hum, noises } from './noises';
import { canvas, carved, noise } from './paint';
import { sheet } from './shape';
import * as make from './things';
import { Marks, bakeWood, strokes, type WoodMaps } from './wood';

export type Motion = 'full' | 'calm' | 'off';
export type Options = {
  motion: Motion;
  found: string[];
  unfinished: WorldId | null;
  /** The words move with the table while the drawer is open. */
  onShift(px: number, ms: number): void;
  onReady(): void;
  onLost(): void;
};
const THINGS: Thing[] = ['breakfast', 'paper', 'ink', 'story'];

/** What has happened on this table since the page was opened. It survives a game and coming back. */
const visit = { lamp: 0, nights: 0, grown: 0, crumbs: null as make.Bit[] | null, drawer: false };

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

const FOV = 26;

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

  private readonly egg = make.egg();
  private readonly crown = make.crown();
  private readonly book = make.book();
  private readonly scroll: ReturnType<typeof make.scroll>;
  private readonly stone = make.inkstone();
  private readonly brush = make.brush();
  private readonly seal = make.seal();
  private readonly spool = make.spool();
  private readonly moth = make.moth();
  private readonly chain = make.chain();
  private readonly mill: Mesh;

  /** Rebuilt when the window changes: table top, title, thread, crumbs. */
  private set: { root: Group; wood: WoodMaps; marks: Marks; thread: ReturnType<typeof make.thread>; drawer: ReturnType<typeof make.drawer>; bits: ReturnType<typeof make.bits>[]; crumbs: ReturnType<typeof make.bits>; front: number } | null = null;
  /** Resolves when the programs of the objects are built. Until then every call to the graphics card would wait. */
  readonly built: Promise<unknown>;
  private plan: Plan | null = null;
  private place = {} as Record<Thing | 'stone' | 'ring' | 'chain', Vector3>;
  private distance = 20;
  private ratio = 1.75;

  private readonly wakes: Record<Thing, Spring> = { breakfast: new Spring(190, 13), paper: new Spring(60, 9), ink: new Spring(38, 10), story: new Spring(120, 12) };
  private awake: Thing | null = null;
  private inkGoal = visit.grown;
  /** Camera: 0 = the whole table, 1 = inside the object. */
  private near = 0;
  private toward: Thing | null = null;
  private lean = { x: 0, y: 0, gx: 0, gy: 0 };
  private arrive = 0;
  private glow = 1;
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
  private drag: { what: 'wood' | 'ink' | 'ring' | 'moth' | 'drawer'; x: number; y: number; at: Vector3; moved: number; ink: number; turn: number; hum: ReturnType<typeof hum> } | null = null;

  constructor(private readonly host: HTMLElement, plan: Plan, private readonly o: Options) {
    this.plan = plan;
    this.gl = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // Before anything is drawn: a canvas that changes size later waits for the graphics card.
    this.size();
    const { gl, world } = this;
    // Asked now, remembered later: any question after the programs are ordered waits for all of them.
    gl.capabilities.getMaxAnisotropy();
    gl.toneMapping = ACESFilmicToneMapping;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = BasicShadowMap;
    gl.domElement.setAttribute('aria-hidden', 'true');
    gl.domElement.addEventListener('webglcontextlost', this.lost);
    host.append(gl.domElement);
    this.noise = noise();
    this.env = room(gl);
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
    uniforms.uTaps.value = devicePixelRatio < 1.4 ? 16 : 9;
    uniforms.uSeek.value = devicePixelRatio < 1.4 ? 14 : 8;
    this.scroll = make.scroll(this.noise);
    this.mill = new Mesh(make.mill(), new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: 2 }));
    this.mill.castShadow = true;
    this.moth.root.visible = false;
    this.moth.root.scale.setScalar(0.85);
    this.night.position.set(2.5, 3, 6);
    world.add(this.lamp, this.lamp.target, this.night, this.fill, this.ember, this.egg.root, this.book.root, this.scroll.root, this.stone, this.brush, this.seal, this.spool.root, this.moth.root, this.chain, this.mill);
    this.scroll.grown = visit.grown;
    if (visit.drawer) this.open.goal = this.open.x = 1;
    this.lamp.intensity = 0;
    this.runner = new Runner(this, () => {});
    host.addEventListener('pointerdown', this.down);
    addEventListener('pointermove', this.move, { passive: true });
    addEventListener('pointerup', this.up);
    addEventListener('pointercancel', this.up);
    this.built = this.warm();
    if (import.meta.env.DEV) (window as unknown as { table: TableScene }).table = this;
  }

  /** Under two million pixels are enough for a picture this soft, and all that a small graphics chip can carry. */
  private sharp() { return Math.min(devicePixelRatio, this.ratio, Math.sqrt(1.7e6 / (this.plan!.w * this.plan!.h))); }
  private size() {
    const { gl } = this, { w, h } = this.plan!, ratio = this.sharp(), c = gl.domElement;
    if (c.width === Math.floor(w * ratio) && c.height === Math.floor(h * ratio)) return;
    gl.setPixelRatio(ratio);
    gl.setSize(w, h);
  }
  private lost = (e: Event) => { e.preventDefault(); if (!this.stopped) this.o.onLost(); };
  private slower = () => {
    if (this.ratio > 1.25) this.ratio = 1.25;
    else if (this.ratio > 1) this.ratio = 1;
    else return;
    this.size();
    this.wake();
  };
  private wake() { this.dirty = true; this.runner.wake(); }

  /* ----- composition ----- */

  private aim() {
    const p = this.plan!, pitch = (p.pitch * Math.PI) / 180, c = this.camera, n = this.near;
    const to = new Vector3(0, 0, this.open.x * 0.62);
    let d = this.distance, tilt = pitch;
    if (this.toward && n) {
      const goal = this.place[this.toward].clone();
      goal.y = this.toward === 'breakfast' ? 0.95 : 0.25;
      if (this.toward === 'paper') goal.add(new Vector3(0.1, 0.36, -0.3));
      to.lerp(goal, 1 - (1 - n) ** 2);
      d *= 1 - n * (this.toward === 'paper' ? 0.77 : 0.86);
      tilt += n * { breakfast: -0.42, paper: -0.4, ink: 0.3, story: 0 }[this.toward];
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

  layout(plan: Plan, title: { font: string; size: number; x: number; y: number; w: number; h: number; base: number } | null) {
    this.plan = plan;
    const { camera } = this, s = plan.s;
    this.size();
    camera.aspect = plan.w / plan.h;
    camera.updateProjectionMatrix();
    this.distance = plan.h / (2 * Math.tan((FOV * Math.PI) / 360) * s);
    const keep = [this.near, this.lean, this.arrive, this.open.x] as const;
    this.near = 0; this.lean = { x: 0, y: 0, gx: 0, gy: 0 }; this.arrive = 0; this.open.x = 0;
    this.aim();
    for (const t of THINGS) this.place[t] = this.ground(plan.spot[t].x, plan.spot[t].y);
    this.place.stone = this.ground(plan.stone.x, plan.stone.y);
    this.place.ring = this.ground(plan.ring.x, plan.ring.y);
    this.place.chain = this.ground(plan.chain.x, plan.chain.y, 2.2);
    this.build(plan, title);
    [this.near, this.lean, this.arrive, this.open.x] = keep;
    this.shadows = true;
    this.wake();
  }

  private build(plan: Plan, title: Parameters<TableScene['layout']>[1]) {
    this.clear();
    const root = new Group(), { gl, world } = this;
    const a = this.ground(0, 0), b = this.ground(plan.w, 0), front = this.ground(0, plan.edge).z;
    const region = new Vector4(a.x - 0.4, a.z - 0.4, b.x - a.x + 0.8, front - a.z + 1.5);
    this.tableUniforms.uRegion.value = region;
    const knot = this.ground(plan.knot.x, plan.knot.y), ring = this.place.ring;
    const wood = bakeWood(gl, this.noise, region, plan.tall, new Vector2(knot.x, knot.z), new Vector2(ring.x, ring.z), gl.capabilities.maxTextureSize < 4096);
    const marks = new Marks(gl, this.noise, region);
    marks.update();
    this.tableUniforms.uMarks.value = marks.target.texture;

    this.shade.region(region, plan.tall ? 1 : 0.95);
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

    const drawer = make.drawer(top);
    const mid = this.ground(plan.drawer, plan.edge);
    drawer.root.position.set(mid.x, -0.17, front - 0.03);
    const dg = (drawer.root.getObjectByName('front') as Mesh).geometry, dp = dg.attributes.position!, du = dg.attributes.uv!;
    for (let i = 0; i < dp.count; i++) du.setXY(i, (mid.x + dp.getX(i) - region.x) / region.z, 1 - (front + 0.5 - dp.getY(i) - region.y) / region.w);
    root.add(drawer.root);

    if (title) {
      // The words of the page, cut into the wood exactly where they were.
      const k = Math.min(1.75, Math.max(1.25, this.sharp() * 1.15)), pad = title.size * 0.12, x0 = title.x - pad, y0 = title.y - pad, tw = title.w + pad * 2, th = title.h + pad * 2;
      const cut = carved('Small Wars', `400 ${title.size * k}px ${title.font}`, Math.round(tw * k), Math.round(th * k), pad * k, (title.base + pad) * k, title.size * k * 0.055);
      const g = sheet(12, 6, (u, v, p) => p.copy(this.ground(x0 + u * tw, y0 + (1 - v) * th)).setY(0.0025));
      const m = new Mesh(g, stuff({ map: cut.colour, normalMap: cut.normal, roughness: 0.8, emissive: '#ffffff', emissiveMap: cut.colour, emissiveIntensity: plan.tall ? 0.17 : 0.1, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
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
    const st = this.place.stone;
    // The brush rests on the edge of the stone, its tip over the pool.
    this.brush.position.set(st.x - 0.12, 0.3, st.z - 0.12);
    this.brush.rotation.set(0, plan.tall ? 1.95 : -1.0, 0);
    this.brush.rotateZ(-0.135);
    this.brush.scale.setScalar(plan.tall ? 0.74 : 1);
    this.stone.scale.setScalar(plan.tall ? 0.8 : 1);
    this.seal.scale.setScalar(plan.tall ? 0.8 : 1);
    this.spool.root.scale.setScalar(plan.tall ? 0.82 : 1);
    this.book.root.scale.setScalar(plan.tall ? 0.95 : 1.06);
    this.seal.position.set(st.x + (plan.tall ? -0.02 : -0.98), 0, st.z + (plan.tall ? 1.02 : -0.08)); this.seal.rotation.y = plan.tall ? -0.5 : 0.5;
    this.chain.position.copy(this.place.chain);

    // One red thread runs through all three.
    const y = 0.017;
    const path: [number, number, number][] = plan.tall
      ? [[t2.x - 0.1, 0.05, t2.z - 0.22], [t2.x - 0.5, y, t2.z - 0.5], [i2.x + 0.6, y, i2.z + 0.72], [i2.x - 0.7, y, i2.z + 0.62], [i2.x - 1.45, y, i2.z + 0.1], [i2.x - 1.3, y, i2.z - 0.62], [b2.x - 1.55, y, b2.z + 0.72], [b2.x - 0.7, y, b2.z + 0.5], [b2.x + 0.3, y, b2.z - 0.4], [b2.x + 0.2, y, b2.z - 1.32], [e.x + 0.75, y, e.z + 0.75], [e.x + 0.15, y, e.z + 0.52], [e.x - 0.42, y, e.z + 0.28], [e.x - 0.4, y, e.z - 0.32], [e.x + 0.3, y, e.z - 0.38], [e.x + 0.62, y, e.z + 0.1], [e.x + 0.95, y, e.z + 0.3]]
      : [[t2.x, 0.05, t2.z + 0.24], [t2.x - 0.3, y, t2.z + 0.66], [b2.x + 1.2, y, b2.z - 1.6], [b2.x + 0.5, y, b2.z - 1.0], [b2.x - 0.5, y, b2.z + 0.35], [b2.x - 1.35, y, b2.z + 0.72], [e.x + 0.95, y, e.z + 0.4], [e.x + 0.35, y, e.z + 0.5], [e.x - 0.15, y, e.z + 0.5], [e.x - 0.5, y, e.z + 0.1], [e.x - 0.3, y, e.z - 0.4], [e.x + 0.3, y, e.z - 0.42], [e.x + 0.56, y, e.z + 0.1], [e.x + 0.6, y, e.z + 0.9], [e.x + 1.7, y, e.z + 1.62], [b2.x + 0.2, y, b2.z + 1.72], [i2.x - 1.9, y, i2.z + 1.0], [i2.x - 1.15, -0.012, i2.z + 0.3], [i2.x - 0.3, -0.012, i2.z - 0.1], [i2.x + 0.8, -0.012, i2.z], [i2.x + 1.3, y, i2.z + 0.42], [i2.x + 2.3, y, i2.z + 0.9], [i2.x + 2.05, y, i2.z + 1.3]];
    const thread = make.thread(path);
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
    this.set = { root, wood, marks, thread, drawer, bits: list, crumbs, front };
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
      else { this.crown.position.set(0.2 + n * 0.04, 0.23, -make.BOOK.d / 2 + 0.05 - n * 0.05); this.crown.rotation.set(-0.16, -0.06 - n * 0.06, 0); }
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

  private touchGround() {
    const p = this.place, c = this.shade, b = this.book.root, s = this.scroll, e = this.egg.root.position, k = this.scroll.root.scale.x, sy = s.root.rotation.y;
    if (this.o.unfinished === 'breakfast') c.set(0, e.x + 0.02, e.z + 0.05, 0.52, 0.62, 0, 0.5, 0.45, this.hop);
    else c.set(0, e.x, e.z, 0.37, 0.37, 0, 0.42, 0.36, this.hop);
    c.set(1, b.position.x - 0.04, b.position.z, make.BOOK.w / 2 + 0.06, make.BOOK.d / 2, b.rotation.y, 0.34, 0.03);
    const z = 0.34 - s.out * make.SCROLL.length;
    c.set(2, s.root.position.x + Math.sin(sy) * z * k, s.root.position.z + Math.cos(sy) * z * k, 1.05 * k, 0.09, sy, 0.3, 0.08);
    c.set(3, p.stone.x, p.stone.z, 0.45, 0.61, this.stone.rotation.y, 0.17, 0.12);
    c.set(4, this.seal.position.x, this.seal.position.z, 0.13, 0.3, this.seal.rotation.y, 0.2, 0.03);
    c.set(5, p.story.x, p.story.z, 0.38, 0.08, this.spool.root.rotation.y, 0.26, 0.06);
  }

  /** Where the other side of the quarrel stands: the shadow and the crumbs come from there. */
  private quarrel() { return this.plan!.tall ? new Vector3(0.42, 0, 0.9) : new Vector3(0.64, 0, 0.77); }
  private lampAt() {
    const p = this.plan!, W = p.w / p.s;
    return p.tall ? new Vector3(-W * 0.98, 7.2, -3.6) : new Vector3(-W * 0.64, 6.8, -2.3);
  }

  private light() {
    const p = this.plan!, l = this.lamp, W = p.w / p.s, D = p.h / p.s / Math.sin((p.pitch * Math.PI) / 180);
    l.map = this.moon ? this.cookies.moon : this.cookies.lamp;
    this.mill.visible = !this.moon;
    if (this.moon) {
      l.position.set(W * 0.5 + 3, 8.5, -3.4);
      l.target.position.set(-0.5, 0, 0.1);
      l.angle = Math.min(0.85, Math.atan((Math.max(W, D * 0.8) * 0.56) / 9.5));
      l.color.set('#8fb0e6');
      l.intensity = 40 * this.glow;
    } else {
      const s = this.swing;
      l.position.copy(this.lampAt()).add(new Vector3(s.x * 1.7, 0, s.y * 1.7));
      l.target.position.set((p.tall ? 0.35 : -0.25) + s.x * 2.6, 0, (p.tall ? -0.5 : 0.1) + s.y * 2.6);
      l.angle = p.tall ? 0.72 : 0.76;
      l.color.set(this.glow < 0.6 ? '#ff9f52' : '#ffd3a4').lerp(new Color('#ffd3a4'), this.glow);
      l.intensity = (p.tall ? 88 : 92) * this.glow * (0.25 + 0.75 * this.arrive);
    }
    uniforms.uSoft.value = (this.moon ? 0.014 : 0.026) / Math.tan(l.angle);
    this.fill.intensity = this.moon ? 0.5 : 0.05 + 0.1 * this.glow;
    this.world.environmentIntensity = this.moon ? 0.12 : 0.06 + 0.13 * this.glow;
    this.ember.intensity = Math.min(0.55, this.book.open) * 7;
    const b = this.book.root;
    this.ember.position.set(0.16, 0.78, 0.1).applyAxisAngle(new Vector3(0, 1, 0), b.rotation.y).add(b.position);
    // What a rough thing receives from the dim room.
    uniforms.uRoom.value.set(this.moon ? '#5f76a6' : '#a79aa8').multiplyScalar(this.moon ? 0.62 : 0.3 + 0.75 * this.glow);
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
  private warm() {
    const hidden: Object3D[] = [];
    this.world.traverse((o) => { if (!o.visible) { o.visible = true; hidden.push(o); } });
    const ready = this.gl.compileAsync(this.world, this.camera);
    for (const o of hidden) o.visible = false;
    return ready;
  }

  start() {
    // Shaders are built beside the page, not in its way; then the lamp comes up.
    this.light();
    this.aim();
    return this.warm().then(() => {
      if (this.stopped) return;
      this.still = true;
      const s = this.scenes.start();
      if (this.o.motion === 'full') s.tween(0, 2600, (v) => { this.arrive = v; }, outCubic);
      else this.arrive = 1;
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
    } else if (thing === 'breakfast') noises.clink(0.5);
    if (thing === 'paper') noises.paper();
    if (thing === 'ink') { noises.roll(); this.inkGoal = Math.min(1, Math.max(0.62, this.inkGoal + 0.25)); }
    if (thing === 'story') { noises.pluck(); this.buzz = calm ? 0 : 1; }
    this.wake();
  }

  /** The object is picked up (the camera falls to it), or put back. */
  take(thing: WorldId | null) {
    if (thing === this.toward && (thing ? this.near > 0 : true)) return;
    if (!thing && !this.near) return;
    const from = this.near;
    if (thing) { this.toward = thing; noises.dip(); }
    if (this.o.motion !== 'full') { this.near = 0; this.wake(); if (!thing) this.toward = null; else this.pause(700); return; }
    this.scenes.skip();
    this.scenes.start().tween(0, thing ? 950 : 800, (v) => { this.near = from + ((thing ? 1 : 0) - from) * v; }, thing ? (u) => u * u * (3 - 2 * u) * (0.35 + 0.65 * u) : inOut)
      .call(thing ? 950 : 800, () => { if (thing) this.pause(500); else { this.toward = null; this.jolt = 0.05; noises.thud(); this.scenes.start().tween(0, 300, (v) => { this.jolt = v * 0.04; }, wobble(2, 3)); } });
    this.paused = false;
    this.wake();
  }
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pause(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (this.toward) this.paused = true; }, ms);
  }
  resume() { clearTimeout(this.timer); this.paused = false; this.wake(); }

  update(o: Partial<Pick<Options, 'motion' | 'found' | 'unfinished'>>) {
    Object.assign(this.o, o);
    if (this.set) this.state();
    this.wake();
  }

  /** The table is left for good: nothing is drawn after the fade. */
  leave() { clearTimeout(this.timer); this.timer = setTimeout(() => { this.paused = true; this.runner.stop(); }, 700); }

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
    const st = p.stone.clone().sub(at);
    if (Math.abs(st.x) < 0.5 && Math.abs(st.z) < 0.7) { noises.dip(); this.drag = { ...spare, what: 'ink', ink: 1 }; return; }
    if (Math.abs(Math.hypot(at.x - p.ring.x, at.z - p.ring.z) - 0.4) < 0.24) this.drag = { ...spare, what: 'ring', turn: 0, hum: hum() };
    else this.drag = { ...spare, what: 'wood' };
    this.flick(at, 0, 0);
  };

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
    if (d.what === 'ring') {
      const c = this.place.ring, a = Math.atan2(at.z - c.z, at.x - c.x) - Math.atan2(d.at.z - c.z, d.at.x - c.x);
      d.turn += Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      d.hum?.level(d.turn > 2 ? Math.min(1, (d.turn - 2) / 6) : 0);
      if (d.turn > 14 && this.buzz < 0.5) { this.buzz = 0.6; this.wakes.breakfast.v += 1.5; }
    }
    if (strokes.length < 1400 && at.z < this.set!.front - 0.1) {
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
    if (d.moved > 0.08) return;
    // A tap on wood: a knock, and the print of a finger.
    noises.knock();
    strokes.push({ x: d.at.x, z: d.at.z, r: 0.1, ink: d.what === 'ink' ? 0.5 : 0, rub: 0.55, seed: Math.random() });
    this.thump(d.at, 0.035);
    const now = performance.now();
    this.knocks = [...this.knocks.filter((t) => now - t < 2600), now];
    if (this.knocks.length >= 3) { this.knocks = []; this.answer(); }
    this.wake();
  };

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
    const near = at ? Math.max(0, 1 - at.distanceTo(this.place.breakfast) / 2.5) : 1;
    if (near) this.scenes.start().tween(0, 380, (v) => { this.jolt = v * k * 1.6 * near; }, wobble(3, 4));
  }
  private flick(at: Vector3, dx: number, dz: number) {
    const e = this.place.breakfast;
    let hit = false;
    for (const c of this.set!.crumbs.list) {
      const x = c.x + e.x - at.x, z = c.z + e.z - at.z, d = Math.hypot(x, z);
      if (d > 0.17) continue;
      const push = dx || dz ? 1 : 0.4;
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
    f.to.copy(where === 'book' ? new Vector3(b.x - 0.35, make.BOOK.h + 0.13, b.z + 0.62) : where === 'egg' ? new Vector3(e.x, 1.7, e.z + 0.02) : new Vector3(b.x + 3, 6, b.z - 6));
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
    if (this.stopped || !this.still || !this.set || this.paused) return Infinity;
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
    this.egg.open = Math.max(0, w.breakfast.x);
    if (this.egg.open > 0.02) {
      const l = this.egg.look, g = this.flight.sits && this.flight.where === 'egg' ? { x: 0, y: -0.6 } : this.gaze, turn = this.egg.root.rotation.y;
      const dx = g.x - turn * 0.8 - l.x, dy = g.y - l.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.004) { const k = 1 - Math.exp(-dt * 11); l.x += dx * k; l.y += dy * k; busy = true; }
      this.egg.apply();
    }
    const e = this.egg.root;
    e.position.y = this.hop;
    e.scale.y = (this.plan!.tall ? 1 : 1.06) * (1 - this.squash);
    e.rotation.z = this.jolt;
    this.spool.root.rotation.x = this.jolt * 0.6;
    this.book.open = (u === 'paper' ? (this.plan!.tall ? 0.68 : 0.8) : 0) + w.paper.x * (u === 'paper' ? 0.12 : 0.52);
    // Falling into it opens it the rest of the way.
    if (this.toward === 'paper') this.book.open += (0.92 - this.book.open) * this.near;
    // On a phone the book lies close behind: the scroll must stop before it.
    const { tall } = this.plan!;
    this.scroll.out = Math.max(0.06, (u === 'ink' ? (tall ? 0.5 : 0.56) : 0.12) + w.ink.x * (u !== 'ink' ? 0.4 : tall ? 0.03 : 0.2));
    if (u === 'ink') this.inkGoal = Math.max(0.8, this.inkGoal);
    if (this.scroll.grown < this.inkGoal && (w.ink.goal || u === 'ink')) {
      this.scroll.grown = visit.grown = motion === 'off' ? this.inkGoal : Math.min(this.inkGoal, this.scroll.grown + dt * 0.3);
      busy = true;
    }
    if (this.buzz > 0.01) { this.buzz *= Math.exp(-dt * 3.2); set.thread.time.value += dt; busy = true; } else this.buzz = 0;
    set.thread.swing.value = this.buzz;
    const roll = w.story.x * 0.9;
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
    set.drawer.root.position.z = set.front - 0.03 + this.open.x * set.drawer.depth;
    set.drawer.men.forEach((m, i) => { m.children[0]!.rotation.x = this.open.x * (i ? 2.4 : -3.1); });

    // Crumbs
    let moving = false;
    for (const b of set.crumbs.list) {
      if (!b.vx && !b.vz && !b.vy && !b.y) continue;
      moving = true;
      b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; b.r += (Math.abs(b.vx) + Math.abs(b.vz)) * dt * 9;
      const drag = Math.exp(-dt * (b.y > 0 ? 0.6 : 6));
      b.vx *= drag; b.vz *= drag;
      b.vy -= 9 * dt;
      if (b.y <= 0) { b.y = 0; b.vy = b.vy < -0.5 ? -b.vy * 0.3 : 0; if (Math.abs(b.vx) + Math.abs(b.vz) < 0.02) b.vx = b.vz = 0; }
    }
    if (moving) { set.crumbs.place(); busy = cast = true; }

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
      if (cast || this.scenes.active()) this.lamp.shadow.needsUpdate = this.shade.stale = true;
      this.measure();
      this.gl.render(this.world, this.camera);
      return 0;
    }
    // Nothing moves: sleep until the next small thing.
    return f.on ? 90 : 250;
  }

  /** Frames per second over whole seconds: a graphics card that falls behind does so in jumps. */
  private pace = { from: 0, n: 0, last: 0 };
  private measure() {
    const p = this.pace, now = performance.now();
    if (now - p.last > 900) { p.from = now; p.n = 0; }
    p.last = now;
    p.n++;
    if (now - p.from < 1200) return;
    const fps = (p.n * 1000) / (now - p.from);
    p.from = now; p.n = 0;
    if (fps < 42) this.slower();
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
    removeEventListener('pointercancel', this.up);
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
