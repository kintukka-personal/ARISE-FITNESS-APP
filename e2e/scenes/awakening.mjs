/** The ascended hunter's army: a star waiting on Igris, its Awakening, and every ready Shadow claimed at once. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 18;

export async function run(ctx) {
  const { phone, motion, edit, settle, snap, hold, drain, close, nav } = ctx;
  const page = await phone(fixture('ascended'));
  // Igris, Ascendant at the top with two stars and the Essence for a third: the Awakening panel and its hold.
  await nav('shadows');
  await snap('asc-shadows', true);
  await page.locator('.armystage__stage').click(); await snap('asc-army'); await snap('asc-army-full', true);
  await page.locator('.sheet.is-top .roster__view[aria-label="Grid"]').click(); await snap('asc-army-grid', true);
  await page.locator('.sheet.is-top .roster__view[aria-label="List"]').click(); await settle();
  await page.locator('.sheet.is-top .roster__row .roster__who', { hasText: 'Igris' }).first().click(); await settle();
  // A star waiting turns its card's head gold, and a tap on the head opens the Awakening.
  if (!(await page.locator('.sheet.is-top .sp-head.is-call', { hasText: 'Awakening ready' }).count()) || !(await page.locator('.sheet.is-top .sp-row__rank .sp-rank.is-ready', { hasText: 'Ascendant' }).count())) throw new Error('A STAR WAITING DOES NOT TURN THE CARD GOLD');
  // Nothing in the head runs past its edge, the longest rank, `Ascendant`, and the `Awakening ready` mark included.
  {
    const off = await page.evaluate(() => {
      const head = document.querySelector('.sheet.is-top .sp-head--shadow');
      if (!head) return ['no head'];
      const edge = head.getBoundingClientRect().right;
      return [...head.querySelectorAll('.sp-rank, .sp-head__state, .sp-head__call, .sp-tag, .sp-xp__n, .sp-row__power')]
        .filter((el) => el.getBoundingClientRect().right > edge - 2).map((el) => el.textContent.trim());
    });
    if (off.length) throw new Error(`THE SHADOW CARD'S HEAD RUNS PAST ITS EDGE: ${off.join(', ')}`);
  }
  await snap('shadow-ascendant');
  await page.locator('.sheet.is-top .sp-head.is-call .sp-head__who').click({ position: { x: 4, y: 4 } }); await settle();
  if (!(await page.locator('.sheet.is-top .sp-awaken.promote').count())) throw new Error('THE AWAKENING DID NOT WAIT ON THE HUNTER');
  await snap('shadow-awaken');
  await motion(true);
  await hold('.sheet.is-top .sp-awaken .holdbtn');
  await page.waitForSelector('.syswin', { timeout: 6000 }); await snap('shadow-awakened');
  if (!(await page.locator('.syswin', { hasText: 'has awakened' }).isVisible())) throw new Error('THE AWAKENING WAS NOT REPORTED');
  await page.locator('.syswin__foot .btn').last().click(); await motion(false); await settle();
  if (await page.locator('.sheet.is-top .sp-awaken').count()) throw new Error('THE AWAKENING STAYED OPEN AFTER IT WAS TAKEN');
  await close(); await close();
  // The Ready count claims every ready Shadow at once: the System's offer, the cinematic once, and one window for all.
  // The awakening spent the Essence, so the save is given more, and two Shadows at their caps are ready again.
  await edit((x) => { x.shadows.essence = 200; }); await drain();
  await nav('shadows');
  await page.locator('.armystage__stage').click(); await settle();
  if (!(await page.locator('.sheet.is-top .roster__ready').count())) throw new Error('THE READY COUNT IS NOT A BUTTON WHILE SHADOWS ARE READY');
  {
    const n = Number((await page.locator('.sheet.is-top .roster__ready b').innerText()).trim());
    await page.locator('.sheet.is-top .roster__ready').click(); await settle();
    if (!(await page.locator('.syswin', { hasText: /Would you like to (promote|awaken)/ }).isVisible())) throw new Error('THE READY COUNT DID NOT OFFER TO CLAIM THEM ALL');
    await snap('claim-all-offer');
    await motion(true);
    await page.locator('.syswin__foot .btn', { hasText: /Promote All|Awaken All/ }).click();
    await page.waitForSelector('.syswin', { timeout: 12000 }); await snap('claim-all-window');
    if (!(await page.locator('.syswin', { hasText: /has been promoted|has awakened/ }).isVisible())) throw new Error('CLAIMING THEM ALL WAS NOT REPORTED');
    await page.locator('.syswin__foot .btn').last().click();
    await page.waitForFunction(() => !document.querySelector('canvas.arrival'), null, { timeout: 8000 });
    await motion(false); await settle();
    const after = await page.locator('.sheet.is-top .roster__ready b').count() ? Number((await page.locator('.sheet.is-top .roster__ready b').innerText()).trim()) : 0;
    if (after >= n) throw new Error('CLAIMING THEM ALL LEFT AS MANY WAITING');
    await snap('claim-all-after');
  }
}
