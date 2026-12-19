# CHANGELOG — رسام المطبخ (kitchen-cad)

Newest first. One entry per build. "Verified against" names the tests that ran and their result at that build.

## build 64 — 19 Dec 2026, 23:46

- A full wall refuses a new unit instead of placing it past the wall's end (REQ-047). `firstFreeSpot` returns
  `null` when no interval on the wall fits, `newUnit` returns `null`, and the app says which wall is full and
  what width he asked for: «الحيطة 1 مليانة، مفيش مكان لوحدة 600 مم. اختار حيطة تانية.» Nothing is created, so
  no half-created unit and no `OUT_OF_WALL` in the checks list. A corner unit whose legs do not fit the two
  walls it stands on is refused the same way. This is the root cause of the four `OUT_OF_WALL` errors on the
  L room: after a wall was filled exactly, the old `firstFreeSpot` returned the wall end and every further
  palette unit landed past it.
- Unchanged on purpose: the upper and floor layers are still independent, the fill rules, the checks and the
  existing projects are untouched. A project that already has units past a wall end keeps them and still shows
  the error; nothing is moved or deleted for him.
- Verified against: 189 unit tests (4 new), 0 fail; `node /downloads/e2e/fullwall.mjs` CLEAN at 390×844 and
  1280×720; the phone end-to-end run (`/downloads/e2e/e2e.mjs`) 0 problems with all six exports and his own
  kitchen imported and exported; the L-room label check (`/downloads/e2e/lroom.mjs`) 12 labels, 0 overlaps at
  both viewports; the L-room walk (`/downloads/e2e/trace.mjs`) 0 OUT_OF_WALL, 27 issues, down from 31 on
  build 63.

## build 63 — 19 Dec 2026, 21:15

Same code as build 62, rebuilt because the APK job of build 62 failed on a Maven Central download
(`Could not resolve com.google.code.findbugs:jsr305:3.0.2`) — a network failure on the runner, not the code.
Build 63's pages and apk jobs both succeeded. The PWA and the APK are built from commit 6c96850.

## build 62 — 19 Dec 2026, 21:05

- L-room and U-room dimension labels no longer print on top of each other at an inner corner: every label on
  the plan is now placed against the ones already there, in drawing millimetres, and steps out a row (or the
  overall length steps further out) until it is clear (REQ-046).
- `overhangsOutside` now normalises the room's winding before it decides which side is inward, so a room wound
  the other way round, or a wall running toward −x, can no longer report an inside point as outside.
- A vertex that is outside the room but beyond the end of every wall's strip is now reported against the wall
  it is most clearly past, instead of being dropped silently (the L room's notch case).
- Verified against: `npm test` — 185 tests, 185 pass, 0 fail; `tsc --noEmit` clean; live L-room measurement at
  1280×720 and 390×844 in real CSS pixels — 12 labels, 0 overlaps at both; the full 390×844 end-to-end run on
  the deployed bundle — 0 problems.

## build 61 — 19 Dec 2026, 20:50

- The per-wall drawing now reads each unit's own front list (`frontsOf`), the same list `scene.json` and the
  GLB carry, instead of computing a layout of its own (REQ-030).
- The default front layout now reproduces a real kitchen: a drawer band (top, or bottom where `drawerAt` says)
  with the doors above or below it, instead of filling the whole height with drawers (REQ-006).
- Elevation draws a handle line on drawers and a hinge tick on leaves where the model has them.
- New unit type «فاصل» (spacer) in the palette: 20 mm wide by default, its own height and depth, no fronts,
  no worktop; drawn in the plan with its width on a leader, in the elevation as a panel, counted by the
  dimension chain, carried in `scene.json` and the GLB (REQ-043).
- Point numbers no longer print over each other or over a door/window size: the plan steps them into the room,
  the elevation steps them up, both measured against what is already on the drawing (REQ-044).
- Added `MASTER_PROJECT_MEMORY.md`, `REQUIREMENTS_REGISTRY.md`, `CHANGELOG.md`, `PENDING_TASKS.md`.
- An automatic appliance gap was built first and then removed: he does not want the app computing the gap, he
  wants the spacer as a unit he places. None of the automatic version is in this build.
- Verified against: `npm test` — 176 tests, 176 pass, 0 fail; `tsc --noEmit` clean; phone-sized end-to-end run
  at 390×844 — 0 problems, 0 page errors, all six exports produced.

## build 60 — 19 Dec 2026, 20:12

- Water, gas and electric points: model (`ServicePoint`, `Project.points`), commands (`addPoint`,
  `updatePoint`, `removePoint`), the room tab section with three add buttons and one card per point, plan
  markers (م / غ / ك) with both end distances, elevation markers at their true height, `points` in
  `scene.json`, one solid per point in the GLB. New points land clear of the ones already on the wall.
- Verified against: `npm test` — 164 tests, 164 pass; phone-sized end-to-end run against the live site —
  0 problems, three points placed, readouts "600 من أول · 3500 من آخر", `scene.json` points 3, GLB grew by
  the three solids. Live bundle `index-pIsFnOAN.js`; APK 3,152,239 bytes carrying the same bundle.

## build 59 — 19 Dec 2026, 20:12 (previous release in the same evening)

- Openings show their distance from both ends of the wall at once: one editable number, the other derived
  (`openingEnds`), in the opening form, in the plan (two dimension lines per opening, one band per opening,
  each anchored at its own wall end) and in the elevation of that wall (above the ceiling, one row per
  opening). Legend note added. Fixed two collisions found on a phone-sized screen: the wall badge sitting on
  an opening number, and the elevation numbers overlapping each other and the legend.
- Verified against: `npm test` — 156 tests, 156 pass; live end-to-end run — 0 problems; the live bundle
  contained the new strings.

## build 58 — 19 Dec 2026, 19:55

- Worktop slab as a model field (`Project.worktop`, default 30 mm, 20 mm front overhang), read by the plan
  (dashed slab outline), the elevation (band at the model thickness), the in-app 3D, `scene.json` and the GLB.
  Room tab field «سمك الرخام (مم)». Bar handles derived per front from its hinge side and width, drawn in the
  GLB. Old files without the field open with the default.
- Verified against: `npm test` — 151 tests, 151 pass; exports inspected: his own kitchen produced 6 worktop
  slabs and 20 handle nodes, `worktop` present in `scene.json` with thickness 30.

## build 57 — 19 Dec 2026, 19:47

- His fix list and five housekeeping items: fill rules (`minUnitWidth` 200, a front wider than 450 mm is never
  one leaf, doorway zone blocked on the neighbouring wall), dimension-label collision fixes, Arabic numerals
  inside project names, a build stamp with a hash of `src/`, two-tap delete, separator panels, `wallLeftover`.
- Verified against: `npm test` — 123 tests, 123 pass; his own `.kcad.json` committed as the regression fixture.
