import { bidi, fmtMm } from '../core/format';
import { frontsOf } from '../core/fronts2';
import { plinthHeight } from '../core/baseDetails';
import type { Project, Unit } from '../core/types';

/**
 * One unit, detailed.
 *
 * A wall elevation shows where the cabinet stands; it does not tell the workshop how the unit itself is made. This
 * sheet is one unit: its FACE with every front, its SECTION through the depth, and the numbers a bench needs — height,
 * width, depth, plinth, the height of every front and where each one starts. It is drawn from the same model the
 * elevation and the cut list read, so the three cannot disagree.
 */
export interface UnitDetailOptions { date?: Date }

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The unit's own numbers, as the sheet states them. */
export interface UnitDetailNumbers {
  widthMm: number;
  heightMm: number;
  depthMm: number;
  plinthMm: number;
  fronts: Array<{ kind: string; widthMm: number; heightMm: number; fromBottomMm: number }>;
}

export function unitDetailNumbers(p: Project, u: Unit): UnitDetailNumbers {
  const width = u.shape === 'straight' || u.shape === 'free' ? u.width : u.shape === 'corner' ? Math.max(u.legA, u.legB) : 0;
  const depth = u.shape === 'straight' || u.shape === 'free' ? u.depth : u.shape === 'corner' ? Math.max(u.depthA, u.depthB) : 0;
  return {
    widthMm: Math.round(width),
    heightMm: Math.round(u.height),
    depthMm: Math.round(depth),
    plinthMm: Math.round(plinthHeight(u)),
    fronts: frontsOf(u).map((fr) => ({
      kind: fr.kind,
      widthMm: Math.round(fr.width),
      heightMm: Math.round(fr.height),
      fromBottomMm: Math.round(fr.y),
    })),
  };
}

export function unitDetailSvg(p: Project, unitId: string, opt: UnitDetailOptions = {}): string | null {
  const u = p.units.find((x) => x.id === unitId);
  if (!u) return null;
  const n = unitDetailNumbers(p, u);
  const today = opt.date ?? new Date();
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const W = 3000;
  const H = 2400;
  const faceX = 300, faceY = 500, faceH = 1400;
  const scale = Math.min(faceH / Math.max(1, n.heightMm), 1400 / Math.max(1, n.widthMm));
  const fw = n.widthMm * scale, fh = n.heightMm * scale;
  const secX = 1900;
  const secW = n.depthMm * scale;
  const out: string[] = [];
  // The face.
  out.push(`<rect x="${faceX}" y="${faceY}" width="${fw}" height="${fh}" fill="#f6f3ec" stroke="#24303a" stroke-width="8" data-kind="detail-face"/>`);
  for (const fr of n.fronts) {
    const fx = faceX + fr.widthMm * scale * 0 + 0;
    void fx;
    const y = faceY + fh - (fr.fromBottomMm + fr.heightMm) * scale;
    out.push(`<rect x="${faceX + 2}" y="${y}" width="${fr.widthMm * scale - 4}" height="${fr.heightMm * scale - 4}" fill="none" stroke="#5b6670" stroke-width="5" data-kind="detail-front"/>`);
    out.push(`<text x="${faceX + fr.widthMm * scale / 2}" y="${y + fr.heightMm * scale / 2}" text-anchor="middle" font-size="46" fill="#24303a">${esc(bidi(`${fmtMm(fr.widthMm)}×${fmtMm(fr.heightMm)}`))}</text>`);
  }
  out.push(`<text x="${faceX + fw / 2}" y="${faceY - 60}" text-anchor="middle" font-size="64" fill="#24303a">الوش</text>`);
  out.push(`<text x="${faceX + fw / 2}" y="${faceY + fh + 100}" text-anchor="middle" font-size="58" fill="#24303a">${esc(bidi(`${fmtMm(n.widthMm)} مم`))}</text>`);
  out.push(`<text x="${faceX - 60}" y="${faceY + fh / 2}" text-anchor="end" font-size="58" fill="#24303a">${esc(bidi(`${fmtMm(n.heightMm)} مم`))}</text>`);
  // The section: the same height, the depth, and the plinth under it.
  out.push(`<rect x="${secX}" y="${faceY}" width="${secW}" height="${fh}" fill="#efe9dd" stroke="#24303a" stroke-width="8" data-kind="detail-section"/>`);
  if (n.plinthMm > 0) {
    out.push(`<rect x="${secX + 20}" y="${faceY + fh - n.plinthMm * scale}" width="${secW - 20}" height="${n.plinthMm * scale}" fill="#d9d2c4" stroke="#5b6670" stroke-width="4" data-kind="detail-plinth"/>`);
    out.push(`<text x="${secX + secW + 30}" y="${faceY + fh - n.plinthMm * scale / 2}" font-size="46" fill="#24303a">${esc(bidi(`سوكلو ${fmtMm(n.plinthMm)}`))}</text>`);
  }
  out.push(`<text x="${secX + secW / 2}" y="${faceY - 60}" text-anchor="middle" font-size="64" fill="#24303a">القطاع</text>`);
  out.push(`<text x="${secX + secW / 2}" y="${faceY + fh + 100}" text-anchor="middle" font-size="58" fill="#24303a">${esc(bidi(`عمق ${fmtMm(n.depthMm)} مم`))}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" data-kind="unit-detail" data-id="${esc(u.id)}">`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + `<text x="${W - 120}" y="170" text-anchor="end" direction="rtl" font-size="90" font-weight="700" fill="#24303a">${esc(bidi(`تفصيل وحدة — ${u.name}`))}</text>`
    + `<text x="${W - 120}" y="250" text-anchor="end" direction="rtl" font-size="52" fill="#3b4652">${esc(bidi(`${p.name} · ${stamp}`))}</text>`
    + out.join('')
    + `</svg>`;
}
