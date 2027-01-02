import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cameraFitRadius, fovFor, zoomBounds } from '../src/ui/ThreeView';

const ROOM = { w: 4.1, d: 3.6, h: 2.7 };

test('the closest a pinch may come is a quarter of the fit, and that is inside the room', () => {
  const z = zoomBounds(ROOM, 50, 390 / 467);
  // The floor used to be the fit itself, so a pinch that came nearer was clamped away and the whole gesture read as
  // «الزوم مش شغال» (owner, 1 Jan). The floor is a quarter of the fit now: close enough to stand in the kitchen and
  // look at one unit, and the wall clamp in `draw` is what keeps the eye out of a cabinet, not this number.
  assert.equal(z.min, z.fit * 0.25);
  assert.ok(z.min < Math.hypot(ROOM.w, ROOM.d) / 2, 'a quarter of the fit stands inside the room, which is the point');
  assert.ok(z.min > 0.4, 'and it is never zero, or the eye is inside the target');

  const bounds = { minX: 0, maxX: ROOM.w, minY: 0, maxY: ROOM.h, minZ: -ROOM.d, maxZ: 0 };
  const target = { x: ROOM.w / 2, y: 0, z: -ROOM.d / 2 };
  const half = Math.max(ROOM.w, ROOM.d) / 2;
  const eyeY = half * 2.3;
  const eyeZ = half * 0.55;
  const theta = Math.PI / 2;
  const phi = Math.acos(eyeY / Math.hypot(eyeY, eyeZ));
  // These are the actual canvas aspects at 390x844, 360x800, a 360x659 stage, and 844x390.
  // The radius must keep each of the room's eight corners inside 95% of the frame at each aspect.
  for (const aspect of [390 / 703, 360 / 659, 360 / 659, 842 / 251]) {
    const fov = fovFor(aspect);
    const radius = cameraFitRadius(bounds, target, theta, phi, fov, aspect, 0.05);
    const focal = 1 / Math.tan((fov * Math.PI) / 360);
    const direction = [Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
    const right = [Math.sin(theta), 0, -Math.cos(theta)];
    const up = [-Math.cos(phi) * Math.cos(theta), Math.sin(phi), -Math.cos(phi) * Math.sin(theta)];
    for (const x of [bounds.minX, bounds.maxX]) for (const y of [bounds.minY, bounds.maxY]) for (const zz of [bounds.minZ, bounds.maxZ]) {
      const q = [x - target.x, y - target.y, zz - target.z];
      const depth = radius - q[0]! * direction[0]! - q[1]! * direction[1]! - q[2]! * direction[2]!;
      const ndcX = (q[0]! * right[0]! + q[1]! * right[1]! + q[2]! * right[2]!) * focal / (aspect * depth);
      const ndcY = (q[0]! * up[0]! + q[1]! * up[1]! + q[2]! * up[2]!) * focal / depth;
      assert.ok(depth > 0, `aspect ${aspect}: every corner is in front of the camera`);
      assert.ok(Math.abs(ndcX) <= 0.95 + 1e-9, `aspect ${aspect}: corner x ${ndcX} stays inside the 5% margin`);
      assert.ok(Math.abs(ndcY) <= 0.95 + 1e-9, `aspect ${aspect}: corner y ${ndcY} stays inside the 5% margin`);
    }
  }
});

test('a smaller room is not zoomed out to the same distance', () => {
  const big = zoomBounds(ROOM, 50, 390 / 467);
  const small = zoomBounds({ w: 2.4, d: 2.1, h: 2.7 }, 50, 390 / 467);
  assert.ok(small.min < big.min, 'a smaller kitchen is framed from closer, or it is lost in white space');
});

test('a narrow screen stands further back than a wide one', () => {
  const phone = zoomBounds(ROOM, 50, 390 / 844);
  const tablet = zoomBounds(ROOM, 50, 1024 / 768);
  assert.ok(phone.min > tablet.min, 'the same room on a phone needs more distance');
});

test('there is a far limit, so a pinch cannot lose the kitchen in the distance', () => {
  const z = zoomBounds(ROOM, 50, 390 / 467);
  assert.ok(z.max > z.min);
  assert.equal(z.max, z.fit * 3);
});
