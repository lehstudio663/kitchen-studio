import { bbox, centroid, convexPenetration, insideOrOn } from '../core/geometry';
import { freeFootprint, layerOf, stripFor, unitFootprint, unitSpans, wallStripIntruders, wallStripSpans } from '../core/units';
import type { Layer, Opening, Project, Unit, StraightUnit, CornerUnit } from '../core/types';
import type { Vec } from '../core/geometry';
import { wallFrames } from '../core/room';
import { newId } from '../model/project';
import { finishesOf } from '../core/finish';
import { PLINTH_HEIGHT, SINK_COLOUR, SINK_FIXED_HEIGHT } from '../core/baseDetails';

/** The user's own standards (voice note, 18 Dec): base 900 incl. plinth, wall units 800 from 1440, depths 600/380. */
export { STD } from '../core/standards';
import { HOOD_ELEVATION, STD } from '../core/standards';

export type CatalogueKey =
  | 'base' | 'wall' | 'tall' | 'appliance' | 'spacer'
  | 'hood' | 'sink' | 'sinkUnit' | 'fridge' | 'washer' | 'cooker' | 'duct'
  | 'corner135' | 'wallCorner135' | 'cornerL' | 'wallCornerL' | 'island' | 'bar' | 'tower'
  | 'cornerCarousel' | 'cornerLemans' | 'cornerMagic' | 'cornerDrawers' | 'trolley' | 'drawerUnit'
  | 'basketColumn' | 'cooler' | 'applianceColumn';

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
  { key: 'hood', ar: 'شفاط', en: 'Hood' },
  { key: 'sink', ar: 'حوض', en: 'Sink' },
  { key: 'sinkUnit', ar: 'وحدة حوض', en: 'Sink base' },
  { key: 'fridge', ar: 'تلاجة', en: 'Fridge' },
  { key: 'washer', ar: 'غسالة', en: 'Washing machine' },
  { key: 'cooker', ar: 'بوتاجاز', en: 'Cooker' },
  { key: 'duct', ar: 'دكت الشفاط', en: 'Hood duct' },
  { key: 'spacer', ar: 'فاصل', en: 'Spacer' },
  { key: 'corner135', ar: 'ركنة 135 سفلي', en: '135° base corner' },
  { key: 'wallCorner135', ar: 'ركنة 135 علوي', en: '135° wall corner' },
  { key: 'cornerL', ar: 'ركنة L بضلفتين', en: 'L corner, two leaves' },
  { key: 'wallCornerL', ar: 'ركنة L علوي', en: 'L corner wall, two leaves' },
  { key: 'island', ar: 'جزيرة', en: 'Island' },
  { key: 'bar', ar: 'بار', en: 'Bar' },
  { key: 'tower', ar: 'برج عرض بزجاج', en: 'Glazed display tower' },
  { key: 'cornerCarousel', ar: 'ركنة كاروسيل', en: 'Carousel corner' },
  { key: 'cornerLemans', ar: 'ركنة لو مانس', en: 'Le Mans corner' },
  { key: 'cornerMagic', ar: 'ركنة ماجيك كورنر', en: 'Magic Corner' },
  { key: 'cornerDrawers', ar: 'ركنة أدراج', en: 'Corner drawer bank' },
  { key: 'trolley', ar: 'ترولي', en: 'Trolley (pull-out box)' },
  { key: 'drawerUnit', ar: 'وحدة أدراج', en: 'Drawer unit' },
  { key: 'basketColumn', ar: 'عمود سلات', en: 'Basket column' },
  { key: 'cooler', ar: 'مبرد مياه غاطس', en: 'Water cooler' },
  { key: 'applianceColumn', ar: 'عمود أجهزة', en: 'Appliance column' },
];

/** Intervals [from,to] on `wall` already used by units of `layer` (corner units included via unitSpans). */
export function usedSpans(p: Project, wall: number, layer: Layer, ignoreId?: string): Array<[number, number]> {
  // The same occupancy rule as the fill: footprints inside the layer's strip, so a unit that reaches round a
  // corner is taken into account and a hand-placed unit cannot land where the fill left the corner free.
  const [z0, z1] = layer === 'floor' ? [0, STD.baseHeight] : [STD.wallElevation, STD.wallElevation + STD.wallHeight];
  return wallStripSpans(p.room, wall, z0, z1, stripFor(layer), p.units, ignoreId);
}

/** The same for a unit that stands through both layers (a tall unit): free means free for both. */
function usedSpansBothLayers(p: Project, wall: number, ignoreId?: string): Array<[number, number]> {
  const a = usedSpans(p, wall, 'floor', ignoreId);
  const b = usedSpans(p, wall, 'wall', ignoreId);
  return [...a, ...b].sort((x, y) => x[0] - y[0]);
}

/** First spot on the wall free between two heights, for a unit that stands only there (an appliance at height). */
function firstFreeSpotZ(p: Project, wall: number, width: number, z0: number, z1: number, strip: number): number | null {
  const spans = wallStripSpans(p.room, wall, z0, z1, strip, p.units);
  const L = wallFrames(p.room)[wall]?.length ?? 0;
  let x = 0;
  for (const [from, to] of spans) {
    if (from - x >= width - 1e-6) return x;
    x = Math.max(x, to);
  }
  return L - x >= width - 1e-6 ? x : null;
}

/** First spot on the wall free for both layers, or null. */
function firstFreeSpotBoth(p: Project, wall: number, width: number): number | null {
  const spans = usedSpansBothLayers(p, wall);
  const L = wallFrames(p.room)[wall]?.length ?? 0;
  let x = 0;
  for (const [from, to] of spans) {
    if (from - x >= width - 1e-6) return x;
    x = Math.max(x, to);
  }
  return L - x >= width - 1e-6 ? x : null;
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

/** What already stands on a wall and layer, for a refusal that can be acted on. */
function occupancy(
  p: Project,
  wall: number,
  layer: Layer,
): {
  used: number;
  available: number;
  count: number;
  widest?: { id: string; name: string; width: number };
  largestGap: number;
  cornerTaker?: { id: string; name: string; wall: number; width: number };
} {
  const spans = usedSpans(p, wall, layer);
  const merged: Array<[number, number]> = [];
  for (const [a, b] of spans) {
    const last = merged[merged.length - 1];
    if (last && a <= last[1] + 1e-6) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  const used = merged.reduce((sum, [a, b]) => sum + (b - a), 0);
  let widest: { id: string; name: string; width: number } | undefined;
  for (const u of p.units) {
    if (u.shape !== 'straight' || layerOf(u) !== layer) continue;
    for (const sp of unitSpans(p.room, u)) {
      if (sp.wall !== wall) continue;
      const w = sp.to - sp.from;
      if (!widest || w > widest.width) widest = { id: u.id, name: u.name, width: Math.round(w) };
    }
  }
  const intruders = wallStripIntruders(
    p.room,
    wall,
    layer === 'floor' ? 0 : STD.wallElevation,
    layer === 'floor' ? STD.baseHeight : STD.wallElevation + STD.wallHeight,
    stripFor(layer),
    p.units,
  );
  let cornerTaker: { id: string; name: string; wall: number; width: number } | undefined;
  for (const i of intruders) {
    const w = Math.round(i.to - i.from);
    if (!cornerTaker || w > cornerTaker.width) {
      cornerTaker = { id: i.unit.id, name: i.unit.name, wall: i.unit.shape === 'straight' ? i.unit.wall : wall, width: w };
    }
  }
  // The largest gap left between what stands there, for the message that has to explain a refusal.
  let largestGap = 0;
  let cursor = 0;
  for (const [a, b] of merged) {
    largestGap = Math.max(largestGap, a - cursor);
    cursor = Math.max(cursor, b);
  }
  largestGap = Math.round(Math.max(largestGap, (wallFrames(p.room)[wall]?.length ?? 0) - cursor));
  return {
    used: Math.round(used),
    available: Math.round(wallFrames(p.room)[wall]?.length ?? 0),
    count: spans.length,
    widest,
    largestGap,
    cornerTaker,
  };
}

/**
 * Why a corner unit cannot be created at `vertex`, or null when it can. A corner unit stands in the corner
 * itself: it needs `leg` of both walls, and it needs the corner region of both walls free. Its two legs are
 * real spans on two walls (`unitSpans` already reports them), so anything already there is a collision, not
 * something the fill can absorb.
 */
function cornerProblemAt(
  p: Project,
  vertex: number,
  leg: number,
  layer: Layer,
): { reason: 'short' | 'taken'; blocker?: { id: string; name: string; width: number; from: number } } | null {
  const f = wallFrames(p.room);
  const n = f.length;
  const prev = (vertex + n - 1) % n;
  const L = f[vertex]?.length ?? 0;
  const Lp = f[prev]?.length ?? 0;
  if (L < leg - 1e-6 || Lp < leg - 1e-6) return { reason: 'short' };
  for (const u of p.units) {
    if (layerOf(u) !== layer) continue;
    for (const s of unitSpans(p.room, u)) {
      const inThisCorner = s.wall === vertex && s.from < leg - 1e-6;
      const inPrevCorner = s.wall === prev && s.to > Lp - leg + 1e-6;
      if (!inThisCorner && !inPrevCorner) continue;
      return { reason: 'taken', blocker: { id: u.id, name: u.name, width: Math.round(s.to - s.from), from: Math.round(s.from) } };
    }
  }
  return null;
}

/** Why a catalogue unit cannot be created on this wall, for the message the app shows. */
/**
 * Why a unit could not be created, with the facts he needs to act: what is in the way (by name, width and
 * where it starts), how much of the wall is taken and by how many units, and the unit he would free most
 * space by removing. A refusal that does not say what to do leaves him stuck.
 */
export interface Refusal {
  reason: 'wall-full' | 'corner-short' | 'corner-taken' | 'no-room-middle';
  wall: number;
  width: number;
  /** How much of the wall the layer's units already take, and how much the wall has. */
  used?: number;
  available?: number;
  count?: number;
  /** The unit standing in the corner he is aiming at. */
  blocker?: { id: string; name: string; width: number; from: number };
  /** The widest unit on that wall and layer: removing or narrowing it frees the most space. */
  widest?: { id: string; name: string; width: number };
  /** The largest free gap left on the wall, mm. */
  largestGap?: number;
  /** A unit on a neighbouring wall whose body holds this wall's corner. */
  cornerTaker?: { id: string; name: string; wall: number; width: number };
}

export type NewUnitResult = { unit: Unit; refusal?: undefined } | { unit?: undefined; refusal: Refusal };

/** The width a catalogue unit is created with, so a refusal can name the width he asked for. */
export function catalogueWidth(key: CatalogueKey): number {
  switch (key) {
    case 'spacer': return 20;
    case 'island': return 1800;
    case 'bar': return 1400;
    case 'fridge': return 700;
    case 'trolley': return 450;
    case 'drawerUnit': return 600;
    case 'basketColumn': return 300;
    case 'cooler': return 300;
    case 'applianceColumn': return 600;
    case 'cornerCarousel': return 900;
    case 'cornerLemans': return 900;
    case 'cornerMagic': return 900;
    case 'cornerDrawers': return 900;
    default: return 600;
  }
}

/**
 * The appliances he named, one at a time, with the real sizes a kitchen is bought in: a 60 cm hood and sink,
 * a 70 cm fridge, a 60 cm washer and a 60 cm full cooker with its oven. Every size stays editable per unit.
 */
const APPLIANCES: Record<'hood' | 'sink' | 'fridge' | 'washer' | 'cooker' | 'duct', { width: number; depth: number; height: number; elevation: number }> = {
  // A wall-mounted chimney hood hangs at HOOD_ELEVATION — 1510, his number, ten millimetres above the wall units.
  hood: { width: 600, depth: 500, height: 600, elevation: HOOD_ELEVATION },
  // A sink sits in a 60 cm base cabinet: 900 high with the worktop, 600 deep.
  sink: { width: 600, depth: 600, height: 900, elevation: 0 },
  // A two-door fridge: 70 cm wide, 70 cm deep, 180 cm high.
  fridge: { width: 700, depth: 700, height: 1800, elevation: 0 },
  // A front-loading washer: 60 × 60, 85 cm high to slide under the worktop.
  washer: { width: 600, depth: 600, height: 850, elevation: 0 },
  // A full cooker: oven below, hob on top, 60 × 60, 85 cm high.
  cooker: { width: 600, depth: 600, height: 850, elevation: 0 },
  // The duct box that sits above a hood, up to the ceiling: 60 wide, 30 deep, 60 high, from 2100 up.
  // The duct box sits ON the hood: the hood's own elevation plus its 600 of height. At a fixed 2100 a 1510 hood ended at
  // 2110 and the duct was placed beside it instead of above it.
  duct: { width: 600, depth: 300, height: 600, elevation: HOOD_ELEVATION + 600 },
};

/**
 * Where a free-standing unit of this size can stand: the room's centre if it is clear, otherwise the nearest
 * clear spot to it, searched on a 100 mm grid. Null when the room has no clear place for it at all.
 */
function freeSpotForFreeUnit(p: Project, size: { width: number; depth: number }): Vec | null {
  const centre = centroid(p.room);
  const box = bbox(p.room);
  const cands: Array<{ pos: Vec; d: number }> = [{ pos: centre, d: 0 }];
  for (let x = box.minX + size.width / 2; x <= box.maxX - size.width / 2; x += 100) {
    for (let y = box.minY + size.depth / 2; y <= box.maxY - size.depth / 2; y += 100) {
      const pos = { x, y };
      cands.push({ pos, d: Math.hypot(x - centre.x, y - centre.y) });
    }
  }
  cands.sort((a, b) => a.d - b.d);
  const taken = p.units.map((u) => unitFootprint(p.room, u));
  for (const c of cands) {
    const foot = freeFootprint({ pos: c.pos, rot: 0, ...size });
    if (!foot.every((pt) => insideOrOn(pt, p.room))) continue;
    if (taken.some((t) => convexPenetration(foot, t) > 0)) continue;
    return c.pos;
  }
  return null;
}

/**
 * A new unit on `wall`, or the reason it cannot be made. Nothing is created on a full wall and nothing is
 * created on a corner that is already taken: a unit that lands past the wall's end, or on top of another,
 * is a design error the checks would then have to report.
 */
export function newUnitOr(p: Project, key: CatalogueKey, wall: number, name: string): NewUnitResult {
  const id = newId('u');
  const width = catalogueWidth(key);
  const fullFor = (layer: Layer): Refusal => ({ reason: 'wall-full', wall, width, ...occupancy(p, wall, layer) });
  const full: Refusal = fullFor('floor');
  switch (key) {
    case 'sinkUnit': {
      const spot = firstFreeSpot(p, wall, width, 'floor');
      if (spot === null) return { refusal: full };
      return { unit: {
        shape: 'straight', id, name, category: 'base', applianceKind: 'sink', wall, along: spot,
        width, depth: STD.baseDepth, height: STD.baseHeight, elevation: 0, doors: 2, leaves: 2,
        sinkUnit: { bandHeight: SINK_FIXED_HEIGHT, colour: SINK_COLOUR },
        plinth: { height: PLINTH_HEIGHT, colour: finishesOf(p).base.colour },
      } };
    }
    case 'base':
    case 'appliance': {
      const width = 600;
      const spot = firstFreeSpot(p, wall, width, 'floor');
      if (spot === null) return { refusal: full };
      return { unit: {
        shape: 'straight', id, name, category: key, wall, along: spot,
        width, depth: STD.baseDepth, height: STD.baseHeight, elevation: 0, doors: key === 'base' ? 1 : undefined,
      } };
    }
    case 'drawerUnit': {
      // «وحدة أدراج» is a unit of its own, not a base cabinet with a drawer count typed on it: three drawers on the
      // study's 400 mm box, the row its catalogue confirms. Heights are an equal split until he sets them, because
      // no catalogue prints drawer-front heights — a number nobody published is a guess on a cut list.
      const width = 600;
      const spot = firstFreeSpot(p, wall, width, 'floor');
      if (spot === null) return { refusal: full };
      return { unit: {
        shape: 'straight', id, name, category: 'base', wall, along: spot,
        width, depth: STD.baseDepth, height: STD.baseHeight, elevation: 0,
        doors: 0, leaves: 0, drawers: 3, drawerBox: 'tandem400',
      } };
    }
    case 'hood':
    case 'duct':
    case 'sink':
    case 'fridge':
    case 'washer':
    case 'cooker': {
      const spec = APPLIANCES[key];
      const wallLayer = spec.elevation >= 1000;
      // An appliance is placed against the heights it actually occupies, not against a whole layer: a hood
      // raised to 1900 must not be blocked by a base run at 0..900, and a duct above the uppers must fit.
      const z0 = spec.elevation;
      const z1 = spec.elevation + spec.height;
      const strip = Math.max(spec.depth, wallLayer ? 380 : 600);
      const spot = firstFreeSpotZ(p, wall, spec.width, z0, z1, strip);
      if (spot === null) return { refusal: fullFor(wallLayer ? 'wall' : 'floor') };
      return { unit: {
        shape: 'straight', id, name, category: 'appliance', applianceKind: key, wall, along: spot,
        ...spec,
      } };
    }
    // Three units his reference kitchens have and the catalogue did not: a column of pull-out baskets, a water
    // cooler sunk into the run, and an appliance column. He asked for them as UNITS he drops from the list, not as a
    // pile of toggles, so each one arrives with its own size and its own parts.
    case 'basketColumn': {
      const width = 300;
      const spot = firstFreeSpot(p, wall, width, 'floor');
      if (spot === null) return { refusal: full };
      return { unit: {
        shape: 'straight', id, name, category: 'base', wall, along: spot,
        width, depth: STD.baseDepth, height: STD.baseHeight, elevation: 0,
        baskets: { count: 3, open: true },
        plinth: { height: PLINTH_HEIGHT, colour: finishesOf(p).base.colour },
      } };
    }
    case 'cooler': {
      // Sunk into a tall run: it stands on the worktop line and reads as an appliance, never as a cabinet.
      const spec = { width: 300, depth: 400, height: 900, elevation: 850 };
      const spot = firstFreeSpotZ(p, wall, spec.width, spec.elevation, spec.elevation + spec.height, Math.max(spec.depth, 600));
      if (spot === null) return { refusal: fullFor('floor') };
      return { unit: {
        shape: 'straight', id, name, category: 'appliance', applianceKind: 'cooler', wall, along: spot, ...spec,
      } };
    }
    case 'applianceColumn': {
      // A tall carcass for a stack of appliances; the niche switch in the panel opens the bay they sit in.
      const width = 600;
      const spot = firstFreeSpot(p, wall, width, 'floor');
      if (spot === null) return { refusal: full };
      return { unit: {
        shape: 'straight', id, name, category: 'tall', wall, along: spot,
        width, depth: STD.baseDepth, height: 2200, elevation: 0, doors: 1, leaves: 1,
      } };
    }
    case 'spacer': {
      // His spacer: 2 cm wide by default, and its height and depth are his to type for the appliance beside it.
      // It stands on the wall like any other unit, with no doors, no drawers and no worktop on it.
      const width = 20;
      const spot = firstFreeSpot(p, wall, width, 'floor');
      if (spot === null) return { refusal: full };
      return { unit: {
        shape: 'straight', id, name, category: 'base', wall, along: spot,
        width, depth: STD.baseDepth, height: STD.baseHeight, elevation: 0, panel: true,
      } };
    }
    case 'tower': {
      // The glazed display tower from his reference: full height, glazed front, shelves inside. It stands on the
      // floor and reaches the ceiling, so it is placed against the whole height it occupies.
      const width = 400;
      const height = Math.max(1200, (p.ceilingHeight ?? 2400) - 40);
      const spot = firstFreeSpotZ(p, wall, width, 0, height, STD.baseDepth);
      if (spot === null) return { refusal: full };
      return { unit: {
        shape: 'straight', id, name, category: 'tall', wall, along: spot,
        width, depth: STD.baseDepth, height, elevation: 0, doors: 1, leaves: 1, doorType: 'glass',
      } };
    }
    case 'wall': {
      const width = 600;
      const spot = firstFreeSpot(p, wall, width, 'wall');
      if (spot === null) return { refusal: fullFor('wall') };
      return { unit: {
        shape: 'straight', id, name, category: 'wall', wall, along: spot,
        width, depth: STD.wallDepth, height: STD.wallHeight, elevation: STD.wallElevation, doors: 1,
      } };
    }
    case 'tall': {
      // A tall unit stands from the floor to 2100, so it needs the floor layer AND the wall layer clear.
      const width = 600;
      const spot = firstFreeSpotBoth(p, wall, width);
      if (spot === null) return { refusal: full };
      return { unit: {
        shape: 'straight', id, name, category: 'tall', wall, along: spot,
        width, depth: STD.tallDepth, height: 2100, elevation: 0, doors: 2,
      } };
    }
    case 'island':
    case 'bar': {
      const isBar = key === 'bar';
      const size = { width: isBar ? 1400 : 1800, depth: isBar ? 600 : 900 };
      // A free-standing unit goes in the middle of the room, but only where it actually stands clear: in a
      // filled kitchen the centre is inside a base unit, and an island dropped there is a real overlap.
      const pos = freeSpotForFreeUnit(p, size);
      if (!pos) return { refusal: { reason: 'no-room-middle', wall, width: size.width } };
      return { unit: {
        shape: 'free', id, name, category: 'base', pos, rot: 0,
        ...size, height: isBar ? 1050 : STD.baseHeight, elevation: 0,
      } };
    }
    case 'cornerL':
    case 'wallCornerL': {
      const isWall = key === 'wallCornerL';
      // A corner unit needs its two legs to fit the two walls it stands on, and the corner itself free.
      const why = cornerProblemAt(p, wall, isWall ? 700 : 900, isWall ? 'wall' : 'floor');
      if (why) return { refusal: { reason: why.reason === 'short' ? 'corner-short' : 'corner-taken', wall, width: isWall ? 700 : 900, blocker: why.blocker } };
      const c: CornerUnit = {
        shape: 'corner', cornerKind: 'lFold', id, name, category: isWall ? 'wall' : 'base', vertex: wall,
        legA: isWall ? 700 : 900, legB: isWall ? 700 : 900,
        depthA: isWall ? STD.wallDepth : STD.baseDepth, depthB: isWall ? STD.wallDepth : STD.baseDepth,
        height: isWall ? STD.wallHeight : STD.baseHeight, elevation: isWall ? STD.wallElevation : 0,
      };
      return { unit: c };
    }
    case 'corner135':
    case 'wallCorner135': {
      const leg = key === 'corner135' ? 900 : 600;
      const layer2: Layer = key === 'corner135' ? 'floor' : 'wall';
      const why2 = cornerProblemAt(p, wall, leg, layer2);
      if (why2) return { refusal: { reason: why2.reason === 'short' ? 'corner-short' : 'corner-taken', wall, width: leg, blocker: why2.blocker } };
      const c: CornerUnit = key === 'corner135'
        ? { shape: 'corner', id, name, category: 'base', vertex: wall, legA: 900, legB: 900, depthA: STD.baseDepth, depthB: STD.baseDepth, height: STD.baseHeight, elevation: 0 }
        : { shape: 'corner', id, name, category: 'wall', vertex: wall, legA: 600, legB: 600, depthA: STD.wallDepth, depthB: STD.wallDepth, height: STD.wallHeight, elevation: STD.wallElevation };
      return { unit: c };
    }
    case 'cornerCarousel':
    case 'cornerLemans':
    case 'cornerMagic':
    case 'cornerDrawers': {
      // The four mechanisms with a body of their own. The carousel and the drawer bank sit in the 135° chamfer; the
      // Le Mans and the Magic Corner are blind corners in the L body, with one door on the leg that faces the room.
      const chamfer = key === 'cornerCarousel' || key === 'cornerDrawers';
      const leg = 900;
      const why3 = cornerProblemAt(p, wall, leg, 'floor');
      if (why3) return { refusal: { reason: why3.reason === 'short' ? 'corner-short' : 'corner-taken', wall, width: leg, blocker: why3.blocker } };
      const c: CornerUnit = {
        shape: 'corner',
        ...(chamfer ? {} : { cornerKind: 'lFold' as const }),
        mech: key === 'cornerCarousel' ? 'carousel' : key === 'cornerLemans' ? 'lemans' : key === 'cornerMagic' ? 'magic' : 'drawers',
        doorSide: 'A',
        hinge: 'corner',
        id, name, category: 'base', vertex: wall,
        legA: leg, legB: leg,
        depthA: STD.baseDepth, depthB: STD.baseDepth,
        height: STD.baseHeight, elevation: 0,
        ...(key === 'cornerDrawers' ? { drawers: 3 } : {}),
      };
      return { unit: c };
    }
    case 'trolley': {
      // «الترولي»: a box that opens like a drawer and carries an appliance. His ruling, 29 Dec: «الترولي يبقى حر المكان
      // ومش قاعدة ثابتة» — it stands anywhere in the room, not on a wall, and it is dragged where he wants it. It is
      // not a base unit: it is a free body with its own position and rotation, so it never becomes part of a run.
      const size = { width: 450, depth: 600 };
      const spot = freeSpotForFreeUnit(p, size);
      if (spot === null) return { refusal: full };
      return { unit: {
        shape: 'free', id, name, category: 'base', pos: spot, rot: 0, ...size,
        height: STD.baseHeight, elevation: 0,
        pullout: { appliance: 'generic' }, drawers: 1, leaves: 0, doors: 0,
      } };
    }
  }
}

/** A new unit on `wall`, or null when it cannot be made. `newUnitOr` carries the reason for the message. */
export function newUnit(p: Project, key: CatalogueKey, wall: number, name: string): Unit | null {
  return newUnitOr(p, key, wall, name).unit ?? null;
}

export function newOpening(p: Project, kind: 'door' | 'window', wall: number): Opening {
  const L = wallFrames(p.room)[wall]?.length ?? 0;
  const width = kind === 'door' ? STD.doorWidth : 1200;
  const along = Math.max(0, Math.round((L - width) / 2));
  return kind === 'door'
    ? { id: newId('o'), kind, wall, along, width, sill: 0, head: STD.doorHeight, hinge: 'start', swing: 'in' }
    : { id: newId('o'), kind, wall, along, width, sill: STD.windowSill, head: STD.windowSill + STD.windowHeight };
}
