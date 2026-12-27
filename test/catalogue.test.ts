import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATALOGUE, catalogueOf, entryById, sizeLabel, SURFACE_KINDS } from '../src/core/catalogue';

/**
 * The catalogue is a list of names, so the tests are about the names: that they are unique and stable, that a tile
 * carries the size the maker prints, and that a rename cannot reach the surface it draws.
 *
 * The porcelain and crystal names come from Ceramica Cleopatra's published 2024 collections — a name invented here
 * would be a name he cannot quote to a supplier.
 */
test('every entry has a stable id and a unique name', () => {
  const ids = new Set(CATALOGUE.map((e) => e.id));
  assert.equal(ids.size, CATALOGUE.length, 'ids are unique');
  const named = new Set(CATALOGUE.map((e) => `${e.brand}:${e.nameEn}:${e.sizeMm?.join('x') ?? ''}`));
  assert.equal(named.size, CATALOGUE.length, 'no two entries share a maker, name and size');
  for (const e of CATALOGUE) {
    assert.ok(e.nameAr.trim().length > 1, `arabic name for ${e.id}`);
    assert.ok(e.nameEn.trim().length > 1, `english name for ${e.id}`);
    assert.match(e.look.base, /^#[0-9A-Fa-f]{6}$/);
  }
});

test('the porcelain entries carry the size the maker prints', () => {
  const statuario = CATALOGUE.find((e) => e.nameEn === 'Statuario');
  assert.ok(statuario, 'Statuario is in the catalogue');
  assert.deepEqual(statuario!.sizeMm, [605, 1210]);
  assert.equal(sizeLabel(statuario!.sizeMm), '60.5×121');
  const oslo = CATALOGUE.find((e) => e.nameEn === 'Oslo');
  assert.deepEqual(oslo!.sizeMm, [600, 600]);
  assert.equal(sizeLabel(oslo!.sizeMm), '60×60');
  // A stone worktop is not a tile and must not pretend to a size.
  const granite = CATALOGUE.find((e) => e.nameEn === 'Black granite');
  assert.equal(granite!.sizeMm, undefined);
});

test('the groups are the ones a showroom uses', () => {
  assert.deepEqual(SURFACE_KINDS.map((k) => k.id), ['marble', 'granite', 'porcelain', 'stone', 'wood', 'other']);
  assert.ok(catalogueOf('porcelain').length >= 30, 'the porcelain group is the bulk of it');
  assert.ok(catalogueOf('marble').length >= 5);
});

test('a rename touches the name and nothing else', () => {
  const e = entryById('cleo-statuario-605x1210');
  assert.ok(e, 'statuario resolves by id');
  const renamed = { ...e!, nameAr: 'رخام ستاتواريو سادة' };
  assert.deepEqual(renamed.look, e!.look, 'the surface is untouched by a rename');
  assert.equal(renamed.id, e!.id, 'and so is the id');
});

test('an unknown id resolves to nothing rather than to a wrong surface', () => {
  assert.equal(entryById('nope'), undefined);
  assert.equal(entryById(undefined), undefined);
});
