import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openingHeight, withOpeningHeight } from '../src/core/openings';
import { newOpening } from '../src/ui/logic';
import { createProject } from '../src/model/project';

/**
 * The screen shows sill + the opening's own height; the model stores the top.
 * One round trip proves the conversion does not drift.
 */
test('opening height round-trips: sill + height -> head -> height', () => {
  const p = createProject({ name: 'x', width: 4000, length: 3000 });
  const o = newOpening(p, 'window', 0);
  const a = withOpeningHeight({ ...o, sill: 900, head: 2100 }, 1500);
  assert.equal(a.head, 2400);
  assert.equal(openingHeight(a), 1500);
  const b = withOpeningHeight({ ...a, sill: 1200 }, 1500);
  assert.equal(b.head, 2700);
  assert.equal(openingHeight(b), 1500);
  // and a height typed as 0 is still the honest 0, not the old value
  assert.equal(openingHeight(withOpeningHeight(b, 0)), 0);
});
