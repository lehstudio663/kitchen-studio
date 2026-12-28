import type { CatalogueEntry, SurfaceLook } from './catalogue';

/**
 * The stone a kitchen top is quoted in, under the names the market in Egypt uses.
 *
 * Every name here was read off a supplier, factory or marble-yard page in Egypt (the sources are in
 * `docs/materials-sources.md`), not translated from a colour wheel: a client asks for «جلالة فص» or «فلتو», and the
 * yard knows the block. A name nobody sells would be a name he cannot quote, so an uncertain name is left out rather
 * than guessed.
 *
 * `use` is where the trade actually puts the stone — a marble is sold for floors and walls, a granite for a worktop,
 * and the app says so instead of offering one list for everything. `thicknesses` is the cut the yard offers, in mm,
 * and it is the owner's own range (2 / 2.5 / 3 / 4 cm) rather than a number invented per stone.
 */

/** Where a stone is normally used. A worktop, a floor, a wall, a stair. */
export type StoneUse = 'worktop' | 'floor' | 'wall' | 'stairs';

export const STONE_USES: Array<{ id: StoneUse; nameAr: string; nameEn: string }> = [
  { id: 'worktop', nameAr: 'سطح عمل', nameEn: 'Worktop' },
  { id: 'floor', nameAr: 'أرضية', nameEn: 'Floor' },
  { id: 'wall', nameAr: 'حوائط', nameEn: 'Walls' },
  { id: 'stairs', nameAr: 'سلالم', nameEn: 'Stairs' },
];

/** The cuts a yard sells a slab in, mm: 2, 2.5, 3 and 4 cm. */
export const STONE_THICKNESSES: number[] = [20, 25, 30, 40];

const FLOOR_WALL: StoneUse[] = ['floor', 'wall', 'stairs'];
const WORKTOP_FLOOR: StoneUse[] = ['worktop', 'floor'];

const look = (base: string, vein: string, veins: number, finish: SurfaceLook['finish'], speckle?: number): SurfaceLook => ({
  base, vein, veins, finish, ...(speckle !== undefined ? { speckle } : {}),
});

const marble = (
  key: string,
  nameAr: string,
  nameEn: string,
  origin: string,
  use: StoneUse[],
  l: SurfaceLook,
): CatalogueEntry => ({
  id: `marble-${key}`, kind: 'marble', nameAr, nameEn, brand: origin, look: l, use, thicknesses: [...STONE_THICKNESSES],
});

const granite = (
  key: string,
  nameAr: string,
  nameEn: string,
  origin: string,
  use: StoneUse[],
  l: SurfaceLook,
): CatalogueEntry => ({
  id: `granite-${key}`, kind: 'granite', nameAr, nameEn, brand: origin, look: l, use, thicknesses: [...STONE_THICKNESSES],
});

const EG = 'مصري';

/**
 * Egyptian marble, as the yards in Shaq El Thoaban and the Menia quarries sell it. Colours are the descriptions the
 * supplier pages give (beige sandy, olive grey, warm cream…), so the swatch and the board are the same stone.
 */
export const MARBLE_ENTRIES: CatalogueEntry[] = [
  marble('filetto', 'رخام فلتو', 'Filetto', EG, FLOOR_WALL, look('#E8DCC4', '#B9A382', 0.5, 'gloss', 0.25)),
  marble('galala-cream', 'رخام جلالة كريم', 'Galala Cream', EG, FLOOR_WALL, look('#E9E0CD', '#C3B695', 0.35, 'gloss')),
  marble('galala-fass', 'رخام جلالة فص', 'Galala Fass', EG, FLOOR_WALL, look('#DED3BE', '#A9997D', 0.45, 'gloss', 0.3)),
  marble('galala-sada', 'رخام جلالة سادة', 'Galala Sada', EG, FLOOR_WALL, look('#EDE6D6', '#CFC5AE', 0.15, 'gloss')),
  marble('galala-light', 'رخام جلالة لايت', 'Galala Light', EG, FLOOR_WALL, look('#E7E2D6', '#C2BCAC', 0.2, 'gloss')),
  marble('galala-rosa', 'رخام جلالة روزا', 'Galala Rosa', EG, FLOOR_WALL, look('#E3C9BE', '#C09B8D', 0.4, 'gloss', 0.25)),
  marble('sunny-menia', 'رخام صني منيا', 'Sunny Menia', EG, FLOOR_WALL, look('#E6D8B8', '#C0AC83', 0.4, 'gloss')),
  marble('sunny-light', 'رخام صني فاتح', 'Sunny Light', EG, FLOOR_WALL, look('#EFE6CF', '#CFC0A0', 0.3, 'gloss')),
  marble('sunny-dark', 'رخام صني غامق', 'Sunny Dark', EG, FLOOR_WALL, look('#D8C49B', '#B09A6F', 0.45, 'gloss')),
  marble('silvia', 'رخام سيلفيا', 'Silvia', EG, FLOOR_WALL, look('#E4CFA6', '#B79A6A', 0.55, 'gloss')),
  marble('silvia-green', 'رخام سيلفيا أخضر', 'Silvia Green', EG, FLOOR_WALL, look('#9C9C7E', '#6F7360', 0.5, 'gloss')),
  marble('triesta', 'رخام تريستا', 'Triesta', EG, FLOOR_WALL, look('#6E6E70', '#C9C9CB', 0.6, 'gloss')),
  marble('triesta-grey', 'رخام تريستا رمادي', 'Triesta Grey', EG, FLOOR_WALL, look('#9A9A9C', '#D5D5D6', 0.5, 'gloss')),
  marble('katrina', 'رخام كاترين', 'Katrina', EG, FLOOR_WALL, look('#A98C6B', '#7E6547', 0.5, 'gloss', 0.3)),
  marble('khatmeya', 'رخام خاتمية', 'Khatmeya', EG, FLOOR_WALL, look('#D9C6A6', '#8E7A57', 0.45, 'gloss', 0.35)),
  marble('golden-cream', 'رخام جولدن كريم', 'Golden Cream', EG, FLOOR_WALL, look('#EDE0C4', '#C8B58C', 0.35, 'gloss')),
  marble('golden-sinai', 'رخام جولدن سينا', 'Golden Sinai', EG, FLOOR_WALL, look('#DDBE7E', '#B8934F', 0.4, 'gloss')),
  marble('milly-grey', 'رخام ميلي جراي', 'Milly Grey', EG, FLOOR_WALL, look('#8B8B8D', '#5F5F61', 0.3, 'matt', 0.4)),
  marble('milly-brown', 'رخام ميلي براون', 'Milly Brown', EG, FLOOR_WALL, look('#9C8672', '#6E5B49', 0.35, 'gloss', 0.4)),
  marble('samaha', 'رخام سماحة', 'Samaha', EG, FLOOR_WALL, look('#EFE6D8', '#D2C3AC', 0.2, 'gloss')),
  marble('breccia', 'رخام بريشيا', 'Breccia', EG, FLOOR_WALL, look('#DCC7A8', '#9A7B55', 0.6, 'gloss', 0.45)),
  marble('cresta-beige', 'رخام كريستا بيج', 'Cresta Beige', EG, FLOOR_WALL, look('#E7DFD2', '#C6BCA9', 0.25, 'matt')),
  marble('cresta-grey', 'رخام كريستا جراي', 'Cresta Grey', EG, FLOOR_WALL, look('#C9C7C3', '#A3A09B', 0.25, 'matt')),
  marble('sofia', 'رخام صوفيا', 'Sofia', EG, FLOOR_WALL, look('#E8DFCE', '#C9BCA4', 0.25, 'gloss')),
  marble('serpeggiante', 'رخام سربجيانتي', 'Serpeggiante', EG, FLOOR_WALL, look('#E2D6BC', '#B4A184', 0.5, 'gloss')),
  // The imported boards an Egyptian showroom keeps beside the local ones.
  marble('carrara-italian', 'رخام كرارة', 'Carrara', 'إيطاليا', FLOOR_WALL, look('#F2F2EF', '#9FA0A0', 0.45, 'gloss')),
  marble('bianco', 'رخام بيانكو', 'Bianco', 'إيطاليا', FLOOR_WALL, look('#F7F6F2', '#A9A49B', 0.3, 'gloss')),
  marble('calacatta', 'رخام كالاكاتا', 'Calacatta', 'إيطاليا', WORKTOP_FLOOR, look('#F6F4EE', '#C2A97E', 0.55, 'gloss')),
  marble('statuario-marble', 'رخام ستاتواريو', 'Statuario Marble', 'إيطاليا', WORKTOP_FLOOR, look('#F7F6F2', '#9E9C96', 0.5, 'gloss')),
  marble('arabescato', 'رخام أربسكاتو', 'Arabescato', 'إيطاليا', FLOOR_WALL, look('#F3F1EA', '#B0AEA6', 0.5, 'gloss')),
  marble('crema-marfil', 'رخام كريم مارفل', 'Crema Marfil', 'إسبانيا', WORKTOP_FLOOR, look('#EFE3CB', '#C9B48C', 0.3, 'gloss')),
  marble('nero-marquina', 'رخام أسود أسباني', 'Nero Marquina', 'إسبانيا', WORKTOP_FLOOR, look('#232427', '#D8D8DA', 0.5, 'gloss')),
  marble('emperador', 'رخام إمبريال', 'Emperador', 'إسبانيا', WORKTOP_FLOOR, look('#6B4B36', '#A9855F', 0.55, 'gloss')),
  marble('travertine', 'رخام ترافرتين', 'Travertine', 'تركيا', FLOOR_WALL, look('#E3D3B6', '#C0AA86', 0.3, 'matt', 0.3)),
];

/**
 * Egyptian granite, which is what a busy kitchen top is actually cut from: it takes a hot pot and a lemon without
 * staining, which marble does not. Names are the trade's own (Black Aswan, New Halayeb, Gandola…).
 */
export const GRANITE_ENTRIES: CatalogueEntry[] = [
  granite('black-aswan', 'جرانيت أسود أسوان', 'Black Aswan', EG, WORKTOP_FLOOR, look('#1E1F21', '#5A5C60', 0.2, 'gloss', 0.75)),
  granite('black-blue', 'جرانيت أسود أزرق', 'Black Blue', EG, WORKTOP_FLOOR, look('#22262E', '#55606E', 0.2, 'gloss', 0.7)),
  granite('red-aswan', 'جرانيت أحمر أسوان', 'Red Aswan', EG, WORKTOP_FLOOR, look('#7A2E28', '#B0554B', 0.25, 'gloss', 0.7)),
  granite('halayeb', 'جرانيت حلايب', 'Halayeb', EG, WORKTOP_FLOOR, look('#6E6B66', '#A9A49C', 0.2, 'gloss', 0.75)),
  granite('new-halayeb', 'جرانيت نيو حلايب', 'New Halayeb', EG, WORKTOP_FLOOR, look('#8C8A85', '#C2BFB8', 0.2, 'gloss', 0.8)),
  granite('rosa-el-nasr', 'جرانيت روزا النصر', 'Rosa El Nasr', EG, WORKTOP_FLOOR, look('#B98C86', '#8E5F5A', 0.3, 'gloss', 0.6)),
  granite('gandola', 'جرانيت جندولا', 'Gandola', EG, WORKTOP_FLOOR, look('#B9A08A', '#8C7561', 0.3, 'gloss', 0.65)),
  granite('grey-el-sherka', 'جرانيت رمادي الشركة', 'Grey El Sherka', EG, WORKTOP_FLOOR, look('#8E9094', '#B6B8BB', 0.2, 'gloss', 0.7)),
  granite('verdi', 'جرانيت فيردي', 'Verdi', EG, WORKTOP_FLOOR, look('#4E5B4C', '#7E8C7A', 0.3, 'gloss', 0.6)),
  granite('farsan', 'جرانيت فرسان', 'Farsan', EG, WORKTOP_FLOOR, look('#8B3A34', '#B96A60', 0.25, 'gloss', 0.7)),
  granite('royal-red', 'جرانيت رويال ريد', 'Royal Red', EG, WORKTOP_FLOOR, look('#6E2A2A', '#A34C4C', 0.25, 'gloss', 0.65)),
  granite('black-pearl', 'جرانيت بلاك بيرل', 'Black Pearl', EG, WORKTOP_FLOOR, look('#26282B', '#6E7378', 0.2, 'gloss', 0.8)),
  granite('galaxy', 'جرانيت جلاكسي', 'Galaxy', EG, WORKTOP_FLOOR, look('#1B1C1E', '#8A8F96', 0.2, 'gloss', 0.85)),
  granite('emperador-granite', 'جرانيت إمبريال', 'Emperador Granite', 'إسبانيا', WORKTOP_FLOOR, look('#4A3A30', '#7C6450', 0.35, 'gloss', 0.6)),
];

/** The label a stone's use carries, for the catalogue row. */
export function useLabel(use: StoneUse[] | undefined, lang: 'ar' | 'en' = 'ar'): string {
  if (!use?.length) return '';
  return use
    .map((u) => {
      const row = STONE_USES.find((s) => s.id === u);
      return row ? (lang === 'ar' ? row.nameAr : row.nameEn) : u;
    })
    .join(' · ');
}
