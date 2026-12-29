/**
 * Fodder and hordes (`data/horde.ts`): who fills out a Gate's fights, drawn for each room from the Gate and the day apart
 * from everything else on the map (`horded`, from `labyrinth7`), and what one of them is in a fight (`fodderSpec`).
 */
import { FODDER, FODDER_NEAR, HORDE } from '@/data/horde';
import { ASSOC } from '@/data/association';
import { ENEMIES } from '@/data/enemies';
import { leadFamily } from '@/data/landmarks';
import { ROLE_ROW } from '@/data/ranks';
import { ability, derive, powerOf, type UnitSpec } from './combat';
import { enemyById, isPractice, rankIdx } from './gates';
import type { GateMap, MapNode } from './map';
import type { Attrs, Dungeon, Enemy, Rank } from './types';
import { RANKS } from './types';
import { rng, type Rand } from './util';

const familyOf = (id: string) => enemyById(id)?.family ?? '';
/** A family's weak creatures of these grades. One that winds up is never fodder. */
const weak = new Map<string, string[]>();
function weakOf(family: string, from: readonly Rank[]): string[] {
  const key = `${family}|${from.join('')}`;
  if (!weak.has(key)) weak.set(key, ENEMIES.filter((e) => e.family === family && from.includes(e.rank as Rank) && !e.heavy).map((e) => e.id));
  return weak.get(key)!;
}

/** Who can fill a fight led by this family: its own weak creatures, none of `not`, and its neighbours' where it has fewer than two. */
function poolOf(family: string, from: readonly Rank[], not: readonly string[]): string[] {
  const own = weakOf(family, from).filter((id) => !not.includes(id));
  if (own.length >= 2) return own;
  return [...own, ...(FODDER_NEAR[family] ?? []).flatMap((f) => weakOf(f, from)).filter((id) => !not.includes(id))];
}

/** One or two kinds of creature, `n` of them, both rows where they can. */
function crowd(pool: string[], n: number, rr: Rand): string[] {
  if (!pool.length || n < 1) return [];
  const pick = (xs: string[]) => xs[Math.floor(rr() * xs.length)];
  const row = (id: string) => ROLE_ROW[enemyById(id)?.role ?? ''] ?? 'front';
  const a = pick(pool);
  const rest = pool.filter((id) => id !== a);
  const other = rest.filter((id) => row(id) !== row(a));
  const b = n > 2 && rest.length ? pick(other.length ? other : rest) : a;
  // The first kind is the more of the two, and those of a kind stand together.
  const many = Math.ceil(n * (0.55 + rr() * 0.2));
  return Array.from({ length: n }, (_, i) => (i < many ? a : b));
}

/**
 * The plans of `labyrinth7`: every fight filled out with fodder to what its grade's rooms hold, more the deeper it lies
 * (`FODDER.room`); a few beside a Gatekeeper and a boss; and a room or two a horde, one of them on the road to the boss
 * from D-Rank (`road`), any other off it. At E-Rank a horde is only off the road, and never in the Gate of a new hunter's
 * first job. The Practice Gate and the Trials take none.
 */
export function horded(d: Dungeon, seed: string, m: GateMap, road: readonly string[]): GateMap {
  if (isPractice(d) || d.trial || !d.mobs.length) return m;
  const rank = d.rank as Rank;
  const from = FODDER.from[rank];
  const lead = leadFamily(d.identity);
  const floors = m.tower ? m.layers.length : Math.max(1, m.floors.length);
  /** How deep a room lies, 0 at the foot of the first floor to 1 at the head of the last. */
  const depth = (x: MapNode) => (m.tower ? x.layer / Math.max(1, floors - 1) : ((x.floor ?? 0) + (x.threshold ? 0 : ((x.band ?? 1) + 0.5) / 3)) / floors);
  /** The Gate's own creatures stay out of its fodder while the family has others: one name is one creature. */
  const pool = (family: string, foes: readonly string[]) => {
    const apart = poolOf(family, from, [...d.mobs, ...foes]);
    // E-Rank has no grade below it: its own come, weaker.
    return apart.length >= 2 && rank !== 'E' ? apart : poolOf(family, from, foes);
  };
  const swarm = [lead, ...d.mobs.map(familyOf)].find((f) => HORDE.kin.includes(f));
  const hordes = new Set<string>();
  {
    const rr = rng(`arise|hordes|${seed}`);
    const take = (xs: MapNode[]) => { const x = xs.filter((y) => !hordes.has(y.id)); if (x.length) hordes.add(x[Math.floor(rr() * x.length)].id); };
    const fights = m.nodes.filter((x) => x.kind === 'fight' && !x.threshold && x.layer > 0);
    const early = rankIdx(rank) < rankIdx(HORDE.road);
    if (m.tower) { if (!early) for (const x of fights) if (rr() < HORDE.tower) hordes.add(x.id); }
    else if (!early || d.id !== ASSOC.first.gate) {
      if (!early) take(fights.filter((x) => road.includes(x.id)));
      if (rr() < (swarm ? HORDE.swarm : HORDE.more)) take(fights.filter((x) => !road.includes(x.id)));
    }
  }
  for (const x of m.nodes) {
    if (x.kind !== 'fight' && x.kind !== 'elite' && x.kind !== 'boss') continue;
    const rr = rng(`arise|horde|${seed}|${x.id}`);
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rr() * xs.length)];
    if (hordes.has(x.id)) {
      const [lo, hi] = HORDE.size[rank];
      const family = swarm && rr() < 0.75 ? swarm : lead;
      let foes = crowd(poolOf(family, from, []), lo + Math.floor(rr() * (hi - lo + 1)), rr);
      const above = RANKS[Math.max(...from.map((r) => rankIdx(r))) + 1] as Rank;
      if (rank !== 'E' && rr() < HORDE.leader.odds) {
        const heads = [family, ...(FODDER_NEAR[family] ?? [])].map((f) => weakOf(f, [above])).find((xs) => xs.length) ?? [];
        if (heads.length) { foes = [pick(heads), ...foes.slice(1)]; x.leader = true; }
      }
      if (foes.length) { x.foes = []; x.fodder = foes; x.horde = true; }
      continue;
    }
    const foes = x.foes ?? [];
    const [lo, hi] = FODDER.room[rank];
    const n = x.kind === 'fight' ? lo + Math.round((hi - lo) * Math.min(1, Math.max(0, depth(x) + (rr() - 0.5) * 0.3))) - foes.length : FODDER.guard[rank];
    const add = crowd(pool(familyOf(pick(foes)) || lead, foes), Math.min(n, FODDER.cap - foes.length), rr);
    if (add.length) x.fodder = add;
  }
  return m;
}

/** What a Gate's usual creature is: the middle of the ones its fights hold. */
const usual = new Map<string, { hp: number; atk: number; power: number }>();
function usualOf(d: Dungeon) {
  const key = d.mobs.join();
  if (!usual.has(key)) {
    const all = d.mobs.map((id) => enemyById(id)!).map((e) => ({ v: derive(e.base), p: powerOf(e.base) }));
    const mean = (f: (x: (typeof all)[number]) => number) => all.reduce((n, x) => n + f(x), 0) / Math.max(1, all.length);
    usual.set(key, { hp: mean((x) => x.v.maxHp), atk: mean((x) => Math.max(x.v.patk, x.v.mpow)), power: mean((x) => x.p) });
  }
  return usual.get(key)!;
}

/**
 * A fodder creature in one of this Gate's fights: its own kind's shape, raised to the Gate, with a share of its usual
 * creature's HP and hit whatever its own were. It strikes with its plain attack and nothing else.
 */
export function fodderSpec(d: Dungeon, e: Enemy, horde: boolean, leads: boolean): Pick<UnitSpec, 'base' | 'kit' | 'hpMult' | 'atkMult'> {
  const u = usualOf(d);
  const k = (u.power * FODDER.body) / Math.max(1, powerOf(e.base));
  const base = Object.fromEntries(Object.entries(e.base).map(([s, v]) => [s, Math.max(1, Math.round(v * k))])) as unknown as Attrs;
  const v = derive(base);
  const plain = (e.kit ?? []).map((n) => ability(n)).find((a) => !!a && a.cd === 0 && a.profile === 'single' && !a.inflicts.length);
  const hp = u.hp * FODDER.hp * (horde ? HORDE.hp : 1) * (leads ? HORDE.leader.hp : 1);
  const atk = u.atk * FODDER.atk * (horde ? HORDE.atk[d.rank as Rank] : 1) * (leads ? HORDE.leader.atk : 1);
  const own = plain?.type === 'magic' ? v.mpow : v.patk;
  return {
    base, kit: plain ? [plain.name] : [],
    hpMult: hp / v.maxHp,
    atkMult: atk / Math.max(1, own),
  };
}
