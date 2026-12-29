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

export function doorScheduleSvg(p: Project, opt: { date?: Date } = {}): string | null {
  const rows = doorRows(p);
  if (!rows.length) return null;
  const today = opt.date ?? new Date();
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const W = 2900, rowH = 110, head = 420;
  const H = head + rows.length * rowH + 200;
  // Wide enough apart that «شمال» and «بروفايل مدمج» do not read as one line: the last two columns were 240 apart
  // and the two words ran together.
  const cols = [W - 200, W - 640, W - 1010, W - 1310, W - 1560, W - 1760, W - 2010];
  const titles = ['الوحدة', 'الموضع', 'العرض', 'الارتفاع', 'الوش', 'المفصلة', 'المقبض'];
  const cells = rows.map((r, i) => {
    const y = head + (i + 1) * rowH;
    const vals = [r.unit, r.where, fmtMm(r.widthMm), fmtMm(r.heightMm), r.face, r.hinge, r.handle];
    return vals.map((v, c) => `<text x="${cols[c]}" y="${y}" text-anchor="start" direction="rtl" font-size="46" fill="#24303a">${esc(bidi(String(v)))}</text>`).join('');
  }).join('');
  const headRow = titles.map((t, c) => `<text x="${cols[c]}" y="${head}" text-anchor="start" direction="rtl" font-size="50" font-weight="700" fill="#24303a">${esc(t)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / 20).toFixed(1)}mm" height="${(H / 20).toFixed(1)}mm" data-scale="20" data-unit-per-mm="20" data-kind="door-schedule" data-rows="${rows.length}">`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + `<text x="${W - 220}" y="180" text-anchor="start" direction="rtl" font-size="88" font-weight="700" fill="#24303a">جدول الضلف</text>`
    + `<text x="${W - 220}" y="260" text-anchor="start" direction="rtl" font-size="50" fill="#3b4652">${esc(bidi(`${p.name} · ${stamp} · ${rows.length} ضلفة`))}</text>`
    + headRow + cells
    + `</svg>`;
}
