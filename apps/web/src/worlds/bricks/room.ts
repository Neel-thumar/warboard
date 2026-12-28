/** Fetches the baked room (made by tools/bricks/room.py and pack.py): four pictures of light, their meshes, and what plastic mirrors. */
import { EquirectangularReflectionMapping, SRGBColorSpace, TextureLoader, type DataTexture, type Texture } from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import mesh from './room/room.bin?url';
import near from './room/near.webp?url';
import soft from './room/soft.webp?url';
import things from './room/things.webp?url';
import shell from './room/shell.webp?url';
import shade from './room/shade.webp?url';
import around from './room/around.hdr?url';

export type RoomFiles = { mesh: ArrayBuffer; near: Texture; soft: Texture; things: Texture; shell: Texture; shade: Texture; around: DataTexture };
export async function loadRoom(): Promise<RoomFiles> {
  const pictures = new TextureLoader();
  const [m, ...rest] = await Promise.all([
    fetch(mesh).then((r) => { if (!r.ok) throw new Error('room'); return r.arrayBuffer(); }),
    ...[near, soft, things, shell, shade].map((u) => pictures.loadAsync(u)),
  ]);
  const env = await new HDRLoader().loadAsync(around);
  env.mapping = EquirectangularReflectionMapping;
  for (const t of rest) { t.colorSpace = SRGBColorSpace; t.flipY = true; }
  const [a, b, c, d, e] = rest as [Texture, Texture, Texture, Texture, Texture];
  return { mesh: m, near: a, soft: b, things: c, shell: d, shade: e, around: env };
}
