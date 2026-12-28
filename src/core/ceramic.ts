import type { CatalogueEntry, SurfaceLook } from './catalogue';

/**
 * The ceramic and porcelain a floor or a splashback is bought in, by the factory's own name and size.
 *
 * Two factories are listed product by product here, because their catalogues publish the name, the size and the
 * colour together: Lecico Egypt (lecicoegypt.com, the wall and floor tile pages) and El Az / El Gawhara (the
 * collection pages). Cleopatra's collections are in `catalogue.ts`. The rest of the Egyptian factories are listed as
 * factories, without invented product names — a name nobody sells is a name he cannot order.
 */

export type TileStyle = 'plain' | 'wood' | 'stone' | 'marble' | 'decor';

export const TILE_STYLES: Array<{ id: TileStyle; nameAr: string; nameEn: string }> = [
  { id: 'plain', nameAr: 'سادة', nameEn: 'Plain' },
  { id: 'wood', nameAr: 'خشبي', nameEn: 'Wood look' },
  { id: 'stone', nameAr: 'حجر', nameEn: 'Stone look' },
  { id: 'marble', nameAr: 'رخامي', nameEn: 'Marble look' },
  { id: 'decor', nameAr: 'ديكور', nameEn: 'Decor' },
];

const tile = (
  brand: string,
  key: string,
  nameAr: string,
  nameEn: string,
  size: [number, number],
  style: TileStyle,
  l: SurfaceLook,
): CatalogueEntry => ({
  id: `${brand.toLowerCase().replace(/[^a-z]+/g, '-')}-${key}-${size[0]}x${size[1]}`,
  kind: 'porcelain', nameAr, nameEn, brand, sizeMm: size, look: l, style,
});

const gloss = (base: string, vein: string, veins: number): SurfaceLook => ({ base, vein, veins, finish: 'gloss' });
const matt = (base: string, vein: string, veins: number): SurfaceLook => ({ base, vein, veins, finish: 'matt' });

/**
 * Lecico Egypt: the name, the size and the colour are the three the factory prints on the product page.
 * A product whose colour is not published is left out rather than given one.
 */
export const LECICO_ENTRIES: CatalogueEntry[] = [
  tile('Lecico', 'anadia', 'سيراميك أناديا', 'Anadia', [600, 1200], 'stone', gloss('#C8B39B', '#A8907A', 0.3)),
  tile('Lecico', 'aqua', 'سيراميك أكوا', 'Aqua', [300, 600], 'plain', gloss('#BFD3B4', '#9DBB90', 0.15)),
  tile('Lecico', 'arslan', 'سيراميك ارسلان', 'Arslan', [300, 900], 'stone', gloss('#C9CBCB', '#B0B2B2', 0.25)),
  tile('Lecico', 'cambridge', 'سيراميك كامبردج', 'Cambridge', [300, 900], 'stone', gloss('#C6C8C8', '#ADB0B0', 0.25)),
  tile('Lecico', 'australia', 'سيراميك أستراليا', 'Australia', [300, 600], 'stone', gloss('#C9CBCB', '#AFB1B1', 0.2)),
  tile('Lecico', 'bombay', 'سيراميك بومباى', 'Bombay', [300, 600], 'stone', gloss('#DCCBB4', '#B9A184', 0.35)),
  tile('Lecico', 'branca', 'سيراميك برانكا', 'Branca', [600, 1200], 'stone', gloss('#A9ABAD', '#8E9092', 0.3)),
  tile('Lecico', 'chester', 'سيراميك شيستر', 'Chester', [300, 900], 'stone', gloss('#8A8C8E', '#6E7072', 0.3)),
  tile('Lecico', 'denver', 'سيراميك دنفر', 'Denver', [300, 900], 'stone', gloss('#B99F86', '#9A8168', 0.35)),
  tile('Lecico', 'diadora', 'سيراميك ديادورا', 'Diadora', [300, 600], 'marble', gloss('#E2D5BE', '#C4B79C', 0.35)),
  tile('Lecico', 'ethna', 'سيراميك إثنا', 'Ethna', [300, 600], 'stone', gloss('#CBCBCB', '#B2B4B4', 0.2)),
  tile('Lecico', 'alaska', 'سيراميك الاسكا', 'Alaska', [610, 610], 'stone', matt('#B7B9BB', '#9EA0A2', 0.25)),
];

/** El Az for Ceramics and Porcelain — «الجوهرة»: three collections, with the colours the collection is sold in. */
export const GAWHARA_ENTRIES: CatalogueEntry[] = [
  tile('Gawhara', 'island', 'سيراميك أيسلاند', 'Island', [600, 600], 'marble', gloss('#F0EEE8', '#C7C4BC', 0.4)),
  tile('Gawhara', 'style', 'سيراميك ستايل', 'Style', [600, 600], 'marble', gloss('#D8C7AB', '#B3A184', 0.4)),
  tile('Gawhara', 'momento-green', 'سيراميك مومنتو أخضر', 'Momento Green', [300, 600], 'plain', matt('#9FAE96', '#87977E', 0.15)),
  tile('Gawhara', 'momento-grey', 'سيراميك مومنتو رمادي', 'Momento Grey', [300, 600], 'plain', matt('#B4B4B2', '#9A9A98', 0.15)),
  tile('Gawhara', 'momento-rose', 'سيراميك مومنتو وردي', 'Momento Rose', [300, 600], 'plain', matt('#D3B7B0', '#B99D96', 0.15)),
  tile('Gawhara', 'momento-blue', 'سيراميك مومنتو أزرق فاتح', 'Momento Light Blue', [300, 600], 'plain', matt('#B7C7D2', '#9DADB8', 0.15)),
  tile('Gawhara', 'momento-beige', 'سيراميك مومنتو بيج', 'Momento Beige', [300, 600], 'plain', matt('#DCCFB8', '#C2B59E', 0.15)),
];

/** The factories a client names in Egypt, whether or not their product names are published. */
export const CERAMIC_BRANDS: Array<{ nameAr: string; nameEn: string; noteAr: string }> = [
  { nameAr: 'سيراميكا كليوباترا', nameEn: 'Cleopatra', noteAr: 'أكبر مجموعة — بورسلين وسيراميك وأدوات صحية' },
  { nameAr: 'العز للسيراميك والبورسلين — الجوهرة', nameEn: 'El Az / El Gawhara', noteAr: 'سيراميك وبورسلين' },
  { nameAr: 'ليسيكو مصر', nameEn: 'Lecico Egypt', noteAr: 'سيراميك حوائط وأرضيات وأدوات صحية — برج العرب' },
  { nameAr: 'رويال سيراميكا', nameEn: 'Royal Ceramica', noteAr: 'حوائط وديكورات بأسماء مجموعات' },
  { nameAr: 'ألفا سيراميك', nameEn: 'Alfa Ceramic', noteAr: 'حوائط وأرضيات — مدينة نصر و6 أكتوبر' },
  { nameAr: 'جلوريا للسيراميك والبورسلين', nameEn: 'Gloria', noteAr: 'سيراميك وبورسلين' },
  { nameAr: 'سيراميكا بريما', nameEn: 'Prima', noteAr: 'سيراميك' },
  { nameAr: 'سيراميكا روندي', nameEn: 'Rondi', noteAr: 'سيراميك' },
  { nameAr: 'مايوركا للسيراميك', nameEn: 'Mayorka', noteAr: 'سيراميك' },
  { nameAr: 'الأمراء للسيراميك — لابوتيه', nameEn: 'Al Omara / Labotie', noteAr: 'سيراميك' },
  { nameAr: 'سيراميكا ريماس', nameEn: 'Rimas', noteAr: 'سيراميك' },
];

/** Royal Ceramica's own collection names, as its site lists them, with the kind of tile each one is. */
export const ROYAL_COLLECTIONS: Array<{ nameAr: string; kindAr: string }> = [
  { nameAr: 'جريس', kindAr: 'أخشاب وأرضيات' },
  { nameAr: 'سكويرز', kindAr: 'حوائط ورخام' },
  { nameAr: 'برشيوس', kindAr: 'حوائط وديكور' },
  { nameAr: 'فالي', kindAr: 'أخشاب وأرضيات' },
  { nameAr: 'بورتورو', kindAr: 'حوائط ورخام' },
  { nameAr: 'فليم', kindAr: 'حوائط وديكور' },
  { nameAr: 'كابوسينو', kindAr: 'حوائط ورخام' },
  { nameAr: 'كلكتا', kindAr: 'حوائط ورخام' },
  { nameAr: 'وودلي', kindAr: 'حوائط ورخام' },
  { nameAr: 'موناكو', kindAr: 'حوائط ورخام' },
  { nameAr: 'فورست', kindAr: 'أخشاب وأرضيات' },
  { nameAr: 'تيمبر', kindAr: 'أخشاب وأرضيات' },
  { nameAr: 'سيكويا', kindAr: 'أخشاب وأرضيات' },
  { nameAr: 'سوبرانو', kindAr: 'أخشاب وأرضيات' },
  { nameAr: 'بريسما', kindAr: 'رخام' },
];

/**
 * The sizes a tile is actually sold in here, with the use the trade puts each one to. Displayed beside the
 * catalogue so a size that no product carries is still visible as a size the market knows.
 */
export const COMMON_TILE_SIZES: Array<{ w: number; h: number; useAr: string }> = [
  { w: 250, h: 400, useAr: 'حوائط الحمامات والمطابخ' },
  { w: 300, h: 600, useAr: 'حوائط حديثة وأرضيات صغيرة' },
  { w: 300, h: 900, useAr: 'حوائط حديثة' },
  { w: 400, h: 400, useAr: 'أرضيات اقتصادية وحمامات' },
  { w: 450, h: 450, useAr: 'أرضيات الغرف والطرقات' },
  { w: 600, h: 600, useAr: 'الأرضيات الأشهر للريسبشن والغرف' },
  { w: 600, h: 1200, useAr: 'ريسبشن كبير ومحلات ومكاتب' },
];
