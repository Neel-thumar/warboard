/** How single forms become an object: a mesh that casts and receives, and fusing what never moves apart. */
import { InstancedMesh, Mesh, type BufferGeometry, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const mesh = (g: BufferGeometry, m: Material | Material[], parent?: Object3D, cast = true) => {
  const o = new Mesh(g, m);
  o.castShadow = cast;
  o.receiveShadow = true;
  parent?.add(o);
  return o;
};
/** Joins the parts of a group that never move against each other and share a material: fewer things to draw. */
export function fuse<T extends Object3D>(root: T): T {
  const same = new Map<string, Mesh[]>();
  for (const o of root.children) {
    if (!(o instanceof Mesh) || o instanceof InstancedMesh || Array.isArray(o.material)) continue;
    const key = `${(o.material as Material).uuid}${o.castShadow}`;
    same.set(key, [...(same.get(key) ?? []), o]);
  }
  for (const list of same.values()) {
    if (list.length < 2) continue;
    const parts = list.map((o) => {
      o.updateMatrix();
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      return g;
    });
    const one = mesh(mergeGeometries(parts), list[0]!.material as Material, undefined, list[0]!.castShadow);
    for (const o of list) { o.removeFromParent(); o.geometry.dispose(); }
    root.add(one);
  }
  return root;
}
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
