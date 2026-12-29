/** The Daily Rift: its section, its Quest Info, its brief, a run to its score, and Quests once it is walked. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 22;

export async function run(ctx) {
  const { phone, motion, settle, until, snap, drain, close, nav, chip, autoToResults, revealLoot } = ctx;
  const page = await phone(fixture('veteran'));
  // The Daily Rift, from its row on Quests: its Quest Info with the two modifiers; its brief with the
  // modifiers fixed and the score's rules; and, if the hunter is fit, a run on Auto to its score worked out on the
  // results, after which it is walked for the day.
  await nav('quests');
  if (!(await page.locator('#quest-rift').count())) throw new Error('THE DAILY RIFT IS NOT ON QUESTS');
  await page.locator('#quest-rift').scrollIntoViewIfNeeded(); await snap('quests-rift');
  await page.locator('#quest-rift').click(); await snap('quest-rift');
  if ((await page.locator('.sheet.is-top .modrow').count()) !== 2) throw new Error('THE RIFT DOES NOT SHOW TWO MODIFIERS');
  if ((await page.locator('.sheet.is-top .modrow .sealart:not([data-art="seal-any"])').count()) !== 2) throw new Error('A MODIFIER\'S SEAL HAS NO SIGN');
  if (await page.locator('.sheet.is-top', { hasText: 'Days walked' }).count()) throw new Error('THE RIFT STILL SAYS DAYS WALKED');
  await page.locator('.sheet.is-top .btn', { hasText: 'Brief: Daily Rift' }).click(); await settle();
  await page.locator('.sheet.is-top .brmods').scrollIntoViewIfNeeded().catch(() => {});
  if ((await page.locator('.sheet.is-top .brmods .modrow').count()) !== 2) throw new Error('THE RIFT BRIEF DOES NOT SHOW ITS MODIFIERS A ROW TO EACH');
  await chip('score');
  if (!(await page.locator('.sheet.is-top .brift__lines li').count())) throw new Error('THE RIFT BRIEF DOES NOT SAY HOW IT IS SCORED');
  await snap('rift-brief-score'); await close();
  if (await page.locator('.sheet.is-top .bhero', { hasText: 'Never cleared' }).count()) throw new Error('THE RIFT BRIEF CALLS IT NEVER CLEARED');
  await snap('rift-brief', true);
  await page.locator('.sheet.is-top .brmods').scrollIntoViewIfNeeded(); await snap('rift-brief-terms');
  if (await page.locator('text=Enter The Rift').isVisible()) {
    await page.locator('text=Enter The Rift').click(); await settle(); await drain();
    await page.waitForSelector('.arena', { timeout: 10000 });
    await motion(true);
    await autoToResults();
    // The score is worked a row to each part that scored, and the rows add up to it once it has counted up.
    await page.waitForSelector('.arena--results .riftres__lines li', { timeout: 8000 }).catch(() => { throw new Error('THE RIFT RESULTS WORK NO SCORE'); });
    if (!(await page.locator('.arena--results .riftres .ratingmark').count())) throw new Error('THE RIFT RESULTS HAVE NO RATING');
    await until(() => {
      const n = (el) => Number(el.textContent.replace(/\D/g, ''));
      return [...document.querySelectorAll('.riftres__lines li > b')].reduce((sum, el) => sum + n(el), 0) === n(document.querySelector('.riftres__score b'));
    }, 'THE ROWS OF THE RIFT SCORE DO NOT ADD UP TO IT', null, 5000);
    await settle();
    await snap('rift-results-top');
    await snap('rift-results', true);
    await revealLoot();
    await page.locator('.rdock .btn', { hasText: 'Leave' }).click(); await drain();
    await motion(false);
    await nav('quests');
    if (!(await page.locator('#quest-rift.is-done').count())) throw new Error('A RIFT WALKED DOES NOT SHOW ITS SCORE ON QUESTS');
    await page.locator('#quest-rift').scrollIntoViewIfNeeded(); await snap('quests-rift-done');
    // Walked, its window sets the day's score in the month behind it.
    await page.locator('#quest-rift').click(); await settle();
    if ((await page.locator('.sheet.is-top .rifthist__bars li').count()) !== 30) throw new Error('THE RIFT DOES NOT SHOW THE MONTH');
    await snap('quest-rift-done'); await close();
  } else await close();
}
