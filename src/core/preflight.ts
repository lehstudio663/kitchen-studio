import { MIN_REMAINDER_MM, runReports } from './checks';
import { fmtMm } from './format';
import { doorFinishById } from './catalogue';
import { finishesOf } from './finish';
import { layerOf, unitSpans } from './units';
import { frontsAreDrawn, frontsOf } from './fronts2';
import { wallFrames } from './room';
import { planSvg } from '../render2d/planSvg';
import { labelMismatch, pageVerdict, viewsMissingLabel } from '../export/pageGuards';
import { unitRefs } from './unitRef';
import { checkProject } from './checks';
import { elevationSvg } from '../render2d/elevationSvg';
import { cornerMechInfo, cornerMechOf } from './corner';
import { applianceKindOf, plainName } from './applianceNames';
import { unitNumbers } from './numbering';
import { applianceVolumes, countsAsCabinet, storageOf } from './storage';
import { DEFAULT_SETTINGS } from './types';
import type { Project, StraightUnit } from './types';

/**
 * «قايمة فحص تتصدّر قبل أي تصدير — الورقة الناقصة متطلعش من التطبيق أصلًا.»
 *
 * Twenty rules, each answered PASS / WARN / FAIL. A rule whose data the model does not hold yet answers
 * «nodata» — a FAIL that says so — and never PASS: a green tick on a question nobody asked is worse than a red one,
 * because the workshop prints the sheet and cuts to it.
 *
 * The rule is the owner's, in his order (صنيعي 1-10، عميل 11-17، ملف 18-20). The number is kept so the screen and
 * his list speak the same language.
 */
export type RuleStatus = 'pass' | 'warn' | 'fail' | 'nodata' | 'need';

export interface RuleResult {
  /** 1-20, the owner's own numbering. */
  rule: number;
  titleAr: string;
  status: RuleStatus;
  /** What is wrong and where, in his language. Empty only when the rule passed. */
  messageAr: string;
  /** Walls the answer is about, 1-based for reading. */
  walls: number[];
  unitIds: string[];
  /** The rule could not be answered because the model does not hold the field yet: «مفيش بيانات», not a defect. */
  noData?: boolean;
  /**
   * For «need»: the units whose field is missing, by name, so the button opens that unit and not a list.
   * «need» is not a defect — a red line means «فيه حاجة غلط، صلّحها», and mixing the two teaches him to ignore red.
   */
  unitNames?: string[];
  /** The generated ref of each unit in `unitIds`, same order: what tells two same-named cabinets apart. */
  unitRefs?: string[];
}

const TITLES: Record<number, string> = {
  1: 'سلسلة مقاسات كل حيطة كاملة',
  2: 'مفيش بقية أقل من ٢٠٠ مم',
  3: 'منسوب مرجعي لكل حيطة ومتسق مع سمك الرخام',
  4: 'الركنة: مين بيغطي مين',
  // «اتجاه الفتح» was dropped from this title: Front carries `hinge`, not a swing, so the phrase promised a field the
  // check never read. A title that names an unchecked field is worse than no rule.
  5: 'عدد الضلف + ناحية المفصلة',
  6: 'فاصل ٢ سم على جنبين كل جهاز',
  7: 'كل نقطة ليها منسوب ومسافة',
  8: 'الشفاط: قطر الدكت ومساره ومنسوبه',
  9: 'رقم كل وحدة على المسقط والواجهة والجدول',
  10: 'الخامات ألومنيوم بس',
  11: 'مسافة الحركة بين الرصتين ≥ ١٠٠٠ مم',
  12: 'تعارض فتح',
  13: 'سعة التخزين باللتر',
  14: 'عدد الوحدات ونطاق التطبيق',
  15: 'صورة من منسوب العين لكل حيطة',
  16: 'ترويسة كل ورقة',
  17: 'مفتاح الرسمة وأسماء الوحدات',
  18: 'مقاس اللوح واتجاه الحبيبة',
  19: 'مفيش مقاس وحدة مستحيل',
  20: 'مقياس كل رسمة محسوب من الرسم ومكتوب عليها',
  21: 'حاجات الفحص مش بيغطيها',
  22: 'مفيش صفحة سودا ومفيش صفحة فاضية',
  23: 'كل رسمة بمقياس خاص ليها ليبل باسمها',
  24: 'مفيش ليبل بيخالف الرسم اللي هو عليه',
  25: 'خلوص جنب الشباك زي المطلوب في الإعدادات',
  26: 'مفيش وحدة واقفة على عمود',
};

/** A board the workshop buys: 2800 × 2070 is the biggest sheet a kitchen panel is cut from here. */
export const BOARD = { length: 2800, height: 2070 };
/** The clear space two facing runs leave between them, below which the kitchen does not work. */
export const WALKWAY_MM = 1000;
/** The narrowest cabinet anybody builds; below it the doors cannot carry a hinge pair. */
export const MIN_UNIT_MM = 150;

/**
 * «مش متاح» with the date it becomes available.
 *
 * A rule that says only «not available» tells a person the app is broken. The three groups say which: `sheet` answers
 * at export, `data` needs a field the model does not hold (exporting will not answer it), `note` is not a rule. The
 * suffix is added HERE, once, so no rule can go back to saying «not available» and stopping there (owner, 31 Dec:
 * «أي قاعدة بتقول مش متاح لازم تقول إمتى هتبقى متاحة»).
 */
const WHEN: Record<RuleGroup, string> = {
  now: '',
  sheet: ' · بيتأكد وقت التصدير، ومش قبل كده',
  data: ' · محتاج بيانات في الموديل — التصدير مش هيفيد',
  note: '',
};
const nodata = (rule: number, why: string): RuleResult => ({
  rule,
  titleAr: TITLES[rule]!,
  status: 'nodata',
  messageAr: `مفيش بيانات: ${why}${WHEN[ruleGroup(rule, 'nodata')]}`,
  walls: [],
  unitIds: [],
  noData: true,
});

/** The Arabic title of a rule, by number: the sheet prints it beside the number when an export is overridden. */
export function ruleTitle(n: number): string { return TITLES[n] ?? ''; }

/** What the exported sheet has to say about itself for the page guards to run. */
export interface SheetEvidence {
  pages: Array<{
    name: string;
    meanLuma: number;
    ink: number;
    pageScale: number;
    labels: Array<{ name: string; ratio: number; printed: number }>;
    /** Whether the page carries the line that says whose sheet it is. */
    hasHeader?: boolean;
    /** For a wall page: the model index of the wall it prints. */
    wall?: number;
    /** A page that is a picture, not a drawing: the header line is drawn by `fitPage`, which a photograph never goes
     *  through. It is exempt from rule 16 by name, and the rule says so instead of failing a clean sheet forever. */
    image?: boolean;
  }>;
}

/**
 * When a rule can answer. «مش متاح» tells a person the app is broken; these three tell them when it will know.
 * now  — it answers from the model, today.
 * sheet— it needs the exported sheet, so it answers at export.
 * data — it needs a field the model does not hold yet, so exporting will not answer it.
 * note — rule 21: not a rule, the line that says what this list cannot cover.
 */
export type RuleGroup = 'now' | 'sheet' | 'data' | 'note';

const SHEET_RULES = [14, 15, 16, 17, 22, 23, 24];

export function ruleGroup(rule: number, status: RuleResult['status']): RuleGroup {
  if (rule === 21) return 'note';
  if (status !== 'nodata') return 'now';
  return SHEET_RULES.includes(rule) ? 'sheet' : 'data';
}

/**
 * The rules that stop a sheet: a FAIL, not a warning and not a field nobody filled.
 *
 * The export asks «تصدّر على أي حال؟» when this is not empty, and exports straight through when it is - so this
 * function is the door, and a test can walk it without a browser: fix the failing rule and the list goes quiet.
 */
export function exportBlocks(p: Project): RuleResult[] {
  return preflight(p).filter((r) => r.status === 'fail');
}

/**
 * The blocking rules nobody has decided about.
 *
 * A rule that says «يمنع التصدير» and then lets the export through is a guard that says one thing and does another: the
 * sheet printed «يمنع التصدير 2» at the head of a 65-page set and carried «⚠ تجاوز» on every page of it, with nothing in
 * the project recording that anyone chose that. An override is a decision, so it has to be an argument — the button
 * passes the rules the owner confirmed — and a caller that passes none gets the export refused, with the rules named.
 */
export function unexplainedBlocks(p: Project, allowed: readonly number[] = []): RuleResult[] {
  const ok = new Set(allowed);
  for (const o of p.settings?.overrides ?? []) ok.add(o.rule);
  return exportBlocks(p).filter((r) => !ok.has(r.rule));
}

export function preflight(p: Project, sheet?: SheetEvidence): RuleResult[] {
  const out: RuleResult[] = [];
  const refs = unitRefs(p);
  const frames = wallFrames(p.room);
  const runs = runReports(p);
  const wallNo = (i: number): number => i + 1;

  // 1 — the dimension chain: the units on a wall plus their spacers have to be the wall, not more.
  {
    const over = runs.filter((r) => r.overrun > 0);
    out.push(over.length
      ? {
        rule: 1, titleAr: TITLES[1]!, status: 'fail',
        messageAr: over.map((r) => `الحيطة ${wallNo(r.wall)} (${r.layer === 'floor' ? 'سفلي' : 'علوي'}): الوحدات ${r.used} مم والمتاح ${r.available} مم، زيادة ${r.overrun} مم`).join(' · '),
        walls: over.map((r) => wallNo(r.wall)), unitIds: over.flatMap((r) => r.unitIds),
      }
      : {
        rule: 1, titleAr: TITLES[1]!, status: 'pass', messageAr: '',
        walls: runs.map((r) => wallNo(r.wall)), unitIds: [],
      });
  }

  // 2 — a remainder under the smallest cabinet is a gap at the end of the run.
  {
    const slivers = runs.filter((r) => r.free > 0.5 && r.free < MIN_REMAINDER_MM);
    out.push(slivers.length
      ? {
        rule: 2, titleAr: TITLES[2]!, status: 'warn',
        messageAr: slivers.map((r) => `الحيطة ${wallNo(r.wall)} (${r.layer === 'floor' ? 'سفلي' : 'علوي'}): باقي ${r.free} مم`).join(' · '),
        walls: slivers.map((r) => wallNo(r.wall)), unitIds: slivers.flatMap((r) => r.unitIds),
      }
      : { rule: 2, titleAr: TITLES[2]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
  }

  // 3 — the reference levels come from the worktop thickness, so without a worktop there is nothing to be consistent with.
  {
    const t = p.worktop?.thickness;
    out.push(!t
      ? nodata(3, 'سمك الرخام مش محدد في المشروع، فالمناسيب ملهاش مرجع')
      : {
        rule: 3, titleAr: TITLES[3]!, status: 'pass', messageAr: '', walls: [], unitIds: [],
      });
  }

  // 4 — a corner must say which leg the door is on: that is who covers whom.
  {
    const corners = p.units.filter((u) => u.shape === 'corner');
    if (!corners.length) out.push({ rule: 4, titleAr: TITLES[4]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
    else {
      // «مين بيغطي مين» is a question only where a door hangs on ONE leg: a folding or diagonal corner carries its
      // leaves on both faces, and a drawer corner carries none — asking those for a door side asks for a number that
      // does not exist, and the screen could not even show the control to answer it.
      const needsSide = (u: (typeof corners)[number]): boolean => {
        const d = cornerMechInfo(cornerMechOf(u)).door;
        return d === 'two' || d === 'blind';
      };
      const blind = corners.filter((u) => u.shape === 'corner' && needsSide(u) && !u.doorSide);
      out.push(blind.length
        ? {
          // Not a defect: the corner's door side is a field the model does not hold yet, so this is «محتاج بيانات»
          // — neutral, non-blocking, and with the unit's name on the button that opens it.
          rule: 4, titleAr: TITLES[4]!, status: 'need',
          messageAr: blind.map((u) => `${u.name} · ${refs.get(u.id) ?? '—'}: الضلفة على أي رجل؟`).join(' · '),
          walls: [], unitIds: blind.map((u) => u.id), unitNames: blind.map((u) => u.name),
          unitRefs: blind.map((u) => refs.get(u.id) ?? '—'),
        }
        : { rule: 4, titleAr: TITLES[4]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
    }
  }

  // 5 — every leaf has a hinge side, and two leaves side by side are hinged on the OUTER edges: a pair that opens from
  //     the middle is a pair the workshop hangs twice. The side comes from the front itself (frontsOf), so this is a
  //     real answer now, not a promise.
  {
    const bad: string[] = [];
    const ids: string[] = [];
    const badIds: string[] = [];
    // A side nobody chose is not a side. frontsOf fills the gap with left/right on the outer edges, so `f.hinge` is
    // never empty and this rule used to answer «تمام» for 58 doors whose side the model does not hold — the elevation
    // page printed «٥٨ ضلفة جهة فتحها غير محددة» in the same file. Counted exactly as that page counts it, so the two
    // numbers are one number.
    let assumed = 0;

    // One key per kind of cabinet, not per spelling. «قاعده» and «قاعدة» are the same cabinet and were counted as two
    // kinds — 2 + 1 where the kitchen has 3 — so any tally read off this line was wrong, and a workshop sorting by the
    // name would build two piles for one. `plainName` is the model's own normaliser (it folds ة/ه, أ/ا, ى/ي and the
    // diacritics), so the key here and the key the appliance lookup uses are the same key.
    const byKind = new Map<string, { label: string; n: number }>();
    // A unit whose front is not drawn is skipped below, and that skip is only honest while it has no leaves: a panel, a
    // niche and an open shelf have no door. If one of them ever carries a leaf, its doors are counted by nobody — the
    // sheet prints them and no rule answers for them — so it is named here instead of passing in silence.
    const hidden = p.units.filter((u) => !frontsAreDrawn(u) && frontsOf(u).some((f) => f.kind === 'leaf'));
    for (const u of p.units) {
      if (u.flap) continue;
      // An appliance is a space, not a cabinet: `doorRows` leaves it out of the door table because a cooker is not
      // waiting for two doors, and this rule counts leaves for the same workshop. Counting them here said «26 leaves
      // need a decision» over a table of 20 — and a fridge's hinge is the fridge's own, not the workshop's. One
      // exclusion, both places: what the schedule does not print, the rule does not count.
      const kind = applianceKindOf(u);
      if (kind && kind !== 'sink') continue;
      const n = frontsOf(u).filter((f) => f.kind === 'leaf' && f.hingeAssumed).length;
      if (n) {
        assumed += n;
        const key = plainName(u.name);
        const seen = byKind.get(key);
        // The first spelling met is the label: the sheet prints the owner's own word, not a normalised one.
        if (seen) seen.n += n; else byKind.set(key, { label: u.name.trim(), n });
      }
    }
    for (const u of p.units) {
      if (!frontsAreDrawn(u)) continue;
      const leaves = frontsOf(u).filter((f) => f.kind === 'leaf');
      if (!leaves.length) continue;
      const noHinge = leaves.filter((f) => !f.hinge);
      if (noHinge.length) { bad.push(`${u.name}: ${noHinge.length} ضلفة من غير ناحية مفصلة`); ids.push(u.id); continue; }
      // Two leaves on one width: hinged left and right, never both the same way.
      const byRow = new Map<string, Array<{ hinge?: string }>>();
      for (const f of leaves) {
        const key = `${Math.round(f.y)}:${Math.round(f.height)}`;
        byRow.set(key, [...(byRow.get(key) ?? []), f]);
      }
      for (const [, row] of byRow) {
        if (row.length < 2) continue;
        if (row.every((f) => f.hinge === row[0]!.hinge) && row[0]!.hinge !== 'top') {
          bad.push(`${u.name}: ${row.length} ضلف جانب بعض كلهم مفصلة ${row[0]!.hinge === 'left' ? 'شمال' : 'يمين'}`);
          ids.push(u.id);
          break;
        }
      }
    }
    // The tally as the sheet prints it: the biggest kinds first, five of them, and the rest in one figure that says
    // what it is. «…و9 وحدة» was a list cut in the middle with a number hanging off the end.
    const kinds = [...byKind.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'ar'));
    const tally = `${kinds.slice(0, 5).map((k) => `${k.label} ${k.n}`).join(' · ')}${kinds.length > 5 ? ` · +${kinds.length - 5} أنواع أخرى` : ''}`;
    out.push(bad.length
      ? { rule: 5, titleAr: TITLES[5]!, status: 'fail', messageAr: bad.join(' · '), walls: [], unitIds: ids }
      : assumed > 0
        ? {
          rule: 5, titleAr: TITLES[5]!, status: 'nodata', noData: true,
          messageAr: `مفيش بيانات: ${assumed} ضلفة مفصّلتها افتراضية (شمال/يمين بالتبادل) — محتاجة اختيار: ${tally} · محتاج بيانات في الموديل`,
          walls: [], unitIds: [], unitNames: [...byKind.values()].map((k) => k.label),
        }
        : hidden.length
          ? {
            rule: 5, titleAr: TITLES[5]!, status: 'nodata',
            messageAr: `مفيش بيانات: ${hidden.length} وحدة ليها ضلف وواجهتها مش مرسومة — مفيش حاجة بتعد ضلفها · ${hidden.map((u) => u.name).join(' · ')} · محتاج بيانات في الموديل`,
            walls: [], unitIds: hidden.map((u) => u.id), noData: true,
          }
          : { rule: 5, titleAr: TITLES[5]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
  }
  // 6 — a 20 mm spacer beside every appliance. An appliance dropped between two cabinets with no filler has no room for
  // its door to open, its own side panel or the run's line: the workshop adds one on site and the drawing is short of a
  // part. A side that ends at the wall, at a corner or at the end of the run needs none.
  {
    const panels = p.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.panel === true);
    const bad: string[] = [];
    const ids: string[] = [];
    const badIds: string[] = [];
    const frames = wallFrames(p.room);
    for (const u of p.units) {
      if (u.shape !== 'straight') continue;
      const kind = applianceKindOf(u);
      if (!kind || kind === 'sink' || kind === 'duct') continue;
      const wallLen = frames[u.wall]?.length ?? 0;
      const sides: Array<{ at: number; name: string }> = [
        { at: u.along, name: 'الشمال' },
        { at: u.along + u.width, name: 'اليمين' },
      ];
      for (const side of sides) {
        // Nothing to fill against: the wall's own end, or a corner unit reaching round.
        if (side.at <= 1 || side.at >= wallLen - 1) continue;
        const neighbour = p.units.find((o) => o.id !== u.id && o.shape === 'straight' && o.wall === u.wall
          && Math.abs(o.along - side.at) < 1);
        // The brackets are load-bearing: without them the second test (`sp.from` at this point) belonged to no wall at
        // all, so a corner on ANOTHER wall whose leg started at the same figure counted as standing beside this unit —
        // and the rule asked for a 20 mm filler beside a cabinet that is not there. `&&` and `||` on one level leaves
        // the second condition free; that is the same fault this file has been fixing all night in its data.
        const corner = p.units.some((o) => o.shape === 'corner' && unitSpans(p.room, o).some((sp) =>
          sp.wall === u.wall && (Math.abs(sp.to - side.at) < 1 || Math.abs(sp.from - side.at) < 1)));
        if (!neighbour && !corner) continue;
        const filler = panels.some((q) => q.wall === u.wall && Math.abs(q.along + q.width - side.at) < 1)
          || panels.some((q) => q.wall === u.wall && Math.abs(q.along - side.at) < 1);
        // The message says what to DO, not what failed: «التحقق فشل» leaves the designer to work out that the fix is a
        // 20 mm filler on that side of that unit, which is the one thing the rule is asking for.
        if (!filler) { bad.push(`${refs.get(u.id) ?? '—'} ${u.name}: ضيف فاصل ٢٠ مم على جنب ${side.name}`); ids.push(u.id); badIds.push(u.id); }
      }
    }
    out.push(bad.length
      ? { rule: 6, titleAr: TITLES[6]!, status: 'fail', messageAr: bad.join(' · '), walls: [], unitIds: ids, unitRefs: badIds.map((id) => refs.get(id) ?? '—') }
      : { rule: 6, titleAr: TITLES[6]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
  }
  // 25 — the clearance beside a window is the one he asked for.
  //
  // The setting «خلوص جنب الشباك (مم)» is what the designer wants beside an opening, and the drawing measures what is
  // actually there. It printed the measurement and, when the words did not fit, the measurement alone: «خلوص 50» on a
  // kitchen asked for 250, which reads as a finished detail. The drawing now carries the requirement to the page's
  // schedule, and this rule is the one the report names, so the set says it in the check list too.
  {
    // The rule's own title says «المطلوب في الإعدادات», so a project with nothing recorded has no requirement to
    // measure against: the default was standing in for a decision nobody made, and the rule called that a pass.
    const want = p.settings?.windowClearance;
    const windows = (p.openings ?? []).filter((o) => o.kind === 'window');
    if (!windows.length) out.push(nodata(25, 'مفيش شباك على المشروع'));
    else if (want === undefined) out.push(nodata(25, 'مفيش خلوص مسجّل في الإعدادات — مفيش مطلوب يتقاس عليه'));
    else if (!(want > 0)) out.push(nodata(25, 'مفيش خلوص مطلوب جنب الشباك مسجّل في الإعدادات'));
    else {
      const bad: string[] = [];
      const ids: string[] = [];
      for (const o of windows) {
        // The units that share the window's own height band on the same wall: a base run under the sill does not
        // decide the clearance beside the glass, and counting it would report a gap that is not there.
        const beside = p.units.filter((u): u is StraightUnit => u.shape === 'straight' && u.wall === o.wall && !u.panel
          && u.elevation < o.head && u.elevation + u.height > o.sill);
        const gaps: number[] = [];
        for (const u of beside) {
          const right = u.along - (o.along + o.width);
          const left = o.along - (u.along + u.width);
          if (right >= 0 && right < want) gaps.push(right);
          if (left >= 0 && left < want) gaps.push(left);
        }
        if (gaps.length) {
          const gap = Math.min(...gaps);
          bad.push(`شباك ${fmtMm(o.along)} مم من أول الحيطة: خلوص ${fmtMm(gap)} مم والمطلوب ${fmtMm(want)}`);
          ids.push(o.id);
        }
      }
      out.push(bad.length
        ? { rule: 25, titleAr: TITLES[25]!, status: 'fail', messageAr: bad.join(' · '), walls: [], unitIds: ids }
        : { rule: 25, titleAr: TITLES[25]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
    }
  }

  // 26 — a cabinet standing on a column. The app knew it (checkProject reports it) and the sheet did not: the export
  // went out looking clean, with the rule list saying 25 checks and the column in none of them. A workshop that reads
  // this sheet cuts a unit that cannot be fitted, so this rule blocks the export like every other «يمنع».
  {
    const clashes = checkProject(p).filter((i) => i.code === 'COLUMN_CLASH');
    const byUnit = new Map<string, number>();
    for (const c of clashes) {
      const id = c.unitIds[0] ?? '';
      const ov = Number((c.data as { overlap?: number }).overlap ?? 0);
      byUnit.set(id, Math.max(byUnit.get(id) ?? 0, ov));
    }
    const names = new Map(p.units.map((u) => [u.id, u.name] as const));
    out.push(clashes.length
      ? {
        rule: 26, titleAr: TITLES[26]!, status: 'fail',
        messageAr: [...byUnit.entries()].map(([id, ov]) => `${names.get(id) ?? id}: على عمود بتداخل ${fmtMm(ov)} مم`).join(' · '),
        walls: [], unitIds: [...byUnit.keys()],
      }
      : { rule: 26, titleAr: TITLES[26]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
  }

  // 7 — service points.
  {
    const pts = p.points ?? [];
    if (!pts.length) out.push(nodata(7, 'مفيش نقاط (كهربا/مية/غاز) مسجلة على المشروع'));
    else {
      const bad = pts.filter((s) => !(s.height > 0) || !(s.along >= 0));
      out.push(bad.length
        ? {
          rule: 7, titleAr: TITLES[7]!, status: 'fail',
          messageAr: bad.map((s) => `نقطة ${s.kind === 'water' ? 'مية' : s.kind === 'gas' ? 'غاز' : 'كهربا'} على الحيطة ${wallNo(s.wall)} من غير منسوب`).join(' · '),
          walls: bad.map((s) => wallNo(s.wall)), unitIds: [],
        }
        : { rule: 7, titleAr: TITLES[7]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
    }
  }
  // 8 — the hood's duct is drawn from the catalogue, but its diameter and route are not stored.
  out.push(nodata(8, 'قطر الدكت ومساره مش مسجلين، الشفاط بيرسم المدخنة بس'));
  // 9 — one number per cabinet, the same on the plan, the elevation and the table. The numbering is computed once
  // (`unitNumbers`) and every drawing reads it; the rule asks that every unit that gets built has one and that no two
  // share a number.
  {
    const numbers = unitNumbers(p);
    const missing = p.units.filter((u) => !u.panel && !numbers.has(u.id));
    const seen = new Map<number, string>();
    const dupes: string[] = [];
    for (const [id, n] of numbers) {
      const other = seen.get(n);
      if (other) dupes.push(`${n}: ${other} و${p.units.find((u) => u.id === id)?.name ?? id}`);
      else seen.set(n, p.units.find((u) => u.id === id)?.name ?? id);
    }
    out.push(missing.length || dupes.length
      ? {
        rule: 9, titleAr: TITLES[9]!, status: 'fail',
        messageAr: [...missing.map((u) => `${u.name}: من غير رقم`), ...dupes.map((d) => `رقم مكرر ${d}`)].join(' · '),
        walls: [], unitIds: missing.map((u) => u.id),
      }
      : {
        rule: 9, titleAr: TITLES[9]!, status: 'pass',
        messageAr: `${numbers.size} وحدة، رقم لكل واحدة، ونفس الرقم على المسقط والواجهة والجدول`,
        walls: [], unitIds: [],
      });
  }
  // 10 — aluminium only.
  {
    const f = finishesOf(p);
    const ids = [f.door.finishId].filter((x): x is string => !!x);
    const wood = ids.filter((id) => doorFinishById(id)?.family === 'wood');
    out.push(wood.length
      ? {
        rule: 10, titleAr: TITLES[10]!, status: 'fail',
        messageAr: `خامة خشب مختارة (${wood.join(' · ')}) — المطابخ ألومنيوم بس`,
        walls: [], unitIds: [],
      }
      : { rule: 10, titleAr: TITLES[10]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
  }
  // 11 — the walkway between two facing runs. On a four-wall room the clear distance is the wall-to-wall distance less
  // the deepest cabinet standing on each of the two runs; under 1000 mm two people cannot pass and a drawer cannot open
  // against the run behind it. Anything that is not four straight walls says so instead of guessing.
  {
    const fr = wallFrames(p.room);
    if (fr.length !== 4) out.push(nodata(11, 'مسافة الحركة بتتحسب على أوضة أربع حيطان بس'));
    else {
      const deep = (wall: number): number => Math.max(0, ...p.units
        .filter((u) => u.shape === 'straight' && layerOf(u) === 'floor' && u.wall === wall)
        .map((u) => (u as { depth: number }).depth));
      const tight: string[] = [];
      const walls: number[] = [];
      const empty: string[] = [];
      let measured = 0;
      for (const a of fr) {
        const b = fr[(a.index + 2) % fr.length]!;
        if (a.index > b.index) continue;
        const da = deep(a.index);
        const db = deep(b.index);
        // Two facing walls with no floor units have no depth to measure, and «nothing to measure» was printed as a
        // pass. It is unmeasured: the pair is named, and the rule says so.
        if (!da && !db) { empty.push(`بين الحيطة ${a.index + 1} والحيطة ${b.index + 1}`); continue; }
        measured += 1;
        // The clear span between the two wall faces, then the two runs come off it.
        const span = Math.abs((b.a.x - a.a.x) * a.n.x + (b.a.y - a.a.y) * a.n.y);
        const clear = Math.round(span - da - db);
        if (clear < WALKWAY_MM) {
          tight.push(`بين الحيطة ${a.index + 1} والحيطة ${b.index + 1}: ${clear} مم`);
          walls.push(a.index + 1, b.index + 1);
        }
      }
      out.push(tight.length
        ? { rule: 11, titleAr: TITLES[11]!, status: 'warn', messageAr: tight.join(' · '), walls, unitIds: [] }
        : measured === 0 && empty.length
          ? { rule: 11, titleAr: TITLES[11]!, status: 'nodata', noData: true, messageAr: `مفيش بيانات: مفيش وحدات أرضية على ${empty.join(' · ')} · محتاج بيانات في الموديل`, walls: [], unitIds: [] }
          : { rule: 11, titleAr: TITLES[11]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
    }
  }
  // 12 — swing conflicts: the checks already report a door swing hitting a unit.
  out.push(nodata(12, 'تعارض الفتح بين الوحدات نفسها مش متحسب (باب الشقة بس)'));
  // 13 — litres. The number is the inside of the cabinet, so it needs a depth to exist at all: a unit whose carcass is
  // no deeper than its door has no storage and cannot be built.
  {
    const rows = storageOf(p);
    const apps = applianceVolumes(p);
    // Only a CABINET can be a cabinet with no inside. An appliance has no carcass to hold anything, and a hood has none
    // at all: they are reported as the appliances' own figure, not as a fault in the storage.
    const empty = p.units.filter(countsAsCabinet).filter((u) => !rows.some((r) => r.unitId === u.id));
    const total = rows.reduce((s, r) => s + r.litres, 0);
    const appTotal = apps.reduce((s, r) => s + r.litres, 0);
    out.push(empty.length
      ? {
        rule: 13, titleAr: TITLES[13]!, status: 'fail',
        messageAr: empty.map((u) => `${u.name}: مفيش عمق داخلي، مفيش تخزين`).join(' · '),
        walls: [], unitIds: empty.map((u) => u.id),
      }
      : {
        rule: 13, titleAr: TITLES[13]!, status: 'pass',
        // Two figures, never one: a client buys the cabinets, and what stands in the room is named beside them.
        messageAr: `سعة دواليب: ${total} لتر (${rows.length} وحدة) · أجهزة: ${appTotal} لتر (${apps.map((a) => `${a.name} ${a.litres}`).join(' · ') || 'مفيش'})`,
        walls: [], unitIds: [],
      });
  }
  // 14 — the unit count is known; the app's scope sentence is not a number.
  out.push(nodata(14, 'نطاق التطبيق مكتوب على الشيت، مش قاعدة'));
  // 15 — every wall has its own view from eye level. The sheet prints one elevation page per wall, so the evidence is
  // the page list: a wall with no page is a wall the client never sees and the fitter never sets out.
  if (!sheet) out.push(nodata(15, 'بيتأكد إن كل حيطة ليها صفحة واجهة'));
  else {
    const walls = wallFrames(p.room).length;
    // The page carries the wall's own index, so the rule does not read a label that a wording change would break.
    const have = new Set(sheet.pages.map((pg) => pg.wall).filter((w): w is number => typeof w === 'number'));
    // The sheet numbers its wall pages from the model's own index, which starts at 0 — «واجهة حيطة 0» on the paper. The
    // rule reads the sheet's numbering, not a tidier one of its own: a rule that expects «حيطة 1..4» failed a sheet
    // that was complete, which is the false red this list must never print.
    const bare: number[] = [];
    for (let w = 0; w < walls; w += 1) if (!have.has(w)) bare.push(w);
    out.push(bare.length
      ? { rule: 15, titleAr: TITLES[15]!, status: 'fail', messageAr: `${bare.length} حيطة من غير صفحة واجهة: ${bare.map((w) => `حيطة ${w + 1}`).join(' · ')}`, walls: bare, unitIds: [] }
      : { rule: 15, titleAr: TITLES[15]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
  }
  // 16 — every page says whose sheet it is. Thirty-odd wall pages had the title block stripped off them, so a set
  // could leave the studio with nothing on page 27 saying which kitchen it belonged to.
  if (!sheet) out.push(nodata(16, 'بيتأكد إن كل صفحة مكتوب عليها صاحبها'));
  else {
    // A photograph is exempt BY NAME, and the exemption is printed: a rule that is red on a clean sheet teaches him
    // to ignore red, and then the real red goes past him.
    const bare = sheet.pages.filter((pg) => !pg.hasHeader && !pg.image).map((pg) => pg.name);
    const pictures = sheet.pages.filter((pg) => pg.image).map((pg) => pg.name);
    const exempt = pictures.length ? ` · صفحة صورة معفية (${pictures.join(' · ')}): الترويسة بتترسم على الرسومات` : '';
    out.push(bare.length
      ? { rule: 16, titleAr: TITLES[16]!, status: 'fail', messageAr: `${bare.length} صفحة من غير ترويسة: ${bare.slice(0, 6).join(' · ')}${exempt}`, walls: [], unitIds: [] }
      : { rule: 16, titleAr: TITLES[16]!, status: 'pass', messageAr: exempt.replace(/^ · /, ''), walls: [], unitIds: [] });
  }
  // 17 — the key. The sheet prints «دليل الرموز» as a page of its own, so the rule reads that page: a set whose key is
  // missing is a set where every symbol on the plan is a guess, and a key page that printed blank is the same thing
  // with a page number on it.
  if (!sheet) {
    out.push(nodata(17, 'بيتأكد إن صفحة «دليل الرموز» طلعت ومعاها حبر'));
  } else {
    const keyPage = sheet.pages.find((pg) => pg.name.includes('دليل الرموز'));
    const verdict = keyPage ? pageVerdict(keyPage.meanLuma, keyPage.ink) : null;
    out.push(!keyPage
      ? { rule: 17, titleAr: TITLES[17]!, status: 'fail', messageAr: 'مفيش صفحة «دليل الرموز» في الملف: كل رمز على المسقط يبقى تخمين', walls: [], unitIds: [] }
      : verdict !== 'ok'
        ? { rule: 17, titleAr: TITLES[17]!, status: 'fail', messageAr: `صفحة «دليل الرموز» طلعت ${verdict === 'black' ? 'سودا' : 'فاضية'} — المفتاح مش مقروء`, walls: [], unitIds: [] }
        : { rule: 17, titleAr: TITLES[17]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
  }
  // 18 — board size and grain direction.
  out.push(nodata(18, 'مقاس اللوح واتجاه الحبيبة مش مسجلين على الوحدة'));
  // 19 — a size nobody can build.
  {
    const bad: string[] = [];
    const ids: string[] = [];
    for (const u of p.units) {
      const w = u.shape === 'corner' ? Math.max(u.legA, u.legB) : u.width;
      const d = u.shape === 'corner' ? Math.max(u.depthA, u.depthB) : u.depth;
      if (u.panel) continue;
      if (!(w >= MIN_UNIT_MM)) { bad.push(`${u.name}: عرض ${Math.round(w)} مم`); ids.push(u.id); continue; }
      // The height is not a panel: a 2100 tall carcass is two side panels spliced at the workshop, which is normal.
      // What nobody can cut is a width or a depth past the sheet.
      if (w > BOARD.length || d > BOARD.length) {
        bad.push(`${u.name}: ${Math.round(w)}×${Math.round(d)} أكبر من اللوح ${BOARD.length}×${BOARD.height}`);
        ids.push(u.id);
      }
    }
    out.push(bad.length
      ? { rule: 19, titleAr: TITLES[19]!, status: 'fail', messageAr: bad.join(' · '), walls: [], unitIds: ids }
      : { rule: 19, titleAr: TITLES[19]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
  }
  // 20 — every drawing on the sheet states a scale, and a view drawn at a scale of its own says so.
  //
  // The scale itself is computed when the page is fitted, so what the model can check is the part that lives in the
  // drawings: a view that carries its own scale must carry its own name, or its label comes out nameless on the sheet
  // and a workshop reads the page's number instead of its own.
  {
    const nameless: string[] = [];
    const scan = (svg: string, where: string): void => {
      for (const tag of svg.match(/<g[^>]*data-view-scale="[\d.]+"[^>]*>/g) ?? []) {
        if (!/data-view-name="[^"]+"/.test(tag)) nameless.push(where);
      }
    };
    scan(planSvg(p, { fontScale: 1 }), 'المسقط');
    for (const f of wallFrames(p.room)) scan(elevationSvg(p, f.index, { fontScale: 1 }), `واجهة ${f.index}`);
    out.push(nameless.length
      ? { rule: 20, titleAr: TITLES[20]!, status: 'fail', messageAr: `رسمة بمقياس خاص من غير اسم: ${nameless.join(' · ')}`, walls: [], unitIds: [] }
      : { rule: 20, titleAr: TITLES[20]!, status: 'pass', messageAr: '', walls: [], unitIds: [] });
  }
  // 21 — what this list does not cover. «✓ تمام» that does not say what it checked is a promise nobody can keep.
  out.push(nodata(21, 'صفحة صورة العرض ثلاثي الأبعاد (صورة ولا سودا) وسويتش الجودة العالية — دول بيتأكدوا على الجهاز مش من هنا'));

  // 22-24 — the page guards. They need the exported sheet, and the sheet exists at export time, not while he types.
  // Without it the answer is «مش متاح», which is true; «تمام» would not be.
  {
    const judge = (rule: number, bad: string[] | null): void => {
      if (!sheet || bad === null) { out.push(nodata(rule, 'الحراس دول بيقيسوا الورقة اللي بتطلع')); return; }
      out.push(bad.length === 0
        ? { rule, titleAr: TITLES[rule]!, status: 'pass', messageAr: '', walls: [], unitIds: [] }
        : { rule, titleAr: TITLES[rule]!, status: 'fail', messageAr: bad.join(' · '), walls: [], unitIds: [] });
    };
    // 22 — no page is blank and no page is black.
    judge(22, sheet ? sheet.pages
      .map((pg) => ({ pg, v: pageVerdict(pg.meanLuma, pg.ink) }))
      .filter((x) => x.v !== 'ok')
      .map((x) => `${x.pg.name}: ${x.v === 'black' ? 'صفحة سودا' : 'صفحة فاضية'}`) : null);
    // 23 — a view drawn at its own scale carries its own label.
    judge(23, sheet ? sheet.pages.flatMap((pg) => viewsMissingLabel('', pg.labels, pg.pageScale).map((n) => `${pg.name}: رسمة 1:${n} من غير ليبل`)) : null);
    // 24 — and no label disagrees with the drawing it sits on.
    judge(24, sheet ? sheet.pages.flatMap((pg) => labelMismatch(pg.labels).map((m) => `${pg.name}: ${m}`)) : null);
  }

  // A rule the model cannot answer keeps its own status: «مش متاح». It is not a defect and it does not block the
  // export — a gate that is red on every kitchen is a gate he learns to click through, and then the real red means
  // nothing. It is still printed, in one collapsed line, so nobody thinks it was checked.
  return out.sort((a, b) => a.rule - b.rule);
}

/** The three buckets: what stops the export, what warns, and what the model cannot answer yet. */
export const blocking = (rs: RuleResult[]): RuleResult[] => rs.filter((r) => r.status === 'fail');
export const warning = (rs: RuleResult[]): RuleResult[] => rs.filter((r) => r.status === 'warn');
export const unavailable = (rs: RuleResult[]): RuleResult[] => rs.filter((r) => r.status === 'nodata');

/** Rules that need a field on the model: neutral, never blocking, and counted in the header so nobody is surprised. */
export const needsData = (rs: RuleResult[]): RuleResult[] => rs.filter((r) => r.status === 'need');

/** The worst status wins, for the screen's one-line summary. «مش متاح» is neutral and never wins. */
export function worstStatus(rs: RuleResult[]): RuleStatus {
  if (rs.some((r) => r.status === 'fail')) return 'fail';
  // «need» is neutral: it does not stop the sheet and it does not make the kitchen look wrong.
  if (rs.some((r) => r.status === 'warn')) return 'warn';
  return 'pass';
}

/** Walls that carry a floor unit, 1-based for reading: the walls a rule has to speak about. */
export function wallsWithUnits(p: Project): number[] {
  const s = new Set<number>();
  for (const u of p.units) if (layerOf(u) === 'floor') for (const sp of unitSpans(p.room, u)) s.add(sp.wall);
  return [...s].sort((a, b) => a - b).map((i) => i + 1);
}
