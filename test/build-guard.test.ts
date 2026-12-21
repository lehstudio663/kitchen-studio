import test from 'node:test';
import assert from 'node:assert/strict';
import { staleArchives } from '../scripts/verify-build';

test('a checkout that still holds the import archive is refused', () => {
  assert.deepEqual(staleArchives(['kitchen-cad.zip', 'package.json', 'src']), ['kitchen-cad.zip']);
  assert.deepEqual(staleArchives(['kitchen-cad (2).zip', 'README.md']), ['kitchen-cad (2).zip']);
});

test('a checkout after the import is allowed through', () => {
  assert.deepEqual(staleArchives(['package.json', 'src', 'test', 'README.md']), []);
});
