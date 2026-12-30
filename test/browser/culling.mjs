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
await page.waitForFunction(() => !!window.__three?.visibleUnits, { timeout: 30000 });
await new Promise((r) => setTimeout(r, 3000));

const count = () => page.evaluate(() => window.__three.visibleUnits());
const box = await page.evaluate(() => {
  const c = document.querySelector('.stage canvas');
  const r = c.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
// One full turn is 2*PI / 0.008 = 786 px of drag.
const drag = async (dx) => {
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  const steps = 24;
  for (let i = 1; i <= steps; i += 1) await page.mouse.move(box.x + (dx * i) / steps, box.y);
  await page.mouse.up();
  await new Promise((r) => setTimeout(r, 120));
};

const start = await count();
let worstHidden = 0;
let sawHidden = 0;
for (let turn = 0; turn < 20; turn += 1) {
  // Half a turn, look at what is hidden, then the other half back to the start.
  await drag(393);
  const mid = await count();
  sawHidden = Math.max(sawHidden, mid.units - mid.visible);
  await drag(393);
  const back = await count();
  if (turn < 4 || turn > 17) console.log('turn', turn, JSON.stringify({ mid, back }));
  if (back.visible < start.visible) worstHidden = Math.min(worstHidden, back.visible - start.visible);
}
const end = await count();
await b.close();

const out = { start, end, unitsHiddenAtHalfTurn: sawHidden, worstDropAfterFullTurn: worstHidden };
console.log(JSON.stringify(out));
const fail = (m) => { console.error('CULL FAIL: ' + m); process.exit(1); };
if (end.visible !== start.visible) fail(`the camera went round twenty times and the view draws ${end.visible} units where it started drawing ${start.visible}`);
if (end.units !== start.units) fail(`the view knows ${start.units} units and later knew ${end.units}`);
if (sawHidden === 0) fail('nothing is ever culled: the count never dropped, so this test cannot see the bug it is for');
console.log('CULL OK: ' + start.visible + ' of ' + start.units + ' units before and after twenty turns, ' + sawHidden + ' culled at half turn');
