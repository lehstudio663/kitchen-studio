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
const tapTestId = async (id, wait = 1400) => {
  const box = await page.evaluate((i) => { const b = document.querySelector(`[data-testid="${i}"]`); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, id);
  if (!box) return false;
  try { await page.touchscreen.tap(box.x, box.y); } catch { return false; }
  await new Promise(r => setTimeout(r, wait));
  return true;
};
await tapTestId('tab-units');
await tapTestId('panel-toggle', 1500);
const panel = await page.evaluate(() => {
  const p = document.querySelector('.panel');
  const r = p ? p.getBoundingClientRect() : null;
  return { panelBox: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null,
    text: p ? p.innerText.replace(/\n+/g, ' | ').slice(0, 400) : null,
    activeTab: document.querySelector('.tabs button.on')?.getAttribute('data-testid') };
});
await page.screenshot({ path: `${OUT}/F-units-panel.png` });
console.log(JSON.stringify(panel, null, 1));
await browser.close();
