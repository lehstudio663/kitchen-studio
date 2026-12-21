import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateProject } from '../src/model/project';
import { glassCarcassParts, glassFrontParts, shelfParts, underUnitLedParts, GLASS_COLOUR, GLASS_FRAME_COLOUR, LED_COLOUR } from '../src/core/glassFront';
import { newUnitOr } from '../src/ui/logic';
import { buildScene } from '../src/render3d/scene';
import type { Project, StraightUnit } from '../src/core/types';
import { readFileSync } from 'node:fs';

const load = (): Project => migrateProject(JSON.parse(readFileSync('test/fixtures/user-kitchen-4100x3600.kcad.json', 'utf8')));

function glassUpper(p: Project, doorType: 'glass' | 'panel'): StraightUnit {
  return {
    id: 'up-glass', shape: 'straight', name: 'علوي', category: 'wall', wall: 0, along: 0,
    width: 800, depth: 380, height: 800, elevation: 1440, doors: 2, leaves: 2, doorType,
  } as StraightUnit;
}

test('a glazed upper carries a dark frame, the glass and the LED inside the bay', () => {
  const p = load();
  const u = glassUpper(p, 'glass');
  p.units.push(u);
  const parts = glassFrontParts(p, u);
  p.units.pop();
  const cues = parts.map((x) => x.cue);
  assert.equal(cues.filter((c) => c === 'glass-frame').length, 8, 'four frame bars on each of two leaves');
  assert.equal(cues.filter((c) => c === 'glass-pane').length, 2, 'a pane per leaf');
  assert.equal(cues.filter((c) => c === 'glass-led').length, 2, 'a light inside each bay');
  const frame = parts.find((x) => x.cue === 'glass-frame')!;
  assert.equal(frame.colour, GLASS_FRAME_COLOUR);
  const led = parts.find((x) => x.cue === 'glass-led')!;
  assert.equal(led.colour, LED_COLOUR);
  // the LED is inside the carcass, behind the front face, and high up in the bay
  assert.ok(led.z0 >= u.elevation + u.height - 100, 'the light sits near the top of the bay');
  const glass = parts.find((x) => x.cue === 'glass-pane')!;
  assert.ok(glass.z0 >= u.elevation && glass.z1 <= u.elevation + u.height, 'the glass stays inside the front');
});

test('a solid door carries no glass, no frame and no light', () => {
  const p = load();
  const u = glassUpper(p, 'panel');
  p.units.push(u);
  assert.deepEqual(glassFrontParts(p, u), []);
  p.units.pop();
});

test('the 3D scene carries the glass parts, so the viewport and the export agree', () => {
  const p = load();
  const u = glassUpper(p, 'glass');
  p.units.push(u);
  const ids = buildScene(p).polygons.map((x) => x.id);
  p.units.pop();
  assert.ok(ids.includes('up-glass-glass-frame-l0'), 'a frame bar reaches the scene');
  assert.ok(ids.includes('up-glass-glass-led1'), 'the light reaches the scene');
});

test('a glazed unit carries shelves inside it, and the shelves sit behind the glass', () => {
  const p = load();
  const u = glassUpper(p, 'glass');
  p.units.push(u);
  const shelves = shelfParts(p, u);
  p.units.pop();
  const boards = shelves.filter((s) => s.cue === 'shelf');
  assert.ok(boards.length >= 1, 'an 800 tall glazed upper has a shelf');
  assert.ok(shelves.some((s) => s.cue === 'shelf-led'), 'and a light under it');
  for (const s of boards) {
    assert.ok(s.z0 > u.elevation && s.z1 < u.elevation + u.height, 'shelves stay inside the carcass');
  }
});

test('a wall unit carries the light that sits under it, outside the bay', () => {
  const p = load();
  const u = glassUpper(p, 'panel');
  p.units.push(u);
  const led = underUnitLedParts(p, u);
  p.units.pop();
  assert.equal(led.length, 1);
  assert.equal(led[0]!.colour, LED_COLOUR);
  assert.ok(led[0]!.z1 <= u.elevation, 'the strip is under the unit, not inside it');
});

test('a base unit carries no under-unit light', () => {
  const p = load();
  const u = { ...glassUpper(p, 'panel'), category: 'base', elevation: 0 } as StraightUnit;
  p.units.push(u);
  assert.deepEqual(underUnitLedParts(p, u), []);
  p.units.pop();
});

test('the glazed display tower is a placeable unit with a glazed front and shelves', () => {
  const p = load();
  p.units = []; // an empty wall, so the tower has somewhere to stand
  const made = newUnitOr(p, 'tower', 0, 'برج عرض');
  assert.ok(made.unit, 'the tower is placed on a free wall');
  const u = made.unit as StraightUnit;
  assert.equal(u.category, 'tall');
  assert.equal(u.doorType, 'glass');
  assert.ok(u.height > 1200, 'it is full height');
  p.units.push(u);
  assert.ok(glassFrontParts(p, u).length > 0, 'its front is glazed with a frame');
  assert.ok(shelfParts(p, u).length >= 3, 'it has shelves up its height');
  p.units.pop();
});

test('a glazed unit is glazed on its side too, with a dark post at each front corner', () => {
  const p = load();
  const u = glassUpper(p, 'glass');
  p.units.push(u);
  const shell = glassCarcassParts(p, u);
  p.units.pop();
  const sides = shell.filter((x) => x.cue === 'bay-glass');
  assert.equal(sides.length, 2, 'both sides are glass');
  for (const s of sides) assert.equal(s.colour, GLASS_COLOUR);
  const posts = shell.filter((x) => x.cue === 'bay-post');
  assert.equal(posts.length, 2, 'a post at each front corner');
  for (const s of posts) assert.equal(s.colour, GLASS_FRAME_COLOUR);
});
