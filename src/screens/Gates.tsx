/** The Gates: the board, and the way to each Gate's brief (`./Brief`). */
import { powerText } from '@/ui/power';
import { Scene } from '@/ui/battle';
import { Dust } from '@/ui/dust';
import { lean } from '@/ui/lean';
import { biomeOf } from '@/ui/scene';
import { Portrait, Unknown } from '@/ui/portraits';
import { VitalsStrip } from '@/ui/vitals';
import { enterGate } from '@/app/flow';
import { useEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '@/audio/audio';
import { board, bossKnown, dungeonById, enemyById, entryBlock, isPractice } from '@/core/gates';
import { powerOf } from '@/core/combat';
import { licensedRank } from '@/core/licence';
import * as forge from '@/core/forge';
import { GATE_XP } from '@/core/progression';
import * as contracts from '@/core/contracts';
import * as ascension from '@/core/ascension';
import { ASCENSION_FROM, ASCENSION_PAY, ASCENSION_RULED, BEYOND, MARK_MAX, MARKS, OVERCHARGE, PROOF, type Mark } from '@/data/ascension';
import * as marks from '@/core/marks';
import { GATES_LINE } from '@/data/narrative';
import * as system from '@/ui/system';
import * as raid from '@/core/raid';
import * as gear from '@/core/gear';
import * as shop from '@/core/shop';
import * as story from '@/core/story';
import type { Dungeon, Rank, Save } from '@/core/types';
import { RANKS } from '@/core/types';
import { dayKey, hhmmss, msUntilMidnight } from '@/core/util';
import * as vitals from '@/core/vitals';
import { arena } from '@/app/router';
import { warmBoard } from '@/app/warm';
import { redCleared } from '@/core/red';
import * as store from '@/store';
import { useSave } from '@/store';
import { Btn, Facts, RankPlate, Shards, useNow, Voice } from '@/ui/components';
import { buzz } from '@/ui/feedback';
import { Glyph, Icon, Sign, PowerMark } from '@/ui/icons';
import { openSheet, sys, toast, tour } from '@/ui/overlays';
import * as feats from '@/core/feats';
import * as par from '@/core/par';
import { MedalHeld } from '@/ui/par';
import { FEATS_PER_GATE } from '@/data/feats';
import { markOf, oddsHeld, oddsOf, openBrief } from './Brief';

export { openBrief };

/** Ryn speaks here only when something is wrong. */
function coachLine(s = store.get()): string | null {
  const v = vitals.read(s);
  // Carried out of the last one and still feeling it: below half health, or tired.
  if (s.gates.last === 'defeated' && (v.fatigue > 50 || v.hp < v.hpMax / 2)) return GATES_LINE.carried;
  if (v.fatigue > 50) return GATES_LINE.tired;
  return null;
}

export function Gates() {
  const s = useSave();
  useNow();
  const day = dayKey();

  useEffect(() => {
    if (!story.seen(s, 'gates-visited')) store.update((x) => story.markOnce(x, 'gates-visited'));
  }, []);
  useEffect(() => warmBoard(), [day]);
  // The board marks the Gates today's Daily Quests name, so showing it issues them, if nothing has yet.
  useEffect(() => {
    if (contracts.contractsOpen(store.get()) && store.get().contracts.day !== day) store.update((x) => { contracts.issue(x, day); });
  }, [day, contracts.contractsOpen(s)]);

  const gates = board(s, day);
  const practice = gates.find(isPractice);
  const run = s.gates.raid;
  const open = run ? dungeonById(run.dungeonId) : null;
  const line = coachLine(s);
  // The Practice Gate is the whole screen until it is cleared; the day's Gates follow it.
  const deck = open ? [open] : practice ? [practice] : deckOf(s, gates, day);
  return (
    <div class="gatehome">
      <VitalsStrip />
      <GateDeck s={s} deck={deck} day={day} at={run && open ? run.at : null} />
      {!practice && <GradeRail s={s} gates={gates} day={day} />}
      <HunterRow s={s} />
      {line && <Voice>{line}</Voice>}
    </div>
  );
}

/**
 * The Gates a hunter can enter, the one to take next first: Ryn's job, a Gate the day's quests name, one never cleared,
 * strongest grade first; the rest by grade, down.
 */
function deckOf(s: Save, gates: Dungeon[], day: string): Dungeon[] {
  const named = contracts.named(s, day);
  const worth = (d: Dungeon) => {
    const mark = markOf(s, d, named.has(d.id), day);
    return (mark === 'Association' ? 60 : mark === 'Quest' ? 14 : mark === 'Chosen' ? 10 : 0) + (s.gates.cleared.includes(d.id) ? 0 : 12) + RANKS.indexOf(d.rank as Rank) * 10;
  };
  const by = gates.filter((d) => entryBlock(s, d) !== 'licence' && !s.gates.raid).sort((a, b) => worth(b) - worth(a));
  // The deck never opens on a Gate that carries the hunter out: those they can hardly clear go to its end.
  const at = by.findIndex((d) => leads(s, d, day));
  return at > 0 ? [...by.slice(at), ...by.slice(0, at)] : by;
}

/** Whether a Gate may stand first: a few of the System's runs, enough to tell a hopeless one, read once for a hunter as they stand. */
const LEAD = { runs: 8, rate: 0.25 };
const led = new Map<string, boolean>();
function leads(s: Save, d: Dungeon, day: string): boolean {
  const key = `${day}|${d.id}|${s.hunter.level}|${Math.round(gear.power(s))}|${s.shadows.squad.join()}`;
  const held = led.get(key);
  if (held !== undefined) return held;
  if (led.size > 60) led.clear();
  const ok = raid.project(s, d, LEAD.runs).rate >= LEAD.rate;
  led.set(key, ok);
  return ok;
}

/** The day's Gates as cards, swiped through: each its own place, what waits at its end, the System's odds, and the way in. */
function GateDeck({ s, deck, day, at }: { s: Save; deck: Dungeon[]; day: string; at: number | null }) {
  const [now, setNow] = useState(0);
  const rail = useRef<HTMLDivElement>(null);
  const seen = () => {
    const el = rail.current;
    if (!el || !el.firstElementChild) return;
    const w = (el.firstElementChild as HTMLElement).offsetWidth + 12;
    setNow(Math.max(0, Math.min(deck.length - 1, Math.round(el.scrollLeft / w))));
  };
  const named = contracts.named(s, day);
  if (!deck.length) return <div class="empty"><b>No open Gate</b><span>The next draw is at midnight.</span></div>;
  return (
    <section class="gdeck" aria-label="Gates open to you" data-tour="board">
      <div class={`gdeck__rail ${deck.length === 1 ? 'is-one' : ''}`} ref={rail} onScroll={seen}>
        {deck.map((d, i) => <GateCard key={d.id} s={s} d={d} near={Math.abs(i - now) < 2} mark={markOf(s, d, named.has(d.id), day)} at={at} />)}
      </div>
      {deck.length > 1 && <div class="gdeck__dots" aria-hidden="true">{deck.map((d, i) => <i key={d.id} class={i === now ? 'is-on' : ''} />)}</div>}
    </section>
  );
}

const MARK_TEXT: Record<string, string> = { Training: 'Practice', Association: "Ryn's job", Quest: 'Daily Quest', Chosen: 'Chosen' };

function GateCard({ s, d, near, mark, at }: { s: Save; d: Dungeon; near: boolean; mark?: string; at: number | null }) {
  const known = bossKnown(s, d);
  const boss = enemyById(d.boss);
  const fresh = !isPractice(d) && !s.gates.cleared.includes(d.id);
  const odds = useOdds(s, d, near && at === null);
  const run = s.gates.raid;
  const steps = at !== null && run ? raid.stepsOf(raid.mapOf(d, run)) : 0;
  // Its own air and light, for the fog and the dust that move in it.
  const air = biomeOf(d);
  return (
    <article class={`gcard ${near ? 'is-near' : ''}`} data-gate={d.id} style={`--rc: var(--rank-${d.rank}); --haze: ${air.haze}; --dust: rgb(${air.light})`} {...lean}>
      <button type="button" class="gcard__open" aria-label={`${d.name}, ${d.rank}-Rank: open its brief`} onClick={() => { sfx.tap(); openBrief(d); }}>
        {near && <><Scene d={d} horizon={0.74} /><span class="gcard__fog" aria-hidden="true"><i /><i /></span><Dust n={9} /></>}
        <span class={`gcard__boss ${known ? '' : 'is-unknown'}`} aria-hidden="true">{known ? <Portrait id={d.boss} tone="red" /> : <Unknown kind="boss" />}</span>
        <span class="gcard__top">
          <RankPlate rank={d.rank} size={38} />
          {mark ? <span class={`gmark is-${mark.toLowerCase()}`}>{MARK_TEXT[mark]}</span> : fresh ? <span class="gmark is-fresh">Never cleared</span> : null}
        </span>
        <span class="gcard__text">
          <b class="gcard__name">{d.name}</b>
          <small>{known ? boss?.name : 'Boss unknown'}</small>
        </span>
      </button>
      <div class="gcard__foot">
        {at !== null
          ? <span class="gcard__odds"><b class="num">{at}/{steps}</b><small>cleared so far</small></span>
          : <span class="gcard__odds" data-tone={odds?.tone ?? 'wait'}><b class="num">{odds ? `${odds.rate}%` : '...'}</b><small>{odds?.text ?? 'Assessing'}</small></span>}
        {at !== null
          ? <Btn kind="primary" sound="gate" onClick={() => arena.set(d.id)}>Go Back In</Btn>
          : <Btn kind="primary" sound="none" tour="enter" onClick={() => { if (entryBlock(s, d)) openBrief(d); else void enterGate(d, [], odds ? odds.rate / 100 : 1); }}>Enter</Btn>}
      </div>
    </article>
  );
}

/** The System's odds on a Gate, worked out once the screen is drawn and the card is near. */
function useOdds(s: Save, d: Dungeon, on: boolean) {
  const [, bump] = useState(0);
  const held = on ? oddsHeld(s, d) : null;
  useEffect(() => {
    if (!on || held) return;
    const t = setTimeout(() => { oddsOf(store.get(), d); bump((n) => n + 1); }, 90);
    return () => clearTimeout(t);
  });
  if (!held) return null;
  const v = raid.verdict(held.rate);
  return { rate: Math.round(held.rate * 100), text: v.text, tone: v.tone };
}

/** The day by grade, a tap on one opening the board on it, and the board whole at its head. */
function GradeRail({ s, gates, day }: { s: Save; gates: Dungeon[]; day: string }) {
  const named = contracts.named(s, day);
  return (
    <section class="grail" data-tour="bands" aria-label="Today's Gates">
      <button type="button" class="grail__head gradar__all" aria-label={`All Gates, ${gates.length} open`} onClick={() => { sfx.tap(); openBoard('all'); }}>
        <b>All Gates</b><span class="num">{gates.length}</span>
        <small class="num"><Glyph name="timer" />{hhmmss(msUntilMidnight())}</small><Glyph name="chevron" class="grail__go" />
      </button>
      <div class="grail__row">
        {RANKS.map((r) => {
          const here = gates.filter((d) => d.rank === r);
          const shut = here.length > 0 && here.every((d) => entryBlock(s, d) === 'licence');
          const marked = here.some((d) => markOf(s, d, named.has(d.id), day) && !isPractice(d));
          return (
            <button type="button" key={r} class={`gradar__gate leans ${here.length ? '' : 'is-none'} ${shut ? 'is-shut' : ''}`} style={`--rc: var(--rank-${r}); --n: ${RANKS.indexOf(r)}`} {...lean}
              aria-label={`${r}-Rank: ${here.length} open${shut ? ', beyond your licence' : ''}${marked ? ', one marked' : ''}`}
              onClick={() => { sfx.tap(); if (!here.length) toast(`No ${r}-Rank Gate opened today.`, 'warn'); else openBoard(r); }}>
              <b>{r}</b>{shut ? <Glyph name="lock" /> : <small class="num">{here.length}</small>}
              {marked && <i class="gradar__mark" />}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** From Ascension's grade, the hunter's Ascension, as one row. */
function HunterRow({ s }: { s: Save }) {
  const a = s.ascension;
  const unset = marks.unset(s);
  const told = story.seen(s, 'ascension-told');
  if (!ascension.ascensionOpen(s)) return null;
  return (
    // Gold only while something waits: a mark to set, or the card not yet opened.
    <button type="button" class={`ghcard is-ascension ${unset > 0 || !told ? 'is-call' : ''}`} onClick={() => { sfx.tap(); openAscension(); }}>
      <Glyph name="crown" />
      <span class="ghcard__text"><b>Ascension {a.level}</b><small>{a.level ? ascension.levelInfo(a.level).name : 'The board as it stands'}</small></span>
      <span class="ghcard__side">{unset > 0 ? `${unset} ${unset === 1 ? 'mark' : 'marks'}` : !told ? 'New' : `Highest ${a.unlocked}`}</span>
      <Glyph name="chevron" />
    </button>
  );
}

type Band = 'all' | 'marked' | Rank;
/** The board's filter, held while the app stays open. */
let boardBand: Band = 'all';

/**
 * GATES: every Gate standing open today. Its counts across the head, a rail to filter by grade or to
 * the marked ones, then each grade as a band: what a clear there pays, and a row to each of its Gates.
 */
function openBoard(band?: Band) {
  if (band) boardBand = band;
  openSheet({ title: 'Gates', system: { icon: null, kind: 'gates' }, render: () => <BoardSheet /> });
}

function BoardSheet() {
  const s = useSave();
  useNow();
  const day = dayKey();
  const gates = board(s, day);
  const named = contracts.named(s, day);
  const marks = new Map(gates.map((d) => [d.id, markOf(s, d, named.has(d.id), day)]));
  const marked = gates.filter((d) => marks.get(d.id)).length;
  const [band, setBand] = useState<Band>(boardBand === 'marked' && !marked ? 'all' : boardBand);
  const pick = (b: Band) => { sfx.tap(); boardBand = b; setBand(b); };
  const shown = gates.filter((d) => band === 'all' || (band === 'marked' ? !!marks.get(d.id) : d.rank === band));
  const grades = RANKS.filter((r) => shown.some((d) => d.rank === r));
  return (
    <div class="stack gboard">
      {/* The rail, as the reference games filter their stages: a portal to each grade in its colour, lit and underlined when picked. */}
      <div class="gbands" role="tablist" aria-label="Filter Gates">
        <button type="button" role="tab" aria-selected={band === 'all'} aria-label={`All, ${gates.length}`} class={`gband-tab is-all ${band === 'all' ? 'is-on' : ''}`} onClick={() => pick('all')}>
          <b>All</b><small class="num">{gates.length}</small>
        </button>
        {marked > 0 && (
          <button type="button" role="tab" aria-selected={band === 'marked'} aria-label={`Marked, ${marked}`} title="Marked" class={`gband-tab is-marked ${band === 'marked' ? 'is-on' : ''}`} onClick={() => pick('marked')}>
            <Glyph name="star" /><small class="num">{marked}</small>
          </button>
        )}
        {RANKS.map((r) => {
          const n = gates.filter((d) => d.rank === r).length;
          return (
            <button type="button" role="tab" key={r} aria-selected={band === r} aria-label={`${r}-Rank, ${n}`} data-rank={r} style={`--rc: var(--rank-${r})`} class={`gband-tab ${band === r ? 'is-on' : ''} ${n ? '' : 'is-empty'}`}
              onClick={() => { if (n) pick(r); else { sfx.tap(); toast(`No ${r}-Rank Gate opened today.`, 'warn'); } }}>
              <b style={`color: var(--rank-${r})`}>{r}</b><small class="num">{n}</small>
            </button>
          );
        })}
      </div>
      {grades.map((r, k) => <GradeBand key={r} s={s} r={r} gates={shown.filter((d) => d.rank === r)} marks={marks} k={k} />)}
    </div>
  );
}

/** A grade's band on the board: its portal and name, what a clear there pays at the level the hunter walks in at, and its Gates. */
function GradeBand({ s, r, gates, marks, k }: { s: Save; r: Rank; gates: Dungeon[]; marks: Map<string, string | undefined>; k: number }) {
  const lead = gates.find((d) => !isPractice(d)) ?? gates[0];
  const pay = ascension.payShare(ascension.entryLevel(s, lead, isPractice(lead)));
  const shut = gates.every((d) => entryBlock(s, d) === 'licence');
  return (
    <section class={`gband ${shut ? 'is-shut' : ''}`} style={`--rc: var(--rank-${r}); --k: ${k}`}>
      {/* A grade is a divider, not a box: its letter in its colour, what a clear pays, how many stand open, a rule in its colour. */}
      <header class="gband__head">
        <b class="gband__rank"><span class="gband__letter">{r}</span>-Rank</b>
        <small class="gband__pay"><Facts items={[<>XP <b class="num">{Math.round(GATE_XP[r] * pay)}</b></>, <Shards n={shop.gateShards(r, pay)} />]} /></small>
        <span class="gband__count">{shut ? <><Glyph name="lock" /> Licence</> : <><b class="num">{gates.length}</b> {gates.length === 1 ? 'Gate' : 'Gates'}</>}</span>
      </header>
      <ul class="glist">
        {gates.map((d, i) => <GateRow key={d.id} s={s} d={d} mark={marks.get(d.id)} i={i} />)}
      </ul>
    </section>
  );
}

/**
 * A Gate's row: its place in small, its name, its boss, and at the right the boss's power. One chip at most says why it
 * is worth a look today; its stars and its medal show once any is held. Everything else about it is its brief's.
 */
function GateRow({ s, d, mark, i }: { s: Save; d: Dungeon; mark: string | undefined; i: number }) {
  const locked = entryBlock(s, d) === 'licence';
  const known = bossKnown(s, d);
  const boss = enemyById(d.boss);
  const practice = isPractice(d);
  const cleared = s.gates.cleared.includes(d.id);
  const met = practice ? 0 : feats.featsOf(d).filter((id) => feats.metOn(s, d).includes(id)).length;
  const best = practice ? null : par.bestOn(s, d);
  const reds = redCleared(s, d);
  const tracked = practice ? [] : forge.trackedAt(s, d, ascension.entryLevel(s, d, false));
  const might = known && boss ? powerOf(boss.base) : null;
  return (
    <li style={`--i: ${Math.min(i, 8)}`}>
      <button type="button" class={`gaterow ${locked ? 'is-shut' : ''} ${practice ? 'is-practice' : ''} ${cleared ? 'is-cleared' : ''} ${d.id === 'DNG-HOLLOW' ? 'is-monarch' : ''}`} data-rank={d.rank}
        onClick={() => { sfx.tap(); if (locked) toast(`Your licence does not cover ${d.rank}-Rank yet.`, 'warn'); else openBrief(d); }}>
        <span class="gaterow__art">
          <Scene d={d} horizon={0.7} />
          {locked ? <Glyph name="lock" /> : known ? <Portrait id={d.boss} tone="red" /> : <Unknown kind="boss" />}
          {cleared && !practice && <span class="gaterow__done" aria-label="Cleared"><Glyph name="check" /></span>}
        </span>
        <span class="gaterow__body">
          <b class="gaterow__name">{d.name}</b>
          <small class="gaterow__boss">{locked ? `Licence: ${d.rank}-Rank` : known ? boss?.name : 'Boss unknown'}</small>
          {(mark || met > 0 || best || reds || tracked.length > 0) && (
            <span class="gaterow__tags">
              {mark && <span class={`gmark is-${mark.toLowerCase()}`}>{MARK_TEXT[mark]}</span>}
              {met > 0 && <span class="gaterow__stars" aria-label={`Feats met: ${met} of ${FEATS_PER_GATE}`}>{Array.from({ length: FEATS_PER_GATE }, (_, k) => <i key={k} class={k < met ? 'is-on' : ''} aria-hidden="true">★</i>)}</span>}
              {best && <MedalHeld best={best} />}
              {reds && <span class="gtag is-redmark" title="Cleared as a Red Gate" aria-label="Cleared as a Red Gate"><Icon name="red" /></span>}
              {tracked.length > 0 && <span class="gtag is-tracked" title={`Tracked: ${tracked.map((id) => forge.materialById(id)?.name).join(', ')}`} aria-label={`Tracked materials here: ${tracked.map((id) => forge.materialById(id)?.name).join(', ')}`}><Glyph name="forge" /></span>}
            </span>
          )}
        </span>
        {!locked && <span class={`gaterow__might ${might === null ? 'is-unknown' : ''}`} aria-label={might === null ? 'Boss power unknown' : `Boss power ${powerText(might)}`}><PowerMark /><b class="num">{might === null ? '?' : powerText(might)}</b></span>}
      </button>
    </li>
  );
}

/** Ascension: the level the next run is entered at, what it does, the road to the next, and the marks. Advancement, so gold. */
function openAscension() {
  openSheet({
    // The level is the window's dial, so the head names the window only.
    title: 'Ascension', system: { icon: <Sign name="crown" />, kind: 'gold' },
    action: { label: 'How Ascension Works', icon: 'help', onClick: () => void ascensionTour() },
    render: () => <AscensionSheet />,
  });
}

/** The Gates a proof asks for, as the Trial's quest words it: every one of a grade with fewer than the rule's number. */
const proofGates = (s: Save) => {
  const need = ascension.proofNeeds(s);
  return `${need < PROOF.gates ? `all ${need}` : `${need} different`} ${licensedRank(s)}-Rank Gates`;
};

/** The interface teaching Ascension on the sheet itself, a part at a time. Shown the first time the sheet opens, and from its help button. */
function ascensionTour() {
  const s = store.get();
  const gates = ascension.proving(s) ? proofGates(s) : `the ${ASCENSION_FROM}-Rank Gates`;
  return tour({
    who: 'app', title: 'Ascension',
    steps: [
      { at: 'asc-level', say: `Ascension is the climb after ${ASCENSION_FROM}-Rank: the same Gates, played harder, for more. Choose a level here, and every Gate you enter is played at it. Level 0 is the board as it stands.` },
      { at: 'asc-now', say: `Every level makes every foe stronger and adds a rule, on top of every rule below it. Every level pays ${Math.round(ASCENSION_PAY * 100)}% more than the one below.` },
      { at: 'asc-next', say: `To open the next level, clear ${gates} at your highest level. Then win the Trial: the Chosen, one after another, with no rest. The Trial is on the Quests screen too.` },
      { at: 'asc-marks', say: `Every level you open earns a mark, a bonus you set here for good. It also lets gear go ${OVERCHARGE.per === 1 ? 'one upgrade step' : `${OVERCHARGE.per} upgrade steps`} past perfect, and sends one of the Chosen into the Gates.` },
      { say: 'You can step back down at any time. Every rule is in the Guide, under Ascension.' },
    ],
  });
}

function AscensionSheet() {
  const s = useSave();
  const a = s.ascension;
  const choose = (L: number) => { if (L < 0 || L > a.unlocked || L === a.level) return; sfx.tap(); store.update((x) => ascension.choose(x, L)); };
  const foes = Math.round((ascension.ascensionTune(a.level) - 1) * 100);
  const pay = Math.round(ASCENSION_PAY * a.level * 100);
  useEffect(() => {
    if (store.update((x) => story.markOnce(x, 'ascension-told'))) setTimeout(() => void ascensionTour(), 450);
  }, []);
  // The rungs, from the next level down to the board as it stands; past the ruled levels the Beyond stands as one rung.
  const top = Math.min(a.unlocked, ASCENSION_RULED);
  const rungs = Array.from({ length: top + 1 }, (_, i) => top - i);
  return (
    <div class="stack ascension">
      {/* The dial, after Slay the Spire's Ascension select: the level large in gold, an arrow either side, its name, and what it does. */}
      <section class="ascdial" data-tour="asc-level" aria-label="Ascension level">
        <span class="ascdial__crown" aria-hidden="true"><Icon name="crown" /></span>
        <div class="ascdial__row">
          <button type="button" class="ascdial__arrow" aria-label="One level down" disabled={a.level === 0} onClick={() => choose(a.level - 1)}><Glyph name="back" /></button>
          <b class="ascdial__level num" aria-live="polite">{a.level}</b>
          <button type="button" class="ascdial__arrow" aria-label="One level up" disabled={a.level >= a.unlocked} onClick={() => choose(a.level + 1)}><Glyph name="chevron" /></button>
        </div>
        <b class="ascdial__name">{a.level ? ascension.levelInfo(a.level).name : 'The board as it stands'}</b>
        <span class="ascdial__fx">
          <span class={foes ? 'warn' : ''}>Foe strength {foes ? `+${foes}%` : 'as the board'}</span>
          <span class={pay ? 'grant' : ''}>Gate pay {pay ? `+${pay}%` : 'as the board'}</span>
        </span>
        <small class="ascdial__high">Highest opened <b class="num">{a.unlocked}</b>{a.unlocked > ASCENSION_RULED && <span class="ascdial__jumps"><button type="button" class="ascdial__jump" onClick={() => choose(0)}>0</button><button type="button" class="ascdial__jump" onClick={() => choose(a.unlocked)}>Highest</button></span>}</small>
      </section>

      {/* The marks have a window of their own; the way to it stands under the dial, gold while one waits to be set. */}
      <MarksCard />

      {/* The next level, the summit: its challenge card, as a boss challenge is set before it is faced. */}
      <NextLevel />

      {/* The climb as a tower, after Hades' heat gauge rising floor by floor: a floor to each level opened, the ground at its
          foot, every floor whose rule is in force lit from within, the one entered at bannered; a tap enters at a floor. */}
      <section class="asctower" data-tour="asc-now" aria-label="The climb">
        <span class="label">The climb</span>
        <ol class="asctower__floors" role="radiogroup" aria-label="Ascension level">
          {a.unlocked > ASCENSION_RULED && (
            <li class={`ascfloor is-beyond ${a.level > ASCENSION_RULED ? 'is-on is-here' : ''}`}>
              <span class="ascfloor__num num">{ASCENSION_RULED + 1}+</span>
              <span class="ascfloor__body"><b>[{BEYOND.name}]</b><small>Foe strength +{Math.round((BEYOND.growth - 1) * 100)}% each level{ascension.beyond(a.level) > 0 ? `, +${Math.round((BEYOND.growth ** ascension.beyond(a.level) - 1) * 100)}% here` : ''}</small></span>
              {a.level > ASCENSION_RULED && <span class="ascfloor__you">You</span>}
            </li>
          )}
          {rungs.map((L) => {
            const on = L > 0 && L <= a.level;
            const here = L === Math.min(a.level, ASCENSION_RULED) && a.level <= ASCENSION_RULED;
            const info = L ? ascension.levelInfo(L) : null;
            return (
              <li key={L}>
                <button type="button" role="radio" aria-checked={here} class={`ascfloor ${on ? 'is-on' : ''} ${here ? 'is-here' : ''} ${L === 0 ? 'is-ground' : ''}`}
                  aria-label={`${L ? `Ascension ${L}, ${info!.name}` : 'The board as it stands'}${here ? ', entering' : ''}`} onClick={() => choose(L)}>
                  <span class="ascfloor__num num">{L}</span>
                  <span class="ascfloor__body">
                    {info ? <><b>[{info.name}]</b><small>{info.rule}</small></> : <><b>The board as it stands</b><small>No rule, no added pay.</small></>}
                  </span>
                  {here && <span class="ascfloor__you">You</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

/** The marks, from Ascension: a seal to each in small, how many are set of all, and how many wait; a tap opens their window. */
function MarksCard() {
  const s = useSave();
  const waiting = marks.unset(s);
  const setAll = MARKS.reduce((k, m) => k + marks.setOn(s, m.id), 0);
  return (
    <button type="button" class={`ascmarks ${waiting ? 'is-call' : ''}`} data-tour="asc-marks" aria-label={`Marks: set ${setAll} of ${marks.MARKS_MOST}${waiting ? `, ${waiting} to set` : ''}`}
      onClick={() => { sfx.tap(); openMarks(); }}>
      <span class="ascmarks__seals" aria-hidden="true">{MARKS.map((m) => <MarkSeal key={m.id} m={m} n={marks.setOn(s, m.id)} />)}</span>
      <span class="ascmarks__text">
        <b>Marks</b>
        <small><Facts items={[<>Set <b class="num">{setAll}</b>/{marks.MARKS_MOST}</>, `Upgrade limit: Perfect +${ascension.overCap(s)}`]} /></small>
      </span>
      {waiting > 0 && <span class="marks__waiting">{waiting} to set</span>}
      <Glyph name="chevron" class="ascmarks__go" />
    </button>
  );
}

/** MARKS: a seal to each mark, set from here. Advancement, so gold. */
function openMarks() {
  openSheet({ title: 'Marks', system: { icon: null, kind: 'gold' }, render: () => <MarkList /> });
}

/**
 * The next level as the summit's challenge card, after the boss challenges of the reference games: its level locked in a
 * dashed diamond, its name and rule, then the road as a track of two seals, the Gates proved at the highest level and
 * the Trial, each lit when done, and Face The Trial once it stands open.
 */
function NextLevel() {
  const s = useSave();
  const a = s.ascension;
  const next = a.unlocked + 1;
  const need = ascension.proofNeeds(s);
  const got = Math.min(need, a.proof.gates.length);
  const proved = ascension.trialProved(s);
  const ready = ascension.trialReady(s);
  const trial = ascension.nextTrial(s);
  const info = ascension.levelInfo(next);
  return (
    <section class={`ascsummit ${ready ? 'is-ready' : ''}`} data-tour="asc-next" aria-label={`To open Ascension ${next}`}>
      <header class="ascsummit__head">
        <span class="ascsummit__gem num"><i>{next}</i><Glyph name="lock" /></span>
        <span class="ascsummit__title">
          <span class="label">To open Ascension {next}</span>
          <b>{next <= ASCENSION_RULED ? `[${info.name}]` : `[${BEYOND.name}]`}</b>
          <small>{next <= ASCENSION_RULED ? info.rule : `Foe strength +${Math.round((BEYOND.growth - 1) * 100)}%`}</small>
        </span>
      </header>
      <ol class="ascroad">
        <li class={proved ? 'is-done' : 'is-now'}>
          <span class="ascroad__seal">{proved ? <Glyph name="check" /> : <Glyph name="gates" />}</span>
          <span class="ascroad__text">
            <b>Clear {proofGates(s)} at Ascension {a.unlocked}.</b>
            <span class="ascnext__pips" aria-hidden="true">{Array.from({ length: need }, (_, i) => <i key={i} class={i < got ? 'is-on' : ''} />)}</span>
          </span>
          <span class="num ascroad__count">{got}/{need}</span>
        </li>
        <li class={ready ? 'is-now' : proved ? 'is-wait' : 'is-later'}>
          <span class="ascroad__seal"><Icon name="crown" /></span>
          <span class="ascroad__text">
            <b>Win the Trial: {trial.trial} of the Chosen in a row.</b>
            <small>{!proved ? 'Opens when the Gates are cleared.' : ready ? 'Open. Once a day.' : 'Faced today. It opens again tomorrow.'}</small>
          </span>
          <span class="num ascroad__count">0/1</span>
        </li>
      </ol>
      {ready && <Btn kind="gold" block onClick={() => openBrief(trial)}>Face The Trial</Btn>}
    </section>
  );
}

/** Each mark's sigil: the Edge's crossed blades, the Bulwark's heart, the Ward's shield, the Legion's Shadows, the Long Stride's steps. */
const MARK_GLYPH: Record<string, string> = { edge: 'power', bulwark: 'heart', ward: 'shield', legion: 'shadows', stride: 'steps' };

/** A mark's seal: its sigil in a diamond of gold, brighter for every set, its sets as four diamonds under it, the one just set lit. */
function MarkSeal({ m, n, lit }: { m: Mark; n: number; lit?: number }) {
  return (
    <span class={`markseal ${n ? 'is-set' : ''} ${n >= MARK_MAX ? 'is-full' : ''}`} style={`--sets: ${n / MARK_MAX}`} aria-hidden="true">
      <span class="markseal__gem"><Icon name={MARK_GLYPH[m.id] ?? 'crown'} /></span>
      <span class="markseal__pips">{Array.from({ length: MARK_MAX }, (_, i) => <i key={i} class={`${i < n ? 'is-on' : ''} ${lit === i ? 'is-new' : ''}`} />)}</span>
    </span>
  );
}

/**
 * The marks, after Hades' Mirror of Night and Darkest Dungeon II's Altar of Hope: a seal to each in a grid of two, its
 * sigil in gold, its sets as diamonds, what it gives now and what the next set adds. A seal that can take a set glows
 * and is tapped to set it; one at its most burns brightest. How many are set of all, and how many wait, at its head.
 */
function MarkList() {
  const s = useSave();
  const waiting = marks.unset(s);
  const setAll = MARKS.reduce((k, m) => k + marks.setOn(s, m.id), 0);
  // The System's offer, as a purchase is: the mark, what it adds, where it stands, and that it is for good;
  // the seal before and after under its lines.
  const set = async (m: Mark) => {
    sfx.tap();
    const n = marks.setOn(store.get(), m.id);
    const ok = await sys({
      ...system.offer([
        'Would you like to set this mark?',
        system.tag(m.name),
        system.gain(marks.markText(m)),
        `Set: ${system.change(`${n}/${MARK_MAX}`, `${n + 1}/${MARK_MAX}`)}`,
        `Marks to set: ${marks.unset(store.get())}`,
        system.red('A mark cannot be moved once set.'),
      ], 'gold', 'Set', 'Cancel'),
      body: () => <div class="markstamp"><MarkSeal m={m} n={n} /><Glyph name="chevron" class="markstamp__to" /><MarkSeal m={m} n={n + 1} lit={n} /></div>,
    });
    if (ok !== true || !store.update((x) => marks.setMark(x, m.id))) return;
    sfx.success();
    buzz([14, 30, 22]);
    await sys({
      ...system.notify([`${system.tag(m.name)} has been set.`, system.gain(marks.markText(m, n + 1))], 'gold'), typed: false,
      body: () => <div class="markstamp is-set"><MarkSeal m={m} n={n + 1} lit={n} /></div>,
    });
  };
  return (
    <section class="marks" aria-label="Marks">
      <header class="marks__head">
        <span class="label">Each set for good</span>
        {waiting > 0 && <span class="marks__waiting">{waiting} to set</span>}
        <small class="marks__count">Set <b class="num">{setAll}</b>/{marks.MARKS_MOST}</small>
      </header>
      <ul class="markgrid">
        {MARKS.map((m) => {
          const n = marks.setOn(s, m.id);
          const ready = waiting > 0 && marks.canSet(s, m.id);
          const body = (
            <>
              <MarkSeal m={m} n={n} />
              <b class="markcard__name">{m.name}</b>
              <small class="markcard__now">{n ? marks.markText(m, n) : `Each: ${marks.markText(m)}`}</small>
              {n > 0 && n < MARK_MAX && <small class="markcard__next">Next: {marks.markText(m, n + 1)}</small>}
              {ready && <span class="markcard__cta">Set</span>}
            </>
          );
          const cls = `markcard ${n ? 'is-set' : ''} ${n >= MARK_MAX ? 'is-full' : ''} ${ready ? 'is-ready' : ''}`;
          return (
            <li key={m.id}>
              {ready
                ? <button type="button" class={cls} aria-label={`${m.name}, set ${n} of ${MARK_MAX}: set it`} onClick={() => void set(m)}>{body}</button>
                : <div class={cls} aria-label={`${m.name}, set ${n} of ${MARK_MAX}`}>{body}</div>}
            </li>
          );
        })}
      </ul>
      <small class="ascension__proof">Upgrade limit: Perfect +{ascension.overCap(s)}</small>
    </section>
  );
}
