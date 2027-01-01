import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { lastCrowdedBadges, linesThroughDimensionLabels, planSvg } from '../src/render2d/planSvg';

/**
 * The plan prints no line through a number, and says so when it cannot.
 *
 * The collision pass was built from measurements on the finished page — 51 collisions down to none — and a measurement
 * with no test around it is a number that comes back. This is that measurement, on the drawing itself: every dimension
 * number's own box (turned by its own rotation) against every dimension line.
 *
 * The second half is the rule the owner set: a badge that finds no clear spot does not disappear and does not pretend.
 * It is named. If a change makes more badges crowded, this fails and names them.
 */
const fixtures = ['user-kitchen-2400x2100', 'user-kitchen-3000x2400', 'user-kitchen-4100x3600'] as const;
const plan = (fx: string): string => {
  const p = migrateProject(JSON.parse(readFileSync(new URL(`./fixtures/${fx}.kcad.json`, import.meta.url), 'utf8')));
  return planSvg(p, { fontScale: 2, legend: false });
};

test('no dimension line is drawn through a dimension number', () => {
  for (const fx of fixtures) {
    assert.equal(linesThroughDimensionLabels(plan(fx)), 0, `${fx}: a dimension line still runs through a number`);
  }
});

test('a badge that cannot clear the ink around it is named, not hidden', () => {
  lastCrowdedBadges.length = 0;
  const before = lastCrowdedBadges.length;
  for (const fx of fixtures) plan(fx);
  const named = lastCrowdedBadges.slice(before).map((b) => b.id).sort();
  assert.deepEqual(named, ['u_0uzjkf9a', 'u_qqs1ed40', 'u_xov3c65t'], 'the badges with no clear spot are exactly these');
});
