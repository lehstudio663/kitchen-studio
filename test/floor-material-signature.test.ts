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
// The procedural maps moved to their own module on 30 Dec (the split); the tile defaults live there now.
const texSrc = readFileSync(new URL('../src/ui/three/textures.ts', import.meta.url), 'utf8');

/** The floor's material branch, from its guard to the line that stores the signature it was built from. */
function floorBranch(): string {
  // The guard lost its `!technical`: the build now always writes on the mesh's own lit material (`unpaint` puts it
  // back first), so there is no shared grey to protect here any more. The branch is the same branch.
  const at = src.indexOf("if (poly.kind === 'floor')");
  assert.ok(at > 0, 'the floor branch exists');
  const end = src.indexOf('mesh.userData.fsig = fsig;', at);
  assert.ok(end > at, 'the branch stores its signature');
  return src.slice(at, end);
}

test('the floor material signature carries the gloss level', () => {
  const line = src.split('\n').find((l) => l.includes('const fsig = '));
  assert.ok(line, 'the floor signature is built somewhere in ThreeView');
  assert.match(line!, /\$\{fgl\}/, 'a change of gloss must rebuild the floor material');
});

test('a glossier floor is a lower roughness and a stronger reflection, not just a label', () => {
  const block = floorBranch();
  assert.match(block, /roughness: fgl === 'gloss' \? 0\.12 : fgl === 'satin' \? 0\.3 : 0\.6/);
  assert.match(block, /clearcoat: 1/);
  assert.match(block, /envMapIntensity: fgl === 'gloss' \? 0\.4 : 0\.3/);
});

test('the floor joint is dark and wide enough to survive the mip', () => {
  const block = floorBranch();
  // A light grout (#B4AFA5) at 1.5 px reached the screen as one flat value: span_robust 18.6 of 255.
  assert.match(block, /'#585349', 2\.0, 384\)/, 'the floor asks for a dark 3 mm joint at 384 px per tile');
  assert.match(texSrc, /function tileTexture\(wMm: number, hMm: number, colour: string, jointWanted = 3, jointColour = '#B4AFA5', jointMinPx = 1\.5, cellPx = 192\)/,
    'the wall and splashback keep the light grout as the default');
});
