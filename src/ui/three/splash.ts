/* The splashback, the LED strip under a wall unit, and the small geometry they are built from: a polygon inset
 * along its own edges, a bar of light as a box, the merge that keeps them one draw, and the light a strip throws. */
import { Opening } from '../../core/types';
import { mm } from '../../render3d/units';
import * as THREE from 'three';
/**
 * A polygon pulled in by `d` along its own edges: the offset of a door's outline, so the chamfer below can grow
 * back out to the size the model says and not a millimetre more. Each corner is the meeting point of the two
 * offset edge lines; the winding comes from the signed area, so a shape mirrored into the y-up plane still
 * insets inward instead of outward.
 */
export function insetPolygon(pts: THREE.Vector2[], d: number): THREE.Vector2[] {
  const n = pts.length;
  if (n < 3 || d <= 0) return pts;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = pts[i]!, b = pts[(i + 1) % n]!; area += a.x * b.y - b.x * a.y; }
  const s = area > 0 ? 1 : -1;
  const lines = pts.map((a, i) => {
    const b = pts[(i + 1) % n]!;
    const ex = b.x - a.x, ey = b.y - a.y, len = Math.hypot(ex, ey) || 1;
    return { p: new THREE.Vector2(a.x - (ey / len) * s * d, a.y + (ex / len) * s * d), d: new THREE.Vector2(ex, ey) };
  });
  return pts.map((_, i) => {
    const l1 = lines[(i - 1 + n) % n]!, l2 = lines[i]!;
    const den = l1.d.x * l2.d.y - l1.d.y * l2.d.x;
    if (Math.abs(den) < 1e-9) return l2.p.clone();
    const t = ((l2.p.x - l1.p.x) * l2.d.y - (l2.p.y - l1.p.y) * l2.d.x) / den;
    return new THREE.Vector2(l1.p.x + l1.d.x * t, l1.p.y + l1.d.y * t);
  });
}

/**
 * One LED strip's geometry, in world space, ready to be merged with the rest. The strips are a light source, not a
 * surface: they are drawn with an emissive colour and no light, because a PointLight or a RectAreaLight per strip
 * would put a real light on every strip in the room and cost the frame rate on his phone for a 8 mm line.
 */
export function ledGeometry(poly: { points: { x: number; y: number }[]; holes?: { x: number; y: number }[][]; z0: number; z1: number }): THREE.BufferGeometry {
  const shape = new THREE.Shape(poly.points.map((p) => new THREE.Vector2(mm(p.x), -mm(p.y))).reverse());
  for (const h of poly.holes ?? []) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(mm(p.x), -mm(p.y))).reverse()));
  const g = new THREE.ExtrudeGeometry(shape, { depth: mm(poly.z1 - poly.z0), bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, mm(poly.z0), 0);
  return g.index ? g.toNonIndexed() : g;
}

/** Every strip in the room as one buffer, so the whole room's lighting costs one draw call and not one per strip. */
export function mergeGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (!list.length) return null;
  const parts = list.map((g) => ({ g, pos: g.attributes.position!, nor: g.attributes.normal! }));
  let n = 0;
  for (const p of parts) n += p.pos.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.pos.array as Float32Array, o);
    nor.set(p.nor.array as Float32Array, o);
    o += p.pos.count * 3;
    p.g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

/**
 * How much light this kitchen's own front needs to read its own colour. The five light levels were tuned on one
 * finish (`#8C7A55`) and a fixed set cannot be right for a black kitchen and a cream one: measured at the recorded
 * camera, the dark front read (43,34,28) against a design colour of (58,46,34) and the light one (200,194,185)
 * against (216,203,180). This is the correction curve through those three measured points — luminance in, a
 * multiplier out — clamped so no project can be lit into a white blur.
 */
export function lightGain(colour: string): number {
  const hex = /^#?([0-9a-f]{6})$/i.exec(colour.trim());
  if (!hex) return 1;
  const n = parseInt(hex[1]!, 16);
  const lin = (c: number): number => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const Y = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  const ref = 0.198;
  const dark = Math.max(0, (ref - Y) / ref);
  const light = Math.max(0, (Y - ref) / (1 - ref));
  return Math.min(2.2, Math.max(0.85, 1.03 + 0.9 * dark + 0.36 * light));
}

/**
 * The band's shape is built 0..1 tall from the worktop and the mesh is placed by its centre, so the geometry is
 * shifted down by half its height before it goes on. Without it the band stood 285 mm above the worktop.
 */
export const SPLASH_GEO_Y_SHIFT = -0.5;

/**
 * The same half for the band's length. The extruded shape starts at its own corner, so the mesh is placed at the
 * wall's midpoint and the geometry is shifted back by half its length: without it the band started at the middle of
 * the wall and ran a whole wall past its end, and the hole for the window landed 1.8 m away from the window.
 */
export const SPLASH_GEO_X_SHIFT = -0.5;

/**
 * The aluminium trim on the band's top edge, cut into the pieces between the openings. It was one bar the length of
 * the wall, so it ran straight across the window and read as a bar of its own in the glass — the "horizontal line"
 * he saw in the window.
 */
/**
 * The band's outline, in the shape's own 0..1 space. An opening whose head is above the band does not leave a hole:
 * it takes the top edge off, as a notch in the outline. A hole that ended exactly on the edge left a zero-width slit
 * across the window, and the extruded side wall of that slit drew as a bright line through the glass.
 *
 * Exported so a test can read the OUTLINE POINTS: an opening at the very start of the wall has x0 = 0, and stepping
 * back up to (0, 1) there makes the outline visit the corner twice — a spike whose side wall draws the same line.
 */
export function splashBandShape(
  along0: number, along1: number, worktopTop: number, height: number,
  holes: ReadonlyArray<{ a: number; b: number; from: number; to: number }>,
): THREE.Shape {
  const W = Math.max(1, along1 - along0);
  const yOf = (v: number): number => Math.max(0, (v - worktopTop) / height);
  const reachesTop = holes.filter((h) => yOf(h.to) >= 0.999);
  const inner = holes.filter((h) => yOf(h.to) < 0.999);
  const notches = reachesTop
    .map((h) => ({ x0: (h.a - along0) / W, x1: (h.b - along0) / W, y0: yOf(h.from) }))
    .sort((q, r) => r.x1 - q.x1);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(1, 0);
  shape.lineTo(1, 1);
  for (const n of notches) {
    shape.lineTo(Math.min(1, n.x1), 1);
    shape.lineTo(n.x1, n.y0);
    shape.lineTo(n.x0, n.y0);
    if (n.x0 > 0) shape.lineTo(n.x0, 1);
  }
  // The leftmost notch may already sit on x = 0: going up to (0, 1) and back down to (0, 0) then walks the same
  // edge twice, and the two runs cancel into a zero-width wall 400 mm long.
  const leftmost = notches[notches.length - 1];
  if (!leftmost || leftmost.x0 > 0) shape.lineTo(0, 1);
  shape.lineTo(0, 0);
  for (const h of inner) {
    const x0 = (h.a - along0) / W;
    const x1 = (h.b - along0) / W;
    const y0 = yOf(h.from);
    const y1 = yOf(h.to);
    if (y1 - y0 < 0.001) continue;
    const hole = new THREE.Path();
    hole.moveTo(x0, y0); hole.lineTo(x1, y0); hole.lineTo(x1, y1); hole.lineTo(x0, y1); hole.lineTo(x0, y0);
    shape.holes.push(hole);
  }
  return shape;
}

export function trimSegments(
  along0: number, along1: number, holes: ReadonlyArray<{ a: number; b: number }>, leastMm = 20,
): Array<{ from: number; to: number }> {
  const out: Array<{ from: number; to: number }> = [];
  let at = along0;
  for (const h of [...holes].sort((x, y) => x.a - y.a)) {
    if (h.a - at >= leastMm) out.push({ from: at, to: h.a });
    at = Math.max(at, h.b);
  }
  if (along1 - at >= leastMm) out.push({ from: at, to: along1 });
  return out;
}

/** A point in the band's shape space (0..1 along the wall) back in millimetres along the wall. */
export function splashAlongFromShape(x: number, along0: number, along1: number): number {
  // The mesh stands at the wall's midpoint and the shape is shifted back by half, so shape 0..1 is the wall itself.
  return (along0 + along1) / 2 + (x + SPLASH_GEO_X_SHIFT) * (along1 - along0);
}

/** A hole in the splash band: `a`..`b` along the wall, `from`..`to` above the floor. */
export interface SplashHole { a: number; b: number; from: number; to: number }

/**
 * «السيراميك بيعدّي قدام فتحة الشباك»: the splash band is the wall's own band, so it is cut like the wall — one shape
 * with a hole for every opening on that wall. The hole starts at the SILL, not at the bottom of the band: an opening
 * whose sill sits above the worktop keeps its tiles underneath, and cutting from the worktop up took 970 mm out of a
 * 400 mm window. An opening that starts above the band never reaches it and leaves no hole.
 */
export function splashHoles(
  openings: ReadonlyArray<Pick<Opening, 'wall' | 'along' | 'width' | 'sill' | 'head'>>,
  wall: number,
  along0: number,
  along1: number,
  bandTop: number,
): SplashHole[] {
  const out: SplashHole[] = [];
  for (const o of openings) {
    if (o.wall !== wall) continue;
    if (o.sill >= bandTop) continue;
    const a = Math.max(along0, Math.min(along1, o.along));
    const b = Math.max(along0, Math.min(along1, o.along + o.width));
    if (b - a > 1) out.push({ a, b, from: o.sill, to: o.head });
  }
  return out;
}
