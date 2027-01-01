/** Two faults, measured: the pinch does not change the distance, and the orbit walks the eye into the walls.
 *
 *   node test/browser/zoom-and-clip.mjs        (after `npm run build`; PORT=8290 to pick a port)
 *
 * 360x800 CSS, DPR 2, touch. Prints the camera radius before and after each pinch, and the angle at which the near
 * plane starts cutting a wall while orbiting.
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = new URL('../../dist/', import.meta.url).pathname;
const PORT = Number(process.env.PORT ?? 8290);
const FIXTURE = new URL('../fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };

const server = http.createServer(async (req, res) => {
  const p = normalize(decodeURIComponent((req.url ?? '/').split('?')[0]));
  const file = p === '/' ? join(ROOT, 'index.html') : join(ROOT, p);
  try {
    const buf = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(buf);
  } catch {
    const buf = await readFile(join(ROOT, 'index.html'));
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(buf);
  }
});
await new Promise((r) => server.listen(PORT, r));

const b = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: true, protocolTimeout: 300000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const p = await b.newPage();
await p.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle0', timeout: 60000 });
await p.evaluate(() => { const o = document.querySelector('[data-testid="notice-ok"]'); if (o) o.click(); });
await p.locator('[data-testid="projects-btn"]').click();
const i = await p.waitForSelector('[data-testid="import-file"]', { timeout: 30000 });
await i.uploadFile(FIXTURE);
await new Promise((r) => setTimeout(r, 5000));
await p.evaluate(() => { const e = document.querySelector('[data-testid="tab-3d"]'); if (e) e.click(); });
await new Promise((r) => setTimeout(r, 6000));

const cam = () => p.evaluate(() => window.__three.cameraNow());
const cdp = await p.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
const box = await p.evaluate(() => { const r = document.querySelector('[data-testid="three-view"]').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
const cx = box[0] + box[2] / 2, cy = box[1] + box[3] / 2;

/** A pinch: two fingers start `from` apart and end `to` apart, in steps, centred on the canvas. */
async function pinch(from, to, steps = 10) {
  const y = cy;
  await touch('touchStart', [[cx - from / 2, y, 1], [cx + from / 2, y, 2]]);
  for (let s = 1; s <= steps; s += 1) {
    const d = from + ((to - from) * s) / steps;
    await touch('touchMove', [[cx - d / 2, y, 1], [cx + d / 2, y, 2]]);
    await new Promise((r) => setTimeout(r, 30));
  }
  await touch('touchEnd', []);
  await new Promise((r) => setTimeout(r, 400));
}

const out = { start: await cam() };
await pinch(60, 240);   // fingers apart: zoom in
out.afterPinchIn = await cam();
await pinch(240, 60);   // fingers together: zoom out
out.afterPinchOut = await cam();

// A full turn, 24 steps, at the eye preset and at the top preset.
const orbitSweep = async (label) => {
  const rows = [];
  for (let k = 0; k < 24; k += 1) {
    await p.mouse.move(cx, cy);
    await p.mouse.down();
    await p.mouse.move(cx + 60, cy, { steps: 4 });
    await p.mouse.up();
    await new Promise((r) => setTimeout(r, 120));
    const c = await cam();
    rows.push({ step: k + 1, theta: c.theta, radius: c.radius, gap: c.gapToWall, inside: c.insideRoom, clipped: c.clippedByNear, near: c.near });
  }
  return { label, rows };
};
// Drop the eye to standing height first: drag upward lowers phi toward the horizon.
await p.mouse.move(cx, cy);
await p.mouse.down();
await p.mouse.move(cx, cy - 140, { steps: 10 });
await p.mouse.up();
await new Promise((r) => setTimeout(r, 500));
out.eye = await cam();
const shots = [];
for (let k = 0; k < 8; k += 1) {
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + 180, cy, { steps: 6 });
  await p.mouse.up();
  await new Promise((r) => setTimeout(r, 300));
  await p.screenshot({ path: `/tmp/clip-${k}.png` });
  shots.push(await cam());
}
out.eyeSweep = shots;
out.orbit = await orbitSweep('technical');
await p.evaluate(() => document.querySelector('[data-testid="view-top"]')?.click());
await new Promise((r) => setTimeout(r, 1500));
out.topStart = await cam();
out.orbitTop = await orbitSweep('top');

console.log(JSON.stringify(out, null, 1));
await b.close();
server.close();
