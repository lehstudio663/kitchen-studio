import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPdf, fit } from '../src/export/pdf';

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

test('an image is centred on its own page, not on A4', () => {
  // A sheet printed at its stated scale gets its own page size; centring on the A4 constants put every
  // elevation of a wider page outside it, and the top and left — title and dimensions — were what got cut.
  const page = fit(3000, 2400, 1190, 842);
  assert.ok(page.x >= 0 && page.y >= 0, `image starts inside the page (${page.x}, ${page.y})`);
  assert.ok(page.x + page.w <= 1190 + 0.01, 'image ends inside the page width');
  assert.ok(page.y + page.h <= 842 + 0.01, 'image ends inside the page height');
  // and it is centred: equal space on both sides
  assert.ok(Math.abs(page.x - (1190 - page.x - page.w)) < 0.01);
  assert.ok(Math.abs(page.y - (842 - page.y - page.h)) < 0.01);
});
