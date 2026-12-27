import { AmbientLight, BoxGeometry, DirectionalLight, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { Stage3D, at, squareFrom } from '../kit/stage3d';
import type { WorldModule } from '../types';
export default { skin: 'x', id: 'breakfast', create(host) {
  const s = new Stage3D(host, { pitch: { wide: 52, tall: 62 }, fov: 28, half: 4.1, height: 1.2 });
  s.scene.add(new AmbientLight(0xffffff, 1)); const l = new DirectionalLight(0xffffff, 3); l.position.set(3, 8, 2); l.castShadow = true; s.scene.add(l);
  const f = new Mesh(new PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x888888 })); f.receiveShadow = true; s.scene.add(f);
  const g = new BoxGeometry(0.5, 1, 0.5).translate(0, 0.5, 0); const m = new MeshStandardMaterial();
  return { show(p) { for (const q of p) { const o = new Mesh(g, m); o.castShadow = true; o.position.copy(at(q.square)); s.scene.add(o); } }, play() {}, arrive() {}, end() {}, skip() {}, busy: () => false, mark() {}, drag() {}, squareAt(x, y) { const p = s.ground(x, y); return p && squareFrom(p.x, p.z); }, project: (q) => s.project(q), poke: () => false, frame() { s.render(); return 0; }, resize: (w, h, d) => s.resize(w, h, d), poster: async () => s.renderer.domElement, dispose: () => s.dispose() };
} } as WorldModule;
