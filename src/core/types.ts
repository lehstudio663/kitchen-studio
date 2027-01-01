import type { Vec } from './geometry';
import type { DrawerBoxId } from './drawerBoxes';

export type Layer = 'floor' | 'wall';
export type Category = 'base' | 'wall' | 'tall' | 'appliance';

/** The appliances he asked for by name, each placed on its own with its real dimensions. */
// The kinds a unit can be: the first six are the ones the catalogue builds, and the rest are recognised by name so a
// water cooler or an appliance column is never drawn as a cabinet.
export type ApplianceKind =
  | 'hood' | 'sink' | 'fridge' | 'washer' | 'cooker' | 'duct'
  | 'dishwasher' | 'heater' | 'microwave' | 'freezer' | 'cooler' | 'column';

/** Door or window sitting in wall `wall`, `along` mm from that wall's start point. */
export interface Opening {
  id: string;
  kind: 'door' | 'window';
  wall: number;
  along: number;
  width: number;
  /** Height of the bottom edge above the floor (0 for doors). */
  sill: number;
  /** Height of the top edge above the floor. */
  head: number;
  /** Doors only: which jamb carries the hinge, looking along the wall direction. */
  hinge?: 'start' | 'end';
  /** Doors only. */
  swing?: 'in' | 'out';
  /** The window's own aluminium frame, when it is not the app's default. A render reads this, not a guess. */
  frameColour?: string;
  /** Window bars: how many uprights divide the glass. 0 or absent means one pane. */
  mullions?: number;
  /** Window glass tint, so a render can make it clear, bronze or grey. */
  glassTint?: 'clear' | 'bronze' | 'grey';
}

/** Water, gas or electric supply point on a wall: the site measurement he takes on paper. */
export interface ServicePoint {
  id: string;
  kind: 'water' | 'gas' | 'electric';
  wall: number;
  /** Distance of the point from the wall's start corner, mm. */
  along: number;
  /** Height of the point above the floor, mm. */
  height: number;
  note?: string;
}

/** One front on a unit: a door leaf, a drawer, or a fixed panel, placed in mm from the unit's corner. */
export interface Front {
  kind: 'leaf' | 'drawer' | 'panel';
  /** Offset of the front's left edge from the unit's left edge, mm. */
  x: number;
  /** Offset of the front's bottom edge from the unit's bottom, mm. */
  y: number;
  width: number;
  height: number;
  /** Leaves and fixed panels: glass or a solid panel. Aluminium frame either way. */
  face?: DoorType;
  /** Leaves only: which edge the hinge is on. `top` is a flap: the leaf lifts up and out. */
  hinge?: 'left' | 'right' | 'top';
  /**
   * True when the side above is the drawing's own fallback (alternating left/right) rather than the designer's choice.
   * The sheet does not print hinge positions on an assumed side: a fitter who trusts one drills the wrong jamb.
   */
  hingeAssumed?: boolean;
  /** Leaves and drawers: a long bar handle, or none (push to open). */
  handle?: 'bar' | 'none';
}

interface UnitBase {
  id: string;
  name: string;
  category: Category;
  height: number;
  /** Height of the unit's bottom above the floor. Units with elevation >= 1000 are "wall layer". */
  elevation: number;
  /**
   * A separator panel standing beside an appliance, not a cabinet: its `width` is the panel thickness
   * (20 mm by default) and its depth and height follow the appliance it stands next to.
   */
  panel?: boolean;
  /** Which appliance this unit is: drives its plan symbol, its elevation front and its 3D body. */
  applianceKind?: ApplianceKind;
  /**
   * A washing machine's own type: a porthole on the front, or a lid on the top. Both exist in the same width and
   * height, so the type is the only thing that tells them apart — and a front-load drum on a top-load machine is
   * as wrong as an aluminium door on a washer. Front-load is the default: an older file has no field.
   */
  washerKind?: 'front' | 'top';
  /** Dedicated sink base. All values are optional on older projects; no automatic retrofit. */
  sinkUnit?: { bandHeight: number; colour: string };
  /**
   * The fixed strip across the top of a sink unit, above the doors: his sink unit is a 200 mm fixed section
   * round the pipe with two doors under it, and he builds every sink unit that way. `present: false` is a sink
   * with no strip. Omitted on an older file, the stored drawer band or the 200 mm standard is read instead.
   */
  sinkTop?: { present: boolean; height: number };
  /** Visible base strip contained inside the unit's existing total height. */
  plinth?: { height: number; colour: string };
  /** «بدون سوكلو»: an explicit switch. An absent plinth record means 80, so removing it has to be said out loud. */
  noPlinth?: boolean;
  /**
   * The carcass board this unit is built from, mm. Absent means 18 — the board the app builds everywhere — and a
   * workshop that builds a 25 mm box types 25 here and the section prints it. The number is the unit's, not a
   * constant on the sheet.
   */
  panelThickness?: number;
  /**
   * The pane's thickness this unit is glazed with, mm. Absent means `GLASS_MM` - the thickness the geometry builds
   * every glazed front with - so a project written before this field existed opens and prints exactly as it did, and a
   * shop that glazes with 8 mm types 8 here and the section, its label and the cut list all say 8.
   */
  glassThickness?: number;
  doors?: number;
  drawers?: number;
  shelves?: number;
  /**
   * How far this unit's leaves stand open, in degrees, 0-90. Absent means closed, so a file written before this
   * field existed opens exactly as it did. It is saved with the project: he closes a door, leaves, comes back, and
   * it is still closed. The SHEET and every export read the doors as closed whatever this says — the same project
   * has to produce the same pages every time, whatever anyone had open when they pressed export.
   */
  openAngle?: number;
  glass?: boolean;
  /**
   * An upper with one leaf across the whole front, hinged on the unit's top edge: it lifts up and out, and it
   * reads like a drawer front without being a drawer. Uppers only; ignored on a base or a sink unit.
   */
  flap?: boolean;
  /**
   * How a flap is held up. Left out is his own design: a lift-up flap with a pair of stays. `stay` is a single
   * Lift-Up Stay per leaf, `biFold` is a two-leaf flap that folds once as it rises. `HK` and `HL` are the two bi-fold
   * mechanisms the Just Top study prints — same two-leaf flap, each with its own width range and catalogue code. The
   * accessory is named on the hardware line, so the workshop orders what the drawing shows.
   */
  flapMechanism?: 'lift' | 'stay' | 'biFold' | 'HK' | 'HL';
  /**
   * This unit's own face colour. Absent means «زي الطبقة»: the unit takes the base or wall finish, and changing that
   * finish changes it too. Set, the unit keeps its own colour and a change to the layer leaves it alone.
   */
  colour?: string;
  /** This unit's own frame colour, for a leaf whose frame is not the aluminium finish. Absent means the finish. */
  frameColour?: string;
  /**
   * The glass display row above a wall unit, mm tall: a black aluminium frame, dark glass, an LED strip at its top. It
   * sits ON TOP of the cabinet, not instead of it. His own proportions: display 350-400, box 150-200.
   */
  displayRow?: { heightMm: number; led: boolean };
  /** The thin closed box above the display row, mm tall. */
  topBox?: { heightMm: number };
  /** Stone all the way up the wall over this unit, to the wall cabinets above it (or the ceiling when there are
   *  none) — «رخام طالع على الحيطة», which his kitchens have instead of tiles behind a run. */
  stoneSplash?: boolean;
  /** An open bay with no front: shelves and a warm LED inside, the way a niche is built between two cabinets. */
  niche?: boolean;
  /**
   * A fridge built into the run: a ventilation grille at the top of the housing and a small door above it, so the
   * appliance breathes and the run still closes to the ceiling the way a joined-up kitchen does.
   */
  integration?: { grille: boolean; topDoor: boolean };
  /**
   * Which hood: `wall` is the standard canopy with a chimney up to the ceiling; `ceiling` is the pull-down «شفاط سحاب»
   * built into the bottom of the wall cabinet, with no chimney and a glass lip that drops down over the hob.
   */
  hoodKind?: 'wall' | 'ceiling';
  /**
   * The vegetable baskets: three wire baskets that pull out, and the bay can be left OPEN — no door — with a mesh
   * panel on the side. His own kitchens have both: with a front, and open beside the run.
   */
  baskets?: { count: number; open: boolean };
  /** A tall unit as an open shelf column: no front, shelves all the way up — a pantry he can see into. */
  openShelves?: boolean;
  /** A utensil rail on the wall under a wall unit: one bar, 20 mm off the wall, that the tools hang from. */
  rail?: boolean;
  /**
   * The handle. `integrated` is the black profile he pointed at in the delivered kitchens: a strip across the WHOLE
   * leaf width on the top edge of a base front and the bottom edge of a wall front, part of the leaf and not a bar
   * screwed in the middle. The kitchen then reads as having no handles at all, which is the look he asked for.
   */
  handleStyle?: 'none' | 'integrated' | 'bar';
  /** A bar handle's colour, when `handleStyle` is `bar`: copper, silver or black, as the delivered kitchens show. */
  barColour?: string;
  /** Face of the door leaves. `glass` implies a frame around a glass panel; the frame is not a separate part. */
  doorType?: DoorType;
  /** Face per leaf, left to right, when the leaves differ. Falls back to `doorType` for every leaf. */
  leafTypes?: DoorType[];
  /** Number of door leaves on the front. Defaults to `doors` when that is set. */
  leaves?: number;
  /** Explicit leaf widths in mm (they must add up to the clear front width). Omitted = equal split. */
  leafWidths?: number[];
  /**
   * The hinge side of each leaf, in the order the leaves are drawn. Unset means the pair default: the first leaf on the
   * left edge and the second on the right, which is how two doors on one cabinet are hung. His own kitchen carries the
   * choice per leaf, so the workshop reads it off the unit instead of guessing.
   */
  leafHinges?: Array<'left' | 'right' | null>;
  /** Where the drawer bank sits in the front. Defaults to `top`. */
  drawerAt?: 'top' | 'bottom';
  /**
   * What carries the drawers — the study's own box systems: a Blum TANDEMBOX Antaro 350 or 400, an inner 500, or the
   * 45 cm Egyptian slide. Absent means the app's plain «مجرى درج» line, which is what every file written before this
   * says, so nothing changes for a project that never picked one.
   */
  drawerBox?: DrawerBoxId;
  /** Height of each drawer front in mm, bottom drawer first. Omitted = the bank is split equally. */
  drawerHeights?: number[];
  /**
   * Explicit front layout. When present it is the truth for the elevations, the sheet and (later) the 3D;
   * the older doors/leaves/drawers fields stay readable so old projects open unchanged.
   */
  fronts?: Front[];
  /**
   * A pull-out box that carries an appliance — «الترولي». The front is one full-height drawer, and the box comes
   * out with what is inside it, so the unit is a box that opens like a drawer, not an open shelf. Absent on every
   * ordinary unit.
   */
  pullout?: { appliance?: 'none' | 'generic' | ApplianceKind };
}

export type DoorType = 'panel' | 'glass';

/** Rectangular unit standing against a wall: [along, along+width] x [0, depth] in wall coordinates. */
/** A rounded end of a straight unit: 0 or absent means square, which is every unit written before this. */
export interface UnitEndRadius {
  start?: number;
  end?: number;
}

export interface StraightUnit extends UnitBase {
  shape: 'straight';
  /** Rounded ends of the run, in mm, each capped at half the unit's width. Absent = square. */
  endRadius?: UnitEndRadius;
  wall: number;
  along: number;
  width: number;
  depth: number;
}

/**
 * Chamfered ("135 degree") corner unit in the 90-degree room corner at polygon vertex `vertex`.
 * Pentagon in the corner frame (x along wall `vertex`, y along the previous wall):
 *   (0,0) (legA,0) (legA,depthA) (depthB,legB) (0,legB)
 * legA = length it consumes along wall `vertex`, legB = along the previous wall.
 * depthA/depthB = depth of the neighbouring runs (the chamfer joins their fronts).
 */
/**
 * The mechanism a corner cabinet is built with: how its door opens and what sits behind it.
 * The motion, the grip position and the inside come from `core/corner`; this is only the name of the choice.
 */
export type CornerMech = 'fold' | 'diagonal' | 'carousel' | 'lemans' | 'magic' | 'drawers';

export interface CornerUnit extends UnitBase {
  shape: 'corner';
  /**
   * Which corner piece: `chamfer135` (default) is the chamfered pentagon; `lFold` is the L body with two
   * leaves joined by a hinge at the corner so one handle opens both.
   */
  cornerKind?: 'chamfer135' | 'lFold';
  vertex: number;
  legA: number;
  legB: number;
  depthA: number;
  depthB: number;
  /** The mechanism it is built with. Absent: the default for this body and layer (see core/corner). */
  mech?: CornerMech;
  /** Which leaf hangs on the carcass hinge (fold), or which leg carries the only door (blind corner). */
  doorSide?: 'A' | 'B';
  /** Single doors: hinged at the corner side, or at the far end of the leg. */
  hinge?: 'corner' | 'end';
}

/**
 * Unit standing anywhere in the room (island, bar, peninsula). Its own position in room millimetres and its
 * own rotation: `pos` is the centre of the footprint, `rot` degrees clockwise on screen, `width` along the
 * rotated x axis and `depth` along the rotated y axis.
 */
export interface FreeUnit extends UnitBase {
  shape: 'free';
  pos: Vec;
  rot: number;
  width: number;
  depth: number;
}

export type Unit = StraightUnit | CornerUnit | FreeUnit;

export interface Span {
  wall: number;
  from: number;
  to: number;
}

/** The single source of truth. 2D, 3D, elevations, exports and checks all read this. */
/** Fill and fit settings the user can change. Defaults keep the old behaviour except where the spec says otherwise. */
export interface ProjectSettings {
  /** Clearance kept between a window edge and the units beside it, mm. */
  windowClearance: number;
  /** A leftover narrower than this is never a unit; it is a filler panel with its own width, mm. */
  minUnitWidth: number;
  /**
   * `high` adds the floor reflector - one more full scene pass at 256x256. It is the biggest thing left in the frame
   * and it is also the only thing here that costs a second render, so it is a choice the device makes, not a default:
   * on a phone the app runs `normal`.
   */
  quality?: 'normal' | 'high';
  /**
   * How the sash's corners are cut: a mitre at 45° (the trade's joint, and the default), or a butt joint at 90°.
   *
   * It decides a rail's length: mitred, the rail runs the leaf's full width and meets the upright in the corner;
   * butted, it sits between the uprights and is a bar shorter at each end. On a 296 mm leaf with a 50 mm bar that is
   * 100 mm on every rail — 13.8 m of bar across the owner's kitchen. The long piece can be cut down; the short one
   * sends the fitter back to the shop, so 45° is the default and a shop that butts says so here.
   */
  frameJoint?: 'mitre45' | 'butt90';
  /**
   * The blocking rules the owner has decided to export past, and when he decided it.
   *
   * A blocking rule is a rule the sheet refuses to print past on its own; an entry here is the owner saying «أعرف،
   * وصدّر». It is saved with the project so the decision survives a reload, and it is what the page mark is reporting
   * on every page of the set.
   */
  overrides?: Array<{ rule: number; at: string }>;
  /**
   * The stock length the bars are bought in, mm.
   *
   * Absent means nobody has chosen it: the cut list prints the trade length as an assumption («فرض ٦٠٠٠ مم، مش أمر
   * شراء») and the page says on its own that it cannot be built from until the number is his. A length that moves a
   * purchase order is not a value the app may pick for him and print as if he had.
   */
  barMm?: number;
  /**
   * The clearance a glass pane is cut under, mm off each dimension, so it can move in the rebate without loading it.
   * Zero is the app's old behaviour and a pane cut to the opening: glass that has to be pressed in is glass that
   * cracks, and a pane cut 2 mm small is a pane the fitter can set. The sheet prints the clearance beside the size,
   * because it is the difference between the number on the list and the number he measures.
   */
  glassClearancePerEdgeMm?: number;
  /**
   * What holds the pane: nothing but the frame's own groove and rubber, or a press bead that is a profile of its own.
   *
   * It decides two things at once, which is why it is one field: the bead rows on the cut list, and the order the leaf
   * is assembled in — without a bead the pane goes in before the fourth side is closed; with one, the frame is closed
   * first and the pane, the packers and the bead go in after. It is the retention that decides that order, not the
   * corner joint: 45° or 90° changes nothing about how the glass is held.
   *
   * Closed by default. The Egyptian catalogues the committee opened (Sara Gamal, pages 21-22: IF 133, 134, 140, 146,
   * 147) draw frame and bead as two codes with their own weights, and a published kitchen maker fixes the glass with
   * rubber inside the profile. Both systems are in the market, so the app says on the list that the bead is not
   * counted, and the shop that presses one turns it on.
   */
  glassRetention?: 'none' | 'pressBead';
}

export const DEFAULT_SETTINGS: ProjectSettings = { windowClearance: 0, minUnitWidth: 200, quality: 'normal', frameJoint: 'mitre45', glassClearancePerEdgeMm: 2, glassRetention: 'none' };

/**
 * A pillar standing in the room, mm in the room's own coordinates.
 *
 * Kitchens are measured round what is already built, and a column is the thing that eats the run: it takes the wall
 * a unit would have stood on, and a drawing without it is a drawing the workshop builds into a pillar. It is drawn
 * hatched like the wall, so it reads as structure and not as a cabinet.
 */
export interface Column {
  id: string;
  /** Centre of the pillar, in the room's own millimetres. */
  x: number;
  y: number;
  /** Section: across and deep, mm. */
  w: number;
  d: number;
  /** Turn about its centre, degrees clockwise on screen. A square pillar turned 45° is the common case. */
  rot?: number;
}

export interface Project {
  schemaVersion: number;
  /** Drawing revision, shown in the title block of every sheet. Absent means the first issue, «أ». */
  revision?: string;
  /** Who the kitchen is for. Printed in the title block: two sheets for two clients look identical without it. */
  client?: string;
  /** Base run and upper run finishes; absent means today's colours (see core/finish). */
  finishes?: import('./finish').Finishes;
  id: string;
  name: string;
  ceilingHeight: number;
  wallThickness: number;
  /** CLEAR interior polygon in mm, clockwise on screen. Wall i runs room[i] -> room[i+1]. */
  room: Vec[];
  /** Pillars standing in the room. Absent in old files: none. */
  columns?: Column[];
  openings: Opening[];
  units: Unit[];
  settings?: ProjectSettings;
  /** The marble on the base run. Absent in old files: the default slab is used then. */
  worktop?: { thickness: number; frontOverhang: number; sideOverhang: number; edge?: 'round' | 'square' };
  /** Water, gas and electric points. Absent in old files: none placed. */
  points?: ServicePoint[];
}
