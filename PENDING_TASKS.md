## Open in build 173

- **The floor's tile size still does not reach the 3D.** `finishes.floor.tileMm` is a number in the materials tab and
  the floor in the 3D wears one photo at a fixed repeat, so a 300 mm floor and a 900 mm floor are the same floor. The
  splashback now counts its tiles; the floor is the same job and is not done.
- **The splashback joint is 3 mm, fixed.** Real joints come in 2 mm, 3 mm and 5 mm, and a wide joint reads as a
  different wall. It is one number in `tileTexture()` until he asks for the choice.
- **The splashback has no end trim or skirting.** The band stops where the wall stops; a real kitchen has a chrome or
  aluminium end cap and a skirting tile at the bottom. Not modelled, not claimed.
- **Correcting an earlier note.** The workspace headless browser was never without network: it renders the dev
  server at `http://localhost:8099` and produced every frame in build 173. The earlier failure was `npx vite` started
  from the wrong directory (`/downloads`, where `vite.config.ts` cannot resolve `@vitejs/plugin-react`), not the
  browser.

## Open in build 172

- **The headless browser in the workspace has no network.** Measured 25 Dec: `about:blank` and `data:` URLs load,
  `http://127.0.0.1` and `https://lehstudio663.github.io` both time out, while `curl` reaches the same server with a
  200. Visual checks therefore run on the cloud browser until the local one is fixed; the app is not at fault and
  nothing in the build depends on it.

## Open in build 171

- **Item 64 — the wall tile — is next and is not built.** `finishes.backsplash` is a colour with a kind of 'wall' or
  'plain': no tile, no size, no joint. The floor already carries `tileMm`; the wall behind the worktop is the one
  surface in a kitchen that is almost always tiled and the model cannot say so.
- **The veining is a colour and a density, not a pattern.** The 3D shows the stone's colour and gloss; the veins
  themselves are drawn only where the renderer uses `veinColour` and `veinDensity`, which the real-time view does not.

## Open in build 170

- **The light gain reads the base finish only.** The wall colour, the floor and the number of windows do not feed it
  yet: a kitchen with one small window and a wall of glass will not be lit the same. The curve is fitted through
  three measured finishes, and a fourth would have to be measured before it is claimed.
- **The light kitchen's blue sits on the edge of tolerance.** `#D8CBB4` reads (208,203,195) against (216,203,180):
  red −8, green 0, blue +15 — inside the ±15 rule and at its boundary. A cooler fill would fix it and cool the walls.

## Open in build 169

- **A flap stays shut in the 3D and the interface says so.** Opening it needs a tilted surface, which this view
  cannot build from plan polygons. The owner's ruling: say it in one line rather than draw a shelf and call it open.
  If an elevation or section view is the right home for it later, that is where it opens.
- **The light levels are still one fixed set.** They were tuned against his kitchen (build 167); a dark kitchen or
  one with a single window may want different numbers, and nothing adapts them per project yet.

## Open in build 167

- **Closed: one face reads short in blue, and that is the answer.** In «زاوية العين» the base front reads
  (128,106,64) against (140,122,85). The owner ruled on 23 Dec 2026 (5:52pm): accepted, and the cream walls are not
  to be cooled for 21 degrees of blue. Kept here so it is not reopened as a bug.
- **The light levels were tuned by measurement, not by a model.** They are five numbers chosen by iterating against
  the frame. A different project (a dark kitchen, one window) may want different ones; nothing adapts them yet.

## Open in build 165

- **Files saved before build 166 still hold the greys until they are saved again.** The repair happens on save, not
  on load, so an untouched backup from before today still renders grey outside the app. Opening and saving it once
  fixes it; nothing rewrites old files behind his back.
- **The worktop has a colour and no material; the wall has no tile.** Conformance items 63 and 64, written up in
  `REQUIREMENTS_REGISTRY.md`. Nothing built.


- **The frame rate is a software renderer's.** The 15.7 → 16.5 fps pair was measured in headless Chrome on
  SwiftShader, not on his Realme C65. It is a delta, not his number. If the LED or the shadow makes his phone
  struggle, the next step is the «الليد» toggle the measurement said was not needed yet.
- **The strips read from eye level, not from above.** From the recorded camera the under-unit strips are hidden by
  the worktop; they are visible in «زاوية العين». That is the geometry, not a bug.

## Open in build 164

- **The floor shadow is verified on a software renderer, not on his GPU.** The matched pair was shot in headless
  Chrome at DPR 2 (SwiftShader), which is the same WebGL path but not his Realme C65's Mali driver. If the floor
  goes dark on the device, the next step is a smaller shadow camera fitted to the base run only, not switching the
  floor off again.
- **A stack of equally pulled drawers hides its own insides.** All four fronts come out the same distance, so from
  above only the top drawer's inside is visible and the rest are behind the front above them. That is what the
  geometry is; whether the open state should stagger the pulls is a question for the owner.


- **The collision test does not see same-wall neighbours.** It tests a leaf against units on other walls and against
  the leaves already open; a unit beside it on the same wall touches the leaf's own hinge line by construction, so it
  was left out rather than made to fire on every door. A door that would hit the unit next to it is caught only when
  the neighbour's own leaf is in the way.
- **A leaf is still 20 mm of board.** It now reads as a panel because of its tone, not because it has an edge: a real
  door edge shows the board and the hinge.
- **The flap does not open.** Side-hinged leaves and drawers only.

- **The flap does not open.** A flap is hinged on its top edge and lifts; the swing moves side-hinged leaves and
  drawers only, so a flap stays shut. It needs its own rotation about the top edge, which the plan-space swing cannot
  express as a 2D turn.
- **The opened leaf is a plate with no thickness on its edge.** At 20 mm it reads as a thin sheet when open; a real
  door edge shows the board and the hinge. Not started.
- **Doors and drawers are drawn in every view, not only the technical one.** They work in the coloured view too; the
  question is whether the default there should stay shut. Left as it is until he says.
- **The chains cover the widths only.** The reference also carries the overall length under each wall and the heights
  up the sides; the sheet already prints those numbers, so it is the same reuse, not new work.


- **Nothing new outside KitchenDraw until the owner answers** (REQ-154, 23 Dec 2026). The dimension chains are done;
  the open doors and the internal partitions are the next two steps of the engineering view and both exist in
  KitchenDraw, so they stay in scope. Anything that is ours rather than its waits.
- **The chains cover the widths only.** The reference also carries the overall length under each wall and the heights
  up the sides; the sheet already prints those numbers, so they are the same reuse, not new work.

- **Doors and drawers open, internals visible.** The second half of the engineering view: the reference shows the
  leaves open and the partitions and shelves inside the carcasses. Not started; it needs a door-swing state in the
  scene, not a new drawing.
- **Compare the corner frame to the reference line for line.** The recorded camera looks steeply down; a third frame
  from «زاوية» is shot in the same run because that is the perspective the reference uses. What is still missing
  from it is the dimensions and the open doors, not the look.
- **Item 10, materials short of bump maps.** Two photoreal targets now, not one: the cream high-gloss kitchen and the
  dark matte one (black and dark timber, glass, warm LED, daylight through a window, a pendant over the island). A
  renderer tuned to the cream one will fail the dark one.
- **The aluminium questions still open** (asked, not answered): a surface-state field in the model (powder coat /
  anodised), powder-coat roughness 0.44 preview vs 0.38 Cycles, and reading the glass-frame and backsplash colours
  from the model in all three renderers.
- **Roadmap items 4 and 5 stay blocked** on the owner's answer to the three conflicting cabinet placements.

## Open in build 157

- **A real PDF from his 3000x2400 project, opened and looked at** — the page-centring test is in, the rendered
  document is not yet produced.
- **A real offline open** — the worker's install/activate behaviour is pinned in `test/sw-cache.test.ts`; the browser
  run with the network off is not yet done.
- **The unit-by-unit review against his reference video** (2:32am).

## Open in build 156

- **A real PDF from his 3000×2400 project, opened** — the page-centring test is in (`test/pdf.test.ts`), the rendered
  page is not yet produced and inspected.
- **A real offline open** — the worker's behaviour is pinned in `test/sw-cache.test.ts`; the browser run that loads
  the shell from cache with the network off is not yet done.
- **The unit-by-unit review against his reference video** (2:32am): the two glass units above the sink, the unit
  above the fridge, the drawer unit, the sink unit, the flap, and the glass generally.

## Open in build 155

- **Push and ship.** Built on origin `de941ca`, 324 tests pass, tsc clean. Needs the upload (one directory per
  commit through the GitHub web UI: src/core, src/render2d, src/ui, src/export, test, public, then the four root
  documents last), then CI, then the APK and the bundle/APK/versionName check.
- **The sink-unit false front problem.** Not fixed: the guard and `test/fronts.test.ts` disagree, and the two of his
  files that fire it are not in the repo. Needs one of those files, or the exact unit, to fix without dropping the
  guard.
- **The unit-by-unit review against his reference video** (2:32am): the two glass units above the sink, the unit
  above the fridge, the drawer unit, the sink unit, the flap, and the glass generally.
- **The other markers vs the unit number**: drawer lines, appliance swatches, sink and cooker positions.
- **A cheap quality fallback for weak devices.** After the flap work, not before.

## Closed in build 154

- **D29 (the ceiling switch).** It draws in every preset where it can apply, it is visibly disabled with a reason in
  «من فوق», and it starts off in «زاوية» so the default frame is unchanged.

## Closed in build 153

- **D13 (unit numbers).** Each unit has a numbered tag on the drawing and the same number starts its row in the
  table, sorted and read down the right column first. Separators stay unnumbered.
- **D26 (room size).** A new «الأوضة» row takes the two lengths from the room, so the sheet carries the room size
  whatever the project is called.
- **D27 (empty revision).** No revision set, no revision row: the invented default «أ» printed as a bare bar.
- **D28 (glass vs appliance).** Glass panels and the key's glass swatch carry the diagonal glazing mark, and the
  key row tightens its spacing above four entries so a five-entry row stays inside the sheet.

## Closed in build 152

- **D23 (wall number).** One number per sheet and it is 0-based: the facing line, the title block and the app's own
  messages now agree. The page count stays 1-based.
- **D24 (the appliance swatch).** The key carries «جهاز» in the appliance's own fill, and only on walls that draw one.
- **D25 (the project line).** «مطبخ 4100×3600» keeps model order on all four walls (LRM either side of the ×).

## Closed in build 151

- **D10 / D11 (the sheet).** The fridge is an appliance (steel, named, no doors, and the schedule says so), drawer
  fronts take the unit colour instead of white, and a corner leg draws its face and door split.

## Closed in build 149

- **D15 (list أ, the key).** Red is the clearance only (the uppers lost the red outline), the key lists only what the
  wall draws, and the row sits 300 mm below the last set-out row with the table moved down under it. Second pass in
  build 150 after the client saw the set-out line crossing the labels.

## Closed in build 148

- **The version ring was a five-second ring.** Now one one-step-back row plus five snapshots at least three minutes
  apart, an immediate snapshot on a big change, time/size/unit count on every row, and a line saying the copies die
  with the app. The backup above them is labelled as the real save.

## Closed in build 147

- **D9 (list أ, number convention).** The tab says «3D»; the last Arabic-Indic digits in the UI (unit labels, the sink
  hint, the 135 corner names) are Latin now. Scanned all five tabs at 360x800: no Eastern digit left. The input
  normaliser stays on purpose.

## Open after build 139

- **The shell textures darken the live view only.** Floor and wall PBR maps made the live canvas near black while
  the still of the same scene stayed light, with shadows on and off. Until that is explained the shell is flat
  colour. Next: compare the live and still render paths for material state (the still resizes the renderer and forces
  its own shadow map - one of those two changes is the difference).
- **The render button on a handset.** The readback/write path now has fallbacks, but none of it has run on Android.
  Needs the user's phone and the console log.
- **Device materials the user asked for**: fridge brushed steel, sink bowl with blue water and a chrome tap, hob
  black glass with iron grids, hood steel, washer white or steel, marble with visible veining, wall tile with a
  visible grid. Appliances never take the unit colour.
- **The mobile plan canvas is cut at the top** (D8): the two dimension rows above the wall lose their middle segment,
  so the window's 1200 is not visible on a phone at all. The camera/viewBox has to be fitted to the drawing's full
  height including the dimension lines.

- **The corner camera sits above the ceiling line.** The ceiling is drawn in the eye and front views and hidden in
  the corner view because that camera looks down from above the room. Closing the room means moving the corner camera
  inside it, then drawing the ceiling there too.
- **The sky behind a window renders white.** The card is built and positioned; what reaches the glass is the clear
  colour, so the card is either not visible in this view or its texture is not bound.
- **The doorway is a blown-out white hole.** A doorway draws as nothing (deliberately - it is a hole, not a window),
  which against the clear colour reads as a burnt rectangle. It needs a frame and something dim behind it.
- **Unit fronts have no seams.** Uppers and the tall unit render as plain boxes: no door lines, no 2-3 mm gaps, no
  handles, so they read as blocks rather than units.

- **The home-screen icon shot.** The icon is now written at every density and in the adaptive form, and the APK can
  be checked for it; the photo of the phone's home screen needs the handset.
- **D7 on screen.** The exported plan SVG prints 1450 once per side of the window; the plan drawn on screen shows
  two bands each carrying 1450. The duplicate is in the screen's second band, not in `planSvg`, and it needs its own
  look before anything is removed.

- **D7, the 1450 drawn twice on each side of the window.** Not fixed: the chain that tiles the wall prints 1450 on
  each side, and which of the two is the duplicate has to be read off the chain builder before anything is removed.
- **The five version rows still print the same minute and no size.** Next.
- **The home-screen icon shot.** No Android device or emulator on the build box; needs the handset.

- **The Android save path.** Filesystem + Share still needs a run on the handset.
- **DXF export.** Waiting on his two decisions: which elements go out (units, worktop, door openings) and which
  layers and names. The structure that needs no decision - coordinates and dimensions as separate layers - can start.
- **HQ's remaining levels**: suspended ceiling, cooker-hood bottom, tile top.
- **A client sheet with the 3D picture**, **the screen-04 contradiction**: named, not started.

## Open after build 132

- **The Android save path.** Filesystem + Share still needs a run on the handset: every export (including the new
  backup button) goes through it.
- **HQ's remaining levels**: suspended ceiling, cooker-hood bottom, tile top. Named, not started; none blocks the
  workshop.
- **DXF export**, **a client sheet with the 3D picture**, **the screen-04 contradiction**: named, not started.

## Open after build 131

- **The Android save path.** Filesystem + Share still needs a run on the handset.
- **HQ's remaining levels** (after 1, 2, 4 which are in): suspended ceiling, cooker-hood bottom, tile top. Named,
  not started; none of them blocks the workshop.
- **DXF export**, **a client sheet with the 3D picture**, **the screen-04 contradiction**: named, not started.

## Open after build 125 (local, not shipped)

- **The splashback line is built and waiting.** It is in the tree, checked in six cameras, and not shipped: 1.0.198
  is what is live.
- **The Android save path.** Filesystem + Share still needs a run on the handset.

## Open after build 124

- **The splashback line.** Where the worktop meets the tiled splashback is still one flat value. Left out on
  purpose: a band there reads as a separated grey line, which is worse than no band.
- **The Android save path.** Filesystem + Share still needs a run on the handset.

## Open after build 123 (local build, NOT shipped)

- **SHIP FIRST.** Build 123 is the build to ship: white band gone, window framed, doorway a hole, window light out
  of the opening. Upload the changed files, let the workflow build Pages and the APK, then verify the live page's
  bundle name equals the bundle inside the APK and the versionName.
- **The two end panels beside the window** now read as a grey stripe, about 30 levels below the wall. Not settled.
- **Contact shading (REQ-121).** Not started tonight; the AO pass is the remaining route, with its cost measured.
- **The Android save path.** Filesystem + Share still needs a run on the handset.

## Open after build 122 (local build, not shipped)

- **Contact shading (REQ-121).** Still open after three reverted attempts. Remaining route is a real AO post pass
  with its frame cost measured at 720x1600 before anything ships.
- **The window light halo.** In the wall-0 view the plaster round the window blows to white. It is the RectAreaLight
  standing at the opening; a halo, not a hole. Not addressed yet.
- **The Android save path.** Filesystem + Share still needs a run on the handset.
- **Build 122 is local only.** No APK; the live site still serves 1.0.184. Nothing goes to him unless he writes.
- Closed by build 122: the window with no frame, the doorway drawn as a window (the pale slab in the corner view),
  a sky card visible from outside the room.

## Open after build 121 (local build, not shipped)

- **Contact shading (REQ-121).** Still open after three reverted attempts (VSM, a drawn strip, a second shadow
  light). Remaining route is a real AO post pass, with its frame cost measured at 720x1600 before anything ships.
- **The Android save path.** Filesystem + Share still needs a run on the handset. Never exercised on a device.
- **Build 121 is local only.** Committed locally, no APK, the live site still serves 1.0.184. Nothing goes to him
  unless he writes again; when he does, ship 121 and rebuild the APK so the live bundle and the APK stamp match.
- Closed by build 121: the white band above the uppers, the white strip beside the cooker, the two-burner cooker,
  the splashback stopping mid-wall.

## Open after build 120

- **The cooker is not a cooker.** He asked for four burners, a grate, an oven and handles, in those words. It draws
  two burners and nothing else.
- **Contact shading.** Still open after three attempts, all reverted.
- The wall face above the wall units still clips to white in the wall view; it is a lighting/finish problem, not a gap
  in the geometry.
- The Android save path still needs a device run.
## Open after build 119

- **Contact shading.** Still open after three attempts, all reverted. Remaining route is an AO pass with its frame
  cost measured before shipping.
- **The canvas does not fill the phone.** At 360x800 the 3D canvas is 360x462 CSS (58% of the screen height) and its
  buffer is 540x693 — a DPR cap of 1.5, not 2. Whether the canvas should take more height on a phone is a design
  decision that belongs to him.
- The wall preset still shows the of-white wall face clipping to white above the uppers, and the dark window frames
  read as cabinet frames from inside.
- The Android save path still needs a device run.
## Open after build 118

- **The wall preset is not yet a clean elevation.** Standing square on wall 3 the frame still shows: the of-white wall
  face clipping to pure white above the uppers (a white void with cabinets on it), the uppers drawn with dark door
  frames on a handleless kitchen, a white band between the uppers and the tiled backsplash, and the adjacent wall
  receding at the right edge. Each is its own defect and none is fixed.
- **Contact shading.** Still open after three attempts (VSM, a drawn strip, a second shadow-casting light), all
  reverted. Remaining route is a real AO pass with its frame cost measured before shipping.
- The Android save path still needs a device run.
## Open after build 116

- **Contact shading.** Every surface meets every other with no darkening, in the live view and the still alike. This
  is the single biggest thing between the current picture and a photo, and it has been deferred twice.
- The Android save path still needs a device run.
## Open after build 115

- The render's camera: a still from the corner preset is an odd picture. A print camera (3/4 at 1.6 m, 35 mm,
  aimed at the counter) belongs with the render.
- The Android save path (Filesystem + Share) needs a real device run.
## Open after build 114

- The 8 issues reported on the deployed default project do not reproduce: `checkProject` returns 0 for a blank
  project, the sample and all four templates. Need the reviewer's screenshot of the project that showed them.
- His own file has 7 real issues (corner overlaps, uppers crossing the window, a front split) — the messages are
  accurate but read like machine output; reword them.
- The selected unit in the 3D still reads as a bare wire box.
## Open after build 112

- The base run still does not draw the finish he chose: painting the unit boxes red proved the visible fronts come
  from another path (the polygons), so the colour the model holds never reaches them. Fix in 113.
- The floor colour is the app's own constant; there is no floor finish in the model. Catalogue in 113.
- From above: the window is still a flat rectangle.
- Render button (116) must save a file and be tested on his project at 390x844.
## Not fixed as of build 111 (found by five model reviews, 21 Dec night)

Ranked by what it costs him. None of these is in build 111.
1. **The plan's dimension chain is not readable at 390 px.** Five models independently misread the same numbers
   (1000 as 1060, 700 as 760, and the 20 mm filler as part of a neighbouring number) and concluded the chain does
   not add up. The chain does add up exactly, so this is a legibility defect, not an arithmetic one: bigger chain
   digits, and a leader for a 20 mm segment instead of a bare number.
2. **The elevation sheets (09/10)** carry no continuous horizontal chain across the whole run, no vertical chain for
   the counter, the base, the wall run and the opening, the head and base levels are not tied to a datum, and the
   sink and the cooker have no centre line. The section is squeezed into a corner of the sheet and the opening above
   the sink is a flat white rectangle with no frame or head.
3. **Export (11):** two JSON buttons with no visible difference, and DXF is not available but does not read as
   unavailable.
4. **Clipped text:** the settings panel (12) is cut under the nav bar, the units catalogue (04) is cut at the bottom.
5. **Materials (05):** the swatch and the label disagree, so a colour is picked on the wrong one.
6. **Plan (01):** the wall number badges 0–3 float outside the room.
7. The review pack was shot from source `e49a4b`; every screen has to be re-shot from the shipped build before a
   review of it means anything.

## Next: the quote (Main's order)

Started on branch `wip/price-quote`: `src/core/pricing.ts` with the price list he fills himself, a quote line per
unit from the design's own perimeter, and unpriced lines named rather than counted as zero. The first draft does not
compile yet (corner units have no `width`), so it is not merged. Then the settings screen and the one-page quote on
the existing PDF writer.

## The check this build earned (21 Dec 17:14)

Every defect he found in ten seconds tonight was invisible to a check of the thing we had just changed: the mirror
3D, the solid carcass sealing the shelves, the blue selection repaint. From here a glazed unit is exported and looked
at from outside with its light on before it is called done, and any change to how a unit is drawn is looked at with
the unit selected and not selected.

The GLB read-back is a permanent test now: opaque glass, a colourless frame or a dark LED each fail it.

## Owed

- Props inside the tower's bay: the app places units, not crockery. Left until he asks for the tower to look furnished
  in the app rather than in the render.
- Price and quote: the price list he fills himself, the line price per unit, the one-page quote on the existing PDF
  writer. This is the next build.

## Owed (21 Dec 17:02)

- The tower's sides and back are solid; his reference shows a glazed side too, and glass shelves.
- Price and quote is still owed and is the next build: the price list he fills himself, the line price per unit,
  and the one-page quote on the PDF writer that exists.

## Owed (21 Dec 16:54)

- The glazed upper's dark frame, glass and inner light are built and tested but have NOT been seen in a rendered
  frame yet. Next run: place a glazed upper in a fresh design, look at the 3D from the front, and only then call it
  done. The first attempt failed exactly this way — the parts sat inside the carcass depth and the carcass hid them.
- The sink standard should also be exported to the GLB and looked at, not only seen in the app's 3D.
- Price and quote is still owed and still the next build after these.

## Pipeline (21 Dec 15:03)

`npm run build` now refuses a checkout that still carries `kitchen-cad.zip` and prints the bundle name (REQ-090).
Still owed on the Actions side: `import.yml` must dispatch `build.yml` after it commits, because a push made with
GITHUB_TOKEN does not trigger another workflow — that is why the import commit never builds on its own.

## Views closed out (21 Dec 14:54)

Builds 91-93: direction note on every elevation sheet (at the top), wall numbers on the plan and the 3D, no handle
geometry, and the 3D un-mirrored so it is the plan itself (REQ-087, REQ-088, REQ-089).

## Views (21 Dec 14:45)

Build 92 fixes the mirror: the 3D is now the plan, not its reflection (REQ-089), on top of build 91's direction
note, wall numbers and handle removal (REQ-087, REQ-088).

## Views and hardware (21 Dec 14:37)

Done in build 91: the top view is shot from the plan's side, every elevation sheet says which wall it is and which
way he is facing, the 3D carries the four wall numbers, and no handle geometry is emitted (REQ-087, REQ-088).

## App — what the appliance bodies still do not carry (21 Dec 14:15)

Both items the render desk reported on 21 Dec are fixed in build 88: the older «حوض» now carries a bowl, a tap
and a real opening in the counter (REQ-082), and every appliance carries a body derived from its own dimensions
(REQ-083). What is left:

- A round washer door and a round oven window are vertical circles, and every part in the export is a prism (a
  plan polygon with a height range), so they are left out rather than faked as squares. Adding them needs a
  vertical disc primitive in the scene format, which is a format change and a version bump.
- A hob set into a worktop, as opposed to a freestanding cooker, has no cut-out of its own yet; only a sink cuts
  the counter. His kitchen has a freestanding cooker, so nothing is wrong in his file.

## App — the upper run's chain is not summed (21 Dec 13:54)

- The chain under an elevation closes on the wall length (REQ-077) for a layer that tiles the wall: his base run
  does. His upper run stands in two tiers (1500-2300 and 2300-2800), so its widths overlap in projection and are
  printed per unit, not summed. Dimensioning it as two chains, one per tier, is the correct drawing and needs a
  second strip above the ceiling; it changes the page height, so it is left for a build of its own.

# PENDING TASKS — رسام المطبخ (kitchen-cad)

What is not built, what is blocked, and on what. Newest state at the top; ids match `REQUIREMENTS_REGISTRY.md`.

## Render round 4 — first kitchen view (20 Dec 21:32)

- `hero_view` is the camera now: the room corner farthest from the kitchen, aimed at the kitchen's centroid, eye
  1600, 12 mm lens. His room: pos (180, 1942) looking at (1543, 1015). The reason it is a kitchen view and not a
  room view: measured on a 100 mm grid, no interior point of a 2400 x 2100 room is more than 700 mm from a
  cabinet. The example scene has 1400 mm, which is why it behaves differently.
- First usable frame: renders/his-kitchen_perspective.png. Two runs at a corner, worktops, wall units, window with
  sky behind it, floor at the bottom. No ceiling in frame.
- PROVED, next fix: the front prisms do not receive the cabinet material. Wall-unit fronts (colour #FFFDF6)
  render black; the carcass between them shows the correct tan. `cabinet_material()` itself returns the right
  colours (verified with a stand-in bpy: base linear (0.262,0.195,0.091) = #8C7A55, wall (1.0,0.982,0.922)).
  So the fault is in build_units passing/keeping `mat` for the front prism. Print the material name and the
  polygon for the first front of each unit to confirm, then fix.
- Open: ceiling out of frame; window is a thin strip; exposure/fill for the fronts once they are the right colour.
- Fixed earlier this round: the wall preset was overriding the painted wall with marble; materials.json pinned
  exposure 0.0; four tests were nested under `if __name__ == "__main__"` and never ran (19 now run).
- Panel: ChatGPT reviewed render_scene.py + test_geometry.py and gave 7 findings; the test-discovery one and the
  preset/material-override one were proved and fixed. Claude still refuses (free-plan limit, returns 21:10).

## Render round 3 — written, tested, waiting on a GitHub sign-in (20 Dec 20:26)

- In the working copy and committed locally, NOT pushed: appliances kept out of the hero frame (a fridge or a tall
  unit with any share > 2% costs the candidate), two runs required, floor between 3% and 40%, wall capped at 45%;
  a sky plane and a ground plane outside every window at 2.2 and 0.5 strength; every material now prints its
  resolved colour and every cabinet material prints its finish (or "(none in the scene)") and its default.
- Blocked on: the config-h saving browser, held by lease L-iwt7ttl6k2bruskoekifpek2cwbvcfs7 (another agent's
  reel publish). GitHub uploads need the signed-in profile; a non-saving browser keeps no login. Parent asked to
  be told; the fix is for the holder to release, then acquire with --save-cookies again.
- Open question the next log answers: the base units render near-black while the resolved default is #8C7A55.
  The worktop and splashback are #16130f by his own granite spec, so those two are meant to be dark; the cabinet
  fronts are the ones in doubt. MATERIal/CABINET lines in the run log will say which colour each surface got.

## Render pipeline (Blender on Actions) — state at 20 Dec 19:04

- Landed: the addon (both versions he sent) in the repo. render.yml and build.yml cannot arrive by the zip path
  (the repository token is refused for workflow files); they are edited through the web UI instead. render/,
  scenes/, assets/, README-render.md come by the import workflow as usual.
- My one addition to his render.yml: `contents: write` plus a "Publish the renders into the repo" step that
  commits renders/*.png and *_render.json back to main (rebase before push), because an artifact cannot be read
  without signing in. build.yml paths-ignore also carries `renders/**`.
- Green run, preview, scenes/example-scene.json, views perspective,pano,top: 3m55s, Blender 4.2.3 LTS, 32 samples.
  Images at https://raw.githubusercontent.com/lehstudio663/kitchen-studio/main/renders/example_*.png
- Defects found in that first look, in fix order:
  1. Perspective camera unusable: eye at (250,250) mm, 250 mm from two walls, frame filled by wall and worktop
     corner. `choose_camera`/`find_free_point` need a real standing distance and a view-quality check.
  2. Scene blown out: walls/ceiling/floor near-white, no falloff, no contact shadows. Ceiling area light is
     110 W/m2 x whole floor area with exposure 0, plus sky; too much for the room.
  3. Granite reads as gold glitter: noise scale 260 with a hard ramp to the fleck colour.
  4. Cabinet fronts render near-black while the addon's defaults are #8C7A55 (base) and #FFFDF6 (wall). Not yet
     instrumented: next step is to print the material colour each prism receives before calling it a bug.
  5. Appliances are boxes and the fridge face is a smooth gradient: the README's known limit, not a fix tonight.
- Not started: bathroom example scene, cream variant, GLB override (placeholder model to be generated, nothing
  downloaded), and judging the renders against the render desk's checklist.

## Build 82 — done (20 Dec): wall numbers are the file's own, and the plan marks each wall's start corner
- Panel of models, six jobs (parent's list, 20 Dec 18:10): dimensions and 2D drawing; openings against the polygon
  order; export and PDF/elevations; screen defects and dead buttons; 3D tab and render handoff; his working
  standards (8 cm plinth, 82 cm body, 3 cm marble, 50 cm gap, uppers 70/80, wall-mounted hood, no handles,
  shadow gap). Reachable tonight: ChatGPT, Groq. Blocked: Claude (free-plan limit), Gemini, Mistral, Perplexity.
- One sheet owed: model, finding, real defect or not, fixed in which build.

## Build 81 — runs that end in a curve (20 Dec)

- Done and tested: the radius on either end of a straight unit, the worktop following it, the fronts stopping at
  the tangent, the plan arc, the elevation band with its radius, the polygon in the 3D and the GLB, the UI field
  and the 0/100/150 presets, the square pin.
- Not done, and written here so it is not mistaken for done: a curved door front is not built (the leaves stay
  flat), and the checks still measure the nominal span of a rounded unit, which is what his own numbers are
  pinned to.
- Owed: panel round 3 on the curve, and the Claude retry after its reset.

## Blocked

- **REQ-031 — aluminium cutting list (قايمة التقطيع).** He said he will send his own prompt for the lengths
  list, and that it comes after the front work. Nothing is built and nothing is guessed: the list's rules
  (profile lengths, deductions, hardware counts) are his to state. Blocked on his prompt.
- **REQ-020 — his own six checks (Part C).** He runs them himself on his phone. Blocked on him.

## Not started

- **REQ-045 — the room shell (a room inside a room).** His reference render shows outer walls as well as the
  kitchen walls; the app models only the kitchen. Needs a `roomShell` on the project, an outer outline and its
  own dimensions on the plan, the outer walls and floor in `scene.json` and the GLB (`formatVersion` 1 → 2),
  and no change to the kitchen walls, the elevations or the checks. Lands after tonight's label work; it does
  not touch the unit, check, fill or elevation code.

- **REQ-032 — DXF export.** The model already has every number a DXF writer needs; the writer does not exist.
- **REQ-033 — Materials tab.** Colours and finishes; today the tab is a labelled placeholder. He deprioritised
  it when he decided the in-app look does not matter, but it is still on his list.
- **REQ-019 (rest) — frame colour, panel finish, wall/floor/ceiling finishes, room kind with a bathroom
  catalogue, half-height partition, hanging units.** The fronts half of Part B is done; the finish and room
  half is not.
- **The 3D phase spec he sent at 16:01 on 19 Dec.** Queued behind Part B by its own prerequisite line. Its
  full text needs recovering before it is registered as requirements.

## In progress

- **REQ-006 — per-drawer heights and positions.** Model fields exist (`drawerHeights`, `drawerAt`), there is no
  UI to edit them per drawer.
- **REQ-007 — corner units at angles other than 90° / 135°.** Reported as `BAD_CORNER_UNIT` rather than drawn
  wrong.
- **REQ-013 — tablet layout.** Implemented, never verified at tablet size. Needs one run on a tablet viewport.
- **REQ-018 — a numeral-system setting.** Western digits are used everywhere by default; the setting his spec
  asks for does not exist.
- **REQ-037 — tests first.** Tests accompany every change; strictly writing the test before the code is not yet
  the habit.

## Waiting for a decision

- **REQ-043 — the spacer's default width.** Main's relay said "2 cm" and then "200 mm". The code uses 20 mm;
  his confirmation settles it. The width is editable, so nothing is stuck either way.

## Housekeeping

- **His own kitchen still shows 7 issues.** They are his design, not the app's: wall 1 uppers 3100 in 3000
  (100 over), ترولي overlapping the 135 corner by 200, two upper overlaps with the L corner (380 and 100), and
  three wall units covering the window on wall 1. The app does not move his units. If he wants them gone he
  changes them himself, or says so and we ask him which way.
- **The span trace.** `checkProject` can log `SPAN_TRACE {...}` per raised issue: `KCAD_TRACE_SPANS=1` for node,
  `globalThis.__KCAD_TRACE__ = true` for the browser. Logging only, it changes no result, and it stays in the
  code so a disputed span can be read off instead of guessed at.

- `scene.json` is `formatVersion: 1`. Any change to its shape needs a version bump and a note in
  `MASTER_PROJECT_MEMORY.md`.
- The plan grows one dimension band per opening per wall; a wall with many openings pushes the drawing out.
  Worth revisiting when he draws a kitchen with four or five openings on one wall.

## Open, from the 20 Dec review
- [x] Claim (b) PROVED and fixed in build 74 (REQ-061): the fill's fixed 400 mm door bite replaced by the doorway zone plus the real swing polygon clipped into the strip, with three tests.
- [x] Claim (c) PROVED on his own file and fixed in build 73 (REQ-060): wall 2 printed free 600 while the fill refused there. The report now counts the corner, with two tests on his kitchen file.
- [x] Corner spacing at 390 px: «1000» and «4» touched by 0.7x5.0 px. Fixed in build 72 by widening the placement model's character estimate to 0.66 em (labelBox).
- [ ] **DXF export: no geometry leaves the app for a workshop or a CNC.** Named in the outside review of 126 as the
  biggest gap against a professional package. Not started; needs a decision on which entities (unit boxes, worktop
  outlines, opening voids) and on layers/naming before any code.
- [ ] **A client sheet with the 3D picture on it.** The PDF is plan + elevations only; the still (REQ-127) is saved
  as a picture and is not on any sheet yet.
- [ ] **The still's save path on Android is written but untested.** Build 126 hands the blob to `Filesystem.writeFile` (DOCUMENTS) and then opens the share sheet; neither has run on a phone. The owner's device test decides it, and until then the button must not be called working on Android. If the write fails, the label says so and the share sheet still opens.
- [ ] Gemini and ChatGPT review of the measurements and the 3D, same brief as Claude's, patches as plain-text diffs.
- [ ] Claude again for findings and diffs as plain text once its free limit resets (never upgrade it on the owner's behalf).
- [ ] Point numbers (water/gas/electric): the drawing still puts the anchor on the text baseline while `labelBox` models a centred box, so the two disagree — the same fault as REQ-059 but harmless so far because nothing draws a line through them. Fix it with a test that reads the emitted point group, not with a guess at the width.
- [ ] Panel, round 1 (state at 20 Dec 16:52): brief written at /downloads/up/panel-brief.txt; ChatGPT (free, config-c) accepted the brief and was still generating when the run ended, no answer yet; Gemini (free, config-c) answered that it could not fetch the repo or the live app and asked for the source pasted, and a 60k-character paste was refused by its composer (a smaller paste, or an uploaded file, is the next attempt); DeepSeek, Groq, Perplexity, Mistral and Claude-on-reset not yet approached. Both browser leases released; conversations persist in the accounts.
- [ ] Panel round 1 status (20 Dec 17:14): ChatGPT 4 proved and fixed (builds 75, 76); DeepSeek 2 proved and fixed (build 77), 1 disproved and recorded; Perplexity answered but its free tier put the detail behind an upgrade prompt and the visible output could not be extracted (it hinted at a "window-zone check failure" worth testing: the fill blocks `windowClearance`, default 0, while the check flags a 400 mm zone in front of a window); Mistral's composer is a ProseMirror region with no fillable ref, so it never saw the code; Gemini's composer refuses programmatic pastes and its file input is not exposed as a ref, so its upload route did not work; Groq and Claude-on-reset not approached. No round is clean.
- [ ] Window-zone hint (Perplexity, unproven): tested with a 900 mm window (sill 1500) on a 3000 wall, filling both the wall and the floor layer with the default clearance of 0. No UNIT_BLOCKS_WINDOW and no blocked-space disagreement came out of either fill, and the check's 400 mm zone only bites when a unit overlaps both the window's span and its height band, which the fill never produces. Recorded as unproven, not fixed. If a real case turns up (a tall unit hand-placed under a window), test it then.
- [ ] ChatGPT round 2 on the 3D and elevation files (elevationSvg.ts + ThreeView.tsx, pasted at 17:16): still generating when the run ended; collect it next run from its conversation history.
- [ ] Claude retried at 17:14: still on the free-plan usage limit (its upgrade dialog reappeared). Nothing upgraded. Try again after the reset.
- [ ] Groq, round 2 (console playground, free): reached and it answered, but its reply was cut off at its 2048-token cap mid-diff. Its one claim — that the run report should count a unit's footprint length instead of its nominal span — is DISPROVED: the nominal span is deliberate so a unit that runs past the wall end shows its overrun (the approved behaviour pinned by the 4436.4-on-4100 test), and the same condition is already reported as OUT_OF_WALL. Counting footprints there would hide a real overrun. A second Groq attempt should ask for one defect at a time to fit its cap.
- [ ] Round 2 state (20 Dec 17:32): ChatGPT gave two 3D defects, both proved and fixed (build 78); Groq partial and its claim disproved; Claude still on the free-plan limit; Mistral and Gemini still cannot be handed code; Perplexity gated. Round 2 is NOT clean.
- [ ] Render: read `front_diag` from the next `his-kitchen_render.json` and confirm the fronts are `cab-floor`/`cab-wall` in the image. If they are still black with a correct base colour and outward normals, the fault is the shading path, not the assignment.
- [ ] Render, after the fronts: the ceiling is out of frame in the perspective, the window is a thin strip, and its emission is cut. Then the ChatGPT findings not yet done (unchecked `find_free_point` fallback, one shared frame validator, splashback span merging, ceiling restore in try/finally, GLB cleanup on failure, `hex_to_linear` IndexError, unused `samples`).
- [ ] Glass fronts still sit inside the carcass (REQ-070 limit) — move them with the panel fronts before any kitchen uses glass.
- [x] Build 83: materials tab and design-only takeoff with CSV, REQ-071/072. Browser/mobile layout, model tests and simulated Android bridge pass.
- [ ] Workshop aluminium lengths and stock breakdown: wait for the owner's profile, joints, allowances and stock rules. Do not ship the design takeoff as a fabrication schedule. DXF remains outside build 83.
- [x] Build 84: distinguish the two materials sections and label the custom colour controls. Checked both cards at 390 px.
- [x] Build 85: replace blank appliance/cupboard boxes with schematic plan marks, preserving dimensions; checked the real project and a ten-appliance test plan at 390 px (REQ-073).
- [x] Build 86: mobile plan, elevation, 3D, exported GLB geometry and persistent controls for the sink/plinth; cabinet notes moved to elevation schedule.
- [ ] External legacy Blender workflow does not yet consume `baseDetails` or worktop holes from new scene JSON. This build does not change that render pipeline.
