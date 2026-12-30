import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { planSvg } from '../src/render2d/planSvg';
import { wallFrames } from '../src/core/room';
import type { Project } from '../src/core/types';

/**
 * «رقم حيطة مايقعدش على خط قياس، ومايبقاش معلّق من غير وصل.»
 *
 * The numbers sat outside the wall, on the dimension chains: one between «1000» and «650» cutting the chain line,
 * another between the two overall chains, and the wall with no cabinets had its number hung in the white under the
 * plan. They stand inside the room now, beside their own wall, clear of the cabinets that are against it.
 */
const reference = (): Project => {
  const raw = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
  return raw.project ?? raw;
};

const insideRoom = (room: Array<{ x: number; y: number }>, px: number, py: number): boolean => {
  let hit = false;
  for (let i = 0, j = room.length - 1; i < room.length; j = i++) {
    const a = room[i]!, b = room[j]!;
    if ((a.y > py) !== (b.y > py) && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
};

test('every wall number stands inside the room, beside its own wall, and on nothing', () => {
  const p = reference();
  const svg = planSvg(p, { fontScale: 2, legend: true });
  const badges = [...svg.matchAll(/<circle cx="(-?[\d.]+)" cy="(-?[\d.]+)" r="[\d.]+" fill="#ffffff" stroke="#222" stroke-width="[\d.]+" data-kind="wall-number" data-wall="(\d+)"/g)]
    .map((m) => ({ x: Number(m[1]), y: Number(m[2]), wall: Number(m[3]) }));
  assert.equal(badges.length, p.room.length, 'one number per wall');
  const frames = wallFrames(p.room);
  for (const b of badges) {
    assert.ok(insideRoom(p.room, b.x, b.y), `wall ${b.wall + 1}: the number is inside the room`);
    const f = frames[b.wall]!;
    // Distance from the wall's own line, along its inward normal.
    const dx = f.b.x - f.a.x, dy = f.b.y - f.a.y;
    const len = Math.hypot(dx, dy) || 1;
    const dist = Math.abs(((b.x - f.a.x) * dy - (b.y - f.a.y) * dx) / len);
    assert.ok(dist > p.wallThickness, `wall ${b.wall + 1}: inside the wall face (${dist.toFixed(0)} mm)`);
    // Beside its wall, not adrift in the middle: no farther than the deepest run on that wall plus the badge.
    const deepest = Math.max(0, ...p.units
      .filter((u) => u.shape === 'straight' && u.wall === b.wall)
      .map((u) => (u as { depth: number }).depth));
    assert.ok(dist <= deepest + p.wallThickness + 200, `wall ${b.wall + 1}: ${dist.toFixed(0)} mm from its wall (deepest run ${deepest})`);
  }
  // Two numbers never land on each other.
  for (let i = 0; i < badges.length; i++) for (let j = i + 1; j < badges.length; j++) {
    const d = Math.hypot(badges[i]!.x - badges[j]!.x, badges[i]!.y - badges[j]!.y);
    assert.ok(d > 120, `numbers ${i + 1} and ${j + 1} are ${d.toFixed(0)} mm apart`);
  }
});
