/** What a Gate's creatures fight at besides their tuning: the day's weight, and what they answer a party with. */
import { describe, expect, it } from 'vitest';
import { ALL_DUNGEONS, allies, dungeonById, PRACTICE_GATE } from '@/core/gates';
import * as raid from '@/core/raid';
import * as rift from '@/core/rift';
import { defaults } from '@/core/save';
import { autoEngrave } from '@/core/engravings';
import { upgradeStep, worn } from '@/core/gear';
import { autoTemper } from '@/core/temper';
import { blockOf, seasonOf, spireBlock } from '@/core/spire';
import * as trial from '@/core/trial';
import type { Rank, Save } from '@/core/types';
import { dayKey } from '@/core/util';
import { ANSWER, answerOf, EVEN, evenOf, warm } from '@/core/weigh';
import { GATE_TUNE, GATE_USUAL, GRADE_USUAL } from '@/data/gatetune';
import { keptUpHunter, LEVELS, typicalHunter } from '../scripts/hunters';
import { toBoss } from './walk';

const now = Date.UTC(2027, 1, 3, 12);
const day = dayKey(now);
const GRADES: Rank[] = ['D', 'C', 'B', 'A', 'S'];
const gates = (g: Rank) => ALL_DUNGEONS.filter((d) => d.rank === g);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('the odds across a grade', () => {
  /** The clear rate of a hunter of each kind over a grade's Gates, each on a day of its own, the same for all of them. */
  const rate = (make: typeof typicalHunter, level: number, g: Rank) => mean(Array.from({ length: g === 'S' ? 18 : 24 }, (_, i) => {
    const d = gates(g)[i % gates(g).length];
    return raid.project(make(level, g, `odds|${i * 7}`), d, 9, now + i * 5 * 864e5).rate;
  }));
  for (const g of GRADES) it(`${g}: opens winnable, rises, and pays a hunter who keeps up`, () => {
    const [floor, mid, top] = LEVELS[g].map((l) => rate(typicalHunter, l, g));
    const kept = rate(keptUpHunter, LEVELS[g][1], g);
    const seen = `${g}: floor ${floor.toFixed(2)}, middle ${mid.toFixed(2)}, top ${top.toFixed(2)}, kept up ${kept.toFixed(2)}`;
    // Wide of the targets by what so few runs swing: `npm run calibrate` and `npm run balance` read them closely.
    expect(floor, seen).toBeGreaterThan(0.45);
    expect(mid, seen).toBeGreaterThan(0.55);
    expect(mid, seen).toBeLessThan(0.95);
    expect(top, seen).toBeGreaterThan(floor);
    expect(kept, seen).toBeGreaterThan(mid);
  });
});

describe('the day’s weight', () => {
  it('reads the Gate and the day alone, and is the same however it is worked out', () => {
    const d = dungeonById('DNG-015')!;
    const other = '2027-05-04';
    let n = 0;
    while (!warm(d, other, 4)) n++;
    expect(n).toBeGreaterThan(2);
    const v = evenOf(d, other);
    expect(v).toBeGreaterThanOrEqual(Math.floor(Math.exp(-EVEN.most) * 100) / 100);
    expect(v).toBeLessThanOrEqual(Math.ceil(Math.exp(EVEN.most) * 100) / 100);
    for (const s of [typicalHunter(20, 'C', 'a'), keptUpHunter(34, 'C', 'b')]) expect(raid.project(s, d, 1, Date.parse(`${other}T09:00:00`)).even).toBe(v);
  });

  it('days still differ, and a Gate’s usual day weighs about nothing', () => {
    const vs = gates('B').slice(0, 12).map((d, i) => evenOf(d, dayKey(now + i * 864e5)));
    expect(new Set(vs).size).toBeGreaterThan(4);
    expect(Math.abs(Math.log(mean(vs)))).toBeLessThan(0.12);
  });

  it('steadies a Gate from day to day: nothing swings from sure to lost for one hunter', () => {
    const RUNS = 12;
    const sds = (['D', 'B'] as Rank[]).map((g) => {
      const vs = gates(g).slice(0, 4).map((d, i) => {
        const s = typicalHunter(LEVELS[g][1], g, `swing|${i}`);
        const r = Array.from({ length: 6 }, (_, k) => raid.project(s, d, RUNS, now + k * 3 * 864e5).rate);
        const m = mean(r);
        // The variance over days, less what so few runs would show of their own.
        return r.reduce((t, x) => t + (x - m) ** 2, 0) / (r.length - 1) - m * (1 - m) / RUNS;
      });
      return Math.sqrt(Math.max(0, mean(vs)));
    });
    for (const sd of sds) expect(sd).toBeLessThan(0.25);
  });

  it('a tower, a Trial and the Practice Gate weigh nothing', () => {
    expect(evenOf(PRACTICE_GATE, day)).toBe(1);
    expect(evenOf(trial.trialDungeon('B', 0), day)).toBe(1);
    expect(evenOf(spireBlock(seasonOf(day), blockOf(30)), day)).toBe(1);
  });

  it('a Rift weighs the same for every hunter, and answers none', () => {
    const d = rift.riftDungeon(day, 'B');
    const [a, b] = [typicalHunter(35, 'B', 'r1'), keptUpHunter(49, 'B', 'r2')].map((s) => raid.project(s, d, 1, now));
    expect(a.even).toBe(b.even);
    expect([a.answer, b.answer]).toEqual([0, 0]);
  });
});

describe('what a Gate answers a party with', () => {
  it('every Gate and grade is measured', () => {
    for (const d of ALL_DUNGEONS) expect(GATE_USUAL[d.id], d.id).toBeGreaterThan(0);
    for (const g of GRADES) expect(GRADE_USUAL[g].hp).toBeGreaterThan(0);
  });

  it('is about nothing for a typical party, a share of more Attack for a strong one, less for a weak one, and nobody’s at E', () => {
    for (const g of GRADES) {
      const d = gates(g)[0];
      const typical = mean([0, 1, 2, 3, 4, 5].map((i) => answerOf(typicalHunter(LEVELS[g][1], g, `ans|${i * 7}`), d, now)));
      expect(Math.abs(typical), g).toBeLessThan(0.15);
      expect(answerOf(keptUpHunter(LEVELS[g][1], g, 'ans'), d, now), g).toBeGreaterThan(typical);
      expect(mean([0, 1, 2, 3, 4, 5].map((i) => answerOf(typicalHunter(LEVELS[g][0], g, `ans|${i * 7}`), d, now))), g).toBeLessThan(typical);
    }
    expect(answerOf(keptUpHunter(9, 'E', 'ans'), gates('E')[0], now)).toBe(0);
    expect(answerOf(defaults(), PRACTICE_GATE, now)).toBe(0);
  });

  it('stops at its most: a Gate far below the hunter stays far below them', () => {
    const cap = Math.exp(ANSWER.most * ANSWER.over.D) - 1;
    expect(answerOf(keptUpHunter(100, 'S', 'far'), gates('D')[0], now)).toBeLessThanOrEqual(Math.round(cap * 100) / 100);
    expect(raid.project(keptUpHunter(85, 'S', 'far'), gates('D')[0], 20, now).rate).toBe(1);
  });

  it('is fixed as the run walks in, and a run opened before it keeps neither', () => {
    const s = keptUpHunter(42, 'B', 'frozen');
    const d = gates('B')[1];
    const shown = raid.project(s, d, 1, now);
    const run = raid.begin(s, d, now);
    expect(run.answer).toBe(shown.answer);
    expect(run.even ?? 1).toBe(shown.even);
    toBoss(d, run);
    const atk = () => raid.resume(s, d, run, now).ch.log.length;
    const was = atk();
    s.shadows.squad = [];
    expect(raid.weightOf(run).answer).toBe(shown.answer);
    expect(atk()).toBe(was);
    expect(raid.weightOf({ ...run, even: undefined, answer: undefined })).toEqual({});
  });
});

describe('growth is always worth having', () => {
  const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
  /** What a hunter gains, each on a typical hunter: levels, gear upgraded, engraved and tempered, a Shadow deployed, a squad, and it raised. */
  const steps: Record<string, (s: Save, kept: Save) => void> = {
    'gear upgraded': (s) => upgraded(s),
    'gear engraved and tempered': (s) => { upgraded(s); autoEngrave(s); autoTemper(s); },
    'one new Shadow': (s, k) => deploy(s, k, 1, 0),
    'a full squad, new': (s, k) => deploy(s, k, 9, 0),
    'a full squad, raised': (s, k) => deploy(s, k, 9, 2),
  };
  function upgraded(s: Save) { for (const it of worn(s)) { const i = s.items.indexOf(it); for (let k = 0; k < 20; k++) s.items[i] = upgradeStep(s.items[i]) ?? s.items[i]; } }
  function deploy(s: Save, k: Save, n: number, rank: number) {
    s.shadows = copy(k.shadows);
    s.shadows.squad = s.shadows.squad.slice(0, n);
    if (!rank) for (const sh of s.shadows.army) { sh.rank = 0; sh.xp = 0; }
  }
  // At the floor of a grade the Gate is soft on the hunter, and at its middle it begins to answer: across nothing, both ways.
  for (const g of GRADES) for (const at of [0, 1]) it(`${g} at Level ${LEVELS[g][at]}: no upgrade and no Shadow lowers the odds`, () => {
    const n = g === 'S' ? 10 : 14;
    const of = (step: (s: Save, kept: Save) => void, more = 0) => mean(Array.from({ length: n }, (_, i) => {
      const level = LEVELS[g][at] + more;
      const s = typicalHunter(level, g, `grow|${i * 7}`);
      step(s, keptUpHunter(level, g, `grow|${i * 7}`));
      return raid.project(s, gates(g)[i % gates(g).length], 5, now + i * 864e5).rate;
    }));
    const was = of(() => {});
    const after = Object.entries(steps).map(([name, step]) => ({ name, rate: of(step) }));
    // So few runs swing one step by a few points either way; all of them together, and the squad raised, must show.
    for (const x of after) expect(x.rate, `${x.name}, from ${was.toFixed(2)}`).toBeGreaterThanOrEqual(was - 0.12);
    expect(mean(after.map((x) => x.rate)), `from ${was.toFixed(2)}`).toBeGreaterThan(was);
    expect(after[after.length - 1].rate, `raised, from ${was.toFixed(2)}`).toBeGreaterThan(was + 0.04);
  });

  it('is answered on Attack alone, never HP', () => {
    for (const g of GRADES) {
      const d = gates(g)[2];
      const [met, plain] = [{ answer: 0.2 }, {}].map((w) => raid.foeReadout(d, d.boss, 'boss', 0, [], w));
      expect(met.hp).toBe(plain.hp);
      expect(met.attack).toBeGreaterThan(plain.attack);
    }
  });

  /** The strength, in log, at which hunters of a kind clear a grade's Gates as often as not. */
  const strength = (make: typeof typicalHunter, g: Rank) => {
    let x = 0.2;
    const n = 70;
    const hunters = Array.from({ length: 6 }, (_, i) => make(LEVELS[g][1], g, `half|${i * 7}`));
    for (let i = 0; i < n; i++) {
      const d = gates(g)[i % gates(g).length];
      x += (raid.project(hunters[i % 6], { ...d, scale: GATE_TUNE[d.id] * Math.exp(x) }, 1, now + (i % 24) * 864e5).cleared ? 1 : -1) * 0.5 / (i + 4);
    }
    return x;
  };
  for (const g of ['B', 'S'] as Rank[]) it(`${g}: takes back at most about half of what a strong party has over a typical one`, () => {
    const was = { ...ANSWER.over };
    const typical = strength(typicalHunter, g);
    const net = strength(keptUpHunter, g) - typical;
    ANSWER.over[g] = 0;
    const raw = strength(keptUpHunter, g) - typical;
    Object.assign(ANSWER.over, was);
    const taken = 1 - net / raw;
    expect(taken, `raw ${raw.toFixed(2)}, net ${net.toFixed(2)}`).toBeGreaterThan(0.2);
    expect(taken, `raw ${raw.toFixed(2)}, net ${net.toFixed(2)}`).toBeLessThan(0.7);
  });
});

describe('the hunters sent', () => {
  it('from D up, one a grade above who holds the front, and the rest of the grade: no day is decided by who came', () => {
    for (const g of GRADES) for (let k = 0; k < 6; k++) {
      const party = allies(gates(g)[k % gates(g).length], dayKey(now + k * 864e5), g);
      const above = g === 'S' ? 'S' : GRADES[GRADES.indexOf(g) + 1];
      expect(party[0].rank).toBe(above);
      expect(['Brute', 'Guardian']).toContain(party[0].role);
      for (const a of party.slice(1)) expect(a.rank).toBe(g);
    }
  });
});
