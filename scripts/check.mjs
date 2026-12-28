/**
 * Runs a set of steps side by side, prints each one's output whole as it ends, and exits with 1 if any failed.
 *
 *   npm run check    typecheck, unit tests and the build
 *   npm run e2e      (after a build) the smoke test and the visual tour
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

const bin = (name) => `node_modules/${name}`;
const SETS = {
  check: {
    typecheck: [bin('typescript/bin/tsc'), '--noEmit', '--pretty'],
    tests: [bin('vitest/vitest.mjs'), 'run'],
    build: [bin('vite/bin/vite.js'), 'build', '--logLevel', 'warn'],
  },
  // The smoke test plays in real time, so the tour leaves it a core.
  e2e: {
    smoke: ['e2e/smoke.mjs'],
    screens: ['e2e/screens.mjs', '--jobs', String(Math.max(1, Math.min(4, availableParallelism() - 1)))],
  },
};

const which = process.argv[2] ?? 'check';
const steps = SETS[which];
if (!steps) { console.error(`No set called ${which}: ${Object.keys(SETS).join(', ')}.`); process.exit(2); }

const t0 = performance.now();
const secs = () => `${((performance.now() - t0) / 1000).toFixed(1)}s`;
const children = new Set();
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { for (const c of children) c.kill(sig); process.exit(130); });

const run = ([name, args]) => new Promise((done) => {
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...(process.stdout.isTTY ? { FORCE_COLOR: '1' } : {}) } });
  children.add(child);
  const out = [];
  child.stdout.on('data', (d) => out.push(d));
  child.stderr.on('data', (d) => out.push(d));
  const end = (code) => {
    children.delete(child);
    console.log(`\n=== ${name}: ${code === 0 ? 'ok' : 'FAILED'}, ${secs()} ===`);
    const text = Buffer.concat(out).toString().trim();
    if (text) console.log(text);
    done([name, code]);
  };
  child.on('error', (e) => { out.push(Buffer.from(String(e))); end(1); });
  child.on('close', (code) => end(code ?? 1));
});

console.log(`${which}: ${Object.keys(steps).join(', ')}`);
const failed = (await Promise.all(Object.entries(steps).map(run))).filter(([, code]) => code !== 0).map(([name]) => name);
console.log(failed.length ? `\n${which} FAILED: ${failed.join(', ')} (${secs()})` : `\n${which} green, ${secs()}`);
process.exitCode = failed.length ? 1 : 0;
