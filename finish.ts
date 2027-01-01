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

/** How a surface answers the light. One word per surface, so a render reads gloss instead of guessing. */
export type Gloss = 'matt' | 'satin' | 'gloss';

export type TileSize = '600x300' | '600x600' | '300x900';

/** The three sizes that are actually sold in Egypt, as the owner ruled on 25 Dec 2026. */
export const TILE_SIZES: Array<{ id: TileSize; name: string; nameEn: string; w: number; h: number }> = [
  { id: '600x300', name: '٦٠×٣٠', nameEn: '60×30', w: 600, h: 300 },
  { id: '600x600', name: '٦٠×٦٠', nameEn: '60×60', w: 600, h: 600 },
  { id: '300x900', name: '٣٠×٩٠', nameEn: '30×90', w: 300, h: 900 },
];

export function tileSize(id: TileSize | undefined): { w: number; h: number } {
  const t = TILE_SIZES.find((x) => x.id === id) ?? TILE_SIZES[0]!;
  return { w: t.w, h: t.h };
}

/**
 * How many times the splashback's texture repeats across a band.
 *
 * The texture carries two tiles across and two down, so a 2400 mm band in 600 mm tiles is four tiles and the map
 * repeats twice. This lives here rather than in the 3D so the count can be checked without a renderer: the size he
 * bought has to move the joint, not just the label.
 */
/**
 * How many tiles the procedural wall tile texture holds across and up. Sixteen, not four: a 2x2 canvas repeats its
 * four values over the whole wall and the eye finds the repeat at once. Everything that turns a tile size into a
 * texture repeat counts from this number, so the tile he bought is still the tile on the wall.
 */
export const TILE_CELLS = 4;

export function splashTileRepeat(
  lenMm: number,
  heightMm: number,
  bs: Finishes['backsplash'],
): { x: number; y: number } {
  const span = (v: number, unit: number): number => Math.max(0.01, v / (TILE_CELLS * unit));
  if (bs.kind !== 'tile') return { x: span(lenMm, 600), y: span(heightMm, 600) };
  const t = tileSize(bs.tile);
  return { x: span(lenMm, t.w), y: span(heightMm, t.h) };
}

/** The trims that are actually sold, in millimetres. */
export const TRIM_SIZES = [8, 10, 12] as const;

export function trimMm(v: number | undefined): number {
  return TRIM_SIZES.includes(v as 12) ? (v as number) : 12;
}

/** The three joints that are actually sold, in millimetres. */
export const JOINT_SIZES = [2, 3, 5] as const;

/** A stored joint is a number a file could have written wrong; the drawing needs one of the three. */
export function jointMm(v: number | undefined): number {
  return JOINT_SIZES.includes(v as 3) ? (v as number) : 3;
}

/**
 * How many times the floor's texture repeats across the slab.
 *
 * Same shape as the splashback: the canvas carries two tiles each way, so a 4 m floor in 600 mm tiles repeats 3.33
 * times. The floor's size was in the materials tab and reached nothing — the slab was one flat colour.
 */
export function floorTileRepeat(wMm: number, dMm: number, tileMm: number): { x: number; y: number } {
  const t = Math.max(50, tileMm || 600);
  return { x: Math.max(0.01, wMm / (2 * t)), y: Math.max(0.01, dMm / (2 * t)) };
}

export type WorktopMaterial = 'quartz_white' | 'granite_black' | 'marble_beige' | 'matte_black' | 'custom';

/**
 * The five tops a kitchen is quoted in. Each one carries the whole surface — colour, veining, gloss — because that
 * is what the client is choosing: «جرانيت أسود» is not a colour with a pattern bolted on, it is a stone.
 */
export const WORKTOP_MATERIALS: Array<{
  id: WorktopMaterial; name: string; nameEn: string; colour: string;
  kind: 'plain' | 'veined'; veinColour: string; veinDensity: number; gloss: Gloss;
}> = [
  { id: 'quartz_white', name: 'كوارتز أبيض', nameEn: 'White quartz', colour: '#F2F1EC', kind: 'veined', veinColour: '#D8D6CE', veinDensity: 0.18, gloss: 'satin' },
  { id: 'granite_black', name: 'جرانيت أسود', nameEn: 'Black granite', colour: '#2A2B2E', kind: 'veined', veinColour: '#55585E', veinDensity: 0.45, gloss: 'gloss' },
  { id: 'marble_beige', name: 'رخام بيج', nameEn: 'Beige marble', colour: '#E3D8C4', kind: 'veined', veinColour: '#B9A88C', veinDensity: 0.35, gloss: 'gloss' },
  { id: 'matte_black', name: 'أسود مط', nameEn: 'Matte black', colour: '#232323', kind: 'plain', veinColour: '#232323', veinDensity: 0, gloss: 'matt' },
  { id: 'custom', name: 'حسب الطلب', nameEn: 'Custom', colour: '#EFEAE1', kind: 'veined', veinColour: '#B9AFA0', veinDensity: 0.35, gloss: 'satin' },
];

export function worktopPreset(id: WorktopMaterial | undefined): (typeof WORKTOP_MATERIALS)[number] | undefined {
  return WORKTOP_MATERIALS.find((m) => m.id === id);
}

/** A surface with its own colour: the marble, the floor, the splashback, the carcass, the ceiling. */
export interface Surface {
  colour: string;
  /** What the surface is, beyond its colour: plain stone, a tile with a joint, the wall itself. */
  kind?: string;
}

export interface Finishes {
  base: Finish;
  wall: Finish;
  /**
   * The marble slab. `veined` is what makes it read as stone rather than as a painted board, and `material` is the
   * stone itself: a client picks quartz or granite before they pick anything else about the top, and a colour alone
   * cannot say which. `custom` is the top that is none of the five.
   */
  worktop: { colour: string; kind: 'plain' | 'veined'; veinColour: string; veinDensity: number; material?: WorktopMaterial; catalogueId?: string };
  /**
   * The floor. `tileMm` is the tile, `jointMm` the gap between two of them: a 600 mm floor at a 2 mm joint and at a
   * 5 mm joint are two different floors, and the renderer used to draw neither.
   */
  floor: { colour: string; kind: 'tile' | 'plain'; tileMm: number; jointMm: number; catalogueId?: string };
  /**
   * Behind the worktop: tiles, one plain colour, or the wall itself. `tile` is the size of the tile in millimetres,
   * because that is the choice a client makes — the same colour at 60x30 and at 30x90 is two different kitchens.
   */
  backsplash: {
    colour: string; kind: 'wall' | 'plain' | 'tile'; tile?: TileSize; jointMm: number;
    /** The catalogue entry he picked, so the sheet can name the surface he sold. */
    catalogueId?: string;
    /** The strip over the top edge of a tiled band: 8, 10 or 12 mm, in the project's aluminium or in white. */
    trimMm: number; trimColour: 'aluminium' | 'white';
  };
  /** The inside and the edges of a cabinet: not the front, the box. */
  carcass: { colour: string };
  /**
   * The leaf itself: what the door is made of and what colour it is. Its own channel, because a kitchen with an
   * oak leaf and a white box is an ordinary kitchen and one colour for both cannot draw it.
   */
  door: Finish & { /** The leaf's own product: خشابي، شيت ألومنيوم، فيبر، UV، كيلادينج. */ finishId?: string };
  /**
   * The exposed ends of a run. A side panel is a board the joiner buys, and it is often not the door's colour and
   * not the box's either, so it gets a channel of its own.
   */
  sides: Surface;
  ceiling: { colour: string };
  /** The appliance family the client picked; the kind of appliance still comes from each unit. */
  appliance: { family: 'steel_dark' | 'steel_light' | 'black' | 'white' };
  /**
   * The aluminium the glass doors are framed in. `kind` is the profile colour he picked off the aluminium chart;
   * absent on every project written before that chart existed, which is what keeps their frame the same black.
   */
  glassFrame: { colour: string; kind?: string };
  /**
   * The aluminium the window is framed in. A window frame is a fitting of its own, not the glass door's frame: he
   * picks it off the aluminium chart, and it was drawing in the glass leaf's colour. A project written before this
   * field existed opens on the colour its glass frame already had, so nothing he has drawn changes.
   */
  aluminium: { colour: string };
  /** One gloss per surface: a matt lacquer front and a polished top are not the same answer. */
  gloss: { fronts: Gloss; worktop: Gloss; floor: Gloss; wall: Gloss };
}

/** Today's colours exactly, so every project written before this feature opens looking identical. */
export const DEFAULT_FINISHES: Finishes = {
  base: { name: 'بنّي', colour: '#8C7A55', face: 'panel' },
  wall: { name: 'أوف وايت', colour: '#FFFDF6', face: 'panel' },
  // Everything below is today's drawing, written down: the renderer used to invent these, and every invention was
  // a colour the client never chose.
  worktop: { colour: '#EFEAE1', kind: 'veined', veinColour: '#B9AFA0', veinDensity: 0.35 },
  floor: { colour: '#E8E4DC', kind: 'tile', tileMm: 600, jointMm: 3 },
  backsplash: { colour: '#EDEAE4', kind: 'tile', tile: '600x300', jointMm: 3, trimMm: 12, trimColour: 'aluminium' },
  carcass: { colour: '#8A8175' },
  // The leaf and the sides open on today's drawing, exactly: every project written before the channels existed
  // keeps the colour it was drawn in.
  door: { name: 'بنّي', colour: '#8C7A55', face: 'panel' },
  sides: { colour: '#D9D4CB' },
  ceiling: { colour: '#F5F3EE' },
  appliance: { family: 'steel_light' },
  glassFrame: { colour: '#8E9296' },
  // «لون خشبي فاتح»: the aluminium chart's honey, the frame in the window he sent. It used to open on the glass
  // door's own frame colour, which made every window frame black.
  aluminium: { colour: '#D9BC8C' },
  gloss: { fronts: 'matt', worktop: 'satin', floor: 'satin', wall: 'matt' },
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

/** A surface with a colour and its own extras, falling back to the default for anything a file leaves out. */
function reconcileSurface<T extends Surface>(s: Partial<T> | undefined, fallback: T): T {
  const out = { ...fallback, ...(s ?? {}) } as T;
  if (typeof out.colour !== 'string' || !/^#?[0-9a-f]{6}$/i.test(out.colour.trim())) out.colour = fallback.colour;
  return out;
}

/**
 * The top, reconciled the way the named finishes are: a stone the client picked decides its own colour, veining and
 * gloss, so a file that stores «جرانيت أسود» with a cream colour is a file every other reader draws wrong. `custom`
 * owns nothing and keeps whatever colour it was given.
 */
function reconcileWorktop(w: Partial<Finishes['worktop']> | undefined): Finishes['worktop'] {
  const base = reconcileSurface(w, DEFAULT_FINISHES.worktop);
  const preset = worktopPreset(w?.material);
  if (!preset || preset.id === 'custom') return base;
  return { ...base, colour: preset.colour, kind: preset.kind, veinColour: preset.veinColour, veinDensity: preset.veinDensity };
}

export function reconcileFinishes(f: Partial<Finishes> | undefined): Finishes {
  return {
    base: reconcileFinish(f?.base, DEFAULT_FINISHES.base),
    wall: reconcileFinish(f?.wall, DEFAULT_FINISHES.wall),
    worktop: reconcileWorktop(f?.worktop),
    floor: reconcileSurface(f?.floor, DEFAULT_FINISHES.floor),
    backsplash: reconcileSurface(f?.backsplash, DEFAULT_FINISHES.backsplash),
    carcass: reconcileSurface(f?.carcass, DEFAULT_FINISHES.carcass),
    // A file written before the leaf had its own channel stored the leaf as `base`: it opens with the same colour.
    // `finishId` is only written when the file has one: a project that never picked a leaf product must still
    // reconcile to exactly the default finishes, key for key.
    door: f?.door?.finishId
      ? { ...reconcileFinish(f.door, DEFAULT_FINISHES.door), finishId: f.door.finishId }
      : reconcileFinish(f?.door ?? f?.base, DEFAULT_FINISHES.door),
    sides: reconcileSurface(f?.sides, DEFAULT_FINISHES.sides),
    ceiling: reconcileSurface(f?.ceiling, DEFAULT_FINISHES.ceiling),
    appliance: { family: (f?.appliance?.family ?? DEFAULT_FINISHES.appliance.family) },
    glassFrame: reconcileSurface(f?.glassFrame, DEFAULT_FINISHES.glassFrame),
    aluminium: reconcileSurface(f?.aluminium, DEFAULT_FINISHES.aluminium),
    gloss: { ...DEFAULT_FINISHES.gloss, ...(f?.gloss ?? {}) },
  };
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

/**
 * The front colour for a unit. The named front product or a hand-picked door colour is an explicit door choice;
 * otherwise each unit follows its base/upper run finish. A default `door` record must not mask a later change to the
 * run colour.
 */
export function doorColourFor(fin: Finishes, layer: Layer): string {
  const explicit = Boolean(fin.door.finishId) || fin.door.name === CUSTOM_FINISH_NAME;
  return explicit ? fin.door.colour : (layer === 'wall' ? fin.wall.colour : fin.base.colour);
}

/** The same colour as a number, for three.js materials and the GLB. */
export function colourHex(colour: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(colour.trim());
  if (m) return parseInt(m[1]!, 16);
  return 0x8c7a55;
}
