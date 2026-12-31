import type { Front, Project, Unit } from '../core/types';
import { radiusOf, unitFootprint, unitZ, layerOf, unitFaceOf } from '../core/units';
import { frameToWorld, wallFrames } from '../core/room';
import type { Vec } from '../core/geometry';
import { pointInPolygon } from '../core/geometry';
import { mm } from './units';
import { hasSinkBase, isSinkUnit, plinthPart, sinkBowlFloor, sinkModel, sinkParts, plinthHeight, sinkTowelBar } from '../core/baseDetails';
import { applianceParts } from '../core/applianceParts';
import { applianceKindOf } from '../core/applianceNames';
import { carriesWorktop, WORKTOP_UPSTAND, worktopOf, worktopUpstands } from '../core/worktop';
import { frontsAreDrawn, frontsOf } from '../core/fronts2';
import { FRONT_GAP } from '../core/fronts';
import {
  cornerCarcassParts, cornerGeom, cornerGrip, cornerInterior, cornerLeaves, cornerOpen, leafQuad, leafOutward,
  type CornerOpenLeaf,
} from '../core/corner';
import { finishesOf } from '../core/finish';
import { carcassShelves, frameColourOf, glassCarcassParts, glassFrontParts, shelfParts, underUnitLedParts } from '../core/glassFront';
import { resolveSwings, type LeafSpec, type SwingDecision, type SwingObstacle } from '../core/leafSwing';

/**
 * Where the grip sits on a leaf, in plan mm: `alongMm` from the leaf's hinge end along its LENGTH, whichever pair of
 * quad points carries the length. A leaf quad does not promise that points[0]→points[1] is the long edge - on a
 * mirrored corner it lists the short edge first - and measuring along that edge put the bar 327 mm along a 20 mm
 * edge: a grip standing on its own in mid-air beside the cabinet. Returns the point and the outward direction is
 * taken from the quad, so the caller keeps drawing the same bar it always did.
 */
/** The integrated handle profile: how tall it is, how far it stands proud, and its colour. */
export const PROFILE_MM = 25;
export const PROFILE_PROUD_MM = 18;
export const PROFILE_COLOUR = '#2B2B2B';

export function gripSpotOnLeaf(points: Vec[], alongMm: number): { at: Vec; along: Vec } | null {
  if (points.length < 3) return null;
  const edges = points.map((q, i) => {
    const r = points[(i + 1) % points.length]!;
    return { start: q, end: r, len: Math.hypot(r.x - q.x, r.y - q.y) };
  });
  const longest = edges.reduce((a, b) => (b.len > a.len ? b : a), edges[0]!);
  if (!(longest.len > 0)) return null;
  const axis = { x: (longest.end.x - longest.start.x) / longest.len, y: (longest.end.y - longest.start.y) / longest.len };
  const ends = [
    { start: longest.start, along: axis },
    { start: longest.end, along: { x: -axis.x, y: -axis.y } },
  ];
  const spot = (e: { start: Vec; along: Vec }): Vec => ({ x: e.start.x + e.along.x * alongMm, y: e.start.y + e.along.y * alongMm });
  const pick = pointInPolygon(spot(ends[0]!), points) || !pointInPolygon(spot(ends[1]!), points) ? ends[0]! : ends[1]!;
  return { at: spot(pick), along: pick.along };
}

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
  /** How polished a metal part is. Omitted means the sharp 0.22 every metal part used to get. */
  rough?: number;
  cue?: string;
  unitId?: string;
  layer?: 'floor' | 'wall';
}

/**
 * A round tube along a path: a tap's gooseneck, and anything else that bends.
 *
 * The scene's other primitive is a prism — a plan shape pushed up between two heights — so a bend could only be
 * sliced, and sliced squares read as a stack of coins. A tube is the shape itself.
 */
export interface SceneTube {
  id: string;
  kind: SceneKind;
  /** The path, in room millimetres: x and y in plan, z above the floor. */
  path: Array<{ x: number; y: number; z: number }>;
  radiusMm: number;
  colour?: string;
  metal?: number;
  cue?: string;
  unitId?: string;
}

export interface Scene {
  boxes: SceneBox[];
  tubes: SceneTube[];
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
function overlaps(a: Vec[], b: Vec[], tol = 25): boolean {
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
      if (aMax <= bMin + tol || bMax <= aMin + tol) return false;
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

/**
 * The face width of the window's aluminium, in millimetres. One number: the 3D bars, the sill and any test that
 * measures a frame against a cabinet all read it from here.
 */
export const FRAME_MM = 50;
/** How deep the bar is, and how far behind the room's face of the wall its front edge sits: the reveal. */
export const FRAME_DEPTH_MM = 45;
export const FRAME_SETBACK_MM = 5;
/** The meeting stile between two leaves, and the sash each leaf carries inside it. */
export const MULLION_MM = 60;
export const SASH_MM = 40;
/** How much deeper in the wall the sashes sit than the outer frame: the reveal that buries the window. */
export const SASH_DEPTH_MM = 25;

export function buildScene(
  p: Project,
  // The mode is the app's `SwingMode`, named once more here: a type copied by hand into a second file goes stale the
  // day the first one grows (it did - a widening in `viewMode.ts` broke `tsc` here), so the two lists are kept equal by
  // hand and by a test. There is no `auto`: the builder is told the swing, it does not decide one.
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
  const tubes: SceneTube[] = [];
  const obstacles: Array<{ id: string; wall: number | null; poly: Vec[] }> = [];
  for (const q of p.units) {
    const fp = unitFootprint(p.room, q);
    if (fp && fp.length >= 3) obstacles.push({ id: q.id, wall: q.shape === 'straight' ? q.wall : null, poly: fp });
  }
  const openLeaves: Vec[][] = [];

  /**
   * Every leaf in the room decided in one pass, before a single front is drawn (`core/leafSwing`).
   *
   * Deciding a leaf as it is built made the picture depend on the order the units happen to be in. The whole room is
   * seen at once here: every leaf, every carcass, every separator, every pulled drawer.
   */
  const leafPlan = new Map<string, SwingDecision>();
  const cornerPlan = new Map<string, CornerOpenLeaf[]>();
  if (opt.swing && opt.swing.mode !== 'closed') {
    const leaves: LeafSpec[] = [];
    const keys: string[] = [];
    const swingObstacles: SwingObstacle[] = obstacles.map((o) => {
      const q = p.units.find((x) => x.id === o.id);
      // A body that stands IN the run blocks a leaf even on its own wall: a separator, a panel, a tall appliance.
      // A cabinet beside the leaf does not - it shares the leaf's hinge line by construction.
      // A separator stands in the run. So does an appliance that draws no leaves of its own - a fridge, a tall unit. A
      // sink base is categorised as an appliance but draws a fixed front over two doors, and it is a neighbour like any
      // other: counting it as a body in the run shut the doors of the units beside it.
      let inRun = false;
      if (q) {
        let drawsFronts = false;
        try { drawsFronts = frontsAreDrawn(q); } catch { drawsFronts = false; }
        inRun = !!q.panel || (q.category === 'appliance' && !drawsFronts);
      }
      return { unitId: o.id, wall: o.wall, inRun, poly: o.poly };
    });
    for (const u of p.units) {
      if (u.shape !== 'straight' || !frontsAreDrawn(u)) continue;
      const openThis = opt.swing.mode === 'all' || (opt.swing.mode === 'one' && opt.swing.unitId === u.id);
      if (!openThis) continue;
      const f = frames[u.wall];
      if (!f) continue;
      const atP = (x: number, y: number): Vec => frameToWorld(f, u.along + x, y);
      frontsOf(u).forEach((fr, i) => {
        if (fr.face === 'glass') return;
        const J = 2;
        const jx0 = fr.width > 3 * J ? fr.x + J : fr.x;
        const jx1 = fr.width > 3 * J ? fr.x + fr.width - J : fr.x + fr.width;
        // A drawer is NOT an obstacle for a door. A pulled drawer is the app's own choice; a door that cannot open
        // because a drawer was drawn in front of it is the app closing a door to show a drawer. The drawer gives way
        // below: it is pulled only as far as the doors around it allow.
        if (fr.kind === 'drawer') return;
        if (fr.kind === 'panel') {
          // A fixed panel is a plate in the leaf plane that never moves: a door beside it that swings across it is a door
          // through a panel. It was not an obstacle at all, and the pair it produced was the last straight-leaf crossing
          // on his kitchen (u_us18sj5f-front0 × u_66t8rqz4-front0, 31 Dec).
          swingObstacles.push({ unitId: u.id, wall: u.wall, leaf: true, poly: [atP(jx0, u.depth), atP(jx1, u.depth), atP(jx1, u.depth + 20), atP(jx0, u.depth + 20)] });
          return;
        }
        if (fr.hinge === 'top') return;
        const hingeRight = fr.hinge ? fr.hinge === 'right' : i % 2 === 1;
        leaves.push({
          unitId: u.id, wall: u.wall,
          closed: [atP(jx0, u.depth), atP(jx1, u.depth), atP(jx1, u.depth + 20), atP(jx0, u.depth + 20)],
          hinge: atP(hingeRight ? fr.x + fr.width : fr.x, u.depth),
          side: hingeRight ? -1 : 1,
        });
        keys.push(`${u.id}:${i}`);
      });
    }
    const decisions = resolveSwings(leaves, swingObstacles);
    decisions.forEach((d, k) => leafPlan.set(keys[k]!, d));
    for (const d of decisions) if (d.open) swingObstacles.push({ unitId: leaves[d.index]!.unitId, wall: null, leaf: true, poly: d.quad });
    // The corners last: their own mechanism tries every angle and side, and it is told what the run already took.
    for (const cu of p.units) {
      if (cu.shape !== 'corner') continue;
      const openCorner = opt.swing.mode === 'all' || (opt.swing.mode === 'one' && opt.swing.unitId === cu.id);
      if (!openCorner) continue;
      cornerPlan.set(cu.id, cornerOpen(p.room, cu, {
        // A corner leaf is held to the same millimetre a straight leaf is: the 25 mm the carcass test allows is the
        // thickness of a door, and a corner leaf allowed 25 mm into a cabinet is a leaf cut 25 mm into it.
        blocks: (poly) => swingObstacles.some((o) => o.unitId !== cu.id && overlaps(poly, o.poly, 1)),
      }).leaves);
    }
  }

  for (const u of p.units) {
    let hollowCorner = false;
    const [bottom, z1] = unitZ(u);
    // «الفاصل لوح ألومنيوم حقيقي»: a separator is a 20 mm board standing between two cabinets, and the scene had no
    // body for it at all - it was a line on the plan and a page of its own in the sheet, and in the 3D view the space
    // between the two runs stood open, which is «إيه الفتحة دي؟» in a render. It gets a body like any other unit, with
    // its own id, so the drawing shows it and no rule can hide it.
    if (u.panel) {
      const ptsP = unitFootprint(p.room, u);
      if (ptsP.length >= 3) {
        polygons.push({
          id: `${u.id}-body`, kind: 'unit', layer: layerOf(u), points: ptsP,
          z0: bottom, z1: bottom + u.height, unitId: u.id,
          ...(u.colour ? { colour: u.colour } : {}),
        });
      }
      continue;
    }
    // A corner's body already starts on top of its plinth (its elevation is the plinth top), so the plinth is not
    // added again: doing that lifted every corner 80 mm off its own feet.
    const z0 = u.shape === 'corner' ? bottom : bottom + plinthHeight(u);
    const plinth = plinthPart(p,u);
    // «البطانة مربوطة بالوحدة، بلون جسمها، مش فراغ»: the plinth defaulted to a near-black #433C34, so every run
    // floated on a black gap. It is the cabinet's own foot and takes the carcass colour unless he set one himself.
    // A dark recess, not a panel in the body colour. Measured on the KitchenDraw render he sent and said to copy
    // exactly: the plinth reads 0-3 of 255 against a 90-100 door, at four points across two runs. In the body colour
    // it came out brighter than the door above it, which no kitchen does and which is what made the runs float.
    if (plinth) polygons.push({ ...plinth, kind:'unit', layer:layerOf(u), colour: u.plinth?.colour ? plinth.colour : '#332E29' });
    const appliances = applianceParts(p,u);
    if (appliances.length) for (const part of appliances) polygons.push({ ...part, kind:'unit', layer:layerOf(u) });
    const glazed = [...glassFrontParts(p, u, frameColourOf(p)), ...shelfParts(p,u), ...underUnitLedParts(p,u)];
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
      // The towel bar goes on with the sink's own parts: a dedicated sink base is drawn from `sinkParts`, so the
      // fronts loop below never runs for it and a bar pushed there would never be drawn at all.
      const towelPart = sinkTowelBar(p, u);
      if (towelPart) {
        polygons.push({
          id: `${u.id}-towel`, kind: 'unit', layer: layerOf(u), points: towelPart.points,
          // Steel, not charcoal. At 0x3A3D42 with metalness 0.65 the bar had almost nothing in the room to reflect and
          // rendered at 16 — a black line across the unit under the worktop, which reads as a slot cut in the door.
          z0: towelPart.z0, z1: towelPart.z1, unitId: u.id, cue: 'towel-bar', colour: '#8E9498', metal: 0.85,
        });
      }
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
      // The corner's own door, from the mechanism it is built with (core/corner). Closed, it is the leaves in their
      // shut place; open, the leaves have turned on their hinges and the mechanism behind them is drawn.
      const openThis = opt.swing?.mode === 'all' || (opt.swing?.mode === 'one' && opt.swing.unitId === u.id);
      const g = cornerGeom(p.room, u);
      const leaves = cornerLeaves(u);
      const poses: CornerOpenLeaf[] = openThis
        ? cornerOpen(p.room, u, { blocks: (poly) => obstacles.some((o) => o.id !== u.id && overlaps(poly, o.poly)) }).leaves
        : leaves.map((l, i) => ({
            id: `${u.id}-front${i}`, side: l.side, face: l.face, points: leafQuad(g, l),
            z0: u.elevation + l.y, z1: u.elevation + l.y + l.height, open: false, turned: 0, drawer: l.drawer,
          }));
      for (const pose of poses) {
        polygons.push({
          id: pose.id, kind: 'unit', layer, points: pose.points, z0: pose.z0, z1: pose.z1, unitId: u.id,
          cue: pose.face === 'glass' ? 'front-glass' : 'front',
          ...(u.colour ? { colour: u.colour } : {}),
        });
      }
      // The grip: a corner has no screwed-on handle in his kitchens, so the leaf carries the same groove a straight
      // sash does — a thin bar on its face at the spot the mechanism puts it, riding with the leaf when it opens.
      // A corner leaf takes the SAME integrated profile as every other leaf when that is the handle he chose. The
      // silver grip bar belongs to the handleless groove, and drawing both put a bar down the side of the corner
      // door in the middle of a kitchen that has no bars in it at all.
      const grip = u.handleStyle === 'integrated' ? null : cornerGrip(u);
      if (u.handleStyle === 'integrated') {
        for (const pose of poses) {
          const out = leafOutward(pose.points);
          // The outward face is the edge of the leaf that points into the room.
          let best = 0, bestDot = -Infinity;
          for (let k = 0; k < pose.points.length; k++) {
            const a = pose.points[k]!, b = pose.points[(k + 1) % pose.points.length]!;
            const d = out.x * ((a.x + b.x) / 2) + out.y * ((a.y + b.y) / 2);
            const edge = Math.abs(out.x * (b.y - a.y) - out.y * (b.x - a.x)) > 1e-6 ? d : -Infinity;
            if (edge > bestDot) { bestDot = edge; best = k; }
          }
          const p0 = pose.points[best]!, p1 = pose.points[(best + 1) % pose.points.length]!;
          const z0 = u.elevation >= 1000 ? pose.z0 : pose.z1 - PROFILE_MM;
          polygons.push({
            id: `${pose.id}-profile`, kind: 'unit', layer,
            points: [p0, p1, { x: p1.x + out.x * PROFILE_PROUD_MM, y: p1.y + out.y * PROFILE_PROUD_MM }, { x: p0.x + out.x * PROFILE_PROUD_MM, y: p0.y + out.y * PROFILE_PROUD_MM }],
            z0, z1: z0 + PROFILE_MM, unitId: u.id, cue: 'profile', colour: PROFILE_COLOUR, metal: 0.25,
          });
        }
      }
      const gripPose = poses.find((q) => q.side === grip?.side);
      if (grip && gripPose) {
        const spotOn = gripSpotOnLeaf(gripPose.points, grip.alongMm);
        const along = spotOn?.along ?? { x: 1, y: 0 };
        const at0 = spotOn?.at ?? gripPose.points[0]!;
        const out = leafOutward(gripPose.points);
        const half = grip.vertical ? grip.bar.h / 2 : grip.bar.w / 2;
        const p0 = { x: at0.x - along.x * half, y: at0.y - along.y * half };
        const p1 = { x: at0.x + along.x * half, y: at0.y + along.y * half };
        // A grip stands proud of the leaf by 20 mm and is 18 mm thick: at 8 mm it read as a dark stick drawn on the door.
        const depth = 20;
        polygons.push({
          id: `${u.id}-grip-${grip.side}`, kind: 'unit', layer,
          points: [p0, p1, { x: p1.x + out.x * depth, y: p1.y + out.y * depth }, { x: p0.x + out.x * depth, y: p0.y + out.y * depth }],
          z0: gripPose.z0 + grip.heightMm, z1: gripPose.z0 + grip.heightMm + (grip.vertical ? grip.bar.w : grip.bar.h),
          unitId: u.id, cue: 'grip', metal: 0.4,
        });
      }
      // What is behind the door: trays, baskets, drawer boxes or shelves, from the same mechanism. The carcass turns
      // from a solid prism into a shell so those parts can be seen, the same way a glazed bay is drawn open.
      if (openThis || opt.internals) {
        hollowCorner = true;
        for (const part of cornerCarcassParts(p.room, u)) polygons.push({ ...part, kind: 'unit', layer });
        for (const part of cornerInterior(p.room, u, { open: openThis })) polygons.push({ ...part, kind: 'unit', layer });
      }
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
    if (u.shape === 'straight' && !bareAppliance && !u.pullout) {
      const f = frames[u.wall];
      if (f) {
        const at = (x: number, y: number) => frameToWorld(f, u.along + x, y);
        const openThis = opt.swing?.mode === 'all' || (opt.swing?.mode === 'one' && opt.swing.unitId === u.id);
        // The display row and the thin box above it, on a wall unit: on top of the cabinet, never instead of it.
        if (u.category === 'wall') {
          let z = u.elevation + u.height;
          const plan = (y0: number, y1: number): Vec[] => [at(u.along, y0), at(u.along + u.width, y0), at(u.along + u.width, y1), at(u.along, y1)];
          if (u.displayRow && u.displayRow.heightMm > 0) {
            // The display row is a GLAZED cabinet, not a solid band: a black aluminium frame as a section (a post at
            // each end, a rail top and bottom, 40 mm) round a dark glass face, a pale bay behind it and one glass
            // shelf. A solid block was a painted strip, and a painted strip is what he could not read as glass.
            const h = u.displayRow.heightMm, zTop = z + h;
            const FRAME = 40, GLASS = 6;
            const rect = (x0: number, x1: number, y0: number, y1: number): Vec[] =>
              [at(u.along + x0, y0), at(u.along + x1, y0), at(u.along + x1, y1), at(u.along + x0, y1)];
            const push = (id: string, pts: Vec[], a: number, b: number, colour: string, cue: string, metal?: number, rough?: number) =>
              polygons.push({ id: `${u.id}-${id}`, kind: 'unit', layer, points: pts, z0: a, z1: b, unitId: u.id, cue, colour, metal, rough });
            const BLACK = '#141618';
            push('display-back', rect(0, u.width, 0, 16), z, zTop, '#F4F1E8', 'display-bay');
            push('display-post-l', rect(0, FRAME, 0, u.depth), z, zTop, BLACK, 'display-frame', 0.05, 0.8);
            push('display-post-r', rect(u.width - FRAME, u.width, 0, u.depth), z, zTop, BLACK, 'display-frame', 0.05, 0.8);
            push('display-rail-b', rect(FRAME, u.width - FRAME, 0, u.depth), z, z + FRAME, BLACK, 'display-frame', 0.05, 0.8);
            push('display-rail-t', rect(FRAME, u.width - FRAME, 0, u.depth), zTop - FRAME, zTop, BLACK, 'display-frame', 0.05, 0.8);
            push('display-glass', rect(FRAME, u.width - FRAME, u.depth - GLASS, u.depth), z + FRAME, zTop - FRAME, '#2C343A', 'display-glass');
            push('display-shelf', rect(FRAME, u.width - FRAME, 20, u.depth - 20), z + h / 2 - 4, z + h / 2 + 4, '#C9D3D8', 'display-shelf-glass');
            if (u.displayRow.led) {
              polygons.push({ id: `${u.id}-display-led`, kind: 'unit', layer, points: plan(u.depth - 60, u.depth - 30), z0: zTop - FRAME - 20, z1: zTop - FRAME - 10, unitId: u.id, cue: 'led-strip' });
            }
            z = zTop;
          }
          if (u.topBox && u.topBox.heightMm > 0) {
            polygons.push({ id: `${u.id}-topbox`, kind: 'unit', layer, points: plan(0, u.depth), z0: z, z1: z + u.topBox.heightMm, unitId: u.id, cue: 'top-box' });
          }
        }
        // An appliance niche: the same open bay, but what stands in it is an appliance, not a row of shelves. A dark
        // interior and a 20 mm reveal round the opening, which is how a built-in oven or microwave is fitted in a tall
        // column — the appliance sits IN a hole with a lip, it is not a flat face flush with the doors.
        // A 20 mm filler is not a bay: his spacers carry `niche: true`, so every filler in the run drew a dark
        // interior 20 mm wide and 1.8 m tall — the black bars standing at the wall corners in the frame.
        if (u.niche && u.category !== 'wall' && u.width >= 100) {
          const R = 20;
          const dark = '#2A2F33';
          polygons.push({ id: `${u.id}-niche-back`, kind: 'unit', layer, points: [at(u.along + 10, 10), at(u.along + u.width - 10, 10), at(u.along + u.width - 10, u.depth - 40), at(u.along + 10, u.depth - 40)], z0: u.elevation + 40, z1: u.elevation + u.height - 40, unitId: u.id, cue: 'niche-interior', colour: dark });
          polygons.push({ id: `${u.id}-niche-lip-b`, kind: 'unit', layer, points: [at(u.along, u.depth - 40), at(u.along + u.width, u.depth - 40), at(u.along + u.width, u.depth), at(u.along, u.depth)], z0: u.elevation, z1: u.elevation + R, unitId: u.id, cue: 'niche-reveal' });
          polygons.push({ id: `${u.id}-niche-lip-t`, kind: 'unit', layer, points: [at(u.along, u.depth - 40), at(u.along + u.width, u.depth - 40), at(u.along + u.width, u.depth), at(u.along, u.depth)], z0: u.elevation + u.height - R, z1: u.elevation + u.height, unitId: u.id, cue: 'niche-reveal' });
          polygons.push({ id: `${u.id}-niche-lip-l`, kind: 'unit', layer, points: [at(u.along, u.depth - 40), at(u.along + R, u.depth - 40), at(u.along + R, u.depth), at(u.along, u.depth)], z0: u.elevation + R, z1: u.elevation + u.height - R, unitId: u.id, cue: 'niche-reveal' });
          polygons.push({ id: `${u.id}-niche-lip-r`, kind: 'unit', layer, points: [at(u.along + u.width - R, u.depth - 40), at(u.along + u.width, u.depth - 40), at(u.along + u.width, u.depth), at(u.along + u.width - R, u.depth)], z0: u.elevation + R, z1: u.elevation + u.height - R, unitId: u.id, cue: 'niche-reveal' });
        }
        // A niche has no front at all: it is an open bay, so the leaves are not drawn and the inside is what is seen.
        if (u.niche && u.category === 'wall') {
          polygons.push({ id: `${u.id}-niche-led`, kind: 'unit', layer, points: [at(u.along + 30, u.depth - 60), at(u.along + u.width - 30, u.depth - 60), at(u.along + u.width - 30, u.depth - 30), at(u.along + 30, u.depth - 30)], z0: u.elevation + u.height - 24, z1: u.elevation + u.height - 12, unitId: u.id, cue: 'led-strip' });
          const shelves = Math.max(1, Math.round(u.height / 350) - 1);
          for (let k = 1; k <= shelves; k++) {
            const z = u.elevation + (u.height * k) / (shelves + 1);
            polygons.push({ id: `${u.id}-niche-shelf${k}`, kind: 'unit', layer, points: [at(u.along + 20, 20), at(u.along + u.width - 20, 20), at(u.along + u.width - 20, u.depth - 20), at(u.along + 20, u.depth - 20)], z0: z, z1: z + 18, unitId: u.id, cue: 'shelf' });
          }
        }
        // The vegetable baskets: three wire baskets inside the bay, one above the other, and the bay may be left open
        // with a mesh panel on its side instead of a door.
        if (u.baskets && u.baskets.count > 0) {
          const n = Math.max(1, Math.min(5, Math.round(u.baskets.count)));
          const band = u.height / n;
          for (let k = 0; k < n; k++) {
            const zb = bottom + band * k + 40;
            polygons.push({
              id: `${u.id}-basket${k}`, kind: 'unit', layer,
              points: [at(40, 40), at(u.width - 40, 40), at(u.width - 40, u.depth - 60), at(40, u.depth - 60)],
              z0: zb, z1: zb + Math.min(180, band * 0.6), unitId: u.id, cue: 'basket', metal: 0.7,
            });
          }
          if (u.baskets.open) {
            polygons.push({
              id: `${u.id}-basket-mesh`, kind: 'unit', layer,
              points: [at(u.width - 24, 20), at(u.width - 4, 20), at(u.width - 4, u.depth - 20), at(u.width - 24, u.depth - 20)],
              z0: bottom, z1: u.elevation + u.height, unitId: u.id, cue: 'mesh-panel', metal: 0.5,
            });
          }
        }
        // An open shelf column: no front at all, and a shelf every 350 mm up the carcass.
        if (u.openShelves) {
          const n = Math.max(2, Math.round(u.height / 350));
          for (let k = 1; k < n; k++) {
            const z = bottom + (u.height * k) / n;
            polygons.push({ id: `${u.id}-oshelf${k}`, kind: 'unit', layer, points: [at(20, 20), at(u.width - 20, 20), at(u.width - 20, u.depth - 20), at(20, u.depth - 20)], z0: z, z1: z + 18, unitId: u.id, cue: 'shelf' });
          }
        }
        // The utensil rail: one bar under a wall unit, 20 mm off the wall, that the tools hang from.
        if (u.rail) {
          polygons.push({
            id: `${u.id}-rail`, kind: 'unit', layer,
            points: [at(u.along + 40, 20), at(u.along + u.width - 40, 20), at(u.along + u.width - 40, 45), at(u.along + 40, 45)],
            z0: u.elevation - 40, z1: u.elevation - 20, unitId: u.id, cue: 'utensil-rail', metal: 0.8,
          });
        }
        frontsOf(u).forEach((fr, i) => {
          if (!frontsAreDrawn(u)) return;
          // A glass leaf carries the integrated profile too: the cut list already cuts it, and a bar that is cut and
          // not drawn is a bar the workshop fits to a drawing that does not show it.
          if (fr.face === 'glass') {
            if (u.handleStyle === 'integrated') {
              const x0 = fr.x, x1 = fr.x + fr.width;
              polygons.push({
                id: `${u.id}-profile-glass${i}`, kind: 'unit', layer,
                points: [at(x0, u.depth), at(x1, u.depth), at(x1, u.depth + PROFILE_PROUD_MM), at(x0, u.depth + PROFILE_PROUD_MM)],
                z0: bottom + fr.y + fr.height - PROFILE_MM, z1: bottom + fr.y + fr.height,
                unitId: u.id, cue: 'profile', colour: PROFILE_COLOUR, metal: 0.25,
              });
            }
            return;
          }
          // «سكتش مش صورة»: every leaf butted its neighbour exactly, so a run of doors read as one grey slab with no
          // joints. A 2 mm reveal round each leaf is what a real cabinet has, and it is what makes the fronts read as
          // separate doors instead of a painted wall.
          const JOINT = 2;
          const jx0 = fr.width > 3 * JOINT ? fr.x + JOINT : fr.x;
          const jx1 = fr.width > 3 * JOINT ? fr.x + fr.width - JOINT : fr.x + fr.width;
          let pts = [at(jx0, u.depth), at(jx1, u.depth), at(jx1, u.depth + 20), at(jx0, u.depth + 20)];
          if (openThis) {
            if (fr.kind === 'drawer') {
              // A drawer front comes straight out: the same plate, further into the room. Each drawer in the bank
              // comes out a little less than the one above it: pulled the same distance, the front above hides the
              // inside of the drawer below and the bank reads as a stack of planks with one open drawer in it.
              // As far as the doors allow, and no further: a drawer with no room stays shut.
              const wanted = Math.min(420, u.depth * 0.7) * (1 - 0.22 * Math.min(i, 3));
              // Every leaf that is open, corner leaves included: a drawer that stops for a straight run's door and
              // then runs into a corner's is a drawer through a door.
              const openNow = [...leafPlan.values()].filter((d) => d.open).map((d) => d.quad)
                .concat([...cornerPlan.values()].flat().filter((p) => p.open).map((p) => p.points));
              let pull = 0;
              for (let p = wanted; p >= 0; p -= 30) {
                const quad = pts.map((q) => ({ x: q.x + f.n.x * p, y: q.y + f.n.y * p }));
                if (!openNow.some((o) => overlaps(quad, o, 1))) { pull = p; break; }
              }
              pts = pts.map((q) => ({ x: q.x + f.n.x * pull, y: q.y + f.n.y * pull }));
              // A pulled drawer is a box, not a plate: the bottom and the two sides come out with the front, or the
              // eye reads a row of thin boards stacked like a ladder instead of a drawer with something inside it.
              const box = drawerBox(f, u, fr, pull, bottom);
              polygons.push(...box.map((q) => ({ ...q, kind: 'unit' as const, layer, unitId: u.id })));
            } else if (fr.kind !== 'panel' && fr.hinge !== 'top') {
              // A PANEL is fixed. «اللي تحت الحوض على طول ثابت... انت ما فتحت، اتفتح ليه؟» - the 200 mm strip round the
              // pipe has no hinge, so it was swung open with the doors beside it and printed as a door that opens.
              // A fixed panel is drawn where it is, in every mode.
              // A door is a leaf hanging on an edge: it turns about that edge, so the plate's own plan points are
              // rotated about the hinge rather than the plate being moved. Done here, in the geometry, so the view
              // draws an open door with the code it already has for a closed one — same materials, same edges.
              // A front with no hinge recorded still has to open somewhere: alternate down the bank, so a pair of
              // doors opens away from each other instead of into each other. Where the model does record the hinge,
              // the model wins.
              // Where this leaf goes was decided for the whole room before any front was drawn.
              const planned = leafPlan.get(`${u.id}:${i}`);
              if (planned?.open) { pts = planned.quad; openLeaves.push(planned.quad); }
            }
          }
          polygons.push({
            id: `${u.id}-front${i}`, kind: 'unit', layer,
            points: pts,
            z0: bottom + fr.y + (fr.height > 3 * JOINT ? JOINT : 0), z1: bottom + fr.y + fr.height - (fr.height > 3 * JOINT ? JOINT : 0), unitId: u.id, cue: 'front',
            ...(u.colour ? { colour: u.colour } : {}),
          });
          // The towel bar under the worktop of a sink unit: across the cabinet less 10 mm at each end, 85 mm under the
          // worktop, standing proud of the face. Drawn from the same numbers the elevation uses.
          // (pushed once per unit, after the fronts loop)
          // The integrated profile: the black strip across the whole leaf that IS the handle in his delivered
          // kitchens. It rides with the leaf (it is built from the leaf's own points, so an open door takes it
          // along), it runs the full width, and it sits on the top edge of a base front and the bottom edge of a
          // wall front. It is part of the front, not a bar screwed into the middle of it.
          // A bar handle: the thin bar his kitchens carry — copper, silver or black — standing proud of the leaf,
          // 280 mm long on a door (across the top on a drawer), 25 mm out, 10 thick. Vertical on a door, horizontal
          // on a drawer, near the opening edge, which is where a hand goes.
          if (u.handleStyle === 'bar' && fr.kind !== 'panel') {
            const outB = { x: (pts[2]!.x + pts[3]!.x) / 2 - (pts[0]!.x + pts[1]!.x) / 2, y: (pts[2]!.y + pts[3]!.y) / 2 - (pts[0]!.y + pts[1]!.y) / 2 };
            const lenB = Math.hypot(outB.x, outB.y) || 1;
            const outN = { x: (outB.x / lenB) * 25, y: (outB.y / lenB) * 25 };
            const along = { x: (pts[1]!.x - pts[0]!.x) / (fr.width || 1), y: (pts[1]!.y - pts[0]!.y) / (fr.width || 1) };
            const isDrawer = fr.kind === 'drawer';
            const barLen = Math.min(isDrawer ? Math.min(400, fr.width - 60) : 280, isDrawer ? fr.width - 60 : fr.height - 80);
            const midAlong = fr.width * (fr.hinge === 'right' ? 0.12 : 0.88);
            const cx = pts[3]!.x + along.x * midAlong + outN.x;
            const cy = pts[3]!.y + along.y * midAlong + outN.y;
            const half = barLen / 2;
            const p0 = isDrawer ? { x: cx - along.x * half, y: cy - along.y * half } : { x: cx, y: cy };
            const p1 = isDrawer ? { x: cx + along.x * half, y: cy + along.y * half } : { x: cx, y: cy };
            const t = 5;
            const quad = isDrawer
              ? [p0, p1, { x: p1.x + outN.x * 0.2 + 0, y: p1.y + outN.y * 0.2 }, { x: p0.x + outN.x * 0.2, y: p0.y + outN.y * 0.2 }]
              : [
                  { x: cx - along.x * t, y: cy - along.y * t }, { x: cx + along.x * t, y: cy + along.y * t },
                  { x: cx + along.x * t + outN.x, y: cy + along.y * t + outN.y }, { x: cx - along.x * t + outN.x, y: cy - along.y * t + outN.y },
                ];
            const zMid = bottom + fr.y + fr.height / 2;
            const z0 = isDrawer ? zMid - 5 : zMid - barLen / 2;
            polygons.push({ id: `${u.id}-bar${i}`, kind: 'unit', layer, points: quad, z0, z1: isDrawer ? zMid + 5 : zMid + barLen / 2, unitId: u.id, cue: 'handle-bar', colour: u.barColour ?? '#B08D57', metal: 0.8 });
          }
          if (u.handleStyle === 'integrated' && fr.kind !== 'panel') {
            const outFace = { x: (pts[2]!.x + pts[3]!.x) / 2 - (pts[0]!.x + pts[1]!.x) / 2, y: (pts[2]!.y + pts[3]!.y) / 2 - (pts[0]!.y + pts[1]!.y) / 2 };
            const len = Math.hypot(outFace.x, outFace.y) || 1;
            const proud = { x: (outFace.x / len) * PROFILE_PROUD_MM, y: (outFace.y / len) * PROFILE_PROUD_MM };
            const top = bottom + fr.y + fr.height;
            const z0 = u.elevation >= 1000 ? bottom + fr.y : top - PROFILE_MM;
            polygons.push({
              id: `${u.id}-profile${i}`, kind: 'unit', layer,
              points: [
                pts[3]!, pts[2]!,
                { x: pts[2]!.x + proud.x, y: pts[2]!.y + proud.y },
                { x: pts[3]!.x + proud.x, y: pts[3]!.y + proud.y },
              ],
              z0, z1: z0 + PROFILE_MM, unitId: u.id, cue: 'profile', colour: PROFILE_COLOUR, metal: 0.25,
            });
          }
        });
      }
    }
    // The joint between two leaves is a GAP, not a drawn line: a 2 mm slot with nothing dark behind it showed the
    // pale carcass and read as no joint at all, and the line drawn over the face to stand in for it came back
    // dashed - a drawn line at sub-pixel is a dashed line, and a dashed line is a sketch. A near-black plate 4 mm
    // behind the leaf plane makes every slot between leaves a solid shadow gap, in geometry.
    // Only between two leaves: a slot is what two fronts make between them. One leaf has no slot, so a plate behind it
    // is a part that draws nothing - and it made a free-standing unit count one part fewer than the same unit on a wall.
    // An appliance has no leaves, so it has no slot between leaves: the plate was stuck on the hood's face as a
    // black panel over a unit that never had a front.
    // An appliance with no fronts of its own has no slot between leaves, so the plate was stuck on the hood's face as
    // a black panel. Excluding every appliance took the sink base with it: it is categorised as an appliance but it
    // draws a 200 mm fixed front over two doors, and with no plate behind that 6 mm slot the dark behind it showed as
    // a black bar across the face. The test is whether the unit has fronts of its own, not what it is called.
    const ownFronts = (u.leaves ?? 0) > 0 || (u.doors ?? 0) > 0 || (u.drawers ?? 0) > 0 || (u.drawerHeights?.length ?? 0) > 0;
    // …and only while the leaves are SHUT. The plate is a shadow in a slot between two leaves; with the leaves open
    // there is no slot, and the plate stays where the fronts were - a near-black sheet across the front of a unit whose
    // doors have swung open, which is the cabinet looking shut behind its own open leaves («الدرف طالعة برّه ومقفولة
    // بره في نفس الوقت», owner, 31 Dec).
    const frontsOpen = opt.swing?.mode === 'all' || (opt.swing?.mode === 'one' && opt.swing.unitId === u.id);
    if (!frontsOpen && (u.category !== 'appliance' || ownFronts) && u.shape === 'straight' && frontsAreDrawn(u) && frontsOf(u).length > 1 && u.wall !== undefined) {
      const frs = frontsOf(u);
      const fBack = unitFaceOf(p, u);
      if (fBack) {
        // The plate is cut to the leaves' own extent, 2 mm inside it. Drawn across the unit's full width it stood
        // 4 mm proud of the fronts on each side and 2 mm proud at the top and bottom, so every unit carried a black
        // outline along its edges — the dark line he kept seeing on a door face.
        // 2 mm OUTSIDE the leaves, not 2 mm inside: the slot between two leaves was dark and the slot between two
        // units was not, because each plate stopped at its own unit and the joint showed the pale carcass. The same
        // plate carried 2 mm past the edge covers the joint too — still behind the leaf plane, so it is a shadow in
        // a slot, never a line drawn on a face.
        const px0 = Math.min(...frs.map((q) => q.x)) - 2, px1 = Math.max(...frs.map((q) => q.x + q.width)) + 2;
        const pz0 = bottom + Math.min(...frs.map((q) => q.y)) - 2;
        const pz1 = bottom + Math.max(...frs.map((q) => q.y + q.height)) + 2;
        if (px1 - px0 > 1 && pz1 - pz0 > 1) polygons.push({
          id: `${u.id}-front-shadow`, kind: 'unit', layer,
          points: [fBack(px0, u.depth - 6), fBack(px1, u.depth - 6), fBack(px1, u.depth - 4), fBack(px0, u.depth - 4)],
          z0: pz0, z1: pz1,
          unitId: u.id, cue: 'shadow-plate',
        });
      }
    }
    // The shadow line under a wall unit: a 12 mm near-black strip on its front bottom edge. Without it the
    // cabinet's underside and the stone behind it meet in one pale plane, and the whole wall run reads as a single
    // board hung on the wall - the line he keeps pointing at under the right-hand wall cabinet.
    if (u.category === 'wall' && u.shape === 'straight' && u.wall !== undefined) {
      const fUnder = unitFaceOf(p, u);
      if (fUnder) {
        polygons.push({
          id: `${u.id}-underline`, kind: 'unit', layer,
          points: [fUnder(0, u.depth - 26), fUnder(u.width, u.depth - 26), fUnder(u.width, u.depth + 1), fUnder(0, u.depth + 1)],
          z0: u.elevation, z1: u.elevation + 12, unitId: u.id, cue: 'shadow-line', colour: '#0b0b0b',
        });
      }
    }
    // A fridge built into the run: a ventilation grille at the top and the small door above it. An integrated fridge
    // with no grille is a fridge cooking in a box, and one with no top door leaves a hole above it.
    if (u.integration && applianceKindOf(u) === 'fridge' && (u.shape === 'straight' || u.shape === 'free')) {
      const face = unitFaceOf(p, u);
      if (face) {
        const top = u.elevation + u.height;
        const rect = (x0: number, x1: number, y0: number, y1: number): Vec[] => [face(x0, y0), face(x1, y0), face(x1, y1), face(x0, y1)];
        if (u.integration.grille) {
          polygons.push({ id: `${u.id}-grille`, kind: 'unit', layer, points: rect(30, u.width - 30, u.depth, u.depth + 8), z0: top - 120, z1: top - 20, unitId: u.id, cue: 'grille' });
        }
        if (u.integration.topDoor) {
          // A cabinet above the fridge, with its door — not a plate standing in the air. A 20 mm panel hung on the
          // unit's front edge read as a board floating off the top of the run: the door needs the box it hangs on.
          const H = 400;
          polygons.push({ id: `${u.id}-topdoor-box`, kind: 'unit', layer, points: rect(0, u.width, 0, u.depth), z0: top, z1: top + H, unitId: u.id, cue: 'top-box' });
          polygons.push({ id: `${u.id}-topdoor`, kind: 'unit', layer, points: rect(2, u.width - 2, u.depth, u.depth + 18), z0: top + 2, z1: top + H - 2, unitId: u.id, cue: 'front', ...(u.colour ? { colour: u.colour } : {}) });
        }
      }
    }
    // «الرخام مش لازق في الوحدة»: a leaf stops FRONT_GAP below the unit's top and the worktop's underside is exactly on
    // that top, so there is a 3 mm slot at the door plane. On a sink unit the carcass is cut down to the bowl (865 on a
    // 900 top), so that slot had nothing behind it and the paper showed through it as a bright line under the worktop's
    // front edge. A cabinet has a top rail there; drawn at the carcass plane it closes the slot and reads as a shadow
    // gap, which is what the reveal between a door and a stone top actually is.
    if (u.shape === 'straight' && carriesWorktop(u) && frontsAreDrawn(u) && frontsOf(u).length && u.wall !== undefined) {
      const railFrame = wallFrames(p.room)[u.wall];
      if (railFrame) {
        const topRail = u.elevation + u.height;
        const d1 = u.depth;
        const d0 = Math.max(0, u.depth - 20);
        const railAt = (x: number, y: number) => frameToWorld(railFrame, u.along + x, y);
        polygons.push({
          id: `${u.id}-top-rail`, kind: 'unit', layer,
          points: [railAt(0, d0), railAt(u.width, d0), railAt(u.width, d1), railAt(0, d1)],
          z0: topRail - FRONT_GAP, z1: topRail, unitId: u.id, cue: 'carcass',
        });
      }
    }
    // The worktop's upstand — «البازة» — where the stone meets the wall: 100 mm high, 20 thick, one strip per run,
    // drawn with the slab because it is part of the stone and not a wall finish.
    if (u.shape === 'straight' && carriesWorktop(u) && u.wall !== undefined) {
      const frames2 = wallFrames(p.room)[u.wall];
      const ups = worktopUpstands(p, u.wall);
      if (frames2) {
        for (const sp of ups) {
          // One strip per run: the span is merged, so only the unit that starts it draws it.
          if (Math.abs(u.along - sp.from) > 0.5) continue;
          const at2 = (x: number, y: number) => frameToWorld(frames2, x, y);
          // The edge is square again. A 2 mm chamfer was tried here and made it worse — 17 dashes became 33 — because
          // the fault is not the geometry: it is a sub-pixel edge with MSAA off at dpr 2. The capture path turns
          // antialiasing on instead (see ThreeView), and the live app keeps its performance.
          polygons.push({
            id: `${u.id}-upstand-${Math.round(sp.from)}`, kind: 'unit', layer,
            points: [at2(sp.from, 0), at2(sp.to, 0), at2(sp.to, WORKTOP_UPSTAND.thicknessMm), at2(sp.from, WORKTOP_UPSTAND.thicknessMm)],
            z0: sp.z0, z1: sp.z1, unitId: u.id, cue: 'upstand',
          });
        }
      }
    }
    // «رخام طالع على الحيطة»: the stone carries on up the wall over this unit, to the underside of the wall cabinets
    // above it and to the ceiling when there are none. Tiles behind a run are one kitchen; his is stone to the top.
    if (u.shape === 'straight' && carriesWorktop(u) && u.stoneSplash && u.wall !== undefined) {
      const f3 = wallFrames(p.room)[u.wall];
      if (f3) {
        const above = p.units.filter((w) => w.shape === 'straight' && w.category === 'wall' && w.wall === u.wall
          && w.along < u.along + u.width && w.along + w.width > u.along);
        const top = above.length ? Math.min(...above.map((w) => w.elevation)) : p.ceilingHeight;
        const z0 = u.elevation + u.height + worktopOf(p).thickness + WORKTOP_UPSTAND.heightMm - 2;
        if (top > z0) {
          const at3 = (x: number, y: number) => frameToWorld(f3, x, y);
          polygons.push({
            id: `${u.id}-stone-splash`, kind: 'unit', layer,
            // 2 mm proud of the tile band behind it: both slabs end on the wall's own face, so the two surfaces sat in
            // the same plane and the tiles won the depth test — the stone ran up the wall in the drawing and never
            // once in the picture.
            points: [at3(u.along, 0), at3(u.along + u.width, 0), at3(u.along + u.width, WORKTOP_UPSTAND.thicknessMm + 2), at3(u.along, WORKTOP_UPSTAND.thicknessMm + 2)],
            z0, z1: top, unitId: u.id, cue: 'stone-splash',
          });
        }
      }
    }
    // «الترولي»: a box that opens like a drawer and carries an appliance inside it. The box comes out of the
    // carcass with the appliance in it, because that is the point of the unit — a pull-out that shows an empty
    // shell is a cupboard with a hole in it.
    const pullOpen = opt.swing?.mode === 'all' || (opt.swing?.mode === 'one' && opt.swing.unitId === u.id);
    // A free-standing unit's fronts, on its own face. The block above reads its frame off a wall — `frames[u.wall]` —
    // so a free-standing appliance column was a body with no leaf on it: three parts on wall 0, one in the middle of
    // the room. The plates go on the unit's own face, and they open the way a wall unit's do.
    if (u.shape === 'free' && !bareAppliance && !u.pullout && frontsAreDrawn(u)) {
      const face = unitFaceOf(p, u);
      if (face) {
        // The unit's own axes: `nrm` points out of its front face, into the room. Both frames — the wall's and the
        // free unit's — are right-handed (u, n), so the hinge sign and the pull direction are the wall units' own.
        const rot = (u.rot * Math.PI) / 180;
        const nrm = { x: -Math.sin(rot), y: Math.cos(rot) };
        const openThis = opt.swing?.mode === 'all' || (opt.swing?.mode === 'one' && opt.swing.unitId === u.id);
        frontsOf(u).forEach((fr, i) => {
          let pts = [face(fr.x, u.depth), face(fr.x + fr.width, u.depth), face(fr.x + fr.width, u.depth + 20), face(fr.x, u.depth + 20)];
          if (openThis && fr.kind === 'drawer') {
            const pull = Math.min(420, u.depth * 0.7) * (1 - 0.22 * Math.min(i, 3));
            pts = pts.map((q) => ({ x: q.x + nrm.x * pull, y: q.y + nrm.y * pull }));
          } else if (openThis && fr.kind !== 'panel' && fr.hinge !== 'top') {
            // A leaf turns about its hinge edge, exactly as a wall unit's does: the plate's own plan points rotate
            // about the hinge in world terms, and the widest angle that fits without hitting anything wins.
            const hingeRight = fr.hinge ? fr.hinge === 'right' : i % 2 === 1;
            const h = face(hingeRight ? fr.x + fr.width : fr.x, u.depth);
            const sign = hingeRight ? -1 : 1;
            let chosen: Vec[] | null = null;
            for (const a of DOOR_ANGLES) {
              const cos = Math.cos(sign * a), sin = Math.sin(sign * a);
              const quad = pts.map((q) => {
                const dx = q.x - h.x, dy = q.y - h.y;
                return { x: h.x + dx * cos - dy * sin, y: h.y + dx * sin + dy * cos };
              });
              const hits = obstacles.some((o) => o.id !== u.id && overlaps(quad, o.poly))
                || openLeaves.some((other) => overlaps(quad, other));
              if (!hits) { chosen = quad; break; }
            }
            if (chosen) { pts = chosen; openLeaves.push(chosen); }
          }
          polygons.push({
            id: `${u.id}-front${i}`, kind: 'unit', layer,
            points: pts,
            z0: bottom + fr.y, z1: bottom + fr.y + fr.height, unitId: u.id, cue: 'front',
            ...(u.colour ? { colour: u.colour } : {}),
          });
          // The handle, on the same terms as a unit on a wall. A free-standing column with a leaf and nothing to open
          // it by is the same defect the wall run had, and the parts test caught it: free gave one part fewer.
          // No default here: the app's own default is «من غير مقبض ظاهر», and every other renderer reads the model
          // the same way. A `?? 'integrated'` drew a groove the user never chose.
          if (u.handleStyle === 'integrated' && fr.kind !== 'panel') {
            const outMmF = u.elevation >= 1000 ? PROFILE_PROUD_MM : 6;
            const topF = bottom + fr.y + fr.height;
            const z0F = u.elevation >= 1000 ? bottom + fr.y : topF - PROFILE_MM;
            polygons.push({
              id: `${u.id}-profile${i}`, kind: 'unit', layer,
              points: [
                pts[3]!, pts[2]!,
                { x: pts[2]!.x + nrm.x * outMmF, y: pts[2]!.y + nrm.y * outMmF },
                { x: pts[3]!.x + nrm.x * outMmF, y: pts[3]!.y + nrm.y * outMmF },
              ],
              z0: z0F, z1: z0F + PROFILE_MM, unitId: u.id, cue: 'profile', colour: PROFILE_COLOUR, metal: 0.25,
            });
          }
        });
        // The plate a wall unit gets behind its leaves, for the same reason and off this unit's own face: the slot
        // between two leaves must read as shadow, not as the pale carcass. Without it a free-standing column came out
        // one part short of the same column on a wall, and its joint read as no joint.
        const frsFree = frontsOf(u);
        if (!frontsOpen && (u.category !== 'appliance' || ownFronts) && frsFree.length > 1) {
          const qx0 = Math.min(...frsFree.map((q) => q.x)) + 2, qx1 = Math.max(...frsFree.map((q) => q.x + q.width)) - 2;
          const qz0 = bottom + Math.min(...frsFree.map((q) => q.y)) + 2;
          const qz1 = bottom + Math.max(...frsFree.map((q) => q.y + q.height)) - 2;
          if (qx1 - qx0 > 1 && qz1 - qz0 > 1) polygons.push({
            id: `${u.id}-front-shadow`, kind: 'unit', layer,
            points: [face(qx0, u.depth - 6), face(qx1, u.depth - 6), face(qx1, u.depth - 4), face(qx0, u.depth - 4)],
            z0: qz0, z1: qz1,
            unitId: u.id, cue: 'shadow-plate',
          });
        }
      }
    }
    if (u.pullout && (u.shape === 'straight' || u.shape === 'free')) {
      const at = unitFaceOf(p, u);
      const w = u.shape === 'straight' || u.shape === 'free' ? u.width : 0;
      const d = u.shape === 'straight' || u.shape === 'free' ? u.depth : 0;
      if (at && w > 0 && d > 0) {
        const rect = (x0: number, x1: number, y0: number, y1: number): Vec[] => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
        const z0 = bottom + plinthHeight(u);
        const z1 = u.elevation + u.height;
        const pull = pullOpen ? Math.min(560, d * 0.85) : 0;
        const T = 20;
        const board = '#E7E3D8';
        const push = (id: string, points: Vec[], a: number, b: number, colour: string, metal: number, cue: string): void => {
          if (b > a) polygons.push({ id: `${u.id}-${id}`, kind: 'unit', layer, points, z0: a, z1: b, colour, metal, cue, unitId: u.id });
        };
        // The front. Shut, it is one full-height plate — a clean face like any other unit, no gaps.
        // Pulled out, the front IS the appliance's own face. He reads the trolley as «علبة بتتشد زي الدرج جواها
        // جهاز»: a plate of the box's own in front of the appliance hides it, and a box whose appliance cannot be
        // seen or reached at eye level is a cupboard with a hole in it. So the box's front panel is dropped when the
        // box comes out and the appliance's face takes its place at the mouth; the sides and the back stay as they
        // were, and the whole thing still rides on the unit's own axes, free-standing.
        const ax0 = 46, ax1 = w - 46;
        const applianceFace = pullOpen && ax1 - ax0 > 120;
        polygons.push({
          id: `${u.id}-front0`, kind: 'unit', layer,
          points: applianceFace ? rect(ax0, ax1, d + pull - 6, d + pull) : rect(2, w - 2, d + pull, d + T + pull),
          z0: applianceFace ? z0 + 60 : z0 + 2, z1: applianceFace ? z1 - 76 : z1 - 2, unitId: u.id, cue: 'front',
          ...(applianceFace ? { colour: '#2A3036', metal: 0.12 } : {}),
        });
        if (pullOpen) {
          const side = 18;
          // The box travels out with its front: it runs from the mouth back into the carcass by its own depth.
          const backY = Math.max(20, d + pull - Math.min(d * 0.8, pull));
          push('pull-bottom', rect(20, w - 20, backY, d + pull), z0 + 16, z0 + 34, board, 0.08, 'drawer-box');
          push('pull-left', rect(20, 20 + side, backY, d + pull), z0 + 16, z1 - 16, board, 0.08, 'drawer-box');
          push('pull-right', rect(w - 20 - side, w - 20, backY, d + pull), z0 + 16, z1 - 16, board, 0.08, 'drawer-box');
          push('pull-back', rect(20, w - 20, backY, backY + 18), z0 + 16, z1 - 16, board, 0.08, 'drawer-box');
          // the appliance the box carries: its body runs from the mouth back into the box, and its own face is the
          // front panel above, so it reads as the appliance and not as a board
          const ay0 = backY + 24, ay1 = d + pull - 6;
          if (ax1 - ax0 > 120 && ay1 - ay0 > 120) {
            push('pull-appliance', rect(ax0, ax1, ay0, ay1), z0 + 46, z1 - 60, '#9FA8AE', 0.5, 'appliance');
            push('pull-appliance-band', rect(ax0, ax1, d + pull - 12, d + pull - 6), z1 - 126, z1 - 86, '#3A4046', 0.3, 'appliance');
            push('pull-appliance-lip', rect(ax0, ax1, d + pull - 14, d + pull - 4), z1 - 86, z1 - 76, '#C9CFD4', 0.45, 'appliance');
          }
        }
      }
    }
    // a glazed unit is drawn by its shell, so the bay stays open; a solid box would hide the shelves and the light
    if (bay.length) continue;
    // A sink unit's carcass is open over the bowl. A box is one solid prism with no way to cut a hole, so the bowl was
    // closed by the cabinet's own top face and the sink read as a flat board set in the stone. It is solid up to the
    // bowl's floor and a ring of four boards above it, round the opening.
    const bowl = isSinkUnit(u) ? sinkModel(p, u) : null;
    if (u.shape === 'straight' && bowl && radiusOf(u, 'start') <= 0 && radiusOf(u, 'end') <= 0) {
      const floorZ = sinkBowlFloor(u);
      const hb = bboxOf(bowl.hole);
      boxes.push({
        id: u.id, kind: 'unit', unitId: u.id, layer,
        min: { x: b.minX, y: b.minY, z: z0 },
        max: { x: b.maxX, y: b.maxY, z: floorZ },
      });
      const ring = (id: string, min: { x: number; y: number }, max: { x: number; y: number }): void => {
        if (max.x - min.x < 0.5 || max.y - min.y < 0.5) return;
        boxes.push({ id: `${u.id}-${id}`, kind: 'unit', unitId: u.id, layer, min: { ...min, z: floorZ }, max: { ...max, z: z1 } });
      };
      ring('ring-back', { x: b.minX, y: b.minY }, { x: b.maxX, y: hb.minY });
      ring('ring-front', { x: b.minX, y: hb.maxY }, { x: b.maxX, y: b.maxY });
      ring('ring-left', { x: b.minX, y: hb.minY }, { x: hb.minX, y: hb.maxY });
      ring('ring-right', { x: hb.maxX, y: hb.minY }, { x: b.maxX, y: hb.maxY });
    } else if (u.shape === 'straight' && radiusOf(u, 'start') <= 0 && radiusOf(u, 'end') <= 0) {
      boxes.push({
        id: u.id, kind: 'unit', unitId: u.id, layer,
        min: { x: b.minX, y: b.minY, z: z0 },
        max: { x: b.maxX, y: b.maxY, z: z1 },
      });
    } else if (!hollowCorner) {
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
    // A window is an assembly, not a hole in a slab: bars round the opening and a sill under it. The opening alone
    // printed as a white rectangle with a hard edge and nothing holding the glass - the one thing in the frame that
    // read as a picture with a piece cut out of it, and he named it before anything else.
    const at = (u: number, v: number) => ({ x: f.a.x + f.u.x * u + f.n.x * v, y: f.a.y + f.u.y * u + f.n.y * v });
    const quad = (u0: number, u1: number, v0: number, v1: number, z0: number, z1: number, id: string, kind: 'frame' | 'sill', cue?: string) =>
      polygons.push({ id, kind, points: [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], z0, z1, ...(cue ? { cue } : {}) });
    // A doorway to the next room is not a window: no bars and no sill, or the room reads as a shop window.
    if (!(o.sill <= 5 && o.head >= 1900)) {
      // «الحلق 10 سنتي حوالين الشباك»: the bar was 55 mm and it was drawn OUTSIDE the opening, so the aluminium
      // round the window read as 110 mm of it. A real window's aluminium is 50 mm and it sits INSIDE the opening:
      // the frame's outer edge is the opening's own edge, so a cabinet that butts the opening butts the frame and
      // covers nothing of it.
      const FW = FRAME_MM; // the face width of the bar, in millimetres
      const FD = FRAME_DEPTH_MM;
      // «الحلق مدفون»: the bar used to stand 45 mm INTO the room, so it read as a frame stuck on the wall's face with
      // its own shadow under it. It now sits inside the reveal, its front edge 5 mm behind the room's face, and the
      // wall's own thickness shows round it.
      const v0 = -FD - FRAME_SETBACK_MM;
      const v1 = -FRAME_SETBACK_MM;
      const u0 = o.along;
      const u1 = o.along + o.width;
      quad(u0, u1, v0, v1, o.head - FW, o.head, `${o.id}-head`, 'frame');
      quad(u0, u1, v0, v1, o.sill, o.sill + FW, `${o.id}-frame-bottom`, 'frame');
      quad(u0, u0 + FW, v0, v1, o.sill + FW, o.head - FW, `${o.id}-jamb-a`, 'frame');
      quad(u1 - FW, u1, v0, v1, o.sill + FW, o.head - FW, `${o.id}-jamb-b`, 'frame');
      // His reference: two leaves with a meeting stile between them, and each leaf has its own sash inside it — four
      // thin lines, not one thick frame. The sashes sit deeper in the wall than the outer frame, so the reveal reads
      // and the window is buried in the masonry instead of pasted on its face.
      const uc = (u0 + u1) / 2;
      quad(uc - MULLION_MM / 2, uc + MULLION_MM / 2, v0, v1, o.sill + FW, o.head - FW, `${o.id}-mullion`, 'frame');
      const inA: [number, number] = [u0 + FW, uc - MULLION_MM / 2];
      const inB: [number, number] = [uc + MULLION_MM / 2, u1 - FW];
      const leafTop = o.head - FW;
      const leafSill = o.sill + FW;
      ([['a', inA], ['b', inB]] as Array<[string, [number, number]]>).forEach(([tag, [a, b]]) => {
        const sv0 = v0 - SASH_DEPTH_MM, sv1 = v1 - SASH_DEPTH_MM;
        quad(a, b, sv0, sv1, leafTop - SASH_MM, leafTop, `${o.id}-sash-${tag}-top`, 'frame');
        quad(a, b, sv0, sv1, leafSill, leafSill + SASH_MM, `${o.id}-sash-${tag}-bottom`, 'frame');
        quad(a, a + SASH_MM, sv0, sv1, leafSill + SASH_MM, leafTop - SASH_MM, `${o.id}-sash-${tag}-l`, 'frame');
        quad(b - SASH_MM, b, sv0, sv1, leafSill + SASH_MM, leafTop - SASH_MM, `${o.id}-sash-${tag}-r`, 'frame');
        // Clear, not frosted. The frosted pane was chosen when there was nothing behind the opening, and a window that
        // shows a grey rectangle is the one thing in the frame that reads as a drawing: a kitchen is lit through its
        // window, and the sky behind it is where that light comes from.
        quad(a + SASH_MM, b - SASH_MM, sv0 - 8, sv0 - 2, leafSill + SASH_MM, leafTop - SASH_MM, `${o.id}-pane-${tag}`, 'frame', 'clear-glass');
      });
      // The sill board: 30 mm thick, standing 60 mm into the room, under the frame and never over a cabinet beside it.
      quad(u0, u1, -10, 60, o.sill - 30, o.sill, `${o.id}-sill`, 'sill');
    }
  }

  return { boxes, polygons, tubes, bounds: bboxOf(p.room) };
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
