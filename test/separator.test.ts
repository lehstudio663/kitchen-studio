import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProject } from '../src/core/checks';
import { wallFrames } from '../src/core/room';
import type { StraightUnit } from '../src/core/types';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { addSeparator, SEPARATOR_MM } from '../src/model/commands';
import { sampleKitchen } from '../src/model/sample';

const straight = (p: ReturnType<typeof sampleKitchen>, wall: number) =>
  p.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.wall === wall && !u.panel);

test('a separator takes the appliance depth and height and is its own piece', () => {
  const p = sampleKitchen();
  const app = straight(p, 0)[0]!;
  const q = addSeparator(app.id, 'after', 'sep-1')(p);
  if (q === p) return; // full run with nothing to give: refusing is the documented behaviour
  const sep = q.units.find((u) => u.id === 'sep-1') as StraightUnit;
  assert.equal(sep.width, SEPARATOR_MM);
  assert.equal(sep.panel, true);
  assert.equal(sep.depth, app.depth);
  assert.equal(sep.height, app.height);
  assert.equal(sep.elevation, app.elevation);
  assert.equal(sep.wall, app.wall);
  assert.equal(sep.along, app.along + app.width);
});

test('the run still adds up: the panel is 20 mm and the units beyond it move over by 20 mm', () => {
  const p = sampleKitchen();
  const before = straight(p, 0);
  const app = before[0]!;
  const beyond = before.filter((u) => u.along >= app.along + app.width && u.elevation < 1000);
  const q = addSeparator(app.id, 'after', 'sep-1')(p);
  if (q === p) return;
  const after = straight(q, 0);
  assert.equal(after.length, before.length);
  for (const u of beyond) {
    const moved = after.find((x) => x.id === u.id)!;
    assert.equal(moved.along, u.along + SEPARATOR_MM);
    assert.ok(moved.width <= u.width, 'no piece grows');
  }
  const allOnWall = (proj: typeof p) => proj.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.wall === app.wall);
  // The run still fills exactly the same length: the 20 mm comes out of the filler at the end of the run,
  // never out of the wall.
  const usedBefore = allOnWall(p).reduce((s, u) => s + u.width, 0);
  const usedAfter = allOnWall(q).reduce((s, u) => s + u.width, 0);
  assert.equal(usedAfter, usedBefore);
  const shrank = before.filter((u) => after.find((x) => x.id === u.id)!.width < u.width);
  assert.equal(shrank.length, 1, 'exactly the filler gives up the 20 mm');
  assert.equal(after.find((x) => x.id === shrank[0]!.id)!.width, shrank[0]!.width - SEPARATOR_MM);

});

test('the before side either moves the pieces behind it back, or refuses and changes nothing', () => {
  const p = sampleKitchen();
  const before = straight(p, 0);
  const app = before[1]!;
  const behind = before.filter((u) => u.along + u.width <= app.along);
  const q = addSeparator(app.id, 'before', 'sep-2')(p);
  if (q === p) {
    // No slack on that side (a corner unit sits against it): the command must not damage the run.
    assert.deepEqual(q.units, p.units);
    return;
  }
  const sep = q.units.find((u) => u.id === 'sep-2') as StraightUnit;
  assert.equal(sep.along, app.along - SEPARATOR_MM);
  assert.equal(sep.width, SEPARATOR_MM);
  for (const u of behind) {
    const moved = straight(q, 0).find((x) => x.id === u.id)!;
    assert.equal(moved.along, u.along - SEPARATOR_MM);
  }
});

test('two separators on one appliance leave the wall chain intact', () => {
  const p = sampleKitchen();
  const app = straight(p, 0)[0]!;
  const q1 = addSeparator(app.id, 'after', 'sep-a')(p);
  const appInQ1 = q1.units.find((u) => u.id === app.id) as StraightUnit;
  const q2 = addSeparator(appInQ1.id, 'before', 'sep-b')(q1);
  if (q1 === p) return;
  const panels = q2.units.filter((u): u is StraightUnit => u.shape === 'straight' && !!u.panel && u.wall === app.wall);
  if (q2 === q1) {
    // No room on that side: the command refuses and leaves the plan exactly as it was.
    assert.deepEqual(q2, q1);
    assert.equal(panels.length, 1);
    return;
  }
  assert.equal(panels.length, 2);
  for (const sep of panels) {
    assert.equal(sep.width, SEPARATOR_MM);
    assert.equal(sep.depth, app.depth);
  }
  const overlaps = checkProject(q2).filter((i) => i.code === 'UNIT_OVERLAP');
  assert.deepEqual(overlaps, []);
});

/**
 * The fallback: when the run cannot be shifted, the panel comes out of the neighbour.
 *
 * His kitchen's washer sits between a spacer and a 600 cabinet, with the cooker and its hood exactly over each other
 * further along (both 1680–2580) and 1020 mm still free at the end of the wall. Shifting the run by 20 mm there moves
 * the cooker out from under its hood, and trimming the run's filler leaves a 20 mm hole behind the panel - so the
 * command used to refuse and hand the project back unchanged, with the appliance still short of a filler. The panel
 * now takes its 20 mm out of the cabinet beside it: that cabinet is 580, and nothing else on the wall moves.
 */
test('when the shift cannot be paid for, the panel comes out of the neighbour and nothing else moves', () => {
  const p = migrateProject(JSON.parse(readFileSync('test/fixtures/user-kitchen-4100x3600.kcad.json', 'utf8')));
  const washer = p.units.find((u) => u.id === 'u_u3sepz76') as StraightUnit;
  const cabinet = p.units.find((u) => u.id === 'u_f7gx1qhh') as StraightUnit;
  const cooker = p.units.find((u) => u.id === 'u_r47i1b1k') as StraightUnit;
  assert.ok(washer && cabinet && cooker, 'the fixture still holds the washer, its cabinet and the cooker');
  const q = addSeparator(washer.id, 'after', 'sep-x')(p);
  assert.notEqual(q, p, 'the command does not give up: it finds the 20 mm');
  const sep = q.units.find((u) => u.id === 'sep-x') as StraightUnit;
  assert.equal(sep.along, washer.along + washer.width, 'the panel stands where the washer ends');
  assert.equal(sep.width, SEPARATOR_MM);
  const movedCabinet = q.units.find((u) => u.id === cabinet.id) as StraightUnit;
  assert.equal(movedCabinet.width, cabinet.width - SEPARATOR_MM, 'the cabinet gives up the 20 mm');
  assert.equal(movedCabinet.along, cabinet.along + SEPARATOR_MM, 'and starts where the panel ends');
  assert.equal(movedCabinet.along + movedCabinet.width, cabinet.along + cabinet.width, 'its far edge stays put');
  const movedCooker = q.units.find((u) => u.id === cooker.id) as StraightUnit;
  assert.equal(movedCooker.along, cooker.along, 'the cooker does not move: it stays under its hood');
  const end = (proj: typeof p) => Math.max(...proj.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.wall === washer.wall).map((u) => u.along + u.width));
  assert.equal(end(q), end(p), 'the run still ends on the same millimetre');
  assert.ok(checkProject(q).length <= checkProject(p).length, 'no new fault');
});
