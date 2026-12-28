/** The Forge: the blueprints known, a recipe, forging it, a material tracked, the materials held. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 8;

export async function run(ctx) {
  const { phone, settle, snap, close, nav } = ctx;
  const page = await phone(fixture('veteran'));

  await nav('inventory');
  // The Forge: every blueprint known, a row each; a recipe's materials held over needed; forging turns a new piece over.
  await page.locator('[data-hub="forge"]').click(); await settle();
  if ((await page.locator('.sheet.is-top .bprow').count()) < 5) throw new Error('THE FORGE DOES NOT LIST THE BLUEPRINTS KNOWN');
  await snap('forge'); await snap('forge-full', true);
  await page.locator('.sheet.is-top .forgefilter__opt', { hasText: 'Can forge' }).click(); await settle();
  if (!(await page.locator('.sheet.is-top .bprow.is-ready').count())) throw new Error('THE VETERAN CAN FORGE NOTHING');
  await snap('forge-ready');
  await page.locator('.sheet.is-top .bprow.is-ready').first().click(); await settle();
  if (!(await page.locator('.sheet.is-top .costgrid__one').count())) throw new Error('A BLUEPRINT SHOWS NO MATERIALS');
  await snap('blueprint'); await snap('blueprint-full', true);
  // A blueprint is no piece: no Familiarity, no Quality, its Equipment Power a range as every power is shown.
  if (await page.locator('.sheet.is-top .famcard, .sheet.is-top .qrange').count() || await page.locator('.sheet.is-top .recipe', { hasText: /Quality|Familiarity/ }).count()) throw new Error('THE BLUEPRINT STILL SHOWS FAMILIARITY OR QUALITY');
  if (!(await page.locator('.sheet.is-top .piecehero__score', { hasText: /Equipment Power/i }).count()) || !(await page.locator('.sheet.is-top .piecehero__score b', { hasText: /^[\d.]+k?-[\d.]+k?$/ }).count())) throw new Error('THE BLUEPRINT\'S EQUIPMENT POWER IS NOT A RANGE AS POWER IS SHOWN');
  const held = await page.locator('.sheet.is-top .heldrow').count();
  await page.locator('.sheet.is-top .forgebtn').click(); 
  await page.waitForSelector('.sheet.is-top .recipe__reveal .flip.is-open', { timeout: 5000 }).catch(() => {}); await settle();
  if ((await page.locator('.sheet.is-top .heldrow').count()) !== held + 1) throw new Error('FORGING PUT NO PIECE IN THE BAG');
  if (!(await page.locator('.sheet.is-top .recipe__reveal .flip.is-open').count())) throw new Error('THE FORGED PIECE WAS NOT TURNED OVER');
  await page.locator('.sheet.is-top .recipe__reveal').scrollIntoViewIfNeeded(); await snap('blueprint-forged');
  // A material tapped is tracked: its tile carries the anvil, and so will every Gate on the board that leaves it.
  // Track Missing tracks every material the recipe is short of at once.
  if (await page.locator('.sheet.is-top .trackall').count()) {
    await page.locator('.sheet.is-top .trackall').click(); await settle();
    if (await page.locator('.sheet.is-top .costgrid__one.is-short:not(.is-tracked)').count()) throw new Error('TRACK MISSING LEFT A SHORT MATERIAL UNTRACKED');
    if (!(await page.locator('.sheet.is-top .trackall', { hasText: 'Stop Tracking' }).count())) throw new Error('TRACK MISSING DID NOT OFFER TO STOP');
  } else {
    await page.locator('.sheet.is-top .costgrid__one').first().click(); await settle();
  }
  if (!(await page.locator('.sheet.is-top .costgrid__one.is-tracked .trackmark').count())) throw new Error('A TAPPED MATERIAL WAS NOT TRACKED');
  await page.locator('.sheet.is-top .costgrid').scrollIntoViewIfNeeded(); await snap('blueprint-tracked');
  await close();
  await page.locator('.sheet.is-top .seg__btn', { hasText: 'Materials' }).click(); await snap('forge-materials', true);
}
