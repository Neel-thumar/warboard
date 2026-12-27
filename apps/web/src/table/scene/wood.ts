/** The table top: planks, year rings, pores, knots, cuts and old stains, computed once on the graphics card. */
import {
  DoubleSide, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, PlaneGeometry, RawShaderMaterial,
  Scene, UnsignedByteType, Vector2, Vector4, WebGLRenderTarget, type Texture, type WebGLRenderer,
} from 'three';

/** The part of the table that is computed: left, back, width, depth. */
export type Region = Vector4;

const VERT = 'in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 oColour;
layout(location = 1) out vec4 oNormal;
uniform sampler2D uNoise;
uniform vec4 uRegion;
uniform vec2 uTexel;
uniform vec3 uKnot;
uniform vec3 uRing;
uniform float uPlank;
float n(vec2 p, int c){ return textureLod(uNoise, p / 32., 0.)[c]; }
float n0(vec2 p){ return textureLod(uNoise, p / 32., 0.).x; }
float fine(vec2 p){ return textureLod(uNoise, p / 128., 0.).w; }
float fbm(vec2 p){ return n0(p) * .5 + n(p * 2.03 + 7.1, 1) * .27 + n(p * 4.1 + 3.7, 2) * .15 + n0(p * 8.3) * .08; }
float hash(float x){ return fract(sin(x * 127.1 + 4.2) * 43758.5453); }
struct Wood { vec3 c; float h; float r; };
float cutLine(vec2 p, vec2 a, vec2 b, float w){
  vec2 d = b - a; float u = clamp(dot(p - a, d) / dot(d, d), 0., 1.);
  return smoothstep(w, w * .25, length(p - a - d * u)) * (.35 + .65 * sin(u * 3.14));
}
Wood wood(vec2 p) {
  Wood o;
  // Planks run along x. Their seams are not quite straight.
  float zz = p.y / uPlank + .37 + (n0(vec2(p.x * .3, 3.)) - .5) * .012;
  float id = floor(zz), f = fract(zz), seam = min(f, 1. - f) * uPlank;
  vec2 q = p + vec2(hash(id) * 40., hash(id + 9.) * 20.);
  // A knot pushes the grain aside.
  vec2 k = p - uKnot.xy; float kd = length(k * vec2(.62, 1.)), knot = exp(-kd * kd / (uKnot.z * uKnot.z));
  float side = (hash(id + 3.) - .5) * uPlank * .9;
  float lat = (f - .5) * uPlank - side + (fbm(vec2(q.x * .34, id * 7.)) - .5) * 1.1 + (n(vec2(q.x * .7, q.y * 1.1), 1) - .5) * .06;
  float deep = .16 + hash(id + 5.) * .3 + (n0(vec2(q.x * .16 + 9., id)) - .5) * .5;
  float r = sqrt(lat * lat + deep * deep) + (n0(q * vec2(.6, 2.4)) - .5) * .035;
  r = mix(r, kd * 1.15 + (n0(p * 5.) - .5) * .05 + .3, smoothstep(.15, .95, knot));
  float rings = r * (17. + hash(id + 1.) * 7.) + n0(vec2(q.x * .12, r * 5.)) * 1.3;
  float ph = fract(rings), year = hash(floor(rings) + id * 31.);
  float late = smoothstep(.25, .93, ph) * (1. - smoothstep(.95, 1., ph));
  // Pores: short dark dashes that crowd at the start of a year.
  vec2 pq = vec2(q.x * 3.2, q.y * 62.);
  float pore = smoothstep(.66, .84, fine(pq + n0(q * 3.) * 2.) + (.5 - late) * .12) * (1. - knot);
  float fibre = fine(vec2(q.x * 5., q.y * 150.)) * .6 + fine(vec2(q.x * 1.6, q.y * 60.) + 40.) * .4;
  float board = hash(id + 13.);
  vec3 pale = mix(vec3(.205, .118, .062), vec3(.158, .086, .045), board), dark = mix(vec3(.092, .047, .025), vec3(.068, .034, .019), board);
  vec3 c = mix(pale, dark, clamp(late * (.34 + .5 * year) + (fibre - .5) * .42 + (fbm(q * vec2(.6, 2.)) - .5) * .5, 0., 1.));
  c *= 1. - pore * .5;
  c = mix(c, vec3(.045, .02, .012), smoothstep(.55, 1., knot) * .75);
  float h = -late * .1 - pore * .55 + fibre * .16 + (fbm(p * vec2(.5, 1.4)) - .5) * 2.2;
  float rough = .50 + pore * .3 - late * .05 + (fbm(p * 1.6 + 4.) - .5) * .34;
  // Where arms have rested for years the oil is gone and the wood is pale.
  float worn = smoothstep(.55, .74, fbm(p * vec2(.32, .5) + 12.));
  c = mix(c, c * 1.5 + vec3(.012, .008, .004), worn * .35); rough += worn * .1;
  // Knife cuts and scratches.
  for (int i = 0; i < 26; i++) {
    float s = float(i) + .5;
    vec2 a = uRegion.xy + uRegion.zw * vec2(hash(s), hash(s + 50.));
    float g = hash(s + 90.) * 6.283, l = .15 + pow(hash(s + 20.), 3.) * 1.7;
    float hit = cutLine(p + (n0(p * 3.) - .5) * .03, a, a + vec2(cos(g), sin(g) * .7) * l, i < 6 ? .013 : .006);
    h -= hit * (i < 6 ? 2.6 : 1.1);
    c = mix(c, i < 6 ? vec3(.05, .024, .013) : c * 1.9 + .02, hit * .55);
  }
  // Dents.
  vec2 cell = floor(p * 1.7), cp = fract(p * 1.7) - .5; float ch = hash(cell.x * 7.3 + cell.y * 31.7);
  if (ch > .74) { vec2 off = vec2(hash(ch * 91.), hash(ch * 17.)) * .5 - .25; float dd = length((cp - off) * vec2(1., 1.5)); h -= smoothstep(.075, .02, dd) * 2.4; c *= 1. - smoothstep(.08, .02, dd) * .28; }
  // Rings left by cups: one dark, one white from the heat, older ones nearly gone.
  for (int i = 0; i < 4; i++) {
    float s = float(i); vec2 off = i == 0 ? vec2(0.) : vec2(hash(s + 2.) - .5, hash(s + 6.) - .5) * (i == 1 ? 1.1 : 6.);
    vec2 v = p - uRing.xy - off; float d = length(v), a = atan(v.y, v.x);
    float gap = smoothstep(.28, .62, n0(vec2(a * 1.6 + s * 9., s)) + (i == 0 ? .28 : .08));
    float w = .022 + .02 * n(vec2(a * 3., s * 5.), 1);
    float t = (smoothstep(w, w * .3, abs(d - uRing.z)) + smoothstep(uRing.z, uRing.z - .16, d) * smoothstep(uRing.z - .3, uRing.z - .02, d) * .16) * gap;
    if (i == 2) { c = mix(c, vec3(.42, .33, .24), t * .3); rough += t * .2; } else { c = mix(c, vec3(.03, .013, .008), t * (i == 0 ? .8 : .4)); rough -= t * .14; }
  }
  // Spilt candle, spilt wine, forty years of elbows.
  float old = smoothstep(.6, .72, fbm(p * .9 + 31.)); c *= 1. - old * .24;
  // Seams between planks, filled with dust.
  float gap = smoothstep(.030, .010, seam); h -= gap * 7. + smoothstep(.09, .02, seam) * 1.2;
  c = mix(c * (1. - smoothstep(.11, .02, seam) * .3), vec3(.012, .007, .005), gap); rough = mix(rough, .95, gap);
  o.c = c; o.h = h; o.r = clamp(rough, .2, 1.);
  return o;
}
void main() {
  vec2 p = uRegion.xy + vec2(vUv.x, 1. - vUv.y) * uRegion.zw;
  Wood w = wood(p); vec2 e = uRegion.zw * uTexel;
  // Neighbouring pixels give the slope; computing the wood three times would take three times as long.
  vec3 nn = normalize(vec3(-dFdx(w.h) * .0038 / e.x, -dFdy(w.h) * .0038 / e.y, 1.));
  oColour = vec4(sqrt(w.c), 1.);
  oNormal = vec4(nn.xy * .5 + .5, w.r, 1.);
}`;

export type WoodMaps = { colour: Texture; normal: Texture; dispose(): void };

export function bakeWood(gl: WebGLRenderer, noise: Texture, region: Region, tall: boolean, knot: Vector2, ring: Vector2, small: boolean): WoodMaps {
  const long = small ? 1536 : 2048;
  const ratio = region.z / region.w, w = Math.round(ratio > 1 ? long : long * ratio), h = Math.round(ratio > 1 ? long / ratio : long);
  const target = new WebGLRenderTarget(w, h, { count: 2, depthBuffer: false, type: UnsignedByteType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 4 });
  const material = new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
    uniforms: {
      uNoise: { value: noise }, uRegion: { value: region }, uTexel: { value: new Vector2(1 / w, 1 / h) },
      uKnot: { value: [knot.x, knot.y, 0.32] }, uRing: { value: [ring.x, ring.y, 0.43] }, uPlank: { value: tall ? 1.72 : 1.5 },
    },
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), material), scene = new Scene();
  quad.frustumCulled = false;
  scene.add(quad);
  gl.setRenderTarget(target);
  gl.render(scene, new OrthographicCamera());
  gl.setRenderTarget(null);
  quad.geometry.dispose();
  material.dispose();
  return { colour: target.textures[0]!, normal: target.textures[1]!, dispose: () => target.dispose() };
}

/** What fingers and ink leave behind. Red: ink. Green: rubbed clean. Kept for the whole visit in `strokes`. */
export type Dab = { x: number; z: number; r: number; ink: number; rub: number; seed: number };
export const strokes: Dab[] = [];

export class Marks {
  readonly target = new WebGLRenderTarget(1024, 1024, { depthBuffer: false, type: HalfFloatType });
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly material: RawShaderMaterial;
  private done = 0;
  private readonly mesh: Mesh;
  constructor(private readonly gl: WebGLRenderer, noise: Texture, region: Region) {
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3, side: DoubleSide, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uNoise: { value: noise }, uDab: { value: new Vector4() }, uWhat: { value: new Vector4() }, uRegion: { value: region } },
      vertexShader: 'in vec3 position; uniform vec4 uDab, uRegion; out vec2 v; out vec2 w; void main(){ v = position.xy * 1.4; w = uDab.xy + v * uDab.z; vec2 p = (w - uRegion.xy) / uRegion.zw; gl_Position = vec4(p.x * 2. - 1., 1. - p.y * 2., 0., 1.); }',
      fragmentShader: `precision highp float; in vec2 v; in vec2 w; out vec4 o; uniform sampler2D uNoise; uniform vec4 uWhat;
        void main(){ float n = texture(uNoise, w * .22 + uWhat.z).x * .6 + texture(uNoise, w * .7).y * .4; float d = length(v) + (n - .5) * .5;
        float a = smoothstep(1., .82, d) * uWhat.x, b = smoothstep(1., .3, d) * uWhat.y; o = vec4(a > 0. ? 1. : 0., b > 0. ? 1. : 0., 0., max(a, b)); }`,
    });
    this.mesh = new Mesh(new PlaneGeometry(2, 2), this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }
  /** Draws what is new. True when something changed. */
  update() {
    if (this.done >= strokes.length) return false;
    const { gl, material } = this, auto = gl.autoClear;
    gl.setRenderTarget(this.target);
    if (!this.done) { gl.setClearColor(0, 0); gl.clear(); }
    gl.autoClear = false;
    for (; this.done < strokes.length; this.done++) {
      const d = strokes[this.done]!;
      (material.uniforms.uDab!.value as Vector4).set(d.x, d.z, d.r, 0);
      (material.uniforms.uWhat!.value as Vector4).set(d.ink, d.rub, d.seed, 0);
      gl.render(this.scene, this.camera);
    }
    gl.autoClear = auto;
    gl.setRenderTarget(null);
    return true;
  }
  dispose() {
    this.target.dispose();
    this.material.dispose();
    this.mesh.geometry.dispose();
  }
}
