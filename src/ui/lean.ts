/**
 * A thing that leans toward the pointer. Spread `lean` on a button: where the pointer stands over it is written to it as
 * `--mx` and `--my` (0 to 1, across and down) and `--lx` and `--ly` (-1 to 1 from its middle), for its styles to light and
 * tilt by. Nothing renders: the styles alone move. A finger only marks where it pressed; still motion marks nothing.
 */
import { reducedMotion } from './feedback';

const mark = (e: PointerEvent, tilt: boolean) => {
  const el = e.currentTarget as HTMLElement;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
  const set = (k: string, v: number) => el.style.setProperty(k, v.toFixed(3));
  set('--mx', x); set('--my', y);
  if (tilt) { set('--lx', x * 2 - 1); set('--ly', y * 2 - 1); }
};

export const lean = {
  onPointerMove: (e: PointerEvent) => { if (e.pointerType === 'mouse' && !reducedMotion()) mark(e, true); },
  onPointerDown: (e: PointerEvent) => { if (!reducedMotion()) mark(e, e.pointerType === 'mouse'); },
  onPointerLeave: (e: PointerEvent) => { const st = (e.currentTarget as HTMLElement).style; st.removeProperty('--lx'); st.removeProperty('--ly'); },
};
