import { frameToWorld, wallFrames } from './room';
import { offsetPolygon, type Vec } from './geometry';
import type { Front, Project, StraightUnit, Unit } from './types';
import { unitFootprint } from './units';
import { applianceKindOf } from './applianceNames';

export const PLINTH_HEIGHT = 80;
export const SINK_FIXED_HEIGHT = 200;
export const SINK_COLOUR = '#B7C4CC';
/**
 * The one sink, measured off his reference: a single rectangular bowl, tap centred behind it. Every sink unit
 * in every design is this bowl, which is what «أي وحدة حوض تتعمل بنفس الشكل ده» asks for.
 */
export const SINK_STANDARD = { bowlWidth: 520, bowlDepth: 400, back: 110, front: 90, rim: 18, tapBehind: 50 } as const;
export const PANEL_GAP = 2;
export const hexColour = (c: string | undefined, fallback: string): string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : fallback;
export const hasSinkBase = (u: Unit): u is StraightUnit & { sinkUnit: NonNullable<Unit['sinkUnit']> } => u.shape === 'straight' && u.category === 'base' && !u.panel && !!u.sinkUnit;
/**
 * A sink is either the dedicated «وحدة حوض» or an older appliance he named «حوض». Both get the same bowl,
 * the same tap and the same opening in the worktop, because a hole in his counter is the app's fault and not
 * a property of which catalogue row the unit came from.
 */
export const isSinkUnit = (u: Unit): boolean => hasSinkBase(u) || (!u.panel && u.shape !== 'corner' && applianceKindOf(u) === 'sink');
export const canPlinth = (u: Unit): boolean => !u.panel && u.category === 'base'
  // A corner base unit's body starts at the top of its plinth (80), not at the floor: that is the gap the plinth fills.
  && (u.elevation === 0 || (u.shape === 'corner' && u.elevation <= PLINTH_HEIGHT)) && u.height >= 80;
export function plinthHeight(u: Unit): number {
  if (!canPlinth(u)) return 0;
  /**
   * A corner base unit stood on the floor with NO plinth under it: the runs on both sides had one and the corner
   * floated, with the room's floor showing under its bottom board. A corner is created from its own path, which
   * never wrote a plinth record, and `undefined` on a straight unit means the owner removed the plinth on purpose -
   * so the fallback is only for the corner, which has no such switch. Same height as the runs it stands between.
   */
  const height = u.plinth && Number.isFinite(u.plinth.height)
    ? u.plinth.height
    : (u.shape === 'corner' ? (u.elevation > 0 ? u.elevation : PLINTH_HEIGHT) : 0);
  if (height <= 0) return 0;
  return Math.max(0, Math.min(height, u.height - (hasSinkBase(u) ? 90 : 50)));
}
export function plinthColour(u: Unit): string { return hexColour(u.plinth?.colour, '#433C34'); }
export function sinkBandHeight(u: Unit): number {
  if (!hasSinkBase(u)) return 0;
  const raw = Number.isFinite(u.sinkUnit.bandHeight) ? u.sinkUnit.bandHeight : SINK_FIXED_HEIGHT;
  return Math.max(0, Math.min(raw, u.height - plinthHeight(u) - 55));
}
/**
 * The fixed strip at the top of a sink unit, mm; 0 means no strip. Read from the unit's own field first, then
 * from the older records so nothing he already drew is lost: a dedicated sink base keeps its `bandHeight`, and
 * his own «حوض» stored the strip as a 200 mm drawer front at the top of the unit. The default for a new sink
 * unit is his standard 200 mm.
 */
export function sinkTopHeight(u: Unit): number {
  if (!isSinkUnit(u)) return 0;
  const s = u.sinkTop;
  if (s && s.present === false) return 0;
  const stored = s && Number.isFinite(s.height) ? s.height : undefined;
  const legacyBand = !s && hasSinkBase(u) ? sinkBandHeight(u) : undefined;
  const legacyDrawer = !s && (u.drawers ?? 0) > 0 && u.drawerHeights?.length ? u.drawerHeights[0] : undefined;
  const raw = stored ?? legacyBand ?? legacyDrawer ?? SINK_FIXED_HEIGHT;
  const room = u.height - plinthHeight(u) - PANEL_GAP * 2 - 100;
  return Math.max(0, Math.min(raw, Math.max(0, room)));
}

/**
 * The front of a sink unit: the fixed strip across the top, then his two doors under it. One function for every
 * sink unit, whether it is the dedicated «وحدة حوض» or an older appliance named «حوض», so the elevation, the
 * 3D view, the scene file and the GLB cannot disagree about where the strip sits.
 */
export function sinkFronts(u: Unit, left: number, span: number): Front[] {
  const fixed = sinkTopHeight(u);
  const bottom = plinthHeight(u) + PANEL_GAP;
  const top = u.height - PANEL_GAP;
  const doorH = top - fixed - (fixed > 0 ? PANEL_GAP : 0) - bottom;
  if (span <= PANEL_GAP || doorH <= 0) return [];
  const out: Front[] = [];
  if (fixed > 0) out.push({ kind: 'panel', x: left, y: top - fixed, width: span, height: fixed, face: 'panel', handle: 'none' });
  const n = Math.max(1, Math.round(u.leaves ?? u.doors ?? 2) || 2);
  const each = (span - PANEL_GAP * (n - 1)) / n;
  let x = left;
  for (let i = 0; i < n; i++) {
    out.push({ kind: 'leaf', x, y: bottom, width: each, height: doorH, face: u.leafTypes?.[i] ?? u.doorType ?? 'panel', hinge: i % 2 === 0 ? 'left' : 'right', handle: 'none' });
    x += each + PANEL_GAP;
  }
  return out;
}

export interface BasePart {
  id: string; unitId: string; points: Vec[]; holes?: Vec[][]; z0: number; z1: number;
  colour?: string; metal?: number; cue: string;
}

/** Slightly recessed plinth geometry, independent of footprint/dimension and collision calculations. */
export function plinthPart(p: Project, u: Unit): BasePart | null {
  const h = plinthHeight(u);
  if (h <= 0) return null;
  const fp = unitFootprint(p.room, u);
  const min = Math.min(...fp.map((q,i) => { const r = fp[(i+1)%fp.length]!; return Math.hypot(q.x-r.x,q.y-r.y); }));
  const inset = Math.min(26, min * .18);
  // A corner base unit's body starts at its elevation (80), not at the floor, so its plinth fills the gap BELOW the
  // body: from the floor up to the elevation. A straight unit's body starts at the floor and its plinth sits on it.
  const z0 = u.shape === 'corner' ? u.elevation - h : u.elevation;
  return { id: `plinth-${u.id}`, unitId: u.id, points: inset > 0 && u.shape !== 'corner' ? offsetPolygon(fp, inset) : fp, z0, z1: z0 + h, colour: plinthColour(u), cue: 'plinth' };
}

/** Sink and tap footprints are visual geometry, not a manufacturer's stone cutting template. */
export function sinkModel(p: Project, u: Unit) {
  if (!isSinkUnit(u) || u.shape !== 'straight' || u.width < 160 || u.depth < 160 || u.elevation >= 1000) return null;
  const wall = wallFrames(p.room)[u.wall];
  if (!wall) return null;
  const at = (x: number,y: number) => frameToWorld(wall,u.along+x,y);
  const w = u.width, d = u.depth;
  // The standard bowl, from his own reference: one rectangular bowl about 520 x 400, set back 110 from the
  // wall with 90 of worktop in front of it, and the tap centred behind it. Fixed sizes, not a fraction of the
  // unit, so the same sink comes out of a 600 unit and a 900 unit and every design reads the same.
  const bw = Math.min(SINK_STANDARD.bowlWidth, Math.max(180, w - 120));
  const bd = Math.min(SINK_STANDARD.bowlDepth, Math.max(180, d - SINK_STANDARD.back - SINK_STANDARD.front));
  const x0 = (w - bw) / 2, x1 = x0 + bw;
  const y0 = Math.min(SINK_STANDARD.back, d - bd - 40), y1 = y0 + bd;
  const rim = SINK_STANDARD.rim;
  const box = (a: number,b: number,c: number,e: number) => [at(a,b),at(c,b),at(c,e),at(a,e)];
  const circle = (x: number,y:number,r:number) => Array.from({length:14},(_,i)=>at(x+Math.cos(i*Math.PI/7)*r,y+Math.sin(i*Math.PI/7)*r));
  const shell = box(x0-rim,y0-rim,x1+rim,y1+rim);
  const hole = box(x0,y0,x1,y1);
  const inset = rim*.48;
  const cavity = box(x0+inset,y0+inset,x1-inset,y1-inset);
  const tapR = Math.min(15, rim);
  const tapY = Math.max(35, y0 - SINK_STANDARD.tapBehind);
  const tapFoot = circle(w/2,tapY,tapR);
  return { shell,hole,cavity,tapFoot,at,w,d,x0,x1,y0,y1,rim,tapR,tapY,bw,bd, box,circle, colour:hexColour(hasSinkBase(u) ? u.sinkUnit.colour : undefined, SINK_COLOUR) };
}

export function sinkParts(p: Project, u: Unit, topThickness: number, fronts: Front[]): BasePart[] {
  const s = sinkModel(p,u);
  if (!s) return [];
  const dedicated = hasSinkBase(u);
  const deck = u.elevation+u.height, top = deck+topThickness;
  const base = Math.max(u.elevation+plinthHeight(u)+24, deck - Math.min(150,Math.max(35,sinkBandHeight(u)*.76)));
  const out: BasePart[] = [];
  const add = (cue: string, points: Vec[], z0: number, z1: number, colour?: string, metal?: number, holes?: Vec[][]) => {
    if (z1 > z0) out.push({id:`${u.id}-${cue}`,unitId:u.id,points,z0,z1,colour,metal,holes,cue});
  };
  const body = unitFootprint(p.room,u);
  // A dedicated sink base is hollow for the basin; an older sink unit keeps its own carcass, so only the
  // basin, the rim, the water and the tap are added to it.
  if (dedicated) {
    add('sink-body-bottom', body,u.elevation+plinthHeight(u),base);
    add('sink-body-ring', body,base,deck,undefined,undefined,[s.hole]);
  }
  // The inside of the bowl is darker than the rim it is rolled from: a basin drawn in the rim's own light grey
  // reads as a white hole in the counter, which is what he saw. Steel is a dark metal that reflects the room, not
  // a pale plate, so the bowl keeps a deeper grey and the rim keeps the bright one.
  const basin = '#8B959B';
  add('sink-basin-bottom',s.hole,base,base+4,basin,.88);
  add('sink-basin-side',s.hole,base+4,top+3,basin,.88,[s.cavity]);
  add('sink-rim',s.shell,top,top+6,s.colour,.75,[s.cavity]);
  add('sink-water',s.cavity,base+9,base+11,'#6EB4CF',.12);
  add('sink-tap-post',s.tapFoot,top,top+126,'#BFC9CF',.43);
  add('sink-tap-spout',s.box(s.w/2-s.tapR*.7,s.tapY,s.w/2+s.tapR*.7,s.tapY+150),top+108,top+126,'#C4CDD4',.43);
  add('sink-tap-tip',s.circle(s.w/2,s.tapY+147,s.tapR*.66),top+88,top+126,'#C4CDD4',.43);
  // Plates sit a few millimetres proud of the body so they cannot share the carcass face.
  if (dedicated) fronts.forEach((f,i) => add(`sink-front-${i}`,s.box(f.x,s.d-1,f.x+f.width,s.d+3),u.elevation+f.y,u.elevation+f.y+f.height));
  return out;
}
