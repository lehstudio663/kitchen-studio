import { unitNumbers } from '../core/numbering';
import { canPlinth, hasSinkBase, isSinkUnit, plinthColour, plinthHeight, sinkModel, sinkTowelBar, SINK_TOWEL } from '../core/baseDetails';
import { applianceKindOf } from '../core/applianceNames';
import { hoodDuctTop } from '../core/applianceParts';
import { bidi, fmtMm } from '../core/format';
import { wallLabel } from '../core/wallLabel';
import { ALU_SECTION, cutRows, leafSash, DEFAULT_FRAME_JOINT } from '../core/aluminium';
import { hardwareRows, hingeHeights, type HardwareFront } from '../core/hardware';
import { cornerGrip, cornerLeaves, cornerMechInfo, cornerMechOf } from '../core/corner';
import { endRadiusOf, frontsAreDrawn, frontsOf } from '../core/fronts2';
import { wallFrames } from '../core/room';
import { columnsOf } from '../model/project';
import type { CornerUnit, Layer, Project, StraightUnit } from '../core/types';
import { layerOf, unitSpans } from '../core/units';
import { carriesWorktop, worktopOf, WORKTOP_UPSTAND } from '../core/worktop';
import { openingEnds } from '../core/openings';
import { pointEnds, pointsOf, pointKindOf } from '../core/points';
import { boxesOverlap, labelBox, type Box } from './labelPlace';
import { finishesOf, doorColourFor } from '../core/finish';
import { settingsOf } from '../model/project';
import { pageStatus, statusColour } from '../core/readiness';

/**
 * One wall seen straight on: x is the wall length, y is height above the floor.
 * Every rectangle comes from the unit's own numbers and its fronts come from the unit's own front list, so the elevation
 * and the plan can never disagree. Aluminium is the material: leaves are drawn as frames with a glass or
 * panel infill, and nothing here implies a board carcass.
 */
export interface ElevOptions {
  fontScale?: number;
  showDimensions?: boolean;
  /** Frame width drawn inside each door leaf, mm. Implied, not a modelled part. */
  frame?: number;
  /** Override the printed scale. Left out, the sheet picks the largest standard scale that fits A3. */
  scale?: number;
  /** The date printed in the title block. Left out, today; a test passes a fixed date. */
  date?: Date;
  /**
   * Where the colour key goes. `drawing` keeps it under the set-out row, which is what the screen shows; `none` leaves
   * it out, because the sheet prints it in the page's own footer band — the drawing area is fitted and measured, and a
   * key row inside it was pushed above the page's top edge on the walls with the most set-out marks.
   */
  keyBand?: 'drawing' | 'none';
  /** Filled with the key items this wall actually needs, so the footer prints exactly what the drawing would have. */
  keyOut?: Array<[string, string]>;
}

/**
 * The scales a workshop sheet is printed at, largest first.
 *
 * A sheet that does not state its scale is a picture, not a drawing: printed at any size, every measurement on
 * it is wrong and nothing on the page says so. The sheet declares its own width in millimetres at this scale,
 * so a 100% print measures what it claims.
 */
export const SHEET_SCALES = [10, 15, 20, 25, 30, 40, 50, 75, 100] as const;
/**
 * A3 landscape, less a printer's margin: the largest a sheet may be and still print on one page.
 *
 * 10 mm at the sides and 5 mm at the top and bottom. The band was 10 mm all round, and at 1:50 that 5 mm is the
 * difference between a 3600 mm wall printing at the sheet's scale and stepping down to 1:75: wall 1 is 283 mm tall at
 * 1:50 and the old box stopped at 277.
 */
export const SHEET_BOX_MM = { w: 400, h: 287 };

/** The DRAWING's scale (not the printed page scale - see `pickScale`). His decision: 1:50, so 1000 mm on the floor is 20 mm on the paper. */
export const SHEET_SCALE = 50;

/**
 * The scale the DRAWING is laid out at: 1:50, always, unless the drawing is too big for A3 at that scale.
 *
 * This is not the number the page prints. It decides how big the drawing is inside its own box - the offsets a label
 * stands off a section, the width of a dimension chain - and it returns 50, 75 or 100 and nothing else.
 *
 * The number on the paper is chosen later, by the frame (`fitPage` in `src/export/sheet.ts`), from the ink the page
 * actually carries and from a different ladder (`STANDARD_SCALES` in `src/render2d/paperScale.ts`, which holds 30, 35
 * and 40). Since 31 Dec the wall page tightens its box to its own ink (`wallPageSvg` -> `tightenBox`), so the same
 * walls now print at 1:30-1:40 - larger than 1:50, and stated on the page with a bar under it. A reader who took this
 * constant for the printed scale would be reading the wrong number, which is what happened in review on 31 Dec.
 *
 * The sheet used to pick the largest standard scale that fit the page, so the same kitchen printed at 1:40 on one
 * sheet and 1:50 on the next and a workshop measuring with a rule had to read the number off every page. 1:50 is the
 * drawing's own scale now; the empty band round the drawing is the price of that and it is paid on purpose. A drawing
 * that genuinely does not fit A3 at 1:50 steps down to the next standard scale rather than being cropped.
 */
export function pickScale(wMm: number, hMm: number): number {
  const fits = (s: number): boolean => wMm / s <= SHEET_BOX_MM.w && hMm / s <= SHEET_BOX_MM.h;
  if (fits(SHEET_SCALE)) return SHEET_SCALE;
  return SHEET_SCALES.find((s) => s > SHEET_SCALE && fits(s)) ?? 100;
}

/** A gap narrower than this beside a window is a reveal, not free wall. */
const REVEAL_MIN = 150;

/**
 * The bands whose narrow pieces were summed into one number on the chain, filled by the last elevation drawn. A report
 * needs to say how many, and a test needs to see it without reading the drawing's text back.
 */
export let lastChainMerges: Array<{ wall: number; band: string; pieces: number; total: number; gap: number }> = [];

/** One piece of the dimension chain under the floor layer, or over the wall layer. */
export interface ChainSegment {
  x0: number;
  x1: number;
  layer: Layer;
  /** A unit or separator, a corner leg that lands on this wall, or a run of bare wall that fills the chain. */
  kind: 'unit' | 'corner' | 'gap';
  /**
   * Which band of height the piece belongs to: 0 for the floor layer, otherwise the piece's own elevation.
   *
   * One row per band, because the wall layer in his kitchen stands in two tiers (units at 1500 and uppers at
   * 2300 over the same stretch). Printed in one row, every span appeared twice and the numbers could not be
   * added up: six readers summed the same chain to 3640, 3620 and 3700. Each band is its own chain and each
   * one tiles the wall exactly.
   */
  tier: number;
}

/**
 * The elevation's dimension chain, in wall coordinates. Corner units carry no `wall` or `along`, so a chain
 * built from straight units alone left their legs out and stopped short of the wall length: a workshop reads
 * that chain first and finds the numbers do not add up to the length printed under it. Every leg that lands
 * on this wall is in the chain now, and whatever no unit covers is filled as a gap, so each layer's numbers
 * add up to the wall exactly.
 */
export function elevationChain(p: Project, wall: number): ChainSegment[] {
  const frames = wallFrames(p.room);
  const f = frames[wall];
  if (!f) return [];
  const L = f.length;
  const n = frames.length;
  const raw: ChainSegment[] = [];
  const tierOf = (layer: Layer, elevation: number): number => (layer === 'floor' ? 0 : Math.round(elevation));
  for (const u of p.units) {
    if (u.shape !== 'straight' || u.wall !== wall || u.width < 1) continue;
    raw.push({ x0: u.along, x1: u.along + u.width, layer: layerOf(u), kind: 'unit', tier: tierOf(layerOf(u), u.elevation) });
  }
  for (const c of p.units) {
    if (c.shape !== 'corner') continue;
    const prev = (c.vertex - 1 + n) % n;
    const tier = tierOf(layerOf(c), c.elevation);
    if (c.vertex === wall) raw.push({ x0: 0, x1: c.legA, layer: layerOf(c), kind: 'corner', tier });
    if (prev === wall) raw.push({ x0: L - c.legB, x1: L, layer: layerOf(c), kind: 'corner', tier });
  }
  const out: ChainSegment[] = [];
  const bands = [...new Set(raw.map((s) => `${s.layer}:${s.tier}`))];
  for (const key of bands) {
    const own = raw.filter((s) => `${s.layer}:${s.tier}` === key).sort((a, b) => a.x0 - b.x0);
    if (!own.length) continue;
    const layer = own[0]!.layer;
    const tier = own[0]!.tier;
    // A band that overlaps itself is two things stacked over one stretch and cannot be one chain: it keeps its
    // pieces and gains no gap pieces, so nothing is invented.
    const overlaps = own.some((s, i) => i > 0 && s.x0 < own[i - 1]!.x1 - 0.5);
    if (overlaps) { out.push(...own); continue; }
    let at = 0;
    for (const s of own) {
      const x0 = Math.max(0, Math.min(s.x0, L));
      if (x0 > at + 0.5) out.push({ x0: at, x1: x0, layer, kind: 'gap', tier });
      out.push({ ...s, x0, x1: Math.min(s.x1, L) });
      at = Math.max(at, Math.min(s.x1, L));
    }
    if (L > at + 0.5) out.push({ x0: at, x1: L, layer, kind: 'gap', tier });
  }
  return out;
}

interface WallSpan { x0: number; x1: number; y0: number; y1: number; kind: 'unit' | 'corner' | 'opening' }

/** Every rectangle standing on this wall: cabinets, corner legs and the openings cut into it. */
function spansOnWall(p: Project, wall: number, L: number): WallSpan[] {
  const frames = wallFrames(p.room);
  const n = frames.length;
  const out: WallSpan[] = [];
  for (const u of p.units) {
    if (u.shape === 'straight' && u.wall === wall && u.width >= 1) {
      out.push({ x0: u.along, x1: u.along + u.width, y0: u.elevation, y1: u.elevation + u.height, kind: 'unit' });
    } else if (u.shape === 'corner') {
      const prev = (u.vertex - 1 + n) % n;
      if (u.vertex === wall) out.push({ x0: 0, x1: u.legA, y0: u.elevation, y1: u.elevation + u.height, kind: 'corner' });
      if (prev === wall) out.push({ x0: L - u.legB, x1: L, y0: u.elevation, y1: u.elevation + u.height, kind: 'corner' });
    }
  }
  for (const o of p.openings) {
    if (o.wall === wall) out.push({ x0: o.along, x1: o.along + o.width, y0: o.sill, y1: o.head, kind: 'opening' });
  }
  return out;
}

const ltr = (s: string): string => `\u2066${s}\u2069`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');

export function elevationSvg(p: Project, wall: number, opt: ElevOptions = {}): string {
  // The project's joint decides a rail's length: the same setting the cut list cuts to.
  const joint = p.settings?.frameJoint ?? DEFAULT_FRAME_JOINT;
  // The bar the leaf is drawn with is the bar the list is cut from: one number, ALU_SECTION.bar. The drawing used
  // to run at 45 while the list cut at 50, so the same leaf was two sizes on one sheet.
  const { fontScale = 2.2, showDimensions = true, frame = ALU_SECTION.bar } = opt;
  const frames = wallFrames(p.room);
  const f = frames[wall];
  const fin = finishesOf(p);
  if (!f) throw new Error(`No wall ${wall}`);
  const L = f.length;
  const H = p.ceilingHeight;
  const wallOpens = p.openings.filter((o) => o.wall === wall);
  // The levels column stands in this pad on the sheet's left, and a crowded level steps out one more place.
  const pad = showDimensions ? (wallOpens.length ? 2200 + (wallOpens.length - 1) * 260 : 2000) : 200;
  const vb = { x: -pad, y: -pad, w: L + pad * 2, h: H + pad * 2 };
  // How much more the sheet has to grow on the left so the longest level caption is not cut at the edge. A caption
  // that runs off the sheet is a level that does not exist on the printed page, which is the whole point of it.
  let extraLeft = 0;
  const out: string[] = [];
  /** Lines the page's own foot band prints: the ones a drawing has no room for and a workshop still needs. */
  const pageNotes: string[] = [];
  // A hinge side the designer has not chosen is a gap in the model, and the sheet says how big it is instead of closing
  // the door on the export: «٤٨ ضلفة جهة فتحها غير محددة» is a number the owner can act on, a refusal is not.
  {
    let undecided = 0;
    for (const u of p.units) {
      if (u.flap) continue;
      for (const fr of frontsOf(u)) if (fr.kind === 'leaf' && fr.hingeAssumed) undecided += 1;
    }
    if (undecided > 0) pageNotes.push(`${undecided} ضلفة جهة فتحها غير محددة`);
  }
  /**
   * Parts of the sheet that must NOT be mirrored.
   *
   * The elevation body is mirrored, because along=0 is on his right as he stands in the room. A section and a table
   * have no such side: inside the mirror the profile's face landed on the wrong side and every dimension with it.
   */
  const secOut: string[] = [];
  // SVG y grows down: floor is at H, ceiling at 0.
  const y = (mm: number) => H - mm;
  const rect = (x: number, yb: number, w: number, h: number, cls: string, extra = '') =>
    `<rect x="${x.toFixed(1)}" y="${y(yb + h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" class="${cls}" ${extra}/>`;
  // Glass has to be tellable from the appliance's flat steel at a glance: one diagonal inside the panel is the
  // workshop's own mark for glazing, and the key carries the same mark on its swatch.
  const glint = (x: number, yb: number, w: number, h: number): string =>
    `<line x1="${x.toFixed(1)}" y1="${y(yb).toFixed(1)}" x2="${(x + w).toFixed(1)}" y2="${y(yb + h).toFixed(1)}" stroke="#1565C0" stroke-width="6" opacity="0.6" data-kind="glass-glint"/>`;
  // The integrated handle, on the elevation: a black strip the full width of the leaf, on the top edge of a base
  // front and the bottom edge of a wall front — the same place the 3D puts it, from the same rule.
  const profileRect = (x: number, yb: number, w: number, h: number, elevation: number): string => {
    const ph = Math.min(40, Math.max(12, h / 12));
    const y0 = elevation >= 1000 ? yb : yb + h - ph;
    return rect(x, y0, w, ph, '', `data-kind="alu-profile" data-h="${Math.round(ph)}" fill="#141414"`);
  };
  // Measurements always use a face where 1 cannot be read as I, and Western digits throughout.
  const text = (x: number, yb: number, s: string, size = 70, cls = 'dim') =>
    `<text x="${x.toFixed(1)}" y="${y(yb).toFixed(1)}" font-size="${size * fontScale}" class="${cls}" text-anchor="middle" direction="ltr" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${esc(s)}</text>`;
  // Words on the drawing, as opposed to measurements: the drawing's own Arabic face and right-to-left, never
  // the monospace face the numbers use, which would print «فراغ» as four unjoined letters.
  const note = (x: number, yb: number, s: string, size = 60, fill = '#24303a') =>
    `<text x="${x.toFixed(1)}" y="${y(yb).toFixed(1)}" font-size="${size * fontScale}" fill="${fill}" text-anchor="middle" direction="rtl">${esc(s)}</text>`;

  out.push(
    // The sheet says how big it is and how big the wall inside it is, so the screen can fit the WALL into the panel
    // instead of the sheet. On a phone the sheet is mostly dimension margin, and 1:1 put the drawing at half width.
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" width="${vb.w / 4}" height="${vb.h / 4}" data-wall-w="${L.toFixed(1)}" data-wall-h="${H.toFixed(1)}" data-sheet-w="${vb.w.toFixed(1)}" data-sheet-h="${vb.h.toFixed(1)}" data-sheet-x="${vb.x.toFixed(1)}" data-sheet-y="${vb.y.toFixed(1)}"${pageNotes.length ? ` data-page-note="${esc(pageNotes.join(' · '))}"` : ''} font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif">`,
  );
  out.push(`<defs><style>.wall{fill:#FBF9F5;stroke:#222;stroke-width:14}.unit{fill:${fin.base.colour};stroke:#1f2933;stroke-width:9}.wallu{fill:${fin.wall.colour};stroke:#1f2933;stroke-width:9}.nameb{fill:#fff}.leaf{fill:none;stroke:#222;stroke-width:7}.bar{fill:#E7EAEC;stroke:#1f2933;stroke-width:5}.grip{fill:#6b7280;stroke:#1f2933;stroke-width:3}.glass{fill:#CFE8F5;fill-opacity:.55;stroke:#1565C0;stroke-width:5}.drawer{fill:#fff;stroke:#222;stroke-width:6}.app{fill:#DCE3E6;stroke:#35444c;stroke-width:9}.open{fill:#fff;stroke:#1565C0;stroke-width:6}.dim{fill:#1565C0;font-size:70px}.name{fill:#222}.corner{fill:${fin.base.colour};stroke:#1f2933;stroke-width:9}.corneru{fill:${fin.wall.colour};stroke:#1f2933;stroke-width:9}.sep{fill:${fin.base.colour};stroke:#1f2933;stroke-width:6}.work{fill:${fin.worktop.colour};stroke:#1f2933;stroke-width:8}.chip{fill:#ffffff;stroke:#B4552A;stroke-width:3}.curve{fill:#00000014;stroke:#B4552A;stroke-width:6;stroke-dasharray:24 16}.void{fill:url(#hatchVoid);stroke:#7A7164;stroke-width:6;stroke-dasharray:40 24}.clear{fill:url(#hatchClear);stroke:#B4552A;stroke-width:6}.gap{fill:#6b7280}</style><pattern id="hatchUpper" width="90" height="90" patternUnits="userSpaceOnUse"><rect width="90" height="90" fill="${fin.wall.colour}"/><line x1="0" y1="90" x2="90" y2="0" stroke="#c9c2b4" stroke-width="7"/></pattern><pattern id="hatchVoid" width="70" height="70" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="70" stroke="#9a8f7d" stroke-width="10"/></pattern><pattern id="hatchClear" width="70" height="70" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="70" stroke="#B4552A" stroke-width="10"/></pattern></defs>`,
  );
  out.push(`<rect x="0" y="0" width="${L.toFixed(1)}" height="${H.toFixed(1)}" class="wall" data-kind="wall"/>`);

  const openingOut: string[] = [];
  const schedule: string[] = [];
  /** The bars this wall's fronts need, in the order the fronts are drawn. */
  const cut: ReturnType<typeof cutRows> = [];
  /** The fronts this wall carries, for the hardware count. */
  const hw: HardwareFront[] = [];
  const faces: Box[] = [];
  const recordFace = (x0: number, y0: number, width: number, height: number): void => { faces.push({x0, y0, x1:x0+width, y1:y0+height}); };
  const overlapsFace = (box: Box): boolean => faces.some(f => boxesOverlap(box, f));

  // Units on this wall, base and tall first, then wall units.
  // An appliance is a steel box with a name on it, not a cabinet with doors: the fill, the missing leaves and the
  // key swatch all come from this one test, so they cannot drift apart.
  const drawsAsAppliance = (u: StraightUnit): boolean => {
    const kind = applianceKindOf(u);
    return kind !== null && kind !== 'sink' && !u.fronts;
  };
  const onWall = p.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.wall === wall)
    .sort((a, b) => Number(layerOf(a) === 'wall') - Number(layerOf(b) === 'wall'));
  // D13: every unit on the wall carries a number, and its row in the table starts with the same number. The table
  // was a list of names, so a row could not be found on the drawing. The count runs along the wall, base run first,
  // then the uppers, and it skips the 20 mm separators: those are spacers, not items to build.
  // One numbering for the whole kitchen, shared with the plan and the schedule: a number on this wall identifies the same
  // cabinet on every page. It used to restart at 1 on each wall.
  const numberOf = unitNumbers(p);
  // Curves are geometry on the drawing; their measurements go in the schedule.
  const curveOut: string[] = [];
  for (const u of onWall) {
    recordFace(u.along,u.elevation,u.width,u.height);
    const position = `${fmtMm(u.along)} مم من أول الحيطة`;
    if (u.panel) {
      // A 20 mm separator would vanish at drawing scale, so it is drawn at a minimum readable width,
      // centred on its true position, and always labelled with its real thickness.
      const drawn = Math.max(u.width, 70);
      const cx = u.along + u.width / 2;
      out.push(rect(cx - drawn / 2, u.elevation, drawn, u.height, 'sep', `data-kind="panel" data-id="${esc(u.id)}"`));
      schedule.push(`${u.name} · ${position} · سمك ${fmtMm(u.width)} مم`);
      continue;
    }
    // An appliance is not a cabinet. Drawn in the cabinet's own wood colour it read as a tall cupboard, and the
    // workshop would build doors for a fridge. It takes a steel tone and its own name on the face.
    // Explicit fronts on the unit win: an appliance set into a cabinet still shows the doors the user gave it.
    const isAppliance = drawsAsAppliance(u);
    // A unit with its own colour keeps it; otherwise it takes its layer's finish, which is what «زي الطبقة» means.
    const faceFill = u.colour ?? doorColourFor(fin, layerOf(u));
    // The towel bar of a sink unit, drawn where it is built: across the cabinet less 10 mm at each end, 85 mm under
    // the worktop. A bar that is not on the elevation is a bar nobody fits.
    const towel = u.shape === 'straight' ? sinkTowelBar(p, u) : null;
    if (towel) {
      // The elevation is drawn in the wall's own along-axis, so the bar is placed from the unit, not from world x.
      const x0 = u.along + SINK_TOWEL.sideInset, x1 = u.along + u.width - SINK_TOWEL.sideInset;
      out.push(`<line x1="${Math.min(x0, x1).toFixed(1)}" y1="${y(towel.z1).toFixed(1)}" x2="${Math.max(x0, x1).toFixed(1)}" y2="${y(towel.z1).toFixed(1)}" stroke="#3A3D42" stroke-width="26" data-kind="towel-bar" data-w="${Math.round(towel.widthMm)}"/>`);
    }
    out.push(rect(u.along, u.elevation, u.width, u.height, isAppliance ? 'app' : layerOf(u) === 'wall' ? 'wallu' : 'unit', `data-kind="unit" data-id="${esc(u.id)}"`));
    // The hood's duct, drawn where it is built: the hood's own width, from the canopy up through the box above it to
    // the ceiling. It was in the 3D and on no drawing, and a workshop that cannot see the chimney does not leave the
    // hole for it. «الشفاط السحاب» pulls down instead and has none.
    if (applianceKindOf(u) === 'hood' && u.hoodKind !== 'ceiling') {
      const ductTop = hoodDuctTop(p, u);
      const ductFoot = u.elevation + 60;
      if (ductTop > ductFoot) {
        out.push(rect(u.along, ductFoot, u.width, ductTop - ductFoot, 'app', `data-kind="hood-duct" data-id="${esc(u.id)}" data-w="${Math.round(u.width)}" data-top="${Math.round(ductTop)}"`));
      }
    }
    // The tag sits in the unit's top corner on the page (the drawing is mirrored, so that corner is x = along +
    // width), in a filled circle: a reference mark, not a dimension, and the table row carries the same number.
    const no = numberOf.get(u.id);
    if (no !== undefined) {
      const r = Math.min(88, Math.max(46, u.width / 2 - 14));
      // The number is an annotation and the hinge is a fact about the cabinet, so the annotation moves: it goes
      // to a corner of the unit whose jamb carries no hinge mark. Top corners first (that is where a reference
      // tag is read), then the bottom row for a unit hinged on both sides.
      const hinges = new Set((isAppliance ? [] : frontsOf(u)).map((f) => f.hinge).filter(Boolean));
      const leftFree = !hinges.has('left');
      const rightFree = !hinges.has('right');
      // A hinge mark runs the top 220 mm of its jamb, and a flap's runs across the middle of the top edge, so
      // the top row is only free where neither reaches. The bottom row is always clear.
      const corners: Array<[boolean, boolean]> = [];
      if (!hinges.has('top') && leftFree) corners.push([true, true]);
      if (!hinges.has('top') && rightFree) corners.push([false, true]);
      corners.push([true, false], [false, false]);
      const [atLeft, atTop] = corners[0]!;
      const cx = atLeft ? u.along + r + 24 : u.along + u.width - r - 24;
      const cy = atTop ? u.elevation + u.height - r - 24 : u.elevation + r + 24;
      out.push(`<circle cx="${cx.toFixed(1)}" cy="${y(cy).toFixed(1)}" r="${r.toFixed(1)}" fill="#24303a" data-kind="unit-number" data-id="${esc(u.id)}"/>`);
      out.push(`<text x="${cx.toFixed(1)}" y="${y(cy - r * 0.36).toFixed(1)}" font-size="${(r * 1.3).toFixed(1)}" font-weight="700" fill="#fff" text-anchor="middle" direction="ltr" data-kind="unit-number" data-id="${esc(u.id)}">${no}</text>`);
    }
    // The foot is drawn from the floor to the bottom of the body, whatever the unit's own convention: a base on the
    // floor carries the plinth inside its height, and a base standing at 80 carries its body in the height and the
    // 80 mm under it in the elevation. Drawing it from the elevation upward put the band over the doors of every
    // unit in his 4100 kitchen, and the fix above (no double subtraction) would have left those units floating.
    const plinthTop = canPlinth(u) ? u.elevation + plinthHeight(u) : 0;
    if (plinthTop > 0) out.push(rect(u.along, 0, u.width, plinthTop, '', `data-kind="plinth" data-id="${esc(u.id)}" fill="${plinthColour(u)}" stroke="#27241f" stroke-width="8"`));
    const basin = sinkModel(p,u);
    if (basin) {
      const z = u.elevation + u.height + worktopOf(p).thickness;
      const cx = u.along+u.width/2;
      out.push(rect(u.along+basin.x0,z,u.width*.72,8,'',`data-kind="sink-rim" data-id="${esc(u.id)}" fill="${basin.colour}" stroke="#35444c" stroke-width="5"`));
      out.push(`<path data-kind="sink-tap" data-id="${esc(u.id)}" d="M ${cx} ${y(z)} V ${y(z+123)} h 76 v 38" fill="none" stroke="#596b76" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
    // A curved end recedes: the flat face stops where the arc begins, and the band behind it is the curve
    // seen from the front. Drawn and labelled with its radius so the fitter reads it off the elevation.
    const rStart = endRadiusOf(u, 'start');
    const rEnd = endRadiusOf(u, 'end');
    for (const pair of [['start', rStart], ['end', rEnd]] as const) {
      const end = pair[0], r = pair[1];
      if (r <= 0) continue;
      const xa = end === 'start' ? u.along : u.along + u.width - r;
      curveOut.push(rect(xa, u.elevation, r, u.height, 'curve', `data-kind="curve" data-id="${esc(u.id)}" data-end="${end}"`));

    }
    // the marble sits on the base units, at the thickness the model carries
    if (carriesWorktop(u)) {
      out.push(rect(u.along + rStart, u.elevation + u.height, Math.max(0, u.width - rStart - rEnd), worktopOf(p).thickness, 'work', `data-kind="worktop" data-id="${esc(u.id)}"`));
    }
    // Stone up the wall over this unit — «رخام طالع» — to the wall cabinets above it, or to the ceiling.
    if (u.shape === 'straight' && carriesWorktop(u) && u.stoneSplash && u.wall === wall) {
      const above = p.units.filter((w) => w.shape === 'straight' && w.category === 'wall' && w.wall === wall
        && w.along < u.along + u.width && w.along + w.width > u.along);
      const top = above.length ? Math.min(...above.map((w) => w.elevation)) : p.ceilingHeight;
      // The sheet and the 3D must close on the same number. The 3D stands the stone on the upstand — the 100 mm
      // «بازة» is stone too, and the rising slab starts at its top, 2 mm bedded in — while the sheet started it at
      // the worktop's face and drew the upstand's 100 mm twice. Same formula here as in `buildScene`.
      const z0 = u.elevation + u.height + worktopOf(p).thickness + WORKTOP_UPSTAND.heightMm - 2;
      if (top > z0) {
        // The rising stone is the SAME stone as the slab under it: it was a hardcoded #e6e0d4 with a #928878 edge,
        // a second, greyer stone on the sheet the workshop cuts from. It now takes the worktop's class, so the two
        // read one material and both follow the finish he picks.
        out.push(rect(u.along, z0, u.width, top - z0, 'work', `data-kind="stone-splash" data-id="${esc(u.id)}"`));
        out.push(note(u.along + u.width / 2, z0 + (top - z0) / 2, 'رخام طالع', 36, '#3b4652'));
      }
    }
    // An appliance niche on the elevation: the opening with its 20 mm reveal, and the appliance's own space inside.
    if (u.shape === 'straight' && u.niche) {
      const R = 20;
      out.push(rect(u.along + R, u.elevation + R, Math.max(0, u.width - 2 * R), Math.max(0, u.height - 2 * R), '', `data-kind="niche-opening" data-id="${esc(u.id)}" fill="#2a2f33" stroke="#222" stroke-width="5"`));
      out.push(note(u.along + u.width / 2, u.elevation + u.height / 2, 'فتحة جهاز', 40, '#eef3f5'));
    }
    // The display row and the thin box above it, on a wall unit: on the sheet as well as in the 3D. Drawn only in
    // the 3D, the workshop built the cabinet and never saw the glazed row standing on it.
    if (u.shape === 'straight' && u.category === 'wall' && (u.displayRow || u.topBox)) {
      let zTop = u.elevation + u.height;
      if (u.displayRow && u.displayRow.heightMm > 0) {
        const h = u.displayRow.heightMm, F = 40;
        const gw = Math.max(0, u.width - 2 * F), gx = u.along + F;
        out.push(rect(u.along, zTop, u.width, h, '', `data-kind="display-row" data-id="${esc(u.id)}" fill="#14181b" stroke="#222" stroke-width="5"`));
        out.push(rect(gx, zTop + F, gw, Math.max(0, h - 2 * F), '', 'data-kind="display-glass" fill="#93a9b3"'));
        out.push(rect(gx, zTop + h / 2 - 4, gw, 8, '', 'data-kind="display-shelf" fill="#eef3f5"'));
        out.push(note(u.along + u.width / 2, zTop + h / 2, 'عرض زجاج', 30, '#eef3f5'));
        zTop += h;
      }
      if (u.topBox && u.topBox.heightMm > 0) {
        out.push(rect(u.along, zTop, u.width, u.topBox.heightMm, '', `data-kind="top-box" data-id="${esc(u.id)}" fill="${faceFill}" stroke="#222" stroke-width="5"`));
      }
    }
    // The fronts come from the unit's own data (frontsOf), the same list scene.json and the GLB carry, so
    // the wall the fitter builds from and the render cannot disagree about a door or a drawer.
    const fronts = frontsOf(u);
    if (isAppliance) {
      // One thin line where the appliance's doors meet, and its name across the face. No leaf, no infill, no
      // handle: nothing a workshop could read as a cabinet door.
      const mid = u.along + u.width / 2;
      out.push(`<line x1="${mid.toFixed(1)}" y1="${y(u.elevation + 40).toFixed(1)}" x2="${mid.toFixed(1)}" y2="${y(u.elevation + u.height - 40).toFixed(1)}" stroke="#35444c" stroke-width="6" data-kind="appliance-split" data-id="${esc(u.id)}"/>`);
      // The appliance's name is not written on the drawing. It used to run across the face, and at the size the paper
      // needs (2.8 mm of em) it reached the cabinets on either side - a fridge's name landed on the uppers above it.
      // A face carries geometry only; the number in its circle finds the row in the schedule, and that row is where the
      // name, the size and «جهاز — مش خزانة» are printed at a size a bench can read.
    }
    // An appliance niche has no front: the opening is what the workshop builds, so no leaf is drawn over it.
    for (const [frontIndex, s] of (isAppliance || !frontsAreDrawn(u) ? [] : fronts).entries()) {
      const x = u.along + s.x;
      const yb = u.elevation + s.y;
      if (s.kind === 'drawer') {
        // A drawer front is a front: white made it read as an empty slot in the carcass.
        out.push(rect(x, yb, s.width, s.height, '', `data-kind="drawer" data-id="${esc(u.id)}" fill="${faceFill}" stroke="#222" stroke-width="6"`));
        if (s.handle !== 'none') {
          const hw = Math.min(s.width - 60, 160);
          out.push(`<line x1="${(x + s.width / 2 - hw / 2).toFixed(1)}" y1="${y(yb + s.height - 45).toFixed(1)}" x2="${(x + s.width / 2 + hw / 2).toFixed(1)}" y2="${y(yb + s.height - 45).toFixed(1)}" stroke="#222" stroke-width="7" data-kind="handle"/>`);
        }
        if (u.handleStyle === 'integrated') out.push(profileRect(x, yb, s.width, s.height, u.elevation));
        cut.push(...cutRows(s.width, s.height, `${no !== undefined ? `${no}) ` : ''}درج ${frontIndex + 1}`, { ...ALU_SECTION, bar: frame }, 'glass', undefined, joint));
        hw.push({ kind: 'drawer', unit: u.id, height: s.height, elevation: u.elevation, flap: false, drawerBox: u.drawerBox });
        // Handleless: the drawer is pulled by the grip groove along its top edge, the same groove the doors carry.
        // A screwed-on bar was never on this kitchen; the groove is what the workshop cuts in the rail.
        if (s.handle === 'none') {
          const gH = Math.min(ALU_SECTION.grip.height, Math.max(6, s.height / 6));
          out.push(rect(x + 40, yb + s.height - 40 - gH, Math.max(0, s.width - 80), gH, 'grip', `data-kind="alu-grip" data-h="${Math.round(gH)}"`));
        }
      } else if (s.kind === 'panel') {
        out.push(rect(x, yb, s.width, s.height, 'leaf', `data-kind="${isSinkUnit(u) ? 'sink-fixed-panel' : 'frontpanel'}" data-id="${esc(u.id)}"`));
      } else {
        // A leaf is an aluminium sash: four bars around a pane, with the grip cut into the top rail. Drawn from
        // `leafSash()`, which is the same section the profile detail states, so the leaf on the wall and the section
        // cannot disagree. It used to be one rectangle with a second rectangle inside it at a made-up 45 mm inset,
        // which is a picture frame, not a sash a workshop can cut.
        const face = s.face ?? u.doorType ?? (u.glass ? 'glass' : 'panel');
        const sash = leafSash(s.width, s.height, { ...ALU_SECTION, bar: frame });
        // A unit with its own colour paints its leaf: the class carries the layer colour, so the fill has to be
        // written on the plate itself or the drawing would show the layer and lie about the kitchen.
        out.push(rect(x, yb, s.width, s.height, 'leaf', `data-kind="leaf" data-id="${esc(u.id)}"${u.colour ? ` fill="${esc(u.colour)}"` : ''}`));
        // The pane first and the bars over it: the glass is held in the rebate, so its edge runs BEHIND the bars.
        if (sash.pane.w > 0 && sash.pane.h > 0) {
          out.push(rect(x + sash.pane.x, yb + sash.pane.y, sash.pane.w, sash.pane.h, face === 'glass' ? 'glass' : 'leaf', `data-kind="infill"`));
          if (face === 'glass') out.push(glint(x + sash.pane.x, yb + sash.pane.y, sash.pane.w, sash.pane.h));
        }
        for (const b of sash.bars) {
          if (b.w <= 0 || b.h <= 0) continue;
          out.push(rect(x + b.x, yb + b.y, b.w, b.h, 'bar', `data-kind="alu-bar" data-bar="${b.edge}" data-w="${Math.round(b.edge === 'top' || b.edge === 'bottom' ? b.h : b.w)}"`));
        }
        if (sash.grip) {
          out.push(rect(x + sash.grip.x, yb + sash.grip.y, sash.grip.w, sash.grip.h, 'grip', `data-kind="alu-grip" data-h="${Math.round(sash.grip.h)}"`));
        }
        // The cut list is built from the same leaf the drawing just made: the bars a workshop cuts are the bars on
        // the wall, not a second count worked out somewhere else.
        if (u.handleStyle === 'integrated') out.push(profileRect(x, yb, s.width, s.height, u.elevation));
        cut.push(...cutRows(s.width, s.height, `${no !== undefined ? `${no}) ` : ''}ضلفة ${frontIndex + 1}`, { ...ALU_SECTION, bar: frame }, 'glass', undefined, joint));
        hw.push({ kind: 'leaf', unit: u.id, height: s.height, elevation: u.elevation, flap: s.hinge === 'top', flapMechanism: s.hinge === 'top' ? u.flapMechanism : undefined });
        // The hinge mark says which edge the leaf turns on: a short line down the hinge jamb for a side-hinged
        // door, and the same line turned across the top edge for a flap. Same stroke, same weight — the workshop
        // reads the direction, and nothing new is invented for the sheet.
        if (s.hinge === 'top') {
          // 45 mm in from the top edge, not 10: at 10 the mark sat on the leaf's own outline and read as a
          // doubled edge line instead of a hinge. Same length and stroke as the side mark.
          const hw = Math.min(s.width - 40, 220);
          out.push(`<line x1="${(x + s.width / 2 - hw / 2).toFixed(1)}" y1="${y(yb + s.height - 45).toFixed(1)}" x2="${(x + s.width / 2 + hw / 2).toFixed(1)}" y2="${y(yb + s.height - 45).toFixed(1)}" stroke="#222" stroke-width="9" data-kind="hinge" data-hinge="top"/>`);
        } else if (s.hinge && !s.hingeAssumed) {
          const hx = s.hinge === 'left' ? x + 6 : x + s.width - 6;
          out.push(`<line x1="${hx.toFixed(1)}" y1="${y(yb + 10).toFixed(1)}" x2="${hx.toFixed(1)}" y2="${y(yb + Math.min(220, s.height * 0.3)).toFixed(1)}" stroke="#222" stroke-width="9" data-kind="hinge"/>`);
          // Where the hinges go, at the heights the hardware count is worked out for: a fitter hangs the leaf from
          // these, and «مفصلة كام» without «فين» is half an instruction.
          const side = s.hinge === 'left' ? 1 : -1;
          for (const hh of hingeHeights(s.height)) {
            const cx = hx + side * 18;
            out.push(`<rect x="${(cx - 16).toFixed(1)}" y="${y(yb + hh + 16).toFixed(1)}" width="32" height="32" fill="#222" data-kind="hinge-pos" data-at="${Math.round(hh)}"/>`);
          }
        }
      }
    }
    // A wall unit hangs on two brackets, and the fitter needs to know where: one in from each end, under the top
    // edge. Drawn as a filled tick on the carcass, the same mark the hinge positions use on a leaf.
    if (u.elevation > 0 && !isAppliance && u.height > 200) {
      for (const k of [0.25, 0.75]) {
        const bx = u.along + u.width * k;
        out.push(`<rect x="${(bx - 18).toFixed(1)}" y="${y(u.elevation + u.height - 70).toFixed(1)}" width="36" height="36" fill="#24303a" data-kind="bracket-pos"/>`);
      }
    }
    const radii = [rStart ? `بداية R${rStart}` : '', rEnd ? `نهاية R${rEnd}` : ''].filter(Boolean).join('، ');
    // A leaf with no hinge side in the model has none on the paper either: the sheet printed hinge positions on a side
    // it had assumed, and a fitter who trusts that drills on the wrong jamb. The row says so instead of guessing.
    const noSide = !u.flap && frontsOf(u).some((f) => f.kind === 'leaf' && f.hingeAssumed);
    schedule.push(`${no !== undefined ? `${no}) ` : ''}${u.name} · ${isAppliance ? 'جهاز — مش خزانة، مفيش أبواب' : position} · عرض ${fmtMm(u.width)} مم${radii ? ' · ' + radii : ''}${u.flap ? ' · قلاب' : ''}${noSide ? ' · جهة الفتح غير محددة' : ''}`);
  }
  out.push(...curveOut);

  // Corner units: the leg that lands on this wall, projected straight on.
  const corners = p.units.filter((u): u is CornerUnit => u.shape === 'corner');
  for (const c of corners) {
    const n = frames.length;
    const prev = (c.vertex - 1 + n) % n;
    const mechInfo = cornerMechInfo(cornerMechOf(c));
    // The schedule row starts with the number, the same as a straight unit's row: a line in the schedule with no number
    // is a row the workshop cannot match to a badge on the drawing.
    const cornerTag = numberOf.get(c.id) !== undefined ? `${numberOf.get(c.id)}) ` : '';
    if (c.vertex === wall) { recordFace(0,c.elevation,c.legA,c.height); schedule.push(`${cornerTag}${c.name} · أول الحيطة · عرض ${fmtMm(c.legA)} مم · ${mechInfo.ar}`); }
    if (prev === wall) { recordFace(L-c.legB,c.elevation,c.legB,c.height); schedule.push(`${cornerTag}${c.name} · آخر الحيطة · عرض ${fmtMm(c.legB)} مم · ${mechInfo.ar}`); }
    if (c.vertex === wall) out.push(rect(0, c.elevation, c.legA, c.height, layerOf(c) === 'wall' ? 'corneru' : 'corner', `data-kind="corner" data-id="${esc(c.id)}"`));
    if (prev === wall) out.push(rect(L - c.legB, c.elevation, c.legB, c.height, layerOf(c) === 'wall' ? 'corneru' : 'corner', `data-kind="corner" data-id="${esc(c.id)}"`));
    // A corner is a cabinet with a number, and it was the one cabinet drawn on the elevation with none: its leg lands
    // on two walls, and the tag loop only walks straight units, so the workshop saw the shape on both elevations and
    // could not name it. The number goes in the leg's own top corner, the same reference mark a straight unit carries.
    {
      const cornerNo = numberOf.get(c.id);
      const legsOnThisWall: Array<{ x0: number; w: number }> = [];
      if (c.vertex === wall) legsOnThisWall.push({ x0: 0, w: c.legA });
      if (prev === wall) legsOnThisWall.push({ x0: L - c.legB, w: c.legB });
      for (const leg of legsOnThisWall) {
        if (cornerNo === undefined) break;
        const r = Math.min(88, Math.max(46, leg.w / 2 - 14));
        const cx = leg.x0 + r + 24;
        const cy = c.elevation + c.height - r - 24;
        out.push(`<circle cx="${cx.toFixed(1)}" cy="${y(cy).toFixed(1)}" r="${r.toFixed(1)}" fill="#24303a" data-kind="unit-number" data-id="${esc(c.id)}"/>`);
        out.push(`<text x="${cx.toFixed(1)}" y="${y(cy - r * 0.36).toFixed(1)}" font-size="${(r * 1.3).toFixed(1)}" font-weight="700" fill="#fff" text-anchor="middle" direction="ltr" data-kind="unit-number" data-id="${esc(c.id)}">${cornerNo}</text>`);
      }
    }
    // A corner leg is a cabinet, and drawn as a bare rectangle it read as a filled panel or a void. The face and
    // its door split say what it is: the same inset a straight unit's leaf carries.
    const cornerFace = (x0: number, w: number): void => {
      if (w < 120 || c.height < 120) return;
      const inset = Math.min(frame, w / 4, c.height / 4);
      out.push(rect(x0 + inset, c.elevation + inset, w - inset * 2, c.height - inset * 2, 'leaf', `data-kind="corner-front" data-id="${esc(c.id)}"`));
      const mid = x0 + w / 2;
      out.push(`<line x1="${mid.toFixed(1)}" y1="${y(c.elevation + inset).toFixed(1)}" x2="${mid.toFixed(1)}" y2="${y(c.elevation + c.height - inset).toFixed(1)}" stroke="#222" stroke-width="6" data-kind="corner-split" data-id="${esc(c.id)}"/>`);
    };
    if (c.vertex === wall) cornerFace(0, c.legA);
    if (prev === wall) cornerFace(L - c.legB, c.legB);
    if (carriesWorktop(c)) {
      if (c.vertex === wall) out.push(rect(0, c.elevation + c.height, c.legA, worktopOf(p).thickness, 'work', `data-kind="worktop" data-id="${esc(c.id)}"`));
      if (prev === wall) out.push(rect(L - c.legB, c.elevation + c.height, c.legB, worktopOf(p).thickness, 'work', `data-kind="worktop" data-id="${esc(c.id)}"`));
    }
    const plinthTopC = canPlinth(c) ? c.elevation + plinthHeight(c) : 0;
    if (plinthTopC > 0) {
      const attr = `data-kind="plinth" data-id="${esc(c.id)}" fill="${plinthColour(c)}" stroke="#27241f" stroke-width="8"`;
      if (c.vertex === wall) out.push(rect(0,0,c.legA,plinthTopC,'',attr));
      if (prev === wall) out.push(rect(L-c.legB,0,c.legB,plinthTopC,'',attr));
    }
    // The corner's fronts, from the mechanism it is built with: the folding pair has a leaf on each leg, a blind
    // corner has its door on one leg and the other closed behind the neighbour, and the 135° chamfer's door is seen
    // edge-on in a wall elevation, so it is drawn on the plan and in the 3D instead of faked here.
    const grip = cornerGrip(c);
    for (const leaf of cornerLeaves(c)) {
      if (leaf.side === 'face') continue;
      const onThisWall = leaf.side === 'A' ? c.vertex === wall : prev === wall;
      if (!onThisWall) continue;
      const x = leaf.side === 'A' ? leaf.along : L - c.legB + leaf.along;
      const yb = c.elevation + leaf.y;
      out.push(rect(x, yb, leaf.width, leaf.height, leaf.drawer ? 'drawer' : 'leaf',
        `data-kind="${leaf.drawer ? 'drawer' : 'leaf'}" data-id="${esc(c.id)}" data-side="${leaf.side}"`));
      // Drawers and a single door count like any other front. The folding pair's own hinges are counted once, on the
      // wall the corner's number starts from (below): its two leaves sit on two different walls, and a hinge set
      // split across two pages is half an order.
      if (leaf.drawer || mechInfo.door !== 'two') {
        hw.push({ kind: leaf.drawer ? 'drawer' : 'leaf', unit: c.id, height: leaf.height, elevation: c.elevation + leaf.y, flap: false });
      }
      if (!leaf.drawer) {
        const inset = Math.min(frame, leaf.width / 4, leaf.height / 4);
        out.push(rect(x + inset, yb + inset, leaf.width - inset * 2, leaf.height - inset * 2, leaf.face === 'glass' ? 'glass' : 'leaf', 'data-kind="infill"'));
        if (leaf.face === 'glass') out.push(glint(x + inset, yb + inset, leaf.width - inset * 2, leaf.height - inset * 2));
      }
      // The grip: where the mechanism puts it on this leaf. A corner has no screwed-on handle in his kitchens, so the
      // drawing marks the groove the hand goes into, at the same spot the 3D and the plan put it.
      if (grip && grip.side === leaf.side) {
        const gw = grip.vertical ? grip.bar.h : grip.bar.w;
        const gh = grip.vertical ? grip.bar.w : grip.bar.h;
        out.push(rect(x + grip.alongMm - gw / 2, yb + grip.heightMm, gw, gh, 'grip', `data-kind="corner-grip" data-id="${esc(c.id)}" data-grip-on="${leaf.side}"`));
      }
    }
    // The folding pair's hinges, and the mechanism itself, counted once on the wall the corner's number starts from.
    if (c.vertex === wall && mechInfo.door === 'two') {
      const leafH = cornerLeaves(c)[0]?.height ?? c.height;
      hw.push({ kind: 'leaf', unit: c.id, height: leafH, elevation: c.elevation, flap: false, hardware: 'wide-angle' });
      hw.push({ kind: 'leaf', unit: c.id, height: leafH, elevation: c.elevation, flap: false, hardware: 'bifold' });
    }
    if (c.vertex === wall && (mechInfo.door === 'blind' || mechInfo.inside === 'carousel')) {
      hw.push({ kind: 'leaf', unit: c.id, height: 0, elevation: 0, flap: false, hardware: mechInfo.inside === 'carousel' ? 'carousel' : 'swivel' });
    }
    // A blind corner's other leg is closed by the neighbour: hatched and named, so the sheet cannot be read as a
    // cabinet with a door that is not there.
    if (mechInfo.door === 'blind') {
      const doorSide = c.doorSide ?? 'A';
      const blindIsA = doorSide === 'B';
      if ((blindIsA && c.vertex === wall) || (!blindIsA && prev === wall)) {
        const x0 = blindIsA ? 0 : L - c.legB;
        const w = blindIsA ? c.legA : c.legB;
        const inset = Math.min(frame, w / 4, c.height / 4);
        out.push(rect(x0 + inset, c.elevation + inset, Math.max(0, w - inset * 2), Math.max(0, c.height - inset * 2), 'void',
          `data-kind="corner-blind" data-id="${esc(c.id)}"`));
      }
    }
  }

  // Two things the unit rectangles do not say on their own, both of them annotations on the drawing and
  // never a change to the data. A corner upper that stops below the second tier leaves a notch at the top of
  // the corner: it is hatched and named, so the elevation cannot be read as one tall cabinet that is not
  // there. And a cabinet that stops a few centimetres short of a window leaves a strip of bare wall that a
  // fitter reads as a mistake unless the drawing says it is the window clearance.
  const spans = spansOnWall(p, wall, L);
  const noteOut: string[] = [];
  // A corner notch is a real void, but naming it in small type inside the drawing is where it cannot be read.
  // It is carried as a level line instead, on the same datum as every other level on the sheet.
  const voidMarks: Array<{ z: number; label: string }> = [];
  for (const c of p.units) {
    if (c.shape !== 'corner' || layerOf(c) !== 'wall') continue;
    const top = c.elevation + c.height;
    if (top >= H - 1) continue;
    const n = frames.length;
    const prev = (c.vertex - 1 + n) % n;
    const legs: Array<[number, number]> = [];
    if (c.vertex === wall) legs.push([0, c.legA]);
    if (prev === wall) legs.push([L - c.legB, L]);
    for (const [legX0, legX1] of legs) {
      const blocked = spans
        .filter((s) => s.kind !== 'opening' && s.y0 < H - 1 && s.y1 > top + 1 && s.x1 > legX0 + 1 && s.x0 < legX1 - 1)
        .map((s): [number, number] => [Math.max(s.x0, legX0), Math.min(s.x1, legX1)])
        .sort((a, b) => a[0] - b[0]);
      const open: Array<[number, number]> = [];
      let at = legX0;
      for (const [bx0, bx1] of blocked) {
        if (bx0 > at + 1) open.push([at, Math.min(bx0, legX1)]);
        at = Math.max(at, bx1);
      }
      if (legX1 > at + 1) open.push([at, legX1]);
      for (const [gx0, gx1] of open) {
        const w = gx1 - gx0;
        const h = H - top;
        if (w < 100 || h < 150) continue;
        // Only a notch that something beside it climbs past: a run that simply ends at one level is not a void.
        const beside = spans.some((s) => s.kind !== 'opening' && s.y1 > top + 1 && (Math.abs(s.x1 - gx0) < 1 || Math.abs(s.x0 - gx1) < 1));
        if (!beside) continue;
        noteOut.push(rect(gx0, top, w, h, 'void', `data-kind="corner-void" data-id="${esc(c.id)}"`));
        voidMarks.push({ z: top, label: `فراغ ${fmtMm(w)}×${fmtMm(h)}` });
        schedule.push(`${c.name} · فراغ أعلى الركنة ${fmtMm(w)}×${fmtMm(h)} مم من منسوب ${fmtMm(top)} مم`);
      }
    }
  }
  const revealMax = Math.max(REVEAL_MIN, settingsOf(p).windowClearance);
  for (const o of p.openings) {
    if (o.wall !== wall || o.kind !== 'window') continue;
    const beside = spans.filter((s) => s.kind !== 'opening' && s.y0 < o.head && s.y1 > o.sill);
    const bands: Array<{ x0: number; w: number; y0: number; y1: number }> = [];
    const leftEdge = o.along;
    const rightEdge = o.along + o.width;
    const left = beside.filter((s) => s.x1 <= leftEdge + 0.5).sort((a, b) => b.x1 - a.x1)[0];
    if (left && leftEdge - left.x1 > 0 && leftEdge - left.x1 <= revealMax) {
      const same = beside.filter((s) => Math.abs(s.x1 - left.x1) < 0.5);
      bands.push({ x0: left.x1, w: leftEdge - left.x1, y0: Math.min(o.sill, ...same.map((s) => s.y0)), y1: Math.max(o.head, ...same.map((s) => s.y1)) });
    }
    const right = beside.filter((s) => s.x0 >= rightEdge - 0.5).sort((a, b) => a.x0 - b.x0)[0];
    if (right && right.x0 - rightEdge > 0 && right.x0 - rightEdge <= revealMax) {
      const same = beside.filter((s) => Math.abs(s.x0 - right.x0) < 0.5);
      bands.push({ x0: rightEdge, w: right.x0 - rightEdge, y0: Math.min(o.sill, ...same.map((s) => s.y0)), y1: Math.max(o.head, ...same.map((s) => s.y1)) });
    }
    // Every reveal within the threshold is marked, at the opening's own height, not only one that runs to the
    // ceiling: the ceiling-only rule meant a kitchen whose uppers stop at 2240 under a 2700 ceiling could never
    // show a clearance at all, so the sheet keyed a symbol that was nowhere on the drawing.
    const marked = bands;
    if (!marked.length) continue;
    for (const b of marked) noteOut.push(rect(b.x0, b.y0, b.w, b.y1 - b.y0, 'clear', `data-kind="window-clearance" data-id="${esc(o.id)}"`));
    // The words sit on the bare wall above the opening with a leader to each strip: a 50 mm strip cannot hold
    // a readable number, and a number printed across the window would be read as the window's own size.
    // The setting is named «خلوص جنب الشباك (مم)» in the app: it is the clearance he WANTS beside a window. The drawing
    // used to print the measured gap and stop, so a 50 mm reveal read as a finished detail when the sheet was asked for
    // 250. Both numbers print now - the gap from the model, the requirement from the setting - and neither meaning moves.
    const gapWidest = Math.max(...marked.map((b) => b.w));
    const wantClear = settingsOf(p).windowClearance;
    const shortOf = wantClear > 0 && gapWidest < wantClear - 0.5;
    const fs = 60;
    const cx = o.along + o.width / 2;
    const ly = o.head + 140;
    // The longest wording that still has bare wall to stand on: the words are dropped entirely rather than printed over a
    // cabinet, so the requirement is tried in three lengths and the strip keeps its number either way.
    const wanted = [
      shortOf ? `خلوص ${fmtMm(gapWidest)} — المطلوب ${fmtMm(wantClear)}` : '',
      shortOf ? `خلوص ${fmtMm(gapWidest)} (مطلوب ${fmtMm(wantClear)})` : '',
      `خلوص ${fmtMm(gapWidest)}`,
    ].filter(Boolean);
    const pick = wanted.map((c) => ({ c, b: labelBox(cx, ly, c, fs * fontScale) }))
      .find((x) => !overlapsFace(x.b) && ly + fs * fontScale < H);
    const label = pick?.c ?? '';
    // The requirement never leaves the page. The three wordings above are tried longest first, and when none of them
    // has bare wall to stand on the shortest one is printed - «خلوص 50» with no «المطلوب 250» beside it. A workshop
    // reads that as a finished detail while the drawing was asked for 250 (owner, 31 Dec). So when the number that
    // prints is the bare gap and the gap is short, the requirement goes to the page's own schedule: the label stays
    // where the drawing can hold it, and the page still says what was asked for.
    // The requirement rides WITH the label, as a second line of the same `<text>` - the way the hinge label carries its
    // own second line. Two things made the first attempt vanish: a line pushed into `schedule` is inside the group
    // `elevation-unit-schedule`, which the wall page drops on purpose (the unit table lives on the cut list), and a
    // second note placed under the first landed on a cabinet and was not drawn at all. One label with two lines is
    // drawn wherever the label is drawn, and the wall page keeps it (lab, 31 Dec: page 6 had «خلوص 50» and zero
    // «المطلوب»).
    const twoLine = shortOf && label === `خلوص ${fmtMm(gapWidest)}`;
    // And whatever the label manages to print, the page carries the requirement in its own foot band. The label lives
    // in a space that is shared with shelves, chains and cabinet faces; the foot of the page is not. This is the one
    // place the number cannot be squeezed out of (lab, 31 Dec: «المطلوب» zero times on page 6).
    if (shortOf) pageNotes.push(`خلوص الشباك ${fmtMm(gapWidest)} مم — المطلوب ${fmtMm(wantClear)} مم`);
    const box = pick?.b ?? labelBox(cx, ly, label, fs * fontScale);
    if (label && !overlapsFace(box) && ly + fs * fontScale < H) {
      // The label stays one line, where the drawing has room for one line. The requirement is on the page's own foot
      // band (`pageNotes` below): printed here as a second line it landed on the cabinet faces and the two lines ran
      // through each other, which is not a number anybody can read.
      noteOut.push(note(cx, ly, label, fs, '#B4552A'));
      for (const b of marked) {
        const yMid = Math.min(Math.max(ly - fs * 0.95, b.y0 + 20), b.y1 - 20);
        noteOut.push(`<line x1="${(box.x0 < b.x0 ? box.x0 : box.x1).toFixed(1)}" y1="${y(yMid).toFixed(1)}" x2="${(b.x0 + b.w / 2).toFixed(1)}" y2="${y(yMid).toFixed(1)}" stroke="#B4552A" stroke-width="6" data-kind="clear-leader"/>`);
      }
    }
    for (const b of marked) schedule.push(`خلوص الشباك · ${fmtMm(b.w)} مم · من ${fmtMm(b.y0)} إلى ${fmtMm(b.y1)} مم`
      + (shortOf ? ` · أقل من ${fmtMm(wantClear)} المطلوب` : ''));
  }
  out.push(...noteOut);

  // Openings last, so a window reads over the units in front of it.
  for (const o of p.openings) {
    if (o.wall !== wall) continue;
    openingOut.push(rect(o.along, o.sill, o.width, o.head - o.sill, 'open', `data-kind="opening" data-id="${esc(o.id)}"`));
    openingOut.push(`<line x1="${o.along}" y1="${y(o.sill)}" x2="${o.along + o.width}" y2="${y(o.sill)}" stroke="#1565C0" stroke-width="10"/>`);
    const size = `${fmtMm(o.width)} × ${fmtMm(o.head - o.sill)}`;
    const cx = o.along+o.width/2, cy=(o.sill+o.head)/2;
    if (overlapsFace(labelBox(cx,cy,size,60*fontScale))) schedule.push(`${o.kind==='door' ? 'باب' : 'شباك'} · ${fmtMm(o.along)} مم من أول الحيطة · ${size} مم`);
    else openingOut.push(text(cx,cy,size,60));
  }
  out.push(...openingOut);

  // Water, gas and electric points on this wall: a marker at its true height, with the two distances that
  // place it along the wall, from the start corner and from the end corner.
  // What is already printed on this wall and must not be printed over: each opening's size, then the numbers
  // of the points placed before this one.
  const taken: Box[] = [...faces];
  for (const o of p.openings) {
    if (o.wall !== wall) continue;
    taken.push(labelBox(o.along + o.width / 2, o.sill + (o.head - o.sill) / 2, `${fmtMm(o.width)} × ${fmtMm(o.head - o.sill)}`, 60 * fontScale));
  }
  for (const pt of pointsOf(p)) {
    if (pt.wall !== wall) continue;
    const k = pointKindOf(pt.kind);
    const ends = pointEnds(p, pt);
    const labelText = `${fmtMm(ends.fromStart)}/${fmtMm(ends.fromEnd)}`;
    const fs = 52 * fontScale;
    let ly = pt.height + 190;
    let lbox = labelBox(pt.along, ly, labelText, fs);
    while (taken.some((t) => boxesOverlap(lbox, t)) && ly + fs < H) {
      ly += fs * 1.6;
      lbox = labelBox(pt.along, ly, labelText, fs);
    }
    const scheduleNumber = overlapsFace(lbox);
    if (scheduleNumber) schedule.push(`${k.short} · ${labelText} مم · ارتفاع ${fmtMm(pt.height)} مم`);
    else taken.push(lbox);
    const showLetter = !overlapsFace(labelBox(pt.along,pt.height,k.short,30*fontScale));
    out.push(
      `<g data-kind="point" data-point-kind="${pt.kind}" data-id="${esc(pt.id)}">` +
        // The same small mark as the plan: it marks the position, the number beside it carries the reading.
        `<circle cx="${pt.along.toFixed(1)}" cy="${y(pt.height).toFixed(1)}" r="${30 * fontScale}" fill="${k.colour}" stroke="#fff" stroke-width="${6 * fontScale}"/>` +
        (showLetter ? `<text x="${pt.along.toFixed(1)}" y="${(y(pt.height) + 11 * fontScale).toFixed(1)}" font-size="${30 * fontScale}" text-anchor="middle" fill="#fff">${esc(k.short)}</text>` : '') +
        (scheduleNumber ? '' : `<text x="${pt.along.toFixed(1)}" y="${y(ly).toFixed(1)}" font-size="${fs}" text-anchor="middle" fill="${k.colour}" stroke="#ffffff" stroke-width="${8 * fontScale}" paint-order="stroke" direction="ltr" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${esc(labelText)}</text>`) +
        `</g>`,
    );
  }

  // Dimension strips: base widths below the floor, wall-unit widths above the ceiling, the wall length
  // under the base strip. Nothing is drawn over the drawing itself, so a window or a door never has a
  // number sitting across it.
  let wallRows = 0;
  let wallSlot = 0;
  const chainMerges: Array<{ wall: number; band: string; pieces: number; total: number; gap: number }> = [];
  lastChainMerges = chainMerges;
  if (showDimensions) {
    // Labels that do not fit their own segment step out to a second row with a leader, so two narrow
    // pieces side by side can never print on top of each other.
    // One row per band of height, and inside a band every number is its own piece of a chain that tiles the
    // wall. The wall layer in his kitchen stands in two tiers over the same stretch, so a single row printed
    // every span twice and six readers summed the same chain to 3640, 3620 and 3700: the row has to be a chain
    // before a number in it can be read.
    type Placed = { row: number; lx0: number; lx1: number };
    const placed: Placed[] = [];
    const CLEAR = 120;              // drawing mm kept free either side of a number
    const SMALL_SEG = 150;          // narrower than this is a filler or a reveal, not a piece of furniture
    const bands = [...new Set(elevationChain(p, wall).map((s) => `${s.layer}:${s.tier}`))].map((key) => {
      const [layer, tier] = key.split(':');
      return {
        layer: layer as Layer,
        tier: Number(tier),
        segs: elevationChain(p, wall).filter((s) => `${s.layer}:${s.tier}` === key).sort((a, b) => a.x0 - b.x0),
      };
    }).sort((a, b) => (a.layer === b.layer ? a.tier - b.tier : a.layer === 'floor' ? -1 : 1));
    wallRows = 0;
    for (const band of bands) {
      const wallLayer = band.layer === 'wall';
      // Each band gets its own slot: two tiers printed in the same slot printed over each other, which is the
      // fault this whole change is about.
      const baseY = wallLayer ? H + 150 + wallSlot : -130;
      const rowY = (r: number): number => baseY + (wallLayer ? 1 : -1) * r * 170;
      // Which band this row belongs to, printed at its own end, so a reader knows what he is adding up.
      out.push(`<text x="${(-260).toFixed(1)}" y="${y(rowY(0) + (wallLayer ? 20 : -60)).toFixed(1)}" font-size="${54 * fontScale}" fill="#5b6470" text-anchor="middle" direction="rtl" data-kind="chain-band">${esc(wallLayer ? `علوي ${fmtMm(band.tier)}` : 'قاعدة')}</text>`);
      out.push(`<line x1="0" y1="${y(baseY).toFixed(1)}" x2="${L.toFixed(1)}" y2="${y(baseY).toFixed(1)}" stroke="#1565C0" stroke-width="5"/>`);
      let maxRow = 0;
      // A piece narrower than 1.5 mm on the paper cannot carry its own number in the row, so the narrow pieces of a band
      // are summed into ONE number in the row while every tick stays where its piece really is. Two rules hold it:
      //
      // 1. ONLY PIECES THAT EXIST IN THE MODEL ARE SUMMED. A `gap` segment is not a piece of furniture - it is wall the
      //    design left unassigned, and it is the shape of a real defect (a missing filler beside an appliance). On his
      //    wall 4 the band held two 20 mm spacers and one 20 mm gap - the washer's missing right filler - and summing all
      //    three printed «60», which made the row read 3600 on a wall whose pieces add up to 3580: the paper said the
      //    design closed, and it does not (owner, 31 Dec: «الورق مايكذبش عشان يبان مظبوط»). A gap keeps its own number.
      // 2. THE SUMMED NUMBER NEVER BUYS THE TOTAL. If the pieces of a band do not fill the wall, the printed numbers add
      //    up to less than the total, and that difference is the finding, not a rounding to hide.
      const smallPieces = band.segs.filter((x) => x.kind !== 'gap' && x.x1 - x.x0 >= 0.5 && x.x1 - x.x0 < SMALL_SEG);
      // 3. ONLY PIECES THAT TOUCH ARE SUMMED. Three 20 mm spacers at 400, 1660 and 2580 are three separate facts about
      //    the wall: one number «60» printed in the middle of a 3600 wall tells a reader neither where they are nor how
      //    many, and on his wall 4 it also pushed the 600 mm base off the row it belongs to, so the row read
      //    400+640+60+900+1000 = 3000 with a 600 underneath (owner, 31 Dec). Pieces that stand side by side are one
      //    length and read as one; pieces with a cabinet between them keep their own numbers and step out with an arrow.
      const touching = smallPieces.every((x, i) => i === 0 || Math.abs(x.x0 - smallPieces[i - 1]!.x1) <= 0.5);
      const mergedTotal = smallPieces.reduce((a, x) => a + (x.x1 - x.x0), 0);
      const mergeSmall = smallPieces.length >= 2 && touching;
      const gapsInBand = band.segs.filter((x) => x.kind === 'gap').reduce((a, x) => a + Math.max(0, x.x1 - x.x0), 0);
      const labels: Array<{ x0: number; x1: number; kind: 'unit' | 'corner' | 'gap'; text: string; at: number }> = [];
      if (mergeSmall) {
        labels.push({ x0: smallPieces[0]!.x0, x1: smallPieces[smallPieces.length - 1]!.x1, kind: 'unit', text: fmtMm(mergedTotal), at: (smallPieces[0]!.x0 + smallPieces[smallPieces.length - 1]!.x1) / 2 });
        chainMerges.push({ wall, band: `${band.layer}:${band.tier}`, pieces: smallPieces.length, total: mergedTotal, gap: gapsInBand });
      }
      for (const seg of band.segs) {
        const width = seg.x1 - seg.x0;
        if (width < 0.5) continue;
        // The ticks of a piece that was summed in are still drawn: the chain has to show where the pieces are. A gap is
        // never summed in, so its own number still leaves the row on its arrow when it does not fit.
        if (mergeSmall && seg.kind !== 'gap' && width < SMALL_SEG) {
          out.push(`<line x1="${seg.x0.toFixed(1)}" y1="${y(baseY - 45).toFixed(1)}" x2="${seg.x0.toFixed(1)}" y2="${y(baseY + 45).toFixed(1)}" stroke="#6b7280" stroke-width="4"/>`);
          out.push(`<line x1="${seg.x1.toFixed(1)}" y1="${y(baseY - 45).toFixed(1)}" x2="${seg.x1.toFixed(1)}" y2="${y(baseY + 45).toFixed(1)}" stroke="#6b7280" stroke-width="4"/>`);
          continue;
        }
        labels.push({ x0: seg.x0, x1: seg.x1, kind: seg.kind, text: fmtMm(width), at: (seg.x0 + seg.x1) / 2 });
      }
      for (const seg of labels) {
        const width = seg.x1 - seg.x0;
        const small = width < SMALL_SEG;
        const label = seg.text;
        const cx = seg.at;
        // One face for every number in the chain. A 20 mm reveal in a smaller face reads as a footnote, and the
        // blind read on the printed sheet called exactly that out; it gets its own row and an arrow instead.
        const size = 66;
        const halfW = (label.length * size * fontScale * 0.6) / 2;
        const collides = (r: number): boolean => placed.some((q) => q.row === r && cx - halfW - CLEAR < q.lx1 && q.lx0 - CLEAR < cx + halfW);
        // A 20 mm spacer is a piece of the chain like any other: it sits IN the row, not on a second line under it.
        // On a wall with three spacers the row read 400+640+600+900+1000 = 3540 with a 20+20+20 = 60 underneath, and
        // whoever added the row got 3540 on a 3600 wall (workshop review, 31 Dec). Its number is short, and the
        // collision check below still moves it out when it would actually land on a neighbour's number.
        let row = 0;
        while (collides(row) && row < 4) row++;
        maxRow = Math.max(maxRow, row);
        placed.push({ row, lx0: cx - halfW, lx1: cx + halfW });
        const bare = seg.kind === 'gap';
        const stroke = bare ? '#6b7280' : '#1565C0';
        if (small && row > 0) {
          // The arrow is what says which sliver the number belongs to when the number had to leave the row.
          const tip = wallLayer ? baseY + 20 : baseY - 20;
          const tail = wallLayer ? baseY + 62 : baseY - 62;
          const from = wallLayer ? rowY(row) + 70 : rowY(row) - 70;
          out.push(`<line x1="${cx.toFixed(1)}" y1="${y(from).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${y(tail).toFixed(1)}" stroke="${stroke}" stroke-width="4"/>`);
          out.push(`<path d="M ${(cx - 20).toFixed(1)} ${y(tail).toFixed(1)} L ${(cx + 20).toFixed(1)} ${y(tail).toFixed(1)} L ${cx.toFixed(1)} ${y(tip).toFixed(1)} Z" fill="${stroke}"/>`);
        }
        out.push(`<line x1="${seg.x0.toFixed(1)}" y1="${y(baseY - 45).toFixed(1)}" x2="${seg.x0.toFixed(1)}" y2="${y(baseY + 45).toFixed(1)}" stroke="${stroke}" stroke-width="4"/>`);
        out.push(`<line x1="${seg.x1.toFixed(1)}" y1="${y(baseY - 45).toFixed(1)}" x2="${seg.x1.toFixed(1)}" y2="${y(baseY + 45).toFixed(1)}" stroke="${stroke}" stroke-width="4"/>`);
        if (row > 0) out.push(`<line x1="${cx.toFixed(1)}" y1="${y(baseY).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${y(rowY(row)).toFixed(1)}" stroke="${stroke}" stroke-width="3"/>`);
        out.push(`<text x="${cx.toFixed(1)}" y="${y(rowY(row) - (wallLayer ? 30 : 90)).toFixed(1)}" font-size="${size * fontScale}" class="${bare ? 'dim gap' : 'dim'}" data-row="${baseY.toFixed(0)}" data-layer="${band.layer}" text-anchor="middle" direction="ltr" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${esc(label)}</text>`);
      }
      if (wallLayer) { wallRows = Math.max(wallRows, maxRow); wallSlot += (maxRow + 1) * 170 + 120; }
    }
    out.push(`<line x1="${L + 900}" y1="${y(0)}" x2="${L + 900}" y2="${y(H)}" stroke="#1565C0" stroke-width="6"/>`);
    out.push(text(L + 1040, H / 2, `${fmtMm(H)}`, 75));

    // Every opening on this wall, measured from both ends of the wall at once: each number starts at its
    // own end corner, so the two can be told apart at a glance and neither has to be worked out by hand.
    if (wallOpens.length) {
      // Above the ceiling, clear of the unit strips below the floor and of the legend, so nothing overlaps;
      // one row per opening on the wall, so two openings close together cannot print over each other.
      for (const [oi, o] of wallOpens.entries()) {
        // Below every band of the chain, never among its numbers: an opening dimension that lands in a chain
        // row is one more number in a sum it does not belong to.
        const lineY = H + 150 + wallSlot + 240 + oi * 300;
        const ends = openingEnds(p.room, o);
        const tick = (x: number): string =>
          `<line x1="${x}" y1="${y(lineY - 45)}" x2="${x}" y2="${y(lineY + 45)}" stroke="#0f766e" stroke-width="5"/>`;
        // The opening's row is a chain too: from the wall's start to the opening, the opening itself, then to
        // the wall's end. Printed as two numbers with the opening left blank in the middle, the row read as a
        // chain that added up to 2900 on a 4100 wall - which is exactly how it was reported.
        const label = (x: number, v: string, cls: string): string =>
          `<text x="${x.toFixed(1)}" y="${y(lineY - 90).toFixed(1)}" font-size="${60 * fontScale}" fill="#0f766e" text-anchor="middle" direction="ltr" class="${cls}" data-row="open-${lineY.toFixed(0)}" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${esc(v)}</text>`;
        out.push(`<text x="${(-260).toFixed(1)}" y="${y(lineY + 20).toFixed(1)}" font-size="${54 * fontScale}" fill="#5b6470" text-anchor="middle" direction="rtl" data-kind="chain-band">${esc(`فتحة ${o.kind === 'door' ? 'باب' : 'شباك'}`)}</text>`);
        out.push(`<line x1="${o.along.toFixed(1)}" y1="${y(lineY).toFixed(1)}" x2="${(o.along + o.width).toFixed(1)}" y2="${y(lineY).toFixed(1)}" stroke="#0f766e" stroke-width="10"/>`);
        out.push(`<g data-kind="open-end" data-id="${esc(o.id)}">`);
        if (ends.fromStart >= 1) {
          out.push(`<line x1="0" y1="${y(lineY)}" x2="${o.along}" y2="${y(lineY)}" stroke="#0f766e" stroke-width="6"/>`);
          out.push(tick(0), tick(o.along));
          out.push(`<text x="${(o.along / 2).toFixed(1)}" y="${y(lineY - 90).toFixed(1)}" font-size="${60 * fontScale}" fill="#0f766e" text-anchor="middle" direction="ltr" data-row="open-${lineY.toFixed(0)}" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${esc(fmtMm(ends.fromStart))}</text>`);
        }
        if (ends.fromEnd >= 1) {
          out.push(`<line x1="${o.along + o.width}" y1="${y(lineY)}" x2="${L}" y2="${y(lineY)}" stroke="#0f766e" stroke-width="6"/>`);
          out.push(tick(o.along + o.width), tick(L));
          out.push(`<text x="${((o.along + o.width + L) / 2).toFixed(1)}" y="${y(lineY - 90).toFixed(1)}" font-size="${60 * fontScale}" fill="#0f766e" text-anchor="middle" direction="ltr" data-row="open-${lineY.toFixed(0)}" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${esc(fmtMm(ends.fromEnd))}</text>`);
        }
        // the opening's own width, in the row, so the three numbers add up to the wall
        out.push(`<text x="${(o.along + o.width / 2).toFixed(1)}" y="${y(lineY - 90).toFixed(1)}" font-size="${60 * fontScale}" fill="#0f766e" text-anchor="middle" direction="ltr" data-row="open-${lineY.toFixed(0)}" data-kind="chain-opening" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${esc(fmtMm(o.width))}</text>`);
        out.push('</g>');
      }
    }
  }

  // Set-out band: the fittings dimensioned from one datum on every sheet — the left end of the wall — with
  // the centre line as well as the edges, because a fitter sets a sink and a hob out from a centre line. It
  // gets its own reserved band between the total dimension and the legend, and the band below it moves down by
  // a row for every extra fitting, rather than the numbers being squeezed in among the existing chains.
  const fittings = p.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.wall === wall
    && (isSinkUnit(u) || ['cooker', 'hob'].includes(applianceKindOf(u) ?? '')));
  const setoutShift = Math.max(0, fittings.length - 1) * 230;
  fittings.forEach((u, i) => {
    const centre = u.along + u.width / 2;
    const rowY = -880 - i * 230;
    const tick = (x: number): string => `<line x1="${x.toFixed(1)}" y1="${y(rowY - 45).toFixed(1)}" x2="${x.toFixed(1)}" y2="${y(rowY + 45).toFixed(1)}" stroke="#7c3aed" stroke-width="5"/>`;
    out.push(`<g data-kind="setout" data-id="${esc(u.id)}">`);
    // the centre line up the face of the fitting, so the set-out reads as a line and not as a lone number
    out.push(`<line x1="${centre.toFixed(1)}" y1="${y(u.elevation).toFixed(1)}" x2="${centre.toFixed(1)}" y2="${y(u.elevation + u.height).toFixed(1)}" stroke="#7c3aed" stroke-width="4" stroke-dasharray="70 30 10 30"/>`);
    out.push(`<line x1="0" y1="${y(rowY).toFixed(1)}" x2="${centre.toFixed(1)}" y2="${y(rowY).toFixed(1)}" stroke="#7c3aed" stroke-width="6"/>`);
    out.push(tick(0), tick(centre));
    out.push(text(centre / 2, rowY + 70, `${fmtMm(centre)}`, 62, 'name'));
    out.push('</g>');
    // Named in words in the schedule block, so the drawing keeps only the dimension and the datum is stated once.
    schedule.push(`${u.name} · المحور ${fmtMm(centre)} مم من أول الحيطة · العرض ${fmtMm(u.width)} مم`);
  });

  // The same two-category key the plan carries, so a page read on its own still says which is which.
  // The key sits in its own band under the set-out row, with each label centred under its own swatch: the three
  // labels used to be pushed to a fixed offset and the last one landed on the dimension chain above it.
  // The key drops below the last set-out row by a clear margin: the row's line used to pass through the tops of
  // the labels, and the table below has to move down with it or the key lands on the table instead.
  const KEY_DROP = 300;
  const legend = (cls: string, x: number, label: string): void => {
    const keyY = -1120 - setoutShift - KEY_DROP;
    out.push(rect(x, -1120 - setoutShift - KEY_DROP, 220, 180, cls, 'data-kind="legend"'));
    // The swatch carries the same diagonal the panels carry, so «زجاج» in the key is the mark on the drawing.
    if (cls === 'glass') out.push(`<line x1="${x.toFixed(1)}" y1="${y(-1120 - setoutShift - KEY_DROP).toFixed(1)}" x2="${(x + 220).toFixed(1)}" y2="${y(-940 - setoutShift - KEY_DROP).toFixed(1)}" stroke="#1565C0" stroke-width="7" opacity="0.6" data-kind="legend-glass"/>`);
    out.push(text(x + 700, -1025 - setoutShift - KEY_DROP, label, 56, 'name'));
  };
  // Only what this wall actually shows is keyed: a wall with no window does not carry a clearance swatch, which is
  // what made the key read as if the red hatch were somewhere on a blank wall. The items are laid out in a row, so
  // dropping one closes the gap instead of leaving a hole.
  const keyItems: Array<[string, string]> = [['unit', 'سفلي'], ['wallu', 'علوي']];
  // The clearance is keyed only when a clearance strip is actually on this wall: keying a symbol that is nowhere
  // on the drawing is worse than not keying it at all.
  if (noteOut.some((r) => r.includes('data-kind="window-clearance"'))) keyItems.push(['clear', 'خلوص الشباك']);
  // Appliances have their own tone on this sheet; a colour in the drawing that the key does not name is a colour
  // the workshop has to guess at.
  // Glass is a mark on the drawing, not a tone: it is keyed when a glass panel is actually drawn on this wall.
  if (out.some((r) => r.includes('class="glass"'))) keyItems.push(['glass', 'زجاج']);
  // Same predicate the drawing uses, so the key names the tone exactly when the tone is on the sheet.
  if (spans.some((sp) => sp.kind === 'unit') && p.units.some((u) => u.shape === 'straight' && u.wall === wall && drawsAsAppliance(u))) keyItems.push(['app', 'جهاز']);
  if (noteOut.some((r) => r.includes('data-kind="corner-void"'))) keyItems.push(['void', 'فراغ ركنة']);
  // Five entries have to stay inside the sheet: a five-item row at the four-item spacing ran past the left edge of
  // the drawing on the wall where his kitchen has an appliance, glass and a corner void at once.
  const keyStep = keyItems.length >= 5 ? 1250 : 1550;
  opt.keyOut?.push(...keyItems);
  // One group, so the page that prints the key in its own heading band can drop this row whole instead of leaving
  // three labels floating over the set-out marks.
  if ((opt.keyBand ?? 'drawing') === 'drawing') {
    out.push('<g data-kind="legend-row">');
    keyItems.forEach(([cls, label], i) => legend(cls, i * keyStep, label));
    out.push('</g>');
  }
  if (pointsOf(p).some((q) => q.wall === wall)) {
    out.push(`<text x="0" y="${y(-1750 - setoutShift).toFixed(1)}" font-size="${60 * fontScale}" fill="#222" data-kind="points-note">م ميه · غ غاز · ك كهربا — الرقمين: من أول الحيطة / من آخرها</text>`);
  }

  // Levels: one column of datums, so anything on the sheet can be set out vertically without adding anything up
  // in his head. A workshop reads a height off a datum, not out of a chain: the chain gives the width of a piece,
  // the level gives where it stands. Every value here comes from the model - the worktop slab's own top, the
  // opening's sill and head, the elevations the upper units actually stand at - never from a number typed here.
  {
    const marks: Array<{ z: number; label: string }> = [{ z: 0, label: 'الأرضية' }];
    const wt = worktopOf(p).thickness;
    let topOfBase = 0;
    for (const u of p.units) {
      if (u.shape === 'straight' && u.wall === wall && carriesWorktop(u)) topOfBase = Math.max(topOfBase, u.elevation + u.height);
      if (u.shape === 'corner') {
        const prev = (u.vertex - 1 + frames.length) % frames.length;
        if ((u.vertex === wall || prev === wall) && carriesWorktop(u)) topOfBase = Math.max(topOfBase, u.elevation + u.height);
      }
    }
    // The worktop prints both faces: the slab is 30 thick, and a fitter sets the carcass to the underside and the
    // finished height to the top. One number for a slab is half a number.
    if (topOfBase > 0) {
      marks.push({ z: topOfBase, label: 'قاع سطح العمل' });
      marks.push({ z: topOfBase + wt, label: 'سطح العمل' });
    }
    // The plinth's own top: the level the base fronts start at, which is what a base is set out from.
    let plinthTop = 0;
    for (const u of p.units) {
      if (u.shape === 'straight' && u.wall === wall) plinthTop = Math.max(plinthTop, plinthHeight(u));
      if (u.shape === 'corner' && (u.vertex === wall || (u.vertex - 1 + frames.length) % frames.length === wall)) plinthTop = Math.max(plinthTop, plinthHeight(u));
    }
    // Where the base fronts start. A unit with its own plinth says so; otherwise the kick space is the gap under
    // the lowest base unit, and its top is that unit's elevation - the level a fitter sets the base fronts from.
    if (plinthTop === 0) {
      const bases = p.units.filter((u) => u.shape === 'straight' && u.wall === wall && layerOf(u) === 'floor').map((u) => u.elevation).filter((e) => e > 0);
      if (bases.length) plinthTop = Math.min(...bases);
    }
    if (plinthTop > 0) marks.push({ z: plinthTop, label: 'البليتة' });
    for (const o of wallOpens) {
      if (o.sill > 0) marks.push({ z: o.sill, label: o.kind === 'door' ? 'قاع الباب' : 'قاع الشباك' });
      marks.push({ z: o.head, label: o.kind === 'door' ? 'عتب الباب' : 'عتب الشباك' });
    }
    const tiers = [...new Set(p.units.filter((u) => u.shape === 'straight' && u.wall === wall && layerOf(u) === 'wall')
      .map((u) => (u as StraightUnit).elevation))].sort((a, b) => a - b);
    // An upper row prints its bottom and its top: 2300 alone says where it starts, not how tall it is.
    // A row is named by its own elevation, the same name the dimension chain uses: «قاع علوي 1500» and
    // «قمة علوي 2300» are two different rows, and «قمة العلوي» alone says neither which row nor which height.
    for (const t of tiers) {
      marks.push({ z: t, label: `قاع علوي (${fmtMm(t)})` });
      const tops = p.units.filter((u) => u.shape === 'straight' && u.wall === wall && layerOf(u) === 'wall' && (u as StraightUnit).elevation === t)
        .map((u) => u.elevation + u.height);
      if (tops.length) marks.push({ z: Math.max(...tops), label: `قمة علوي (${fmtMm(t)})` });
    }
    for (const v of voidMarks) marks.push(v);
    marks.push({ z: H, label: 'السقف' });
    // One row per mark, stacked up the column on a fixed pitch: a level whose true height is closer than one row
    // to the row below gets its own row with a leader back to its triangle. Merging the names at one height made
    // captions three names long and unreadable on paper; a row each keeps every caption to one short phrase.
    // The same height often carries two names (a row's top is the next row's bottom). Two short names share a
    // row; anything longer gets a row each, because a three-name caption is not read on paper.
    // One row per number. Two things standing on the same level share that level's row - «قمة علوي 1500 ·
    // قاع علوي 2300» - because the fitter reads a level, gets one line, and moves on. The column must read top to
    // bottom without stopping; splitting a level over two rows is what made him stop.
    const byZ = new Map<number, string[]>();
    for (const m of marks) byZ.set(m.z, [...new Set([...(byZ.get(m.z) ?? []), m.label])]);
    const marksList: Array<{ z: number; label: string }> = [...byZ.entries()].map(([z, labels]) => ({ z, label: labels.join(' · ') }));
    const marksSorted = marksList.sort((a, b) => a.z - b.z);
    // The datums stand on the wall's own edge, and the NAMES sit in one strip under the drawing.
    //
    // They used to be a vertical column beside the wall, with a caption beside every datum: on a 3600 wall that column
    // made the page's ink 11309 units wide against a 3600 unit wall, so the whole sheet was fitted to the column and
    // every wall printed one scale step smaller than the paper allowed (measured: 1:50 where 1:40 fits). A level is a
    // height, and a height is read off a strip as well as out of a column - and the strip costs the page 150 units of
    // height instead of 4000 units of width.
    const colX = L + 1250;
    // One printed line per level: the value and its name on the same row, so nine levels still fit the wall height.
    const rowPitch = 175 * fontScale;
    const rows: Array<{ z: number; rowZ: number; label: string }> = [];
    let prevRow = Number.NEGATIVE_INFINITY;
    for (const m of marksSorted) {
      const rowZ = Math.max(m.z, prevRow + rowPitch);
      rows.push({ z: m.z, rowZ, label: m.label });
      prevRow = rowZ;
    }
    // A stack that runs past the ceiling would print its top rows above the sheet: shift the whole column down
    // so the highest name sits on the ceiling line and every row keeps its pitch.
    const over = rows.length ? rows[rows.length - 1]!.rowZ - H : 0;
    if (over > 0) for (const r of rows) r.rowZ -= over;
    out.push(`<g data-kind="levels">`);
    out.push(`<line x1="${colX}" y1="${y(0)}" x2="${colX}" y2="${y(H)}" stroke="#7c3aed" stroke-width="5"/>`);
    for (const r of rows) {
      // The datum mark: a filled triangle at the true height, whatever row its name ended up on.
      out.push(`<path d="M ${colX - 45} ${y(r.z) - 10} L ${colX + 45} ${y(r.z) - 10} L ${colX} ${y(r.z) + 60} Z" fill="#7c3aed"/>`);
      const tx = colX + 70;
      const ty = y(r.rowZ) + 26;
      if (Math.abs(r.rowZ - r.z) > 1) {
        out.push(`<line x1="${colX + 55}" y1="${y(r.z) + 26}" x2="${tx - 20}" y2="${ty}" stroke="#7c3aed" stroke-width="3"/>`);
      }
      out.push(`<text x="${tx}" y="${ty}" font-size="${66 * fontScale}" fill="#4c1d95" text-anchor="end" direction="ltr" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${esc(`+${fmtMm(r.z)}`)}</text>`);
      const capFs = 58 * fontScale;
      const capW = Math.max(capFs, r.label.length * capFs * 0.66);
      const numW = Math.max(capFs, (`+${fmtMm(r.z)}`).length * 58 * fontScale * 0.66);
      const capX = tx + numW + 70 + capW / 2;
      extraLeft = Math.max(extraLeft, capX + capW / 2 + 80 - (L + pad));
      out.push(`<text x="${capX}" y="${ty}" font-size="${capFs}" fill="#4c1d95" text-anchor="middle" direction="rtl">${esc(r.label)}</text>`);
    }
    out.push('</g>');
  }

  // The total, at the very bottom of the sheet with nothing on its row: a total printed against the row above it
  // reads as one more number in that row, which is the fault this whole change is about. Double rule above it, a
  // clear band around it, and the word in front so it cannot be taken for a piece of the chain.
  {
    const totalY = -560;
    out.push(`<line x1="0" y1="${y(totalY - 90).toFixed(1)}" x2="${L.toFixed(1)}" y2="${y(totalY - 90).toFixed(1)}" stroke="#1565C0" stroke-width="10"/>`);
    out.push(`<line x1="0" y1="${y(totalY - 130).toFixed(1)}" x2="${L.toFixed(1)}" y2="${y(totalY - 130).toFixed(1)}" stroke="#1565C0" stroke-width="4"/>`);
    out.push(`<text x="${(L / 2).toFixed(1)}" y="${y(totalY).toFixed(1)}" font-size="${96 * fontScale}" font-weight="700" fill="#0b3d91" text-anchor="middle" direction="rtl" data-kind="chain-total">${esc(`الإجمالي ${fmtMm(L)} مم`)}</text>`);
  }
  // Which way the reader is facing, on every sheet: the elevation is an inside view, so a run that sits on
  // the right of the plan comes to the left here. A drawing that needs the reader to work that out has
  // already failed him once.
  // The title block: the part of the sheet a workshop keeps on file. Project, wall, revision, the worktop,
  // and the finishes with the code a fitter orders by — none of it was on the page before, so a sheet that
  // left the app could not be filed or reordered against. Emitted outside the mirrored drawing group, so it
  // reads left to right in the sheet's own coordinates.
  const titleLines: string[] = [];
  let titleRows = 0;
  {
    const rev = p.revision && p.revision.trim() ? p.revision.trim() : '';
    const fin = finishesOf(p);
    const wt = worktopOf(p);
    // Two sheets of the same kitchen for two clients are indistinguishable without these two lines, and a
    // workshop holding yesterday's print has no way to know it is stale.
    const today = opt.date ?? new Date();
    const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const rows: Array<[string, string]> = [['المشروع', p.name || '—']];
    // The room's own size, taken from the room and not from the project name: a project called «Kitchen» left the
    // sheet with no room size at all, and the workshop had to add the two walls up. A rectangular room is two
    // numbers; any other shape keeps its size per wall, where it is already printed.
    const roomFrames = wallFrames(p.room);
    if (roomFrames.length === 4 && roomFrames[0] && roomFrames[1]) {
      // The room's size in the order the ROOM gives it: width along the first wall, then the second. It was printed
      // the other way round on every sheet — «٣٠٠٠×٣٦٠٠» on a room that is ٣٦٠٠×٣٠٠٠ — and a workshop reading a size
      // backwards builds a room backwards.
      // Model order, not longest-first: the room is `first × second` — the width along the first wall, then the
      // length along the second. Sorting the pair by size printed the right numbers for one room and the wrong ones
      // for the next: a 3000 wide by 3600 deep room came out «3600×3000».
      const [first, second] = roomFrames;
      // The pair is one isolate, not two numbers with a mark round the ×: inside a right-to-left line the two runs
      // swapped on the paper and the sheet printed the room back to front.
      rows.push(['الأوضة', `${fmtMm(first.length)}×${fmtMm(second.length)} مم`]);
    }
    rows.push(
      ['العميل', p.client && p.client.trim() ? p.client.trim() : '—'],
      ['التاريخ', stamp],
      ['الحيطة', `${wallLabel(p, wall)} · طول ${fmtMm(L)} مم · ارتفاع ${fmtMm(H)} مم`],
    );
    // A revision nobody wrote prints nothing: the old default «أ» read as a bare bar after the colon.
    if (rev) rows.push(['مراجعة', rev]);
    rows.push(
      ['لوحة', `${wall + 1} من ${p.room.length}`],
      ['الرخام', `${fmtMm(wt.thickness)} مم · بروز ${fmtMm(wt.frontOverhang)} مم`],
      ['الخامة — سفلي', `${fin.base.name} · ${ltr(fin.base.colour.toUpperCase())} · ${fin.base.face === 'glass' ? 'زجاج' : 'بانل'}`],
      ['الخامة — علوي', `${fin.wall.name} · ${ltr(fin.wall.colour.toUpperCase())} · ${fin.wall.face === 'glass' ? 'زجاج' : 'بانل'}`],
    );
    titleRows = rows.length;
    titleLines.push(`<g data-kind="title-block">`);
    rows.forEach(([label, value], i) => {
      const yb = H - 200 - i * 190;
      // A colour code is one Latin run with a leading hash. Left bare in an Arabic line the bidi algorithm treated the
      // hash as neutral and moved it to the end: «#A0A6AA» printed «AA0A6#». An isolate (U+2066 … U+2069) keeps the
      // code whole and in its own order inside the right-to-left line.
      // The block is Arabic, so the line runs right to left; a pair of numbers around × is one LTR run and is
      // kept in model order by an LRM on each side of the ×. Without them «مطبخ 4100×3600» printed «3600×4100».
      // One isolate per Latin run, and a size is one run: `bidi` is the one place that rule lives.
      const ordered = bidi(value);
      titleLines.push(`<text x="${(L + 2700).toFixed(1)}" y="${(H - yb).toFixed(1)}" font-size="${72 * fontScale}" fill="#222" text-anchor="start" direction="rtl">${esc(`${label}: ${ordered}`)}</text>`);
    });
    titleLines.push('</g>');
  }
  const facing: [string, string] = [
    // One number for one wall, and it counts from one: the sheet printed the model index, so a client's paper said
    // «حيطة 0». The number is the sheet's own and the identity beside it is what a person actually points at.
    `${wallLabel(p, wall)} · بتبص عليها من جوّه الأوضة · أول الحيطة على يمينك وآخرها على شمالك`,
    'اللي في المسقط على يمين الحيطة بيظهر هنا على شمالها',
  ];
  let vbBottom = H + pad;
  /** Where the unit table finished, so the cut list can stand under it instead of on top of it. */
  let tableEnd = 0;
  if (schedule.length) {
    // The table reads in the same order as the numbers on the drawing: the rows used to come out in the order the
    // units happened to be drawn (base run, then uppers), so the column started at 3 and jumped back to 1. A row
    // that carries a number sorts by it, and a row that does not (a separator, an opening) stays with the unit it
    // follows.
    {
      const keyed = schedule.map((e) => {
        const m = /^(\d+)\) /.exec(e);
        return { e, k: m ? Number(m[1]) : null as number | null };
      });
      let last = 0;
      for (const x of keyed) {
        if (x.k !== null) last = x.k;
        else x.k = last + 0.5;
      }
      keyed.sort((a, b) => (a.k as number) - (b.k as number));
      schedule.splice(0, schedule.length, ...keyed.map((x) => x.e));
    }
    const cols = Math.max(1,Math.min(3,Math.floor((L+pad*.5)/1750)));
    const colW = Math.max(1200,L/cols);
    const start = H+1500+setoutShift+300;
    // A row is as tall as the text in it: the size is what fits the column, and the pitch comes from that same size.
    // Two numbers — a font here and a row height there — is what printed every row through the next one.
    // The floor `legibleOnPaper` will apply is `TEXT_FLOOR_MM x scale`: laying the table out at that size means the
    // floor has nothing left to raise, and the row pitch is computed from the same number. A table laid out at 72 with
    // a fixed 118 row and then raised to 157 by the floor printed every row through the next one.
    const headSize = 86;
    const sized = schedule.map((entry) => {
      const size = Math.min(72, (colW - 96) / (Math.max(1, entry.length) * 0.57));
      return { entry, size, pitch: rowPitch(size) };
    });
    const rows = Math.ceil(sized.length / cols);
    // The block is as tall as its tallest column, and every column starts under the same heading.
    let colHeight = 0;
    for (let c = 0; c < cols; c += 1) {
      const slice = sized.slice(c * rows, (c + 1) * rows);
      colHeight = Math.max(colHeight, slice.reduce((a, r) => a + r.pitch, 0));
    }
    const blockH = rowPitch(headSize) + colHeight + 60;
    // The sheet has to end below the table, not on its last row: printed at A3 the last row was sliced by the edge.
    vbBottom = Math.max(vbBottom,start + blockH + 520);
    tableEnd = start + blockH + 520;
    const width = Math.max(L,cols*colW);
    out.push(`<g data-kind="elevation-unit-schedule"><rect x="0" y="${start-90}" width="${width}" height="${blockH}" fill="#f6f1e7" stroke="#928878" stroke-width="6"/>`);
    out.push(`<text x="${width/2}" y="${start}" text-anchor="middle" font-size="${headSize}" font-weight="700" fill="#24303a">بيانات الوحدات والفتحات</text>`);
    {
      // Fill a column top to bottom before moving to the next one: the table is read down the right column first,
      // so numbering the rows across the columns made the numbers jump (1, 3, 6, 8 … then 2, 4, 5).
      const colTop = start + rowPitch(headSize);
      for (let c = 0; c < cols; c += 1) {
        let y = colTop;
        let prev = 0;
        for (const r of sized.slice(c * rows, (c + 1) * rows)) {
          // The step is the taller of this row and the one above it: a short row after a tall one was placed by its own
          // height and the tall row's descenders reached into it.
          y += Math.max(prev, r.pitch);
          prev = r.pitch;
          out.push(`<text x="${(c+.5)*colW}" y="${y}" text-anchor="middle" direction="rtl" font-size="${r.size}" fill="#24303a">${esc(r.entry)}</text>`);
        }
      }
    }
    out.push('</g>');
  }

  // The elevation is drawn as the wall seen from OUTSIDE the room, which is the mirror of the plan: the unit that
  // stands at the wall's start (along=0) is at the plan's left and at the elevation's RIGHT, and the page says so in
  // the facing line («اللي في المسقط على يمين الحيطة بيظهر هنا على شمالها»).
  //
  // This comment used to say the opposite - «what he sees standing in the room looking at that wall» - and it was
  // wrong: a person inside the room sees the plan's left on his left, and the drawing puts it on his right. Measured
  // on gate-mirror4-3000x2400 (plan p4: `600 | 2400` with the unit at the left; wall 1: `200 | 800 | 2000` with the
  // window at the left and `2400 | 600` with the unit at the right). The drawing and the facing line agree with each
  // other; only this comment disagreed, and a comment that describes behaviour the code does not have stops the next
  // person from reading the code at all. Which side the owner wants is his call (owner asked, 1 Jan) - until he
  // answers, the drawing stays exactly as it is.
  // The drawing is built in wall coordinates and mirrored inside the svg; each text element is flipped back
  // about its own anchor so the words and numbers stay upright and readable.
  // The note goes at the top of the sheet, above the dimension chains, so it is the first thing read and it
  // cannot fall below the fold on a phone.
  // Above every band of the chain: with three tiers the bands reach up past where the note used to sit, and the
  // note printed through the numbers of the top band.
  const noteTop = vb.y - 460 - wallSlot;
  facing.forEach((line, i) => {
    out.push(`<text x="${(L / 2).toFixed(1)}" y="${(noteTop + 150 + i * 150).toFixed(1)}" font-size="${58 * fontScale}" fill="#24303a" text-anchor="middle" direction="rtl" data-kind="elevation-facing">${esc(line)}</text>`);
  });

  // The hardware, as one line per item under the unit table: three or four lines, not a schedule. A workshop reads
  // «مفصلة 18» and orders; the full schedule waits until it is known whether he orders from these sheets at all.
  {
    // Brackets are a property of the units on THIS wall, not of the fronts that happened to be drawn: a two-door wall
    // unit hangs on two brackets, and a unit whose front is a fixed panel still hangs on two. Counting fronts gave the
    // owner's kitchen 84 brackets where the practice is two per unit; counting the drawn fronts gave 78, because three
    // wall units drew no front at all. The units are the quantity.
    // A corner unit spans two walls; it is counted on the wall its own number starts from, the same wall `unitRefs`
    // numbers it on, so the two walls do not order four brackets for one cabinet.
    const unitsOnWall = p.units.filter((u) => {
      if ((u.elevation ?? 0) <= 0) return false;
      const first = unitSpans(p.room, u).filter((sp) => sp.wall >= 0).sort((a, b) => a.wall - b.wall)[0];
      return first?.wall === f.index;
    }).length;
    const rows = hardwareRows(hw, unitsOnWall);
    if (rows.length) {
      const start = (tableEnd || H + pad + 300) + 240;
      // Same rule as the unit table: the row is as tall as the text in it, computed from the text.
      const headSize = 82;
      const hwFont = 62;
      const rowH = rowPitch(hwFont);
      const width = Math.max(L, 2400);
      vbBottom = Math.max(vbBottom, start + rowPitch(headSize) + rows.length * rowH + 320);
      tableEnd = start + rowPitch(headSize) + rows.length * rowH + 320;
      out.push(`<g data-kind="hardware"><rect x="0" y="${start - 100}" width="${width}" height="${rowPitch(headSize) + rows.length * rowH + 40}" fill="#eef2f5" stroke="#7c8794" stroke-width="6"/>`);
      out.push(`<text x="${width / 2}" y="${start}" text-anchor="middle" font-size="${headSize}" font-weight="700" fill="#24303a">الهاردوير</text>`);
      rows.forEach((r, i) => {
        const yy = start + rowPitch(headSize) + (i + 1) * rowH - Math.round(rowH * 0.18);
        out.push(`<text x="${width * 0.86}" y="${yy}" text-anchor="middle" direction="rtl" font-size="${hwFont}" fill="#24303a">${esc(r.item)}</text>`);
        out.push(`<text x="${width * 0.55}" y="${yy}" text-anchor="middle" direction="rtl" font-size="${Math.round(hwFont * 0.87)}" fill="#3b4652">${esc(bidi(r.spec))}</text>`);
        out.push(`<text x="${width * 0.18}" y="${yy}" text-anchor="middle" direction="ltr" font-size="${hwFont}" fill="#24303a">${r.count}</text>`);
      });
      out.push('</g>');
    }
  }

  const height = vbBottom - noteTop;
  // The title block sits to the right of the wall, so the sheet is wider than the elevation by its own width.
  const sheetW = vb.w + 2700;
  // What this sheet is printed at. Chosen from the standard ladder so the whole thing fits an A3 page.
  let scale = opt.scale ?? pickScale(sheetW + extraLeft, height);

  /**
   * The profile, at 1:2, under the unit table.
   *
   * An elevation shows a leaf's face and cannot say what it is made of: 50 mm of bar is 50 mm whether it is aluminium
   * or MDF. The workshop cuts from the section, so the sheet states the profile the leaves were drawn with — the same
   * `ALU_SECTION` `leafSash()` used — at a scale big enough to see a 1.4 mm wall.
   *
   * The detail is drawn in the sheet's own millimetres, so its size has to come from the sheet's scale: at 1:50 one
   * real millimetre prints as 1/50 mm, and the detail needs it at 1/2, so one real millimetre is drawn `scale / 2`
   * sheet millimetres. A fixed multiplier is what printed a first attempt at 1:2.5 while its own label said 1:2, and a
   * printed scale that lies is worse than no detail at all.
   */
  const S = ALU_SECTION;
  const sectionExtra = (sc: number): number => S.depth * (sc / 2) + 760;
  if (!opt.scale) {
    // The section grows the sheet, and a bigger sheet can drop a scale step, which makes the section bigger. Three
    // passes settle it: the ladder is coarse, so this lands on a fixed point rather than oscillating.
    for (let i = 0; i < 3; i += 1) {
      const next = pickScale(sheetW + extraLeft, height + sectionExtra(scale));
      if (next === scale) break;
      scale = next;
    }
  }
  {
    const K = scale / 2;                 // sheet millimetres per real millimetre: 1:2
    const W = S.bar * K, D = S.depth * K, wall = S.wall * K, lip = S.rebate * K;
    const gH = S.grip.height * K, gD = S.grip.depth * K;
    const x0 = 200;
    const y0 = height + noteTop + 320;   // raw svg y, below everything the page already carries
    const fs = (mm: number): number => mm * scale;   // a caption `mm` millimetres tall on the paper
    const R = (x: number, yy: number, w: number, h: number, fill: string, stroke = '#1f2933', sw = 4, extra = '') =>
      `<rect x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;
    const L1 = (xa: number, ya: number, xb: number, yb2: number) =>
      `<line x1="${xa.toFixed(1)}" y1="${ya.toFixed(1)}" x2="${xb.toFixed(1)}" y2="${yb2.toFixed(1)}" stroke="#1565C0" stroke-width="${Math.max(2, scale / 12).toFixed(1)}"/>`;
    const T = (x: number, yy: number, str: string, mm = 2.4, dir = 'ltr', fill = '#1565C0') =>
      `<text x="${x.toFixed(1)}" y="${yy.toFixed(1)}" font-size="${fs(mm).toFixed(1)}" fill="${fill}" text-anchor="middle" direction="${dir}" data-kind="alu-section-text">${esc(str)}</text>`;
    // The section is collected apart from the drawing: the elevation body is mirrored (along=0 is on his right as he
    // stands in the room), and a section has no such side. Inside the mirror the face landed on the right and every
    // dimension with it, so the detail is emitted outside the mirrored group and reads the way it is drawn.
    // The section's scale is a property of the view, not a sentence written next to it: it is drawn at 1:2 on the
    // sheet, so the page frame prints 1:2 beside it whatever scale the page itself ends up at. The old text said 1:2
    // and the frame's text rewrite turned it into the page's own scale, so the sheet showed a 1:2 drawing labelled 1:60.
    secOut.push(`<g data-kind="alu-section" data-view-scale="2" data-view-name="قطاع الضلفة" data-view-at="${(x0 + W / 2).toFixed(1)},${(y0 - fs(7.5)).toFixed(1)}">`);
    // The bar in section: face on the left, depth to the right. The wall is the inner outline, the rebate is the lip
    // that holds the pane, and the grip is the groove cut into the face.
    secOut.push(R(x0, y0, W, D, '#E7EAEC'));
    secOut.push(R(x0 + wall, y0 + wall, W - wall * 2, D - wall * 2, '#FBF9F5', '#1f2933', 3));
    secOut.push(R(x0 + W - lip, y0 + wall, lip, D - wall * 2, '#CFE8F5', '#1565C0', 3));
    secOut.push(R(x0, y0 + D / 2 - gH / 2, gD, gH, '#6b7280', '#1f2933', 3));
    // Each dimension beside the thing it measures.
    // face width, under the profile
    secOut.push(L1(x0, y0 + D + 120, x0 + W, y0 + D + 120));
    secOut.push(T(x0 + W / 2, y0 + D + 120 + fs(3.4), fmtMm(S.bar)));
    // depth, beside the profile on the depth side
    secOut.push(L1(x0 + W + 130, y0, x0 + W + 130, y0 + D));
    secOut.push(T(x0 + W + 130 + fs(2.8), y0 + D / 2 + fs(1), fmtMm(S.depth)));
    // the rebate, above the lip it holds the pane in
    secOut.push(T(x0 + W - lip / 2, y0 - fs(1.6), fmtMm(S.rebate), 2.2));
    // the profile's own wall, above the outline it belongs to
    secOut.push(T(x0 + wall / 2, y0 - fs(1.6), fmtMm(S.wall), 2.0));
    // the grip groove: its height and its depth, beside the notch they measure
    secOut.push(T(x0 - fs(2.2), y0 + D / 2 - gH / 2 - fs(0.6), fmtMm(S.grip.height), 2.0));
    secOut.push(T(x0 - fs(2.2), y0 + D / 2 + gH / 2 + fs(2.6), fmtMm(S.grip.depth), 2.0));
    secOut.push(T(x0 - fs(9), y0 + D / 2 + fs(1.2), 'مجرى قبض', 2.6, 'rtl', '#24303a'));
    secOut.push(`</g>`);
    vbBottom = y0 + D + 420;
  }

  // A column is structure, and the elevation is the page the workshop cuts from: a column that is on the plan and on
  // no elevation is a column the fitter meets for the first time on site. It is drawn full height, in the same hatch
  // the plan gives it, over the cabinets it stands in front of - which is what the run actually looks like.
  for (const c of columnsOf(p)) {
    const hw = Math.abs(c.w) / 2, hd = Math.abs(c.d) / 2;
    const ang = ((c.rot ?? 0) * Math.PI) / 180, cos = Math.cos(ang), sin = Math.sin(ang);
    const pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([dx, dy]) => ({
      x: c.x + dx! * cos - dy! * sin,
      y: c.y + dx! * sin + dy! * cos,
    }));
    const along = pts.map((q) => (q.x - f.a.x) * f.u.x + (q.y - f.a.y) * f.u.y);
    const depth = pts.map((q) => (q.x - f.a.x) * f.n.x + (q.y - f.a.y) * f.n.y);
    // Only a column that STANDS ON this wall is drawn on it: its nearest face touches the wall face, or the column is
    // set into it. A column in the middle of the room, or one 750 mm off a side wall, belongs to the plan and to no
    // elevation - drawing it on a side view sent the fitter looking for a column that is not there.
    if (Math.min(...depth) > Math.max(1, hd)) continue;
    const from = Math.max(0, Math.min(...along));
    const to = Math.min(L, Math.max(...along));
    if (to - from < 1) continue;
    out.push(rect(from, 0, to - from, H, 'void', `data-kind="column" data-id="${esc(c.id)}"`));
  }
  const height2 = vbBottom - noteTop;
  if (titleRows) {
    titleLines.push(
      // Under the scale, where the sheet says what it is: computed from this wall's own values. A wall whose leaves have
      // no hinge side, or whose cabinets have no handle, says so and names the count; a wall that has everything says it
      // is buildable. It used to be one fixed line on every page — «استرشادي — مش للقص ولا للتنفيذ» — so a finished
      // wall and a wall full of defaults carried the same words, and a reader had no way to tell them apart (owner,
      // 1 Jan: «من ٣٦ صفحة، ٢ بس قابلة للتنفيذ»).
      (() => {
        const st = pageStatus(p, { kind: 'elevation', wall }, { design: false });
        // The count of units is on the page's own footer line, printed by the frame; the drawing says which facts are
        // missing, in the shortest words that still name them.
        const short = st.state === 'ready' ? st.line : `${st.missing.length ? `ناقص: ${st.missing.map((m) => m.label).join(' · ')}` : 'القيم كاملة'}${st.violations.length ? ` · ${st.violations.length} مخالفات تصميم` : ''}`;
        return `<text x="${(L + 2700).toFixed(1)}" y="${(200 + titleRows * 190 + 150).toFixed(1)}" font-size="${62 * fontScale}" fill="${statusColour(st.state)}" text-anchor="start" direction="rtl" data-kind="sheet-band" data-status="${st.state}">${esc(short)}</text>`;
      })(),
    );
  }
  const open = out.shift()!
    .replace(` ${vb.h}" width=`, ` ${height2}" width=`)
    .replace(`height="${vb.h/4}"`, `height="${(height2 / scale).toFixed(1)}mm"`)
    .replace(`viewBox="${vb.x} ${vb.y} `, `viewBox="${vb.x - extraLeft} ${noteTop} `)
    .replace(`viewBox="${vb.x - extraLeft} ${noteTop} ${vb.w} `, `viewBox="${vb.x - extraLeft} ${noteTop} ${sheetW + extraLeft} `)
    .replace(`width="${vb.w/4}"`, `width="${((sheetW + extraLeft) / scale).toFixed(1)}mm" data-scale="${scale}"`);
  const body = out.join('').replace(/<text ([^>]*)>/g, (m: string, attrs: string) => {
    const x = /x="(-?[\d.]+)"/.exec(attrs)?.[1];
    if (x === undefined) return m;
    return `<text ${attrs} transform="translate(${(2 * Number(x)).toFixed(1)} 0) scale(-1 1)">`;
  });
  // The page note is known only after the openings have been walked, and the root tag was written before that: it is
  // attached here, once, where every line has been collected.
  const openWithNote = pageNotes.length
    ? open.replace('font-family=', `data-page-note="${esc(pageNotes.join(' · '))}" font-family=`)
    : open;
  const sheet = `${openWithNote}<g transform="translate(${L.toFixed(1)} 0) scale(-1 1)">${body}</g>${secOut.join('')}${titleLines.join('')}</svg>`;
  return legibleOnPaper(sheet, scale);
}


/**
 * No text on this sheet prints smaller than a workshop can read.
 *
 * The elevation draws in real millimetres and the page prints at `scale`, so a figure written at 120 units is 1.2 mm on a
 * 1:100 sheet and 1.6 mm at 1:75. Thirty pages came back with text between 0.75 and 1.00 mm: technically on the paper,
 * unreadable in a hand. Every font on the finished drawing is lifted to its floor here — 1.6 mm for a label, 2.5 mm for a
 * dimension number, the numbers the owner set. The scale is already known at this point, so there is no second pass.
 */
/**
 * The floors, in millimetres of em on paper.
 *
 * The 600 dpi gate showed that an em is not the ink: this face prints about 0.67 of its em, so the old 1.6 mm floor was
 * 1.07 mm of ink on an elevation — a word a joiner cannot read. The owner's floor is 1.75 mm of printed ink with a
 * 1.90 target; 3.14 mm of em is 2.00 mm of ink, and the dimension figures get 3.36 mm (2.14 mm of ink) because they are
 * the numbers he measures with.
 */
// The floors are set from the ink they print, not from the em: this face puts about 0.60 mm of ink on the paper for
// every millimetre of em, so a 2.8 mm word printed 1.68 mm of ink and the smallest figures came out 1.80. The workshop
// reads a sheet at arm's length; 2.0 mm of ink is the line, and +12% on the em clears it for every kind of page.
/**
 * How tall a line of this face is, in em: measured from the face itself, a 72-unit row's box is 119.1 units, so the
 * line box is 1.65 em. A row's pitch is that box plus air — one number, computed from the font, never typed beside it.
 * The two tables used to be laid out with a fixed 118 and 120 against fonts the paper floor then raised to 157: every
 * row printed through the next one.
 */
export const LINE_BOX = 1.66;
/** A row's pitch from the size of the text in it: the line box and 15% of air. */
export const rowPitch = (fontSize: number): number => Math.round(fontSize * LINE_BOX * 1.15);

export const TEXT_FLOOR_MM = 3.14;
export const DIM_FLOOR_MM = 3.36;

export function legibleOnPaper(svg: string, scale: number): string {
  const floor = (mm: number): number => mm * scale;
  // A table is laid out by its own arithmetic: its type and its rows are one decision, and the floor must not raise one
  // without the other. Raising 72-unit type to 157 on a fixed 118-unit row printed every row through the next one —
  // 73 overlapping pairs in the unit table and 29 in the hardware list on wall 1 of the owner's kitchen. The two tables
  // keep the type they were laid out with; they are dropped from the printed drawing (wallPageSvg) and the page they
  // belong on is a table page of its own, where the type comes from the ink a bench reads.
  const kept: string[] = [];
  const guarded = svg.replace(/<g data-kind="(elevation-unit-schedule|hardware)">[\s\S]*?<\/g>/g, (m) => {
    kept.push(m);
    return `\u0000${kept.length - 1}\u0000`;
  });
  let out = guarded.replace(/font-size="([\d.]+)"/g, (m, v: string) => (Number(v) >= floor(TEXT_FLOOR_MM) ? m : `font-size="${floor(TEXT_FLOOR_MM).toFixed(1)}"`));
  // the dimension figures are styled, not written inline: one rule in the sheet's own style block
  out = out.replace(/\.dim\{fill:#1565C0;font-size:70px\}/, `.dim{fill:#1565C0;font-size:${Math.max(70, floor(DIM_FLOOR_MM)).toFixed(1)}px}`);
  return out.replace(/\u0000(\d+)\u0000/g, (m, i: string) => kept[Number(i)]!);
}

/** Elevations for every wall, in order. */
export function allElevations(p: Project, opt: ElevOptions = {}): string[] {
  return wallFrames(p.room).map((f) => elevationSvg(p, f.index, opt));
}
