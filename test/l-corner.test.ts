import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProject } from '../src/core/checks';
import { isConvex, signedArea, type Vec } from '../src/core/geometry';
import { cornerFronts } from '../src/core/fronts';
import { lRoom, normalizeRoom } from '../src/core/room';
import type { CornerUnit, Project } from '../src/core/types';
import { cornerProblem, unitFootprint, unitFootprintParts } from '../src/core/units';
import { addUnit } from '../src/model/commands';
import { createProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';

/** The L corner he described: body along both legs, two leaves joined by a hinge at the corner, one handle. */
const lCorner = (over: Partial<CornerUnit> = {}): CornerUnit => ({
  shape: 'corner', cornerKind: 'lFold', id: 'lc', name: 'ركنة L', category: 'base', vertex: 0,
  legA: 900, legB: 900, depthA: 600, depthB: 600, height: 900, elevation: 0, ...over,
});
const room = () => createProject({ name: 'x', width: 4100, length: 3600 });

test('the L corner body is an L with six corners, and two convex parts for collision', () => {
  const p = room();
  const fp = unitFootprint(p.room, lCorner());
  assert.equal(fp.length, 6);
  assert.equal(isConvex(fp), false, 'an L body is concave');
  const parts = unitFootprintParts(p.room, lCorner());
  assert.equal(parts.length, 2);
  assert.ok(parts.every(isConvex));
  const area = Math.abs(signedArea(fp));
  const partArea = parts.reduce((a: number, x: Vec[]) => a + Math.abs(signedArea(x)), 0);
  assert.ok(Math.abs(area - partArea) < 1, `the parts must tile the body: ${area} vs ${partArea}`);
  assert.equal(Math.round(area), 900 * 600 + 600 * (900 - 600));
});

test('the 135 corner is untouched: pentagon, one part', () => {
  const p = room();
  const c = lCorner({ cornerKind: undefined });
  assert.equal(unitFootprint(p.room, c).length, 5);
  assert.equal(unitFootprintParts(p.room, c).length, 1);
});

test('an L corner in a square corner is clean, and its legs catch overlaps on both sides', () => {
  const p0 = addUnit(lCorner())(room());
  assert.deepEqual(checkProject(p0).filter((i) => i.unitIds.includes('lc')), []);
  const onA = addUnit({ shape: 'straight', id: 'a', name: 'a', category: 'base', wall: 0, along: 300, width: 600, depth: 600, height: 900, elevation: 0 })(p0);
  assert.ok(checkProject(onA).some((i) => i.code === 'UNIT_OVERLAP' && i.unitIds.includes('lc')), 'leg A');
  const onB = addUnit({ shape: 'straight', id: 'b', name: 'b', category: 'base', wall: 3, along: 2400, width: 600, depth: 600, height: 900, elevation: 0 })(p0);
  assert.ok(checkProject(onB).some((i) => i.code === 'UNIT_OVERLAP' && i.unitIds.includes('lc')), 'leg B');
});

test('the L corner refuses a corner that is not square, with the angle in the reason', () => {
  const angled = normalizeRoom([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 2000 }, { x: 2000, y: 4000 }, { x: 0, y: 4000 }]);
  const p: Project = { ...room(), room: angled };
  const bad = cornerProblem(angled, lCorner({ vertex: 2 }));
  assert.match(bad ?? '', /135\.0 degrees/);
  assert.ok(checkProject(addUnit(lCorner({ vertex: 2 }))(p)).some((i) => i.code === 'BAD_CORNER_UNIT'));
  // and it still accepts the square corner of the same room
  assert.equal(cornerProblem(angled, lCorner({ vertex: 0 })), null);
});

test('the two leaves: one on each leg, joined at the corner, one handle', () => {
  const f = cornerFronts(lCorner());
  assert.equal(f.length, 2);
  assert.deepEqual(f.map((x) => x.side), ['A', 'B']);
  // The leg less the other leg's front, less one FRONT_GAP: 2.5 now, so 297.5 not 297.
  assert.equal(f[0]!.width, 900 - 600 - 2.5);
  assert.equal(f[1]!.width, 900 - 600 - 2.5);
  // The leaf fills the OPENING: a 900 base on an 80 plinth has 815 of front, not the 895 the unit's own height gave.
  assert.equal(f[0]!.height, 815);
  // The 135° corner has ONE door across the diagonal, and it is a front like any other: it reaches the cut list.
  const chamferLeaves = cornerFronts(lCorner({ cornerKind: undefined }));
  assert.equal(chamferLeaves.length, 1, 'the 135 has one chamfer door');
  assert.equal(chamferLeaves[0]!.side, 'face');
  assert.ok(chamferLeaves[0]!.width > 0, 'and it has a width to cut');
});

test('the L corner lives in a real kitchen next to the 135 without breaking the checks', () => {
  const p = addUnit(lCorner({ vertex: 1, legA: 700, legB: 700, depthA: 600, depthB: 600, category: 'wall', elevation: 1440, height: 800 }))(sampleKitchen());
  assert.equal(unitFootprint(p.room, lCorner({ vertex: 1 })).length, 6);
  assert.ok(p.units.some((u) => u.id === 'lc'));
  // the wall-layer L corner at vertex 1 sits over the base run on that wall: an overlap is reported, not hidden
  const issues = checkProject(p).filter((i) => i.unitIds.includes('lc'));
  assert.ok(issues.every((i) => i.code === 'UNIT_OVERLAP' || i.code === 'OUT_OF_WALL' || i.code === 'OUTSIDE_ROOM'));
});

import { elevationSvg } from '../src/render2d/elevationSvg';
import { frontLayout } from '../src/core/fronts';

test('each leaf of the L corner carries its own face, glass or panel', () => {
  const c = lCorner({ leafTypes: ['glass', 'panel'] });
  const f = cornerFronts(c);
  assert.deepEqual(f.map((x) => x.face), ['glass', 'panel']);
  assert.deepEqual(cornerFronts(lCorner()).map((x) => x.face), ['panel', 'panel'], 'panel is the default');
  assert.deepEqual(cornerFronts(lCorner({ doorType: 'glass' })).map((x) => x.face), ['glass', 'glass']);
});

test('the elevation draws both leaves of the L corner, one on each wall it touches', () => {
  const p = addUnit(lCorner({ leafTypes: ['glass', 'panel'] }))(createProject({ name: 'e', width: 4100, length: 3600 }));
  const w0 = elevationSvg(p, 0);
  const w3 = elevationSvg(p, 3);
  assert.equal((w0.match(/data-side="A"/g) ?? []).length, 1);
  assert.equal((w3.match(/data-side="B"/g) ?? []).length, 1);
  assert.ok(w0.includes('class="glass"'), 'leaf A is glass in the elevation');
  assert.ok(!w3.includes('class="glass"'), 'leaf B is a panel');
});

test('per-leaf faces also work on a straight unit, so a run can mix glass and panel', () => {
  const u = { shape: 'straight' as const, id: 's', name: 's', category: 'base' as const, wall: 0, along: 0, width: 900, depth: 600, height: 900, elevation: 0, doors: 3, leafTypes: ['panel', 'glass', 'panel'] as const };
  const slots = frontLayout(u as never);
  assert.deepEqual(slots.filter((s) => s.kind === 'door').map((s) => s.face), ['panel', 'glass', 'panel']);
});
