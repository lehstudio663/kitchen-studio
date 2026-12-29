import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CATALOGUE, newUnit } from '../src/ui/logic';
import { unitSpans } from '../src/core/units';
import { frontsOf } from '../src/core/fronts2';
import { worktopSlabs } from '../src/core/worktop';
import { planSvg } from '../src/render2d/planSvg';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { exportScene } from '../src/render3d/sceneExport';
import { sceneGroup } from '../src/render3d/glb';
import { addUnit, updateUnit } from '../src/model/commands';
import { migrateProject } from '../src/model/project';
import type { StraightUnit } from '../src/core/types';

const load = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-3000x2400.kcad.json', import.meta.url), 'utf8')));
const spacer = () => {
  const p = load();
  const u = newUnit(p, 'spacer', 1, 'فاصل') as StraightUnit;
  return { p: addUnit(u)(p), u };
};

test('the palette carries a spacer next to the appliances', () => {
  const item = CATALOGUE.find((c) => c.key === 'spacer');
  assert.ok(item, 'spacer in the catalogue');
  assert.equal(item!.ar, 'فاصل');
});

test('a new spacer is 20 mm wide, sits on the wall, and its depth and height are its own', () => {
  const { u } = spacer();
  assert.equal(u.width, 20);
  assert.equal(u.panel, true);
  assert.equal(u.shape, 'straight');
  assert.ok(u.depth > 0 && u.height > 0);
});

test('a spacer carries no fronts and no worktop', () => {
  const { p, u } = spacer();
  assert.deepEqual(frontsOf(u), []);
  assert.ok(!worktopSlabs(p).some((s) => s.unitId === u.id));
});

test('it takes its place in the wall chain, so the dimensions count it', () => {
  const { p, u } = spacer();
  const span = unitSpans(p.room, u)[0]!;
  assert.equal(span.to - span.from, 20);
  const svg = planSvg(p, {});
  // «شيل كل ٢٠ و٦٠ و١٠٠ من المسقط»: a spacer's own width label and its leader are gone from the plan - page 35's
  // spacer table carries the position, thickness, height and depth of all seven - and the spacer still holds its
  // place in the chain, which is what this test is about.
  assert.ok(!svg.includes('data-kind="spacer-width"'), 'no width label on a spacer');
  assert.ok(!svg.includes('data-kind="spacer-leader"'), 'no leader on a spacer');
});

test('the elevation of its wall draws it as a filler piece with its width', () => {
  const { p, u } = spacer();
  const svg = elevationSvg(p, u.wall);
  assert.ok(svg.includes(`data-kind="panel" data-id="${u.id}"`), 'drawn as a panel');
  assert.ok(svg.includes('>20<'), 'with its true 20 mm');
});

test('both exports carry the spacer as a unit of its own', () => {
  const { p, u } = spacer();
  const doc = exportScene(p);
  const inScene = doc.units3d.find((x) => x.id === u.id);
  assert.ok(inScene, 'in scene.json');
  assert.equal(inScene!.size.width, 20);
  assert.deepEqual(inScene!.fronts, []);
  const names = sceneGroup(p).children.map((c) => c.name);
  assert.ok(names.some((n) => n.includes(u.id)), 'in the GLB');
});

test('his height and depth are his to type, and nothing derives them from a neighbour', () => {
  const { p, u } = spacer();
  const taller = updateUnit(u.id, { height: 1860, depth: 700 })(p);
  const after = taller.units.find((x) => x.id === u.id) as StraightUnit;
  assert.equal(after.height, 1860);
  assert.equal(after.depth, 700);
  assert.equal(after.width, 20, 'the width is untouched');
});

test('his own kitchen opens exactly as it was: no spacer added to it', () => {
  const p = load();
  assert.equal(p.units.filter((u) => u.panel).length, 0);
  assert.equal(p.units.length, 14);
});
