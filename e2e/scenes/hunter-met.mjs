/** A hunter partied with before, and a Gate with nothing left to earn on it, on the brief the day draws first. */
import { fixture, seed } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 8;

export async function run(ctx) {
  const { phone, settle, snap, close, openBrief, chip } = ctx;
  // The day draws the Gate and who comes with it, so its first brief is read for both.
  let page = await phone(fixture('veteran'));
  await openBrief();
  const gid = await page.locator('.sheet.is-top .brief').getAttribute('data-gate');
  await page.locator('.sheet.is-top .vcard--party').click(); await settle();
  const metHunter = await page.locator('.sheet.is-top .bformation__ally').first().getAttribute('data-hunter');

  // The same hunter, met again on the same Gate, with a record behind them: their card's Together tells it. And that
  // Gate with every Feat met and every medal earned.
  page = await phone(seed(fixture('veteran'), (x) => {
    x.gates.walked = { ...(x.gates.walked ?? {}), [metHunter]: { runs: 7, carried: 1, kills: 23, bosses: 4, first: '2026-01-02', last: '2026-01-20' } };
    x.gates.together = { ...(x.gates.together ?? {}), [metHunter]: 5 };
    x.gates.feats = { ...(x.gates.feats ?? {}), [gid]: ['unbroken', 'swift', 'breaker', 'keeper', 'thorough', 'steady'] };
    x.gates.par = { ...(x.gates.par ?? {}), [gid]: 'gold' };
    x.gates.parBest = { ...(x.gates.parBest ?? {}), [gid]: 11 };
  }));
  await openBrief();
  await page.locator('.sheet.is-top .vcard--party').click(); await settle();
  await page.locator(`.sheet.is-top .bformation__ally[data-hunter="${metHunter}"]`).click(); await settle();
  if (!(await page.locator('.sheet.is-top .hc-history__lead', { hasText: /7\s*Gates together/i }).count())) throw new Error('A HUNTER PARTIED WITH BEFORE DOES NOT COUNT THE GATES WALKED TOGETHER');
  if (!(await page.locator('.sheet.is-top .hc-history__lead', { hasText: /most frequent partner|only partner/ }).count())) throw new Error('WHERE THEY STAND AMONG YOUR PARTNERS IS NOT SAID PLAINLY');
  // How the Gates ended, one bar split cleared, carried out and withdrawn from: 5, 1 and 1 of the 7.
  if ((await page.locator('.sheet.is-top .hc-history__bar > i').count()) !== 3) throw new Error('THE HISTORY DOES NOT SPLIT HOW THE GATES ENDED');
  await page.locator('.sheet.is-top .huntercard .section', { hasText: 'History' }).scrollIntoViewIfNeeded(); await snap('hunter-card-together');
  // The card, then the party window, back to the brief.
  await close(); await close();
  // Every Feat met and every medal earned: one gold row for each, a tap telling what they asked.
  if ((await page.locator('.sheet.is-top .brief').getAttribute('data-gate')) !== gid) throw new Error('THE SAME GATE DID NOT OPEN AGAIN');
  await chip('feats');
  if (await page.locator('.sheet.is-top .bfeat').count() || (await page.locator('.sheet.is-top .bdone--feats .bdone__star').count()) !== 3) throw new Error('THREE FEATS MET ARE NOT ONE ROW OF THREE STARS');
  await snap('brief-done');
  await page.locator('.sheet.is-top .bdone--feats .bdone__star').nth(2).click(); await settle();
  if (!(await page.locator('.tip .tip__kind', { hasText: /^Feat$/i }).isVisible())) throw new Error('A STAR OF THE FEATS MET DID NOT TELL ITS FEAT');
  await snap('brief-done-feat-tip');
  await page.keyboard.press('Escape'); await settle();
  await close(); await chip('par');
  if (await page.locator('.sheet.is-top .bpar__row').count() || !(await page.locator('.sheet.is-top .bdone--par', { hasText: 'Best: 11 rounds' }).count())) throw new Error('EVERY MEDAL EARNED IS NOT ONE ROW WITH THE BEST');
  await page.locator('.sheet.is-top .bdone--par').click(); await settle();
  if (!(await page.locator('.tip', { hasText: /Bronze within \d+ rounds, Silver within \d+, Gold within \d+/ }).isVisible())) throw new Error('THE MEDALS EARNED DID NOT TELL WHAT EACH ASKED');
  await snap('brief-done-par-tip');
}
