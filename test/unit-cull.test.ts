/* «في وحدات ممسحة» — units that disappear when he turns the camera and never come back.
 *
 * The cull was one-way: a mesh was set invisible and nothing set it visible again, so every camera move could only
 * ever remove more. These tests hold the rule from both sides, which is the only way it can be right.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { unitCulled } from '../src/ui/three/cutaway';

// A unit against the wall at z = 0. `outward` points AWAY from the room, at the wall it stands on — that is how the
// view builds it (`centre - roomCentre`), so a camera behind the wall has a positive dot.
const unit = { centre: new THREE.Vector3(2, 0, 0.3), outward: new THREE.Vector3(0, 0, -1) };

test('a unit is hidden for a camera standing behind it', () => {
  assert.equal(unitCulled(unit, new THREE.Vector3(2, 1, -2), false), true);
});

test('and comes back the moment the camera is on the room side', () => {
  assert.equal(unitCulled(unit, new THREE.Vector3(2, 1, -2), false), true);
  assert.equal(unitCulled(unit, new THREE.Vector3(2, 1, 3), false), false, 'the same unit, the camera moved');
  // And back again: nothing is sticky.
  assert.equal(unitCulled(unit, new THREE.Vector3(2, 1, -2), false), true);
});

test('inside the room nothing is culled', () => {
  for (const z of [-2, 0.3, 3]) {
    assert.equal(unitCulled(unit, new THREE.Vector3(2, 1, z), true), false, `camera at z=${z} inside the room`);
  }
});

test('the plane is the unit\'s own outward direction, not the wall it happens to be on', () => {
  // A unit on the left wall faces +x; a camera at x = -1 is behind it, one at x = +3 is not.
  const left = { centre: new THREE.Vector3(0.3, 0, 2), outward: new THREE.Vector3(-1, 0, 0) };
  assert.equal(unitCulled(left, new THREE.Vector3(-1, 1, 2), false), true);
  assert.equal(unitCulled(left, new THREE.Vector3(3, 1, 2), false), false);
});
