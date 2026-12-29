/**
 * The fight, drawn: the Gate's own place behind it (`ui/scene.ts`), the foes standing in it as large as the screen
 * allows, their next moves over them, the party along the foot, and every action the hunter has on one bar under the
 * thumb. A tap acts; holding tells. What is needed to decide is on the screen, everything else a hold or a tap away.
 *
 * The motion is played on the elements themselves (`playBeat`), never by redrawing them, so it stays smooth on a phone;
 * it changes nothing the engine settled. Under reduced motion only the figures and the fades are left.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren, RefObject } from 'preact';
import { sfx } from '@/audio/audio';
import {
  ability, counts, COVER, finishers, GUARD, GUARD_CHARGED, GUARD_REST, POTION_HEAL, REACH_TEXT, STATUS, STATUS_TEXT, THROWABLES, throwReachText, TIMED,
  type Intent as CombatIntent, type Threat, type ThrowId, type Turn,
} from '@/core/combat';
import type { Dungeon, Stat } from '@/core/types';
import { CONDITION, type ConditionId } from '@/data/drops';
import { MOVE, REAR_MELEE, ROW_NAME, ROWS, type Row } from '@/data/ranks';
import { NODES } from '@/data/tree';
import { TRICK, TRICKS, type TrickId } from '@/data/tricks';
import { conditionLine, dropGlyph } from './conditions';
import { HabitMark, hasStatusMark, StatusMark } from './effects';
import { buzz, reducedMotion } from './feedback';
import { HunterFace } from './hunters';
import { Glyph, Icon, SKILL_GLYPH, STAT_ICON, THROW_GLYPH, Sign } from './icons';
import { moveGlyph } from './moves';
import type { Beat } from './log';
import { Portrait } from './portraits';
import { paintScene } from './scene';
import type { TipText } from './tip';

/** A foe's next action as the field shows it: the engine's intent, and whether a break has cancelled it. */
export type IntentView = CombatIntent & { broken?: boolean };

export interface UnitView {
  uid: string; name: string; side: 'p' | 'e'; tag?: string; mx: number; hp: number; status: string[]; intent?: IntentView; tricks?: TrickId[];
  /** The turns left on each status that counts them, as the fight last said (`combat.counts`). */
  turns: Record<string, number>;
  /** Where it stands (`data/ranks.ts`): its side's front or rear. */
  row?: Row;
  /** One of the weak that fill a room (`data/horde.ts`), and whether it leads its horde. */
  fodder?: boolean; leader?: boolean;
  /** A foe's grade, which sets its behaviours' numbers. */
  grade?: string;
  /** A foe's creature, its condition drop, and whether it is the chamber's boss. */
  ref?: string; cond?: ConditionId; boss?: boolean;
  /** One of the party's face: a hunter's bust by what leads them, or the creature a Shadow was. */
  face?: { lead?: Stat; creature?: string };
}

/** A tap on a mark tells what it is: the game's one tooltip (`ui/tip.tsx`), gone on the next tap anywhere. */
export type Tell = (el: Element, title: string, lines: string[], more?: Partial<TipText>) => void;

/** A tip's head for a habit or a status: its mark beside its name, and its kind at the right. */
export function tipHead(title: string): Partial<TipText> {
  const habit = (Object.keys(TRICKS) as TrickId[]).find((k) => TRICKS[k].name === title);
  if (habit) return { mark: <HabitMark id={habit} size={17} />, kind: 'Habit' };
  if (hasStatusMark(title)) return { mark: <span class={`tag__mark tip__status ${STATUS[title]?.good || title === 'Covered' ? 'is-good' : ''}`}><StatusMark name={title} /></span>, kind: 'Status' };
  return {};
}

/** What a status does, and the turns it has left, as its tooltip says them. */
const statusLines = (u: UnitView, st: string) => {
  const n = counts(st) ? u.turns[st] : undefined;
  return [STATUS_TEXT[st] ?? (st === 'Covered' ? 'What is aimed at it comes at you, guarded, until your next turn.' : ''), n ? `Turns left: ${n}` : ''].filter(Boolean);
};

const short = (name: string) => name.replace(/^Shadow (of (The )?)?/, '').replace(/ [IVXL]+$/, '');
/** One word for a unit: a hunter's first name, a creature's last. Two of a family are never the same word. */
const called = (u: Pick<UnitView, 'name' | 'tag'>) => { const w = short(u.name).split(' '); return u.tag === 'ally' ? w[0] : w[w.length - 1]; };
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

// ------------------------------------------------------------------ the scene

/** A Gate's scene on a canvas, painted once at the size it stands at and again only when that changes. */
export function Scene({ d, horizon, red, boss, class: cls }: { d: Pick<Dungeon, 'id' | 'identity'> & { trial?: number }; horizon?: number; red?: boolean; boss?: boolean; class?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    const paint = () => {
      const k = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k);
      if (!w || !h || (c.width === w && c.height === h && c.dataset.done)) return;
      c.width = w; c.height = h; c.dataset.done = '1';
      paintScene(c, d, { horizon, red, boss });
    };
    delete c.dataset.done;
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(c);
    return () => ro.disconnect();
  }, [d.id, horizon, red, boss]);
  return <canvas ref={ref} class={`scene ${cls ?? ''}`} aria-hidden="true" />;
}

// ------------------------------------------------------------------ the foes

/** What a foe is about to do: its mark, its words, and what a tap on it tells. */
function readIntent(i: IntentView, foes: UnitView[], party: UnitView[], t?: Threat) {
  const a = ability(i.ab);
  const pips = !!(i.wind && !i.broken && i.max);
  const channel = pips && i.mult === TRICK.channel.mult;
  const at = [...party, ...foes].find((u) => u.uid === i.at);
  const you = i.at === 'hero' && !i.kind;
  const all = !i.kind && a?.profile === 'all';
  const helps = i.kind === 'shield' || i.kind === 'rally' || i.kind === 'drink' || a?.profile === 'support';
  const glyph = i.broken ? 'st-Broken' : i.kind === 'shield' ? 'hb-shield' : i.kind === 'rally' ? 'hb-rally' : i.kind === 'mark' ? 'st-Marked' : i.kind === 'drink' ? 'potion' : channel ? 'hb-channel' : pips ? 'hb-windup' : moveGlyph(i.ab, a);
  const what = i.broken ? 'Broken' : i.kind === 'shield' ? 'Shield' : i.kind === 'rally' ? 'Rally' : i.kind === 'drink' ? 'Heal' : all ? 'All' : a?.profile === 'support' ? 'Its side' : you || i.at === 'hero' ? 'You' : at ? called(at) : '';
  const inflicts = !i.kind ? (a?.inflicts ?? []).filter((st) => STATUS_TEXT[st]) : [];
  const lines = [
    i.broken ? 'Its move is lost.'
      : i.kind === 'shield' ? `Shields ${at?.name ?? 'an ally'}.`
        : i.kind === 'rally' ? 'Rallies the pack.'
          : i.kind === 'mark' ? 'Marks a target.'
            : i.kind === 'drink' ? `HP +${Math.round(TRICK.secondwind.heal * 100)}%.`
              : `${pips ? (channel ? 'Channelling. ' : 'Charging. ') : ''}${a?.profile === 'support' ? 'On its own side.' : all ? 'Aimed at everyone.' : `Aimed at ${you ? 'you' : at?.name ?? 'the party'}.`}`,
    ...(t ? [`Acts ${ordinal(t.order)}${t.soon ? '' : ', after your next turn'}.${t.times > 1 ? ` Every foe here acts ${t.times} times each round.` : ''}`] : []),
    ...(pips ? ['Each hit landed on it takes a section of its bar. The last breaks it, and the move is lost.'] : []),
    ...inflicts.map((st) => `Inflicts ${st}: ${STATUS_TEXT[st]}.`),
  ];
  return { glyph, what, you, helps, pips, lines };
}

/** How many of the weak stand abreast, and how tall a line of each kind stands beside the others. */
const ABREAST = { crowd: 6, horde: 5, strong: 3 };
const TALL = { boss: 1.7, front: 1.15, rear: 0.92, crowd: 0.66, leader: 1 };
/**
 * The foes in lines, the furthest first. Without fodder, a line to each rank, as `battle.css` sizes them. With it, every
 * line takes its share of the height (`--fh`): the rear's weak behind its strong, the front's weak before its own, and a
 * horde in ranks of its own, its leader the larger.
 */
function linesOf(foes: UnitView[]): { key: string; r: Row; here: UnitView[]; style?: Record<string, string> }[] {
  const at = (r: Row, fodder: boolean) => foes.filter((u) => (u.row ?? 'front') === r && !!u.fodder === fodder);
  if (!foes.some((u) => u.fodder)) return ROWS.slice().reverse().map((r) => ({ key: r, r, here: foes.filter((u) => (u.row ?? 'front') === r) })).filter((x) => x.here.length);
  const horde = foes.every((u) => u.fodder);
  const cut = (xs: UnitView[], per: number) => { const n = Math.ceil(xs.length / per); return Array.from({ length: n }, (_, i) => xs.slice(Math.round((i * xs.length) / n), Math.round(((i + 1) * xs.length) / n))); };
  const per = horde ? ABREAST.horde : ABREAST.crowd;
  const lines = [
    ...cut(at('rear', true), per).map((here, i) => ({ key: `rear-w${i}`, r: 'rear' as Row, here, k: horde ? 0.85 : TALL.crowd })),
    ...cut(at('rear', false), ABREAST.strong).map((here, i) => ({ key: `rear-${i}`, r: 'rear' as Row, here, k: TALL.rear })),
    ...cut(at('front', false), ABREAST.strong).map((here, i) => ({ key: `front-${i}`, r: 'front' as Row, here, k: here.some((u) => u.boss) ? TALL.boss : TALL.front })),
    ...cut(at('front', true), per).map((here, i) => ({ key: `front-w${i}`, r: 'front' as Row, here, k: horde ? 1 : TALL.crowd })),
  ];
  const all = lines.reduce((n, l) => n + l.k, 0);
  // What each line spends on its bars and its bubbles, in pixels; what is left is the figures'.
  const spent = lines.reduce((n, l) => n + (l.here[0].fodder ? 13 : 66), 0) + 8;
  return lines.map((l) => ({ key: l.key, r: l.r, here: l.here, style: { '--fh': `calc((100cqh - ${spent}px) * ${((l.k / all) * 1.14).toFixed(3)})`, '--n': String(l.here.length) } }));
}

function Foe({ u, n, foes, party, aimed, far, onAim, threat, sight, tell, round }: {
  u: UnitView; n: number; foes: UnitView[]; party: UnitView[]; aimed: boolean; far: boolean; onAim?: () => void; threat?: Threat; sight: boolean; tell: Tell; round: number;
}) {
  const down = u.hp <= 0;
  const i = down ? undefined : u.intent;
  const x = i ? readIntent(i, foes, party, threat) : null;
  const hit = i?.broken ? null : threat?.hit;
  const cond = u.cond ? CONDITION[u.cond] : null;
  const ready = !!cond && (cond.status ? u.status.includes(cond.status) : cond.rounds ? round > 0 && round <= cond.rounds : false);
  return (
    <div class={`foe ${u.boss ? 'is-boss' : ''} ${down ? 'is-down' : ''} ${aimed ? 'is-aimed' : ''} ${far ? 'is-far' : ''} ${threat && !threat.soon ? 'is-later' : ''} ${u.fodder ? 'is-fodder' : ''} ${u.leader ? 'is-leader' : ''}`} data-uid={u.uid} style={`--n:${n}`}>
      {/* A weak one's next move shows only while it is aimed at: a crowd of bubbles says nothing. */}
      {i && x && (!u.fodder || aimed) && (
        <button type="button" class={`foe__intent ${x.you ? 'is-you' : ''} ${x.helps ? 'is-help' : ''} ${x.pips ? 'is-wind' : ''} ${i.broken ? 'is-broken' : ''} ${hit?.kill ? `is-lethal is-${hit.kill}` : ''}`}
          aria-label={`${u.name}, next: ${i.ab}. ${x.lines.join(' ')}${sight && hit ? ` Damage ${hit.lo} to ${hit.hi}, hit chance ${hit.chance}%.` : ''}${hit?.kill ? ` ${hit.kill === 'sure' ? 'Lethal' : 'May be lethal'}.` : ''}`}
          onClick={(e) => { sfx.blip(); tell(e.currentTarget, i.ab, x.lines, { kind: 'Next move' }); }}>
          <Sign name={hit?.kill === 'sure' ? 'skull' : x.glyph} />
          {sight && hit && <b class="num">{hit.lo}-{hit.hi}{i.mult ? <i>×{i.mult}</i> : null}</b>}
          <span>{x.what}</span>
        </button>
      )}
      <button type="button" class="foe__hit" disabled={!onAim} aria-pressed={aimed} aria-label={`Aim at ${u.name}, ${Math.max(0, u.hp)} HP`} onClick={onAim}>
        <span class="foe__ground" aria-hidden="true" />
        <span class="foe__body" aria-hidden="true">
          {u.ref && <Portrait id={u.ref} tone="red" />}
        </span>
        <span class="foe__bar">
          {x?.pips && i
            ? <span class="foe__break">{Array.from({ length: i.max! }, (_, k) => <i key={k} class={k < (i.pips ?? 0) ? 'is-on' : ''} />)}</span>
            : null}
          <Hp pct={(u.hp / Math.max(1, u.mx)) * 100} />
          {!u.fodder && <b class="num">{Math.max(0, u.hp)}</b>}
        </span>
      </button>
      {(!u.fodder || u.status.length > 0) && <span class="foe__marks">
        {cond && u.ref && !down && (
          <button type="button" class={`dropmark is-told ${ready ? 'is-ready' : ''}`} aria-label="Special drop" onClick={(e) => { sfx.blip(); tell(e.currentTarget, 'Special drop', [conditionLine(u.ref!, !!u.boss, u.cond!)!]); }}><Sign name={dropGlyph(u.ref, !!u.boss)} /></button>
        )}
        {(u.fodder ? u.status.slice(0, 2) : u.status).map((st) => <StatusPip key={st} u={u} st={st} tell={tell} />)}
      </span>}
    </div>
  );
}

/** A status on a unit, as its mark alone and the turns it has left; its name and what it does are a tap away. */
function StatusPip({ u, st, tell }: { u: UnitView; st: string; tell: Tell }) {
  const n = counts(st) ? u.turns[st] : undefined;
  const good = STATUS[st]?.good || st === 'Covered';
  return (
    <button type="button" class={`stp stp--${st.toLowerCase()} ${good ? (u.side === 'e' ? 'is-foegood' : 'is-good') : ''}`} aria-label={`${st}${n ? `, turns left ${n}` : ''}`}
      onClick={(e) => { e.stopPropagation(); sfx.blip(); tell(e.currentTarget, st, statusLines(u, st)); }}>
      <StatusMark name={st} />{n ? <b class="stp__turns num">{n}</b> : null}
    </button>
  );
}

/** A health bar that shows what a blow took: the fill drops at once, a pale trail after it. */
function Hp({ pct, tone = 'foe' }: { pct: number; tone?: string }) {
  const p = Math.max(0, Math.min(100, pct)) / 100;
  return <span class={`hpb hpb--${tone} ${p < 0.35 ? 'is-low' : ''}`} aria-hidden="true"><i style={{ transform: `scaleX(${p})` }} /><b style={{ transform: `scaleX(${p})` }} /></span>;
}

// ------------------------------------------------------------------ the party

function Ally({ u, foes, turn, acting, covered, onWard, tell }: { u: UnitView; foes: UnitView[]; turn: Turn | null; acting: boolean; covered: boolean; onWard?: () => void; tell: Tell }) {
  const down = u.hp <= 0;
  const coming = down ? 0 : foes.filter((f) => f.hp > 0 && f.intent?.at === u.uid && !f.intent.broken && f.intent.kind !== 'mark').length;
  const lethal = !!turn?.threats.some((t) => t.at === u.uid && t.soon && t.hit?.kill === 'sure');
  const hero = u.tag === 'hero';
  return (
    <div class={`ally ally--${u.tag ?? 'ally'} is-${u.row ?? 'front'} ${down ? 'is-down' : ''} ${acting ? 'is-acting' : ''} ${covered ? 'is-ward' : ''} ${lethal ? 'is-lethal' : ''}`} data-uid={u.uid}>
      <button type="button" class="ally__hit" disabled={!onWard} aria-pressed={onWard ? covered : undefined}
        aria-label={`${hero ? 'You' : u.name}, ${Math.max(0, u.hp)} of ${u.mx} HP, ${ROW_NAME[u.row ?? 'front']}${coming ? `, ${coming} coming` : ''}${onWard ? '. Choose to cover' : ''}`} onClick={onWard}>
        <span class="ally__face" aria-hidden="true">
          {u.face?.creature ? <Portrait id={u.face.creature} tone="shadow" /> : <HunterFace lead={u.face?.lead} size="100%" tone={hero ? 'you' : 'ally'} who={hero ? undefined : u.name} />}
        </span>
        <span class="ally__name">{hero ? 'You' : called(u)}</span>
        <Hp pct={(u.hp / Math.max(1, u.mx)) * 100} tone={hero ? 'you' : u.tag === 'shadow' ? 'shadow' : 'ally'} />
        <b class="ally__hp num">{Math.max(0, u.hp)}</b>
        {coming > 0 && <span class="ally__coming" aria-hidden="true"><Sign name={lethal ? 'skull' : 'power'} />{coming > 1 && <b class="num">{coming}</b>}</span>}
      </button>
      {u.status.length > 0 && <span class="ally__marks">{u.status.slice(0, 4).map((st) => <StatusPip key={st} u={u} st={st} tell={tell} />)}</span>}
    </div>
  );
}

// ------------------------------------------------------------------ the field

export interface Aiming { uid: string; ms: number }

/** The battlefield: the scene, the foes in it, the line from the foe aimed at to whom it means to hit, and the party. */
export function Battlefield({ d, units, turn, aim, onAim, ward, onWard, red, boss, sight, tell, round, onFoe, ticker, onLog, timing, banner, stage, lesson }: {
  d: Dungeon; units: UnitView[]; turn: Turn | null; aim: string | null; onAim: (uid: string) => void; ward: string | null; onWard: (uid: string) => void;
  red: boolean; boss: boolean; sight: boolean; tell: Tell; round: number; onFoe: (id: string) => void; ticker?: { text: string; tone: string; k: number }; onLog: () => void;
  lesson?: string | null; timing: Aiming | null; banner?: ComponentChildren; stage: RefObject<HTMLDivElement>;
}) {
  const foes = units.filter((u) => u.side === 'e');
  const party = units.filter((u) => u.side === 'p');
  const at = foes.find((u) => u.uid === aim && u.hp > 0) ?? null;
  const line = useAimLine(stage, turn && at ? at.uid : null, at?.intent && !at.intent.broken ? at.intent.at ?? null : null, units);
  return (
    <div class={`bf ${turn ? 'is-turn' : ''}`} ref={stage}>
      <Scene d={d} horizon={0.6} red={red} boss={boss} />
      {lesson
        ? <p class="bf__lesson" role="status">{lesson}</p>
        : <button type="button" class={`bf__tick feed feed--${ticker?.tone ?? 'muted'}`} key={ticker?.k} aria-label="Open the fight's log" onClick={onLog}><span aria-live="polite">{ticker?.text}</span></button>}
      <div class="bf__foes" aria-label="Foes" role="group">
        {linesOf(foes).map(({ key, r, here, style }) => (
            <div key={key} data-n={here.length} style={style} class={`bf__row is-${r} ${here[0].fodder ? 'is-crowd' : ''} ${style ? 'is-packed' : ''} ${foes.some((u) => (u.row ?? 'front') !== r) ? 'is-shared' : ''}`} role="group" aria-label={`Foes: ${ROW_NAME[r]}`}>
              {here.map((u) => (
                <Foe key={u.uid} u={u} n={Math.max(here.length, 2)} foes={foes} party={party} aimed={!!turn && aim === u.uid} round={round} sight={sight} tell={tell}
                  far={!!turn && u.hp > 0 && !(turn.reach.Strike ?? turn.foes).includes(u.uid)}
                  onAim={turn?.foes.includes(u.uid) ? () => { sfx.tap(); onAim(u.uid); } : undefined} threat={turn?.threats.find((x) => x.uid === u.uid)} />
              ))}
            </div>
        ))}
      </div>
      {line && <svg class="bf__aim" aria-hidden="true"><path d={line} /><path d={line} class="is-run" /></svg>}
      {/* The foe aimed at, named: its habits, and its card a tap away. */}
      <div class="bf__who">
        {turn && at && <>
          <button type="button" class="bf__name" aria-label={`${at.name}: open its card`} onClick={() => { sfx.tap(); if (at.ref) onFoe(at.ref); }}>{at.name}<Glyph name="info" /></button>
          {(at.tricks ?? []).map((k) => (
            <button type="button" key={k} class={`trick trick--${k}`} aria-label={`${TRICKS[k].name}. ${TRICKS[k].about(at.grade ?? 'E')}`}
              onClick={(e) => { sfx.blip(); tell(e.currentTarget, TRICKS[k].name, [TRICKS[k].about(at.grade ?? 'E')]); }}><HabitMark id={k} size={15} /><span class="trick__name">{TRICKS[k].name}</span></button>
          ))}
        </>}
      </div>
      <div class="bf__party" role="group" aria-label="Your party">
        {ROWS.map((r) => party.filter((u) => (u.row ?? 'front') === r).map((u) => (
          <Ally key={u.uid} u={u} foes={foes} turn={turn} acting={!!turn && u.tag === 'hero'} covered={!!turn && ward === u.uid && turn.allies.length > 1} tell={tell}
            onWard={turn?.allies.includes(u.uid) ? () => { sfx.tap(); onWard(u.uid); } : undefined} />
        )))}
      </div>
      {timing && <Ring stage={stage} t={timing} />}
      <div class="bf__fx" aria-hidden="true" />
      {banner}
    </div>
  );
}

/** Where a unit's figure stands, on the stage. */
function spot(stage: HTMLElement, uid: string) {
  const el = stage.querySelector<HTMLElement>(`[data-uid="${uid}"] .foe__body, [data-uid="${uid}"] .ally__face`);
  if (!el) return null;
  const a = stage.getBoundingClientRect(), b = el.getBoundingClientRect();
  return { el, x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, w: b.width, h: b.height };
}

function useAimLine(stage: RefObject<HTMLDivElement>, from: string | null, to: string | null, units: UnitView[]) {
  const [d, setD] = useState<string | null>(null);
  useLayoutEffect(() => {
    const s = stage.current;
    const a = s && from ? spot(s, from) : null;
    const b = s && to && to !== from ? spot(s, to) : null;
    if (!a || !b || !units.find((u) => u.uid === to && u.side === 'p' && u.hp > 0)) return setD(null);
    const y0 = a.y + a.h * 0.42, y1 = b.y - b.h * 0.62;
    setD(`M${a.x} ${y0}C${a.x} ${y0 + 46} ${b.x} ${y1 - 56} ${b.x} ${y1}`);
  }, [from, to]);
  return d;
}

/** The ring closing on the foe: a tap as it meets the mark lands the blow harder. */
function Ring({ stage, t }: { stage: RefObject<HTMLDivElement>; t: Aiming }) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number; r: number } | null>(null);
  useLayoutEffect(() => {
    const p = stage.current && spot(stage.current, t.uid);
    if (p) setAt({ x: p.x, y: p.y, r: Math.max(34, Math.min(58, p.w * 0.42)) });
  }, [t]);
  useLayoutEffect(() => {
    ref.current?.animate([{ transform: 'scale(2.6)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'scale(1)', opacity: 1 }], { duration: t.ms, fill: 'forwards', easing: 'linear' });
  }, [at]);
  return at ? <div class="tring" style={{ left: `${at.x}px`, top: `${at.y}px`, width: `${at.r * 2}px`, height: `${at.r * 2}px` }} aria-hidden="true"><i /><div ref={ref} /></div> : null;
}

// ------------------------------------------------------------------ the motion

const pop = (host: Element, x: number, y: number, text: string, cls: string, ms: number, delay = 0) => {
  const el = document.createElement('b');
  el.className = `pop ${cls}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  host.append(el);
  const big = cls.includes('is-crit') || cls.includes('is-timed');
  const calm = reducedMotion();
  const a = el.animate(calm
    ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }]
    : [
      { transform: `translate(-50%,-30%) scale(${big ? 1.9 : 0.5})`, opacity: 0 },
      { transform: `translate(-50%,-60%) scale(${big ? 1 : 1.15})`, opacity: 1, offset: 0.16 },
      { transform: 'translate(-50%,-80%) scale(1)', opacity: 1, offset: 0.7 },
      { transform: 'translate(-50%,-150%) scale(0.96)', opacity: 0 },
    ], { duration: ms, delay, fill: 'both', easing: 'cubic-bezier(.2,.8,.3,1)' });
  a.onfinish = () => el.remove();
};

/** A slash across what a melee blow meets, or a burst where magic lands. */
function mark(host: Element, x: number, y: number, size: number, cls: string, ms: number) {
  const el = document.createElement('i');
  el.className = `fxm ${cls}`;
  Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
  host.append(el);
  const a = el.animate(cls.includes('slash')
    ? [{ transform: 'translate(-50%,-50%) rotate(-38deg) scaleX(0)', opacity: 1 }, { transform: 'translate(-50%,-50%) rotate(-38deg) scaleX(1.25)', opacity: 1, offset: 0.45 }, { transform: 'translate(-50%,-50%) rotate(-38deg) scaleX(1.4) scaleY(0.2)', opacity: 0 }]
    : [{ transform: 'translate(-50%,-50%) scale(0.2)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1.35)', opacity: 0 }], { duration: ms, easing: 'ease-out' });
  a.onfinish = () => el.remove();
}

/** What a creature leaves as it falls: its shape breaking up, rising. */
function shatter(host: Element, x: number, y: number, size: number, shadow: boolean) {
  for (let i = 0; i < 14; i++) {
    const el = document.createElement('i');
    el.className = `fxs ${shadow ? 'is-ally' : ''}`;
    el.style.left = `${x + (Math.random() - 0.5) * size * 0.7}px`;
    el.style.top = `${y + (Math.random() - 0.3) * size * 0.6}px`;
    host.append(el);
    const a = el.animate([{ transform: 'rotate(0) scale(1)', opacity: 1 }, { transform: `translate(${(Math.random() - 0.5) * size}px, ${-30 - Math.random() * size * 0.8}px) rotate(${Math.random() * 300}deg) scale(0)`, opacity: 0 }], { duration: 500 + Math.random() * 500, easing: 'cubic-bezier(.2,.6,.4,1)' });
    a.onfinish = () => el.remove();
  }
}

/** How far into a beat its blow lands, as a share of the beat. */
export const IMPACT = 0.3;

/** The weak all at once: each darts in its turn, and what they did to each of the party lands as one figure. */
function playVolley(stage: HTMLElement, fx: Element, b: Beat, ms: number, calm: boolean) {
  const hits = b.ev.filter((e) => e.t === 'hit');
  const who = [...new Set(b.ev.flatMap((e) => (e.t === 'hit' || e.t === 'miss' ? [e.a] : [])))];
  const gap = (ms * 0.5) / Math.max(1, who.length);
  if (!calm) who.forEach((a, i) => spot(stage, a)?.el.animate([{ transform: 'none' }, { transform: 'translateY(-6px) scale(0.96)', offset: 0.25 }, { transform: 'translateY(24px) scale(1.14)', offset: 0.55 }, { transform: 'none' }], { duration: Math.min(380, ms * 0.7), delay: i * gap, easing: 'cubic-bezier(.3,.7,.3,1)' }));
  setTimeout(() => {
    if (!stage.isConnected) return;
    const on = new Map<string, { dmg: number; n: number; crit: boolean }>();
    for (const h of hits) { const x = on.get(h.v) ?? { dmg: 0, n: 0, crit: false }; on.set(h.v, { dmg: x.dmg + h.dmg, n: x.n + 1, crit: x.crit || h.crit }); }
    for (const [v, x] of on) {
      const p = spot(stage, v);
      if (!p) continue;
      pop(fx, p.x, p.y - p.h * 0.12, `${x.dmg}${x.n > 1 ? ` ×${x.n}` : ''}`, `is-ally ${x.crit ? 'is-crit' : ''}`, Math.max(700, ms * 1.5));
      if (calm) continue;
      for (let i = 0; i < Math.min(4, x.n); i++) setTimeout(() => mark(fx, p.x + (Math.random() - 0.5) * p.w * 0.7, p.y + (Math.random() - 0.5) * p.h * 0.6, Math.max(40, p.w * 0.8), 'fxm--slash', 220), i * gap);
      p.el.animate([{ transform: 'none', filter: 'brightness(3) saturate(0.2)' }, { transform: 'translateX(5px)', filter: 'brightness(1.8)', offset: 0.25 }, { transform: 'translateX(-4px)', offset: 0.55 }, { transform: 'none', filter: 'none' }], { duration: 260 });
    }
  }, ms * IMPACT);
}

/** Play one beat's motion on the stage, over `ms`. What it did to the figures is drawn by the caller as it lands. */
export function playBeat(stage: HTMLElement | null, b: Beat, ms: number, timed?: 1 | 2) {
  const fx = stage?.querySelector('.bf__fx');
  if (!stage || !fx || document.hidden) return;
  const calm = reducedMotion();
  const land = ms * IMPACT;
  if (b.kind === 'volley') return playVolley(stage, fx, b, ms, calm);
  const first = b.ev[0];
  const actor = 'a' in first && typeof first.a === 'string' && first.t !== 'heal' ? first.a : null;
  const from = actor ? spot(stage, actor) : null;
  const hits = b.ev.filter((e) => e.t === 'hit');
  const foe = actor?.startsWith('e');
  const a = 'ab' in first && typeof first.ab === 'string' ? ability(first.ab) : undefined;
  const magic = a?.type === 'magic';
  if (from && !calm) {
    const dy = (foe ? 1 : -1) * (magic ? 5 : 20);
    from.el.animate([{ transform: 'none' }, { transform: `translateY(${-dy * 0.35}px) scale(0.97)`, offset: 0.2 }, { transform: `translateY(${dy}px) scale(1.1)`, offset: 0.48 }, { transform: 'none' }], { duration: Math.min(420, ms * 0.85), easing: 'cubic-bezier(.3,.7,.3,1)' });
  }
  const long = Math.max(620, ms * 1.3);
  setTimeout(() => {
    if (!stage.isConnected) return;
    const pile: Record<string, number> = {};
    let heavy = false;
    for (const e of b.ev) {
      const v = 'v' in e && typeof e.v === 'string' ? e.v : 'u' in e && typeof e.u === 'string' ? e.u : 'a' in e && typeof e.a === 'string' ? e.a : null;
      if (!v) continue;
      const p = spot(stage, v);
      if (!p) continue;
      const k = (pile[v] = (pile[v] ?? -1) + 1);
      const side = v.startsWith('e') ? 'foe' : 'ally';
      const y = p.y - p.h * 0.12 - k * 24;
      if (e.t === 'hit') {
        pop(fx, p.x + (k % 2 ? 14 : 0), y, String(e.dmg), `is-${side} ${e.crit ? 'is-crit' : ''}`, long, k * 60);
        if (!calm) {
          mark(fx, p.x, p.y, Math.max(56, p.w * 1.05), magic ? 'fxm--burst' : 'fxm--slash', 260);
          const d = e.crit ? 9 : 5;
          p.el.animate([{ transform: 'none', filter: 'brightness(3.4) saturate(0.2)' }, { transform: `translateX(${d}px)`, filter: 'brightness(2)', offset: 0.25 }, { transform: `translateX(${-d * 0.7}px)`, offset: 0.55 }, { transform: 'none', filter: 'none' }], { duration: 230 });
        }
        if (e.crit) heavy = true;
      } else if (e.t === 'miss') {
        pop(fx, p.x, y, 'Miss', 'is-miss', long);
        if (!calm) p.el.animate([{ transform: 'none' }, { transform: 'translateX(16px) skewX(-6deg)', opacity: 0.6, offset: 0.4 }, { transform: 'none' }], { duration: 300 });
      } else if (e.t === 'tick') pop(fx, p.x, y, String(e.dmg), 'is-tick', long, k * 70);
      else if (e.t === 'heal') pop(fx, p.x, y, `+${e.amt}`, 'is-heal', long);
      else if (e.t === 'status') pop(fx, p.x, p.y + p.h * 0.3 + k * 15, e.s, `is-status ${STATUS[e.s]?.good ? (side === 'foe' ? 'is-foegood' : 'is-good') : ''}`, long, 120);
      else if (e.t === 'break') { pop(fx, p.x, y, 'Broken', 'is-crit is-word', long, 60); heavy = true; }
      else if (e.t === 'guard') pop(fx, p.x, y, 'Guard', 'is-guard is-word', long);
      else if (e.t === 'stun') pop(fx, p.x, y, 'Stunned', 'is-status', long);
      else if (e.t === 'down') { if (!calm) shatter(fx, p.x, p.y, p.w, !v.startsWith('e')); heavy = true; }
    }
    if (timed && hits.length) { const p = spot(stage, hits[0].v); if (p) pop(fx, p.x, p.y - p.h * 0.55, timed === 2 ? 'Perfect' : 'Good', `is-timed is-word is-t${timed}`, long + 160); }
    if (heavy || timed === 2) {
      buzz(timed === 2 ? [12, 20, 24] : 14);
      if (!calm) stage.animate([{ translate: '0 0' }, { translate: '-4px 2px' }, { translate: '4px -2px' }, { translate: '-2px 1px' }, { translate: '0 0' }], { duration: 170 });
    }
  }, land);
}

// ------------------------------------------------------------------ the actions

/** One action on the bar. */
export interface Act {
  use: string;
  name: string;
  glyph: string;
  kind: 'act' | 'guard' | 'potion' | 'throw' | 'move';
  /** Why it cannot be used now. Unset, it can. */
  off?: string;
  /** Actions until a skill is ready again. */
  cd?: number;
  /** The foe it would go at: the one aimed at, or the nearest to defeat it can reach. */
  at?: string;
  /** Its figures on that foe. */
  dmg?: string;
  chance?: number;
  /** It defeats that foe. */
  fell?: 'sure' | 'maybe';
  /** What it does to the turn as it stands, over the button: a guard that meets a gathered blow. */
  tag?: string;
  count?: number;
  /** One short line under a small action's name. */
  sub?: string;
  /** What holding it tells. */
  lines: string[];
}

export const skillGlyph = (name: string) => SKILL_GLYPH[name] ?? STAT_ICON[NODES.find((n) => n.kind === 'skill' && n.skill === name)?.path ?? ''] ?? 'bolt';
const THROW_VERB: Record<ThrowId, string> = { flash: 'Stuns', cord: 'Roots', ember: 'Burns' };
const HOLD = 380;

/** Every action the hunter has this turn, read from the engine's own reckoning. */
export function actsOf({ turn, units, aim, ward, toss, sight, dry, level }: {
  turn: Turn; units: UnitView[]; aim: string | null; ward: string | null; toss: ThrowId | null; sight: boolean; dry: boolean; level: (skill: string) => string | null;
}): { main: Act[]; side: Act[] } {
  const hp = (uid: string) => units.find((u) => u.uid === uid)?.hp ?? 0;
  const name = (uid?: string | null) => units.find((u) => u.uid === uid)?.name ?? '';
  const calledAt = (uid: string) => { const u = units.find((x) => x.uid === uid); return u ? called(u) : ''; };
  // An action goes at the foe aimed at while it can reach it, else at the nearest to defeat it can.
  const target = (use: string) => {
    const can = turn.reach[use] ?? turn.foes;
    return aim && can.includes(aim) ? aim : can.slice().sort((a, b) => hp(a) - hp(b))[0];
  };
  const blowOf = (use: string): Partial<Act> => {
    const at = target(use);
    const r = at ? turn.aims[use]?.[at] : undefined;
    const f = at ? finishers(turn, at)[use] ?? (r?.kill && use === 'Strike' ? r.kill : undefined) : undefined;
    return { at, ...(r ? { dmg: `${r.lo}-${r.hi}`, chance: r.chance, fell: f ?? r.kill ?? undefined } : {}) };
  };
  const tellBlow = (x: Partial<Act>) => (x.dmg ? [`Damage ${x.dmg} on ${name(x.at)}. Hit chance ${x.chance}%.`] : []);
  const strike = blowOf('Strike');
  const main: Act[] = [
    { use: 'Strike', name: 'Strike', glyph: 'strike', kind: 'act', ...strike, lines: [...tellBlow(strike), 'Always ready.'] },
    ...turn.skills.map((k): Act => {
      const a = k.ability;
      const b = blowOf(a.name);
      const inflicts = a.inflicts.filter((st) => STATUS_TEXT[st]);
      const lv = level(a.name);
      return {
        use: a.name, name: a.name, glyph: skillGlyph(a.name), kind: 'act', cd: k.cd || undefined, off: k.cd > 0 ? `Ready in ${k.cd}` : undefined, ...b, fell: k.cd > 0 ? undefined : b.fell,
        sub: b.dmg ? undefined : a.heal ? `HP +${Math.round(a.heal * 100)}%` : a.grant ?? inflicts[0] ?? (a.profile === 'taunt' ? 'Taunt' : 'Rally'),
        lines: [
          `${REACH_TEXT[a.profile] ?? REACH_TEXT.single}${lv ? `, ${lv}` : ''}. ${k.cd > 0 ? `Ready in ${k.cd}.` : 'Ready.'}`,
          ...tellBlow(b), ...inflicts.map((st) => `Inflicts ${st}: ${STATUS_TEXT[st]}.`),
          ...(a.heal ? [`The party recovers ${Math.round(a.heal * 100)}% HP.`] : []), ...(a.grant ? [`The party gains ${a.grant}: ${STATUS_TEXT[a.grant] ?? ''}.`] : []),
        ],
      };
    }),
  ];
  const coming = turn.threats.filter((x) => x.soon && x.at === turn.uid && x.hit && x.guarded);
  const onWard = turn.threats.filter((x) => x.soon && ward && x.at === ward && x.hit && x.guarded);
  const sum = (xs: Threat[], k: 'hit' | 'guarded') => `${xs.reduce((n, x) => n + (x[k]?.lo ?? 0), 0)}-${xs.reduce((n, x) => n + (x[k]?.hi ?? 0), 0)}`;
  // A gathered blow is what a guard is best at, so the button says so while one is about to land.
  const met = coming.some((x) => x.wind);
  const less = `-${(1 - (met ? GUARD_CHARGED : GUARD)) * 100}%`;
  const tk = THROWABLES.find((k) => k.id === toss);
  const left = tk ? turn.throws[tk.id] ?? 0 : 0;
  const you = units.find((u) => u.uid === turn.uid);
  const side: Act[] = [
    { use: 'Guard', name: 'Guard', glyph: 'guard', kind: 'guard', sub: less, tag: met ? 'Breaks it' : undefined,
      lines: [`Damage taken -${(1 - GUARD) * 100}% until your next turn. Every skill returns ${GUARD_REST} turn sooner.`, `A charged or channelled blow: -${(1 - GUARD_CHARGED) * 100}%, and its creature is Broken.`, coming.length ? (sight ? `Incoming ${sum(coming, 'hit')}. Guarded, ${sum(coming, 'guarded')}.` : `Aimed at you: ${coming.length}.`) : 'Nothing is aimed at you.'] },
  ];
  if (ward) side.push({ use: COVER, name: COVER, glyph: 'cover', kind: 'guard', at: ward, sub: calledAt(ward),
    lines: [`Take what is aimed at ${name(ward)}, guarded, until your next turn.`, onWard.length ? (sight ? `On them ${sum(onWard, 'hit')}. On you ${sum(onWard, 'guarded')}.` : `Aimed at them: ${onWard.length}.`) : 'Nothing is aimed at them.', ...(turn.allies.length > 1 ? ['Tap another ally to cover them instead.'] : [])] });
  side.push(turn.row === 'front'
    ? { use: MOVE, name: 'Step Back', glyph: 'backward', kind: 'move', sub: ROW_NAME.rear, lines: [`To the ${ROW_NAME.rear}. Melee cannot reach you while anyone stands in the ${ROW_NAME.front}. Your own melee lands at ${Math.round(REAR_MELEE * 100)}% from there.`] }
    : { use: MOVE, name: 'Step Up', glyph: 'forward', kind: 'move', sub: ROW_NAME.front, lines: [`To the ${ROW_NAME.front}. Your melee lands in full.`] });
  if (tk) side.push({ use: 'Throw', name: tk.name, glyph: THROW_GLYPH[tk.id], kind: 'throw', count: left, off: left > 0 ? undefined : 'None left', at: target('Throw'), sub: tk.status,
    lines: [`${THROW_VERB[tk.id]} ${throwReachText(tk.reach)}. Held: ${left}.`, `${tk.status}: ${STATUS_TEXT[tk.status]}.`] });
  side.push({ use: 'Potion', name: 'Potion', glyph: 'potion', kind: 'potion', count: turn.potions, sub: `+${POTION_HEAL * 100}%`,
    off: dry ? 'Sealed: Dry' : !turn.potions ? 'None held' : you && you.hp >= you.mx ? 'HP full' : undefined, lines: [`Restores ${POTION_HEAL * 100}% of your HP. Held: ${turn.potions}.`] });
  return { main, side };
}

function ActButton({ a, small, busy, onUse, tell, armed, point }: { point?: boolean; a: Act; small?: boolean; busy: boolean; onUse: (a: Act) => void; tell: Tell; armed: boolean }) {
  const held = useRef(0);
  const told = useRef(false);
  const say = (el: Element) => { told.current = true; sfx.blip(); buzz(8); tell(el, a.name, a.off && !a.lines.some((l) => l.includes(a.off!)) ? [`${a.off}.`, ...a.lines] : a.lines, { mark: <Icon name={a.glyph} />, kind: small ? undefined : a.use === 'Strike' ? undefined : 'Skill' }); };
  const drop = () => window.clearTimeout(held.current);
  useEffect(() => drop, []);
  return (
    <button type="button" data-act={a.use} class={`act act--${a.kind} ${small ? 'is-small' : ''} ${a.off ? 'is-off' : ''} ${a.fell ? `is-${a.fell}` : ''} ${a.tag ? 'is-met' : ''} ${armed ? 'is-armed' : ''} ${point ? 'is-point' : ''}`} aria-disabled={!!a.off || busy}
      aria-label={`${a.name}${a.off ? `. ${a.off}` : ''}${a.dmg ? `. Damage ${a.dmg}, hit chance ${a.chance}%` : a.sub ? `. ${a.sub}` : ''}${a.fell === 'sure' ? '. Defeats it' : a.fell ? '. May defeat it' : ''}`}
      onPointerDown={(e) => { told.current = false; const el = e.currentTarget; held.current = window.setTimeout(() => say(el), HOLD); }}
      onPointerUp={drop} onPointerLeave={drop} onPointerCancel={drop} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { drop(); if (told.current) { told.current = false; return; } if (busy) return; if (a.off) return say(e.currentTarget); onUse(a); }}>
      {a.tag && !a.off && <em class="act__ko">{a.tag}</em>}
      {a.fell && <em class="act__ko">{a.fell === 'sure' ? 'Defeats' : 'May defeat'}</em>}
      <span class="act__glyph"><Icon name={a.glyph} />{a.count !== undefined && <b class="act__count num">{a.count}</b>}{a.cd ? <b class="act__cd num">{a.cd}</b> : null}</span>
      <span class="act__name">{a.name}</span>
      {a.dmg ? <span class="act__num num">{a.dmg}{a.chance !== undefined && a.chance < 100 && <small>{a.chance}%</small>}</span> : a.sub ? <span class="act__num">{a.sub}</span> : null}
    </button>
  );
}

/** The bar: the blows large in one row, the rest small under them, in the same places every turn. */
export function ActionBar({ acts, busy, onUse, tell, armed, point }: { point?: string | null; acts: { main: Act[]; side: Act[] } | null; busy: boolean; onUse: (a: Act) => void; tell: Tell; armed: string | null }) {
  // Between turns it dims where it stands, so nothing on the screen moves.
  const last = useRef(acts);
  if (acts) last.current = acts;
  const x = acts ?? last.current;
  // The action a lesson on the field is about: `skill` is the first one ready.
  const at = point === 'skill' ? x?.main.find((a) => a.use !== 'Strike' && !a.off)?.use : point;
  return (
    <div class={`actbar ${busy || !acts ? 'is-busy' : ''}`} role="group" aria-label="Actions" data-tour="turn">
      <div class="actbar__main" style={`--c:${Math.max(2, x?.main.length ?? 3)}`}>{x?.main.map((a) => <ActButton key={a.use} a={a} busy={busy || !acts} onUse={onUse} tell={tell} armed={armed === a.use} point={at === a.use} />)}</div>
      <div class="actbar__side" style={`--c:${x?.side.length ?? 4}`}>{x?.side.map((a) => <ActButton key={a.use} a={a} small busy={busy || !acts} onUse={onUse} tell={tell} armed={false} point={at === a.use} />)}</div>
    </div>
  );
}

// ------------------------------------------------------------------ timing

/** How long the ring takes to close, and how near its close a tap must fall, each way, in milliseconds. */
export const RING = { ms: 560, late: 170, good: 135, perfect: 62 } as const;

/** What a tap `dt` milliseconds after the ring began is worth. */
export function gradeOf(dt: number, ms: number, wide: boolean): 1 | 2 | undefined {
  const off = Math.abs(dt - ms), k = wide ? 2 : 1;
  return off <= RING.perfect * k ? 2 : off <= RING.good * k ? 1 : undefined;
}

export const TIMED_TEXT = `A blow timed well does ${Math.round(TIMED[1] * 100)}% more damage, a perfect one ${Math.round(TIMED[2] * 100)}% more.`;
