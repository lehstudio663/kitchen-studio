/* Flat colour: one material per finish, and the finish's own map kept.
 *
 * The panel's two findings, held as tests: `applyFlat` made a new material for every mesh — hundreds of shader
 * compiles in one tap — and it dropped the `map`, so «ألوان مسطحة» lost the marble's veins and the wood's grain for no
 * saving at all: `MeshBasicMaterial` takes a map and still lights nothing.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { applyFlat } from '../src/ui/ThreeView';

const meshWith = (colour: number, map: THREE.Texture | null): THREE.Mesh => new THREE.Mesh(
  new THREE.BoxGeometry(),
  new THREE.MeshStandardMaterial({ color: colour, map }),
);

test('one flat material per finish, not one per mesh', () => {
  const tex = new THREE.Texture();
  const a = meshWith(0x8b5a2b, tex);
  const b = meshWith(0x8b5a2b, tex);
  const c = meshWith(0x112233, tex);
  const scene = new Map<string, THREE.Object3D>([['a', a], ['b', b], ['c', c]]);
  applyFlat(scene, true);
  assert.equal(a.material, b.material, 'two meshes of the same finish share one material');
  assert.notEqual(a.material, c.material, 'a different finish is a different material');
  assert.ok((a.material as THREE.MeshBasicMaterial).isMeshBasicMaterial);
});

test('the flat material keeps the finish map and lights nothing', () => {
  const tex = new THREE.Texture();
  const m = meshWith(0x8b5a2b, tex);
  const scene = new Map<string, THREE.Object3D>([['m', m]]);
  applyFlat(scene, true);
  const flat = m.material as THREE.MeshBasicMaterial;
  assert.equal(flat.map, tex, 'the marble keeps its veins and the wood its grain');
  assert.equal(flat.isMeshBasicMaterial, true, 'a basic material has no light to compute');
});

test('a map and no map are not the same finish', () => {
  const tex = new THREE.Texture();
  const withMap = meshWith(0x8b5a2b, tex);
  const without = meshWith(0x8b5a2b, null);
  const scene = new Map<string, THREE.Object3D>([['a', withMap], ['b', without]]);
  applyFlat(scene, true);
  assert.notEqual(withMap.material, without.material);
});

test('switching back restores the lit material, and switching again reuses the cached one', () => {
  const tex = new THREE.Texture();
  const a = meshWith(0x8b5a2b, tex);
  const lit = a.material;
  const scene = new Map<string, THREE.Object3D>([['a', a]]);
  applyFlat(scene, true);
  const firstFlat = a.material;
  applyFlat(scene, false);
  assert.equal(a.material, lit, 'the lit material is put back, not rebuilt');
  applyFlat(scene, true);
  assert.equal(a.material, firstFlat, 'the second switch costs no new material');
});

test('a rebuilt scene gets its own cache', () => {
  const tex = new THREE.Texture();
  const one = meshWith(0x8b5a2b, tex);
  const two = meshWith(0x8b5a2b, tex);
  const first = new Map<string, THREE.Object3D>([['one', one]]);
  const second = new Map<string, THREE.Object3D>([['two', two]]);
  applyFlat(first, true);
  applyFlat(second, true);
  // Same finish, different scene: sharing across scenes would leak one scene's materials into the next.
  assert.notEqual(one.material, two.material);
});
