import { unitNumbers } from '../core/numbering';
import { unitRefs } from '../core/unitRef';
import { bidi, fmtMm } from '../core/format';
import { add, bbox, centroid, clipPolygonToBox, dot, offsetPolygon, scale, sub, unit as unitVec, type Vec } from '../core/geometry';
import { doorSwingPolygon, hingePoint } from '../core/openings';
import { frameToWorld, wallFrames } from '../core/room';
import { wallLabel } from '../core/wallLabel';
import { columnsOf } from '../model/project';
import type { Project } from '../core/types';
import { plinthPlan, sinkPlan } from './baseDetailsSvg';
import { applianceSymbol, cabinetFrontSymbol, escapeSvg as esc, planAppliance } from './unitSymbols';
import { finishesOf, doorColourFor } from '../core/finish';
import { depthOf, layerOf, unitFootprint, unitSpans } from '../core/units';
import { STONE_JOINT_ANGLE, worktopSlabs } from '../core/worktop';
import { openingEnds } from '../core/openings';
import { pointEnds, pointsOf, pointKindOf, pointAt } from '../core/points';
import { boxesOverlap, labelBox, type Box } from './labelPlace';

/**
 * Plan view as an SVG string. The viewBox is in millimetres, so the drawing is dimensionally true;
 * the same function feeds the on-screen view and the exports.
 * Pure string output (no DOM) so it also runs in tests and workers.
 */
export interface PlanOptions {
  /** Draw wall-layer units (dashed red) */
  showWallUnits?: boolean;
  showDimensions?: boolean;
  showLabels?: boolean;
  /** Multiplies text sizes (screen use on small phones); 1 = print size. */
  fontScale?: number;
  /** Draw the «سفلي / علوي» key inside the drawing. Exports want it; the pannable screen view does not. */
  legend?: boolean;
  /**
   * The wall the user has picked. Drawn as a band along its inner face and named beside it: a plan is read wall by wall,
   * and «الحيطة دي كام؟» had no answer on the screen — the tap cleared the selection instead.
   */
  selectedWall?: number | null;
  /**
   * The print scale of the sheet, as the N of 1:N. Set, the svg states its own width in millimetres and prints the
   * scale on the page, the same contract the elevation keeps. Left out, the drawing is a screen picture sized in
   * pixels and printed at whatever size the paper happens to be.
   */
  scale?: number;
}

const pts = (poly: Vec[]) => poly.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

/**
 * How far a dimension number's centre sits from its own dimension line, in drawing mm at fs = 1.
 * The text is drawn centred on that point (dominant-baseline central), so its body spans 57 to 127 mm from
 * the line: clear of the line itself and of the 45-degree tick at each end instead of struck through. labelCentre() below uses the same
 * number, so the collision check and the drawing can never disagree about where a number is.
 */
const DIM_LABEL_LIFT = 92;
/** One row of chain labels, in drawing mm at fs = 1. The check and the drawing must use the SAME step: they used
 *  96 and 78, so clearRow() proved a label clear at one place and dimension() drew it at another, and two numbers
 *  landed on top of each other on the right-hand chain. */
const DIM_ROW_STEP = 96;

function dimension(a: Vec, b: Vec, offset: Vec, text: string, fs = 1, row = 0, colour = '#1565C0'): string {
  const a2 = add(a, offset);
  const b2 = add(b, offset);
  const d = unitVec(sub(b, a));
  const tick = scale({ x: d.x - d.y, y: d.y + d.x }, 45); // 45-degree architectural tick
  const mid = scale(add(a2, b2), 0.5);
  let angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  if (angle > 90 || angle <= -90) angle += 180;
  const n = unitVec({ x: -d.y, y: d.x });
  const sideSign = offset.x * n.x + offset.y * n.y >= 0 ? 1 : -1;
  // A label too wide for its own segment moves out to a second row and keeps a leader back to its dimension.
  const t = add(mid, scale(n, sideSign * (DIM_LABEL_LIFT + row * DIM_ROW_STEP) * fs));
  const ext = (p: Vec, q: Vec) => {
    const e = scale(unitVec(offset), 40);
    return `<line x1="${(p.x + e.x).toFixed(1)}" y1="${(p.y + e.y).toFixed(1)}" x2="${(q.x + e.x).toFixed(1)}" y2="${(q.y + e.y).toFixed(1)}"/>`;
  };
  return (
    `<g class="dim" stroke="${colour}" stroke-width="5" fill="${colour}" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">` +
    ext(a, a2) +
    ext(b, b2) +
    `<line x1="${a2.x.toFixed(1)}" y1="${a2.y.toFixed(1)}" x2="${b2.x.toFixed(1)}" y2="${b2.y.toFixed(1)}"/>` +
    `<line x1="${(a2.x - tick.x).toFixed(1)}" y1="${(a2.y - tick.y).toFixed(1)}" x2="${(a2.x + tick.x).toFixed(1)}" y2="${(a2.y + tick.y).toFixed(1)}"/>` +
    `<line x1="${(b2.x - tick.x).toFixed(1)}" y1="${(b2.y - tick.y).toFixed(1)}" x2="${(b2.x + tick.x).toFixed(1)}" y2="${(b2.y + tick.y).toFixed(1)}"/>` +
    (row > 0
      ? (() => {
          // The leader stops at the number's near edge instead of running on to its centre, so it never draws
          // a line through the digits it is pointing at.
          const dir = unitVec(sub(t, mid));
          const half = (text.length * 70 * fs * 0.6) / 2 + 15;
          const end = add(t, scale(dir, -half));
          return `<line x1="${mid.x.toFixed(1)}" y1="${mid.y.toFixed(1)}" x2="${end.x.toFixed(1)}" y2="${end.y.toFixed(1)}" stroke-width="3"/>`;
        })()
      : '') +
    `<text x="${t.x.toFixed(1)}" y="${t.y.toFixed(1)}" font-size="${70 * fs}" text-anchor="middle" dominant-baseline="central" stroke="none" transform="rotate(${angle.toFixed(2)} ${t.x.toFixed(1)} ${t.y.toFixed(1)})" class="dimtxt">${esc(text)}</text>` +
    `</g>`
  );
}

/**
 * The point mark's letter and circle, in drawing units at `fontScale` 1.
 *
 * Kept as names rather than literals because the size is a decision, not a constant: the mark printed on the sheet is
 * sized by the page's scale, and this file cannot see that scale from here. Whatever is set here is measured on the
 * shipped page in ink before it is claimed.
 */
const POINT_FS = 34;
/** The circle holds the letter; the white ring is the stroke, not the circle. */
const POINT_R = 34;


/**
 * A dimension line stops before a number and starts again after it.
 *
 * Every sheet in the trade does this, and there is a reason a workshop reads by it: the line and the number are one
 * annotation, and a line drawn through the digits makes «250» read as «2» and «50» — or as nothing at all. Measured on
 * the final page, four of the seventeen remaining collisions were a chain line running through a number: a wall's chain
 * crossing the number of a chain on the wall beside it, and one blue dimension line through two unit numbers.
 *
 * The gap is a little wider than the number on each side, so the ends of the line do not touch the glyphs. The
 * measurement itself does not change: the line is one annotation broken for the reader, not two shorter dimensions.
 */
type DimBox = { x0: number; y0: number; x1: number; y1: number };

/** The box each dimension number really covers, turned by its own rotation. */
function dimLabelBoxes(items: string[]): DimBox[] {
  const boxes: DimBox[] = [];
  for (const item of items) {
    for (const m of item.matchAll(/<text x="(-?[\d.]+)" y="(-?[\d.]+)" font-size="([\d.]+)"[^>]*?(?:transform="rotate\(([-\d.]+)[^"]*\)")?[^>]*class="dimtxt"[^>]*>([^<]*)<\/text>/g)) {
      const x = Number(m[1]), y = Number(m[2]), fs = Number(m[3]), ang = Math.abs(Number(m[4] ?? 0)) % 180;
      const text = m[5] ?? '';
      const w = Math.max(fs * 0.5, text.length * fs * 0.56);
      const h = fs * 0.86;
      const turned = ang > 45 && ang < 135;
      const bw = turned ? h : w, bh = turned ? w : h;
      boxes.push({ x0: x - bw / 2, y0: y - bh / 2, x1: x + bw / 2, y1: y + bh / 2 });
    }
  }
  return boxes;
}

/**
 * How many dimension lines still run through a dimension number.
 *
 * The cut in `breakLinesUnderLabels` is the fix; this is the number that says the fix holds. A line through a number
 * makes «250» read as «2» and «50» — the reader cannot tell which figures belong together, and the sheet goes to the
 * workshop with the wrong measurement on it. Measured before the cut: four on the three fixtures.
 */
export function linesThroughDimensionLabels(svg: string): number {
  const boxes = dimLabelBoxes([svg]);
  if (!boxes.length) return 0;
  let hits = 0;
  for (const g of svg.matchAll(/<g class="dim"[^>]*>([\s\S]*?)<\/g>/g)) {
    for (const m of g[1]!.matchAll(/<line x1="(-?[\d.]+)" y1="(-?[\d.]+)" x2="(-?[\d.]+)" y2="(-?[\d.]+)"\/>/g)) {
      const x1 = Number(m[1]), y1 = Number(m[2]), x2 = Number(m[3]), y2 = Number(m[4]);
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 1) continue;
      for (let i = 1; i < 60; i++) {
        const t = i / 60;
        const qx = x1 + (x2 - x1) * t, qy = y1 + (y2 - y1) * t;
        if (boxes.some((b) => qx > b.x0 && qx < b.x1 && qy > b.y0 && qy < b.y1)) { hits += 1; break; }
      }
    }
  }
  return hits;
}

function breakLinesUnderLabels(items: string[]): string[] {
  const boxes = dimLabelBoxes(items);
  if (!boxes.length) return items;
  return items.map((item) => {
    if (!item.includes('class="dim"')) return item;
    return item.replace(/<line x1="(-?[\d.]+)" y1="(-?[\d.]+)" x2="(-?[\d.]+)" y2="(-?[\d.]+)"\/>/g, (whole, ax: string, ay: string, bx: string, by: string) => {
      const x1 = Number(ax), y1 = Number(ay), x2 = Number(bx), y2 = Number(by);
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 1) return whole;
      const dx = (x2 - x1) / len, dy = (y2 - y1) / len;
      const cuts: Array<[number, number]> = [];
      for (const b of boxes) {
        // the parameter range where the line is inside the box
        let t0 = 0, t1 = len, ok = true;
        for (const [p0, d0, lo, hi] of [[x1, dx, b.x0, b.x1], [y1, dy, b.y0, b.y1]] as Array<[number, number, number, number]>) {
          if (Math.abs(d0) < 1e-9) { if (p0 < lo || p0 > hi) { ok = false; break; } continue; }
          const ta = (lo - p0) / d0, tb = (hi - p0) / d0;
          t0 = Math.max(t0, Math.min(ta, tb));
          t1 = Math.min(t1, Math.max(ta, tb));
        }
        if (!ok || t1 <= t0) continue;
        const gap = Math.max(20, Math.min(60, (b.y1 - b.y0) * 0.6));
        cuts.push([Math.max(0, t0 - gap), Math.min(len, t1 + gap)]);
      }
      if (!cuts.length) return whole;
      cuts.sort((a, b2) => a[0] - b2[0]);
      const keep: Array<[number, number]> = [];
      let at = 0;
      for (const [c0, c1] of cuts) {
        if (c0 > at) keep.push([at, c0]);
        at = Math.max(at, c1);
      }
      if (at < len) keep.push([at, len]);
      return keep
        .filter(([k0, k1]) => k1 - k0 > 12)
        .map(([k0, k1]) => `<line x1="${(x1 + dx * k0).toFixed(1)}" y1="${(y1 + dy * k0).toFixed(1)}" x2="${(x1 + dx * k1).toFixed(1)}" y2="${(y1 + dy * k1).toFixed(1)}"/>`)
        .join('');
    });
  });
}

/**
 * The badges that found no clear spot on the page they were placed on.
 *
 * A badge that cannot clear the ink around it is placed where it is and named here. A number that disappears silently is
 * worse than a number printed over a line — the workshop cannot know what is missing, and a plan that quietly drops a
 * unit is a plan that gets built without it. (Owner's rule: «الصفر أو قايمة مكتوبة».)
 */
export const lastCrowdedBadges: Array<{ page: string; id: string; why: string }> = [];

/**
 * Where a wall's number stands when no gap between the cabinets is wide enough for it.
 *
 * A ring needs a spot on its wall with nothing on it; on a wall lined end to end there is none, so the ring steps past
 * the deepest cabinet and prints in the open room beyond it. The rule is one sentence, and it was one `Math.max` inside
 * the search: `Math.max(off, ...depths)`. That is right for the numbers this call sees — `off` is always a positive
 * distance into the room — but it reads as a clamp in both directions, and a `Math.max` over a negative start returns
 * the NEARER of the two, which is the opposite of what the name and the comment promised. Written out, the direction is
 * the function, and a test can hold it.
 */
export function wallRingFallback(startOff: number, runDepths: number[], r: number): number {
  const deepest = runDepths.length ? Math.max(...runDepths) : 0;
  return Math.max(startOff, deepest + r + 90);
}

export function planSvg(p: Project, opt: PlanOptions = {}): string {
  const { showWallUnits = true, showDimensions = true, showLabels = true, fontScale = 1 } = opt;
  const frames = wallFrames(p.room);
  const t = p.wallThickness;
  const outer = offsetPolygon(p.room, -t);
  const box = bbox(outer);
  // One row of numbers outside the wall and one inside it: the overall length and the chain of units. The openings
  // used to add a band each, and the plan carried four rows on the top wall and four on the bottom — half the sheet
  // spent on numbers that the wall elevation already prints with the sill and head heights beside them.
  const pad = showDimensions ? 1100 : 300;
  const vb = {
    x: box.minX - pad,
    y: box.minY - pad,
    w: box.maxX - box.minX + pad * 2,
    h: box.maxY - box.minY + pad * 2,
  };

  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" width="${vb.w / 4}" height="${vb.h / 4}" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif">`,
  );
  out.push(
    `<defs><pattern id="hatch" width="60" height="60" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="60" stroke="#6b6b6b" stroke-width="7"/></pattern>` +
      `<pattern id="ghostHatch" width="90" height="90" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="90" stroke="#7A7164" stroke-width="7" stroke-opacity="0.5"/></pattern></defs>`,
  );
  out.push(`<rect data-kind="paper" x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" fill="#ffffff"/>`);

  // Floor and walls (wall body = outer polygon minus clear interior, even-odd).
  out.push(`<polygon points="${pts(p.room)}" fill="#FBF9F5"/>`);
  // The picked wall, under everything else: a band along its inner face, in the accent the app uses for a selection.
  // It goes down before the walls and the units so nothing is hidden by it - a highlight that covers the cabinets is a
  // highlight that hides the answer to the question it was asked for.
  // The wall's name is emitted after the wall itself. It used to go down with the highlight, under the hatch of the
  // wall body, so the picked wall was shaded and nameless: the answer was painted over by the wall it named.
  let wallName: { mid: { x: number; y: number } } | null = null;
  if (opt.selectedWall !== undefined && opt.selectedWall !== null) {
    const sel = frames[opt.selectedWall];
    if (sel) {
      const a = { x: sel.a.x + sel.n.x * 90, y: sel.a.y + sel.n.y * 90 };
      const b = { x: sel.a.x + sel.u.x * sel.length + sel.n.x * 90, y: sel.a.y + sel.u.y * sel.length + sel.n.y * 90 };
      out.push(
        `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#c8780a" stroke-width="${70 * fontScale}" stroke-opacity="0.35" stroke-linecap="round" data-kind="wall-highlight" data-wall="${opt.selectedWall}"/>`,
      );
      wallName = { mid: { x: (a.x + b.x) / 2 + sel.n.x * 320, y: (a.y + b.y) / 2 + sel.n.y * 320 } };
    }
  }
  out.push(
    `<path d="M${pts(outer).replace(/ /g, ' L')} Z M${pts(p.room).replace(/ /g, ' L')} Z" fill="url(#hatch)" fill-rule="evenodd" stroke="#222" stroke-width="12"/>`,
  );
  if (wallName && opt.selectedWall !== undefined && opt.selectedWall !== null) {
    out.push(
      `<text x="${wallName.mid.x.toFixed(1)}" y="${wallName.mid.y.toFixed(1)}" font-size="${110 * fontScale}" text-anchor="middle" fill="#8a4b06" stroke="#ffffff" stroke-width="${14 * fontScale}" paint-order="stroke" data-kind="wall-name" data-wall="${opt.selectedWall}">${esc(wallLabel(p, opt.selectedWall))}</text>`,
    );
  }

  // Openings cut the wall.
  for (const o of p.openings) {
    const f = frames[o.wall];
    if (!f) continue;
    const e = 6; // overshoot so the cut is clean
    const cut = [
      frameToWorld(f, o.along, e),
      frameToWorld(f, o.along + o.width, e),
      frameToWorld(f, o.along + o.width, -t - e),
      frameToWorld(f, o.along, -t - e),
    ];
    out.push(`<polygon points="${pts(cut)}" fill="#ffffff"/>`);
    if (o.kind === 'window') {
      for (const y of [0, -t / 2, -t]) {
        const a = frameToWorld(f, o.along, y);
        const b = frameToWorld(f, o.along + o.width, y);
        out.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#1565C0" stroke-width="6"/>`);
      }
    } else {
      const swing = doorSwingPolygon(p.room, o);
      if (swing) {
        const h = hingePoint(p.room, o);
        const leaf = swing[swing.length - 1]!;
        const arc = swing.slice(1);
        out.push(`<line x1="${h.x}" y1="${h.y}" x2="${leaf.x}" y2="${leaf.y}" stroke="#222" stroke-width="10"/>`);
        out.push(`<polyline points="${pts(arc)}" fill="none" stroke="#555" stroke-width="5" stroke-dasharray="40 30"/>`);
      }
    }
  }

  // Two categories, readable at a glance: bases darker with a solid edge, uppers lighter with a dashed edge.
  // Same function draws the screen and the export, so the two never disagree.
  const labelPass: Array<() => void> = [];
  // Wall units' badges are placed after the floor units' ones, so they can see where those landed and step out of the
  // way: a wall unit stands over the base run beneath it, and a badge at its own middle landed on the base badge.
  const wallLabelPass: Array<() => void> = [];
  const frontPass: string[] = [], symbolPass: string[] = [];
  const unitsOrdered = [...p.units].sort((a, b) => Number(layerOf(a) === 'wall') - Number(layerOf(b) === 'wall'));
  // One numbering for the whole kitchen, computed once: the plan, the elevation and the unit table print the same
  // number for the same unit, and a badge drawn twice from two calls is a badge that can disagree with itself.
  const numbers = unitNumbers(p);
  // The code the plan, the elevation and the tables call the unit by, on the badge itself. Without it a badge is a
  // number in a circle that only the app can place: a checker reading the sheet cannot say which cabinet «7» is, and
  // the same figure can sit over a neighbouring unit's body without anyone able to prove it.
  const refs = unitRefs(p);
  const finishes = finishesOf(p);
  for (const u of unitsOrdered) {
    const fp = unitFootprint(p.room, u);
    const wallLayer = layerOf(u) === 'wall';
    if (wallLayer && !showWallUnits) continue;
    if (wallLayer) {
      out.push(`<polygon points="${pts(fp)}" fill="${finishes.wall.colour}" stroke="#B4552A" stroke-width="6" stroke-dasharray="34 22" data-kind="unit" data-id="${esc(u.id)}"/>`);
    } else {
      // A 20 mm spacer is part of the run, not a dark block in it: the cabinet colour with its own outline, so the
      // line is read as a joint between two units instead of a hole the plan does not explain.
    const fill = u.category === 'appliance' ? '#B9C2C9' : u.category === 'tall' ? '#A9B6BF'
      : (u.colour ?? doorColourFor(finishes, layerOf(u)));
      out.push(`<polygon points="${pts(fp)}" fill="${fill}" stroke="#1f2933" stroke-width="9" data-kind="unit" data-id="${esc(u.id)}"/>`);
    }
    const appliance = planAppliance(u);
    const sink = sinkPlan(p,u);
    if (sink) symbolPass.push(sink);
    else if (appliance) symbolPass.push(applianceSymbol(u, appliance, frames));
    // A 20 mm spacer has no front, no leaf and no carcass: it is a board between two cabinets. Drawn with a cabinet's
    // front symbol it carried a front line the workshop reads as a door — and while the spacer was a dark block that
    // line was hidden under it. Once the block took the units' own colour the line showed as a gap under the worktop
    // edge. The geometry never moved; what was covering it did.
    else if (!u.panel) frontPass.push(cabinetFrontSymbol(u, frames, p.room));
    symbolPass.push(plinthPlan(p,u));
    // Wall units carry a badge too. They are drawn on the plan already — dashed, so nobody reads them as a base — and
    // they had no number at all: 31 of the 44 units were on the sheet and the workshop could not name one of them. The
    // badge is drawn hollow and dashed, the same way their body is, so the two layers stay tellable apart at a glance.
    if (showLabels) {
      (wallLayer ? wallLabelPass : labelPass).push(() => {
      const c = centroid(fp);
      const span = unitSpans(p.room, u)[0];
      const w = span ? span.to - span.from : (u as { width?: number }).width ?? 600;
      const size = (u.shape === 'corner' ? 34 : w >= 500 ? 58 : 40) * fontScale;
      const spin = u.shape === 'free' && u.rot ? ` transform="rotate(${u.rot} ${c.x.toFixed(1)} ${c.y.toFixed(1)})"` : '';
      // «شيل كل ٢٠ و٦٠ و١٠٠ من المسقط»: a 20 mm spacer carried a leader into the room and its width printed at the
      // end of it, and those were the texts that kept landing on each other. Page 35's spacer table already carries
      // the position, thickness, height and depth of every one of them, so the plan says nothing about a spacer at
      // all: no label, no leader.
      if (u.panel) return;
      // A wall unit is drawn ON TOP of the base run under it, so a badge at its own middle lands on the base unit's
      // badge — measured on the owner's kitchen, ten pairs overlapped, two of them exactly on top of each other
      // (24/25 at d = 0). It stands in front of its own body on a leader instead, at a depth no base badge reaches,
      // and it is drawn whatever its width: the number is how the workshop calls the unit, and a 300 mm upper with no
      // number is a unit the plan cannot name.
      if (wallLayer) {
        // Only a straight unit has a wall and an `along` to measure from: a corner carries a `vertex` and two legs, and
        // reading `u.wall` on the union is a type error that a corner-less fixture never catches. A corner's badge goes
        // at its own centroid instead, which is inside its body.
        const straight = u.shape === 'straight' ? u : null;
        const f = straight ? frames[straight.wall] : undefined;
        const mid = straight ? straight.along + straight.width / 2 : 0;
        const r = Math.max(46, 26 * fontScale);
        let bx: number, by: number;
        if (f) {
          ({ x: bx, y: by } = frameToWorld(f, mid, depthOf(u) + r + 30));
          // Step out into the room until the badge clears everything already placed: a base unit's badge, or the badge
          // of another wall unit standing at the same place on the same wall (two of them printed exactly on top of
          // each other, d = 0). Six steps of one badge and a gap; past that the drawing is too crowded and the badge
          // stays where the last step put it rather than wandering into the next room.
          // A margin, not just non-intersection: two badges that do not overlap but touch read as one mark with two
          // figures in it. `AIR` of clear paper on every side is what makes two neighbours two badges.
          const AIR = 18;
          const free = (x: number, y: number): boolean => !roomLabels.some((b) => x - r - AIR < b.x1 && x + r + AIR > b.x0 && y - r - AIR < b.y1 && y + r + AIR > b.y0);
          for (let k = 1; k <= 14 && !free(bx, by); k += 1) {
            ({ x: bx, y: by } = frameToWorld(f, mid, depthOf(u) + r + 30 + k * (2 * r + 14)));
          }
          const edge = frameToWorld(f, mid, depthOf(u));
          out.push(`<line x1="${edge.x.toFixed(1)}" y1="${edge.y.toFixed(1)}" x2="${(edge.x + (bx - edge.x) * 0.5).toFixed(1)}" y2="${(edge.y + (by - edge.y) * 0.5).toFixed(1)}" stroke="#B4552A" stroke-width="3" data-kind="label-leader" data-id="${esc(u.id)}"/>`);
        } else {
          // A corner has no wall frame to step out from, so its badge sits at its centroid — and a centroid that falls
          // outside the L is a badge in the room with nothing tying it to the cabinet. It gets a line to its own body,
          // the same way every other outside badge does.
          const c = centroid(fp);
          bx = c.x; by = c.y;
          let best = fp[0]!, bestD = Infinity;
          for (let i = 0; i < fp.length; i++) {
            const a8 = fp[i]!, b8 = fp[(i + 1) % fp.length]!;
            const dxs = b8.x - a8.x, dys = b8.y - a8.y;
            const l2 = dxs * dxs + dys * dys || 1;
            const tt = Math.max(0, Math.min(1, ((bx - a8.x) * dxs + (by - a8.y) * dys) / l2));
            const qx = a8.x + tt * dxs, qy = a8.y + tt * dys;
            const d = Math.hypot(qx - bx, qy - by);
            if (d < bestD) { bestD = d; best = { x: qx, y: qy }; }
          }
          if (bestD > r) {
            const ddx = bx - best.x, ddy = by - best.y;
            const dd3 = Math.hypot(ddx, ddy) || 1;
            out.push(`<line x1="${best.x.toFixed(1)}" y1="${best.y.toFixed(1)}" x2="${(bx - (ddx / dd3) * (r + 4)).toFixed(1)}" y2="${(by - (ddy / dd3) * (r + 4)).toFixed(1)}" stroke="#B4552A" stroke-width="3" data-kind="label-leader" data-id="${esc(u.id)}"/>`);
          }
        }
        const wallNo = numbers.get(u.id);
        if (wallNo !== undefined) {
          ({ bx, by } = settleBadge(bx, by, r, fp, '', u.id));
          out.push(
            `<g data-kind="unit-badge" data-id="${esc(u.id)}" data-unit="${esc(refs.get(u.id) ?? '')}" data-pts="${pts(fp)}" data-r="${r.toFixed(1)}" data-outside="1" data-layer="wall">` +
              `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${r.toFixed(1)}" fill="#FFFDF6" stroke="#B4552A" stroke-width="${(4 * fontScale).toFixed(1)}" stroke-dasharray="14 10"/>` +
              `<text x="${bx.toFixed(1)}" y="${(by + r * 0.36).toFixed(1)}" font-size="${(r * 1.15).toFixed(1)}" font-weight="700" fill="#7A3A1C" text-anchor="middle" direction="ltr" data-kind="unit-number" data-id="${esc(u.id)}">${wallNo}</text>` +
              `</g>`,
          );
          roomLabels.push({ x0: bx - r, y0: by - r, x1: bx + r, y1: by + r });
        }
        return;
      }
      // No guard on the unit's width here. This line used to read «no room for a name: better none than a cut one» and
      // returned — back when the plan printed NAMES. Names are gone; the badge is the number, and the number was being
      // killed with the name: a 250 mm base got no badge at all, the unit table printed its row, and a workshop holding
      // the two had a unit with a number and a plan with no such unit. A missing number is worse than a tight one,
      // because a tight one can be read and a missing one cannot be noticed. The badge moves out and takes a leader.
      const halo = `stroke="#ffffff" stroke-width="${(size * 0.22).toFixed(1)}" paint-order="stroke" stroke-linejoin="round"`;
      // A corner's name carries its own sizes; inside the bend only the short name fits.
      const label = u.shape === 'corner' ? u.name.split(' ')[0]! : u.name;
      // A corner's centroid sits in the bend, against the wall; step it into the open room so the
      // word lands on its own body and not across the next unit.
      let tx = c.x, ty = c.y;
      let leaderFrom: { x: number; y: number } | null = null;
      if (u.shape === 'corner') {
        const rc = centroid(p.room);
        // The bend of a corner is full: the carousel, its baskets, the post. Nudged 1.8 em in, the name landed on the
        // tray's circle and there is no third place inside the unit to try. It goes outside on a leader, the way a
        // 20 mm spacer's width already does, instead of being squeezed onto a symbol.
        const anchor = fp.reduce((best, q) => (Math.hypot(q.x - rc.x, q.y - rc.y) < Math.hypot(best.x - rc.x, best.y - rc.y) ? q : best), fp[0]!);
        const ax = rc.x - anchor.x, ay = rc.y - anchor.y;
        const ad = Math.hypot(ax, ay) || 1;
        tx = anchor.x + (ax / ad) * size * 1.1;
        ty = anchor.y + (ay / ad) * size * 1.1;
        leaderFrom = { x: anchor.x, y: anchor.y };
      }
      // A straight unit's name sits toward the BACK of its own body, clear of the front symbol — the door line, the
      // drawer line, the sink's bowl. At the centroid it landed on the symbol's top edge and the two read as one smudge.
      if (u.shape === 'straight') {
        const f = frames[u.wall];
        if (f) ({ x: tx, y: ty } = frameToWorld(f, u.along + u.width / 2, u.depth * 0.26));
      }
      // Appliance names are secondary to the symbol. Put them by the back edge instead of on the rings — and a sink is
      // the same case: its bowl and tap fill the middle of the unit, and a name written across them is a name nobody
      // reads. A sink unit was not on this list, so «قاعدة ٦٠٠» was printed straight through the bowl.
      if ((appliance && appliance !== 'generic') || sink) {
        if (u.shape === 'straight') {
          const f = frames[u.wall];
          if (f) ({ x: tx, y: ty } = frameToWorld(f, u.along + u.width / 2, u.depth * .16));
        } else if (u.shape === 'free') {
          const a = u.rot * Math.PI / 180;
          tx += Math.sin(a) * u.depth * .34;
          ty -= Math.cos(a) * u.depth * .34;
        }
      }
      const nameSize = appliance && appliance !== 'generic' ? Math.min(size, 67) : size;
      // «الرقم ظاهر على المسقط والواجهة وجدول الوحدات بنفس الرقم»: the number the elevation tags and the table lists is
      // printed on the plan too, in front of the name. It came from one function for the whole kitchen.
      const no = numbers.get(u.id);
      // A name that does not fit its own unit spills over the wall and lands on the dimension chain — two numbers
      // touching, on a drawing a client reads. It shrinks to fit, and below half size it is not drawn at all: an
      // unreadable word is worse than none, and the symbol already says what the unit is.
      const fits = (w - 90) / Math.max(1, label.length * 0.56);
      const fitSize = Math.min(nameSize, fits);
      // «الاسم مكانه جدول الوحدات، وعلى المسقط رقم بس»: the plan carries one numbered badge per unit, drawn the way the
      // elevation tags it, and no names at all. A name was a label looking for a free spot on a drawing that has none —
      // every one of them ended up on a symbol, on the wall hatch, or outside the sheet. The table carries the name and
      // the number in the same row, and the number is what a workshop calls a unit by.
      if (no !== undefined) {
        const r = Math.max(52, 30 * fontScale);
        let bx = tx, by = ty;
        let badgeLeader = '';
        // A unit whose symbol fills it has no room for a badge inside: the sink's bowl, the cooker's rings, the washing
        // machine's drum and the corner's carousel all reach the middle. The badge stands just in front of the unit with
        // a stub of a leader — never across the sheet, which is what a name on a long leader turned into.
        const fullOfSymbol = (appliance && appliance !== 'generic') || !!sink || u.shape === 'corner';
        // A corner's carousel reaches its own middle too, and the badge sat on it: the corner is the one shape whose
        // badge had no way out, because the outside branch only knew a straight unit's wall frame. It now leaves the
        // body toward the room, on the same short leader as the others.
        if (fullOfSymbol && u.shape === 'corner') {
          const cx0 = fp.reduce((m, q) => m + q.x, 0) / fp.length;
          const cy0 = fp.reduce((m, q) => m + q.y, 0) / fp.length;
          const roomC = { x: p.room.reduce((m, q) => m + q.x, 0) / p.room.length, y: p.room.reduce((m, q) => m + q.y, 0) / p.room.length };
          const dx = roomC.x - cx0, dy = roomC.y - cy0;
          const len = Math.hypot(dx, dy) || 1;
          const reach = Math.max(...fp.map((q) => Math.hypot(q.x - cx0, q.y - cy0))) + r + 40;
          const p2 = { x: cx0 + (dx / len) * reach, y: cy0 + (dy / len) * reach };
          bx = p2.x; by = p2.y;
          const cdx = p2.x - cx0, cdy = p2.y - cy0;
          const cd = Math.hypot(cdx, cdy) || 1;
          badgeLeader = `<line x1="${cx0.toFixed(1)}" y1="${cy0.toFixed(1)}" x2="${(p2.x - (cdx / cd) * (r + 4)).toFixed(1)}" y2="${(p2.y - (cdy / cd) * (r + 4)).toFixed(1)}" stroke="#24303a" stroke-width="3" data-kind="label-leader" data-id="${esc(u.id)}"/>`;
        }
        if (fullOfSymbol && u.shape === 'straight' && frames[u.wall]) {
          const f = frames[u.wall]!;
          const along = u.along + u.width / 2;
          const p2 = frameToWorld(f, along, u.depth + r + 30);
          const edge = frameToWorld(f, along, u.depth);
          bx = p2.x; by = p2.y;
          // The line runs from the body's edge to the badge's own edge. It used to stop 45% of the way, which left the
          // badge floating with a stub beside it — the drawing said «this number belongs somewhere near here».
          const ldx = p2.x - edge.x, ldy = p2.y - edge.y;
          const ld = Math.hypot(ldx, ldy) || 1;
          const ex = p2.x - (ldx / ld) * (r + 4), ey = p2.y - (ldy / ld) * (r + 4);
          badgeLeader = `<line x1="${edge.x.toFixed(1)}" y1="${edge.y.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="#24303a" stroke-width="3" data-kind="label-leader" data-id="${esc(u.id)}"/>`;
        }
        // Whatever branch placed it, a badge that ended up outside its own body is tied to it by a line: «either inside
        // the unit, or joined to it» is the rule the sheet can keep (the two layers share their space in plan, so
        // «never over another unit» is not a rule anybody can meet). One check here covers every path that places one.
        if (!badgeLeader) {
          const inside = (() => {
            let c = false;
            for (let i = 0, j = fp.length - 1; i < fp.length; j = i++) {
              const a6 = fp[i]!, b6 = fp[j]!;
              if ((a6.y > by) !== (b6.y > by) && bx < ((b6.x - a6.x) * (by - a6.y)) / (b6.y - a6.y) + a6.x) c = !c;
            }
            return c;
          })();
          if (!inside) {
            let best = fp[0]!, bestD = Infinity;
            for (let i = 0; i < fp.length; i++) {
              const a7 = fp[i]!, b7 = fp[(i + 1) % fp.length]!;
              const dxs = b7.x - a7.x, dys = b7.y - a7.y;
              const l2 = dxs * dxs + dys * dys || 1;
              const tt = Math.max(0, Math.min(1, ((bx - a7.x) * dxs + (by - a7.y) * dys) / l2));
              const qx = a7.x + tt * dxs, qy = a7.y + tt * dys;
              const d = Math.hypot(qx - bx, qy - by);
              if (d < bestD) { bestD = d; best = { x: qx, y: qy }; }
            }
            const ddx = bx - best.x, ddy = by - best.y;
            const dd2 = Math.hypot(ddx, ddy) || 1;
            badgeLeader = `<line x1="${best.x.toFixed(1)}" y1="${best.y.toFixed(1)}" x2="${(bx - (ddx / dd2) * (r + 4)).toFixed(1)}" y2="${(by - (ddy / dd2) * (r + 4)).toFixed(1)}" stroke="#24303a" stroke-width="3" data-kind="label-leader" data-id="${esc(u.id)}"/>`;
          }
        }
        // `badgeLeader` was built here and never printed: the badge stood outside its unit with the line that ties it
        // to the unit in a string nobody pushed. Measured on the 2400 fixture: 3 badges outside their own body with no
        // leader, and 13 on the owner's — every one of them a badge this branch had already decided to give a leader.
        const settledMain = settleBadge(bx, by, r, fp, badgeLeader, u.id);
        ({ bx, by, leader: badgeLeader } = settledMain);
        out.push(
          badgeLeader +
          `<g data-kind="unit-badge" data-id="${esc(u.id)}" data-unit="${esc(refs.get(u.id) ?? '')}" data-pts="${pts(fp)}" data-r="${r.toFixed(1)}"${fullOfSymbol ? ' data-outside="1"' : ''}${wallLayer ? ' data-layer="wall"' : ''}${settledMain.settled ? '' : ' data-crowded="1"'}>` +
            (wallLayer
              ? `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${(r + 4 * fontScale).toFixed(1)}" fill="#ffffff"/>` +
                `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${r.toFixed(1)}" fill="#FFFDF6" stroke="#B4552A" stroke-width="${(4 * fontScale).toFixed(1)}" stroke-dasharray="14 10"/>` +
                `<text x="${bx.toFixed(1)}" y="${(by + r * 0.36).toFixed(1)}" font-size="${(r * 1.15).toFixed(1)}" font-weight="700" fill="#7A3A1C" text-anchor="middle" direction="ltr" data-kind="unit-number" data-id="${esc(u.id)}">${no}</text>`
              : `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${(r + 4 * fontScale).toFixed(1)}" fill="#ffffff"/>` +
                `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${r.toFixed(1)}" fill="#24303a" stroke="#ffffff" stroke-width="${(5 * fontScale).toFixed(1)}"/>` +
                `<text x="${bx.toFixed(1)}" y="${(by + r * 0.36).toFixed(1)}" font-size="${(r * 1.15).toFixed(1)}" font-weight="700" fill="#fff" text-anchor="middle" direction="ltr" data-kind="unit-number" data-id="${esc(u.id)}">${no}</text>`) +
            `</g>`,
        );
        roomLabels.push({ x0: bx - r, y0: by - r, x1: bx + r, y1: by + r });
      }
      // The size line only where there is room for it: a small unit or a corner keeps just its name.
      const sizeLine = u.shape === 'straight' ? fmtMm(u.width) : u.shape === 'corner' ? '' : `${fmtMm(u.width)}×${fmtMm(u.depth)}`;
      // The width sits under the name only when the name was drawn at its full size: once the name has shrunk to
      // fit, the number below it landed on top of it.
      // At the phone's scale the plan carries the names and the symbols; the width under every name is the first
      // thing to go, because at 390 px two lines per unit is a smear. The printed sheet (fontScale 2) keeps it.
      const dense = fontScale < 1.6;
      // A wall unit's width is on its elevation and in the unit table; the plan gives it the number and nothing else.
      // The width keeps off the point marks: a water point's «م» under a «700» is a symbol the reader never sees, and
      // the width is printed on the unit's elevation and in its table anyway. A mark that means «water here» is worth
      // more on the plan than a width that is repeated twice elsewhere.
      // Dropping the width is the last resort, not the first: it is printed on the elevation and in the table, but a
      // unit whose width is on the plan only in the table is a unit the reader has to look up. So the width steps
      // deeper into the unit, away from the wall the mark sits on, before it gives up.
      const sizeFs = size * 0.78;
      // `labelBox` counts characters; the printed glyph box is taller (the font's ascent and descent) and the halo
      // reaches further still. A test on the counted box passed while the printed «700» still touched the mark, so the
      // test gets the air the ink actually takes.
      const sizeAir = sizeFs * 0.5;
      const sizeHit = (b: { x0: number; y0: number; x1: number; y1: number }): boolean =>
        pointMarks.some((q) => boxesOverlap({ x0: b.x0 - sizeAir, y0: b.y0 - sizeAir, x1: b.x1 + sizeAir, y1: b.y1 + sizeAir }, q));
      const fpb = { x0: Math.min(...fp.map((q) => q.x)), y0: Math.min(...fp.map((q) => q.y)), x1: Math.max(...fp.map((q) => q.x)), y1: Math.max(...fp.map((q) => q.y)) };
      let sizeY = ty + fitSize * 1.28;
      let sizeX = c.x;
      let sizeClear = !sizeHit(labelBox(sizeX, sizeY, sizeLine || '0', sizeFs));
      // Sideways first, then deeper: the mark sits on the wall, the width sits in the middle of the unit, and on a
      // 700 wide unit a step along the wall clears the mark without pushing the number off the unit's own body.
      if (!sizeClear && sizeLine) {
        const steps = [0, 0.9, -0.9, 1.8, -1.8];
        const down = [0, 1, 2];
        search: for (const k of down) {
          for (const sx of steps) {
            const bx2 = c.x + sx * sizeFs;
            const by2 = ty + fitSize * 1.28 + k * (sizeFs * 1.15);
            const b2 = labelBox(bx2, by2, sizeLine, sizeFs);
            if (b2.x0 < fpb.x0 + 6 || b2.x1 > fpb.x1 - 6 || b2.y1 > fpb.y1 - 10) continue;
            if (!sizeHit(b2)) { sizeX = bx2; sizeY = by2; sizeClear = true; break search; }
          }
        }
      }
      if (!dense && !wallLayer && sizeLine && sizeClear && w >= 700 && fitSize >= nameSize * 0.8) {
        out.push(
          `<text x="${sizeX.toFixed(1)}" y="${sizeY.toFixed(1)}" font-size="${sizeFs.toFixed(1)}" text-anchor="middle" fill="#1f2933" ${halo}${spin} data-kind="unit-size" data-id="${esc(u.id)}">${sizeLine}</text>`,
        );
        // The width under a unit is ink on the paper, and a badge that lands on it hides a number the workshop builds
        // from («٧٣٠» with a badge over the 3 reads as ٧٠). It claims its space like everything else: the wall badges
        // are placed after this pass and step out of the way.
        roomLabels.push(labelBox(sizeX, sizeY, sizeLine, sizeFs));
      }
      });
    }
  }
  out.push(...frontPass, ...symbolPass);
  // Pillars stand on top of whatever is drawn: a column is structure, and a run of units that runs into one has to be
  // seen running into it. Hatched like the wall so it never reads as a cabinet, and translucent so the clash shows.
  for (const c of columnsOf(p)) {
    const hw = Math.abs(c.w) / 2, hd = Math.abs(c.d) / 2;
    const a = ((c.rot ?? 0) * Math.PI) / 180;
    const cos = Math.cos(a), sin = Math.sin(a);
    const poly = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([dx, dy]) => ({
      x: c.x + dx! * cos - dy! * sin,
      y: c.y + dx! * sin + dy! * cos,
    }));
    out.push(`<polygon points="${pts(poly)}" fill="url(#hatch)" fill-opacity="0.85" stroke="#222" stroke-width="10" data-kind="column" data-id="${esc(c.id)}"/>`);
    // No label. The hatched fill and the heavier outline already separate a column from the cabinets, and this word
    // printed its glyphs mirrored at 3 mm on the paper whatever family it was given - the page's own header family
    // («'Noto Sans Arabic', sans-serif»), the Cairo stack, an explicit direction, an isolate: five builds, byte-identical
    // pixels. A word that has to be squinted at, on the one page where every other mark is a dimension, earns its place
    // or goes. It goes; the shape stays. (Owner, 1 Jan: «شيل الليبل».)
  }
  // The marble: one dashed line round each slab, so the worktop's own reach shows on the plan.
  for (const slab of worktopSlabs(p)) {
    const pts = slab.points.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
    out.push(`<polygon points="${pts}" fill="none" stroke="#6b5b3e" stroke-width="18" stroke-dasharray="90 50" data-kind="worktop" data-id="${esc(slab.unitId)}"/>`);
    // The 45° joint across a corner slab: two runs of stone meet on the diagonal, never on a butt joint. A mason
    // marks it on the plan before he cuts, so the plan draws it — a solid line, because it is a cut, not a reach.
    const u = p.units.find((x) => x.id === slab.unitId);
    if (u && u.shape === 'corner') {
      const g = slab.points;
      const c = centroid(g);
      const a = { x: c.x - 1, y: c.y - 1 }, b = { x: c.x + 1, y: c.y + 1 };
      // The longest chord through the slab's centre at 45°: the cut a mason makes to join two runs.
      const reach = Math.max(...g.map((q) => Math.hypot(q.x - c.x, q.y - c.y)));
      const p0 = { x: a.x - (a.x - c.x) * 0, y: a.y };
      const d = { x: b.x - a.x, y: b.y - a.y };
      const len = Math.hypot(d.x, d.y) || 1;
      const dir = { x: d.x / len, y: d.y / len };
      out.push(`<line x1="${(c.x - dir.x * reach).toFixed(1)}" y1="${(c.y - dir.y * reach).toFixed(1)}" x2="${(c.x + dir.x * reach).toFixed(1)}" y2="${(c.y + dir.y * reach).toFixed(1)}" stroke="#6b5b3e" stroke-width="14" data-kind="stone-joint" data-id="${esc(slab.unitId)}" data-angle="${STONE_JOINT_ANGLE}"/>`);
      void p0;
    }
  }
  // Water, gas and electric points: a coloured marker on the wall, and beside it the two distances that
  // place it, from the wall's start and from its end, so he can read the position from either side.
  const takenLabels: Box[] = [];
  /** The point marks' own boxes, kept apart from `takenLabels`: a width line sits inside its unit's footprint by
   *  design, so testing it against every obstacle would delete every width on the plan. It only has to keep off the
   *  marks. */
  const pointMarks: Box[] = [];
  /** Where the spacer widths have gone so far, so two of them never stack. */
  const spacerBoxes: Box[] = [];
  // A point's two numbers are placed before the units are drawn, so they knew nothing about the cabinets: they
  // landed on the corner's body and on the wall hatch. Every unit's own footprint is an obstacle from the start.
  for (const u of p.units) {
    const fpu = unitFootprint(p.room, u);
    if (!fpu.length) continue;
    const xs = fpu.map((q) => q.x), ys = fpu.map((q) => q.y);
    takenLabels.push({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
  }
  for (const pt of pointsOf(p)) {
    const k = pointKindOf(pt.kind);
    const ends = pointEnds(p, pt);
    const at = pointAt(p, pt);
    const f = frames[pt.wall];
    if (!f) continue;
    const c = add(at, scale(f.n, 120));
    // Each point's two numbers step further into the room until they clear the ones already placed, so two
    // points close together on the same wall still read as two numbers.
    const text = `${fmtMm(ends.fromStart)}/${fmtMm(ends.fromEnd)}`;
    const fs = 58 * fontScale;
    // Start clear of the units' own bodies and names, then step further in until the numbers are clear.
    // Two points 200 mm apart on the same wall landed in one column of numbers, one above the other, because the
    // search only ever stepped DEEPER into the room. It now slides along the wall first and only then goes deeper,
    // so a pair of numbers reads as two readings instead of a stack.
    const SHIFTS = [0, 140, -140, 280, -280, 420, -420];
    let t = add(at, scale(f.n, 720));
    let box = labelBox(t.x, t.y, text, fs);
    let found = false;
    for (let depth = 720; depth <= 2400 && !found; depth += 300) {
      for (const sh of SHIFTS) {
        const cand = add(add(at, scale(f.n, depth)), scale(f.u, sh));
        const cb = labelBox(cand.x, cand.y, text, fs);
        // Two readings 200 mm apart do not overlap by their boxes, yet on paper they read as one stack. A point's
        // numbers keep a clear band around them, not just a non-overlap.
        const AIR = 80;
        const padded = { x0: cb.x0 - AIR, y0: cb.y0 - AIR, x1: cb.x1 + AIR, y1: cb.y1 + AIR };
        if (!takenLabels.some((q) => boxesOverlap(padded, q))) { t = cand; box = cb; found = true; break; }
      }
    }
    takenLabels.push(box);
    // The mark itself claims its space in the SAME register the later labels read. It used to claim only its numbers,
    // so the unit's width line — drawn later, against `roomLabels` — painted its white halo straight over the «م»:
    // two boxes, one inside the other, and the reader saw a number where a water point should be. One register, or the
    // next label drawn has no way to know the mark is there.
    // The mark's box includes its white ring: the ring is ink on the paper, and a number tucked against the circle
    // still reads as a number under the mark.
    const mr = (POINT_R + 7) * fontScale;
    const markBox = { x0: c.x - mr, y0: c.y - mr, x1: c.x + mr, y1: c.y + mr };
    takenLabels.push(markBox);
    pointMarks.push(markBox);
    out.push(
      `<g data-kind="point" data-point-kind="${pt.kind}" data-id="${esc(pt.id)}">` +
        // A small mark, not a badge: he asked for «حاجة صغيرة كده نعلم بيها بس» so it marks the spot without
        // covering the drawing. The number beside it carries the reading.
        `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${POINT_R * fontScale}" fill="${k.colour}" stroke="#fff" stroke-width="${7 * fontScale}"/>` +
        `<text x="${c.x.toFixed(1)}" y="${(c.y + POINT_FS * 0.35 * fontScale).toFixed(1)}" font-size="${POINT_FS * fontScale}" text-anchor="middle" fill="#fff">${esc(k.short)}</text>` +
        `<text x="${t.x.toFixed(1)}" y="${t.y.toFixed(1)}" font-size="${58 * fontScale}" text-anchor="middle" fill="${k.colour}" stroke="#ffffff" stroke-width="${9 * fontScale}" paint-order="stroke" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${text}</text>` +
        `</g>`,
    );
  }
  // Names last: a unit drawn later must never paint over an earlier unit's label.
  // Corner ghosts: a unit on a neighbouring wall that reaches round a corner stands in this wall's strip.
  // The plan shows it hatched on the wall that does NOT own it, so the corner reads as taken from both sides.
  // It is a picture only: no dimensions, no second unit, and no change to any total.
  {
    const framesAll = wallFrames(p.room);
    for (const f of framesAll) {
      for (const u of p.units) {
        if (u.shape !== 'straight' || u.wall === f.index) continue;
        const gap = Math.min(
          (u.wall - f.index + framesAll.length) % framesAll.length,
          (f.index - u.wall + framesAll.length) % framesAll.length,
        );
        if (gap !== 1) continue;
        const inWall = unitFootprint(p.room, u).map((pt) => {
          const d = sub(pt, f.a);
          return { x: dot(d, f.u), y: dot(d, f.n) };
        });
        const clipped = clipPolygonToBox(inWall, 0, f.length, 0, Math.max(u.depth, 380));
        if (clipped.length < 3) continue;
        const world = clipped.map((pt) => frameToWorld(f, pt.x, pt.y));
        out.push(`<polygon points="${pts(world)}" fill="url(#ghostHatch)" fill-opacity="0.85" stroke="#7A7164" stroke-width="4" stroke-dasharray="26 16" data-kind="corner-ghost" data-id="${esc(u.id)}" data-wall="${f.index}"/>`);
      }
    }
  }

  // Every name drawn inside the room claims its space before the dimension chains are placed: a unit name that
  // runs past its own wall used to land under a chain number, and two numbers on top of each other on a drawing a
  // client reads is a wrong drawing, not a crowded one.
  const roomLabels: Box[] = [];
  // Every text already drawn on this plan claims its space before a badge is placed. A caption drawn by the drawing
  // itself — the amber «1000/1100» between two runs — carried no kind and registered nowhere, so a badge printed over
  // it and the workshop read «1000/1» and a badge. The ink is on the page before the badges are: the badges go round it.
  {
    const box = (cx: number, cy: number, w: number, h: number): Box => ({ x0: cx - w / 2, y0: cy - h, x1: cx + w / 2, y1: cy + h * 0.28 });
    for (const m of out.join('').matchAll(/<text x="([\d.-]+)" y="([\d.-]+)" font-size="([\d.]+)"[^>]*>([^<]{1,24})<\/text>/g)) {
      const x = Number(m[1]), y = Number(m[2]), fs = Number(m[3]), t = m[4] ?? '';
      if (!t.trim()) continue;
      roomLabels.push(box(x, y, Math.max(fs * 0.5, t.length * fs * 0.56), fs * 0.78));
    }
  }
  /**
   * The ink that is already on the page when the badges are placed: the unit bodies, their outlines, the cabinet leaves,
   * the stone joints, the drawer marks, the symbols.
   *
   * A badge was placed against the badges already placed and against the texts already drawn, and against nothing else.
   * Measured on the final page of the three fixtures, 39 of the 50 collisions were one family: a unit's number crossed
   * by a line — its neighbour's leaf, a stone joint, a drawer mark, a plain outline. The number is how a workshop calls
   * a unit, and a line through it makes it a different number. The badges now see the ink.
   */
  const inkObstacles = inkRectsOf(out.join(''));

  /**
   * The badge takes the first spot, out of a fixed list, where no line is drawn through it.
   *
   * A badge was placed against the badges already placed and the texts already drawn, and against nothing else. Measured
   * on the final page of the three fixtures, 39 of 50 collisions were one family: a unit's number crossed by a line — a
   * neighbour's leaf, a stone joint, a drawer mark, a plain outline. The number is how a workshop calls a unit, and a
   * line through it makes it a different number. Both badge layers go through this one function, so a wall unit's badge
   * and a base unit's badge obey the same rule.
   */
  const settleBadge = (bx0: number, by0: number, r: number, fp: Array<{ x: number; y: number }>, leader0: string, id: string): { bx: number; by: number; leader: string; settled: boolean } => {
    let bx = bx0, by = by0, badgeLeader = leader0;
  // The badge takes the first spot, out of a fixed list, where no line is drawn through it. A line through a
  // number is the one collision a reader cannot undo: «10» with a leaf through it is «18» or «1», and the sheet
  // goes to the workshop with the wrong figure on it. The unit's own body is not an obstacle — a number belongs
  // inside its own cabinet — so an obstacle counts only when it is ink from somewhere else.
  const ownInk = (o: { r: Box }, fp: Array<{ x: number; y: number }>): boolean => {
    // Ink that belongs to this unit may be drawn under its own number; ink from anywhere else may not. The test is the
    // obstacle's centre, not its corners: a cabinet's own outline runs along its own footprint, so a strict
    // corners-inside test calls the unit's own border somebody else's ink and pushes every badge out of its cabinet.
    const cx0 = (o.r.x0 + o.r.x1) / 2, cy0 = (o.r.y0 + o.r.y1) / 2;
    let c = false;
    for (let i = 0, j = fp.length - 1; i < fp.length; j = i++) {
      const a9 = fp[i]!, b9 = fp[j]!;
      if ((a9.y > cy0) !== (b9.y > cy0) && cx0 < ((b9.x - a9.x) * (cy0 - a9.y)) / (b9.y - a9.y) + a9.x) c = !c;
    }
    return c;
  };
  const clearOfInk = (x: number, y: number, r: number, fp: Array<{ x: number; y: number }>): boolean => {
    // The texts and badges already placed are obstacles too. The ink list is the lines; this list is the words, and a
    // badge that dodged every line into the middle of a dimension number has moved the collision, not fixed it.
    // The same air the wall layer always demanded: two badges that do not overlap but touch read as one mark with two
    // figures in it.
    const AIR = 18;
    if (roomLabels.some((b) => x - r - AIR < b.x1 && x + r + AIR > b.x0 && y - r - AIR < b.y1 && y + r + AIR > b.y0)) return false;
    return !inkObstacles.some((o) => {
      if (ownInk(o, fp)) return false;
      const pad2 = r * 0.15;
      return x > o.r.x0 - pad2 && x < o.r.x1 + pad2 && y > o.r.y0 - pad2 && y < o.r.y1 + pad2;
    });
  };

    const step = 2 * r + 14;
    // The line that ties the badge to its unit is checked with the badge. A spot where the badge is clear but the leader
    // runs through a neighbour's number has moved the collision, not removed it: the number a reader loses is the one the
    // line crosses, not the one the circle sits on.
    const leaderClear = (x: number, y: number): boolean => {
      let b0 = fp[0]!, bd = Infinity;
      for (let i = 0; i < fp.length; i++) {
        const a8 = fp[i]!, b8 = fp[(i + 1) % fp.length]!;
        const dxs = b8.x - a8.x, dys = b8.y - a8.y;
        const l2 = dxs * dxs + dys * dys || 1;
        const tt = Math.max(0, Math.min(1, ((x - a8.x) * dxs + (y - a8.y) * dys) / l2));
        const qx = a8.x + tt * dxs, qy = a8.y + tt * dys;
        const d = Math.hypot(qx - x, qy - y);
        if (d < bd) { bd = d; b0 = { x: qx, y: qy }; }
      }
      for (let i = 1; i < 12; i++) {
        const t4 = i / 12;
        const qx = b0.x + (x - b0.x) * t4, qy = b0.y + (y - b0.y) * t4;
        if (roomLabels.some((b) => qx > b.x0 && qx < b.x1 && qy > b.y0 && qy < b.y1)) return false;
      }
      return true;
    };
    const MOVES: Array<[number, number]> = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -2], [0, 2], [-2, 0], [2, 0], [-1, -2], [1, -2], [-1, 2], [1, 2], [-2, -1], [2, -1], [-2, 1], [2, 1], [0, -3], [0, 3], [-3, 0], [3, 0]];
    for (const [mx, my] of MOVES) {
      const nx = bx + mx * step, ny = by + my * step;
      if (clearOfInk(nx, ny, r, fp) && leaderClear(nx, ny)) {
        // The leader follows the badge: a line that still points at where the badge used to be is a line that ties
        // the number to nothing.
        let best2 = fp[0]!, bestD2 = Infinity;
        for (let i = 0; i < fp.length; i++) {
    const a8 = fp[i]!, b8 = fp[(i + 1) % fp.length]!;
    const dxs = b8.x - a8.x, dys = b8.y - a8.y;
    const l2 = dxs * dxs + dys * dys || 1;
    const tt = Math.max(0, Math.min(1, ((nx - a8.x) * dxs + (ny - a8.y) * dys) / l2));
    const qx = a8.x + tt * dxs, qy = a8.y + tt * dys;
    const d = Math.hypot(qx - nx, qy - ny);
    if (d < bestD2) { bestD2 = d; best2 = { x: qx, y: qy }; }
        }
        const ddx2 = nx - best2.x, ddy2 = ny - best2.y;
        const dd4 = Math.hypot(ddx2, ddy2) || 1;
        badgeLeader = `<line x1="${best2.x.toFixed(1)}" y1="${best2.y.toFixed(1)}" x2="${(nx - (ddx2 / dd4) * (r + 4)).toFixed(1)}" y2="${(ny - (ddy2 / dd4) * (r + 4)).toFixed(1)}" stroke="#24303a" stroke-width="3" data-kind="label-leader" data-id="${esc(id)}"/>`;
        return { bx: nx, by: ny, leader: badgeLeader, settled: true };
      }
    }
    lastCrowdedBadges.push({ page: 'المسقط', id, why: 'no clear spot for the badge or its leader' });
    return { bx, by, leader: badgeLeader, settled: false };
  };
  for (const f2 of labelPass) f2();
  for (const f2 of wallLabelPass) f2();

  if (showDimensions) {
    // Every label on the drawing is placed against the ones already there, in drawing millimetres, so two
    // labels can never print on top of each other — including two labels from perpendicular walls that meet
    // at an inner corner, which is where the L room used to lose «1200» and «1000» into one another.
    const placedBoxes: Box[] = [...roomLabels];
    const fs = 70 * fontScale;
    const cutsOf = (f: { index: number; length: number }): number[] => {
      const cuts = new Set<number>([0, f.length]);
      for (const u of p.units) {
        if (layerOf(u) !== 'floor') continue;
        for (const s of unitSpans(p.room, u)) {
          if (s.wall === f.index) {
            cuts.add(Math.max(0, Math.min(f.length, s.from)));
            cuts.add(Math.max(0, Math.min(f.length, s.to)));
          }
        }
      }
      return [...cuts].sort((a, b) => a - b);
    };
    // The bands sit tight to the wall: at 620 the chain and the total sat 720 mm off the face on each side, and the
    // four bands plus the wall numbers took 1930 mm of the sheet's height on a 3000 mm room.
    const overallOffset = (sorted: number[]): number => t + (sorted.length > 2 ? 620 : 260);
    /**
     * How far inside the room its own wall's number sits.
     *
     * Outside the wall is where the chains are: a number out there landed on a chain line, between «1000» and «650»,
     * and read as one more dimension on the drawing. One of them — the wall with no cabinets — was so far out it hung
     * in the white under the plan with nothing to attach it to.
     *
     * Inside, the number stands beside its own wall on empty paper. The cabinets are against that wall, so the badge
     * clears them first: «not on anything» wins over «the same distance on all four walls», because a reader does not
     * measure the four gaps — he sees a circle sitting on a cabinet and calls the drawing wrong.
     */
    const badgeSpot = (f: { index: number; length: number }): { along: number; off: number } => {
      const r = 55 * fontScale;
      // The gap is wide enough for a leader to be seen: a ring in a corner belongs to one of two walls, and the line
      // from the ring to the wall's inner face is what says which one.
      const off = t + r + 140;
      const runs = p.units.filter((u) => u.shape === 'straight' && u.wall === f.index) as Array<{ along: number; width: number; depth: number }>;
      const blocked = (a: number): boolean => runs.some((u) => a > u.along - r - 60 && a < u.along + u.width + r + 60);
      // And clear of the ink already on the paper: a unit badge, a chain number, another wall's ring. It used to avoid
      // cabinets only, so on the owner's kitchen three wall rings printed on top of unit badges — «2», «3» and «4» over
      // a cabinet's number, which reads as one number with two figures in it.
      const ringBox = (a: number): Box => {
        const c = add(frameToWorld(f as never, a, 0), scale(frames[f.index]!.n, off));
        return { x0: c.x - r - 18, y0: c.y - r - 18, x1: c.x + r + 18, y1: c.y + r + 18 };
      };
      const blocked2 = (a: number): boolean => blocked(a) || placedBoxes.some((q) => boxesOverlap(ringBox(a), q));
      const start = f.length * 0.25;
      if (!blocked2(start)) return { along: start, off };
      // Slide along the wall, at the same distance from it, to the nearest gap between runs. Pushing the badge
      // forward instead — out past the cabinets — left it 600 mm from its own wall with a washing machine between
      // them, and it read as a label on the cabinet rather than a number on the wall.
      for (let step = 60; step <= f.length; step += 60) {
        for (const cand of [start + step, start - step]) {
          if (cand < r + 40 || cand > f.length - r - 40) continue;
          if (!blocked2(cand)) return { along: cand, off };
        }
      }
      // No gap on this wall: the ring steps past the deepest run, which is the only place left with paper on it.
      return { along: start, off: wallRingFallback(off, runs.map((u) => u.depth), r) };
    };
    const take = (box: Box): void => { placedBoxes.push(box); };
    /**
     * The box a dimension label really covers.
     *
     * On a wall that runs up the page the label is printed rotated 90°, so its footprint is the horizontal box turned:
     * a «3000» that is 4 glyphs tall and one wide was tested as 4 wide and one tall, and a spacer's «20» landed inside
     * it — the sheet printed «3000» with «20» on top of it, which reads as 30000. The check has to measure what the
     * printer draws, not what the string would look like written across.
     */
    const labelBoxOn = (fi: number, cx: number, cy: number, text: string, size: number): Box => {
      const box = labelBox(cx, cy, text, size);
      const fr = frames[fi]!;
      const vertical = Math.abs(fr.b.y - fr.a.y) > Math.abs(fr.b.x - fr.a.x);
      if (!vertical) return box;
      const halfH = (box.y1 - box.y0) / 2;
      const halfW = (box.x1 - box.x0) / 2;
      return { x0: cx - halfH, x1: cx + halfH, y0: cy - halfW, y1: cy + halfW };
    };
    /** Where dimension() will put this label, computed with the same arithmetic, so the check is exact. */
    const labelCentre = (f: { index: number }, a0: number, a1: number, row: number) => {
      const A = frameToWorld(f as never, a0, 0);
      const B = frameToWorld(f as never, a1, 0);
      const outward = scale(frames[f.index]!.n, -(t + 260));
      const mid = { x: (A.x + B.x) / 2 + outward.x, y: (A.y + B.y) / 2 + outward.y };
      const d = unitVec(sub(B, A));
      const n = { x: -d.y, y: d.x };
      const sideSign = outward.x * n.x + outward.y * n.y >= 0 ? 1 : -1;
      // A row is a full em of the 140 unit label plus air: at 78 two chain labels overlapped by 4 units of height.
      const off = (DIM_LABEL_LIFT + row * DIM_ROW_STEP) * fontScale;
      return { x: mid.x + n.x * sideSign * off, y: mid.y + n.y * sideSign * off };
    };
    const clearRow = (f: { index: number }, a0: number, a1: number, label: string, firstRow: number): number => {
      // Step out row by row until the number is clear. It used to stop after five rows and register the fifth
      // even when it overlapped, which drew two numbers on top of each other in a dense corner (ChatGPT, panel
      // round 1). Twelve rows is far past anything a real room needs.
      const LAST = 11;
      for (let row = firstRow; row < firstRow + LAST; row++) {
        const c = labelCentre(f, a0, a1, row);
        const box = labelBoxOn(f.index, c.x, c.y, label, fs);
        if (!placedBoxes.some((q) => boxesOverlap(box, q))) { take(box); return row; }
      }
      const c = labelCentre(f, a0, a1, firstRow + LAST);
      take(labelBoxOn(f.index, c.x, c.y, label, fs));
      return firstRow + LAST;
    };

    // First pass: the fixed labels of every wall (the overall length and the wall badge) claim their space.
    //
    // The badge stands inside the room now, and both slots are claimed: the inside one, so no chain label lands on the
    // circle, and the outside one it used to occupy, so the chains keep the rows they were placed and tested at. The
    // second claim costs one label a row on the four walls that carry a badge; dropping it moved chain labels into each
    // other on a U room, which is a worse drawing than a label one row further out.
    for (const f of frames) {
      const spot = badgeSpot(f);
      const at = frameToWorld(f, spot.along, 0);
      for (const off of [spot.off, -(t + (cutsOf(f).length > 2 ? 470 : 420))]) {
        const b = add(at, scale(f.n, off));
        take({ x0: b.x - 60 * fontScale, y0: b.y - 60 * fontScale, x1: b.x + 60 * fontScale, y1: b.y + 60 * fontScale });
      }
    }

    // Second pass: the chain itself, label by label, each one stepping out a row until it is clear.
    for (const f of frames) {
      const sorted = cutsOf(f);
      const outward = scale(f.n, -(t + 260));
      if (sorted.length > 2) {
        let row = 0;
        for (let i = 0; i + 1 < sorted.length; i++) {
          const a0 = sorted[i]!;
          const a1 = sorted[i + 1]!;
          if (a1 - a0 < 1) continue;
          const label = fmtMm(a1 - a0);
          const need = label.length * fs * 0.6 + 40;
          const first = need > a1 - a0 ? (row === 0 ? 2 : 1) : 0;
          row = first === 0 ? 0 : 1;
          const chosen = clearRow(f, a0, a1, label, first);
          out.push(dimension(frameToWorld(f, a0, 0), frameToWorld(f, a1, 0), outward, label, fontScale, chosen));
        }
      }
      if (f.index < 2 || p.room.length !== 4) {
        // The overall length is the label most likely to meet a neighbouring wall's own, at an inner corner:
        // it steps further out, 220 mm at a time, until it is clear.
        let off = overallOffset(sorted);
        let box = labelBoxOn(f.index, ...(() => {
          const c = frameToWorld(f, f.length / 2, -(off + DIM_LABEL_LIFT * fontScale));
          return [c.x, c.y, fmtMm(f.length), fs] as [number, number, string, number];
        })());
        for (let k = 0; k < 5 && placedBoxes.some((q) => boxesOverlap(box, q)); k++) {
          off += 220;
          const c = frameToWorld(f, f.length / 2, -(off + DIM_LABEL_LIFT * fontScale));
          box = labelBoxOn(f.index, c.x, c.y, fmtMm(f.length), fs);
        }
        take(box);
        out.push(dimension(f.a, f.b, scale(f.n, -off), fmtMm(f.length), fontScale));
      }
      // wall number badge: inside the room, beside its own wall, clear of the cabinets and clear of every chain.
      //
      // The figure carries «ح» in front of it: a unit is numbered 1..n on the same sheet, so a bare «٢» is a wall on
      // one page and a cabinet on the next. A hollow ring told them apart on the screen, and a printed sheet photocopied
      // or photographed on a phone loses the difference — the letter does not. Every numbering on the paper is told
      // apart by a letter or a mark, never by its shape alone.
      const spot = badgeSpot(f);
      // The ring is a mark on a drawing that already carries ink, and it used to be placed against the other rings only:
      // on the final page seven of sixteen collisions were a wall's number — «ح1» on a cabinet's leaf, «ح3» on a corner's
      // grip and on the stone joint. It now looks for a spot on its own wall where no ink is drawn, the same way a unit's
      // badge does, out of a fixed list of offsets so the same drawing always comes out the same.
      const ringClear = (along: number, off: number): boolean => {
        const c0 = add(frameToWorld(f, along, 0), scale(f.n, off));
        const rr = 55 * fontScale;
        if (roomLabels.some((b) => c0.x - rr - 18 < b.x1 && c0.x + rr + 18 > b.x0 && c0.y - rr - 18 < b.y1 && c0.y + rr + 18 > b.y0)) return false;
        // Lines are not an obstacle for the ring: the ring is a filled white disc, so a line under it stops at its edge
        // and starts again after it — the same mask a badge has. A TEXT under it is another matter: the disc would cover
        // a number, and a number nobody can read is worse than a line nobody can follow. So the ring moves for words,
        // not for lines.
        // and the short tie from the wall to the ring: a ring clear of everything whose line runs through a cabinet's
        // number is the same fault one step along.
        const face0 = add(frameToWorld(f, along, 0), scale(f.n, -t));
        for (let i = 1; i < 10; i++) {
          const t5 = i / 10;
          const qx = face0.x + (c0.x - face0.x) * t5, qy = face0.y + (c0.y - face0.y) * t5;
          if (roomLabels.some((b) => qx > b.x0 && qx < b.x1 && qy > b.y0 && qy < b.y1)) return false;
        }
        return true;
      };
      // A wall's number has more room to move than a unit's badge: it can slide anywhere along its own wall and still
      // name that wall, while a badge has to stay with its cabinet. So its search is wider — every 40 along the wall,
      // and three distances off it, before it gives up and says so.
      let along = spot.along;
      let placedClear = ringClear(along, spot.off);
      if (!placedClear) {
        const cands: number[] = [];
        for (let d = 40; d <= f.length; d += 40) { cands.push(spot.along + d, spot.along - d); }
        const offs = [spot.off, spot.off * 1.4, spot.off * 0.7];
        search: for (const o9 of offs) {
          for (const a9 of cands) {
            const clamped = Math.max(55 * fontScale + 40, Math.min(f.length - 55 * fontScale - 40, a9));
            if (ringClear(clamped, o9)) { along = clamped; spot.off = o9; placedClear = true; break search; }
          }
        }
        if (!placedClear) lastCrowdedBadges.push({ page: 'المسقط', id: `ح${f.index + 1}`, why: 'no clear spot for the wall number on its own wall' });
      }
      const at = frameToWorld(f, along, 0);
      const badge = add(at, scale(f.n, spot.off));
      take({ x0: badge.x - 55 * fontScale, y0: badge.y - 55 * fontScale, x1: badge.x + 55 * fontScale, y1: badge.y + 55 * fontScale });
      out.push(
        // The number the elevations and the index print: counted from one. It printed the model index, so the wall the
        // elevation called «حيطة 1» was «0» on the plan — one wall with two numbers on one sheet.
        //
        // A ring, not a filled disc: a cabinet's number is a dark disc with a white figure, and at 1:30 the two were 7 mm
        // and 4 mm apart on the same sheet — «1» beside «42», «3» beside «15». A reader does not measure the sizes, he
        // asks what the black disc is doing inside the room. Hollow and ringed reads as a different thing at a glance.
        // The leader: from the wall's inner face to the ring's edge, on the badge's own normal. A ring that stands in a
        // corner sits between two walls, and this short line is what says which wall it numbers.
        `<line x1="${(badge.x - f.n.x * (spot.off - t)).toFixed(1)}" y1="${(badge.y - f.n.y * (spot.off - t)).toFixed(1)}" x2="${(badge.x - f.n.x * (55 * fontScale + 6)).toFixed(1)}" y2="${(badge.y - f.n.y * (55 * fontScale + 6)).toFixed(1)}" stroke="#222" stroke-width="${5 * fontScale}" data-kind="wall-number-leader"/>`
        + `<circle cx="${badge.x.toFixed(1)}" cy="${badge.y.toFixed(1)}" r="${55 * fontScale}" fill="#ffffff" stroke="#222" stroke-width="${9 * fontScale}" data-kind="wall-number" data-wall="${f.index}"/><text x="${badge.x.toFixed(1)}" y="${(badge.y + 20 * fontScale).toFixed(1)}" font-size="${60 * fontScale}" text-anchor="middle" fill="#222" data-kind="wall-number">ح${f.index + 1}</text>`,
      );
      // Where this wall's numbers start: the corner `along` is measured from. It was a white circle with a «0» in it,
      // and four noughts round one plan read as a numbering fault, not as a datum. An arrow says the same thing
      // without a number: it points the way the measurements run.
      const start = frameToWorld(f, 0, 0);
      const s0 = add(start, scale(f.n, -34 * fontScale));
      const tip = add(frameToWorld(f, 120 * fontScale, 0), scale(f.n, -34 * fontScale));
      const dx = tip.x - s0.x, dy = tip.y - s0.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const head = 34 * fontScale;
      const wing = 16 * fontScale;
      out.push(
        `<g data-kind="wall-start" data-wall="${f.index}">`
        + `<line x1="${s0.x.toFixed(1)}" y1="${s0.y.toFixed(1)}" x2="${(tip.x - ux * head * 0.6).toFixed(1)}" y2="${(tip.y - uy * head * 0.6).toFixed(1)}" stroke="#222" stroke-width="${5 * fontScale}"/>`
        + `<polygon points="${tip.x.toFixed(1)},${tip.y.toFixed(1)} ${(tip.x - ux * head + -uy * wing).toFixed(1)},${(tip.y - uy * head + ux * wing).toFixed(1)} ${(tip.x - ux * head - -uy * wing).toFixed(1)},${(tip.y - uy * head - ux * wing).toFixed(1)}" fill="#222"/>`
        + `</g>`,
      );
    }
  }

  if (showLabels && opt.legend) {
    // Legend inside the room's floor area, where the drawing is empty, so it never collides with the
    // dimension band or the on-screen buttons.
    const rb = bbox(p.room);
    const sw = 260;
    const gap = 110;
    const lx = rb.minX + 120;
    const ly = rb.maxY + 780;
    const fs = 200;
    out.push(`<g class="legend"><rect x="${lx}" y="${ly}" width="${sw}" height="260" fill="#8C7A55" stroke="#1f2933" stroke-width="10"/>`);
    out.push(`<text x="${lx + sw + gap}" y="${ly + 195}" font-size="${fs}" fill="#222">سفلي</text>`);
    const x2 = lx + sw + gap + 640;
    out.push(`<rect x="${x2}" y="${ly}" width="${sw}" height="260" fill="#FFFDF6" stroke="#B4552A" stroke-width="8" stroke-dasharray="40 26"/>`);
    out.push(`<text x="${x2 + sw + gap}" y="${ly + 195}" font-size="${fs}" fill="#222">علوي</text>`);
    if (pointsOf(p).length) {
      out.push(`<text x="${lx}" y="${ly + 460}" font-size="${fs * 0.8}" fill="#222">م ميه · غ غاز · ك كهربا — الرقمين: من أول الحيطة / من آخرها</text>`);
    }
    out.push(`</g>`);
  }

  out.push(`</svg>`);
  // A leader is drawn after the badge it belongs to, so nothing had ever checked the two against each other. They are
  // checked on the finished drawing, twice: a badge that steps out of one leader's way drags its own leader with it.
  // The pass runs LAST, on the drawing as it will print: `placeLabelsByInk` moves labels off the ink and can bend a
  // leader while it does, so a check made before it is a check of a drawing that is not the one on the paper.
  const inkPass = placeLabelsByInk(breakLinesUnderLabels(out).join('\n'));
  const svg = fitBoxToInk(leadersOffBadges(inkPass.svg));
  return opt.scale ? withSheetScale(svg, opt.scale, vb) : svg;
}


/**
 * The page's box is what the page draws.
 *
 * The viewBox was the room plus a pad, and the dimension chains and their numbers sit outside the room: on his own plan
 * 17 of 25 numbers were drawn past the edge of the box that declares the drawing, so anything measuring the page - the
 * sheet's fit, a reader's eye - was measuring a box the ink had already left. Every coordinate on the finished drawing
 * is read here and the box grows to hold it.
 */
function fitBoxToInk(svg: string): string {
  const m = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!m) return svg;
  const x0 = Number(m[1]), y0 = Number(m[2]), w = Number(m[3]), h = Number(m[4]);
  let minX = x0, minY = y0, maxX = x0 + w, maxY = y0 + h;
  for (const hit of svg.matchAll(/\s(x|x1|x2|cx)="(-?[0-9.]+)"/g)) {
    const v = Number(hit[2]);
    if (!Number.isFinite(v)) continue;
    minX = Math.min(minX, v); maxX = Math.max(maxX, v);
  }
  for (const hit of svg.matchAll(/\s(y|y1|y2|cy)="(-?[0-9.]+)"/g)) {
    const v = Number(hit[2]);
    if (!Number.isFinite(v)) continue;
    minY = Math.min(minY, v); maxY = Math.max(maxY, v);
  }
  // a rectangle's far corner is its own extent, and a text's box is roughly its size: the numbers matter more than the
  // glyph box, so the pad below covers the letters.
  for (const hit of svg.matchAll(/<rect[^>]*\sx="(-?[0-9.]+)"[^>]*\sy="(-?[0-9.]+)"[^>]*\swidth="([0-9.]+)"[^>]*\sheight="([0-9.]+)"/g)) {
    maxX = Math.max(maxX, Number(hit[1]) + Number(hit[3]));
    maxY = Math.max(maxY, Number(hit[2]) + Number(hit[4]));
  }
  const pad = 60;
  const nx0 = minX - pad, ny0 = minY - pad;
  const nw = maxX - minX + pad * 2, nh = maxY - minY + pad * 2;
  if (Math.abs(nx0 - x0) < 0.5 && Math.abs(ny0 - y0) < 0.5 && Math.abs(nw - w) < 0.5 && Math.abs(nh - h) < 0.5) return svg;
  const before = `viewBox="${m[1]} ${m[2]} ${m[3]} ${m[4]}"`;
  const after = `viewBox="${nx0.toFixed(1)} ${ny0.toFixed(1)} ${nw.toFixed(1)} ${nh.toFixed(1)}"`;
  let out = svg.replace(before, after);
  // and the white sheet behind the drawing covers the same box
  out = out.replace(
    `<rect x="${m[1]}" y="${m[2]}" width="${m[3]}" height="${m[4]}" fill="#ffffff"/>`,
    `<rect x="${nx0.toFixed(1)}" y="${ny0.toFixed(1)}" width="${nw.toFixed(1)}" height="${nh.toFixed(1)}" fill="#ffffff"/>`,
  );
  return out;
}

/**
 * Mark the plan as a measured sheet: its own width in millimetres and the scale it prints at.
 *
 * A plan page with no scale is a picture: printed at any size, every number on it is wrong and nothing on the page
 * says so. The label goes on after the overlap pass, so the one number that makes the sheet a drawing can never be
 * the one the pass drops.
 */
function withSheetScale(svg: string, scale: number, declared: { x: number; y: number; w: number; h: number }): string {
  // the box the page actually draws, not the room it started from: fitBoxToInk has already widened it, and the printed
  // width has to be that box divided by the scale or the page's own size contradicts its own label.
  const box = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  const vb = box
    ? { x: Number(box[1]), y: Number(box[2]), w: Number(box[3]), h: Number(box[4]) }
    : declared;
  const fs = 170;
  const x = vb.x + vb.w - 120;
  const y = vb.y + vb.h - 160;
  const label =
    `<g data-kind="sheet-scale">` +
    `<rect x="${(x - fs * 10).toFixed(1)}" y="${(y - fs * 1.2).toFixed(1)}" width="${(fs * 10.4).toFixed(1)}" height="${(fs * 1.9).toFixed(1)}" fill="#ffffff" fill-opacity="0.94"/>` +
    // RTL text anchored «start» begins at the right edge and runs left, into the white panel above. Anchored «end»
    // it ran off the sheet, and the printed plan showed a corner of «1:30» at the page edge.
    `</g>`;
  return svg
    .replace('</svg>', label + '</svg>')
    // the svg's own width/height still carry the room box it started from, which is not the box it draws: match the
    // attributes, not their old values.
    .replace(
      /(<svg[^>]*?)width="[\d.]+" height="[\d.]+"/,
      `$1width="${(vb.w / scale).toFixed(1)}mm" height="${(vb.h / scale).toFixed(1)}mm" data-scale="${scale}"`,
    );
}

/**
 * Two numbers on top of each other is a wrong drawing, not a crowded one, and on a phone the plan is dense enough
 * that no per-label rule catches every pair. So the finished drawing is read back and any label that lands on one
 * already drawn is dropped: the dimension numbers claim their space first, then the room's own names. A label that
 * is dropped still exists on the printed sheet, which is drawn at twice the scale.
 */

/**
 * Where a label may stand, decided against the ink that is already on the sheet.
 *
 * The pass this replaces measured every label against every other label and DELETED the one that lost — so a number
 * could vanish from the drawing with nothing said, and a name sitting on a symbol was never seen as a fault at all
 * because a symbol is not a text. The rule is the one a workshop reads by: a name and a number may not be printed on
 * any ink that is not the unit's own body — a symbol, the wall hatch, a border, a dimension line — and where the unit
 * has no room the label goes outside on a leader instead of being squeezed or dropped.
 */
export interface InkReport { moved: number; leaders: number; unfixable: string[] }

type InkRect = { x0: number; y0: number; x1: number; y1: number };

const overlapRect = (a: InkRect, b: InkRect): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * Everything drawn that is not a label: symbols, the wall hatch, unit bodies, dimension lines.
 *
 * Each rectangle remembers the polygon it came from, so a label may stand on its OWN unit's body — that is where a name
 * belongs — while the same body blocks every other unit's label. The hatch is a ring path, and its bounding box is the
 * whole sheet; taken as a box it blocked nothing and the names moved onto the wall.
 */
type InkItem = { r: InkRect; pts: string };

function inkRectsOf(svg: string): InkItem[] {
  const out: InkItem[] = [];
  const num = (s: string, k: string): number => {
    const m = new RegExp(`\\b${k}="(-?[\\d.]+)"`).exec(s);
    return m ? +m[1]! : 0;
  };
  const bboxOf = (pts: string): InkRect | null => {
    const xy = pts.trim().split(/\s+/).map((q) => q.split(',').map(Number)).filter((q) => q.length === 2 && q.every((v) => Number.isFinite(v)));
    if (xy.length < 3) return null;
    const xs = xy.map((q) => q[0]!), ys = xy.map((q) => q[1]!);
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  };
  // A symbol is drawn as a group of pieces, and its box is the whole group: a badge sitting in the gap between a sink's
  // bowl and its tap is inside the symbol even though it touches no line of it.
  for (const g of svg.matchAll(/<g data-kind="(cabinet-fronts|appliance-symbol|drawer-plan-mark|dedicated-sink)"[^>]*>([\s\S]*?)<\/g>/g)) {
    const inner = g[2]!;
    const boxes: InkRect[] = [];
    for (const q of inner.matchAll(/<(polygon|line|circle|rect)\b([^>]*)>/g)) {
      const t2 = q[1]!, a2 = q[2]!;
      if (t2 === 'polygon') {
        const b = bboxOf(/points="([^"]*)"/.exec(a2)?.[1] ?? '');
        if (b) boxes.push(b);
      } else if (t2 === 'line') {
        const x1 = num(a2, 'x1'), y1 = num(a2, 'y1'), x2 = num(a2, 'x2'), y2 = num(a2, 'y2');
        boxes.push({ x0: Math.min(x1, x2), y0: Math.min(y1, y2), x1: Math.max(x1, x2), y1: Math.max(y1, y2) });
      } else if (t2 === 'circle') {
        const r2 = num(a2, 'r'), cx2 = num(a2, 'cx'), cy2 = num(a2, 'cy');
        boxes.push({ x0: cx2 - r2, y0: cy2 - r2, x1: cx2 + r2, y1: cy2 + r2 });
      } else {
        const x = num(a2, 'x'), y = num(a2, 'y'), w = num(a2, 'width'), h = num(a2, 'height');
        if (w * h > 0) boxes.push({ x0: x, y0: y, x1: x + w, y1: y + h });
      }
    }
    if (boxes.length) {
      out.push({ r: { x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) }, pts: 'symbol' });
    }
  }
  for (const m of svg.matchAll(/<(polygon|line|circle|rect|path)\b([^>]*)>/g)) {
    const [, tag, attrs] = m as unknown as [string, string, string];
    if (/\bdata-kind="(sheet-scale|point)"/.test(attrs)) continue;
    // The unit's own skin — worktop, plinth, stone joint, the ghost of the corner behind it — is where a badge is meant
    // to sit. Counted as ink, the worktop covered every cabinet and no badge could stand on its own unit at all.
    if (/\bdata-kind="(worktop|plinth-plan|stone-joint|corner-ghost)"/.test(attrs)) continue;
    if (tag === 'path') {
      const d = /\bd="([^"]*)"/.exec(attrs)?.[1] ?? '';
      const rings = d.split(/[Zz]/).map((r) => r.replace(/[A-Za-z]/g, ' ').trim()).filter(Boolean);
      const boxes = rings.map((r) => bboxOf(r.replace(/\s+/g, ' ').replace(/ (-?[\d.]+) (-?[\d.]+)/g, ' $1,$2'))).filter((b): b is InkRect => !!b);
      if (boxes.length >= 2) {
        // A band: the wall between the outer ring and the room inside it. Block the ring, never the room.
        const o = boxes[0]!, i2 = boxes[1]!;
        out.push({ r: { x0: o.x0, y0: o.y0, x1: o.x1, y1: i2.y0 }, pts: 'hatch' });
        out.push({ r: { x0: o.x0, y0: i2.y1, x1: o.x1, y1: o.y1 }, pts: 'hatch' });
        out.push({ r: { x0: o.x0, y0: i2.y0, x1: i2.x0, y1: i2.y1 }, pts: 'hatch' });
        out.push({ r: { x0: i2.x1, y0: i2.y0, x1: o.x1, y1: i2.y1 }, pts: 'hatch' });
      }
      // Every other path is left out on purpose: an arc's numbers are not points — read as points the door's swing
      // covered half the room and nothing could be placed inside it.
      continue;
    }
    if (tag === 'polygon') {
      const pts = /points="([^"]*)"/.exec(attrs)?.[1] ?? '';
      const b = bboxOf(pts);
      if (b && (b.x1 - b.x0) * (b.y1 - b.y0) < 1e6) out.push({ r: b, pts });
    } else if (tag === 'line') {
      const w = Math.max(2, num(attrs, 'stroke-width')) / 2;
      const x1 = num(attrs, 'x1'), y1 = num(attrs, 'y1'), x2 = num(attrs, 'x2'), y2 = num(attrs, 'y2');
      out.push({ r: { x0: Math.min(x1, x2) - w, y0: Math.min(y1, y2) - w, x1: Math.max(x1, x2) + w, y1: Math.max(y1, y2) + w }, pts: 'line' });
    } else if (tag === 'circle') {
      const r = num(attrs, 'r'), cx = num(attrs, 'cx'), cy = num(attrs, 'cy');
      out.push({ r: { x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r }, pts: 'circle' });
    } else if (tag === 'rect') {
      const x = num(attrs, 'x'), y = num(attrs, 'y'), w = num(attrs, 'width'), h = num(attrs, 'height');
      // The sheet's own background is paper, not ink: taken as a box it blocked the whole page.
      if (w * h > 0 && w * h < 1e6) out.push({ r: { x0: x, y0: y, x1: x + w, y1: y + h }, pts: 'rect' });
    }
  }
  return out;
}

const insidePoly = (poly: number[][], x: number, y: number): boolean => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]![0]!, yi = poly[i]![1]!, xj = poly[j]![0]!, yj = poly[j]![1]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/**
 * Puts every unit name and number where the sheet has room for it, and reports what it had to move.
 * Nothing is dropped: a label that fits nowhere inside its unit goes outside on a leader.
 */
export function placeLabelsByInk(svg: string): { svg: string; report: InkReport } {
  const report: InkReport = { moved: 0, leaders: 0, unfixable: [] };
  const ink = inkRectsOf(svg);
  // Other texts are obstacles too: the dimension chain and the size lines are on the sheet already.
  for (const m of svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)) {
    const attrs = m[1]!, body = m[2]!.trim();
    if (/data-kind="unit-number"/.test(attrs)) continue;
    const x = +(/ x="(-?[\d.]+)"/.exec(attrs)?.[1] ?? '0'), y = +(/ y="(-?[\d.]+)"/.exec(attrs)?.[1] ?? '0');
    const size = Math.abs(+(/font-size="([\d.]+)"/.exec(attrs)?.[1] ?? '1'));
    const turned = /rotate\(\s*-?(90|270)/.test(attrs);
    const w = Math.max(size, body.length * size * 0.66);
    const hw = (turned ? size : w) / 2, hh = (turned ? w : size * 1.24) / 2;
    ink.push({ r: { x0: x - hw, y0: y - hh, x1: x + hw, y1: y + hh }, pts: 'text' });
  }
  const placed: InkRect[] = [];
  const free = (b: InkRect, own = ''): boolean =>
    !ink.some((i) => i.pts !== own && overlapRect(b, i.r)) && !placed.some((r) => overlapRect(b, r));
  const moved = new Map<string, { cx: number; cy: number; leader: string }>();
  for (const m of svg.matchAll(/<g data-kind="unit-badge"[^>]*data-pts="([^"]*)"[^>]*>([\s\S]*?)<\/g>/g)) {
    const group = m[0], unitPts = m[1]!, inner = m[2]!;
    const ownId = /data-id="([^"]+)"/.exec(group)?.[1] ?? '';
    const mustBeOutside = /data-outside="1"/.test(group);
    const cx = +(/<circle cx="(-?[\d.]+)"/.exec(inner)?.[1] ?? '0');
    // The circle's own attributes: «cy» is the second one, so a pattern anchored on «<circle cy» never matched and every
    // badge was measured at the top of the sheet, where the sheet is empty and every badge looked clear.
    const cy = +(/<circle[^>]*\bcy="(-?[\d.]+)"/.exec(inner)?.[1] ?? '0');
    const r = +(/<circle[^>]*r="([\d.]+)"/.exec(inner)?.[1] ?? '0');
    const body = /<text[^>]*>([^<]*)<\/text>/.exec(inner)?.[1] ?? '';
    if (!r) continue;
    const box = (x: number, y: number): InkRect => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });
    const poly = unitPts.trim().split(/\s+/).map((q) => q.split(',').map(Number)).filter((q) => q.length === 2);
    if (free(box(cx, cy), unitPts)) {
      placed.push(box(cx, cy));
      // A badge that did not need to move can still be sitting over a cabinet that is not its own — a wall unit's
      // badge lands on the base run beneath it, and the paper then reads «7» over a corner. The rule the sheet can keep
      // is not «never over another unit» (the two layers share their space and always will): it is «either inside its
      // own body, or tied to it by a line». This is the second half of that rule for the badges that never moved.
      const insideOwn = poly.length >= 3 && (() => {
        let c = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const a4 = poly[i]!, b4 = poly[j]!;
          if ((a4[1]! > cy) !== (b4[1]! > cy) && cx < ((b4[0]! - a4[0]!) * (cy - a4[1]!)) / (b4[1]! - a4[1]!) + a4[0]!) c = !c;
        }
        return c;
      })();
      if (poly.length >= 3 && !insideOwn) {
        let best: { x: number; y: number } | null = null;
        let bestD = Infinity;
        for (let e = 0; e < poly.length; e++) {
          const a3 = poly[e]!, b3 = poly[(e + 1) % poly.length]!;
          const dxe = b3[0]! - a3[0]!, dye = b3[1]! - a3[1]!;
          const len2 = dxe * dxe + dye * dye || 1;
          const tt = Math.max(0, Math.min(1, ((cx - a3[0]!) * dxe + (cy - a3[1]!) * dye) / len2));
          const qx = a3[0]! + tt * dxe, qy = a3[1]! + tt * dye;
          const d2 = Math.hypot(qx - cx, qy - cy);
          if (d2 < bestD) { bestD = d2; best = { x: qx, y: qy }; }
        }
        if (best && bestD > r) {
          const dx2 = cx - best.x, dy2 = cy - best.y;
          const dd2 = Math.hypot(dx2, dy2) || 1;
          report.leaders++;
          moved.set(group, { cx, cy, leader: `<line x1="${best.x.toFixed(1)}" y1="${best.y.toFixed(1)}" x2="${(cx - (dx2 / dd2) * r).toFixed(1)}" y2="${(cy - (dy2 / dd2) * r).toFixed(1)}" stroke="#24303a" stroke-width="3" data-kind="label-leader" data-id="${esc(ownId)}"/>` });
        }
      }
      continue;
    }
    let at: { x: number; y: number } | null = null;
    // A badge that belongs outside stays outside: the inside of a corner is the carousel and the grip, and the inside
    // of a sink is its bowl. Searching inside for it is how it went back onto the symbol.
    if (!mustBeOutside && poly.length >= 3) {
      const xs = poly.map((q) => q[0]!), ys = poly.map((q) => q[1]!);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      let bestD = Infinity;
      for (let i = 0; i <= 16; i++) {
        for (let j = 0; j <= 16; j++) {
          const px = x0 + ((x1 - x0) * i) / 16, py = y0 + ((y1 - y0) * j) / 16;
          if (!insidePoly(poly, px, py)) continue;
          if (!free(box(px, py), unitPts)) continue;
          const d = Math.hypot(px - cx, py - cy);
          if (d < bestD) { bestD = d; at = { x: px, y: py }; }
        }
      }
    }
    if (!at && poly.length >= 3) {
      // Just outside a face of the body: from the middle of each edge, straight out. Measured from the centre of a
      // corner every candidate is still inside the L, so the search never left the cabinet.
      const mx0 = poly.reduce((s2, q) => s2 + q[0]!, 0) / poly.length;
      const my0 = poly.reduce((s2, q) => s2 + q[1]!, 0) / poly.length;
      let bestD = Infinity;
      for (let e = 0; e < poly.length; e++) {
        const a2 = poly[e]!, b2 = poly[(e + 1) % poly.length]!;
        const mx = (a2[0]! + b2[0]!) / 2, my = (a2[1]! + b2[1]!) / 2;
        let nx = mx - mx0, ny = my - my0;
        const nd = Math.hypot(nx, ny) || 1;
        nx /= nd; ny /= nd;
        for (const push of [r + 20, r + 45, r + 70, r + 95]) {
          const px = mx + nx * push, py = my + ny * push;
          if (!free(box(px, py), unitPts)) continue;
          const d = Math.hypot(px - cx, py - cy);
          if (d < bestD) { bestD = d; at = { x: px, y: py }; }
        }
      }
    }
    if (!at) {
      // Outside, hard against the unit: a leader may not run across the sheet, so the badge sits at the edge it left
      // and the line is a stub, never a walk.
      const cx0 = poly.length ? poly.reduce((s2, q) => s2 + q[0]!, 0) / poly.length : cx;
      const cy0 = poly.length ? poly.reduce((s2, q) => s2 + q[1]!, 0) / poly.length : cy;
      let bestD = Infinity;
      // A corner's body is full — carousel, grip, leaf — so its badge stands in the room on a leader. A hundred
      // millimetres is the ceiling, not the target: the search starts at the body and takes the first clear spot.
      for (let a = 0; a < 24; a++) {
        const ang = (a * Math.PI) / 12;
        for (let k = 1; k <= 6; k++) {
          const px = cx0 + Math.cos(ang) * (r + 22 * k);
          const py = cy0 + Math.sin(ang) * (r + 22 * k);
          if (!free(box(px, py), unitPts)) continue;
          const d = Math.hypot(px - cx, py - cy);
          if (d < bestD) { bestD = d; at = { x: px, y: py }; }
        }
      }
    }
    if (!at) { report.unfixable.push(body); placed.push(box(cx, cy)); continue; }
    report.moved++;
    let leader = '';
    // «الخط مايعديش جسم الوحدة»: it leaves from the corner of the body nearest the badge, so it never crosses the
    // cabinet to reach it.
    const from = poly.length >= 3
      ? poly.map((q) => ({ x: q[0]!, y: q[1]! })).reduce((best, q) => (Math.hypot(q.x - at!.x, q.y - at!.y) < Math.hypot(best.x - at!.x, best.y - at!.y) ? q : best), { x: cx, y: cy })
      : { x: cx, y: cy };
    const dx = at.x - from.x, dy = at.y - from.y;
    const dd = Math.hypot(dx, dy);
    // A short move still leaves the badge outside its own body: «either inside it, or tied to it by a line» is the
    // rule the sheet keeps, and a badge that moved 40 units off the body is as untied as one that moved 400.
    const inOwnNow = poly.length >= 3 && (() => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a5 = poly[i]!, b5 = poly[j]!;
        if ((a5[1]! > at!.y) !== (b5[1]! > at!.y) && at!.x < ((b5[0]! - a5[0]!) * (at!.y - a5[1]!)) / (b5[1]! - a5[1]!) + a5[0]!) c = !c;
      }
      return c;
    })();
    if (dd > r * 1.6 || !inOwnNow) {
      report.leaders++;
      leader = `<line x1="${from.x.toFixed(1)}" y1="${from.y.toFixed(1)}" x2="${(at.x - (dx / dd) * r).toFixed(1)}" y2="${(at.y - (dy / dd) * r).toFixed(1)}" stroke="#24303a" stroke-width="3" data-kind="label-leader" data-id="${esc(ownId)}"/>`;
    }
    moved.set(group, { cx: at.x, cy: at.y, leader });
    placed.push(box(at.x, at.y));
  }
  // The chain was distributed before the badges moved, so a number that sat clear of a badge's first home can end up on
  // the badge's real one. Each such number steps outward, away from the room, until it is clear of every badge and of
  // the other numbers — the same "one level per line" the chain already uses, applied to what actually moved.
  const hatchPath = /<path[^>]*fill="url\(#hatch[^"]*\)"[^>]*d="([^"]*)"/.exec(svg)?.[1] ?? '';
  const rings = hatchPath.split(/[Zz]/).map((r) => r.replace(/[A-Za-z]/g, ' ').trim()).filter(Boolean);
  const inner = rings[1] ?? rings[0] ?? '';
  const nums = inner.split(/\s+/).map((q) => q.split(',').map(Number)).filter((q) => q.length === 2 && q.every(Number.isFinite));
  const roomCx = nums.length ? nums.reduce((a2, q) => a2 + q[0]!, 0) / nums.length : 0;
  const roomCy = nums.length ? nums.reduce((a2, q) => a2 + q[1]!, 0) / nums.length : 0;
  const dimMoves = new Map<string, { x: number; y: number }>();
  const badgeBoxes = placed.map((b) => ({ x0: b.x0 - 8, y0: b.y0 - 8, x1: b.x1 + 8, y1: b.y1 + 8 }));
  for (const m of svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)) {
    const el = m[0], attrs = m[1]!, body = m[2]!.trim();
    if (!/class="dimtxt"/.test(attrs)) continue;
    const x0 = +(/ x="(-?[\d.]+)"/.exec(attrs)?.[1] ?? '0'), y0 = +(/ y="(-?[\d.]+)"/.exec(attrs)?.[1] ?? '0');
    const size = Math.abs(+(/font-size="([\d.]+)"/.exec(attrs)?.[1] ?? '1'));
    const turned = /rotate\(\s*-?(90|270)/.test(attrs);
    const w = Math.max(size, body.length * size * 0.66);
    const hw = (turned ? size : w) / 2, hh = (turned ? w : size * 1.24) / 2;
    const at = (px: number, py: number): InkRect => ({ x0: px - hw, y0: py - hh, x1: px + hw, y1: py + hh });
    const clear = (b: InkRect): boolean => !badgeBoxes.some((q) => overlapRect(b, q));
    if (clear(at(x0, y0))) continue;
    const ux = x0 - roomCx, uy = y0 - roomCy;
    const ud = Math.hypot(ux, uy) || 1;
    for (let k = 1; k <= 8; k++) {
      const px = x0 + (ux / ud) * 60 * k, py = y0 + (uy / ud) * 60 * k;
      if (!clear(at(px, py))) continue;
      dimMoves.set(el, { x: px, y: py });
      break;
    }
  }
  let outSvg = svg;
  for (const [el, m] of dimMoves) {
    outSvg = outSvg.replace(el, el.replace(/ x="-?[\d.]+"/, ` x="${m.x.toFixed(1)}"`).replace(/ y="-?[\d.]+"/, ` y="${m.y.toFixed(1)}"`));
  }
  for (const [group, m] of moved) {
    const rebuilt = group
      .replace(/<circle cx="-?[\d.]+" cy="-?[\d.]+"/, `<circle cx="${m.cx.toFixed(1)}" cy="${m.cy.toFixed(1)}"`)
      .replace(/<text x="-?[\d.]+" y="-?[\d.]+"/, `<text x="${m.cx.toFixed(1)}" y="${(m.cy + 0).toFixed(1)}"`);
    outSvg = outSvg.replace(group, m.leader + rebuilt);
  }
  return { svg: outSvg, report };
}

export function dropOverlappingText(svg: string): string {
  const RX = /<text\b[^>]*>[^<]*<\/text>/g;
  const all = [...svg.matchAll(RX)];
  const boxOf = (el: string): { x0: number; y0: number; x1: number; y1: number; dim: boolean } | null => {
    const x = /\bx="(-?[\d.]+)"/.exec(el);
    const y = /\by="(-?[\d.]+)"/.exec(el);
    const fs = /\bfont-size="(-?[\d.]+)"/.exec(el);
    if (!x || !y || !fs) return null;
    const text = el.replace(/<[^>]+>/g, '').trim();
    const size = Math.abs(+fs[1]!);
    const w = Math.max(size * 0.5, text.length * size * 0.56);
    const cx = +x[1]!, cy = +y[1]!;
    const dim = /class="dimtxt"/.test(el);
    // A label on a wall that runs up the page is printed rotated 90°, and its footprint is the box TURNED. Measured
    // unrotated it says a 3-glyph «250» is 3 wide and one tall when the paper has it one wide and three tall — and this
    // function does not only measure, it DELETES: a false overlap here drops a number off the sheet. Seven labels on the
    // plan are rotated; «250» and «20» read as overlapping sideways and do not overlap at all once turned.
    const turned = /rotate\(\s*-?(90|270)/.test(el);
    const hw = (turned ? size * 0.62 : w / 2), hh = (turned ? w / 2 : size * 0.62);
    return { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh, dim };
  };
  const kept: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  const hit = (b: { x0: number; y0: number; x1: number; y1: number }) =>
    kept.some((k) => b.x0 < k.x1 && k.x0 < b.x1 && b.y0 < k.y1 && k.y0 < b.y1);
  const drop = new Set<string>();
  // The dimension numbers first: they are the ones a client reads off the sheet.
  const ordered = [...all].sort((a, b) => Number(/class="dimtxt"/.test(b[0])) - Number(/class="dimtxt"/.test(a[0])));
  for (const m of ordered) {
    const el = m[0];
    const b = boxOf(el);
    if (!b) continue;
    if (hit(b)) {
      // A dimension number is never dropped: the chain is the drawing. What goes is the room's own label that ran
      // into it, and only that.
      if (!b.dim) drop.add(el);
      continue;
    }
    kept.push({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 });
  }
  if (!drop.size) return svg;
  let outSvg = svg;
  for (const el of drop) outSvg = outSvg.replace(el, '');
  return outSvg;
}

/**
 * «الليد بيشطّب البادج نصين»: no leader may cross another unit's number.
 *
 * `settleBadge` keeps a badge off the labels and the ink, and the leader is drawn after it — so the one line that ties a
 * badge to its cabinet was the one thing nothing checked. Measured on the shipped plan of `2400x2100`, four leaders
 * crossed a badge, one of them through its centre (W1-07 × «3»): a number with a line through it is a different number
 * to the fitter reading the page.
 *
 * The badge is what moves, and only around its own cabinet: a badge that wanders off its unit is worse than a line
 * through a number, because the reader then looks for a cabinet that is not there. Its leader follows it. When no spot
 * on the cabinet's perimeter is clear, the badge stays where it was.
 */
function leadersOffBadges(svg: string, debug = !!process.env.DEBUG_LEADERS): string {
  type Badge = { id: string; start: number; end: number; r: number; cx: number; cy: number; pts: Array<[number, number]>; block: string };
  const badges: Badge[] = [];
  const openRe = /<g data-kind="unit-badge"[^>]*>/g;
  for (let m = openRe.exec(svg); m; m = openRe.exec(svg)) {
    const open = m[0];
    const id = /data-id="([^"]*)"/.exec(open)?.[1] ?? '';
    const r = Number(/data-r="([\d.]+)"/.exec(open)?.[1] ?? 0);
    const ptsRaw = /data-pts="([^"]*)"/.exec(open)?.[1] ?? '';
    if (!r || !ptsRaw) continue;
    const tag = /<\/?g\b[^>]*>/g;
    tag.lastIndex = m.index + open.length;
    let depth = 1;
    let close = -1;
    for (let t = tag.exec(svg); t; t = tag.exec(svg)) {
      depth += t[0].startsWith('</') ? -1 : 1;
      if (depth === 0) { close = t.index + t[0].length; break; }
    }
    if (close < 0) continue;
    const block = svg.slice(m.index, close);
    const circle = /<circle cx="([-\d.]+)" cy="([-\d.]+)"/.exec(block);
    if (!circle) continue;
    const pts = ptsRaw.trim().split(/\s+/).map((q) => q.split(',').map(Number) as [number, number]).filter((q) => q.length === 2 && q.every(Number.isFinite));
    badges.push({ id, start: m.index, end: close, r, cx: Number(circle[1]), cy: Number(circle[2]), pts, block });
  }
  if (badges.length < 2) return svg;
  const leaders = [...svg.matchAll(/<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"[^>]*data-kind="label-leader"[^>]*data-id="([^"]*)"\/>/g)]
    .map((m) => ({ id: m[5]!, a: [+m[1]!, +m[2]!] as [number, number], b: [+m[3]!, +m[4]!] as [number, number], raw: m[0] }));
  if (!leaders.length) return svg;
  const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
    const dx = bx - ax, dy = by - ay;
    const L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };
  const AIR = 24;
  const crossedBy = (id: string, x: number, y: number, r: number): boolean =>
    leaders.some((l) => l.id !== id && segDist(x, y, l.a[0], l.a[1], l.b[0], l.b[1]) < r + AIR);
  const edits: Array<{ start: number; end: number; text: string }> = [];
  const moved = new Map<string, { x: number; y: number }>();
  for (const b of badges) {
    if (!crossedBy(b.id, b.cx, b.cy, b.r)) continue;
    const cx0 = b.pts.reduce((a, q) => a + q[0], 0) / Math.max(1, b.pts.length);
    const cy0 = b.pts.reduce((a, q) => a + q[1], 0) / Math.max(1, b.pts.length);
    const own = leaders.find((l) => l.id === b.id);
    const from = own ? (Math.hypot(own.a[0] - b.cx, own.a[1] - b.cy) > Math.hypot(own.b[0] - b.cx, own.b[1] - b.cy) ? own.a : own.b) : null;
    const cands: Array<{ x: number; y: number; d: number }> = [];
    for (let ring = 0; ring < 5; ring += 1) {
      const out = b.r + 16 + ring * (2 * b.r + 18);
      for (let i = 0; i < b.pts.length; i += 1) {
        const p0 = b.pts[i]!;
        const p1 = b.pts[(i + 1) % b.pts.length]!;
        const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
        const steps = Math.max(2, Math.round(len / 50));
        for (let k = 0; k <= steps; k += 1) {
          const x = p0[0] + ((p1[0] - p0[0]) * k) / steps;
          const y = p0[1] + ((p1[1] - p0[1]) * k) / steps;
          let nx = -(p1[1] - p0[1]) / len;
          let ny = (p1[0] - p0[0]) / len;
          if ((x - cx0) * nx + (y - cy0) * ny < 0) { nx = -nx; ny = -ny; }
          cands.push({ x: x + nx * out, y: y + ny * out, d: Math.hypot(x + nx * out - b.cx, y + ny * out - b.cy) });
        }
      }
    }
    cands.sort((p, q) => p.d - q.d);
    const spot = cands.find((c) => !crossedBy(b.id, c.x, c.y, b.r)
      && !badges.some((o) => o.id !== b.id && Math.hypot(o.cx - c.x, o.cy - c.y) < o.r + b.r + 18)
      && (!from || !badges.some((o) => o.id !== b.id && segDist(o.cx, o.cy, from[0], from[1], c.x, c.y) < o.r + AIR)));
    if (debug) console.log('[leaders]', b.id, 'r', b.r, 'cands', cands.length, 'spot', spot ? `${spot.x.toFixed(0)},${spot.y.toFixed(0)}` : 'NONE');
    if (!spot) continue;
    moved.set(b.id, { x: spot.x, y: spot.y });
    const block = b.block
      .replace(/<circle cx="[-\d.]+" cy="[-\d.]+"/, `<circle cx="${spot.x.toFixed(1)}" cy="${spot.y.toFixed(1)}"`)
      .replace(/<text x="[-\d.]+" y="[-\d.]+"/, `<text x="${spot.x.toFixed(1)}" y="${(spot.y + b.r * 0.36).toFixed(1)}"`);
    edits.push({ start: b.start, end: b.end, text: block });
  }
  if (!moved.size) return svg;
  // Rewritten by ID, not by offset: the ids are unique on the drawing and an offset is invalidated by every edit before
  // it — the first version of this pass rewrote one badge and left the next one where it was, silently.
  let outSvg = svg;
  for (const [id, to] of moved) {
    const b = badges.find((x) => x.id === id)!;

    const badgeRe = new RegExp(`(<g data-kind="unit-badge" data-id="${id}"[^>]*>)([\\s\\S]*?)(</g>)`);
    outSvg = outSvg.replace(badgeRe, (_m, open: string, body: string, close: string) => open
      + body
        // EVERY circle in the group moves: the badge is drawn as a white halo and then the ring, and replacing the
        // first one left the ring where it was while the halo stepped aside.
        .replace(/<circle cx="[-\d.]+" cy="[-\d.]+"/g, `<circle cx="${to.x.toFixed(1)}" cy="${to.y.toFixed(1)}"`)
        .replace(/<text x="[-\d.]+" y="[-\d.]+"/, `<text x="${to.x.toFixed(1)}" y="${(to.y + b.r * 0.36).toFixed(1)}"`)
      + close);
    // Its own leaders follow it, each from its own fixed end — a unit can carry two (a wall unit shows its face and
    // its depth side), and both were being pointed at the same place.
    const lineRe = new RegExp(`<line x1="([-\\d.]+)" y1="([-\\d.]+)" x2="([-\\d.]+)" y2="([-\\d.]+)"([^>]*data-kind="label-leader" data-id="${id}"\\/>)`, 'g');
    outSvg = outSvg.replace(lineRe, (whole: string, x1: string, y1: string, x2: string, y2: string, tail: string) => {
      const a: [number, number] = [Number(x1), Number(y1)];
      const c: [number, number] = [Number(x2), Number(y2)];
      const far = Math.hypot(a[0] - b.cx, a[1] - b.cy) > Math.hypot(c[0] - b.cx, c[1] - b.cy) ? a : c;
      const near = far === a ? c : a;
      const dx = to.x - far[0], dy = to.y - far[1];
      const d = Math.hypot(dx, dy) || 1;
      const ex = to.x - (dx / d) * (b.r + 4);
      const ey = to.y - (dy / d) * (b.r + 4);
      const head = far === a ? `x1="${x1}" y1="${y1}"` : `x2="${x2}" y2="${y2}"`;
      void near;
      return `<line ${head} ${far === a ? `x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}"` : `x1="${ex.toFixed(1)}" y1="${ey.toFixed(1)}"`}${tail}`;
    });
  }
  return outSvg;
}
