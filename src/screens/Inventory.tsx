/**
 * Inventory: the hunter's page. The hunter themselves at its head, wearing what is worn; their condition; six doors
 * alike, each with the one fact that brings a hunter through it; and the licence at its foot. Each opens its window.
 */
import { powerText } from '@/ui/power';
import { VitalsStrip } from '@/ui/vitals';
import { opens } from '@/core/opens';
import { RankCrest } from '@/ui/rankcrest';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { sfx } from '@/audio/audio';
import { classById } from '@/data/classes';
import * as gear from '@/core/gear';
import * as forge from '@/core/forge';
import { reclassification } from '@/core/quests';
import { ATTRS, autoAllocate, BOOST_CAP, classBonus, rankOf, spendPoint, STAT_CAP } from '@/core/progression';
import * as skilltree from '@/core/skilltree';
import { CRIT, HIT, Unit } from '@/core/combat';
import { heroSpec } from '@/core/raid';
import { licenceHolding, licenceRequired, licensedRank } from '@/core/licence';
import { buyLicence, priceOf, storeReady } from '@/platform/native';
import * as shop from '@/core/shop';
import type { Save, Stat } from '@/core/types';
import { RANKS, STATS } from '@/core/types';
import { group, hhmmss, msUntilMidnight } from '@/core/util';
import * as vitals from '@/core/vitals';
import { checkAwards } from '@/app/flow';
import * as store from '@/store';
import { useSave } from '@/store';
import { weekBest } from '@/core/spire';
import * as system from '@/ui/system';
import { Btn, Empty, Facts, useNow } from '@/ui/components';
import { Field } from '@/ui/frame';
import { Tip, tipAt, type TipAt } from '@/ui/tip';
import { buzz } from '@/ui/feedback';
import { Glyph, Icon, Shard, Sigil, STAT_ICON, PowerMark } from '@/ui/icons';
import { ask } from '@/ui/ask';
import { confirm, openSheet, sys, toast } from '@/ui/overlays';
import { openExchange } from './Exchange';
import { openForge } from './Forge';
import { HunterFigure } from '@/ui/gearpic';
import { lean } from '@/ui/lean';
import { openInventory, spare, suppliesHeld } from './Bag';
import { openEquipment } from './Gear';
import { Constellation, openSkills } from './Skills';
import { openReclassification } from './Quests';
import { RankClimb } from '@/ui/climb';
import { statTip } from '@/ui/stattip';
import { StatRow } from '@/ui/statrow';

/** The Skills window: kept under its old name for the screens that open it from a class. */
export const openClass = openSkills;

/** A line of the log as it reads now: older saves wrote `Iron Den: cleared` or the outcome after a dash, and the Spire's and Rift's names with a middle dot. */
const logName = (n: string) => n.replace(/ \u00b7 /g, ': ').replace(/(?::| \u2014) (cleared|withdrawn|defeated)$/, ', $1');

export function Inventory() {
  const s = useSave();
  useNow(5000);
  return (
    <div class="stack hubpage" aria-label="Inventory">
      <HunterStage s={s} />
      <VitalsStrip />
      <Doors s={s} />
      <LicenceRow s={s} />
    </div>
  );
}

/** Dust rising through the light the hunter stands in, each its own place, size and moment. */
const DUST = Array.from({ length: 12 }, (_, k) => `--x:${24 + ((k * 37) % 53)};--z:${1.5 + (k % 3) * 0.8}px;--t:${7 + (k % 5) * 1.3}s;--w:${-((k * 2.9) % 11)}s`);

/**
 * The hunter at the head of their page, standing in their own light and wearing what is worn: the page's one picture.
 * A tap opens Equipment, its score at the foot; gold once Auto Equip has something better. It is the one thing here that
 * moves of itself; the doors under it move when they are pointed at, pressed, or wait on the hunter.
 */
function HunterStage({ s }: { s: Save }) {
  const cls = classById(s.hunter.classId);
  const ups = gear.upgradeCount(s);
  const score = powerText(gear.power(s));
  return (
    <button type="button" class={`hstage ${ups ? 'is-call' : ''}`} data-hub="equipment" data-tour="hero" style={`--rc: var(--rank-${licensedRank(s)})`}
      aria-label={`Equipment: score ${score}${ups ? `, Auto Equip ${ups}` : ''}`} {...lean} onClick={() => { sfx.tap(); openEquipment(); }}>
      <span class="hstage__beam" aria-hidden="true" />
      <span class="hstage__ring" aria-hidden="true"><i /></span>
      <span class="hstage__dust" aria-hidden="true">{DUST.map((d, k) => <i key={k} style={d} />)}</span>
      <span class="hstage__fig" aria-hidden="true"><HunterFigure s={s} alive /></span>
      <span class="hstage__who"><b>{s.hunter.name}</b><small><Facts items={[cls?.name ?? 'Unclassified', rankOf(s).name]} /></small></span>
      <span class="hstage__foot">
        <span class="hstage__score"><small>Equipment</small><b class="num"><PowerMark />{score}</b></span>
        {ups > 0 ? <span class="hstage__up">Better gear: {ups}</span> : <Glyph name="chevron" class="hubcard__go" />}
      </span>
    </button>
  );
}

/** The page's doors, six alike: a picture, a name and the one fact that brings a hunter through it, gold while it waits on them. */
function Doors({ s }: { s: Save }) {
  const cls = classById(s.hunter.classId);
  const total = statsNow(s);
  const lead = STATS.reduce((a, b) => (total[b] > total[a] ? b : a));
  const rc = reclassification(s);
  const pts = s.hunter.points;
  const sp = skilltree.canSpend(s) ? skilltree.points(s) : 0;
  const fresh = spare(s).filter((it) => gear.isNew(s, it.id)).length;
  const waiting = spare(s).length;
  const ready = forge.FORGEABLE.filter((d) => forge.canForge(s, d)).length;
  const better = forge.betterForges(s).length;
  // Each door's picture has a move of its own when it is pointed at or pressed (styles/hub.css).
  let n = 0;
  const bits = (k: number) => Array.from({ length: k }, (_, i) => <i key={i} class="door__bit" style={`--i:${i}`} />);
  const door = (key: string, name: string, art: ComponentChildren, fact: ComponentChildren, open: () => void, call = false) => (
    <button type="button" key={key} class={`door ${call ? 'is-call' : ''}`} data-hub={key} style={`--n:${n++}`} {...lean} onClick={() => { sfx.tap(); open(); }}>
      <span class="door__art" aria-hidden="true">{art}</span>
      <b>{name}</b>
      <small>{fact}</small>
    </button>
  );
  return (
    <div class="doors">
      {door('status', 'Status', <Sigil rank={rankOf(s).key === 'N' ? 'N' : licensedRank(s)} size={40} />, rc?.ready ? 'Rank ready' : pts ? <>Points: <span class="num">{pts}</span></> : <>Level <span class="num">{s.hunter.level}</span></>, openStatus, !!rc?.ready || pts > 0)}
      {door('skills', 'Skills', <span class="door__sky"><Constellation s={s} mini /></span>, sp ? <>Points: <span class="num">{sp}</span></> : cls?.name ?? 'Unclassified', openSkills, sp > 0)}
      {door('stats', 'Stats', <Radar values={total} />, <>{lead} <span class="num">{Math.round(total[lead])}</span></>, openStats)}
      {door('inventory', 'Item Bag', <span class="door__bag"><Icon name="satchel" /></span>, fresh ? <span class="door__new">New: {fresh}</span> : waiting ? <>Spare gear: <span class="num">{waiting}</span></> : <>Supplies: <span class="num">{suppliesHeld(s)}</span></>, () => openInventory())}
      {opens(s, 'forge') && door('forge', 'Forge', <span class="door__ember"><Icon name="forge" />{bits(7)}</span>, better ? <>Upgrades: <span class="num">{better}</span></> : ready ? <>Can forge: <span class="num">{ready}</span></> : forge.FORGEABLE.some((d) => forge.knows(s, d.id)) ? 'Materials short' : 'No blueprint yet', openForge, better > 0)}
      {opens(s, 'exchange') && door('exchange', 'Exchange', <span class="door__shard"><Shard size={34} />{bits(3)}</span>, <span class="num" aria-label={`New stock in ${hhmmss(msUntilMidnight())}`}>{hhmmss(msUntilMidnight())}</span>, openExchange)}
    </div>
  );
}

/** The licence, one row at the page's foot: the number and what it opens, gold while the Association Licence waits to be bought. */
function LicenceRow({ s }: { s: Save }) {
  const mine = licensedRank(s);
  const holding = licenceHolding(s);
  const up = holding ? `Held at ${mine}-Rank` : `Gates up to ${RANKS[Math.min(5, RANKS.indexOf(mine) + 1)]}-Rank`;
  return (
    <button type="button" class={`linerow ${holding && licenceRequired(s) && storeReady() ? 'is-call' : ''}`} data-hub="dossier" data-tour="licence" onClick={() => { sfx.tap(); openDossier(); }}>
      <Glyph name="cert" />
      <span class="linerow__text"><b>Hunter Licence</b><small><Facts items={[s.hunter.regNo || '-- --', up]} /></small></span>
      <Glyph name="chevron" class="linerow__go" />
    </button>
  );
}

/** Every stat as it fights: Ability Points, class and gear together. */
const statsNow = (s: Save) => gear.boosted(s.hunter.attrs, gear.worn(s), skilltree.flatBonus(s), BOOST_CAP);

/**
 * How far the figure's axes reach: the largest stat shown, rounded up to the next 50, and never less
 * than `STAT_CAP`, the most Ability Points take a stat. A stat always lands inside the rim.
 */
export const radarScale = (...sets: Record<Stat, number>[]) =>
  Math.max(STAT_CAP, Math.ceil(Math.max(0, ...sets.flatMap((v) => STATS.map((k) => v[k] ?? 0))) / 50) * 50);

/**
 * The five stats as a figure, out to `radarScale`, its rings at each quarter. With `base`, the stats
 * without gear are drawn under them, dashed, so what the gear adds is the space between the two.
 * `live`: pointing at a stat, or tapping it, shows its value at its corner, and the rings carry their values.
 */
function Radar({ values, base, live }: { values: Record<Stat, number>; base?: Record<Stat, number>; live?: boolean }) {
  const [on, setOn] = useState<Stat | null>(null);
  const order: Stat[] = ['STR', 'VIT', 'AGI', 'INT', 'PER'];
  const max = base ? radarScale(values, base) : radarScale(values);
  const at = (i: number, r: number) => {
    const a = (-90 + i * 72) * (Math.PI / 180);
    return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r];
  };
  const reach = (v: number) => 2 + 36 * Math.min(1, Math.max(0, v) / max);
  const ring = (r: number) => order.map((_, i) => at(i, r).join(',')).join(' ');
  const shape = (v: Record<Stat, number>) => order.map((k, i) => at(i, reach(v[k])).join(',')).join(' ');
  const rings = [0.25, 0.5, 0.75, 1];
  return (
    <svg viewBox="0 0 100 100" class="ia-radar" role="img" aria-label={order.map((k) => `${k} ${Math.round(values[k])}`).join(', ')}>
      {rings.map((f) => <polygon key={f} points={ring(2 + 36 * f)} class="ia-radar__ring" />)}
      {order.map((_, i) => { const [x, y] = at(i, 38); return <line key={i} x1="50" y1="50" x2={x} y2={y} class="ia-radar__axis" />; })}
      {/* Each ring's value, beside the STR axis: the scale, read off the figure itself. */}
      {live && rings.map((f) => { const [, y] = at(0, 2 + 36 * f); return <text key={`v${f}`} x="52.5" y={y + 0.6} class="ia-radar__tick">{Math.round(max * f)}</text>; })}
      {base && <polygon points={shape(base)} class="ia-radar__shape ia-radar__shape--base" />}
      <polygon points={shape(values)} class="ia-radar__shape" />
      {order.map((k, i) => { const [x, y] = at(i, 47); return <text key={k} x={x} y={y} class={`ia-radar__label ${on === k ? 'is-on' : ''}`}>{on === k ? `${k} ${Math.round(values[k])}` : k}</text>; })}
      {live && order.map((k, i) => {
        const [px, py] = at(i, reach(values[k]));
        const [lx, ly] = at(i, 44);
        return (
          <g key={`h${k}`} class={`ia-radar__hit ${on === k ? 'is-on' : ''}`}
            onMouseEnter={() => setOn(k)} onMouseLeave={() => setOn((x) => (x === k ? null : x))} onClick={() => setOn(k)}>
            <title>{`${k} ${Math.round(values[k])}${base ? `, ${Math.round(base[k])} without gear` : ''}`}</title>
            <circle cx={px} cy={py} r={on === k ? 2.4 : 1.6} class="ia-radar__dot" />
            {/* A wide, invisible reach: the corner's label and the shape's point both answer a finger. */}
            <circle cx={(px + lx) / 2} cy={(py + ly) / 2} r="11" class="ia-radar__reach" />
          </g>
        );
      })}
    </svg>
  );
}

/** The Status sheet: the hunter's fields, vitals and stats, and where Ability Points are spent. */
export function openStatus() {
  openSheet({ title: 'Status', system: { icon: null }, render: () => <StatusSheet /> });
}

function StatusSheet() {
  const s = useSave();
  useNow(5000);
  const r = rankOf(s);
  const cls = classById(s.hunter.classId);
  const rc = reclassification(s);
  return (
    <div class="stack status">
      {/* The source's window: its fields as plain lines under the header, the level large in its own hexagon. */}
      <header class="sthead">
        <span class="sthead__lv"><small>Level</small><b class="num status__level">{s.hunter.level}</b></span>
        <dl class="sthead__fields">
          <div><dt>Name</dt><dd>{s.hunter.name}</dd></div>
          <div><dt>Class</dt><dd><button type="button" class="linkish" onClick={openSkills}>{cls?.name ?? 'Unclassified'}</button></dd></div>
          <div><dt>Rank</dt><dd class="row status__rank"><Sigil rank={r.key === 'N' ? 'N' : licensedRank(s)} size={18} />{r.name}</dd></div>
        </dl>
      </header>
      <div class={`stclimb ${rc?.ready ? 'is-ready' : ''}`}>
        {/* A rank waiting is a gold button that opens its window, where the hold is: its up mark the one arrow on it. Until
            then the climb to it (ui/climb.tsx), the same bar the window's GOAL draws, opening the same window. */}
        {rc?.ready
          ? (
            <button type="button" class="stclimb__go" onClick={() => { sfx.tap(); openReclassification(); }}>
              <span class="stclimb__mark" aria-hidden="true"><Glyph name="up" /></span>
              <span class="stclimb__text"><small>Requirements met</small><strong>[Reclassification: {rc.to.name}]</strong></span>
            </button>
          )
          : rc
            ? (
              <button type="button" class="stclimb__next" onClick={() => { sfx.tap(); openReclassification(); }}
                aria-label={`Next rank: ${rc.to.name}, at Level ${rc.to.min}. Open the Reclassification.`}>
                <span class="stclimb__head"><span class="label">Next rank</span><i aria-hidden="true" /><strong>[Reclassification: {rc.to.name}]</strong></span>
                <RankClimb q={rc} level={s.hunter.level} xp={s.hunter.xp} />
                <span class="stclimb__foot"><span>Reach Level {rc.to.min}.</span><span>XP needed: <b class="num">{group(rc.left)}</b></span></span>
              </button>
            )
            : <small>Further ranks: none.</small>}
        {licenceHolding(s) && <small class="muted">Gate grade: {licensedRank(s)}-Rank without the Association Licence.</small>}
      </div>
      <VitalsStrip />
      <Attributes />
    </div>
  );
}

/**
 * STATS: the five stats as the hunter fights with them, where each one comes from (its base, the
 * class, the gear), and what they make of the hunter in a fight. Status is where the points are spent.
 */
export function openStats() {
  openSheet({ title: 'Stats', system: { icon: null }, render: () => <StatsSheet /> });
}

const STAT_ORDER: Stat[] = ['STR', 'VIT', 'AGI', 'INT', 'PER'];

/**
 * What each number in a fight does, and where it comes from, in the game's one tooltip: as a fight's tip says
 * a habit, what it does first and then what it grows with, its numbers read from the engine.
 */
const FIGHT_HELP: Record<string, string> = {
  Attack: 'Powers a Strike and every physical skill, against the target’s Defence. Grows with STR, and a little with AGI.',
  Magic: 'Powers every magic skill, against the target’s Resistance. Grows with INT, and a little with PER.',
  Defence: 'Takes the force out of every physical hit you take. Grows with VIT, and a little with STR.',
  Resistance: 'Takes the force out of every magic hit you take, and wards off debuffs. Grows with VIT and INT.',
  Accuracy: `Sets how often your hits land against the target’s Evasion, between ${HIT.min}% and ${HIT.max}%. Grows with PER, and a little with AGI.`,
  Evasion: 'Sets how often a foe’s hits miss you, against its Accuracy. Grows with AGI, and a little with PER.',
  'Crit chance': `Each hit has this chance to deal ×${CRIT.mult} damage: up to ${CRIT.base}% from AGI and PER, and ${CRIT.max}% with gear and passives.`,
  Initiative: 'Sets who acts first each round, the highest first. Grows with AGI, and a little with PER.',
};

function StatsSheet() {
  const s = useSave();
  // A stat's line opens in the game's one tooltip when its row is tapped, so the table reads as one figure a stat.
  const [why, setWhy] = useState<{ k: Stat; at: TipAt } | null>(null);
  const tell = (k: Stat, el: Element) => setWhy(why?.k === k ? null : { k, at: tipAt(el) });
  useNow(5000);
  const bonus = classBonus(s);
  const fromTree = skilltree.treeAttrs(s);
  const total = gear.boosted(s.hunter.attrs, gear.worn(s), skilltree.flatBonus(s), BOOST_CAP);
  // The same hunter with nothing worn: what the gear adds is the space between the two shapes.
  const bare = gear.boosted(s.hunter.attrs, [], skilltree.flatBonus(s), BOOST_CAP);
  const geared = STATS.some((k) => total[k] > bare[k]);
  const v = vitals.read(s);
  // The hunter exactly as the fight builds them: class, gear, sets, marks, passives, and fatigue.
  const d = new Unit(heroSpec(s)).d;
  const fight: [string, string, string][] = [
    ['Attack', `${Math.round(d.patk)}`, FIGHT_HELP.Attack], ['Magic', `${Math.round(d.mpow)}`, FIGHT_HELP.Magic],
    ['Defence', `${Math.round(d.defense)}`, FIGHT_HELP.Defence], ['Resistance', `${Math.round(d.resist)}`, FIGHT_HELP.Resistance],
    ['Accuracy', `${Math.round(d.accuracy)}`, FIGHT_HELP.Accuracy], ['Evasion', `${Math.round(d.evasion)}`, FIGHT_HELP.Evasion],
    ['Crit chance', `${Math.round(d.crit)}%`, FIGHT_HELP['Crit chance']], ['Initiative', `${Math.round(d.initiative)}`, FIGHT_HELP.Initiative],
  ];
  return (
    <div class="stack statsheet">
      <div class="statsheet__radar">
        <Radar values={total} base={geared ? bare : undefined} live />
        {geared && (
          <span class="radarkey" aria-hidden="true">
            <span class="radarkey__one is-gear"><i />With gear</span>
            <span class="radarkey__one is-base"><i />Without gear</span>
          </span>
        )}
        <small class="muted">Tap a stat for its value</small>
      </div>
      {/* Where each stat comes from, as a table: the columns line up from stat to stat. */}
      <div class="stattable" role="table" aria-label="Where each stat comes from">
        <div class="stattable__head" role="row">
          <span role="columnheader">Stat</span><span role="columnheader">Base</span><span role="columnheader">Class</span>
          <span role="columnheader">Skills</span><span role="columnheader">Gear</span><span role="columnheader">Total</span>
        </div>
        {STAT_ORDER.map((k) => {
          const a = ATTRS.find((x) => x.key === k)!;
          const cls = bonus[k] ?? 0;
          const learned = fromTree[k] ?? 0;
          const kit = Math.round(total[k] - s.hunter.attrs[k] - cls - learned);
          const add = (n: number) => <span role="cell" class={`num ${n > 0 ? 'is-up' : 'is-none'}`}>{n > 0 ? `+${n}` : '--'}</span>;
          return (
            <div key={k} class={`stattable__row ${why?.k === k ? 'is-open' : ''}`} role="row" tabIndex={0} aria-expanded={why?.k === k}
              onClick={(e) => tell(k, e.currentTarget as Element)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tell(k, e.currentTarget as Element); } }}>
              <span class="stattable__name" role="cell"><Icon name={STAT_ICON[k]} /><b>{a.name}</b></span>
              <span role="cell" class="num">{s.hunter.attrs[k]}</span>
              {add(cls)}{add(learned)}{add(kit)}
              <b role="cell" class="num stattable__total">{Math.round(total[k])}</b>
            </div>
          );
        })}
      </div>
      {why && <Tip tip={statTip(why.k, { base: s.hunter.attrs[why.k], total: total[why.k], limits: true })} at={why.at} close={() => setWhy(null)} />}
      <header class="exsec__head"><span class="label">In a fight</span><i aria-hidden="true" /><small>Tap one for what it does</small></header>
      <div class="sysfields">{fight.map(([k, val, why]) => <Field key={k} k={k} v={<span class="num">{val}</span>} help={why} kind="In a fight" />)}</div>
      {v.fatigue > 0 && <small class="muted">Fatigue {v.fatigue}: every stat ×{v.drag.toFixed(2)}.</small>}
    </div>
  );
}

/** Drink a potion, held or bought, asked first. `quick`, the brief's +, drinks one held at once; a purchase is still asked. */
export async function drinkFlow(id: shop.PotionId, quick = false) {
  const s = store.get();
  const p = shop.POTIONS.find((x) => x.id === id)!;
  const idle = shop.potionIdle(s, id);
  if (idle) {
    const why = { hp: 'HP is full.', mp: 'MP is full.', fatigue: 'Fatigue is 0.' }[id];
    await sys(system.refuse([why, `${system.tag(p.name, 'Item')} is not available.`], 'gear'));
    return;
  }
  // One held in stock is drunk first; otherwise it is bought.
  const have = shop.held(s, id);
  if (!have && s.wallet.shards < p.price) {
    await sys(system.refuse([`Not enough Mana Shards. (${s.wallet.shards}/${p.price})`], 'gear'));
    return;
  }
  const buy = have
    ? quick || await ask(`drink:${id}`, system.offer([
      'Would you like to drink?',
      system.tag(p.name, 'Item'),
      system.gain(p.effect),
      `Held: ${have}`,
    ], 'gear', 'Drink', 'Cancel'))
    : await ask(`buy:${id}`, system.offer([
      'Would you like to purchase?',
      system.tag(p.name, 'Item'),
      system.gain(p.effect),
      `Price: ${group(p.price)} Mana Shards`,
      `Held: ${group(s.wallet.shards)}`,
    ], 'gear', 'Buy and Drink', 'Cancel'));
  if (buy !== true) return;
  const moved = store.update((x) => shop.drink(x, id));
  if (moved == null) return toast('The potion was not used.', 'bad');
  sfx.success();
  buzz([16, 26, 22]);
  toast(id === 'fatigue' ? `${p.name}: Fatigue -${moved}` : `${p.name}: ${id.toUpperCase()} +${moved}`, 'xp');
}

function Attributes() {
  const s = useSave();
  const total = gear.boosted(s.hunter.attrs, gear.worn(s), skilltree.flatBonus(s), BOOST_CAP);
  const order: Stat[] = ['STR', 'VIT', 'AGI', 'INT', 'PER'];
  // With no point to spend, a stat tapped tells what it is in the one tooltip, as the Stats sheet and a hunter's card do
  // (the owner's call: a tooltip, never a window); a second tap closes it.
  const [why, setWhy] = useState<{ k: Stat; at: TipAt } | null>(null);
  const spend = (k: Stat, el: Element) => {
    if (!s.hunter.points) {
      sfx.blip();
      setWhy(why?.k === k ? null : { k, at: tipAt(el) });
      return;
    }
    const ok = store.update((x) => spendPoint(x, k));
    if (!ok) return toast(`${k} is at its Ability Point limit.`, 'warn');
    sfx.blip();
    buzz(12);
    void checkAwards();
  };
  const auto = async () => {
    const preview = structuredClone(s);
    autoAllocate(preview);
    const plan = STATS.filter((k) => preview.hunter.attrs[k] > s.hunter.attrs[k]).map((k) => `<strong>${k} +${preview.hunter.attrs[k] - s.hunter.attrs[k]}</strong>`).join(', ');
    if (!(await confirm('Auto-Allocate', `${plan}. A third of the points go to your leading stat; the rest lift your weakest.`, 'Allocate'))) return;
    store.update(autoAllocate);
    sfx.levelUp();
    void checkAwards();
  };
  return (
    <div class="attrs" data-tour="attrs">
      {/* The points at the head, gold while there are any, with Auto-Allocate beside them; then a row to each stat. */}
      <div class={`attrs__head ${s.hunter.points ? 'is-hot' : ''}`}>
        <span class="label">Ability Points</span>
        <b class="num">{s.hunter.points}</b>
        {s.hunter.points > 0 && <Btn kind="gold" size="sm" onClick={auto}>Auto-Allocate</Btn>}
      </div>
      {/* A row to each stat, the one look an Association hunter's card shares (ui/statrow.tsx): its bar how far its points
          have taken it toward their limit, its own points beside the figure when class, skills or gear add to them. */}
      <div class="statrows">
        {order.map((k) => (
          <StatRow key={k} k={k} value={total[k]} bar={s.hunter.attrs[k]} open={why?.k === k}
            aside={Math.round(total[k]) !== s.hunter.attrs[k] ? `(${s.hunter.attrs[k]})` : undefined}
            plus={s.hunter.points > 0 && s.hunter.attrs[k] < STAT_CAP}
            label={`${k} ${Math.round(total[k])}${s.hunter.points ? ', spend a point' : ''}`} onTap={(el) => spend(k, el)} />
        ))}
      </div>
      {why && <Tip tip={statTip(why.k, { base: s.hunter.attrs[why.k], total: total[why.k], limits: true })} at={why.at} close={() => setWhy(null)} />}
    </div>
  );
}

// ------------------------------------------------------------------ equipment

/** EQUIPMENT: what the hunter wears, slot by slot around them, the score, and the sets it makes. Gear is the System's own, so cyan. */
// ------------------------------------------------------------------ dossier

/** The System's card on the hunter: the licence, what is in force, the lifetime record, and the log. */
export function openDossier() {
  openSheet({
    // The grade is on the licence itself, so the head names the hunter and holds no seal (the owner's call: C-Rank once, not three times).
    title: 'Licence', system: { icon: null },
    render: () => {
      const s = store.get();
      const felled = Object.values(s.stats.killsByFamily).reduce((a, b) => a + b, 0);
      const mine = rankOf(s).key === 'N' ? 'N' : licensedRank(s);
      // The lifetime record, a figure to each, the most telling first, and every figure a record of its own (the owner's
      // call: nothing sits under another): the Gates, then the quests and climbs, then what the hunter has gathered.
      const record: [string, ComponentChildren][] = [
        ['Gates cleared', group(s.gates.clears)],
        ['Different Gates cleared', s.gates.cleared.length],
        ['Best run unbroken', s.gates.bestUnbroken],
        ['Bosses faced', s.gates.bosses.length],
        ['Withdrawn', s.gates.withdrawn],
        ['Carried out', s.gates.fails],
        ['Cleared above grade', s.stats.reachClears],
        ['Daily Quests', group(s.stats.contracts)],
        ['Full days of Daily Quests', s.stats.contractDays],
        ['Ascension', s.ascension.best ? `Level ${s.ascension.best}` : '-- --'],
        ['The Pale Spire', s.spire.top ? `Floor ${s.spire.top}` : '-- --'],
        ['The Spire this week', weekBest(s) ? `Floor ${weekBest(s)}` : '-- --'],
        ['Creatures defeated', group(felled)],
        ['Shadows bound', s.shadows.army.length],
        ['Extractions', `${s.stats.extractionsWon}/${s.stats.extractions}`],
        ['XP earned', group(s.stats.xpTotal)],
        ['Mana Shards earned', group(s.wallet.earned)],
      ];
      const grade = licensedRank(s);
      const issued = licenceRequired(s) ? (s.licence.granted ? 'Issued' : '-- --') : 'Issued';
      return (
        <div class="stack dossier">
          {/* The licence as the Association issues it, as the Licence window draws it: the grade's seal, the number, when the hunter woke. */}
          <div class="glicence__card dossier__card" style={`--rc: var(--rank-${mine === 'N' ? 'S' : mine})`}>
            <RankCrest rank={mine} class="glicence__crest" />
            <span class="glicence__seal"><Sigil rank={mine} size={58} /></span>
            <span class="glicence__who">
              <small class="label">Licence</small>
              <b class="num">{s.hunter.regNo || '-- --'}</b>
              <small class="label">Awakened</small>
              <b>{new Date(s.createdAt).toLocaleDateString()}</b>
            </span>
          </div>
          {/* What the grade opens, as the Licence window gave it before the Gates screen's licence opened this page; the grade
              itself is the seal's, once (the owner's call). The hunter's own rank only where it differs (held by the licence, or
              Sovereign), the Association Licence only where there is one to hold, and its purchase while it waits. */}
          <dl class="bfacts glicence__facts">
            <div><dt>Gates open</dt><dd>Up to {RANKS[Math.min(5, RANKS.indexOf(grade) + 1)]}-Rank</dd></div>
            {rankOf(s).name !== `${grade}-Rank` && <div><dt>Rank</dt><dd>{rankOf(s).name}</dd></div>}
            {(licenceRequired(s) || s.licence.granted) && <div><dt>Association Licence</dt><dd>{issued}</dd></div>}
          </dl>
          {licenceHolding(s) && <p class="hint">Gate grade held at {grade}-Rank.</p>}
          {licenceRequired(s) && licenceHolding(s) && storeReady() && (
            <Btn kind="primary" block onClick={async () => { if (await buyLicence()) { sfx.rankUp(); toast('Licence issued. Gates above D-Rank are open.', 'good'); } }}>
              Association Licence<span class="btn__aside">{priceOf('licence') ?? 'Buy'}</span>
            </Btn>
          )}
          <section class="dsec">
            <header class="exsec__head"><span class="label">Record</span><i aria-hidden="true" /></header>
            <div class="drecord">
              {record.map(([k, v]) => (
                <div key={k} class="drecord__one">
                  <b class="num">{v}</b>
                  <small>{k}</small>
                </div>
              ))}
            </div>
          </section>
          <section class="dsec">
            <header class="exsec__head"><span class="label">Log</span><i aria-hidden="true" /><small class="num">{s.log.length}</small></header>
            {s.log.length
              ? <ul class="syslog dossier__log">{s.log.slice(0, 40).map((e, i) => <li key={i}><span class="num">{e.day}</span><span>{logName(e.name)}</span><span class="num grant">{e.xp ? `+${e.xp}` : ''}</span></li>)}</ul>
              : <Empty>Nothing logged yet.</Empty>}
          </section>
        </div>
      );
    },
  });
}
