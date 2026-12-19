import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pointEnds, pointsOf, pointAt, POINT_KINDS } from '../src/core/points';
import { wallFrames } from '../src/core/room';
import { planSvg } from '../src/render2d/planSvg';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { exportScene } from '../src/render3d/sceneExport';
import { sceneGroup } from '../src/render3d/glb';
import { createProject, migrateProject } from '../src/model/project';
import { addPoint, removePoint, updatePoint } from '../src/model/commands';
import type { ServicePoint } from '../src/core/types';

const load = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-3000x2400.kcad.json', import.meta.url), 'utf8')));
const pt = (over: Partial<ServicePoint> = {}): ServicePoint => ({ id: 'pt_test', kind: 'water', wall: 0, along: 900, height: 300, ...over });

test('a project written before points existed still opens, with no points', () => {
  const p = load();
  assert.equal(p.points, undefined);
  assert.deepEqual(pointsOf(p), []);
  assert.equal(createProject({ name: 'x', width: 4000, length: 3000 }).points?.length, 0);
});

test('the two end distances of a point add up to the wall exactly', () => {
  const p0 = load();
  const p = addPoint(pt())(p0);
  const len = wallFrames(p.room)[0]!.length;
  const e = pointEnds(p, p.points![0]!);
  assert.equal(e.fromStart, 900);
  assert.equal(e.fromEnd, len - 900);
  assert.equal(e.fromStart + e.fromEnd, len);
});

test('moving a point moves both numbers, and the point sits on its wall', () => {
  const p1 = addPoint(pt())(load());
  const p2 = updatePoint('pt_test', { along: 1500 })(p1);
  const q = p2.points![0]!;
  assert.equal(pointEnds(p2, q).fromStart, 1500);
  const f = wallFrames(p2.room)[0]!;
  const at = pointAt(p2, q);
  assert.ok(Math.abs((at.x - f.a.x) * f.u.x + (at.y - f.a.y) * f.u.y - 1500) < 0.01);
  assert.equal(removePoint('pt_test')(p2).points!.length, 0);
});

test('all three kinds can be placed and keep their own kind', () => {
  let p = load();
  for (const k of POINT_KINDS) p = addPoint(pt({ id: `pt_${k.key}`, kind: k.key }))(p);
  assert.deepEqual(pointsOf(p).map((x) => x.kind), ['water', 'gas', 'electric']);
});

test('the plan draws every point with both distances, in its own colour', () => {
  const p = addPoint(pt({ id: 'pt_a' }))(addPoint(pt({ id: 'pt_b', kind: 'gas', along: 2200 }))(load()));
  const svg = planSvg(p, {});
  assert.equal((svg.match(/data-kind="point"/g) ?? []).length, 2);
  const len = wallFrames(p.room)[0]!.length;
  const block = svg.split('data-id="pt_a"')[1]!.split('</g>')[0]!;
  assert.ok(block.includes(`>900/${len - 900}<`), block.slice(0, 300));
  assert.ok(svg.includes('#b45309'), 'the gas point has its own colour');
});

test('the elevation of a wall draws only its own points, at their height', () => {
  const p = addPoint(pt({ id: 'pt_e', wall: 1, height: 1100, kind: 'electric' }))(load());
  assert.ok(elevationSvg(p, 1).includes('data-id="pt_e"'));
  assert.ok(!elevationSvg(p, 0).includes('data-id="pt_e"'));
  const block = elevationSvg(p, 1).split('data-id="pt_e"')[1]!.split('</g>')[0]!;
  const len = wallFrames(p.room)[1]!.length;
  assert.ok(block.includes(`>900/${len - 900}<`));
});

test('the scene export carries every point with its wall, height and both distances', () => {
  const p = addPoint(pt({ id: 'pt_s', kind: 'gas', wall: 2, along: 400, height: 350 }))(load());
  const doc = exportScene(p);
  assert.equal(doc.points.length, 1);
  assert.equal(doc.counts.points, 1);
  const q = doc.points[0]!;
  assert.equal(q.kind, 'gas');
  assert.equal(q.wall, 2);
  assert.equal(q.height, 350);
  assert.equal(q.fromStart, 400);
  assert.equal(q.fromEnd, wallFrames(p.room)[2]!.length - 400);
  assert.ok(Number.isFinite(q.at.x) && Number.isFinite(q.at.y));
});

test('the 3D group carries a solid for every point, named by kind', async () => {
  const p = addPoint(pt({ id: 'pt_g', kind: 'gas' }))(load());
  const g = sceneGroup(p);
  const names = g.children.map((c) => c.name);
  assert.ok(names.includes('point-gas-pt_g'), names.slice(-5).join(','));
});
