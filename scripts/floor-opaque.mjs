/**
 * The floor must not let the background through.
 *
 * A see-through floor is not a cosmetic defect: the same surface is what a PDF or a render is printed on, so a
 * floor that blends with the background prints as a hole. Counting red pixels only catches a floor that is fully
 * transparent; a surface at 0.9 opacity blends the background in and passes a red count while still being wrong.
 *
 * So this samples the SAME points twice, once on the normal background and once on a painted one, and requires the
 * numbers to match exactly. A surface that is opaque returns the same pixel whatever is behind it.
 *
 *   node scripts/floor-opaque.mjs [--url http://localhost:8000] [--file /workspace/tools-shots/grey-matt.kcad.json]
 */
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const base = arg('url', 'http://localhost:8000');
const design = arg('file', '/workspace/tools-shots/grey-matt.kcad.json');
if (!existsSync(design)) { console.error(`design not found: ${design}`); process.exit(2); }

/** Point 0 is background (the flag must move it); 1-4 land on the floor in the default view, in canvas pixels. */
const POINTS = [[5, 5], [360, 800], [300, 780], [430, 820], [200, 700]];

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

async function sample(query) {
  const page = await browser.newPage();
  await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page.on('dialog', async (d) => { await d.accept(); });
  await page.goto(`${base}/?d=${Date.now()}${query}`, { waitUntil: 'networkidle0' });
  await page.evaluate(async () => {
    const rs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(rs.map((r) => r.unregister()));
  });
  await page.reload({ waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 900));
  const ok = await page.$('[data-testid="notice-ok"]'); if (ok) await ok.click();
  await page.locator('[data-testid="projects-btn"]').click();
  const input = await page.waitForSelector('[data-testid="import-file"]', { timeout: 10000 });
  await input.uploadFile(design);
  await new Promise((r) => setTimeout(r, 3500));
  const back = await page.$('[data-testid="sheet-close"]'); if (back) await back.click();
  await new Promise((r) => setTimeout(r, 900));
  const tab = await page.$('[data-testid="tab-3d"]'); if (tab) { await tab.click(); await new Promise((r) => setTimeout(r, 2500)); }
  const px = await page.evaluate((pts) => {
    const c = document.querySelector('canvas');
    if (!c) return null;
    const cv = document.createElement('canvas');
    cv.width = c.width; cv.height = c.height;
    const g = cv.getContext('2d');
    g.drawImage(c, 0, 0);
    return pts.map(([x, y]) => Array.from(g.getImageData(x, y, 1, 1).data).slice(0, 3));
  }, POINTS);
  await page.close();
  return px;
}

const plain = await sample('');
const painted = await sample('&bg=ff0000');
await browser.close();
if (!plain || !painted) { console.error('FAIL: no canvas'); process.exit(1); }

// The check proves nothing unless the painted background actually reaches the frame: if the flag does not change a
// single background pixel, the two runs are the same picture and every comparison below passes for free.
const BG_POINT = 0;
if (plain[BG_POINT].join(',') === painted[BG_POINT].join(',')) {
  console.error(`FAIL: ?bg=ff0000 did not change the background (${plain[BG_POINT].join(',')} in both) — the check cannot fail, so it proves nothing`);
  process.exit(1);
}

let bad = 0;
for (let i = 1; i < POINTS.length; i++) {
  const a = plain[i].join(','), b = painted[i].join(',');
  if (a !== b) { bad++; console.error(`FAIL ${POINTS[i].join('x')}: plain ${a} != painted ${b} — the background shows through`); }
}
if (bad) { console.error(`FAIL: ${bad} of ${POINTS.length - 1} floor points changed with the background`); process.exit(1); }
console.log(`OK: ${POINTS.length - 1} floor points identical on both backgrounds (${plain[1].join(',')}), and ?bg moved the background ${plain[0].join(',')} -> ${painted[0].join(',')}`);
