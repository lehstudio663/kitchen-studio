import { convexPenetration, overhangsOutside, round, type Vec } from './geometry';
import { doorSwingPolygon, openingRect } from './openings';
import { wallFrames } from './room';
import type { Layer, Project, Unit } from './types';
import { mechanismProblem } from './mechanismLimits';
import { liftProblem } from './liftMechanisms';
import { cornerProblem, layerOf, stripFor, unitFootprint, unitFootprintParts, unitSpans, unitZ, wallStripSpans } from './units';
import { cornerMechOf, cornerMechProblem } from './corner';
import { STD } from './standards';
import { frontProblems } from './fronts2';
import { drawerBoxProblem } from './drawerBoxes';
import { finishesOf, tileSize } from './finish';
import { columnsOf } from '../model/project';

export type IssueCode =
  | 'RUN_OVERRUN'
  | 'OUT_OF_WALL'
  | 'OUTSIDE_ROOM'
  | 'UNIT_OVERLAP'
  | 'DOOR_BLOCKED'
  | 'DOOR_SWING'
  | 'UNIT_BLOCKS_WINDOW'
  | 'BAD_CORNER_UNIT'
  | 'OPENING_OUT_OF_WALL'
  | 'FRONT_PROBLEM'
  | 'TILE_MISMATCH'
  | 'DRAWER_BOX_TOO_LONG'
  | 'RUN_REMAINDER'
  | 'COLUMN_CLASH';

/**
 * The published limit a unit's own mechanism has to fit, checked against the unit's own size.
 *
 * The flap's code follows the mechanism he picked: a plain lift flap is the folding JT25, a two-leaf folding flap is
 * the adjustable JT26. A corner carousel is the 900 mm turning basket. Nothing is checked when the catalogue gives no
 * number for that side.
 */
function mechanismOfUnit(u: Unit): string | null {
  if (u.shape === 'corner') {
    // The turning basket is sold for a 900 unit, and the catalogue's smallest rotating basket needs 564 mm of leg.
    // Below that there is no basket on the market that turns inside the corner, and the carousel is a drawing of
    // something nobody can buy. Between 564 and 900 the app already picks a smaller tray, so it says nothing.
    if (cornerMechOf(u) === 'carousel' && Math.max(u.legA, u.legB) < 564) {
      return `سلة الركنة الدوارة مش بينفع تركب هنا: أصغر سلة دوارة في الكتالوج بتاخد ${564} مم على الأقل، والركنة دي ${Math.round(Math.max(u.legA, u.legB))} مم. الكتالوج صفحة 132.`;
    }
    return null;
  }
  const flap = (u as { flap?: boolean }).flap;
  if (!flap) return null;
  const kind = (u as { flapMechanism?: 'lift' | 'stay' | 'biFold' | 'HK' | 'HL' }).flapMechanism;
  // HK and HL are the Just Top study's own bi-fold mechanisms: their range is the study's, not the older catalogue's.
  if (kind === 'HK' || kind === 'HL') return liftProblem(kind, u.width);
  const code = kind === 'biFold' ? 'JT26' : kind === 'stay' ? 'JT34' : 'JT25';
  return mechanismProblem(code, { widthMm: u.width, heightMm: u.height, depthMm: u.depth });
}

export interface Issue {
  code: IssueCode;
  severity: 'error' | 'warning';
  /** 0-based wall index when the issue is about a wall. */
  wall?: number;
  unitIds: string[];
  /** Values for message templates. `wall` here is already 1-based for display. */
  data: Record<string, number | string>;
}

export interface RunReport {
  wall: number;
  layer: Layer;
  wallLength: number;
  /** Width of doors that cut the floor run. */
  doorWidth: number;
  available: number;
  used: number;
  overrun: number;
  free: number;
  unitIds: string[];
}

/** Tolerances in mm. */
export const TOL = { overrun: 0.5, overlap: 0.5, outside: 0.5 };

/**
 * «بقية الرصّة أقل من ٢٠٠ مم»: the least piece of wall worth a cabinet. A run that stops with less than this in hand
 * leaves a sliver nobody can fill — the last unit is 140 mm short of the corner and no maker sells a 140 — and the
 * kitchen comes back with a gap at the end. He asked for it as a warning with the number, not a silent drawing.
 */
export const MIN_REMAINDER_MM = 200;

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** How much of each wall each layer consumes vs. what is available. */
export function runReports(p: Project): RunReport[] {
  const frames = wallFrames(p.room);
  const out: RunReport[] = [];
  for (const f of frames) {
    for (const layer of ['floor', 'wall'] as const) {
      // The wall's own units are counted on their nominal spans, so a unit that runs past the wall end still
      // shows its overrun. On top of that, anything else standing in this layer's strip is counted too: a unit
      // on the neighbouring wall that reaches round the corner. Without that second part the report said
      // «600 free» on a wall the fill refused, the report and the drawing disagreeing (the owner's claim (c)).
      const [z0, z1] = layer === 'floor'
        ? [0, STD.baseHeight]
        : [STD.wallElevation, STD.wallElevation + STD.wallHeight];
      const ids: string[] = [];
      const own: Array<[number, number]> = [];
      for (const u of p.units) {
        if (layerOf(u) !== layer) continue;
        for (const sp of unitSpans(p.room, u)) {
          if (sp.wall !== f.index) continue;
          own.push([sp.from, sp.to]);
          if (!ids.includes(u.id)) ids.push(u.id);
        }
      }
      const coveredBy = (intervals: Array<[number, number]>, a: number, b: number): number => {
        let covered = 0;
        let reach = a;
        for (const [from, to] of intervals.slice().sort((x, y) => x[0] - y[0])) {
          const lo = Math.max(from, reach);
          const hi = Math.min(to, b);
          if (hi > lo) { covered += hi - lo; reach = hi; }
        }
        return covered;
      };
      // Union, not sum: two units on the same wall that overlap (an error the checks report separately) must
      // not be counted twice in the length the wall has used.
      let used = coveredBy(own, -Infinity, Infinity);
      // wallStripSpans reports one interval per unit, so two units over the same piece repeat it: merge first,
      // or the same corner would be counted twice.
      const merged: Array<[number, number]> = [];
      for (const [from, to] of wallStripSpans(p.room, f.index, z0, z1, stripFor(layer), p.units).sort((x, y) => x[0] - y[0])) {
        const last = merged[merged.length - 1];
        if (last && from <= last[1] + TOL.overlap) last[1] = Math.max(last[1], to);
        else merged.push([from, to]);
      }
      for (const [from, to] of merged) {
        const extra = (to - from) - coveredBy(own, from, to);
        if (extra > TOL.overlap) used += extra;
      }
      // A wall can be occupied without holding a unit of its own: a unit on the neighbouring wall reaches round
      // the corner. It must still get a report line, or a wall the fill refuses looks untouched.
      for (const u of p.units) {
        if (ids.includes(u.id)) continue;
        if (wallStripSpans(p.room, f.index, z0, z1, stripFor(layer), [u]).length) ids.push(u.id);
      }
      if (ids.length === 0) continue;
      // Only the part of a door that is actually on this wall cuts the run: a door hanging past the wall end
      // (an error the checks report separately) used to have its full width subtracted here while the fill
      // blocked only the part inside the wall, so the report and the fill disagreed (DeepSeek, panel round 1).
      const doorWidth =
        layer === 'floor'
          ? sum(p.openings
              .filter((o) => o.kind === 'door' && o.wall === f.index)
              .map((o) => Math.max(0, Math.min(f.length, o.along + o.width) - Math.max(0, o.along))))
          : 0;
      const available = f.length - doorWidth;
      out.push({
        wall: f.index,
        layer,
        wallLength: round(f.length),
        doorWidth,
        available: round(available),
        used: round(used),
        overrun: round(Math.max(0, used - available)),
        free: round(Math.max(0, available - used)),
        unitIds: ids,
      });
    }
  }
  return out;
}

function zOverlap(a: Unit, b: Unit): number {
  const [a0, a1] = unitZ(a);
  const [b0, b1] = unitZ(b);
  return Math.min(a1, b1) - Math.max(a0, b0);
}

/** Logging switch for the span trace. Off unless KCAD_TRACE_SPANS is set; it changes no result. */
function traceSpans(): boolean {
  try {
    // Node (tests, scripts): KCAD_TRACE_SPANS=1. Browser (the real app): set globalThis.__KCAD_TRACE__ = true
    // from the console or from a test harness before an edit, and the same lines print to the console.
    if (typeof process !== 'undefined' && process.env && process.env.KCAD_TRACE_SPANS === '1') return true;
    return (globalThis as { __KCAD_TRACE__?: boolean }).__KCAD_TRACE__ === true;
  } catch {
    return false;
  }
}

export function checkProject(p: Project): Issue[] {
  const issues: Issue[] = [];
  // A floor and a splashback in the same tile but at two sizes is almost always one of the two typed wrong: the
  // client picks a tile, not a colour. Same colour, different module or joint, is worth saying out loud once.
  {
    const f = finishesOf(p);
    const floorTile = Math.max(0, Math.round(f.floor.tileMm || 0));
    const wall = tileSize(f.backsplash.tile);
    const wallTile = Math.min(wall.w, wall.h);
    const sameColour = f.floor.colour.trim().toLowerCase() === f.backsplash.colour.trim().toLowerCase();
    if (f.floor.kind === 'tile' && f.backsplash.kind === 'tile' && sameColour
      && (floorTile !== wallTile || (f.floor.jointMm ?? 3) !== (f.backsplash.jointMm ?? 3))) {
      issues.push({
        code: 'TILE_MISMATCH', severity: 'warning', unitIds: [],
        data: { floorTile, wallTile, floorJoint: f.floor.jointMm ?? 3, wallJoint: f.backsplash.jointMm ?? 3 },
      });
    }
  }
  const frames = wallFrames(p.room);
  const footprints = new Map(p.units.map((u) => [u.id, unitFootprint(p.room, u)] as const));
  const partsOf = new Map(p.units.map((u) => [u.id, unitFootprintParts(p.room, u)] as const));
  /** Worst penetration between two units, over their convex parts. */
  const worst = (a: string, b: string) => Math.max(...partsOf.get(a)!.flatMap((pa) => partsOf.get(b)!.map((pb) => convexPenetration(pa, pb))));

  // A column is in the room, and the sheet has to say so. The model has carried `columns` for a while and the plan
  // draws them, but nothing checked a unit against one: a 300x300 column inside a 600 mm cabinet printed as a plain
  // 600 mm cabinet on the elevation, the cut list and the takeoff, and the workshop cut a unit that cannot be fitted.
  // Measured on the owner's kitchen with a 300 mm column at (900,150): checkProject returned one issue (a run
  // remainder) and nothing about the cabinet standing on the column.
  for (const c of columnsOf(p)) {
    // `x,y` is the column's CENTRE, which is how the plan draws it (a column at 900 with w=300 covers 750..1050). The
    // first version of this check read it as a corner and grew the rectangle by a half-depth on every side when `rot`
    // was set: it warned about a cabinet 150 mm clear of the column and stayed silent about one standing on it.
    const hw = Math.abs(c.w) / 2;
    const hd = Math.abs(c.d) / 2;
    const a = ((c.rot ?? 0) * Math.PI) / 180;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const rect: Vec[] = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([dx, dy]) => ({
      x: c.x + dx! * cos - dy! * sin,
      y: c.y + dx! * sin + dy! * cos,
    }));
    for (const u of p.units) {
      const depth = Math.max(...partsOf.get(u.id)!.map((part) => convexPenetration(rect, part)));
      if (depth > 0.5) {
        issues.push({ code: 'COLUMN_CLASH', severity: 'error', unitIds: [u.id], data: { name: u.name, column: c.id, overlap: round(depth) } });
      }
    }
  }
  // Openings must sit inside their wall.
  for (const o of p.openings) {
    const f = frames[o.wall];
    if (!f || o.along < -TOL.outside || o.along + o.width > f.length + TOL.outside) {
      issues.push({
        code: 'OPENING_OUT_OF_WALL',
        severity: 'error',
        wall: o.wall,
        unitIds: [],
        data: { wall: o.wall, kind: o.kind },
      });
    }
  }

  // Unit shape, span-in-wall and room containment.
  const flaggedOutOfWall = new Set<string>();
  for (const u of p.units) {
    // A stored mechanism that this body or layer cannot take is a corner that will not be built as drawn.
    const mechBad = u.shape === 'corner' ? cornerMechProblem(u) : null;
    // A flap or a carousel outside the range the catalogue publishes is refused with the range and its page: the
    // mechanism does not hold the leaf, and the kitchen comes back.
    const limitBad = mechanismOfUnit(u);
    // A drawer box longer than the unit's own inside is a box the workshop cannot fit: the reason carries both
    // numbers so the fix is one number.
    const boxBad = drawerBoxProblem(u as never);
    if (boxBad) {
      issues.push({ code: 'DRAWER_BOX_TOO_LONG', severity: 'warning', unitIds: [u.id], data: { name: u.name, reason: boxBad } });
    }
    if (limitBad) {
      issues.push({ code: 'BAD_CORNER_UNIT', severity: 'warning', unitIds: [u.id], data: { name: u.name, reason: limitBad } });
    }
    const bad = cornerProblem(p.room, u) ?? mechBad;
    if (bad) {
      issues.push({
        code: 'BAD_CORNER_UNIT',
        severity: 'error',
        unitIds: [u.id],
        data: { name: u.name, reason: bad },
      });
      continue;
    }
    for (const s of unitSpans(p.room, u)) {
      const f = frames[s.wall];
      if (!f) continue;
      const before = Math.max(0, -s.from);
      const beyond = Math.max(0, s.to - f.length);
      if (before > TOL.outside || beyond > TOL.outside) {
        flaggedOutOfWall.add(u.id);
        // Trace, not behaviour: with KCAD_TRACE_SPANS set, every OUT_OF_WALL prints the exact numbers the
        // loop compared, so a wrong span can be read off instead of guessed at.
        if (traceSpans()) {
          console.log('SPAN_TRACE ' + JSON.stringify({
            code: 'OUT_OF_WALL',
            unitId: u.id,
            name: u.name,
            shape: u.shape,
            uWall: (u as { wall?: number }).wall,
            sWall: s.wall,
            from: s.from,
            to: s.to,
            fLength: f.length,
            framesUWallLength: frames[(u as { wall?: number }).wall ?? -1]?.length ?? null,
            before,
            beyond,
          }));
        }
        issues.push({
          code: 'OUT_OF_WALL',
          severity: 'error',
          wall: s.wall,
          unitIds: [u.id],
          data: { name: u.name, wall: s.wall, by: round(Math.max(before, beyond)) },
        });
      }
    }
    if (!flaggedOutOfWall.has(u.id)) {
      for (const out of overhangsOutside(footprints.get(u.id)!, p.room)) {
        if (out.by <= TOL.outside) continue;
        if (traceSpans()) {
          console.log('SPAN_TRACE ' + JSON.stringify({
            code: 'OUTSIDE_ROOM',
            unitId: u.id,
            name: u.name,
            shape: u.shape,
            uWall: (u as { wall?: number }).wall ?? null,
            sWall: out.wall,
            from: null,
            to: null,
            fLength: frames[out.wall]?.length ?? null,
            framesUWallLength: frames[(u as { wall?: number }).wall ?? -1]?.length ?? null,
            before: null,
            beyond: out.by,
          }));
        }
        issues.push({
          code: 'OUTSIDE_ROOM',
          severity: 'error',
          wall: out.wall,
          unitIds: [u.id],
          data: { name: u.name, by: round(out.by), wall: out.wall },
        });
      }
    }
  }

  // Aggregate run totals per wall and layer.
  for (const r of runReports(p)) {
    if (r.overrun > TOL.overrun) {
      issues.push({
        code: 'RUN_OVERRUN',
        severity: 'error',
        wall: r.wall,
        unitIds: r.unitIds,
        data: { wall: r.wall, layer: r.layer, used: r.used, available: r.available, overrun: r.overrun },
      });
      continue;
    }
    // A remainder under the smallest useful cabinet is a gap at the end of the run: said once per wall and layer,
    // with the number left over and the limit, so the fix is one width to change.
    if (r.free > TOL.overrun && r.free < MIN_REMAINDER_MM) {
      issues.push({
        code: 'RUN_REMAINDER',
        severity: 'warning',
        wall: r.wall,
        unitIds: r.unitIds,
        data: { wall: r.wall, layer: r.layer, free: r.free, min: MIN_REMAINDER_MM },
      });
    }
  }

  // Unit vs unit (only when their height ranges overlap).
  for (let i = 0; i < p.units.length; i++) {
    for (let j = i + 1; j < p.units.length; j++) {
      const a = p.units[i]!;
      const b = p.units[j]!;
      // TOL.overlap, not a magic 1 mm: a 0.8 mm vertical intersection was silently ignored while the rest of
      // the engine uses 0.5 mm, so two units that really do intersect could pass validation (Groq, panel
      // round 2).
      if (zOverlap(a, b) <= TOL.overlap) continue;
      const depth = worst(a.id, b.id);
      if (depth > TOL.overlap) {
        issues.push({
          code: 'UNIT_OVERLAP',
          severity: 'error',
          unitIds: [a.id, b.id],
          data: { a: a.name, b: b.name, depth: round(depth) },
        });
      }
    }
  }

  // Doors and windows against units.
  for (const o of p.openings) {
    if (!frames[o.wall]) continue;
    if (o.kind === 'door') {
      const doorway = openingRect(p.room, o, 100);
      const swing = doorSwingPolygon(p.room, o);
      for (const u of p.units) {
        if (unitZ(u)[0] >= o.head) continue; // above the door leaf
        const fp = footprints.get(u.id)!;
        const inDoorway = Math.max(...partsOf.get(u.id)!.map((pa) => convexPenetration(pa, doorway)));
        const inSwing = swing ? Math.max(...partsOf.get(u.id)!.map((pa) => convexPenetration(pa, swing))) : 0;
        if (inDoorway > TOL.overlap) {
          issues.push({
            code: 'DOOR_BLOCKED',
            severity: 'error',
            wall: o.wall,
            unitIds: [u.id],
            data: { name: u.name, wall: o.wall, by: round(inDoorway) },
          });
        } else if (inSwing > TOL.overlap) {
          issues.push({
            code: 'DOOR_SWING',
            severity: 'error',
            wall: o.wall,
            unitIds: [u.id],
            data: { name: u.name, wall: o.wall, by: round(inSwing) },
          });
        }
      }
    } else {
      const zone = openingRect(p.room, o, 400);
      for (const u of p.units) {
        const [u0, u1] = unitZ(u);
        if (Math.min(u1, o.head) - Math.max(u0, o.sill) <= 1) continue;
        if (convexPenetration(footprints.get(u.id)!, zone) > TOL.overlap) {
          issues.push({
            code: 'UNIT_BLOCKS_WINDOW',
            severity: layerOf(u) === 'wall' ? 'error' : 'warning',
            wall: o.wall,
            unitIds: [u.id],
            data: { name: u.name, wall: o.wall },
          });
        }
      }
    }
  }

  // Fronts: a layout that does not add up to its unit is an error, with the millimetres in the message.
  for (const u of p.units) {
    if (u.shape === 'free') continue;
    for (const problem of frontProblems(u)) {
      issues.push({
        code: 'FRONT_PROBLEM',
        severity: 'error',
        unitIds: [u.id],
        data: { name: u.name, detail: problem.message, value: Math.round(problem.value * 10) / 10 },
      });
    }
  }

  return issues;
}
