import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexEntries } from '../src/export/sheet';

/**
 * The contents page is written from the pages that exist, not from a second list kept by hand.
 *
 * They drifted: the sheet printed «٨ موقع كل وحدة» while thirty detail pages in front of it had already taken the
 * positions table to page 40, and the order of the entries did not match the order of the pages. Numbers come from
 * the pages now.
 */
test('the entry number is the page number, with the index itself counted first', () => {
  const entries = indexEntries(['المسقط العام', 'واجهة حيطة 0']);
  assert.deepEqual(entries, ['٢ · المسقط العام', '٣ · واجهة حيطة 0']);
});

test('a run of identical pages prints as a range with its count', () => {
  const labels = ['المسقط العام', ...Array(30).fill('تفصيل وحدة'), 'جدول الضلف'];
  const entries = indexEntries(labels);
  assert.equal(entries.length, 3);
  assert.equal(entries[1], '٣–٣٢ · تفصيل وحدة (٣٠)');
  assert.equal(entries[2], '٣٣ · جدول الضلف');
});

test('the last page of a range is the page a reader turns to', () => {
  const labels = ['a', 'b', 'b', 'c'];
  const entries = indexEntries(labels);
  // 1 index, 2 a, 3-4 b, 5 c
  assert.equal(entries[0], '٢ · a');
  assert.equal(entries[1], '٣–٤ · b (٢)');
  assert.equal(entries[2], '٥ · c');
});

test('no entry ever prints a count of zero', () => {
  // A range always covers at least two pages, so a «(٠)» on the index can only be a broken count.
  const entries = indexEntries(['a', 'b', 'b', 'b', 'c']);
  for (const e of entries) assert.ok(!/\(٠\)/.test(e), `«${e}» states a real count`);
});
