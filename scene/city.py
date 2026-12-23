"""Miniature San Diego. 1 unit = 10 m, z up, +y is roughly north-east (Coronado looking at downtown)."""
import math, random
from mathutils import Matrix
from geo import *

R = random.Random(619)
palms, trees, people, boats, lamps = [], [], [], [], []
D = random.Random(77)  # extra detail draws from its own numbers, so the city keeps its shape
cars, walks, surf = [], [], []  # parked cars; walking routes as (points, how many people)

ASPHALT, WALK, GRASS, DIRT = '#5a5a60', '#c9bfae', '#7d9150', '#b8a583'
CREAMS = ['#e9dcc6', '#e2cfb4', '#d9c3a6', '#f0e6d4', '#cfb79c', '#e6d8c9', '#d8a987', '#c98f6e']
GLASSES = ['#8fa9b5', '#7f9cab', '#9fb3b5', '#87a39f', '#a8b4bb', '#748f9f']
ROOFS = ['#b0a798', '#9d968b', '#bdb4a6', '#8e8a84']


def roof_kit(g, x, y, w, d, z, rot=0):
    """Parapet clutter so roofs don't read as blank lids."""
    for _ in range(R.randint(1, 3)):
        s = R.uniform(.15, .32)
        g.box(x + R.uniform(-.26, .26) * w, y + R.uniform(-.26, .26) * d, w * s, d * s, z, z + R.uniform(.12, .3), R.choice(ROOFS), rot=rot)


def tower(g, x, y, w, d, h, z=.06):
    kind = R.random()
    style = R.choice([GLASS, GLASS, PUNCH, RIBBON, CONDO])
    col = R.choice(GLASSES) if style == GLASS else R.choice(CREAMS)
    base = min(h * .22, 1.3)
    g.box(x, y, w * 1.12, d * 1.12, z, z + base, R.choice(CREAMS), RIBBON if R.random() < .5 else PUNCH, top=R.choice(ROOFS), bay=.5, floor=.45)
    if kind < .3 and h > 5:
        m = z + h * R.uniform(.62, .8)
        g.box(x, y, w, d, z + base, m, col, style, top=R.choice(ROOFS)); g.box(x, y, w * .74, d * .74, m, z + h, col, style, top=R.choice(ROOFS))
        w, d = w * .74, d * .74
    elif kind < .5:
        g.prism(chamfer(x, y, w, d, min(w, d) * .24), z + base, z + h, col, style, top=R.choice(ROOFS))
        w, d = w * .8, d * .8
    else:
        g.box(x, y, w, d, z + base, z + h, col, style, top=R.choice(ROOFS))
    roof_kit(g, x, y, w, d, z + h)
    detail_tower(g, x, y, w, d, z + base, z + h, style, kind)
    if h > 9 and R.random() < .5: g.cyl(x, y, .035, z + h, z + h + R.uniform(1, 1.9), '#d9d5cd', n=5, taper=.3)


def detail_tower(g, x, y, w, d, z0, z1, style, kind):
    # parapet, plant room and either balconies, fins or belt courses, depending on the facade
    k = D.random(); trim = D.choice(['#e8dfd0', '#cfc6b8', '#b9b2a6'])
    if kind >= .5:
        for sx, sy, ww, dd in ((0, -1, w, .07), (0, 1, w, .07), (-1, 0, .07, d - .14), (1, 0, .07, d - .14)): g.box(x + sx * (w / 2 - .035), y + sy * (d / 2 - .035), ww, dd, z1, z1 + .14, trim)
        if style == CONDO or (style == PUNCH and k < .45):
            f = z0 + .72
            while f < z1 - .3:
                for s in (-1, 1): g.box(x + s * w * .24, y - d / 2 - .09, w * .3, .18, f, f + .05, trim, base=True); g.box(x + s * w * .24, y - d / 2 - .17, w * .3, .02, f + .05, f + .17, '#9fb0b5', base=False)
                f += .72
        elif style == GLASS and k < .7:
            n = max(3, round(w / .5))
            for i in range(n + 1): g.box(x - w / 2 + w * i / n, y - d / 2 - .03, .035, .06, z0, z1, trim, cap=False)
        elif k < .6:
            for f in (.33, .66): zz = z0 + (z1 - z0) * f; g.box(x, y, w + .1, d + .1, zz, zz + .09, trim, base=True)
    if z1 > 5:
        g.box(x + w * .12, y + d * .1, w * .36, d * .34, z1, z1 + .42, '#a9a297'); g.cyl(x - w * .26, y + d * .18, .13, z1, z1 + .34, '#c9c3b8', n=8)
        if k < .25: g.cyl(x - w * .16, y - d * .16, .42, z1 + .02, z1 + .05, '#6b6f73', n=16); g.box(x - w * .16, y - d * .16, .06, .4, z1 + .05, z1 + .056, '#f1ece0')


def low(g, x, y, w, d, h, z=.06, rot=0):
    g.box(x, y, w, d, z, z + h, R.choice(CREAMS), R.choice([PUNCH, HOUSE, RIBBON]), top=R.choice(ROOFS), rot=rot, bay=.42, floor=.36)
    if w > .9: roof_kit(g, x, y, w, d, z + h, rot)


def house(g, x, y, rot, z=.08, s=1.):
    w, d, h = R.uniform(.95, 1.4) * s, R.uniform(.7, .95) * s, R.choice([.32, .36, .62]) * s
    wall = R.choice(['#f3e9d9', '#e8d6bd', '#dbe0db', '#efd9c4', '#e4b896', '#cfd8d8', '#f5f0e6'])
    g.box(x, y, w, d, z, z + h, wall, HOUSE, rot=rot, bay=.34, floor=.33, cap=False)
    rise = R.uniform(.24, .36) * s; roof = R.choice(['#b5654a', '#a85a42', '#c1765a', '#7d6a60', '#8b7f74'])
    g.gable(x, y, w, d, z + h, rise, roof, rot, wall=wall)
    # front door with a step, garage, chimney, drive, hedge and now and then a pool
    old = g.m; g.m = old @ Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rot, 4, 'Z'); f = -d / 2
    g.box(-w * .1, f - .012, .13 * s, .02, z, z + .24 * s, D.choice(['#7a3b2e', '#2f5d6b', '#3c5a45', '#c08a3e', '#4a3a56'])); g.box(-w * .1, f - .07, .2 * s, .13, z - .02, z + .025, '#cfc6b8')
    if D.random() < .7: g.box(w * .28, f - .012, .32 * s, .02, z, z + .23 * s, '#e9e4da'); g.box(w * .28, f - .3, .34 * s, .56, z - .04, z + .006, '#c4bbab')
    if D.random() < .55: g.box(-w * .28, d * .16, .1 * s, .1 * s, z + h, z + h + rise + .1, '#a9705a')
    if D.random() < .5: g.box(-w * .36, f - .1, .3 * s, .09, z - .02, z + .1, '#5f7d3c')
    if D.random() < .22: g.prism(rounded(w * .1, d / 2 + .3, .5, .26, .1, 3), z - .05, z + .012, '#e6dfd2'); g.poly([(p[0], p[1], z + .016) for p in rounded(w * .1, d / 2 + .3, .42, .19, .08, 3)], '#3fb3c4')
    g.m = old


# ---- downtown -------------------------------------------------------------
def downtown():
    g = Geo('city')
    shore = [(-130, 47), (-62, 47), (-58, 44.5), (-24, 43.2), (-20, 41.5), (13, 41), (33, 40), (44, 41.5), (62, 34), (90, 18), (130, 2)]
    land = shore + [(130, 135), (-130, 135)]
    g.poly([(x, y, 0) for x, y in land], ASPHALT)
    for a, b in zip(shore, shore[1:]): g.wall(a, b, -.5, 0, '#a9a090')

    def shore_y(x):
        for (x0, y0), (x1, y1) in zip(shore, shore[1:]):
            if x0 <= x <= x1: return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
        return 40

    # promenade
    for x in range(-60, 40, 4):
        a, b = shore_y(x) + .15, shore_y(x + 4) + .15
        g.prism([(x, a), (x + 4, b), (x + 4, b + .7), (x, a + .7)], 0, .06, WALK)
        g.prism([(x, a + .75), (x + 4, b + .75), (x + 4, b + 2.1), (x, a + 2.1)], 0, .05, GRASS)
        for k in range(3): palms.append((x + .5 + k * 1.3, a + 1.2 + R.uniform(-.2, .2), .05, R.uniform(.9, 1.35)))
        if R.random() < .7: people.append((x + R.uniform(0, 3), a + .4, .06, R.uniform(0, 6.28)))
        g.cyl(x + 2, a + .62, .025, .06, 1, '#4a4a50', n=5); lamps.append((x + 2, a + .62, 1.08, 0))

    for x in range(-60, 60): g.box(x, 46.6 if x < 34 else 46.6, .5, .05, 0, .012, '#e9dfc8')
    landmarks(g); ballpark(g); tall_ship(g)
    walks.append(([(x, shore_y(x) + .5, .06) for x in range(-58, 38, 6)], 46))

    taken = [(-26.5, 67, -21.5, 73), (-19, 64, -15, 68), (-8, 44, 11, 52), (13, 43, 33, 47.5), (0, 75, 5.5, 79.5), (17.4, 55, 24, 58)]
    out = g
    for bx in range(-90, 100, 6):
        for by in range(48, 128, 5):
            g = out; x, y = bx + 2.5, by + 2.3
            if y - 2.6 < shore_y(max(-129, min(129, x))) + 1.6: continue
            if abs(x - 36) < 3.4 and y < 56: continue  # bridge landing
            # SDSU goes here: the block still uses up its random numbers, so downtown never changes shape
            if (x < -60 and 56 < y < 98) or (38 < x < 53 and 52 < y < 66): g = Geo('spare')
            hit = any(a < x + 2.4 and x - 2.4 < c and b < y + 1.9 and y - 1.9 < d for a, b, c, d in taken)
            dist = math.hypot((x + 1) / 1.5, (y - 65) * 1.15)
            park = not hit and R.random() < (.05 if dist < 30 else .1)
            g.box(x, y, 5, 4, 0, .06, GRASS if park else WALK)
            for s in (-1, 1):
                for k in range(3):
                    if R.random() < .55: (palms if R.random() < .45 else trees).append((x - 2 + k * 2, y + s * 1.86, .06, R.uniform(.55, 1)))
            if hit: continue
            if park:
                for _ in range(9): trees.append((x + R.uniform(-2, 2), y + R.uniform(-1.6, 1.6), .06, R.uniform(.8, 1.4)))
                continue
            if dist < 23:
                n = R.choice([1, 2, 2]); H = 14.5 * math.exp(-(dist / 21) ** 2)
                for i in range(n):
                    w = 3.4 if n == 1 else 1.95
                    tower(g, x + (0 if n == 1 else (i - .5) * 2.4), y, w * R.uniform(.72, 1), R.uniform(2, 2.9), max(1.8, H * R.uniform(.5, .95)))
            elif dist < 40:
                for i in range(2):
                    for j in range(2):
                        if R.random() < .9: low(g, x + (i - .5) * 2.4, y + (j - .5) * 1.85, R.uniform(1.5, 2.1), R.uniform(1.2, 1.6), R.choice([.7, 1.05, 1.4, 2.1, 3.2 if R.random() < .4 else 1.4]))
            elif y < 108:
                for i in range(3):
                    for j in range(2):
                        if R.random() < .85: low(g, x + (i - 1) * 1.6, y + (j - .5) * 1.9, R.uniform(.9, 1.35), R.uniform(.9, 1.4), R.choice([.36, .4, .72]))
            if dist < 36 and not (x < -58 and 54 < y < 100):  # crosswalks, lane lines and parked cars round each block
                for k in range(5): out.box(x - 2.1 + k * .16, y - 2.25, .08, .34, 0, .012, '#e9e4d8'); out.box(x - 2.75, y - 1.75 + k * .16, .34, .08, 0, .012, '#e9e4d8')
                for k in range(4): out.box(x - 1 + k * .95, y - 2.48, .34, .025, 0, .012, '#e9c46a')
                for k in range(3): out.box(x - 2.98, y - .7 + k * .95, .025, .34, 0, .012, '#e9c46a')
                for k in range(5):
                    if D.random() < .5: cars.append((x - 1.2 + k * .78, y - 2.13, .012, D.choice([0, math.pi])))
            if dist < 60: lamps.append((x - 2.35, y - 1.85, .95, 0 if (bx // 6 + by // 5) % 2 else 2))
    palms[:] = [p for p in palms if not (p[0] < -58 and 54 < p[1] < 100)]; trees[:] = [p for p in trees if not (p[0] < -58 and 54 < p[1] < 100)]; lamps[:] = [p for p in lamps if not (p[0] < -58 and 54 < p[1] < 100)]
    inpark = lambda p: 37.5 < p[0] < 52.5 and 51 < p[1] < 65.5 and len(p) == 4 and p[2] < 1.2 and p[-1] != 9
    for l in (palms, trees, lamps): l[:] = [p for p in l if not inpark(p)]
    cars[:] = [p for p in cars if not inpark(p)]
    return out


def ballpark(g):
    # Petco Park: a horseshoe of stands round a real diamond, with the brick warehouse in left field
    cx, cy, n = 45, 58.4, 30
    g.prism(ring(cx, cy, 7, 6.4, 40), 0, .05, WALK); g.poly([(*p, .07) for p in ring(cx, cy, 4.3, 3.9, 36)], GRASS)
    g.poly([(*p, .078) for p in [(cx, cy - 3.3), (cx + 1.75, cy - 1.5), (cx + 1.2, cy - .3), (cx, cy + .15), (cx - 1.2, cy - .3), (cx - 1.75, cy - 1.5)]], '#b98d63')
    g.poly([(*p, .086) for p in [(cx, cy - 2.75), (cx + 1.1, cy - 1.65), (cx, cy - .55), (cx - 1.1, cy - 1.65)]], GRASS); g.poly([(*p, .092) for p in ring(cx, cy - 1.65, .17, .17, 10)], '#c79a6e')
    for bx, by in ((0, -2.75), (1.1, -1.65), (0, -.55), (-1.1, -1.65)): g.box(cx + bx, cy + by, .09, .09, .08, .1, '#fbf7ee', rot=.78)
    for i in range(7): g.poly([(*p, .074) for p in rect(cx - 3 + i, cy + 1.7, .5, 3 - abs(i - 3) * .45)], '#8ba05a')
    a0, a1 = math.radians(-212), math.radians(32); seats = ['#2c3f66', '#35507f']
    for tier, (r0, r1, z0, z1) in enumerate(((4.4, 5.5, .15, 1), (5.4, 6.4, 1.35, 2.3), (6.1, 7, 2.6, 3.7))):
        lo = a0 + (.3 if tier == 2 else 0); hi = a1 - (.3 if tier == 2 else 0); m = n - tier * 2
        for i in range(m):
            a, b = lo + (hi - lo) * i / m, lo + (hi - lo) * (i + 1) / m; e = lambda r, t, z: (cx + r * math.cos(t), cy + r * .92 * math.sin(t), z)
            for k in range(3):
                u0, u1 = k / 3, (k + 1) / 3; r = lambda u: r0 + (r1 - r0) * u; z = lambda u: z0 + (z1 - z0) * u
                g.poly([e(r(u0), a, z(u0)), e(r(u1), a, z(u1)), e(r(u1), b, z(u1)), e(r(u0), b, z(u0))], seats[(i // 2 + k) % 2] if i % 6 else '#d8cdb8')
            g.poly([e(r1, a, max(0, z0 - .5)), e(r1, b, max(0, z0 - .5)), e(r1, b, z1 + .12), e(r1, a, z1 + .12)], '#d9c3a0', PUNCH, [(i, 0), (i + 1, 0), (i + 1, 2), (i, 2)])
            g.poly([e(r0, b, max(0, z0 - .3)), e(r0, a, max(0, z0 - .3)), e(r0, a, z0), e(r0, b, z0)], '#efe6d6')
            g.poly([e(r1 - .02, b, z1), e(r1 - .02, a, z1), e(r1 - .02, a, z1 + .12), e(r1 - .02, b, z1 + .12)], '#efe6d6')
            if tier: g.poly([e(r0, a, z0 - .3), e(r0, b, z0 - .3), e(r1, b, z0 - .5), e(r1, a, z0 - .5)], '#cdbb9e')
    for t in (-200, -160, -115, -65, -20, 20):  # light towers
        t = math.radians(t); x, y = cx + 7.1 * math.cos(t), cy + 6.5 * math.sin(t); g.cyl(x, y, .07, 0, 5.6, '#e9e2d4', n=6, taper=.6)
        r = math.atan2(cy - y, cx - x) + math.pi / 2; g.box(x, y, 1.3, .1, 5.5, 6.2, '#fff6e0', GLOW, rot=r, base=True); lamps.append((x, y, 5.9, 9))
    g.box(cx - 5.3, cy + 4.9, 2.2, 1.6, .05, 2.5, '#a4583f', PUNCH, bay=.36, floor=.42, top='#8e8a84')
    g.box(cx + 2.6, cy + 5.4, 3, .3, .6, 2.6, '#1d2230', base=True); g.box(cx + 2.6, cy + 5.24, 2.7, .02, .8, 2.4, '#5f8fe0', GLOW)
    for s in (-1, 1): g.box(cx + 2.6 + s * 1.1, cy + 5.4, .12, .12, 0, .6, '#3c4148')


def tall_ship(g):
    # Star of India on the Embarcadero
    x, y, z = -47, 44.3, 0; hull, deck, spar = '#2b2f36', '#b59d80', '#8b6a48'
    pts = lambda k, e: [(x - 3.1 * e, y - .1 * k), (x - 2.6 * e, y - .42 * k), (x + 1.6, y - .5 * k), (x + 3 * e, y - .06), (x + 3 * e, y + .06), (x + 1.6, y + .5 * k), (x - 2.6 * e, y + .42 * k), (x - 3.1 * e, y + .1 * k)]
    lo, hi = pts(.6, .93), pts(1, 1)
    for i in range(8): j = (i + 1) % 8; g.poly([(*lo[i], -.4), (*lo[j], -.4), (*hi[j], .62), (*hi[i], .62)], hull)
    g.poly([(*p, .62) for p in hi], deck); g.box(x - .4, y, 4.6, 1.02, .4, .46, '#efe6d6', cap=False); g.box(x - 1.9, y, .9, .5, .62, .86, '#efe6d6'); g.box(x + .6, y, .7, .4, .62, .8, '#a67f58')
    for mx, h in ((-1.9, 4.3), (0, 5.4), (1.8, 5)):
        g.cyl(x + mx, y, .05, .62, h, spar, n=6, taper=.4)
        for k, w in ((.42, 1.5), (.62, 1.2), (.8, .85)):
            if mx == -1.9 and k < .5: continue
            zz = .62 + (h - .62) * k; g.box(x + mx, y, .04, w, zz, zz + .04, spar, base=True); g.box(x + mx, y, .07, w * .94, zz - .08, zz, '#efe6d2', base=True)
    for a, b in (((x + 3, y, .7), (x + 4.3, y, 1.25)),): 
        for s in (-1, 1): g.poly([(a[0], y + s * .02, a[2] - .08), (b[0], y + s * .01, b[2] - .03), (b[0], y + s * .01, b[2]), (a[0], y + s * .02, a[2])][::-s], spar)
    mast = [(x + 4.3, 1.25), (x + 1.8, 5), (x, 5.4), (x - 1.9, 4.3), (x - 3.1, .7)]
    for (ax, az), (bx, bz) in zip(mast, mast[1:]):
        for s in (-1, 1): g.poly([(ax, y + s * .008, az), (bx, y + s * .008, bz), (bx, y + s * .008, bz + .022), (ax, y + s * .008, az + .022)][::-1 if s < 0 else 1], '#3a3532')
        for k in range(1, 5): lamps.append((ax + (bx - ax) * k / 5, y, az + (bz - az) * k / 5, 1))


def landmarks(g):
    # One America Plaza: chamfered shaft with a sharp folded crown
    x, y = -17, 66
    g.box(x, y, 4.4, 4, .06, 1, '#d8ccb8', RIBBON, floor=.4)
    fp = chamfer(x, y, 3.1, 3.1, .75)
    g.prism(fp, 1, 13.2, '#8a98a2', RIBBON, cap=False, bay=.4, floor=.33)
    up = g.prism(fp, 13.2, 14.4, '#a3adb2', GLASS, taper=.72, cap=False)
    g.cone(up, 14.4, 17.2, '#b9c0c2')
    # Emerald Plaza: bundled hexagons
    for dx, dy, h in ((0, 0, 14), (1.55, .1, 12.8), (-1.55, -.1, 11.6), (.8, 1.35, 13.2), (-.8, 1.35, 10.6), (.8, -1.35, 10), (-.8, -1.35, 12)):
        fp = ring(-24 + dx, 70 + dy, .92, .92, 6, math.pi / 6)
        g.prism(fp, .06, h, '#6f9c8c', GLASS, top='#9fc4b2', bay=.45)
        g.prism(ring(-24 + dx, 70 + dy, .8, .8, 6, math.pi / 6), h, h + .14, '#7fd0a8')
    # Manchester Grand Hyatt: two pale slabs with green mansards
    for hx, hy, h in ((-6, 49, 14.2), (-2, 51, 13)):
        fp = chamfer(hx, hy, 2.5, 2.1, .5)
        g.box(hx, hy, 3.6, 3, .06, 1.1, '#efe3d0', PUNCH)
        g.prism(fp, 1.1, h, '#f1e4d0', PUNCH, cap=False, bay=.34, floor=.31)
        up = g.prism(fp, h, h + 1.2, '#5e8f7e', taper=.62, cap=False)
        g.prism(up, h + 1.2, h + 1.6, '#4f7f70', taper=.3)
    # Marriott Marquis: twin curved blades
    for mx, flip in ((4, 1), (8.6, -1)):
        n = 12
        arc = [(-2 + 4 * i / n, -.75 * math.cos((i / n - .5) * math.pi)) for i in range(n + 1)]
        back = [(u, v * .25 + 1.15) for u, v in reversed(arc)]
        c, s = math.cos(.55 * flip), math.sin(.55 * flip)
        fp = [(mx + u * c - v * s, 48.6 + u * s + v * c) for u, v in arc + back]
        for i, h in ((0, 9.6), (1, 10.7)):
            k = 1 - i * .3
            f = [(mx + (px - mx) * k, 48.6 + (py - 48.6) * k) for px, py in fp]
            g.prism(f, .06 if i == 0 else 9.6, h, '#a7b7bf', RIBBON, top='#c5beb2', floor=.3)
    # Convention Center: long stepped terraces under white sails
    g.box(23, 45.4, 20, 4.2, .06, 1.1, '#e7dfd1', RIBBON, bay=.6, floor=.5)
    g.box(23, 45.9, 19, 3, 1.1, 1.8, '#ded5c6', GLASS, bay=.5)
    for i in range(28): g.cyl(13.6 + i * .7, 43.2, .12, .06, 1.35, '#efe8dc', n=8)
    for i in range(6):
        sx = 17.2 + i * 2.3
        for (za, ka), (zb, kb) in zip(((1.95, 1), (2.3, .55), (2.8, .25)), ((2.3, .55), (2.8, .25), (3.7, .04))):
            fa, fb = rect(sx, 46, 2.26 * ka, 3 * ka), rect(sx, 46, 2.26 * kb, 3 * kb)
            for q in range(4):
                a, b = q, (q + 1) % 4
                g.poly([(*fa[a], za), (*fa[b], za), (*fb[b], zb), (*fb[a], zb)], '#fbf7ed')
    # Symphony Towers
    g.box(3, 77.5, 4.6, 3.4, .06, 1.6, '#cbb39a', RIBBON)
    g.box(2.2, 77.5, 2.8, 2.9, 1.6, 14.4, '#b98f77', RIBBON, floor=.33); g.box(2.2, 77.5, 2, 2.1, 14.4, 15.2, '#a67f69', GLASS)
    # Harbor Club: round-shouldered pair
    for hx in (18.8, 22.4):
        g.cyl(hx, 56.5, 1.35, .06, 11.6, '#e9ddcc', CONDO, n=20, bay=.42, top='#cfc6b8')
        g.cyl(hx, 56.5, .95, 11.6, 12.5, '#d9cdbb', GLASS, n=16)
        for k in range(12):  # crown arch
            a, b = math.pi * k / 12, math.pi * (k + 1) / 12
            pa, pb = (hx + .95 * math.cos(a), 12.5 + 1.0 * math.sin(a)), (hx + .95 * math.cos(b), 12.5 + 1.0 * math.sin(b))
            for sgn in (-1, 1):
                p = [(pa[0], 56.5 + sgn * .12, 12.5), (pa[0], 56.5 + sgn * .12, pa[1]), (pb[0], 56.5 + sgn * .12, pb[1]), (pb[0], 56.5 + sgn * .12, 12.5)]
                g.poly(p if sgn == -1 else p[::-1], '#e9ddcc')
            g.poly([(pb[0], 56.38, pb[1]), (pa[0], 56.38, pa[1]), (pa[0], 56.62, pa[1]), (pb[0], 56.62, pb[1])], '#cfc2ae')
    # USS Midway at Navy Pier
    mx, y0, y1 = -36, 21, 42.5
    grey, deck = '#8d9498', '#5d6165'
    g.box(mx - 3.2, 33, 1.9, 22, -.4, .12, '#aaa193')
    hull = [(mx, y0), (mx + 1.1, y0 + 3.5), (mx + 1.25, y1 - 1), (mx + .9, y1), (mx - .9, y1), (mx - 1.25, y1 - 1), (mx - 1.1, y0 + 3.5)]
    g.prism([(mx + (a - mx) * .8, b) for a, b in hull], -.5, .7, grey, cap=False)
    fd = [(mx - .9, y0 + .3), (mx + 1, y0 + .3), (mx + 1.7, y0 + 7), (mx + 2, y1 - 6), (mx + 1.5, y1), (mx - 1.6, y1), (mx - 2.5, y1 - 6), (mx - 2.3, y0 + 8)]
    g.prism(fd, .95, 1.12, deck); g.prism([(mx + (a - mx) * .72, b * .96 + 1.3) for a, b in fd], .6, .95, '#6d7478')
    for yy in range(int(y0) + 2, int(y1) - 1, 2): g.box(mx - .1, yy, .07, 1.1, 1.12, 1.135, '#e8e4da')
    g.box(mx + 1.45, y1 - 9, .75, 3.1, 1.12, 2.1, grey, PUNCH); g.box(mx + 1.45, y1 - 9.3, .6, 1.7, 2.1, 2.7, grey, RIBBON)
    g.cyl(mx + 1.45, y1 - 9, .07, 2.7, 4.6, grey, n=6); g.box(mx + 1.45, y1 - 9, .9, .06, 3.6, 3.68, grey)
    for k in range(11):
        px, py, a = mx + R.choice([-1.6, -.9, 1.1]), y0 + 3 + k * 1.55, R.uniform(-.6, .6)
        if px > mx and 30 < py < 36: px = mx - 1.2
        g.box(px, py, .11, .8, 1.16, 1.3, '#d9dcdc', rot=a); g.box(px, py, .75, .2, 1.2, 1.24, '#c3c8ca', rot=a)
    # Harbour piers and marina
    for px, ln in ((-12, 5), (-1, 3.5)): g.box(px, 41.5 - ln / 2, .9, ln, -.4, .1, '#b59d80')
    for i in range(5):
        dx = 4.5 + i * 2
        g.box(dx, 37.8, .16, 5.2, -.1, .05, '#c8b496')
        for j in range(8):
            for s in (-1, 1):
                if R.random() < .85: boats.append((dx + s * .48, 35.6 + j * .62, 0, R.choice([0, math.pi]) + math.pi / 2, R.uniform(.62, .8), 0))


# ---- Coronado foreground --------------------------------------------------
LAPTOP = (3.2, -29.5)


def coronado():
    g = Geo('fore')
    shore = [(-72, -33), (-60, -26), (-22, -22.8), (-9, -24.4), (12, -24), (24, -25.6), (44, -24), (58, -28)]
    beach = [(66, -40), (60, -52), (42, -63), (24, -70), (-20, -70.5), (-46, -62), (-68, -50), (-76, -40)]
    g.poly([(x, y, 0) for x, y in reversed(shore + beach)], GRASS)
    # Coronado Beach: dry sand, then wet sand sliding under the surf
    mid = lambda k: [(cx * k, -42 + (cy + 42) * k) for cx, cy in [(58, -28)] + beach + [(-72, -33)]]
    a, b, c = mid(1), mid(1.09), mid(1.16)
    surf[:] = [mid(1.085), mid(1.3)]
    inner = [(56, -30), (61, -40), (55, -49), (39, -56.6), (23, -58), (-20, -58.3), (-44, -54.8), (-62, -46.8), (-69, -39), (-68, -34)]
    for i in range(len(a) - 1):
        for p, q, z0, z1, col in ((inner, a, .03, .03, '#ecd6ac'), (a, b, .03, -.04, '#ecd6ac'), (b, c, -.04, -.3, '#cbb08a')):
            g.poly([(*p[i], z0), (*q[i], z1), (*q[i + 1], z1), (*p[i + 1], z0)][::-1], col)
    for a, b in zip(shore, shore[1:]): g.wall(b, a, -.5, 0, '#b3a58e')
    for i in range(170):  # riprap
        x = R.uniform(-40, 40)
        y = next(y0 + (y1 - y0) * (x - x0) / (x1 - x0) for (x0, y0), (x1, y1) in zip(shore, shore[1:]) if x0 <= x <= x1)
        g.box(x, y + R.uniform(0, .35), R.uniform(.2, .45), R.uniform(.2, .4), -.4, R.uniform(-.12, .1), R.choice(['#a89a86', '#97897a', '#b8ab98']), rot=R.uniform(0, 3))
    # path, plaza and road
    path = [(-60, -26.4), (-22, -25.2), (-9, -26.6), (12, -26.3), (24, -27.8), (60, -28)]
    for (x0, y0), (x1, y1) in zip(path, path[1:]): g.prism([(x0, y0 - .35), (x1, y1 - .35), (x1, y1 + .35), (x0, y0 + .35)], 0, .03, '#d9cdb8')
    walks.append(([(x, y, .03) for x, y in path[:-1]], 26))
    lx, ly = LAPTOP
    g.prism(ring(lx, ly, 4.4, 3.5, 40), 0, .05, '#d8c9b0'); g.prism(ring(lx, ly, 3.9, 3.0, 40), .05, .09, '#e6dac5')
    g.prism([(lx - .5, ly + 2.9), (lx + .5, ly + 2.9), (lx + .5, ly + 3.3), (lx - .5, ly + 3.3)], 0, .052, '#d9cdb8')
    g.box(-4, -37.6, 124, 1.8, 0, .03, ASPHALT)
    for x in range(-60, 60): g.box(x, -37.6, .5, .035, .03, .04, '#e9dfc8')
    for s in (-1, 1): g.box(-4, -37.6 + s * 1.15, 124, .42, 0, .05, WALK)
    for x in range(-58, 60, 3):
        if not -1 < x < 8: palms.append((x + R.uniform(-.4, .4), -36.1, .04, R.uniform(1.1, 1.55)))
        if abs(x - lx) > 7: palms.append((x + R.uniform(-1, 1), -25.4 + R.uniform(-1, .4), 0, R.uniform(.9, 1.5)))
    for px, py, s in ((-3.6, -27, 1.55), (-4.9, -28.6, 1.25), (9.4, -27.4, 1.6), (10.7, -29.4, 1.35), (8.8, -31.2, 1.1), (-3.2, -32.2, 1.2), (12.6, -26.9, 1.5), (-7, -26.8, 1.4)): palms.append((px, py, 0, s))
    for _ in range(70):
        x, y = R.uniform(-50, 50), R.uniform(-35.6, -28.6)
        if abs(x - lx) > 7.5: trees.append((x, y, 0, R.uniform(.7, 1.5)))
    for px, py in ((-.6, -32.3), (.1, -32.6), (1.5, -33), (4.6, -32.7), (4.9, -32.5), (7.1, -31.5), (-.9, -30.2), (7.3, -28.4), (-6, -26.7), (14, -26.5), (19, -27.3), (-13, -26.2), (6.7, -33.4)): people.append((px, py, .06, math.atan2(ly - py, lx - px)))
    for bx in (-2.4, 8.6): g.box(bx, -27.4, .55, .18, .1, .16, '#9a7350'); g.box(bx, -27.5, .55, .04, .16, .32, '#9a7350')
    # neighbourhood either side
    for side in (-1, 1):
        for x in range(16, 72, 2):
            for y in (-31.5, -34.2):
                if R.random() < .8 and not (side == 1 and 24 < x < 34): house(Geo('spare') if side == -1 and 17 < x < 41 else g, side * x + R.uniform(-.2, .2), y + R.uniform(-.3, .3), R.uniform(-.08, .08) + R.choice([0, math.pi / 2]))
    for x in range(-64, 58, 2):
        for y in (-40, -43, -46, -49, -52, -55):
            if abs(x) > 64 - (-y - 40) * 1.6 or (abs(x + 8) < 11 and y < -48) or R.random() > .82: continue
            house(g, x, y + R.uniform(-.3, .3), R.uniform(-.08, .08))
            if R.random() < .4: (palms if R.random() < .5 else trees).append((x + 1, y - 1.2, 0, R.uniform(.7, 1.4)))
    clear = lambda p: not (-41 < p[0] < -17 and -35.2 < p[1] < -23.6)  # room for the phone booth
    palms[:] = [p for p in palms if clear(p)]; trees[:] = [p for p in trees if clear(p)]
    for x in range(-58, 60, 6): g.cyl(x + 1.5, -38.95, .03, .05, 1.15, '#4a4a50', n=5); lamps.append((x + 1.5, -38.95, 1.25, 0))
    for x in range(-56, 58, 8):
        for y in (-41.6, -47.6, -53.6):
            if abs(x) < 60 - (-y - 40) * 1.6 and not (abs(x + 8) < 11 and y < -47): lamps.append((x, y, .9, 0))
    for x in range(-34, 36, 6):
        if abs(x - 3) > 6 and abs(x + 28) > 3: g.cyl(x, -27.6, .03, 0, 1.1, '#4a4a50', n=5); lamps.append((x, -27.6, 1.2, 0))
    hotel(g, -8, -53.5)
    # ferry landing
    g.box(-17, -20.6, 1.1, 5.2, -.3, .12, '#b59d80'); g.box(-17, -18, 3, 1.6, -.3, .12, '#b59d80')
    g.box(-17, -18, 1.4, 1, .12, .62, '#efe6d6', HOUSE, cap=False); g.cone(rect(-17, -18, 1.9, 1.5), .62, 1.15, '#a85a42')
    for i in range(6): boats.append((-21.5 + i * 1.1, -18.5 + R.uniform(-.4, .4), 0, math.pi / 2 + R.uniform(-.3, .3), .8, 0))
    return g


def hotel(g, x, y):
    """Hotel del Coronado: white Victorian wings, red roofs and the big turret."""
    white, red = '#f7f1e6', '#b4473a'
    for dx, dy, w, d, h in ((0, 2.2, 15, 2.2, 1.5), (-6.6, -.6, 2.2, 5, 1.5), (6.6, -.6, 2.2, 5, 1.5), (0, -2.6, 9, 1.8, 1.1)):
        g.box(x + dx, y + dy, w, d, .03, h, white, PUNCH, cap=False, bay=.36, floor=.36)
        if w > d: g.gable(x + dx, y + dy, w, d, h, .85, red, wall=white)
        else: g.gable(x + dx, y + dy, d, w, h, .85, red, rot=math.pi / 2, wall=white)
        n = int(max(w, d) / 1.6)
        for i in range(n):
            u = (i + .5) / n - .5; q = (x + dx + (u * w if w > d else 0), y + dy + (u * d if d > w else 0))
            g.box(*q, .42, .42, h + .3, h + .98, white, HOUSE, cap=False, bay=.4, floor=.4); g.cone(rect(*q, .56, .56), h + .98, h + 1.4, red)
    tx, ty = x - 6.4, y - 3.6
    g.cyl(tx, ty, 1.7, .03, 1.9, white, PUNCH, n=20, bay=.36, floor=.36); up = g.prism(ring(tx, ty, 1.9, 1.9, 20), 1.9, 3.5, red, taper=.36, cap=False)
    g.prism(ring(tx, ty, .62, .62, 14), 3.5, 3.95, white, HOUSE, bay=.28, floor=.4); g.cone(ring(tx, ty, .78, .78, 14), 3.95, 5, red); g.cyl(tx, ty, .02, 5, 5.7, white, n=4)
    for dx, dy in ((7.2, 2.4), (1.5, 2.6)): g.cyl(x + dx, y + dy, .6, .03, 2.7, white, HOUSE, n=12, bay=.3, floor=.36); g.cone(ring(x + dx, y + dy, .74, .74, 12), 2.7, 3.7, red)
    # the hotel's white lights, strung along every eave
    line = lambda a, b, n: lamps.extend((a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, a[2] + (b[2] - a[2]) * i / n, 1) for i in range(n + 1))
    line((x - 7.5, y + 1.05, 1.55), (x + 7.5, y + 1.05, 1.55), 34); line((x - 4.5, y - 3.55, 1.15), (x + 4.5, y - 3.55, 1.15), 22)
    for sx in (-7.75, 7.75): line((x + sx, y - 3.1, 1.55), (x + sx, y + 1.9, 1.55), 12)
    for k in range(24): a = k * math.pi / 12; lamps.append((tx + 1.95 * math.cos(a), ty + 1.95 * math.sin(a), 1.95, 1))
    for k in range(8):
        a = k * math.pi / 4 + .2
        for u in (.3, .6, .9): lamps.append((tx + 1.92 * (1 - .64 * u) * math.cos(a), ty + 1.92 * (1 - .64 * u) * math.sin(a), 1.98 + 1.6 * u, 1))
    for dx, dy, z in ((-4, -5.2, .9), (0, -5.2, .9), (4, -5.2, .9), (-6.4, -6.2, 1.1), (7, -4.6, .9)): lamps.append((x + dx, y + dy, z, 5))


def laptop():
    """A 50 m laptop parked on the grass. Built facing -y."""
    g = Geo('laptop'); lx, ly = LAPTOP
    alu, dark = '#c9c6c1', '#2a2b2f'
    base = Matrix.Translation((lx, ly, .09)) @ Matrix.Rotation(-.16, 4, 'Z')
    g.m = base
    g.prism(rounded(0, 0, 5.4, 3.7, .28), .03, .2, alu); g.prism(rounded(0, 0, 5.2, 3.5, .2), 0, .03, dark, cap=False)
    g.poly([(p[0], p[1], .203) for p in rounded(0, .42, 4.7, 1.86, .06, 3)], '#1b1c1f')
    rows = [([1] * 14, 1.18, .2), ([1] * 13 + [1.5], .84, .3), ([1.5] + [1] * 12 + [1], .52, .3), ([1.8] + [1] * 11 + [1.7], .2, .3), ([2.3] + [1] * 10 + [2.2], -.12, .3), ([1, 1, 1, 1.3, 5.4, 1.3, 1, 1, 1, 1], -.42, .26)]
    for keys, y, d in rows:
        unit = 4.6 / sum(keys); x = -2.3
        for k in keys:
            w = k * unit; g.prism(rounded(x + w / 2, y, w - .045, d - .045, .03, 2), .203, .235, '#36383d'); x += w
    g.poly([(p[0], p[1], .204) for p in rounded(0, -1.15, 1.9, 1.05, .08, 4)], '#b9b6b1')
    # lid: local xy is the screen plane, z faces the viewer
    lid = base @ Matrix.Translation((0, 1.78, .2)) @ Matrix.Rotation(math.radians(90 - 14), 4, 'X')
    g.m = lid
    outer = rounded(0, 1.75, 5.4, 3.5, .28)
    g.prism(outer, -.1, 0, alu, top='#0b0b0d')
    g.poly([(p[0], p[1], -.1) for p in reversed(outer)], alu)
    # a setting sun on the back, lit after dark
    for shape in ([(.5 * math.cos(a), 1.72 + .5 * math.sin(a)) for a in [math.pi * k / 20 for k in range(21)]], rect(0, 1.6, 1, .09), rect(0, 1.42, .66, .09), rect(0, 1.24, .32, .09)):
        g.poly([(p[0], p[1], -.104) for p in reversed(shape)], '#ffe2b0', GLOW)
    w, h = 5.12, 3.2
    scr = [lid @ Vector((u, v, .012)) for u, v in ((-w / 2, 1.78 - h / 2), (w / 2, 1.78 - h / 2), (w / 2, 1.78 + h / 2), (-w / 2, 1.78 + h / 2))]
    g.m = Matrix.Identity(4)
    return g, [tuple(p) for p in scr]


# ---- Coronado Bridge ------------------------------------------------------
P = [(36, 47), (49, 28), (49, -2), (30, -33.5)]


def bridge_at(t):
    a, b, c, d = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3
    x = a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0]; y = a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]
    s = lambda v: (lambda k: k * k * (3 - 2 * k))(max(0, min(1, v)))
    return x, y, .12 + 6 * min(s(t / .42), s((1 - t) / .42))


def bridge():
    g = Geo('bridge'); n = 150; W = .92
    blue, conc = '#4f86b0', '#cfc6b6'
    pts = [bridge_at(i / n) for i in range(n + 1)]; nor = []
    for i in range(n + 1):
        a, b = pts[max(0, i - 1)], pts[min(n, i + 1)]; L = math.hypot(b[0] - a[0], b[1] - a[1])
        nor.append((-(b[1] - a[1]) / L, (b[0] - a[0]) / L))

    def strip(o0, z0, o1, z1, col, i, j=None):
        j = j or i + 1
        def p(k, o, z): return (pts[k][0] + nor[k][0] * o, pts[k][1] + nor[k][1] * o, pts[k][2] + z)
        g.poly([p(i, o0, z0), p(i, o1, z1), p(j, o1, z1), p(j, o0, z0)], col)
    for i in range(n):
        strip(W, 0, -W, 0, '#66666b', i)                                   # road
        for s in (1, -1):
            a, b = s * W, s * (W + .07)
            strip(*((b, .13, a, .13) if s > 0 else (a, .13, b, .13)), conc, i)
            strip(*((a, .13, a, 0) if s > 0 else (a, 0, a, .13)), conc, i)
            strip(*((b, -.1, b, .13) if s > 0 else (b, .13, b, -.1)), conc, i)
            c = s * .72
            strip(*((b, -.1, c, -.12) if s < 0 else (c, -.12, b, -.1)), '#5a7f9c', i)
            strip(*((c, -.55, c, -.1) if s > 0 else (c, -.1, c, -.55)), blue, i)
        strip(-.72, -.55, .72, -.55, '#3f6f95', i)
        strip(.045, .004, -.045, .004, '#d9b25a', i)
        if i % 2 == 0:
            for o in (-.48, .48): strip(o + .014, .004, o - .014, .004, '#eee6d4', i)
    # towers: two splayed legs under a mission arch
    for k in range(1, 24):
        t = k / 24; i = round(t * n); x, y, z = pts[i]
        if z < 1 : continue
        nx, ny = nor[i]; tx, ty = ny, -nx
        top, H = z - .55, z - .55 + .5
        def q(o, zz, e): return (x + nx * o + tx * e, y + ny * o + ty * e, zz)
        outer = lambda f: .62 + (1 - f) * .035 * H
        inner = lambda f: outer(f) - .26 - .1 * (1 - f)
        spring = max(-.3, top - .85); seg = 10
        for e, sg in ((.24, 1), (-.24, -1)):
            for s in (-1, 1):
                fz = lambda zz: (zz + .5) / H
                leg = [q(s * outer(0), -.5, e), q(s * inner(0), -.5, e), q(s * inner(fz(spring)), spring, e), q(s * outer(fz(spring)), spring, e)]
                g.poly(leg if s * sg < 0 else leg[::-1], conc)
            r = inner((spring + .5) / H); hh = min(.62, top - spring - .1)
            for m in range(seg):
                a, b = math.pi * m / seg, math.pi * (m + 1) / seg
                oa, ob = -r * math.cos(a), -r * math.cos(b)
                xo = outer((spring + .5) / H)
                ea = -.62 if m == 0 else oa; eb = .62 if m == seg - 1 else ob
                pl = [q(oa, spring + hh * math.sin(a), e), q(ob, spring + hh * math.sin(b), e), q(eb, top, e), q(ea, top, e)]
                if m == 0: pl.append(q(-xo, spring, e))
                if m == seg - 1: pl.insert(2, q(xo, spring, e))
                g.poly(pl if sg > 0 else pl[::-1], conc)
                if sg > 0: g.poly([q(ob, spring + hh * math.sin(b), -.24), q(ob, spring + hh * math.sin(b), .24), q(oa, spring + hh * math.sin(a), .24), q(oa, spring + hh * math.sin(a), -.24)], conc)
        for s in (-1, 1):
            o0, o1, i0, i1 = outer(0), .62, inner(0), inner((spring + .5) / H)
            a = [q(s * o0, -.5, -.24), q(s * o0, -.5, .24), q(s * o1, top, .24), q(s * o1, top, -.24)]
            g.poly(a if s < 0 else a[::-1], conc)
            b = [q(s * i0, -.5, -.24), q(s * i0, -.5, .24), q(s * i1, spring, .24), q(s * i1, spring, -.24)]
            g.poly(b if s > 0 else b[::-1], conc)
        g.cyl(x, y, 1.25, -.5, .06, '#bdb3a2', n=14)
    for i in range(4, n - 3, 5):
        for s in (-1, 1):
            px, py, pz = pts[i][0] + nor[i][0] * s * (W + .04), pts[i][1] + nor[i][1] * s * (W + .04), pts[i][2]
            g.cyl(px, py, .02, pz + .12, pz + .85, '#8f9599', n=4); lamps.append((px - nor[i][0] * s * .12, py - nor[i][1] * s * .12, pz + .9, 8))
    path = [(*p, *q) for p, q in zip(pts, nor)]
    return g, path


# ---- instanced props ------------------------------------------------------
def palm(level=1):
    """level 0 is for far away, 2 for right next to the camera"""
    g = Geo('palm'); n = (3, 5, 9)[level]; steps = (1, 4, 9)[level]; bark = ['#9c7f60', '#8f7355']
    rad = lambda k: .036 * (1 - .34 * k) * (1 + (.5 * max(0, 1 - k * 9) if level == 2 else 0)); bend = lambda k: .03 * k * k
    for i in range(steps):
        z0, z1 = i / steps, (i + 1) / steps; a, b = ring(bend(z0), 0, rad(z0), rad(z0), n), ring(bend(z1), 0, rad(z1) * (1.12 if level == 2 else 1), rad(z1) * (1.12 if level == 2 else 1), n)
        for k in range(n): j = (k + 1) % n; g.poly([(*a[k], z0), (*a[j], z0), (*b[j], z1), (*b[k], z1)], bark[i % 2])
    fronds = (7, 13, 24)[level]
    if level == 2:
        for i in range(9):  # dead skirt under the crown
            a = i * 2.399; c, s = math.cos(a), math.sin(a); g.poly([(.03 + c * .02 - s * .02, s * .02 + c * .02, .99), (.03 + c * .02 + s * .02, s * .02 - c * .02, .99), (.03 + c * .09, s * .09, .84)], '#a8895c')
    for i in range(fronds):
        a = i * 2.399; t = i / (fronds - 1); lift = .16 - .3 * t; L = .36 * (1 if level < 2 else .92 + .16 * ((i * 7) % 5) / 5); c, s = math.cos(a), math.sin(a)
        col = ('#6f8f45' if i % 3 else '#87a04d') if t < .82 or level < 2 else '#a59a52'
        rib = lambda u: lift * (1.9 * u - 1.6 * u * u) * 1.0 - .34 * u * u * u + (.03 if u > .7 else 0) * 0
        at_ = lambda u, w: (.03 + c * u * L - s * w, s * u * L + c * w, 1 + rib(u) * L * 1.5 - abs(w) * .5)
        if level == 2:
            m = 11
            for k in range(m):
                u = .1 + .84 * k / m; w = .085 * math.sin(math.pi * min(1, .16 + .9 * k / m)) + .012
                for sg in (-1, 1):
                    tip = at_(min(1.06, u + .17), sg * w); tip = (tip[0], tip[1], tip[2] - .018); q = [at_(u, 0), at_(min(1, u + .055), 0), tip]; g.poly(q if sg < 0 else q[::-1], col)
            continue
        sec = [(0, .012), (.4, .055), (.75, .05), (1, .006)] if level else [(0, .02), (.55, .06), (1, .006)]
        old = lambda u: {0: 0, .4: lift * .8, .75: lift * .7 - .06, 1: lift * .3 - .2, .55: lift * .78 - .02}[u]
        for (u0, w0), (u1, w1) in zip(sec, sec[1:]):
            for sg in (-1, 1) if level else (0,):  # folded leaf
                f = lambda u, w, k: (.03 + c * u * L - s * w * k, s * u * L + c * w * k, 1 + old(u) * L * 1.5 - abs(w * k) * .5)
                q = [f(u0, w0, 0), f(u1, w1, 0), f(u1, w1, sg), f(u0, w0, sg)] if level else [f(u0, w0, -1), f(u1, w1, -1), f(u1, w1, 1), f(u0, w0, 1)]
                g.poly(q if sg > 0 or not level else q[::-1], col)
    return g


def tree(level=1):
    g = Geo('tree'); g.cyl(0, 0, .03, 0, .25, '#7d6149', n=(3, 5, 8)[level], taper=.75)
    blobs = [(0, 0, .42, .24, '#5f7d3c'), (.13, .05, .34, .17, '#6d8a44'), (-.1, .1, .36, .18, '#557336'), (.02, -.13, .33, .17, '#668343')]
    if level == 2:
        blobs = [(x, y, z, r * .82, c) for x, y, z, r, c in blobs] + [(.1, .13, .47, .12, '#728f49'), (-.14, -.04, .44, .13, '#64813f'), (.12, -.09, .47, .12, '#7a9650'), (-.03, .03, .57, .13, '#7d9a52'), (-.09, -.13, .3, .11, '#50692f')]
        for a in (.3, 2.4, 4.4): c, s = math.cos(a), math.sin(a); g.poly([(-s * .012, c * .012, .16), (s * .012, -c * .012, .16), (c * .13, s * .13, .34)], '#7d6149')
    rows, cols = ((3, 5), (5, 8), (5, 9))[level]
    # Far away a tree is a dozen pixels tall and there are hundreds of them, so one lump is plenty.
    for n, (x, y, z, r, c) in enumerate([(.01, .02, .4, .285, '#5f7d3c')] if level == 0 else blobs):
        for i in range(rows):
            a, b = -math.pi / 2 + math.pi * i / rows, -math.pi / 2 + math.pi * (i + 1) / rows
            for j in range(cols):
                u, v = 2 * math.pi * j / cols, 2 * math.pi * (j + 1) / cols
                def s(la, lo):
                    k = r * (1 + (.13 * math.sin(lo * 3 + n * 2 + la * 5) * math.cos(la * 4 + n) if level == 2 else 0)); return (x + k * math.cos(la) * math.cos(lo), y + k * math.cos(la) * math.sin(lo), z + k * .85 * math.sin(la))
                q = [s(a, u), s(a, v), s(b, v), s(b, u)]
                if i == 0: q = q[1:]
                if i == rows - 1: q = q[:3]
                g.poly(q, c)
    if level == 2:  # sprigs of leaves that break up the round outline
        L = random.Random(5)
        for x, y, z, r, c in blobs:
            for i in range(int(r * 105)):
                h = L.uniform(-.5, 1); a = L.uniform(0, 6.283); k = math.sqrt(1 - h * h); d = Vector((k * math.cos(a), k * math.sin(a), h)); p = Vector((x, y, z)) + Vector((d.x, d.y, d.z * .85)) * r * L.uniform(.9, 1.02)
                u = d.cross(Vector((L.uniform(-1, 1), L.uniform(-1, 1), L.uniform(-1, 1)))).normalized() * L.uniform(.022, .036); tip = p + d * L.uniform(.035, .07) + u * L.uniform(-.6, .6)
                rgb = np.array(hexc(c)) * L.uniform(.8, 1.35); g.poly([p - u, p + u, tip], tuple(np.clip(rgb, 0, .95)))
    return g


def car0():
    """The same car in a handful of faces, for streets seen from a distance."""
    g = Geo('car0'); g.box(0, 0, .455, .182, .035, .128, '#ffffff'); up = g.prism(rect(-.035, 0, .29, .172), .128, .185, '#1c2228', taper=.78, cap=False); g.poly([(*p, .185) for p in up], '#ffffff')
    for s in (-1, 1):
        g.poly([(-.23, s * .06 + .024, .085), (-.23, s * .06 - .024, .085), (-.23, s * .06 - .024, .115), (-.23, s * .06 + .024, .115)], '#ff2a12')
        g.poly([(.23, s * .06 - .022, .075), (.23, s * .06 + .022, .075), (.23, s * .06 + .022, .1), (.23, s * .06 - .022, .1)], '#fff0c8')
    return g


def ferry():
    """The Coronado ferry, bow along +x."""
    g = Geo('ferry'); white, blue, lit = '#f4f1ea', '#24507e', '#ffe2a6'
    hull = [(-1.35, -.36), (.8, -.38), (1.25, -.2), (1.42, 0), (1.25, .2), (.8, .38), (-1.35, .36)]; low_ = [(x * .93, y * .8) for x, y in hull]
    for i in range(7): j = (i + 1) % 7; g.poly([(*low_[i], -.25), (*low_[j], -.25), (*hull[j], .12), (*hull[i], .12)], blue)
    g.prism(hull, .12, .2, white, top='#b8b2a6')
    for z, x0, x1, w in ((.2, -1.15, .75, .6), (.52, -1.05, .5, .54)):
        g.box((x0 + x1) / 2, 0, x1 - x0, w, z, z + .28, white, top='#d9d5cd'); n = 9
        for i in range(n):
            u = x0 + (x1 - x0) * (i + .5) / n
            for s in (-1, 1): q = [(u - .07, s * (w / 2 + .003), z + .1), (u + .07, s * (w / 2 + .003), z + .1), (u + .07, s * (w / 2 + .003), z + .22), (u - .07, s * (w / 2 + .003), z + .22)]; g.poly(q if s < 0 else q[::-1], lit)
        g.box((x0 + x1) / 2, 0, x1 - x0 + .12, w + .1, z + .28, z + .315, white, base=True)
    g.box(.32, 0, .3, .38, .835, 1.07, white); g.poly([(.473, -.15, .92), (.473, .15, .92), (.473, .15, 1.03), (.473, -.15, 1.03)], '#1c2228'); g.box(.32, 0, .4, .46, 1.07, 1.1, blue, base=True)
    g.cyl(-.55, 0, .09, .835, 1.12, blue, n=8, taper=.85); g.cyl(.2, 0, .012, 1.1, 1.6, '#d8d4cc', n=4)
    for i in range(8):
        for s in (-1, 1): g.box(-.98 + i * .17, s * .25, .012, .012, .835, .93, '#d8d4cc')
    for s in (-1, 1): g.box(-.39, s * .25, 1.2, .014, .925, .94, '#d8d4cc')
    return g


def car():
    """Points along +x. White body gets tinted per instance; other parts are dark or lights."""
    g = Geo('car')
    body = [(-.225, 0), (.225, 0), (.23, .055), (.215, .085), (.11, .1), (.05, .148), (-.12, .15), (-.185, .1), (-.228, .092)]
    w, zz = .09, .035
    for s in (-1, 1):
        f = [(x, s * w * (.86 if z > .12 else 1), z + zz) for x, z in body]; g.poly(f if s < 0 else f[::-1], '#ffffff')
        wn = [(.095, s * (w + .002), .1 + zz), (.045, s * (w * .87 + .002), .14 + zz), (-.115, s * (w * .87 + .002), .142 + zz), (-.165, s * (w + .002), .1 + zz)]
        g.poly(wn if s < 0 else wn[::-1], '#1c2228')
    k = lambda z: w * (.86 if z > .12 else 1)
    for i in range(1, len(body)):
        (x0, z0), (x1, z1) = body[i], body[(i + 1) % len(body)]
        g.poly([(x0, -k(z0), z0 + zz), (x0, k(z0), z0 + zz), (x1, k(z1), z1 + zz), (x1, -k(z1), z1 + zz)], '#1c2228' if i in (4, 6) else '#ffffff')
    for x in (-.14, .14):
        for s in (-1, 1): 
            r = [(x + .042 * math.cos(a * math.pi / 4), s * .094, .042 + .042 * math.sin(a * math.pi / 4)) for a in range(8)]
            g.poly(r if s < 0 else r[::-1], '#141416')
    for s in (-1, 1):
        g.poly([(-.232, s * .06 + .024, .085), (-.232, s * .06 - .024, .085), (-.232, s * .06 - .024, .115), (-.232, s * .06 + .024, .115)][::1], '#ff2a12')
        g.poly([(.234, s * .06 - .022, .075), (.234, s * .06 + .022, .075), (.234, s * .06 + .022, .1), (.234, s * .06 - .022, .1)], '#fff0c8')
    return g


def boat():
    g = Geo('boat')
    dk = [(-.42, -.12), (.1, -.14), (.5, 0), (.1, .14), (-.42, .12)]; lo = [(-.36, -.07), (.08, -.08), (.4, 0), (.08, .08), (-.36, .07)]
    for i in range(5):
        j = (i + 1) % 5; g.poly([(*lo[i], -.05), (*lo[j], -.05), (*dk[j], .1), (*dk[i], .1)], '#f4f1ea')
    g.poly([(*p, .1) for p in dk], '#c9a77c'); g.box(-.1, 0, .3, .13, .1, .16, '#f4f1ea'); g.cyl(.04, 0, .008, .1, 1.3, '#d8d4cc', n=4)
    return g


def sail():
    g = Geo('sail')
    for a, b, c in (((.03, 0, .22), (-.42, .05, .22), (.03, 0, 1.27)), ((.47, 0, .13), (.06, -.05, .2), (.05, 0, 1.16))):
        g.poly([a, b, c], '#fffaf0')
    return g


def person():
    """Faces +x. Legs and arms are split left and right so the shader can swing them."""
    g = Geo('person')
    for s in (-1, 1):
        g.box(0, s * .0135, .024, .022, .006, .088, '#3b4a63'); g.box(.006, s * .0135, .036, .022, 0, .012, '#2b2320')
        g.box(0, s * .041, .02, .016, .088, .148, '#c99872')
    g.prism(rect(0, 0, .036, .054), .084, .152, '#ffffff', taper=1.16); g.cyl(0, 0, .017, .154, .19, '#c99872', n=7, taper=.94); g.cyl(-.002, 0, .0185, .176, .197, '#4a3424', n=7, taper=.7)
    return g


def plane():
    """Airliner on approach, nose along +x."""
    g = Geo('plane'); w = '#f6f3ec'; n = 10
    sec = [(1.9, .02, -.03), (1.75, .12, -.02), (1.4, .19, 0), (-1, .19, 0), (-1.9, .04, .12)]
    rings = [[(x, r * math.cos(2 * math.pi * i / n), z + r * math.sin(2 * math.pi * i / n)) for i in range(n)] for x, r, z in sec]
    for a, b in zip(rings, rings[1:]):
        for i in range(n): j = (i + 1) % n; g.poly([a[i], a[j], b[j], b[i]], w if i > 5 or i < 5 else w)
    for s in (-1, 1):
        for zz, up in ((0, 1), (-.04, 0)):
            q = [(.45, s * .15, -.06 + zz), (-.35, s * .15, -.06 + zz), (-.85, s * 1.85, .06 + zz), (-.6, s * 1.85, .06 + zz)]
            g.poly(q if (s > 0) == bool(up) else q[::-1], '#d9d6cf')
            t = [(-1.45, s * .05, .12 + zz), (-1.85, s * .05, .12 + zz), (-2, s * .65, .16 + zz), (-1.85, s * .65, .16 + zz)]
            g.poly(t if (s > 0) == bool(up) else t[::-1], '#d9d6cf')
        g.prism([(.35, s * .62 - .08), (.35, s * .62 + .08), (-.1, s * .62 + .08), (-.1, s * .62 - .08)][::-1], -.2, -.05, '#3b5f8a')
        f = [(-1.4, s * .02, .15), (-1.85, s * .02, .15), (-2.1, s * .02, .75), (-1.88, s * .02, .75)]
        g.poly(f if s > 0 else f[::-1], '#e0703c')
    return g
