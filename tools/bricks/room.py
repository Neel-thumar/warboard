"""
The child's room around the brick board, modelled and lit here, then baked: real sun, real bounce light, no cost on a phone.
  blender -b --factory-startup -P tools/bricks/room.py -- <out folder> [look|bake|color] [quality 0..1]
Needs Blender 5.3 (not part of the project). `look` renders a test picture, `bake` writes what pack.py turns into the site's files, `color` renews only the colours over light baked before.
Units: 1 = one square of the board. Here z is up; in the site (x, y, z) = (x, z, -y).
"""
import bpy, sys, math, random, ctypes, glob, os, time
import numpy as np
from mathutils import Vector, Matrix, noise

out, what, q = (sys.argv[sys.argv.index('--') + 1:] + ['look', '0.3'])[:3]
q = float(q)
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.render.threads_mode = 'FIXED'; sc.render.threads = 3
sc.view_settings.view_transform = 'Standard'
random.seed(4)

# ---------- plastics, wood, cloth ----------
def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]
mats = {}
def mat(name, color, rough=.6, build=None):
    if name in mats: return mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = m.node_tree.nodes; b = n.get('Principled BSDF')
    b.inputs['Base Color'].default_value = lin(color); b.inputs['Roughness'].default_value = rough
    if build: build(m.node_tree, b)
    mats[name] = m
    return m
def nodes(t, kind, **k):
    n = t.nodes.new(kind)
    for a, v in k.items():
        if a in n.inputs: n.inputs[a].default_value = v
        else: setattr(n, a.lower(), v)
    return n
def ramp(t, fac, stops):
    r = t.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for el, (p, c) in zip(e, stops): el.position = p; el.color = lin(c)
    t.links.new(fac, r.inputs[0]); return r.outputs[0]
def wood(light, mid, dark, along='X', scale=1., rnd=True):
    def f(t, b):
        co = nodes(t, 'ShaderNodeTexCoord'); mp = nodes(t, 'ShaderNodeMapping'); info = nodes(t, 'ShaderNodeObjectInfo')
        mp.inputs['Scale'].default_value = {'X': (.06, 1.5, 1.5), 'Y': (1.5, .06, 1.5), 'Z': (1.5, 1.5, .06)}[along]
        t.links.new(co.outputs['Object'], mp.inputs['Vector'])
        add = nodes(t, 'ShaderNodeVectorMath'); add.operation = 'ADD'
        geo = nodes(t, 'ShaderNodeAttribute'); geo.attribute_name = 'plank'
        sh = nodes(t, 'ShaderNodeVectorMath'); sh.operation = 'SCALE'; sh.inputs[3].default_value = 37.
        t.links.new(geo.outputs['Vector'], sh.inputs[0]); t.links.new(mp.outputs[0], add.inputs[0]); t.links.new(sh.outputs[0], add.inputs[1])
        big = nodes(t, 'ShaderNodeTexNoise', Scale=1.1 * scale, Detail=3., Distortion=1.6); t.links.new(add.outputs[0], big.inputs['Vector'])
        wave = nodes(t, 'ShaderNodeTexNoise', Scale=7. * scale, Detail=6., Roughness=.62, Distortion=.35); t.links.new(add.outputs[0], wave.inputs['Vector'])
        rings = nodes(t, 'ShaderNodeMath'); rings.operation = 'MULTIPLY'; rings.inputs[1].default_value = 17.; t.links.new(big.outputs[0], rings.inputs[0])
        s = nodes(t, 'ShaderNodeMath'); s.operation = 'SINE'; t.links.new(rings.outputs[0], s.inputs[0])
        m1 = nodes(t, 'ShaderNodeMath'); m1.operation = 'MULTIPLY_ADD'; m1.inputs[1].default_value = .05; t.links.new(s.outputs[0], m1.inputs[0]); t.links.new(wave.outputs[0], m1.inputs[2])
        # Pores: short dark hairs along the grain, seen only from near.
        pore = nodes(t, 'ShaderNodeTexNoise', Scale=30. * scale, Detail=3., Roughness=.7); t.links.new(add.outputs[0], pore.inputs['Vector'])
        m2 = nodes(t, 'ShaderNodeMath'); m2.operation = 'MULTIPLY_ADD'; m2.inputs[1].default_value = .34; t.links.new(pore.outputs[0], m2.inputs[0]); t.links.new(m1.outputs[0], m2.inputs[2])
        col = ramp(t, m2.outputs[0], [(.44, dark), (.66, mid), (.9, light)])
        hsv = nodes(t, 'ShaderNodeHueSaturation'); t.links.new(col, hsv.inputs['Color'])
        val = nodes(t, 'ShaderNodeMath'); val.operation = 'MULTIPLY_ADD'; val.inputs[1].default_value = .3; val.inputs[2].default_value = .84
        sep = nodes(t, 'ShaderNodeSeparateXYZ'); t.links.new(geo.outputs['Vector'], sep.inputs[0]); t.links.new(sep.outputs[0], val.inputs[0]); t.links.new(val.outputs[0], hsv.inputs['Value'])
        t.links.new(hsv.outputs[0], b.inputs['Base Color'])
        bp = nodes(t, 'ShaderNodeBump', Strength=.12, Distance=.02); t.links.new(wave.outputs[0], bp.inputs['Height']); t.links.new(bp.outputs[0], b.inputs['Normal'])
    return f
def weave(a, c, scale=9., stripes=None):
    def f(t, b):
        uv = nodes(t, 'ShaderNodeUVMap'); uv.uv_map = 'cloth'
        n1 = nodes(t, 'ShaderNodeTexNoise', Scale=scale * 6, Detail=4.); t.links.new(uv.outputs[0], n1.inputs['Vector'])
        base = ramp(t, n1.outputs[0], [(.3, a), (.72, c)])
        if stripes:
            sep = nodes(t, 'ShaderNodeSeparateXYZ'); t.links.new(uv.outputs[0], sep.inputs[0])
            fr = nodes(t, 'ShaderNodeMath'); fr.operation = 'FRACT'; mu = nodes(t, 'ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = stripes[0]
            t.links.new(sep.outputs[0], mu.inputs[0]); t.links.new(mu.outputs[0], fr.inputs[0])
            r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'; e = r.color_ramp.elements
            for p, v in stripes[1]:
                if p == 0: e[0].color = (v, v, v, 1)
                else: x = e.new(p); x.color = (v, v, v, 1)
            e.remove(e[-1])
            t.links.new(fr.outputs[0], r.inputs[0])
            mx = nodes(t, 'ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[7].default_value = lin(stripes[2]); t.links.new(r.outputs[0], mx.inputs[0]); t.links.new(base, mx.inputs[6]); base = mx.outputs[2]
        t.links.new(base, b.inputs['Base Color'])
        w = nodes(t, 'ShaderNodeTexWave', Scale=scale * 14); t.links.new(uv.outputs[0], w.inputs['Vector'])
        bp = nodes(t, 'ShaderNodeBump', Strength=.25, Distance=.03); t.links.new(n1.outputs[0], bp.inputs['Height']); t.links.new(bp.outputs[0], b.inputs['Normal'])
        b.inputs['Roughness'].default_value = .95
    return f

# ---------- making things ----------
things, shell, near = [], [], []; soft = []
def obj(name, verts, faces, m, where, smooth=False, uv=None, plank=None, chart=None):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); me.materials.append(m)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    if uv:
        l = me.uv_layers.new(name='cloth')
        for lp in me.loops: l.data[lp.index].uv = uv[lp.vertex_index]
    if chart:
        # Its own flat picture: one piece, no seams where the eye would find them.
        l = me.uv_layers.new(name='bake')
        for p in me.polygons:
            for lp, k in zip(p.loop_indices, chart(p.index)): l.data[lp].uv = k
    f = me.attributes.new('own', 'INT', 'FACE'); f.data.foreach_set('value', [1 if chart else 0] * len(me.polygons))
    a = me.attributes.new('plank', 'FLOAT_VECTOR', 'POINT')
    v = plank or (random.random(), random.random(), random.random())
    a.data.foreach_set('vector', list(v) * len(verts))
    if where is not None: where.append(o)
    return o
def bevel(o, w, seg=2):
    if w:
        b = o.modifiers.new('b', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'
        for p in o.data.polygons: p.use_smooth = True
        b.harden_normals = True
    return o
def box(c, s, m, where=things, r=0., w=.08, seg=2, tilt=(0, 0)):
    x, y, z = (v / 2 for v in s)
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    M = Matrix.Translation(c) @ Matrix.Rotation(r, 4, 'Z') @ Matrix.Rotation(tilt[0], 4, 'X') @ Matrix.Rotation(tilt[1], 4, 'Y')
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return bevel(obj('box', [M @ Vector(p) for p in v], f, m, where), w, seg)
def grid(nu, nv, f, m, where=None, scale=1.):
    where = soft if where is None else where
    v, uv = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            v.append(f(i / nu, j / nv)); uv.append((i / nu * scale, j / nv * scale))
    faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
    lu = max(sum((Vector(v[j * (nu + 1) + i + 1]) - Vector(v[j * (nu + 1) + i])).length for i in range(nu)) for j in (0, nv // 2, nv))
    lv = max(sum((Vector(v[(j + 1) * (nu + 1) + i]) - Vector(v[j * (nu + 1) + i])).length for j in range(nv)) for i in (0, nu // 2, nu))
    def chart(k):
        j, i = divmod(k, nu); a, b, c, d = i / nu * lu, (i + 1) / nu * lu, j / nv * lv, (j + 1) / nv * lv
        return ((a, c), (b, c), (b, d), (a, d))
    return obj('grid', v, faces, m, where, True, uv, chart=chart)
def turned(profile, c, m, where=things, n=32, M=None):
    M = M or Matrix.Translation(c)
    v = [M @ Vector((r * math.cos(a * math.tau / n), r * math.sin(a * math.tau / n), z)) for r, z in profile for a in range(n)]
    k = len(profile)
    f = [(i * n + a, i * n + (a + 1) % n, (i + 1) * n + (a + 1) % n, (i + 1) * n + a) for i in range(k - 1) for a in range(n)]
    R = max(r for r, _ in profile) * math.tau; L = [0]
    for a, b in zip(profile, profile[1:]): L.append(L[-1] + math.dist(a, b))
    def chart(i):
        i, a = divmod(i, n); return ((a / n * R, L[i]), ((a + 1) / n * R, L[i]), ((a + 1) / n * R, L[i + 1]), (a / n * R, L[i + 1]))
    return obj('turned', v, f, m, where, True, chart=chart)
def blob(c, r, m, where=None, stretch=(1, 1, 1), rough=.03, turn=(0, 0, 0)):
    M = Matrix.Translation(c) @ Matrix.Rotation(turn[2], 4, 'Z') @ Matrix.Rotation(turn[1], 4, 'Y') @ Matrix.Rotation(turn[0], 4, 'X')
    def f(u, v):
        a, t = u * math.tau, (v - .5) * math.pi
        d = Vector((math.cos(t) * math.cos(a) * stretch[0], math.cos(t) * math.sin(a) * stretch[1], math.sin(t) * stretch[2]))
        k = r * (1 + rough * noise.noise(d * 3 + Vector(c)))
        return M @ (d * k)
    return grid(28, 16, f, m, where)
bump = lambda p: noise.noise(Vector(p))

# ---------- the room: x -34..38, y -46..30, 58 high ----------
X0, X1, Y0, Y1, H = -34., 38., -46., 30., 58.
oak = mat('oak', '#b98a58', .5, wood('#c39c6d', '#a98055', '#7f5c3a'))
y, row = Y0, 0
W = 2.45
while y < Y1:
    x = X0 - random.random() * 14
    while x < X1:
        l = 17 + random.random() * 9
        a, b = max(X0, x), min(X1, x + l)
        if b - a > .3:
            # Boards near the game get a better picture than those under the bed.
            for lo, hi, w in ((a, min(b, -13), shell), (max(a, -13), min(b, 13), None), (max(a, 13), b, shell)):
                if hi - lo < .02: continue
                w2 = (near if -13 <= y + W / 2 <= 13 else shell) if w is None else w
                r = random.Random(int(x * 97 + row * 7919)); pl = (r.random(), r.random(), r.random())
                g = .025
                obj('plank', [(lo + (g if lo == a else 0), y + g, -.0), (hi - (g if hi == b else 0), y + g, 0), (hi - (g if hi == b else 0), y + W - g, 0), (lo + (g if lo == a else 0), y + W - g, 0)], [(0, 1, 2, 3)], oak, w2, plank=pl)
        x += l
    y += W; row += 1
box(((X0 + X1) / 2, (Y0 + Y1) / 2, -.35), (X1 - X0 + 2, Y1 - Y0 + 2, .6), mat('gap', '#2a1a10'), None, w=0)
wall = mat('wall', '#cfd3c0', .9); white = mat('white', '#e9e3d6', .45)
WY0, WY1, WZ0, WZ1 = -5., 23., 13., 37. # the window, in the left wall
def plane(p, m, where=shell): return obj('wall', p, [(0, 1, 2, 3)], m, where)
plane([(X0, Y0, 0), (X0, WY0, 0), (X0, WY0, H), (X0, Y0, H)], wall)
plane([(X0, WY1, 0), (X0, Y1, 0), (X0, Y1, H), (X0, WY1, H)], wall)
plane([(X0, WY0, 0), (X0, WY1, 0), (X0, WY1, WZ0), (X0, WY0, WZ0)], wall)
plane([(X0, WY0, WZ1), (X0, WY1, WZ1), (X0, WY1, H), (X0, WY0, H)], wall)
plane([(X0, Y1, 0), (X1, Y1, 0), (X1, Y1, H), (X0, Y1, H)], wall)
plane([(X1, Y1, 0), (X1, Y0, 0), (X1, Y0, H), (X1, Y1, H)], wall)
plane([(X1, Y0, 0), (X0, Y0, 0), (X0, Y0, H), (X1, Y0, H)], wall)
plane([(X0, Y1, H), (X1, Y1, H), (X1, Y0, H), (X0, Y0, H)], white)
for c, s in (((X0 + .25, 0, 1.6), (.5, 76, 3.2)), ((X1 - .25, 0, 1.6), (.5, 76, 3.2)), ((2, Y1 - .25, 1.6), (72, .5, 3.2)), ((2, Y0 + .25, 1.6), (72, .5, 3.2))):
    box((c[0], c[1] if s[0] > 1 else -8, c[2]), s, white, w=.15)
# window: one wide pane in the middle, so that the board lies in clear sun
ym, zm = (WY0 + WY1) / 2, (WZ0 + WZ1) / 2
T = 1.1
for yy in (WY0 + T / 2, WY1 - T / 2): box((X0 - .6, yy, zm), (2.4, T, WZ1 - WZ0), white, w=.12)
for zz in (WZ0 + T / 2, WZ1 - T / 2): box((X0 - .6, ym, zz), (2.4, WY1 - WY0, T), white, w=.12)
for yy in (WY0 + 6.2, WY1 - 6.2): box((X0 - .7, yy, zm), (.9, .75, WZ1 - WZ0), white, w=.1)
box((X0 - .7, ym, WZ1 - 6.6), (.9, WY1 - WY0, .75), white, w=.1)
box((X0 + 1.1, ym, WZ0 - .1), (4.2, WY1 - WY0 + 3, .7), white, w=.15)
curt = mat('curtain', '#d9c9a4', .95, weave('#d6c49b', '#e6d8b6', 3.))
for a, b in ((WY0 - 6, WY0 + 1.2), (WY1 - 1.2, WY1 + 5.6)):
    grid(90, 20, lambda u, v: (X0 + 1.7 + .75 * math.sin(u * 34 + math.sin(v * 3) * .5) * (.55 + .45 * (1 - v)), a + (b - a) * u, 5.5 + 35.5 * v + .1 * math.sin(u * 60)), curt, things, scale=4)
turned([(0, 0), (.32, 0), (.32, 41), (0, 41)], None, mat('rod', '#8a6a45', .5), M=Matrix.Translation((X0 + 1.7, WY0 - 7, 41.3)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'))

# the bed, along the back and the right
pine = mat('pine', '#c79b66', .5, wood('#dcb685', '#c79b66', '#a27643', 'Z')); pineX = mat('pineX', '#c79b66', .5, wood('#dcb685', '#c79b66', '#a27643', 'X'))
BX0, BX1, BY0, BY1 = 14., 37., -2., 29.
for x in (BX0 + .8, BX1 - .8):
    for yy, h in ((BY0 + .8, 13), (BY1 - .8, 22)): box((x, yy, h / 2), (1.5, 1.5, h), pine, w=.22, seg=3)
box((BX0 + .8, (BY0 + BY1) / 2, 6.2), (.9, BY1 - BY0 - 2, 3.4), mat('pineY', '#c79b66', .5, wood('#dcb685', '#c79b66', '#a27643', 'Y')), w=.15)
box(((BX0 + BX1) / 2, BY0 + .8, 6.2), (BX1 - BX0 - 2, .9, 3.4), pineX, w=.15); box(((BX0 + BX1) / 2, BY0 + .8, 11), (BX1 - BX0 - 2, .8, 2), pineX, w=.15)
box(((BX0 + BX1) / 2, BY1 - .8, 13), (BX1 - BX0 - 2, .9, 14), pineX, w=.15)
box(((BX0 + BX1) / 2, (BY0 + BY1) / 2, 9.8), (BX1 - BX0 - 2.6, BY1 - BY0 - 3, 4.4), mat('sheet', '#ece7da', .95), w=1.1, seg=4)
quilt = mat('quilt', '#7f98a0', .95, weave('#6f8b95', '#87a0a6', 2., (3.5, [(0, 0), (.42, 1), (.5, 0), (.56, 1), (.64, 0)], '#e4dac2')))
def cover(u, v):
    yy = BY0 + 2.2 + v * 19.5
    s = u * 27. - 8.5 # over the near edge at s < 0
    f = .55 * math.sin(yy * 1.05 + .8 * math.sin(yy * .31)) + .3 * math.sin(yy * 2.3 + 1)
    bumpy = .5 * bump((s * .16, yy * .16, 1)) + .16 * bump((s * .6, yy * .6, 4))
    ex, top, R = BX0 - .1, 12.35, .8
    if s > R: return (ex + s, yy + .3 * bump((s * .2, yy * .2, 9)), top + bumpy + (.7 if v > .965 or v < .02 else 0) * .3)
    if s > 0: a = (1 - s / R) * math.pi / 2; return (ex + R - R * math.sin(a), yy, top - R * (1 - math.cos(a)) + bumpy * s / R)
    d = -s / 8.5
    return (ex - .25 - d * (.55 + .75 * f), yy + d * .5 * math.sin(yy * .9), top - R + s * (1 + .06 * math.sin(yy * .5 + 1)) )
o = grid(110, 150, cover, quilt, scale=1.); m_ = o.modifiers.new('s', 'SOLIDIFY'); m_.thickness = .35
pil = mat('pillow', '#efe9dc', .95, weave('#ebe4d5', '#f5f1e8', 2.))
blob((25.5, 23.5, 14.3), 1, pil, stretch=(8.6, 4., 2.3), rough=.1, turn=(.35, 0, .05))

# a shelf on the back wall, with what a child keeps
SX0, SX1 = -28., -4.
for x in (SX0, SX1): box((x, Y1 - 3.4, 12), (.9, 6, 24), pine, w=.12)
box(((SX0 + SX1) / 2, Y1 - .6, 12), (SX1 - SX0, .5, 24), mat('back', '#b98d5a', .6), w=0)
for z in (.9, 8.4, 16, 23.8): box(((SX0 + SX1) / 2, Y1 - 3.4, z), (SX1 - SX0 + (.9 if z > 20 else -.9), 6, .8), pineX, w=.12)
covers = ['#8a4a3c', '#3f5d66', '#c9a45c', '#6d7f5a', '#d8cdb4', '#5b4a63', '#a86a45', '#41505a', '#b9b29a', '#79554a']
x = SX0 + .8
while x < SX1 - 6:
    w = .55 + random.random() * .9; h = 4.4 + random.random() * 1.7
    box((x + w / 2, Y1 - 3.6 - random.random() * .5, 16.4 + h / 2), (w, 4.2, h), mat('c%d' % random.randrange(10), covers[random.randrange(10)], .7), w=.07, tilt=(0, .0 if random.random() < .85 else .09)); x += w + .05
x = SX0 + 9
while x < SX1 - 1.4:
    w = .6 + random.random() * 1.; h = 4 + random.random() * 2
    box((x + w / 2, Y1 - 3.7 - random.random() * .4, 8.8 + h / 2), (w, 4.2, h), mat('c%d' % random.randrange(10), covers[random.randrange(10)], .7), w=.07); x += w + .05
# boxes, a globe, a ball, a drum
for x, c in ((SX0 + 4.6, '#b7a07a'), (SX0 + 12.2, '#8fa39b'), (SX0 + 19.7, '#b7a07a')):
    box((x, Y1 - 3.6, 4.2), (6.6, 5, 5.6), mat('bin' + c, c, .9, weave(c, c, 4.)), w=.35, seg=3); box((x, Y1 - 6.15, 5.2), (1.7, .1, .9), mat('label', '#efe8d8', .8), w=.1)
blob((SX0 + 4.4, Y1 - 3.8, 11.9), 2.5, mat('globe', '#6f94a3', .4, lambda t, b: t.links.new(ramp(t, (lambda n: (t.links.new(nodes(t, 'ShaderNodeTexCoord').outputs['Object'], n.inputs['Vector']), n.outputs[0])[1])(nodes(t, 'ShaderNodeTexNoise', Scale=.55, Detail=5.)), [(.5, '#6f94a3'), (.53, '#b8a873')]), b.inputs['Base Color'])), things, rough=0)
turned([(1.3, 0), (1.3, .25), (.3, .5), (.25, .8)], (SX0 + 4.4, Y1 - 3.8, 8.8), mat('brass', '#a5823f', .4))
# the bear leans against the bed and has seen it all
fur = mat('fur', '#a97a4d', 1., weave('#9b6c41', '#b88b5c', 9.)); snout = mat('snout', '#d9bd92', 1.); dark = mat('dark', '#2b2320', .35)
bx, by = 10.8, 13.6
face = -2.25
def bear(p): c, s = math.cos(face), math.sin(face); return (bx + p[0] * c - p[1] * s, by + p[0] * s + p[1] * c, p[2])
blob(bear((0, 0, 2.7)), 1, fur, stretch=(2.1, 2.3, 2.75), turn=(0, -.12, face)); blob(bear((.15, 0, 6.5)), 1, fur, stretch=(1.85, 2., 1.8), turn=(0, 0, face))
blob(bear((1.0, 0, 2.7)), 1, snout, stretch=(1.35, 1.6, 1.9), turn=(0, -.12, face)); blob(bear((1.7, 0, 6.05)), 1, snout, stretch=(.85, .95, .72), turn=(0, 0, face))
blob(bear((2.5, 0, 6.35)), .27, dark, stretch=(.8, 1.2, .8)); 
for s in (-1, 1):
    blob(bear((.1, 1.5 * s, 8)), .78, fur, stretch=(.6, 1, 1), turn=(0, 0, face)); blob(bear((1.72, .72 * s, 6.85)), .21, dark)
    blob(bear((2.6, 1.55 * s, .95)), 1, fur, stretch=(2.2, .92, .92), turn=(0, 0, face + .22 * s)); blob(bear((4.6, 2. * s, 1.15)), 1, fur, stretch=(.55, .95, 1.15), turn=(0, -.2, face + .22 * s)); blob(bear((5.05, 2.1 * s, 1.15)), 1, snout, stretch=(.25, .66, .8), turn=(0, -.2, face + .22 * s))
    blob(bear((1.1, 2.3 * s, 3.3)), 1, fur, stretch=(1.75, .75, .75), turn=(0, .75, face + .5 * s))
# a round rug, half under the bed
rug = mat('rug', '#c9b48a', 1., weave('#bfa779', '#dccba4', 9., (4., [(0, 0), (.8, 1), (.9, 0)], '#8b5a45')))
def rugf(u, v):
    a, r = v * math.tau, u * 12.2
    rr = r + .1 * math.sin(a * 60) * (u > .985)
    return (-17.5 + rr * math.cos(a), 13.5 + rr * math.sin(a), .02 + (.34 + .07 * math.sin(u * 150) + .05 * bump((r * math.cos(a) * 2, r * math.sin(a) * 2, 0))) * min(1, (1 - u) * 30))
grid(120, 160, rugf, rug)
# slippers, a small desk leg and chair by the front wall, a door with light under it
felt = mat('felt', '#5f7468', .95, weave('#566b60', '#6f8578', 5.))
for x, yy, r in ((17.5, -6.5, .5), (21.5, -7.8, .15)):
    M = Matrix.Translation((x, yy, 0)) @ Matrix.Rotation(r, 4, 'Z')
    blob(M @ Vector((0, 0, .4)), 1, mat('sole', '#d8c7a2', .9), things, stretch=(1.35, 3.1, .42), turn=(0, 0, r)); blob(M @ Vector((0, 1.2, .95)), 1, felt, things, stretch=(1.4, 1.9, 1.05), turn=(0, 0, r))
for x in (-20, 0):
    for yy in (Y0 + 2, Y0 + 14): box((x, yy, 13), (1.3, 1.3, 26), pine, w=.15)
box((-10, Y0 + 8, 26.6), (24, 15, 1.2), pineX, w=.2); box((-10, Y0 + 8, 24.4), (20, 12, 3), pineX, w=.1)
for x in (-14.5, -5.5):
    for yy, h in ((Y0 + 12, 15), (Y0 + 21, 29)): box((x, yy, h / 2), (1., 1., h), white, w=.15)
box((-10, Y0 + 16.5, 15.3), (10.6, 10.2, .9), white, w=.25, seg=3); 
for z in (20, 24, 28): box((-10, Y0 + 21, z), (9, .7, 1.7), white, w=.15)
box((26, Y0 + .5, 25), (19, 1., 50), white, w=.1); 
for z, h in ((13, 18), (36, 20)): box((26, Y0 + 1.1, z), (13, .3, h), white, w=.12)
turned([(0, 0), (.6, 0), (.6, .3), (.25, .4), (.25, 1.6), (.9, 1.9), (1., 2.4), (.6, 2.9), (0, 2.9)], None, mats['brass'], M=Matrix.Translation((18.5, Y0 + 1, 24)) @ Matrix.Rotation(-math.pi / 2, 4, 'X'))
# pictures on the wall
for x, z, w, h, c in ((4, 33, 9, 11, '#e6dcc3'), (-13, 34, 12, 9, '#dfe0d2')):
    box((x, Y1 - .3, z), (w, .5, h), pineX, w=.1); box((x, Y1 - .6, z), (w - 1.4, .1, h - 1.4), mat('paper', c, .9), w=0)
    for i in range(7): box((x + (random.random() - .5) * (w - 4), Y1 - .68, z + (random.random() - .5) * (h - 4)), (.8 + random.random() * 1.6, .04, .8 + random.random() * 1.6), mat('c%d' % i, covers[i], .7), w=0, tilt=(0, random.random()))

# the board and the toy box only throw their shadow: the site draws them itself
from json import load
stand = []
B = 4.45
stand.append(box((0, 0, -.13 + .2), (2 * B, 2 * B, .4), mat('board', '#b9b7a4', .5), None, w=.05))

for o in things + shell + near + soft:
    if o.modifiers:
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
        o.select_set(False)

# ---------- light: a low sun through the window, the evening sky, nothing else ----------
SUN = Vector((-math.cos(math.radians(15)) * math.cos(math.radians(33)), math.sin(math.radians(15)) * math.cos(math.radians(33)), math.sin(math.radians(33))))
s = bpy.data.lights.new('sun', 'SUN'); s.energy = 5.6; s.color = (1, .76, .5); s.angle = math.radians(1.3)
so = bpy.data.objects.new('sun', s); so.rotation_euler = SUN.to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(so)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.62, .78, 1, 1); bg.inputs[1].default_value = 3.4
def area(c, rot, sx, sy, e, col):
    a = bpy.data.lights.new('a', 'AREA'); a.shape = 'RECTANGLE'; a.size = sx; a.size_y = sy; a.energy = e; a.color = col
    o = bpy.data.objects.new('a', a); o.location = c; o.rotation_euler = rot; sc.collection.objects.link(o); return o
# What a hall lamp and a white ceiling would add: without it the far side of every piece is black.
fill = area((4, -6, H - 1), (0, 0, 0), 50, 40, 26000 * .34, (1, .9, .78)); 
print('SUN', [round(v, 4) for v in SUN])

sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 4; sc.cycles.sample_clamp_indirect = 8

if what == 'look':
    sc.cycles.samples = int(10 + 100 * q); sc.cycles.use_denoising = True
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = -.5
    views = ((0, 56, 22, 32), (0, 20, 26, 40), (75, 30, 22, 50), (180, 24, 26, 40), (-70, 24, 26, 40))
    for i in [int(c) for c in sys.argv[-1]]:
        yaw, pitch, dist, fov = views[i]
        a, p = math.radians(yaw), math.radians(pitch); cam.angle = math.radians(fov) * 1.35
        t = Vector((0, 0, 1)); co.location = t + dist * Vector((math.sin(a) * math.cos(p), -math.cos(a) * math.cos(p), math.sin(p)))
        co.rotation_euler = (co.location - t).to_track_quat('Z', 'Y').to_euler()
        sc.render.resolution_x, sc.render.resolution_y = 480, 270; sc.render.filepath = f'{out}/look{i}.png'
        bpy.ops.render.render(write_still=True)
    sys.exit()

# ---------- baking ----------
lib = ctypes.CDLL(sorted(glob.glob(os.path.dirname(bpy.app.binary_path) + '/lib/libOpenImageDenoise.so*'))[0])
P, S = ctypes.c_void_p, ctypes.c_size_t
for n, r, a in (('oidnNewDevice', P, [ctypes.c_int]), ('oidnCommitDevice', None, [P]), ('oidnNewFilter', P, [P, ctypes.c_char_p]), ('oidnSetSharedFilterImage', None, [P, ctypes.c_char_p, P, ctypes.c_int, S, S, S, S, S]),
                ('oidnSetFilterBool', None, [P, ctypes.c_char_p, ctypes.c_bool]), ('oidnCommitFilter', None, [P]), ('oidnExecuteFilter', None, [P]), ('oidnGetDeviceError', ctypes.c_int, [P, ctypes.POINTER(ctypes.c_char_p)])):
    f = getattr(lib, n); f.restype = r; f.argtypes = a
def clean(a, extra=None):
    d = lib.oidnNewDevice(0); lib.oidnCommitDevice(d); f = lib.oidnNewFilter(d, b'RT')
    h, w, _ = a.shape; a = np.ascontiguousarray(a, np.float32); o = np.empty_like(a); keep = [a, o]
    for n, i in [(b'color', a), (b'output', o)] + ([(b'albedo', np.ascontiguousarray(extra, np.float32))] if extra is not None else []):
        keep.append(i); lib.oidnSetSharedFilterImage(f, n, i.ctypes.data_as(P), 3, w, h, 0, 0, 0)
    lib.oidnSetFilterBool(f, b'hdr', True); lib.oidnCommitFilter(f); lib.oidnExecuteFilter(f)
    e = ctypes.c_char_p()
    if lib.oidnGetDeviceError(d, ctypes.byref(e)): print('OIDN', e.value)
    return o
def join(l, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in l: o.select_set(True)
    bpy.context.view_layer.objects.active = l[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = name
    return o
def unwrap(o, size, top=False):
    me = o.data; l = me.uv_layers.get('bake') or me.uv_layers.new(name='bake'); me.uv_layers.active = l; l.active_render = True
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    if top:
        for lp in me.loops: v = me.vertices[lp.vertex_index].co; l.data[lp.index].uv = ((v.x + 13) / 26, (v.y + 14.4) / 28.8)
        return
    own = np.empty(len(me.polygons), np.int32); me.attributes['own'].data.foreach_get('value', own)
    me.polygons.foreach_set('select', own == 0)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    if (own == 0).any(): bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=5 / size, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
def bake(o, size, samples, kind, passes):
    img = bpy.data.images.new('b', size, size, float_buffer=True, alpha=False)
    for m in {s.material for s in o.material_slots}:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    sc.cycles.samples = samples; t = time.time()
    bpy.ops.object.bake(type=kind, pass_filter=passes, margin=6, use_clear=True)
    a = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(a); a = a.reshape(size, size, 4)[:, :, :3].copy()
    print('BAKED', o.name, kind, size, round(time.time() - t), 's', 'max', a.max(), 'mean', a.mean(), flush=True)
    bpy.data.images.remove(img)
    return a
def save(name, a): a.astype(np.float16).tofile(f'{out}/{name}.f16'); print('SAVED', name, a.shape)

N = int(12 + 100 * q)
parts = [(join(near, 'near'), 2048, True), (join(soft, 'soft'), 2048, False), (join(things, 'things'), 2048, False), (join(shell, 'shell'), 2048, False)]
only = sys.argv[-1].split(',') if '-only' in sys.argv else [p[0].name for p in parts]
for o, size, top in parts:
    if o.name not in only: continue
    unwrap(o, 1024 if o.name == 'shell' else size, top)
    if what == 'color' and not os.path.exists(f'{out}/{o.name}-light.f16'): continue
    albedo = bake(o, size, 4, 'DIFFUSE', {'COLOR'})
    # Light and colour apart: the denoiser smooths the light and never touches the grain of the wood.
    if what == 'color': light = np.fromfile(f'{out}/{o.name}-light.f16', np.float16).astype(np.float32).reshape(1024, 1024, 3)
    else: light = clean(bake(o, 1024, N, 'DIFFUSE', {'DIRECT', 'INDIRECT'}))
    save(o.name + '-light', light)
    if size > 1024:
        # Halfway between the light's own points, as smooth as the eye needs.
        i = np.clip((np.arange(size) + .5) * 1024 / size - .5, 0, 1023); a = np.floor(i).astype(int); b = np.minimum(a + 1, 1023); f = (i - a)[:, None]
        light = light[a] * (1 - f)[:, :, None] + light[b] * f[:, :, None]; light = light[:, a] * (1 - f)[None] + light[:, b] * f[None]
    save(o.name, albedo * light)
    if top and what != 'color':
        # How much of the light is sun: what the shadow of a piece may take away.
        so.hide_render = True; low = clean(bake(o, 1024, N, 'DIFFUSE', {'DIRECT', 'INDIRECT'})); so.hide_render = False
        save('near-shade', low)
    me = o.data; me.calc_loop_triangles()
    uv = me.uv_layers['bake'].data
    pos, uvs, idx, seen = [], [], [], {}
    for t in me.loop_triangles:
        for l in t.loops:
            v = me.vertices[me.loops[l].vertex_index].co; u = uv[l].uv
            k = (round(v.x, 3), round(v.y, 3), round(v.z, 3), round(u.x, 4), round(u.y, 4))
            if k not in seen: seen[k] = len(pos); pos.append((v.x, v.z, -v.y)); uvs.append((u.x, u.y))
            idx.append(seen[k])
    np.array(pos, np.float32).tofile(f'{out}/{o.name}.pos'); np.array(uvs, np.float32).tofile(f'{out}/{o.name}.uv'); np.array(idx, np.uint32).tofile(f'{out}/{o.name}.idx')
    print('MESH', o.name, len(pos), len(idx) // 3, flush=True)

# what the plastic mirrors: the whole room, seen from the middle of the board, without the sun itself
if '-only' in sys.argv and 'around' not in only: sys.exit()
for o in stand: o.hide_render = True
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'
co.location = (0, 0, 2); co.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
sc.render.resolution_x, sc.render.resolution_y = 256, 128; sc.cycles.samples = 200; sc.cycles.use_denoising = True
sc.render.image_settings.file_format = 'HDR'; sc.render.filepath = f'{out}/around.hdr'
bpy.ops.render.render(write_still=True)
print('DONE')
