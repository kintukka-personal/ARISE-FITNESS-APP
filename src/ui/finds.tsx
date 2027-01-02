/**
 * What a room gave, drawn: the thing itself under the room's emblem, for a cache, a vault, an event, a landmark, a trap, a
 * shrine, a Font and a rest alike (the owner's call: a reward is shown as what it is, never as a line of text). A piece is
 * turned over by its grade, a blessing is its card, and everything else is a tile: its picture, its figure, its name. The
 * System's words for it (`system.outcome`) are what a screen reader hears.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import * as forge from '@/core/forge';
import type { Find, Resolution } from '@/core/raid';
import { stockName } from '@/core/shop';
import type { StockId } from '@/core/types';
import { group } from '@/core/util';
import { HONE_LEVELS } from '@/data/nodes';
import { BoonCard } from './boons';
import { hasStatusMark } from './effects';
import { bundleText, MatArt, ordered } from './forge';
import { Glyph, Icon, Shard, SKILL_GLYPH } from './icons';
import { LootCell, useReveal } from './loot';
import { ShopArt } from './shopart';
import * as system from './system';
import { gearDef } from '@/core/gear';

interface TileOf { key: string; art: ComponentChildren; n: string; name: string; tier?: string; cls?: string }
const plus = (n: number, unit = '') => `${n < 0 ? '-' : '+'}${group(Math.abs(n))}${unit}`;

/** Tiles in a row, each coming up after the one before. */
function Tiles({ of, from = 0 }: { of: TileOf[]; from?: number }) {
  return (
    <span class="rmats finds">
      {of.map((t, i) => (
        <span key={t.key} class={`rmat ${t.cls ?? ''}`} data-tier={t.tier} style={`animation-delay: ${180 + (from + i) * 90}ms`}>
          <span class="rmat__art">{t.art}</span>
          <b class={`num ${t.cls === 'is-cost' ? 'warn' : 'grant'}`}>{t.n}</b>
          <small>{t.name}</small>
        </span>
      ))}
    </span>
  );
}

const findTiles = (f: Find): TileOf[] => [
  ...(f.shards ? [{ key: 'shards', art: <Shard size={26} />, n: plus(f.shards), name: 'Mana Shards', cls: 'is-shards' }] : []),
  ...Object.entries(f.kit ?? {}).map(([id, n]) => ({ key: id, art: <ShopArt id={id as StockId} size={38} />, n: plus(n ?? 0), name: stockName(id as StockId) })),
  ...ordered(f.mats ?? {}).map(([id, n]) => ({ key: id, art: <MatArt id={id} size={34} />, n: plus(n), name: forge.materialById(id)?.name ?? id, tier: forge.materialById(id)?.rank })),
];

/** A piece found, turned over by its grade as the results turn over what a run found, as soon as it shows. */
function PieceFind({ defId }: { defId: string }) {
  const [loot] = useState(() => [{ defId }]);
  const turn = useReveal(loot);
  useEffect(() => { const t = setTimeout(() => turn.reveal(0), 260); return () => clearTimeout(t); }, []);
  return (
    <>
      {turn.flash}
      <div class={`loot loot--cache ${turn.quake ? 'is-quake' : ''}`}>
        <div class="haul"><LootCell loot={loot[0]} i={0} state={turn.stateOf(0)} onTap={() => turn.reveal(0)} /></div>
      </div>
    </>
  );
}

/** What was found: a piece turned over, then the rest in tiles. */
export function Finds({ f }: { f: Find }) {
  const tiles = findTiles(f);
  return <>{f.item && <PieceFind defId={f.item} />}{tiles.length > 0 && <Tiles of={tiles} />}</>;
}
export const foundAny = (f: Find) => !!f.item || findTiles(f).length > 0;

/** What a choice did, beside what it found: HP, MP, fatigue and statuses, a gain in green and a cost in red. */
function effectTiles({ effect: e }: Resolution): TileOf[] {
  const out: TileOf[] = [];
  const pct = (x: number) => plus(Math.round(x * 100), '%');
  if (e.hurt) out.push({ key: 'hurt', art: <Icon name="hp" size={34} />, n: pct(-e.hurt), name: 'HP', cls: 'is-cost' });
  if (e.heal) out.push({ key: 'heal', art: <Icon name="hp" size={34} />, n: pct(e.heal), name: 'Party HP' });
  if (e.mana) out.push({ key: 'mana', art: <Icon name="mp" size={34} />, n: pct(e.mana), name: 'MP', cls: e.mana < 0 ? 'is-cost' : '' });
  if (e.fatigue) out.push({ key: 'fatigue', art: <Glyph name="bolt" size={28} />, n: plus(e.fatigue), name: 'Fatigue', cls: e.fatigue > 0 ? 'is-cost' : '' });
  if (e.status) out.push({ key: 'status', art: <Glyph name={hasStatusMark(e.status) ? `st-${e.status}` : 'skull'} size={28} />, n: e.status, name: 'Debuff', cls: 'is-cost' });
  return out;
}

/** Everything an event, a landmark, a trap, a shrine or a Font did. */
export function Outcome({ r }: { r: Resolution }) {
  const tiles = [...findTiles(r), ...effectTiles(r)];
  if (!r.item && !tiles.length && !r.blessing) return null;
  const said = system.outcome(r.effect, { shards: r.shards, item: r.item ? gearDef(r.item)?.name : undefined, mats: r.mats ? bundleText(r.mats) : undefined });
  return (
    <div class="nodepanel__spoils" role="group" aria-label={said.map((l) => l.replace(/<[^>]+>/g, '')).join('. ') || 'Blessing'}>
      {r.item && <PieceFind defId={r.item} />}
      {r.blessing && <BoonCard id={r.blessing} tier={r.tier ?? 1} />}
      {tiles.length > 0 && <Tiles of={tiles} />}
    </div>
  );
}

/** What a rest gave. */
export function RestGave({ pick, potions, heal }: { pick: { kind: string; skill?: string }; potions: number; heal: number }) {
  const tiles: TileOf[] = pick.kind === 'heal' ? [{ key: 'heal', art: <Icon name="hp" size={34} />, n: plus(heal, '%'), name: 'Party HP' }]
    : pick.kind === 'steady' ? [
      { key: 'clear', art: <Icon name="shield" size={34} />, n: 'Cleared', name: 'Debuffs' },
      ...(potions > 0 ? [{ key: 'hp', art: <ShopArt id="hp" size={38} />, n: plus(potions), name: stockName('hp') }] : []),
    ] : [{ key: 'hone', art: <Icon name={SKILL_GLYPH[pick.skill ?? ''] ?? 'bolt'} size={34} />, n: `${plus(HONE_LEVELS)} level`, name: pick.skill ?? '' }];
  return <div class="nodepanel__spoils"><Tiles of={tiles} /></div>;
}
