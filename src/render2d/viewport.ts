/**
 * What the drawing shows, and how much of it is on the screen.
 *
 * The plan view had one fault that made the app useless at the moment it was needed: zooming in five times moved the
 * whole kitchen out of the viewBox, and the screen went white - he zoomed in to read a detail and lost the kitchen.
 * The fit also measured the drawing's own viewBox rather than what is actually drawn, and it added its margin to one
 * side only, so the plan sat off-centre with dead space round it.
 *
 * These two functions are the whole answer, and they are pure so the numbers can be checked without a screen:
 * `fitToStage` puts the drawing at a fixed share of the stage, and `clampView` refuses any view that has left too
 * little of the drawing on the screen.
 */
export interface Box { x: number; y: number; w: number; h: number }

/** The share of the stage the drawing fills on its limiting axis: 92%, so the chains are not against the edge. */
export const FIT_MARGIN = 0.92;

/** The least part of the view that has to be over the drawing. A pan cannot take the kitchen off the screen. */
export const MIN_OVERLAP = 0.2;

/**
 * The view that shows `content` at `FIT_MARGIN` of a stage of `stage` pixels. One scale for both axes.
 *
 * `align` decides where the drawing sits on the axis it does not fill. Centred, a wide kitchen in a tall phone showed a
 * 420 px band of white above it and another below, and the owner read that as «الرسمة صغيرة». At the top it starts under
 * the tools and the band it leaves is the one the panel opens into, which is where it is useful.
 */
export function fitToStage(
  content: Box,
  stage: { w: number; h: number },
  margin = FIT_MARGIN,
  align: 'center' | 'start' = 'center',
  topGapPx = 10,
): Box {
  if (!(content.w > 0) || !(content.h > 0) || !(stage.w > 0) || !(stage.h > 0)) return content;
  const k = Math.min(stage.w / content.w, stage.h / content.h) * margin;
  const w = stage.w / k;
  const h = stage.h / k;
  const cx = content.x + content.w / 2;
  const cy = content.y + content.h / 2;
  const y = align === 'start' ? content.y - topGapPx / k : cy - h / 2;
  return { x: cx - w / 2, y, w, h };
}

const axis = (v0: number, vSize: number, c0: number, cSize: number, keep: number): number => {
  if (vSize >= cSize) return c0 + cSize / 2 - vSize / 2; // wider than the drawing: it stays centred on it
  const lo = c0 - vSize * (1 - keep); // panned one way, the drawing still shows on `keep` of the view
  const hi = c0 + cSize - vSize * keep; // panned the other way, the same
  return Math.min(hi, Math.max(lo, v0));
};

/** The same view, moved back until at least `keep` of it is over the drawing on both axes. */
export function clampView(v: Box, content: Box, keep = MIN_OVERLAP): Box {
  if (!(content.w > 0) || !(content.h > 0)) return v;
  return {
    x: axis(v.x, v.w, content.x, content.w, keep),
    y: axis(v.y, v.h, content.y, content.h, keep),
    w: v.w,
    h: v.h,
  };
}

/** Zoom by `factor` about a point given in world millimetres, then keep the drawing on the screen. */
export function zoomAt(v: Box, factor: number, focus: { x: number; y: number }, content?: Box, keep = MIN_OVERLAP): Box {
  const w = v.w * factor;
  const h = v.h * factor;
  // the focus keeps its place on the screen: its share of the view is the same before and after
  const fx = (focus.x - v.x) / v.w;
  const fy = (focus.y - v.y) / v.h;
  const next = { x: focus.x - fx * w, y: focus.y - fy * h, w, h };
  return content ? clampView(next, content, keep) : next;
}
