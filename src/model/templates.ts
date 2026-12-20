import { wallFrames } from '../core/room';
import type { CornerUnit, Layer, Project, StraightUnit, Unit } from '../core/types';
import { stripFor, unitSpans, wallStripSpans } from '../core/units';
import { doorSwingPolygon, openingRect } from '../core/openings';
import { clipPolygonToBox, dot, sub, type Vec } from '../core/geometry';
import { STD } from '../ui/logic';
import { settingsOf } from './project';

/**
 * Ready layouts and wall auto-fill. Both build ordinary units and return an ordinary Project, so everything
 * afterwards goes through the same commands as a hand-built kitchen. No special cases downstream.
 */

export interface Labels { base: string; wall: string; filler: string; sink: string; tall: string; corner: string }

export const LABELS_AR: Labels = { base: 'قاعدة', wall: 'علوي', filler: 'حشو', sink: 'حوض', tall: 'دولاب طويل', corner: 'ركنة' };
export const LABELS_EN: Labels = { base: 'Base', wall: 'Wall', filler: 'Filler', sink: 'Sink', tall: 'Tall', corner: 'Corner' };

export const MODULE = 600;

const straight = (u: Omit<StraightUnit, 'shape'>): StraightUnit => ({ shape: 'straight', ...u });

/** Height range a layer occupies, so openings only block the layer they actually cross. */
function layerRange(layer: Layer): [number, number] {
  return layer === 'floor' ? [0, STD.baseHeight] : [STD.wallElevation, STD.wallElevation + STD.wallHeight];
}

/**
 * Free [from,to] intervals on `wall` for `layer`: not occupied by a unit, and not crossing an opening
 * that reaches into that layer's height range. A window with a high sill leaves the base run alone;
 * a window at counter height stops the wall units from running across it; a door stops both.
 */
export function freeIntervals(p: Project, wall: number, layer: Layer): Array<[number, number]> {
  const L = wallFrames(p.room)[wall]?.length ?? 0;
  const [z0, z1] = layerRange(layer);
  const clear = settingsOf(p).windowClearance;
  // What is already standing in the strip this wall's units would occupy: the same rule the app uses when it
  // places a unit by hand, so the fill and a hand-placed unit agree on what is free.
  const blocked: Array<[number, number]> = wallStripSpans(p.room, wall, z0, z1, stripFor(layer), p.units);
  for (const o of p.openings) {
    if (o.wall !== wall) continue;
    if (!(o.sill < z1 && o.head > z0)) continue;
    const pad = o.kind === 'window' ? clear : 0;
    blocked.push([Math.max(0, o.along - pad), Math.min(L, o.along + o.width + pad)]);
  }
  // A door on a neighbouring wall takes part of this wall's strip twice over: its doorway (so a unit never
  // stands across the opening, whichever way the leaf swings) and, when it swings into the room, the part of
  // its sweep that lands in this strip. Both are measured from the door's own geometry, not from a fixed bite,
  // so a door hard against the corner blocks exactly as much as it really takes.
  const f0 = wallFrames(p.room)[wall];
  if (f0) {
    const strip = stripFor(layer);
    const blockPolygon = (poly: Vec[]): void => {
      const local = poly.map((pt) => {
        const d = sub(pt, f0.a);
        return { x: dot(d, f0.u), y: dot(d, f0.n) };
      });
      const clipped = clipPolygonToBox(local, 0, L, 0, strip);
      if (clipped.length < 3) return;
      const xs = clipped.map((pt) => pt.x);
      const from = Math.max(0, Math.min(...xs));
      const to = Math.min(L, Math.max(...xs));
      if (to - from > 1) blocked.push([from, to]);
    };
    for (const o of p.openings) {
      if (o.kind !== 'door' || o.wall === wall) continue;
      if (!(o.sill < z1 && o.head > z0)) continue;
      blockPolygon(openingRect(p.room, o, 100));
      const swing = doorSwingPolygon(p.room, o);
      if (swing) blockPolygon(swing);
    }
  }
  blocked.sort((a, b) => a[0] - b[0]);
  const out: Array<[number, number]> = [];
  let x = 0;
  for (const [a, b] of blocked) {
    if (a - x > 1) out.push([x, a]);
    x = Math.max(x, b);
  }
  if (L - x > 1) out.push([x, L]);
  return out;
}

/** How much of a wall is still free for `layer`, mm. */
export function wallLeftover(p: Project, wall: number, layer: Layer): number {
  return freeIntervals(p, wall, layer).reduce((sum, [a, b]) => sum + (b - a), 0);
}

/** Units that fill one free interval: 600 modules plus a filler strip (or one widened module) for the rest. */
function fillInterval(idBase: string, wall: number, layer: Layer, from: number, to: number, lab: Labels, minUnit: number): Unit[] {
  const span = to - from;
  if (span < 1) return [];
  const depth = layer === 'floor' ? STD.baseDepth : STD.wallDepth;
  const height = layer === 'floor' ? STD.baseHeight : STD.wallHeight;
  const elevation = layer === 'floor' ? 0 : STD.wallElevation;
  const out: Unit[] = [];
  let x = from;
  let left = span;
  let i = 0;
  // Whole 600 modules while a usable piece still fits after them.
  while (left >= MODULE + minUnit) {
    out.push(straight({
      id: `${idBase}-${i}`, name: layer === 'floor' ? lab.base : lab.wall, category: layer === 'floor' ? 'base' : 'wall', wall, along: x,
      width: MODULE, depth, height, elevation, doors: layer === 'floor' ? 2 : 1,
    }));
    x += MODULE; left -= MODULE; i += 1;
  }
  if (left <= 0) return out;
  if (left >= minUnit) {
    out.push(straight({
      id: `${idBase}-${i}`, name: layer === 'floor' ? lab.base : lab.wall, category: layer === 'floor' ? 'base' : 'wall', wall, along: x,
      width: left, depth, height, elevation, doors: layer === 'floor' ? 2 : 1,
    }));
    return out;
  }
  // Too narrow to be a unit: it is a filler panel, with its own width, never a sliver unit.
  out.push(straight({ id: `${idBase}-f`, name: lab.filler, category: layer === 'floor' ? 'base' : 'wall', wall, along: x, width: left, depth, height, elevation }));
  return out;
}

/** "Fill this wall": distributes standard units over the free parts of a wall and puts a filler in the rest. */
export const fillWall =
  (wall: number, layer: Layer, lab: Labels, prefix = 'auto') =>
  (p: Project): Project => {
    const added: Unit[] = [];
    freeIntervals(p, wall, layer).forEach(([from, to], k) => {
      added.push(...fillInterval(`${prefix}${wall}${layer[0]}${k}`, wall, layer, from, to, lab, settingsOf(p).minUnitWidth));
    });
    return added.length ? { ...p, units: [...p.units, ...added] } : p;
  };

/** One unit per free interval so the run reads as a kitchen: sink in the widest floor gap, fillers at the ends. */
export const fillWallWithSink =
  (wall: number, lab: Labels) =>
  (p: Project): Project => {
    const gaps = freeIntervals(p, wall, 'floor');
    if (!gaps.length) return p;
    const widest = gaps.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
    const units: Unit[] = [];
    gaps.forEach(([from, to], k) => {
      const isSink = from === widest[0] && to === widest[1] && to - from >= STD.baseDepth + 300;
      if (isSink) {
        // The sink goes in the middle of the widest gap, but only where the two ends still take a real unit.
        // Centring it blindly produced 25 mm fillers on both sides of a 950 mm gap (DeepSeek, panel round 1):
        // a sliver no kitchen has. If the spare is too small for two units the sink moves flush and the spare
        // goes to one side; if it is smaller than one unit the sink widens to fill the gap.
        const minUnit = settingsOf(p).minUnitWidth;
        const spare = (to - from) - 900;
        const width = spare < minUnit ? to - from : 900;
        const start = spare >= 2 * minUnit ? Math.round(from + spare / 2) : from;
        if (start > from) units.push(...fillInterval(`s${wall}_${k}a`, wall, 'floor', from, start, lab, minUnit));
        units.push(straight({ id: `s${wall}_${k}`, name: lab.sink, category: 'base', wall, along: start, width, depth: STD.baseDepth, height: STD.baseHeight, elevation: 0, doors: 2 }));
        if (to > start + width) units.push(...fillInterval(`s${wall}_${k}b`, wall, 'floor', start + width, to, lab, minUnit));
      } else {
        units.push(...fillInterval(`f${wall}_${k}`, wall, 'floor', from, to, lab, settingsOf(p).minUnitWidth));
      }
    });
    return { ...p, units: [...p.units, ...units] };
  };

export type TemplateKind = 'straight' | 'l' | 'u' | 'galley';

const cornerUnit = (id: string, vertex: number, layer: Layer, lab: Labels, legA: number, legB: number): CornerUnit => ({
  shape: 'corner', id, name: lab.corner, category: layer === 'floor' ? 'base' : 'wall', vertex, legA, legB,
  depthA: layer === 'floor' ? STD.baseDepth : STD.wallDepth,
  depthB: layer === 'floor' ? STD.baseDepth : STD.wallDepth,
  height: layer === 'floor' ? STD.baseHeight : STD.wallHeight,
  elevation: layer === 'floor' ? 0 : STD.wallElevation,
});

/** Which walls each template runs along, and where the 135 corners go. */
export function templateWalls(kind: TemplateKind): { walls: number[]; corners: number[] } {
  switch (kind) {
    case 'straight': return { walls: [0], corners: [] };
    case 'l': return { walls: [0, 3], corners: [0] };
    case 'u': return { walls: [0, 1, 2], corners: [1, 2] };
    case 'galley': return { walls: [0, 2], corners: [] };
  }
}

/**
 * A whole starting layout: room outline + corners + filled runs, top and bottom.
 * Straight/L/U/galley are the four layouts he starts from; every unit is then editable through commands.
 */
export function applyTemplate(kind: TemplateKind, p: Project, lab: Labels): Project {
  const { walls, corners } = templateWalls(kind);
  let out: Project = { ...p, units: [], openings: [] };
  const cornerUnits: Unit[] = [];
  for (const v of corners) {
    cornerUnits.push(cornerUnit(`corner${v}`, v, 'floor', lab, 900, 900));
    cornerUnits.push(cornerUnit(`corner${v}u`, v, 'wall', lab, 600, 600));
  }
  out = { ...out, units: cornerUnits };
  for (const w of walls) {
    out = fillWallWithSink(w, lab)(out);
    out = fillWall(w, 'wall', lab)(out);
  }
  return out;
}
