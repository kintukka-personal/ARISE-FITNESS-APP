/** A Red Gate, set on its brief and entered, and a horde fought: a crowd on the field, and none of it off the screen. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 12;

export async function run(ctx) {
  const { phone, settle, snap, drain, scrollSheet, close, enterGate, nextTurn, nav } = ctx;
  let page = await phone(fixture('ascended'));
  await nav('gates');
  await page.locator('.gradar__all').click(); await settle();
  await page.locator('.sheet.is-top .gaterow[data-rank="B"]').first().click();
  await page.waitForSelector('.sheet.is-top .bhero:not(.is-pending)'); await settle(); await drain();
  const xp = async () => parseInt((await page.locator('.sheet.is-top .breward.is-xp').innerText()).replace(/\D/g, ''), 10);
  const plain = await xp();
  const flip = page.locator('.sheet.is-top .redswitch');
  if ((await flip.count()) !== 1) throw new Error('A B-RANK BRIEF OFFERS NO RED GATE');
  await flip.click(); await settle();
  if ((await flip.getAttribute('aria-checked')) !== 'true') throw new Error('THE RED GATE SWITCH DID NOT TURN');
  if (!/B-Rank Red Gate/.test(await page.locator('.sheet.is-top .bhero').innerText())) throw new Error('THE HEAD DOES NOT SAY RED GATE');
  if (!((await xp()) > plain)) throw new Error('A RED GATE PAYS NO MORE ON ITS BRIEF');
  await page.waitForSelector('.sheet.is-top .bhero:not(.is-pending)'); await settle();
  await snap('brief-red');
  await page.locator('.sheet.is-top .vcard--foes').click(); await settle(); await scrollSheet('foot');
  if (!(await page.locator('.sheet.is-top .pmembers__unmet', { hasText: 'Weak creatures' }).count())) throw new Error('THE ENEMIES SAY NOTHING OF THE WEAK');
  await snap('enemies-weak'); await close();
  await enterGate('text=Enter The Red Gate');
  if (!(await page.locator('.arena__head .arena__red', { hasText: 'Red Gate' }).count())) throw new Error('A RED GATE IS NOT NAMED IN ITS HEAD');
  await snap('arena-red-gate');

  // A horde's room, and the fight in it.
  page = await phone(fixture('horde'));
  await drain();
  await page.locator('text=Go Back In').first().click(); await page.waitForSelector('.dmap'); await settle();
  const room = page.locator('button.droom.is-horde.is-next').first();
  if (!(await room.count())) throw new Error('A HORDE BESIDE THE HUNTER IS NOT ON THE PLAN');
  if (!/\d+ weak creatures/.test(await room.getAttribute('aria-label'))) throw new Error('A HORDE IS NOT READ ALOUD WITH ITS COUNT');
  await snap('arena-map-horde');
  await room.click(); await nextTurn(); await settle();
  const foes = page.locator('.foe:not(.is-down)');
  if ((await foes.count()) < 8) throw new Error(`A HORDE OF ${await foes.count()}`);
  const out = await foes.evaluateAll((els) => els.filter((el) => { const b = el.getBoundingClientRect(); return b.left < -4 || b.right > innerWidth + 4 || b.top < 0 || b.bottom > innerHeight; }).length);
  if (out) throw new Error(`${out} OF A HORDE STAND OFF THE SCREEN`);
  await snap('arena-horde');
}
