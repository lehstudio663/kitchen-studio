/**
 * The surfaces he sells with, by name.
 *
 * A client does not pick «رخام بيج» off a colour wheel: he says «ستاتواريو» or «فيناتو», and the showroom knows the
 * board. So this is a catalogue of names, not a palette — the way KitchenDraw presents its materials.
 *
 * Where the names and sizes come from matters. The porcelain and crystal entries are Ceramica Cleopatra's own 2024
 * collections, taken from their published catalogue: the product name as they print it, and the size when the size
 * is part of the product (60.5x121, 60x120, 60x60). Nothing here is invented from memory.
 *
 * The surface each entry draws is generated from `look`, never a photograph lifted from another program: the
 * textures inside a commercial CAD package are licensed to that package, and copying them into an app he installs
 * is redistribution. A generated surface has no such question, and it can be re-tuned when he sends the real board.
 *
 * `nameAr` is his to rename. It is the only field a showroom's vocabulary touches, so renaming an entry never
 * touches `look` or `id`.
 */

import { GRANITE_ENTRIES, MARBLE_ENTRIES, type StoneUse } from './stone';
import { GAWHARA_ENTRIES, LECICO_ENTRIES, type TileStyle } from './ceramic';

export type SurfaceKind = 'marble' | 'granite' | 'porcelain' | 'stone' | 'wood' | 'other';

export interface SurfaceLook {
  /** The face colour. */
  base: string;
  /** The vein or grain colour, and how much of it. */
  vein: string;
  /** 0 = flat, 1 = a busy stone. */
  veins: number;
  /** Speckle for a granite, bands for a wood. */
  speckle?: number;
  bands?: number;
  /** What the surface answers the light with. */
  finish: 'gloss' | 'satin' | 'matt';
}

export interface CatalogueEntry {
  /** Stable. Renaming an entry never changes this. */
  id: string;
  kind: SurfaceKind;
  /** What he calls it on the shop floor. The field a rename touches. */
  nameAr: string;
  /** The manufacturer's name, as printed. */
  nameEn: string;
  /** Who makes it, so a name is never floating free of its catalogue. */
  brand: string;
  /** Only when the size is part of the product: porcelain and ceramic tiles. */
  sizeMm?: [number, number];
  look: SurfaceLook;
  /** Where a natural stone is normally used. Absent on a tile, which is used wherever it is laid. */
  use?: StoneUse[];
  /** The cuts a stone is sold in, mm. Absent on a tile. */
  thicknesses?: number[];
  /** What a tile looks like: plain, wood, stone, marble or a decor piece. */
  style?: TileStyle;
}

export const SURFACE_KINDS: Array<{ id: SurfaceKind; nameAr: string; nameEn: string }> = [
  { id: 'marble', nameAr: 'رخام', nameEn: 'Marble' },
  { id: 'granite', nameAr: 'جرانيت', nameEn: 'Granite' },
  { id: 'porcelain', nameAr: 'بورسلين وسيراميك', nameEn: 'Porcelain and ceramic' },
  { id: 'stone', nameAr: 'حجر', nameEn: 'Stone' },
  { id: 'wood', nameAr: 'خشب وباركيه', nameEn: 'Wood and parquet' },
  { id: 'other', nameAr: 'غيرها', nameEn: 'Other' },
];

const CLEO = 'Cleopatra';

/** A porcelain entry: Cleopatra prints the name and the size together, so both are carried. */
const porcelain = (
  nameEn: string,
  nameAr: string,
  size: [number, number],
  look: SurfaceLook,
): CatalogueEntry => ({
  id: `cleo-${nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${size[0]}x${size[1]}`,
  kind: 'porcelain', nameAr, nameEn, brand: CLEO, sizeMm: size, look,
});

const marble = (nameEn: string, nameAr: string, look: SurfaceLook): CatalogueEntry => ({
  id: `marble-${nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
  kind: 'marble', nameAr, nameEn, brand: CLEO, look,
});

/** The 60.5x121 Crystal series: the marble-look porcelain a kitchen floor or wall is usually quoted in. */
const CRYSTAL_60x121: Array<[string, string, string, string]> = [
  ['Agatha', 'أجاتا', '#EDE7DE', '#B9A98F'],
  ['Alaska', 'ألاسكا', '#F3F1EC', '#C9C4B8'],
  ['Calcatta Gold', 'كالاكاتا جولد', '#F4F0E7', '#C2A97E'],
  ['Eldorado Ivory', 'إلدورادو عاجي', '#EFE6D6', '#C7B291'],
  ['Eldorado White', 'إلدورادو أبيض', '#F6F4EF', '#D2CCC0'],
  ['Levante Beige', 'ليفانتي بيج', '#E9DFCE', '#BFA98A'],
  ['Mansour', 'منصور', '#EDE8DF', '#A79C8B'],
  ['Marmo', 'مارمو', '#F1EEE8', '#B7B0A4'],
  ['Opal Blue', 'أوبال أزرق', '#E4E8EA', '#9FB0B8'],
  ['Real', 'ريال', '#F0EDE6', '#C0B7A6'],
  ['Statuario', 'ستاتواريو', '#F7F6F2', '#9E9C96'],
  ['Tacos Onix', 'تاكوس أونيكس', '#EFEAE2', '#8C8478'],
  ['Venato', 'فيناتو', '#F2EFE8', '#B3A894'],
  ['Venus White', 'فينوس أبيض', '#F6F5F1', '#C6C1B6'],
];

/** The matt 60.5x121 series. */
const MATT_60x121: Array<[string, string, string, string]> = [
  ['New Joplin', 'نيو جوبلين', '#E8E3DA', '#C2B9AA'],
  ['New Panama Beige', 'نيو بنما بيج', '#E7DCC8', '#BFAE8E'],
  ['New Panama Grey', 'نيو بنما رمادي', '#DDDBD6', '#B3B0A9'],
  ['New Panama Light Grey', 'نيو بنما رمادي فاتح', '#E6E4DF', '#BFBCB4'],
  ['New Perla', 'نيو بيرلا', '#F1EEE7', '#CFC8BA'],
  ['New Scass Antracite', 'نيو سكاس أنتراسيت', '#4B4C4E', '#6E7073'],
  ['New Scass Beige', 'نيو سكاس بيج', '#E2D7C4', '#B8A886'],
  ['New Scass Grey', 'نيو سكاس رمادي', '#A9A9A7', '#8C8C8A'],
  ['New Scass Smoke', 'نيو سكاس سموك', '#8E8A85', '#726E69'],
  ['New Terrazio Beige', 'نيو تيرازيو بيج', '#E5DCCB', '#B5A78C'],
  ['New Terrazio Grey', 'نيو تيرازيو رمادي', '#D6D4CF', '#A8A6A1'],
];

/** The polished 60x120 porcelain. */
const POLISHED_60x120: Array<[string, string, string, string]> = [
  ['Contessa Tortora', 'كونتيسا تورتورا', '#E4DCCD', '#B6A98F'],
  ['Marqinia', 'ماركينيا', '#EDE9E1', '#C3BCAD'],
  ['Norman', 'نورمان', '#EFEBE3', '#C8C1B3'],
  ['Onix', 'أونيكس', '#3F4042', '#6A6C6F'],
  ['Ultra', 'ألترا', '#F5F3EE', '#D0CABD'],
];

/** The 60x60 crystal floor tile. */
const CRYSTAL_60x60: Array<[string, string, string, string]> = [
  ['Antalya', 'أنطاليا', '#EFE9DE', '#C0B49B'],
  ['Chennai', 'تشيناي', '#E9E4DA', '#B7AE9E'],
  ['Mobica Beige', 'موبيكا بيج', '#E6DBC6', '#BCA98A'],
  ['Mobica Grey', 'موبيكا رمادي', '#D9D7D2', '#ADA9A2'],
  ['Montana', 'مونتانا', '#EDEAE3', '#C2BCAF'],
  ['Mumbai', 'مومباي', '#E7E2D8', '#B4AB9A'],
  ['Oslo', 'أوسلو', '#EEECE6', '#C6C0B4'],
];

const MARBLE_SURFACES: Array<[string, string, string, string]> = [
  ['Astra White', 'أسترا أبيض', '#F6F5F1', '#B9B4AA'],
  ['Bianco Radiante', 'بيانكو راديانتي', '#F7F6F2', '#A9A49B'],
  ['Carrara', 'كارارا', '#F2F2EF', '#9FA0A0'],
  ['Seline Beige', 'سيلين بيج', '#EFE6D5', '#C0AC8B'],
  ['Calacatta Black', 'كالاكاتا أسود', '#2E2F31', '#8A8C8F'],
  ['Coffee Brown', 'كوفي براون', '#6A4E3A', '#8E6B50'],
];

export const CATALOGUE: CatalogueEntry[] = [
  ...CRYSTAL_60x121.map(([en, ar, base, vein]) => porcelain(en, ar, [605, 1210], { base, vein, veins: 0.45, finish: 'gloss' })),
  ...MATT_60x121.map(([en, ar, base, vein]) => porcelain(en, ar, [605, 1210], { base, vein, veins: 0.35, finish: 'matt' })),
  ...POLISHED_60x120.map(([en, ar, base, vein]) => porcelain(en, ar, [600, 1200], { base, vein, veins: 0.4, finish: 'gloss' })),
  ...CRYSTAL_60x60.map(([en, ar, base, vein]) => porcelain(en, ar, [600, 600], { base, vein, veins: 0.4, finish: 'gloss' })),
  ...MARBLE_SURFACES.map(([en, ar, base, vein]) => marble(en, ar, { base, vein, veins: 0.55, finish: 'gloss' })),
  // The factories whose catalogues publish the name with the size, product by product: Lecico Egypt and El Az /
  // El Gawhara. Every colour here is the one the factory's own product page states.
  ...LECICO_ENTRIES,
  ...GAWHARA_ENTRIES,
  // The stone the market in Egypt sells, under the names the yards use: Egyptian marble and granite first, then the
  // imported boards a showroom keeps beside them. Each carries its use and the cuts it is sold in.
  ...MARBLE_ENTRIES,
  ...GRANITE_ENTRIES,
  // The stones a worktop is quoted in, the five he ruled on. These are not tiles and carry no size.
  // The generic families, for the kitchen that is quoted «جرانيت أسود» without a yard's name on it. They carry the
  // worktop use like the named stones; their brand says plainly that they are not a yard's product.
  { id: 'stone-quartz-white', kind: 'stone', nameAr: 'كوارتز أبيض', nameEn: 'White quartz', brand: 'عام', use: ['worktop'], look: { base: '#F2F1EC', vein: '#D8D6CE', veins: 0.18, finish: 'satin' } },
  { id: 'stone-granite-black', kind: 'granite', nameAr: 'جرانيت أسود', nameEn: 'Black granite', brand: 'عام', use: ['worktop'], look: { base: '#2A2B2E', vein: '#55585E', veins: 0.45, speckle: 0.6, finish: 'gloss' } },
  { id: 'stone-marble-beige', kind: 'marble', nameAr: 'رخام بيج', nameEn: 'Beige marble', brand: 'عام', use: ['worktop'], look: { base: '#E3D8C4', vein: '#B9A88C', veins: 0.35, finish: 'gloss' } },
  { id: 'stone-matte-black', kind: 'granite', nameAr: 'أسود مط', nameEn: 'Matte black', brand: 'عام', use: ['worktop'], look: { base: '#232323', vein: '#232323', veins: 0, finish: 'matt' } },
];

export function catalogueOf(kind: SurfaceKind): CatalogueEntry[] {
  return CATALOGUE.filter((e) => e.kind === kind);
}

export function entryById(id: string | undefined): CatalogueEntry | undefined {
  return CATALOGUE.find((e) => e.id === id);
}

/** A size as a shop writes it: 605 x 1210 mm is «60.5×121». */
export function sizeLabel(size: [number, number] | undefined): string {
  if (!size) return '';
  const one = (v: number): string => (v % 10 === 0 ? String(v / 10) : (v / 10).toFixed(1));
  return `${one(size[0])}×${one(size[1])}`;
}

/** The patch that puts a catalogue entry on a surface: its colour, its size where it has one, and its name. */
export function applyEntry(id: string): { colour: string; catalogueId: string; tileMm?: number; tile?: string } | null {
  const e = entryById(id);
  if (!e) return null;
  const out: { colour: string; catalogueId: string; tileMm?: number; tile?: string } = { colour: e.look.base, catalogueId: e.id };
  if (e.sizeMm) {
    out.tileMm = Math.min(e.sizeMm[0], e.sizeMm[1]);
    // The three sizes the app draws; a 605x1210 board is a 600x1200 module for the joint grid.
    const key = `${Math.round(e.sizeMm[0] / 5) * 5}x${Math.round(e.sizeMm[1] / 5) * 5}`;
    out.tile = key;
  }
  return out;
}

/**
 * The leaf's own finishes, the way the trade sells them: خشابي (wood-look), شيت ألومنيوم, فيبر, UV, كيلادينج. Each is a
 * family with its own colours, because a client does not ask for «brown» — he asks for a wood-look leaf in a colour,
 * or an aluminium sheet in a colour, and the two are different products at different prices.
 */
export type DoorFamily = 'wood' | 'alu' | 'glass' | 'acrylic' | 'pvc' | 'hpl' | 'fiber' | 'uv' | 'cladding';

export const DOOR_FAMILIES: Array<{ id: DoorFamily; nameAr: string; nameEn: string }> = [
  { id: 'wood', nameAr: 'خشابي', nameEn: 'Wood look' },
  { id: 'alu', nameAr: 'شيت ألومنيوم', nameEn: 'Aluminium sheet' },
  { id: 'glass', nameAr: 'زجاج سيكوريت', nameEn: 'Tempered glass' },
  { id: 'acrylic', nameAr: 'أكريليك', nameEn: 'Acrylic' },
  { id: 'pvc', nameAr: 'PVC', nameEn: 'PVC' },
  { id: 'hpl', nameAr: 'HPL', nameEn: 'HPL' },
  { id: 'fiber', nameAr: 'فيبر', nameEn: 'Fibre' },
  { id: 'uv', nameAr: 'UV', nameEn: 'UV' },
  { id: 'cladding', nameAr: 'كيلادينج', nameEn: 'Cladding' },
];

export interface DoorFinish {
  id: string;
  nameAr: string;
  family: DoorFamily;
  colour: string;
  /** What the surface answers the light with: a lacquer, a metal sheet, a printed film. */
  gloss: 'matt' | 'satin' | 'gloss';
}

export const DOOR_FINISHES: DoorFinish[] = [
  { id: 'wood-walnut', nameAr: 'خشابي جوز', family: 'wood', colour: '#8B6A45', gloss: 'satin' },
  { id: 'wood-oak', nameAr: 'خشابي بلوط فاتح', family: 'wood', colour: '#C9A876', gloss: 'satin' },
  { id: 'wood-ash', nameAr: 'خشابي لسان', family: 'wood', colour: '#B9A88F', gloss: 'matt' },
  { id: 'wood-ebony', nameAr: 'خشابي إيبوني', family: 'wood', colour: '#3A2E27', gloss: 'satin' },
  { id: 'alu-white', nameAr: 'شيت ألومنيوم أبيض', family: 'alu', colour: '#EDEDE9', gloss: 'satin' },
  { id: 'alu-silver', nameAr: 'شيت ألومنيوم فضي', family: 'alu', colour: '#B9BEC2', gloss: 'gloss' },
  { id: 'alu-champagne', nameAr: 'شيت ألومنيوم شامبانيا', family: 'alu', colour: '#C9B79A', gloss: 'gloss' },
  { id: 'alu-black', nameAr: 'شيت ألومنيوم أسود', family: 'alu', colour: '#2A2C2E', gloss: 'gloss' },
  { id: 'fiber-white', nameAr: 'فيبر أبيض', family: 'fiber', colour: '#F2F1EC', gloss: 'matt' },
  { id: 'fiber-beige', nameAr: 'فيبر بيج', family: 'fiber', colour: '#D8CBB4', gloss: 'matt' },
  { id: 'fiber-grey', nameAr: 'فيبر رمادي', family: 'fiber', colour: '#9AA0A6', gloss: 'matt' },
  { id: 'uv-white', nameAr: 'UV أبيض', family: 'uv', colour: '#F7F7F4', gloss: 'gloss' },
  { id: 'uv-cream', nameAr: 'UV كريمي', family: 'uv', colour: '#EDE3D2', gloss: 'gloss' },
  { id: 'uv-navy', nameAr: 'UV كحلي', family: 'uv', colour: '#2F3E52', gloss: 'gloss' },
  { id: 'uv-green', nameAr: 'UV أخضر زيتي', family: 'uv', colour: '#5B6B4F', gloss: 'gloss' },
  { id: 'glass-clear', nameAr: 'زجاج سيكوريت شفاف', family: 'glass', colour: '#DCE9EE', gloss: 'gloss' },
  { id: 'glass-satin', nameAr: 'زجاج سيكوريت ساند بلاست', family: 'glass', colour: '#D8DEE0', gloss: 'satin' },
  { id: 'glass-bronze', nameAr: 'زجاج برونزي', family: 'glass', colour: '#C9A66B', gloss: 'gloss' },
  { id: 'glass-black', nameAr: 'زجاج أسود', family: 'glass', colour: '#2A2C2E', gloss: 'gloss' },
  { id: 'acrylic-white', nameAr: 'أكريليك أبيض لامع', family: 'acrylic', colour: '#F7F7F4', gloss: 'gloss' },
  { id: 'acrylic-cream', nameAr: 'أكريليك كريمي', family: 'acrylic', colour: '#EDE3D2', gloss: 'gloss' },
  { id: 'acrylic-beige', nameAr: 'أكريليك بيج', family: 'acrylic', colour: '#D8CBB4', gloss: 'gloss' },
  { id: 'acrylic-grey', nameAr: 'أكريليك رمادي', family: 'acrylic', colour: '#9AA0A6', gloss: 'gloss' },
  { id: 'acrylic-navy', nameAr: 'أكريليك كحلي', family: 'acrylic', colour: '#2F3E52', gloss: 'gloss' },
  { id: 'acrylic-olive', nameAr: 'أكريليك أخضر زيتي', family: 'acrylic', colour: '#5B6B4F', gloss: 'gloss' },
  { id: 'pvc-white', nameAr: 'PVC أبيض', family: 'pvc', colour: '#F2F1EC', gloss: 'matt' },
  { id: 'pvc-beige', nameAr: 'PVC بيج', family: 'pvc', colour: '#D8CBB4', gloss: 'matt' },
  { id: 'pvc-grey', nameAr: 'PVC رمادي', family: 'pvc', colour: '#9AA0A6', gloss: 'matt' },
  { id: 'pvc-wood-light', nameAr: 'PVC خشبي فاتح', family: 'pvc', colour: '#C9A876', gloss: 'satin' },
  { id: 'pvc-wood-dark', nameAr: 'PVC خشبي غامق', family: 'pvc', colour: '#8B6A45', gloss: 'satin' },
  { id: 'hpl-white', nameAr: 'HPL أبيض', family: 'hpl', colour: '#F4F3EF', gloss: 'matt' },
  { id: 'hpl-beige', nameAr: 'HPL بيج', family: 'hpl', colour: '#DCCFB8', gloss: 'matt' },
  { id: 'hpl-grey', nameAr: 'HPL رمادي', family: 'hpl', colour: '#8E9296', gloss: 'matt' },
  { id: 'hpl-wood', nameAr: 'HPL خشبي', family: 'hpl', colour: '#A9855F', gloss: 'matt' },
  { id: 'hpl-black', nameAr: 'HPL أسود', family: 'hpl', colour: '#2A2C2E', gloss: 'matt' },
  { id: 'hpl-green', nameAr: 'HPL أخضر زيتي', family: 'hpl', colour: '#5B6B4F', gloss: 'matt' },
  { id: 'clad-wood', nameAr: 'كيلادينج خشبي', family: 'cladding', colour: '#A9855F', gloss: 'matt' },
  { id: 'clad-grey', nameAr: 'كيلادينج رمادي', family: 'cladding', colour: '#8E9296', gloss: 'matt' },
  { id: 'clad-terra', nameAr: 'كيلادينج تيراكوتا', family: 'cladding', colour: '#A85A3C', gloss: 'matt' },
];

export const doorFinishById = (id: string | undefined): DoorFinish | undefined => DOOR_FINISHES.find((d) => d.id === id);

/**
 * Does this leaf carry a wood grain? Only a catalogue product that says it is wood.
 *
 * The renderer used to answer `product ? product.family === 'wood' : face !== 'glass'`, so a project with no product —
 * «رمادي مطفي» at #9AA0A6, which is what he designs with — was drawn as a wood leaf and came out with grain on a matt
 * grey front. Absence is not evidence of wood: no product is a lacquered panel in his own colour.
 */
export const leafCarriesGrain = (id: string | undefined): boolean => doorFinishById(id)?.family === 'wood';

/**
 * The natural stone in the catalogue: the entries that carry the cuts a yard sells them in. A tile has no thickness
 * of its own — it comes in the size printed on the box — so this is also how the two are told apart in the UI.
 */
export function stoneEntries(): CatalogueEntry[] {
  return CATALOGUE.filter((e) => (e.thicknesses?.length ?? 0) > 0);
}

/** Everything that is laid as a tile: the porcelain and ceramic, and the marble-look boards sold as tiles. */
export function tileEntries(): CatalogueEntry[] {
  return CATALOGUE.filter((e) => !(e.thicknesses?.length) && (e.kind === 'porcelain' || e.kind === 'marble'));
}
