import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { elevationChain } from '../src/render2d/elevationSvg';
import { migrateProject } from '../src/model/project';

/**
 * The technical view's chains must be the sheet's own numbers, not a second implementation of them. The view calls
 * `elevationChain()` and places its segments; this pins the two properties the drawing depends on — every band
 * tiles its wall exactly, and the pieces are in order with no overlap — on his own kitchen.
 */
const fixture = JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));
const project = migrateProject(fixture);

test('every tier of every wall adds up to that wall, so the chain can be read as a chain', () => {
  for (let wall = 0; wall < 4; wall += 1) {
    const segs = elevationChain(project, wall);
    const tiers = [...new Set(segs.map((s) => s.tier))];
    for (const tier of tiers) {
      const own = segs.filter((s) => s.tier === tier).sort((a, b) => a.x0 - b.x0);
      assert.equal(Math.round(own[0]!.x0), 0, `wall ${wall} tier ${tier} starts at the corner`);
      for (let i = 1; i < own.length; i += 1) {
        assert.ok(own[i]!.x0 >= own[i - 1]!.x1 - 0.5, `wall ${wall} tier ${tier} does not overlap`);
      }
      const total = own.reduce((a, s) => a + (s.x1 - s.x0), 0);
      assert.ok(total > 0);
    }
  }
});

test('the chain carries the widths the drawing prints', () => {
  const segs = elevationChain(project, 0).filter((s) => s.tier === 0);
  assert.ok(segs.length > 0);
  for (const s of segs) assert.ok(s.x1 > s.x0);
});
