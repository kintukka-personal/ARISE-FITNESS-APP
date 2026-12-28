/** The enemies on the brief: their card, their window, and a creature's and the boss's own cards. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 9;

export async function run(ctx) {
  const { phone, settle, snap, close, openBrief } = ctx;
  const page = await phone(fixture('veteran'));

  await openBrief();
  // The enemies are a row over the party's: their power, and a face to each creature, the boss first.
  const frow = page.locator('.sheet.is-top .vcard--foes');
  if (!(await frow.count())) throw new Error('THE BRIEF HAS NO ENEMIES CARD');
  const order = await page.locator('.sheet.is-top .vcard').evaluateAll((els) => els.map((el) => el.classList.contains('vcard--foes') ? 'foes' : 'party'));
  if (order.join(',') !== 'foes,party') throw new Error('THE ENEMIES DO NOT STAND OVER THE PARTY');
  const kinds = await frow.locator('.vcard__face').evaluateAll((els) => els.map((el) => [...el.classList].find((c) => c.startsWith('is-'))));
  if (kinds[0] !== 'is-boss') throw new Error('THE ENEMIES DO NOT OPEN ON THE BOSS');
  if (kinds.includes('is-elite') && kinds[1] !== 'is-elite') throw new Error('THE GATEKEEPER DOES NOT STAND NEXT AFTER THE BOSS');
  if ((await frow.locator('.vcard__face').count()) < 2) throw new Error('THE ENEMIES SHOW NO CREATURES');
  if (await page.locator('.sheet.is-top .vcard--foes', { hasText: /Shadows bound|while Burning|while Stunned|Blueprint \+1/ }).count()) throw new Error('THE ENEMIES STILL SHOW DROPS OR SHADOWS');
  await frow.scrollIntoViewIfNeeded(); await snap('brief-versus');
  // The enemies' window, laid as the party's: their power split by who brings it, their habits, a row to each creature.
  const foeFaces = await frow.locator('.vcard__face').count();
  await frow.click(); await settle();
  if (!(await page.locator('.sheet.is-top .pwin.is-foes').isVisible())) throw new Error('THE ENEMIES CARD DID NOT OPEN THEIR WINDOW');
  if (!(await page.locator('.sheet.is-top .pwin.is-foes .pwin__split i').count())) throw new Error('THE ENEMIES WINDOW DOES NOT SPLIT THEIR POWER');
  if ((await page.locator('.sheet.is-top .pwin.is-foes .pmember').count()) !== foeFaces) throw new Error('THE ENEMIES WINDOW DOES NOT LIST EVERY FACE THE CARD SHOWS');
  if ((await page.locator('.sheet.is-top .pmember.is-boss').first().locator('.pmember__stat').count()) !== 4) throw new Error('THE BOSS DOES NOT SET OUT ITS FOUR NUMBERS');
  await snap('enemies-window');
  if (await page.locator('.sheet.is-top .pbonus.is-habit').count()) {
    await page.locator('.sheet.is-top .pbonus.is-habit').first().scrollIntoViewIfNeeded(); await page.locator('.sheet.is-top .pbonus.is-habit').first().click(); await settle();
    if (!(await page.locator('.tip .tip__kind', { hasText: /^Habit$/i }).isVisible())) throw new Error('A HABIT CARD DID NOT OPEN ITS TOOLTIP');
    await snap('enemies-habit-tip');
    await page.keyboard.press('Escape'); await settle();
  }
  await page.locator('.sheet.is-top .pwin.is-foes .pmembers').scrollIntoViewIfNeeded(); await snap('enemies-creatures');
  // A creature's portrait opens its card: its habits, a fact to a line, its statuses and its special drop.
  await page.locator('.sheet.is-top .pmember.is-mob button.pmember__hit, .sheet.is-top .pmember.is-elite button.pmember__hit').first().click(); await settle();
  if (!(await page.locator('.sheet.is-top .bcreature').count())) throw new Error('A CREATURE’S ROW OPENED NO CARD');
  if (!(await page.locator('.sheet.is-top .bcreature [aria-label="Special drop"] .bhabit__name').count())) throw new Error('THE CREATURE CARD STATES NO SPECIAL DROP');
  if (!(await page.locator('.sheet.is-top .bcreature .bbox__head', { hasText: 'Special drop' }).count())) throw new Error('THE CREATURE CARD DOES NOT SAY SPECIAL DROP');
  if (await page.locator('.sheet.is-top .bcreature', { hasText: /by grade/ }).count()) throw new Error('A CREATURE CARD GIVES A HABIT BY GRADE, NOT ITS OWN NUMBERS');
  await snap('brief-creature');
  // Its statuses are words, never pills, and each word opens what the ward does.
  if (await page.locator('.sheet.is-top .bcreature [aria-label="Statuses"] .sp-tag, .sheet.is-top .bcreature [aria-label="Statuses"] .chip').count()) throw new Error('A CREATURE\'S STATUSES ARE PILLS');
  {
    const word = page.locator('.sheet.is-top .bcreature .bwards .wardword').first();
    if (await word.count()) {
      await word.scrollIntoViewIfNeeded(); await word.click(); await settle();
      if (!(await page.locator('.tip.tip--gate .tip__kind', { hasText: /Immune|Resists/i }).isVisible())) throw new Error('A CREATURE\'S STATUS TAPPED DID NOT SAY WHAT IT WARDS OFF');
      await snap('brief-creature-ward');
      await page.keyboard.press('Escape'); await settle();
    }
  }
  // A status a habit or the special drop names (Broken, Stunned) is a word that opens what it does.
  {
    const word = page.locator('.sheet.is-top .bcreature .bhabit .kwtip').first();
    if (await word.count()) {
      await word.scrollIntoViewIfNeeded(); await word.click(); await settle();
      if (!(await page.locator('.tip.tip--gate .tip__kind', { hasText: /^Status$/i }).isVisible())) throw new Error('A STATUS IN A CREATURE\'S HABIT TAPPED DID NOT SAY WHAT IT DOES');
      await snap('brief-creature-habit-tip');
      await page.keyboard.press('Escape'); await settle();
    } else throw new Error('NO STATUS IN THE CREATURE CARD\'S HABITS OR DROP OPENS A TOOLTIP');
  }
  await close();
  await page.locator('.sheet.is-top .pmember.is-boss button.pmember__hit').click(); await settle();
  if (!(await page.locator('.sheet.is-top .bcreature', { hasText: 'Gate boss' }).count())) throw new Error('THE BOSS’S ROW OPENED NO CARD');
  await snap('brief-boss');
  await close();
  // The creature card closed, the enemies' window stands; closed, the brief.
  await close();
  if (!(await page.locator('.sheet.is-top .vcard--foes').count())) throw new Error('CLOSING THE ENEMIES WINDOW DID NOT RETURN TO THE BRIEF');
}
