import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { wallFrames } from '../src/core/room';
import { nearestWall, distanceToWall } from '../src/render2d/wallPick';
import { planSvg } from '../src/render2d/planSvg';
import type { Project } from '../src/core/types';

/**
 * A tap on a wall picks that wall, and a tap in the middle of the floor picks nothing.
 *
 * The plan is read wall by wall - «الحيطة دي كام؟» - and there was no way to ask it: the tap cleared the selection. The
 * rule is checked here on the fixture's own four walls, at the middle of each and at the centre of the room.
 */
const project = migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'))) as Project;

test('the middle of each wall picks that wall, 200 mm off its face', () => {
  const frames = wallFrames(project.room);
  for (let i = 0; i < frames.length; i += 1) {
    const f = frames[i]!;
    const at = { x: f.a.x + f.u.x * (f.length / 2) - f.n.x * 200, y: f.a.y + f.u.y * (f.length / 2) - f.n.y * 200 };
    const hit = nearestWall(project, at);
    assert.ok(hit, `wall ${i}: the tap found no wall`);
    assert.equal(hit!.wall, i, `wall ${i}: picked wall ${hit!.wall}`);
    assert.ok(Math.abs(hit!.distance - 200) < 1, `wall ${i}: distance ${hit!.distance.toFixed(1)} mm, expected 200`);
  }
});

test('the middle of the room picks no wall', () => {
  const xs = project.room.map((p) => p.x);
  const ys = project.room.map((p) => p.y);
  const centre = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  assert.equal(nearestWall(project, centre), null, 'the floor is not a wall');
  assert.ok(distanceToWall(project, 0, centre) > 1000, 'and it is further than a thumb from the first wall');
});

/**
 * The picked wall is named on the plan, not only coloured.
 *
 * The overlay lit the wall and drew no name at all, so the screen said «something is selected» and nothing about which
 * wall - the one question the selection exists to answer. The name is part of the drawing now.
 */
test('the plan draws the picked wall and its name', () => {
  const plain = planSvg(project, { fontScale: 2.4 });
  assert.equal(/data-kind="wall-highlight"/.test(plain), false, 'nothing is highlighted until a wall is picked');
  const picked = planSvg(project, { fontScale: 2.4, selectedWall: 1 });
  assert.match(picked, /data-kind="wall-highlight" data-wall="1"/, 'the picked wall is drawn');
  assert.match(picked, /data-kind="wall-name" data-wall="1"/, 'and it is named');
  const name = /<text[^>]*data-kind="wall-name"[^>]*>([^<]*)</.exec(picked)?.[1] ?? '';
  assert.match(name, /حيطة/, `the name says which wall: ${name}`);
  assert.match(name, /2/, `and counts from one, so wall index 1 is «حيطة 2»: ${name}`);
});
