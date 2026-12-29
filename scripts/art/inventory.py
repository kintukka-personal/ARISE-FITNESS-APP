#!/usr/bin/env python3
"""Writes docs/ICONS.md: every icon in the game, what it stands for and what it is drawn from, read off the manifest
(icons.json), the sheets baked from it and the names in the data. Run it after changing either: python3 scripts/art/inventory.py"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
MAN = json.load(open(os.path.join(HERE, 'icons.json')))
read = lambda p: open(os.path.join(ROOT, p)).read()
foes = dict(re.findall(r'"?id"?:\s*["\'](ENM-\d+)["\'],\s*"?name"?:\s*["\']([^"\']+)', read('src/data/enemies.ts')))
boons = {f'bn-{i}': n for i, n in re.findall(r"id: '(\w+)', name: '([^']+)'", read('src/data/blessings.ts'))}
skills = {g: n.strip('"\'') for n, g in re.findall(r"('[^']+'|\"[^\"]+\"): '(\w+)'", read('src/ui/icons.tsx').split('SKILL_GLYPH')[1].split('};')[0])}
tricks = dict(re.findall(r"id: '(\w+)', name: '([^']+)'", read('src/data/tricks.ts')))
shape = lambda s: s.replace('game:', '').replace('ui:', '').replace('shape:', 'own: ')
ROOMS = 'gates spire rift roomFight roomHorde roomKeeper roomBoss roomRest roomCache roomShrine roomEntrance roomVault landmark font stairsDown stairsUp event unknown red'.split()
MOVES = 'strike guard cover forward backward auto allout challenge foeBlade foeMagic bolt'.split()
SLOTS = ['Weapon', 'Off-Hand', 'Head', 'Chest', 'Hands', 'Legs', 'Feet', 'Amulet', 'Ring']
STATS = {'fist': 'STR', 'heart': 'VIT', 'dash': 'AGI', 'brain': 'INT', 'eye': 'PER', 'hp': 'HP', 'mp': 'MP'}


def table(rows):
    return '| Icon | Stands for | Shape | Colour |\n| --- | --- | --- | --- |\n' + ''.join('| ' + ' | '.join(r) + ' |\n' for r in rows)


M = MAN['marks']; left = set(M)
def take(names, called=lambda k: k):
    names = [n for n in names if n in left]; left.difference_update(names)
    return table([(f'`{k}`', called(k), shape(M[k][0]), M[k][1]) for k in names])


def flat(names, called=lambda k: k):
    return table([(f'`{k}`', called(k), shape(MAN['signs'][k]), 'flat, its line’s') for k in names])


S = MAN['signs']
traps = [k for k in M if k.startswith('trap') or k == 'roomTrap']
out = [('Goods, materials and rewards', 'goods', 'Flat signs and simple bottles; a Health Potion and a Mana Potion were the same sign in two colours, every alloy the same ingot, XP the letters XP.', 'Replaced. Each is a thing of its own, sculpted and lit as the gear is.',
        table([(f'`{k}`', k.replace('-', ' '), f'sculpted: {v[0]}', v[2]) for k, v in MAN['goods'].items()])),
       ('Creatures', 'foes', '110 creatures shared 46 flat outlines, so a Goblin Scout and a Goblin Warrior were one picture; one not met was that same outline blacked out, or a question mark.', 'Replaced. Each has a face of its own in its family’s colour, and one not met is a dark shape with a question burning in it: cyan for one of the pack, gold for a Gatekeeper, red for a boss.',
        table([(f'`{k}`', foes.get(k, 'One of the Chosen'), v[0] + (f' with {v[2]}' if len(v) > 2 else ''), v[1]) for k, v in MAN['foes'].items()] + [(f'`{k}`', {'unknown': 'A creature not met', 'unknown-elite': 'A Gatekeeper not met', 'unknown-boss': 'A boss not met'}[k], shape(v[0]), v[1]) for k, v in MAN['veiled'].items()])),
       ('Hunters', 'people', 'Five near-identical busts told apart by a scratch; Ryn was a blue silhouette with two bars for eyes.', 'Replaced. A class is a silhouette, a hunter their metal, and Ryn has a face.',
        table([(f'`{k}`', k.replace('-', ' '), v[0], v[1]) for k, v in MAN['people'].items()] + [('`ryn`', 'Ryn Valcorde', 'own', 'silver')])),
       ('Skills and orders', 'marks', 'Thin geometric signs in one colour; Challenge and the fight room shared one.', 'Replaced. One picture to a move, coloured by its Path.', take(list(skills) + MOVES, lambda k: skills.get(k, k))),
       ('Passives and blessings', 'gifts', 'None. A passive was a star or a crown, and a blessing wore its Path’s stat, so nine blessings looked alike.', 'New: every one has its own. A blessing is painted, a passive flat, but for the few a move borrows.',
        table([(f'`{k}`', boons.get(k, k[3:].replace('-', ' ').title()), shape(v[0]), v[1]) for k, v in MAN['gifts'].items()] + [(f'`{k}`', k[3:].replace('-', ' ').title(), shape(S[k]), 'flat, its line’s') for k in S if k.startswith('pv-')])),
       ('Habits and statuses', None, 'Readable shapes, all in the one rose or the one grey.', 'Replaced, and flat: a label, told by its shape and coloured only as help or harm.', flat([k for k in S if k[:3] in ('hb-', 'st-')], lambda k: tricks.get(k[3:], k[3:]))),
       ('Rooms and what is in them', 'marks', 'Flat signs at 18 pixels.', 'Replaced, and drawn twice as large on the plan.', take(ROOMS + traps)),
       ('Families', None, 'Hairline drawings that blurred at 16 pixels.', 'Replaced by solid ones, flat.', flat([k for k in S if k.startswith('fam-')], lambda k: k[4:])),
       ('Stats and vitals', 'marks', 'Flat, one colour.', 'Replaced. A stat is painted, in the colour its Path’s skills share; HP, MP and Fatigue are flat beside their bars.', take(list(STATS), STATS.get)),
       ('Gear slots', 'marks', 'Rough outlines.', 'Replaced. The gear itself keeps its sculpted pictures.', take(SLOTS)),
       ('Grades, Seals, medals and Feats', 'plates', 'A line-drawn plate; one wax disc with a small sign; three medals told apart by tint.', 'Replaced. Struck steel, pressed wax, milled metal.',
        table([(f'`{k}`', k.replace('-', ' '), ', '.join(shape(l[0]) for l in v), ', '.join(l[1] for l in v)) for k, v in MAN['built'].items()])),
       ]
out.append(('Everything else painted', 'marks', 'Flat signs.', 'Replaced.', take(sorted(left))))
out.append(('Plain signs', None, 'Drawn by hand, of uneven weight.', 'Replaced by one family. These stay plain on purpose: they stand beside words and take the colour of the line.', table([(f'`{k}`', k, shape(v), 'its line’s') for k, v in MAN['ui'].items()])))
count = sum(t.count('\n| `') for *_, t in out)
s = f'''# Every icon in the game

Written by `scripts/art/inventory.py`; change `scripts/art/icons.json` and run it, not this file. {count} icons.

What the hunter owns, fights, fields, uses or is paid is a picture; what only labels or sorts is flat white (`Sign`).
Pictures are laid in sheets in `src/assets/icons/` by `scripts/art/icons.py` and drawn by `Art` (`src/ui/art.tsx`); plain
signs are outlines in `src/ui/glyphdata.ts`, written by `scripts/art/glyphs.py`. `npm run screens` with `E2E_ICONS=<file>`
lists every icon on every screen it visits, with its size.

| Before | After |
| --- | --- |
| ![The icons before](icons/before.webp) | ![The icons after](icons/after.webp) |

The after sheet shows the labels painted, as they first were; the owner's call since is that a label is flat.

## Whose shapes they are

Most outlines are by the authors of [game-icons.net](https://game-icons.net), under
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/): Lorc, Delapouite, John Colburn, Felbrigg, John Redman, Carl Olsen,
Sbed, PriorBlue, Willdabeast, Viscious Speed, Lord Berandas, Irongamer, HeavenlyDog, Lucas, Faithtoken, Skoll, Andy Meneely,
Cathelineau, Kier Heyl, Aussiesim, Sparker, Zeromancer, Rihlsul, Quoting, Guard13007, DarkZaitzev, SpencerDub, GeneralAce135,
Zajkonur, Catsu, Starseeker, Pepijn Poolman, Pierre Leducq and Caro Asercion. ARISE changed them: sculpted in relief, coloured,
lit, joined and cut down. The plain signs are [Phosphor](https://phosphoricons.com)'s, under the MIT licence (© 2020-2024
Phosphor Icons). The goods, the plates, the wax, the medals and Ryn were made for ARISE. Settings credits the same two.
'''
for title, _, was, now, t in out:
    s += f'\n## {title}\n\n**Before:** {was} **Now:** {now}\n\n{t}'
open(os.path.join(ROOT, 'docs', 'ICONS.md'), 'w').write(s)
print(count, 'icons;', len(left), 'under everything else')
