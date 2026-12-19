import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dot, sub } from '../src/core/geometry';
import { wallFrames } from '../src/core/room';
import { unitFootprint } from '../src/core/units';
import type { CornerUnit, StraightUnit } from '../src/core/types';
import { sampleKitchen } from '../src/model/sample';

/** Extent of a footprint along the wall direction, mm. */
function extentAlong(room: ReturnType<typeof sampleKitchen>['room'], u: StraightUnit): number {
  const f = wallFrames(room)[u.wall]!;
  const pts = unitFootprint(room, u).map((p) => dot(sub(p, f.a), f.u));
  return Math.max(...pts) - Math.min(...pts);
}

test('a unit prints the width it actually occupies along its wall, within 0.1 mm', () => {
  const p = sampleKitchen();
  for (const u of p.units) {
    if (u.shape !== 'straight') continue;
    const drawn = extentAlong(p.room, u);
    assert.ok(Math.abs(drawn - u.width) < 0.1, `${u.name} ${u.id}: printed ${u.width}, drawn ${drawn.toFixed(1)}`);
  }
});

test('a corner unit prints the legs it actually occupies on each of its walls, within 0.1 mm', () => {
  const p = sampleKitchen();
  const frames = wallFrames(p.room);
  for (const u of p.units) {
    if (u.shape !== 'corner') continue;
    const c = u as CornerUnit;
    const pts = unitFootprint(p.room, c);
    const fA = frames[c.vertex]!;
    const fB = frames[(c.vertex - 1 + frames.length) % frames.length]!;
    const spanA = Math.max(...pts.map((q) => dot(sub(q, fA.a), fA.u))) - Math.min(...pts.map((q) => dot(sub(q, fA.a), fA.u)));
    const spanB = Math.max(...pts.map((q) => dot(sub(q, fB.a), fB.u))) - Math.min(...pts.map((q) => dot(sub(q, fB.a), fB.u)));
    assert.ok(Math.abs(spanA - c.legA) < 0.1, `corner legA printed ${c.legA}, drawn ${spanA.toFixed(1)}`);
    assert.ok(Math.abs(spanB - c.legB) < 0.1, `corner legB printed ${c.legB}, drawn ${spanB.toFixed(1)}`);
  }
});
