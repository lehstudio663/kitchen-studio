import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isConvex, signedArea } from '../src/core/geometry';
import { doorSwingPolygon } from '../src/core/openings';
import {
  boundingSize,
  interiorAngle,
  lRoom,
  normalizeRoom,
  rectRoom,
  setWallLength,
  uRoom,
  wallFrames,
} from '../src/core/room';
import type { CornerUnit, Opening } from '../src/core/types';
import { cornerProblem, isSymmetric135, unitFootprint, unitSizeMm, unitSpans } from '../src/core/units';

const room = rectRoom(4100, 3600);

const corner = (vertex: number): CornerUnit => ({
  shape: 'corner', id: `c${vertex}`, name: 'corner', category: 'base', vertex,
  legA: 900, legB: 900, depthA: 600, depthB: 600, height: 850, elevation: 0,
});

test('wall frames: lengths and inward normals for the rectangle', () => {
  const f = wallFrames(room);
  assert.deepEqual(f.map((w) => w.length), [4100, 3600, 4100, 3600]);
  assert.deepEqual(f.map((w) => [w.n.x, w.n.y]), [[0, 1], [-1, 0], [0, -1], [1, 0]]);
});

test('normalizeRoom flips counter-clockwise input', () => {
  const ccw = [...room].reverse();
  assert.ok(signedArea(ccw) < 0);
  assert.ok(signedArea(normalizeRoom(ccw)) > 0);
});

test('interior angles: 90 for rectangle, 270 at the reflex corner of an L', () => {
  assert.ok([0, 1, 2, 3].every((k) => Math.abs(interiorAngle(room, k) - 90) < 1e-9));
  const l = lRoom(4000, 3000, 1000, 1000);
  const angles = l.map((_, k) => Math.round(interiorAngle(l, k)));
  assert.deepEqual(angles, [90, 90, 90, 270, 90, 90]);
});

test('135-degree corner unit: exact pentagon, area, 45-degree chamfer', () => {
  const fp = unitFootprint(room, corner(0));
  assert.deepEqual(fp.map((p) => [p.x, p.y]), [[0, 0], [900, 0], [900, 600], [600, 900], [0, 900]]);
  assert.equal(Math.abs(signedArea(fp)), 900 * 900 - (300 * 300) / 2);
  assert.ok(isConvex(fp));
  assert.ok(isSymmetric135(corner(0)));
  assert.equal(cornerProblem(room, corner(0)), null);
});

test('corner unit spans: consumes legA on its wall and legB at the END of the previous wall', () => {
  assert.deepEqual(unitSpans(room, corner(0)), [
    { wall: 0, from: 0, to: 900 },
    { wall: 3, from: 2700, to: 3600 },
  ]);
});

test('corner units fit all four corners of the rectangle and touch the real corner point', () => {
  const corners = [[0, 0], [4100, 0], [4100, 3600], [0, 3600]];
  for (let k = 0; k < 4; k++) {
    const fp = unitFootprint(room, corner(k));
    assert.ok(fp.some((p) => Math.abs(p.x - corners[k]![0]!) < 1e-9 && Math.abs(p.y - corners[k]![1]!) < 1e-9), `corner ${k}`);
    assert.ok(isConvex(fp));
    assert.ok(fp.every((p) => p.x >= -1e-9 && p.x <= 4100 + 1e-9 && p.y >= -1e-9 && p.y <= 3600 + 1e-9), `inside ${k}`);
  }
});

test('corner unit on a non-90-degree corner is rejected', () => {
  const l = lRoom(4000, 3000, 1000, 1000);
  assert.match(cornerProblem(l, corner(3)) ?? '', /270/);
});

test('setWallLength keeps a rectangle rectangular and changes the opposite wall too', () => {
  const r = setWallLength(room, 0, 5000);
  assert.deepEqual(wallFrames(r).map((w) => w.length), [5000, 3600, 5000, 3600]);
  assert.deepEqual(boundingSize(r), { width: 5000, length: 3600 });
});

test('setWallLength on an L-shaped room preserves all right angles', () => {
  const l = lRoom(4000, 3000, 1000, 1000);
  const r = setWallLength(l, 0, 4500);
  assert.ok(r.every((_, k) => Math.abs(interiorAngle(r, k) - [90, 90, 90, 270, 90, 90][k]!) < 1e-9));
  assert.equal(boundingSize(r).width, 4500);
});

test('setWallLength refuses non-rectilinear rooms instead of corrupting them', () => {
  const skew = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1200, y: 800 }, { x: 0, y: 1000 }];
  // Refused in the owner's own words, not with an English sentence on a workshop screen.
  assert.throws(() => setWallLength(skew, 0, 1100), /مايلة/);
});

test('uRoom is a valid clockwise polygon', () => {
  const u = uRoom(4000, 3000, 1500, 1200);
  assert.ok(signedArea(u) > 0);
  assert.equal(u.length, 8);
});

test('door swing is a quarter disc into the room', () => {
  const door: Opening = { id: 'd', kind: 'door', wall: 1, along: 1400, width: 900, sill: 0, head: 2100, hinge: 'start', swing: 'in' };
  const poly = doorSwingPolygon(room, door)!;
  assert.deepEqual([poly[0]!.x, poly[0]!.y], [4100, 1400]); // hinge on the east wall
  assert.ok(poly.every((p) => p.x <= 4100 + 1e-9 && p.x >= 3200 - 1e-9));
  assert.ok(isConvex(poly));
  assert.equal(doorSwingPolygon(room, { ...door, swing: 'out' }), null);
});

import { planSvg as planSvgFs } from '../src/render2d/planSvg';
import { sampleKitchen as sampleFs } from '../src/model/sample';
import { sampleKitchen } from '../src/model/sample';
test('planSvg fontScale enlarges text only (screen legibility), default output unchanged in size', () => {
  const a = planSvgFs(sampleFs());
  const b = planSvgFs(sampleFs(), { fontScale: 2 });
  assert.ok(a.includes('font-size="70"'));
  assert.ok(b.includes('font-size="140"'));
  assert.equal(/viewBox="([^"]+)"/.exec(a)?.[1], /viewBox="([^"]+)"/.exec(b)?.[1]);
});

test('a unit reports its own size, not the union of everything it is drawn from', () => {
  const p = sampleKitchen();
  const base = p.units.find((u) => u.shape === 'straight' && u.width >= 500)!;
  if (base.shape !== 'straight') throw new Error('unreachable');
  assert.deepEqual(unitSizeMm(base), { w: base.width, d: base.depth, h: base.height });
  const corner = p.units.find((u) => u.shape === 'corner');
  if (corner && corner.shape === 'corner') assert.deepEqual(unitSizeMm(corner), { w: corner.legA, d: corner.legB, h: corner.height });
});
