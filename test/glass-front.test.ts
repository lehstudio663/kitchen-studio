import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateProject } from '../src/model/project';
import { glassCarcassParts, glassFrontParts, shelfParts, underUnitLedParts, GLASS_COLOUR, GLASS_FRAME_COLOUR, LED_COLOUR } from '../src/core/glassFront';
import { newUnitOr } from '../src/ui/logic';
import { buildScene } from '../src/render3d/scene';
import { sceneGroup } from '../src/render3d/glb';
import { colourHex } from '../src/core/finish';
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

test('a glazed unit is glazed in the door, and its ends are carcass like the back', () => {
  const p = load();
  const u = glassUpper(p, 'glass');
  p.units.push(u);
  const shell = glassCarcassParts(p, u);
  p.units.pop();
  const sides = shell.filter((x) => x.cue === 'bay-side');
  assert.equal(sides.length, 2, 'both ends are drawn');
  const back = shell.find((x) => x.cue === 'bay');
  for (const s of sides) assert.equal(s.colour, back!.colour, 'an end is the carcass colour, not glass');
  assert.ok(!shell.some((x) => x.cue === 'bay-glass'), 'no glass in the sides');
  const posts = shell.filter((x) => x.cue === 'bay-post');
  assert.equal(posts.length, 2, 'a post at each front corner');
  for (const s of posts) assert.equal(s.colour, GLASS_FRAME_COLOUR);
});

test('an exported glazed unit is see-through and its LED lights itself', () => {
  const p = load();
  const u = glassUpper(p, 'glass');
  p.units.push(u);
  const g = sceneGroup(p);
  p.units.pop();
  const named = (frag: string) => g.children.filter((c) => c.name.includes(frag)) as import('three').Mesh[];
  const panes = named('-glass-pane');
  assert.ok(panes.length >= 2, 'the unit has glass in its doors to export');
  for (const pane of panes) {
    const m = pane.material as import('three').MeshStandardMaterial;
    assert.equal(m.transparent, true, `${pane.name} is exported as glass, not as a solid panel`);
    assert.ok(m.opacity < 0.6, `${pane.name} keeps its transparency in the export`);
  }
  for (const side of named('-bay-side')) {
    const m = side.material as import('three').MeshStandardMaterial;
    assert.notEqual(m.transparent, true, `${side.name} is a solid end, not a pane of glass`);
  }
  const frames = [...named('-glass-frame-'), ...named('-bay-post-')];
  assert.ok(frames.length >= 2, 'the unit has a dark frame to export');
  for (const fr of frames) {
    const m = fr.material as import('three').MeshStandardMaterial;
    assert.equal(m.color.getHex(), colourHex(GLASS_FRAME_COLOUR), `${fr.name} keeps the frame's colour in the export`);
  }
  const leds = [...named('-glass-led'), ...named('-shelf-led')];
  assert.ok(leds.length >= 1, 'the unit has an LED to export');
  for (const led of leds) {
    const m = led.material as import('three').MeshStandardMaterial;
    assert.ok(m.emissive.getHex() !== 0, `${led.name} carries its own light in the export`);
    assert.ok(m.emissiveIntensity >= 0.5, `${led.name} keeps its emission strength in the export`);
  }
});

test('every unit the design marks as glass draws a glazed front', () => {
  // The defect this holds: 15 uppers stored `doorType: "glass"` with `doors: 0, drawers: 1`, so the front
  // layout read them as drawers and glassFrontParts returned nothing. A stored field nothing reads is worse
  // than a missing feature, because the screen says it is set.
  const p = load();
  const glass = p.units.filter((u) => u.doorType === 'glass');
  assert.ok(glass.length > 0, 'the fixture records glazed units');
  for (const u of glass) {
    const parts = glassFrontParts(p, u);
    assert.ok(parts.length > 0, `${u.id} (${u.name}) is marked glass and draws no glass`);
    assert.ok(parts.some((x) => x.cue === 'glass-pane'), `${u.id} has a pane`);
    assert.ok(parts.some((x) => x.cue === 'glass-frame'), `${u.id} has its black frame`);
  }
});
