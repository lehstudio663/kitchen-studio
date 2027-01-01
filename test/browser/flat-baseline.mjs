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
import { decodePng, comparePng } from './png.mjs';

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
/** Pixels within 2 px of a detected edge in either capture are excluded for sub-pixel antialiasing drift. */
const EDGE_RADIUS = 2;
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

const OVERLAY_MASKS = [
  // These controls are baked into the historical reference PNGs. The live capture hides them, so ignore only their
  // former footprints while comparing; do not alter or rewrite the reference files.
  { x: 0, y: 0, width: 72, height: 42 },
  { x: 620, y: 0, width: 180, height: 46 },
  { x: 0, y: 372, width: 132, height: 87 },
];
const compare = (a, b) => {
  try {
    return comparePng(decodePng(a), decodePng(b), { delta: DELTA, edgeDelta: EDGE, edgeRadius: EDGE_RADIUS, masks: OVERLAY_MASKS });
  } catch (e) {
    return { error: e && e.message ? e.message : String(e), differ: -1, counted: 1 };
  }
};

const canvas = await page.$('.stage canvas');
if (!canvas) await die('no canvas: the 3D tab did not open');

/** ElementHandle.screenshot clips a page image to the canvas box, so hide page overlays during the capture. */
const screenshotCanvasWithoutOverlays = async () => {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('.stage button, .stage .plan-info, .stage .zoom')) {
      el.setAttribute('data-flat-baseline-had-inline-visibility', String(el.style.getPropertyValue('visibility') !== ''));
      el.setAttribute('data-flat-baseline-old-visibility', el.style.getPropertyValue('visibility'));
      el.setAttribute('data-flat-baseline-old-visibility-priority', el.style.getPropertyPriority('visibility'));
      el.style.setProperty('visibility', 'hidden', 'important');
    }
  });
  await sleep(250);
  try {
    return await canvas.screenshot({ type: 'png' });
  } finally {
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('[data-flat-baseline-had-inline-visibility]')) {
        if (el.getAttribute('data-flat-baseline-had-inline-visibility') === 'true') {
          el.style.setProperty(
            'visibility',
            el.getAttribute('data-flat-baseline-old-visibility') ?? '',
            el.getAttribute('data-flat-baseline-old-visibility-priority') ?? '',
          );
        } else {
          el.style.removeProperty('visibility');
        }
        el.removeAttribute('data-flat-baseline-had-inline-visibility');
        el.removeAttribute('data-flat-baseline-old-visibility');
        el.removeAttribute('data-flat-baseline-old-visibility-priority');
      }
    });
  }
};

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
  return { png: await screenshotCanvasWithoutOverlays(), orbit: got };
};

const STATE_PATH = join(REF_DIR, 'views.json');
const saved = existsSync(STATE_PATH) ? JSON.parse(readFileSync(STATE_PATH, 'utf8')) : null;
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

const assertReadable = async (r, what) => { if (r.error) await die(`could not compare ${what}: ${r.error}`); };

const shots = [];
for (let v = 0; v < VIEWS.length; v += 1) shots.push(await shoot(VIEWS[v], saved ? saved[v].target : null));

// The harness proves it can see before it is trusted with a comparison.
const first = await compare(shots[0].png, shots[0].png);
await assertReadable(first, 'the first view with itself');
if (first.colours < 2) await die(`the picture has ${first.colours} colour(s): a blank canvas compared with itself always matches`);
const moved = await compare(shots[0].png, shots[1].png);
await assertReadable(moved, 'the first view with the second');
if (moved.differ < 10000) await die(`two different angles gave ${moved.differ} differing pixels: the camera did not really move`);
const repeat = await shoot(VIEWS[0], saved ? saved[0].target : shots[0].orbit.target);
const again = await compare(shots[0].png, repeat.png);
await assertReadable(again, 'the first view with its repeat');
const allowedOf = (r) => Math.max(1, Math.round((ALLOWED_PCT / 100) * r.counted));
const pct = (r) => ((r.differ / r.counted) * 100).toFixed(4);
if (again.differ > allowedOf(again)) await die(`the same angle gave two different pictures (${again.differ} of ${again.counted} counted pixels, ${pct(again)}%, allowed ${ALLOWED_PCT}%): the guard is not deterministic`);
console.log(`canvas ${first.w}x${first.h}, ${first.total} pixels, ${first.edgeCount} on edges left out, ${first.counted} counted`);
console.log(`harness: ${first.colours} colours, ${moved.differ} pixels (${pct(moved)}%) between two angles, ${again.differ} (${pct(again)}%) repeating one angle, allowed ${ALLOWED_PCT}%, fov ${shots[0].orbit.fov}, aspect ${shots[0].orbit.aspect}`);
for (let v = 0; v < VIEWS.length; v += 1) {
  const o = shots[v].orbit;
  console.log(`view ${v} camera: theta ${o.theta.toFixed(4)} phi ${o.phi.toFixed(4)} r ${o.radius.toFixed(3)} target ${o.target.map((n) => n.toFixed(4)).join(' ')} fov ${o.fov} aspect ${o.aspect}`);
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
  await assertReadable(r, `view ${v} with its reference`);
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
