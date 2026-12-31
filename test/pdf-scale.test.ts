import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildPdf, fit, MM_PER_POINT } from '../src/export/pdf';
import { pageOf, fitPage } from '../src/export/sheet';
import { elevationSvg, pickScale } from '../src/render2d/elevationSvg';
import { planSvg } from '../src/render2d/planSvg';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { migrateProject } from '../src/model/project';
import { wallFrames } from '../src/core/room';

/**
 * A sheet that prints at 1:50 has to measure 1:50 on paper.
 *
 * The PDF writer kept a 22 pt printer margin on every page, including the pages the sheet sized for itself from its
 * own scale. That margin shrank the drawing by the same fraction: on his own kitchen a 1:50 elevation printed at
 * 1:53, so a workshop measuring 1000 mm off the paper got 943 mm. These checks read the page the way a ruler would.
 */
const fixture = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
const project = migrateProject(fixture);
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

const viewBoxOf = (svg: string): { x: number; y: number; w: number; h: number } => {
  const m = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  assert.ok(m, 'svg has no viewBox');
  return { x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]) };
};

/** The image placement a PDF page actually carries, in points. */
const placementOf = (bytes: Uint8Array): { w: number; h: number; x: number; y: number } => {
  const text = new TextDecoder('latin1').decode(bytes);
  const m = /q (-?[\d.]+) 0 0 (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) cm \/Im0 Do Q/.exec(text);
  assert.ok(m, 'no image placement in the page');
  return { w: Number(m[1]), h: Number(m[2]), x: Number(m[3]), y: Number(m[4]) };
};

test('a page the sheet sizes for itself is filled edge to edge, with no printer margin', () => {
  // A4 landscape, no scale stated: the printer margin stays, because the sheet does not claim a scale.
  const a4 = placementOf(buildPdf([{ jpeg, width: 2400, height: 1500 }]));
  assert.ok(a4.w < 842, `the A4 image keeps its margin (${a4.w})`);

  // A scaled page: the page size came from the drawing and its scale, so the drawing reaches the page edge.
  const scaled = placementOf(buildPdf([{ jpeg, width: 2400, height: 1500, pageW: 1190, pageH: 842 }]));
  assert.ok(Math.abs(scaled.w - 1190) < 0.01, `a 1:50 page is filled: ${scaled.w} of 1190 pt`);
  assert.ok(Math.abs(scaled.x) < 0.01, 'and starts at the page edge');
});

test('1000 mm on an elevation prints as 1000 mm at the scale the sheet states', () => {
  const svg = elevationSvg(project, 0, { date: new Date('2026-12-28T00:00:00Z') });
  const page = pageOf(svg);
  assert.ok(page, 'the elevation page must state its size');
  const scale = Number(/data-scale="(\d+)"/.exec(svg)![1]);
  const vb = viewBoxOf(svg);
  // The same raster the export makes: 2400 px wide, the drawing's own aspect ratio.
  const w = 2400, h = Math.floor((vb.h * w) / vb.w); // the export rounds the pixel size down
  const box = fit(w, h, page!.pageW, page!.pageH, 0);
  const printedMmPerDrawingMm = (box.w * MM_PER_POINT) / vb.w;
  assert.ok(Math.abs(printedMmPerDrawingMm - 1 / scale) < 1e-6, `1 mm of drawing is ${printedMmPerDrawingMm} mm of paper at 1:${scale}`);
  assert.ok(Math.abs(1000 * printedMmPerDrawingMm - 1000 / scale) < 0.01, 'a 1000 mm span measures 1000/scale mm on paper');
});

test('the plan page is a drawing too: it states its scale and is sized to it', () => {
  const plain = planSvg(project, { fontScale: 2, legend: true });
  assert.equal(/data-scale="/.exec(plain), null, 'the screen drawing carries no print scale');

  const vb = viewBoxOf(plain);
  const scale = pickScale(vb.w, vb.h);
  const svg = planSvg(project, { fontScale: 2, legend: true, scale });
  assert.ok(svg.includes(`data-scale="${scale}"`), 'the plan states its scale');
  assert.ok(/data-scale="\d+"/.test(svg), 'the plan states its scale');
  assert.ok(!svg.includes('مقياس المسقط'), 'the frame prints the scale, not the drawing');
  assert.ok(svg.includes('data-kind="sheet-scale"'));

  const width = /width="([\d.]+)mm"/.exec(svg);
  const height = /height="([\d.]+)mm"/.exec(svg);
  assert.ok(width && height, 'the plan page is measured in millimetres');
  assert.ok(Math.abs(Number(width![1]) * scale - vb.w) <= scale / 10 + 0.5, 'the printed width agrees with the scale');
  assert.ok(Math.abs(Number(height![1]) * scale - vb.h) <= scale / 10 + 0.5, 'the printed height agrees with the scale');

  const page = pageOf(svg);
  assert.ok(page, 'the plan page gets its own PDF page size');
  const printedMm = page!.pageW * MM_PER_POINT;
  assert.ok(Math.abs(printedMm - vb.w / scale) < 0.5, `the plan page is ${printedMm} mm wide, the drawing says ${vb.w / scale}`);
});

test('the plan fits one A3 sheet at the scale it picks', () => {
  const vb = viewBoxOf(planSvg(project, { fontScale: 2, legend: true }));
  const scale = pickScale(vb.w, vb.h);
  assert.ok(vb.w / scale <= 400.01 && vb.h / scale <= 277.01, `the plan prints ${vb.w / scale} x ${vb.h / scale} mm`);
});

test('every sheet prints at 1:50 — 1000 mm on the floor is 20 mm on the paper', () => {
  // His decision: the sheet's scale is 1:50 and it is printed on the sheet. The scale used to be picked from the
  // largest standard scale that fit an A3 box, so the same kitchen came out at 1:40 on one page and 1:50 on the next
  // and a workshop measuring with a rule read a different number on every sheet.
  const mmPerPt = 25.4 / 72;
  const widthMm = (svg: string): number => Number(/viewBox="[^"]*? ([\d.]+) [\d.]+"/.exec(svg)![1]);
  const measure = (name: string, svg: string): void => {
    const page = pageOf(svg);
    assert.ok(page, `${name} declares its own scale`);
    const printedMm = page!.pageW * mmPerPt;
    const ratio = widthMm(svg) / printedMm;
    assert.ok(Math.abs(ratio - 50) < 0.01, `${name} prints at 1:${ratio.toFixed(2)}`);
    assert.ok(Math.abs(1000 / ratio - 20) < 0.01, `${name}: 1000 mm prints as ${(1000 / ratio).toFixed(2)} mm`);
  };
  measure('the plan', planSvg(project, { fontScale: 2, legend: true, scale: 50 }));
  for (const f of wallFrames(project.room)) measure(`wall ${f.index}`, elevationSvg(project, f.index, { fontScale: 2 }));
});

/**
 * The page states one scale, and it is the one it is drawn at.
 *
 * The page carried `data-scale="10"` - paper tenths per millimetre - while the drawing inside it was placed at 1:7.5 and
 * the footer printed «1:7.5». A workshop that trusted the attribute would be 31% out on every piece it measured. This
 * reads the transform the drawing was actually placed with and holds the page's own numbers to it.
 */
test('the scale the page states is the scale it is placed at, on every detail page', async () => {
  const dir = new URL('./fixtures/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.kcad.json'))) {
    const pr = migrateProject(JSON.parse(readFileSync(join(dir.pathname, f), 'utf8')));
    for (const u of pr.units) {
      const d = unitDetailSvg(pr, u.id);
      if (d) await checkDetailPage(d, `${f} · ${u.id}`);
    }
  }
});

async function checkDetailPage(drawing: string, name: string): Promise<void> {
  const unitPerMm = Number(/data-unit-per-mm="([\d.]+)"/.exec(drawing)![1]);
  const svg = await fitPage(drawing, 'تفصيل وحدة');
  // the one scale the page states - `data-scale`, and 0 means it states none
  const printed = Number(/data-scale="([\d.]+)"/.exec(svg)![1]);
  const placed = Number(/scale\(([\d.]+)\)/.exec(svg)![1]);
  // the drawing is placed at `placed` paper tenths per drawing unit: a millimetre of paper is 1/placed*10 units
  const unitsPerPaperMm = 10 / placed;
  const realMmPerPaperMm = unitsPerPaperMm / unitPerMm;
  assert.ok(
    Math.abs(realMmPerPaperMm - printed) < 0.01,
    `${name}: placed at 1:${realMmPerPaperMm.toFixed(2)}, stated 1:${printed}`,
  );
}
