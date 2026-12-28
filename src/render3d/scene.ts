import type { Front, Project, Unit } from '../core/types';
import { radiusOf, unitFootprint, unitZ, layerOf } from '../core/units';
import { frameToWorld, wallFrames } from '../core/room';
import type { Vec } from '../core/geometry';
import { mm } from './units';
import { hasSinkBase, plinthPart, sinkParts, plinthHeight } from '../core/baseDetails';
import { applianceParts } from '../core/applianceParts';
import { applianceKindOf } from '../core/applianceNames';
import { worktopOf } from '../core/worktop';
import { frontsOf } from '../core/fronts2';
import { cornerFronts } from '../core/fronts';
import { carcassShelves, glassCarcassParts, glassFrontParts, shelfParts, underUnitLedParts } from '../core/glassFront';

export type SceneKind = 'floor' | 'ceiling' | 'wall' | 'unit' | 'corner' | 'opening' | 'frame' | 'sill';

export interface SceneBox {
  id: string;
  kind: SceneKind;
  /** Axis-aligned in plan (mm), plus the z range above the floor (mm). */
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
  /** For units: the model id, so a tap can select it. */
  unitId?: string;
  layer?: 'floor' | 'wall';
}

export interface ScenePolygon {
  id: string;
  kind: SceneKind;
  /** Footprint in plan (mm). */
  points: Vec[];
  z0: number;
  z1: number;
  holes?: Vec[][];
  colour?: string;
  metal?: number;
  cue?: string;
  unitId?: string;
  layer?: 'floor' | 'wall';
}

export interface Scene {
  boxes: SceneBox[];
  polygons: ScenePolygon[];
  /** Room extent in mm, for the camera and the floor. */
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

const bboxOf = (pts: Vec[]): { minX: number; minY: number; maxX: number; maxY: number } => ({
  minX: Math.min(...pts.map((p) => p.x)),
  minY: Math.min(...pts.map((p) => p.y)),
  maxX: Math.max(...pts.map((p) => p.x)),
  maxY: Math.max(...pts.map((p) => p.y)),
});

/**
 * Build the 3D scene description from the model. Read-only: nothing here writes to the project,
 * and every position comes from unitFootprint / unitZ / wallFrames — the same functions the plan
 * and the checks use — so the two views cannot disagree.
 */
/**
 * Walls run 200 mm past the ceiling. Standing inside the room and looking up at a wall, the sight line grazes the
 * wall's top edge and the ceiling's own edge at the same height, and the sliver between them opened onto the clear
 * colour — the white band he saw above the wall units in the wall view. The extra height is behind the ceiling and
 * never visible from inside; it just closes that slot.
 */
const WALL_OVER_CEILING = 200;

/**
 * `internals` adds the shelves inside every closed carcass. The view asks for them when it opens the doors or makes
 * the units see-through; the export and every other caller get the scene they had, because a shelf nobody can see
 * is geometry paid for on a phone.
 */
/** How far a leaf swings open, in radians: 75 degrees, enough to see the inside and still read as a door. */
const DOOR_OPEN = (75 * Math.PI) / 180;

/** The angles a leaf is allowed to open at, widest first. A leaf that would hit something falls back down the list. */
const DOOR_ANGLES = [DOOR_OPEN, (45 * Math.PI) / 180, (20 * Math.PI) / 180];

/** Do two convex plan polygons overlap? Separating axes, which is exact for the quads and rectangles here. */
function overlaps(a: Vec[], b: Vec[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i += 1) {
      const p = poly[i]!, q = poly[(i + 1) % poly.length]!;
      const nx = -(q.y - p.y), ny = q.x - p.x;
      let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
      for (const v of a) { const d = v.x * nx + v.y * ny; aMin = Math.min(aMin, d); aMax = Math.max(aMax, d); }
      for (const v of b) { const d = v.x * nx + v.y * ny; bMin = Math.min(bMin, d); bMax = Math.max(bMax, d); }
      // A shared edge is not a collision: two units standing side by side touch along their whole length.
      // The tolerance is the thickness of a door plate: a leaf swings from the front face, so its own 20 mm of
      // board grazes the carcass it hangs on and every door would be reported as a collision.
      if (aMax <= bMin + 25 || bMax <= aMin + 25) return false;
    }
  }
  return true;
}


/**
 * The body of a drawer, in the same plan-space the front is built in: a bottom and two sides, as deep as the front
 * has been pulled out. The front itself is drawn by the caller; this is what makes it a drawer rather than a panel.
 */
function drawerBox(
  f: { a: Vec; u: Vec; n: Vec }, u: Extract<Unit, { shape: 'straight' }>, fr: Front, pull: number, bottom: number,
): Array<{ id: string; points: Vec[]; z0: number; z1: number; colour: string; metal: number; cue: string }> {
  const at = (x: number, y: number) => ({ x: f.a.x + f.u.x * (u.along + x) + f.n.x * y, y: f.a.y + f.u.y * (u.along + x) + f.n.y * y });
  const rect = (x0: number, x1: number, y0: number, y1: number): Vec[] => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  const z0 = bottom + fr.y + 14;
  const z1 = bottom + fr.y + fr.height - 14;
  const x0 = fr.x + 14, x1 = fr.x + fr.width - 14;
  const y0 = u.depth, y1 = u.depth + pull;
  const colour = '#E7E3D8';
  return [
    { id: `${u.id}-dbox-${Math.round(fr.y)}-b`, points: rect(x0, x1, y0, y1), z0: z0, z1: z0 + 16, colour, metal: 0.08, cue: 'drawer-box' },
    { id: `${u.id}-dbox-${Math.round(fr.y)}-l`, points: rect(x0, x0 + 16, y0, y1), z0: z0, z1, colour, metal: 0.08, cue: 'drawer-box' },
    { id: `${u.id}-dbox-${Math.round(fr.y)}-r`, points: rect(x1 - 16, x1, y0, y1), z0: z0, z1, colour, metal: 0.08, cue: 'drawer-box' },
  ];
}

export function buildScene(
  p: Project,
  opt: { internals?: boolean; swing?: { mode: 'closed' | 'all' | 'one'; unitId?: string | null } } = {},
): Scene {
  const boxes: SceneBox[] = [];
  const polygons: ScenePolygon[] = [];
  const frames = wallFrames(p.room);
  const t = p.wallThickness;

  // The floor is the room's own polygon, not its bounding rectangle: a box over the bounds ran out past the
  // wall wherever the room is not a rectangle, and from the corner preset it showed as a pale slab lying
  // outside the building. The ceiling keeps the bounds because it is cut away in the from-above view anyway.
  // The floor is 20 mm thick, not a sheet: at a doorway the drawing showed the tiles stopping in a line with nothing
  // under them, which is not what a threshold looks like. The walking surface stays at 0; the slab goes down.
  const FLOOR_SLAB_MM = 20;
  const floorBox: SceneBox = {
    id: 'floor', kind: 'floor',
    min: { x: bboxOf(p.room).minX, y: bboxOf(p.room).minY, z: -FLOOR_SLAB_MM },
    max: { x: bboxOf(p.room).maxX, y: bboxOf(p.room).maxY, z: 0 },
  };
  polygons.push({ id: 'floor', kind: 'floor', points: p.room.map((q) => ({ x: q.x, y: q.y })), z0: -FLOOR_SLAB_MM, z1: 0, layer: 'floor' });
  boxes.push({
    id: 'ceiling', kind: 'ceiling',
    min: { x: floorBox.min.x, y: floorBox.min.y, z: p.ceilingHeight },
    max: { x: floorBox.max.x, y: floorBox.max.y, z: p.ceilingHeight + 1 },
  });

  // Walls, split around their openings so a window really is a hole.
  for (const f of frames) {
    const cuts = p.openings
      .filter((o) => o.wall === f.index)
      .map((o) => ({ a: Math.max(0, o.along), b: Math.min(f.length, o.along + o.width), sill: o.sill, head: o.head }))
      .sort((x, y) => x.a - y.a);
    const pieces: Array<{ from: number; to: number; z0: number; z1: number }> = [];
    let x = 0;
    for (const c of cuts) {
      if (c.a > x) pieces.push({ from: x, to: c.a, z0: 0, z1: p.ceilingHeight + WALL_OVER_CEILING });
      if (c.sill > 0) pieces.push({ from: c.a, to: c.b, z0: 0, z1: c.sill });
      if (c.head < p.ceilingHeight) pieces.push({ from: c.a, to: c.b, z0: c.head, z1: p.ceilingHeight + WALL_OVER_CEILING });
      x = Math.max(x, c.b);
    }
    if (x < f.length) pieces.push({ from: x, to: f.length, z0: 0, z1: p.ceilingHeight + WALL_OVER_CEILING });
    pieces.forEach((piece, i) => {
      const pts = [
        { x: f.a.x + f.u.x * piece.from, y: f.a.y + f.u.y * piece.from },
        { x: f.a.x + f.u.x * piece.to, y: f.a.y + f.u.y * piece.to },
        { x: f.a.x + f.u.x * piece.to - f.n.x * t, y: f.a.y + f.u.y * piece.to - f.n.y * t },
        { x: f.a.x + f.u.x * piece.from - f.n.x * t, y: f.a.y + f.u.y * piece.from - f.n.y * t },
      ];
      const b = bboxOf(pts);
      boxes.push({
        id: `wall${f.index}-${i}`, kind: 'wall',
        min: { x: b.minX, y: b.minY, z: piece.z0 },
        max: { x: b.maxX, y: b.maxY, z: piece.z1 },
      });
    });
  }

  // What an open door is allowed to run into: every other unit's footprint, and the leaves already opened.
  // Only what stands ACROSS the room from a door can be hit by it: a unit on the same wall is beside the leaf, and
  // its footprint touches the leaf's hinge line by construction. A corner unit, a run on the opposite wall or an
  // island is the real obstruction.
  const obstacles: Array<{ id: string; wall: number | null; poly: Vec[] }> = [];
  for (const q of p.units) {
    const fp = unitFootprint(p.room, q);
    if (fp && fp.length >= 3) obstacles.push({ id: q.id, wall: q.shape === 'straight' ? q.wall : null, poly: fp });
  }
  const openLeaves: Vec[][] = [];

  for (const u of p.units) {
    const [bottom, z1] = unitZ(u);
    const z0 = bottom + plinthHeight(u);
    const plinth = plinthPart(p,u);
    if (plinth) polygons.push({ ...plinth, kind:'unit', layer:layerOf(u) });
    const appliances = applianceParts(p,u);
    if (appliances.length) for (const part of appliances) polygons.push({ ...part, kind:'unit', layer:layerOf(u) });
    const glazed = [...glassFrontParts(p,u), ...shelfParts(p,u), ...underUnitLedParts(p,u)];
    // A unit with no glass has no shelves in the scene at all. When the view can open it, the inside has to exist:
    // the same boards the glazed bay gets, so a door swung open shows a cabinet and not a hollow box.
    if (opt.internals && u.shape === 'straight' && !u.panel && !frontsOf(u).some((f) => f.face === 'glass')) {
      for (const part of carcassShelves(p, u)) polygons.push({ ...part, kind: 'unit', layer: layerOf(u) });
    }
    const bay = glassCarcassParts(p,u);
    for (const part of [...glazed, ...bay]) polygons.push({ ...part, kind:'unit', layer:layerOf(u) });
    const sink = sinkParts(p,u,worktopOf(p).thickness,frontsOf(u));
    if (sink.length) {
      for (const part of sink) polygons.push({ ...part, kind:'unit', layer:layerOf(u) });
      // A dedicated sink base is drawn by its own parts, hollow for the basin. An older «حوض» keeps its
      // carcass and gains the bowl, the rim and the tap inside it, so the unit does not disappear.
      if (hasSinkBase(u)) continue;
    }
    const pts = unitFootprint(p.room, u);
    const b = bboxOf(pts);
    const layer = layerOf(u);
    // A corner unit's two leaves, from cornerFronts — the same list the elevation draws. Without them his
    // corner was a blank carcass in the one view he designs in, while the render desk drew leaves on it.
    if (u.shape === 'corner') {
      const n = p.room.length;
      const prevWall = (u.vertex - 1 + n) % n;
      cornerFronts(u).forEach((leaf, i) => {
        const f = frames[leaf.side === 'A' ? u.vertex : prevWall];
        if (!f) return;
        const out = leaf.side === 'A' ? u.depthA : u.depthB;
        const at = (along: number, y: number) => frameToWorld(f, along, y);
        polygons.push({
          id: `${u.id}-front${i}`, kind: 'unit', layer,
          points: [at(leaf.along, out), at(leaf.along + leaf.width, out), at(leaf.along + leaf.width, out + 20), at(leaf.along, out + 20)],
          z0: u.elevation + 2, z1: u.elevation + 2 + leaf.height, unitId: u.id, cue: leaf.face === 'glass' ? 'front-glass' : 'front',
        });
      });
    }
    // The fronts, as plates on the face that looks into the room: the 3D view drew carcasses and no doors,
    // so a unit with a fixed strip at the top of it (every sink unit he builds) showed nothing there, and the
    // run read as a row of plain boxes. A glass leaf is left to glassFrontParts, which draws its frame and pane.
    // An appliance has no cabinet leaves. A fridge with two doors of the kitchen's own wood in front of its steel
    // face is a cupboard with a fridge behind it, and that is exactly what he saw. The elevation has drawn an
    // appliance as an appliance since build 151 (`drawsAsAppliance`); the 3D drew leaves over it. Explicit fronts
    // still win: a unit the owner gave doors to keeps them.
    const applianceKind = applianceKindOf(u);
    const bareAppliance = applianceKind !== null && applianceKind !== 'sink' && !u.fronts;
    if (u.shape === 'straight' && !bareAppliance) {
      const f = frames[u.wall];
      if (f) {
        const at = (x: number, y: number) => frameToWorld(f, u.along + x, y);
        const openThis = opt.swing?.mode === 'all' || (opt.swing?.mode === 'one' && opt.swing.unitId === u.id);
        frontsOf(u).forEach((fr, i) => {
          if (fr.face === 'glass') return;
          let pts = [at(fr.x, u.depth), at(fr.x + fr.width, u.depth), at(fr.x + fr.width, u.depth + 20), at(fr.x, u.depth + 20)];
          if (openThis) {
            if (fr.kind === 'drawer') {
              // A drawer front comes straight out: the same plate, further into the room. Each drawer in the bank
              // comes out a little less than the one above it: pulled the same distance, the front above hides the
              // inside of the drawer below and the bank reads as a stack of planks with one open drawer in it.
              const pull = Math.min(420, u.depth * 0.7) * (1 - 0.22 * Math.min(i, 3));
              pts = pts.map((q) => ({ x: q.x + f.n.x * pull, y: q.y + f.n.y * pull }));
              // A pulled drawer is a box, not a plate: the bottom and the two sides come out with the front, or the
              // eye reads a row of thin boards stacked like a ladder instead of a drawer with something inside it.
              const box = drawerBox(f, u, fr, pull, bottom);
              polygons.push(...box.map((q) => ({ ...q, kind: 'unit' as const, layer, unitId: u.id })));
            } else if (fr.hinge !== 'top') {
              // A door is a leaf hanging on an edge: it turns about that edge, so the plate's own plan points are
              // rotated about the hinge rather than the plate being moved. Done here, in the geometry, so the view
              // draws an open door with the code it already has for a closed one — same materials, same edges.
              // A front with no hinge recorded still has to open somewhere: alternate down the bank, so a pair of
              // doors opens away from each other instead of into each other. Where the model does record the hinge,
              // the model wins.
              const hingeRight = fr.hinge ? fr.hinge === 'right' : i % 2 === 1;
              const hingeAt = hingeRight ? fr.x + fr.width : fr.x;
              const h = at(hingeAt, u.depth);
              const sign = hingeRight ? -1 : 1;
              const closed = pts;
              const turn = (a: number): Vec[] => {
                const cos = Math.cos(sign * a), sin = Math.sin(sign * a);
                return closed.map((q) => {
                  const dx = q.x - h.x, dy = q.y - h.y;
                  return { x: h.x + dx * cos - dy * sin, y: h.y + dx * sin + dy * cos };
                });
              };
              // A leaf opens as far as it can without going through a unit beside it or another leaf. The widest
              // angle that fits wins, and if none fits it stays shut — an open door drawn through a cabinet is a
              // drawing that lies about the kitchen.
              let chosen: Vec[] | null = null;
              for (const a of DOOR_ANGLES) {
                const quad = turn(a);
                const hits = obstacles.some((o) => o.id !== u.id && o.wall !== u.wall && overlaps(quad, o.poly))
                  || openLeaves.some((other) => overlaps(quad, other));
                if (!hits) { chosen = quad; break; }
              }
              if (chosen) { pts = chosen; openLeaves.push(chosen); }
            }
          }
          polygons.push({
            id: `${u.id}-front${i}`, kind: 'unit', layer,
            points: pts,
            z0: bottom + fr.y, z1: bottom + fr.y + fr.height, unitId: u.id, cue: 'front',
          });
        });
      }
    }
    // a glazed unit is drawn by its shell, so the bay stays open; a solid box would hide the shelves and the light
    if (bay.length) continue;
    if (u.shape === 'straight' && radiusOf(u, 'start') <= 0 && radiusOf(u, 'end') <= 0) {
      boxes.push({
        id: u.id, kind: 'unit', unitId: u.id, layer,
        min: { x: b.minX, y: b.minY, z: z0 },
        max: { x: b.maxX, y: b.maxY, z: z1 },
      });
    } else {
      polygons.push({ id: u.id, kind: u.shape === 'corner' ? 'corner' : 'unit', points: pts, z0, z1, unitId: u.id, layer });
    }
  }

  // Window glass and frames sit inside their opening.
  for (const o of p.openings) {
    const f = frames[o.wall];
    if (!f) continue;
    // The opening is as thick as the wall it is cut in, not a line. Built from its two ends alone it had no
    // depth at all, so the frame bars round it came out zero-thick and the glass, which is given 30 mm, sat in
    // front of them: the window read as a bare pale sheet with no frame and no mullions.
    const a0 = { x: f.a.x + f.u.x * o.along, y: f.a.y + f.u.y * o.along };
    const a1 = { x: f.a.x + f.u.x * (o.along + o.width), y: f.a.y + f.u.y * (o.along + o.width) };
    const pts = [
      a0, a1,
      { x: a1.x - f.n.x * t, y: a1.y - f.n.y * t },
      { x: a0.x - f.n.x * t, y: a0.y - f.n.y * t },
    ];
    const b = bboxOf(pts);
    boxes.push({
      id: o.id, kind: 'opening',
      min: { x: b.minX, y: b.minY, z: o.sill },
      max: { x: b.maxX, y: b.maxY, z: o.head },
    });
  }

  return { boxes, polygons, bounds: bboxOf(p.room) };
}

/** Everything the 3D draws for one unit, in metres, ready for the renderer. */
export function unitBoxMetres(b: SceneBox): { position: [number, number, number]; size: [number, number, number] } {
  const sx = mm(b.max.x - b.min.x);
  const sy = mm(b.max.y - b.min.y);
  const sz = mm(b.max.z - b.min.z);
  return {
    position: [mm((b.min.x + b.max.x) / 2), mm((b.min.y + b.max.y) / 2), mm((b.min.z + b.max.z) / 2)],
    size: [Math.max(sx, 0.001), Math.max(sy, 0.001), Math.max(sz, 0.001)],
  };
}
