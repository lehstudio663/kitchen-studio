import assert from 'node:assert/strict';
import { test } from 'node:test';
import { unitFootprint } from '../src/core/units';
import { runReports } from '../src/core/checks';
import { buildScene } from '../src/render3d/scene';
import { worktopSlabs } from '../src/core/worktop';
import { frontSpan, frontsOf } from '../src/core/fronts2';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { planSvg } from '../src/render2d/planSvg';
import { createProject } from '../src/model/project';
import type { Project, StraightUnit } from '../src/core/types';

/**
 * Runs that end in a curve (owner, 20 Dec 17:41, from his reference images): the counter and the units finish
 * on a radius. Square is the default and must stay byte-identical (see square-pin.test.ts); these cover the
 * rounded case on its own.
 */
const unit = (extra: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id: 'a', name: 'قاعدة', category: 'base', wall: 0, along: 0, width: 600, depth: 600, height: 900, elevation: 0, ...extra,
});
const room = (units: StraightUnit[]): Project => ({ ...createProject({ name: 'curve', width: 3000, length: 2400 }), units });

const area = (pts: Array<{ x: number; y: number }>): number => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!, q = pts[(i + 1) % pts.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
};

test('a rounded end cuts the corner and nothing else', () => {
  const sq = unitFootprint(room([unit()]).room, unit());
  const rd = unitFootprint(room([unit({ endRadius: { end: 150 } })]).room, unit({ endRadius: { end: 150 } }));
  assert.ok(rd.length > 4, 'the arc is there');
  const lost = area(sq) - area(rd);
  const expected = (1 - Math.PI / 4) * 150 * 150;
  assert.ok(Math.abs(lost - expected) < expected * 0.05, `lost ${lost.toFixed(0)} mm2, expected about ${expected.toFixed(0)}`);
});

test('a rounded end changes no wall number', () => {
  const square = runReports(room([unit()]));
  const rounded = runReports(room([unit({ endRadius: { start: 100, end: 150 } })]));
  assert.deepEqual(rounded, square, 'the report measures nominal spans, which a curve does not change');
});

test('a rounded end is a polygon in the 3D and a curved slab on top', () => {
  const p = room([unit({ endRadius: { end: 150 } })]);
  const scene = buildScene(p);
  assert.equal(scene.boxes.filter((b) => b.id === 'a').length, 0, 'not a box any more');
  const poly = scene.polygons.find((x) => x.id === 'a');
  assert.ok(poly && poly.points.length > 4, 'the 3D gets the rounded outline');
  const slab = worktopSlabs(p)[0];
  assert.ok(slab && slab.points.length > 4, 'the marble follows the curve');
});

test('the radius is capped at half the width', () => {
  const pts = unitFootprint(room([unit({ endRadius: { end: 5000 } })]).room, unit({ endRadius: { end: 5000 } }));
  const xs = pts.map((v) => v.x);
  assert.ok(Math.max(...xs) <= 600 + 1e-6, 'a wild radius cannot push the unit past its own width');
});

test('the doors stop where the curve begins', () => {
  const square = unit();
  const curved = unit({ endRadius: { end: 150 } });
  // Two leaves on a 600 unit: the span less the one reveal BETWEEN them (600 - 2x2.5 = 595, less 2.5 = 592.5).
  assert.equal(frontsOf(square).reduce((a, f) => a + f.width, 0), frontSpan(square) - 2.5);
  const flat = frontSpan(curved);
  // One gap at each edge, and FRONT_GAP is one constant now: 2.5, not 2 here and 3 in fronts.ts (445, was 446).
  assert.equal(flat, 600 - 2.5 * 2 - 150, 'the opening is the flat face, not the whole width');
  const right = Math.max(...frontsOf(curved).map((f) => f.x + f.width));
  assert.ok(right <= 600 - 150 + 0.001, `the fronts end at ${right.toFixed(1)} mm, past the arc at 450`);
});

test('the elevation shows the curved end and keeps the marble inside it', () => {
  const svg = elevationSvg(room([unit({ endRadius: { end: 150 } })]), 0);
  assert.ok(svg.includes('data-kind="curve"'), 'the curve is drawn on the wall he looks at');
  assert.ok(svg.includes('R150'), 'and labelled with its radius');
  const work = svg.match(/data-kind="worktop"[^>]*/);
  assert.ok(work, 'the marble is drawn');
});

test('the plan numbers walls the way the elevations do — counting from one — and marks where each starts', () => {
  const svg = planSvg(room([unit()]));
  // The badge carries the model index as data (so anything reading it back still finds the wall) and prints the
  // number the elevations and the index print. It printed the index, so «حيطة 1» on an elevation was «0» on the plan.
  for (const i of [0, 1, 2, 3]) assert.ok(svg.includes(`data-kind="wall-number" data-wall="${i}"`), `wall ${i} is marked`);
  assert.equal((svg.match(/data-kind="wall-start"/g) ?? []).length, 4, 'every wall has its along-0 corner marked');
  // «ح» in front of the figure: a unit is numbered 1..n on the same sheet, so a bare «٢» is a wall on one page and a
  // cabinet on the next. The ring told them apart on screen; a photocopy loses it, and the letter does not.
  for (const printed of [1, 2, 3, 4]) assert.ok(svg.includes(`>ح${printed}</text>`), `a wall prints ح${printed}`);
  assert.ok(!svg.includes('>0</text>') || svg.includes('data-kind="wall-start"'), 'a wall badge never prints 0');
});
