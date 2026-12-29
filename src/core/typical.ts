/**
 * A typical hunter of a grade: a level, its points and Skill Points spent the System's way, gear of the grade and the one
 * below, no Shadow and nothing upgraded. The balance tools tune to one, and a day is weighed by one (`core/weigh.ts`),
 * so change what one is and you must recalibrate.
 */
import { FAMILIARITY } from '@/data/forge';
import { autoEquip, equippedIn, grant, ofRank } from './gear';
import { autoAllocate, POINTS_PER_LEVEL, RANK_LADDER, RANK_UP_POINTS, rankFor, syncClass } from './progression';
import { defaults } from './save';
import { autoLearn } from './skilltree';
import type { Rank, Save } from './types';
import { RANKS, STATS } from './types';
import { rng } from './util';

/** Levels across each grade: its floor, its middle, its top. */
export const LEVELS: Record<Rank, [number, number, number]> = {
  // From the level the Practice Gate leaves: nobody walks into a real Gate below it.
  E: [5, 7, 9], D: [10, 15, 19], C: [20, 27, 34], B: [35, 42, 49], A: [50, 60, 69], S: [70, 85, 100],
};

export function typicalHunter(level: number, gearRank: Rank, seed: string) {
  const s = defaults();
  s.hunter.level = level;
  // A typical hunter claims each rank as soon as the level reaches it.
  s.hunter.rank = rankFor(level).key;
  const ranks = RANK_LADDER.filter((r) => r.min <= level && r.min > 1).length;
  // Points from levels and rank-ups. Secret Missions add a little on top; a typical hunter is not counted on to have them.
  s.hunter.points = (level - 1) * POINTS_PER_LEVEL + ranks * RANK_UP_POINTS;
  const r = rng(seed);
  s.hunter.attrs[STATS[Math.floor(r() * 5)]] += 5;
  autoAllocate(s);
  syncClass(s);
  // Every Skill Point spent the System's way, as Auto Assign spends them.
  autoLearn(s);
  for (const t of ['Head', 'Chest', 'Hands', 'Legs', 'Feet', 'Weapon', 'Off-Hand', 'Amulet', 'Ring', 'Ring']) {
    const gi = RANKS.indexOf(gearRank) - (r() < 0.4 ? 1 : 0);
    if (gi < 0) continue;
    const pool = ofRank(RANKS[gi]).filter((d) => d.slot === t);
    // Seeded ids: an item's rolls come from its id, and a random one made every calibration different.
    if (pool.length) grant(s, pool[Math.floor(r() * pool.length)].id, `${seed}|${t}|${s.items.length}`);
  }
  autoEquip(s);
  // In the middle of a grade, the weapon a hunter carries has grown familiar: Familiarity 2.
  familiar(s, 2);
  return s;
}

/** The worn weapon's design known to a rank of Familiarity. */
export function familiar(s: Save, rank: number) {
  const w = equippedIn(s, 'weapon');
  if (w && rank > 0) s.familiarity[w.defId] = FAMILIARITY.at[rank - 1];
}

