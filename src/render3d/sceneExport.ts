import type { CornerMech, DoorType, Front, Opening, Project, Unit } from '../core/types';
import type { Vec } from '../core/geometry';
import { wallFrames } from '../core/room';
import { unitFootprint, unitFootprintParts, unitZ, layerOf } from '../core/units';
import { frontsOf } from '../core/fronts2';
import { finishesOf, type Finishes } from '../core/finish';
import { worktopOf, worktopSlabs, type Worktop } from '../core/worktop';
import { plinthPart, sinkParts, type BasePart } from '../core/baseDetails';
import { applianceParts } from '../core/applianceParts';
import { pointAt, pointEnds, pointsOf } from '../core/points';
import { cornerGeom, cornerGrip, cornerInterior, cornerLeaves, cornerMechInfo, cornerMechOf, leafQuad } from '../core/corner';

/**
 * The whole kitchen as one self-contained document a renderer can read offline.
 * Everything is millimetres, straight from the model: no view state, no drawing, no numbers typed by hand.
 * Plan axes are the model's own: x to the right, y down the screen, z up from the floor.
 */
export interface SceneExportDoc {
  format: 'kcad-scene';
  formatVersion: 1;
  units: 'mm';
  axes: { planX: string; planY: string; up: string };
  project: { id: string; name: string; schemaVersion: number; ceilingHeight: number; wallThickness: number };
  room: { polygon: Vec[]; width: number; depth: number };
  walls: SceneExportWall[];
  openings: SceneExportOpening[];
  units3d: SceneExportUnit[];
  /** The marble on the base run, as the model has it, plus one slab polygon per unit it sits on. */
  worktop: Worktop & { slabs: Array<{ unitId: string; points: Vec[]; z0: number; z1: number; holes?: Vec[][] }> };
  /** Water, gas and electric points: where each one is on its wall, and its two end distances. */
  points: SceneExportPoint[];
  /** Optional app geometry for dedicated sink and plinth; renderers may opt in. */
  baseDetails?: BasePart[];
  /**
   * The cabinet finishes, so a render has his colours from the scene file alone. The Blender script reads these
   * first and only falls back to the .kcad.json beside the scene when they are missing (addon, 20 Dec).
   */
  finishes: Finishes;
  counts: { walls: number; openings: number; units: number; fronts: number; worktopSlabs: number; points: number };
}

export interface SceneExportWall {
  index: number;
  a: Vec;
  b: Vec;
  length: number;
  /** Unit vector along the wall, and its inward normal (into the room). */
  u: Vec;
  n: Vec;
  thickness: number;
  height: number;
}

export interface SceneExportOpening {
  id: string;
  kind: 'door' | 'window';
  wall: number;
  along: number;
  width: number;
  sill: number;
  head: number;
  /** Corners of the opening's footprint on the wall, mm. */
  rect: Vec[];
  hinge?: 'start' | 'end';
  swing?: 'in' | 'out';
  /** Windows: the frame's own colour, how many bars divide the glass, and the glass tint. */
  frameColour: string | null;
  mullions: number;
  glassTint: 'clear' | 'bronze' | 'grey' | null;
}

export interface SceneExportPoint {
  id: string;
  kind: 'water' | 'gas' | 'electric';
  wall: number;
  /** Distance from the wall's start corner, mm, and height above the floor. */
  along: number;
  height: number;
  /** The same position seen from both ends of the wall. */
  fromStart: number;
  fromEnd: number;
  /** Plan position on the wall face, mm. */
  at: Vec;
}

export interface SceneExportUnit {
  id: string;
  name: string;
  category: Unit['category'];
  shape: Unit['shape'];
  layer: 'floor' | 'wall';
  /** Exact footprint polygon in plan mm. The truth for corner units. */
  footprint: Vec[];
  /** L corner bodies only: the two convex parts, so a renderer can build them without guessing. */
  parts?: Vec[][];
  /** Bottom and top above the floor, mm. */
  z0: number;
  z1: number;
  /** Straight and free units: the local frame a box is placed in. Origin is the footprint's first corner. */
  frame?: { origin: Vec; u: Vec; n: Vec; width: number; depth: number };
  /** Degrees clockwise on screen; 0 means `width` runs along +x. */
  rotationDeg: number;
  size: { width: number; depth: number; height: number };
  /** Door leaves, drawers and fixed panels in unit-local mm (x from the left edge, y from the bottom). */
  fronts: Front[];
  /**
   * How the unit is set up, exactly as the app holds it. Without these a renderer guesses: the Blender script read
   * "no door type" as glass for every upper, and the guess spread to the base run. Every field is nullable because
   * the model leaves them out when they are at their default.
   */
  doorType: 'panel' | 'glass' | null;
  glass: boolean;
  /** Face per leaf, left to right, when the leaves differ. */
  leafTypes: Array<'panel' | 'glass'> | null;
  leafWidths: number[] | null;
  drawerAt: 'top' | 'bottom' | null;
  drawerHeights: number[] | null;
  /** Which appliance this unit is (sink, hob, oven, hood, fridge, dishwasher), or null for a cabinet. */
  applianceKind: string | null;
  /**
   * Corner units only: how the corner is built. A renderer that has to draw a corner open needs the mechanism, the
   * leaves as plan quads, where the grip sits and what is behind the door — none of which a straight unit's fronts
   * can say.
   */
  corner?: SceneExportCorner;
  /** «الترولي»: the pull-out box's appliance, so a render shows a box with something in it. */
  pullout?: { appliance: string };
}

export interface SceneExportCornerLeaf {
  side: 'A' | 'B' | 'face';
  face: DoorType;
  width: number;
  height: number;
  /** Bottom of the leaf above the unit's floor, and its start along its own front line. */
  y: number;
  along: number;
  drawer: boolean;
  /** The leaf as four plan points, mm. */
  quad: Vec[];
}

export interface SceneExportCorner {
  mech: CornerMech;
  mechAr: string;
  mechEn: string;
  howAr: string;
  howEn: string;
  doorSide: 'A' | 'B';
  hinge: 'corner' | 'end';
  leaves: SceneExportCornerLeaf[];
  grip: { side: 'A' | 'B' | 'face'; alongMm: number; heightMm: number; vertical: boolean; bar: { w: number; h: number }; whyEn: string } | null;
  /** Trays, baskets, drawer boxes or shelves, as prisms: the mechanism behind the door. */
  interior: BasePart[];
}

const deg = (r: number): number => Math.round((r * 180) / Math.PI * 1000) / 1000;

/** Bounding size of a polygon, mm. */
function extent(pts: Vec[]): { width: number; depth: number } {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { width: Math.max(...xs) - Math.min(...xs), depth: Math.max(...ys) - Math.min(...ys) };
}

/** Build the export document. Pure: it reads the project and writes nothing. */
export function exportScene(p: Project): SceneExportDoc {
  const frames = wallFrames(p.room);
  const roomExtent = extent(p.room);

  const walls: SceneExportWall[] = frames.map((f) => ({
    index: f.index,
    a: { ...f.a },
    b: { ...f.b },
    length: f.length,
    u: { ...f.u },
    n: { ...f.n },
    thickness: p.wallThickness,
    height: p.ceilingHeight,
  }));

  const openings: SceneExportOpening[] = p.openings.map((o: Opening) => {
    const f = frames[o.wall];
    const rect: Vec[] = f
      ? [
          { x: f.a.x + f.u.x * o.along, y: f.a.y + f.u.y * o.along },
          { x: f.a.x + f.u.x * (o.along + o.width), y: f.a.y + f.u.y * (o.along + o.width) },
          { x: f.a.x + f.u.x * (o.along + o.width) - f.n.x * p.wallThickness, y: f.a.y + f.u.y * (o.along + o.width) - f.n.y * p.wallThickness },
          { x: f.a.x + f.u.x * o.along - f.n.x * p.wallThickness, y: f.a.y + f.u.y * o.along - f.n.y * p.wallThickness },
        ]
      : [];
    return {
      id: o.id, kind: o.kind, wall: o.wall, along: o.along, width: o.width, sill: o.sill, head: o.head, rect,
      hinge: o.hinge, swing: o.swing,
      // A window's own frame and glass, so a render does not paint every window the same default aluminium.
      frameColour: o.frameColour ?? null,
      mullions: o.mullions ?? 0,
      glassTint: o.glassTint ?? null,
    };
  });

  const units3d: SceneExportUnit[] = p.units.map((u) => {
    const pts = unitFootprint(p.room, u);
    const [z0, z1] = unitZ(u);
    const e = extent(pts);
    // A corner's fronts are its leaves, in the corner's own geometry. `frontsOf` reads a straight unit's fields and
    // would hand a renderer one leaf across the longest leg, which is a door that does not exist.
    const corner: SceneExportCorner | undefined = u.shape === 'corner'
      ? (() => {
          const info = cornerMechInfo(cornerMechOf(u));
          const g = cornerGeom(p.room, u);
          const grip = cornerGrip(u);
          return {
            mech: info.id,
            mechAr: info.ar,
            mechEn: info.en,
            howAr: info.howAr,
            howEn: info.howEn,
            doorSide: u.doorSide ?? 'A',
            hinge: u.hinge ?? 'corner',
            leaves: cornerLeaves(u).map((l) => ({
              side: l.side, face: l.face, width: l.width, height: l.height, y: l.y, along: l.along, drawer: !!l.drawer,
              quad: leafQuad(g, l),
            })),
            grip: grip ? { side: grip.side, alongMm: grip.alongMm, heightMm: grip.heightMm, vertical: grip.vertical, bar: grip.bar, whyEn: grip.whyEn } : null,
            interior: cornerInterior(p.room, u, { open: true }),
          };
        })()
      : undefined;
    const base = {
      id: u.id,
      name: u.name,
      category: u.category,
      shape: u.shape,
      layer: layerOf(u),
      footprint: pts,
      z0,
      z1,
      size: { width: u.shape === 'corner' ? e.width : u.width, depth: u.shape === 'corner' ? e.depth : u.depth, height: u.height },
      // `fronts` keeps its old meaning for a straight unit. A corner's own leaves are in `corner.leaves`, in the
      // corner's geometry, because a straight front list cannot say which leg a leaf is on.
      fronts: frontsOf(u),
      ...(corner ? { corner } : {}),
      ...(u.pullout ? { pullout: { appliance: u.pullout.appliance ?? 'generic' } } : {}),
      doorType: u.doorType ?? null,
      glass: u.glass ?? false,
      leafTypes: u.leafTypes ?? null,
      leafWidths: u.leafWidths ?? null,
      drawerAt: u.drawerAt ?? null,
      drawerHeights: u.drawerHeights ?? null,
      applianceKind: u.applianceKind ?? null,
    };
    if (u.shape === 'straight') {
      const f = frames[u.wall]!;
      return {
        ...base,
        frame: { origin: pts[0]!, u: { ...f.u }, n: { ...f.n }, width: u.width, depth: u.depth },
        rotationDeg: deg(Math.atan2(f.u.y, f.u.x)),
      };
    }
    if (u.shape === 'free') {
      const r = (u.rot * Math.PI) / 180;
      return {
        ...base,
        frame: { origin: pts[0]!, u: { x: Math.cos(r), y: Math.sin(r) }, n: { x: -Math.sin(r), y: Math.cos(r) }, width: u.width, depth: u.depth },
        rotationDeg: u.rot,
      };
    }
    return {
      ...base,
      parts: unitFootprintParts(p.room, u),
      rotationDeg: 0,
    };
  });

  const baseDetails = p.units.flatMap(u => { const pl = plinthPart(p,u); return [...(pl ? [pl] : []), ...sinkParts(p,u,worktopOf(p).thickness, frontsOf(u)), ...applianceParts(p,u)]; });
  return {
    format: 'kcad-scene',
    formatVersion: 1,
    units: 'mm',
    axes: { planX: 'right', planY: 'down the screen', up: 'z above the floor' },
    project: {
      id: p.id,
      name: p.name,
      schemaVersion: p.schemaVersion,
      ceilingHeight: p.ceilingHeight,
      wallThickness: p.wallThickness,
    },
    room: { polygon: p.room.map((v) => ({ ...v })), width: roomExtent.width, depth: roomExtent.depth },
    walls,
    openings,
    units3d,
    points: pointsOf(p).map((q) => ({
      id: q.id,
      kind: q.kind,
      wall: q.wall,
      along: q.along,
      height: q.height,
      fromStart: pointEnds(p, q).fromStart,
      fromEnd: pointEnds(p, q).fromEnd,
      at: pointAt(p, q),
    })),
    finishes: finishesOf(p),
    ...(baseDetails.length ? {baseDetails} : {}),
    worktop: { ...worktopOf(p), slabs: worktopSlabs(p) },
    counts: {
      walls: walls.length,
      openings: openings.length,
      units: units3d.length,
      fronts: units3d.reduce((n, u) => n + u.fronts.length, 0),
      worktopSlabs: worktopSlabs(p).length,
      points: pointsOf(p).length,
    },
  };
}

/** The export as a JSON file body. */
export function sceneJson(p: Project): string {
  return JSON.stringify(exportScene(p), null, 2);
}
