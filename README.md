# رسام المطبخ (kitchen-studio) — mobile kitchen CAD

A phone-first kitchen design app: draw the room, place units, get a plan, elevations, a 3D view, a PDF sheet,
a quantity take-off, and a Blender scene. Arabic RTL by default, English optional. It runs as a web app, an
installable PWA and an Android APK built by the same workflow.

**Where it is today (23 Dec 2026, version 1.0.422):** 329 tests pass, `tsc` is clean, and the live site, the APK
and the version name are checked against each other on every release. His three project files open with no errors.

```
src/core      pure geometry + domain types (no DOM, no Three.js)
  geometry.ts   vectors, polygon offset, point-in-polygon, SAT collision (convex)
  room.ts       wall frames, rect/L/U rooms, interior angles, setWallLength
  units.ts      unit footprints (incl. 135° corner pentagon) and wall spans
  openings.ts   doorway rectangles, door-swing quarter disc
  fronts.ts     the front model: leaves, drawers, flaps, and the front problems
  fronts2.ts    the drawn front layout every renderer reads (elevation, 3D, GLB, Blender)
  finish.ts     the one reader for cabinet and surface finishes
  checks.ts     run totals per wall, overlaps, door/window conflicts
src/model     the single project schema + validation + migrations + undo/redo + commands
src/i18n      Arabic / English messages
src/render2d  planSvg(), elevationSvg(): SVG strings, viewBox in mm (screen and export share it)
src/render3d  the live Three.js scene and the scene/GLB export
src/export    PDF writer and take-off
src/ui        the app: tabs, unit editor, finishes, 3D controls, export
render/       the Blender Cycles bridge (script, presets, materials) used by GitHub Actions
public/sw.js  the offline worker: versioned shell and asset caches
test          329 tests (node:test via tsx)
```

## Behaviour that is decided, not incidental

- **The corner view cuts the walls the camera is behind, and everything standing on them.** A cabinet's back
  never faces the camera; the client's decision was that the units go with the wall.
- **The corner camera stops at the kitchen.** Its azimuth is clamped to the widest stretch of the plan with no
  unit in it, so the view cannot orbit into an empty room. A hard stop, no spring-back, no clamp when there are
  no units. `azimuthArc()` in `src/ui/ThreeView.tsx`.
- **A flap («قلاب») is one leaf across the whole upper, hinged on the top edge.** On the sheet it is the existing
  hinge mark turned across the top edge plus the word «قلاب» in the table — no fourth vocabulary.
- **The annotation moves, never the drawing.** A unit number takes a corner the fronts are not hinged on.
- **A PDF page is centred on its own page**, not on the A4 constants.
- **The offline worker carries the build in its cache name**, precaches the shell, and deletes every other cache
  on activate; page loads are network-first with a fallback to the shell cached with them.
- **A front that fits is not reported.** A sink front owes one reveal per gap between leaves, so a single leaf
  owes none. A leaf larger than its opening still fails.

## Run

```
npm install        # tsx + typescript only
npm test           # node:test via tsx
npm run render     # writes out/plan.svg and prints the run report
```

## Rules the code follows

- Units are millimetres everywhere. Coordinates: x right, y down. Room polygon is clockwise on screen,
  interior on the right of travel. Wall `i` runs `room[i] -> room[i+1]`.
- `Project` is the only source of truth. Room size, dimension labels, footprints and the drawing are all
  derived from `project.room`. Units and openings are placed **relative to a wall** (`wall`, `along`), so they
  follow the wall when it moves.
- Every edit is a pure command `(project) => project` (src/model/commands.ts) applied through `History`.
- Corner unit = pentagon `(0,0) (legA,0) (legA,depthA) (depthB,legB) (0,legB)`. A 900x900 unit with 600 deep
  neighbours has a 45° chamfer (the "135° corner"). It consumes `legA` of its wall and `legB` at the end of the
  previous wall. The consumed length is exposed per wall by `unitSpans` and summed by `runReports`.
- Checks return structured issues (`code`, `severity`, `data`) and are formatted separately
  (`formatIssue(issue, 'ar' | 'en')`), e.g. `Wall 1 (base run): 4436.4 mm of units, 4100 mm available, overrun 336.4 mm`.

## Known limits (be honest about these)

- Corner units only work in 90° room corners (checked; anything else is reported as `BAD_CORNER_UNIT`).
- `setWallLength` only works on rectilinear rooms (it throws otherwise instead of corrupting the plan).
- Collision uses convex polygons (rectangles, the corner pentagon, the door quarter-disc). Concave custom
  units need to be split into convex parts.
- "Inside the room" is tested by footprint vertices, which is exact for these shapes.
- Not built yet: UI, IndexedDB storage, Three.js 3D, elevations, PDF/DXF/PNG export, materials, library, PWA.
  They were not faked.
- Not installed because the build machine had no network: vitest, zod, vite, three, React. Tests use
  `node:test`; validation is hand-written in `validateProject`. Swapping to zod/vitest later is mechanical.

## Next phases

1. UI shell (Vite + React + TS, RTL, bottom navigation) that edits `Project` only through commands.
   Plan view = `planSvg` plus an interaction layer (pinch/pan, drag with snapping).
2. IndexedDB store (`idb`) for projects and the personal unit library; autosave on every history push.
3. Elevations: reuse `unitSpans` + heights to draw each wall; same SVG function for screen and export.
4. Three.js: build the room and units from `Project` (diff by id). Materials, LED, glass, 360° export.
5. Exports: PDF (embedded Arabic font), SVG, PNG, DXF (write + re-parse test).


## Phase 2 additions (UI shell)

```
src/ui/logic.ts     catalogue, first-free-spot, snapping (pure, tested)
src/ui/store.ts     Store: History<Project> + IndexedDB autosave + project list; view state lives here, never in the Project
src/ui/PlanView.tsx planSvg + overlay: pinch/pan, tap to select, drag a unit along its wall (draft, committed on release)
src/ui/App.tsx      Room / Units / Materials / 3D / Export tabs, issues sheet, projects sheet
```

Run: `npm run dev` (Vite), `npm run build`, `npm test` (123 tests, node:test). The UI is built: six tabs, a projects sheet with IndexedDB autosave, an issues sheet, and exports (plan SVG, plan PNG, PDF sheet).
Core was not restructured. Additions, each with a test written first: commands `replaceRoom`, `resizeRoom`, `resizeWall`,
`updateOpening`, `setCeilingHeight`; `planSvg` option `fontScale` (screen legibility).

Works: room size/presets/wall lengths, doors and windows (hinge, swing, sill, head), units from a small catalogue with
width/depth/height/elevation/doors/drawers/shelves, drag with snapping, issue list from `checkProject` formatted by i18n
(tap selects the units), undo/redo, IndexedDB autosave with several projects, `.kcad.json` import/export, plan SVG export,
sample kitchen through the same path as a user project, Arabic RTL / English.

Built since that note: elevations (one page per wall, base and upper keyed), the PDF sheet (A5 pages, A4 landscape),
the plan PNG export, the 20 mm separator panel, fill settings, front layout data with its own checks.
Not built (and not faked): Materials, 3D, the aluminium cut list, DXF, personal unit library,
columns/electrical/plumbing points, plinth/worktop in the model (unit height is the whole unit), custom polygons.
`test/fixtures/user-kitchen-3000x2400.kcad.json` is his own kitchen, added unchanged; never edit it to make a test pass.

## Stage of 19 Dec (evening): his fix list

- `DEFAULT_SETTINGS.minUnitWidth` is 200 mm: any leftover narrower than that is a filler panel with its own width.
- A front wider than 450 mm is never one leaf: `defaultFronts` gives it two (his rule).
- `freeIntervals` also blocks the 400 mm doorway zone a door on a *neighbouring* wall reaches round the corner,
  for both layers, so filling a wall can no longer block a door or its swing on the wall beside it.
- Wall-number badges sit at a quarter of the wall length and further out than every dimension row, so they cannot
  land on an overall dimension label. Test: `test/dim-labels.test.ts` (no badge within a label's box).
- Project names with digits are isolated left-to-right (`src/ui/bidi.tsx`, `bidiParts`), so «مطبخ 4100×3600» reads
  in the order he typed it. Tests: `test/bidi.test.ts`.
- The build stamp carries a six-character hash of `src/` beside the time, so «إصدار 19/12 16:03 · a1b2c3» names the code.
- Deleting a project asks first, by name, with two taps.
- Removed the unused `MIN_UNIT` / `MIN_FILLER` constants.
- `test/fixture.test.ts` loads his own kitchen: it opens, the plan has no overlapping dimension labels, and filling a
  wall adds no doorway fault at the corner.

## Stage of 19 Dec (afternoon): fill rules, dimension labels, numerals, fit

Data added (core/model):
- `Project.settings: { windowClearance, minUnitWidth }` — optional in the file, defaults `{0, 100}`; `settingsOf(p)` fills
  them on load so old `.kcad.json` files open unchanged. Reason: the fill rules below must be adjustable by the user
  without touching code, and they belong to the project, not to the view.
- `addSeparator(unitId, side, panelId, thickness = 20)` — stands a 20 mm panel beside an appliance: it takes the
  appliance's depth, height and elevation, everything on the same layer beyond it moves over by 20 mm, and the run's
  filler gives up 20 mm so the wall chain still adds up. If nothing can give, the command refuses and returns the
  project unchanged. `Unit.panel?: boolean` marks it. Tests: `test/separator.test.ts`.
- `setSettings(patch)` command.
- `freeIntervals` now blocks openings per layer by height overlap: a window with a high sill leaves the base run alone,
  a window at wall-unit height splits the upper run, a door blocks both. `windowClearance` widens the window's block.
  Tests: `test/templates.test.ts` (window splits the wall, clearance widens by 100 mm each side, high vs low sill).
- `wallLeftover(p, wall, layer)` — the free millimetres on a wall, shown in the units tab before and after filling.
- Fill never makes a sliver unit: whole 600 modules, then one piece for the rest; a remainder narrower than
  `minUnitWidth` is a filler with its own width and name.

Rendering:
- Dimension labels never overlap: a label wider than its segment moves out to a second row with a leader line, and
  neighbouring short segments alternate rows. Plan and elevations both. Tests: `test/dim-labels.test.ts` (his chain
  700/200/150/600/350/1000 on a 3000 wall, and the sample kitchen: no two label boxes intersect).
- Measurements use a monospace face (`Roboto Mono`, `DejaVu Sans Mono`, `ui-monospace`) so 1 cannot read as I, in the
  plan, the elevations, the exports and the numeric inputs. Western digits throughout.
- `PlanView.fit` keeps margins for the zoom buttons, the legend, the issue button and the open bottom panel, so no
  overlay lands on a dimension chain.
- Unit panel prints «بياخد X مم من حيطة N» (corner units: both legs), read from the model.
- `test/geometry-labels.test.ts`: every printed width equals the footprint extent along its wall within 0.1 mm, and
  the same for both legs of a corner unit.
- Two-tap delete on a unit and on an opening («حذف» then «متأكد؟»), no dialog that a phone can swallow.
- Template label «جاليري» (was «جاللي»).
