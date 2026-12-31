import type { Vec } from './geometry';

/**
 * Drawing the room by hand, the way the owner asked for it: «أنا اللي أحط الجدران بتاعته… زي كيتشن درو».
 *
 * The room is a list of corners, so drawing it is one operation repeated: a tap puts a corner, and the wall is the line
 * between the corner before it and this one. Everything here is pure - the maths of where a tap lands - so the answer to
 * "did the wall come out square" is a test, not a screenshot.
 */

/** How far off square a tap may be and still be taken as square. Eight degrees at 3000 mm is 400 mm, which nobody means. */
export const SQUARE_TOL_DEG = 8;

/** The grid a tap lands on when it is not square: 10 mm, the number a workshop cuts to. */
export const GRID_MM = 10;

export interface DrawOpts {
  /** Snap the wall square to the one before it. The owner's default, and switchable, because a splayed room exists. */
  square: boolean;
  /** The grid a free tap lands on. */
  gridMm: number;
}

export const DRAW_DEFAULTS: DrawOpts = { square: true, gridMm: GRID_MM };

const onGrid = (v: number, gridMm: number): number => Math.round(v / gridMm) * gridMm;

/**
 * Where a tap lands.
 *
 * Two rules, in this order: if the run from the previous corner is within `SQUARE_TOL_DEG` of an axis, the tap is taken
 * as square and the off-axis coordinate is pinned to the previous corner - that is the 90° the owner asked for, and it
 * is what makes a room of right angles possible to draw with a finger. Anything else lands on the grid.
 *
 * The first corner has nothing to be square to, so it only lands on the grid.
 */
export function snapDrawPoint(prev: Vec | null, at: Vec, opts: DrawOpts = DRAW_DEFAULTS): Vec {
  const grid = opts.gridMm > 0 ? opts.gridMm : GRID_MM;
  if (!prev) return { x: onGrid(at.x, grid), y: onGrid(at.y, grid) };
  const dx = at.x - prev.x, dy = at.y - prev.y;
  if (Math.hypot(dx, dy) < grid) return { ...prev };
  if (opts.square) {
    const deg = (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI; // 0 (along x) .. 90 (along y)
    const off = Math.min(deg, 90 - deg);
    if (off <= SQUARE_TOL_DEG) {
      return Math.abs(dx) >= Math.abs(dy)
        ? { x: onGrid(at.x, grid), y: prev.y }
        : { x: prev.x, y: onGrid(at.y, grid) };
    }
  }
  return { x: onGrid(at.x, grid), y: onGrid(at.y, grid) };
}

/** A corner added to the outline. A tap that lands on the corner before it is not a wall, so it adds nothing. */
export function addCorner(room: Vec[], at: Vec, opts: DrawOpts = DRAW_DEFAULTS): Vec[] {
  const last = room.length ? room[room.length - 1]! : null;
  const p = snapDrawPoint(last, at, opts);
  if (last && Math.hypot(p.x - last.x, p.y - last.y) < (opts.gridMm || GRID_MM)) return room;
  return [...room, p];
}

/**
 * Whether this tap closes the outline.
 *
 * The closing tap lands ON the first corner, and a finger cannot hit a point: the tolerance is in paper millimetres, so
 * the caller passes what a finger is worth at the current zoom (`14 * mmPerPx`, the same number the unit drag uses).
 */
export function closesOn(room: Vec[], at: Vec, tolMm: number): boolean {
  if (room.length < 3) return false;
  const a = room[0]!;
  return Math.hypot(at.x - a.x, at.y - a.y) <= tolMm;
}

/** The length of the wall a corner just made, in whole millimetres: the number the drawing prints on it. */
export function wallLength(room: Vec[]): number {
  if (room.length < 2) return 0;
  const a = room[room.length - 2]!, b = room[room.length - 1]!;
  return Math.round(Math.hypot(b.x - a.x, b.y - a.y));
}

/**
 * The wall the corner just made, set to a length the owner typed.
 *
 * The last corner moves along the wall's own direction, so the wall before it keeps its angle: a 90° room stays a 90°
 * room when the owner types 3000 instead of the 2968 his finger landed on. The corner is the only thing that moves.
 */
export function setLastWallLength(room: Vec[], lenMm: number): Vec[] {
  if (room.length < 2 || !(lenMm > 0)) return room;
  const a = room[room.length - 2]!, b = room[room.length - 1]!;
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return room;
  const k = lenMm / d;
  return [...room.slice(0, -1), { x: Math.round(a.x + dx * k), y: Math.round(a.y + dy * k) }];
}
