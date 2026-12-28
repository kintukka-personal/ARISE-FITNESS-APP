/** The Codex, Tempering and a worn weapon's card, on a weapon made perfect and engraved. */
import { readFileSync } from 'node:fs';
import { fixture, seed } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 10;

export async function run(ctx) {
  const { phone, settle, snap, drain, close, nav } = ctx;
  // The worn weapon perfect and engraved, a Codex begun, and Ember to spend. A piece's best rolls are its design's.
  const page = await phone(seed(fixture('veteran'), (x) => {
    // Tempering opens at B-Rank.
    x.hunter.rank = 'B'; x.hunter.level = 35; x.hunter.xp = 0;
    x.codex = ['undead', 'goblinoid', 'insectoid', 'plant'];
    const w = x.items.find((i) => i.id === x.equipped.weapon);
    const line = readFileSync('src/data/equipment.ts', 'utf8').split('\n').find((l) => l.includes(`"id":"${w.defId}"`));
    const def = JSON.parse(line.trim().replace(/,$/, ''));
    w.engr = 'undead'; w.q = 1.25; w.rolls = (def.rolls ?? []).map((r) => r.max);
    delete w.temper; delete w.temperNew; delete w.tempers;
    x.materials = { ...x.materials, ember: 600 }; x.wallet.shards = Math.max(x.wallet.shards, 5000);
  }));

  // Engravings: a Codex and an engraved weapon worn. Equipment sets the attuned engraving in a socket to each
  // kind, a socket opens the Codex on it, the Codex reads the one chosen and lists each kind's stones, and the
  // piece's card shows its engraving and opens the Codex for its kind with Engrave.
  await nav('inventory');
  await page.locator('[data-hub="equipment"]').click(); await settle();
  if (!(await page.locator('.sheet.is-top .triad__sock.is-on', { hasText: 'Withering Strike' }).count())) throw new Error('EQUIPMENT DOES NOT SHOW THE ATTUNED ENGRAVING');
  if ((await page.locator('.sheet.is-top .triad__sock').count()) !== 3) throw new Error('EQUIPMENT DOES NOT SHOW A SOCKET TO EACH KIND OF GEAR');
  if (await page.locator('.sheet.is-top', { hasText: /\bLive\b/ }).count()) throw new Error('EQUIPMENT STILL SAYS LIVE');
  await page.locator('.sheet.is-top .triad').scrollIntoViewIfNeeded(); await snap('equipment-engravings');
  await page.locator('.sheet.is-top .triad__sock.is-on').first().click(); await settle();
  if (!(await page.locator('.sheet.is-top .cx-ins.is-attuned', { hasText: 'Withering Strike' }).count())) throw new Error('A SOCKET DOES NOT OPEN THE CODEX ON ITS ENGRAVING');
  if ((await page.locator('.sheet.is-top .cx-cell').count()) !== 5) throw new Error('THE CODEX DOES NOT LIST THE WEAPON ENGRAVINGS');
  if ((await page.locator('.sheet.is-top .cx-tab').count()) !== 3) throw new Error('THE CODEX DOES NOT HAVE A TAB TO EACH KIND');
  if ((await page.locator('.sheet.is-top .cx-cell:not(.is-sealed)').count()) !== 2) throw new Error('THE CODEX DOES NOT LIGHT WHAT IS KEPT');
  await snap('codex');
  await page.locator('.sheet.is-top .cx-tab', { hasText: 'Jewellery' }).click(); await settle();
  if ((await page.locator('.sheet.is-top .cx-cell').count()) !== 6) throw new Error('THE CODEX DOES NOT LIST THE JEWELLERY ENGRAVINGS');
  await page.locator('.sheet.is-top .cx-cell', { hasText: 'Unseen' }).click(); await settle();
  if (!(await page.locator('.sheet.is-top .cx-ins.is-sealed', { hasText: 'Left by Aberration bosses and Gatekeepers.' }).count())) throw new Error('A POWER NOT KEPT DOES NOT SAY WHERE IT IS FOUND');
  await snap('codex-sealed');
  await close();
  await page.locator('.sheet.is-top .pslot[aria-label^="Weapon"]').first().click(); await settle();
  await page.locator('.sheet.is-top .slotworn__open').click(); await settle();
  if (!(await page.locator('.sheet.is-top .engblock.is-attuned', { hasText: '[Engraving: Withering Strike]' }).count())) throw new Error('AN ENGRAVED PIECE DOES NOT SHOW ITS ENGRAVING');
  await page.locator('.sheet.is-top .engblock').scrollIntoViewIfNeeded(); await snap('item-engraving');
  await page.locator('.sheet.is-top .engblock .btn').click(); await settle();
  if ((await page.locator('.sheet.is-top .cx-cell').count()) !== 5 || await page.locator('.sheet.is-top .cx-tab').count()) throw new Error('THE CODEX OPENED FOR A WEAPON DOES NOT LIST ONLY THE WEAPON ENGRAVINGS');
  if (!(await page.locator('.sheet.is-top .cx-ins .btn', { hasText: 'Engrave' }).count())) throw new Error('A POWER KEPT CANNOT BE CUT INTO THE PIECE');
  await snap('codex-engrave');
  await close(); await close(); await close();
  await page.locator('.sheet.is-top .pslot[aria-label^="Weapon"]').first().click(); await settle();
  // Tempering: the worn weapon made perfect with Ember held. Its card shows the Temper slot with the Ember on its
  // button; TEMPER lists its slot's properties with their ranges, the price on its button and no shards; a roll
  // lands; a second stands Current against New, the better marked.
  await page.locator('.sheet.is-top .slotworn__open').click(); await settle();
  if (!(await page.locator('.sheet.is-top .temperslot.is-open').count())) throw new Error('A PERFECT PIECE HAS NO OPEN TEMPER SLOT');
  if (!(await page.locator('.sheet.is-top .temperslot .btn .embercost').count())) throw new Error('THE TEMPER SLOT\'S BUTTON DOES NOT CARRY ITS EMBER');
  await page.locator('.sheet.is-top .temperslot').scrollIntoViewIfNeeded(); await snap('item-temper-slot');
  await page.locator('.sheet.is-top .temperslot .btn').click(); await settle();
  if ((await page.locator('.sheet.is-top .tstat').count()) < 4) throw new Error('TEMPER DOES NOT LIST THE SLOT\'S PROPERTIES');
  if (!(await page.locator('.sheet.is-top .temperwin > .btn .embercost').count()) || await page.locator('.sheet.is-top .temperwin .shards').count()) throw new Error('TEMPER IS NOT PRICED IN EMBER ALONE');
  await snap('temper');
  await page.locator('.sheet.is-top .temperwin > .btn').click();
  await page.waitForSelector('.sheet.is-top .tresult', { timeout: 5000 }).catch(() => {}); await settle();
  if (!(await page.locator('.sheet.is-top .tresult').count())) throw new Error('A FIRST TEMPER DOES NOT LAND');
  await snap('temper-tempered');
  await page.locator('.sheet.is-top .temperwin > .btn').click();
  await page.waitForSelector('.sheet.is-top .tcompare__one.is-better', { timeout: 5000 }).catch(() => {}); await settle();
  if (!(await page.locator('.sheet.is-top .tcompare__one').count())) throw new Error('A SECOND TEMPER DOES NOT STAND CURRENT AGAINST NEW');
  if (await page.locator('.sheet.is-top .tcompare__one.is-better .tbetter').count() !== 1) throw new Error('THE BETTER OF TWO ROLLS IS NOT MARKED');
  await snap('temper-compare');
  await page.locator('.sheet.is-top .tcompare .btn', { hasText: 'Use New' }).click(); await settle(); await drain();
  await close();
  if (!(await page.locator('.sheet.is-top .itemrolls__temper').count())) throw new Error('THE TEMPER IS NOT AMONG THE PIECE\'S PROPERTIES');
  await page.locator('.sheet.is-top .itemrolls__temper').scrollIntoViewIfNeeded(); await snap('item-tempered');
  // A worn weapon's card: its familiarity, and the upgrade's alloys held over needed.
  if (!(await page.locator('.sheet.is-top .famcard').count())) throw new Error('THE WORN WEAPON SHOWS NO FAMILIARITY');
  await page.locator('.sheet.is-top .famcard').scrollIntoViewIfNeeded(); await snap('item-weapon');
  // Its sockets as one shape under Enhancements, and the way back to the Forge drawn as a blueprint.
  if ((await page.locator('.sheet.is-top .mods > .mod').count()) !== 2) throw new Error('THE WEAPON\'S CARD DOES NOT SET ITS ENGRAVING AND TEMPER AS TWO SOCKETS');
  if (!(await page.locator('.sheet.is-top .bpcard', { hasText: 'Forge another' }).count())) throw new Error('THE ITEM CARD HAS NO BLUEPRINT TO FORGE ANOTHER');
  await page.locator('.sheet.is-top .bpcard').scrollIntoViewIfNeeded(); await snap('item-weapon-foot');
  if (await page.locator('.sheet.is-top .fusion').count()) throw new Error('FUSION IS STILL ON THE ITEM CARD');
}
