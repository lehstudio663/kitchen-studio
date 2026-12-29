import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateProject } from '../src/model/project';
import { checkProject } from '../src/core/checks';
import { buildScene } from '../src/render3d/scene';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { cutListRows } from '../src/render2d/cutListSvg';
import { cornerProblem } from '../src/core/units';
import { Store } from '../src/ui/store';
import { updateUnit } from '../src/model/commands';

/**
 * A corner whose leg is exactly as long as its depth has no front to hang a door on. The geometry had a zero-length
 * vector to normalise, `unit()` threw, React caught nothing and the root emptied: the owner got a white screen with
 * no message on it. A broken file must draw something wrong and say so, never take the app down.
 */
const bad = {
  version: 1, id: 'p1', name: 'bad corner', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
  ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [{
    shape: 'corner', id: 'c1', name: 'ركنة', category: 'base', vertex: 1, cornerKind: 'chamfer135',
    legA: 600, legB: 600, depthA: 600, depthB: 600, height: 820, elevation: 80, doors: 2, along: 0, depth: 600, width: 600, wall: 1,
  }],
  settings: { windowClearance: 0, minUnitWidth: 200 },
};

test('a zero-front corner is reported as a bad size instead of throwing', () => {
  const p = migrateProject(JSON.parse(JSON.stringify(bad)));
  const issues = checkProject(p);
  assert.ok(issues.some((i) => i.code === 'BAD_CORNER_UNIT'), 'the file says the corner is wrong');
  assert.doesNotThrow(() => buildScene(p), 'the 3D still builds');
  assert.doesNotThrow(() => elevationSvg(p, 1), 'the elevation still draws');
  assert.doesNotThrow(() => cutListRows(p), 'the cut list still comes out');
});

test('unit() answers a zero vector instead of throwing, so one bad unit cannot empty the screen', () => {
  const p = migrateProject(JSON.parse(JSON.stringify(bad)));
  const scene = buildScene(p);
  assert.ok(scene.polygons.length + scene.boxes.length >= 0);
});

/**
 * The same corner, edited in the app rather than imported.
 *
 * He builds at 60 cm: 600/600/600/600 is his normal size, not a strange one. Typing it must not be possible without
 * the app saying why, and typing a size that works must be possible straight after — a refusal that also blocks the
 * repair is a dead end.
 */
const mkCorner = (patch: Record<string, number> = {}) => {
  const p = migrateProject(JSON.parse(JSON.stringify(bad)));
  p.units[0] = { ...p.units[0]!, ...patch } as typeof p.units[0];
  return p;
};

test('600/600/600/600 is refused with the numbers, and 700/600/600/700 is accepted', () => {
  const p = mkCorner();
  const why = cornerProblem(p.room, p.units[0]!);
  assert.ok(why && why.includes('الركنة دي مقاسها غلط'), 'the message is Arabic and names the fault');
  assert.ok(why && why.includes('600'), 'the message carries the numbers he typed');
  const good = mkCorner({ legA: 700, legB: 700 });
  assert.equal(cornerProblem(good.room, good.units[0]!), null, '700/600/600/700 has a front on both legs');
  assert.doesNotThrow(() => buildScene(good), 'and it draws');
});

test('the store refuses an edit that breaks a corner and keeps the old size', () => {
  const store = new Store(mkCorner({ legA: 900, legB: 900 }));
  assert.equal(store.apply(updateUnit('c1', { legA: 600 })), false, 'the edit is refused');
  assert.equal((store.project.units[0] as { legA: number }).legA, 900, 'the unit keeps its old leg');
  assert.ok(store.ui.message.includes('الركنة دي مقاسها غلط'), 'and he is told why');
  assert.equal(store.apply(updateUnit('c1', { legA: 700 })), true, 'a size that works goes in');
  assert.equal((store.project.units[0] as { legA: number }).legA, 700);
});

/**
 * The 200 mm fixed strip beside a sink is a board, not a door.
 *
 * `frontsOf` reports it as `kind: 'panel'`, and the cut list ran it through the leaf cut: two uprights, two rails and
 * an infill for a piece nobody hinges. The sheet read «قائمة 200 ×2» and «عارضة 716 ×2», and a workshop would cut
 * aluminium for a strip that is one board.
 */
test('a fixed panel is cut as one board, with no uprights and no rails', () => {
  const p = migrateProject({
    version: 1, id: 'p2', name: 'sink strip', room: [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [{
      shape: 'straight', id: 's1', name: 'حوض', category: 'base', wall: 0, along: 0, width: 900, depth: 600,
      height: 820, elevation: 80, doors: 2, sinkUnit: {},
    }],
    settings: { windowClearance: 0, minUnitWidth: 200 },
  });
  const rows = cutListRows(p);
  const phantom = rows.filter((r) => (r.bar === 'قائمة' || r.bar === 'عارضة') && r.lengthMm <= 210);
  assert.equal(phantom.length, 0, 'no upright or rail is cut at the strip size');
  const board = rows.find((r) => r.bar === 'بانل' && r.lengthMm === 200 && (r.widthMm ?? 0) > 500);
  assert.ok(board, 'the strip itself is on the sheet as one board 200 high across the unit');
  assert.equal(board?.count, 1, 'and it is one piece');
  assert.ok(board?.label.includes('وش ثابت'), 'named as a fixed panel, not as leaf 1');
});
