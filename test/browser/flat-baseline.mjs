/**
 * The coloured view had no guard, and it is the mode the owner works in.
 *
 * Twice on 1 Jan a comparison said "0 pixels differ" and was wrong: `toDataURL` on a canvas that does not preserve its
 * drawing buffer returns a blank image, so the references were one colour and two blank images match perfectly. The
 * merge that shipped on that reading changed ~10000 pixels at five camera angles, measured properly.
 *
 * Two earlier versions of this harness could not be trusted:
 *   - a real mouse drag left the camera somewhere slightly different every run (549/87/173/101/171 against the same
 *     reference, then 570/123/104/139/266);
 *   - the app's preset buttons re-frame themselves to the room, so corner->top->corner came back 450 pixels apart.
 * `__three.pinOrbit(theta, phi, radius)` sets an absolute angle and draws the frame twice, and `readOrbit()` returns
 * what the renderer used, so this harness asks for a place, checks it got it, and photographs it.
 *
 * Before it compares anything it proves, and fails loudly if it cannot:
 *   1. the picture has more than one colour in it (a blank canvas is not a picture);
 *   2. two different angles give two different pictures;
 *   3. `readOrbit` reports the angle that was asked for;
 *   4. the same angle, captured twice, gives the same picture within ALLOWED pixels.
 *
 *   SMOKE_URL=http://localhost:8099/ node test/browser/flat-baseline.mjs      compare
 *   SMOKE_URL=... UPDATE=1 node test/browser/flat-baseline.mjs                write references
 */
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REF_DIR = process.env.REF_DIR ?? join(HERE, 'flat-baseline');
const UPDATE = process.env.UPDATE === '1';
const BASE = process.env.SMOKE_URL ?? 'http://localhost:8099/';
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const FIXTURE = process.env.DRAWING_FIXTURE ?? join(HERE, '..', 'fixtures', 'user-kitchen-4100x3600.kcad.json');
/** Differing pixels a view may carry and still count as the same view. The writer measured 0, 0 and 28 for one angle
 *  repeated; the regression this guards against moved 549 pixels at its smallest. 150 sits between them. */
const ALLOWED = Number(process.env.FLAT_ALLOWED ?? 150);
/** A pixel counts as different only past this channel delta. Below it is antialiasing and dithering along an edge:
 *  at an identical camera the same view still differs by 48-465 such pixels between two processes. */
const DELTA = Number(process.env.FLAT_DELTA ?? 8);
/** Luminance step that makes a pixel an edge pixel, so it is left out of the comparison. */
const EDGE = Number(process.env.FLAT_EDGE ?? 24);
/** Differing pixels allowed, as a fraction of the pixels the comparison actually counted. The noise grows with the
 *  drawing area, so a fixed pixel count breaks on another size or another renderer. */
const ALLOWED_PCT = Number(process.env.FLAT_ALLOWED_PCT ?? 0.1);
/** Absolute angles: four around the room at eye height, one from above. */
const VIEWS = [
  { theta: 0.6, phi: 1.10, radius: 6.0 },
  { theta: 1.6, phi: 1.10, radius: 6.0 },
  { theta: 2.6, phi: 1.10, radius: 6.0 },
  { theta: 3.6, phi: 1.10, radius: 6.0 },
  { theta: 0.6, phi: 0.55, radius: 7.5 },
];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  protocolTimeout: 300000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
await page.setViewport({ width: 800, height: 600, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const die = async (msg) => { await browser.close(); throw new Error(msg); };

await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 60000 });
await sleep(700);
const ok = await page.$('[data-testid="notice-ok"]');
if (ok) await ok.click();
await page.locator('[data-testid="projects-btn"]').click();
const input = await page.waitForSelector('[data-testid="import-file"]', { timeout: 20000 });
await input.uploadFile(FIXTURE);
await sleep(2500);
await page.click('[data-testid="tab-3d"]');
await page.waitForSelector('.stage canvas', { timeout: 30000 });
await sleep(5000);
await page.evaluate(() => document.querySelector('[data-testid="viewmode-flat"]')?.click());
await sleep(2500);

/**
 * Two PNGs compared in the page, which has a decoder.
 *
 * Pixels sitting on an edge in the reference are left out. SwiftShader rasterises a silhouette slightly differently
 * from one process to the next - a dark bay top against a transparent glass frame flips a few hundred edge pixels and
 * nothing else - and an edge pixel is not a thing the workshop can see. The mask is built from the reference and
 * widened by one pixel so the antialiasing on either side of the edge is out too; a change to a colour or a body
 * covers thousands of interior pixels, not a hairline.
 */
const compare = async (a, b) => {
  try {
    return await compareInPage(a, b);
  } catch (e) {
    await die(`the in-page comparison failed: ${e && e.message ? e.message : e}`);
  }
};
const compareInPage = (a, b) => page.evaluate(async ([pa, pb, delta, edgeDelta]) => {
  const load = (b64) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'data:image/png;base64,' + b64; });
  const [ia, ib] = await Promise.all([load(pa), load(pb)]);
  if (ia.width !== ib.width || ia.height !== ib.height) return { size: `${ia.width}x${ia.height} vs ${ib.width}x${ib.height}`, differ: -1, maxDelta: -1, colours: -1 };
  const c = document.createElement('canvas'); c.width = ia.width; c.height = ia.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data;
  g.clearRect(0, 0, c.width, c.height); g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
  const W = c.width, H = c.height;
  const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const edge = new Uint8Array(W * H);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = (y * W + x) * 4;
      const l = lum(da, i);
      let hit = 0;
      if (x + 1 < W && Math.abs(lum(da, i + 4) - l) > edgeDelta) hit = 1;
      else if (y + 1 < H && Math.abs(lum(da, i + W * 4) - l) > edgeDelta) hit = 1;
      if (hit) {
        edge[y * W + x] = 1;
        // widen: the antialiasing lives on both sides of the edge
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < W && ny >= 0 && ny < H) edge[ny * W + nx] = 1;
        }
      }
    }
  }
  const seen = new Set(); let differ = 0, masked = 0, maxDelta = 0, edgeCount = 0;
  for (let p = 0; p < W * H; p += 1) {
    const i = p * 4;
    seen.add(`${da[i]},${da[i + 1]},${da[i + 2]}`);
    if (edge[p]) { edgeCount += 1; continue; }
    const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
    if (d > maxDelta) maxDelta = d;
    if (d > delta) differ += 1;
    else if (d > 0) masked += 1;
  }
  return { size: `${W}x${H}`, w: W, h: H, differ, maxDelta, colours: seen.size, total: W * H, counted: W * H - edgeCount, edgeCount };
}, [a.toString('base64'), b.toString('base64'), DELTA, EDGE]);

const canvas = await page.$('.stage canvas');
if (!canvas) await die('no canvas: the 3D tab did not open');

/** Pin an absolute angle and look-at target, let a frame pass, pin again, then photograph what the renderer used. */
const shoot = async (v, target) => {
  const asked = await page.evaluate(async ({ theta, phi, radius, target }) => {
    const t = window.__three;
    if (!t || !t.pinOrbit) return { missing: true };
    // 0016 lets pinOrbit take the look-at point as well, so one call sets the whole camera state.
    if (target) t.pinOrbit(theta, phi, radius, target[0], target[1], target[2]);
    else t.pinOrbit(theta, phi, radius);
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    if (target) t.pinOrbit(theta, phi, radius, target[0], target[1], target[2]);
    else t.pinOrbit(theta, phi, radius);
    return { read: t.readOrbit ? t.readOrbit() : null };
  }, { ...v, target });
  if (asked.missing) await die('__three.pinOrbit is not on the page: the view has no absolute angle to photograph');
  if (!asked.read) await die('__three.readOrbit is not on the page: the harness cannot check where the camera landed');
  const got = asked.read;
  const off = ['theta', 'phi', 'radius'].filter((k) => Math.abs(got[k] - v[k]) > 1e-6);
  if (off.length) await die(`the camera did not take the angle: asked ${JSON.stringify(v)}, read ${JSON.stringify({ theta: got.theta, phi: got.phi, radius: got.radius })}`);
  if (target) {
    const d = Math.max(...target.map((t, i) => Math.abs(t - got.target[i])));
    if (d > 1e-6) await die(`the camera did not take the look-at target: asked ${JSON.stringify(target)}, read ${JSON.stringify(got.target)}`);
  }
  await sleep(400);
  return { png: await canvas.screenshot({ type: 'png' }), orbit: got };
};

const STATE_PATH = join(REF_DIR, 'views.json');
const saved = existsSync(STATE_PATH) && !UPDATE ? JSON.parse(readFileSync(STATE_PATH, 'utf8')) : null;
if (!UPDATE && !saved) await die(`no camera state at ${STATE_PATH}: run with UPDATE=1 once to record the angles and targets`);

const dims = await page.evaluate(() => {
  const c = document.querySelector('.stage canvas');
  if (!c) return null;
  const gl = c.getContext('webgl2') || c.getContext('webgl');
  let renderer = null;
  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  }
  return { w: c.width, h: c.height, context: gl ? (c.getContext('webgl2') ? 'webgl2' : 'webgl') : 'none', renderer };
});
if (!dims) await die('no canvas element to measure');
console.log(`canvas pixels: ${dims.w}x${dims.h} = ${dims.w * dims.h}, context ${dims.context}, renderer ${dims.renderer}`);
if (dims.context === 'none') await die('the canvas has no WebGL context: this browser cannot draw the view at all');

const shots = [];
for (let v = 0; v < VIEWS.length; v += 1) shots.push(await shoot(VIEWS[v], saved ? saved[v].target : null));

// The harness proves it can see before it is trusted with a comparison.
const first = await compare(shots[0].png, shots[0].png);
if (first.colours < 2) await die(`the picture has ${first.colours} colour(s): a blank canvas compared with itself always matches`);
const moved = await compare(shots[0].png, shots[1].png);
if (moved.differ < 10000) await die(`two different angles gave ${moved.differ} differing pixels: the camera did not really move`);
const repeat = await shoot(VIEWS[0], saved ? saved[0].target : shots[0].orbit.target);
const again = await compare(shots[0].png, repeat.png);
const allowedOf = (r) => Math.max(1, Math.round((ALLOWED_PCT / 100) * r.counted));
const pct = (r) => ((r.differ / r.counted) * 100).toFixed(4);
if (again.differ > allowedOf(again)) await die(`the same angle gave two different pictures (${again.differ} of ${again.counted} counted pixels, ${pct(again)}%, allowed ${ALLOWED_PCT}%): the guard is not deterministic`);
console.log(`canvas ${first.size}, ${first.total} pixels, ${first.edgeCount} on edges left out, ${first.counted} counted`);
console.log(`harness: ${first.colours} colours, ${moved.differ} pixels (${pct(moved)}%) between two angles, ${again.differ} (${pct(again)}%) repeating one angle, allowed ${ALLOWED_PCT}%, fov ${shots[0].orbit.fov}`);
for (let v = 0; v < VIEWS.length; v += 1) {
  const o = shots[v].orbit;
  console.log(`view ${v} camera: theta ${o.theta.toFixed(4)} phi ${o.phi.toFixed(4)} r ${o.radius.toFixed(3)} target ${o.target.map((n) => n.toFixed(4)).join(' ')}`);
}

if (!existsSync(REF_DIR)) mkdirSync(REF_DIR, { recursive: true });
const state = [];
let failed = 0;
for (let v = 0; v < VIEWS.length; v += 1) {
  const refPath = join(REF_DIR, `view-${v}.png`);
  const label = `theta ${VIEWS[v].theta} phi ${VIEWS[v].phi} r ${VIEWS[v].radius}`;
  if (UPDATE || !existsSync(refPath)) {
    writeFileSync(refPath, shots[v].png);
    state[v] = { theta: VIEWS[v].theta, phi: VIEWS[v].phi, radius: VIEWS[v].radius, target: shots[v].orbit.target };
    console.log(`view ${v} (${label}): reference written (${shots[v].png.length} bytes)`);
    continue;
  }
  const r = await compare(readFileSync(refPath), shots[v].png);
  const bad = r.differ > allowedOf(r);
  if (bad) failed += 1;
  console.log(`view ${v} (${label}): ${bad ? 'DIFFERS' : 'same'} - ${r.differ} of ${r.counted} counted (${pct(r)}%, allowed ${ALLOWED_PCT}%), max channel delta ${r.maxDelta}`);
}
if (UPDATE) writeFileSync(STATE_PATH, JSON.stringify(state, null, 1));
await browser.close();
if (failed) {
  console.error(`flat baseline: ${failed} of ${VIEWS.length} views differ. If that was intended, regenerate with UPDATE=1 and say why in the commit.`);
  process.exit(1);
}
console.log(`flat baseline: ${VIEWS.length} views match the references in ${REF_DIR}`);
