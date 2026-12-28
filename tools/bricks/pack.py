"""
Turns what room.py baked into the site's files:
  python3 tools/bricks/pack.py <baked folder>        (needs numpy and ImageMagick)
"""
import sys, os, json, struct, subprocess
import numpy as np
src = sys.argv[1]; dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../apps/web/src/worlds/bricks/room')
os.makedirs(dst, exist_ok=True)
WHITE = 1.6 # as in place.ts
def load(name):
    a = np.fromfile(f'{src}/{name}.f16', np.float16).astype(np.float32); n = int((a.size / 3) ** .5); return a.reshape(n, n, 3)
def write(name, a, q, size=None):
    a = np.clip(a, 0, 1); a = np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
    a = (a[::-1] * 255 + np.random.default_rng(1).random(a.shape)).clip(0, 255).astype(np.uint8)
    f = f'{src}/{name}.ppm'
    with open(f, 'wb') as o: o.write(b'P6\n%d %d\n255\n' % (a.shape[1], a.shape[0])); o.write(a.tobytes())
    subprocess.run(['convert', f, *(['-resize', f'{size}x{size}'] if size else []), '-quality', str(q), '-define', 'webp:method=6', f'{dst}/{name}.webp'], check=True); os.remove(f)
    print(name, a.shape, os.path.getsize(f'{dst}/{name}.webp') // 1024, 'kB')
have = [n for n in ('near', 'soft', 'things', 'shell') if os.path.exists(f'{src}/{n}.idx')]
for n, q in (('near', 84), ('soft', 82), ('things', 80), ('shell', 82)):
    if n in have: write(n, load(n) / WHITE, q)
if os.path.exists(f'{src}/near-shade.f16'):
    write('shade', load('near-shade') / np.maximum(load('near-light'), 1e-3), 88, 512)
head, blocks, size = {}, [], 0
def add(a):
    global size
    b = a.tobytes(); b += b'\0' * (-len(b) % 4); blocks.append(b); s = size; size += len(b); return s
for n in have:
    k = f'{src}/{n}.slim' if os.path.exists(f'{src}/{n}.slim.idx') else f'{src}/{n}'
    p = np.fromfile(f'{k}.pos', np.float32).reshape(-1, 3); uv = np.fromfile(f'{k}.uv', np.float32); i = np.fromfile(f'{k}.idx', np.uint32)
    lo = p.min(0); s = np.maximum(p.max(0) - lo, 1e-6)
    head[n] = dict(points=len(p), index=len(i), lo=[round(float(x), 4) for x in lo], size=[round(float(x), 4) for x in s],
                   pos=add(((p - lo) / s * 65535).round().astype(np.uint16)), uv=add((uv.clip(0, 1) * 65535).round().astype(np.uint16)), wide=int(len(p) > 65535), idx=add(i if len(p) > 65535 else i.astype(np.uint16)))
def text(base): return json.dumps({n: {**h, 'pos': h['pos'] + base, 'uv': h['uv'] + base, 'idx': h['idx'] + base} for n, h in head.items()}).encode()
base = (len(text(10 ** 7)) + 8) // 4 * 4
t = text(base); t += b' ' * (base - 4 - len(t))
with open(f'{dst}/room.bin', 'wb') as o: o.write(struct.pack('<I', len(t))); o.write(t); [o.write(b) for b in blocks]
print('room.bin', os.path.getsize(f'{dst}/room.bin') // 1024, 'kB')
if os.path.exists(f'{src}/around.hdr'): subprocess.run(['convert', f'{src}/around.hdr', '-resize', '256x128', f'{dst}/around.hdr'], check=True); print('around', os.path.getsize(f'{dst}/around.hdr') // 1024, 'kB')
