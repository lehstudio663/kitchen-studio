/** What a touch costs: frame time while dragging and orbiting, and what the view does when nobody is touching it.
 *
 *   node test/browser/frame-time.mjs        (after `npm run build`; PORT=8293 to pick a port)
 *
 * 360x800 CSS, DPR 2, touch. The absolute numbers are Chrome's software rasteriser and not his phone; the shape - how
 * many frames a second, and what a frame costs while a finger is on the glass - is the thing being compared.
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = new URL('../../dist/', import.meta.url).pathname;
const PORT = Number(process.env.PORT ?? 8293);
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
// Every frame the page draws is counted, with its own duration.
await p.evaluateOnNewDocument(() => {
  // The view draws from its own `draw()`, not from a requestAnimationFrame loop, so a frame is counted where it reaches
  // the driver: one `clear` per render pass, stamped with the clock.
  const F = { times: [], draws: 0, glCalls: 0 };
  window.__frames = F;
  const wrap = (proto) => {
    if (!proto) return;
    const cl = proto.clear;
    if (cl) proto.clear = function (...a) { F.times.push(performance.now()); F.draws += 1; return cl.apply(this, a); };
    for (const m of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const f = proto[m];
      if (f) proto[m] = function (...a) { F.glCalls += 1; return f.apply(this, a); };
    }
  };
  wrap(window.WebGLRenderingContext && WebGLRenderingContext.prototype);
  wrap(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype);
});
await p.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle0', timeout: 60000 });
await p.evaluate(() => { const o = document.querySelector('[data-testid="notice-ok"]'); if (o) o.click(); });
await p.locator('[data-testid="projects-btn"]').click();
const i = await p.waitForSelector('[data-testid="import-file"]', { timeout: 30000 });
await i.uploadFile(FIXTURE);
await new Promise((r) => setTimeout(r, 5000));
await p.evaluate(() => { const e = document.querySelector('[data-testid="tab-3d"]'); if (e) e.click(); });
await new Promise((r) => setTimeout(r, 6000));

const box = await p.evaluate(() => { const r = document.querySelector('[data-testid="three-view"]').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
const cx = box[0] + box[2] / 2, cy = box[1] + box[3] / 2;
const cdp = await p.createCDPSession();
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
const reset = () => p.evaluate(() => { window.__frames.times.length = 0; window.__frames.draws = 0; window.__frames.glCalls = 0; });
const read = () => p.evaluate(() => {
  const t = window.__frames.times;
  const gaps = t.slice(1).map((v, k) => v - t[k]);
  gaps.sort((a, b) => a - b);
  return { frames: t.length, medianGapMs: gaps.length ? Math.round(gaps[gaps.length >> 1]) : null, p90GapMs: gaps.length ? Math.round(gaps[Math.floor(gaps.length * 0.9)]) : null, glCalls: window.__frames.glCalls };
});

const out = {};
// 1. Idle: nobody touches the glass for three seconds.
await new Promise((r) => setTimeout(r, 600));
await reset();
await new Promise((r) => setTimeout(r, 3000));
out.idle3s = await read();

// 2. Drag: sixteen touch moves across the canvas.
await reset();
const t0 = Date.now();
await touch('touchStart', [[cx, cy, 1]]);
for (let k = 1; k <= 16; k += 1) {
  await touch('touchMove', [[cx + k * 8, cy, 1]]);
  if (k === 8) {
    // Mid-gesture: what the canvas is actually sized at, and how long the browser took to hand the last move over.
    out.midDrag = await p.evaluate(() => {
      const cv = document.querySelector('[data-testid="three-view"] canvas');
      return { bufferPx: cv ? [cv.width, cv.height] : null, cssPx: cv ? [cv.clientWidth, cv.clientHeight] : null, dpr: window.devicePixelRatio };
    });
  }
  await new Promise((r) => setTimeout(r, 60));
}
await touch('touchEnd', []);
out.dragWallMs = Date.now() - t0;
out.drag = await read();
out.dragCost = await p.evaluate(() => window.__three.cost(16));

// 2b. The same drag with no pause between the moves: a real finger sends touchmove at the display's own rate, and a
// move queued behind a slow frame is where a slow frame is felt. The sleeps above pace the gesture; this one does not.
await new Promise((r) => setTimeout(r, 800));
await reset();
const tb = Date.now();
await touch('touchStart', [[cx, cy, 1]]);
for (let k = 1; k <= 16; k += 1) await touch('touchMove', [[cx - k * 8, cy, 1]]);
await touch('touchEnd', []);
out.burstWallMs = Date.now() - tb;
out.burst = await read();
out.burstCost = await p.evaluate(() => window.__three.cost(16));

// 3. Orbit: a pinch-and-turn in one gesture.
await new Promise((r) => setTimeout(r, 800));
await reset();
const t1 = Date.now();
await touch('touchStart', [[cx - 40, cy, 1], [cx + 40, cy, 2]]);
for (let k = 1; k <= 12; k += 1) {
  await touch('touchMove', [[cx - 40 - k * 6, cy + k * 3, 1], [cx + 40 + k * 6, cy + k * 3, 2]]);
  await new Promise((r) => setTimeout(r, 60));
}
await touch('touchEnd', []);
out.pinchWallMs = Date.now() - t1;
out.pinch = await read();

// 4. The first frame after the finger leaves: how long until the picture settles.
await new Promise((r) => setTimeout(r, 300));
await reset();
await touch('touchStart', [[cx, cy, 1]]);
await touch('touchMove', [[cx + 40, cy, 1]]);
await touch('touchEnd', []);
await new Promise((r) => setTimeout(r, 1500));
out.afterRelease = await read();

console.log(JSON.stringify(out, null, 1));
await b.close();
server.close();
