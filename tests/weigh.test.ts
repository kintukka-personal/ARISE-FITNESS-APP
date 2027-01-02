/** What a Gate's creatures fight at besides their tuning: the day's weight, and what they answer a party with. */
import { describe, expect, it } from 'vitest';
import { ALL_DUNGEONS, allies, dungeonById, PRACTICE_GATE } from '@/core/gates';
import * as raid from '@/core/raid';
import * as rift from '@/core/rift';
import * as shadows from '@/core/shadows';
import { defaults } from '@/core/save';
import { autoEngrave } from '@/core/engravings';
import { upgradeStep, worn } from '@/core/gear';
import { autoTemper } from '@/core/temper';
import { blockOf, seasonOf, spireBlock } from '@/core/spire';
import * as trial from '@/core/trial';
import type { Rank, Save } from '@/core/types';
import { dayKey } from '@/core/util';
import { ANSWER, answerOf, EVEN, evenOf, warm } from '@/core/weigh';
import { GATE_USUAL, GRADE_USUAL } from '@/data/gatetune';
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

  it('never rises to meet a strong party, whatever they have built', () => {
    for (const g of GRADES) for (const d of gates(g).slice(0, 4)) {
      for (const level of LEVELS[g]) expect(answerOf(keptUpHunter(level, g, `strong|${d.id}`), d, now), `${g} ${d.id}`).toBeLessThanOrEqual(0);
      expect(answerOf(keptUpHunter(100, 'S', 'far'), d, now), `${g} ${d.id}, far ahead`).toBe(0);
    }
    expect(raid.project(keptUpHunter(85, 'S', 'far'), gates('D')[0], 20, now).rate).toBe(1);
  });

  it('is softest on the weakest, and nobody’s at E', () => {
    for (const g of GRADES) {
      const d = gates(g)[0];
      const of = (i: number) => mean([0, 1, 2, 3, 4, 5].map((k) => answerOf(typicalHunter(LEVELS[g][i], g, `ans|${k * 7}`), d, now)));
      expect(of(0), g).toBeLessThan(of(1));
      expect(of(1), g).toBeGreaterThan(-0.15);
      expect(of(0), g).toBeGreaterThanOrEqual(-ANSWER.most);
    }
    expect(answerOf(typicalHunter(1, 'E', 'ans'), gates('E')[0], now)).toBe(0);
    expect(answerOf(defaults(), PRACTICE_GATE, now)).toBe(0);
  });

  it('is fixed as the run walks in, and a run opened before it keeps neither', () => {
    const d = gates('B')[1];
    // One weak enough to be softened for.
    const s = Array.from({ length: 12 }, (_, i) => typicalHunter(LEVELS.B[0], 'B', `frozen|${i}`)).find((x) => answerOf(x, d, now) < 0)!;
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
  /** What a typical hunter can gain next, each on top of all they have: gear upgraded, engraved and tempered, a Shadow raised, a better one in its place, a squad a step ahead, and their own raised. */
  const steps: Record<string, (s: Save, kept: Save) => void> = {
    'gear upgraded': (s) => upgraded(s),
    'gear engraved and tempered': (s) => { upgraded(s); autoEngrave(s); autoTemper(s); },
    'one Shadow raised': (s) => raised(s, 1),
    'a better Shadow for the weakest': (s, k) => better(s, k),
    'a better squad': (s, k) => { s.shadows = copy(k.shadows); s.hunter.missions = copy(k.hunter.missions); },
    'the squad raised two ranks': (s) => { raised(s, 9); raised(s, 9); },
  };
  function upgraded(s: Save) { for (const it of worn(s)) { const i = s.items.indexOf(it); for (let k = 0; k < 20; k++) s.items[i] = upgradeStep(s.items[i]) ?? s.items[i]; } }
  function raised(s: Save, n: number) { for (const sh of shadows.squad(s).slice(0, n)) shadows.raise(sh, shadows.rankIndex(sh) + 1); }
  function better(s: Save, k: Save) {
    const has = new Set(s.shadows.army.map((x) => x.enemyId));
    const best = copy(shadows.squad(k)).filter((x) => !has.has(x.enemyId)).sort((a, b) => shadows.power(b) - shadows.power(a))[0];
    const worst = shadows.squad(s).slice().sort((a, b) => shadows.power(a) - shadows.power(b))[0];
    if (!best || !worst || shadows.power(best) <= shadows.power(worst)) return;
    s.shadows.army = s.shadows.army.map((x) => (x.id === worst.id ? best : x));
    s.shadows.squad = s.shadows.squad.map((id) => (id === worst.id ? best.id : id));
  }
  // At the floor of a grade the Gate is soft on the hunter, and less so as they grow: even there, growing pays.
  for (const g of GRADES) for (const at of [0, 1]) it(`${g} at Level ${LEVELS[g][at]}: no upgrade and no Shadow lowers the odds`, () => {
    // D's gains are its smallest and its fights the shortest to play: enough hunters that the noise is smaller than they are.
    const n = g === 'S' || g === 'A' ? 16 : g === 'D' ? 112 : 28;
    const of = (step: (s: Save, kept: Save) => void) => mean(Array.from({ length: n }, (_, i) => {
      const level = LEVELS[g][at];
      const s = typicalHunter(level, g, `grow|${i * 7}`);
      step(s, keptUpHunter(level, g, `grow|${i * 7}`));
      return raid.project(s, gates(g)[i % gates(g).length], 6, now + i * 864e5).rate;
    }));
    const was = of(() => {});
    const after = Object.entries(steps).map(([name, step]) => ({ name, rate: of(step) }));
    const seen = `from ${was.toFixed(2)}: ${after.map((x) => `${x.name} ${x.rate.toFixed(2)}`).join(', ')}`;
    // So few runs swing one step by a few points either way; all of them together, and the better of the two things a squad can gain, must show.
    for (const x of after) expect(x.rate, `${x.name}, ${seen}`).toBeGreaterThanOrEqual(was - 0.12);
    expect(mean(after.map((x) => x.rate)), seen).toBeGreaterThan(was);
    expect(Math.max(...after.slice(-2).map((x) => x.rate)), seen).toBeGreaterThan(Math.min(0.97, was + 0.04));
  });

  it('a first Shadow is worth having too, and a squad more', () => {
    for (const g of ['D', 'C', 'B'] as Rank[]) {
      const of = (keep: number) => mean(Array.from({ length: 14 }, (_, i) => {
        const s = typicalHunter(LEVELS[g][1], g, `first|${i}`);
        s.shadows.squad = s.shadows.squad.slice(0, keep);
        return raid.project(s, gates(g)[i % gates(g).length], 6, now + i * 864e5).rate;
      }));
      const [none, all] = [of(0), of(9)];
      expect(all, `${g}: none ${none.toFixed(2)}, the squad ${all.toFixed(2)}`).toBeGreaterThan(none);
    }
  });

  it('is answered on Attack alone, never HP', () => {
    for (const g of GRADES) {
      const d = gates(g)[2];
      const [met, plain] = [{ answer: -0.2 }, {}].map((w) => raid.foeReadout(d, d.boss, 'boss', 0, [], w));
      expect(met.hp).toBe(plain.hp);
      expect(met.attack).toBeLessThan(plain.attack);
    }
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
