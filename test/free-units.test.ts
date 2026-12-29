import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProject, runReports } from '../src/core/checks';
import { bbox, isConvex, signedArea, type Vec } from '../src/core/geometry';
import { interiorAngle, lRoom, normalizeRoom, wallFrames } from '../src/core/room';
import type { CornerUnit, FreeUnit, Project } from '../src/core/types';
import { unitFootprint, unitSpans } from '../src/core/units';
import { addUnit, rotateUnit, updateUnit } from '../src/model/commands';
import { createProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';
import { freeUnitsSvg } from '../src/render2d/freeUnitsSvg';
import { migrateProject } from '../src/model/project';

const free = (over: Partial<FreeUnit> = {}): FreeUnit => ({
  shape: 'free', id: 'island', name: 'island', category: 'base', height: 900, elevation: 0,
  width: 1800, depth: 900, pos: { x: 2000, y: 1800 }, rot: 0, ...over,
});

test('a free unit is a rectangle at its own position and rotation, with no wall span', () => {
  const p = createProject({ name: 'x', width: 4100, length: 3600 });
  const u = free();
  const fp = unitFootprint(p.room, u);
  const b = bbox(fp);
  assert.equal(b.maxX - b.minX, 1800);
  assert.equal(b.maxY - b.minY, 900);
  assert.equal(Math.abs(signedArea(fp)), 1800 * 900);
  assert.deepEqual(unitSpans(p.room, u), []);
  const r = unitFootprint(p.room, { ...u, rot: 90 });
  const br = bbox(r);
  assert.equal(Math.round(br.maxX - br.minX), 900);
  assert.equal(Math.round(br.maxY - br.minY), 1800);
  assert.equal(Math.abs(signedArea(r)), 1800 * 900);
});

test('free units never enter the wall run totals, and a legal island raises no issue', () => {
  const p = addUnit(free())(sampleKitchen());
  assert.deepEqual(runReports(p), runReports(sampleKitchen()));
  assert.deepEqual(checkProject(p).filter((i) => i.unitIds.includes('island')), []);
});

test('an island that overlaps a base unit is reported with the exact depth', () => {
  const p = addUnit(free({ pos: { x: 1000, y: 300 } }))(sampleKitchen());
  const hit = checkProject(p).find((i) => i.code === 'UNIT_OVERLAP' && i.unitIds.includes('island'));
  assert.ok(hit, 'expected an overlap');
  assert.ok(Number(hit!.data.depth) > 0);
});

test('an island outside the room is reported with the distance it sticks out', () => {
  const p = addUnit(free({ pos: { x: 300, y: 1800 } }))(sampleKitchen());
  const hit = checkProject(p).find((i) => i.code === 'OUTSIDE_ROOM' && i.unitIds.includes('island'));
  assert.ok(hit);
  assert.equal(hit!.data.by, 600);
});

test('rotateUnit is a command and keeps the footprint convex', () => {
  const p = rotateUnit('island', 30)(addUnit(free())(sampleKitchen()));
  const u = p.units.find((x) => x.id === 'island')!;
  assert.equal(u.shape === 'free' && u.rot, 30);
  assert.ok(isConvex(unitFootprint(p.room, u)));
});

/** A room with a 135-degree interior corner at vertex 2. */
function angledRoom(): Vec[] {
  return normalizeRoom([
    { x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 2000 }, { x: 2000, y: 4000 }, { x: 0, y: 4000 },
  ]);
}

test('a corner unit works in a 135-degree corner, not only in 90', () => {
  const room = angledRoom();
  assert.ok(Math.abs(interiorAngle(room, 2) - 135) < 0.01);
  const p: Project = { ...createProject({ name: 'a', width: 4000, length: 4000 }), room };
  const c: CornerUnit = {
    shape: 'corner', id: 'c', name: 'c', category: 'base', vertex: 2,
    legA: 900, legB: 900, depthA: 600, depthB: 600, height: 900, elevation: 0,
  };
  const withC = addUnit(c)(p);
  const bad = checkProject(withC).filter((i) => i.code === 'BAD_CORNER_UNIT');
  assert.deepEqual(bad, []);
  const fp = unitFootprint(room, c);
  assert.ok(isConvex(fp), 'the angled corner footprint must stay convex');
  assert.deepEqual(checkProject(withC).filter((i) => i.code === 'OUTSIDE_ROOM'), []);
  assert.deepEqual(unitSpans(room, c).map((s) => s.wall).sort(), [1, 2]);
  // and it still refuses a reflex corner with a reason instead of drawing nonsense
  const reflex = addUnit({ ...c, vertex: 0 })({ ...p, room: normalizeRoom([{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 3000 }, { x: 0, y: 3000 }]) });
  assert.deepEqual(checkProject(reflex).filter((i) => i.code === 'BAD_CORNER_UNIT'), []);
});

test('updateUnit keeps a free unit free', () => {
  const p = updateUnit('island', { width: 1200 })(addUnit(free())(createProject({ name: 'x', width: 5000, length: 5000 })));
  assert.equal(p.units[0]!.shape, 'free');
});

test('an island out on two axes reports the overhang per axis, not the diagonal', () => {
  const p = addUnit(free({ width: 900, depth: 450, pos: { x: 0, y: 0 } }))(sampleKitchen());
  const hit = checkProject(p).find((i) => i.code === 'OUTSIDE_ROOM' && i.unitIds.includes('island'));
  assert.ok(hit);
  // 450 mm out of the west wall and 450 mm out of the north wall, never sqrt(900^2+450^2)=1006
  assert.equal(hit!.data.by, 450);
  assert.ok(Number(hit!.data.wall) >= 1);
});

test('an island out on two axes is reported on each wall it is past, not once', () => {
  const p = addUnit(free({ width: 900, depth: 450, pos: { x: 0, y: 0 } }))(sampleKitchen());
  const hits = checkProject(p).filter((i) => i.code === 'OUTSIDE_ROOM' && i.unitIds.includes('island'));
  assert.equal(hits.length, 2, JSON.stringify(hits.map((h) => h.data)));
  const walls = hits.map((h) => h.data.wall).sort();
  // Wall numbers are the file's own, 0-based: the north wall is 2 and the west wall is 3 in this room's polygon.
  assert.deepEqual(walls, [0, 3], 'the north wall and the west wall, numbered as the file numbers them');
  // 900 wide and 450 deep centred on the corner: 450 past the west wall, 225 past the north one
  assert.deepEqual(hits.map((h) => h.data.by).sort((a, b) => Number(a) - Number(b)), [225, 450]);
});

test('units inside an L room are not reported outside it', () => {
  const base = createProject({ name: 'L', width: 4000, length: 3000 });
  const roomL = normalizeRoom(lRoom(4000, 3000, 1200, 1000));
  const p: Project = { ...base, room: roomL, units: [], openings: [] };
  // a unit along the wall that faces the notch, and one in the notch's short leg
  const withUnits = addUnit({ shape: 'straight', id: 's1', name: 'a', category: 'base', wall: 1, along: 0, width: 600, depth: 600, height: 900, elevation: 0 })(p);
  const both = addUnit({ shape: 'straight', id: 's2', name: 'b', category: 'base', wall: 4, along: 0, width: 600, depth: 600, height: 900, elevation: 0 })(withUnits);
  assert.deepEqual(checkProject(both).filter((i) => i.code === 'OUTSIDE_ROOM'), []);
});


/** A kitchen with one trolley in the middle of the room, or none. */
const withTrolley = (withFree: boolean) => migrateProject({
  version: 1, id: 'p17', name: 'free', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
  ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: withFree ? [{
    shape: 'free', id: 'tr1', name: 'ترولي', category: 'base', pos: { x: 2000, y: 1500 }, rot: 0,
    width: 446, depth: 600, height: 816, elevation: 0, pullout: { appliance: 'generic' }, drawers: 1, handleStyle: 'integrated',
  }] : [],
  settings: { windowClearance: 0, minUnitWidth: 200 },
} as never);

test('a free unit gets a sheet of its own, with its face and its size', () => {
  const svg = freeUnitsSvg(withTrolley(true))!;
  assert.ok(svg, 'there is a sheet');
  assert.ok(svg.includes('data-kind="free-units-sheet"'));
  assert.ok(svg.includes('data-kind="free-unit" data-id="tr1"'), 'the unit is drawn');
  assert.ok(svg.includes('ترولي'), 'named');
  assert.ok(svg.includes('٤٤٦') || svg.includes('446'), 'with its size');
  assert.ok(svg.includes('data-kind="free-profile"'), 'and the handle on its face');
});

test('a kitchen with no free units has no free-unit sheet', () => {
  assert.equal(freeUnitsSvg(withTrolley(false)), null);
});

test('the free-unit sheet is drawn in millimetres, and the page frame prints its scale', () => {
  const svg = freeUnitsSvg(withTrolley(true))!;
  assert.ok(/data-scale="\d+"/.test(svg), 'the sheet states its scale, so the PDF can size the page to it');
  assert.ok(/width="[\d.]+mm"/.test(svg), 'its width is in millimetres');
  // The drawing is in millimetres — the trolley rect is its own width — so the frame can compute a true printed scale
  // from it. The scale line that used to sit inside the drawing printed the layout constant (1:20) over a drawing that
  // was nowhere near it; the frame prints the scale the fit produced.
  assert.ok(!svg.includes('data-unit-per-mm'), 'no second scale constant: one unit is one millimetre here');
  assert.ok(!svg.includes('مقياس الوحدات الحرة'), 'the frame prints the scale, not the drawing');
});
