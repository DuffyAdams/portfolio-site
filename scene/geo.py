"""Small mesh builder: collects polygons with colour, facade style and window UVs, then packs a lightmap."""
import math
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

# Facade styles, read by the shader in src/lib/scene/glsl.ts. GLOW faces light up at night.
FLAT, GLASS, PUNCH, RIBBON, CONDO, HOUSE, GLOW = range(7)
# Surfaces with their own texture in the shader. Any plain face in one of these colours gets it automatically.
LAWN, SAND, ROAD, WOOD, TILE, PAVE = range(7, 13)
# FLOOD is lit from below after dark, SIGN is glossy enamel that glows a little.
FLOOD, SIGN = 13, 14
SURFACE = {'#7d9150': LAWN, '#ecd6ac': SAND, '#cbb08a': SAND, '#5a5a60': ROAD, '#66666b': ROAD, '#c9bfae': PAVE, '#d9cdb8': PAVE, '#e6dac5': PAVE, '#d8c9b0': PAVE, '#dccbb0': PAVE, '#c9bda6': PAVE}
SURFACE |= dict.fromkeys(['#c79a68', '#bd8f5e', '#cfa575', '#b98a5b', '#b08a62', '#a67f58', '#b9936a', '#b59d80', '#c8b496', '#a87c50', '#9a7350'], WOOD)
SURFACE |= dict.fromkeys(['#b9c0c2', '#5e8f7e', '#4f7f70', '#7fd0a8', '#fbf7ed'], FLOOD)
SURFACE |= dict.fromkeys(['#b5654a', '#a85a42', '#c1765a', '#7d6a60', '#8b7f74', '#b4473a', '#b9573d'], TILE)


def hexc(h):
    """sRGB hex to linear rgb."""
    h = h.lstrip('#')
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return tuple(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4))


class Geo:
    def __init__(self, name):
        self.name = name
        self.faces = []  # (pts Nx3, colour, style, uv Nx2)
        self.m = Matrix.Identity(4)

    def poly(self, pts, col, style=FLAT, uv=None):
        p = np.array([tuple(self.m @ Vector(q)) for q in pts], dtype=float)
        if style == FLAT and isinstance(col, str): style = SURFACE.get(col, FLAT)
        self.faces.append((p, col if not isinstance(col, str) else hexc(col), style,
                           np.array(uv if uv is not None else [(0, 0)] * len(pts), dtype=float)))

    def wall(self, a, b, z0, z1, col, style=FLAT, bay=.4, floor=.36, a2=None, b2=None):
        a2, b2 = a2 or a, b2 or b
        nu = max(1, round(math.dist(a, b) / bay)); nv = max(1, round((z1 - z0) / floor))
        self.poly([(*a, z0), (*b, z0), (*b2, z1), (*a2, z1)], col, style, [(0, 0), (nu, 0), (nu, nv), (0, nv)])

    def prism(self, fp, z0, z1, col, style=FLAT, top=None, bay=.4, floor=.36, taper=1, cap=True, base=False):
        """Extrude a counter-clockwise footprint."""
        fp = list(fp)
        if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(fp, fp[1:] + fp[:1])) < 0: fp.reverse()
        cx = sum(p[0] for p in fp) / len(fp); cy = sum(p[1] for p in fp) / len(fp)
        up = [(cx + (x - cx) * taper, cy + (y - cy) * taper) for x, y in fp]
        for i in range(len(fp)):
            j = (i + 1) % len(fp)
            self.wall(fp[i], fp[j], z0, z1, col, style, bay, floor, up[i], up[j])
        if cap:
            self.poly([(*p, z1) for p in up], top or col)
        if base:  # underside, for anything you can look up at
            self.poly([(*p, z0) for p in reversed(fp)], col)
        return up

    def box(self, x, y, w, d, z0, z1, col, style=FLAT, rot=0, **k):
        return self.prism(rect(x, y, w, d, rot), z0, z1, col, style, **k)

    def cyl(self, x, y, r, z0, z1, col, style=FLAT, n=16, taper=1, ry=None, rot=0, **k):
        return self.prism(ring(x, y, r, ry or r, n, rot), z0, z1, col, style, taper=taper, **k)

    def cone(self, fp, z0, z1, col, apex=None):
        cx = sum(p[0] for p in fp) / len(fp); cy = sum(p[1] for p in fp) / len(fp)
        ax, ay = apex or (cx, cy)
        for i in range(len(fp)):
            a, b = fp[i], fp[(i + 1) % len(fp)]
            self.poly([(*a, z0), (*b, z0), (ax, ay, z1)], col)

    def gable(self, x, y, w, d, z0, h, col, rot=0, over=.05, wall=None):
        """Ridge along local x."""
        def p(u, v, z):
            c, s = math.cos(rot), math.sin(rot)
            return (x + u * c - v * s, y + u * s + v * c, z)
        W, D = w / 2 + over, d / 2 + over
        self.poly([p(-W, -D, z0), p(W, -D, z0), p(W, 0, z0 + h), p(-W, 0, z0 + h)], col)
        self.poly([p(W, D, z0), p(-W, D, z0), p(-W, 0, z0 + h), p(W, 0, z0 + h)], col)
        for s in (-1, 1):
            t = [p(s * w / 2, -D * s, z0), p(s * w / 2, D * s, z0), p(s * w / 2, 0, z0 + h)]
            self.poly(t, wall or col)

    def pack(self, size, pad=3):
        """One chart per polygon, packed on shelves at the highest density that fits."""
        charts = []
        for p, *_ in self.faces:
            n = normal(p)
            e = p[1] - p[0]
            if np.linalg.norm(e) < 1e-9: e = p[2] - p[1]
            e = e / np.linalg.norm(e); f = np.cross(n, e)
            q = np.stack([(p - p[0]) @ e, (p - p[0]) @ f], 1); q -= q.min(0)
            if q[:, 1].max() > q[:, 0].max(): q = q[:, ::-1]
            charts.append(q)
        dims = np.array([q.max(0) for q in charts])
        order = np.argsort(-dims[:, 1], kind='stable')

        def place(den):
            wh = np.ceil(dims * den).astype(int) + 1 + pad
            x = y = shelf = 0; pos = np.zeros((len(charts), 2), int)
            for i in order:
                w, h = wh[i]
                if w > size: return None
                if x + w > size: x = 0; y += shelf; shelf = 0
                if y + h > size: return None
                pos[i] = x, y; x += w; shelf = max(shelf, h)
            return pos
        lo, hi = .01, 4000.
        for _ in range(26):
            mid = math.sqrt(lo * hi)
            if place(mid) is not None: lo = mid
            else: hi = mid
        pos = place(lo)
        print(f'PACK {self.name}: {len(charts)} faces, {lo:.1f} texels/unit at {size}')
        return [(q * lo + pos[i] + .5 + pad / 2) / size for i, q in enumerate(charts)]


def normal(p):
    n = np.zeros(3)
    for i in range(len(p)):
        n += np.cross(p[i], p[(i + 1) % len(p)])
    return n / (np.linalg.norm(n) or 1)


def triangles(p):
    if len(p) == 3: return [(0, 1, 2)]
    if len(p) == 4: return [(0, 1, 2), (0, 2, 3)]
    n = normal(p); out = []
    for t in tessellate_polygon([[Vector(q) for q in p]]):
        a, b, c = t
        if np.dot(np.cross(p[b] - p[a], p[c] - p[a]), n) < 0: a, b, c = a, c, b
        out.append((a, b, c))
    return out


def squeeze(a):
    """Store each column as steps from the row before, low bytes first then high bytes, which gzip packs far tighter. load.ts undoes it."""
    d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), a.dtype)).T.ravel()
    return d.astype('<i2').view('u1').reshape(-1, 2).T.tobytes() if a.dtype.itemsize > 1 else d.tobytes()


def rect(x, y, w, d, rot=0):
    c, s = math.cos(rot), math.sin(rot)
    return [(x + u * c - v * s, y + u * s + v * c) for u, v in
            ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))]


def ring(x, y, rx, ry, n, rot=0):
    return [(x + rx * math.cos(rot + 2 * math.pi * i / n), y + ry * math.sin(rot + 2 * math.pi * i / n)) for i in range(n)]


def chamfer(x, y, w, d, c):
    a, b = w / 2, d / 2
    return [(x + u, y + v) for u, v in ((-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c))]


def rounded(x, y, w, d, r, n=6):
    out = []
    for cx, cy, a0 in ((w / 2 - r, -d / 2 + r, -90), (w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            out.append((x + cx + r * math.cos(a), y + cy + r * math.sin(a)))
    return out
