import { snapDrawPoint } from '../core/roomDraw';
import {
  MAX_WALL_MM, MIN_WALL_MM, axisDegFrom, closeOutline, normaliseDeg, parseLengthMm, wallEnd,
} from '../core/wallEntry';
import type { Vec } from '../core/geometry';
import { replaceRoom } from '../model/commands';
import type { Store } from './store';

/**
 * The actions of drawing a room by hand, on their own, so the plan and the keypad cannot disagree about what a tap or a
 * button means — and so the sequence «point, length, direction, corner» can be run without a screen.
 *
 * Every wall this file commits has an exact axis direction and a whole-millimetre length. That is the contract the
 * owner asked for in his own words: «الخط ونازل بزاوية ٩٠ طالع بزاوية ٩٠».
 */

/** Start drawing: nothing placed yet, and the keypad is up waiting for the first point. */
export function startDraw(store: Store): void {
  store.setUi({ drawRoom: [], drawWall: { dirDeg: 0, text: '', unit: 'm' }, message: '', selWall: null, selUnit: null, selOpening: null });
}

/** Leave drawing mode without touching the room. */
export function cancelDraw(store: Store): void {
  store.setUi({ drawRoom: null, drawWall: null, message: '' });
}

/** The first tap: the corner the room starts from, on the drawing's 10 mm grid. */
export function placeFirstCorner(store: Store, at: Vec): void {
  const p = snapDrawPoint(null, at);
  store.setUi({ drawRoom: [p], drawWall: { dirDeg: 0, text: '', unit: 'm' }, message: '' });
}

/** Whether the keypad holds a length that can become a wall. */
export function canCommit(store: Store): boolean {
  const wall = store.ui.drawWall;
  const corners = store.ui.drawRoom;
  if (!wall || !corners || corners.length === 0) return false;
  const mm = parseLengthMm(wall.text, wall.unit);
  return mm !== null && mm >= MIN_WALL_MM && mm <= MAX_WALL_MM;
}

/**
 * Commit the wall the keypad holds: the corner moves to exactly `length` in exactly `dirDeg`.
 *
 * The next wall turns a square corner from this one, because that is the room he is drawing: a wall that goes a
 * different way is one tap on the arrows, and a wall that is not square is a typed angle.
 */
export function commitWall(store: Store): boolean {
  const corners = store.ui.drawRoom;
  const wall = store.ui.drawWall;
  if (!corners || !wall || corners.length === 0) return false;
  const mm = parseLengthMm(wall.text, wall.unit);
  if (mm === null || mm < MIN_WALL_MM || mm > MAX_WALL_MM) return false;
  const from = corners[corners.length - 1]!;
  const to = wallEnd(from, wall.dirDeg, mm);
  if (to.x === from.x && to.y === from.y) return false;
  store.setUi({
    drawRoom: [...corners, to],
    drawWall: { dirDeg: normaliseDeg(wall.dirDeg + 90), text: '', unit: wall.unit },
    message: '',
  });
  return true;
}

/**
 * A tap on the plan while drawing.
 *
 * With nothing placed it is the first corner. With a length typed it commits that wall in the tapped direction, which is
 * how a room gets drawn quickly: point, number, tap. With nothing typed it only picks the direction, and the keypad
 * waits for the number. Either way the direction is one of the four exact axes — a tap cannot make a wall slant.
 */
export function tapPlan(store: Store, at: Vec): void {
  const corners = store.ui.drawRoom;
  if (!corners) return;
  if (corners.length === 0) { placeFirstCorner(store, at); return; }
  const wall = store.ui.drawWall ?? { dirDeg: 0, text: '', unit: 'm' as const };
  const last = corners[corners.length - 1]!;
  store.setUi({ drawWall: { ...wall, dirDeg: axisDegFrom(last, at) } });
  if (canCommit(store)) commitWall(store);
}

/** Take the last corner off, keeping the keypad up so he can type the wall again. */
export function undoCorner(store: Store): void {
  const corners = store.ui.drawRoom ?? [];
  const kept = corners.slice(0, -1);
  store.setUi({ drawRoom: kept, drawWall: { dirDeg: 0, text: '', unit: store.ui.drawWall?.unit ?? 'm' }, message: '' });
}

/**
 * Close the outline and make it the room.
 *
 * A length already typed is committed first, so the wall he has just entered is part of the room he closes. Three
 * square corners are completed into a rectangle; any other shape closes from the last corner back to the first.
 */
export function closeRoom(store: Store): boolean {
  if (canCommit(store)) commitWall(store);
  const corners = store.ui.drawRoom ?? [];
  const closed = closeOutline(corners);
  if (!closed) return false;
  store.apply(replaceRoom(closed));
  store.setUi({ drawRoom: null, drawWall: null, message: '' });
  return true;
}
