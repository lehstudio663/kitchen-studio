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

export function finishesOf(p: Project): Finishes {
  const f = p.finishes;
  return {
    base: { ...DEFAULT_FINISHES.base, ...(f?.base ?? {}) },
    wall: { ...DEFAULT_FINISHES.wall, ...(f?.wall ?? {}) },
  };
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
