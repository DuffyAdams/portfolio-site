"""Build, light and bake the miniature city.

blender -b -P scene/build.py -- preview x y z tx ty tz lens out.png   quick look (red = flipped face)
blender -b -P scene/build.py -- bake [samples]                         full bake into static/scene
NIGHT=1 previews the scene after dark. The bake always writes both: one set of maps lit by the sun, one by the lamps.
"""
import gzip, json, math, os, struct, sys, time
import bpy
import numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import city, stops
from geo import GLOW, normal, squeeze, triangles

args = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.join(HERE, '..', 'static', 'scene'); LIGHT = os.path.join(HERE, 'light'); TMP = os.environ.get('SCENE_TMP', '/tmp')
SUN = np.array([-.80, -.44, .235]); SUN /= np.linalg.norm(SUN)
RANGE, NIGHT_RANGE = 5.0, 3.0  # brightest baked values


def sky(d):
    """Matches sky() in src/lib/scene/glsl.ts (z up here)."""
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))[..., None]
    h = np.maximum(d[..., 2], 0); flat = d[..., :2] / (np.linalg.norm(d[..., :2], axis=-1, keepdims=True) + 1e-6)
    a = (.5 + .5 * flat @ (SUN[:2] / np.linalg.norm(SUN[:2])))[..., None] ** 2
    c = np.array((.80, .50, .47)) * (1 - a) + np.array((1.25, .56, .22)) * a
    m = np.array((.50, .44, .62)) * (1 - a) + np.array((.86, .50, .40)) * a
    t = ss(0, .2, h); c = c * (1 - t) + m * t
    t = ss(.08, .8, h); c = c * (1 - t) + np.array((.17, .28, .55)) * t
    g = np.maximum(d @ SUN, 0)[..., None]
    return c + np.array((.62, .27, .06)) * g ** 14 * .8


def dusk(d):
    """Matches dusk() in src/lib/scene/glsl.ts."""
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))[..., None]
    h = np.maximum(d[..., 2], 0); flat = d[..., :2] / (np.linalg.norm(d[..., :2], axis=-1, keepdims=True) + 1e-6)
    a = (.5 + .5 * flat @ (SUN[:2] / np.linalg.norm(SUN[:2])))[..., None] ** 3
    c = np.array((.15, .14, .31)) * (1 - a) + np.array((.95, .36, .20)) * a
    m = np.array((.065, .075, .22)) * (1 - a) + np.array((.30, .15, .27)) * a
    t = ss(0, .2, h); c = c * (1 - t) + m * t
    t = ss(.08, .75, h); return c * (1 - t) + np.array((.012, .022, .075)) * t


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'CUDA'; pr.get_devices()
for d in pr.devices: d.use = d.type != 'CPU'
sc.cycles.device = 'GPU'; sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 4
sc.view_settings.view_transform = 'Standard'

# light
H, W = 256, 512
v, u = np.mgrid[0:H, 0:W]; el = ((v + .5) / H - .5) * math.pi
# Blender's equirect mapping: u = .5 - phi / 2pi
phi = (.5 - (u + .5) / W) * 2 * math.pi
dirs = np.stack([np.cos(el) * np.cos(phi), np.cos(el) * np.sin(phi), np.sin(el)], -1)
env = sky(dirs); env[el < 0] = (.20, .19, .24)
env_night = dusk(dirs); env_night[el < 0] = (.03, .035, .06)
img = bpy.data.images.new('env', W, H, float_buffer=True); img.colorspace_settings.name = 'Linear Rec.709'
img.pixels.foreach_set(np.concatenate([env, np.ones((H, W, 1))], -1).astype(np.float32).ravel())
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; nt = wd.node_tree
tx = nt.nodes.new('ShaderNodeTexEnvironment'); tx.image = img; nt.links.new(tx.outputs[0], nt.nodes['Background'].inputs[0])
nt.nodes['Background'].inputs[1].default_value = .85
sl = bpy.data.lights.new('sun', 'SUN'); sl.energy = 11.5; sl.color = (1, .60, .30); sl.angle = math.radians(1.6)
so = bpy.data.objects.new('sun', sl); so.rotation_euler = Vector(-SUN).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(so)

# materials
def material(name, flip_check=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; n.nodes.clear()
    o = n.nodes.new('ShaderNodeOutputMaterial'); d = n.nodes.new('ShaderNodeBsdfDiffuse'); c = n.nodes.new('ShaderNodeVertexColor'); c.layer_name = 'Col'
    n.links.new(c.outputs[0], d.inputs[0])
    if flip_check:
        e = n.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 0, 0, 1); mx = n.nodes.new('ShaderNodeMixShader'); g = n.nodes.new('ShaderNodeNewGeometry')
        n.links.new(g.outputs['Backfacing'], mx.inputs[0]); n.links.new(d.outputs[0], mx.inputs[1]); n.links.new(e.outputs[0], mx.inputs[2]); n.links.new(mx.outputs[0], o.inputs[0])
    else: n.links.new(d.outputs[0], o.inputs[0])
    return m


def mesh(g, mat, uvs=None):
    vs, fs, cs, n = [], [], [], 0
    for p, c, st, _ in g.faces:
        c = np.array(c) * (.62 if 0 < st < GLOW else 1)  # windows darken the bounce light
        vs.extend(map(tuple, p)); fs.append(range(n, n + len(p))); cs.extend([(*c, 1)] * len(p)); n += len(p)
    me = bpy.data.meshes.new(g.name); me.from_pydata(vs, [], fs)
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.array(cs, np.float32).ravel())
    if uvs is not None:
        l = me.uv_layers.new(name='Light'); l.data.foreach_set('uv', np.concatenate(uvs).astype(np.float32).ravel())
    me.materials.append(mat); ob = bpy.data.objects.new(g.name, me); sc.collection.objects.link(ob); return ob


mat = material('base', args[0] == 'preview')
chunks = {'city': (city.downtown(), 4096), 'fore': (city.coronado(), 4096)}
lap, screen = city.laptop(); chunks['laptop'] = (lap, 2048)
br, path = city.bridge(); chunks['bridge'] = (br, 2048)
beach, campus, phone, stands, wires, glass = stops.build(); chunks['beach'] = (beach, 3072); chunks['campus'] = (campus, 3072)
props = {'palm': city.palm(), 'tree': city.tree(), 'palm0': city.palm(0), 'palm2': city.palm(2), 'tree0': city.tree(0), 'tree2': city.tree(2), 'boat': city.boat(), 'sail': city.sail(), 'person': city.person(), 'car': city.car(), 'car0': city.car0(), 'ferry': city.ferry(), 'plane': city.plane()}
objs = {k: mesh(g, mat, g.pack(s)) for k, (g, s) in chunks.items()}

meshes = {}
def place(kind, items, conv):
    if kind not in meshes:
        o = mesh(props[kind], mat); o.location.z = -500; o.hide_render = True; meshes[kind] = o.data
    for it in items:
        x, y, z, rz, s = conv(it); o = bpy.data.objects.new(kind, meshes[kind]); o.location = (x, y, z); o.rotation_euler.z = rz; o.scale = (s, s, s); sc.collection.objects.link(o)
place('palm', city.palms, lambda p: (p[0], p[1], p[2], p[0] * 7 % 6.28, p[3]))
place('tree', city.trees, lambda p: (p[0], p[1], p[2], p[0] * 7 % 6.28, p[3]))
place('boat', city.boats, lambda p: (p[0], p[1], p[2], p[3], p[4]))
place('car', city.cars, lambda p: (p[0], p[1], p[2], p[3], 1))
place('person', city.people, lambda p: (p[0], p[1], p[2], p[3], 1.15))
wm = bpy.data.meshes.new('water'); wm.from_pydata([(-600, -600, -.12), (600, -600, -.12), (600, 600, -.12), (-600, 600, -.12)], [], [(0, 1, 2, 3)])
wmat = bpy.data.materials.new('water'); wmat.use_nodes = True; wmat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.03, .06, .09, 1); wmat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .2
wm.materials.append(wmat); wo = bpy.data.objects.new('water', wm); sc.collection.objects.link(wo)
# ---- lamps: watts, colour and radius of the real light behind each kind (None is only a glow in the browser)
WARM = (1, .62, .30)
KINDS = {0: (22, WARM, .06), 1: None, 2: (20, (1, .84, .64), .06), 3: (150, (1, .85, .62), .5), 4: None, 5: (30, (1, .66, .36), .12), 6: (60, (1, .82, .6), .3), 7: (9, WARM, .05), 8: (9, (1, .86, .68), .05), 9: (130, (1, .95, .86), .4), 10: None, 11: None, 12: (14, (1, .7, .42), .08), 13: (22, WARM, .06), 14: None, 15: None}
lights = []
for k, spec in KINDS.items():
    if not spec: continue
    ld = bpy.data.lights.new(f'lamp{k}', 'POINT'); ld.energy, ld.color, ld.shadow_soft_size = spec[0], spec[1], spec[2]
    for x, y, z, kind in city.lamps:
        if kind == k: o = bpy.data.objects.new('light', ld); o.location = (x, y, z); sc.collection.objects.link(o); lights.append(o)


def set_night(on):
    img.pixels.foreach_set(np.concatenate([env_night if on else env, np.ones((H, W, 1))], -1).astype(np.float32).ravel()); img.update()
    so.hide_render = on
    for o in lights: o.hide_render = not on


set_night(bool(os.environ.get('NIGHT')))
bpy.context.view_layer.update()
print('LAMPS', len(city.lamps), 'real', len(lights))
print('COUNTS', {k: len(g.faces) for k, (g, _) in chunks.items()}, 'palms', len(city.palms), 'trees', len(city.trees))

if args[0] == 'preview':
    f = list(map(float, args[1:8])); cam = bpy.data.cameras.new('c'); cam.lens = f[6]; cam.clip_end = 3000; co = bpy.data.objects.new('c', cam); co.location = f[:3]
    co.rotation_euler = (Vector(f[3:6]) - Vector(f[:3])).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(co); sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720; sc.cycles.samples = 48; sc.cycles.use_denoising = True
    sc.render.filepath = args[8]; bpy.ops.render.render(write_still=True); sys.exit()

# ---- bake
os.makedirs(OUT, exist_ok=True); os.makedirs(LIGHT, exist_ok=True)
sc.cycles.samples = int(args[1]) if len(args) > 1 else 384
sc.render.bake.use_pass_direct = sc.render.bake.use_pass_indirect = True; sc.render.bake.use_pass_color = False; sc.render.bake.margin = 6
only = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else None
for k, night in [(k, n) for n in (False, True) for k in objs]:
    if only and k + ('-n' if night else '') not in only: continue
    # Lamplight is soft, so the night maps are baked at half the size.
    ob = objs[k]; t = time.time(); size = chunks[k][1] // (2 if night else 1); set_night(night); sc.render.bake.margin = 3 if night else 6
    if night: k += '-n'
    im = bpy.data.images.new('bake_' + k, size, size, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'
    nd = mat.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = im; mat.node_tree.nodes.active = nd
    for o in sc.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='DIFFUSE'); mat.node_tree.nodes.remove(nd)
    im.filepath_raw = f'{TMP}/bake_{k}.exr'; im.file_format = 'OPEN_EXR'; im.save(); print('BAKED', k, round(time.time() - t), 's')
    # denoise through the compositor
    sc.use_nodes = True; ct = sc.node_tree; ct.nodes.clear()
    i = ct.nodes.new('CompositorNodeImage'); i.image = im; dn = ct.nodes.new('CompositorNodeDenoise'); fo = ct.nodes.new('CompositorNodeOutputFile')
    fo.base_path = TMP; fo.file_slots[0].path = f'dn_{k}_'; fo.format.file_format = 'OPEN_EXR'; fo.format.color_depth = '32'
    ct.links.new(i.outputs[0], dn.inputs[0]); ct.links.new(dn.outputs[0], fo.inputs[0])
    if not sc.camera:
        c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; c.location = (0, 0, 900)
    sm, rx, ry = sc.cycles.samples, sc.render.resolution_x, sc.render.resolution_y
    sc.cycles.samples = 1; sc.render.resolution_x = sc.render.resolution_y = size; bpy.ops.render.render(); sc.cycles.samples, sc.render.resolution_x, sc.render.resolution_y = sm, rx, ry
    sc.use_nodes = False
    r = bpy.data.images.load(f'{TMP}/dn_{k}_0001.exr'); px = np.empty(size * size * 4, np.float32); r.pixels.foreach_get(px); px = px.reshape(size, size, 4)[..., :3]
    print('RANGE', k, r.size[:], np.percentile(px, [1, 50, 99, 99.9]))
    enc = np.sqrt(np.clip(px / (NIGHT_RANGE if night else RANGE), 0, 1))
    for s, suffix in ((size, ''),) if night else ((size, ''), (size // 2, '-m')):
        e = enc if s == size else (enc[::2, ::2] + enc[1::2, ::2] + enc[::2, 1::2] + enc[1::2, 1::2]) / 4
        o = bpy.data.images.new('o', s, s); o.colorspace_settings.name = 'Non-Color'
        o.pixels.foreach_set(np.concatenate([e, np.ones((s, s, 1))], -1).astype(np.float32).ravel())
        # scripts/encode-light.py turns these into the files the site loads
        o.filepath_raw = f'{LIGHT}/{k}{suffix}.webp'; o.file_format = 'WEBP'; o.save(quality=86); bpy.data.images.remove(o)

# ---- geometry, y up for three.js: (x, y, z) -> (x, z, -y)
def yup(p): return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)

def write(g, uvs, f):
    pos, nor, col, u0, u1, idx, n = [], [], [], [], [], [], 0
    for i, (p, c, st, w) in enumerate(g.faces):
        pos.append(p); nor.append(np.repeat(normal(p)[None], len(p), 0)); s = np.array(c); s = np.where(s <= .0031308, s * 12.92, 1.055 * np.maximum(s, 1e-9) ** (1 / 2.4) - .055)
        col.append(np.repeat(np.array([[*s, st / 15]]), len(p), 0)); u0.append(w); u1.append(uvs[i] if uvs else np.zeros((len(p), 2)))
        idx.extend(n + k for t in triangles(p) for k in t); n += len(p)
    pos = yup(np.concatenate(pos)); lo, hi = pos.min(0), pos.max(0); ext = np.maximum(hi - lo, 1e-6)
    parts = dict(position=np.round((pos - lo) / ext * 65535).astype('<u2'), normal=np.round(np.pad(yup(np.concatenate(nor)), ((0, 0), (0, 1))) * 127).astype('i1'),
                 color=np.round(np.clip(np.concatenate(col), 0, 1) * 255).astype('u1'), uv=np.round(np.concatenate(u0) * 1).astype('<u2'), uv1=np.round(np.clip(np.concatenate(u1), 0, 1) * 65535).astype('<u2'), index=np.array(idx, '<u4')[:, None])
    info = {'count': n, 'lo': [round(float(q), 5) for q in lo], 'size': [round(float(q), 5) for q in ext], 'attrs': {}}
    for k, a in parts.items():
        b = squeeze(a); b += b'\0' * (-len(b) % 4); info['attrs'][k] = [f.tell(), int(a.size)]; f.write(b)
    return info

import io
buf, rest = io.BytesIO(), io.BytesIO(); meta, more = {'chunks': {}, 'props': {}}, {'chunks': {}}
# The beach and campus load after the opening, so they go in their own file.
for k, (g, s) in chunks.items(): m, b = (more, rest) if k in ('beach', 'campus') else (meta, buf); m['chunks'][k] = write(g, [np.array(q) for q in g.pack(s)], b)
for k, g in props.items(): meta['props'][k] = write(g, None, buf)

# how much sun each prop receives, so trees in shade look shaded
dg = bpy.context.evaluated_depsgraph_get(); hide = [o for o in sc.objects if o.name.split('.')[0] in props]
for o in hide: o.hide_viewport = True
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
def sun_at(x, y, z):
    n = 0
    for dx, dz in ((0, 0), (.12, .1), (-.12, -.1)): n += not sc.ray_cast(dg, Vector((x + dx, y, z + dz)), Vector(SUN))[0]
    return round(n / 3, 2)
r = lambda v: [round(float(q), 3) for q in v]
near = np.array([(x, y, z, KINDS[k][0] / 22) for x, y, z, k in city.lamps if KINDS[k]])
def lamp_at(x, y, z): return round(float(min(2.5, (near[:, 3] / (((near[:, :3] - (x, y, z)) ** 2).sum(1) + .35)).sum() * .5)), 2)
meta['palms'] = [r((p[0], p[2], -p[1], p[3])) + [sun_at(p[0], p[1], p[2] + p[3]), 0, lamp_at(p[0], p[1], p[2] + p[3])] for p in city.palms]
meta['trees'] = [r((p[0], p[2], -p[1], p[3])) + [sun_at(p[0], p[1], p[2] + p[3] * .5), 0, lamp_at(p[0], p[1], p[2] + p[3] * .5)] for p in city.trees]
meta['boats'] = [r((p[0], p[2], -p[1], p[4])) + [sun_at(p[0], p[1], .5), round(p[3], 3), lamp_at(p[0], p[1], .3)] for p in city.boats]
meta['people'] = [r((p[0], p[2], -p[1], 1.15)) + [sun_at(p[0], p[1], p[2] + .15), round(p[3], 3), lamp_at(p[0], p[1], p[2] + .15)] for p in city.people]
meta['cars'] = [r((p[0], p[2], -p[1], 1)) + [sun_at(p[0], p[1], .25), round(p[3], 3), lamp_at(p[0], p[1], .2)] for p in city.cars]
meta['walks'] = [{'path': [r((p[0], p[2], -p[1])) for p in w], 'count': n} for w, n in city.walks]
meta['glass'] = [[r((p[0], p[2], -p[1])) for p in q] for q in glass]
meta['surf'] = [[r((x, -y)) for x, y in line] for line in city.surf]
meta['bridge'] = [r((x, z, -y)) + r((nx, -ny)) for x, y, z, nx, ny in path]
meta['screen'] = [r((x, z, -y)) for x, y, z in screen]
flat = lambda p: r((p[0], p[2], -p[1]))
meta['phone'] = [flat(p) for p in phone]; meta['stands'] = {k: flat(p) for k, p in stands.items()}; meta['wires'] = [[flat(p) for p in w] for w in wires]
meta['lamps'] = [flat(p) + [p[3]] for p in city.lamps if p[3] not in (3, 5, 6, 12, 13)]
meta['lcd'] = [flat(p) for p in stops.lcd]
meta['nightRange'] = NIGHT_RANGE
meta['sun'] = r((SUN[0], SUN[2], -SUN[1])); meta['range'] = RANGE
for name, m, b in (('city', meta, buf), ('stops', more, rest)):
    j = json.dumps(m, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(f'{OUT}/{name}.bin', 'wb').write(gzip.compress(struct.pack('<I', len(j)) + j + b.getvalue(), 9))
print('DONE', {f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in os.listdir(OUT)})
