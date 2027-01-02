/** What caches, vaults and events hold (`data/finds.ts`): different from one to the next, and paid only as the run ends. */
import { describe, expect, it } from 'vitest';
import { FINDS, FIND_SIZE, VAULT_KINDS } from '@/data/finds';
import * as forge from '@/core/forge';
import { ALL_DUNGEONS, isPractice } from '@/core/gates';
import { build, mapSeed } from '@/core/map';
import * as raid from '@/core/raid';
import * as shop from '@/core/shop';
import { typicalHunter } from '@/core/typical';
import type { Dungeon, Rank } from '@/core/types';
import { dayKey } from '@/core/util';

const now = Date.UTC(2026, 5, 1, 12);
const gates = ALL_DUNGEONS.filter((d) => d.rank === 'B' && !isPractice(d));
/** Open every room of a kind across the grade's Gates for some days, each on a run of its own that stands beside it. */
function opened(kind: 'treasure' | 'vault', days: number) {
  const out: { d: Dungeon; res: raid.StepResult; run: NonNullable<ReturnType<typeof raid.begin>>; s: ReturnType<typeof typicalHunter> }[] = [];
  const s0 = typicalHunter(42, 'B', 'finds');
  for (const d of gates) for (let k = 0; k < days; k++) {
    const at = now + k * 864e5;
    const m = build(d, mapSeed(d, dayKey(at)));
    for (const x of m.nodes.filter((n) => n.kind === kind && !n.shadow && !n.secret)) {
      const s = structuredClone(s0);
      const run = raid.begin(s, d, at);
      run.path = m.nodes.filter((n) => n.id !== x.id && n.id !== m.start && n.kind !== 'boss').map((n) => n.id);
      run.at = run.path.length;
      const res = raid.choose(s, d, run, x.id, at);
      if (res) out.push({ d, res, run, s });
    }
  }
  return out;
}
const kindsOf = (f: raid.Find) => [f.item && 'whole', f.shards && 'shards', ...Object.keys(f.kit ?? {}).map((k) => (k === 'survey' ? 'survey' : 'supply')),
  ...Object.keys(f.mats ?? {}).map((id) => { const k = forge.materialById(id)!.kind; return k === 'part' ? 'parts' : k; })].filter((x): x is string => !!x);

describe('what a cache holds', () => {
  const all = opened('treasure', 12);
  const vaults = opened('vault', 8);

  it('is every kind its table offers, none of them most of the time', () => {
    const n: Record<string, number> = {};
    for (const { res } of all) for (const k of new Set(kindsOf(res))) n[k] = (n[k] ?? 0) + 1;
    for (const [k, w] of Object.entries(FINDS.cache)) if (w >= 10) expect(n[k] ?? 0, k).toBeGreaterThan(0);
    for (const [k, x] of Object.entries(n)) expect(x / all.length, k).toBeLessThan(0.6);
    // Two caches in a row are seldom the same.
    const said = all.map(({ res }) => kindsOf(res).sort().join('+'));
    expect(said.filter((x, i) => i && x === said[i - 1]).length / said.length).toBeLessThan(0.4);
  });

  it('is never nothing, and a vault is the Gate\u2019s own alloy and more besides', () => {
    for (const { res } of all) expect(kindsOf(res).length).toBeGreaterThan(0);
    expect(vaults.length).toBeGreaterThan(5);
    for (const { d, res } of vaults) {
      const n = res.mats?.[forge.alloyId(d.rank as Rank)] ?? 0;
      expect(n).toBeGreaterThanOrEqual(FIND_SIZE.alloy.vault[0]);
      expect(kindsOf(res).length).toBeGreaterThan(1);
      expect(kindsOf(res).length).toBeLessThanOrEqual(1 + VAULT_KINDS);
    }
  });

  it('is handed over as the run ends, and lost by a party carried out', () => {
    const found = all.find(({ res }) => Object.keys(res.kit ?? {}).some((k) => k !== 'survey'))!;
    const [id, n] = Object.entries(found.res.kit!)[0] as [Parameters<typeof shop.held>[1], number];
    const was = shop.held(found.s, id);
    const lost = structuredClone(found.s);
    const r = raid.finish(found.s, found.d, found.run, 'cleared', now);
    expect(r.kit?.[id]).toBe(n);
    expect(shop.held(found.s, id)).toBe(was + n);
    const r2 = raid.finish(lost, found.d, structuredClone(found.run), 'defeated', now);
    expect(r2.kit).toBeNull();
    expect(shop.held(lost, id)).toBe(was);
  });

  it('is paid in shards where there is no room for it', () => {
    const s = typicalHunter(42, 'B', 'finds');
    s.stock.flash = shop.THROW_MAX;
    const shards = s.wallet.shards;
    const got = shop.hand(s, 'flash', 2);
    expect(got.kept).toBe(0);
    expect(s.wallet.shards - shards).toBe(got.shards);
    expect(got.shards).toBeGreaterThan(0);
  });
});
