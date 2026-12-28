/** The instruction booklet beside the board. Its pages can be turned; the last one is missing a step. */
import { BufferAttribute, CanvasTexture, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector3, type Scene as Scene3 } from 'three';
import type { Color, PieceSymbol } from '@chess/core';
import { inOut, type Scene } from '../kit/timeline';
import { drawPiece } from './draw';
import { FLOOR } from './yard';

const W = 1.75, H = 2.45, PX = 300;
/** What each page shows: the piece, how it is counted, its side. */
const PAGES: ([PieceSymbol, string, Color] | null)[] = [null, ['p', '8x', 'w'], ['r', '2x', 'w'], ['n', '2x', 'w'], ['b', '2x', 'w'], ['q', '1x', 'w'], ['k', '1x', 'w'], null];

export class Booklet {
  readonly group = new Group();
  readonly at = new Vector3();
  /** The spread that lies open: 0 = cover and first page. */
  spread = 0;
  private readonly left: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private readonly right: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private readonly leaf: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private readonly back: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private readonly pages: CanvasTexture[] = [];
  constructor(scene: Scene3) {
    const page = () => {
      const g = new PlaneGeometry(W, H, 14, 1).rotateX(-Math.PI / 2);
      const m = new Mesh(g, new MeshStandardMaterial({ roughness: 0.62, side: DoubleSide }));
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    this.left = page(); this.right = page(); this.leaf = page(); this.back = page();
    this.leaf.castShadow = true;
    this.lay(this.left, -1); this.lay(this.right, 1);
    this.leaf.visible = this.back.visible = false;
    scene.add(this.group);
    this.show();
  }
  /** Paper is thickest at the fold: a page rises there and falls to its edge. */
  private lay(m: Mesh<PlaneGeometry>, side: number) { this.bend(m, side > 0 ? 0 : Math.PI, 0); }
  private bend(m: Mesh<PlaneGeometry>, turn: number, curl: number, lift = 0) {
    const p = m.geometry.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = (i % 15) / 14, z = i < 15 ? -H / 2 : H / 2, a = turn + curl * Math.sin(u * Math.PI * 0.75);
      p.setXYZ(i, Math.cos(a) * u * W, Math.max(0.014, Math.sin(a) * u * W + 0.075 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.12)) * Math.abs(Math.cos(turn)) + 0.014 + lift), z);
    }
    p.needsUpdate = true;
    m.geometry.computeVertexNormals();
  }
  private page(i: number) {
    return (this.pages[i] ??= (() => {
      const c = document.createElement('canvas'), g = c.getContext('2d')!, w = Math.round(W * PX), h = Math.round(H * PX);
      c.width = w; c.height = h;
      g.fillStyle = i === 0 ? '#d9b45f' : '#f4f0e6';
      g.fillRect(0, 0, w, h);
      const what = PAGES[i], font = '"Rubik Variable", "Rubik", sans-serif';
      const piece = (t: PieceSymbol, color: Color, x: number, y: number, s: number) => { g.save(); g.translate(x, y); g.scale(s / 100, s / 100); drawPiece(g, t, color); g.restore(); };
      if (i === 0) {
        g.fillStyle = '#3a3630'; g.font = `700 ${w * 0.115}px ${font}`; g.fillText('32 kings’ men', w * 0.09, h * 0.12);
        g.font = `500 ${w * 0.055}px ${font}`; g.fillText('and the board they stand on', w * 0.09, h * 0.165);
        piece('k', 'w', w * 0.02, h * 0.24, w * 0.96);
      } else if (what) {
        g.fillStyle = '#d9e0dc'; g.beginPath(); g.roundRect(w * 0.08, h * 0.05, w * 0.4, h * 0.17, 14); g.fill();
        piece(what[0], what[2], w * 0.1, h * 0.055, h * 0.155);
        g.fillStyle = '#3a3630'; g.font = `600 ${w * 0.085}px ${font}`; g.fillText(what[1], w * 0.32, h * 0.2);
        g.font = `700 ${w * 0.2}px ${font}`; g.fillText(String(i), w * 0.08, h * 0.35);
        piece(what[0], what[2], w * 0.14, h * 0.36, w * 0.78);
      } else {
        // Step seven. Nobody knows what it was going to be.
        g.fillStyle = '#3a3630'; g.font = `700 ${w * 0.2}px ${font}`; g.fillText('7', w * 0.08, h * 0.2);
        g.setLineDash([16, 14]); g.lineWidth = 5; g.strokeStyle = '#8c8577'; g.beginPath(); g.roundRect(w * 0.18, h * 0.36, w * 0.64, h * 0.42, 30); g.stroke();
        g.font = `600 ${w * 0.3}px ${font}`; g.textAlign = 'center'; g.fillStyle = '#8c8577'; g.fillText('?', w / 2, h * 0.62);
      }
      if (i) { g.fillStyle = '#8c8577'; g.textAlign = i % 2 ? 'right' : 'left'; g.font = `500 ${w * 0.05}px ${font}`; g.fillText(String(i), i % 2 ? w * 0.93 : w * 0.07, h * 0.965); }
      const t = new CanvasTexture(c);
      t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
      return t;
    })());
  }
  private wear(m: Mesh<PlaneGeometry, MeshStandardMaterial>, i: number, mirrored: boolean) {
    m.visible = i >= 0 && i < PAGES.length;
    if (!m.visible) return;
    m.material.map = this.page(i);
    m.material.needsUpdate = true;
    const uv = m.geometry.getAttribute('uv') as BufferAttribute;
    for (let k = 0; k < uv.count; k++) { const u = (k % 15) / 14; uv.setX(k, mirrored ? 1 - u : u); }
    uv.needsUpdate = true;
  }
  /** Spread n shows pages 2n-1 | 2n; the cover lies alone on the right. */
  private show() { this.wear(this.left, this.spread * 2 - 1, true); this.wear(this.right, this.spread * 2, false); }
  get last() { return Math.ceil((PAGES.length - 1) / 2); }
  turn(s: Scene) {
    const from = this.spread, to = from >= this.last ? 0 : from + 1, fwd = to > from;
    // Going back to the cover, all the pages go over together.
    this.wear(this.leaf, fwd ? from * 2 : from * 2 - 1, !fwd);
    this.wear(this.back, fwd ? to * 2 - 1 : to * 2, fwd);
    if (fwd) this.wear(this.right, to * 2, false); else this.wear(this.left, -1, true);
    s.tween(0, 620, (v, u) => {
      const a = (fwd ? v : 1 - v) * Math.PI, curl = -0.9 * Math.sin(Math.PI * u) * (fwd ? 1 : -1);
      this.leaf.visible = (fwd ? a < Math.PI / 2 : a > Math.PI / 2) && u < 1; this.back.visible = !this.leaf.visible && u < 1;
      this.bend(this.leaf, a, curl, 0.01); this.bend(this.back, a, curl, 0.01);
      if (u >= 1) { this.spread = to; this.show(); }
    }, inOut);
    return to;
  }
  place(x: number, z: number, yaw: number) {
    this.at.set(x, FLOOR, z);
    this.group.position.copy(this.at);
    this.group.rotation.y = yaw;
  }
}
