/**
 * Who stands in the Gate, set out as the party is (`screens/Party.tsx`; the owner's call: the enemies and the party
 * alike, each a card on the brief that opens a window of its own, `VS` between them):
 * - On the brief (`EnemiesRow`), over the party's card: `Enemies` and their power at its head, the boss, the
 *   Gatekeeper and the rest of what walks in the Gate in their groups, `?` until known, and under them the habits seen,
 *   each its mark and its name. One of the Chosen holding the Gate stands in the boss's place, crowned in gold.
 * - The window (`openEnemies`), as the party's window is laid:
 *   - Their power, split by who brings it: the boss's in red, the Gatekeeper's in gold, the rest's in grey.
 *   - What they answer this party with, `Attack +18%`, and why (`core/weigh.ts`).
 *   - The Chosen out in the Gates, where one holds this one.
 *   - Their habits, a card to each, as the party's bonuses are: its mark, its name, who shows it, the one tooltip.
 *   - A row to each creature, as the party's members are: its face, what it is, where it stands and how it fights,
 *     its power, and its numbers as this Gate fields it (its tuning, the Ascension level and the Seals taken). A tap
 *     opens its card.
 */
import { powerText } from '@/ui/power';
import type { ComponentChildren } from 'preact';
import { powerOf } from '@/core/combat';
import { bossKnown, enemyById, isPractice, mapKnown } from '@/core/gates';
import { FODDER, HORDE } from '@/data/horde';
import * as raid from '@/core/raid';
import { isTrial } from '@/core/trial';
import type { Dungeon, Enemy, Rank } from '@/core/types';
import { ROW_NAME } from '@/data/ranks';
import type { SealId } from '@/data/seals';
import { TRICKS, tricksOf, type TrickId } from '@/data/tricks';
import { useSave } from '@/store';
import { Section } from '@/ui/components';
import { HabitMark } from '@/ui/effects';
import { Glyph, Icon, Sign } from '@/ui/icons';
import { InfoTag } from '@/ui/infotag';
import { openSheet } from '@/ui/overlays';
import { Portrait, Unknown } from '@/ui/portraits';
import { STYLE_GLYPH, styleOf } from '@/ui/stand';
import type { TipText } from '@/ui/tip';
import { VersusCard, type VGroup } from '@/ui/versus';
import { bossOf, ChosenLine, openCreature } from './Brief';
import { sfx } from '@/audio/audio';

type Kind = 'boss' | 'elite' | 'mob';

/** One of the Gate's creatures as the card and the window show it: known or still `?`. */
interface Foe { key: string; kind: Kind; e: Enemy | null; name: string; what: string; power: number | null; face: ComponentChildren; chosen?: boolean }

/** Everyone who stands in the Gate: the boss (or the Chosen in its place, or the Trial's Chosen), the Gatekeeper, the rest. */
function foesOf(s: ReturnType<typeof useSave>, d: Dungeon, level: number, size = 30): Foe[] {
  const { met, who } = bossOf(s, d, level);
  const known = bossKnown(s, d);
  const seen = mapKnown(s, d);
  const boss = enemyById(d.boss)!;
  const unknown = (key: string, kind: Kind, what: string): Foe => ({ key, kind, e: null, name: '?', what, power: null, face: <Unknown kind={kind === 'mob' ? 'foe' : kind} size={kind === 'boss' ? Math.round(size * 1.2) : size} /> });
  const head: Foe = met
    ? { key: 'chosen', kind: 'boss', e: null, name: met.name, what: 'In the boss’s place', power: powerOf(met.base), face: <Icon name="crown" />, chosen: true }
    : isTrial(d)
      ? { key: 'trial', kind: 'boss', e: null, name: `${d.trial} Chosen`, what: 'One after another', power: who ? powerOf(who.base) : null, face: <Icon name="crown" />, chosen: true }
      : known
        ? { key: boss.id, kind: 'boss', e: boss, name: boss.name, what: 'Gate boss', power: powerOf(boss.base), face: <Portrait id={boss.id} size={Math.round(size * 1.2)} tone="red" /> }
        : unknown('boss', 'boss', 'Gate boss');
  // The Gatekeeper stands next after the boss, then the rest of what walks in the Gate.
  const inside = isTrial(d) ? [] : [...new Set([...(d.elite ? [d.elite] : []), ...d.mobs])].map((id) => enemyById(id)).filter((e): e is Enemy => !!e);
  return [head, ...inside.map((e): Foe => {
    const kind: Kind = e.id === d.elite ? 'elite' : 'mob';
    const what = kind === 'elite' ? 'Gatekeeper' : `${e.rank}-Rank ${e.family}`;
    return seen ? { key: e.id, kind, e, name: e.name, what, power: powerOf(e.base), face: <Portrait id={e.id} size={size} tone="foe" /> } : unknown(e.id, kind, kind === 'elite' ? 'Gatekeeper' : 'Unidentified');
  })];
}

/** Every habit seen among them, once each, with who shows it and the grade its numbers are read at. */
function habitsOf(foes: Foe[]) {
  const by = new Map<TrickId, { who: string[]; grade: string }>();
  for (const f of foes) {
    if (!f.e) continue;
    for (const h of tricksOf(f.e, f.kind !== 'mob')) {
      const at = by.get(h) ?? { who: [], grade: String(f.e.rank) };
      at.who.push(f.name);
      by.set(h, at);
    }
  }
  return [...by].map(([id, v]) => ({ id, ...v }));
}

/** A habit in the one tooltip, as the fight tells it: its mark, its name, `Habit`, what it does. */
const habitTip = (id: TrickId, grade: string): TipText => ({
  title: TRICKS[id].name, kind: 'Habit', tone: 'gate',
  mark: <span class="tip__mark"><HabitMark id={id} size={17} /></span>,
  lines: [TRICKS[id].about(grade)],
});

/** A share as a card reads it: `+18%`. */
const share = (n: number) => `${n > 0 ? '+' : '-'}${Math.round(Math.abs(n) * 100)}%`;

/** What the Gate answers this party with (`core/weigh.ts`), in the one tooltip. */
const answerTip = (n: number): TipText => ({
  title: `Attack ${share(n)}`, kind: 'Gate', tone: 'gate', mark: <span class="tip__mark"><Glyph name="power" /></span>,
  lines: [n > 0 ? 'Against a party stronger than its grade, a Gate’s creatures hit harder. Their HP stays the same.' : 'Against a party weaker than its grade, a Gate’s creatures hit softer. Their HP stays the same.'],
});

/** A habit's mark in a hexagon lit red, as a bonus's is lit violet. */
const HabitHex = ({ id }: { id: TrickId }) => <span class="kinhex is-on is-habit"><HabitMark id={id} size={13} /></span>;

// ------------------------------------------------------------------ the brief's card

/** The enemies on the brief, one card over the party's: their power, their faces in groups, the habits seen under them. */
export function EnemiesRow({ d, level, taken, weight }: { d: Dungeon; level: number; taken: SealId[]; weight: raid.Weight }) {
  const s = useSave();
  const foes = foesOf(s, d, level, 30);
  const habits = habitsOf(foes);
  const power = enemyPower(foes);
  const group = (kind: Kind, label: string): VGroup => ({ key: kind, label, faces: foes.filter((f) => f.kind === kind).map((f) => ({ key: f.key, kind: `${kind}${f.e || f.chosen ? '' : ' is-unknown'}${f.chosen ? ' is-chosen' : ''}`, face: f.face })) });
  const said = [
    `Enemies: ${foes.map((f) => (f.e || f.chosen ? `${f.name}, ${f.what}` : f.what)).join('; ')}`,
    power === null ? 'Power unknown' : `Power ${powerText(power)}`,
    weight.answer ? `Attack ${share(weight.answer)}` : '',
    habits.length ? `Habits ${habits.map((h) => TRICKS[h.id].name).join(', ')}` : '',
  ].filter(Boolean).join('. ');
  return (
    <VersusCard side="foes" title="Enemies" power={power} note={weight.answer ? <em class={`answer ${weight.answer > 0 ? 'is-up' : 'is-down'}`}>Attack <b class="num">{share(weight.answer)}</b></em> : undefined} groups={[group('boss', isTrial(d) ? `${d.trial} Chosen` : 'Boss'), group('elite', 'Gatekeeper'), group('mob', 'Creatures')]} said={`${said}. Open the enemies.`} open={() => openEnemies(d, level, taken, weight)} tour="boss" />
  );
}

/** Their power, each kind counted once: every one known, or `?` while any is not. */
function enemyPower(foes: Foe[]): number | null {
  return foes.every((f) => f.power !== null) ? foes.reduce((n, f) => n + (f.power ?? 0), 0) : null;
}

// ------------------------------------------------------------------ the window

/** The enemies' window, over the brief: everything about who stands in the Gate. */
export function openEnemies(d: Dungeon, level: number, taken: SealId[], weight: raid.Weight) {
  openSheet({
    title: isTrial(d) ? 'The Chosen' : 'Enemies',
    system: { icon: <Sign name="roomBoss" />, kind: isTrial(d) ? 'gold' : 'gates' },
    render: () => <EnemiesWindow d={d} level={level} taken={taken} weight={weight} />,
  });
}

function EnemiesWindow({ d, level, taken, weight }: { d: Dungeon; level: number; taken: SealId[]; weight: raid.Weight }) {
  const s = useSave();
  const foes = foesOf(s, d, level, 30);
  const habits = habitsOf(foes);
  const unmet = foes.filter((f) => !f.e && !f.chosen).length;
  const { holds } = bossOf(s, d, level);
  return (
    <div class="stack pwin is-foes">
      <FoePower foes={foes} />
      {!!weight.answer && (
        <InfoTag class={`answerrow ${weight.answer > 0 ? 'is-up' : 'is-down'}`} tip={answerTip(weight.answer)}>
          <Glyph name="power" /><span><b>Attack <span class="num">{share(weight.answer)}</span></b><small>{weight.answer > 0 ? 'Your party is stronger than this grade' : 'Your party is weaker than this grade'}</small></span>
        </InfoTag>
      )}
      {holds && <ChosenLine d={d} w={holds} level={level} />}
      {habits.length > 0 && <Section title="Habits" right={habits.length ? <span class="num pwin__count">{habits.length}</span> : undefined}>
            <ul class="pbonuses">
              {habits.map((h) => (
                <li key={h.id}>
                  <InfoTag class="pbonus is-habit" tip={habitTip(h.id, h.grade)}>
                    <HabitHex id={h.id} />
                    <span class="pbonus__body">
                      <span class="pbonus__name"><b>{TRICKS[h.id].name}</b></span>
                      <small class="pbonus__gain">{h.who.join(', ')}</small>
                    </span>
                    <span class="pbonus__steps"><small>Habit</small></span>
                  </InfoTag>
                </li>
              ))}
            </ul>
      </Section>}
      <Section title={isTrial(d) ? 'The Chosen' : 'Creatures'} right={<span class="num pwin__count">{foes.length}</span>}>
        <ul class="pmembers">
          {/* The unmet are one line, not a row of question marks each. */}
          {foes.filter((f) => f.e || f.chosen).map((f, i) => <FoeRow key={f.key} f={f} i={i} d={d} level={level} taken={taken} weight={weight} />)}
          {/* What fills the rooms besides: never a row to each, they are what a room is full of. */}
          {!isTrial(d) && !isPractice(d) && (
            <li class="pmembers__unmet"><Icon name="roomHorde" /><span><b>Weak creatures</b><small>Up to {FODDER.room[d.rank as Rank][1]} creatures stand in a fight, {HORDE.size[d.rank as Rank][1]} in a horde. They count toward no quest.</small></span></li>
          )}
          {unmet > 0 && <li class="pmembers__unmet"><Unknown size={34} /><span><b>Not yet met: <span class="num">{unmet}</span></b><small>A creature shows itself once you have fought in its Gate.</small></span></li>}
        </ul>
      </Section>
    </div>
  );
}

/** Their power, large, and one bar split by who brings it: the boss in red, the Gatekeeper in gold, the rest in grey. */
function FoePower({ foes }: { foes: Foe[] }) {
  const total = enemyPower(foes);
  const part = (k: Kind) => foes.filter((f) => f.kind === k);
  const parts = ([['boss', 'Boss'], ['elite', 'Gatekeeper'], ['mob', 'Creatures']] as const)
    .map(([k, name]) => ({ k, name, all: part(k) }))
    .filter((p) => p.all.length)
    .map((p) => ({ ...p, n: p.all.every((f) => f.power !== null) ? p.all.reduce((n, f) => n + (f.power ?? 0), 0) : null }));
  return (
    <div class="pwin__power" role="group" aria-label={`Enemy power ${total === null ? 'unknown' : powerText(total)}: ${parts.map((p) => `${p.name} ${p.n === null ? 'unknown' : powerText(p.n)}`).join(', ')}`}>
      <span class="pwin__total">
        <small>Enemy power</small>
        <b class="num"><Glyph name="power" />{total === null ? '?' : powerText(total)}</b>
      </span>
      <span class="pwin__split" aria-hidden="true">
        {parts.map((p, i) => <i key={p.k} class={`is-${p.k} ${p.n === null ? 'is-unknown' : ''}`} style={`flex: ${p.n ?? Math.max(1, ...parts.map((q) => q.n ?? 0)) / 2}; --i: ${i}`} />)}
      </span>
      <span class="pwin__legend" aria-hidden="true">
        {parts.map((p) => <span key={p.k} class={`is-${p.k}`}><i />{p.name}<b class="num">{p.n === null ? '?' : powerText(p.n)}</b></span>)}
      </span>
    </div>
  );
}

/**
 * A creature's row, as a member's is: its face, its name, what it is, where it stands and how it fights, its power;
 * under them its HP, its blow (Attack or Magic), its guard and its speed as this Gate fields it. `?` until it is known,
 * and then nothing to open. A tap opens its card.
 */
function FoeRow({ f, i, d, level, taken, weight }: { f: Foe; i: number; d: Dungeon; level: number; taken: SealId[]; weight: raid.Weight }) {
  const read = f.e ? raid.foeReadout(d, f.e.id, f.kind, level, taken, weight) : null;
  const style = f.e ? styleOf(f.e.role) : null;
  const row = read?.row ?? null;
  const magic = read?.leans === 'magic';
  const stats = read ? [
    { k: 'HP', v: read.hp },
    magic ? { k: 'Magic', v: read.magic } : { k: 'Attack', v: read.attack },
    { k: 'Defence', v: read.defence },
    { k: 'Initiative', v: read.speed },
  ] : [];
  const body = (
    <>
      <span class="pmember__face" aria-hidden="true">{f.face}</span>
      <span class="pmember__who">
        <b class="pmember__name">{f.name}</b>
        <small class="pmember__what">{f.what}</small>
        {row && style && (
          <span class="pmember__tags" aria-hidden="true">
            <span class={`pmember__tag is-${row}`}>{ROW_NAME[row]}</span>
            <span class="pmember__tag"><Glyph name={STYLE_GLYPH[style]} />{style}</span>
          </span>
        )}
      </span>
      <span class="pmember__power" aria-hidden="true"><Glyph name="power" /><b class="num">{f.power === null ? '?' : powerText(f.power)}</b></span>
      {f.e && <Glyph name="chevron" class="pmember__go" />}
      {stats.length > 0 && (
        <span class="pmember__stats" aria-hidden="true">
          {stats.map((t) => <span key={t.k} class="pmember__stat"><small>{t.k}</small><b class="num">{t.v}</b></span>)}
        </span>
      )}
    </>
  );
  const label = f.e
    ? `${f.name}, ${f.what}, in the ${ROW_NAME[row!]}, ${style}. Power ${powerText(f.power ?? 0)}. ${stats.map((t) => `${t.k} ${t.v}`).join(', ')}. Open its card.`
    : f.chosen ? `${f.name}, ${f.what}. Power ${f.power === null ? 'unknown' : powerText(f.power)}.` : `${f.what}, not yet identified.`;
  return (
    <li class={`pmember is-${f.kind} ${f.e || f.chosen ? '' : 'is-unknown'}`} style={`--i: ${i}`}>
      {f.e
        ? <button type="button" class="pmember__hit" data-foe={f.key} aria-label={label} onClick={() => { sfx.tap(); openCreature(f.e!.id, d); }}>{body}</button>
        : <span class="pmember__hit" role="group" aria-label={label}>{body}</span>}
    </li>
  );
}
