/** Textures and the two materials of the war: glazed china and enamelled iron. Everything is drawn here, nothing loaded. */
import {
  CanvasTexture, Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping,
  RGBAFormat, type Texture, type WebGLProgramParametersWithUniforms,
} from 'three';
import { rng } from '../kit/timeline';
import { STRIP } from './measure';

const smooth = (u: number) => u * u * (3 - 2 * u);

/** Four independent, seamless noises in one texture. */
function makeNoise(size = 256): Texture {
  const data = new Uint8Array(size * size * 4);
  const r = rng('noise');
  for (let ch = 0; ch < 4; ch++) {
    const sum = new Float32Array(size * size);
    let amp = 1, total = 0;
    for (const cells of ch === 3 ? [64, 128] : [8, 16, 32, 64]) {
      const grid = Float32Array.from({ length: cells * cells }, () => r());
      const k = cells / size;
      for (let y = 0; y < size; y++) {
        const gy = y * k, y0 = Math.floor(gy), fy = smooth(gy - y0), y1 = (y0 + 1) % cells;
        for (let x = 0; x < size; x++) {
          const gx = x * k, x0 = Math.floor(gx), fx = smooth(gx - x0), x1 = (x0 + 1) % cells;
          const a = grid[y0 * cells + x0]!, b = grid[y0 * cells + x1]!, c = grid[y1 * cells + x0]!, d = grid[y1 * cells + x1]!;
          sum[y * size + x]! += amp * (a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy);
        }
      }
      total += amp;
      amp *= 0.55;
    }
    for (let i = 0; i < size * size; i++) data[i * 4 + ch] = Math.min(255, Math.max(0, ((sum[i]! / total - 0.5) * 1.7 + 0.5) * 255));
  }
  return seamless(new DataTexture(data, size, size, RGBAFormat));
}

/** Plain linen weave: normal in rgb, thread shade in alpha. 8 threads each way. */
function makeWeave(size = 128): Texture {
  const T = 8, w = size / T;
  const h = new Float32Array(size * size);
  const r = rng('weave');
  const fat = Array.from({ length: T * 2 }, () => 0.82 + r() * 0.3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = Math.floor(x / w), j = Math.floor(y / w);
    const u = (x % w) / w - 0.5, v = (y % w) / w - 0.5;
    const over = (i + j) % 2 === 0;
    const across = over ? u / fat[i]! : v / fat[T + j]!, along = over ? v : u;
    h[y * size + x] = Math.sqrt(Math.max(0, 1 - (across * 2) ** 2)) * (0.55 + 0.45 * Math.cos(along * Math.PI));
  }
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)]!;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    data[i] = 128 + (at(x - 1, y) - at(x + 1, y)) * 110;
    data[i + 1] = 128 + (at(x, y - 1) - at(x, y + 1)) * 110;
    data[i + 2] = 255;
    data[i + 3] = 90 + at(x, y) * 165;
  }
  return seamless(new DataTexture(data, size, size, RGBAFormat));
}

function seamless(t: Texture) {
  t.wrapS = t.wrapT = RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}


/** The one pattern of the China house: a brushed cobalt vine with open flowers. White = ink. */
function makePattern(): Texture {
  const W = 1024, H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const r = rng('vine');
  g.lineCap = 'round';
  const Y = (v: number) => H * (1 - v);
  const stroke = (a: number, w: number) => { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w; };
  const leaf = (x: number, y: number, a: number, l: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = `rgba(255,255,255,${0.65 + r() * 0.35})`;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.5, -l * 0.42, l, 0);
    g.quadraticCurveTo(l * 0.5, l * 0.42, 0, 0);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.restore();
  };
  const flower = (x: number, y: number, s: number) => {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.2;
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.beginPath();
      g.ellipse(s * 0.58, 0, s * 0.46, s * 0.3, 0, 0, 7);
      g.fill();
      stroke(1, s * 0.1);
      g.stroke();
      g.restore();
    }
    g.fillStyle = '#000';
    g.beginPath(); g.arc(x, y, s * 0.27, 0, 7); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(x, y, s * 0.17, 0, 7); g.fill();
  };
  // Vine
  const mid = Y((STRIP.vine[0] + STRIP.vine[1]) / 2), amp = 34, period = W / 4;
  const vy = (x: number) => mid + Math.sin((x / period) * Math.PI * 2) * amp;
  stroke(0.95, 7);
  g.beginPath();
  for (let x = -8; x <= W + 8; x += 8) g.lineTo(x, vy(x));
  g.stroke();
  for (let k = 0; k < 8; k++) {
    const x = (k + 0.5) * (period / 2), up = k % 2 ? -1 : 1;
    const fy = mid - up * 34;
    for (const d of [-1, 1]) {
      leaf(x + d * 44, vy(x + d * 44), -up * (Math.PI / 2 + d * 0.7), 46);
      leaf(x + d * 58, vy(x + d * 58), up * (Math.PI / 2 - d * 0.5), 34);
    }
    flower(x, fy, 38);
  }
  // Dots between two lines
  const [d0, d1] = STRIP.dots;
  g.fillStyle = '#fff';
  g.fillRect(0, Y(d1), W, 9);
  g.fillRect(0, Y(d0) - 9, W, 9);
  for (let k = 0; k < 32; k++) { g.beginPath(); g.arc((k + 0.5) * 32, Y((d0 + d1) / 2), 9, 0, 7); g.fill(); }
  // Medallion with leaves around one big flower
  for (let k = 0; k < 4; k++) {
    const x = 128 + k * 256, y = Y(0.8);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      leaf(x + Math.cos(a) * 62, y + Math.sin(a) * 62, a + (i % 2 ? 0.5 : -0.5), 44);
    }
    flower(x, y, 58);
  }
  return seamless(new CanvasTexture(canvas));
}

export type Surfaces = ReturnType<typeof makeSurfaces>;
export function makeSurfaces() {
  const noise = makeNoise();
  const weave = makeWeave();
  const pattern = makePattern();

  /** One material per house; colour, roughness and metal come from the model itself. */
  const house = (kind: 'china' | 'iron') => {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
    const iron = kind === 'iron';
    const ink = new Color(iron ? '#5d5a58' : '#1b3f94');
    const bare = new Color(iron ? '#c8743f' : '#9fb0cf');
    m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
      Object.assign(s.uniforms, { uNoise: { value: noise }, uPattern: { value: pattern }, uInk: { value: ink }, uBare: { value: bare } });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 surf; varying vec4 vSurf; varying vec3 vObj; varying vec2 vP; varying float vUp;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vColor.rgb *= vColor.rgb; // stored as square roots
          vSurf = surf; vObj = position; vP = uv;
          #ifdef USE_INSTANCING
          vUp = (modelMatrix * instanceMatrix * vec4(position, 1.)).y;
          #else
          vUp = (modelMatrix * vec4(position, 1.)).y;
          #endif`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uNoise, uPattern; uniform vec3 uInk, uBare;
          varying vec4 vSurf; varying vec3 vObj; varying vec2 vP; varying float vUp;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec4 n1 = texture2D(uNoise, vObj.xy * 1.3 + vObj.zy * vec2(.9, .31));
          vec4 n2 = texture2D(uNoise, vObj.xz * 2.1 + vObj.yy * .7);
          float ink = texture2D(uPattern, vP).r * smoothstep(.35, .65, vSurf.w);
          diffuseColor.rgb = mix(diffuseColor.rgb, uInk * (.7 + .7 * n1.g), ink * ${iron ? '.55' : '.96'});
          float bareness = smoothstep(.5, .66, vSurf.z * .95 + (n1.r - .5) * .7 * step(.02, vSurf.z));
          ${iron
            ? `diffuseColor.rgb = mix(diffuseColor.rgb, uBare * (.55 + .8 * n2.g), bareness);
               diffuseColor.rgb += vec3(.55, .56, .6) * smoothstep(.83, .9, n2.a * .55 + n1.a * .45) * .5 * (1. - bareness) * (1. - vSurf.y) * step(vSurf.x, .3);`
            : `diffuseColor.rgb = mix(diffuseColor.rgb, uBare, bareness * .35);
               diffuseColor.rgb *= mix(vec3(.93, .95, 1.), vec3(1.), n1.b);`}
          // Light that the cloth and the neighbours keep away from the foot of things.
          diffuseColor.rgb *= mix(.42, 1., smoothstep(-.02, .3, vUp));`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(vSurf.x + (n1.g - .5) * ${iron ? '.22' : '.06'}, .05, 1.);
          ${iron ? 'roughnessFactor = mix(roughnessFactor, .34, bareness);' : ''}`)
        .replace('#include <metalnessmap_fragment>', `float metalnessFactor = ${iron ? 'max(vSurf.y, bareness)' : 'vSurf.y'};`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = normalize(normal + (vec3(n1.r, n2.g, n1.b) - .5) * ${iron ? '.1' : '.035'});`);
    };
    m.customProgramCacheKey = () => `house-${kind}`;
    return m;
  };
  // Towels, brushes and the cat: only what the model says, soft at the rim.
  const soft = (rim: number) => {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
      s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvColor.rgb *= vColor.rgb;');
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        float edge = 1. - saturate(dot(normalize(vViewPosition), normal));
        outgoingLight += diffuseColor.rgb * pow(edge, 2.5) * ${rim.toFixed(2)};
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `soft-${rim}`;
    return m;
  };
  return { noise, weave, pattern, china: house('china'), iron: house('iron'), cloth: soft(0.15), fur: soft(0.9) };
}
