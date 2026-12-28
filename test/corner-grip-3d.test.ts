import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gripSpotOnLeaf } from '../src/render3d/scene';
import type { Vec } from '../src/core/geometry';
import { cornerGrip, cornerLeaves, cornerOpen } from '../src/core/corner';
import { migrateProject } from '../src/model/project';

/** On the leaf, allowing for a point that sits exactly on its edge: the bar is centred on that line by design. */
function onLeaf(q: Vec, quad: Vec[]): boolean {
  for (let i = 0; i < quad.length; i++) {
    const a = quad[i]!, b = quad[(i + 1) % quad.length]!;
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    if (Math.hypot(q.x - (a.x + t * dx), q.y - (a.y + t * dy)) <= 1) return true;
  }
  return false;
}

/**
 * The grip on a corner leaf, in the 3D. It was measured along points[0]→points[1] as if that edge were the leaf's
 * length; on a mirrored corner that edge is the leaf's 20 mm thickness, so the bar landed 327 mm past the door — a
 * grip standing on its own in mid-air beside the cabinet.
 */

test('a grip lands on the leaf whichever edge its quad lists first', () => {
  const leaf = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 400 }, { x: 0, y: 400 }];
  const mirrored = [{ x: 0, y: 0 }, { x: 0, y: 400 }, { x: 20, y: 400 }, { x: 20, y: 0 }];
  for (const quad of [leaf, mirrored]) {
    const spot = gripSpotOnLeaf(quad, 330)!;
    assert.ok(spot, 'a spot is found');
    assert.ok(onLeaf(spot.at, quad), 'the grip is on the leaf');
    // and it is measured from an end: 330 mm along a 400 mm leaf, never 330 mm along a 20 mm edge
    const along = Math.min(Math.abs(spot.at.y - 0), Math.abs(400 - spot.at.y));
    assert.ok(Math.abs(along - 70) < 1, `70 mm from the far end, got ${along}`);
  }
});

test('every corner in his kitchen carries its grip on its own open leaf', () => {
  const p = migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));
  let checked = 0;
  for (const u of p.units) {
    if (u.shape !== 'corner') continue;
    const grip = cornerGrip(u);
    if (!grip) continue;
    const pose = cornerOpen(p.room, u).leaves.find((q) => q.side === grip.side);
    assert.ok(pose, `${u.id}: the grip's leaf is drawn`);
    const spot = gripSpotOnLeaf(pose!.points, grip.alongMm)!;
    assert.ok(spot && onLeaf(spot!.at, pose!.points), `${u.id}: the grip is on the leaf, not in the air`);
    assert.ok(spot!.at.y > 0 || spot!.at.x > 0);
    checked += 1;
  }
  assert.equal(checked, 4, 'all four corner units in his kitchen');
});

test('a corner grip stays inside its own leaf: never past the free end, never above the top edge', () => {
  const p = migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));
  let checked = 0;
  for (const u of p.units) {
    if (u.shape !== 'corner') continue;
    const grip = cornerGrip(u);
    const leaf = cornerLeaves(u).find((l) => l.side === grip?.side);
    const pose = cornerOpen(p.room, u).leaves.find((q) => q.side === grip?.side);
    if (!grip || !leaf || !pose) continue;
    // Along the leaf: the grip is measured from the hinge end and is 18 mm thick, so it must end inside the width.
    assert.ok(grip.alongMm > 0 && grip.alongMm < leaf.width, `${u.id}: along ${grip.alongMm} inside ${leaf.width}`);
    // Up the leaf: a vertical grip runs bar.w tall. Measured with its thickness instead, a base corner's grip ended
    // 82 mm ABOVE the top edge of its own door.
    const barHeight = grip.vertical ? grip.bar.w : grip.bar.h;
    const z0 = pose.z0 + grip.heightMm;
    const z1 = z0 + barHeight;
    assert.ok(z0 >= pose.z0 - 0.5, `${u.id}: grip bottom ${Math.round(z0)} not below the leaf bottom ${Math.round(pose.z0)}`);
    assert.ok(z1 <= pose.z1 + 0.5, `${u.id}: grip top ${Math.round(z1)} inside the leaf top ${Math.round(pose.z1)}`);
    checked += 1;
  }
  assert.equal(checked, 4);
});
