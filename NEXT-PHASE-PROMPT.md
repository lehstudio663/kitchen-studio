# Prompt for the next phase (paste this into Instinct together with the project)

You are continuing an existing TypeScript project, `kitchen-cad`. Read `README.md` first.

DO NOT rewrite or restructure `src/core` and `src/model`. They are tested (run `npm test`, all 35 pass) and
encode decisions that must not change: millimetres everywhere, one `Project` model, wall-relative placement,
pure commands + `History`, structured issues formatted in `src/i18n`.
If you need a change in core, add a test first, then change it, and say why.

## Task: Phase 2, the mobile UI shell

Build, in the same repo, a Vite + React + TypeScript PWA (RTL Arabic by default, English optional) at 390 px width:

1. Bottom navigation: Room / Units / Materials(placeholder screen saying "not built yet") / 3D(same) / Export(same).
2. Room tab: width and length inputs bound to `roomDimensions` and `setRoomSize` (large numeric inputs),
   presets rectangle / L / U from `src/core/room.ts`, add door and window (wall, along, width, sill, head, hinge, swing).
3. Plan view: render with `planSvg`, add pinch-zoom and pan, tap to select a unit/opening, drag to move
   (update `along` through `updateUnit`; snap to neighbours and wall ends; numeric entry always available).
4. Units tab: list from a small catalogue (base, wall, tall, appliance, 135° corner) with editable width, depth,
   height, elevation, doors, drawers, shelves. Adding a unit appends it at the first free spot of the chosen wall.
5. Issues panel: show `checkProject` results through `formatIssue(issue, lang)`; tapping an issue selects its units.
6. Undo/Redo buttons on `History`. Autosave and multiple projects in IndexedDB (idb), export/import `.kcad.json`
   through `serializeProject` / `deserializeProject`.
7. "Load sample" button that loads `sampleKitchen()` through exactly the same path as a user project.

Rules: every edit goes through a command in `src/model/commands.ts`. No state is stored in a view.
No fake buttons: if a screen is not built, it says so. Add tests for new logic. Show the result at 390x844 and
list what works, what was tested, and what is missing.
