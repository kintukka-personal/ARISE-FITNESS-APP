/** Equipment and the bag: the figure, its slots and sets, every kind held, an item's card, Select and the Sets. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 10;

export async function run(ctx) {
  const { phone, settle, snap, close, nav, scrollSheet } = ctx;
  const page = await phone(fixture('veteran'));

  await nav('inventory');
  // Equipment: the score in its hexagon, a square to each of the ten slots around the figure, the sets worn and the loadouts as rows.
  await page.locator('[data-hub="equipment"]').click(); await settle();
  if ((await page.locator('.sheet.is-top .pslot').count()) !== 10) throw new Error('THE FIGURE DOES NOT HAVE TEN SLOTS');
  if (!(await page.locator('.sheet.is-top .gearhead__score b').count())) throw new Error('EQUIPMENT SHOWS NO SCORE');
  if ((await page.locator('.sheet.is-top .gearhead__bar i').count()) !== 10) throw new Error('THE EQUIPMENT HEAD DOES NOT BAR EVERY SLOT');
  if ((await page.locator('.sheet.is-top .loadrow').count()) !== 3) throw new Error('EQUIPMENT DOES NOT SHOW THREE LOADOUTS');
  await snap('equipment');
  // The figure answers as the slots do: a part pointed at lights its slot, and a tap opens the slot.
  {
    const chest = page.locator('.sheet.is-top .paperdoll__fig .av[data-slot="chest"]').first();
    await chest.hover();
    await page.waitForSelector('.sheet.is-top .pslot.is-hot[aria-label^="Chest"]', { timeout: 3000 }).catch(() => { throw new Error('A PART OF THE FIGURE POINTED AT DOES NOT LIGHT ITS SLOT'); });
    await snap('equipment-hover');
    await chest.click(); await settle();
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
  await page.locator('[data-hub="inventory"]').click(); await snap('inventory-grid');
  if (!(await page.locator('.sheet.is-top .syshead__title', { hasText: 'Item Bag' }).count())) throw new Error('THE BAG IS NOT NAMED ITEM BAG');
  if ((await page.locator('.sheet.is-top .bagkind').count()) !== 10) throw new Error('THE BAG DOES NOT HAVE A TAB TO EVERY KIND');
  // The kinds are a rail that scrolls under the thumb; the bag itself never does.
  if (await page.locator('.sheet.is-top .sheet__body').evaluate((el) => el.scrollWidth > el.clientWidth + 1)) throw new Error('THE BAG SCROLLS SIDEWAYS');
  // A card tapped is held in the dock at the bag's foot; tapped again, its own card opens.
  await page.locator('.bagtile').first().click(); await settle();
  if (!(await page.locator('.sheet.is-top .bagpeek').isVisible())) throw new Error('A CARD TAPPED WAS NOT SHOWN IN THE DOCK');
  await snap('bag-peek');
  await page.locator('.sheet.is-top .bagtools__sort').click(); await settle();
  if (!(await page.locator('.sheet.is-top .bagmenu').isVisible())) throw new Error('SORT AND SHOW DID NOT OPEN');
  await snap('bag-menu');
  await page.locator('.sheet.is-top .bagtools__sort').click(); await settle();
  await page.locator('.bagtile').first().click(); await snap('item');
  await scrollSheet('foot'); await snap('item-2'); await close();
  await page.locator('.bagtile[aria-label^="Warden"]').first().click(); await settle(); await page.locator('.sheet.is-top .bagpeek__more').click(); await settle();
  await scrollSheet('foot'); await snap('item-set'); await close();
  // Select: the rarity chips pick every piece that can go, and the bar counts what they would pay.
  await page.locator('.bagtools__pick').click(); await settle();
  // A rarity chip picked shows it, in its colour with a tick; tapped again, it unpicks its pieces.
  const chip = page.locator('.qsel__cell[data-rarity]:not([disabled])').first();
  await chip.click(); await settle();
  if (!(await page.locator('.qsel__cell[data-rarity].is-on').count())) throw new Error('A PICKED RARITY CHIP DOES NOT SHOW IT');
  const picked = await page.locator('.baggrid .bagtile.is-picked').count();
  await snap('inventory-select');
  await chip.click(); await settle();
  if (await page.locator('.qsel__cell[data-rarity].is-on').count()) throw new Error('TAPPING A PICKED CHIP AGAIN DID NOT UNPICK IT');
  if (picked && (await page.locator('.baggrid .bagtile.is-picked').count())) throw new Error('THE UNPICKED CHIP LEFT ITS PIECES PICKED');
  // What the picked pieces would give back is counted in materials, not shards.
  await chip.click(); await settle();
  if (!(await page.locator('.bagbar .matchip').count())) throw new Error('THE SELECT BAR DOES NOT COUNT MATERIALS');
  await snap('inventory-recycle');
  await chip.click(); await settle();
  await page.locator('.bagtools__pick').click(); await settle();
  if (await page.locator('.bagtile__dupe').count()) throw new Error('A FUSION MARK IS STILL ON THE BAG');
  await page.locator('.bag__views .seg__btn', { hasText: 'Sets' }).click(); await snap('inventory-sets');
  if (!(await page.locator('.sheet.is-top .codexrow').count())) throw new Error('THE SETS VIEW HAS NO ROWS');
  // A 4-piece's blessing is named on one line, never squeezed into a box a letter wide.
  if (await page.locator('.sheet.is-top .settiers__boon b').evaluateAll((els) => els.some((e) => e.getBoundingClientRect().height > 30))) throw new Error('A SET BLESSING NAME IS SQUEEZED');
  await page.locator('.sheet.is-top .codexrow').first().click(); await settle();
  if (!(await page.locator('.sheet.is-top .setcard').count())) throw new Error('A SET ROW DID NOT OPEN ITS WINDOW');
  await close();
  await close();
}
