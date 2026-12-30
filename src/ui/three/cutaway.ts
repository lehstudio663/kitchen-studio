/* Which walls and units the camera is behind: the cutaway that lets a view see into the room instead of at the
 * back of the wall it stands behind, and the plan tests it is built from. Moved out of `ThreeView.tsx` unchanged. */
import * as THREE from 'three';
import { mm } from '../../render3d/units';
import { ViewPreset, planZ } from './presets';
/**
 * Which boxes a preset draws. Exported so a test can hold the rule: looking down into the room (from above or
 * from the corner) must not draw the ceiling, because a roof slab over an open box reads as broken geometry
 * and, in the corner preset, hid the whole kitchen behind a pale panel.
 */
/**
 * In the corner preset the camera stands outside the room looking down in. The two walls between it and the
 * kitchen are drawn at full height, and the near one filled the bottom of the frame as a pale slab that read as
 * a floor lying outside the building (his worst note on 08). Cut away the walls the camera is behind, the way a
 * dollhouse is cut: the same room, minus the panel you are looking through.
 */
export function isNearWall(centre: { x: number; y: number }, roomMid: { x: number; y: number }, cam: { x: number; z: number }): boolean {
  const vx = centre.x - roomMid.x, vy = centre.y - roomMid.y;
  return vx * (cam.x - roomMid.x) + vy * (cam.z - roomMid.y) > 0;
}

export function makeCutaway(
  data: { bounds: { minX: number; maxX: number; minY: number; maxY: number } },
  preset: ViewPreset,
  cam: { x: number; z: number } | undefined,
  /** A straight elevation stands outside the room, so the wall it looks through has to go as well as the corner's. */
  throughNearWall = false,
): (xMm: number, yMm: number) => boolean {
  const mid = { x: mm((data.bounds.minX + data.bounds.maxX) / 2), y: planZ((data.bounds.minY + data.bounds.maxY) / 2) };
  // The corner preset is no longer in this list. It used to cut every wall behind the camera by plan position, and
  // standing 0.35 m off the corner it cut the two walls beside the lens: the room lost its own enclosure and the
  // background showed through a third of the default frame. A wall is cut by `wallCull`, which asks whether the
  // camera is actually outside it — inside the room, none of them is.
  return (xMm, yMm) => (preset === 'paper' || throughNearWall) && !!cam
    && isNearWall({ x: mm(xMm), y: planZ(yMm) }, mid, cam);
}

/**
 * The point that decides whether a fitting's wall is cut away. A window frame stands 22 mm INSIDE its wall and the
 * tile band 3 mm, so testing the fitting itself asks the room's middle which side it is on and the answer comes from
 * its place ALONG the wall, not from the wall: on wall 0 the frame's centre is 100 mm off the middle, and the corner
 * camera stood on the other side of that 100 mm. The wall's own slab is tested 300 mm out, so a fitting is tested
 * where its wall is — pushed straight out from the room's middle.
 */
export function outwardPoint(xMm: number, yMm: number, midX: number, midY: number, byMm = 300): { x: number; y: number } {
  const vx = xMm - midX, vy = yMm - midY;
  const len = Math.hypot(vx, vy) || 1;
  return { x: xMm + (vx / len) * byMm, y: yMm + (vy / len) * byMm };
}

/**
 * Polygons that belong to a WALL, not to a unit: a window frame, its sill, the wall's own cladding. The cutaway was
 * written against boxes and unit ids, so these left it and stayed standing — with the wall gone, the frame hung in
 * the air in the corner view, and so did the tile band. Anything wall-bound is tested at its own plan centre.
 */
export function wallBoundPoly(poly: { kind: string; layer?: 'floor' | 'wall'; unitId?: string }): boolean {
  if (poly.unitId) return false;
  // By KIND, never by layer: an appliance's own parts are pushed as `kind: 'unit'` and they inherit the layer of the
  // unit they belong to, so a hood on the wall layer was read as part of the wall and cut away with it — the canopy,
  // its lip and the chimney all vanished and the hood came back as a plain box.
  if (poly.kind === 'unit' || poly.kind === 'floor') return false;
  return poly.kind === 'wall' || poly.kind === 'frame' || poly.kind === 'sill' || poly.kind === 'opening';
}

/**
 * Whether this unit's meshes are hidden for this camera.
 *
 * It has to be answerable both ways: a unit hidden because the camera stood behind it must come back the moment the
 * camera moves, and inside the room nothing is culled. It used to be a one-way `visible = false` with no way back,
 * so a camera he turned left units erased for the rest of the session — «في وحدات ممسوحة».
 */
export function unitCulled(
  unit: { centre: THREE.Vector3; outward: THREE.Vector3 },
  camera: THREE.Vector3,
  insideRoom: boolean,
): boolean {
  if (insideRoom) return false;
  return unit.outward.dot(new THREE.Vector3().subVectors(camera, unit.centre)) > 0.15;
}
