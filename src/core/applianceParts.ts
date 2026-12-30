import type { BasePart } from './baseDetails';
import { applianceKindOf } from './applianceNames';
import { frameToWorld, wallFrames } from './room';
import type { Project, Unit } from './types';
import { unitFaceOf, unitFootprint } from './units';
import type { Vec } from './geometry';

/**
 * Bodies for the appliances, so a render is not a set of empty boxes. Every number here is derived from the
 * unit's own width, depth and height; none of it is a manufacturer's dimension and none of it moves a unit:
 *
 * - burner: a disc on the top face, radius 11% of the smaller of width and depth, four of them at 27% and 73%
 *   of each axis — his cooker is 900 x 600, so the discs are 66 mm across and the four sit inside the top.
 * - oven front: a recess 40 mm in from each end and 30 mm deep into the front face, from 120 mm above the
 *   unit's own floor to 110 mm below its top — the oven door the renderer was drawing by hand.
 * - knob strip: a 70 mm band across the front at the top of a cooker, and a 90 mm band at the top of a washer.
 * - fridge plinth grille: an 80 mm band across the front at the bottom of a fridge.
 * - hood canopy: a 60 mm body under the hood unit, the hood's own width and depth.
 *
 * All of them are prisms: a plan polygon with a height range. A round washer door is not one, so it is left
 * out rather than faked as a square.
 */
/**
 * Where the hood's duct ends: the ceiling, or the top of the box that stands over the hood if there is one.
 *
 * «ضيفله مدخنة في العلبة اللي فوقه»: the duct leaves the canopy and runs up inside whatever is over the hood — the
 * wall cabinet above it — and stops at the ceiling. It is the hood's own width, so it reads as the hood's chimney and
 * not as a narrow pipe somebody dropped in.
 */
export function hoodDuctTop(p: Project, u: Unit): number {
  const ceiling = p.ceilingHeight ?? 2700;
  const top = u.elevation + u.height;
  // The duct leaves through the ceiling: that is where the smoke goes. A box above the hood is what it passes
  // through, and the only thing a box can do is push the end higher than the ceiling would have put it.
  let end = ceiling;
  if (u.shape === 'straight') {
    const a0 = u.along, a1 = u.along + u.width;
    for (const o of p.units) {
      if (o.id === u.id || o.shape !== 'straight' || o.wall !== u.wall) continue;
      if (o.along + o.width <= a0 || o.along >= a1) continue;
      end = Math.max(end, o.elevation + o.height);
    }
  }
  return Math.max(top, Math.min(end, Math.max(ceiling, top)));
}

export function applianceParts(p: Project, u: Unit): BasePart[] {
  const kind = applianceKindOf(u);
  if (!kind || kind === 'generic' || u.panel) return [];
  // Only the two bodies with a front of their own: a corner is read from its legs, not from a face.
  if (u.shape !== 'straight' && u.shape !== 'free') return [];
  if (!(u.width > 0 && u.depth > 0 && u.height > 0)) return [];
  // A free-standing appliance is the same appliance. The face came off the wall frame only, so a cooler standing in
  // the middle of the room was one plain box while the same cooler on wall 0 was seven parts.
  const face = unitFaceOf(p, u);
  if (!face) return [];
  const at = (x: number, y: number): Vec => face(x, y);
  const box = (x0: number, y0: number, x1: number, y1: number): Vec[] => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  const disc = (cx: number, cy: number, r: number): Vec[] =>
    Array.from({ length: 14 }, (_, i) => at(cx + Math.cos((i * Math.PI) / 7) * r, cy + Math.sin((i * Math.PI) / 7) * r));
  const w = u.width;
  const d = u.depth;
  const z0 = u.elevation;
  const top = u.elevation + u.height;
  const out: BasePart[] = [];
  const add = (cue: string, points: Vec[], a: number, b: number, colour?: string, metal?: number): void => {
    if (b > a) out.push({ id: `${u.id}-${cue}`, unitId: u.id, points, z0: a, z1: b, colour, metal, cue });
  };

  if (kind === 'cooker') {
    // The hob sits ON the worktop, not at the top of the carcass: the carcass is 850 and the worktop 900, so the
    // burners were drawn 50 mm under the counter and only the front pair showed past its edge. Every hob part is
    // now stacked above the worktop line.
    const hob = Math.max(top, 900 + (p.worktop?.thickness ?? 40));
    const plate = hob;
    // A hob is dark, not black: at #22262b the plate read as a hole in the worktop with no edge and no sheen. Steel
    // dark enough to be a hob still catches the window along its edge and under the grates.
    add('hob-plate', box(w * 0.04, d * 0.06, w * 0.96, d * 0.94), plate, plate + 6, '#3B4249', 0.45);
    const r = Math.min(w, d) * 0.11;
    for (const [i, fx] of [0.27, 0.73].entries()) {
      for (const [j, fy] of [0.3, 0.7].entries()) {
        // A burner has to be seen: a dark disc on a black plate was one black slab. The ring is light steel, the
        // cap inside it is dark, and both stand proud of the plate.
        add(`burner-${i}${j}`, disc(w * fx, d * fy, r), plate + 6, plate + 11, '#9aa0a6', 0.65);
        add(`burner-cap-${i}${j}`, disc(w * fx, d * fy, r * 0.55), plate + 11, plate + 14, '#2b2f33', 0.4);
        // The grate around each burner: four bars, so a hob reads as a hob and not as four dots.
        const gx = w * fx, gy = d * fy, gw = r * 1.5;
        add(`grate-x-${i}${j}`, box(gx - gw, gy - 3, gx + gw, gy + 3), plate + 12, plate + 16, '#3d4247', 0.7);
        add(`grate-y-${i}${j}`, box(gx - 3, gy - gw, gx + 3, gy + gw), plate + 12, plate + 16, '#3d4247', 0.7);
      }
    }
    // A knob strip on the front of the hob, above the oven door: the controls of a cooker are on its face.
    add('hob-knobs', box(w * 0.08, d - 6, w * 0.92, d + 2), plate + 2, plate + 14, '#3a3a3a', 0.45);
    // The oven door is drawn ON the face, proud of it: a recess behind the cooker's own door line read as a
    // dark artefact on the one appliance he looks at first. The window band is a dark inset in that door and
    // the knob strip sits above it, both derived from the unit's own width and height.
    const ovenTop = top - 110;
    const ovenBottom = z0 + 120;
    const face = d;
    if (ovenTop > ovenBottom) {
      add('oven-door', box(30, face, w - 30, face + 5), ovenBottom, ovenTop, '#C9CCCE', 0.45);
      const winTop = ovenTop - 90;
      const winBottom = ovenBottom + 90;
      if (winTop > winBottom) add('oven-window', box(w * 0.14, face + 5, w * 0.86, face + 8), winBottom, winTop, '#333A41', 0.1);
    }
    if (top - 40 > ovenTop) add('knob-strip', box(0, face, w, face + 5), ovenTop, top - 40, '#3a3a3a', 0.4);
    // A bar handle across the top of the oven door: a cooker without one reads as a box with a window.
    add('oven-handle', box(w * 0.1, face + 6, w * 0.9, face + 16), ovenTop - 60, ovenTop - 40, '#b9c0c6', 0.7);
  }
  if (kind === 'washer' && u.height >= 300 && u.washerKind === 'top') {
    // A top-load machine is a different object: the controls run across the back of the TOP, the lid is a plate
    // on the top face with a hinge line at its back edge, and there is no porthole anywhere. Drawn with the
    // front-load parts it was the same machine with the drum moved, which is the thing he objected to.
    add('washer-control-panel', box(0, 0, w, Math.min(120, d * 0.22)), top, top + 6, '#dfe3e6', 0.45);
    const lidBack = Math.min(120, d * 0.22) + 6;
    add('washer-lid', box(w * 0.05, lidBack, w * 0.95, d - 8), top, top + 5, '#cfd4d8', 0.55);
    add('washer-lid-hinge', box(w * 0.05, lidBack, w * 0.95, lidBack + 14), top + 5, top + 9, '#8f979d', 0.6);
    add('washer-lid-handle', box(w * 0.3, d - 26, w * 0.7, d - 14), top + 5, top + 10, '#8f979d', 0.6);
  }
  if (kind === 'washer' && u.height >= 300 && u.washerKind !== 'top') {
    add('control-strip', box(0, d - 25, w, d), top - 90, top - 40, '#e8e8e8', 0.1);
    // The round door is the thing that says "washing machine". It was left out because a prism cannot be round —
    // but a 16-sided disc is round enough at this size, and the drum behind it is a darker disc inside it.
    const rOuter = Math.min(w * 0.32, u.height * 0.3);
    const cx = w / 2;
    const cy = z0 + u.height * 0.45;
    if (rOuter > 60) {
      const ring = Array.from({ length: 16 }, (_, i) => {
        const a = (i * Math.PI) / 8;
        return [cx + Math.cos(a) * rOuter, cy + Math.sin(a) * rOuter] as const;
      });
      const toFace = (r: number, inset: number): Vec[] =>
        Array.from({ length: 16 }, (_, i) => {
          const a = (i * Math.PI) / 8;
          return at(cx + Math.cos(a) * r, d + inset);
        });
      void ring;
      // a ring standing proud of the face: outer disc, then a darker drum disc inside it
      out.push({ id: `${u.id}-door-outer`, unitId: u.id, points: toFace(rOuter, 6), z0: cy - rOuter, z1: cy + rOuter, colour: '#dfe3e6', metal: 0.35, cue: 'washer-door' });
      out.push({ id: `${u.id}-door-drum`, unitId: u.id, points: toFace(rOuter * 0.72, 9), z0: cy - rOuter * 0.72, z1: cy + rOuter * 0.72, colour: '#2b3138', metal: 0.15, cue: 'washer-drum' });
    }
  }
  if (kind === 'dishwasher') {
    add('control-strip', box(0, d - 25, w, d), top - 90, top - 45, '#e8e8e8', 0.1);
    add('handle', box(w * 0.08, d + 4, w * 0.92, d + 16), top - 120, top - 100, '#b9c0c6', 0.5);
  }
  if (kind === 'fridge' && u.height >= 400) {
    add('plinth-grille', box(0, d - 20, w, d), z0, z0 + 80, '#3a3a3a', 0.3);
    // A fridge is two doors and two handles, not one tall slab: the freezer line sits at 30% of the height and
    // the handles stand 30 mm proud of the face, which is what makes it read as a fridge at phone size.
    const split = z0 + u.height * 0.3;
    add('door-freezer', box(4, d + 2, w - 4, d + 6), z0 + 10, split - 6, '#d8d8d6', 0.25);
    add('door-fridge', box(4, d + 2, w - 4, d + 6), split + 6, top - 10, '#d8d8d6', 0.25);
    add('handle-freezer', box(w - 90, d + 6, w - 60, d + 30), split - 90, split - 20, '#9aa3a9', 0.6);
    add('handle-fridge', box(w - 90, d + 6, w - 60, d + 30), split + 40, split + 260, '#9aa3a9', 0.6);
  }
  if (kind === 'hood') {
    // A hood is a body, not a plate: a 60 mm canopy under the unit, a chimney up to the ceiling, and a lip
    // at the front edge so the canopy catches light instead of reading as a grey box stuck between cabinets.
    add('canopy', box(0, 0, w, d), z0, z0 + 60, undefined, 0.3);
    add('canopy-lip', box(0, d - 40, w, d), z0, z0 + 25, '#9aa3a9', 0.35);
    if (u.hoodKind === 'ceiling') {
      // «الشفاط السحاب»: built into the bottom of the wall cabinet, no chimney up to the ceiling — a glass panel that
      // pulls down over the hob. It is a choice beside the standard hood, never a replacement for it.
      add('pull-down-glass', box(6, d - 26, w - 6, d - 6), z0 - 220, z0, '#cfd8dc', 0.15);
    } else {
      // The duct is the hood's own width and runs to the top of the box above it, or the ceiling: a chimney that
      // stopped at the hood's own top was a stub, and the kitchen he drew has the box above it closed to the ceiling.
      // A real chimney is 250-300 mm, not the hood's whole width: at 600 it was a grey slab standing over the hob.
      const chimW = Math.min(300, w);
      const chimD = Math.min(300, d * 0.5);
      add('chimney', box(0, (d - chimD) / 2, chimW, (d + chimD) / 2), z0 + 60, hoodDuctTop(p, u), '#aeb6bc', 0.4);
    }
  }
  if (kind === 'column') {
    // His own column, in his own order from the reference photos: a drawer bank, a 600 oven, a 450 microwave, a door,
    // and the box that closes it to the ceiling. A column drawn as one empty box is a cabinet with nothing in it.
    let z = z0;
    const band = (cue: string, h: number, colour: string, metal: number): void => {
      if (h > 20) add(cue, box(4, d + 2, w - 4, d + 6), z, z + h - 4, colour, metal);
      z += h;
    };
    band('column-drawers', 300, '#d8d8d6', 0.25);
    add('column-oven', box(w * 0.06, d + 2, w * 0.94, d + 8), z + 10, z + 590, '#333A41', 0.15);
    add('column-oven-handle', box(w * 0.10, d + 8, w * 0.90, d + 26), z + 30, z + 50, '#b9c0c6', 0.6);
    z += 600;
    add('column-micro', box(w * 0.08, d + 2, w * 0.92, d + 8), z + 40, z + 410, '#333A41', 0.10);
    z += 450;
    band('column-door', Math.max(0, top - z), '#d8d8d6', 0.25);
  }
  if (kind === 'cooler') {
    // A water cooler sunk into a tall run: a dark dispenser recess with two taps and a drip tray, a vent at the
    // bottom. A plain grey box is a cabinet — the recess is the one thing that says «مبرد مياه».
    const recess = Math.min(240, u.height * 0.3);
    const rz0 = top - 60 - recess;
    add('cooler-face', box(6, d - 10, w - 6, d), z0 + 6, top - 6, '#2b3138', 0.12);
    add('cooler-recess', box(w * 0.12, d, w * 0.88, d + 8), rz0, top - 60, '#11161a', 0.05);
    add('cooler-tap-l', box(w * 0.30, d + 8, w * 0.38, d + 30), rz0 + recess * 0.35, rz0 + recess * 0.65, '#c9d0d6', 0.6);
    add('cooler-tap-r', box(w * 0.62, d + 8, w * 0.70, d + 30), rz0 + recess * 0.35, rz0 + recess * 0.65, '#c9d0d6', 0.6);
    add('cooler-tray', box(w * 0.16, d + 4, w * 0.84, d + 34), rz0, rz0 + 12, '#3a4148', 0.3);
    add('cooler-vent', box(w * 0.10, d + 2, w * 0.90, d + 8), z0 + 12, z0 + 92, '#3a3a3a', 0.3);
  }
  if (kind === 'microwave') add('window', box(w * 0.1, d - 15, w * 0.9, d), z0 + u.height * 0.25, top - u.height * 0.25, '#333A41', 0.1);
  return out;
}

/** The carcass footprint of an appliance, used only so a part can be checked against its own unit. */
export function applianceBody(p: Project, u: Unit): Vec[] {
  return unitFootprint(p.room, u);
}
