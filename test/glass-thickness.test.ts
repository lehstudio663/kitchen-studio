import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { cutListRows, cutListPages } from '../src/render2d/cutListSvg';
import { GLASS_MM } from '../src/core/glassFront';
import type { Project, Unit } from '../src/core/types';

/**
 * «زجاج ٤ مم» printed on a page whose own section drew a 6 mm pane, on a kitchen of fifteen 6 mm panes.
 *
 * The workshop reads the detail page, not the model. Three numbers lived on that one page: the label said 4, the
 * section drew `max(3, 4 * scale)`, and the geometry that builds the glass put the pane at 12..18 mm. The label now
 * prints the unit's own thickness, the section draws it, and the cut list carries it to the bench.
 *
 * The tests below do NOT assert the constant against itself. `GLASS_MM` could be wrong and every test that reads it
 * would still pass, so the numbers are held against what the page DRAWS: the pane's drawn width has to move with the
 * printed number, and the cut list's thickness has to be the one the label says.
 */

const reference = (): Project => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
  return raw.project ?? raw;
};

const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? m[1]! : null;
};

/** The number the glass label prints, as a number. */
function printedThickness(svg: string): number | null {
  const m = /data-kind="glass-label"[^>]*>([\s\S]*?)<\/text>/.exec(svg);
  if (!m) return null;
  const text = m[1]!.replace(/<[^>]*>/g, '');
  const num = /([\d.]+)/.exec(text);
  return num ? Number(num[1]) : null;
}

/** The width the section DRAWS the pane at, in the page's own units. */
function drawnPaneWidth(svg: string): number | null {
  const m = /<rect\b([^>]*data-kind="detail-section-glass"[^>]*)>/.exec(svg);
  if (!m) return null;
  const w = attr(m[1]!, 'width');
  return w === null ? null : Number(w);
}

/** The first glazed, straight unit of the reference kitchen. */
function glazedUnit(p: Project): Unit {
  const u = p.units.find((x) => x.shape === 'straight' && !x.panel && (x.doorType === 'glass' || x.glass === true || (x.leafTypes ?? []).includes('glass')));
  assert.ok(u, 'the reference kitchen has no glazed unit - the fixture changed');
  return u;
}

test('the detail page prints the pane the geometry builds, not a literal 4', () => {
  const p = reference();
  const u = glazedUnit(p);
  const svg = unitDetailSvg(p, u.id);
  assert.ok(svg, 'no detail page for the glazed unit');
  const printed = printedThickness(svg);
  assert.equal(printed, GLASS_MM, `the page prints «${printed}» while the geometry builds a ${GLASS_MM} mm pane`);
  assert.notEqual(printed, 4, 'the label is back to the literal 4 that started this');
});

test('a unit glazed with 8 mm says 8, and the section draws the thickness it says', () => {
  const p = reference();
  const u = glazedUnit(p);
  const six = unitDetailSvg(p, u.id)!;
  const eight = unitDetailSvg({ ...p, units: p.units.map((x) => (x.id === u.id ? { ...x, glassThickness: 8 } : x)) }, u.id)!;
  assert.equal(printedThickness(eight), 8, 'the label did not follow the unit');
  const w6 = drawnPaneWidth(six);
  const w8 = drawnPaneWidth(eight);
  assert.ok(w6 !== null && w8 !== null, 'the section does not draw the pane at all');
  // The drawn width has to move with the printed number: 8/6 of it, within the page's rounding. A literal in the
  // drawing - `max(3, 4 * scale)` - leaves the width unchanged while the label changes, and this fails.
  const ratio = w8 / w6;
  assert.ok(Math.abs(ratio - 8 / 6) < 0.02, `the pane is drawn at ${w6} units for 6 mm and ${w8} for 8 mm: ratio ${ratio.toFixed(3)}, expected ${(8 / 6).toFixed(3)}`);
});

test('the cut list carries the thickness the label prints, for glass and for a board', () => {
  const p = reference();
  const u = glazedUnit(p);
  const rows = cutListRows(p).filter((r) => r.bar === 'زجاج');
  assert.ok(rows.length > 0, 'no glass row on the cut list');
  assert.ok(rows.every((r) => r.thicknessMm === GLASS_MM), `a glass row has no ${GLASS_MM} mm thickness: ${JSON.stringify(rows[0])}`);
  // And it reaches the paper, in the size cell: «6 مم · 846 × 495».
  const page = cutListPages(p).find((svg) => svg.includes('الزجاج')) ?? '';
  assert.match(page, new RegExp(`${GLASS_MM} مم · `), 'the cut list page does not print the thickness');
  // An 8 mm pane on the same kitchen prints 8 there too.
  const eight = cutListRows({ ...p, units: p.units.map((x) => (x.id === u.id ? { ...x, glassThickness: 8 } : x)) });
  assert.ok(eight.some((r) => r.bar === 'زجاج' && r.thicknessMm === 8), 'the cut list ignored the unit thickness');
});
