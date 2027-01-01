/**
 * The aluminium the fronts are made of, as numbers a workshop can build from.
 *
 * A kitchen front in this app is not a board with a groove cut in it: it is a sash — four aluminium bars around a
 * glass or panel infill — and the sheet has to say which bars, how wide, how deep, and how the leaf is pulled open
 * without a handle. Those are the numbers on the profile drawing at the bottom of every elevation, and they are the
 * same numbers the leaves are drawn with, so a printed leaf and a printed section cannot disagree.
 *
 * The section is a standard system profile, not a brand: `ALU_SECTION` is the shape the drawing states, and a
 * workshop that builds with a different system reads the same four numbers off the sheet.
 */
export interface AluminiumSection {
  /** The face width of every bar of the sash, mm. */
  bar: number;
  /** How deep the sash stands, mm — the profile's own depth, front face to back. */
  depth: number;
  /** How far the glass sits back inside the bar's face, mm. The rebate the pane is held in. */
  rebate: number;
  /** The wall thickness of the profile, mm. A drawing at 1:2 shows it; the elevation cannot. */
  wall: number;
  /** The integrated grip along the top rail: a recessed groove, mm tall and mm deep. No handle is screwed on. */
  grip: { height: number; depth: number };
}

/**
 * The section the elevations are drawn with.
 *
 * `bar: 50` is the smallest face that holds a 4 mm pane in a 12 mm rebate and still leaves a grip groove beside it;
 * a narrower bar was the reason a first pass at 45 read as a picture frame rather than a window sash.
 */
export const ALU_SECTION: AluminiumSection = {
  bar: 50,
  depth: 45,
  rebate: 12,
  wall: 1.4,
  grip: { height: 12, depth: 10 },
};

/** One bar of a sash, in the leaf's own millimetres: x from the leaf's left edge, y from its bottom. */
export interface LeafBar {
  /** Which bar: the two uprights, the top rail, the bottom rail. */
  edge: 'left' | 'right' | 'top' | 'bottom';
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LeafSash {
  /** The bar width actually used on this leaf, mm. A small leaf gets a narrower bar, never a solid block of metal. */
  bar: number;
  /** The clear opening between the bars. The glass is larger than this by the rebate on each side. */
  opening: { x: number; y: number; w: number; h: number };
  /** The pane: the opening plus the rebate it is held by, so it tucks behind all four bars. */
  pane: { x: number; y: number; w: number; h: number };
  bars: LeafBar[];
  /** The grip groove, in the leaf's own millimetres, or null when the leaf is too short to hold one. */
  grip: { x: number; y: number; w: number; h: number } | null;
}

/**
 * The bars of one leaf.
 *
 * The bar narrows on a small leaf instead of the leaf becoming solid: a 300 mm drawer front with 50 mm bars all round
 * has a 200 mm face and reads as a metal slab, and a workshop cannot cut a mitre that tight anyway. Below the width
 * where a sash stops making sense the front is drawn as a plain panel by the caller.
 */
export function leafSash(w: number, h: number, s: AluminiumSection = ALU_SECTION): LeafSash {
  const room = Math.min(w, h);
  const bar = Math.max(20, Math.min(s.bar, room / 5));
  const opening = { x: bar, y: bar, w: Math.max(0, w - bar * 2), h: Math.max(0, h - bar * 2) };
  const pane = {
    x: Math.max(0, opening.x - s.rebate),
    y: Math.max(0, opening.y - s.rebate),
    w: Math.max(0, opening.w + s.rebate * 2),
    h: Math.max(0, opening.h + s.rebate * 2),
  };
  const bars: LeafBar[] = [
    { edge: 'left', x: 0, y: 0, w: bar, h },
    { edge: 'right', x: w - bar, y: 0, w: bar, h },
    { edge: 'bottom', x: bar, y: 0, w: Math.max(0, w - bar * 2), h: bar },
    { edge: 'top', x: bar, y: h - bar, w: Math.max(0, w - bar * 2), h: bar },
  ];
  // The grip is cut into the top rail, in the clear between the uprights: it is the top edge of the leaf you take
  // hold of, which is how a kitchen with no handles opens a door.
  const gripH = Math.min(s.grip.height, bar - 6);
  const grip = opening.w > bar && gripH > 0 && h > bar * 2
    ? { x: bar, y: h - bar + (bar - gripH) / 2, w: Math.max(0, w - bar * 2), h: gripH }
    : null;
  return { bar, opening, pane, bars, grip };
}

/**
 * The narrowest front that is a sash at all, mm.
 *
 * Below this the front is a solid infill: a 60 mm filler has no face to hold a pane, and the four bars round it were
 * coming out as a 40 mm «glass» leaf on the list. A filler is a filler, not a door.
 */
export const MIN_SASH_W = 150;

/** A mitred end: the two pieces meet on a 45° line, which is how a visible aluminium frame is joined. */
export const CUT_END_MITRE = 'قص ٤٥°';
/** A butt joint: square, straight through, and the rail sits between the uprights. */
export const CUT_END_BUTT = '٩٠° قص مباشر';

/** Which way the sash's corners are cut. */
export type FrameJoint = 'mitre45' | 'butt90';
/** The joint a project uses when it does not say: the trade's own, and the one whose mistake is recoverable. */
export const DEFAULT_FRAME_JOINT: FrameJoint = 'mitre45';
/** A pane is cut square to size. */
export const CUT_END_SQUARE = 'مستقيم';

/** The four things the list is made of, and the three sections it is printed in. */
export type CutPiece = 'قائمة' | 'عارضة' | 'زجاج' | 'بانل' | 'بروفايل';

/** One line of the cut list: a piece, how long it is cut, how many, and how its ends are cut. */
export interface CutRow {
  /** The clearance a glass pane was cut under, mm, when it has one: the sheet prints it beside the size. */
  clearanceMm?: number;
  /** The leaf the piece belongs to, as the sheet names it: the unit and the leaf's place in it. */
  label: string;
  /** Which piece: an upright, a rail, or the infill the two hold. */
  bar: CutPiece;
  /** The length to cut, mm. For an infill this is its height. */
  lengthMm: number;
  /** The infill's width, mm. Only infills carry it: a bar's width is the profile. */
  widthMm?: number;
  /**
   * The infill's own thickness, mm - the pane or the board. Only infills carry it, and it is the thickness the shop
   * glazes or builds with, handed in by the caller that holds the unit: a cut list that says «زجاج 846 × 495» without
   * «6 مم» leaves the one number the glazier needs off the page.
   */
  thicknessMm?: number;
  count: number;
  /** The cut at each end. A bar butts square; an infill is cut square. */
  endCut: string;
}

/**
 * The bars a front needs, ready to cut.
 *
 * This is the half of the drawing a workshop works from: the elevation says how wide the leaf is, the section says
 * what it is made of, and the list says how many pieces to cut and how long. The uprights run the full height of the
 * leaf; the rails butt between them, so they are the leaf's width less a bar at each end. Both ends are cut square
 * at 90°: his workshop butts its joints, it does not mitre them.
 *
 * A front too narrow to be a sash returns nothing at all, and the infill carries its own material: a solid front is
 * «بانل», never «زجاج».
 */
export function cutRows(
  leafW: number,
  leafH: number,
  label: string,
  s: AluminiumSection = ALU_SECTION,
  face: 'glass' | 'panel' = 'glass',
  /** The pane's or board's thickness, mm, from the unit that owns it. */
  thicknessMm?: number,
  /** How the corners are cut. Mitred, the rail runs the leaf's full width; butted, it sits between the uprights. */
  joint: FrameJoint = DEFAULT_FRAME_JOINT,
  /** The clearance a glass pane is cut under, mm per edge (so twice that off each dimension). A board takes none. */
  clearanceMm = 0,
  /** A bead that is a profile of its own is four more pieces per glass leaf; an integrated groove is none. */
  bead: 'integrated' | 'separate' = 'separate',
): CutRow[] {
  if (!(leafW >= MIN_SASH_W) || !(leafH > 0)) return [];
  const sash = leafSash(leafW, leafH, s);
  const mitre = joint === 'mitre45';
  // A mitred rail meets the upright in the corner, so it is cut to the leaf's own width; a butted rail stops a bar
  // short at each end. The upright is the leaf's height either way — the corner eats into the rail, not the stile.
  const rail = Math.max(0, mitre ? leafW : leafW - sash.bar * 2);
  const endCut = mitre ? CUT_END_MITRE : CUT_END_BUTT;
  const rows: CutRow[] = [
    { label, bar: 'قائمة', lengthMm: Math.round(leafH), count: 2, endCut },
    { label, bar: 'عارضة', lengthMm: Math.round(rail), count: 2, endCut },
  ];
  // The infill is cut to the REBATE, not to the opening: it runs behind the bars by the rebate on every side. This is
  // the first thing a workshop asks for, and it is the one size that cannot be measured off the elevation.
  if (sash.pane.w > 0 && sash.pane.h > 0) {
    // A pane is cut under the opening by the clearance the project keeps: glass that has to be pressed into a rebate is
    // glass that cracks, and a solid board takes no clearance at all. The list prints the number it cut to.
    // The clearance is per edge: 2 mm off each side takes 4 mm off each dimension.
    const clear = face === 'glass' ? Math.max(0, clearanceMm) * 2 : 0;
    rows.push({
      label,
      bar: face === 'glass' ? 'زجاج' : 'بانل',
      lengthMm: Math.round(sash.pane.h - clear),
      widthMm: Math.round(sash.pane.w - clear),
      ...(clear > 0 ? { clearanceMm } : {}),
      ...(thicknessMm && thicknessMm > 0 ? { thicknessMm } : {}),
      count: 1,
      endCut: CUT_END_SQUARE,
    });
  }
  // The glazing bead: four pieces round the opening when it is a profile of its own — two across, two up. A groove cut
  // in the frame carries none, and the list would be four pieces short of a fit if it assumed one or the other.
  if (face === 'glass' && bead === 'separate' && sash.pane.w > 0 && sash.pane.h > 0) {
    rows.push({ label, bar: 'بروفايل', lengthMm: Math.round(sash.pane.w), count: 2, endCut: CUT_END_MITRE });
    rows.push({ label, bar: 'بروفايل', lengthMm: Math.round(sash.pane.h), count: 2, endCut: CUT_END_MITRE });
  }
  return rows.filter((r) => r.lengthMm > 0);
}

/**
 * The length of the bar he buys, mm, for the «how many bars» line.
 *
 * It is an assumption and the sheet says so. 6000 mm is the common trade length in Egypt; the number is a note on the
 * page, never a cut order, and it changes nothing about the piece lengths above it.
 */
export const STANDARD_BAR_MM = 6000;
