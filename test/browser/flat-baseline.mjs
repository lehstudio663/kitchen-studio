/**
 * The coloured view had no guard, and it is the mode the owner works in.
 *
 * Twice on 1 Jan a comparison said "0 pixels differ" and was wrong: `toDataURL` on a canvas that does not preserve its
 * drawing buffer returns a blank image, so the references were one colour and two blank images match perfectly. The
 * merge that shipped on that reading changed ~10000 pixels at five camera angles, measured properly.
 *
 * The first version of this harness moved the camera with a real mouse drag. It is not deterministic: two runs on the
 * same build gave 549/87/173/101/171 and 570/123/104/139/266 differing pixels against the same reference, because the
 * drag leaves the camera a little different every time. A guard that fails on itself is worse than no guard, so the
 * views now come from the app's own preset buttons, which put the camera in a named state, and every view is held
 * until two frames in a row are identical.
 *
 * Before it compares anything it proves, and fails loudly if it cannot:
 *   1. the picture has more than one colour in it (a blank canvas is not a picture);
 *   2. two different camera presets give two different pictures;
 *   3. the same preset captured twice gives the same picture (the guard is deterministic).
 *
 *   SMOKE_URL=http://localhost:8099/ node test/browser/flat-baseline.mjs      compare
 *   SMOKE_URL=... UPDATE=1 node test/browser/flat-baseline.mjs                write references
 */
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REF_DIR = process.env.REF_DIR ?? join(HERE, 'flat-baseline');
const UPDATE = process.env.UPDATE === '1';
const BASE = process.env.SMOKE_URL ?? 'http://localhost:8099/';
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const FIXTURE = process.env.DRAWING_FIXTURE ?? join(HERE, '..', 'fixtures', 'user-kitchen-4100x3600.kcad.json');
/** Named camera states from the app itself: the default view first, then the four preset buttons. */
const VIEWS = [null, 'view-corner', 'view-eye', 'view-top', 'view-full'];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  protocolTimeout: 300000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
await page.setViewport({ width: 800, height: 600, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const die = async (msg) => { await browser.close(); throw new Error(msg); };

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
if (!canvas) await die('no canvas: the 3D tab did not open');

/** Hold until two frames in a row are identical, so a camera tween cannot be photographed halfway. */
const settle = async () => {
  let prev = await canvas.screenshot({ type: 'png' });
  for (let i = 0; i < 15; i += 1) {
    await sleep(600);
    const next = await canvas.screenshot({ type: 'png' });
    if (Buffer.compare(prev, next) === 0) return next;
    prev = next;
  }
  await die('the view never stopped changing: two frames in a row were never identical');
};

const shots = [];
for (let v = 0; v < VIEWS.length; v += 1) {
  const preset = VIEWS[v];
  if (preset) {
    const has = await page.evaluate((id) => {
      const e = document.querySelector(`[data-testid="${id}"]`);
      if (!e) return false;
      e.click();
      return true;
    }, preset);
    if (!has) await die(`the preset ${preset} is not on the page: the view has no named state to photograph`);
    // The camera tweens to the preset; 1.5 s is where six captures 1.5 s apart came back identical on 8f73d86.
    await sleep(1500);
  }
  shots.push(await settle());
  // The same preset, captured twice, has to give the same picture - checked on view 0 while it is still the current
  // view. (An earlier version re-captured after the loop, when the camera was already on the last preset, and read a
  // real difference between two different views as a determinism failure.)
  if (v === 0) {
    const again = await compare(shots[0], await settle());
    if (again.differ !== 0) await die(`the same preset gave two different pictures (${again.differ} pixels): the guard is not deterministic`);
  }
}

// The harness proves it can see before it is trusted with a comparison.
const first = await compare(shots[0], shots[0]);
if (first.colours < 2) await die(`the picture has ${first.colours} colour(s): a blank canvas compared with itself always matches`);
const moved = await compare(shots[0], shots[shots.length - 1]);
if (moved.differ === 0) await die('two different camera presets gave the same picture: this is one view, not two');
console.log(`harness: ${first.colours} colours, ${moved.differ} pixels between the first and last preset, repeat capture identical`);

if (!existsSync(REF_DIR)) mkdirSync(REF_DIR, { recursive: true });
let failed = 0;
for (let v = 0; v < VIEWS.length; v += 1) {
  const refPath = join(REF_DIR, `view-${v}.png`);
  if (UPDATE || !existsSync(refPath)) {
    writeFileSync(refPath, shots[v]);
    console.log(`view ${v} (${VIEWS[v] ?? 'default'}): reference written (${shots[v].length} bytes)`);
    continue;
  }
  const r = await compare(readFileSync(refPath), shots[v]);
  const bad = r.differ !== 0;
  if (bad) failed += 1;
  console.log(`view ${v} (${VIEWS[v] ?? 'default'}): ${bad ? 'DIFFERS' : 'same'} - ${r.differ} of ${r.total} pixels, max channel delta ${r.maxDelta}`);
}
await browser.close();
if (failed) {
  console.error(`flat baseline: ${failed} of ${VIEWS.length} views differ. If that was intended, regenerate with UPDATE=1 and say why in the commit.`);
  process.exit(1);
}
console.log(`flat baseline: ${VIEWS.length} views match the references in ${REF_DIR}`);
