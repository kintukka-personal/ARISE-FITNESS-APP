/**
 * The marks of what holds a unit in a fight: a creature's habits (`data/tricks.ts`), its own for good, and the
 * statuses (`STATUS` in `core/combat.ts`), each laid on for a time. One picture to an effect, told apart at a glance at
 * fourteen pixels by its shape and its colour, drawn alone with no frame (the owner's call: a frame round it set it
 * oddly on the card).
 */
import type { TrickId } from '@/data/tricks';
import { Art, painted } from './art';

/** Whether a status is drawn. */
export const hasStatusMark = (name: string) => painted(`st-${name}`);

/** A habit's mark. */
export function HabitMark({ id, size = 15 }: { id: TrickId; size?: number }) {
  return <span class={`fxhabit fxhabit--${id}`} style={`--fx: ${size}px`}><Art name={`hb-${id}`} class="fxmark" /></span>;
}

/** A status's mark, at its tag's head. */
export const StatusMark = ({ name, size = 13 }: { name: string; size?: number }) => (hasStatusMark(name) ? <Art name={`st-${name}`} size={size} class="fxmark fxmark--status" /> : null);
