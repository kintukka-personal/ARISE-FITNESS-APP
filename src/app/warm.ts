import { board } from '@/core/gates';
import { dayKey } from '@/core/util';
import { warm } from '@/core/weigh';
import * as store from '@/store';

/**
 * Weighs the day's Gates (`core/weigh.ts`) a little at a time while the phone is idle, so a brief opens with it done.
 * What is left when a brief opens is finished there; the figure is the same either way.
 */
let going = false;
export function warmBoard() {
  if (going) return;
  going = true;
  const idle = (f: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(() => f(), { timeout: 1500 }) : setTimeout(f, 60));
  const day = dayKey();
  const gates = board(store.get(), day);
  const step = () => {
    while (gates.length && warm(gates[0], day, 2)) gates.shift();
    if (gates.length && day === dayKey()) idle(step); else going = false;
  };
  idle(step);
}
