/**
 * The scale a page prints at, and how far a millimetre of paper is in drawing units.
 *
 * This lives on its own because two layers need the same number and neither may own it: the export layer picks the scale
 * for the paper, and a drawing needs the scale before it is drawn - a label stands 8 mm off the section on the paper, and
 * 8 mm is a different number of drawing units on a 1:7.5 page than on a 1:10 one. One ladder, one picker, one rule.
 */
export const STANDARD_SCALES = [2, 2.5, 3, 4, 5, 7.5, 10, 15, 20, 25, 30, 35, 40, 50, 75, 100, 125, 150, 200] as const;

/**
 * The scale a page prints at, from the scale the drawing needs.
 *
 * A page may not lose more than 15% of its size to a number that is missing from the ladder. The plan needed 1:32 and
 * the ladder jumped from 30 to 40, so it printed at 1:40 — a fifth smaller than the paper allowed, on every copy, for
 * no reason a reader could see. The detail pages needed 1:7.5 and got 1:10 for the same reason.
 *
 * So the ladder supplies the number when one of its steps is close enough, and when none is, the page prints the
 * scale it actually needs, rounded up to a half for anything under 1:20 and to a whole for the rest. A scale that is
 * not on the ladder is not a fault: the sheet prints the number and carries a bar, and the bar is what a workshop
 * measures with.
 */
export function pickPrintedScale(required: number): number {
  const ceiling = required * 1.15;
  const standard = STANDARD_SCALES.find((s) => s >= required && s <= ceiling);
  if (standard) return standard;
  const step = required >= 20 ? 1 : required >= 5 ? 0.5 : 0.25;
  return Math.ceil(required / step) * step;
}

/** The frame's page box in tenths of a millimetre: A4 landscape, an 8 mm margin, a 15 mm head and a 17 mm foot band. */
export const PAGE_BOX = { w: 2970, h: 2100, pad: 80, head: 150, foot: 170 } as const;

/**
 * The scale a drawing will print at, from the box it draws in.
 *
 * `unitPerMm` is the drawing's own units per real millimetre. The fit is held 2% inside the box, because the frame
 * measures ink by rasterising the page and a hairline the rasteriser misses would put the drawing past its edge.
 */
export function printedScaleFor(inkW: number, inkH: number, unitPerMm: number): number {
  const availW = PAGE_BOX.w - PAGE_BOX.pad * 2;
  const availH = PAGE_BOX.h - PAGE_BOX.pad * 2 - PAGE_BOX.head - PAGE_BOX.foot;
  const fit = Math.min(availW / Math.max(1, inkW), availH / Math.max(1, inkH));
  const required = 10 / (fit * 0.98 * Math.max(0.0001, unitPerMm));
  // The same rule the sheet applies when it places the drawing: the smallest step on the ladder that still fits. The
  // gentler pickPrintedScale allows a scale off the ladder, and using it here made the drawing assume 1:6.5 on a page
  // the sheet then printed at 1:7.5 - the label came out 6.93 mm instead of 8, measured on the placed page.
  return STANDARD_SCALES.find((x) => x >= required) ?? STANDARD_SCALES[STANDARD_SCALES.length - 1]!;
}

/**
 * A distance on the paper, in drawing units.
 *
 * One unit is one real millimetre at `unitPerMm = 1`, so a millimetre of paper is `scale * unitPerMm` units.
 */
export function mmOnPaper(mm: number, printedScale: number, unitPerMm: number): number {
  return mm * printedScale * unitPerMm;
}
