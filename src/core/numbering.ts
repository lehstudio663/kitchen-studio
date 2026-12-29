import { layerOf } from './units';
import { wallFrames } from './room';
import type { Project, Unit } from './types';

/**
 * «كل وحدة ليها رقم، والرقم ده ظاهر على المسقط والواجهة وجدول الوحدات بنفس الرقم».
 *
 * One numbering for the whole kitchen, computed once and read by every drawing. It was per wall: the elevation restarted
 * at 1 on each wall and the plan carried no number at all, so a number on the sheet did not identify a cabinet — «رقم 1»
 * was four different units. The count runs wall by wall, base run first and then the uppers, in the order they stand along
 * the wall, and it skips the 20 mm spacers: those are fillers, not items to build.
 */
export function unitNumbers(p: Project): Map<string, number> {
  const out = new Map<string, number>();
  const frames = wallFrames(p.room);
  const order = (a: Unit, b: Unit): number => (Number(layerOf(a) === 'wall') - Number(layerOf(b) === 'wall')) || alongOf(a) - alongOf(b);
  let n = 0;
  for (const f of frames) {
    const onWall = p.units.filter((u): u is Extract<Unit, { shape: 'straight' }> => u.shape === 'straight' && u.wall === f.index && !u.panel);
    for (const u of onWall.sort(order)) out.set(u.id, ++n);
  }
  // A corner belongs to a vertex and stands on two walls at once: it is numbered after the runs, so the same cabinet
  // carries the same number on both elevations.
  for (const u of p.units.filter((u) => u.shape === 'corner' && !u.panel)) out.set(u.id, ++n);
  for (const u of p.units.filter((u) => u.shape === 'free' && !u.panel)) out.set(u.id, ++n);
  return out;
}

const alongOf = (u: Unit): number => (u.shape === 'straight' ? u.along : 0);
