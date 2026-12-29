/** Synthetic hunters for the balance tools: a typical player at a given level. */
import { defaults } from '@/core/save';
import { autoEquip, issueKit, upgradeStep, worn } from '@/core/gear';
import { FAMILIARITY } from '@/data/forge';
import { ALL_DUNGEONS, PRACTICE_GATE } from '@/core/gates';
import * as raid from '@/core/raid';
import * as shadows from '@/core/shadows';
import { autoAllocate } from '@/core/progression';
import { familiar, LEVELS, typicalHunter } from '@/core/typical';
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
 * A hunter who keeps up, as `npm run campaign` finds one: a typical hunter whose worn gear has been
 * upgraded to perfect, whose weapon they know to its last rank of Familiarity, with a full squad of
 * Vanguard Shadows taken from their grade's gates, no creature twice, as extraction allows, and the
 * System's three engravings (`autoEngrave`), one to each kind of gear, and every perfect piece tempered with
 * the System's property at the middle of its range (`autoTemper`). Their Kin
 * and Formation are whatever those Shadows make: a squad built for its Kin is an edge the hunter earns,
 * as one past perfect is. Not past perfect: that is the edge a hunter with materials to spare buys.
 * Calibration sets the marks.
 */
export function keptUpHunter(level: number, gearRank: Rank, seed: string) {
  const s = typicalHunter(level, gearRank, seed);
  for (const it of worn(s)) {
    const i = s.items.indexOf(it);
    for (let k = 0; k < 20; k++) s.items[i] = upgradeStep(s.items[i]) ?? s.items[i];
  }
  familiar(s, FAMILIARITY.at.length);
  // Every engraving found and kept, and the System's three cut into what is worn, one to each kind.
  autoEngrave(s);
  // And every perfect piece worn tempered with the System's property, at the middle of its range.
  autoTemper(s);
  const r = rng(seed + '|shadows');
  // One Shadow of a creature at most, as extraction allows: a second is Essence.
  const mobs = [...new Set(ALL_DUNGEONS.filter((d) => d.rank === gearRank).flatMap((d) => d.mobs))];
  // A hunter who keeps up has promoted every Shadow to Vanguard, and levelled each to its cap.
  for (let k = 0; k < shadows.slots(s) && mobs.length; k++) shadows.raise(shadows.bind(s, mobs.splice(Math.floor(r() * mobs.length), 1)[0]), 2);
  return s;
}
