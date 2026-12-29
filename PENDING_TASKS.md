## Open in build 275

- **A free-standing appliance column has no door leaf.** Its body and plinth are built for a free unit, but the leaf
  is drawn by the fronts block, which reads its frame off the wall: the same column is 3 parts on wall 0 and 1 part in
  the middle of the room. The water cooler is fixed (its parts are built in core off `unitFaceOf`); this is the same
  fault one layer up, and the fix is to give the fronts block the unit's own face instead of the wall's.
  Found on 274 by the free-unit check in `test/free-unit-parts.test.ts`.

## Open in build 263

- **A free-standing water cooler or appliance column draws as one empty box.** The parts are built only when the unit
  sits on a wall: on wall 0 `cool1` gives 7 parts and `col1` gives 6, but the same units set free in the middle of the
  room give 1 part each. A water cooler standing on its own is a real arrangement, and the app already supports free
  units (the trolley). Found by the verification desk on 263; not fixed yet — logged here, HK/HL came first.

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


