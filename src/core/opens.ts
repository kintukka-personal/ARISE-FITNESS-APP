/**
 * When each part of the game opens to a hunter. Everything at once is a wall of names on the first evening, so each
 * waits until the climb gives it a use. `opens` answers from the save alone, so it can be asked anywhere; the engine
 * asks it too, and what is shut neither pays nor is paid for. A hunter who has already used a thing keeps it, wherever
 * they stand on the climb: nothing here is ever taken back.
 */
import { PRACTICE_GATE } from '@/data/special';
import { RIFT_OPENS } from '@/data/rift';
import { SPIRE_LEVEL } from '@/data/spire';
import { SEALS_LEVEL } from '@/data/seals';
import { ENGRAVE_RANK } from '@/data/engravings';
import { TEMPER_RANK } from '@/data/temper';
import { PAR_LEVEL } from '@/data/par';
import { ASCENSION_FROM } from '@/data/ascension';
import { RED_FROM } from '@/data/red';
import { RANK_LADDER, rankOf } from './progression';
import type { Rank, Save } from './types';

export type OpenKey = 'daily' | 'forge' | 'exchange' | 'rift' | 'spire' | 'seals' | 'engraving' | 'temper' | 'par' | 'red' | 'ascension';
export const OPEN_KEYS: OpenKey[] = ['daily', 'forge', 'exchange', 'rift', 'spire', 'seals', 'par', 'engraving', 'temper', 'red', 'ascension'];

/** Gates cleared, the Practice Gate aside, before the Forge and the Exchange open. */
export const SHOPS_OPEN = 1;

/** The hunter holds this rank or a higher one: claimed, as everything a rank gives is. */
const holds = (s: Save, rank: Rank) => RANK_LADDER.indexOf(rankOf(s)) >= RANK_LADDER.findIndex((r) => r.key === rank);
const gates = (n: number) => `${n} ${n === 1 ? 'Gate' : 'Gates'} cleared`;

const RULE: Record<OpenKey, { at: string; open: (s: Save) => boolean }> = {
  daily: { at: 'Practice Gate cleared', open: (s) => s.gates.cleared.includes(PRACTICE_GATE.id) },
  forge: { at: gates(SHOPS_OPEN), open: (s) => s.gates.clears >= SHOPS_OPEN || s.stats.crafted > 0 },
  exchange: { at: gates(SHOPS_OPEN), open: (s) => s.gates.clears >= SHOPS_OPEN || s.wallet.spent > 0 || s.wallet.bought > 0 },
  rift: { at: gates(RIFT_OPENS), open: (s) => s.gates.clears >= RIFT_OPENS || (s.rift?.days.length ?? 0) > 0 },
  spire: { at: `Level ${SPIRE_LEVEL}`, open: (s) => s.hunter.level >= SPIRE_LEVEL || s.spire.top > 0 || s.spire.best > 0 },
  seals: { at: `Level ${SEALS_LEVEL}`, open: (s) => s.hunter.level >= SEALS_LEVEL },
  par: { at: `Level ${PAR_LEVEL}`, open: (s) => s.hunter.level >= PAR_LEVEL || Object.keys(s.gates.par ?? {}).length > 0 },
  engraving: { at: `${ENGRAVE_RANK}-Rank`, open: (s) => holds(s, ENGRAVE_RANK) || (s.codex ?? []).length > 0 || s.items.some((it) => !!it.engr) },
  temper: { at: `${TEMPER_RANK}-Rank`, open: (s) => holds(s, TEMPER_RANK) || s.items.some((it) => !!it.temper) },
  red: { at: `${RED_FROM}-Rank`, open: (s) => holds(s, RED_FROM) || (s.gates.red ?? []).length > 0 },
  ascension: { at: `${ASCENSION_FROM}-Rank`, open: (s) => holds(s, ASCENSION_FROM) },
};

/** Whether this part of the game is open to the hunter. */
export const opens = (s: Save, key: OpenKey): boolean => RULE[key].open(s);
/** What opens it, as a locked tile says it: `Level 12`, `C-Rank`, `8 Gates cleared`. */
export const opensAt = (key: OpenKey): string => RULE[key].at;
