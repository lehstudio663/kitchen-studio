import type { Project } from '../core/types';
import type { Scene } from './scene';
import { worktopSlabs } from '../core/worktop';

/**
 * What the 3D view keys its work off. Both helpers exist because the view had two silent bugs (ChatGPT,
 * panel round 1): the camera framing effect depended only on the room's bounds, so moving the kitchen inside
 * an unchanged room left the camera looking at where it used to be; and the mesh clean-up step knew only about
 * boxes, so every corner extrusion and every worktop slab was destroyed and rebuilt on every scene update,
 * including a plain selection change.
 */

/** A signature of where the kitchen actually stands: any unit that moves, resizes or disappears changes it. */
export function framingKey(data: Scene): string {
  const boxes = data.boxes
    .filter((b) => b.kind === 'unit' || b.kind === 'corner')
    .map((b) => `${b.id}:${Math.round(b.min.x)}:${Math.round(b.min.y)}:${Math.round(b.max.x)}:${Math.round(b.max.y)}:${Math.round(b.min.z)}:${Math.round(b.max.z)}`)
    .sort()
    .join('|');
  const polys = data.polygons
    .map((p) => `${p.id}:${Math.round(p.z0)}:${Math.round(p.z1)}`)
    .sort()
    .join('|');
  return `${boxes}#${polys}`;
}

/** The mesh ids the scene owns outside `boxes`: corner extrusions and the marble slabs. */
export function sceneKeepIds(data: Scene, p: Project): Set<string> {
  const keep = new Set<string>();
  for (const poly of data.polygons) keep.add(poly.id);
  for (const slab of worktopSlabs(p)) keep.add(`worktop-${slab.unitId}`);
  return keep;
}
