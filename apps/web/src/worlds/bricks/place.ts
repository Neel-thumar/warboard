/** The bedroom floor on a late afternoon, and the board: plates with knobs, a printed frame, one low sun. */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color as Tint, DirectionalLight, Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, ShadowMaterial, SRGBColorSpace, Vector3, type Material, type Scene, type Texture, type WebGLRenderer,
} from 'three';
import type { Square } from '@chess/core';
import { at } from '../kit/stage3d';
import { rng } from '../kit/timeline';
import { FLOOR } from './yard';
import { BOARD, type Part } from './parts';
import type { RoomFiles } from './room';
import { U, boardKnob, brick } from './shapes';

/** As in room.py, turned into the site's axes. */
export const SUN = new Vector3(-0.8101, 0.5446, -0.2171);
/** The pictures hold light up to this value as white (see pack.py). */
const WHITE = 1.6;
const FILES = 'abcdefgh';

export class Place {
  readonly sun = new DirectionalLight('#ffe0b5', 5.6);
  readonly board = new Group();
  private readonly tiles: InstancedMesh;
  private readonly knobs: InstancedMesh;
  private readonly squares: { name: Square; tint: Tint; base: Tint; knobs: number[] }[] = [];
  private readonly contact: CanvasRenderingContext2D;
  private readonly contactMap: CanvasTexture;
  private readonly letters: Mesh;
  private readonly own: { dispose(): void }[] = [];

  constructor(renderer: WebGLRenderer, scene: Scene, room: RoomFiles | null, quality: number) {
    const { sun } = this;
    sun.position.copy(SUN).multiplyScalar(24);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(quality ? 2048 : 1024);
    Object.assign(sun.shadow.camera, { left: -8.4, right: 8.4, top: 6.2, bottom: -5.4, near: 8, far: 40 });
    sun.shadow.normalBias = 0.022;
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 2.4;
    scene.add(sun, sun.target);
    if (room) {
      const maker = new PMREMGenerator(renderer), env = maker.fromEquirectangular(room.around);
      scene.environment = env.texture;
      maker.dispose();
      room.around.dispose();
      this.own.push(env);
      this.furnish(scene, room, renderer);
    }
    // Where a piece stands it takes light from the plates around its foot: painted anew whenever somebody moves.
    const c = document.createElement('canvas');
    c.width = c.height = 200;
    this.contact = c.getContext('2d')!;
    this.contactMap = new CanvasTexture(c);
    this.contactMap.generateMipmaps = false;
    this.contactMap.minFilter = LinearFilter;
    this.own.push(this.contactMap);
    const mat = new MeshStandardMaterial({ roughness: 0.52 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.contact = { value: this.contactMap };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 spotAt = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nspotAt = instanceMatrix * spotAt;\n#endif\nvSpot = (modelMatrix * spotAt).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nuniform sampler2D contact;')
        // Between the knobs it is darker too, as in every studded plate.
        .replace('#include <opaque_fragment>', `
          float near = texture2D(contact, vec2(vSpot.x, -vSpot.z) / 10. + .5).r * smoothstep(-.12, -.01, vSpot.y);
          vec2 cell = abs(fract(vSpot.xz * 5.) - .5);
          float foot = smoothstep(.27, .36, length(cell)) * (1. - smoothstep(.36, .5, length(cell))) * step(max(abs(vSpot.x), abs(vSpot.z)), 4.) * (1. - smoothstep(0., .02, vSpot.y));
          outgoingLight *= (1. - .62 * near) * (1. - .13 * foot);
          #include <opaque_fragment>`);
    };
    const plate: Part = { kind: 'box', a: 4.97, b: 4.97, h: 2, x: 0, y: 0, z: 0, tone: 0 };
    this.tiles = new InstancedMesh(brick(plate).clone(), mat, 64);
    this.knobs = new InstancedMesh(boardKnob(), mat, 64 * 25);
    const m = new Matrix4(), r = rng('plates');
    let k = 0;
    for (let i = 0; i < 64; i++) {
      const name = `${FILES[i % 8]}${Math.floor(i / 8) + 1}` as Square, p = at(name), dark = (i + Math.floor(i / 8)) % 2 === 0;
      this.tiles.setMatrixAt(i, m.makeTranslation(p.x, -0.08, p.z));
      const base = new Tint(dark ? BOARD.dark : BOARD.light);
      base.offsetHSL(0, 0, (r() - 0.5) * 0.012);
      const own: number[] = [];
      for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) { own.push(k); this.knobs.setMatrixAt(k++, m.makeTranslation(p.x + x * U, 0, p.z + z * U)); }
      this.squares.push({ name, base, tint: base.clone(), knobs: own });
      this.colour(i, base);
    }
    for (const o of [this.tiles, this.knobs]) { o.receiveShadow = true; o.frustumCulled = false; }
    this.board.add(this.tiles, this.knobs);
    // The frame: flat tiles, one for each file and rank, a little darker towards the floor.
    const rim: Part = { kind: 'box', a: 4.97, b: 2.2, h: 2.2, x: 0, y: 0, z: 0, tone: 0 }, corner: Part = { ...rim, a: 2.2 };
    const long = new InstancedMesh(brick(rim).clone(), mat, 32), square = new InstancedMesh(brick(corner).clone(), mat, 4), tint = new Tint();
    let n = 0;
    const R = 4 + 1.11 * U;
    for (let s = 0; s < 4; s++) {
      const turn = (s * Math.PI) / 2;
      for (let i = 0; i < 8; i++) {
        m.makeRotationY(turn).multiply(new Matrix4().makeTranslation(i - 3.5, -0.08, R));
        long.setMatrixAt(n, m);
        long.setColorAt(n++, tint.set(BOARD.rim).offsetHSL((r() - 0.5) * 0.008, 0, (r() - 0.5) * 0.03));
      }
      square.setMatrixAt(s, m.makeRotationY(turn).multiply(new Matrix4().makeTranslation(R, -0.08, R)));
      square.setColorAt(s, tint.set(BOARD.rim).offsetHSL(0, 0.02, -0.05));
    }
    const under = new Mesh(new BoxGeometry(8.78, 0.12, 8.78), new MeshStandardMaterial({ color: '#6d5338', roughness: 0.5 }));
    under.position.y = FLOOR + 0.06;
    for (const o of [long, square, under]) o.receiveShadow = true;
    this.letters = this.print(R);
    this.board.add(long, square, under, this.letters);
    scene.add(this.board);
  }

  private print(R: number) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!, S = 128;
    c.width = S * 16; c.height = S;
    g.font = `600 ${S * 0.62}px "Rubik Variable", "Rubik", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    [...FILES, ...'12345678'].forEach((l, i) => g.fillText(l, S * (i + 0.5), S * 0.54));
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace; map.anisotropy = 8;
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], h = 0.15, y = 0.0105;
    const put = (x: number, z: number, glyph: number, k: number) => {
      // Readable from the side that sits there.
      for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]] as const) {
        pos.push(x + a * h * k, y, z + b * h * k); nor.push(0, 1, 0);
        uv.push((glyph + 0.5 + a * 0.5) / 16, 0.5 - b * 0.5);
      }
    };
    for (let i = 0; i < 8; i++) { put(i - 3.5, R, i, 1); put(i - 3.5, -R, i, -1); put(-R, 3.5 - i, 8 + i, 1); put(R, 3.5 - i, 8 + i, -1); }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
    geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    const o = new Mesh(geo, new MeshStandardMaterial({ map, transparent: true, color: '#f0e2c4', roughness: 0.5, depthWrite: false, opacity: 0.86 }));
    o.receiveShadow = true;
    return o;
  }
  /** A device that struggles gets a smaller shadow map. */
  ease(quality: number) {
    const { shadow } = this.sun, size = quality ? 2048 : 1024;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.setScalar(size);
    shadow.map?.dispose();
    shadow.map = null;
  }
  /** Fonts may come later than the board. */
  reprint() {
    const old = this.letters, fresh = this.print(4 + 1.11 * U);
    old.geometry.dispose();
    (old.material as MeshStandardMaterial).map!.dispose();
    old.geometry = fresh.geometry;
    old.material = fresh.material;
  }

  private furnish(scene: Scene, room: RoomFiles, renderer: WebGLRenderer) {
    const list = JSON.parse(new TextDecoder().decode(new Uint8Array(room.mesh, 4, new Uint32Array(room.mesh, 0, 1)[0]!))) as Record<string, { points: number; index: number; pos: number; uv: number; idx: number; wide: number; lo: number[]; size: number[] }>;
    const sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    for (const [name, o] of Object.entries(list)) {
      const map = room[name as 'near' | 'soft' | 'things' | 'shell'] as Texture;
      map.anisotropy = name === 'things' || name === 'shell' ? 4 : sharp;
      map.minFilter = LinearMipmapLinearFilter;
      const q = new Uint16Array(room.mesh, o.pos, o.points * 3), p = new Float32Array(o.points * 3);
      for (let i = 0; i < p.length; i++) p[i] = o.lo[i % 3]! + (q[i]! / 65535) * o.size[i % 3]!;
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(p, 3));
      g.setAttribute('uv', new BufferAttribute(new Uint16Array(room.mesh, o.uv, o.points * 2), 2, true));
      g.setIndex(new BufferAttribute(new (o.wide ? Uint32Array : Uint16Array)(room.mesh, o.idx, o.index), 1));
      const mesh = new Mesh(g, name === 'near' ? this.floor(map, room.shade) : new MeshBasicMaterial({ map, color: new Tint().setScalar(WHITE) }));
      if (name === 'near') { g.setAttribute('normal', new BufferAttribute(new Float32Array(o.points * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); mesh.receiveShadow = true; }
      mesh.position.y = FLOOR;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      scene.add(mesh);
    }
  }
  /** Its light is baked; only what a brick takes away from it is worked out now. `shade` holds the light that is left without the sun. */
  private floor(map: Texture, shade: Texture): Material {
    const mat = new ShadowMaterial();
    mat.transparent = false;
    mat.onBeforeCompile = (s) => {
      s.uniforms.picture = { value: map };
      s.uniforms.shade = { value: shade };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPic;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPic = uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPic;\nuniform sampler2D picture, shade;')
        .replace(/gl_FragColor = vec4\([^;]*;/, `gl_FragColor = vec4(texture2D(picture, vPic).rgb * ${WHITE.toFixed(2)} * mix(texture2D(shade, vPic).rgb, vec3(1.), getShadowMask()), 1.);`);
    };
    return mat;
  }

  private colour(i: number, c: Tint) {
    this.tiles.setColorAt(i, c);
    for (const k of this.squares[i]!.knobs) this.knobs.setColorAt(k, c);
  }
  /** Plates that mean something are of another colour: `mix` 0..1 towards `hex`. */
  tint(marks: Map<Square, { hex: string; mix: number }>) {
    const c = new Tint(), to = new Tint();
    let changed = false;
    this.squares.forEach((s, i) => {
      const m = marks.get(s.name);
      c.copy(s.base);
      if (m) c.lerp(to.set(m.hex), m.mix);
      if (c.equals(s.tint)) return;
      s.tint.copy(c);
      this.colour(i, c);
      changed = true;
    });
    if (changed) this.tiles.instanceColor!.needsUpdate = this.knobs.instanceColor!.needsUpdate = true;
  }
  /** `feet`: where something stands or hovers, how wide, and how near the board (1 = on it). */
  touch(feet: { x: number; z: number; r: number; near: number }[]) {
    const g = this.contact, S = 20;
    g.fillStyle = '#000';
    g.fillRect(0, 0, 200, 200);
    g.globalCompositeOperation = 'lighter';
    for (const f of feet) {
      if (f.near <= 0.02) continue;
      const x = (f.x + 5) * S, y = (f.z + 5) * S, r = f.r * S * (2.1 - 0.5 * f.near), a = f.near;
      const s = g.createRadialGradient(x, y, r * 0.42, x, y, r);
      s.addColorStop(0, `rgba(255,255,255,${0.95 * a})`);
      s.addColorStop(0.35, `rgba(255,255,255,${0.4 * a})`);
      s.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = s;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-over';
    this.contactMap.needsUpdate = true;
  }
  dispose() { for (const o of this.own) o.dispose(); }
}
