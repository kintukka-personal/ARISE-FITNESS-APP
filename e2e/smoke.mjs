/**
 * Smoke test: plays a brand-new hunter from the splash screen through the
 * licence, the Awakening, the practice Gate and a first real Gate, in a real
 * Chromium at phone size. Fails on any console error or a step that never
 * arrives. Screenshots land in e2e/out/.
 *
 *   npm run build && npm run smoke
 */
import { driver, launch, serve } from './lib.mjs';

const OUT = process.env.E2E_OUT ? `${process.env.E2E_OUT}/smoke` : 'e2e/out';
const t0 = performance.now();
const server = await serve();
const browser = await launch();
// With the motion on, as a new player has it.
const player = driver({ browser, url: server.url, out: OUT });
const { TURN, errors, stored, settle, sleep, until, visible, hold, setPace, act, revealLoot, close } = player;
const page = await player.phone();
// A new player goes along with the System: the lit button of every window.
const drain = () => player.drain({ primary: true });
const nav = (k, opts) => player.nav(k, { primary: true, ...opts });

let shot = 0;
const snap = (name, opts) => (process.env.E2E_TRACE && console.log(`${((performance.now() - t0) / 1000).toFixed(1)}s ${name}`), player.snap(`${String(++shot).padStart(2, '0')}-${name}`, false, opts));

async function tapCoachUntil(sel, max = 30) {
  for (let i = 0; i < max && !(await visible(sel)); i++) { await page.locator('.coachcard').first().click({ timeout: 2000 }).catch(() => {}); await settle(120); }
  if (!(await visible(sel))) throw new Error(`NEVER ARRIVED: ${sel}`);
}
/** Today's Daily Quest counts, from the save: kind to count. */
const questCounts = async () => Object.fromEntries(((await stored()).contracts?.list ?? []).map((k) => [k.kind, k.got]));

/**
 * Play the open Gate through and leave it. By hand, the hunter aims at a foe and strikes every turn; with `auto`, the
 * System fights them. Only the practice gate must be won.
 */
async function raidGate(name, { auto = false, before = {} } = {}) {
  await drain();
  await page.waitForSelector('.arena');
  if (auto) { await setPace('skip'); await setPace('auto'); }
  let turns = 0;
  let resumed = false;
  let steps = 0;
  let panels = 0;
  let caches = 0;
  // The practice Gate's rest: found and kept for later, then walked back to and used before the boss.
  let kept = false;
  let restedBack = false;
  for (let i = 0; i < 600; i++) {
    await page.waitForSelector(auto ? `${TURN}, .syswin, .arena--results, .arena__foot .btn` : `.arena__foot .btn, ${TURN}, .syswin, .arena--results, button.gnode.is-next, .nodepanel`, { timeout: auto ? 60000 : 20000 });
    if (await visible('.arena--results')) break;
    // A rest found opens its three ways at once, never a window asking first: the practice Gate keeps its rest for
    // later, every other rests at once.
    if (await visible('.syswin:has-text("rest now")')) throw new Error('A REST FOUND STILL ASKS IN A WINDOW');
    if (!auto && await visible('.nodepanel >> text=Later')) {
      if ((await page.locator('.nodepanel .restway').count()) !== 3) throw new Error('A REST DID NOT OFFER HEAL, HONE AND STEADY');
      if (name === 'practice' && !kept) {
        kept = true;
        await snap('practice-rest-found');
        await page.locator('.nodepanel >> text=Later').click();
      } else await page.locator('.nodepanel .restway--heal').click();
      await settle();
      continue;
    }
    if (await visible('.syswin')) { await drain(); continue; }
    if (await visible('.arena__foot >> text=Claim The Gate')) { await page.locator('.arena__foot >> text=Claim The Gate').click(); break; }
    if (await visible('.arena__foot >> text=Carried Out')) {
      if (name === 'practice') throw new Error(`LOST ${name.toUpperCase()}`);
      await page.locator('.arena__foot >> text=Carried Out').click();
      break;
    }
    // Auto walks, fights and chooses by itself; a tap here would be a second hand on the wheel.
    if (auto) {
      if (await visible(TURN)) throw new Error('AUTO STILL ASKED FOR A TURN');
      await sleep(50);
      continue;
    }
    if (await visible(TURN)) {
      if (!turns++) {
        // The first turn of all: the field says what to do in one line, the action it means lit, no window over it.
        if (name === 'practice') {
          if (!(await page.locator('.bf__lesson', { hasText: 'Tap Strike' }).isVisible()) || !(await page.locator('[data-act="Strike"].is-point').count())) throw new Error('THE FIRST TURN DOES NOT POINT AT STRIKE');
          if (await page.locator('[data-act="Throw"], [data-act="Potion"]:not(.is-off)').count() > 2) throw new Error('THE FIRST FIGHT OPENS ON MORE THAN IT TEACHES');
        }
        await snap(`${name}-turn`);
        // Aim at the last foe standing, so aiming is exercised as well as striking.
        const others = page.locator('.foe:not(.is-down) .foe__hit');
        if ((await others.count()) > 1) { await others.last().click(); await settle(); if (!(await page.locator('.foe:not(.is-down)').last().evaluate((el) => el.classList.contains('is-aimed')))) throw new Error('A FOE TAPPED WAS NOT AIMED AT'); }
        // The first blow is timed by its ring, at the pace a new player has; the rest of the smoke skips ahead.
        await act('Strike', { timed: true });
        if (!(await page.waitForSelector('.bf__fx .pop.is-timed', { timeout: 3000 }).catch(() => null))) throw new Error('A BLOW TIMED BY ITS RING SAID NOTHING');
        await snap(`${name}-timed`, { now: true });
        await setPace('skip');
        continue;
      }
      if (name === 'practice' && turns === 2) {
        // Leave with a turn waiting. Every order so far is in the save, so coming back
        // must land on this same turn, with everyone exactly as they stand now.
        const hp = async () => (await page.evaluate(() => [...document.querySelectorAll('.ally__hp, .foe__bar b')].map((e) => e.textContent))).join(',');
        // At Skip the fight between turns takes no time, but its lines are still written to the log.
        await page.locator('.bf__tick').click(); await settle();
        if ((await page.locator('.sheet.is-top .fightlog li').count()) < 2) throw new Error('SKIP LEFT THE FIGHT LOG EMPTY');
        await close();
        const before = await hp();
        await page.reload();
        await page.waitForSelector('text=Go Back In', { timeout: 10000 });
        await drain();
        await page.locator('text=Go Back In').click();
        await page.waitForSelector('.arena');
        await page.waitForSelector(TURN, { timeout: 20000 });
        if ((await page.locator('.pacebtn[data-pace]').getAttribute('data-pace')) !== 'skip') throw new Error('THE PACE SET WAS NOT KEPT');
        await drain();
        const after = await hp();
        if (after !== before) throw new Error(`RESUMED SOMEWHERE ELSE: ${before} became ${after}`);
        await snap('practice-resumed');
        resumed = true;
      }
      await act('Strike');
      continue;
    }
    if (await visible('.nodepanel')) {
      if (!panels++) await snap(`${name}-step`);
      if (await visible('.nodepanel .choice-row')) { await page.locator('.nodepanel .choice-row').first().click(); continue; }
      // A shrine's blessings, each a card: take the first.
      if (await visible('.nodepanel button.boonc')) {
        if ((await page.locator('.nodepanel button.boonc').count()) < 1) throw new Error('A SHRINE OFFERED NOTHING');
        await snap(`${name}-shrine`);
        await page.locator('.nodepanel button.boonc').first().click();
        continue;
      }
      // A cache or a vault waits shut: what it held and the way on show only once it is opened.
      if (await visible('.nodepanel button.cacheemblem')) {
        if (await visible('.nodepanel >> text=Continue')) throw new Error('A SHUT CACHE ALREADY OFFERS CONTINUE');
        if (!caches++) await snap(`${name}-cache-shut`);
        await page.locator('.nodepanel button.cacheemblem').click();
        await page.waitForSelector('.nodepanel .nodepanel__finds', { timeout: 5000 });
        await settle();
        // What it held stands centred under its emblem, its line at the foot.
        if (!(await page.locator('.nodepanel', { hasText: 'The cache is empty.' }).count()) && !(await page.locator('.nodepanel .nodepanel__head .nodepanel__spoils').count())) throw new Error('WHAT A CACHE HELD IS NOT UNDER ITS EMBLEM');
        if (caches === 1) await snap(`${name}-cache-open`);
        continue;
      }
      if (await visible('.nodepanel >> text=Press On')) { await page.locator('.nodepanel >> text=Press On').click(); continue; }
      if (await visible('.nodepanel >> text=Later')) {
        if ((await page.locator('.nodepanel .restway').count()) !== 3) throw new Error('A REST DID NOT OFFER HEAL, HONE AND STEADY');
        await page.locator('.nodepanel .restway--heal').click();
        continue;
      }
      await page.locator('.nodepanel >> text=Continue').click();
      continue;
    }
    if (name === 'practice' && kept && !restedBack && await visible('.dmap button.gnode--boss.is-next')) {
      // Walk away to the entrance, then back to the rest kept for later, and use it, once.
      await page.locator('.dmap button.gnode--entrance').click(); await settle();
      // No button under the plan: the rest found is tapped on the plan, and opens its three ways at once.
      if (await page.locator('.arena__map .btn, .mapdock .btn', { hasText: /^Rest$/ }).count()) throw new Error('A REST STILL HAS A BUTTON UNDER THE PLAN');
      await page.locator('.dmap button.droom.gnode--rest.is-restable').click(); await page.waitForSelector('.nodepanel, .syswin'); await settle();
      if (await visible('.syswin:has-text("rest now")')) throw new Error('A REST FOUND AND KEPT STILL ASKS IN A WINDOW');
      // Its three ways, side by side: Heal, Hone and Steady.
      if ((await page.locator('.nodepanel .restway').count()) !== 3) throw new Error('A REST DID NOT OFFER HEAL, HONE AND STEADY');
      await snap('practice-rest-ways');
      await page.locator('.nodepanel .restway--steady').click(); await settle();
      if (!(await page.locator('.nodepanel >> text=Debuffs cleared').count())) throw new Error('STEADY DID NOT SAY WHAT IT GAVE');
      await page.locator('.nodepanel >> text=Continue').click(); await settle();
      if (await page.locator('.dmap .droom.is-restable').count()) throw new Error('A REST COULD BE USED TWICE');
      if (!(await page.locator('.dmap .droom.is-spent').count())) throw new Error('A USED REST DID NOT SHOW AS USED');
      restedBack = true;
      await snap('practice-rested');
      continue;
    }
    if (await visible('button.gnode.is-next')) {
      if (!steps++) {
        await snap(`${name}-map`);
        // The fog: rooms not yet seen show nothing of what is in them.
        if (!(await page.locator('.dmap .droom.is-fog').count())) throw new Error('THE MAP SHOWED EVERY ROOM BEFORE IT WAS SEEN');
        if (await page.locator('.dmap .droom.is-fog:is(.gnode--fight, .gnode--event, .gnode--elite, .gnode--shrine)').count()) throw new Error('A ROOM IN THE FOG GAVE AWAY WHAT IS IN IT');
      }
      // A trap, a cache or a rest passes for an Event until the hunter stands in it.
      if (await page.locator(':is(.gnode--trap, .gnode--treasure, .dmap .gnode--rest):not(.is-here):not(.is-done)').count()) throw new Error('A TRAP, A CACHE OR A REST SHOWED ITSELF BEFORE IT WAS STEPPED ON');
      await page.locator('button.gnode.is-next').first().click();
      continue;
    }
    if (i === 599) throw new Error(`${name.toUpperCase()} NEVER FINISHED`);
  }
  if (!auto && !turns) throw new Error(`${name.toUpperCase()} NEVER GAVE A TURN`);
  if (!auto && !steps) throw new Error(`${name.toUpperCase()} NEVER SHOWED THE MAP`);
  if (name === 'practice' && !resumed) throw new Error('THE PRACTICE GATE ENDED BEFORE THE RELOAD CHECK');
  if (name === 'practice' && !restedBack) throw new Error('THE PRACTICE GATE NEVER WALKED BACK TO ITS REST');
  await page.waitForSelector('.arena--results');
  if (name !== 'practice') {
    // What the clear met is struck one row after another, the medal first: frames of it as it goes, then every row
    // met struck, and none of them saying New.
    if (await page.locator('.arena--results .rchal').count()) {
      let was = 0;
      for (const [k, at] of [[1, 450], [2, 1100], [3, 1800], [4, 3300]]) {
        await sleep(at - was); was = at;
        await page.locator('.arena--results .rchal').scrollIntoViewIfNeeded().catch(() => {});
        await page.locator('.arena--results .rchal').screenshot({ path: `${OUT}/${name}-strike-${k}.png` }).catch(() => {});
      }
      const met = await page.locator('.arena--results .rchal__row.is-met').count();
      if (met !== (await page.locator('.arena--results .rchal__row.is-lit').count())) throw new Error('A CHALLENGE MET WAS NOT STRUCK');
      if (await page.locator('.arena--results .rnew').count()) throw new Error('A CHALLENGE STILL SAYS NEW');
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    // The results show exactly the Daily Quests the run moved, and nothing when it moved none.
    await sleep(200); // the save is written 150 ms after the run is settled
    const after = await questCounts();
    const moved = Object.keys(after).filter((k) => after[k] > (before[k] ?? 0)).sort().join();
    const shown = (await page.locator('.arena--results .questlines [data-contract]').evaluateAll((els) => els.map((e) => e.dataset.contract))).sort().join();
    if (shown !== moved) throw new Error(`THE RESULTS SHOWED DAILY QUESTS [${shown}] BUT THE RUN MOVED [${moved}]`);
    // An alert that only reports goes when it is tapped, and the rest go of themselves; one that opens something stays.
    const fyi = () => page.locator('.arena--results .sysalert.is-fyi').count();
    const n = await fyi();
    if (n) {
      await page.locator('.arena--results .sysalert.is-fyi').first().click();
      await until((left) => document.querySelectorAll('.arena--results .sysalert.is-fyi').length <= left, 'A TAPPED ALERT DID NOT GO', n - 1, 3000);
    }
  }
  // Leaving with loot face down turns it over first, and stays.
  if (await visible('.flip:not(.is-open)')) {
    await snap(`${name}-results-facedown`);
    await page.locator('.rdock .btn').first().click();
    if (!(await visible('.arena--results'))) throw new Error('THE GATE WAS LEFT WITH LOOT FACE DOWN');
    // A beat apart, and a Legendary gathers itself for over a second.
    await until(() => !document.querySelector('.flip:not(.is-open)'), 'REVEAL ALL LEFT LOOT FACE DOWN', null, 300 * (await page.locator('.flip').count()) + 2400);
  }
  await revealLoot();
  await snap(`${name}-results`);
  // A find turned over opens its card: a piece's, or a blueprint's.
  if (await visible('.flip.is-open')) {
    await page.locator('.flip.is-open').first().click();
    await page.waitForSelector('.sheet.is-top[aria-label^="Item:"], .sheet.is-top[aria-label^="Blueprint:"]', { timeout: 3000 }).catch(() => { throw new Error('A REVEALED FIND DID NOT OPEN ITS CARD'); });
    await close();
  }
  // Eight seconds after they land (`ALERT_STAYS`), the alerts that only report have gone of themselves.
  if (name !== 'practice') await until(() => !document.querySelector('.arena--results .sysalert.is-fyi'), 'AN ALERT THAT ONLY REPORTS STAYED', null, 12000);
  // The first boss of a Gate a hunter clears always leaves its Shadow, and the first extraction always holds.
  if (name === 'first-gate' && await visible('.arena--results.is-cleared')) {
    if (!(await visible('.lingers:not(.is-done)'))) throw new Error('THE FIRST BOSS LEFT NO SHADOW');
    await page.locator('.lingers:not(.is-done)').first().click(); await settle();
    await snap('extract');
    await hold('.sheet.is-top .holdbtn');
    await page.waitForSelector('.sheet.is-top .extract.is-bound', { timeout: 6000 }).catch(() => { throw new Error('THE FIRST EXTRACTION DID NOT HOLD'); });
    await snap('extracted');
    await close();
    if (!(await page.locator('.lingers.is-bound', { hasText: 'Has joined your army.' }).count())) throw new Error('THE SHADOW EXTRACTED IS NOT SAID TO HAVE JOINED');
    await sleep(200);
    if ((await stored()).shadows.army.length !== 1) throw new Error('THE SHADOW EXTRACTED IS NOT IN THE ARMY');
  }
  await page.locator('.rdock .btn', { hasText: 'Leave' }).click();
  await drain();
}

try {
  await page.goto(server.url);
  await page.waitForSelector('.awaken--splash');
  // Its first line, typed out.
  await until(() => /Awakening registered\./.test(document.querySelector('.awaken__type')?.textContent ?? ''), 'THE SPLASH NEVER TYPED ITS LINE');
  await snap('splash', { now: true });
  await page.locator('.awaken--splash').click();

  // The Awakening is no screen's, so it keeps the System's cyan rather than the Gates' orange.
  if (await page.evaluate(() => document.documentElement.dataset.screen)) throw new Error('THE AWAKENING TOOK A SCREEN’S COLOUR');
  await tapCoachUntil('#hunter-name');
  await page.fill('#hunter-name', 'Kintukka');
  await snap('licence');
  await page.locator('form button[type=submit]').click();
  await tapCoachUntil('text=Leave The Office');
  await snap('handover');
  await page.locator('text=Leave The Office').click();

  // The Arrival plays before the System's first window: the lock forms, catches and breaks open.
  await page.waitForSelector('canvas.arrival');
  // The lock stands whole, a moment before the window.
  await sleep(6900);
  await snap('arrival', { now: true });
  await page.waitForSelector('.sysgate .holdbtn', { timeout: 15000 });
  await snap('awakening');
  // Held to accept, the System walks the new Player straight into the Practice Gate: no board, no brief first.
  await hold('.sysgate .holdbtn');
  await page.waitForSelector('.syswin', { timeout: 8000 });
  await snap('player');
  await raidGate('practice');
  await page.waitForSelector('.gcard', { timeout: 10000 });
  await snap('gates');
  if (!(await page.locator('.xpbar__label').innerText()).includes('LV 5')) throw new Error('THE PRACTICE GATE DID NOT LAND ON LEVEL 5');

  // Spend the points it paid. The level-up's Allocate opens the Status sheet itself; if it was closed, the Status tile does.
  if (!(await visible('.sheet.is-top .status'))) {
    await nav('inventory');
    await settle();
    await drain();
    await page.locator('[data-hub="status"]').click();
    await settle();
  }
  if (!(await page.locator('.sheet.is-top .status').isVisible())) throw new Error('THE STATUS SHEET DID NOT OPEN');
  await snap('inventory-points');
  await page.locator('text=Auto-Allocate').click();
  await page.locator('.syswin__foot .btn--primary').click();
  await drain();
  await snap('inventory');
  await close();

  // The practice gate is behind the hunter, so the System has issued the day's contracts, on the Quests screen.
  if (!(await page.locator('[data-nav="quests"] .badge').isVisible())) throw new Error('THE QUESTS TAB DID NOT SAY THE DAILY QUESTS HAD ARRIVED');
  await nav('quests', { leave: true });
  // The first visit is when the System announces the day's Daily Quests.
  await page.waitForSelector('.syswin', { timeout: 3000 }).catch(() => { throw new Error('THE FIRST QUESTS VISIT DID NOT ANNOUNCE THE DAILY QUESTS'); });
  await page.waitForSelector('.syswin__foot .btn');
  await snap('quests-arrival');
  await drain();
  // One log: the day's quests, the next rank and the Secret Quests, each opening its window.
  if ((await page.locator('.qdaily__one').count()) !== 3) throw new Error('THE SYSTEM ISSUED NO CONTRACTS');
  if (!(await visible('.qrow--rank'))) throw new Error('THE QUESTS SCREEN DID NOT SHOW THE NEXT RANK');
  if (!(await visible('.qrow--secret'))) throw new Error('THE QUESTS SCREEN DID NOT SHOW THE SECRET QUESTS');
  await snap('quests');
  await page.locator('.qdaily').click();
  await settle();
  if ((await page.locator('.sheet.is-top .contracts .contract').count()) !== 3) throw new Error('THE DAILY QUESTS TILE DID NOT OPEN ITS WINDOW');
  await snap('quests-daily');
  await close();
  await page.locator('.qrow--secret').click();
  await settle();
  if (!(await visible('.sheet.is-top .quest-secret .contract.is-done'))) throw new Error('THE SECRET QUESTS TILE DID NOT OPEN ITS WINDOW');
  await snap('quests-secret');
  await close();
  if (await page.locator('[data-nav="quests"] .badge').isVisible()) throw new Error('THE QUESTS BADGE OUTLIVED THE VISIT');

  // The Forge and the Exchange wait for the first Gate cleared: neither has a door yet.
  await nav('inventory');
  if (await page.locator('.door[data-hub="forge"], .door[data-hub="exchange"]').count()) throw new Error('THE FORGE OR THE EXCHANGE OPENED BEFORE A GATE WAS CLEARED');

  // A real gate, at E: the board opens from the Gates screen, and a Gate on it opens its brief.
  await nav('gates');
  const before = await page.locator('.xpbar__label').innerText();
  await page.locator('.gradar__all').click();
  await settle();
  if (!(await visible('.sheet.is-top .gboard .gaterow'))) throw new Error('ALL GATES DID NOT OPEN THE BOARD');
  await snap('board');
  await page.locator('.sheet.is-top .gaterow:not(.is-shut):not(.is-practice)').first().click();
  await page.waitForSelector('.sheet.is-top .bhero:not(.is-pending)');
  await snap('first-gate-brief');
  // A Gate never walked into keeps its map unidentified, as its boss is until met.
  if (!(await page.locator('.sheet.is-top [data-chip="map"]', { hasText: 'Unseen' }).count())) throw new Error('A GATE NEVER WALKED INTO OFFERS ITS MAP');
  // Seals open at a later Level, so a first Gate offers none.
  if (await page.locator('.sheet.is-top [data-chip="seals"]').count()) throw new Error('A NEW HUNTER IS OFFERED SEALS');
  const counts = await questCounts();
  await page.locator('text=Enter The Gate').click();
  // Win or lose it pays: a defeat still pays a share. The System fights this one.
  await raidGate('first-gate', { auto: true, before: counts });
  const firstCleared = await page.evaluate(() => JSON.parse(localStorage.getItem('arise-rpg:save') ?? '{}').gates?.clears > 0).catch(() => false);
  if ((await page.locator('.xpbar__label').innerText()) === before) throw new Error('A GATE PAID NO EXPERIENCE');

  // The first real Gate left its materials, and now and then a blueprint: a first clear finds one only by chance
  // (`BLUEPRINTS.first`), so the Forge is held to listing every blueprint the save knows, whatever was found.
  await nav('inventory');
  await page.locator('[data-hub="forge"]').click();
  await settle();
  const known = await page.evaluate(() => new Set(JSON.parse(localStorage.getItem('arise-rpg:save') ?? '{}').blueprints ?? []).size);
  const blueprints = await page.locator('.sheet.is-top .bprow').count();
  if (blueprints !== known) throw new Error(`THE FORGE LISTS ${blueprints} BLUEPRINTS, THE SAVE KNOWS ${known}`);
  console.log(`first gate ${firstCleared ? 'cleared' : 'not cleared'}, ${known} blueprint${known === 1 ? '' : 's'} known`);
  await snap('forge');
  await page.locator('.sheet.is-top .seg__btn', { hasText: 'Materials' }).click();
  await settle();
  if (!(await visible('.sheet.is-top .mattile:not(.is-none)'))) throw new Error('THE PRACTICE GATE LEFT NO MATERIALS IN THE FORGE');
  await snap('forge-materials');
  await page.locator('.sheet.is-top .seg__btn', { hasText: 'Blueprints' }).click();
  await settle();
  if (blueprints) {
  await page.locator('.sheet.is-top .bprow').first().click();
  await page.waitForSelector('.sheet.is-top[aria-label^="Blueprint:"]', { timeout: 3000 });
  await settle();
  await snap('forge-blueprint');
  const forgeBtn = page.locator('.sheet.is-top .forgebtn');
  if (await forgeBtn.isEnabled()) {
    const held = await page.locator('.sheet.is-top .heldrow').count();
    await forgeBtn.click();
    await page.waitForSelector('.sheet.is-top .recipe__reveal .flip.is-open', { timeout: 5000 }).catch(() => {}); await settle();
    if ((await page.locator('.sheet.is-top .heldrow').count()) !== held + 1) throw new Error('FORGING PUT NO PIECE IN THE BAG');
    await snap('forge-forged');
  }
  }

  await nav('shadows');
  await page.locator('.topbar__purse').click();
  await settle();
  await snap('exchange');

  if (errors.length) throw new Error('CONSOLE ERRORS:\n' + errors.join('\n'));
  if (player.dotted.length) throw new Error(`A SCREEN JOINS FACTS WITH A MIDDLE DOT:\n${[...new Set(player.dotted)].join('\n')}`);
  console.log(`smoke green: ${shot} screenshots in ${OUT}/, ${((performance.now() - t0) / 1000).toFixed(1)}s`);
} catch (e) {
  await snap('failure', { now: true }).catch(() => {});
  console.error(e);
  if (errors.length) console.error('console errors:\n' + errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
