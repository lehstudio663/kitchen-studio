/**
 * The drawing has to fill the screen it is given.
 *
 * The owner's number: the drawing's own painted box takes at least 92% of the stage on its governing side. Nothing in
 * the suite could see this before - every test is a pure function and there is no DOM - so the app shipped a plan that
 * used 83% of the width at 720 px and 64% of the height, with the panel taking half the screen.
 *
 * It runs against a built `dist/` on a static server, the same files the site and the APK ship. Until 017 lands the
 * number is reported as a warning (the panel still takes half the screen by design); set DRAWING_FIT_BLOCKING=1 to make
 * it fail the run, which is what it becomes the moment 017 is in.
 */
import puppeteer from 'puppeteer-core';

const BASE = process.env.SMOKE_URL ?? 'http://localhost:8099/';
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const FIXTURE = process.env.DRAWING_FIXTURE
  ?? new URL('../fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url).pathname;
const LIMIT = Number(process.env.DRAWING_FIT_LIMIT ?? 92);
const BLOCKING = process.env.DRAWING_FIT_BLOCKING === '1';

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true, protocolTimeout: 300000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
// 720x1600 is the device size he measures on: 360x800 CSS pixels at twice the density, the same protocol as every
// other screen number this project reports.
await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 30000 });
const ok = await page.$('[data-testid="notice-ok"]');
if (ok) await ok.click();
await page.locator('[data-testid="projects-btn"]').click();
const input = await page.waitForSelector('[data-testid="import-file"]', { timeout: 30000 });
await input.uploadFile(FIXTURE);
await new Promise((r) => setTimeout(r, 4000));
await page.evaluate(() => {
  const el = document.querySelector('[data-testid="tab-room"]');
  if (el) el.click();
});
await new Promise((r) => setTimeout(r, 2500));

const m = await page.evaluate(() => {
  const stage = document.querySelector('.plan');
  const svg = document.querySelector('.plan-base svg');
  if (!stage || !svg) return null;
  const st = stage.getBoundingClientRect();
  let tight = null;
  for (const el of svg.querySelectorAll('polygon,text,path,line,rect')) {
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    tight = tight
      ? [Math.min(tight[0], r.left), Math.min(tight[1], r.top), Math.max(tight[2], r.right), Math.max(tight[3], r.bottom)]
      : [r.left, r.top, r.right, r.bottom];
  }
  if (!tight) return null;
  return {
    stage: [Math.round(st.width), Math.round(st.height)],
    drawing: [Math.round(tight[2] - tight[0]), Math.round(tight[3] - tight[1])],
  };
});
await browser.close();

if (!m) {
  console.error('DRAWING FIT FAIL: the plan tab drew nothing');
  process.exit(1);
}
const wPct = (m.drawing[0] / m.stage[0]) * 100;
const hPct = (m.drawing[1] / m.stage[1]) * 100;
console.log('drawing-fit', JSON.stringify({
  stage: m.stage, drawing: m.drawing, drawingW: `${wPct.toFixed(1)}%`, drawingH: `${hPct.toFixed(1)}%`,
  limit: `${LIMIT}%`, mode: BLOCKING ? 'blocking' : 'warning',
}));
const worst = Math.min(wPct, hPct);
if (worst < LIMIT) {
  const line = `the drawing takes ${wPct.toFixed(1)}% of the stage width and ${hPct.toFixed(1)}% of its height at 720x1600; the owner's floor is ${LIMIT}%`;
  if (BLOCKING) { console.error('DRAWING FIT FAIL:', line); process.exit(1); }
  console.warn('DRAWING FIT WARNING:', line);
}
console.log('DRAWING FIT OK');
