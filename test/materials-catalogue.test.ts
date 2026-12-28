import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIALS, MATERIAL_SECTIONS, materialLabel, materialsByCompany, materialsOf, materialsSummary,
} from '../src/core/materials';

/**
 * The supplier catalogue, as the owner asked for it: every row the suppliers published, in four sections, grouped by
 * company, with nothing invented. These tests hold the two rules that matter: no Arabic name is made up, and no row
 * is dropped or double counted.
 */

test('every published row is in the catalogue, in the four sections the suppliers sell in', () => {
  const s = materialsSummary();
  assert.equal(s.total, MATERIALS.length);
  assert.equal(s.total, 386, '398 published rows, 12 of them a second printing of the same colour');
  assert.deepEqual(MATERIAL_SECTIONS.map((x) => x.id), ['uv', 'cladding', 'aluminium_sheet', 'handle']);
  const sum = s.bySection.reduce((n, b) => n + b.count, 0);
  assert.equal(sum, s.total, 'the sections add up to the whole catalogue');
  assert.equal(materialsOf('uv').length, 150);
  assert.equal(materialsOf('cladding').length, 152);
  assert.equal(materialsOf('aluminium_sheet').length, 32);
  assert.equal(materialsOf('handle').length, 52);
  // Fibre is absent, not empty: no supplier published a colour card for it, so no section was invented for it.
  assert.equal(MATERIAL_SECTIONS.some((x) => (x.id as string) === 'fiber'), false);
});

test('no Arabic name is invented for a supplier colour', () => {
  for (const row of MATERIALS) assert.equal(row.nameAr, '', `${row.company} ${row.code}: no published Arabic name`);
  // And the label falls back to the supplier's own English name, then to the code a workshop orders by.
  const withName = MATERIALS.find((m) => m.nameEn && m.code)!;
  assert.equal(materialLabel(withName), withName.nameEn);
  const codeOnly = MATERIALS.find((m) => !m.nameEn && m.code)!;
  assert.equal(materialLabel(codeOnly), codeOnly.code);
  for (const row of MATERIALS) assert.notEqual(materialLabel(row), '—', `${row.company}: every row can be named`);
});

test('every row came off a published catalogue and keeps its source', () => {
  for (const row of MATERIALS) {
    assert.ok(row.status === 'confirmed' || row.status === 'unconfirmed');
    assert.equal(row.confirmed, row.status === 'confirmed');
    assert.ok(row.source.startsWith('http'), `${row.company} ${row.code}: a row without a source is a rumour`);
    assert.match(row.swatch, /^#[0-9A-Fa-f]{6}$/);
  }
});

test('rows are grouped by company inside each section, and nothing is lost in the grouping', () => {
  for (const sec of MATERIAL_SECTIONS) {
    const groups = materialsByCompany(sec.id);
    const flat = groups.flatMap((g) => g.rows);
    assert.equal(flat.length, materialsOf(sec.id).length, `${sec.id}: every row lands in a group`);
    assert.equal(new Set(groups.map((g) => g.company)).size, groups.length, `${sec.id}: one group per company`);
    for (const g of groups) assert.ok(g.rows.every((r) => r.company === g.company));
  }
  assert.deepEqual(
    materialsByCompany('uv').map((g) => g.company),
    ['لايت ستار — Light Star', 'برايم وود — Prime Wood', 'إيجيبت وود — Egypt Wood', 'أبو خالد للأخشاب — Abo Khaled (Yıldız UV Lac)'],
  );
});

test('a colour the supplier did not name is flagged as an approximation, not passed off as their card', () => {
  const s = materialsSummary();
  assert.equal(s.approximateSwatches, MATERIALS.filter((m) => m.swatchApprox).length);
  assert.ok(s.approximateSwatches < MATERIALS.length, 'most names carry a colour word');
  // A named colour gets a chip that is not the neutral fallback; a bare sheet or a handle says it is approximate.
  const black = MATERIALS.find((m) => /black/i.test(m.nameEn))!;
  assert.equal(black.swatchApprox, false);
  assert.equal(black.swatch, '#1C1C1E');
  const bare = MATERIALS.find((m) => m.category === 'aluminium_sheet' && !m.nameEn)!;
  assert.equal(bare.swatchApprox, true);
});

test('the three Dolphin handles are listed, marked unconfirmed, and never counted as a supplier number', () => {
  const s = materialsSummary();
  assert.equal(s.unconfirmed, 3);
  const dolphin = MATERIALS.filter((m) => !m.confirmed);
  assert.equal(dolphin.length, 3);
  for (const row of dolphin) {
    assert.equal(row.company, 'دولفين لاستيراد مستلزمات الأثاث — Dolphin');
    assert.equal(row.category, 'handle');
    assert.match(row.source, /^https?:\/\//);
    assert.notEqual(materialLabel(row), '—', 'it is still named, so the row reads as a product');
  }
});
