/* Every unit in the project has to reach the scene.
 *
 * «في وحدات ممسحة» — units gone from the drawing. The view's culling was one-way and that is fixed and tested
 * separately, but the gate that should have caught it counted pages and labels and never counted units: the sheet
 * came out clean with units missing from page 5. This is that count, in the repository, where it runs on every
 * commit instead of after the fact.
 *
 * A unit that the scene never builds cannot be drawn by any camera, any export, or any page.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { buildScene } from '../src/render3d/scene';
import type { Project } from '../src/core/types';

const load = (name: string): Project => JSON.parse(
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'),
) as Project;

for (const fixture of ['user-kitchen-4100x3600.kcad.json', 'user-kitchen-3000x2400.kcad.json']) {
  test(`every unit of ${fixture} reaches the 3D scene`, () => {
    const project = load(fixture);
    const scene = buildScene(project);
    const drawn = new Set<string>();
    for (const b of scene.boxes) if (b.unitId) drawn.add(b.unitId);
    for (const poly of scene.polygons) if (poly.unitId) drawn.add(poly.unitId);
    const missing = project.units.filter((u) => !drawn.has(u.id)).map((u) => `${u.id} (${u.name ?? u.category})`);
    assert.deepEqual(missing, [], `units the scene never builds: ${missing.join(', ')}`);
    assert.equal(drawn.size >= project.units.length, true, `${project.units.length} units in the project, ${drawn.size} in the scene`);
  });
}

test('the count is not fooled by a unit that only carries a worktop', () => {
  // The worktop of a run carries no unit id, which is why the carcasses of the run opposite could vanish while its
  // stone stayed drawn: «الرخامة باينه والوحدات مختفية». A unit has to be in the scene as a box or a polygon of its
  // own, not only as somebody's counter top.
  const project = load('user-kitchen-4100x3600.kcad.json');
  const scene = buildScene(project);
  for (const u of project.units) {
    const own = scene.boxes.some((b) => b.unitId === u.id) || scene.polygons.some((p) => p.unitId === u.id);
    assert.equal(own, true, `${u.name ?? u.category} (${u.id}) is in the scene as geometry of its own`);
  }
});
