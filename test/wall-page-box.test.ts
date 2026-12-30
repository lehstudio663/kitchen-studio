import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createProject } from '../src/model/project';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { dropGroup, fitPage, headerFields, wallPageSvg } from '../src/export/sheet';
import { wallFrames } from '../src/core/room';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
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
    assert.deepEqual(viewBoxOf(page), viewBoxOf(drawing), `wall ${f.index}: the page's box is the drawing's box`);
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
  // A4 landscape: 2970 x 2100 tenths, 8 mm margin, 15 mm heading band, 17 mm footer.
  const paperW = 2970, paperH = 2100, pad = 80, head = 150, foot = 170;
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
