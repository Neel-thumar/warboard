/** Owns the GPU side: paper, a layer of dry ink, a layer redrawn every frame, and the final picture. */
import { rng } from '../kit/timeline';
import type { Mesh } from './brush';
import { freeLayer, layer, program, type GL, type Layer, type Program } from './gl';
import { BLOOM_FS, BLOOM_VS, BRUSH_FS, BRUSH_VS, LAND_FS, LAND_VS, PAPER_FS, SCREEN_VS, SHOW_FS } from './shaders';

/** A cubic in CSS pixels, y down. */
export type Path = [number, number, number, number, number, number, number, number];
export type Print = {
  mesh: Mesh;
  x: number;
  y: number;
  scale: number;
  seed: number;
  face?: number;
  /** How much of it is painted, 0..1. */
  prog?: number;
  tone?: number;
  wet?: number;
  dry?: number;
  lean?: number;
  stretch?: number;
  turn?: number;
  melt?: number;
  /** Drained so far, 0..1, in painting order. */
  gone?: number;
  /** Twist, ripple, phase of the ripple. */
  warp?: [number, number, number];
  /** Only one side of a line is shown: normal, offset (figure units), side (+1 or -1). */
  cut?: [number, number, number, number];
  /** In flight: the mesh holds hairs, not a figure. */
  flight?: Flight;
};
/** 24 points along the way in CSS pixels, its length, and the part of it that is covered. */
export type Flight = { points: Float32Array; length: number; tail: number; head: number; wide: number; leave: number; land: number;
  /** How often a sleeve turns over on its way, per square; 0 for everybody else. */
  twist?: number;
  /** Where it reaches the second figure, whatever `land` says while it waits. */
  joint?: number };
export type Bloom = {
  /** Height against width; for stains seen on a plain that lies back. */
  flat?: number;
  x: number; y: number; r: number; seed: number; tone: number; age: number; dryness: number;
  /** Direction (unit) and strength of a push. */
  run: [number, number, number];
};
export type Land = {
  /** Left foot and size in CSS pixels, and the size of a square. */
  x: number; y: number; w: number; h: number; unit: number;
  seed: number; tone: number; age: number;
  /** Kind (0 hill, 1 moon), peak 0..1, steepness 0..1, where it breaks off (2 = never). */
  shape: [number, number, number, number];
  /** The plan of the range is not drawn across the moon: centre and radius in CSS pixels. */
  moon?: [number, number, number];
};
export type Damp = { x: number; y: number; r: number; s: number };
export type Sheet = {
  across: boolean;
  sheet: [number, number, number, number];
  board: [number, number, number, number];
  roll: [number, number, number, number];
  /** How strongly the squares are inked, mist over the board, how far the evening has come, unused. */
  air: [number, number, number, number];
  /** A seal pressed without ink: centre, size, strength. */
  blind: [number, number, number, number];
  /** It still lies there rolled up: angle, pivot and how much of that is left; the brush beside it; and, in calm, how far the open scroll has come through. */
  rest?: { tilt: [number, number, number, number]; brush: [number, number, number, number]; fade: number; sheet: Sheet['sheet']; roll: Sheet['roll'] };
};
export type Camera = { x: number; y: number; z: number };

export class Painter {
  readonly gl: GL;
  private brush: Program;
  private bloomer: Program;
  private lander: Program;
  private shower: Program;
  private noise: WebGLTexture;
  private paper: WebGLTexture;
  private still?: Layer;
  private live?: Layer;
  private deep: boolean;
  private w = 1;
  private h = 1;
  private dpr = 1;
  /** Offset, zoom, device pixels per CSS pixel. */
  private cam: [number, number, number, number] = [0, 0, 1, 1];

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.deep = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.brush = program(gl, BRUSH_VS, BRUSH_FS);
    this.bloomer = program(gl, BLOOM_VS, BLOOM_FS);
    this.lander = program(gl, LAND_VS, LAND_FS);
    this.shower = program(gl, SCREEN_VS, SHOW_FS);
    this.noise = this.makeNoise();
    this.paper = this.makePaper();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const p of [this.brush, this.bloomer, this.lander, this.shower]) {
      p.use();
      gl.uniform1i(p.at('uNoise'), 0);
      gl.uniform1i(p.at('uPaper'), 1);
      gl.uniform1i(p.at('uStill'), 2);
      gl.uniform1i(p.at('uLive'), 3);
    }
  }

  private makeNoise() {
    const gl = this.gl;
    const r = rng('grain');
    const data = new Uint8Array(256 * 256 * 4);
    for (let i = 0; i < data.length; i++) data[i] = r() * 256;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return tex;
  }

  /** Long fibres are laid by hand, then a shader adds tooth and clouds. */
  private makePaper() {
    const gl = this.gl;
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = 'lighter';
    const r = rng('fibre');
    for (let i = 0; i < 2300; i++) {
      const [x, y, a, l] = [r() * size, r() * size, r() * Math.PI * 2, 14 + r() * r() * 90];
      const bend = (r() - 0.5) * 1.8;
      // A few dark flecks of bark go into the green channel.
      const fleck = i % 90 === 0;
      const v = fleck ? 150 + r() * 80 : 24 + r() * 74;
      g.strokeStyle = fleck ? `rgb(0,${v},0)` : `rgb(${v},0,0)`;
      g.lineWidth = fleck ? 1.3 : 0.7 + r() * 1.1;
      const len = fleck ? 4 + r() * 9 : l;
      for (const ox of [0, -size, size]) for (const oy of [0, -size, size]) {
        if (x + ox < -110 || x + ox > size + 110 || y + oy < -110 || y + oy > size + 110) continue;
        g.beginPath();
        g.moveTo(x + ox, y + oy);
        g.quadraticCurveTo(x + ox + Math.cos(a) * len * 0.5, y + oy + Math.sin(a) * len * 0.5,
          x + ox + Math.cos(a + bend) * len, y + oy + Math.sin(a + bend) * len);
        g.stroke();
      }
    }
    const hair = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, hair);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const make = program(gl, SCREEN_VS, PAPER_FS);
    const out = layer(gl, size, size, false);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, hair);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.disable(gl.BLEND);
    make.use();
    gl.uniform1i(make.at('uNoise'), 0);
    gl.uniform1i(make.at('uHair'), 1);
    gl.viewport(0, 0, size, size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.deleteFramebuffer(out.fbo);
    gl.deleteTexture(hair);
    gl.bindTexture(gl.TEXTURE_2D, out.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT);
    return out.tex;
  }

  resize(w: number, h: number, dpr: number) {
    const gl = this.gl;
    const [pw, ph] = [Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr))];
    [this.w, this.h, this.dpr] = [w, h, dpr];
    this.cam = [0, 0, 1, dpr];
    this.canvas.width = pw;
    this.canvas.height = ph;
    freeLayer(gl, this.still);
    freeLayer(gl, this.live);
    this.still = layer(gl, pw, ph, this.deep);
    this.live = layer(gl, pw, ph, this.deep);
  }

  /** Everything painted after this goes to the dry layer or to the one that lives for one frame. */
  onto(which: 'still' | 'live', clear: boolean) {
    const gl = this.gl;
    const l = which === 'still' ? this.still! : this.live!;
    // Never sample the layer we paint on.
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.paper);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.bindFramebuffer(gl.FRAMEBUFFER, l.fbo);
    gl.viewport(0, 0, l.w, l.h);
    gl.enable(gl.BLEND);
    if (clear) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }

  /** Looks closer at a point. Close up it may look a little past the picture: there is paper, or the desk behind its edge. */
  look(c: Camera) {
    const near = Math.min(1, Math.max(0, c.z - 1));
    const at = (size: number, focus: number, over: number) => Math.min(over * size * near, Math.max(size - size * c.z - over * size * near, size / 2 - focus * c.z));
    const wide = this.w > this.h * 1.05;
    this.cam = [at(this.w, c.x, wide ? 0 : 0.42), at(this.h, this.h - c.y, wide ? 0.06 : 0), c.z, this.dpr];
  }
  private common(p: Program) {
    p.use();
    this.gl.uniform2f(p.at('uView'), this.w, this.h);
    this.gl.uniform4f(p.at('uCam'), ...this.cam);
  }
  private get px() { return this.dpr * this.cam[2]; }

  prints(list: Iterable<Print>, ground = false) {
    const gl = this.gl;
    const p = this.brush;
    this.common(p);
    gl.uniform1f(p.at('uGround'), ground ? 1 : 0);
    for (const s of list) {
      if (s.prog !== undefined && s.prog <= 0) continue;
      gl.uniform2f(p.at('uOrg'), s.x, s.y);
      gl.uniform1f(p.at('uScale'), s.scale);
      gl.uniform1f(p.at('uFace'), s.face ?? 1);
      gl.uniform4f(p.at('uPose'), s.lean ?? 0, s.stretch ?? 1, s.turn ?? 0, s.melt ?? 0);
      gl.uniform1f(p.at('uSeed'), s.seed);
      gl.uniform1f(p.at('uProg'), s.prog ?? 1);
      gl.uniform1f(p.at('uTone'), s.tone ?? 1);
      gl.uniform1f(p.at('uWet'), s.wet ?? 0);
      gl.uniform1f(p.at('uDryUp'), s.dry ?? 0);
      gl.uniform1f(p.at('uPx'), 1 / (s.scale * this.px));
      gl.uniform1f(p.at('uGone'), s.gone ?? 0);
      const warp = s.warp;
      gl.uniform4f(p.at('uWarp'), warp?.[0] ?? 0, warp?.[1] ?? 0, warp?.[2] ?? 0, 0);
      const cut = s.cut;
      gl.uniform4f(p.at('uCut'), cut?.[0] ?? 0, cut?.[1] ?? 0, cut?.[2] ?? 0, cut?.[3] ?? 0);
      const f = s.flight;
      gl.uniform1f(p.at('uRun'), f ? 1 : 0);
      if (f) {
        gl.uniform3f(p.at('uSpan'), f.tail, f.head, f.length);
        gl.uniform1f(p.at('uWide'), f.wide);
        gl.uniform1f(p.at('uTwist'), f.twist ?? 0);
        gl.uniform2f(p.at('uJoint'), f.leave, f.land);
        gl.uniform2fv(p.at('uPath'), f.points);
      }
      gl.bindVertexArray(s.mesh.vao);
      gl.drawElements(gl.TRIANGLES, s.mesh.count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }

  blooms(list: Iterable<Bloom>) {
    const gl = this.gl;
    const p = this.bloomer;
    this.common(p);
    for (const b of list) {
      if (b.age <= 0) continue;
      gl.uniform2f(p.at('uAt'), b.x, b.y);
      gl.uniform1f(p.at('uSize'), b.r);
      gl.uniform1f(p.at('uFlat'), b.flat ?? 1);
      gl.uniform1f(p.at('uAge'), b.age);
      gl.uniform1f(p.at('uDryness'), b.dryness);
      gl.uniform1f(p.at('uSeed'), b.seed);
      gl.uniform1f(p.at('uTone'), b.tone);
      gl.uniform1f(p.at('uPx'), 1 / (b.r * this.px));
      gl.uniform3f(p.at('uRun'), ...b.run);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  lands(list: Iterable<Land>) {
    const gl = this.gl;
    const p = this.lander;
    this.common(p);
    for (const b of list) {
      if (b.age <= 0) continue;
      gl.uniform2f(p.at('uAt'), b.x, b.y);
      gl.uniform2f(p.at('uBox'), b.w, b.h);
      gl.uniform1f(p.at('uUnit'), b.unit);
      gl.uniform1f(p.at('uAge'), b.age);
      gl.uniform1f(p.at('uSeed'), b.seed);
      gl.uniform1f(p.at('uTone'), b.tone);
      gl.uniform1f(p.at('uPx'), 1 / (b.unit * this.px));
      gl.uniform4f(p.at('uShape'), ...b.shape);
      const m = b.moon;
      gl.uniform3f(p.at('uMoon'), m ? (m[0] - b.x) / b.unit : 0, m ? (b.y - m[1]) / b.unit : 0, m ? m[2] / b.unit : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  present(s: Sheet, damp: Damp[]) {
    const gl = this.gl;
    const p = this.shower;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND);
    this.common(p);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.still!.tex);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.live!.tex);
    gl.uniform1f(p.at('uDpr'), this.dpr);
    gl.uniform1f(p.at('uAcross'), s.across ? 1 : 0);
    gl.uniform4f(p.at('uSheet'), ...s.sheet);
    gl.uniform4f(p.at('uBoard'), ...s.board);
    gl.uniform4f(p.at('uRoll'), ...s.roll);
    gl.uniform4f(p.at('uAir'), ...s.air);
    gl.uniform4f(p.at('uBlind'), ...s.blind);
    const { rest } = s;
    gl.uniform4f(p.at('uTilt'), ...(rest?.tilt ?? [0, 0, 0, 0] as const));
    gl.uniform4f(p.at('uBrush'), ...(rest?.brush ?? [0, 0, 0, 0] as const));
    gl.uniform1f(p.at('uFade'), rest?.fade ?? 0);
    gl.uniform4f(p.at('uSheet2'), ...(rest?.sheet ?? s.sheet));
    gl.uniform4f(p.at('uRoll2'), ...(rest?.roll ?? s.roll));
    const d = new Float32Array(16);
    damp.slice(-4).forEach((v, i) => d.set([v.x, v.y, v.r, v.s], i * 4));
    gl.uniform4fv(p.at('uDamp'), d);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
