import type { Unit } from './types';

/**
 * The front of a unit, as a list of slots in unit-local millimetres (x from the left edge, y from the bottom).
 * This is the single description that the elevations, the 3D fronts and any future aluminium list read,
 * so a door leaf or a drawer is never guessed twice.
 */
export type FrontKind = 'door' | 'drawer';

export interface FrontSlot {
  kind: FrontKind;
  /** 0-based, left to right within its own band. */
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const FRONT_GAP = 3;

/** Number of door leaves: `leaves` if set, else `doors`, else 0. */
export function leafCount(u: Unit): number {
  if (u.shape === 'corner') return 0;
  return Math.max(0, Math.round(u.leaves ?? u.doors ?? 0));
}

export function doorFace(u: Unit): 'glass' | 'panel' {
  if (u.doorType) return u.doorType;
  return u.glass ? 'glass' : 'panel';
}

/** Leaf widths in mm. Explicit widths are used as given; otherwise the clear width is split equally. */
export function leafWidths(u: Unit, gap = FRONT_GAP): number[] {
  const n = leafCount(u);
  if (n === 0 || u.shape === 'corner') return [];
  const clear = u.width - (n + 1) * gap;
  const given = u.leafWidths;
  if (given && given.length === n) return given.slice();
  const each = clear / n;
  return Array.from({ length: n }, () => each);
}

/** Why the leaf widths are wrong, or null. Used by validation so a broken front is reported, not drawn. */
export function frontsProblem(u: Unit, gap = FRONT_GAP): string | null {
  if (u.shape === 'corner') return null;
  const n = leafCount(u);
  if (u.leafWidths && u.leafWidths.length !== n) return `leafWidths has ${u.leafWidths.length} widths for ${n} leaves`;
  if (u.leafWidths && u.leafWidths.some((w) => !(w > 0))) return 'a leaf width is zero or negative';
  if (n > 0) {
    const sum = leafWidths(u, gap).reduce((a, b) => a + b, 0) + (n + 1) * gap;
    if (Math.abs(sum - u.width) > 0.5) return `leaf widths add up to ${Math.round(sum)} mm, the unit is ${u.width} mm`;
  }
  const drawers = Math.max(0, Math.round(u.drawers ?? 0));
  if (n > 0 && drawers > 0 && drawers >= Math.max(1, Math.round(u.height / 150))) {
    return `too many drawers (${drawers}) for a ${u.height} mm front`;
  }
  return null;
}

/**
 * Door leaves and drawer fronts, laid out bottom-up. Drawers sit in one band (top or bottom), doors fill
 * the rest; when a unit has only drawers the whole front is the drawer bank.
 */
export function frontLayout(u: Unit, gap = FRONT_GAP): FrontSlot[] {
  if (u.shape === 'corner') return [];
  const W = u.width;
  const H = u.height;
  const drawers = Math.max(0, Math.round(u.drawers ?? 0));
  const leaves = leafCount(u);
  const out: FrontSlot[] = [];
  if (leaves === 0 && drawers === 0) return out;

  if (leaves === 0) {
    const dh = (H - (drawers + 1) * gap) / drawers;
    for (let i = 0; i < drawers; i++) {
      out.push({ kind: 'drawer', index: i, x: gap, y: H - gap - (i + 1) * dh - i * gap, w: W - 2 * gap, h: dh });
    }
    return out;
  }

  // Door band and drawer band share the height: drawers get one equal share each, doors the rest.
  const shares = drawers + 1;
  const bandH = (H - (shares + 1) * gap) / shares;
  const drawerTop = (u.drawerAt ?? 'top') === 'top';
  const drawerH = drawers * bandH + Math.max(0, drawers - 1) * gap;
  const doorH = H - drawerH - 2 * gap - (drawers ? gap : 0);
  const doorY = drawerTop ? gap : gap + drawerH + gap;
  const widths = leafWidths(u, gap);
  let x = gap;
  widths.forEach((w, i) => {
    out.push({ kind: 'door', index: i, x, y: doorY, w, h: doorH });
    x += w + gap;
  });
  for (let i = 0; i < drawers; i++) {
    const y = drawerTop ? H - gap - (i + 1) * bandH - i * gap : gap + i * (bandH + gap);
    out.push({ kind: 'drawer', index: i, x: gap, y, w: W - 2 * gap, h: bandH });
  }
  return out;
}
