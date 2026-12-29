"""Bakes the hunter and every piece of gear from scripts/art/sculpt.cpp into src/assets/gear/.

    python3 scripts/art/render.py             everything (a few minutes on four cores)
    python3 scripts/art/render.py head chest  only these kinds, the rest kept as they are

Needs g++ and Pillow. Run it after a change to the sculpt and commit what it writes:
  fig/<kind>-<rarity>.webp   one layer of the figure, cropped to what it draws
  layers.json                where each layer sits on the figure, as shares of it
  icons.webp                 every kind at every rarity, a cell each: kinds across, E to S down
"""
import json, os, subprocess, sys, tempfile
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'src', 'assets', 'gear')
W, H, CELL = 600, 880, 176
RANKS = 'EDCBAS'
KINDS = ['sword', 'dagger', 'axe', 'club', 'shield', 'buckler', 'tome', 'focus', 'head', 'chest', 'hands', 'legs', 'feet', 'amulet', 'ring']
tier = lambda r: r // 2 + 1

tmp = tempfile.mkdtemp()
exe = os.path.join(tmp, 'sculpt')
subprocess.run(['g++', '-O3', '-march=native', '-ffast-math', '-fopenmp', os.path.join(HERE, 'sculpt.cpp'), '-o', exe], check=True)


def draw(kind, t, r, w, h, aa, mode):
    f = os.path.join(tmp, 'o.rgba')
    subprocess.run([exe, kind, str(t), str(r), str(w), str(h), str(aa), mode, f], check=True)
    with open(f, 'rb') as x:
        return Image.frombytes('RGBA', (w, h), x.read())


only = sys.argv[1:]
want = lambda k: not only or k in only
os.makedirs(os.path.join(OUT, 'fig'), exist_ok=True)
where_f, icons_f = os.path.join(OUT, 'layers.json'), os.path.join(OUT, 'icons.webp')
where = json.load(open(where_f)) if os.path.exists(where_f) else {}


def layer(name, im):
    box = im.getbbox()
    im.crop(box).save(os.path.join(OUT, 'fig', name + '.webp'), quality=84, alpha_quality=88, method=6)
    x0, y0, x1, y1 = box
    where[name] = [round(x0 / W * 100, 2), round(y0 / H * 100, 2), round((x1 - x0) / W * 100, 2), round((y1 - y0) / H * 100, 2)]


if want('body'):
    layer('body', draw('body', 1, 0, W, H, 3, 'fig'))
    layer('body-helm', draw('body', 2, 0, W, H, 3, 'fig'))  # no hair, under anything on the head
if want('chest') or want('cape'):
    for r in (4, 5):
        layer('cape-' + RANKS[r], draw('cape', 3, r, W, H, 3, 'fig'))
sheet = Image.open(icons_f).convert('RGBA') if only and os.path.exists(icons_f) else Image.new('RGBA', (CELL * len(KINDS), CELL * 6))
for i, k in enumerate(KINDS):
    if not want(k):
        continue
    for r in range(6):
        if k != 'ring':  # a ring is too small to see on the figure
            layer(f'{k}-{RANKS[r]}', draw(k, tier(r), r, W, H, 3, 'fig'))
        sheet.paste(draw(k, tier(r), r, CELL, CELL, 4, 'icon'), (i * CELL, r * CELL))
    print(k, flush=True)
sheet.save(icons_f, quality=84, alpha_quality=88, method=6)
json.dump(where, open(where_f, 'w'), separators=(',', ':'), sort_keys=True)
size = sum(os.path.getsize(os.path.join(OUT, 'fig', f)) for f in os.listdir(os.path.join(OUT, 'fig')))
print(len(where), 'layers', size // 1024, 'KB, icons', os.path.getsize(icons_f) // 1024, 'KB')
