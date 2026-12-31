import { frameToWorld, wallFrames } from './room';
import { finishesOf } from './finish';
import { frontsOf } from './fronts2';
import { plinthHeight } from './baseDetails';
import type { BasePart } from './baseDetails';
import type { Project, Unit } from './types';

/**
 * The colour the project's aluminium channel names for a glazed frame, or nothing when he never picked one: a
 * project written before the aluminium chart existed keeps the app's own dark frame.
 */
export function frameColourOf(p: Project): string | undefined {
  const g = finishesOf(p).glassFrame;
  return g.kind ? g.colour : undefined;
}

/**
 * A glazed front as real geometry: a dark frame around the glass, the glass itself, and the LED that lights the
 * bay from inside.
 *
 * His reference shows the uppers with black aluminium frames and the light coming from inside the bay, not only
 * from a strip under the unit. The parts are the same vertical prisms the rest of the export uses, so the
 * viewport, the scene JSON and the GLB all carry them.
 */
export const GLASS_FRAME = 40;
// «خط أسود طاير»: the frame fell back to near-black (#141414), so a glazed door read as two black bars hanging in
// the air instead of an aluminium profile. A frame in a real kitchen is aluminium; a colour he picks still wins.
export const GLASS_FRAME_COLOUR = '#8E9296';
export const GLASS_COLOUR = '#CFE6EE';
export const LED_COLOUR = '#FFF2B0';

/**
 * The pane's own thickness, mm.
 *
 * The glass sits inside the frame's depth band, from 12 mm to 18 mm behind the front plane, and this 6 is the only
 * place that number exists: the detail page's section draws the pane from it and labels it with it, and the cut list
 * carries it to the workshop. The detail page printed «زجاج ٤ مم» - a literal in a label - while this geometry drew a
 * 6 mm pane on fifteen glazed units (workshop, 31 Dec). One number, one home.
 */
export const GLASS_MM = 6;

export function glassFrontParts(p: Project, u: Unit, frameColour?: string): BasePart[] {
  if (u.shape !== 'straight' || u.panel) return [];
  const wall = wallFrames(p.room)[u.wall];
  if (!wall) return [];
  const fronts = frontsOf(u).filter((f) => f.face === 'glass');
  if (!fronts.length) return [];
  const at = (x: number, y: number) => frameToWorld(wall, u.along + x, y);
  const rect = (x0: number, x1: number, y0: number, y1: number) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  const out: BasePart[] = [];
  // The frame is the project's aluminium when he picked a profile colour, and the dark frame every glazed kitchen in
  // this app has drawn until now when he did not: an existing project opens exactly as it was.
  const FRAME_COLOUR = frameColour ?? GLASS_FRAME_COLOUR;
  const push = (id: string, points: ReturnType<typeof rect>, z0: number, z1: number, colour: string, cue: string, metal = 0.35, thicknessMm?: number) => {
    if (z1 > z0) out.push({ id: `${u.id}-${id}`, unitId: u.id, points, z0, z1, colour, metal, cue, ...(thicknessMm ? { thicknessMm } : {}) });
  };
  const face = u.depth;          // the front plane of the carcass
  // Everything here stands PROUD of the front plane: a part that sits inside it is hidden by the carcass box in
  // the viewport and by the carcass solid in the export, which is how the first attempt lost the frame entirely.
  const t0 = 2, t1 = 26;         // the frame's depth band
  // The pane's thickness is the UNIT's, and this is where it is decided: the 3D, the detail section, its label and the
  // cut list all read `u.glassThickness ?? GLASS_MM`. It used to be GLASS_MM here whatever the unit said, so a unit set
  // to 4 mm printed «زجاج 4 مم» on the paper while the viewport still drew a 6 mm pane (workshop, 31 Dec).
  const glassMm = u.glassThickness ?? GLASS_MM;
  const g0 = 12, g1 = g0 + glassMm; // the glass, inside the frame's depth band
  const l0 = 20, l1 = 26;        // the light, at the top of the opening
  fronts.forEach((f, i) => {
    const z0 = u.elevation + f.y, z1 = z0 + f.height;
    const x0 = f.x, x1 = f.x + f.width;
    const F = GLASS_FRAME;
    // the frame, four bars around the opening
    push(`glass-frame-l${i}`, rect(x0, x0 + F, face + t0, face + t1), z0, z1, FRAME_COLOUR, 'glass-frame');
    push(`glass-frame-r${i}`, rect(x1 - F, x1, face + t0, face + t1), z0, z1, FRAME_COLOUR, 'glass-frame');
    push(`glass-frame-t${i}`, rect(x0 + F, x1 - F, face + t0, face + t1), z1 - F, z1, FRAME_COLOUR, 'glass-frame');
    push(`glass-frame-b${i}`, rect(x0 + F, x1 - F, face + t0, face + t1), z0, z0 + F, FRAME_COLOUR, 'glass-frame');
    // the glass, a 6 mm pane inside the frame's band
    push(`glass-pane${i}`, rect(x0 + F, x1 - F, face + g0, face + g1), z0 + F, z1 - F, GLASS_COLOUR, 'glass-pane', 0.1, glassMm);
    // the light inside the bay: a bright strip at the top of the opening, behind the glass line
    push(`glass-led${i}`, rect(x0 + F, x1 - F, face + l0, face + l1), z1 - 90, z1 - 70, LED_COLOUR, 'glass-led', 0.05);
  });
  return out;
}

/**
 * The shelves inside a glazed unit, and the light that sits under a wall unit.
 *
 * He asked for the light inside the bay AND outside it («بالإضاءة اللي جواه، بالإضاءة اللي بره»): the strip under
 * the unit lights the worktop, the strip inside the glass lights what is on the shelves. Both are the same bright
 * prism the export already understands.
 */
export function shelfParts(p: Project, u: Unit): BasePart[] {
  if (u.shape !== 'straight' || u.panel) return [];
  if (!frontsOf(u).some((f) => f.face === 'glass')) return [];
  const out: BasePart[] = [...carcassShelves(p, u)];
  const wall = wallFrames(p.room)[u.wall];
  if (!wall) return out;
  const at = (x: number, y: number) => frameToWorld(wall, u.along + x, y);
  const rect = (x0: number, x1: number, y0: number, y1: number) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  for (const h of shelfHeightsOf(u)) {
    const z = u.elevation + h;
    // the light that lights the shelf below it, inside the bay
    out.push({
      id: `${u.id}-shelf-led-${Math.round(z)}`, unitId: u.id,
      points: rect(30, u.width - 30, u.depth - 90, u.depth - 50), z0: z - 12, z1: z - 4,
      colour: LED_COLOUR, metal: 0.05, cue: 'shelf-led',
    });
  }
  return out;
}

/** The shelf itself, one board every 400 up the carcass, 20 thick and 20 clear of the front. */
const SHELF_GAP = 400;
/**
 * The heights a unit's shelves are fitted at, above its own floor.
 *
 * The count is the unit's own when it has one — a display column is five shelves at his spacing, not a board every
 * 400 whatever the cabinet's height — and 400 spacing when nobody said. Evenly spread in the clear opening, the same
 * arithmetic the detail sheet prints, so the drawing and the render cannot disagree about where a shelf goes.
 */
export function shelfHeightsOf(u: Unit): number[] {
  const panelT = Math.round(u.panelThickness ?? 18);
  const clearBottom = Math.round(plinthHeight(u)) + panelT;
  const clearTop = u.height - panelT;
  const count = Math.max(0, Math.round(u.shelves ?? 0));
  if (count > 0) {
    const out: number[] = [];
    for (let i = 1; i <= count; i += 1) out.push(Math.round(clearBottom + ((clearTop - clearBottom) * i) / (count + 1)));
    return out;
  }
  const out: number[] = [];
  for (let z = SHELF_GAP; z < u.height - 120; z += SHELF_GAP) out.push(z);
  return out;
}


/**
 * The shelves inside a closed carcass, for the views that open its doors or make it see-through. Same spacing as
 * the glazed bay above, because it is the same cabinet: a workshop expects the shelf it can see through glass at the
 * height it would find behind a door.
 */
export function carcassShelves(p: Project, u: Unit): BasePart[] {
  if (u.shape !== 'straight' || u.panel) return [];
  const wall = wallFrames(p.room)[u.wall];
  if (!wall) return [];
  const at = (x: number, y: number) => frameToWorld(wall, u.along + x, y);
  const rect = (x0: number, x1: number, y0: number, y1: number) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  const out: BasePart[] = [];
  for (const h of shelfHeightsOf(u)) {
    const z = u.elevation + h;
    out.push({
      id: `${u.id}-shelf-${Math.round(z)}`, unitId: u.id,
      points: rect(20, u.width - 20, 20, u.depth - 60), z0: z, z1: z + 20,
      colour: '#E7E3D8', metal: 0.1, cue: 'shelf',
    });
  }
  return out;
}

/** The strip under a wall unit: the light that lights the worktop, outside the bay. */
export function underUnitLedParts(p: Project, u: Unit): BasePart[] {
  if (u.shape !== 'straight' || u.panel || u.category !== 'wall') return [];
  const wall = wallFrames(p.room)[u.wall];
  if (!wall) return [];
  const at = (x: number, y: number) => frameToWorld(wall, u.along + x, y);
  const y0 = u.depth - 50, y1 = u.depth - 20;
  return [{
    id: `${u.id}-led-under`, unitId: u.id,
    points: [at(10, y0), at(u.width - 10, y0), at(u.width - 10, y1), at(10, y1)],
    z0: u.elevation - 16, z1: u.elevation - 8, colour: LED_COLOUR, metal: 0.05, cue: 'led-under',
  }];
}

/**
 * A glazed unit's carcass as a shell rather than a solid box, so the bay is open and the light and the shelves can
 * be seen. A solid carcass behind a glass door reads as a painted panel: it was the "brown ladder" he would see
 * instead of a display column.
 */
export function glassCarcassParts(p: Project, u: Unit): BasePart[] {
  if (u.shape !== 'straight' || u.panel) return [];
  if (!frontsOf(u).some((f) => f.face === 'glass')) return [];
  const wall = wallFrames(p.room)[u.wall];
  if (!wall) return [];
  const at = (x: number, y: number) => frameToWorld(wall, u.along + x, y);
  const rect = (x0: number, x1: number, y0: number, y1: number) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  const t = 18;                    // panel thickness
  const z0 = u.elevation, z1 = u.elevation + u.height;
  const inner = '#F4F1E8';         // a pale bay, so what is on the shelves reads
  // The sides are glass, as his reference shows: a display column is glazed on the side that faces the room,
  // not panelled. A dark post at each front corner holds the glass.
  const post = 30;
  return [
    { id: `${u.id}-bay-back`, unitId: u.id, points: rect(0, u.width, 0, t), z0, z1, colour: inner, metal: 0.05, cue: 'bay' },
    // The ends are the carcass, not glass. A real aluminium kitchen puts glass in the door so you can see what is
    // inside, never in the side: a glass end at the finish of a run read as a pane floating off the wall, and a
    // workshop reading the 3D would order a glass end that is not going to be built.
    { id: `${u.id}-bay-left`, unitId: u.id, points: rect(0, t, 0, u.depth - 30), z0, z1, colour: inner, metal: 0.05, cue: 'bay-side' },
    { id: `${u.id}-bay-right`, unitId: u.id, points: rect(u.width - t, u.width, 0, u.depth - 30), z0, z1, colour: inner, metal: 0.05, cue: 'bay-side' },
    { id: `${u.id}-bay-top`, unitId: u.id, points: rect(0, u.width, 0, u.depth - 30), z0: z1 - t, z1, colour: inner, metal: 0.05, cue: 'bay' },
    { id: `${u.id}-bay-bottom`, unitId: u.id, points: rect(0, u.width, 0, u.depth - 30), z0, z1: z0 + t, colour: inner, metal: 0.05, cue: 'bay' },
    { id: `${u.id}-bay-post-l`, unitId: u.id, points: rect(0, post, u.depth - 34, u.depth - 4), z0, z1, colour: GLASS_FRAME_COLOUR, metal: 0.4, cue: 'bay-post' },
    { id: `${u.id}-bay-post-r`, unitId: u.id, points: rect(u.width - post, u.width, u.depth - 34, u.depth - 4), z0, z1, colour: GLASS_FRAME_COLOUR, metal: 0.4, cue: 'bay-post' },
  ];
}
