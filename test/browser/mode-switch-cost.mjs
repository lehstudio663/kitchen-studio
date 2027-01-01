/** م٠, measured: does a display-mode switch rebuild anything?
 *
 * The mode table's whole claim is that a switch repaints the meshes that are already in the scene. This runs the real
 * build on his own kitchen (test/fixtures/user-kitchen-4100x3600.kcad.json) at 360x800 CSS with DPR 2 - the device
 * pixels are 720x1600 - presses the two modes the bar offers back and forth, and reads the view's own counters at every
 * step: `__three.presentation().built` and `.thrown` must not move, `.meshes` must not move, `.dataRev` must stay 1.
 *
 *   node test/browser/mode-switch-cost.mjs        (after `npm run build`; PORT=8238 to pick a port)
 *
 * Before the pass was lifted out of the build: built 659 -> 683 over six switches, thrown 3 -> 27, and the parts named
 * in `.builtIds` were `led-strips`, `contact-ao` and the two sky cards. After it: 659 and 3, unchanged.
 */
/** م٠ measurement: does a display-mode switch rebuild any mesh?
 *  Serves dist/, loads his 4100x3600 kitchen, opens the 3D tab and presses the two built modes back and forth,
 *  reading the view's own counters (`__three.presentation()`) and counting GL buffers at the driver boundary.
 */
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = new URL('./dist/', import.meta.url).pathname;
const PORT = Number(process.env.PORT ?? 8234);
const FIXTURE = new URL('./test/fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url).pathname;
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
await p.evaluateOnNewDocument(() => {
  const G = { buffers: 0, bufferData: 0, draws: 0, clears: 0, programs: 0, textures: 0 };
  window.__gl = G;
  const wrap = (proto) => {
    if (!proto) return;
    for (const [name, key] of [['createBuffer', 'buffers'], ['bufferData', 'bufferData'], ['createProgram', 'programs'], ['createTexture', 'textures']]) {
      const f = proto[name];
      if (!f) continue;
      proto[name] = function (...a) { G[key] += 1; return f.apply(this, a); };
    }
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const f = proto[name];
      if (!f) continue;
      proto[name] = function (...a) { G.draws += 1; return f.apply(this, a); };
    }
    const cl = proto.clear;
    if (cl) proto.clear = function (...a) { G.clears += 1; return cl.apply(this, a); };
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

const gl = () => p.evaluate(() => ({ ...window.__gl }));
const view = () => p.evaluate(() => {
  const t = window.__three;
  if (!t) return null;
  const s = t.presentation();
  return { mode: s.mode, meshes: s.meshes, built: s.built, thrown: s.thrown, switches: s.switches, dataRev: s.dataRev,
    shadowMap: s.shadowMap, drawCalls: s.drawCalls, triangles: s.triangles, geometries: s.geometries, merged: s.merged, builtIds: s.builtIds, thrownIds: s.thrownIds,
    paint: s.paint };
});
const press = async (id) => {
  const ok = await p.evaluate((sel) => { const e = document.querySelector(`[data-testid="${sel}"]`); if (!e) return false; e.click(); return true; }, id);
  await new Promise((r) => setTimeout(r, 2500));
  return ok;
};

const rows = [];
const start = { gl: await gl(), view: await view() };
rows.push({ step: 'open (technical)', ...(await view()), newBuffers: 0, newBufferData: 0 });
let prev = await gl();
for (const id of ['viewmode-flat', 'viewmode-technical', 'viewmode-flat', 'viewmode-technical', 'viewmode-flat', 'viewmode-technical']) {
  const clicked = await press(id);
  const now = await gl();
  const v = await view();
  rows.push({ step: `press ${id}`, clicked, ...v, newBuffers: now.buffers - prev.buffers, newBufferData: now.bufferData - prev.bufferData });
  prev = now;
}
// Screenshot of the two modes, with the device pixels and DPR written beside them.
await press('viewmode-technical');
await p.screenshot({ path: '/tmp/m0-technical.png' });
await press('viewmode-flat');
await p.screenshot({ path: '/tmp/m0-flat.png' });
const dims = await p.evaluate(() => ({ css: [innerWidth, innerHeight], dpr: devicePixelRatio, canvas: (() => { const c = document.querySelector('canvas'); return c ? [c.width, c.height, c.clientWidth, c.clientHeight] : null; })() }));
console.log(JSON.stringify({ dims, start: start.view, rows, dimsCanvas: dims }, null, 1));
await b.close();
server.close();
