/**
 * What the 3D view actually costs, counted at the GL boundary.
 *
 * The view's own `renderer.info` is private to the component, so the calls are counted where they reach the driver:
 * every drawElements/drawArrays, every buffer the renderer allocates. A mode switch that rebuilds the meshes shows up
 * as new buffers; a mode that redraws the same meshes shows up as zero.
 */
import puppeteer from 'puppeteer-core';
const BASE = process.env.SMOKE_URL ?? 'http://localhost:8234/';
const FIXTURE = process.env.DRAWING_FIXTURE ?? '/workspace/ks-paper/test/fixtures/user-kitchen-4100x3600.kcad.json';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, protocolTimeout: 300000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
await p.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument(() => {
  const G = { draws: 0, arrays: 0, buffers: 0, bufferData: 0, frames: 0, clears: 0 };
  window.__gl = G;
  const wrap = (proto) => {
    if (!proto) return;
    for (const m of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const f = proto[m];
      if (!f) continue;
      proto[m] = function (...a) { G.draws += 1; if (m.startsWith('drawArrays')) G.arrays += 1; return f.apply(this, a); };
    }
    const cb = proto.createBuffer;
    if (cb) proto.createBuffer = function (...a) { G.buffers += 1; return cb.apply(this, a); };
    const cl = proto.clear;
    if (cl) proto.clear = function (...a) { G.clears += 1; return cl.apply(this, a); };
    const bd = proto.bufferData;
    if (bd) proto.bufferData = function (...a) { G.bufferData += 1; return bd.apply(this, a); };
  };
  wrap(window.WebGLRenderingContext && WebGLRenderingContext.prototype);
  wrap(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype);
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = function (cb) { return raf.call(window, (t) => { G.frames += 1; return cb(t); }); };
});
await p.goto(BASE, { waitUntil: 'networkidle0', timeout: 30000 });
await p.evaluate(() => { const o = document.querySelector('[data-testid="notice-ok"]'); if (o) o.click(); });
await p.locator('[data-testid="projects-btn"]').click();
const i = await p.waitForSelector('[data-testid="import-file"]', { timeout: 30000 });
await i.uploadFile(FIXTURE);
await new Promise((r) => setTimeout(r, 4000));
await p.evaluate(() => { const e = document.querySelector('[data-testid="tab-3d"]'); if (e) e.click(); });
await new Promise((r) => setTimeout(r, 4000));

const snap = () => p.evaluate(() => ({ ...window.__gl }));
const measure = async (name, action, ms = 1500) => {
  const a = await snap();
  if (action) { await p.evaluate(action); }
  await new Promise((r) => setTimeout(r, ms));
  const z = await snap();
  const renders = z.clears - a.clears;
  return {
    mode: name,
    renders,
    draws: z.draws - a.draws,
    callsPerRender: renders ? Math.round(((z.draws - a.draws) / renders) * 10) / 10 : null,
    newBuffers: z.buffers - a.buffers,
  };
};
const rows = [];
rows.push(await measure('realistic (default)', null, 800));
rows.push(await measure('preset corner', () => { document.querySelector('[data-testid="view-corner"]')?.click(); }));
rows.push(await measure('preset top', () => { document.querySelector('[data-testid="view-top"]')?.click(); }));
rows.push(await measure('technical ON', () => { document.querySelector('[data-testid="toggle-technical"]')?.click(); }));
rows.push(await measure('technical OFF', () => { document.querySelector('[data-testid="toggle-technical"]')?.click(); }));
rows.push(await measure('flat ON', () => { document.querySelector('[data-testid="viewmode-flat"]')?.click(); }));
const final = await snap();
const present = await p.evaluate(() => ({
  technical: !!document.querySelector('[data-testid="toggle-technical"]'),
  flat: !!document.querySelector('[data-testid="viewmode-flat"]'),
  canvas: !!document.querySelector('canvas'),
}));
console.log(JSON.stringify({ viewport: '360x800 CSS @DPR2', gl: final, controls: present, rows }, null, 1));
await b.close();
