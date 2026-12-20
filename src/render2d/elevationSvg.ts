import { fmtMm } from '../core/format';
import { cornerFronts } from '../core/fronts';
import { endRadiusOf, frontsOf } from '../core/fronts2';
import { wallFrames } from '../core/room';
import type { CornerUnit, Project, StraightUnit } from '../core/types';
import { layerOf } from '../core/units';
import { carriesWorktop, worktopOf } from '../core/worktop';
import { openingEnds } from '../core/openings';
import { pointEnds, pointsOf, pointKindOf } from '../core/points';
import { boxesOverlap, labelBox, type Box } from './labelPlace';
import { finishesOf } from '../core/finish';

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
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function elevationSvg(p: Project, wall: number, opt: ElevOptions = {}): string {
  const { fontScale = 2.2, showDimensions = true, frame = 45 } = opt;
  const frames = wallFrames(p.room);
  const f = frames[wall];
  const fin = finishesOf(p);
  if (!f) throw new Error(`No wall ${wall}`);
  const L = f.length;
  const H = p.ceilingHeight;
  const wallOpens = p.openings.filter((o) => o.wall === wall);
  const pad = showDimensions ? (wallOpens.length ? 1300 + (wallOpens.length - 1) * 260 : 1000) : 200;
  const vb = { x: -pad, y: -pad, w: L + pad * 2, h: H + pad * 2 };
  const out: string[] = [];
  // SVG y grows down: floor is at H, ceiling at 0.
  const y = (mm: number) => H - mm;
  const rect = (x: number, yb: number, w: number, h: number, cls: string, extra = '') =>
    `<rect x="${x.toFixed(1)}" y="${y(yb + h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" class="${cls}" ${extra}/>`;
  // Measurements always use a face where 1 cannot be read as I, and Western digits throughout.
  const text = (x: number, yb: number, s: string, size = 70, cls = 'dim') =>
    `<text x="${x.toFixed(1)}" y="${y(yb).toFixed(1)}" font-size="${size * fontScale}" class="${cls}" text-anchor="middle" direction="ltr" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${esc(s)}</text>`;

  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" width="${vb.w / 4}" height="${vb.h / 4}" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif">`,
  );
  out.push(`<defs><style>.wall{fill:#FBF9F5;stroke:#222;stroke-width:14}.unit{fill:${fin.base.colour};stroke:#1f2933;stroke-width:9}.wallu{fill:${fin.wall.colour};stroke:#B4552A;stroke-width:7;stroke-dasharray:45 25}.nameb{fill:#fff}.leaf{fill:none;stroke:#222;stroke-width:7}.glass{fill:#CFE8F5;fill-opacity:.55;stroke:#1565C0;stroke-width:5}.drawer{fill:#fff;stroke:#222;stroke-width:6}.open{fill:#fff;stroke:#1565C0;stroke-width:6}.dim{fill:#1565C0;font-size:70px}.name{fill:#222}.corner{fill:${fin.base.colour};stroke:#1f2933;stroke-width:9}.corneru{fill:${fin.wall.colour};stroke:#B4552A;stroke-width:7;stroke-dasharray:45 25}.sep{fill:#3d3a33;stroke:#1f2933;stroke-width:6}.work{fill:#CDBF9F;stroke:#1f2933;stroke-width:8}.chip{fill:#ffffff;stroke:#B4552A;stroke-width:3}.curve{fill:#00000014;stroke:#B4552A;stroke-width:6;stroke-dasharray:24 16}</style></defs>`,
  );
  out.push(`<rect x="0" y="0" width="${L.toFixed(1)}" height="${H.toFixed(1)}" class="wall" data-kind="wall"/>`);

  const openingOut: string[] = [];

  // Units on this wall, base and tall first, then wall units.
  const onWall = p.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.wall === wall)
    .sort((a, b) => Number(layerOf(a) === 'wall') - Number(layerOf(b) === 'wall'));
  // The radius labels are drawn after every unit on the wall, so no neighbouring body can cover them.
  const curveOut: string[] = [];
  for (const u of onWall) {
    if (u.panel) {
      // A 20 mm separator would vanish at drawing scale, so it is drawn at a minimum readable width,
      // centred on its true position, and always labelled with its real thickness.
      const drawn = Math.max(u.width, 70);
      const cx = u.along + u.width / 2;
      out.push(rect(cx - drawn / 2, u.elevation, drawn, u.height, 'sep', `data-kind="panel" data-id="${esc(u.id)}"`));
      out.push(text(cx, u.elevation + u.height + 90, String(u.width), 46, 'name'));
      continue;
    }
    out.push(rect(u.along, u.elevation, u.width, u.height, layerOf(u) === 'wall' ? 'wallu' : 'unit', `data-kind="unit" data-id="${esc(u.id)}"`));
    // A curved end recedes: the flat face stops where the arc begins, and the band behind it is the curve
    // seen from the front. Drawn and labelled with its radius so the fitter reads it off the elevation.
    const rStart = endRadiusOf(u, 'start');
    const rEnd = endRadiusOf(u, 'end');
    for (const pair of [['start', rStart], ['end', rEnd]] as const) {
      const end = pair[0], r = pair[1];
      if (r <= 0) continue;
      const xa = end === 'start' ? u.along : u.along + u.width - r;
      curveOut.push(rect(xa, u.elevation, r, u.height, 'curve', `data-kind="curve" data-id="${esc(u.id)}" data-end="${end}"`));
      // On a small chip just clear of the unit: above a base run, below a wall unit. The band itself is too
      // narrow for type, and the unit's own name already has its place.
      const above = layerOf(u) !== 'wall';
      const ly = above ? u.elevation + u.height + 110 : u.elevation - 90;
      curveOut.push(rect(xa + r / 2 - 85, ly - 60, 170, 72, 'chip', ''));
      curveOut.push(text(xa + r / 2, ly, `R${r}`, 46, 'name'));
    }
    // the marble sits on the base units, at the thickness the model carries
    if (carriesWorktop(u)) {
      out.push(rect(u.along + rStart, u.elevation + u.height, Math.max(0, u.width - rStart - rEnd), worktopOf(p).thickness, 'work', `data-kind="worktop" data-id="${esc(u.id)}"`));
    }
    // The fronts come from the unit's own data (frontsOf), the same list scene.json and the GLB carry, so
    // the wall the fitter builds from and the render cannot disagree about a door or a drawer.
    const fronts = frontsOf(u);
    for (const s of fronts) {
      const x = u.along + s.x;
      const yb = u.elevation + s.y;
      if (s.kind === 'drawer') {
        out.push(rect(x, yb, s.width, s.height, 'drawer', `data-kind="drawer" data-id="${esc(u.id)}"`));
        if (s.handle !== 'none') {
          const hw = Math.min(s.width - 60, 160);
          out.push(`<line x1="${(x + s.width / 2 - hw / 2).toFixed(1)}" y1="${y(yb + s.height - 45).toFixed(1)}" x2="${(x + s.width / 2 + hw / 2).toFixed(1)}" y2="${y(yb + s.height - 45).toFixed(1)}" stroke="#222" stroke-width="7" data-kind="handle"/>`);
        }
      } else if (s.kind === 'panel') {
        out.push(rect(x, yb, s.width, s.height, 'leaf', `data-kind="frontpanel" data-id="${esc(u.id)}"`));
      } else {
        out.push(rect(x, yb, s.width, s.height, 'leaf', `data-kind="leaf" data-id="${esc(u.id)}"`));
        const inset = Math.min(frame, s.width / 4, s.height / 4);
        const face = s.face ?? u.doorType ?? (u.glass ? 'glass' : 'panel');
        out.push(rect(x + inset, yb + inset, s.width - inset * 2, s.height - inset * 2, face === 'glass' ? 'glass' : 'leaf', 'data-kind="infill"'));
        if (s.hinge) {
          const hx = s.hinge === 'left' ? x + 6 : x + s.width - 6;
          out.push(`<line x1="${hx.toFixed(1)}" y1="${y(yb + 10).toFixed(1)}" x2="${hx.toFixed(1)}" y2="${y(yb + Math.min(220, s.height * 0.3)).toFixed(1)}" stroke="#222" stroke-width="9" data-kind="hinge"/>`);
        }
      }
    }
    // A name never wider than the unit it belongs to: narrow units get small type, not an overlap.
    if (u.width >= 200) {
      const wallLayer = layerOf(u) === 'wall';
      // The type must fit inside the unit's own width once fontScale is applied.
      const size = Math.min(55, u.width / (Math.max(3, u.name.length) * 0.6 * fontScale));
      // A wall unit is short: its name goes above it, never across its own door leaves.
      const ty = wallLayer ? u.elevation + u.height + 140 : u.elevation + u.height / 2;
      out.push(text(u.along + u.width / 2, ty, u.name, size, wallLayer ? 'name' : 'nameb'));
    }
  }
  out.push(...curveOut);

  // Corner units: the leg that lands on this wall, projected straight on.
  const corners = p.units.filter((u): u is CornerUnit => u.shape === 'corner');
  for (const c of corners) {
    const n = frames.length;
    const prev = (c.vertex - 1 + n) % n;
    if (c.vertex === wall) out.push(rect(0, c.elevation, c.legA, c.height, layerOf(c) === 'wall' ? 'corneru' : 'corner', `data-kind="corner" data-id="${esc(c.id)}"`));
    if (prev === wall) out.push(rect(L - c.legB, c.elevation, c.legB, c.height, layerOf(c) === 'wall' ? 'corneru' : 'corner', `data-kind="corner" data-id="${esc(c.id)}"`));
    if (carriesWorktop(c)) {
      if (c.vertex === wall) out.push(rect(0, c.elevation + c.height, c.legA, worktopOf(p).thickness, 'work', `data-kind="worktop" data-id="${esc(c.id)}"`));
      if (prev === wall) out.push(rect(L - c.legB, c.elevation + c.height, c.legB, worktopOf(p).thickness, 'work', `data-kind="worktop" data-id="${esc(c.id)}"`));
    }
    // the L corner's leaves, read from cornerFronts so the elevation never guesses the split
    if (c.cornerKind === 'lFold') {
      for (const leaf of cornerFronts(c)) {
        const onThisWall = leaf.side === 'A' ? c.vertex === wall : prev === wall;
        if (!onThisWall) continue;
        const x = leaf.side === 'A' ? leaf.along : L - c.legB + leaf.along;
        const yb = c.elevation + (c.height - leaf.height) / 2;
        out.push(rect(x, yb, leaf.width, leaf.height, 'leaf', `data-kind="leaf" data-id="${esc(c.id)}" data-side="${leaf.side}"`));
        const inset = Math.min(frame, leaf.width / 4, leaf.height / 4);
        out.push(rect(x + inset, yb + inset, leaf.width - inset * 2, leaf.height - inset * 2, leaf.face === 'glass' ? 'glass' : 'leaf', 'data-kind="infill"'));
      }
    }
  }

  // Openings last, so a window reads over the units in front of it.
  for (const o of p.openings) {
    if (o.wall !== wall) continue;
    openingOut.push(rect(o.along, o.sill, o.width, o.head - o.sill, 'open', `data-kind="opening" data-id="${esc(o.id)}"`));
    openingOut.push(`<line x1="${o.along}" y1="${y(o.sill)}" x2="${o.along + o.width}" y2="${y(o.sill)}" stroke="#1565C0" stroke-width="10"/>`);
    openingOut.push(text(o.along + o.width / 2, o.sill + (o.head - o.sill) / 2, `${fmtMm(o.width)} × ${fmtMm(o.head - o.sill)}`, 60));
  }
  out.push(...openingOut);

  // Water, gas and electric points on this wall: a marker at its true height, with the two distances that
  // place it along the wall, from the start corner and from the end corner.
  // What is already printed on this wall and must not be printed over: each opening's size, then the numbers
  // of the points placed before this one.
  const taken: Box[] = [];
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
    while (taken.some((t) => boxesOverlap(lbox, t)) && ly < pt.height + 190 + 8 * fs) {
      ly += fs * 1.6;
      lbox = labelBox(pt.along, ly, labelText, fs);
    }
    taken.push(lbox);
    out.push(
      `<g data-kind="point" data-point-kind="${pt.kind}" data-id="${esc(pt.id)}">` +
        // The same small mark as the plan: it marks the position, the number beside it carries the reading.
        `<circle cx="${pt.along.toFixed(1)}" cy="${y(pt.height).toFixed(1)}" r="${30 * fontScale}" fill="${k.colour}" stroke="#fff" stroke-width="${6 * fontScale}"/>` +
        `<text x="${pt.along.toFixed(1)}" y="${(y(pt.height) + 11 * fontScale).toFixed(1)}" font-size="${30 * fontScale}" text-anchor="middle" fill="#fff">${esc(k.short)}</text>` +
        `<text x="${pt.along.toFixed(1)}" y="${y(ly).toFixed(1)}" font-size="${fs}" text-anchor="middle" fill="${k.colour}" stroke="#ffffff" stroke-width="${8 * fontScale}" paint-order="stroke" direction="ltr" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${esc(labelText)}</text>` +
        `</g>`,
    );
  }

  // Dimension strips: base widths below the floor, wall-unit widths above the ceiling, the wall length
  // under the base strip. Nothing is drawn over the drawing itself, so a window or a door never has a
  // number sitting across it.
  if (showDimensions) {
    // Labels that do not fit their own segment step out to a second row with a leader, so two narrow
    // pieces side by side can never print on top of each other.
    const placed: Array<{ x0: number; x1: number; row: number }> = [];
    for (const u of onWall) {
      if (u.width < 1) continue;
      const wallLayer = layerOf(u) === 'wall';
      const lineY = wallLayer ? H + 110 : -110;
      const label = fmtMm(u.width);
      const need = label.length * 60 * fontScale * 0.6 + 40;
      let row = 0;
      const x0 = u.along;
      const x1 = u.along + u.width;
      const collides = (r: number): boolean => placed.some((q) => q.row === r && x0 < q.x1 && q.x0 < x1);
      if (need > u.width || collides(0)) {
        row = collides(1) ? 2 : 1;
      }
      placed.push({ x0, x1, row });
      const textY = (wallLayer ? H + 210 : -200) + (wallLayer ? 1 : -1) * row * 150;
      out.push(`<line x1="${x0}" y1="${y(lineY)}" x2="${x1}" y2="${y(lineY)}" stroke="#1565C0" stroke-width="4"/>`);
      if (row > 0) out.push(`<line x1="${(x0 + x1) / 2}" y1="${y(lineY)}" x2="${(x0 + x1) / 2}" y2="${y(textY)}" stroke="#1565C0" stroke-width="3"/>`);
      out.push(text((x0 + x1) / 2, textY, label, 60));
    }
    out.push(`<line x1="0" y1="${y(-360)}" x2="${L}" y2="${y(-360)}" stroke="#1565C0" stroke-width="6"/>`);
    out.push(text(L / 2, -440, `${fmtMm(L)}`, 75));
    out.push(`<line x1="${L + 260}" y1="${y(0)}" x2="${L + 260}" y2="${y(H)}" stroke="#1565C0" stroke-width="6"/>`);
    out.push(text(L + 380, H / 2, `${fmtMm(H)}`, 75));

    // Every opening on this wall, measured from both ends of the wall at once: each number starts at its
    // own end corner, so the two can be told apart at a glance and neither has to be worked out by hand.
    if (wallOpens.length) {
      // Above the ceiling, clear of the unit strips below the floor and of the legend, so nothing overlaps;
      // one row per opening on the wall, so two openings close together cannot print over each other.
      for (const [oi, o] of wallOpens.entries()) {
        const lineY = H + 560 + oi * 260;
        const ends = openingEnds(p.room, o);
        const tick = (x: number): string =>
          `<line x1="${x}" y1="${y(lineY - 45)}" x2="${x}" y2="${y(lineY + 45)}" stroke="#0f766e" stroke-width="5"/>`;
        out.push(`<g data-kind="open-end" data-id="${esc(o.id)}">`);
        if (ends.fromStart >= 1) {
          out.push(`<line x1="0" y1="${y(lineY)}" x2="${o.along}" y2="${y(lineY)}" stroke="#0f766e" stroke-width="6"/>`);
          out.push(tick(0), tick(o.along));
          out.push(`<text x="${(o.along / 2).toFixed(1)}" y="${y(lineY - 90).toFixed(1)}" font-size="${60 * fontScale}" fill="#0f766e" text-anchor="middle" direction="ltr" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${esc(fmtMm(ends.fromStart))}</text>`);
        }
        if (ends.fromEnd >= 1) {
          out.push(`<line x1="${o.along + o.width}" y1="${y(lineY)}" x2="${L}" y2="${y(lineY)}" stroke="#0f766e" stroke-width="6"/>`);
          out.push(tick(o.along + o.width), tick(L));
          out.push(`<text x="${((o.along + o.width + L) / 2).toFixed(1)}" y="${y(lineY - 90).toFixed(1)}" font-size="${60 * fontScale}" fill="#0f766e" text-anchor="middle" direction="ltr" font-family="'Roboto Mono','DejaVu Sans Mono',ui-monospace,monospace">${esc(fmtMm(ends.fromEnd))}</text>`);
        }
        out.push('</g>');
      }
    }
  }

  // The same two-category key the plan carries, so a page read on its own still says which is which.
  const legend = (cls: string, x: number, label: string): void => {
    out.push(rect(x, -760, 220, 180, cls, 'data-kind="legend"'));
    out.push(text(x + 220 + 330, -675, label, 95, 'name'));
  };
  legend('unit', 0, 'سفلي');
  if (pointsOf(p).some((q) => q.wall === wall)) {
    out.push(`<text x="0" y="${y(-880).toFixed(1)}" font-size="${60 * fontScale}" fill="#222">م ميه · غ غاز · ك كهربا — الرقمين: من أول الحيطة / من آخرها</text>`);
  }
  legend('wallu', 1250, 'علوي');

  // An elevation is what he sees standing in the room looking at that wall, so along=0 is on his RIGHT.
  // The drawing is built in wall coordinates and mirrored inside the svg; each text element is flipped back
  // about its own anchor so the words and numbers stay upright and readable.
  const open = out.shift()!;
  const body = out.join('').replace(/<text ([^>]*)>/g, (m: string, attrs: string) => {
    const x = /x="(-?[\d.]+)"/.exec(attrs)?.[1];
    if (x === undefined) return m;
    return `<text ${attrs} transform="translate(${(2 * Number(x)).toFixed(1)} 0) scale(-1 1)">`;
  });
  return `${open}<g transform="translate(${L.toFixed(1)} 0) scale(-1 1)">${body}</g></svg>`;
}

/** Elevations for every wall, in order. */
export function allElevations(p: Project, opt: ElevOptions = {}): string[] {
  return wallFrames(p.room).map((f) => elevationSvg(p, f.index, opt));
}
