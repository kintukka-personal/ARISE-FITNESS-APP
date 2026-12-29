#!/usr/bin/env python3
"""Writes src/ui/glyphdata.ts: every plain glyph's outline on the 24 grid, from scripts/art/icons.json (`ui`, `signs` and `marks`, and the passives of `gifts`)
and the shapes in icon-src.json. Run it after changing what a name is drawn from: python3 scripts/art/glyphs.py"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
MAN, SRC = (json.load(open(os.path.join(HERE, f))) for f in ('icons.json', 'icon-src.json'))
ARGS = dict(m=2, l=2, h=1, v=1, c=6, s=4, q=4, t=2, a=7, z=0)
NUM = re.compile(r'\s*,?\s*(-?(?:\d+\.\d*|\.\d+|\d+)(?:e-?\d+)?)')
FLAG = re.compile(r'\s*,?\s*([01])')


def grid(d, box, flip):
    """A path scaled to 24, mirrored when asked: `flip` left to right, `down` top to bottom."""
    k, out, i = 24 / box, [], 0
    f = lambda x: (re.sub(r'^(-?)0\.', r'\1.', f'{x:.2f}'.rstrip('0').rstrip('.')) or '0').replace('-0', '0', 1) if abs(x) < .005 else re.sub(r'^(-?)0\.', r'\1.', f'{x:.2f}'.rstrip('0').rstrip('.'))
    first = True
    while i < len(d):
        while i < len(d) and d[i] in ' ,\n':
            i += 1
        if i >= len(d):
            break
        c = d[i]; i += 1
        low = c.lower(); n = ARGS[low]
        if n == 0:
            out.append('z'); continue
        while True:
            a = []
            for j in range(n):
                m = (FLAG if low == 'a' and j in (3, 4) else NUM).match(d, i)
                if not m:
                    break
                a.append(float(m.group(1))); i = m.end()
            if len(a) < n:
                assert not a, d[i - 20:i + 20]
                break
            ab = c.isupper() or first
            v = []
            for j, x in enumerate(a):
                turn = low == 'v' or (low not in 'ha' and j % 2 == 1) or (low == 'a' and j == 6) if flip == 'down' else None
                horiz = turn if flip == 'down' else low == 'h' or (low != 'v' and low != 'a' and j % 2 == 0) or (low == 'a' and j == 5)
                if low == 'a' and j in (2, 3, 4):
                    if flip and j == 4: x = 1 - x
                    if flip and j == 2: x = -x
                    v.append(f(x) if j == 2 else str(int(x))); continue
                if flip and horiz:
                    x = box - x if ab else -x
                v.append(f(x * k))
            s = ''
            for x in v:
                s += x if not s or x[0] == '-' else ' ' + x
            out.append(('M' if first else c) + s)
            first = False
            if low == 'm':  # what follows a move without a letter is a line
                c, low = ('L', 'l') if c == 'M' else ('l', 'l')
                n = 2
    return ''.join(out)


old = {}
for name, v in list({**{k: v for k, v in MAN['gifts'].items() if k.startswith('pv-')}, **MAN['marks'], **MAN['signs'], **MAN['ui']}.items()):
    src, flip = (v, False) if isinstance(v, str) else (v[0], next((x for x in v[2:]), False))
    s = SRC[src]
    old[name] = ''.join(grid(d, s['box'], flip) for d in s['d'])
body = ''.join(f"  {json.dumps(k) if not re.match(r'^[A-Za-z]\w*$', k) else k}: '{v}',\n" for k, v in old.items())
out = os.path.join(HERE, '..', '..', 'src', 'ui', 'glyphdata.ts')
open(out, 'w').write('/** Written by scripts/art/glyphs.py. Shapes by the authors of game-icons.net (CC BY 3.0) and Phosphor (MIT): docs/ICONS.md. */\nexport const GLYPHS: Record<string, string> = {\n' + body + '};\n')
print(len(old), 'glyphs', os.path.getsize(out) // 1024, 'KB')
