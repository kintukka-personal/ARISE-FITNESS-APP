/** The ascended hunter, S-Rank: Status and its climb to Sovereign, Quests, Ryn's report, the Trial's and the Chosen's windows. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 12;

export async function run(ctx) {
  const { phone, settle, snap, drain, close, nav } = ctx;
  const page = await phone(fixture('ascended'));
  // With no point to spend, a stat on the Status sheet opens the one stat tooltip, never a window.
  {
    await nav('inventory');
    await page.locator('[data-hub="status"]').click(); await settle();
    if ((await page.locator('.sheet.is-top .attrs__head b').innerText()).trim() !== '0') throw new Error('THE ASCENDED FIXTURE HAS POINTS TO SPEND');
    // At S-Rank the climb runs to Sovereign: a notch to each level from 70 to 100, every tenth marked under it.
    if ((await page.locator('.sheet.is-top .stclimb__next .rclclimb__notches > i').count()) !== 30) throw new Error('THE CLIMB TO SOVEREIGN DOES NOT NOTCH EACH LEVEL FROM 70');
    if ((await page.locator('.sheet.is-top .stclimb__next .rclclimb__marks > small').allInnerTexts()).join() !== '80,90') throw new Error('THE CLIMB TO SOVEREIGN DOES NOT MARK EVERY TENTH LEVEL');
    await page.locator('.sheet.is-top .stclimb__next').screenshot({ path: `${ctx.out}/status-sovereign-climb.png` });
    await snap('status-sovereign');
    await page.locator('.sheet.is-top .statrow').first().click(); await settle();
    if (await page.locator('.syswin', { hasText: /Stat:/i }).count()) throw new Error('A STAT ON THE STATUS SHEET STILL OPENS A WINDOW');
    if (!(await page.locator('.tip.tip--system .tip__kind', { hasText: /^Stat$/i }).isVisible())) throw new Error('A STAT ON THE STATUS SHEET DID NOT OPEN ITS TOOLTIP');
    if (!(await page.locator('.tip.tip--system', { hasText: 'Ability Points take it to' }).count())) throw new Error('THE STATUS SHEET\'S STAT TOOLTIP IS NOT THE STATS SHEET\'S');
    await snap('status-stat-tip');
    await page.keyboard.press('Escape'); await settle();
    await close();
  }
  await nav('quests');
  await snap('asc-quests', true);
  if (!(await page.locator('.qrow--trial').isVisible())) throw new Error('THE TRIAL IS NOT ON THE QUESTS SCREEN AT S-RANK');
  if (!(await page.locator('.qrow--chosen').isVisible())) throw new Error('THE CHOSEN IS NOT ON THE QUESTS SCREEN AT S-RANK');
  // Ryn's job is done: reporting it pays, then he hands over the next.
  // A job done: its row is the report, gold, the strip along its foot naming it and its pay.
  if (!(await page.locator('.assoccard__row.is-report .assoccard__report', { hasText: 'Report To Ryn' }).count())) throw new Error('A JOB DONE IS NOT ITS OWN REPORT');
  await page.locator('.assoccard').scrollIntoViewIfNeeded(); await snap('assoc-done');
  await page.locator('.assoccard__row.is-report').click();
  await page.waitForSelector('.syswin--coach', { timeout: 5000 });
  // His line types itself out.
  await page.waitForSelector('.syswin__foot .btn'); await snap('assoc-paid');
  for (let i = 0; i < 8 && !(await page.locator('.syswin--coach', { hasText: /“?[A-Z]/ }).filter({ hasNotText: 'Received' }).count()); i++) {
    await page.locator('.syswin__foot .btn').last().click(); await settle();
  }
  await page.waitForSelector('.syswin__foot .btn'); await snap('assoc-next');
  await drain();
  if (await page.locator('.assoccard__row.is-report').count()) throw new Error('THE REPORT LEFT THE JOB IN HAND');
  await snap('assoc-card');
  for (const k of ['trial', 'chosen']) {
    await page.locator(`.qrow--${k}`).click(); await settle();
    if (!(await page.locator(`.sheet.is-top .quest-${k}`).isVisible())) throw new Error(`THE ${k.toUpperCase()} ROW DID NOT OPEN ITS WINDOW`);
    await snap(`quest-${k}`); await close();
  }
  // A whole build, as the sky draws it.
  await nav('inventory');
  await page.locator('[data-hub="skills"]').click(); await snap('asc-skills'); await close();
}
