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
  await new Promise(r => setTimeout(r, 1500));
  return true;
};
await tapTestId('tab-room');
// what floats over the stage?
const floats = await page.evaluate(() => {
  const st = document.querySelector('.stage')?.getBoundingClientRect();
  if (!st) return [];
  const out = [];
  for (const el of document.querySelectorAll('button,[role="button"]')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const ov = Math.min(r.right, st.right) - Math.max(r.left, st.left);
    const oh = Math.min(r.bottom, st.bottom) - Math.max(r.top, st.top);
    if (ov > 0 && oh > 0) out.push({ id: el.getAttribute('data-testid'), cls: el.className, t: (el.innerText || '').trim().slice(0, 12), ov: Math.round(ov * oh) });
  }
  return out;
});
const units = await page.evaluate(() => {
  const els = [...document.querySelectorAll('.plan-base svg [data-unit], .plan svg [data-unit]')];
  return els.slice(0, 6).map((el) => { const r = el.getBoundingClientRect(); return { tag: el.tagName, id: el.getAttribute('data-unit'), x: r.x + r.width / 2, y: r.y + r.height / 2, w: Math.round(r.width), h: Math.round(r.height) }; });
});
await page.screenshot({ path: `${OUT}/D1-plan-asis.png` });
// select a unit by tapping it
let card = null;
for (const u of units) {
  if (u.w < 6 || u.h < 6) continue;
  await page.touchscreen.tap(u.x, u.y);
  await new Promise(r => setTimeout(r, 1200));
  card = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="unit-card"]');
    const s = document.querySelector('[data-testid="unit-summary"]');
    const r = c ? c.getBoundingClientRect() : null;
    return { visible: !!r && r.height > 0, box: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null, summary: s ? s.innerText.replace(/\n+/g, ' | ').slice(0, 120) : null };
  });
  if (card.visible) break;
}
await page.screenshot({ path: `${OUT}/D2-plan-card.png` });
console.log(JSON.stringify({ floats, units: units.slice(0, 3), card }, null, 1));
await browser.close();
