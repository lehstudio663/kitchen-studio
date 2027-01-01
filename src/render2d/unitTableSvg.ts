import { bidi, fmtMm } from '../core/format';
import { unitNumbers } from '../core/numbering';
import { unitRefs } from '../core/unitRef';
import type { Project } from '../core/types';
import { wallFrames } from '../core/room';
import { unitSpans } from '../core/units';
import { hingeCount } from '../core/hardware';
import { frontsOf } from '../core/fronts2';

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
  /** The depth a side panel is cut to. A corner has two, so it prints both; a unit that has none says so. */
  depthMm: string;
  /** Hinges this unit needs, from `hingeCount` on each of its leaves. A unit with no leaves prints an em dash. */
  hinges: string;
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

/**
 * The depth cell, from the model and never from a constant.
 *
 * A corner cabinet is two runs meeting at the chamfer: it has a depth on each leg, and the side panels are cut to both,
 * so the cell prints `600×600` rather than one of the two. A unit that carries no depth prints an em dash: a column
 * with a blank in it reads as a column that was not filled in, which is worse than a column that was never added.
 */
function depthText(u: Project['units'][number]): string {
  if (u.shape === 'corner') {
    const a = Number(u.depthA);
    const b = Number(u.depthB);
    return Number.isFinite(a) && Number.isFinite(b) ? `${fmtMm(a)}×${fmtMm(b)}` : '—';
  }
  const d = Number((u as { depth?: number }).depth);
  return Number.isFinite(d) && d > 0 ? fmtMm(d) : '—';
}

/**
 * The hinges a unit needs, counted the way the hardware list counts them.
 *
 * `hingeCount` is the trade's own rule (two on a leaf up to 900 mm, one more every 500 mm above it) and it was already
 * being computed for the hardware rows and printed nowhere: the owner's kitchen carries 142 hinges on 48 units and not
 * one hardware figure reached the paper, so the fitter bought hinges by eye. The number here is the same function the
 * order is built from, per unit, so a unit's hinges can be added up down the column.
 */
function hingeText(u: Project['units'][number]): string {
  const leaves = frontsOf(u).filter((f) => f.kind === 'leaf');
  const n = leaves.reduce((a, f) => a + hingeCount(f.height), 0);
  return n > 0 ? String(n) : '—';
}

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
      depthMm: depthText(u),
      hinges: hingeText(u),
    };
  }).sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
}

/**
 * The columns, from the page's right edge leftwards.
 *
 * Two columns came from the dead space the first eight were carrying, and one column went.
 *
 * «العمق» took its 24 mm from «الموضع» (62 mm → 40 mm; its widest cell is 26.3 mm of ink) and «النوع» (52 mm → 48 mm;
 * widest cell 22.5 mm). «المفصلات» took its 20 mm from «ملاحظة», and then «ملاحظة» itself went: it carried `note: ''`
 * and nothing else — no module filled it, no override wrote it — and it printed an empty cell on 48 rows of 48. An
 * empty column is not a column that might be used later; it is paper taken from a column that is used now.
 *
 * The table is 244 mm of the 265 mm an A4 leaves inside the frame's margins, it still prints three pages of 17, 17 and
 * 14 rows, and the 21 mm it has left is room for the next column that carries a value.
 */
export const UNIT_TABLE_COLS: Array<{ key: keyof UnitTableRow; title: string; w: number }> = [
  { key: 'code', title: 'الكود', w: 260 },
  { key: 'no', title: 'رقم الرسمة', w: 240 },
  { key: 'kind', title: 'النوع', w: 480 },
  { key: 'where', title: 'الموضع', w: 400 },
  { key: 'widthMm', title: 'العرض (مم)', w: 300 },
  { key: 'depthMm', title: 'العمق (مم)', w: 240 },
  { key: 'hinges', title: 'المفصلات', w: 200 },
  { key: 'heightMm', title: 'الارتفاع (مم)', w: 320 },
];

/** Air kept inside a column on both sides, in page units: a header that touches its neighbour reads as one title. */
export const CELL_PAD = 24;

/** How wide this text prints at FONT, in page units: this face averages 0.57 em a character. */
export const unitTableTextW = (s: string): number => s.length * FONT * 0.57;
const textW = unitTableTextW;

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
    const cells = UNIT_TABLE_COLS.map((c) => wrapCell(String(r[c.key] ?? ''), c.w - CELL_PAD));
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
  for (const c of UNIT_TABLE_COLS) { xs.push(at); at -= c.w; }

  return pages.map((rowsOnPage, index) => {
    const H = Math.min(BOTTOM, HEAD + rowsOnPage.reduce((a, m) => a + m.h, 0) + 40);
    const out: string[] = [];
    out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`);
    out.push(`<text x="${W - PAD}" y="110" text-anchor="start" direction="rtl" font-size="60" font-weight="700" fill="#24303a">بيانات الوحدات والفتحات</text>`);
    // The project's name is NOT printed here: the page frame prints it in its own header line («المطبخ · 2027-01-01»),
    // and this line repeated it — measured on the shipped set, p073 and p076 carried two lines with the same name
    // crossing each other by 3.4 mm. What this line adds is the count and the page number, and it prints those alone.
    out.push(`<text x="${W - PAD}" y="180" text-anchor="start" direction="rtl" font-size="${FONT}" fill="#3b4652">${esc(bidi(`${rows.length} وحدة${pages.length > 1 ? ` · صفحة ${index + 1} من ${pages.length}` : ''}`))}</text>`);
    UNIT_TABLE_COLS.forEach((c, k) => {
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
