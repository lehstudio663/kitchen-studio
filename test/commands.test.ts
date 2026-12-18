import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lRoom } from '../src/core/room';
import { checkProject } from '../src/core/checks';
import { addOpening, addUnit, replaceRoom, resizeRoom, resizeWall, setCeilingHeight, updateOpening } from '../src/model/commands';
import { History } from '../src/model/history';
import { createProject, deserializeProject, roomDimensions, serializeProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';

test('resizeRoom changes the derived dimensions and keeps wall-relative units attached', () => {
  const h = new History(sampleKitchen());
  h.apply(resizeRoom(4300, 3600));
  assert.deepEqual(roomDimensions(h.present), { width: 4300, length: 3600 });
  // the sink is on wall 0 at 2100 from its start: still there
  assert.equal(h.present.units.find((u) => u.id === 'sink')?.shape === 'straight' && (h.present.units.find((u) => u.id === 'sink') as { along: number }).along, 2100);
});

test('resizeWall on a rectilinear room updates the room and is undoable', () => {
  const h = new History(createProject({ name: 't', width: 3000, length: 3000 }));
  h.apply(resizeWall(1, 3500));
  assert.equal(roomDimensions(h.present).length, 3500);
  h.undo();
  assert.equal(roomDimensions(h.present).length, 3000);
});

test('replaceRoom swaps the outline and clears wall-relative items', () => {
  const p = replaceRoom(lRoom(4000, 3000, 1200, 1000))(sampleKitchen());
  assert.equal(p.room.length, 6);
  assert.equal(p.units.length, 0);
  assert.equal(p.openings.length, 0);
});

test('updateOpening patches only the named opening', () => {
  const p = updateOpening('win-n', { width: 1200 })(sampleKitchen());
  assert.equal(p.openings.find((o) => o.id === 'win-n')?.width, 1200);
  assert.equal(p.openings.find((o) => o.id === 'door-e')?.width, 900);
});

test('save -> reopen gives an identical project, and the checks agree', () => {
  const p0 = [setCeilingHeight(2800)].reduce((p, c) => c(p), sampleKitchen());
  const p1 = deserializeProject(serializeProject(p0));
  assert.deepEqual(p1, p0);
  assert.deepEqual(checkProject(p1), checkProject(p0));
});

test('width field, wall length and plan stay one number (single source of truth)', () => {
  const p = resizeRoom(3777, 3333)(createProject({ name: 'x', width: 3000, length: 3000 }));
  const xs = p.room.map((c) => c.x);
  assert.equal(Math.max(...xs) - Math.min(...xs), 3777);
  assert.equal(roomDimensions(p).width, 3777);
});

test('addUnit/addOpening are commands on History', () => {
  const h = new History(createProject({ name: 'x', width: 3000, length: 3000 }));
  h.apply(addOpening({ id: 'w', kind: 'window', wall: 0, along: 500, width: 1000, sill: 1500, head: 2400 }));
  h.apply(addUnit({ shape: 'straight', id: 'u', name: 'b', category: 'base', wall: 0, along: 0, width: 600, depth: 600, height: 900, elevation: 0 }));
  assert.equal(h.present.units.length, 1);
  h.undo(); h.undo();
  assert.equal(h.present.openings.length, 0);
});
