import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { fitPage, pageEvidence, setPageHeader } from '../src/export/sheet';
import { preflight, ruleGroup, type SheetEvidence } from '../src/core/preflight';
import { sampleKitchen } from '../src/model/sample';

/**
 * «لو بنيتها، استهلكها. ومتغير بيتبني ويترمي بيبقى فخ.»
 *
 * The sheet's evidence was built with four constants — `meanLuma: 240`, `ink: 0.2`, `pageScale: 1`, `labels: []` — for
 * every page, and nothing read it. A check list fed those numbers is green because it is blind, and a blind green tick
 * on a sheet that goes to a workshop is worse than a red one. These tests hold the evidence to the page it describes.
 */

const strip = (s: string): string => s.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, '');

const plain = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4000 3000"><rect x="0" y="0" width="4000" height="3000" fill="#eee"/></svg>';
const small = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><rect x="0" y="0" width="800" height="600" fill="#eee"/></svg>';

test('the ink and the mean in the evidence are the raster’s own, not a constant', async () => {
  const page = await fitPage(plain, 'صفحة');
  const a = pageEvidence(page, { mean: 251.25, ink: 0.031 }, 'صفحة');
  const b = pageEvidence(page, { mean: 12.5, ink: 0.87 }, 'صفحة');
  assert.equal(a.meanLuma, 251.25);
  assert.equal(a.ink, 0.031);
  assert.equal(b.meanLuma, 12.5);
  assert.equal(b.ink, 0.87);
  // The two readings that used to be printed on every page whatever the page looked like.
  assert.notEqual(a.meanLuma, 240);
  assert.notEqual(a.ink, 0.2);
});

test('the scale in the evidence is the scale the page declares, and two pages do not read the same', async () => {
  const big = pageEvidence(await fitPage(plain, 'صفحة'), { mean: 250, ink: 0.02 }, 'صفحة');
  const tiny = pageEvidence(await fitPage(small, 'صفحة'), { mean: 250, ink: 0.02 }, 'صفحة');
  assert.ok(big.pageScale > 0 && tiny.pageScale > 0, 'each page declares a scale');
  assert.notEqual(big.pageScale, tiny.pageScale, 'a big drawing and a small one cannot print at the same scale');
  assert.ok(big.pageScale > tiny.pageScale, 'the small drawing prints larger on the paper: 1:30 is a bigger scale than 1:60');
});

test('the header line in the evidence is this page’s own, read from the page', async () => {
  setPageHeader('');
  const bare = pageEvidence(await fitPage(plain, 'صفحة'), { mean: 250, ink: 0.02 }, 'صفحة');
  assert.equal(bare.hasHeader, false, 'a page fitted without a header line has no header');
  setPageHeader('مطبخ تجربة · 2026-12-31');
  const withLine = pageEvidence(await fitPage(plain, 'صفحة'), { mean: 250, ink: 0.02 }, 'صفحة');
  assert.equal(withLine.hasHeader, true, 'a page fitted with one carries it');
  setPageHeader('');
});

test('the labels in the evidence are the numbers the page prints, not the ratios it was fitted at', async () => {
  // A section drawn at twice the drawing's own units: the page prints its own scale, and the view prints its own.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4000 3000" data-unit-per-mm="0.5">'
    + '<rect x="0" y="0" width="4000" height="3000" fill="#eee"/>'
    + '<g data-view-mm="0.25" data-view-name="القطاع" data-view-at="100,100"><rect x="100" y="100" width="900" height="700" fill="#ddd"/></g>'
    + '</svg>';
  const page = strip(await fitPage(svg, 'صفحة'));
  const ev = pageEvidence(page, { mean: 250, ink: 0.02 }, 'صفحة');
  assert.ok(ev.labels.length >= 1, 'the view at its own scale is in the evidence');
  const section = ev.labels.find((l) => l.name === 'القطاع');
  assert.ok(section, 'the section carries its name');
  assert.ok(section!.printed > 0, 'and the number the page prints beside it');
  assert.ok(Math.abs(section!.printed - section!.ratio) / section!.ratio < 0.01,
    `the number on the paper (1:${section!.printed}) is the scale it is drawn at (1:${section!.ratio.toFixed(2)})`);
});

test('the four constants the evidence used to be built from are gone from the code', () => {
  // Comments quote the old constants on purpose - they are the record of what was wrong - so the scan reads the code.
  const src = readFileSync(new URL('../src/export/sheet.ts', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  assert.ok(!/meanLuma:\s*240/.test(src), 'no page is handed a made-up mean luma');
  assert.ok(!/ink:\s*0\.2\b/.test(src), 'no page is handed a made-up ink share');
  assert.ok(!/pageScale:\s*1\b/.test(src), 'no page is handed a made-up scale');
  // A photograph has no view labels and states no scale, and it says so out loud: the one hand-written entry in the
  // file is the picture page, and it is the only place an empty label list is allowed to stand.
  for (const m of src.matchAll(/labels:\s*\[\]/g)) {
    const around = src.slice(Math.max(0, m.index - 400), m.index + 40);
    assert.ok(/image:\s*true/.test(around), 'an empty label list belongs to the picture page and to nothing else');
  }
});

test('a rule with no answer yet says when it will have one', () => {
  const rs = preflight(sampleKitchen());
  const waiting = rs.filter((r) => r.status === 'nodata' && ruleGroup(r.rule, r.status) !== 'note');
  assert.ok(waiting.length > 0, 'a project with no export behind it has rules waiting');
  for (const r of waiting) {
    assert.ok(/بيتأكد وقت التصدير|محتاج بيانات في الموديل/.test(r.messageAr),
      `rule ${r.rule} says «مش متاح» and not when: «${r.messageAr}»`);
  }
});

test('with the sheet in hand the sheet rules answer, and the key rule reads the key page', () => {
  const p = sampleKitchen();
  const page = (name: string, extra: Partial<SheetEvidence['pages'][number]> = {}): SheetEvidence['pages'][number] => ({
    name, hasHeader: true, meanLuma: 250, ink: 0.06, pageScale: 40, labels: [], ...extra,
  });
  const good: SheetEvidence = {
    pages: [page('الفهرس'), page('المسقط العام'), page('دليل الرموز'), page('واجهة حيطة 1', { wall: 0 }), page('واجهة حيطة 2', { wall: 1 })],
  };
  const answered = preflight(p, good);
  for (const n of [15, 16, 17, 22, 23, 24]) {
    const r = answered.find((x) => x.rule === n)!;
    assert.notEqual(r.status, 'nodata', `rule ${n} still says «مش متاح» with the sheet in hand: «${r.messageAr}»`);
  }
  assert.equal(answered.find((x) => x.rule === 17)!.status, 'pass', 'the key page printed, so the key rule passes');
  // A key page that came back blank is the same defect as no key at all, and it is named.
  const blankKey: SheetEvidence = { pages: good.pages.map((pg) => (pg.name === 'دليل الرموز' ? { ...pg, meanLuma: 255, ink: 0 } : pg)) };
  const r17 = preflight(p, blankKey).find((x) => x.rule === 17)!;
  assert.equal(r17.status, 'fail');
  assert.ok(r17.messageAr.includes('دليل الرموز'), 'the message names the page');
});
