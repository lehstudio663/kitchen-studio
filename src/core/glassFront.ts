import { frameToWorld, wallFrames } from './room';
import { frontsOf } from './fronts2';
import type { BasePart } from './baseDetails';
import type { Project, Unit } from './types';

/**
 * A glazed front as real geometry: a dark frame around the glass, the glass itself, and the LED that lights the
 * bay from inside.
 *
 * His reference shows the uppers with black aluminium frames and the light coming from inside the bay, not only
 * from a strip under the unit. The parts are the same vertical prisms the rest of the export uses, so the
 * viewport, the scene JSON and the GLB all carry them.
 */
export const GLASS_FRAME = 40;
export const GLASS_FRAME_COLOUR = '#141414';
export const GLASS_COLOUR = '#CFE6EE';
export const LED_COLOUR = '#FFF2B0';

export function glassFrontParts(p: Project, u: Unit): BasePart[] {
  if (u.shape !== 'straight' || u.panel) return [];
  const wall = wallFrames(p.room)[u.wall];
  if (!wall) return [];
  const fronts = frontsOf(u).filter((f) => f.face === 'glass');
  if (!fronts.length) return [];
  const at = (x: number, y: number) => frameToWorld(wall, u.along + x, y);
  const rect = (x0: number, x1: number, y0: number, y1: number) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  const out: BasePart[] = [];
  const push = (id: string, points: ReturnType<typeof rect>, z0: number, z1: number, colour: string, cue: string, metal = 0.35) => {
    if (z1 > z0) out.push({ id: `${u.id}-${id}`, unitId: u.id, points, z0, z1, colour, metal, cue });
  };
  const face = u.depth;          // the front plane of the carcass
  // Everything here stands PROUD of the front plane: a part that sits inside it is hidden by the carcass box in
  // the viewport and by the carcass solid in the export, which is how the first attempt lost the frame entirely.
  const t0 = 2, t1 = 26;         // the frame's depth band
  const g0 = 12, g1 = 18;        // the glass, inside that band
  const l0 = 20, l1 = 26;        // the light, at the top of the opening
  fronts.forEach((f, i) => {
    const z0 = u.elevation + f.y, z1 = z0 + f.height;
    const x0 = f.x, x1 = f.x + f.width;
    const F = GLASS_FRAME;
    // the frame, four bars around the opening
    push(`glass-frame-l${i}`, rect(x0, x0 + F, face + t0, face + t1), z0, z1, GLASS_FRAME_COLOUR, 'glass-frame');
    push(`glass-frame-r${i}`, rect(x1 - F, x1, face + t0, face + t1), z0, z1, GLASS_FRAME_COLOUR, 'glass-frame');
    push(`glass-frame-t${i}`, rect(x0 + F, x1 - F, face + t0, face + t1), z1 - F, z1, GLASS_FRAME_COLOUR, 'glass-frame');
    push(`glass-frame-b${i}`, rect(x0 + F, x1 - F, face + t0, face + t1), z0, z0 + F, GLASS_FRAME_COLOUR, 'glass-frame');
    // the glass, a 6 mm pane inside the frame's band
    push(`glass-pane${i}`, rect(x0 + F, x1 - F, face + g0, face + g1), z0 + F, z1 - F, GLASS_COLOUR, 'glass-pane', 0.1);
    // the light inside the bay: a bright strip at the top of the opening, behind the glass line
    push(`glass-led${i}`, rect(x0 + F, x1 - F, face + l0, face + l1), z1 - 90, z1 - 70, LED_COLOUR, 'glass-led', 0.05);
  });
  return out;
}
