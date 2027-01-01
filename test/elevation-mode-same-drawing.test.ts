/* م٢: `elevation` is a wall square on, and it is the sheet's own elevation.
 *
 * The mode draws `elevationSvg`, not a second elevation renderer: the office builds the unit from this drawing, so two
 * lengths for one wall is a wrong unit rather than a wrong picture. What is held here is that the tab shows the same
 * string the sheet tab shows, that each wall is its own drawing, and — the one the owner asked for — that the numbers
 * on a wall agree with the numbers on the plan.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { deserializeProject } from '../src/model/project';
import { wallFrames } from '../src/core/room';
import { elevationSvg } from '../src/render2d/elevationSvg';
import { planSvg } from '../src/render2d/planSvg';
import { ELEVATION_FONT_SCALE, elevationDrawing, elevationFrame, wallCount } from '../src/ui/three/elevationDrawing';
import { SHEET_FURNITURE } from '../src/ui/ThreeView';

const project = () => deserializeProject(readFileSync(new URL('./fixtures/user-kitchen-4100x3600.kcad.json', import.meta.url), 'utf8'));

/**
 * The numbers a drawing prints, as the printer writes them.
 *
 * The plan marks its labels `dimtxt`; the elevation marks its chains `dim` (and `dim gap` for the two it breaks). Both
 * are read here, so a test about "the same number on both drawings" is about the number and not about one file's class.
 */
function labels(svg: string): string[] {
  return [...svg.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)]
    .filter((m) => /class="dim(?:txt| gap|)"/.test(m[1]!))
    .map((m) => m[2]!.trim())
    .filter(Boolean);
}

test('every wall is the sheet\'s own elevation, byte for byte', () => {
  const p = project();
  assert.equal(wallCount(p), wallFrames(p.room).length, 'the tabs are the plan\'s walls');
  for (let w = 0; w < wallCount(p); w += 1) {
    const svg = elevationDrawing(p, w);
    assert.equal(svg, elevationSvg(p, w, { fontScale: ELEVATION_FONT_SCALE }), `wall ${w} is not the sheet's drawing`);
    assert.ok(svg.startsWith('<svg'), `wall ${w} is an SVG document`);
  }
});

test('the four walls are four different drawings, so a tab that does not switch is visible here', () => {
  const p = project();
  const all = Array.from({ length: wallCount(p) }, (_, w) => elevationDrawing(p, w));
  assert.equal(new Set(all).size, all.length, 'two wall tabs draw the same wall');
});

test('every chain on a wall adds up to that wall\'s own length, the length the plan prints', () => {
  const p = project();
  const plan = new Set(labels(planSvg(p, { fontScale: 2.4 })));
  for (const f of wallFrames(p.room)) {
    const svg = elevationDrawing(p, f.index);
    const length = Math.round(f.length);
    assert.ok(plan.has(String(length)), `the plan does not print the ${length} of wall ${f.index}`);
    // A chain is the row of numbers drawn at one height: the pieces of one band. Each row that is a chain of this
    // wall's pieces must add up to the wall's length — that is the number the office builds to, and the number that
    // must not disagree with the plan.
    const rows = new Map<number, number[]>();
    for (const m of svg.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)) {
      // Every number on the sheet, whatever class the printer gave it: the chains are not all marked the same way, and
      // a filter that missed one made a wall look like it had no chain at all until the screenshot showed it had.
      const text = m[2]!.trim();
      if (!/^\d+$/.test(text)) continue;
      const y = Math.round(Number(/y="([-\d.]+)"/.exec(m[1]!)?.[1] ?? 'NaN'));
      rows.set(y, [...(rows.get(y) ?? []), Number(text)]);
    }
    // A row is one line of numbers. A band's chain tiles the wall, so it adds up to the wall's length exactly; the
    // levels column on the left is also a row of numbers and does not, so the test asks for a row that adds up and
    // for no row that overshoots — an inflated chain is the failure it is looking for, a short column is not.
    const sums = [...rows.values()].map((v) => v.reduce((a, b) => a + b, 0));
    const overshoot = sums.filter((s) => s > length);
    assert.deepEqual(overshoot, [], `a chain on wall ${f.index} adds up to more than the wall: ${overshoot.join(',')} > ${length}`);
    assert.ok(sums.includes(length), `no chain on wall ${f.index} adds up to its ${length}: ${sums.join(',')}`);
  }
});

test('the opening is drawn on the wall it is in, at the size it was measured at', () => {
  const p = project();
  const openings = p.openings.filter((o) => o.kind === 'window' || o.kind === 'door');
  assert.ok(openings.length > 0, 'his kitchen has an opening to check');
  for (const o of openings) {
    const wall = labels(elevationDrawing(p, o.wall)).join('|');
    assert.ok(wall.includes(`${Math.round(o.width)} × ${Math.round(o.head - o.sill)}`),
      `wall ${o.wall} does not print its ${o.width} x ${o.head - o.sill} opening: ${wall}`);
  }
});

test('the tab mounts the sheet and puts the canvas out of the way', () => {
  const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');
  assert.ok(src.includes("import { elevationDrawing, elevationFrame, wallCount } from './three/elevationDrawing'"), 'the view imports the elevation passthrough');
  assert.ok(/data-testid=\{topSvg \? 'top-plan' : 'elev-plan'\}/.test(src), 'the sheet has its own mount point in the tab');
  assert.ok(/data-testid=\{`elev-wall-\$\{i\}`\}/.test(src), 'every wall has a control');
  assert.ok(/visibility: sheetSvg \? 'hidden' : 'visible'/.test(src), 'the canvas goes invisible behind the sheet, not unmounted');
});

test('the tab shows the drawing, not the page it is printed on', () => {
  const p = project();
  // The sheet is an A3 page: its own viewBox is the whole of it, furniture included.
  const sheet = /viewBox="([-\d. ]+)"/.exec(elevationDrawing(p, 0));
  assert.ok(sheet, 'the elevation has a viewBox');
  const [sx, sy, sw, sh] = sheet![1]!.trim().split(/\s+/).map(Number) as [number, number, number, number];
  const f = elevationFrame(p, 0);
  // The frame holds the wall and the numbers that measure it: the wall's own rectangle is inside it.
  assert.ok(f.x <= 0 && f.y <= 0, 'the frame starts above and left of the wall');
  assert.ok(f.x + f.w >= p.room.length || f.x + f.w >= wallFrames(p.room)[0]!.length, 'the frame holds the wall\'s length');
  assert.ok(f.y + f.h >= p.ceilingHeight, 'the frame holds the wall\'s height');
  // And it is a fraction of the page, which is the point: on a phone the page made the wall a patch in the middle.
  assert.ok(f.w * f.h < sw * sh * 0.35, `the frame is ${Math.round((f.w * f.h) / (sw * sh) * 100)}% of the page`);
});

test('every kind the tab hides is a kind the sheet really draws', () => {
  const svg = elevationDrawing(project(), 0);
  const drawn = new Set([...svg.matchAll(/data-kind="([^"]+)"/g)].map((m) => m[1]!));
  for (const kind of SHEET_FURNITURE) {
    assert.ok(drawn.has(kind), `the tab hides "${kind}", which the sheet no longer draws: the list is stale`);
  }
  // The drawing itself is never hidden: these are what he is looking at.
  for (const kind of ['wall', 'unit', 'chain-band', 'levels', 'opening']) {
    assert.ok(!SHEET_FURNITURE.has(kind), `${kind} is part of the drawing and must stay`);
  }
});

test('the sheet zooms bounded, and the way back is a control', () => {
  const src = readFileSync(new URL('../src/ui/ThreeView.tsx', import.meta.url), 'utf8');
  // Bounded: the clamp is written once, and 1 is the fit and 4 the closest.
  assert.ok(/Math\.min\(4, Math\.max\(1,/.test(src), 'the zoom is clamped between the fit and four times it');
  assert.ok(/const minX = Math\.min\(0, b\.width - b\.width \* z\)/.test(src), 'the pan is clamped to the drawing\'s own edges');
  // Three ways to work it, and one way back.
  assert.ok(/now - lastTap < 320/.test(src), 'a double tap zooms');
  assert.ok(/pts\.size === 2 && start/.test(src), 'a pinch zooms');
  assert.ok(/data-testid="sheet-fit"/.test(src), '«ملاءمة» is the way back from any zoom');
  assert.ok(/setSheetZoom\(1\); setSheetPan\(\{ x: 0, y: 0 \}\); \}, \[mode, elevWall\]\)/.test(src), 'another wall starts fitted');
  // The page must not scroll under the finger.
  assert.ok(/touchAction: 'none'/.test(src), 'the sheet takes the gesture instead of the page');
  // And the transform is on a copy INSIDE the clipped host: on the host it moved its own box over the bar.
  assert.ok(/ref=\{sheetScale\}/.test(src), 'the zoom transform is on the inner copy');
  assert.ok(/overflow: 'hidden', touchAction: 'none', position: 'relative'/.test(src), 'the host clips the zoomed drawing');
});
