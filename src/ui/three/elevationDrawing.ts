/* The `elevation` mode's picture: a wall seen square on, and it is the sheet's own elevation rather than a second one.
 *
 * Like `top`, this is a display mode and not a camera (`presentation.ts`): `elevationSvg` already draws each wall with
 * its chains, its levels and its window at the right sill and head, and it is already held by
 * `test/elevation-drawing.test.ts`. A 3D elevation would be the second set of numbers for one wall that the mode table
 * exists to prevent — and the office reads the elevation to build the unit, so two lengths for one wall is a wrong
 * unit, not a wrong picture.
 *
 * One set of options, written once, and the test compares this file's string with the one the sheet tab draws.
 */
import type { Project } from '../../core/types';
import { wallFrames } from '../../core/room';
import { elevationSvg } from '../../render2d/elevationSvg';

/** The scale the elevation tab draws at (`App.tsx`), named once so the two callers cannot drift apart in silence. */
export const ELEVATION_FONT_SCALE = 2;

/** How many walls this room has: the tabs the mode offers are 0..count-1, the same indices the plan uses. */
export function wallCount(project: Project): number {
  return wallFrames(project.room).length;
}

/** One wall, exactly as the elevation tab draws it. */
export function elevationDrawing(project: Project, wall: number): string {
  return elevationSvg(project, wall, { fontScale: ELEVATION_FONT_SCALE });
}

/**
 * The part of the sheet the tab shows: the wall, its chains and its levels, and none of the page around them.
 *
 * The elevation is drawn on an A3 sheet whose furniture — title block, notes, schedules, legends, section detail — sits
 * beside and below the drawing, and the sheet's own viewBox is the whole page. On a phone that made the wall a patch in
 * the middle and its numbers 4 px a glyph (measured at 360 CSS px wide). This frame is the drawing: the wall itself, a
 * quarter of its length to the left for the levels column, and enough above and below for the chains, which stand off
 * the wall by their own text height.
 */
export function elevationFrame(project: Project, wall: number): { x: number; y: number; w: number; h: number } {
  const f = wallFrames(project.room)[wall];
  const L = f ? f.length : 0;
  const H = project.ceilingHeight;
  // The margins are SYMMETRIC, and that is not tidiness: the levels column stands off the wall's left end and the
  // opening's own label stands off its right, so a frame with more room on one side cut the label on the other — the
  // first version gave the left 40% of the wall and the right 8%, and «فتحة شباك» and «2300» were sliced at the edge on
  // all four walls. The chains stand off the top and the bottom by about a text row each.
  const side = L * 0.45;
  const above = H * 0.45;
  const below = H * 0.18;
  return { x: -side, y: -above, w: L + side * 2, h: H + above + below };
}
