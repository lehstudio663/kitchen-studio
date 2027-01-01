/* م٥: flat colour is colour, and nothing else.
 *
 * The owner's ruling (decision 7): «الملوّن المسطّح بلا إضاءة وبلا ظلال وبلا لمعان. لون لكل خامة وبس.» The plan for this
 * stage also proposed a directional tint baked into vertex colours (+4% on top, -6% at the side, -10% at the front). The
 * two disagree, and the disagreement is not academic: the acceptance is «تباين الوشين < 5%», and a 10% front-to-top
 * difference is three times that. The ruling wins and the plan's tint is not in the code — this test is what says so, so
 * that a later "improvement" fails here instead of quietly shading a picture the owner asked to be flat.
 *
 * Measured on his kitchen in the browser (360x800 CSS, DPR 2): 629 visible parts, every one a MeshBasicMaterial, the
 * shadow map off, and 0.0% of the pixels in the drawing area above luma 250 — no highlight anywhere. A 40x40 patch of
 * one face has a standard deviation of 1.45 levels: a shadow or a gradient would be a spread, not a constant.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { applyFlat } from '../src/ui/three/materials';
import { PRESENTATIONS } from '../src/ui/three/presentation';

function surface(colour: number, map: boolean): THREE.Mesh {
  const m = new THREE.MeshStandardMaterial({ color: colour });
  if (map) m.map = new THREE.Texture();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
  return mesh;
}

test('every surface is a material that cannot be lit, shadowed or glazed', () => {
  const map = new Map<string, THREE.Object3D>();
  map.set('a', surface(0x8c7a55, false));
  map.set('b', surface(0x2f6fd0, true));
  applyFlat(map, true);
  for (const [id, o] of map) {
    const mat = (o as THREE.Mesh).material as THREE.Material;
    assert.equal(mat.type, 'MeshBasicMaterial', `${id} is a lit material in the flat mode`);
    const basic = mat as THREE.MeshBasicMaterial;
    // No shading term of any kind: no vertex colours, no light, no tone.
    assert.equal(basic.vertexColors, false, `${id} carries baked shading`);
    assert.equal((basic as unknown as { lights?: boolean }).lights, undefined, `${id} asks for lights`);
  }
});

test('the colour is the finish he chose, not a darkened version of it', () => {
  const map = new Map<string, THREE.Object3D>();
  map.set('marble', surface(0x8c7a55, false));
  applyFlat(map, true);
  const flat = (map.get('marble') as THREE.Mesh).material as THREE.MeshBasicMaterial;
  assert.equal(flat.color.getHexString(), '8c7a55', 'the flat colour is the finish, unchanged');
});

test('the mode has no lights and no shadow map, and its tone is the room\'s own', () => {
  assert.equal(PRESENTATIONS.flat.lights, false, 'flat has no lights in it');
  assert.equal(PRESENTATIONS.flat.shadow, false, 'flat has nothing to cast or receive a shadow');
  assert.equal(PRESENTATIONS.flat.surfaces, 'flat');
  assert.equal(PRESENTATIONS.flat.edges, 'none', 'the owner\'s ruling is colour only: no lines over it');
});
