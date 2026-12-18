import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  convexPenetration,
  distanceOutside,
  isConvex,
  offsetPolygon,
  pointInPolygon,
  signedArea,
} from '../src/core/geometry';
import { rectRoom } from '../src/core/room';

const rect = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

test('signedArea is positive for the app orientation and equals the real area', () => {
  assert.equal(signedArea(rectRoom(4100, 3600)), 4100 * 3600);
});

test('offsetPolygon moves a rectangle outward/inward exactly', () => {
  const outer = offsetPolygon(rectRoom(4100, 3600), -100);
  assert.deepEqual(outer.map((p) => [p.x, p.y]), [
    [-100, -100],
    [4200, -100],
    [4200, 3700],
    [-100, 3700],
  ]);
  const inner = offsetPolygon(rectRoom(4100, 3600), 100);
  assert.equal(signedArea(inner), 3900 * 3400);
});

test('convexPenetration: overlap, touching, disjoint', () => {
  assert.equal(convexPenetration(rect(0, 0, 600, 600), rect(500, 0, 600, 600)), 100);
  assert.equal(convexPenetration(rect(0, 0, 600, 600), rect(600, 0, 600, 600)), 0);
  assert.equal(convexPenetration(rect(0, 0, 600, 600), rect(700, 0, 600, 600)), 0);
});

test('pointInPolygon and distanceOutside', () => {
  const r = rectRoom(1000, 1000);
  assert.equal(pointInPolygon({ x: 500, y: 500 }, r), true);
  assert.equal(distanceOutside({ x: 500, y: 500 }, r), 0);
  assert.equal(distanceOutside({ x: 1100, y: 500 }, r), 100);
  assert.equal(distanceOutside({ x: 1000, y: 500 }, r), 0); // on the boundary
});

test('isConvex', () => {
  assert.equal(isConvex(rectRoom(10, 10)), true);
  assert.equal(
    isConvex([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 5, y: 3 },
      { x: 0, y: 10 },
    ]),
    false,
  );
});
