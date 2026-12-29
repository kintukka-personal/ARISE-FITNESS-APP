/**
 * Quests: everything the System has set the hunter, on one page. What waits to be claimed stands first, then Ryn's job
 * and the day's three, then a row to each longer quest under the time it keeps. A row says where its quest stands; what
 * it asks and pays is in its window, a tap away. Nothing here pays: each quest is settled where it always was (Daily
 * Quests in `raid.finish`, a rank in `grantXP`, the Spire's week in `spire.settle`, a Trial and the Chosen in `raid.finish`).
 */
import { claimRank, playBeats } from '@/app/flow';
import * as association from '@/core/association';
import { AssocCard, firstJob } from '@/ui/assoc';
import type { ComponentChildren, FunctionComponent } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { sfx } from '@/audio/audio';
import * as ascension from '@/core/ascension';
import * as contracts from '@/core/contracts';
import { board, dungeonById, entryBlock } from '@/core/gates';
import { RARITY } from '@/core/gear';
import { overCap } from '@/core/ascension';
import { licensedRank } from '@/core/licence';
import { MARKS_MOST } from '@/core/marks';
import { earned, grantText, MISSIONS, TIER_NAMES, type Mission, type MissionTier } from '@/core/missions';
import { reclassification, type Reclass } from '@/core/quests';
import { RankClimb } from '@/ui/climb';
import * as shop from '@/core/shop';
import * as spire from '@/core/spire';
import * as rift from '@/core/rift';
import * as sealing from '@/core/seals';
import { RIFT_EMBER, RIFT_NAME } from '@/data/rift';
import { EMBER } from '@/data/forge';
import { MatArt } from '@/ui/forge';
import { ModRows } from '@/ui/seals';
import { OUTCOME, RatingMark, RiftHistory, RiftTear, riftDate } from '@/ui/rift';
import { trialRounds } from '@/core/trial';
import type { Rank, Save } from '@/core/types';
import { STATS } from '@/core/types';
import { dayKey, group, hhmmss, msUntilMidnight, msUntilWeek } from '@/core/util';
import * as walkers from '@/core/walkers';
import { OVERCHARGE, PROOF, WALKERS } from '@/data/ascension';
import { SPIRE_NAME } from '@/data/spire';
import * as store from '@/store';
import { useSave } from '@/store';
import { Btn, Facts, useNow } from '@/ui/components';
import { ContractsWindow, QuestGoal, QuestWindow, Ring } from '@/ui/contracts';
import { Field, SysFrame, type FrameKind } from '@/ui/frame';
import { Glyph, Icon, Sigil } from '@/ui/icons';
import { HoldButton, openSheet, toast } from '@/ui/overlays';
import { openBrief } from './Gates';

/** Open a quest's QUEST INFO window, in the System's frame, or gold for advancement. */
const openQuest = (Body: FunctionComponent<{ close: () => void }>, kind: FrameKind = 'system', title = 'Quest Info') =>
  openSheet({ title, system: { kind }, render: (close) => <Body close={close} /> });

/** The next rank's window, headed RECLASSIFICATION, in advancement's gold: from its card here, or from Status while it waits. */
export const openReclassification = () => openQuest(RankBody, 'gold', 'Reclassification');

/** The Pale Spire's storeys on its row, lit from the ground to the week's best. */
const STOREYS = 6;

export function Quests() {
  const s = useSave();
  useNow();
  const day = dayKey();
  // Showing today's Daily Quests issues them, if nothing has yet, and clears the badge on the tab. The first
  // visit is also when the System announces them (the `contracts_issued` beat).
  useEffect(() => {
    const now = store.get();
    if (contracts.contractsOpen(now) && !(now.contracts.day === day && now.contracts.seen)) store.update((x) => contracts.show(x, day));
    // Ryn's Association work is handed over the first time the screen shows it, and kept from then.
    if (association.open(now) && !association.current(now)) store.update((x) => association.issue(x));
    void playBeats().then(firstJob);
  }, [day]);
  const daily = contracts.contractsOpen(s);
  const rank = reclassification(s);
  const riftOn = rift.riftOpen(s), spireOn = spire.spireOpen(s), trialOn = ascension.ascensionOpen(s);
  const chosenOn = !!walkers.walking(s, day);
  const week = msUntilWeek();
  return (
    <div class="stack qlog">
      {/* What waits on the hunter stands first; then today, then the week, then the long roads. */}
      {rank?.ready && <SysFrame class="qsec qsec--ascend" kind="gold" label="Advancement"><RankCall q={rank} /></SysFrame>}
      <AssocCard />
      {daily && <DailySection s={s} day={day} />}
      {(riftOn || chosenOn) && <QGroup label="Today" meta={hhmmss(msUntilMidnight())}>{riftOn && <RiftRow s={s} day={day} />}{chosenOn && <ChosenRow s={s} day={day} />}</QGroup>}
      {spireOn && <QGroup label="This week" meta={`${Math.floor(week / 864e5) ? `${Math.floor(week / 864e5)}d ` : ''}${hhmmss(week % 864e5)}`}><SpireRow s={s} day={day} /></QGroup>}
      <QGroup label="Long roads">
        {rank && !rank.ready && <RankRow s={s} />}
        {trialOn && <TrialRow s={s} day={day} />}
        <SecretRow s={s} />
      </QGroup>
    </div>
  );
}

/** A run of quests under one word, and the time it has left. */
function QGroup({ label, meta, children }: { label: string; meta?: string; children: ComponentChildren }) {
  return (
    <section class="qgroup" aria-label={label}>
      <header class="qgroup__head"><b>{label}</b>{meta && <small><Glyph name="timer" /><span class="num">{meta}</span></small>}</header>
      {children}
    </section>
  );
}

/** A quest's row: its picture, its name, where it stands in one line and a bar. What it asks and pays is in its window, a tap away. */
function QuestRow({ id, art, name, sub, p, count, call, done, tone = 'system', onOpen }: {
  id: 'rift' | 'rank' | 'spire' | 'trial' | 'chosen' | 'secret'; art: ComponentChildren; name: string; sub: ComponentChildren; p: number | null; count: ComponentChildren;
  call?: boolean; done?: boolean; tone?: 'system' | 'gates' | 'gold'; onOpen: () => void;
}) {
  return (
    <button type="button" id={`quest-${id}`} class={`qrow qrow--${id} is-${tone} ${call ? 'is-call' : ''} ${done ? 'is-done' : ''}`} onClick={() => { sfx.tap(); onOpen(); }}>
      <span class="qrow__art" aria-hidden="true">{art}</span>
      <span class="qrow__body">
        <span class="qrow__top"><b>{name}</b><span class="qrow__count num">{count}</span></span>
        <small class="qrow__sub">{sub}</small>
        {p !== null && <i class="qbar" aria-hidden="true"><i style={`width: ${Math.round(Math.max(0, Math.min(1, p)) * 100)}%`} /></i>}
      </span>
      <Glyph name="chevron" class="qrow__go" />
    </button>
  );
}

// ------------------------------------------------------------------ the Daily Quests

/**
 * The day's Daily Quests, the log's hero, after Honkai: Star Rail's Daily Training and Solo Leveling:
 * Arise's missions: the count large with the time left beside it; a track with a diamond to each quest
 * and the completion bonus as a star at its end, lit as they are done; what each quest and the bonus
 * pay, once; then a line to each quest with its ring, its bar and its count. Once all are done the
 * block folds to its head and the lit track, `Complete` where the time stood. The whole block opens
 * their window.
 */
function DailySection({ s, day }: { s: Save; day: string }) {
  const c = contracts.today(s, day);
  const n = c.list.length;
  const done = c.list.filter((k) => k.done).length;
  const all = done === n;
  // The track runs from the first diamond to the star: it reaches each diamond as that many are done, and the star with the last.
  const fill = all ? 1 : done ? (done - 1) / n : 0;
  return (
    <SysFrame class={`qsec qsec--daily ${all ? 'is-done' : ''}`} label="Daily Quests">
      <button type="button" id="quest-daily" class={`qdaily ${all ? 'is-done' : ''}`} onClick={() => { sfx.tap(); openQuest(DailyBody); }}>
        <span class="qdaily__head">
          <span class="qdaily__big">
            <b class="num">{done}<small>/{n}</small></b>
            <span class="label">Daily Quests</span>
          </span>
          {all
            ? <span class="qdaily__complete" aria-label={`Complete: ${done} of ${n}`}>Complete</span>
            : <span class="qdaily__clock"><Glyph name="timer" /><b class="num">{hhmmss(msUntilMidnight())}</b></span>}
          <Glyph name="chevron" class="qrow__go" />
        </span>
        <span class={`qtrack ${all ? 'is-all' : ''}`} style={`--fill: ${fill}`} aria-hidden="true">
          <i class="qtrack__rail"><i /></i>
          {c.list.map((_, i) => <i key={i} class={`qtrack__node ${i < done ? 'is-on' : ''}`} style={`--i: ${i}`}><b class="num">{i + 1}</b></i>)}
          <span class={`qtrack__star ${all ? 'is-on' : ''}`}><Glyph name="star" /></span>
        </span>
        {!all && c.list.map((k, i) => (
          <span key={k.kind} class={`qdaily__one ${k.done ? 'is-done' : ''}`} style={`--i: ${i}`}>
            <Ring p={Math.min(1, k.got / Math.max(1, k.need))} done={k.done} />
            <span class="qdaily__body">
              <b>{contracts.contractText(k, c.grade)}</b>
              {k.need > 1 && !k.done && <i class="qbar" aria-hidden="true"><i style={`width: ${Math.round(Math.min(1, k.got / Math.max(1, k.need)) * 100)}%`} /></i>}
            </span>
            <span class="qdaily__n num">{Math.min(k.got, k.need)}/{k.need}</span>
          </span>
        ))}
      </button>
    </SysFrame>
  );
}

function DailyBody() {
  const s = useSave();
  useNow();
  if (!contracts.contractsOpen(s)) return null;
  return (
    <ContractsWindow c={contracts.today(s)} bare>
      <small class="questinfo__when">New Daily Quests in: <b class="num countdown">{hhmmss(msUntilMidnight())}</b></small>
      <p class="questinfo__note"><Facts items={[`Daily Quests completed: ${s.stats.contracts}`, `Full days: ${s.stats.contractDays}`]} /></p>
    </ContractsWindow>
  );
}

// ------------------------------------------------------------------ the next rank

/** What a rank brings, as plain gains for its card. */
function rankPay(q: Reclass): ComponentChildren[] {
  const pay: ComponentChildren[] = [<>Ability Points <b class="grant num">+{q.points}</b></>, <>Skill Points <b class="grant num">+{q.skills.points}</b></>];
  if (q.cls && !q.cls.was) pay.push(<span class="grant">Class</span>);
  if (q.slots) pay.push(<>Shadow slots <b class="grant num">+{q.slots[1] - q.slots[0]}</b></>);
  pay.push(<>{RARITY[q.blueprints.rank].name} blueprints <b class="grant num">+{q.blueprints.n}</b></>);
  if (q.ascension) pay.push(<span class="grant">Ascension</span>);
  return pay;
}

/** The next rank: the rank held and the one above it, the level it asks, and what claiming it brings. A choice of rank is advancement, so its window is gold. */
function RankRow({ s }: { s: Save }) {
  const q = reclassification(s)!;
  return (
    <QuestRow id="rank" name={`Reclassification: ${q.to.name}`} count={`${s.hunter.level}/${q.to.min}`}
      art={(
        <span class="qrank" style={`--p: ${q.share}`}>
          <Sigil rank={q.to.key} size={28} />
          <i class="qrank__path"><i /></i>
          <Sigil rank={q.from.key} size={20} />
        </span>
      )}
      sub={<Facts items={[`Reach Level ${q.to.min}`, <>XP needed: <b class="num">{group(q.left)}</b></>]} />}
      p={q.share} onOpen={openReclassification} />
  );
}

/** Motes rising off the rank above, each its own place, size and moment. */
const MOTES = Array.from({ length: 12 }, (_, k) => ({ x: 8 + ((k * 41) % 84), s: 2 + (k % 3), d: ((k * 0.61) % 3.4).toFixed(2), t: (2.6 + (k % 4) * 0.35).toFixed(2) }));

/**
 * A rank waiting to be claimed: the Advancement card turned over to it, gold, its frame breathing light, the loudest
 * thing on the log. The rank held, dim, and a run of chevrons pulling toward the rank above, large in its own light,
 * rays turning behind it, rings going out from it and motes rising off it; `Requirements met` over its bracketed name;
 * what it brings as plain gains; and **Reclassify** in gold, breathing, a light crossing it. The card opens the window,
 * where the hold is.
 */
function RankCall({ q }: { q: Reclass }) {
  return (
    <button type="button" id="quest-rank" class="qascend qrow--rank is-call" onClick={() => { sfx.tap(); openReclassification(); }}
      aria-label={`Reclassification: ${q.to.name}. Requirements met. Open it.`}>
      <span class="qascend__stage" aria-hidden="true">
        <span class="qascend__from"><Sigil rank={q.from.key} size={36} /></span>
        <span class="qascend__pull">{[0, 1, 2].map((k) => <i key={k} style={`--k: ${k}`} />)}</span>
        <span class="qascend__to">
          <i class="qascend__rays" />
          <i class="qascend__halo" />
          <i class="qascend__ring" /><i class="qascend__ring is-2" />
          {MOTES.map((m, k) => <i key={k} class="qascend__mote" style={`--x: ${m.x}%; --s: ${m.s}px; --d: ${m.d}s; --t: ${m.t}s`} />)}
          <Sigil rank={q.to.key} size={88} />
        </span>
      </span>
      <span class="qascend__met">Requirements met</span>
      <b class="qascend__name">[Reclassification: {q.to.name}]</b>
      <span class="qascend__pay">{rankPay(q).map((x, i) => <span key={i} class="qpay">{x}</span>)}</span>
      <span class="qascend__cta">Reclassify<Glyph name="chevron" /></span>
    </button>
  );
}

/**
 * The Reclassification window, headed RECLASSIFICATION, in advancement's gold. Its name; the rank held and the rank
 * above as a stage, the one above lit and alight once the level reaches it; GOAL as the climb itself, a notch to each
 * level from where the rank held starts to the level asked, lit as far as the hunter stands, the hunter's level
 * pinned on it, then the XP still needed or `Requirements met.`; REWARDS set out by kind: the points and blueprints as
 * figures side by side, then what changes (the class, the slots) as was and becomes, then what it opens, each under
 * `Access granted`; and once the level is reached, the hold that claims it. The rank-up lifts the held rank's plate
 * off this window (`claimRank`).
 */
function RankBody() {
  const s = useSave();
  const plate = useRef<HTMLSpanElement>(null);
  const q = reclassification(s);
  if (!q) return null;
  const lv = s.hunter.level;
  const access: ComponentChildren[] = [];
  if (q.cls && !q.cls.was) access.push('Class');
  if (q.skills.tier) access.push(`${q.skills.tier}-Rank Skills`);
  if (q.throne) access.push('The Hollow Throne');
  if (q.ascension) access.push('Ascension');
  const changes: { k: string; was: ComponentChildren; is: ComponentChildren; plus?: ComponentChildren }[] = [];
  if (q.cls?.was) changes.push({ k: 'Class', was: q.cls.was, is: <strong>[Class: {q.cls.is}]</strong>, plus: <>{q.cls.lead} <b class="num grant">+{q.cls.bonus}</b></> });
  if (q.skills.slots) changes.push({ k: 'Skill slots', was: <span class="num">{q.skills.slots[0]}</span>, is: <b class="num grant">{q.skills.slots[1]}</b> });
  if (q.slots) changes.push({ k: 'Shadow slots', was: <span class="num">{q.slots[0]}</span>, is: <b class="num grant">{q.slots[1]}</b> });
  return (
    <div class={`questinfo questinfo--bare quest-rank rcl ${q.ready ? 'is-ready' : ''}`} aria-label={`Reclassification: ${q.to.name}`}>
      <p class="questinfo__name"><strong>[Reclassification: {q.to.name}]</strong></p>
      <div class="rclstage" aria-label={`${q.from.name} to ${q.to.name}`}>
        <span class="rclstage__rank is-from">
          <span class="rclstage__plate" ref={plate}><Sigil rank={q.from.key} size={56} /></span>
          <small>{q.from.name}</small>
        </span>
        <span class="rclstage__pull" style={`--p: ${q.share}`} aria-hidden="true"><i class="rclstage__bar"><i /></i>{[0, 1, 2].map((k) => <b key={k} style={`--k: ${k}`} />)}</span>
        <span class="rclstage__rank is-to">
          <span class="rclstage__plate">
            {q.ready && <><i class="rclstage__rays" aria-hidden="true" /><i class="rclstage__halo" aria-hidden="true" /></>}
            <Sigil rank={q.to.key} size={84} />
          </span>
          <small>{q.to.name}</small>
        </span>
      </div>

      <section class="rclsec" aria-label="Goal">
        <span class="label questinfo__head">Goal</span>
        <div class="rclgoal">
          <p class="rclgoal__line"><b>Reach Level {q.to.min}.</b><span class="num">{Math.min(lv, q.to.min)}/{q.to.min}</span></p>
          <RankClimb q={q} level={lv} xp={s.hunter.xp} />
          {q.ready
            ? <p class="rclgoal__met"><Glyph name="check" />Requirements met.</p>
            : <small class="rclgoal__hint">XP needed: <b class="num">{group(q.left)}</b></small>}
        </div>
      </section>

      <section class="rclsec" aria-label="Rewards">
        <span class="label questinfo__head">Rewards</span>
        <ul class="rclgains">
          <li><Glyph name="plus" /><b class="num">+{q.points}</b><small>Ability Points</small></li>
          <li><Icon name="star" /><b class="num">+{q.skills.points}</b><small>Skill Points</small></li>
          <li data-rarity={q.blueprints.rank}><Icon name="blueprint" /><b class="num">+{q.blueprints.n}</b><small>{RARITY[q.blueprints.rank].name} blueprints</small></li>
        </ul>
        {changes.length > 0 && (
          <dl class="rclchanges">
            {changes.map((c) => (
              <div key={c.k}>
                <dt>{c.k}</dt>
                <dd><span class="rclchanges__was">{c.was}</span><Glyph name="chevron" /><span class="rclchanges__is">{c.is}</span>{c.plus && <span class="rclchanges__plus">{c.plus}</span>}</dd>
              </div>
            ))}
          </dl>
        )}
        {access.length > 0 && (
          <div class="rclaccess">
            <span class="rclaccess__head">Access granted</span>
            <ul>{access.map((a, i) => <li key={i}><Glyph name="unlock" />{a}</li>)}</ul>
          </div>
        )}
      </section>

      {q.ready && (
        <div class="rankclaim" key={q.to.key}>
          <HoldButton hold={{ label: 'Hold To Reclassify', ms: 2400, ticks: 6, holding: 'Reclassifying…', done: 'Reclassified', after: 260 }}
            onFire={() => void claimRank(plate.current?.querySelector('svg') ?? plate.current)} />
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ the Daily Rift

/** The day's Rift on the log: the Gate it takes the shape of, its grade, and the day's attempt or how it ended. */
function RiftRow({ s, day }: { s: Save; day: string }) {
  const d = rift.riftFor(s, day);
  const a = rift.attempt(s, day);
  const done = !!a && a.outcome !== 'open';
  return (
    <QuestRow id="rift" name={RIFT_NAME} tone="gates" done={done} p={null}
      art={done && a!.rating ? <RatingMark rating={a!.rating} size={44} /> : <RiftTear size={46} />}
      count={done ? group(a!.score) : a ? 'Underway' : '0/1'}
      sub={done ? OUTCOME[a!.outcome] : <Facts items={[dungeonById(d.shape ?? '')?.name, `${d.rank}-Rank`]} />}
      onOpen={() => openQuest(RiftBody, 'gates')} />
  );
}

/**
 * QUEST INFO for the day's Rift: its goal and pay; its modifiers, a row to each; today's score with its rating,
 * the best, and the average of the days played; the month as bars; and the way in.
 */
function RiftBody({ close }: { close: () => void }) {
  const s = useSave();
  useNow();
  if (!rift.riftOpen(s)) return null;
  const day = dayKey();
  const d = rift.riftFor(s, day);
  const a = rift.attempt(s, day);
  const shape = dungeonById(d.shape ?? '');
  const block = entryBlock(s, d);
  const best = rift.best(s);
  const played = rift.days(s).filter((x) => x.outcome !== 'open');
  const average = played.length ? Math.round(played.reduce((n, x) => n + x.score, 0) / played.length) : 0;
  const done = !!a && a.outcome !== 'open';
  return (
    <QuestWindow bare name={`${RIFT_NAME}: ${shape?.name ?? ''}`} kind="gates" class="quest-rift"
      lead={<span class="qriftinfo__lead"><RiftTear size={44} /><small><Facts items={[riftDate(day), `${d.rank}-Rank`, 'One attempt']} /></small></span>}
      goals={<QuestGoal id="rift" text="Clear the Rift." got={a?.outcome === 'cleared' ? 1 : 0} need={1} done={a?.outcome === 'cleared'} />}
      rewards={[<><MatArt id={EMBER.id} size={18} /> Ascendant Ember <b class="num grant">+{RIFT_EMBER[d.rank as Rank]}</b></>]}>
      <section class="qriftinfo">
        <span class="label">Modifiers</span>
        <ModRows mods={sealing.riftSeals(d)} />
      </section>
      <section class="qriftinfo qriftinfo--score">
        <span class="qriftinfo__fig">
          <small>Today</small>
          {done && a!.rating ? <RatingMark rating={a!.rating} size={34} /> : null}
          <b class="num">{done ? group(a!.score) : '-- --'}</b>
        </span>
        <span class="qriftinfo__fig"><small>Best</small><b class="num">{best ? group(best) : '-- --'}</b></span>
        <span class="qriftinfo__fig"><small>Average</small><b class="num">{played.length ? group(average) : '-- --'}</b></span>
      </section>
      {played.length > 0 && <RiftHistory s={s} day={day} n={30} />}
      <small class="questinfo__when">Closes in: <b class="num countdown">{hhmmss(msUntilMidnight())}</b></small>
      {block === 'spent'
        ? <Btn block disabled>You have played today's Rift. Another opens at midnight.</Btn>
        : <Btn kind="primary" block onClick={() => { close(); openBrief(d); }}>Brief: {RIFT_NAME}</Btn>}
    </QuestWindow>
  );
}

// ------------------------------------------------------------------ the Pale Spire's week

/** The Pale Spire's week: the floor that raises what it pays, the next floors, and that pay. Gates are orange. */
function SpireRow({ s, day }: { s: Save; day: string }) {
  const best = spire.weekBest(s, day);
  const goal = spire.tierGoal(s, day);
  const b = spire.blockOf(spire.nextSpire(s, day).floor ?? 1);
  // The Spire's storeys, lit from the ground to the week's best on the way to the floor that raises its tier.
  const lit = Math.round(Math.min(1, best / Math.max(1, goal)) * STOREYS);
  return (
    <QuestRow id="spire" tone="gates" name={SPIRE_NAME} count={`${best}/${goal}`}
      art={(
        <span class="qtower">
          <i class="qtower__tip" />
          {Array.from({ length: STOREYS }, (_, i) => <i key={i} style={`--s: ${i}`} class={STOREYS - i <= lit ? 'is-on' : ''} />)}
        </span>
      )}
      sub={<Facts items={[`Clear Floor ${goal}`, `Floors ${spire.firstFloor(b)}-${spire.lastFloor(b)} next`]} />}
      p={best / Math.max(1, goal)}
      onOpen={() => openQuest(SpireBody, 'gates')} />
  );
}

function SpireBody({ close }: { close: () => void }) {
  const s = useSave();
  useNow();
  if (!spire.spireOpen(s)) return null;
  const best = spire.weekBest(s);
  const goal = spire.tierGoal(s);
  const pay = spire.seasonTier(goal)!;
  const now = spire.seasonTier(best);
  const d = spire.nextSpire(s);
  const b = spire.blockOf(d.floor ?? 1);
  const from = spire.firstFloor(b), to = spire.lastFloor(b);
  const locked = entryBlock(s, d) === 'licence';
  const left = msUntilWeek();
  const days = Math.floor(left / 864e5);
  return (
    <QuestWindow bare name={`Weekly Quest: ${SPIRE_NAME}`} class="quest-spire"
      goals={<QuestGoal id="spire" text={`Clear Floor ${goal}.`} hint={`Floors ${from}-${to} next.`} got={best} need={goal} done={false} />}
      rewards={[
        <>Reward tier: {pay.tier}</>,
        <>Mana Shards <b class="num grant">+{group(pay.shards)}</b></>,
        <>{RARITY[pay.rank].name} gear <b class="num grant">+1</b></>,
      ]}>
      {now && <p class="questinfo__note"><Facts items={[`This week: Floor ${best}`, `Reward tier: ${now.tier}`]} /></p>}
      <small class="questinfo__when">New week in: <b class="num countdown">{days ? `${days}d ` : ''}{hhmmss(left % 864e5)}</b></small>
      <Btn kind="primary" block onClick={() => {
        if (locked) return toast(`Floors ${from}-${to} are ${d.rank}-Rank. Your licence does not cover ${d.rank}-Rank yet.`, 'warn');
        close();
        openBrief(d);
      }}>Brief: Floors {from}-{to}</Btn>
    </QuestWindow>
  );
}

// ------------------------------------------------------------------ the Trial

/** Proving the next Ascension level: the Gates, then the Trial; and what it opens. Advancement, so its window is gold. */
function TrialRow({ s, day }: { s: Save; day: string }) {
  const a = s.ascension;
  const need = ascension.proofNeeds(s);
  const got = Math.min(need, a.proof.gates.length);
  const proved = ascension.trialProved(s);
  const ready = ascension.trialReady(s, day);
  const rounds = trialRounds(a.unlocked);
  return (
    <QuestRow id="trial" name={`Trial: Ascension ${a.unlocked + 1}`} call={ready} count={ready ? 'Open' : `${got}/${need}`}
      art={<Glyph name="cert" />}
      sub={ready ? 'The Trial is open.' : proved ? 'Faced today.' : <>Gates proved: {got}/{need}, then {rounds} of the Chosen</>}
      p={got / Math.max(1, need)} tone="gold" onOpen={() => openQuest(TrialBody, 'gold')} />
  );
}

function TrialBody({ close }: { close: () => void }) {
  const s = useSave();
  if (!ascension.ascensionOpen(s)) return null;
  const a = s.ascension;
  const grade = licensedRank(s);
  const need = ascension.proofNeeds(s);
  const proved = ascension.trialProved(s);
  const ready = ascension.trialReady(s);
  const trial = ascension.nextTrial(s);
  const opens = a.unlocked + 1;
  const cap = overCap(s);
  const gates = `${need < PROOF.gates ? `all ${need}` : `${need} different`} ${grade}-Rank Gates`;
  const rewards: ComponentChildren[] = [<span class="grant">ACCESS GRANTED: ASCENSION {opens}</span>];
  if (a.unlocked < MARKS_MOST) rewards.push(<>Marks to set <b class="num grant">+1</b></>);
  rewards.push(<>Upgrade limit: {cap ? `Perfect +${cap}` : 'Perfect'} → Perfect +{cap + OVERCHARGE.per}</>);
  rewards.push(<><strong>[Chosen: {walkers.walkerOf(opens, grade).name}]</strong> enters the Gates</>);
  return (
    <QuestWindow bare name={`Trial: Ascension ${opens}`} class="quest-trial"
      goals={<>
        <QuestGoal id="proof" text={a.unlocked ? `Clear ${gates} at Ascension ${a.unlocked}.` : `Clear ${gates}.`}
          hint={a.unlocked ? `Only runs entered at Ascension ${a.unlocked} count.` : undefined}
          got={a.proof.gates.length} need={need} done={proved} />
        <QuestGoal id="trial" text={`Win ${trial.name}: ${trialRounds(a.unlocked)} of the Chosen in a row.`}
          hint={!proved ? 'Opens when the first goal is done.' : ready ? 'Once each day.' : 'Faced today. It opens again tomorrow.'}
          got={0} need={1} done={false} />
      </>}
      rewards={rewards}>
      {ready && <Btn kind="gold" block onClick={() => { close(); openBrief(trial); }}>Face {trial.name}</Btn>}
    </QuestWindow>
  );
}

// ------------------------------------------------------------------ the Chosen

/** One of the Chosen, holding a Gate today: where, and its masterwork. Advancement, so its window is gold. */
function ChosenRow({ s, day }: { s: Save; day: string }) {
  const w = walkers.walking(s, day)!;
  const gate = dungeonById(w.gateId)!;
  const open = board(s, day).some((x) => x.id === gate.id);
  return (
    <QuestRow id="chosen" name={`Chosen: ${w.name}`} count={open ? '0/1' : 'Closed'}
      art={<Icon name="crown" />}
      sub={open ? <>{gate.name}, from Ascension {w.level}</> : `${gate.name} is closed until tomorrow.`}
      p={null} tone="gold"
      onOpen={() => openQuest(ChosenBody, 'gold')} />
  );
}

function ChosenBody({ close }: { close: () => void }) {
  const s = useSave();
  const day = dayKey();
  const w = walkers.walking(s, day);
  const gate = w ? dungeonById(w.gateId) : undefined;
  if (!w || !gate) return null;
  const open = board(s, day).some((x) => x.id === gate.id);
  const felled = s.ascension.felled.includes(w.level);
  // A bounty is paid at the level the run walks in at: the one chosen now, or the lowest the Chosen shows itself at.
  const at = Math.max(s.ascension.level, w.level);
  return (
    <QuestWindow bare name={`Chosen: ${w.name}`} class="quest-chosen"
      goals={<QuestGoal id="chosen" text={<>Defeat <span class="warn">[{w.name}]</span> in {gate.name}.</>}
        hint={open ? `It appears at Ascension ${w.level} or higher.` : `${gate.name} is closed until tomorrow.`}
        got={0} need={1} done={false} count={open ? undefined : 'Closed'} />}
      rewards={[felled
        ? <>Mana Shards <b class="num grant">+{group(shop.gateShards(gate.rank, WALKERS.bounty * ascension.payShare(at)))}</b> at Ascension {at}</>
        : <>Masterwork: {RARITY[gate.rank as Rank].name} {walkers.slotOf(w.level)}, Perfect +{w.level}</>]}>
      <p class="questinfo__note">Chosen defeated: {s.ascension.felled.length}/{s.ascension.sent.length}</p>
      {open && <Btn kind="primary" block onClick={() => { close(); openBrief(gate); }}>Brief: {gate.name}</Btn>}
    </QuestWindow>
  );
}

// ------------------------------------------------------------------ the Secret Quests

/** The Secret Quests held, the latest first. */
const heldOf = (s: Save) => s.hunter.missions.map((id) => MISSIONS.find((m) => m.id === id)).filter((m): m is Mission => !!m).reverse();

/** The Secret Quests: how many are done of how many, the sealed, the latest done, and each tier's count. */
function SecretRow({ s }: { s: Save }) {
  const held = heldOf(s);
  const sealed = MISSIONS.length - held.length;
  const last = held[0];
  return (
    <QuestRow id="secret" name="Secret Quests" count={`${held.length}/${MISSIONS.length}`} done={!sealed}
      art={<Icon name="eye" />}
      sub={last ? <>Latest: {last.name}</> : 'None done yet.'}
      p={held.length / MISSIONS.length}
      onOpen={() => openQuest(SecretBody)} />
  );
}

/**
 * The Secret Quests as one QUEST INFO window: each one done is a goal ticked, with what it asked and
 * what it paid; the rest are a single `?`. What they have paid together is the reward.
 */
function SecretBody() {
  const s = useSave();
  const held = heldOf(s);
  const sealed = MISSIONS.length - held.length;
  const got = earned(s);
  const stats = STATS.filter((k) => got.stats[k]).map((k) => `${k} +${got.stats[k]}`).join(', ');
  const rewards: ComponentChildren[] = [];
  if (stats) rewards.push(<span class="grant">{stats}</span>);
  if (got.free) rewards.push(<>Ability Points <b class="num grant">+{got.free}</b></>);
  if (got.slot) rewards.push(<>Shadow slots <b class="num grant">+{got.slot}</b></>);
  if (!rewards.length) rewards.push('-- --');
  const tiers = Object.keys(TIER_NAMES) as MissionTier[];
  return (
    <QuestWindow bare name="Secret Quests" class="quest-secret" rewardsLead={held.length ? 'You got rewards.' : undefined}
      goals={<>
        {held.map((m) => (
          <QuestGoal key={m.id} id={m.id} got={1} need={1} done count={TIER_NAMES[m.tier]}
            text={<>{m.name}<small class="questinfo__did">Goal: {m.did}</small><small class="questinfo__did grant">{grantText(m)}</small></>} />
        ))}
        {sealed > 0 && <QuestGoal id="sealed" text="?" got={0} need={1} done={false} count={`Sealed: ${sealed}`} />}
      </>}
      rewards={rewards}>
      <div class="sysfields">
        {tiers.map((t) => <Field key={t} k={TIER_NAMES[t]} v={`${held.filter((m) => m.tier === t).length}/${MISSIONS.filter((m) => m.tier === t).length}`} />)}
      </div>
    </QuestWindow>
  );
}
