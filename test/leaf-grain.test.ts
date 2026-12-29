import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leafCarriesGrain, DOOR_FINISHES } from '../src/core/catalogue';

/**
 * «الـ3D مش شايل ألوان الوحدات … الخامات مسجّلة رمادي مطفي، والـ3D بيوروا خشب».
 *
 * The renderer decided the leaf's grain with `product ? product.family === 'wood' : face !== 'glass'`. A project with
 * no product — his own, «رمادي مطفي» at #9AA0A6 — therefore took the wood grain, and a matt grey front came out looking
 * like timber. Absence is not evidence of wood: no product means a lacquered panel in the colour he picked.
 */

test('no catalogue product means no grain, whatever the face is', () => {
  assert.equal(leafCarriesGrain(undefined), false);
  assert.equal(leafCarriesGrain(''), false);
  assert.equal(leafCarriesGrain('not-a-product'), false);
});

test('a wood product carries the grain, and nothing else does', () => {
  const wood = DOOR_FINISHES.filter((d) => d.family === 'wood');
  const other = DOOR_FINISHES.filter((d) => d.family !== 'wood');
  assert.ok(wood.length > 0, 'the catalogue has wood leaves');
  assert.ok(other.length > 0, 'and leaves that are not wood');
  for (const d of wood) assert.equal(leafCarriesGrain(d.id), true, `${d.id} is wood`);
  for (const d of other) assert.equal(leafCarriesGrain(d.id), false, `${d.id} is ${d.family}, not wood`);
});
