/**
 * The hunter's gear, in the System's frame: what is worn (`Equipment`), the hunter standing in it with a square to each
 * slot, each slot's own window to swap what is worn there, a piece's own card, every set and design found (the Item
 * Bag's Sets, `screens/Bag.tsx`), a set's own window, and the loadouts.
 * Pieces are forged at the Forge (`screens/Forge.tsx`) and recycled here for materials. Every number
 * comes from `core/gear.ts` and `core/forge.ts`; the screens only show and ask.
 */
import { powerGap, powerText } from '@/ui/power';
import * as engr from '@/core/engravings';
import { AttunedTriad, EngravingBlock, openCodex } from '@/ui/engrave';
import { TemperBlock, TemperLine, temperValue } from '@/ui/temper';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { sfx } from '@/audio/audio';
import * as gear from '@/core/gear';
import { overCap } from '@/core/ascension';
import { walkerOf } from '@/core/walkers';
import { dungeonById } from '@/core/gates';
import * as forge from '@/core/forge';
import type { GearDef, Item, Rank, SlotKey, Stat } from '@/core/types';
import { RANKS, STATS } from '@/core/types';
import { group } from '@/core/util';
import { setById, SETS, type GearSet } from '@/data/sets';
import { BOONS, boonText, TIERS } from '@/data/blessings';
import { checkAwards } from '@/app/flow';
import * as store from '@/store';
import { useSave } from '@/store';
import * as system from '@/ui/system';
import { Btn, Empty, Facts, GearArt, IconBtn, RankPlate, Section, SetMark, Shards } from '@/ui/components';
import { buzz, flash } from '@/ui/feedback';
import { CostGrid, bundleText } from '@/ui/forge';
import { Glyph, STAT_ICON, Sign, Icon, PowerMark } from '@/ui/icons';
import { openSheet, sys, toast } from '@/ui/overlays';
import { GearPic, HunterFigure, picOf, type PicKind } from '@/ui/gearpic';
import { licensedRank } from '@/core/licence';
import { openInventory } from './Bag';
import { openBlueprint } from './Forge';
import { Familiarity } from '@/ui/familiarity';
import { TEMPER_FROM } from '@/data/temper';

const unit = (x: number) => Math.max(0, Math.min(1, x));
const signed = (n: number, digits = 1) => `${n < 0 ? '-' : '+'}${Math.abs(n).toFixed(digits).replace(/\.0$/, '')}`;
const rarity = (r: string) => gear.RARITY[r as Rank]?.name ?? r;

// ------------------------------------------------------------------ the sets

/** Every design found, by rarity, then every set as a row by rarity: how much of it is held, worn and known. */
export function Codex() {
  const s = useSave();
  return (
    <div class="stack codex">
      <Collection />
      {(['C', 'B', 'A', 'S'] as const).map((r) => {
        const sets = SETS.filter((x) => x.kind === 'armour' && gear.setPieces(x.id)[0]?.rank === r);
        const done = sets.filter((x) => gear.heldOf(s, x.id).size >= gear.setPieces(x.id).length).length;
        return (
          <Section key={r} title={`${rarity(r)} armour sets`} right={<span class="num">{done}/{sets.length}</span>}>
            <div class="setrows">{sets.map((x) => <CodexRow key={x.id} set={x} />)}</div>
          </Section>
        );
      })}
      <Section title="Jewellery sets" right={<span class="num">{SETS.filter((x) => x.kind === 'jewellery' && gear.heldOf(s, x.id).size >= gear.setPieces(x.id).length).length}/{SETS.filter((x) => x.kind === 'jewellery').length}</span>}>
        <div class="setrows">{SETS.filter((x) => x.kind === 'jewellery').map((x) => <CodexRow key={x.id} set={x} />)}</div>
      </Section>
    </div>
  );
}

/**
 * Every design found, as a ring: an arc to each rarity, as long as the designs of it found, round the count,
 * after the collection rings of the reference games; beside it each rarity, its count and its bar.
 */
function Collection() {
  const s = useSave();
  const all = [...gear.ALL_GEAR, ...gear.ISSUED];
  const found = new Set(s.found);
  const R = 42;
  const C = 2 * Math.PI * R;
  let at = 0;
  const rows = (['E', 'D', 'C', 'B', 'A', 'S'] as const).map((r) => {
    const of = gear.ALL_GEAR.filter((x) => x.rank === r);
    return { r, n: of.filter((x) => found.has(x.id)).length, of: of.length };
  });
  return (
    <section class="sysbox collect" aria-label={`Designs discovered: ${s.found.length} of ${all.length}`}>
      <span class="collect__ring" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r={R} class="collect__track" />
          {rows.map(({ r, n }) => {
            const len = (n / Math.max(1, all.length)) * C;
            const el = <circle key={r} cx="50" cy="50" r={R} class="collect__arc" data-rarity={r} stroke-dasharray={`${len} ${C - len}`} stroke-dashoffset={-at} />;
            at += len;
            return el;
          })}
        </svg>
        <span class="collect__hub"><b class="num">{s.found.length}</b><small class="num">/{all.length}</small><small class="label">Designs</small></span>
      </span>
      <ul class="collect__list">
        {rows.map(({ r, n, of }) => (
          <li key={r} data-rarity={r}>
            <span>{rarity(r)}</span>
            <i class="codex__bar"><i style={`width: ${(n / Math.max(1, of)) * 100}%`} /></i>
            <b class="num">{n}<small>/{of}</small></b>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * What a set pays, a line to each tier: `2-piece` and its stats, `4-piece` and its stats and the blessing it
 * grants for every Gate (`[Iron Skin] I` over what it does), each lit once that many are worn.
 */
export function SetTiers({ set, n }: { set: GearSet; n: number }) {
  return (
    <span class="settiers">
      {set.tiers.map((t) => (
        <span key={t.at} class={`setrow__bonus ${n >= t.at ? 'is-on' : ''}`}>
          <b class="pc">{t.at}-piece</b>
          <span class="settiers__what">
            {Object.keys(t.bonus).length > 0 && <Gains parts={bonusParts(t.bonus)} />}
            {t.boon && (
              <span class="settiers__boon">
                <b>[{BOONS[t.boon.id]?.name}] {TIERS[t.boon.tier - 1]}</b>
                <small>{boonText(t.boon.id, t.boon.tier)}</small>
              </span>
            )}
          </span>
        </span>
      ))}
    </span>
  );
}

/** A set as a row of the Sets view: its name, how many held, a square to each piece (held, a blueprint, or still to find), and what two and three pay. It opens the set. */
function CodexRow({ set }: { set: GearSet }) {
  const s = useSave();
  const pieces = gear.setPieces(set.id);
  const held = gear.heldOf(s, set.id);
  const worn = gear.setsIn(gear.worn(s)).get(set.id) ?? 0;
  const best = (d: GearDef) => s.items.filter((x) => x.defId === d.id).sort((a, b) => gear.score(b) - gear.score(a))[0];
  return (
    <button type="button" class={`sysbox setrow codexrow ${held.size >= pieces.length ? 'is-complete' : ''} ${worn >= 2 ? 'is-on' : ''} ${held.size ? '' : 'is-none'}`}
      style={`--set-h: ${gear.setHue(set.id)}`} onClick={() => { sfx.tap(); openSet(set.id); }}
      aria-label={`Set ${set.id}: ${held.size} of ${pieces.length} held${worn ? `, ${worn} worn` : ''}`}>
      <span class="setrow__head">
        <SetMark id={set.id} />
        <b>{set.id}</b>
        <small class="num codexrow__count">{held.size}/{pieces.length}{worn ? <> <span class="codexrow__worn">Worn {worn}</span></> : null}</small>
        <Glyph name="chevron" class="setrow__go" />
      </span>
      <span class="codexrow__body">
        <span class="codexrow__pieces" aria-hidden="true">
          {pieces.map((p) => {
            const it = best(p);
            const bp = forge.knows(s, p.id);
            return (
              <span key={p.id} class={`codexrow__piece ${it ? 'is-held' : bp ? 'is-known' : s.found.includes(p.id) ? 'is-seen' : ''}`}>
                {it ? <GearArt item={it} size={34} /> : <GearPic kind={picOf(p)} rank={p.rank} class="is-ghost" />}
              </span>
            );
          })}
        </span>
        <span class="codexrow__bonus">
          <SetTiers set={set} n={worn} />
        </span>
      </span>
    </button>
  );
}

/** A set: its pieces, held, worn, known as blueprints or still to find, what two and three of them pay, and its home Gate. */
export function SetCard({ set, compact }: { set: GearSet; compact?: boolean }) {
  const s = useSave();
  const pieces = gear.setPieces(set.id);
  const held = gear.heldOf(s, set.id);
  const worn = gear.setsIn(gear.worn(s)).get(set.id) ?? 0;
  const home = dungeonById(set.home);
  const best = (d: GearDef) => s.items.filter((x) => x.defId === d.id).sort((a, b) => gear.score(b) - gear.score(a))[0];
  return (
    <div class={`sysbox setcard ${held.size >= pieces.length ? 'is-complete' : ''} ${worn >= 2 ? 'is-on' : ''}`} style={`--set-h: ${gear.setHue(set.id)}`}>
      {!compact && (
        <header class="setcard__head">
          <span class="setcard__name"><SetMark id={set.id} /><strong>[Set: {set.id}]</strong></span>
          <span class="num"><Facts items={[`${held.size}/${pieces.length}`, worn ? `Worn ${worn}` : null]} /></span>
        </header>
      )}
      <div class="setcard__pieces">
        {pieces.map((p) => {
          const it = best(p);
          const on = it && gear.slotOf(s, it);
          const bp = forge.knows(s, p.id);
          const seen = bp || s.found.includes(p.id);
          return (
            <button type="button" key={p.id} class={`setpiece ${it ? 'is-held' : bp ? 'is-known' : seen ? 'is-seen' : 'is-unknown'} ${on ? 'is-worn' : ''}`} disabled={!it && !bp}
              onClick={() => { sfx.tap(); if (it) openItem(it.id); else if (bp) openBlueprint(p.id); }}
              aria-label={`${p.name}${it ? on ? ', worn' : ', held' : bp ? ', blueprint known' : ', not held'}`}>
              {it ? <GearArt item={it} size={46} /> : <span class={`setpiece__ghost ${bp ? 'is-known' : ''}`}><GearPic kind={picOf(p)} rank={p.rank} class="is-ghost" /></span>}
              <small>{seen ? p.name : '-- --'}</small>
            </button>
          );
        })}
      </div>
      <SetTiers set={set} n={worn} />
      {home && <small class="setcard__home"><Glyph name="gates" /> <Facts items={[home.name, `${home.rank}-Rank`]} /></small>}
    </div>
  );
}

// ------------------------------------------------------------------ the piece

/** ITEM: a piece of gear, on its own sheet. Opening it is looking at it: it is New no more. */
export function openItem(id: string) {
  const at = store.get().items.find((x) => x.id === id);
  const named = at ? gear.defOf(at) : undefined;
  if (at && gear.isNew(store.get(), id)) store.update((x) => gear.seeItem(x, id));
  const close = openSheet({
    title: `Item: ${named?.name ?? 'Unknown'}`,
    system: { icon: null, kind: 'gear' },
    render: () => <ItemCard id={id} close={close} />,
  });
}

/**
 * A piece shown off at the head of its card: its art large in its rarity's light, its rarity and kind,
 * its tags, its score and what it gains over the piece it would replace, and a foot (its quality).
 * The blueprint's card (`screens/Forge.tsx`) is headed the same way.
 */
export function PieceHero({ d, art, tags, score, vs, foot, fx }: { d: GearDef; art: ComponentChildren; tags?: ComponentChildren; score: ComponentChildren; vs?: ComponentChildren; foot?: ComponentChildren; fx?: ComponentChildren }) {
  return (
    <section class="sysbox piecehero" data-rarity={d.rank}>
      {fx}
      <span class="piecehero__art">{art}</span>
      <div class="piecehero__who">
        <span class="piecehero__kind"><RankPlate rank={d.rank} size={18} />{rarity(d.rank)} {d.slot}</span>
        {tags && <span class="piecehero__tags">{tags}</span>}
        <span class="piecehero__score"><span class="label">Equipment Power</span><span class="piecehero__n">{score}{vs}</span></span>
      </div>
      {foot && <div class="piecehero__foot">{foot}</div>}
    </section>
  );
}

/** Another piece, as a row that opens its card: the worn piece a piece is set against. */
export function PieceLink({ it, label }: { it: Item; label: string }) {
  const d = gear.defOf(it);
  return (
    <button type="button" class="sysbox piecelink" data-rarity={d?.rank} onClick={() => { sfx.tap(); openItem(it.id); }}>
      <GearArt item={it} size={38} />
      <span class="piecelink__text"><span class="label">{label}</span><span class="piecelink__name">{d?.name}</span></span>
      <b class="num">{powerText(gear.score(it))}</b>
      <Glyph name="chevron" class="piecelink__go" />
    </button>
  );
}

function ItemCard({ id, close }: { id: string; close: () => void }) {
  const s = useSave();
  const it = s.items.find((x) => x.id === id);
  if (!it) return <Empty>That item is gone.</Empty>;
  const d = gear.defOf(it)!;
  const worn = gear.slotOf(s, it);
  const other = gear.counterpart(s, it);
  const diff = gear.delta(it, other);
  const tag = gear.rollTag(it);
  const set = d.set ? setById(d.set) : undefined;
  const starred = s.favourites.includes(it.id);
  // Its sockets: an engraving for any kind of gear but issued kit, a temper from C-Rank; how many it has and holds.
  const engraves = !!engr.groupOf(it) && !d.issued;
  const tempers = !d.issued && RANKS.indexOf(d.rank as Rank) >= RANKS.indexOf(TEMPER_FROM);
  const mods = Number(engraves) + Number(tempers);
  const filled = Number(engraves && !!it.engr) + Number(tempers && !!it.temper);
  // The moment an upgrade makes it perfect: a stamp of its own over the card's head, played once.
  const [perfected, setPerfected] = useState(0);
  const recycle = async () => {
    const back = forge.salvage(it);
    const kept = it.engr && !engr.known(store.get(), it.engr) ? engr.engravingById(it.engr) : undefined;
    const ok = await sys(system.offer([
      'Would you like to recycle this item?',
      `${system.tag(d.name, 'Item')} Quality ${gear.qualityText(it)}`,
      system.gain(bundleText(back)),
      ...(kept ? [`${system.tag(kept.name, 'Engraving')} is kept in the Codex.`] : []),
      ...(it.temper ? [system.red(`Its temper, ${gear.rollName(it.temper.stat)} ${temperValue(it.temper)}, is lost.`)] : []),
      system.red('A recycled item cannot be recovered.'),
    ], 'gear', 'Recycle', 'Cancel'));
    if (ok !== true) return;
    const got = store.update((x) => forge.recycle(x, it.id));
    if (!got) return;
    sfx.success();
    toast(`${d.name} recycled: ${bundleText(got)}`, 'good');
    if (kept) toast(`[Engraving: ${kept.name}] kept in the Codex.`, 'good');
    close();
  };
  return (
    <div class={`stack itemcard ${perfected ? 'is-perfected' : ''}`} data-rarity={d.rank}>
      <PieceHero d={d} art={<GearArt item={it} size={104} />} fx={perfected ? <PerfectBurst key={perfected} /> : null}
        tags={<>
          {worn && <span class="itag is-worn">Worn: {gear.SLOTS.find((x) => x.key === worn)?.name}</span>}
          {d.set && <span class="itag is-set" style={`--set-h: ${gear.setHue(d.set)}`}><SetMark id={d.set} />{d.set}</span>}
          {tag === 'perfect' && <span class="itag is-perfect">✦ Perfect{it.over ? ` +${it.over}` : ''}</span>}
          {tag === 'peak' && <span class="itag is-perfect">✧ Perfect quality</span>}
          {tag === 'dead' && <span class="itag is-dead">✕ Lowest roll</span>}
          {it.master && <span class="itag is-master">Masterwork</span>}
          {d.issued && <span class="itag">Issued</span>}
        </>}
        score={<b class="num">{powerText(gear.score(it))}</b>}
        vs={other && <span class={`piecehero__vs num ${diff.score > 0 ? 'is-up' : diff.score < 0 ? 'is-down' : ''}`}>{diff.score > 0 ? '▲' : diff.score < 0 ? '▼' : '='} {powerGap(diff.score)}</span>}
        foot={!d.issued && <QualityLine it={it} />} />
      {other && <PieceLink it={other} label="Compared with" />}
      <div class="pieceacts">
        <Btn kind="primary" class="grow" sound="success" onClick={() => {
          store.update((x) => (worn ? gear.unequip(x, worn) : gear.equip(x, it.id)));
          toast(`${d.name} ${worn ? 'stowed' : 'equipped'}.`, 'xp');
          void checkAwards();
        }}>{worn ? 'Unequip' : 'Equip'}</Btn>
        <IconBtn icon="star" on={starred} label={starred ? 'Unstar' : 'Star: kept from recycling'} onClick={() => store.update((x) => gear.toggleFav(x, it.id))} />
        {!worn && !starred && <IconBtn icon="trash" label="Recycle" onClick={() => void recycle()} />}
      </div>
      <section class="sysbox piecepanel">
        <span class="label">Stats</span>
        <ul class="itemstats">
          {gear.coreLines(it).map(([k, t]) => {
            const v = diff.core[k];
            return (
              <li key={k}>
                <Icon name={STAT_ICON[k]} />
                <span>{t}</span>
                {other && v !== undefined && <small class={`num ${v > 0 ? 'is-up' : 'is-down'}`}>{v > 0 ? '▲' : '▼'} {signed(v)}</small>}
              </li>
            );
          })}
          {other && (STATS.filter((k) => !gear.coreOf(it)[k] && diff.core[k]) as Stat[]).map((k) => (
            <li key={`x${k}`} class="is-lost"><Icon name={STAT_ICON[k]} /><span>{k} +0</span><small class="num is-down">▼ {signed(diff.core[k]!)}</small></li>
          ))}
        </ul>
        {(d.rolls ?? []).length > 0 && (
          <>
            <span class="label">Properties</span>
            <ul class="itemrolls">
              {(d.rolls ?? []).map((r, k) => {
                const v = it.rolls[k] ?? r.min;
                const at = r.max > r.min ? (v - r.min) / (r.max - r.min) : 1;
                return (
                  <li key={r.stat}>
                    <span class="itemrolls__name">{(([n, v]) => <>{n} <b class="num">{v}</b></>)(nameAndValue(gear.rollText(it)[k]))}</span>
                    <i class={`itemrolls__bar ${at >= 1 ? 'is-full' : ''}`} aria-hidden="true"><i style={`width: ${unit(at) * 100}%`} />{at > 1 && <b style={`width: ${Math.min(1, at - 1) * 100}%`} />}</i>
                    <small class="num muted">{r.min}-{r.max}{r.pct ? '%' : ''}</small>
                  </li>
                );
              })}
              <TemperLine it={it} />
            </ul>
          </>
        )}
        {d.desc && <p class="itemcard__text">{d.desc}</p>}
        {it.master && <p class="itemcard__text hint">Masterwork of {walkerOf(it.master, d.rank).name}.</p>}
      </section>
      {!d.issued && <Upgrade it={it} onPerfect={() => setPerfected(Date.now())} />}
      {mods > 0 && (
        <Section title="Enhancements" right={<span class="num">{filled}/{mods}</span>}>
          <div class="mods">
            <EngravingBlock it={it} />
            <TemperBlock it={it} />
          </div>
        </Section>
      )}
      {d.slot === 'Weapon' && !d.issued && (
        <Section title="Familiarity">
          <Familiarity defId={d.id} />
        </Section>
      )}
      {set && (
        <Section title={`Set: ${set.id}`} right={<span class="num"><Facts items={[`${gear.heldOf(s, set.id).size}/${gear.setPieces(set.id).length}`, gear.setsIn(gear.worn(s)).get(set.id) ? `Worn ${gear.setsIn(gear.worn(s)).get(set.id)}` : null]} /></span>}>
          <SetCard set={set} compact />
        </Section>
      )}
      {!d.issued && forge.knows(s, d.id) && <BlueprintCard d={d} />}
    </div>
  );
}

/**
 * The way back to the Forge from a piece's card, drawn as the blueprint it is (the owner's call, where a plain row read
 * `Blueprint` over `Forge another`): a drafting sheet in the System's cyan, its grid and its corner marks, the design's
 * art traced on it, `Blueprint` over `Forge another`, how many of it are held and whether its materials are, and the
 * shards it costs. It opens the blueprint.
 */
function BlueprintCard({ d }: { d: GearDef }) {
  const s = useSave();
  const cost = forge.recipe(d);
  const ok = forge.affords(s, cost);
  const held = s.items.filter((x) => x.defId === d.id).length;
  return (
    <button type="button" class={`sysbox bpcard ${ok ? 'is-ready' : ''}`} data-rarity={d.rank} onClick={() => { sfx.tap(); openBlueprint(d.id); }}
      aria-label={`Blueprint: ${d.name}. Forge another. ${held} held, ${ok ? 'materials held' : 'materials missing'}`}>
      <span class="bpcard__sheet" aria-hidden="true"><i /><i /><i /><i /></span>
      <span class="bpcard__art" aria-hidden="true"><GearArt defId={d.id} size={50} /></span>
      <span class="bpcard__text">
        <small class="label"><Sign name="blueprint" />Blueprint</small>
        <b>Forge another</b>
        <small><Facts items={[`${held} held`, <span key="m" class={ok ? 'grant' : 'muted'}>{ok ? 'Materials held' : 'Materials missing'}</span>]} /></small>
      </span>
      <span class="bpcard__cost"><Shards n={cost.shards} /></span>
      <Glyph name="chevron" class="bpcard__go" />
    </button>
  );
}

/** A piece's quality, at the foot of its card: where it rolled between its design's worst and best, the steps still to its best, and any past it. */
function QualityLine({ it }: { it: Item }) {
  const s = useSave();
  const q = gear.quality(it);
  const left = gear.stepsToPerfect(it);
  const cap = overCap(s);
  return (
    <span class="pieceq">
      <span class="label">Quality</span>
      <b class="num">{q}%</b>
      <i class="pieceq__bar" aria-hidden="true">
        <i style={`width: ${q}%`} />
        {[25, 50, 75].map((m) => <span key={m} class="pieceq__tick" style={`left: ${m}%`} />)}
      </i>
      {/* Once perfect, the `✦ Perfect` tag under its name says it, so the line here says nothing more (the owner's call). */}
      {left > 0 && <small class="num">Steps to perfect: {left}</small>}
      {cap > 0 && !left && (
        <span class="pieceq__over" aria-label={`Past perfect: ${it.over ?? 0} of ${cap}`}>
          {Array.from({ length: cap }, (_, i) => <i key={i} class={i < (it.over ?? 0) ? 'is-on' : ''} />)}
        </span>
      )}
    </span>
  );
}

/** The next upgrade step on a piece: what it raises, before and after side by side, and the alloys and shards it takes. Nothing once it is perfect. */
/**
 * A piece made perfect by an upgrade (the owner's call: reaching 100% should be felt): a gold light sweeps the card's
 * head, a ring breaks out from its art with sparks thrown round it, and `Perfect` is stamped across it, then all of it
 * fades and leaves the head as it now stands, its quality bar full and shining.
 */
function PerfectBurst() {
  return (
    <span class="perfectfx" aria-hidden="true">
      <i class="perfectfx__sweep" />
      <i class="perfectfx__ring" />
      {Array.from({ length: 10 }, (_, i) => <i key={i} class="perfectfx__spark" style={`--a: ${i * 36}deg; --d: ${(i % 3) * 60}ms`} />)}
      <b class="perfectfx__stamp">✦ Perfect</b>
    </span>
  );
}

function Upgrade({ it, onPerfect }: { it: Item; onPerfect?: () => void }) {
  const s = useSave();
  const cap = overCap(s);
  const next = gear.upgradeStep(it, cap);
  const cost = forge.upgradeCost(it, cap);
  // Perfect, and as far past it as Ascension allows: the quality line at the card's head says so, and the
  // Temper slot below takes over.
  if (!next || !cost) return null;
  const ok = forge.affords(s, cost);
  return (
    <Section title={next.over ? 'Past perfect' : 'Upgrade'} right={it.up ? <span class="num">Steps taken: {it.up}</span> : <Shards n={cost.shards} />}>
      <div class="sysbox pieceup">
        <span class="pieceup__pair">
          <span class="pieceup__one"><span class="label">Quality</span><b class="num">{gear.qualityText(it)}<Glyph name="chevron" /><span class="pieceup__to">{gear.qualityText(next)}</span></b></span>
          <span class="pieceup__one"><span class="label">Equipment Power</span><b class="num">{powerText(gear.score(it))}<Glyph name="chevron" /><span class="pieceup__to">{powerText(gear.score(next))}</span></b></span>
        </span>
        <CostGrid s={s} c={cost} />
        <Btn kind="gold" disabled={!ok} onClick={() => {
          const short = gear.stepsToPerfect(it);
          if (!store.update((x) => forge.upgrade(x, it.id, cap))) return;
          const now = store.get().items.find((x) => x.id === it.id);
          if (short > 0 && now && gear.stepsToPerfect(now) === 0) {
            // Perfect: the card's head plays it, so it is scrolled to, and the System's gold and the rank's sound mark it.
            sfx.rankUp();
            flash('gold');
            buzz([30, 60, 30, 60, 120]);
            document.querySelector('.sheet.is-top .sheet__body')?.scrollTo({ top: 0, behavior: 'smooth' });
            // The stamp across the card's head says it; a toast would only cover it.
            onPerfect?.();
          } else {
            sfx.success();
            buzz([14, 24]);
            toast(`${gear.defOf(it)?.name} upgraded.`, 'good');
          }
          void checkAwards();
        }}>{ok ? <>Upgrade<span class="btn__aside"><Shards n={cost.shards} /></span></> : s.wallet.shards < cost.shards ? `Mana Shards ${group(s.wallet.shards)}/${group(cost.shards)}` : 'Materials missing'}</Btn>
      </div>
    </Section>
  );
}

// ------------------------------------------------------------------ what is worn

/** EQUIPMENT: what is worn, on the hunter's figure, what it adds, the sets it makes, and the loadouts. */
export function openEquipment() {
  openSheet({ title: 'Equipment', system: { icon: null, kind: 'gear' }, render: () => <Equipment /> });
}

/** Bonuses side by side with space between them, no dot: `PER +4.6   AGI +2.3`. */
export function Gains({ parts, class: cls }: { parts: string[]; class?: string }) {
  return <span class={`gains ${cls ?? ''}`}>{parts.map((p, i) => <span key={i}>{p}</span>)}</span>;
}
export const statParts = (it: Item) => gear.coreLines(it).map(([, t]) => t);
const bonusParts = (b: Record<string, number>) => gear.bonusParts(b);

/** A bonus in words, its name and its value apart: `Effect chance +26.7` is `Effect chance` and `+26.7`. */
const nameAndValue = (t: string): [string, string] => {
  const i = t.lastIndexOf(' ');
  return i > 0 ? [t.slice(0, i), t.slice(i + 1)] : [t, ''];
};

function Equipment() {
  const s = useSave();
  const ups = gear.upgradeCount(s);
  const plan = gear.autoPlan(s);
  const offers = gear.offers(s);
  const items = gear.worn(s);
  // Worn pieces at perfect quality, as the upgrade makes them.
  const perfect = items.filter((it) => !gear.defOf(it)?.issued && gear.stepsToPerfect(it) === 0).length;
  const core = gear.boosted({ STR: 0, VIT: 0, AGI: 0, INT: 0, PER: 0 }, items, {}, 999);
  const extra = gear.sumBonuses(gear.rollBonuses(items), gear.setBonuses(items));
  const props = Object.keys(extra).length ? gear.bonusParts(extra).map(nameAndValue) : [];
  const sets = [...gear.setsIn(items)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const paying = new Set(sets.filter(([, n]) => n >= 2).map(([id]) => id));
  const [hot, setHot] = useState<SlotKey | null>(null);
  const slot = (k: SlotKey) => {
    const it = gear.equippedIn(s, k);
    const def = gear.SLOTS.find((x) => x.key === k)!;
    const d = it ? gear.defOf(it) : undefined;
    const set = d?.set && paying.has(d.set) ? d.set : null;
    // Something held would serve here better: Auto Equip would change this slot.
    const better = !!it && !!plan[k];
    const offer = !it && offers.includes(k);
    return (
      <button type="button" key={k} class={`pslot is-${def.side} ${hot === k ? 'is-hot' : ''} ${it ? 'is-filled' : ''} ${set ? 'is-set' : ''} ${better || offer ? 'is-better' : ''}`} style={set ? `--set-h: ${gear.setHue(set)}` : undefined}
        onClick={() => { sfx.tap(); openSlot(k); }}
        onPointerEnter={() => setHot(k)} onPointerLeave={() => setHot((h) => (h === k ? null : h))} onFocus={() => setHot(k)} onBlur={() => setHot((h) => (h === k ? null : h))}
        aria-label={`${def.name}: ${d?.name ?? 'empty'}${better ? ', an upgrade is held' : offer ? ', something held fits' : ''}`}>
        <span class="pslot__box">
          {it ? <GearArt item={it} size={56} plain /> : <span class="pslot__ghost"><GearPic kind={def.accepts === 'Weapon' ? 'sword' : def.accepts === 'Off-Hand' ? 'shield' : (def.accepts.toLowerCase() as PicKind)} rank="E" /></span>}
          {better && <span class="pslot__up" aria-hidden="true">▲</span>}
          {offer && <span class="badge badge--gold pslot__plus" aria-hidden="true">+</span>}
        </span>
        {it ? <b class="pslot__n num">{powerText(gear.score(it))}</b> : <small class="pslot__name">{def.name}</small>}
      </button>
    );
  };
  const auto = () => {
    const n = store.update(gear.autoEquip);
    sfx.success();
    buzz([16, 26, 22]);
    toast(`${n} slot${n === 1 ? '' : 's'} improved.`, 'good');
    void checkAwards();
  };
  return (
    <div class="stack armory">
      {/* The hunter in the middle of their own light, their score over them, and a square to each slot at either side. */}
      <section class="paperdoll" style={`--rc: var(--rank-${licensedRank(s)})`} aria-label={`Equipment: score ${powerText(gear.power(s))}, ${items.length} of ${gear.SLOTS.length} slots`}>
        <span class="paperdoll__light" aria-hidden="true" />
        <div class="paperdoll__col">{gear.SLOTS.filter((x) => x.side === 'l').map((x) => slot(x.key))}</div>
        <div class="paperdoll__mid">
          <span class="gearhead__score"><small>Score</small><b class="num"><PowerMark />{powerText(gear.power(s))}</b></span>
          <div class="paperdoll__fig" aria-hidden="true"><HunterFigure s={s} hot={hot} onHot={setHot} onPick={(k) => { sfx.tap(); openSlot(k); }} /></div>
        </div>
        <div class="paperdoll__col">{gear.SLOTS.filter((x) => x.side === 'r').map((x) => slot(x.key))}</div>
      </section>
      <div class="gearacts">
        <Btn kind={ups ? 'gold' : 'ghost'} disabled={!ups} onClick={auto}><Glyph name="up" />{ups ? <>Auto Equip<b class="num gearacts__n">{ups}</b></> : 'Best worn'}</Btn>
        <Btn kind="ghost" onClick={() => openInventory('gear')}><Glyph name="satchel" />Item Bag<b class="num gearacts__n">{s.items.length - items.length}</b></Btn>
      </div>
      <Section title="Stats" right={perfect > 0 ? <span class="num">Perfect: {perfect}/{gear.SLOTS.length}</span> : undefined}>
        <div class="sysbox gearstats">
          <span class="gearstats__core">
            {STATS.map((k) => <span key={k} class={core[k] ? '' : 'is-none'}><Icon name={STAT_ICON[k]} /><small>{k}</small><b class="num">+{Math.round(core[k])}</b></span>)}
          </span>
          {props.length > 0 && (
            <>
              <span class="label">Properties</span>
              <ul class="gearstats__props">
                {props.map(([k, v]) => <li key={k}><small>{k}</small><b class="num">{v}</b></li>)}
              </ul>
            </>
          )}
        </div>
      </Section>
      <Engravings />
      {sets.length > 0 && (
        <Section title="Sets worn" right={<span class="num">Paying: {paying.size}</span>}>
          <div class="setrows">{sets.map(([id, n]) => <SetRow key={id} id={id} n={n} />)}</div>
        </Section>
      )}
      <Loadouts />
    </div>
  );
}

/** A set worn, as a row: its mark and name, a pip to each piece worn, and what two and three pay, lit once worn. It opens the set. */
function SetRow({ id, n }: { id: string; n: number }) {
  const set = setById(id);
  if (!set) return null;
  const all = gear.setPieces(id).length;
  return (
    <button type="button" class={`sysbox setrow ${n >= 2 ? 'is-on' : ''}`} style={`--set-h: ${gear.setHue(id)}`} onClick={() => { sfx.tap(); openSet(id); }}
      aria-label={`Set ${id}: ${n} of ${all} worn`}>
      <span class="setrow__head">
        <SetMark id={id} />
        <b>{id}</b>
        <span class="setrow__pips" aria-hidden="true">{Array.from({ length: all }, (_, i) => <i key={i} class={i < n ? 'is-on' : ''} />)}</span>
        <small class="num">{n}/{all}</small>
        <Glyph name="chevron" class="setrow__go" />
      </span>
      <SetTiers set={set} n={n} />
    </button>
  );
}

/** SET: one set on its own: its pieces held, worn, known or still to find, what it pays, and its home Gate. */
function openSet(id: string) {
  const set = setById(id);
  if (!set) return;
  openSheet({ title: `Set: ${id}`, system: { icon: null, kind: 'gear' }, render: () => <SetCard set={set} compact /> });
}

/** The loadouts: what was worn, saved, and worn again in one tap, a row to each. */
/**
 * The engravings attuned from what is worn, one to each kind of gear, as Hollow Knight sets the charms worn
 * above the rest: three sockets, each holding its kind's attuned engraving or its empty stone, a tap from
 * the Codex open on it; and the Codex, counted.
 */
function Engravings() {
  const s = useSave();
  const live = engr.liveItems(s);
  const kept = engr.codex(s).length;
  if (!kept && !Object.keys(live).length) return null;
  return (
    <Section title="Engravings" right={<button type="button" class="linkish" onClick={() => { sfx.tap(); openCodex(); }}>Codex {kept}/{engr.ENGRAVINGS.length}</button>}>
      <AttunedTriad onPick={(g, id) => { sfx.tap(); openCodex(undefined, id ?? g); }} />
    </Section>
  );
}

function Loadouts() {
  const s = useSave();
  const marks = ['I', 'II', 'III'];
  const save = async (i: number) => {
    if (s.loadouts?.[i] && !(await sys(system.offer([`Would you like to save what is worn as ${system.tag(`Loadout ${marks[i]}`)}?`, system.red('What it holds now is replaced.')], 'gear', 'Save', 'Cancel')))) return;
    store.update((x) => gear.saveLoadout(x, i));
    sfx.success();
    toast(`Loadout ${marks[i]} saved.`, 'good');
  };
  const wear = (i: number) => {
    const n = store.update((x) => gear.wearLoadout(x, i));
    sfx.success();
    buzz([12, 30, 18]);
    toast(n ? `Loadout ${marks[i]} worn. Slots changed: ${n}.` : `Loadout ${marks[i]} worn.`, 'good');
    void checkAwards();
  };
  return (
    <Section title="Loadouts">
      <ul class="loadrows">
        {Array.from({ length: gear.LOADOUTS }, (_, i) => {
          const l = s.loadouts?.[i] ?? null;
          const on = gear.wearing(s, l);
          const held = l ? gear.loadoutHeld(s, l) : null;
          const score = held ? Object.values(held.held).reduce((n, x) => n + gear.score(x!), 0) : 0;
          return (
            <li key={i} class={`sysbox loadrow ${l ? '' : 'is-empty'} ${on ? 'is-on' : ''}`}>
              <span class="loadrow__mark" aria-hidden="true"><b>{marks[i]}</b></span>
              <span class="loadrow__body">
                <span class="loadrow__name">Loadout {marks[i]}{on && <span class="loadrow__on">Worn</span>}</span>
                {l && held ? (
                  <>
                    <span class="loadrow__pips" aria-hidden="true">{gear.SLOTS.map((sl) => <i key={sl.key} class={held.held[sl.key] ? 'is-on' : l.slots[sl.key] ? 'is-gone' : ''} />)}</span>
                    <small class="num"><Facts items={[`Score ${powerText(score)}`, held.missing ? `Missing: ${held.missing}` : null]} /></small>
                  </>
                ) : <small class="muted">-- --</small>}
              </span>
              <span class="loadrow__acts">
                {l && !on && <Btn size="sm" kind="primary" onClick={() => wear(i)}>Wear</Btn>}
                <Btn size="sm" kind="ghost" onClick={() => void save(i)}>{l ? 'Save' : 'Save Worn'}</Btn>
              </span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/**
 * EQUIPMENT: one slot. What is worn there, then everything held that fits it, best first, each with what
 * it gains or loses on the piece worn and its Equip; Auto Equip's own pick for the slot in gold.
 */
function openSlot(k: SlotKey) {
  const slot = gear.SLOTS.find((x) => x.key === k)!;
  const close = openSheet({
    title: `Equipment: ${slot.name}`, system: { icon: null, kind: 'gear' }, render: () => <SlotWindow k={k} close={() => close()} />,
  });
}

function SlotWindow({ k, close }: { k: SlotKey; close: () => void }) {
  const s = useSave();
  const slot = gear.SLOTS.find((x) => x.key === k)!;
  const on = gear.equippedIn(s, k);
  const d = on ? gear.defOf(on) : undefined;
  const pick = gear.autoPlan(s)[k];
  // Everything held that fits, but what is worn here. A ring worn in the other ring slot moves across.
  const list = s.items.filter((it) => gear.defOf(it)?.slot === slot.accepts && it.id !== on?.id).sort((a, b) => gear.score(b) - gear.score(a));
  const wear = (it: Item) => {
    store.update((x) => gear.equip(x, it.id, k));
    sfx.success();
    buzz([12, 22]);
    toast(`${gear.defOf(it)?.name} equipped.`, 'xp');
    close();
    void checkAwards();
  };
  return (
    <div class="stack slotwin">
      <section class={`sysbox slotworn ${on ? '' : 'is-empty'}`} data-rarity={d?.rank}>
        <span class="slotworn__head">
          <span class="label">Worn</span>
          {on && d && <Btn size="sm" kind="ghost" onClick={() => { store.update((x) => gear.unequip(x, k)); toast(`${d.name} stowed.`, 'xp'); close(); }}>Unequip</Btn>}
        </span>
        {on && d ? (
          <>
            <button type="button" class="slotworn__open" onClick={() => { sfx.tap(); openItem(on.id); }} aria-label={`${d.name}: open`}>
              <GearArt item={on} size={64} />
              <span class="slotworn__text">
                <b>{d.name}</b>
                <small><Facts items={[`${rarity(d.rank)} ${d.slot}`, `Quality ${gear.qualityText(on)}`]} /></small>
                <Gains parts={statParts(on)} class="gains--stats" />
              </span>
              <Glyph name="chevron" class="slotworn__go" />
            </button>
          </>
        ) : <span class="slotworn__none"><span class="pslot__ghost"><Glyph name={slot.accepts} /></span>-- --</span>}
      </section>
      <Section title="Held" right={<span class="num">{list.length}</span>}>
        {list.length ? (
          <ul class="slotpick">
            {list.map((it) => {
              const pd = gear.defOf(it)!;
              const diff = on ? gear.delta(it, on).score : 0;
              const elsewhere = gear.slotOf(s, it);
              return (
                <li key={it.id} class={`sysbox slotrow ${pick === it.id ? 'is-pick' : ''}`} data-rarity={pd.rank}>
                  <button type="button" class="slotrow__open" onClick={() => { sfx.tap(); openItem(it.id); }}
                    aria-label={`${pd.name}, score ${powerText(gear.score(it))}${on ? `, ${diff >= 0 ? 'up' : 'down'} ${powerGap(diff)}` : ''}: open`}>
                    <GearArt item={it} size={48} equipped={!!elsewhere} />
                    <span class="slotrow__text">
                      <b>{pd.name}{s.favourites.includes(it.id) && <Glyph name="star" class="fav" />}</b>
                      <small><Facts items={[rarity(pd.rank), `Quality ${gear.qualityText(it)}`]} /></small>
                      <Gains parts={statParts(it)} class="gains--stats" />
                    </span>
                    <span class="slotrow__score">
                      <b class="num">{powerText(gear.score(it))}</b>
                      {on && <small class={`num ${diff > 0 ? 'is-up' : diff < 0 ? 'is-down' : ''}`}>{diff > 0 ? '▲' : diff < 0 ? '▼' : '='} {powerGap(diff)}</small>}
                    </span>
                  </button>
                  <Btn size="sm" kind={pick === it.id ? 'gold' : 'primary'} onClick={() => wear(it)}>Equip</Btn>
                </li>
              );
            })}
          </ul>
        ) : <Empty>Items held: 0</Empty>}
      </Section>
    </div>
  );
}
