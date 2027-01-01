import type { Issue, IssueCode } from '../core/checks';
import type { FrontProblem } from '../core/fronts';
import { fmtMm } from '../core/format';

export type Lang = 'ar' | 'en';

const templates: Record<Lang, Record<IssueCode, string>> = {
  en: {
    RUN_OVERRUN: 'Wall {wall} ({layer} run): {used} mm of units, {available} mm available, overrun {overrun} mm',
    OUT_OF_WALL: '{name}: extends {by} mm past the end of wall {wall}',
    OUTSIDE_ROOM: '{name}: sticks out past wall {wall} by {by} mm',
    UNIT_OVERLAP: '{a} and {b} overlap by {depth} mm',
    DOOR_BLOCKED: '{name}: blocks the doorway on wall {wall} by {by} mm',
    DOOR_SWING: '{name}: is hit by the door swing on wall {wall} by {by} mm',
    UNIT_BLOCKS_WINDOW: '{name}: covers the window on wall {wall}',
    BAD_CORNER_UNIT: '{name}: invalid corner unit ({reason})',
    FRONT_PROBLEM: '{name}: the fronts do not fit — {detail}',
    OPENING_OUT_OF_WALL: 'The {kind} on wall {wall} does not fit inside the wall',
    TILE_MISMATCH: 'The floor and the splashback are the same tile in two sizes: floor {floorTile} mm at a {floorJoint} mm joint, wall {wallTile} mm at {wallJoint} mm',
    DRAWER_BOX_TOO_LONG: '{name}: the drawer box does not fit ({reason})',
    RUN_REMAINDER: 'Wall {wall} ({layer} run): {free} mm left over, under {min} mm — nothing fits there',
    COLUMN_CLASH: '{name}: stands on a column by {overlap} mm — it cannot be cut as drawn',
  },
  ar: {
    RUN_OVERRUN: 'الحيطة {wall} ({layer}): الوحدات {used} مم والمتاح {available} مم، زيادة {overrun} مم',
    OUT_OF_WALL: '{name}: بيعدّي نهاية الحيطة {wall} بـ {by} مم',
    OUTSIDE_ROOM: '{name}: طالع بره الحيطة {wall} بـ {by} مم',
    UNIT_OVERLAP: '{a} و{b} متداخلين بـ {depth} مم',
    DOOR_BLOCKED: '{name}: سادّ مدخل الباب على الحيطة {wall} بـ {by} مم',
    DOOR_SWING: '{name}: فرش الباب على الحيطة {wall} بيخبط فيه بـ {by} مم',
    UNIT_BLOCKS_WINDOW: '{name}: مغطّي الشباك على الحيطة {wall}',
    BAD_CORNER_UNIT: '{name}: وحدة ركنة غير صالحة ({reason})',
    FRONT_PROBLEM: '{name}: الواجهة مش مظبوطة — {detail}',
    OPENING_OUT_OF_WALL: '{kind} على الحيطة {wall} مش داخل في طول الحيطة',
    TILE_MISMATCH: 'الأرضية والسيراميك نفس البلاطة بمقاسين: الأرضية {floorTile} مم بفاصل {floorJoint} مم، والحيطة {wallTile} مم بفاصل {wallJoint} مم',
    DRAWER_BOX_TOO_LONG: '{name}: صندوق الدرج مش داخل ({reason})',
    RUN_REMAINDER: 'الحيطة {wall} ({layer}): باقي {free} مم، أقل من {min} مم — مفيش حاجة بتقعد فيه',
    COLUMN_CLASH: '{name}: واقفة على عمود بتداخل {overlap} مم — مش هتتركّب زي ما هي مرسومة',
  },
};

const layerWords: Record<Lang, Record<string, string>> = {
  en: { floor: 'base', wall: 'wall units' },
  ar: { floor: 'سفلي', wall: 'علوي' },
};
const kindWords: Record<Lang, Record<string, string>> = {
  en: { door: 'door', window: 'window' },
  ar: { door: 'الباب', window: 'الشباك' },
};

export function formatIssue(issue: Issue, lang: Lang = 'ar'): string {
  return templates[lang][issue.code].replace(/\{(\w+)\}/g, (_, key: string) => {
    const val = issue.data[key];
    if (val === undefined) return `{${key}}`;
    if (key === 'layer') return layerWords[lang][String(val)] ?? String(val);
    if (key === 'kind') return kindWords[lang][String(val)] ?? String(val);
    return typeof val === 'number' && key !== 'wall' ? fmtMm(val) : String(val);
  });
}

const frontTemplates: Record<Lang, Record<FrontProblem['code'], string>> = {
  en: {
    LEAF_SUM: 'Leaf widths add up to {sum} mm, the unit is {width} mm',
    LEAF_COUNT: '{given} leaf widths for {leaves} leaves',
    LEAF_ZERO: 'A leaf width is zero or less',
    TOO_MANY_DRAWERS: '{drawers} drawers is too many for a {height} mm front',
    DRAWER_COUNT: '{given} drawer heights for {drawers} drawers',
    DRAWER_ZERO: 'A drawer height is zero or less',
    DRAWER_SUM: 'The drawers take {sum} mm of a {height} mm front, with no room left for the doors',
  },
  ar: {
    LEAF_SUM: 'عرض الضلف بيجمع {sum} مم والوحدة {width} مم',
    LEAF_COUNT: '{given} عرض لـ{leaves} ضلفة',
    LEAF_ZERO: 'في ضلفة عرضها صفر أو أقل',
    TOO_MANY_DRAWERS: '{drawers} درج كتير على وحدة ارتفاعها {height} مم',
    DRAWER_COUNT: '{given} ارتفاع لـ{drawers} درج',
    DRAWER_ZERO: 'في درج ارتفاعه صفر أو أقل',
    DRAWER_SUM: 'الأدراج واخدة {sum} مم من {height} مم ومفيش مكان للدرف',
  },
};

/** The same front problem, in his language. */
export function formatFrontProblem(p: FrontProblem, lang: Lang = 'ar'): string {
  return frontTemplates[lang][p.code].replace(/\{(\w+)\}/g, (_, k: string) => String(p.data[k] ?? ''));
}
