/**
 * The coloured view has no guard, and it is the mode the owner works in.
 *
 * Twice on 1 Jan a comparison said "0 pixels differ" and was wrong: `toDataURL` on a canvas that does not preserve its
 * drawing buffer returns a blank image, so the references were one colour and two blank images match perfectly. The
 * merge that shipped on that reading changed ~10000 pixels at five camera angles, measured properly.
 *
 * So this harness refuses to be blind. Before it compares anything it proves, and fails loudly if it cannot:
 *   1. the picture has more than one colour in it (a blank canvas is not a picture);
 *   2. two different camera angles give two different pictures (a camera that did not move is not a second angle).
 *
 * The camera is moved with a real mouse drag on the canvas: `__three.setOrbit` writes state the view does not read
 * back, so a "pinned" orbit proved nothing. Screenshots are taken of the canvas element, which is what is on screen.
 *
 *   SMOKE_URL=http://localhost:8234/ node test/browser/flat-baseline.mjs      compare
 *   SMOKE_URL=... UPDATE=1 node test/browser/flat-baseline.mjs                write references
 */
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REF_DIR = process.env.REF_DIR ?? join(HERE, 'flat-baseline');
const UPDATE = process.env.UPDATE === '1';
const BASE = process.env.SMOKE_URL ?? 'http://localhost:8234/';
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const FIXTURE = process.env.DRAWING_FIXTURE ?? join(HERE, '..', 'fixtures', 'user-kitchen-4100x3600.kcad.json');
/** How far one drag turns the room, and how many drags: five views, which is what the merge was measured against. */
const DRAG_PX = 100;
const VIEWS = 5;

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true, protocolTimeout: 300000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
await page.setViewport({ width: 800, height: 600, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 60000 });
await sleep(700);
const ok = await page.$('[data-testid="notice-ok"]');
if (ok) await ok.click();
await page.locator('[data-testid="projects-btn"]').click();
const input = await page.waitForSelector('[data-testid="import-file"]', { timeout: 20000 });
await input.uploadFile(FIXTURE);
await sleep(2500);
await page.click('[data-testid="tab-3d"]');
await page.waitForSelector('.stage canvas', { timeout: 30000 });
await sleep(5000);
await page.evaluate(() => document.querySelector('[data-testid="viewmode-flat"]')?.click());
await sleep(2500);

/** Two PNGs compared in the page, which has a decoder: differing pixels and the largest channel delta. */
const compare = (a, b) => page.evaluate(async ([pa, pb]) => {
  const load = (b64) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'data:image/png;base64,' + b64; });
  const [ia, ib] = await Promise.all([load(pa), load(pb)]);
  if (ia.width !== ib.width || ia.height !== ib.height) return { size: `${ia.width}x${ia.height} vs ${ib.width}x${ib.height}`, differ: -1, maxDelta: -1, colours: -1 };
  const c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data;
  g.clearRect(0, 0, c.width, c.height); g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
  const seen = new Set(); let differ = 0; let maxDelta = 0;
  for (let i = 0; i < da.length; i += 4) {
    seen.add(`${da[i]},${da[i + 1]},${da[i + 2]}`);
    const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
    if (d) { differ += 1; if (d > maxDelta) maxDelta = d; }
  }
  return { size: `${ia.width}x${ia.height}`, differ, maxDelta, colours: seen.size, total: da.length / 4 };
}, [a.toString('base64'), b.toString('base64')]);

const canvas = await page.$('.stage canvas');
if (!canvas) throw new Error('no canvas: the 3D tab did not open');
const box = await canvas.boundingBox();
const shots = [];
for (let v = 0; v < VIEWS; v += 1) {
  if (v > 0) {
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.down();
    for (let i = 1; i <= 10; i += 1) {
      await page.mouse.move(box.x + box.width * 0.5 + i * (DRAG_PX / 10), box.y + box.height * 0.5 + i * 1.5);
      await sleep(25);
    }
    await page.mouse.up();
    await sleep(1200);
  }
  shots.push(await canvas.screenshot({ type: 'png' }));
}

// The harness proves it can see before it is trusted with a comparison.
const first = await compare(shots[0], shots[0]);
if (first.colours < 2) {
  await browser.close();
  throw new Error(`the picture has ${first.colours} colour(s): a blank canvas compared with itself always matches`);
}
const moved = await compare(shots[0], shots[shots.length - 1]);
if (moved.differ === 0) {
  await browser.close();
  throw new Error('two different camera angles gave the same picture: the camera did not move, so this is one view, not two');
}
console.log(`harness: ${first.colours} colours in the picture, ${moved.differ} pixels between the first and last view`);

if (!existsSync(REF_DIR)) mkdirSync(REF_DIR, { recursive: true });
let failed = 0;
for (let v = 0; v < VIEWS; v += 1) {
  const refPath = join(REF_DIR, `view-${v}.png`);
  if (UPDATE || !existsSync(refPath)) {
    writeFileSync(refPath, shots[v]);
    console.log(`view ${v}: reference written (${shots[v].length} bytes)`);
    continue;
  }
  const r = await compare(readFileSync(refPath), shots[v]);
  const bad = r.differ !== 0;
  if (bad) failed += 1;
  console.log(`view ${v}: ${bad ? 'DIFFERS' : 'same'} - ${r.differ} of ${r.total} pixels, max channel delta ${r.maxDelta}`);
}
await browser.close();
if (failed) {
  console.error(`flat baseline: ${failed} of ${VIEWS} views differ. If that was intended, regenerate with UPDATE=1 and say why in the commit.`);
  process.exit(1);
}
console.log(`flat baseline: ${VIEWS} views match the references in ${REF_DIR}`);
