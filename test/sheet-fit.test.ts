import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { planSvg } from '../src/render2d/planSvg';
import { elevationSvg, allElevations } from '../src/render2d/elevationSvg';
import { cutListSvg } from '../src/render2d/cutListSvg';
import { STANDARD_SCALES, pagePaper } from '../src/export/sheet';
import { paperFor, PAGE } from '../src/render2d/pageFill';
import type { Project } from '../src/core/types';

/**
 * A printed page may not lose its edge.
 *
 * The gate found 57 of 117 detail pages with ink on the paper edge, and a suite that only reads the declared viewBox
 * cannot see it: in Node there is no canvas, so the frame measures the declared box as the ink and everything fits.
 * These two checks are the ones that would have caught it:
 *
 * 1. every element is inside the box the page declares - the declared box IS the ink, so a stroke or a label drawn
 *    past it is ink past the paper edge;
 * 2. the box, printed at the scale the page will print at, is inside the margin the frame keeps.
 */
const box = (svg: string): { x0: number; y0: number; w: number; h: number } => {
  const m = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg)!;
  return { x0: Number(m[1]), y0: Number(m[2]), w: Number(m[3]), h: Number(m[4]) };
};

const nums = (svg: string, attr: string): number[] => {
  const out: number[] = [];
  for (const m of svg.matchAll(new RegExp(`\\s${attr}="(-?[0-9.]+)"`, 'g'))) out.push(Number(m[1]));
  return out;
};

/** Every page the sheet can print for one project, with its name. */
function pages(p: Project): Array<[string, string]> {
  const out: Array<[string, string]> = [['plan', planSvg(p, { fontScale: 2.4 })]];
  for (const e of allElevations(p)) out.push(['elevation', e]);
  const cl = cutListSvg(p);
  if (cl) out.push(['cut list', cl]);
  for (const u of p.units) {
    const d = unitDetailSvg(p, u.id);
    if (d) out.push([`detail ${u.id}`, d]);
  }
  return out;
}

test('nothing is drawn outside the box its page declares', () => {
  const files = readdirSync('test/fixtures').filter((f) => f.endsWith('.kcad.json'));
  let checked = 0;
  for (const f of files) {
    const p = JSON.parse(readFileSync(join('test/fixtures', f), 'utf8')) as Project;
    for (const [name, svg] of pages(p)) {
      const b = box(svg);
      checked += 1;
      const over: string[] = [];
      for (const attr of ['x', 'x1', 'x2', 'cx']) {
        for (const v of nums(svg, attr)) if (v < b.x0 - 0.5 || v > b.x0 + b.w + 0.5) over.push(`${attr}=${v}`);
      }
      for (const attr of ['y', 'y1', 'y2', 'cy']) {
        for (const v of nums(svg, attr)) if (v < b.y0 - 0.5 || v > b.y0 + b.h + 0.5) over.push(`${attr}=${v}`);
      }
      assert.deepEqual(over.slice(0, 5), [], `${f} · ${name}: drawn outside its own box`);
    }
  }
  assert.ok(checked > 100, `checked ${checked} pages`);
});

test('the box printed at the page\'s own scale sits inside the margin', () => {
  const files = readdirSync('test/fixtures').filter((f) => f.endsWith('.kcad.json'));
  for (const f of files) {
    const p = JSON.parse(readFileSync(join('test/fixtures', f), 'utf8')) as Project;
    for (const [name, svg] of pages(p)) {
      const b = box(svg);
      const unitPerMm = Number(/data-unit-per-mm="([\d.]+)"/.exec(svg)?.[1] ?? '1') || 1;
      const paper = paperFor({ w: b.w, h: b.h });
      const availW = paper.w - PAGE.pad * 2;
      const availH = paper.h - PAGE.pad - PAGE.head - PAGE.foot;
      const fit = Math.min(availW / b.w, availH / b.h);
      // the frame's own arithmetic: the smallest ladder step that still fits, held 2% inside the box
      const required = 10 / (fit * 0.98 * unitPerMm);
      const printed = STANDARD_SCALES.find((x) => x >= required) ?? STANDARD_SCALES[STANDARD_SCALES.length - 1]!;
      const perMm = 10 / (printed * unitPerMm);
      assert.ok(b.w * perMm <= availW + 0.5, `${f} · ${name}: ${(b.w * perMm).toFixed(0)} wide in a ${availW} box at 1:${printed}`);
      assert.ok(b.h * perMm <= availH + 0.5, `${f} · ${name}: ${(b.h * perMm).toFixed(0)} tall in a ${availH} box at 1:${printed}`);
      assert.ok(STANDARD_SCALES.includes(printed), `${f} · ${name}: 1:${printed} is not on the ladder`);
    }
  }
});

test('every page is landscape: one orientation for the whole sheet', () => {
  for (const w of [400, 900, 1500, 2600]) {
    for (const h of [400, 900, 1500, 2600]) {
      const paper = paperFor({ w, h });
      assert.ok(paper.w > paper.h, `a ${w}x${h} drawing got a portrait sheet`);
    }
  }
});

/**
 * The page is landscape, every page.
 *
 * Five pages came back portrait because the paper followed the ink's own aspect. He turns pages on the bench with one
 * hand; a sheet he has to turn sideways is a sheet he reads upside down.
 */
test('the sheet is printed landscape, whatever the unit looks like', () => {
  const paper = pagePaper();
  assert.ok(paper.w > paper.h, `the paper is ${paper.w / 10}x${paper.h / 10} mm - portrait`);
  assert.equal(paper.w, 2970, 'A4 landscape is 297 mm wide');
  assert.equal(paper.h, 2100, 'and 210 mm tall');
});
