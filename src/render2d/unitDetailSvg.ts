import { bidi, fmtMm } from '../core/format';
import { frontsOf } from '../core/fronts2';
import { cornerFronts } from '../core/fronts';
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
  fronts: Array<{ kind: string; xMm: number; widthMm: number; heightMm: number; fromBottomMm: number }>;
}

/**
 * A corner's leaves, laid out across the flat face the detail draws.
 *
 * `cornerFronts()` gives every leaf the same `along` (the 3 mm gap), because on the corner itself they hang on two
 * different legs. Flattened onto one face that put both leaves of an L corner on the same x, so the sheet showed one
 * door: the second is placed after the first, gap included.
 */
function cornerLeavesAcross(u: Unit): Array<{ side: string; along: number; width: number; height: number }> {
  const leaves = cornerFronts(u);
  let at = 0;
  return leaves.map((leaf) => {
    const placed = { side: leaf.side, along: at === 0 ? leaf.along : at, width: leaf.width, height: leaf.height };
    at = placed.along + leaf.width + leaf.along;
    return placed;
  });
}

export function unitDetailNumbers(p: Project, u: Unit): UnitDetailNumbers {
  const width = u.shape === 'straight' || u.shape === 'free' ? u.width : u.shape === 'corner' ? Math.max(u.legA, u.legB) : 0;
  const depth = u.shape === 'straight' || u.shape === 'free' ? u.depth : u.shape === 'corner' ? Math.max(u.depthA, u.depthB) : 0;
  return {
    widthMm: Math.round(width),
    heightMm: Math.round(u.height),
    depthMm: Math.round(depth),
    plinthMm: Math.round(plinthHeight(u)),
    // A corner's leaves are ITS OWN: `frontsOf()` answers an empty list for a corner, and the detail used to fall
    // back to splitting the leg in two — so the sheet printed two 448×736 doors on a 135° corner whose one door is
    // 418×814, against every other page in the same PDF. `cornerFronts()` is the one place that knows a corner's
    // leaves, and the detail, the cut list, the door schedule and the 3D all read it.
    fronts: u.shape === 'corner'
      ? cornerLeavesAcross(u).map((leaf) => ({
          kind: leaf.side === 'face' ? 'ضلفة قطرية' : `ضلفة ${leaf.side}`,
          xMm: Math.round(leaf.along),
          widthMm: Math.round(leaf.width),
          heightMm: Math.round(leaf.height),
          fromBottomMm: 0,
        }))
      : frontsOf(u).map((fr) => ({
          kind: fr.kind,
          xMm: Math.round(fr.x),
          widthMm: Math.round(fr.width),
          heightMm: Math.round(fr.height),
          fromBottomMm: Math.round(fr.y),
        })),
  };
}

export function unitDetailSvg(p: Project, unitId: string, opt: UnitDetailOptions = {}): string | null {
  const u = p.units.find((x) => x.id === unitId);
  if (!u) return null;
  // A separator is a 20 mm board, not a cabinet: a page of its own drew a 3000-unit sheet around it seven times and
  // told a workshop nothing. The separators have one page together (`separatorsSvg`).
  if (u.panel) return null;
  const n = unitDetailNumbers(p, u);
  const today = opt.date ?? new Date();
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const W = 3000;
  const H = 2400;
  const sheetScale = 20;
  const faceX = 300, faceY = 500, faceH = 1400;
  const scale = Math.min(faceH / Math.max(1, n.heightMm), 1400 / Math.max(1, n.widthMm));
  const fw = n.widthMm * scale, fh = n.heightMm * scale;
  const secX = 1900;
  const secW = n.depthMm * scale;
  const out: string[] = [];
  // The face.
  out.push(`<rect x="${faceX}" y="${faceY}" width="${fw}" height="${fh}" fill="#f6f3ec" stroke="#24303a" stroke-width="8" data-kind="detail-face"/>`);
  // Every front takes its own place across the face, from the offset it has on the unit. The x used to be
  // multiplied by zero, so every leaf drew on one point; then the leaves were stacked one after the other, which put
  // a sink unit's two doors to the right of the face — inside the section and off the sheet. A front's place is the
  // one the app draws it at, so the detail reads it instead of inventing an order.
  for (const fr of n.fronts) {
    const y = faceY + fh - (fr.fromBottomMm + fr.heightMm) * scale;
    const x = faceX + fr.xMm * scale;
    const w = fr.widthMm * scale;
    out.push(`<rect x="${x + 2}" y="${y}" width="${w - 4}" height="${fr.heightMm * scale - 4}" fill="none" stroke="#5b6670" stroke-width="5" data-kind="detail-front"/>`);
    out.push(`<text x="${x + w / 2}" y="${y + fr.heightMm * scale / 2}" text-anchor="middle" font-size="46" fill="#24303a">${esc(bidi(`${fmtMm(fr.widthMm)}×${fmtMm(fr.heightMm)}`))}</text>`);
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
  // The page declares its own scale, like every other sheet: without it the PDF falls back to a default page whose
  // proportions cut the title and the date off the right-hand edge.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / sheetScale).toFixed(1)}mm" height="${(H / sheetScale).toFixed(1)}mm" data-scale="${sheetScale}" data-kind="unit-detail" data-id="${esc(u.id)}">`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + `<text x="${W - 120}" y="170" text-anchor="start" direction="rtl" font-size="90" font-weight="700" fill="#24303a">${esc(bidi(`تفصيل وحدة — ${u.name}`))}</text>`
    + `<text x="${W - 120}" y="250" text-anchor="start" direction="rtl" font-size="52" fill="#3b4652">${esc(bidi(`${p.name} · ${stamp}`))}</text>`
    + `<text x="${W - 120}" y="${H - 90}" text-anchor="start" direction="rtl" font-size="52" fill="#3b4652">${esc(bidi(`مقياس التفصيل: 1:${sheetScale}`))}</text>`
    + out.join('')
    + `</svg>`;
}
