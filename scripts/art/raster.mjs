/** Rasterises SVG bodies to white-on-clear PNGs in Chromium, for relief.py: node raster.mjs <in.json> <outdir> <size>. */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [, , from, out, size = '384'] = process.argv;
const list = Object.entries(JSON.parse(readFileSync(from, 'utf8')));
const browser = await chromium.launch();
const page = await browser.newPage();
const N = 40;
for (let i = 0; i < list.length; i += N) {
  const got = await page.evaluate(async ([items, n]) => Promise.all(items.map(async ([name, { body, box }]) => {
    const img = new Image();
    img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${n}" height="${n}" color="#fff" fill="#fff">${body}</svg>`);
    await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = n;
    c.getContext('2d').drawImage(img, 0, 0, n, n);
    return [name, c.toDataURL('image/png').split(',')[1]];
  })), [list.slice(i, i + N), Number(size)]);
  for (const [name, b64] of got) writeFileSync(`${out}/${name}.png`, Buffer.from(b64, 'base64'));
}
await browser.close();
