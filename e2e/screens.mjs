/**
 * Visual tour: screenshots every screen and the main sheets, at phone size, into e2e/out/screens/, and checks
 * what each one shows on the way. A scene (e2e/scenes/<name>.mjs) is one area on a phone of its own, seeded from
 * a fixture, so they run side by side and any of them runs alone. Fails on a scene's own check, a console error or
 * a middle dot on any screen.
 *
 *   npm run build && npm run screens              every scene
 *   npm run screens -- arena brief                only these
 *   npm run screens -- --jobs 1 arena             how many at once (default: a scene to a core, four at most)
 *   npm run screens -- --motion hub               with the motion on throughout
 *   npm run screens -- --list                     their names
 *
 * A scene is played with reduced motion, which is three times as quick and shows each screen as its animations leave
 * it, but for the parts that check something moving (`motion(true)`). The smoke test plays with all of it on.
 */
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { driver, launch, serve } from './lib.mjs';

const OUT = process.env.E2E_OUT ?? 'e2e/out/screens';
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
const jobs = Math.max(1, Number(opt('--jobs')) || Math.min(4, availableParallelism()));
const moving = args.includes('--motion') && !!args.splice(args.indexOf('--motion'), 1);
const names = readdirSync(new URL('./scenes/', import.meta.url)).filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4));
if (args.includes('--list')) { console.log(names.join('\n')); process.exit(0); }
const odd = args.filter((a) => !names.includes(a));
if (odd.length) { console.error(`No scene ${odd.join(', ')}. The scenes: ${names.join(', ')}.`); process.exit(2); }

const scenes = await Promise.all((args.length ? [...new Set(args)] : names).map(async (name) => ({ name, ...(await import(`./scenes/${name}.mjs`)) })));
scenes.sort((a, b) => (b.weight ?? 10) - (a.weight ?? 10));

// A whole tour starts from an empty folder, so a shot no scene takes any more does not linger.
if (!args.length) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const t0 = performance.now();
const secs = (from) => `${((performance.now() - from) / 1000).toFixed(1)}s`;
const server = await serve();
const browser = await launch();
const failed = [];

async function play({ name, run }) {
  const from = performance.now();
  const ctx = driver({ browser, url: server.url, out: OUT, still: !moving });
  try {
    await run(ctx);
    if (ctx.errors.length) throw new Error('CONSOLE ERRORS:\n' + ctx.errors.join('\n'));
    if (ctx.dotted.length) throw new Error(`A SCREEN JOINS FACTS WITH A MIDDLE DOT:\n${[...new Set(ctx.dotted)].join('\n')}`);
    if (ctx.resized.length) throw new Error(`A WINDOW CHANGED SIZE:\n${ctx.resized.join('\n')}`);
    console.log(`  ok    ${name.padEnd(12)} ${secs(from)}`);
  } catch (e) {
    failed.push(name);
    await ctx.snap(`failure-${name}`).catch(() => {});
    console.error(`  FAIL  ${name.padEnd(12)} ${secs(from)}\n${e?.stack ?? e}`);
    if (ctx.errors.length) console.error('console errors:\n' + ctx.errors.join('\n'));
  } finally {
    await ctx.hangUp().catch(() => {});
  }
}

const queue = [...scenes];
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => { for (let s = queue.shift(); s; s = queue.shift()) await play(s); }));
await browser.close();
server.close();

if (failed.length) { console.error(`screens failed: ${failed.join(', ')} (${secs(t0)}). Each one's last screen is in ${OUT}/failure-<scene>.png; run one alone with \`npm run screens -- ${failed[0]}\`.`); process.exitCode = 1; }
else console.log(`screens green: ${scenes.length} scene${scenes.length === 1 ? '' : 's'}, ${secs(t0)}, ${OUT}/`);
