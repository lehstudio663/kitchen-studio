/* The 3D tab's own state: where the camera stands and which display modes are on.
 *
 * It lives here, not inside `App.tsx`, because two of the owner's rulings are statements about this object and not
 * about a button: «السقف مقفول افتراضي في العرض الهندسي» and «زرار «لقطة كاملة» يرجّع الكاميرا للـfit في أي وقت». A rule
 * that only exists as an `onClick` cannot be held by a test, and both of these were reported wrong once already.
 */
import type { ViewPreset } from './ThreeView';

export type SwingMode = 'closed' | 'all' | 'one';

export interface View3d {
  preset: ViewPreset;
  /** Bumped to make the view take its preset again, even when the preset itself has not changed. */
  signal: number;
  ceiling: boolean;
  walls: boolean;
  technical: boolean;
  flat: boolean;
  swing: SwingMode;
  transparent: boolean;
}

/**
 * The app opens on the sheet's engineering drawing, and a drawing is read from above: the slab is off, so it is not
 * laid over the picture. `paper` stands outside the room's own box and fits all of it, which is the one framing that
 * is a drawing of a room rather than a photograph of a corner.
 */
export const DEFAULT_VIEW_3D: View3d = {
  preset: 'paper', signal: 0, ceiling: false, walls: true, technical: true, flat: false, swing: 'closed', transparent: false,
};

/**
 * The tab has exactly two display modes, and they are exclusive: the drawing and a colouring of the same geometry.
 * There is no third state — the lit render is not a mode of this tab at all. It is built on demand for the sheet's
 * perspective page and torn down after it, so the phone never pays for lights, a shadow map or a Standard material
 * while he is turning a kitchen. «الرندر ده هيتعمل على تصدير» — the render is made at export, on a machine that can.
 *
 * The ceiling comes off with the technical view and comes back with the lit one. A lit room with the slab hidden is
 * an open box lit from a surface nobody can see, which is the defect the switch was turned on to fix; a technical
 * drawing with the slab drawn is a lid over the whole picture. «مقفول افتراضي في العرض الهندسي» is about the drawing,
 * so the drawing is the one that decides.
 */
export function withTechnical(v: View3d, on: boolean): View3d {
  return { ...v, technical: on, flat: !on, ceiling: !on };
}

/**
 * Flat colour is the second mode: the same geometry, no light at all, and never on top of the technical drawing.
 * The ceiling is left exactly as it was: it is a surface like any other in this mode, and only the drawing rules it out.
 */
export function withFlat(v: View3d, on: boolean): View3d {
  return { ...v, flat: on, technical: !on, ceiling: on ? v.ceiling : false };
}

/**
 * «لقطة كاملة»: the fit, from anywhere, at any time.
 *
 * It is the `paper` preset AND a bumped signal, because the camera only re-takes a preset when the signal changes.
 * Without the bump, a kitchen he had orbited, panned or pinched away would stay off the frame while the button read
 * as pressed. Tapping it while already on `paper` is the commonest case of all: that is exactly the way back.
 */
export function withFullShot(v: View3d): View3d {
  return { ...v, preset: 'paper', signal: v.signal + 1 };
}
