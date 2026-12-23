"""The later stops: the FLEX beach gym, the DialDev phone booth, SDSU, Chula Vista and the pier."""
import math, random
from mathutils import Matrix, Vector
from geo import *
import city
from city import cars, palms, trees, people, lamps, house, walks, ASPHALT, WALK, GRASS

Q = random.Random(2026)
E = random.Random(31)  # later extras draw from their own numbers, so nothing already placed moves
lcd = []  # corners of the payphone's display
at = lambda x, y, z=0, rot=0: Matrix.Translation((x, y, z)) @ Matrix.Rotation(rot, 4, 'Z')
UPRIGHT = Matrix.Rotation(math.radians(90), 4, 'X')  # draws in x/z, extrudes toward the viewer at -y


def lamp(m, x, y, z, kind=0):
    """kind 0 street light, 1 decorative bulb (no real light), 2 cool white, 3 strong, 4 red beacon"""
    p = m @ Vector((x, y, z)); lamps.append((p.x, p.y, p.z, kind))


# ---- block lettering
def glyph(ch, W, H, t):
    r = lambda a, b, c, d: [(a, b), (c, b), (c, d), (a, d)]
    c, m = t * .8, (H - t) / 2
    left = [(c, 0), (t, 0), (t, H), (c, H), (0, H - c), (0, c)]
    right = [(W - x, y) for x, y in left][::-1]
    top, bot, mid = r(t, H - t, W - t, H), r(t, 0, W - t, t), r(t, m, W - t, m + t)
    s = 1.25 * t; yb = H * (W / 2 - s) / (W - s)
    return {
        'F': [r(0, 0, t, H), r(t, H - t, W, H), r(t, m, W * .85, m + t)],
        'L': [r(0, 0, t, H), r(t, 0, W, t)],
        'E': [r(0, 0, t, H), r(t, H - t, W, H), r(t, m, W * .85, m + t), r(t, 0, W, t)],
        'X': [[(0, 0), (s, 0), (W / 2, yb), (W - s, 0), (W, 0), ((W + s) / 2, H / 2), (W, H), (W - s, H), (W / 2, H - yb), (s, H), (0, H), ((W - s) / 2, H / 2)]],
        'C': [left, r(t, H - t, W, H), r(t, 0, W, t)],
        'H': [r(0, 0, t, H), r(W - t, 0, W, H), mid],
        'U': [[(c, 0), (t, 0), (t, H), (0, H), (0, c)], [(W - t, 0), (W - c, 0), (W, c), (W, H), (W - t, H)], bot],
        'A': [[(0, 0), (t, 0), (t, H), (c, H), (0, H - c)], [(W - t, 0), (W, 0), (W, H - c), (W - c, H), (W - t, H)], top, mid],
        'V': [[(W / 2 - t * .55, 0), (W / 2 + t * .55, 0), (W, H), (W - t * 1.1, H), (W / 2, t * 1.5), (t * 1.1, H), (0, H)]],
        'I': [r(0, 0, t, H)], 'T': [r(0, H - t, W, H), r((W - t) / 2, 0, (W + t) / 2, H - t)],
        'S': [[(c, H), (0, H - c), (0, m + c), (c, m), (t, m), (t, H)], r(t, H - t, W, H), mid, r(0, 0, W - t, t), [(W - t, 0), (W - c, 0), (W, c), (W, m + t - c), (W - c, m + t), (W - t, m + t)]],
        'D': [r(0, 0, t, H), right, top, bot], 'O': [left, right, top, bot],
        'P': [r(0, 0, t, H), top, mid, [(W - t, m), (W - c, m), (W, m + c), (W, H - c), (W - c, H), (W - t, H)]],
        'N': [r(0, 0, t, H), r(W - t, 0, W, H), [(t, H), (t, H - t * 1.7), (W - t, 0), (W - t, t * 1.7)]],
    }[ch]


def inside(poly, x, y):
    hit = False
    for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0: hit = not hit
    return hit


def lettering(g, m, s, H, depth, col, side=None, style=GLOW, W=None, t=None, gap=None, back=False):
    """Upright letters centred on the local origin, facing -y."""
    W, t = W or H * .72, t or H * .22; gap = gap or t * .75
    w = [t if c == 'I' else W * .55 if c == ' ' else W for c in s]; x = -(sum(w) + gap * (len(s) - 1)) / 2
    old = g.m; spots = []
    for ch, cw in zip(s, w):
        if ch != ' ':
            g.m = m @ Matrix.Translation((x, 0, 0)) @ UPRIGHT
            parts = glyph(ch, W, H, t)
            for p in parts:
                ccw = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1])) > 0
                q = p if ccw else p[::-1]
                for a, b in zip(q, q[1:] + q[:1]):  # sides, split where another stroke touches so nothing is walled off inside
                    L = math.dist(a, b); n = max(1, round(L / .02 / H)) if L else 1; nx, ny = (b[1] - a[1]) / (L or 1), -(b[0] - a[0]) / (L or 1)
                    free = [not any(inside(o, a[0] + (b[0] - a[0]) * (i + .5) / n + nx * .004, a[1] + (b[1] - a[1]) * (i + .5) / n + ny * .004) for o in parts if o is not p) for i in range(n)]
                    i = 0
                    while i < n:
                        k = i
                        while k < n and free[k] == free[i]: k += 1
                        if free[i]: f = lambda j: (a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n); g.wall(f(i), f(k), 0, depth, side or col)
                        i = k
                g.poly([(*q, depth) for q in (p if ccw else p[::-1])], col, style)
                if back: g.poly([(*q, 0) for q in (p[::-1] if ccw else p)], side or col)
        spots.append(x + cw / 2); x += cw + gap
    g.m = old
    return spots


def tube(g, pts, r, col, n=6, style=FLAT):
    pts = [Vector(p) for p in pts]; rings = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = d.cross(Vector((0, 0, 1)) if abs(d.z) < .95 else Vector((1, 0, 0))).normalized(); b = d.cross(a)
        rr = r if not isinstance(r, (list, tuple)) else r[i]
        rings.append([p + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * rr for k in range(n)])
    for A, B in zip(rings, rings[1:]):
        for k in range(n):
            j = (k + 1) % n; g.poly([A[k], A[j], B[j], B[k]], col, style)
    g.poly(rings[0][::-1], col, style); g.poly(rings[-1], col, style)


def sag(a, b, drop, n=10):
    return [tuple(a[k] + (b[k] - a[k]) * i / n - (drop * 4 * (i / n) * (1 - i / n) if k == 2 else 0) for k in range(3)) for i in range(n + 1)]


def bulbs(a, b, drop, n):
    for p in sag(a, b, drop, n)[1:-1]: lamps.append((*p, 1))


def lamppost(g, x, y, h=1.3, col='#3c4148', kind=0, z=0, head=True):
    g.cyl(x, y, .035, z, z + h, col, n=6, taper=.7)
    if head: g.cyl(x, y, .09, z + h, z + h + .13, '#ffe9c4', GLOW, n=8)
    # The light that bakes sits clear of the lantern; the glow you see sits inside it.
    lamp(g.m, x, y, z + h + .22, 13 if kind == 0 else kind)
    if kind == 0: lamp(g.m, x, y, z + h + .065, 14)


# ---- FLEX -----------------------------------------------------------------
def gym(g):
    x0, x1, y0, y1, z = 6.2, 34.6, -68, -59.2, .3
    wood = ['#c79a68', '#bd8f5e', '#cfa575', '#b98a5b']
    n = 40
    for i in range(n):
        a = x0 + (x1 - x0) * i / n; b = x0 + (x1 - x0) * (i + 1) / n - .03
        g.prism([(a, y0), (b, y0), (b, y1), (a, y1)], .0, z, wood[i * 7 % 4])
    for i in range(3): g.box(14 + 0 * i, y0 - .22 - i * .38, 6, .4, 0, z - .08 * (i + 1), '#b98a5b')
    blue, deep = '#1c6fe0', '#1250a8'
    W, H = 2.55, 3.5; m = at(17.8, -60.9, z)
    spots = lettering(g, m, 'FLEX', H, .95, blue, deep, style=SIGN, W=W, t=.78, gap=.5, back=True)
    # the giant phone
    pm = at(30.4, -61.6, z, .13) @ Matrix.Rotation(math.radians(-7), 4, 'X')
    pw, ph = 3.05, 6.25; g.m = pm @ Matrix.Translation((0, 0, .12)) @ UPRIGHT
    body = lambda k, r: rounded(0, ph / 2, pw - k, ph - k, r, 7)
    g.prism(body(0, .46), 0, .3, '#b9b4ac', cap=False); g.poly([(*p, .3) for p in body(0, .46)], '#16171a'); g.poly([(*p, 0) for p in reversed(body(0, .46))], '#8f8b84')
    for v, l in ((4.9, .3), (4.25, .5), (3.6, .5)): g.box(-pw / 2 - .02, v, .06, l, .09, .21, '#a39e96')
    sw, sh = pw - .2, ph - .2; screen = [tuple(g.m @ Vector((u, ph / 2 + v, .312))) for u, v in ((-sw / 2, -sh / 2), (sw / 2, -sh / 2), (sw / 2, sh / 2), (-sw / 2, sh / 2))]
    g.m = at(30.4, -61.6, 0, .13); g.box(0, .25, 2.3, .95, z, z + .34, '#a87c50'); g.box(0, -.52, 2.3, .22, z, z + .26, '#a87c50')
    g.m = Matrix.Identity(4)
    # mats under the lifters
    for mx, my, w, d in ((9.4, -64.1, 4.4, 3), (26, -63.6, 2.6, 3), (21, -66.1, 4.6, 2.6)):
        g.prism(rounded(mx, my, w, d, .12, 2), z, z + .05, '#34373d')
    # dumbbell rack and a water cooler
    g.box(13.4, -66.9, 2.4, .5, z, z + .42, '#5a6068'); g.box(13.4, -66.9, 2.5, .16, z + .42, z + .5, '#3c4148')
    for i in range(5):
        for s in (-1, 1): g.cyl(12.5 + i * .45, -66.9 + s * .14, .13, z + .5, z + .7, '#2b2d31', n=8)
    # dinner, ready for its photo
    px, py = 31.6, -66.2
    g.cyl(px, py, 1.25, z, z + .5, '#b98a5b', n=24, top='#d8b185'); g.cyl(px, py, .92, z + .5, z + .56, '#f4efe6', n=28, taper=1.08); g.cyl(px, py, .7, z + .56, z + .575, '#e9e2d6', n=24)
    old = g.m; g.m = at(px - .2, py + .18, z + .575, .5)
    g.prism(rounded(0, 0, .82, .4, .14, 3), 0, .17, '#ef8a5e', taper=.9); [g.box(-.26 + i * .17, 0, .025, .33, .17, .176, '#f7c3a0', rot=.2) for i in range(4)]
    g.m = old
    for i in range(3): g.cyl(px + .22 + i * .15, py - .3 + i * .16, .17, z + .575 + i * .02, z + .67 + i * .02, '#e0792b', n=10, top='#f0953f')
    for i in range(6): g.box(px - .42 + i * .055, py - .36, .035, .5, z + .575, z + .63, '#5e8f3c', rot=.2 + (i % 3) * .1)
    cx_, cy_ = px - .62, py - 1.02; g.cyl(cx_, cy_, .13, z + .5, z + .86, '#9fd0e6', n=28, taper=1.12, top='#e6f4f8'); g.cyl(cx_, cy_, .148, z + .84, z + .95, '#dbe9ee', n=28, taper=1.02, top='#c4dde6')
    # posts and string lights round the deck
    posts = [(x0 + .3, y0 + .3), (x0 + .3, y1 - .3), (x1 - .3, y1 - .3), (x1 - .3, y0 + .3)]
    for x, y in posts: g.cyl(x, y, .07, z, 4.6, '#6b4b32', n=6)
    for (a, b) in ((0, 1), (2, 3)):
        p, q = (*posts[a], 4.55), (*posts[b], 4.55); tube(g, sag(p, q, .7, 8), .012, '#4b4038', 3); bulbs(p, q, .7, 14)
    p, q = (*posts[1], 4.55), (*posts[2], 4.55); tube(g, sag(p, q, 0.5, 14), .012, '#4b4038', 3); bulbs(p, q, .5, 34)
    for x, y in ((x0 + 2, -62), (13, -62.4), (22.8, -62.4), (27.8, -63), (32, -63.6)): lamps.append((x, y, 1.9, 5))
    # the beach around it
    stripes = [('#d9573f', '#fbf3e4'), ('#2c7f8f', '#fbf3e4'), ('#e8a13c', '#fbf3e4'), ('#33507a', '#f4d9b0')]
    for i, (x, y) in enumerate([(-14, -66.5), (-10.5, -67.8), (-6.8, -65.8), (-4, -68), (4.2, -64), (4.4, -67.4), (37, -61), (39.5, -57.8), (43, -58.8), (36.8, -64.8), (-19, -65), (-23.5, -66.8), (-28, -64.8), (-33, -65.4)]):
        a, b = stripes[i % 4]; r = .85; g.cyl(x, y, .025, 0, 1.3, '#efe6d6', n=5)
        rg = ring(x, y, r, r, 12, i)
        for k in range(12):
            p, q = rg[k], rg[(k + 1) % 12]; g.poly([(*p, 1.05), (*q, 1.05), (x, y, 1.42)], a if k % 2 else b); g.poly([(*q, 1.05), (*p, 1.05), (x, y, 1.40)], b)
        g.box(x + .7, y - .5, .42, .95, .035, .055, b if i % 2 else a, rot=Q.uniform(-.5, .5)); g.box(x - .6, y - .7, .42, .95, .035, .055, a, rot=Q.uniform(-.5, .5))
        people.append((x + .7, y - .5, .05, Q.uniform(0, 6))); people.append((x - 1.3 + Q.uniform(-.3, .3), y - 1.2, .03, Q.uniform(0, 6)))
    # lifeguard tower
    lx, ly = -17, -69
    for sx in (-1, 1):
        for sy in (-1, 1): g.cyl(lx + sx * .6, ly + sy * .5, .05, 0, 1.2, '#f0e8d8', n=5)
    g.box(lx, ly, 1.7, 1.5, 1.2, 1.28, '#e9dfce'); g.box(lx, ly + .15, 1.2, 1, 1.28, 2.1, '#5fa3b8', HOUSE, cap=False); g.cone(rect(lx, ly + .1, 1.8, 1.6), 2.1, 2.6, '#e8e0d0')
    for (x, y, s) in ((-1.5, -59.8, 1.5), (3.4, -59, 1.7), (4.6, -59.9, 1.3), (36.4, -58.6, 1.7), (37.6, -59.6, 1.35), (41, -57, 1.5), (-20, -59.8, 1.6), (-24, -59.6, 1.3)): palms.append((x, y, .03, s))
    # volleyball court
    vx, vy = -27.5, -60.6
    for s in (-1, 1): g.cyl(vx + s * 1.5, vy, .035, 0, .85, '#efe6d6', n=6); g.box(vx, vy + s * 1.6, 3.4, .035, .03, .042, '#2c7f8f'); g.box(vx + s * 1.7, vy, .035, 3.2, .03, .042, '#2c7f8f')
    for k in range(6): g.box(vx, vy, 3, .012, .5 + k * .06, .515 + k * .06, '#fbf3e4', base=True)
    for k in range(13): g.box(vx - 1.5 + k * .25, vy, .012, .012, .5, .82, '#fbf3e4')
    g.cyl(vx + .5, vy + .3, .06, 1.05, 1.17, '#f4c84a', n=8, base=True)
    for px, py in ((-1, -.9), (.9, -.8), (-.7, .9), (.7, 1)): people.append((vx + px, vy + py, .03, math.atan2(-py, -px)))
    # surfboards by the deck, fire rings and a rowing boat up on the sand
    for i, c in enumerate(['#e8a13c', '#2c7f8f', '#d9573f', '#fbf3e4', '#33507a']):
        g.m = at(4.9 + i * .3, -60.6 - i * .06, 0, .3) @ Matrix.Rotation(.1, 4, 'X') @ UPRIGHT
        g.prism([(.13 * math.sin(math.pi * min(1, t * 1.04) ** .8) * s, 1.45 * t) for s, ts in ((1, range(0, 11)), (-1, range(9, 0, -1))) for t in [k / 10 for k in ts]], 0, .035, c, base=True)
    g.m = Matrix.Identity(4)
    for x, y in ((-21.5, -60.9), (-36, -61), (41.5, -61.2)):
        g.cyl(x, y, .42, .02, .16, '#8a8178', n=12, top='#3a332e'); g.cone(ring(x, y, .2, .2, 6), .16, .5, '#ff9a3c'); g.faces[-6:] = [(p, c, GLOW, w) for p, c, _, w in g.faces[-6:]]; lamps.append((x, y, .5, 0))
        for k in range(6): a = k * 1.05; people.append((x + .8 * math.cos(a), y + .8 * math.sin(a), .03, a + math.pi))
    # plates, a bench and kettlebells on the deck
    g.box(23.4, -67.1, 1.7, .42, z + .24, z + .33, '#2b2d31', base=True)
    for s in (-1, 1): g.box(23.4 + s * .7, -67.1, .08, .36, z, z + .24, '#9aa0a6')
    for i in range(5): kx = 16.4 + i * .42; g.cyl(kx, -67.2, .13 + i * .012, z, z + .2 + i * .02, ['#2b2d31', '#1c6fe0'][i % 2], n=10, taper=.8); tube(g, [(kx - .09, -67.2, z + .18), (kx - .08, -67.2, z + .34), (kx + .08, -67.2, z + .34), (kx + .09, -67.2, z + .18)], .018, '#9aa0a6', 5)
    for i in range(4): g.cyl(8 + i * .1, -61.2 + i * .05, .5 - i * .05, z + i * .1, z + .1 + i * .1, '#26282d', n=18, top='#33363c')
    for i in range(40): g.box(x0 + (x1 - x0) * (i + .5) / 40 - .015, y0 + .16, .03, .03, z, z + .004, '#6b4b32')
    # spots for the figures: on the deck, in the crook of the L, on top of the E
    lx_, ex = 17.8 + spots[1], 17.8 + spots[2]
    stands = {'jerk': (9.4, -64.1, z + .05), 'curl': (lx_ + .42, -61.4, z + .78), 'pushup': (ex, -61.4, z + H), 'pullup': (26, -63.6, z + .05), 'squat': (21, -66.1, z + .05)}
    return screen, stands


# ---- DialDev --------------------------------------------------------------
BOOTH = (-28, -29)


def booth(g):
    x, y = BOOTH; m = at(x, y, 0, -.3); g.m = m
    steel, blue, ink = '#c3c5c6', '#1f5fa8', '#22262c'
    g.prism(ring(0, 0, 3.3, 3.3, 32), 0, .05, '#d8c9b0'); g.box(0, 0, 3.2, 3.2, .05, .32, '#8f9396'); g.box(0, 0, 2.9, 2.9, .32, .4, '#6d7276')
    for sx in (-1, 1):
        for sy in (-1, 1): g.box(sx * 1.38, sy * 1.38, .24, .24, .4, 5.6, steel)
    # side and back walls: low panel, rails, glazing bars; the front stays open
    for rot in (math.pi / 2, math.pi, -math.pi / 2):
        g.m = m @ Matrix.Rotation(rot, 4, 'Z')
        g.box(0, -1.38, 2.5, .1, .4, 1.5, blue)
        for z in (1.5, 2.86, 4.2): g.box(0, -1.38, 2.52, .12, z, z + .1, steel, base=True)
        for u in (-.42, .42): g.box(u, -1.38, .07, .1, 1.6, 5.6, steel)
    g.m = m
    g.box(-1.02, -1.75, .1, .8, .4, 5.4, steel); g.box(-1.02, -1.75, .06, .66, 1.6, 1.7, steel)  # folded door
    g.poly([(-1.25, 1.25, 5.585), (1.25, 1.25, 5.585), (1.25, -1.25, 5.585), (-1.25, -1.25, 5.585)], '#fff3d6', GLOW)
    g.box(0, 0, 3.3, 3.3, 5.72, 6.72, blue); g.box(0, 0, 3.45, 3.45, 5.6, 5.8, steel, base=True); g.prism(rect(0, 0, 3.45, 3.45), 6.72, 6.9, steel, taper=.92, base=True)
    for rot in (0, math.pi / 2, math.pi, -math.pi / 2):
        r = m @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Translation((0, -1.66, 5.94)); lettering(g, r, 'PHONE', .58, .05, '#fff6e4', W=.44, t=.13, gap=.1)
    # the payphone
    g.box(0, 1.18, 1.7, .22, 1.7, 4.5, '#50565c'); g.box(.12, .92, 1.2, .5, 2.3, 4.2, ink, base=True)
    old = g.m; g.m = m @ Matrix.Translation((.12, .67, 0)) @ UPRIGHT
    g.poly([(*p, .005) for p in rounded(.2, 3.75, .62, .42, .05, 3)], '#7ff0c4', GLOW)
    lcd[:] = [tuple(g.m @ Vector((.2 + u * .29, 3.75 + v * .19, .012))) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for r in range(4):
        for c in range(3): g.prism(rounded(.02 + c * .19, 3.32 - r * .19, .14, .14, .03, 2), 0, .05, '#e4e6e8')
    g.poly([(*p, .005) for p in rounded(.2, 2.48, .4, .16, .04, 2)], '#9aa0a6')
    g.m = old
    hx = -.36
    g.box(hx, .62, .2, .2, 2.75, 3.75, '#101215'); g.prism(ring(hx, .55, .19, .19, 12), 3.62, 3.92, '#101215'); g.prism(ring(hx, .55, .19, .19, 12), 2.55, 2.85, '#101215')
    tube(g, [(hx, .6, 2.55), (hx - .02, .5, 2.1), (hx + .2, .42, 1.75), (hx + .45, .55, 1.85), (hx + .5, .75, 2.3)], .035, '#9aa0a6', 6)
    g.box(0, .9, 1.8, .62, 1.62, 1.7, steel, base=True)
    # stickers, coin slot, phone book on its chain, vents and rivets
    old = g.m; g.m = m @ Matrix.Translation((.12, .665, 0)) @ UPRIGHT
    g.box(.52, 3.75, .04, .2, 0, .02, '#c9ccce'); g.box(.52, 3.45, .16, .1, 0, .015, '#d9a441'); g.box(-.02, 2.45, .3, .2, 0, .008, '#fff3d6'); g.box(-.02, 2.47, .2, .03, .008, .012, '#1f5fa8')
    g.m = old
    g.box(.72, .82, .42, .34, 1.7, 1.86, '#e8c33c'); g.box(.72, .82, .4, .32, 1.86, 1.88, '#fbf3e4')
    for s in (-1, 1):
        for zz in (.8, 3, 5.2):
            for k in (-1, 1): g.cyl(s * 1.38 + k * .06, -1.505, .02, zz, zz + .03, '#8f9396', n=6)
    for i in range(6): g.box(-1.0 + i * .4, -1.735, .22, .012, 5.84, 5.87, '#174a85')
    lamp(m, 0, -.2, 4.9, 3); lamp(m, 0, -2.4, 3.6, 6)
    g.m = Matrix.Identity(4)
    glass = [[m @ Matrix.Rotation(r, 4, 'Z') @ Vector((u, -1.38, z)) for u, z in ((-1.26, 1.6), (1.26, 1.6), (1.26, 5.6), (-1.26, 5.6))] for r in (math.pi / 2, math.pi, -math.pi / 2)]
    # poles and wires carrying the calls
    wires = []; poles = [(-64, -29.6), (-55, -29.6), (-46, -29.8), (-37.4, -30), (-18.4, -30.2)]
    top = lambda px, py, s: (px, py + s * .75, 6.15)
    for px, py in poles:
        g.cyl(px, py, .1, 0, 6.7, '#7a5d43', n=7, taper=.75); g.box(px, py, .13, 1.9, 6, 6.13, '#7a5d43', base=True)
        for s in (-1, 1): g.cyl(px, py + s * .75, .05, 6.13, 6.28, '#9fc9c4', n=6)
    for s in (-1, 1):
        a = (x + s * .3, y + s * 1.1, 6.9); chain = [top(*p, s) for p in poles[:4]] + [a, top(*poles[4], s)]; run = []
        for p, q in zip(chain, chain[1:]): c = sag(p, q, .75 if q is not a and p is not a else .5, 12); tube(g, c, .022, '#33302f', 4); run += c if not run else c[1:]
        wires.append(run)
    for lx in (-33.6, -22.4): lamppost(g, lx, -26.4, 1.7)
    for (px, py, s) in ((-35.6, -26.9, 1.5), (-34.6, -31.4, 1.25), (-21.4, -27, 1.6), (-20.4, -31.6, 1.3), (-23.4, -25, 1.2)): palms.append((px, py, 0, s))
    for (px, py) in ((-26.3, -32.7), (-25.9, -32.9), (-30.8, -32.6)): people.append((px, py, .05, 1.8))
    return wires, glass


# ---- SDSU -----------------------------------------------------------------
def arcade(g, x0, x1, y, z0, z1, n, col, depth=.12, r=.42, back=False):
    """A wall of round arches facing -y."""
    old = g.m; g.m = old @ Matrix.Translation((0, y, 0)) @ UPRIGHT; first = len(g.faces)
    w = (x1 - x0) / n; h = z1 - z0
    for i in range(n):
        a, c = x0 + i * w, x0 + (i + .5) * w; rr = w * r; sp = z0 + h * .5; seg = 8
        arc = [(c - rr * math.cos(math.pi * k / seg), sp + rr * math.sin(math.pi * k / seg)) for k in range(seg + 1)]
        g.poly([(a, z0, 0), (c - rr, z0, 0), (c - rr, sp, 0), (a, sp, 0)], col); g.poly([(c + rr, z0, 0), (a + w, z0, 0), (a + w, sp, 0), (c + rr, sp, 0)], col)
        for k in range(seg):
            p, q = arc[k], arc[k + 1]; ex, ey = a if k == 0 else p[0], a + w if k == seg - 1 else q[0]
            pts = [(p[0], p[1], 0), (q[0], q[1], 0), (ey, z1, 0), (ex, z1, 0)]
            if k == 0: pts.append((a, sp, 0))
            if k == seg - 1: pts.insert(2, (a + w, sp, 0))
            g.poly(pts, col); g.poly([(p[0], p[1], 0), (p[0], p[1], -depth), (q[0], q[1], -depth), (q[0], q[1], 0)], col)
        for s in (-1, 1):
            e = c + s * rr; f = [(e, z0, 0), (e, sp, 0), (e, sp, -depth), (e, z0, -depth)]; g.poly(f if s > 0 else f[::-1], col)
    if back:
        for p, c, st, w in list(g.faces[first:]):
            if abs(normal(p) @ np.array(g.m.to_3x3() @ Vector((0, 0, 1)))) > .9: g.faces.append((p[::-1] - np.array(g.m.to_3x3() @ Vector((0, 0, depth))), c, st, w))
    g.m = old


SDSU = at(-76, 78, .07, -math.pi / 2 + .12)


def campus(g):
    m = SDSU; g.m = m; wall, tile = '#f3e6d2', '#b9573d'
    g.prism(rect(-2, -9, 46, 34), -.02, 0, GRASS)
    # a tree-lined green between the campus and the first city blocks
    L = random.Random(7); g.m = Matrix.Identity(4); g.prism(rect(-63.4, 77, 9.4, 43), .045, .064, GRASS); g.prism(rect(-63.4, 77, 1.1, 43), .064, .075, '#dccbb0')
    for k in range(15):
        for s_ in (-1, 1):
            if L.random() < .8: trees.append((-63.4 + s_ * L.uniform(1.4, 4), 57.5 + k * 2.8 + L.uniform(-.8, .8), .06, L.uniform(.9, 1.6)))
    for k in range(6): lamppost(g, -63.4 + (.8 if k % 2 else -.8), 59 + k * 7.2, 1.15)
    g.m = m
    g.prism([(-1.1, -26), (1.1, -26), (1.1, -2.4), (-1.1, -2.4)], 0, .03, '#dccbb0'); g.prism(ring(0, -10.5, 3.4, 3.4, 32), 0, .035, '#dccbb0'); g.prism(rect(0, -3.2, 17, 1.6), 0, .032, '#dccbb0')
    # main hall and wings
    g.box(0, 1.4, 9.4, 3, 0, 2.5, wall, PUNCH, cap=False, bay=.62, floor=.62); g.gable(0, 1.4, 9.4, 3, 2.5, .95, tile, wall=wall, over=.16)
    for s in (-1, 1):
        g.box(s * 7.2, 1.1, 5.2, 2.5, 0, 1.7, wall, PUNCH, cap=False, bay=.6, floor=.6); g.gable(s * 7.2, 1.1, 5.2, 2.5, 1.7, .75, tile, wall=wall, over=.14)
        arcade(g, *((-9.6, -4.9) if s < 0 else (4.9, 9.6)), -.75, 0, 1.12, 5, wall); g.poly([(s * 7.25 - 2.45, -.1, 1.1), (s * 7.25 + 2.45, -.1, 1.1), (s * 7.25 + 2.45, -.8, 1.1), (s * 7.25 - 2.45, -.8, 1.1)], wall); g.poly([(s * 7.25 - 2.45, -.8, 1.12), (s * 7.25 + 2.45, -.8, 1.12), (s * 7.25 + 2.45, -.1, 1.4), (s * 7.25 - 2.45, -.1, 1.4)], tile)
    # entrance: three tall arches under a curved mission parapet
    arcade(g, -1.9, 1.9, -1.35, 0, 1.75, 3, wall, .3, .4)
    for s in (-1, 1): g.poly([(s * 1.9, -1.35, 0), (s * 1.9, -.1, 0), (s * 1.9, -.1, 2), (s * 1.9, -1.35, 1.75)][::1 if s > 0 else -1], wall); g.poly([(s * 1.88, -1.35, 0), (s * 1.88, -.1, 0), (s * 1.88, -.1, 2), (s * 1.88, -1.35, 1.75)][::-1 if s > 0 else 1], wall)
    old = g.m; g.m = m @ Matrix.Translation((0, -1.2, 0)) @ UPRIGHT
    crest = [(-1.9, 1.75), (1.9, 1.75), (1.9, 2.2), (1.35, 2.25), (1.1, 2.75), (.7, 2.85)] + [(.55 * math.cos(math.pi * k / 8), 2.95 + .5 * math.sin(math.pi * k / 8)) for k in range(9)] + [(-.7, 2.85), (-1.1, 2.75), (-1.35, 2.25), (-1.9, 2.2)]
    g.prism(crest, -.3, .15, wall); g.prism(ring(0, 2.72, .27, .27, 16), .15, .2, '#7a2130')
    g.m = old
    # bell tower
    tx, ty = 3.5, -.3
    g.box(tx, ty, 1.9, 1.9, 0, 4.6, wall, FLAT); g.box(tx, ty, 2.12, 2.12, 4.6, 4.78, '#e6d5bc', base=True)
    for z in (1.1, 2.2, 3.3): g.box(tx, ty - .96, .4, .03, z, z + .62, '#3b3f4a')
    for rot in range(4):
        g.m = m @ at(tx, ty, 0, rot * math.pi / 2); arcade(g, -.85, .85, -.85, 4.78, 6.1, 2, wall, .08, r=.4, back=True)
    g.m = m
    g.box(tx, ty, 1.3, 1.3, 4.78, 6.1, '#e9cf9f', GLOW); g.box(tx, ty, 2, 2, 6.1, 6.26, '#e6d5bc', base=True)
    up = g.prism(ring(tx, ty, .8, .8, 8, math.pi / 8), 6.26, 6.85, wall)
    prev = ring(tx, ty, .84, .84, 16); pz = 6.85
    for k in range(1, 6):
        a = math.pi / 2 * k / 6; cur = ring(tx, ty, .84 * math.cos(a), .84 * math.cos(a), 16); cz = 6.85 + .8 * math.sin(a)
        for i in range(16): j = (i + 1) % 16; g.poly([(*prev[i], pz), (*prev[j], pz), (*cur[j], cz), (*cur[i], cz)], '#3f8a8c' if i % 2 else '#4a9a99')
        prev, pz = cur, cz
    g.cone(prev, pz, 8.6, '#d9a441')
    # letters on the lawn, one of them graduating
    lm = m @ at(5.6, -8.2, 0, .1); red = '#c8102e'
    s = lettering(g, lm, 'SDSU', 1.7, .5, red, '#23252b', style=SIGN, W=1.25, t=.4, gap=.28, back=True)
    # marquee bulbs down the middle of every stroke
    a, b, c, d, e = .2, 1.05, .2, .85, 1.5
    line = {'S': [(b, e), (a, e), (a, d), (b, d), (b, c), (a, c)], 'D': [(a, c), (b, c), (b, e), (a, e), (a, c)], 'U': [(a, e), (a, c), (b, c), (b, e)]}
    for ch, cx in zip('SDSU', s):
        for (x0, y0), (x1, y1) in zip(line[ch], line[ch][1:]):
            k = max(1, round(math.dist((x0, y0), (x1, y1)) / .213))
            for i in range(k): lamp(lm, cx - .625 + x0 + (x1 - x0) * i / k, -.53, y0 + (y1 - y0) * i / k, 10)
        if ch != 'D': lamp(lm, cx - .625 + line[ch][-1][0], -.53, line[ch][-1][1], 10)
    # tipped forward so you can see the board from the lawn
    cap = lm @ at(s[3], -.22, 1.66, .5) @ Matrix.Rotation(.12, 4, 'Y') @ Matrix.Rotation(.5, 4, 'X'); g.m = cap; lamp(lm, s[3] - .3, -2.2, 3.3, 12)
    g.cyl(0, 0, .42, 0, .3, '#2a2c38', n=18); g.box(0, 0, 1.35, 1.35, .3, .37, '#454a5e', rot=.3, base=True); g.cyl(0, 0, .06, .37, .42, '#d9a441', n=8)
    tube(g, [(0, 0, .4), (.4, -.42, .41), (.62, -.66, .3), (.66, -.7, -.1)], .025, '#d9a441', 5); g.cyl(.66, -.7, .05, -.32, -.08, '#d9a441', n=6)
    g.m = m
    for s_ in (-1, 1):
        for i in range(6 if s_ < 0 else 5): lamppost(g, s_ * 1.6, -5 - i * 3.6 if i else -4.4, 1.25)  # a sixth on that side would stand in the camera's way
        for i in range(5):
            if s_ == 1 and i < 4: continue
            q = m @ Vector((s_ * 2.8, -6.3 - i * 3.7, 0)); palms.append((q.x, q.y, .07, Q.uniform(1.5, 1.9)))
    for x, y, r in ((-8.5, -5.5, 1.9), (-6, -7.6, 1.5), (-10.8, -8.5, 2.1), (-7.4, -11.6, 1.7), (11.6, -4.5, 1.8), (10.4, -12.5, 1.6), (-12.5, 1, 2.2), (12.6, 1.5, 2.2), (-3.6, 4.6, 1.9), (1, 4.8, 2.1), (6, 4.4, 1.8), (-13, -13, 1.8), (13.6, -9, 2), (-5.4, -15.5, 1.5)):
        q = m @ Vector((x, y, 0)); trees.append((q.x, q.y, .07, r))
    walks.append(([tuple(m @ Vector(p)) for p in ((.4, -24, .03), (.4, -14, .035), (2.4, -10.5, .035), (.4, -7, .035), (0, -3.4, .03))], 14)); walks.append(([tuple(m @ Vector(p)) for p in ((-8, -3.3, .03), (8, -3.1, .03))], 10))
    # benches, hedges, planters and the steps up to the doors
    for s_ in (-1, 1):
        for i in range(4): by = -6.4 - i * 3.4; g.box(s_ * 1.5, by, .16, .7, .1, .15, '#9a7350', base=True); g.box(s_ * 1.58, by, .04, .7, .15, .34, '#9a7350', base=True); g.box(s_ * 1.5, by - .28, .14, .05, 0, .1, '#3c4148'); g.box(s_ * 1.5, by + .28, .14, .05, 0, .1, '#3c4148')
        for i in range(5): g.box(s_ * (5.3 + i * 1), -1.7, .8, .3, 0, .26, ['#5f7d3c', '#6d8a44'][i % 2])
        g.box(s_ * 2.3, -2.1, .5, .5, 0, .28, '#c96f4a'); g.cone(ring(s_ * 2.3, -2.1, .24, .24, 8), .28, .95, '#4f6e33')
    for i in range(3): g.box(0, -1.75 - i * .16, 4, .18, 0, .09 - i * .03, '#e6d9c2')
    for s_ in (-1, 1):
        for i in range(6): g.box(s_ * (5 + i * .9), -.18, .4, .02, .2, .8, '#5b3b2a')
    for i in range(26):
        q = m @ Vector((Q.uniform(-1, 1) if i % 3 else Q.uniform(-7, 7), Q.uniform(-20, -3.4) if i % 3 else -3.2, 0)); people.append((q.x, q.y, .1, Q.uniform(0, 6)))
    for x in (-1.3, 0, 1.3): lamp(m, x, -.6, 1.2, 5)
    for x in (-8.6, -6.2, 6.2, 8.6): lamp(m, x, -.35, .8, 5)
    lamp(m, tx, ty - 1.6, 5.2, 5); lamp(m, tx - .2, ty - 2.4, .5, 5); lamp(m, 5.6, -10.2, .9, 5); lamp(m, 3.6, -10.2, .9, 5); lamp(m, 7.8, -10, .9, 5); lamp(m, 8, -9.8, 2.9, 5)
    # fountain in the plaza, banners on the lamp posts and flower beds round the letters
    fy = -10.5; g.cyl(0, fy, .95, .03, .26, '#e6d5bc', n=24, top='#cfc0a8'); g.cyl(0, fy, .82, .2, .265, '#4fa9b8', n=24); g.cyl(0, fy, .13, .2, .62, '#e6d5bc', n=10); g.cyl(0, fy, .2, .62, .7, '#e6d5bc', n=16, taper=2.1, top='#4fa9b8', base=True); g.cyl(0, fy, .05, .7, .95, '#e6d5bc', n=8)
    lamp(m, 0, fy, 1.15, 12); [lamp(m, .62 * math.cos(k * math.pi / 4), fy + .62 * math.sin(k * math.pi / 4), .3, 15) for k in range(8)]
    for s_ in (-1, 1):
        for i in range(6 if s_ < 0 else 5): y = -5 - i * 3.6 if i else -4.4; g.box(s_ * 1.76, y, .24, .015, .62, 1.12, ['#a5132b', '#e6dcc8'][i % 2], base=True); g.box(s_ * 1.74, y, .3, .02, 1.12, 1.14, '#3c4148')
    for x in range(26):
        q = lm @ Vector((-3 + x * .24, -.86 + E.uniform(-.1, .1), 0)); r = E.uniform(.07, .12); old = g.m; g.m = at(q.x, q.y, .05); g.cyl(0, 0, r, 0, E.uniform(.1, .2), E.choice(['#5f7d3c', '#6d8a44']), n=6, taper=.7, top=E.choice(['#d9573f', '#f4c84a', '#f4efe6', '#c8507a'])); g.m = old
    g.m = Matrix.Identity(4)


# ---- Chula Vista ----------------------------------------------------------
CHULA = at(101, 36.5, .02, math.radians(73.7))
CAR_COLOURS = ['#e8e4da', '#9ea3a8', '#2d3036', '#8b2d27', '#2c4a6d', '#c08a3e']


def chula(g):
    m = CHULA; g.m = m
    g.prism(rect(0, 4, 26, 42), -.02, .0, '#c9bb92'); g.prism(rect(0, 4, 2, 42), 0, .02, ASPHALT)
    for y in range(-16, 25): g.box(0, y, .05, .5, .02, .03, '#e9c46a')
    for s in (-1, 1): g.box(s * 1.35, 4, .7, 42, 0, .06, WALK)
    # gateway
    for s in (-1, 1):
        g.box(s * 2.05, 0, .62, .62, .06, 3.6, '#efe0c6'); g.box(s * 2.05, 0, .8, .8, .06, .5, '#c96f4a'); g.box(s * 2.05, 0, .78, .78, 3.6, 3.72, '#c96f4a', base=True); g.cone(rect(s * 2.05, 0, .74, .74), 3.72, 4.2, '#b9573d')
    arch = lambda u: 3.05 + .46 * math.cos(u / 2 * math.pi / 2)
    for z, r in ((0, .055), (1.02, .055)): tube(g, [(u, 0, arch(u) + z) for u in [-1.95 + 3.9 * i / 12 for i in range(13)]], r, '#2f6b6a', 6)
    g.m = m @ Matrix.Translation((0, .04, 0)) @ UPRIGHT
    top = [(-1.8 + 3.6 * i / 12) for i in range(13)]
    g.prism([(u, arch(u) + .02) for u in top] + [(u, arch(u) + 1.0) for u in reversed(top)], 0, .08, '#174a4b', base=True)
    g.m = m
    word = 'CHULA VISTA'; W, H, t, gap = .235, .5, .068, .062
    ws = [t if c == 'I' else W * .55 if c == ' ' else W for c in word]; x = -(sum(ws) + gap * 10) / 2
    for ch, w in zip(word, ws):
        u = x + w / 2
        if ch != ' ': lettering(g, m @ Matrix.Translation((u, -.05, arch(u) + .26)), ch, H, .06, '#ffe6b8', W=W, t=t)
        x += w + gap
    # shops by the gateway, then homes
    for s in (-1, 1):
        for i, y in enumerate((-9.4, -6.6, -3.6, 2.6, 5.6)):
            c = Q.choice(['#e8b48c', '#f0dcb8', '#d98f6b', '#cfd8c4', '#e9cfa2', '#c9a0a0']); h = Q.uniform(.95, 1.45)
            g.box(s * 3.1, y, 2.4, 2.5, .06, h, c, FLAT, top='#a9a090'); fx = s * 1.88
            g.box(fx, y, .04, 2, .16, .66, '#ffdca0', GLOW); g.prism([(fx - s * .35, y - 1.1), (fx + s * .02, y - 1.1), (fx + s * .02, y + 1.1), (fx - s * .35, y + 1.1)], .72, .78, Q.choice(['#b9443a', '#2f6b6a', '#33507a', '#d9a441']), base=True)
            g.box(s * 3.1, y, 2.5, 2.6, h, h + .12, '#efe6d6', top='#a9a090', base=True); lamp(m, s * 1.55, y, .55, 7)
        for i in range(7):
            for k in range(2): house(g, s * (3.3 + k * 2.6), 9 + i * 2.1, math.pi / 2 + Q.uniform(-.05, .05), z=.02, s=1.15)
        for i in range(7): house(g, s * 7.6, -9 + i * 2.6, Q.uniform(-.05, .05) + math.pi / 2, z=.02, s=1.2)
        for i in range(9):
            q = m @ Vector((s * 1.52, -7.9 + i * 3.1 + (1.2 if abs(-7.9 + i * 3.1) < 1.8 else 0), 0)); size = Q.uniform(1.45, 1.75)
            if i: palms.append((q.x, q.y, .07, size))  # the first pair would hide the signs
        for i in range(9): lamppost(g, s * 1.2, -9.6 + i * 3.1, .95)
        for i in range(9):
            q = m @ Vector((s * Q.uniform(4.8, 11), Q.uniform(-13, 22), 0)); trees.append((q.x, q.y, .02, Q.uniform(1, 1.7)))
    for s in (-1, 1): walks.append(([tuple(m @ Vector((s * 1.45, y, .06))) for y in (-14, -4, 6, 20)], 12))
    # roofs: air conditioners, vents and skylights, with patios on the ones you look down on
    for s in (-1, 1):
        for i, y in enumerate((-9.4, -6.6, -3.6, 2.6, 5.6)):
            z = max(p[:, 2].max() for p, *_ in [f for f in g.faces if abs((m.inverted() @ Vector(f[0].mean(0))).x - s * 3.1) < .3 and abs((m.inverted() @ Vector(f[0].mean(0))).y - y) < .3]) - m.translation.z
            patio = s > 0 and i < 2 or s < 0 and i == 1
            g.box(s * 3.85, y + .75, .5, .42, z, z + .26, '#b9b6b0'); g.cyl(s * 3.85, y + .75, .15, z + .26, z + .285, '#4a4d52', n=10); g.cyl(s * 2.3, y + .95, .05, z, z + .22, '#a9a59d', n=6)
            if not patio:
                g.box(s * 3.2, y - .5, .6, .42, z, z + .08, '#e6e0d4', top='#ffdf9e'); g.box(s * 2.45, y - .3, .34, .3, z, z + .2, '#a9a297'); g.box(s * 3.9, y - .6, .3, .5, z, z + .17, '#bdb9b1'); continue
            for k in range(9): g.box(s * 3 - .98 + k * .245, y - .3, .22, 1.5, z, z + .025, ['#b08a62', '#a67f58', '#b9936a'][k % 3])
            for tx, ty, col in ((-.55, -.65, '#d9573f'), (.45, -.55, '#2c7f8f'), (-.1, .15, '#e8a13c')):
                X, Y = s * 3 + tx, y + ty; g.cyl(X, Y, .13, z + .11, z + .135, '#f4efe6', n=10, base=True); g.cyl(X, Y, .012, z + .02, z + .46, '#4a4a50', n=5); g.cone(ring(X, Y, .3, .3, 8), z + .38, z + .5, col)
                for a in (.4, 2.5, 4.6): q = m @ Vector((X + .21 * math.cos(a), Y + .21 * math.sin(a), z + .025)); people.append((q.x, q.y, q.z, a + math.pi + math.radians(73.7)))
            pts = [(s * 3 - 1, y - 1.1), (s * 3 + 1, y - 1.1), (s * 3 + 1, y + .5), (s * 3 - 1, y + .5)]
            for a in pts: g.cyl(*a, .014, z, z + .72, '#4a3a2c', n=4)
            for a, b in zip(pts, pts[1:] + pts[:1]):
                pa, pb = (*a, z + .72), (*b, z + .72); tube(g, sag(pa, pb, .1, 5), .011, '#3c3a38', 3); [lamp(m, *p, 15) for p in sag(pa, pb, .1, 9)[1:-1]]
            lamp(m, s * 3, y - .3, z + .75, 12)
            for k in range(5): g.box(s * 3 - .8 + k * .4, y - 1.17, .3, .1, z, z + .13, '#8a5a3c', top='#6d8a44')
    # paper flags and bulbs strung over the avenue
    flags = ['#e0457b', '#f4c84a', '#2fa39a', '#f08a3c', '#7a5bc0', '#4fa35a']
    for k, y in enumerate([-5.4, -2.6] + [2 + i * 2.6 for i in range(7)]):
        a, b = (-1.86, y, 1.62), (1.86, y + (.5 if k % 2 else -.5), 1.62); run = sag(a, b, .24, 16); tube(g, run[::2], .006, '#3c3a38', 3)
        if k % 2:
            for p in run[1:-1]: lamp(m, p[0], p[1], p[2] - .02, 15)
        else:
            for i, (p, q) in enumerate(zip(run, run[1:])):
                u = .012; quad = [(p[0] + u, p[1], p[2] - .15), (q[0] - u, q[1], q[2] - .15), (q[0] - u, q[1], q[2]), (p[0] + u, p[1], p[2])]; g.poly([(X, Y - .004, Z) for X, Y, Z in quad], flags[i % 6]); g.poly([(X, Y + .004, Z) for X, Y, Z in quad[::-1]], flags[i % 6])
    # neon over the shop doors, facing up the street
    for s, y, word, col in ((-1, 1.5, 'TACOS', '#ff7a5c'), (1, 1.5, 'CAFE', '#7fe6d8'), (-1, -7.2, 'PAN', '#ffd27a'), (1, -7.2, 'DISCOS', '#ff8fc0'), (-1, 7.4, 'CINE', '#9fc6ff')):
        w = len(word) * .135 + .1; x = s * (1.86 - w / 2); g.box(x, y, w, .05, .92, 1.2, '#22242b', base=True); lettering(g, m @ Matrix.Translation((x, y - .026, .97)), word, .18, .012, col, W=.1, t=.03, gap=.035); lamp(m, x, y - .2, 1.05, 11)
    for k in range(9): g.box(-.86 + k * .215, -1.5, .12, .5, .02, .028, '#eee6d4')
    # parked and passing cars
    model = city.car().faces
    for i, (cx, cy, r) in enumerate([(-.82, -7.8, 1), (-.82, -5.4, 1), (.82, -6.6, 1), (.82, -2.2, 1), (-.82, 3.4, 1), (.82, 4.6, 1), (.82, 7.4, 1), (-.82, 8.6, 1), (.4, 2, 1), (-.4, 11, -1), (.4, 14, 1), (-.4, -4.4, -1)]):
        cm = m @ at(cx, cy, .02, r * math.pi / 2) @ Matrix.Scale(1.25, 4)
        for p, c, _, _ in model:
            white = min(c) > .99; hot = c[0] > .98 and c[2] < .9
            g.faces.append((np.array([tuple(cm @ Vector(q)) for q in p]), hexc(CAR_COLOURS[i % 6]) if white else c, GLOW if hot else FLAT, np.zeros((len(p), 2))))
    for i in range(16): people.append((*(m @ Vector((Q.choice([-1, 1]) * Q.uniform(1.15, 1.6), Q.uniform(-10, 8), 0)))[:2], .08, Q.uniform(0, 6)))
    g.m = Matrix.Identity(4)
    # fill the ground between here and downtown
    for bx in range(50, 96, 5):
        for by in range(24, 48, 4):
            sy = 34 - (bx - 62) * 16 / 28 if bx > 62 else 41.5 - (bx - 44) * 7.5 / 18
            if by < sy + 3.4: continue
            l = CHULA.inverted() @ Vector((bx, by, 0))
            if abs(l.x) < 14 and -18 < l.y < 26: continue
            g.box(bx, by, 4.2, 3.2, 0, .05, WALK)
            for i in range(3):
                for j in range(2):
                    if Q.random() < .8: house(g, bx - 1.3 + i * 1.3, by - .7 + j * 1.4, Q.uniform(-.06, .06), z=.05, s=.85)
            for k in range(3): trees.append((bx + Q.uniform(-2, 2), by + Q.uniform(-1.5, 1.5), .05, Q.uniform(.7, 1.2)))
            lamps.append((bx - 2.3, by - 1.8, .9, 0))


# ---- the pier -------------------------------------------------------------
PIER = (0, -62, -94)


def pier(g):
    x, y0, y1 = PIER; z = 1.1; wood = ['#b08a62', '#a67f58', '#b9936a']
    n = 64
    for i in range(n):
        a = y0 + (y1 + .7 - y0) * i / n; b = y0 + (y1 + .7 - y0) * (i + 1) / n
        g.prism([(x - .9, b + .025), (x + .9, b + .025), (x + .9, a), (x - .9, a)], z - .1, z, wood[i * 5 % 3], base=True)
    g.prism([(x - .9, y0), (x + .9, y0), (x + .9, y0 + 3), (x - .9, y0 + 3)], -.02, z, '#c9bda6'); g.poly([(x - .9, y0 + 3, z), (x + .9, y0 + 3, z), (x + .9, y0 + 7, .04), (x - .9, y0 + 7, .04)][::-1], '#c9bda6')
    g.box(x, y1 - 1.6, 5.6, 4.6, z - .1, z, '#b08a62', base=True)
    for i in range(17):
        y = y0 - 1 - i * 2
        for s in (-1, 1): g.cyl(x + s * .75, y, .075, -.6, z - .1, '#6d543e', n=6)
        g.box(x, y, 1.9, .1, z - .24, z - .1, '#7a5f46')
    for px in (-2.5, 0, 2.5):
        for py in (.4, -1.6, -3.6): g.cyl(x + px, y1 + py, .09, -.6, z - .1, '#6d543e', n=6)
    rail = '#d9c6a6'
    def fence(ax, ay, bx, by):
        L = math.dist((ax, ay), (bx, by)); k = max(1, round(L / 1)); rot = math.atan2(by - ay, bx - ax)
        for i in range(k): g.box(ax + (bx - ax) * i / k, ay + (by - ay) * i / k, .05, .05, z, z + .42, rail, base=True)
        for zz in (.2, .4): g.box((ax + bx) / 2, (ay + by) / 2, L, .035, z + zz, z + zz + .035, rail, rot=rot, base=True)
    fence(x - .86, y0, x - .86, y1 + .7); fence(x + .86, y0, x + .86, y1 + .7)
    ex, ya, yb = 2.75, y1 + .7, y1 - 3.85
    fence(x - ex, ya, x - ex, yb); fence(x + ex, yb, x + ex, ya); fence(x - ex, yb, x + ex, yb); fence(x - .86, ya, x - ex, ya); fence(x + ex, ya, x + .86, ya)
    # bait shop at the end, porch light on
    g.box(x - 1.1, y1 - 1.1, 1.9, 1.6, z, z + .85, '#7fb0b5', HOUSE, bay=.45, floor=.8, cap=False); g.gable(x - 1.1, y1 - 1.1, 1.9, 1.6, z + .85, .55, '#e9e0d0', wall='#7fb0b5', over=.16); [g.poly([(x - 1.1 - 1.11, y1 - 1.1 + s * .96, z + .82), (x - 1.1 + 1.11, y1 - 1.1 + s * .96, z + .82), (x - 1.1 + 1.11, y1 - 1.1, z + 1.37), (x - 1.1 - 1.11, y1 - 1.1, z + 1.37)][::-1 if s < 0 else 1], '#cfc6b6') for s in (-1, 1)]
    g.box(x - 1.1, y1 - 1.96, .36, .05, z, z + .6, '#ffd89a', GLOW)
    lamps.append((x - 1.1, y1 - 2.5, z + 1, 5)); lamps.append((x + 1.6, y1 - 2.6, z + 1.2, 5))
    # lamp posts with bulbs strung between them
    last = {}
    for i in range(12):
        y = y0 - .6 - i * 2.8
        for s in (-1, 1):
            p = (x + s * .86, y); g.cyl(*p, .03, z, z + 1.75, '#3c4148', n=6); lamp(Matrix.Identity(4), *p, z + 1.8, 7)
            q = (*p, z + 1.72)
            if s in last: tube(g, sag(last[s], q, .3, 6), .008, '#3c3a38', 3); bulbs(last[s], q, .3, 6)
            last[s] = q
    for s in (-1, 1):
        for yy in (ya, yb):
            p = (x + s * ex, yy); g.cyl(*p, .03, z, z + 1.75, '#3c4148', n=6)
        a, b = (x + s * ex, ya, z + 1.72), (x + s * ex, yb, z + 1.72); tube(g, sag(a, b, .3, 8), .008, '#3c3a38', 3); bulbs(a, b, .3, 9)
        c = (x - s * ex, yb, z + 1.72); tube(g, sag(b, c, .35, 8), .008, '#3c3a38', 3)
    bulbs((x - ex, yb, z + 1.72), (x + ex, yb, z + 1.72), .35, 11)
    walks.append(([(x + .35, y0 - 1, z), (x + .35, y1 + 1, z)], 12))
    for i in range(9): people.append((x + Q.choice([-.6, .6]) * Q.uniform(.6, 1.1), Q.uniform(y1 + 1, y0), z, Q.uniform(0, 6)))
    for px, py in ((2.2, -2.8), (1.4, -3.2), (2.3, -.6), (-2.3, -3)): people.append((x + px, y1 + py, z, Q.uniform(0, 6)))


def build():
    beach, town = Geo('beach'), Geo('campus')
    phone, stands = gym(beach); wires, glass = booth(beach); pier(beach); campus(town); chula(town)
    return beach, town, phone, stands, wires, glass
