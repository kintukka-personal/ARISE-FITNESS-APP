/** A new hunter's first evening, and the rules of a fight every hunter meets there. */
import { describe, expect, it } from 'vitest';
import { ability, battle, GUARD_CHARGED, GUARD_REST, TIMED, Unit, type Ev } from '@/core/combat';
import * as association from '@/core/association';
import { ALL_DUNGEONS, allies, board, dungeonById, enemyById, HOLLOW_THRONE, PRACTICE_GATE } from '@/core/gates';
import { asOpened, build, LAYOUT, mapSeed, systemRoad } from '@/core/map';
import * as forge from '@/core/forge';
import { gearDef } from '@/core/gear';
import { MISSIONS } from '@/core/missions';
import { POWER_SHOWN } from '@/core/shown';
import { grantXP, totalXpFor } from '@/core/progression';
import * as raid from '@/core/raid';
import * as rift from '@/core/rift';
import { defaults } from '@/core/save';
import * as sealing from '@/core/seals';
import * as shadows from '@/core/shadows';
import * as shop from '@/core/shop';
import * as tree from '@/core/skilltree';
import type { Order, Save } from '@/core/types';
import { dayKey, rng } from '@/core/util';
import * as vitals from '@/core/vitals';
import { HELD_BEFORE } from '@/data/dungeons';
import { ASCENSION_TUNE } from '@/data/gatetune';
import { BEATS } from '@/data/narrative';
import { PACK_E } from '@/data/ranks';
import { SEAL } from '@/data/seals';
import { PRACTICE_KIT } from '@/data/special';
import { keptUpHunter, newHunter, typicalHunter } from '../scripts/hunters';
import * as ui from '@/ui/power';
import { toBoss, walk } from './walk';

const now = Date.parse('2026-02-04T12:00:00');
const day = dayKey(now);
const base = { STR: 10, AGI: 10, PER: 10, VIT: 10, INT: 10 };

/** A new hunter with the Practice Gate behind them. */
function practised() {
  const s = defaults();
  raid.begin(s, PRACTICE_GATE, now);
  const { won, turns } = walk(s, PRACTICE_GATE, now);
  const res = raid.finish(s, PRACTICE_GATE, s.gates.raid!, 'cleared', now);
  return { s, won, turns, res };
}
/** Settle a run at a Gate, its creatures defeated as given, without fighting it. */
function settle(s: Save, id: string, outcome: 'cleared' | 'defeated', at = now) {
  const d = dungeonById(id)!;
  const run = raid.begin(s, d, at);
  if (outcome === 'cleared') { run.felled = [d.boss]; run.bossFaced = true; } else run.lost = true;
  return raid.finish(s, d, run, outcome, at);
}

describe('the Practice Gate', () => {
  it('puts a skill in the hunter’s hands from the first fight, and leaves them knowing it', () => {
    const s = defaults();
    const run = raid.begin(s, PRACTICE_GATE, now);
    const taught = tree.starterOf(s);
    expect(run.party!.find((u) => u.tag === 'hero')!.kit).toEqual([taught.name]);
    const { won, res, s: after } = practised();
    expect(won).toBe(true);
    expect(res.learned).toBe(taught.name);
    expect(tree.isEquipped(after, taught.id)).toBe(true);
    expect(tree.points(after)).toBeGreaterThan(0);
    // Its fights to come carry it as any skill learned.
    expect(raid.heroSpec(after, now).kit).toEqual([taught.name]);
  });

  it('teaches with more than one creature, and a boss that always winds up', () => {
    const m = build(PRACTICE_GATE, mapSeed(PRACTICE_GATE, day));
    const fights = m.nodes.filter((x) => x.kind === 'fight');
    expect(new Set(fights.flatMap((x) => x.foes!)).size).toBeGreaterThanOrEqual(2);
    let charged = 0;
    for (let k = 0; k < 8; k++) {
      const s = defaults();
      toBoss(PRACTICE_GATE, raid.begin(s, PRACTICE_GATE, now + k * 864e5));
      const { ch } = raid.resume(s, PRACTICE_GATE, s.gates.raid!, now);
      while (ch.turn) ch.play(raid.order(s, s.gates.raid!, null));
      if (ch.log.some((e) => e.t === 'intent' && !!e.wind)) charged++;
    }
    expect(charged).toBeGreaterThanOrEqual(6);
  });

  it('hands over its kit, and reports nothing it does not pay', () => {
    const { s, res } = practised();
    expect(shop.held(s, 'flash')).toBe(PRACTICE_KIT.flash);
    expect(res.kit).toEqual(PRACTICE_KIT);
    expect(res.feats).toEqual({ asked: [], met: [], fresh: [], pay: {} });
    expect(res.par).toBeNull();
    expect(res.carried).toBeNull();
    expect(res.lingering).toEqual([]);
  });
});

describe('a defeat', () => {
  it('leaves an evening to play: HP at its share, Fatigue only from the second', () => {
    const s = practised().s;
    vitals.refill(s, now);
    const before = vitals.read(s, now).fatigue;
    const first = settle(s, 'DNG-001', 'defeated');
    expect(first.carried!.fatigue).toBe(0);
    expect(vitals.canRaid(s, now)).toEqual({ ok: true });
    const between = vitals.read(s, now).fatigue;
    expect(between).toBeLessThan(before + vitals.CARRIED.fatigue);
    s.vitals.hp = 0;
    const second = settle(s, 'DNG-001', 'defeated');
    expect(second.carried!.fatigue).toBe(vitals.CARRIED.fatigue);
    expect(vitals.read(s, now).hp).toBeGreaterThanOrEqual(Math.round(vitals.maxima(s).hp * vitals.CARRIED.hp.E));
  });

  it('a level gained refills HP', () => {
    const s = practised().s;
    s.vitals.hp = 5;
    grantXP(s, 1);
    expect(s.vitals.hp).toBe(5);
    grantXP(s, totalXpFor(s.hunter.level + 1) - s.hunter.xp);
    expect(vitals.read(s, now).hp).toBe(vitals.maxima(s).hp);
  });
});

describe('the first Shadow', () => {
  it('the boss of the first real Gate cleared always lingers, and reaching for it always holds, cheaply', () => {
    for (let k = 0; k < 12; k++) {
      const at = now + k * 864e5;
      const { s } = practised();
      const d = dungeonById('DNG-001')!;
      const res = settle(s, d.id, 'cleared', at);
      const l = res.lingering.find((x) => x.enemyId === d.boss)!;
      expect(l.sure).toBe(true);
      expect(l.cost).toBe(shadows.FIRST_MP);
      expect(raid.holdOdds(s, l)).toBe(1);
      expect(vitals.read(s, at).mp).toBeGreaterThanOrEqual(shadows.FIRST_MP);
      expect(raid.extract(s, l, 0.9999, at)).toBe('bound');
      expect(s.shadows.army).toHaveLength(1);
      // Deployed at once, and never sure again.
      expect(s.shadows.squad).toHaveLength(1);
      expect(settle(s, 'DNG-002', 'cleared', at).lingering.some((x) => x.sure)).toBe(false);
    }
  });
});

describe('a fight', () => {
  const pair = (agi: number) => [
    [new Unit({ uid: 'hero', name: 'H', side: 'p', base, tag: 'hero', kit: ['Grave Strike', 'Crushing Maul'], hpMult: 9 })],
    [new Unit({ uid: 'e0', name: 'F', side: 'e', base: { ...base, AGI: agi }, tag: 'foe', hpMult: 9 })],
  ] as const;
  const run = (order: (n: number, use: string) => Order | null, opts = {}) => {
    const [p, e] = pair(40);
    const log: Ev[] = [];
    const g = battle([...p], [...e], rng('steps'), 1, () => {}, log, { hero: 'hero', ...opts });
    let step = g.next();
    let n = 0;
    while (!step.done) step = g.next(order(n++, step.value.skills.find((k) => !k.cd)?.ability.name ?? 'Strike'));
    return log;
  };

  it('opens with the hunter, whatever the Initiative; from the second round Initiative decides', () => {
    const log = run(() => null);
    const swings = log.filter((e) => e.t === 'round' || e.t === 'hit' || e.t === 'miss');
    expect((swings[1] as { a: string }).a).toBe('hero');
    const second = swings.findIndex((e) => e.t === 'round' && e.n === 2);
    expect((swings[second + 1] as { a: string }).a).toBe('e0');
  });

  it('a Guard takes a turn off every skill cooling down', () => {
    const left = (after: Order) => {
      const slow = { ...ability('Crushing Maul')!, name: 'Slow Maul', cd: 5 };
      const hero = new Unit({ uid: 'hero', name: 'H', side: 'p', base, tag: 'hero', kit: ['Slow Maul'], own: [slow], hpMult: 9 });
      const g = battle([hero], [...pair(5)[1]], rng('rest'), 1, () => {}, [], { hero: 'hero' });
      const turn = g.next();
      if (turn.done) throw new Error('over');
      const skill = turn.value.skills.reduce((a, b) => ((b.ability.cd ?? 0) > (a.ability.cd ?? 0) ? b : a));
      g.next({ use: skill.ability.name, at: 'e0' });
      const step = g.next(after);
      if (step.done) throw new Error('over');
      return step.value.skills.find((k) => k.ability.name === skill.ability.name)!.cd;
    };
    expect(left({ use: 'Strike', at: 'e0' }) - left({ use: 'Guard' })).toBe(GUARD_REST);
  });

  it('a timed blow does more, an untimed one exactly what it always did, and both replay', () => {
    const plain = (_: number, use: string): Order => ({ use, at: 'e0' });
    const unset = (_: number, use: string): Order => ({ use, at: 'e0', timed: undefined });
    expect(run(unset)).toEqual(run(plain));
    const hits = (log: Ev[]) => log.filter((e): e is Extract<Ev, { t: 'hit' }> => e.t === 'hit' && e.a === 'hero');
    const first = (t?: 1 | 2) => hits(run((_, use) => ({ use, at: 'e0', timed: t })))[0].dmg;
    expect(first(1)).toBeGreaterThan(first());
    expect(first(2)).toBeGreaterThan(first(1));
    expect(first(2) / first()).toBeCloseTo(1 + TIMED[2], 1);
    const timed = (n: number, use: string): Order => ({ use, at: 'e0', timed: (n % 3 || undefined) as 1 | 2 | undefined });
    expect(run(timed)).toEqual(run(timed));
  });

  it('a chamber fought with timed blows resumes to the same log from what the run holds', () => {
    const s = typicalHunter(20, 'D', 'timed');
    const d = dungeonById('DNG-009')!;
    toBoss(d, raid.begin(s, d, now));
    const { ch } = raid.resume(s, d, s.gates.raid!, now);
    for (let n = 0; n < 5 && ch.turn; n++) ch.play(raid.order(s, s.gates.raid!, { use: 'Strike', at: ch.turn.reach.Strike[0], timed: n % 2 ? 2 : 1 }));
    expect(s.gates.raid!.orders.some((o) => o?.timed)).toBe(true);
    const back = JSON.parse(JSON.stringify(s)) as Save;
    expect(raid.resume(back, d, back.gates.raid!, now).ch.log).toEqual(ch.log);
  });
});

describe('a creature that only charges', () => {
  /** The hunter and an ally against one, the ally too weak to break it: what lands on the hunter, and what each turn was shown. */
  const meet = (order: (soon: boolean) => Order, seed = 'heavy') => {
    const hero = new Unit({ uid: 'hero', name: 'H', side: 'p', base, tag: 'hero', hpMult: 40 });
    const ally = new Unit({ uid: 'a0', name: 'A', side: 'p', base: { ...base, STR: 1 }, tag: 'ally', hpMult: 40 });
    const e = enemyById('ENM-030')!;
    const foe = new Unit({ uid: 'e0', name: e.name, side: 'e', base: { STR: 14, AGI: 40, PER: 40, VIT: 10, INT: 4 }, tag: 'foe', tricks: ['windup'], charge: { hunts: true, always: true, pips: 99 }, hpMult: 60 });
    const log: Ev[] = [];
    const g = battle([hero, ally], [foe], rng(seed), 1, () => {}, log, { hero: 'hero' });
    const turns: { soon: boolean; from: number }[] = [];
    let step = g.next();
    for (let n = 0; !step.done && n < 12; n++) {
      const t = step.value.threats[0];
      expect(t.at).toBe('hero');
      const soon = !!(t.wind && t.soon);
      turns.push({ soon, from: log.length });
      step = g.next(order(soon));
    }
    const blow = (e: Ev): e is Extract<Ev, { t: 'hit' }> => (e.t === 'hit' || e.t === 'miss') && e.a === 'e0';
    return { log, turns, blow };
  };
  const strike = { use: 'Strike', at: 'e0' };

  it('hunts the hunter with a blow shown first, which lands before the turn it was shown to land by', () => {
    const { log, turns, blow } = meet(() => strike);
    expect(turns.some((t) => t.soon)).toBe(true);
    turns.slice(0, -1).forEach((t, i) => expect(log.slice(t.from, turns[i + 1].from).some(blow), `turn ${i}`).toBe(t.soon));
  });

  it('a guard takes the most of it and leaves it Broken; unguarded it lands in full', () => {
    const hits = (order: (soon: boolean) => Order) => { const { log, blow } = meet(order); return log.filter(blow).filter((e) => e.t === 'hit' && !e.crit).map((e) => e.dmg); };
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const guarded = (soon: boolean): Order => (soon ? { use: 'Guard' } : strike);
    expect(mean(hits(guarded)) / mean(hits(() => strike))).toBeCloseTo(GUARD_CHARGED, 1);
    const broke = (log: Ev[]) => log.some((e) => e.t === 'status' && e.v === 'e0' && e.s === 'Broken');
    expect(broke(meet(guarded).log)).toBe(true);
    expect(broke(meet(() => strike).log)).toBe(false);
  });

  it('waits in the first fight of every E-Rank Gate, and never two together', () => {
    for (const d of ALL_DUNGEONS.filter((x) => x.rank === 'E')) for (let k = 0; k < 8; k++) {
      const m = build(d, mapSeed(d, dayKey(now + k * 864e5)));
      const heavies = (x: { foes?: string[] }) => x.foes!.filter((id) => enemyById(id)!.heavy).length;
      const first = systemRoad(m).map((id) => m.byId[id]).find((x) => x.kind === 'fight')!;
      expect(heavies(first), d.id).toBe(1);
      for (const x of m.nodes) {
        if (x.kind === 'fight') { expect(heavies(x), d.id).toBeLessThanOrEqual(1); expect(x.foes, d.id).toHaveLength(x.horde ? 0 : PACK_E); }
        // Nor does any fodder.
        expect(heavies({ foes: x.fodder ?? [] }), d.id).toBe(0);
        // Whoever stands behind a boss or a Gatekeeper never charges.
        if (x.kind === 'boss' || x.kind === 'elite') expect(heavies({ foes: x.foes!.slice(1) }), d.id).toBe(0);
      }
    }
  });

  it('leaves room between two uses of a Path’s first skill, so Strike and Guard have their turns', () => {
    for (const path of ['STR', 'AGI', 'PER', 'VIT', 'INT'] as const) {
      const s = defaults();
      s.hunter.attrs = { ...s.hunter.attrs, [path]: 40 };
      expect(ability(tree.starterOf(s).name)!.cd, path).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('the first Gates, for a hunter fresh from the Practice Gate', () => {
  const DAYS = 10;
  const gates = ALL_DUNGEONS.filter((d) => d.rank === 'E');
  /** What Auto clears of each Gate, a day at a time. */
  const rates = Object.fromEntries(gates.map((d) => [d.id, Array.from({ length: DAYS }, (_, k) => {
    const at = Date.UTC(2027, 0, 3 + k, 12);
    return raid.project(newHunter(`first${k}`, at), d, 12, at).rate;
  })]));

  it('are never a wall on a day’s draw: nearly every Gate, every day, stands well above even', () => {
    const all = Object.values(rates).flat();
    expect(all.filter((x) => x < 0.55).length / all.length).toBeLessThanOrEqual(0.08);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0.25);
    for (const d of gates) {
      const mean = rates[d.id].reduce((a, b) => a + b, 0) / DAYS;
      expect(mean, d.id).toBeGreaterThan(0.65);
    }
  });

  it('Ryn’s first job is at one they clear', () => {
    const job = association.make(0, 'E');
    for (const x of rates[job.gate]) expect(x).toBeGreaterThanOrEqual(0.7);
  });

  it('send one D-Rank hunter who holds the front, and two of the grade', () => {
    for (const d of gates) for (let k = 0; k < 12; k++) {
      const party = allies(d, dayKey(now + k * 864e5), 'E');
      expect(party.map((a) => a.rank)).toEqual(['D', 'E', 'E']);
      expect(['Brute', 'Guardian']).toContain(party[0].role);
    }
  });
});

describe('the first forge', () => {
  it('the first real clear opens the Forge with a design what is held can forge, on the results; the next leaves no such gift', () => {
    for (let k = 0; k < 8; k++) {
      const { s } = practised();
      expect(s.blueprints).toEqual([]);
      const res = settle(s, 'DNG-005', 'cleared', now + k * 864e5);
      const ready = res.blueprints.filter((id) => forge.affords(s, forge.recipe(gearDef(id)!)));
      expect(ready).toHaveLength(1);
      expect(s.blueprints).toContain(ready[0]);
      expect(forge.firstBlueprint(s, 'E', rng('again'))).toBeNull();
    }
  });

  it('a Secret Mission quotes Equipment Power as the screens show it', () => {
    expect(ui.POWER_SHOWN).toBe(POWER_SHOWN);
    expect(MISSIONS.find((m) => m.id === 'well_equipped')!.did).toContain(ui.powerText(300));
  });
});

describe('what the review found', () => {
  it('a Gate credits the hunters who walked in, not one Short-Handed left behind', () => {
    const s = typicalHunter(26, 'C', 'short');
    s.gates.cleared.push(PRACTICE_GATE.id);
    const d = dungeonById('DNG-007')!;
    // A day the Gate offers the Seal.
    const at = Array.from({ length: 60 }, (_, i) => now + i * 864e5).find((t) => sealing.offered(s, d, dayKey(t)).includes('shorthanded'))!;
    const run = raid.begin(s, d, at, ['shorthanded']);
    const sent = run.party!.filter((u) => u.tag === 'ally').map((u) => u.name);
    expect(sent).toHaveLength(allies(d, dayKey(at), 'C').length - 1);
    const res = raid.finish(s, d, run, 'cleared', at);
    expect(res.allies).toEqual(sent);
    expect(s.gates.met).toHaveLength(sent.length);
  });

  it('the Throne stands after its clear, pays its first clear once, and its boss always lingers', () => {
    const s = keptUpHunter(92, 'S', 'throne');
    s.gates.cleared.push(PRACTICE_GATE.id);
    const first = settle(s, HOLLOW_THRONE.id, 'cleared');
    expect(first.bounty).toBeGreaterThan(0);
    expect(first.lingering.map((l) => l.enemyId)).toContain(HOLLOW_THRONE.boss);
    expect(board(s, day).map((d) => d.id)).toContain(HOLLOW_THRONE.id);
    const again = settle(s, HOLLOW_THRONE.id, 'cleared', now + 864e5);
    expect(again.bounty).toBe(0);
    expect(again.lingering.map((l) => l.enemyId)).toContain(HOLLOW_THRONE.boss);
  });

  it('Heavier Air strengthens every creature by the same share at every Ascension, and each Ascension is above the last', () => {
    expect(sealing.foeShare(['heavier'])).toBe(SEAL.heavier.foes);
    expect(sealing.foeShare([])).toBe(1);
    ASCENSION_TUNE.forEach((v, i) => expect(v, `level ${i + 1}`).toBeGreaterThan(i ? ASCENSION_TUNE[i - 1] : 1));
  });

  it('the whole record needs no defeat', () => {
    const s = defaults();
    s.story = BEATS.map((b) => b.id).filter((id) => id !== 'first_defeat');
    const record = MISSIONS.find((m) => m.id === 'read_everything')!;
    expect(record.check(s)).toBe(true);
    s.story = s.story.slice(1);
    expect(record.check(s)).toBe(false);
  });
});

describe('the plans of labyrinth6', () => {
  it('hold the creatures each Gate holds now, and a run opened before keeps the ones it walked in among', () => {
    expect(raid.begin(typicalHunter(24, 'C', 'plans'), dungeonById('DNG-016')!, now).layout).toBe(LAYOUT);
    for (const [id, was] of Object.entries(HELD_BEFORE)) {
      const d = dungeonById(id)!;
      const who = (layout?: 'labyrinth5') => new Set(build(d, mapSeed(d, day), layout).nodes.filter((x) => x.kind === 'fight').flatMap((x) => x.foes!));
      for (const f of who('labyrinth5')) expect(was.mobs, id).toContain(f);
      for (const f of who()) expect(d.mobs, id).toContain(f);
      expect(asOpened(d, 'labyrinth5').elite).toBe(was.elite);
      expect(asOpened(d, LAYOUT)).toBe(d);
    }
  });

  it('a Gate added since lends the Rift no shape before its Monday', () => {
    const later = new Set(ALL_DUNGEONS.filter((d) => d.since).map((d) => d.id));
    expect(later.size).toBeGreaterThan(0);
    const shapes = (from: number) => Array.from({ length: 60 }, (_, i) => rift.shapeOf(dayKey(from + i * 864e5), 'S').id);
    expect(shapes(Date.UTC(2026, 9, 1, 12)).some((id) => later.has(id))).toBe(false);
    expect(shapes(Date.UTC(2027, 0, 4, 12)).some((id) => later.has(id))).toBe(true);
  });
});
