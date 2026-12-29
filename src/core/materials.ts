import raw from './materials.data.json' with { type: 'json' };

/**
 * The material catalogue: what the Egyptian suppliers actually sell, by company.
 *
 * 831 rows, 46 companies, 12 categories, from the final catalogue export. Nothing here is invented: a field the
 * supplier did not print stays empty and is drawn as «—», never as a blank that reads like a bug.
 *
 * Three rules the owner set for these rows, and the app keeps them:
 *  - `codeInternal` (45 rows, marble and granite): the code is OURS, not the supplier's. The row says so, in the app
 *    and on anything printed from it, so nobody sends our own code to a workshop as the number a product is bought by.
 *  - `confirmed` is true only for a row the catalogue marks confirmed (681 of 831). The other 150 are listed and
 *    marked «غير متأكد»: they are shown, and they are never presented to a client as confirmed.
 *  - 172 rows carry no code at all. They are shown by name and they are not filtered by a code they do not have.
 *
 * The colour chip is derived from the colour NAME, because the export carries no colour value: it is marked
 * approximate so the catalogue never claims to be the manufacturer's own colour card.
 */

export type MaterialCategory =
  | 'uv' | 'cladding' | 'fiber' | 'aluminium_sheet' | 'aluminium_finish' | 'handle'
  | 'ceramic' | 'porcelain' | 'granite' | 'marble' | 'corner_unit' | 'door_type';

export interface MaterialRow {
  company: string;
  category: MaterialCategory;
  nameAr: string;
  nameEn: string;
  code: string;
  /** `supplier`, `internal`, or empty when the export says nothing. */
  codeSource: string;
  /** True when the code is the app's own, not the supplier's: the row must say so wherever it is shown. */
  codeInternal: boolean;
  modelNo: string;
  finish: string;
  size: string;
  source: string;
  /** `confirmed`, `pending-verify` or `unconfirmed`, exactly as the catalogue writes it. */
  status: string;
  verifiedBy: string;
  /** False unless the catalogue marks the row confirmed. */
  confirmed: boolean;
  swatch: string;
  swatchApprox: boolean;
}

export interface MaterialSection {
  id: MaterialCategory;
  nameAr: string;
  nameEn: string;
}

/** The twelve categories, in the order a workshop looks for them: panels first, then stone, then hardware. */
export const MATERIAL_SECTIONS: MaterialSection[] = [
  { id: 'uv', nameAr: 'UV', nameEn: 'UV' },
  { id: 'cladding', nameAr: 'كلادينج', nameEn: 'Cladding' },
  { id: 'fiber', nameAr: 'فايبر', nameEn: 'Fibre' },
  { id: 'aluminium_sheet', nameAr: 'شيت ألومنيوم', nameEn: 'Aluminium sheet' },
  { id: 'aluminium_finish', nameAr: 'ألوان ألومنيوم', nameEn: 'Aluminium finishes' },
  { id: 'handle', nameAr: 'مقابض', nameEn: 'Handles' },
  { id: 'ceramic', nameAr: 'سيراميك', nameEn: 'Ceramic' },
  { id: 'porcelain', nameAr: 'بورسلين', nameEn: 'Porcelain' },
  { id: 'granite', nameAr: 'جرانيت', nameEn: 'Granite' },
  { id: 'marble', nameAr: 'رخام', nameEn: 'Marble' },
  { id: 'corner_unit', nameAr: 'وحدات ركنة', nameEn: 'Corner units' },
  { id: 'door_type', nameAr: 'أنواع ضلف', nameEn: 'Door types' },
];

export const MATERIALS: MaterialRow[] = (raw as { rows: MaterialRow[] }).rows;

export const materialsOf = (category: MaterialCategory): MaterialRow[] =>
  MATERIALS.filter((m) => m.category === category);

/** Rows grouped by company, the way each supplier's catalogue is laid out, companies in first-seen order. */
export function materialsByCompany(category: MaterialCategory): Array<{ company: string; rows: MaterialRow[] }> {
  const out: Array<{ company: string; rows: MaterialRow[] }> = [];
  for (const row of materialsOf(category)) {
    const found = out.find((g) => g.company === row.company);
    if (found) found.rows.push(row);
    else out.push({ company: row.company, rows: [row] });
  }
  return out;
}

/**
 * What to write on a row. The supplier's own English name first; when there is none, the code, because the code is
 * the product a workshop orders by. When there is neither, an em dash — an empty line reads like a loading bug.
 */
export function materialLabel(row: MaterialRow): string {
  return row.nameAr || row.nameEn || row.code || '—';
}

export interface MaterialsSummary {
  total: number;
  bySection: Array<{ id: MaterialCategory; count: number }>;
  companies: number;
  approximateSwatches: number;
  unconfirmed: number;
  /** Rows whose code is the app's own: they must be marked wherever they appear. */
  internalCodes: number;
  /** Rows with no code at all: shown by name, never filtered by a code. */
  withoutCode: number;
}

export function materialsSummary(): MaterialsSummary {
  return {
    total: MATERIALS.length,
    bySection: MATERIAL_SECTIONS.map((s) => ({ id: s.id, count: materialsOf(s.id).length })),
    companies: new Set(MATERIALS.map((m) => m.company)).size,
    approximateSwatches: MATERIALS.filter((m) => m.swatchApprox).length,
    unconfirmed: MATERIALS.filter((m) => !m.confirmed).length,
    internalCodes: MATERIALS.filter((m) => m.codeInternal).length,
    withoutCode: MATERIALS.filter((m) => !m.code).length,
  };
}

/**
 * The catalogue, filtered the way somebody at a bench looks for a colour: by code, by name, or by company.
 *
 * A row with no code is never hidden by a code search: it has no code to match, and a search that silently drops
 * every marble row because the export gave them no code is a search that lies about the catalogue.
 */
export function searchMaterials(query: string, category?: MaterialCategory): MaterialRow[] {
  const q = query.trim().toLowerCase();
  const pool = category ? materialsOf(category) : MATERIALS;
  if (!q) return pool;
  return pool.filter((r) => {
    const hay = `${r.code} ${r.modelNo} ${r.nameAr} ${r.nameEn} ${r.company} ${r.finish}`.toLowerCase();
    if (hay.includes(q)) return true;
    return !r.code && `${r.nameAr} ${r.nameEn}`.toLowerCase().includes(q);
  });
}

/** What the row's code is, in words, for the badge the catalogue shows next to it. */
export function codeSourceLabel(row: MaterialRow): string {
  if (!row.code) return 'من غير كود';
  return row.codeInternal ? 'كود داخلي' : 'كود المورد';
}

/** The status, in the words the owner uses. */
export function statusLabel(row: MaterialRow): string {
  if (row.status === 'confirmed') return 'مؤكد';
  return row.status === 'pending-verify' ? 'محتاج تأكيد' : 'غير متأكد';
}
