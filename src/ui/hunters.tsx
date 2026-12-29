/**
 * A hunter's bust, by the attribute that leads them, as a creature has its portrait (`ui/portraits.tsx`): a crested
 * helm for Strength, a great helm for Vitality, a hood and mask for Agility, a peaked hood for Intelligence, a cowl and
 * a lens for Perception. Drawn on the same 24 grid, one body and its lit parts, in the colour it is set in.
 */
import type { Stat } from '@/core/types';

const SHOULDERS = 'M2.4 23C2.6 18.8 5.6 17 8.8 16.4L12 18.4L15.2 16.4C18.4 17 21.4 18.8 21.6 23Z';

const BUST: Record<Stat, { body: string[]; lit: string[] }> = {
  // A helm with a crest over it, open at the face.
  STR: {
    body: ['M12 1.2L13.6 4.2C17.2 4.8 19 7.4 18.8 10.8L18.2 14.6L15.4 17L14.6 12.8L12.7 11.6L12.7 9.4L16 9L12 7.4L8 9L11.3 9.4L11.3 11.6L9.4 12.8L8.6 17L5.8 14.6L5.2 10.8C5 7.4 6.8 4.8 10.4 4.2Z', SHOULDERS],
    lit: ['M8.8 9.9L11 10.4L10.7 11.2L9 11ZM15.2 9.9L13 10.4L13.3 11.2L15 11Z'],
  },
  // A great helm, shut, its visor a cross.
  VIT: {
    body: ['M5.6 5.4L12 2.2L18.4 5.4L18.8 14.8L12 18.6L5.2 14.8ZM7.2 9.2L7.2 10.8L11.2 10.8L11.2 15.4L12.8 15.4L12.8 10.8L16.8 10.8L16.8 9.2Z', SHOULDERS],
    lit: ['M8 9.6L10.8 9.6L10.8 10.4L8 10.4ZM13.2 9.6L16 9.6L16 10.4L13.2 10.4Z'],
  },
  // A hood drawn low, a mask to the eyes.
  AGI: {
    body: ['M12 1.6C16.8 2.2 19.6 6.2 19.4 11.4L18.4 16.8L15.8 18L16.4 11.6C15.8 8.8 14.2 7.6 12 7.4C9.8 7.6 8.2 8.8 7.6 11.6L8.2 18L5.6 16.8L4.6 11.4C4.4 6.2 7.2 2.2 12 1.6Z', 'M8.4 12.6L12 13.8L15.6 12.6L15 16.6L12 18.6L9 16.6Z', SHOULDERS],
    lit: ['M8.8 10.4L11.2 11.3L10.8 12.2L9 11.8ZM15.2 10.4L12.8 11.3L13.2 12.2L15 11.8Z'],
  },
  // A peaked hood, a stone burning at the brow.
  INT: {
    body: ['M13.4 0.8C14.2 3.4 18.8 6.4 19.4 12L18.8 17L16 18.2L16.2 12.6C15.6 10 14 8.8 12 8.8C10 8.8 8.4 10 7.8 12.6L8 18.2L5.2 17L4.6 12C4.8 6.8 9.4 4.6 13.4 0.8Z', SHOULDERS],
    lit: ['M12 5L13.3 6.8L12 8.6L10.7 6.8Z', 'M9 12.2L11.2 12.8L10.8 13.7L9.2 13.4ZM15 12.2L12.8 12.8L13.2 13.7L14.8 13.4Z'],
  },
  // A cowl, a lens over one eye.
  PER: {
    body: ['M12 2.2C16.6 2.4 19 5.8 19 10.4L18.4 16.4L15.8 17.8L16.2 13.6L7.8 13.6L8.2 17.8L5.6 16.4L5 10.4C5 5.8 7.4 2.4 12 2.2ZM7.6 9L7.6 12L16.4 12L16.4 9Z', 'M13.2 7.9a2.6 2.6 0 1 0 .01 0ZM13.2 9.1a1.4 1.4 0 1 1 -.01 0Z', SHOULDERS],
    lit: ['M13.2 9.5a1 1 0 1 0 .01 0Z', 'M8.4 10L10.2 10.3L10 11L8.5 10.9Z'],
  },
};

/** What tells one hunter of a class from another: a scar, a plume, a collar or a brow mark, by their name, always the same. */
const MARKS = [
  'M15.9 11.6L14.6 15.6L15.2 15.8L16.5 11.9Z',
'M8.2 11.8L9.4 15.6L8.8 15.8L7.6 12.1ZM9.8 12.4L10.4 15L9.9 15.2L9.2 12.7Z',
  'M4.4 17.6L8.2 14.8L9.6 18.4L12 20.4L14.4 18.4L15.8 14.8L19.6 17.6L12 23.6Z',
  'M11.3 3.6L12.7 3.6L12.4 7L11.6 7Z',
  'M2.2 19.4L5.4 14.4L7.4 16.4L4.8 20.4ZM21.8 19.4L18.6 14.4L16.6 16.4L19.2 20.4Z',
];
const markOf = (who: string) => [...who].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % MARKS.length;

export function HunterFace({ lead = 'STR', size = 24, tone = 'you', who, class: cls }: { lead?: Stat; size?: number | string; tone?: 'you' | 'ally'; who?: string; class?: string }) {
  const b = BUST[lead];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} class={`hface is-${tone} ${cls ?? ''}`} data-lead={lead} aria-hidden="true">
      <g class="hface__body">{b.body.map((d, i) => <path key={i} d={d} fill-rule="evenodd" />)}</g>
      {who && <path class="hface__mark" d={MARKS[markOf(who)]} />}
      <g class="hface__lit">{b.lit.map((d, i) => <path key={i} d={d} />)}</g>
    </svg>
  );
}
