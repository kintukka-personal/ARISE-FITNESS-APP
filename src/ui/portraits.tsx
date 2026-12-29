/**
 * A creature's face: every creature of the game has one of its own, painted in its family's colour with its eyes lit,
 * and again as the Shadow it rises as. One not met yet is a dark shape with a question burning where its face would be.
 */
import { CHOSEN } from '@/data/ascension';
import { enemyById } from '@/core/gates';
import { Art, painted } from './art';

/** The picture a creature is drawn by. A Chosen's id carries its round (`CHO-<round>-<grade>`), and the rounds come again. */
export const faceOf = (id: string): string | undefined => {
  const round = /^CHO-(\d+)-/.exec(id)?.[1];
  const name = round ? `CHO-${((Number(round) - 1) % CHOSEN.length) + 1}` : id;
  return painted(name, 'foes') ? name : undefined;
};

type Tone = 'foe' | 'red' | 'shadow';
export function Portrait({ id, size = 24, tone = 'foe', class: cls }: { id: string; size?: number | string; tone?: Tone; class?: string }) {
  const name = faceOf(id);
  return name ? <Art sheet={tone === 'shadow' ? 'shades' : 'foes'} name={name} size={size} class={`cface is-${tone} ${cls ?? ''}`} label={enemyById(id)?.name ?? name} /> : null;
}

/** A creature nobody has met yet: one of the pack, a Gatekeeper or a boss. */
export const Unknown = ({ kind = 'foe', size = 24, class: cls }: { kind?: 'foe' | 'elite' | 'boss'; size?: number | string; class?: string }) => (
  <Art sheet="foes" name={kind === 'foe' ? 'unknown' : `unknown-${kind}`} size={size} class={`cface is-unknown ${cls ?? ''}`} />
);
