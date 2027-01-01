/** A Gate played out on Auto, and its results: the loot, the Challenges struck and the alerts. */
import { fixture, seed } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 22;

export async function run(ctx) {
  const { phone, motion, until, settle, sleep, stored, hold, snap, drain, openBrief, enterGate, autoToResults, revealLoot } = ctx;
  // No Shadow has ever come to this hunter, so the boss's is sure to linger and the first extraction to hold.
  const page = await phone(seed(fixture('veteran'), (x) => { x.stats.extractionsWon = 0; x.shadows = { ...x.shadows, army: [], deployed: [] }; }));

  await openBrief();
  await enterGate();
  // The Challenges are struck one by one, and the alerts slide away.
  await motion(true);
  await autoToResults();
  await revealLoot();
  await snap('raid-results', true);
  // The Spoils are one row of equal tiles, centred while it fits. Past that it is swiped, and a mouse has its arrows.
  const row = page.locator('.spoils .carousel');
  const read = () => row.evaluate((el) => {
    const b = [...el.children].map((e) => e.getBoundingClientRect()), box = el.getBoundingClientRect();
    return { rows: new Set(b.map((r) => Math.round(r.top))).size, widths: new Set(b.map((r) => Math.round(r.width))).size, off: Math.abs((b[0].left + b.at(-1).right) / 2 - (box.left + box.right) / 2), over: el.scrollWidth - el.clientWidth, peeks: b.some((r) => r.left < innerWidth && r.right > innerWidth) };
  });
  const few = await row.evaluate((el) => { const was = el.children.length; while (el.children.length > 4) el.lastElementChild.remove(); el.dispatchEvent(new Event('scroll')); return was; });
  await settle();
  const fits = await read();
  if (fits.rows !== 1 || fits.widths !== 1 || fits.off > 2 || fits.over > 2) throw new Error(`THE SPOILS ARE UNEVEN: ${JSON.stringify({ few, ...fits })}`);
  await row.evaluate((el) => { while (el.children.length < 9) el.append(el.lastElementChild.cloneNode(true)); el.dispatchEvent(new Event('scroll')); });
  await settle();
  const many = await read();
  if (many.rows !== 1 || many.widths !== 1 || many.over < 50 || !many.peeks) throw new Error(`NINE SPOILS ARE NOT ONE ROW TO SWIPE: ${JSON.stringify(many)}`);
  await row.scrollIntoViewIfNeeded(); await snap('raid-results-carousel');
  const more = page.locator('[aria-label="Spoils: more"]');
  for (let i = 0; i < 6 && !(await more.isDisabled()); i++) { await more.click(); await sleep(450); }
  if (await row.evaluate((el) => el.scrollLeft < el.scrollWidth - el.clientWidth - 4)) throw new Error('THE ARROWS DO NOT REACH THE LAST OF THE SPOILS');
  await snap('raid-results-carousel-end');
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
    // What only grew a little is one row, opened at a tap.
    await page.locator('.arena--results .rmore summary').click(); await settle();
    if (!(await page.locator('.arena--results .rmore[open] .sysalert').first().isVisible())) throw new Error('PROGRESS OPENED ON NOTHING');
    await snap('raid-results-progress', true);
  }
  // The Shadow left lingering: its card opens the extraction, the hold brings it in, and it is named and kept.
  if (await page.locator('.arena--results.is-cleared').count()) {
    const lingers = page.locator('.lingers:not(.is-done)').first();
    if (!(await lingers.count())) throw new Error('THE FIRST BOSS LEFT NO SHADOW');
    // While it is in reach its Extract is the one lit button: no way out is lit beside it.
    if (!(await page.locator('.lingers.is-waiting').count()) || await page.locator('.rdock .btn--primary').count()) throw new Error('LEAVING IS LIT BESIDE A SHADOW STILL WAITING');
    // Every button on the results is one template: the same corners, and the large ones one height.
    const shapes = await page.evaluate(() => [...document.querySelectorAll('.lingers__go, .loot__act .btn, .rdock .btn')].map((e) => ({ r: getComputedStyle(e).borderRadius, h: e.classList.contains('btn--lg') ? Math.round(e.getBoundingClientRect().height) : 0 })));
    if (new Set(shapes.map((x) => x.r)).size !== 1 || new Set(shapes.map((x) => x.h).filter(Boolean)).size !== 1) throw new Error(`THE RESULTS' BUTTONS ARE NOT ONE SHAPE: ${JSON.stringify(shapes)}`);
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
    // The Gatekeeper's can linger beside the boss's: then its Extract is lit next, and the way out once neither waits.
    const second = await page.locator('.lingers.is-waiting').count(), lit = await page.locator('.rdock .btn--primary').count();
    if (second + lit !== 1) throw new Error(`ONCE A SHADOW IS SETTLED ONE BUTTON IS LIT NEXT (a second waiting: ${second}, the way out lit: ${lit})`);
    await sleep(200); // the save is written 150 ms after
    if (!(await stored()).shadows.army.some((x) => x.name === 'Vesper')) throw new Error('THE SHADOW EXTRACTED IS NOT IN THE ARMY');
    await snap('raid-results-bound', true);
  }
  await page.locator('.rdock .btn', { hasText: 'Leave' }).click(); await settle();
  const anyway = page.locator('.syswin__foot .btn', { hasText: 'Leave Anyway' });
  if (await anyway.count()) await anyway.click();
  await drain();
  if (await page.locator('.arena').count()) throw new Error('LEAVING THE GATE DID NOT LEAVE IT');
}
