import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arCount } from '../src/ui/plural';

/**
 * «1 مشاكل» is a number pasted in front of a plural, and a client reading it sees a machine, not a programme. Arabic
 * counts change word at one, at two, at three, and again at eleven.
 */
const forms = { one: 'مشكلة واحدة', two: 'مشكلتان', few: 'مشاكل', many: 'مشكلة' };

test('one and two take their own words, with no digit', () => {
  assert.equal(arCount(1, forms), 'مشكلة واحدة');
  assert.equal(arCount(2, forms), 'مشكلتان');
});

test('three to ten take the plural with the number', () => {
  assert.equal(arCount(3, forms), '3 مشاكل');
  assert.equal(arCount(10, forms), '10 مشاكل');
});

test('eleven and up go back to the singular', () => {
  assert.equal(arCount(11, forms), '11 مشكلة');
  assert.equal(arCount(23, forms), '23 مشكلة', 'twenty-three is still «eleven and up»');
  assert.equal(arCount(103, forms), '103 مشاكل', 'but a hundred and three takes the plural again');
  assert.equal(arCount(100, forms), '100 مشكلة');
});

test('a caller that gives no «many» word still gets a sentence', () => {
  assert.equal(arCount(12, { one: 'مشكلة واحدة', two: 'مشكلتان', few: 'مشاكل' }), '12 مشاكل');
});
