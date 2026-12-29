/** Red Gates: who may take one, what the run keeps, what it pays, and that nothing gained lowers its odds. */
import { describe, expect, it } from 'vitest';
import { ALL_DUNGEONS, dungeonById, PRACTICE_GATE } from '@/core/gates';
import { opens } from '@/core/opens';
import * as raid from '@/core/raid';
import * as red from '@/core/red';
import { riftFor } from '@/core/rift';
import { blockOf, seasonOf, spireBlock } from '@/core/spire';
import { trialDungeon } from '@/core/trial';
import type { Save } from '@/core/types';
import { dayKey } from '@/core/util';
import { RED_TUNE } from '@/data/gatetune';
import { RED_PAY } from '@/data/red';
import { HOLLOW_THRONE } from '@/data/special';
import { keptUpHunter, typicalHunter } from '../scripts/hunters';
import { walk } from './walk';

const now = Date.UTC(2027, 1, 3, 12);
const day = dayKey(now);
const B = dungeonById('DNG-029')!;
const clone = (s: Save): Save => JSON.parse(JSON.stringify(s));

describe('Red Gates', () => {
  it('open at B-Rank, for the board’s Gates of B-Rank and up alone', () => {
    const low = typicalHunter(30, 'C', 'low'), s = typicalHunter(42, 'B', 'b');
    expect(opens(low, 'red')).toBe(false);
    expect(red.canRed(low, B)).toBe(false);
    expect(opens(s, 'red')).toBe(true);
    for (const d of ALL_DUNGEONS) expect(red.canRed(s, d), d.id).toBe(['B', 'A', 'S'].includes(d.rank));
    for (const d of [PRACTICE_GATE, HOLLOW_THRONE, trialDungeon('S', 2), riftFor(s, day), spireBlock(seasonOf(day), blockOf(60))]) expect(red.canRed(s, d), d.id).toBe(false);
    // What is not red cannot be made so by asking.
    expect(raid.begin(clone(s), riftFor(s, day), now, [], true).red).toBeUndefined();
    expect(raid.project(low, B, 1, now, [], true).red).toBe(false);
  });

  it('is fixed as the run walks in, and its creatures are its grade’s share stronger', () => {
    const s = keptUpHunter(42, 'B', 'in');
    const plain = clone(s), hot = clone(s);
    raid.begin(plain, B, now);
    const run = raid.begin(hot, B, now, [], true);
    expect(plain.gates.raid!.red).toBeUndefined();
    expect(run.red).toBe(true);
    expect(run.answer).toBeUndefined();
    const at = (w: raid.Weight) => raid.foeReadout(B, B.boss, 'boss', 0, [], w).hp;
    expect(at(raid.weightOf(run)) / at({ even: run.even })).toBeCloseTo(RED_TUNE.B, 1);
    expect(RED_TUNE.B).toBeGreaterThan(1.05);
    expect(raid.project(s, B, 1, now, [], true)).toMatchObject({ red: true, answer: 0 });
  });

  it('pays its share more, and is kept once cleared', () => {
    const s = keptUpHunter(49, 'A', 'pay');
    s.gates.cleared.push(B.id);
    const pay = (hot: boolean) => {
      const x = clone(s);
      const run = raid.begin(x, B, now, [], hot);
      run.path = ['boss'];
      const res = raid.finish(x, B, run, 'cleared', now);
      return { res, x };
    };
    const a = pay(false), b = pay(true);
    expect(b.res.shards / a.res.shards).toBeCloseTo(RED_PAY.shards, 1);
    expect(b.res.xp!.gained / a.res.xp!.gained).toBeCloseTo(RED_PAY.xp, 1);
    expect(a.x.gates.red).toEqual([]);
    expect(b.x.gates.red).toEqual([B.id]);
    expect(red.redCleared(b.x, B)).toBe(true);
    // Carried out, it is not cleared.
    const y = clone(s);
    raid.finish(y, B, raid.begin(y, B, now, [], true), 'defeated', now);
    expect(red.redCleared(y, B)).toBe(false);
  });

  it('is walked to its end as the brief played it', () => {
    const s = keptUpHunter(49, 'A', 'walked');
    const run = raid.begin(s, B, now, [], true);
    const { won } = walk(s, B, now);
    expect(raid.finish(s, B, run, won ? 'cleared' : 'defeated', now).outcome).toBe(won ? 'cleared' : 'defeated');
  });

  it('is harder than the Gate, and every step a hunter takes is worth it there', () => {
    const rate = (make: (i: number) => Save, hot: boolean) => Array.from({ length: 16 }, (_, i) => raid.project(make(i), ALL_DUNGEONS.filter((d) => d.rank === 'B')[i % 14], 8, now + i * 3 * 864e5, [], hot).rate).reduce((x, y) => x + y, 0) / 16;
    const kept = (l: number) => (i: number) => keptUpHunter(l, 'B', `red|${i}`);
    const typical = rate((i) => typicalHunter(42, 'B', `red|${i}`), true);
    const bare = rate((i) => { const s = kept(42)(i); s.shadows.squad = []; return s; }, true);
    const mid = rate(kept(42), true), top = rate(kept(49), true);
    expect(typical).toBeLessThan(0.3);
    expect(bare).toBeLessThan(mid);
    expect(mid).toBeLessThan(rate(kept(42), false));
    expect(top).toBeGreaterThanOrEqual(mid);
  });
});
