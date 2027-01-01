import { bidi, fmtMm } from '../core/format';
import { GLASS_MM } from '../core/glassFront';
import { frontsOf } from '../core/fronts2';
import { printedScaleFor } from './paperScale';
import { CORNER_LEAF_GAP, cornerLeaves, cornerMechInfo, cornerMechOf } from '../core/corner';
import { plinthHeight } from '../core/baseDetails';
import type { Project, Unit } from '../core/types';
import { unitRefs } from '../core/unitRef';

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
/**
 * A corner's fronts laid out on the page, as COLUMNS.
 *
 * Two leaves on two legs stand side by side: one column each, the second starting after the first. Three drawer fronts on
 * one face are one column: they are stacked in height, so they share one x. The face is where the last column ends.
 *
 * The leaves come from `cornerLeaves`, which carries each leaf's own `y` above the unit's floor: `cornerFronts` answers
 * five fields and no `y`, so the page had no way to know where a drawer front starts and printed «من القاع ٠» on all
 * three of them. The old code also used `along` (the leaf's distance from the corner on its own leg, 602.5 on a 1000
 * corner) as if it were an x on a flat face, and the face came out 3603 mm - three times the cabinet.
 */
interface CornerColumn { side: string; x: number; width: number; leaves: Array<{ side: string; width: number; height: number; y: number; drawer?: boolean }> }

function cornerColumns(u: Unit): { columns: CornerColumn[]; faceWidth: number } {
  const leaves = cornerLeaves(u as never);
  const columns: CornerColumn[] = [];
  for (const leaf of leaves) {
    const found = columns.find((c) => c.side === leaf.side);
    if (found) found.leaves.push(leaf);
    else columns.push({ side: leaf.side, x: 0, width: leaf.width, leaves: [leaf] });
  }
  let x = CORNER_LEAF_GAP;
  for (const c of columns) {
    c.x = x;
    x += c.width + CORNER_LEAF_GAP;
  }
  // The span from the first column's leading reveal to the last column's trailing one: sum of the column widths plus one
  // reveal between each pair and one at each end. Never a sum of positions.
  return { columns, faceWidth: columns.length ? x : 0 };
}

/** A millimetre to one decimal: half millimetres are real on a cutting sheet, whole ones are a lie. */
const half = (mm: number): number => Math.round(mm * 10) / 10;

export function unitDetailNumbers(p: Project, u: Unit): UnitDetailNumbers {
  // The face a corner's leaves hang on is NOT its leg. A chamfered corner's door is the diagonal, and the page drew the
  // leg: «ركنة (600×800)» with one 305x794 leaf on a 600 face, so the sheet showed a door on half a face and read as two
  // unequal leaves. The width is the span the leaves actually take, gaps included - the diagonal for the 135 corner
  // (3 + 305.127 + 3 = 311.127 = hypot(220, 220)), the two legs flattened for the folding pair.
  const cornerFace = (cu: Extract<Unit, { shape: 'corner' }>): number => {
    const { columns, faceWidth } = cornerColumns(cu);
    if (!columns.length) return Math.max(cu.legA, cu.legB);
    return faceWidth;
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
          const leaves = cornerLeaves(u as never);
          const leaf = leaves.find((l) => l.side !== 'face') ?? leaves[0];
          return leaf ? { y: leaf.y, height: leaf.height } : null;
        })()
      : (frontsOf(u).find((fr) => fr.kind === 'leaf') ?? null);
  const hinges = firstLeaf
    ? [{ fromBottomMm: firstLeaf.y + HINGE_END_MM, fromTopMm: firstLeaf.y + firstLeaf.height - HINGE_END_MM }]
    : [];
  return {
    widthMm: half(width),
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
      ? cornerColumns(u).columns.flatMap((c) => c.leaves.map((leaf) => ({
          kind: leaf.side === 'face' ? 'ضلفة قطرية' : `ضلفة ${leaf.side}`,
          // A half millimetre is allowed on the paper and rounding to a whole one is forbidden: the owner's 2.5 reveal
          // makes a 700 corner's leaf 347.5, and printing 348 read as "the corner subtracts 2, not 2.5" - the number
          // was right and the page had rounded it.
          xMm: half(c.x),
          widthMm: half(c.width),
          heightMm: half(leaf.height),
          // Where the leaf starts above the unit's floor, from the model. It was a literal 0, so a drawer corner printed
          // «من القاع ٠» on every one of its three fronts.
          fromBottomMm: half(leaf.y),
        })))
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
  // The ref, because a name is not an identity: his kitchen has four units called «قاعدة (650×820)», so a page titled
  // with the name alone belongs to four cabinets and the workshop cannot tell which one it is holding. The ref is
  // generated from the wall and the order along it («W1-09»), the same code the positions table and the plan carry, so
  // a leaf in the door schedule, a row in the table and this page can be tied together. The name stays beside it: it
  // is what the owner calls the cabinet.
  const ref = unitRefs(p).get(u.id);
  return `تفصيل وحدة — ${ref ? `${ref} · ` : ''}${titleName(u)} (${fmtMm(n.widthMm)}×${fmtMm(n.heightMm)})`;
}

/** What a corner's fronts actually are, in the words the page has to use. */
const MECH_PHRASE: Record<string, string> = {
  two: 'بضلفتين',
  drawers: 'بأدراج',
  face: 'ضلفة قطرية',
  blind: 'باب مخفي',
};

/**
 * The unit's name, with its mechanism said truthfully.
 *
 * The name is stored, and a stored name is a claim that can go stale: the drawer corner in his 4100 kitchen is called
 * «ركنة L بضلفتين» and has three drawer fronts, so its detail page was titled «ركنة L بضلفتين (3603×820)» over a drawing
 * of drawers. The mechanism comes from the model, so the page says what is drawn. A straight unit keeps its own name.
 */
function titleName(u: Unit): string {
  if (u.shape !== 'corner') return u.name;
  const door = cornerMechInfo(cornerMechOf(u)).door;
  const phrase = MECH_PHRASE[door] ?? '';
  let name = u.name;
  for (const p of Object.values(MECH_PHRASE)) name = name.replace(p, '');
  name = name.replace(/\s+/g, ' ').trim();
  // A name that already says it - «ركنة ١٣٥°» for the diagonal door - is not repeated: the page says the mechanism once.
  const alreadySaid = name.includes(phrase) || (door === 'face' && /١٣٥|135/.test(name));
  return phrase && !alreadySaid ? `${name} ${phrase}`.trim() : name;
}

/**
 * The detail page, drawn twice.
 *
 * A distance on the sheet is a distance on the PAPER: a label stands 8 mm off the section, a figure is 1.6 mm tall. How
 * many drawing units that is depends on the scale the page prints at, and that scale is chosen from the ink this
 * drawing produces - so the drawing has to exist before its own scale is known. It is therefore drawn once to find its
 * size, the scale is picked from that size, and it is drawn again with the numbers it will actually print at. The first
 * pass is the same code, so there is nothing to keep in step.
 */
/**
 * The box the emitted elements really occupy, read back off the markup: rects, lines, circles and text.
 *
 * A text's width is not in its attributes, so it is estimated from the face the page sets (0.62 em a character, the
 * widest an Arabic or Latin run in this drawing comes out) and its anchor decides which side it grows from. The number
 * is only used to make the declared box no smaller than the drawing, never to place anything.
 */
function drawnBox(elements: string[]): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (a: number, b: number, c: number, d: number): void => {
    if (![a, b, c, d].every(Number.isFinite)) return;
    x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d);
  };
  for (const el of elements) {
    for (const m of el.matchAll(/<rect\b([^>]*)>/g)) {
      const a = m[1]!;
      const x = Number(/\bx="([-\d.]+)"/.exec(a)?.[1]), y = Number(/\by="([-\d.]+)"/.exec(a)?.[1]);
      const w = Number(/\bwidth="([-\d.]+)"/.exec(a)?.[1]), h = Number(/\bheight="([-\d.]+)"/.exec(a)?.[1]);
      take(x, y, x + w, y + h);
    }
    for (const m of el.matchAll(/<line\b([^>]*)>/g)) {
      const a = m[1]!;
      take(Number(/\bx1="([-\d.]+)"/.exec(a)?.[1]), Number(/\by1="([-\d.]+)"/.exec(a)?.[1]),
        Number(/\bx2="([-\d.]+)"/.exec(a)?.[1]), Number(/\by2="([-\d.]+)"/.exec(a)?.[1]));
    }
    for (const m of el.matchAll(/<circle\b([^>]*)>/g)) {
      const a = m[1]!;
      const cx = Number(/\bcx="([-\d.]+)"/.exec(a)?.[1]), cy = Number(/\bcy="([-\d.]+)"/.exec(a)?.[1]);
      const r = Number(/\br="([-\d.]+)"/.exec(a)?.[1]);
      take(cx - r, cy - r, cx + r, cy + r);
    }
    for (const m of el.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)) {
      const a = m[1]!;
      const x = Number(/\bx="([-\d.]+)"/.exec(a)?.[1]);
      const y = Number(/\by="([-\d.]+)"/.exec(a)?.[1]);
      const fs = Number(/\bfont-size="([-\d.]+)"/.exec(a)?.[1] ?? '60');
      const anchor = /text-anchor="end"/.test(a) ? 'end' : /text-anchor="middle"/.test(a) ? 'middle' : 'start';
      const w = (m[2] ?? '').replace(/[\u2066-\u2069\u200e\u200f]/g, '').length * fs * 0.62;
      const left = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
      take(left, y - fs * 0.95, left + w, y + fs * 0.3);
    }
  }
  return Number.isFinite(x0) ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: 0, y1: 0 };
}

export function unitDetailSvg(p: Project, unitId: string, opt: UnitDetailOptions = {}): string | null {
  // Drawing it at the printed scale makes the labels bigger, which makes the ink bigger, which changes the scale the
  // sheet picks - so one correction is not enough: the page settles at a fixed point, and it is iterated to. Each round
  // measures the drawing the previous round produced. It converges in two or three; the ladder is coarse, so it cannot
  // chase itself.
  let paperScale = 10;
  let svg = drawDetail(p, unitId, opt, paperScale);
  for (let i = 0; i < 4 && svg; i += 1) {
    const box = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
    const perMm = /data-unit-per-mm="([\d.]+)"/.exec(svg);
    if (!box || !perMm) return svg;
    const next = printedScaleFor(Number(box[3]), Number(box[4]), Number(perMm[1]));
    if (Math.abs(next - paperScale) < 0.01) return svg;
    paperScale = next;
    svg = drawDetail(p, unitId, opt, paperScale);
  }
  return svg;
}

function drawDetail(p: Project, unitId: string, opt: UnitDetailOptions, paperScale: number): string | null {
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
  // The page has to hold both the face and the section, and the section is as wide as the unit is DEEP: a 300 x 400
  // unit scaled off its height alone ran the section to x = 3300 on a 3000 page and five of its elements were off the
  // sheet. The scale is the smallest of the three fits, so nothing can leave the page whatever the proportions are.
  const rightMargin = 300;
  const scale = Math.min(
    faceH / Math.max(1, n.heightMm),
    1400 / Math.max(1, n.widthMm),
    900 / Math.max(1, n.depthMm),
  );
  // Units per millimetre of PAPER: the printed scale times the drawing's own units per millimetre. It used to be
  // Math.round(scale * 10), which equals this only when the page prints at 1:10 - on a 1:7.5 page the label column came
  // out at 5.86 mm instead of 8, and the gate measured exactly that.
  const pageScale = paperScale * scale;
  /** Millimetres on the paper, in drawing units. Every distance and every font size on this page goes through it. */
  const mm = (v: number): number => v * pageScale;
  const fw = n.widthMm * scale, fh = n.heightMm * scale;
  const secW = n.depthMm * scale;
  // The section sits beside the face, not at a fixed x = 1900: a 424 mm face on a 1900 grid left 1200 units of nothing
  // between the two, and that dead space was most of the paper the drawing did not use.
  // The section always sits beside the face. It was measured both ways for a while - beside or under, whichever filled
  // more paper - and that is what turned 16 of 60 pages portrait in a landscape file. The owner's rule: one orientation
  // for the whole sheet, and a tall unit simply leaves the right-hand side of the page empty.
  // GAP is the callout column: every label that names something inside the section stands in it, 8 mm off the section's
  // edge, and the widest of them («مفصلة 103 من الأرض», 35 mm at the page's own font) must clear the face drawing too.
  // At 42 mm the hinge label ran 1.4 mm into the face's edge - measured, not guessed.
  const LEFT = 320, RIGHT = 240, TOP = 340, BOTTOM = 340, GAP = 620;
  const secX = faceX + fw + GAP;
  const secY = faceY;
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
      out.push(`<text x="${x + w / 2}" y="${y + hh / 2}" text-anchor="middle" font-size="${mm(4.6)}" fill="#1d4658">${esc(bidi(`${fmtMm(fr.widthMm)}×${fmtMm(fr.heightMm)} زجاج`))}</text>`);
    } else {
      out.push(`<text x="${x + w / 2}" y="${y + fr.heightMm * scale / 2}" text-anchor="middle" font-size="${mm(4.6)}" fill="#24303a">${esc(bidi(`${fmtMm(fr.widthMm)}×${fmtMm(fr.heightMm)}`))}</text>`);
    }
  }
  out.push(`<text x="${faceX + fw / 2}" y="${faceY - 60}" text-anchor="middle" font-size="${mm(6.4)}" fill="#24303a">الوش</text>`);
  out.push(`<text x="${faceX + fw / 2}" y="${faceY + fh + 100}" text-anchor="middle" font-size="${mm(5.8)}" fill="#24303a">${esc(bidi(`${fmtMm(n.widthMm)} مم`))}</text>`);
  out.push(`<text x="${faceX - 60}" y="${faceY + fh / 2}" text-anchor="end" font-size="${mm(5.8)}" fill="#24303a">${esc(bidi(`${fmtMm(n.heightMm)} مم`))}</text>`);
  // The section: the same height, the depth, and the plinth under it.
  out.push(`<rect x="${secX}" y="${secY}" width="${secW}" height="${fh}" fill="#efe9dd" stroke="#24303a" stroke-width="8" data-kind="detail-section"/>`);
  if (n.plinthMm > 0) {
    out.push(`<rect x="${secX + 20}" y="${secY + fh - n.plinthMm * scale}" width="${secW - 20}" height="${n.plinthMm * scale}" fill="#d9d2c4" stroke="#5b6670" stroke-width="4" data-kind="detail-plinth"/>`);
    // The label sits inside the plinth band: written to the right of the section it ran off the page and read «لو».
    out.push(`<text x="${secX + 24}" y="${secY + fh - n.plinthMm * scale / 2 + 14}" font-size="${mm(4.0)}" fill="#24303a">${esc(bidi(`سوكلو ${fmtMm(n.plinthMm)}`))}</text>`);
  }
  // The carcass in section: the back board on the wall side, the top and bottom boards, and every shelf at the height
  // it will be fitted at. Without these the section was an empty rectangle and the sheet stopped short of the bench.
  const t = n.panelMm * scale;
  const tb = n.backMm * scale;
  const secLeft = secX;
  const secRight = secX + secW;
  /**
   * Where a label goes: OUTSIDE the section, a clear 8 mm from its edge, and never on a line.
   *
   * The labels used to sit inside the section - «زجاج ٤ مم» at 1.6 mm from the face, 2 mm above the bottom panel on 16
   * pages, and «رف 1» 2.4 mm from the edge - so a reader saw a number drawn through a board edge and could not tell
   * whether it named the board, the gap or the pane. A label outside the drawing with a leader to the thing it names
   * cannot be misread: nothing is behind it, and the leader says what it is about.
   */
  // 8 mm on the paper, converted at this page's own scale: the gate measured 5.86 mm on the pages that print at 1:7.5.
  const callLeft = secLeft - mm(8);
  // The back: on the right of the section, which is the wall side (the plinth is recessed from the left, the face).
  out.push(`<rect x="${secRight - tb}" y="${secY}" width="${tb}" height="${fh}" fill="#cfc7b6" stroke="#5b6670" stroke-width="3" data-kind="detail-back"/>`);
  out.push(`<rect x="${secLeft}" y="${secY}" width="${secW}" height="${t}" fill="#dcd5c6" stroke="#5b6670" stroke-width="3" data-kind="detail-top-panel"/>`);
  const bottomY = secY + fh - n.plinthMm * scale - t;
  out.push(`<rect x="${secLeft}" y="${bottomY}" width="${secW}" height="${t}" fill="#dcd5c6" stroke="#5b6670" stroke-width="3" data-kind="detail-bottom-panel"/>`);
  n.shelfHeightsMm.forEach((h, i) => {
    const y = secY + fh - h * scale;
    out.push(`<rect x="${secLeft}" y="${y}" width="${secW - tb}" height="${t}" fill="#e6dfd0" stroke="#5b6670" stroke-width="3" data-kind="detail-shelf" data-index="${i + 1}"/>`);
    // Above the shelf, not on it: the label's own line sat level with the board and the gate read the two as text over
    // a line. The words move, the shelf stays where the cabinet has it.
    // The shelf's own height is named from the callout column with a leader onto the board: a label with no line is a
    // number the fitter has to guess the owner of («رف ١ على ٤١٠ مم» sat 4 mm from the shelf and pointed at nothing).
    out.push(`<line x1="${secLeft}" y1="${y.toFixed(1)}" x2="${callLeft}" y2="${(y - 90 - mm(4.2) * 0.35).toFixed(1)}" stroke="#3b4652" stroke-width="${mm(1.0).toFixed(1)}" data-kind="shelf-leader"/>`);
    // One label, two lines: a leader ends on a label, and a second <text> under the first is a label with no line near
    // it (the same defect the hinge label had).
    out.push(`<text x="${callLeft}" y="${y - 90}" text-anchor="end" font-size="${mm(4.2)}" fill="#24303a" data-kind="shelf-label">${esc(bidi(`رف ${i + 1}`))}<tspan x="${callLeft}" y="${(y - 90 + mm(4.2) * 1.15).toFixed(1)}"> ${esc(bidi(`على ${fmtMm(h)} مم`))}</tspan></text>`);
  });
  // The glass in section: 4 mm at the face, over the height the glazed leaf covers. Without it the section was a
  // carcass with no front at all, and the one thing the page exists to tell a workshop — this cabinet has glass in
  // the door — was missing from the drawing.
  const glassLeaf = n.fronts.find((fr) => fr.face === 'glass');
  if (glassLeaf) {
    const g0 = secY + fh - (glassLeaf.fromBottomMm + glassLeaf.heightMm) * scale;
    const gh2 = glassLeaf.heightMm * scale;
    // The pane's thickness comes from the unit, and its default is the one the geometry builds with - not a 4 written
    // here. This used to draw `max(3, 4 * scale)` while the model held 6 mm panes and the label beside it said 4:
    // three numbers for one pane on one page (workshop, 31 Dec).
    const glassT = u.glassThickness ?? GLASS_MM;
    const gt = Math.max(3, glassT * scale);
    out.push(`<rect x="${secLeft}" y="${g0}" width="${gt}" height="${gh2}" fill="#9fc3d4" stroke="#3b7d96" stroke-width="3" data-kind="detail-section-glass"/>`);
    // The glass label sat at the middle of the pane, which is where a shelf often is: the gate read «زجاج ٤ مم» drawn
    // through a shelf line. It takes the spot of its three candidates that is furthest from any shelf.
    // It names the pane from OUTSIDE the section now: the words were inside the cabinet, 2 mm above the bottom panel on
    // 16 pages, and a number that close to a board edge reads as a size for the board. Outside, with a leader onto the
    // pane, there is nothing behind it and nothing to misread.
    const boardYs = n.shelfHeightsMm.map((h) => secY + fh - h * scale);
    // Boards, the bottom panel, and the shelf labels already in the callout column: the glass words were landing 9 mm
    // under «رف 1», two lines of text one above the other with nothing between them.
    const shelfYs = [...boardYs, secY + fh - t, ...boardYs.map((y) => y - 90), ...boardYs.map((y) => y - 90 + mm(4.2) * 1.15)];
    const clearOf = (y: number): number => (shelfYs.length ? Math.min(...shelfYs.map((sy) => Math.abs(sy - y))) : 1e9);
    const lo = secY + 80;
    const hi = secY + fh - t - 80;
    const spots = [g0 + gh2 / 2, Math.min(hi, g0 + 40), Math.max(lo, g0 + gh2 - 24)].filter((y) => y >= lo && y <= hi);
    let glassY = spots.length ? spots.reduce((best, y) => (clearOf(y) > clearOf(best) ? y : best), spots[0]!) : (lo + hi) / 2;
    // «رف 1 على 250 مم» printed over «زجاج ٤ مم» on every 500 upper: the three candidate spots were all within 2 mm of a
    // shelf label, and the best of three bad spots is still a collision. If none of them clears the labels by 4 mm, the
    // glass words step out of the column's shared line and take the room below them.
    const needed = mm(4.2);
    if (clearOf(glassY) < needed) {
      const down = Math.min(hi, glassY + needed);
      const up = Math.max(lo, glassY - needed);
      glassY = clearOf(down) >= clearOf(up) ? down : up;
    }
    out.push(`<line x1="${secLeft}" y1="${(g0 + gh2 / 2).toFixed(1)}" x2="${callLeft}" y2="${(glassY - mm(4.0) * 0.35).toFixed(1)}" stroke="#3b7d96" stroke-width="${mm(1.0).toFixed(1)}" data-kind="glass-leader"/>`);
    out.push(`<text x="${callLeft}" y="${glassY}" text-anchor="end" font-size="${mm(4.0)}" fill="#1d4658" data-kind="glass-label">${esc(bidi(`زجاج ${fmtMm(glassT)} مم (سمك)`))}</text>`);
  }
  // The hinges, at the cup position on the leaf, drawn on the face edge of the section.
  for (const hg of n.hinges) {
    for (const mm of [hg.fromBottomMm, hg.fromTopMm]) {
      const cy = secY + fh - mm * scale;
      out.push(`<circle cx="${secLeft}" cy="${cy}" r="${Math.max(7, t * 0.55).toFixed(1)}" fill="none" stroke="#B4552A" stroke-width="5" data-kind="detail-hinge"/>`);
    }
  }
  if (n.hinges.length) {
    const hg = n.hinges[0]!;
    // Inside the section, above the lower hinge: at the page's left edge it sat on top of the shelf column. The number
    // is the hinge's own height on the leaf, not the standard it was placed at. And it is measured from the leaf's own
    // bottom, so the label says so: «مفصلة 103 من الأرض» on an upper unit sent the fitter to 103 mm above the floor,
    // 1500 mm away from where the cup goes. Workshop review, 31 Dec, defect 2.
    // Clear of the hinge marker itself: the label sat on the circle, so the workshop saw a number with a ring through
    // it. The circle is where the cup is; the words move, the marker stays where it was placed.
    let hy = secY + fh - hg.fromBottomMm * scale - 44;
    // Two lines of hinge words on a short upper meet the panel label at the top of the section: the block steps down
    // clear of it rather than printing two labels through each other (u_fiaz7m7k, the one page that clashed before).
    const hingeLineH = mm(4.0) * 1.15;
    const panelLineY = secY + t + 46;
    const panelBottom = panelLineY + hingeLineH + mm(4.0) * 0.25;
    // The clearance is a MILLIMETRE OF PAPER, not of cabinet. It was `mm(1.5)` — 1.5 mm of cabinet — and at 1:7.5 that
    // prints as 0.2 mm: the two labels came out 0.44 mm apart on the sheet, which is a pair of labels touching. Measured
    // on the 44 detail pages the paper gaps are bimodal — one page at 0.44, twelve at 1.47, the rest far apart — so the
    // floor the numbers support is 1 mm of paper, and this block clears it with a fifth of a millimetre to spare.
    const hingeClear = mm(Math.max(1.5, paperScale * 1.2));
    if (hy - mm(4.0) * 0.6 < panelBottom + mm(1)) hy = panelBottom + mm(4.0) * 0.6 + hingeClear;
    out.push(`<line x1="${secLeft}" y1="${(secY + fh - hg.fromBottomMm * scale).toFixed(1)}" x2="${callLeft}" y2="${(hy - mm(4.0) * 0.35).toFixed(1)}" stroke="#B4552A" stroke-width="${mm(1.0).toFixed(1)}" data-kind="hinge-leader"/>`);
    // ONE text with two lines in it, not two texts one under the other. The leader ends on the first line, and a second
    // text below it is a callout with no line near it - the gate reads each <text> on its own and called «من قاع الوحدة»
    // a label pointing at nothing (review, 31 Dec). Two `tspan`s are one label: the line touches the label, and the
    // label is the two lines a fitter reads together.
    out.push(`<text x="${callLeft}" y="${hy}" text-anchor="end" font-size="${mm(4.0)}" fill="#B4552A" data-kind="hinge-label">${esc(bidi(`مفصلة ${fmtMm(Math.round(hg.fromBottomMm))}`))}<tspan x="${callLeft}" y="${(hy + mm(4.0) * 1.15).toFixed(1)}"> ${esc(bidi('من قاع الوحدة'))}</tspan></text>`);
  }
  // The back is named with a leader onto the board it measures: it was a number floating under the section, and the
  // gate found it with no ink within 1 mm of it on 9 pages - a label that points at nothing («ظهر ١٨»).
  // The leader ENDS on the words, not 40 units above them: the gate measures the distance from a callout to the line
  // that claims it, and a line that stops short leaves the label pointing at nothing within 1 mm (review, 31 Dec:
  // «ظهر 18» with no ink under it). The gap is a cap height, so the line touches the text it belongs to.
  // The depth's own dimension line, declared here because the back label below is placed against it.
  const dimY = secY + fh + 150;
  // The back label sits UNDER the depth's own dimension line, not beside it. On the three pages where the section is
  // narrow (700, 600 and 350 deep) the two labels met: a callout 0.7 mm from another callout is one label printed over
  // another, and «ظهر 18» had to move while staying on the board it names (review, 31 Dec: 12b back to 3 pages). The
  // leader runs from the board down past the dimension line and ends on the words.
  const backTextY = dimY + mm(5.0) * 1.6;
  // The label stands clear of the depth dimension's own axis. Its leader used to drop straight down the section's right
  // edge, which is where the depth dimension puts its end tick and its line: at 150 dpi the two read as one line and the
  // gate reported «ظهر 18» as a label with no leader (it had one, 0.3 mm above the words, crossing the dimension). On
  // the owner's 44 detail pages every single leader crossed a depth tick within 0.3-0.7 mm. The label now sits 10 mm to
  // the right of the section and its leader runs to it on a slant, so the crossing is nowhere near the tick.
  const backLabelX = secRight + mm(10);
  // The label's own width, and the box it has to stay inside.
  //
  // `text-anchor="end"` says where the END of the run sits, and which side of that point the words fall on depends on
  // the run's direction: one renderer put «ظهر 18 مم (سمك)» to the left of the anchor, another to the right, and the
  // drawing declared a box that reserved 2 mm on the right and nothing on the left. On the renderer that chose right,
  // the words ran off the page and the part that got cut was «ظهر» — the one word that says what the number measures.
  // A label whose position depends on a direction the markup never states is a label that moves when the renderer
  // changes. It is centred now: `middle` is the one anchor that means the same thing in both directions, and the box
  // reserves half the label on each side of it.
  const backLabelText = `ظهر ${fmtMm(n.backMm)} مم (سمك)`;
  const backLabelW = backLabelText.length * mm(5.0) * 0.55;
  // The ceiling is the box the drawing already declares, not the page: growing the box moves every page's scale (it is
  // what `fitPage` measures the ink against), and the paper has no room to pay for one label. So the label moves left
  // into the room that exists, and when there is no room beside the section it goes UNDER the section instead of
  // further right — a fix that moves a thing away from a thing has to ask what else is in the way.
  const boxRight = Math.max(faceX + fw, secRight + 240);
  const labelCentreMin = secRight + mm(4) + backLabelW / 2;
  const beside = Math.min(backLabelX, boxRight - backLabelW / 2 - mm(2));
  const labelBelow = beside < labelCentreMin;
  const backLabelCentre = labelBelow ? secX + secW / 2 : beside;
  const backLabelY = backTextY + (labelBelow ? mm(7) : 0);
  // The leader starts ON the board it names and goes round the section, not across it.
  //
  // It used to start at `secY + fh + 20` — twenty units BELOW the section's own bottom edge — and run down-right to the
  // words: a line that began on nothing, left the drawing's section, and pointed at no board at all. Measured on
  // W2-07: start (2566.8, 1920) against a section that ends at y = 1900. It now starts on the back board's own edge
  // and turns once, outside the section's right side, so it neither begins in mid-air nor crosses the depth dimension
  // that runs under the section.
  const boardEdgeY = secY + tb;
  out.push(`<line x1="${(secRight - tb / 2).toFixed(1)}" y1="${boardEdgeY.toFixed(1)}" x2="${backLabelCentre.toFixed(1)}" y2="${boardEdgeY.toFixed(1)}" stroke="#3b4652" stroke-width="${mm(1.0).toFixed(1)}" data-kind="back-leader"/>`);
  out.push(`<line x1="${backLabelCentre.toFixed(1)}" y1="${boardEdgeY.toFixed(1)}" x2="${backLabelCentre.toFixed(1)}" y2="${(backLabelY - 6).toFixed(1)}" stroke="#3b4652" stroke-width="${mm(1.0).toFixed(1)}" data-kind="back-leader"/>`);
  // «(سمك)», no damma. The word was spelled right — س, not ش — and at 4-5 mm the damma over the س reads as three dots,
  // so the sheet said «شُمك». A letter the paper misreads is worse than a letter without its mark: a word in a dimension
  // line is understood from its place, and the mark was only making it wrong. (Owner, 1 Jan.)
  out.push(`<text x="${backLabelCentre.toFixed(1)}" y="${backLabelY}" text-anchor="middle" font-size="${mm(5.0)}" fill="#3b4652" data-kind="back-label">${esc(bidi(backLabelText))}</text>`);
  // The board itself, named: the section drew the top and bottom boards but never said how thick they are. It names the
  // top board from outside the section, like every other label, and the leader points at the board's own edge.
  out.push(`<line x1="${secLeft}" y1="${(secY + t / 2).toFixed(1)}" x2="${callLeft}" y2="${(secY + t + 46 - mm(4.0) * 0.35).toFixed(1)}" stroke="#3b4652" stroke-width="${mm(1.0).toFixed(1)}" data-kind="panel-leader"/>`);
  out.push(`<text x="${callLeft}" y="${secY + t + 46}" text-anchor="end" font-size="${mm(4.0)}" fill="#3b4652" data-kind="detail-panel-label">${esc(bidi('سمك البانل'))}<tspan x="${callLeft}" y="${(secY + t + 46 + mm(4.0) * 1.15).toFixed(1)}"> ${esc(bidi(`${fmtMm(n.panelMm)} مم`))}</tspan></text>`);
  out.push(`<text x="${secX + secW / 2}" y="${secY - 60}" text-anchor="middle" font-size="${mm(6.4)}" fill="#24303a">القطاع</text>`);
  // Below the back label, not on it: both were printed at secY + fh + 100 and the page read «18عمقفي» where two
  // labels met. The depth is the outer dimension, so it goes under the section.
  // The depth is a dimension, and a dimension is a line with the number on it: «عمق ٦٠٠ مم» used to float under the
  // section with nothing between it and the drawing, so a reader had to guess what the number measured (review, 31 Dec:
  // a callout with no leader within 1 mm). The line runs the section's own width, ticks at both ends, and the words sit
  // a hair under it.
  {
    const dimText = `عمق ${fmtMm(n.depthMm)} مم`;
    // The line breaks where the number sits, the way a dimension is drawn on a drawing sheet: the first version ran the
    // line THROUGH the words («عمق» has a bowl, and a bowl with a rule through it is a smudge).
    const halfW = mm(5.8) * dimText.length * 0.30;
    const gapL = secX + secW / 2 - halfW;
    const gapR = secX + secW / 2 + halfW;
    out.push(`<line x1="${secLeft.toFixed(1)}" y1="${dimY.toFixed(1)}" x2="${gapL.toFixed(1)}" y2="${dimY.toFixed(1)}" stroke="#3b4652" stroke-width="3" data-kind="depth-dim-line"/>`);
    out.push(`<line x1="${gapR.toFixed(1)}" y1="${dimY.toFixed(1)}" x2="${secRight.toFixed(1)}" y2="${dimY.toFixed(1)}" stroke="#3b4652" stroke-width="3" data-kind="depth-dim-line"/>`);
    for (const x of [secLeft, secRight]) {
      out.push(`<line x1="${x.toFixed(1)}" y1="${(dimY - 20).toFixed(1)}" x2="${x.toFixed(1)}" y2="${(dimY + 20).toFixed(1)}" stroke="#3b4652" stroke-width="3" data-kind="depth-dim-tick"/>`);
    }
    out.push(`<text x="${secX + secW / 2}" y="${(dimY - mm(5.8) * 0.18).toFixed(1)}" text-anchor="middle" font-size="${mm(5.8)}" fill="#24303a" data-kind="depth-label">${esc(bidi(dimText))}</text>`);
  }
  // No title and no scale line inside the drawing: the page frame prints both (the frame's footer carries the scale
  // the fit produced, which is the only true one). The scale line used to sit at H-90 — the one element down there —
  // so the measured ink ran the full height of the canvas and the drawing printed in the top half of the paper.
  // The page's own box is the drawing's real extent, not a fixed 3000x2400 canvas with a white sheet behind it. That
  // white sheet WAS the ink the frame measured, so a drawing filling a tenth of it printed «1:21» while it was drawn at
  // 1:41.6 - a number a workshop measures against - and 88% of the paper stayed empty. The box is what is drawn, and the
  // frame fits that to the paper, so the printed scale and the drawn one are the same number by construction.
  // The box the drawing declares has to hold what the drawing draws. It was four constants - 320, 140, 240, 340 - and
  // on a unit whose callouts run wide the words fell outside their own page: `u_uwgo8j4q` reaches x = -136 while the
  // box began at -20, so 116 units of label were outside the drawing's own viewBox in every preview that trusts it.
  // The content box is measured from the elements that were actually written, and the declared box is the union of that
  // and the four margins - it can only grow, never clip. (The page frame measures the ink itself before it fits, so
  // this changes no printed scale; it fixes the box the drawing states about itself.)
  const drawn = drawnBox(out);
  const ink = {
    x0: Math.min(faceX - 320, secX - 140, drawn.x0 - 200),
    // The back label stands 10 mm to the right of the section, on purpose (its leader used to run down the section's
    // own edge and read as the depth dimension's line). The box was built from `secRight + 240` and never asked where
    // that label actually ends, so on all 44 detail pages the words «ظهر 18 مم (سمك)» sat outside the drawing's own
    // viewBox — the page declared a box its ink did not fit in. The box now takes the label's own right edge.
    x1: Math.max(faceX + fw, secRight + 240, drawn.x1 + 200, backLabelCentre + backLabelW / 2 + mm(2)),
    // Room for the page's heading above the «الوش» label: the frame writes the title in the band above the drawing, and
    // with the box tight to the label the two printed on top of each other.
    y0: Math.min(faceY - 340, drawn.y0 - 60),
    y1: Math.max(faceY + fh + 340, secY + fh + 340, drawn.y1 + 60),
  };
  const bw = ink.x1 - ink.x0;
  const bh = ink.y1 - ink.y0;
  // The page states itself at a tenth of the drawing's own size; the frame recomputes the printed scale from
  // `data-unit-per-mm`, which is the one number that ties drawing units to millimetres of cabinet.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ink.x0.toFixed(1)} ${ink.y0.toFixed(1)} ${bw.toFixed(1)} ${bh.toFixed(1)}" width="${(bw / pageScale).toFixed(1)}mm" height="${(bh / pageScale).toFixed(1)}mm" data-scale="${paperScale}" data-unit-per-mm="${scale.toFixed(6)}" data-kind="unit-detail" data-id="${esc(u.id)}">`
    + `<rect x="${ink.x0.toFixed(1)}" y="${ink.y0.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="#ffffff"/>`
    + out.join('')
    + `</svg>`;
}
