import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { doorOpenAngle, DOOR_OPEN_MAX } from '../src/core/doorAngle';
import { migrateProject } from '../src/model/project';

/**
 * The door's open state is a number on the unit, and it is the view's, not the sheet's. Two things are pinned here:
 * a project written before the field existed still opens, and a stored number that cannot be an angle is clamped
 * instead of trusted.
 */
test('a unit with no openAngle is closed', () => {
  assert.equal(doorOpenAngle({}), 0);
  assert.equal(doorOpenAngle({ openAngle: undefined }), 0);
});

test('a stored angle is clamped into 0..90', () => {
  assert.equal(doorOpenAngle({ openAngle: 45 }), 45);
  assert.equal(doorOpenAngle({ openAngle: 120 }), DOOR_OPEN_MAX);
  assert.equal(doorOpenAngle({ openAngle: -10 }), 0);
  assert.equal(doorOpenAngle({ openAngle: Number.NaN }), 0);
  assert.equal(doorOpenAngle({ openAngle: Number.POSITIVE_INFINITY }), 0);
});

test('a project file written before the field existed still loads, and every unit answers closed', () => {
  const his = migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-2400x2100.kcad.json', import.meta.url), 'utf8')));
  assert.ok(his.units.length > 0);
  for (const u of his.units) assert.equal(doorOpenAngle(u), 0, `${u.id} answered an angle it never stored`);
});

test('the field survives a round trip through the project file', () => {
  const his = migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-2400x2100.kcad.json', import.meta.url), 'utf8')));
  const marked = { ...his, units: his.units.map((u, i) => (i === 0 ? { ...u, openAngle: 60 } : u)) };
  const back = migrateProject(JSON.parse(JSON.stringify(marked)));
  assert.equal(doorOpenAngle(back.units[0]!), 60);
  for (const u of back.units.slice(1)) assert.equal(doorOpenAngle(u), 0);
});
