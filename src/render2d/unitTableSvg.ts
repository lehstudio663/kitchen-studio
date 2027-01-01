import { bidi, fmtMm } from '../core/format';
import { unitNumbers } from '../core/numbering';
import { unitRefs } from '../core/unitRef';
import type { Project } from '../core/types';
import { wallFrames } from '../core/room';
import { unitSpans } from '../core/units';

/**
 * «بيانات الوحدات والفتحات» as its own page.
 *
 * It used to be drawn inside the elevation, under the drawing, and `wallPageSvg` dropped it from the page on the way to
 * the paper: the sheet the workshop holds had numbers on the drawing (1 … 19) and no key that said what unit 12 was.
 * The table lives here instead, at the size a bench reads.
 *
 * The type is computed from the ink it prints, not from a box it has to fit: 2.6 mm of ink is what this face puts down
 * for a 3.6 mm em (0.72 of the em is ink), and the row is as tall as that line — one number, the same rule the cut list
 * is being rebuilt on. The unit's code is the key: the same ref that is on the drawing and in the 3D.
 */
export interface UnitTableRow {
  code: string;
  no: string;
  kind: string;
  where: string;
  widthMm: number;
  heightMm: number;
  note: string;
}

/** Ten units to the millimetre: the page is 277 mm wide, which is the box a landscape A4 leaves inside its margins. */
const UNITS_PER_MM = 10;
const W = 2770;
const PAD = 60;
/** 3.6 mm of em prints 2.6 mm of ink in this face; a row is its own line box plus air, never a number beside it. */
const FONT = 36;
const ROW = Math.round(FONT * 1.66 * 1.15);
const HEAD = 374;
const BOTTOM = 1550;

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function unitTableRows(p: Project): UnitTableRow[] {
  const refs = unitRefs(p);
  const numbers = unitNumbers(p);
  const walls = wallFrames(p.room).length;
  return p.units.map((u) => {
    const span = unitSpans(p.room, u).filter((s) => s.wall >= 0 && s.wall < walls).sort((a, b) => a.wall - b.wall)[0];
    const where = span ? `حيطة ${span.wall + 1} · ${fmtMm(Math.round(span.from))} مم` : 'قائم بذاته';
    return {
      code: refs.get(u.id) ?? '',
      no: numbers.has(u.id) ? String(numbers.get(u.id)) : '',
      kind: u.name,
      where,
      widthMm: Math.round(span ? Math.abs(span.to - span.from) : 0),
      heightMm: Math.round(u.height),
      // A note that repeats the type is not a note: an empty column says less than a wrong one and more than a copy.
      note: '',
    };
  }).sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
}

/** The columns, from the page's right edge leftwards. */
const COLS: Array<{ key: keyof UnitTableRow; title: string; w: number }> = [
  { key: 'code', title: 'الكود', w: 260 },
  { key: 'no', title: 'رقم الرسمة', w: 240 },
  { key: 'kind', title: 'النوع', w: 520 },
  { key: 'where', title: 'الموضع', w: 620 },
  { key: 'widthMm', title: 'العرض (مم)', w: 300 },
  { key: 'heightMm', title: 'الارتفاع (مم)', w: 320 },
  { key: 'note', title: 'ملاحظة', w: 260 },
];

/** How wide this text prints at FONT, in page units: this face averages 0.57 em a character. */
const textW = (s: string): number => s.length * FONT * 0.57;

function wrapCell(s: string, width: number): string[] {
  const words = s.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (textW(next) > width && line) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

export function unitTablePages(p: Project): string[] {
  const rows = unitTableRows(p);
  if (!rows.length) return [];
  // The header is one row of titles; the body rows are as tall as the tallest cell in them, so a long unit name takes
  // two lines and its row takes two lines with it.
  const measured = rows.map((r) => {
    const cells = COLS.map((c) => wrapCell(String(r[c.key] ?? ''), c.w - 24));
    const lines = Math.max(...cells.map((l) => l.length));
    return { r, cells, lines, h: lines * ROW };
  });
  const pages: Array<typeof measured> = [];
  let page: typeof measured = [];
  let used = 0;
  for (const m of measured) {
    if (page.length && used + m.h > BOTTOM - HEAD) { pages.push(page); page = []; used = 0; }
    page.push(m);
    used += m.h;
  }
  if (page.length) pages.push(page);

  const xs: number[] = [];
  let at = W - PAD;
  for (const c of COLS) { xs.push(at); at -= c.w; }

  return pages.map((rowsOnPage, index) => {
    const H = Math.min(BOTTOM, HEAD + rowsOnPage.reduce((a, m) => a + m.h, 0) + 40);
    const out: string[] = [];
    out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
    out.push(`<text x="${W - PAD}" y="110" text-anchor="start" direction="rtl" font-size="60" font-weight="700" fill="#24303a">بيانات الوحدات والفتحات</text>`);
    out.push(`<text x="${W - PAD}" y="180" text-anchor="start" direction="rtl" font-size="${FONT}" fill="#3b4652">${esc(bidi(`${p.name} · ${rows.length} وحدة${pages.length > 1 ? ` · صفحة ${index + 1} من ${pages.length}` : ''}`))}</text>`);
    COLS.forEach((c, k) => {
      out.push(`<text x="${xs[k]}" y="${HEAD - 24}" text-anchor="start" direction="rtl" font-size="${FONT}" font-weight="700" fill="#3b4652">${esc(c.title)}</text>`);
    });
    out.push(`<line x1="${PAD}" y1="${HEAD - 12}" x2="${W - PAD}" y2="${HEAD - 12}" stroke="#928878" stroke-width="2"/>`);
    let y = HEAD;
    for (const m of rowsOnPage) {
      m.cells.forEach((lines, k) => {
        lines.forEach((line, i) => {
          out.push(`<text x="${xs[k]}" y="${y + ROW * (i + 0.78)}" text-anchor="start" direction="rtl" font-size="${FONT}" fill="#24303a" data-kind="unit-table-cell">${esc(bidi(line))}</text>`);
        });
      });
      y += m.h;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / UNITS_PER_MM).toFixed(1)}mm" height="${(H / UNITS_PER_MM).toFixed(1)}mm" data-scale="${UNITS_PER_MM}" data-no-scale="1" data-kind="unit-table-page" data-rows="${rowsOnPage.length}" data-row-pitch="${ROW}">${out.join('')}</svg>`;
  });
}
