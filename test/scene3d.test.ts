import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { unitFootprint, unitZ } from '../src/core/units';
import { plinthHeight } from '../src/core/baseDetails';
import { migrateProject } from '../src/model/project';
import { buildScene, unitBoxMetres } from '../src/render3d/scene';
import { mm } from '../src/render3d/units';

const load = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-3000x2400.kcad.json', import.meta.url), 'utf8')));

test('every unit in his kitchen appears in the scene with its own footprint and height', () => {
  const p = load();
  const scene = buildScene(p);
  for (const u of p.units) {
    // A sink unit's carcass is several boxes — solid up to the bowl's floor, then a ring round the opening — so the
    // unit's height is the span of its boxes, not the first one's.
    const boxes = scene.boxes.filter((b) => b.unitId === u.id);
    const box = boxes[0];
    // the unit's own body polygon, not one of its front plates (id === u.id)
    const poly = scene.polygons.find((b) => b.id === u.id);
    const [z0, z1] = unitZ(u);
    const pts = unitFootprint(p.room, u);
    const minX = Math.min(...pts.map((q) => q.x));
    const maxX = Math.max(...pts.map((q) => q.x));
    const minY = Math.min(...pts.map((q) => q.y));
    const maxY = Math.max(...pts.map((q) => q.y));
    assert.ok(box || poly, `${u.name} is in the scene`);
    // The plinth is a part of its own (id `plinth-run-...`, cue `plinth`) and, in a run, it is drawn once with the first
    // unit: with the 80 default a base unit's carcass starts at 80 and the 80 below it is drawn as the plinth. So the top
    // of the unit is the model's own top, and the bottom is the model's floor plus the plinth when this unit is not the
    // one that draws it.
    // Only the body (id === u.id) and the plinth: a sink's tap parts also carry the unit's id and stand 381 mm above its
    // top, and they are not the unit's height.
    const parts = scene.polygons.filter((pg) => pg.id === u.id || (pg.unitId === u.id && pg.cue === 'plinth'));
    const bottom = Math.min(...boxes.map((b) => b.min.z), ...parts.map((pg) => pg.z0));
    const top = Math.max(...boxes.map((b) => b.max.z), ...parts.map((pg) => pg.z1));
    const h = plinthHeight(u);
    const drawsPlinth = parts.some((pg) => pg.cue === 'plinth');
    const expectedBottom = h > 0 && !drawsPlinth ? z0 + h : z0;
    assert.ok(Math.abs(bottom - expectedBottom) < 0.5 && Math.abs(top - z1) < 0.5, `${u.name} height`);
    if (box) {
      assert.ok(Math.abs(box.min.x - minX) < 0.5 && Math.abs(box.max.x - maxX) < 0.5, `${u.name} x`);
      assert.ok(Math.abs(box.min.y - minY) < 0.5 && Math.abs(box.max.y - maxY) < 0.5, `${u.name} y`);
    } else {
      assert.ok(Math.abs(Math.min(...poly!.points.map((q) => q.x)) - minX) < 0.5);
      assert.ok(Math.abs(Math.max(...poly!.points.map((q) => q.y)) - maxY) < 0.5);
    }
  }
});

test('the millimetre-to-metre conversion happens once and the boxes come out in metres', () => {
  const p = load();
  const scene = buildScene(p);
  const cooker = p.units.find((u) => u.name.includes('بوتوجاز'))!;
  const box = scene.boxes.find((b) => b.unitId === cooker.id)!;
  const m = unitBoxMetres(box);
  assert.equal(Math.round(m.size[0] * 1000), Math.round(box.max.x - box.min.x));
  assert.equal(Math.round(m.size[2] * 1000), cooker.height);
  assert.equal(Math.round(mm(3000)), 3);
});

test('a window is a real hole in its wall: nothing fills the opening', () => {
  const p = load();
  const scene = buildScene(p);
  const win = p.openings.find((o) => o.kind === 'window')!;
  const wallPieces = scene.boxes.filter((b) => b.kind === 'wall' && b.id.startsWith(`wall${win.wall}-`));
  assert.ok(wallPieces.length >= 3, 'the wall is split into at least three pieces');
  const wx0 = Math.min(win.along, win.along + win.width);
  const wx1 = Math.max(win.along, win.along + win.width);
  for (const piece of wallPieces) {
    const overlapsAlong = piece.max.x > wx0 + 0.5 && piece.min.x < wx1 - 0.5;
    if (!overlapsAlong) continue;
    const fillsOpening = piece.min.z < win.sill - 0.5 && piece.max.z > win.head + 0.5;
    assert.ok(!fillsOpening, `${piece.id} fills the window opening`);
  }
  // and the pieces that overlap the opening sit strictly below the sill or above the head
  const touching = wallPieces.filter((b) => b.max.x > wx0 + 0.5 && b.min.x < wx1 - 0.5);
  for (const b of touching) {
    assert.ok(b.max.z <= win.sill + 0.5 || b.min.z >= win.head - 0.5, `${b.id} crosses the window`);
  }
});

test('changing a wall length moves the scene with the plan', () => {
  const p = load();
  const before = buildScene(p);
  const wide = { ...p, room: p.room.map((q) => ({ x: q.x * 1.1, y: q.y })) };
  const after = buildScene(wide);
  assert.notDeepEqual(before.bounds, after.bounds);
  // The floor is a polygon in the room's own shape since build 111 (a bounding box ran past the walls at a
  // corner), so it is read from the polygons now.
  const spanOf = (sc: { polygons: Array<{ id: string; points: Array<{ x: number }> }> }) => {
    const floor = sc.polygons.find((q) => q.id === 'floor')!;
    return Math.max(...floor.points.map((q) => q.x)) - Math.min(...floor.points.map((q) => q.x));
  };
  assert.ok(spanOf(after) > spanOf(before));
  assert.ok(before.polygons.some((q) => q.id === 'floor'), 'the floor is drawn from the room polygon');
});

test('building the scene twice gives the same object count, and undo leaves nothing behind', () => {
  const p = load();
  const a = buildScene(p);
  const b = buildScene(p);
  assert.equal(a.boxes.length, b.boxes.length);
  assert.equal(a.polygons.length, b.polygons.length);
  // 100 edits, each rebuilt, then back to the original: the scene is identical to the start
  let cur = p;
  for (let i = 0; i < 100; i++) {
    cur = { ...cur, ceilingHeight: 2500 + (i % 20) * 10 };
    buildScene(cur);
  }
  const back = buildScene(p);
  assert.deepEqual(back.boxes.map((x) => x.id).sort(), a.boxes.map((x) => x.id).sort());
  assert.equal(back.polygons.length, a.polygons.length);
});

test('an opening is as thick as the wall it is cut in, so its frame has depth', () => {
  const p = load();
  const scene = buildScene(p);
  const openings = scene.boxes.filter((b) => b.kind === 'opening');
  assert.ok(openings.length > 0, 'his kitchen has openings');
  for (const o of openings) {
    const dx = o.max.x - o.min.x;
    const dy = o.max.y - o.min.y;
    const through = Math.min(dx, dy);
    // Built from its two ends alone the opening was a line: zero through the wall. The frame bars round it then
    // came out zero-thick and the glass sat in front of them, so the window read as a bare sheet with no frame.
    assert.ok(through > 0.5, `${o.id} has depth through the wall (${through.toFixed(1)} mm)`);
    assert.ok(Math.abs(through - p.wallThickness) < 0.5, `${o.id} is the wall's own thickness`);
  }
});
