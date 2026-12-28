/** A Gate played out on Auto, and its results: the loot, the Challenges struck and the alerts. */
import { fixture, seed } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 22;

export async function run(ctx) {
  const { phone, motion, until, settle, sleep, stored, hold, snap, drain, openBrief, enterGate, autoToResults, revealLoot } = ctx;
  // No Shadow has ever come to this hunter, so the boss's is sure to linger and the first extraction to hold.
  const page = await phone(seed(fixture('veteran'), (x) => { x.shadows = { ...x.shadows, army: [], deployed: [] }; }));

  await openBrief();
  await enterGate();
  // The Challenges are struck one by one, and the alerts slide away.
  await motion(true);
  await autoToResults();
  await revealLoot();
  await snap('raid-results', true);
  // A Gate cleared is graded against its par: the rounds, the par and the medal, or none.
  if (await page.locator('.arena--results.is-cleared').count()) {
    if (!(await page.locator('.arena--results .rchal .rchal__par').count())) throw new Error('A CLEAR IS NOT GRADED AGAINST ITS PAR');
    // The Challenges band opens on the medal against par, the Feats under it in the same rows.
    if ((await page.locator('.arena--results .rchal .rchal__row').first().getAttribute('class')).indexOf('rchal__par') < 0) throw new Error('THE CHALLENGES DO NOT OPEN ON PAR');
    // Ember is paid beside the XP and the shards, never again among the materials.
    if (await page.locator('.arena--results .spoils .rmat', { hasText: 'Ascendant Ember' }).count()) throw new Error('EMBER IS COUNTED AMONG THE MATERIALS');
    // What was met is struck, one row after another, and pays at its right with no New beside it: a material as its
    // art and figure, a blueprint as its box in the row, not among the Spoils.
    if (await page.locator('.arena--results .rnew').count()) throw new Error('A CHALLENGE STILL SAYS NEW');
    // Struck 720 ms apart, so wait for the last before counting (a loaded machine runs the timers late).
    await until(() => document.querySelectorAll('.arena--results .rchal__row.is-met').length === document.querySelectorAll('.arena--results .rchal__row.is-lit').length, 'A CHALLENGE MET WAS NOT STRUCK');
    for (const g of await page.locator('.arena--results .rchal__gain').all()) {
      if (!(await g.locator('.matart').count())) throw new Error('A CHALLENGE PAID A MATERIAL WITHOUT ITS ART');
    }
    // A find's light at a row's edge never scrolls the results sideways.
    if (await page.locator('.arena--results').evaluate((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollLeft > 0)) throw new Error('THE RESULTS SCROLL SIDEWAYS');
    await page.locator('.arena--results .rchal').scrollIntoViewIfNeeded(); await snap('raid-results-par');
  }
  {
    // An alert that only reports goes when it is tapped, and the rest go of themselves.
    const fyi = () => page.locator('.arena--results .sysalert.is-fyi').count();
    const n = await fyi();
    if (!n) throw new Error('THE RESULTS SHOWED NO ALERT THAT ONLY REPORTS');
    await page.locator('.arena--results .sysalert.is-fyi').first().click();
    await until((left) => document.querySelectorAll('.arena--results .sysalert.is-fyi').length <= left, 'A TAPPED ALERT DID NOT GO', n - 1, 3000);
    await snap('raid-results-tapped', true);
    // Eight seconds after they land (`ALERT_STAYS`), the rest have gone.
    await until(() => !document.querySelector('.arena--results .sysalert.is-fyi'), 'AN ALERT THAT ONLY REPORTS STAYED', null, 12000);
  }
  // The Shadow left lingering: its card opens the extraction, the hold brings it in, and it is named and kept.
  if (await page.locator('.arena--results.is-cleared').count()) {
    const lingers = page.locator('.lingers:not(.is-done)').first();
    if (!(await lingers.count())) throw new Error('THE FIRST BOSS LEFT NO SHADOW');
    // Walking out with it still lingering asks first.
    await page.locator('.rdock .btn').first().click(); await settle();
    if (!(await page.locator('.syswin', { hasText: 'A Shadow Lingers' }).isVisible())) throw new Error('THE GATE WAS LEFT WITH A SHADOW STILL LINGERING');
    await snap('results-lingers');
    await page.locator('.syswin__foot .btn', { hasText: 'Extract' }).click(); await settle(); await snap('extract');
    await hold('.sheet.is-top .extract .holdbtn');
    await page.waitForSelector('.sheet.is-top .extract.is-bound', { timeout: 6000 }).catch(() => { throw new Error('THE FIRST EXTRACTION DID NOT HOLD'); });
    await snap('extracted');
    await page.locator('.sheet.is-top .namefield__input').fill('Vesper');
    await page.locator('.sheet.is-top .namefield .btn', { hasText: 'Bestow' }).click(); await settle();
    if (!(await page.locator('.lingers.is-bound', { hasText: 'Vesper' }).count())) throw new Error('THE SHADOW EXTRACTED IS NOT SAID TO HAVE JOINED');
    await sleep(200); // the save is written 150 ms after
    if (!(await stored()).shadows.army.some((x) => x.name === 'Vesper')) throw new Error('THE SHADOW EXTRACTED IS NOT IN THE ARMY');
    await snap('raid-results-bound', true);
  }
  await page.locator('.rdock .btn', { hasText: 'Leave' }).click(); await drain();
  if (await page.locator('.arena').count()) throw new Error('LEAVING THE GATE DID NOT LEAVE IT');
}
