import type { GearDef } from '@/core/types';
import { gearPicHtml } from './gearpic';
import { tag } from './system';

/**
 * `You have acquired`, then each piece or blueprint on a line of its own beside its picture. A list takes no full stop. A
 * blueprint opens at a tap.
 */
export const acquired = (got: { def: GearDef; blueprint?: boolean }[]) => (got.length ? ['You have acquired', ...got.map(({ def, blueprint }) => {
  const line = `${gearPicHtml(def)}<span>${tag(`${blueprint ? 'Blueprint: ' : ''}${def.name}`, 'Item')}</span>`;
  return blueprint ? `<button type="button" class="syslink sysgot" data-blueprint="${def.id}">${line}</button>` : `<span class="sysgot">${line}</span>`;
})] : []);
