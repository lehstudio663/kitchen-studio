import { unitSpans } from './units';
import { wallFrames } from './room';
import type { Project } from './types';

/**
 * «W2-03» — the wall, then the order along it.
 *
 * Two cabinets can carry the same name: his kitchen has «ركنة L بضلفتين» twice and «ركنة L علوي» twice, so a line
 * that says only the name sends the fitter to a coin toss. The ref is generated, never typed, and never replaces the
 * name he gave the unit: the name stays on the drawing and the ref sits beside it.
 */
export function unitRefs(p: Project): Map<string, string> {
  const walls = wallFrames(p.room).length;
  const placed: Array<{ id: string; wall: number; at: number; layer: string }> = [];
  for (const u of p.units) {
    const span = unitSpans(p.room, u).filter((s) => s.wall >= 0 && s.wall < walls).sort((a, b) => a.wall - b.wall)[0];
    if (!span) continue; // A free body stands on no wall: no wall ref to give it.
    placed.push({ id: u.id, wall: span.wall, at: span.from, layer: u.shape === 'straight' ? String(u.elevation) : '' });
  }
  placed.sort((a, b) => a.wall - b.wall || a.at - b.at || a.layer.localeCompare(b.layer) || a.id.localeCompare(b.id));
  const out = new Map<string, string>();
  const count = new Map<number, number>();
  for (const u of placed) {
    const n = (count.get(u.wall) ?? 0) + 1;
    count.set(u.wall, n);
    out.set(u.id, `W${u.wall + 1}-${String(n).padStart(2, '0')}`);
  }
  // A free body stands on no wall, and it used to get no ref at all: the door table printed «جزيرة · ضلفة 1» and
  // «بار · ضلفة 1» with nothing to tell one island from another, or an island from a bar. Measured on the island
  // kitchen (kitchenD): 6 of 17 rows carried no code. A name is not an identity. Free bodies get their own series,
  // ordered by id so the ref does not move when a wall is edited.
  const free = p.units.filter((u) => !out.has(u.id)).sort((a, b) => a.id.localeCompare(b.id));
  free.forEach((u, i) => out.set(u.id, `F${i + 1}`));
  return out;
}

/** «W2-03 · حيطة ٢ · ٤٢٠ مم من الركنة» — where on the wall the unit starts, so the ref can be found on the drawing. */
export function unitRefLine(p: Project, unitId: string): string {
  const ref = unitRefs(p).get(unitId) ?? '';
  const u = p.units.find((x) => x.id === unitId);
  if (!u) return ref;
  const span = unitSpans(p.room, u).sort((a, b) => a.wall - b.wall)[0];
  if (!span) return ref;
  return `${ref} · حيطة ${span.wall + 1} · ${Math.round(span.from)} مم من الركنة`;
}
