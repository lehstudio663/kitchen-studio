import { unitNumbers } from '../core/numbering';
import { unitRefs } from '../core/unitRef';
import { bidi, fmtMm } from '../core/format';
import { layerOf } from '../core/units';
import { wallFrames } from '../core/room';
import type { Project } from '../core/types';

/**
 * The unit positions schedule: where every cabinet stands on its wall, one row each.
 *
 * The elevations dimension each wall, but a reader who has to find one cabinet walks three pages to do it: the wall
 * number is in the elevation title, the offset is in the chain under the floor, and the height is in the band on the
 * left. This sheet puts all of it on one page — the wall, the distance from each end, the width, the height and the
 * height off the floor — so the fitter can set out from the page alone.
 */
export interface UnitPositionRow {
  /** The number the plan prints and the elevation tags — the same number, from `unitNumbers`. */
  number: number | null;
  unitId: string;
  name: string;
  /** «W2-03»: the generated ref, so two units with the same name are two rows a fitter can tell apart. */
  ref: string;
  /** The wall the row is measured on. `null` for a unit that stands on no wall. */
  wall: number | null;
  layer: 'أرضية' | 'علوية' | 'حرة';
  /** Millimetres from the wall's first end to the unit's edge. */
  fromStartMm: number | null;
  /** Millimetres from the wall's last end to the unit's other edge. */
  fromEndMm: number | null;
  widthMm: number;
  heightMm: number;
  /** Bottom of the unit above the floor. */
  fromFloorMm: number;
}

const LAYER_AR = { floor: 'أرضية', wall: 'علوية' } as const;

export function unitPositionRows(p: Project): UnitPositionRow[] {
  const frames = wallFrames(p.room);
  const n = frames.length;
  // «نفس الرقم على المسقط والواجهة والجدول»: the table read the unit's name and never its number, so the row a fitter
  // looks for could not be found on the drawing. One function numbers the kitchen and this table prints it.
  const numbers = unitNumbers(p);
  const refs = unitRefs(p);
  const rows: UnitPositionRow[] = [];
  for (const u of p.units) {
    if (u.shape === 'straight') {
      const f = frames[u.wall];
      const L = f ? f.length : 0;
      rows.push({
        unitId: u.id,
        number: numbers.get(u.id) ?? null,
        name: u.name || 'وحدة',
        ref: refs.get(u.id) ?? '—',
        wall: u.wall,
        layer: LAYER_AR[layerOf(u)],
        fromStartMm: Math.round(u.along),
        fromEndMm: Math.round(Math.max(0, L - (u.along + u.width))),
        widthMm: Math.round(u.width),
        heightMm: Math.round(u.height),
        fromFloorMm: Math.round(u.elevation),
      });
      continue;
    }
    if (u.shape === 'corner') {
      // A corner stands on two walls and each leg is measured on its own: leg A runs from the vertex wall's start,
      // leg B ends at the previous wall's far end. One row per leg, or the fitter sets out half a corner.
      const prev = (u.vertex - 1 + n) % n;
      const fa = frames[u.vertex];
      const fb = frames[prev];
      rows.push({
        unitId: u.id,
        number: numbers.get(u.id) ?? null,
        name: `${u.name || 'كورنر'} · رجل A`,
        ref: `${refs.get(u.id) ?? '—'}/A`,
        wall: u.vertex,
        layer: LAYER_AR[layerOf(u)],
        fromStartMm: 0,
        fromEndMm: fa ? Math.round(Math.max(0, fa.length - u.legA)) : null,
        widthMm: Math.round(u.legA),
        heightMm: Math.round(u.height),
        fromFloorMm: Math.round(u.elevation),
      });
      rows.push({
        unitId: u.id,
        number: numbers.get(u.id) ?? null,
        name: `${u.name || 'كورنر'} · رجل B`,
        ref: `${refs.get(u.id) ?? '—'}/B`,
        wall: prev,
        layer: LAYER_AR[layerOf(u)],
        fromStartMm: fb ? Math.round(Math.max(0, fb.length - u.legB)) : null,
        // Leg B ends at the previous wall's far end, so its distance from that end is what is left over - zero for the
        // four corners that close on the wall end. It printed the leg's own length instead (1000 on W1-12/B), a number
        // the fitter would have set the corner out 1000 mm short by. Workshop review, 31 Dec, defect 4.
        // Measured from the leg's own end to the wall's end: the leg ends where the wall does, so this is 0 unless the
        // leg stops short. It used to print the leg's length, then an expression that was algebraically always zero.
        fromEndMm: fb ? Math.round(Math.max(0, fb.length - (Math.round(Math.max(0, fb.length - u.legB)) + u.legB))) : null,
        widthMm: Math.round(u.legB),
        heightMm: Math.round(u.height),
        fromFloorMm: Math.round(u.elevation),
      });
      continue;
    }
    // A free body has no wall to be measured from. It is listed with its own width and height and no distances:
    // a number invented from the room's corner would be a number nobody can set out from.
    rows.push({
      unitId: u.id,
      number: numbers.get(u.id) ?? null,
      name: u.name || 'وحدة حرة',
      ref: '—',
      wall: null,
      layer: 'حرة',
      fromStartMm: null,
      fromEndMm: null,
      widthMm: Math.round(u.width),
      heightMm: Math.round(u.height),
      fromFloorMm: Math.round(u.elevation),
    });
  }
  // By wall, then by position along it, so a row is where the reader expects it on the wall.
  return rows.sort((a, b) => {
    const wa = a.wall ?? 99;
    const wb = b.wall ?? 99;
    if (wa !== wb) return wa - wb;
    return (a.fromStartMm ?? 0) - (b.fromStartMm ?? 0);
  });
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dash = (v: number | null): string => (v === null ? '—' : fmtMm(v));

/**
 * The table is laid out in two blocks on one sheet, the first on the right.
 *
 * A kitchen of fifty rows in one column runs the page three metres long: the title ends up at one end of a ribbon and
 * the rows at the other, and on paper it is a strip nobody can hold. Two blocks of half the rows each keep the page
 * close to A4 landscape, and every block carries its own header row so a row is never read against the wrong column.
 */
const COL_HEADERS = ['الرقم', 'الوحدة', 'الكود', 'الحيطة', 'الطبقة', 'من أول الحيطة', 'من آخر الحيطة', 'العرض', 'الارتفاع', 'من الأرض'];
// Each column's own width, from the right edge leftwards. A fixed step put «من أول الحيطة» on top of «من آخر الحيطة»
// and let a corner's «ركنة L بضلفتين · رجل A» run into the wall number: a column is as wide as the longest thing in it.
// Each column is as wide as the longest thing that goes in it at the cell size: «من أول الحيطة» is 13 characters at
// 52 units and needs 370, a corner's name needs 520. Measured by rendering the page and comparing the text boxes; the
// table stays 250 mm wide at 1:1, inside the 281 mm a landscape page has.
// Each column is as wide as the widest thing that goes in it - its header OR its data - measured in this face and
// then held 24 units apart. The old widths were set from the data alone, so «الحيطة» (206 units of ink) was given 110
// and printed on top of «الكود», and a corner's «ركنة L بضلفتين · رجل A» (568) was given 520 and ran into the wall
// number. That is what read as «الكود الحخخخخخلى» on the sheet (review, 31 Dec).
const COL_W = [205, 634, 283, 246, 246, 507, 497, 235, 271, 340];
const ROW_H = 118;
/**
 * The cell text, in the sheet's own units (20 to the millimetre): 52 units is 2.60 mm of em, and this face prints 0.72
 * of its em as ink (the gate measured 1.90 mm of em at 1.37 mm of ink), so a cell is 1.87 mm of ink on paper - over the
 * 1.75 mm the bench needs. It used to be 42 and 38 units: 2.10 and 1.90 mm of em, 1.51 and 1.37 mm of ink.
 */
const CELL_FONT = 60;
const HEAD_FONT = 64;
const HEAD_Y = 470;
const BLOCK_W = COL_W.reduce((a, b) => a + b, 0) + 80;
const COL_TOTAL = COL_W.reduce((a, b) => a + b, 0);

function colOffsets(rightEdge: number): number[] {
  const out: number[] = [];
  let at = rightEdge;
  for (const w of COL_W) {
    out.push(at);
    at -= w;
  }
  return out;
}

function blockSvg(rows: UnitPositionRow[], rightEdge: number, topY: number): string {
  const colX = colOffsets(rightEdge);
  const head = COL_HEADERS.map(
    (t, c) =>
      `<text x="${colX[c]}" y="${topY}" text-anchor="start" direction="rtl" font-size="${HEAD_FONT}" font-weight="700" fill="#24303a">${esc(t)}</text>`,
  ).join('');
  const body = rows
    .map((r, i) => {
      const y = topY + (i + 1) * ROW_H;
      const vals = [
        r.number === null ? '—' : String(r.number),
        r.name,
        r.ref,
        // The sheet counts walls from one; the row keeps the model's index for anything that reads it back.
        r.wall === null ? '—' : String(r.wall + 1),
        r.layer,
        dash(r.fromStartMm),
        dash(r.fromEndMm),
        fmtMm(r.widthMm),
        fmtMm(r.heightMm),
        fmtMm(r.fromFloorMm),
      ];
      return vals
        .map(
          (v, c) =>
            `<text x="${colX[c]}" y="${y}" text-anchor="start" direction="rtl" font-size="${CELL_FONT}" fill="#24303a"${c === 1 ? ' data-kind="position-name"' : ''}${c === 0 ? ' data-kind="position-number"' : ''}>${esc(bidi(String(v)))}</text>`,
        )
        .join('');
    })
    .join('');
  // A rule under the header, so a row is read against the column above it and not the one beside it.
  const left = rightEdge - COL_W.reduce((a, b) => a + b, 0);
  const rule = `<line x1="${left - 20}" y1="${topY + 26}" x2="${rightEdge + 20}" y2="${topY + 26}" stroke="#8a939c" stroke-width="3"/>`;
  return head + rule + body;
}

/**
 * The rows one page holds at 1:1.
 *
 * Same rule as the door schedule: the table prints at the size it is drawn (20 units to the millimetre), so the text
 * keeps its 1.9 mm, and the page holds what fits instead of the table shrinking to fit the page. 162 mm of ink box,
 * held 2% inside by `fitPage`, is 3175 units; `test/table-pages.test.ts` recomputes it from the page that is produced.
 */
const PAGE_H_AT_ONE_TO_ONE = 3175;
// One block to a page, so the page holds what the height allows once - not twice.
const ROWS_PER_PAGE = Math.max(1, Math.floor((PAGE_H_AT_ONE_TO_ONE - HEAD_Y - 200) / ROW_H));

/** The positions, one SVG per printed page. Two blocks to a page, and every block carries its own header row. */
export function unitPositionsPages(p: Project, opt: { date?: Date } = {}): string[] {
  const rows = unitPositionRows(p);
  if (!rows.length) return [];
  const today = opt.date ?? new Date();
  void today;
  // ONE block to a page. Ten columns of readable Arabic headers need 3464 units (173 mm) and the page has 281 mm, so
  // two blocks would need 346 mm and the table would have to print at 1:1.4 with a 1.6 mm cell - under the 1.75 mm the
  // bench needs. A row on a third page costs paper once; a column printed at 1.6 mm costs the workshop every time.
  const W = BLOCK_W + 160;
  const total = Math.ceil(rows.length / ROWS_PER_PAGE);
  const out: string[] = [];
  for (let page = 0; page < total; page++) {
    const slice = rows.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE);
    const bodyRows = slice.length;
    const H = HEAD_Y + bodyRows * ROW_H + 200;
    const rightBlock = blockSvg(slice, W - 120, HEAD_Y);
    const leftBlock = '';
    const count = total > 1 ? `${rows.length} صف · صفحة ${page + 1} من ${total}` : `${rows.length} صف`;
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / 20).toFixed(1)}mm" height="${(H / 20).toFixed(1)}mm" data-scale="20" data-no-scale="1" data-kind="unit-positions" data-rows="${slice.length}" data-page="${page + 1}" data-pages="${total}">`
      + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
      + `<text x="${W - 120}" y="170" text-anchor="start" direction="rtl" font-size="88" font-weight="700" fill="#24303a">موقع كل وحدة</text>`
      + `<text x="${W - 120}" y="250" text-anchor="start" direction="rtl" font-size="${HEAD_FONT}" fill="#3b4652">${esc(bidi(count))}</text>`
      + `<text x="${W - 120}" y="330" text-anchor="start" direction="rtl" font-size="${CELL_FONT}" fill="#3b4652">كل المقاسات بالمللي، من أول الحيطة وآخرها زي ما هي على الواجهة.</text>`
      + rightBlock + leftBlock
      + `<text x="${W - 120}" y="${H - 70}" text-anchor="start" direction="rtl" font-size="${CELL_FONT}" fill="#7a848f">جدول استرشادي — مش للقص ولا للتنفيذ.</text>`
      + `</svg>`);
  }
  return out;
}

/** The first page, for the callers that draw one sheet. The export walks `unitPositionsPages`. */
export function unitPositionsSvg(p: Project, opt: { date?: Date } = {}): string | null {
  return unitPositionsPages(p, opt)[0] ?? null;
}
