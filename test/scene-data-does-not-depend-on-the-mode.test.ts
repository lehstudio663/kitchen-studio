import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// A display switch must repaint the kitchen, not rebuild it. The scene's data was built from the swing, and the swing
// was resolved against the display mode - except `swingModeFor` ignores that argument and returns the swing it was
// given, so the mode entered the data for nothing. Measured: `dataRev` went 1 -> 10 over six switches, and every mesh
// that lives on a wall came back as a new object (its `uuid` changed on each switch). With the mode out of the list
// `dataRev` holds at 1 across the same six switches.
const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');

test('the scene data does not depend on the display mode', () => {
  const at = src.indexOf('const data = useMemo(');
  assert.ok(at > 0, 'the scene data is still built in one memo');
  const end = src.indexOf(');', src.indexOf('[project,', at));
  const block = src.slice(at, end);
  const deps = block.slice(block.lastIndexOf('['));
  assert.ok(!/\bmode\b/.test(deps), `the scene data is rebuilt when the display mode changes: ${deps.trim()}`);
});
