import raw from './materials.data.json' with { type: 'json' };

/**
 * The material catalogue: what the Egyptian suppliers actually sell, by company.
 *
 * 386 rows from the suppliers' own catalogues (UV lacquer, cladding, aluminium sheet, handles). A row is `confirmed`
 * when it came off a supplier's catalogue; three Dolphin handles came off shop product pages instead and are marked
 * unconfirmed: they are listed and pickable in the design, and they never enter a count or a price.
 *
 * Two rules the owner set for these rows, and the app keeps them:
 *  - `nameAr` is empty on every row, because no supplier published an Arabic name. No translation is invented and
 *    put where the company's own name should be: the row shows the English name, or the code, exactly as published.
 *  - A field the catalogue did not print stays empty and is drawn as «—», never as a blank that reads like a bug.
 *
 * The colour chip is derived from the colour NAME, because the export carries no colour value: it is marked
 * approximate so the catalogue never claims to be the manufacturer's own colour card.
 */

export type MaterialCategory = 'uv' | 'cladding' | 'aluminium_sheet' | 'handle';

export interface MaterialRow {
  company: string;
  category: MaterialCategory;
  nameAr: string;
  nameEn: string;
  code: string;
  finish: string;
  size: string;
  source: string;
  status: string;
  /** False for a row that came off a shop's product page rather than a supplier's catalogue. */
  confirmed: boolean;
  swatch: string;
  swatchApprox: boolean;
}

export interface MaterialSection {
  id: MaterialCategory;
  nameAr: string;
  nameEn: string;
}

/** The four sections, in the order they are sold in. Fibre is absent on purpose: no published colour card. */
export const MATERIAL_SECTIONS: MaterialSection[] = [
  { id: 'uv', nameAr: 'UV', nameEn: 'UV' },
  { id: 'cladding', nameAr: 'كلادينج', nameEn: 'Cladding' },
  { id: 'aluminium_sheet', nameAr: 'شيت ألومنيوم', nameEn: 'Aluminium sheet' },
  { id: 'handle', nameAr: 'مقابض', nameEn: 'Handles' },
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
  approximateSwatches: number;
  unconfirmed: number;
}

export function materialsSummary(): MaterialsSummary {
  return {
    total: MATERIALS.length,
    bySection: MATERIAL_SECTIONS.map((s) => ({ id: s.id, count: materialsOf(s.id).length })),
    approximateSwatches: MATERIALS.filter((m) => m.swatchApprox).length,
    unconfirmed: MATERIALS.filter((m) => !m.confirmed).length,
  };
}
