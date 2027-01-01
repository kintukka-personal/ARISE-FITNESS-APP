/**
 * What the smoke test and the visual tour share: the server over `dist/`, the phone, and the ways a player
 * taps through the game. Nothing here sleeps blind: a step waits on what it started (`settle`), or on the
 * thing it needs to see.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

export const KEY = 'arise-rpg:save';
const VIEW = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };

// ------------------------------------------------------------------ the server and the browser

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
};

/** `dist/` (or the build in `E2E_DIST`) over HTTP on a free port, every file kept in memory once read. */
export async function serve(root = process.env.E2E_DIST ?? 'dist') {
  if (!existsSync(join(root, 'index.html'))) throw new Error(`${root}/ holds no build: run \`npm run build\` first`);
  const held = new Map();
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\]|\.\.)+/, '') || 'index.html';
    const file = join(root, path);
    if (!held.has(file)) held.set(file, existsSync(file) && statSync(file).isFile() ? readFileSync(file) : null);
    const body = held.get(file);
    if (!body) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'content-length': body.length, 'cache-control': 'no-cache' });
    res.end(body);
  });
  await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); });
  return { url: `http://localhost:${server.address().port}/`, close: () => { server.closeAllConnections(); server.close(); } };
}

export const launch = () => chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

// ------------------------------------------------------------------ saves

/** A fixture as raw JSON: `fixture('veteran')`. */
export const fixture = (name) => readFileSync(`e2e/fixtures/${name}.json`, 'utf8');

/** The day the tour is played on, as the game keys it. `E2E_DAY=2027-01-05` plays another day's Gates: the board, the maps and the shelf are drawn from the date. */
const SHIFT = process.env.E2E_DAY ? Date.parse(`${process.env.E2E_DAY}T12:00:00`) - Date.now() : 0;
export const today = () => { const d = new Date(Date.now() + SHIFT); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); };

/** A save with `edit` made to it before it is ever loaded, which spares the page a reload. */
export function seed(raw, edit) {
  const save = JSON.parse(raw);
  edit(save);
  return JSON.stringify(save);
}

// ------------------------------------------------------------------ the driver

/**
 * One player: the pages it opens, the helpers that drive the one opened last, and what went wrong on any of
 * them (`errors` from the console, `dotted` for a line that joins facts with a middle dot, `resized` for a window that is not the one size). A `still`
 * driver's phones ask for reduced motion, as a player can: every screen stands where its animations end, at a third of
 * the time. `motion(true)` turns it back on for the part of a scene that is about something moving.
 */
export function driver({ browser, url, out, still = false }) {
  mkdirSync(out, { recursive: true });
  const errors = [];
  const dotted = [];
  const resized = [];
  const contexts = [];
  /** @type {import('playwright').Page} */
  let page;
  /** @type {import('playwright').CDPSession} */
  let cdp;
  let calm = still;

  /**
   * A fresh phone. Given a save, it is loaded onto it and the game opened, its first windows answered. The
   * service worker is left out of a seeded phone: it would fetch the whole build again for every one.
   */
  async function phone(raw) {
    const cx = await browser.newContext({ ...VIEW, serviceWorkers: raw ? 'block' : 'allow', reducedMotion: calm ? 'reduce' : 'no-preference' });
    contexts.push(cx);
    page = await cx.newPage();
    cdp = await cx.newCDPSession(page);
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    if (SHIFT) await page.addInitScript((by) => { const D = Date; globalThis.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + by); } static now() { return D.now() + by; } }; }, SHIFT);
    if (raw) {
      // Health, mana and fatigue recover by the hour from when the fixture was written: they start from now,
      // so every run sees the hunter as the fixture left them.
      const json = seed(raw, (s) => { if (s.vitals) s.vitals.at = Date.now() + SHIFT; });
      await page.addInitScript(([k, j]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, j); sessionStorage.setItem('seeded', '1'); } }, [KEY, json]);
      await page.goto(url);
      await page.waitForSelector('#main');
      await drain();
    }
    return page;
  }

  /** Turn the motion on for something a scene checks as it moves, and off again after. */
  async function motion(on) {
    calm = still && !on;
    await page.emulateMedia({ reducedMotion: calm ? 'reduce' : 'no-preference' });
  }

  /** Close every phone opened: the scene is over. */
  const hangUp = () => Promise.all(contexts.map((c) => c.close()));

  /** Change the save the game holds, and open the game again on it. */
  async function edit(fn, arg) {
    // The game writes its save 150 ms after a change and again as it is left, so it is changed once the page has gone.
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    const got = await page.evaluate(([k, src, a]) => {
      const x = JSON.parse(localStorage.getItem(k));
      const r = new Function(`return (${src})`)()(x, a);
      localStorage.setItem(k, JSON.stringify(x));
      return r;
    }, [KEY, String(fn), arg]);
    await page.reload();
    return got;
  }

  /** The save as it is stored. */
  const stored = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}'), KEY);

  /**
   * Wait for what the last tap started to finish: no animation or transition with an end still running, and
   * nothing on the page changing or scrolling for three frames, up to `max`. A line typing itself out does not count. What a
   * timer holds back (a roll landing, a loot card charging) shows nothing until it fires: wait for that by name.
   */
  async function settle(max = 2000) {
    const [took, why] = await page.evaluate((max) => new Promise((done) => {
      const t0 = performance.now();
      let still = t0;
      let frames = 0;
      const typing = (n) => (n.nodeType === 1 ? n : n.parentElement)?.closest('.is-typing, .voice__line, .coachcard__line');
      let why = '';
      const seen = new MutationObserver((ms) => { const m = ms.find((x) => !typing(x.target)); if (m) { why = `${m.type} ${m.attributeName ?? ''} on ${m.target.nodeName}.${m.target.getAttribute?.('class') ?? ''}`; still = performance.now(); frames = 0; } });
      seen.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
      const moved = () => { still = performance.now(); frames = 0; };
      document.addEventListener('scroll', moved, { capture: true, passive: true });
      const ends = (a) => a.playState === 'running' && a.animationName !== 'logGo' && Number.isFinite(Number(a.effect?.getComputedTiming().endTime)); // a line of the log fades for seconds after it is read
      const look = () => {
        const now = performance.now();
        const a = document.getAnimations().find(ends);
        if (a) { why = `${a.animationName ?? a.transitionProperty} on ${a.effect?.target?.getAttribute?.('class')}`; still = now; frames = 0; }
        if ((++frames > 3 && now - still >= 45) || now - t0 >= max) { seen.disconnect(); document.removeEventListener('scroll', moved, { capture: true }); done([now - t0, why]); } else requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    }), max);
    if (process.env.E2E_TRACE && took >= max) console.log(`settle ran to ${max} ms (${why}): ${new Error().stack.split('\n').find((l) => l.includes('/scenes/') || l.includes('smoke'))?.trim()}`);
  }

  /** A wait with a reason nothing on the page shows. Say the reason beside it. */
  const sleep = (ms) => page.waitForTimeout(ms);
  const visible = (sel) => page.locator(sel).first().isVisible().catch(() => false);
  /** Wait for `test` (run in the page) to hold, or fail with `said`. */
  const until = (test, said, arg = null, timeout = 8000) => page.waitForFunction(test, arg, { timeout, polling: 'raf' }).catch(() => { throw new Error(said); });

  /**
   * A shot of the screen (`full`, of the whole page), taken once it has settled. `now` takes it as it stands, for
   * something caught on the move. Every one is read for a middle dot first: nothing a player reads joins facts
   * with one (VOICE.md, "No middle dots"). It is asked of Chromium directly, which takes a sixth of the time
   * `page.screenshot` does.
   */
  /** With `E2E_ICONS=<file>`, every icon on the screen as a line: what it is, the class it stands in and its size (docs/ICONS.md). */
  async function icons(name) {
    const seen = await page.evaluate(() => [...document.querySelectorAll('.ico, .painted, main svg, .sheet svg')].map((e) => {
      const r = e.getBoundingClientRect(), p = e.parentElement;
      const d = e.tagName === 'svg' ? e.querySelector('path')?.getAttribute('d')?.slice(0, 24) ?? '' : '';
      return { art: e.dataset.art ?? '', d, cls: String(e.className.baseVal ?? e.className), in: `${p?.className?.baseVal ?? p?.className ?? ''}`, w: Math.round(r.width), h: Math.round(r.height) };
    }).filter((x) => x.w > 4));
    appendFileSync(process.env.E2E_ICONS, seen.map((x) => JSON.stringify({ at: name, ...x })).join('\n') + '\n');
  }

  async function snap(name, full = false, { now = false } = {}) {
    if (!now) await settle();
    const { said, w, h } = await page.evaluate(() => ({ said: document.body.innerText, w: document.documentElement.scrollWidth, h: Math.max(document.documentElement.scrollHeight, innerHeight) }));
    // Every window stands at one size, whatever it shows; only a moment takes the whole screen.
    const odd = await page.evaluate(() => [...document.querySelectorAll('.sheet:not(.is-stage) .sheet__panel')].map((e) => ({ name: e.closest('.sheet').getAttribute('aria-label'), h: Math.round(e.offsetHeight), want: innerWidth < 720 ? innerHeight - 18 : Math.min(innerHeight - 48, 860) })).filter((x) => Math.abs(x.h - x.want) > 1));
    for (const x of odd) resized.push(`${name}: ${x.name} is ${x.h} high, not ${x.want}`);
    for (const line of said.split('\n')) if (line.includes('\u00b7')) dotted.push(`${name}: ${line.trim()}`);
    if (process.env.E2E_ICONS) await icons(name);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, ...(full ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } } : {}) });
    await writeFile(`${out}/${name}.png`, Buffer.from(data, 'base64'));
  }

  /** The middle of an element on the page. */
  async function mid(loc) {
    const b = await loc.boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }

  /** Let go of what is being dragged. The click a drag ends on is swallowed for 350 ms (`ui/drag.ts`), so the next tap waits it out. */
  async function dropped() {
    await page.mouse.up();
    await sleep(380);
    await settle();
  }

  /** Press a hold button and keep it down until it has sealed. */
  async function hold(sel) {
    const at = await mid(page.locator(sel).first());
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.waitForFunction((s) => { const b = document.querySelector(s); return !b || b.matches('.is-done, .is-failed'); }, sel, { timeout: 12000, polling: 'raf' });
    await page.mouse.up();
  }

  /**
   * Close whatever the System has put on screen: windows, holds, tours. `primary` takes a window's lit button
   * (a new player going along with it); otherwise its last. One window can follow another a quarter of a second
   * after it closes (`whenIdle`), so once one has been closed the quiet must last that long.
   */
  async function drain({ primary = false } = {}) {
    let closed = false;
    for (let i = 0; i < 80; i++) {
      const what = await page.evaluate((patience) => new Promise((done) => {
        const shown = (sel) => [...document.querySelectorAll(sel)].some((e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0);
        const t0 = performance.now();
        const look = () => {
          const app = [...document.querySelectorAll('.syswin--app')].some((e) => /A Shadow Lingers/i.test(e.textContent));
          const on = shown('.sysgate .holdbtn') ? 'hold' : app ? 'linger' : shown('.syswin__foot .btn--primary') ? 'primary' : shown('.syswin__foot .btn') ? 'foot' : shown('.syswin') ? 'win' : shown('.tour') ? 'tour' : null;
          if (on) done(on); else if (performance.now() - t0 > patience) done(null); else setTimeout(look, 30);
        };
        look();
      }), closed ? 340 : 90);
      if (!what) return;
      closed = true;
      if (what === 'hold') { await hold('.sysgate .holdbtn'); await page.waitForFunction(() => !document.querySelector('.sysgate .holdbtn.is-done'), null, { timeout: 8000 }); continue; }
      // A Shadow left lingering asks before the Gate is left; the walk leaves it.
      const at = what === 'linger' ? page.locator('.syswin__foot .btn', { hasText: 'Leave Anyway' })
        : what === 'primary' && primary ? page.locator('.syswin__foot .btn--primary').first()
        : what === 'win' ? page.locator('.syswin').first()
        : what === 'tour' ? page.locator('.tour')
        : page.locator('.syswin__foot .btn').last();
      // The window can go, or finish typing and grow its buttons, between the look and the tap: look again.
      await at.click({ timeout: 2000, ...(what === 'tour' ? { position: { x: 10, y: 10 } } : {}) }).catch(() => {});
    }
    throw new Error('THE SYSTEM NEVER STOPPED OPENING WINDOWS');
  }

  /** Close the sheet on top. */
  async function close() {
    await page.locator('.sheet.is-top .iconbtn[aria-label="Close"]').first().click();
    await settle();
  }

  /**
   * Use the nav bar as a player would: close whatever sheet is over it first (a level-up's Allocate opens Status).
   * `leave` leaves whatever the screen opens with standing.
   */
  async function nav(k, { leave = false, ...opts } = {}) {
    if (await visible('.sysgate, .syswin')) await drain(opts);
    for (let i = 0; i < 5 && (await visible('.sheet.is-top .iconbtn[aria-label="Close"]')); i++) await close();
    await page.locator(`[data-nav="${k}"]`).click();
    await page.waitForSelector(`[data-nav="${k}"][aria-current="page"], .syswin, .tour`);
    if (!leave) await drain(opts);
  }

  /** Scroll the sheet on top to its head or its foot. */
  async function scrollSheet(to) {
    await page.locator('.sheet.is-top .sheet__body').evaluate((el, foot) => { el.scrollTop = foot ? el.scrollHeight : 0; }, to === 'foot');
    await settle();
  }

  /** The brief of the first Gate standing open, from the radar's board. */
  async function openBrief() {
    await nav('gates');
    await page.locator('.gradar__all').click(); await settle();
    await page.locator('.sheet.is-top .gaterow:not(.is-shut):not(.is-practice)').first().click();
    await page.waitForSelector('.sheet.is-top .bhero:not(.is-pending)'); await settle();
    await drain();
  }

  /** Open one of the brief's papers, each behind a chip: `seals`, `feats`, `par`, `score`, `map` or `file`. */
  async function chip(key) {
    await page.locator(`.sheet.is-top [data-chip="${key}"]`).click();
    await settle();
  }

  /** From an open brief into the run, its map drawn. */
  async function enterGate(sel = 'text=Enter The Gate') {
    await page.locator(sel).click(); await settle(); await drain();
    await page.waitForSelector('.arena', { timeout: 10000 });
    await settle();
  }

  // ---------------------------------------------------------------- the arena

  /** What the hunter's turn looks like: the bar of actions, lit. */
  const TURN = '.actbar:not(.is-busy)';

  /** The arena's pace, one button that steps 1, 2, Skip and round again; or `auto`, its own beside it. */
  async function setPace(which) {
    if (which === 'auto') {
      if ((await page.locator('.pacebtn--auto').getAttribute('aria-pressed')) !== 'true') await page.locator('.pacebtn--auto').click();
      return;
    }
    for (let i = 0; i < 3 && (await page.locator('.pacebtn[data-pace]').getAttribute('data-pace')) !== String(which); i++) await page.locator('.pacebtn[data-pace]').click();
    if ((await page.locator('.pacebtn[data-pace]').getAttribute('data-pace')) !== String(which)) throw new Error(`THE PACE NEVER CAME ROUND TO ${which}`);
  }

  /**
   * Take an action from the bar: one tap acts. A blow closes a ring on its foe first; `timed` taps as it closes, and
   * otherwise it lands by itself. At Skip there is no ring.
   */
  async function act(use, { timed = false } = {}) {
    const at = page.locator(`${TURN} [data-act="${use}"]`);
    // Timed inside the page, armed before the tap, so a slow machine's round trips never make the blow late.
    const landed = timed && page.evaluate(() => new Promise((done) => {
      const t0 = performance.now();
      const look = () => {
        const ring = document.querySelector('.bf__catch');
        if (ring) setTimeout(() => { ring.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); done(true); }, 540); // the ring closes at 560 ms (`RING` in ui/battle.tsx)
        else if (performance.now() - t0 > 4000) done(false); else requestAnimationFrame(look);
      };
      look();
    }));
    // The action a lesson points at pulses, so it never holds still for the click's own check.
    await at.click({ force: await at.evaluate((el) => el.matches('.is-point')) });
    if (timed && !(await landed)) throw new Error('A BLOW CLOSED NO RING TO TIME IT BY');
  }

  /** Wait for the hunter's next turn, or the room's end, tapping through whatever windows open on the way. */
  async function nextTurn() {
    for (let i = 0; i < 20; i++) {
      await until(() => [...document.querySelectorAll('.actbar:not(.is-busy), button.gnode.is-next, .nodepanel, .syswin')].some((e) => e.checkVisibility()) || /Claim The Gate|Carried Out/i.test(document.querySelector('.arena__foot')?.textContent ?? ''), 'THE NEXT TURN NEVER CAME', null, 30000);
      if (!(await visible('.syswin'))) return;
      await drain();
    }
  }

  /** Fight the room out by hand at Skip, a Strike a turn, until the plan shows again or the party is carried out. */
  async function fightRoom() {
    // The first turn of all opens with a window; it goes before the pace is set.
    await nextTurn();
    await setPace('skip');
    for (let i = 0; i < 80; i++) {
      await nextTurn();
      if (await visible('.arena__foot >> text=Carried Out') || await visible('button.gnode.is-next')) return;
      if (await visible(TURN)) await act('Strike');
      else if (await visible('.nodepanel button.cacheemblem')) { await page.locator('.nodepanel button.cacheemblem').click(); await page.waitForSelector('.nodepanel .nodepanel__finds', { timeout: 5000 }); }
      else if (await visible('.nodepanel .btn')) await page.locator('.nodepanel .btn').last().click();
      await settle(400);
    }
  }

  /** The results as they open: their title card, their figures alone, their outcome on one line. */
  async function checkResults() {
    // One lit button at a time: what the screen asks for, then the way out.
    const lit = await page.locator('.arena--results :is(.btn--primary, .btn--shadow, .nextstep)').evaluateAll((els) => els.filter((e) => e.checkVisibility()).map((e) => e.textContent.trim()));
    if (lit.length > 1) throw new Error(`MORE THAN ONE LIT BUTTON ON THE RESULTS: ${lit.join(', ')}`);
    await page.waitForSelector('.arena--results');
    // The title draws in over a moment; it is measured once it has.
    await settle();
    if (!(await visible('.arena--results .rdock .btn'))) throw new Error('THE RESULTS HAVE NO WAY OUT ON THE SCREEN');
    // XP and shards stand as figures alone.
    if (await page.locator('.arena--results .rpay__one i').count()) throw new Error('THE RESULTS STILL QUALIFY THEIR XP OR SHARDS');
    // The outcome stands on one line, and the line under it never repeats it.
    const head = await page.locator('.arena--results :is(.rhead, .riftres__title) h2').evaluate((el) => ({ over: el.scrollWidth - el.clientWidth, h: el.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(el).lineHeight) || 0, t: el.textContent }));
    if (head.over > 1 || (head.lh && head.h > head.lh * 1.6)) throw new Error(`THE RESULTS' TITLE DOES NOT FIT ONE LINE (${head.t})`);
    const sub = (await page.locator('.arena--results :is(.rhead, .riftres__title) p').allInnerTexts()).join(' ');
    if (sub && head.t && sub.toLowerCase().includes(head.t.toLowerCase().split(' ').slice(0, 2).join(' '))) throw new Error(`THE RESULTS' LINE REPEATS ITS TITLE (${sub})`);
  }

  /** Hand the rest of a run to the System and wait for its results. */
  async function autoToResults() {
    await setPace('skip');
    await setPace('auto');
    for (let i = 0; i < 60; i++) {
      await until(() => document.querySelector('.arena--results, .syswin') || /Claim The Gate|Carried Out/i.test(document.querySelector('.arena__foot')?.textContent ?? ''), 'AUTO NEVER FINISHED THE RUN', null, 60000);
      if (await visible('.arena--results')) break;
      if (await visible('.syswin')) { await drain(); continue; }
      await page.locator('.arena__foot >> text=/Claim The Gate|Carried Out/').first().click();
      break;
    }
    await checkResults();
  }

  /** Turn over every piece of loot on the results, and wait for the high grades to finish gathering themselves. */
  async function revealLoot() {
    for (let n = 0; n < 12 && (await page.locator('.flip.is-down').count()); n++) await page.locator('.flip.is-down').first().click();
    await page.waitForFunction(() => !document.querySelector('.flip.is-charging, .flip.is-down'), null, { timeout: 8000 });
    await settle();
  }

  return {
    phone, motion, hangUp, edit, stored, settle, sleep, visible, until, snap, mid, dropped, hold, drain, close, nav, scrollSheet, openBrief, chip, enterGate, TURN,
    setPace, act, nextTurn, fightRoom, checkResults, autoToResults, revealLoot, errors, dotted, resized, out,
    get page() { return page; },
  };
}
