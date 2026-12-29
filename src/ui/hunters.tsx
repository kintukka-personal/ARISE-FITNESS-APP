/**
 * A hunter's face, by the attribute that leads them: a crested helm for Strength, a great helm for Vitality, a mask and
 * a scarf for Agility, a peaked hat for Intelligence, a drawn bow for Perception. The hunter's own is the System's blue;
 * another's is in the metal their name gives them, always the same, so two of one class are told apart.
 */
import type { Stat } from '@/core/types';
import { Art } from './art';

const METALS = 5;
const metalOf = (who: string) => [...who].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % METALS;

export function HunterFace({ lead = 'STR', size = 24, tone = 'you', who, class: cls }: { lead?: Stat; size?: number | string; tone?: 'you' | 'ally'; who?: string; class?: string }) {
  return <Art sheet="people" name={tone === 'you' ? `you-${lead}` : `ally-${lead}-${who ? metalOf(who) : 0}`} size={size} class={`hface is-${tone} ${cls ?? ''}`} />;
}
