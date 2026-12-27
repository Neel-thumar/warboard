/** The spool: a longer story hangs on its thread. */
import { CylinderGeometry, Group } from 'three';
import { stuff } from '../light';
import { noises } from '../noises';
import { fuse, mesh } from '../parts';
import { turned, type Corner } from '../shape';
import type { Kind } from './kind';

export const story: Kind = { spring: [120, 12], dive: { up: 0.25, near: 0.86, tilt: 0 }, noise: () => noises.pluck() };

export function spool() {
  const root = new Group(), roll = new Group();
  const wood = stuff({ color: '#a87b48', roughness: 0.55 });
  const hole = stuff({ color: '#1a0e07', roughness: 1 });
  const side: Corner[] = [[0.06, 0], [0.27, 0, 0.012], [0.285, 0.05, 0.018], [0.15, 0.13, 0.03], [0.13, 0.16]];
  for (const s of [1, -1]) {
    const o = mesh(turned(side, 36), wood, roll);
    o.scale.y = s;
    o.position.y = s * -0.36;
    mesh(new CylinderGeometry(0.062, 0.062, 0.002, 16), hole, roll, false).position.y = s * -0.3605;
  }
  mesh(turned([[0.13, -0.24], [0.235, -0.22, 0.03], [0.24, 0, 0.1], [0.235, 0.22, 0.03], [0.13, 0.24]], 36), stuff({ color: '#8e2414', roughness: 0.7 }, {
    key: 'wound', head: 'varying vec3 vL;', vertexHead: 'varying vec3 vL;', vertex: 'vL = position;',
    colour: 'float th = fract(vL.y * 34. + atan(vL.z, vL.x) / 6.2831853 + sin(vL.y * 21.) * .35); diffuseColor.rgb *= .42 + .75 * sin(th * 3.14159);',
  }), roll);
  fuse(roll);
  roll.rotation.z = Math.PI / 2;
  roll.position.y = 0.285;
  root.add(roll);
  return { root, roll };
}
