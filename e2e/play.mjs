/**
 * Plays the game as a player does, by the screen alone: from one save, a number of Gates in a row, every room walked and
 * every fight fought by hand (or handed to Auto), everything offered in between taken: points, skills, better gear, a
 * blueprint that can be forged, a Shadow to extract, a rank to claim. It fails on anything a player would call broken.
 *
 *   node e2e/play.mjs <save.json> [gates] [hand|auto|hand-only]
 *
 * E2E_DAY sets the day it is played on, E2E_OUT where its screenshots go.
 */
import { readFileSync, mkdirSync } from 'node:fs';
import { basename } from 'node:path';
import * as lib from './lib.mjs';

const [, , from = 'e2e/fixtures/veteran.json', gates = '3', how = 'hand'] = process.argv;
const name = basename(from, '.json');
const out = process.env.E2E_OUT ?? 'e2e/out/play';
mkdirSync(out, { recursive: true });
const server = await lib.serve();
const browser = await lib.launch();
const c = lib.driver({ browser, url: server.url, out, still: true });
const { phone, settle, sleep, visible, until, snap, hold, drain, close, nav, TURN, setPace, act, nextTurn, checkResults, autoToResults, revealLoot, stored } = c;
// The first evening opens rested, as every one after it does.
const page = await phone(lib.seed(readFileSync(from, 'utf8'), (s) => { s.vitals = { ...s.vitals, hp: null, mp: null, fatigue: 0 }; }));
page.setDefaultTimeout(8000);
const faults = [];
const say = (t) => console.log(`${name.padEnd(4)} ${t}`);

/** What no screen may ever show: a hole where a word or a number should be, a word cut off, a page wider than the phone. */
async function look(where) {
  await settle(600);
  for (const f of await page.evaluate(() => {
    const bad = [];
    const text = document.body.innerText;
    for (const w of ['undefined', 'NaN', '[object', 'null', 'Infinity']) if (text.includes(w)) bad.push(`shows ${w}: ${text.split('\n').find((l) => l.includes(w))}`);
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push(`is ${document.documentElement.scrollWidth - innerWidth}px too wide`);
    for (const el of document.querySelectorAll('.sheet.is-top .sheet__body')) if (el.scrollWidth > el.clientWidth + 1) bad.push(`its sheet scrolls sideways by ${el.scrollWidth - el.clientWidth}px`);
    for (const b of document.querySelectorAll('.btn')) if (b.checkVisibility({ visibilityProperty: true }) && b.scrollWidth > b.clientWidth + 2) bad.push(`a button is cut off: ${b.textContent}`);
    for (const i of document.images) if (i.complete && !i.naturalWidth) bad.push(`a picture did not load: ${i.src.slice(-40)}`);
    return bad;
  })) faults.push(`${where}: ${f}`);
}

const tap = async (loc) => { await loc.first().click({ timeout: 4000 }); await settle(500); };
const has = (sel) => visible(sel);

/** Every fight by hand: the wound-up foe is guarded, a skill goes when one is ready, a potion when it is needed, else Strike. */
async function fight() {
  const ready = async (k) => (await page.locator(`${TURN} [data-act="${k}"]:not(.is-off):not([disabled])`).count()) > 0;
  const hp = await page.locator('.ally--hero .ally__hit').getAttribute('aria-label').then((t) => { const m = t.match(/(\d+) of (\d+)/); return m[1] / m[2]; });
  if (hp < 0.4 && await ready('Potion')) return act('Potion');
  const skills = await page.locator(`${TURN} [data-act]:not(.is-off):not([disabled])`).evaluateAll((els) => els.map((e) => e.dataset.act).filter((k) => !['Strike', 'Guard', 'Potion', 'Throw', 'Cover', 'Move', 'Items'].includes(k)));
  return act(skills[0] ?? 'Strike');
}

async function gate(n) {
  await nav('gates'); await look('gates');
  if (await page.locator('text=Go Back In').isVisible()) throw new Error('A RUN WAS LEFT OPEN');
  await tap(page.locator('.gradar__all')); await look('board');
  // Its Gates of the hunter's own grade (the board stands a grade above open too), a different one each time.
  const mine = (await stored()).hunter.level; const own = [70, 50, 35, 20, 10].findIndex((l) => mine >= l); const grade = own < 0 ? 0 : 5 - own;
  const open = await page.locator('.sheet.is-top .gaterow').evaluateAll((els, grade) => {
    const all = els.map((e, i) => ({ i, rank: 'EDCBAS'.indexOf(e.dataset.rank), shut: e.matches('.is-shut, .is-practice') })).filter((x) => !x.shut);
    const top = Math.max(...all.map((x) => x.rank).filter((r) => r <= grade));
    return all.filter((x) => x.rank === top).map((x) => x.i);
  }, grade);
  if (!open.length) { say('no Gate stands open'); await close(); return null; }
  await page.locator('.sheet.is-top .gaterow').nth(open[n % open.length]).click();
  await page.waitForSelector('.sheet.is-top .bhero:not(.is-pending)'); await drain(); await look('brief');
  await snap(`${name}-${n}-brief`);
  const odds = await page.locator('.sheet.is-top .bhero').innerText().then((t) => t.match(/(\d+)\s*%/)?.[1]);
  const title = await page.locator('.sheet.is-top').getAttribute('aria-label');
  if (!(await has('.sheet.is-top >> text=Enter The Gate'))) { say(`${title}: cannot enter (${(await page.locator('.sheet.is-top .sheet__foot, .sheet.is-top .bdock').allInnerTexts()).join(' ')})`); await close(); if (await has('.sheet.is-top')) await close(); return null; }
  await c.enterGate();
  let turns = 0, rooms = 0;
  if (how === 'auto') await autoToResults();
  else {
    await setPace('skip').catch(() => {});
    for (let i = 0; i < 900; i++) {
      if (await has('.arena--results')) break;
      if (await has('.syswin')) { await drain(); continue; }
      if (await has('.arena__foot >> text=/Claim The Gate|Carried Out/')) { await tap(page.locator('.arena__foot >> text=/Claim The Gate|Carried Out/')); break; }
      if (await has(TURN)) { if (!turns++) { await setPace('skip'); await snap(`${name}-${n}-turn`); await look('fight'); } if (await has(TURN)) await fight(); continue; }
      const p = '.nodepanel ';
      if (await has(p)) {
        await look('room');
        if (await has(`${p}button.boonc`)) { await tap(page.locator(`${p}button.boonc`)); continue; }
        if (await has(`${p}button.cacheemblem`)) { await tap(page.locator(`${p}button.cacheemblem`)); await page.waitForSelector(`${p}.nodepanel__finds`, { timeout: 5000 }); continue; }
        if (await has(`${p}.restway--heal`)) { await tap(page.locator(`${p}.restway--heal`)); continue; }
        if (await has(`${p}.choice-row`)) { await tap(page.locator(`${p}.choice-row`)); continue; }
        if (await has(`${p}.btn`)) { await tap(page.locator(`${p}.btn`).last()); continue; }
      }
      if (await has('button.gnode.is-next')) {
        rooms++;
        // The marked road first, as a player follows it.
        const road = page.locator('button.gnode.is-next.is-road, button.gnode.is-next.is-marked');
        await tap((await road.count()) ? road : page.locator('button.gnode.is-next')); continue;
      }
      await sleep(60);
      if (i === 899) { await snap(`${name}-stuck`); throw new Error('THE RUN STOPPED WITH NOTHING TO DO'); }
    }
    await checkResults();
  }
  const won = await has('.arena--results.is-cleared');
  await revealLoot(); await look('results'); await snap(`${name}-${n}-results`);
  if (await has('.lingers:not(.is-done)')) {
    await tap(page.locator('.lingers:not(.is-done)')); await look('extract');
    // It holds or it slips; the player reaches again while a try is left.
    for (let i = 0; i < 4 && await has('.sheet.is-top .holdbtn:not([disabled])') && !(await has('.extract.is-bound')); i++) {
      const at = await c.mid(page.locator('.sheet.is-top .holdbtn')); await page.mouse.move(at.x, at.y); await page.mouse.down(); await sleep(1700); await page.mouse.up(); await sleep(1300); await settle();
    }
    await look('extracted'); await close();
  }
  await page.locator('.rdock .btn', { hasText: 'Leave' }).click(); await drain();
  say(`${won ? 'cleared' : 'LOST   '} ${title}, brief ${odds ?? '?'}%${how === 'auto' ? '' : `, ${rooms} rooms, ${turns} turns by hand`}`);
  return won;
}

/** Between Gates: everything a sensible player does before the next one. */
async function camp(n) {
  await nav('inventory'); await look('inventory');
  const did = [];
  await tap(page.locator('[data-hub="status"]')); await look('status');
  if (await has('.sheet.is-top >> text=Auto-Allocate')) { await tap(page.locator('.sheet.is-top >> text=Auto-Allocate')); if (await has('.syswin__foot .btn--primary')) await tap(page.locator('.syswin__foot .btn--primary')); await drain(); did.push('points'); }
  while (await has('.sheet.is-top .iconbtn[aria-label="Close"]')) await close();
  if (await has('[data-hub="skills"]')) {
    await tap(page.locator('[data-hub="skills"]')); await look('skills');
    if (await has('.sheet.is-top >> text=Auto Assign')) { await tap(page.locator('.sheet.is-top >> text=Auto Assign')); if (await has('.syswin__foot .btn--primary')) await tap(page.locator('.syswin__foot .btn--primary')); await drain(); did.push('skills'); }
    while (await has('.sheet.is-top .iconbtn[aria-label="Close"]')) await close();
  }
  await tap(page.locator('[data-hub="inventory"]')); await look('bag');
  for (const t of ['Gear', 'Supplies', 'Materials', 'Sets']) { const x = page.locator('.bagtab', { hasText: t }); if (await x.count()) { await tap(x); await look(`bag ${t}`); } }
  if (await page.locator('.bagtab', { hasText: 'Gear' }).count()) await tap(page.locator('.bagtab', { hasText: 'Gear' }));
  if (await has('.bagbetter .btn')) { await tap(page.locator('.bagbetter .btn')); did.push('gear'); if (await has('.bagbetter .btn')) faults.push('bag: Equip All left something better'); }
  await close();
  await tap(page.locator('[data-hub="equipment"]')); await look('equipment'); await snap(`${name}-${n}-equipment`); await close();
  if (await has('[data-hub="forge"]')) {
    await tap(page.locator('[data-hub="forge"]')); await look('forge');
    const up = page.locator('.sheet.is-top .btn', { hasText: 'Upgrade' });
    if (await up.count()) {
      await tap(up); await look('blueprint');
      const go = page.locator('.sheet.is-top .btn--gold:not([disabled])', { hasText: 'Forge' });
      if (await go.count()) { await tap(go); await drain({ primary: true }); await sleep(1200); await settle(); await look('forged'); if (await has('.sheet.is-top .btn:text-is("Equip")')) await tap(page.locator('.sheet.is-top .btn:text-is("Equip")')); did.push('forged'); }
    }
    while (await has('.sheet.is-top .iconbtn[aria-label="Close"]')) await close();
  }
  if (await has('[data-hub="exchange"]')) {
    await tap(page.locator('[data-hub="exchange"]')); await look('exchange');
    for (const t of ['Materials', 'Potions', 'Gate Items']) { const x = page.locator('.extab', { hasText: t }); if (await x.count()) { await tap(x); await look(`exchange ${t}`); } }
    while (await has('.sheet.is-top .iconbtn[aria-label="Close"]')) await close();
  }
  await nav('shadows'); await look('shadows');
  await nav('quests'); await look('quests');
  if (await has('#quest-rank.is-call')) {
    await tap(page.locator('#quest-rank')); await look('rank');
    if (await has('.sheet.is-top .holdbtn')) { await hold('.sheet.is-top .holdbtn'); await sleep(2500); await drain({ primary: true }); did.push('rank claimed'); }
    while (await has('.sheet.is-top .iconbtn[aria-label="Close"]')) await close();
  }
  if (did.length) say(`took: ${did.join(', ')}`);
}

/** What stands on Quests besides the Gates: the Rift, the Trial and the Spire, each on Auto from its own brief. The Spire is last: its climb stays open, and nothing else is entered while it is. */
async function quests() {
  for (const [id, what, go] of [['#quest-rift', 'Daily Rift', /Brief:/], ['.qtile--trial', 'Trial', /Face The Trial/], ['#quest-spire', 'Pale Spire', /Brief:|Climb|Assess|Floors/]]) {
    await nav('quests');
    if (!(await has(id))) { say(`${what}: not open`); continue; }
    await tap(page.locator(id)); await look(what);
    const b = page.locator('.sheet.is-top .btn', { hasText: go });
    if (await b.count()) { await tap(b); await page.waitForSelector('.sheet.is-top .bhero:not(.is-pending)', { timeout: 6000 }).catch(() => {}); await look(`${what} brief`); }
    await snap(`${name}-${what.split(' ')[1] ?? what}-brief`);
    const enter = page.locator('.sheet.is-top .btn:not([disabled])', { hasText: /^\s*(Enter|Begin|Climb)/ });
    if (!(await enter.count())) { say(`${what}: cannot enter`); while (await has('.sheet.is-top .iconbtn[aria-label="Close"]')) await close(); continue; }
    await tap(enter); await drain({ primary: true }); await page.waitForSelector('.arena');
    await autoToResults(); await look(`${what} results`); await snap(`${name}-${what.split(' ')[1] ?? what}-results`);
    say(`${what}: ${(await page.locator('.arena--results h2').first().innerText()).trim()}`);
    await revealLoot(); await page.locator('.rdock .btn').last().click(); await drain();
    if (await has('.arena--results')) { await page.locator('.rdock .btn').last().click(); await drain(); }
    await c.edit((s) => { s.vitals = { ...s.vitals, hp: null, mp: null, fatigue: 0 }; }); await page.waitForSelector('[data-nav="gates"], .syswin, .tour'); await drain();
  }
}

let cleared = 0, played = 0;
try {
  await page.waitForSelector('[data-nav="gates"], .syswin, .tour'); await drain();
  for (let n = 0; n < Number(gates); n++) {
    await camp(n);
    const won = await gate(n);
    if (won === null) break;
    played++; if (won) cleared++;
    // The next evening: rested, as a night's sleep leaves the hunter.
    await c.edit((s) => { s.vitals = { ...s.vitals, hp: null, mp: null, fatigue: 0 }; }); await page.waitForSelector('[data-nav="gates"], .syswin, .tour'); await drain();
  }
  if (how !== 'hand-only') await quests();
  await camp('end');
  const s = await stored();
  say(`${cleared} of ${played} cleared, now Level ${s.hunter.level}`);
} catch (e) {
  await snap(`${name}-failed`).catch(() => {});
  faults.push(e.message.split('\n').slice(0, 4).join(' | '));
}
faults.push(...c.errors, ...c.dotted.map((x) => `middle dot, ${x}`), ...c.resized);
await browser.close(); server.close();
if (faults.length) { say(`FAULTS\n  ${[...new Set(faults)].join('\n  ')}`); process.exit(1); }
say('no fault');
