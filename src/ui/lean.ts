/**
 * What answers the pointer. Where the pointer stands over a thing is written to it as `--mx` and `--my` (0 to 1, across and
 * down) and `--lx` and `--ly` (-1 to 1 from its middle), for its styles to light and tilt by (styles/alive.css). Nothing
 * renders: the styles alone move. A finger only marks where it pressed; still motion marks nothing.
 *
 * The four screens' own pieces spread `lean`. In the windows over them one listener does it for every card, tile and row
 * (`watchLean`): a new one joins by its class, in `TILES` or `ROWS`.
 */
import { reducedMotion } from './feedback';

const mark = (el: HTMLElement, e: PointerEvent, tilt: boolean) => {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
  const set = (k: string, v: number) => el.style.setProperty(k, v.toFixed(3));
  set('--mx', x); set('--my', y);
  if (tilt) { set('--lx', x * 2 - 1); set('--ly', y * 2 - 1); }
};
const settle = (el: HTMLElement) => { el.style.removeProperty('--lx'); el.style.removeProperty('--ly'); };

export const lean = {
  onPointerMove: (e: PointerEvent) => { if (e.pointerType === 'mouse' && !reducedMotion()) mark(e.currentTarget as HTMLElement, e, true); },
  onPointerDown: (e: PointerEvent) => { if (!reducedMotion()) mark(e.currentTarget as HTMLElement, e, e.pointerType === 'mouse'); },
  onPointerLeave: (e: PointerEvent) => settle(e.currentTarget as HTMLElement),
};

/** About as tall as wide: lit, edged in its own colour, tilted toward the pointer, its picture coming forward. */
const TILES = ['bchip', 'extile', 'mattile', 'costgrid__one', 'pslot', 'rostercard', 'roster__slot', 'st-slot', 'bagtab', 'bseal', 'markcard', 'setpiece', 'cx-cell', 'triad__sock', 'sgslot', 'ascfloor', 'bformation__me', 'bagkind', 'breward', 'rmat', 'haul__item', 'bagwheel__slot', 'rpay__one', 'gmap .gnode'];
/** Wide: lit and edged, its chevron stepping on. */
const ROWS = ['vcard', 'bprow', 'piecelink', 'bagrow', 'bagworn', 'setrow', 'gaterow', 'linerow', 'slotworn', 'slotrow', 'heldrow', 'pmember', 'pbonus', 'statrow', 'setguide', 'bpcard', 'stclimb__next', 'ascmarks', 'rtell__head', 'redswitch', 'kinchip', 'tstat', 'bdone', 'rchal__row', 'rmore', 'ghcard', 'stattable__row', 'sysfield.has-help', 'roster__row'];
const sel = (names: string[]) => names.map((n) => `.${n}`).join(',');
const [TILE, ROW] = [sel(TILES), sel(ROWS)];
const ANY = `${TILE},${ROW}`;

/** One listener for every window: what the pointer is over is marked, and what it has left settles. */
export function watchLean(): () => void {
  let on: HTMLElement | null = null;
  const over = (e: PointerEvent) => {
    if (reducedMotion()) return;
    const el = (e.target as Element | null)?.closest?.<HTMLElement>(ANY) ?? null;
    if (on && on !== el) settle(on);
    on = el;
    if (!el || el.matches(':disabled, .is-off')) return;
    if (!el.dataset.lean) el.dataset.lean = el.matches(TILE) ? 'tile' : 'row';
    mark(el, e, e.pointerType === 'mouse');
  };
  const move = (e: PointerEvent) => { if (e.pointerType === 'mouse') over(e); };
  const gone = () => { if (on) settle(on); on = null; };
  document.addEventListener('pointermove', move, { passive: true });
  document.addEventListener('pointerdown', over, { passive: true });
  document.documentElement.addEventListener('pointerleave', gone);
  return () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerdown', over); document.documentElement.removeEventListener('pointerleave', gone); };
}
