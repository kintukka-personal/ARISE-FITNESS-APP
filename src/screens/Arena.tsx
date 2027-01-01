/**
 * The arena: the gate's map, and the fights on it. The hunter picks each step;
 * a fight is fought up to the hunter's turn by the engine, played back beat by
 * beat, then waits for an order. Every step, choice and order goes to the save
 * before it plays, so leaving at any point and coming back lands in the same place.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { music, sfx } from '@/audio/audio';
import type { Ev, Turn } from '@/core/combat';
import { Q, Tip, tipAt, type TipAt, type TipText } from '@/ui/tip';
import { CONDITION } from '@/data/drops';
import * as sealing from '@/core/seals';
import { dropPay } from '@/ui/conditions';
import { THROWABLES, throwOrder, type ThrowId } from '@/core/combat';
import * as skilltree from '@/core/skilltree';
import { NODES } from '@/data/tree';
import * as story from '@/core/story';
import type { Dungeon, Order, Rank, ShadowItem } from '@/core/types';
import * as shadowgear from '@/core/shadowgear';
import { ShadowGearArt, statsText } from '@/ui/shadowgear';
import { RARITY } from '@/core/gear';
import { group } from '@/core/util';
import { dungeonById, isPractice } from '@/core/gates';
import * as spire from '@/core/spire';
import { Medal } from '@/ui/par';
import * as par from '@/core/par';
import { chamberOf, isFight, type MapNode } from '@/core/map';
import { HONE_LEVELS, NODE, trapById } from '@/data/nodes';
import * as blessings from '@/core/blessings';
import { pathOf } from '@/data/tree';
import { BoonCard, BoonChip } from '@/ui/boons';
import { boonById, TIERS } from '@/data/blessings';
import * as ascension from '@/core/ascension';
import { isTrial } from '@/core/trial';
import * as gear from '@/core/gear';
import * as raid from '@/core/raid';
import { CLOCK, type ClockState } from '@/core/clock';
import * as shop from '@/core/shop';
import { bagFor, enterGate, rewardChain } from '@/app/flow';
import { arena } from '@/app/router';
import * as store from '@/store';
import * as system from '@/ui/system';
import { useSave } from '@/store';
import { Btn, Facts, RankPlate } from '@/ui/components';
import { openCreature } from './Brief';
import { MapView } from '@/ui/map';
import { ItemsMark } from '@/ui/items';
import { buzz, flash } from '@/ui/feedback';
import { Glyph, Icon, Shard, SKILL_GLYPH, STAT_ICON } from '@/ui/icons';
import * as forge from '@/core/forge';
import { bundleText, MatArt, ordered } from '@/ui/forge';
import { LootCell, useReveal } from '@/ui/loot';
import { CacheEmblem, openCache, type CacheStage } from '@/ui/cache';
import { lines, toBeats, type Beat } from '@/ui/log';
import { openSheet, pushBack, sys } from '@/ui/overlays';
import { FIGHT_COACH, type FightMoment } from '@/data/narrative';
import { ActionBar, actsOf, Battlefield, gradeOf, IMPACT, playBeat, RING, Scene, tipHead, type Act, type Aiming, type Tell, type UnitView } from '@/ui/battle';
import { leadOf } from '@/core/ranks';
import { leadStat } from '@/core/progression';
import type { Unit } from '@/core/combat';
import { Results } from './Results';

/** The action a lesson points at. A break and a skill are both met with the first skill ready. */
const POINT: Record<FightMoment, string> = { strike: 'Strike', guard: 'Guard', cover: 'Cover', break: 'Strike', skill: 'skill', horde: 'skill' };
/** A hit worth meeting: this much of the health of whoever it lands on. */
const HEAVY = 0.18;
/** What this turn has to teach that the hunter has not been told, the plainest first. */
/** Gates cleared past which the fight teaches nothing. */
const TAUGHT = 12;

function lessonOf(t: Turn, units: UnitView[]): FightMoment | null {
  // A hunter who came up before the lessons were said needs none of them.
  if (store.get().gates.clears >= TAUGHT) return null;
  const heard = store.get().story;
  const heavy = (x: Turn['threats'][number]) => { const u = units.find((v) => v.uid === x.at); return !!u && x.soon && (x.hit?.hi ?? 0) >= u.hp * HEAVY; };
  const holds: [FightMoment, boolean][] = [
    ['strike', true],
    ['guard', t.threats.some((x) => x.at === t.uid && heavy(x))],
    ['break', units.some((u) => u.side === 'e' && u.hp > 0 && (u.intent?.pips ?? 0) > 0 && !u.intent?.broken)],
    ['cover', t.threats.some((x) => x.at !== t.uid && t.allies.includes(x.at ?? '') && heavy(x))],
    ['horde', units.filter((u) => u.side === 'e' && u.fodder && u.hp > 0).length >= 4 && t.skills.some((k) => !k.cd && (WIDE as readonly string[]).includes(k.ability.profile))],
    ['skill', t.skills.some((k) => !k.cd)],
  ];
  return holds.find(([m, on]) => on && !heard.includes(`fight-${m}`))?.[0] ?? null;
}
/** The reaches that land on several. */
const WIDE = ['cleave', 'volley', 'spread', 'burst', 'wild', 'all'] as const;
const PACE = { 1: 560, 2: 260, skip: 0 } as const;
type Pace = keyof typeof PACE;
/** The pace kept in the settings, as the arena reads it; anything else is 1×. */
const paceOf = (p: string | undefined): Pace => (p === 'skip' ? 'skip' : p === '2' ? 2 : 1);


/** The pace and Auto, each a tap in the arena's head: the pace steps 1×, 2×, Skip and round again. */
function PaceMenu({ pace, setPace, auto, toggleAuto }: { pace: Pace; setPace: (p: Pace) => void; auto: boolean; toggleAuto: () => void }) {
  const label = pace === 'skip' ? 'Skip' : `${pace}×`;
  const next: Pace = pace === 1 ? 2 : pace === 2 ? 'skip' : 1;
  return (
    <div class="pace">
      <button type="button" class="pacebtn" data-pace={String(pace)} aria-label={`Pace: ${label}. Change it`} onClick={() => { sfx.tap(); setPace(next); }}><Glyph name="ffwd" /><b class="num">{label}</b></button>
      <button type="button" class={`pacebtn pacebtn--auto ${auto ? 'is-on' : ''}`} aria-pressed={auto} aria-label={`Auto: ${auto ? 'on' : 'off'}`} onClick={toggleAuto}><b>Auto</b></button>
    </div>
  );
}

/** The foes' turns in a round, in beats, however many of them act. */
const FOE_SPAN = 4;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A unit as the arena draws it, apart from the picture the fight goes on moving. */
const copyOf = (x: UnitView): UnitView => ({ ...x, status: [...x.status], turns: { ...x.turns } });

/** A status put on a unit the arena shows, with the turns it holds where it counts them. */
function hold(t: UnitView | undefined, st: string, n?: number) {
  if (!t) return;
  if (!t.status.includes(st)) t.status.push(st);
  if (n !== undefined) t.turns[st] = n;
}

/** A status come off a unit the arena shows. */
function lift(t: UnitView | undefined, st: string) {
  if (!t) return;
  t.status = t.status.filter((x) => x !== st);
  delete t.turns[st];
}

/** Move the arena's picture of everyone forward by one beat's events. */
function apply(local: UnitView[], b: Beat) {
  const u = (x: string) => local.find((v) => v.uid === x);
  for (const e of b.ev) {
    if (e.t === 'hit' || e.t === 'tick') { const t = u(e.v); if (t) t.hp = e.hp; }
    else if (e.t === 'heal') { const t = u(e.a); if (t) t.hp = e.hp; }
    // Defeated, it holds nothing more: its tags come off with it, and no count stands frozen on its card.
    else if (e.t === 'down') { const t = u(e.v); if (t) { t.hp = 0; t.status = []; t.turns = {}; } }
    else if (e.t === 'status') hold(u(e.v), e.s, e.n);
    else if (e.t === 'left') { const t = u(e.v); if (t) Object.assign(t.turns, e.n); }
    // A stun is spent on the action it costs: it comes off then, with no countdown of its own.
    else if (e.t === 'stun') lift(u(e.a), 'Stunned');
    // A creature's own behaviours: a guardian's shield on its ward, a rally on its whole side.
    else if (e.t === 'trick' && e.k === 'shield') hold(e.v ? u(e.v) : undefined, 'Shielded');
    else if (e.t === 'trick' && e.k === 'rally') { for (const t of local) if (t.side === (e.a.startsWith('e') ? 'e' : 'p') && t.hp > 0) hold(t, 'Emboldened', e.n); }
    else if (e.t === 'guard') hold(u(e.a), 'Guarded');
    else if (e.t === 'move') { const t = u(e.a); if (t) t.row = e.row; }
    else if (e.t === 'cover') {
      hold(u(e.a), 'Guarded');
      hold(u(e.v), 'Covered');
    }
    else if (e.t === 'intent') { const t = u(e.u); if (t) { const { t: _t, u: _u, ...i } = e; t.intent = i; } }
    else if (e.t === 'pip') { const t = u(e.v); if (t?.intent) t.intent = { ...t.intent, pips: e.left }; }
    else if (e.t === 'break') { const t = u(e.v); if (t?.intent) t.intent = { ...t.intent, broken: true }; }
    else if (e.t === 'expire') {
      const t = u(e.v);
      lift(t, e.s);
      // The hunter's guard coming down is their next turn starting: a cover they gave ends with it.
      if (t?.uid === 'hero' && e.s === 'Guarded') for (const v of local) v.status = v.status.filter((x) => x !== 'Covered');
    }
    else if (e.t === 'passive' && e.k === 'stand') { const t = u(e.u); if (t) t.hp = 1; }
    else if (e.t === 'passive' && e.hp !== undefined) { const t = u(e.u); if (t) t.hp = e.hp; }
    else if (e.t === 'support') {
      const st = e.s === undefined ? 'Rallied' : e.s;
      if (st) for (const t of local) if (t.side === (e.a.startsWith('e') ? 'e' : 'p') && t.hp > 0) hold(t, st, e.n);
    } else if (e.t === 'cast' && e.k === 'taunt') hold(u(e.a), 'Guarded');
  }
}

interface Room { label: string; boss: boolean; index: number }

type Phase = 'map' | 'fight' | 'turn' | 'decide' | 'node' | 'results';

/** A step being shown: a rest or a cache as it happened, or a choice waiting, then how it went. */
interface Panel { node: MapNode; item?: string; mats?: Record<string, number>; shade?: ShadowItem; done?: raid.Resolution; rested?: { pick: raid.RestPick; potions: number } }

export function Arena() {
  const s = useSave();
  const id = arena.use();
  const d = id ? dungeonById(id) : undefined;
  const run = s.gates.raid;
  const [phase, setPhase] = useState<Phase>('map');
  const [room, setRoom] = useState<Room | null>(null);
  const [won, setWon] = useState<boolean | null>(null);
  const [units, setUnits] = useState<UnitView[]>([]);
  const [feed, setFeed] = useState<{ text: string; tone: string; k: number }[]>([]);
  // The pace the hunter last set, kept from Gate to Gate.
  const [pace, setPaceNow] = useState<Pace>(() => paceOf(store.get().settings.pace));
  const setPace = (p: Pace) => { setPaceNow(p); store.update((x) => { x.settings.pace = String(p) as typeof x.settings.pace; }); };
  const [auto, setAuto] = useState(false);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [lesson, setLesson] = useState<FightMoment | null>(null);
  const [aim, setAim] = useState<string | null>(null);
  /** A blow on its way in, its ring closing on the foe it goes at, and when that began. */
  const [timing, setTiming] = useState<(Aiming & { act: Act; from: number }) | null>(null);
  const timed = useRef<1 | 2 | undefined>(undefined);
  const stage = useRef<HTMLDivElement>(null);
  /** Every line of the chamber underway, newest first, for the log's sheet. */
  const logRef = useRef<{ text: string; tone: string; k: number }[]>([]);
  /** The ally the hunter would cover. */
  const [ward, setWard] = useState<string | null>(null);
  /** A word on a card tapped to tell what it is. */
  const [tip, setTip] = useState<{ tip: TipText; at: TipAt } | null>(null);
  /** The round the fight shown stands in: a condition within three rounds is met only while it lasts. */
  const [round, setRound] = useState(0);
  const hush = () => setTip((t) => (t?.tip.hover ? null : t));
  const tell: Tell = (el, title, lines, more) => setTip({ tip: { ...tipHead(title), ...more, title, lines }, at: tipAt(el) });
  const [panel, setPanel] = useState<Panel | null>(null);
  const [result, setResult] = useState<raid.RaidResult | null>(null);
  const paceRef = useRef<Pace>(pace);
  paceRef.current = pace;
  const autoRef = useRef(false);
  autoRef.current = auto;
  /** From By Hand up, Auto stands aside in a boss's chamber: every order there is the hunter's. */
  const handRef = useRef(false);
  const aimRef = useRef<string | null>(null);
  aimRef.current = aim;
  /** Settles the turn waiting on the hunter. */
  const pick = useRef<((o: Order | null) => void) | null>(null);
  /** One thing at a time: a tap racing Auto must never take a step or open a chamber twice. */
  const busy = useRef(false);
  const seq = useRef(0);
  /** The hidden passages open when the map was last shown: one more is announced. Unset until then. */
  const seen = useRef({ passages: -1 });

  useEffect(() => {
    if (!d) return;
    music.set(moodNow());
    const off = pushBack(() => true);
    if (run) void guarded(dispatch);
    return () => { off(); music.set('gates'); };
  }, []);

  if (!d) return null;
  const m = run ? raid.mapOf(d, run) : null;

  const say = (ls: { text: string; tone: string }[]) => {
    if (ls.length) setFeed((f) => [...ls.map((l) => ({ ...l, k: ++seq.current })).reverse(), ...f].slice(0, 200));
  };
  logRef.current = feed;

  async function guarded(fn: () => Promise<void> | void) {
    if (busy.current) return;
    busy.current = true;
    try { await fn(); } finally { busy.current = false; }
  }

  /** Do whatever the run is waiting on. Only ever called inside `guarded`. */
  async function dispatch() {
    const r = store.get().gates.raid;
    if (!r || !d) return;
    // A run closed after a lost chamber, or after the boss fell, is settled by what was recorded.
    if (r.lost) return end('defeated');
    if (raid.bossDown(d, r)) return end('cleared');
    const x = raid.pending(d, r);
    if (x && isFight(x)) return chamber();
    if (x) return open({ node: x });
    toMap();
  }

  function toMap() {
    setPanel(null);
    setPhase('map');
    music.set(moodNow());
    // A hidden passage a room's clearing opened, said once, as the hunter comes back to the map.
    const r0 = store.get().gates.raid;
    if (r0) {
      const open = raid.opened(d!, r0).length;
      if (open > seen.current.passages && seen.current.passages >= 0) say([{ text: '▸ A wall gives way. There is a passage behind it.', tone: 'outcome' }]);
      seen.current.passages = open;
    }
    if (autoRef.current) later(() => {
      const r = store.get().gates.raid;
      const move = r ? raid.systemNext(d!, r) : null;
      if (!move) return;
      if ('rest' in move) {
        void guarded(async () => {
          const was = clockNow();
          store.update((x) => raid.moveTo(d!, x.gates.raid!, move.rest));
          await tellClock(was);
          later(() => void restNow(raid.systemRest(store.get(), d!, store.get().gates.raid!), false));
        });
      } else void step(move.enter);
    });
  }

  /** Walk back to a room already cleared: on the Gate clock, each corridor walked is a move. */
  function walkTo(id: string) {
    void guarded(async () => {
      const was = clockNow();
      store.update((x) => raid.moveTo(d!, x.gates.raid!, id));
      await tellClock(was);
    });
  }

  const clockNow = () => { const r = store.get().gates.raid; return r ? raid.clockOf(r) : null; };
  /** The score inside: a Dungeon Break's own once it has begun, the raid's until then. */
  const moodNow = () => (clockNow()?.red ? 'redgate' : 'raid');

  /**
   * What the last move did to the Gate clock: the first move past the budget and the Gate turning red each
   * have their window. Every other move past the budget says nothing in the feed (the owner's call: its line restated
   * the band over the plan, in the feed's green against the red): the band's figure flares as it climbs.
   */
  async function tellClock(was: ClockState | null) {
    const r = store.get().gates.raid;
    const c = r ? raid.clockOf(r) : null;
    if (!r || !c || !was || c.moves === was.moves || !c.over) return;
    const more = `+${Math.round((raid.mightOf(d!, r) - 1) * 100)}%`;
    if (c.red && !was.red) {
      flash('danger');
      sfx.redGate();
      music.set('redgate');
      // The creatures' share counts up under the window's lines, and the window shakes when it lands.
      const to = Math.round((raid.mightOf(d!, r) - 1) * 100);
      await sys({
        ...system.notify(['[A Dungeon Break has begun.]', system.red('The way out has been sealed.')], 'redgate'),
        body: () => <RedCount to={to} />,
      });
    } else if (!was.over) {
      sfx.gate();
      await sys(system.notify(['[The Gate is stirring.]', `Creatures not yet fought: ${system.red(more)}`], 'gates'));
    }
  }

  /** Rest where the hunter stands, the way picked: once at each rest. From its panel, the panel says so; on the map, the feed does. */
  function restNow(pick: raid.RestPick, inPanel: boolean) {
    return guarded(() => {
      const held = shop.held(store.get(), 'hp');
      if (!store.update((x) => raid.restHere(x, d!, x.gates.raid!, pick))) return;
      sfx.success();
      const potions = shop.held(store.get(), 'hp') - held;
      if (inPanel) {
        setPanel((p) => (p ? { ...p, rested: { pick, potions } } : p));
        if (autoRef.current) later(() => void guarded(dispatch));
        return;
      }
      say([{ text: pick.kind === 'hone' ? `▸ You hone ${pick.skill}.` : pick.kind === 'steady' ? '▸ The party steadies itself.' : '▸ The party rests.', tone: 'outcome' }]);
      if (autoRef.current) toMap();
    });
  }

  /**
   * A toll door's seal, or the room it seals, tapped: ask first, then walk to it and pay what the seal asks (HP, MP, the
   * Gate's alloy, or Shadow Essence), and it opens for good. A seal of Shadow Essence asks in the Shadows' violet. Short
   * of what it asks (too hurt to pay HP and still stand), the window says so and nothing is paid.
   */
  function askToll(key: string) {
    return guarded(async () => {
      const r = store.get().gates.raid;
      const door = r ? raid.tollDoorsOpen(d!, r).find((t) => t.key === key) : undefined;
      if (!r || !door) return;
      const price = raid.tollPrice(store.get(), d!, r, door.near, door.far);
      const shade = price.kind === 'essence';
      const kind = shade ? 'shadow' : 'gates';
      const what = price.kind === 'hp' ? 'HP' : price.kind === 'mp' ? 'MP' : price.kind === 'mats' ? forge.materialById(price.mat!)?.name ?? 'Materials' : 'Shadow Essence';
      const have = price.kind === 'mats' ? forge.held(store.get(), price.mat!) : price.kind === 'essence' ? store.get().shadows.essence ?? 0 : null;
      if (!raid.canPay(store.get(), d!, r, price)) {
        await sys(system.refuse([have === null ? `Not enough ${what}.` : `Not enough ${what}. (${group(have)}/${group(price.n)})`, system.red(`${what} -${group(price.n)}`)], kind));
        return;
      }
      // The System's window, as every window the plan opens: the Gates' frame (the Shadows' for Essence), the cost in red.
      const yes = await sys(system.offer([shade ? 'Would you like to break the seal of Shadow Essence and open the room?' : 'Would you like to break the seal and open the room?', system.red(`${what} -${group(price.n)}`)], kind, 'Break The Seal', 'No', true));
      if (!yes) return;
      const was = clockNow();
      if (!store.update((x) => raid.payToll(x, d!, x.gates.raid!, door.far))) return;
      if (price.kind === 'hp') { sfx.hit(-40); flash('danger'); } else { sfx.stamp(); buzz([12, 30, 18]); }
      say([{ text: shade ? '\u25b8 The Shadow Essence is spent. The seal breaks.' : '\u25b8 You pay the toll. The seal breaks.', tone: 'outcome' }]);
      await tellClock(was);
    });
  }

  /** A rest found and not yet used, tapped on the plan: walk there, a move for each corridor, then its three ways. */
  function restAt(id: string) {
    void guarded(async () => {
      const r = store.get().gates.raid;
      if (!r) return;
      if (raid.standing(d!, r)?.id !== id) {
        const was = clockNow();
        if (!store.update((x) => raid.moveTo(d!, x.gates.raid!, id))) return;
        await tellClock(was);
      }
      restPanel();
    });
  }

  /** Open the rest the hunter stands in, from the plan: its three ways to rest. */
  function restPanel() {
    const r = store.get().gates.raid;
    const x = r ? raid.standing(d!, r) : null;
    if (x) open({ node: x });
  }

  /** Drink a Health Potion between steps, from the bag: the feed says what it restored. */
  function drinkNow() {
    void guarded(() => {
      const hp = store.update((x) => raid.drinkPotion(x, d!, x.gates.raid!));
      if (!hp) return;
      sfx.success();
      say([{ text: `▸ You drink a Health Potion. HP +${hp}.`, tone: 'outcome' }]);
    });
  }

  /** Run `fn` shortly, if Auto is still on by then. */
  function later(fn: () => void) {
    setTimeout(() => { if (autoRef.current) fn(); }, 500);
  }

  /** Take a step on the map. */
  function step(nodeId: string) {
    return guarded(async () => {
      const was = clockNow();
      const res = store.update((x) => raid.choose(x, d!, x.gates.raid!, nodeId));
      if (!res) return;
      await tellClock(was);
      if (isFight(res.node)) return chamber();
      // A rest found in a Gate opens its three ways at once, Later keeping it lit on the plan (the owner's call: the
      // window that asked first said what Later says). Auto keeps it for the boss, as the System does.
      // Down the stairs: the next floor's plan, at once.
      if (res.node.kind === 'down') {
        const r = store.get().gates.raid!;
        const m1 = raid.mapOf(d!, r);
        say([{ text: `▸ Floor ${(raid.standing(d!, r)?.floor ?? 0) + 1} of ${m1.floors.length}.`, tone: 'room' }]);
        sfx.gate();
        return toMap();
      }
      open({ node: res.node, item: res.item, mats: res.mats, shade: res.shadowItem });
    });
  }

  function open(p: Panel) {
    setPanel(p);
    setPhase('node');
    if (!autoRef.current) return;
    const r = store.get().gates.raid!;
    // A rest waiting up a tower takes the System's pick; one found in a Gate is kept for the boss, as the
    // System keeps it. A shrine, a Font, a trap or an event takes its choice.
    if (p.node.kind === 'rest' && !p.rested && raid.pending(d!, r)?.id === p.node.id) later(() => void restNow(raid.systemRest(store.get(), d!, store.get().gates.raid!), true));
    else if (!p.done && raid.pending(d!, r)) later(() => void choice(raid.systemChoice(p.node, r)));
    else later(() => void guarded(dispatch));
  }

  /** Make the choice a shrine, a trap or an event is waiting on. */
  function choice(i: number) {
    return guarded(() => {
      const out = store.update((x) => raid.resolve(x, d!, x.gates.raid!, i));
      if (!out) return;
      if (out.effect.hurt) { sfx.hit(-40); flash('danger'); } else if (out.won) sfx.success();
      open({ node: out.node, item: out.item, mats: out.mats, done: out });
    });
  }

  /** Play the log from `from` to its end, at the chosen pace. Returns where it got to. */
  async function show(log: Ev[], from: number, local: UnitView[]) {
    const name = (uid: string) => local.find((u) => u.uid === uid)?.name ?? '?';
    // A condition met: the way it fell, and what it leaves.
    const drop = (uid: string) => {
      const u = local.find((x) => x.uid === uid);
      return u?.ref && u.cond ? `${CONDITION[u.cond].said}. ${dropPay(u.ref, !!u.boss)}.` : null;
    };
    const beats = toBeats(log.slice(from));
    // The party strikes as a party: an ally's blow starts while the last ally's is still landing.
    const byAlly = (b?: (typeof beats)[number]) => { const e = b?.ev[0]; return !!e && e.t === 'hit' && e.a !== 'hero' && !e.a.startsWith('e'); };
    // A crowd acts as a crowd: however many foes stand there, their turns together take no longer than `FOE_SPAN` beats.
    const byFoe = (b?: (typeof beats)[number]) => { const e = b?.ev[0]; return !!e && b.kind === 'act' && 'a' in e && typeof e.a === 'string' && e.a.startsWith('e'); };
    const crowd = Math.max(1, beats.filter(byFoe).length + beats.filter((b) => b.kind === 'volley').length);
    const foeShare = Math.min(1, FOE_SPAN / crowd);
    for (const [n, b] of beats.entries()) {
      const p = paceRef.current;
      const ls = lines(b, name, drop);
      // The blow travels first, and what it did shows as it lands.
      if (p !== 'skip' && ls.length && b.kind !== 'round') {
        const mine = b.ev[0].t === 'hit' && b.ev[0].a === 'hero' ? timed.current : undefined;
        if (mine) timed.current = undefined;
        playBeat(stage.current, b, PACE[p], mine);
        await sleep(PACE[p] * IMPACT);
      }
      apply(local, b);
      if (b.ev[0]?.t === 'round') setRound(b.ev[0].n);
      // Skip still writes the log, so what happened between turns can be read; it only takes no time.
      if (p === 'skip') { say(ls); continue; }
      setUnits(local.map(copyOf));
      // A beat with nothing to say (a foe settling its next move) costs no time.
      if (!ls.length) continue;
      say(ls);
      if (b.ev.some((e) => e.t === 'down')) sfx.fall();
      else if (b.ev.some((e) => e.t === 'hit')) sfx.blow(b.ev.some((e) => e.t === 'hit' && e.crit), b.ev.some((e) => e.t === 'hit' && e.a.startsWith('e')));
      else if (b.ev.some((e) => e.t === 'miss')) sfx.whiff();
      else if (b.ev.some((e) => e.t === 'heal')) sfx.success();
      await sleep(PACE[p] * (b.kind === 'round' ? 0.2 : b.kind === 'volley' ? 1.1 - IMPACT : byAlly(b) && byAlly(beats[n + 1]) ? 0.12 : Math.max(0.1, (byFoe(b) && byFoe(beats[n + 1]) ? foeShare : 1) - IMPACT)));
    }
    setUnits(local.map(copyOf));
    return log.length;
  }

  /** Wait for the hunter to give an order, or for Auto to take the turn. */
  async function ask(t: Turn, local: UnitView[]): Promise<Order | null> {
    if (autoRef.current && !handRef.current) return null;
    const live = local.filter((u) => t.foes.includes(u.uid));
    if (!aimRef.current || !t.foes.includes(aimRef.current)) {
      // At the creature nearest to falling, and at a weak one only where nothing else stands.
      const real = live.filter((u) => !u.fodder);
      const from = real.length ? real : live;
      setAim(from.reduce((a, b) => (b.hp < a.hp ? b : a), from[0])?.uid ?? null);
    }
    // The ally to cover, unless one still standing was chosen: the one with the most coming at them.
    setWard((w) => {
      if (w && t.allies.includes(w)) return w;
      const most = (a: string) => t.threats.filter((x) => x.soon && x.at === a).reduce((n, x) => n + (x.hit?.hi ?? 0), 0);
      return t.allies.reduce<string | null>((best, a) => (best === null || most(a) > most(best) ? a : best), null);
    });
    setTurn(t);
    setPhase('turn');
    // One thing taught at a time, on the field itself and as it first matters: never a window over the fight.
    const m = lessonOf(t, local);
    setLesson(m && store.update((x) => story.markOnce(x, `fight-${m}`)) ? m : null);
    return new Promise((res) => { pick.current = res; });
  }

  function give(o: Order | null) {
    const f = pick.current;
    if (!f) return;
    pick.current = null;
    setTiming(null);
    timed.current = o?.timed;
    setTurn(null);
    setLesson(null);
    setPhase('fight');
    f(o);
  }

  /** An action tapped. A blow closes a ring on its foe first, and a tap as it closes times it; anything else plays at once. */
  function use(a: Act) {
    if (timing) return;
    sfx.tap();
    const order: Order = { use: a.use === 'Throw' && toss ? throwOrder(toss) : a.use, ...(a.at ? { at: a.at } : {}) };
    const how = store.get().settings.timing;
    if (!a.dmg || !a.at || paceRef.current === 'skip') return give(order);
    if (how === 'off') return give({ ...order, timed: 1 });
    if (a.at !== aim) setAim(a.at);
    setTiming({ uid: a.at, ms: paceRef.current === 2 ? RING.ms * 0.8 : RING.ms, act: a, from: performance.now() });
  }
  /** The blow let go: by a tap, graded by how near the ring was to closing, or by the ring itself, plain. */
  function strike(tapped: boolean) {
    const t = timing;
    if (!t) return;
    const g = tapped ? gradeOf(performance.now() - t.from, t.ms, store.get().settings.timing === 'wide') : undefined;
    if (g) sfx.timed(g === 2);
    give({ use: t.act.use, at: t.uid, ...(g ? { timed: g } : {}) });
  }
  useEffect(() => {
    if (!timing) return;
    const id = setTimeout(() => strike(false), timing.ms + RING.late);
    return () => clearTimeout(id);
  }, [timing]);

  /** Fight the chamber underway. Only ever called inside `guarded`. */
  async function chamber() {
    const st = store.get();
    const r = st.gates.raid;
    if (!r || !d) return;
    const { party, ch, node } = raid.resume(st, d, r);
    const c = chamberOf(d, node);
    // A Dungeon Break keeps its own score, the boss's chamber too.
    if (raid.clockOf(r)?.red) music.set('redgate');
    else if (c.boss) music.set('boss');
    setRoom({ label: c.label, boss: c.boss, index: node.n });
    handRef.current = c.boss && ascension.bossByHand(ascension.levelOf(r));
    setWon(null);
    setPhase('fight');
    const local: UnitView[] = ch.roster.map((u) => ({ ...u, status: [...u.status], turns: { ...u.turns }, ...(u.side === 'p' ? { face: faceOf(st, party.find((x) => x.uid === u.uid)) } : {}) }));
    setUnits(local.map(copyOf));
    setRound(ch.log.reduce((n, e) => (e.t === 'round' ? n + 1 : n), 0));
    setFeed([{ text: `[${c.label}] ${c.foes.length > 1 && !c.horde ? 'have' : 'has'} appeared.`, tone: 'room', k: ++seq.current }]);
    if (handRef.current) say([{ text: '▸ Auto is not available in this chamber.', tone: 'muted' }]);
    // Coming back mid-chamber: everything the saved orders already played is shown at once.
    let at = 0;
    if ((r.orders ?? []).length) {
      for (const b of toBeats(ch.log)) apply(local, b);
      at = ch.log.length;
      setUnits(local.map(copyOf));
      say([{ text: '▸ Fight resumed.', tone: 'muted' }]);
    }
    at = await show(ch.log, at, local);
    while (ch.turn) {
      const o = await ask(ch.turn, local);
      // The order is in the save before it plays: leaving now cannot undo it.
      const given = store.update((x) => raid.order(x, x.gates.raid!, o));
      ch.play(given);
      at = await show(ch.log, at, local);
    }
    const res = ch.result();
    store.update((x) => raid.record(x, d, x.gates.raid!, party, res));
    const hero = local.find((x) => x.uid === 'hero');
    const left = local.filter((x) => x.side === 'p' && x.hp > 0).length;
    const band = !hero || hero.hp <= 0 ? 'Down' : hero.hp >= hero.mx ? 'Unhurt' : hero.hp / hero.mx >= 0.75 ? 'Grazed' : hero.hp / hero.mx >= 0.45 ? 'Wounded' : 'Badly hurt';
    say(res.won
      ? [{ text: `▸ [${res.label}] cleared. Rounds: ${res.rounds}. Standing: ${left}. Condition: ${band}.`, tone: 'outcome' }]
      : [{ text: `▸ [${res.label}] not cleared. The party has been carried out.`, tone: 'loss' }]);
    if (res.won) buzz(20);
    // A Gatekeeper down breaks the seal on its vault: the door behind it, or, on an older plan, somewhere else.
    const sealed = res.won && node.kind === 'elite' ? raid.mapOf(d, r).nodes.find((x) => x.kind === 'vault') : undefined;
    if (sealed) say([{ text: node.next.includes(sealed.id) ? '▸ The seal on the door behind it breaks.' : '▸ Somewhere in the Gate, a seal breaks.', tone: 'outcome' }]);
    if (!res.won) { sfx.alarm(); flash('danger'); buzz([40, 60, 120]); }
    setWon(res.won);
    // A lost chamber, or the boss down: that is the run's to end. Anything else, back to the map.
    if (!res.won || res.boss) return setPhase('decide');
    await new Promise((r2) => setTimeout(r2, paceRef.current === 'skip' ? 0 : 620));
    toMap();
  }

  function end(outcome: raid.Outcome) {
    const res = store.update((x) => raid.finish(x, d!, x.gates.raid!, outcome));
    setResult(res);
    setPhase('results');
    music.set('gates');
    if (outcome === 'cleared') { sfx.rankUp(); flash('gold'); buzz([26, 40, 20, 40, 90]); }
  }

  /** Out of the Gate, through what the run paid; and on into the next floors of the Spire, if the hunter climbs on. */
  async function leave(next?: Dungeon) {
    arena.set(null);
    const went = await rewardChain(result?.xp ?? null, next ? undefined : 'gates');
    if (next && !went) await enterGate(next);
  }

  if (phase === 'results' && result) return <Results d={d} r={result} onDone={leave} fell={room?.label} />;

  // Foresight: every foe's damage and chance to hit shown, on its card and on Guard and Cover.
  const sight = skilltree.foresees(s);
  // The throwable the run readied as it walked in; a run opened before that throws the first kind it holds.
  const toss: ThrowId | null = run?.throw ?? THROWABLES.find((k) => (turn?.throws[k.id] ?? 0) > 0)?.id ?? null;
  const acts = phase === 'turn' && turn ? actsOf({ turn, units, aim, ward, toss, sight, dry: !sealing.potionsAllowed(sealing.of(run)), level: (k) => skillLevel(s, k) }) : null;
  const depth = m?.layers.length ?? 0;
  const rooms = m && !m.tower ? raid.stepsOf(m) : 0;
  const toggleAuto = () => {
    sfx.tap();
    const on = !auto;
    autoRef.current = on;
    setAuto(on);
    if (!on) return;
    // Switching Auto on hands the System whatever is waiting: a turn, the next step, or a choice.
    give(null);
    if (phase === 'map') toMap();
    if (phase === 'node' && panel) open(panel);
  };
  const onMap = phase === 'map' || phase === 'node';
  const clock = run ? raid.clockOf(run) : null;
  // The step underway, or about to be taken; a rest or cache already done still counts as where you stand.
  const here = !run ? 1 : Math.min(depth, raid.pending(d, run) || phase !== 'node' ? run.at + 1 : run.at);
  // The Spire's block goes by its floors under the Spire's name; anything else by its own name.
  const head = phase === 'node' && panel ? nodeName(panel.node, run) : onMap ? (spire.isSpire(d) ? d.name.split(': ').slice(1).join(': ') || d.name : d.name) : room?.label.replace(/ and (\d+) more$/, ' +$1') ?? '…';
  // On the map, the head is the Gate's title card, as Persona 3 Reload names a floor as the party steps onto it:
  // what kind of Gate it is and where in it the hunter stands, small, over its name.
  const stand = run && m && !m.tower ? raid.standing(d, run) : null;
  const floors = m && !m.tower ? m.floors.length : 0;
  // A Trial's name says what it is, so its card says only where in it the hunter stands.
  const kind = isTrial(d) ? '' : spire.isSpire(d) ? 'The Pale Spire' : `${d.rank}-Rank Gate`;
  const where = d.floor ? `Floor ${d.floor + here - 1} of ${d.floor + depth - 1}` : floors > 1 ? `Floor ${(stand?.floor ?? 0) + 1} of ${floors}` : rooms ? '' : `Step ${here} of ${depth}`;
  // A Red Gate, or a Dungeon Break, says so in place of what kind of Gate it is.
  const kicker = [clock?.red || run?.red ? '' : onMap && phase === 'map' ? kind : d.name, onMap && run && ascension.levelOf(run) ? `Ascension ${ascension.levelOf(run)}` : '', onMap && !run?.red ? where : ''].filter(Boolean);
  return (
    <div class={`arena ${room?.boss && !onMap ? 'is-boss' : ''} ${clock?.red ? 'is-redgate' : ''}`} role="dialog" aria-label={`${d.name}${clock?.red ? ', a Dungeon Break' : run?.red ? ', a Red Gate' : ''}, in progress`}>
      <header class={`arena__head ${onMap && phase === 'map' ? 'is-card' : ''}`}>
        <RankPlate rank={d.rank} size={30} />
        <div><span class="label"><Facts items={[clock?.red ? <span class="arena__red">Dungeon Break</span> : run?.red ? <span class="arena__red">Red Gate</span> : null, ...kicker]} /></span><b>{head}</b></div>
        {phase !== 'decide' && <PaceMenu pace={pace} setPace={setPace} auto={auto} toggleAuto={toggleAuto} />}
      </header>
      {onMap && run && m ? (
        <div class="arena__map">
          <Scene d={d} horizon={0.3} red={!!clock?.red || !!run?.red} class="arena__place" />
          <RunHud s={s} d={d} tell={tell} />
          {phase === 'node' && panel
            ? <NodePanel key={panel.node.id} auto={auto} d={d} p={panel} onChoose={(i) => void choice(i)} onGo={() => void guarded(dispatch)} onWithdraw={() => end('withdrawn')} onRest={(pick) => void restNow(pick, true)} />
            : <>
              {feed[0] && <p class={`arena__log feed feed--${feed[0].tone}`} aria-live="polite">{feed[0].text}</p>}
              {clock && <GateClock c={clock} more={Math.round((raid.mightOf(d, run) - 1) * 100)} />}
              <MapView m={m} path={run.path} at={run.at} options={raid.options(d, run).map((x) => x.id)} onPick={(nid) => void step(nid)}
                pos={raid.standing(d, run)?.id} rested={run.rested} onWalk={walkTo} seen={m.tower ? undefined : raid.seen(s, d, run)}
                stir={clock && clock.over ? Math.min(1, clock.over / CLOCK.red) : 0} red={!!clock?.red}
                shrinePath={(x) => pathOf(blessings.shrinePath(run, x))?.name}
                openings={raid.openings(run)} secrets={(k) => raid.secretsOf(d, run, k)}
                tollable={raid.tollDoorsOpen(d, run)} onToll={(key) => void askToll(key)}
                restable={raid.restsFound(d, run)} onRestRoom={restAt} />
            </>}
        </div>
      ) : (
        <Battlefield d={d} units={units} turn={phase === 'turn' ? turn : null} aim={aim} onAim={(u) => { if (!timing) setAim(u); }} ward={ward} onWard={setWard}
          red={!!clock?.red || !!run?.red} boss={!!room?.boss} sight={sight} tell={tell} round={round} stage={stage} timing={timing} lesson={lesson ? FIGHT_COACH[lesson] : null} ticker={feed[0]} onLog={() => openLog(logRef)}
          onFoe={(id) => { const g = dungeonById(d.id); if (g) openCreature(id, g); }}
          banner={won === null ? null : <div class={`bf__banner ${won ? 'is-won' : 'is-lost'}`} role="status"><b>{won ? (room?.boss ? 'Boss Defeated' : 'Cleared') : 'Defeated'}</b><small>Rounds: {round}</small></div>} />
      )}
      {timing && <div class="bf__catch" aria-label="Time the blow" onPointerDown={(e) => { e.preventDefault(); strike(true); }} />}
      {tip && <Tip tip={tip.tip} at={tip.at} close={() => setTip(null)} />}
      <footer class={`arena__foot ${onMap ? '' : 'is-fight'}`}>
        {phase === 'map' && run && m && (
          // The dock, in the thumb's reach as a phone game keeps its bag: the way out or what to do, and the bag.
          <div class="mapdock">
            <div class="mapdock__main">
              {raid.canWithdraw(d, run)
                ? <Btn kind="ghost" block onClick={() => end('withdrawn')}>{m.tower ? 'Withdraw From The Rest' : 'Withdraw'}</Btn>
                : m.tower
                  ? <small class="mapdock__hint">Tap a step that glows.</small>
                  : raid.sealed(d, run) && raid.standing(d, run)?.id === m.start
                    ? <small class="mapdock__hint warn">The way out is sealed until the boss falls.</small>
                    : <small class="mapdock__hint">Tap a room that glows.</small>}
            </div>
            <ItemsMark items={bagFor(s, d, drinkNow)} />
          </div>
        )}
        {(phase === 'fight' || phase === 'turn') && <ActionBar slots={skilltree.slots(s)} point={lesson ? POINT[lesson] : null} acts={acts} busy={phase !== 'turn' || !!timing} onUse={use} tell={tell} hush={hush} armed={timing?.act.use ?? null} />}
        {phase === 'decide' && room && (
          won
            ? <Btn kind="primary" size="lg" block sound="success" onClick={() => end('cleared')}>Claim The Gate</Btn>
            : <Btn kind="danger" size="lg" block onClick={() => end('defeated')}>Carried Out</Btn>
        )}
      </footer>
    </div>
  );
}

/**
 * What the run is carrying, as one slim row along the top in the way Slay the Spire keeps its run in view: the
 * hunter's health, the allies still standing, the shards banked, the things found, and on a Gate the rounds
 * fought against the par of the fights won, its mark the medal they are on pace for, each by its mark over its
 * word; under it, each blessing taken, as Hades lines its boons. No box: it is read, not acted on.
 */
/** One figure of the run, and what it is a tap away. */
function Stat({ cls, label, title, text, tell, children }: { cls?: string; label: string; title: string; text: string; tell: Tell; children: ComponentChildren }) {
  return <button type="button" class={`runhud__stat ${cls ?? ''}`} aria-label={label} onClick={(e) => { sfx.blip(); tell(e.currentTarget, title, [text]); }}>{children}<Q /></button>;
}

function RunHud({ s, d, tell }: { s: ReturnType<typeof useSave>; d: NonNullable<ReturnType<typeof dungeonById>>; tell: Tell }) {
  const run = s.gates.raid;
  if (!run) return null;
  const party = raid.partyFor(s, d, run);
  const hero = party[0];
  const up = party.slice(1).filter((u) => u.alive()).length;
  const found = (run.haul ?? []).length + Object.values(run.stash ?? {}).reduce((n, x) => n + x, 0);
  const hp = Math.round(Math.max(0, hero.hp));
  // Rounds against the par of the fights won so far, and the medal they are on pace for: a Gate's runs only.
  const graded = run.tally?.par !== undefined && !isPractice(d) && !spire.isSpire(d) && !isTrial(d);
  const rounds = run.tally?.rounds ?? 0;
  const parNow = par.whole(run.tally?.par ?? 0);
  const pace = graded && parNow > 0 ? par.medalOf(rounds, run.tally!.par!) : null;
  return (
    <div class="runhud">
      <div class="runhud__row">
        <span class="runhud__hp" aria-label={`Your HP: ${hp} of ${hero.maxHp}`}>
          <Glyph name="heart" /><b class="num">{hp}</b><i aria-hidden="true"><i style={`transform: scaleX(${Math.min(1, hp / Math.max(1, hero.maxHp))})`} /></i>
        </span>
        <Stat label={`Allies standing: ${up} of ${party.length - 1}`} title="Party" text="Allies still standing. One who falls stays down for the run." tell={tell}><Glyph name="roster" /><b class="num">{up}/{party.length - 1}</b></Stat>
        <Stat cls="is-shard" label={`Banked: ${run.purse ?? 0} Mana Shards`} title="Banked" text="Mana Shards found so far, paid when you walk out. Carried out, you lose them." tell={tell}><Shard size={14} /><b class="num">{run.purse ?? 0}</b></Stat>
        {found > 0 && <Stat label={`Found: ${found}`} title="Found" text="Materials and pieces found so far, paid when you walk out." tell={tell}><Glyph name="roomCache" /><b class="num">{found}</b></Stat>}
        {graded && rounds > 0 && (
          <Stat cls={`runhud__par ${pace ? `is-${pace}` : ''}`} label={`Rounds: ${rounds}, par so far ${parNow}${pace ? `, on ${pace} pace` : ''}`} title="Par" text="Your rounds against the rounds these fights should take. Fewer earns a better medal." tell={tell}>
            {pace ? <Medal id={pace} size={16} /> : <Glyph name="timer" />}<b class="num">{parNow ? `${rounds}/${parNow}` : rounds}</b>
          </Stat>
        )}
      </div>
      {(run.blessings ?? []).length > 0 && (
        <div class="boons" aria-label="Blessings">
          {run.blessings.map((b) => <BoonChip key={b} id={b} tier={blessings.tierOf(run, b)} tell={tell} />)}
        </div>
      )}
    </div>
  );
}

/**
 * A Dungeon Break's share, counted up under its window's lines: slowly to 100, then all at once to the rest,
 * and the window shakes as it lands. A screen reader hears the share whole.
 */
function RedCount({ to }: { to: number }) {
  const [n, setN] = useState(0);
  const [done, setDone] = useState(false);
  const el = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const slow = Math.min(100, to);
    const t0 = performance.now();
    const A = 1700, B = to > slow ? 420 : 0;
    let raf = 0;
    let ticked = 0;
    const step = (t: number) => {
      const e = t - t0;
      // The first stretch climbs steadily, the last races, faster and faster.
      const v = e < A ? slow * (e / A) : slow + (to - slow) * Math.min(1, ((e - A) / Math.max(1, B)) ** 2);
      setN(Math.round(v));
      if (t - ticked > (e < A ? 70 : 28)) { ticked = t; sfx.countTick(Math.min(1, v / Math.max(1, to))); }
      if (e < A + B) { raf = requestAnimationFrame(step); return; }
      setN(to);
      setDone(true);
      sfx.slam();
      buzz([90, 30, 140]);
      flash('danger');
      const win = el.current?.closest('.syswin');
      win?.classList.remove('is-shake');
      void (win as HTMLElement | null)?.offsetWidth;
      win?.classList.add('is-shake');
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return (
    <p ref={el} class={`syswin__line redcount ${done ? 'is-done' : ''}`} aria-label={`Creatures not yet fought: +${to}%`}>
      <span aria-hidden="true">Creatures not yet fought: <span class="warn num">+{n}%</span></span>
    </p>
  );
}

/**
 * The Gate clock, a band over the plan, and only once the Gate stirs, as Darkest Dungeon's torch sits over
 * its corridor: the hunter never sees the budget or the moves spent (the owner's call). Stirring, the
 * creatures' share and a bar that fills toward red, with the Gate's mark at its end; past it, the Dungeon Break,
 * sealed.
 */
function GateClock({ c, more }: { c: ClockState; more: number }) {
  if (!c.over) return null;
  const done = c.red ? CLOCK.red : c.over;
  return (
    <div class={`gclock ${c.red ? 'is-red' : 'is-stir'}`} role="meter" aria-valuemin={0} aria-valuemax={CLOCK.red} aria-valuenow={done}
      aria-label={c.red ? `Dungeon Break. Creatures not yet fought +${more}%. The way out is sealed.` : `Stirring. Creatures not yet fought +${more}%.`}>
      <span class="label">{c.red ? 'Dungeon Break' : 'Stirring'}</span>
      <span class="gclock__bar">
        <i class="gclock__fill" style={`width:${(done / CLOCK.red) * 100}%`} />
        <span class="gclock__gate" aria-hidden="true"><Glyph name="roomEntrance" /></span>
      </span>
      {/* Keyed by the share, so each move that raises it flares it once. */}
      <b key={more} class={`gclock__v num ${c.red ? '' : 'is-solo'}`}>+{more}%</b>
      {c.red && <small class="gclock__sub">Sealed</small>}
    </div>
  );
}

/** A cache's find, turned over by its grade as the results turn over what a run found, as soon as the cache is opened. */
function CacheFind({ defId }: { defId: string }) {
  const [loot] = useState(() => [{ defId }]);
  const turn = useReveal(loot);
  useEffect(() => { const t = setTimeout(() => turn.reveal(0), 260); return () => clearTimeout(t); }, []);
  const name = gear.gearDef(defId)?.name;
  return (
    <>
      {turn.flash}
      <div class={`loot loot--cache ${turn.quake ? 'is-quake' : ''}`}>
        <div class="haul"><LootCell loot={loot[0]} i={0} state={turn.stateOf(0)} onTap={() => turn.reveal(0)} /></div>
      </div>
      {turn.stateOf(0) === 'open' && <p class="muted" dangerouslySetInnerHTML={{ __html: system.outcome({ text: '' }, { item: name }).join('<br />') }} />}
    </>
  );
}

/** A Shadows' cache's find: its piece of Shadow equipment in the Shadows' violet, its name, grade and what it adds. */
export function ShadeFind({ it }: { it: ShadowItem }) {
  return (
    <div class="shadefind">
      <ShadowGearArt it={it} size={64} />
      <b>[{shadowgear.nameOf(it)}]</b>
      <small>{RARITY[it.rank as Rank].name} Shadow {shadowgear.slotDef(it.slot).name}</small>
      <small class="num shadefind__stats">{statsText(it).map((t) => <span key={t}>{t}</span>)}</small>
    </div>
  );
}

/** A room's name as the panel heads it: a shrine by its Path (`Shrine of Ruin`). */
function nodeName(x: MapNode, run: ReturnType<typeof useSave>['gates']['raid']): string {
  if (x.kind === 'shrine' && run) return `Shrine of ${pathOf(blessings.offerAt(run, x).path)?.name ?? ''}`;
  return NODE[x.kind].name;
}

/** The narration over a shrine's or a Font's cards: what the hunter finds, plainly. */
const SHRINE_LINE = 'Three marks are cut into the altar stone. Each one is warm to the touch.';
const FONT_LINE = 'Water wells up through a crack in the floor, lit from beneath.';

/** What a cache or a vault held in materials: a tile to each, its art, the figure and its name, as the results' Spoils set them. */
function MatTiles({ b }: { b: forge.Bundle }) {
  return (
    <span class="rmats">
      {ordered(b).map(([id, n], i) => (
        <span key={id} class="rmat" data-tier={forge.materialById(id)?.rank} style={`animation-delay: ${180 + i * 90}ms`}>
          <span class="rmat__art"><MatArt id={id} size={34} /></span>
          <b class="num grant">+{group(n)}</b>
          <small>{forge.materialById(id)?.name ?? id}</small>
        </span>
      ))}
    </span>
  );
}

/** A step that is not a fight: what happened, or the choice it puts to you. */
function NodePanel({ d, p, auto, onChoose, onGo, onWithdraw, onRest }: {
  d: NonNullable<ReturnType<typeof dungeonById>>; p: Panel; auto: boolean; onChoose: (i: number) => void; onGo: () => void; onWithdraw: () => void; onRest: (pick: raid.RestPick) => void;
}) {
  const s = useSave();
  const run = s.gates.raid;
  const x = p.node;
  const kind = NODE[x.kind];
  const ev = raid.eventAt(x);
  const hero = run?.party[0];
  const waiting = !p.done && run && raid.pending(d, run)?.id === x.id;
  const item = p.item ? gear.gearDef(p.item) : null;
  // A rest in a Gate's rooms is found, not taken: it keeps until the hunter uses it. Up a tower, it waits on them.
  const rooms = !!run && !raid.mapOf(d, run).tower;
  const asks = x.kind === 'rest' && !p.rested && !!run && raid.canRest(d, run);
  const blessed = x.kind === 'shrine' || x.kind === 'font';
  const offer = blessed && run ? blessings.offerAt(run, x) : null;
  // A shrine wears its Path's stat, a trap its own kind (the owner's call: one trap's spikes for every kind read as one trap).
  const glyph = x.kind === 'shrine' && offer ? STAT_ICON[offer.path] ?? kind.glyph
    : x.kind === 'trap' && x.trap ? trapById(x.trap.id)?.glyph ?? kind.glyph : kind.glyph;
  // A cache or a vault waits shut for the hunter to open it; on Auto it is opened for them.
  const cache = x.kind === 'treasure' || x.kind === 'vault' ? x.kind : null;
  const [stage, setStage] = useState<CacheStage>(cache && !auto ? 'shut' : 'open');
  const shut = !!cache && stage !== 'open';
  return (
    <section class={`nodepanel nodepanel--${x.kind} ${cache ? `is-${stage}` : ''} ${x.shadow ? 'is-shade' : ''}`}>
      <header class="nodepanel__head">
        {/* The scene's art: the room's mark, vast and faint, behind light turning slowly round its emblem. */}
        <span class="nodepanel__art" aria-hidden="true"><Icon name={glyph} /></span>
        {cache
          ? <CacheEmblem kind={cache} stage={stage} onOpen={() => openCache(cache, setStage)} />
          : <span class="nodepanel__emblem" aria-hidden="true"><Icon name={glyph} /></span>}
        <b class="nodepanel__title">{ev?.title ?? nodeName(x, run)}</b>
        {/* What a cache or a vault held, centred under its emblem as it opens (the owner's call: not at the foot). */}
        {cache && !shut && (item || p.mats || p.shade) && (
          <div class="nodepanel__spoils">
            {p.shade ? <ShadeFind it={p.shade} /> : item ? <CacheFind key={x.id} defId={p.item!} /> : <MatTiles b={p.mats!} />}
          </div>
        )}
      </header>
      {x.kind === 'rest' && !p.rested && <p>The air is still here. Nothing has come this way in a long time.</p>}
      {asks && run && <RestChoice s={s} run={run} onRest={onRest} />}
      {x.kind === 'rest' && p.rested && <RestDone pick={p.rested.pick} potions={p.rested.potions} run={run} />}
      {shut && <p>{cache === 'vault' ? 'The seal is broken.' : 'Something lies under the dust.'}</p>}
      {shut && <small class="nodepanel__hint">Tap the {cache === 'vault' ? 'vault' : 'cache'} to open it.</small>}
      {cache && !shut && (
        <div class="nodepanel__finds">
          {p.shade ? <p>Shadows gather over something in the dark. You take it.</p>
            : item ? <p>Something lies under the dust. You take it.</p>
            : p.mats ? <p>{x.kind === 'vault' ? 'The seal is broken. What the Gatekeeper kept is stacked inside.' : 'Something lies under the dust. You take what is worth carrying.'}</p>
            : <p>The cache is empty.</p>}
        </div>
      )}
      {blessed && waiting && <p>{offer?.font ? FONT_LINE : SHRINE_LINE}</p>}
      {ev && !p.done && <p>{ev.text}</p>}
      {p.done && <p>{x.kind === 'font' && offer?.font ? 'The water rises around you, and sinks back into the floor.' : blessed ? 'One of the marks burns, and fades into your skin.' : p.done.effect.text}</p>}
      {p.done && (() => {
        const said = p.done.blessing ? blessings.describe(p.done.blessing, p.done.tier) : undefined;
        // A Path's blessing is named with its tier, as its card and its chip name it.
        const b = said && p.done.blessing && p.done.tier && boonById(p.done.blessing) ? { ...said, name: `${said.name} ${TIERS[p.done.tier - 1]}` } : said;
        const lines = system.outcome(p.done.effect, {
          shards: p.done.effect.shards && !isPractice(d) ? shop.gateShards(d.rank, p.done.effect.shards) : undefined,
          item: p.done.item ? gear.gearDef(p.done.item)?.name : undefined,
          mats: p.done.mats ? bundleText(p.done.mats) : undefined,
          blessing: b,
        });
        return lines.length ? <p class="muted" dangerouslySetInnerHTML={{ __html: lines.join('<br />') }} /> : null;
      })()}
      {waiting && offer && run && (
        <div class="boonlist">
          {offer.picks.map((pk, i) => <BoonCard key={pk.id} id={pk.id} tier={pk.tier} from={offer.font ? blessings.tierOf(run, pk.id) : undefined} onPick={() => onChoose(i)} />)}
        </div>
      )}
      {waiting && ev && hero && (
        <div class="stack stack--tight">
          {ev.choices.map((c, i) => {
            const odds = raid.oddsOf(c, hero, ascension.levelOf(run));
            return (
              <button type="button" key={c.label} class={`choice-row ${odds < 1 ? '' : 'is-certain'}`} onClick={() => onChoose(i)}>
                <span class="choice-row__text">
                  <b>{c.label}</b><small>{odds < 1 ? `Success rate: ${Math.round(odds * 100)}%${c.check ? ` (${c.check.stat})` : ''}` : 'Certain'}</small>
                  <i class="choice-row__odds" style={`--p:${odds}`} aria-hidden="true" />
                </span>
                <Glyph name="chevron" />
              </button>
            );
          })}
        </div>
      )}
      {!waiting && !asks && !shut && (
        x.kind === 'rest' && run && !rooms && raid.canWithdraw(d, run)
          ? <div class="row">
            <Btn kind="ghost" onClick={onWithdraw}>Withdraw</Btn>
            <Btn kind="primary" size="lg" class="grow" sound="gate" onClick={onGo}>Press On</Btn>
          </div>
          : <Btn kind="primary" size="lg" block sound="tap" onClick={onGo}>Continue</Btn>
      )}
      {asks && rooms && <Btn kind="ghost" block onClick={onGo}>Later</Btn>}
    </section>
  );
}

/**
 * A rest's three ways, side by side, after the campfire of the reference games: Heal, Hone and Steady,
 * each its mark over its name and what it gives, greyed with the reason where this rest cannot give it.
 * Hone opens the skills it can raise.
 */
function RestChoice({ s, run, onRest }: { s: ReturnType<typeof useSave>; run: NonNullable<ReturnType<typeof useSave>['gates']['raid']>; onRest: (pick: raid.RestPick) => void }) {
  const [honing, setHoning] = useState(false);
  const o = raid.restOptions(s, run);
  const heal = Math.round(o.heal * 100);
  // A level as the tree names it, and past Lv.MAX, how far past it a skill has been honed.
  const lv = (name: string, k: number) => (k < skillMax(name) ? `Lv.${k}` : k === skillMax(name) ? 'Lv.MAX' : `Lv.MAX+${k - skillMax(name)}`);
  if (honing) {
    return (
      <div class="stack stack--tight">
        <small class="label">Hone a skill for the rest of the Gate</small>
        {o.hone.map((name) => {
          // Its level and its multiplier now and honed, each on one line: past Lv.MAX the level reads `Lv.MAX+1` and
          // the multiplier still climbs, so a skill at its peak shows what honing it adds.
          const k = raid.honedLevel(run, name);
          const now = raid.honedAbility(run, name);
          const then = raid.honedAbility(run, name, HONE_LEVELS);
          return (
            <button type="button" key={name} class={`choice-row restskill ${k >= skillMax(name) ? 'is-past' : ''}`} onClick={() => onRest({ kind: 'hone', skill: name })}
              aria-label={`Hone ${name}: ${lv(name, k)} to ${lv(name, k + HONE_LEVELS)}${now && then ? `, ×${now.mult} to ×${then.mult}` : ''}`}>
              <span class="restskill__name"><Icon name={SKILL_GLYPH[name] ?? 'bolt'} /><b>{name}</b></span>
              <span class="restskill__up num" aria-hidden="true">
                <span class="restskill__lv">{lv(name, k)} → <span class="grant">{lv(name, k + HONE_LEVELS)}</span></span>
                {now && then && now.mult !== then.mult && <span class="restskill__mult">×{now.mult} → <span class="grant">×{then.mult}</span></span>}
              </span>
            </button>
          );
        })}
        <Btn kind="ghost" block onClick={() => setHoning(false)}>Back</Btn>
      </div>
    );
  }
  const ways: { key: raid.RestPick['kind']; glyph: string; name: string; gives: string; why?: string; go: () => void }[] = [
    { key: 'heal', glyph: 'heart', name: 'Heal', gives: `Party HP +${heal}%`, why: heal > 0 ? undefined : 'Sealed: Lightless', go: () => onRest({ kind: 'heal' }) },
    { key: 'hone', glyph: 'forge', name: 'Hone', gives: `A skill +${HONE_LEVELS} level`, why: o.hone.length ? undefined : 'No skill equipped', go: () => setHoning(true) },
    { key: 'steady', glyph: 'shield', name: 'Steady', gives: o.potions ? `Debuffs cleared, Health Potion +${o.potions}` : 'Debuffs cleared', go: () => onRest({ kind: 'steady' }) },
  ];
  return (
    <div class="restways" role="group" aria-label="Rest">
      {ways.map((w) => (
        <button type="button" key={w.key} class={`restway restway--${w.key}`} disabled={!!w.why} onClick={w.go} aria-label={`${w.name}: ${w.why ?? w.gives}`}>
          <span class="restway__mark" aria-hidden="true"><Icon name={w.glyph} /></span>
          <b>{w.name}</b>
          <small class={w.why ? 'warn' : ''}>{w.why ?? w.gives}</small>
        </button>
      ))}
    </div>
  );
}

/** What a rest just gave: one line of narration, and the System's line under it. */
function RestDone({ pick, potions, run }: { pick: raid.RestPick; potions: number; run: ReturnType<typeof useSave>['gates']['raid'] }) {
  const heal = run ? Math.round(raid.healShare(ascension.levelOf(run), sealing.of(run)) * 100) : 0;
  if (pick.kind === 'heal') return <><p>The party catches its breath.</p><p class="muted"><span class="grant">Party HP +{heal}%</span></p></>;
  if (pick.kind === 'steady') return <><p>You check your straps and bind what is still bleeding.</p><p class="muted"><Facts items={[<span class="grant">Debuffs cleared</span>, potions > 0 ? <span class="grant">Health Potion +{potions}</span> : null]} /></p></>;
  return <><p>You run through the motions until they come without thinking.</p><p class="muted"><span class="grant">{pick.skill} +{HONE_LEVELS} level</span> until you leave the Gate.</p></>;
}

/** A skill's top level, from the tree. */
const skillMax = (name: string) => NODES.find((n) => n.kind === 'skill' && n.name === name)?.max ?? 1;

/** A skill's level, from the tree: `Lv.2`, or `Lv.MAX`. */
function skillLevel(s: ReturnType<typeof useSave>, use: string): string | null {
  const node = NODES.find((n) => n.kind === 'skill' && n.skill === use && skilltree.levelOf(s, n.id) > 0);
  if (!node) return null;
  const lv = skilltree.levelOf(s, node.id);
  return lv >= node.max ? 'Lv.MAX' : `Lv.${lv}`;
}

/** Whose face one of the party wears: the hunter's and the Association's by what leads them, a Shadow's the creature it was. */
function faceOf(s: ReturnType<typeof useSave>, u?: Unit): UnitView['face'] {
  if (!u) return undefined;
  if (u.tag === 'shadow') return { creature: s.shadows.army.find((x) => x.id === u.ref)?.enemyId };
  if (u.tag === 'hero') return { lead: leadOf(s) ?? leadStat(s.hunter.attrs) };
  return { lead: leadStat(u.base) };
}

/** Every line of the chamber underway, on a sheet. */
function openLog(log: { current: { text: string; tone: string; k: number }[] }) {
  sfx.tap();
  openSheet({ title: 'Fight Log', render: () => <ol class="fightlog">{log.current.map((l) => <li key={l.k} class={`feed feed--${l.tone}`}>{l.text}</li>)}</ol> });
}
