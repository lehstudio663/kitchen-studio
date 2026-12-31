import { bidi, fmtMm } from '../core/format';
import { frontsOf } from '../core/fronts2';
import { cornerFronts } from '../core/fronts';
import { applianceKindOf } from '../core/applianceNames';
import { isSinkUnit } from '../core/baseDetails';
import type { Project } from '../core/types';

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

export function doorRows(p: Project): DoorRow[] {
  const out: DoorRow[] = [];
  for (const u of p.units) {
    if (u.panel) continue;
    // An appliance is a space, not a cabinet: the cut list already refuses it, and the schedule asking for two doors
    // on a cooker and two on a fridge is a workshop building doors that do not exist.
    if (!isSinkUnit(u) && applianceKindOf(u)) continue;
    if (u.shape === 'corner') {
      // A corner's leaves are its own kind: a side and a face, not a front list.
      for (const leaf of cornerFronts(u)) {
        out.push({
          unit: u.name, where: `ضلفة ${leaf.side}`,
          widthMm: Math.round(leaf.width), heightMm: Math.round(leaf.height),
          face: (leaf.face ?? 'panel') === 'glass' ? 'زجاج' : 'بانل',
          hinge: u.doorSide === 'B' ? 'ناحية B' : 'ناحية A',
          handle: handleName(u.handleStyle),
        });
      }
      continue;
    }
    frontsOf(u).forEach((fr, i) => {
      if (fr.kind === 'panel') return;
      out.push({
        unit: u.name,
        where: `${fr.kind === 'drawer' ? 'درج' : 'ضلفة'} ${i + 1}`,
        widthMm: Math.round(fr.width),
        heightMm: Math.round(fr.height),
        face: (fr.face ?? 'panel') === 'glass' ? 'زجاج' : 'بانل',
        hinge: fr.hinge === 'top' ? 'فوق' : fr.hinge === 'right' ? 'يمين' : fr.hinge === 'left' ? 'شمال' : '—',
        handle: handleName(u.handleStyle),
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
const W = 2900, ROW_H = 110, HEAD = 420, TAIL = 200;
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
  const cols = [W - 200, W - 640, W - 1010, W - 1310, W - 1560, W - 1760, W - 2010];
  const titles = ['الوحدة', 'الموضع', 'العرض', 'الارتفاع', 'الوش', 'المفصلة', 'المقبض'];
  const total = Math.ceil(rows.length / ROWS_PER_PAGE);
  const out: string[] = [];
  for (let page = 0; page < total; page++) {
    const slice = rows.slice(page * ROWS_PER_PAGE, (page + 1) * ROWS_PER_PAGE);
    const H = HEAD + slice.length * ROW_H + TAIL;
    const cells = slice.map((r, i) => {
      const y = HEAD + (i + 1) * ROW_H;
      const vals = [r.unit, r.where, fmtMm(r.widthMm), fmtMm(r.heightMm), r.face, r.hinge, r.handle];
      return vals.map((v, c) => `<text x="${cols[c]}" y="${y}" text-anchor="start" direction="rtl" font-size="46" fill="#24303a">${esc(bidi(String(v)))}</text>`).join('');
    }).join('');
    const headRow = titles.map((t, c) => `<text x="${cols[c]}" y="${HEAD}" text-anchor="start" direction="rtl" font-size="50" font-weight="700" fill="#24303a">${esc(t)}</text>`).join('');
    const count = total > 1 ? `${rows.length} ضلفة · صفحة ${page + 1} من ${total}` : `${rows.length} ضلفة`;
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / 20).toFixed(1)}mm" height="${(H / 20).toFixed(1)}mm" data-scale="20" data-no-scale="1" data-kind="door-schedule" data-rows="${slice.length}" data-page="${page + 1}" data-pages="${total}">`
      + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
      + `<text x="${W - 220}" y="180" text-anchor="start" direction="rtl" font-size="88" font-weight="700" fill="#24303a">جدول الضلف</text>`
      + `<text x="${W - 220}" y="260" text-anchor="start" direction="rtl" font-size="50" fill="#3b4652">${esc(bidi(count))}</text>`
      + headRow + cells
      + `</svg>`);
  }
  return out;
}

/** The first page of the schedule, for the callers that draw one sheet. The export walks `doorSchedulePages`. */
export function doorScheduleSvg(p: Project, opt: { date?: Date } = {}): string | null {
  return doorSchedulePages(p, opt)[0] ?? null;
}
