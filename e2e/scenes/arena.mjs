/** A Gate by hand: the map, a fight, its bar of actions, the bag and a room's scene. */
import { fixture, seed } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 24;

export async function run(ctx) {
  const { phone, settle, snap, mid, drain, close, openBrief, enterGate, until, sleep, stored, setPace, TURN, act, nextTurn, fightRoom } = ctx;
  // The flask readied, as the brief's bag readies it.
  const page = await phone(seed(fixture('veteran'), (x) => { x.gates.ready = 'ember'; }));

  await openBrief();
  await enterGate();
  await page.waitForSelector('button.gnode.is-next', { timeout: 20000 });
  await snap('arena-map');
  // Orders are the Shadows screen's: the map gives none.
  if (await page.locator('.arena .chips--orders, .arena .runorders').count()) throw new Error('THE MAP STILL GIVES ORDERS');
  if (!(await page.locator('.runhud__hp').count()) || (await page.locator('.runhud__stat').count()) < 2) throw new Error('THE RUN HUD DOES NOT CARRY HP, ALLIES AND THE SHARDS BANKED');
  if (await page.evaluate(() => document.querySelector('.arena').scrollWidth > window.innerWidth)) throw new Error('THE MAP SCREEN SCROLLS SIDEWAYS');
  await page.locator('button.gnode.is-next').first().click();
  await page.waitForSelector(TURN, { timeout: 20000 });
  await drain();
  await snap('arena-turn');
  // Every foe stands on the field with its figure and its health, and nothing runs past the screen's edge.
  const foes = await page.locator('.bf .foe').count();
  if (!foes || (await page.locator('.bf .foe .foe__body .cface').count()) !== foes || (await page.locator('.bf .foe .foe__bar').count()) !== foes) throw new Error('A FOE ON THE FIELD HAS NO FIGURE OR NO HEALTH');
  const over = await page.locator('.bf').evaluate((el) => el.scrollWidth - el.clientWidth);
  if (over > 1) throw new Error(`THE FIGHT FIELD RUNS ${over}px PAST THE SCREEN`);
  // Everything a turn needs is on the screen at once: the foes, the party and every action, none under another.
  if (!(await page.evaluate(() => [...document.querySelectorAll('.foe:not(.is-down) .foe__hit, .ally, .act')].every((e) => { const b = e.getBoundingClientRect(); return b.left >= -1 && b.right <= innerWidth + 1 && b.top >= 0 && b.bottom <= innerHeight + 1; })))) throw new Error('A PART OF THE FIGHT IS OFF THE SCREEN');
  // A foe shows its next move over it; without Foresight, never its damage or its chance to hit.
  if (!(await page.locator('.foe:not(.is-down) .foe__intent').count())) throw new Error('NO FOE SHOWS ITS NEXT MOVE');
  if (await page.locator('.foe .foe__intent b').count()) throw new Error('A FOE SHOWS ITS DAMAGE WITHOUT FORESIGHT');
  await page.locator('.foe:not(.is-down) .foe__intent').first().click(); await settle();
  if (!(await page.locator('.tip .tip__kind', { hasText: /^Next move$/i }).isVisible())) throw new Error('A FOE\'S NEXT MOVE TAPPED TOLD NOTHING');
  await snap('arena-intent');
  await page.locator('.tipshade').click({ position: { x: 5, y: 5 } }); await settle();
  if (await page.locator('.tip').count()) throw new Error('THE TIP DID NOT CLOSE');
  // Tapping a foe aims at it, and the field names the one aimed at.
  if (foes > 1) {
    const other = page.locator('.foe:not(.is-down):not(.is-aimed) .foe__hit').first();
    await other.click(); await settle();
    if ((await page.locator('.foe.is-aimed').count()) !== 1) throw new Error('A FOE TAPPED WAS NOT AIMED AT');
  }
  // The aimed foe's habits are named, and a tap on one tells what it does.
  const habit = page.locator('.bf__who button.trick').first();
  if (!(await habit.count())) throw new Error('A FOE HAS NO HABIT TO TAP');
  await habit.click(); await settle();
  if (!(await page.locator('.tip .tip__kind', { hasText: /^Habit$/i }).isVisible())) throw new Error('A HABIT TAPPED TOLD NOTHING');
  await snap('arena-tip');
  await page.locator('.tipshade').click({ position: { x: 5, y: 5 } }); await settle();
  // A foe's name opens its creature card over the fight, and the fight waits under it.
  await page.locator('.bf__name').click(); await settle();
  if (!(await page.locator('.sheet.is-top .syshead__title', { hasText: /^(Creature|Boss|Gatekeeper):/ }).count())) throw new Error('A FOE\'S NAME TAPPED DID NOT OPEN ITS CREATURE CARD');
  await snap('arena-creature');
  await close();
  if (!(await page.locator(TURN).isVisible())) throw new Error('THE FIGHT DID NOT WAIT UNDER THE CREATURE CARD');
  // The moves are on the right wheel, Strike and a skill to each slot filled; on the left, Guard, Cover, the step to the
  // other row, the throwable readied and the Potion.
  if ((await page.locator('.actbar__main [data-act]').count()) !== 4) throw new Error('THE BAR DOES NOT HOLD STRIKE AND THE THREE SKILLS EQUIPPED');
  for (const k of ['Guard', 'Cover', 'Move', 'Throw', 'Potion']) if (!(await page.locator(`.actbar__side [data-act="${k}"]`).count())) throw new Error(`THE BAR HAS NO ${k.toUpperCase()}`);
  if (!(await page.locator('.actbar__side [data-act="Throw"]', { hasText: 'Ember Flask' }).count())) throw new Error('THE BAR DOES NOT THROW THE ONE READIED');
  if (!/\d/.test(await page.locator('[data-act="Throw"] .act__count').innerText()) || !/\d/.test(await page.locator('[data-act="Potion"] .act__count').innerText())) throw new Error('THE THROW AND THE POTION DO NOT SHOW HOW MANY ARE HELD');
  if (!/^(\d+|Defeats)$/.test(await page.locator('[data-act="Strike"] .act__num').innerText())) throw new Error('STRIKE DOES NOT SAY WHAT IT DOES TO THE FOE AIMED AT');
  // The wheels keep to their sides, a slot answers where it is drawn, and no word leaves the wheel it is on.
  const wheels = await page.evaluate(() => {
    const r = (e) => e.getBoundingClientRect(), bad = [];
    const [moves, side] = ['.actbar__main', '.actbar__side'].map((q) => r(document.querySelector(q)));
    if (side.right > moves.left) bad.push('the wheels meet');
    for (const [q, w] of [['.actbar__main', moves], ['.actbar__side', side]]) for (const e of document.querySelectorAll(`${q} [data-act] .act__in`)) {
      const b = r(e), act = e.closest('.act');
      if (b.left < w.left - 1 || b.right > w.right + 1 || b.bottom > w.bottom + 1 || b.top < w.top - 1) bad.push(`${act.dataset.act} runs off its wheel`);
      // Its own name, and on the moves' wheel the longest a skill has, stand inside the slot's shape.
      const word = act.querySelector('.act__name'), own = word?.textContent;
      for (const name of word ? [own, ...(w === moves && !act.classList.contains('is-hub') ? ['Hammerblow', 'Shoulder Charge', 'Unyielding Advance', 'Sundering Arc'] : [])] : []) {
        word.textContent = name;
        const range = document.createRange(); range.selectNodeContents(word);
        if ([...range.getClientRects()].some((c) => [c.left + 0.5, c.right - 0.5].some((x) => document.elementFromPoint(x, c.top + c.height / 2)?.closest('.act') !== act))) bad.push(`${name} is cut in the slot of ${act.dataset.act}`);
        word.textContent = own;
      }
      if (document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('.act') !== act) bad.push(`${act.dataset.act} is not where it is drawn`);
    }
    return bad;
  });
  if (wheels.length) throw new Error(`THE WHEELS: ${wheels.join(', ')}`);
  const glyphs = await page.locator('.actbar__main .act__glyph .painted').evaluateAll((ps) => ps.map((p) => p.dataset.art));
  if (new Set(glyphs).size !== glyphs.length) throw new Error('TWO ACTIONS ON THE BAR SHARE A GLYPH');
  // A slot no rank has opened says when it opens.
  await page.locator('.actbar__main button.is-empty').first().click(); await settle();
  if (!/Opens at (\w-Rank|Sovereign)\./.test(await page.locator('.tip').innerText())) throw new Error('A LOCKED SLOT DOES NOT SAY WHEN IT OPENS');
  await page.keyboard.press('Escape'); await settle();
  // A mouse resting on any slot is told what it is, over the wheel and in nobody's way; it goes as the mouse leaves.
  for (const slot of await page.locator('.actwheel button.act').all()) {
    const at = await slot.evaluate((e) => { const b = (e.querySelector('.act__in') ?? e).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, name: e.querySelector('.act__name')?.textContent ?? '' }; });
    await page.mouse.move(at.x, at.y);
    await page.waitForSelector('.tipshade.is-hover .tip', { timeout: 2000 }).catch(() => { throw new Error(`RESTING ON ${at.name || 'AN EMPTY SLOT'} SAYS NOTHING`); });
    const tip = await page.evaluate(() => { const t = document.querySelector('.tip'), w = [...document.querySelectorAll('.actwheel')].map((e) => e.getBoundingClientRect().top); return { said: t.innerText, over: t.getBoundingClientRect().bottom > Math.min(...w), lines: t.querySelectorAll('p').length }; });
    if (at.name && !tip.said.startsWith(at.name)) throw new Error(`RESTING ON ${at.name} TELLS OF ${tip.said.split('\n')[0]}`);
    if (!tip.lines) throw new Error(`RESTING ON ${at.name || 'AN EMPTY SLOT'} DOES NOT SAY WHAT IT DOES`);
    if (tip.over) throw new Error(`THE TOOLTIP OF ${at.name} COVERS THE WHEEL`);
    if (at.name === 'Cover') await snap('arena-hover');
    await page.mouse.move(5, 300);
    await page.waitForFunction(() => !document.querySelector('.tip'), null, { timeout: 1000 }).catch(() => { throw new Error('THE TOOLTIP STAYED WHEN THE MOUSE LEFT'); });
  }
  // Held, an action tells what it does and is not used.
  const press = async (use, name) => {
    const at = await mid(page.locator(`[data-act="${use}"]`));
    await page.mouse.move(at.x, at.y); await page.mouse.down();
    await page.waitForSelector('.tip', { timeout: 3000 }).catch(() => { throw new Error(`HOLDING ${use.toUpperCase()} TOLD NOTHING`); });
    await page.mouse.up(); await snap(name);
    const said = await page.locator('.tip').innerText();
    await page.keyboard.press('Escape'); await settle();
    if (!(await page.locator(TURN).isVisible())) throw new Error(`HOLDING ${use.toUpperCase()} USED IT`);
    return said;
  };
  const skill = await page.locator('.actbar__main .act:not([data-act="Strike"]):not(.is-off)').first().getAttribute('data-act');
  if (!/\d+ targets?|every foe/i.test(await press(skill, 'arena-skill-info'))) throw new Error('A SKILL HELD DOES NOT SAY HOW MANY IT HITS');
  if (!/Burning: /.test(await press('Throw', 'arena-throw-info'))) throw new Error('THE THROW HELD DOES NOT SAY WHAT IT INFLICTS');
  // An ally tapped is the one Cover is for.
  const ally = page.locator('.ally:not(.ally--hero):not(.is-down) .ally__hit:not([disabled])').last();
  if (!(await ally.count())) throw new Error('NO ALLY CAN BE COVERED');
  await ally.click(); await settle();
  if ((await ally.getAttribute('aria-pressed')) !== 'true') throw new Error('AN ALLY TAPPED WAS NOT CHOSEN TO COVER');
  await snap('arena-cover');
  // Guard: one tap acts. The foes act, then the next turn: whatever windows open on the way are tapped through.
  await act('Guard'); await nextTurn();
  await snap('arena-foes');
  // A guard is held to the next turn, so its mark shows no turns left.
  if (!(await page.locator('.ally--hero .stp--guarded').count())) throw new Error('THE HUNTER GUARDED AND WEARS NO GUARD');
  if (await page.locator('.ally--hero .stp--guarded .stp__turns').count()) throw new Error('A GUARD SHOWS TURNS LEFT');
  // The log of the fight opens from its last line.
  await page.locator('.bf__tick').click(); await settle();
  if ((await page.locator('.sheet.is-top .fightlog li').count()) < 4) throw new Error('THE FIGHT LOG DOES NOT HOLD THE FIGHT');
  await snap('arena-log'); await close();
  // The flask readied, thrown: the Burning it lands counts its turns on its mark, and a tap on it says them.
  await act('Throw');
  if (!(await page.waitForSelector('.foe .stp--burning .stp__turns', { timeout: 10000 }).catch(() => null))) throw new Error('A STATUS LANDED SHOWS NO TURNS LEFT');
  await nextTurn();
  const counted = page.locator('.bf button.stp:has(.stp__turns)');
  if ((await page.locator(TURN).isVisible().catch(() => false)) && (await counted.count())) {
    await counted.first().click(); await settle();
    if (!(await page.locator('.tip', { hasText: 'Turns left:' }).isVisible())) throw new Error('A STATUS TAPPED DOES NOT SAY ITS TURNS LEFT');
    await snap('arena-status-tip');
    await page.locator('.tipshade').click({ position: { x: 5, y: 5 } }); await settle();
  }
  // A blow is timed: its ring closes on the foe and a tap lands it.
  if (await page.locator(TURN).isVisible().catch(() => false)) {
    await act('Strike', { timed: true });
    await until(() => !document.querySelector('.bf__catch'), 'A TAP ON THE RING DID NOT LAND THE BLOW', null, 2000);
    await nextTurn();
  }
  // The pace steps round at a tap, Auto beside it, and the pace set is kept.
  await setPace(2); await setPace('skip'); await sleep(200); // the save is written 150 ms after
  if ((await stored()).settings.pace !== 'skip') throw new Error('THE PACE SET WAS NOT KEPT');
  // Fight the first room out by hand, back to the plan: the room cleared, the hunter standing in it.
  await fightRoom();
  if (await page.locator('.dmap').isVisible().catch(() => false)) {
    await snap('arena-map-cleared');
    if (!(await page.locator('.dmap .droom.is-done:not(.gnode--entrance)').count())) throw new Error('A CLEARED ROOM DID NOT SHOW AS CLEARED');
    if (!(await page.locator('.dmap__you').count())) throw new Error('THE MAP DOES NOT SHOW WHERE THE HUNTER STANDS');
    // Walk back to the entrance: the way out.
    await page.locator('.dmap button.gnode--entrance').click(); await settle();
    if (!(await page.locator('.mapdock .btn', { hasText: /^Withdraw$/ }).count())) throw new Error('THE ENTRANCE DID NOT OFFER A WITHDRAWAL');
    await snap('arena-map-entrance');
    // The fog: unseen rooms show nothing of what is in them, and a Gate Survey charts every one.
    if (!(await page.locator('.dmap .droom.is-fog').count())) throw new Error('THE MAP HAS NO FOG');
    // The bag in the dock opens the wheel: a slot to each item, the hub what a tapped one does.
    const bag = page.locator('.mapdock .bagmark');
    if (!(await bag.count())) throw new Error('THE MAP HAS NO BAG');
    if (!/\d/.test(await bag.innerText())) throw new Error('THE BAG SHOWS NO COUNT');
    const slot = (name) => page.locator(`.bagwheel__slot[aria-label^="${name}"]`);
    const useBtn = page.locator('.bagwheel__hub .btn', { hasText: /^Use$/ });
    await bag.click(); await settle();
    if (!(await page.locator('.bagwheel').isVisible())) throw new Error('THE BAG DID NOT OPEN ITS WHEEL');
    if ((await page.locator('.bagwheel__slot').count()) !== 8) throw new Error('THE WHEEL DOES NOT HAVE EIGHT SLOTS');
    if (!(await page.locator('.bagwheel__slot[aria-label^="Revival Potion"]').count())) throw new Error('THE WHEEL HAS NO REVIVAL POTION');
    await snap('arena-items');
    // A Health Potion, drunk between rooms, if the fight left the hunter hurt.
    await slot('Health Potion').click(); await settle();
    if (!(await page.locator('.bagwheel__hub .bagwheel__name', { hasText: 'Health Potion' }).count())) throw new Error('A TAPPED SLOT DID NOT SHOW ITS ITEM');
    await snap('arena-items-health');
    if (await useBtn.count()) {
      await useBtn.click(); await settle();
      if (await page.locator('.bagwheel').count()) throw new Error('USE DID NOT CLOSE THE WHEEL');
      if (!(await page.locator('.feed', { hasText: 'You drink a Health Potion.' }).count())) throw new Error('A HEALTH POTION DRUNK ON THE MAP SAID NOTHING');
      await snap('arena-map-drunk');
      await bag.click(); await settle();
    }
    // The Mana Potion has its own slot, beside the Health Potion's.
    if (!(await slot('Mana Potion').count())) throw new Error('THE WHEEL HAS NO MANA POTION');
    await slot('Mana Potion').click(); await snap('arena-items-mana');
    // Nothing is used on one tap: the Gate Survey's slot only shows it, and Use charts the map.
    await slot('Gate Survey').click(); await settle();
    if (!(await page.locator('.dmap .droom.is-fog').count())) throw new Error('TAPPING A SLOT USED ITS ITEM');
    await snap('arena-items-survey');
    await useBtn.click(); await settle();
    if (await page.locator('.dmap .droom.is-fog').count()) throw new Error('A GATE SURVEY LEFT ROOMS IN THE FOG');
    await snap('arena-map-surveyed');
    // The Gate clock counts, but the hunter never sees the moves (the owner's call): no meter inside the budget,
    // no room's cost drawn on it or read aloud with it.
    if (await page.locator('.arena__map .gclock').count()) throw new Error('THE RUN SHOWS ITS MOVES INSIDE THE BUDGET');
    if (await page.locator('.dmap button.droom[aria-label*="move"]').count()) throw new Error('A ROOM SAYS WHAT IT COSTS IN MOVES');
    if (await page.evaluate(() => JSON.parse(localStorage.getItem('arise-rpg:save')).gates.raid.moves) !== 2) throw new Error('A ROOM ENTERED AND A WALK BACK DID NOT COST 2 MOVES');
    // A room stepped into is a scene: its mark in its kind's light, its name, its line, and its choices with
    // their odds. Auto then makes the choice and finishes the road.
    const ev = page.locator('.dmap button.gnode--event.is-next').first();
    if (await ev.count()) {
      await ev.click();
      await page.waitForSelector('.nodepanel', { timeout: 10000 }); await settle();
      if (!(await page.locator('.nodepanel__emblem').count())) throw new Error('A ROOM STEPPED INTO HAS NO EMBLEM');
      await snap('arena-scene');
    }
  }
}
