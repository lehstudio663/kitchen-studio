import { frameToWorld, wallFrames } from './room';
import { FRONT_GAP, splitWidths } from './frontMath';
import { offsetPolygon, type Vec } from './geometry';
import type { Front, Project, StraightUnit, Unit } from './types';
import { unitFootprint } from './units';
import { applianceKindOf } from './applianceNames';

export const PLINTH_HEIGHT = 80;
/**
 * The fixed strip above the doors, mm: a 35 mm dark profile over a 30 mm white face. It was 200, which is a band of
 * blank door above the sink that his own unit does not have.
 */
export const SINK_FIXED_HEIGHT = 65;

/**
 * The towel bar under the worktop, from his own unit: a horizontal bar across the width of the cabinet, LESS 10 mm at
 * each end, 85 mm under the worktop and 45 mm above the doors, standing proud of the face. It is not a groove and it is
 * not the full width of the unit — the two numbers that make it look right are the 20 mm and the 85.
 */
export const SINK_TOWEL = { sideInset: 10, belowTop: 85, thickness: 30, proud: 25 } as const;
export const SINK_COLOUR = '#B7C4CC';
/**
 * The one sink, measured off his reference: a single rectangular bowl, tap centred behind it. Every sink unit
 * in every design is this bowl, which is what «أي وحدة حوض تتعمل بنفس الشكل ده» asks for.
 */
export const SINK_STANDARD = { bowlWidth: 520, bowlDepth: 400, back: 110, front: 90, rim: 10, tapBehind: 50 } as const;
/**
 * The gap on a sink unit's own front: above the doors, between the fixed strip and the doors, and between the doors.
 * One number for every gap in the kitchen - the owner said 2.5 for the leaf gap and did not name a second gap for the
 * sink, and a fitter who sees 2 in one place and 2.5 in another will ask a question with no answer. Was 2.
 */
// The same reveal as `FRONT_GAP`, one value under two names so a change to the owner's gap cannot leave the sink unit
// on the old number. `frontMath` owns the number.
export const PANEL_GAP = FRONT_GAP;
export const hexColour = (c: string | undefined, fallback: string): string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : fallback;
export const hasSinkBase = (u: Unit): u is StraightUnit & { sinkUnit: NonNullable<Unit['sinkUnit']> } => u.shape === 'straight' && u.category === 'base' && !u.panel && !!u.sinkUnit;
/**
 * A sink is either the dedicated «وحدة حوض» or an older appliance he named «حوض». Both get the same bowl,
 * the same tap and the same opening in the worktop, because a hole in his counter is the app's fault and not
 * a property of which catalogue row the unit came from.
 */
export const isSinkUnit = (u: Unit): boolean => hasSinkBase(u) || (!u.panel && u.shape !== 'corner' && applianceKindOf(u) === 'sink');
// A sink base is categorised as an appliance, so it was left out of the plinth run and split it in two: 800 mm of
// floor showed under the sink unit while the runs either side stood on a plinth. A unit that stands at an elevation
// and draws its own fronts has a gap under it to fill, whatever it is called.
export const canPlinth = (u: Unit): boolean => !u.panel && (u.category === 'base' || (u.category === 'appliance' && isSinkUnit(u)))
  // A base cabinet's body may start at the floor or on top of its plinth: both are the same cabinet, and the plinth
  // fills whatever gap is under the body. His own kitchen has base units starting at 80 with no plinth record at all,
  // which is why the whole kitchen had no plinth in the 3D.
  && u.elevation <= PLINTH_HEIGHT && u.height >= 80;
export function plinthHeight(u: Unit): number {
  if (!canPlinth(u)) return 0;
  /**
   * A corner base unit stood on the floor with NO plinth under it: the runs on both sides had one and the corner
   * floated, with the room's floor showing under its bottom board. A corner is created from its own path, which
   * never wrote a plinth record, and `undefined` on a straight unit means the owner removed the plinth on purpose -
   * so the fallback is only for the corner, which has no such switch. Same height as the runs it stands between.
   */
  // The absence of a record means 80, not 0. The owner's own standard is «٩٠ تحت الرخام = ٨ سوكلو + ٨٢ جسم», so a base
  // unit that says nothing stands on a plinth like every other one; removing it is an explicit switch (`noPlinth`), and
  // an explicit `plinth.height: 0` still means no plinth. Before this, every unit created by a template stood on the
  // floor and its leaf was cut 80 mm too tall - measured on the workshop's own file: 0 of 19 units carried a plinth and
  // every base leaf printed 896 instead of 816.
  if ((u as { noPlinth?: boolean }).noPlinth === true) return 0;
  // A sink unit is the exception: it carries a FIXED FRONT of its own under the bowl (200 mm of front that never opens),
  // not a plinth. Giving it the 80 default as well would stack a plinth under a fixed front and leave 100 mm of cabinet
  // under the doors. So the default applies to every base unit except this one; an explicit plinth record still wins.
  // A pull-out box is the second exception, and for the same reason: it is a drawer that comes out of the room, so it
  // stands on its own base and has nothing to sit on. `frontsOf` scales the front by (height - plinth) / height, so a
  // plinth under a trolley shrank the very front that IS the box: the test that says «the whole front is the box» went
  // from 445 to 405.
  // A pull-out box is the only exception: it is a drawer that comes out of the room, so it stands on its own base.
  // A sink unit is NOT exempt: the owner's own words are «تحت: الطول ٩٠ = ٨٢ علبه + ٨ سوكلو» - the carcass is 820 full
  // above the 80 plinth, for the sink as for every base. The fixed front he has under the bowl sits INSIDE that 820; it
  // does not divide it into 200 + 620, and the height of that strip comes from SINK_FIXED_HEIGHT (65, from his own unit)
  // or from a stored record, never from an assumed 200.
  const noPlinthForPullout = u.pullout !== undefined && u.plinth === undefined;
  /**
   * What a unit's own height includes, in the one rule the app now follows:
   *
   * 1. A unit that stands above the floor (`elevation > 0`) carries its BODY in `height` and stands at its own level:
   *    the 80 mm under it is the elevation, not a slice of the height. Reading the elevation as a plinth as well
   *    subtracted it twice, and his own stored kitchen - 820 body at 80 - printed a 735 door on a cabinet whose door
   *    is 815. An explicit plinth record does not override this: `grey-matt` carries 820 / 80 / plinth 80 and it is
   *    the same cabinet as the one with no record at all.
   * 2. A unit that stands on the floor takes the plinth OUT of its height: 900 with an 80 plinth leaves a 820 body.
   *    A record says how thick that plinth is; no record means the standard 80, and removing it is `noPlinth`.
   * 3. Anything else - an upper, an appliance, a filler - has no plinth.
   *
   * The rule is about the height only. Where the plinth is DRAWN is a separate question, answered by the strip from
   * the floor to the body's bottom, so an elevated unit still shows its foot.
   */
  const height = u.plinth === undefined && noPlinthForPullout
    ? 0
    : u.elevation > 0
      ? 0
      : u.plinth && Number.isFinite(u.plinth.height)
        ? u.plinth.height
        : PLINTH_HEIGHT;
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
  // A drawer front on a sink is NOT the fixed strip. His own «حوض» stored a 200 mm drawer height and the sheet printed a
  // 200 mm fixed panel over a 65 mm strip: the stored drawer was the only number anyone had, so it won by default. The
  // constant is the truth (SINK_FIXED_HEIGHT, from his own unit) and a stored drawer bank is a different part of the
  // cabinet - workshop review, 31 Dec, defect 3.
  const raw = stored ?? legacyBand ?? SINK_FIXED_HEIGHT;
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
  // The doors start at the bottom of the BODY. When the unit stands at an elevation the plinth is a separate part
  // under the body, so the body's own bottom is the floor of the front; only a unit whose body reaches the floor has
  // the plinth cut out of it, and only there do the doors start above the plinth.
  const bottom = (u.elevation > 0 ? 0 : plinthHeight(u)) + PANEL_GAP;
  const top = u.height - PANEL_GAP;
  const doorH = top - fixed - (fixed > 0 ? PANEL_GAP : 0) - bottom;
  if (span <= PANEL_GAP || doorH <= 0) return [];
  const out: Front[] = [];
  if (fixed > 0) out.push({ kind: 'panel', x: left, y: top - fixed, width: span, height: fixed, face: 'panel', handle: 'none' });
  const n = Math.max(1, Math.round(u.leaves ?? u.doors ?? 2) || 2);
  // ONE width function. This line used to repeat the arithmetic by hand; it agreed with `fronts2` by luck, and the day
  // the rule changed the sink would not have followed. Workshop review, 31 Dec.
  const each = splitWidths(span, n, PANEL_GAP);
  let x = left;
  for (let i = 0; i < n; i++) {
    out.push({ kind: 'leaf', x, y: bottom, width: each, height: doorH, face: u.leafTypes?.[i] ?? u.doorType ?? 'panel', hinge: i % 2 === 0 ? 'left' : 'right', handle: 'none' });
    x += each + PANEL_GAP;
  }
  return out;
}

export interface BasePart {
  id: string; unitId: string; points: Vec[]; holes?: Vec[][]; z0: number; z1: number;
  colour?: string; metal?: number; rough?: number; cue: string;
  /**
   * How thick the part is, mm, when the part IS a thickness: a glass pane, a board. It is the number the part was
   * built with, carried out so the sheet and a test can read the geometry instead of a constant beside it.
   */
  thicknessMm?: number;
}

/**
 * The plinth, as a joiner fits it: ONE strip under a whole run, not a box under each cabinet.
 *
 * He said it plainly: «السوكلو بيبقى محطوط في قاعدة المطبخ كله… مش تحت كل علبة سوكلو منفصل عن العلبة التانية».
 * A plinth per unit leaves a seam at every joint, and the seams are what he sees. So the strip is built per WALL: the
 * floor-standing base units on that wall, merged into one span, recessed from the door face, and broken only where
 * something floor-standing is not a cabinet - a fridge, a washer, a cooker or a dishwasher gets no plinth and the
 * strip stops at it and starts again after it.
 *
 * The setback is the trade's own number: a kickboard sits 50 mm behind the door face (UK kitchen practice, and the
 * North American toe kick is 75-100 mm deep), so toes have somewhere to go. The old 26 mm read as a skirting board
 * fixed to the door.
 */
export const PLINTH_SETBACK = 50;
/** Two units are one run when the gap between them is a joint, not a space. */
const PLINTH_JOINT_MM = 30;

/** Floor-standing appliances stand on their own feet: no plinth, and the strip breaks at them. */
export function takesPlinth(u: Unit): boolean {
  if (!canPlinth(u)) return false;
  const kind = applianceKindOf(u);
  if (kind && kind !== 'sink') return false;
  // The category is not the rule; the model is. A tall unit carries `plinth: {height, colour}` and was refused a
  // plinth for being tall, so it stood on the floor with a bright gap under it while the base run beside it sat on one.
  // A sink base is categorised as an appliance, and an appliance was refused a plinth on the assumption it stands on
  // its own feet. A sink base does not: it stands at an elevation like the run beside it, and refusing it split the
  // plinth run in two, so 800 mm of floor showed under the sink unit between two plinths that were both drawn.
  if (u.category !== 'base' && kind !== 'sink' && !(u.plinth && (u.plinth.height ?? 0) > 0)) return false;
  if (u.elevation > PLINTH_HEIGHT) return false;
  return true;
}

/** The plinth spans of one wall, in the wall's own along-axis, merged where the units meet. */
export function plinthSpans(p: Project, wall: number): Array<{ from: number; to: number; depth: number; unitIds: string[] }> {
  const units = p.units
    .filter((u): u is Extract<Unit, { shape: 'straight' }> => u.shape === 'straight' && u.wall === wall && takesPlinth(u))
    .sort((a, b) => a.along - b.along);
  const spans: Array<{ from: number; to: number; depth: number; unitIds: string[] }> = [];
  for (const u of units) {
    const last = spans[spans.length - 1];
    if (last && u.along - last.to <= PLINTH_JOINT_MM) {
      last.to = Math.max(last.to, u.along + u.width);
      last.depth = Math.max(last.depth, u.depth);
      last.unitIds.push(u.id);
    } else {
      spans.push({ from: u.along, to: u.along + u.width, depth: u.depth, unitIds: [u.id] });
    }
  }
  // A corner's own foot is inset by the setback, so a run that starts at the corner unit's leg stops 50 mm short of it
  // and the strip reads as a broken line at the corner. The run is pulled in to meet the foot: same height, same
  // projection, one continuous line round the corner - the way a joiner fits it and the way his delivered kitchens look.
  const frames = wallFrames(p.room);
  const n = frames.length;
  for (const c of p.units) {
    if (c.shape !== 'corner') continue;
    const legOnThis = c.vertex === wall ? c.legA : (c.vertex + 1) % n === wall ? c.legB : null;
    if (legOnThis === null) continue;
    const atStart = c.vertex === wall;
    const edge = atStart ? legOnThis - PLINTH_SETBACK : (frames[wall]?.length ?? 0) - legOnThis + PLINTH_SETBACK;
    for (const sp of spans) {
      if (atStart && Math.abs(sp.from - legOnThis) <= 200) sp.from = Math.min(sp.from, edge);
      if (!atStart && Math.abs(sp.to - ((frames[wall]?.length ?? 0) - legOnThis)) <= 200) sp.to = Math.max(sp.to, edge);
    }
  }
  return spans;
}

/** Slightly recessed plinth geometry, independent of footprint/dimension and collision calculations. */
export function plinthPart(p: Project, u: Unit): BasePart | null {
  // A foot belongs to a floor-standing cabinet only: `plinthHeight` is 0 for an upper, but an upper still stands at
  // 1500, so `elevation + plinthHeight` would have drawn a 1500 mm plinth under every wall unit in the kitchen.
  if (!canPlinth(u)) return null;
  const h = plinthHeight(u);
  // Where the foot is DRAWN is not the same question as how much of the unit's height it takes. A unit standing at its
  // own elevation carries its body in `height` and the 80 mm under it in `elevation`, so `plinthHeight` is 0 there and
  // the strip still has to be drawn: the foot runs from the floor to the bottom of the body, which is `elevation` plus
  // whatever slice of the height the plinth takes. One line for both conventions.
  const top = u.elevation + h;
  if (top <= 0) return null;
  if (u.shape === 'straight') {
    // One part per run, drawn with the first unit of the run; every other unit in it answers null.
    const span = plinthSpans(p, u.wall).find((s) => s.unitIds.includes(u.id));
    if (!span || span.unitIds[0] !== u.id) return null;
    const frame = wallFrames(p.room)[u.wall];
    if (!frame) return null;
    const inset = Math.min(PLINTH_SETBACK, Math.max(0, span.depth - 60));
    const depth = Math.max(20, span.depth - inset);
    const at = (x: number, y: number): Vec => frameToWorld(frame, x, y);
    return {
      id: `plinth-run-${u.wall}-${Math.round(span.from)}`, unitId: u.id,
      points: [at(span.from, 0), at(span.to, 0), at(span.to, depth), at(span.from, depth)],
      z0: 0, z1: top, colour: plinthColour(u), cue: 'plinth',
    };
  }
  // A corner carries its own foot: its body starts at the top of the plinth, and the two wall runs meet its legs.
  // The foot is INSET by the same setback as the runs. Drawn at the full footprint it stood 50 mm proud of the strips
  // on both sides, and that step at the corner is exactly what he saw as the plinth «بايظ عند الركنة».
  const fp = unitFootprint(p.room, u);
  // Inset the faces that look into the room, and leave the back on the wall. Insetting the whole pentagon pulled the
  // back of the foot 50 mm off the wall as well, which left a void at the corner vertex: the strip met the foot, and
  // the foot met nothing. A joiner sets the plinth back from the door face, not from the wall.
  const insetRaw = offsetPolygon(fp, PLINTH_SETBACK);
  const inset = insetRaw.map((q, i) => (onAWall(p, fp[i]!) ? fp[i]! : q));
  return { id: `plinth-${u.id}`, unitId: u.id, points: inset.length >= 3 ? inset : fp, z0: 0, z1: top, colour: plinthColour(u), cue: 'plinth' };
}

/** True when a point lies on one of the room's walls: a foot's back edge stays there, its front edge moves. */
function onAWall(p: Project, q: Vec): boolean {
  const frames = wallFrames(p.room);
  for (const f of frames) {
    const dx = q.x - f.a.x, dy = q.y - f.a.y;
    const along = dx * f.u.x + dy * f.u.y;
    const across = dx * f.n.x + dy * f.n.y;
    if (Math.abs(across) <= 1.5 && along >= -1.5 && along <= f.length + 1.5) return true;
  }
  return false;
}

/** The towel bar of a sink unit, in plan and height, or null when the unit is not a sink. */
export function sinkTowelBar(p: Project, u: Unit): { points: Vec[]; z0: number; z1: number; widthMm: number } | null {
  if (!isSinkUnit(u) || u.shape !== 'straight' || u.elevation >= 1000) return null;
  const frame = wallFrames(p.room)[u.wall];
  if (!frame) return null;
  const from = u.along + SINK_TOWEL.sideInset;
  const to = u.along + u.width - SINK_TOWEL.sideInset;
  if (to - from < 50) return null;
  const at = (x: number, y: number): Vec => frameToWorld(frame, x, y);
  const d = u.depth;
  const top = u.elevation + u.height;
  const z1 = top - SINK_TOWEL.belowTop;
  return {
    points: [at(from, d), at(to, d), at(to, d + SINK_TOWEL.proud), at(from, d + SINK_TOWEL.proud)],
    z0: z1 - SINK_TOWEL.thickness, z1, widthMm: u.width - SINK_TOWEL.sideInset * 2,
  };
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

/**
 * The height of the bowl's floor, mm above the floor.
 *
 * Exported because the carcass needs it too: a sink unit's body is solid up to here and open above it, or the cabinet's
 * top face closes the bowl and the sink reads as a flat board set in the counter — which is exactly what he saw.
 */
export function sinkBowlFloor(u: Unit): number {
  const deck = u.elevation + u.height;
  return Math.max(u.elevation + plinthHeight(u) + 24, deck - Math.min(150, Math.max(35, sinkBandHeight(u) * 0.76)));
}

/**
 * The tap as one round tube: a post, a bend in the vertical plane, and a short drop over the bowl.
 *
 * The view draws this instead of the sliced prisms in `sinkParts`, because a bend made of prisms can only be stepped.
 * The path is in room millimetres, and the exports keep the prisms.
 */
export function sinkTapTube(p: Project, u: Unit, topThickness: number): { id: string; path: Array<{ x: number; y: number; z: number }>; radiusMm: number; colour: string; metal: number; cue: string } | null {
  const s = sinkModel(p, u);
  if (!s) return null;
  const top = u.elevation + u.height + topThickness;
  const tapX = s.w / 2;
  const R = 19;
  const postTop = top + 250;
  const bendR = 90;
  // The spout ends INSIDE the bowl. It used to stop one radius in front of the post, which is behind the bowl's own
  // edge: the water would have landed on the stone, not in the sink.
  const spoutY = s.y0 + s.bd * 0.35;
  const spoutZ = postTop + bendR;
  const path: Array<{ x: number; y: number; z: number }> = [];
  const at = (x: number, y: number, z: number): void => {
    const w = s.at(x, y);
    path.push({ x: w.x, y: w.y, z });
  };
  at(tapX, s.tapY, top);
  at(tapX, s.tapY, postTop);
  const segs = 14;
  for (let k = 1; k <= segs; k += 1) {
    const a = (k / segs) * (Math.PI / 2);
    at(tapX, s.tapY - bendR + Math.cos(a) * bendR, postTop + Math.sin(a) * bendR);
  }
  // The forward run, over the bowl, then the drop into it.
  at(tapX, spoutY, spoutZ);
  at(tapX, spoutY, top + 130);
  return { id: `${u.id}-tap-tube`, path, radiusMm: R, colour: '#C4CDD4', metal: 0.45, cue: 'sink-tap-tube' };
}

export function sinkParts(p: Project, u: Unit, topThickness: number, fronts: Front[]): BasePart[] {
  const s = sinkModel(p,u);
  if (!s) return [];
  const dedicated = hasSinkBase(u);
  const deck = u.elevation+u.height, top = deck+topThickness;
  const base = sinkBowlFloor(u);
  const out: BasePart[] = [];
  const add = (cue: string, points: Vec[], z0: number, z1: number, colour?: string, metal?: number, holes?: Vec[][], rough?: number) => {
    if (z1 > z0) out.push({id:`${u.id}-${cue}`,unitId:u.id,points,z0,z1,colour,metal,rough,holes,cue});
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
  // Mid grey with real metalness: a light flat grey reads as plastic, and a dark mirror reads as a black hole. The
  // gradient comes from the metalness, not from a fill light.
  const basin = '#8A9298';
  add('sink-basin-bottom',s.hole,base,base+4,basin,.72);
  // The bowl's sides as four strips between the opening and the cavity, for the same reason the rim is four strips:
  // a solid block with a hole relies on the renderer cutting the hole, and when it does not the bowl is a filled
  // white plate — the "flat white board" he saw. Four strips cannot fill the bowl whatever the renderer does.
  const bIn = s.rim * 0.48;
  // The water, inset from the bowl's sides and down at its floor: a sink is a steel bowl first, water second.
  const wetInset = bIn + 62;
  add('sink-water', s.box(s.x0 + wetInset, s.y0 + wetInset, s.x1 - wetInset, s.y1 - wetInset), base + 2, base + 3, '#A9B2B6', .08);
  add('sink-basin-side-back', s.box(s.x0, s.y0, s.x1, s.y0 + bIn), base + 4, top + 3, basin, .72);
  add('sink-basin-side-front', s.box(s.x0, s.y1 - bIn, s.x1, s.y1), base + 4, top + 3, basin, .72);
  add('sink-basin-side-left', s.box(s.x0, s.y0, s.x0 + bIn, s.y1), base + 4, top + 3, basin, .72);
  add('sink-basin-side-right', s.box(s.x1 - bIn, s.y0, s.x1, s.y1), base + 4, top + 3, basin, .72);
  // The rim as FOUR STRIPS, not one plate with a hole in it. A plate relies on the renderer cutting the hole; when
  // it does not, the sink reads as a white board set in a dark frame — which is exactly what he saw. Four strips
  // cannot close the opening whatever the renderer does with holes.
  // A thin steel rim, not a thick black frame: a wide dark ring round the opening read as a black border and the sink
  // stopped looking like stainless at all.
  const rx0 = s.x0 - s.rim, rx1 = s.x1 + s.rim, ry0 = s.y0 - s.rim, ry1 = s.y1 + s.rim;
  const rimColour = '#A8B0B5';
  // A polished rim threw one hard white line along the front edge: steel with a brushed finish, not a mirror.
  const RIM_ROUGH = 0.46;
  add('sink-rim-back', s.box(rx0, ry0, rx1, s.y0), top, top + 4, rimColour, .62, undefined, RIM_ROUGH);
  add('sink-rim-front', s.box(rx0, s.y1, rx1, ry1), top, top + 4, rimColour, .62, undefined, RIM_ROUGH);
  add('sink-rim-left', s.box(rx0, s.y0, s.x0, s.y1), top, top + 4, rimColour, .62, undefined, RIM_ROUGH);
  add('sink-rim-right', s.box(s.x1, s.y0, rx1, s.y1), top, top + 4, rimColour, .62, undefined, RIM_ROUGH);
  // The water sits IN the bowl, not across it. It was a pale slab filling the whole cavity 9 mm up, so from above the
  // sink was a flat pale board inside a dark frame and the steel never showed. It is now a small dark surface at the
  // bottom of the bowl, and the basin's sides are the dark steel they are rolled from.
  // A gooseneck tap: a post, a bend forward in the vertical plane, a run over the bowl and a drop into it.
  //
  // The bend is a chain of thin prisms: one disc every 4 mm along the curve, 6 mm tall, one radius. Ten thick slices
  // read as a comb; sixty thin ones read as a pipe, and they need no new primitive — they go through the same transform
  // the rest of the scene does.
  const tapX = s.w / 2;
  const R = 11;
  const postTop = top + 250;
  const bendR = 90;
  const spoutY = s.y0 + s.bd * 0.35;
  const spoutZ = postTop + bendR;
  // Each disc is as tall as the tube is wide, so the chain is continuous on the horizontal run as well as the riser:
  // a 6 mm disc leaves a slot wherever the curve moves sideways.
  const slice = R * 2;
  const step = 4;
  add('sink-tap-post', s.circle(tapX, s.tapY, R), top, postTop + 2, '#C4CDD4', .43);
  // The bend: quarter circle, sampled every 4 mm of arc.
  const arcLen = (Math.PI / 2) * bendR;
  const arcSteps = Math.max(12, Math.round(arcLen / step));
  for (let k = 0; k <= arcSteps; k += 1) {
    const a = (k / arcSteps) * (Math.PI / 2);
    const z = postTop + Math.sin(a) * bendR;
    add(`sink-tap-arc-${k}`, s.circle(tapX, s.tapY - bendR + Math.cos(a) * bendR, R), z - slice / 2, z + slice / 2, '#C4CDD4', .43);
  }
  // The run forward, over the bowl, sampled the same way, then the drop into it.
  const runFrom = s.tapY - bendR;
  const runSteps = Math.max(4, Math.round(Math.abs(spoutY - runFrom) / step));
  for (let k = 0; k <= runSteps; k += 1) {
    const y = runFrom + ((spoutY - runFrom) * k) / runSteps;
    add(`sink-tap-run-${k}`, s.circle(tapX, y, R), spoutZ - slice / 2, spoutZ + slice / 2, '#C4CDD4', .43);
  }
  add('sink-tap-drop', s.circle(tapX, spoutY, R), top + 130, spoutZ + 1, '#C4CDD4', .43);
  add('sink-tap-tip', s.circle(tapX, spoutY, R * 0.85), top + 118, top + 134, '#C4CDD4', .43);
  // The soap dispenser, beside the tap: the bottle's neck and pump, which every one of these units has.
  add('sink-soap', s.circle(tapX + 170, s.tapY, 24), top, top + 105, '#C4CDD4', .5);
  // Plates sit a few millimetres proud of the body so they cannot share the carcass face.
  // The strip and the doors are leaves, so they carry the leaf's colour: left bare they came out in the carcass's pale
  // tone and a light band ran across the front of the unit under the stone.
  const leafColour = u.colour;
  if (dedicated) fronts.forEach((f,i) => add(`sink-front-${i}`,s.box(f.x,s.d-1,f.x+f.width,s.d+3),u.elevation+f.y,u.elevation+f.y+f.height, leafColour));
  return out;
}
