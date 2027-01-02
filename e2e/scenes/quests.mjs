/** The Quests log, its windows, the Daily Quests all done and a rank waiting. */
import { fixture, seed, today } from '../lib.mjs';

/** The screen is one screen: on any phone nothing on it waits under a scroll, stands behind the bar or is cut. */
async function fits(page, what) {
  const was = page.viewportSize();
  for (const size of [was, { width: 412, height: 760 }, { width: 375, height: 667 }, { width: 360, height: 640 }]) {
    await page.setViewportSize(size);
    const bad = await page.evaluate(() => {
      const out = [], log = document.querySelector('.qlog');
      const over = document.documentElement.scrollHeight - innerHeight;
      if (over > 0) out.push(`scrolls ${over}px`);
      if (log.lastElementChild.getBoundingClientRect().bottom > document.querySelector('.navbar').getBoundingClientRect().top) out.push('runs under the bar');
      for (const e of log.querySelectorAll('.qdaily, .qtile, .assoccard')) if (e.scrollHeight > e.clientHeight + 1) out.push(`${e.id} spills`);
      for (const e of log.querySelectorAll('.qtile__name')) if (e.scrollWidth > e.clientWidth) out.push(`${e.textContent} is cut`);
      return out;
    });
    if (bad.length) throw new Error(`THE QUESTS SCREEN DOES NOT FIT, ${what}, ${size.width}x${size.height}: ${bad.join(', ')}`);
  }
  await page.setViewportSize(was);
}

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 14;

export async function run(ctx) {
  const { phone, settle, snap, close, nav, scrollSheet, drain, hold } = ctx;
  let page = await phone(fixture('veteran'));
  await nav('quests');
  await snap('quests');
  if (!(await page.locator('.assoccard').isVisible())) throw new Error('RYN’S ASSOCIATION QUEST IS NOT ON THE QUESTS SCREEN');
  await fits(page, 'a C-Rank');
  // The veteran is C-Rank: Ascension opens at S-Rank, so neither the Trial nor the Chosen is here yet.
  if (await page.locator('.qtile--trial, .qtile--chosen').count()) throw new Error('THE TRIAL OR THE CHOSEN SHOWED BELOW S-RANK');
  // A tile to each longer quest, and the week's clock on the one that no other clock speaks for.
  const tiles = await page.locator('.qtiles .qtile').evaluateAll((els) => els.map((e) => e.id));
  if (tiles.join('|') !== 'quest-rift|quest-spire|quest-rank|quest-secret') throw new Error(`THE LONGER QUESTS ARE NOT EACH A TILE (${tiles.join(', ')})`);
  if (!(await page.locator('#quest-spire .qtile__side small').count())) throw new Error('THE WEEK DOES NOT SAY WHEN IT ENDS');
  // Ryn's card has him say the job.
  await page.locator('.assoccard').click(); await page.waitForSelector('.syswin.coachframe');
  await page.locator('.syswin').click(); await page.waitForSelector('.syswin__foot .btn'); await settle(); // a tap finishes its typing
  await snap('quests-ryn');
  if (!/Pays:/.test(await page.locator('.syswin').innerText())) throw new Error('RYN DOES NOT SAY WHAT THE JOB PAYS');
  await drain(); await settle();
  if ((await page.locator('.qdaily__one').count()) !== 3) throw new Error('THE LOG DOES NOT LIST THE DAY’S THREE');
  // The Daily Quests head the log: a part of the bar to each and a star for the bonus.
  if ((await page.locator('.qtrack__node').count()) !== 3 || !(await page.locator('.qtrack__star').count())) throw new Error('THE DAILY QUESTS HAVE NO TRACK TO THEIR BONUS');
  for (const t of ['rift', 'spire', 'rank', 'secret']) if (!(await page.locator(`#quest-${t} .qtile__art > *`).count())) throw new Error(`A QUEST TILE HAS NO PICTURE: ${t}`);
  for (const k of ['rank', 'spire', 'secret']) {
    await page.locator(`.qtile--${k}`).click(); await settle();
    if (!(await page.locator(`.sheet.is-top .quest-${k}`).isVisible())) throw new Error(`THE ${k.toUpperCase()} ROW DID NOT OPEN ITS WINDOW`);
    await snap(`quest-${k}`); await close();
  }

  // All three done, the Daily Quests fold to their head, `Complete` where the count stood; a tap still opens them.
  page = await phone(seed(fixture('veteran'), (x) => {
    x.contracts.day = today();
    for (const q of x.contracts.list) { q.got = q.need; q.done = true; }
    x.contracts.bonus = true;
  }));
  await nav('quests');
  if (await page.locator('.qdaily__one, .qdaily__bonus').count()) throw new Error('THE DAILY QUESTS DID NOT FOLD ONCE ALL WERE DONE');
  if ((await page.locator('.qdaily.is-done .qdaily__complete').innerText()).trim().toLowerCase() !== 'complete') throw new Error('THE FOLDED DAILY QUESTS DO NOT SAY COMPLETE');
  await snap('quests-daily-done');
  await page.locator('.qdaily').click(); await settle();
  if ((await page.locator('.sheet.is-top .contracts .contract').count()) !== 3) throw new Error('THE FOLDED DAILY QUESTS DID NOT OPEN THEIR WINDOW');
  await close();

  // A rank waiting: the Advancement card turns gold and alight, its window is RECLASSIFICATION, and the Status sheet's
  // line is a button to it. The veteran is lifted to the level B-Rank asks.
  page = await phone(seed(fixture('veteran'), (x) => { x.hunter.level = 35; x.hunter.xp = 0; }));
  await nav('quests');
  await fits(page, 'a rank waiting');
  if (!(await page.locator('.sysframe--gold.qsec--ascend .qascend').count())) throw new Error('A RANK WAITING DID NOT TURN THE ADVANCEMENT CARD GOLD');
  if (await page.locator('.qtile--rank').count()) throw new Error('A RANK WAITING IS STILL A PLAIN TILE');
  await snap('quests-rank-ready');
  await page.locator('.qascend').click(); await settle();
  if (!(await page.locator('.sheet.is-top .quest-rank.is-ready').isVisible())) throw new Error('THE READY RANK DID NOT OPEN ITS WINDOW');
  if (!(await page.locator('.sheet.is-top .syshead', { hasText: 'Reclassification' }).count()) || await page.locator('.sheet.is-top .syshead', { hasText: 'Quest Info' }).count()) throw new Error('THE RANK\'S WINDOW IS NOT HEADED RECLASSIFICATION');
  if (await page.locator('.sheet.is-top .quest-rank .sysrewards').count()) throw new Error('THE RANK\'S REWARDS ARE STILL A NUMBERED LIST');
  if ((await page.locator('.sheet.is-top .rclclimb__notches > i').count()) !== 15) throw new Error('THE CLIMB DOES NOT NOTCH EACH LEVEL FROM C-RANK TO B-RANK');
  if ((await page.locator('.sheet.is-top .rclclimb__notches > i.is-on').count()) !== 15) throw new Error('THE CLIMB IS NOT LIT ONCE THE LEVEL IS REACHED');
  if (!(await page.locator('.sheet.is-top .rankclaim .holdbtn').count())) throw new Error('THE READY RANK HAS NO HOLD');
  await snap('quest-rank-ready');
  await scrollSheet('foot'); await snap('quest-rank-ready-foot');
  await close();
  await nav('inventory');
  await page.locator('[data-hub="status"]').click(); await settle();
  if (!(await page.locator('.sheet.is-top .stclimb__go').isVisible())) throw new Error('THE STATUS SHEET DOES NOT OFFER THE RANK WAITING');
  // One arrow on it: the up mark, no chevron beside it.
  if ((await page.locator('.sheet.is-top .stclimb__go .ico').count()) !== 1) throw new Error('THE STATUS SHEET\'S RANK BUTTON CARRIES TWO ARROWS');
  await snap('status-rank-ready');
  await page.locator('.sheet.is-top .stclimb__go').click(); await settle();
  if (!(await page.locator('.sheet.is-top .quest-rank.is-ready').isVisible())) throw new Error('THE STATUS SHEET\'S RANK DID NOT OPEN ITS WINDOW');
  // Claimed: each blueprint the rank pays is a link in its window, and opens over it; closed, the window is still there.
  await hold('.sheet.is-top .rankclaim .holdbtn');
  const win = page.locator('.sysgate .syswin').last();
  await win.waitFor({ timeout: 15000 });
  for (let i = 0; i < 20 && !(await win.locator('.syswin__foot:not(.is-unsaid)').count()); i++) { await win.click({ position: { x: 20, y: 90 } }); await settle(); }
  if (!(await win.locator('.syslink').count())) throw new Error('THE RANK-UP DOES NOT LINK THE BLUEPRINTS IT PAID');
  if ((await win.locator('.syslink .gearpic').count()) !== (await win.locator('.syslink').count())) throw new Error('THE RANK-UP PAYS A BLUEPRINT WITH NO PICTURE');
  await snap('rank-up-window');
  const said = (await win.locator('.syslink').first().innerText()).replace(/^\[Item: |\]$/g, '');
  await win.locator('.syslink').first().click(); await settle();
  const over = page.locator('.sheet.is-top.is-over');
  if ((await over.getAttribute('aria-label')) !== said) throw new Error(`THE LINK DID NOT OPEN ${said}`);
  if (!(await over.evaluate((el) => { const r = el.querySelector('.recipe').getBoundingClientRect(); return !!document.elementFromPoint(r.left + r.width / 2, r.top + 40)?.closest('.sheet.is-over'); }))) throw new Error('THE BLUEPRINT OPENED UNDER THE WINDOW');
  await snap('rank-up-blueprint');
  await over.locator('[aria-label="Close"]').first().click(); await settle();
  if (!(await page.locator('.sysgate .syswin .syslink').count())) throw new Error('THE RANK-UP WINDOW WAS LOST WITH THE BLUEPRINT');
}
