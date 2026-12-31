import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cornerLeaves } from '../src/core/corner';
import { plinthHeight } from '../src/core/baseDetails';
import { frontOpening, frontsOf } from '../src/core/fronts2';
import type { CornerUnit, StraightUnit } from '../src/core/types';

const corner = (over: Partial<CornerUnit> = {}): CornerUnit => ({
  shape: 'corner', id: 'c', name: 'c', category: 'base', vertex: 0, legA: 900, legB: 900,
  depthA: 600, depthB: 600, height: 900, elevation: 0, ...over,
} as CornerUnit);
const straight = (over: Partial<StraightUnit> = {}): StraightUnit => ({
  shape: 'straight', id: 's', name: 's', category: 'base', wall: 0, along: 0,
  width: 900, depth: 600, height: 900, elevation: 0, doors: 2, ...over,
});
const r = (n: number) => Math.round(n * 100) / 100;

test('a corner leaf fills the same opening as a straight unit with the same height and plinth', () => {
  for (const [height, elevation, plinth] of [[900, 0, undefined], [820, 80, 80], [800, 1500, undefined]] as const) {
    const c = corner({ height, elevation, ...(plinth ? { plinth: { height: plinth, colour: '#3a3a3a' } } : {}) });
    const s = straight({ height, elevation, ...(plinth ? { plinth: { height: plinth, colour: '#3a3a3a' } } : {}) });
    const leaf = cornerLeaves(c)[0];
    assert.ok(leaf, 'the corner has a leaf');
    const straightLeaf = frontsOf(s).find((f) => f.kind === 'leaf');
    assert.ok(straightLeaf);
    assert.equal(r(leaf.height), r(straightLeaf.height), `corner ${height}/${elevation} vs straight`);
    // and the same floor line and top edge, measured from the unit's own floor
    assert.equal(r(leaf.y), r(straightLeaf.y), 'the leaf starts at the same level');
    assert.equal(r(leaf.height), r(frontOpening(s)), 'and it is the opening');
    assert.equal(r(leaf.y + leaf.height), r(height - 2.5), 'the leaf closes one reveal under the top');
  }
});

test('the corner the sheet got wrong: 900 body on an 80 plinth is an 815 leaf, not 895', () => {
  const c = corner({ height: 900, elevation: 0 });
  assert.equal(plinthHeight(c), 80);
  const leaf = cornerLeaves(c)[0]!;
  assert.equal(leaf.height, 815);
  assert.equal(leaf.y, 82.5);
});

test('the two legs and the 135 degree door all read the one opening', () => {
  const lFold = corner({ cornerKind: 'lFold' });
  const chamfer = corner({ cornerKind: 'chamfer135' });
  for (const c of [lFold, chamfer]) {
    for (const leaf of cornerLeaves(c)) {
      assert.equal(r(leaf.height), 815, `${c.cornerKind ?? 'two doors'} leaf`);
      assert.equal(r(leaf.y), 82.5);
    }
  }
  // The blind corner and the drawer front are the same opening too.
  for (const c of [corner({ doorSide: 'A' }), corner({ doorSide: 'B' })]) {
    for (const leaf of cornerLeaves(c)) assert.equal(r(leaf.height), 815);
  }
});
