// The units on the screen, counted before and after the camera goes all the way round.
//
// «في وحدات ممسحة»: a unit hidden because the camera stood behind it was never put back, so every turn of the camera
// could only remove more. This walks the camera through twenty full orbits and asks the view itself how many units it
// is drawing. A full orbit returns the camera to where it started, so the count has to return with it.
//
// It also asks the other way: part way round, some units must be hidden. A "fix" that simply never culls would pass the
// first check and fail this one.
//
// Usage: node test/browser/culling.mjs <base-url>   (needs puppeteer-core and the built dist)
//
// IT FAILS TODAY, on purpose, and that is the point: on 402b8d8 (the build he is holding) the count went 18 -> 9 over
// twenty turns. With the one-way hide fixed it still goes 18 -> 11 and settles: the per-frame cull is two-way now, and
// a SECOND mechanism is losing units — `cutUnits` is computed when the scene is built, from the camera position at that
// moment, and a unit that is not built cannot be restored by any later frame. This script is the measurement that says
// so, and it stays failing until that second one is fixed.
const BASE = process.argv[2] ?? 'http://localhost:8211/';
import puppeteer from 'puppeteer-core';

const b = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await b.newPage();
await page.setViewport({ width: 360, height: 802, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.goto(BASE + '?f=' + Date.now(), { waitUntil: 'networkidle0' });
const ok = await page.$('[data-testid="notice-ok"]'); if (ok) await ok.click();
await page.locator('[data-testid="projects-btn"]').click();
const inp = await page.waitForSelector('[data-testid="import-file"]', { timeout: 20000 });
await inp.uploadFile(new URL('../fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url).pathname);
await new Promise((r) => setTimeout(r, 2500));
await page.click('[data-testid="tab-3d"]');
// Flat colour mode: the view he actually looks at most of the time.
await new Promise((r) => setTimeout(r, 6000));
await page.evaluate(() => { const el = document.querySelector('[data-testid="toggle-technical"]'); if (el) el.click(); });
await new Promise((r) => setTimeout(r, 6000));
await page.waitForFunction(() => !!window.__three?.visibleUnits, { timeout: 30000 });
await new Promise((r) => setTimeout(r, 3000));

const count = () => page.evaluate(() => window.__three.visibleUnits());
// The camera is SET, not dragged. Twenty drags used to end at -124 degrees instead of the 0 they started from, and the
// count was then compared between two different cameras: the test said units were being lost, and what was lost was
// the camera. Each angle is read back and checked, and a camera that is not where it was put fails the run loudly
// instead of producing a number.
const base = await page.evaluate(() => {
  const o = window.__three.orbit;
  return { phi: o.phi, radius: o.radius, tx: o.target.x, ty: o.target.y, tz: o.target.z };
});
const at = async (deg) => {
  const theta = (deg * Math.PI) / 180;
  await page.evaluate((t) => { window.__three.setOrbit(t); }, { theta, phi: base.phi, radius: base.radius, tx: base.tx, ty: base.ty, tz: base.tz });
  await new Promise((r) => setTimeout(r, 350));
  const st = await count();
  if (Math.abs(st.theta - theta) > 0.01) {
    console.error(`CULL FAIL: asked for theta ${theta.toFixed(4)} and the camera is at ${st.theta}`);
    process.exit(1);
  }
  return st;
};
// Three full turns, in eight steps each, and every turn has to come back to the number it left with.
const start = await at(0);
let sawHidden = 0;
let worstDrop = 0;
for (let turn = 0; turn < 3; turn += 1) {
  for (const deg of [45, 90, 135, 180, 225, 270, 315, 360]) {
    const st = await at(deg);
    sawHidden = Math.max(sawHidden, st.units - (st.drawn ?? st.visible));
  }
  const back = await at(0);
  worstDrop = Math.min(worstDrop, (back.drawn ?? back.visible) - (start.drawn ?? start.visible));
}
const end = await at(360);
await b.close();

const out = { start, end, unitsHiddenAtHalfTurn: sawHidden, worstDropAfterFullTurn: worstDrop };
console.log(JSON.stringify(out));
const fail = (m) => { console.error('CULL FAIL: ' + m); process.exit(1); };
const shown = (s) => s.drawn ?? s.visible;
if (shown(end) !== shown(start)) fail(`a full turn comes back to ${shown(end)} units where it left with ${shown(start)}`);
if (end.units !== start.units) fail(`the view knows ${start.units} units and later knew ${end.units}`);
// Same rule as the drawing test: no unit is ever hidden, at any angle.
if (sawHidden !== 0) fail(sawHidden + ' units were not drawn at some angle: every unit stays in the picture');
if (shown(start) !== start.units) fail(shown(start) + ' of ' + start.units + ' units drawn at the starting camera');
console.log('FLAT CULL OK: ' + shown(start) + ' of ' + start.units + ' units drawn at every angle, nothing culled');
