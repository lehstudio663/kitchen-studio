import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateProject } from '../src/model/project';
import { glassFrontParts, GLASS_FRAME_COLOUR, LED_COLOUR } from '../src/core/glassFront';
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
