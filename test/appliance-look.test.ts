import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { migrateProject } from '../src/model/project';
import { buildScene } from '../src/render3d/scene';
import { applianceParts } from '../src/core/applianceParts';
import type { Project, Unit } from '../src/core/types';

const his = (): Project => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));
const fronts = (p: Project, id: string): string[] =>
  buildScene(p).polygons.filter((q) => q.unitId === id && (q.cue ?? '') === 'front').map((q) => q.id);
const cues = (p: Project, u: Unit): string[] => applianceParts(p, u).map((b) => b.cue);

test('an appliance carries no cabinet leaves over its own face', () => {
  const p = his();
  for (const id of ['u_swtufwub', 'u_r47i1b1k', 'u_u3sepz76']) {
    const u = p.units.find((x) => x.id === id)!;
    assert.equal(u.fronts, undefined, `${id} has no explicit fronts in his file`);
    assert.deepEqual(fronts(p, id), [], `${id} must not be covered by kitchen doors`);
  }
});

test('a unit the owner gave fronts to keeps them, appliance or not', () => {
  const p = his();
  const washer = p.units.find((x) => x.id === 'u_u3sepz76')!;
  const straight = washer as Extract<Unit, { shape: 'straight' }>;
  const withFronts = { ...straight, fronts: [{ x: 0, width: straight.width, y: 0, height: 700, kind: 'door', hinge: 'left' }] } as unknown as Unit;
  const q: Project = { ...p, units: p.units.map((x) => (x.id === washer.id ? withFronts : x)) };
  assert.equal(fronts(q, washer.id).length, 1, 'an explicit front is drawn');
});

test('a front-load washer has the porthole and no lid; a top-load one has the lid and no porthole', () => {
  const p = his();
  const washer = p.units.find((x) => x.id === 'u_u3sepz76')!;
  const front = cues(p, washer);
  assert.ok(front.includes('washer-door'), 'front load: a porthole in the face');
  assert.ok(!front.some((c) => c.startsWith('washer-lid')), 'front load: no lid');
  const top = cues(p, { ...washer, washerKind: 'top' } as unknown as Unit);
  assert.ok(top.includes('washer-lid'), 'top load: a lid on the top face');
  assert.ok(top.includes('washer-control-panel'), 'top load: controls across the back of the top');
  assert.ok(!top.includes('washer-door'), 'top load: no porthole anywhere');
});

test('a top-load lid sits above the machine, not inside it', () => {
  const p = his();
  const washer = p.units.find((x) => x.id === 'u_u3sepz76')!;
  const lid = applianceParts(p, { ...washer, washerKind: 'top' } as unknown as Unit).find((b) => b.cue === 'washer-lid')!;
  assert.ok(lid.z0 >= washer.elevation + washer.height - 1, 'the lid is on the top face');
  assert.ok(lid.z1 > lid.z0, 'and has thickness');
});
