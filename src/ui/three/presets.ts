/* Where the camera stands and what each view draws: the lens for a frame shape, plan millimetres to world metres,
 * the presets' own azimuth arc, the ceiling light grid, the key light, which boxes a view draws and whether the
 * ceiling is in the picture. Moved out of `ThreeView.tsx` unchanged. */
import { mm } from '../../render3d/units';
/**
 * Vertical field of view for a given frame shape, holding the HORIZONTAL field at 64 degrees.
 *
 * A phone held upright is narrow: a fixed vertical field of view leaves only ~28 degrees across, which is what
 * made the inside view feel cramped. Holding the horizontal field instead keeps the room reading the same on a
 * phone, on a tablet, and in a 4:3 still made for a sheet or a client.
 */
export const fovFor = (aspect: number): number => {
  const h = (64 * Math.PI) / 180;
  const v = 2 * Math.atan(Math.tan(h / 2) / Math.max(aspect, 0.2));
  return Math.min(95, Math.max(45, (v * 180) / Math.PI));
};

/**
 * Plan millimetres to world metres, without mirroring the plan.
 *
 * The plan is drawn with y down (wall 0 at the top of the sheet), so a unit at plan (x, y) must land at
 * world (x, z = +y): negating y flipped the whole room, which put wall 1 on the left and wall 3 on the
 * right and made the 3D disagree with the plan. `planZ` is the only place that conversion happens.
 */
export const planZ = (planY: number): number => mm(planY);

export type ViewPreset = 'corner' | 'top' | 'eye' | 'front0' | 'front1' | 'front2' | 'front3' | 'paper';

export function azimuthArc(
  centres: Array<{ x: number; z: number }>,
  c: { x: number; z: number },
): { min: number; max: number; mid: number } | null {
  const dirs: number[] = [];
  for (const p of centres) {
    const dx = p.x - c.x, dz = p.z - c.z;
    if (Math.hypot(dx, dz) < 0.15) continue;
    dirs.push(Math.atan2(dz, dx));
  }
  if (!dirs.length) return null;
  dirs.sort((a, b) => a - b);
  const TAU = Math.PI * 2;
  let gapAt = 0, gapLen = -1;
  for (let i = 0; i < dirs.length; i++) {
    const a = dirs[i]!;
    const b = i + 1 < dirs.length ? dirs[i + 1]! : dirs[0]! + TAU;
    if (b - a > gapLen) { gapLen = b - a; gapAt = a; }
  }
  if (gapLen <= Math.PI / 3 + 1e-6) return null;
  const margin = (10 * Math.PI) / 180;
  const min = gapAt + margin, max = gapAt + gapLen - margin;
  return { min, max, mid: (min + max) / 2 };
}

/** The cutaway test for this draw: true when a plan position belongs to a wall the camera is behind. */
/**
 * Where the key light stands, from the room's own size and nothing else.
 *
 * The direction is FIXED (55 degrees of elevation, the same bearing he approved): it used to be `cx + reach, 6.5,
 * cz + reach`, so the angle changed with the room — a 3.6 m room was lit at 59 degrees and a 10 m room at 37, and
 * the same kitchen came out lit differently in two rooms. Only the distance grows, along the same ray.
 *
 * The reach covers the far corner for ANY shape: half the diagonal plus a metre. Half the longer side plus one
 * falls short of a square room's corner once the side passes 5.9 m.
 */
/**
 * The ceiling's lamps, from the room's own size. Six fixed spots were measured on his 2400x2100 room; a 4100x3600
 * room would get the same six and the middle of it would go dark. The count follows the floor it has to light — one
 * lamp per 1.2 m of span, at least one each way — and the intensity follows the area each lamp carries, so the same
 * kitchen at two sizes is lit the same way.
 */
export function ceilingLightGrid(bounds: { minX: number; maxX: number; minY: number; maxY: number }): {
  cols: number; rows: number; points: Array<{ x: number; y: number; z: number }>; intensity: number; angle: number;
} {
  const spanX = Math.max(mm(bounds.maxX - bounds.minX), 1.2);
  const spanZ = Math.max(mm(bounds.maxY - bounds.minY), 1.2);
  // A 4x4 grid on a 4 m room is a light box, not lighting: sixteen lamps at 1.2 m apart fill the floor evenly and
  // leave no pool and no shadow between them, which is why the floor measured 80% of its own colour everywhere.
  // Two metres apart is what a room has, and it is what puts a pool of light on a floor.
  const cols = Math.min(3, Math.max(1, Math.round(spanX / 2.0)));
  const rows = Math.min(3, Math.max(1, Math.round(spanZ / 2.0)));
  const area = spanX * spanZ;
  // Candela per lamp: a 2.4 x 2.1 room takes 4.5 at six lamps, and the share of the floor a lamp covers is what the
  // number follows, so a bigger room gets more lamps at the same brightness rather than a brighter room.
  // A third of the light it carried: at 1.2 m apart the grid was a light box that filled the floor to 80% of its own
  // colour. The floor measured 185.6 there and 154.4 at two metres with this share.
  // Main's rule: the ceiling lamps put small pools on the floor and the wall, they do not distribute the light. The
  // room's light comes through the window. At 2.7 the grid was what drew the gradient, and it drew it away from the
  // window: the splashback measured 133 under the opening and 154 at the far end. 22% of that, and the floor clamp
  // came down with it - it held the number at 1.5 whatever the share said, so the edit never reached a lamp.
  const intensity = Math.min(5.4, Math.max(0.35, (0.6 * (cols * rows)) / 6));
  const x0 = mm(bounds.minX), z0 = planZ(bounds.minY);
  const points: Array<{ x: number; y: number; z: number }> = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      points.push({ x: x0 + (spanX * (c + 0.5)) / cols, y: 0, z: z0 + (spanZ * (r + 0.5)) / rows });
    }
  }
  return { cols, rows, points, intensity, angle: area > 12 ? 0.72 : 0.7 };
}

export function keyLightPlacement(
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  /** The window the light comes through, in plan mm. Without one the light keeps the bearing he approved. */
  opening?: { minX: number; maxX: number; minY: number; maxY: number; head?: number },
): {
  cx: number; cz: number; x: number; y: number; z: number; reach: number; diagonal: number;
} {
  const cx = mm((bounds.minX + bounds.maxX) / 2);
  const cz = planZ((bounds.minY + bounds.maxY) / 2);
  const spanX = Math.max(mm(bounds.maxX - bounds.minX), 1.5);
  const spanZ = Math.max(mm(bounds.maxY - bounds.minY), 1.5);
  const diagonal = Math.hypot(spanX, spanZ);
  const reach = diagonal / 2 + 1.2;
  // The bearing and the height he approved, as one unit vector: the light stood at (cx + reach, 6.5, cz + reach),
  // which is 45 degrees of bearing and about 50 of elevation. Only the distance grows with the room now, along the
  // same ray, so two rooms of different size are lit the same way.
  const elev = (50 * Math.PI) / 180;
  let ux = Math.SQRT1_2, uz = Math.SQRT1_2;
  let dist = diagonal * 1.75;
  // A room with a window is lit THROUGH it: the key stands outside that opening, on the line from the room's centre
  // out through the opening's own centre, so the light enters where the room actually lets light in. The bearing is
  // the room's, computed from the model; a room with no opening keeps the bearing he approved and invents nothing.
  if (opening) {
    const ox = mm((opening.minX + opening.maxX) / 2) - cx;
    const oz = planZ((opening.minY + opening.maxY) / 2) - cz;
    const len = Math.hypot(ox, oz);
    if (len > 1e-3) {
      ux = ox / len; uz = oz / len;
      dist = len + diagonal * 0.9;
    }
  }
  return {
    cx, cz, reach, diagonal,
    x: cx + ux * Math.cos(elev) * dist,
    y: Math.sin(elev) * dist,
    z: cz + uz * Math.cos(elev) * dist,
  };
}

export function drawsBox(
  b: { kind: string },
  o: { preset: ViewPreset; showCeiling: boolean; showWalls: boolean },
): boolean {
  // The ceiling used to be hidden in the corner view too, which is the default one: the room read as an open box
    // with light coming from nowhere, and the ceiling switch did nothing there. The switch now means what it says in
    // every preset except «من فوق», where the ceiling would be the whole picture: that camera looks straight down,
    // so a slab over the room covers everything the view exists to show.
    if (b.kind === 'ceiling' && (!o.showCeiling || o.preset === 'top')) return false;
  if (b.kind === 'wall' && !o.showWalls) return false;
  return true;
}

/**
 * Where a person can stand in this room: the floor point farthest from every unit, at least 250 mm off the walls.
 * The corner camera stood outside the room, and every wall is one-sided and drawn for the inside — from outside you
 * see the back of all of them, they are not drawn at all, and the cream background shows through the frame where the
 * walls should be. It stood outside because from inside the near wall hides the kitchen; the answer is to stand in
 * the one place in the room that no unit occupies, not to leave the room.
 */
export function standingPoint(
  boxes: Array<{ kind: string; min: { x: number; y: number }; max: { x: number; y: number } }>,
  b: { minX: number; maxX: number; minY: number; maxY: number },
): { x: number; y: number } {
  const step = 50, margin = 250;
  const solid = boxes.filter((q) => q.kind === 'unit' || q.kind === 'corner');
  let best = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  let bestD = -1;
  for (let x = b.minX + margin; x <= b.maxX - margin; x += step) {
    for (let y = b.minY + margin; y <= b.maxY - margin; y += step) {
      let d = Infinity;
      for (const u of solid) {
        const dx = Math.max(u.min.x - x, 0, x - u.max.x);
        const dy = Math.max(u.min.y - y, 0, y - u.max.y);
        d = Math.min(d, Math.hypot(dx, dy));
      }
      if (d > bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

/**
 * Whether the ceiling is in the picture. It is a surface you stand under, and every ceiling spot is set into it: with
 * the slab hidden, all of them are hidden with it and the room is lit by a ceiling nobody can see. It comes off only
 * for a camera that stands at or above the ceiling plane, where the slab covers the room the view exists to show.
 */
export function ceilingVisible(o: {
  showCeiling: boolean;
  preset: ViewPreset;
  cameraY?: number | null;
  ceilingHeight?: number | null;
}): boolean {
  if (!o.showCeiling) return false;
  if (o.preset === 'top') return false;
  if (o.cameraY != null && o.ceilingHeight != null && o.cameraY >= o.ceilingHeight) return false;
  return true;
}
