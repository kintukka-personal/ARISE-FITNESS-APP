/**
 * Measure each grade's typical party and each gate's usual day (`core/weigh.ts`); then calibrate
 * every gate for a typical hunter in the middle of its grade (`GATE_AIM`); then every block of
 * the Spire up to its top floor so a typical hunter of the level of the block's middle
 * floor clears it about 75% of the time; then Ascension and the Trials; and write
 * src/data/gatetune.ts.
 *
 * A tuning whose clear rate already sits within `HOLD` of its target is held as
 * it stands (the owner's call): only what has drifted further is tuned again, so a
 * change elsewhere does not move every number by the noise of new gear draws.
 *
 *   npm run calibrate            hold what is on target, tune what has drifted
 *   npm run calibrate -- --all   tune every number afresh
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { ALL_DUNGEONS, HOLLOW_THRONE } from '@/core/gates';
import { rankFor } from '@/core/progression';
import { project } from '@/core/raid';
import { blockFrom, blockOf, builtFor, seasonOf, spireBlock } from '@/core/spire';
import { dayKey } from '@/core/util';
import { measureGrade, strengthOf } from '@/core/weigh';
import { ASCENSION_TUNE, BLOCK_TUNE, GATE_TUNE, GATE_USUAL, GRADE_USUAL, RED_TUNE, SPIRE_TUNE, TRIAL_TUNE } from '@/data/gatetune';
import { trialDungeon } from '@/core/trial';
import { setAllBySystem } from '@/core/marks';
import { ASSOC } from '@/data/association';
import { ASCENSION_FROM, ASCENSION_TARGET, ASCENSION_RULED } from '@/data/ascension';
import { RANKS } from '@/core/types';
import { BLOCK, SPIRE_TOP } from '@/data/spire';
import { RED_FROM } from '@/data/red';
import type { Dungeon, Rank } from '@/core/types';
import { keptUpHunter, LEVELS, newHunter, typicalHunter } from './hunters';
import { describeTune, parseTune, TUNE_FILE } from './tune';

// What the tunings were before this run, so it can end by saying exactly what it changed.
const before = parseTune(readFileSync(TUNE_FILE, 'utf8'));

/** The Spire's: a typical hunter of the level a block is built for. */
const TARGET = 0.8;
/** The Throne's: a typical hunter at `THRONE_LEVEL`, even. */
const THRONE = { level: 92, target: 0.5 };
/**
 * What a gate is tuned to, by grade: the clear rate of a typical hunter at its middle, a hunter fresh from the Practice Gate
 * at E (`newHunter`), whose first Gates are the ones that must be fair. A typical hunter is one as play makes them, Shadows and
 * upgrades and all (`PLAYED` in `core/typical.ts`), so these are the odds a player reads: a Gate of their own grade is won
 * more often than not and never for sure, and one a grade up is a gamble a strong squad can take. A and S sit higher: a hunter
 * arrives there in the gear of the grade below, and has to win the grade's Gates to replace it. Tuned as tight as the rest, one
 * evening a day left the campaign's hunter stuck at S for a month. Ascension is what asks more of S.
 */
const GATE_AIM: Record<Rank, number> = { E: 0.85, D: 0.85, C: 0.88, B: 0.88, A: 0.9, S: 0.93 };
/** The Gate of Ryn's first job, a little kinder than the rest. */
const FIRST_AIM = 0.92;
/**
 * A Red Gate's (`core/red.ts`), over every Gate of the grade: a typical hunter at the top of it, two times in three. It is for
 * a hunter their grade's Gates no longer trouble, and one such is who reads its odds and decides.
 */
const RED_AIM: Partial<Record<Rank, { by: typeof typicalHunter; at: 0 | 1 | 2; rate: number }>> = {
  B: { by: typicalHunter, at: 2, rate: 0.67 }, A: { by: typicalHunter, at: 2, rate: 0.67 }, S: { by: typicalHunter, at: 2, rate: 0.67 },
};
const HUNTERS = 16;
const RUNS = 8;
/** How far a clear rate may sit from its target, either way, before its tuning is moved: 5 points. */
const HOLD = 0.05;
/** `--all` tunes every number afresh, holding none. */
const FULL = process.argv.includes('--all');
let held = 0, tuned = 0;

// The tunings as they stand, to hold the ones still on target.
const OLD_GATE = { ...GATE_TUNE };
const OLD_BLOCK = { ...BLOCK_TUNE };
const OLD_SPIRE = [...SPIRE_TUNE];
const OLD_ASCENSION = [...ASCENSION_TUNE];
const OLD_RED = { ...RED_TUNE };
const OLD_TRIAL = [...TRIAL_TUNE];

/**
 * Set one tuning. One that clears within `HOLD` of its target at its old value keeps it; otherwise it is
 * bisected between `lo` and `hi` until it clears its target. Says whether it was held.
 */
function tune(old: number | undefined, set: (v: number) => void, rate: () => number, target: number, lo: number, hi: number): boolean {
  if (old !== undefined && !FULL) {
    set(old);
    if (Math.abs(rate() - target) <= HOLD) { held++; return true; }
  }
  for (let i = 0; i < 10; i++) {
    const mid = Math.sqrt(lo * hi);
    set(mid);
    if (rate() > target) lo = mid; else hi = mid;
  }
  set(Math.round(Math.sqrt(lo * hi) * 100) / 100);
  tuned++;
  return false;
}
const how = (kept: boolean) => (kept ? 'held' : 'tuned');

function rate(d: Dungeon, level: number, kept = false) {
  let c = 0, n = 0;
  for (let h = 0; h < HUNTERS; h++) {
    const s = (kept ? keptUpHunter : typicalHunter)(level, d.rank as Rank, `cal|${d.id}|${h}`);
    // A gate's map changes by the day, so each hunter tries it on a different one.
    const p = project(s, d, RUNS, Date.UTC(2026, 0, 1 + h * 11));
    c += p.cleared; n += p.runs;
  }
  return c / n;
}

/** The first Gates, each hunter on a day and with a party of their own: more days, since the days are what differ. */
const NEW_DAYS = 24;
function firstRate(d: Dungeon) {
  let c = 0, n = 0;
  for (let h = 0; h < NEW_DAYS; h++) {
    const now = Date.UTC(2026, 0, 1 + h * 11, 12);
    const p = project(newHunter(`cal${h}`, now), d, RUNS, now);
    c += p.cleared; n += p.runs;
  }
  return c / n;
}

/**
 * What a grade's typical party is, and what each Gate's usual day asks of the hunters who weigh its days, which everything
 * after is fought with. Neither reads a tuning, so they are measured afresh every run and only change with the game.
 */
const USUAL_DAYS = 32;
for (const g of RANKS) GRADE_USUAL[g] = measureGrade(g, Array.from({ length: 40 }, (_, h) => typicalHunter(LEVELS[g][1], g, `usual|${g}|${h * 37}`)));
for (const d of [...ALL_DUNGEONS, HOLLOW_THRONE]) {
  delete GATE_USUAL[d.id];
  let at = 0;
  // From the Gate's own tuning, then from the mean so far: a day is weighed from the usual, so the usual is found the same way.
  for (let i = 0; i < USUAL_DAYS; i++) at += (Math.log(strengthOf(d, dayKey(Date.UTC(2026, 0, 3 + i * 7, 12)), i ? Math.exp(at / i) : GATE_TUNE[d.id] ?? 1)));
  GATE_USUAL[d.id] = Math.round(Math.exp(at / USUAL_DAYS) * 100) / 100;
}

const out: Record<string, number> = {};
for (const d of [...ALL_DUNGEONS, HOLLOW_THRONE]) {
  const throne = d === HOLLOW_THRONE;
  const level = throne ? THRONE.level : LEVELS[d.rank as Rank][1];
  const aim = throne ? THRONE.target : d.id === ASSOC.first.gate ? FIRST_AIM : GATE_AIM[d.rank as Rank];
  const kept = tune(OLD_GATE[d.id], (v) => { GATE_TUNE[d.id] = v; }, () => (d.rank === 'E' ? firstRate(d) : rate(d, level)), aim, 0.2, 5);
  out[d.id] = GATE_TUNE[d.id];
  console.log(d.id, d.rank, out[d.id], `typical ${(rate(d, level) * 100).toFixed(0)}%, kept up ${(rate(d, level, true) * 100).toFixed(0)}%${d.rank === 'E' ? `, new ${(firstRate(d) * 100).toFixed(0)}%` : ''}`, how(kept), d.name);
}
// Red Gates: one strength to a grade, on top of each Gate's own.
for (const g of RANKS.filter((r) => RANKS.indexOf(r) >= RANKS.indexOf(RED_FROM))) {
  const gates = ALL_DUNGEONS.filter((d) => d.rank === g);
  const each = Math.max(2, Math.round(48 / gates.length));
  const aim = RED_AIM[g]!;
  const redRate = () => {
    let c = 0, n = 0;
    for (const d of gates) for (let h = 0; h < each; h++) {
      const p = project(aim.by(LEVELS[g][aim.at], g, `red|${d.id}|${h}`), d, RUNS, Date.UTC(2026, 4, 1 + h * 11, 12), [], true);
      c += p.cleared; n += p.runs;
    }
    return c / n;
  };
  const kept = tune(OLD_RED[g], (v) => { RED_TUNE[g] = v; }, redRate, aim.rate, 1, 3);
  console.log('RED', g, RED_TUNE[g], (redRate() * 100).toFixed(0) + '%', how(kept));
}
/** A block of the Spire, tried by hunters of the level it is built for, each in a different week. */
function spireRate(b: number, level: number, shape?: Dungeon) {
  const key = rankFor(level).key;
  const grade: Rank = key === 'N' ? 'S' : key;
  let c = 0, n = 0;
  for (let h = 0; h < HUNTERS; h++) {
    const s = typicalHunter(level, grade, `spire|${b}|${shape?.id ?? ''}|${h}`);
    // Weeks from the Monday the newest Gates may lend the Spire their shape (`Dungeon.since`).
    const now = Date.UTC(2027, 0, 4 + h * 7, 12);
    const season = seasonOf(dayKey(now));
    const p = project(s, shape ? blockFrom(season, b, shape) : spireBlock(season, b), RUNS, now);
    c += p.cleared; n += p.runs;
  }
  return c / n;
}


// The gates are done; the Spire comes second, in two passes. First each gate's creatures, as a block
// at the middle of their grade, with no level scaling at all.
SPIRE_TUNE.length = 0;
for (const k of Object.keys(BLOCK_TUNE)) delete BLOCK_TUNE[k];
for (const g of ALL_DUNGEONS) {
  const b = blockOf(LEVELS[g.rank as Rank][1]);
  const kept = tune(OLD_BLOCK[g.id], (v) => { BLOCK_TUNE[g.id] = v; }, () => spireRate(b, builtFor(b), g), TARGET, 0.2, 5);
  console.log('BLOCK', g.id, g.rank, BLOCK_TUNE[g.id], (spireRate(b, builtFor(b), g) * 100).toFixed(0) + '%', how(kept), g.name);
}
// Then every block up to the top floor, across the weeks, for the level its floors are built for.
for (let b = 0; b < SPIRE_TOP / BLOCK; b++) {
  const level = builtFor(b);
  const kept = tune(OLD_SPIRE[b], (v) => { SPIRE_TUNE[b] = v; }, () => spireRate(b, level), TARGET, 0.2, 5);
  console.log('SPIRE', `floors ${b * BLOCK + 1}-${(b + 1) * BLOCK}`, `level ${level}`, SPIRE_TUNE[b], (spireRate(b, level) * 100).toFixed(0) + '%', how(kept));
}

// Ascension last: each level, so a hunter who keeps up, in the middle of a grade that proves levels, clears its target.
// Every gate of each such grade, each tried by hunters on different days: about two dozen in all, however few the grades.
const ASC_GRADES = RANKS.slice(RANKS.indexOf(ASCENSION_FROM));
const ASC_GATES = ASC_GRADES.flatMap((g) => ALL_DUNGEONS.filter((d) => d.rank === g));
const ASC_HUNTERS = Math.max(3, Math.round(24 / ASC_GATES.length));
function ascensionRate(level: number) {
  let c = 0, n = 0;
  for (const d of ASC_GATES) for (let h = 0; h < ASC_HUNTERS; h++) {
    const s = keptUpHunter(LEVELS[d.rank as Rank][1], d.rank as Rank, `asc|${d.id}|${h}`);
    s.ascension.unlocked = s.ascension.level = level;
    // A hunter who has opened a level holds a mark for every level below it, set as the System would.
    setAllBySystem(s);
    const p = project(s, d, 8, Date.UTC(2026, 2, 1 + h * 9, 12));
    c += p.cleared; n += p.runs;
  }
  return c / n;
}
/** The least each Ascension level adds to the one below. */
const ASCENSION_STEP = 0.02;
ASCENSION_TUNE.length = 0;
console.log('ASCENSION level 0, kept-up hunter', (ascensionRate(0) * 100).toFixed(0) + '%');
for (let L = 1; L <= ASCENSION_RULED; L++) {
  let kept = tune(OLD_ASCENSION[L - 1], (v) => { ASCENSION_TUNE[L - 1] = v; }, () => ascensionRate(L), ASCENSION_TARGET(L), 0.5, 8);
  // Every level's foes are stronger than the last's, as its first rule says: a level whose own rule weighs more than a
  // step of the target is held a step above the one below, and clears a little under its target.
  const floor = L > 1 ? Math.round((ASCENSION_TUNE[L - 2] + ASCENSION_STEP) * 100) / 100 : 1;
  if (ASCENSION_TUNE[L - 1] < floor) { ASCENSION_TUNE[L - 1] = floor; if (kept) { held--; tuned++; } kept = false; }
  console.log('ASCENSION level', L, ASCENSION_TUNE[L - 1], (ascensionRate(L) * 100).toFixed(0) + '%', 'target', (ASCENSION_TARGET(L) * 100).toFixed(0) + '%', how(kept));
}

// The Trial at each level it proves, so a hunter who keeps up wins it about half the time.
const TRIAL_TARGET = 0.5;
const TRIAL_HUNTERS = Math.max(4, Math.round(16 / ASC_GRADES.length));
function trialRate(level: number) {
  let c = 0, n = 0;
  for (const g of ASC_GRADES) for (let h = 0; h < TRIAL_HUNTERS; h++) {
    const s = keptUpHunter(LEVELS[g][1], g, `trial|${g}|${h}`);
    s.ascension.unlocked = level;
    setAllBySystem(s);
    const p = project(s, trialDungeon(g, level), 8, Date.UTC(2026, 3, 1 + h * 5, 12));
    c += p.cleared; n += p.runs;
  }
  return c / n;
}
TRIAL_TUNE.length = 0;
for (let L = 0; L < ASCENSION_RULED; L++) {
  const kept = tune(OLD_TRIAL[L], (v) => { TRIAL_TUNE[L] = v; }, () => trialRate(L), TRIAL_TARGET, 0.1, 6);
  console.log('TRIAL proving', L, TRIAL_TUNE[L], (trialRate(L) * 100).toFixed(0) + '%', how(kept));
}

const rows = (o: Record<string, unknown>) => Object.entries(o).map(([k, v]) => `  '${k}': ${JSON.stringify(v)},`).join('\n');
writeFileSync(TUNE_FILE,
  `// Per-gate difficulty multipliers on enemy health and attack, written by \`npm run calibrate\`.\n// Each is set by a typical hunter in the middle of the gate's grade (GATE_AIM in scripts/calibrate.ts).\nexport const GATE_TUNE: Record<string, number> = {\n${rows(out)}\n};\n`
  + `// What a Gate's usual day asks of the hunters who weigh its days, and each grade's typical party (\`core/weigh.ts\`).\n`
  + `export const GATE_USUAL: Record<string, number> = {\n${rows(GATE_USUAL)}\n};\n`
  + `export const GRADE_USUAL: Record<string, { hp: number; atk: number; sent: number; sentHp: number; sentAtk: number }> = {\n${rows(GRADE_USUAL)}\n};\n`
  + `// The Spire, written by the same run. A block takes the shape of one gate a week: BLOCK_TUNE sets each gate's\n// creatures so a block of them at the middle of their grade is cleared about as often, and SPIRE_TUNE then\n// sets block b so a hunter of the level of its middle floor does.\n`
  + `export const BLOCK_TUNE: Record<string, number> = {\n${Object.entries(BLOCK_TUNE).map(([k, v]) => `  '${k}': ${v},`).join('\n')}\n};\n`
  + `export const SPIRE_TUNE: number[] = [${SPIRE_TUNE.join(', ')}];\n`
  + `// Ascension: how much stronger every foe is at each level from 1 up, so a hunter who keeps up clears its target, each above the last.\n`
  + `export const ASCENSION_TUNE: number[] = [${ASCENSION_TUNE.join(', ')}];\n`
  + `// Red Gates: how much stronger every foe is, by grade, so a hunter who keeps up clears them at \`RED_AIM\` (scripts/calibrate.ts).\n`
  + `export const RED_TUNE: Record<string, number> = {\n${rows(RED_TUNE)}\n};\n`
  + `// The Trial at each level from 0 up: tuned so a hunter who keeps up wins it about half the time.\n`
  + `export const TRIAL_TUNE: number[] = [${TRIAL_TUNE.join(', ')}];\n`);

console.log(`\n${FULL ? 'Every tuning tuned afresh (--all).' : `Held ${held} of ${held + tuned} tunings: their clear rates sat within ${Math.round(HOLD * 100)} points of target. Tuned ${tuned}.`}`);
console.log('\n' + describeTune(before, parseTune(readFileSync(TUNE_FILE, 'utf8')), 'before', 'after'));
