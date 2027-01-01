/**
 * The wall drawing, driven the way the owner drives it: a finger on the plan, a keypad for the number, arrows for the
 * direction. Two runs, one build each, so the "before" is the app he complained about and the "after" is the one that
 * answers him:
 *
 *   WALL_MODE=old  the app as it was: tap, tap, tap, and a wall that comes out slanted
 *   WALL_MODE=new  the keypad: point, 3 m, down, 2.4 m, left, 3 m, close
 *
 * The numbers it prints are read off the screen it just drew: the corners of the outline in the overlay (model
 * millimetres), the angle at each corner, and the wall lengths on the band. Nothing here is computed from the code under
 * test except the comparison.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const BASE = process.env.WALL_URL ?? 'http://localhost:8123/';
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const MODE = process.env.WALL_MODE ?? 'new';
const OUT = process.env.WALL_OUT ?? '/tmp/wall-shots';
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  defaultViewport: { width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name) => { await page.screenshot({ path: `${OUT}/${name}.png` }); return `${OUT}/${name}.png`; };

await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 60000 });
await wait(900);
const ok = await page.$('[data-testid="notice-ok"]');
if (ok) await ok.click();
await wait(300);

// The phone keeps the panel behind a sheet: open it, start drawing, and the app puts the sheet away itself.
const toggle = await page.$('[data-testid="panel-toggle"]');
if (toggle) { await toggle.tap(); await wait(400); }

const planBox = async () => page.$eval('[data-testid="plan-overlay"]', (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});

const points = async () => page.$eval('[data-testid="room-draw"] polyline', (el) => el.getAttribute('points')).catch(() => null);
const parsed = (pts) => (pts ?? '').trim().split(/\s+/).filter(Boolean).map((p) => p.split(',').map(Number));
const angleAt = (a, b, c) => {
  const v1 = [b[0] - a[0], b[1] - a[1]], v2 = [c[0] - b[0], c[1] - b[1]];
  const turn = Math.atan2(v1[0] * v2[1] - v1[1] * v2[0], v1[0] * v2[0] + v1[1] * v2[1]) * 180 / Math.PI;
  const deg = 180 - turn;
  return deg <= 0 ? deg + 360 : deg;
};
const chipLengths = async () => page.$$eval('[data-testid^="wall-chip-"] span', (els) => els.map((e) => e.textContent.trim()));

const startBtn = await page.$('[data-testid="draw-room-start"]');
if (!startBtn) { console.error('FAIL: no «ارسم الأوضة» button'); process.exit(1); }
await startBtn.tap();
await wait(500);
const box = await planBox();
const tapAt = async (fx, fy) => { await page.touchscreen.tap(box.x + box.w * fx, box.y + box.h * fy); await wait(350); };

const result = { mode: MODE, shots: [], errors };

if (MODE === 'old') {
  // The old app left the panel sheet sitting over the plan when drawing started, so the plan had to be uncovered by
  // hand before a second tap could land on it. That is the flow he was using.
  result.shots.push(await shot('old-1-start'));
  const close = await page.$('[data-testid="sheet-close"]');
  if (close) { await close.tap(); await wait(500); }
  const b2 = await planBox();
  const tap2 = async (fx, fy) => { await page.touchscreen.tap(b2.x + b2.w * fx, b2.y + b2.h * fy); await wait(400); };
  // Three taps for a room he means to be a rectangle: a finger is never exact, and the second wall lands 14° off square.
  await tap2(0.24, 0.30);
  await tap2(0.80, 0.44);
  await tap2(0.62, 0.80);
  result.shots.push(await shot('old-2-three-taps'));
  // And the only way to make it exact: one field, in millimetres, in the panel — with no direction on it at all.
  const reopen = await page.$('[data-testid="panel-toggle"]');
  if (reopen) { await reopen.tap(); await wait(500); }
  result.shots.push(await shot('old-3-panel-field'));
  const pts = parsed(await points());
  result.corners = pts;
  result.angles = pts.slice(1).map((p, i) => angleAt(pts[i], p, pts[(i + 2) % pts.length]));
  result.keypadOnScreen = !!(await page.$('[data-testid="wall-entry"]'));
  result.panelField = await page.$eval('[data-testid="draw-last-wall"]', (el) => el.getAttribute('label') ?? el.closest('label')?.textContent ?? '').catch(() => null);
} else {
  result.shots.push(await shot('new-1-start'));
  await tapAt(0.10, 0.16);
  const sheetBox = await page.$eval('[data-testid="wall-entry"]', (el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, height: r.height, width: r.width };
  });
  result.sheet = sheetBox;
  result.shots.push(await shot('new-2-first-point'));

  // The panel the keypad replaced: it still says where he is, and it still has undo and cancel on it.
  const tgl = await page.$('[data-testid="panel-toggle"]');
  if (tgl) {
    await tgl.tap();
    await wait(400);
    result.panelWhileDrawing = await page.$eval('[data-testid="draw-status"]', (e) => e.textContent.trim()).catch(() => null);
    result.shots.push(await shot('new-2b-panel-while-drawing'));
    const shut = await page.$('[data-testid="sheet-close"]');
    if (shut) { await shut.tap(); await wait(300); }
  }

  const press = async (id) => { await page.locator(`[data-testid="${id}"]`).click(); await wait(120); };
  const type = async (text) => { for (const ch of text) await press(`we-key-${ch === '.' ? 'dot' : ch}`); };
  const shown = async (id) => page.$eval(`[data-testid="${id}"]`, (el) => el.textContent.trim());

  // Wall 1: 3 m to the right.
  await type('3');
  result.afterTyping3m = { length: await shown('we-length'), mm: await shown('we-mm'), angle: await shown('we-corner-angle') };
  result.shots.push(await shot('new-3-typed-3m'));
  await press('we-commit');
  // Wall 2: 2.4 m down. Wall 3: 3 m left. Both with the arrow, both exact.
  await press('we-dir-90');
  await type('2.4');
  result.secondWallReadout = { length: await shown('we-length'), mm: await shown('we-mm'), angle: await shown('we-corner-angle') };
  await press('we-commit');
  await press('we-dir-180');
  await type('3');
  result.shots.push(await shot('new-4-third-wall'));
  await press('we-commit');
  const pts = parsed(await points());
  result.corners = pts;
  result.angles = pts.slice(1).map((p, i) => angleAt(pts[i], p, pts[(i + 2) % pts.length]));
  result.shots.push(await shot('new-5-three-walls'));
  await press('we-close');
  await wait(600);
  result.shots.push(await shot('new-6-closed'));
  result.chipLengths = await chipLengths();
  result.keypadGone = !(await page.$('[data-testid="wall-entry"]'));
  result.drawingGone = !(await page.$('[data-testid="room-draw"]'));
}

result.errors = errors;
writeFileSync(`${OUT}/result.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await browser.close();
