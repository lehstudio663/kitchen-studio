/**
 * The colours an aluminium profile is sold in here.
 *
 * An aluminium kitchen is a frame, and the frame is bought in a colour off a coater's chart, not mixed on site. The
 * names are the ones a client uses at the showroom — أبيض، أوف وايت، شامبانيا، رمادي، أسود مطفي، خشبي، ذهبي — and the
 * chart they come from is a powder-coating range that names them the same way (AluTrimPro's 98-finish range, and the
 * RAL references 9016 and 9010 it lists).
 */
export interface AluminiumFinish {
  id: string;
  nameAr: string;
  nameEn: string;
  colour: string;
  gloss: 'matt' | 'satin' | 'gloss';
}

export const ALUMINIUM_FINISHES: AluminiumFinish[] = [
  { id: 'alu-white-9016', nameAr: 'أبيض 9016', nameEn: 'White 9016', colour: '#F1F1ED', gloss: 'satin' },
  { id: 'alu-off-white', nameAr: 'أوف وايت', nameEn: 'Off white', colour: '#F7F5EF', gloss: 'satin' },
  { id: 'alu-champagne', nameAr: 'شامبانيا', nameEn: 'Champagne', colour: '#C9B79A', gloss: 'satin' },
  { id: 'alu-grey', nameAr: 'رمادي', nameEn: 'Grey', colour: '#9A9DA1', gloss: 'satin' },
  { id: 'alu-smoke-grey', nameAr: 'رمادي دخن', nameEn: 'Smoke grey', colour: '#6E7175', gloss: 'matt' },
  { id: 'alu-black-matt', nameAr: 'أسود مطفي', nameEn: 'Matt black', colour: '#232527', gloss: 'matt' },
  { id: 'alu-black-gloss', nameAr: 'أسود لامع', nameEn: 'Gloss black', colour: '#1A1B1D', gloss: 'gloss' },
  { id: 'alu-silver', nameAr: 'فضي (ألومنيوم طبيعي)', nameEn: 'Natural anodised', colour: '#B9BEC2', gloss: 'satin' },
  { id: 'alu-wood', nameAr: 'خشبي', nameEn: 'Wood grain', colour: '#A9855F', gloss: 'matt' },
  { id: 'alu-gold', nameAr: 'ذهبي', nameEn: 'Gold', colour: '#C8A24B', gloss: 'gloss' },
];

export const aluminiumById = (id: string | undefined): AluminiumFinish | undefined =>
  ALUMINIUM_FINISHES.find((a) => a.id === id);
