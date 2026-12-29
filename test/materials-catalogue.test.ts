import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIALS, MATERIAL_SECTIONS, codeSourceLabel, materialLabel, materialsByCompany, materialsOf, materialsSummary,
  searchMaterials, statusLabel,
} from '../src/core/materials';

/**
 * The supplier catalogue, as the owner asked for it: every row the suppliers published, in four sections, grouped by
 * company, with nothing invented. These tests hold the two rules that matter: no Arabic name is made up, and no row
 * is dropped or double counted.
 */

test('every published row is in the catalogue, in the twelve categories the catalogue sells in', () => {
  const s = materialsSummary();
  assert.equal(s.total, 831, 'the final export is 831 rows');
  assert.equal(s.companies, 46, '46 companies');
  assert.deepEqual(MATERIAL_SECTIONS.map((x) => x.id), [
    'uv', 'cladding', 'fiber', 'aluminium_sheet', 'aluminium_finish', 'handle',
    'ceramic', 'porcelain', 'granite', 'marble', 'corner_unit', 'door_type',
  ]);
  const sum = s.bySection.reduce((n, b) => n + b.count, 0);
  assert.equal(sum, s.total, 'the sections add up to the whole catalogue');
  assert.equal(materialsOf('cladding').length, 243);
  assert.equal(materialsOf('fiber').length, 207);
  assert.equal(materialsOf('uv').length, 162);
  assert.equal(materialsOf('handle').length, 52);
  assert.equal(materialsOf('ceramic').length, 48);
  assert.equal(materialsOf('granite').length, 24);
  assert.equal(materialsOf('marble').length, 21);
  assert.equal(materialsOf('corner_unit').length, 10);
  assert.equal(materialsOf('porcelain').length, 1);
});

test('an internal code says it is ours, and a row with no code is not filtered by one', () => {
  const s = materialsSummary();
  assert.equal(s.internalCodes, 45, "the marble and granite codes are ours, not the suppliers'");
  assert.equal(s.withoutCode, 172, '172 rows carry no code');
  for (const row of MATERIALS.filter((m) => m.codeInternal)) {
    assert.equal(row.codeSource, 'internal');
    assert.equal(codeSourceLabel(row), 'كود داخلي');
    assert.ok(row.category === 'marble' || row.category === 'granite', `${row.company}: internal codes are the stone`);
  }
  assert.equal(codeSourceLabel(MATERIALS.find((m) => m.code && !m.codeInternal)!), 'كود المورد');
  assert.equal(codeSourceLabel(MATERIALS.find((m) => !m.code)!), 'من غير كود');
  // A code search finds the row with that code, and a name search still finds the rows that have none.
  const withCode = MATERIALS.find((m) => m.code && !m.codeInternal)!;
  assert.ok(searchMaterials(withCode.code).some((r) => r === withCode), 'the code finds its own row');
  const named = MATERIALS.find((m) => !m.code && m.nameEn)!;
  assert.ok(searchMaterials(named.nameEn).some((r) => r === named), 'a row with no code is still searchable by name');
});

test('the catalogue status is carried, not flattened', () => {
  const s = materialsSummary();
  assert.equal(s.unconfirmed, 150, '77 pending-verify and 73 unconfirmed are not confirmed');
  assert.equal(MATERIALS.filter((m) => m.status === 'pending-verify').length, 77);
  assert.equal(MATERIALS.filter((m) => m.status === 'unconfirmed').length, 73);
  assert.equal(MATERIALS.filter((m) => m.status === 'confirmed').length, 681);
  for (const row of MATERIALS) assert.equal(row.confirmed, row.status === 'confirmed');
  assert.equal(statusLabel(MATERIALS.find((m) => m.status === 'pending-verify')!), 'محتاج تأكيد');
  assert.equal(statusLabel(MATERIALS.find((m) => m.status === 'unconfirmed')!), 'غير متأكد');
  assert.equal(statusLabel(MATERIALS.find((m) => m.status === 'confirmed')!), 'مؤكد');
});

test('an Arabic name is only there when the catalogue printed one', () => {
  // The name is the supplier's, in whichever language they published: no translation is written into a row.
  for (const row of MATERIALS) {
    if (row.nameAr) assert.match(row.nameAr, /[\u0600-\u06FF]/, `${row.company}: an Arabic name is Arabic`);
    assert.notEqual(materialLabel(row), '—', `${row.company}: every row can be named`);
  }
  const withName = MATERIALS.find((m) => m.nameEn && m.code)!;
  assert.equal(materialLabel(withName), withName.nameEn);
  const arabic = MATERIALS.find((m) => m.nameAr)!;
  assert.equal(materialLabel(arabic), arabic.nameAr, 'the Arabic name wins when there is one');
});

test('every row keeps its status and its source, and a chip is drawn for all of them', () => {
  for (const row of MATERIALS) {
    assert.ok(['confirmed', 'pending-verify', 'unconfirmed'].includes(row.status), `${row.company}: ${row.status}`);
    assert.match(row.swatch, /^#[0-9A-Fa-f]{6}$/);
    // A source is a URL, or the photo of the shop's own swatch the row was read off. Nothing is left sourceless.
    assert.ok(row.source.length > 0, `${row.company} ${row.code}: a row without a source is a rumour`);
    assert.ok(row.source.startsWith('http') || row.source.startsWith('user-photo:'), `${row.company}: ${row.source}`);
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

test('a row the catalogue has not confirmed is shown and never counted as confirmed', () => {
  const s = materialsSummary();
  assert.equal(s.unconfirmed, 150);
  const pending = MATERIALS.filter((m) => !m.confirmed);
  assert.equal(pending.length, 150);
  for (const row of pending) {
    assert.notEqual(materialLabel(row), '—', 'it is still named, so the row reads as a product');
    assert.ok(['pending-verify', 'unconfirmed'].includes(row.status));
  }
});
