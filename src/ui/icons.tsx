/**
 * The plain signs: one outline to a name on a 24-unit grid (`glyphdata.ts`, written by scripts/art/glyphs.py), drawn in
 * the colour of the line they stand in. Where an icon is a picture of its own rather than a sign beside words, it is an
 * `Art` (`ui/art.tsx`), or `Icon` below: the same shape, painted.
 */
import { Art, painted } from './art';
import { GLYPHS } from './glyphdata';


export const STAT_ICON: Record<string, string> = { STR: 'fist', AGI: 'dash', PER: 'eye', VIT: 'heart', INT: 'brain' };

/** Each skill's own glyph, by its name: on the action wheel, in the skill slots and on the skill's card. Strike wears the Weapon, Guard the shield. */
export const SKILL_GLYPH: Record<string, string> = {
  'Hammerblow': 'hammer', 'Rend': 'claws', 'Sundering Arc': 'sunder', 'Skullsplitter': 'skullsplit', 'Dread Roar': 'maw', 'Cataclysm': 'burst', "Titan's Fall": 'titanfall',
  'Shield Blow': 'buckler', 'Shoulder Charge': 'charge', 'Shieldwall': 'shieldwall', 'Iron Retort': 'mace', 'Challenge': 'challenge', 'Unyielding Advance': 'advance', 'Earthshaker': 'quake',
  'Quick Cut': 'dagger', 'Venom Edge': 'venom', 'Bladestorm': 'bladestorm', 'Hamstring': 'hamstring', 'Smoke Veil': 'smoke', 'Afterimage': 'afterimage', 'Thousand Cuts': 'cuts',
  'Mana Bolt': 'spark', 'Frost Needle': 'frost', 'Hex': 'hex', 'Flame Lash': 'lash', 'Renewal': 'sprout', 'Mindbreak': 'mindbreak', 'Starfall': 'starfall',
  'Precise Shot': 'arrow', 'Pinning Shot': 'pin', 'Weak Point': 'weakpoint', 'Scatter Shot': 'scatter', "Hunter's Mark": 'marks', 'Killing Sight': 'sight', 'Execution': 'axe',
};

/** What each throwable wears, on the action wheel, in the bag and at the Exchange: a throw's id to its glyph. */
export const THROW_GLYPH: Record<string, string> = { flash: 'flash', cord: 'cord', ember: 'fireflask' };

/** A glyph's path, if one of that name is drawn. */
export const glyphPath = (name: string): string | undefined => GLYPHS[name];

export function Glyph({ name, size, class: cls }: { name: string; size?: number; class?: string }) {
  return (
    <svg viewBox="0 0 24 24" class={`ico ${cls ?? ''}`} width={size} height={size} aria-hidden="true">
      <path d={GLYPHS[name] ?? name} />
    </svg>
  );
}

/** The names whose picture is the thing itself, from the goods: `good:<name>` asks for any of them. */
const GOODS: Record<string, string> = { potion: 'hp', blueprint: 'blueprint', survey: 'survey', flash: 'flash', cord: 'cord', fireflask: 'fireflask', ingot: 'alloy-D', bone: 'bone', core: 'core', trophy: 'trophy', ember: 'ember' };

/** Power's mark, wherever power is a figure: two crossed swords, red on every screen (the owner's call). */
export const PowerMark = () => <Glyph name="power" class="ico--power" />;

/**
 * A label's sign: what something is (a trait, a family, a status, a passive), or where a tab or a window leads.
 * Flat and white whatever shape it shares with a picture, so the pictures are what the eye goes to (the owner's call).
 */
export function Sign({ name, size, class: cls }: { name: string; size?: number; class?: string }) {
  const at = name.startsWith('good:') ? name.slice(5) : name;
  return GLYPHS[at] ? <Glyph name={at} size={size} class={`sign ${cls ?? ''}`} /> : <Icon name={name} size={size} class={cls} />;
}

/** A mark as a picture, where it is painted; as its plain sign where it is not. */
export function Icon({ name, size, class: cls }: { name: string; size?: number; class?: string }) {
  const good = name.startsWith('good:') ? name.slice(5) : GOODS[name];
  if (good) return <Art sheet="goods" name={good} size={size} class={`ico is-good ${cls ?? ''}`} />;
  return painted(name) || painted(name, 'gifts') ? <Art sheet={painted(name) ? 'marks' : 'gifts'} name={name} size={size} class={`ico ${cls ?? ''}`} /> : <Glyph name={name} size={size} class={cls} />;
}

/** A Mana Shard, the money of every price. */
export const Shard = ({ size = 16 }: { size?: number }) => <Art sheet="goods" name="shard" size={Math.round(size * 1.3)} class="shard" style={{ margin: `${-Math.round(size * 0.15)}px` }} />;

/** Ryn Valcorde. */
export const CoachPortrait = ({ size = 44 }: { size?: number }) => <Art sheet="people" name="ryn" size={size} class="portrait" />;

export function SystemMark({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} class="sysmark" aria-hidden="true">
      <path d="M12 1.5 21.5 7v10L12 22.5 2.5 17V7z" fill="none" stroke="currentColor" stroke-width="1.4" />
      <path d="M12 6.5 16.5 15h-9z" fill="currentColor" />
    </svg>
  );
}

// ------------------------------------------------------------------ rank sigils: an engraved plate per grade

/** The plate's outline and each grade's rune, in the 24-unit box. The Arrival draws them on its canvas. */
export const PLATE_FRAME = 'M7 2.5h10l4.5 4.5v10L17 21.5H7L2.5 17v-10z';
export const RUNE: Record<string, string> = {
  E: 'M8.4 6.5V17.5M8.4 6.5h6.8M8.4 12h5.2M8.4 17.5h6.8',
  D: 'M8.4 6.5V17.5M8.4 6.5h4.3l3.3 3.3v4.4l-3.3 3.3H8.4',
  C: 'M15.6 8.6 13.5 6.5H10L7.9 8.6v6.8L10 17.5h3.5l2.1-2.1',
  B: 'M8.4 6.5V17.5M8.4 6.5h4.6l2.2 2.2v1.6l-1.8 1.7H8.4M13.4 12l2.2 2.1v1.2l-2.2 2.2H8.4',
  A: 'M7.6 17.5 12 6.5l4.4 11M9.6 13.8h4.8',
  S: 'M15.7 8.3 13.6 6.5h-3.4L8.1 8.6v1.7l1.9 1.6h4.3l1.7 1.7v1.8l-2.1 1.9h-3.6l-2.1-1.8',
  N: 'M4.6 12 8 8.6 11.4 12 8 15.4zM12.6 12 16 8.6 19.4 12 16 15.4z',
};
const PLATE: Record<string, [number, boolean, boolean, boolean, boolean, boolean]> = {
  // nodes, inner, spurs, outer, star, halo
  E: [0, false, false, false, false, false], D: [4, false, false, false, false, false],
  C: [4, true, false, false, false, false], B: [4, true, true, false, false, false],
  A: [8, true, true, true, false, false], S: [8, true, true, true, true, false], N: [8, true, true, true, true, true],
};
const node = (x: number, y: number, r: number) => `M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z`;

/** One grade's plate as path data in the 24-unit box: what the cinematics draw on their canvas. */
export interface PlateParts { frame: string; outer?: string; inner?: string; nodes?: string; spurs?: string; rays?: string; halo: boolean; rune: string }

export function plateParts(rank: string): PlateParts {
  const [nodes, inner, spurs, outer, star, halo] = PLATE[rank] ?? PLATE.E;
  const r = star ? 2.3 : 1.7;
  let nd = nodes ? node(12, 2.5, r) + node(12, 21.5, r) + node(2.5, 12, r) + node(21.5, 12, r) : '';
  if (nodes > 4) nd += node(5.2, 5.2, 1.3) + node(18.8, 5.2, 1.3) + node(5.2, 18.8, 1.3) + node(18.8, 18.8, 1.3);
  return {
    frame: PLATE_FRAME,
    outer: outer ? 'M6.4 1h11.2l5.4 5.4v11.2L17.6 23H6.4L1 17.6V6.4z' : undefined,
    inner: inner ? 'M8 5h8l3 3v8l-3 3H8l-3-3V8z' : undefined,
    nodes: nd || undefined,
    spurs: spurs ? 'M4.6 8.2 8.2 4.6M15.8 4.6l3.6 3.6M19.4 15.8l-3.6 3.6M8.2 19.4l-3.6-3.6' : undefined,
    rays: star ? 'M12 0v2M12 22v2M0 12h2M22 12h2' : undefined,
    halo,
    rune: RUNE[rank] ?? RUNE.E,
  };
}

/** A grade's plate: its letter struck on a cut of steel, more to it the higher the grade. */
export const Sigil = ({ rank, size = 40 }: { rank: string; size?: number }) => <Art sheet="plates" name={`rank-${rank}`} size={size} class="sigil" label={rank === 'N' ? 'Sovereign' : `${rank}-Rank`} />;
