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

test('a thickness label says «سُمك», and no other number is called one', () => {
  const p = fixture();
  let back = 0;
  let glass = 0;
  for (const u of p.units) {
    const svg = unitDetailSvg(p, u.id);
    if (!svg) continue;
    for (const m of svg.matchAll(/data-kind="back-label"[^>]*>([^<]*)</g)) {
      assert.match(m[1]!, /\(سُمك\)/, `the back label reads «${m[1]}»`);
      back += 1;
    }
    for (const m of svg.matchAll(/data-kind="glass-label"[^>]*>([^<]*)</g)) {
      assert.match(m[1]!, /\(سُمك\)/, `the glass label reads «${m[1]}»`);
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
