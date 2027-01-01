import { bidi, fmtMm } from '../core/format';
import { frontsOf } from '../core/fronts2';
import { cornerFronts } from '../core/fronts';
import { applianceKindOf } from '../core/applianceNames';
import { isSinkUnit } from '../core/baseDetails';
import type { Project } from '../core/types';
import { unitRefs } from '../core/unitRef';
import { roundHalfMm, roundRowToHalf } from '../core/format';
import { FRONT_GAP } from '../core/frontMath';

/**
 * The door schedule.
 *
 * Every leaf and every drawer front in the kitchen, one row each: which unit, which position on it, the size, the face
 * (panel or glass), which side it is hinged on, and what handle it carries. The cut list says how many bars to cut; this
 * says which leaf each one belongs to, which is the sheet a workshop reads while it hangs the doors.
 */
export interface DoorRow {
  unit: string;
  where: string;
  widthMm: number;
  heightMm: number;
  face: string;
  hinge: string;
  handle: string;
}

const handleName = (style: string | undefined): string =>
  style === 'integrated' ? 'بروفايل مدمج' : style === 'bar' ? 'بار' : 'من غير مقبض';
/**
 * A value the model does not hold is not a value the paper may print.
 *
 * The hinge column printed «شمال» and «يمين» for every leaf: `frontsOf` fills an unchosen side with a left/right
 * alternation, so the schedule printed the drawing's fallback as the designer's decision. The workshop builds to this
 * table, and a door hung the wrong way is a door re-made. Until the model holds the field, the cell says so.
 */
const NOT_RECORDED = 'غير محددة';
const notRecordedHandle = 'غير محدد';

export function doorRows(p: Project): DoorRow[] {
  const out: DoorRow[] = [];
  // «W1-09 · قاعدة»: six rows of the schedule said only «قاعدة», and a fitter holding a leaf had no way to know which
  // cabinet it belonged to. The ref is the code the plan, the positions table and the unit's own page carry.
  const refs = unitRefs(p);
  const named = (u: { id: string; name: string }): string => (refs.has(u.id) ? `${refs.get(u.id)} · ${u.name}` : u.name);
  for (const u of p.units) {
    if (u.panel) continue;
    // An appliance is a space, not a cabinet: the cut list already refuses it, and the schedule asking for two doors
    // on a cooker and two on a fridge is a workshop building doors that do not exist.
    if (!isSinkUnit(u) && applianceKindOf(u)) continue;
    if (u.shape === 'corner') {
      // A corner's leaves are its own kind: a side and a face, not a front list. Their widths come off a square root
      // (the 135 degree corner), so they are rounded to the half millimetre like every other leaf a workshop cuts.
      const leaves = cornerFronts(u);
      const widths = roundRowToHalf(leaves.map((l) => l.width));
      for (const [li, leaf] of leaves.entries()) {
        out.push({
          unit: named(u), where: `ضلفة ${leaf.side}`,
          widthMm: widths[li]!, heightMm: roundHalfMm(leaf.height),
          face: (leaf.face ?? 'panel') === 'glass' ? 'زجاج' : 'بانل',
          // `doorSide` answers «which leg of the corner is this», not «which edge is the hinge on». Reading it here
          // printed «ناحية A» as if it were a hinge side — a field taking its value from another question, the same
          // family as `?? DEFAULT`. The hinge column says what the model knows about the hinge, and nothing else.
          hinge: NOT_RECORDED,
          handle: u.handleStyle === undefined ? notRecordedHandle : handleName(u.handleStyle),
        });
      }
      continue;
    }
    // The row's widths are rounded together: each leaf to the half millimetre, the last one carrying the difference so
    // the row still adds up to the cabinet. Rounding each on its own left a row of two 361.25 leaves printed 361.5 and
    // 361.5 - half a millimetre more cabinet than the workshop is building.
    const fronts = frontsOf(u).filter((fr) => fr.kind !== 'panel');
    const leafWidths = roundRowToHalf(fronts.map((fr) => fr.width));
    fronts.forEach((fr, i) => {
      out.push({
        unit: named(u),
        where: `${fr.kind === 'drawer' ? 'درج' : 'ضلفة'} ${i + 1}`,
        widthMm: leafWidths[i]!,
        heightMm: roundHalfMm(fr.height),
        face: (fr.face ?? 'panel') === 'glass' ? 'زجاج' : 'بانل',
        // A side nobody chose is not a side: `hingeAssumed` says the left/right above is the drawing's own alternation.
        hinge: fr.hingeAssumed ? NOT_RECORDED : fr.hinge === 'top' ? 'فوق' : fr.hinge === 'right' ? 'يمين' : fr.hinge === 'left' ? 'شمال' : '—',
        handle: u.handleStyle === undefined ? notRecordedHandle : handleName(u.handleStyle),
      });
    });
  }
  return out;
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * A page of a table holds what fits at 1:1 and no more.
 *
 * The tables are printed at the size they are drawn: 20 units to the millimetre, so the text keeps the size the design
 * gave it (2.3 mm here). They used to be fitted to the page like a drawing, and the door schedule came out at 1:66 with
 * 0.70 mm text - a table nobody reads at a bench. The height below is the page's ink box at that size: A4 landscape,
 * 8 mm margins, a 15 mm heading band and a 17 mm footer band leave 162 mm, and `fitPage` holds the fit 2% inside its
 * box, so 162 mm x 0.98 = 158.8 mm = 3175 units is what still prints at 1:1. `test/table-pages.test.ts` recomputes that
 * from the produced page and fails if a page ever needs shrinking.
 */
const PAGE_H_AT_ONE_TO_ONE = 3175;
// 3600 units is 180 mm: the widest this table needs at the cell size, and still inside a landscape page at 1:1.
const W = 3600, ROW_H = 110, HEAD = 420, TAIL = 200;
/**
 * The cell text, in the sheet's own units (20 to the millimetre).
 *
 * 52 units is 2.60 mm of em, and the printed ink of this face is 0.70 of the em — the ratio the 600 dpi gate measured
 * (2.30 mm of em printed 1.61 mm of ink). 2.60 x 0.70 = 1.82 mm of ink, over the 1.75 mm the bench needs. It used to be
 * 46 units: 2.30 mm of em and 1.61 mm of ink, which is a table a joiner cannot read.
 */
const CELL_FONT = 56;
/** The headings, a step larger: they are read once per page and they carry the column's meaning. */
const HEAD_FONT = 60;
const ROWS_PER_PAGE = Math.max(1, Math.floor((PAGE_H_AT_ONE_TO_ONE - HEAD - TAIL) / ROW_H));

/** The schedule, one SVG per printed page. Each page repeats the column headings: a page of numbers with no headings
 *  above them is a page the workshop cannot read, and «٢/٣» in the title is how he knows there is more. */
export function doorSchedulePages(p: Project, opt: { date?: Date } = {}): string[] {
  const rows = doorRows(p);
  if (!rows.length) return [];
  const today = opt.date ?? new Date();
  void today;
  // Wide enough apart that «شمال» and «بروفايل مدمج» do not read as one line: the last two columns were 240 apart
  // and the two words ran together.
  // The unit column carries a ref AND a name («W1-12 · ركنة L بضلفتين»), and at 560 it ran into the column beside it:
  // the paper printed «علويA», two cells glued into one word. 700 for the unit, and the rest shifted left to match.
  const cols = [W - 200, W - 900, W - 1300, W - 1580, W - 1820, W - 2100, W - 2450];
  const titles = ['الوحدة', 'الموضع', 'العرض', 'الارتفاع', 'الوش', 'المفصلة', 'المقبض'];
  const total = Math.ceil(rows.length / ROWS_PER_PAGE);
  const out: string[] = [];
  for (let page = 0; page < total; page++) {
    const slice = rows.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE);
    const H = HEAD + slice.length * ROW_H + TAIL;
    const cells = slice.map((r, i) => {
      const y = HEAD + (i + 1) * ROW_H;
      const vals = [r.unit, r.where, fmtMm(r.widthMm), fmtMm(r.heightMm), r.face, r.hinge, r.handle];
      return vals.map((v, c) => `<text x="${cols[c]}" y="${y}" text-anchor="start" direction="rtl" font-size="${CELL_FONT}" fill="#24303a">${esc(bidi(String(v)))}</text>`).join('');
    }).join('');
    const headRow = titles.map((t, c) => `<text x="${cols[c]}" y="${HEAD}" text-anchor="start" direction="rtl" font-size="${HEAD_FONT}" font-weight="700" fill="#24303a">${esc(t)}</text>`).join('');
    // The heading counted ROWS and called them leaves: «٢٣ ضلفة» over a table with 20 leaves and 3 drawers. A drawer is
    // not a leaf, and a heading that says it is is a heading the workshop budgets from.
    const leavesOnPage = slice.filter((r) => !r.where.startsWith('درج')).length;
    const drawersOnPage = slice.length - leavesOnPage;
    const counted = `${leavesOnPage} ضلفة${drawersOnPage ? ` · ${drawersOnPage} أدراج` : ''}`;
    const count = total > 1 ? `${counted} · صفحة ${page + 1} من ${total}` : counted;
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / 20).toFixed(1)}mm" height="${(H / 20).toFixed(1)}mm" data-scale="20" data-no-scale="1" data-kind="door-schedule" data-rows="${slice.length}" data-page="${page + 1}" data-pages="${total}">`
      + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
      + `<text x="${W - 220}" y="180" text-anchor="start" direction="rtl" font-size="88" font-weight="700" fill="#24303a">جدول الضلف</text>`
      + `<text x="${W - 220}" y="260" text-anchor="start" direction="rtl" font-size="${HEAD_FONT}" fill="#3b4652">${esc(bidi(count))}</text>`
      // A column that says «غير محددة» has to say why, on the page, or it reads as a table with holes in it. The note
      // lives in the heading band, under the count: the first version put it under the table, where it printed on top
      // of the last row — a note about accuracy, overlapping a row, on the same sheet.
      + (rows.some((r) => r.hinge === NOT_RECORDED || r.handle === notRecordedHandle)
        ? `<text x="${W - 220}" y="340" text-anchor="start" direction="rtl" font-size="56" fill="#B4552A" data-kind="door-not-recorded-note">${esc(bidi('ناحية المفصلة والمقبض غير مسجلة في الموديل — تُحدد قبل التصنيع'))}</text>`
        : '')
      + headRow + cells
      // The reveal is not on the sheet anywhere: a workshop searched all 63 pages for «2.5» and found only the 20 mm
      // spacer, so the only number that explains why a row of leaves does not add up to its cabinet was missing from
      // the page. One line under the table, not a column: 69 rows of «٢٫٥» is noise, one line is the rule.
      + `<text x="${W - 220}" y="${HEAD + slice.length * ROW_H + 130}" text-anchor="start" direction="rtl" font-size="56" fill="#3b4652" data-kind="door-gap-note">${esc(bidi(`الفاصل الأمامي ${fmtMm(FRONT_GAP)} مم بين كل ضلفتين — الضلفة الأخيرة بالطرح`))}</text>`
      + `</svg>`);
  }
  return out;
}

/** The first page of the schedule, for the callers that draw one sheet. The export walks `doorSchedulePages`. */
export function doorScheduleSvg(p: Project, opt: { date?: Date } = {}): string | null {
  return doorSchedulePages(p, opt)[0] ?? null;
}
