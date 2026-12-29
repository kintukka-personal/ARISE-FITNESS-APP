/**
 * ITEM BAG: what the hunter carries and is not wearing, by what it is for. Gear waiting to be worn or recycled, the
 * supplies a Gate is walked into with, the materials the Forge asks for, and the sets being gathered. What is worn is
 * Equipment's (`screens/Gear.tsx`), so the two windows never show the same thing.
 */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { sfx } from '@/audio/audio';
import { opens } from '@/core/opens';
import * as engr from '@/core/engravings';
import * as forge from '@/core/forge';
import * as gear from '@/core/gear';
import * as shop from '@/core/shop';
import { THROWABLES, throwReachText } from '@/core/combat';
import type { Item, Rank, Save } from '@/core/types';
import { RANKS } from '@/core/types';
import { SURVEY } from '@/data/association';
import { SETS } from '@/data/sets';
import { checkAwards, drinkHeld, readyThrow } from '@/app/flow';
import * as store from '@/store';
import { useSave } from '@/store';
import { EngravedBadge } from '@/ui/engrave';
import { Btn, Facts, GearArt } from '@/ui/components';
import { buzz } from '@/ui/feedback';
import { MatList, bundleText } from '@/ui/forge';
import { GearPic } from '@/ui/gearpic';
import { Glyph, Icon, Sign } from '@/ui/icons';
import { Reach } from '@/ui/keyed';
import { openSheet, sys, toast } from '@/ui/overlays';
import { powerGap, powerText } from '@/ui/power';
import { ShopArt, type ShopArtId } from '@/ui/shopart';
import * as system from '@/ui/system';
import { openExchange } from './Exchange';
import { Materials } from './Forge';
import { Codex, openEquipment, openItem } from './Gear';

const rarity = (r: string) => gear.RARITY[r as Rank]?.name ?? r;
const KINDS = ['Weapon', 'Off-Hand', 'Head', 'Chest', 'Hands', 'Legs', 'Feet', 'Amulet', 'Ring'] as const;

export type BagView = 'gear' | 'supplies' | 'materials' | 'sets';
type Sort = 'score' | 'rarity' | 'newest' | 'quality';
const SORTS: { key: Sort; name: string }[] = [
  { key: 'score', name: 'Best first' }, { key: 'rarity', name: 'Rarest' }, { key: 'newest', name: 'Newest' }, { key: 'quality', name: 'Quality' },
];

/** What is held and not worn. */
export const spare = (s: Save) => s.items.filter((it) => !gear.slotOf(s, it));

/** Everything carried into a Gate, in the order it is reached for. */
const SUPPLIES = ['hp', 'mp', 'revive', 'survey', ...THROWABLES.map((k) => k.id)] as const;
/** Supplies held, all told: the bag's own count of them. */
export const suppliesHeld = (s: Save) => SUPPLIES.reduce((n, id) => n + shop.held(s, id), 0);

export function openInventory(view?: BagView) {
  const s = store.get();
  // It opens on what there is: gear waiting, or else the supplies.
  const first = view ?? (spare(s).length || !suppliesHeld(s) ? 'gear' : 'supplies');
  openSheet({ title: 'Item Bag', system: { icon: null, kind: 'gear' }, render: () => <Bag initial={first} /> });
}

function Bag({ initial }: { initial: BagView }) {
  const s = useSave();
  const [view, setView] = useState<BagView>(initial);
  // Leaving the bag is looking at it: nothing in it is New after.
  useEffect(() => () => { if ((store.get().newItems ?? []).length) store.update(gear.seeAllItems); }, []);
  const kinds = forge.allMaterials().filter((m) => forge.held(s, m.id) > 0).length;
  const sets = SETS.filter((x) => gear.heldOf(s, x.id).size >= gear.setPieces(x.id).length).length;
  const tabs: { key: BagView; name: string; n: ComponentChildren; glyph: string; dot?: boolean }[] = [
    { key: 'gear', name: 'Gear', n: spare(s).length, glyph: 'Chest', dot: gear.upgradeCount(s) > 0 || gear.offers(s).length > 0 },
    { key: 'supplies', name: 'Supplies', n: suppliesHeld(s), glyph: 'potion' },
    ...(opens(s, 'forge') ? [{ key: 'materials' as const, name: 'Materials', n: kinds, glyph: 'ingot' }] : []),
    { key: 'sets', name: 'Sets', n: `${sets}/${SETS.length}`, glyph: 'star' },
  ];
  return (
    <div class="stack bag">
      <div class="bagtabs" role="tablist" aria-label="Item Bag">
        {tabs.map((t) => (
          <button type="button" key={t.key} role="tab" aria-selected={view === t.key} class={`bagtab ${view === t.key ? 'is-on' : ''}`} onClick={() => { sfx.tap(); setView(t.key); }}>
            <Sign name={t.glyph} />
            <b>{t.name}</b>
            <small class="num">{t.n}</small>
            {t.dot && <i class="bagtab__dot" aria-label="Better than worn" />}
          </button>
        ))}
      </div>
      {view === 'gear' ? <Spare /> : view === 'supplies' ? <Supplies /> : view === 'materials' ? <Materials /> : <Codex />}
    </div>
  );
}

// ------------------------------------------------------------------ gear, not worn

const sorted = (s: Save, list: Item[], by: Sort) => {
  const order = new Map(s.items.map((x, i) => [x.id, i]));
  const rk = (it: Item) => RANKS.indexOf((gear.defOf(it)?.rank ?? 'E') as Rank);
  const best = (it: Item) => Number(gear.beatsWorn(s, it));
  return list.slice().sort((a, b) => {
    if (by === 'rarity') return rk(b) - rk(a) || gear.score(b) - gear.score(a);
    if (by === 'newest') return (order.get(b.id) ?? 0) - (order.get(a.id) ?? 0);
    if (by === 'quality') return gear.quality(b) + (b.over ?? 0) * 10 - gear.quality(a) - (a.over ?? 0) * 10 || gear.score(b) - gear.score(a);
    return best(b) - best(a) || gear.score(b) - gear.score(a);
  });
};

/** A piece that can go: not worn, not starred. */
const loose = (s: Save, it: Item) => !gear.slotOf(s, it) && !s.favourites.includes(it.id);

function Spare() {
  const s = useSave();
  const [kind, setKind] = useState<string>('All');
  const [sort, setSort] = useState<Sort>('score');
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const mine = spare(s);
  const list = sorted(s, mine.filter((it) => kind === 'All' || gear.defOf(it)?.slot === kind), sort);
  const kinds = KINDS.filter((k) => mine.some((it) => gear.defOf(it)?.slot === k));
  const better = Object.keys(gear.autoPlan(s)).length;
  // The last of a kind gone, its tab goes too.
  useEffect(() => { if (kind !== 'All' && !kinds.includes(kind as (typeof KINDS)[number])) setKind('All'); }, [kinds.join()]);

  const toggleAll = (ids: string[], on: boolean) => setPicked((p) => (on ? p.filter((x) => !ids.includes(x)) : [...new Set([...p, ...ids])]));
  const chosen = picked.map((id) => s.items.find((x) => x.id === id)).filter((x): x is Item => !!x && loose(s, x));
  const worth = forge.salvageOf(chosen);
  const equipAll = () => {
    const n = store.update(gear.autoEquip);
    sfx.success();
    buzz([16, 26, 22]);
    toast(`${n} slot${n === 1 ? '' : 's'} improved.`, 'good');
    void checkAwards();
  };
  const recycle = async () => {
    if (!chosen.length) return;
    const ok = await sys(system.offer([
      'Would you like to recycle these items?',
      `Items: ${chosen.length}`,
      system.gain(bundleText(worth)),
      system.red('A recycled item cannot be recovered.'),
    ], 'system', 'Recycle', 'Cancel'));
    if (ok !== true) return;
    const r = store.update((x) => forge.recycleSome(x, chosen.map((c) => c.id)));
    sfx.success();
    toast(`${r.count} recycled: ${bundleText(r.got)}`, 'good');
    setPicked([]);
    setPicking(false);
  };

  if (!mine.length) return (
    <>
      <div class="bagnone">
        <span class="bagnone__pic"><GearPic kind="chest" rank="E" /><GearPic kind="sword" rank="E" /><GearPic kind="head" rank="E" /></span>
        <b>No spare gear</b>
        <p>Gear found in Gates or made at the Forge waits here until you wear it or recycle it.</p>
      </div>
      <WornRow />
    </>
  );
  return (
    <div class={`stack baggear ${picking ? 'is-picking' : ''}`}>
      {better > 0 && !picking && (
        <div class="bagbetter">
          <span><b>Better than worn</b><small>Slots: <span class="num">{better}</span></small></span>
          <Btn kind="gold" size="sm" onClick={equipAll}>Equip All</Btn>
        </div>
      )}
      {kinds.length > 1 && (
        <div class="bagkinds" role="tablist" aria-label="Kind">
          {['All', ...kinds].map((k) => (
            <button type="button" key={k} role="tab" aria-selected={kind === k} class={`bagkind ${kind === k ? 'is-on' : ''}`} onClick={() => { sfx.tap(); setKind(k); }}>
              {k}<small class="num">{k === 'All' ? mine.length : mine.filter((it) => gear.defOf(it)?.slot === k).length}</small>
            </button>
          ))}
        </div>
      )}
      <div class="bagtools">
        {picking ? (
          // A rarity to each cell: what can go, counted, and one tap to take it all.
          <div class="qsel__row" role="group" aria-label="Quick select">
            {(['E', 'D', 'C', 'B', 'A', 'S'] as const).map((r) => {
              const ids = mine.filter((it) => gear.defOf(it)?.rank === r && loose(s, it)).map((x) => x.id);
              const on = ids.length > 0 && ids.every((id) => picked.includes(id));
              return (
                <button type="button" key={r} aria-pressed={on} disabled={!ids.length} class={`qsel__cell ${on ? 'is-on' : ''}`} data-rarity={r}
                  aria-label={`${rarity(r)}: ${ids.length}`} onClick={() => { sfx.tap(); toggleAll(ids, on); }}>
                  <b>{r}</b><small class="num">{ids.length}</small>
                </button>
              );
            })}
          </div>
        ) : (
          <button type="button" class="bagtools__sort" onClick={() => { sfx.tap(); setSort(SORTS[(SORTS.findIndex((x) => x.key === sort) + 1) % SORTS.length].key); }}>
            <Glyph name="swap" /><small>Sort</small><b>{SORTS.find((x) => x.key === sort)!.name}</b>
          </button>
        )}
        <button type="button" aria-pressed={picking} class={`bagtools__pick ${picking ? 'is-on' : ''}`} onClick={() => { sfx.tap(); setPicking(!picking); setPicked([]); }}>
          <Icon name={picking ? 'close' : 'trash'} />{picking ? 'Cancel' : 'Recycle'}
        </button>
      </div>
      <ul class="bagrows">
        {list.map((it) => <SpareRow key={it.id} it={it} picking={picking} picked={picked.includes(it.id)}
          onPick={() => setPicked((p) => (p.includes(it.id) ? p.filter((x) => x !== it.id) : [...p, it.id]))} />)}
      </ul>
      {!picking && <WornRow />}
      {picking && (
        <div class="bagbar">
          <span class="bagbar__sum"><span><b class="num">{chosen.length}</b> selected</span><MatList b={worth} gain /></span>
          <Btn kind="danger" disabled={!chosen.length} onClick={() => void recycle()}>Recycle</Btn>
        </div>
      )}
    </div>
  );
}

/** A piece waiting: what it is, what it is beside the one worn, and Equip. The row opens its card. */
function SpareRow({ it, picking, picked, onPick }: { it: Item; picking: boolean; picked: boolean; onPick: () => void }) {
  const s = useSave();
  const d = gear.defOf(it)!;
  const other = gear.counterpart(s, it);
  const diff = gear.delta(it, other).score;
  const up = gear.beatsWorn(s, it) || !other;
  const starred = s.favourites.includes(it.id);
  const cut = it.engr ? engr.engravingById(it.engr) : undefined;
  const wear = () => {
    store.update((x) => gear.equip(x, it.id));
    sfx.success();
    buzz([12, 22]);
    toast(`${d.name} equipped.`, 'xp');
    void checkAwards();
  };
  return (
    <li class={`bagrow ${picked ? 'is-picked' : ''} ${up ? 'is-up' : ''} ${picking && starred ? 'is-locked' : ''}`} data-rarity={d.rank}>
      <button type="button" class="bagrow__open" aria-pressed={picking ? picked : undefined} disabled={picking && starred}
        aria-label={`${d.name}, ${rarity(d.rank)} ${d.slot}, score ${powerText(gear.score(it))}${up ? ', better than worn' : ''}${gear.isNew(s, it.id) ? ', new' : ''}${starred ? ', starred' : ''}`}
        onClick={() => { sfx.tap(); if (picking) { onPick(); return; } if (gear.isNew(store.get(), it.id)) store.update((x) => gear.seeItem(x, it.id)); openItem(it.id); }}>
        <span class="bagrow__art"><GearArt item={it} size={58} plain />{cut && <EngravedBadge e={cut} dormant={engr.dormant(s, it)} />}{gear.isNew(s, it.id) && <span class="bagrow__new">New</span>}</span>
        <span class="bagrow__text">
          <b>{d.name}</b>
          <small><Facts items={[<span class="bagrow__kind">{rarity(d.rank)} {d.slot}</span>, starred ? <Glyph name="star" class="fav" /> : null]} /></small>
        </span>
        <span class="bagrow__score">
          <b class="num">{powerText(gear.score(it))}</b>
          {other && <small class={`num ${diff > 0 ? 'is-up' : diff < 0 ? 'is-down' : ''}`}>{diff > 0 ? '▲' : diff < 0 ? '▼' : '='} {powerGap(diff)}</small>}
        </span>
      </button>
      {picking ? <span class="bagrow__tick" aria-hidden="true"><Glyph name={starred ? 'lock' : 'check'} /></span>
        : <Btn size="sm" kind={up ? 'gold' : 'ghost'} onClick={wear}>Equip</Btn>}
    </li>
  );
}

/** What is worn, a line of it, on the way to Equipment. */
function WornRow() {
  const s = useSave();
  const on = gear.worn(s);
  return (
    <button type="button" class="bagworn" onClick={() => { sfx.tap(); openEquipment(); }}>
      <span class="bagworn__text"><b>Worn</b><small>Slots: <span class="num">{on.length}/{gear.SLOTS.length}</span></small></span>
      <span class="bagworn__pics" aria-hidden="true">{on.slice(0, 6).map((it) => <GearArt key={it.id} item={it} size={30} plain />)}</span>
      <Glyph name="chevron" />
    </button>
  );
}

// ------------------------------------------------------------------ supplies

interface Supply { id: string; art: ShopArtId; name: string; does: string; where: string; n: number; max?: number; act?: { label: string; off?: string | null; go: () => void } }

function Supplies() {
  const s = useSave();
  const carried = (id: 'hp' | 'mp'): Supply => {
    const p = shop.POTIONS.find((x) => x.id === id)!;
    const n = shop.held(s, id);
    return { id, art: id, name: p.name, does: p.effect, where: id === 'hp' ? 'Now or in a fight' : 'Now or between rooms', n, max: id === 'hp' ? shop.satchelMax(s) : undefined,
      act: { label: 'Drink', off: shop.potionIdle(s, id), go: () => { drinkHeld(id); } } };
  };
  const rows: Supply[] = [
    carried('hp'), carried('mp'),
    { id: 'revive', art: 'revive', name: shop.REVIVE.name, does: `Revive ally at ${shop.REVIVE.hp * 100}% HP`, where: 'Between rooms', n: shop.held(s, 'revive'), max: shop.REVIVE.max },
    { id: 'survey', art: 'survey', name: SURVEY.name, does: 'Charts every room', where: 'Before or inside a Gate', n: shop.held(s, 'survey') },
    ...THROWABLES.map((k): Supply => ({
      id: k.id, art: k.id as ShopArtId, name: k.name, does: `${k.status} on ${throwReachText(k.reach)}`, where: 'In a fight', n: shop.held(s, k.id), max: shop.THROW_MAX,
      act: { label: 'Ready', off: shop.readied(s) === k.id ? 'Readied' : null, go: () => readyThrow(k.id) },
    })),
  ];
  const sold = opens(s, 'exchange');
  return (
    <ul class="bagrows">
      {[...rows].sort((a, b) => Number(b.n > 0) - Number(a.n > 0)).map((r) => (
        <li key={r.id} class={`bagrow is-supply ${r.n ? '' : 'is-none'}`}>
          <span class="bagrow__open">
            <span class="bagrow__art"><ShopArt id={r.art} size={52} /></span>
            <span class="bagrow__text"><b>{r.name}</b><small class="bagrow__does"><Reach text={r.does} /></small><small>{r.where}</small></span>
            <span class="bagrow__score"><b class="num">{r.n}{r.max ? <small>/{r.max}</small> : null}</b></span>
          </span>
          {r.n > 0
            ? r.act && <Btn size="sm" kind={r.act.off ? 'ghost' : 'primary'} disabled={!!r.act.off} onClick={r.act.go}>{r.act.off ?? r.act.label}</Btn>
            : sold && <Btn size="sm" kind="ghost" onClick={() => openExchange(r.id === 'hp' || r.id === 'mp' ? 'potions' : 'gates')}>Buy</Btn>}
        </li>
      ))}
    </ul>
  );
}
