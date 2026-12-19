import assert from 'node:assert/strict';
import { test } from 'node:test';
import { overhangsOutside } from '../src/core/geometry';
import { lRoom, rectRoom } from '../src/core/room';
import type { Vec } from '../src/core/geometry';

const box = (x: number, y: number, w: number, d: number): Vec[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + d },
  { x, y: y + d },
];

test('a room wound the other way round reports the same answer', () => {
  const cw = rectRoom(4000, 3000);
  const ccw = [...cw].reverse();
  const inside = box(1000, 1000, 600, 600);
  assert.deepEqual(overhangsOutside(inside, cw), []);
  assert.deepEqual(overhangsOutside(inside, ccw), [], 'a counter-clockwise room must not invent an overhang');

  // A unit 300 mm past the right-hand wall is outside by 300, whichever way the room is wound.
  const out = box(3700, 1000, 600, 600);
  for (const [name, room] of [['clockwise', cw], ['counter-clockwise', ccw]] as const) {
    const hits = overhangsOutside(out, room);
    assert.equal(hits.length, 1, `${name}: one wall reports it`);
    assert.ok(Math.abs(hits[0]!.by - 300) < 0.01, `${name}: 300 mm past, got ${hits[0]!.by}`);
  }
});

test('a wall that runs toward -x is not mistaken for the opposite wall', () => {
  // The left-hand wall of a rectangle runs from (0,3000) up to (0,0): toward -y. Its twin runs the other way.
  const room = rectRoom(4000, 3000);
  const outLeft = box(-300, 1000, 600, 600); // 300 mm past the left wall
  const hits = overhangsOutside(outLeft, room);
  assert.equal(hits.length, 1);
  assert.ok(Math.abs(hits[0]!.by - 300) < 0.01, `got ${hits[0]!.by}`);
  assert.equal(hits[0]!.wall, 3, 'reported on the left wall, not the right one');
});

test('an L room reports a unit sitting in the notch instead of dropping it', () => {
  // Notch 1200 wide by 1000 deep at the bottom-right: a unit parked there is outside the room, and it is
  // beyond the end of both notch walls, which is the case that used to be swallowed.
  const room = lRoom(4000, 3000, 1200, 1000);
  const inNotch = box(3000, 2100, 500, 500);
  const hits = overhangsOutside(inNotch, room);
  assert.ok(hits.length > 0, 'the notch is reported, not ignored');
  assert.ok(hits[0]!.by > 0);
});

test('a unit plainly inside an L room is not reported', () => {
  const room = lRoom(4000, 3000, 1200, 1000);
  assert.deepEqual(overhangsOutside(box(600, 600, 900, 600), room), []);
  assert.deepEqual(overhangsOutside(box(2600, 600, 900, 600), room), [], 'beside the notch, still inside');
});
