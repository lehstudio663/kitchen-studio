import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

/**
 * The floor's material is rebuilt only when its signature changes. The gloss level was not in the signature, so
 * moving the floor from satin to gloss matched the old signature, the material was never rebuilt, and the new
 * roughness reached nothing on screen. That is what made `roughness 0.9 -> 0.3` produce byte-identical pixels and
 * hid the whole glossy-floor item behind a bug that looked like a lighting problem.
 *
 * This pins the signature to the finish it is built from, and pins the two numbers the gloss level drives.
 */
const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');

test('the floor material signature carries the gloss level', () => {
  const line = src.split('\n').find((l) => l.includes('const fsig = '));
  assert.ok(line, 'the floor signature is built somewhere in ThreeView');
  assert.match(line!, /\$\{fin\.gloss\.floor\}/, 'a change of gloss must rebuild the floor material');
});

test('a glossier floor is a lower roughness and a stronger reflection, not just a label', () => {
  const at = src.indexOf("if (poly.kind === 'floor' && !technical)");
  assert.ok(at > 0, 'the floor branch exists');
  const block = src.slice(at, at + 2600);
  assert.match(block, /roughness: fin\.gloss\.floor === 'gloss' \? 0\.12 : fin\.gloss\.floor === 'satin' \? 0\.3 : 0\.6/);
  assert.match(block, /clearcoat: 1/);
  assert.match(block, /envMapIntensity: fin\.gloss\.floor === 'gloss' \? 1\.5 : 0\.9/);
});

test('the floor joint is dark and wide enough to survive the mip', () => {
  const at = src.indexOf("if (poly.kind === 'floor' && !technical)");
  const block = src.slice(at, at + 2600);
  // A light grout (#B4AFA5) at 1.5 px reached the screen as one flat value: span_robust 18.6 of 255.
  assert.match(block, /'#585349', 2\.0, 384\)/, 'the floor asks for a dark 3 mm joint at 384 px per tile');
  assert.match(src, /function tileTexture\(wMm: number, hMm: number, colour: string, jointWanted = 3, jointColour = '#B4AFA5', jointMinPx = 1\.5, cellPx = 192\)/,
    'the wall and splashback keep the light grout as the default');
});
