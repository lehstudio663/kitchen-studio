import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildScene } from '../src/render3d/scene';
import { createProject } from '../src/model/project';
import { newUnitOr } from '../src/ui/logic';
import type { Project, Unit } from '../src/core/types';

/**
 * «الترولي خليه زي باقي الوحدات يتحط على أي جنب مش في نص المطبخ كده».
 *
 * The trolley is a free-standing unit with a pull-out box, and a free-standing unit carries its own frame: the face
 * it is drawn on and the direction its box travels are the unit's own axes, not a wall's. That means every side of
 * the room is the same unit turned, and the middle of the room is one more placement of it. These checks hold the
 * four sides and the middle together, and they check the one thing the pull has to do anywhere it stands: the box
 * comes OUT of the face, away from the wall it is standing against.
 */

const room = { width: 4100, length: 3600 };
const base = (): Project => createProject({ name: 'trolley-sides', ...room });

const trolleyOnWall = (): Unit => {
  const made = newUnitOr(base(), 'trolley', 0, 'ترولي');
  assert.ok(made.unit, 'the trolley is added on a wall');
  return made.unit!;
};

/** A free-standing unit carries its own placement; the wall form of the same unit has neither. */
type Placed = Unit & { pos?: { x: number; y: number }; rot?: number };

/** The unit's own outward normal, from the same rotation the renderer uses. */
const normalOf = (u: Unit): { x: number; y: number } => {
  const rot = (((u as Placed).rot ?? 0) * Math.PI) / 180;
  return { x: -Math.sin(rot), y: Math.cos(rot) };
};

/** Where the pulled front sits, and how far it moved from where it sits shut. */
const pullOf = (p: Project, u: Unit): { moved: number; out: number; parts: number } => {
  const s = buildScene(p, { swing: { mode: 'all' } });
  const face = s.polygons.find((q) => q.id === `${u.id}-front0`);
  assert.ok(face, `${u.id} draws its front`);
  const shut = buildScene(p, { swing: { mode: 'closed' } }).polygons.find((q) => q.id === `${u.id}-front0`);
  assert.ok(shut, `${u.id} draws its front when shut`);
  const mid = (pts: { x: number; y: number }[]): { x: number; y: number } => ({
    x: pts.reduce((a, q) => a + q.x, 0) / pts.length,
    y: pts.reduce((a, q) => a + q.y, 0) / pts.length,
  });
  const a = mid(face.points), b = mid(shut.points);
  const n = normalOf(u);
  const d = { x: a.x - b.x, y: a.y - b.y };
  const parts = s.polygons.filter((q) => q.unitId === u.id).length + s.boxes.filter((b2) => b2.unitId === u.id).length;
  return { moved: Math.hypot(d.x, d.y), out: d.x * n.x + d.y * n.y, parts };
};

const free = (u: Unit, pos: { x: number; y: number }, rot: number): Unit => ({ ...u, shape: 'free', pos, rot } as unknown as Unit);

test('the trolley stands on every side of the room, and its box comes out into the room on each', () => {
  const wall = trolleyOnWall();
  const wallParts = pullOf({ ...base(), units: [wall] }, wall).parts;
  assert.ok(wallParts > 3, `the trolley on a wall is more than a box (got ${wallParts} parts)`);

  const sides: Array<[string, Unit]> = [
    // the long wall on the right of the plan (wall 1, x = 4100): face points back into the room, -x
    ['right wall', free(wall, { x: room.width - 300, y: 1800 }, 90)],
    // the long wall on the left (wall 3, x = 0): face points +x
    ['left wall', free(wall, { x: 300, y: 1800 }, 270)],
    // the short far wall (wall 2, y = 3600): face points -y
    ['short wall', free(wall, { x: 2050, y: room.length - 300 }, 180)],
    // the middle of the room, which is a placement like any other
    ['the middle', free(wall, { x: 2050, y: 1800 }, 0)],
  ];

  for (const [name, u] of sides) {
    const p = { ...base(), units: [u] };
    const r = pullOf(p, u);
    assert.equal(r.parts, wallParts, `${name}: the same unit, the same parts (${r.parts} against ${wallParts})`);
    assert.ok(r.moved > 300, `${name}: the box comes out (moved ${Math.round(r.moved)} mm)`);
    // The pull is along the unit's own normal, not sideways: the displacement is the face going away from the wall.
    assert.ok(r.out > 0.98 * r.moved, `${name}: the box travels out of the face (${Math.round(r.out)} of ${Math.round(r.moved)} mm along the normal)`);
  }
});

test('a trolley on the right wall comes out to the left, and one on the left wall comes out to the right', () => {
  const wall = trolleyOnWall();
  const right = free(wall, { x: room.width - 300, y: 1800 }, 90);
  const left = free(wall, { x: 300, y: 1800 }, 270);
  const faceX = (u: Unit): number => {
    const s = buildScene({ ...base(), units: [u] }, { swing: { mode: 'all' } });
    const f = s.polygons.find((q) => q.id === `${u.id}-front0`);
    assert.ok(f, 'front');
    return f!.points.reduce((a, q) => a + q.x, 0) / f!.points.length;
  };
  assert.ok(faceX(right) < (right as Placed).pos!.x, 'the right wall unit opens away from its wall');
  assert.ok(faceX(left) > (left as Placed).pos!.x, 'the left wall unit opens away from its wall');
});
