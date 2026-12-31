import { cornerLeaves } from './corner';
import { frontsOf } from './fronts2';
import type { Project, Unit } from './types';

export type TakeoffKind = 'leaf' | 'drawer' | 'panel' | 'separator';

/**
 * The mark a design takeoff carries, on every sheet and in every row of the file.
 *
 * He sells design, not fabrication. A list of sizes that leaves the app without this line gets read at a bench as a
 * cut list, and the workshop cuts to numbers that were never meant to be cut to.
 */
export const DESIGN_ONLY_AR = 'استرشادي — مش للقص ولا للتنفيذ';
export const DESIGN_ONLY_EN = 'INDICATIVE — NOT FOR CUTTING OR FABRICATION';
export interface TakeoffRow {
  unitId: string;
  unitName: string;
  part: string;
  kind: TakeoffKind;
  width: number;
  height: number;
  thickness: number | null;
  /** Outside perimeter from the drawing, in mm. This is not a fabrication length. */
  nominalProfileMm: number | null;
}

const positive = (value: number): boolean => Number.isFinite(value) && value > 0;
export const takeoffMm = (n: number): string => String(Math.round(n * 1000) / 1000);

export function designTakeoff(p: Project) {
  const rows: TakeoffRow[] = [];
  const omittedUnitNames: string[] = [];
  for (const u of p.units) {
    const identity = { unitId: u.id, unitName: u.name };
    if (u.panel) {
      if (u.shape !== 'straight' || ![u.width, u.depth, u.height].every(positive)) {
        omittedUnitNames.push(u.name);
      } else {
        rows.push({ ...identity, part: '1', kind: 'separator', width: u.depth, height: u.height, thickness: u.width, nominalProfileMm: null });
      }
      continue;
    }
    if (u.category === 'appliance') continue;
    const front = (part: string, kind: TakeoffKind, width: number, height: number): TakeoffRow => ({
      ...identity, part, kind, width, height, thickness: null, nominalProfileMm: 2 * (width + height),
    });
    const fronts = (u: Unit): TakeoffRow[] => {
      // A corner's pieces come from its mechanism, which is the only place that knows the 135° chamfer has a leaf
      // on its diagonal face at all. Reading only the L body's two leaves left the chamfer out of every takeoff:
      // a piece on the drawing and not in the list is a list that is wrong.
      if (u.shape === 'corner') {
        return cornerLeaves(u).map((l, i) => front(String.fromCharCode(65 + i), l.drawer ? 'drawer' : 'leaf', l.width, l.height));
      }
      return frontsOf(u).map((f, i) => front(String(i + 1), f.kind, f.width, f.height));
    };
    const measured = fronts(u);
    if (!measured.length || !measured.every((f) => positive(f.width) && positive(f.height))) {
      omittedUnitNames.push(u.name);
    } else {
      rows.push(...measured);
    }
  }
  return { rows, omittedUnitNames, totalNominalMm: rows.reduce((total, row) => total + (row.nominalProfileMm ?? 0), 0) };
}

export interface TakeoffLabels {
  title: string; disclaimer: string; omitted: string; unit: string; part: string; kind: string;
  width: string; height: string; thickness: string; nominal: string; total: string;
  /** The short mark: it is the first line of the file and a column of its own in every row. */
  band: string;
  /** The heading of that column. */
  usage: string;
  kinds: Record<TakeoffKind, string>;
}

/**
 * The fixed fronts get their own table. A `kind: panel` row is a piece the workshop cuts, but it is not a door: it has
 * no hinge, no handle and no reveal, and the owner's sink carries one above its doors. Printed in the same table as the
 * leaves it reads like a door with no hinge column filled in, and a fitter makes it as a door.
 */
export const FIXED_PANEL_SECTION_AR = 'أوشاش ثابتة';
export const FIXED_PANEL_NOTE_AR = 'وش ثابت فوق الحوض';

/** Include the warning in the file too. Neutralize spreadsheet formulas in user-entered names. */
export function designTakeoffCsv(p: Project, labels: TakeoffLabels): string {
  const { rows, omittedUnitNames, totalNominalMm } = designTakeoff(p);
  // A fixed front is not a leaf: it is cut, but it has no hinge and no reveal, so it goes in its own table.
  const panels = rows.filter((r) => r.kind === 'panel');
  const fronts = rows.filter((r) => r.kind !== 'panel');
  const csv = (fields: string[]) => fields.map((value) => {
    const safe = /^[\s\u200b-\u200f\ufeff]*[=+\-@\t\r\n]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  }).join(',');
  return '\ufeff' + [
    // The mark is the first line of the file: opened on its own, pasted into a sheet, or read off a phone, the file
    // says what it is before it says anything else.
    csv([labels.band, '', '', '', '', '', '', '']),
    csv([labels.title, '', '', '', '', '', '', '']),
    csv([labels.disclaimer, '', '', '', '', '', '', '']),
    ...omittedUnitNames.map((name) => csv([labels.omitted, name, '', '', '', '', '', ''])),
    csv([labels.unit, labels.part, labels.kind, labels.width, labels.height, labels.thickness, labels.nominal, labels.usage]),
    // Every row carries the mark too: one copied row, on its own in another sheet, still says what it is.
    ...fronts.map((r) => csv([r.unitName, r.part, labels.kinds[r.kind], takeoffMm(r.width), takeoffMm(r.height),
      r.thickness === null ? '' : takeoffMm(r.thickness), r.nominalProfileMm === null ? '' : takeoffMm(r.nominalProfileMm), labels.band])),
    csv([labels.total, '', '', '', '', '', takeoffMm(totalNominalMm), labels.band]),
    // The fixed fronts, in their own table: a piece to cut that is not a door.
    ...(panels.length ? [
      csv(['', '', '', '', '', '', '', '']),
      csv([FIXED_PANEL_SECTION_AR, '', '', '', '', '', '', '']),
      csv([labels.unit, labels.part, labels.kind, labels.width, labels.height, labels.thickness, labels.nominal, labels.usage]),
      ...panels.map((r) => csv([r.unitName, r.part, `${labels.kinds[r.kind]} - ${FIXED_PANEL_NOTE_AR}`, takeoffMm(r.width), takeoffMm(r.height),
        r.thickness === null ? '' : takeoffMm(r.thickness), r.nominalProfileMm === null ? '' : takeoffMm(r.nominalProfileMm), labels.band])),
    ] : []),
  ].join('\r\n') + '\r\n';
}
