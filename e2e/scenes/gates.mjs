/** The Gates screen, the licence it no longer holds, and the board with its filters. */
import { fixture, seed } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 10;

export async function run(ctx) {
  const { phone, settle, until, snap, close, nav, scrollSheet } = ctx;
  // Every alloy tracked at the Forge and a medal held on every Gate, so whatever the day draws, the board shows both.
  const page = await phone(seed(fixture('veteran'), (x) => {
    x.tracked = ['alloy-E', 'alloy-D', 'alloy-C', 'alloy-B'];
    x.gates.par = Object.fromEntries(Array.from({ length: 99 }, (_, i) => [`DNG-${String(i + 1).padStart(3, '0')}`, 'silver']));
  }));
  await nav('gates');
  await snap('gates', true);
  if (await page.locator('.ghcard.is-ascension').count()) throw new Error('THE ASCENSION CARD SHOWED BELOW S-RANK');
  // The Gates open to the hunter as a deck, the one to take next in front, each with its odds and its way in; the day's grades under it.
  if ((await page.locator('.gcard').count()) < 2) throw new Error('THE GATES SCREEN DECKS NO GATES');
  if (!(await page.locator('.gcard').first().locator('.gcard__name').innerText()).trim()) throw new Error('THE FIRST GATE HAS NO NAME');
  await until(() => /\d+%/.test(document.querySelector('.gcard .gcard__odds')?.textContent ?? ''), 'THE FIRST GATE NEVER GAVE ITS ODDS');
  if (!(await page.locator('.gcard').first().locator('.gcard__foot .btn').isVisible())) throw new Error('THE FIRST GATE HAS NO WAY IN');
  if ((await page.locator('.gradar__gate').count()) !== 6) throw new Error('THE GATES SCREEN DOES NOT HOLD A WAY TO EACH GRADE');
  if (await page.locator('[data-hub="dossier"]').count()) throw new Error('THE LICENCE IS ON THE GATES SCREEN');
  if (await page.evaluate(() => document.querySelector('.app, body').scrollWidth > window.innerWidth)) throw new Error('THE GATES SCREEN SCROLLS SIDEWAYS');
  // The hunter's condition over the deck, its potions one tap away.
  if ((await page.locator('.vitalstrip .vital').count()) !== 3) throw new Error('THE GATES SCREEN DOES NOT GIVE HP, MP AND FATIGUE');
  await page.locator('.vitalstrip [data-vital="mp"]').click(); await settle();
  if (!(await page.locator('.syswin', { hasText: /Would you like to (purchase|drink)\?/ }).isVisible())) throw new Error('A POTION ON THE CONDITION STRIP DID NOT OFFER ITSELF');
  await snap('gates-potion');
  await page.locator('.syswin__foot .btn', { hasText: 'Cancel' }).click(); await settle();
  await nav('inventory');
  const licence = page.locator('.linerow[data-hub="dossier"]');
  if ((await licence.count()) !== 1) throw new Error('THE INVENTORY DOES NOT SHOW THE HUNTER\'S LICENCE');
  if (!(await licence.filter({ hasText: /Licence/i }).count()) || !/\d/.test(await licence.locator('small').innerText())) throw new Error('THE LICENCE ROW DOES NOT GIVE ITS NUMBER');
  await licence.click(); await settle();
  // The licence opens the hunter's page: the licence, the grade, every figure a record of its own, and the log.
  if (!(await page.locator('.sheet.is-top .dossier .glicence__facts').count())) throw new Error('THE LICENCE DID NOT OPEN THE HUNTER\'S PAGE WITH THEIR GRADE');
  if (await page.locator('.sheet.is-top .drecord__one i').count()) throw new Error('A RECORD ON THE HUNTER\'S PAGE STILL SITS UNDER ANOTHER');
  for (const k of ['Different Gates cleared', 'Full days of Daily Quests', 'Extractions']) {
    if (!(await page.locator('.sheet.is-top .drecord__one small', { hasText: new RegExp(`^${k}$`, 'i') }).count())) throw new Error(`THE HUNTER'S PAGE HAS NO RECORD OF ${k.toUpperCase()}`);
  }
  await snap('grade'); await close();
  await nav('gates');
  // A grade opens the board on that grade alone.
  await page.locator('.gradar__gate:not(.is-none):not(.is-shut)').first().click(); await settle();
  if ((await page.locator('.sheet.is-top .gband').count()) !== 1) throw new Error('A GRADE ON THE GATES SCREEN DID NOT OPEN THE BOARD ON IT');
  await snap('board-from-radar'); await close();
  await page.locator('.gradar__all').click(); await snap('board', true);
  // The board: a band to each grade, a row to each Gate, its boss power at the right; the rail filters by grade, and to the marked ones.
  if (!(await page.locator('.sheet.is-top .gband .gaterow').count())) throw new Error('THE BOARD HAS NO GATE ROWS');
  if ((await page.locator('.sheet.is-top .gband-tab[data-rank]').count()) !== 6) throw new Error('THE RAIL HAS NO TAB TO EACH GRADE');
  if (!(await page.locator('.sheet.is-top .gaterow__might').count())) throw new Error('NO GATE STATES ITS BOSS\'S POWER');
  if (await page.evaluate(() => getComputedStyle(document.querySelector('.sheet.is-top .gbands')).position) !== 'sticky') throw new Error('THE RAIL DOES NOT STAY AT THE TOP');
  // A Gate's row wears the medal held on it.
  if (!(await page.locator('.sheet.is-top .gaterow .gtag.is-par').count())) throw new Error('THE BOARD DOES NOT SHOW THE MEDAL HELD ON EACH GATE');
  // The material tracked at the Forge marks the Gates that leave it with the anvil.
  if (!(await page.locator('.sheet.is-top .gtag.is-tracked').count())) throw new Error('NO GATE ON THE BOARD MARKS THE TRACKED MATERIAL');
  // A Gate cleared once wears a tick on its art.
  if (!(await page.locator('.sheet.is-top .gaterow.is-cleared .gaterow__done').count())) throw new Error('A CLEARED GATE HAS NO TICK');
  await scrollSheet('foot'); await snap('board-foot');
  await page.locator('.sheet.is-top .gband-tab[data-rank]:not(.is-empty)').last().click(); await settle();
  if ((await page.locator('.sheet.is-top .gband').count()) !== 1) throw new Error('A GRADE TAB DID NOT FILTER THE BOARD');
  await snap('board-grade');
  if (await page.locator('.sheet.is-top .gband-tab.is-marked').count()) { await page.locator('.sheet.is-top .gband-tab.is-marked').click(); await snap('board-marked'); }
}
