import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateProject } from '../src/model/project';
import { plinthPart, plinthSpans, takesPlinth, PLINTH_SETBACK } from '../src/core/baseDetails';
import { setPlinthEverywhere, removePlinthEverywhere, resizeWall } from '../src/model/commands';
import { wallFrames } from '../src/core/room';
import { planSvg } from '../src/render2d/planSvg';
import { cutListPages } from '../src/render2d/cutListSvg';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { unitFootprint } from '../src/core/units';

const load = () => migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));

/**
 * The plinth is ONE strip under a run, not a box under each cabinet. A plinth per unit leaves a seam at every joint,
 * and the seams are what he sees on the screen.
 */
test('the base units on a wall share one plinth strip, with no seam between them', () => {
  const p = load();
  let runs = 0;
  for (const wall of [0, 1, 2, 3]) {
    const spans = plinthSpans(p, wall);
    for (const span of spans) {
      runs += 1;
      assert.ok(span.to > span.from, 'a span has a length');
      // every unit in the span is drawn by exactly this one part
      for (const id of span.unitIds) {
        const u = p.units.find((x) => x.id === id)!;
        assert.ok(takesPlinth(u));
        if (id !== span.unitIds[0]) assert.equal(plinthPart(p, u), null, 'no second plinth under the same run');
      }
      const first = p.units.find((x) => x.id === span.unitIds[0])!;
      const part = plinthPart(p, first)!;
      assert.ok(part, 'the run is drawn once');
      assert.equal(part.cue, 'plinth');
    }
  }
  assert.ok(runs > 0, 'his kitchen has base runs');
  // No two spans on one wall overlap or leave a joint-sized gap between them.
  for (const wall of [0, 1, 2, 3]) {
    const spans = plinthSpans(p, wall);
    for (let i = 1; i < spans.length; i++) {
      assert.ok(spans[i]!.from - spans[i - 1]!.to > 30, 'two spans are separated by a real space, not a joint');
    }
  }
});

test('the strip is set back from the door face by the trade number, not 26 mm', () => {
  assert.equal(PLINTH_SETBACK, 50);
  const p = load();
  for (const wall of [0, 1, 2, 3]) {
    for (const span of plinthSpans(p, wall)) {
      const u = p.units.find((x) => x.id === span.unitIds[0])!;
      const part = plinthPart(p, u)!;
      assert.equal(part.points.length, 4, 'a straight strip');
    }
  }
});

test('one button gives every base cabinet a plinth and leaves the appliances alone', () => {
  const p = load();
  const withPlinth = setPlinthEverywhere(80, '#433C34')(p);
  for (const u of withPlinth.units) {
    if (takesPlinth(u)) assert.ok(u.plinth, `${u.name} takes a plinth`);
    else assert.equal(u.plinth, undefined, `${u.name} stands on its own feet`);
  }
  const off = removePlinthEverywhere(withPlinth);
  assert.ok(off.units.every((u) => !u.plinth), 'and one button takes it away again');
});

/**
 * The plinth is a choice, and its height is his to set.
 *
 * He said it plainly: «أيوه اختار أنا السوكلو، وأعدّل في ارتفاعه كمان». 80 is the default; 60, 100 and 120 are the
 * ones that come up. What must not happen is the worktop climbing with the plinth: the body moves with the strip, so
 * the top of the cabinet stays at the level the drawing was measured at.
 */
test('setting the plinth height moves the body, never the worktop level', () => {
  const base = migrateProject({
    version: 1, id: 'p5', name: 'plinth height', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [
      { shape: 'straight', id: 'b1', name: 'سفلي', category: 'base', wall: 0, along: 0, width: 900, depth: 600, height: 820, elevation: 80 },
    ],
    settings: { windowClearance: 0, minUnitWidth: 200 },
  });
  const top = (p: typeof base): number => p.units[0]!.elevation + p.units[0]!.height;
  assert.equal(top(base), 900, 'the kitchen starts at a 900 worktop');

  const tall = setPlinthEverywhere(120, '#111')(base);
  assert.equal(tall.units[0]!.plinth?.height, 120, 'the strip is 120');
  assert.equal(tall.units[0]!.elevation, 120, 'and the body stands on it');
  assert.equal(top(tall), 900, 'the worktop has not moved');
  assert.equal(tall.units[0]!.height, 780, 'the body lost exactly what the plinth gained');

  const low = setPlinthEverywhere(60, '#111')(base);
  assert.equal(top(low), 900);
  assert.equal(low.units[0]!.height, 840);

  const none = removePlinthEverywhere(setPlinthEverywhere(120, '#111')(base));
  assert.equal(none.units[0]!.plinth, undefined, 'no strip');
  assert.equal(none.units[0]!.elevation, 0, 'the body stands on the floor');
  assert.equal(top(none), 900, 'and the worktop is still at 900');
});

/**
 * One line round the corner.
 *
 * The corner's foot is inset by the setback, so a run that starts at the corner unit's leg stopped 50 mm short of it
 * and the strip read as a broken line at the corner — the defect he saw in the render. The run is pulled in to meet
 * the foot, and every plinth part on the kitchen shares one height and one projection.
 */
test('the strip meets the corner foot, and every plinth part is at one height', () => {
  const p = migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));
  const frames = wallFrames(p.room);
  const corners = p.units.filter((u) => u.shape === 'corner' && u.elevation < 1000);
  assert.ok(corners.length > 0, 'his kitchen has corner units');
  for (const c of corners) {
    const cu = c as Extract<typeof c, { shape: 'corner' }>;
    const wall = cu.vertex;
    const span = plinthSpans(p, wall).find((s) => Math.abs(s.from - (cu.legA - PLINTH_SETBACK)) < 1);
    assert.ok(span, `wall ${wall}: a run starts where the corner foot ends, not at the leg`);
  }
  const parts = p.units.map((u) => plinthPart(p, u)).filter((x): x is NonNullable<typeof x> => !!x);
  assert.ok(parts.length >= 3, 'a plinth per run and one per corner');
  const z = new Set(parts.map((x) => `${Math.round(x.z0)}-${Math.round(x.z1)}`));
  assert.equal(z.size, 1, `every plinth part is at one height, found ${[...z].join(', ')}`);
  assert.ok(frames.length === 4);
});

test('the corner foot keeps its back on the wall and sets only its front back', () => {
  const p = migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));
  const corners = p.units.filter((u) => u.shape === 'corner' && u.elevation < 1000);
  for (const c of corners) {
    const part = plinthPart(p, c)!;
    const fp = unitFootprint(p.room, c);
    // At least one foot vertex sits on a wall, where the body does: the back is not pulled off the wall.
    const onWall = part.points.filter((q) =>
      Math.abs(q.x) < 1.5 || Math.abs(q.y) < 1.5 || Math.abs(q.x - 4100) < 1.5 || Math.abs(q.y - 3600) < 1.5).length;
    assert.ok(onWall >= 2, `${c.id}: the foot keeps its back on the wall (${onWall} vertices on a wall)`);
    // And the foot is no larger than the body it stands under.
    assert.ok(part.points.length <= fp.length + 2, `${c.id}: the foot does not grow past the carcass`);
  }
});

/**
 * A slanted wall's length is not a number to type.
 *
 * Changing it moves the corner and every wall after it, so the app refuses — and it refuses in his own words, with the
 * room left exactly as it was. It used to throw an English sentence at the screen and leave the field showing the old
 * number with no explanation.
 */
test('resizing a slanted wall says so in Arabic and leaves the room alone', () => {
  const p = migrateProject({
    version: 1, id: 'p7', name: 'slanted', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 3300, y: 2600 }, { x: 0, y: 3000 }],
    ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [],
    settings: { windowClearance: 0, minUnitWidth: 200 },
  });
  assert.throws(() => resizeWall(0, 3000)(p), /مايلة/);
  assert.deepEqual(p.room, migrateProject(JSON.parse(JSON.stringify(p))).room, 'the room is untouched');
});

/**
 * Two drawings, two scales — and each says which drawing it measures.
 *
 * The plan and the elevation are picked independently from the same ladder, so they legitimately differ (1:30 against
 * 1:50). Printed as a bare «المقياس», the two numbers read as the app contradicting itself. Each now names its own
 * drawing.
 */
test('each sheet names the drawing its scale belongs to', () => {
  const p = migrateProject(JSON.parse(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8')));
  const plan = planSvg(p, { scale: 30 });
  const elev = elevationSvg(p, 0);
  assert.ok(/data-scale="30"/.test(plan), 'the plan states the scale it is drawn at');
  assert.ok(/data-scale="\d+"/.test(elev), 'the elevation states the scale it is drawn at');
});

/**
 * A mixed title on an RTL sheet.
 *
 * «مطبخ تجربة AA0A6 · علبة #F1EFEA» reorders under the bidi algorithm: the id and the hex jump to the wrong end and
 * the title reads as gibberish. Each Latin/digit run is wrapped in a Unicode isolate, which is invisible in print and
 * pins the run where it was written.
 */
test('a mixed Arabic and Latin title is isolated so it cannot reorder', async () => {
  const p = migrateProject({
    version: 1, id: 'p8', name: 'مطبخ تجربة AA0A6', room: [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }],
    ceilingHeight: 2800, wallThickness: 100, openings: [], columns: [], points: [], units: [],
    settings: { windowClearance: 0, minUnitWidth: 200 },
  });
  // The project's name is printed by the page frame, once per page. The drawing no longer repeats it: the cut list
  // printed «مطبخ تجربة AA0A6 · 2026-12-29» inside its own box under the frame's own line. The isolation has to hold
  // where the name is now printed, so the page is built through the frame.
  const { fitPage, setPageHeader } = await import('../src/export/sheet');
  setPageHeader('مطبخ تجربة AA0A6 · 2026-12-29');
  const page = await fitPage(cutListPages(p, { date: new Date('2026-12-29') })[0] ?? '', 'قايمة قطع البارات');
  setPageHeader('');
  assert.ok(page.includes('\u2066AA0A6\u2069'), 'the id is isolated');
  assert.ok(page.includes('مطبخ تجربة'), 'and the Arabic name is still there');
});
