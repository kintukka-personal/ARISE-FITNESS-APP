/** Fodder and hordes: who fills out a Gate's fights, what one of them is, and what a crowd does to a fight. */
import { describe, expect, it } from 'vitest';
import { battle, reachOf, Unit, type Ev, type UnitSpec } from '@/core/combat';
import { ALL_DUNGEONS, dungeonById, enemyById, isPractice, PRACTICE_GATE, rankIdx } from '@/core/gates';
import { build, chamberOf, LAYOUT, mapSeed, systemRoad, threatOf } from '@/core/map';
import * as raid from '@/core/raid';
import { riftFor } from '@/core/rift';
import { blockOf, seasonOf, spireBlock } from '@/core/spire';
import { trialDungeon } from '@/core/trial';
import type { Dungeon, Rank } from '@/core/types';
import { RANKS } from '@/core/types';
import { dayKey, rng } from '@/core/util';
import { ASSOC } from '@/data/association';
import { FODDER, HORDE } from '@/data/horde';
import { CLASS_SKILLS } from '@/data/abilities';
import { NODES } from '@/data/tree';
import { keptUpHunter, LEVELS, typicalHunter } from '../scripts/hunters';
import { walk } from './walk';

const now = Date.UTC(2027, 1, 3, 12);
const days = Array.from({ length: 5 }, (_, i) => dayKey(now + i * 864e5));
const gates = (g: Rank) => ALL_DUNGEONS.filter((d) => d.rank === g);
const drawn = (d: Dungeon, day: string) => build(d, mapSeed(d, day));

describe('fodder on the plans of labyrinth7', () => {
  it('fills every fight to what its grade holds, and never past the cap', () => {
    for (const d of ALL_DUNGEONS) for (const day of days) {
      const m = drawn(d, day);
      const [lo, hi] = FODDER.room[d.rank as Rank];
      for (const x of m.nodes.filter((y) => y.foes || y.fodder)) {
        const c = chamberOf(d, x);
        const usual = x.foes?.length ?? 0;
        expect(c.foes.length, `${d.id} ${x.id}`).toBeLessThanOrEqual(FODDER.cap);
        expect(c.fodder ?? 0).toBe(x.fodder?.length ?? 0);
        if (x.kind === 'fight' && !x.horde) {
          expect(c.foes.length, `${d.id} ${x.id}`).toBeGreaterThanOrEqual(lo);
          expect(c.foes.length, `${d.id} ${x.id}`).toBeLessThanOrEqual(Math.max(hi, usual));
        }
        if (x.kind === 'boss' || x.kind === 'elite') expect(c.fodder ?? 0).toBeLessThanOrEqual(FODDER.guard[d.rank as Rank]);
        // The same guest a level of Ascension brings still fits.
        expect(raid.chamberAt(d, x, 10).foes.length).toBeLessThanOrEqual(FODDER.cap);
        expect(threatOf(m)(x)).toMatchObject({ n: usual, fodder: x.fodder?.length ?? 0 });
      }
    }
  });

  it('comes from lower grades than the Gate, and none of it winds up; a horde’s leader is a grade above the rest', () => {
    for (const d of ALL_DUNGEONS) for (const x of drawn(d, days[0]).nodes) for (const [i, id] of (x.fodder ?? []).entries()) {
      const e = enemyById(id)!;
      expect(e.heavy, e.name).toBeFalsy();
      if (x.leader && i === 0) expect(rankIdx(e.rank), `${d.id} ${e.name}`).toBe(Math.max(...FODDER.from[d.rank as Rank].map(rankIdx)) + 1);
      else expect(FODDER.from[d.rank as Rank], `${d.id} ${e.name}`).toContain(e.rank);
      if (d.rank !== 'E' && !x.leader) expect(rankIdx(e.rank)).toBeLessThan(rankIdx(d.rank));
    }
  });

  it('a Gate’s own family fills it: goblins with goblins, the dead with the dead', () => {
    const share = (d: Dungeon, family: string) => { const all = days.flatMap((day) => drawn(d, day).nodes.flatMap((x) => x.fodder ?? [])); return all.filter((id) => enemyById(id)!.family === family).length / all.length; };
    for (const d of ALL_DUNGEONS.filter((x) => rankIdx(x.rank) > 0 && x.mobs.every((id) => enemyById(id)!.family === 'Undead'))) expect(share(d, 'Undead'), d.name).toBeGreaterThan(0.9);
    expect(share(dungeonById('DNG-004')!, 'Goblinoid')).toBe(1);
    expect(share(dungeonById('DNG-010')!, 'Goblinoid')).toBeGreaterThan(0.9);
  });

  it('a horde waits on the road from D-Rank, but never first; at E only off it, and never in the first job’s Gate', () => {
    for (const d of ALL_DUNGEONS) for (const day of days) {
      const m = drawn(d, day);
      const road = new Set(systemRoad(m));
      const hordes = m.nodes.filter((x) => x.horde);
      for (const x of hordes) {
        expect(x.threshold).toBeFalsy();
        const [lo, hi] = HORDE.size[d.rank as Rank];
        expect(x.fodder!.length).toBeGreaterThanOrEqual(lo);
        expect(x.fodder!.length).toBeLessThanOrEqual(hi);
        expect(chamberOf(d, x).label).toMatch(/Horde|Swarm|Growth|Mob/);
      }
      if (d.rank === 'E') expect(hordes.some((x) => road.has(x.id))).toBe(false);
      else if (m.nodes.some((x) => x.kind === 'fight' && !x.threshold && road.has(x.id))) expect(hordes.filter((x) => road.has(x.id))).toHaveLength(1);
      expect(hordes.length).toBeLessThanOrEqual(2);
      if (d.id === ASSOC.first.gate) expect(hordes).toHaveLength(0);
    }
  });

  it('is drawn apart: the plan and the usual pack are the last plans’ own, and those keep none', () => {
    for (const d of ALL_DUNGEONS) {
      const was = build(d, mapSeed(d, days[0]), 'labyrinth6'), m = drawn(d, days[0]);
      expect(m.nodes.map((x) => [x.id, x.kind, x.next, x.event, x.trap])).toEqual(was.nodes.map((x) => [x.id, x.kind, x.next, x.event, x.trap]));
      for (const x of m.nodes) {
        expect(was.byId[x.id].fodder).toBeUndefined();
        if (!x.horde) expect(x.foes).toEqual(was.byId[x.id].foes);
      }
    }
    const s = typicalHunter(27, 'C', 'held');
    const run = raid.begin(s, dungeonById('DNG-015')!, now);
    expect(run.layout).toBe(LAYOUT);
    run.layout = 'labyrinth6';
    expect(raid.mapOf(dungeonById('DNG-015')!, run).nodes.some((x) => x.fodder)).toBe(false);
  });

  it('reaches the Rift and the Spire, and never the Practice Gate or a Trial', () => {
    const has = (d: Dungeon) => drawn(d, days[0]).nodes.some((x) => x.fodder);
    expect(isPractice(PRACTICE_GATE) && has(PRACTICE_GATE)).toBe(false);
    expect(has(trialDungeon('S', 3))).toBe(false);
    expect(has(riftFor(typicalHunter(42, 'B', 'r'), days[0]))).toBe(true);
    expect(has(spireBlock(seasonOf(days[0]), blockOf(LEVELS.B[1])))).toBe(true);
  });
});

describe('a crowd in a fight', () => {
  const d = dungeonById('DNG-044')!;
  const room = (horde: boolean) => { for (const day of days) { const x = drawn(d, day).nodes.find((y) => y.kind === 'fight' && !!y.horde === horde && (y.fodder?.length ?? 0) > 3); if (x) return x; } throw new Error('none'); };
  const specs = raid.partySpecs(typicalHunter(60, 'A', 'crowd'), d, days[0], undefined, now);
  const open = (horde: boolean, sp: UnitSpec[] = specs, seed = 'x') => { const x = room(horde); return raid.openChamber(d, seed, x.n, raid.buildParty(sp), chamberOf(d, x), { manual: true }); };

  it('one is weak beside the usual creature, has no behaviour, and is marked on the roster', () => {
    const f = open(false);
    const foes = f.roster.filter((u) => u.side === 'e');
    const weak = foes.filter((u) => u.fodder), usual = foes.filter((u) => !u.fodder);
    expect(weak.length).toBeGreaterThan(3);
    for (const u of weak) {
      expect(u.tricks).toBeUndefined();
      expect(u.cond).toBeUndefined();
      expect(u.mx).toBeLessThan(Math.min(...usual.map((x) => x.mx)) / 3);
    }
  });

  it('acts once a round, all together, each doing what it showed', () => {
    for (const horde of [false, true]) {
      const f = open(horde, specs, `v${horde}`);
      while (f.turn) f.play({ use: 'Guard' });
      const weak = new Set(f.roster.filter((u) => u.fodder).map((u) => u.uid));
      let round: Ev[] = [];
      const rounds: Ev[][] = [];
      for (const e of f.log) { if (e.t === 'round') rounds.push(round = []); round.push(e); }
      for (const r of rounds) {
        const acts = r.filter((e) => (e.t === 'hit' || e.t === 'miss') && weak.has(e.a)) as { a: string }[];
        expect(new Set(acts.map((e) => e.a)).size).toBe(acts.length);
        const at = r.map((e, i) => ((e.t === 'hit' || e.t === 'miss') && weak.has(e.a) ? i : -1)).filter((i) => i >= 0);
        // Nobody else acts between them.
        if (at.length) expect(r.slice(at[0], at[at.length - 1]).some((e) => (e.t === 'hit' || e.t === 'miss') && !weak.has(e.a))).toBe(false);
        const volley = r.filter((e) => e.t === 'volley') as { us: string[] }[];
        expect(volley.length).toBeLessThanOrEqual(1);
        if (acts.length > 1) for (const a of acts) expect(volley[0].us).toContain(a.a);
      }
      // A horde comes on right behind the hunter in the first round.
      if (horde) expect(((rounds[0].find((e) => e.t === 'hit' || e.t === 'miss')) as { a: string }).a).toMatch(/^e/);
    }
  });

  it('takes half a place where a skill reaches several, and a whole one where it reaches one', () => {
    const hero: UnitSpec = { uid: 'h', name: 'H', side: 'p', tag: 'hero', ranged: true, base: { STR: 40, AGI: 400, PER: 400, VIT: 90, INT: 9 }, kit: ['Scatter Shot', 'Precise Shot'] };
    const foe = (i: number, fodder: boolean): UnitSpec => ({ uid: `e${i}`, name: 'F', side: 'e', base: { STR: 1, AGI: 1, PER: 1, VIT: 400, INT: 1 }, fodder });
    const struck = (use: string, weak: number, strong: number) => {
      const log: Ev[] = [];
      const g = battle([new Unit(hero)], [...Array(strong).keys()].map((i) => new Unit(foe(i, false))).concat([...Array(weak).keys()].map((i) => new Unit(foe(9 + i, true)))), rng('reach'), 1, () => {}, log, { hero: 'h' });
      g.next();
      g.next({ use, at: `e${strong ? 0 : 9}` });
      return new Set(log.filter((e) => (e.t === 'hit' || e.t === 'miss') && e.a === 'h').map((e) => (e as { v: string }).v)).size;
    };
    const n = reachOf(CLASS_SKILLS.find((a) => a.name === 'Scatter Shot')!.profile);
    expect(struck('Scatter Shot', 0, 9)).toBe(n);
    expect(struck('Scatter Shot', 9, 0)).toBe(n / FODDER.place);
    expect(struck('Precise Shot', 9, 0)).toBe(1);
  });

  it('is felt without a skill that reaches a crowd, and made light of with one', () => {
    // The same hunter, their kit alone changed, and no Shadow beside them to reach the crowd in their place.
    const beside = specs.slice(1).filter((x) => x.tag !== 'shadow');
    const kit = (all: boolean) => CLASS_SKILLS.filter((a) => a.line === 'STR' && a.mult > 0 && (reachOf(a.profile) > 1) === all).map((a) => a.name);
    const tell = (names: string[]) => {
      let rounds = 0, lost = 0;
      for (let i = 0; i < 24; i++) {
        const f = open(true, [{ ...specs[0], kit: names }, ...beside], `felt|${i}`);
        while (f.turn) f.play(null);
        rounds += f.result().rounds;
        const mx = Object.fromEntries(f.roster.map((u) => [u.uid, u]));
        for (const e of f.log) if ((e.t === 'hit' || e.t === 'tick') && mx[e.v].side === 'p') lost += e.dmg / mx[e.v].mx;
      }
      return { rounds, lost };
    };
    const one = tell(kit(false)), many = tell(kit(true));
    expect(one.rounds).toBeGreaterThan(many.rounds * 1.2);
    expect(one.lost).toBeGreaterThan(many.lost * 1.4);
  });

  it('every Path has a skill that reaches three by C-Rank', () => {
    for (const path of ['STR', 'VIT', 'AGI', 'INT', 'PER']) {
      const reach = NODES.filter((n) => n.path === path && n.kind === 'skill' && n.tier <= 1).map((n) => Math.max(reachOf(CLASS_SKILLS.find((a) => a.name === n.skill)!.profile), ...(n.up ?? []).map((u) => reachOf(u.profile ?? 'single'))));
      expect(Math.max(...reach), path).toBeGreaterThanOrEqual(3);
    }
  });

  it('is counted in the hunter’s record alone: no Daily Quest, no Association job, no pay', () => {
    const g = dungeonById('DNG-015')!;
    const s = keptUpHunter(34, 'C', 'paid');
    const run = raid.begin(s, g, now);
    expect(walk(s, g, now).won).toBe(true);
    s.gates.cleared.push(PRACTICE_GATE.id);
    const family = enemyById(run.felled[0])!.family;
    s.contracts = { day: dayKey(now), grade: 'C', bonus: false, list: [{ kind: 'fell', need: 999, got: 0, done: false, family }, { kind: 'shadows', need: 999, got: 0, done: false }] };
    const helped = run.squad.reduce((n, id) => n + (run.kills[id]?.kills ?? 0), 0);
    const weak = run.fodder!.length, usual = run.felled.length;
    expect(weak).toBeGreaterThan(10);
    const was = Object.values(s.stats.killsByFamily).reduce((a, b) => a + b, 0);
    const known = { ...s.familiarity };
    const res = raid.finish(s, g, run, 'cleared', now);
    expect(Object.values(s.stats.killsByFamily).reduce((a, b) => a + b, 0) - was).toBe(weak + usual);
    expect(s.contracts.list.map((c) => c.got)).toEqual([run.felled.filter((id) => enemyById(id)!.family === family).length, helped]);
    for (const x of res.grew) expect(x.kills).toBeLessThanOrEqual(usual);
    if (run.weapon) expect((s.familiarity[run.weapon] ?? 0) - (known[run.weapon] ?? 0)).toBeLessThanOrEqual(usual);
    for (const l of res.lingering) expect(run.felled).toContain(l.enemyId);
  });

  it('the first Gates stay gentle', () => {
    for (const x of gates('E').flatMap((e) => drawn(e, days[1]).nodes)) if (x.horde) expect(x.fodder!.length).toBeLessThanOrEqual(4);
    expect(RANKS.every((r) => FODDER.room[r][0] <= FODDER.room[r][1])).toBe(true);
  });
});
