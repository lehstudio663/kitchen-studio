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
  doors?: number;
  drawers?: number;
  shelves?: number;
  glass?: boolean;
}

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
  vertex: number;
  legA: number;
  legB: number;
  depthA: number;
  depthB: number;
}

export type Unit = StraightUnit | CornerUnit;

export interface Span {
  wall: number;
  from: number;
  to: number;
}

/** The single source of truth. 2D, 3D, elevations, exports and checks all read this. */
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
}
