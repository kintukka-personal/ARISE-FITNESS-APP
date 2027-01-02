/** A block of the Pale Spire on Auto, from its Weekly Quest, and the climb on to the next. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 24;

export async function run(ctx) {
  const { phone, settle, snap, drain, close, nav, scrollSheet, nextTurn, autoToResults, revealLoot } = ctx;
  const page = await phone(fixture('veteran'));
  // A block of the Spire, on Auto, if the gate before it left the hunter fit to go in: its brief from its Weekly Quest.
  await nav('quests');
  await page.locator('.qtile--spire').click(); await settle();
  await page.locator('.sheet.is-top .btn', { hasText: /^Brief: Floors/ }).click(); await snap('spire-brief', true);
  await scrollSheet('foot'); await snap('spire-assess');
  if (await page.locator('text=Enter The Gate').isVisible()) {
    await page.locator('text=Enter The Gate').click(); await settle(); await drain();
    await page.waitForSelector('.arena', { timeout: 10000 });
    await page.waitForSelector('button.gnode.is-next', { timeout: 20000 });
    // Up a tower too, the bag sits at the map's corner: a Health Potion is drunk between floors.
    if (!(await page.locator('.mapdock .bagmark').count())) throw new Error('A TOWER HAS NO BAG');
    if (!/floor \d+ of \d+/i.test(await page.locator('.arena__head').innerText())) throw new Error('THE SPIRE DID NOT COUNT FLOORS');
    await snap('spire-map');
    // A room is read in the game's own tooltip, never the browser's, and pointed at, it lights the ways on from it.
    if (await page.locator('.gmap [title], .gmap[title]').count()) throw new Error('A FLOOR STILL HAS THE BROWSER TOOLTIP');
    await page.locator('button.gnode.is-next').first().dispatchEvent('mouseenter');
    await page.locator('button.gnode.is-next').first().dispatchEvent('pointerenter', { pointerType: 'mouse' });
    await page.waitForSelector('.tip', { timeout: 3000 });
    if (!(await page.locator('.gmap line.is-lit').count())) throw new Error('A FLOOR POINTED AT DOES NOT LIGHT ITS WAYS ON');
    await settle(); await snap('spire-map-read');
    await page.locator('button.gnode.is-next').first().dispatchEvent('pointerleave', { pointerType: 'mouse' });
    await page.locator('button.gnode.is-next').first().dispatchEvent('mouseleave');
    if (await page.locator('.tip').count()) throw new Error('A FLOOR\'S TOOLTIP STAYED AFTER THE POINTER LEFT');
    await page.locator('button.gnode.is-next').first().click();
    // A floor the party clears before the hunter's turn comes back to the map with no turn to give.
    await page.waitForSelector('.bf'); await nextTurn();
    if (!/floor \d+/i.test(await page.locator('.arena__head').innerText())) throw new Error('A FIGHT IN THE SPIRE DOES NOT SAY ITS FLOOR');
    // A run is a Gate's: entered from Quests, it still takes the Gates' orange.
    const accent = () => page.evaluate(() => { const c = getComputedStyle(document.documentElement); return [c.getPropertyValue('--accent').trim(), c.getPropertyValue('--ember').trim()]; });
    { const [a, e] = await accent(); if (a !== e) throw new Error(`THE SPIRE'S RUN IS NOT IN THE GATES' ORANGE (${a} against ${e})`); }
    await snap('spire-turn');
    await autoToResults();
    await snap('spire-results', true);
    // Turn the loot over first: leaving with it face down asks, and the drain would answer Reveal All.
    await revealLoot();
    const climb = page.locator('.arena--results .btn.climb');
    if (await page.locator('.arena--results.is-cleared').count()) {
      // A floor taken offers the next ones, straight from the results.
      if (!(await climb.count())) throw new Error('A FLOOR TAKEN DID NOT OFFER THE NEXT FLOORS');
      const [, to] = (await climb.innerText()).match(/floors (\d+)-\d+/i) ?? [];
      if (!to) throw new Error('CLIMB ON DOES NOT NAME THE NEXT FLOORS');
      await climb.scrollIntoViewIfNeeded(); await snap('spire-climb-offer');
      // At its longest, three figures to a floor, and on the narrowest phone, both ways out keep to their buttons.
      const size = page.viewportSize(), told = await climb.locator('.btn__aside').innerText();
      await climb.locator('.btn__aside').evaluate((e) => { e.textContent = 'Floors 196-200'; });
      await page.setViewportSize({ width: 360, height: 640 });
      const cut = await page.locator('.rdock .btn').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
      if (cut.length) throw new Error(`A WAY OUT IS CUT OFF: ${cut.join(', ')}`);
      await climb.locator('.btn__aside').evaluate((e, t) => { e.textContent = t; }, told); await page.setViewportSize(size);
      await climb.click(); await settle(); await drain();
      await page.waitForSelector('button.gnode.is-next', { timeout: 20000 });
      if (!new RegExp(`floors ${to}-`, 'i').test(await page.locator('.arena__head').innerText())) throw new Error('CLIMBING ON DID NOT OPEN THE NEXT FLOORS');
      await snap('spire-climbed');
      await autoToResults(); await settle(); await revealLoot();
    }
    await page.locator('.rdock .btn', { hasText: /^Leave/ }).click(); await drain();
  } else await close();
}
