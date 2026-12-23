"""python paint.py [scene ...] [--preview DIR [--at x,x]] [--dry]

Paints the scenery in scenes.py and writes it to assets/scenes, with
data/scenery.lua to say how the sheets stack. Needs numpy, numba and pillow.
"""
import importlib, json, os, sys, time
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from engine import PERIOD, PRINT, rgb

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../..'))


def save(img, path, flat=True):
    """Trim to a palette where that costs nothing visible; keep alpha smooth."""
    a = (np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)
    if flat:
        a[a[..., 3] == 0] = 0
    im = Image.fromarray(a, 'RGBA')
    q = im.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    err = np.abs(np.asarray(q.convert('RGBA'), np.int16) - a).mean()
    (q if flat and err < 1.6 else im).save(path, optimize=True)
    return os.path.getsize(path), err


def preview(scene, path, positions):
    w, h = 1280, 720
    hz = h * 0.6
    out = []
    sky = [rgb(c) for c in scene['sky']]
    for cx in positions:
        y = np.linspace(0, 1, int(h * 0.7))[:, None]
        t = y * (len(sky) - 1)
        k = np.minimum(t.astype(int), len(sky) - 2)
        f = t - k
        g = np.stack(sky)[k[:, 0]] * (1 - f) + np.stack(sky)[k[:, 0] + 1] * f
        im = np.repeat(np.concatenate([g, np.repeat(sky[-1][None], h - len(g), 0)])[:, None], w, 1).astype(np.float32)
        if scene.get('sun'):
            sx, sy, r, c = scene['sun']
            Y, X = np.mgrid[0:h, 0:w]
            d = np.hypot(X - sx * w, Y - sy * h)
            c = rgb(c)
            im += (c - im) * (np.clip(1 - d / (r * h * 7), 0, 1) ** 2 * 0.5)[..., None]
            im += (c - im) * np.clip(r * h - d + 0.5, 0, 1)[..., None]
        for L in scene['layers']:
            s = Image.fromarray((np.clip(L['img'], 0, 1) * 255).astype(np.uint8), 'RGBA')
            s = s.resize((round(L.get('period', PERIOD)), round(s.height / PRINT)), Image.LANCZOS)
            s = np.asarray(s, np.float32) / 255
            x0 = int(cx * 1.0 * L['p'] / 0.36 + L.get('dx', 0)) % s.shape[1]
            s = np.roll(s, -x0, 1)
            s = np.concatenate([s, s], 1)[:, :w]
            if L.get('tile'):
                s = np.concatenate([s, s, s])[:h]
                L = dict(L, sky=True, top=0)
            y0 = int(round((0 if L.get('sky') else hz) - L['top']))
            for (a, b) in [(max(0, y0), min(h, y0 + s.shape[0]))]:
                p = s[a - y0:b - y0]
                im[a:b] = im[a:b] * (1 - p[..., 3:]) + p[..., :3] * p[..., 3:]
                if b < h and not L.get('sky'):
                    im[b:] = s[-1, :, :3].mean(0)
        out.append(im)
    Image.fromarray((np.clip(np.concatenate(out), 0, 1) * 255).astype(np.uint8)).save(path)


def lua(v):
    if v is None:
        return 'nil'
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, (int, float)):
        return f'{v:g}'
    if isinstance(v, str):
        return json.dumps(v)
    if isinstance(v, dict):
        return '{ ' + ', '.join(f'{k} = {lua(q)}' for k, q in v.items() if q is not None) + ' }'
    return '{ ' + ', '.join(lua(q) for q in v) + ' }'


def main():
    args = sys.argv[1:]
    pv = args[args.index('--preview') + 1] if '--preview' in args else None
    dry = '--dry' in args
    at = [int(v) for v in args[args.index('--at') + 1].split(',')] if '--at' in args else (300, 1500)
    names = [a for i, a in enumerate(args) if not a.startswith('--') and (i == 0 or args[i - 1] not in ('--preview', '--at'))]
    import scenes
    os.makedirs(ROOT + '/assets/scenes', exist_ok=True)
    os.makedirs(ROOT + '/data/scenery', exist_ok=True)
    note = '-- Written by tools/paint/paint.py; edit scenes.py there instead.\n'
    for n in names or list(scenes.SCENES) + ['verge']:
        t = time.time()
        if n == 'verge':
            img, quads = scenes.verge()
            b, e = save(img, ROOT + '/assets/scenes/verge.png', flat=False)
            open(ROOT + '/data/scenery/verge.lua', 'w').write(note + 'return ' + lua(dict(w=img.shape[1], h=img.shape[0], quads=quads)) + '\n')
            print(f'verge: {b // 1024} KB, {time.time() - t:.0f} s', flush=True)
            continue
        sc = scenes.SCENES[n]()
        if pv:
            preview(sc, os.path.join(pv, 'pv-' + n + '.png'), at)
        size = 0
        if not dry:
            rows = []
            for i, l in enumerate(sc['layers']):
                b, e = save(l['img'], f'{ROOT}/assets/scenes/{n}-{i + 1}.png')
                size += b
                q = dict(file=f'{n}-{i + 1}.png', p=l['p'], top=round(l['top'], 2), base=[round(float(v), 3) for v in l['img'][-1, :, :3].mean(0)])
                for k in ('sky', 'drift', 'py', 'tile', 'period', 'cap'):
                    if l.get(k) is not None:
                        q[k] = l[k]
                if l.get('lamps'):
                    q['lamps'] = [[round(float(v), 1) for v in z] for z in l['lamps']]
                rows.append('  ' + lua(q) + ',\n')
            open(f'{ROOT}/data/scenery/{n}.lua', 'w').write(note + 'return {\n  ink = ' + lua(sc['sky']) + ', sun = ' + lua(sc['sun']) + ',\n' + ''.join(rows) + '}\n')
        print(f'{n}: {len(sc["layers"])} sheets, {size // 1024} KB, {time.time() - t:.0f} s', flush=True)


if __name__ == '__main__':
    main()
