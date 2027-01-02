/**
 * The balance tools' hunters beside hunters as play makes them. Every tuning is set for a typical hunter (`core/typical.ts`),
 * so a typical hunter who is not one tunes the game for nobody: the one before this had no Shadow, and every Gate read 100%
 * to a real party. This plays nothing itself: it reads saves the campaign kept, and says, at the floor, the middle and the
 * top of each grade, what the two bring and how often they clear the grade's Gates and the next grade's.
 *
 *   CAMPAIGN_KEEP=<folder> npm run campaign 70 2 a     keep a hunter's saves, one seed at a time
 *   npm run hunters <folder> [grades]                  set them beside `typicalHunter` and `keptUpHunter`
 *
 * Move `PLAYED` toward what it finds, then recalibrate.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { powerOf } from '@/core/combat';
import { ALL_DUNGEONS } from '@/core/gates';
import { partySpecs, project } from '@/core/raid';
import { POWER_SHOWN } from '@/core/shown';
import type { Rank, Save } from '@/core/types';
import { RANKS } from '@/core/types';
import { dayKey } from '@/core/util';
import * as vitals from '@/core/vitals';
import { keptUpHunter, LEVELS, typicalHunter } from './hunters';

const [dir, grades = 'DCBAS'] = process.argv.slice(2);
if (!dir) throw new Error('Which folder holds the saves? See the head of this script.');
const NOW = Date.UTC(2027, 2, 1, 12);
const TRIES = 24;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const shown = (n: number) => `${((n * POWER_SHOWN) / 1000).toFixed(1)}k`.padStart(7);

function rate(hunters: Save[], g: Rank) {
  const gates = ALL_DUNGEONS.filter((d) => d.rank === g);
  return `${Math.round(mean(Array.from({ length: TRIES }, (_, i) => project(hunters[i % hunters.length], gates[i % gates.length], 8, NOW + i * 5 * 864e5).rate)) * 100)}%`.padStart(4);
}

function row(name: string, hunters: Save[], g: Rank) {
  for (const s of hunters) { s.ascension.level = 0; vitals.refill(s, NOW); }
  const gate = ALL_DUNGEONS.find((d) => d.rank === g)!;
  const by = (tag: string) => mean(hunters.map((s) => partySpecs(s, gate, dayKey(NOW), undefined, NOW).filter((x) => x.tag === tag).reduce((n, x) => n + powerOf(x.base), 0)));
  const up = RANKS[RANKS.indexOf(g) + 1] as Rank | undefined;
  console.log(`  ${name.padEnd(8)} themselves ${shown(by('hero'))}  Shadows ${shown(by('shadow'))}  |  own grade ${rate(hunters, g)}  a grade up ${up ? rate(hunters, up) : '  --'}`);
}

const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
for (const g of grades.split('') as Rank[]) for (const level of LEVELS[g]) {
  const played = files.filter((f) => Number(f.split('-')[0]) === level).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as Save);
  console.log(`${g}-Rank, Level ${level}: ${played.length} played`);
  if (played.length) row('played', played, g);
  row('typical', [0, 1, 2, 3, 4, 5].map((i) => typicalHunter(level, g, `hunters|${i}`)), g);
  row('kept up', [0, 1, 2, 3, 4, 5].map((i) => keptUpHunter(level, g, `hunters|${i}`)), g);
}
