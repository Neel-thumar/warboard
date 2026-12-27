/** Marks for the player, laid like a table: thread, a napkin, sugar lumps, saucers and jam. */
import { CanvasTexture, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector2, type Scene } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Square } from '@chess/core';
import { at } from '../kit/stage3d';
import { rng } from '../kit/timeline';
import type { Marks } from '../types';
import type { Surfaces } from './surface';

const S = 256;
function picture(draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d')!;
  draw(g);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** Running stitch around the square, by hand: no two stitches the same. */
function stitches(color: string, shade: string, inset: number, width: number, corners = false) {
  return picture((g) => {
    const r = rng('stitch' + color);
    const n = 9, a = inset, l = S - inset * 2, step = l / n;
    g.lineCap = 'round';
    for (let side = 0; side < 4; side++) {
      g.save();
      g.translate(S / 2, S / 2);
      g.rotate((side * Math.PI) / 2);
      g.translate(-S / 2, -S / 2);
      for (let i = 0; i < n; i++) {
        if (corners && i > 1 && i < n - 2) continue;
        const x = a + i * step + step * 0.2 + r() * 3, y = a + (r() - 0.5) * 3, e = x + step * 0.62 + r() * 3, f = a + (r() - 0.5) * 4;
        for (const [c, w, o] of [[shade, width + 3, 2.5], [color, width, 0]] as const) {
          g.strokeStyle = c;
          g.lineWidth = w;
          g.beginPath(); g.moveTo(x, y + o); g.lineTo(e, f + o); g.stroke();
        }
      }
      g.restore();
    }
  });
}

export class MarkSet {
  private readonly from: Mesh;
  private readonly to: Mesh;
  private readonly focus: Mesh;
  private readonly napkin: Mesh;
  private readonly jam: Mesh;
  private readonly sugar: InstancedMesh;
  private readonly saucer: InstancedMesh;
  private readonly dish: InstancedMesh;

  constructor(scene: Scene, s: Surfaces) {
    const group = new Group();
    scene.add(group);
    const flat = (map: CanvasTexture, size: number, order: number, more = {}) => {
      const m = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), new MeshStandardMaterial({
        map, transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order, ...more }));
      m.receiveShadow = true;
      m.renderOrder = order * 0.1;
      m.visible = false;
      group.add(m);
      return m;
    };
    this.from = flat(stitches('#f0860a', 'rgba(60,25,5,.75)', 20, 13, true), 1, 1);
    this.to = flat(stitches('#f0860a', 'rgba(60,25,5,.75)', 20, 13), 1, 1);
    this.focus = flat(stitches('#fffaf0', 'rgba(20,20,30,.6)', 12, 8), 1, 3);
    const cloth = picture((g) => {
      const r = rng('napkin');
      const a = 14;
      g.fillStyle = '#e8a024';
      g.fillRect(a, a, S - a * 2, S - a * 2);
      g.fillStyle = 'rgba(255,238,200,.62)';
      for (let i = 0; i < 4; i++) { g.fillRect(a + 26 + i * 54, a, 16, S - a * 2); g.fillRect(a, a + 26 + i * 54, S - a * 2, 16); }
      // Frayed on all sides
      g.lineWidth = 2;
      for (let i = 0; i < 74; i++) {
        const p = a + r() * (S - a * 2), l = 5 + r() * 9;
        g.strokeStyle = r() < 0.5 ? '#e8a024' : '#f4dfb4';
        for (const [x, y, dx, dy] of [[p, a, 0, -1], [p, S - a, 0, 1], [a, p, -1, 0], [S - a, p, 1, 0]] as const) {
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx * l + (r() - 0.5) * 4, y + dy * l + (r() - 0.5) * 4); g.stroke();
        }
      }
    });
    const weave = s.weave.clone();
    weave.repeat.set(3.5, 3.5);
    weave.needsUpdate = true;
    this.napkin = flat(cloth, 1.04, 2, { normalMap: weave });
    this.napkin.rotation.y = 0.09;
    this.jam = flat(picture((g) => {
      const r = rng('jam');
      g.translate(S / 2, S / 2);
      // Spread once around with a knife: a ridge, a gap where it ran out.
      for (let k = 0; k < 3; k++) for (let a = 0.3; a < 6.1; a += 0.035) {
        const d = 98 + Math.sin(a * 5 + k) * 5 + (k - 1) * 8 + (r() - 0.5) * 5;
        g.fillStyle = k === 1 ? '#b3121c' : '#7e0a14';
        g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, (k === 1 ? 7 : 6) + r() * 5 * Math.sin(a / 2), 0, 7); g.fill();
      }
      for (let i = 0; i < 26; i++) { const a = r() * 6.3, d = 90 + r() * 22; g.fillStyle = '#4c050c'; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 2.5, 0, 7); g.fill(); }
    }), 1.12, 2, { roughness: 0.34 });

    const lump = new MeshStandardMaterial({ color: '#fbf8f0', roughness: 0.7, normalMap: weave });
    this.sugar = new InstancedMesh(new RoundedBoxGeometry(0.21, 0.17, 0.21, 2, 0.03).translate(0, 0.085, 0), lump, 32);
    const dish = new LatheGeometry([[0, 0.012], [0.3, 0.014], [0.33, 0.022], [0.45, 0.05], [0.475, 0.056], [0.482, 0.05], [0.46, 0.03], [0.32, 0]].map(([r, y]) => new Vector2(r, y)), 48);
    // A saucer with a red rim: the guest on it is about to be served.
    this.saucer = new InstancedMesh(dish, new MeshStandardMaterial({ color: '#f5f1e6', roughness: 0.12 }), 16);
    (this.saucer.material as MeshStandardMaterial).onBeforeCompile = (p) => {
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying float vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = length(position.xz);');
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vR;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .03, .035), smoothstep(.37, .378, vR) * (1. - smoothstep(.45, .458, vR)));');
    };
    // Under the sugar where the cloth is dirty: small, with a blue rim, so that it is not taken for a capture.
    this.dish = new InstancedMesh(new LatheGeometry([[0, 0.02], [0.2, 0.02], [0.33, 0.06], [0.345, 0.055], [0.32, 0.02], [0.2, 0]].map(([r, y]) => new Vector2(r, y)), 36), new MeshStandardMaterial({ color: '#2c4c8c', roughness: 0.2 }), 16);
    for (const m of [this.sugar, this.saucer, this.dish]) {
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      group.add(m);
    }
  }

  /** Is there still anybody inside the ring of jam? */
  ring(on: boolean) { this.jam.visible = on; }
  set(marks: Marks, messy = new Set<Square>()) {
    const lay = (m: Mesh, square: Square | null | undefined, y: number) => {
      m.visible = !!square;
      if (square) m.position.copy(at(square, y));
    };
    lay(this.from, marks.last?.from, 0.006);
    lay(this.to, marks.last?.to, 0.006);
    lay(this.focus, marks.focus, 0.01);
    lay(this.napkin, marks.selected, 0.008);
    lay(this.jam, marks.check, 0.009);
    for (const [mesh, capture] of [[this.sugar, false], [this.saucer, true], [this.dish, null]] as const) {
      const list = marks.targets.filter((t) => (capture === null ? messy.has(t.square) : t.capture === capture));
      const o = new Matrix4();
      list.forEach((t, i) => mesh.setMatrixAt(i, o.makeRotationY(capture ? 0 : rng(t.square)() * 1.4).setPosition(at(t.square, capture === false && messy.has(t.square) ? 0.025 : 0))));
      mesh.count = list.length;
      mesh.visible = list.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
