/** Where the orbit walks the eye into a wall, and what each pixel ratio costs on the same frame.
 *
 *   node test/browser/clip-and-cost.mjs        (after `npm run build`; PORT=8330 to pick a port)
 *
 * 360x800 CSS, DPR 2, touch. For each preset, a full 360 turn in 24 steps of 15 degrees, recording the camera and the
 * nearest visible solid. `cuts` means the nearest solid is inside the 0.05 m near plane: the frame is then drawing the
 * inside of a wall. Then one frame at ratio 1 and one at ratio 2, from the same camera, timed and photographed.
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = new URL('../../dist/', import.meta.url).pathname;
const PORT = Number(process.env.PORT ?? 8330);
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

const box = await p.evaluate(() => { const r = document.querySelector('[data-testid="three-view"]').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
const cx = box[0] + box[2] / 2, cy = box[1] + box[3] / 2;
const cam = () => p.evaluate(() => window.__three.cameraNow());
const near = () => p.evaluate(() => window.__three.nearestSolid());
const preset = async (name) => {
  await p.evaluate((n) => document.querySelector(`[data-testid="view-${n}"]`)?.click(), name);
  await new Promise((r) => setTimeout(r, 1200));
};
/** One turn: 24 drags of 180 px, each about 15 degrees. */
const sweep = async (label) => {
  const rows = [];
  for (let k = 0; k < 24; k += 1) {
    await p.mouse.move(cx, cy);
    await p.mouse.down();
    await p.mouse.move(cx + 180, cy, { steps: 4 });
    await p.mouse.up();
    await new Promise((r) => setTimeout(r, 150));
    const c = await cam();
    const n = await near();
    rows.push({ step: k + 1, thetaDeg: Math.round((c.theta * 180) / Math.PI), radius: c.radius, phi: c.phi, gapToWall: c.gapToWall, inside: c.insideRoom, nearest: n.metres, nearestName: n.name, cuts: n.cuts });
  }
  return { label, rows };
};

const out = {};
for (const name of ['corner', 'eye', 'top']) {
  await preset(name);
  out[name] = { start: await cam(), nearest: await near(), sweep: await sweep(name) };
}
// The ratio decision: same camera, two buffers.
await preset('corner');
out.ratio1 = await p.evaluate(() => window.__three.ratio(1));
await p.screenshot({ path: '/tmp/ratio-1.png' });
await new Promise((r) => setTimeout(r, 600));
out.ratio2 = await p.evaluate(() => window.__three.ratio(2));
await p.screenshot({ path: '/tmp/ratio-2.png' });
await p.evaluate(() => window.__three.ratio(1));

console.log(JSON.stringify(out, null, 1));
await b.close();
server.close();
