/** The Gate clock run out: a Gate stirring past its budget, then a Dungeon Break with its way out sealed. */
import { fixture } from '../lib.mjs';

/** About how long it takes alone, in seconds: the runner starts the longest first. */
export const weight = 14;

export async function run(ctx) {
  const { phone, motion, edit, settle, snap, drain, openBrief, enterGate, fightRoom } = ctx;
  const page = await phone(fixture('veteran'));

  // A first room fought out, and the walk back to the entrance.
  await openBrief();
  await enterGate();
  await page.locator('button.gnode.is-next').first().click();
  await fightRoom();
  await page.locator('.dmap button.gnode--entrance').click(); await settle();
  /** Set the open run's clock to so many moves past its budget, and go back in. */
  const clockTo = async (to) => {
    await edit((x, to) => { const r = x.gates.raid; r.moves = r.clock + to.over; }, to);
    await page.waitForSelector('text=Go Back In', { timeout: 10000 }); await drain();
    await page.locator('text=Go Back In').click();
    await page.waitForSelector('.dmap', { timeout: 20000 }); await settle();
  };
  const walkOnce = () => page.locator('.dmap button.droom.is-done:not(.gnode--entrance)').first().click();
  // The budget spent, one move more: the Gate stirs.
  await clockTo({ over: 0 });
  await walkOnce(); await page.waitForSelector('.syswin__foot .btn', { timeout: 8000 }); await settle();
  if (!(await page.locator('.syswin', { hasText: 'The Gate is stirring.' }).count())) throw new Error('THE FIRST MOVE PAST THE BUDGET SAID NOTHING');
  await snap('arena-stir-window'); await drain();
  await clockTo({ over: 9 });
  if (!(await page.locator('.dmapwrap.is-stir').count())) throw new Error('A STIRRING GATE\'S PLAN DOES NOT STIR');
  if (!(await page.locator('.arena__map .gclock.is-stir').count())) throw new Error('A STIRRING GATE SHOWS NO CLOCK');
  if (/\/|left/.test(await page.locator('.arena__map .gclock').innerText())) throw new Error('THE STIRRING CLOCK COUNTS MOVES');
  await page.locator('.arena__map > .gclock').screenshot({ path: `${ctx.out}/arena-clock.png` });
  await snap('arena-map-stirring');
  // One move short of a Dungeon Break, one more: it begins, and the way out seals. Its window counts and shakes.
  await motion(true);
  await clockTo({ over: 19 });
  await page.locator('.dmap button.gnode--entrance').click(); await page.waitForSelector('.syswin__foot .btn', { timeout: 8000 });
  await page.waitForFunction(() => /\+[2-9]\d%/.test(document.querySelector('.redcount')?.textContent ?? ''), null, { timeout: 5000, polling: 'raf' });
  if (!(await page.locator('.syswin', { hasText: 'A Dungeon Break has begun.' }).count())) throw new Error('THE DUNGEON BREAK SAID NOTHING');
  // Its share counts up, slowly and then all at once, and the window shakes as it lands.
  await snap('arena-red-counting', false, { now: true });
  await page.waitForSelector('.redcount.is-done', { timeout: 6000 });
  if (!(await page.locator('.syswin.is-shake').count())) throw new Error('THE DUNGEON BREAK\'S WINDOW DID NOT SHAKE');
  await snap('arena-red-window'); await drain(); await motion(false); await settle();
  if (!(await page.locator('.arena__head .arena__red', { hasText: 'Dungeon Break' }).count())) throw new Error('A DUNGEON BREAK KEPT ITS NAME IN THE HEAD');
  if (!(await page.locator('.arena.is-redgate .dmapwrap.is-red').count())) throw new Error('A DUNGEON BREAK\'S PLAN IS NOT RED');
  if (await page.locator('.mapdock .btn', { hasText: /^Withdraw$/ }).count()) throw new Error('A DUNGEON BREAK OFFERED A WITHDRAWAL');
  if (!(await page.locator('.mapdock', { hasText: 'The way out is sealed' }).count())) throw new Error('A SEALED WAY OUT SAID NOTHING');
  await snap('arena-map-red');
}
