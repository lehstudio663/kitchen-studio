/* The `top` mode's picture: the plan, and it is the plan's own drawing rather than a second one.
 *
 * `top` is a display mode of the 3D tab and it is not WebGL (see `presentation.ts`): the plan is already drawn, already
 * measured and already tested by `planSvg`, and a 3D copy of it would be a second set of numbers for one wall — the
 * thing the whole table exists to avoid. So this file is a passthrough on purpose, and the test that holds م١ is the
 * one that says so: the string the tab shows is `planSvg(project)`, byte for byte, for the same project and the same
 * options the 2D tab passes.
 *
 * One set of options, written once. `PlanView` draws the plan at `fontScale 2.4` because the plan is read on a phone;
 * a `top` mode that chose its own scale would be a second drawing with the same numbers on it, which is exactly the
 * divergence this passthrough exists to make impossible. If that number ever changes, it changes here and in
 * `PlanView`, and the test that compares the two strings is what will say so.
 */
import type { Project } from '../../core/types';
import { planSvg } from '../../render2d/planSvg';

/** The scale `PlanView` draws the plan at, named once so the two callers cannot drift apart in silence. */
export const PLAN_FONT_SCALE = 2.4;

/** The plan, exactly as the 2D tab draws it. */
export function topDrawing(project: Project): string {
  return planSvg(project, { fontScale: PLAN_FONT_SCALE });
}
