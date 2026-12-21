import type { Layer, Project } from './types';

/**
 * Two-tone cabinetry: the base run and the upper run can be different finishes, which is what two of his
 * reference kitchens do. This is the one reader every drawing and export goes through, so the elevations, the
 * 3D and the exported GLB cannot show three different colours for the same run. The plan stays schematic: it is
 * read for measurements, and colour there fights the dimension lines.
 */
export interface Finish {
  /** What he calls it, so a named aluminium is not "colour 3". */
  name: string;
  /** Any CSS colour; the 3D and the GLB convert it to a hex number. */
  colour: string;
  /** Panel or glass fronts for this run. */
  face: 'panel' | 'glass';
}

export interface Finishes {
  base: Finish;
  wall: Finish;
}

/** Today's colours exactly, so every project written before this feature opens looking identical. */
export const DEFAULT_FINISHES: Finishes = {
  base: { name: 'بنّي', colour: '#8C7A55', face: 'panel' },
  wall: { name: 'أوف وايت', colour: '#FFFDF6', face: 'panel' },
};

/** The presets he starts from; a custom colour with its own name is always allowed on top. */
export const FINISH_PRESETS: Finish[] = [
  { name: 'بنّي', colour: '#8C7A55', face: 'panel' },
  { name: 'أوف وايت', colour: '#FFFDF6', face: 'panel' },
  { name: 'رمادي مطفي', colour: '#9AA0A6', face: 'panel' },
  { name: 'أخضر زيتي', colour: '#5B6B4F', face: 'panel' },
  { name: 'أزرق كحلي', colour: '#2F3E52', face: 'panel' },
  { name: 'خشب فاتح', colour: '#C9A876', face: 'panel' },
  { name: 'ألومنيوم وزجاج', colour: '#3C4043', face: 'glass' },
];

export const CUSTOM_FINISH_NAME = 'لون مخصص';

const presetByName = (name: string): Finish | undefined => FINISH_PRESETS.find((p) => p.name === name.trim());
const presetByColour = (colour: string): Finish | undefined => {
  const c = colour.trim().toLowerCase();
  return FINISH_PRESETS.find((p) => p.colour.toLowerCase() === c);
};

/**
 * One edit to a finish, with the name and the colour kept honest to each other. Naming a finish after a
 * palette colour adopts that colour; picking a palette colour gives it the palette's name; and a palette
 * name with a hand-picked colour becomes a custom finish instead of a label that lies. The colour he sees
 * is the colour he named.
 */
export function nextFinish(cur: Finish, patch: Partial<Finish>): Finish {
  const next = { ...cur, ...patch };
  if (patch.name !== undefined) {
    const byName = presetByName(next.name);
    return byName ? { ...next, name: byName.name, colour: byName.colour } : next;
  }
  if (patch.colour !== undefined) {
    const byColour = presetByColour(next.colour);
    if (byColour) return { ...next, name: byColour.name };
    if (presetByName(cur.name)) return { ...next, name: CUSTOM_FINISH_NAME };
  }
  return next;
}

/** Loading repairs a stored pair the way an edit would: the name he gave decides the colour. */
export function reconcileFinish(f: Partial<Finish> | undefined, fallback: Finish): Finish {
  const cur: Finish = { ...fallback, ...(f ?? {}) };
  if (typeof cur.name !== 'string' || !cur.name.trim()) cur.name = fallback.name;
  if (typeof cur.colour !== 'string' || !cur.colour.trim()) cur.colour = fallback.colour;
  const byName = presetByName(cur.name);
  if (byName && byName.colour.toLowerCase() !== cur.colour.trim().toLowerCase()) return { ...cur, colour: byName.colour };
  return cur;
}

export function reconcileFinishes(f: Partial<Finishes> | undefined): Finishes {
  return { base: reconcileFinish(f?.base, DEFAULT_FINISHES.base), wall: reconcileFinish(f?.wall, DEFAULT_FINISHES.wall) };
}

export function finishesOf(p: Project): Finishes {
  // Reconciled, not merely merged: his own file stores base «بنّي» with #757575 and wall «أوف وايت» with
  // #a6a6a6 — the name he chose and a grey. A preset name always wins over a stored colour that disagrees
  // with it, so the colour he reads is the colour he named. A hand-typed name keeps its own colour.
  return reconcileFinishes(p.finishes);
}

/** The finish a unit of this layer wears. */
export function finishFor(p: Project, layer: Layer): Finish {
  return finishesOf(p)[layer === 'floor' ? 'base' : 'wall'];
}

/** The same colour as a number, for three.js materials and the GLB. */
export function colourHex(colour: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(colour.trim());
  if (m) return parseInt(m[1]!, 16);
  return 0x8c7a55;
}
