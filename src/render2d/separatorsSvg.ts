import { bidi, fmtMm } from '../core/format';
import { wallFrames } from '../core/room';
import type { Project } from '../core/types';

/**
 * The separators page: every 20 mm panel in one place.
 *
 * Each separator used to get a full detail page of its own — a sheet 3000 units wide with a 20 mm board on it, seven
 * times over, and not one of them told a workshop anything the list does not. One page lists them all: which wall,
 * where on it, the thickness, the height and the depth.
 */
export interface SeparatorRow {
  name: string;
  wall: number | null;
  fromStartMm: number | null;
  fromEndMm: number | null;
  thicknessMm: number;
  heightMm: number;
  depthMm: number;
}

export function separatorRows(p: Project): SeparatorRow[] {
  const frames = wallFrames(p.room);
  return p.units
    // A separator is always a straight board: it stands beside an appliance, not in a corner.
    .filter((u) => u.panel === true && u.shape === 'straight')
    .map((u) => {
      const straight = u.shape === 'straight';
      const f = straight ? frames[u.wall] : undefined;
      return {
        name: u.name || 'فاصل',
        wall: straight ? u.wall : null,
        fromStartMm: straight ? Math.round(u.along) : null,
        fromEndMm: straight && f ? Math.round(Math.max(0, f.length - (u.along + u.width))) : null,
        thicknessMm: Math.round(u.shape === 'straight' ? u.width : 0),
        heightMm: Math.round(u.height),
        depthMm: Math.round(u.shape === 'straight' ? u.depth : 0),
      };
    })
    .sort((a, b) => {
      const wa = a.wall ?? 99;
      const wb = b.wall ?? 99;
      if (wa !== wb) return wa - wb;
      return (a.fromStartMm ?? 0) - (b.fromStartMm ?? 0);
    });
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dash = (v: number | null): string => (v === null ? '—' : fmtMm(v));

export function separatorsSvg(p: Project, opt: { date?: Date } = {}): string | null {
  const rows = separatorRows(p);
  if (!rows.length) return null;
  const today = opt.date ?? new Date();
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const W = 2600;
  const rowH = 110;
  const head = 420;
  const H = head + rows.length * rowH + 160;
  const cols = [W - 160, W - 700, W - 980, W - 1260, W - 1580, W - 1860, W - 2140];
  const titles = ['الفاصل', 'الحيطة', 'من أول الحيطة', 'من آخر الحيطة', 'السمك', 'الارتفاع', 'العمق'];
  const body = rows
    .map((r, i) => {
      const y = head + (i + 1) * rowH;
      const vals = [
        r.name,
        r.wall === null ? '—' : String(r.wall),
        dash(r.fromStartMm),
        dash(r.fromEndMm),
        fmtMm(r.thicknessMm),
        fmtMm(r.heightMm),
        fmtMm(r.depthMm),
      ];
      return vals
        .map(
          (v, c) =>
            `<text x="${cols[c]}" y="${y}" text-anchor="start" direction="rtl" font-size="46" fill="#24303a"${c === 0 ? ' data-kind="separator-name"' : ''}>${esc(bidi(String(v)))}</text>`,
        )
        .join('');
    })
    .join('');
  const headRow = titles
    .map(
      (t, c) =>
        `<text x="${cols[c]}" y="${head}" text-anchor="start" direction="rtl" font-size="48" font-weight="700" fill="#24303a">${esc(t)}</text>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / 20).toFixed(1)}mm" height="${(H / 20).toFixed(1)}mm" data-scale="20" data-unit-per-mm="20" data-kind="separators" data-rows="${rows.length}">`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + `<text x="${W - 160}" y="170" text-anchor="start" direction="rtl" font-size="88" font-weight="700" fill="#24303a">الفواصل</text>`
    + `<text x="${W - 160}" y="250" text-anchor="start" direction="rtl" font-size="50" fill="#3b4652">${esc(bidi(`${p.name} · ${stamp} · ${rows.length} فاصل`))}</text>`
    + `<text x="${W - 160}" y="330" text-anchor="start" direction="rtl" font-size="44" fill="#3b4652">الفاصل لوح ٢٠ مم واقف جنب الجهاز، مش خزانة: مالوش أبواب ولا أدراج.</text>`
    + headRow
    + body
    + `<text x="${W - 160}" y="${H - 60}" text-anchor="start" direction="rtl" font-size="40" fill="#7a848f">جدول استرشادي — مش للقص ولا للتنفيذ.</text>`
    + `</svg>`;
}
