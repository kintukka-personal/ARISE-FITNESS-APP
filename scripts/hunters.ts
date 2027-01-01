/** Synthetic hunters for the balance tools: a typical player at a given level. */
import { defaults } from '@/core/save';
import { autoEquip, defOf, equippedIn, grant, issueKit, ofRank, SLOTS, upgradeStep, worn } from '@/core/gear';
import { FAMILIARITY } from '@/data/forge';
import { PRACTICE_GATE } from '@/core/gates';
import * as raid from '@/core/raid';
import { autoAllocate } from '@/core/progression';
import { familiar, field, LEVELS, playedAt, typicalHunter } from '@/core/typical';
import { autoLearn } from '@/core/skilltree';
import { autoEngrave } from '@/core/engravings';
import { autoTemper } from '@/core/temper';
import type { Rank } from '@/core/types';
import { rng } from '@/core/util';
import * as vitals from '@/core/vitals';

export { LEVELS, typicalHunter };

/**
 * A hunter fresh from the Practice Gate: the kit they were issued, what that Gate paid, every point spent by Auto Assign,
 * and nothing else. Who the first real Gates are for.
 */
export function newHunter(name: string, now: number) {
  const s = defaults();
  issueKit(s);
  s.hunter.name = name;
  const run = raid.begin(s, PRACTICE_GATE, now);
  run.felled = [PRACTICE_GATE.boss];
  run.bossFaced = true;
  raid.finish(s, PRACTICE_GATE, run, 'cleared', now);
  autoAllocate(s);
  autoLearn(s);
  autoEquip(s);
  vitals.refill(s, now);
  return s;
}

/**
 * A hunter who keeps up, a step ahead of a typical one of their level: every piece worn of the grade and perfect, the
 * weapon known to its last rank of Familiarity, the squad a typical hunter has at the next level measured (`PLAYED`), the
 * System's three engravings (`autoEngrave`), one to each kind of gear, and every perfect piece tempered with the System's
 * property at the middle of its range (`autoTemper`). Their Kin and role bonuses are whatever those Shadows make. Not past
 * perfect: that is the edge a hunter with materials to spare buys. Calibration sets the marks.
 */
export function keptUpHunter(level: number, gearRank: Rank, seed: string) {
  const s = typicalHunter(level, gearRank, seed);
  // Anything of the grade below is replaced, and all of it raised to perfect.
  const r = rng(seed + '|kept');
  for (const slot of SLOTS) {
    const on = equippedIn(s, slot.key);
    if (on && defOf(on)?.rank === gearRank) continue;
    const pool = ofRank(gearRank).filter((d) => d.slot === slot.accepts);
    if (pool.length) grant(s, pool[Math.floor(r() * pool.length)].id, `${seed}|kept|${slot.key}`);
  }
  autoEquip(s);
  for (const it of worn(s)) {
    const i = s.items.indexOf(it);
    for (let k = 0; k < 20; k++) s.items[i] = upgradeStep(s.items[i]) ?? s.items[i];
  }
  familiar(s, FAMILIARITY.at.length);
  // Every engraving found and kept, and the System's three cut into what is worn, one to each kind.
  autoEngrave(s);
  // And every perfect piece worn tempered with the System's property, at the middle of its range.
  autoTemper(s);
  s.shadows.army = [];
  s.shadows.squad = [];
  field(s, playedAt(level, 1).squad, rng(seed + '|shadows'));
  return s;
}
