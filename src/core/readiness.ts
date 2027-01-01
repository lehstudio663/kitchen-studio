import { STANDARD_BAR_MM } from './aluminium';
import { applianceKindOf } from './applianceNames';
import { isSinkUnit } from './baseDetails';
import { fmtMm } from './format';
import { preflight, type RuleResult } from './preflight';
import { cornerFronts } from './fronts';
import { frontsOf } from './fronts2';
import { wallFrames } from './room';
import { unitRefs } from './unitRef';
import type { Project, Unit } from './types';

/**
 * Is this page buildable, and if not, what exactly is missing?
 *
 * «من ٣٦ صفحة، ٢ بس قابلة للتنفيذ»: every page of the set carried the same blanket mark — «استرشادي — مش للقص ولا
 * للتنفيذ» — so a page whose numbers are all real was stamped the same as a page whose hinge sides were never chosen.
 * A reader had no way to tell which pages he could build from, and a fitter holding one sheet had no way to tell at all.
 *
 * The status is COMPUTED, per page, from the values the page itself prints. A page becomes buildable on its own the
 * moment every value it states is in the model — there is no second list anywhere saying which pages are ready, because
 * a list kept beside the pages drifts from them (the index did, by a page).
 *
 * The rule this is built on: a value the model does not hold is not a value the paper may print. `frontsOf` fills an
 * unchosen hinge side with a left/right alternation, and `handleStyle` is undefined until he picks one — both were
 * printed as if he had chosen them. This module reads the model's own record of that difference (`hingeAssumed`,
 * `undefined`), never a default: `??` is how a default became a decision.
 */

/** A fact a page prints that the model may not hold. */
export type FactId = 'hingeSide' | 'handleType' | 'barLength';

export interface MissingFact {
  id: FactId;
  /** The words the sheet uses for it: «جهة المفصلة». */
  label: string;
  /** How many units (or the one stock length) it is missing on. */
  count: number;
  /** The units it is missing on, by the code the drawings print. */
  units: string[];
}

/** A page that is not a drawing at all: the contents, the check report, the perspective. */
export type PageState = 'ready' | 'indicative' | 'reference';

export interface PageStatus {
  state: PageState;
  /** The one line the page prints. */
  line: string;
  missing: MissingFact[];
  /** The design side: the rules the kitchen breaks, on this page's own units and wall. */
  violations: Array<{ rule: number; title: string; units: string[] }>;
}

export type PageKind =
  | 'plan' | 'legend' | 'elevation' | 'detail' | 'freeUnits' | 'doors' | 'positions'
  | 'unitTable' | 'separators' | 'points' | 'cutList' | 'index' | 'report' | 'shot';

export interface PageScope {
  kind: PageKind;
  /** For a unit's own page. */
  unitId?: string;
  /** For a wall's elevation. */
  wall?: number;
}

/** A cabinet: something with fronts on it. An appliance is a space, not a cabinet. */
function cabinets(p: Project): Unit[] {
  return p.units.filter((u) => !u.panel && (isSinkUnit(u) || !applianceKindOf(u)));
}

/** The fronts a cabinet carries, whatever its shape. A corner keeps its leaves in `cornerFronts`. */
function frontsFor(u: Unit): Array<{ kind: string; hinge?: string; hingeAssumed?: boolean }> {
  return u.shape === 'corner' ? cornerFronts(u).map(() => ({ kind: 'leaf' })) : frontsOf(u);
}

/** Does this cabinet print a handle, and therefore need to know which one? */
function carriesHandle(u: Unit): boolean {
  return frontsFor(u).length > 0;
}

/** The units a page is about: the wall's own, one unit, or the whole kitchen. */
function scopeUnits(p: Project, scope: PageScope): Unit[] {
  const all = cabinets(p);
  if (scope.kind === 'detail') {
    return all.filter((u) => u.id === scope.unitId);
  }
  if (scope.kind === 'freeUnits') {
    return all.filter((u) => u.shape === 'free');
  }
  if (scope.kind === 'elevation') {
    const wall = scope.wall ?? 0;
    const walls = Math.max(1, wallFrames(p.room).length);
    return all.filter((u) => (u.shape === 'corner'
      ? u.vertex === wall || (u.vertex - 1 + walls) % walls === wall
      : u.shape === 'straight' && u.wall === wall));
  }
  return all;
}

/**
 * The hinge side of every leaf on these cabinets.
 *
 * A corner's leaves have no hinge field in the model at all: `doorSide` answers which leg of the corner a leaf is on,
 * not which edge it is hinged at, and reading it as a hinge side is a field answering a different question. So a
 * corner is missing this fact until the model holds it — which is the honest number, not a zero.
 */
function hingeGap(p: Project, units: Unit[]): MissingFact | null {
  const refs = unitRefs(p);
  const bad: string[] = [];
  for (const u of units) {
    if (u.shape === 'corner') {
      if (cornerFronts(u).length > 0) bad.push(refs.get(u.id) ?? u.name);
      continue;
    }
    // A flap lifts on its top edge: that is the mechanism, not a side he chooses.
    const leaves = frontsOf(u).filter((f) => f.kind === 'leaf' && f.hinge !== 'top');
    if (leaves.some((f) => f.hingeAssumed)) bad.push(refs.get(u.id) ?? u.name);
  }
  if (!bad.length) return null;
  return { id: 'hingeSide', label: 'جهة المفصلة', count: bad.length, units: bad };
}

/** The handle: bar, integrated profile, or none. Undefined is not «none». */
function handleGap(p: Project, units: Unit[]): MissingFact | null {
  const refs = unitRefs(p);
  const bad = units.filter((u) => carriesHandle(u) && u.handleStyle === undefined).map((u) => refs.get(u.id) ?? u.name);
  if (!bad.length) return null;
  return { id: 'handleType', label: 'نوع المقبض', count: bad.length, units: bad };
}

/** The stock length the bars are bought in. Assumed at the trade length until he says otherwise. */
function barGap(p: Project): MissingFact | null {
  const mm = p.settings?.barMm;
  if (Number.isFinite(mm) && (mm as number) > 0) return null;
  return { id: 'barLength', label: `طول البار (مفترض ${fmtMm(STANDARD_BAR_MM)} مم)`, count: 1, units: [] };
}

/** Which facts a page prints — and therefore which ones it cannot be built without. */
const PAGE_FACTS: Record<PageKind, FactId[]> = {
  // The plan draws the room, the cabinets and the room's own doors and windows. A cabinet's leaf side is not on it.
  plan: [],
  legend: [],
  // The elevation draws each leaf, its swing and its handle.
  elevation: ['hingeSide', 'handleType'],
  // A free-standing unit is a cabinet like any other: its leaf has a side and its front has a handle.
  freeUnits: ['hingeSide', 'handleType'],
  // The detail prints the hinge positions on the leaf and the unit's own section.
  detail: ['hingeSide'],
  doors: ['hingeSide', 'handleType'],
  // A position is set out from numbers the designer typed. Nothing on this table is a default.
  positions: [],
  unitTable: [],
  separators: [],
  points: [],
  // The cut list changes with the handle: an integrated profile is a rail, a bar is a purchase.
  cutList: ['handleType', 'barLength'],
  index: [],
  report: [],
  shot: [],
};

const REFERENCE_PAGES: PageKind[] = ['legend', 'index', 'report', 'shot'];

const unitsWord = (n: number): string => (n === 1 ? 'وحدة واحدة' : n === 2 ? 'وحدتين' : n <= 10 ? `${n} وحدات` : `${n} وحدة`);

/**
 * «جاهزة للقص»: the two things that have to be true, said separately.
 *
 * The first cut of this line counted one thing — every value the page prints is in the model — and called the page
 * «قابلة للتنفيذ». That is «البيانات كاملة», not «التصميم صح»: a kitchen with every value chosen and three appliances
 * standing against a base with no 2 cm spacer has all its data and a real defect, and the sheet would have called it
 * buildable. Whoever cuts to that page finds the appliance will not open, and the man who sold the kitchen carries it.
 * So the line states the DATA and the DESIGN apart — «ناقص: جهة المفصلة على ٧ وحدات» and «٣ مخالفات تصميم: فاصل ٢ سم —
 * W4-04 · W4-01 · W2-01» — and the page is only «جاهزة للقص» when both are clean. The word says what the app knows:
 * the paper is ready to be cut from. Whether the design is right is the rules' answer, and they are printed beside it.
 */
export function pageStatus(p: Project, scope: PageScope, opts: { design?: boolean } = {}): PageStatus {
  if (REFERENCE_PAGES.includes(scope.kind)) {
    return { state: 'reference', line: 'صفحة تعريف — مش رسمة تنفيذ', missing: [], violations: [] };
  }
  const units = scopeUnits(p, scope);
  const wanted = PAGE_FACTS[scope.kind];
  const missing: MissingFact[] = [];
  if (wanted.includes('hingeSide')) { const g = hingeGap(p, units); if (g) missing.push(g); }
  if (wanted.includes('handleType')) { const g = handleGap(p, units); if (g) missing.push(g); }
  if (wanted.includes('barLength')) { const g = barGap(p); if (g) missing.push(g); }
  // The design half reads `preflight`, and `preflight` draws the elevations, and an elevation prints this line: asking
  // for the design here would call itself forever. A renderer asks for the data half (`design: false`) and the page
  // frame, which sits outside that loop, prints the whole line.
  const violations = opts.design === false ? [] : pageViolations(p, scope, units);
  const dataPart = missing.length
    ? `ناقص: ${missing.map((m) => (m.id === 'barLength' ? m.label : `${m.label} على ${unitsWord(m.count)}`)).join(' · ')}`
    : 'القيم كاملة';
  const designPart = violations.length
    ? `${violations.length} مخالفات تصميم: ${violations.slice(0, 3).map((v) => `${v.title}${v.units.length ? ` — ${v.units.slice(0, 3).join(' · ')}` : ''}`).join(' · ')}`
    : 'التصميم مطابق لقواعدك';
  const line = !missing.length && !violations.length ? 'جاهزة للقص' : `${dataPart} · ${designPart}`;
  return { state: !missing.length && !violations.length ? 'ready' : 'indicative', line, missing, violations };
}

/**
 * The rules this page's own units and wall break.
 *
 * `preflight` already answers this for the kitchen; the page takes the part that is about it — a violation on wall 2
 * belongs on wall 2's sheet, not on every sheet in the set — and a rule with no wall and no unit is about the kitchen
 * and goes on every drawing page. A rule the model cannot answer yet is not a defect and is not counted here.
 */
const violationCache = new WeakMap<Project, RuleResult[]>();
function pageViolations(p: Project, scope: PageScope, units: Unit[]): Array<{ rule: number; title: string; units: string[] }> {
  let all = violationCache.get(p);
  if (!all) {
    all = preflight(p).filter((r) => r.status === 'fail' && !r.noData);
    violationCache.set(p, all);
  }
  const refs = unitRefs(p);
  // Only codes a reader can find on the sheet: a rule that names an opening carries an internal id, and «o_g6j7nztw» on a
  // page is noise a fitter cannot look up.
  const asFact = (r: RuleResult) => ({ rule: r.rule, title: r.titleAr, units: r.unitIds.map((id) => refs.get(id)).filter((x): x is string => !!x) });
  // A page about the whole kitchen carries every violation in it. The plan is the sheet a fitter sets the kitchen out
  // from; a rule broken on the far wall is still a rule broken in this kitchen.
  const whole = scope.kind === 'plan' || scope.kind === 'positions' || scope.kind === 'unitTable'
    || scope.kind === 'separators' || scope.kind === 'points' || scope.kind === 'doors' || scope.kind === 'cutList';
  if (whole) return all.map(asFact);
  // A page about one wall or one cabinet carries the violations that name it. The unit ids are matched against EVERY
  // unit on the page, appliances included: rule 6 names the washing machine, and the machine is not a cabinet, so
  // matching only cabinets dropped the one real defect in the owner's kitchen from every page of the set.
  const onPage = p.units.filter((u) => !u.panel && (scope.kind === 'detail'
    ? u.id === scope.unitId
    : scope.kind === 'freeUnits'
      ? u.shape === 'free'
      : u.shape === 'corner'
        ? u.vertex === scope.wall || (u.vertex - 1 + Math.max(1, wallFrames(p.room).length)) % Math.max(1, wallFrames(p.room).length) === scope.wall
        : u.shape === 'straight' && u.wall === scope.wall));
  const mine = new Set(onPage.map((u) => u.id));
  const wall = scope.kind === 'elevation' ? scope.wall : undefined;
  return all
    .filter((r) => {
      if (r.unitIds.length) return r.unitIds.some((id) => mine.has(id));
      if (r.walls.length) return wall !== undefined ? r.walls.includes(wall + 1) : true;
      return true;
    })
    .map(asFact);
}

/** Just the line, for a caller that only prints it. */
export function pageStatusLine(p: Project, scope: PageScope): string {
  return pageStatus(p, scope).line;
}

/** The colour a page prints its status in: green when it is buildable, the warning colour when it is not. */
export function statusColour(state: PageState): string {
  return state === 'ready' ? '#1d6b3f' : state === 'indicative' ? '#B4552A' : '#3b4652';
}

/**
 * Every page of a set, with its status. The one place the count of buildable pages comes from.
 *
 * The export, the screen and the test all read this: a count computed twice is a count that disagrees with itself, and
 * the disagreement is always found by the reader holding the paper.
 */
export function sheetStatuses(p: Project, opts: { shot?: boolean; report?: boolean } = {}): Array<{ label: string; scope: PageScope; status: PageStatus }> {
  const out: Array<{ label: string; scope: PageScope; status: PageStatus }> = [];
  const push = (label: string, scope: PageScope): void => { out.push({ label, scope, status: pageStatus(p, scope) }); };
  if (opts.report) push('تقرير الفحص قبل التصدير', { kind: 'report' });
  push('المسقط العام', { kind: 'plan' });
  push('دليل الرموز', { kind: 'legend' });
  if (opts.shot) push('المنظور', { kind: 'shot' });
  for (const f of wallFrames(p.room)) push(`واجهة حيطة ${f.index}`, { kind: 'elevation', wall: f.index });
  for (const u of p.units) if (!u.panel) push('تفصيل وحدة', { kind: 'detail', unitId: u.id });
  push('جدول الضلف', { kind: 'doors' });
  push('موقع كل وحدة', { kind: 'positions' });
  push('بيانات الوحدات والفتحات', { kind: 'unitTable' });
  push('الفواصل', { kind: 'separators' });
  push('جدول النقاط', { kind: 'points' });
  if (p.units.some((u) => !u.panel)) push('قايمة القص', { kind: 'cutList' });
  push('الفهرس', { kind: 'index' });
  return out;
}
