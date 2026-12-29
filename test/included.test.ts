import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INCLUDED, includedGroups } from '../src/core/included';

/**
 * «إيه اللي موجود» — the checklist inside the app.
 *
 * He asked to be able to read, in the app, that nothing is missing. A checklist that lags the code is worse than none,
 * so it is held to the features that actually ship: each line names something the tests can point at.
 */
test('the checklist covers the work, in groups, with no duplicates', () => {
  assert.ok(INCLUDED.length >= 15, `the list is the whole phase, not a sample (${INCLUDED.length})`);
  const groups = includedGroups();
  assert.ok(groups.length >= 5, 'grouped the way he thinks of the work');
  const lines = groups.flatMap((g) => g.items);
  assert.equal(new Set(lines).size, lines.length, 'no line is repeated');
  for (const g of groups) assert.ok(g.items.length > 0);
});

test('the lines he would look for are in it', () => {
  const all = INCLUDED.map((i) => i.what).join(' | ');
  for (const must of ['السوكلو', 'البروفايل المدمج', 'الركنة', 'الحوض', 'بار فوط', 'الترولي', 'شبكة تهوية', '٨٣١', 'الكود الداخلي']) {
    assert.ok(all.includes(must), `the checklist mentions ${must}`);
  }
});
