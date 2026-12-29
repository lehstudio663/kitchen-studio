import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createProject } from '../src/model/project';
import { newUnitOr } from '../src/ui/logic';
import { updateUnit } from '../src/model/commands';
import { unitFootprint } from '../src/core/units';
import { buildScene } from '../src/render3d/scene';

/**
 * «الترولي» — his final ruling, 29 Dec: «الترولي يبقى حر المكان ومش قاعدة ثابتة، وشكله علبة بتتشد زي الدرج جواها جهاز».
 *
 * So: a free body anywhere in the room, never a base unit on a wall, never glued to the run beside it, and its front
 * is one full-height drawer that slides out with the appliance inside.
 */
const room = () => {
  const p = createProject({ name: 'trolley', width: 4200, length: 3200 });
  return p;
};

test('the trolley is a free body with a position of its own, not a wall unit', () => {
  const p = room();
  const made = newUnitOr(p, 'trolley', 0, 'ترولي');
  assert.ok(made.unit, 'it can be made');
  const u = made.unit!;
  assert.equal(u.shape, 'free', 'free standing');
  assert.equal('wall' in u, false, 'it belongs to no wall');
  assert.equal('along' in u, false, 'and takes no place in a run');
  assert.ok(u.shape === 'free' && Number.isFinite(u.pos.x) && Number.isFinite(u.pos.y), 'it has its own position');
  assert.deepEqual(u.pullout, { appliance: 'generic' }, 'the front is a pull-out box with the appliance inside');
});

test('it can be put anywhere, and moving it moves its footprint', () => {
  const p = room();
  const u = newUnitOr(p, 'trolley', 0, 'ترولي').unit!;
  const before = unitFootprint(p.room, u);
  const moved = { ...p, units: [updateUnit(u.id, { pos: { x: 900, y: 1100 } })({ ...p, units: [u] }).units[0]!] };
  const after = unitFootprint(moved.room, moved.units[0]!);
  const shift = Math.hypot(after[0]!.x - before[0]!.x, after[0]!.y - before[0]!.y);
  assert.ok(shift > 1, 'the footprint follows the position');
});

test('it draws a box that comes out with the appliance in it', () => {
  const p = room();
  const u = newUnitOr(p, 'trolley', 0, 'ترولي').unit!;
  const closed = buildScene({ ...p, units: [u] });
  const open = buildScene({ ...p, units: [u] }, { swing: { mode: 'all' } });
  const closedCount = closed.polygons.length;
  const openCount = open.polygons.length;
  assert.ok(openCount > closedCount, 'an open box draws more than a shut one');
  assert.ok(closed.polygons.some((q) => q.unitId === u.id), 'and the unit is in the scene at all');
});
