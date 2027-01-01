/** The Inventory's hunter: their page, Status, Class, Stats, the skill tree and the dossier. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 24;

/**
 * Each of the four screens has one thing that moves of itself; what leans moves to answer the pointer and settles as it leaves,
 * and never unasked unless it is gold. A sheet over them pauses it all, and reduced motion stops it.
 */
async function alive({ nav, motion, sleep, settle, snap, close }, page) {
  await motion(true);
  const running = (at, loops) => page.evaluate(([at, loops]) => document.getAnimations()
    .filter((a) => a.playState === 'running' && (!loops || a.effect?.getTiming().iterations === Infinity) && a.effect?.target?.closest(at) && !a.effect.target.closest('.rifttear, .coachface, .gradar__mark')).map((a) => a.animationName), [at, loops]);
  for (const [screen, living, leans] of [['gates', '.gcard.is-near', '.gradar__gate:not(.is-shut, .is-none)'], ['quests', '.qsec--daily', '.qtile--secret'], ['shadows', '.armystage__stage', '.ordersband__one:not(.is-on)'], ['inventory', '.hstage', '.door[data-hub="stats"]']]) {
    const say = screen.toUpperCase();
    await nav(screen); await settle(); await sleep(700);
    if (!(await running(living, true)).length) throw new Error(`${say}: ${living} DOES NOT MOVE`);
    const restless = await running('.leans:not(.is-call)', true);
    if (restless.length) throw new Error(`${say}: WHAT WAITS ON NOTHING MOVES UNASKED (${restless.join(', ')})`);
    const one = page.locator(leans).first();
    await one.evaluate((e) => e.scrollIntoView({ block: 'center' })); await settle();
    const at = await one.boundingBox();
    const read = () => one.evaluate((e) => ({ lx: Number(e.style.getPropertyValue('--lx') || 0), lit: Number(getComputedStyle(e, '::before').opacity) }));
    await page.mouse.move(at.x + at.width * 0.8, at.y + at.height * 0.3); await sleep(260);
    const on = await read();
    if (on.lx < 0.3 || on.lit < 0.5) throw new Error(`${say}: ${leans} DOES NOT ANSWER THE POINTER (${JSON.stringify(on)})`);
    await snap(`${screen}-hover`);
    await page.mouse.move(2, 2); await sleep(520);
    const off = await read();
    if (off.lx || off.lit > 0.1) throw new Error(`${say}: ${leans} STAYS LIT WHEN THE POINTER HAS GONE (${JSON.stringify(off)})`);
  }
  // Under a sheet nobody sees it, so it waits.
  await page.locator('[data-hub="stats"]').click(); await settle(); await sleep(400);
  // In the windows a row answers as the screens' own pieces do, and what has a tooltip wears its ? while it is pointed at.
  const row = page.locator('.sheet.is-top .stattable__row').nth(2), mark = row.locator('.infotag__q');
  const seen = (l) => l.evaluate((e) => Number(getComputedStyle(e).opacity));
  if (await seen(mark)) throw new Error('A ? SHOWS BEFORE ITS ROW IS POINTED AT');
  await row.hover(); await sleep(300);
  if ((await seen(mark)) < 0.9) throw new Error('A ROW WITH A TOOLTIP SHOWS NO ? WHEN POINTED AT');
  if (!(await row.evaluate((e) => e.dataset.lean === 'row' && Number(getComputedStyle(e, '::before').opacity) > 0.5))) throw new Error('A ROW IN A WINDOW DOES NOT ANSWER THE POINTER');
  await snap('stats-hover');
  await page.mouse.move(2, 2); await sleep(200);
  const under = await running('.hstage, .door', true);
  if (under.length) throw new Error(`THE INVENTORY MOVES UNDER A SHEET (${under.join(', ')})`);
  await close();
  await motion(false);
  for (const screen of ['gates', 'quests', 'shadows', 'inventory']) {
    await nav(screen); await settle(); await sleep(60);
    const still = await running('.hstage, .gcard, .qsec--daily, .armystage, .leans, .ghcard', false);
    if (still.length) throw new Error(`${screen.toUpperCase()} MOVES WITH MOTION REDUCED (${still.join(', ')})`);
  }
}

export async function run(ctx) {
  const { phone, settle, snap, close, nav } = ctx;
  const page = await phone(fixture('veteran'));
  await nav('inventory');
  await settle();
  // The hunter's page: their figure in what they wear at its head, opening Equipment; then a door to each part of them.
  if (!(await page.locator('.hstage[data-hub="equipment"] .fig__l').first().count())) throw new Error('THE HUNTER HAS NO FIGURE AT THE HEAD OF THE INVENTORY');
  for (const k of ['status', 'skills', 'stats', 'inventory', 'forge', 'exchange']) if (!(await page.locator(`.door[data-hub="${k}"]`).isVisible())) throw new Error(`THE INVENTORY HAS NO DOOR TO ${k.toUpperCase()}`);
  await alive(ctx, page);
  await snap('inventory');
  await snap('inventory-full', true);
  await page.locator('[data-hub="status"]').click(); await snap('status', true);
  // The climb to the next rank: a notch to each level from C-Rank's 20 to B-Rank's 35, the level pinned on it.
  if ((await page.locator('.sheet.is-top .stclimb__next .rclclimb__notches > i').count()) !== 15) throw new Error('THE STATUS SHEET DOES NOT DRAW THE CLIMB TO THE NEXT RANK');
  if (!(await page.locator('.sheet.is-top .stclimb__next .rclclimb__pin', { hasText: 'Level 32' }).count())) throw new Error('THE CLIMB DOES NOT PIN THE HUNTER\'S LEVEL');
  // With no point to spend, a stat tapped tells what it is in the one tooltip, never a window.
  if ((await page.locator('.sheet.is-top .attrs__head b').innerText()).trim() === '0') {
    await page.locator('.sheet.is-top .statrow').first().click(); await settle();
    if (await page.locator('.syswin', { hasText: /Stat:/i }).count()) throw new Error('A STAT ON THE STATUS SHEET STILL OPENS A WINDOW');
    if (!(await page.locator('.tip.tip--system .tip__kind', { hasText: /^Stat$/i }).isVisible())) throw new Error('A STAT ON THE STATUS SHEET DID NOT OPEN ITS TOOLTIP');
    await snap('status-stat-tip');
    await page.keyboard.press('Escape'); await settle();
  }
  // STATUS is the source's window: its fields as plain lines beside the level, no box round each.
  if (!(await page.locator('.sheet.is-top .sthead__lv').count())) throw new Error('THE STATUS SHEET HAS NO LEVEL AT ITS HEAD');
  if (await page.locator('.sheet.is-top .status .sysfield').count()) throw new Error('THE STATUS SHEET STILL BOXES ITS FIELDS');
  // A potion held is drunk before one is bought, and its offer can be told not to ask again.
  if (!(await page.locator('.sheet.is-top .vital .vital__drink.is-held').count())) throw new Error('THE HELD POTION DOES NOT SHOW');
  await page.locator('.sheet.is-top .vital .vital__drink.is-held').first().click(); await settle();
  if (!(await page.locator('.syswin', { hasText: 'Would you like to drink?' }).isVisible())) throw new Error('A HELD POTION WAS NOT OFFERED TO DRINK');
  await page.locator('.syswin .dontask').click(); await snap('drink-offer');
  await page.locator('.syswin__foot .btn', { hasText: 'Cancel' }).click(); await settle();
  await page.locator('.sheet.is-top .status .linkish').click(); await snap('class', true); await close(); await close();
  await page.locator('[data-hub="stats"]').click(); await snap('stats', true);
  // Where each stat comes from is a table: a row to each stat, its columns lined up.
  if ((await page.locator('.sheet.is-top .stattable__row').count()) !== 5) throw new Error('THE STATS TABLE DOES NOT ROW EVERY STAT');
  // A stat's line shows only when its row is tapped, in the game's one tooltip, and a tap away closes it.
  if (await page.locator('.tip').count()) throw new Error('THE STATS TABLE SHOWS A LINE BEFORE A ROW IS TAPPED');
  await page.locator('.sheet.is-top .stattable__row').nth(2).click(); await settle();
  if (!(await page.locator('.tip.tip--system .tip__kind', { hasText: 'Stat' }).isVisible())) throw new Error('A STAT\'S ROW TAPPED DID NOT OPEN ITS TOOLTIP');
  // The Stats sheet's stat tooltip is the Status sheet's: what it does, where the hunter's stands, how far it goes.
  if (!(await page.locator('.tip.tip--system', { hasText: /Base \d+/ }).count()) || !(await page.locator('.tip.tip--system', { hasText: 'Ability Points take it to' }).count())) throw new Error('THE STATS SHEET\'S STAT TOOLTIP IS NOT THE STATUS SHEET\'S');
  await snap('stats-row-tip');
  await page.locator('.tipshade').click({ position: { x: 5, y: 5 } }); await settle();
  if (await page.locator('.tip').count()) throw new Error('A TAP AWAY DID NOT CLOSE THE STAT\'S TOOLTIP');
  const cols = await page.locator('.sheet.is-top .stattable__row').evaluateAll((rows) => rows.map((r) => Math.round(r.querySelector('.stattable__total').getBoundingClientRect().right)));
  if (new Set(cols).size !== 1) throw new Error(`THE STATS TABLE'S TOTALS DO NOT LINE UP (${cols.join(', ')})`);
  // Stats reads, Status spends: no Allocate here. A fight's number explains itself, and the radar gives a stat's value.
  if (await page.locator('.sheet.is-top .btn', { hasText: 'Allocate' }).count()) throw new Error('THE STATS SHEET STILL ALLOCATES');
  await page.locator('.sheet.is-top .ia-radar__hit').nth(3).click(); await settle();
  if (!(await page.locator('.sheet.is-top .ia-radar__label.is-on').count())) throw new Error('THE RADAR DID NOT SHOW A VALUE');
  await page.locator('.sheet.is-top .statsheet__radar').scrollIntoViewIfNeeded(); await snap('stats-radar');
  if (await page.locator('.tip').count()) throw new Error('A FIGHT NUMBER EXPLAINED ITSELF BEFORE IT WAS TAPPED');
  await page.locator('.sheet.is-top .sysfield.has-help').nth(4).scrollIntoViewIfNeeded(); await settle();
  await page.locator('.sheet.is-top .sysfield.has-help').nth(4).click(); await settle();
  if (!(await page.locator('.tip.tip--system', { hasText: 'Accuracy' }).isVisible())) throw new Error('A FIGHT NUMBER DID NOT EXPLAIN ITSELF');
  await snap('stats-help');
  await page.keyboard.press('Escape'); await settle();
  if (await page.locator('.tip').count()) throw new Error('ESCAPE DID NOT CLOSE THE FIGHT NUMBER\'S TOOLTIP');
  await close();
  // The skill tree: the tile calls while a point has somewhere to go, and a point spent is reported on its card.
  if (!(await page.locator('[data-hub="skills"].is-call').count())) throw new Error('THE SKILLS TILE DOES NOT CALL FOR ITS POINTS');
  await page.locator('[data-hub="skills"]').click(); await snap('skills'); await snap('skills-full', true);
  const can = page.locator('.sheet.is-top .st-node.is-open, .sheet.is-top .st-node.is-can').first();
  await can.scrollIntoViewIfNeeded(); await can.click(); await settle();
  await page.locator('.sheet.is-top .st-card .btn', { hasText: /^(Learn|Level Up)$/ }).click();
  // The report stays a second and a half: the shot is taken while it stands.
  await settle(450);
  if (!(await page.locator('.sheet.is-top .st-card__flash').isVisible())) throw new Error('A SKILL POINT SPENT WAS NOT REPORTED');
  await snap('skills-learn', false, { now: true });
  // A skill left out swaps in for one taken in.
  // Nothing is chosen when the sheet opens or a Path changes; a second tap on a node puts its card away.
  const arc = page.locator('.sheet.is-top .st-node[aria-label^="Sundering Arc"]');
  if (!(await arc.evaluate((el) => el.classList.contains('is-sel')))) await arc.click();
  await settle();
  await page.locator('.sheet.is-top .st-card .btn', { hasText: 'Swap In' }).click(); await settle();
  await page.locator('.sheet.is-top .st-loadout').scrollIntoViewIfNeeded(); await snap('skills-swap');
  await page.locator('.sheet.is-top .st-slot').first().click(); await settle();
  if (!(await page.locator('.sheet.is-top .st-slot', { hasText: 'Sundering Arc' }).count())) throw new Error('SWAP IN DID NOT TAKE A SLOT');
  // Another Path, chosen on the sky.
  await page.locator('.sheet.is-top .st-skywrap').scrollIntoViewIfNeeded();
  await page.locator('.sheet.is-top .st-sky__hit').nth(1).click(); await settle();
  if (!(await page.locator('.sheet.is-top .st-pathhead', { hasText: 'Bastion' }).count())) throw new Error('THE SKY DID NOT CHOOSE A PATH');
  if (await page.locator('.sheet.is-top .st-card').count()) throw new Error('A NEW PATH OPENED WITH A NODE ALREADY CHOSEN');
  await snap('skills-bastion');
  await close();
  await page.locator('[data-hub="dossier"]').click(); await snap('dossier');
  // The dossier opens on the licence card; its record is figures, not boxed fields. The grade is on the licence
  // once, not in the head too, and nothing tells what each level and rank pay.
  if (!(await page.locator('.sheet.is-top .dossier__card').count())) throw new Error('THE DOSSIER HAS NO LICENCE CARD');
  if ((await page.locator('.sheet.is-top .sigil').count()) !== 1) throw new Error('THE DOSSIER SHOWS THE GRADE MORE THAN ONCE');
  // Behind the licence stands the rank's crest, not its letter.
  if (!(await page.locator('.sheet.is-top .dossier__card .rankcrest').count()) || await page.locator('.sheet.is-top .glicence__letter').count()) throw new Error('THE LICENCE HAS NO CREST BEHIND IT');
  if (await page.locator('.sheet.is-top .dossier', { hasText: 'In force' }).count()) throw new Error('THE DOSSIER STILL HAS ITS IN FORCE SECTION');
  if ((await page.locator('.sheet.is-top .drecord__one').count()) < 10 || await page.locator('.sheet.is-top .dossier .sysfield').count()) throw new Error('THE DOSSIER RECORD IS NOT FIGURES');
  await close();
}
