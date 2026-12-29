/** The party on the brief: its card, its window, the formation dragged by hand, and an Association hunter's card. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 18;

export async function run(ctx) {
  const { phone, settle, snap, dropped, close, scrollSheet, openBrief } = ctx;
  const page = await phone(fixture('veteran'));

  await openBrief();
  // The party on the brief is one row: its power and every face, and the row opens the party
  // window, where the formation, the bonuses and every member live.
  const prow = page.locator('.sheet.is-top .vcard--party');
  if (!(await prow.count())) throw new Error('THE BRIEF HAS NO PARTY CARD');
  if (!(await prow.locator('.vcard__head', { hasText: 'Your party' }).count()) || !/\d/.test(await prow.locator('.vcard__power').innerText())) throw new Error('THE PARTY CARD DOES NOT HOLD ITS NAME AND POWER');
  if (await page.locator('.sheet.is-top .bformation, .sheet.is-top .bonuschip').count()) throw new Error('THE BRIEF STILL LAYS OUT THE WHOLE FORMATION');
  if ((await prow.locator('.vcard__face.is-you').count()) !== 1) throw new Error('THE PARTY CARD DOES NOT SHOW THE HUNTER ONCE');
  const faces = await prow.locator('.vcard__face:not(.is-free)').count();
  await prow.scrollIntoViewIfNeeded(); await snap('brief-party');
  await prow.click(); await settle();
  // The window: the power split by who brings it, the formation, the bonuses, a row to every member, the Army.
  if (!(await page.locator('.sheet.is-top .pwin').isVisible())) throw new Error('THE PARTY ROW DID NOT OPEN THE PARTY WINDOW');
  if (!(await page.locator('.sheet.is-top .pwin__split i').count())) throw new Error('THE PARTY WINDOW DOES NOT SPLIT ITS POWER BY WHO BRINGS IT');
  if ((await page.locator('.sheet.is-top .pmember').count()) !== faces) throw new Error('THE PARTY WINDOW DOES NOT LIST EVERY MEMBER THE ROW SHOWS');
  if ((await page.locator('.sheet.is-top .pmember').first().locator('.pmember__stat').count()) !== 4) throw new Error('A MEMBER DOES NOT SET OUT ITS FOUR NUMBERS');
  await snap('party-window');
  // A bonus the squad reaches is a card, and opens the one tooltip.
  if (!(await page.locator('.sheet.is-top .pbonus.is-role').count())) throw new Error('THE PARTY WINDOW DOES NOT STATE THE SQUAD’S ROLE BONUSES');
  await page.locator('.sheet.is-top .pbonuses').scrollIntoViewIfNeeded(); await snap('party-bonuses');
  await page.locator('.sheet.is-top .pbonus').first().click(); await settle();
  if (!(await page.locator('.tip .tip__kind', { hasText: /^Role bonus$/i }).isVisible())) throw new Error('A ROLE BONUS CARD DID NOT OPEN ITS TOOLTIP');
  await snap('party-bonus-tip');
  await page.keyboard.press('Escape'); await settle();
  await page.locator('.sheet.is-top .pmembers').scrollIntoViewIfNeeded(); await snap('party-members');
  // A Shadow's row opens its card, and the hunter's own their Status.
  await page.locator('.sheet.is-top .pmember.is-shadow .pmember__hit').first().click(); await settle();
  if (!(await page.locator('.sheet.is-top .shadowcard').isVisible())) throw new Error('A SHADOW’S ROW DID NOT OPEN ITS CARD');
  await close();
  await page.locator('.sheet.is-top .pmember.is-you .pmember__hit').click(); await settle();
  if (!(await page.locator('.sheet.is-top .status').isVisible())) throw new Error('THE HUNTER’S ROW DID NOT OPEN THEIR STATUS');
  await close();
  if (!(await page.locator('.sheet.is-top .pwin').isVisible())) throw new Error('CLOSING A CARD DID NOT RETURN TO THE PARTY WINDOW');
  await page.locator('.sheet.is-top .bformation').scrollIntoViewIfNeeded(); await snap('party-formation');
  // Front and rear: every member's place on their face, and the hunter's own to choose; chosen, it is kept.
  // The party is a formation: a front rank and a rear rank, every member in the rank they stand in, the hunter among them.
  if ((await page.locator('.sheet.is-top .bformation__rank').count()) !== 2) throw new Error('THE PARTY IS NOT DRAWN AS A FORMATION');
  if ((await page.locator('.sheet.is-top .bformation__one.is-you').count()) !== 1) throw new Error('THE HUNTER DOES NOT STAND IN THE FORMATION');
  if (await page.locator('.sheet.is-top .bstand__opt').count()) throw new Error('THE BRIEF STILL CHOOSES WHERE THE HUNTER STANDS WITH BUTTONS');
  {
    // The hunter's face is dragged to the other rank, and a tap crosses back.
    const rankOfYou = () => page.locator('.sheet.is-top .bformation__one.is-you').evaluate((el) => el.closest('.bformation__rank').classList.contains('is-rear') ? 'rear' : 'front');
    const was = await rankOfYou();
    const to = was === 'front' ? 'rear' : 'front';
    await page.locator('.sheet.is-top .bformation').scrollIntoViewIfNeeded(); await settle();
    const from = await page.locator('.sheet.is-top .bformation__one.is-you .bformation__face').boundingBox();
    const into = await page.locator(`.sheet.is-top .bformation__rank.is-${to} .bformation__seats`).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 + 8, from.y + from.height / 2 + 8, { steps: 3 });
    await page.mouse.move(into.x + into.width * 0.7, into.y + into.height / 2, { steps: 12 }); await settle();
    if (!(await page.locator(`.sheet.is-top .bformation__rank.is-${to}.is-over`).count())) throw new Error('THE RANK UNDER THE DRAGGED HUNTER DID NOT LIGHT');
    await snap('brief-stand-drag');
    await dropped();
    if ((await rankOfYou()) !== to) throw new Error('DRAGGING THE HUNTER DID NOT MOVE THEM TO THE OTHER RANK');
    await snap('brief-stand');
    await page.locator('.sheet.is-top .bformation__one.is-you .bformation__me').click(); await settle();
    if ((await rankOfYou()) !== was) throw new Error('A TAP ON THE HUNTER DID NOT CROSS THEM BACK');
  }
  {
    // A Shadow is dragged to the other rank as the hunter is, kept in the save, and a tap crosses it back.
    const shadow = page.locator('.sheet.is-top .bformation__one.is-shadow.is-drag').first();
    if (!(await shadow.count())) throw new Error('NO SHADOW IN THE PARTY CAN BE DRAGGED');
    const name = (await shadow.locator('b').innerText()).trim();
    const seat = () => page.locator('.sheet.is-top .bformation__one.is-shadow', { hasText: name }).first();
    const rankOf = () => seat().evaluate((el) => el.closest('.bformation__rank').classList.contains('is-rear') ? 'rear' : 'front');
    const was = await rankOf();
    const to = was === 'front' ? 'rear' : 'front';
    const from = await seat().locator('.bformation__face').boundingBox();
    const into = await page.locator(`.sheet.is-top .bformation__rank.is-${to} .bformation__seats`).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 + 8, from.y + from.height / 2 + 8, { steps: 3 });
    await page.mouse.move(into.x + into.width * 0.2, into.y + into.height / 2, { steps: 12 }); await settle();
    if (!(await page.locator(`.sheet.is-top .bformation__rank.is-${to}.is-over`).count())) throw new Error('THE RANK UNDER THE DRAGGED SHADOW DID NOT LIGHT');
    if (!(await page.locator('.dragghost.is-shadow:not([hidden])').count())) throw new Error('THE DRAGGED SHADOW HAS NO GHOST');
    await snap('brief-shadow-drag');
    await dropped();
    if ((await rankOf()) !== to) throw new Error('DRAGGING A SHADOW DID NOT MOVE IT TO THE OTHER RANK');
    const kept = await page.evaluate((n) => (JSON.parse(localStorage.getItem('arise-rpg:save') ?? '{}').shadows?.army ?? []).some((x) => !!x.stand), name);
    if (!kept) throw new Error('A SHADOW MOVED ON THE BRIEF WAS NOT KEPT IN THE SAVE');
    await snap('brief-shadow-moved');
    await seat().locator('.bformation__me').click(); await settle();
    if ((await rankOf()) !== was) throw new Error('A TAP ON A SHADOW DID NOT CROSS IT BACK');
  }
  {
    // An Association hunter in the party opens their card: rank, class and power, how they fight, stats, the role
    // bonuses they take from the Shadows, their skills and their record beside you.
    const ally = page.locator('.sheet.is-top .bformation__ally').first();
    if (!(await ally.count())) throw new Error('NO ASSOCIATION HUNTER IN THE PARTY OPENS A CARD');
    const metHunter = await ally.getAttribute('data-hunter');
    await ally.click(); await settle();
    if (!(await page.locator('.sheet.is-top .huntercard').isVisible())) throw new Error('TAPPING A HUNTER DID NOT OPEN THEIR CARD');
    // Three sections, in the order a Shadow's card has them.
    {
      const heads = (await page.locator('.sheet.is-top .huntercard .section__head .label').allInnerTexts()).map((x) => x.trim().toUpperCase());
      if (heads.join('|') !== 'STATS|SKILLS & TRAITS|HISTORY') throw new Error(`THE HUNTER CARD'S SECTIONS ARE NOT STATS, SKILLS & TRAITS, HISTORY (${heads.join(', ')})`);
    }
    // Shadows and hunters share nothing directly, so the card says nothing of the squad.
    if (await page.locator('.sheet.is-top .huntercard .section', { hasText: 'From your Shadows' }).count()) throw new Error('THE HUNTER CARD STILL SPEAKS OF YOUR SHADOWS');
    // The class is said once, in its row, and Strike is a skill like any other.
    if ((await page.locator('.sheet.is-top .huntercard .huntercard__class').count()) !== 1) throw new Error('THE HUNTER CARD DOES NOT NAME THEIR CLASS ONCE');
    if (!(await page.locator('.sheet.is-top .huntercard .sp-skill', { hasText: '[Skill: Strike]' }).count())) throw new Error('THE HUNTER CARD DOES NOT LIST STRIKE AMONG THEIR SKILLS');
    if ((await page.locator('.sheet.is-top .huntercard .statrows .statrow').count()) !== 5) throw new Error('THE HUNTER CARD DOES NOT SET OUT FIVE STATS');
    // A hunter's stats are set out as the Status sheet sets the hunter's own: rows, open, no box round each.
    if (await page.locator('.sheet.is-top .huntercard .statrows .sysbox, .sheet.is-top .huntercard .hc-stats').count()) throw new Error('THE HUNTER CARD STILL BOXES ITS STATS');
    if (await page.locator('.sheet.is-top .huntercard', { hasText: /Partnership|Parties together|Among your partners/i }).count()) throw new Error('THE HUNTER CARD STILL SPEAKS OF PARTIES OR PARTNERSHIP');
    await snap('hunter-card');
    await page.locator('.sheet.is-top .huntercard .huntercard__class').click(); await settle();
    if (!(await page.locator('.tip.tip--system .tip__kind', { hasText: 'Class' }).isVisible())) throw new Error('A HUNTER\'S CLASS TAG DID NOT OPEN ITS TOOLTIP');
    await snap('hunter-class-tip');
    await page.keyboard.press('Escape'); await settle();
    await page.locator('.sheet.is-top .huntercard .sp-head__tags .sp-tag--style').click(); await settle();
    if (!(await page.locator('.tip.tip--system .tip__kind', { hasText: 'How they fight' }).isVisible())) throw new Error('A HUNTER\'S MELEE OR RANGED TAG DID NOT OPEN ITS TOOLTIP');
    // Front and Rear are rows: a rank is only ever a hunter's grade.
    if (await page.locator('.tip.tip--system', { hasText: /\branks?\b/ }).count()) throw new Error('THE MELEE OR RANGED TOOLTIP CALLS A ROW A RANK');
    await snap('hunter-style-tip');
    await page.keyboard.press('Escape'); await settle();
    // Each stat opens the one stat tooltip, the same the Status and Stats sheets open; the best is flagged `Best`.
    await page.locator('.sheet.is-top .huntercard .statrow').nth(1).click(); await settle();
    if (!(await page.locator('.tip.tip--system .tip__kind', { hasText: /^Stat$/i }).isVisible())) throw new Error('A HUNTER\'S STAT TAPPED DID NOT OPEN ITS TOOLTIP');
    // The same tooltip as the Status sheet's: what the stat does, then the figure.
    if (!(await page.locator('.tip.tip--system', { hasText: /Base \d+/ }).count())) throw new Error('A HUNTER\'S STAT TOOLTIP DOES NOT GIVE ITS FIGURE AS STATUS DOES');
    await snap('hunter-stat-tip');
    await page.keyboard.press('Escape'); await settle();
    if (await page.locator('.sheet.is-top .huntercard .statrow__aside', { hasText: /^Lead$/i }).count()) throw new Error('THE HUNTER CARD STILL FLAGS A STAT LEAD');
    // The favourite star stands at the far right of the name; starred, their face in the party wears it.
    const star = page.locator('.sheet.is-top .syshead__extra .favstar');
    if (!(await star.count())) throw new Error('THE HUNTER CARD HAS NO FAVOURITE STAR IN ITS NAME');
    await star.click(); await settle();
    if ((await star.getAttribute('aria-pressed')) !== 'true') throw new Error('THE FAVOURITE STAR DID NOT STAR THE HUNTER');
    await snap('hunter-favourite');
    await scrollSheet('foot'); await snap('hunter-card-2');
    await close();
    if (await page.locator('.sheet.is-top .huntercard').count()) throw new Error('THE HUNTER CARD DID NOT CLOSE');
    if (!(await page.locator(`.sheet.is-top .bformation__ally[data-hunter="${metHunter}"] .bformation__fav`).count())) throw new Error('A FAVOURITE HUNTER\'S FACE IN THE PARTY DOES NOT WEAR THE STAR');
    // A classed hunter's class tooltip: what kind of fighter it is, then its lead and the rung it rises to.
    const allies = page.locator('.sheet.is-top .bformation__ally');
    for (let i = 0; i < (await allies.count()); i++) {
      await allies.nth(i).click(); await settle();
      const tag = page.locator('.sheet.is-top .huntercard .huntercard__class.is-classed');
      if (await tag.count()) {
        await tag.click(); await settle();
        if (!(await page.locator('.tip.tip--system', { hasText: /Leads with \w+\. (Rises to .+ at [A-Z]-Rank|The highest class of its line)\./ }).count())) throw new Error('A CLASS TOOLTIP DOES NOT SAY ITS LEAD AND ITS NEXT RUNG');
        if (await page.locator('.tip.tip--system', { hasText: 'A class given to' }).count()) throw new Error('A CLASS STILL READS AS THE OLD LINE');
        await snap('hunter-classed-tip');
        await page.keyboard.press('Escape'); await settle();
        await close();
        break;
      }
      await close();
    }
  }
  // Back from the party window to the brief.
  await close();
  if (!(await page.locator('.sheet.is-top .vcard--party').count())) throw new Error('CLOSING THE PARTY WINDOW DID NOT RETURN TO THE BRIEF');
}
