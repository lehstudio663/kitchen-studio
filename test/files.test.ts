import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeFileError, safeFileName, SAVE_DIRECTORY } from '../src/ui/files';

/**
 * The file he gets off the phone has to be a file he can find and recognise.
 *
 * The Android path used to strip the name to ASCII, so «مطبخ-sheet.pdf» arrived as «-sheet-2026-12-28.pdf»: a name
 * that starts with a dash, says nothing about the kitchen, and looks like a broken export. It also wrote into the
 * cache folder, which Android clears on its own.
 */
test('an Arabic project name survives into the file name', () => {
  assert.equal(safeFileName('مطبخ-sheet.pdf'), 'مطبخ-sheet.pdf');
  assert.equal(safeFileName('مطبخ المطبخ الرئيسي.kcad.json'), 'مطبخ المطبخ الرئيسي.kcad.json');
});

test('only what a filesystem refuses is replaced', () => {
  assert.equal(safeFileName('a/b:c*d?e.pdf'), 'a-b-c-d-e.pdf');
  assert.equal(safeFileName('مطبخ/العميل.pdf'), 'مطبخ-العميل.pdf');
  assert.equal(safeFileName('--x--.pdf'), 'x.pdf');
  assert.equal(safeFileName('اسم\u0000فيه\u0007تحكم.pdf'), 'اسم-فيه-تحكم.pdf');
});

test('a name with nothing usable falls back instead of producing «-.pdf»', () => {
  assert.equal(safeFileName(''), 'kitchen');
  assert.equal(safeFileName('///'), 'kitchen');
  assert.equal(safeFileName('!!!'), 'kitchen');
});

test('the file is written where it stays, not into the cache Android clears', () => {
  assert.equal(SAVE_DIRECTORY, 'DOCUMENTS');
});

test('a failed save says why instead of failing silently', () => {
  const message = describeFileError(new Error('permission denied'));
  assert.ok(message.includes('permission denied'), 'the reason reaches the screen');
  assert.ok(describeFileError('boom').includes('boom'), 'a non-Error reason is carried too');
});
