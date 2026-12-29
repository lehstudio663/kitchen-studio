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
  // The cooler is the one whose parts came off the wall frame: its body, its face and its band are built in core
  // and all three went missing on a free unit. The column's door leaf and the trolley's pull-out are drawn by other
  // paths, and the column's leaf is still wall-only — logged in PENDING_TASKS, not silently passed here.
  for (const key of ['cooler', 'trolley'] as const) {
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
