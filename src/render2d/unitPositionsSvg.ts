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
  unitId: string;
  name: string;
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
  const rows: UnitPositionRow[] = [];
  for (const u of p.units) {
    if (u.shape === 'straight') {
      const f = frames[u.wall];
      const L = f ? f.length : 0;
      rows.push({
        unitId: u.id,
        name: u.name || 'وحدة',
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
        name: `${u.name || 'كورنر'} · رجل A`,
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
        name: `${u.name || 'كورنر'} · رجل B`,
        wall: prev,
        layer: LAYER_AR[layerOf(u)],
        fromStartMm: fb ? Math.round(Math.max(0, fb.length - u.legB)) : null,
        fromEndMm: Math.round(u.legB),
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
      name: u.name || 'وحدة حرة',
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

export function unitPositionsSvg(p: Project, opt: { date?: Date } = {}): string | null {
  const rows = unitPositionRows(p);
  if (!rows.length) return null;
  const today = opt.date ?? new Date();
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const W = 3000;
  const rowH = 110;
  const head = 420;
  const H = head + rows.length * rowH + 160;
  const cols = [W - 160, W - 760, W - 1060, W - 1360, W - 1700, W - 2030, W - 2330, W - 2620];
  const titles = ['الوحدة', 'الحيطة', 'الطبقة', 'من أول الحيطة', 'من آخر الحيطة', 'العرض', 'الارتفاع', 'من الأرض'];
  const body = rows
    .map((r, i) => {
      const y = head + (i + 1) * rowH;
      const vals = [
        r.name,
        r.wall === null ? '—' : String(r.wall),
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
            `<text x="${cols[c]}" y="${y}" text-anchor="start" direction="rtl" font-size="46" fill="#24303a"${c === 0 ? ' data-kind="position-name"' : ''}>${esc(bidi(String(v)))}</text>`,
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
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / 20).toFixed(1)}mm" height="${(H / 20).toFixed(1)}mm" data-scale="20" data-kind="unit-positions" data-rows="${rows.length}">`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + `<text x="${W - 160}" y="170" text-anchor="start" direction="rtl" font-size="88" font-weight="700" fill="#24303a">موقع كل وحدة</text>`
    + `<text x="${W - 160}" y="250" text-anchor="start" direction="rtl" font-size="50" fill="#3b4652">${esc(bidi(`${p.name} · ${stamp} · ${rows.length} صف`))}</text>`
    + `<text x="${W - 160}" y="330" text-anchor="start" direction="rtl" font-size="44" fill="#3b4652">كل المقاسات بالمللي، مقاسة من أول الحيطة وآخرها زي ما هي مرسومة على الواجهة.</text>`
    + headRow
    + body
    + `<text x="${W - 160}" y="${H - 60}" text-anchor="start" direction="rtl" font-size="40" fill="#7a848f">جدول استرشادي — مش للقص ولا للتنفيذ.</text>`
    + `</svg>`;
}
