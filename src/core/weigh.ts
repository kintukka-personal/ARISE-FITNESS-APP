/**
 * What a Gate's creatures fight at besides its tuning, both fixed as a run walks in and the same in the brief, on Auto,
 * in calibration and in the run.
 *
 * The day's weight (`evenOf`): a day draws a Gate's rooms, its creatures and the hunters sent in, and some draws are far
 * harder than others. Six hunters who never change walk the day's draw first, headlessly, and the strength at which they
 * clear it as often as not, against the Gate's usual one (`GATE_USUAL`, from calibration), is what the day weighs. It reads
 * the Gate and the day, and nothing of the hunter.
 *
 * The answer (`answerOf`): a party stronger than the grade's typical one is hit harder, a weaker one softer. It is a share
 * on creatures' Attack and never on their HP, so a stronger party always clears faster; and it takes back about half of
 * what the strength is worth at most, so more strength is always worth having.
 */
import { GATE_USUAL, GRADE_USUAL } from '@/data/gatetune';
import { build, mapSeed, systemWalk } from './map';
import { CRIT, HIT, reachOf, STRIKE, Unit, type UnitSpec } from './combat';
import * as blessings from './blessings';
import { ALL_DUNGEONS, allies, enemyById, isPractice } from './gates';
import * as raid from './raid';
import { isRift } from './rift';
import { isTrial } from './trial';
import { LEVELS, typicalHunter } from './typical';
import type { Ability, Dungeon, Rank, Save } from './types';
import { clamp, dayKey, sum } from './util';

export const EVEN = {
  /** The walks a day is weighed by. */
  runs: 20,
  /** The first step of the search, in log strength. */
  step: 0.25,
  /** The most a day is lightened or weighed down. */
  most: 0.45,
} as const;

/** The six who weigh a day at a grade: typical hunters of its middle, always the same. */
const refs = new Map<Rank, Save[]>();
const referenceOf = (rank: Rank) => {
  if (!refs.has(rank)) refs.set(rank, [0, 1, 2, 3, 4, 5].map((i) => typicalHunter(LEVELS[rank][1], rank, `arise|yardstick|${rank}|${i}`)));
  return refs.get(rank)!;
};

/** Gates that weigh their days: every one with a map. A tower's floors and the Practice Gate are what they are. */
const weighed = (d: Dungeon) => !isPractice(d) && !isTrial(d) && !d.floor;

/** A day being weighed: a strength found one walk at a time, a little more after a clear and a little less after a loss, by less each time. */
interface Weighing { ctx: Omit<raid.SystemRun, 'tune'>[]; seed: string; at: number; x: number }

function weighing(d: Dungeon, day: string, from: number): Weighing {
  const m = build(d, mapSeed(d, day));
  const walk = systemWalk(m);
  // Noon of the day: nothing of theirs reads the hour.
  const now = Date.parse(`${day}T12:00:00`);
  const ctx = referenceOf(d.rank as Rank).map((s) => ({ d, m, walk, specs: raid.partySpecs(s, d, day, undefined, now), lean: blessings.leanOf(s), levels: raid.levelsOf(s) }));
  return { ctx, seed: `weigh|${d.id}|${day}`, at: 0, x: Math.log(from) };
}
function step(w: Weighing, to: number) {
  for (; w.at < to; w.at++) w.x += (raid.systemRun({ ...w.ctx[w.at % w.ctx.length], tune: Math.exp(w.x) }, `${w.seed}|${w.at}`).won ? 1 : -1) * EVEN.step / (w.at + 3);
}

/** The strength, as a tuning is counted, at which the reference clears a Gate's day as often as not. */
export function strengthOf(d: Dungeon, day: string, from: number, runs: number = EVEN.runs): number {
  const w = weighing(d, day, from);
  step(w, runs);
  return Math.exp(w.x);
}

const days = new Map<string, number>();
const under = new Map<string, Weighing>();
/** A Rift is its Gate's shape on a day of its own: weighed against that Gate's usual, and the same for every hunter. */
const usualOf = (d: Dungeon) => (weighed(d) ? GATE_USUAL[isRift(d) ? d.shape ?? d.id : d.id] : undefined);

/**
 * Weigh a little more of a Gate's day, so a brief opens with it done: true once it is. A screen may call it while the
 * phone is idle; whatever is left, `evenOf` finishes, and the answer is the same either way.
 */
export function warm(d: Dungeon, day: string, runs = 5): boolean {
  const usual = usualOf(d);
  const key = `${d.id}|${day}`;
  if (!usual || days.has(key)) return true;
  let w = under.get(key);
  if (!w) under.set(key, w = weighing(d, day, usual));
  step(w, Math.min(EVEN.runs, w.at + runs));
  if (w.at < EVEN.runs) return false;
  under.delete(key);
  if (days.size > 400) days.clear();
  days.set(key, Math.round(Math.exp(clamp(w.x - Math.log(usual), -EVEN.most, EVEN.most)) * 100) / 100);
  return true;
}

/** What the day weighs on a Gate's creatures: a share of their HP and their Attack, 1 on its usual day. */
export function evenOf(d: Dungeon, day: string): number {
  if (!usualOf(d)) return 1;
  while (!warm(d, day, EVEN.runs));
  return days.get(`${d.id}|${day}`)!;
}

export const ANSWER = {
  /** How much of a party's edge over the grade's typical party comes back as Attack, and how much of what it lacks is given. */
  over: { D: 0.82, C: 1.2, B: 1.02, A: 1.05, S: 1.12 } as Record<string, number>, under: 1.9,
  /** Under 1, the first of an edge is answered the most and each step after it less, so a squad raised still tells beside a new one. */
  bend: 0.75,
  /** The most edge answered, and the most lack forgiven: a Gate far below or far above the hunter is what it is. */
  most: 0.6, least: 0.25,
  /**
   * What carries a party at a grade, as measured: how far more HP does, how far more damage does, and what a Shadow
   * counts for beside a hunter of the same numbers (one more body also draws hits from the rest). E-Rank answers nobody.
   */
  reads: { D: [0.3, 0.5, 1.7], C: [0.22, 0.55, 1.7], B: [0.2, 0.5, 1.7], A: [0.3, 0.4, 1.8], S: [0.42, 0.22, 1.2] } as Record<string, [number, number, number]>,
  /** How strong a Shadow is when it counts in full, beside one of the hunters sent. */
  whole: 1.3,
};

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
/** The creature a grade's parties are measured on: the average of every creature its Gates hold. */
const yards = new Map<Rank, { atk: number; def: number; acc: number; eva: number }>();
const yardOf = (rank: Rank) => {
  if (!yards.has(rank)) {
    const foes = [...new Set(ALL_DUNGEONS.filter((d) => d.rank === rank).flatMap((d) => d.mobs))].map((id) => new Unit({ uid: id, name: id, side: 'e', base: enemyById(id)!.base, tag: 'foe' }));
    yards.set(rank, { atk: mean(foes.map((f) => Math.max(f.d.patk, f.d.mpow))), def: mean(foes.map((f) => Math.min(f.d.defense, f.d.resist))), acc: mean(foes.map((f) => f.d.accuracy)), eva: mean(foes.map((f) => f.d.evasion)) });
  }
  return yards.get(rank)!;
};
const lands = (acc: number, eva: number) => clamp(acc / (acc + eva), HIT.min / 100, HIT.max / 100);

/** What a unit's hits come to in a turn, over a long fight: its heaviest skill ready, a Strike while none is. One that reaches several counts for more. */
function turnly(u: Unit, def: number) {
  const hit = (magic: boolean, mult: number, reach: number) => {
    const p = (magic ? u.d.mpow : u.d.patk) * u.atkMult;
    return mult * p * p / (p + def) * Math.min(reach, SPREAD.most) ** SPREAD.pow;
  };
  const kit = u.kit.map((n) => u.ab(n)).filter((a): a is Ability => !!a && a.mult > 0).map((a) => ({ v: hit(a.type === 'magic', a.mult, reachOf(a.profile)), cd: a.cd, at: 0 })).sort((a, b) => b.v - a.v);
  let t = 0;
  for (let i = 0; i < TURNS; i++) {
    const a = kit.find((k) => k.at <= i);
    if (a) a.at = i + 1 + a.cd;
    t += a ? a.v : hit(false, STRIKE.mult, 1);
  }
  return t / TURNS;
}
/** Turns a unit's damage is read over; and what more than one target counts for, a fight having seldom more than two in reach. */
const TURNS = 12;
const SPREAD = { most: 2.2, pow: 0.6 };

/** What one unit brings: the HP it stands for, by its Defence and Evasion, and the damage it does, by its skills, Accuracy and critical hits. */
function worth(sp: UnitSpec, rank: Rank) {
  const u = new Unit(sp);
  const y = yardOf(rank);
  return {
    hp: u.maxHp * Math.sqrt((1 + (u.d.defense + u.d.resist) / 2 / y.atk) / lands(y.acc, u.d.evasion)),
    atk: turnly(u, y.def) * lands(u.d.accuracy, y.eva) * (1 + u.d.crit / 100 * (CRIT.mult - 1)),
  };
}

/** One of the hunters sent to a grade's Gates, the usual one. */
const headOf = (rank: Rank) => { const u = GRADE_USUAL[rank]; return u ? Math.sqrt(u.sentHp * u.sentAtk) / u.sent : 1; };

/** What a party's own bring, the hunter and the Shadows. */
function own(specs: readonly UnitSpec[], rank: Rank) {
  let hp = 0, atk = 0;
  for (const sp of specs) {
    if (sp.tag !== 'hero' && sp.tag !== 'shadow') continue;
    const w = worth(sp, rank);
    // A Shadow far weaker than the hunters sent falls before it draws much: it counts by how it stands beside them.
    const k = sp.tag === 'shadow' ? (ANSWER.reads[rank]?.[2] ?? 1) * Math.min(1, Math.sqrt(w.hp * w.atk) / headOf(rank) / ANSWER.whole) : 1;
    hp += w.hp * k;
    atk += w.atk * k;
  }
  return { hp, atk };
}

/** A grade's typical party, as `npm run calibrate` measures it for `GRADE_USUAL`: typical hunters of its middle, and the hunters sent beside them. */
export function measureGrade(rank: Rank, hunters: Save[]) {
  const gates = ALL_DUNGEONS.filter((d) => d.rank === rank);
  const own1 = hunters.map((s) => own([raid.heroSpec(s, 0)], rank));
  const sent = hunters.map((_, i) => allies(gates[i % gates.length], `usual-${rank}-${i}`, rank).map((a) => worth(raid.allySpec(a, 0), rank)));
  return {
    hp: Math.round(mean(own1.map((x) => x.hp))), atk: Math.round(mean(own1.map((x) => x.atk))),
    sent: mean(sent.map((xs) => xs.length)),
    sentHp: Math.round(mean(sent.map((xs) => sum(xs.map((x) => x.hp))))), sentAtk: Math.round(mean(sent.map((xs) => sum(xs.map((x) => x.atk))))),
  };
}

/** How a party stands beside the grade's typical one, as a strength is counted: 0 its equal, 0.1 a tenth stronger. */
export function edgeOf(d: Dungeon, specs: readonly UnitSpec[]): number {
  const std = GRADE_USUAL[d.rank];
  if (!std) return 0;
  const o = own(specs, d.rank as Rank);
  const [hp, atk] = ANSWER.reads[d.rank] ?? [0, 0];
  return hp * Math.log((o.hp + std.sentHp) / (std.hp + std.sentHp)) + atk * Math.log((o.atk + std.sentAtk) / (std.atk + std.sentAtk));
}

/**
 * What a Gate answers a party with: the share more its creatures' Attack is, as they walk in (0.18 for +18%), or less, below
 * 0. None in the Practice Gate, up a tower, in a Trial, or in a Rift, which is the same for every hunter.
 */
export function answerOf(s: Save, d: Dungeon, now = Date.now(), level = 0, specs: readonly UnitSpec[] = raid.partySpecs(s, d, dayKey(now), undefined, now, level)): number {
  if (!weighed(d) || isRift(d) || !ANSWER.reads[d.rank]) return 0;
  const e = edgeOf(d, specs);
  const x = e > 0 ? Math.min(e, ANSWER.most) ** ANSWER.bend * ANSWER.most ** (1 - ANSWER.bend) * ANSWER.over[d.rank] : Math.max(e, -ANSWER.least) * ANSWER.under;
  return Math.round((Math.exp(x) - 1) * 100) / 100;
}
