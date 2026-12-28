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

/** One line of the cut list: a bar, how long it is cut, how many, and how its ends are cut. */
export interface CutRow {
  /** The leaf the bar belongs to, as the sheet names it: the unit's number and the leaf's place in it. */
  label: string;
  /** Which piece: an upright, a rail, or the pane the two hold. */
  bar: 'قائمة' | 'عارضة' | 'زجاج';
  /** The length to cut, mm. For a pane this is its height. */
  lengthMm: number;
  /** The pane's width, mm. Only panes carry it: a bar's width is the profile. */
  widthMm?: number;
  count: number;
  /** The cut at each end. A mitred sash is cut at 45° at every corner; a pane is cut square. */
  endCut: string;
}

/**
 * The bars a front needs, ready to cut.
 *
 * This is the half of the drawing a workshop actually works from: the elevation says how wide the leaf is, the
 * section says what it is made of, and the cut list says how many pieces to cut and how long. The uprights run the
 * full height of the leaf; the rails fit between them, so they are the leaf's width less a bar at each end. Both are
 * mitred at 45° at every corner, which is the only way four bars close on a sash.
 */
export function cutRows(leafW: number, leafH: number, label: string, s: AluminiumSection = ALU_SECTION): CutRow[] {
  const sash = leafSash(leafW, leafH, s);
  const rail = Math.max(0, leafW - sash.bar * 2);
  const rows: CutRow[] = [
    { label, bar: 'قائمة', lengthMm: Math.round(leafH), count: 2, endCut: '45°/45°' },
    { label, bar: 'عارضة', lengthMm: Math.round(rail), count: 2, endCut: '45°/45°' },
  ];
  // The pane is cut to the REBATE, not to the opening: it runs behind the bars by the rebate on every side. This is
  // the first thing a workshop asks for, and it is the one size that cannot be measured off the elevation.
  if (sash.pane.w > 0 && sash.pane.h > 0) {
    rows.push({ label, bar: 'زجاج', lengthMm: Math.round(sash.pane.h), widthMm: Math.round(sash.pane.w), count: 1, endCut: 'مستقيم' });
  }
  return rows.filter((r) => r.lengthMm > 0);
}
