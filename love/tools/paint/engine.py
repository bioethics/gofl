"""The paint shop: renders the game's scenery offline, as seamless strips.

A strip is a slice of landscape between two depths. Its ground is a real
heightfield, lit by a low sun with cast shadows, seen in perspective, planted
with shaded trees, and then reduced to a handful of poster inks. The game
scrolls four or so of these past one another. Strips repeat every PERIOD px.

All sizes are in the game's virtual pixels; strips are printed at 1.5x.
"""
import math, os
import numpy as np
from numba import njit, prange
from PIL import Image, ImageDraw

PERIOD = 2730 + 2 / 3          # virtual px; 4096 texels
PRINT = 1.5                    # texels per virtual px
SS = 1 if os.environ.get('SKETCH') else 2   # supersampling while painting
K = PRINT * SS                 # working px per virtual px
NX = 4096 * SS
CAM = 330.0                    # how far the ground lies below eye level at scale 1
FOCAL = 760.0


def rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def inks(*hs):
    return np.stack([rgb(h) for h in hs]).astype(np.float32)


def mix(a, b, t):
    a = rgb(a) if isinstance(a, str) else a
    b = rgb(b) if isinstance(b, str) else b
    return (a + (b - a) * t).astype(np.float32)


# ── Noise, periodic in x ─────────────────────────────────────────────
@njit(cache=True)
def _h(i, j, s):
    n = (i * 374761393 + j * 668265263 + s * 1274126177) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1103515245) & 0xffffffff
    n = ((n ^ (n >> 15)) * 2246822519) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffff) / 16777216.0


@njit(cache=True)
def perlin(x, y, px, seed):
    x0, y0 = math.floor(x), math.floor(y)
    fx, fy = x - x0, y - y0
    u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
    v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    r = 0.0
    for j in range(2):
        for i in range(2):
            a = _h(int((x0 + i) % px), int(y0 + j), seed) * 6.2831853
            d = math.cos(a) * (fx - i) + math.sin(a) * (fy - j)
            r += d * (u if i else 1 - u) * (v if j else 1 - v)
    return r * 1.5


@njit(cache=True, parallel=True)
def _fbm(X, Z, px, freq, octaves, seed, mode, gain):
    out = np.empty(X.shape, np.float32)
    for a in prange(X.shape[0]):
        for b in range(X.shape[1]):
            s, amp, tot, f = 0.0, 1.0, 0.0, 1
            w = 1.0
            for o in range(octaves):
                n = perlin(X[a, b] * freq * f, Z[a, b] * freq * f, px * f, seed + o * 17)
                if mode == 1:
                    n = 1 - abs(n) * 2
                    n = n * n * w
                    w = min(1.0, max(0.0, n * 1.6))
                elif mode == 2:
                    n = abs(n) * 2
                s += n * amp
                tot += amp
                amp *= gain
                f *= 2
            out[a, b] = s / tot
    return out


class Strip:
    """A slice of country from y_near to y_far px below the horizon."""

    def __init__(self, y_near, y_far, top, rows=1100, seed=1):
        self.top = top                                   # px above the horizon the sheet reaches
        self.bottom = y_near
        self.H = int(round((top + y_near) * K / SS) * SS)
        s = np.linspace(y_near, y_far, rows) / CAM        # near → far
        self.s = s.astype(np.float32)
        self.sm = float(math.sqrt(s[0] * s[-1]))
        self.z = (FOCAL / s).astype(np.float32)
        self.span = PERIOD / self.sm                     # world width of the strip
        x = (np.arange(NX, dtype=np.float32) + 0.5) / NX * self.span
        self.X, self.Z = np.meshgrid(x, self.z)
        self.rows = rows
        self.seed = seed
        self.t = np.linspace(0, 1, rows, dtype=np.float32)
        self.T = self.t[:, None]
        self.h = np.zeros_like(self.X)
        self.shadow = np.ones_like(self.X)
        self.lamps = []

    def fbm(self, size, octaves=4, seed=0, mode='soft', gain=0.5, stretch=1.0):
        """size: feature width in world units."""
        px = max(1, round(self.span / size))
        return _fbm(self.X, self.Z * stretch, px, px / self.span, octaves, self.seed * 101 + seed,
                    {'soft': 0, 'ridge': 1, 'billow': 2}[mode], gain)

    def glints(self, n, seed=55, long=14):
        """Thin dashes of light lying on water."""
        return _fbm(self.X, self.Z * long, n, n / self.span, 2, self.seed * 101 + seed, 0, 0.5)

    # world x/z of a strip fraction and a row fraction, and the ground there
    def at(self, u, t):
        i = int(min(self.rows - 1, max(0, t * (self.rows - 1))))
        j = int((u % 1) * NX) % NX
        return i, j

    def fit(self, px):
        """Shrink the relief so nothing stands more than px above the horizon."""
        up = ((self.h - CAM) * self.s[:, None]).max()
        if up > px:
            self.h = (self.h * ((px + (CAM * self.s).min()) / (up + (CAM * self.s).min()))).astype(np.float32)

    def stamp(self, kind, spots, warp=0.25):
        """Raise cones, craters or sugarloaves: spots are (u, t, radius, height) in world units."""
        for q, (u, t, r, tall) in enumerate(spots):
            i, j = self.at(u, t)
            _stamp(self.h, self.z, self.span / NX, i, j, float(r), float(tall), {'cone': 0, 'crater': 1, 'loaf': 2, 'spike': 3}[kind], self.seed + q * 7, float(warp))

    def light(self, sun=(0.72, 0.52, -0.3), cast=1.0, reach=260):
        L = np.array(sun, np.float32)
        L /= np.linalg.norm(L)
        self.L = L
        dx = self.span / NX
        # the near edge settles to level, so no hill is sliced open where the sheet stops
        self.h = np.where(self.h > 0, self.h * smooth(self.T, -0.01, 0.15), self.h).astype(np.float32)
        gx = (np.roll(self.h, -2, 1) - np.roll(self.h, 2, 1)) / (4 * dx)
        gz = np.gradient(self.h, self.z, axis=0)
        n = 1 / np.sqrt(gx * gx + gz * gz + 1)
        self.slope = 1 - n
        self.lam = np.clip((-gx * L[0] + L[1] - gz * L[2]) * n, 0, 1)
        if cast:
            sh = _cast(self.h, self.z, dx, L, reach)
            self.shadow = np.minimum(self.shadow, 1 - (1 - sh) * cast)
            from scipy.ndimage import gaussian_filter
            self.shadow = gaussian_filter(self.shadow, (1.2, 1.2), mode=('nearest', 'wrap'))
        from scipy.ndimage import gaussian_filter
        self.lam = gaussian_filter(self.lam, (1.2, 1.2), mode=('nearest', 'wrap'))
        self.slope = gaussian_filter(self.slope, (1.2, 1.2), mode=('nearest', 'wrap'))
        return self.lam

    def drop_shadow(self, u, t, r, length):
        """The long shadow of something r wide and length tall."""
        i, j = self.at(u, t)
        _blot(self.shadow, self.z, self.span / NX, i, j, r, length, self.L)

    # project the ground; col is (rows, NX, 3)
    def print(self, col, haze, haze_col):
        self.rgb = np.zeros((self.H, NX, 3), np.float32)
        self.a = np.zeros((self.H, NX), np.float32)
        self.d = np.full((self.H, NX), 9.0, np.float32)
        hz = (haze[0] + (haze[1] - haze[0]) * self.t ** 0.8).astype(np.float32)
        self.haze, self.hc = hz, np.asarray(haze_col, np.float32)
        col = col + (self.hc - col) * hz[:, None, None]
        y = ((self.top + (CAM - self.h) * self.s[:, None]) * K).astype(np.float32)
        self.y = y
        _project(self.rgb, self.a, self.d, y, col.astype(np.float32), self.t)

    def mask(self, m):
        """Where a patch of ground ends up on the sheet."""
        a = np.zeros((self.H, NX, 3), np.float32)
        al, d = np.zeros((self.H, NX), np.float32), np.full((self.H, NX), 9.0, np.float32)
        _project(a, al, d, self.y, np.repeat(m.astype(np.float32)[..., None], 3, 2), self.t)
        return a[..., 0] * (np.abs(d - self.d) < 1e-6)      # and not hidden behind a tree

    def reflect(self, m, strength=0.65, wobble=3.0, sky=None):
        """Still water: stand everything on the far bank on its head."""
        _reflect(self.rgb, self.a, self.mask(m), float(strength), float(wobble * K), self.seed, np.asarray(sky if sky is not None else self.hc, np.float32))

    def disc(self, u, t, r):
        """Distance from a point on the ground, in radii r (world units), wrapping round."""
        i, j = self.at(u, t)
        dx = (self.X - self.X[0, j] + self.span / 2) % self.span - self.span / 2
        return np.sqrt(dx * dx + (self.Z - self.z[i]) ** 2) / r

    def cells(self, size, warp=0.0, seed=40, turn=0.0):
        """A crooked patchwork: a number per field, distance to its hedge, and a stripe coordinate."""
        n = max(1, round(self.span / size))
        w = size * warp
        x = self.X / self.span * n + (self.fbm(size * 2.2, 2, seed) * warp * 2 if warp else 0)
        z = self.Z / size + (self.fbm(size * 2.0, 2, seed + 1) * warp * 2 if warp else 0) + 0.0
        row = np.floor(z)
        x = x + (row % 2) * 0.5
        ix = np.floor(x) % n
        fx, fz = x - np.floor(x), z - row
        edge = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fz, 1 - fz)) * size
        k = _hash2(ix.astype(np.int64), row.astype(np.int64), seed)
        return k, edge, np.where(k * 7 % 1 < 0.5, fx, fz)

    def ground(self, u, t):
        i, j = self.at(u, t)
        return j, self.y[i, j], self.s[i] * K, i

    def visible(self, u, t, lift=0):
        j, y, s, i = self.ground(u, t)
        yy = int(y - 1 - lift * s)
        return 0 <= yy < self.H and self.d[yy, j] >= self.t[i] - 0.02

    def tree(self, kind, u, t, size, ramp, seed, trunk='#4a3a2c', lean=0.0):
        j, y, s, i = self.ground(u, t)
        hz = float(self.haze[i])
        r = ramp + (self.hc - ramp) * hz
        tr = mix(rgb(trunk), self.hc, hz)
        f = {'round': _round, 'pine': _pine, 'willow': _willow, 'poplar': _poplar, 'palm': _palm, 'bush': _bush, 'cactus': _cactus}[kind]
        f(self.rgb, self.a, self.d, float(j), float(y) + 1.5, float(size * s), float(self.t[i]), int(seed), r.astype(np.float32), tr, float(lean))

    def plant(self, kind, n, size, ramp, where=None, t=(0, 1), seed=0, shadow=True, vary=0.35, clump=None, **kw):
        """Scatter trees. where: (rows,NX) density 0..1 sampled at each candidate."""
        rng = np.random.default_rng(self.seed * 1000 + seed)
        got = []
        for k in range(n):
            tt = rng.uniform(*t)
            u = rng.random()
            i, j = self.at(u, tt)
            if where is not None and rng.random() > where[i, j]:
                continue
            got.append((tt, u, size * rng.uniform(1 - vary, 1 + vary), int(rng.integers(1 << 30))))
        got.sort(key=lambda q: -q[0])
        return [(kind, u, tt, sz, ramp, sd, kw) for tt, u, sz, sd in got]

    def shadows(self, trees, k=0.42, tall=1.2):
        for kind, u, t, sz, ramp, sd, kw in trees:
            w = {'poplar': 0.18, 'pine': 0.26, 'palm': 0.3, 'cactus': 0.12}.get(kind, k)
            self.drop_shadow(u, t, sz * w, sz * tall)

    def draw(self, trees):
        for kind, u, t, sz, ramp, sd, kw in sorted(trees, key=lambda q: -q[2]):
            self.tree(kind, u, t, sz, ramp, sd, **kw)

    def sprite(self, u, t, w, h, paint, sink=2, lamps=None, haze=None):
        """paint(draw, k) draws on a w×h (world units) transparent sheet at k px/unit, feet at the bottom."""
        j, y, s, i = self.ground(u, t)
        q = 2                                                # draw the building at 2x again, then settle it
        W, HH = max(2, int(w * s * q)), max(2, int(h * s * q))
        im = Image.new('RGBA', (W, HH), (0, 0, 0, 0))
        paint(ImageDraw.Draw(im), s * q)
        im = im.resize((max(1, W // q), max(1, HH // q)), Image.LANCZOS)
        p = np.asarray(im, np.float32) / 255
        hz = float(self.haze[i]) if haze is None else haze
        c = p[..., :3] + (self.hc - p[..., :3]) * hz
        _blit(self.rgb, self.a, self.d, int(j - p.shape[1] / 2), int(y - p.shape[0] + sink * s), c.astype(np.float32), p[..., 3], float(self.t[i]))
        for (lx, ly, lw, lh) in lamps or []:
            X, Y = (j + (lx - w / 2) * s) / K, (y + (sink - h + ly) * s) / K - self.top
            if self.d[min(self.H - 1, max(0, int((Y + self.top) * K))), int(X * K) % NX] >= self.t[i] - 1e-6:
                self.lamps.append((X % PERIOD, Y, lw * s / K, lh * s / K))

    def finish(self, feather=0):
        a = self.a
        rgbp = self.rgb * a[..., None]
        h2 = self.H // SS
        ap = a[:h2 * SS].reshape(h2, SS, NX // SS, SS).mean((1, 3))
        cp = rgbp[:h2 * SS].reshape(h2, SS, NX // SS, SS, 3).mean((1, 3))
        c = cp / np.maximum(ap, 1e-4)[..., None]
        # carry colour outwards under the transparent edge so filtering never drags in black
        for _ in range(3):
            m = ap < 1e-3
            up = np.roll(c, -1, 0)
            c = np.where(m[..., None], up, c)
        out = np.concatenate([np.clip(c, 0, 1), np.clip(ap, 0, 1)[..., None]], 2)
        return out


class Relief:
    """A wall seen square on. Heights are virtual px towards you; the light comes from the upper right."""

    def __init__(self, wide, high, top, seed):
        self.W, self.H = int(round(wide * K / SS)) * SS, int(round(high * K / SS)) * SS
        self.wide, self.high, self.top, self.seed = wide, self.H / K, top, seed
        self.x = ((np.arange(self.W, dtype=np.float32) + 0.5) / K)[None]
        self.y = ((np.arange(self.H, dtype=np.float32) + 0.5) / K)[:, None]
        self.h = np.zeros((self.H, self.W), np.float32)
        self.a = np.ones((self.H, self.W), np.float32)
        self.lamps = []

    def fbm(self, size, octaves=4, seed=0, mode='soft', gain=0.5, stretch=1.0, tile=False):
        px = max(1, round(self.wide / size))
        X, Y = np.broadcast_arrays(self.x, self.y * stretch)
        f = lambda dy: _fbm(X, Y + dy, px, px / self.wide, octaves, self.seed * 101 + seed, {'soft': 0, 'ridge': 1, 'billow': 2}[mode], gain)
        n = f(0.0)
        if tile:                                             # cross-fade so the top meets the bottom
            w = smooth(self.y, self.high * 0.75, self.high)
            n = n * (1 - w) + f(-self.high * stretch) * w
        return n

    def bay(self, n, shift=0.0):
        """Signed distance from the middle of the nearest of n bays, and which bay."""
        q = self.x / self.wide * n + shift
        return (q - np.floor(q) - 0.5) * (self.wide / n), np.floor(q).astype(int) % n

    def light(self, sun=(0.5, -0.62, 0.6), reach=90, ao=26, wrap=False):
        gx = (np.roll(self.h, -1, 1) - np.roll(self.h, 1, 1)) * K / 2
        gy = np.gradient(self.h, axis=0) * K
        n = 1 / np.sqrt(gx * gx + gy * gy + 1)
        L = np.array(sun) / np.linalg.norm(sun)
        self.n = (-gx * n, -gy * n, n)
        self.lam = np.clip(-gx * n * L[0] - gy * n * L[1] + n * L[2], 0, 1)
        f = math.hypot(L[0], L[1])
        sh = np.zeros_like(self.h)
        d = 2.0
        while d < reach * K:
            q = np.roll(self.h, (-round(d * L[1] / f), -round(d * L[0] / f)), (0, 1))
            if not wrap:
                e = abs(round(d * L[1] / f))
                q[:e] = 0
            sh = np.maximum(sh, q - self.h - d / K * L[2] / f)
            d += max(1.5, d * 0.03)
        self.shadow = 1 - np.clip(sh * 0.8, 0, 1)
        from scipy.ndimage import gaussian_filter
        q = SS * 2
        lo = self.h[::q, ::q]
        g = gaussian_filter(lo, ao * K / q, mode=('wrap' if wrap else 'nearest', 'wrap'))
        g = np.repeat(np.repeat(g, q, 0), q, 1)[:self.H, :self.W]
        self.ao = np.clip(1 - np.clip(g - self.h, 0, None) / (ao * 1.1), 0.25, 1)
        return self.lam

    def lamp(self, u, y, r, z=60.0):
        """Light from a lamp standing z proud of the wall: 0..1."""
        dx = (self.x - u * self.wide + self.wide / 2) % self.wide - self.wide / 2
        dy = self.y - y
        dz = z - self.h
        d = np.sqrt(dx * dx + dy * dy + dz * dz)
        k = np.clip((-dx * self.n[0] - dy * self.n[1] + dz * self.n[2]) / d, 0, 1)
        return k / (1 + (d / r) ** 2)

    def finish(self):
        self.rgb = np.broadcast_to(self.rgb, (self.H, self.W, 3))
        h2, w2 = self.H // SS, self.W // SS
        f = lambda q: q.reshape(h2, SS, w2, SS, -1).mean((1, 3))
        ap = f(self.a)
        c = f(self.rgb * self.a[..., None]) / np.maximum(ap, 1e-4)
        c = np.where(ap < 1e-3, f(self.rgb), c)
        return np.concatenate([np.clip(c, 0, 1), np.clip(ap, 0, 1)], 2).astype(np.float32)


# ── Kernels ──────────────────────────────────────────────────────────
@njit(cache=True, parallel=True)
def _cast(h, z, dx, L, reach):
    R, C = h.shape
    out = np.ones(h.shape, np.float32)
    lx, ly, lz = L[0], L[1], L[2]
    ch = math.hypot(lx, lz)
    for i in prange(R):
        for j in range(C):
            h0 = h[i, j] + 0.4
            best = 1.0
            step = 3.0 * dx
            d = step
            zi = np.int64(i)
            while d < reach * 12:
                zz = z[i] + lz / ch * d
                if zz < z[0] or zz > z[R - 1]:
                    break
                while zi > 0 and z[zi] > zz:
                    zi -= 1
                while zi < R - 1 and z[zi] < zz:
                    zi += 1
                jj = int(j + lx / ch * d / dx) % C
                gap = h[zi, jj] - (h0 + d * ly / ch)
                if gap > 0:
                    best = 0.0
                    break
                k = 1 + gap / (d * 0.035 + 1)                 # a slightly soft edge
                if k > 0 and 1 - k < best:
                    best = 1 - k
                d += step
                step *= 1.03
            out[i, j] = best
    return out


@njit(cache=True)
def _stamp(h, z, dx, i0, j0, r, tall, kind, seed, warp):
    R, C = h.shape
    k = 2.1 if kind == 1 else 1.9                               # wide enough that the wobble never meets the edge of the stamp
    n = min(C // 2 - 1, int(r * k / dx) + 1)
    base = h[i0, j0]
    for i in range(R):
        dz = z[i] - z[i0]
        if abs(dz) > r * k:
            continue
        for q in range(-n, n + 1):
            x = q * dx
            j = (j0 + q) % C
            d = math.hypot(x, dz) / r
            if d > k:
                continue
            d *= 1 + warp * perlin(x / r * 2.2 + 50, dz / r * 2.2 + 50, 1 << 20, seed)
            if kind == 1:                                       # crater: bowl, rim, apron
                if d < 1:
                    v = -0.8 + 1.8 * d ** 2.6
                else:
                    v = max(0.0, 1 - (d - 1) / 0.75) ** 2
                h[i, j] += tall * v
            elif d < 1:
                if kind == 0:
                    v = (1 - d) ** 1.35
                elif kind == 2:
                    v = (1 - d ** 2.6) ** 0.72
                else:
                    v = (1 - d) ** 2.4 * 0.8 + 0.2 * (1 - d)
                y = base + tall * v
                if y > h[i, j]:
                    h[i, j] = y


@njit(cache=True)
def _blot(sh, z, dx, i, j, r, length, L):
    R, C = sh.shape
    ch = math.hypot(L[0], L[2])
    ux, uz = -L[0] / ch, -L[2] / ch
    n = length * ch / L[1]
    n = min(n, length * 2.6)
    zmin, zmax = z[i] + min(0, uz * n) - r, z[i] + max(0, uz * n) + r
    a = i
    while a > 0 and z[a] > zmin:
        a -= 1
    while a < R and z[a] < zmax:
        x1, x2 = min(0, ux * n) - r, max(0, ux * n) + r
        for q in range(int(x1 / dx), int(x2 / dx) + 1):
            x, zz = q * dx, z[a] - z[i]
            al = x * ux + zz * uz
            ac = abs(-x * uz + zz * ux)
            if al < 0:
                al2 = al / r
            elif al > n:
                al2 = (al - n) / r
            else:
                al2 = 0
            w = r * (1 - 0.25 * max(0, al) / n)
            v = al2 * al2 + (ac / w) ** 2
            if v < 1:
                k = min(1.0, (1 - v) * 3)
                jj = (j + q) % C
                if 1 - k < sh[a, jj]:
                    sh[a, jj] = 1 - k
        a += 1


@njit(cache=True, parallel=True)
def _project(img, al, dep, y, col, t):
    H, W = al.shape
    for j in prange(W):
        top = float(H)
        for i in range(y.shape[0]):
            yy = y[i, j]
            if yy < top:
                a = max(0, int(math.ceil(yy)))
                b = min(H, int(math.ceil(top)))
                for q in range(a, b):
                    img[q, j, 0], img[q, j, 1], img[q, j, 2] = col[i, j, 0], col[i, j, 1], col[i, j, 2]
                    al[q, j] = 1
                    dep[q, j] = t[i]
                top = yy


@njit(cache=True)
def _put(img, al, dep, y, x, t, r, g, b):
    H, W = al.shape
    if 0 <= y < H:
        x = x % W
        if dep[y, x] >= t - 1e-6:
            img[y, x, 0], img[y, x, 1], img[y, x, 2] = r, g, b
            al[y, x] = 1
            dep[y, x] = t


@njit(cache=True)
def _blit(img, al, dep, x0, y0, c, a, t):
    H, W = al.shape
    for i in range(a.shape[0]):
        y = y0 + i
        if y < 0 or y >= H:
            continue
        for j in range(a.shape[1]):
            k = a[i, j]
            if k < 0.02:
                continue
            x = (x0 + j) % W
            if dep[y, x] < t - 1e-6:
                continue
            ka = al[y, x]
            na = k + ka * (1 - k)
            for q in range(3):
                img[y, x, q] = (c[i, j, q] * k + img[y, x, q] * ka * (1 - k)) / na
            al[y, x] = na
            if k > 0.5:
                dep[y, x] = t


@njit(cache=True)
def _tone(ramp, v):
    n = ramp.shape[0]
    p = min(n - 1.0, max(0.0, v * n - 0.5))
    i = min(n - 2, int(p))
    f = min(1.0, max(0.0, (p - i - 0.36) / 0.28))
    return (ramp[i, 0] + (ramp[i + 1, 0] - ramp[i, 0]) * f,
            ramp[i, 1] + (ramp[i + 1, 1] - ramp[i, 1]) * f,
            ramp[i, 2] + (ramp[i + 1, 2] - ramp[i, 2]) * f)


@njit(cache=True)
def _blobs(img, al, dep, bx, by, br, bz, t, ramp, seed, rough, cx, cy, R, lift):
    """A cluster of spheres shaded as one mass: how every crown and bush is made."""
    n = len(bx)
    x1, x2 = int(np.min(bx - br * 1.2)), int(np.max(bx + br * 1.2)) + 1
    y1, y2 = int(np.min(by - br * 1.2)), int(np.max(by + br * 1.2)) + 1
    fr = 5.0 / max(3.0, R)
    for y in range(y1, y2 + 1):
        for x in range(x1, x2 + 1):
            best, bi, bd = -1e9, -1, 0.0
            nn = perlin(x * fr, y * fr, 1 << 20, seed) * rough
            nn += perlin(x * fr * 2.6, y * fr * 2.6, 1 << 20, seed + 5) * rough * 0.7
            for k in range(n):
                r = br[k] * (1 + nn)
                dx, dy = x - bx[k], y - by[k]
                q = r * r - dx * dx - dy * dy
                if q > 0:
                    zz = bz[k] + math.sqrt(q)
                    if zz > best:
                        best, bi, bd = zz, k, math.sqrt(q) / r
            if bi >= 0:
                r = br[bi]
                nx, ny = (x - bx[bi]) / r, (y - by[bi]) / r
                l1 = nx * 0.62 - ny * 0.62 + bd * 0.25
                l2 = (x - cx) / R * 0.5 - (y - cy) / R * 0.62
                v = 0.42 + l1 * 0.3 + l2 * 0.34 + nn * 0.5 + lift
                c = _tone(ramp, v)
                _put(img, al, dep, y, x, t, c[0], c[1], c[2])


@njit(cache=True)
def _trunk(img, al, dep, x, y, h, w, t, tr, lean):
    for k in range(int(h) + 1):
        yy = int(y - k)
        c = x + lean * k * k / max(1.0, h)
        ww = w * (1.3 - 0.5 * k / max(1.0, h)) / 2
        for q in range(int(c - ww), int(c + ww) + 1):
            s = 1.18 if q > c + ww * 0.1 else 0.86
            _put(img, al, dep, yy, q, t, min(1.0, tr[0] * s), min(1.0, tr[1] * s), min(1.0, tr[2] * s))


@njit(cache=True)
def _round(img, al, dep, x, y, S, t, seed, ramp, tr, lean):
    if S > 9:
        _trunk(img, al, dep, x, y, S * 0.4, max(1.0, S * 0.07), t, tr, lean)
    n = 5 if S < 14 else 11 if S < 50 else 19
    bx, by, br, bz = np.empty(n), np.empty(n), np.empty(n), np.empty(n)
    cy, R = y - S * 0.62, S * 0.4
    sq = 0.8 + _h(seed, 1, 1) * 0.35
    for k in range(n):
        a, r = _h(k, 2, seed) * 6.283, math.sqrt(_h(k, 3, seed)) * 0.72
        bx[k] = x + math.cos(a) * r * R * 1.12
        by[k] = cy + math.sin(a) * r * R * sq
        br[k] = R * (0.36 + 0.26 * _h(k, 4, seed)) * (1.12 - r * 0.3)
        bz[k] = (_h(k, 5, seed) - 0.3) * R * 0.5 * (1 - r)
    _blobs(img, al, dep, bx, by, br, bz, t, ramp, seed, 0.16, x, cy, R, 0.0)


@njit(cache=True)
def _bush(img, al, dep, x, y, S, t, seed, ramp, tr, lean):
    n = 4 if S < 14 else 8
    bx, by, br, bz = np.empty(n), np.empty(n), np.empty(n), np.empty(n)
    for k in range(n):
        u = (k + 0.5) / n * 2 - 1
        br[k] = S * (0.2 + 0.12 * _h(k, 4, seed)) * (1.2 - abs(u) * 0.5)
        bx[k] = x + u * S * 0.55
        by[k] = y - br[k] * 0.55
        bz[k] = _h(k, 5, seed) * S * 0.12
    _blobs(img, al, dep, bx, by, br, bz, t, ramp, seed, 0.2, x, y - S * 0.2, S * 0.5, 0.0)


@njit(cache=True)
def _poplar(img, al, dep, x, y, S, t, seed, ramp, tr, lean):
    n = 7 if S < 30 else 13
    bx, by, br, bz = np.empty(n), np.empty(n), np.empty(n), np.empty(n)
    for k in range(n):
        u = (k + 0.5) / n
        w = math.sin(math.pi * min(1.0, 0.16 + u * 0.86)) ** 0.7
        br[k] = S * 0.115 * (0.55 + 0.6 * w)
        bx[k] = x + (_h(k, 2, seed) - 0.5) * S * 0.08 * w
        by[k] = y - S * (0.08 + u * 0.88)
        bz[k] = _h(k, 5, seed) * S * 0.04
    _blobs(img, al, dep, bx, by, br, bz, t, ramp, seed, 0.2, x, y - S * 0.45, S * 0.3, 0.0)


@njit(cache=True)
def _pine(img, al, dep, x, y, S, t, seed, ramp, tr, lean):
    tiers = 4 if S < 22 else 7
    if S > 12:
        _trunk(img, al, dep, x, y, S * 0.2, max(1.0, S * 0.05), t, tr, 0.0)
    for q in range(int(S * 0.94) + 1):
        u = q / (S * 0.94)                          # 0 tip → 1 skirt
        yy = int(y - S + q)
        f = u * tiers
        saw = f - math.floor(f)
        w = S * 0.23 * (u ** 0.85) * (0.62 + 0.5 * saw) + 0.6
        jl = _h(int(f * 3), 1, seed) * 0.24 + _h(q, 3, seed) * 0.16
        jr = _h(int(f * 3), 2, seed) * 0.24 + _h(q, 4, seed) * 0.16
        a, b = int(x - w * (0.86 + jl)), int(x + w * (0.86 + jr))
        for xx in range(a, b + 1):
            k = (xx - x) / (w + 0.001)
            v = 0.44 + k * 0.34 + (saw - 0.72) * -0.34 + (_h(xx // 2, q // 2, seed) - 0.5) * 0.16 - u * 0.06
            c = _tone(ramp, v)
            _put(img, al, dep, yy, xx, t, c[0], c[1], c[2])


@njit(cache=True)
def _willow(img, al, dep, x, y, S, t, seed, ramp, tr, lean):
    _trunk(img, al, dep, x, y, S * 0.62, max(1.0, S * 0.075), t, tr, lean)
    n = 46 if S > 40 else 24
    for pas in range(2):
        for k in range(n):
            u = ((k * 0.618034 + pas * 0.31) % 1) * 2 - 1
            top = y - S * (0.7 + 0.24 * math.sqrt(max(0.0, 1 - u * u))) + _h(k, 7, seed) * S * 0.07
            ln = S * (0.34 + 0.4 * _h(k, 6 + pas, seed)) * (0.75 + 0.35 * (1 - abs(u)))
            cx = x + u * S * 0.44
            wd = S * (0.03 + 0.022 * _h(k, 8, seed))
            for q in range(int(ln)):
                f = q / ln
                w = wd * (0.7 + 0.7 * math.sin(math.pi * min(1.0, f * 1.05 + 0.1))) * (1 - f * 0.45)
                xx = cx + u * S * 0.12 * math.sqrt(f) + math.sin(f * 5 + k) * S * 0.006
                for p in range(int(xx - w), int(xx + w) + 1):
                    v = 0.36 + u * 0.2 + (p - xx) / (w + 0.01) * 0.12 - f * 0.22 + pas * 0.14 + (_h(k, 9, seed) - 0.5) * 0.2
                    c = _tone(ramp, v)
                    _put(img, al, dep, int(top + q), p, t, c[0], c[1], c[2])
    n = 9
    bx, by, br, bz = np.empty(n), np.empty(n), np.empty(n), np.empty(n)
    for k in range(n):
        u = (k + 0.5) / n * 2 - 1
        br[k] = S * (0.13 + 0.05 * _h(k, 11, seed)) * (1.1 - 0.35 * abs(u))
        bx[k] = x + u * S * 0.4
        by[k] = y - S * (0.68 + 0.18 * math.sqrt(1 - u * u)) + (_h(k, 12, seed) - 0.5) * S * 0.06
        bz[k] = _h(k, 13, seed) * S * 0.05
    _blobs(img, al, dep, bx, by, br, bz, t, ramp, seed, 0.3, x, y - S * 0.72, S * 0.42, -0.02)


@njit(cache=True)
def _palm(img, al, dep, x, y, S, t, seed, ramp, tr, lean):
    ln = (_h(seed, 1, 1) - 0.5) * 0.4 + lean
    H = S * 0.8
    _trunk(img, al, dep, x, y, H, max(1.2, S * 0.035), t, tr, ln)
    tx, ty = x + ln * H, y - H
    n = 11
    for k in range(n):
        a = -0.35 + (k + 0.5) / n * (math.pi + 0.7)
        L = S * (0.36 + 0.1 * _h(k, 2, seed))
        dx, dy = math.cos(a), -math.sin(a) * 0.75
        m = int(L * 1.4)
        for q in range(m):
            f = q / m
            px = tx + dx * L * f
            py = ty + dy * L * f * (1 - f * 0.5) + f * f * L * 0.62
            w = S * 0.05 * math.sin(math.pi * (0.08 + f * 0.92)) + 0.4
            for p in range(int(-w), int(w * 1.6) + 1):
                if _h(q // 3, k, seed) < 0.12 and p > w * 0.5:
                    continue
                v = 0.5 + dx * 0.28 - dy * 0.2 - p / (w + 0.01) * 0.16 - f * 0.1
                c = _tone(ramp, v)
                _put(img, al, dep, int(py + p), int(px), t, c[0], c[1], c[2])


@njit(cache=True)
def _cactus(img, al, dep, x, y, S, t, seed, ramp, tr, lean):
    def_arms = 1 + int(_h(seed, 3, 3) * 2.99)
    def bar(x0, y0, x1, y1, w):
        n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
        for q in range(n + 1):
            cx, cy = x0 + (x1 - x0) * q / n, y0 + (y1 - y0) * q / n
            for i in range(int(-w), int(w) + 1):
                for j in range(int(-w), int(w) + 1):
                    if i * i + j * j <= w * w:
                        v = 0.46 + i / w * 0.4 + (0.16 if int((i / w + 1) * 3.5) % 2 == 0 else -0.06)
                        c = _tone(ramp, v)
                        _put(img, al, dep, int(cy + j), int(cx + i), t, c[0], c[1], c[2])
    w = max(1.0, S * 0.05)
    for k in range(def_arms):
        sd = 1 if (k + int(_h(seed, 4, 4) * 2)) % 2 else -1
        yy = y - S * (0.36 + 0.22 * _h(seed, 5 + k, 2))
        xx = x + sd * S * (0.17 + 0.05 * _h(seed, 6 + k, 2))
        bar(x, yy, xx, yy, w * 0.72)
        bar(xx, yy, xx, yy - S * (0.18 + 0.2 * _h(seed, 7 + k, 2)), w * 0.76)
    bar(x, y, x, y - S + w, w)


@njit(cache=True, parallel=True)
def _hash2(i, j, s):
    out = np.empty(i.shape, np.float32)
    for a in prange(i.shape[0]):
        for b in range(i.shape[1]):
            out[a, b] = _h(i[a, b], j[a, b], s)
    return out


@njit(cache=True, parallel=True)
def _reflect(img, al, m, k, wob, seed, sky):
    H, W = al.shape
    src, sa = img.copy(), al.copy()
    for x in prange(W):
        shore = -1
        for y in range(1, H):
            if m[y, x] > 0.5:
                if m[y - 1, x] <= 0.5:
                    shore = y
                if shore < 0:
                    continue
                d = y - shore
                sx = int(x + wob * perlin(x / 40.0, y / 3.2, 1 << 20, seed) * min(1.0, d / 14.0)) % W
                sy = int(shore - 1 - d * 1.05)
                if sy >= 0 and sa[sy, sx] > 0.5 and m[sy, sx] <= 0.5:
                    f = k * (1 - 0.35 * min(1.0, d / 90.0))
                    for q in range(3):
                        img[y, x, q] += (src[sy, sx, q] - img[y, x, q]) * f
            else:
                shore = -1


# ── Clouds ───────────────────────────────────────────────────────────
class Sky:
    """A sheet of cloud, h px tall."""

    def __init__(self, h, seed=1):
        self.H = int(h * K / SS) * SS
        self.rgb = np.zeros((self.H, NX, 3), np.float32)
        self.a = np.zeros((self.H, NX), np.float32)
        self.d = np.full((self.H, NX), 9.0, np.float32)
        self.rng = np.random.default_rng(seed)
        self.top, self.lamps = h, []

    def cumulus(self, u, base, w, h, ramp, depth=0.5, seed=None):
        r = self.rng
        n = int(26 + w / 9)
        x, y = u * NX, base * K
        W, HH = w * K, h * K
        t = r.random(n) * 2 - 1
        env = np.sqrt(np.clip(1 - np.abs(t) ** 1.7, 0, 1)) * (0.62 + 0.38 * np.sin(t * 5 + r.random() * 6) * np.cos(t * 2.3 + r.random() * 6))
        up = r.random(n) ** 0.8 * env
        br = HH * (0.13 + 0.17 * r.random(n)) * (0.55 + 0.6 * env)
        bx, by = x + t * W / 2, y - up * HH * 0.86 - br * 0.35
        by = np.minimum(by, y - br * 0.2)
        _cloud(self.rgb, self.a, self.d, bx, by, br, r.random(n) * HH * 0.14, float(depth), ramp, int(r.integers(1 << 20)), x, y, W, HH)

    def streak(self, u, y, w, h, ramp, k=1.0):
        _streak(self.rgb, self.a, u * NX, y * K, w * K, h * K, ramp, int(self.rng.integers(1 << 20)), k)

    finish = Strip.finish


@njit(cache=True)
def _cloud(img, al, dep, bx, by, br, bz, t, ramp, seed, cx, base, W, HH):
    x1, x2 = int(np.min(bx - br * 1.2)), int(np.max(bx + br * 1.2)) + 1
    y1 = int(np.min(by - br * 1.2))
    f = 9.0 / HH
    for y in range(y1, int(base) + 1):
        soft = min(1.0, (base - y) / (HH * 0.05) + 0.0)
        for x in range(x1, x2 + 1):
            nn = perlin(x * f, y * f, 1 << 20, seed) * 0.17 + perlin(x * f * 2.7, y * f * 2.7, 1 << 20, seed + 3) * 0.1
            best, bi, bd = -1e9, -1, 0.0
            for k in range(len(bx)):
                r = br[k] * (1 + nn)
                dx, dy = x - bx[k], (y - by[k])
                q = r * r - dx * dx - dy * dy
                if q > 0:
                    zz = bz[k] + math.sqrt(q)
                    if zz > best:
                        best, bi, bd = zz, k, math.sqrt(q) / r
            if bi >= 0:
                if soft < 1 and perlin(x * f * 0.8, 3.3, 1 << 20, seed + 9) * 0.9 + soft < 0.5:
                    continue
                nx, ny = (x - bx[bi]) / br[bi], (y - by[bi]) / br[bi]
                up = (base - y) / HH
                v = 0.25 + nx * 0.13 - ny * 0.2 + up * 0.55 + bd * 0.05 + (x - cx) / W * 0.16 + nn * 0.45
                c = _tone(ramp, v)
                _put(img, al, dep, y, x, t, c[0], c[1], c[2])


@njit(cache=True)
def _streak(img, al, x, y, w, h, ramp, seed, strength):
    H, W = al.shape
    for i in range(int(-h), int(h) + 1):
        yy = int(y + i)
        if yy < 0 or yy >= H:
            continue
        for j in range(int(-w / 2), int(w / 2) + 1):
            u = j / (w / 2)
            body = (1 - abs(u) ** 2.2) * h * (0.42 + 0.7 * perlin(j / w * 7, 0.5, 1 << 20, seed) + 0.35 * perlin(j / w * 23, 1.5, 1 << 20, seed))
            mid = h * 0.3 * perlin(j / w * 5, 7.5, 1 << 20, seed + 2)
            e = body - abs(i - mid) * (1.0 if i > mid else 1.35)
            if e > 0:
                a = min(1.0, e / (h * 0.10)) * strength
                v = 0.62 - (i - mid) / (h + 0.01) * 0.6 + 0.2 * perlin(j / w * 12, i / h * 2, 1 << 20, seed + 4)
                c = _tone(ramp, v)
                xx = int(x + j) % W
                ka = al[yy, xx]
                na = a + ka * (1 - a)
                for q in range(3):
                    img[yy, xx, q] = (c[q] * a + img[yy, xx, q] * ka * (1 - a)) / na
                al[yy, xx] = na


# ── Inking ───────────────────────────────────────────────────────────
@njit(cache=True, parallel=True)
def tones(v, ramp, soft=0.26):
    """Map light 0..1 onto a ramp of inks with narrow transitions."""
    n = ramp.shape[0]
    out = np.empty(v.shape + (3,), np.float32)
    for i in prange(v.shape[0]):
        for j in range(v.shape[1]):
            p = min(n - 1.0, max(0.0, v[i, j] * n - 0.5))
            k = min(n - 2, int(p))
            f = p - k
            f = min(1.0, max(0.0, (f - 0.5 + soft / 2) / soft))
            for q in range(3):
                out[i, j, q] = ramp[k, q] + (ramp[k + 1, q] - ramp[k, q]) * f
    return out


def over(col, new, m):
    m = np.clip(m, 0, 1)[..., None]
    return col * (1 - m) + new * m


def smooth(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
