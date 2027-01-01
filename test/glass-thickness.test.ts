import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { cutListRows, cutListPages } from '../src/render2d/cutListSvg';
import { GLASS_MM, glassFrontParts } from '../src/core/glassFront';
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
  // The glass page, by its own section title: the list's head now mentions «احتجاز الزجاج» on every page, so a page
  // found by the word «الزجاج» alone is the beams page.
  const page = cutListPages(p).find((svg) => svg.includes('الزجاج — مقاس الربع')) ?? '';
  assert.match(page, new RegExp(`${GLASS_MM} مم · `), 'the cut list page does not print the thickness');
  // An 8 mm pane on the same kitchen prints 8 there too.
  const eight = cutListRows({ ...p, units: p.units.map((x) => (x.id === u.id ? { ...x, glassThickness: 8 } : x)) });
  assert.ok(eight.some((r) => r.bar === 'زجاج' && r.thicknessMm === 8), 'the cut list ignored the unit thickness');
});

test('the detail page and the cut list read the same FIELD, not the same number', () => {
  // Two outputs of one unit: the page a fitter reads and the list a glazier cuts from. If one of them starts reading a
  // constant of its own - a 4 written in a label, a 6 written into a row - they part company only when the unit's own
  // thickness differs from that constant, which is the case this holds: 6, then 8, on the same kitchen.
  const p = reference();
  const u = glazedUnit(p);
  // The unit is renamed for the test: «علوي» is the name of a dozen units in this kitchen, and a row found by that
  // name could belong to any of them - a test that reads someone else's glass proves nothing about this one.
  const named = { ...u, name: 'علوي تجربة الزجاج' };
  const base = { ...p, units: p.units.map((x) => (x.id === u.id ? named : x)) };
  for (const mm of [GLASS_MM, 8]) {
    const one = { ...base, units: base.units.map((x) => (x.id === u.id ? { ...named, glassThickness: mm } : x)) };
    const printed = printedThickness(unitDetailSvg(one, u.id)!);
    const rows = cutListRows(one).filter((r) => r.bar === 'زجاج' && r.units.some((n) => n.includes(named.name)));
    assert.ok(rows.length > 0, `no glass row for ${u.name}`);
    assert.ok(rows.every((r) => r.thicknessMm === mm), `the cut list says ${rows[0]!.thicknessMm} while the page says ${printed}`);
    assert.equal(printed, mm, `the page says ${printed} while the unit is glazed with ${mm}`);
  }
});

test('the GEOMETRY reads the unit too: a 4 mm pane is drawn 4 mm thick in the 3D', () => {
  // The label and the section read the unit and the part that builds the viewport read the constant, so a unit set to
  // 4 mm printed «زجاج 4 مم» while the 3D still drew a 6 mm pane. The test above measures the PAPER; this one measures
  // the part the 3D is built from, which is the half a paper-only test cannot see.
  const p = reference();
  const u = glazedUnit(p);
  const paneOf = (proj: Project): number | undefined =>
    glassFrontParts(proj, proj.units.find((x) => x.id === u.id)!).find((part) => part.cue === 'glass-pane')?.thicknessMm;
  assert.equal(paneOf(p), GLASS_MM, 'the pane the 3D builds is not the thickness the model states');
  const four = { ...p, units: p.units.map((x) => (x.id === u.id ? { ...x, glassThickness: 4 } : x)) };
  assert.equal(paneOf(four), 4, 'the 3D still draws the constant: the unit says 4 mm and the pane is not 4 mm');
  const eight = { ...p, units: p.units.map((x) => (x.id === u.id ? { ...x, glassThickness: 8 } : x)) };
  assert.equal(paneOf(eight), 8, 'the 3D ignored an 8 mm pane');
});
