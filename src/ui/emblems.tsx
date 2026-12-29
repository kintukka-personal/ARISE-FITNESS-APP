/**
 * What a creature's family is, and what a Shadow has become. Every family has a mark of its own (`FamilyGlyph`), the
 * sign of its Kin. A Shadow's badge (`ShadowEmblem`) carries its creature's face as the Shadow it rose as, with the
 * insignia of its rank under it: chevrons, after an army's, one for Bound, then two and three, and a rocker under three
 * for Ascendant. The promotion's cinematic draws the badge on its canvas from paths (`emblemParts`, read by
 * `ui/arrival.ts`), the family's mark in the face's place.
 */
import { SHADOW_RANKS } from '@/data/shadows';
import { glyphPath, Sign } from './icons';
import { Portrait } from './portraits';

/** A family's mark, as path data. */
export const familyPath = (family: string) => glyphPath(`fam-${family}`) ?? glyphPath('unknown')!;

/** A chevron band, filled: its point at `y`, two units thick. */
const chev = (y: number) => `M5 ${y + 4.5} 12 ${y}l7 ${4.5}v2.1L12 ${y + 2.1}l-7 ${4.5}z`;
/** Each Shadow rank's insignia, filled. */
export const INSIGNIA: string[] = [
  chev(8.6),
  chev(6.6) + chev(11),
  chev(4.6) + chev(9) + chev(13.4),
  chev(3) + chev(7.4) + chev(11.8) + 'M4.6 17.4c4.6 3.6 10.2 3.6 14.8 0v2.2c-4.6 3.6-10.2 3.6-14.8 0z',
];
export const insigniaPath = (rank: number) => INSIGNIA[Math.max(0, Math.min(INSIGNIA.length - 1, rank))];

/** The Shadow badge: a shield, the family glyph with its shadow, and the rank's insignia under them. */
export const SHIELD = 'M12 1.6 20.6 4.9v6.9c0 5.4-3.6 9.2-8.6 10.7-5-1.5-8.6-5.3-8.6-10.7V4.9z';
/** Where the parts sit on the shield, as [scale, x, y]: the glyph, its shadow, and the insignia. */
export const PLACE = { glyph: [0.48, 6.24, 2.3], echo: [0.48, 7.1, 1.5], insignia: [0.34, 7.92, 13.9] } as const;
const at = ([k, x, y]: readonly [number, number, number]) => `translate(${x} ${y}) scale(${k})`;

export interface EmblemParts { frame: string; glyph: string; insignia: string }
/** A badge's parts as paths, for the promotion's canvas: the shield, the family's mark and the rank's insignia. */
export const emblemParts = (family: string, rank: number): EmblemParts => ({ frame: SHIELD, glyph: familyPath(family), insignia: insigniaPath(rank) });

/** A creature's family, alone. */
export const FamilyGlyph = ({ family, size = 24, class: cls }: { family: string; size?: number; class?: string }) => (
  <span class="famsign" role="img" aria-label={family}><Sign name={glyphPath(`fam-${family}`) ? `fam-${family}` : 'unknown'} size={size} class={`famglyph ${cls ?? ''}`} /></span>
);

/** A rank's insignia, alone. */
export function Insignia({ rank, size = 20, class: cls }: { rank: number; size?: number; class?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} class={`insignia ${cls ?? ''}`} data-rank={rank} role="img" aria-label={`${SHADOW_RANKS[rank]?.name ?? ''} Rank`}>
      <path d={insigniaPath(rank)} />
    </svg>
  );
}

/** A Shadow's badge: what it was, the Shadow it is, and its rank. `id` is its creature, whose face it carries. */
export function ShadowEmblem({ family, rank, id, size = 48, class: cls }: { family: string; rank: number; id: string; size?: number; class?: string }) {
  return (
    <span class={`emblem ${cls ?? ''}`} data-rank={rank} role="img" aria-label={`${family}, ${SHADOW_RANKS[rank]?.name ?? ''} Rank`} style={{ width: `${size}px`, height: `${size}px` }}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path class="emblem__shield" d={SHIELD} />
        <path class="emblem__insignia" d={insigniaPath(rank)} transform={at(PLACE.insignia)} />
      </svg>
      <Portrait id={id} tone="shadow" size="66%" class="emblem__face" />
    </span>
  );
}
