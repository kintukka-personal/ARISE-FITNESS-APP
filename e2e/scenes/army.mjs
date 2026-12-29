/** The army at work: a promotion, the roster, drag and drop, Auto Deploy and the standing orders. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 22;

export async function run(ctx) {
  const { phone, motion, settle, sleep, until, snap, dropped, hold, close, nav, scrollSheet } = ctx;
  const page = await phone(fixture('veteran'));

  await nav('shadows');
  await page.locator('.armystage__stage').click(); await settle();
  // The veteran's second Shadow stands at its cap with the Essence for Sworn: its row calls, the head of its card turns
  // gold, a tap on the head opens the promotion, and the hold plays it.
  if (!(await page.locator('.sheet.is-top .roster__row.is-ready').count())) throw new Error('NO SHADOW IS WAITING TO BE PROMOTED');
  await page.locator('.sheet.is-top .roster__row.is-ready .roster__who').first().click(); await settle();
  if (!(await page.locator('.sheet.is-top .sp-head.is-call', { hasText: 'Promotion ready' }).count())) throw new Error('A SHADOW READY FOR PROMOTION DOES NOT TURN ITS CARD GOLD');
  await snap('shadow-rank-ready');
  await page.locator('.sheet.is-top .sp-head.is-call .sp-head__who').click({ position: { x: 4, y: 4 } }); await settle();
  if (!(await page.locator('.sheet.is-top .promote .holdbtn').count())) throw new Error('THE GOLD CARD DID NOT OPEN THE PROMOTION');
  await snap('shadow-promote');
  await motion(true);
  await hold('.sheet.is-top .promote .holdbtn');
  // Four frames of it as it plays.
  for (const [ms, name] of [[1400, 'promote-1'], [2100, 'promote-2'], [2000, 'promote-3'], [1700, 'promote-4']]) { await sleep(ms); await snap(name, false, { now: true }); }
  await page.waitForSelector('.syswin', { timeout: 8000 });
  await snap('promote-window');
  if (!(await page.locator('.syswin', { hasText: 'has been promoted' }).isVisible())) throw new Error('THE PROMOTION WAS NOT REPORTED');
  // The skill it learned is a told word: a tap opens it in the one tooltip.
  if (await page.locator('.syswin .learned__skill').count()) {
    await page.locator('.syswin .learned__skill').first().click(); await settle();
    if (!(await page.locator('.tip', { hasText: 'Skill' }).isVisible())) throw new Error('THE SKILL LEARNED DID NOT OPEN ITS TOOLTIP');
    await snap('promote-skill-tip');
    await page.locator('.tipshade').click({ position: { x: 5, y: 5 } }); await settle();
    if (!(await page.locator('.syswin', { hasText: 'has been promoted' }).isVisible())) throw new Error('CLOSING THE SKILL\'S TOOLTIP CLOSED THE PROMOTION');
  }
  await page.locator('.syswin__foot .btn').last().click();
  await page.waitForFunction(() => !document.querySelector('canvas.arrival'), null, { timeout: 8000 });
  await until(() => !document.querySelector('.sheet.is-top .promote'), 'THE PROMOTION STAYED OPEN AFTER IT WAS CLAIMED', null, 4000);
  await motion(false);
  await snap('shadow-promoted');
  if (await page.locator('.sheet.is-top .sp-head.is-call').count()) throw new Error('THE CARD STAYED GOLD AFTER THE PROMOTION');
  await close();
  // The roster makes the squad: a row's box takes a Shadow out and puts one in, and the squad's count follows.
  const count = async () => (await page.locator('.sheet.is-top .roster__count').innerText()).trim();
  const before = await count();
  await page.locator('.sheet.is-top .roster__toggle.is-on').first().click(); await settle();
  if ((await count()) === before) throw new Error('TAKING A SHADOW OUT DID NOT COUNT');
  await page.locator('.sheet.is-top .roster__slot.is-free').first().click(); await settle();
  if (!(await page.locator('.sheet.is-top .rostab.is-on', { hasText: 'Reserve' }).count())) throw new Error('A FREE SLOT DID NOT SHOW THE RESERVE');
  if (await page.locator('.sheet.is-top .roster__toggle.is-on').count()) throw new Error('THE RESERVE SHOWS A DEPLOYED SHADOW');
  await snap('army-reserve');
  await page.locator('.sheet.is-top .roster__toggle:not(.is-on):not(:disabled)').first().click(); await settle();
  if ((await count()) !== before) throw new Error('PUTTING A SHADOW IN DID NOT COUNT');
  await page.locator('.sheet.is-top .rostab', { hasText: 'All' }).click(); await settle();
  // Its sort and its grid.
  await page.locator('.sheet.is-top .roster__sort').click(); await settle();
  if (!(await page.locator('.sheet.is-top .roster__sort', { hasText: 'Level' }).count())) throw new Error('THE ROSTER DID NOT SORT');
  await page.locator('.sheet.is-top .roster__view[aria-label="Grid"]').click(); await settle();
  if (!(await page.locator('.sheet.is-top .rostercard').count())) throw new Error('THE GRID DID NOT SHOW');
  await page.locator('.sheet.is-top .rostergrid').scrollIntoViewIfNeeded(); await snap('army-grid');
  await page.locator('.sheet.is-top .roster__view[aria-label="List"]').click(); await settle();
  for (let i = 0; i < 6 && !(await page.locator('.sheet.is-top .roster__sort', { hasText: 'Power' }).count()); i++) { await page.locator('.sheet.is-top .roster__sort').click(); await settle(); }
  // Drag and drop: a slot dropped on another changes places with it, the x takes one out, a reserve row
  // dropped on a free slot joins the squad, and a slot dropped on the list leaves it.
  await scrollSheet('head');
  const names = () => page.locator('.sheet.is-top .roster__slot-open b').allInnerTexts();
  const drag = async (from, to, shot) => {
    const a = await from.boundingBox(), b = await to.boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 6, { steps: 3 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
    await settle();
    if (shot) await snap(shot);
    await dropped();
  };
  const was = await names();
  if (was.length < 2) throw new Error('THE VETERAN HAS TOO FEW DEPLOYED TO SWAP');
  await drag(page.locator('.sheet.is-top .roster__slot:not(.is-free)').nth(1), page.locator('.sheet.is-top .roster__slot:not(.is-free)').nth(0), 'army-drag');
  const swapped = await names();
  if (swapped[0] !== was[1] || swapped[1] !== was[0]) throw new Error('A SLOT DROPPED ON ANOTHER DID NOT CHANGE PLACES WITH IT');
  if (await page.locator('.sheet.is-top .sp-head').count()) throw new Error('A DRAG OPENED A CARD');
  if (await page.locator('.dragghost:not([hidden])').count()) throw new Error('THE GHOST STAYED AFTER THE DROP');
  const n0 = await count();
  await page.locator('.sheet.is-top .roster__slot-x').first().click(); await settle();
  if ((await count()) === n0) throw new Error('THE SLOT’S X DID NOT TAKE IT OUT');
  if (await page.locator('.sheet.is-top .sp-head').count()) throw new Error('THE X OPENED A CARD');
  await drag(page.locator('.sheet.is-top .roster__row:not(.is-on) .roster__who').first(), page.locator('.sheet.is-top .roster__slot.is-free').first());
  if ((await count()) !== n0) throw new Error('A RESERVE ROW DROPPED ON A FREE SLOT DID NOT JOIN THE SQUAD');
  await drag(page.locator('.sheet.is-top .roster__slot:not(.is-free)').first(), page.locator('.sheet.is-top .rostabs'));
  if ((await count()) === n0) throw new Error('A SLOT DROPPED ON THE LIST WAS NOT TAKEN OUT');
  // Auto Deploy puts the strongest in, and is spent once they are.
  const auto = page.locator('.sheet.is-top .btn', { hasText: 'Auto Deploy' });
  if (await auto.isEnabled()) { await auto.click(); await settle(); }
  if (await auto.isEnabled()) throw new Error('AUTO DEPLOY LEFT A STRONGER SQUAD UNMADE');
  await scrollSheet('head'); await snap('army-edit');
  await close();
  // ARMY: ORDERS: the standing orders change and hold.
  // The standing orders are set on the screen itself, a tap each, and say what the one set does.
  await page.locator('.ordersband__one', { hasText: 'Protect The Hunter' }).click(); await settle();
  if (!(await page.locator('.ordersband__one.is-on', { hasText: 'Protect The Hunter' }).count())) throw new Error('THE STANDING ORDERS DID NOT CHANGE');
  if (!(await page.locator('.ordersband__desc', { hasText: 'about to hit you' }).count())) throw new Error('THE ORDERS DO NOT SAY WHAT THE ONE SET DOES');
  await page.locator('.ordersband').scrollIntoViewIfNeeded(); await snap('orders', true);
  // The orders are the army's alone: no Shadow takes orders of its own.
  if (await page.locator('.ordrow, .chip--btn', { hasText: 'Army Orders' }).count()) throw new Error('A SHADOW STILL TAKES ORDERS OF ITS OWN');
}
