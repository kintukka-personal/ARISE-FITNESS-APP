import { describe, expect, it } from 'vitest';
import * as contracts from '@/core/contracts';
import * as engravings from '@/core/engravings';
import * as forge from '@/core/forge';
import { dungeonById, PRACTICE_GATE } from '@/core/gates';
import * as gear from '@/core/gear';
import { OPEN_KEYS, opens, opensAt, type OpenKey } from '@/core/opens';
import * as raid from '@/core/raid';
import { defaults } from '@/core/save';
import * as sealing from '@/core/seals';
import * as shop from '@/core/shop';
import * as temper from '@/core/temper';
import type { Save } from '@/core/types';
import { PAR_LEVEL } from '@/data/par';
import { RIFT_OPENS } from '@/data/rift';
import { SEALS_LEVEL } from '@/data/seals';
import { SPIRE_LEVEL } from '@/data/spire';

const now = Date.parse('2026-02-04T12:00:00');
const open = (s: Save) => OPEN_KEYS.filter((k) => opens(s, k));

describe('what opens, and when', () => {
  it('nothing is open to a new hunter, and each opens at its own step of the climb', () => {
    const s = defaults();
    expect(open(s)).toEqual([]);
    s.gates.cleared.push(PRACTICE_GATE.id);
    expect(open(s)).toEqual(['daily']);
    expect(contracts.contractsOpen(s)).toBe(true);
    s.gates.clears = 1;
    expect(open(s)).toEqual(['daily', 'forge', 'exchange']);
    s.gates.clears = RIFT_OPENS;
    expect(opens(s, 'rift')).toBe(true);
    for (const [key, level] of [['spire', SPIRE_LEVEL], ['seals', SEALS_LEVEL], ['par', PAR_LEVEL]] as [OpenKey, number][]) {
      s.hunter.level = level - 1;
      expect(opens(s, key), key).toBe(false);
      s.hunter.level = level;
      expect(opens(s, key), key).toBe(true);
    }
    for (const [key, below, rank] of [['engraving', 'D', 'C'], ['temper', 'C', 'B'], ['ascension', 'A', 'S']] as const) {
      s.hunter.rank = below;
      expect(opens(s, key), key).toBe(false);
      s.hunter.rank = rank;
      expect(opens(s, key), key).toBe(true);
    }
    expect(open(s)).toHaveLength(OPEN_KEYS.length);
  });

  it('says what opens each, from the rule itself', () => {
    expect(OPEN_KEYS.map(opensAt)).toEqual([
      'Practice Gate cleared', '1 Gate cleared', '1 Gate cleared', `${RIFT_OPENS} Gates cleared`, `Level ${SPIRE_LEVEL}`,
      `Level ${SEALS_LEVEL}`, `Level ${PAR_LEVEL}`, 'C-Rank', 'B-Rank', 'B-Rank', 'S-Rank',
    ]);
  });

  it('takes nothing back from a hunter who already used it', () => {
    const s = defaults();
    s.spire.top = 5;
    s.codex = ['beast'];
    s.stats.crafted = 1;
    s.gates.par = { 'DNG-001': 'bronze' } as unknown as typeof s.gates.par;
    expect(open(s)).toEqual(expect.arrayContaining(['spire', 'engraving', 'forge', 'par']));
  });

  it('what is shut neither sells, forges, cuts nor tempers', () => {
    const s = defaults();
    s.wallet.shards = 1e6;
    for (const m of forge.allMaterials()) forge.give(s, { [m.id]: 1000 });
    const d = gear.ofRank('C').find((x) => x.slot === 'Weapon')!;
    forge.learn(s, d.id);
    const it = gear.grant(s, d.id, 'w')!;
    const held = JSON.stringify([s.wallet, s.materials, s.items]);
    expect(forge.canForge(s, d)).toBe(false);
    expect(forge.forge(s, d.id)).toBeNull();
    expect(forge.upgrade(s, it.id)).toBe(false);
    expect(forge.recycle(s, it.id)).toBeNull();
    expect(shop.buy(s, 0)).toBe(false);
    expect(shop.buyCarried(s, 'hp')).toBe(false);
    expect(shop.buySurvey(s)).toBe(false);
    expect(engravings.blocked(s, it.id, 'undead')).toBe('shut');
    expect(temper.blocked(s, it.id, 'Critical Chance')).toBe('shut');
    expect(JSON.stringify([s.wallet, s.materials, s.items])).toBe(held);
  });

  it('a clear before par opens is not graded, and before Seals open none is offered', () => {
    const s = defaults();
    s.hunter.level = SEALS_LEVEL - 1;
    s.hunter.rank = 'D';
    const d = dungeonById('DNG-007')!;
    expect(sealing.sealable(s, d)).toBe(false);
    s.hunter.level = SEALS_LEVEL;
    expect(sealing.sealable(s, d)).toBe(true);
    const run = raid.begin(s, d, now);
    run.tally = { downs: 0, lowest: 1, par: 40, rounds: 10 };
    expect(raid.finish(s, d, run, 'cleared', now).par).toBeNull();
    expect(Object.keys(s.gates.par ?? {})).toEqual([]);
  });
});
