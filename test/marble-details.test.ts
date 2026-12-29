import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { buildScene } from '../src/render3d/scene';
import { slabFor, WORKTOP_UPSTAND, worktopUpstands, SINK_OVERHANG_MM } from '../src/core/worktop';
import { newUnitOr } from '../src/ui/logic';

/**
 * The stone details he listed: the upstand («البازة») 100 mm high on the wall, and a sink unit's slab reaching 15 mm
 * past its front instead of the run's 20. Both are numbers from his own kitchens, and both are part of the worktop.
 */
const room = () => migrateProject({
  version: 1, id: 'p10', name: 'stone', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
  ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [
    { shape: 'straight', id: 'b1', name: 'سفلي', category: 'base', wall: 0, along: 0, width: 900, depth: 600, height: 820, elevation: 80 },
    { shape: 'straight', id: 'b2', name: 'سفلي ٢', category: 'base', wall: 0, along: 900, width: 900, depth: 600, height: 820, elevation: 80 },
  ],
  settings: { windowClearance: 0, minUnitWidth: 200 },
} as never);

test('the upstand is one strip per run, 100 mm high, standing on the worktop', () => {
  const p = room();
  const spans = worktopUpstands(p, 0);
  assert.equal(spans.length, 1, 'two touching units make one upstand, not two with a joint');
  assert.equal(spans[0]!.from, 0);
  assert.equal(spans[0]!.to, 1800);
  assert.equal(spans[0]!.z0, 80 + 820 + 30, 'it starts on top of the slab');
  assert.equal(spans[0]!.z1 - spans[0]!.z0, WORKTOP_UPSTAND.heightMm, 'and is 100 mm high');
  const scene = buildScene(p);
  const ups = scene.polygons.filter((q) => q.cue === 'upstand');
  assert.equal(ups.length, 1, 'and it is drawn once');
});

test('a sink unit slab reaches 15 mm past the front, the run 20', () => {
  const p = room();
  const sink = newUnitOr(p, 'sinkUnit', 0, 'حوض').unit!;
  const withSink = { ...p, units: [sink] };
  const slab = slabFor(withSink, sink)!;
  const front = Math.max(...slab.points.map((q) => q.y)) - Math.min(...slab.points.map((q) => q.y));
  const sinkDepth = sink.shape === 'straight' ? sink.depth : 600;
  assert.ok(Math.abs(front - (sinkDepth + SINK_OVERHANG_MM)) < 1, `the sink slab is depth + 15, got ${front}`);
  const run = slabFor(p, p.units[0]!)!;
  const runFront = Math.max(...run.points.map((q) => q.y)) - Math.min(...run.points.map((q) => q.y));
  assert.ok(Math.abs(runFront - (600 + 20)) < 1, `a plain run keeps 20, got ${runFront}`);
});
