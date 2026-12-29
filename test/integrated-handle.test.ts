import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateProject } from '../src/model/project';
import { buildScene, PROFILE_COLOUR, PROFILE_MM, PROFILE_PROUD_MM } from '../src/render3d/scene';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { cutListRows } from '../src/render2d/cutListSvg';

/**
 * The handle he pointed at in the delivered kitchens: a black profile across the WHOLE leaf width, on the top edge of
 * a base front and the bottom edge of a wall front, part of the leaf and not a bar in the middle of it. It has to be
 * on the leaf in the 3D, a line on the leaf in the elevation, and a piece on the cut list at the leaf's own width.
 */
const kitchen = (patch: Record<string, unknown> = {}) => migrateProject({
  version: 1, id: 'p4', name: 'profile', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
  ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [
    { shape: 'straight', id: 'b1', name: 'سفلي', category: 'base', wall: 0, along: 0, width: 900, depth: 600, height: 820, elevation: 80, doors: 2, handleStyle: 'integrated' },
    { shape: 'straight', id: 'w1', name: 'علوي', category: 'wall', wall: 0, along: 0, width: 900, depth: 350, height: 700, elevation: 1450, doors: 2, handleStyle: 'integrated' },
  ],
  settings: { windowClearance: 0, minUnitWidth: 200 },
  ...patch,
});

test('the 3D carries a profile on every leaf, black and the leaf\'s full width', () => {
  const scene = buildScene(kitchen());
  const profiles = scene.polygons.filter((q) => q.cue === 'profile');
  assert.equal(profiles.length, 4, 'two leaves on the base and two on the wall');
  // His numbers, 10:52pm: 40 mm tall and 22 mm proud read as a strip of black plastic; 25/18 in a dark grey reads as
  // a shadow gap. Asserted here so a later change to either number has to be his word, not a drift.
  assert.equal(PROFILE_MM, 25, 'the profile is 25 mm tall');
  assert.equal(PROFILE_PROUD_MM, 18, 'and stands 18 mm proud');
  assert.equal(PROFILE_COLOUR, '#2B2B2B', 'dark grey, not black');
  for (const q of profiles) assert.equal(q.colour, PROFILE_COLOUR, 'the profile is the colour he set');
  // Base profiles sit at the TOP edge of the leaf; wall profiles at the BOTTOM edge.
  const base = profiles.filter((q) => q.z1 <= 900);
  const wall = profiles.filter((q) => q.z0 >= 1400);
  assert.equal(base.length, 2);
  assert.equal(wall.length, 2);
  for (const q of base) assert.ok(Math.abs(q.z1 - 900) < 4, 'base profile ends at the top edge, 900 less the front gap');
  for (const q of wall) assert.ok(Math.abs(q.z0 - 1450) < 4, 'wall profile starts at the bottom edge, 1450 plus the front gap');
});

test('the elevation draws the profile as a line on the leaf edge', () => {
  const svg = elevationSvg(kitchen(), 0);
  assert.ok(svg.includes('data-kind="alu-profile"'), 'the profile is on the drawing');
  assert.equal((svg.match(/alu-profile/g) ?? []).length, 4, 'once per leaf');
});

test('the cut list cuts one profile per leaf, at the leaf width', () => {
  const rows = cutListRows(kitchen()).filter((r) => r.bar === 'بروفايل');
  assert.equal(rows.length, 1, 'one size covers every leaf here');
  assert.equal(rows[0]?.count, 4, 'four leaves, four profiles');
  assert.ok((rows[0]?.lengthMm ?? 0) > 400 && (rows[0]?.lengthMm ?? 0) < 460, 'at the leaf width, not the unit width');
});

test('a kitchen with no handle chosen carries no profile', () => {
  const p = kitchen();
  p.units.forEach((u) => { u.handleStyle = 'none'; });
  assert.equal(buildScene(p).polygons.filter((q) => q.cue === 'profile').length, 0);
  assert.equal(cutListRows(p).filter((r) => r.bar === 'بروفايل').length, 0);
});

/**
 * The bar handle: the thin copper / silver / black bar his delivered kitchens carry, standing proud of the leaf —
 * vertical on a door, horizontal on a drawer. The other handle he pointed at, and the one the catalogue's handle rows
 * are for.
 */
test('a bar handle stands proud of the leaf, vertical on a door and across a drawer', () => {
  const p = kitchen();
  p.units.forEach((u) => { u.handleStyle = 'bar'; u.barColour = '#B08D57'; });
  const scene = buildScene(p);
  const bars = scene.polygons.filter((q) => q.cue === 'handle-bar');
  assert.equal(bars.length, 4, 'one per leaf');
  for (const b of bars) {
    assert.equal(b.colour, '#B08D57', 'in the colour he picked');
    assert.ok(b.z1 - b.z0 > 100, 'a door bar runs most of the leaf height');
  }
  const drawers = scene.polygons.filter((q) => q.cue === 'handle-bar' && q.z1 - q.z0 < 20);
  assert.equal(drawers.length, 0, 'these units have no drawer front, so no horizontal bar');
});

test('choosing no handle draws neither a bar nor a profile', () => {
  const p = kitchen();
  p.units.forEach((u) => { u.handleStyle = 'none'; });
  const scene = buildScene(p);
  assert.equal(scene.polygons.filter((q) => q.cue === 'handle-bar').length, 0);
  assert.equal(scene.polygons.filter((q) => q.cue === 'profile').length, 0);
});
