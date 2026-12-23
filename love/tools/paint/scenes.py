"""What each course looks out on. Every function returns sky inks, a sun, and sheets back to front."""
import math
import numpy as np
from PIL import Image, ImageDraw
from engine import *
from engine import _blobs, _blit, _round, _hash2

SCENES = {}


def scene(f):
    SCENES[f.__name__] = f
    return f


def sheet(s, p, **kw):
    return dict(img=s.finish(), p=p, top=s.top, lamps=s.lamps, **kw)


def lit(s, amb=0.30, grain=0.05, seed=77, size=60):
    """Light plus a little brush wobble."""
    v = amb + s.lam * s.shadow * (1.06 - amb)
    return v + s.fbm(size, 3, seed) * grain


# ── Classic: the links ───────────────────────────────────────────────
GRASS = inks('#2c5a4c', '#3f7753', '#5f9455', '#8bb15e', '#bccb76')
WOOD = inks('#1f4540', '#2b5a48', '#3f744d', '#5f8f50', '#90ad5a')
DUNE = inks('#8a8a5e', '#b3a873', '#d6c68e', '#efe0ac', '#fbf1ca')


def clubhouse(d, k):
    P = lambda *q: [(x * k, y * k) for x, y in q]
    R = lambda x, y, w, h, c: d.rectangle([x * k, y * k, (x + w) * k, (y + h) * k], fill=c)
    cream, shade, roof, dark, lead = '#f6ecd2', '#cdbf9f', '#a3483a', '#7c332d', '#5b4a44'
    R(20, 6, 9, 22, dark); R(134, 6, 9, 22, dark); R(184, 22, 8, 20, dark)
    R(6, 44, 150, 40, cream); R(6, 44, 58, 40, '#e9dcbd'); R(156, 52, 54, 32, shade)
    d.polygon(P((0, 46), (14, 18), (150, 18), (164, 46)), fill=roof)
    d.polygon(P((0, 46), (14, 18), (56, 18), (56, 46)), fill=dark)
    d.polygon(P((154, 54), (164, 34), (206, 34), (216, 54)), fill=dark)
    for x in (34, 104):
        R(x, 40, 28, 44, cream); d.polygon(P((x - 5, 42), (x + 14, 8), (x + 33, 42)), fill=roof)
        d.polygon(P((x + 2, 42), (x + 14, 19), (x + 26, 42)), fill=cream)
        for q in (0, 1): R(x + 5 + q * 11, 48, 7, 12, lead); R(x + 5 + q * 11, 66, 7, 12, lead)
    R(74, 22, 20, 6, lead); R(78, 4, 12, 20, cream); d.polygon(P((74, 6), (84, -8), (94, 6)), fill=lead)
    for x in (70, 82, 138): R(x, 50, 7, 11, lead)
    for x in range(8, 156, 12): R(x, 62, 2, 22, '#fffaf0')
    R(6, 61, 150, 3, '#fffaf0')
    for x in (164, 178, 192): R(x, 60, 7, 12, lead)


def lighthouse(d, k):
    P = lambda *q: [(x * k, y * k) for x, y in q]
    d.polygon(P((6, 100), (10, 26), (22, 26), (26, 100)), fill='#f8f0da')
    d.polygon(P((6, 100), (10, 26), (14, 26), (12, 100)), fill='#d8ccae')
    d.polygon(P((7.6, 70), (9, 46), (23, 46), (24.4, 70)), fill='#b8553c')
    d.rectangle([7 * k, 22 * k, 25 * k, 27 * k], fill='#54443e'); d.rectangle([11 * k, 12 * k, 21 * k, 22 * k], fill='#ffe9a8')
    d.polygon(P((9, 13), (16, 3), (23, 13)), fill='#8a4433')


@scene
def links():
    hazec = rgb('#f3e3b9')
    out = []
    sky = Sky(330, 11)
    CL = inks('#b9c7b0', '#d3d6b8', '#eee3bf', '#fbf1d2', '#fffaea')
    for u, b, w, h in [(0.08, 262, 400, 150), (0.24, 292, 250, 62), (0.37, 236, 300, 120), (0.52, 288, 420, 92), (0.68, 250, 360, 150), (0.83, 290, 300, 70), (0.93, 214, 190, 58)]:
        sky.cumulus(u, b, w, h, CL, depth=b / 400)
    for u, y, w in [(0.16, 88, 420), (0.46, 60, 560), (0.77, 110, 380)]:
        sky.streak(u, y, w, 9, CL, 0.55)
    out.append(dict(img=sky.finish(), p=0.02, top=0, sky=True, drift=2.2))

    # the firth, and the far side of it
    s = Strip(44, 1.6, 84, 700, seed=3)
    n = s.fbm(s.span / 5, 5, 1, gain=0.42)
    ridge = smooth(n, -0.02, 0.42) * smooth(s.T, 0.42, 0.72)
    s.h = (ridge * 46 / s.sm * (0.8 + 0.5 * s.fbm(s.span / 14, 4, 2))).astype(np.float32)
    s.h = np.maximum(s.h, 0); land = s.h > 0.6 / s.sm
    s.light(cast=0.8)
    c = tones(lit(s, 0.34, 0.1, size=s.span / 60), GRASS)
    c = over(c, tones(lit(s, 0.45, 0.1), inks('#a8a089', '#d8cda8', '#f6ecc9')), smooth(s.slope, 0.16, 0.24))
    f = s.fbm(s.span / 26, 3, 9)
    c = over(c, rgb('#d9cf83'), (f > 0.22) & (s.slope < 0.1))
    c = over(c, rgb('#3d6b52'), (f < -0.24) & (s.slope < 0.14))
    sea = tones(0.35 + 0.45 * s.T + 0.35 * s.fbm(s.span / 9, 2, 5, stretch=9), inks('#3f8791', '#58a0a3', '#7db7ae', '#aacdb8'))
    glint = s.glints(160)
    sea = over(sea, rgb('#fbf0cb'), (glint > 0.44) * 0.85)
    c = over(sea, c, land)
    s.print(c, (0.12, 0.62), hazec)
    for u, w in [(0.12, 26), (0.31, 17), (0.58, 22), (0.71, 15), (0.9, 24)]:
        def sail(d, k):
            P = lambda *q: [(x * k, y * k) for x, y in q]
            d.polygon(P((46, 0), (46, 70), (8, 70)), fill='#fdf5df'); d.polygon(P((50, 14), (50, 70), (82, 70)), fill='#e8d8b4')
            d.polygon(P((6, 76), (92, 76), (80, 92), (18, 92)), fill='#8a4433')
        i, j = s.at(u, 0.3)
        if not land[i, j]:
            s.sprite(u, 0.3, w / s.s[i], w / s.s[i], lambda d, k, W=w / s.s[i]: sail(d, k * W / 96), haze=0.15)
    out.append(sheet(s, 0.05))

    # farms and villages across the bay
    s = Strip(100, 26, 70, 800, seed=8)
    s.h = ((s.fbm(s.span / 6, 5, 1, gain=0.4) + 0.12) * 74 / s.sm * smooth(s.T, -0.1, 0.8)).astype(np.float32)
    s.light()
    fields = s.fbm(s.span / 22, 2, 4)
    c = tones(lit(s, 0.3, 0.1, size=s.span / 90), GRASS)
    c = over(c, tones(lit(s, 0.4), inks('#8d9a4e', '#b9b257', '#ddcc72', '#f0e196')), smooth(fields, 0.16, 0.18))
    c = over(c, tones(lit(s, 0.36), inks('#3f6e4a', '#5b8a4e', '#7ba457', '#9cba66')), smooth(-fields, 0.2, 0.22))
    wood = s.fbm(s.span / 12, 4, 6)
    trees = s.plant('bush', 5200, 74, WOOD, smooth(wood, 0.1, 0.2), seed=2)
    trees += s.plant('round', 900, 62, WOOD, smooth(np.abs(fields), 0.03, 0.0) * 0.9, seed=3)
    trees += s.plant('round', 200, 66, WOOD, None, seed=4)
    s.shadows(trees[::2], 0.4, 0.9)
    c = c * 1.0
    c = over(c, tones(lit(s, 0.18), GRASS), (s.shadow < 0.5) * 0.55)
    s.print(c, (0.16, 0.5), hazec)
    s.draw(trees)
    out.append(sheet(s, 0.12))

    # the old course itself, a mile off
    s = Strip(190, 58, 84, 900, seed=5)
    s.h = ((s.fbm(s.span / 5, 5, 1, gain=0.42) + 0.1) * 92 / s.sm).astype(np.float32)
    s.light()
    fw = s.fbm(s.span / 7, 3, 12, stretch=2.4)
    c = tones(lit(s, 0.28, 0.12, size=70), inks('#32604a', '#477d50', '#6b9650', '#98ae5c', '#c3c676'))
    mow = tones(lit(s, 0.42, 0.04), inks('#4c8a55', '#68a457', '#8fbf62', '#b9d67a'))
    c = over(c, mow, smooth(np.abs(fw), 0.13, 0.1))
    bn = s.fbm(s.span / 34, 2, 21, stretch=1.7)
    edge = smooth(np.abs(np.abs(fw) - 0.16), 0.05, 0.03)
    b = smooth(bn, 0.36, 0.38) * edge
    c = over(c, tones(lit(s, 0.62) - 0.4 * (np.roll(b, 14, 1) < 0.5), inks('#c9b27a', '#ecdca8', '#fbf2d0')), b)
    wood = s.fbm(s.span / 9, 4, 6)
    tr = s.plant('round', 1500, 78, WOOD, smooth(wood, 0.16, 0.26) * smooth(np.abs(fw), 0.12, 0.17), seed=2)
    tr += s.plant('pine', 900, 92, inks('#1c3f3f', '#28534a', '#3a6b4e', '#5b8652'), smooth(wood, 0.2, 0.3) * smooth(np.abs(fw), 0.12, 0.17), seed=5)
    tr += s.plant('bush', 1500, 30, inks('#3d6a42', '#5c8545', '#a9a647', '#e0c653'), smooth(s.fbm(s.span / 15, 3, 31), 0.12, 0.24) * smooth(np.abs(fw), 0.12, 0.17), seed=6)
    s.shadows(tr)
    c = over(c, tones(lit(s, 0.16), GRASS), (s.shadow < 0.5) * 0.7)
    s.print(c, (0.05, 0.36), hazec)
    s.draw(tr)
    out.append(sheet(s, 0.22))

    # the near rise
    s = Strip(350, 104, 120, 1100, seed=21)
    s.h = ((s.fbm(s.span / 4, 4, 1, gain=0.4) + 0.05) * 84 / s.sm * smooth(s.T, -0.3, 0.9)).astype(np.float32)
    s.light()
    fw = s.fbm(s.span / 4, 3, 12, stretch=2.0)
    c = tones(lit(s, 0.26, 0.16, size=44), inks('#2a5545', '#3a6d4b', '#54864c', '#7d9d53', '#a9b566'))
    stripe = np.sin((s.X * 0.6 + s.Z) * 0.09) > 0
    mow = tones(lit(s, 0.36, 0.03) + stripe * 0.05, inks('#3f7f50', '#569953', '#78b45a', '#a3cb6c'))
    c = over(c, mow, smooth(np.abs(fw), 0.12, 0.105))
    b = smooth(s.fbm(s.span / 20, 2, 21, stretch=1.7), 0.37, 0.385) * smooth(np.abs(np.abs(fw) - 0.15), 0.06, 0.04)
    c = over(c, tones(lit(s, 0.6) - 0.45 * (np.roll(b, 18, 1) < 0.5), inks('#bfa772', '#e6d49e', '#f9efcb')), b)
    rough = smooth(np.abs(fw), 0.13, 0.19) * (1 - b)
    wood = s.fbm(s.span / 6, 4, 6)
    tr = s.plant('round', 260, 104, WOOD, smooth(wood, 0.12, 0.24) * rough, seed=2, t=(0.2, 1))
    tr += s.plant('pine', 150, 132, inks('#1c3f3f', '#28534a', '#3a6b4e', '#5b8652'), smooth(wood, 0.18, 0.3) * rough, seed=5, t=(0.2, 1))
    tr += s.plant('bush', 420, 36, inks('#35603f', '#527c43', '#a19f43', '#dcc14e'), smooth(s.fbm(s.span / 9, 3, 31), 0.1, 0.24) * rough, seed=6)
    s.shadows(tr)
    s.drop_shadow(0.335, 0.8, 80, 70)
    c = over(c, tones(lit(s, 0.14), GRASS), (s.shadow < 0.5) * 0.75)
    s.print(c, (0.0, 0.2), hazec)
    s.draw([q for q in tr if not (abs(q[1] - 0.335) < 0.05 and 0.62 < q[2] < 0.86)])
    i, _ = s.at(0.335, 0.8)
    s.sprite(0.335, 0.8, 216 * 1.1, 84 * 1.1, lambda d, k: clubhouse(d, k * 1.1), lamps=[(x * 1.1, 48 * 1.1, 7, 12) for x in (39, 50, 109, 120, 138, 164, 178)])
    out.append(sheet(s, 0.36))
    return dict(sky=['#4f939f', '#8cbcae', '#d6dcb4', '#f7e6b8'], sun=(0.78, 0.24, 0.05, '#fff6d8'), layers=out)


# ── Desert: mesas ────────────────────────────────────────────────────
ROCK = inks('#6b3540', '#9a4a3c', '#c96f45', '#eb9f5f', '#fbcf8c')
SAND = inks('#a05a44', '#c98352', '#e5ac69', '#f5cd8c', '#fde6b2')
SAGE = inks('#4c5a48', '#6c7c50', '#95a062', '#c2c07c')
SAGUARO = inks('#2f4d3f', '#44694a', '#6a8f55', '#9db569')


def butte(s, u, t, r, tall, seed, steep=0.16):
    """A tower on a skirt of its own rubble."""
    d = s.disc(u, t, r) + s.fbm(r * 0.9, 4, seed) * 0.42
    cliff = smooth(d, 1.0, 1.0 - steep) * (0.96 + 0.05 * s.fbm(r * 0.3, 2, seed + 1))
    ledge = smooth(d, 1.42, 1.3) * 0.3
    skirt = np.clip((2.7 - d) / 1.7, 0, 1) ** 1.7 * 0.34
    return np.maximum(np.maximum(cliff, ledge * 1.0), skirt) * tall


def strata(s, c, tall, bands=9, seed=60):
    k = s.h / tall * bands + s.fbm(s.span / 10, 3, seed) * 0.5
    f = np.abs(k - np.floor(k) - 0.5) * 2
    c = over(c, rgb('#8f4038'), smooth(f, 0.7, 0.8) * 0.34 * smooth(s.slope, 0.1, 0.3))
    return over(c, rgb('#f7c98a'), smooth(-f, -0.18, -0.1) * 0.26 * smooth(s.slope, 0.1, 0.3))


@scene
def mesas():
    hazec = rgb('#f9cd90')
    out = []
    sky = Sky(330, 5)
    CL = inks('#d9a184', '#edc092', '#f8dba6', '#fdedc4')
    for u, y, w, h, k in [(0.06, 214, 620, 17, 0.9), (0.2, 170, 330, 9, 0.7), (0.33, 246, 700, 15, 0.9), (0.47, 120, 420, 12, 0.6), (0.6, 222, 520, 20, 0.95), (0.74, 262, 640, 12, 0.9), (0.88, 150, 460, 12, 0.7)]:
        sky.streak(u, y, w, h, CL, k)
    out.append(dict(img=sky.finish(), p=0.015, top=0, sky=True, drift=0.8))

    s = Strip(60, 7, 110, 900, seed=4)
    pw = 1 / s.sm
    n = s.fbm(s.span / 7, 4, 1, gain=0.4)
    s.h = ((smooth(n, 0.1, 0.15) * 46 + smooth(n, 0.25, 0.29) * 28 + np.clip(n + 0.35, 0, 1) * 16) * pw * smooth(s.T, 0.2, 0.5)).astype(np.float32)
    s.light(cast=0.85)
    c = tones(lit(s, 0.3, 0.1, size=s.span / 120), ROCK)
    c = over(c, tones(lit(s, 0.42, 0.1, size=s.span / 60), SAND), smooth(-s.slope, -0.12, -0.05) * (s.h < 34 * pw))
    c = strata(s, c, 74 * pw, 6)
    s.print(c, (0.28, 0.6), hazec)
    out.append(sheet(s, 0.05))

    s = Strip(130, 24, 190, 1000, seed=9)
    pw = 1 / s.sm
    base = (s.fbm(s.span / 5, 4, 1, gain=0.4) * 22 * pw).astype(np.float32)
    s.h = base.copy()
    for u, t, r, tall, sd in [(0.07, 0.52, 74, 176, 1), (0.125, 0.6, 26, 150, 2), (0.3, 0.72, 150, 128, 3), (0.445, 0.55, 40, 190, 4), (0.475, 0.62, 16, 140, 5), (0.62, 0.66, 104, 150, 6), (0.7, 0.5, 22, 120, 7), (0.86, 0.6, 58, 182, 8), (0.905, 0.7, 90, 110, 9)]:
        s.h = np.maximum(s.h, base * 0.4 + butte(s, u, t, r * pw, tall * pw, sd * 11))
    s.h = s.h.astype(np.float32)
    s.light(reach=420)
    c = tones(lit(s, 0.26, 0.12, size=40 * pw), ROCK)
    flute = s.fbm(9 * pw, 2, 50, stretch=0.4)
    c = over(c, ROCK[1], smooth(flute, 0.2, 0.3) * smooth(s.slope, 0.4, 0.6) * 0.4)
    c = strata(s, c, 180 * pw, 11)
    c = over(c, tones(lit(s, 0.36, 0.12, size=80 * pw), SAND), smooth(-s.slope, -0.16, -0.08) * (s.h < 60 * pw))
    sg = s.plant('bush', 2400, 24, SAGE, smooth(s.fbm(s.span / 14, 3, 8), -0.05, 0.2) * (s.slope < 0.08), seed=3)
    s.print(c, (0.1, 0.4), hazec)
    s.draw(sg)
    out.append(sheet(s, 0.12))

    s = Strip(196, 62, 70, 900, seed=14)
    s.h = ((s.fbm(s.span / 6, 4, 1, gain=0.38) + 0.05) * 74 / s.sm).astype(np.float32)
    n = s.fbm(s.span / 16, 3, 5)
    s.h += (smooth(n, 0.26, 0.31) * 20 / s.sm).astype(np.float32)
    s.light()
    c = tones(lit(s, 0.3, 0.13, size=60), SAND)
    c = over(c, tones(lit(s, 0.26, 0.1), ROCK), smooth(s.slope, 0.12, 0.2))
    rip = np.sin((s.Z * 0.16 + s.fbm(200, 2, 9) * 9))
    c = over(c, rgb('#d99a5c'), smooth(rip, 0.5, 0.7) * smooth(s.fbm(s.span / 9, 2, 33), 0.05, 0.2) * 0.4)
    sg = s.plant('bush', 1700, 26, SAGE, smooth(s.fbm(s.span / 12, 3, 8), 0.0, 0.25), seed=3)
    sg += s.plant('cactus', 110, 66, SAGUARO, None, seed=4)
    s.shadows(sg)
    c = over(c, tones(lit(s, 0.12), SAND), (s.shadow < 0.5) * 0.8)
    s.print(c, (0.02, 0.24), hazec)
    s.draw(sg)
    out.append(sheet(s, 0.22))

    s = Strip(350, 106, 130, 1100, seed=31)
    s.h = ((s.fbm(s.span / 4, 4, 1, gain=0.36) + 0.02) * 150 / s.sm * smooth(s.T, -0.3, 0.8)).astype(np.float32)
    for u, t, r, tall in [(0.17, 0.8, 74, 60), (0.52, 0.72, 110, 74), (0.83, 0.86, 90, 52)]:
        s.h = np.maximum(s.h, (s.h * 0.4 + butte(s, u, t, r, tall, int(u * 100), 0.2))).astype(np.float32)
    s.light()
    c = tones(lit(s, 0.28, 0.12, size=46), inks('#94503f', '#bd7649', '#dca05f', '#efc481', '#fbdfa6'))
    c = over(c, tones(lit(s, 0.24, 0.12, size=30), ROCK), smooth(s.slope, 0.1, 0.18))
    c = strata(s, c, 80, 5)
    rip = np.sin((s.Z * 0.2 + s.X / s.span * 2 * math.pi * round(s.span * 0.008) + s.fbm(160, 2, 9) * 8))
    c = over(c, rgb('#cd8d55'), smooth(rip, 0.5, 0.7) * smooth(s.fbm(s.span / 6, 2, 33), 0.02, 0.2) * 0.4 * (s.slope < 0.1))
    sg = s.plant('bush', 420, 30, SAGE, smooth(s.fbm(s.span / 9, 3, 8), -0.02, 0.25) * (s.slope < 0.12), seed=3)
    sg += s.plant('cactus', 40, 100, SAGUARO, 1.0 * (s.slope < 0.05), seed=4, t=(0.15, 1), vary=0.45)
    s.shadows(sg)
    c = over(c, tones(lit(s, 0.1), SAND), (s.shadow < 0.5) * 0.8)
    s.print(c, (0.0, 0.12), hazec)
    s.draw(sg)
    out.append(sheet(s, 0.36))
    return dict(sky=['#2b7f8c', '#8fb5a0', '#efd39a', '#f9bd79'], sun=(0.7, 0.36, 0.06, '#fff3cf'), layers=out)


# ── The Hills: downland ──────────────────────────────────────────────
FIELD = [inks('#4d7f45', '#6da04e', '#93bd5c', '#bbd678'), inks('#5c8a44', '#84a94c', '#b0c75f', '#d6de86'),
         inks('#a08a48', '#c9ab56', '#e6cd76', '#f7e6a4'), inks('#8a6a4a', '#ab8559', '#c9a573', '#dfc394'),
         inks('#3f7348', '#5a9350', '#7fb15c', '#a9cb74')]
HEDGE = inks('#2c5439', '#3f6f43', '#5f8f4c', '#8fb35c')
BLOSSOM = inks('#b57f86', '#d8a3a2', '#f0c7bd', '#fce6d8')


def hedged(s, size, warp=0.35, tall=9, wide=5):
    s.field = s.cells(size, warp)
    s.h = (s.h + smooth(-s.field[1], -wide, -wide * 0.4) * tall).astype(np.float32)
    s.hedge = smooth(-s.field[1], -wide * 1.1, -wide * 0.8)


def farmland(s, size, plough=0.06):
    k, edge, u = s.field
    v = lit(s, 0.34, 0.06, size=size / 3)
    c = tones(v, FIELD[0])
    for i, lo in enumerate((0.3, 0.52, 0.72, 0.84)):
        w = v + (np.sin(u * size * 0.42) * plough if i in (1, 2) else 0)
        c = over(c, tones(w, FIELD[i + 1]), k > lo)
    c = over(c, tones(v - 0.16 + s.fbm(12 / s.sm, 2, 71) * 0.4, HEDGE), s.hedge)
    return c, k, edge


def church(d, k):
    P = lambda *q: [(x * k, y * k) for x, y in q]
    d.polygon(P((26, 96), (26, 66), (100, 66), (100, 96)), fill='#cdbfa0'); d.polygon(P((22, 67), (34, 44), (94, 44), (104, 67)), fill='#7a4f48')
    d.polygon(P((6, 96), (6, 42), (30, 42), (30, 96)), fill='#efe5cc'); d.polygon(P((6, 96), (6, 42), (13, 42), (13, 96)), fill='#c9bb9b')
    d.polygon(P((3, 43), (18, 2), (33, 43)), fill='#5d4a50'); d.polygon(P((3, 43), (18, 2), (14, 43)), fill='#48393f')
    for x in (42, 58, 74, 90): d.rectangle([x * k, 74 * k, (x + 5) * k, 88 * k], fill='#5b4a44')
    d.rectangle([17 * k, 50 * k, 22 * k, 62 * k], fill='#5b4a44')


def farm(d, k):
    P = lambda *q: [(x * k, y * k) for x, y in q]
    d.polygon(P((0, 50), (0, 28), (40, 28), (40, 50)), fill='#efe3c8'); d.polygon(P((-2, 29), (6, 12), (34, 12), (42, 29)), fill='#a3563f')
    d.polygon(P((44, 50), (44, 24), (84, 24), (84, 50)), fill='#a8573f'); d.polygon(P((42, 25), (52, 6), (78, 6), (86, 25)), fill='#6d4a44')
    d.rectangle([58 * k, 32 * k, 70 * k, 50 * k], fill='#54332d'); d.rectangle([8 * k, 34 * k, 13 * k, 41 * k], fill='#5b4a44'); d.rectangle([26 * k, 34 * k, 31 * k, 41 * k], fill='#5b4a44')


def sheep(d, k):
    d.rectangle([4 * k, 7 * k, 6 * k, 12 * k], fill='#3c3a34'); d.rectangle([12 * k, 7 * k, 14 * k, 12 * k], fill='#3c3a34')
    d.ellipse([1 * k, 1 * k, 17 * k, 10 * k], fill='#fbf5e4'); d.ellipse([1 * k, 5 * k, 14 * k, 10 * k], fill='#dcd3bd'); d.ellipse([15 * k, 1 * k, 20 * k, 6 * k], fill='#3c3a34')


@scene
def downs():
    hazec = rgb('#f3ecc6')
    out = []
    sky = Sky(330, 23)
    CL = inks('#b8ccd2', '#d3dfd9', '#eeeedd', '#fbf8ea', '#ffffff')
    r = np.random.default_rng(3)
    for k in range(15):
        u, b = (k + r.random() * 0.7) / 15, 150 + r.random() * 150
        w = (70 + 170 * r.random()) * (1.35 - b / 330)
        sky.cumulus(u, b, w * 1.3, w * 0.36, CL, depth=1 - b / 400)
    out.append(dict(img=sky.finish(), p=0.02, top=0, sky=True, drift=3.0))

    s = Strip(56, 8, 70, 700, seed=6)
    s.h = ((s.fbm(s.span / 4, 4, 1, gain=0.36) + 0.3) * 120 / s.sm * smooth(s.T, 0, 0.8)).astype(np.float32)
    hedged(s, s.span / 34, tall=50, wide=26)
    s.light()
    c, k, edge = farmland(s, s.span / 34)
    tr = s.plant('bush', 4200, 60, HEDGE, smooth(-edge, -26, -12), seed=2) + s.plant('bush', 2600, 74, HEDGE, smooth(s.fbm(s.span / 10, 4, 6), 0.18, 0.28), seed=3)
    s.print(c, (0.36, 0.62), hazec)
    s.draw(tr)
    out.append(sheet(s, 0.05))

    s = Strip(116, 34, 74, 850, seed=12)
    s.h = ((s.fbm(s.span / 5, 4, 1, gain=0.34) + 0.16) * 116 / s.sm * smooth(s.T, -0.2, 0.8)).astype(np.float32)
    hedged(s, s.span / 17, tall=26, wide=13)
    s.light()
    c, k, edge = farmland(s, s.span / 17)
    tr = s.plant('bush', 5200, 40, HEDGE, smooth(-edge, -14, -5), seed=2) + s.plant('round', 1700, 74, HEDGE, smooth(s.fbm(s.span / 9, 4, 6), 0.2, 0.3), seed=3)
    tr += s.plant('round', 500, 70, HEDGE, smooth(-edge, -16, -6), seed=4)
    s.shadows(tr[::2])
    c = over(c, tones(lit(s, 0.18), HEDGE), (s.shadow < 0.5) * 0.6)
    s.print(c, (0.14, 0.42), hazec)
    s.draw(tr)
    for u, t in [(0.2, 0.5), (0.64, 0.42), (0.88, 0.6)]:
        s.sprite(u, t, 110, 64, farm)
    out.append(sheet(s, 0.12))

    s = Strip(196, 66, 90, 950, seed=17)
    s.h = ((s.fbm(s.span / 5, 4, 1, gain=0.32) + 0.1) * 112 / s.sm).astype(np.float32)
    hedged(s, s.span / 9, tall=16, wide=8)
    s.light()
    c, k, edge = farmland(s, s.span / 9)
    tr = s.plant('bush', 4400, 30, HEDGE, smooth(-edge, -9, -3), seed=2) + s.plant('round', 700, 86, HEDGE, smooth(s.fbm(s.span / 7, 4, 6), 0.2, 0.32), seed=3)
    tr += s.plant('round', 300, 78, HEDGE, smooth(-edge, -12, -4), seed=4)
    s.shadows(tr)
    c = over(c, tones(lit(s, 0.14), HEDGE), (s.shadow < 0.5) * 0.7)
    s.print(c, (0.04, 0.26), hazec)
    s.draw(tr)
    s.sprite(0.42, 0.55, 112, 96, church, lamps=[(42, 74, 5, 14), (58, 74, 5, 14), (74, 74, 5, 14)])
    for u, t in [(0.445, 0.6), (0.4, 0.62), (0.47, 0.5)]:
        s.sprite(u, t, 86, 50, farm, lamps=[(8, 34, 5, 7), (26, 34, 5, 7)])
    out.append(sheet(s, 0.22))

    s = Strip(350, 108, 110, 1100, seed=26)
    s.h = ((s.fbm(s.span / 4, 4, 1, gain=0.32) + 0.05) * 108 / s.sm * smooth(s.T, -0.3, 0.9)).astype(np.float32)
    hedged(s, s.span / 5, tall=13, wide=6)
    s.light()
    c, k, edge = farmland(s, s.span / 5, plough=0.05)
    tr = s.plant('bush', 1500, 30, HEDGE, smooth(-edge, -9, -2) * 0.5, seed=2) + s.plant('round', 60, 112, HEDGE, smooth(-edge, -14, -3), seed=4, t=(0.1, 1))
    orchard = []
    for a in range(9):
        for b in range(5):
            orchard.append(('round', 0.57 + a * 0.017 + b * 0.004, 0.42 + b * 0.085, 62, BLOSSOM, 100 + a * 7 + b, {'trunk': '#6b4a44'}))
    tr = [q for q in tr if not (0.55 < q[1] < 0.74 and 0.36 < q[2] < 0.84 and q[0] == 'round')] + orchard
    s.shadows(tr)
    c = over(c, tones(lit(s, 0.12), HEDGE), (s.shadow < 0.5) * 0.7)
    s.print(c, (0.0, 0.14), hazec)
    s.draw(tr)
    rr = np.random.default_rng(8)
    flock = s.fbm(s.span / 9, 2, 91)
    for q in range(150):
        u, t = 0.02 + rr.random() * 0.4, 0.3 + rr.random() * 0.6
        i, j = s.at(u, t)
        if k[i, j] < 0.52 and edge[i, j] > 16 and s.shadow[i, j] > 0.6 and flock[i, j] > 0.06:
            s.sprite(u, t, 21, 13, sheep, sink=1)
    out.append(sheet(s, 0.36))
    return dict(sky=['#5f9fce', '#a5cbd4', '#dbe4cf', '#f8efc9'], sun=(0.8, 0.17, 0.045, '#fffdf0'), layers=out)


# ── The Ponds: a mere in the morning ─────────────────────────────────
WOLD = inks('#23504a', '#33685a', '#4f8866', '#7dab72', '#b5cc8c')
WILL = inks('#2f6150', '#4a8159', '#76a663', '#a9c777', '#d5e09a')
MERE = inks('#5f9f98', '#86bcab', '#b2d3bb', '#dbe6c6')
REED = inks('#4f6f48', '#7f9150', '#b3b061', '#dccf84')


@scene
def willows():
    hazec = rgb('#e9ecca')
    out = []
    sky = Sky(330, 31)
    CL = inks('#b7d0c0', '#d2dfc8', '#eaedd2', '#f8f7e2')
    for u, y, w, h, k in [(0.05, 236, 800, 16, 0.7), (0.3, 270, 900, 14, 0.8), (0.5, 196, 520, 13, 0.5), (0.7, 252, 760, 18, 0.75), (0.9, 170, 480, 10, 0.45)]:
        sky.streak(u, y, w, h, CL, k)
    out.append(dict(img=sky.finish(), p=0.015, top=0, sky=True, drift=1.0))

    s = Strip(50, 6, 90, 700, seed=3)
    s.h = ((s.fbm(s.span / 4, 5, 1, gain=0.42) + 0.22) * 96 / s.sm * smooth(s.T, 0, 0.7)).astype(np.float32)
    s.light()
    c = tones(lit(s, 0.34, 0.1, size=s.span / 60), WOLD)
    tr = s.plant('bush', 6000, 80, WOLD, smooth(s.fbm(s.span / 9, 4, 6), -0.05, 0.1), seed=3)
    s.print(c, (0.5, 0.66), hazec)
    s.draw(tr)
    out.append(sheet(s, 0.05))

    def mere(y1, y2, top, seed, p, level, amp, haze, kinds, islands=6):
        s = Strip(y1, y2, top, 950, seed=seed)
        n = s.fbm(s.span / islands, 5, 1, gain=0.42, stretch=1.5)
        g = (n + level) * amp / s.sm
        wet = g < 0
        s.h = np.maximum(g, 0).astype(np.float32)
        s.light()
        c = tones(lit(s, 0.3, 0.12, size=60 if p > 0.15 else 160), WOLD)
        w = tones(0.24 + 0.5 * s.T + 0.12 * s.fbm(s.span / 7, 2, 5, stretch=6), MERE)
        w = over(w, rgb('#f6f6dc'), (s.glints(int(90 * 0.36 / p), long=11) > 0.5) * 0.8)
        bank = smooth(g * s.sm, 9, 3) * (1 - wet)
        c = over(c, tones(lit(s, 0.4, 0.2, size=30), REED), bank)
        tr = []
        for kind, count, size, ramp, a, b, sd in kinds:
            tr += s.plant(kind, count, size, ramp, (g * s.sm > a) * (g * s.sm < b) * smooth(s.fbm(s.span / 8, 4, sd), -0.02, 0.16), seed=sd)
        s.shadows(tr)
        c = over(c, tones(lit(s, 0.1), WOLD), (s.shadow < 0.5) * 0.65)
        c = over(c, w, wet)
        s.print(c, haze, hazec)
        s.draw(tr)
        s.reflect(wet, 0.62, 3.2)
        return s
    s = mere(112, 30, 84, 8, 0.12, 0.05, 90, (0.2, 0.52), [('round', 2600, 88, WOLD, 4, 99, 3), ('poplar', 500, 150, WOLD, 6, 99, 4)])
    out.append(sheet(s, 0.12))
    s = mere(200, 62, 96, 15, 0.22, 0.02, 80, (0.05, 0.32), [('round', 700, 92, WOLD, 6, 99, 3), ('poplar', 130, 168, WOLD, 6, 99, 4), ('willow', 300, 92, WILL, 2, 12, 5), ('bush', 1200, 20, REED, 0.2, 5, 6)])
    out.append(sheet(s, 0.22))
    s = mere(350, 106, 130, 24, 0.36, 0.09, 74, (0.0, 0.17), [('willow', 90, 150, WILL, 3, 40, 5), ('round', 60, 110, WOLD, 12, 99, 3), ('bush', 700, 24, REED, 0.3, 6, 6)], 4)
    out.append(sheet(s, 0.36))
    return dict(sky=['#4b8f9f', '#93c3b8', '#d5e3c6', '#f0efca'], sun=(0.68, 0.3, 0.055, '#fffdec'), layers=out)


# ── Windward: the high tops ──────────────────────────────────────────
SNOW = inks('#6d8ba6', '#93aec2', '#bfd0da', '#e6edec', '#fdfcf4')
CRAG = inks('#33434f', '#4c5f6a', '#6f828a', '#98a5a5', '#c6c9bf')
MOOR = inks('#3f4d47', '#5a6650', '#7f815a', '#a89d68', '#cdbf88')
FIR = inks('#1c3438', '#294a48', '#3e6455', '#668564')


@scene
def alps():
    hazec = rgb('#dfe3dc')
    out = []
    sky = Sky(330, 41)
    CL = inks('#8fa5b1', '#b4c3c8', '#d8dfdc', '#f3f3ea')
    for u, y, w, h, k in [(0.04, 150, 760, 24, 0.75), (0.2, 226, 620, 18, 0.8), (0.36, 96, 700, 18, 0.55), (0.5, 196, 820, 28, 0.8), (0.68, 252, 660, 14, 0.8), (0.8, 124, 640, 22, 0.65), (0.94, 206, 520, 16, 0.7)]:
        sky.streak(u, y, w, h, CL, k)
    out.append(dict(img=sky.finish(), p=0.03, top=0, sky=True, drift=16.0))

    def peaks(y1, y2, top, seed, tall, n, line, snow=None):
        s = Strip(y1, y2, top, 2600, seed=seed)
        pw = 1 / s.sm
        big = s.fbm(s.span / n, 3, 1, gain=0.4)
        rid = s.fbm(s.span / n / 1.5, 6, 2, mode='ridge', gain=0.46)
        s.h = ((smooth(big, -0.35, 0.5) * 0.45 + rid * 0.75 * smooth(big, -0.5, 0.3)) * tall * pw * smooth(s.T, 0.0, 0.55)).astype(np.float32)
        s.fit(top - 14)
        s.light((0.75, 0.46, -0.28), reach=600)
        c = tones(lit(s, 0.2, 0.12, size=30 * pw), CRAG)
        hold = s.h / (tall * pw) + s.fbm(26 * pw, 4, 9) * 0.22 - s.slope * 0.34
        return s, pw, c, over(c, tones(lit(s, 0.3, 0.05, size=30 * pw), SNOW if snow is None else snow), smooth(hold, line, line + 0.02))
    s, pw, c, cs = peaks(60, 8, 210, 7, 190, 8, 0.12, inks('#5078a0', '#7399b8', '#dfe8e6', '#fbfaf2'))     # shade darker than the sky behind it
    s.print(cs, (0.2, 0.34), hazec)
    out.append(sheet(s, 0.04))
    s, pw, c, cs = peaks(124, 28, 170, 19, 170, 6, 0.3, None)
    tr = s.plant('pine', 5200, 120, FIR, (s.h < 46 * pw) * smooth(s.fbm(s.span / 12, 4, 4), -0.12, 0.05) * (s.slope < 0.34), seed=4)
    s.print(over(cs, tones(lit(s, 0.26, 0.1), MOOR), smooth(-s.h * s.sm, -40, -20)), (0.1, 0.42), hazec)
    s.draw(tr)
    out.append(sheet(s, 0.11))

    s = Strip(200, 64, 110, 950, seed=23)
    s.h = ((s.fbm(s.span / 5, 5, 1, gain=0.44) + 0.08) * 120 / s.sm).astype(np.float32)
    s.light()
    c = tones(lit(s, 0.28, 0.14, size=60), MOOR)
    c = over(c, tones(lit(s, 0.24, 0.1), CRAG), smooth(s.slope, 0.1, 0.16))
    c = over(c, tones(lit(s, 0.4), SNOW), smooth(s.fbm(s.span / 20, 4, 9) + s.h * s.sm * 0.0016, 0.24, 0.26))
    tr = s.plant('pine', 2000, 118, FIR, smooth(s.fbm(s.span / 8, 4, 4), 0.0, 0.16), seed=4)
    s.shadows(tr)
    c = over(c, tones(lit(s, 0.12), MOOR), (s.shadow < 0.5) * 0.7)
    s.print(c, (0.03, 0.28), hazec)
    s.draw(tr)
    out.append(sheet(s, 0.21))

    s = Strip(350, 108, 130, 1100, seed=37)
    s.h = ((s.fbm(s.span / 4, 5, 1, gain=0.42) + 0.04) * 96 / s.sm * smooth(s.T, -0.3, 0.9)).astype(np.float32)
    s.light()
    c = tones(lit(s, 0.24, 0.18, size=40), MOOR)
    c = over(c, tones(lit(s, 0.3, 0.2, size=26), inks('#4d3f4e', '#6f5562', '#96747a', '#b99a92')), smooth(s.fbm(s.span / 9, 3, 12), 0.1, 0.16))
    c = over(c, tones(lit(s, 0.24, 0.1), CRAG), smooth(s.slope, 0.09, 0.15))
    c = over(c, tones(lit(s, 0.4), SNOW), smooth(s.fbm(s.span / 14, 4, 9), 0.29, 0.31))
    tr = s.plant('pine', 260, 150, FIR, smooth(s.fbm(s.span / 5, 4, 4), 0.02, 0.2), seed=4, t=(0.1, 1), vary=0.4)
    s.shadows(tr)
    c = over(c, tones(lit(s, 0.1), MOOR), (s.shadow < 0.5) * 0.7)
    s.print(c, (0.0, 0.14), hazec)
    s.draw(tr)
    out.append(sheet(s, 0.36))
    return dict(sky=['#55788f', '#93adb9', '#c9d2d0', '#ebe8dc'], sun=(0.76, 0.2, 0.05, '#ffffff'), layers=out)


# ── Mars ─────────────────────────────────────────────────────────────
RUST = inks('#6a2a26', '#93402f', '#bd5f3c', '#dd8a55', '#f3b67c')
DUST = inks('#83392c', '#ad5638', '#cf7a4a', '#e8a066', '#f8c88f')


def craters(s, n, r1, r2, seed, deep=0.16):
    rng = np.random.default_rng(seed)
    r = r1 * (r2 / r1) ** (rng.random(n) ** 2.4)
    s.stamp('crater', [(rng.random(), rng.random(), a, a * deep) for a in sorted(r, reverse=True)], 0.12)


def glasshouse(d, k):
    box = [3 * k, 3 * k, 117 * k, 117 * k]
    d.rectangle([0, 56 * k, 120 * k, 62 * k], fill='#e9d8c0')
    d.pieslice(box, 180, 360, fill='#8fc3b4')
    d.pieslice([14 * k, 22 * k, 80 * k, 100 * k], 180, 360, fill='#5f9d7f')
    for x, h, c in ((26, 28, '#2f6b52'), (40, 38, '#3f8259'), (54, 30, '#2f6b52'), (70, 40, '#4b9362'), (86, 26, '#2f6b52'), (98, 16, '#3f8259')):
        d.ellipse([(x - 8) * k, (58 - h) * k, (x + 8) * k, 64 * k], fill=c)
    w = max(1, int(1.6 * k))
    d.arc(box, 180, 360, fill='#fbf1df', width=int(2.4 * k) + 1)
    for q in (22, 42):
        d.arc([(60 - q) * k, 3 * k, (60 + q) * k, 117 * k], 180, 360, fill='#e6efe2', width=w)
    d.line([60 * k, 3 * k, 60 * k, 58 * k], fill='#e6efe2', width=w); d.arc([3 * k, 32 * k, 117 * k, 88 * k], 180, 360, fill='#e6efe2', width=w)
    d.arc([12 * k, 12 * k, 108 * k, 108 * k], 290, 335, fill='#ffffff', width=int(3.2 * k) + 1)
    d.rectangle([0, 57 * k, 120 * k, 64 * k], fill='#dcc6a8'); d.rectangle([50 * k, 46 * k, 70 * k, 64 * k], fill='#b98f6c'); d.rectangle([55 * k, 50 * k, 65 * k, 64 * k], fill='#5a332b')


def mast(d, k):
    w = max(1, int(1.6 * k))
    d.line([20 * k, 4 * k, 20 * k, 90 * k], fill='#e9d8c0', width=int(2.4 * k) + 1); d.line([20 * k, 30 * k, 4 * k, 90 * k], fill='#c9a98c', width=w); d.line([20 * k, 30 * k, 36 * k, 90 * k], fill='#c9a98c', width=w)
    d.pieslice([8 * k, 8 * k, 34 * k, 34 * k], 100, 280, fill='#f4e8d2')


@scene
def domes():
    hazec = rgb('#eab07c')
    out = []
    sky = Sky(330, 51)
    CL = inks('#a8583c', '#c47a52', '#dea070', '#f0c494')
    for u, y, w, h, k in [(0.08, 236, 900, 20, 0.6), (0.35, 262, 760, 14, 0.7), (0.6, 210, 640, 16, 0.45), (0.85, 250, 820, 18, 0.65)]:
        sky.streak(u, y, w, h, CL, k)
    for u, y, r, sd in [(0.13, 104, 20, 4), (0.21, 168, 8, 9)]:       # Phobos and Deimos, a potato and a smaller potato
        n = 7
        q = np.random.default_rng(sd)
        a = q.random(n) * 6.283
        bx, by = u * NX + np.cos(a) * r * K * 0.3, y * K + np.sin(a) * r * K * 0.2
        _blobs(sky.rgb, sky.a, sky.d, bx, by, r * K * (0.72 + 0.2 * q.random(n)), q.random(n) * r * K * 0.1, 0.5, inks('#7d4334', '#b87855', '#e3b487', '#f8dcb4'), sd, 0.0, u * NX, y * K, r * K, -0.1)
    out.append(dict(img=sky.finish(), p=0.012, top=0, sky=True, drift=0.5))

    s = Strip(56, 6, 170, 1000, seed=5)
    pw = 1 / s.sm
    s.h = ((s.fbm(s.span / 7, 4, 1, gain=0.4) + 0.2) * 30 * pw).astype(np.float32)
    for u, r, tall in [(0.24, 520, 128), (0.71, 330, 78), (0.93, 200, 54)]:     # shield volcanoes, calderas and all
        d = s.disc(u, 0.62, r * pw) + s.fbm(110 * pw, 5, int(u * 100)) * 0.06
        cone = np.clip(1 - d, 0, 1) ** 1.35 * tall
        lip = tall * 0.8
        cone = np.where(cone > lip, lip - smooth(cone, lip, lip + 7) * 9, cone)
        s.h = np.maximum(s.h, (cone * pw + s.h * 0.35)).astype(np.float32)
    s.light((0.75, 0.42, -0.26), reach=500)
    c = tones(lit(s, 0.24, 0.12, size=30 * pw), RUST)
    s.print(c, (0.22, 0.56), hazec)
    out.append(sheet(s, 0.045))

    s = Strip(124, 26, 120, 1000, seed=16)
    pw = 1 / s.sm
    n = s.fbm(s.span / 6, 5, 1, gain=0.42)
    s.h = ((smooth(n, 0.02, 0.07) * 40 + smooth(n, 0.16, 0.2) * 34 + smooth(n, 0.3, 0.33) * 24 + (n + 0.4) * 22) * pw * smooth(s.T, 0.12, 0.34)).astype(np.float32)
    s.light()
    c = tones(lit(s, 0.26, 0.12, size=40 * pw), RUST)
    c = over(c, tones(lit(s, 0.34, 0.1, size=60 * pw), DUST), smooth(-s.slope, -0.1, -0.05))
    c = strata(s, c, 110 * pw, 9)
    s.print(c, (0.08, 0.4), hazec)
    out.append(sheet(s, 0.12))

    s = Strip(200, 64, 90, 950, seed=27)
    s.h = ((s.fbm(s.span / 5, 5, 1, gain=0.42) + 0.08) * 90 / s.sm).astype(np.float32)
    craters(s, 60, 30, 260, 3)
    s.light()
    c = tones(lit(s, 0.28, 0.13, size=60), DUST)
    c = over(c, tones(lit(s, 0.22, 0.1), RUST), smooth(s.slope, 0.09, 0.15))
    rock = s.plant('bush', 900, 20, RUST, smooth(s.fbm(s.span / 12, 3, 8), 0.0, 0.3), seed=3)
    s.shadows(rock, 0.5, 0.5)
    for u, t in [(0.3, 0.5), (0.8, 0.45)]:
        s.drop_shadow(u, t, 98, 104); s.drop_shadow(u + 0.04, t - 0.08, 62, 66)
    c = over(c, tones(lit(s, 0.08), DUST), (s.shadow < 0.5) * 0.8)
    s.print(c, (0.02, 0.24), hazec)
    s.draw(rock)
    L = [(55, 50, 10, 14)]
    for u, t in [(0.3, 0.5), (0.8, 0.45)]:
        s.sprite(u, t, 192, 102, lambda d, k: glasshouse(d, k * 1.6), lamps=[(88, 80, 16, 22)])
        s.sprite(u + 0.04, t - 0.08, 120, 64, glasshouse, lamps=L)
        s.sprite(u - 0.032, t, 60, 135, lambda d, k: mast(d, k * 1.5))
    out.append(sheet(s, 0.22))

    s = Strip(350, 106, 110, 1100, seed=33)
    s.h = ((s.fbm(s.span / 4, 5, 1, gain=0.4) + 0.04) * 104 / s.sm * smooth(s.T, -0.3, 0.9)).astype(np.float32)
    craters(s, 34, 34, 300, 12)
    s.light()
    c = tones(lit(s, 0.26, 0.14, size=44), DUST)
    c = over(c, tones(lit(s, 0.2, 0.1), RUST), smooth(s.slope, 0.09, 0.16))
    rock = s.plant('bush', 420, 26, RUST, smooth(s.fbm(s.span / 7, 3, 8), -0.05, 0.3), seed=3, vary=0.7)
    s.shadows(rock, 0.5, 0.5)
    c = over(c, tones(lit(s, 0.06), DUST), (s.shadow < 0.5) * 0.8)
    s.print(c, (0.0, 0.12), hazec)
    s.draw(rock)
    out.append(sheet(s, 0.36))
    return dict(sky=['#4a2524', '#9b4a32', '#d98a58', '#f2b880'], sun=(0.72, 0.28, 0.034, '#fff4e2'), layers=out)


# ── Asteroid Storm: what is left of the city ─────────────────────────
ASH = inks('#1d1220', '#36202e', '#5c333a', '#99503e', '#e58a4a')
CHAR = inks('#170f1b', '#2a1a27', '#472a32', '#7a4238', '#c97544')


def ruin(seed, w, h):
    r = np.random.default_rng(seed)
    cuts = np.cumsum(r.random(7) + 0.3); cuts = cuts / cuts[-1]
    lean = r.random()

    def paint(d, k):
        top = [(0, h * 0.12 * r.random())]
        for c in cuts:
            y = h * (0.06 + 0.26 * abs(c - lean) * r.random() * 2)
            top += [(c * w - 0.5, top[-1][1]), (c * w, y)]
        d.polygon([(x * k, y * k) for x, y in top + [(w, h), (0, h)]], fill='#33202c')
        d.polygon([(x * k, y * k) for x, y in [(w * 0.74, max(0, top[-1][1] - 2)), (w, top[-1][1]), (w, h), (w * 0.74, h)]], fill='#8a4a3c')
        for a in range(int(h / 13)):
            for b in range(int(w * 0.72 / 9)):
                q = r.random()
                if q < 0.72:
                    x, y = 4 + b * 9, 8 + a * 13 + h * 0.2
                    if y < h - 8:
                        d.rectangle([x * k, y * k, (x + 4.6) * k, (y + 7) * k], fill='#ffb45c' if q < 0.06 else '#1c1119')
    return paint


@scene
def storm():
    hazec = rgb('#e0693c')
    out = []
    sky = Sky(330, 61)
    CL = inks('#23142c', '#40203a', '#7c3440', '#cf5b3c', '#ffb062')
    for u, y, w, h, k in [(0.03, 120, 900, 40, 0.9), (0.2, 196, 760, 30, 0.95), (0.36, 84, 860, 34, 0.85), (0.5, 236, 900, 24, 0.95), (0.64, 150, 800, 40, 0.9), (0.8, 210, 700, 28, 0.95), (0.93, 266, 860, 18, 0.95)]:
        sky.streak(u, y, w, h, CL, k)
    out.append(dict(img=sky.finish(), p=0.02, top=0, sky=True, drift=6.0))

    back = (0.8, 0.26, 0.42)                                   # the light is behind the ruins, and low
    s = Strip(56, 6, 150, 900, seed=4)
    pw = 1 / s.sm
    s.h = ((s.fbm(s.span / 6, 5, 1, gain=0.42) + 0.2) * 50 * pw).astype(np.float32)
    for u, r, tall in [(0.2, 210, 128), (0.66, 150, 92)]:
        d = s.disc(u, 0.6, r * pw) + s.fbm(70 * pw, 5, int(u * 100)) * 0.1
        cone = np.clip(1 - d, 0, 1) ** 1.6 * tall
        cone = np.where(cone > tall * 0.74, tall * 0.74 - smooth(cone, tall * 0.74, tall * 0.8) * 12 + s.fbm(14 * pw, 3, 7) * 6, cone)
        s.h = np.maximum(s.h, cone * pw + s.h * 0.4).astype(np.float32)
    s.light(back, reach=500)
    c = tones(lit(s, 0.1, 0.16, size=30 * pw), ASH)
    s.print(c, (0.24, 0.5), hazec)
    out.append(sheet(s, 0.045))

    def city(y1, y2, top, seed, p, haze, n, wide, tall, amp, trees):
        s = Strip(y1, y2, top, 950, seed=seed)
        s.h = ((s.fbm(s.span / 5, 5, 1, gain=0.42) + 0.05) * amp / s.sm * smooth(s.T, -0.3, 0.8)).astype(np.float32)
        craters(s, 26, 40 / s.sm * 0.4, 160 / s.sm * 0.4, seed + 1, 0.2)
        s.light(back)
        c = tones(lit(s, 0.12, 0.18, size=50 / s.sm * 0.3), CHAR)
        ember = smooth(s.fbm(s.span / 22, 4, 13, mode='ridge'), 0.8, 0.83) * smooth(s.fbm(s.span / 8, 3, 14), 0.02, 0.14)
        c = over(c, rgb('#ff8a3c'), ember * 0.75)
        s.print(c, haze, hazec)
        rr = np.random.default_rng(seed)
        blocks = sorted([(rr.uniform(0.2, 0.95), rr.random(), wide * rr.uniform(0.6, 1.3), tall * rr.uniform(0.3, 1.0) ** 1.5) for _ in range(n)], reverse=True)
        for t, u, w, h in blocks:
            s.sprite(u, t, w, h, ruin(int(t * 1e6), w, h), sink=8)
        s.draw(trees(s))
        return s
    s = city(120, 28, 160, 11, 0.12, (0.1, 0.42), 150, 130, 620, 60, lambda s: [])
    out.append(sheet(s, 0.12))
    s = city(200, 64, 130, 18, 0.22, (0.03, 0.26), 34, 92, 330, 74, lambda s: s.plant('bush', 900, 20, CHAR, smooth(s.fbm(s.span / 9, 3, 8), 0.0, 0.3), seed=3))
    out.append(sheet(s, 0.22))
    s = Strip(350, 108, 130, 1100, seed=29)
    s.h = ((s.fbm(s.span / 4, 5, 1, gain=0.42) + 0.04) * 104 / s.sm * smooth(s.T, -0.3, 0.9)).astype(np.float32)
    craters(s, 20, 50, 260, 12, 0.2)
    s.light(back)
    c = tones(lit(s, 0.08, 0.2, size=36), CHAR)
    ember = smooth(s.fbm(s.span / 12, 4, 13, mode='ridge'), 0.84, 0.865) * smooth(s.fbm(s.span / 6, 3, 14), 0.02, 0.14)
    c = over(c, rgb('#ff8a3c'), ember * 0.8)
    s.print(c, (0.0, 0.12), hazec)
    dead = s.plant('bush', 260, 26, CHAR, smooth(s.fbm(s.span / 7, 3, 8), 0.0, 0.3), seed=3)
    rr = np.random.default_rng(5)

    def snag(sd):
        def paint(d, k):
            q = np.random.default_rng(sd)
            def limb(x, y, a, L, w):
                x2, y2 = x + math.sin(a) * L, y - math.cos(a) * L
                d.line([x * k, y * k, x2 * k, y2 * k], fill='#1a1019', width=max(1, int(w * k)))
                d.line([(x + w * 0.3) * k, y * k, (x2 + w * 0.3) * k, y2 * k], fill='#8f4b38', width=max(1, int(w * k * 0.3)))
                if L > 9:
                    for sgn in (-1, 1):
                        if q.random() < 0.9:
                            limb(x2, y2, a + sgn * (0.3 + q.random() * 0.5), L * (0.55 + q.random() * 0.25), w * 0.62)
            limb(55, 118, (q.random() - 0.5) * 0.2, 38, 7)
        return paint
    s.draw(dead)
    for q in sorted([(rr.uniform(0.2, 1), rr.random()) for _ in range(26)], reverse=True):
        s.sprite(q[1], q[0], 110, 120, snag(int(q[0] * 1e6)), sink=3)
    out.append(sheet(s, 0.36))
    return dict(sky=['#170d2b', '#4a1c40', '#a83a3e', '#f0743c'], sun=(0.68, 0.5, 0.11, '#ffdc9c'), layers=out)


# ── Polarity: the station under the lights ───────────────────────────
NIGHTSNOW = inks('#152846', '#234268', '#3f6a94', '#73a3c4', '#c0e2ee')
NIGHTROCK = inks('#0c1730', '#162846', '#264463', '#466c88', '#86aebf')


def coil(d, k):
    P = lambda *q: [(x * k, y * k) for x, y in q]
    w = max(1, int(1.7 * k))
    c1, c2 = '#0e1c36', '#7fb0cc'
    for a, b in ((22, 38), (78, 62)):
        d.line(P((a, 160), (b, 50)), fill=c1, width=int(3.4 * k) + 1); d.line(P((a + 1.4, 160), (b + 1.4, 50)), fill=c2, width=w)
    for i in range(6):
        f, g = i / 6, (i + 1) / 6
        x1, x2, y1 = 22 + 16 * f, 78 - 16 * f, 160 - 110 * f
        X1, X2, y2 = 22 + 16 * g, 78 - 16 * g, 160 - 110 * g
        d.line(P((x1, y1), (X2, y2)), fill='#2a4a6c', width=w); d.line(P((x2, y1), (X1, y2)), fill='#2a4a6c', width=w); d.line(P((X1, y2), (X2, y2)), fill='#3c6488', width=w)
    for y, r in ((50, 24), (41, 20), (32, 24), (22, 15), (14, 9)):
        d.ellipse([(50 - r) * k, (y - 5) * k, (50 + r) * k, (y + 5) * k], fill=c1); d.ellipse([(50 - r * 0.3) * k, (y - 4.6) * k, (50 + r) * k, (y + 1.6) * k], fill=c2)
    d.ellipse([46 * k, 0, 54 * k, 8 * k], fill='#f0fbff')


def hut(d, k):
    d.pieslice([2 * k, 2 * k, 78 * k, 66 * k], 180, 360, fill='#2a4668'); d.pieslice([30 * k, 3 * k, 77 * k, 65 * k], 270, 360, fill='#8cb8d0'); d.rectangle([2 * k, 34 * k, 78 * k, 42 * k], fill='#1a2f4e')
    for x in (16, 30, 44): d.rectangle([x * k, 22 * k, (x + 7) * k, 30 * k], fill='#ffd98a')


@scene
def coils():
    hazec = rgb('#38648c')
    out = []
    moon = (0.7, 0.5, -0.2)

    def peaks(y1, y2, top, seed, tall, n, haze, p):
        s = Strip(y1, y2, top, 2600, seed=seed)
        pw = 1 / s.sm
        big = s.fbm(s.span / n, 3, 1, gain=0.4)
        s.h = ((smooth(big, -0.4, 0.5) * 0.5 + s.fbm(s.span / n / 1.5, 6, 2, mode='ridge', gain=0.46) * 0.7 * smooth(big, -0.5, 0.3)) * tall * pw * smooth(s.T, 0, 0.55)).astype(np.float32)
        s.fit(top - 10)
        s.light(moon, reach=600)
        c = tones(lit(s, 0.14, 0.12, size=30 * pw), NIGHTROCK)
        c = over(c, tones(lit(s, 0.16, 0.05, size=30 * pw), NIGHTSNOW), smooth(s.h / (tall * pw) + s.fbm(26 * pw, 4, 9) * 0.22 - s.slope * 0.4, 0.02, 0.04))
        s.print(c, haze, hazec)
        return s
    out.append(sheet(peaks(56, 7, 130, 8, 120, 7, (0.4, 0.62), 0.045), 0.045))
    s = peaks(120, 28, 110, 21, 110, 6, (0.16, 0.44), 0.12)
    out.append(sheet(s, 0.12))
    for y1, y2, top, seed, p, haze, size, n in [(200, 64, 130, 34, 0.22, (0.05, 0.3), 190, 9), (350, 108, 150, 47, 0.36, (0.0, 0.14), 190, 4)]:
        s = Strip(y1, y2, top, 1000, seed=seed)
        s.h = ((s.fbm(s.span / 5, 5, 1, gain=0.38) + 0.06) * 92 / s.sm * smooth(s.T, -0.4, 0.8)).astype(np.float32)
        drift = np.sin(s.Z * 0.11 + s.X / s.span * 2 * math.pi * round(s.span * 0.004) + s.fbm(260, 2, 9) * 8)
        s.h += (smooth(drift, 0.0, 1.0) * 1.5 * smooth(s.fbm(s.span / 7, 2, 19), -0.1, 0.25)).astype(np.float32)
        s.light(moon)
        c = tones(lit(s, 0.14, 0.12, size=50), NIGHTSNOW)
        c = over(c, tones(lit(s, 0.1, 0.1), NIGHTROCK), np.maximum(smooth(s.slope, 0.1, 0.16), smooth(s.fbm(s.span / 14, 4, 5), 0.24, 0.27)))
        rr = np.random.default_rng(seed)
        spots = [((q + rr.random() * 0.6) / n, rr.uniform(0.35, 0.9)) for q in range(n)]
        for u, t in spots:
            s.drop_shadow(u, t, 26, 120)
        tr = s.plant('pine', 700 if p < 0.3 else 90, 80 if p < 0.3 else 120, inks('#0d1b34', '#16304c', '#28506a', '#5c8ea6'), smooth(s.fbm(s.span / 7, 4, 4), 0.1, 0.24), seed=4, t=(0.2, 1))
        s.shadows(tr)
        c = over(c, tones(lit(s, 0.02), NIGHTSNOW), (s.shadow < 0.5) * 0.7)
        s.print(c, haze, hazec)
        s.draw(tr)
        for u, t in sorted(spots, key=lambda q: -q[1]):
            s.sprite(u, t, 100, 162, coil, lamps=[(47, 1, 6, 6)])
        u, t = spots[1]
        s.sprite(u + 0.03, t - 0.05, 80, 42, hut, lamps=[(16, 22, 7, 8), (30, 22, 7, 8), (44, 22, 7, 8)])
        out.append(sheet(s, p))
    return dict(sky=['#070d20', '#122549', '#264d78', '#4a7fa2'], sun=(0.78, 0.2, 0.04, '#eaf6ff'), layers=out)


# ── Underground ──────────────────────────────────────────────────────
CAVE = inks('#1c1218', '#35222a', '#5a3a38', '#8f5d44', '#cf9458')
CRYST = inks('#24485a', '#37758a', '#63b0b8', '#b6ecdf')
AMETH = inks('#43295c', '#6d458c', '#a878c0', '#e6c2ec')


def crystal(ramp, sd):
    r = np.random.default_rng(sd)
    hx = ['#%02x%02x%02x' % tuple(int(v * 255) for v in c) for c in ramp]

    def paint(d, k):
        for q in sorted([(r.random() * 0.6 + 0.35, (r.random() - 0.5) * 1.5) for _ in range(9)]):
            L, a = 74 * q[0], q[1] * (1.2 - q[0])
            x, y = 45 + a * 22, 80
            tx, ty = x + math.sin(a) * L, y - math.cos(a) * L
            nx, ny = math.cos(a) * 5.4, math.sin(a) * 5.4
            sx, sy = x + (tx - x) * 0.82, y + (ty - y) * 0.82
            P = lambda *z: [(u * k, v * k) for u, v in z]
            d.polygon(P((x - nx, y - ny), (sx - nx, sy - ny), (tx, ty), (sx, sy), (x, y)), fill=hx[1]); d.polygon(P((x, y), (sx, sy), (tx, ty), (sx + nx, sy + ny), (x + nx, y + ny)), fill=hx[2])
            d.polygon(P((sx, sy), (tx, ty), (sx + nx, sy + ny)), fill=hx[3])
    return paint


def toadstool(d, k):
    for x, h, w in ((22, 38, 16), (44, 50, 21), (62, 30, 13)):
        d.polygon([((x - 3) * k, 70 * k), ((x - 2) * k, (70 - h) * k), ((x + 2) * k, (70 - h) * k), ((x + 3.4) * k, 70 * k)], fill='#d8b48a')
        d.pieslice([(x - w) * k, (70 - h - w * 0.8) * k, (x + w) * k, (70 - h + w * 0.8) * k], 180, 360, fill='#c0713a')
        d.pieslice([(x - w * 0.3) * k, (70 - h - w * 0.8) * k, (x + w) * k, (70 - h + w * 0.7) * k], 270, 360, fill='#f0ae5c')
        d.rectangle([(x - w) * k, (70 - h) * k, (x + w) * k, (70 - h + 2) * k], fill='#ffe0a0')


@scene
def cavern():
    hazec = rgb('#d99a55')
    out = []
    glow = (0.42, 0.5, 0.5)                                     # daylight, or something like it, from further in

    def hall(y1, y2, up, seed, p, haze, amp, groups, tall, deco, lake):
        parts = []
        for roof in (0, 1):
            s = Strip(up if roof else y1, y2, up if roof else y1, 950, seed=seed + roof * 5)
            pw = 1 / s.sm
            s.h = ((s.fbm(s.span / 5, 5, 1, gain=0.45) + 0.1) * amp * pw).astype(np.float32)
            rr = np.random.default_rng(seed + roof)
            hang = []
            for g in range(groups):                             # dripstone keeps company
                u, t, big = rr.random(), rr.uniform(0.05, 1), rr.uniform(0.45, 1)
                for q in range(rr.integers(3, 8)):
                    k = big * rr.uniform(0.25, 1)
                    hang.append(((u + rr.normal() * 0.018) % 1, np.clip(t + rr.normal() * 0.07, 0, 1), pw * (16 + 34 * k) * (1.0 if roof else 1.25), pw * tall * k ** 1.3 * (1.3 if roof else 0.8)))
            s.stamp('spike', hang, 0.35)
            s.h += (s.fbm(16 * pw, 2, 41, stretch=0.35) * 5 * pw * smooth(s.h, amp * 0.6 * pw, amp * 1.4 * pw)).astype(np.float32)
            s.light(glow, cast=0.8, reach=200)
            v = lit(s, 0.12, 0.07, size=120 * pw)
            v = v * (0.62 + 0.38 * s.T)                         # darker the nearer it comes
            if roof:                                            # the ceiling keeps its voice down
                v = 0.3 + (v - 0.34) * smooth(s.h, amp * 0.4 * pw, amp * 0.9 * pw) * 0.6 + (v - 0.34) * 0.3 + s.T * 0.12
            c = tones(v, CAVE)
            if roof:
                s.print(c, haze, hazec)
            else:
                wet = smooth(-s.fbm(s.span / 5, 4, 12) + lake, 0.1, 0.12) * (s.h < amp * 0.55 * pw)
                w = tones(0.3 + 0.6 * s.T, inks('#28434e', '#3f7276', '#73a792', '#e6cf96'))
                w = over(w, rgb('#ffeec0'), (s.glints(int(60 * 0.36 / p), long=10) > 0.48) * 0.7)
                s.print(over(c, w, wet), haze, hazec)
                s.reflect(wet, 0.34, 2.4)
                for q in range(deco):
                    u, t = rr.random(), rr.uniform(0.2, 0.95)
                    i, j = s.at(u, t)
                    if wet[i, j] > 0.1:
                        continue
                    if rr.random() < 0.62:
                        z = rr.uniform(0.8, 1.7)
                        s.sprite(u, t, 90 * z, 82 * z, lambda d, k, f=crystal(CRYST if rr.random() < 0.55 else AMETH, q + seed), z=z: f(d, k * z), sink=4)
                    else:
                        s.sprite(u, t, 84, 70, toadstool, sink=3)
            parts.append(s.finish())
        f, r = parts[0], parts[1][::-1]
        H = int(round((up + y1) * PRINT))
        img = np.zeros((H, f.shape[1], 4), np.float32)
        img[:min(H, len(r))] = r[:H]
        o = H - len(f)                                          # the floor strip reaches y1 up; the roof reaches up
        n = f if o >= 0 else f[-o:]
        o = max(0, o)
        al = n[..., 3:]
        img[o:, :, :3] = np.where(al > 1e-3, img[o:, :, :3] * (1 - al) + n[..., :3] * al, img[o:, :, :3])
        img[o:, :, 3:] = 1 - (1 - img[o:, :, 3:]) * (1 - al)
        return dict(img=img, p=p, top=up, lamps=[], cap=[0.05, 0.035, 0.05])
    out.append(hall(60, 9, 80, 4, 0.05, (0.42, 0.86), 26, 14, 60, 0, 0.1))
    out.append(hall(140, 38, 190, 13, 0.12, (0.16, 0.56), 40, 9, 120, 12, 0.08))
    out.append(hall(240, 92, 330, 22, 0.22, (0.03, 0.3), 56, 6, 190, 14, 0.02))
    out.append(hall(400, 168, 620, 31, 0.36, (0.0, 0.08), 66, 3, 240, 8, -0.05))
    return dict(sky=['#1b1318', '#5a3a30', '#f2c67c', '#f7d596'], sun=None, layers=out)


# ── Tropicália: cut paper ────────────────────────────────────────────
@scene
def concrete():
    out = []
    flat = 0.12

    def coast(y1, y2, top, seed, p, amp, loaves, ramp, sea=None, ground=None, soft=flat):
        s = Strip(y1, y2, top, 900, seed=seed)
        pw = 1 / s.sm
        g = (s.fbm(s.span / 4, 2, 1, gain=0.3) + (0.02 if sea is not None else 0.3)) * amp * pw
        s.h = np.maximum(g, 0).astype(np.float32) if sea is not None else g.astype(np.float32)
        s.stamp('loaf', [(u, t, r * pw, h * pw) for u, t, r, h in loaves], 0.3)
        s.fit(top - 8)
        s.light((0.8, 0.5, -0.12), cast=0)
        c = tones(0.2 + s.lam * 0.9, ramp, soft)
        if ground is not None:
            c = over(c, tones(0.2 + s.lam * 0.9, ground, soft), s.h < 6 * pw)
        if sea is not None:
            wave = np.sin(s.T * 60 + np.sin(s.X / s.span * 2 * math.pi * 40) * 1.6) > 0
            c = over(c, over(np.broadcast_to(sea[0], c.shape), sea[1], wave), s.h < 0.5 * pw)
        s.print(c, (0, 0), rgb('#ff9a5c'))
        return s

    def tower(col, side, dark, floors, w):
        def paint(d, k):
            h = floors * 13 + 24
            d.rectangle([0, 0, w * k, (h - 16) * k], fill=col); d.rectangle([w * 0.72 * k, 0, w * k, (h - 16) * k], fill=side)
            for f in range(floors): d.rectangle([4 * k, (6 + f * 13) * k, w * 0.68 * k, (12 + f * 13) * k], fill=dark)
            for q in range(4): x = 3 + q * (w - 8) / 3; d.polygon([(x * k, (h - 16) * k), ((x + 4) * k, (h - 16) * k), ((x + 2) * k, h * k)], fill=side)
        return paint

    def disc(d, k):
        d.pieslice([4 * k, 4 * k, 96 * k, 60 * k], 0, 180, fill='#fff4dc'); d.pieslice([50 * k, 4 * k, 96 * k, 60 * k], 0, 90, fill='#f3cf9c'); d.rectangle([42 * k, 56 * k, 58 * k, 78 * k], fill='#fff4dc'); d.rectangle([0, 78 * k, 100 * k, 83 * k], fill='#fff4dc')

    s = coast(56, 6, 200, 3, 0.05, 20, [(0.1, 0.5, 90, 92), (0.17, 0.55, 56, 60), (0.36, 0.5, 60, 168), (0.42, 0.55, 110, 74), (0.66, 0.5, 84, 116), (0.73, 0.6, 50, 150), (0.9, 0.5, 120, 80)],
              inks('#e8486c', '#f56b5e', '#ff8f55'), sea=(rgb('#f2b134'), rgb('#ffcf5c')))
    out.append(sheet(s, 0.05))
    s = coast(126, 28, 190, 9, 0.12, 34, [(0.05, 0.6, 120, 70), (0.24, 0.55, 70, 150), (0.3, 0.6, 120, 82), (0.55, 0.6, 150, 66), (0.8, 0.55, 80, 168), (0.86, 0.65, 130, 80)],
              inks('#8f2a68', '#c03470', '#e8486c'), sea=(rgb('#1a7f8c'), rgb('#2ba39b')))
    out.append(sheet(s, 0.12))
    s = coast(204, 66, 150, 15, 0.22, 46, [(0.15, 0.7, 260, 90), (0.62, 0.7, 340, 74)], inks('#1d6b4a', '#2f9a55', '#7cc254'), ground=inks('#e9b84a', '#ffd166', '#ffe59a'))
    palms = s.plant('palm', 150, 120, inks('#0f5a45', '#1c8a52', '#4fb85a', '#a5d860'), (s.h < 60 / s.sm) * 0.9, seed=3, trunk='#7a2e4a')
    rr = np.random.default_rng(4)
    for u, col, side, dark, fl, w in [(0.03, '#fff0d2', '#f0b27c', '#2456c8', 13, 74), (0.075, '#ff6f59', '#c03470', '#ffe3b0', 9, 64), (0.34, '#2456c8', '#17337f', '#ffd166', 16, 60), (0.385, '#fff0d2', '#f0b27c', '#e8486c', 10, 90), (0.43, '#ffd166', '#e08a3c', '#8f2a68', 7, 74), (0.8, '#e8486c', '#8f2a68', '#ffe3b0', 14, 66), (0.845, '#fff0d2', '#f0b27c', '#1a7f8c', 11, 84)]:
        s.sprite(u, 0.62, w * 1.3, (fl * 13 + 24) * 1.3, lambda d, k, f=tower(col, side, dark, fl, w): f(d, k * 1.3))
    s.sprite(0.52, 0.55, 190, 160, lambda d, k: disc(d, k * 1.9))
    s.draw(palms)
    out.append(sheet(s, 0.22))
    s = Strip(350, 108, 170, 1000, seed=22)
    s.h = ((s.fbm(s.span / 3, 2, 1, gain=0.3) + 0.1) * 90 / s.sm).astype(np.float32)
    s.light((0.8, 0.5, -0.12), cast=0)
    row = np.log(s.z / s.z[0])[:, None] * 21                  # the calçadão, in a quieter pair of inks than Copacabana's
    wave = np.sin(row + np.sin(s.X / s.span * 2 * math.pi * 26) * 1.5) > 0
    c = over(np.broadcast_to(rgb('#ffdcae'), s.X.shape + (3,)), rgb('#e9825f'), wave)
    beds = smooth(s.fbm(s.span / 7, 2, 9), 0.06, 0.064)
    c = over(c, tones(0.3 + s.lam * 0.6 + s.fbm(s.span / 5, 2, 4) * 0.7, inks('#0f5a45', '#1c8a52', '#4fb85a'), flat), beds)
    s.print(c, (0, 0.0), rgb('#ff9a5c'))
    s.draw(s.plant('palm', 80, 190, inks('#0f5a45', '#1c8a52', '#4fb85a', '#a5d860'), beds, seed=3, t=(0.2, 1), trunk='#7a2e4a') + s.plant('bush', 300, 40, inks('#8f2a68', '#e8486c', '#ff8f55', '#ffd166'), beds, seed=5))
    out.append(sheet(s, 0.36))
    return dict(sky=['#ffb52e', '#ffa143', '#ff8a58', '#ff7a62'], sun=(0.62, 0.3, 0.13, '#fff1c0'), layers=out)


# ── Cartographies: an engraving ──────────────────────────────────────
@scene
def charts():
    out = []
    ink, paper = rgb('#2f271c'), rgb('#f1e7cf')

    def plate(y1, y2, top, seed, p, n, amp, ridge, wash, haze, line, sea=False):
        s = Strip(y1, y2, top, 1800, seed=seed)
        pw = 1 / s.sm
        big = s.fbm(s.span / n, 4, 1, gain=0.42)
        s.h = big * amp * pw
        if ridge:
            s.h = (smooth(big, -0.25, 0.4) * (0.3 + 0.8 * s.fbm(s.span / n / 1.6, 5, 2, mode='ridge', gain=0.45)) * amp * pw * smooth(s.T, 0, 0.5)).astype(np.float32)
        if sea:
            s.h = np.maximum(s.h, 0)
        s.h = s.h.astype(np.float32)
        s.fit(top - 8)
        s.light((0.72, 0.5, -0.2), reach=500)
        s.print(np.zeros(s.X.shape + (3,), np.float32) + paper, (0, 0), paper)
        v = s.mask(np.clip(lit(s, 0.2, 0.1, size=24 * pw), 0, 1) + 0.001)
        g = s.mask(s.T.repeat(NX, 1))                                          # depth, for lines that hug the land
        wet = s.mask(s.h <= 0.3 * pw) if sea else np.zeros_like(v)
        yy = np.arange(s.H, dtype=np.float32)[:, None] / K
        xx = np.arange(NX, dtype=np.float32)[None] / K
        on = s.a > 0.5
        g = np.maximum(g, 0.03)
        rows = np.abs(((g ** 0.8) * line) % 1 - 0.5) * 2                        # 1 mid-line
        hat = np.abs(((xx * 0.9 + yy * 1.1) / 4.2) % 1 - 0.5) * 2
        k1 = (rows > 0.62 + 0.5 * smooth(v, 0.2, 0.86) - 0.12) & (g > 0.035)
        k2 = (hat > 0.66) & (v < 0.36)
        k3 = (np.abs(((xx * -0.7 + yy * 1.2) / 4.6) % 1 - 0.5) * 2 > 0.7) & (v < 0.24)
        inked = (k1 | k2 | k3) & on
        inked = np.where(wet > 0.5, (rows > 0.8) & (np.sin(xx * 0.18 + np.floor(g ** 0.8 * line) * 1.7) > -0.2), inked)
        edge = on & ((np.roll(s.d, 3, 0) - s.d) > 0.02) & (wet < 0.5)                          # an outline wherever land falls away
        col = np.broadcast_to(rgb(wash), s.rgb.shape) * 1.0
        col = over(col, rgb('#cbd9cf'), wet * 0.9)
        col = over(col, paper, smooth(v, 0.5, 0.8) * 0.7 * (1 - wet))
        col = over(col, ink, inked * (0.8 - haze)); col = over(col, ink, edge * (0.95 - haze))
        s.rgb = col.astype(np.float32)
        return s
    s = plate(60, 7, 130, 3, 0.05, 6, 130, True, '#ece0c2', 0.34, 26, sea=True)
    out.append(sheet(s, 0.05))
    s = plate(128, 28, 100, 12, 0.12, 5, 104, True, '#e6d7b2', 0.2, 30, sea=True)
    out.append(sheet(s, 0.12))
    s = plate(350, 92, 110, 25, 0.3, 4, 120, False, '#ddcb9f', 0.05, 46)
    tr = s.plant('round', 160, 58, inks('#4a3e2c', '#8a7750', '#c9b683', '#efe3c2'), smooth(s.fbm(s.span / 6, 3, 4), 0.02, 0.16), seed=4, trunk='#2f271c')
    s.draw(tr)
    out.append(sheet(s, 0.3))
    return dict(sky=['#efe4ca', '#f3e9d2', '#f5edd9', '#f5edd9'], sun=None, layers=out)


# ── The Vault: a research institute, about 1962 ──────────────────────
class Flat:
    """A sheet of cut paper: flat shapes in virtual px, wrapping at PERIOD."""
    Q = PRINT * 2

    def __init__(self, high, top):
        self.top, self.H = top, high
        self.im = Image.new('RGBA', (int(round(PERIOD * self.Q)), int(high * self.Q)))
        self.lamps = []

    def _each(self, x1, x2):
        return [o for o in (-PERIOD, 0, PERIOD) if x2 + o > 0 and x1 + o < PERIOD]

    def _put(self, box, paint, a):
        """Paint through a patch, so translucent shapes blend instead of cutting holes."""
        q = self.Q
        for o in self._each(box[0], box[2]):
            x0, y0 = int((box[0] + o) * q) - 2, int(box[1] * q) - 2
            m = Image.new('L', (int((box[2] - box[0]) * q) + 5, int((box[3] - box[1]) * q) + 5))
            c = paint(ImageDraw.Draw(m), lambda x, y: ((x + o) * q - x0, y * q - y0))
            tile = Image.new('RGBA', m.size, c)
            tile.putalpha(m.point(lambda v: int(v * a)))
            self.im.alpha_composite(tile.crop((max(0, -x0), max(0, -y0)) + m.size), (max(0, x0), max(0, y0)))

    def poly(self, c, pts, a=1.0):
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        self._put((min(xs), min(ys), max(xs), max(ys)), lambda d, t: (d.polygon([t(*p) for p in pts], fill=255), c)[1], a)

    def disc(self, c, x, y, r, ry=None, a=1.0):
        ry = ry or r
        self._put((x - r, y - ry, x + r, y + ry), lambda d, t: (d.ellipse([*t(x - r, y - ry), *t(x + r, y + ry)], fill=255), c)[1], a)

    def rect(self, c, x, y, w, h, r=0, a=1.0):
        self._put((x, y, x + w, y + h), lambda d, t: (d.rounded_rectangle([*t(x, y), *t(x + w, y + h)], r * self.Q, fill=255), c)[1], a)

    def line(self, c, pts, w, a=1.0):
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        self._put((min(xs) - w, min(ys) - w, max(xs) + w, max(ys) + w), lambda d, t: (d.line([t(*p) for p in pts], fill=255, width=int(w * self.Q), joint='curve'), c)[1], a)

    def within(self, mask, c, paint):
        """Shade confined to a disc: mask is (x, y, r); paint draws in white on black."""
        x, y, r = mask
        def f(d, t):
            paint(d, t)
            m = d._image
            clip = Image.new('L', m.size); ImageDraw.Draw(clip).ellipse([*t(x - r, y - r), *t(x + r, y + r)], fill=255)
            m.paste(Image.fromarray(np.minimum(np.asarray(m), np.asarray(clip))))
            return c
        self._put((x - r, y - r, x + r, y + r), f, 1.0)

    def finish(self):
        im = self.im.resize((4096, int(self.H * PRINT)), Image.BOX)
        return np.asarray(im, np.float32) / 255


def golfball(s, x, y, r, lit_, shade_, dim, rows):
    """A disc, a crescent of shadow, and just enough dimples."""
    s.disc(lit_, x, y, r)
    def crescent(d, t):
        d.rectangle([0, 0, *d.im.size], fill=255)
        d.ellipse([*t(x - r * 0.86, y - r * 1.12), *t(x + r * 1.12, y + r * 0.80)], fill=0)
    s.within((x, y, r), shade_, crescent)
    def dimples(d, t):
        for i in range(rows):
            la = ((i + 0.5) / rows - 0.5) * math.pi
            n = max(1, round(math.cos(la) * rows))
            for j in range(n):
                lo = ((j + 0.5) / n - 0.5) * math.pi
                px, py = x + math.cos(la) * math.sin(lo) * r, y + math.sin(la) * r
                w, h = r / rows * 0.92 * max(0.16, math.cos(lo)), r / rows * 0.92 * max(0.16, math.cos(la))
                d.ellipse([*t(px - w, py - h), *t(px + w, py + h)], fill=110)
    s.within((x, y, r), dim, dimples)


@scene
def vault():
    deep, wall_, niche, mid, pale, mint, cream = '#17323b', '#1f424b', '#2a545b', '#3f7476', '#86b3a8', '#b9e0cc', '#f1ead0'
    coral, amber, dark = '#c0624a', '#cf9d50', '#122832'
    n = 5
    B = PERIOD / n

    # the far wall: five rounded niches, one large idea in each
    s = Flat(780, 640)
    s.rect(wall_, -10, -10, PERIOD + 20, 800)
    s.rect(deep, -10, -10, PERIOD + 20, 150)
    fl = 684
    mid_y = 452
    for q in range(n):
        x = (q + 0.5) * B
        s.rect(niche, x - 215, 214, 430, 560, 90)
    s.rect(deep, -10, fl, PERIOD + 20, 200)
    s.rect(mid, -10, fl, PERIOD + 20, 4, a=0.6)

    x = 0.5 * B                                              # the detector
    for r, c in ((172, mid), (150, wall_), (138, coral), (104, wall_), (94, mid), (60, wall_), (46, pale), (26, mint)):
        s.disc(c, x, mid_y, r)
    for j in range(12):
        t = (j + 0.5) * math.pi / 6
        s.line(niche, [(x + math.cos(t) * 149, mid_y + math.sin(t) * 149), (x + math.cos(t) * 174, mid_y + math.sin(t) * 174)], 6)
    s.lamps.append([x, mid_y - 640, 0, 60, 1])

    x = 1.5 * B                                              # glassware
    base = 612
    s.rect(mid, x - 175, base, 350, 10, 5)
    def flask(cx, w, h, neck, c):
        tilt = lambda y: neck + (w - neck) * min(1, max(0, (y - (base - h * 0.66)) / (h * 0.66)))
        s.poly(pale, [(cx - neck, base - h), (cx + neck, base - h), (cx + neck, base - h * 0.66), (cx + w, base), (cx - w, base), (cx - neck, base - h * 0.66)], 0.42)
        y = base - h * 0.36
        s.poly(c, [(cx - tilt(y), y), (cx + tilt(y), y), (cx + w, base), (cx - w, base)])
        s.rect(pale, cx - neck - 7, base - h - 8, neck * 2 + 14, 11, 5)
    flask(x - 84, 84, 250, 21, coral)
    s.rect(pale, x + 20, base - 300, 44, 300, 22, a=0.42); s.rect(amber, x + 20, base - 170, 44, 170, 22); s.rect(amber, x + 20, base - 170, 44, 40); s.rect(pale, x + 13, base - 306, 58, 11, 5)
    s.disc(pale, x + 122, base - 52, 52, a=0.42); s.rect(pale, x + 108, base - 176, 28, 80, a=0.42); s.rect(pale, x + 101, base - 182, 42, 11, 5)
    s.within((x + 122, base - 52, 52), mint, lambda d, t: d.rectangle([*t(x + 60, base - 56), *t(x + 190, base + 10)], fill=255))
    for cx, y, w, h, m in ((x - 84, base - 10, 60, 74, 4), (x + 42, base - 14, 14, 144, 4), (x + 122, base - 10, 30, 40, 3)):
        for j in range(m):
            s.lamps.append([cx + w * (((j * 37 + 11) % 20) / 10 - 1) * 0.6, y - 640, 2.0 + (j * 7 % 3) * 1.1, h, 2])

    x = 2.5 * B                                              # the Ball
    s.poly(coral, [(x - 96, 566), (x + 96, 566), (x + 128, fl), (x - 128, fl)]); s.poly('#a0503f', [(x - 96, 566), (x - 40, 566), (x - 62, fl), (x - 128, fl)])
    golfball(s, x, mid_y - 14, 158, '#a9c6b6', '#7ba298', '#4d7f7c', 9)

    x = 3.5 * B                                              # a dial, creeping up
    s.disc(mid, x, mid_y, 168); s.disc('#a9c6b6', x, mid_y, 150)
    for j in range(9):
        t = math.pi * (0.80 + j / 8 * 1.40)
        r1 = 108 if j % 4 == 0 else 120
        s.line(deep if j < 6 else coral, [(x + math.cos(t) * r1, mid_y + math.sin(t) * r1), (x + math.cos(t) * 134, mid_y + math.sin(t) * 134)], 9 if j % 4 == 0 else 6)
    s.lamps.append([x, mid_y - 640, 104, 7, 3])

    x = 4.5 * B                                              # the atom, as understood by golfers
    for j in range(3):
        t = j * math.pi / 3 + math.pi / 2
        p = [(math.cos(a) * 172, math.sin(a) * 58) for a in np.linspace(0, 2 * math.pi, 90)]
        s.line('#6b9a94', [(x + a * math.cos(t) - b * math.sin(t), mid_y + a * math.sin(t) + b * math.cos(t)) for a, b in p], 6)
        s.lamps.append([x, mid_y - 640, 172, 58, 4, round(t, 3)])
    golfball(s, x, mid_y, 44, '#a9c6b6', '#7ba298', '#4d7f7c', 5)
    out = [dict(img=s.finish(), p=0.06, top=640, lamps=s.lamps, cap=[float(v) for v in rgb(deep)])]

    # in front: lily-pad columns, and lamps hung between them
    s = Flat(1050, 660)
    n, floory = 4, 736
    C = PERIOD / n
    s.rect(dark, -10, floory, PERIOD + 20, 400)
    s.rect('#1b3a43', -10, floory, PERIOD + 20, 5)
    for q in range(n):
        x = (q + 0.5) * C
        for w, a in ((190, 0.30), (130, 0.35), (74, 0.45)):
            s.disc('#2a545b', x, floory + 52, w, w * 0.13, a=a)
        s.rect('#0f222b', x - 1.6, -10, 3.2, 320)
        for r, a in ((92, 0.05), (62, 0.08), (38, 0.12)):
            s.disc(cream, x, 324, r, a=a)
        s.disc(cream, x, 324, 19); s.rect('#0f222b', x - 9, 298, 18, 9, 3)
        x = q * C
        flare = [(13 + 9 * v + 152 * max(0, (v - 0.72) / 0.28) ** 3.2, floory - v * (floory - 228)) for v in np.linspace(0, 1, 60)]   # slim at the floor, a saucer at the top
        side = lambda k: [(x + k * w, y) for w, y in flare]
        s.poly(dark, side(-1) + side(1)[::-1])
        s.poly('#1b3a43', [(x + w * 0.38, y) for w, y in flare] + side(1)[::-1])
        s.rect(dark, x - 182, 210, 364, 20, 8); s.rect('#1b3a43', x + 4, 210, 178, 20, 8)
        s.rect(dark, x - 24, floory - 8, 48, 14, 4)
        s.rect('#0d1e26', x - 13, floory + 5, 26, 260, a=0.55)
    s.rect(dark, -10, -10, PERIOD + 20, 160)
    out.append(dict(img=s.finish(), p=0.14, top=660, lamps=[], cap=[float(v) for v in rgb(dark)]))
    return dict(sky=[deep, wall_, niche, niche], sun=None, layers=out)


# ── The Spire: inside a very tall idea ───────────────────────────────
STONE = inks('#37355f', '#544f82', '#7a73a6', '#a59cc6', '#d6c9dd')
IVY = inks('#2c4a50', '#3f6a5a', '#649064', '#9ab877')


@scene
def wall():
    hazec = rgb('#f3cdb8')
    out = []
    s = Strip(330, 6, 90, 1200, seed=6)                         # the country, seen from a window
    s.h = ((s.fbm(s.span / 5, 4, 1, gain=0.36) + 0.2) * 60 / s.sm * smooth(s.T, 0, 0.8)).astype(np.float32)
    hedged(s, s.span / 26, tall=30, wide=16)
    s.light()
    DUSK = [f + (rgb('#7a73a6') - f) * 0.45 for f in FIELD]
    keep = FIELD[:]
    FIELD[:] = DUSK
    c, k, edge = farmland(s, s.span / 26)
    FIELD[:] = keep
    river = smooth(-np.abs(s.fbm(s.span / 3, 3, 21)), -0.02, -0.012)
    c = over(c, rgb('#f7dcc6'), river)
    tr = s.plant('bush', 3600, 60, HEDGE + (rgb('#5f5c94') - HEDGE) * 0.4, smooth(s.fbm(s.span / 10, 4, 6), 0.1, 0.2), seed=3)
    s.shadows(tr[::2])
    c = over(c, tones(lit(s, 0.18), STONE), (s.shadow < 0.5) * 0.5)
    s.print(c, (0.1, 0.66), hazec)
    s.draw(tr)
    out.append(sheet(s, 0.05, py=0.05))
    sky = Sky(720, 71)
    CL = inks('#a08fc0', '#c5aecb', '#e8c9cc', '#f9e0cf', '#fff4e4')
    r = np.random.default_rng(9)
    for q in range(16):
        sky.cumulus((q + r.random()) / 16, 90 + (q * 263 % 600), 240 + 260 * r.random(), 80 + 60 * r.random(), CL, depth=0.5)
    out.append(dict(img=sky.finish(), p=0.1, py=0.12, top=0, tile=True, drift=5))

    T = PERIOD / 2
    s = Relief(T, T, 0, 21)
    n = 20
    hh = T / n
    row = np.floor(s.y / hh).astype(int)
    q = s.x / T * 10 + (row % 2) * 0.5 + (_hash2(row.astype(np.int64), row.astype(np.int64) * 0, 3) - 0.5) * 0.3
    ix = np.floor(q).astype(np.int64) % 10
    # some blocks are two short ones
    split = _hash2(*np.broadcast_arrays(ix, row.astype(np.int64)), 8) < 0.34
    fx = q - np.floor(q)
    cx = np.where(split, np.minimum(np.abs(fx - 0.5), np.minimum(fx, 1 - fx)), np.minimum(fx, 1 - fx)) * T / 10
    fy = s.y / hh - row
    e = np.minimum(cx, np.minimum(fy, 1 - fy) * hh)
    tone = _hash2(*np.broadcast_arrays(ix * 2 + (split & (fx > 0.5)), row.astype(np.int64)), 5)
    rough = s.fbm(46, 5, 2, tile=True)
    s.h = (smooth(e, 1.0, 6.5) * (4 + tone * 3) + rough * 2.4).astype(np.float32)
    # two windows
    ivy = np.zeros_like(s.h)
    hole = np.zeros_like(s.h)
    for (u, y, w, tall) in ((0.27, 330, 108, 330), (0.77, 1010, 108, 330)):
        x = (s.x - u * T + T / 2) % T - T / 2
        yy = s.y - y
        R_ = w * 1.5                                            # a pointed arch: two big circles leaning together
        pt = lambda w: np.where(yy > 0, w - np.abs(x), np.minimum(R_ - np.hypot(np.abs(x) + R_ - w, yy), 1e3))
        A = np.where(yy < tall, pt(w), -1e3)
        A = np.minimum(A, tall - yy)
        s.h = np.where(A > -26, 10 + rough * 2 + smooth(-np.abs(A + 20), -7, -4) * 9, s.h)
        s.h = np.where(A > -8, 8 - np.clip(A + 8, 0, 34) * 1.5, s.h)
        s.h = np.where((yy > tall) & (yy < tall + 20) & (np.abs(x) < w + 34), 26 - (yy - tall) * 0.4, s.h)
        x2 = np.abs(x) - (w - 26) / 2
        B = np.where(yy > 34, (w - 26) / 2 - 7 - np.abs(x2), (w - 26) / 2 - 7 - np.hypot(np.abs(x2) * 1.0, (yy - 34) * 0.72))
        C = 24 - np.hypot(x, yy + 58)
        inn = np.minimum(A - 26, tall - 8 - yy)
        op = ((np.maximum(B, C) > 0) & (inn > 0))
        s.h = np.where((A > 26) & ~op, -34 + np.clip(6 - np.maximum(B, C) * -0.6, 0, 6), s.h)
        hole = np.where(op, 1.0, hole)
    s.h = s.h.astype(np.float32)
    s.light((0.55, -0.55, 0.62), reach=70, ao=24, wrap=True)
    v = (0.12 + s.lam * (0.3 + 0.7 * s.shadow) * 0.78) * (0.35 + 0.65 * s.ao)
    v = np.where((s.h > 9.5) | (s.h < -3), v, 0.5 + (v - 0.56) * 0.62) + (tone - 0.5) * 0.09 + s.fbm(260, 3, 13, tile=True) * 0.08      # keep the wall quiet: people are trying to climb it
    c = tones(v, STONE, 0.3)
    s.a = (1 - hole).astype(np.float32)
    s.rgb = c
    dep = np.zeros_like(s.h)
    rng = np.random.default_rng(12)
    img, al = np.array(c, np.float32), np.ones_like(s.h)
    dd = np.full_like(s.h, 9.0)
    for (u, y) in ((0.06, 200), (0.12, 330), (0.47, 760), (0.53, 880), (0.93, 560)):
        for q in range(46):
            t = rng.random()
            px = (u * T + rng.normal() * 46 * (1 - t * 0.6)) * K
            py = (y + t * 260 + rng.normal() * 18) * K
            m = 7
            bx = px + rng.normal(size=m) * 11 * K
            by = py + rng.normal(size=m) * 9 * K
            if by.max() < s.H - 40 * K and by.min() > 40 * K and px > 30 * K and px < s.W - 30 * K:
                _blobs(img, al, dd, bx, by, (4 + 6 * rng.random(m)) * K, rng.random(m) * 6, 0.5, IVY, int(rng.integers(1 << 20)), 0.3, px, py, 26 * K, 0.0)
    s.rgb = np.where(hole[..., None] > 0, c, img)
    out.append(dict(img=s.finish(), p=0.55, py=0.55, top=0, tile=True, period=T, lamps=[]))
    return dict(sky=['#6f84c8', '#b4a8d8', '#e8c4cc', '#f6d2ba'], sun=(0.66, 0.4, 0.06, '#fff0dc'), layers=out)


# ── Bits to stand on the turf, painted to match ──────────────────────
GORSE = inks('#3a5a38', '#7f8c3c', '#d3b13a', '#f8e272')


def rocks(ramp):
    """Three boulders, cut in facets and lit from the right."""
    hx = lambda v: tuple(int(q * 255) for q in tones(np.array([[v]], np.float32), ramp)[0, 0])

    def paint(seed):
        def f(d, k):
            r = np.random.default_rng(seed)
            for cx, R_ in sorted(((30 + r.random() * 8, 15 + 9 * r.random()), (62 + r.random() * 10, 19 + 9 * r.random()), (98 + r.random() * 8, 10 + 8 * r.random())), key=lambda q: -q[1]):
                n = 8
                a = np.sort(np.linspace(0, math.pi, n) + (r.random(n) - 0.5) * 0.2)
                a[0], a[-1] = 0, math.pi
                q = [(cx + math.cos(t) * R_ * (1.1 + 0.14 * r.random()), 60 - math.sin(t) * R_ * (1.15 + 0.3 * r.random())) for t in a]
                mid = [(cx + math.cos(t) * R_ * 0.5 + R_ * 0.02, 60 - math.sin(t) * R_ * 0.72 - R_ * 0.12) for t in np.linspace(0.1, math.pi - 0.1, 4)]
                P = lambda pts: [(x * k, y * k) for x, y in pts]
                d.polygon(P(q), fill=hx(0.3))
                for i in range(n - 1):
                    m = mid[min(3, int(i / (n - 1) * 4))]
                    t = (a[i] + a[i + 1]) / 2
                    d.polygon(P([q[i], q[i + 1], m]), fill=hx(0.42 + math.cos(t - 0.8) * 0.42 + r.random() * 0.1))
                    if i and int((i - 1) / (n - 1) * 4) != int(i / (n - 1) * 4):
                        d.polygon(P([q[i], m, mid[max(0, int((i - 1) / (n - 1) * 4))]]), fill=hx(0.42 + math.cos(t - 0.8) * 0.36))
                d.polygon(P([mid[0], mid[1], mid[2], mid[3], (cx - R_ * 0.5, 60), (cx + R_ * 0.55, 60)]), fill=hx(0.4)); d.polygon(P([mid[0], mid[1], (cx + R_ * 0.2, 60), (cx + R_ * 0.8, 60)]), fill=hx(0.56))
        return f
    return drawn(paint, 124, 60)


def drawn(paint, w, h):
    def f(im, al, dp, x, y, S, seed):
        k = S / h
        q = Image.new('RGBA', (int(w * k * 2), int(h * k * 2)), (0, 0, 0, 0))
        paint(seed)(ImageDraw.Draw(q), k * 2)
        p = np.asarray(q.resize((int(w * k), int(h * k)), Image.LANCZOS), np.float32) / 255
        _blit(im, al, dp, int(x - p.shape[1] / 2), int(y - p.shape[0]), p[..., :3], p[..., 3], 0.5)
    return f


def grown(kind, ramp, trunk='#4a3a2c'):
    from engine import _round, _bush, _pine, _willow, _poplar, _palm, _cactus
    g = dict(round=_round, bush=_bush, pine=_pine, willow=_willow, poplar=_poplar, palm=_palm, cactus=_cactus)[kind]
    return lambda im, al, dp, x, y, S, seed: g(im, al, dp, x, y, S, 0.5, seed, ramp, rgb(trunk), 0.0)


def topiary(ramp):
    """A clipped cube of hedge, 100 across in a 108 frame. Its outline stays true, because balls bounce off it."""
    from engine import _blobs, perlin

    def f(im, al, dp, x, y, S, seed):
        r = np.random.default_rng(seed)
        n, side = 5, S * 100 / 108
        cx, cy = x, y - S / 2
        g = (np.arange(n) + 0.5) / n - 0.5
        gx, gy = np.meshgrid(g, g)
        gx, gy = [(q + (r.random(q.shape) - 0.5) * 0.12).ravel() for q in (gx, gy)]
        far = np.maximum(abs(gx), abs(gy))
        br = side * (0.15 + 0.05 * r.random(n * n))
        bz = side * 0.09 * r.random(n * n)
        _blobs(im, al, dp, cx + gx * side, cy + gy * side, br, bz, 0.5, ramp, seed, 0.26, cx, cy, side * 0.42, -0.02)
        bare = al < 0.5
        im[bare], al[bare] = ramp[0], 1
        for i in range(al.shape[0]):
            v = abs(i - cy) / (side / 2)
            u = np.abs(np.arange(al.shape[1]) - cx) / (side / 2)
            k = np.maximum(np.maximum(u, v), (u + v) / 1.86)
            wob = np.array([perlin(j * 26 / side, i * 26 / side, 1 << 20, seed + 5) for j in range(al.shape[1])]) if v < 1.08 else 0
            al[i] = np.where(k + wob * 0.07 < 1.0, al[i], 0)
    return f


ASHY = inks('#1d1220', '#36202e', '#5c333a', '#99503e')
# scene: kind → painter, height in virtual px
VERGE = dict(
    links=dict(cube=(topiary(WOOD), 108), round=(grown('round', WOOD), 104), poplar=(grown('poplar', WOOD), 132), gorse=(grown('bush', GORSE), 46)),
    mesas=dict(saguaro=(grown('cactus', SAGUARO), 86), stones=(rocks(ROCK), 52)),
    downs=dict(cube=(topiary(HEDGE), 108), round=(grown('round', HEDGE), 104), blossom=(grown('round', BLOSSOM, '#6b4a44'), 98), gorse=(grown('bush', GORSE), 46)),
    willows=dict(cube=(topiary(WOLD), 108), willow=(grown('willow', WILL), 124), round=(grown('round', WOLD), 104)),
    alps=dict(pine=(grown('pine', FIR), 124), stones=(rocks(CRAG), 52)),
    domes=dict(stones=(rocks(RUST), 54)),
    ruin=dict(dead=(drawn(lambda sd: snag_(sd), 110, 120), 100), stones=(rocks(ASHY), 50)),
    coils=dict(pine=(grown('pine', inks('#0d1b34', '#16304c', '#28506a', '#5c8ea6')), 110)),
    cavern=dict(shroom=(drawn(lambda sd: toadstool, 84, 70), 58), crystal=(drawn(lambda sd: crystal(CRYST if sd % 2 else AMETH, sd), 90, 82), 78), stones=(rocks(CAVE), 50)),
    concrete=dict(palm=(grown('palm', inks('#0f5a45', '#1c8a52', '#4fb85a', '#a5d860'), '#7a2e4a'), 150), shrub=(grown('bush', inks('#8f2a68', '#e8486c', '#ff8f55', '#ffd166')), 44)),
    charts=dict(round=(grown('round', inks('#4a3e2c', '#8a7750', '#c9b683', '#efe3c2'), '#2f271c'), 88)),
)


def snag_(sd):
    def paint(d, k):
        q = np.random.default_rng(sd)

        def limb(x, y, a, L, w):
            x2, y2 = x + math.sin(a) * L, y - math.cos(a) * L
            d.line([x * k, y * k, x2 * k, y2 * k], fill='#1f131d', width=max(1, int(w * k)))
            d.line([(x + w * 0.3) * k, y * k, (x2 + w * 0.3) * k, y2 * k], fill='#a8563c', width=max(1, int(w * k * 0.3)))
            if L > 9:
                for sgn in (-1, 1):
                    if q.random() < 0.9:
                        limb(x2, y2, a + sgn * (0.3 + q.random() * 0.5), L * (0.55 + q.random() * 0.25), w * 0.62)
        limb(55, 119, (q.random() - 0.5) * 0.2, 38, 7)
    return paint


def verge(scale=2):
    """Every plant and rock, four of each, on one sheet. Returns the sheet and where things are."""
    from engine import SS
    k = scale * SS
    rows, W, out = [], 2560, {}
    for sc, kinds in VERGE.items():
        for kind, (f, tall) in kinds.items():
            h, w = int(tall * 1.3) * scale, int(max(tall * (2.4 if tall < 60 else 1.3), 64)) * scale
            strip = np.zeros((h, W, 4), np.float32)
            quads = []
            for q in range(4):
                im, al, dp = np.zeros((h * SS, w * SS, 3), np.float32), np.zeros((h * SS, w * SS), np.float32), np.full((h * SS, w * SS), 9.0, np.float32)
                f(im, al, dp, w * SS / 2.0, h * SS - 6.0 * SS, float(tall * k), 31 + q * 17)
                a = al.reshape(h, SS, w, SS).mean((1, 3))
                c = (im * al[..., None]).reshape(h, SS, w, SS, 3).mean((1, 3)) / np.maximum(a, 1e-4)[..., None]
                strip[:, q * w:(q + 1) * w, :3], strip[:, q * w:(q + 1) * w, 3] = c, a
                quads.append((q * w, 0, w, h))
            rows.append((strip[:, :w * 4], sc, kind, quads))
    # clouds that you can land on
    CL = inks('#a9bccb', '#cbd8dd', '#eaeee6', '#fdfaf0', '#ffffff')
    clouds = []
    for q in range(4):
        w, h = 440, 150
        im, al, dp = np.zeros((h * SS, w * SS, 3), np.float32), np.zeros((h * SS, w * SS), np.float32), np.full((h * SS, w * SS), 9.0, np.float32)
        r = np.random.default_rng(70 + q)
        n = 26
        t = np.linspace(-1, 1, n)
        br = (20 + 26 * np.sqrt(1 - t * t * 0.96) * (0.7 + 0.5 * r.random(n))) * SS
        bx = (w / 2 + t * (w / 2 - 34) * 0.93) * SS
        by = (h - 12) * SS - br * (0.9 + 0.9 * np.sqrt(1 - t * t * 0.98) * r.random(n))
        from engine import _cloud
        _cloud(im, al, dp, bx, by, br, r.random(n) * 10 * SS, 0.5, CL, 70 + q, float(w * SS / 2), float((h - 12) * SS), float(w * SS), float(h * SS))
        a = al.reshape(h, SS, w, SS).mean((1, 3))
        c = (im * al[..., None]).reshape(h, SS, w, SS, 3).mean((1, 3)) / np.maximum(a, 1e-4)[..., None]
        clouds.append(np.dstack([c, a]))
    rows.append((np.concatenate(clouds, 1), 'clouds', 'cloud', [(q * 440, 0, 440, 150) for q in range(4)]))
    # let each picture's colour run out under its transparent edge, so filtering finds no black there
    from scipy.ndimage import distance_transform_edt
    for img, *_ in rows:
        i, j = distance_transform_edt(img[..., 3] < 0.02, return_distances=False, return_indices=True)
        img[..., :3] = img[i, j, :3]
    # tallest first, shelf by shelf
    rows.sort(key=lambda r: -r[0].shape[0])
    x = y = tall = 0
    sheet_ = np.zeros((4096, W, 4), np.float32)
    for img, sc, kind, quads in rows:
        h, w = img.shape[:2]
        if x + w > W:
            x, y, tall = 0, y + tall, 0
        sheet_[y:y + h, x:x + w] = img
        out.setdefault(sc, {})[kind] = [(a + x, y, c, d) for a, b, c, d in quads]
        x, tall = x + w, max(tall, h)
    return sheet_[:y + tall], out
