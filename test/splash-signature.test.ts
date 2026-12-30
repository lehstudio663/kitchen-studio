import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

/**
 * The splashback band is rebuilt only when its geometry signature changes. `worktopTop` was missing from that
 * signature, and it is what feeds the hole cut for a window - so changing the worktop's thickness moved the hole in
 * the arithmetic and the stored geometry stayed, because nothing in the signature had changed. Fifth time in one
 * session that a value was written and never reached the thing it was meant to change.
 */
const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');

test('the splashback geometry signature carries the worktop top', () => {
  const line = src.split('\n').find((l) => l.includes('const splashGeoSig = '));
  assert.ok(line, 'the splashback signature is built somewhere in ThreeView');
  assert.match(line!, /\$\{worktopTop\}/, 'a change of worktop thickness must rebuild the band');
});
