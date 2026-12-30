/**
 * The town behind the window, as numbers.
 *
 * It was drawn inline in a canvas: rows of flat grey rectangles with hard edges, which read as a board hung in the
 * opening rather than as distance. A building needs two things to stop being a rectangle — a shadow under its own
 * roof line, and windows — and both have to be placed by the same arithmetic that placed the building, or a window
 * lands on the join between two blocks. Pure and deterministic, so a test can count the windows.
 */
export interface CityBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The band just under the roof line: the wall is in shade where the roof overhangs it. */
  shadow: { x: number; y: number; w: number; h: number };
  windows: Array<{ x: number; y: number; w: number; h: number }>;
}

export interface CityRow {
  /** The horizon this row stands on, in canvas pixels from the top. */
  base: number;
  blocks: CityBlock[];
}

const WINDOW_W = 3;
const WINDOW_H = 4;
const SHADOW_H = 4;

function row(base: number, seed: number, width = 136): CityBlock[] {
  const blocks: CityBlock[] = [];
  let x = -8;
  let k = seed;
  while (x < width) {
    const w = 12 + ((k * 29) % 30);
    const h = 7 + ((k * 41) % 26);
    const top = base - h;
    // Two or three windows, in one line under the roof, inset far enough that none touches a side edge.
    const count = w >= 26 ? 3 : 2;
    const pitch = (w - 2 * (WINDOW_W + 2)) / Math.max(1, count - 1);
    const windows = Array.from({ length: count }, (_, i) => ({
      x: Math.round(x + WINDOW_W + 2 + i * pitch),
      y: Math.round(top + SHADOW_H + 4),
      w: WINDOW_W,
      h: WINDOW_H,
    })).filter((v) => v.x + v.w <= x + w - 2);
    blocks.push({
      x, y: top, w, h,
      shadow: { x, y: top + 2, w, h: SHADOW_H },
      windows,
    });
    x += w + 2 + ((k * 13) % 6);
    k += 7;
  }
  return blocks;
}

/** Far row first: paler and bluer, which is what makes the near row read as nearer. */
export function cityRows(): CityRow[] {
  return [
    { base: 150, blocks: row(150, 3) },
    { base: 158, blocks: row(158, 11) },
  ];
}
