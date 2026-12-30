import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { migrateProject } from '../src/model/project';
import { buildScene } from '../src/render3d/scene';
import type { Project } from '../src/core/types';

/**
 * Numbers, not constants: this file must import cleanly against the OLD scene so it can fail on the old geometry.
 * A test that needs a constant the fix introduced only proves the fix is installed.
 *
 * The gate's finding, and عبده's: the frame was 55 mm drawn OUTSIDE the opening — 110 mm of aluminium round the
 * window — and the cabinet beside it was mounted on the bar. These tests build the scene the renderer builds and
 * measure the WORLD extent of the frame, the sill and the units against the opening, instead of re-running a
 * function's arithmetic: a green unit test on a pure function said nothing while the band was half a wall away.
 */
const his = (): Project => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/grey-matt.kcad.json', import.meta.url), 'utf8')));

test('the frame is 50 mm and it sits inside the opening, not round it', () => {
  const p = his();
  const o = p.openings.find((x) => x.id === 'win1');
  assert.ok(o, 'the fixture has the window');
  const polys = buildScene(p).polygons.filter((q) => q.id.startsWith('win1-'));
  assert.ok(polys.length >= 5, `the window has its bars and its sill: ${polys.map((q) => q.id).join(', ')}`);
  for (const q of polys) {
    const xs = q.points.map((v) => v.x);
    const lo = Math.min(...xs), hi = Math.max(...xs);
    assert.ok(lo >= o.along - 0.01, `${q.id} starts at ${lo}, outside the opening at ${o.along}`);
    assert.ok(hi <= o.along + o.width + 0.01, `${q.id} ends at ${hi}, past the opening at ${o.along + o.width}`);
    if (q.kind === 'frame') {
      assert.ok(q.z0 >= o.sill - 0.01 && q.z1 <= o.head + 0.01, `${q.id} runs ${q.z0}..${q.z1}, outside ${o.sill}..${o.head}`);
    }
  }
});

test('the frame is one 50 mm bar on each side, not 110 mm of aluminium', () => {
  const p = his();
  const o = p.openings.find((x) => x.id === 'win1')!;
  const polys = buildScene(p).polygons;
  const jambA = polys.find((q) => q.id === 'win1-jamb-a');
  const jambB = polys.find((q) => q.id === 'win1-jamb-b');
  const head = polys.find((q) => q.id === 'win1-head');
  assert.ok(jambA && jambB && head);
  const width = (q: { points: { x: number }[] }) => Math.max(...q.points.map((v) => v.x)) - Math.min(...q.points.map((v) => v.x));
  assert.equal(Math.round(width(jambA)), 50);
  assert.equal(Math.round(width(jambB)), 50);
  assert.equal(Math.round(head.z1 - head.z0), 50);
  // The bar's outer edge is the opening's own edge: nothing of the frame is outside the hole.
  assert.equal(Math.round(Math.min(...jambA.points.map((v) => v.x))), o.along);
  assert.equal(Math.round(Math.max(...jambB.points.map((v) => v.x))), o.along + o.width);
});

test('no cabinet overlaps the window frame, in width or in height', () => {
  const p = his();
  const o = p.openings.find((x) => x.id === 'win1')!;
  const scene = buildScene(p);
  const frame = scene.polygons.filter((q) => q.id.startsWith('win1-') && q.kind === 'frame');
  const xs = frame.flatMap((q) => q.points.map((v) => v.x));
  const frameAlong: [number, number] = [Math.min(...xs), Math.max(...xs)];
  const frameUp: [number, number] = [Math.min(...frame.map((q) => q.z0)), Math.max(...frame.map((q) => q.z1))];
  // The frame is on wall 0, which runs along x: a unit's own box tells the same story in the same axis.
  // Only the units standing against THIS wall: a unit on another wall has an x range too, and comparing it with
  // this opening's x range would be comparing two different axes.
  const onWall = scene.boxes.filter((b) => b.kind === 'unit' && b.unitId && b.min.y <= 60 && b.max.y > 60);
  for (const b of onWall) {
    const overlapX = Math.min(b.max.x, frameAlong[1]) - Math.max(b.min.x, frameAlong[0]);
    const overlapZ = Math.min(b.max.z, frameUp[1]) - Math.max(b.min.z, frameUp[0]);
    assert.ok(!(overlapX > 1 && overlapZ > 1),
      `${b.unitId} covers the frame: x ${b.min.x}..${b.max.x} against ${frameAlong[0]}..${frameAlong[1]}, ` +
      `z ${b.min.z}..${b.max.z} against ${frameUp[0]}..${frameUp[1]}`);
  }
  assert.ok(o);
});

test('the frame is buried in the wall, and the sill is the only part that comes into the room', () => {
  const p = his();
  const o = p.openings.find((x) => x.id === 'win1')!;
  const polys = buildScene(p).polygons.filter((q) => q.id.startsWith('win1-'));
  const frame = polys.filter((q) => q.kind === 'frame' && !q.cue);
  const sill = polys.find((q) => q.kind === 'sill');
  assert.ok(frame.length && sill);
  // Wall 0 runs along x and its room face is y = 0: every bar of the frame is behind that face.
  for (const q of frame) {
    const deepest = Math.max(...q.points.map((v) => v.y));
    assert.ok(deepest <= -5 + 0.01, `${q.id} reaches y ${deepest}, out in the room`);
  }
  // The sill board is the one thing that projects, or the reveal has nothing to sit on.
  assert.ok(Math.max(...sill.points.map((v) => v.y)) > 40, 'the sill does not come into the room');
  assert.ok(o);
});
