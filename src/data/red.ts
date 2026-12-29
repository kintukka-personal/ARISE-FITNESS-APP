/**
 * Red Gates (docs/DESIGN.md, "Red Gates"): from B-Rank, a hunter may take a Gate red, chosen on the brief before they
 * walk in. It is the same Gate, its map and its creatures the day's, every creature stronger by its grade's share
 * (`RED_TUNE`, from calibration), and it pays more. The Practice Gate, the Trials, the Daily Rift and the Pale Spire are
 * never red. Numbers here are rules; the screens quote them.
 */
import type { Rank } from '@/core/types';

/** The lowest grade of Gate that can be taken red, and the rank that opens it. */
export const RED_FROM: Rank = 'B';

export const RED_PAY = {
  /** Shards and XP, and the alloys and parts the fights and the clear leave, times what the Gate pays. */
  shards: 1.5, xp: 1.5, materials: 1.5,
  /** The odds of a blueprint, and of a piece found whole, times the Gate's. */
  blueprint: 1.5, whole: 2,
} as const;
