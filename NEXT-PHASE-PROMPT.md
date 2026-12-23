# Prompt for the next phase

You are continuing an existing TypeScript project, `kitchen-studio` (رسام المطبخ). Read `README.md` first.

**The app is built.** It is a Vite + React + TypeScript PWA, Arabic RTL by default, with a plan, elevations,
a live Three.js view, a PDF sheet, a take-off, a Blender scene export, and an Android APK built by the same
GitHub Actions workflow that publishes the site. At version 1.0.422 there are **329 tests** (`npm test`, node:test
via tsx) and `tsc --noEmit` is clean. The suite is not optional: nothing is done until a test ran and its result
was read.

DO NOT rewrite or restructure `src/core` and `src/model`. They encode decisions that must not change: millimetres
everywhere, one `Project` model, wall-relative placement, pure commands + `History`, structured issues formatted
in `src/i18n`. If you need a change in core, add a test first, then change it, and say why.

## Rules that are not negotiable

1. **A visual improvement does not count without a before render and an after render of the same project at the
   same camera.** The baseline for his kitchen (`4100x3600`, «زاویة») is recorded as
   `theta 1.5708 · phi 0.2347 · radius 5.902 · target (2.05, 0, 1.8)` at 720x1600 buffer / 360x800 CSS / DPR 2.
2. **The three conflicting cabinet placements are frozen** — the L corner's leg length and the trolley's position —
   until the owner answers. Do not "fix" them.
3. **Free and open source only.** No paid service, no subscription, no WebGPU.
4. Every release: the four tracking documents updated in the same commit, regression tests, the changed file list,
   a real run result, and a check that his project files still open.
5. Verify a release by comparing the bundle named by the live page with the bundle inside the APK and the
   versionName. A green workflow number proves nothing on its own.

## The approved roadmap, in order

1. Regression test for the offline cache plus an offline open in the browser — **done** (build 157).
2. Basin validator fix in `src/core/fronts2.ts` plus its test — **done** (build 157).
3. Extend the PDF test to the four project pages — **done**, the rendered page was inspected.
4. Settle the three conflicts (the L corner at 600 or 700, the trolley beside the corner or in front of it) —
   **blocked on the owner's answer**, with diagrams and numbers.
5. Prevent an impossible measurement, by refusing the save or flagging the unit on the drawing — **blocked on 4**.
6. Aluminium surface-state audit across the four systems (app, 3D preview, exported scene, Cycles) — **done**.
   Open decisions: add a surface-state field (powder coat / anodised), read the glass-frame colour from the model
   in all three renderers, and settle the powder-coat roughness (0.44 in the preview against 0.38 in Cycles).
7. Documentation, README and this prompt — **done**.
8. Browser test in CI — depends on 1 and 3.
9. **Engineering view generated from the existing 2D generator, `elevationSvg`** — semi-transparent walls, units
   cut open, doors swung, appliances and internals visible, technical line style. Unblocked, and the biggest gap
   between the app and what a fitter needs.
10. Improve the 3D materials, short of bump maps — depends on 6 and on a before/after render.
11. Split the bundle (1.17 MB in one file) — improves first open, phone cost zero.
12. A render link from the app to the Actions queue — depends on 6 and on the real free-tier numbers
    (limits, run time, upload path). No paid service.

## What the next agent should do first

Take item 8, then 9, then 11. Item 9 is where the app stops looking like a coloured doll-house and starts reading
like a drawing a workshop can build from; it is generated from `elevationSvg`, so it inherits every rule the
elevation already obeys (hinge marks, the flap, unit numbers, the schedule, the key).
