import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unitDetailSvg } from '../src/render2d/unitDetailSvg';
import { migrateProject } from '../src/model/project';
import type { Project } from '../src/core/types';

/**
 * «ظهر ١٨» reads as a dimension; it is a thickness. Every number that names how thick a material is says so, and the
 * rule is in the code rather than typed per label, so a new thickness prints right without anyone remembering.
 * The leaders are drawn 1 mm wide on paper: 0.4 mm is under the line a workshop can see.
 */
const fixture = (): Project => migrateProject(JSON.parse(readFileSync(join(process.cwd(), 'test', 'fixtures', 'user-kitchen-4100x3600.kcad.json'), 'utf8'))) as Project;

// The word is «سمك», without the damma. It was spelled «سُمك» and the paper read «شُمك»: at 4-5 mm the damma over the
// س is three dots. The letter has to read right on the paper, not be written right in the code (owner, 1 Jan).
test('a thickness label says «سمك», and no other number is called one', () => {
  const p = fixture();
  let back = 0;
  let glass = 0;
  for (const u of p.units) {
    const svg = unitDetailSvg(p, u.id);
    if (!svg) continue;
    for (const m of svg.matchAll(/data-kind="back-label"[^>]*>([^<]*)</g)) {
      assert.match(m[1]!, /\(سمك\)/, `the back label reads «${m[1]}»`);
      back += 1;
    }
    for (const m of svg.matchAll(/data-kind="glass-label"[^>]*>([^<]*)</g)) {
      assert.match(m[1]!, /\(سمك\)/, `the glass label reads «${m[1]}»`);
      glass += 1;
    }
  }
  assert.ok(back > 0 && glass > 0, `saw ${back} back labels and ${glass} glass labels`);
});

test('every leader on the detail page is a millimetre wide on paper', () => {
  const p = fixture();
  const svg = unitDetailSvg(p, p.units[0]!.id)!;
  const leaders = [...svg.matchAll(/<line[^>]*data-kind="(?:shelf|glass|hinge|back|panel)-leader"[^>]*>/g)].map((m) => m[0]);
  assert.ok(leaders.length > 0, 'the page has leaders');
  // The page's own units per millimetre, from its declared size: a detail page is drawn at 15 or 20 units to the
  // millimetre depending on the unit, so the test reads the scale rather than assuming one.
  const vb = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg)!;
  const wMm = Number(/width="([\d.]+)mm"/.exec(svg)![1]);
  const unitsPerMm = Number(vb[3]) / wMm;
  for (const line of leaders) {
    const w = Number(/stroke-width="([\d.]+)"/.exec(line)?.[1] ?? 0);
    assert.ok(w >= unitsPerMm - 0.5, `a leader is ${w.toFixed(1)} units wide and a millimetre is ${unitsPerMm.toFixed(1)}`);
  }
});

test('no measurement label carries a diacritic', () => {
  // A damma on a س read as three dots at 4-5 mm and the sheet said «شُمك». A mark that changes a letter when the page
  // prints it is not a mark the paper can carry, so no label that a workshop measures from may carry one — not this
  // word, and not the next one somebody adds.
  const p = fixture();
  const MARKS = /[\u064b-\u0652\u0670]/;
  for (const u of p.units) {
    const svg = unitDetailSvg(p, u.id);
    if (!svg) continue;
    for (const m of svg.matchAll(/data-kind="(back-label|glass-label|detail-panel-label|depth-label)"[^>]*>([^<]*)</g)) {
      assert.ok(!MARKS.test(m[2] ?? ''), `a measurement label carries a diacritic: «${m[2]}»`);
    }
  }
});

test('the back label leader starts on the board it names and stays inside the drawing', () => {
  // Measured on W2-07 before the fix: the leader began at y = 1920 against a section ending at 1900 — twenty units
  // below the section, in mid-air, pointing at no board — and ran out past the section's right edge. A callout that
  // starts on nothing is a line a reader follows to nothing.
  const p = fixture();
  let checked = 0;
  for (const u of p.units) {
    const svg = unitDetailSvg(p, u.id);
    if (!svg) continue;
    const sec = /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*data-kind="detail-section"/.exec(svg);
    if (!sec) continue;
    const [sx, sy, sw, sh] = sec.slice(1).map(Number) as [number, number, number, number];
    const vb = /viewBox="([\d.-]+) ([\d.-]+) ([\d.]+) ([\d.]+)"/.exec(svg)!.slice(1).map(Number) as [number, number, number, number];
    const leaders = [...svg.matchAll(/<line x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="([\d.]+)"[^>]*data-kind="back-leader"/g)].map((m) => m.slice(1).map(Number) as [number, number, number, number]);
    assert.ok(leaders.length > 0, `${u.name}: no back leader`);
    const first = leaders[0]!;
    assert.ok(first[0] >= sx - 1 && first[0] <= sx + sw + 1, `${u.name}: the leader starts off the section`);
    assert.ok(first[1] >= sy - 1 && first[1] <= sy + sh + 1, `${u.name}: the leader starts ${(sy + sh - first[1]).toFixed(0)} units outside the section`);
    for (const l of leaders) {
      for (const [x, y] of [[l[0], l[1]], [l[2], l[3]]] as Array<[number, number]>) {
        assert.ok(x >= vb[0] && x <= vb[0] + vb[2] && y >= vb[1] && y <= vb[1] + vb[3], `${u.name}: the leader leaves the drawing at ${x},${y}`);
      }
    }
    checked += 1;
  }
  assert.ok(checked > 5, `only ${checked} sections measured`);
});
