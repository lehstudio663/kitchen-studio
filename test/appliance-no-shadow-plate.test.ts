import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { migrateProject } from '../src/model/project';
import { buildScene } from '../src/render3d/scene';

/**
 * «لوح #161616 على وش الشفاط»: the shadow plate exists for the slot between two leaves, and it was stuck on
 * appliances too — a black panel over a hood that has no front at all. Pinned so it cannot come back.
 */
const his = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-2400x2100.kcad.json', import.meta.url), 'utf8')));

test('no appliance carries a plate for a slot it does not have', () => {
  const p = his();
  const scene = buildScene(p);
  const appliances = p.units.filter((u) => u.category === 'appliance').map((u) => u.id);
  assert.ok(appliances.length, 'his kitchen has appliances');
  for (const id of appliances) {
    const plates = scene.polygons.filter((q) => q.unitId === id && (q.cue ?? '') === 'shadow-plate');
    assert.deepEqual(plates.map((q) => q.id), [], `${id} has a shadow plate`);
  }
});
