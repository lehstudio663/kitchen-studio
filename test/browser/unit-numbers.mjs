/**
 * The unit numbers on the 3D: every cabinet carries the number the plan and the sheet print, and a number is drawn
 * only when the cabinet it names is what the eye can see at that spot.
 *
 * Two things are guarded here, both measured rather than looked at:
 *
 *   1. `chipsOnWall` - a chip whose centre sits on a flat area of the frame is a number on something that is not the
 *      cabinet it names. Measured before the visibility test existed: 44 chips drawn at the corner view and 7 of them
 *      on the bare near wall. A flat area is any colour covering 5% or more of the picture - the cream background and
 *      the plaster both qualify. This does not depend on the raycast it is guarding.
 *      Known limit: a pale cabinet side and plaster can be the same colour to within a few levels at this size, so the
 *      check can flag a chip on a pale panel. Measured: with the plaster's own colour added, low-e flagged 8 chips that
 *      were on cabinet faces (170,168,165). The fix is a plaster sample taken at the wall's top, above the cabinets,
 *      which is the next step; `wallPts` in `__three.unitChips()` is already there for it.
 *   2. `closest` - the nearest two drawn chips, in pixels, against the chip's own diameter. Two numbers on top of each
 *      other are one number.
 *
 * The count of drawn chips comes from `__three.unitChips()`, which reads the sprites' own `visible` flags. Colour is
 * used for the first check only; it never decides what is drawn.
 *
 *   SMOKE_URL=http://localhost:8234/ node test/browser/unit-numbers.mjs
 */
import puppeteer from '../../node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';

const BASE = process.env.SMOKE_URL ?? 'http://localhost:8234/';
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const FIXTURE = process.env.DRAWING_FIXTURE ?? new URL('../fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url).pathname;
const RADIUS = 8.677436497162631;
const TARGET = [2.05, 1.26, 1.8];
const VIEWS = [
  { name: 'corner-ne', theta: 0.785, phi: 1.1 },
  { name: 'corner-sw', theta: 3.927, phi: 1.1 },
  { name: 'opening', theta: 1.5888367759535282, phi: 0.9599310885968813 },
  { name: 'high-n', theta: 1.588, phi: 0.55 },
  { name: 'low-e', theta: 0.0, phi: 1.35 },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, protocolTimeout: 300000, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 800, height: 600, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.goto(`${BASE}?t=${Date.now()}`, { waitUntil: 'networkidle0', timeout: 60000 });
await sleep(700);
const notice = await page.$('[data-testid="notice-ok"]');
if (notice) await notice.click();
await page.locator('[data-testid="projects-btn"]').click();
const input = await page.waitForSelector('[data-testid="import-file"]', { timeout: 20000 });
await input.uploadFile(FIXTURE);
await sleep(2500);
await page.click('[data-testid="tab-3d"]');
await page.waitForSelector('.stage canvas', { timeout: 30000 });
await sleep(5000);
await page.evaluate(() => document.querySelector('[data-testid="viewmode-flat"]')?.click());
await sleep(2200);
const canvas = await page.$('.stage canvas');
const toggle = await page.$('[data-testid="three-numbers"]');
if (!toggle) { await browser.close(); throw new Error('no [data-testid="three-numbers"]: this build has no unit-number switch'); }

/**
 * The independent check: a chip is on a cabinet only if the cabinet changes the picture under it. Two frames are taken
 * with the numbers off - one with every unit mesh drawn, one with every unit mesh hidden - and a chip whose pixel is the
 * same in both is a number on something that is not a cabinet: a wall, the floor, the ceiling.
 *
 * This replaces a colour test. Colour could not tell plaster (173,172,170) from a pale cabinet front (170,168,165), three
 * levels apart, and it reported both false passes and false failures before that.
 */
const onShell = (withUnits, withoutUnits, pts) => page.evaluate(async ([a, b, list]) => {
  const load = (s) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `data:image/png;base64,${s}`; });
  const [ia, ib] = await Promise.all([load(a), load(b)]);
  const c = document.createElement('canvas');
  c.width = ia.width; c.height = ia.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data;
  g.clearRect(0, 0, c.width, c.height); g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
  const bad = [];
  for (const p of list) {
    const x = Math.round(p.x); const y = Math.round(p.y);
    if (x < 0 || y < 0 || x >= c.width || y >= c.height) continue;
    const i = (y * c.width + x) * 4;
    const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
    if (d <= 2) bad.push(p.n);
  }
  return { bad };
}, [withUnits.toString('base64'), withoutUnits.toString('base64'), pts]);

let failed = 0;
for (const view of VIEWS) {
  await page.evaluate(([t, p, r, tx, ty, tz]) => window.__three.pinOrbit(t, p, r, tx, ty, tz), [view.theta, view.phi, RADIUS, ...TARGET]);
  await sleep(600);
  await toggle.click();
  await sleep(900);
  const got = await page.evaluate(() => window.__three.unitChips());
  const shown = await canvas.screenshot({ type: 'png' });
  await toggle.click();
  await sleep(700);
  const withUnits = await canvas.screenshot({ type: 'png' });
  await page.evaluate(() => window.__three.hideUnits(true));
  await sleep(500);
  const withoutUnits = await canvas.screenshot({ type: 'png' });
  await page.evaluate(() => window.__three.hideUnits(false));
  await sleep(500);
  const check = await onShell(withUnits, withoutUnits, got.pts ?? []);
  void shown;
  // A gap, not a distance: two numbers whose edges are four pixels apart read as two numbers; touching edges read as
  // one cluster (measured: closest pair 26 px against a 26 px chip, gap 0, at the corner view).
  const crowd = got.minGapPx != null && got.minGapPx < 4;
  const bad = check.bad.length > 0 || crowd;
  if (bad) failed += 1;
  console.log(`${view.name}: ${bad ? 'FAIL' : 'ok'} - ${got.visible} of ${got.total} chips drawn, chip ${got.chipPx} px, `
    + `minGapPx ${got.minGapPx ?? 'n/a'} (closest ${got.closest ? `${got.closest.px} px, ${got.closest.pair}` : 'n/a'}), `
    + `chipsOnWall ${check.bad.length}${check.bad.length ? ` [${check.bad.join(', ')}]` : ''}`);
}
await browser.close();
if (failed) {
  console.error(`unit numbers: ${failed} of ${VIEWS.length} views failed. A chip on a pixel the units do not change is a number on a cabinet that is not in the picture; a minGapPx under 4 is two numbers that read as one.`);
  process.exit(1);
}
console.log(`unit numbers: ${VIEWS.length} views clean - every chip on a cabinet, and at least 4 px of clear space between any two`);
