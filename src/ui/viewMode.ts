/* The 3D tab's own state: where the camera stands and which display mode it is in.
 *
 * It lives here, not inside `App.tsx`, because two of the owner's rulings are statements about this object and not
 * about a button: «السقف مقفول افتراضي في العرض الهندسي» and «زرار «لقطة كاملة» يرجّع الكاميرا للـfit في أي وقت». A rule
 * that only exists as an `onClick` cannot be held by a test, and both of these were reported wrong once already.
 */
import type { ViewPreset } from './ThreeView';
import { PRESENTATIONS, type Presentation } from './three/presentation';

/**
 * How the fronts stand. `auto` is the app's own answer: open in the drawing, shut in the lit render.
 *
 * The owner asked for the drawing to show the inside — «الأبواب والأدراج تفتح في العرض الهندسي، والداخل باين» (30 Dec) —
 * and the view used to force every door open, which made «إغلاق الدرف» a button that did nothing (his complaint). Both
 * are answered by a state that is neither: until he picks one, the drawing opens the fronts and the render shuts them,
 * and the moment he presses a control his choice is what the view does, in both modes.
 */
export type SwingMode = 'auto' | 'closed' | 'all' | 'one';

export interface View3d {
  preset: ViewPreset;
  /** Bumped to make the view take its preset again, even when the preset itself has not changed. */
  signal: number;
  ceiling: boolean;
  walls: boolean;
  /**
   * The display mode. One field, because the tab has one mode at a time and the five of them are rows of a table
   * (`three/presentation.ts`) rather than switches that have to agree with each other.
   */
  presentation: Presentation;
  /**
   * `technical` and `flat` are the two booleans the mode used to be, kept because `App.tsx` still reads them and
   * passes them down to the view. They are derived from `presentation` by `setPresentation` and by nothing else: a
   * writer that set them by hand would put the object into a mode that does not exist.
   */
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
  preset: 'paper', signal: 0, ceiling: false, walls: true,
  presentation: 'technical', technical: true, flat: false,
  swing: 'auto', transparent: false,
};

/**
 * The ceiling comes off with a drawing and comes back with the colouring. A lit room with the slab hidden is an open
 * box lit from a surface nobody can see, which is the defect the switch was turned on to fix; a drawing with the slab
 * drawn is a lid over the whole picture. «مقفول افتراضي في العرض الهندسي» is about the drawing, so the drawing decides.
 */
const CEILING_WITHOUT_MODE: Record<Presentation, boolean> = {
  top: false,
  elevation: false,
  wireframe: false,
  hidden: false,
  technical: false,
  flat: true,
  lit: true,
};

/**
 * Put the tab into one mode. The single writer: it is what keeps `presentation`, `technical`, `flat` and the ceiling
 * from disagreeing, and what a test can hold.
 */
export function setPresentation(v: View3d, mode: Presentation): View3d {
  const wasDrawing = PRESENTATIONS[v.presentation].surfaces === 'drawing';
  const isDrawing = PRESENTATIONS[mode].surfaces === 'drawing';
  return {
    ...v,
    presentation: mode,
    technical: mode === 'technical',
    flat: mode === 'flat',
    // Leaving a drawing puts the slab back, the way the old switch did; the owner's default for a drawing is off.
    ceiling: isDrawing ? false : (wasDrawing ? CEILING_WITHOUT_MODE[mode] : v.ceiling),
  };
}

/**
 * The old switch: the drawing on, or the colouring. Kept as the same call it always was, so a caller that has not
 * been moved to `setPresentation` cannot put the view into a mode the table does not have.
 */
export function withTechnical(v: View3d, on: boolean): View3d {
  return setPresentation(v, on ? 'technical' : 'flat');
}

/** Flat colour is the second mode: the same geometry, no light at all, and never on top of the drawing. */
export function withFlat(v: View3d, on: boolean): View3d {
  return setPresentation(v, on ? 'flat' : 'technical');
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
