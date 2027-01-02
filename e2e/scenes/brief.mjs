/** The brief: its head, its potions and bag, the Seals, the Feats, par and the day's map. */
import { fixture, seed } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 11;

export async function run(ctx) {
  const { phone, settle, snap, drain, close, scrollSheet, openBrief, chip } = ctx;
  // No medal held yet: the day can draw a Gate whose Gold the veteran has, and its par is then one row (hunter-met.mjs).
  const page = await phone(seed(fixture('veteran'), (x) => { x.gates.par = {}; }));

  await openBrief();
  // The head: the Gate itself, its name and grade, and the System's odds in a ring, a tick to each run it played.
  if ((await page.locator('.sheet.is-top .bhero .aring__tick').count()) !== 24) throw new Error('THE RING DOES NOT TICK THE SYSTEM’S 24 RUNS');
  if (!/^\d+%$/.test((await page.locator('.sheet.is-top .bhero__pct').innerText()).trim())) throw new Error('THE HEAD DOES NOT GIVE THE CLEAR RATE');
  if (!/[EDCBAS]-Rank Gate/.test(await page.locator('.sheet.is-top .bhero__title').innerText())) throw new Error('THE HEAD DOES NOT NAME THE GATE UNDER ITS GRADE');
  // The objectives open on the boss, always; the rewards open on the clear's XP.
  if (!(await page.locator('.sheet.is-top .bline.is-main', { hasText: 'Defeat the boss' }).count())) throw new Error('THE OBJECTIVES DO NOT OPEN ON THE BOSS');
  if (!/\+\d/.test(await page.locator('.sheet.is-top .breward.is-xp').innerText())) throw new Error('THE REWARDS DO NOT SHOW THE CLEAR');
  if (/sometimes/i.test(await page.locator('.sheet.is-top .brewards').innerText())) throw new Error('THE BLUEPRINT SAYS SOMETIMES, NOT ITS ODDS');
  if ((await page.locator('.sheet.is-top .vitalstrip .vital').count()) !== 3) throw new Error('THE BRIEF DOES NOT GIVE HP, MP AND FATIGUE');
  if (await page.locator('.sheet.is-top', { hasText: /\bFell\b/ }).count()) throw new Error('THE BRIEF SAYS FELL');
  // The way in is on the screen before anything is scrolled, whatever the Gate holds.
  if (!(await page.locator('.sheet.is-top .bdock .btn', { hasText: 'Enter The Gate' }).evaluate((el) => { const b = el.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }))) throw new Error('THE WAY IN IS NOT ON THE SCREEN');
  // A reward comes forward when it is pointed at: its row leaves it the room, or its top is cut off.
  const room = await page.locator('.sheet.is-top .brewards').evaluate((row) => { const b = row.getBoundingClientRect(), t = [...row.querySelectorAll('.breward__art')].map((e) => e.getBoundingClientRect()); return Math.min(...t.map((r) => r.top - b.top)); });
  if (room < 8) throw new Error(`A REWARD POINTED AT IS CUT OFF AT THE TOP (${room}px of room)`);
  await snap('brief');
  // A Health Potion held is drunk at a tap, and the HP climbs.
  const hp = async () => parseInt(await page.locator('.sheet.is-top [data-vital="hp"] .vital__top > b').innerText(), 10);
  const hpBefore = await hp();
  await page.locator('.sheet.is-top [data-vital="hp"]').click(); await settle(); await drain();
  if (!((await hp()) > hpBefore)) throw new Error('A TAP ON HP DRANK NOTHING');
  await snap('brief-drink');
  // The head holds the bag: the throwable to carry in is readied from its wheel.
  await page.locator('.sheet.is-top .bhero__bag .bagmark').click(); await settle();
  await page.locator('.bagwheel__slot[aria-label^="Ember Flask"]').click(); await snap('brief-bag');
  await page.locator('.bagwheel__hub .btn', { hasText: /^Ready$/ }).click();
  if (!(await page.waitForSelector('.toast:has-text("Ember Flask readied.")', { timeout: 4000 }).catch(() => null))) throw new Error('THE BAG ON THE BRIEF DID NOT READY THE THROWABLE');
  // Everything else about the Gate is a chip away. Seals: a tap each; one pressed adds its Ember and says what it does,
  // and the odds in its window answer it.
  await chip('seals');
  if (!(await page.locator('.sheet.is-top .bseal').count())) throw new Error('THE BRIEF OFFERS NO SEALS');
  const seal = page.locator('.sheet.is-top .bseal').first();
  await seal.click();
  if ((await seal.getAttribute('aria-checked')) !== 'true') throw new Error('A SEAL TAPPED WAS NOT TAKEN');
  if (!(await page.locator('.sheet.is-top .bseals__rule b').count())) throw new Error('A SEAL PRESSED DOES NOT SAY WHAT IT DOES');
  // Every Seal taken is told under them, not the last one touched alone.
  const seals = page.locator('.sheet.is-top .bseal'), of = await seals.count();
  for (let i = 1; i < of; i++) await seals.nth(i).click();
  if ((await page.locator('.sheet.is-top .bseals__rule.is-on').count()) !== of) throw new Error('A SEAL TAKEN IS NOT TOLD UNDER THE SEALS');
  await settle(); await snap('brief-seals-all');
  for (let i = 1; i < of; i++) await seals.nth(i).click();
  if (!/\+[1-9]/.test(await page.locator('.sheet.is-top .bseals__ember b').innerText())) throw new Error('A SEAL TAKEN ADDS NO EMBER');
  // The System plays its 24 runs again a moment after the Seals change.
  await page.waitForSelector('.sheet.is-top .sealodds:not(.is-pending)', { timeout: 5000 }); await snap('brief-seals');
  await close();
  if (!/\+[1-9]/.test(await page.locator('.sheet.is-top [data-chip="seals"]').innerText())) throw new Error('THE SEALS CHIP DOES NOT SAY THE EMBER TAKEN');
  if (!(await page.locator('.sheet.is-top .bhero.is-sealed').count())) throw new Error('THE HEAD DOES NOT SHOW THE GATE SEALED');
  if (!(await page.locator('.sheet.is-top .breward.is-ember').count())) throw new Error('A SEAL TAKEN ADDS NO EMBER TO THE REWARDS');
  await scrollSheet('head'); await snap('brief-sealed');
  // Given back, so the run below walks in unsealed.
  await chip('seals'); await seal.click(); await settle();
  if ((await seal.getAttribute('aria-checked')) !== 'false') throw new Error('A SEAL TAPPED AGAIN WAS NOT GIVEN BACK');
  await close();
  if (await page.locator('.sheet.is-top .breward.is-ember').count()) throw new Error('A SEAL GIVEN BACK STILL PAYS');
  // The Feats say what they ask and pay, never how the System fared.
  await chip('feats');
  if ((await page.locator('.sheet.is-top .bfeat').count()) !== 3) throw new Error('THE BRIEF DOES NOT HOLD THREE FEATS');
  if (await page.locator('.sheet.is-top .bfeats', { hasText: /System \d+\/\d+/ }).count()) throw new Error('THE BRIEF SAYS HOW OFTEN THE SYSTEM MET A FEAT');
  // An alloy a Feat pays is its art and its figure, as the Par card's Ember is, never its name.
  for (const pay of await page.locator('.sheet.is-top .bfeat__pay').all()) {
    if (!(await pay.locator('.matart').count()) || /[a-z]/i.test(await pay.innerText())) throw new Error('A FEAT’S ALLOY IS NOT ITS ART AND FIGURE');
  }
  await snap('brief-feats'); await close();
  // Gate Clear Par: the road's par and the hunter's own best, then a row to each medal with the rounds it allows and its Ember.
  await chip('par');
  if ((await page.locator('.sheet.is-top .bpar__row').count()) !== 3) throw new Error('THE BRIEF DOES NOT STATE PAR AND ITS THREE MEDALS');
  if (!/\d/.test(await page.locator('.sheet.is-top .bpar__facts dd b').first().innerText())) throw new Error('THE BRIEF STATES NO PAR');
  if (!(await page.locator('.sheet.is-top .bpar .bbox__head', { hasText: 'Gate Clear Par' }).count())) throw new Error('THE PAR CARD IS NOT HEADED GATE CLEAR PAR');
  if ((await page.locator('.sheet.is-top .bpar__facts dt').allInnerTexts()).map((x) => x.toLowerCase()).join(',') !== 'par today,personal best') throw new Error('THE PAR CARD DOES NOT SET THE PERSONAL BEST BESIDE PAR');
  await snap('brief-par'); await close();
  // The file: the party's power against the boss's, the floors, never the moves or the rooms, and every reward.
  await chip('file');
  if ((await page.locator('.sheet.is-top .bfacts > div').count()) !== 3) throw new Error('THE FILE DOES NOT GIVE THE GATE’S FACTS');
  if (/moves|rooms/i.test(await page.locator('.sheet.is-top .bfacts').innerText())) throw new Error('THE FACTS COUNT THE MOVES OR THE ROOMS');
  if ((await page.locator('.sheet.is-top .bfacts dd .ico').count()) !== 2) throw new Error('THE POWERS IN THE FACTS HAVE NO MARK');
  if (!(await page.locator('.sheet.is-top .bfacts dt', { hasText: 'Floors' }).count())) throw new Error('THE FACTS DO NOT SAY THE FLOORS');
  if (!(await page.locator('.sheet.is-top .breward.is-xp').count())) throw new Error('THE FILE DOES NOT LIST THE REWARDS');
  await snap('brief-file'); await close();
  // Today's map opens in its own window; the brief never holds it.
  if (await page.locator('.sheet.is-top .dmap').count()) throw new Error('THE BRIEF HOLDS THE MAP ITSELF');
  await chip('map');
  if (!(await page.locator('.sheet.is-top .bmapsheet .dmap').count())) throw new Error('THE MAP DID NOT OPEN IN ITS OWN WINDOW');
  // The key is folded behind its button and drops under it.
  if (await page.locator('.sheet.is-top .dmap__key').count()) throw new Error('THE MAP KEY IS NOT FOLDED');
  await snap('brief-map');
  await page.locator('.sheet.is-top .dmap__keybtn').click(); await settle();
  if (!(await page.locator('.sheet.is-top .dmap__key li').count())) throw new Error('THE MAP KEY DID NOT DROP');
  await snap('brief-map-key');
  await page.locator('.sheet.is-top .bmapsheet .dmap__bar').click({ position: { x: 4, y: 4 } }); await settle();
  if (await page.locator('.sheet.is-top .dmap__key').count()) throw new Error('A TAP AWAY DID NOT FOLD THE MAP KEY');
  await close();
  if (!(await page.locator('.sheet.is-top .bchips').count())) throw new Error('CLOSING THE MAP DID NOT RETURN TO THE BRIEF');
  await scrollSheet('foot'); await snap('brief-foot');
  // The Association's hunters are not the hunter's to order: the brief holds no standing orders.
  if (await page.locator('.sheet.is-top .chips--orders').count()) throw new Error('THE BRIEF STILL GIVES STANDING ORDERS');
}
