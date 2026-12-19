import { centroid } from '../core/geometry';
import { unitSpans, layerOf } from '../core/units';
import type { Layer, Opening, Project, Unit, StraightUnit, CornerUnit } from '../core/types';
import { wallFrames } from '../core/room';
import { newId } from '../model/project';

/** The user's own standards (voice note, 18 Dec): base 900 incl. plinth, wall units 800 from 1440, depths 600/380. */
export const STD = {
  baseHeight: 900,
  baseDepth: 600,
  wallDepth: 380,
  wallHeight: 800,
  wallElevation: 1440,
  tallDepth: 600,
  fridgeTopElevation: 1800,
  fridgeTopHeight: 440,
  windowSill: 1500,
  windowHeight: 1000,
  doorWidth: 900,
  doorHeight: 2100,
};

export type CatalogueKey = 'base' | 'wall' | 'tall' | 'appliance' | 'spacer' | 'corner135' | 'wallCorner135' | 'cornerL' | 'wallCornerL' | 'island' | 'bar';

export interface CatalogueItem {
  key: CatalogueKey;
  ar: string;
  en: string;
}

export const CATALOGUE: CatalogueItem[] = [
  { key: 'base', ar: 'قاعدة', en: 'Base' },
  { key: 'wall', ar: 'علوي', en: 'Wall unit' },
  { key: 'tall', ar: 'دولاب طويل', en: 'Tall' },
  { key: 'appliance', ar: 'جهاز', en: 'Appliance' },
  { key: 'spacer', ar: 'فاصل', en: 'Spacer' },
  { key: 'corner135', ar: 'ركنة ١٣٥ سفلي', en: '135° base corner' },
  { key: 'wallCorner135', ar: 'ركنة ١٣٥ علوي', en: '135° wall corner' },
  { key: 'cornerL', ar: 'ركنة L بضلفتين', en: 'L corner, two leaves' },
  { key: 'wallCornerL', ar: 'ركنة L علوي', en: 'L corner wall, two leaves' },
  { key: 'island', ar: 'جزيرة', en: 'Island' },
  { key: 'bar', ar: 'بار', en: 'Bar' },
];

/** Intervals [from,to] on `wall` already used by units of `layer` (corner units included via unitSpans). */
export function usedSpans(p: Project, wall: number, layer: Layer, ignoreId?: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const u of p.units) {
    if (u.id === ignoreId || layerOf(u) !== layer) continue;
    for (const s of unitSpans(p.room, u)) if (s.wall === wall) out.push([s.from, s.to]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** First free position along `wall` for a unit of `width` in `layer`; falls back to just after the last unit. */
/**
 * The first place on this wall with room for a unit this wide, or null when the wall has none.
 * Null is the honest answer on a full wall: the caller must refuse, not place the unit past the end.
 */
export function firstFreeSpot(p: Project, wall: number, width: number, layer: Layer): number | null {
  const spans = usedSpans(p, wall, layer);
  const L = wallFrames(p.room)[wall]?.length ?? 0;
  let x = 0;
  for (const [from, to] of spans) {
    if (from - x >= width - 1e-6) return x;
    x = Math.max(x, to);
  }
  return L - x >= width - 1e-6 ? x : null;
}

/** Snap `along` for a straight unit: wall ends, neighbouring units' edges, opening edges. Integer mm otherwise. */
export function snapAlong(p: Project, u: StraightUnit, along: number, threshold: number): number {
  const L = wallFrames(p.room)[u.wall]?.length ?? 0;
  const cands: number[] = [0, L - u.width];
  for (const [from, to] of usedSpans(p, u.wall, layerOf(u), u.id)) cands.push(to, from - u.width);
  for (const o of p.openings) if (o.wall === u.wall) cands.push(o.along - u.width, o.along + o.width);
  let best = Math.round(along);
  let bd = threshold;
  for (const c of cands) {
    const d = Math.abs(c - along);
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}

/** True when both legs of a corner unit fit the walls meeting at this vertex. */
function cornerFits(p: Project, vertex: number, leg: number): boolean {
  const f = wallFrames(p.room);
  const prev = (vertex + f.length - 1) % f.length;
  return (f[vertex]?.length ?? 0) >= leg - 1e-6 && (f[prev]?.length ?? 0) >= leg - 1e-6;
}

/** The width a catalogue unit is created with, so a refusal can name the width he asked for. */
export function catalogueWidth(key: CatalogueKey): number {
  switch (key) {
    case 'spacer': return 20;
    case 'island': return 1800;
    case 'bar': return 1400;
    default: return 600;
  }
}

/**
 * A new unit on `wall`, or null when the wall has no room for it. Nothing is created on a full wall:
 * a unit that lands past the wall's end is a design error the checks would then have to report.
 */
export function newUnit(p: Project, key: CatalogueKey, wall: number, name: string): Unit | null {
  const id = newId('u');
  switch (key) {
    case 'base':
    case 'appliance': {
      const width = 600;
      const spot = firstFreeSpot(p, wall, width, 'floor');
      if (spot === null) return null;
      return {
        shape: 'straight', id, name, category: key, wall, along: spot,
        width, depth: STD.baseDepth, height: STD.baseHeight, elevation: 0, doors: key === 'base' ? 1 : undefined,
      };
    }
    case 'spacer': {
      // His spacer: 2 cm wide by default, and its height and depth are his to type for the appliance beside it.
      // It stands on the wall like any other unit, with no doors, no drawers and no worktop on it.
      const width = 20;
      const spot = firstFreeSpot(p, wall, width, 'floor');
      if (spot === null) return null;
      return {
        shape: 'straight', id, name, category: 'base', wall, along: spot,
        width, depth: STD.baseDepth, height: STD.baseHeight, elevation: 0, panel: true,
      };
    }
    case 'wall': {
      const width = 600;
      const spot = firstFreeSpot(p, wall, width, 'wall');
      if (spot === null) return null;
      return {
        shape: 'straight', id, name, category: 'wall', wall, along: spot,
        width, depth: STD.wallDepth, height: STD.wallHeight, elevation: STD.wallElevation, doors: 1,
      };
    }
    case 'tall': {
      const width = 600;
      const spot = firstFreeSpot(p, wall, width, 'floor');
      if (spot === null) return null;
      return {
        shape: 'straight', id, name, category: 'tall', wall, along: spot,
        width, depth: STD.tallDepth, height: 2100, elevation: 0, doors: 2,
      };
    }
    case 'island':
    case 'bar': {
      const isBar = key === 'bar';
      return {
        shape: 'free', id, name, category: 'base', pos: centroid(p.room), rot: 0,
        width: isBar ? 1400 : 1800, depth: isBar ? 600 : 900, height: isBar ? 1050 : STD.baseHeight, elevation: 0,
      };
    }
    case 'cornerL':
    case 'wallCornerL': {
      const isWall = key === 'wallCornerL';
      // A corner unit needs its two legs to fit the two walls it stands on; otherwise it is born outside the room.
      if (!cornerFits(p, wall, isWall ? 700 : 900)) return null;
      const c: CornerUnit = {
        shape: 'corner', cornerKind: 'lFold', id, name, category: isWall ? 'wall' : 'base', vertex: wall,
        legA: isWall ? 700 : 900, legB: isWall ? 700 : 900,
        depthA: isWall ? STD.wallDepth : STD.baseDepth, depthB: isWall ? STD.wallDepth : STD.baseDepth,
        height: isWall ? STD.wallHeight : STD.baseHeight, elevation: isWall ? STD.wallElevation : 0,
      };
      return c;
    }
    case 'corner135':
    case 'wallCorner135': {
      if (!cornerFits(p, wall, key === 'corner135' ? 900 : 600)) return null;
      const c: CornerUnit = key === 'corner135'
        ? { shape: 'corner', id, name, category: 'base', vertex: wall, legA: 900, legB: 900, depthA: STD.baseDepth, depthB: STD.baseDepth, height: STD.baseHeight, elevation: 0 }
        : { shape: 'corner', id, name, category: 'wall', vertex: wall, legA: 600, legB: 600, depthA: STD.wallDepth, depthB: STD.wallDepth, height: STD.wallHeight, elevation: STD.wallElevation };
      return c;
    }
  }
}

export function newOpening(p: Project, kind: 'door' | 'window', wall: number): Opening {
  const L = wallFrames(p.room)[wall]?.length ?? 0;
  const width = kind === 'door' ? STD.doorWidth : 1200;
  const along = Math.max(0, Math.round((L - width) / 2));
  return kind === 'door'
    ? { id: newId('o'), kind, wall, along, width, sill: 0, head: STD.doorHeight, hinge: 'start', swing: 'in' }
    : { id: newId('o'), kind, wall, along, width, sill: STD.windowSill, head: STD.windowSill + STD.windowHeight };
}
