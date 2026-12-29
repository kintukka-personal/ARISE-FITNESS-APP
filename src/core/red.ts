/** Red Gates (`data/red.ts`): who may take one, and what its creatures fight at. The run keeps it as `run.red`. */
import { RED_TUNE } from '@/data/gatetune';
import { RED_FROM } from '@/data/red';
import { HOLLOW_THRONE } from '@/data/special';
import { isPractice, rankIdx } from './gates';
import { opens } from './opens';
import { isRift } from './rift';
import { isTrial } from './trial';
import type { Dungeon, Save } from './types';

/** Whether a Gate has a red side at all: B-Rank or above, and none of the special ones. */
export const redGate = (d: Dungeon) => rankIdx(d.rank) >= rankIdx(RED_FROM) && !isPractice(d) && !isTrial(d) && !isRift(d) && !d.floor && d.id !== HOLLOW_THRONE.id;

/** Whether the hunter may take this Gate red. */
export const canRed = (s: Save, d: Dungeon) => redGate(d) && opens(s, 'red');

/** How much stronger a red Gate's creatures are, on their HP and their Attack. */
export const redShare = (d: Dungeon) => RED_TUNE[d.rank] ?? 1;

/** Whether the hunter has cleared this Gate red. */
export const redCleared = (s: Save, d: Dungeon) => (s.gates.red ?? []).includes(d.id);
