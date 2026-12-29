/** Settings, the Guide and the Records. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 5;

export async function run(ctx) {
  const { phone, settle, snap, close } = ctx;
  const page = await phone(fixture('veteran'));
  await page.locator('.topbar__cog').click(); await snap('settings', true);
  await page.locator('.sheet.is-top .btn', { hasText: 'Credits' }).click(); await snap('credits', true); await close();
  // Settings opens on the Guide as a card, and the save's storage shows as a light.
  if (!(await page.locator('.sheet.is-top .setguide').count()) || !(await page.locator('.sheet.is-top .setsave__store').count())) throw new Error('SETTINGS LOST ITS GUIDE CARD OR ITS STORAGE LIGHT');
  await page.locator('.sheet.is-top >> text=How Arise Works').click(); await settle();
  // The Guide is a codex: an index of topics, a page to each, and a box that finds a word in every line.
  await page.locator('.sheet.is-top .guide__topic').first().click(); await snap('guide');
  if (!(await page.locator('.sheet.is-top .guide__page .guide__list li').count())) throw new Error('A GUIDE TOPIC DID NOT OPEN ITS PAGE');
  await page.locator('.sheet.is-top .guide__find input').fill('fatigue'); await settle();
  if (!(await page.locator('.sheet.is-top .guide mark').count())) throw new Error('THE GUIDE FOUND NOTHING FOR A WORD IT HOLDS');
  await snap('guide-find');
  await close();
  // The Records: every chapter of the story met so far, a line to each window, which plays again at a tap.
  await page.locator('.sheet.is-top .setguide', { hasText: 'Records' }).click(); await settle();
  if (!(await page.locator('.sheet.is-top .records .rtell__head').count())) throw new Error('THE RECORDS HOLD NOTHING OF A STORY WEEKS IN');
  await snap('records');
}
