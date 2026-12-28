import * as THREE from 'three';
import type { Project, Unit } from '../core/types';
import type { Vec } from '../core/geometry';
import { frameToWorld, wallFrames } from '../core/room';
import { unitFootprint, unitFootprintParts, unitZ, layerOf } from '../core/units';
import { frontsOf } from '../core/fronts2';
import { hasSinkBase } from '../core/baseDetails';
import { frameColourOf, glassCarcassParts, glassFrontParts, shelfParts, underUnitLedParts, GLASS_FRAME_COLOUR } from '../core/glassFront';
import { worktopOf, worktopSlabs } from '../core/worktop';
import { pointAt, pointsOf, pointKindOf } from '../core/points';
import { mm } from './units';
import { colourHex, finishesOf } from '../core/finish';
import { radiusOf } from '../core/units';
import { plinthHeight, plinthPart, sinkParts } from '../core/baseDetails';

const COLOUR = {
  floor: 0xefe9dd,
  ceiling: 0xf7f4ee,
  wall: 0xf2eee6,
  unit: 0x8c7a55,
  wallUnit: 0xf4f0e6,
  appliance: 0xb9c2c9,
  glass: 0xbfe0ee,
  front: 0x7d6c4a,
  drawer: 0x6f5f41,
};

const mat = (hex: number, rough = 0.85, metal = 0.05): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal });

/**
 * A glazed part's material. Glass is see-through and an LED strip lights itself: without this the exported
 * unit is a solid pale box with a yellow bar on it, which is what a renderer (or a customer) sees when the
 * design leaves the app. The check that caught it is recorded in PENDING_TASKS.md.
 */
const glassMat = (hex: number, rough: number, metal: number, cue?: string): THREE.MeshStandardMaterial => {
  const m = mat(hex, rough, metal);
  if (cue === 'glass-pane') {
    m.transparent = true;
    m.opacity = 0.28;
    m.depthWrite = false;
  }
  if (cue === 'shelf-led' || cue === 'led-under' || cue === 'glass-led') {
    m.emissive.setHex(hex);
    m.emissiveIntensity = 1;
  }
  return m;
};

/** Plan mm to world metres: x stays, plan y becomes -z, height becomes +y. */
const wx = (x: number): number => mm(x);
const wz = (y: number): number => -mm(y);

/** One box in the plan frame: centre in plan mm, width along `u`, depth along `n`, from z0 to z1. */
function boxAt(
  centre: Vec,
  z0: number,
  z1: number,
  width: number,
  depth: number,
  yaw: number,
  material: THREE.Material,
  name: string,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const m = new THREE.Mesh(geo, material);
  m.position.set(wx(centre.x), mm((z0 + z1) / 2), wz(centre.y));
  m.scale.set(Math.max(mm(width), 0.001), Math.max(mm(z1 - z0), 0.001), Math.max(mm(depth), 0.001));
  m.rotation.y = yaw;
  m.name = name;
  return m;
}

/** A flat polygon footprint extruded from z0 to z1, standing upright. */
function extrude(pts: Vec[], z0: number, z1: number, material: THREE.Material, name: string, holes?: Vec[][]): THREE.Mesh {
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(wx(p.x), mm(p.y))));
  for (const h of holes ?? []) shape.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(mm(p.x),mm(p.y)))));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: mm(z1 - z0), bevelEnabled: false });
  const m = new THREE.Mesh(geo, material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(0, mm(z0), 0);
  m.name = name;
  return m;
}

/**
 * The kitchen as one three.js group, in metres with +y up: what a renderer needs and nothing about the screen.
 * Built from unitFootprint / unitZ / wallFrames / frontsOf, the same functions the plan and the checks use.
 */
export function sceneGroup(p: Project): THREE.Group {
  const g = new THREE.Group();
  g.name = p.name || 'kitchen';
  const frames = wallFrames(p.room);
  const t = p.wallThickness;

  // floor and ceiling from the room polygon itself, so an L or U room is right
  const fin = finishesOf(p);
  const floorMat = mat(COLOUR.floor, 0.9, 0);
  g.add(extrude(p.room, -1, 0, floorMat, 'floor'));
  g.add(extrude(p.room, p.ceilingHeight, p.ceilingHeight + 1, mat(COLOUR.ceiling, 0.95, 0), 'ceiling'));

  // walls, split around their openings so a window is a real hole in the geometry
  const wallMat = mat(COLOUR.wall, 0.95, 0);
  for (const f of frames) {
    const cuts = p.openings
      .filter((o) => o.wall === f.index)
      .map((o) => ({ a: Math.max(0, o.along), b: Math.min(f.length, o.along + o.width), sill: o.sill, head: o.head }))
      .sort((x, y) => x.a - y.a);
    const pieces: Array<{ from: number; to: number; z0: number; z1: number }> = [];
    let x = 0;
    for (const c of cuts) {
      if (c.a > x) pieces.push({ from: x, to: c.a, z0: 0, z1: p.ceilingHeight });
      if (c.sill > 0) pieces.push({ from: c.a, to: c.b, z0: 0, z1: c.sill });
      if (c.head < p.ceilingHeight) pieces.push({ from: c.a, to: c.b, z0: c.head, z1: p.ceilingHeight });
      x = Math.max(x, c.b);
    }
    if (x < f.length) pieces.push({ from: x, to: f.length, z0: 0, z1: p.ceilingHeight });
    pieces.forEach((piece, i) => {
      const mid = { x: (piece.from + piece.to) / 2, y: -t / 2 };
      const centre = frameToWorld(f, mid.x, mid.y);
      g.add(boxAt(centre, piece.z0, piece.z1, piece.to - piece.from, t, Math.atan2(f.u.y, f.u.x), wallMat, `wall${f.index}-${i}`));
    });
    // glass in the opening, so the renderer sees the hole is glazed
    for (const o of p.openings.filter((q) => q.wall === f.index)) {
      const c = frameToWorld(f, o.along + o.width / 2, -t / 2);
      g.add(boxAt(c, o.sill, o.head, o.width, 20, Math.atan2(f.u.y, f.u.x), mat(COLOUR.glass, 0.2, 0), o.id));
    }
  }

  // units, and their fronts as thin plates on the face that looks into the room
  for (const u of p.units) {
    const [bottom, z1] = unitZ(u);
    const z0 = bottom + plinthHeight(u);
    const isWall = layerOf(u) === 'wall';
    const bodyMat = mat(u.category === 'appliance' ? COLOUR.appliance : colourHex((isWall ? fin.wall : fin.base).colour));
    const plinth = plinthPart(p,u);
    if (plinth) g.add(extrude(plinth.points,plinth.z0,plinth.z1,mat(colourHex(plinth.colour!)),plinth.id));
    const sink = sinkParts(p,u,worktopOf(p).thickness,frontsOf(u));
    if (sink.length) {
      const dark = bodyMat.clone();
      dark.color.multiplyScalar(.72);
      for (const part of sink) g.add(extrude(part.points,part.z0,part.z1,part.colour ? mat(colourHex(part.colour),.35,part.metal) : part.cue.startsWith('sink-body') ? dark : bodyMat,part.id,part.holes));
      // A dedicated sink base is drawn by its own parts. An older appliance named «حوض» keeps its carcass and
      // its front, so the exported model is not a bare bowl with no doors — the front list carries the fixed
      // strip at the top and the two doors under it, the same list the elevation draws.
      if (hasSinkBase(u)) continue;
    }
    if (u.shape === 'corner' || (u.shape === 'straight' && (radiusOf(u, 'start') > 0 || radiusOf(u, 'end') > 0))) {
      const parts = unitFootprintParts(p.room, u);
      parts.forEach((pts, i) => g.add(extrude(pts, z0, z1, bodyMat, `${u.id}-part${i}`)));
    } else {
      const frame = frameOf(p, u);
      const centre = {
        x: frame.origin.x + frame.u.x * (frame.width / 2) + frame.n.x * (frame.depth / 2),
        y: frame.origin.y + frame.u.y * (frame.width / 2) + frame.n.y * (frame.depth / 2),
      };
      const yaw = Math.atan2(frame.u.y, frame.u.x);
      g.add(boxAt(centre, z0, z1, frame.width, frame.depth, yaw, bodyMat, u.id));
      // fronts: 20 mm plate sitting on the front face, one mesh per leaf or drawer
      const plate = 20;
      frontsOf(u).forEach((fr, i) => {
        const along = fr.x + fr.width / 2;
        const out = frame.depth - plate / 2;
        const c = {
          x: frame.origin.x + frame.u.x * along + frame.n.x * out,
          y: frame.origin.y + frame.u.y * along + frame.n.y * out,
        };
        const m = boxAt(c, bottom + fr.y, bottom + fr.y + fr.height, fr.width, plate, yaw, mat(fr.kind === 'drawer' ? COLOUR.drawer : COLOUR.front, 0.7, 0.05), `${u.id}-front${i}`);
        g.add(m);
      });
    }
  }

  // a glazed front carries its dark frame, its glass and the LED inside the bay
  for (const u of p.units) {
    for (const part of [...glassFrontParts(p, u, frameColourOf(p)), ...shelfParts(p, u), ...underUnitLedParts(p, u), ...glassCarcassParts(p, u)]) {
      g.add(extrude(part.points, part.z0, part.z1, glassMat(colourHex(part.colour ?? GLASS_FRAME_COLOUR), part.cue === 'glass-pane' ? .12 : .45, part.metal ?? .35, part.cue), part.id));
    }
  }

  // the marble slab, one solid per unit it sits on
  for (const slab of worktopSlabs(p)) {
    g.add(extrude(slab.points, slab.z0, slab.z1, mat(0xe9e2d4, 0.45, 0.05), `worktop-${slab.unitId}`, slab.holes));
  }

  // No handle geometry: his rule is no visible hardware on any kitchen unit — aluminium fronts are
  // push-to-open or routed finger pull. The fronts themselves are still exported; only the bars are gone.
  // Water, gas and electric points: a small solid on the wall face at its true height, so a render can put
  // a tap, a hob connection or a socket exactly where he measured it.
  for (const pt of pointsOf(p)) {
    const at = pointAt(p, pt);
    const colour = parseInt(pointKindOf(pt.kind).colour.replace('#', '0x'), 16);
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(mm(90), mm(90), mm(90)),
      new THREE.MeshStandardMaterial({ color: colour, roughness: 0.4, metalness: 0.3 }),
    );
    m.position.set(mm(at.x), mm(pt.height), -mm(at.y));
    m.name = `point-${pt.kind}-${pt.id}`;
    g.add(m);
  }

  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = false;
  });
  return g;
}

/** Local frame of a straight or free unit: origin at the footprint's first corner. */
function frameOf(p: Project, u: Unit): { origin: Vec; u: Vec; n: Vec; width: number; depth: number } {
  const pts = unitFootprint(p.room, u);
  if (u.shape === 'free') {
    const r = (u.rot * Math.PI) / 180;
    return { origin: pts[0]!, u: { x: Math.cos(r), y: Math.sin(r) }, n: { x: -Math.sin(r), y: Math.cos(r) }, width: u.width, depth: u.depth };
  }
  const f = wallFrames(p.room)[u.shape === 'straight' ? u.wall : 0]!;
  return { origin: pts[0]!, u: { ...f.u }, n: { ...f.n }, width: u.shape === 'straight' ? u.width : 600, depth: u.shape === 'straight' ? u.depth : 600 };
}

/** The whole scene as a binary glTF (.glb) buffer, ready to open in Blender or any glTF viewer. */
export async function exportGlb(p: Project): Promise<ArrayBuffer> {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const group = sceneGroup(p);
  const exporter = new GLTFExporter();
  const out = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      group,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(result);
        else resolve(new TextEncoder().encode(JSON.stringify(result)).buffer as ArrayBuffer);
      },
      reject,
      { binary: true },
    );
  });
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return out;
}
