import assert from 'node:assert/strict';
import { test } from 'node:test';
import { slantedRoom, wallFrames } from '../src/core/room';
import { createProject } from '../src/model/project';
import { planSvg } from '../src/render2d/planSvg';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { addUnit } from '../src/model/commands';

/**
 * A wall that is not square to the others is still a wall.
 *
 * Every length on a drawing is a true length, taken along the wall itself. On a slanted wall the bounding box is
 * longer than the wall, so anything that measures the box prints a number the workshop cannot use.
 */
const room = slantedRoom(4000, 3000, 800, 800);

test('the slanted room has five walls and the slant is its true length', () => {
  const frames = wallFrames(room);
  assert.equal(frames.length, 5);
  const slant = frames[2]!;
  // from (4000, 2200) to (3200, 3000): 800 across and 800 down
  assert.ok(Math.abs(slant.length - Math.hypot(800, 800)) < 0.01, `slant length ${slant.length}`);
  assert.ok(Math.abs(Math.abs(slant.u.x) - Math.SQRT1_2) < 1e-9, 'and it runs at 45°');
});

test('the plan draws the slanted wall as a wall, and the chain gives it its own length', () => {
  const p = { ...createProject({ name: 'مايل', width: 4000, length: 3000 }), room };
  const svg = planSvg(p, { legend: true });
  // The overall dimension of the slanted wall is its true length, 1131 mm, not the 800 of the box it spans.
  assert.ok(svg.includes('1131'), 'the slanted wall carries its own length');
});

test('a unit stands on the slanted wall and its elevation is drawn straight on', () => {
  const p = { ...createProject({ name: 'مايل', width: 4000, length: 3000 }), room };
  const withUnit = addUnit({ shape: 'straight', id: 'u1', name: 'قاعدة', category: 'base', wall: 2, along: 100, width: 600, depth: 600, height: 900, elevation: 0 } as never)(p);
  const svg = elevationSvg(withUnit, 2, { date: new Date('2026-12-29T00:00:00Z') });
  assert.ok(svg.includes('1131'), 'the elevation sheet is the wall\'s own length');
  assert.ok(svg.includes('data-scale'), 'and it still states its scale');
});
