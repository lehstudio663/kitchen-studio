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
const LIMITS = { drawingShare: 90, gapStageNav: 8, underTabs: 8, stageShare: 0.95, drawing: LIMIT, wallLabelTexts: 1, panelWidth: 360, toolbarOverStage: 0, drawingCentered: 24, cardOverStage: 0, bandHeight: 120, drawingArea: 45, bandOverDrawing: 0, cardOverPanel: 0, drawerOverTabs: 0 };

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true, protocolTimeout: 300000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
/** A JS .click() fires through a button that is covered, so every other check here reads a covered control as working.
 * That is how a drawer sitting on the tab bar shipped: 19 of 19 rows green while nothing on the phone could be tapped.
 * These two checks use a real touch, and elementFromPoint is asked which element is actually on top. */
/** The ink of a screenshot, in CSS px. getBoundingClientRect cannot see a clip: a drawing that runs under the panel or
 * off the screen still counts its full box, which is how a 67% drawing read as 92%. The pixels are the judge. */
async function pixelInk(p, clip, dpr) {
  const b64 = await p.screenshot({ encoding: 'base64', clip });
  return p.evaluate(async ({ b64, dpr }) => {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const ins = 4;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = ins; y < c.height - ins; y++) for (let x = ins; x < c.width - ins; x++) {
      const i = (y * c.width + x) * 4;
      if (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2] < 160) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) return null;
    return { w: (x1 - x0 + 1) / dpr, h: (y1 - y0 + 1) / dpr, cx: (x0 + x1) / 2 / dpr, cy: (y0 + y1) / 2 / dpr };
  }, { b64, dpr });
}
const noticeRuns = [];
async function tapNotice(p) {
  await p.waitForSelector('[data-testid="notice-ok"]', { timeout: 3000 }).catch(() => null);
  const st = await p.evaluate(() => {
    const o = document.querySelector('[data-testid="notice-ok"]');
    if (!o) return { present: false };
    const r = o.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return { present: true, cx, cy, reachable: !!hit && (hit === o || o.contains(hit)), coveredBy: hit ? `${hit.className || ''}|${hit.tagName}` : null };
  });
  let dismissed = null;
  if (st.present) {
    try { await p.touchscreen.tap(st.cx, st.cy); } catch { /* a tap off the viewport throws */ }
    await new Promise((r) => setTimeout(r, 500));
    dismissed = !(await p.evaluate(() => !!document.querySelector('[data-testid="notice-ok"]')));
    if (!dismissed) await p.evaluate(() => { const o = document.querySelector('[data-testid="notice-ok"]'); if (o) o.click(); });
  }
  const rec = { ...st, dismissed };
  noticeRuns.push(rec);
  return rec;
}
async function tapTabs(p) {
  const list = await p.evaluate(() => [...document.querySelectorAll('.tabs button')].map((b) => {
    const r = b.getBoundingClientRect();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    return { id: b.getAttribute('data-testid'), cx, cy, self: !!hit && (hit === b || b.contains(hit)), coveredBy: hit ? `${hit.className || ''}|${hit.tagName}` : 'none' };
  }));
  let okCount = 0;
  const detail = [];
  for (const t of list) {
    // Move the active tab OFF the target first, or the target's own tap proves nothing.
    const other = list.find((x) => x.id !== t.id);
    await p.evaluate((id) => { const b = document.querySelector(`[data-testid="${id}"]`); if (b) b.click(); }, other.id);
    await new Promise((r) => setTimeout(r, 300));
    try { await p.touchscreen.tap(t.cx, t.cy); } catch { /* off-viewport */ }
    await new Promise((r) => setTimeout(r, 450));
    const active = await p.evaluate(() => [...document.querySelectorAll('.tabs button')].find((b) => b.classList.contains('on'))?.getAttribute('data-testid'));
    const changed = active === t.id;
    if (changed) okCount += 1;
    detail.push(`${t.id}${changed ? '' : ` ✗${t.self ? '' : ` covered by ${t.coveredBy}`}`}`);
  }
  return { okCount, total: list.length, detail };
}
async function unreachableControls(p) {
  return p.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('button, input, select, textarea, a[href], [role="button"]')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (hit && (hit === el || el.contains(hit))) continue;
      out.push(`${el.getAttribute('data-testid') || el.tagName} ← ${hit ? `${hit.className || ''}|${hit.tagName}` : 'none'}`);
    }
    return out;
  });
}
const page = await browser.newPage();
// 720x1600 is the device size he measures on: 360x800 CSS pixels at twice the density.
await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 30000 });
// Is the notice's own OK reachable by a finger? Its button sits at the bottom of the screen, and a drawer parked over
// the tab bar covers it - which is a real user-facing failure, not a test problem. Measured, then dismissed in-page.
const noticeHit = await page.evaluate(() => {
  const btn = document.querySelector('[data-testid="notice-ok"]');
  if (!btn) return 'no notice';
  const r = btn.getBoundingClientRect();
  const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return btn.contains(at) || at === btn ? 'reachable' : `covered by ${at?.tagName}.${(at?.className || '').toString().split(' ')[0]}`;
});
await page.evaluate(() => { const b = document.querySelector('[data-testid="notice-ok"]'); if (b) b.click(); });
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
    // The strip at the bottom of the stage that carries the wall bands, the unit card and the buttons. It must not
    // eat the screen: 120 CSS px is the owner's ceiling.
    bandHeight: (() => { const el = document.querySelector('[data-testid="plan-info"]'); return el ? Math.round(el.getBoundingClientRect().height) : 0; })(),
    drawerOverTabs: (() => {
      const panel = document.querySelector('.panel');
      const tabs = document.querySelector('.tabs');
      if (!panel || !tabs) return 0;
      const a = panel.getBoundingClientRect(), b = tabs.getBoundingClientRect();
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      return w > 0 && h > 0 ? Math.round(w * h) : 0;
    })(),
    bandOverDrawing: (() => {
      const el = document.querySelector('[data-testid="plan-info"]');
      if (!el || !tight) return 0;
      const r = el.getBoundingClientRect();
      const w = Math.min(r.right, tight[2]) - Math.max(r.left, tight[0]);
      const h = Math.min(r.bottom, tight[3]) - Math.max(r.top, tight[1]);
      return w > 0 && h > 0 ? Math.round(w * h) : 0;
    })(),
  };
});
const tabs = await tapTabs(page);
const blocked = await unreachableControls(page);
// A wall can be picked from the plan: the selection has to say WHICH wall, so the overlay carries its name. The
// highlight alone was half a feature - a coloured band that never says what it is.
let pick = null;
{
  const p2 = await browser.newPage();
  await p2.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p2.goto(BASE, { waitUntil: 'networkidle0', timeout: 30000 });
  await tapNotice(p2);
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
  // The unit card: it has to be ON THE SCREEN and it has to stay off the drawing. A card parked in a closed drawer
  // is a card nobody sees; a card floating over the plan hides the corner it is describing.
  const unitSpot = await p2.evaluate(() => {
    const svg = document.querySelector('.plan-base svg');
    const polys = [...svg.querySelectorAll('polygon')].map((q) => q.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height);
    const room = polys[0];
    return { x: room.left + room.width * 0.5, y: room.top + 30 };
  });
  await p2.mouse.click(unitSpot.x, unitSpot.y);
  await new Promise((r) => setTimeout(r, 1000));
  pick = await p2.evaluate(() => {
    const ov = document.querySelector('[data-testid="plan-overlay"]');
    const card = document.querySelector('.card');
    const stage = document.querySelector('.stage')?.getBoundingClientRect();
    const box = card ? card.getBoundingClientRect() : null;
    const visible = !!box && box.width > 8 && box.height > 8 && box.top < innerHeight && box.bottom > 0;
    let over = 0;
    if (box && stage) {
      const w = Math.min(box.right, stage.right) - Math.max(box.left, stage.left);
      const h = Math.min(box.bottom, stage.bottom) - Math.max(box.top, stage.top);
      over = w > 0 && h > 0 ? Math.round(w * h) : 0;
    }
    const panelEl = document.querySelector('.panel');
    const cardEl = document.querySelector('.card');
    let overPanel = 0;
    if (panelEl && cardEl) {
      const a = panelEl.getBoundingClientRect(), b = cardEl.getBoundingClientRect();
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      overPanel = w > 0 && h > 0 ? Math.round(w * h) : 0;
    }
    return {
      cardOverPanel: overPanel,
      texts: ov ? ov.querySelectorAll('text').length : 0,
      // The unit card lives inside the plan strip ([data-testid=plan-info]): it is open when the strip carries the
      // dimensions row. A card parked in the closed drawer is not a visible card.
      cardVisible: !!document.querySelector('[data-testid="plan-info"] .pi-dims') || visible,
      cardBox: box ? [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)] : null,
      cardOverStage: over,
      bandElements: document.querySelectorAll('.band, [class*="band"]:not(.stage), [data-testid*="band"]').length,
    };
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
  await tapNotice(p3);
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
    const st = R('.stage');
    // The DOM box is clipped to the stage before it is used: anything under the panel or past the edge is not visible.
    if (tight && st) {
      tight = [Math.max(tight[0], st.x), Math.max(tight[1], st.y), Math.min(tight[2], st.right), Math.min(tight[3], st.b)];
      if (tight[2] <= tight[0] || tight[3] <= tight[1]) tight = null;
    }
    // The owner's rule: the drawing is as large as it can be, so the GOVERNING side is the one measured. A wide plan on
    // a tall stage can never fill both sides, and averaging them hid a stage that was 83% tall but 49% filled.
    const share = tight && st ? Math.round(Math.max((tight[2] - tight[0]) / st.w, (tight[3] - tight[1]) / st.h) * 1000) / 10 : 0;
    // A dead black column beside the stage is not a layout, it is a hole. Sampled where nothing can be a control.
    let blankHits = 0, blankTotal = 0;
    if (st && st.x > 20) {
      for (let x = 4; x < st.x - 4; x += 20) for (let y = st.y + 4; y < st.b - 4; y += 20) {
        blankTotal += 1;
        const e = document.elementFromPoint(x, y);
        if (!e || e === document.body || e === document.documentElement || (e.classList && e.classList.contains('app'))) blankHits += 1;
      }
    }
    return {
      panelPos: panel ? getComputedStyle(panel).position : null,
      panelW: panel ? Math.round(panel.getBoundingClientRect().width) : 0,
      zoomOverlap: overlap,
      drawArea: tight ? Math.round(((tight[2] - tight[0]) / innerWidth) * 1000) / 10 : 0,
      share,
      panelBlank: blankTotal > 0 ? blankHits / blankTotal > 0.8 : false,
    };
  });
  const toggle = await p3.evaluate(() => { const e = document.querySelector('[data-testid="panel-toggle"]'); if (!e) return null; const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { x: r.x + r.width / 2, y: r.y + r.height / 2, self: !!hit && (hit === e || e.contains(hit)) }; });
  let drawerOpened = null, drawerClosed = null;
  if (toggle) {
    await p3.touchscreen.tap(toggle.x, toggle.y);
    await new Promise((r) => setTimeout(r, 700));
    drawerOpened = await p3.evaluate(() => document.querySelector('.panel').getBoundingClientRect().y < innerHeight - 120);
    // 0089b takes `panel-toggle` out of the DOM while the sheet is open, so the way back is the sheet's own close
    // button in the panel header. Asking only for the toggle returned null and the run died on it.
    const t2 = await p3.evaluate(() => {
      const e = document.querySelector('[data-testid="panel-toggle"]') || document.querySelector('[data-testid="sheet-close"]');
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    if (t2) {
      await p3.touchscreen.tap(t2.x, t2.y);
      await new Promise((r) => setTimeout(r, 700));
      drawerClosed = await p3.evaluate(() => document.querySelector('.panel').getBoundingClientRect().y >= innerHeight - 120);
    }
  }
  // The share the owner judges on: the drawing's ink against the stage, read from a screenshot.
  await p3.evaluate(() => { for (const e of document.querySelectorAll('.stage button:not([data-testid="panel-toggle"]), .stage .plan-info, .stage .zoom')) e.style.visibility = 'hidden'; });
  await new Promise((r) => setTimeout(r, 250));
  const stRect = await p3.evaluate(() => { const e = document.querySelector('.stage'); const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; });
  const ink = await pixelInk(p3, { x: stRect.x, y: stRect.y, width: stRect.w, height: stRect.h }, dpr);
  const pixelShare = ink ? Math.round(Math.max(ink.w / stRect.w, ink.h / stRect.h) * 1000) / 10 : 0;
  const centreErr = ink ? [Math.round(Math.abs(ink.cx - stRect.w / 2) * 10) / 10, Math.round(Math.abs(ink.cy - stRect.h / 2) * 10) / 10] : null;
  await p3.close();
  return { css: `${cssW}x${cssH}`, dpr, toggle: !!toggle, drawerOpened, drawerClosed, pixelShare, centreErr, ink, ...out };
};
const wide = await pass(1280, 800, 1);   // a real desktop/tablet CSS width: the panel is a column
const land = await pass(800, 360, 2);    // a phone held sideways, the size his screenshot showed broken
const tall = await pass(390, 844, 2);    // the other phone he measures on
const narrow = await pass(640, 400, 1);  // the same phone at CSS scale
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
  // The owner moved the wall names into the band on purpose («حيطة 1 (الشباك) 4100»); a name on the drawing is not
  // the design any more, so the count is reported and not failed.
  ['wallLabelTexts', pick?.texts ?? 0, 0, '', 'report'],
  ['drawingCentered', Math.abs(m.airAbove - m.airBelow), LIMITS.drawingCentered, ' CSS px', 'max'],
  ['unitCardVisible', pick?.cardVisible ? 1 : 0, 1, '', 'min'],
  ['bandHeight', m.bandHeight, LIMITS.bandHeight, ' CSS px', 'max'],
  ['bandOverDrawing', m.bandOverDrawing, LIMITS.bandOverDrawing, ' CSS px²', 'max'],
  ['drawerOverTabs', m.drawerOverTabs, LIMITS.drawerOverTabs, ' CSS px²', 'max'],
  ['noticeReachable', noticeHit === 'reachable' ? 1 : 0, 1, '', 'min'],
  ['tabsTappable', tabs.okCount, tabs.total, `/${tabs.total} tabs`, 'min'],
  ...(noticeRuns.some((r) => r.present) ? [['noticeDismissable', noticeRuns.find((r) => r.present).dismissed ? 1 : 0, 1, '', 'min']] : []),
  ['unreachableControls', blocked.length, 0, '', 'max'],
  ['cardOverStage', pick?.cardOverStage ?? 0, LIMITS.cardOverStage, ' CSS px²', 'max'],
  ['cardOverPanel', pick?.cardOverPanel ?? 0, LIMITS.cardOverPanel, ' CSS px²', 'max'],
  ['drawingShare (pixel) @1280 CSS', wide.pixelShare, LIMITS.drawingShare, '%', 'min'],
  ['drawingShare (pixel) @800x360 CSS', land.pixelShare, LIMITS.drawingShare, '%', 'min'],
  ['drawingShare (pixel) @390x844 CSS', tall.pixelShare, LIMITS.drawingShare, '%', 'min'],
  ['drawingShare (DOM) @1280 CSS', wide.share, 0, '%', 'report'],
  ['panelBlank @800x360 CSS', land.panelBlank ? 1 : 0, 0, '', 'max'],
  ['drawerOpens @800x360 CSS', land.drawerOpened ? 1 : 0, 1, '', 'min'],
  ['drawerCloses @800x360 CSS', land.drawerClosed ? 1 : 0, 1, '', 'min'],
  ['panelWidth @1280 CSS', wide.panelW, LIMITS.panelWidth, ' CSS px', 'min'],
  ['drawingArea @1280 CSS', wide.drawArea, LIMITS.drawingArea, '%', 'min'],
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
  share: `pixel 1280 ${wide.pixelShare}% / 800x360 ${land.pixelShare}% / 390x844 ${tall.pixelShare}% · DOM 1280 ${wide.share}%`,
  centre: `1280 ${JSON.stringify(wide.centreErr)} · 800x360 ${JSON.stringify(land.centreErr)}`,
  stage: [Math.round(m.stage.w), Math.round(m.stage.h)],
  drawing: m.drawing,
  air: `${m.airAbove} above / ${m.airBelow} below`,
  card: pick ? { visible: pick.cardVisible, box: pick.cardBox, overStage: pick.cardOverStage, overPanel: pick.cardOverPanel } : null,
  band: `${m.bandHeight} CSS px tall, ${m.bandOverDrawing} px² over the drawing`,
  drawer: `${m.drawerOverTabs} px² over the tab bar`,
  notice: noticeHit,
  rows: rows.map(([n, v, l, u, d]) => `${n} ${Number(v ?? NaN).toFixed(1)}${u}${d === 'report' ? '' : ` (limit ${d === 'max' ? '≤' : '≥'}${l}${u})`}`),
  nullRows: rows.filter(([, v]) => typeof v !== 'number' || !isFinite(v)).map(([n, v]) => `${n}=${v}`),
  tabs: tabs.detail.join(' · '),
  blocked: blocked.slice(0, 6),
  notice: noticeRuns[0] ?? null,
  mode: BLOCKING ? 'blocking' : 'warning',
}));
if (bad.length) {
  const line = bad.map(([n, v, l, u]) => `${n} ${v.toFixed(1)}${u} vs ${l}${u}`).join('; ');
  if (BLOCKING) { console.error('DRAWING FIT FAIL:', line); process.exit(1); }
  console.warn('DRAWING FIT WARNING:', line);
}
console.log('DRAWING FIT OK');
