/**
 * A typical hunter of a grade, as play makes one: a level, every point spent the System's way, the gear, the upgrades and
 * the Shadows a hunter of that level has. `PLAYED` is what they have, read off hunters the campaign played from Level 1 and
 * off the owner's own party, and `npm run hunters` sets the two side by side. The balance tools tune to one, and a day is
 * weighed by one (`core/weigh.ts`), so change what one is and you must recalibrate.
 */
import { FAMILIARITY } from '@/data/forge';
import { autoEquip, equippedIn, grant, ofRank, upgradeStep } from './gear';
import { ALL_DUNGEONS, enemyById } from './gates';
import { MISSIONS } from './missions';
import { autoAllocate, POINTS_PER_LEVEL, RANK_LADDER, RANK_UP_POINTS, rankFor, syncClass } from './progression';
import { defaults } from './save';
import * as shadows from './shadows';
import { autoLearn } from './skilltree';
import type { Rank, Save } from './types';
import { RANKS, STATS } from './types';
import { rng } from './util';

/** Levels across each grade: its floor, its middle, its top. */
export const LEVELS: Record<Rank, [number, number, number]> = {
  // From the level the Practice Gate leaves: nobody walks into a real Gate below it.
  E: [5, 7, 9], D: [10, 15, 19], C: [20, 27, 34], B: [35, 42, 49], A: [50, 60, 69], S: [70, 85, 100],
};

/** A Shadow of a squad: its creature's grade, its rank (0 Bound) and its level. */
type Kept = readonly [Rank, number, number];
interface Played {
  /** How much of what is worn is of the grade, the rest of the one below; and how much is upgraded to perfect. */
  own: number; perfect: number;
  /** The weapon's Familiarity, and the points the Secret Quests have given. */
  familiar: number; extra: number;
  squad: readonly Kept[];
}
/** What a hunter has at the floor, the middle and the top of each grade. */
export const PLAYED: Record<Rank, readonly [Played, Played, Played]> = {
  E: [
    { own: 1, perfect: 0, familiar: 0, extra: 6, squad: [] },
    { own: 1, perfect: 0.1, familiar: 0, extra: 7, squad: [['D', 0, 3]] },
    { own: 1, perfect: 0.15, familiar: 1, extra: 8, squad: [['D', 0, 5]] },
  ],
  D: [
    { own: 0.15, perfect: 0.15, familiar: 1, extra: 9, squad: [['D', 0, 6]] },
    { own: 0.5, perfect: 0.5, familiar: 1, extra: 15, squad: [['D', 0, 9]] },
    { own: 0.85, perfect: 0.8, familiar: 1, extra: 21, squad: [['D', 0, 10]] },
  ],
  C: [
    { own: 0, perfect: 0.85, familiar: 1, extra: 21, squad: [['D', 0, 10]] },
    { own: 0.7, perfect: 0.6, familiar: 2, extra: 27, squad: [['C', 0, 8], ['D', 0, 10]] },
    { own: 0.9, perfect: 0.9, familiar: 3, extra: 40, squad: [['B', 0, 10], ['C', 0, 10], ['C', 0, 9]] },
  ],
  B: [
    { own: 0, perfect: 0.9, familiar: 3, extra: 41, squad: [['B', 0, 10], ['C', 0, 10], ['C', 0, 10]] },
    { own: 0.8, perfect: 0.5, familiar: 3, extra: 47, squad: [['B', 1, 14], ['B', 0, 10], ['C', 1, 15]] },
    { own: 1, perfect: 0.85, familiar: 4, extra: 51, squad: [['A', 1, 16], ['B', 1, 18], ['B', 1, 12], ['C', 1, 15]] },
  ],
  A: [
    { own: 0.35, perfect: 0.7, familiar: 3, extra: 51, squad: [['A', 1, 17], ['A', 0, 8], ['B', 1, 15], ['B', 1, 12]] },
    { own: 0.8, perfect: 0.85, familiar: 3, extra: 73, squad: [['S', 1, 12], ['A', 1, 20], ['A', 1, 16], ['B', 1, 20], ['B', 1, 18]] },
    { own: 1, perfect: 0.9, familiar: 3, extra: 80, squad: [['S', 1, 20], ['A', 2, 25], ['A', 1, 20], ['A', 1, 20], ['B', 1, 20]] },
  ],
  S: [
    { own: 0.2, perfect: 0.8, familiar: 3, extra: 84, squad: [['S', 2, 22], ['A', 2, 26], ['A', 2, 24], ['A', 1, 20], ['B', 1, 20]] },
    { own: 1, perfect: 1, familiar: 5, extra: 100, squad: [['S', 2, 30], ['S', 2, 30], ['S', 2, 28], ['S', 2, 24], ['A', 3, 32], ['B', 2, 26]] },
    { own: 1, perfect: 1, familiar: 5, extra: 106, squad: [['S', 3, 38], ['S', 3, 36], ['S', 3, 34], ['S', 2, 30], ['S', 2, 26], ['A', 3, 40]] },
  ],
};
const STOPS = RANKS.flatMap((g) => LEVELS[g as Rank].map((level, i) => ({ level, has: PLAYED[g as Rank][i] })));
/** What a hunter of any level has: the nearest of the levels measured, or the one `ahead` of it. */
export function playedAt(level: number, ahead = 0): Played {
  let at = 0;
  for (let i = 1; i < STOPS.length; i++) if (Math.abs(STOPS[i].level - level) < Math.abs(STOPS[at].level - level)) at = i;
  // A grade's own floor is a hunter who has just claimed it, whatever stands a level under it.
  return STOPS[Math.min(STOPS.length - 1, at + ahead)].has;
}

/** The creatures that leave Shadows, by their own grade: every Gate's boss, and what lives there once those are all met. */
const of = (ids: string[], rank: Rank) => [...new Set(ids)].filter((id) => enemyById(id)?.rank === rank);
const leavers = (rank: Rank) => [of(ALL_DUNGEONS.map((d) => d.boss), rank), of(ALL_DUNGEONS.flatMap((d) => d.mobs), rank)];
/** Bind and deploy a squad, one Shadow to a creature, with the slots the Secret Quests have paid for. */
export function field(s: Save, squad: readonly Kept[], r: () => number) {
  for (const m of MISSIONS) if (m.grant.slot && shadows.slots(s) < squad.length) s.hunter.missions.push(m.id);
  const met = new Set<string>();
  for (const [grade, rank, level] of squad) {
    const [bosses, rest] = leavers(grade).map((ids) => ids.filter((id) => !met.has(id)));
    const pool = bosses.length ? bosses : rest;
    const id = pool[Math.floor(r() * pool.length)];
    if (!id) continue;
    met.add(id);
    const sh = shadows.raise(shadows.bind(s, id), rank);
    sh.xp = shadows.xpAt(Math.min(level, shadows.SHADOW_RANKS[sh.rank].cap));
  }
  shadows.autoDeploy(s);
}

export function typicalHunter(level: number, gearRank: Rank, seed: string) {
  const has = playedAt(level);
  const s = defaults();
  s.hunter.level = level;
  // A typical hunter claims each rank as soon as the level reaches it.
  s.hunter.rank = rankFor(level).key;
  const ranks = RANK_LADDER.filter((r) => r.min <= level && r.min > 1).length;
  // Points from levels and rank-ups, and what the Secret Quests have given by then.
  s.hunter.points = (level - 1) * POINTS_PER_LEVEL + ranks * RANK_UP_POINTS + has.extra;
  const r = rng(seed);
  s.hunter.attrs[STATS[Math.floor(r() * 5)]] += 5;
  autoAllocate(s);
  syncClass(s);
  // Every Skill Point spent the System's way, as Auto Assign spends them.
  autoLearn(s);
  for (const t of ['Head', 'Chest', 'Hands', 'Legs', 'Feet', 'Weapon', 'Off-Hand', 'Amulet', 'Ring', 'Ring']) {
    const gi = RANKS.indexOf(gearRank) - (r() < has.own ? 0 : 1);
    const best = r() < has.perfect;
    if (gi < 0) continue;
    const pool = ofRank(RANKS[gi]).filter((d) => d.slot === t);
    // Seeded ids: an item's rolls come from its id, and a random one made every calibration different.
    if (!pool.length) continue;
    grant(s, pool[Math.floor(r() * pool.length)].id, `${seed}|${t}|${s.items.length}`);
    for (let k = 0; best && k < 20; k++) s.items[s.items.length - 1] = upgradeStep(s.items[s.items.length - 1]) ?? s.items[s.items.length - 1];
  }
  autoEquip(s);
  familiar(s, has.familiar);
  field(s, has.squad, rng(seed + '|squad'));
  return s;
}

/** The worn weapon's design known to a rank of Familiarity. */
export function familiar(s: Save, rank: number) {
  const w = equippedIn(s, 'weapon');
  if (w && rank > 0) s.familiarity[w.defId] = FAMILIARITY.at[rank - 1];
}

