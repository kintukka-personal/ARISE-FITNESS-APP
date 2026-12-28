/** The Quests log, its windows, the Daily Quests all done and a rank waiting. */
import { fixture, seed, today } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 14;

export async function run(ctx) {
  const { phone, settle, snap, close, nav, scrollSheet } = ctx;
  let page = await phone(fixture('veteran'));
  await nav('quests');
  await snap('quests');
  if (!(await page.locator('.assoccard').isVisible())) throw new Error('RYN’S ASSOCIATION QUEST IS NOT ON THE QUESTS SCREEN');
  await snap('quests-full', true);
  // The veteran is C-Rank: Ascension opens at S-Rank, so neither the Trial nor the Chosen is here yet.
  if (await page.locator('.qrow--trial, .qrow--chosen').count()) throw new Error('THE TRIAL OR THE CHOSEN SHOWED BELOW S-RANK');
  // What waits on the hunter first, Ryn's job; then today, this week and the long roads, the next reset beside its group.
  if (!(await page.locator('.assoccard .assoccard__row').count())) throw new Error('RYN’S CARD IS NOT SHAPED AS THE LOG’S ROWS');
  const groups = await page.locator('.qlog .qgroup').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  if (groups.join('|') !== 'Today|This week|Long roads') throw new Error(`THE LOG IS NOT GROUPED BY WHEN IT ENDS (${groups.join(', ')})`);
  if ((await page.locator('.qgroup__head small .num').count()) < 2) throw new Error('THE DAY AND THE WEEK DO NOT SAY WHEN THEY END');
  if ((await page.locator('.qdaily__one').count()) !== 3) throw new Error('THE LOG DOES NOT LIST THE DAY’S THREE');
  // The Daily Quests head the log: a diamond to each on the track and a star for the bonus.
  if ((await page.locator('.qtrack__node').count()) !== 3 || !(await page.locator('.qtrack__star').count())) throw new Error('THE DAILY QUESTS HAVE NO TRACK TO THEIR BONUS');
  // A row's picture is drawn from where the quest stands.
  for (const sel of ['.qrow--rank .qrank', '.qrow--spire .qtower', '.qrow--secret .qrow__art .ico']) {
    if (!(await page.locator(sel).count())) throw new Error(`A QUEST ROW HAS NO PICTURE: ${sel}`);
  }
  for (const k of ['rank', 'spire', 'secret']) {
    await page.locator(`.qrow--${k}`).click(); await settle();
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
  if (!(await page.locator('.sysframe--gold.qsec--ascend .qascend').count())) throw new Error('A RANK WAITING DID NOT TURN THE ADVANCEMENT CARD GOLD');
  if (await page.locator('.qrow--rank .qrank').count()) throw new Error('A RANK WAITING IS STILL A PLAIN ROW');
  await page.locator('.qascend').scrollIntoViewIfNeeded(); await snap('quests-rank-ready');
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
  await close(); await close();
}
