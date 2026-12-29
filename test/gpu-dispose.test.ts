import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { disposeTextureSets } from '../src/ui/ThreeView';

/**
 * The gate's second finding: the GPU leak outlived the first pass.
 *
 * `three` keeps an uploaded texture on the card until something calls `dispose()`. The view loaded six catalogue
 * finishes as three maps each and freed none of them, and the three overlay meshes (`contact`, `ceilGrad`,
 * `splashLine`) were replaced on every rebuild without their geometry going anywhere.
 */

const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');

/** The body of the mount effect's cleanup, so a dispose added elsewhere cannot pass for this one. */
function cleanupBlock(): string {
  const at = src.indexOf('    return () => {\n      ro.disconnect();');
  assert.ok(at > 0, 'the mount cleanup is gone');
  const end = src.indexOf('\n    };', at);
  assert.ok(end > at, 'the mount cleanup is not closed');
  return src.slice(at, end);
}

test('all eighteen catalogue textures are freed, and only twice-counted ones would be missed', () => {
  const seen: string[] = [];
  const tex = (id: string) => ({ dispose: () => seen.push(id) });
  const n = disposeTextureSets([
    [tex('m0'), tex('m1'), tex('m2')],
    [tex('s0'), tex('s1'), tex('s2')],
    [tex('w0'), tex('w1'), tex('w2')],
    [tex('f0'), tex('f1'), tex('f2')],
    [tex('t0'), tex('t1'), tex('t2')],
    [tex('l0'), tex('l1'), tex('l2')],
  ]);
  assert.equal(n, 18);
  assert.equal(seen.length, 18);
  // A set that never loaded (a finish the catalogue could not find) must not throw.
  assert.equal(disposeTextureSets([undefined, [], undefined]), 0);
});

test('the cleanup frees every one of the six sets, not the three the first pass covered', () => {
  const block = cleanupBlock();
  for (const key of ['metal', 'stone', 'wall', 'floor', 'tile', 'leaf']) {
    assert.ok(block.includes(`pbr.current.${key}`), `pbr.current.${key} is not freed on unmount`);
  }
  assert.ok(block.includes('disposeTextureSets('), 'the cleanup does not call the set freer');
  assert.ok(block.includes('pbr.current = {};'), 'the freed set is kept on the ref and read again by the next mount');
});

test('the overlay meshes are freed with their geometry, not just dropped from the scene', () => {
  const block = cleanupBlock();
  for (const ref of ['contact', 'ceilGrad', 'splashLine']) {
    assert.ok(block.includes(ref), `${ref} is replaced on every rebuild and never freed`);
  }
  assert.ok(block.includes('geometry.dispose()'), 'the overlay geometry is not freed');
  assert.ok(block.includes('disposeMaterial('), 'the overlay material is not freed');
});

test('the reflection target and the environment go with it', () => {
  const block = cleanupBlock();
  for (const item of ['cubeRT.current?.dispose()', 'envTexRef.current?.dispose()', 'skyTex.current?.dispose()', 's.environment = null']) {
    assert.ok(block.includes(item), `${item} is missing from the cleanup`);
  }
});
