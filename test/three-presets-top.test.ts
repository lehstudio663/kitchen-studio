import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

/**
 * The camera presets are camera presets. While the 3D tab shows the plan, the picture is the sheet's own SVG and the
 * camera is not on screen at all: «ركنة» and «مسقط» then move a camera nobody can see, and a button that changes
 * nothing is the one thing a phone must never show - the man pressing it decides the app is broken. The grid is
 * therefore not drawn inside the top preset, and the front views stay, which are the way back out of it.
 */

const here = new URL('..', import.meta.url).pathname;
const app = readFileSync(join(here, 'src/ui/App.tsx'), 'utf8');

test('the camera presets are not drawn inside the top preset', () => {
  const grid = app.indexOf('data-testid="three-presets"');
  assert.ok(grid > 0, 'App.tsx still has the presets grid');
  const corner = app.indexOf('data-testid="view-corner"');
  const top = app.indexOf('data-testid="view-top"');
  assert.ok(corner > grid && top > grid, 'both camera buttons sit inside the presets grid');
  // The expression that opens the block, read from the source the bundle is built from.
  const before = app.slice(Math.max(0, grid - 220), grid);
  assert.ok(
    before.includes("view.preset !== 'top' ?"),
    'the presets grid is drawn only outside the top preset',
  );
});
