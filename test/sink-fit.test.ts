import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StraightUnit } from '../src/core/types';
import { createProject } from '../src/model/project';
import { fillWallWithSink, LABELS_AR } from '../src/model/templates';

/**
 * DeepSeek, panel round 1: centring a 900 mm sink in a 950 mm gap left a 25 mm filler at each end, a sliver no
 * kitchen has. The sink now fills the gap when the spare cannot take a real unit, and the fill never emits a
 * unit narrower than the minimum.
 */
const unit = (id: string, along: number, width: number): StraightUnit => ({
  shape: 'straight', id, name: id, category: 'base', wall: 0, along, width, depth: 600, height: 900, elevation: 0,
});

test('the sink never leaves a filler narrower than a real unit', () => {
  const p = { ...createProject({ name: 'sink', width: 3000, length: 2400 }), units: [unit('a', 0, 1000), unit('b', 1950, 1050)] };
  const filled = fillWallWithSink(0, LABELS_AR)(p);
  const added = filled.units.filter((u) => !['a', 'b'].includes(u.id)) as StraightUnit[];
  assert.deepEqual(added.filter((u) => u.width < 200).map((u) => u.id), [], 'no unit narrower than 200 mm');
  const sink = added.find((u) => u.name === LABELS_AR.sink);
  assert.ok(sink, 'a sink is placed');
  assert.equal(sink!.width, 950, 'the sink fills the 950 mm gap instead of leaving slivers');
  assert.equal(sink!.along, 1000);
});
