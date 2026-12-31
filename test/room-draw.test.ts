import assert from 'node:assert/strict';
import test from 'node:test';
import { addCorner, closesOn, setLastWallLength, snapDrawPoint, wallLength, DRAW_DEFAULTS } from '../src/core/roomDraw';

test('the first corner lands on the grid, because there is nothing to be square to', () => {
  assert.deepEqual(snapDrawPoint(null, { x: 2003, y: 1197 }), { x: 2000, y: 1200 });
});

test('a tap nearly along an axis comes out exactly square', () => {
  // 3000 mm across and 180 mm up is 3.4° off the axis: nobody draws a 180 mm splay by hand.
  assert.deepEqual(snapDrawPoint({ x: 0, y: 0 }, { x: 3003, y: 180 }), { x: 3000, y: 0 });
  assert.deepEqual(snapDrawPoint({ x: 0, y: 0 }, { x: 180, y: 2403 }), { x: 0, y: 2400 });
  // Square runs the other way too: a room is drawn in both directions from its first corner.
  assert.deepEqual(snapDrawPoint({ x: 3000, y: 0 }, { x: 2790, y: -2004 }), { x: 3000, y: -2000 });
});

test('a splayed wall stays splayed: the snap only takes what is already nearly square', () => {
  const p = snapDrawPoint({ x: 0, y: 0 }, { x: 2000, y: 900 });
  assert.notEqual(p.y, 0, 'a 24° run is not squared');
  assert.equal(p.x % 10, 0);
  assert.equal(p.y % 10, 0);
});

test('with the square snap off, every tap lands on the grid', () => {
  assert.deepEqual(snapDrawPoint({ x: 0, y: 0 }, { x: 3003, y: 181 }, { square: false, gridMm: 10 }), { x: 3000, y: 180 });
});

test('a corner is added with the wall it makes, and a tap on the last corner adds nothing', () => {
  let room = [{ x: 0, y: 0 }];
  room = addCorner(room, { x: 2997, y: 4 });
  assert.deepEqual(room[1], { x: 3000, y: 0 });
  assert.equal(wallLength(room), 3000);
  const same = addCorner(room, { x: 3002, y: 3 });
  assert.equal(same.length, 2, 'a tap that lands on the corner before it is not a wall');
});

test('the outline closes on its first corner, and only once it is a room', () => {
  const two = [{ x: 0, y: 0 }, { x: 3000, y: 0 }];
  assert.equal(closesOn(two, { x: 2, y: 2 }, 30), false, 'two walls are not a room');
  const three = [...two, { x: 3000, y: 2000 }];
  assert.equal(closesOn(three, { x: 20, y: 20 }, 30), true);
  assert.equal(closesOn(three, { x: 400, y: 400 }, 30), false);
  assert.equal(DRAW_DEFAULTS.square, true, 'square is the default, like the owner asked');
});

test('a typed length moves the corner along the wall it just made, and keeps the angle', () => {
  // A finger lands at 2968; the owner types 3000. The corner slides along the same line, so the wall before it keeps
  // its 90° instead of the room tilting by the 32 mm his finger was short.
  const room = [{ x: 0, y: 0 }, { x: 2968, y: 0 }];
  const fixed = setLastWallLength(room, 3000);
  assert.deepEqual(fixed[1], { x: 3000, y: 0 });
  assert.equal(wallLength(fixed), 3000);
  // On a wall that is not square, the direction is kept and only the length changes.
  const diag = [{ x: 0, y: 0 }, { x: 3000, y: 4000 }];
  const longer = setLastWallLength(diag, 10000);
  assert.equal(wallLength(longer), 10000);
  assert.equal(Math.round((longer[1]!.y / longer[1]!.x) * 100) / 100, Math.round((4000 / 3000) * 100) / 100, 'the angle is the one he drew');
  assert.deepEqual(setLastWallLength([{ x: 0, y: 0 }], 3000), [{ x: 0, y: 0 }], 'one corner is not a wall');
});
