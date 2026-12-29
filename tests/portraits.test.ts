import { describe, expect, it } from 'vitest';
import { CHOSEN } from '@/data/ascension';
import { ENEMIES } from '@/data/enemies';
import { TRICKS } from '@/data/tricks';
import { BOON_LIST } from '@/data/blessings';
import { ABILITIES } from '@/data/abilities';
import { STATUS } from '@/core/combat';
import { SEALS } from '@/data/seals';
import { NODES } from '@/data/tree';
import * as forge from '@/core/forge';
import { painted, paintedNames } from '@/ui/art';
import { glyphPath, SKILL_GLYPH, STAT_ICON } from '@/ui/icons';
import { moveGlyph, passiveGlyph } from '@/ui/moves';
import { faceOf } from '@/ui/portraits';

/** A label's sign: drawn flat, and never painted. */
const sign = (name: string) => !!glyphPath(name);

describe('the painted icons', () => {
  it('every creature has a face of its own, and another as a Shadow', () => {
    for (const e of ENEMIES) {
      expect(faceOf(e.id), e.name).toBe(e.id);
      expect(painted(e.id, 'shades'), e.name).toBe(true);
    }
    // None is drawn that no creature wears.
    const used = new Set([...ENEMIES.map((e) => e.id), ...CHOSEN.map((_, i) => `CHO-${i + 1}`)]);
    for (const n of paintedNames('shades')) expect(used.has(n), n).toBe(true);
  });

  it('every Chosen has one too, in any round, so one bound as a Shadow is never an empty square', () => {
    for (let round = 1; round <= CHOSEN.length * 2 + 1; round++) expect(faceOf(`CHO-${round}-S`), `round ${round}`).toBeDefined();
    expect(faceOf(`CHO-${CHOSEN.length}-S`)).not.toBe(faceOf('CHO-1-S'));
    expect(faceOf(`CHO-${CHOSEN.length + 1}-S`)).toBe(faceOf('CHO-1-S'));
  });

  it('every seal, skill, blessing, material and stat is painted, and every habit, status, family and passive a flat sign', () => {
    for (const id of Object.keys(TRICKS)) expect(sign(`hb-${id}`), id).toBe(true);
    for (const id of [...Object.keys(STATUS), 'Covered']) expect(sign(`st-${id}`), id).toBe(true);
    for (const id of Object.keys(SEALS)) expect(painted(`seal-${id}`), id).toBe(true);
    for (const n of NODES) if (n.kind === 'skill') expect(painted(SKILL_GLYPH[n.skill!]), n.skill).toBe(true);
    for (const n of NODES) if (n.kind === 'passive') expect(passiveGlyph(n.passive!), n.passive).not.toBe('star');
    for (const b of BOON_LIST) expect(painted(`bn-${b.id}`, 'gifts'), b.name).toBe(true);
    for (const f of new Set(ENEMIES.map((e) => e.family))) expect(sign(`fam-${f}`), f).toBe(true);
    for (const [k, g] of Object.entries(STAT_ICON)) expect(painted(g), k).toBe(true);
    for (const m of forge.allMaterials()) expect(painted(m.kind === 'part' ? m.id.replace('part-', '') : m.kind === 'alloy' ? `alloy-${m.rank}` : m.kind, 'goods'), m.name).toBe(true);
  });

  it('every move a creature or a hunter makes has a picture', () => {
    for (const a of Object.values(ABILITIES)) { const g = moveGlyph(a.name, a); expect(painted(g) || painted(g, 'gifts'), a.name).toBe(true); }
  });
});
