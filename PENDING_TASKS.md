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

- **The paper frame in the PDF is the last one the screen drew.** If he never opens the 3D tab in technical mode, the
  sheet has no engineering page rather than a wrong one — but the page is a screen frame, not a rendered sheet at
  2400 px like the plan and the elevations, so it prints softer than the rest.
- **The chains are drawn per wall, not as a ring.** From the corner camera the far wall's chain is in frame and the
  side walls' are above it; the drawing reads, but a real sheet puts the four chains around the plan.
- **No hidden-line removal.** Edges behind a white face still draw, so a carcass seen from outside shows the shelves'
  lines through it at low opacity rather than being clipped.
- **The PNG is the canvas at screen size** (720 x 946 on his phone), not a larger export.

## Open in build 175

- **The floor's thickness is one number, 20 mm.** A tile bed is 10-20 mm depending on the tile and the screed, and a
  threshold detail is its own drawing. One value, not a choice, and no threshold is modelled.
- **The trim has two finishes and three widths, and no profile.** Real trims are square, round or quadrant; this is a
  flat strip.
- **The tile warning names the numbers but does not take you to them.** Tapping the row opens the units tab, not the
  two colour and size controls it is about.
- **The end cap has one size and follows the trim's colour only.** An 8 mm trim with a 12 mm cap would be wrong; the
  cap uses the trim's colour but its own fixed width.


