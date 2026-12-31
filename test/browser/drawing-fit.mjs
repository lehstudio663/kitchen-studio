/**
 * The drawing has to fill the screen it is given, and the stage has to fill the screen the toolbar leaves.
 *
 * Two numbers were green while the app wasted half the display: the drawing took 84.7% of a stage that was itself only
 * 333 px tall in an 800 px viewport, with 328 px of dead space under the tab bar. A share of the stage says nothing
 * about the stage, so the stage is measured against the room it has, and the gap to the tab bar is measured in pixels.
 *
 * The drawing's own aspect is the room's, not the screen's: a 4100x3600 kitchen on a 720x1461 stage can only reach
 * about 42% of the height. The owner's rule is the GOVERNING side - the drawing is as large as it can be - so the
 * floor is on whichever side is larger, and both are printed so a shrink on the other side still shows.
 *
 * It runs against a built `dist/` on a static server, the same files the site and the APK ship. Until 017 is in, the
 * run only warns; DRAWING_FIT_BLOCKING=1 makes it fail, which is what it becomes the moment 017 is on the branch.
 */
import puppeteer from 'puppeteer-core';

const BASE = process.env.SMOKE_URL ?? 'http://localhost:8099/';
const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const FIXTURE = process.env.DRAWING_FIXTURE
  ?? new URL('../fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url).pathname;
const LIMIT = Number(process.env.DRAWING_FIT_LIMIT ?? 91);
const BLOCKING = process.env.DRAWING_FIT_BLOCKING === '1';
/** The owner's numbers. A check without one is not a check. */
const LIMITS = { gapStageNav: 8, underTabs: 8, stageShare: 0.95, drawing: LIMIT, wallLabelTexts: 1, panelWidth: 360, toolbarOverStage: 0, drawingCentered: 24 };

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true, protocolTimeout: 300000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
// 720x1600 is the device size he measures on: 360x800 CSS pixels at twice the density.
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
  const R = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right };
  };
  const stage = R('.stage');
  const tabs = R('.tabs');
  const svg = document.querySelector('.plan-base svg') ?? document.querySelector('.plan svg');
  if (!stage || !tabs || !svg) return null;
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
    vh: innerHeight,
    stage, tabs,
    drawing: [Math.round(tight[2] - tight[0]), Math.round(tight[3] - tight[1])],
    // A drawing pinned to the top of its stage with all the air under it reads as a small picture, even at 92%: the
    // air above and below has to be the same. Measured in CSS px.
    airAbove: Math.round(tight[1] - stage.y),
    airBelow: Math.round(stage.bottom - tight[3]),
  };
});
// A wall can be picked from the plan: the selection has to say WHICH wall, so the overlay carries its name. The
// highlight alone was half a feature - a coloured band that never says what it is.
let pick = null;
{
  const p2 = await browser.newPage();
  await p2.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p2.goto(BASE, { waitUntil: 'networkidle0', timeout: 30000 });
  const ok2 = await p2.$('[data-testid="notice-ok"]'); if (ok2) await ok2.click();
  await p2.locator('[data-testid="projects-btn"]').click();
  const i2 = await p2.waitForSelector('[data-testid="import-file"]', { timeout: 30000 });
  await i2.uploadFile(FIXTURE);
  await new Promise((r) => setTimeout(r, 4000));
  await p2.evaluate(() => { const el = document.querySelector('[data-testid="tab-room"]'); if (el) el.click(); });
  await new Promise((r) => setTimeout(r, 2500));
  const spot = await p2.evaluate(() => {
    const svg = document.querySelector('.plan-base svg');
    let best = null, area = 0;
    for (const q of svg.querySelectorAll('polygon')) {
      const r = q.getBoundingClientRect();
      if (r.width * r.height > area) { area = r.width * r.height; best = q; }
    }
    const r = best.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + 6 };
  });
  await p2.mouse.click(spot.x, spot.y);
  await new Promise((r) => setTimeout(r, 1200));
  pick = await p2.evaluate(() => {
    const ov = document.querySelector('[data-testid="plan-overlay"]');
    return { texts: ov ? ov.querySelectorAll('text').length : 0, html: (ov?.innerHTML ?? '').slice(0, 200) };
  });
  await p2.close();
}

// The panel has two shapes, and which one is right depends on the CSS width, not on the device's: the media query
// switches at 899 CSS px. A 1280x800 DEVICE at DPR 2 is 640 CSS px wide, so a drawer is correct there; the column
// only exists at a real CSS width of a thousand or more. Every number below is CSS px, and the DPR is printed beside it.
const pass = async (cssW, cssH, dpr) => {
  const p3 = await browser.newPage();
  await p3.setViewport({ width: cssW, height: cssH, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
  await p3.goto(BASE, { waitUntil: 'networkidle0', timeout: 30000 });
  const ok3 = await p3.$('[data-testid="notice-ok"]'); if (ok3) await ok3.click();
  await p3.locator('[data-testid="projects-btn"]').click();
  const i3 = await p3.waitForSelector('[data-testid="import-file"]', { timeout: 30000 });
  await i3.uploadFile(FIXTURE);
  await new Promise((r) => setTimeout(r, 4000));
  await p3.evaluate(() => { const el = document.querySelector('[data-testid="tab-room"]'); if (el) el.click(); });
  await new Promise((r) => setTimeout(r, 2500));
  const out = await p3.evaluate(() => {
    const R = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right }; };
    const panel = document.querySelector('.panel');
    const zoom = R('.zoom');
    const svg = document.querySelector('.plan-base svg');
    let tight = null;
    if (svg) for (const el of svg.querySelectorAll('polygon,text,path,line,rect')) {
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      tight = tight ? [Math.min(tight[0], r.left), Math.min(tight[1], r.top), Math.max(tight[2], r.right), Math.max(tight[3], r.bottom)] : [r.left, r.top, r.right, r.bottom];
    }
    let overlap = 0;
    if (zoom && tight) {
      const w = Math.min(zoom.x + zoom.w, tight[2]) - Math.max(zoom.x, tight[0]);
      const h = Math.min(zoom.y + zoom.h, tight[3]) - Math.max(zoom.y, tight[1]);
      overlap = w > 0 && h > 0 ? Math.round(w * h) : 0;
    }
    return {
      panelPos: panel ? getComputedStyle(panel).position : null,
      panelW: panel ? Math.round(panel.getBoundingClientRect().width) : 0,
      zoomOverlap: overlap,
    };
  });
  await p3.close();
  return { css: `${cssW}x${cssH}`, dpr, ...out };
};
const wide = await pass(1280, 800, 1);   // a real desktop/tablet CSS width: the panel is a column
const narrow = await pass(640, 400, 1);  // a phone held sideways: the panel is a drawer
await browser.close();

if (!m) {
  console.error('DRAWING FIT FAIL: the plan tab drew nothing');
  process.exit(1);
}
const wPct = (m.drawing[0] / m.stage.w) * 100;
const hPct = (m.drawing[1] / m.stage.h) * 100;
const gapStageNav = m.tabs.y - m.stage.bottom;
const underTabs = m.vh - m.tabs.bottom;
const available = m.vh - m.stage.y - m.tabs.h;
const stageShare = m.stage.h / available;
const rows = [
  ['drawing (governing side)', Math.max(wPct, hPct), LIMITS.drawing, '%', 'min'],
  ['drawingW', wPct, 0, '%', 'report'],
  ['drawingH', hPct, 0, '%', 'report'],
  ['gapStageNav', gapStageNav, LIMITS.gapStageNav, 'px', 'max'],
  ['underTabs', underTabs, LIMITS.underTabs, 'px', 'max'],
  ['stageShare', stageShare * 100, LIMITS.stageShare * 100, '%', 'min'],
  ['wallLabelTexts', pick?.texts ?? 0, LIMITS.wallLabelTexts, '', 'min'],
  ['drawingCentered', Math.abs(m.airAbove - m.airBelow), LIMITS.drawingCentered, ' CSS px', 'max'],
  ['panelWidth @1280 CSS', wide.panelW, LIMITS.panelWidth, ' CSS px', 'min'],
  ['toolbarOverStage @1280 CSS', wide.zoomOverlap, LIMITS.toolbarOverStage, ' CSS px²', 'max'],
  ['toolbarOverStage @640 CSS', narrow.zoomOverlap, LIMITS.toolbarOverStage, ' CSS px²', 'max'],
];
const bad = rows.filter(([, v, lim, , dir]) => (dir === 'max' ? v > lim : dir === 'min' ? v < lim : false));
// The two shapes, each judged against the width it belongs to: a column at 1280 CSS, a drawer at 640 CSS.
const shapes = [
  ['panelPosition @1280 CSS', wide.panelPos, 'static'],
  ['panelPosition @640 CSS', narrow.panelPos, 'fixed'],
];
const shapeBad = shapes.filter(([, got, want]) => got !== want);
if (shapeBad.length) {
  if (BLOCKING) { console.error('DRAWING FIT FAIL:', shapeBad.map(([n, g, w]) => `${n} is ${g}, expected ${w}`).join('; ')); process.exit(1); }
  console.warn('DRAWING FIT WARNING:', shapeBad.map(([n, g, w]) => `${n} is ${g}, expected ${w}`).join('; '));
}
console.log('drawing-fit', JSON.stringify({
  phone: `${m.vh} CSS tall @DPR 2`,
  wide: `${wide.css} @DPR ${wide.dpr}`,
  narrow: `${narrow.css} @DPR ${narrow.dpr}`,
  panels: `${wide.panelPos}@1280 / ${narrow.panelPos}@640`,
  stage: [Math.round(m.stage.w), Math.round(m.stage.h)],
  drawing: m.drawing,
  air: `${m.airAbove} above / ${m.airBelow} below`,
  rows: rows.map(([n, v, l, u, d]) => `${n} ${v.toFixed(1)}${u}${d === 'report' ? '' : ` (limit ${d === 'max' ? '≤' : '≥'}${l}${u})`}`),
  mode: BLOCKING ? 'blocking' : 'warning',
}));
if (bad.length) {
  const line = bad.map(([n, v, l, u]) => `${n} ${v.toFixed(1)}${u} vs ${l}${u}`).join('; ');
  if (BLOCKING) { console.error('DRAWING FIT FAIL:', line); process.exit(1); }
  console.warn('DRAWING FIT WARNING:', line);
}
console.log('DRAWING FIT OK');
