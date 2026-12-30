import type { Project } from '../core/types';

/**
 * What a picture of the kitchen was taken of.
 *
 * The sheet's engineering page is a frame the 3D view drew, and a frame is only true of the model it was drawn from.
 * `splashGeoSig` in the view is not this: it is one mesh's geometry signature (the splash band's extent, height and
 * holes), there to rebuild that band when its shape changes. It says nothing about the kitchen, so it cannot tell a
 * stored frame from a stale one.
 *
 * This is the whole model, minus the fields that change without changing the picture: a rename or a new revision
 * number must not throw away a good frame, and moving one cabinet 10 mm must.
 */
export function sceneSig(p: Project): string {
  const seen = new Set<string>(['name', 'client', 'revision', 'updatedAt', 'updated', 'createdAt']);
  const canon = JSON.stringify(p, (k, v) => (seen.has(k) ? undefined : v));
  // FNV-1a over the canonical string: a short, stable digest. It is compared, never stored on the sheet.
  let h = 0x811c9dc5;
  for (let i = 0; i < canon.length; i += 1) {
    h ^= canon.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
