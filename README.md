# kitchen-cad — Phase 2: mobile UI shell on the tested foundation (core, model, checks, plan renderer)

This is the **engine** of the mobile kitchen CAD app. It has no UI, no 3D and no PWA shell yet.
It is the part that must be right before anything else is built on top: geometry in millimetres,
one project model, and checks that give exact numbers.

```
src/core      pure geometry + domain types (no DOM, no Three.js)
  geometry.ts   vectors, polygon offset, point-in-polygon, SAT collision (convex)
  room.ts       wall frames, rect/L/U rooms, interior angles, setWallLength
  units.ts      unit footprints (incl. 135° corner pentagon) and wall spans
  openings.ts   doorway rectangles, door-swing quarter disc
  checks.ts     run totals per wall, overlaps, door/window conflicts
src/model     the single project schema + validation + migrations + undo/redo + commands
src/i18n      Arabic / English issue messages
src/render2d  planSvg(): plan view as an SVG string, viewBox in mm (screen and export share it)
test          35 tests
scripts       render-sample.ts -> out/plan.svg
```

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

Run: `npm run dev` (Vite), `npm run build`, `npm test` (46 tests, node:test).
Core was not restructured. Additions, each with a test written first: commands `replaceRoom`, `resizeRoom`, `resizeWall`,
`updateOpening`, `setCeilingHeight`; `planSvg` option `fontScale` (screen legibility).

Works: room size/presets/wall lengths, doors and windows (hinge, swing, sill, head), units from a small catalogue with
width/depth/height/elevation/doors/drawers/shelves, drag with snapping, issue list from `checkProject` formatted by i18n
(tap selects the units), undo/redo, IndexedDB autosave with several projects, `.kcad.json` import/export, plan SVG export,
sample kitchen through the same path as a user project, Arabic RTL / English.

Not built (and not faked): Materials, 3D, PDF/DXF/PNG export, elevations, cut list, personal unit library,
columns/electrical/plumbing points, plinth/worktop in the model (unit height is the whole unit), custom polygons.
The previous plain-JS prototype had elevations, a PNG sheet and a draft cut list; those are not in this build yet.
