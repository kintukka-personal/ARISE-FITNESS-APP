"""Bakes the game's icons: flat shapes (icon-src.json) raised into lit metal, bone, slime and flame.

    python3 scripts/art/icons.py              everything (about a minute)
    python3 scripts/art/icons.py marks        only these atlases (foes, shades, people, marks, goods)

Needs numpy, scipy, Pillow, g++ (goods, sculpted by sculpt.cpp) and the repo's Playwright. icons.json says what each icon
is made from and in which colours. Writes src/assets/icons/<atlas>.webp and src/ui/glyphdata.ts; commit both.
"""
import json, math, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image
from scipy import ndimage as ni

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
OUT = os.path.join(ROOT, 'src', 'assets', 'icons')
SRC = json.load(open(os.path.join(HERE, 'icon-src.json')))
MAN = json.load(open(os.path.join(HERE, 'icons.json')))
N = 384
COLS = 12
CELL = {'foes': 224, 'shades': 224, 'people': 160, 'plates': 224, 'marks': 128, 'gifts': 112, 'goods': 168}

# Each palette: the colour at the top, at the foot, and the light it gives off.
PAL = {
    'steel': ((.84, .88, .96), (.34, .41, .55), (.30, .58, 1.)), 'fire': ((1., .82, .30), (.95, .20, .03), (1., .36, .06)), 'ice': ((.84, .97, 1.), (.14, .48, .95), (.15, .60, 1.)),
    'venom': ((.80, 1., .45), (.08, .54, .20), (.25, .95, .30)), 'violet': ((.88, .74, 1.), (.40, .14, .88), (.55, .25, 1.)), 'gold': ((1., .90, .52), (.78, .40, .07), (1., .62, .12)),
    'bone': ((.98, .94, .84), (.55, .45, .37), (.95, .55, .25)), 'blood': ((1., .56, .48), (.62, .05, .10), (1., .12, .18)), 'rose': ((1., .74, .80), (.80, .16, .38), (1., .22, .45)),
    'orange': ((1., .80, .45), (.90, .33, .05), (1., .42, .08)), 'cyan': ((.80, .98, 1.), (.05, .55, .80), (.10, .75, 1.)), 'leather': ((.95, .76, .54), (.46, .25, .12), (1., .48, .15)),
    # creatures
    'rot': ((.80, .84, .58), (.30, .36, .22), (.65, .95, .20)), 'spectral': ((.80, .98, .96), (.16, .46, .55), (.20, .90, .85)), 'fur': ((.80, .85, .95), (.27, .32, .45), (.45, .65, 1.)),
    'dusk': ((.70, .64, .86), (.20, .15, .33), (.80, .25, .75)), 'moss': ((.72, .86, .52), (.17, .35, .20), (.55, .95, .25)), 'goblin': ((.70, .95, .42), (.12, .42, .14), (.95, .75, .10)),
    'orc': ((.86, .74, .48), (.38, .22, .12), (1., .30, .10)), 'acid': ((.95, 1., .38), (.38, .58, .04), (.75, 1., .10)), 'clay': ((.95, .78, .62), (.45, .28, .20), (1., .50, .15)),
    'rust': ((1., .72, .45), (.48, .19, .08), (1., .40, .08)), 'demon': ((1., .48, .36), (.40, .02, .07), (1., .12, .06)), 'void': ((.72, .62, 1.), (.13, .06, .38), (.55, .20, 1.)),
    'shade': ((.42, .46, .60), (.10, .11, .18), (.40, .50, .80)),
    # the hunter and the Association's hunters, and a creature raised
    'you': ((.88, .98, 1.), (.16, .46, .78), (.15, .70, 1.)), 'ally': ((.94, .95, 1.), (.38, .46, .66), (.35, .55, .95)), 'risen': ((.40, .28, .70), (.035, .015, .10), (.58, .28, 1.)),
    # plates, wax and medals
    'plate': ((.20, .24, .34), (.07, .09, .15), (.10, .14, .22)), 'wax': ((.98, .22, .20), (.50, .02, .05), (.80, .05, .08)), 'waxmark': ((1., .66, .55), (.86, .20, .16), (.60, .02, .05)), 'bronze': ((1., .72, .48), (.50, .24, .10), (.90, .45, .15)), 'white': ((1., 1., 1.), (.68, .74, .86), (.80, .88, 1.)),
}


def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def ramp(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(n, s, seed=3):
    x = ni.gaussian_filter(np.random.default_rng(seed).standard_normal((n, n)), s)
    return (x / abs(x).max())[..., None]


GRAIN, FINE = noise(N, N * .012), noise(N, 1.0, 4)


def raise_(a, depth=2.0):
    """A shape's height, a soft dome with a crisp chamfer at its edge, and the way each point faces."""
    d = ni.distance_transform_edt(a > .5) / N
    dome = np.sqrt(np.clip(1 - (1 - np.clip(d / .16, 0, 1)) ** 2, 0, 1)) * .16
    h = ni.gaussian_filter(dome, N * .012) * .75 + ni.gaussian_filter(np.clip(d / .022, 0, 1) * .022, N * .0035) * 1.25
    gy, gx = np.gradient(h * N * depth)
    return unit(np.dstack([-gx, gy, np.ones_like(h)])), h


def studio(r, rough):
    """What the metal reflects: the gear's studio, a softbox above, a strip at each side, a cool floor."""
    x, y, z = r[..., 0], r[..., 1], r[..., 2]
    k = .10 + rough * .5
    top = ramp(.25 - k, .55 + k, y) * ramp(-.9, .3, z + .3)
    left, right = ramp(.55 - k, .8 + k, -x) * ramp(-.8, .2, .6 - abs(y - .1)), ramp(.6 - k, .85 + k, x) * ramp(-.8, .2, .6 - abs(y))
    return (top[..., None] * np.array([1.5, 1.45, 1.36]) + left[..., None] * np.array([.42, .6, .85]) + right[..., None] * np.array([.7, .95, 1.25])
            + ramp(.1, .9, -y)[..., None] * np.array([.05, .07, .12]) + .10)


def paint(a, pal, metal=.75, rough=.3, rim=1.):
    top, bot, glow = (np.array(c) for c in PAL[pal])
    n, h = raise_(a)
    ys = np.where(a.max(1) > .5)[0]
    t = np.clip((np.arange(N) - ys.min()) / max(1, ys.max() - ys.min()), 0, 1)[:, None, None]
    base = (top * (1 - t) + bot * t) ** 1.35 * (1 + .25 * GRAIN + .05 * FINE)
    v = np.array([0, 0, 1.])
    env = studio(2 * n[..., 2:3] * n - v, rough)
    l = unit(np.array([-.45, .75, .55]))
    nl = (n * l).sum(-1)[..., None]
    spec = np.clip((n * unit(l + v)).sum(-1), 0, 1)[..., None] ** (12 + 70 * (1 - rough))
    edge = (1 - n[..., 2:3]) ** 2.2 * np.clip(-nl * .8 + .45, 0, 1)
    occ = np.clip(.62 + (h - ni.gaussian_filter(h, N * .03)) * 11, .30, 1.08)[..., None]
    c = base * (.16 + 1.05 * np.clip(nl, 0, 1)) * (1 - metal * .55) + base * metal * env * .78 + spec * (base * .75 + .16) + edge * glow * .9 * rim
    c = c * occ
    lum = (c * np.array([.3, .55, .15])).sum(-1, keepdims=True)
    c = 1 - np.exp(-np.clip(lum + (c - lum) * 1.22, 0, None) * 1.55)
    return np.clip(c, 0, 1) ** .5


def compose(a, col, pal, eyes=0., hot=None):
    """The painted shape over a dark body of its own, a keyline and the light it gives off. `eyes` lights its small holes."""
    glow = np.array(PAL[pal][2])
    m = a > .4
    r = int(N * .030)
    yy, xx = np.ogrid[-r:r + 1, -r:r + 1]
    closed = ni.binary_closing(np.pad(m, r + 2), xx * xx + yy * yy <= r * r)
    body = ni.binary_fill_holes(closed)[r + 2:-r - 2, r + 2:-r - 2]
    key = np.clip(ni.gaussian_filter(ni.binary_dilation(m | body, iterations=max(1, int(N * .011))).astype(float), N * .0035), 0, 1)
    halo = np.clip(ni.gaussian_filter(a, N * .06) * 1.05, 0, 1) * .46 + np.clip(ni.gaussian_filter(a, N * .022), 0, 1) * .22
    dark = glow * (.08 + .26 * ni.gaussian_filter(a, N * .03)[..., None]) + .015
    lit = np.zeros((N, N))
    if eyes:
        lab, k = ni.label(ni.binary_fill_holes(m) & ~m)
        if k:
            size = ni.sum_labels(np.ones_like(lab), lab, range(1, k + 1)) / N / N
            mid = ni.center_of_mass(np.ones_like(lab), lab, range(1, k + 1))
            boxes = ni.find_objects(lab)
            one = lambda i: .0006 < size[i] < .020 and mid[i][0] < N * .66 and .24 < mid[i][1] / N < .76 and boxes[i][1].stop - boxes[i][1].start < N * .26
            some = [i for i in range(k) if one(i)]
            # A pair of eyes, and not the nose or the brow between them.
            pair = [i for i in some if abs(mid[i][1] / N - .5) > .035]
            for i in pair if len(pair) > 1 else some:
                lit = np.maximum(lit, (lab == i + 1).astype(float))
            lit = ni.gaussian_filter(lit, N * .004)
    burn = np.clip(lit * 1.0 + ni.gaussian_filter(lit, N * .016) * .9, 0, 1)[..., None] * eyes
    g = np.array(hot if hot is not None else np.clip(glow * .7 + .42, 0, 1))
    dark = dark * (1 - burn) + g * burn
    al = np.maximum(np.clip(halo, 0, 1), key * .96)
    under = glow * (1 - key[..., None]) + dark * key[..., None]
    col = np.clip(col + (ni.gaussian_filter(lit, N * .025)[..., None] * eyes * .55) * g, 0, 1)
    c = under * (1 - a[..., None]) + col * a[..., None]
    return np.dstack([c, al * (1 - a) + a])


def over(b, t):
    """`t` laid over `b`."""
    a = t[..., 3:] + b[..., 3:] * (1 - t[..., 3:])
    return np.dstack([(t[..., :3] * t[..., 3:] + b[..., :3] * b[..., 3:] * (1 - t[..., 3:])) / np.maximum(a, 1e-6), a])


def place(mask, inset, cx=.5, cy=.5, flip=False):
    im = mask.crop(mask.getbbox())
    if flip:
        im = im.transpose(Image.FLIP_TOP_BOTTOM if flip == 'down' else Image.FLIP_LEFT_RIGHT)
    k = N * inset / max(im.size)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    o = Image.new('L', (N, N))
    o.paste(im, (round(N * cx - im.width / 2), round(N * cy - im.height / 2)))
    return np.asarray(o) / 255.


def build(mask, layers):
    """Shapes laid one on another, each in its own metal: a rank's plate, a Seal in wax, a medal."""
    out = None
    for src, pal, *at in layers:
        a = place(mask(src), at[0] if at else .90 if out is None else mask.scale(src, layers[0][2] if len(layers[0]) > 2 else .90))
        px = compose(a, paint(a, pal, .7 if pal != 'wax' else .1, .3), pal)
        if out is not None:
            px[..., 3] = np.maximum(a, np.clip(ni.gaussian_filter(a, N * .012), 0, 1) * .55)
            px[..., :3] = px[..., :3] * a[..., None] + (1 - a[..., None]) * .02
        out = px if out is None else over(out, px)
    return out


def bust(tmp, layers):
    """A face built of flat shapes in one box, each where it was drawn."""
    out = None
    for src, pal in layers:
        a = np.asarray(Image.open(os.path.join(tmp, src.replace(':', '_') + '.png')).getchannel('A').resize((N, N), Image.LANCZOS)) / 255.
        px = compose(a, paint(a, pal, .5, .42), pal)
        if out is not None:
            px[..., 3] = np.maximum(a, np.clip(ni.gaussian_filter(a, N * .010), 0, 1) * .5)
        out = px if out is None else over(out, px)
    return out


def veil(mask, q, pal):
    """A creature nobody has seen: its outline in the dark, and a question burning where its face would be."""
    a, m = place(mask, .82), place(q, .46, .5, .50)
    px = compose(a, paint(a, 'shade', .5, .5), 'shade')
    px[..., :3] *= .55
    gap = np.clip(ni.gaussian_filter(ni.binary_dilation(m > .3, iterations=int(N * .025)).astype(float), 2), 0, 1)[..., None] * px[..., 3:]
    px[..., :3] = px[..., :3] * (1 - gap * .85)
    return over(px, compose(m, paint(m, pal, .6, .3), pal))


def draw(mask, pal, badge=None, flip=False, eyes=0., rough=.3, metal=.75, hot=None, rim=1., tint=None):
    if badge is None:
        a = place(mask, .82, flip=flip)
        return compose(a, paint(a, pal, metal, rough, rim), pal, eyes, hot)
    a, b = place(mask, .76, .44, .43), place(badge, .43, .745, .745)
    a = a * (1 - np.clip(ni.gaussian_filter(ni.binary_dilation(b > .3, iterations=int(N * .02)).astype(float), 1.2), 0, 1))
    return over(compose(a, paint(a, pal, metal, rough, rim), pal, eyes, hot), compose(b, paint(b, tint or 'steel', .85, .22), tint or 'steel'))


def picture(px):
    return Image.fromarray((np.clip(px, 0, 1) * 255 + .5).astype('uint8'), 'RGBA')


def atlas(name, cells, quality=80):
    c = CELL[name]
    rows = -(-len(cells) // COLS)
    sheet = Image.new('RGBA', (COLS * c, rows * c))
    for i, (_, im) in enumerate(cells):
        sheet.paste(im.resize((c, c), Image.LANCZOS), (i % COLS * c, i // COLS * c))
    f = os.path.join(OUT, name + '.webp')
    sheet.save(f, quality=quality, alpha_quality=70, method=6)
    print(name, len(cells), sheet.size, os.path.getsize(f) // 1024, 'KB')
    return {k: i for i, (k, _) in enumerate(cells)}


def goods(tmp):
    """What is carried and paid: sculpted, as the gear is (`goods` in icons.json: the kind, its rarity's look, or none)."""
    exe = os.path.join(tmp, 'sculpt')
    subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-fopenmp', os.path.join(HERE, 'sculpt.cpp'), '-o', exe], check=True)
    out = []
    for name, (kind, rar, glow) in MAN['goods'].items():
        f = os.path.join(tmp, 'g.rgba')
        subprocess.run([exe, kind, '1', str(rar), str(N), str(N), '3', 'icon', f], check=True)
        px = np.frombuffer(open(f, 'rb').read(), 'uint8').reshape(N, N, 4) / 255.
        if name.startswith('alloy') or name == 'flash':  # dark steel, lifted so it reads on a dark tile
            px = np.dstack([np.clip(px[..., :3] ** .72 * 1.12, 0, 1), px[..., 3]])
        a = px[..., 3]
        halo = np.clip(ni.gaussian_filter(a, N * .05), 0, 1) * .42 + np.clip(ni.gaussian_filter(a, N * .02), 0, 1) * .16
        back = np.dstack([np.broadcast_to(np.array(PAL[glow][2]), (N, N, 3)), halo])
        out.append((name, picture(over(back, px))))
    return out


def main():
    only = sys.argv[1:]
    want = lambda k: not only or k in only
    os.makedirs(OUT, exist_ok=True)
    tmp = tempfile.mkdtemp()
    named = lambda n: n if ':' in n else 'game:' + n
    built = lambda g:  {named(l[0]) for v in MAN[g].values() for l in v}
    need = {named(v[0]) for g in ('marks', 'gifts', 'foes', 'people') for v in MAN[g].values()} | {named(v[2]) for g in ('foes', 'people') for v in MAN[g].values() if len(v) > 2} | built('built') | built('bust') | {named(v[0]) for v in MAN['veiled'].values()} | {'ui:question-mark-bold'}
    todo = {k.replace(':', '_'): {'body': MAN['shapes'][k[6:]], 'box': '0 0 24 24'} if k.startswith('shape:') else {'body': ''.join(f'<path d="{d}"/>' for d in SRC[k]['d']), 'box': f"0 0 {SRC[k]['box']} {SRC[k]['box']}"} for k in need}
    json.dump(todo, open(os.path.join(tmp, 'in.json'), 'w'))
    subprocess.run(['node', os.path.join(HERE, 'raster.mjs'), os.path.join(tmp, 'in.json'), tmp, '640'], check=True)
    mask_ = lambda n: Image.open(os.path.join(tmp, named(n).replace(':', '_') + '.png')).getchannel('A')

    class Masks:
        """A shape by name, and how large it stands beside the plate it is laid on, both drawn in the same box."""
        def __call__(self, n):
            return mask_(n)

        def scale(self, n, base):
            b, p = mask_(n).getbbox(), mask_('shape:plate' if 'frame' in n or 'rune' in n else 'shape:wax' if 'wax' in n else 'shape:coin').getbbox()
            return base * max(b[2] - b[0], b[3] - b[1]) / max(p[2] - p[0], p[3] - p[1])

    mask = Masks()
    where = {}
    if want('marks'):
        where['marks'] = atlas('marks', [(k, picture(draw(mask(v[0]), v[1], flip=v[2] if len(v) > 2 else False))) for k, v in MAN['marks'].items()] + [(k, picture(build(mask, v))) for k, v in MAN['built'].items() if not k.startswith('rank')])
    if want('gifts'):
        where['gifts'] = atlas('gifts', [(k, picture(draw(mask(v[0]), v[1]))) for k, v in MAN['gifts'].items()])
    if want('plates'):
        where['plates'] = atlas('plates', [(k, picture(build(mask, v))) for k, v in MAN['built'].items() if k.startswith('rank')], 88)
    if want('foes'):
        where['foes'] = atlas('foes', [(k, picture(draw(mask(v[0]), v[1], mask(v[2]) if len(v) > 2 else None, eyes=1., metal=.45, rough=.45))) for k, v in MAN['foes'].items()] + [(k, picture(veil(mask(v[0]), mask('ui:question-mark-bold'), v[1]))) for k, v in MAN['veiled'].items()], 70)
    if want('shades'):
        where['shades'] = atlas('shades', [(k, picture(draw(mask(v[0]), 'risen', mask(v[2]) if len(v) > 2 else None, eyes=1., metal=.6, rough=.38, hot=(.93, .86, 1.), rim=2.2, tint='risen'))) for k, v in MAN['foes'].items()], 66)
    if want('people'):
        where['people'] = atlas('people', [(k, picture(draw(mask(v[0]), v[1], eyes=1., metal=.7))) for k, v in MAN['people'].items()] + [(k, picture(bust(tmp, v))) for k, v in MAN['bust'].items()])
    if want('goods') and 'goods' in MAN:
        where['goods'] = atlas('goods', goods(tmp), 86)
    for k, v in where.items():
        json.dump(list(v), open(os.path.join(OUT, k + '.json'), 'w'), separators=(',', ':'))


if __name__ == '__main__':
    names = sys.argv[1:] or ['marks', 'foes', 'shades', 'people', 'goods', 'plates', 'gifts']
    if len(names) > 1:  # an atlas to a process
        runs = [subprocess.Popen([sys.executable, os.path.abspath(__file__), n]) for n in names]
        sys.exit(max(p.wait() for p in runs))
    main()
