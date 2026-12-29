import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildScene } from '../src/render3d/scene';
import { createProject } from '../src/model/project';
import { newUnitOr } from '../src/ui/logic';
import type { Project, Unit } from '../src/core/types';

/** Everything the scene draws for one unit, by the unit's own id. */
const partsOf = (p: Project, id: string): number => {
  const s = buildScene(p);
  const polys = s.polygons.filter((q) => q.unitId === id).length;
  const boxes = s.boxes.filter((b) => b.unitId === id).length;
  return polys + boxes;
};

const withUnit = (u: Unit): Project => ({ ...createProject({ name: 't', width: 4100, length: 3600 }), units: [u] });

/**
 * The rule his verification desk set on build 263: a free-standing unit is the same unit. A water cooler that is seven
 * parts on wall 0 was one plain box in the middle of the room, because the parts were built off the wall frame only.
 */
test('a free-standing unit is built from the same parts as the same unit on a wall', () => {
  for (const key of ['cooler', 'applianceColumn', 'trolley'] as const) {
    const made = newUnitOr(createProject({ name: 't', width: 4100, length: 3600 }), key, 0, key);
    assert.ok(made.unit, `${key} is added`);
    const onWall = made.unit!;
    const wallParts = partsOf(withUnit(onWall), onWall.id);
    assert.ok(wallParts > 1, `${key} on a wall is more than one box (got ${wallParts})`);

    const free = { ...onWall, shape: 'free', pos: { x: 2050, y: 1800 }, rot: 0 } as Unit;
    const freeParts = partsOf(withUnit(free), onWall.id);
    assert.equal(freeParts, wallParts, `${key} free gives ${freeParts} parts, on a wall ${wallParts}`);
  }
});

test("a free-standing unit's leaf opens in the swing view", () => {
  const p = createProject({ name: 't', width: 4100, length: 3600 });
  const col = newUnitOr(p, 'applianceColumn', 0, 'عمود أجهزة').unit!;
  const free = { ...col, shape: 'free', pos: { x: 2050, y: 1800 }, rot: 0 } as Unit;
  const leaf = (swing: 'closed' | 'all'): number[] => {
    const s = buildScene({ ...p, units: [free] }, { swing: { mode: swing } });
    const front = s.polygons.find((q) => q.id === `${free.id}-front0`);
    assert.ok(front, 'the leaf is on the free unit');
    return front!.points.flatMap((q) => [Math.round(q.x), Math.round(q.y)]);
  };
  const shut = leaf('closed');
  const open = leaf('all');
  assert.notDeepEqual(open, shut, 'the leaf turns about its hinge when the swing view opens it');
  // It opens out of the front face, not into the carcass: the leaf's own front corner moves away from the unit's centre.
  const cx = 2050, cy = 1800;
  const far = (pts: number[]): number => Math.max(...pts.filter((_, i) => i % 2 === 0).map((x, i) => Math.hypot(x - cx, pts[i * 2 + 1]! - cy)));
  assert.ok(far(open) > far(shut), 'and it swings outward');
});
