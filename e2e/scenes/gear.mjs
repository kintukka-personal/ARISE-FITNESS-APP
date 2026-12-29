/** Equipment and the bag: the figure, its slots and sets, every kind held, an item's card, Select and the Sets. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 10;

export async function run(ctx) {
  const { phone, settle, snap, close, nav, scrollSheet } = ctx;
  const page = await phone(fixture('veteran'));

  await nav('inventory');
  // Equipment: the score over the hunter, a square to each of the ten slots around the figure, the sets worn and the loadouts as rows.
  await page.locator('[data-hub="equipment"]').click(); await settle();
  if ((await page.locator('.sheet.is-top .pslot').count()) !== 10) throw new Error('THE FIGURE DOES NOT HAVE TEN SLOTS');
  if (!(await page.locator('.sheet.is-top .gearhead__score b').count())) throw new Error('EQUIPMENT SHOWS NO SCORE');
  // Every piece worn is on the figure, but the rings, which are too small to see, and all of it has loaded.
  const drawn = await page.locator('.sheet.is-top .fig__l[data-layer]').evaluateAll((els) => els.filter((e) => e.complete && e.naturalWidth > 0).length);
  const worn = await page.locator('.sheet.is-top .pslot.is-filled:not([aria-label^="Ring"])').count();
  if (!drawn || drawn !== worn) throw new Error(`THE FIGURE WEARS ${drawn} OF ${worn} PIECES`);
  if ((await page.locator('.sheet.is-top .loadrow').count()) !== 3) throw new Error('EQUIPMENT DOES NOT SHOW THREE LOADOUTS');
  await snap('equipment');
  // The figure answers as the slots do: a part pointed at lights its slot, and a tap opens the slot.
  {
    const chest = page.locator('.sheet.is-top .paperdoll__fig .av[data-slot="chest"]').first();
    const at = { x: 78, y: 12 };
    await chest.hover({ position: at });
    await page.waitForSelector('.sheet.is-top .pslot.is-hot[aria-label^="Chest"]', { timeout: 3000 }).catch(() => { throw new Error('A PART OF THE FIGURE POINTED AT DOES NOT LIGHT ITS SLOT'); });
    await snap('equipment-hover');
    await chest.click({ position: at }); await settle();
    if (!(await page.locator('.sheet.is-top .syshead__title', { hasText: 'Chest' }).count())) throw new Error('A PART OF THE FIGURE TAPPED DOES NOT OPEN ITS SLOT');
    await close();
  }
  await scrollSheet('foot'); await snap('equipment-2');
  // A set worn opens its own window.
  if (await page.locator('.sheet.is-top .setrow').count()) {
    await page.locator('.sheet.is-top .setrow').first().click(); await settle();
    if (!(await page.locator('.sheet.is-top .setcard').count())) throw new Error('A SET WORN DID NOT OPEN ITS WINDOW');
    await snap('equipment-set'); await close();
  }
  // A slot opens its own window: what is worn there, and every piece held that fits, with what it gains or loses.
  await page.locator('.sheet.is-top .pslot[aria-label^="Ring I:"]').first().click(); await settle();
  if (!(await page.locator('.sheet.is-top .slotworn').count())) throw new Error('A SLOT WINDOW SHOWS NOTHING WORN');
  await snap('equipment-slot');
  await close(); await close();
  // The bag: what is carried and not worn, by what it is for.
  await page.locator('[data-hub="inventory"]').click(); await snap('bag-gear');
  if (!(await page.locator('.sheet.is-top .syshead__title', { hasText: 'Item Bag' }).count())) throw new Error('THE BAG IS NOT NAMED ITEM BAG');
  for (const t of ['Gear', 'Supplies', 'Materials', 'Sets']) if (!(await page.locator('.sheet.is-top .bagtab', { hasText: t }).count())) throw new Error(`THE BAG HAS NO ${t} TAB`);
  if (await page.locator('.sheet.is-top .bagrow[aria-label*=", worn"]').count()) throw new Error('THE BAG LISTS WHAT IS WORN');
  // The kinds are a rail that scrolls under the thumb; the bag itself never does.
  if (await page.locator('.sheet.is-top .sheet__body').evaluate((el) => el.scrollWidth > el.clientWidth + 1)) throw new Error('THE BAG SCROLLS SIDEWAYS');
  // A row opens the piece's card; Equip wears it there and then, and it leaves the bag for what it took the place of.
  await page.locator('.bagrow__open').first().click(); await snap('item');
  await scrollSheet('foot'); await snap('item-2'); await close();
  const before = await page.locator('.bagtab', { hasText: 'Gear' }).locator('small').innerText();
  const first = await page.locator('.bagrow__open').first().getAttribute('aria-label');
  await page.locator('.bagrow > .btn').first().click(); await settle();
  if ((await page.locator('.bagtab', { hasText: 'Gear' }).locator('small').innerText()) !== before) throw new Error('EQUIPPING FROM THE BAG LOST A PIECE');
  if ((await page.locator('.bagrow__open').first().getAttribute('aria-label')) === first) throw new Error('A PIECE EQUIPPED STAYED IN THE BAG');
  // Recycle: the rarity cells pick every piece that can go, and the bar counts what they would give back, in materials.
  await page.locator('.bagtools__pick').click(); await settle();
  const cell = page.locator('.qsel__cell:not([disabled])').first();
  await cell.click(); await settle();
  if (!(await page.locator('.bagrow.is-picked').count()) || !(await page.locator('.bagbar .matchip').count())) throw new Error('RECYCLE PICKS NOTHING, OR DOES NOT COUNT MATERIALS');
  await snap('bag-recycle');
  await cell.click(); await settle();
  if (await page.locator('.bagrow.is-picked').count()) throw new Error('A CELL TAPPED AGAIN LEFT ITS PIECES PICKED');
  await page.locator('.bagtools__pick').click(); await settle();
  await page.locator('.bagtab', { hasText: 'Supplies' }).click(); await snap('bag-supplies');
  if ((await page.locator('.bagrow.is-supply').count()) !== 7) throw new Error('THE SUPPLIES ARE NOT ALL LISTED');
  await page.locator('.bagtab', { hasText: 'Materials' }).click(); await page.locator('.mattile').first().click(); await snap('bag-materials');
  await page.locator('.bagtab', { hasText: 'Sets' }).click(); await snap('bag-sets');
  if (!(await page.locator('.sheet.is-top .codexrow').count())) throw new Error('THE SETS VIEW HAS NO ROWS');
  // A 4-piece's blessing is named on one line, never squeezed into a box a letter wide.
  if (await page.locator('.sheet.is-top .settiers__boon b').evaluateAll((els) => els.some((e) => e.getBoundingClientRect().height > 30))) throw new Error('A SET BLESSING NAME IS SQUEEZED');
  await page.locator('.sheet.is-top .codexrow').first().click(); await settle();
  if (!(await page.locator('.sheet.is-top .setcard').count())) throw new Error('A SET ROW DID NOT OPEN ITS WINDOW');
  await close();
  await close();
}
