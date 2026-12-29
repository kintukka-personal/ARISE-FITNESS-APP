/**
 * The Seals' art, shared by the brief and the Daily Rift: a seal pressed in wax, and the rows a Rift's
 * modifiers are read in. Each seal is embossed with its own sign, so it is told apart from the others at a
 * glance, and a modifier is read as one row: its seal, its name, and its rule beside them, after Monster
 * Train's mutators and Hades' Pact of Punishment.
 */
import { SEALS, type SealId } from '@/data/seals';
import type { JSX } from 'preact';
import { Art } from './art';

/**
 * A Seal pressed in wax: a scalloped disc, its rim embossed, and at its heart the Seal's sign (`id`), or a
 * keyhole for a seal not named. Its colour is the wax's.
 */
export const SealArt = ({ size = 24, class: cls, style, id }: { size?: number; class?: string; style?: JSX.CSSProperties; id?: SealId }) => (
  <Art name={`seal-${id ?? 'any'}`} size={size} class={`sealart ${cls ?? ''}`} style={style} />
);

/**
 * A run's modifiers, a row to each: its seal with its sign, its name, and its rule under the name, so each
 * rule reads as its own seal's. `compact` sets the rule beside the name, for a card.
 */
export function ModRows({ mods, compact = false, size = 34 }: { mods: readonly SealId[]; compact?: boolean; size?: number }) {
  return (
    <ul class={`modrows ${compact ? 'is-compact' : ''}`}>
      {mods.map((id, i) => (
        <li key={id} class="modrow" style={`--i: ${i}`} aria-label={`${SEALS[id].name}: ${SEALS[id].rule}`}>
          <SealArt id={id} size={size} class="is-on" />
          <span class="modrow__text">
            <b>{SEALS[id].name}</b>
            <small>{SEALS[id].rule}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}
