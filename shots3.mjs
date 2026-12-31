import puppeteer from 'puppeteer-core';
const BASE = 'http://127.0.0.1:8234/';
const OUT = '/downloads/shots';
const FIXTURE = '/workspace/ks-paper/test/fixtures/user-kitchen-4100x3600.kcad.json';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, protocolTimeout: 300000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 30000 });
await page.evaluate(() => { const b = document.querySelector('[data-testid="notice-ok"]'); if (b) b.click(); });
await page.locator('[data-testid="projects-btn"]').click();
const input = await page.waitForSelector('[data-testid="import-file"]', { timeout: 30000 });
await input.uploadFile(FIXTURE);
await new Promise(r => setTimeout(r, 4500));
const tapTestId = async (id) => {
  const box = await page.evaluate((i) => { const b = document.querySelector(`[data-testid="${i}"]`); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, id);
  if (!box) return false;
  try { await page.touchscreen.tap(box.x, box.y); } catch { return false; }
  await new Promise(r => setTimeout(r, 1400));
  return true;
};
await tapTestId('tab-room');
const floats = await page.evaluate(() => {
  const st = document.querySelector('.stage')?.getBoundingClientRect();
  const out = [];
  for (const el of document.querySelectorAll('button,[role="button"]')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || !st) continue;
    const ov = Math.min(r.right, st.right) - Math.max(r.left, st.left);
    const oh = Math.min(r.bottom, st.bottom) - Math.max(r.top, st.top);
    if (ov > 0 && oh > 0) out.push({ id: el.getAttribute('data-testid'), cls: el.className, t: (el.innerText || '').trim().slice(0, 14), area: Math.round(ov * oh) });
  }
  return out;
});
const cardOf = () => page.evaluate(() => {
  const c = document.querySelector('[data-testid="unit-card"]');
  const s = document.querySelector('[data-testid="unit-summary"]');
  const r = c ? c.getBoundingClientRect() : null;
  return { visible: !!r && r.height > 0, box: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null, summary: s ? s.innerText.replace(/\n+/g, ' | ').slice(0, 140) : null };
});
// the plan's own extent, so the taps land on the drawing
const planBox = await page.evaluate(() => { const s = document.querySelector('.plan-base svg') ?? document.querySelector('.plan svg'); const r = s.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
let card = null, hit = null;
outer:
for (const fy of [0.12, 0.2, 0.3, 0.42, 0.55, 0.68, 0.8]) {
  for (const fx of [0.1, 0.2, 0.3, 0.45, 0.6, 0.75, 0.9]) {
    const x = planBox.x + planBox.w * fx, y = planBox.y + planBox.h * fy;
    await page.touchscreen.tap(x, y);
    await new Promise(r => setTimeout(r, 700));
    const c = await cardOf();
    if (c.visible) { card = c; hit = [Math.round(x), Math.round(y)]; break outer; }
  }
}
await page.screenshot({ path: `${OUT}/E1-plan-card.png` });
// the clean shot: the same page with the floating buttons hidden
await page.evaluate(() => {
  for (const el of document.querySelectorAll('button,[role="button"]')) {
    const st = document.querySelector('.stage')?.getBoundingClientRect();
    if (!st) continue;
    const r = el.getBoundingClientRect();
    const ov = Math.min(r.right, st.right) - Math.max(r.left, st.left);
    const oh = Math.min(r.bottom, st.bottom) - Math.max(r.top, st.top);
    if (ov > 0 && oh > 0) el.style.visibility = 'hidden';
  }
});
await new Promise(r => setTimeout(r, 400));
await page.screenshot({ path: `${OUT}/E2-plan-clean.png` });
console.log(JSON.stringify({ floats, planBox, card, hit }, null, 1));
await browser.close();
