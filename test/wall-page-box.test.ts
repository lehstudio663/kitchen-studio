import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createProject } from '../src/model/project';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { dropGroup, fitPage, headerFields, setPageHeader, wallPageSvg } from '../src/export/sheet';
import { wallFrames } from '../src/core/room';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { planSvg } from '../src/render2d/planSvg';
import { cutListSvg } from '../src/render2d/cutListSvg';
import { doorScheduleSvg } from '../src/render2d/doorScheduleSvg';
import { freeUnitsSvg } from '../src/render2d/freeUnitsSvg';
import { pointsScheduleSvg } from '../src/render2d/pointsScheduleSvg';
import { separatorsSvg } from '../src/render2d/separatorsSvg';
import { unitPositionsSvg } from '../src/render2d/unitPositionsSvg';
import type { Project } from '../src/core/types';

/**
 * «عمود المناسيب مش حاجة زيادة على الرسم — هو الرسم … فهو لازم يبقى جوّه الصندوق، والصندوق هو اللي يتوسّع.»
 *
 * The wall page was cropped with a box typed in the exporter, and the box was smaller than the drawing: the level
 * captions reached past its left edge and the total past its bottom, so the ink was cut off before it was measured.
 * The page printed a wall with no heights on it, and the fit guard — which measures ink inside the box — passed it.
 *
 * These tests hold the page to the drawing's own box, and hold the box to the drawing's own ink.
 */

const reference = (): Project => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
  return raw.project ?? raw;
};

const viewBoxOf = (svg: string): [number, number, number, number] => {
  const m = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  assert.ok(m, 'the svg declares a box');
  return [Number(m![1]), Number(m![2]), Number(m![3]), Number(m![4])];
};

test('the wall page keeps the drawing’s own box: the page and the drawing cannot disagree about where the drawing ends', () => {
  const p = reference();
  for (const f of wallFrames(p.room)) {
    const drawing = elevationSvg(p, f.index, { fontScale: 2, keyBand: 'none' });
    const page = wallPageSvg(drawing);
    // The page's box is now the box of what the page actually carries, not the drawing's declared box: the drawing
    // reserves 2700 units for a title block and lays a 1:2 profile section under itself, and this page drops both, so
    // its declared box was 2.2x taller than its own ink and every wall printed at 1:100 with room for 1:50. What has to
    // hold is that the page never claims more than the drawing and never less than its ink (the next test).
    const [px, py, pw, ph] = viewBoxOf(page);
    const [dx, dy, dw, dh] = viewBoxOf(drawing);
    assert.ok(px >= dx - 1 && py >= dy - 1, `wall ${f.index}: the page starts inside the drawing`);
    assert.ok(px + pw <= dx + dw + 1 && py + ph <= dy + dh + 1, `wall ${f.index}: the page ends inside the drawing`);
    assert.ok(pw <= dw && ph <= dh, `wall ${f.index}: the page is not larger than the drawing`);
  }
});

test('every word on the wall page sits inside its box — the level captions and the total included', () => {
  const p = reference();
  for (const f of wallFrames(p.room)) {
    const page = wallPageSvg(elevationSvg(p, f.index, { fontScale: 2, keyBand: 'none' }));
    const [vx, vy, vw, vh] = viewBoxOf(page);
    const L = Number(/data-wall-w="([\d.]+)"/.exec(page)![1]);
    // Everything that is left is inside the mirrored drawing group, where sheet x = L − drawing x.
    const texts = [...page.matchAll(/<text[^>]*\bx="(-?[\d.]+)"[^>]*\by="(-?[\d.]+)"/g)];
    assert.ok(texts.length > 10, `wall ${f.index}: the page carries its drawing`);
    for (const t of texts) {
      const sx = L - Number(t[1]);
      const sy = Number(t[2]);
      assert.ok(sx >= vx - 1 && sx <= vx + vw + 1, `wall ${f.index}: text at x ${sx.toFixed(0)} inside ${vx.toFixed(0)}..${(vx + vw).toFixed(0)}`);
      assert.ok(sy >= vy - 1 && sy <= vy + vh + 1, `wall ${f.index}: text at y ${sy.toFixed(0)} inside ${vy.toFixed(0)}..${(vy + vh).toFixed(0)}`);
    }
  }
});

test('the wall page keeps the levels, the set-out marks and the total, and drops what belongs to other pages', () => {
  const p = reference();
  const page = wallPageSvg(elevationSvg(p, 0, { fontScale: 2, keyBand: 'none' }));
  for (const kept of ['levels', 'setout', 'chain-total']) assert.match(page, new RegExp(`data-kind="${kept}"`), `the page keeps ${kept}`);
  for (const gone of ['title-block', 'elevation-unit-schedule', 'hardware', 'alu-section', 'legend-row', 'sheet-band', 'elevation-facing', 'points-note']) {
    assert.ok(!page.includes(`data-kind="${gone}"`), `the page drops ${gone}`);
  }
});

test('a group that holds groups is dropped whole, not up to its first inner close', () => {
  const svg = '<svg><g data-kind="a"><g data-kind="b"><text>1</text></g><text>2</text></g><text>3</text></svg>';
  assert.equal(dropGroup(svg, 'a'), '<svg><text>3</text></svg>');
  // A group that is not there leaves the drawing alone.
  assert.equal(dropGroup(svg, 'zz'), svg);
});

test('the header line never prints a hole where a field was dropped', () => {
  // The plan's heading already carries the project name; the rest of the line follows it, with no leading separator.
  assert.equal(headerFields('مطبخ تجربة · 2026-12-30', 'مطبخ تجربة — بورسلين'), '2026-12-30');
  // A missing client is a hole, not a field: it does not print as a dash beside the date.
  assert.equal(headerFields('— · 2026-12-30', 'المسقط العام'), '2026-12-30');
  assert.equal(headerFields('مطبخ · — · 2026-12-30', 'المسقط العام'), 'مطبخ · 2026-12-30');
  // The wall page's title carries no project name, so the whole line prints.
  assert.equal(headerFields('مطبخ · عميل · 2026-12-30', 'حيطة 1'), 'مطبخ · عميل · 2026-12-30');
  // Nothing at all is nothing: no header band, rather than a band with a separator in it.
  assert.equal(headerFields('', 'حيطة 1'), '');
});

test('the key prints in the middle of the footer, and a name never covers its own swatch', async () => {
  const p = reference();
  const keyOut: Array<[string, string]> = [];
  const drawing = elevationSvg(p, 0, { fontScale: 2, keyBand: 'none', keyOut });
  assert.ok(keyOut.length >= 2, 'the wall has a key to print');
  const page = await fitPage(wallPageSvg(drawing), 'حيطة 1', 8, keyOut);
  const keys = [...page.matchAll(/<g data-kind="page-key"><rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*\/><text x="([\d.]+)" y="([\d.]+)" text-anchor="middle"[^>]*>([^<]*)</g)];
  assert.equal(keys.length, keyOut.length, 'one swatch per key item');
  // A4 landscape: 2970 x 2100 tenths, 8 mm margin, 15 mm heading band, 25 mm footer (the status line has its own row).
  const paperW = 2970, paperH = 2100, pad = 80, head = 150, foot = 250;
  const bandTop = paperH - pad - foot;
  for (const k of keys) {
    const swX = Number(k[1]), swY = Number(k[2]), swW = Number(k[3]), swH = Number(k[4]);
    const nameX = Number(k[5]);
    // In the footer, under the drawing: not in the heading band, where it sat on the page's own title.
    assert.ok(swY > bandTop, `swatch y ${swY} is in the footer band (top ${bandTop})`);
    assert.ok(swY + swH < paperH - pad / 2, 'the swatch stays on the paper');
    assert.ok(swY > pad + head, 'the swatch is below the heading band');
    // The name sits in its own slot to the left of its swatch — never on top of it, never off the paper. The slot
    // is the same estimate the page reserves, so a name that grows past its slot fails here.
    const nameW = Math.max(44, (k[7] ?? '').length * 32 * 0.62);
    assert.ok(nameX + nameW / 2 <= swX - 11, `name ends at ${(nameX + nameW / 2).toFixed(0)}, swatch starts at ${swX}`);
    assert.ok(nameX - nameW / 2 >= pad - 1, `name starts at ${(nameX - nameW / 2).toFixed(0)}, paper margin at ${pad}`);
    assert.ok(swX >= pad, `swatch x ${swX} is inside the left margin`);
    assert.ok(swX + swW <= paperW - pad, 'the swatch is inside the right margin');
  }
  // Centred in the band: the key's own span is balanced about the paper's middle.
  const first = keys[0]!, last = keys[keys.length - 1]!;
  const left = Number(first[5]) - 40, right = Number(last[1]) + Number(last[3]);
  assert.ok(Math.abs((left + right) / 2 - paperW / 2) < 60, `key centred: ${((left + right) / 2).toFixed(0)} vs ${paperW / 2}`);
});

test('every page type draws the drawing only — the sheet line is the frame’s, once per page', () => {
  const p = reference();
  const stamp = `${p.name} · ${new Date().toISOString().slice(0, 10)}`;
  const pages: Array<[string, string]> = [
    ['plan', planSvg(p, { fontScale: 2, legend: true })],
    ['wall', elevationSvg(p, 0, { fontScale: 2 })],
    ['detail', unitDetailSvg(p, p.units[0]!.id) ?? ''],
    ['free units', freeUnitsSvg(p) ?? ''],
    ['cut list', cutListSvg(p)],
    ['doors', doorScheduleSvg(p) ?? ''],
    ['points', pointsScheduleSvg(p) ?? ''],
    ['separators', separatorsSvg(p) ?? ''],
    ['unit positions', unitPositionsSvg(p) ?? ''],
  ];
  for (const [name, svg] of pages) {
    // A page the project has nothing for prints nothing: the reference kitchen has no free-standing units.
    if (!svg) continue;
    // The stamp is the project's name and today's date, with or without a count after it. Six renderers wrote it
    // inside their own drawing under the frame's heading: the same line twice on one page, a few millimetres apart.
    assert.ok(!svg.includes(stamp), `${name}: the drawing does not repeat «${stamp}»`);
  }
});

test('no drawing repeats the line the page frame prints', () => {
  const p = reference();
  // The detail page printed «2026-12-30 · Kitchen» a second time inside its drawing box, under the frame's own
  // «تفصيل وحدة — ركنة L بضلفتين (1000×820)» and its «Kitchen · 2026-12-30». The elevation and the plan had their
  // copies removed one at a time; the detail path was the third one.
  const stampLine = new RegExp(`${p.name} · \\d{4}-\\d{2}-\\d{2}`);
  for (const u of p.units) {
    const svg = unitDetailSvg(p, u.id);
    if (!svg) continue;
    assert.ok(!stampLine.test(svg), `detail ${u.id}: the drawing does not print the sheet's own header line`);
  }
  assert.ok(!stampLine.test(elevationSvg(p, 0, { fontScale: 2 })), 'the elevation does not print it either');
});

test('the bar on the paper is the bar value over the printed scale, within 1%', async () => {
  // The bar is what anyone measures with, so a page that prints the wrong bar length makes every measurement on it
  // wrong — and the number beside it is the one thing a reader trusts without checking.
  const svgs = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4000 3000"><rect x="0" y="0" width="4000" height="3000" fill="#eee"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600"><rect x="0" y="0" width="800" height="600" fill="#eee"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20000 4000"><rect x="0" y="0" width="20000" height="4000" fill="#eee"/></svg>',
  ];
  for (const svg of svgs) {
    const page = await fitPage(svg, 'صفحة');
    const bar = /<g stroke="#111" stroke-width="4" fill="none"><line x1="([\d.]+)" y1="[\d.]+" x2="([\d.]+)"/.exec(page);
    assert.ok(bar, 'the page draws a bar');
    const scale = Number(/1:([\d.]+)/.exec(page)?.[1]);
    assert.ok(scale > 0, 'the page prints its scale');
    // The bar's own numbers, by the mark the page gives them: a size in the selector broke the moment the smallest
    // type on the sheet went from 30 tenths of a millimetre to 32.
    const labels = [...page.matchAll(/data-kind="bar-label"[^>]*>([^<]*)</g)]
      .map((m) => Number(m[1]!.replace(/[^\d]/g, '')))
      .filter((n) => n > 0);
    assert.ok(labels.length >= 2, 'the bar carries its numbers');
    const barMm = Math.max(...labels);
    const drawnMm = (Number(bar![2]) - Number(bar![1])) / 10;
    const wantMm = barMm / scale;
    assert.ok(Math.abs(drawnMm - wantMm) <= wantMm * 0.01, `bar ${drawnMm.toFixed(2)} mm for ${barMm} mm at 1:${scale} (want ${wantMm.toFixed(2)})`);
  }
});

test('the paper carries no unit word on the bar, and no bare «مم» anywhere in the footer', async () => {
  // «مم» was the smallest word on the sheet. The size its ink needed to clear the owner's 2.00 mm made it bigger than
  // the «2000» beside it - a label larger than the number it labels - so the owner's rule is that it comes off the
  // paper entirely (31 Dec): the unit is stated once in the key («الأبعاد بالملّيمتر»), the bar's numbers are
  // millimetres, and the page declares its scale. What must NOT come off with it is the bar: the room the label used
  // to need stays reserved, so no page's bar changes length and no page changes scale.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4000 3000"><rect x="0" y="0" width="4000" height="3000" fill="#eee"/></svg>';
  const page = await fitPage(svg, 'صفحة');
  assert.ok(!/data-kind="bar-unit"/.test(page), 'the bar carries no unit label');
  // A bare «مم» - the word on its own - is what printed under the bar. A dimension reading «3600 مم» is a different
  // string and stays: the sheet says its numbers in millimetres in every dimension it prints.
  assert.ok(!/>\s*مم\s*</.test(page), 'no text on the page is the word «مم» on its own');
  // The bar itself is untouched by the removal: same numbers, same length for the same scale.
  const bar = /<g stroke="#111" stroke-width="4" fill="none"><line x1="([\d.]+)" y1="[\d.]+" x2="([\d.]+)"/.exec(page);
  assert.ok(bar, 'the page still draws a bar');
  const labels = [...page.matchAll(/data-kind="bar-label"[^>]*>([^<]*)</g)].map((m) => Number(m[1]!.replace(/[^\d]/g, '')));
  assert.ok(labels.filter((n) => n > 0).length >= 2, 'the bar still carries its numbers');
  const scale = Number(/1:([\d.]+)/.exec(page)?.[1]);
  const drawnMm = (Number(bar![2]) - Number(bar![1])) / 10;
  const barMm = Math.max(...labels);
  assert.ok(Math.abs(drawnMm - barMm / scale) <= (barMm / scale) * 0.01, 'the bar is still the value over the printed scale');
  // The print note keeps its own line above the bar: removing a word must not move the words that stayed.
  // The note is written through `bidi`, which isolates its Latin run: the words are matched, not the whole string.
  const note = /<text x="[\d.]+" y="([\d.]+)"[^>]*>[^<]*اطبع/.exec(page);
  assert.ok(note, 'the page still says «اطبع 100%»');
  assert.ok(Number(note![1]) < 1900, 'the print note stays above the bar');
});

test('the drawing is laid out at the number the page prints, within 0.2%', async () => {
  // The bar and the number can both be right while the drawing between them is wrong: p33 printed 1:6.5 over a
  // drawing the gate measured at 1:6.42. The page's own transform is the geometry, so the invariant is checked there:
  // paper tenths per real millimetre, from the transform and the drawing's declared units, must be 10 over the
  // printed number.
  for (const upm of [1, 0.78, 1.333]) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900" data-unit-per-mm="${upm}"><rect x="0" y="0" width="1200" height="900" fill="#eee"/></svg>`;
    const page = await fitPage(svg, 'صفحة');
    const perMm = Number(/scale\(([\d.]+)\)/.exec(page)?.[1]);
    const printed = Number(/1:([\d.]+)/.exec(page)?.[1]);
    assert.ok(perMm > 0 && printed > 0, 'the page states its transform and its number');
    const tenthsPerRealMm = perMm * upm;
    const want = 10 / printed;
    assert.ok(Math.abs(tenthsPerRealMm - want) <= want * 0.002,
      `units ${upm}: drawing ${tenthsPerRealMm.toFixed(5)} vs printed ${want.toFixed(5)}`);
  }
});

test('every scale label on a page equals the scale the thing it labels is drawn at, within 0.2%', async () => {
  // A label is a promise about the geometry beside it. The page note says the page's own scale; a view drawn at a scale
  // of its own prints its own beside itself. Both are checked against the page's transform, which is the geometry.
  const strip = (s: string): string => s.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, '');
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4000 3000" data-unit-per-mm="0.5">'
    + '<rect x="0" y="0" width="4000" height="3000" fill="#eee"/>'
    // A section drawn at twice the drawing's own units: 0.25 mm of world per unit against the sheet's 0.5.
    + '<g data-view-mm="0.25" data-view-name="القطاع" data-view-at="100,100"><rect x="100" y="100" width="900" height="700" fill="#ddd"/></g>'
    + '</svg>';
  const page = strip(await fitPage(svg, 'صفحة'));
  const perMm = Number(/scale\(([\d.]+)\)/.exec(page)?.[1]);
  assert.ok(perMm > 0, 'the page states its transform');
  const pageNote = Number(/مقياس الصفحة: 1:([\d.]+)/.exec(page)?.[1]);
  assert.ok(pageNote > 0, 'the page prints its own scale');
  const drawnPage = 10 / (perMm * 0.5); // 0.5 units per mm: the page's own world millimetres per unit is 1/0.5
  assert.ok(Math.abs(pageNote - drawnPage) <= drawnPage * 0.002, `page note 1:${pageNote} vs drawn 1:${drawnPage.toFixed(3)}`);
  const viewLabel = Number(/القطاع — 1:([\d.]+)/.exec(page)?.[1]);
  assert.ok(viewLabel > 0, 'the section prints its own scale');
  const drawnView = (10 * 0.25) / perMm; // the view declares 0.25 mm of world per unit
  assert.ok(Math.abs(viewLabel - drawnView) <= drawnView * 0.002, `section label 1:${viewLabel} vs drawn 1:${drawnView.toFixed(3)}`);
  // A view at the page's own scale is not labelled a second time.
  const plain = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4000 3000"><rect x="0" y="0" width="4000" height="3000" fill="#eee"/>'
    // The page draws at 1 mm per unit (no data-unit-per-mm), so a view that declares 1 mm per unit shares its scale.
    + '<g data-view-mm="1" data-view-name="الواجهة" data-view-at="100,100"><rect x="100" y="100" width="900" height="700" fill="#ddd"/></g></svg>';
  const p2 = strip(await fitPage(plain, 'صفحة'));
  assert.ok(!/الواجهة — 1:/.test(p2), 'a view at the page scale is not labelled again');
});

test('no scale number on a page carries more than two decimals', async () => {
  // A client's sheet with «1:8.404» on it reads as a number nobody finished computing. Every scale is printed with at
  // most two decimals, and the drawing is laid out at the number that is printed.
  const strip = (s: string): string => s.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, '');
  for (const upm of [1, 0.78, 1.333, 0.5]) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3000 2200" data-unit-per-mm="${upm}">`
      + '<rect x="0" y="0" width="3000" height="2200" fill="#eee"/>'
      + '<g data-view-mm="0.2" data-view-name="تفصيل" data-view-at="80,80"><rect x="80" y="80" width="600" height="400" fill="#ddd"/></g></svg>';
    const page = strip(await fitPage(svg, 'صفحة'));
    for (const m of page.matchAll(/1:([\d.]+)/g)) {
      const decimals = (m[1]!.split('.')[1] ?? '').length;
      assert.ok(decimals <= 2, `«1:${m[1]}» has ${decimals} decimals`);
    }
  }
});
