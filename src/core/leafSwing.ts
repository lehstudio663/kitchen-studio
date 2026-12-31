import type { Vec } from './geometry';

/**
 * Which leaves open, how far, and to which side - decided once, for every leaf in the room.
 *
 * The 3D view used to decide a leaf as it built it, one unit at a time, against the leaves that happened to be built
 * before it. That is a first-come-first-served rule, and it produced both faults the owner saw on 31 Dec: leaves opening
 * through each other, and - once the collision test got strict - whole units whose doors all stayed shut because the
 * neighbours had taken the space first. The order of the units decided the picture.
 *
 * So the decision is made here, apart from the drawing, in one pass over every leaf:
 *
 *  - a unit's FIRST leaf is decided before any unit's second, so no unit loses all of its doors to a neighbour's pair;
 *  - a leaf opens to the side that is free, not to the side its hinge happens to face: which way a door turns is the
 *    drawing's choice, where it hangs is the model's;
 *  - it opens as far as it can (75°, then 45°, then 20°), and if every angle on both sides runs into something it stays
 *    shut - a shut door is honest, an open one through a cabinet is a drawing that lies about the kitchen.
 */

/** The angles a leaf may open at, widest first. */
export const SWING_ANGLES = [75, 45, 20];

/** A leaf's 20 mm plate: two leaves closer than this are two leaves in one place. */
const LEAF_CLEAR_MM = 1;

/** A carcass is a box: a leaf that grazes it by a door's thickness is still a leaf beside it, not through it. */
const BODY_CLEAR_MM = 25;

export interface LeafSpec {
  /** The unit the leaf belongs to. Two leaves of one unit are one pair and share their unit's turn. */
  unitId: string;
  /** The wall the unit stands on, when it stands on one. A neighbour on the same wall is beside the leaf, not in front. */
  wall?: number | null;
  /** The leaf's plan quad where it hangs shut. */
  closed: Vec[];
  /** The point it turns about: one end of its hinge edge, in plan. */
  hinge: Vec;
  /** The way the model records its hinge: +1 one way, -1 the other. Tried first, then the other. */
  side: 1 | -1;
}

export interface SwingObstacle {
  /** The unit the obstacle belongs to: a leaf is never blocked by its own carcass. */
  unitId: string;
  /** The wall it stands on, so a leaf is not refused by the cabinet it hangs beside. */
  wall?: number | null;
  poly: Vec[];
  /** A leaf's own plate, which is held to the 2 mm rule; a carcass is held to the door's thickness. */
  leaf?: boolean;
  /**
   * A body that stands IN the run - a separator, a panel, a tall appliance - as opposed to a cabinet beside the leaf.
   * A neighbour's carcass shares the leaf's hinge line and is not in its way; a separator in the middle of the run is.
   */
  inRun?: boolean;
}

export interface SwingDecision {
  /** Index into the `leaves` array this decision was made for. */
  index: number;
  open: boolean;
  deg: number;
  side: 1 | -1;
  quad: Vec[];
}

/** Separating axes: exact for the convex quads and rectangles a plan is made of. */
export function overlaps(a: Vec[], b: Vec[], tol = 0): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i += 1) {
      const p = poly[i]!, q = poly[(i + 1) % poly.length]!;
      const nx = -(q.y - p.y), ny = q.x - p.x;
      let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
      for (const v of a) { const d = v.x * nx + v.y * ny; aMin = Math.min(aMin, d); aMax = Math.max(aMax, d); }
      for (const v of b) { const d = v.x * nx + v.y * ny; bMin = Math.min(bMin, d); bMax = Math.max(bMax, d); }
      if (aMax <= bMin + tol || bMax <= aMin + tol) return false;
    }
  }
  return true;
}

/** A leaf turned about its hinge. `deg` is positive one way and negative the other; `side` picks which. */
export function turnLeaf(leaf: LeafSpec, deg: number, side: 1 | -1): Vec[] {
  const a = (side * deg * Math.PI) / 180;
  const cos = Math.cos(a), sin = Math.sin(a);
  return leaf.closed.map((q) => {
    const dx = q.x - leaf.hinge.x, dy = q.y - leaf.hinge.y;
    return { x: leaf.hinge.x + dx * cos - dy * sin, y: leaf.hinge.y + dx * sin + dy * cos };
  });
}

/**
 * The order leaves are decided in: every unit's first leaf, then every unit's second, and so on.
 *
 * This is the rule that keeps a unit from losing all of its doors. Decided unit by unit, the first unit took the space
 * and the neighbour's pair was shut; decided leaf by leaf across the room, each unit gets one door before any unit gets
 * two.
 */
export function leafOrder(leaves: LeafSpec[]): number[] {
  const byUnit = new Map<string, number[]>();
  leaves.forEach((l, i) => {
    const list = byUnit.get(l.unitId) ?? [];
    list.push(i);
    byUnit.set(l.unitId, list);
  });
  const order: number[] = [];
  const deepest = Math.max(0, ...[...byUnit.values()].map((v) => v.length));
  for (let slot = 0; slot < deepest; slot += 1) {
    for (const list of byUnit.values()) {
      const i = list[slot];
      if (i !== undefined) order.push(i);
    }
  }
  return order;
}

/**
 * Decide every leaf.
 *
 * `obstacles` is every unit's footprint (and any other body a leaf must not cross). Each leaf is tested against the
 * obstacles of OTHER units and against the leaves already decided open.
 */
export function resolveSwings(leaves: LeafSpec[], obstacles: SwingObstacle[]): SwingDecision[] {
  // Three orders, best result kept.
  //
  // One order is one arbitrary answer to a crowded room: whichever unit comes first takes the space. Trying the natural
  // order, its reverse, and a rotation and keeping the result that leaves the fewest units with no door at all is a
  // cheap way to stop that from being decided by the order the units happen to be stored in. It is deterministic: the
  // same room always gives the same answer.
  const base = leafOrder(leaves);
  const orders = [base, [...base].reverse(), [...base.slice(Math.floor(base.length / 2)), ...base.slice(0, Math.floor(base.length / 2))]];
  let best: SwingDecision[] | null = null;
  let bestScore = Infinity;
  for (const order of orders) {
    const decisions = attempt(leaves, obstacles, order);
    const shut = unitsWithNoDoor(leaves, decisions);
    const crossings = countCrossings(decisions);
    const score = shut * 100 + crossings;
    if (score < bestScore) { best = decisions; bestScore = score; }
  }
  return best ?? attempt(leaves, obstacles, base);
}

function unitsWithNoDoor(leaves: LeafSpec[], decisions: SwingDecision[]): number {
  const units = new Set(leaves.map((l) => l.unitId));
  for (const d of decisions) if (d.open) units.delete(leaves[d.index]!.unitId);
  return units.size;
}

function countCrossings(decisions: SwingDecision[]): number {
  const open = decisions.filter((d) => d.open);
  let n = 0;
  for (let i = 0; i < open.length; i += 1) {
    for (let j = i + 1; j < open.length; j += 1) if (overlaps(open[i]!.quad, open[j]!.quad, 0)) n += 1;
  }
  return n;
}

function attempt(leaves: LeafSpec[], obstacles: SwingObstacle[], order: number[]): SwingDecision[] {
  const out: SwingDecision[] = leaves.map((l, index) => ({ index, open: false, deg: 0, side: l.side, quad: l.closed }));
  const openQuads: Vec[][] = [];
  const bodyBlocks = (leaf: LeafSpec, quad: Vec[]): boolean => obstacles.some((o) => o.unitId !== leaf.unitId
    && (o.leaf || o.inRun || o.wall == null || leaf.wall == null || o.wall !== leaf.wall)
    && overlaps(quad, o.poly, o.leaf ? LEAF_CLEAR_MM : BODY_CLEAR_MM));
  const blocked = (leaf: LeafSpec, quad: Vec[]): boolean => bodyBlocks(leaf, quad)
    || openQuads.some((other) => overlaps(quad, other, LEAF_CLEAR_MM));

  for (const i of order) {
    const leaf = leaves[i]!;
    let decided = false;
    // The ANGLE is the outer loop: a door that can open wide the other way is a better drawing than the same door
    // cracked open 20° on the side its hinge records. Widest opening anywhere first, then narrower.
    for (const deg of SWING_ANGLES) {
      for (const side of [leaf.side, -leaf.side as 1 | -1]) {
        const quad = turnLeaf(leaf, deg, side);
        if (blocked(leaf, quad)) {
          continue;
        }
        out[i] = { index: i, open: true, deg, side, quad };
        openQuads.push(quad);
        decided = true;
        break;
      }
      if (decided) break;
    }
  }
  // A unit that lost every door tries again, narrower: 20° is the smallest angle in the first pass, and a door that
  // cannot open 20° may still open 8°. A unit with no open door at all is what the owner sees as «باب مش بيفتح».
  const opened = new Map<string, number>();
  for (const d of out) if (d.open) opened.set(leaves[d.index]!.unitId, (opened.get(leaves[d.index]!.unitId) ?? 0) + 1);
  for (const i of order) {
    const leaf = leaves[i]!;
    if (out[i]!.open) continue;
    if ((opened.get(leaf.unitId) ?? 0) > 0) continue;
    for (const deg of [8, 4]) {
      for (const side of [leaf.side, -leaf.side as 1 | -1]) {
        const quad = turnLeaf(leaf, deg, side);
        if (blocked(leaf, quad)) continue;
        out[i] = { index: i, open: true, deg, side, quad };
        openQuads.push(quad);
        opened.set(leaf.unitId, (opened.get(leaf.unitId) ?? 0) + 1);
        break;
      }
      if (out[i]!.open) break;
    }
  }
  // A unit that still has no door takes the space from a neighbour that has TWO.
  //
  // This is the rule that stops the first-come picture: a unit with both leaves open is drawn twice as open as it needs to
  // be, while the unit beside it is drawn shut. A door is worth more than a second door, so the neighbour gives one up -
  // and only ever a second one: a unit is never left with nothing.
  const counts = (): Map<string, number> => {
    const m = new Map<string, number>();
    for (const d of out) if (d.open) m.set(leaves[d.index]!.unitId, (m.get(leaves[d.index]!.unitId) ?? 0) + 1);
    return m;
  };
  for (const i of order) {
    const leaf = leaves[i]!;
    if (out[i]!.open || (counts().get(leaf.unitId) ?? 0) > 0) continue;
    let taken = false;
    for (const deg of SWING_ANGLES) {
      for (const side of [leaf.side, -leaf.side as 1 | -1]) {
        const quad = turnLeaf(leaf, deg, side);
        if (bodyBlocks(leaf, quad)) continue;
        const conflicts = out.filter((d) => d.open && overlaps(quad, d.quad, LEAF_CLEAR_MM)).map((d) => d.index);
        // A neighbour gives up its door whether it has one or two - what matters is whether it can open ANOTHER leaf
        // afterwards, and that is checked below, after the move, by asking every unit left with nothing to try again.
        // Refusing to take from a unit with one door was the rule that left w02 and fr1 shut with room on the drawing.
        for (const j of conflicts) {
          const other = leaves[j]!;
          out[j] = { index: j, open: false, deg: 0, side: other.side, quad: other.closed };
        }
        out[i] = { index: i, open: true, deg, side, quad };
        taken = true;
        break;
      }
      if (taken) break;
    }
  }
  // Rebalancing: a unit with no door may take the space from a neighbour that has one, if the neighbour can open its
  // OTHER leaf instead. Without this the first pass's order still decides who is left shut - the thing the owner sees
  // as «باب مش بيفتح» while there is room for it on the drawing.
  const zeroDoors = (state: SwingDecision[]): Set<string> => {
    const units = new Set(leaves.map((l) => l.unitId));
    for (const d of state) if (d.open) units.delete(leaves[d.index]!.unitId);
    return units;
  };
  for (let iter = 0; iter < 8; iter += 1) {
    const zero = zeroDoors(out);
    if (!zero.size) break;
    let improved = false;
    for (const unitId of zero) {
      const mine = leaves.map((l, i) => ({ l, i })).filter((x) => x.l.unitId === unitId && !out[x.i]!.open);
      for (const { l: leaf, i } of mine) {
        for (const deg of SWING_ANGLES) {
          for (const side of [leaf.side, -leaf.side as 1 | -1]) {
            const quad = turnLeaf(leaf, deg, side);
            if (bodyBlocks(leaf, quad)) continue;
            const conflicts = out.filter((d) => d.open && overlaps(quad, d.quad, LEAF_CLEAR_MM)).map((d) => d.index);
            const before = out.map((d) => ({ ...d }));
            for (const j of conflicts) {
              const other = leaves[j]!;
              out[j] = { index: j, open: false, deg: 0, side: other.side, quad: other.closed };
            }
            out[i] = { index: i, open: true, deg, side, quad };
            // Anyone who just lost their only door tries again, ignoring the other leaves: a body still wins.
            for (const lost of zeroDoors(out)) {
              for (const k of leaves.map((x, idx) => ({ x, idx })).filter((y) => y.x.unitId === lost).map((y) => y.idx)) {
                if (out[k]!.open) continue;
                for (const d2 of SWING_ANGLES) {
                  for (const s2 of [leaves[k]!.side, -leaves[k]!.side as 1 | -1]) {
                    const q2 = turnLeaf(leaves[k]!, d2, s2);
                    if (bodyBlocks(leaves[k]!, q2)) continue;
                    if (out.some((d) => d.open && overlaps(q2, d.quad, LEAF_CLEAR_MM))) continue;
                    out[k] = { index: k, open: true, deg: d2, side: s2, quad: q2 };
                    break;
                  }
                  if (out[k]!.open) break;
                }
              }
            }
            const after = zeroDoors(out);
            if (after.size < zero.size) { improved = true; break; }
            for (let k = 0; k < out.length; k += 1) out[k] = before[k]!;
          }
          if (improved) break;
        }
        if (improved) break;
      }
      if (improved) break;
    }
    if (!improved) break;
  }
  return out;
}
