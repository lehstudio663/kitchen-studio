/**
 * Where a text label may sit without printing on top of another one. Used by the drawings for the numbers
 * that belong to water, gas and electric points: two points close together must still read as two numbers,
 * and neither may land on a door or window's own size.
 */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function boxesOverlap(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

/**
 * The box a centred text occupies, estimated from its length: the same estimate the drawing uses to place it.
 * The advance is 0.6 em in the monospace faces the drawings use, and the estimate is deliberately wider (0.66)
 * so two numbers the model calls clear stay clear in real pixels: at 0.62 the L room at 390 px showed
 * «1000» and «4» touching by 0.7 x 5.0 px while the model called them apart.
 */
export function labelBox(cx: number, cy: number, text: string, fontSize: number): Box {
  const w = Math.max(fontSize, text.length * fontSize * 0.66);
  const h = fontSize;
  return { x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 };
}

/** The first position for `box` that clears every taken box, moving in `dir` steps of `step`. */
export function clearOf(box: Box, taken: Box[], step: number, dir: 1 | -1 = 1, tries = 8): Box {
  const shift = (b: Box, dy: number): Box => ({ x0: b.x0, x1: b.x1, y0: b.y0 + dy, y1: b.y1 + dy });
  for (let i = 0; i <= tries; i++) {
    const candidate = shift(box, dir * step * i);
    if (!taken.some((t) => boxesOverlap(candidate, t))) return candidate;
  }
  return shift(box, dir * step * tries);
}
