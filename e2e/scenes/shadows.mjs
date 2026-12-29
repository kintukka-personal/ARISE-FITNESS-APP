/** The Shadows screen, the army, and a Shadow's card with everything on it that tells what it is. */
import { fixture, seed } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 20;

export async function run(ctx) {
  const { phone, settle, snap, close, nav, scrollSheet } = ctx;
  // A piece of Shadow equipment held, as a Shadows' cache leaves one.
  const page = await phone(seed(fixture('veteran'), (x) => { x.shadows.items = [{ id: 'sg-tour', slot: 'weapon', rank: 'C', q: 0.9, stats: { STR: 8, AGI: 4 } }]; }));
  await nav('shadows');
  await snap('shadows', true);
  await settle();
  // Shadow equipment is a row on the screen that counts what is held, and opens every piece found.
  if (!/1/.test(await page.locator('.linerow[data-hub="shadowgear"]').innerText())) throw new Error('THE SHADOWS SCREEN DOES NOT COUNT THE SHADOW EQUIPMENT HELD');
  await page.locator('.linerow[data-hub="shadowgear"]').click(); await settle();
  if (!(await page.locator('.sheet.is-top .sgrow', { hasText: 'Umbral Edge' }).count())) throw new Error('THE SHADOWS SCREEN DOES NOT LIST THE SHADOW EQUIPMENT HELD');
  await snap('shadows-equipment'); await close();
  // The squad on its stage opens the Army.
  await page.locator('.armystage__stage').click(); await snap('army'); await snap('army-full', true);
  // Kin and role bonuses under the squad: a chip to each family deployed, and to each role with its breakpoints.
  {
    const squad = await page.locator('.sheet.is-top .roster__slot:not(.is-free)').count();
    const fams = await page.locator('.sheet.is-top .kinchip--kin, .sheet.is-top .kinchip--all').count();
    const roles = await page.locator('.sheet.is-top .kinchip--role').count();
    if (!squad || !fams || !roles || fams > squad || roles > squad) throw new Error(`KIN AND FORMATION DO NOT FOLLOW THE SQUAD (${squad} deployed, ${fams} families, ${roles} roles)`);
    // A tap on a Kin opens its breakpoints under the tracker, as a trait's tooltip does; another closes it.
    await page.locator('.sheet.is-top .kinchip--kin').first().click(); await settle();
    if (!(await page.locator('.sheet.is-top .tip--inline .tip__tiers li', { hasText: '(2)' }).count())) throw new Error('A KIN DID NOT OPEN ITS BREAKPOINTS');
    if (!(await page.locator('.sheet.is-top .tip--inline .tip__title .tip__mark').count())) throw new Error('THE KIN\'S TOOLTIP DOES NOT LEAD WITH ITS MARK');
    await snap('army-kin');
    await page.locator('.sheet.is-top .kinchip--kin').first().click(); await settle();
    if (await page.locator('.sheet.is-top .tip--inline').count()) throw new Error('A SECOND TAP DID NOT CLOSE THE KIN');
  }
  await page.locator('.sheet.is-top .roster__row .roster__who').first().click(); await snap('shadow-detail');
  // Whether it is in the squad sits on a row of its own under what it was, never beside it or under its tags.
  {
    const kind = await page.locator('.sheet.is-top .sp-head--shadow .sp-head__was').boundingBox();
    const pill = await page.locator('.sheet.is-top .sp-head--shadow > .sp-head__who > .sp-head__state').boundingBox();
    if (!kind || !pill) throw new Error('THE SHADOW CARD DOES NOT SAY UNDER ITS NAME WHETHER IT IS DEPLOYED');
    if (pill.y < kind.y + kind.height - 1) throw new Error('THE DEPLOYED PILL DOES NOT STAND ON A ROW OF ITS OWN');
  }
  if (await page.locator('.sheet.is-top .sp-head__tags .sp-head__state').count()) throw new Error('THE DEPLOYED TAG STILL SITS UNDER THE SHADOW\'S TAGS');
  // Its creature's grade is pinned to the badge, and the tags are its family, role and how it fights alone.
  if (!(await page.locator('.sheet.is-top .sp-head__badge .sp-head__grade .rankplate').count())) throw new Error('THE GRADE IS NOT ON THE SHADOW\'S BADGE');
  if (await page.locator('.sheet.is-top .sp-head__tags .rankplate').count()) throw new Error('THE GRADE STILL LEADS THE SHADOW\'S TAGS');
  // Set out as a hunter's card: Stats, Skills & Traits, History, and no box of its next rank or of its Kin and role.
  {
    const heads = (await page.locator('.sheet.is-top .shadowcard .section__head .label').allInnerTexts()).map((x) => x.trim().toUpperCase());
    if (heads.join('|') !== 'STATS|EQUIPMENT|SKILLS & TRAITS|HISTORY') throw new Error(`THE SHADOW CARD'S SECTIONS ARE NOT STATS, EQUIPMENT, SKILLS & TRAITS, HISTORY (${heads.join(', ')})`);
    if (await page.locator('.sheet.is-top .shadowcard .sp-next').count()) throw new Error('THE SHADOW CARD STILL HOLDS A NEXT RANK BOX');
    if (await page.locator('.sheet.is-top .shadowcard .btn', { hasText: /^(Name|Rename|Recall|Deploy|Squad Full)$/ }).count()) throw new Error('THE SHADOW CARD STILL HAS ITS NAME OR RECALL BUTTONS');
    if ((await page.locator('.sheet.is-top .shadowcard .statrows .statrow').count()) !== 5) throw new Error('THE SHADOW CARD DOES NOT SET OUT FIVE STAT ROWS');
  }
  // Its equipment: four slots, the weapon's lit gold while a piece held fits; its window puts the piece on.
  {
    if ((await page.locator('.sheet.is-top .sgslots .sgslot').count()) !== 4) throw new Error('THE SHADOW CARD DOES NOT HAVE FOUR EQUIPMENT SLOTS');
    const power = await page.locator('.sheet.is-top .sp-row__power').innerText();
    await page.locator('.sheet.is-top .sgslot.is-call').first().click(); await settle();
    if (!(await page.locator('.sheet.is-top .sgwin .sgrow', { hasText: 'Umbral Edge' }).count())) throw new Error('THE SLOT WINDOW DOES NOT OFFER THE PIECE HELD');
    await snap('shadow-slot');
    await page.locator('.sheet.is-top .sgwin .btn', { hasText: 'Equip' }).first().click(); await settle();
    await close();
    if (!(await page.locator('.sheet.is-top .sgslot.is-on').count())) throw new Error('THE PIECE WAS NOT PUT ON');
    if ((await page.locator('.sheet.is-top .sp-row__power').innerText()) === power) throw new Error('THE PIECE WORN DID NOT RAISE THE SHADOW\'S POWER');
    await page.locator('.sheet.is-top .sgslots').scrollIntoViewIfNeeded(); await snap('shadow-equipment');
  }
  // `Deployed` is the button that takes it out of the squad, `Not deployed` the one that puts it back.
  {
    const pill = page.locator('.sheet.is-top .sp-head--shadow > .sp-head__who > button.sp-head__state');
    const was = (await pill.innerText()).trim().toUpperCase();
    if (!/^(DEPLOYED|NOT DEPLOYED)$/.test(was)) throw new Error(`THE DEPLOYED PILL READS ${was}`);
    if (await pill.evaluate((el) => el.classList.contains('is-full'))) {
      // A full squad: the pill says so and leaves the squad as it is.
      await pill.click(); await settle();
      if (!(await page.locator('.toast', { hasText: 'The squad is full.' }).count())) throw new Error('A FULL SQUAD DID NOT SAY SO');
    }
    else {
    await pill.click(); await settle();
    const now = (await pill.innerText()).trim().toUpperCase();
    if (now === was) throw new Error('TAPPING THE DEPLOYED PILL DID NOT DEPLOY OR TAKE OUT THE SHADOW');
    if (now === 'NOT DEPLOYED') await snap('shadow-not-deployed');
    await pill.click(); await settle();
    if ((await pill.innerText()).trim().toUpperCase() !== was) throw new Error('A SECOND TAP ON THE PILL DID NOT PUT IT BACK');
    }
  }
  // Its rank tells what the next asks, in the one tooltip, each ask met or not.
  {
    const rank = page.locator('.sheet.is-top .sp-row__rank .sp-rank');
    await rank.click(); await settle();
    if (!(await page.locator('.tip.tip--shadow .tip__kind', { hasText: 'Rank' }).isVisible())) throw new Error('THE RANK TAPPED DID NOT OPEN ITS TOOLTIP');
    if (!(await page.locator('.tip.tip--shadow', { hasText: /level cap|awakens it a star|every star awakened/i }).count())) throw new Error('THE RANK\'S TOOLTIP DOES NOT SAY WHAT THE NEXT RANK BRINGS');
    if (!(await page.locator('.tip.tip--shadow .tip__needs li', { hasText: 'Shadow Essence' }).count()) && !(await page.locator('.tip.tip--shadow', { hasText: 'every star awakened' }).count())) throw new Error('THE RANK\'S TOOLTIP DOES NOT SAY THE SHADOW ESSENCE IT TAKES');
    await snap('shadow-rank-tip');
    await page.keyboard.press('Escape'); await settle();
  }
  // A stat tells what it is, and its creature's own figure beside what it has grown to.
  {
    await page.locator('.sheet.is-top .shadowcard .statrow').first().click(); await settle();
    if (!(await page.locator('.tip.tip--shadow .tip__kind', { hasText: 'Stat' }).isVisible())) throw new Error('A SHADOW\'S STAT TAPPED DID NOT OPEN ITS TOOLTIP');
    if (!(await page.locator('.tip.tip--shadow', { hasText: "Its creature's own" }).count())) throw new Error('A SHADOW\'S STAT DOES NOT SAY ITS CREATURE\'S OWN FIGURE');
    await snap('shadow-stat-tip');
    await page.keyboard.press('Escape'); await settle();
  }
  // The card's family and role tell what they are to the squad when tapped, and a tap away closes it.
  if ((await page.locator('.sheet.is-top .sp-head__tags .infotag').count()) !== 3) throw new Error('THE SHADOW CARD\'S FAMILY, ROLE AND PLACE DO NOT TELL WHAT THEY ARE');
  await page.locator('.sheet.is-top .sp-head__tags .infotag').first().hover(); await settle();
  await page.locator('.sheet.is-top .sp-head__tags .infotag').first().click(); await settle();
  // The game's one tooltip, as a fight's: its mark and name, its kind, a sentence coloured by its keywords.
  if (!(await page.locator('.tip.tip--shadow', { hasText: 'Kin' }).isVisible())) throw new Error('A FAMILY TAG TAPPED SAID NOTHING OF ITS KIN');
  if (!(await page.locator('.tip.tip--shadow .tip__title .tip__mark').count())) throw new Error('THE FAMILY\'S TOOLTIP DOES NOT LEAD WITH ITS MARK');
  if (!(await page.locator('.tip.tip--shadow .kw').count())) throw new Error('THE FAMILY\'S TOOLTIP DOES NOT COLOUR ITS KEYWORDS');
  await snap('shadow-tag-tip');
  await page.locator('.tipshade').click({ position: { x: 10, y: 10 } }); await settle();
  if (await page.locator('.tip.tip--shadow').count()) throw new Error('A TAP AWAY DID NOT CLOSE THE TAG\'S TOOLTIP');
  await page.locator('.sheet.is-top .sp-head__tags .infotag').nth(1).click(); await settle();
  // A role's tooltip says what its role bonus gives the whole party, and nothing that decides nothing: not where it stands.
  if (!(await page.locator('.tip.tip--shadow', { hasText: 'give the whole party' }).isVisible())) throw new Error('A ROLE TAG TAPPED DID NOT SAY WHAT ITS ROLE BONUS GIVES');
  if (await page.locator('.tip.tip--shadow', { hasText: 'Stands in the' }).count()) throw new Error('A ROLE\'S TOOLTIP STILL SAYS WHERE IT STANDS');
  if (!(await page.locator('.tip.tip--shadow .tip__kind', { hasText: 'Role bonus' }).count())) throw new Error('THE ROLE\'S TOOLTIP DOES NOT NAME ITS KIND');
  if ((await page.locator('.tip.tip--shadow .tip__tiers li').count()) !== 3) throw new Error('THE ROLE\'S TOOLTIP DOES NOT LIST ITS THREE BREAKPOINTS');
  await snap('shadow-role-tip');
  await page.keyboard.press('Escape'); await settle();
  // Beside the role, how the Shadow fights: Melee or Ranged, its tooltip where it takes its place and how its hits reach.
  const style = page.locator('.sheet.is-top .sp-head__tags .sp-tag--style');
  if (!/^(Melee|Ranged)\b/.test((await style.innerText()).trim())) throw new Error('THE SHADOW CARD DOES NOT SAY HOW IT FIGHTS');
  await style.click(); await settle();
  if (!(await page.locator('.tip.tip--shadow .tip__kind', { hasText: 'How it fights' }).isVisible())) throw new Error('THE MELEE OR RANGED TAG TAPPED DID NOT OPEN ITS TOOLTIP');
  if (!(await page.locator('.tip.tip--shadow', { hasText: 'Fights best from the' }).count())) throw new Error('THE MELEE OR RANGED TOOLTIP DOES NOT SAY WHERE IT TAKES ITS PLACE');
  await snap('shadow-style-tip');
  await page.keyboard.press('Escape'); await settle();
  // The card runs past the fold: its stats, skills, record and release, scrolled to.
  await scrollSheet('foot'); await snap('shadow-detail-2');
  // Its Kin and role bonus are its tags' to tell: the card keeps no section of them.
  if (await page.locator('.sheet.is-top .shadowcard .section', { hasText: 'Kin & Role' }).count()) throw new Error('THE CARD STILL KEEPS A KIN & ROLE SECTION');
  if (!(await page.locator('.sheet.is-top .shadowcard .hc-history__rows', { hasText: 'Bound' }).count())) throw new Error('THE SHADOW\'S HISTORY DOES NOT SAY WHEN IT WAS BOUND');
  if (await page.locator('.sheet.is-top .sp-skill', { hasText: 'Leading derived stat' }).count()) throw new Error('A PASSIVE STILL SAYS LEADING DERIVED STAT');
  await scrollSheet('head');
  // Naming from the pencil in the card's header: the System's line, the field across the window, and the two acts under it.
  await page.locator('.sheet.is-top .syshead .headedit').click(); await settle();
  if (!(await page.locator('.syswin .namefield__input').isVisible())) throw new Error('THE NAME WINDOW DID NOT OPEN');
  await page.locator('.syswin .namefield__input').click(); await page.keyboard.type('Bellion'); await snap('shadow-name');
  await page.locator('.syswin .namefield .btn', { hasText: 'Cancel' }).click(); await settle();
  if (await page.locator('.syswin').count()) throw new Error('CANCEL LEFT THE NAME WINDOW OPEN');
  // The card gives no orders.
  if (await page.locator('.sheet.is-top .chip--btn', { hasText: 'Army Orders' }).count()) throw new Error('THE CARD STILL GIVES ORDERS');
  await close();
  // A status a Shadow wards off is a tag that opens what it wards off, as the fight tells a status.
  {
    const rows = page.locator('.sheet.is-top .roster__row .roster__who');
    let told = false;
    for (let i = 0; i < Math.min(await rows.count(), 12) && !told; i++) {
      await rows.nth(i).click(); await settle();
      const ward = page.locator('.sheet.is-top .bwards .wardword').first();
      if (await ward.count()) {
        await ward.scrollIntoViewIfNeeded(); await settle();
        await ward.click(); await settle();
        if (!(await page.locator('.tip.tip--shadow .tip__kind', { hasText: /Immune|Resists/i }).isVisible())) throw new Error('A WARD TAPPED DID NOT SAY WHAT IT WARDS OFF');
        if (!(await page.locator('.tip.tip--shadow', { hasText: /never lands on it|Status Save \+\d+/ }).count())) throw new Error('A WARD\'S TOOLTIP DOES NOT SAY WHAT THE WARD DOES');
        await snap('shadow-ward-tip');
        await page.keyboard.press('Escape'); await settle();
        told = true;
      }
      await close();
    }
    if (!told) throw new Error('NO SHADOW IN THE VETERAN\'S ARMY WARDS OFF A STATUS TO TEST');
  }
}
