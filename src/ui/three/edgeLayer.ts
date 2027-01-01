/* The wireframe layer: every edge of the room in ONE buffer, drawn in one call.
 *
 * `wireframe` and `hidden` are the two modes that draw the room as lines rather than surfaces, and the plan for them is
 * explicit: one merged `LineSegments`, never a mesh per edge. The reason is counted, not argued — his kitchen is 41
 * boxes and 583 polygons, which is 4,050 segments at the upper bound; as one buffer that is one draw call and 95 KB, as
 * a mesh per part it would be 624 more draw calls in every frame, on a phone whose problem is exactly draw calls.
 *
 * The edges themselves come from `edgeGeometryFor`, which caches them by part name and size, so a second entry into the
 * mode costs no new geometry at all: the merged buffer is keyed by the room it was built from and is kept across
 * switches, like the drawing's own merge.
 */
import * as THREE from 'three';
import { edgeGeometryFor } from './presentation';

export interface EdgeLayer {
  /** The one object the scene draws. Its material is what a mode swaps; its geometry is never rebuilt on a switch. */
  object: THREE.LineSegments;
  /** What the layer was built from, so a room that changed is rebuilt and a mode that changed is not. */
  key: string;
  /** How many line segments are in it: the number the mode is measured by. */
  segments: number;
}

/**
 * Every hard edge of every part, in world space, in one buffer.
 *
 * `threshold` is `EdgesGeometry`'s own: two faces closer than this angle are one surface and their shared edge is not
 * an edge of the part. 25° keeps a cabinet's arrises and drops the triangulation inside a flat front.
 */
export function mergedEdges(meshes: Iterable<THREE.Mesh>, key: string, threshold = 25): EdgeLayer {
  const points: number[] = [];
  let segments = 0;
  const v = new THREE.Vector3();
  for (const mesh of meshes) {
    if (!mesh.isMesh || mesh.visible === false) continue;
    const geo = mesh.geometry as THREE.BufferGeometry | undefined;
    if (!geo?.attributes?.position) continue;
    const edges = edgeGeometryFor(mesh, threshold);
    if (!edges) continue;
    const pos = edges.attributes.position as THREE.BufferAttribute;
    mesh.updateWorldMatrix(true, false);
    for (let i = 0; i < pos.count; i += 1) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      points.push(v.x, v.y, v.z);
    }
    segments += pos.count / 2;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const object = new THREE.LineSegments(geometry);
  object.name = 'merged-edges';
  object.frustumCulled = false;
  return { object, key, segments };
}

/** Free the buffer. A project switch is a new room, and the old room's edges belong to the old room. */
export function disposeEdgeLayer(layer: EdgeLayer | null): void {
  if (!layer) return;
  layer.object.geometry.dispose();
  (layer.object.material as THREE.Material | THREE.Material[] | undefined) = undefined;
}

/**
 * The wireframe drawn from the ROOM, not from the triangulated meshes.
 *
 * The first version took `EdgesGeometry` of every mesh, and the picture was noise: a cabinet's front came out covered in
 * the diagonals of its own triangulation and every small part - a tap, a burner cap, a handle - contributed its own
 * twelve edges. Measured on his kitchen at 25°: 12,498 segments; at 89° it was still 8,644, so the threshold was not the
 * problem, the source was. The scene already knows the shapes: 41 boxes and 583 polygons, in millimetres, before any of
 * them is turned into triangles.
 *
 * So this builds the drawing from that: every box as its twelve edges, and every polygon whose face is big enough to be
 * a thing he named - a front, a worktop, the floor, a wall, a shelf - as its outline. The small parts are what makes a
 * wireframe unreadable, and they are also what he never asks to see in a line drawing.
 */
export interface WireframeSource {
  boxes: ReadonlyArray<{ min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } }>;
  polygons: ReadonlyArray<{ points: ReadonlyArray<{ x: number; y: number }>; z0: number; z1: number; cue?: string }>;
}

/**
 * Glass is not a surface in a line drawing. A pane behind a frame is closed by the frame's line, not covered by a face,
 * and drawing its outline put four more rectangles inside every glazed bay - which is what the wall units were made of.
 * The owner said it plainly: «الزجاج مش وش… خلّي أوجه الزجاج ماتدخلش الطبقة أصلًا».
 */
export const isGlassFace = (cue: string | undefined): boolean => !!cue && /glass/.test(cue);

/** The area of a plan polygon, mm². A shoelace, because the scene's own points are already in order round the face. */
export function polygonArea(points: ReadonlyArray<{ x: number; y: number }>): number {
  let a = 0;
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i]!, q = points[(i + 1) % points.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

/**
 * Everything smaller than this is a fitting, not a shape: 100 cm² of face.
 *
 * Measured on his kitchen with the thin faces drawn as single rectangles: 4,000 mm² gives 3,316 segments, 8,000 gives
 * 2,204, 10,000 gives 1,720, 15,000 gives 1,232. The target is 1,500-2,500, so this is the number that keeps the door
 * lines and the shelves and still reads as a drawing.
 */
export const WIREFRAME_MIN_FACE_MM2 = 10000;

export function wireframeEdges(
  source: WireframeSource,
  key: string,
  minFaceMm2 = WIREFRAME_MIN_FACE_MM2,
): EdgeLayer {
  const mm = (v: number): number => v / 1000;
  const points: number[] = [];
  let segments = 0;
  const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): void => {
    points.push(mm(ax), mm(az), mm(ay), mm(bx), mm(bz), mm(by));
    segments += 1;
  };
  for (const b of source.boxes) {
    const { min, max } = b;
    const x0 = min.x, x1 = max.x, y0 = min.y, y1 = max.y, z0 = min.z, z1 = max.z;
    // Four uprights, four top edges, four bottom edges.
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) seg(x, y, z0, x, y, z1);
    for (const z of [z0, z1]) {
      seg(x0, y0, z, x1, y0, z); seg(x1, y0, z, x1, y1, z); seg(x1, y1, z, x0, y1, z); seg(x0, y1, z, x0, y0, z);
    }
  }
  for (const q of source.polygons) {
    const pts = q.points;
    if (pts.length < 3 || polygonArea(pts) < minFaceMm2) continue;
    if (isGlassFace(q.cue)) continue;
    // A face is drawn as its outline. A THIN one - a front, a pane, a worktop, anything under 4 cm - is one rectangle,
    // because that is what it is: drawing its thickness as well put three times as many lines in the same 4 cm and the
    // wall units came out as black blocks. A thick one keeps its uprights, so a carcass reads as a box.
    const thin = Math.abs(q.z1 - q.z0) < 40;
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
      seg(a.x, a.y, q.z1, b.x, b.y, q.z1);
      if (thin) continue;
      seg(a.x, a.y, q.z0, b.x, b.y, q.z0);
      seg(a.x, a.y, q.z0, a.x, a.y, q.z1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const object = new THREE.LineSegments(geometry);
  object.name = 'wireframe-edges';
  object.frustumCulled = false;
  return { object, key, segments };
}
