/**
 * The brief: the System's card on a Gate, and the way in, read top to bottom as the reference games lay a
 * stage before it is entered (Honkai: Star Rail's and Genshin Impact's stage cards, Darkest Dungeon's embark,
 * Hades' Pact). Its head is the Gate's portal inside the assessment's ring, a tick to each of the System's runs;
 * under it the facts (the party's power against the boss's, its floors), the objectives, the rewards as tiles, the
 * Seals pressed in place, the enemies as portraits, the party lined up, the Feats and Today's map in a row. The
 * way in is docked at its foot. A creature's card, the map and the bag open over it.
 */
import { Art } from '@/ui/art';
import { opens } from '@/core/opens';
import { powerText } from '@/ui/power';
import { leftBy } from '@/core/engravings';
import { ENGRAVED } from '@/data/engravings';
import { Runestone } from '@/ui/runes';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '@/audio/audio';
import { powerOf } from '@/core/combat';
import { bossKnown, dungeonById, enemyById, entryBlock, isPractice, mapKnown, rankIdx } from '@/core/gates';
import { licensedRank } from '@/core/licence';
import { RARITY } from '@/core/gear';
import * as forge from '@/core/forge';
import { ALLOYS, BLUEPRINTS, EMBER } from '@/data/forge';
import { MatArt, TrackMark } from '@/ui/forge';
import { GATE_XP, PRACTICE_LEVEL, practiceAward } from '@/core/progression';
import { build, mapSeed, sight } from '@/core/map';
import * as contracts from '@/core/contracts';
import * as spire from '@/core/spire';
import * as rift from '@/core/rift';
import { RIFT_EMBER, RIFT_PAR, SCORE } from '@/data/rift';
import * as ascension from '@/core/ascension';
import { isTrial, trialLevel } from '@/core/trial';
import * as association from '@/core/association';
import { goalOf } from '@/ui/assoc';
import { BEYOND, WALKERS } from '@/data/ascension';
import * as walkers from '@/core/walkers';
import { MapView } from '@/ui/map';
import { ItemsMark } from '@/ui/items';
import * as raid from '@/core/raid';
import * as shadows from '@/core/shadows';
import * as shop from '@/core/shop';
import type { Dungeon, Rank, Save } from '@/core/types';
import { dayKey, group } from '@/core/util';
import * as vitals from '@/core/vitals';
import { arena } from '@/app/router';
import * as store from '@/store';
import { createStore, useSave } from '@/store';
import { Btn, Facts as Spaced, RankPlate, useNow } from '@/ui/components';
import { buzz } from '@/ui/feedback';
import { Glyph, Icon, Sign, PowerMark } from '@/ui/icons';
import { HabitMark } from '@/ui/effects';
import { Portrait, Unknown } from '@/ui/portraits';
import { PartyRow, partyPower } from './Party';
import { EnemiesRow } from './Enemies';
import { closeAllSheets, confirm, openSheet, toast } from '@/ui/overlays';
import { bagFor, enterGate } from '@/app/flow';
import * as sealing from '@/core/seals';
import * as feats from '@/core/feats';
import * as par from '@/core/par';
import { SEAL_IDS, SEALS, sealEmber, type SealId } from '@/data/seals';
import { TRICKS, tricksOf } from '@/data/tricks';
import { RED_PAY } from '@/data/red';
import * as red from '@/core/red';
import { FEAT_PAY, FEATS, FEATS_PER_GATE, type FeatId } from '@/data/feats';
import { dropPay } from '@/ui/conditions';
import { CONDITION } from '@/data/drops';
import { ModRows, SealArt } from '@/ui/seals';
import { Medal, NAME as MEDAL_NAME, ParCard } from '@/ui/par';
import { Scene } from '@/ui/battle';
import { Dust } from '@/ui/dust';
import { lean } from '@/ui/lean';
import { biomeOf } from '@/ui/scene';
import { VitalsStrip } from '@/ui/vitals';
import { InfoTag } from '@/ui/infotag';
import type { TipText } from '@/ui/tip';
import { KeyedTips, WardLines } from '@/ui/wards';

/**
 * The Seal button's line while none is taken: what Sealing does, the interface's, at the owner's call
 * (VOICE.md, the brief). The rules themselves are the Guide's.
 */
const SEAL_LINE = 'Sealing a Gate will make it harder to clear, but you will receive additional rewards.';

/** What marks a Gate on the board today: the Practice Gate, one of the Chosen holding it, Ryn's job, or a Daily Quest naming it. */
export function markOf(s: Save, d: Dungeon, quest: boolean, day: string): 'Training' | 'Chosen' | 'Association' | 'Quest' | undefined {
  if (isPractice(d)) return 'Training';
  if (walkers.walking(s, day)?.gateId === d.id) return 'Chosen';
  // The Association pins its job's Gate: Ryn's, so it carries his name for it.
  const job = association.current(s);
  if (job && !association.done(job) && job.gate === d.id) return 'Association';
  return quest ? 'Quest' : undefined;
}

// ------------------------------------------------------------------ what the brief holds between windows

/** The Seals set on a Gate's brief before going in, by Gate and day, held while the app stays open. */
const wanted = createStore<Record<string, SealId[]>>({});
const wantKey = (d: Dungeon) => `${d.id}|${dayKey()}`;
const inOrder = (ids: readonly SealId[]) => [...ids].sort((a, b) => SEAL_IDS.indexOf(a) - SEAL_IDS.indexOf(b));

/**
 * The Seals a brief plays. A run open on the Gate keeps the ones it walked in with, fixed; otherwise the
 * Gate's offer today and those set on it.
 */
function sealsOn(s: Save, d: Dungeon): { offer: SealId[]; taken: SealId[]; fixed: boolean } {
  const run = s.gates.raid?.dungeonId === d.id ? s.gates.raid : null;
  if (run) {
    const own = inOrder(sealing.of(run));
    return { offer: own, taken: own, fixed: true };
  }
  // A Rift's modifiers are its own, the same for every hunter: fixed before the run as during it.
  if (rift.isRift(d)) {
    const mods = sealing.riftSeals(d);
    return { offer: mods, taken: mods, fixed: true };
  }
  const offer = sealing.offered(s, d);
  return { offer, taken: inOrder((wanted.get()[wantKey(d)] ?? []).filter((id) => offer.includes(id))), fixed: false };
}

function setSeal(d: Dungeon, id: SealId, on: boolean) {
  const key = wantKey(d);
  const now = wanted.get()[key] ?? [];
  wanted.set({ ...wanted.get(), [key]: on ? [...now.filter((x) => x !== id), id] : now.filter((x) => x !== id) });
}

/** The Ember the Seals taken pay on a clear: Wardens Wake's counted, though it pays only if the Gatekeeper falls. */
const emberOf = (taken: readonly SealId[], d: Dungeon) => taken.reduce((n, id) => n + sealEmber(id, d.rank), 0);

/** The Gates set red on their briefs before going in, by Gate and day, held while the app stays open (`data/red.ts`). */
const reds = createStore<Record<string, boolean>>({});
/** Whether a brief plays its Gate red: the run open on it as it walked in, otherwise as it is set. */
function redOn(s: Save, d: Dungeon): boolean {
  const run = s.gates.raid?.dungeonId === d.id ? s.gates.raid : null;
  return run ? !!run.red : red.canRed(s, d) && !!reds.get()[wantKey(d)];
}

type Proj = ReturnType<typeof raid.project>;
/** The projections made for briefs, by everything they read: with each Seal pressed, a projection of its own. */
const projections = new Map<string, Proj>();
const projKey = (s: Save, d: Dungeon, taken: readonly SealId[], hot = false) => JSON.stringify([
  d.id, hot, dayKey(), ascension.entryLevel(s, d, isPractice(d)), taken, raid.heroSpec(s), shadows.squad(s).map((x) => x.id),
  s.gates.tactic, s.vitals.hp, s.vitals.fatigue, licensedRank(s),
]);
function remember(key: string, p: Proj) {
  projections.set(key, p);
  if (projections.size > 32) projections.delete(projections.keys().next().value!);
}

/**
 * The System's projection under the Seals given. The first is made at once. After a Seal is tapped the
 * stamp plays first, the last projection standing meanwhile, and the new one is made after it.
 */
function useProjection(s: Save, d: Dungeon, taken: readonly SealId[], hot = redOn(s, d)): { proj: Proj; pending: boolean } {
  const key = projKey(s, d, taken, hot);
  const last = useRef<Proj | null>(null);
  const [, bump] = useState(0);
  let hit = projections.get(key);
  if (!hit && !last.current) {
    hit = raid.project(s, d, 24, undefined, taken, hot);
    remember(key, hit);
  }
  if (hit) last.current = hit;
  useEffect(() => {
    if (projections.has(key)) return;
    const t = setTimeout(() => {
      if (!projections.has(key)) remember(key, raid.project(store.get(), d, 24, undefined, taken, hot));
      bump((n) => n + 1);
    }, 260);
    return () => clearTimeout(t);
  }, [key]);
  return { proj: hit ?? last.current!, pending: !hit };
}

/** The System's odds on a Gate as it would be entered now, if they have been worked out; and the working out. */
export const oddsHeld = (s: Save, d: Dungeon): Proj | null => projections.get(projKey(s, d, [])) ?? null;
export function oddsOf(s: Save, d: Dungeon): Proj {
  const p = oddsHeld(s, d) ?? raid.project(s, d, 24, undefined, []);
  remember(projKey(s, d, []), p);
  return p;
}

// ------------------------------------------------------------------ marks


/**
 * The assessment's ring: a tick to each of the System's runs, lit for each it cleared, round the clear rate
 * as an arc in the verdict's colour. With Seals taken, the rate without them stands behind it, faint.
 */
function Ring({ p, plain, r }: { p: Proj; plain: Proj; r: number }) {
  const box = 2 * r + 20;
  const c = box / 2;
  const C = 2 * Math.PI * r;
  const ticks = Array.from({ length: p.runs }, (_, i) => {
    const a = (i / p.runs) * 2 * Math.PI - Math.PI / 2 + Math.PI / p.runs;
    return { x1: c + (r + 6) * Math.cos(a), y1: c + (r + 6) * Math.sin(a), x2: c + (r + 9) * Math.cos(a), y2: c + (r + 9) * Math.sin(a) };
  });
  return (
    <svg viewBox={`0 0 ${box} ${box}`} class="aring" aria-hidden="true">
      {ticks.map((t, i) => <line key={i} {...t} class={`aring__tick ${i < p.cleared ? 'is-on' : ''}`} style={`--i: ${i}`} />)}
      <circle class="aring__track" cx={c} cy={c} r={r} />
      {plain.rate > p.rate && <circle class="aring__ghost" cx={c} cy={c} r={r} transform={`rotate(-90 ${c} ${c})`} style={`stroke-dasharray: ${C * plain.rate} ${C}`} />}
      <circle class="aring__arc" cx={c} cy={c} r={r} transform={`rotate(-90 ${c} ${c})`} style={`stroke-dasharray: ${C * p.rate} ${C}`} />
    </svg>
  );
}

/** A figure that counts its way to a new value, eased as the ring's arc is; it stands still at first. */
function useTween(to: number, ms = 720): number {
  const [v, setV] = useState(to);
  const at = useRef(to);
  useEffect(() => {
    const from = at.current;
    if (from === to) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      const x = from + (to - from) * (1 - (1 - k) ** 3);
      at.current = x;
      setV(x);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return v;
}

// ------------------------------------------------------------------ the brief

/** The brief: the System's card on a Gate, in the Gates' orange. A Trial is advancement, so its card is gold. */
export function openBrief(d: Dungeon) {
  const trial = isTrial(d);
  openSheet({
    title: trial ? `Trial: Ascension ${trialLevel(d) + 1}` : `Gate: ${d.name}`,
    system: trial ? { icon: <Glyph name="cert" />, kind: 'gold' } : { icon: <RankPlate rank={d.rank} size={40} />, kind: 'gates' },
    banner: () => <Hero d={d} />,
    render: (close) => <Brief d={d} close={close} />,
  });
}

/**
 * The brief's head: the Gate itself, painted, what waits at its end standing in it, its name, and the System's odds in a
 * ring, a tick to each run it played. The bag stands at the top beside the way out.
 */
function Hero({ d }: { d: Dungeon }) {
  const s = useSave();
  wanted.use();
  reds.use();
  const hot = redOn(s, d);
  const trial = isTrial(d), practice = isPractice(d), tower = spire.isSpire(d), rifted = rift.isRift(d);
  const level = ascension.entryLevel(s, d, practice);
  const { taken } = sealsOn(s, d);
  const { proj, pending } = useProjection(s, d, taken);
  const { proj: plain } = useProjection(s, d, [], false);
  const figure = useTween(proj.rate * 100);
  const v = raid.verdict(figure / 100);
  const rate = Math.round(figure);
  const plainRate = Math.round(plain.rate * 100);
  const cleared = s.gates.cleared.includes(d.id);
  const mark = markOf(s, d, contracts.named(s, dayKey()).has(d.id), dayKey());
  const known = bossKnown(s, d) || trial;
  return (
    <header class={`bhero ${pending ? 'is-pending' : ''} ${taken.length ? 'is-sealed' : ''} ${hot ? 'is-red' : ''}`} data-tone={v.tone} data-tour="assess" style={`--rc: ${trial ? 'var(--gold)' : `var(--rank-${d.rank})`}; --haze: ${biomeOf(d).haze}; --dust: rgb(${biomeOf(d).light})`} {...lean}>
      <Scene d={d} horizon={0.72} red={hot} />
      <span class="gcard__fog" aria-hidden="true"><i /><i /></span>
      <Dust n={9} />
      <span class={`gcard__boss ${known ? '' : 'is-unknown'}`} aria-hidden="true">{known ? <Portrait id={d.boss} tone="red" /> : <Unknown kind="boss" />}</span>
      <span class="bhero__bag"><ItemsMark items={bagFor(s, d)} /></span>
      <div class="bhero__text">
        <h3 class="bhero__title"><small class="bhero__grade">{trial ? 'Trial of Ascension' : tower ? `${d.rank}-Rank floors` : rifted ? `${d.rank}-Rank Daily Rift` : hot ? `${d.rank}-Rank Red Gate` : `${d.rank}-Rank Gate`}</small> <span class="bhero__name">{trial ? `Ascension ${trialLevel(d) + 1}` : rifted ? dungeonById(d.shape ?? '')?.name ?? d.name : d.name}</span></h3>
        <span class="bhero__tags">
          {!trial && !tower && !practice && !rifted && !cleared && <span class="gmark is-fresh">Never cleared</span>}
          {rifted && <span class="gmark is-rift">Once today</span>}
          {mark && <span class={`gmark is-${mark.toLowerCase()}`}>{mark === 'Association' ? 'Ryn’s job' : mark === 'Training' ? 'Practice' : mark === 'Quest' ? 'Daily Quest' : mark}</span>}
          {level > 0 && <span class="gmark is-chosen">Ascension {level}</span>}
        </span>
      </div>
      <span class="bhero__ring" role="img" aria-label={`Assessment: ${v.text}. Clear rate ${rate}%${(taken.length || hot) && plainRate !== rate ? `, ${plainRate}% ${hot ? 'as it stands' : 'without the Seals'}` : ''}.`}>
        <Ring p={proj} plain={plain} r={36} />
        <span class="bhero__read" aria-hidden="true"><b class="bhero__pct num">{rate}<small>%</small></b><b class="bhero__assess">{v.text}</b></span>
      </span>
    </header>
  );
}

/** The Gate's other papers, each a chip that opens its own window: its Feats, its par, its Seals, the map, the file. */
function Chips({ d, level, taken, offer, fixed, proj }: { d: Dungeon; level: number; taken: SealId[]; offer: SealId[]; fixed: boolean; proj: Proj }) {
  const s = useSave();
  const trial = isTrial(d), rifted = rift.isRift(d);
  const home = rifted ? dungeonById(d.shape ?? '') ?? d : d;
  const hasFeats = !isPractice(d) && !spire.isSpire(d) && !trial;
  const met = hasFeats ? feats.featsOf(d).filter((id) => feats.metOn(s, home).includes(id)).length : 0;
  const best = par.bestOn(s, home);
  const known = mapKnown(s, d);
  const chip = (key: string, mark: ComponentChildren, name: string, value: ComponentChildren, open: () => void, cls = '') => (
    <button type="button" key={key} class={`bchip ${cls}`} data-chip={key} aria-haspopup="dialog" onClick={() => { sfx.tap(); open(); }}>
      <span class="bchip__mark" aria-hidden="true">{mark}</span><b>{name}</b><small>{value}</small>
    </button>
  );
  const show = (title: string, icon: string, render: () => ComponentChildren) => () => openSheet({ title, system: { icon: <Sign name={icon} />, kind: trial ? 'gold' : 'gates' }, render: () => <div class="stack brief" data-gate={d.id} style={`--rc: var(--rank-${d.rank})`}>{render()}</div> });
  return (
    <div class="bchips" role="group" aria-label="More on this Gate">
      {offer.length > 0 && chip('seals', <SealArt id={taken[0] ?? offer[0]} size={24} class={taken.length ? 'is-on' : ''} />, 'Seals', taken.length ? `Ember +${emberOf(taken, d)}` : 'Off',
        show('Seals', 'lock', () => <SealSheet d={d} offer={offer} fixed={fixed} />), taken.length ? 'is-on' : '')}
      {hasFeats && chip('feats', <Glyph name="star" />, 'Feats', `${met}/${FEATS_PER_GATE}`, show('Feats', 'star', () => <FeatList d={d} met={feats.metOn(s, home)} />), met === FEATS_PER_GATE ? 'is-gold' : '')}
      {hasFeats && opens(s, 'par') && proj.par.road > 0 && chip('par', <Medal id={best ?? 'bronze'} size={22} on={!!best} />, 'Par', best ? MEDAL_NAME[best] : 'No medal', show('Par', 'timer', () => <ParCard d={d} best={best} road={proj.par.road} mine={par.bestRounds(s, home)} />))}
      {rifted && chip('score', <Glyph name="up" />, 'Score', rift.best(s) ? group(rift.best(s)) : 'None yet', show('Score', 'up', () => <RiftScoring />))}
      {chip('map', <Sign name={known ? 'survey' : 'lock'} />, 'Map', known ? 'Open' : 'Unseen', () => { if (known) openMap(d, proj.road); else toast('The map shows once you have been inside.', 'warn'); })}
      {chip('file', <Sign name="blueprint" />, 'File', 'Rewards', show(d.name, 'gates', () => <>
        <p class="bfile is-full">{trial ? `${d.trial} of the Chosen, in a row.` : d.theme}</p>
        {trial && <p class="bfile is-full">Rest: None. Withdrawal: Not possible. Allies: None.</p>}
        {level > 0 && <p class="basc"><Glyph name="crown" /><span>Ascension {level}: {ascension.rulesAt(level).map((r) => r.name).join(', ')}{ascension.beyond(level) ? `, Foe strength +${Math.round((BEYOND.growth ** ascension.beyond(level) - 1) * 100)}%` : ''}</span></p>}
        <Facts d={d} level={level} taken={taken} />
        <RewardTiles d={d} level={level} taken={taken} hot={redOn(s, d)} />
      </>))}
    </div>
  );
}

/** The Seals in a window of their own, and the odds with them on, answering as each is pressed. */
/** The one switch that makes a Gate harder and pays for it, over the way in: what it does and what it pays, in a line. */
function RedSwitch({ d, on, fixed }: { d: Dungeon; on: boolean; fixed: boolean }) {
  const set = () => {
    if (fixed) return;
    reds.set({ ...reds.get(), [wantKey(d)]: !on });
    if (!on) { sfx.stamp(); buzz([10, 24, 34]); } else { sfx.blip(); buzz(8); }
  };
  return (
    <button type="button" role="switch" aria-checked={on} aria-disabled={fixed} class={`redswitch ${on ? 'is-on' : ''}`} onClick={set}>
      <Icon name="red" />
      <span class="redswitch__text"><b>Red Gate</b><small>Creatures +{Math.round((red.redShare(d) - 1) * 100)}%. Shards, materials ×{RED_PAY.shards}.</small></span>
      <i class="redswitch__track" aria-hidden="true" />
    </button>
  );
}

function SealSheet({ d, offer, fixed }: { d: Dungeon; offer: SealId[]; fixed: boolean }) {
  const s = useSave();
  wanted.use();
  const { taken } = sealsOn(s, d);
  const { proj, pending } = useProjection(s, d, taken);
  const v = raid.verdict(proj.rate);
  return (
    <>
      <p class={`sealodds ${pending ? 'is-pending' : ''}`} data-tone={v.tone}><span>Clear rate</span><b class="num">{Math.round(proj.rate * 100)}%</b><small>{v.text}</small></p>
      <SealStrip d={d} offer={offer} taken={taken} fixed={fixed} />
    </>
  );
}

function Brief({ d, close }: { d: Dungeon; close: () => void }) {
  const s = useSave();
  useNow();
  wanted.use();
  reds.use();
  const hot = redOn(s, d);
  const trial = isTrial(d);
  const rifted = rift.isRift(d);
  // A Trial is fought at the level it proves, whatever is chosen: the party and the pay shown are that level's.
  const level = ascension.entryLevel(s, d, isPractice(d));
  const { offer, taken, fixed } = sealsOn(s, d);
  // The verdict is the engine answering for itself: the Gate, run headlessly, under the Seals taken.
  const { proj } = useProjection(s, d, taken);
  const block = entryBlock(s, d);
  const open = s.gates.raid ? dungeonById(s.gates.raid.dungeonId) : undefined;

  const abandon = async () => {
    const run = store.get().gates.raid;
    if (!run || !(await confirm('Abandon the run?', 'You will be carried out. Nothing banked on this run is kept.', 'Abandon', true))) return;
    store.update((x) => raid.finish(x, d, x.gates.raid!, 'defeated'));
    close();
  };

  return (
    <div class={`stack brief ${trial ? 'is-trial' : ''}`} data-gate={d.id} style={`--rc: ${trial ? 'var(--gold)' : `var(--rank-${d.rank})`}`}>
      <VitalsStrip quick />
      <div class="bsides">
        <EnemiesRow d={d} level={level} taken={taken} weight={{ even: proj.even, answer: proj.answer, red: proj.red }} />
        <PartyRow d={d} level={level} taken={taken} />
      </div>
      <Objectives d={d} level={level} taken={taken} />
      <RewardTiles d={d} level={level} taken={taken} hot={hot} few />
      {rifted && offer.length > 0 && <section class="bbox brmods" aria-label="Modifiers"><span class="label bbox__head">Modifiers</span><ModRows mods={offer} /></section>}
      {/* What a hunter may want to read or set before going in, each behind its own mark. */}
      <Chips d={d} level={level} taken={taken} offer={rifted ? [] : offer} fixed={fixed} proj={proj} />

      {/* The way in stays at the foot of the window, whatever is scrolled past. */}
      <div class="bdock">
        {(red.canRed(s, d) || hot) && <RedSwitch d={d} on={hot} fixed={open?.id === d.id} />}
        {block === 'open' ? open?.id === d.id
          ? <div class="row"><Btn onClick={abandon}>Abandon</Btn><Btn kind="primary" size="lg" class="grow" sound="gate" onClick={() => { closeAllSheets(); arena.set(d.id); }}>Go Back In</Btn></div>
          : <Btn block disabled>Finish or abandon {open?.name ?? 'the open run'} first</Btn>
          : block === 'spent' ? <Btn block disabled>{rifted ? 'You have played today’s Rift. Another opens at midnight.' : 'You have faced the Trial today. It opens again tomorrow.'}</Btn>
            : block === 'down' ? <Btn block disabled>HP 0. It returns by the hour.</Btn>
              : (
                <Btn kind={trial ? 'gold' : 'primary'} class={hot ? 'btn--red' : ''} size="lg" block onClick={() => void enterGate(d, taken, proj.rate, hot)} sound="none" tour="enter">
                  {trial ? 'Enter The Trial' : rifted ? 'Enter The Rift' : hot ? 'Enter The Red Gate' : 'Enter The Gate'}
                </Btn>
              )}
      </div>
    </div>
  );
}

/** The boss, or one of the Chosen in its place, that the brief may name: once the boss is known, or the Chosen walks it. */
export function bossOf(s: Save, d: Dungeon, level: number) {
  const walker = walkers.walking(s, dayKey());
  const holds = walker?.gateId === d.id ? walker : null;
  const met = holds && level >= holds.level ? walkers.walkerOf(holds.level, d.rank as Rank) : null;
  return { holds, met, who: met ?? (bossKnown(s, d) ? enemyById(d.boss)! : null) };
}

/**
 * The facts under the head, as the reference games set a stage's recommended power over its enemies: the
 * party's power against the boss's (the last of the Chosen's, on the Trial), each by the power mark, and how
 * deep it goes, its floors, said before anyone has been inside (the Trial's Chosen). Never its moves: the Gate
 * clock is felt inside, not counted out here (the owner's call). Its rooms wait in Today's map.
 */
function Facts({ d, level, taken }: { d: Dungeon; level: number; taken: SealId[] }) {
  const s = useSave();
  const map = build(d, mapSeed(d, dayKey()));
  const { who } = bossOf(s, d, level);
  const trial = isTrial(d);
  const party = partyPower(s, d, level, taken);
  const foe = who ? powerOf(who.base) : null;
  return (
    <dl class="bfacts">
      <div><dt>Party</dt><dd class="num" aria-label={`Power ${powerText(party)}`}><PowerMark />{powerText(party)}</dd></div>
      <div><dt>{trial ? 'Last Chosen' : 'Boss'}</dt><dd class="num is-foe" aria-label={foe === null ? 'Power unknown' : `Power ${powerText(foe)}`}><PowerMark />{foe === null ? '?' : powerText(foe)}</dd></div>
      <div>
        <dt>{trial ? 'Chosen' : 'Floors'}</dt>
        <dd class="num">{trial || map.tower ? raid.stepsOf(map) : Math.max(1, map.floors.length)}</dd>
      </div>
    </dl>
  );
}

/**
 * What a clear pays, as Honkai: Star Rail and Genshin Impact lay a stage's drops: a tile to each, its mark
 * framed over its name, its figure in the tile's corner. The clear's XP and shards; the bounty while it has
 * never been cleared (the Spire's week, the Trial's level); the Seals' Ember once one is taken; every material
 * the Gate can leave, a tracked one with the Forge's anvil; and the blueprint.
 */
function RewardTiles({ d, level, taken, hot = false, few = false }: { d: Dungeon; level: number; taken: SealId[]; hot?: boolean; few?: boolean }) {
  const s = useSave();
  const trial = isTrial(d);
  const practice = isPractice(d);
  const tower = spire.isSpire(d);
  const pay = ascension.payShare(level);
  const sh = Math.round(shop.GATE_SHARDS[d.rank as Rank] * pay * (hot ? RED_PAY.shards : 1));
  const xp = practice ? practiceAward(s) : Math.round(GATE_XP[d.rank as Rank] * pay * (hot ? RED_PAY.xp : 1));
  /** The odds of a blueprint, in hundredths. */
  const print = (n: number) => Math.round(Math.min(1, n * (hot ? RED_PAY.blueprint : 1)) * 100);
  const rifted = rift.isRift(d);
  // A Rift's first clear is its Gate's.
  const first = !tower && !trial && !practice && !s.gates.cleared.includes(rifted ? d.shape ?? d.id : d.id);
  const sets = raid.homeSets(d);
  const tracked = new Set(practice ? [] : s.tracked ?? []);
  const mats = practice ? [ALLOYS.E.id] : forge.sourcesOf(d, level);
  const ember = emberOf(taken, d);
  const engraving = leftBy(d);
  const tile = (key: string, cls: string, art: ComponentChildren, name: ComponentChildren, n?: ComponentChildren, label?: string, tier?: string) => (
    <li key={key} class={`breward ${cls}`} aria-label={label} data-tier={tier}>
      <span class="breward__art">{art}{n != null && <b class="breward__n num">{n}</b>}</span>
      <small class="breward__name">{name}</small>
    </li>
  );
  return (
    <section class={`bbox ${few ? 'is-few' : ''}`} aria-label="Rewards">
      <span class="label bbox__head">Rewards{hot && <small class="bbox__aside is-red">Red Gate: shards ×{RED_PAY.shards}</small>}{level > 0 && !hot && <small class="grant bbox__aside">Ascension {level}: pay +{Math.round((pay - 1) * 100)}%</small>}</span>
      <ul class="brewards">
        {tile('xp', 'is-xp', <Art sheet="goods" name="xp" />, practice ? `To Level ${PRACTICE_LEVEL}` : 'XP', `+${xp}`, `Gate clear: XP +${xp}`)}
        {!practice && tile('shards', 'is-shard', <Art sheet="goods" name="shard" />, 'Shards', `+${sh}`, `Gate clear: Mana Shards +${sh}`)}
        {first && tile('bounty', 'is-bounty', <Art sheet="goods" name="shards" />, 'First clear', `+${sh * 2}`, `Bounty: XP +${xp}, Mana Shards +${sh * 2}, one-time reward`)}
        {trial && tile('victory', 'is-victory', <Icon name="crown" />, `Ascension ${s.ascension.unlocked + 1} opens`)}
        {tower && tile('week', 'is-victory', <Icon name="spire" />, `Floor ${spire.lastFloor(spire.blockOf(d.floor ?? 1))}`, undefined, 'This week: a new best')}
        {rifted && tile('ember', 'is-ember', <MatArt id={EMBER.id} size={30} />, 'Rift bonus', `+${RIFT_EMBER[d.rank as Rank]}`, `Rift bonus: Ember +${RIFT_EMBER[d.rank as Rank]}`)}
        {!rifted && taken.length > 0 && tile('ember', 'is-ember', <MatArt id={EMBER.id} size={30} />, 'Seal bonus', `+${ember}`, `Seal bonus: Ember +${ember}`)}
        {mats.map((id) => tile(id, `is-mat ${tracked.has(id) ? 'is-tracked' : ''}`, <><MatArt id={id} size={30} />{tracked.has(id) && <TrackMark class="breward__track" />}</>, forge.materialById(id)?.name ?? id, undefined, undefined, forge.materialById(id)?.rank ?? 'none'))}
        {/* A blueprint is a chance, never a promise: a first clear's odds before the Gate is cleared, a clear's after. */}
        {tile('print', 'is-print', practice ? <Icon name="Ring" /> : <Icon name="blueprint" />,
          practice ? 'Ring' : sets.length ? `Blueprint: ${sets.map((x) => x.id).join(' or ')}` : 'Blueprint',
          practice ? '×1' : `${print(first ? BLUEPRINTS.first : sets.length ? BLUEPRINTS.home : BLUEPRINTS.clear)}%`,
          practice ? undefined : `Blueprint: ${print(first ? BLUEPRINTS.first : sets.length ? BLUEPRINTS.home : BLUEPRINTS.clear)}% on a clear`)}
        {/* The engraving the boss, and the Gatekeeper, can leave on a piece found whole, at their odds. */}
        {!practice && !trial && engraving.boss && tile('engr-boss', 'is-engrave', <Runestone e={engraving.boss} size={32} />, engraving.boss.name, `${Math.round(ENGRAVED.boss * 100)}%`, `Engraving: ${engraving.boss.name}, left by the boss at ${Math.round(ENGRAVED.boss * 100)}%`)}
        {!practice && !trial && engraving.keeper && engraving.keeper.id !== engraving.boss?.id && tile('engr-keeper', 'is-engrave', <Runestone e={engraving.keeper} size={32} />, engraving.keeper.name, `${Math.round(ENGRAVED.keeper * 100)}%`, `Engraving: ${engraving.keeper.name}, left by the Gatekeeper at ${Math.round(ENGRAVED.keeper * 100)}%`)}
      </ul>
    </section>
  );
}

/**
 * The Seals, set where they are read, as Hades lays its Pact of Punishment: a wax seal to each, pressed with a
 * tap and lit red, its name under it; what the one last touched does and pays, under them; and the Ember they
 * add on the right. The head's ring answers as each is pressed. A run open on the Gate keeps its own, fixed.
 */
function SealStrip({ d, offer, taken, fixed }: { d: Dungeon; offer: SealId[]; taken: SealId[]; fixed: boolean }) {
  const [shown, setShown] = useState<SealId | null>(null);
  const [pressed, setPressed] = useState<{ id: SealId; on: boolean } | null>(null);
  const ember = emberOf(taken, d);
  const toggle = (id: SealId) => {
    setShown(id);
    if (fixed) return;
    const on = !taken.includes(id);
    setSeal(d, id, on);
    setPressed({ id, on });
    if (on) { sfx.stamp(); buzz([10, 24, 34]); } else { sfx.blip(); buzz(8); }
  };
  const rule = (id: SealId, off = false) => (
    <li key={id} class={`bseals__rule ${off ? 'is-off' : 'is-on'} ${shown === id ? 'is-shown' : ''}`}>
      <SealArt id={id} size={26} class={off ? '' : 'is-on'} />
      <span><b>{SEALS[id].name}</b> {SEALS[id].rule}{SEALS[id].note ? <small> {SEALS[id].note}</small> : null}</span>
    </li>
  );
  return (
    <section class={`bseals ${taken.length ? 'is-on' : ''}`} aria-label="Seals" data-tour="seals">
      <span class="bseals__head">
        <span class="label">Seals</span>
        <span class="bseals__ember"><MatArt id={EMBER.id} size={16} /><b class="num emb" key={ember}>+{ember}</b><small>Ember on a clear</small></span>
      </span>
      <ul class="bseals__set">
        {offer.map((id, i) => {
          const on = taken.includes(id);
          const just = pressed?.id === id;
          return (
            <li key={id} style={`--i: ${i}`}>
              <button type="button" role="switch" aria-checked={on} aria-disabled={fixed}
                class={`bseal ${on ? 'is-on' : ''} ${shown === id ? 'is-shown' : ''} ${just ? (pressed!.on ? 'is-stamped' : 'is-lifted') : ''}`}
                onClick={() => toggle(id)}>
                <span class="bseal__wax"><SealArt id={id} size={42} class={on ? 'is-on' : ''} />{just && pressed!.on && <i class="sealcard__ripple" />}</span>
                <b>{SEALS[id].name}</b>
                <small class="emb">+{sealEmber(id, d.rank)}</small>
              </button>
            </li>
          );
        })}
      </ul>
      {/* Every Seal taken is told, in the order they stand, with what it pays; one only looked at is told after them, dimmed. */}
      <ul class="bseals__rules" aria-live="polite">
        {offer.filter((id) => taken.includes(id)).map((id) => rule(id))}
        {shown && !taken.includes(shown) && rule(shown, true)}
        {!taken.length && !shown && <li class="bseals__rule">{fixed ? 'Fixed for this run.' : SEAL_LINE}</li>}
      </ul>
    </section>
  );
}

/**
 * How a Rift is scored, worked out before it is walked, as Dead Cells and Shattered Pixel Dungeon lay out the
 * score after: a line to each part and its points, the best score kept under them.
 */
function RiftScoring() {
  const s = useSave();
  const best = rift.best(s);
  // Each line by the mark the results give it.
  const lines: [string, string, string][] = [
    ['crossed', 'Each fight won', `${SCORE.fight}`],
    ['roomKeeper', 'Gatekeeper defeated', `${SCORE.keeper}`],
    ['roomBoss', 'Boss defeated', `${SCORE.boss}`],
    ['star', 'Each Feat met', `${SCORE.feat}`],
    ['timer', `Each round under par (${RIFT_PAR} a fight)`, `${SCORE.pace}`],
    ['heart', 'HP left at the end', `up to ${SCORE.health}`],
  ];
  return (
    <section class="bbox brift" aria-label="Score">
      <span class="label bbox__head">Score{best > 0 && <small class="bbox__aside">Best <b class="num">{group(best)}</b></small>}</span>
      <ul class="brift__lines">
        {lines.map(([g, k, v]) => <li key={k}><span class="riftres__mark"><Sign name={g} /></span><span>{k}</span><b class="num">{v}</b></li>)}
      </ul>
      <small class="brift__note">Feats, pace and HP left count on a clear.</small>
    </section>
  );
}

/**
 * A Gate's three Feats, as Honkai: Star Rail sets a stage's three challenges: a star to each, gold once met here,
 * what it asks, and what it pays the first time (the owner's call: never how often the System met it). Once all three
 * are met, one gold row in their place (`FeatsDone`).
 */
function FeatList({ d, met }: { d: Dungeon; met: FeatId[] }) {
  const bpFeat = feats.blueprintFeat(d);
  const asked = feats.featsOf(d);
  const got = asked.filter((id) => met.includes(id)).length;
  const alloy = ALLOYS[d.rank as Rank] ?? ALLOYS.E;
  return (
    <section class="bbox" aria-label="Feats">
      <span class="label bbox__head">Feats<small class="bbox__right"><span class="btabs__stars">{Array.from({ length: FEATS_PER_GATE }, (_, i) => <i key={i} class={i < got ? 'is-on' : ''}>★</i>)}</span></small></span>
      {got === asked.length && asked.length > 0
        ? <FeatsDone asked={asked} />
        : (
          <div class="bfeats">
            {asked.map((id, i) => {
              const done = met.includes(id);
              return (
                <div key={id} class={`bfeat ${done ? 'is-done' : ''}`} style={`--i: ${i}`}>
                  <Glyph name="star" class="bfeat__star" />
                  <span class="bfeat__body">
                    <b>{FEATS[id].name}</b>
                    <small>{FEATS[id].text}</small>
                  </span>
                  <span class="bfeat__side">
                    {/* Its pay as the Par card's Ember: the alloy's art and the figure (the owner's call, where it read `Iron Scrap +10`). */}
                    {done ? <small class="muted">Met</small>
                      : id === bpFeat ? <small class="bfeat__bp">Blueprint +{FEAT_PAY.blueprints}</small>
                        : <small class="bfeat__pay" aria-label={`${alloy.name} +${FEAT_PAY.alloy}`}><MatArt id={alloy.id} size={14} /><span class="num">+{FEAT_PAY.alloy}</span></small>}
                  </span>
                </div>
              );
            })}
          </div>
        )}
    </section>
  );
}

/** A Feat in the one tooltip: its name and `Feat`, and what it asks. */
const featTip = (id: FeatId): TipText => ({
  title: FEATS[id].name, kind: 'Feat', tone: 'gate',
  mark: <span class="tip__mark"><Glyph name="star" /></span>,
  lines: [`${FEATS[id].text}.`],
});

/**
 * Every Feat met on this Gate: one gold row, its three stars lit, `All Feats met` (the owner's call: compact once done).
 * A star tapped tells its Feat; the row's words tapped tell all three.
 */
function FeatsDone({ asked }: { asked: FeatId[] }) {
  const all: TipText = {
    title: 'Feats', kind: 'Met', tone: 'gate',
    mark: <span class="tip__mark"><Glyph name="star" /></span>,
    lines: asked.map((id) => `${FEATS[id].name}: ${FEATS[id].text}.`),
  };
  return (
    <div class="bdone bdone--feats">
      <span class="bdone__marks">
        {asked.map((id) => <InfoTag key={id} class="bdone__star" tip={featTip(id)}><Glyph name="star" /></InfoTag>)}
      </span>
      <InfoTag class="bdone__text" tip={all}><b>All Feats met</b><small class="num">{asked.length}/{asked.length}</small></InfoTag>
    </div>
  );
}

/** Today's map in its own window over the brief: the plan through its fog, a floor at a time, the System's road along it. */
function openMap(d: Dungeon, road: string[]) {
  const trial = isTrial(d);
  openSheet({
    title: `Map: ${trial ? `Ascension ${trialLevel(d) + 1}` : d.name}`,
    system: { icon: <Sign name={trial ? 'crown' : spire.isSpire(d) ? 'spire' : 'survey'} />, kind: trial ? 'gold' : 'gates' },
    render: () => <MapSheet d={d} road={road} />,
  });
}

function MapSheet({ d, road }: { d: Dungeon; road: string[] }) {
  const s = useSave();
  const day = dayKey();
  const map = build(d, mapSeed(d, day));
  const [floor, setFloor] = useState(0);
  const onIt = s.gates.raid?.dungeonId === d.id && s.gates.raid.map === mapSeed(d, day) ? s.gates.raid : null;
  const fog = map.tower ? undefined : onIt ? raid.seen(s, d, onIt) : sight(map, new Set(), raid.remembered(s, mapSeed(d, day)));
  return (
    <div class="bmapsheet">
      <MapView m={map} road={road} seen={fog} floor={floor} onFloor={map.floors.length > 1 ? setFloor : undefined} compact />
    </div>
  );
}

/** One line of a brief's list: its mark, what it says, and at its side its count or its figure. */
function Line({ cls, mark, children, side, open, label }: { cls?: string; mark?: ComponentChildren; children: ComponentChildren; side?: ComponentChildren; open?: () => void; label?: string }) {
  const inner = (
    <>
      <span class="bline__mark" aria-hidden="true">{mark ?? <i />}</span>
      <span class="bline__text">{children}</span>
      {side != null && <span class="bline__side">{side}</span>}
    </>
  );
  // A line that opens a card is a button the width of the list, its chevron at its side.
  if (open) {
    return (
      <li class="bline__li">
        <button type="button" class={`bline is-tap ${cls ?? ''}`} aria-label={label} aria-haspopup="dialog" onClick={() => { sfx.tap(); open(); }}>{inner}</button>
      </li>
    );
  }
  return <li class={`bline ${cls ?? ''}`}>{inner}</li>;
}

/**
 * What the run is for, a line each: the boss first, always (one of the Chosen in its place, the Trial's Chosen
 * in a row); then whatever else a clear here moves, Ryn's job, the Daily Quests it can count toward, the
 * Ascension proof, and Wardens Wake's Gatekeeper.
 */
function Objectives({ d, level, taken }: { d: Dungeon; level: number; taken: SealId[] }) {
  const s = useSave();
  const day = dayKey();
  const known = bossKnown(s, d);
  const boss = enemyById(d.boss)!;
  const walker = walkers.walking(s, day);
  const met = walker?.gateId === d.id && level >= walker.level ? walkers.walkerOf(walker.level, d.rank as Rank) : null;
  const practice = isPractice(d);
  const map = build(d, mapSeed(d, day));
  // Ryn's job, where this Gate does it.
  const job = association.current(s);
  const assoc = job && !association.done(job) && ((job.kind !== 'hunt' && job.gate === d.id) || (job.kind === 'hunt' && d.mobs.includes(job.target ?? ''))) ? job : null;
  // The Daily Quests a run here can count toward.
  const q = contracts.today(s, day);
  const fatigue = vitals.read(s).fatigue;
  const daily = !contracts.contractsOpen(s) || practice || isTrial(d) ? [] : q.list.filter((k) => !k.done && (
    k.kind === 'clear' ? rankIdx(d.rank) >= rankIdx(q.grade)
      : k.kind === 'fell' || k.kind === 'gatekeeper' ? (k.where ?? []).includes(d.id)
        : k.kind === 'offroad' ? !map.tower
          : k.kind === 'tired' ? fatigue >= (k.at ?? 0)
            : k.kind === 'shadows' ? shadows.squad(s).length > 0 : false));
  // The Ascension proof, where a clear here counts toward it.
  const a = s.ascension;
  const proof = ascension.proving(s) && !isTrial(d) && !d.floor && level === a.unlocked && d.rank === licensedRank(s)
    && !a.proof.gates.includes(d.id) && a.proof.gates.length < ascension.proofNeeds(s);
  return (
    <section class="bbox" aria-label="Objectives">
      <span class="label bbox__head">Objectives</span>
      <ul class="blist">
        <Line cls="is-main" mark={<Sign name={isTrial(d) ? 'crown' : 'roomBoss'} />}
          side={isTrial(d) ? <span class="num">{d.trial}</span> : met ? <span class="warn">{met.name}</span> : known ? <span class="warn">{boss.name}</span> : '?'}>
          {isTrial(d) ? 'Defeat the Chosen, one after another' : met ? 'Defeat the Chosen in the boss’s place' : 'Defeat the boss'}
        </Line>
        {assoc && <Line cls="is-assoc" side={<span class="num">{assoc.got}/{assoc.need}</span>}>Association Quest: {goalOf(assoc)}</Line>}
        {daily.map((k, i) => <Line key={i} cls="is-quest" side={<span class="num">{k.got}/{k.need}</span>}>Daily Quest: {contracts.contractText(k, q.grade)}</Line>)}
        {proof && <Line cls="is-proof" side={<span class="num">{a.proof.gates.length}/{ascension.proofNeeds(s)}</span>}>To open Ascension {a.unlocked + 1}: clear it at Ascension {a.unlocked}</Line>}
        {taken.includes('wardens') && !rift.isRift(d) && <Line cls="is-seal" mark={<SealArt size={14} class="is-on" />} side={<span class="emb">Ember +{sealEmber('wardens', d.rank)}</span>}>Wardens Wake: defeat the Gatekeeper</Line>}
      </ul>
    </section>
  );
}

/** A creature's card, over the brief: the boss, the Gatekeeper or one of the Gate's creatures. */
export function openCreature(id: string, d: Dungeon) {
  const e = enemyById(id)!;
  openSheet({
    title: id === d.boss ? `Boss: ${e.name}` : id === d.elite ? `Gatekeeper: ${e.name}` : `Creature: ${e.name}`,
    system: { icon: <Portrait id={id} size={30} tone="red" />, kind: 'gates' },
    render: () => <CreatureCard id={id} d={d} />,
  });
}

/**
 * What a creature is: its portrait in a spotlight, its grade, family, role and power, and whether it
 * serves as a Shadow; what it does besides hit, as the fight's tips word it; the statuses it shrugs off or
 * resists; and its special drop, how to defeat it for more.
 */
function CreatureCard({ id, d }: { id: string; d: Dungeon }) {
  const s = useSave();
  const e = enemyById(id)!;
  const boss = id === d.boss;
  const habits = tricksOf(e, boss || id === d.elite);
  const cond = raid.conditionOf(id, boss);
  return (
    <div class="stack bcreature">
      <section class="bspot is-card">
        <span class="bspot__art"><Portrait id={id} size={112} tone="red" /></span>
        <span class="label">{boss ? 'Gate boss' : id === d.elite ? 'Gatekeeper' : 'Creature'}</span>
        <b class="bspot__name">{e.name}</b>
        <small class="bspot__line"><Spaced items={[`${e.rank}-Rank ${e.family}`, e.role, `Power ${powerText(powerOf(e.base))}`]} /></small>
        {shadows.isBound(s, id) && <span class="gtag is-shadow"><Glyph name="shadows" />Serves as a Shadow</span>}
      </section>
      {habits.length > 0 && (
        <section class="bbox" aria-label="Habits">
          <span class="label bbox__head">Habits</span>
          {/* A status a habit names opens what it does, in the one tooltip (ui/wards.tsx). */}
          {habits.map((h) => <p key={h} class="bhabit"><b class="bhabit__name"><HabitMark id={h} size={17} />{TRICKS[h].name}</b><KeyedTips text={TRICKS[h].about(String(e.rank))} tone="gate" /></p>)}
        </section>
      )}
      {(e.imm.length > 0 || e.res.length > 0) && (
        <section class="bbox" aria-label="Statuses">
          <span class="label bbox__head">Statuses</span>
          {/* Each status's word opens what the ward does, in the one tooltip, never a pill (ui/wards.tsx). */}
          <WardLines imm={e.imm} res={e.res} tone="gate" />
        </section>
      )}
      {cond && (
        <section class="bbox" aria-label="Special drop">
          <span class="label bbox__head">Special drop</span>
          <p class="bhabit"><b class="bhabit__name">{dropPay(id, boss)}</b><KeyedTips text={`${CONDITION[cond].text}.`} tone="gate" /></p>
        </section>
      )}
    </div>
  );
}

/** One of the Chosen holding the Gate, under the boss's spotlight: when it shows itself, and what defeating it pays. */
export function ChosenLine({ d, w, level }: { d: Dungeon; w: walkers.Walker; level: number }) {
  const s = useSave();
  const pay = ascension.payShare(level);
  const beaten = s.ascension.felled.includes(w.level);
  return (
    <div class="bchosen">
      <Glyph name="crown" />
      <span class="grow">
        <span class="label">Chosen</span>
        <b class="warn">[{w.name}]</b>
        <small>{level >= w.level ? `In the boss’s place at Ascension ${level}.` : `Appears at Ascension ${w.level} or higher.`}</small>
        <small>{beaten ? <>Bounty: Mana Shards <span class="grant">+{shop.gateShards(d.rank, WALKERS.bounty * pay)}</span></>
          : <>Masterwork: {RARITY[d.rank as Rank].name} {walkers.slotOf(w.level)}, Perfect +{w.level}</>}</small>
      </span>
    </div>
  );
}

