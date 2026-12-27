/** The kitchen at 05:40: the cloth that is the board, the lamp, the night window and the room behind it all. */
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, DoubleSide, FrontSide,
  Group, HalfFloatType, HemisphereLight, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, SpotLight, SRGBColorSpace, TorusGeometry, TubeGeometry, CatmullRomCurve3, Vector2, Vector3, Vector4,
  WebGLRenderTarget, type Texture, type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mix, rng } from '../kit/timeline';
import type { View } from '../kit/stage3d';
import type { Surfaces } from './surface';

/** Half size of the table under the cloth, and how far the cloth hangs. */
const TABLE = 4.72;
const DROP = 3.1;

/** Fine only where the cloth turns over the edge; on the table it is flat and its creases are only light. */
const LINES = (() => {
  const half: number[] = [];
  for (let i = 0; i <= 15; i++) half.push((i / 15) * 4.4);
  for (const d of [-0.12, 0, 0.07, 0.14, 0.21, 0.3]) half.push(TABLE + d);
  for (let i = 1; i <= 9; i++) half.push(TABLE + 0.3 + ((DROP - 0.3) * i) / 9);
  return [...half.slice(1).reverse().map((v) => -v), ...half];
})();
/** The fold in front of a heavy thing is a small, fine piece of cloth of its own. */
const PATCH = { lines: 30, half: 0.95 };

function clothGeometry(LINES: number[]) {
  const pos: number[] = [], nor: number[] = [], flat: number[] = [], index: number[] = [];
  const N = LINES.length - 1;
  const place = (u: number, v: number): [number, number, number] => {
    const cx = Math.max(-TABLE, Math.min(TABLE, u)), cz = Math.max(-TABLE, Math.min(TABLE, v));
    let ox = u - cx, oz = v - cz;
    const d = Math.hypot(ox, oz);
    if (d < 1e-5) return [u, 0, v];
    ox /= d; oz /= d;
    const corner = Math.min(Math.abs(ox), Math.abs(oz)) * 1.41;
    const along = Math.abs(ox) > Math.abs(oz) ? cz * Math.sign(ox) + 20 : cx * Math.sign(oz);
    const R = 0.16, arc = R * Math.PI * 0.5;
    const down = d < arc ? R * (1 - Math.cos(d / R)) : R + (d - arc);
    const out = d < arc ? R * Math.sin(d / R) : R;
    const loose = Math.max(0, d - 0.12) / DROP;
    const a = Math.atan2(oz, ox);
    const fold = (Math.sin(along * 2.35 + 0.6) * 0.6 + Math.sin(along * 3.9 + 1.7) * 0.32 + Math.sin(along * 1.1) * 0.35) * (1 - corner) + Math.cos(a * 4) * -0.9 * corner;
    const push = out + loose * (0.34 + 0.42 * fold) + corner * loose * 0.8;
    return [cx + ox * push, -down * (1 - 0.05 * loose), cz + oz * push];
  };
  // Creases that only the light sees: the board itself stays flat.
  const r = rng('creases');
  const waves = Array.from({ length: 7 }, () => { const a = r() * 6.3, k = 0.5 + r() * 1.3; return [Math.cos(a) * k, Math.sin(a) * k, r() * 6.3, 0.011 + r() * 0.012] as const; });
  const soft = (x: number, z: number) => {
    let h = 0;
    for (const [a, b, p, s] of waves) h += Math.sin(x * a + z * b + p) * s;
    // Ironed in quarters: two fold lines through the middle.
    h += 0.014 * Math.exp(-((x / 0.05) ** 2)) + 0.014 * Math.exp(-((z / 0.05) ** 2));
    return h;
  };
  const a = new Vector3(), b = new Vector3(), n = new Vector3();
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const u = LINES[i]!, v = LINES[j]!;
    pos.push(...place(u, v));
    flat.push(u, v);
    const e = 0.03;
    const p1 = place(u + e, v), p0 = place(u - e, v), q1 = place(u, v + e), q0 = place(u, v - e);
    a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    b.set(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]);
    n.crossVectors(b, a).normalize();
    n.x -= (soft(u + e, v) - soft(u - e, v)) / (2 * e);
    n.z -= (soft(u, v + e) - soft(u, v - e)) / (2 * e);
    n.normalize();
    nor.push(n.x, n.y, n.z);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * (N + 1) + i;
    index.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(flat), 2));
  g.setIndex(index);
  return g;
}

export class Cloth {
  readonly mesh: Mesh;
  /** The fold a heavy thing pushes ahead of itself: x, z, direction x, direction z. */
  readonly ruck = { value: new Vector4(0, 0, 1, 0) };
  readonly ruckHeight = { value: 0 };
  readonly patch: Mesh;
  /** Light from the window lying on the cloth: position x and z, slant, strength. */
  readonly sun = { value: new Vector4(0, 0, 0.35, 0) };
  readonly sunColor = { value: new Color(1, 1, 1) };
  constructor(s: Surfaces) {
    this.mesh = new Mesh(clothGeometry(LINES), this.linen(s, false));
    this.patch = new Mesh(clothGeometry(Array.from({ length: PATCH.lines + 1 }, (_, i) => (i / PATCH.lines - 0.5) * 2 * PATCH.half)), this.linen(s, true));
    this.mesh.receiveShadow = this.patch.receiveShadow = true;
    this.patch.visible = false;
    this.patch.frustumCulled = false;
  }
  /** Moves the fine piece under the fold. Call before drawing. */
  update() {
    const { x, y, z, w } = this.ruck.value;
    this.patch.visible = this.ruckHeight.value > 0.002;
    const lim = TABLE - PATCH.half - 0.05;
    this.patch.position.set(Math.max(-lim, Math.min(lim, x + z * 0.2)), 0.0015, Math.max(-lim, Math.min(lim, y + w * 0.2)));
  }
  private linen(s: Surfaces, fold: boolean) {
    const m = new MeshStandardMaterial({ roughness: 0.92, side: fold ? FrontSide : DoubleSide });
    m.customProgramCacheKey = () => `linen-${fold}`;
    m.onBeforeCompile = (p) => {
      Object.assign(p.uniforms, {
        uNoise: { value: s.noise }, uWeave: { value: s.weave }, uRuck: this.ruck, uRuckH: this.ruckHeight, uSun: this.sun, uSunColor: this.sunColor,
        uCream: { value: new Color('#bdae91') }, uBlue: { value: new Color('#42607f') }, uLine: { value: new Color('#2f4a6e') },
      });
      p.vertexShader = p.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vCloth; varying float vFold; uniform vec4 uRuck; uniform float uRuckH;')
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          ${fold ? `vec3 worldPos = (modelMatrix * vec4(position, 1.)).xyz;
          vCloth = worldPos.xz;
          vec2 rel = worldPos.xz - uRuck.xy;
          float al = dot(rel, uRuck.zw), ac = dot(rel, vec2(-uRuck.w, uRuck.z));
          vec2 rim = 1. - smoothstep(vec2(.6), vec2(.93), abs(position.xz));
          float wide = exp(-ac * ac / .3) * rim.x * rim.y;
          float one = uRuckH * exp(-al * al / .022), two = uRuckH * .45 * exp(-(al - .34) * (al - .34) / .016);
          float wave = (one + two) * wide;
          objectNormal.xz += uRuck.zw * (al / .011 * one + (al - .34) / .008 * two) * wide;
          objectNormal = normalize(objectNormal);
          vFold = wave - uRuckH * .75 * exp(-(al - .17) * (al - .17) / .006) * wide;` : 'vCloth = uv; vFold = 0.;'}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          ${fold ? 'transformed.y += wave;' : ''}`);
      p.fragmentShader = p.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vCloth; varying float vFold; uniform sampler2D uNoise, uWeave; uniform vec3 uCream, uBlue, uLine, uSunColor; uniform vec4 uSun;
          float band(float x, float c, float w) { float f = fwidth(x) * .75; return smoothstep(-f, f, w - abs(x - c)); }`)
        .replace('#include <color_fragment>', `
          vec4 weave = texture2D(uWeave, vCloth * 3.5);
          // Every thread took the dye a little differently.
          float warp = texture2D(uNoise, vec2(vCloth.x * 1.75, vCloth.y * .035)).a - .5;
          float weft = texture2D(uNoise, vec2(vCloth.x * .035, vCloth.y * 1.75)).a - .5;
          float blot = texture2D(uNoise, vCloth * .11).r - .5;
          vec2 q = vCloth + vec2(weft, warp) * .016;
          vec2 w = fwidth(q) * .75;
          vec2 cell = abs(q);
          float inside = step(max(cell.x, cell.y), 4.);
          vec2 f = floor(q);
          vec2 near = min(fract(q), 1. - fract(q));
          float dark = mod(f.x + f.y, 2.);
          float soften = .5 - .5 * smoothstep(0., 1., min(near.x / w.x, near.y / w.y));
          dark = mix(dark, 1. - dark, soften);
          dark *= inside;
          float edge = max(cell.x, cell.y);
          // Woven border: one broad band, two fine ones.
          float border = max(band(edge, 4.045, .03), max(band(edge, 4.36, .1), max(band(edge, 4.53, .018), band(edge, 7.2, .16))));
          vec3 col = mix(uCream, uBlue, dark);
          col = mix(col, uLine, border * .93);
          col *= 1. + (warp + weft) * mix(.16, .34, dark) + blot * .12;
          col *= mix(.72, 1.08, weave.a);
          diffuseColor.rgb = col * clamp(1. + vFold * 2.6, .35, 1.25);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          // Four panes of light, softer the further they fall from the glass.
          vec2 wp = vCloth - uSun.xy; wp.x -= wp.y * uSun.z;
          vec2 pane = abs(abs(wp / vec2(3.1, 3.9)) - .5) ;
          float soft = .035 + .012 * (wp.y + 3.);
          vec2 lit = 1. - smoothstep(vec2(.455 - soft), vec2(.455 + soft), pane);
          float sun = lit.x * lit.y * uSun.w * smoothstep(.55, .75, uSun.w * .3 + texture2D(uNoise, vCloth * .05 + uSun.xy * .02).g + .3);
          totalEmissiveRadiance += diffuseColor.rgb * uSunColor * sun;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 wn = weave.rgb * 2. - 1.;
          normal = normalize(normal + (viewMatrix * vec4(wn.x, 0., wn.y, 0.)).xyz * .32);`);
    };
    return m;
  }
}

/** 0 before a, 1 after b, soft between. */
const step = (a: number, b: number, x: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const std = (color: string, roughness = 0.6, metalness = 0, more = {}) => new MeshStandardMaterial({ color, roughness, metalness, ...more });
const glow = (r: number, g: number, b: number) => new MeshBasicMaterial({ color: new Color(r, g, b), toneMapped: false });

export class Place {
  /** Turns by 180 degrees when the board is flipped, so the window is always beyond the enemy. */
  readonly set = new Group();
  readonly cloth: Cloth;
  readonly lamp: SpotLight;
  private readonly moon: DirectionalLight;
  private readonly fill: HemisphereLight;
  private readonly room = new Scene();
  private readonly roomSet = new Group();
  private readonly roomLamp: SpotLight;
  private readonly roomMoon: DirectionalLight;
  private readonly roomFill: HemisphereLight;
  private readonly bulb: MeshBasicMaterial;
  private readonly shadeIn: MeshBasicMaterial;
  /** Milk glass, lit from inside. */
  private readonly opal: MeshBasicMaterial;
  private readonly sky: ShaderMaterial;
  private readonly patch: MeshBasicMaterial;
  private readonly pendant = new Group();
  private readonly raw = new WebGLRenderTarget(4, 4, { type: HalfFloatType });
  private readonly soft = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
  private readonly nightEnv: Texture;
  private readonly lampEnv: Texture;
  private readonly blur: ShaderMaterial;
  private readonly screen = new Scene();
  private readonly flatCamera = new PerspectiveCamera();
  private seen = '';
  /** 0 = only the moon, 1 = lamp on (may overshoot a little). */
  light = 1;
  /** 0 = deep night, 1 = full morning. */
  dawn = 0;
  /** Things in the room that can be touched. */
  readonly things: Record<string, Group> = {};
  private readonly milk: Mesh[] = [];
  /** Lamp swing in x and z. */
  readonly swing = new Vector2();

  constructor(private readonly renderer: WebGLRenderer, private readonly scene: Scene, s: Surfaces, quality: number) {
    this.cloth = new Cloth(s);
    scene.add(this.cloth.mesh, this.cloth.patch, this.set);

    this.lamp = new SpotLight('#ffd3a2', 1, 40, 0.74, 0.85, 1);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.setScalar(quality > 1 ? 2048 : 1024);
    this.lamp.shadow.radius = quality > 1 ? 3.2 : 1.8;
    this.lamp.shadow.bias = -0.0006;
    this.lamp.shadow.normalBias = 0.02;
    this.lamp.shadow.camera.near = 3;
    this.lamp.shadow.camera.far = 22;
    this.moon = new DirectionalLight('#8fb4ff', 1);
    this.moon.position.set(3.5, 5, -8);
    this.fill = new HemisphereLight('#7a90c0', '#6b5136', 0.3);
    this.set.add(this.lamp, this.lamp.target, this.moon, this.moon.target, this.fill);

    this.nightEnv = this.makeEnvironment(false);
    this.lampEnv = this.makeEnvironment(true);
    scene.environment = this.lampEnv;

    // The room beyond is photographed once, out of focus, and used as the backdrop.
    this.room.add(this.roomSet);
    this.roomLamp = new SpotLight('#ffb871', 1, 60, 1.25, 0.9, 1.1);
    this.roomMoon = new DirectionalLight('#7fa2ea', 1);
    this.roomMoon.position.set(1, 6, -9);
    this.roomFill = new HemisphereLight('#4a6296', '#2a2018', 1);
    this.roomSet.add(this.roomLamp, this.roomLamp.target, this.roomMoon, this.roomFill);
    this.bulb = glow(1, 1, 1);
    this.opal = glow(1, 1, 1);
    this.shadeIn = glow(1, 1, 1);
    this.shadeIn.side = BackSide;
    this.patch = new MeshBasicMaterial({ map: this.windowPatch(), transparent: true, blending: AdditiveBlending, depthWrite: false });
    this.sky = new ShaderMaterial({
      uniforms: { uDawn: { value: 0 }, uAwake: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vUv; uniform float uDawn, uAwake;
        void main() {
          vec3 night = mix(vec3(.10, .21, .50), vec3(.025, .06, .20), smoothstep(.0, .9, vUv.y));
          vec3 day = mix(vec3(2.6, 1.35, .55), vec3(.75, .95, 1.25), smoothstep(.1, .9, vUv.y));
          vec3 col = mix(night, day, uDawn);
          float roof = .24 + .10 * step(.2, vUv.x) * step(vUv.x, .46) * (1. - abs(vUv.x - .33) * 5.) + .06 * step(.7, vUv.x);
          col = mix(col, col * .16, 1. - smoothstep(roof, roof + .012, vUv.y));
          float d = length((vUv - vec2(.69, .66)) * vec2(1.35, 1.));
          col += (1. - uDawn) * (vec3(3.2, 3.6, 4.2) * (1. - smoothstep(.040, .047, d)) + vec3(.10, .16, .30) * exp(-d * 7.));
          // One neighbour is awake as well.
          vec2 w = abs(vUv - vec2(.33, .19)); col += uAwake * (1. - uDawn) * vec3(3.4, 1.7, .5) * step(w.x, .013) * step(w.y, .022);
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    this.furnish();
    this.weld();

    this.blur = new ShaderMaterial({
      uniforms: { uMap: { value: this.raw.texture }, uPx: { value: new Vector2() } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy * 2., 0., 1.); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform vec2 uPx;
        void main() {
          vec3 sum = vec3(0.); float n = 0.;
          for (int i = 0; i < 40; i++) {
            float r = sqrt((float(i) + .5) / 40.), a = float(i) * 2.39996;
            vec3 c = min(texture2D(uMap, vUv + vec2(cos(a), sin(a)) * r * uPx).rgb, vec3(9.));
            float w = .75 + .25 * r;                                  // bright rims, as a real lens draws them
            sum += c * w; n += w;
          }
          gl_FragColor = vec4(sum / n, 1.);
        }`,
      depthTest: false, depthWrite: false,
    });
    const quad = new Mesh(new PlaneGeometry(1, 1), this.blur);
    quad.frustumCulled = false;
    this.screen.add(quad);
    const back = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({
      uniforms: { uMap: { value: this.soft.texture } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy * 2., 0., 1.); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D uMap;
        void main() { gl_FragColor = vec4(texture2D(uMap, vUv).rgb, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false,
    }));
    back.frustumCulled = false;
    back.renderOrder = -10;
    scene.add(back);
    this.relight();
  }

  /** What glaze and copper reflect: a dark room, a window with four panes, one warm lamp, a pale cloth below. */
  private makeEnvironment(lit: boolean): Texture {
    const env = new Scene();
    const add = (w: number, h: number, x: number, y: number, z: number, m: MeshBasicMaterial) => {
      const o = new Mesh(new PlaneGeometry(w, h), m);
      o.position.set(x, y, z);
      o.lookAt(0, 0.5, 0);
      env.add(o);
    };
    const roomMat = new ShaderMaterial({
      side: BackSide,
      vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; void main() {
        vec3 c = mix(vec3(.050, .062, .10), vec3(.085, .085, .11), smoothstep(0., .9, d.y));
        c = mix(c, ${lit ? 'vec3(.20, .165, .125)' : 'vec3(.05, .07, .12)'}, smoothstep(.05, -.35, d.y));
        c += ${lit ? '1.' : '0.'} * vec3(.22, .13, .06) * pow(max(0., dot(d, normalize(vec3(-.5, .8, .35)))), 3.);
        gl_FragColor = vec4(c, 1.); }`,
    });
    env.add(new Mesh(new SphereGeometry(30, 24, 16), roomMat));
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) add(2.6, 3, 2.2 + i * 2.9, 4.6 + j * 3.3, -10, lit ? glow(1.7, 2.7, 5.2) : glow(5, 7.6, 13));
    if (lit) add(3.2, 3.2, -6.2, 9, -1.5, glow(26, 15, 7));
    // A tall soft reflector on the near side, the way product photographers light silver.
    if (lit) add(2.2, 8, -9, 4.5, 7, glow(1.5, 1.05, 0.72));
    add(1.2, 6, 10, 4, 5, glow(0.42, 0.52, 0.8));
    // Without the lamp only edges can be seen, so there have to be some: moonlight from both sides, for the black iron's sake.
    if (!lit) { add(1.6, 7, 10, 4, -3, glow(4, 5.6, 9)); add(1.6, 7, -10, 4.5, -2, glow(3, 4.4, 7.5)); }
    const pmrem = new PMREMGenerator(this.renderer);
    const t = pmrem.fromScene(env, 0.012).texture;
    pmrem.dispose();
    env.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose(); } });
    return t;
  }

  private windowPatch() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const g = canvas.getContext('2d')!;
    g.filter = 'blur(3px)';
    g.fillStyle = '#2d4a86';
    for (const x of [12, 68]) for (const y of [10, 68]) g.fillRect(x, y, 48, 50);
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }

  private furnish() {
    const R = this.roomSet;
    const add = (g: BufferGeometry, m: MeshStandardMaterial | MeshBasicMaterial | ShaderMaterial, x: number, y: number, z: number, parent: Group = R) => {
      const o = new Mesh(g, m);
      o.position.set(x, y, z);
      parent.add(o);
      return o;
    };
    const thing = (id: string, x: number, y: number, z: number) => { const g = new Group(); g.position.set(x, y, z); R.add(g); this.things[id] = g; return g; };
    const lathe = (pts: [number, number][], n = 28) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), n);
    const Z = -8.2;
    const wall = std('#5f6f78', 0.9), wood = std('#4a3c2c', 0.6), paint = std('#c9c4b4', 0.5), china = std('#e9e6dc', 0.25), blue = std('#1d3f92', 0.3);
    const iron = std('#15161a', 0.4, 0.4), copper = std('#c06b38', 0.32, 1), tile = std('#8fa3a6', 0.25), enamel = std('#7e2f22', 0.3);
    const std2 = std('#5d7480', 0.6);
    // Wall, tiled up to the sill
    add(new PlaneGeometry(60, 40), wall, 0, 6, Z);
    for (let i = -14; i < 14; i++) for (let j = 0; j < 4; j++) add(new BoxGeometry(0.98, 0.98, 0.1), tile, i * 1.04 + 0.5, -2.45 + j * 1.04, Z);
    // Counter with a thick wooden top
    add(new BoxGeometry(34, 0.35, 2.6), wood, 0, -2.6, Z + 1.2);
    add(new BoxGeometry(34, 8, 2.3), std('#31424a', 0.7), 0, -6.8, Z + 1.15);
    for (let i = -6; i < 7; i++) for (const [y, h] of [[-3.75, 1.5], [-7.2, 4.9]] as const) {
      add(new BoxGeometry(2.4, h, 0.14), std2, i * 2.6, y, Z + 2.33);
      add(new SphereGeometry(0.14, 10, 8), copper, i * 2.6 + (h > 2 ? 0.9 : 0), h > 2 ? -5.4 : y, Z + 2.5);
    }
    // Window
    const [wx, wy, ww, wh] = [1.7, 5.1, 6.6, 6.2];
    add(new PlaneGeometry(ww, wh), this.sky, wx, wy, Z + 0.06);
    for (const [x, y, w, h] of [[-ww / 2, 0, 0.4, wh + 0.4], [ww / 2, 0, 0.4, wh + 0.4], [0, 0, 0.2, wh], [0, wh / 2, ww + 0.4, 0.4], [0, -0.1, ww, 0.18]] as const)
      add(new BoxGeometry(w, h, 0.4), paint, wx + x, wy + y, Z + 0.2);
    add(new BoxGeometry(ww + 1.2, 0.3, 1.5), paint, wx, wy - wh / 2 - 0.12, Z + 0.7);
    // Kettle on the sill, black against the moon
    const kettle = thing('kettle', 2.7, wy - wh / 2 + 0.03, Z + 0.95);
    kettle.scale.setScalar(1.12);
    add(lathe([[0, 0], [0.95, 0], [1.05, 0.12], [1.02, 0.5], [0.8, 0.95], [0.45, 1.2], [0.42, 1.25], [0.2, 1.36], [0, 1.4]]), enamel, 0, 0, 0, kettle);
    add(new SphereGeometry(0.13, 12, 10), iron, 0, 1.5, 0, kettle);
    add(new TubeGeometry(new CatmullRomCurve3([new Vector3(0.8, 0.45, 0), new Vector3(1.2, 0.7, 0), new Vector3(1.35, 1.15, 0), new Vector3(1.55, 1.25, 0)]), 16, 0.13, 10), enamel, 0, 0, 0, kettle);
    add(new TorusGeometry(0.85, 0.07, 8, 24, Math.PI), iron, 0, 1.0, 0, kettle);
    // A geranium that has seen better mornings
    const plant = thing('plant', -0.6, wy - wh / 2 + 0.03, Z + 0.95);
    add(lathe([[0, 0], [0.34, 0], [0.45, 0.7], [0.5, 0.72], [0.5, 0.86], [0, 0.86]]), std('#a65a3a', 0.8), 0, 0, 0, plant);
    const leafMat = std('#2f4a34', 0.7);
    const r = rng('geranium');
    for (let i = 0; i < 13; i++) add(new SphereGeometry(0.26 + r() * 0.14, 10, 8), leafMat, (r() - 0.5) * 1.1, 1.17 + r() * 0.8, (r() - 0.5) * 0.5, plant).scale.y = 0.55;
    const bloom = std('#c8452f', 0.7);
    for (let i = 0; i < 9; i++) add(new SphereGeometry(0.1 + r() * 0.06, 7, 5), bloom, (r() - 0.5) * 0.9, 1.75 + r() * 0.45, 0.2 + r() * 0.25, plant);
    // The china side: a shelf of plates and cups
    for (const y of [1.7, 4.3]) add(new BoxGeometry(4.4, 0.18, 1.2), wood, -4.6, y, Z + 0.6);
    const plate = lathe([[0, 0], [0.5, 0], [0.92, 0.12], [0.94, 0.16], [0, 0.06]]);
    const ring = new TorusGeometry(0.78, 0.045, 6, 32);
    for (const [y, xs] of [[1.8, [-6.1, -4.7, -3.3]], [4.4, [-6.0, -4.4]]] as const) for (const x of xs) {
      const rack = y < 2 ? (this.things.plates ?? thing('plates', -4.7, 1.8, Z + 0.4)) : R;
      const ox = y < 2 ? 4.7 : 0, oy = y < 2 ? -1.8 : 0, oz = y < 2 ? -(Z + 0.4) : 0;
      const p = add(plate, china, x + ox, y + 0.92 + oy, Z + 0.35 + oz, rack);
      p.rotation.x = Math.PI / 2 - 0.2;
      add(ring, blue, x + ox, y + 0.93 + oy, Z + 0.5 + oz, rack).rotation.x = -0.2;
    }
    const cup = lathe([[0, 0], [0.2, 0], [0.22, 0.05], [0.36, 0.3], [0.38, 0.56], [0.34, 0.56], [0.2, 0.1], [0, 0.08]]);
    for (const x of [-5.4, -4.0, -2.8]) add(cup, china, x, 1.79, Z + 0.95);
    // The iron side: pans on a rail
    add(new CylinderGeometry(0.05, 0.05, 5, 8).rotateZ(Math.PI / 2), copper, 7.8, 5.2, Z + 0.5);
    for (const [x, s] of [[6.3, 0.85], [7.9, 1.1], [9.7, 0.95]] as const) {
      add(new CylinderGeometry(s, s * 0.88, 0.28, 32).rotateX(Math.PI / 2), iron, x, 2.6, Z + 0.4);
      add(new TorusGeometry(s, 0.05, 8, 36), copper, x, 2.6, Z + 0.55);
      add(new BoxGeometry(0.16, 1.7, 0.08), iron, x, 2.6 + s + 0.75, Z + 0.45);
    }
    // Clock: twenty to six
    const face = document.createElement('canvas');
    face.width = face.height = 128;
    const g = face.getContext('2d')!;
    g.fillStyle = '#efe8d6'; g.fillRect(0, 0, 128, 128);
    g.translate(64, 64); g.strokeStyle = '#16181c'; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.lineWidth = 5; g.beginPath(); g.moveTo(0, -54); g.lineTo(0, -46); g.stroke(); }
    for (const [a, l, w] of [[(5 + 40 / 60) / 12, 28, 9], [40 / 60, 44, 6]] as const) { g.save(); g.rotate(a * Math.PI * 2); g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -l); g.stroke(); g.restore(); }
    const faceMap = new CanvasTexture(face);
    faceMap.colorSpace = SRGBColorSpace;
    add(new CylinderGeometry(0.98, 0.98, 0.25, 36).rotateX(Math.PI / 2), iron, -4.6, 7.1, Z + 0.15);
    const dial = add(new PlaneGeometry(1.75, 1.75), new MeshStandardMaterial({ map: faceMap, roughness: 0.5 }), -4.6, 7.1, Z + 0.3);
    dial.geometry.dispose();
    dial.geometry = new CylinderGeometry(0.88, 0.88, 0.02, 36).rotateY(Math.PI / 2).rotateX(Math.PI / 2);
    // Floor: old tiles, moonlight from the window, the cat's bowl
    const floor = std('#54504a', 0.55), floor2 = std('#2b2f33', 0.5);
    for (let i = -8; i < 8; i++) for (let j = 0; j < 9; j++) add(new BoxGeometry(2.36, 0.1, 2.36), (i + j) % 2 ? floor : floor2, i * 2.4 + 1.2, -10.5, -6 + j * 2.4);
    const moonlight = add(new PlaneGeometry(9, 7).rotateX(-Math.PI / 2), this.patch, 1.8, -10.42, 2.6);
    moonlight.rotation.y = 0.16;
    add(lathe([[0, 0], [0.9, 0], [1.05, 0.1], [0.85, 0.5], [0.75, 0.5], [0.6, 0.12], [0, 0.1]]), china, 0, 0, 0, thing('bowl', 3.6, -10.4, 4.6));
    this.milk.push(add(new CylinderGeometry(0.72, 0.72, 0.02, 24), std('#fffaf0', 0.2), 0, 0.42, 0, this.things.bowl));
    this.milk[0]!.visible = false;
    const mark = (id: string, x: number, y: number, z: number) => { thing(id, x, y, z); };
    mark('window', 1.7 + 1.6, 6.2, Z); mark('clock', -4.6, 7.1, Z); mark('pans', 7.8, 2.8, Z); mark('lamp', -4.3, 7.6, -4.8);
    // The lamp: one enamel shade on a cord
    this.pendant.position.set(-4.3, 14.9, -4.8);
    R.add(this.pendant);
    const shade: [number, number][] = [[1.5, 0], [1.45, 0.12], [1.1, 0.55], [0.5, 0.95], [0.26, 1.1], [0.24, 1.4], [0, 1.42]];
    add(lathe(shade, 40), this.opal, 0, -7.6, 0, this.pendant);
    add(lathe(shade.map(([a, b]) => [Math.max(0, a - 0.05), b - 0.05]), 40), this.shadeIn, 0, -7.6, 0, this.pendant);
    add(new SphereGeometry(0.36, 16, 12), this.bulb, 0, -7.35, 0, this.pendant);
    add(new CylinderGeometry(0.035, 0.035, 8, 6), iron, 0, -2.4, 0, this.pendant);
  }

  /** Everything in the room that never moves, one mesh per material. */
  private weld() {
    this.roomSet.updateMatrixWorld(true);
    const groups = new Map<object, { material: Mesh['material']; list: BufferGeometry[] }>();
    const old: Mesh[] = [];
    this.roomSet.traverse((node) => {
      if (!(node as Mesh).isMesh || node.parent === this.pendant || Object.values(this.things).includes(node.parent as Group)) return;
      const o = node as Mesh;
      if ((o.material as MeshStandardMaterial).map || (o.material as ShaderMaterial).isShaderMaterial) return;
      const flat = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      flat.applyMatrix4(o.matrixWorld);
      const g = groups.get(o.material) ?? { material: o.material, list: [] };
      g.list.push(flat);
      groups.set(o.material, g);
      old.push(o);
    });
    for (const o of old) { o.removeFromParent(); o.geometry.dispose(); }
    for (const { material, list } of groups.values()) {
      this.roomSet.add(new Mesh(mergeGeometries(list)!, material));
      for (const g of list) g.dispose();
    }
  }

  /** Somebody touched something: the photograph of the room is out of date. */
  touched() { this.seen = ''; }
  /** Where a thing of the room is, in the world of the board. */
  spot(id: string) { const g = this.things[id]!; this.roomSet.updateMatrixWorld(true); return g.getWorldPosition(new Vector3()); }
  get neighbour() { return this.sky.uniforms.uAwake!.value as number; }
  set neighbour(v: number) { this.sky.uniforms.uAwake!.value = v; this.seen = ''; }
  get bowl() { return this.milk[0]!.visible; }
  set bowl(full: boolean) { this.milk[0]!.visible = full; this.seen = ''; }

  /** Sets every light from `light`, `dawn` and `swing`. */
  relight() {
    const { dawn: d, swing } = this;
    let l = this.light;
    // At full morning the lamp has nothing left to do, and the only light that casts shadows moves to the window.
    const noon = step(0.56, 0.66, d), sunny = noon >= 1;
    this.lamp.intensity = sunny ? 105 * step(0.66, 0.9, d) : 50 * l * (1 - 0.35 * d) * (1 - noon);
    this.lamp.color.set(sunny ? '#ffc98a' : '#ffd3a2');
    if (sunny) this.lamp.position.set(4.6, 6.6, -9.2);
    else this.lamp.position.set(-4.7 + swing.x, 7.6, -3.2 + swing.y);
    this.lamp.angle = sunny ? 0.62 : 0.74;
    this.lamp.target.position.set(sunny ? -0.4 : 0.55 + swing.x * 0.35, 0, 0.35 + swing.y * 0.35);
    // The window arrives on the cloth at its far edge and walks towards us.
    const f = this.set.rotation.y ? -1 : 1;
    this.cloth.sun.value.set(mix(2.6, -0.3, d) * f, mix(-3.4, 0.5, d) * f, 0.35, 1.15 * step(0.15, 0.85, d));
    this.cloth.sunColor.value.setRGB(1, mix(0.5, 0.74, d), mix(0.3, 0.44, d));
    this.moon.intensity = mix(1.5 - 0.75 * l + 1.3 * Math.max(0, 1 - l * 4), 1.7, d);
    this.moon.color.setRGB(mix(0.42, 1, d), mix(0.56, 0.74, d), mix(1, 0.5, d));
    this.fill.intensity = mix(0.12 + 0.1 * l, 0.95, d);
    this.scene.environmentIntensity = mix(0.85 - 0.13 * l, 1.05, d);
    this.scene.environment = l > 0.15 || d > 0 ? this.lampEnv : this.nightEnv;
    this.fill.groundColor.set(l > 0.15 ? '#6b5136' : '#101a30');
    this.roomLamp.intensity = 26 * l * (1 - noon);
    l *= 1 - noon;
    this.roomLamp.position.set(-3.4 + swing.x, 6.2, -5.1 + swing.y);
    this.roomLamp.target.position.set(-2.5 + swing.x * 1.6, -3, -6.5 + swing.y);
    this.roomMoon.intensity = mix(0.5, 2.4, d);
    this.roomMoon.color.setRGB(mix(0.21, 1, d), mix(0.36, 0.62, d), mix(0.82, 0.32, d));
    this.roomFill.intensity = mix(0.22 + 0.5 * l, 3.4, d);
    this.roomFill.color.setRGB(mix(0.07, 0.95, d), mix(0.12, 0.74, d), mix(0.3, 0.55, d));
    this.roomFill.groundColor.setRGB(mix(0.023, 0.5, d), mix(0.014, 0.36, d), mix(0.009, 0.24, d));
    this.bulb.color.setRGB(9 * l + 0.02, 5.4 * l + 0.02, 2.2 * l + 0.02);
    this.shadeIn.color.setRGB(1.9 * l + 0.004, 1.05 * l + 0.004, 0.42 * l + 0.005);
    this.opal.color.setRGB(0.62 * l + 0.02, 0.33 * l + 0.025, 0.12 * l + 0.04);
    this.sky.uniforms.uDawn!.value = d;
    this.patch.color.setRGB(mix(0.75, 7, d), mix(0.75, 2.4, d), mix(0.75, 0.55, d)).multiplyScalar(1 - 0.45 * l);
    this.pendant.rotation.set(swing.y * 0.1, 0, -swing.x * 0.1);
    this.seen = '';
  }

  flip(flipped: boolean) {
    this.set.rotation.y = this.roomSet.rotation.y = flipped ? Math.PI : 0;
    this.scene.environmentRotation.y = flipped ? Math.PI : 0;
    this.set.updateMatrixWorld(true);
    this.relight();
  }

  resize(width: number, height: number) {
    // A wide picture has little room above the table: there the window hangs lower.
    this.roomSet.position.y = -3.3 * Math.min(1, Math.max(0, (width / height - 0.75) / 0.5));
    const k = Math.min(1, 620 / Math.max(width, height));
    this.raw.setSize(Math.round(width * k), Math.round(height * k));
    this.soft.setSize(Math.round(width * k), Math.round(height * k));
    this.seen = '';
  }

  /** Photographs the room again if the camera or its light changed. */
  backdrop(camera: PerspectiveCamera, view: View) {
    // Knocks (stage.kick) are left out: the room is far away and does not feel them.
    const key = [view.target.x, view.target.y, view.target.z, view.yaw, view.pitch, view.distance, view.fov, view.roll, camera.aspect].map((v) => v.toFixed(3)).join();
    if (key === this.seen) return;
    this.seen = key;
    const { renderer } = this;
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.raw);
    renderer.render(this.room, camera);
    const blurry = 0.0085;
    (this.blur.uniforms.uPx!.value as Vector2).set(blurry / Math.max(0.5, camera.aspect), blurry).multiplyScalar(Math.max(0.6, Math.min(1.4, camera.aspect * 1.5)));
    renderer.setRenderTarget(this.soft);
    renderer.render(this.screen, this.flatCamera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = auto;
  }

  dispose() {
    for (const s of [this.room, this.screen]) s.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      for (const v of Object.values(o.material)) (v as Texture | null)?.isTexture && (v as Texture).dispose();
      o.material.dispose();
    });
    this.raw.dispose();
    this.soft.dispose();
    this.nightEnv.dispose();
    this.lampEnv.dispose();
  }
}
