/**
 * A pixel guard for the 3D view.
 *
 * three-baseline.mjs counts draw calls at the GL boundary; it prints numbers and always exits 0, so it cannot fail a
 * build. This one takes a picture of the 3D canvas and compares it with a committed reference. Any change that moves
 * the view — a merged mesh that lands in the wrong place, a camera that drifts, a material that goes flat — shows up
 * as pixels that no longer match.
 *
 * The comparison is done inside Chrome (no image library): both PNGs are decoded on a canvas and the channel deltas
 * are counted there.
 *
 * Usage:
 *   SMOKE_URL=http://localhost:8099/ node test/browser/three-pixels.mjs            # compare, exit 1 on mismatch
 *   SMOKE_URL=http://localhost:8099/ node test/browser/three-pixels.mjs --write    # write the reference, exit 0
 *
 * Tolerances (env):
 *   PIXEL_MAX_DIFF   number of differing pixels allowed (default 0)
 *   PIXEL_MAX_DELTA  per-channel delta that still counts as "the same pixel" (default 2, for GPU rounding)
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import puppeteer from 'puppeteer-core';

const BASE = process.env.SMOKE_URL ?? 'http://localhost:8099/';
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const FIXTURE = process.env.DRAWING_FIXTURE ?? new URL('../fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url).pathname;
const BASELINE = process.env.PIXEL_BASELINE ?? new URL('./baseline/three.png', import.meta.url).pathname;
const MAX_DIFF = Number(process.env.PIXEL_MAX_DIFF ?? 0);
const MAX_DELTA = Number(process.env.PIXEL_MAX_DELTA ?? 2);
const WRITE = process.argv.includes('--write');

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  protocolTimeout: 300000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  defaultViewport: { width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
});
const page = await browser.newPage();
const fail = async (msg) => { console.error('THREE-PIXELS FAIL:', msg); await browser.close(); process.exit(1); };

await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 60000 });
await page.evaluate(() => { const o = document.querySelector('[data-testid="notice-ok"]'); if (o) o.click(); });
await page.locator('[data-testid="projects-btn"]').click();
const input = await page.waitForSelector('[data-testid="import-file"]', { timeout: 30000 });
await input.uploadFile(FIXTURE);
await new Promise((r) => setTimeout(r, 4000));
await page.evaluate(() => { const e = document.querySelector('[data-testid="tab-3d"]'); if (e) e.click(); });
await new Promise((r) => setTimeout(r, 5000));

const canvas = await page.$('canvas');
if (!canvas) await fail('no canvas on the 3D tab');

// The scene must be still: two frames half a second apart have to be identical, or the reference means nothing.
let shot = await canvas.screenshot({ encoding: 'base64' });
for (let i = 0; i < 10; i++) {
  await new Promise((r) => setTimeout(r, 500));
  const next = await canvas.screenshot({ encoding: 'base64' });
  if (next === shot) break;
  shot = next;
  if (i === 9) await fail('the canvas never stopped changing; a still frame is required');
}

if (WRITE) {
  mkdirSync(dirname(BASELINE), { recursive: true });
  writeFileSync(BASELINE, Buffer.from(shot, 'base64'));
  console.log('THREE-PIXELS: reference written to', BASELINE, Buffer.from(shot, 'base64').length, 'bytes');
  await browser.close();
  process.exit(0);
}

if (!existsSync(BASELINE)) await fail(`no reference at ${BASELINE} (run with --write once)`);
const ref = readFileSync(BASELINE).toString('base64');

const stats = await page.evaluate(async (a, b, maxDelta) => {
  const load = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = 'data:image/png;base64,' + src; });
  const [ia, ib] = await Promise.all([load(a), load(b)]);
  if (ia.width !== ib.width || ia.height !== ib.height) return { sizeA: [ia.width, ia.height], sizeB: [ib.width, ib.height] };
  const px = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
  const da = px(ia), db = px(ib);
  let diff = 0, maxd = 0, sum = 0;
  for (let i = 0; i < da.length; i += 4) {
    const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
    if (d > maxDelta) diff += 1;
    if (d > maxd) maxd = d;
    sum += d;
  }
  return { sizeA: [ia.width, ia.height], sizeB: [ib.width, ib.height], pixels: da.length / 4, diff, maxDeltaSeen: maxd, meanDelta: Math.round((sum / (da.length / 4)) * 100) / 100 };
}, ref, shot, MAX_DELTA);

if (stats.pixels === undefined) await fail(`reference is ${stats.sizeA.join('x')} and the picture is ${stats.sizeB.join('x')}`);
const ok = stats.diff <= MAX_DIFF;
console.log(JSON.stringify({ baseline: BASELINE, ...stats, allowed: MAX_DIFF, allowedDelta: MAX_DELTA, ok }, null, 1));
await browser.close();
if (!ok) { console.error(`THREE-PIXELS FAIL: ${stats.diff} pixels differ (allowed ${MAX_DIFF}, per-channel delta > ${MAX_DELTA})`); process.exit(1); }
