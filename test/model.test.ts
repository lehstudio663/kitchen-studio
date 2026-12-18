import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProject } from '../src/core/checks';
import { wallFrames } from '../src/core/room';
import { unitFootprint } from '../src/core/units';
import { addUnit, removeUnit, renameProject, updateUnit } from '../src/model/commands';
import { History } from '../src/model/history';
import {
  createProject,
  deserializeProject,
  migrateProject,
  roomDimensions,
  serializeProject,
  setRoomSize,
  validateProject,
} from '../src/model/project';
import { sampleKitchen } from '../src/model/sample';
import { planSvg } from '../src/render2d/planSvg';

test('serialize -> deserialize returns an identical project', () => {
  const p = sampleKitchen();
  assert.deepEqual(deserializeProject(serializeProject(p)), p);
});

test('validateProject flags broken data; migrate rejects files from the future', () => {
  assert.deepEqual(validateProject(sampleKitchen()), []);
  assert.ok(validateProject({}).length > 3);
  assert.throws(() => migrateProject({ ...sampleKitchen(), schemaVersion: 99 }), /newer/);
  const dup = sampleKitchen();
  dup.units.push({ ...dup.units[0]! });
  assert.ok(validateProject(dup).some((e) => e.includes('duplicate')));
});

test('migration from the un-versioned (v0) shape fills the missing lists', () => {
  const { openings, units, ...rest } = sampleKitchen();
  void openings;
  void units;
  const v0 = { ...rest, schemaVersion: undefined };
  const p = migrateProject(v0);
  assert.equal(p.schemaVersion, 1);
  assert.deepEqual(p.units, []);
});

test('single source of truth: resizing the room changes fields, walls, footprints and the drawing together', () => {
  const p = sampleKitchen();
  const bigger = setRoomSize(p, 4600, 3600);
  assert.deepEqual(roomDimensions(bigger), { width: 4600, length: 3600 });
  assert.deepEqual(wallFrames(bigger.room).map((w) => w.length), [4600, 3600, 4600, 3600]);
  // units are placed relative to their wall, so the east-wall door moved with the wall
  const door = bigger.openings.find((o) => o.id === 'door-e')!;
  const hinge = unitFootprint(bigger.room, { ...bigger.units[0]!, id: 'x' });
  assert.ok(hinge.length > 0);
  assert.equal(door.wall, 1);
  const svg = planSvg(bigger);
  assert.ok(svg.includes('>4600<'), 'overall dimension label shows the new width');
  assert.ok(!svg.includes('>4100<'));
  // and the run check now sees 500 mm of free space on the north wall
  const free = checkProject(bigger);
  assert.deepEqual(free, []);
});

test('history: undo/redo over commands, redo is cleared by a new edit', () => {
  const h = new History(createProject({ name: 'a', width: 3000, length: 3000 }));
  const s = sampleKitchen().units[1]!;
  h.apply(addUnit(s));
  h.apply(updateUnit(s.id, { name: 'changed' }));
  assert.equal(h.present.units[0]!.name, 'changed');
  h.undo();
  assert.equal(h.present.units[0]!.name, s.name);
  h.undo();
  assert.equal(h.present.units.length, 0);
  assert.equal(h.canUndo, false);
  h.redo();
  assert.equal(h.present.units.length, 1);
  h.apply(renameProject('b'));
  assert.equal(h.canRedo, false);
  h.apply(removeUnit(s.id));
  assert.equal(h.present.units.length, 0);
  h.undo();
  assert.equal(h.present.units.length, 1);
});

test('plan SVG: bases darker and solid, uppers lighter and dashed, legend, Arabic labels, escaped text', () => {
  const svg = planSvg(sampleKitchen(), { legend: true });
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('#8C7A55'), 'base units are the darker fill');
  assert.ok(svg.includes('#FFFDF6'), 'wall units are the lighter fill');
  assert.ok(svg.includes('stroke-dasharray="34 22"'), 'uppers carry a dashed edge');
  assert.ok(svg.includes('<g class="legend">'), 'the export carries the key');
  assert.ok(svg.includes('سفلي') && svg.includes('علوي'), 'the key names both categories');
  // the screen view is pannable: its key is a fixed overlay, so the drawing itself carries none
  assert.ok(!planSvg(sampleKitchen()).includes('<g class="legend">'), 'no key inside the pannable drawing');
  assert.ok(svg.includes('بوتاجاز'));
  const p = sampleKitchen();
  p.units[1] = { ...p.units[1]!, name: 'a<b&c' };
  assert.ok(planSvg(p).includes('a&lt;b&amp;c'));
  const wallPolys = (svgText: string) => (svgText.match(/<polygon points="[^"]*" fill="#FFFDF6"/g) ?? []).length;
  assert.ok(wallPolys(svg) > 0, 'uppers are drawn as polygons');
  assert.equal(wallPolys(planSvg(sampleKitchen(), { showWallUnits: false })), 0, 'hidden uppers are not drawn at all');
});
