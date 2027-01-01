/**
 * The Forge's pieces of screen: a material's art (an ingot in its rarity's colour, a hide, a bone, a
 * mana core, a trophy, the Ember), a material and its count, a bundle of them, and a recipe's
 * materials as held over needed, green when there is enough and red when there is not. A material
 * tapped there, or in the Forge's Materials, is tracked: it carries an anvil, and so does every Gate
 * on the board that leaves it.
 */
import * as forge from '@/core/forge';
import type { Save } from '@/core/types';
import { group } from '@/core/util';
import { sfx } from '@/audio/audio';
import * as store from '@/store';
import { buzz } from './feedback';
import { Art } from './art';
import { Glyph } from './icons';
import { toast } from './overlays';

/** The picture of a material: an alloy's by its rank, a part's own, the trophy, the Ember. */
const goodOf = (id: string, m = forge.materialById(id)) => (m?.kind === 'part' ? id.replace('part-', '') : m?.kind === 'trophy' ? 'trophy' : m?.kind === 'ember' ? 'ember' : `alloy-${m?.rank ?? 'E'}`);

/** A material, drawn. */
export function MatArt({ id, size = 40 }: { id: string; size?: number }) {
  const m = forge.materialById(id);
  return (
    <span class={`matart is-${m?.kind ?? 'alloy'}`} data-rarity={m?.rank} style={{ width: `${size}px`, height: `${size}px` }} title={m?.name} aria-hidden="true">
      <Art sheet="goods" name={goodOf(id, m)} class="matart__art" />
    </span>
  );
}

/** A material with how many: `Monster Bone +3` for what was gained, `Monster Bone 41` for what is held. */
export function MatChip({ id, n, gain, size = 22 }: { id: string; n: number; gain?: boolean; size?: number }) {
  const m = forge.materialById(id);
  return (
    <span class="matchip" data-rarity={m?.rank}>
      <MatArt id={id} size={size} />
      <span class="matchip__name">{m?.name ?? id}</span>
      <b class={`num ${gain ? 'grant' : ''}`}>{gain ? '+' : ''}{group(n)}</b>
    </span>
  );
}

/** Materials in the order the Forge lists them: alloys by rarity, then parts, trophies and the Ember. */
export function ordered(b: forge.Bundle): [string, number][] {
  const order = forge.allMaterials().map((m) => m.id);
  return Object.entries(b).filter(([, n]) => n > 0).sort(([a], [z]) => order.indexOf(a) - order.indexOf(z));
}

/** A bundle of materials, as chips. */
export function MatList({ b, gain }: { b: forge.Bundle; gain?: boolean }) {
  const list = ordered(b);
  if (!list.length) return null;
  return <span class="matlist">{list.map(([id, n]) => <MatChip key={id} id={id} n={n} gain={gain} />)}</span>;
}

/** A bundle in words, for a toast or a System line: `Iron Scrap +3, Monster Hide +1`. */
export const bundleText = (b: forge.Bundle) => ordered(b).map(([id, n]) => `${forge.materialById(id)?.name ?? id} +${n}`).join(', ');

/** Tag a material to find, or untag it: the board marks the Gates that leave it. */
export function track(id: string) {
  const on = store.update((x) => forge.toggleTrack(x, id));
  sfx.tap();
  buzz(on ? [10, 20, 14] : 8);
  toast(`${on ? 'Tracking' : 'No longer tracking'}: ${forge.materialById(id)?.name ?? id}`, on ? 'good' : 'xp');
}

/** The mark a tracked material carries, and every Gate that leaves it. */
export function TrackMark({ class: cls }: { class?: string }) {
  return <span class={`trackmark ${cls ?? ''}`} aria-hidden="true"><Glyph name="forge" /></span>;
}

/**
 * A cost's materials, a tile to each, held over needed. A tile tapped tags its material to find, and
 * carries the anvil while it is.
 */
export function CostGrid({ s, c }: { s: Save; c: forge.Cost }) {
  return (
    <div class="costgrid">
      {forge.lines(s, c).map((x) => {
        const m = forge.materialById(x.id);
        const ok = x.have >= x.need;
        const on = forge.isTracked(s, x.id);
        return (
          <button type="button" key={x.id} class={`sysbox costgrid__one ${ok ? 'is-ok' : 'is-short'} ${on ? 'is-tracked' : ''}`} data-tier={m?.rank} aria-pressed={on}
            aria-label={`${m?.name}: ${x.have} of ${x.need}${on ? ', tracked' : ''}. Tap to ${on ? 'stop tracking' : 'track'}.`} onClick={() => track(x.id)}>
            {on && <TrackMark class="costgrid__track" />}
            <MatArt id={x.id} size={34} />
            <small class="costgrid__name">{m?.name}</small>
            <b class="num">{group(x.have)}<span>/{x.need}</span></b>
            <i class="costgrid__fill" aria-hidden="true"><i style={`width: ${Math.min(100, (x.have / Math.max(1, x.need)) * 100)}%`} /></i>
          </button>
        );
      })}
    </div>
  );
}
