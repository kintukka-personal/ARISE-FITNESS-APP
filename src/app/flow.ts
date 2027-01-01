/**
 * The narration layer: what the System and Valcorde say after something
 * happens. Engines change the save; these functions only show it, one window
 * at a time, and after a Gate one window at most (`news`).
 */
import { music, sfx } from '@/audio/audio';
import { rankBeat, type Beat } from '@/data/narrative';
import { issue } from '@/core/contracts';
import { gearDef } from '@/core/gear';
import * as association from '@/core/association';
import { enemyById } from '@/core/gates';
import * as shadows from '@/core/shadows';
import * as spire from '@/core/spire';
import { grantText, sweep, type Mission } from '@/core/missions';
import { syncClass, type XpResult } from '@/core/progression';
import { claim as claimNext } from '@/core/quests';
import { points as skillPoints } from '@/core/skilltree';
import { SKILL_POINTS } from '@/data/tree';
import { reclassification } from '@/core/quests';
import * as story from '@/core/story';
import * as vitals from '@/core/vitals';
import * as store from '@/store';
import { fromEl, promotion, rankUp } from '@/ui/arrival';
import { closeAllSheets, sys, toast } from '@/ui/overlays';
import * as shop from '@/core/shop';
import { THROWABLES, throwReachText, type ThrowId } from '@/core/combat';
import { THROW_GLYPH } from '@/ui/icons';
import { SURVEY } from '@/data/association';
import * as system from '@/ui/system';
import { learnedBody } from '@/ui/learned';
import { bundleText } from '@/ui/forge';
import { openStatus } from '@/screens/Inventory';
import { arena, go, type Route } from './router';
import * as ascension from '@/core/ascension';
import { isTrial } from '@/core/trial';
import { isPractice } from '@/core/gates';
import * as raid from '@/core/raid';
import type { Dungeon, Save } from '@/core/types';
import type { SealId } from '@/data/seals';
import type { BagItem } from '@/ui/items';
import { buzz, flash } from '@/ui/feedback';
import { drinkFlow } from '@/screens/Inventory';

/** Secret Quests past the lowest tier, whose window is theirs where nothing else has one. */
const major = (m: Mission) => m.tier !== 'minor';

/** Secret Quests completed, in one window: each quest, its goal, what it paid. */
const questsDone = (ms: Mission[]) => system.notify(ms.flatMap((m) => [
  ...system.event('completed', system.tag(m.name, 'Secret Quest')),
  ...(ms.length === 1 ? [`Goal: ${m.did}`] : []),
  `Reward: ${system.gain(grantText(m))}`,
]), 'gold');
const questToast = (m: Mission) => `Secret Quest completed: ${m.name}. ${grantText(m)}`;

type ClassChange = NonNullable<ReturnType<typeof syncClass>>;
const classWindow = (change: ClassChange) => {
  const sp = skillPoints(store.get());
  return system.notify([
    change.was ? 'Class changed.' : 'Class assigned.',
    change.was ? system.change(change.was.name, system.tag(change.cls.name, 'Class')) : system.tag(change.cls.name, 'Class'),
    change.cls.desc,
    `${change.cls.lead} ${system.gain(system.signed(change.cls.bonus))}`,
    ...(sp ? [`Skill Points: ${sp}`] : []),
  ], 'gold');
};

/** Small news, told in passing: one after another, so none pushes another off before it is read. */
function passing(news: string[]) {
  news.forEach((n, i) => setTimeout(() => toast(n, 'xp'), i * 900));
}

/** Everything a payout may have earned that is not a level: the Secret Quests, the class, and any quest the class completes in turn. */
function sweepAll() {
  const quests = store.update(sweep);
  const cls = store.update(syncClass);
  if (cls) quests.push(...store.update(sweep));
  return { quests, cls };
}

/** Secret Quests and the class, after something done outside a Gate: the lesser quests in passing, the rest in one window. `quiet` tells every quest in passing: a rank claimed has the windows. */
export async function checkAwards(quiet = false) {
  const { quests, cls } = sweepAll();
  const big = quiet ? [] : quests.filter(major);
  passing(quests.filter((m) => !big.includes(m)).map(questToast));
  if (quests.length) sfx.rankUp();
  if (big.length) { flash('gold'); await sys(questsDone(big)); }
  if (cls) await sys(classWindow(cls));
}

// ------------------------------------------------------------------ the story

/** One beat in its speaker's window, marked heard as it opens. `more` stands under its lines: what else the same moment brought. */
async function tellBeat(b: Beat, more: string[] = []) {
  store.update((s) => story.markSeen(s, b.id));
  if (b.kind === 'gold') flash('gold');
  // A speaker not yet named goes by `???` until the beat that names them has played.
  const title = b.named && store.get().story.includes(b.named.id) ? b.named.name : b.title;
  // Nothing plays under another voice.
  const quiet = b.kind === 'danger' && !arena.get();
  if (quiet) music.hush(true);
  await sys({ title, kind: b.kind, lines: [...b.lines, ...more], center: b.center, actions: [{ label: 'Close', value: null }] });
  if (quiet) music.hush(false);
}

/** A beat, then whatever answers it, in the same sitting. */
async function tellStory(b: Beat) {
  for (let at: Beat | undefined = b; at;) {
    const id: string = at.id;
    await tellBeat(at);
    at = story.pending(store.get()).find((x) => x.follows === id);
  }
}

/** News too small for a window, told in passing. The Quests screen calls it on a visit: that is when the Daily Quests are announced. */
export async function playBeats() {
  const small = story.pending(store.get()).filter((b) => b.brief);
  if (!small.length) return;
  store.update((s) => small.forEach((b) => story.markSeen(s, b.id)));
  passing(small.map((b) => b.brief!));
}

/**
 * All the news there is, in one window at most: the rest is told in passing, or keeps for the next time.
 *
 * What takes the window, first to last: a moment that will not keep (`now`: the first time carried out, the
 * Throne); what the hunter now has, with the levels gained and a rank the level has reached; the story; a
 * level alone; a Secret Quest. A beat that waits is told after a later Gate, or when the app is next opened.
 * Resolves with where the window's button leads.
 */
async function news(xp: XpResult | null): Promise<Route | null> {
  // The Spire's week had the window: only what will not keep takes another.
  const busy = await weekClosed();
  const { quests, cls } = sweepAll();
  const s = store.get();
  const held = story.pending(s);
  const voices = held.filter((b) => !b.notice && !b.brief);
  const opened = held.filter((b) => b.notice && !b.brief).slice(0, 3);
  const levels = xp?.levels ?? 0;
  const ready = rankReady(s);
  const soon: string[] = [];
  let went: Route | null = null;
  const urgent = voices.find((b) => b.now);
  const voice = urgent ?? (busy || opened.length || ready ? undefined : voices[0]);
  if (levels) { sfx.levelUp(); flash('gold'); } else if (quests.length) sfx.rankUp();

  if (voice || busy) {
    if (levels) soon.push(`Level ${xp!.to}. Ability Points +${xp!.points}`);
    if (voice) await tellStory(voice);
  } else if (levels || opened.length || ready) {
    store.update((x) => { opened.forEach((b) => story.markSeen(x, b.id)); if (ready) story.markOnce(x, ready.key); });
    if (ready && !levels) { sfx.rankUp(); flash('gold'); }
    const up = levels ? system.levelUp(levels, xp!.to, xp!.points, levels * SKILL_POINTS.level) : null;
    const alone = !up && !ready && opened.length === 1 ? opened[0] : null;
    const kind = up || ready ? 'gold' : (opened[0].kind as system.SysKind);
    went = (await sys({
      ...(up ?? system.notify([], kind)),
      lines: [...(up?.lines ?? []), ...(alone ? alone.lines : opened.map((b) => b.notice!)), ...(ready ? ready.lines : [])],
    })) as Route | null;
  } else if (quests.some(major)) {
    flash('gold');
    await sys(questsDone(quests.filter(major)));
    quests.splice(0, quests.length, ...quests.filter((m) => !major(m)));
  }
  if (cls) soon.push(cls.was ? `Class changed: ${cls.cls.name}` : `Class assigned: ${cls.cls.name}`);
  soon.push(...quests.map(questToast));
  // Where a button led somewhere, it opens at once, and the rest is told over it.
  passing(soon);
  await playBeats();
  return went ?? null;
}

/** The rank the level has reached and has not been told of: what the System says of it, and the mark that it has. */
function rankReady(s: Save) {
  const q = reclassification(s);
  const key = q && `reclass-ready-${q.to.key}`;
  if (!q?.ready || !key || s.seen.includes(key)) return null;
  return { key, lines: ['You have met the requirements for', `${system.tag(`Reclassification: ${q.to.name}`)}.`] };
}

/** A rank the level has reached: told once, in gold, and left on the Quests screen for the hunter to claim. */
export async function reclassReady() {
  const r = rankReady(store.get());
  if (!r) return;
  store.update((x) => story.markOnce(x, r.key));
  sfx.rankUp();
  flash('gold');
  await sys(system.notify(r.lines, 'gold'));
}

/**
 * The hunter claims the rank their level has reached, from its Reclassification window. The plate
 * lifts off the window and the rank-up plays; the claim lands once the screen is covered, so nothing
 * is seen changing behind it. Then the System says what it brought, over what the breach left: the
 * rank's own window, the class it assigns, any Secret Quest, and the next rank if the level has
 * reached that too.
 */
export async function claimRank(plate: Element | null) {
  const q = reclassification(store.get());
  if (!q?.ready) return;
  const lifted = plate instanceof HTMLElement || plate instanceof SVGElement ? plate : null;
  const from = fromEl(plate);
  if (lifted) lifted.style.visibility = 'hidden';
  let claimed = false;
  // A new grade redraws a job of Ryn's left below it (`association.issue`).
  let paid: string[] = [];
  const claim = () => {
    if (claimed) return;
    const r = store.update(claimNext);
    claimed = !!r;
    paid = r?.blueprints ?? [];
    store.update((x) => association.issue(x));
  };
  const cut = rankUp({ from, was: q.from.key, now: q.to.key, onDark: claim });
  try {
    await cut.ready;
    claim();
    // The rank's window carries everything the claim brought: the rank, what it opened, its blueprints. Then the
    // class it assigns, and last whoever has something to say about it.
    const own = rankBeat(q.to.key);
    const told = own && !store.get().story.includes(own.id) ? own : null;
    const opened = q.to.key === 'N' ? [] : story.pending(store.get()).filter((b) => b.notice && !b.brief);
    store.update((x) => opened.forEach((b) => story.markSeen(x, b.id)));
    const more = [
      ...opened.map((b) => b.notice!),
      ...(paid.length ? system.event('acquired', paid.map((id) => system.blueprintLink(id, system.tag(`Blueprint: ${gearDef(id)?.name ?? id}`, 'Item'))).join('<br />')) : []),
    ];
    if (told && q.to.key === 'N') {
      // The last rank has its window to itself; what it leaves is told in passing.
      passing(paid.map((id) => `Blueprint acquired: ${gearDef(id)?.name ?? id}`));
      await tellBeat(told);
    } else if (told) await tellBeat(told, more);
    else if (more.length) await sys(system.notify(more, 'gold'));
    await checkAwards(true);
    const answer = told && story.pending(store.get()).find((b) => b.follows === told.id);
    if (answer) await tellStory(answer);
    await reclassReady();
    await cut.leave();
  } finally {
    cut.stop();
    if (lifted) lifted.style.visibility = '';
    // Past the last rank there is no Reclassification left to show.
    if (!reclassification(store.get())) closeAllSheets();
  }
}

/**
 * A Shadow promoted from its card, as a rank is claimed: the hold has fired, the badge lifts off the
 * card into the promotion, the promotion is made while the screen is dark, and the System says what
 * the rank brought once the breach has settled.
 */
export async function claimPromotion(id: string, badge: Element | null) {
  const sh = store.get().shadows.army.find((x) => x.id === id);
  const e = sh && enemyById(sh.enemyId);
  if (!sh || !e || !shadows.canPromote(store.get(), sh)) return;
  const was = shadows.rankIndex(sh);
  const lifted = badge instanceof HTMLElement || badge instanceof SVGElement ? badge : null;
  const from = fromEl(badge);
  if (lifted) lifted.style.visibility = 'hidden';
  let made: shadows.Promotion | null = null;
  const claim = () => { if (!made) made = store.update((x) => shadows.promote(x, id)) ?? null; };
  const cut = promotion({ from, family: e.family, was, now: was + 1, onDark: claim });
  try {
    await cut.ready;
    claim();
    const p = made as shadows.Promotion | null;
    if (p) {
      const R = shadows.SHADOW_RANKS;
      await sys({
        ...system.notify([
          `${system.tag(shadows.nameOf(sh))} has been promoted.`,
          system.gain(`${R[p.from].name} Rank → ${R[p.to].name} Rank`),
          `Level cap: ${system.change(R[p.from].cap, system.gain(R[p.to].cap))}`,
        ], 'shadow'),
        // The skill learned is a told word under the lines: a tap opens it (`ui/learned.tsx`).
        body: learnedBody(p.second ? [{ skill: p.second }] : []),
        typed: false,
      });
    }
    await checkAwards();
    await cut.leave();
  } finally {
    cut.stop();
    if (lifted) lifted.style.visibility = '';
  }
}

/**
 * Promote and awaken every ready Shadow at once, from the Army's Ready count: the System's offer first,
 * naming each and what it takes, and the Essence it all costs; then the promotion's cinematic once, on
 * the first promoted, from `badge`; then one window with every one of them. Awakenings alone play no
 * cinematic, as one awakened from its card plays none.
 */
export async function claimAll(badge: Element | null) {
  const s = store.get();
  const preview = shadows.claimAll(structuredClone(s));
  const all = [...preview.promoted, ...preview.awakened];
  if (!all.length) return;
  const R = shadows.SHADOW_RANKS;
  const nameOf = (id: string) => {
    const sh = s.shadows.army.find((x) => x.id === id);
    return sh ? shadows.nameOf(sh) : 'Shadow';
  };
  const verb = preview.promoted.length && preview.awakened.length ? 'promote and awaken' : preview.promoted.length ? 'promote' : 'awaken';
  const left = shadows.waitingAll(s).length - all.length;
  const ok = await sys(system.offer([
    `Would you like to ${verb} every ready Shadow?`,
    ...preview.promoted.map((p) => `${system.tag(nameOf(p.id))} ${system.change(`${R[p.from].name} Rank`, system.gain(`${R[p.to].name} Rank`))}`),
    ...preview.awakened.map((w) => `${system.tag(nameOf(w.id))} ${system.gain(`Awakening ${'★'.repeat(w.to)}`)}`),
    `Shadow Essence ${system.red(system.signed(-preview.essence))}`,
    ...(left > 0 ? [system.red(`Not enough Shadow Essence for ${left} more.`)] : []),
  ], 'shadow', verb === 'awaken' ? 'Awaken All' : 'Promote All', 'Cancel'));
  if (ok !== true) return;
  const first = preview.promoted[0];
  const firstSh = first && s.shadows.army.find((x) => x.id === first.id);
  const e = firstSh && enemyById(firstSh.enemyId);
  let made: shadows.Claimed | null = null;
  const claim = () => { if (!made) made = store.update((x) => shadows.claimAll(x)); };
  const taught = (got: shadows.Claimed) => got.promoted.filter((p) => p.second).map((p) => ({ skill: p.second!, who: nameOf(p.id) }));
  const lines = (got: shadows.Claimed) => [
    ...got.promoted.flatMap((p) => [
      `${system.tag(nameOf(p.id))} has been promoted.`,
      system.gain(`${R[p.from].name} Rank → ${R[p.to].name} Rank`),
      `Level cap: ${system.change(R[p.from].cap, system.gain(R[p.to].cap))}`,
    ]),
    ...got.awakened.map((w) => `${system.tag(nameOf(w.id))} has awakened. ${system.gain(`Awakening ${'★'.repeat(w.to)}`)}`),
  ];
  if (!first || !e || !firstSh) {
    claim();
    sfx.rankUp();
    flash('shadow');
    await sys({ ...system.notify(lines(made!), 'shadow'), body: learnedBody(taught(made!)), typed: false });
    await checkAwards();
    return;
  }
  const cut = promotion({ from: fromEl(badge), family: e.family, was: first.from, now: first.to, onDark: claim });
  try {
    await cut.ready;
    claim();
    await sys({ ...system.notify(lines(made!), 'shadow'), body: learnedBody(taught(made!)), typed: false });
    await checkAwards();
    await cut.leave();
  } finally {
    cut.stop();
  }
}

/** The Spire's week closing, told once, whichever engine call closed it. True if there was one to tell. */
export async function weekClosed(): Promise<boolean> {
  const last = store.get().spire.last;
  if (!last || !store.update((x) => story.markOnce(x, `spire-week-${last.season}`))) return false;
  sfx.rankUp();
  flash('gold');
  const item = last.item ? gearDef(last.item)?.name : null;
  const blueprint = last.blueprint ? gearDef(last.blueprint)?.name : null;
  await sys(system.notify([
    '[The Pale Spire has reset.]',
    system.counter('Highest floor last week', last.best),
    `Reward tier: ${last.tier}`,
    `Mana Shards ${system.gain(system.signed(last.shards))}`,
    ...(item ? system.event('acquired', system.tag(item, 'Item')) : []),
    ...(blueprint ? system.event('acquired', system.blueprintLink(last.blueprint!, system.tag(`Blueprint: ${blueprint}`, 'Item'))) : []),
    ...(last.mats && Object.keys(last.mats).length ? [system.gain(bundleText(last.mats))] : []),
  ], 'gates'));
  return true;
}

/** After any payout: what it earned, in one window at most (`news`). An Allocate opens the Status sheet at once. Returns where it went. */
export async function rewardChain(xp: XpResult | null, then?: Route): Promise<Route | null> {
  const want = await news(xp);
  if (want) go(want);
  else if (then) go(then);
  // Allocate means spend them: the Status sheet is where Ability Points go.
  if (want === 'inventory') openStatus();
  return want;
}

/**
 * Walk into a Gate: past the fatigue warning first, as the brief gives it, then the run begins and the
 * arena opens on it. False if the hunter turned back, or drank a potion instead.
 */
/** Walk into a Gate from its brief, with the Seals taken there, red if it was set so. */
/** Fatigue past which a hunter is asked before they walk in: below it, the bar on every screen says enough. */
const TIRED = 50;

/** Into a Gate. A hunter who is tired, or whom the System reads as unlikely to clear it (`rate`, the odds on the screen they came from), is told so once first. */
export async function enterGate(d: Dungeon, seals: readonly SealId[] = [], rate = 1, red = false): Promise<boolean> {
  const s = store.get();
  const f = vitals.read(s).fatigue;
  const tired = f > TIRED && !isPractice(d);
  if (!tired && rate < raid.RISKY && !isPractice(d) && !isTrial(d)) {
    const go = await sys({
      ...system.notify([`Clear rate: ${system.red(`${Math.round(rate * 100)}%`)}`, `Assessment: ${system.red(raid.verdict(rate).text)}`], 'gates',
        [{ label: 'Not Yet', value: false }, { label: 'Enter Anyway', value: true, primary: true }]),
      glyph: 'warn', typed: false,
    });
    if (!go) return false;
  }
  if (tired) {
    const level = ascension.entryLevel(s, d, isPractice(d));
    const cost = Math.round((vitals.RAID_FATIGUE[d.rank] ?? 10) * raid.fatigueShare(s, level));
    const want = await sys({
      ...system.notify([
        system.counter('Fatigue', f),
        `You will fight at ${system.red(`${Math.round(vitals.drag(f) * 100)}%`)} strength.`,
        ...(rate < raid.RISKY ? [`Clear rate: ${system.red(`${Math.round(rate * 100)}%`)}`] : []),
        `Fatigue on entry: +${cost}`,
      ], 'gates', [{ label: 'Rest First', value: false }, { label: 'Drink Fatigue Potion', value: 'drink' }, { label: 'Enter Anyway', value: true, primary: true }]),
      glyph: 'warn', typed: false,
    });
    if (want === 'drink') { await drinkFlow('fatigue'); return false; }
    if (!want) return false;
  }
  closeAllSheets();
  store.update((x) => raid.begin(x, d, Date.now(), seals, red));
  sfx.gate();
  buzz([26, 40, 20, 40, 90]);
  arena.set(d.id);
  return true;
}

let catching = false;

/** Coming back to the app: bring the vitals up to now, then anything the System has been holding. */
export async function catchUp() {
  const s = store.get();
  if (catching || !s.onboarded || arena.get()) return;
  catching = true;
  try {
    store.update((x) => { vitals.settle(x); issue(x); spire.settle(x); });
    // A save from before the longer story: what it has already passed is put in Records, never told all at once.
    const old = store.update((x) => story.catchUp(x));
    if (old) toast(`Records: ${old} new`);
    const want = await news(null);
    if (want) go(want);
  } finally {
    catching = false;
  }
}

/**
 * Use a Gate Survey on a Gate, from the bag on its brief or inside it: every room of the map is charted
 * through the fog. The bag's wheel has asked already (an item chosen, then Use). True if it was used.
 */
export function surveyNow(d: Dungeon): boolean {
  if (!store.update((x) => raid.survey(x, d))) return false;
  sfx.success();
  toast(`${d.name} charted. ${SURVEY.name} used.`, 'good');
  return true;
}

/** Drink a potion held, from the bag, outside a fight: a Health Potion here heals the hunter's own health, a Mana Potion their mana. The wheel has asked already. */
export function drinkHeld(id: 'hp' | 'mp'): boolean {
  const p = shop.POTIONS.find((x) => x.id === id)!;
  if (shop.held(store.get(), id) <= 0) return false;
  const moved = store.update((x) => shop.drink(x, id));
  if (moved == null) return false;
  sfx.success();
  toast(`${p.name}: ${id.toUpperCase()} +${moved}`, 'xp');
  return true;
}

/** Ready a throwable for the Gates to come: the one the action wheel throws inside. */
export function readyThrow(id: ThrowId) {
  if (!store.update((x) => shop.ready(x, id))) return;
  sfx.blip();
  toast(`${THROWABLES.find((k) => k.id === id)!.name} readied.`, 'good');
}

/**
 * Drink a Revival Potion between a Gate's rooms, from the bag: one fallen stands again. With more than one
 * down, the System asks who; with one, the wheel has asked already. True if one stood.
 */
export async function reviveNow(d: Dungeon): Promise<boolean> {
  const s = store.get();
  const run = s.gates.raid?.dungeonId === d.id ? s.gates.raid : null;
  if (!run) return false;
  const down = raid.downed(s, d, run);
  if (!down.length) return false;
  let uid: string | null = down[0].uid;
  if (down.length > 1) {
    const v = await sys(system.notify(['Would you like to use?', system.tag(shop.REVIVE.name, 'Item'), `Fallen: ${down.length}`], 'gear',
      [...down.map((x) => ({ label: x.name, value: x.uid })), { label: 'Cancel', value: null }]));
    uid = typeof v === 'string' ? v : null;
  }
  if (!uid) return false;
  const who = down.find((x) => x.uid === uid)?.name ?? 'Ally';
  const hp = store.update((x) => raid.revive(x, d, x.gates.raid!, uid!));
  if (!hp) return false;
  sfx.success();
  toast(`${who} stands again. HP ${hp}.`, 'good');
  return true;
}

/**
 * What the bag holds for a Gate, a slot to each kind, the same slot every time: the Health Potion
 * (inside the Gate drunk between steps by `drink`, the arena's; on the brief, for the hunter's own
 * health), the Mana Potion and the Gate Survey. Each says why it cannot be used, where it cannot.
 */
export function bagFor(s: Save, d: Dungeon, drink?: () => void): BagItem[] {
  const run = s.gates.raid?.dungeonId === d.id ? s.gates.raid : null;
  const hp = shop.held(s, 'hp');
  const mp = shop.held(s, 'mp');
  const charts = shop.held(s, 'survey');
  const revives = shop.held(s, 'revive');
  const health = shop.POTIONS.find((x) => x.id === 'hp')!;
  const mana = shop.POTIONS.find((x) => x.id === 'mp')!;
  // Inside the Gate it is the run's health a Health Potion restores; on the brief, the hunter's own.
  const hpOff = hp <= 0 ? 'None held'
    : run ? (drink ? raid.drinkIdle(s, d, run) ?? undefined : 'Not now')
    : shop.potionIdle(s, 'hp') ? 'HP full' : undefined;
  return [
    {
      id: 'hp', name: health.name, glyph: 'good:hp', tone: 'potion--hp', count: hp, held: `${hp}/${shop.satchelMax(s)}`,
      effect: health.effect, off: hpOff,
      use: () => (run ? drink?.() : void drinkHeld('hp')),
    },
    {
      id: 'mp', name: mana.name, glyph: 'good:mp', tone: 'potion--mp', count: mp, held: `${mp}`,
      effect: mana.effect, off: mp <= 0 ? 'None held' : shop.potionIdle(s, 'mp') ? 'MP full' : undefined,
      use: () => void drinkHeld('mp'),
    },
    {
      id: 'revive', name: shop.REVIVE.name, glyph: 'good:revive', tone: 'potion--revive', count: revives, held: `${revives}/${shop.REVIVE.max}`,
      effect: `Revive ally at ${shop.REVIVE.hp * 100}% HP`,
      off: revives <= 0 ? 'None held' : !run ? 'Drunk inside a Gate' : raid.reviveIdle(s, d, run) ?? undefined,
      use: () => void reviveNow(d),
    },
    {
      id: 'survey', name: SURVEY.name, glyph: 'survey', count: charts, held: `${charts}`,
      effect: 'Charts every room',
      off: charts <= 0 ? 'None held' : raid.surveyable(s, d) ? undefined : 'Nothing left to chart',
      use: () => void surveyNow(d),
    },
    // What the hunter throws is thrown in a fight, from the action wheel, and only the one readied as the
    // Gate was walked into: the bag readies it beforehand, and inside, says which one the run carries.
    ...THROWABLES.map((k): BagItem => {
      const n = shop.held(s, k.id);
      const readied = run ? (run.throw ?? k.id) === k.id : shop.readied(s) === k.id;
      return {
        id: k.id, name: k.name, glyph: THROW_GLYPH[k.id], count: n, held: `${n}/${shop.THROW_MAX}`,
        effect: `${k.status} on ${throwReachText(k.reach)}`,
        off: n <= 0 ? 'None held' : run ? (readied ? 'In a fight' : 'Not readied') : readied ? 'Readied' : undefined,
        act: 'Ready', use: () => readyThrow(k.id),
      };
    }),
  ];
}
