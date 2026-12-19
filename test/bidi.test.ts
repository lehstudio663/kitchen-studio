import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bidiParts } from '../src/ui/bidi';

test('a name with a size in it splits so the numbers stay in order', () => {
  const parts = bidiParts('مطبخ 4100×3600');
  assert.deepEqual(parts.map((p) => p.text), ['مطبخ ', '4100×3600']);
  assert.deepEqual(parts.map((p) => p.ltr), [false, true]);
});

test('a plain Arabic name has no left-to-right run', () => {
  assert.deepEqual(bidiParts('مطبخ البيت'), [{ text: 'مطبخ البيت', ltr: false }]);
});

test('a name that is only numbers is one left-to-right run', () => {
  assert.deepEqual(bidiParts('3000×2400'), [{ text: '3000×2400', ltr: true }]);
});
