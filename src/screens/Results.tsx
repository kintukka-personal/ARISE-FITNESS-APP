/**
 * What a run came to, once it is out of the Gate: its spoils, its Challenges, and the Shadows still lingering.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '@/audio/audio';
import { SEALS } from '@/data/seals';
import { EMBER } from '@/data/forge';
import * as sealing from '@/core/seals';
import type { Item, Dungeon, Save } from '@/core/types';
import { group } from '@/core/util';
import { dungeonById, enemyById, entryBlock, isPractice } from '@/core/gates';
import * as spire from '@/core/spire';
import { isRift } from '@/core/rift';
import { RiftResults } from '@/ui/rift';
import { Challenges, featFinds, featMats } from '@/ui/challenges';
import * as ascension from '@/core/ascension';
import { isTrial } from '@/core/trial';
import { OVERCHARGE } from '@/data/ascension';
import * as gear from '@/core/gear';
import * as raid from '@/core/raid';
import * as shadows from '@/core/shadows';
import * as shop from '@/core/shop';
import * as vitals from '@/core/vitals';
import * as store from '@/store';
import { useSave } from '@/store';
import { Btn, Facts, GearArt, RankPlate, Shards } from '@/ui/components';
import { QuestLines } from '@/ui/contracts';
import { skillGlyph } from '@/ui/battle';
import { THROWABLES } from '@/core/combat';
import { AssocStrip } from '@/ui/assoc';
import * as association from '@/core/association';
import { SysAlert } from '@/ui/frame';
import { Portrait } from '@/ui/portraits';
import { buzz, flash, reducedMotion } from '@/ui/feedback';
import { Glyph, Icon, Shard, THROW_GLYPH } from '@/ui/icons';
import { drinkFlow, openStatus } from './Inventory';
import { openEquipment, openItem } from './Gear';
import { openSkills } from './Skills';
import * as skilltree from '@/core/skilltree';
import { Carousel } from '@/ui/carousel';
import { powerText } from '@/ui/power';
import { Versus } from '@/ui/vs';
import { forgedPower, openBlueprint, wornFor } from './Forge';
import * as forge from '@/core/forge';
import { MatArt, ordered } from '@/ui/forge';
import { LootCell, useReveal, type Loot } from '@/ui/loot';
import { HoldButton, openSheet, sys } from '@/ui/overlays';
import { EssenceMark, NameField, ShadowAlerts, openArmy } from './Shadows';
import { Reach } from '@/ui/keyed';
import { ShadeFind } from './Arena';

const MANA = shop.POTIONS.find((p) => p.id === 'mp')!;

/**
 * The extraction of one lingering Shadow, the whole screen its own: the creature as it fell, coming apart as the hold
 * goes on, and, if the reach holds, the Shadow standing up out of it. The roll is made the moment the hold completes.
 * A reach that fails leaves it lingering while reaches are left, each at twice the MP of the last; the last to fail
 * disperses it. Bound, the System offers a name.
 */
function Extraction({ l, close, onResult }: { l: raid.Lingering; close: () => void; onResult: (res: Reach, id?: string) => void }) {
  const s = useSave();
  const v = vitals.read(s);
  const e = enemyById(l.enemyId)!;
  const stage = useRef<HTMLDivElement>(null);
  const rolled = useRef<{ res: Reach | 'no-mana'; id?: string } | null>(null);
  // The Shadow is rising: from the roll until its words are due.
  const [rising, setRising] = useState(false);
  const [out, setOut] = useState<{ res: Reach; id?: string } | null>(l.bound ? { res: l.essence ? 'essence' : 'bound' } : raid.reachesLeft(l) <= 0 ? { res: 'lost' } : l.tries ? { res: 'failed' } : null);
  const cost = raid.reachCost(l);
  const left = raid.reachesLeft(l);
  const again = !out || out.res === 'failed';
  const held = rolled.current?.res === 'bound' || rolled.current?.res === 'essence';
  return (
    <div class={`extract ${out ? `is-${out.res}` : ''} ${rising ? 'is-rising' : ''}`}>
      <div class="extract__stage" ref={stage} aria-hidden="true">
        <span class="extract__beam" />
        <span class="extract__pool" />
        <span class="extract__foe"><Portrait id={e.id} size="100%" tone="red" /></span>
        <span class="extract__shade"><Portrait id={e.id} size="100%" tone="shadow" /></span>
        <span class="extract__motes">{Array.from({ length: 14 }, (_, i) => <i key={i} style={`--i: ${i}; --x: ${(i * 37) % 100}`} />)}</span>
        <b class="extract__word">ARISE</b>
      </div>
      <div class="extract__say">
        <h3 class="extract__who"><RankPlate rank={e.rank} size={26} />{out?.res === 'bound' || out?.res === 'essence' ? e.shadow : e.name}</h3>
        {again && <>
          <p class={l.tries ? 'warn' : ''} key={`t${l.tries}`}>{l.tries ? 'The reach failed. Its mana still lingers.' : 'Its mana lingers.'}</p>
          {/* One like it already serves: this reach is for its Essence. */}
          {l.essence && <p class="extract__gain"><EssenceMark size={18} /> Shadow Essence <span class="grant num">+{l.essence}</span></p>}
          <p class="extract__terms"><Facts items={[<>Attempts left: <b class="num">{left}</b></>, <>Cost: <b class="num">{cost} MP</b></>]} /></p>
          {v.mp >= cost || held
            // A fresh hold for every reach; it stays up while it settles, though the reach has spent the MP it showed.
            ? <HoldButton key={l.tries} hold={{ label: l.tries ? 'Hold To Extract Again' : 'Hold To Extract', ms: 2200, ticks: 8, holding: 'Extracting…', done: 'ARISE', failed: 'Failed', after: reducedMotion() ? 500 : 1900,
              charge: (f) => stage.current?.style.setProperty('--c', String(f)) }}
              decide={() => {
                const res = store.update((x) => raid.extract(x, l, Math.random()));
                const id = res === 'bound' ? store.get().shadows.army[store.get().shadows.army.length - 1]?.id : undefined;
                rolled.current = { res, id };
                const took = res === 'bound' || res === 'essence';
                if (took) { setRising(true); sfx.rankUp(); flash('shadow'); buzz([60, 90, 30, 60, 140]); }
                else stage.current?.style.setProperty('--c', '0');
                return took;
              }}
              onFire={() => {
                const got = rolled.current;
                if (!got || got.res === 'no-mana') return;
                rolled.current = null;
                setRising(false);
                setOut({ res: got.res, id: got.id });
                onResult(got.res, got.id);
                if (got.res === 'failed' || got.res === 'lost') buzz(40);
              }} />
            : <>
              <p class="warn">Not enough MP. ({v.mp}/{cost})</p>
              {/* Short of mana with the Shadow still lingering: a Mana Potion, held or bought, drunk here, without leaving. */}
              <Btn block onClick={() => void drinkFlow('mp')}>
                <Glyph name="potion" /> {shop.held(s, 'mp') ? <>Drink {MANA.name} <span class="btn__aside num">{shop.held(s, 'mp')} held</span></> : <>Buy {MANA.name} <span class="btn__aside"><Shard size={12} /> <span class="num">{MANA.price}</span></span></>}
              </Btn>
            </>}
        </>}
        {out?.res === 'bound' && out.id && <>
          <p><strong>[{e.shadow}]</strong> has joined your army.</p>
          <NameField id={out.id} close={() => close()} />
        </>}
        {out?.res === 'bound' && !out.id && <Btn block onClick={close}>Close</Btn>}
        {out?.res === 'essence' && <>
          <p class="extract__gain"><EssenceMark size={18} /> <Facts items={[<>Shadow Essence <span class="grant">+{l.essence}</span></>, <>Held: <span class="num">{s.shadows.essence}</span></>]} /></p>
          <Btn block onClick={close}>Close</Btn>
        </>}
        {out?.res === 'lost' && <>
          <p class="warn">The mana has dispersed.</p>
          <Btn block onClick={close}>Close</Btn>
        </>}
      </div>
    </div>
  );
}

/** How a reach for a lingering Shadow ended: it held and joined, it held and became Essence, it failed with reaches left, or the last failed. */
type Reach = 'bound' | 'essence' | 'failed' | 'lost';

/** What a hunter just carried out could do about it: the first of these that waits on them, a tap from its window. */
/** What a beaten hunter could do about it, the nearest first: null once nothing is left to spend, wear or deploy. */
function nextStep(s: Save) {
  const sp = skilltree.canSpend(s) ? skilltree.points(s) : 0;
  return s.hunter.points > 0 ? { t: 'Ability Points to spend', n: s.hunter.points, g: 'up', go: openStatus }
    : gear.upgradeCount(s) > 0 ? { t: 'Better gear to wear', n: gear.upgradeCount(s), g: 'Weapon', go: openEquipment }
      : sp > 0 ? { t: 'Skill Points to spend', n: sp, g: 'spark', go: openSkills }
        : shadows.squad(s).length < shadows.slots(s) && s.shadows.army.length > shadows.squad(s).length ? { t: 'Shadows to deploy', n: s.shadows.army.length - shadows.squad(s).length, g: 'roster', go: () => openArmy() }
          : null;
}

/** The one lit button of a defeat, until it is done. */
function NextStep({ s }: { s: Save }) {
  const next = nextStep(s);
  if (!next) return null;
  return (
    <button type="button" class="btn btn--gold btn--lg btn--block nextstep" onClick={() => { sfx.tap(); next.go(); }}>
      <Icon name={next.g} /><span>{next.t}</span><b class="num">{next.n}</b><Glyph name="chevron" />
    </button>
  );
}

/** A find's Equipment Power, least to most, and the piece it would take the place of: none for one already worn. */
function against(s: Save, l: Loot): [number, number, Item | null] {
  const d = 'item' in l ? gear.defOf(l.item) : gear.gearDef(l.defId);
  const worn = d ? wornFor(s, d) : null;
  if (!d) return [0, 0, null];
  if ('item' in l) { const n = gear.score(l.item); return [n, n, gear.slotOf(s, l.item) ? null : worn]; }
  return [...forgedPower(s, d), worn];
}

export function Results({ d, r, onDone, fell }: { d: ReturnType<typeof dungeonById> & object; r: raid.RaidResult; onDone: (next?: Dungeon) => void; fell?: string }) {
  const s = useSave();
  // Everything the run found, to turn over by its grade (ui/loot.tsx): the blueprints first, then any piece found whole.
  // A blueprint a Feat paid turns over in its Challenge's row, not among them (`featFinds`).
  const [found] = useState<Loot[]>(() => {
    const paid = featFinds(r).map((l) => ('defId' in l ? l.defId : ''));
    const bps = r.blueprints.filter((id) => { const k = paid.indexOf(id); if (k < 0) return true; paid.splice(k, 1); return false; });
    return [...bps.map((defId) => ({ defId, blueprint: true })), ...r.loot.map((item) => ({ item }))];
  });
  const turn = useReveal(found);
  const [rowFinds] = useState<Loot[]>(() => featFinds(r));
  const rowTurn = useReveal(rowFinds);
  const [reach, setReach] = useState<Record<number, Reach>>({});
  // The Shadow each extraction bound, by the lingering it came from.
  const [joined, setJoined] = useState<Record<number, string>>({});
  /** The extraction of a lingering Shadow, opened from its alert: the System's sheet, with the hold. */
  const openExtraction = (i: number) => openSheet({
    title: 'Notification', system: { kind: 'shadow' }, stage: true, banner: () => null,
    render: (close) => <Extraction l={r.lingering[i]} close={close} onResult={(res, id) => {
      setReach((x) => ({ ...x, [i]: res }));
      if (id) setJoined((x) => ({ ...x, [i]: id }));
    }} />,
  });
  // Auto Equip's place is kept from the start when an upgrade is waiting, so nothing jumps when it appears.
  const [upgradeWaits] = useState(() => gear.upgradeCount(store.get()) > 0);
  const [equipped, setEquipped] = useState(false);
  // Leaving with a find face down is caught wherever it waits: among the Spoils or in a Challenge's row.
  const faceDown = turn.faceDown + rowTurn.faceDown;
  const revealAll = () => { rowTurn.revealAll(); turn.revealAll(); };
  // A promotion waiting lands as its alert slides in: a chime, and a touch in the hand.
  useEffect(() => {
    if (!r.ready.length) return;
    const t = setTimeout(() => { sfx.ping(); buzz([12, 40, 18]); }, 520);
    return () => clearTimeout(t);
  }, []);
  // A Shadow still in reach is what the screen is for: its Extract is the one lit button, and every way out waits unlit.
  // Of two, the first is lit, and the second once it is settled.
  const inReach = (l: raid.Lingering) => raid.reachesLeft(l) > 0 && vitals.read(s).mp >= raid.reachCost(l);
  const waiting = r.lingering.findIndex(inReach);
  // The same on a defeat: what would make the hunter stronger is lit first, and the way out once it is done.
  const held = waiting >= 0 || (r.outcome === 'defeated' && !!nextStep(s));
  // The loot is already in the Inventory; with some still face down, the way out turns it over first.
  const leave = async (next?: Dungeon) => {
    if (faceDown > 0 && !next) { revealAll(); return; }
    // A Shadow still lingering, with reaches left, disperses when the hunter walks out: a reminder, once.
    if (waiting >= 0) {
      const v = await sys({
        title: 'A Shadow Lingers', kind: 'app', typed: false,
        lines: ['Its mana disperses when you leave the Gate.'],
        actions: [{ label: 'Leave Anyway', value: 'leave' }, { label: 'Extract', value: 'extract', primary: true }],
      });
      if (v !== 'leave') { openExtraction(waiting); return; }
    }
    onDone(next);
  };
  // A floor of the Spire taken opens the next ones: the hunter may climb straight on, while fit to enter.
  const block = r.outcome === 'cleared' && r.spire && spire.isSpire(d) ? spire.nextBlock(s) : null;
  const next = block !== null ? spire.nextSpire(s) : null;
  const climb = next && !entryBlock(s, next) ? next : null;
  const trial = isTrial(d);
  const rifted = isRift(d);
  const title = r.outcome === 'cleared' ? r.spire ? `Floor ${r.spire.floor} Cleared` : trial ? 'Trial Won' : rifted ? 'Rift Cleared' : 'Gate Cleared' : r.outcome === 'withdrawn' ? 'Withdrawn' : 'Carried Out';
  const deal = r.contracts;
  // Ascendant Ember is paid with the XP and the shards; the rest of what the run left are its spoils.
  const ember = r.mats[EMBER.id] ?? 0;
  // What the Feats paid is shown in their rows; the Spoils are what the run left besides.
  const byFeats = featMats(r);
  const mats = ordered(r.mats).map(([id, n]) => [id, n - (byFeats[id] ?? 0)] as [string, number]).filter(([id, n]) => id !== EMBER.id && n > 0);
  // The line under the title says what the title does not: it never repeats the outcome (the owner's call).
  const line: string | null = r.outcome === 'cleared'
    ? isPractice(d) ? 'The Practice Gate is closed.'
      : r.spire ? (r.spire.best ? null : 'The week closed while you were inside, so it does not count this week.')
        : trial ? `The last of the Chosen is down: ${r.depth} in a row.`
          : rifted ? 'Another Rift opens at midnight.'
            : 'A new Gate has opened on the board.'
    : r.outcome === 'withdrawn'
      ? rifted ? 'Another Rift opens at midnight.' : d.floor ? `From the rest on Floor ${d.floor + r.steps - 1}. These floors stay as they are until Monday.`
        : r.rooms ? `${r.steps} of ${r.rooms} rooms cleared. The Gate is still open.` : `Step ${r.steps} of ${r.depth}. The Gate is still open.`
      : trial ? 'The Trial opens again tomorrow. Proven Gates stay proven.'
        : r.carried ? r.carried.fatigue ? `You are on ${r.carried.hp} HP, with Fatigue +${r.carried.fatigue}.` : `You are on ${r.carried.hp} HP. The first time costs no Fatigue.` : null;
  // The weapon carried in, growing familiar: the System reports it, and a rank reached says so.
  const famUp = !!r.familiarity && r.familiarity.rankTo > r.familiarity.rankFrom;
  const famRow = r.familiarity && (() => {
      const f = r.familiarity;
      const up = f.rankTo > f.rankFrom;
      return (
        <div class="alerts">
          <SysAlert delay={250} class={`famalert ${up ? 'is-up' : ''}`} icon={<Icon name="Weapon" />}
            aside={<span class="fampips" aria-label={`Familiarity ${f.rankTo} of ${forge.FAMILIARITY_MAX}`}>{Array.from({ length: forge.FAMILIARITY_MAX }, (_, i) => <i key={i} class={i < f.rankTo ? 'is-on' : ''} />)}</span>}
            sub={up ? undefined : <>Familiarity points <span class="grant num">+{f.to - f.from}</span></>}>
            <strong>[{gear.gearDef(f.defId)?.name}]</strong> {up ? <>Familiarity: {f.rankFrom} → <span class="grant">{f.rankTo}</span></> : <>Familiarity {f.rankTo}</>}
          </SysAlert>
        </div>
      );
  })();
  return (
    <div class={`arena arena--results is-${r.outcome}`} role="dialog" aria-label={title}>
      {turn.flash}{rowTurn.flash}
      <div class={`arena__results stack ${turn.quake || rowTurn.quake ? 'is-quake' : ''}`}>
        {/* The outcome as a title card, after the victory screens of Hades and Slay the Spire: the Gate's grade and
            name small, the outcome large in its colour with a rule drawn under it, then what it means. */}
        {/* A Rift's results are its own: the rating and the score worked out, then what it paid. */}
        {r.rift ? (
          <RiftResults d={d} r={r.rift} title={title} line={line} xp={r.xp?.gained ?? 0} shards={<Shards n={r.shards + r.bounty + deal.shards} />}
            ember={r.mats[EMBER.id] ?? 0} mods={sealing.riftSeals(d)} />
        ) : (
          <>
          <header class="report__head rhead">
            <span class="rhead__gate"><RankPlate rank={d.rank} size={22} /><span class="label">{d.name}</span>{r.red && <span class="rhead__red">Red Gate</span>}</span>
            <h2>{title}</h2>
            <i class="rhead__rule" aria-hidden="true" />
            {r.outcome === 'defeated' && fell && <p class="rhead__fell">Defeated by <b>{fell}</b></p>}
            {line && <p class="muted">{line}</p>}
          </header>
          {r.outcome === 'defeated' && <NextStep s={s} />}
          {/* What the run paid, large and unframed, then the hunter's condition as bars. */}
          <div class={`rpay ${ember > 0 ? 'has-3' : ''}`}>
            {/* The figures alone: what qualified them said nothing the hunter needs (the owner's call). */}
            <div class="rpay__one"><small>XP</small><b class="num grant">+{group(r.xp?.gained ?? 0)}</b></div>
            {r.shards + r.bounty + deal.shards > 0 && <div class="rpay__one"><small>Shards</small><b><Shards n={r.shards + r.bounty + deal.shards} /></b></div>}
            {ember > 0 && <div class="rpay__one is-ember"><small>Ember</small><b class="num"><MatArt id={EMBER.id} size={22} />+{group(ember)}</b></div>}
          </div>
          </>
        )}
        {/* The hunter's HP and Fatigue are the Gates screen's, under Valcorde, not the results' (the owner's call). */}
        {/* A lingering Shadow is the moment of the clear: the creature itself, large, and the way to reach for it. */}
        {r.lingering.map((l, i) => {
          const e = enemyById(l.enemyId)!;
          const out = reach[i];
          const done = out === 'bound' || out === 'essence' || out === 'lost';
          const sh = joined[i] ? s.shadows.army.find((x) => x.id === joined[i]) : undefined;
          return (
            <button type="button" key={`${l.enemyId}-${i}`} class={`lingers sysalert--shadow ${out ? `is-${out}` : ''} ${done ? 'is-done' : i === waiting ? 'is-waiting' : ''}`} disabled={done} data-linger={l.enemyId}
              aria-label={done ? undefined : `The mana of ${e.name} ${out ? 'still lingers' : 'lingers'}. Open the extraction.`} onClick={() => { sfx.tap(); openExtraction(i); }}>
              <span class="lingers__art" aria-hidden="true"><Portrait id={e.id} size="100%" tone="shadow" /></span>
              <span class="lingers__text">
                <b>{out === 'bound' ? (sh ? shadows.nameOf(sh) : e.shadow) : out === 'essence' ? 'Shadow Essence' : e.name}</b>
                <small>{out === 'bound' ? 'Has joined your army.' : out === 'essence' ? <span class="grant num">+{l.essence}</span> : out === 'lost' ? 'Its mana has dispersed.' : out === 'failed' ? `Still lingers. Attempts left: ${raid.reachesLeft(l)}` : l.essence ? <>Its mana lingers. Essence <span class="grant num">+{l.essence}</span></> : 'Its mana lingers.'}</small>
              </span>
              {!done && <span class={`btn btn--lg btn--block lingers__go ${i === waiting ? 'btn--shadow' : ''}`}>Extract</span>}
            </button>
          );
        })}
        {/* What the run left, materials and finds together: Ember is paid above, with the XP and the shards, and what a
            Feat paid is in its row. */}
        {(mats.length > 0 || found.length > 0 || (r.shadowLoot ?? []).length > 0) && (
          <section class="rsec rband spoils" aria-label="Spoils">
            {/* One row of equal tiles, the finds then the materials: centred while it fits, swiped through past that. */}
            <Carousel label="Spoils" n={found.length + mats.length} at={turn.last}>
              {found.map((l, i) => {
                const [lo, hi, worn] = against(s, l);
                return (
                  <LootCell key={'item' in l ? l.item.id : `bp-${l.defId}`} loot={l} i={i} state={turn.stateOf(i)} onTap={() => turn.reveal(i)} under={<span class="spoilrow__power">{hi > 0 && <b class="num">{lo === hi ? powerText(lo) : `${powerText(lo)}-${powerText(hi)}`}</b>}{worn && <Versus lo={lo} hi={hi} worn={gear.score(worn)} />}</span>}
                    onOpen={() => { sfx.tap(); if ('item' in l) openItem(l.item.id); else openBlueprint(l.defId); }} />
                );
              })}
              {mats.map(([id, n]) => (
                <span key={id} class="rmat" data-tier={forge.materialById(id)?.rank}>
                  <span class="rmat__art"><MatArt id={id} size={44} /></span>
                  <small>{forge.materialById(id)?.name ?? id}</small>
                  <b class="num grant">+{group(n)}</b>
                </span>
              ))}
            </Carousel>
            {found.length > 0 && upgradeWaits && (
              // Dimmed until everything is turned over: one more reason to turn it.
              <div class={`loot__act ${faceDown ? '' : 'is-ready'}`}>
                {equipped
                  ? <span class="grant">Upgrades equipped</span>
                  : <Btn kind="goldline" disabled={faceDown > 0} onClick={() => { store.update(gear.autoEquip); setEquipped(true); sfx.success(); }}><i aria-hidden="true">▲</i> Auto Equip Upgrades</Btn>}
              </div>
            )}
            {/* Shadow equipment from a Shadows' cache, in the Shadows' violet: it waits in the hold on the Shadows screen. */}
            {(r.shadowLoot ?? []).length > 0 && (
              <div class="rshade">
                {(r.shadowLoot ?? []).map((it) => <ShadeFind key={it.id} it={it} />)}
              </div>
            )}
          </section>
        )}
        {/* What the clear asked of the hand (`ui/challenges.tsx`): the medal against par, then the Gate's Feats. */}
        {r.outcome === 'cleared' && !isPractice(d) && (r.par || r.feats.asked.length > 0) && (
          <Challenges r={r} turn={rowTurn} onOpen={openBlueprint} />
        )}
        {(r.learned || r.kit) && (
          <div class="alerts">
            {r.learned && <SysAlert delay={120} icon={<Icon name={skillGlyph(r.learned)} />} sub="Equipped.">You have learned <strong>[Skill: {r.learned}]</strong>.</SysAlert>}
            {r.kit && Object.entries(r.kit).map(([id, n]) => <SysAlert key={id} delay={180} icon={<Icon name={THROW_GLYPH[id] ?? 'flash'} />}>You have acquired <strong>[Item: {THROWABLES.find((k) => k.id === id)?.name ?? 'Potion'}]</strong> <span class="grant num">×{n}</span></SysAlert>)}
          </div>
        )}
        {/* What grew a little: said in one row, and opened by whoever wants it. A Familiarity rank reached stands on its own, above. */}
        {famUp && famRow}
        {(r.seals.length > 0 || r.drops > 0 || (r.familiarity && !famUp)) && (
          <details class="rmore" onToggle={(e) => e.currentTarget.open && e.currentTarget.scrollIntoView({ block: 'end', behavior: 'smooth' })}>
            <summary><b>Progress</b><small>{[r.seals.length ? 'Seals' : '', r.drops ? 'Special drops' : '', r.familiarity && !famUp ? 'Familiarity' : ''].filter(Boolean).join(', ')}</small><Glyph name="chevron" /></summary>
            {(r.seals.length > 0 || r.drops > 0) && (
              <div class="alerts">
                {r.seals.length > 0 && <SysAlert delay={150} icon={<Glyph name="lock" />}><strong>[Seals]</strong> {r.seals.map((id) => SEALS[id].name).join(', ')}{r.outcome === 'defeated' ? '. Carried out: nothing is paid.' : '. Their pay is in what the run left.'}</SysAlert>}
                {r.drops > 0 && <SysAlert delay={200} icon={<Icon name="bone" />}><strong>[Special drops]</strong> <span class="grant num">{r.drops}</span> {r.drops === 1 ? 'creature' : 'creatures'} defeated the way their condition asks.</SysAlert>}
              </div>
            )}
            {!famUp && famRow}
          </details>
        )}
        {/* A Chosen felled and a level proved: alerts, as everything the System reports here is. */}
        {(r.chosen || r.ascended !== null) && (
          <div class="alerts">
            {r.chosen && (
              <SysAlert kind="gates" delay={450} class="is-chosen"
                icon={r.chosen.item ? <GearArt item={r.chosen.item} size={38} /> : <Icon name="crown" />}
                onTap={r.chosen.item ? () => openItem(r.chosen!.item!.id) : undefined}
                label={r.chosen.item ? `You have acquired ${gear.defOf(r.chosen.item)?.name}. Open its card.` : undefined}
                aside={r.chosen.item ? null : <span class="num">Mana Shards <span class="grant">+{r.chosen.shards}</span></span>}
                sub={r.chosen.item
                  ? <>You have acquired <strong>[Item: {gear.defOf(r.chosen.item)?.name}]</strong>. Quality: Perfect +{r.chosen.level}<br />[{r.chosen.name}] will return to the Gates.</>
                  : <>[{r.chosen.name}] will return to the Gates.</>}>
                You have defeated <span class="warn">[{r.chosen.name}]</span>.
              </SysAlert>
            )}
            {r.ascended !== null && (
              <SysAlert kind="gold" delay={600} class="is-ascended" icon={<Glyph name="up" />}
                sub={<Facts items={[`[Ascension ${r.ascended}: ${ascension.levelInfo(r.ascended).name}]`, <>Upgrade limit: Perfect <span class="grant">+{r.ascended * OVERCHARGE.per}</span></>, <>Marks <span class="grant">+1</span></>]} />}>
                <span class="grant">ACCESS GRANTED: ASCENSION {r.ascended}</span>
              </SysAlert>
            )}
          </div>
        )}
        <ShadowAlerts grew={r.grew} ready={r.ready} />
        {!isPractice(d) && deal.moved.length > 0 && <QuestLines c={s.contracts} report={deal} />}
        {r.assoc && association.current(s) && <AssocStrip q={association.current(s)!} move={r.assoc} />}
      </div>
      {/* The way on stands at the foot from the first moment: nobody has to scroll a report to leave it. */}
      <footer class="rdock">
        <Btn kind={climb || held ? undefined : 'primary'} size="lg" block onClick={() => void leave()} sound="tap">{faceDown > 0 ? 'Reveal All' : climb ? 'Leave' : 'Leave The Gate'}</Btn>
        {climb && block !== null && <Btn kind={held ? undefined : 'primary'} size="lg" block class="climb" onClick={() => void leave(climb)} sound="tap"><Glyph name="up" /> Climb On <span class="btn__aside">Floors {spire.firstFloor(block)}-{spire.lastFloor(block)}</span></Btn>}
      </footer>
    </div>
  );
}
