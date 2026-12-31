import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { deserializeProject, migrateProject, serializeProject } from '../src/model/project';

/**
 * A project saved and opened again has to be the same project. This is the fixture the workshop lab exported from the
 * app (L 3500x2800, a 900x900 corner at vertex 0), so the check runs on a file a person made, not on one a test made.
 *
 * It pins the round trip, which is the half that already holds. What it does NOT yet pin is the other half: the keys
 * the sheet is computed from that are absent from this file at all (see REQ-184) - no `finishes`, no skirting, no door
 * type, and no colour on any unit. A save cannot lose a field it was never given, so those live outside the project
 * and come back as defaults; the assertion that they survive belongs here once they are on the model.
 */
const fixture = readFileSync('test/fixtures/kitchen-fixture-L3500x2800.kcad.json', 'utf8');

test('the workshop fixture opens, and saving it again changes nothing', () => {
  const once = deserializeProject(fixture);
  const again = deserializeProject(serializeProject(once));
  assert.deepEqual(again, once);
  assert.equal(once.units.length, 19);
});

test('the corner the workshop complained about is in the fixture, and its numbers are the ones measured', () => {
  const p = deserializeProject(fixture);
  const corner = p.units.find((u) => u.id === 'corner0');
  assert.ok(corner, 'corner0 must be in the fixture');
  assert.equal(corner.shape, 'corner');
  assert.equal(corner.legA, 900);
  assert.equal(corner.legB, 900);
  assert.equal(corner.depthA, 600);
  assert.equal(corner.depthB, 600);
  assert.equal(corner.height, 900);
});

test('the keys the sheet reads are absent from the exported file - the gap REQ-184 names', () => {
  const raw = JSON.parse(fixture);
  for (const key of ['finishes', 'skirting']) assert.equal(raw[key], undefined, `${key} is not in the file`);
  const unitKeys = new Set<string>();
  for (const u of raw.units) for (const k of Object.keys(u)) unitKeys.add(k);
  for (const key of ['colour', 'doorType', 'finish']) assert.equal(unitKeys.has(key), false, `no unit carries ${key}`);
});

test('migrating a file that already declares schemaVersion 1 is a fixed point', () => {
  const raw = JSON.parse(fixture);
  assert.deepEqual(migrateProject(raw), raw);
});
