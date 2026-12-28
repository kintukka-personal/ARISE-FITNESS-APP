/** The Exchange: its four counters, a good held in the dock and a bundle bought. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 7;

export async function run(ctx) {
  const { phone, settle, snap } = ctx;
  const page = await phone(fixture('veteran'));
  await page.locator('.topbar__purse').click(); await snap('exchange', true);
  // The shelf is blueprints now: a row each, marked as one.
  if ((await page.locator('.sheet.is-top .shopbp').count()) < 1) throw new Error('THE EXCHANGE SHELF HOLDS NO BLUEPRINTS');
  // The shop as the reference shops lay theirs out: the purse across the top, three counters as tabs, the
  // blueprint shelf open first as tiles three to a row; a tile tapped is held in a dock with Buy.
  if (!(await page.locator('.sheet.is-top .exbar__purse').count())) throw new Error('THE EXCHANGE HAS NO PURSE AT ITS HEAD');
  if (await page.locator('.sheet.is-top .shoprow, .sheet.is-top .shopcard, .sheet.is-top .exchange .sysfield').count()) throw new Error('THE EXCHANGE STILL HAS ITS OLD ROWS');
  if ((await page.locator('.sheet.is-top .extab').count()) !== 4 || !(await page.locator('.sheet.is-top .extab.is-on', { hasText: 'Blueprints' }).count())) throw new Error('THE EXCHANGE DOES NOT OPEN ON ITS BLUEPRINT COUNTER');
  if (!(await page.locator('.sheet.is-top .extile.is-bp').count())) throw new Error('THE BLUEPRINT COUNTER HOLDS NO TILES');
  if (await page.locator('.sheet.is-top .exdock').count()) throw new Error('THE EXCHANGE OPENED WITH A GOOD HELD');
  await page.locator('.sheet.is-top .extile').first().click(); await settle();
  if (!(await page.locator('.sheet.is-top .exdock .exdock__buy').count())) throw new Error('A TILE TAPPED HELD NOTHING IN THE DOCK');
  await snap('exchange-blueprints');
  // Materials: a bundle of every alloy the licence covers, and each part, each drawn as the Inventory draws it.
  await page.locator('.sheet.is-top .extab', { hasText: 'Materials' }).click(); await settle();
  if ((await page.locator('.sheet.is-top .extile .matart').count()) < 4) throw new Error('THE MATERIALS COUNTER SELLS NO MATERIALS');
  if (!(await page.locator('.sheet.is-top .extile', { hasText: 'Monster Bone' }).count())) throw new Error('THE MATERIALS COUNTER SELLS NO PARTS');
  {
    const tile = page.locator('.sheet.is-top .extile').first();
    const before = await tile.locator('.extile__held').innerText().catch(() => '×0');
    await tile.click(); await snap('exchange-materials');
    await page.locator('.sheet.is-top .exdock .exdock__buy').click(); await settle();
    if (await page.locator('.syswin', { hasText: 'Would you like to purchase?' }).isVisible()) await page.locator('.syswin__foot .btn', { hasText: /^Buy$/ }).click();
    await settle();
    const after = await page.locator('.sheet.is-top .extile').first().locator('.extile__held').innerText();
    if (after === before) throw new Error('A BUNDLE OF MATERIALS BOUGHT DID NOT REACH THE HOLD');
  }
  // Every good of the other counters is drawn as itself, not a glyph.
  await page.locator('.sheet.is-top .extab', { hasText: 'Potions' }).click(); await settle();
  if ((await page.locator('.sheet.is-top .extile .shopart').count()) !== (await page.locator('.sheet.is-top .extile').count())) throw new Error('A POTION IS NOT DRAWN');
  await page.locator('.sheet.is-top .extile').first().click(); await snap('exchange-potions');
  await page.locator('.sheet.is-top .extab', { hasText: 'Gate Items' }).click(); await settle();
  if ((await page.locator('.sheet.is-top .extile .shopart').count()) !== (await page.locator('.sheet.is-top .extile').count())) throw new Error('A GATE ITEM IS NOT DRAWN');
  if (!(await page.locator('.sheet.is-top .extile', { hasText: 'Revival Potion' }).count())) throw new Error('GATE ITEMS SELLS NO REVIVAL POTION');
  await page.locator('.sheet.is-top .extile', { hasText: 'Revival Potion' }).click(); await snap('exchange-gates');
}
