import type { Vec } from './geometry';

export type Layer = 'floor' | 'wall';
export type Category = 'base' | 'wall' | 'tall' | 'appliance';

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
  doors?: number;
  drawers?: number;
  shelves?: number;
  glass?: boolean;
  /** Face of the door leaves. `glass` implies a frame around a glass panel; the frame is not a separate part. */
  doorType?: DoorType;
  /** Face per leaf, left to right, when the leaves differ. Falls back to `doorType` for every leaf. */
  leafTypes?: DoorType[];
  /** Number of door leaves on the front. Defaults to `doors` when that is set. */
  leaves?: number;
  /** Explicit leaf widths in mm (they must add up to the clear front width). Omitted = equal split. */
  leafWidths?: number[];
  /** Where the drawer bank sits in the front. Defaults to `top`. */
  drawerAt?: 'top' | 'bottom';
  /** Height of each drawer front in mm, bottom drawer first. Omitted = the bank is split equally. */
  drawerHeights?: number[];
}

export type DoorType = 'panel' | 'glass';

/** Rectangular unit standing against a wall: [along, along+width] x [0, depth] in wall coordinates. */
export interface StraightUnit extends UnitBase {
  shape: 'straight';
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
}

export const DEFAULT_SETTINGS: ProjectSettings = { windowClearance: 0, minUnitWidth: 100 };

export interface Project {
  schemaVersion: number;
  id: string;
  name: string;
  ceilingHeight: number;
  wallThickness: number;
  /** CLEAR interior polygon in mm, clockwise on screen. Wall i runs room[i] -> room[i+1]. */
  room: Vec[];
  openings: Opening[];
  units: Unit[];
  settings?: ProjectSettings;
}
