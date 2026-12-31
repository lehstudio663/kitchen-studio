import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { applyFlat, disposeMaterial } from '../src/ui/three/materials';

/**
 * «افتح الكل» was taking the whole canvas away: the scene rebuild disposes the materials of the meshes it removes,
 * the flat cache handed the same material to the new meshes, and three threw inside its own uniform refresh on the
 * first draw. The error reached the React boundary and ThreeView unmounted with the canvas.
 *
 * What is pinned here is the ownership rule that stops it: a material the cache owns is not the mesh's to dispose.
 */
test('the flat cache owns its materials, so a rebuild cannot dispose one that is about to be reused', () => {
  const map = new Map<string, THREE.Object3D>();
  const first = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8c7a55 }));
  map.set('u1', first);
  applyFlat(map, true);
  const flat = first.material as unknown as THREE.MeshBasicMaterial;
  assert.equal(flat.userData.flat, true);
  assert.equal(flat.userData.shared, true, 'a cached flat material belongs to the cache, not to one mesh');

  let disposed = false;
  flat.addEventListener('dispose', () => { disposed = true; });
  disposeMaterial(flat);
  assert.equal(disposed, false, 'the teardown of a scene must leave the cached material alive');
});

test('a second build off the same meshes map is handed the same flat material', () => {
  const map = new Map<string, THREE.Object3D>();
  const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8c7a55 }));
  map.set('a', a);
  applyFlat(map, true);
  const flatA = a.material as unknown as THREE.MeshBasicMaterial;

  const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8c7a55 }));
  map.set('b', b);
  applyFlat(map, true);
  assert.equal(b.material, flatA, 'one material per finish, and the same one across a rebuild');

  // And the lit material each mesh was wearing is still on the mesh, so the flat switch comes back off.
  applyFlat(map, false);
  assert.equal(a.material, a.userData.litMaterial);
  assert.equal(b.material, b.userData.litMaterial);
});
