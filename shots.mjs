import puppeteer from 'puppeteer-core';
const BASE = process.env.SMOKE_URL ?? 'http://127.0.0.1:8234/';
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
await page.evaluate(() => { const el = document.querySelector('[data-testid="tab-room"]'); if (el) el.click(); });
await new Promise(r => setTimeout(r, 2500));
await page.screenshot({ path: `${OUT}/A-plan.png` });
const band = await page.evaluate(() => {
  const el = document.querySelector('[data-testid="plan-info"]');
  const c = document.querySelector('[data-testid="unit-card"]');
  return { bandText: el ? el.innerText.replace(/\n+/g, ' | ').slice(0, 300) : null, card: c ? Math.round(c.getBoundingClientRect().height) : null };
});
await page.evaluate(() => { const el = document.querySelector('[data-testid="tab-units"]'); if (el) el.click(); });
await new Promise(r => setTimeout(r, 2000));
await page.screenshot({ path: `${OUT}/B-units.png` });
await page.evaluate(() => { const el = document.querySelector('[data-testid="tab-room"]'); if (el) el.click(); });
await new Promise(r => setTimeout(r, 1200));
const add = await page.$('[data-testid="quick-add"]');
let added = false;
if (add) { await add.click(); added = true; }
await new Promise(r => setTimeout(r, 2200));
await page.screenshot({ path: `${OUT}/C-plan-card.png` });
const after = await page.evaluate(() => {
  const c = document.querySelector('[data-testid="unit-card"]');
  const s = document.querySelector('[data-testid="unit-summary"]');
  const r = c ? c.getBoundingClientRect() : null;
  return { cardVisible: !!r && r.height > 0 && r.top < innerHeight && r.bottom > 0, cardBox: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null,
    summary: s ? s.innerText.replace(/\n+/g, ' | ').slice(0, 160) : null, activeTab: document.querySelector('.tabs button.on')?.getAttribute('data-testid') };
});
console.log(JSON.stringify({ band, added, after }, null, 1));
await browser.close();
