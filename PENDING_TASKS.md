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


