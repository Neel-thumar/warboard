/** One lamp with a real size: shadows are sharp where things touch and soft far away. All materials go through here. */
import {
  BoxGeometry, Color, DoubleSide, GLSL3, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PlaneGeometry, PMREMGenerator,
  RawShaderMaterial, Scene, ShaderChunk, SpotLight, Vector4, WebGLRenderTarget,
  type MeshStandardMaterialParameters, type Texture, type WebGLRenderer,
} from 'three';

/** Shared by every material. */
export const uniforms = {
  uSoft: { value: 0.03 },
  uTaps: { value: 12 },
  uSeek: { value: 8 },
  uRoom: { value: new Color() },
};

export const SOFT = /* glsl */ `
uniform float uSoft; uniform float uTaps; uniform float uSeek; uniform vec3 uRoom;
float softShadow(sampler2D map, vec4 c, float bias) {
  c.xyz /= c.w;
  if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.;
  float z = c.z - bias, phi = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853;
  // The surface itself is slanted in the lamp's view: follow its plane, or wide shadows would speckle.
  vec3 px = dFdx(c.xyz), py = dFdy(c.xyz); float det = px.x * py.y - px.y * py.x;
  vec2 slope = abs(det) < 1e-12 ? vec2(0.) : vec2(py.y * px.z - px.y * py.z, px.x * py.z - py.x * px.z) / det;
  slope = clamp(slope, -1.2, 1.2);
  float sum = 0., n = 0.;
  for (float i = 0.; i < uSeek; i++) {
    float r = sqrt((i + .5) / uSeek) * uSoft, a = i * 2.3999632 + phi;
    vec2 o = vec2(cos(a), sin(a)) * r; float d = textureLod(map, c.xy + o, 0.).r;
    if (d < z + dot(slope, o)) { sum += d; n++; }
  }
  if (n < 1.) return 1.;
  // Depth is a - b / distance (near 3, far 22, see lamp()); b cancels out in the ratio.
  float zr = 1.15789 - z, zb = 1.15789 - sum / n;
  float w = clamp((zb - zr) / max(zr, 1e-5) * 2.6, .035, 1.) * uSoft, lit = 0.;
  for (float i = 0.; i < uTaps; i++) {
    float r = sqrt((i + .5) / uTaps) * w, a = i * 2.3999632 + phi;
    vec2 o = vec2(cos(a), sin(a)) * r; lit += step(z + dot(slope, o), textureLod(map, c.xy + o, 0.).r);
  }
  return lit / uTaps;
}`;
const LIGHTS = ShaderChunk.lights_fragment_begin.replace(
  /getShadow\( spotShadowMap\[ i \][^;]*vSpotLightCoord\[ i \] \)/,
  'softShadow( spotShadowMap[ i ], vSpotLightCoord[ i ], -spotLightShadow.shadowBias )',
);

type Patch = {  uniforms?: Record<string, { value: unknown }>; key: string; head?: string; colour?: string; normal?: string; rough?: string; ao?: string; vertexHead?: string; vertex?: string; emissive?: string };

/** A physically based material with the soft lamp shadow, and room for a little code of its own. */
export function stuff(params: MeshStandardMaterialParameters, patch?: Patch) {
  const rough = (params.roughness ?? 1) >= 0.5;
  // The room is dim, but smooth things still show it.
  const shine = (params.roughness ?? 1) < 0.25 ? 4 : (params.roughness ?? 1) < 0.5 ? 2.4 : 1;
  const m = new MeshStandardMaterial(params);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, patch?.uniforms);
    const swap = (text: string, at: string, add?: string) => (add ? text.replace(at, `${at}\n${add}`) : text);
    let f = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${SOFT.replaceAll('* uSoft', '* uSoft * .6')}\n${patch?.head ?? ''}`).replace('#include <lights_fragment_begin>', LIGHTS);
    // Rough things show nothing of the room: a constant is enough for them, and a third of the price.
    f = rough ? f.replace('#include <lights_fragment_maps>', 'irradiance += uRoom;') : f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n#ifdef USE_ENVMAP\nradiance *= ${shine.toFixed(1)};\n#endif`);
    f = swap(f, '#include <color_fragment>', patch?.colour);
    f = swap(f, '#include <roughnessmap_fragment>', patch?.rough);
    f = swap(f, '#include <normal_fragment_maps>', patch?.normal);
    f = swap(f, '#include <emissivemap_fragment>', patch?.emissive);
    f = swap(f, '#include <aomap_fragment>', patch?.ao);
    s.fragmentShader = f;
    s.vertexShader = swap(swap(s.vertexShader, '#include <common>', patch?.vertexHead), '#include <begin_vertex>', patch?.vertex);
  };
  m.customProgramCacheKey = () => `${patch?.key ?? ''}${shine}${rough}`;
  return m;
}

/** The room as smooth things see it: one warm shade above, one tall cold window behind you. */
export function room(gl: WebGLRenderer): Texture {
  const s = new Scene(), box = new BoxGeometry();
  const add = (x: number, y: number, z: number, w: number, h: number, d: number, c: string, k: number) => {
    const m = new Mesh(box, new MeshBasicMaterial({ color: new Color(c).multiplyScalar(k) }));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    s.add(m);
  };
  s.background = new Color('#0b0908');
  add(-3.4, 4.2, -1.4, 2.1, 0.3, 2.1, '#ffbf78', 34);
  for (const [x, y] of [[4.1, 1.9], [5.7, 1.9], [4.1, 3.9], [5.7, 3.9]] as const) add(x, y, 5.4, 1.3, 1.7, 0.1, '#7f9cc4', 5);
  add(0, -3, 0, 14, 0.2, 14, '#5a3017', 0.5);
  add(0, 7, 0, 16, 0.2, 16, '#6b4a30', 0.26);
  const p = new PMREMGenerator(gl), t = p.fromScene(s, 0.03);
  p.dispose();
  s.traverse((o) => o instanceof Mesh && (o.material as MeshBasicMaterial).dispose());
  box.dispose();
  return t.texture;
}

/**
 * The light that reaches the table top, as a picture of the table: lamp shadow in red, darkness at the foot of things
 * in green. It is only computed again when something moves, so the largest surface on screen costs almost nothing.
 */
export class Shade {
  static readonly N = 12;
  readonly target: WebGLRenderTarget;
  stale = true;
  private readonly box = Array.from({ length: Shade.N }, () => new Vector4(0, 0, 0, 0));
  private readonly turn = Array.from({ length: Shade.N }, () => new Vector4(1, 0, 0.5, 0));
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly quad: Mesh<PlaneGeometry, RawShaderMaterial>;
  constructor(private readonly light: SpotLight) {
    this.target = new WebGLRenderTarget(1, 1, { depthBuffer: false });
    this.quad = new Mesh(new PlaneGeometry(2, 2), new RawShaderMaterial({
      glslVersion: GLSL3, depthTest: false, depthWrite: false, side: DoubleSide,
      uniforms: { uMap: { value: null }, uLamp: { value: light.shadow.matrix }, uRegion: { value: new Vector4() }, uBox: { value: this.box }, uTurn: { value: this.turn }, uSoft: uniforms.uSoft, uSeek: { value: 9 }, uTaps: { value: 12 }, uRoom: uniforms.uRoom },
      vertexShader: 'in vec3 position; uniform vec4 uRegion; out vec2 w; void main(){ vec2 v = position.xy * .5 + .5; w = uRegion.xy + vec2(v.x, 1. - v.y) * uRegion.zw; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `precision highp float; precision highp sampler2D; in vec2 w; out vec4 o; uniform sampler2D uMap; uniform mat4 uLamp; uniform vec4 uBox[${Shade.N}]; uniform vec4 uTurn[${Shade.N}];
        ${SOFT}
        void main(){
          float occ = 1.;
          for (int i = 0; i < ${Shade.N}; i++) {
            vec4 b = uBox[i], t = uTurn[i]; if (b.z <= 0.) continue;
            vec2 d = w - b.xy; d = vec2(d.x * t.x - d.y * t.y, d.x * t.y + d.y * t.x);
            vec2 q = abs(d) - b.zw + t.w; float e = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - t.w, a = clamp(1. - e / t.z, 0., 1.);
            occ *= 1. - .78 * a * a * a;
          }
          o = vec4(softShadow(uMap, uLamp * vec4(w.x, 0., w.y, 1.), .0006), occ, 0., 1.);
        }`,
    }));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }
  private base = 1;
  region(r: Vector4, base: number, finer: number) { this.quad.material.uniforms.uRegion!.value = r; this.base = base; this.finer(finer); }
  finer(k: number) {
    const r = this.quad.material.uniforms.uRegion!.value as Vector4, long = Math.min(2048, Math.round(1024 * this.base * k)), q = long / Math.max(r.z, r.w);
    this.target.setSize(Math.round(r.z * q), Math.round(r.w * q));
    this.quad.material.uniforms.uTaps!.value = k < 0.7 ? 8 : 12;
    this.quad.material.uniforms.uSeek!.value = k < 0.7 ? 6 : 9;
    this.stale = true;
  }
  /** Half sizes along the object's own axes; `lift` weakens it while the object is in the air. */
  set(i: number, x: number, z: number, hx: number, hz: number, yaw: number, height: number, round: number, lift = 0) {
    this.box[i]!.set(x, z, hx, hz);
    this.turn[i]!.set(Math.cos(yaw), Math.sin(yaw), height / (1 + lift * 5), round);
  }
  /** Call while the scene is being drawn, after its shadow map: from the table's onBeforeRender. */
  update(gl: WebGLRenderer) {
    const depth = this.light.shadow.map?.depthTexture;
    if (!this.stale || !depth) return;
    this.stale = false;
    this.quad.material.uniforms.uMap!.value = depth;
    const old = gl.getRenderTarget();
    gl.setRenderTarget(this.target);
    gl.render(this.scene, this.camera);
    gl.setRenderTarget(old);
  }
  dispose() {
    this.target.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}

export function lamp(size: number) {
  const l = new SpotLight('#ffb873', 0, 0, 0.62, 0.85, 1.2);
  l.castShadow = true;
  l.shadow.mapSize.set(size, size);
  l.shadow.bias = -0.0006;
  l.shadow.autoUpdate = false;
  l.shadow.camera.near = 3;
  l.shadow.camera.far = 22;
  l.distance = 0;
  return l;
}


/**
 * The table top has a program of its own: it covers most of the screen, so it only pays for what it needs, with the
 * same lamp, night and ember as everything else. Units and formulas follow three's spot light.
 */
export const TABLE = {
  vertex: 'varying vec3 vW, vN; varying vec2 vUv; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragment: /* glsl */ `
varying vec3 vW, vN; varying vec2 vUv;
uniform sampler2D uColour, uNormal, uMarks, uShade, uCookie;
uniform vec4 uRegion; uniform vec2 uTexel; uniform mat4 uLamp;
uniform vec3 uLampAt, uLampTo, uLampLight, uEmberAt, uEmber, uNight, uRoom; uniform vec2 uCone; uniform float uShine;
float ggx(vec3 n, vec3 l, vec3 v, float r) {
  vec3 h = normalize(l + v); float a = r * r, a2 = a * a, nh = max(dot(n, h), 0.), d = nh * nh * (a2 - 1.) + 1., lh = max(dot(l, h), .05);
  return a2 / (12.5664 * d * d * lh * lh * (a + .5)) * (.04 + .96 * pow(1. - lh, 5.));
}
void main() {
  bool top = vW.y > -.06;
  vec3 c = texture2D(uColour, vUv).rgb, t = texture2D(uNormal, vUv).xyz; c *= c;
  vec2 p = vec2((vW.x - uRegion.x) / uRegion.z, 1. - (vW.z - uRegion.y) / uRegion.w), st = uTexel * .75, shade = vec2(1.);
  float rough = t.z; vec2 w = t.xy * 2. - 1.;
  if (top) {
    shade = .25 * (texture2D(uShade, p + st).rg + texture2D(uShade, p - st).rg + texture2D(uShade, p + vec2(st.x, -st.y)).rg + texture2D(uShade, p + vec2(-st.x, st.y)).rg);
    vec2 m = texture2D(uMarks, p).rg; float ink = smoothstep(.12, .8, m.r);
    c = mix(c * (1. + m.g * .4), vec3(.006, .006, .008), ink * .93); rough = mix(mix(rough, .3, m.g * .5), .17, ink); w *= 1. - ink * .5;
  }
  c *= mix(.45, 1., shade.g);
  vec3 N = normalize(vN), n = normalize(vec3(w.x, 0., 0.) + cross(N, vec3(1., 0., 0.)) * w.y + N * sqrt(max(.05, 1. - dot(w, w)))), v = normalize(cameraPosition - vW);
  vec3 l = uLampAt - vW; float d = length(l); l /= d;
  vec4 q = uLamp * vec4(vW, 1.);
  vec3 light = uLampLight * pow(d, -1.2) * smoothstep(uCone.x, uCone.y, dot(l, uLampTo)) * texture2D(uCookie, q.xy / q.w).rgb * max(dot(n, l), 0.) * shade.r;
  vec3 o = light * (c * .31831 + ggx(n, l, v, rough) * uShine);
  vec3 e = uEmberAt - vW; float ed = length(e), ef = 1. - pow(min(ed / 4.6, 1.), 4.);
  o += uEmber * pow(ed, -1.2) * ef * ef * max(dot(n, e / ed), 0.) * c * .31831;
  vec3 nl = normalize(vec3(2.5, 3., 6.)); o += uNight * max(dot(n, nl), 0.) * (c * .31831 + ggx(n, nl, v, rough));
  o += uRoom * c * .31831 * shade.g * (top ? 1. : 3.);
  gl_FragColor = vec4(o, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
};
