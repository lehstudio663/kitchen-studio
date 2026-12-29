import { bidi, fmtMm } from '../core/format';
import { pointEnds, pointKindOf, pointsOf } from '../core/points';
import type { Project } from '../core/types';

/**
 * The points schedule: every water, gas and electric point in the kitchen, one row each.
 *
 * The plan places each point with its two distances from the wall's ends; this sheet lists them together, so the
 * electrician and the plumber can work from one page instead of measuring off a drawing at 1:50.
 */
export interface PointRow {
  kind: string;
  wall: number;
  fromStartMm: number;
  fromEndMm: number;
  heightMm: number;
}

export function pointRows(p: Project): PointRow[] {
  return pointsOf(p).map((pt) => {
    const ends = pointEnds(p, pt);
    return {
      kind: pointKindOf(pt.kind).ar ?? String(pt.kind),
      wall: pt.wall,
      fromStartMm: Math.round(ends.fromStart),
      fromEndMm: Math.round(ends.fromEnd),
      heightMm: Math.round(pt.height),
    };
  });
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function pointsScheduleSvg(p: Project, opt: { date?: Date } = {}): string | null {
  const rows = pointRows(p);
  if (!rows.length) return null;
  const today = opt.date ?? new Date();
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const W = 2400, rowH = 110, head = 420;
  const H = head + rows.length * rowH + 200;
  const cols = [W - 220, W - 560, W - 860, W - 1180, W - 1500, W - 1820];
  const titles = ['النقطة', 'الحيطة', 'من أول الحيطة', 'من آخر الحيطة', 'الارتفاع', ''];
  const body = rows.map((r, i) => {
    const y = head + (i + 1) * rowH;
    const vals = [r.kind, String(r.wall), fmtMm(r.fromStartMm), fmtMm(r.fromEndMm), fmtMm(r.heightMm), ''];
    return vals.map((v, c) => `<text x="${cols[c]}" y="${y}" text-anchor="start" direction="rtl" font-size="46" fill="#24303a">${esc(bidi(String(v)))}</text>`).join('');
  }).join('');
  const headRow = titles.map((t, c) => `<text x="${cols[c]}" y="${head}" text-anchor="start" direction="rtl" font-size="48" font-weight="700" fill="#24303a">${esc(t)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / 20).toFixed(1)}mm" height="${(H / 20).toFixed(1)}mm" data-scale="20" data-unit-per-mm="20" data-kind="points-schedule" data-rows="${rows.length}">`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + `<text x="${W - 220}" y="180" text-anchor="start" direction="rtl" font-size="88" font-weight="700" fill="#24303a">جدول النقاط</text>`
    + `<text x="${W - 220}" y="260" text-anchor="start" direction="rtl" font-size="50" fill="#3b4652">${esc(bidi(`${p.name} · ${stamp} · ${rows.length} نقطة`))}</text>`
    + headRow + body
    + `</svg>`;
}
