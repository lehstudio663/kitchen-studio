import assert from 'node:assert/strict';
import test from 'node:test';
import { leafOrder, overlaps, resolveSwings, turnLeaf, type LeafSpec, type SwingObstacle } from '../src/core/leafSwing';

/** A leaf 400 wide and 20 thick, hanging on its left end at `x`, on a front plane at y = 0. */
const leaf = (unitId: string, x: number, side: 1 | -1 = 1): LeafSpec => ({
  unitId,
  closed: [{ x, y: 0 }, { x: x + 400, y: 0 }, { x: x + 400, y: 20 }, { x, y: 20 }],
  hinge: { x, y: 0 },
  side,
});

/** A carcass 400 x 600 behind the front plane, the body a leaf hangs on. */
const body = (unitId: string, x: number): SwingObstacle => ({
  unitId,
  poly: [{ x, y: 20 }, { x: x + 400, y: 20 }, { x: x + 400, y: 620 }, { x, y: 620 }],
});

test('a leaf turns about its hinge and stays the same size', () => {
  const l = leaf('a', 0);
  const q = turnLeaf(l, 75, 1);
  const dist = (p: { x: number; y: number }, r: { x: number; y: number }): number => Math.hypot(p.x - r.x, p.y - r.y);
  assert.ok(Math.abs(dist(q[0]!, l.hinge) - 0) < 1e-6, 'the hinge end does not move');
  assert.ok(Math.abs(dist(q[1]!, l.hinge) - 400) < 1e-6, 'the far end is still 400 from the hinge');
});

test('one unit never loses both its leaves to its neighbour', () => {
  // Two units side by side, two leaves each. Decided unit by unit, the left unit took the space and the right unit was
  // shut; the order gives every unit one leaf before any unit gets two.
  const leaves = [leaf('a', 0), leaf('a', 400), leaf('b', 800), leaf('b', 1200)];
  const order = leafOrder(leaves);
  assert.deepEqual(order.slice(0, 2), [0, 2], 'the first leaf of each unit comes first');
  assert.deepEqual(order.slice(2), [1, 3]);
  const decisions = resolveSwings(leaves, [body('a', 0), body('b', 800)]);
  for (const unit of ['a', 'b']) {
    const mine = decisions.filter((d, i) => leaves[i]!.unitId === unit && d.open);
    assert.ok(mine.length >= 1, `${unit} keeps at least one open leaf`);
  }
});

test('a leaf opens to the free side, not to the side its hinge faces', () => {
  // The model says this leaf turns to +1, and an island of another unit stands exactly there. It turns the other way.
  const l = leaf('a', 0, 1);
  const island = { unitId: 'island', poly: [{ x: -100, y: 200 }, { x: 500, y: 200 }, { x: 500, y: 800 }, { x: -100, y: 800 }] };
  const [d] = resolveSwings([l], [body('a', 0), island]);
  assert.ok(d!.open, 'it opens');
  assert.equal(d!.side, -1, 'on the side that is clear, not the side the hinge records');
});

test('a leaf with no room on either side stays shut', () => {
  const l = leaf('a', 0, 1);
  const left = { unitId: 'l', poly: [{ x: -600, y: -20 }, { x: 0, y: -20 }, { x: 0, y: 500 }, { x: -600, y: 500 }] };
  const right = { unitId: 'r', poly: [{ x: 0, y: -20 }, { x: 600, y: -20 }, { x: 600, y: 500 }, { x: 0, y: 500 }] };
  const [d] = resolveSwings([l], [body('a', 0), left, right]);
  assert.equal(d!.open, false, 'shut beats a door drawn through a cabinet');
  assert.deepEqual(d!.quad, l.closed);
});

test('two leaves never end up in the same place', () => {
  const leaves = [leaf('a', 0, 1), leaf('a', 400, -1), leaf('b', 800, 1), leaf('b', 1200, -1)];
  const decisions = resolveSwings(leaves, [body('a', 0), body('b', 800)]);
  const open = decisions.filter((d) => d.open).map((d) => d.quad);
  for (let i = 0; i < open.length; i += 1) {
    for (let j = i + 1; j < open.length; j += 1) {
      assert.equal(overlaps(open[i]!, open[j]!, 1), false, 'no two open leaves overlap');
    }
  }
});
