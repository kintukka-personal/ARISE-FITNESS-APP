/** How often the hunters an Ascension level is calibrated for clear its Gates. */
import * as asc from '@/core/ascension';
import { ALL_DUNGEONS, dungeonById } from '@/core/gates';
import { setAllBySystem } from '@/core/marks';
import * as raid from '@/core/raid';
import { ASCENSION_RULED } from '@/data/ascension';
import { keptUpHunter } from '../scripts/hunters';

const TOP = ALL_DUNGEONS.filter((d) => d.rank === 'S').map((d) => d.id);

/**
 * Hunters who keep up in the middle of S-Rank, marks set as the System would, over its gates and three days: the ones
 * the levels are calibrated for, with room to fall at every step. Three of them, as calibration tries several: one
 * squad drawn at random can hold a Kin that clears a level whole.
 */
export function clearRate(level: number) {
  let c = 0, n = 0;
  for (const seed of ['asc-rate', 'asc-rate|1', 'asc-rate|2']) {
    const s = keptUpHunter(85, 'S', seed);
    s.ascension.unlocked = ASCENSION_RULED;
    setAllBySystem(s);
    asc.choose(s, level);
    for (const id of TOP) for (const dd of ['04', '11', '18']) {
      const p = raid.project(s, dungeonById(id)!, 12, Date.parse(`2026-02-${dd}T12:00:00`));
      c += p.cleared; n += p.runs;
    }
  }
  return c / n;
}
