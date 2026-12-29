/**
 * A cache or a vault, shut until the hunter opens it: the room's emblem, a button. A tap rattles it, and
 * it opens: a chest's lid lifts and light comes up out of it; a vault's dial spins and its door swings
 * wide on the light behind it. What it held is already banked (`raid.choose`); opening only shows it.
 */
import { sfx } from '@/audio/audio';
import { Art } from './art';
import { buzz } from './feedback';

export type CacheStage = 'shut' | 'opening' | 'open';

/** How long the rattle runs before the lid or door gives, in milliseconds. */
export const OPEN_MS = { treasure: 420, vault: 620 } as const;

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Open it: the rattle, then the opening, then `done` once what it held can show. */
export function openCache(kind: 'treasure' | 'vault', set: (s: CacheStage) => void) {
  if (reduced()) { set('open'); sfx.success(); return; }
  set('opening');
  sfx.lockCatch(1, 2);
  buzz(14);
  setTimeout(() => {
    set('open');
    if (kind === 'vault') sfx.sealed(); else { sfx.lockCatch(2, 2); sfx.success(); }
    buzz([18, 30, 40]);
  }, OPEN_MS[kind]);
}

/** The box itself: shut, and open on its light, one laid over the other so it can swing from one to the other. */
const Box = ({ name }: { name: 'chest' | 'vault' }) => (
  <span class="cachebox" aria-hidden="true">
    <i class="cachebox__beam" />
    <Art sheet="goods" name={name} class="cachebox__shut" />
    <Art sheet="goods" name={`${name}-open`} class="cachebox__open" />
  </span>
);

/** The emblem of a cache or a vault: shut, a button that opens it; open, what it was. */
export function CacheEmblem({ kind, stage, onOpen }: { kind: 'treasure' | 'vault'; stage: CacheStage; onOpen: () => void }) {
  const name = kind === 'vault' ? 'vault' : 'cache';
  const art = <Box name={kind === 'vault' ? 'vault' : 'chest'} />;
  if (stage === 'shut') {
    return (
      <button type="button" class="nodepanel__emblem cacheemblem is-shut" aria-label={`Open the ${name}`} onClick={onOpen}>{art}</button>
    );
  }
  return <span class={`nodepanel__emblem cacheemblem is-${stage}`} aria-hidden="true">{art}</span>;
}
