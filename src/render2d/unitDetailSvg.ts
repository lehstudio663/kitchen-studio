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
/** The carcass board the app builds everywhere: sides, top, bottom, shelves and back. */
export const PANEL_T = 18;
/**
 * Where a cup hinge sits from each end of a leaf. It is the workshop's own 100 mm, not a measured value: the model
 * records which side a leaf is hinged on, never the height of the cup, so the sheet states the standard it is drawn at.
 */
export const HINGE_END_MM = 100;

export interface UnitDetailNumbers {
  widthMm: number;
  heightMm: number;
  depthMm: number;
  plinthMm: number;
  panelMm: number;
  backMm: number;
  /** Height of every shelf above the unit's floor, bottom to top. */
  shelfHeightsMm: number[];
  /** The hinges on the first leaf, measured from its bottom and its top edge. */
  hinges: Array<{ fromBottomMm: number; fromTopMm: number }>;
  fronts: Array<{ kind: string; xMm: number; widthMm: number; heightMm: number; fromBottomMm: number; face?: 'glass' | 'panel' }>;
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
  // The face a corner's leaves hang on is NOT its leg. A chamfered corner's door is the diagonal, and the page drew the
  // leg: «ركنة (600×800)» with one 305x794 leaf on a 600 face, so the sheet showed a door on half a face and read as two
  // unequal leaves. The width is the span the leaves actually take, gaps included - the diagonal for the 135 corner
  // (3 + 305.127 + 3 = 311.127 = hypot(220, 220)), the two legs flattened for the folding pair.
  const cornerFace = (cu: Extract<Unit, { shape: 'corner' }>): number => {
    const leaves = cornerLeavesAcross(cu);
    if (!leaves.length) return Math.max(cu.legA, cu.legB);
    return Math.max(...leaves.map((l) => l.along * 2 + l.width));
  };
  const width = u.shape === 'straight' || u.shape === 'free' ? u.width : u.shape === 'corner' ? cornerFace(u) : 0;
  const depth = u.shape === 'straight' || u.shape === 'free' ? u.depth : u.shape === 'corner' ? Math.max(u.depthA, u.depthB) : 0;
  // The shelves, spaced evenly in the clear opening between the bottom panel and the top one. The count is the unit's
  // own; where they land is arithmetic, not a guess, and every height is printed on the section so a bench can set
  // them out without dividing anything.
  const plinth = Math.round(plinthHeight(u));
  const panelT = Math.round(u.panelThickness ?? PANEL_T);
  const clearBottom = plinth + panelT;
  const clearTop = u.height - panelT;
  // A glazed cabinet is a display: it starts with one shelf, not with none. Zero shelves in a display row is a glass
  // box, and the sheet drew exactly that.
  const glazed = frontsOf(u).some((fr) => fr.face === 'glass');
  const shelfCount = Math.max(Math.round(u.shelves ?? 0), glazed ? 1 : 0);
  const shelfHeightsMm: number[] = [];
  for (let i = 1; i <= shelfCount; i += 1) {
    shelfHeightsMm.push(Math.round(clearBottom + ((clearTop - clearBottom) * i) / (shelfCount + 1)));
  }
  // The hinges belong to the first leaf that hangs: a drawer front has none. A corner's leaves come from
  // `cornerFronts()` and sit at the bottom of the opening.
  const firstLeaf: { y: number; height: number } | null =
    u.shape === 'corner'
      ? (() => {
          const leaf = cornerFronts(u).find((l) => l.side !== 'face') ?? cornerFronts(u)[0];
          return leaf ? { y: 0, height: leaf.height } : null;
        })()
      : (frontsOf(u).find((fr) => fr.kind === 'leaf') ?? null);
  const hinges = firstLeaf
    ? [{ fromBottomMm: firstLeaf.y + HINGE_END_MM, fromTopMm: firstLeaf.y + firstLeaf.height - HINGE_END_MM }]
    : [];
  return {
    widthMm: Math.round(width),
    heightMm: Math.round(u.height),
    depthMm: Math.round(depth),
    plinthMm: plinth,
    panelMm: panelT,
    backMm: panelT,
    shelfHeightsMm,
    hinges,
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
          face: fr.face,
        })),
  };
}

/**
 * The page's one title: the unit and its size.
 *
 * The sheet carried two — the page frame printed «تفصيل ركنة ١٣٥°» and the drawing printed «تفصيل وحدة — ركنة ١٣٥°
 * (900×820)» under it, the same information twice and one of them without the size. The frame prints this one and the
 * drawing carries none, so the page has one title and it is the one with the number the bench looks for.
 */
export function detailPageTitle(p: Project, unitId: string): string | null {
  const u = p.units.find((x) => x.id === unitId);
  if (!u) return null;
  const n = unitDetailNumbers(p, u);
  return `تفصيل وحدة — ${u.name} (${fmtMm(n.widthMm)}×${fmtMm(n.heightMm)})`;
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
  const secX = 1900;
  // The page has to hold both the face and the section, and the section is as wide as the unit is DEEP: a 300 x 400
  // unit scaled off its height alone ran the section to x = 3300 on a 3000 page and five of its elements were off the
  // sheet. The scale is the smallest of the three fits, so nothing can leave the page whatever the proportions are.
  const rightMargin = 300;
  const scale = Math.min(
    faceH / Math.max(1, n.heightMm),
    1400 / Math.max(1, n.widthMm),
    Math.max(120, W - secX - rightMargin) / Math.max(1, n.depthMm),
  );
  const fw = n.widthMm * scale, fh = n.heightMm * scale;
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
    const hh = fr.heightMm * scale - 4;
    out.push(`<rect x="${x + 2}" y="${y}" width="${w - 4}" height="${hh}" fill="none" stroke="#5b6670" stroke-width="5" data-kind="detail-front"/>`);
    if (fr.face === 'glass') {
      // A glazed leaf is drawn as glass: a frame round the pane, the pane itself in its own tint, and the diagonal a
      // draughtsman uses for glass. Drawn as a plain leaf, the workshop took a panel door to the bench for a display
      // cabinet — the sheet said «علوي زجاج» in its title and showed a painted door.
      const frameMm = Math.min(60, Math.max(30, fr.widthMm * 0.08)) * scale;
      const gx = x + 2 + frameMm, gy = y + frameMm, gw = w - 4 - frameMm * 2, gh = hh - frameMm * 2;
      out.push(`<rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" fill="#cfe2ea" stroke="#3b7d96" stroke-width="4" data-kind="detail-glass"/>`);
      out.push(`<line x1="${gx}" y1="${gy + gh}" x2="${gx + Math.min(gw, gh)}" y2="${gy + gh - Math.min(gw, gh)}" stroke="#3b7d96" stroke-width="4" data-kind="detail-glass-hatch"/>`);
      out.push(`<text x="${x + w / 2}" y="${y + hh / 2}" text-anchor="middle" font-size="46" fill="#1d4658">${esc(bidi(`${fmtMm(fr.widthMm)}×${fmtMm(fr.heightMm)} زجاج`))}</text>`);
    } else {
      out.push(`<text x="${x + w / 2}" y="${y + fr.heightMm * scale / 2}" text-anchor="middle" font-size="46" fill="#24303a">${esc(bidi(`${fmtMm(fr.widthMm)}×${fmtMm(fr.heightMm)}`))}</text>`);
    }
  }
  out.push(`<text x="${faceX + fw / 2}" y="${faceY - 60}" text-anchor="middle" font-size="64" fill="#24303a">الوش</text>`);
  out.push(`<text x="${faceX + fw / 2}" y="${faceY + fh + 100}" text-anchor="middle" font-size="58" fill="#24303a">${esc(bidi(`${fmtMm(n.widthMm)} مم`))}</text>`);
  out.push(`<text x="${faceX - 60}" y="${faceY + fh / 2}" text-anchor="end" font-size="58" fill="#24303a">${esc(bidi(`${fmtMm(n.heightMm)} مم`))}</text>`);
  // The section: the same height, the depth, and the plinth under it.
  out.push(`<rect x="${secX}" y="${faceY}" width="${secW}" height="${fh}" fill="#efe9dd" stroke="#24303a" stroke-width="8" data-kind="detail-section"/>`);
  if (n.plinthMm > 0) {
    out.push(`<rect x="${secX + 20}" y="${faceY + fh - n.plinthMm * scale}" width="${secW - 20}" height="${n.plinthMm * scale}" fill="#d9d2c4" stroke="#5b6670" stroke-width="4" data-kind="detail-plinth"/>`);
    // The label sits inside the plinth band: written to the right of the section it ran off the page and read «لو».
    out.push(`<text x="${secX + 24}" y="${faceY + fh - n.plinthMm * scale / 2 + 14}" font-size="40" fill="#24303a">${esc(bidi(`سوكلو ${fmtMm(n.plinthMm)}`))}</text>`);
  }
  // The carcass in section: the back board on the wall side, the top and bottom boards, and every shelf at the height
  // it will be fitted at. Without these the section was an empty rectangle and the sheet stopped short of the bench.
  const t = n.panelMm * scale;
  const tb = n.backMm * scale;
  const secLeft = secX;
  const secRight = secX + secW;
  // The back: on the right of the section, which is the wall side (the plinth is recessed from the left, the face).
  out.push(`<rect x="${secRight - tb}" y="${faceY}" width="${tb}" height="${fh}" fill="#cfc7b6" stroke="#5b6670" stroke-width="3" data-kind="detail-back"/>`);
  out.push(`<rect x="${secLeft}" y="${faceY}" width="${secW}" height="${t}" fill="#dcd5c6" stroke="#5b6670" stroke-width="3" data-kind="detail-top-panel"/>`);
  const bottomY = faceY + fh - n.plinthMm * scale - t;
  out.push(`<rect x="${secLeft}" y="${bottomY}" width="${secW}" height="${t}" fill="#dcd5c6" stroke="#5b6670" stroke-width="3" data-kind="detail-bottom-panel"/>`);
  n.shelfHeightsMm.forEach((h, i) => {
    const y = faceY + fh - h * scale;
    out.push(`<rect x="${secLeft}" y="${y}" width="${secW - tb}" height="${t}" fill="#e6dfd0" stroke="#5b6670" stroke-width="3" data-kind="detail-shelf" data-index="${i + 1}"/>`);
    out.push(`<text x="${secLeft - 24}" y="${y + t / 2 + 16}" text-anchor="end" font-size="42" fill="#24303a">${esc(bidi(`رف ${i + 1} على ${fmtMm(h)} مم`))}</text>`);
  });
  // The glass in section: 4 mm at the face, over the height the glazed leaf covers. Without it the section was a
  // carcass with no front at all, and the one thing the page exists to tell a workshop — this cabinet has glass in
  // the door — was missing from the drawing.
  const glassLeaf = n.fronts.find((fr) => fr.face === 'glass');
  if (glassLeaf) {
    const g0 = faceY + fh - (glassLeaf.fromBottomMm + glassLeaf.heightMm) * scale;
    const gh2 = glassLeaf.heightMm * scale;
    const gt = Math.max(3, 4 * scale);
    out.push(`<rect x="${secLeft}" y="${g0}" width="${gt}" height="${gh2}" fill="#9fc3d4" stroke="#3b7d96" stroke-width="3" data-kind="detail-section-glass"/>`);
    out.push(`<text x="${secLeft + gt + 16}" y="${g0 + gh2 / 2}" font-size="40" fill="#1d4658">${esc(bidi('زجاج ٤ مم'))}</text>`);
  }
  // The hinges, at the cup position on the leaf, drawn on the face edge of the section.
  for (const hg of n.hinges) {
    for (const mm of [hg.fromBottomMm, hg.fromTopMm]) {
      const cy = faceY + fh - mm * scale;
      out.push(`<circle cx="${secLeft}" cy="${cy}" r="${Math.max(7, t * 0.55).toFixed(1)}" fill="none" stroke="#B4552A" stroke-width="5" data-kind="detail-hinge"/>`);
    }
  }
  if (n.hinges.length) {
    const hg = n.hinges[0]!;
    // Inside the section, above the lower hinge: at the page's left edge it sat on top of the shelf column. The number
    // is the hinge's own height on the leaf, not the standard it was placed at.
    // Clear of the hinge marker itself: the label sat on the circle, so the workshop saw a number with a ring through
    // it. The circle is where the cup is; the words move, the marker stays where it was placed.
    out.push(`<text x="${secLeft + 70}" y="${faceY + fh - hg.fromBottomMm * scale - 44}" font-size="40" fill="#B4552A">${esc(bidi(`مفصلة ${fmtMm(Math.round(hg.fromBottomMm))} من الأرض`))}</text>`);
  }
  out.push(`<text x="${secRight - tb / 2}" y="${faceY + fh + 100}" text-anchor="middle" font-size="50" fill="#3b4652">${esc(bidi(`ظهر ${fmtMm(n.backMm)}`))}</text>`);
  // The board itself, named: the section drew the top and bottom boards but never said how thick they are.
  out.push(`<text x="${secLeft + 70}" y="${faceY + t + 46}" font-size="40" fill="#3b4652" data-kind="detail-panel-label">${esc(bidi(`سمك البانل ${fmtMm(n.panelMm)} مم`))}</text>`);
  out.push(`<text x="${secX + secW / 2}" y="${faceY - 60}" text-anchor="middle" font-size="64" fill="#24303a">القطاع</text>`);
  out.push(`<text x="${secX + secW / 2}" y="${faceY + fh + 100}" text-anchor="middle" font-size="58" fill="#24303a">${esc(bidi(`عمق ${fmtMm(n.depthMm)} مم`))}</text>`);
  // No title and no scale line inside the drawing: the page frame prints both (the frame's footer carries the scale
  // the fit produced, which is the only true one). The scale line used to sit at H-90 — the one element down there —
  // so the measured ink ran the full height of the canvas and the drawing printed in the top half of the paper.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${(W / sheetScale).toFixed(1)}mm" height="${(H / sheetScale).toFixed(1)}mm" data-scale="${sheetScale}" data-unit-per-mm="${scale.toFixed(6)}" data-kind="unit-detail" data-id="${esc(u.id)}">`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    // No project-and-date line inside the drawing. The page frame prints it in its heading band, and this one printed
    // a second time under it — the detail page read «تفصيل وحدة — ركنة L بضلفتين (1000×820)» on top and
    // «2026-12-30 · Kitchen» again inside the drawing's box. The frame's line is the sheet's, so the drawing keeps none.
    + out.join('')
    + `</svg>`;
}
