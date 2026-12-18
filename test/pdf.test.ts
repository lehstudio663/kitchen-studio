import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPdf } from '../src/export/pdf';

/**
 * The sheet export has to be a real PDF: a broken byte structure opens in nothing.
 * These checks read the bytes back the way a viewer does (header, xref, object offsets).
 */
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
const bytes = buildPdf(
  [
    { jpeg, width: 2400, height: 1654 },
    { jpeg, width: 2400, height: 1200 },
    { jpeg, width: 2400, height: 1200 },
  ],
  'مطبخ',
);
const text = new TextDecoder('latin1').decode(bytes);

test('pdf: header and EOF are right', () => {
  assert.ok(text.startsWith('%PDF-1.4'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
});

test('pdf: one page object per page and the tree counts them', () => {
  assert.equal((text.match(/\/Type \/Page /g) || []).length, 3);
  assert.ok(text.includes('/Count 3'));
  assert.ok(text.includes('/Kids [3 0 R 6 0 R 9 0 R]'));
});

test('pdf: each image carries its real pixel size and byte length', () => {
  assert.ok(text.includes('/Width 2400 /Height 1654'));
  assert.equal((text.match(/\/Filter \/DCTDecode/g) || []).length, 3);
  assert.ok(text.includes(`/Length ${jpeg.length} >>\nstream`));
});

test('pdf: the xref points at the objects it claims', () => {
  const at = Number(/startxref\n(\d+)/.exec(text)![1]);
  assert.equal(text.slice(at, at + 4), 'xref');
  const entries = [...text.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  assert.equal(entries.length, 11); // catalog, page tree, 3 x (page, contents, image)
  assert.ok(text.includes('/Size 12'));
  entries.forEach((off, i) => {
    assert.equal(text.slice(off, off + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`);
  });
});
