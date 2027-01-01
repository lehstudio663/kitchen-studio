## Open after 0120 (1 Jan 2027)

- **A corner's leaves still have no hinge side in the model.** `cornerFronts()` returns a side (which leg a leaf is on)
  and the model has no field for which edge it is hinged at, so every corner page stays «استرشادية — ناقص: جهة
  المفصلة» however much is filled in. The page is telling the truth; the model is what is short. Needs a field on the
  corner unit (per leaf), then `readiness.hingeGap` reads it instead of reporting it.
- **The leaf face is still a default presented as a choice.** `doorFace()` shows «بانل» for a unit whose `doorType` is
  undefined, and the elevation prints a panel leaf. Same family as the hinge side and the handle, not in tonight's
  three, and it would need its own field state before it can be counted.
- **`sheetPageTotal` still rebuilds the page list from its own conditions** instead of reading what `addPage` produced.
  Measured 66 against 64 real pages. The fix is a refactor (a registry filled inside `addPage`), not a number tweak.
- **The unit-sheet label that leaves its frame** (`unitDetailSvg.ts`) and **the depth column on the door schedule**
  (`doorScheduleSvg.ts`) are untouched: they came after the status line in the order.
- **The footer band grew from 17 mm to 25 mm** to hold the status row. Table pages are built to the old 162 mm box
  (`pageFill.ts`, `doorScheduleSvg.ts`) and are now fitted into 154 mm — they are width-bound on both fixtures, so no
  page changed scale in the suite, but the constants should be brought to 154 mm with a fresh look at the row counts.

## Open after build 281 — the legend, and the wall number

- **The legend explains 3 of ~10 symbols.** `legendSvg.ts` draws a base unit, a wall unit and an appliance; the plan
  also draws a window (three blue lines), a door (leaf + dashed swing), a sink bowl, a hob, a hood, a duct, a corner
  and a 20 mm filler, and none of them has a line. The approach that keeps the shapes identical: `planSvg` already
  emits its symbols as `<g data-kind="appliance-symbol|dedicated-sink|cabinet-fronts|drawer-plan-mark">`, and the
  plan's own symbol-box pass (planSvg ~line 639) already measures those groups. Take one representative group per
  kind from the plan of the open project, wrap it in `translate(...) scale(...)`, and print it in the legend — the
  legend then shows the drawing's own symbol, not a lookalike. Each row needs its number explained (the points row is
  the model: «م ميه · غ غاز · ك كهربا — الرقمين: من أول الحيطة / من آخرها»), and the sink/hob/hood rows must say
  whether the size printed on the plan is the cut-out or the clearance.
- **Rule 17 after that:** every symbol drawn on the plan has a row in the legend, computed from the model (appliance
  kinds present, corner units, openings, points) — not from a hand-written list. It will be red on any kitchen with a
  window or a sink until the legend is finished, and that red is correct.
- **The wall number is 0-based on the sheet, on purpose.** `elevationSvg.ts:1026` records why: «حيطة 0» is the window
  wall, the way the owner names it, and a facing line that said `wall + 1` once made one sheet print two numbers for
  one wall. Main asked for 1..4 as a display fix; it is a one-line change per site (sheet page label, index, facing
  line, the positions table's «الحيطة» column, and rule 15's expectation), but it is held until the owner says whether
  he numbers his walls from 0 or from 1 when he talks to the workshop.

## Open after build 280

- **The sheet's engineering page prints grey.** The page is a colour capture of the paper view now, but the fronts
  come back grey while two of them take the wood finish: the finish colours are not reaching every material in that
  mount. It is not the fixture (a project with wood doors and a marble top renders the same way), and waiting longer
  before the capture does not change it. One page of forty; cosmetic.

## Closed in build 279

- **Page 4 of the sheet is no longer an empty A4.** The engineering page is the 3D capture: white faces and one-pixel
  black edges, and at 3200 px across an A4 sheet a pixel is 0.09 mm, so the whole drawing was hairlines and the page
  read as blank paper. The frame now goes through an ink pass that thickens its own lines to a printable weight, and a
  capture that carries no ink at all is dropped rather than printed as an empty sheet. Held by
  `test/paper-ink.test.ts`; measured on the 40-page sheet, page 4's image went from hairlines to a drawing that reads
  at fit-page zoom.

## Closed in build 277

- **The free-unit fault is closed.** A free-standing unit is built from its own face: the water cooler's body, face and
  band, the appliance column's leaf, and the trolley's pull-out all come out free exactly as they do on a wall, and
  the leaf turns about its hinge in the swing view. Held by `test/free-unit-parts.test.ts` (three units, free against
  on a wall) and by the swing test beside it.

## Open in build 179

- **The zoom is per panel and resets when the wall changes.** Deliberate for now: a level that follows you across walls
  hides the fact that you zoomed. He may want it remembered; that is his call.

## Open in build 178

- **The leaf has no map and no normal.** It has a clear coat and a roughness that follows the gloss, which reads as
  lacquer but not as a surface. A real set (CC0) on the leaf and the worktop is the next step toward a photograph.
- **The sides still show at a few internal joints.** The neighbour test tolerates an 8 mm gap and 40 mm of overlap;
  a joint that misses it is painted as an exposed end. Visible in the red/green test frame.
- **Dimension text: closed in build 178.** Unit names shrink to their own body, the width line goes when they shrink,
  and a final pass drops any room label that lands on a dimension number. 0 overlaps measured in the browser. The 20 mm
  segments still print as bare «20» with a leader; that is the drawing saying the wall is 20 thick, not a collision.
- **Glass: closed in build 178.** Tinted, low roughness, strong reflection, LED visible through it.

## Open in build 177

- **The catalogue covers porcelain and marble; granite, stone and wood are still placeholders.** Their names have to
  come from him — the Egyptian market names he sells with — before they are worth listing.
- **The drawn surfaces are an approximation of the board, not a scan.** The name and the size are the maker's; the
  veins are generated. A client choosing off a screen is choosing a name, and the sample board decides the rest.
- **No texture images are shipped.** Deliberate: the KitchenDraw set is licensed to KitchenDraw. If he wants photo
  surfaces, they have to be licensed ones (CC0 or bought), and that is a decision for him.
- **Renaming exists in the data, not in the app.** `nameAr` is the field to change, but there is no screen to edit it
  yet — it is a code change until the rename UI exists.

## Open in build 176

- **Aluminium: bars, grip, the 1:2 section, and the cut list as its own page with panes (build 186).** Still missing
  from a workshop's set: the hardware schedule (hinges per leaf, runners per drawer, brackets) and the hinge/bracket
  positions on the elevation. Held on purpose until it is known whether he orders from cut lists and pricing — a
  table he never reads is a table that goes stale.
- **CLOSED — the 3D page has no dimensions (build 183).** His decision on 28 Dec: a sheet puts its measurements on
  the flat pages, the plan and the elevations; the 3D page is the picture the client is shown. The chains, their
  per-wall culling and the de-collision pass are out of `ThreeView.tsx`. `test/dimensions-live-in-flat-pages.test.ts`
  pins that every chain figure is printed on its wall's elevation and that the view builds no chain. Not re-openable
  by a camera or an offset: the page was the wrong place for a measurement.
- **The paper frame in the PDF is the last one the screen drew.** If he never opens the 3D tab in technical mode, the
  sheet has no engineering page rather than a wrong one — but the page is a screen frame, not a rendered sheet at
  2400 px like the plan and the elevations, so it prints softer than the rest.
  lines through it at low opacity rather than being clipped.
- **The PNG is the canvas at screen size** (720 x 946 on his phone), not a larger export.

## Open in build 175

- **The floor's thickness is one number, 20 mm.** A tile bed is 10-20 mm depending on the tile and the screed, and a
  threshold detail is its own drawing. One value, not a choice, and no threshold is modelled.
- **The trim has two finishes and three widths, and no profile.** Real trims are square, round or quadrant; this is a
  flat strip.
- **The tile warning names the numbers but does not take you to them.** Tapping the row opens the units tab, not the
  two colour and size controls it is about.
- **الرسم الهندسي (next item, owner's ask, ~4–6 h).** The drawings must read as an engineering drawing, not a
  white diagram: a grey shading mode over the same geometry (walls, units, worktop, floor) instead of flat white, and
  the dimension chains tuned against the reference sheet he judges by eye. It is 2–3 before/after rounds at the same
  camera, not one edit. Nothing here changes a measurement.
- **The elevation's opening zoom is per panel and is not remembered.** Leaving the الواجهات tab and coming back
  re-measures; a level chosen with + or − is not kept for the next wall or the next session.
- **The end cap has one size and follows the trim's colour only.** An 8 mm trim with a 12 mm cap would be wrong; the
  cap uses the trim's colour but its own fixed width.


- **The trolley's eye-level render is not shot yet (build 278).** The 3D now draws the appliance's own face as the box's
  front when the box is pulled out (test: `the trolley pulled out shows its appliance at eye level`), but the picture
  that proves it at eye level has to be taken in a room with floor in front of the pulled box: in `splash.kcad.json`
  the trolley sits 290 mm from the opposite wall, so nothing can stand in front of it. Open item, not a code fault.

## Check on the device, not in this box (30 Dec 2026)
- **The 3D page on the sheet: a picture or a black page?** In the harness WebGL is ANGLE SwiftShader (software), the
  off-screen paper view draws two frames and both are black, so the page is refused and the export carries 59 pages
  instead of 60. The guard is right; whether the page draws on a real GPU is only answerable on the phone.
- **Does the high-quality switch cost real time?** The floor Reflector is behind `settings.quality` (default
  `normal`). Measured here at p50 8.2 ms -> 17.4 ms, on a CPU rasteriser, which is not a phone's number.

## Guards still to wire into the in-app check list
- `src/export/pageGuards.ts` holds them, tested: `pageVerdict` (blank / black / ok), `frameStats`,
  `viewsMissingLabel`, `labelMismatch`. The frame guard already reads `pageVerdict`; the other three are not yet
  attached to `checkProject`, so they do not appear as lines on the pre-flight page.
