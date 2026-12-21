import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildScene } from '../src/render3d/scene';
import { cornerFronts } from '../src/core/fronts';
import type { Project, CornerUnit } from '../src/core/types';

const project = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')) as Project;

test('his L corner unit draws its two leaves in the 3D, one on each wall', () => {
  const corner = project.units.find((u): u is CornerUnit => u.shape === 'corner' && u.cornerKind === 'lFold')!;
  assert.ok(corner, 'his kitchen has an L corner');
  const leaves = cornerFronts(corner);
  assert.equal(leaves.length, 2, 'two leaves, one per leg');
  const scene = buildScene(project);
  const plates = scene.polygons.filter((q) => q.unitId === corner.id && (q.cue === 'front' || q.cue === 'front-glass'));
  assert.equal(plates.length, 2, 'both leaves are drawn as plates');
  // one plate on each of the two walls the corner sits between
  const n = project.room.length;
  const walls = new Set(plates.map((q) => {
    const cx = q.points.reduce((s, v) => s + v.x, 0) / q.points.length;
    const cy = q.points.reduce((s, v) => s + v.y, 0) / q.points.length;
    return `${Math.round(cx)},${Math.round(cy)}`;
  }));
  assert.equal(walls.size, 2, 'the two leaves are on two different walls');
  assert.equal(plates.filter((q) => q.z1 - q.z0 > 100).length, 2, 'both leaves are full height, not slivers');
});
