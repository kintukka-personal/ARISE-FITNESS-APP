/**
 * Gear drawn as the thing it is, and the hunter wearing it: the art baked from one sculpt (`scripts/art/`), so the sword
 * in the bag is the sword in the hand. Three builds of every piece, by grade: leather and iron at E and D, plate at C
 * and B, black plate and horns at A and S, its trim and its stones in its rarity's colour.
 */
import type { GearDef, SlotKey } from '@/core/types';
import { equippedIn, defOf } from '@/core/gear';
import type { Save } from '@/core/types';
import LAYERS from '@/assets/gear/layers.json';
import sheet from '@/assets/gear/icons.webp';

const FIG = import.meta.glob<string>('../assets/gear/fig/*.webp', { eager: true, query: '?url', import: 'default' });

/** The sheet's columns, in the order `scripts/art/render.py` lays them; its rows are the rarities, E to S. */
const KINDS = ['sword', 'dagger', 'axe', 'club', 'shield', 'buckler', 'tome', 'focus', 'head', 'chest', 'hands', 'legs', 'feet', 'amulet', 'ring'] as const;
export type PicKind = (typeof KINDS)[number];
const RANKS = 'EDCBAS';

/** What a design is drawn as: a weapon and an off-hand by its name, everything else by its slot. */
export function picOf(d: Pick<GearDef, 'name' | 'slot'>): PicKind {
  if (d.slot === 'Weapon') return /axe|cleaver|reaper/i.test(d.name) ? 'axe' : /club|mace|hammer/i.test(d.name) ? 'club' : /dagger|fang|talon$|claw/i.test(d.name) ? 'dagger' : 'sword';
  if (d.slot === 'Off-Hand') return /buckler/i.test(d.name) ? 'buckler' : /tome/i.test(d.name) ? 'tome' : /focus/i.test(d.name) ? 'focus' : 'shield';
  return d.slot.toLowerCase() as PicKind;
}

/** A piece's picture, filling whatever holds it. */
export function GearPic({ kind, rank, class: cls = '' }: { kind: PicKind; rank: string; class?: string }) {
  return <span class={`gearpic ${cls}`} aria-hidden="true" style={picAt(kind, rank)} />;
}
const picAt = (kind: PicKind, rank: string) => `background-image: url(${sheet}); background-position: ${((KINDS.indexOf(kind) / (KINDS.length - 1)) * 100).toFixed(3)}% ${(Math.max(0, RANKS.indexOf(rank)) / 5) * 100}%`;
/** A piece's picture in its rarity's frame, for a System window's line, which is written and not built. */
export const gearPicHtml = (d: Pick<GearDef, 'name' | 'slot' | 'rank'>) => `<span class="art sysgot__art" data-rarity="${d.rank}" aria-hidden="true"><span class="gearpic" style="${picAt(picOf(d), d.rank)}"></span></span>`;

/** The part of the figure each slot answers for, on its 600 by 880 plan: what a finger lands on. */
const PART: Partial<Record<SlotKey, string>> = {
  head: 'M205 10H345V205H205Z', chest: 'M150 205H400L380 470H170Z', legs: 'M190 450H375L385 690H165Z', feet: 'M160 690H400V872H160Z',
  hands: 'M95 260L165 250L190 330L150 470L90 460ZM385 250L450 270L490 470L420 520L380 330Z', weapon: 'M415 500L470 480L590 860L520 870Z',
  offhand: 'M80 290L285 290L285 470L185 565L80 450Z', amulet: 'M258 215H318V285H258Z',
};
/** Back to front. The hands go over the grip they close on, and what is held at the front goes last. */
const ORDER: SlotKey[] = ['legs', 'feet', 'chest', 'head', 'hands', 'amulet', 'weapon', 'offhand'];

/** A light kept to the hunter and what they wear: every layer's own picture, laid where the layer is, as one mask. */
function gleamOn(names: string[]): string {
  const at = names.map((n) => (LAYERS as unknown as Record<string, number[]>)[n]);
  const list = (f: (b: number[], i: number) => string) => at.map(f).join(',');
  const along = (from: number, size: number) => (size >= 100 ? 0 : (from / (100 - size)) * 100).toFixed(2);
  const image = list((_, i) => `url(${FIG[`../assets/gear/fig/${names[i]}.webp`]})`);
  const size = list((b) => `${b[2]}% ${b[3]}%`), place = list((b) => `${along(b[0], b[2])}% ${along(b[1], b[3])}%`);
  return `-webkit-mask-image:${image};mask-image:${image};-webkit-mask-size:${size};mask-size:${size};-webkit-mask-position:${place};mask-position:${place};-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat`;
}

/**
 * The hunter, standing in what is worn. `hot` lights one slot's part; `onPick` makes each part a button of the pointer's
 * (the slots beside the figure are the keyboard's way in). A ring is too small to see and is left to its slot.
 */
export function HunterFigure({ s, hot = null, onHot, onPick, alive }: { s: Save; /** It breathes, its cape stirs, and now and then a light runs over what it wears. */ alive?: boolean; hot?: SlotKey | null; onHot?: (k: SlotKey | null) => void; onPick?: (k: SlotKey) => void }) {
  const worn = (k: SlotKey) => defOf(equippedIn(s, k));
  const shown: string[] = [];
  const layer = (name: string, slot?: SlotKey) => {
    const at = (LAYERS as unknown as Record<string, number[]>)[name];
    const src = FIG[`../assets/gear/fig/${name}.webp`];
    if (!at || !src) return null;
    shown.push(name);
    return <img key={name} src={src} alt="" decoding="async" draggable={false} class={`fig__l ${name.startsWith('cape') ? 'is-cape' : ''} ${slot && hot === slot ? 'is-hot' : ''}`} data-layer={slot} style={`left: ${at[0]}%; top: ${at[1]}%; width: ${at[2]}%; height: ${at[3]}%`} />;
  };
  const chest = worn('chest');
  return (
    <span class={`fig ${alive ? 'is-alive' : ''}`}>
      <span class="fig__floor" />
      <span class="fig__body">
        {chest && 'AS'.includes(chest.rank) && layer(`cape-${chest.rank}`)}
        {layer(worn('head') ? 'body-helm' : 'body')}
        {ORDER.map((k) => { const d = worn(k); return d && layer(`${picOf(d)}-${d.rank}`, k); })}
        {alive && <span class="fig__gleam" style={gleamOn(shown)}><i /></span>}
        {onPick && (
          <svg viewBox="0 0 600 880" class="fig__hit">
            {[...ORDER].map((k) => PART[k] && <path key={k} d={PART[k]} class="av" data-slot={k} onPointerEnter={() => onHot?.(k)} onPointerLeave={() => onHot?.(null)} onClick={() => onPick(k)} />)}
          </svg>
        )}
      </span>
    </span>
  );
}
