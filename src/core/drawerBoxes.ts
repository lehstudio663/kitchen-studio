/**
 * What carries a drawer.
 *
 * A drawer front is a face; what makes it a drawer is a box on a runner, and the box has a length, a load and a code
 * the workshop orders by. The rows here are the ones the Just Top / Blum study marks as confirmed, with the numbers
 * the catalogue prints — an unconfirmed row is a guess, and a guess on a cut list is a part that comes back.
 */
export type DrawerBoxId = 'tandem350' | 'tandem400' | 'inner500' | 'slide45';

export interface DrawerBox {
  id: DrawerBoxId;
  /** What it is called on the hardware line, in his language. */
  nameAr: string;
  /** The box's own length front to back, mm: the number that has to fit inside the unit. */
  lengthMm: number;
  /** The load the manufacturer publishes, kg. */
  loadKg: number;
  code: string;
  /** Where the numbers came from, so a number on the sheet can be traced to a page. */
  sourceUrl: string;
  noteAr: string;
}

export const DRAWER_BOXES: DrawerBox[] = [
  {
    id: 'tandem350', nameAr: 'صندوق درج تاندم أنتارو M 350', lengthMm: 350, loadKg: 30, code: 'BLUM-TB-M350',
    sourceUrl: 'https://www.tarekelsallab.com/ar/product/blum-drawer-box-system-antaro-m-350-mm-2/',
    noteAr: 'جنب ٨٣ مم · سوفت كلوز وفتح كامل',
  },
  {
    id: 'tandem400', nameAr: 'صندوق درج تاندم أنتارو M 400', lengthMm: 400, loadKg: 30, code: 'BLUM-TB-M400',
    sourceUrl: 'https://www.tarekelsallab.com/ar/product/blum-drawer-box-system-antaro-m-400-mm/',
    noteAr: 'المقاس الشائع في الوحدات الأرضية',
  },
  {
    id: 'inner500', nameAr: 'درج داخلي أنتارو M 500', lengthMm: 500, loadKg: 30, code: 'BLUM-TB-INNER500',
    sourceUrl: 'https://www.tarekelsallab.com/ar/product/blum-drawer-inner-box-system-antaro-m-500-mm/',
    noteAr: 'درج جوّا درج — بيضاعف التخزين في نفس الواجهة',
  },
  {
    id: 'slide45', nameAr: 'مجرى سحب كامل ٤٥ سم', lengthMm: 450, loadKg: 45, code: 'EG-SLIDE45',
    sourceUrl: 'https://hanimex.net/buy-full-extension-push-open-undermount-slide-45-cm-022917004.html',
    noteAr: 'المجرى القياسي لأي درج في مطبخ مصري',
  },
];

/** Room behind the box: the back panel it sits against, and the clearance the runner needs, mm. */
export const DRAWER_BOX_CLEARANCE_MM = 20;

export function drawerBoxById(id: string | undefined | null): DrawerBox | undefined {
  if (!id) return undefined;
  return DRAWER_BOXES.find((b) => b.id === id);
}

/** The clear depth inside a unit, mm: its own depth less the back panel it is built with. */
export function innerDepthOf(u: { depth: number; panelThickness?: number }): number {
  return Math.max(0, u.depth - (u.panelThickness ?? 18));
}

/**
 * A box that does not fit the unit it is drawn in is a box the workshop cannot fit, and the kitchen comes back.
 * The reason carries both numbers, so the fix is one number and not a search.
 */
export function drawerBoxProblem(u: {
  depth: number; panelThickness?: number; drawerBox?: DrawerBoxId; drawers?: number;
}): string | null {
  const box = drawerBoxById(u.drawerBox);
  if (!box || (u.drawers ?? 0) <= 0) return null;
  const inner = innerDepthOf(u);
  const need = box.lengthMm + DRAWER_BOX_CLEARANCE_MM;
  if (inner >= need) return null;
  return `${box.nameAr} طوله ${box.lengthMm} مم ومحتاج ${need} مم عمق داخلي (مع ${DRAWER_BOX_CLEARANCE_MM} مم خلوص)، والوحدة دي داخلها ${Math.round(inner)} مم. اختار صندوق أقصر أو وحدة أعمق.`;
}
