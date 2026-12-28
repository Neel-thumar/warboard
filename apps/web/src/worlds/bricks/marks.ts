/** What the player has to know, told in bricks: an ochre stud = you may go there, a red ring = you may take that. */
import { DynamicDrawUsage, InstancedMesh, LatheGeometry, Matrix4, MeshStandardMaterial, Vector2, type Scene } from 'three';
import type { Square } from '@chess/core';
import { at } from '../kit/stage3d';
import type { Marks } from '../types';
import type { Place } from './place';
import { brick } from './shapes';

const OCHRE = '#dca531', RED = '#b8412f';
export class MarkSet {
  private readonly dots: InstancedMesh;
  private readonly rings: InstancedMesh;
  private readonly frame: InstancedMesh;
  constructor(scene: Scene, private readonly place: Place) {
    this.dots = new InstancedMesh(brick({ kind: 'round', a: 1.62, b: 1.62, h: 0.8, x: 0, y: 0, z: 0, tone: 0 }).clone(), new MeshStandardMaterial({ color: OCHRE, roughness: 0.3 }), 32);
    // A ring lies around the foot of whoever may be taken.
    const r = [[2.2, 0], [2.2, 0.3], [2.28, 0.36], [2.46, 0.36], [2.54, 0.3], [2.54, 0]].map(([x, y]) => new Vector2(x! / 5, y! / 5));
    this.rings = new InstancedMesh(new LatheGeometry(r, 40), new MeshStandardMaterial({ color: RED, roughness: 0.32 }), 32);
    const f = [[0.655, 0], [0.655, 0.03], [0.705, 0.03], [0.705, 0]].map(([x, y]) => new Vector2(x!, y!));
    this.frame = new InstancedMesh(new LatheGeometry(f, 4).rotateY(Math.PI / 4).toNonIndexed(), new MeshStandardMaterial({ color: '#fff6df', roughness: 0.4 }), 1);
    this.frame.geometry.computeVertexNormals();
    for (const o of [this.dots, this.rings, this.frame]) { o.instanceMatrix.setUsage(DynamicDrawUsage); o.frustumCulled = false; o.castShadow = o !== this.frame; o.receiveShadow = true; o.count = 0; o.visible = false; scene.add(o); }
  }
  set(marks: Marks) {
    const m = new Matrix4(), tint = new Map<Square, { hex: string; mix: number }>();
    if (marks.last) { tint.set(marks.last.from, { hex: '#d3a24a', mix: 0.42 }); tint.set(marks.last.to, { hex: '#d3a24a', mix: 0.62 }); }
    if (marks.check) tint.set(marks.check, { hex: RED, mix: 0.78 });
    if (marks.selected) tint.set(marks.selected, { hex: '#e3ab35', mix: 0.85 });
    this.place.tint(tint);
    let d = 0, r = 0;
    for (const t of marks.targets) {
      const p = at(t.square);
      if (t.capture) this.rings.setMatrixAt(r++, m.makeTranslation(p.x, 0.005, p.z));
      else this.dots.setMatrixAt(d++, m.makeTranslation(p.x, 0.068, p.z));
    }
    if (marks.check) { const p = at(marks.check); if (!marks.targets.some((t) => t.square === marks.check)) this.rings.setMatrixAt(r++, m.makeTranslation(p.x, 0.005, p.z)); }
    if (marks.focus) { const p = at(marks.focus); this.frame.setMatrixAt(0, m.makeTranslation(p.x, 0.03, p.z)); }
    for (const [o, n] of [[this.dots, d], [this.rings, r], [this.frame, marks.focus ? 1 : 0]] as const) { o.count = n; o.visible = n > 0; o.instanceMatrix.needsUpdate = true; }
  }
}
