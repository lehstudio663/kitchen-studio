import { wallFrames } from '../core/room';
import type { CornerUnit, Layer, Project, StraightUnit, Unit } from '../core/types';
import { unitSpans } from '../core/units';
import { STD } from '../ui/logic';

/**
 * Ready layouts and wall auto-fill. Both build ordinary units and return an ordinary Project, so everything
 * afterwards goes through the same commands as a hand-built kitchen. No special cases downstream.
 */

export interface Labels { base: string; wall: string; filler: string; sink: string; tall: string; corner: string }

export const LABELS_AR: Labels = { base: 'قاعدة', wall: 'علوي', filler: 'حشو', sink: 'حوض', tall: 'دولاب طويل', corner: 'ركنة' };
export const LABELS_EN: Labels = { base: 'Base', wall: 'Wall', filler: 'Filler', sink: 'Sink', tall: 'Tall', corner: 'Corner' };

export const MODULE = 600;
const MIN_UNIT = 300;
const MIN_FILLER = 60;

const straight = (u: Omit<StraightUnit, 'shape'>): StraightUnit => ({ shape: 'straight', ...u });

/** Free [from,to] intervals on `wall` for `layer`: not occupied by a unit, and (floor) not over a door. */
export function freeIntervals(p: Project, wall: number, layer: Layer): Array<[number, number]> {
  const L = wallFrames(p.room)[wall]?.length ?? 0;
  const blocked: Array<[number, number]> = [];
  for (const u of p.units) {
    if (u.shape === 'free') continue;
    const wallLayer = u.elevation >= 1000 ? 'wall' : 'floor';
    if (wallLayer !== layer) continue;
    for (const s of unitSpans(p.room, u)) if (s.wall === wall) blocked.push([Math.max(0, s.from), Math.min(L, s.to)]);
  }
  if (layer === 'floor') for (const o of p.openings) if (o.kind === 'door' && o.wall === wall) blocked.push([o.along, o.along + o.width]);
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

/** Units that fill one free interval: 600 modules plus a filler strip (or one widened module) for the rest. */
function fillInterval(idBase: string, wall: number, layer: Layer, from: number, to: number, lab: Labels): Unit[] {
  const span = to - from;
  if (span < MIN_UNIT) return [];
  const depth = layer === 'floor' ? STD.baseDepth : STD.wallDepth;
  const height = layer === 'floor' ? STD.baseHeight : STD.wallHeight;
  const elevation = layer === 'floor' ? 0 : STD.wallElevation;
  const n = Math.floor(span / MODULE);
  const rem = span - n * MODULE;
  const out: Unit[] = [];
  let x = from;
  for (let i = 0; i < n; i++) {
    const width = i === n - 1 && rem < MIN_FILLER ? MODULE + rem : MODULE;
    out.push(straight({
      id: `${idBase}-${i}`, name: layer === 'floor' ? lab.base : lab.wall, category: layer === 'floor' ? 'base' : 'wall', wall, along: x,
      width, depth, height, elevation, doors: layer === 'floor' ? 2 : 1,
    }));
    x += width;
  }
  if (n === 0) {
    out.push(straight({ id: `${idBase}-0`, name: layer === 'floor' ? lab.base : lab.wall, category: layer === 'floor' ? 'base' : 'wall', wall, along: from, width: span, depth, height, elevation, doors: 2 }));
    return out;
  }
  if (rem >= MIN_FILLER) out.push(straight({ id: `${idBase}-f`, name: lab.filler, category: layer === 'floor' ? 'base' : 'wall', wall, along: x, width: rem, depth, height, elevation }));
  return out;
}

/** "Fill this wall": distributes standard units over the free parts of a wall and puts a filler in the rest. */
export const fillWall =
  (wall: number, layer: Layer, lab: Labels, prefix = 'auto') =>
  (p: Project): Project => {
    const added: Unit[] = [];
    freeIntervals(p, wall, layer).forEach(([from, to], k) => {
      added.push(...fillInterval(`${prefix}${wall}${layer[0]}${k}`, wall, layer, from, to, lab));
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
        const width = 900;
        const start = Math.round(from + (to - from - width) / 2);
        units.push(...fillInterval(`s${wall}_${k}a`, wall, 'floor', from, start, lab));
        units.push(straight({ id: `s${wall}_${k}`, name: lab.sink, category: 'base', wall, along: start, width, depth: STD.baseDepth, height: STD.baseHeight, elevation: 0, doors: 2 }));
        units.push(...fillInterval(`s${wall}_${k}b`, wall, 'floor', start + width, to, lab));
      } else {
        units.push(...fillInterval(`f${wall}_${k}`, wall, 'floor', from, to, lab));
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
