/** Ascension at S-Rank: its walkthrough, the climb, the marks and the Trial's brief. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 14;

export async function run(ctx) {
  const { phone, settle, snap, close, nav, scrollSheet, chip } = ctx;
  const page = await phone(fixture('ascended'));
  await nav('gates');
  if (!(await page.locator('.ghcard.is-ascension').isVisible())) throw new Error('THE ASCENSION CARD IS MISSING AT S-RANK');
  await page.locator('.ghcard.is-ascension').scrollIntoViewIfNeeded(); await snap('gates-ascension');
  if (await page.locator('.gatehome', { hasText: /To open Ascension|Face The Trial|opens again tomorrow|Chosen in the world/ }).count()) throw new Error('THE TRIAL OR THE CHOSEN IS ON THE GATES SCREEN ITSELF');
  // The first open walks the hunter through the sheet, a part at a time.
  await page.locator('.ghcard.is-ascension').click();
  await page.waitForSelector('.tour__card--app', { timeout: 5000 });
  for (let i = 1; await page.locator('.tour').isVisible().catch(() => false); i++) {
    await snap(`ascension-tour-${i}`);
    await page.locator('.tour').click({ position: { x: 10, y: 10 } });
    if (i > 8) throw new Error('THE ASCENSION WALKTHROUGH DID NOT END');
  }
  await snap('ascension', true);
  // The dial and the climb at the window's top: a rung to each level, the one entered at marked.
  if (!(await page.locator('.sheet.is-top .ascdial__level').count())) throw new Error('ASCENSION HAS NO DIAL');
  if (!(await page.locator('.sheet.is-top .ascfloor.is-here').count())) throw new Error('THE CLIMB DOES NOT MARK THE LEVEL ENTERED AT');
  if (!(await page.locator('.sheet.is-top .ascsummit').count())) throw new Error('THE NEXT LEVEL HAS NO CHALLENGE CARD');
  if (await page.locator('.sheet.is-top .markgrid').count()) throw new Error('THE MARKS STILL SIT AT THE FOOT OF ASCENSION');
  await scrollSheet('head'); await snap('ascension-top');
  // Setting a mark is the System's offer.
  // The marks as seals: a card to each, the one that can take a set glowing; a tap offers it, the seal before and after under the lines.
  // The marks have their own window, opened from Ascension's Marks card.
  await page.locator('.sheet.is-top .ascmarks').scrollIntoViewIfNeeded(); await snap('ascension-foot');
  await page.locator('.sheet.is-top .ascmarks').click(); await settle();
  if ((await page.locator('.sheet.is-top .markcard').count()) !== 5) throw new Error('THE MARKS ARE NOT A SEAL EACH');
  await snap('marks');
  await page.locator('.sheet.is-top .markcard.is-ready').first().click(); await settle();
  if ((await page.locator('.syswin .markstamp .markseal').count()) !== 2) throw new Error('THE MARK\'S OFFER DOES NOT SHOW ITS SEAL BEFORE AND AFTER');
  await snap('mark-offer');
  if (!(await page.locator('.syswin.sysframe', { hasText: 'Would you like to set this mark?' }).isVisible())) throw new Error('THE MARK IS NOT OFFERED IN THE SYSTEM’S WINDOW');
  await page.locator('.syswin__foot .btn', { hasText: 'Cancel' }).click(); await settle();
  await close();
  // The proof is done, so the Trial stands open from here: its brief is the System's, and the Association sends no one.
  await page.locator('.sheet.is-top .btn', { hasText: 'Face The Trial' }).click(); await snap('trial-brief', true);
  if (await page.locator('.sheet.is-top', { hasText: 'Association file' }).count()) throw new Error('THE TRIAL CARRIES AN ASSOCIATION FILE');
  if (await page.locator('.sheet.is-top [data-chip="feats"]').count()) throw new Error('THE TRIAL HOLDS FEATS');
  await chip('file');
  if ((await page.locator('.sheet.is-top .bfacts > div').count()) !== 3) throw new Error('THE TRIAL’S FACTS COUNT ITS CHOSEN TWICE');
  if (!(await page.locator('.sheet.is-top .bfacts dt', { hasText: 'Last Chosen' }).count())) throw new Error('THE TRIAL DOES NOT NAME ITS LAST CHOSEN');
  await close();
  await page.locator('.sheet.is-top .vcard--party').scrollIntoViewIfNeeded(); await settle();
  if (!(await page.locator('.sheet.is-top .vcard--party .vcard__face.is-you').count())) throw new Error('THE TRIAL’S PARTY HOLDS NO ONE');
  if (await page.locator('.sheet.is-top .vcard--party .vcard__face.is-ally').count()) throw new Error('AN ASSOCIATION HUNTER IS IN THE TRIAL');
  await snap('trial-brief-party');
}
