import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProject } from '../src/core/checks';
import { addUnit } from '../src/model/commands';
import { createProject } from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';
import { firstFreeSpot, newUnit, snapAlong } from '../src/ui/logic';
import type { StraightUnit } from '../src/core/types';

test('new units go to the first free spot, after the corner unit that eats the start of the wall', () => {
  let p = createProject({ name: 'x', width: 4100, length: 3600 });
  p = addUnit(newUnit(p, 'corner135', 0, 'c'))(p); // legA 900 on wall 0
  assert.equal(firstFreeSpot(p, 0, 600, 'floor'), 900);
  p = addUnit(newUnit(p, 'base', 0, 'b'))(p);
  assert.equal((p.units[1] as StraightUnit).along, 900);
  p = addUnit(newUnit(p, 'base', 0, 'b2'))(p);
  assert.equal((p.units[2] as StraightUnit).along, 1500);
  // the corner also eats the END of the previous wall (wall 3)
  assert.equal(firstFreeSpot(p, 3, 600, 'floor'), 0);
  assert.deepEqual(checkProject(p).filter((i) => i.severity === 'error'), []);
});

test('first free spot fills a gap that is big enough before skipping past it', () => {
  const p = sampleKitchen();
  // wall 0 floor layer in the sample is full from 0 to 4100 (corner 900 + units); wall layer has a gap
  const x = firstFreeSpot(p, 0, 300, 'wall');
  assert.ok(x >= 0);
  const spans = checkProject(addUnit({ ...newUnit(p, 'wall', 0, 'w'), width: 300, along: x } as StraightUnit)(p)).filter((i) => i.code === 'UNIT_OVERLAP');
  assert.equal(spans.length, 0);
});

test('snapAlong snaps to the wall end, to a neighbour edge, and otherwise rounds to whole mm', () => {
  let p = createProject({ name: 'x', width: 4100, length: 3600 });
  p = addUnit({ ...newUnit(p, 'base', 0, 'a'), id: 'a', along: 0 } as StraightUnit)(p);
  const b = { ...newUnit(p, 'base', 0, 'b'), id: 'b', along: 1000 } as StraightUnit;
  p = addUnit(b)(p);
  assert.equal(snapAlong(p, b, 612, 30), 600); // abuts unit a
  assert.equal(snapAlong(p, b, 3490, 30), 3500); // wall end: 4100 - 600
  assert.equal(snapAlong(p, b, 2000.4, 30), 2000);
});
