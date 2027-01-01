## 0122 — 1 Jan 2027 (branch work/walls-220)
- **A wall is typed, not dragged.** The owner's voice note (1 Jan, 9:5xpm): «أحط نقطة… أكتب مقاس… وأحدد الجهة… وزاوية
  ٩٠… ما بتطلعش خط مستقيم تمام بيطلع الجنب بميل». The finger now only says where the corner is and which way the wall
  goes; the length comes from a keypad at the foot of the phone, in metres or centimetres, and the corner it makes is
  exactly 90.000°. `src/core/wallEntry.ts` holds the maths (integer-millimetre parsing, exact axis vectors, corner
  angle), `src/ui/drawActions.ts` the sequence, `src/ui/WallEntrySheet.tsx` the keypad.
- **A tap can no longer slant a wall.** `axisDegFrom` takes every tap to the nearest of the four exact axes, so the 8°
  window that let a 14° finger through is gone: on the old build the same three taps gave corners of 97.03° and 40.07°,
  on this one 90/90/90 and wall lengths 3000 · 2400 · 3000 · 2400 read back off the plan. A splayed wall is now a
  decision: type the angle.
- **Point, length, direction.** A tap with a length typed commits that wall in the tapped direction; a tap with nothing
  typed only picks the direction; the arrows and the angle field set it deliberately; «اقفل الأوضة» completes three
  square corners into a rectangle and makes it the room. The next wall defaults to a square turn from the one before.
- The panel sheet gets out of the way when drawing starts — it used to sit over the plan, so the second tap landed on
  the panel and the room never got past one corner.
- Tests: 997 pass, 0 fail. `test/wall-entry.test.ts` (15) fails on the pre-patch code.

## 0121 — 1 Jan 2027 (branch work/paper3)
- **The status line says two things, not one.** «قابلة للتنفيذ» claimed the design was right; the app only knows the
  values are all there. The line now states the DATA («القيم كاملة» / «ناقص: جهة المفصلة على ٧ وحدات») and the DESIGN
  («التصميم مطابق لقواعدك» / «٢ مخالفات تصميم: فاصل ٢ سم — W4-04 · خلوص جنب الشباك») from `preflight`, and a page is only
  «جاهزة للقص» when both are clean. On the owner's kitchen the plan reads «القيم كاملة · ٢ مخالفات تصميم» — which is the
  truth the old wording hid.
- The page-level violation list matches EVERY unit on the page, appliances included: rule 6 names the washing machine,
  and matching only cabinets dropped the one real defect in his kitchen from every page of the set.
- Tests: 932 pass, 0 fail.

## 0120 — 1 Jan 2027 (branch work/paper3)
- **Every page says whether it can be built from.** The set carried one fixed line on every page — «استرشادي — مش للقص
  ولا للتنفيذ» — so a wall whose values were all chosen read exactly like a wall with none chosen (owner, 1 Jan: «من ٣٦
  صفحة، ٢ بس قابلة للتنفيذ»). `src/core/readiness.ts` computes the status from the values a page prints: «قابلة للتنفيذ»
  when it has them all, «استرشادية — ناقص: جهة المفصلة على ٧ وحدات · نوع المقبض على ١٢ وحدة» when it does not. The page
  frame prints that line in its own footer row on every page, and the index prints the set's own count
  («من ٣٤ صفحة رسم: ٤ قابلة للتنفيذ · ٣٠ استرشادية»).
- **No default is printed as a choice.** The hinge select showed the drawing's own left/right alternation as the chosen
  side, and the handle select showed «من غير مقبض» for a unit nobody had chosen a handle for; both have a «مش متحدد»
  state now, saved with the project (`leafHinges` takes `null` for a leaf with no side).
- **The bar length is a field, not a constant.** `settings.barMm`; the cut list prints «فرض 6000 مم، مش أمر شراء» until
  it is his number, and a buildable cut-list page needs it.
- Tests: 932 pass, 0 fail. `test/readiness.test.ts` (8) fails on the pre-patch code.

## Build 277 — 29 Dec 2026, 10:55 (branch build/191, not merged)
- **A free-standing unit's leaf opens.** The plates were drawn closed on the unit's own face; they now turn about the
  hinge and pull like a wall unit's, using the free unit's own axes. Both frames are right-handed (along, into the
  room), so the hinge sign and the pull direction are the wall units' own — no second convention to drift.
- The free-unit fault is closed end to end and `PENDING_TASKS.md` says so.
- Tests: 562 pass, 0 fail.
## Build 276 — 29 Dec 2026, 10:24 (branch build/191, not merged)
- **A free-standing appliance column has its door back.** The fronts block reads its frame off a wall, so a column
  dragged into the middle of the room was a body with no leaf. Its fronts are drawn on the unit's own face now, and
  the three-unit check (trolley, cooler, column) is green — it was red on 275, and left red on purpose until this
  landed.
- Still open and logged: a free unit's leaf does not open in the swing view; the opening math is the wall's.
- Tests: 561 pass, 0 fail.
## Build 275 — 29 Dec 2026, 10:20 (branch build/191, not merged)
- **A free-standing water cooler is the same cooler.** Its parts — body, dark face, band — were built off the wall
  frame, so the same unit that was seven parts on wall 0 was one plain box in the middle of the room. The face frame
  now lives in core (`unitFaceOf`) and every part builder reads it, so a free unit gets its own parts.
- **The rule is a test, not a habit**: `test/free-unit-parts.test.ts` builds a cooler and a trolley on a wall and free
  in the middle of the room and compares the part counts. The appliance column is still short — its door leaf is drawn
  by the fronts block, which reads the wall — and it is logged in `PENDING_TASKS.md` rather than quietly passed.
- Tests: 561 pass, 0 fail.
## Build 274 — 29 Dec 2026, 10:12 (branch build/191, not merged)
- **«وحدة أدراج» is a unit of its own in the picker.** He asked for the drawer unit as a catalogue item, not as a
  drawer count typed onto a base cabinet: it is added as one whole unit — 600 wide, three drawers, no door leaf —
  and it arrives on the study's 400 mm box instead of the generic slide. The front heights are an equal split until
  he sets them, because no catalogue prints drawer-front heights and a number nobody published is a guess.
- Tests: 560 pass, 0 fail (one new, in `test/drawer-boxes.test.ts`).
## Build 273 — 29 Dec 2026, 09:37 (branch build/191, not merged)
- **The drawer box is a part, not a line.** The study's confirmed boxes are in the app: Blum TANDEMBOX Antaro M 350
  and M 400, the inner 500, and the 45 cm Egyptian slide, each with its own length, load, catalogue code and page.
  A drawer unit now names the box its drawers run on, and the hardware line orders that box — «صندوق درج تاندم أنتارو
  M 400 · BLUM-TB-M400 · تحميل ٣٠ كجم» — instead of the generic «مجرى درج». A unit that names no box keeps the
  generic line, so every file written before this reads exactly as it did.
- **A box longer than the unit's inside is refused.** The check compares the box's length plus its clearance with the
  unit's clear depth and names both numbers in the reason, so the fix is one number rather than a search.
- Tests: 559 pass, 0 fail (5 new, in `test/drawer-boxes.test.ts`).
## Build 272 — 29 Dec 2026, 09:24
- **One stone on the sheet.** The rising stone slab was drawn with a colour written into the code — fill `#e6e0d4`,
  edge `#928878` — while the marble under it was `#CDBF9F` from a second constant in the same file, and neither was
  the stone the project had picked. The workshop was reading two different stones on one sheet. The rising slab now
  takes the worktop's own class, and that class carries `fin.worktop.colour`, so there is one stone and it follows
  the finish. The 3D was already right (`#EFEAE1`); the sheet now says the same number.
- **The sheet and the 3D close on the same height.** The sheet started the rising stone on the worktop's face (930)
  while the 3D stands it on the upstand (1028): the «بازة» was drawn twice on the sheet and once in the model. Both
  now use the same formula — worktop top + the 100 mm upstand, 2 mm bedded in.
- Locked by a test that reads the elevation's own `stone-splash` rect: its class is `work`, its height equals the
  scene polygon's height, and no hardcoded stone colour survives on the sheet.
- Tests: 554 pass, 0 fail.
## Build 271 — 29 Dec 2026, 09:03
- **The stone that runs up the wall is the slab's own stone.** The upstand and «رخام طالع على الحيطة» took the
  worktop's colour and nothing else — flat, roughness 0.9, no veins and no polish — so a marble top stood beside a
  grey board in the same frame. They now wear the slab's map, clear coat, sheen and stone relief off the same
  numbers, so the two cannot drift apart again.
- **The stone splash can be seen at all.** It and the tile band both ended on the wall's own face, so they shared
  one plane and the tiles won the depth test: the stone ran up the wall in the drawing and never once in the
  picture. The stone now stands 2 mm proud of the tiles.
- **The mechanism picker shows the mechanism.** The closed list cut «تصميمي: قلاب بمسند» down to «تصميمي: …», so the
  one word that says which mechanism is fitted was the word that disappeared. Every label now starts with the
  mechanism's own name («قلاب بمسند — تصميمي», «قلاب HK — JT217», «قلاب HL — JT216»). A native select can only cut
  at the end, so the name was moved to the start rather than a custom listbox being built for it.
- Tests: 553 pass, 0 fail.
## Build 270 — 29 Dec 2026, 08:49
- **Nothing is taken off his list.** The generic bi-fold stays in the mechanism picker and now says what it is on its
  own line: «قلاب bi-fold قديم — JT26 (٦٠٠–١٠٠٠ مم)», so it reads as the older mechanism beside HK and HL rather than
  disappearing. HK stays available at every width and refuses below 450 mm with a real reason, naming HL as the one
  that covers that width.
- Tests: 553 pass, 0 fail.
## Build 269 — 29 Dec 2026, 08:48
- **A bi-fold flap is not "too wide".** The width check added every leaf's width and compared the total with the
  opening. A bi-fold flap is an upper and a lower leaf, each the full front, one above the other, so 396 + 396 read as
  792 against a 396 opening and **every** flap on HK, HL and the generic bi-fold was refused with «الواجهة مش مظبوطة».
  Leaves that share a width are counted once now; leaves side by side still each add their own. On the desk's own file
  (30 units) an HL flap on the 400 unit goes from one false error to none, and the 48-unit expanded kitchen stays at
  zero problems.
- The front messages are Arabic. They read «الضلف بعرض … والفتحة …» where they used to say `leaves … opening …`
  inside an Arabic sentence.
- Still honest about the other two: on a 400 unit HK and the generic bi-fold now refuse for a real reason (HK is
  450–1000, JT26 is 600–1000), not because of the sum. Whether the generic bi-fold should stay in the picker at all
  now that HK and HL are there is his call.
- Tests: 553 pass, 0 fail (new: an HK, an HL and a bi-fold flap that fills its opening report no front problem).
## Build 268 — 29 Dec 2026, 08:43
- **The overlapping labels were buttons spilling out of a fixed height, not a label spacing problem.** `.btn` and
  `.btn.sm` were `height: 34/44px`, so a long label («ضيف بوكس علوي (١٨ سم)») wrapped and its second and third lines
  were drawn outside the button's box, over the label below it. Both are `min-height` now and grow to fit their words.
  A select's long option text was the other half: it overflowed its 127 mm-wide box into the neighbouring column, and
  is now clipped with an ellipsis inside the box.
- The three wall toggles (display row, niche, top box) and the two fridge toggles sit one per row in a 360 dp card
  (`.grid1`), so each keeps its words on one or two lines instead of five.
- Seen, not just built: at 360 dp and at 1200 px the card reads «نوع الدرف» above its select, «الميكانيزم» above its
  select, the flap line under them, and nothing overlaps anything.
- Tests: 552 pass, 0 fail.
## Build 267 — 29 Dec 2026, 08:34
- The mechanism label is «الميكانيزم», not «طريقة تعليق القلاب»: the longer line wrapped and sat on the select in the
  narrow card. Seen on the card, not just in the code.
- Open, not mine: at a 300 px sidebar the card's own labels crowd the control above them («نوع الدرف» over «زجاج»,
  «سم» over «الميكانيزم»). It is the narrow-desktop layout, and it was there before this change; on the phone the card
  is wider. Logged, not fixed.
- Tests: 552 pass, 0 fail.
## Build 266 — 29 Dec 2026, 08:32
- **The flap's line sits across the card, and its area is the face that is made.** The advice line was a block inside
  the card's two-column layout, so it squeezed into one column and read over the mechanism list. It now spans the card,
  and the area comes from the leaves the unit actually gets (`frontsOf`), not from the unit's outside height.
- Checked by eye: the card for a 400 flap reads HL (JT216), 380–600, 2–11 kg, 0.32 m², with the one-tap button; a 700
  flap reads HK (JT217), 450–1000 (and the size field's 300–1000), 0.30 m²; a 300 flap says no mechanism covers it.
- Tests: 552 pass, 0 fail.
## Build 265 — 29 Dec 2026, 08:28
- **The flap tells him which mechanism it hangs on, and how big it is.** The unit card now carries one line under the
  mechanism list: the mechanism the study's rule picks for that unit's own width, its catalogue code, its range, its
  leaf weight, and the flap's face area in m². When the mechanism he picked is not the one the width earns, one tap on
  «استخدم الميكانيزم اللي على المقاس» sets it. Nothing changes on its own.
- **HK's check range is 450–1000, not 300–1000.** The study prints 300–1000 in its size field but 45–100 cm in the
  usage sentence. The check takes the narrower number: a mechanism sold for a range that reaches the workshop is a
  wrong part sold, and a clear refusal is cheaper than a wrong accept. The message prints both numbers, so the
  conflict in the study is his to see.
- Tests: 552 pass, 0 fail (new: 450 is refused for HK with both numbers in the message, and the card line's mechanism
  and area for a 900 flap, a 500 flap and a 250 one).
## Build 263 — 29 Dec 2026, 08:05
- **The appliance column is stacked, not an empty box.** `applianceKind: 'column'` drew nothing at all — the unit was a
  carcass with no parts, which the verification desk saw as «١ جزء». It now carries his own order from the reference
  photos: a 300 drawer bank at the floor, a 600 oven with its handle, a 450 microwave, and the door above them to the
  top of the unit. Five parts, each at a stated height, asserted in a test.
- Honest: the stack is proven by the test and by the parts' heights, **not yet by a render** — the camera in my shots
  kept landing inside a wall or above the room, so the column is not in a picture yet. Open until it is.
- Tests: 544 pass, 0 fail.
## Build 262 — 29 Dec 2026, 08:00
- **One answer for «does this unit have a front».** `frontsAreDrawn(u)` in `fronts2` is now read by the 3D, the
  elevation and the cut list together. Before, the 3D dropped the leaves of a niche or an open basket column and the
  cut list still cut two full leaves — the workshop cut a door that is not on the drawing. On the expanded kitchen he
  sent: a niche unit and an open basket column now contribute nothing to the cut, and the pieces drop by exactly the
  eight leaf-rows those two leaves were adding.
- **The water cooler is drawn as a cooler**: a dark dispenser recess, two taps, a drip tray and a vent at the bottom —
  six parts, where it was one grey box.
- Tests: 543 pass, 0 fail (new: an open bay is cut for nothing, whether it is a niche, an open basket column or an open
  shelf column; and a cooler has its recess, two taps, tray and vent).
## Build 261 — 29 Dec 2026, 07:47
- **«رخام طالع على الحيطة» — stone up the wall.** A base unit can carry stone all the way up: from the worktop's
  upstand to the underside of the wall cabinets above it, or to the ceiling where there are none. It is the worktop's
  own material, drawn in the 3D and on the elevation (`data-kind="stone-splash"`), switched per unit in the panel.
- Honest: tested (the splash stops under the wall cabinet, not at the ceiling) but **not yet seen in a render** — the
  camera in the last shot was inside the wall. Open until a picture shows it.
- Tests: 541 pass, 0 fail.
## Build 259 — 29 Dec 2026, 07:43
- **The door above an integrated fridge hangs on a cabinet.** It was a 20 mm plate standing on the unit's front edge with
  nothing behind it, so the render showed a board floating off the top of the run — his eye caught it at once. The
  cabinet above the fridge is drawn full depth with its door on the face, 400 mm to the ceiling.
- Tests: 539 pass, 0 fail (the door hangs on the cabinet, and the cabinet is there).
## Build 258 — 29 Dec 2026, 07:40
- **An integrated fridge can be switched on in the app.** The grille and the small door above it were drawn in the 3D
  since the geometry went in, but nothing in the panel set them: a fridge that cooks in a closed box, or a hole above
  it, was the only thing you could build. A tall unit now carries two buttons — «شبكة تهوية فوق التلاجة» and «ضلفة فوق
  التلاجة» — and both are drawn from the unit's own top: the grille is a 100 mm band, the door stands ON the unit.
- Tests: 539 pass, 0 fail (new: a fridge draws the grille band and the door above it at the unit's own top).
## Build 257 — 29 Dec 2026, 07:36
- **An appliance niche in a tall column.** The open bay existed for wall units only, so a built-in oven or microwave
  had no way to sit IN a hole with a lip. A non-wall unit with `niche` now gets a dark interior and a **20 mm reveal**
  round the opening — four lips, top and bottom and each side — and no leaf is drawn over it. The elevation draws the
  opening too (`data-kind="niche-opening"`), so the sheet and the render agree.
- Also: `window.__three.meshInfo(name)` prints what a named mesh's material actually is at the GPU. The display row's
  glass is confirmed correct there (colour 151b1f, opacity 0.88) and unchanged after a frame — so the pale pane in
  the render is the glass reflecting the room, not a material being overwritten. Still open.
- Tests: 538 pass, 0 fail (new: four reveal lips, a dark interior, no leaf over the bay, and the opening on the sheet).
## Build 256 — 29 Dec 2026, 07:28
- **Every cut-list row says which units its pieces go to.** Identical sizes are one row — a workshop orders «18 قائمة
  736» — but the row named only the first unit, so three cabinets with the same door looked like three cabinets nobody
  cuts. Each row now carries the unit names under its size, and the check that matches a unit's name against a row
  finds all of them.
- Tests: 537 pass, 0 fail (new: two units with the same door are both named on the one row).
## Build 255 — 29 Dec 2026, 07:25
- **The 2 mm chamfer is pulled back out.** It made the fault worse, not better: the upstand's edge went from 17 dashes
  to 33. The edge was never the problem — a sub-pixel line with MSAA off at dpr 2 is, and no shape fixes sampling.
- **Antialiasing on the capture path only.** `?aa=1` forces `antialias: true` in the renderer; the phone keeps
  `dpr < 2`. The sheets and the screenshots get clean edges, and the live app pays nothing for them.
- **The detail title states the size it drew.** It printed the unit's name, so a cabinet called «علوي زجاج ٦٠٠» that
  is 360 wide went to the workshop with «٦٠٠» in the title and 360 on the drawing. The title now carries
  `(360×800)` from the same numbers the drawing uses.
- **Shelves follow the unit's own count.** A glazed column with five shelves is five at its spacing, not a board every
  400 whatever the cabinet's height; with no count given, the 400 spacing stands.
- Tests: 536 pass, 0 fail.
## Build 254 — 29 Dec 2026, 07:21
- **The cut list decides by category, not by name.** A unit was skipped when its NAME read as an appliance, so a base
  called «قاعدة تحت الشباك» or a wall called «علوي قلاب» stood on the drawing with its doors and had no rows on the
  sheet the workshop cuts from. A cabinet is cut whatever it is called; an appliance is skipped whatever it is called
  (`u.category === 'appliance'`). His own file is unchanged: the only units it skips are the five real appliances.
- Tests: 536 pass, 0 fail (new: a base named after the window and a wall named «علوي قلاب» both reach the list, and an
  appliance does not).
## Build 253 — 29 Dec 2026, 07:19
- **The detail page draws a glazed leaf as glass.** `unitDetailSvg` had no glass in it at all: every front came out as a
  plain leaf in the cabinet's own colour, so the page titled «علوي زجاج» went to the bench as a painted door — no
  frame, no pane, no sheen, and nothing in the section either. A glazed leaf now carries a frame round the pane, the
  pane in its own tint with the diagonal a draughtsman uses for glass, and its size labelled «… زجاج»; the section
  carries the 4 mm glass at the face and the words «زجاج ٤ مم».
- **A glazed cabinet starts with one shelf.** It defaulted to zero, so a display row was a glass box with nothing in it.
  The shelf count is now at least one whenever the unit has a glass front, and the section prints its height.
- Tests: 535 pass, 0 fail (new: a glazed unit's detail has the pane, the word, the section glass and exactly one shelf).
## Build 252 — 29 Dec 2026, 07:14
- **A 2 mm chamfer on the upstand's edge.** The top edge that faces the room broke into a dashed white line — 17 dashes,
  right behind the tap — because the frame has no samples to give a square edge with MSAA off at dpr 2. A stone
  upstand is eased at the top in the workshop, so this is the real detail and not a rendering trick: the body runs the
  full 20 mm and stops 2 mm short of the top, and a 2 mm band set back 2 mm takes the last 2 mm. Two prisms, no new
  primitive. A test asserts both parts and the 2 mm setback.
- **The display row's frame and glass are being darkened** — the frame is matt anodised black and the pane smoked
  instead of the pale glass a door uses. NOT CONFIRMED in the render yet: the row still reads light grey in the
  07:11 render, so this is an open fault, not a fix. Written down so it is not lost.
- Tests: 534 pass, 0 fail.
## Build 251 — 29 Dec 2026, 07:09
- **The display row is a glazed cabinet, not a solid band.** A black aluminium frame as a section — a 40 mm post at each
  end, a 40 mm rail top and bottom — round a dark glass face, a pale bay behind it and one glass shelf. It was one
  solid block with an LED under it, and a solid block is a painted strip: nothing in it said glass.
- **It is on the sheet as well as in the 3D.** The elevation drew the cabinet and never the row standing on it, so the
  workshop would have built the cabinet and not seen the glazed row. `data-kind="display-row"`, `display-glass`,
  `display-shelf` and `top-box` are on the wall now.
- Tests: 534 pass, 0 fail (one new: the row is four frame members, a pane between the rails, a shelf and a bay, all
  380 tall on the cabinet's top; and the elevation carries the row, its glass, its shelf and the box).
## Build 250 — 29 Dec 2026, 06:57
- **The bowl is steel with a gradient, not a flat plate.** Mid grey at metalness 0.72, so the reflection shades it dark at
  the sides and light in the middle — a light flat grey read as plastic and a dark mirror read as a black hole. No fill
  light was added: the gradient comes from the material, which costs nothing on his phone.
- Tests: 533 pass, 0 fail.
## Build 249 — 29 Dec 2026, 06:55
- **The worktop is a closed body.** The slab was extruded with a bevel, and a bevel tapers the top and bottom faces
  inwards: two surfaces that should meet left a wedge between them, and at a free-standing top's corner the wedge went
  through and the background showed. It is a plain prism from z0 to z1 now — no slot, and exactly the stone's thickness,
  because the bevel was also adding twice its own thickness to the slab.
- Tests: 533 pass, 0 fail.
## Build 248 — 29 Dec 2026, 06:53
- **The tap's bend is continuous on the horizontal run too.** Each disc in the chain is as tall as the tube is wide
  (22 mm) instead of 6, so the discs overlap wherever the curve moves sideways — a short disc leaves a slot on the top
  of the bend and the pipe read as a flat strip there. Radius 11 mm, so it reads at the size of the bowl.
- Tests: 533 pass, 0 fail.
## Build 247 — 29 Dec 2026, 06:51
- **The tap is a pipe, not a comb.** The bend is a chain of thin prisms — one disc every 4 mm along the curve, 6 mm tall,
  one radius — so it reads as a continuous tube. Ten thick slices read as a comb; sixty thin ones read as a pipe, and
  they need no new primitive: they go through the same transform as the rest of the scene.
- The two attempts at a real swept tube (a `tubes` array with TubeGeometry) are recorded in the changelog above: the
  first was deleted by the scene's mesh clean-up (it did not know the tube ids), the second drew in the wrong place
  because the path was assumed to run along -z whatever the wall's direction. The prism chain avoids both.
- Tests: 533 pass, 0 fail.
## Build 246 — 29 Dec 2026, 06:40
- **The spout ends inside the bowl.** It stopped one radius in front of the post — behind the bowl's own back edge —
  so the water would have landed on the stone. The tap now rises 250, bends forward in the vertical plane, runs over
  the bowl and drops a third of the way into it, and a test holds the spout's centre inside the worktop's cut-out.
- **The bowl reads as steel, not a black pit.** The basin and the rim were dark and mirror-like, so the bowl came out
  almost black and the rim painted a blue reflection along the counter. Both are a lighter grey at half the metalness.
- The bend is sliced into overlapping discs of one radius — not squares, which read as a stack of coins. It is still a
  stepped bend: the scene's only primitive is a prism, and a real swept tube needs its own primitive. I built one
  (a `tubes` array with a TubeGeometry in the view and the GLB), it rendered in the wrong place, and I took it out
  rather than ship a tap that is a ball on the wall. That work is next.
- Tests: 533 pass, 0 fail.
## Build 245 — 29 Dec 2026, 06:22
- **The tap is a tube, not a stack of coins.** Ten separate blocks butting each other read as coins; the bend is now
  twenty-six segments, each stretched past its neighbours inside the bend and thinner than its step, so the outline is
  a curve.
- **The stainless is the hero.** The water was a turquoise slab filling the bowl and the eye read a swimming pool. It
  is a thin, calm, matt layer at the bottom of the bowl now, and the basin's grey steel carries the sink.
- **The pale band across the front is gone.** A sink unit's strip and doors are leaves, and they were drawn without a
  colour — so they came out in the carcass's pale tone and a light strip ran under the stone.
- Tests: 533 pass, 0 fail.
## Build 244 — 29 Dec 2026, 06:19
- **The sink is a bowl, not a flat board.** The carcass was one solid box from the floor to the top, so the cabinet's
  own top face closed the opening in the worktop: looking down, the sink was a pale board inside a dark rim. A sink
  unit's body is now solid only up to the bowl's floor and a ring of four boards above it, round the opening — the
  bowl has depth, its sides are the dark steel they are rolled from, and the water sits in the bottom of it instead of
  lying across the whole cavity.
- **The tap is a gooseneck.** Its arc was laid out in plan — every segment at one height, each a step sideways — so the
  tap came out as an L: a post with a horizontal arm. The arc is drawn in a vertical plane now, ten segments rising and
  bending over the bowl, with the spout dropping into it.
- Tests: 533 pass, 0 fail (the scene test now reads a sink unit's height as the span of its boxes).
## Build 243 — 29 Dec 2026, 05:46
- **The panel thickness belongs to the unit.** `panelThickness` is a field on the unit now, default 18, and the section
  reads it for both the board and the back — so a 25 mm box prints 25 mm, instead of a constant on the sheet that no
  unit could change. A test builds the same unit at 25 and holds the section to it.
- **The section says how thick the board is**: «سمك البانل ١٨ مم» on the top board. The two boards were drawn but no
  number was ever printed for them.
- **The hinge label states the hinge's own height** above the floor, not the 100 mm standard it was placed at.
- **The colour code stops reversing.** «#A0A6AA» printed «AA0A6#»: in a right-to-left line the bidi algorithm took the
  leading hash for a neutral and moved it to the end. The code is isolated (U+2066 … U+2069) and keeps its own order.
- Tests: 533 pass, 0 fail (three new).
## Build 242 — 29 Dec 2026, 05:43
- **The index is a page like the others.** It declared its scale but was handed to the PDF without its page size, so
  it printed on a default A4 sheet and its second line ran off the right-hand edge.
- **The points schedule declares its scale** too.
- **The section's labels stay on the paper.** «سوكلو ٦٥» was written to the right of the section and came out as
  «لو», and «مفصلة ١٠٠ مم» sat on top of the shelf column; both are inside the drawing now.
- The index count is guarded by a test: a range covers at least two pages, so a «(٠)» on the contents page can only
  be a broken count.
- Tests: 531 pass, 0 fail.
## Build 241 — 29 Dec 2026, 05:41
- **The section is a carcass, not an empty rectangle.** It carries the boards and the fittings a bench needs:
  - the **panel thickness** (18 mm) as the top and bottom boards, drawn to scale;
  - the **back** (18 mm) on the wall side, named on the section;
  - **every shelf at the height it is fitted at**, one line each, numbered and dimensioned («رف ١ — ٤٥٠»), spaced
    evenly in the clear opening between the bottom board and the top one;
  - the **hinges**, at the cup position 100 mm from each end of the leaf, marked on the face edge and named in mm.
- The 100 mm is the workshop's own cup position, not a measured value: the model records which side a leaf is hinged
  on, never the height of the cup, so the sheet states the standard it is drawn at and says so in the code.
- Tests: 530 pass, 0 fail (one new: one shelf height per shelf, all inside the clear opening and in order, a board per
  board drawn, two hinges 100 mm from the leaf's ends).
## Build 240 — 29 Dec 2026, 05:38
- **The L corner shows its two leaves.** `cornerFronts()` gives every leaf the same `along` (the 3 mm gap) because on
  the corner they hang on two different legs; flattened onto the detail's face that put both on the same x and the
  sheet showed one door. The second leaf is placed after the first now: 397 + 397 across the 1000 face.
- **The index is written from the pages that exist.** It was a second hand-written list, and it drifted: it said
  «٨ موقع كل وحدة» when thirty detail pages had already taken that page to 40, and its order did not match the pages'
  order. Every page now carries a label as it is made, the numbers are the pages' own numbers, and a run of identical
  pages prints as a range («٧–٣٦ · تفصيل وحدة (٣٠)»).
- **The separators are one page.** Seven 20 mm boards had seven detail sheets of their own, each a 3000-unit page
  around a board. One page lists them: wall, place on it, thickness, height and depth.
- **The positions table is two blocks on one sheet**, each with its own header row and columns as wide as their
  longest entry, so the page is close to A4 instead of a three-metre strip.
- Tests: 529 pass, 0 fail (6 new: the two leaves of an L corner take two x, the separators are one page and no detail,
  the index numbers are the page numbers, a run prints as a range, the table has two header rows).
## Build 239 — 29 Dec 2026, 05:28
- **The clipped title, fixed once for every page.** The headings were drawn `text-anchor="end"` with
  `direction="rtl"`, and in RTL "end" is the LEFT edge of the text: every right-hand heading was thrown off the
  page to the right and cut. One rule now — an RTL line that must end at the page edge is anchored `start`, so its
  right edge sits on the margin. 23 headings across the index, the door schedule, the points schedule, the free
  units page and all the unit details.
- **The sink unit's doors are back inside the face.** The detail stacked the fronts one after another instead of
  putting each at its own offset, so a sink unit's two 397×614 doors were drawn to the right of the 800 face, inside
  the section and off the sheet. Each front is drawn at the x the unit gives it.
- **New page: موقع كل وحدة.** Every cabinet on one page — the wall, the layer, the distance from each end of the
  wall, the width, the height and the height off the floor, one row per leg of a corner. A free-standing body is
  listed with no wall and no distances rather than an invented one.
- The door schedule declares its scale and its columns are further apart.
- Tests: 523 pass, 0 fail (5 new: every front sits at its own offset and stays inside the face, a sink's doors hang
  under its strip, every unit has a position row, a corner is two rows on two walls, a free body has no wall).
## Build 238 — 29 Dec 2026, 05:17
- **P0 — the PDF no longer contradicts itself.**
  1. **A corner is detailed with its own leaves.** The detail read `frontsOf()`, which answers an empty list for a
     corner, so it split the leg in two and printed two 448×736 doors on a 135° corner whose one door is 418×814 —
     against the cut list, the door schedule, the elevation and the 3D in the same file. It reads `cornerFronts()` now,
     the one place that knows a corner's leaves, and a test holds the detail and the cut list to the same numbers.
  2. **Every front takes its own place across the face.** `x` was multiplied by zero, so all the leaves of a unit drew
     on one point: a 600 unit with two doors showed one 298 door and half a blank unit, and a sink unit showed one 397
     door instead of two.
  3. **The door schedule asks for no doors on an appliance.** A cooker, a hood, a fridge and a washer were each listed
     with two doors; the cut list had refused them since build 191 with `!isSinkUnit && applianceKindOf`, and the
     schedule now uses the same rule.
- **P1 — the pages are no longer cut off.** The index and the unit detail declare `data-scale` and print their own
  scale, so the PDF sizes the page to the drawing instead of falling back to a default and slicing the title; and the
  door schedule is wider, with its hinge and handle columns far enough apart to read as two.
- Tests: 518 pass, 0 fail (5 new: the corner's leaves match the cut list, every front has its own x, the detail states
  its scale, an appliance has no rows in the schedule).
## Build 237 — 29 Dec 2026, 04:23
- **The free-unit sheet declares and prints its scale.** It had none, so the PDF fell back to a default page whose
  proportions did not match the drawing's and the title was cut off the right-hand edge, the date with it. It now
  states `data-scale`, its width in millimetres, and prints «مقياس الوحدات الحرة: 1:20» like every other page.
- Tests: 514 pass, 0 fail.
## Build 236 — 29 Dec 2026, 04:22
- **The points schedule.** `src/render2d/pointsScheduleSvg.ts`: every water, gas and electric point with its wall, its
  distance from each end of that wall and its height above the floor — one page for the electrician and the plumber
  instead of measuring off a drawing at 1:50. In the PDF and in the index.
- Tests: 513 pass, 0 fail (2 new).
## Build 235 — 29 Dec 2026, 04:20
- **The door schedule.** `src/render2d/doorScheduleSvg.ts`: every leaf and drawer front in the kitchen, one row each —
  the unit, its position on the unit, the size, the face (بانل/زجاج), which side it is hinged on, and the handle it
  carries. A corner's leaves are listed by their own side. Added to the PDF and to the index. The cut list says how many
  bars; this says which leaf each one belongs to.
- Tests: 511 pass, 0 fail (3 new: every leaf has a row with a size and a handle; the handle column follows the unit;
  a kitchen with no fronts has no schedule).
## Build 234 — 29 Dec 2026, 04:18
- **Every unit gets a detail page.** `src/render2d/unitDetailSvg.ts`: the unit's **face** with every front drawn at its
  own size and height, its **section** through the depth with the plinth under it, and the numbers a bench needs —
  width, height, depth, plinth, and each front's size and where it starts. It reads the same model the elevation and the
  cut list read, so the three cannot disagree. Added to the PDF, one page per unit, and counted in the index.
- Tests: 508 pass, 0 fail (new: a detail draws face + section + fronts; every unit in his kitchen can be detailed;
  an unknown unit has none).
## Build 233 — 29 Dec 2026, 04:17
- **The sheet has an index.** A contents page at the front, written from the pages that were actually made: the plan,
  the free units when there are any, one line per wall elevation, and the cut list's pages with their count. A workshop
  holding twelve pages needs to know which page is the wall it is standing at.
- Tests: 505 pass, 0 fail.
## Build 232 — 29 Dec 2026, 04:15
- **The sheet and the drawing now agree on every profile.** The corner branch in the cut list `continue`d past the
  profile block, so five profiles were drawn in the 3D and never appeared on the sheet; and a glass leaf's profile was
  cut but not drawn. Both fixed: the corner's leaves are cut, and a glass leaf carries its profile in the 3D too.
- **The room's size is printed the right way round.** The title block wrote the two walls in the wrong order on every
  sheet — «٣٠٠٠×٣٦٠٠» on a ٣٦٠٠×٣٠٠٠ room. It now prints the room's own longer-then-shorter, and `bidi()` isolates
  Arabic-Indic digit runs (with the × and separators between them) as well as Latin ones, so a size cannot reorder.
- **The page heading goes through `bidi()`**: it was the one string on the sheet that never did, which is how
  «مطبخ تجربة AA0A6» came out with its id torn off and the «#» at the start of the line.
- **The free units have a sheet of their own** (`src/render2d/freeUnitsSvg.ts`, added to the PDF): each free unit's face
  with its size, its fronts and its handle. A trolley belongs to no wall, so no wall elevation showed it, and the cut
  list had pieces with no drawing to answer to.
- **The towel bar is drawn once**, not twice under the same id.
- Tests: 505 pass, 0 fail.
## Build 231 — 29 Dec 2026, 04:04
- **The upstand is stone, and it is bedded on the slab.** Two faults his eye caught in the render: the upstand was
  painted with the cabinet's own finish, so a marble top stood on a **brown skirt**, and it met the slab on exactly the
  same plane, where the hairline between two faces reads as a gap at phone size. It now takes the **worktop's colour**
  and starts **2 mm into the slab**.
- Verified twice: a test walks his own kitchen and asserts the upstand starts 2 mm into every slab it stands on, and a
  close-up render of the wall/stone junction shows one stone surface with no band and no gap.
- Tests: 503 pass, 0 fail.
## Build 230 — 29 Dec 2026, 04:00
- **The stone edge and the 45° cut.** `Worktop.edge` is `round` by default — the eased nose his kitchens have, 8 mm over
  four steps in the 3D — with `square` for a flat-polished arris, chosen in the room tab. Both come from one number, so
  the drawing and the render cannot disagree.
- **The 45° joint is drawn on the plan** across a corner slab (`data-kind="stone-joint"`, `data-angle="45"`): a mason
  marks it before he cuts, so the plan carries it as a solid line while the slab's reach stays dashed.
- Proof by measurement, not by eye: the round and square renders differ on 9.97% of the pixels (mean difference 2.05,
  peak 140), which is the edge and nothing else — same camera, same kitchen, one setting changed.
- Tests: 502 pass, 0 fail (new: the default is round, square on request, the joint is on a corner slab and not on a
  straight run).
## Build 229 — 29 Dec 2026, 03:54
- **An open shelf column and a utensil rail.** A tall or base unit can be an open column — no front, a shelf every
  350 mm up the carcass — and a wall unit can carry a utensil rail: one bar 20 mm off the wall, below the cabinet, where
  the tools hang. Two buttons in the unit panel.
- Tests: 501 pass, 0 fail (new: the column has shelves and no front, the rail sits below the wall unit).
## Build 228 — 29 Dec 2026, 03:53
- **The 45° corner with drawer fronts is verified, not assumed.** The `drawers` mechanism on a 135° chamfer was already
  in the code; a test now holds it: the drawer face carries more fronts than the single diagonal door, and both draw on
  the chamfer. He asked for «ركن ٤٥° بواجهات درج» as an item, and this is the evidence it does what it says.
- **500 tests pass, 0 fail.**
## Build 227 — 29 Dec 2026, 03:52
- **The vegetable baskets.** Three wire baskets that pull out, in a base unit, and the bay can be left **open** — no
  door, with a mesh panel on its side — which is how his own kitchens show them. Two buttons in the unit panel:
  «ضيف ٣ سلات خضار سحب» and «سيبها مفتوحة (بانوه مشبّك)».
- Tests: 499 pass, 0 fail (new: three baskets, a door in front of them when closed, none when open, and the mesh panel).
## Build 226 — 29 Dec 2026, 03:51
- **The ceiling hood («الشفاط السحاب») is a choice beside the wall hood**, never a replacement: a switch in the unit
  panel, «حائطي بقناة للسقف» or «سحاب مدموج تحت الدولاب». The ceiling hood has no chimney; it carries a glass panel
  that pulls down over the hob instead. The wall hood keeps its canopy, lip and chimney exactly as it was.
- Tests: 498 pass, 0 fail (new: the wall hood has a chimney, the ceiling hood has none and pulls down a glass panel).
## Build 225 — 29 Dec 2026, 03:49
- **Bar handles: copper, silver or black.** The other handle his delivered kitchens carry — a thin bar standing 25 mm
  proud of the leaf, **vertical on a door** and **across a drawer**, near the opening edge where a hand goes. Chosen in
  the unit panel next to the integrated profile, with its own colour: نحاس `#B08D57`, فضي `#C3C7CB`, أسود `#141414`.
- Tests: 497 pass, 0 fail (2 new: a bar on every leaf in the chosen colour, and no bar and no profile when the handle
  is «من غير مقبض»).
## Build 224 — 29 Dec 2026, 03:48
- **«إيه اللي موجود» — the checklist inside the app.** A button in the projects sheet opens the list, grouped the way he
  thinks of the work (الأوضة · الوحدات · الأجهزة · الرسم · الخامات · البيانات), read off `src/core/included.ts`. It is
  edited in the same commit as each feature, because a checklist that lags the code says a thing is there when it is
  not — which is exactly what he must not be told.
- Tests: 495 pass, 0 fail (2 new: the list is the whole phase with no repeats, and every line he would look for is in
  it).
## Build 223 — 29 Dec 2026, 03:46
- **A fridge built into the run**: `integration` on the unit draws the **ventilation grille** at the top of the housing
  (100 mm, 20 mm below the top) and the **small door above it**, so the appliance breathes and the run still closes to
  the ceiling. An integrated fridge with no grille is a fridge cooking in a box; one with no top door leaves a hole.
- Tests: 493 pass, 0 fail (new: the grille is at the top of the housing and the door is above it).
## Build 222 — 29 Dec 2026, 03:42
- **The stone's upstand — «البازة» — is built.** One strip per run along the wall where the worktop meets it: **100 mm
  high, 20 thick**, standing on the slab (his own kitchens' numbers). Drawn once per merged run, not once per unit.
- **A sink unit's slab reaches 15 mm past its front**, not the run's 20 — his own number, so the sink's front sits
  slightly proud instead of buried under a lip of stone. The pin on his own kitchen file was re-recorded for exactly
  that change and nothing else: every outline and every wall total came out identical, and the only moved number is the
  sink slab's front edge (620 → 615).
- Tests: 492 pass, 0 fail (2 new; the worktop test that assumed a flat 20 mm lip now reads the sink's own 15).
## Build 221 — 29 Dec 2026, 03:38
- **The trolley is free-standing, anywhere in the room** — his ruling, 29 Dec 03:34: «الترولي يبقى حر المكان ومش قاعدة
  ثابتة، وشكله علبة بتتشد زي الدرج جواها جهاز». It was a base unit on a named wall (an earlier voice note); it is now a
  FREE body: its own position and rotation, no wall, no place in a run, never glued to the cabinet beside it. The box
  still pulls out with the appliance inside.
- The old test that pinned the wall rule is replaced by one that records the new ruling, and three new tests hold it:
  free shape with a position of its own, a footprint that follows the position when it is moved, and a box that draws
  more open than shut.
- Tests: 490 pass, 0 fail. Screenshots: the trolley in the middle of his kitchen in the 3D (shut and open) and on the
  plan, detached from both runs.
- Limit, stated: a free body has no wall, so it is drawn on the plan and in the 3D and it does not appear on a wall
  elevation. That is geometry, not a bug.
## Build 220 — 29 Dec 2026, 03:05
- **A water cooler and an appliance column are recognised appliances.** `cooler` («مبرد مياه» / «كولر» / water cooler)
  and `column` («عمود أجهزة» / appliance column / appliance tower) join the appliance kinds, so a unit named that way is
  drawn as an appliance with no kitchen door in front of it, the same rule a fridge follows. The other appliances he
  asked for — microwave, dishwasher, freezer — were already kinds.
- Tests: 487 pass, 0 fail (new: the names resolve, and a cooler is not treated as a cabinet).
## Build 219 — 29 Dec 2026, 03:04
- **An open niche with light.** A wall unit can be an open bay: the button «نيش مفتوح بإضاءة» drops its front and draws
  what is inside instead — shelves and a warm LED strip under the top, the way a niche is built between two cabinets.
- Tests: 486 pass, 0 fail (new: a niche has no front plates, is lit, and carries at least one shelf).
## Build 218 — 29 Dec 2026, 03:03
- **The glass display row and the thin box above it.** On a wall unit, two buttons in the unit panel: «ضيف صف عرض زجاج
  (٣٨ سم)» and «ضيف بوكس علوي (١٨ سم)». Both sit ON TOP of the cabinet, never instead of it — the proportions are his
  own (2.25 : 2.25 : 1 → row 380, box 180). The row carries a warm LED strip at its top.
- Tests: 485 pass, 0 fail (2 new: the row starts where the cabinet ends, the box starts where the row ends, and the LED
  is in the row; a cabinet without them draws neither).
- Honest limit: the row is modelled as a body with its LED; the black aluminium frame and the dark glass face are not
  drawn as separate parts yet — that is the next pass on this element.
## Build 217 — 29 Dec 2026, 03:02
- **The boot rule is now tested, not just written.** Which project the app opens on start is a pure function
  (`src/ui/boot.ts`), so the crash rule can be checked without a browser: the project marked current opens; if it will
  not open, the newest one that does opens and the broken one is reported so the «current» pointer is dropped; when
  nothing opens the app says so instead of booting into a dead file.
- Tests: 483 pass, 0 fail (4 new in `test/boot.test.ts`). This closes the reload-after-crash item: the pointer that
  made every reload die is now the thing the test asserts is dropped.
## Build 216 — 29 Dec 2026, 03:01
- **A mixed Arabic/Latin title no longer reorders.** A page title like «مطبخ تجربة AA0A6 · علبة #F1EFEA» ran through
  the bidi algorithm and the id and hex jumped to the wrong end of the line. `bidi()` in `core/format.ts` wraps every
  Latin and digit run in a Unicode isolate (U+2066/U+2069): invisible in print, and it pins the run where it was
  written. Applied to the cut-list titles and to the unit names on the plan.
- Tests: 479 pass, 0 fail (new: the id is isolated inside the page title and the Arabic name survives).
## Build 215 — 29 Dec 2026, 03:00
- **The two scales no longer read as a contradiction.** The plan and the elevation are picked independently from the
  same ladder, so a kitchen can print 1:30 on the plan and 1:50 on the elevation and both be right. Printed as a bare
  «المقياس», the two numbers read as the app disagreeing with itself. Each sheet now names its own drawing:
  «مقياس المسقط: 1:30» and «مقياس الواجهة: 1:50».
- Tests: 478 pass, 0 fail (the two tests that pinned the bare label are corrected; a new one holds both labels).
## Build 214 — 29 Dec 2026, 02:59
- **A slanted wall's length now refuses in his own words.** Typing a length on a non-rectilinear wall used to throw
  «setWallLength supports rectilinear rooms only» onto the screen and leave the field showing the old number with no
  explanation. It now says «الحيطة دي مايلة، ومش بتنفع تغيّر طولها من هنا — الحيطة المايلة بتتغيّر من رأس الركنة اللي
  بعدها. المقاس زي ما هو.» and the room is left exactly as it was. The other two refusals (a length of zero, a wall
  that does not exist) are Arabic too.
- Tests: 477 pass, 0 fail (the old test that pinned the English wording is corrected; a new one checks the room is
  untouched).
## Build 213 — 29 Dec 2026, 02:58
- **The sink unit's front stack is his, not a 200 mm blank band.** The fixed strip above the doors is 65 mm — the 35 mm
  dark profile over the 30 mm white face his own unit has — instead of the 200 mm panel the app had been drawing.
- **The towel bar exists.** A horizontal bar across the cabinet **less 10 mm at each end** (his own correction: «الماسورة
  أقل بـ١ سم يمين و١ سم شمال»), **85 mm under the worktop**, 30 mm deep, standing proud of the face. It is in the 3D,
  on the elevation (`data-kind="towel-bar"` at its real length), and it is drawn from one set of numbers (`SINK_TOWEL`)
  so the two cannot disagree.
- Tests: 476 pass, 0 fail (new: the bar is the unit width less 20 mm, 85 mm under the top, in both drawings).
## Build 212 — 29 Dec 2026, 02:55
- **The corner foot keeps its back on the wall.** Build 208 inset the whole pentagon by the setback, which pulled the
  back of the foot 50 mm off the wall too: the strip met the foot, and the foot met nothing, so a void stayed at the
  corner vertex. A joiner sets the plinth back from the DOOR face, not from the wall. Only the faces that look into
  the room move now; the back stays on the wall.
- **The render script can no longer measure a stale bundle.** It unregisters the service worker, reloads, and compares
  the page's own `build-stamp.json` with the one on disk; a mismatch throws instead of producing numbers for the wrong
  build. This is what made two lighting experiments read as «no effect».
- Tests: 475 pass, 0 fail (new: the foot keeps its back on the wall and does not grow past the carcass).
## Build 211 — 29 Dec 2026, 02:50
- **A unit can have its own colour.** `colour` on a unit is «لون الوحدة»: set, the unit keeps it in the 3D and on the
  elevation; absent, it is «زي الطبقة» and follows the base or wall finish. Changing the layer finish leaves a unit
  with its own colour exactly as it was — checked in a test, not by eye.
- **The catalogue's «حطّه على الوحدة» respects the selection**: with a unit selected the colour goes on THAT unit and
  the layer is untouched; with nothing selected it goes on the base finish.
- **A frame colour per unit** is stored (`frameColour`) and settable in the unit panel. Honest limit: the 3D draws a
  leaf as one plate, so the frame colour has no separate mesh there yet — it is on the elevation and in the model.
- Tests: 474 pass, 0 fail (3 new). tsc clean.
## Build 210 — 29 Dec 2026, 02:46
- **The final catalogue is in: 831 rows, 46 companies, 12 categories.** `scripts/gen-materials.py` now reads the CSV
  export (`kitchen-materials-catalog-73d88e9a.csv`) and writes every row with all twelve of its columns, nothing
  dropped and nothing merged. Read back in the app: **831 صف · 46 شركة · 12 فئة · 45 كود داخلي · 150 محتاج تأكيد**.
- **An internal code says it is ours.** The 45 marble and granite rows whose code is the app's own carry a
  «كود داخلي» badge with a tooltip saying it is not the supplier's code and must not go to a workshop as one.
- **The catalogue's status is carried, not flattened**: 681 confirmed, 77 pending-verify, 73 unconfirmed, each shown
  with its own word («مؤكد» / «محتاج تأكيد» / «غير متأكد») and a filter for confirmed only.
- **Search by code, name, model or company**, and the 172 rows with no code are shown by name and still found by a
  name search instead of being silently dropped by a code they do not have.
- **A colour goes onto the unit**: each row has «حطّه على الوحدة», which sets the base finish to that colour and name.
- Tests: 470 pass, 0 fail. Screenshots on a 390×844 phone: summary, 12 sections, 831 rows, 45 badges, search 'MAR'
  narrowing to 79 rows.
## Build 209 — 29 Dec 2026, 02:21
- **The sink unit's specification is written down in the repo** (`docs/sink-unit-spec.md`), with his own correction in
  it: the towel bar is the unit width LESS 20 mm (10 mm in from each side), while the integrated door profile runs the
  full leaf width. The two are different lengths and must not be built from the same number. Every dimension carries
  where it came from, and the two the photos cannot show (the bar's colour and thickness, the display row's depth) are
  marked as assumptions rather than filled in.
## Build 208 — 29 Dec 2026, 02:20
- **The plinth no longer steps at the corner.** The wall runs are inset 50 mm behind the door face; the corner's own
  foot was drawn at its full footprint, so it stood 50 mm proud of the strips on both sides and the strip read as a
  broken line at the corner — exactly what he saw. The corner foot is now inset by the same setback, so the runs and
  the corner meet at one line, one height and one projection. Checked on his own kitchen: the corner foot went from a
  1000 x 1000 footprint to a 50..950 inset on both legs, flush with the runs.
- Tests: 468 pass, 0 fail. tsc clean.
## Build 207 — 29 Dec 2026, 02:18
- **The corner leaves take the integrated profile too, and the silver bar is gone.** In his render the corner door had
  no handle at all and the corner WALL door carried a silver bar down its side: the corner block drew the handleless
  grip groove, which belongs to a different handle, and it drew it on every corner whether the kitchen had bars or
  not. With the integrated style chosen, each corner leaf now carries the same black profile on its own edge as every
  other leaf, and no grip bar is drawn.
- Tests: 468 pass, 0 fail. tsc clean.
## Build 206 — 29 Dec 2026, 02:18
- **The plinth is a choice, and its height is his to set** — «أيوه اختار أنا السوكلو، وأعدّل في ارتفاعه كمان». 80 mm
  stays the default; the field in the room tab takes 60, 100 or 120 and anything in between.
- **The body moves with the strip, the worktop does not.** A taller plinth under the same carcass lifts the worktop,
  and a worktop that climbs with every plinth is a kitchen that no longer matches the drawing: setting the height puts
  the body on the new strip and takes the same amount off its height, so the top stays at 900.
- **«بدون سوكلو» now puts the carcass on the floor**: elevation 0, its height restored, worktop still at 900. Before,
  it only removed the strip and left the cabinet hanging 80 mm in the air.
- Tests: 468 pass, 0 fail (new: 120/60/no plinth all keep the worktop at 900 and the body takes the difference).
## Build 205 — 29 Dec 2026, 02:14
- **The integrated handle: «مدمج — بروفايل بعرض الضلفة».** The black strip across the whole leaf that he pointed at in
  the delivered kitchens is now a handle style of its own, not a groove in the rail and not a bar in the middle:
  - **3D**: a black profile the leaf's FULL width, 40 mm tall and 12 mm proud, on the top edge of every base front and
    the bottom edge of every wall front. Built from the leaf's own points, so an open door carries it with it.
  - **2D**: the same strip drawn on the leaf edge, `data-kind="alu-profile"`.
  - **Cut list**: a new section «البروفايل المدمج — بعرض الضلفة كامل», one piece per leaf at the leaf's own width.
  - **UI**: «المقبض» in the unit panel, «من غير مقبض ظاهر» or «مدمج — بروفايل بعرض الضلفة».
- Tests: 467 pass, 0 fail (4 new: 3D on every leaf at the right edge, elevation line per leaf, one cut piece per leaf
  at the leaf width, and no profile when the style is off). tsc clean.
## Build 204 — 29 Dec 2026, 02:08
- **The mechanisms now carry the supplier's published limits.** `src/core/mechanismLimits.ts` holds the catalogue's
  own rows with the page each came from: JT25 (400–1200 wide, 600–1300 high, 220 clear inside, p.95), JT26 (600–1000 /
  700+, p.94), JT33 (≤1000 / 350–700 / 261 clear, p.102), JT34 (300–1800, p.103), JT130AL900 (900 unit, 600–750, p.108),
  JT56AL (900–1000, p.112), JTU43AL-B (564 min, p.132), JTT39AL (500–600, p.208), S218 (1310–1620, p.222).
- A flap or a corner basket outside its range is refused in Arabic with the number he has, the range the catalogue
  allows and the page, instead of being drawn as if it worked. On the kitchen the carousel below 564 mm — smaller than
  the smallest turning basket sold — is called out as a warning, not an error, because between 564 and 900 the app
  already fits a smaller tray and that kitchen is buildable.
- Tests: 463 pass, 0 fail (4 new). tsc clean.
## Build 203 — 29 Dec 2026, 02:07
- **The phantom pieces are gone.** A fixed panel (the 200 mm strip beside a sink) is a board, not a door: the cut list
  ran it through the leaf cut and the sheet carried two uprights, two rails and an infill for a piece nobody hinges.
  It now comes out as ONE board, named «وش ثابت» instead of «ضلفة 1». The sheet for a 900 sink unit went from
  «قائمة 200 ×2» and «عارضة 716 ×2» to a single 200 × 896 panel.
- Tests: 459 pass, 0 fail (new: fixed panel is one board, no uprights, no rails). tsc clean.
## Build 202 — 29 Dec 2026, 02:05
- **The crash is closed at four levels, not one.** He builds 600/600/600/600 and that is exactly the size a 135 corner
  cannot hold: its two far plan points land on each other and the geometry has a zero-length edge.
  1. **The edit is refused.** The check runs on the RESULT of every command (`Store.apply`), so a shorter leg, a deeper
     carcass or a drag are all caught, and the model keeps the size it had. The message names the numbers he typed.
     A corner that came in already broken stays editable, so he can type his way out of it.
  2. **The import opens and says which corner is wrong**, instead of loading into a dead screen.
  3. **`ErrorBoundary` around the whole app**: any drawing fault leaves the shell on screen with «حصلت مشكلة في
     الرسم» and one button back to the newest project that opens.
  4. **IndexedDB**: a project that will not open is no longer left as «current» — the app drops that pointer, opens the
     newest one that does open, and deletes nothing.
- Tests: 458 pass, 0 fail (2 new: 600/600/600/600 refused / 700/600/600/700 accepted; the store refuses the edit and
  keeps the old leg). tsc clean.
## Build 201 — 29 Dec 2026, 02:03
- **A broken corner file no longer takes the app down.** A corner whose leg was exactly as long as its depth had no
  front to hang a door on, the geometry had a zero-length vector to normalise, `unit()` threw, React caught nothing
  and the root emptied: a white screen with no message on it. `unit()` now answers (0,0) instead of throwing, and
  `cornerProblem` reports the unit as a size fault the owner can read: «الركنة دي مقاسها غلط: الضلع … والعمق …».
- **The 135° corner's door reaches the cut list.** `cornerFronts()` answered an empty list for every corner that was
  not the folding pair, so the chamfer's door, bars and glass never reached the sheet. It now returns the single door
  across the diagonal (width = the diagonal less the two gaps). An old test pinned the omission; it is corrected.
- Tests: 456 pass, 0 fail (2 new in `test/bad-corner-file.test.ts`). tsc clean.
## Build 200 — 29 Dec 2026, 02:01
- **The plinth is one continuous strip under a run, not a box under each cabinet.** «السوكلو بيبقى محطوط في قاعدة
  المطبخ كله… مش تحت كل علبة سوكلو منفصل عن العلبة التانية». `plinthSpans(p, wall)` merges the floor-standing base
  units on a wall into one span and `plinthPart` draws that span once, from the first unit of the run. A joint under
  30 mm is a joint, not a space; anything wider is a real gap and the strip stops there.
- **Floor-standing appliances get no plinth and break the strip**: a fridge, a washer, a cooker or a dishwasher with a
  kickboard across it is a kickboard you cannot open. Sinks are cabinets and keep theirs.
- **His own kitchen had no plinth at all.** Its base units start at elevation 80 with no plinth record, and `canPlinth`
  demanded elevation 0, so the 3D drew every cabinet floating. A base cabinet's body may start at the floor or on its
  plinth; the strip fills whatever gap is under the body.
- **Setback 50 mm from the door face**, the trade's number (UK kitchen practice; the North American toe kick is 75-100
  mm deep). The old 26 mm read as a skirting board fixed to the door. Height stays 80 mm, his own standard.
- **One button**: «سوكلو متصل تحت كل الوحدات السفلية» sets it everywhere, «شيل السوكلو من كل الوحدات» removes it.
- Also: a corner post behind the door junction (the black V between the two leaves), and the grip now stands 20 mm
  proud of the leaf instead of 8.
- Tests: 454 pass, 0 fail (3 new in `test/plinth-run.test.ts`). tsc clean, local build green.
## Build 199 — 29 Dec 2026, 01:51
- **The corner's grip sat above the top edge of its own door.** A vertical grip is `bar.w` (160 mm) tall, but its
  height on a base corner was worked out from `bar.h` (18 mm, the bar's thickness), so the grip ended **82 mm above
  the top of the leaf** — a bar floating over the door instead of on it. `cornerGrip` now reserves the bar's length,
  and the grip sits 60 mm below the top edge, 70 mm from the free end, on a 397 mm leaf.
- Pinned by `test/corner-grip-3d.test.ts` (3 tests): the grip is on the leaf whichever way its quad is listed, every
  corner in his kitchen carries its grip on its own open leaf, and no grip reaches past the free end or the top edge.
- Still not shown: a close-up picture that makes the grip obvious. Cameras placed along the leaf's outward normal at
  1.15 m and 2.2 m land on a neighbouring door or inside the oven, so the shots taken are not evidence and were not
  sent as if they were. The next attempt goes through the 2D elevation, which draws the leaf and the grip as a bar
  on it at the same numbers.
- Tests: 451 pass, 0 fail. tsc clean, local build green.
## Build 198 — 29 Dec 2026, 01:40
- **The corner's grip sits on the corner's leaf.** It was measured along `points[0]→points[1]` of the leaf quad as if
  that edge were the leaf's length. On a mirrored corner that edge is the leaf's 20 mm thickness, so the bar landed
  327 mm past the door: a handle standing on its own in mid-air beside the cabinet. `gripSpotOnLeaf()` now measures
  along the quad's LONGEST edge and places the grip from whichever end puts it on the leaf; the 3D uses it.
- Pinned by `test/corner-grip-3d.test.ts`: a quad listed either way round gets its grip 70 mm from the far end on the
  leaf, and all four corner units in his own kitchen carry their grip on their own open leaf.
- Diagnosed in the same pass: the horizontal board seen at the base corner is a neighbouring unit's open drawer box
  (`<unit>-dbox-410-b`), not a corner part — the drawer pulls out with `swing: all`.
- Tests: 450 pass, 0 fail (2 new). tsc clean, local build green.
## Build 197 — 29 Dec 2026, 01:05
- **A corner base unit stands on a plinth.** It had none: its body starts at 80 mm (the top of a plinth) and the
  80 mm under it was empty room, so the corner floated while the runs on both sides sat on theirs — the floor showed
  under its bottom board. `canPlinth` now accepts a corner whose body starts at the plinth top, `plinthHeight` reads
  the gap under a corner's body, and `plinthPart` fills that gap (0 → elevation) instead of sitting on top of the
  body. The 3D no longer adds the plinth height again on top of a corner's elevation, which had lifted every corner
  80 mm off its own feet. Wall corners still take no plinth.
- **The catalogue is the third export: 489 published rows, 477 after de-duplication** — UV 150, كلادينج 243 (including
  تكنوبوند, 91 colours), شيت ألومنيوم 32, مقابض 52. The same 12 Light Star double-printings are dropped; the three
  Dolphin handles stay marked «غير مؤكد».
- Tests: 448 pass, 0 fail. tsc clean, local build green.
## Build 196 — 29 Dec 2026, 00:56
- **The catalogue is the new export: 398 published rows, 386 after de-duplication.** UV 150, كلادينج 152, شيت ألومنيوم
  32, مقابض 52 — including أبو خالد (49 UV) and the three Dolphin handles. The 12 rows still dropped are Light Star
  printing one colour twice (G25138 and 25138); Wellbond's repeated codes are left exactly as the file has them.
- **The three Dolphin handles are listed and marked «غير مؤكد»**, because their source is a shop's product page and not
  a supplier catalogue: `confirmed: false`, dimmed on the row, and they never enter a count or a price.
- A diagnostic helper on the 3D (`__three.near(x,y,z,r)`) names the meshes around a point in metres, for pinning down
  the piece a render is showing. Written for the corner work, kept because the corner's white slabs are still unnamed.
- Tests: 448 pass, 0 fail. tsc clean, local build green. Summary line in the app: «386 صف · 150 UV · 152 كلادينج ·
  32 شيت ألومنيوم · 52 مقابض».
## Build 195 — 29 Dec 2026, 00:52
- **The suppliers' material catalogue is in the app: 281 rows, four sections, grouped by company.** «ضيف كله» — UV
  (81), كلادينج (119), شيت ألومنيوم (32), مقابض (49). `src/core/materials.ts` + `src/core/materials.data.json`, built
  from the catalogue export by `scripts/gen-materials.py`. Fibre has no section: no supplier published a colour card,
  and an empty section would be this app inventing a supplier's silence.
- **Twelve of the 293 published rows were the same colour printed twice** (Light Star prints G25138 and 25138 for one
  colour); the duplicate is dropped at generation time and the count says so. Nothing else was dropped.
- **No Arabic name is invented.** `nameAr` is empty on all 281 rows because no supplier published one. The row shows
  the supplier's own English name, or the code a workshop orders by when there is no name (the 32 aluminium sheets),
  and «—» for a field the catalogue did not print — never a blank.
- **The colour chip is derived from the colour name and says so.** The export carries no colour value, so 228 rows get
  a chip from their own colour word and 53 (bare sheets, handles) fall back to a neutral metal chip marked as an
  approximation, with the reason on the catalogue. It never claims to be a manufacturer's colour card.
- Tests: 447 pass, 0 fail (5 new). tsc clean, local build green. Screenshots at 390×844 and 720×1600 with the
  catalogue open: summary «281 صف · 81 UV · 119 كلادينج · 32 شيت ألومنيوم · 49 مقابض», 281 rows, 4 sections.
## Build 194 — 29 Dec 2026, 00:28
- **The trolley stands on the wall he names.** His voice note: «الترولي على الحيطة مش في نص المطبخ. هو بيحدده على حيطة
  ١ أو ٢ أو ٣ أو ٤ زي أي وحدة». It was created as a free-standing unit dropped in the middle of the room; it is now a
  straight base unit on the wall asked for, taking the first free spot beside the other units, still a pull-out box
  carrying an appliance. `test/corner-mechs.test.ts` updated to the new rule (the old test asserted the old one).
- **The 3D stops paying for MSAA on a 2x screen** and asks for the high-performance GPU. Measured on the fixture at
  360×800 DPR2: 316 draw calls, 12,962 triangles, 395 solids. The triangles are not the problem; the draw calls are,
  and merging static meshes per material is the next step (it needs the selection and culling maps reworked).
- Not done, needs his answer: the Justtop catalogue's public product list has no kitchen trolley with a published
  width, so the trolley keeps 450 mm from his own file rather than a number invented here.
## Build 193 — 29 Dec 2026, 00:13
- **The flap keeps his design and gains two options.** `flapMechanism` on a wall unit: `lift` (his own, a lift-up flap
  on a pair of stays, still the default), `stay` (one Lift-Up Stay per leaf) and `biFold` (two leaves that fold once as
  it rises). The hardware line names what is ordered, and the bi-fold's two leaves reach the elevation and the cut list.
- Tests: 442 pass, 0 fail (3 new). tsc clean, local build green.
## Build 192 — 29 Dec 2026, 00:12
- **The accessories catalogue is in the app, as the supplier's report has it.** 56 rows, 18 fields each, kept exactly
  as written (a price stays «420-535», never averaged). `src/core/accessories.ts` + the data file.
- **The 29 rows marked «مش متأكد» are catalogued and switched off.** They are listed so nobody retypes them, they say
  «أبعاد غير مؤكدة» on their own row, and `isUsable()` is false: no width, no load, no price, and nothing that counts
  or quotes can reach them.
- **No number was invented.** 8 rows have a documented width, 6 have an Egyptian price, and the rest print «—».
- Tests: 439 pass, 0 fail (6 new on the catalogue's own fence). tsc clean, local build green, phone screenshot at
  390×844 shows the summary «56 بند · 27 شغال · 29 قيد التأكيد».
## Build 191 — 29 Dec 2026, 00:10
- **A pillar in the room.** `columns` on the project (centre, section, rotation), drawn hatched like the wall and
  labelled «عمود» on the plan, so a run of units that meets one is seen meeting it. Room tab: add, move, size, turn,
  delete. Old files read as a room with no columns.
- **A wall that is not square.** `slantedRoom()` cuts one corner with a straight wall, and the plan and the elevation
  both carry its true length: on a 4000×3000 room with an 800×800 cut the slanted wall reads 1562 mm, not the 800 of
  the box it spans.
- Tests: 433 pass, 0 fail (8 new). tsc clean, local build green, checked on the phone screenshot at 390×844.
## Build 189 — 28 Dec 2026, 23:40
- **The sheet prints at the scale it says.** `fit()` kept a 22 pt printer margin on every page, including the pages the
  sheet sizes for itself from its own scale, so the drawing shrank by that fraction: 1:50 printed as 1:53 on his
  kitchen. A scaled page is now fitted edge to edge, and the page width is exactly the drawing width divided by the
  scale. On the 4100×3600 fixture: plan 1:30 (291.3 mm), wall 0 1:50 (267.6 mm), wall 1 1:75 (202.7 mm), wall 2 1:40
  (288.5 mm), each equal to its own drawing divided by its own scale, so 1000 mm of kitchen prints as 20.0 mm at 1:50.
- **The plan is a measured drawing too.** It picks a standard scale from its own size, prints «المقياس: 1:30», states
  its width in millimetres, and the PDF page is sized to that. It used to be a picture on A4 with no scale at all.
- **Work rescue.** `flush()` writes the pending edit on `pagehide` and on `visibilitychange`; the save is a 400 ms
  debounce and Android kills a backgrounded page without warning. Android files are written to DOCUMENTS instead of
  CACHE (Android empties the cache folder on its own), with the cache as a fallback so a device that refuses the
  documents folder still shares. A write or share that fails now shows on the error line instead of being swallowed.
  An Arabic project name stays in the file name: it used to arrive as «-sheet-2026-12-28.pdf».
- **The takeoff says what it is.** «استرشادي — مش للقص ولا للتنفيذ» on every elevation sheet, on the cut list page, on
  the first line of the CSV and in a column of every row.
- Tests: 399 pass, 0 fail (12 new). tsc clean, local build green, the downloaded sheet inspected page by page.
## Build 189 (corner desk) — 28 Dec 2026, 23:20
- **A corner is a cabinet, not a pentagon.** Every corner unit was a filled shape with no door in the 3D and nothing
  said about what goes inside it. `src/core/corner.ts` now carries the six mechanisms the trade builds — folding pair,
  single diagonal door, carousel, Le Mans, Magic Corner, corner drawer bank — each with its opening motion, its grip
  position and the parts behind the door, taken from the makers' literature (Blum, Hettich/Kesseböhmer, Vauth-Sagel;
  sources in `docs/CORNER-UNITS.md`).
- **The 135° corner had no door at all.** The chamfer body was drawn as a blank pentagon in the 3D and the elevation,
  and the takeoff counted no front for it. It now carries its diagonal door; the takeoff is unchanged (it still omits
  the chamfer, as `test/takeoff.test.ts` asserts — that is the one gap this build leaves open).
- **Leaf A of the L corner stood inside leg B.** `cornerFronts` started leaf A at the corner instead of at the inner
  corner (x = depthB), so the door was drawn over the cabinet's own body: a 900 leg got a 297 leaf at 3..300 instead of
  603..900. Fixed at the source, so the plan, the elevation, the 3D and the export all move together.
- **The corner opens as a cabinet.** The folding pair folds 60° on its own hinge and then swings out as one piece
  (Blum's two-stage action); a diagonal door opens out on its stile; a drawer bank pulls straight out of the diagonal.
  The carcass turns from a solid prism into a shell when it is open, so the trays, baskets and shelves can be seen.
  A leaf that would swing through a cabinet stops at a smaller angle instead of being drawn through it.
- **Where the handle goes is data.** `cornerGrip()` returns the leaf, the distance along it and the height, with the
  reason: one grip on the folding leaf at its free end; a vertical pull 63 mm in from the opening-side stile on a
  diagonal door; a drawer's grip along its top edge. Drawn as the grip groove his handleless fronts carry — no bar
  handle is screwed on anywhere, so REQ-088 still holds.
- **«الترولي» is a pull-out box that carries an appliance.** New catalogue row and a toggle on any base unit: one
  full-height front that slides out like a drawer, with the appliance inside it, and the box travels out with its own
  bottom, sides and back. It is a free-standing unit: he places it wherever he wants, with no rule tying it to a corner.
- **His four decisions on the same day, applied:** the design takeoff now counts the 135° corner's leaf (the old
  test that pinned the omission is corrected — he ruled it pinned a fault, not a behaviour); the folding pair's two
  bi-fold hinges, its two 155°/170° wide-angle hinges, the blind corner's swivel arm and the carousel's post are in
  the hardware count on the elevation; the carousel tray is one of the sizes the trade sells (24"/28"/32" — 610, 710,
  810 mm: a 900 corner takes 810, an 800 corner 710, a 700 corner 610) instead of a fraction of the leg; and the
  trolley keeps its worktop, because it is a unit under the counter.
- Tests: 404 pass (17 new in `test/corner-mechs.test.ts`, one corrected in `test/takeoff.test.ts`), 0 fail. tsc clean,
  local build green.
## Build 189 — 29 Dec 2026, 00:05
- **The catalogue is the market's names, not six boards.** 114 entries in four sections, each one applied to the
  surface it is sold for: 34 marble slabs and 16 granite (25 Egyptian marble, 13 Egyptian granite, 9 imported boards), 56
  ceramic and porcelain (43 Cleopatra, 12 Lecico, 7 Gawhara), 10 aluminium profile colours, 9 door families with 39
  colours. Sources, name by name, in `docs/materials-sources.md`; the names that could not be confirmed are listed
  there with the reason rather than guessed into the app.
- **A stone carries its use and its cuts.** Every natural stone says where the trade puts it (worktop, floor, wall,
  stairs) and is sold in 2 / 2.5 / 3 / 4 cm — his own range. Choosing a stone for the worktop writes its colour, its
  veins and its gloss into the slab and keeps the cut he chose; the slab is no longer one cream with a label on it.
- **The picker is a target, then a name.** Five targets — floor, splashback, worktop, doors, aluminium — because a
  marble floor, a granite top, a profile colour and a leaf are four different channels in the model. A row shows the
  Arabic name, the size where the size is the product, and what the stone is for.
- **An aluminium colour reaches the frame.** A glazed leaf's frame now takes the profile colour he picked; a project
  that never picked one keeps the app's own dark frame exactly (the frame colour is only read when a profile is set).
- Proof: 396 tests pass (9 new in `test/catalogue-egypt.test.ts`), 0 fail; tsc clean; build green. Screenshots at
  390×844: `catalogue-top.png`, `catalogue-marble-worktop.png`, `catalogue-lecico-floor.png`,
  `catalogue-aluminium.png`, `catalogue-doors.png`, and the same camera before/after the picks
  (`3d-before-picks.png` / `3d-after-picks.png`).
- Not done: the plan stays schematic (no fill colours by design — the material's name is printed on the sheet's
  surfaces line instead); a glass leaf still gets its glazed front from the unit's own door type, the catalogue sets
  the leaf's colour and the frame's colour.
## Build 188 — 28 Dec 2026, 14:32
- **Bracket positions are on the elevation.** A wall unit hangs on two brackets, and the fitter needs where: one tick
  in from each end under the top edge, the same mark the hinge positions use on a leaf. `data-kind="bracket-pos"`.
- Proof the runner row appears where there are drawers: wall 1's hardware block reads مفصلة 36 · **مجرى درج 5** ·
  كابولي 46 (`hw-wall1.png`), while wall 0 has no drawer front and correctly shows no runner row.
- Tests: 387 pass, 0 fail. tsc clean, local build green.
## Build 187 — 28 Dec 2026, 14:31
- **The hardware is on the elevation, as three or four lines, not a schedule.** Hinges counted by the trade's rule
  (two up to 900 mm, one more per 500 mm above that, never fewer than two), one pair of runners per drawer front, two
  brackets per wall unit, a pair of stays per flap. `src/core/hardware.ts`.
- **Where the hinges go is drawn, not just counted:** a filled tick on the hinge jamb at every hinge height, 80 mm in
  from the leaf's ends and evenly spaced between. «مفصلة 18» without «فين» is half an instruction.
- Deliberately small: the full hardware schedule waits until it is known whether he orders from these sheets at all.
- Tests: 387 pass, 0 fail. tsc clean. Sheet still 1:50 on wall 0.
## Build 186 — 28 Dec 2026, 14:29
- **The cut list is a page of its own and the elevation is back to 1:50.** Under each wall it cost the drawing a scale
  step: 44 rows pushed his kitchen's sheet from 1:50 to 1:75, and a workshop measures on the drawing. The sheet is now
  7 pages — plan, technical view, four elevations, cut list — and wall 0 is 1:50 again (273.4 × 238.3 mm, A3).
- **The list groups by size instead of listing every leaf.** A kitchen of thirty fronts has 177 pieces and 49 sizes,
  and a workshop orders «18 قائمة 814», not thirty rows of two. Identical pieces are counted and a last column says how
  many leaves need that size — one leaf's bars not adding up is what a drawing mistake looks like.
- **The pane is on the list, cut to the rebate, not to the opening.** It is the first thing a workshop asks for and the
  one size that cannot be measured off the elevation: a 220 × 740 opening takes a 244 × 764 pane, 12 mm of rebate on
  every side. Eleven different pane sizes in his kitchen.
- Proof on the artifact: exported the fixture; the sheet is 7 pages and page 7 is the cut list at 420 × 280.6 mm
  (`cutpage-in-pdf.png`). 387 tests pass, 0 fail. tsc clean, local build green.
- Not done yet: the hardware schedule (hinges, runners, brackets) and hinge/bracket positions on the elevation. Both
  are waiting on whether he actually orders from cut lists and pricing — no point growing a table he never reads.
## Build 185 — 28 Dec 2026, 14:26
- **The profile section is on the sheet, at a scale it states: 1:2.** The elevation shows a leaf's face and cannot
  say what it is made of — 50 mm of bar looks the same in aluminium or MDF. The section under the unit table states
  the profile the leaves were drawn with, at 1:2: 50 face, 45 deep, 12 rebate, 1.4 wall, and the 12 × 10 grip groove.
  **The scale is real, not a multiplier:** the detail is sized from the scale the sheet itself picked (`scale / 2`
  sheet-millimetres per real millimetre), and because a bigger sheet can drop a scale step, the scale and the detail
  size are solved together before anything is drawn. The first attempt used a fixed 20× and would have printed at
  1:2.5 on a 1:50 sheet while claiming 1:2; it was removed rather than shipped, and this is the fix.
- **The cut list is on the sheet: the bars a workshop orders.** One row per bar per front: which leaf, upright or
  rail, the length to cut, how many, and the cut at each end (45° at every corner). The uprights run the leaf's full
  height, the rails fit between them, and both come from the same `leafSash()` the drawing uses, so the table and the
  wall cannot disagree. Drawer fronts are sashes too and are listed.
- The section and the cut list are emitted outside the mirrored drawing group: the elevation is mirrored because
  along=0 is on his right as he stands in the room, and inside the mirror the profile's face landed on the wrong side
  with every dimension on it.
- Proof: the full wall-0 sheet rendered from the app's own `elevationSvg()` at its declared size (182.3 × 247.1 mm,
  1:75, A3): the section reads «قطاع الضلفة — 1:2» with its four dimensions, and the cut list prints 44 rows.
  `test/aluminium-sash.test.ts` plus the sheet-scale test. 383 pass, 0 fail. tsc clean.
- One test corrected, not weakened: the sheet's width-vs-scale tolerance was a fixed 2.5 drawing units, which is a
  tenth of a millimetre at 1:40 but not at 1:75; it now allows a tenth of a millimetre on paper (`scale / 10`).
## Build 184 — 28 Dec 2026, 14:19
- **Every front is drawn as an aluminium sash.** Four bars — two uprights, a top rail and a bottom rail — around a
  pane, from a stated section: 50 mm bar, 45 mm deep, 12 mm rebate, 1.4 mm profile wall (`src/core/aluminium.ts`).
  The elevations used to draw a leaf as one rectangle with a second rectangle inside it at a made-up 45 mm inset,
  which is a picture frame: the same drawing whether the front is aluminium, MDF or cardboard. The bars are drawn as
  separate pieces with their own joints, so a workshop can see what it cuts.
- **The front is pulled by a grip, not a handle.** This kitchen has no handles, so the grip is a groove cut into the
  top rail of every door and along the top edge of every drawer front — the way an aluminium handleless kitchen opens.
  A 12 × 10 mm groove, drawn on the leaf and on the drawer front.
- **A small front narrows its bar instead of turning into a metal slab:** a 300 mm drawer front with 50 mm bars all
  round has a 200 mm face, and the mitre cannot be cut that tight anyway.
- Proof: same project, same camera, same 1:40 sheet scale, before `el-before-alu-big.png` and after
  `el-after-alu2-big.png` (wall 0, big panel, ×2.0, 390×844 DPR 2). Before: solid leaves with one inset line.
  After: a light aluminium bar down each edge of every door, bars round every glass pane, and a grip band along the
  top of every drawer. `test/aluminium-sash.test.ts` (4 tests) pins the sash geometry and that the elevation emits
  the bars and the grip. 383 pass, 0 fail. tsc clean.
- **Not done yet, and it is the half that goes to the workshop: the section detail.** The elevation shows a leaf's
  face and cannot say what it is made of — 50 mm of bar looks the same in aluminium or MDF. The profile needs to be
  drawn at a stated scale (1:2) on the sheet, and the sheet's own scale is chosen from its final size, so the detail
  has to be sized from that scale: it needs a second pass, not a guessed multiplier. A first attempt is in the
  working history and was removed rather than shipped at a scale it could not state.
## Build 183 — 28 Dec 2026, 14:15
- **The 3D page carries no dimensions at all.** His decision, and he was right about the cause: a sheet puts its
  measurements on the flat pages — the plan and the elevations, where a figure sits beside the piece it measures —
  and the 3D page is the picture the client is shown. Chains had been squeezed into a slanted view for three rounds;
  a figure beside its piece on the page is not beside it on screen, and no camera or offset fixes that. The chain
  group, its per-wall culling and the de-collision pass are removed from the 3D view (146 lines), so the page and
  the interactive technical view are both just the drawing.
- **Proof the sheet loses nothing:** a new test (`test/dimensions-live-in-flat-pages.test.ts`) walks every wall's
  chain and asserts each figure is printed on that wall's elevation page, that the plan prints every wall length,
  and that the 3D view no longer builds a chain at all. 379 pass, 0 fail. tsc clean.
- Proof on the artifact: exported the 4100x3600 fixture without opening the 3D tab; the sheet is 6 pages, page 2 is
  the drawn technical view at 3200x2400 with the whole room in frame and no numbers (`frame-no-chains.png`).
- **Build 182 is superseded.** Moving the chains inside the room fixed the framing and could not fix the overlaps;
  the numbers that were on that page are on the elevations, which is where they were read from anyway.
## Build 182 — 28 Dec 2026, 14:11
- **The technical view's dimension chains moved inside the room**, onto the wall's own inner face and stacking down
  from the ceiling line. Drawn outside the wall they sat beyond the room's own extent: a camera inside the room cut
  them off at the frame edge and a camera outside had a wall between it and the kitchen. The whole drawing and its
  measurements now fit one frame, which is how a kitchen drawing is read anyway.
- **The chain figures are one size on the page** (`sizeAttenuation: false`): a world-sized number printed twice as
  large on the near wall as on the far one.
- **A figure that would land on another is moved up or down the page** before the sheet is captured, the same rule
  the plan uses (`test/dim-collisions.test.ts`).
- Still not right, and recorded as such: along the top edge the rows of two walls still crowd where they project onto
  the same part of the page. The page is drawn and every figure is inside the frame; a few still touch.
- Tests: 376 pass, 0 fail. tsc clean.
## Build 181 — 28 Dec 2026, 14:01
- **The sheet's 3D page is drawn from the design, and it is no longer blank.** Two faults, one behind the other:
  the engineering frame was read back inside the effect that builds the scene — which runs once, before the camera
  preset has placed the camera — so the page was white and stayed white; and the export took whatever that effect
  last stored, so a phone that never opened the 3D tab in technical mode printed an old picture. The capture now
  runs in the frame loop after the frame is drawn (the drawing buffer is readable in that same tick), and the export
  asks the view for a fresh frame before it builds the PDF.
- Proof: exported the 4100x3600 fixture after changing the door finish to UV navy **without opening the 3D tab**; the
  sheet's page 2 now carries the drawn technical view (`pdf-page2-drawn.png`), where build 180 gave a blank white
  3200x2400 JPEG.
- Known and not fixed: at the sheet's 4:3 print aspect the right-hand wall's dimension chain crowds and is cut at the
  frame edge, so the numbers overlap there. The page is drawn; the framing still needs a round.
- Tests: 376 pass, 0 fail. tsc clean.
## Build 180 — 28 Dec 2026, 10:22
- **The elevation panel opens on the wall, not on the sheet's margin.** The zoom level is measured off the drawing
  itself — the wall's own rect scaled to the panel — instead of read off a declared sheet width, and the opening view
  takes the smaller of two fits: the wall filling the panel's width, and the whole sheet fitting its height. The first
  fit alone cut the chain rows above the wall or the table under it on a phone; a drawing that opens with a piece
  missing is worse than one a little smaller.
- **«ملء الحيطة»** sets the width fit on demand, and «١:١» still gives the whole page. Measured at 390×844 and
  360×800: wall 0 opens at ×2.0 with the whole sheet inside the panel, the fit button takes it to ×3.1 with the wall at
  94 % of the panel width and all four chain rows still in view.
- **«بانل أكبر»** hides the plan and gives the elevation the screen (`calc(100dvh - 250px)`), so a wall reads at phone
  size without scrolling the page first. Tapping it again restores the plan.
- **The panel scrolls to the wall's measurement chains, not to the wall's top edge.** The chains above the wall are
  part of reading it — the overall width, the opening's own chain, the two height bands — so the scroll lands on the
  top of that ink over the wall's width, skipping the sheet's header note, title block, legend and scale.
- Tests: 368 pass, 0 fail. tsc clean. Browser checks at both sizes with `e2e/elevchk.mjs` (level, scroll offset, wall
  width against the panel, no page errors).

## Build 179 — 28 Dec 2026, 03:00
- **The elevation panel zooms.** A wall elevation is read for detail — a 600 door, a 20 gap, a drawer stack — and at
  phone width the whole wall in one screen is too small to read any of it. Each panel now carries − / + / ١:١ and a
  level, and two fingers work too, because that is what a hand does on a drawing. Zooming keeps the drawing in the
  middle of the panel: the sheet is mostly margin, and a zoom that starts at the corner shows white.
- The panel itself is taller (64vh, up to 620 px), and the drawing scrolls inside it, so a zoomed wall cannot push the
  wall chips or the export button off the screen. Measured at 390×844: document width stays 390, chips and tools keep
  their place, and a two-finger spread takes the level from ×1.0 to ×1.6.
- Tests: 368 pass, 0 fail. tsc clean.
## Build 178 — 27 Dec 2026, 20:30
- **Three colour channels, separate.** `door` (the leaf), `carcass` (the box) and `sides` (the exposed end panels) are
  three fields with three colours, and changing one does not move the others — pinned by `test/channels.test.ts`. A
  file written before the channels existed opens with the leaf in its old front colour. A hand-picked leaf colour drops
  the preset name, or the preset would put the colour back.
- **The sides are drawn where a run ends.** Each unit body carries two materials: the box is the carcass, the two end
  faces are the sides, and an end that touches the next unit is not a panel and keeps the carcass. The first pass
  painted every end and put a pale stripe between every two doors.
- **The view starts at eye level.** The corner dollhouse is still a button; it is no longer the first thing a client
  sees. A kitchen is looked at standing in it.
- **Light and surfaces.** The key light is 2.6 with a tighter soft shadow, the sky fill 0.52, exposure 1.0; a leaf is
  a lacquer with a clear coat and a roughness that follows the gloss setting, and the worktop carries a polished coat
  and a stronger reflection. The 3D is closer to a room and still not a photograph: the leaf has no map or normal yet.
- **The leaf and the worktop are surfaces.** A CC0 walnut veneer (Poly Haven) gives the leaf its relief and its
  gloss variation — the colour stays the one he picked — and the worktop carries the marble set's normal and polish.
  The first attempt shipped the veneer's roughness map multiplied into the base and every leaf turned grey: a matt
  front became a mirror reflecting a white room. The map came off the leaf; the frame is what caught it.
- **A glazed leaf is glass.** A pale pane in front of a pale wall read as a hole. It now has a tint, a low roughness
  and a strong reflection, and the LED strip inside the cabinet shows through it.
- **No two labels touch on the plan.** A unit's name shrinks to fit its own body, the width line under it goes when
  the name had to shrink, and the finished drawing is read back so any room label that lands on a dimension number is
  dropped. A dimension number is never dropped: the chain is the drawing. Measured in the browser before and after:
  2 collisions, then 0.
- The materials catalogue shows a thumbnail of the surface, not a chip of its colour: a marble reads as a marble
  because of its veins.
- The plan heading names the three channels when he set them: «ضلفة #B33A2B · علبة #2F3E52 · أجناب #5B6B4F».
- Tests: 368 pass, 0 fail. tsc clean.
## Build 177 — 27 Dec 2026, 19:00
- **A materials catalogue by name.** `src/core/catalogue.ts`: 37 porcelain and crystal entries taken from Ceramica
  Cleopatra's published 2024 collections — the maker's name, the Arabic name beside it, and the size where the size is
  part of the product (60.5×121, 60×120, 60×60). Grouped the way a showroom groups them: marble, granite, porcelain
  and ceramic, stone, wood. A client asks for «ستاتواريو 60.5×121», not for a colour.
- **The surface behind a name is drawn, not borrowed.** The textures inside a commercial CAD package are licensed to
  that package; copying them into an app he installs is redistribution. Each entry carries a `look` — base, vein,
  speckle, finish — and `boardTexture()` draws the board with a seeded wander, so the same name draws the same veins
  every session.
- **The name reaches the drawing.** The chosen entry sets the surface's colour and tile module, the 3D and the paper
  view draw its board, and the PDF's plan page carries «أرضية: ستاتواريو 60.5×121 · سيراميك: …» under the project name.
- **The engineering page is print size.** It was a copy of the screen frame (720×946); the renderer is now resized for
  one render and read back, so the PDF page is 3200 px wide against the plan's 2400 — measured in the file: image
  widths `2400, 3200, 2400, 2400, 2400, 2400`.
- Tests: 365 pass, 0 fail (five new in `test/catalogue.test.ts`). tsc clean.
## Build 176 — 27 Dec 2026, 18:30
- **The engineering view is paper.** The technical mode was grey faces under a filmic tone curve, which read as a dim
  render. It is unlit white faces, black edges, no tone mapping, white background — a sheet. Only glass keeps a pale
  tint, because a pane with nothing in it stops reading as a pane. The appliance rule changed with it: a steel fridge
  on a white drawing was the one coloured thing in the frame, and it read as a fault.
- **The sheet opens the kitchen by itself.** Doors and drawers were only open when he turned «افتح الكل» on; the
  drawing now builds with the fronts open and the interiors in, because a closed kitchen says nothing about how it is
  made. Drawer boxes and carcass shelves come from the same `buildScene` internals the coloured view uses.
- **Dimension chains on every wall that has units.** They already stood outside each wall; verified on two camera
  angles (`tech-on.png`, `tech-side.png`) rather than assumed from one frame.
- **The frame leaves the app.** A «صورة PNG للشاشة» button saves the view at the canvas's own size
  (`Kitchen-3d.png`), and the PDF sheet now carries the engineering view as a page: 5 pages became 6, with the paper
  frame taken from the last technical draw (`sheetPdf(p, lastPaperShot())`).
- Tests: 360 pass, 0 fail. tsc clean. The technical-view test that pinned "an appliance keeps its own face" now pins
  the paper rule, with the reason written beside it.
## Build 175 — 25 Dec 2026, 05:25
- **The floor has a thickness.** It was a polygon from -1 mm to 0: a sheet. At a doorway the tiles stopped in a line
  with nothing under them. The slab is 20 mm now, the walking surface still at 0 (`FLOOR_SLAB_MM` in `render3d/scene`).
  Pinned by a test on `buildScene`.
- **The tiled band gets an end cap where it needs one.** A 12 mm cap, only at an end whose neighbouring wall carries
  no tiles. On his kitchen that is 2 caps of 8 ends (`splash-cap-1-1`, `splash-cap-3-0`), which is the point: a cap
  drawn at every corner is a line on nothing.
- **The trim is a choice.** 8, 10 or 12 mm, in the project's aluminium or in white. Read off the mesh: 12 mm and
  `#3c4043` by default, `#f2f1ec` in white. Frames `t-12-alu.png`, `t-8-alu.png`, `t-8-white.png`, `trim-3.png`.
- **One tile in two sizes is said out loud.** `checkProject` returns a `TILE_MISMATCH` warning when the floor and the
  splashback are the same colour but a different module or joint, and it carries both numbers. It shows in the app's
  issues sheet — the button goes from «✓ تمام» to «⚠ 1 مشاكل» and the row reads «الأرضية والسيراميك نفس البلاطة
  بمقاسين: الأرضية 600 مم بفاصل 3 مم، والحيطة 300 مم بفاصل 3 مم» (`warn-issues.png`). A warning that only exists in a
  test is half a feature.
- Tests: 360 pass, 0 fail. tsc clean.
## Build 174 — 25 Dec 2026, 05:00
- **The floor's tile size reaches the 3D.** `finishes.floor.tileMm` was a number in the materials tab that changed
  nothing: the slab was one flat colour. The floor is a polygon in the scene, not a box, so the first attempt (in the
  box loop) never ran — the fault the fix had to find before it could fix anything. The slab now carries a tile at the
  size he typed, a 2/3/5 mm joint, and the floor's own colour, with the repeat counted from the tile in metres
  (`floorTileRepeat`). Frames at the recorded camera: `floor-4.png` — build 173 flat, 600 mm, 300 mm, 300 mm at a
  5 mm joint.
- **The joint is a choice, not a constant.** 2, 3 and 5 mm for the floor and for the splashback; a stored value that
  is not one of the three is read as 3 mm. Frames: `j-3.png`, `j-5.png`, `j-300x900.png`, `j-plain.png` at one close
  camera inside the room.
- **The tiled band has an edge.** Its top was a raw cut tile. It now carries a 12 mm aluminium trim in the project's
  aluminium colour, and only over tiles: a painted band and the bare wall have no edge to cap (`j-plain.png` has no
  trim mesh at all — checked in the scene, not in the picture). First attempt sat 3 mm off the wall, inside the tile's
  own depth, and was invisible in the frame; it is 14 mm out now.
- Tests: 357 pass, 0 fail (four new in `test/floor-tile.test.ts`). tsc clean.
## Build 173 — 25 Dec 2026, 04:05
- **The wall behind the worktop is a tile he chooses.** Item 64. `finishes.backsplash` was a colour with a kind of
  'wall' or 'plain': the band in the 3D was built once with one photo of long white tiles, so the tile row in the
  materials tab changed the label and nothing on screen — the same fault the worktop slab had in build 171. It now
  reads the finish: tiles at 60x30, 60x60 or 30x90 with a 3 mm joint drawn at the size he bought, one plain colour,
  or the wall itself. Measured on his kitchen (band 4100 x 570 mm), read off the mesh's own material: 60x30 repeats
  3.417 x 0.95 over a 384x192 canvas, 60x60 3.417 x 0.475 over 384x384, 30x90 6.833 x 0.317 over 384x1152, plain has
  no map. Frames: `close-tile-600x300.png`, `close-tile-600x600.png`, `close-tile-300x900.png`, `close-plain.png`,
  one camera inside the room (theta 1.5708, phi 1.40, radius 1.0, target 2.05/1.215/0.003), 360x800 CSS at DPR 2.
- **The finish palette was reading every surface, not the finishes.** `Object.values(DEFAULT_FINISHES)` put the
  worktop, the floor, the ceiling and the rest in the base-run palette as unnamed colours, and React keyed ten
  children on `undefined` — the "unique key prop" warning in the materials tab. The palette is `FINISH_PRESETS`, the
  three finishes he starts from. Console errors in a clean render: 1 → 0.
- Tests: 353 pass, 0 fail (five new in `test/backsplash-tile.test.ts`). tsc clean.
## Build 172 — 25 Dec 2026, 03:45
- **The Arabic face travels with the app.** A screenshot of the header showed «اتحفظ» as something that read like
  «انخطأ»: the browser had no Arabic font, so it fell back to one that draws the letters disconnected. The app now
  carries Noto Sans Arabic (400 and 700, woff2, 48 KB and 50 KB) inside its own assets, not fetched from a CDN — an
  APK on a phone with no network has to look the same. The built CSS names the two hashed files, so the face ships
  with the bundle rather than being asked for at runtime.
- Tests: 348 pass, 0 fail. tsc clean.
## Build 171 — 25 Dec 2026, 03:19
- **The worktop is a stone, not a colour.** Item 63 of the conformance list. Five tops, the five he approved: white
  quartz, black granite, beige marble, matte black, and custom. Picking one carries the whole surface — colour,
  veining and gloss — because «جرانيت أسود» is a stone, not a tint with a pattern bolted on. A stored stone decides
  its own colour on the way in, so a file cannot say granite and carry cream; a custom top keeps the colour he typed.
- **The stone reaches the 3D, which it never did.** The worktop slab was built with one fixed cream colour and a
  stone map, so the worktop colour in the materials tab never changed anything you could see: picking black granite
  left a cream top. The slab now takes its colour and its gloss from the finish. Verified on a frame: after picking
  black granite the top reads black in the 3D at the recorded camera.
- Tests: 348 pass, 0 fail (4 new in `test/worktop-material.test.ts`). tsc clean.
## Build 170 — 25 Dec 2026, 03:04
- **The light is set by the kitchen's own colour.** The five levels were tuned on one finish (`#8C7A55`) and a fixed
  set cannot serve a black kitchen and a cream one. Measured at the recorded camera before the change: the dark front
  (`#3A2E22`) read (43,34,28) against a design colour of (58,46,34), and the light one (`#D8CBB4`) (200,194,185)
  against (216,203,180). The lights now carry a multiplier read from the front's luminance — the curve through those
  three measured points, clamped between 0.85 and 2.2 so no project is lit into a white blur.
  Measured after: `#8C7A55` reads (140,123,87) against (140,122,85); `#3A2E22` (64,52,45) against (58,46,34);
  `#D8CBB4` (208,203,195) against (216,203,180) — every channel inside his ±15 except the light kitchen's blue, which
  sits exactly on the boundary.
- **The lesson about pushing, written where it will be read.** `MASTER_PROJECT_MEMORY.md` now carries the rule that
  "uploaded" is not "committed": a batch of six files reported `uploaded: true` and none of them committed, and only
  reading the files back from origin caught it.
- Tests: 344 pass, 0 fail. tsc clean.
## Build 169 — 25 Dec 2026, 02:45
- **One number for one build.** The app showed `#510 · a1b2c3` in its own export tab while Android called the same
  install `1.0.510` — two names for one build, which is how a report and a phone end up disagreeing about what was
  tested. The stamp is now the version name itself, built from the same run number the workflow writes into the APK.
- **Every drawer in a bank comes out a different distance.** Pulled equally, the front above hides the inside of the
  drawer below and the bank reads as a stack of planks with one open drawer in it. Each drawer now comes out 22% less
  than the one above it (420 · 328 · 235 · 143 mm in his kitchen), and a test pins that no two drawers in one unit
  share a pull distance. His ruling, 25 Dec: «مسافات مختلفة … اللي جوّه مختفي، وده عيب عرض».
- **Saved projects are repaired when they are opened, not when they are next saved.** `store.init()` now walks every
  project in IndexedDB, repairs it and writes it back if the repair changed anything. Reconciling on read fixed the
  screen and left the file wrong; the owner's ruling was to repair the files.
- **A flap says it does not open.** A top-hinged front lifts about its top edge, and this view builds every surface
  from a plan polygon plus a height: drawn there it would read as a shelf from the side. When the kitchen has one and
  the fronts are open, the controls now say so in one line instead of leaving a leaf that looks open and is not.
- Tests: 344 pass, 0 fail. tsc clean.
## Build 168 — 25 Dec 2026, 02:31
- **Turning the drawing off takes its dimensions with it.** The dimension chains were removed inside the technical
  block, so they were only ever taken out when the technical view was switched *on*: switch it off and the chain
  stayed hanging over a coloured kitchen, numbers and all. The removal now runs on every render, before the
  technical pass. Measured in the running page (`__three.count('chains')`): **0 → 1 → 0** across off, on, off.
  Before the fix it was 0 → 1 → **1**.
- **The chains are only built in the technical view.** They are a drawing's annotations, and a coloured 3D kitchen
  with a dimension scaffold over it is neither a drawing nor a model.
- Tests: 343 pass, 0 fail. tsc clean.
## Build 167 — 23 Dec 2026, 17:45
- **The 3D reads the colour it was given.** Measured, not judged by eye: on a frame from the recorded camera the base
  front read **(62,51,30)** where the design colour `#8C7A55` is **(140,122,85)** — 44% of it, so a client saw a
  kitchen much darker than the one he drew. The lights are up: hemisphere 0.34 → 1.15, key 0.75 → 1.0, fill
  0.3 → 1.7, window 4.2 → 4.8, exposure 1.0 → 1.18. The same patch now reads **(138,121,85)** — within 2 of the
  design colour in every channel.
- **The floor shadow is 43 levels, not 25.** Floor beside the base run (184,178,164) against the open floor
  (227,226,223). In-room clipping is unchanged at 1.1%, and the 95th percentile moved from 202 to 230: brighter,
  not blown.
- **Nothing else moved.** Materials, the LED mesh, the glass and the geometry are untouched: draw calls stay at 384
  and the frame rate measured 37.2 → 38.6 fps on the same scene at the same camera (headless Chrome, SwiftShader,
  720x946 px).
- **One face still reads short in blue.** In «زاوية العين» the same front reads (128,106,64) against (140,122,85):
  that face is lit by the warm key, and lifting blue on it needs a cooler key or a different tone map, both of which
  repaint the cream walls. Left as a decision, recorded in PENDING_TASKS.
- Tests: 343 pass, 0 fail. tsc clean.
## Build 166 — 23 Dec 2026, 15:51
- **A saved file now carries the colour that is on the screen.** His own project stores base «بنّي» as `#757575` and
  wall «أوف وايت» as `#a6a6a6` — greys. The screen has read `#8C7A55` and `#FFFDF6` since REQ-102, because a preset's
  name wins over a stored colour that disagrees with it, but `serializeProject` wrote the object as it stood: every
  backup he took carried the greys, and anything reading the file from outside the app drew them. Saving now writes
  the two named finishes reconciled.
  Measured on his own project: file before save `#757575` / `#a6a6a6`; screen `#8C7A55` / `#FFFDF6`; file after save
  `#8C7A55` / `#FFFDF6`; saving the reopened file again is byte-identical to the first save.
- **Only the named finishes, and only when they disagree.** A surface with no name has nothing to disagree with, so
  it is written as it stands, and a project with no `finishes` at all stays without one: a save must not quietly
  rewrite a file nobody asked to change. The old round-trip tests still pass untouched, which is the check that this
  is a repair and not a migration.
- Tests: 343 pass, 0 fail (3 new in `test/serialize-finishes.test.ts`). tsc clean.
## Build 165 — 23 Dec 2026, 15:41
- **The LED strips are in the 3D view, and they cost one draw call.** They were left out of it on purpose: drawn
  as their own surfaces they read as bright rods running the length of a run. They are back, merged: every strip in
  the room — 27 under the wall units, 26 inside the glass fronts — is one mesh with one emissive material. No
  PointLight and no RectAreaLight was added; a light per strip would put real lighting in every unit of the room.
  The technical view still leaves them out, because a drawing has no lighting in it.
- **Measured on the scene he opens, at the recorded camera** (`theta 1.5708 · phi 0.2347 · radius 5.902 · target
  2.05, 0, 1.8`), 720x946 px from the live WebGL path, headless Chrome on SwiftShader:
  draw calls **409 → 384** (-25: 26 separate glass-front strips became one mesh, and the 27 under-unit strips ride
  along in it), triangles **14,768 → 15,092**, frame rate **15.7 → 16.5 fps**. It went down in neither, so no
  toggle was added: his rule was a toggle only past a 5 fps drop.
- **`__three.perf(ms)`** measures a frame: one render's draw calls and triangles, then the frames the browser
  manages over `ms`. A feature that looks free in the code still costs a draw call per surface on a phone, so the
  number is taken from the running page and not from reading the source.
- Tests: 340 pass, 0 fail. tsc clean.
## Build 164 — 23 Dec 2026, 09:25
- **The floor takes the shadow again.** It had been switched off because the live view went black with it on, and a
  room without it is units floating on a flat plane with nothing under them — which is the flatness he complained
  about. The shadow camera is fitted to the room and the normal bias raised, so the same floor holds the key light's
  crease without acne. Measured, not asserted: same project, same camera (theta 1.5708 · phi 0.2347 · radius 5.902 ·
  target 2.05, 0, 1.8), same view, same phone frame — the deployed 1.0.452 renders a flat floor with no shadow under
  any unit; this build renders a soft key shadow across the floor and a contact shadow under the base run. Both
  frames shot in the live WebGL path at DPR 2, canvas 360x473 CSS (720x946 px), 0 page errors.
- **A camera for one piece of the scene.** `__three.focus(name, radius, theta, phi)` frames a named mesh. It exists
  because two attempts to close up on a drawer put the camera inside a carcass and came back as a brown door: a bad
  instrument, which proves nothing about the thing being looked at.
- **The reveal a sink front owes is counted per gap.** The width check charged a flat FRONT_GAP as if a gap between
  two leaves were always owed, so a single leaf filling its opening exactly was accused of being 2 mm wide of it.
  The rule shipped in build 163; its test lands here: one leaf owes none, two leaves sharing one gap owe none, a leaf
  genuinely wider than its opening still fires.
- Tests: 340 pass, 0 fail. tsc clean. Bundle `index-Dpkk5-Wn.js`.
## Build 163 — 23 Dec 2026, 04:48
- **A pulled drawer is a box, not a plank.** The front came out on its own and there was nothing behind it, so a
  drawer bank read as a ladder of thin boards. A drawer now brings its bottom and its two sides out with the front,
  so the inside is there to see. The front plate is unchanged: it is the same 20 mm front, moved.
- **No pool of light on the floor.** The technical view's surfaces were standard materials, and a standard material
  puts a broad specular highlight under the key light: a white blob in the middle of a drawing that has no lighting
  in it. Every surface in that view is now a Lambert material — shaded, not lit — and the highlight is gone.
- **A door reads as a panel, not paper.** A 20 mm edge is one pixel at phone size, so an open leaf and the carcass
  behind it were the same value and the door vanished into the box. Fronts now carry their own grey, a shade off the
  carcass, in the technical view.
- **A leaf opens only as far as it fits.** Every leaf is turned against the units across the room and against the
  leaves already opened; the widest of 75, 45 and 20 degrees that does not pass through anything wins, and a leaf
  that fits at none of them stays shut. A door drawn through a cabinet is a drawing that lies about the kitchen. A
  front with no hinge recorded alternates down the bank, so a pair of doors opens away from each other.
- Tests: 340 pass. tsc clean.
## Build 162 — 23 Dec 2026, 04:35
- **The doors open, the drawers come out, and the inside of a cabinet exists.** In the 3D view the fronts are now
  built open: a leaf turns about the edge it hangs on (75 degrees), a drawer front slides out along the wall's own
  normal, and every carcass the view can see into gains the shelves behind it. Three controls: «الدرف مقفولة»،
  «كله مفتوح»، «الباب المحدد» — the last one opens the picked unit alone, because a workshop asks for a particular
  shape of the same kitchen.
- **It is the same scene, built differently, not a second model.** The swing is resolved in `buildScene`, in the
  front's own plan points, so the view draws an open door with the code it already has for a closed one: same
  materials, same edges, same picking. The closed scene is byte-identical to what it was (pinned by a test), and a
  carcass never moves.
- **See-through carcasses.** «الخزائن شفافة» in the technical view: the same grey at 28% with the edges left solid,
  so a unit reads as a shape with a shelf inside it instead of a lid. Fronts stay opaque; the option is disabled
  outside the technical view, with the reason under it.
- **Two bugs found and fixed on the way, both the same shape.** The technical view's grey is one shared material, and
  two places still wrote a finish colour into whatever material a mesh happened to carry: the box update path and the
  sink/LED tints. On the first rebuild the shared grey became the wall's cream and the whole room rendered beige; the
  LED tints multiplied it down to black. Both writes are now skipped in that view, and the shared material is never
  disposed with a mesh that happens to use it.
- Tests: 340 pass (4 new, `test/swing.test.ts`). tsc clean.
## Build 161 — 23 Dec 2026, 04:00
- **The technical view carries dimension chains.** Along the top of every wall, outside the room, as one continuous
  line with a tick at every break and the width of each piece on it — the way his reference draws them, and the way a
  workshop reads a drawing: a number that is not on a chain is one you have to trust instead of measure. The numbers
  are not computed here: they come from `elevationChain(project, wall)`, the function the printed elevations already
  use, and `frameToWorld()` puts them on the wall, so the sheet and the view cannot disagree. One row per tier (base
  run, then the wall units above it), every figure the same size, and a chain disappears with the wall the cutaway
  removes. A test pins that the chain is the sheet's own data rather than a second implementation.
- Tests: 336 pass (2 new). tsc clean.

## Build 160 — 23 Dec 2026, 03:50
- **The technical view exists, and it is a display mode on the 3D view, not a second drawing.** «العرض الهندسي»
  sits beside the ceiling switch. It keeps the geometry and the camera exactly as they are and takes the finish
  colour off every surface: carcasses, fronts, worktops, the splashback and the floor become one flat light grey
  with their edges drawn in dark grey; the walls stay solid grey — what lets you see inside is the cutaway that
  already hides the near wall, not a transparency — and the ceiling is not drawn at all, because his reference is
  open-topped and a lid, filled or outlined, reads as geometry that failed to load. An appliance keeps its own face
  (the hob stays black, the fridge its steel) and a window keeps its glass, tinted light blue-grey so the pane reads
  as a pane on white. Shadows are off in this mode: the outlines carry the form. The ceiling switch is disabled in
  this mode with the reason under it, since the mode does not draw one.
- **Why the first attempt rendered identically to the coloured view.** The materials were only set in the branch
  that creates a mesh, and by the time the switch was pressed every mesh already existed, so the loop took the
  update path and left the old materials in place. The mode now clears and rebuilds the meshes when it changes, and
  the pass runs over every mesh the build owns, so no surface is left in its finish colour.
- **A before/after pair can now be shot at a recorded camera.** The presets re-frame themselves to the room, so the
  earlier pair was not taken from the same place twice. `__three.setOrbit()` puts the camera exactly where a
  recorded frame was taken and `__three.probe()` reports what is actually in the scene; the pair in this build is
  `theta 1.5708 · phi 0.2347 · radius 5.902 · target (2.05, 0, 1.8)` for both frames. A third frame from «زاوية» is
  in the same run, because the reference is a perspective corner view.
- Tests: 334 pass (5 new, `test/technical-view.test.ts` pins the rule per surface kind). tsc clean.
## Build 159 — 23 Dec 2026, 03:45
- **The built app is now loaded in a real browser on every push.** The unit tests never open `dist/`; a bundle that
  throws on boot, a tab that no longer mounts or an import that silently fails would have reached the APK with
  every test green. `test/browser/smoke.mjs` boots the built app in headless Chrome, imports his 3000x2400 project,
  checks the room size comes back, the plan renders and the 3D canvas mounts, and fails the build on any page error.
  It runs in CI against the same `dist` the site and the APK ship.
- Tests: 329 pass. tsc clean. Smoke test green locally against the built bundle.
## Build 158 — 23 Dec 2026, 03:40
- **The documentation tells the truth again.** `README.md` still opened with "no UI, no 3D and no PWA shell yet"
  and "35 tests", and `NEXT-PHASE-PROMPT.md` was the Phase-2 brief from before the UI existed. Both now describe the
  app that is shipped: 329 tests, version 1.0.422, the decided behaviour rules, and the approved roadmap with what
  is done, what is blocked on the owner, and what is next.
- Tests: 329 pass. tsc clean. Documentation only.
## Build 157 — 23 Dec 2026, 03:35
- **The reveal a sink front owes is one per gap between leaves.** `frontProblems` charged a flat `FRONT_GAP` for
  every sink unit, as if a gap between two leaves were always owed, so a fresh 600 sink unit with one door reported
  «leaves 596.0 mm, opening 596.0 mm» — 2 mm wide of an opening it fills exactly. It is now `FRONT_GAP x (leaves - 1)`:
  one leaf owes nothing, two leaves owe one reveal. A front genuinely wider than its opening still fires, and the
  regression test covers all three cases.
- Tests: 329 pass (1 new). tsc clean.
## Build 156 — 23 Dec 2026, 03:30
- **A leaf that fills its opening exactly is not a broken front.** `frontsProblemData` measured explicit leaf
  widths with the edge reveals added a second time, so a leaf of 596 against an opening of 596 was reported as two
  millimetres short of a unit it fits exactly — a red problem badge on work that is fine, on two of his files.
  Explicit widths are now accepted when they fill the opening outright or when they are the sink layout with one
  reveal between the leaves; a front that genuinely does not fit, a leaf larger than its opening, and a leaf count
  that cannot be built are all still reported. Pinned in `test/fronts.test.ts`, which also asserts that every unit
  type the app can create passes its own validator on the defaults it ships with.
- **The offline cache has a test.** `test/sw-cache.test.ts` runs the worker in a sandbox with a fake CacheStorage
  and asserts that the cache name is derived from the version, that install precaches the shell, and that activate
  deletes every cache that is not this build.
- Tests: 328 pass (4 new). tsc clean.
## Build 155 — 23 Dec 2026 (built on origin de941ca)
- **The cutaway takes the units with the wall.** A wall the camera stands behind was cut away, but the cabinets on
  it stayed, so from a near-parallel corner the kitchen sat behind its own carcases: the back of the base run as a
  brown band and the back of the wall units as a pale mass. Everything standing on such a wall now goes with it, on
  the same test the wall uses (dot > 0.05), updated with the camera rather than only when the view changes.
- **The corner view cannot swing behind the kitchen.** The azimuth is clamped to the widest stretch of the plan that
  carries no unit — the side of the room facing the kitchen — with a 10 degree margin at each end, read from the
  project's own unit bearings, so a one-wall kitchen and an L have different limits. No units, no limit; units round
  three sides or more, no limit. The stop is hard: the view stays where it stopped. `azimuthArc()` is exported and
  pinned in `test/flap.test.ts`.
- **Flap door («قلاب»).** A wall unit can be a flap: one leaf across the whole front, hinged on the top edge, the
  unit's own face, no drawer box. On the sheet the hinge mark is the existing mark turned across the top edge, and
  the unit's table row ends with «قلاب». No new symbol.
- **A unit number never sits on a hinge mark.** The tag now takes a corner the fronts are not hinged on, drops to the
  bottom row for a unit hinged on both sides, and drops below a flap's top-edge mark. The annotation moves, the
  drawing does not.
- **PDF pages are centred on their own page.** `fit()` used the A4 constants to centre an image on a page of any
  size, so every elevation of a wider sheet started outside the page and lost its title and dimension lines at the
  top and left. Pinned in `test/pdf.test.ts`.
- **The offline cache is versioned and cleans up after itself.** Separate shell and asset caches, a name that carries
  the build, the shell precached at install, every other cache deleted on activate, page loads network-first with a
  fallback to the shell cached with them. The old worker used one fixed name, precached nothing and deleted nothing,
  so after an update the first offline open could serve an index.html asking for a bundle no longer cached.
- Tests: 324 pass (6 new). tsc clean. Build ok.
## Build 154 — 23 Dec 2026, 00:05 (local build)
- **The ceiling switch means something in every preset (D29).** It was forced off in «زاوية» and «من فوق», so in two
  of the three presets the control did nothing at all. It now draws whenever it is on, in every preset, and the one
  place it cannot apply is «من فوق» — that camera looks straight down, so a ceiling is a slab over the whole drawing.
  There the button is visibly disabled and says why, instead of looking live and being ignored.
- **What he sees today does not change.** The switch starts off in «زاوية», which is the view the app opens in, so the
  default corner frame is pixel-for-pixel what it was; switched on there, the ceiling draws (the slab across the top
  of the frame is his call, not ours).
- **The near-wall cutaway is untouched.** Which walls the corner camera looks through is a question for him, and
  nothing was changed while that answer is outstanding.
- Checked at 360×800 CSS, DPR 2 (720×1600 buffer) on his own project: corner default, corner with the switch on, and
  «من فوق» with the disabled control and its reason. tsc clean, 318 tests pass.
## Build 153 — 22 Dec 2026, 23:56 (local build)
- **Every unit carries a number, and its row in the table starts with it (D13).** The table was a list of names:
  a workshop could read «قاعدة · عرض 900 مم» and have no way to find that unit on the drawing. Each unit now has a
  filled tag with its number in its top corner, and its row reads «3) قاعدة · …». The count runs along the wall,
  base run first, then the uppers, and skips the 20 mm separators, which are spacers rather than items to build.
  The table is sorted by that number and fills a column top to bottom before moving to the next, so it reads 1, 2,
  3 … instead of 3, separator, 1, 10, 8.
- **The room's size is on the sheet, from the room and not from the project name (D26).** The title block printed
  «المشروع: Kitchen» because that is what the project is called, and the two room dimensions only appeared when the
  name happened to contain them. A new «الأوضة» row takes the two lengths from the room itself, so the size survives
  any rename. A non-rectangular room keeps its size per wall, where it is already printed.
- **An empty revision prints nothing (D27).** The block filled a revision nobody wrote with «أ», which printed as a
  bare bar after the colon on every sheet. The row is now left out until a revision is actually set.
- **Glass is not an appliance (D28).** Glass panels were a pale blue outline over a pale blue fill, close enough to
  the appliance's steel that a workshop could not tell them apart at a glance. Each glass panel now carries the
  diagonal mark of glazing, the key carries a «زجاج» swatch with the same mark, and the swatch is keyed only on a
  wall that draws glass. The key row also tightens its spacing above four entries, so the five-entry row on his
  wall 3 (سفلي · علوي · زجاج · جهاز · فراغ ركنة) stays inside the sheet.
- Checked all four walls of his kitchen and all four of the sample as whole sheets at print size, plus a zoom on the
  take-off table and on the key row.
- Tests: 318 pass (a new one pins the numbering per wall against the units actually drawn, and the title-block test
  now pins the room row and the absent revision). tsc clean.
## Build 152 — 22 Dec 2026, 23:45 (local build)
- **One wall number on the sheet, and it is the 0-based index (D23).** The facing line at the top printed `wall + 1`
  while the title block printed `wall`, so every sheet named its wall twice with two different numbers. The facing
  line now prints the same 0-based index the title block does: «حيطة 0» is the window wall, which is how he names
  walls, and the app's own messages («الحيطة 0 مليانة») already used that number. The page count «لوحة: 1 من 4» stays
  1-based, because it counts pages, not walls.
- **The appliance tone is named in the key (D24).** Appliances draw in a steel tone and nothing on the sheet said
  what the colour meant. The key carries a third swatch, «جهاز», filled by the same `.app` rule that fills the
  appliance, so the two cannot drift apart. It appears only on walls that actually draw an appliance: his kitchen
  keys it on walls 1 and 3, not on 0 and 2. The drawing and the key now share one predicate (`drawsAsAppliance`).
- **The project line keeps the model order of the dimension pair (D25).** «مطبخ 4100×3600» printed «3600×4100» on
  walls 1 and 3: the line runs right to left, so the bidi algorithm read the numbers either side of × as a run in
  its own direction. An LRM either side of the × holds the pair in model order on every wall. Two earlier attempts
  (a U+2066 isolate, then `direction`/`unicode-bidi` on a `tspan`) did not fix it; only the rendered sheet proved it.
- Checked all four walls of the sample kitchen and all four of his own kitchen as whole sheets at print size, plus a
  zoom on the key row.
- Tests: 317 pass (three new ones pin the 0-based number against the title block, the swatch against the appliances
  actually drawn on every wall of both kitchens, and the LRM in the project line). tsc clean.
## Build 151 — 22 Dec 2026, 23:32 (local build)
- **An appliance is not drawn as a cupboard (D10).** The fridge was a tall unit named «تلاجة» drawn in the cabinet's
  own wood colour with two door leaves, so a workshop could read it as a cupboard to build. `applianceKindOf` now
  recognises a tall unit by its name too, and the elevation draws an appliance in a steel tone with one line where
  its doors meet and its own name across the face: no leaf, no infill, no handle. The schedule line says it in words:
  «تلاجة · جهاز — مش خزانة، مفيش أبواب». Explicit fronts on a unit still win, so an appliance set into a cabinet
  keeps the doors the user gave it.
- **A drawer front is a front, and a corner leg is a cabinet (D11).** Drawer fronts were filled white and read as
  empty slots in the carcass; they now take the unit's own colour. A corner leg was a bare rectangle; it now carries
  the same inset face and door split a straight unit has.
- Checked wall 0 (washer, cooker, drawers) and wall 3 (the fridge, the unit above it, the corner upper) as whole
  sheets at print size, plus a zoom on the fridge and the corner.
- Tests: 314 pass (a new one pins the appliance drawing, the corner face and the drawer fill). tsc clean.
## Build 150 — 22 Dec 2026, 23:21 (local build)
- **The key row is under the set-out dimension, not through it (D15, second pass).** The last set-out row's line
  crossed the tops of the labels: the row was at -1110 mm and the label baseline at -1255, which leaves the Arabic
  ascenders under the line. The key now drops 300 mm below the last set-out row and the take-off table moves down
  with it, so the two never meet. Verified by eye on all four walls at print size.
- **The clearance is keyed only when it is drawn, and it is drawn whenever a reveal exists.** The strip used to be
  marked only when it ran up to the ceiling, so a kitchen whose uppers stop at 2240 under a 2700 ceiling could never
  show one, and the key promised a symbol that was nowhere on the sheet. The marking now follows the opening's own
  height. His kitchen has no reveal at all (the uppers butt against both window edges), so wall 0 shows no red and
  keys none; a 100 mm reveal was made on the same kitchen to prove the symbol, the «خلوص 100» label and the key
  swatch all appear.
- Checked wall 0, 1, 2 and 3 as whole sheets, scaled, four edges visible.
- Tests: 313 pass (the D15 test now pins both states and the key's distance from the set-out row). tsc clean.
## Build 149 — 22 Dec 2026, 20:14 (local build)
- **Red on the elevation means one thing again (D15).** The uppers were drawn with the clearance's own red outline
  (`stroke:#B4552A` over a diagonal hatch), so on a wall with no window the upper run still carried the colour the
  key called «خلوص الشباك». The uppers are now a plain light tint with a dark outline, and the clearance is the only
  red hatch on the sheet.
- **The key shows only what that wall has.** The clearance swatch appears on a wall with a window, the corner-void
  swatch only when a corner void is actually drawn, and the items close up instead of leaving a hole. Wall 1 (a door,
  no window) now keys «سفلي · علوي» only.
- **The key row no longer lands on the dimension chain or the take-off table.** The three labels used to sit at a
  fixed offset from their swatches and ran through the set-out dimension above them and into the table below; each
  label now sits beside its own swatch in a band of its own.
- Verified by rendering wall 0 and wall 1 of the sample kitchen at print size: the key row is clear, wall 0 keys the
  clearance, wall 1 keys nothing red, and no clearance strip is drawn on the wall with no window.
- Tests: 313 pass (a new one pins the key and the uppers' colour). tsc clean.
## Build 148 — 22 Dec 2026, 15:52 (local build)
- **The version ring stops being a five-second ring.** It kept the last five SAVES, and a drag is dozens of saves, so
  five seconds of work emptied it while the list still looked like protection. It is now two things: one row that
  always holds the state just before the current one («آخر تعديل قبل الحالي»), and five snapshots spaced at least
  three minutes apart. The gap is measured against the newest snapshot, so ten minutes of continuous editing still
  gets a snapshot every three minutes; a big change (three or more units, a wall or the ceiling moving more than
  200 mm, an opening added or removed) takes one at once. Measured at 360x800: five ceiling edits in 3.5 seconds
  left one previous row and no new snapshot; the list shows time, size and unit count on every row.
- **The list says what it is.** A line under the versions now states that these copies live on the phone and go with
  the app, and that the real save is the backup above. The export tab says «الحفظ الحقيقي: ملف بره الموبايل» above
  the buttons, so the backup does not read as one more export among eight.
- The pure ring logic moved to `src/ui/versions.ts` (plan, gap, big-change thresholds), so it is tested without a
  browser: 312 tests, 5 of them new.
- Tests: 312 pass. tsc clean.
## Build 147 — 22 Dec 2026, 15:44 (local build)
- **One number convention in the Arabic screens (D9).** The tab reads «3D» like the buttons under it, and the last
  Arabic-Indic digits in the UI are gone: «ضلع 1 / ضلع 2», «عمق 1 / عمق 2», «20 سم» in the sink hint, and the two
  catalogue and sample names «ركنة 135 سفلي / علوي». Every number on the five screens is now a Latin digit, the same
  way the millimetres, the tape and the tab are written. The input field still accepts Eastern digits and converts
  them (`widgets.tsx`), because that is what an Arabic keyboard types.
- Checked at 360x800 DPR 2 on the sample kitchen: the tab bar reads «الأوضة · الوحدات · الواجهات · الخامات · 3D ·
  التصدير», and a scan of the visible text on the room, units, elevations, materials and export tabs finds no
  Arabic-Indic digit at all.
- Tests: 307 pass. tsc clean.
## Build 146 — 22 Dec 2026, 15:36 (local build)
- **The bottom of a tab is not under the tab bar any more.** The panel's last line - the versions list's storage
  line, the last row of any long tab - sat flush against the tabs. The panel now ends 26 px above them and the
  scroll respects that padding, so the last row can be read and tapped.
- Tests: 307 pass. tsc clean.

## Build 145 — 22 Dec 2026, 15:28 (local build)
- **The materials screen: the client can now give the kitchen his own colours.** Until now the file carried the
  surface fields but the app exported the defaults, so every kitchen came out with the same stone, floor and
  aluminium. The materials tab has a new «الأسطح والخامات» section: the marble (colour, plain or veined, the vein
  colour and its density), the floor (colour, tiled or plain, tile size), the splashback (colour, or «زي الحيطة»),
  the carcass, the ceiling, the aluminium, the appliance family (light steel, dark steel, black, white) and a gloss
  for each of the fronts, the worktop, the floor and the walls. Every control writes through `setFinishes`, which
  merges over what the project already has, so changing the marble never drops the floor.
- Tests: 307 pass (a new test pins the merge and reads the change back out of the exported scene). tsc clean.

## Build 144 — 22 Dec 2026, 15:22 (local build)
- **The plan fits its whole drawing on a phone (D8).** The view fitted the SVG's own viewBox, which is the room; the
  dimension chains sit outside it, so on a 360x800 screen the top band was cut and the window's 1200 was not on
  screen at all. The fit now measures the rendered drawing's real bounds (getBBox), which include the chains, and
  falls back to the viewBox only if the drawing is not laid out yet. Checked on the sample kitchen at 360x800: 4100,
  1400, 1200, 900, 600, 200 and the wall chains are all inside the canvas.
- **The export button says what it gives.** «نزّل المشروع .kcad.json» read as a stray full stop; it is now
  «نزّل ملف المشروع (.kcad.json)».
- Tests: 306 pass. tsc clean.

## Build 143 — 22 Dec 2026, 15:18 (local build)
- **The exported file carries every surface, so the renderer invents nothing.** The render pipeline built a palette
  from the two cabinet finishes and filled the rest with neutrals: the floor, the marble, the carcass, the ceiling,
  the splashback, the aluminium and the appliance family were all guesses. `finishes` now holds all of them, with
  today's drawing written down as the defaults so an old project opens unchanged:
  `worktop {colour, kind: plain|veined, veinColour, veinDensity}`, `floor {colour, kind: tile|plain, tileMm}`,
  `backsplash {colour, kind: wall|plain}`, `carcass`, `ceiling`, `glassFrame`, `appliance {family}` and
  `gloss {fronts, worktop, floor, wall}` (matt/satin/gloss per surface).
- **A window carries its own frame and glass.** `openings[]` in the export now has `frameColour`, `mullions` and
  `glassTint`, so every window is not the same default aluminium.
- Every field is reconciled on load: a file that leaves one out gets the default, and a colour that is not a hex
  falls back instead of painting something nobody chose.
- Tests: 306 pass (a new test pins every surface to a real hex, the marble's veining, the floor's joint, the
  appliance family and all four gloss values). tsc clean.

## Build 142 — 22 Dec 2026, 15:00 (local build)
- **Each appliance reads as itself.** One steel colour for every appliance made a tall brown cabinet look like the
  fridge. Now a fridge and a hood are brushed steel, a washer is white enamel and a hob is black glass, each with its
  own roughness and metalness; a cabinet stays the run's colour. The client's rule - appliances carry their real
  material, never the unit colour - is in the code, not in a note.
- The window stays glass, the floor and walls stay flat colour, and no surface takes a texture inside the app: the
  realistic picture is made from the exported file, not in the WebView. That is the division agreed on 22 Dec.
- Tests: 305 pass. tsc clean.

## Build 141 — 22 Dec 2026, 14:58 (local build)
- **The release build is unblocked: the adaptive icon step is pulled.** Run 316 built the site and failed the APK job
  at `Build release` (gradle/aapt2). The only change in that job since the last good APK was
  `scripts/android_icons.py`, so it is out of the workflow and the plain mipmap PNG step that shipped through build
  136 is back. The script stays in the repo with its reason; it goes back once the resource error is read.
- Tests: 305 pass. tsc clean.

## Build 140 — 22 Dec 2026, 14:50 (local build)
- **The scene export carries how each unit is set up, so a renderer never guesses.** The Blender script read a
  missing door type as glass for every upper and the guess spread to the base run. `units3d[]` now carries
  `doorType`, `glass`, `leafTypes`, `leafWidths`, `drawerAt`, `drawerHeights` and `applianceKind`, every one of them
  straight from the app's own unit - null when the app leaves it at its default, so "missing" can never be read as a
  choice. `fronts` was already there and stays the authority for the leaf-by-leaf layout.
- Tests: 305 pass (a new test pins all seven fields and checks a cabinet reports no appliance). tsc clean.

## Build 139 — 22 Dec 2026, 14:48 (local build)
- **The render button on a real phone.** The user pressed it and got the loading state, then «الرندر مش شغال على
  الجهاز ده». The picture was made; it could not leave the app. Three fixes: the canvas readback falls back to
  `toDataURL` when `toBlob` answers null (an Android WebView does that more often than a desktop browser); a failed
  2000x1500 still is retried at 1200x900 before giving up; and the Capacitor write is tried with the Blob and then
  with the same bytes as base64, because the native side wants the string. A picture that was made but not saved now
  says so («الصورة اتولدت بس مقدرتش أحفظها أو أبعتها») instead of blaming rendering.
- **The window is glass.** Openings were built with the wall material: an opaque pale slab, with the frame bars, the
  sill and the sky card behind it all invisible. Glass has its own material now - transparent, near-smooth, untinted.
- **The floor's gloss is a surface.** Roughness up so the highlight breaks up instead of pooling in one blob.
- **Textures on the floor and walls are OFF again, with the reason.** With the floor and wall maps assigned, the live
  view on the phone went near black while the still of the same scene stayed light - tested with the shadow map on
  and off and with the floor receiving shadows or not. A surface that darkens only in the live path cannot be shown
  to a client; flat colour until the cause is found. This is the one open defect of the batch.
- Tests: 304 pass. tsc clean. Build ok. None of the device-path changes has run on a handset yet.

## Build 138 — 22 Dec 2026, 14:39 (local build)
- **The window is glass.** Openings were built with the wall material, so a window was an opaque pale slab - the
  client's "solid blue rectangle" - with the frame bars, the sill and the sky card behind it all invisible. Glass now
  has its own material: transparent, near-smooth, untinted by the finish colour, and the per-box pass leaves it alone.
- **The floor's gloss is a surface, not a smear.** Roughness up (0.72 -> 0.88 on the polygon path, 0.9 on the box
  path) so the highlight breaks up instead of pooling in one long blob.
- **The ceiling: tried and reverted, with the reason recorded.** Drawing it in the corner view turned the picture into
  one grey slab over the whole room, because that camera looks down from above the room. Closing the room is a camera
  change, not a ceiling toggle. The render is the evidence.
- Tests: 304 pass (a test pins the corner view's ceiling decision and says why). tsc clean. Build ok.

## Build 137 — 22 Dec 2026, 14:35 (local build)
- **The 3D view reads as surfaces, not as a sketch.** The PBR sets were loaded on every start and reached exactly one
  mesh: the tile band. The floor, the walls and the ceiling were drawn as flat colour with a roughness number, which
  is why the view looked unlit whatever the three lights did. The floor now carries its map, roughness map and normal
  map; the walls carry the plaster relief with a light plaster colour (the plaster albedo map is dark and blotchy and
  read as a dirty brown wall, so the tone comes from the colour and the surface from the maps).
- **The floor takes the shadow.** It was pinned to `receiveShadow = false` to hide the key light's crease across the
  room, and that also removed every contact shadow: units floated on a plane with nothing under them.
- **The floor is light, not brown.** The bundled `terrazzo_tiles` set is a dark brown terrazzo; his floor is light and
  glossy, so the floor reads the light tile set at a floor repeat. Whether the client wants terrazzo or light tile is
  his call, not the build's.
- Tests: 303 pass. tsc clean. Build ok. The still from the render button on the sample kitchen is the evidence, not a
  screenshot of the canvas.

## Build 136 — 22 Dec 2026, 14:30 (local build)
- **The 3D tab's own defects, from the client's phone.** The four wall views were a chips row that ran off the right
  edge, so «قبل حيطة 4» printed clipped; they are a 2×2 grid of buttons and every label is whole. The note under the
  render button printed twice (the second line repeated the note's first sentence when nothing was selected); it now
  says «دوس على أي وحدة في العرض تحددها». The tab is called «3D» everywhere - it was «٣د» while the export button
  said «3D». The issues button was a bare «✓»; it now reads «✓ تمام» or «⚠ n مشاكل».
- **The sample project's name is Arabic.** It was «Kitchen» and printed that way in the sheet's title block, in an
  Arabic app.
- Not fixed in this build, and named so it is not mistaken for done: the canvas leaves a large empty band under it,
  and the floor and walls render flat in an empty room (the PBR sets do load - 15 files - and the still renders a
  41 KB PNG, so the next step is the floor mesh's material, not the lights).
- Tests: 303 pass. tsc clean. Build ok.

## Build 135 — 22 Dec 2026, 14:20 (local build)
- **The launcher icon is written where the launcher actually reads it.** Capacitor's Android template ships an
  adaptive icon: on Android 8+ the launcher reads `mipmap-anydpi-v26/ic_launcher.xml` (background + foreground
  layers), and the plain `mipmap-*dpi/ic_launcher.png` files are only the pre-8 fallback. The old step wrote the
  picture into those PNGs alone, so the icon was inside the APK and still not on the home screen. New
  `scripts/android_icons.py` writes all of it: the two adaptive XMLs, `values/ic_launcher_background.xml` in the app's
  own dark, the foreground at 108dp with the artwork inside the 66% safe zone (a full-bleed foreground comes out
  cropped), and the legacy square and round icons at 48/72/96/144/192.
- **The five versions tell each other apart.** The list printed to the minute, so five saves in one minute all read
  the same; it now prints to the second and adds what is in the version (units and size in KB).
- **The sheet says who it is for and when it was printed.** Two new title-block rows: «العميل» (a new optional field
  on the project, editable from the projects sheet) and «التاريخ», so two sheets for two clients are not identical
  and a workshop can see a stale print.
- **The header numbers the wall the way the title block does.** It said «حيطة 0» for the first wall; the title block
  already said «1 من 4». Both now say the same number.
- Tests: 303 pass (a new test pins the client and the date rows, including the dash for a project with no client).
  tsc clean. Build ok.

## Build 134 — 22 Dec 2026, 14:05 (local build)
- **The levels column: a name never carries a bare number that is not the row's level.** The column already bound
  every name to the height it belongs to, so the row +2300 lists the rows that end there - but it printed them as
  «قمة عليوي 1500» and «قمة عليوي 1850», and a fitter reading +2300 takes 1500 for his level. Every name that carries
  a height now prints it in brackets: «قمة عليوي (1500)». The only bare number in a row is the row's own level.
  Chosen over dropping the numbers (option أ as first stated), because two upper rows that end on the same level
  would then print the same name twice and say which is which to nobody.
- **The sheet ends below the take-off table, not on its last row.** The table's bottom sat 210 drawing units inside
  the viewBox, and at A3 the last row still came out sliced at the edge; the margin under the table is now 520.
- **The levels column is set in the chain's type size** (66, was 58) so it reads at A3 without leaning in.
- **The backup notice no longer promises protection it cannot keep.** The button already hands the file to the
  Android share sheet (Filesystem cache + Share), so the copy can live in Drive, Files or WhatsApp; the notice now
  says that, and says the versions kept inside the app are deleted with it.
- Tests: 302 pass (the level-label tests now pin the bracketed form; the sheet-width test compares the printed width
  with the viewBox width and allows 2.5 mm, the rounding of a tenth of a millimetre at 1:40). tsc clean. Build ok.

## Build 133 — 22 Dec 2026, 14:00 (local build)
- **The app icon is drawn, not borrowed.** A drawing sheet with the L-shaped run on it and one dimension line under
  the plan: the two things the app does, at a glance, at 48 as well as at 512. Colours are the app's own - the base
  colour #8C7A55 and the off-white #FFFDF6 on the dark shell #1E262E.
- **The icon is a script, not a binary nobody can edit.** `scripts/icon.py` draws it with Pillow at 512 and 192, and
  the workflow runs it before the web build in both jobs, so the icon on the site and the icon inside the APK come
  from the same code. Chosen after three proposals were rendered at the real launcher sizes (48/72/96/192) and read
  at 48 first: the sheet and the L survive the small size, the arrow-only and the 3D-block versions did not.
- Tests: 308 pass. tsc clean. Build ok.

## Build 132 — 22 Dec 2026, 13:45 (shipped as 1.0.268)
- **The work says where it lives, once.** On first launch a short Arabic card says the work is saved on the phone by
  itself and that clearing the app data or uninstalling takes it with them, and points at the backup button. It is
  dismissed once and never returns; the fact it carries stays true.
- **«نسخة احتياطية» in the export tab.** One tap writes the .kcad with the date and the time in its name
  («مطبخ جديد-نسخة-2026-12-22-1345.kcad.json»), so two backups never land on one name. In the Android app it goes
  through the same Filesystem + Share path as every other export.
- **The last five saves of the project are kept on the device.** Every save that changed something is a version,
  kept beside the project in IndexedDB (`versions`, db `kcad` v2), newest five only, and the export tab lists them
  with a «رجوع» button each: a project damaged by a bad drag or a wrong import can be rolled back one step without
  a file. Nothing is exported automatically on save.
- **Measured, not assumed:** five versions of this project add **39 KB** on a store already using 1.18 MB, and the
  export tab prints what the app is using («المستخدم على الجهاز: 1.22 ميجا»). Five versions is not a storage problem.
- **Checked in the browser at 360x800 DPR 2, not by reading the code:** the card appears on first run, dismisses,
  and stays dismissed after a reload; the backup button produces the dated name; the ring holds exactly five rows;
  and restoring the oldest of the five took a project from 7 openings back to 3.
- Tests: 308 pass (two new: the ring keeps the newest five and drops the rest regardless of arrival order, and a
  backup name carries the day and the time in local clock). tsc clean. Build ok.

## Build 131 — 22 Dec 2026, 13:20 (shipped as 1.0.251, re-shipped as 1.0.252 with the row names)
- **A levels column on every elevation.** One datum line from the floor to the ceiling, a filled triangle at each
  level, the value in monospace and its name beside it: الأرضية (+0), البليتة, قاع سطح العمل and سطح العمل (the
  slab's underside and its top), قاع العلوي and قمة العلوي for every upper row, قاع الشباك and عتب الشباك, the
  corner void, and السقف. Every value is read from the model: the worktop's own thickness, the plinth under the
  lowest base, the elevations and heights the upper units actually have. Nothing is typed in.
- **Why:** HQ's order - a level a fitter can set out from without adding anything up. He reads a height off a datum;
  the chain gives the width of a piece, the level gives where it stands.
- **One printed line per level.** Nine levels in 2800 mm cannot each have a number and a caption on separate lines:
  they printed over each other. The value and the name share a row, rows sit on a fixed pitch, and a level whose
  true height is closer than the pitch gets its own row with a leader back to its triangle.
- **A level is never cut at the sheet edge.** The sheet now grows on the left to fit the longest caption, so no
  caption, number or datum line runs off the page. Checked by measuring every text and line's box against the
  viewBox on all four walls: 0 outside on each.
- **The corner void is a level, not small type in the drawing.** «فراغ 500×500» moved out of the drawing body to
  the levels column at its own height (+2300).
- **The 20 mm sliver is a full-size number with an arrow.** It was in a smaller face; the blind read on paper
  called it «فوق الشرطة بالعافية». Now the same face as every other number, on its own row, with an arrow to the
  sliver it belongs to.
- **The wall height dimension moved out of the column.** At L+1040 it printed through the level captions; it now
  sits between the wall and the column.
- **Every level is named by the row it belongs to.** «قمة العلوي» printed at both +2300 and +2800 and «قاع العلوي»
  at both +1500 and +2300: physically true (there are two upper rows) but the label said neither which row nor
  which height. Each row now carries its own elevation - «قاع علوي 1500» at +1500, «قمة علوي 1500» at +2300,
  «قاع علوي 2300» at +2300, «قمة علوي 2300» at +2800 - the same names the dimension chain uses.
- **One row per number.** Two things standing on the same level share that level's row: +2300 reads
  «قمة علوي 1500 · قمة علوي 1850 · قاع علوي 2300 · فراغ 500×500» and +2800 reads «قمة علوي 2300 · السقف».
  The column is read top to bottom without stopping, and a level split over two rows is what makes a reader stop.
  The rule, now a test: every level prints in exactly one row.
- Tests: 305 pass (one new: the column carries the worktop's top and underside, the plinth, the opening's sill and
  head, and the bottom and top of every upper row, all read from the model). tsc clean. Build ok.

## Build 130 — 22 Dec 2026, 13:00 (local build, NOT shipped)
- **The total has a row of its own.** It was printed against the base row, so «الإجمالي 4100 مم» sat on the same
  line as a unit width and the legend - the same fault as two numbers in one row, one level up. It now sits alone
  with a double rule, a clear band above and below, and the schedule and legend moved down to make room.
- **Checked at printed size, not on screen:** the whole sheet was rendered and scaled to A3 at 100 dpi, which is how
  it will be read on paper. The total is legible and touches nothing; every row still adds up.
- Tests: 304 pass. tsc clean. Build ok.

## Build 129 — 22 Dec 2026, 12:50 (local build, NOT shipped)
- **The dimension chain prints one band per tier, and each band adds up to the wall.** A wall whose units stand
  at 1500 and uppers at 2300 over the same stretch had both tiers printed in one row: every span appeared twice
  (1100-1690 twice, 1690-2290 twice, 2290-2880 twice on wall 1), so the chain had no sum at all. Six independent
  readers summed the same drawing to 3640, 3620 and 3700. Each tier is now its own row with its own caption
  («قاعدة», «علوي 1500», «علوي 2300»), and each row tiles the wall exactly: 4100 on wall 0, 3600 on wall 1.
- **Fillers and reveals leave the row.** A piece narrower than 150 mm (the 20 mm separator, a 50 mm window reveal)
  drops to its own row in a smaller face with a leader, so a 20 cannot be read as a run.
- **Numbers keep their distance.** 120 mm of clear space either side of every number, and a label that will not fit
  steps out a row instead of touching its neighbour.
- **The total says it is the total.** A double rule of its own, larger than any number in the chain, and the word
  in front: «الإجمالي 4100 مم».
- **The opening's row is a chain too.** The window's two distances from the wall ends printed as 1450 and 1450 with
  the window left blank between them: a row that read as a chain adding up to 2900 on a 4100 wall. The opening's own
  width now sits in the row (1450 + 1200 + 1450 = 4100) and the row is captioned «فتحة شباك».
- **The test now checks every row on every wall.** Each row carries `data-row`, and the test adds up the numbers in
  every row of every wall in both projects - the row in the frame was checked, the others were not, which is how the
  opening row shipped unsummed.
- **The note above the sheet sits above the bands.** With three tiers the bands reached into it and the Arabic
  line printed through the top row's numbers.
- Checked on the drawing itself at 2400 px wide: wall 0 and wall 1 both read band by band and add up.
- Tests: 304 pass (four new: every band tiles the wall to both ends, no two numbers in a row are closer than
  60 mm, and the total is marked and worded as a total). tsc clean. Build ok.

## Build 128 — 22 Dec 2026, 11:15 — SHIPPED as 1.0.231
- **A glazed unit's ends are carcass, not glass.** `glassCarcassParts` drew the two ends of a glazed bay in
  `GLASS_COLOUR`, so the end of the upper run by the window read as a pane of glass standing off the wall - a
  workshop reading the 3D would have ordered a glass end that is not going to be built. Both ends are now the same
  colour as the back, top and bottom (`#F4F1E8`, cue `bay-side`), and the export stops treating them as glass.
  Glass stays in the door, where it is built.
- Found by raycast, not by eye: the mesh under the pixel was an unnamed ExtrudeGeometry in `#CFE6EE` with
  `unitId u_b9yv31g6` - a «علوي» on wall 0 at 800..1400, elevation 2300, doorType glass. Its `bay-right` part was
  the block.
- Checked at 720x1600 buffer / CSS 360x800 / DPR 2 in the eye view: the corner by the window is clean, no pane
  standing off the wall.
- Shipped 22 Dec 11:20 as **1.0.231**: live bundle `index-4H5juTFa.js` == the bundle inside the APK, versionName
  1.0.231, APK sha256 `2efbd97dc25f372be9c34b5a48c1e76259981436a224ac82c564e422bd4c47c0`.
- Tests: 300 pass (the glazed-unit test now pins the ends as carcass colour and asserts no `bay-glass` part exists;
  the export test pins the ends as solid). tsc clean. Build ok.

## Build 127 — 22 Dec 2026, 11:00 — SHIPPED as 1.0.222
- **The elevation sheet states its scale, and prints at it.** It used to declare a width in CSS pixels, so a printed
  sheet was 1:15.1 or whatever the printer did with it, and nothing on the page said which. The sheet now picks the
  largest standard scale that fits an A3 page (1:10 … 1:100), prints `المقياس: 1:<n>` in the title block, declares
  its own width in millimetres at that scale, and the PDF page is sized to match - so a 100% print measures what the
  drawing claims. The sample kitchen's north wall comes out at 1:30 on 313.3 x 233.2 mm.
- **A picked unit says what it is and how big.** The blue box had no name and no size on the picture, and the panel
  under it showed only the name. A card now sits over the box with the unit's name and `w×d×h مم`, and the panel
  line repeats it.
- **The box was not the unit.** The outline was the union of every mesh carrying the unit's id, which includes the
  worktop and the plinth: round a 900x600x850 cooker it measured 620x900x946, and a size read off it would have been
  wrong in every axis. Both the box and the numbers now come from the model - the unit's own footprint and height,
  the same numbers the plan and the sheet print.
- Checked at 720x1600 buffer / CSS 360x800 / DPR 2: the card reads at phone size over the picked unit, the box hugs
  the cooker, and the sheet shows `المقياس: 1:30`.
- Shipped 22 Dec 11:05 as **1.0.222**: live bundle `index-5JpGnrhb.js` == the bundle inside the APK, versionName
  1.0.222, APK sha256 `b09cc66ea543fa77571a2a44a00e804eda95a09c5a323af6aaf018eff5b91020`. Checked on the live site at
  360x800: the panel reads «بوتاجاز · 900×600×850 مم» and the sheet carries `المقياس: 1:30` at 313.3 x 233.2 mm.
- Tests: 300 pass (two new: the sheet's printed width agrees with its printed scale and the scale is the largest that
  fits A3; a unit reports its own size, not the union of what it is drawn from). tsc clean. Build ok.

## Build 126 — 22 Dec 2026, 09:20 — SHIPPED as 1.0.210
- **The render button now pictures the angle he is standing in, at 4:3.** It used to force «مستوى العين» first and
  shoot a phone-shaped frame (2000x2628). He asked for a picture to send a client or drop in a presentation, one per
  angle: the button now renders whatever camera is on screen, at 2000x1500 landscape, and does not touch the preset.
- **toBlob, not toDataURL.** Encoding the PNG synchronously blocked the page for 447 ms at this size; it is now
  handed over asynchronously. The button carries a «بيرندر…» label while it works and says what happened after:
  saved, shared-only, or failed - a failure no longer looks like a success.
- **The standing views keep their height.** A standing view holds the wall's width across the frame, so at 4:3 it
  lost height instead and the uppers and the window head were cropped off the top - the first still sent back. The
  still now keeps the vertical field he has on the phone and takes the extra as width: the picture holds exactly
  what he sees, floor to ceiling, with more of the run either side. Two other fits were tried on the way and thrown
  away: widening the lens only as far as the room's height needed changed the frame by 2.6 degrees and fixed
  nothing, and stepping the camera back put it behind a tall unit and filled the frame with a cabinet side.
- **The dollhouse views are re-fitted for the sheet.** «زاوية» and «من فوق» are fitted to the phone's tall frame; at
  4:3 the same distance cut the floor off the bottom of the corner view. The fit is redone against the still's own
  lens, so the whole room lands inside the frame, and the camera is put back afterwards.
- **The Android save path was writing base64 as text.** `Filesystem.writeFile` was handed the base64 string, which
  produces a .png full of base64 that will not open. It is handed the blob now. The share sheet opens whether or
  not the write worked, so a failed write still lets him send the picture.
- Measured (Chrome + SwiftShader software GL, CSS 360x800, DPR 2 - a software rasteriser, so these are an upper
  bound, not his phone's numbers): 2000x1500 = 7.4 s, 1.51 MB PNG; the same 2000-wide still in the phone's shape was
  11.3 s and 1.94 MB. The encode alone is 164 ms asynchronously against 447 ms blocking.
- Checked at 720x1600 buffer / CSS 360x800 / DPR 2: the live view is unchanged after a still in both the eye and
  the corner camera (no leftover 4:3 stretch, no moved camera), and the downloaded file is a real 2000x1500 PNG.
- Shipped 22 Dec 09:31 as **1.0.210**: live bundle `index-CQ8vILa3.js` == the bundle inside the APK, versionName
  1.0.210, APK sha256 `bac5eb573f0ab253e4ae4a857c152f8755e97a67177bbdc98176bb185171c5bc`, 11.46 MB. The first still
  sent back had the uppers and the window head cropped at 4:3; the fix above (keep the phone's vertical field) is
  what shipped, checked in a frame the live site rendered itself.
- Tests: 297 pass. tsc clean. Build ok.

## Build 125 — 22 Dec 2026, 02:45 (local build, NOT shipped)
- **Added: the splashback line.** Where the worktop butts into the tiles the junction was one flat value. A 25 mm
  band now sits on the tile face, 0.28 opacity, fading upward from the worktop. Deliberately thin and faint: a band
  there that reads as a separate grey line is worse than none.
- Checked at 720x1600 buffer / CSS 360x800 / DPR 2 in all six cameras, with the steep ones - corner and from above -
  looked at first because that is where a flat band floats. No separated line and no creep in any of them.
- Cost: one more mesh, one more draw call.
- Not shipped: 1.0.198 (build 124) is what is live. This waits for his word.
- Tests: 297 pass. tsc clean. Build ok.

## Build 124 — 22 Dec 2026, 02:00
- **Contact shading, baked into the geometry and on by default.** Two bands, both black with an alpha ramp and
  drawn 2 mm off the surface with depthWrite off: a 90 mm band of floor outside each base unit's footprint, and a
  90 mm band on the wall face at the sides and above every unit that stands against a wall. Where a unit meets the
  floor or the wall is now darker than the face beside it. `?ao=0` draws the frame exactly as 1.0.193 did: the band
  mesh is never created and the frame is 206 draw calls and 8,318 triangles, the same as before.
- Measured at 720x1600 buffer / CSS 360x800 / DPR 2 (Chrome + SwiftShader software GL), eye preset: the floor pixel
  12 px below the plinth line is (108,105,101) with the bands and (196,191,183) without, fading back within about
  12 px. Cost: 208 draw calls and 8,954 triangles against 206 and 8,318; the frame-time difference is inside the
  run-to-run noise of this instrument, which is a software rasteriser, so the numbers are relative, not phone
  numbers.
- Checked in all six cameras at that size - before wall 0, 1 and 3, eye level, corner and from above - for the
  failure a flat band invites: a separated grey line or a floating strip. None of the six shows one.
- **Tried first and thrown away:** a real screen-space pass. SSAOPass and GTAOPass both render a blank white canvas
  here with no console error, while RenderPass + OutputPass in the same composer renders the scene correctly, so the
  composer path is sound and the AO passes are what produce nothing on this renderer.
- Tests: 297 pass, 0 fail. tsc clean. Build ok.

## Build 123 — 22 Dec 2026, 01:29 (local build, NOT shipped yet)
- **Fixed: two bright white stripes down the wall on either side of the window in «قبل حيطة 0».** They were not
  the wall: a ray through pixel (240,400) at 720x1600 hits `u_dga37xhr`, the end panel of the wall-unit run that
  flanks the window, at (1.40, 2.29, 0.12) m. The RectAreaLight that stands for the window was placed in the
  opening itself, so it blasted those two end panels to white. It now stands 350 mm inside the room: behind its own
  plane, those faces take nothing from it, and the window still lights the room.
- Measured on the same frame (Chrome + SwiftShader, CSS 360x800, DPR 2, buffer 720x1600), row y=400: the panel left
  of the window was (239,237,234) and is now (148,143,135); the panel right of it was (240,239,236) and is now
  (135,134,133); the wall away from the window is (179,176,169) and did not change.
- Walls, the floor and the ceiling now take a plain box instead of the bevelled one the cabinet fronts use: the
  bevel is cut into the unit cube, so two wall pieces meeting at an opening each came up a few millimetres short.
- Still open, named: the two end panels now read as a grey stripe beside the window (about 30 levels below the wall).
  It is a shaded side panel rather than a white hole, but it is not settled.
- Not shipped: no APK yet, the live site still serves 1.0.184.
- Tests: 297 pass, 0 fail. tsc clean. Build ok (bundle index-Xfu04UfR.js).

## Build 122 — 22 Dec 2026, 01:26 (local build, NOT shipped)
- **Fixed: the window had no frame.** The opening box in `buildScene` was built from the opening's two ends
  alone, so it was a line with no depth through the wall. Every frame bar round it came out zero-thick and sat in
  the wall's mid plane, exactly where the 30 mm glass is, so the glass covered the bars: from inside, the window
  was a bare pale sheet with no frame and no mullions. The opening now carries the wall's own thickness
  (`p.wallThickness`), and the bars stand 10 mm proud of each face. Pinned by a new test in
  `test/scene3d.test.ts`.
- **Fixed: a doorway was drawn as a window.** Every opening got glass, a dark frame, a sill and a sky card, so the
  door on wall 2 stood in the room as a pale blue slab lying across the floor and, from the corner view, as a
  sheet of sky where the wall had been cut away. A doorway (sill 0, head 1900 or more) now draws as a hole:
  no glass, no frame, no sill, no sky card.
- **Fixed: a sky card was visible from outside.** The card is only ever seen from inside, through its own opening.
  It is now hidden whenever the camera is on the outside of its wall, so the corner view cannot show a pane of sky
  standing where a wall was cut away.
- Verified in frames at 720x1600 buffer / CSS 360x800 / DPR 2 on his file: corner, eye, front-0, front-3. The
  window on wall 0 has a thick black frame with the glass inside it, the doorway is a plain opening, no pale slab
  anywhere in the room.
- Still visible and not addressed here: the window light blows the plaster just round the opening to white in the
  wall-0 view (a halo, not a hole).
- Not shipped: no APK, the live site still serves 1.0.184.
- Tests: 297 pass, 0 fail. tsc clean. Build ok.

## Build 121 — 22 Dec 2026, 01:25 (local build, NOT shipped)
- **Root cause of the white band above the wall units, and of the white strip beside the cooker.** `unitBoxMetres`
  returns metres; `planZ()` is the mm->m conversion. `mesh.position.set(position[0], position[2], planZ(position[1]))`
  ran the already-metre plan coordinate through the conversion a second time, so every wall box and the ceiling were
  placed at z ~ 0 instead of their place on the plan. The room kept one wall where the camera stood and lost the
  faces it was looking at; the canvas clear colour showed through. Measured in the frame: clear colour (255,255,255),
  plaster finish (255,253,248). The band was missing geometry, not a colour and not a light.
- Fixed in `src/ui/ThreeView.tsx`: wall and ceiling boxes, and the ceiling centre, take their plan coordinates in
  metres as they come.
- Verified in frames at 720x1600 buffer / CSS 360x800 / DPR 2, on his own file, in all six presets — eye, corner,
  top, front-0, front-1, front-3: a continuous wall above the wall units on every wall, no white band, no white
  strip beside the cooker, the splashback running the full wall width under the uppers.
- Walls run 200 mm past the ceiling (`WALL_OVER_CEILING`, `src/render3d/scene.ts`) and wall, floor and ceiling take
  `THREE.DoubleSide`, so the ceiling line has no seam where the boxes meet it.
- The cooker draws four burners on the worktop at 930 mm with grates, light steel rings, dark caps, an oven door, a
  handle and a knob strip; `test/appliance-bodies.test.ts` allows hob parts above the carcass top up to 1000 mm.
- Not shipped: no APK was built and the live site still serves 1.0.184 (build 120). Everything here is local.
- Tests: 296 pass, 0 fail. tsc clean. Build ok.

## Build 120 — 22 Dec 2026
- Canvas, on his phone size: the 3D drawing now takes every pixel the controls do not need, and the pixel ratio is
  capped at 2 instead of 1.5. Measured in Chrome at CSS 360x800 DPR2: with the camera controls open the canvas is
  360x473 CSS / 720x946 buffer (was 360x462 / 540x693); with them folded away it is 360x697 / 720x1394.
- Added: a fold button on the 3D view (`panel-toggle`) that hides the camera controls, so the drawing can take the
  whole screen without any control covering the model.
- Fixed: the tiled splashback ran only along the stretch that carries base units, so it stopped mid-wall with bare
  plaster above and beside it. It now runs the full width of the wall, from the worktop to the underside of the
  wall units.
- Not done yet, and named as open: the cooker still draws two burners instead of four, and the wall face above the
  wall units still clips to white in the wall view.
- Tests: unchanged suite. tsc clean. Build ok.

## Build 119 — 22 Dec 2026
- Fixed, on his own phone size: every 3D preset framed the room at a fixed distance in metres, so how much of the frame the kitchen filled depended on the viewport's shape. Measured in Chrome at CSS 360x800 DPR2 (his Realme C65, 720x1600 buffer): the canvas is 360x462 CSS / 540x693 buffer, and the room was drawn about 300 px wide inside it, with white space above and below.
- «من فوق» and «زاوية» now take their distance from the room's own size and the lens in use (bounding sphere against the smaller of the two fields), so the room fills the frame at any aspect. «مستوى العين» is deliberately not re-framed by distance: it stands inside the room, and pushing it back moved the camera through the wall and turned the interior into a dollhouse.
- «قبل حيطة N» now fits the wall's length and height to the lens, but never further back than 90% of the room's depth: past that the camera left the room, the near wall was culled, and the frame filled with the back of a wall instead of the kitchen.
- Verified in frames at 360x800 and 390x844: eye and wall-1/wall-3 views show the kitchen filling the canvas. Still open: contact shading, the wall face clipping to white, the dark window frames read as cabinet frames in the wall view.
- Tests: unchanged suite. tsc clean. Build ok.

## Build 118 — 22 Dec 2026
- Fixed: the front-N wall preset aimed the camera at counter height, so the top of the wall fell out of frame and the background showed above the uppers. It now stands square to the wall, centred on the wall's own middle height (`ceilingHeight / 2`), so the wall fills the width of the frame and the run is centred top to bottom.
- Measured, not assumed: a 390x844 portrait frame holding a 3600 mm wall at a 64-degree horizontal field cannot also fill the frame vertically — the wall fills the width and the wall's own surface is the margin. What is still open in this view is listed in PENDING_TASKS (the wall face clipping to pure white, the dark-framed uppers, the gap band under the uppers, the adjacent wall receding at the right edge).
- Tests: unchanged suite. tsc clean. Build ok.

# CHANGELOG — رسام المطبخ (kitchen-cad)

Newest first. One entry per build. "Verified against" names the tests that ran and their result at that build.

## build 117 — 22 Dec 2026, 04:00

- **Real appliance bodies** (REQ-119). A washing machine now has a round door with a darker drum behind it (a
  16-sided disc standing proud of the face), a dishwasher has a control strip and a handle, and a fridge is two
  doors with two handles instead of one tall slab. The cooker's burners, oven door, oven window and knob strip and
  the hood's canopy, lip and chimney were already there.
- **«قبل حيطة N» stands on the floor** (REQ-120). The camera was placed half the room back from the wall it faces,
  which put it inside the run on the opposite wall: the view was the inside of a cabinet. It now stands far enough
  back for the whole wall to fit the lens, and never past the room.
- Contact shading: three approaches tried and reverted tonight (VSM shadow map, a drawn strip and gradient, a second
  shadow-casting light from the viewer's side — the last one either blew the exposure or cast its shadow behind the
  cabinets). None showed in a frame, so none shipped. The remaining route is a real AO pass, measured for cost.
- **The wall view faces the wall** (REQ-120, follow-up): the camera was moved along `-n`, which is OUTSIDE the
  room — `n` points into it. That is why «قبل حيطة N» was a cropped, angled scene with the background showing
  through half the frame. It now stands inside the room, square to the wall, with the wall filling the frame.
- Verified against: 296 unit tests, 0 fail; `tsc --noEmit` clean; «قبل حيطة 3» inspected: square-on, the whole run,
  the cooker's four burners, no background.

## build 116 — 22 Dec 2026, 03:00

- **The still is the picture, not a different scene** (REQ-117). It was taken from whatever view was on screen, and
  from the corner preset that is a cut-open plan: the floor read as a pale slab inside a beige frame, which made the
  preview look like it lied. The render now switches to «مستوى العين» first and shoots from there, so the saved
  image is the room he was looking at.
- **A still gets a better shadow map** (REQ-118): 2048 with a wider blur for the picture only, then put back, so the
  live view keeps its 1024. The still is 2000 px across (2000x2503 on his file).
- Verified against: 296 unit tests, 0 fail; `tsc --noEmit` clean; the saved PNG inspected: one floor, brown base run,
  sink and tap, hood body, no floating slabs.
- Open: contact shading is still missing (surfaces meet with no darkening) — next.

## build 115 — 22 Dec 2026, 02:00

- **The render button** (REQ-116). «رندر صورة» in the 3D panel renders the scene he is looking at at 1600 px across
  and **saves it as a real file**: on the web a PNG download, in the Android build a file in Documents handed to
  the share sheet, so he can open it, send it or print it. The camera and the renderer are put back exactly as they
  were, so pressing render never leaves the live view resized.
- Verified against: 296 unit tests, 0 fail; `tsc --noEmit` clean; in the browser at 390x844 on his own file the
  button produced `render-2026-12-21-21-59-06.png`, 1600x2002, 615 KB, in 6.2 s on software GL (a phone GPU is
  faster). The Android save path uses the Capacitor Filesystem + Share plugins the APK already ships; it has not
  been exercised on a device yet, and that is the honest limit of tonight's proof.
- Known: the still inherits whatever view is on screen, and the corner view is an odd picture to print. A proper
  print camera (3/4 at 1.6 m, 35 mm) is the next hour.

## build 114 — 22 Dec 2026, 01:00

- **The 3D tab opens outside the room** (REQ-113). It opened on «مستوى العين» with the camera standing inside the
  cabinets, which read as a broken model. The default is now «زاوية»: the whole room from outside, one tap from the
  eye view.
- **«ملاءمة» reframes the 3D** (REQ-114). The button only reframed the plan and did nothing in the 3D tab, where
  the camera is what needs fitting.
- **The wall numbers are out of the 3D** (REQ-115). They sat inside the room at eye height and covered the kitchen;
  a wall badge is a plan annotation. The plan keeps them.
- The default project and all four templates were re-checked with `checkProject`: 0 issues each (straight, L, U,
  galley, and the sample). The 8 issues reported on the deployed app did not reproduce; what does reproduce on his
  own file is 7 (two overlaps at the corner, three uppers crossing the window, one front split).
- Verified against: 296 unit tests, 0 fail; `tsc --noEmit` clean; the default 3D frame inspected at 390x844.

## build 113 — 22 Dec 2026, 00:40

- **The base run now wears the finish he chose** (REQ-112). The polygon colour keyed the floor on
  `layer === 'floor'`, which is also the name of the base run's layer, so every base front, plinth and appliance
  face was painted the app's floor cream: the upper run showed its colour and the base run never did. The floor is
  a kind, not a layer. Painting the unit boxes red proved the visible fronts are polygons, not boxes; the fix is
  in `polygonColour`, with a test that pins all four cases.
- Verified against: 296 unit tests, 0 fail (one new); `tsc --noEmit` clean; eye frame inspected: base run brown
  (#8C7A55), wall run «أوف وايت».

## build 112 — 22 Dec 2026, 00:20

- **The 3D view was drawing every frame twice** (REQ-107). `draw()` rendered, then scheduled a second identical
  render on the next animation frame. One render per update now. The SSAO pass is gone (it never showed in a frame
  in build 108, and cost a second scene render plus a blur), the shadow map is 1024 instead of 2048 and is only
  re-rendered when the room changes (`shadowMap.autoUpdate = false`), and the pixel ratio is capped at 1.5.
  Measured on the same instrument before and after (Chrome + SwiftShader software GL, 390x844 DPR2, his own
  4100x3600 file): eye 3.6 -> 5.6 fps, from above 0.3 -> 5.3 fps, corner 0.6 -> 27.7 fps.
- **From above is a dollhouse** (REQ-108): every wall is cut to 1100 mm in that view, so the near wall no longer
  fills half the frame and the run behind it is visible. This is the view he checks a layout in.
- **Landscape** (REQ-109): a phone held sideways gets the same two-column shell with a 300 px tool column, a 40 px
  header and a scrolling tab bar, so every screen built from here on is responsive by construction.
- Verified against: 295 unit tests, 0 fail; `tsc --noEmit` clean; production build ok; landscape and both 3D views
- **The build stamp is the run number, not the clock** (REQ-111). The workflow builds twice (one job for the APK,
  one for Pages) and the stamp was the wall clock, so one commit could produce two different bundle filenames and
  the live site could never be shown to be the same code as the APK. Both jobs now produce byte-identical bundles.
  inspected at 844x390 and 390x844 on his own file.

## build 111 — 21 Dec 2026, 23:55

- The floor is the room's own polygon, not its bounding rectangle (REQ-101). Where the room is not a rectangle the
  box ran out past the wall and, in the corner view, the pale slab lying outside the building was read as a floor
  that does not fit. The floor now takes `p.room` and no longer receives a hard shadow, so the diagonal crease
  across it is gone.
- A floor is not a cabinet: the polygon took the base run's finish, so the moment the floor stopped being a box the
  whole room came out brown. It reads `COLOURS.floor` now (REQ-101).
- The window's sky pane sat 450 mm outside the wall and floated in front of the room as a pale rectangle; the frame
  bars are flush with the wall face (`proud = 0`) and the pane sits in the middle of the wall's thickness (REQ-102).
- The corner view cuts away the walls the camera is behind, the way a dollhouse is cut (REQ-103). Before this the
  near wall filled the bottom of the frame at full height and read as a slab outside the room.
- The hood has a body: canopy, lip and chimney, instead of a flat grey box (REQ-104).
- «إعدادات الملاءة» was printed as «إعدادات الملا»; the first project was created as "Kitchen" inside an Arabic app
  (now «مطبخ»); a long field label wrapped instead of being clipped; «املا الحيطة دي» is off when the wall has no
  free space (REQ-105).
- Verified against: 295 unit tests, 0 fail (4 new in `test/viewpreset.test.ts` for which presets draw the ceiling,
  the walls and the cutaway); `tsc --noEmit` clean; production build ok.
- Doc debt: builds 81–110 shipped without a changelog entry. Their commits in `git log` carry the detail.

## build 69 — 20 Dec 2026, 16:15

- The hood can be placed at height and its duct above it (REQ-057): an appliance is now placed against the two
  heights it actually occupies, so a hood at 1500 clears a base run and a duct at 2100 clears the uppers. A
  «دكت الشفاط» item was added (600x300x600 at 2100).
- Each appliance in the palette carries a small drawing of itself (REQ-058): drum, fridge body, burners and oven
  line, canopy, duct, basin and tap.
- Verified against: 205 unit tests, 0 fail (two new for the hood and duct).

## build 68 — 20 Dec 2026, 14:06

- A corner that a unit on the next wall holds now reads as taken from both sides: the plan draws it as a light
  hatched ghost on the wall that does not own the unit, with no dimensions and no second unit, so no total moves
  (REQ-056). The name stays on the wall that owns it.
- The wall-full refusal now says what holds the wall: how much is units, how much is the corner and which unit on
  which wall holds it, the largest free gap left, and the unit he would free most space by removing, with
  «هاتني عليها» selecting it.
- Verified against: 203 unit tests, 0 fail, including his own export refused for the real reason; his plan
  rendered and inspected.

## build 67 — 20 Dec 2026, 14:00

- The door is now in the same place in every view (REQ-054). Every elevation was drawn mirrored, as if seen from
  outside the wall: along=0 was on the left. An elevation is what he sees standing in the room, so it is now
  mirrored inside the svg with each text element flipped back, and words and numbers stay upright. Verified on his
  own export: the door on wall 4 reads on the right in the elevation, matching the plan and the 3D.
- The water, gas and electric marks are small dots now, 34 mm on the plan and 30 mm in the elevation, with the
  number beside them (REQ-055).
- His own export added as a second fixture: `test/fixtures/user-kitchen-2400x2100.kcad.json`.
- Verified against: 201 unit tests, 0 fail; rendered elevations and plan from his export inspected.

## build 66 — 20 Dec 2026, 13:50

- The appliances he named, one at a time in the palette with real sizes: شفاط (600x500x600 at 1500), حوض
  (600x600x900), تلاجة (700x700x1800), غسالة (600x600x850), بوتاجاز كامل بالفرن (600x600x850) (REQ-051). Each
  draws its own plan symbol, and every size stays editable per unit. The fridge needs the wall layer clear.
- The 3D is no longer cramped (REQ-052): the horizontal field of view is held at 70 degrees so a phone frames the
  room like a tablet, the eye view stands 70 cm back from the corner, a wall the camera is outside of is dropped
  so the room can be seen into, and the 3D tab gives the view 58% of the screen.
- Refusals can be acted on (REQ-053): they name the unit in the way, where it starts, how much of the wall is
  taken and by how many units, and offer «هاتني عليها» which selects that unit.
- Verified against: 201 unit tests, 0 fail; the browser refusal test on a 3000 mm wall and a taken corner;
  screenshots of the corner and eye 3D presets at 390x844; the earlier full passes re-run.

## build 65 — 20 Dec 2026, 00:05

- What occupies a wall is now one rule for the fill and for placement, measured on the units' footprints inside
  the strip the wall's units would stand in (REQ-048). Filling every wall of a rect, L or U room now leaves a
  plan with no overlap and no overrun: the perpendicular runs stop 600 mm (380 for uppers) short of each other
  at a corner and a filler takes what is left, instead of both standing in the same corner square.
- A hand-placed unit uses the same rule: where only the corner is free it is refused, not dropped at 0.
- A tall unit needs the floor layer and the wall layer clear, since it stands to 2100 (REQ-049).
- An island or a bar goes to the nearest clear spot to the middle of the room, and is refused when there is none
  (REQ-050). It used to be dropped on the centre even when a base unit was already there.
- Nothing about the checks changed: every issue removed here was the model or the placement being wrong.
- Verified against: 196 unit tests (4 new, incl. every-wall fills on all three presets), 0 fail; the L-room walk
  (`/downloads/e2e/lwalk.mjs`) 0 issues, down from 31 on build 63 and 27 on build 64; the four ready layouts
  (straight, L, U, galley) and the sample kitchen 0 issues; his own kitchen still shows the 7 issues that are
  his design and nothing else; two full phone passes (`/downloads/e2e/e2e.mjs`) 0 problems with all six exports;
  the label check 12 labels, 0 overlaps at 1280×720 and 390×844.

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

## Build 70 — 20 Dec 2026
- Fixed: dimension numbers no longer have their own dimension line drawn through the digits. «1300» on the west wall and «20»/«2100» on the right chain were struck through because the text's baseline sat on the anchor while every collision check treated the anchor as the number's centre. The number is now centred on the anchor, sits 92 mm clear of its line (clear of the 45 degree end ticks too), and a stepped-out number's leader stops at its edge instead of running to its middle. Plan drawing only: no measurement, unit or export changes.
- Added: a test that reads the dimension groups the drawing emits and fails if any line crosses a number (REQ-059).
- Tests: 207 pass (was 205). tsc clean. Build ok.

## Build 71 — 20 Dec 2026
- Fixed (regression caught before sending): build 70 also centred the water/gas/electric point numbers on their anchors. The point numbers are back to their verified placement; only dimension numbers changed.
- CORRECTION (20 Dec, same day): this entry originally claimed lroom was CLEAN again. It was not: lroom still showed «1000» and «4» touching by 0.7x5.0 px in the L room at 390x844. The claim was false when written and is corrected here; the real fix is build 72.
- Tests: 207 pass. tsc clean. Build ok.

## Build 72 — 20 Dec 2026
- Fixed: the last overlap at 390x844 («1000» and «4» touching by 0.7x5.0 px in the L room). The placement model estimated a number's width at 0.62 em per character; the monospace face the drawings use advances 0.6 em, and the estimate was too tight to keep two numbers apart in real pixels. `labelBox` now estimates 0.66 em, so what the model calls clear is clear on screen. Placement only; no measurement changes.
- Tests: 207 pass, tsc clean, build ok. lroom CLEAN at 1280x720 and 390x844 on a local build of this commit (0 overlaps, 12 labels each); re-run against the deployed bundle after the import.

## Build 73 — 20 Dec 2026
- Fixed (claim (c), proved on his own file): the wall report measured with nominal spans while placement and the fill refusal measure with footprints inside the strip, so wall 2 of his kitchen printed «used 1500, free 600» on a wall the app refused to put a unit on, because the neighbouring unit holds that 600 round the corner. The report now counts that corner (merged, so it is counted once) and prints the same numbers the fill uses. His kitchen now reads wall 1 2400/2400 full, wall 2 2100/2100 full, wall 3 800 free.
- Changed: `STD` (his standards: base 900, wall 800 from 1440, depths 600/380) moved from the UI layer to `src/core/standards.ts` so the checks and the placement share one copy; the UI re-exports it, so nothing else changed.
- Tests: 209 pass (2 new on his kitchen file). tsc clean. Build ok.

## Build 74 — 20 Dec 2026
- Fixed (claim (b), proved in the code): the auto-fill treated a door on a neighbouring wall as a fixed 400 mm bite. A door hard against the corner sweeps 900 mm, so a filled run could stand in the leaf's way; a door 800 mm along its wall sweeps nowhere near the corner, so the bite wasted 400 mm that was free. The fill now blocks the door's doorway zone plus the part of its real swing that lands in the strip.
- Tests: 212 pass (3 new in `test/door-swing.test.ts`). tsc clean. Build ok.

## Build 75 — 20 Dec 2026
- Fixed (ChatGPT, panel round 1, both proved against the code before anything changed): a wall occupied only by a unit on the neighbouring wall got no report line at all, so a wall the fill refuses looked untouched; and two overlapping units on one wall had their lengths added twice in the wall's used total. The report now lists any wall a unit's footprint occupies and counts lengths as a union.
- Tests: 214 pass (2 new). tsc clean. Build ok. His kitchen's numbers are unchanged (wall 1 2400/2400, wall 2 2100/2100, wall 3 800 free) and wall 4, which was missing from the report, now reads used 700, free 600.

## Build 76 — 20 Dec 2026
- Fixed (ChatGPT, panel round 1, on the drawing file): a chain number that found no clear row after five attempts was drawn anyway, on top of another number; and an opening's two end numbers were never registered against the other numbers, so they could land on a chain number. Both now claim their space, stepping further out until clear.
- Tests: 216 pass (2 new: the opening-number case and the earlier dimension-group check). tsc clean. Build ok.

## Build 77 — 20 Dec 2026
- Fixed (DeepSeek, panel round 1, both proved before changing anything): centring a 900 mm sink in a 950 mm gap left a 25 mm filler at each end; the sink now fills the gap when the spare cannot take a real unit. And a door hanging past the wall end had its full width subtracted from the run while the fill blocked only the part inside the wall; the report now cuts only what is on the wall.
- Disproved (same model, same round): its claim that a unit at exactly the door head should be flagged as blocking the door. Recorded in REQ-064 with the reason.
- Tests: 218 pass (2 new). tsc clean. Build ok.

## Build 78 — 20 Dec 2026
- Fixed (ChatGPT, panel round 1, 3D view): the camera framing effect depended only on the room's bounds, so moving the kitchen inside an unchanged room left the camera looking at where it used to be; it now depends on a layout signature. And the mesh clean-up knew only about boxes, so every corner extrusion and marble slab was destroyed and rebuilt on every update, including a plain selection change; they are kept now.
- Tests: 220 pass (2 new in test/three-keys.test.ts). tsc clean. Build ok. The effect cannot run without WebGL, so the tests pin the key and the keep-set; the view itself is covered by the browser harness.

## Build 79 — 20 Dec 2026
- Fixed (Groq, panel round 2, proved before changing anything): the unit-vs-unit overlap test skipped any pair whose heights met by 1 mm or less, a magic number the rest of the engine does not use, so a real 0.8 mm intersection passed validation. It now uses the same 0.5 mm tolerance as everything else.
- Tests: 221 pass (1 new). tsc clean. Build ok.

## App build 110 (21 Dec 2026)
- Two CC0 sets were never loading (REQ-117): `marble_01` and `metal_plate_02` were stored as PNG while the
  loader asks for JPG, so the worktop and the appliance metal were fetched, 404'd and drawn untextured — six
  failed requests on every load of the deployed app. Converted to JPG at quality 90, the same three maps each,
  and the PNGs removed. The deployed app now loads with no failed request, and the worktop carries its veining.
- Verified against: 291 tests pass, `tsc` clean, a full load of the deployed app with zero 4xx responses.

## App build 109 (21 Dec 2026)
- The set-out band (REQ-112, now done): every sink and hob on a wall is dimensioned from the same datum as the
  rest of the sheet — the left end of the wall — to its centre line, with the centre line drawn up the face of
  the unit as a chain-dotted line. The band has its own reserved space between the total dimension and the
  legend, and the legend and the schedule move down by a row for each extra fitting rather than the numbers
  being squeezed in. The fitting is named in words in the schedule with its centre and width, so the drawing
  carries the dimension and the schedule carries the sentence.
- His kitchen: wall 0 sets the sink out at 2050 from the start of the wall, wall 3 the cooker at 2130.
- Verified against: 291 tests pass, `tsc` clean, the full-size renders of wall 0 and wall 3 inspected.

## App build 108 (21 Dec 2026)
- The key light is softened (REQ-114): the hard diagonal across the base run and the crease across the floor were
  a single shadow-casting key at 1.2 with a 4-unit radius. The key is now 0.75 with a 9-unit radius, the sky
  fill is up from 0.12 to 0.34, the opposite-wall bounce from 0.15 to 0.3, and the window light from 3.2 to 4.2.
  The light that shapes an interior is the window, not a hard key from above.
- A window now has a frame and a sill (REQ-115): 60 mm dark bars round every opening, 20 mm proud of the wall
  each side, and a 120 mm sill pushed into the room on the side the room is on. A pale rectangle with a hard
  shadow beside it was the one element that said model out loud.
- SSAO was checked in the deployed build (REQ-116): the pass runs — driving its parameters to an extreme
  changes the frame — but at phone size its darkening is not visible where a unit meets a wall. Recorded as
  reaching the frame but not the eye, not as working.
- Verified against: 291 tests pass, `tsc` clean, the eye-height frame before and after on the deployed app.

## App build 107 (21 Dec 2026)
- The from-above preset is steeper (REQ-113): 2.3 of the half-diagonal up and 0.55 back, instead of 1.8 and 0.8.
  At the old angle the near runs were seen almost edge-on, their worktop tops read as a sliver, and the run
  looked like bare brown boxes — read, fairly, as a worktop missing on two walls. The worktops were drawn all
  along: nine slabs, wall 0 x3, wall 1 x3, wall 3 x1 and both corners.
- Verified against: 291 tests pass, `tsc` clean, and the frame of his kitchen in the deployed app, before and
  after, with the counter band measured on each of the three runs.

## App build 106 (21 Dec 2026)
- The from-above preset takes the ceiling off (REQ-109). With the ceiling on, the top view was a roof slab over
  an open box and read as broken geometry; looking down, the ceiling now comes off whatever the toggle says.
- Every elevation carries a title block (REQ-110): project name, wall with its length and height, revision («أ»
  on the first issue, or the file's own), the worktop thickness and front overhang, and both finishes with the
  name, the hex code and the face — the code a fitter orders by.
- The sheet reads as a finished drawing (REQ-111): the title block no longer runs off the paper (the sheet is
  wider by the block's own width), a wall unit is drawn as its finish under a light hatch so an off-white panel
  is not empty paper, the hatched zones carry a key on the sheet, and every sheet is numbered «لوحة n من m».
- Verified against: 291 tests pass, `tsc` clean, the elevation of his wall 0 rendered at full size.

## App build 105 (21 Dec 2026)
- The L corner unit draws its two leaves in the 3D (REQ-107), from `cornerFronts` — the same list the elevation
  draws. Until now the corner was a blank carcass in the one view he designs in.
- The worktop was checked and is clean (REQ-108): every slab is its unit's footprint plus the 20 mm front
  overhang, and no slab corner lies more than that overhang beyond the nearest unit. The earlier "25 corners
  outside" number came from a boundary-exclusive point test and is withdrawn.
- Verified against: 290 tests pass, `tsc` clean, a frame of his kitchen from the corner preset, and a test that
  the corner's two plates land on two different walls.

## App build 104 (21 Dec 2026)
- A sink unit records its fixed top strip (REQ-104). His sink unit is a 200 mm fixed section at the top round the pipe with two doors under it, and nothing in the model said where the strip went, so every output guessed. The unit now carries `sinkTop: { present, height }`, defaulting to his 200 mm, and one function (`sinkFronts`) builds the strip and the doors for every sink unit, dedicated or an older appliance named «حوض». His own file needed no rewrite: it stored the strip as a 200 mm drawer front at the top, which is read as the strip.
- The 3D view draws the fronts (REQ-105). It drew carcasses and no doors at all: the strip would have been invisible there even once modelled. Every straight unit now gets its fronts as 20 mm plates on the face, from the same `frontsOf` list the elevation and the GLB read.
- The GLB export no longer drops a sink's front: a sink that is not the dedicated base kept its bowl and lost its doors.
- A lacquered panel is no longer drawn with the brushed-aluminium map (REQ-106). Every unit box carried the brushed map with anisotropy, so the brown base run answered the light like glass. The brushed map is now only on appliances.
- Verified against: 289 tests pass, `tsc` clean, the elevation of his wall 0 (fixed strip at the top, two doors under it), and a 390 px frame of the production build.

## App build 103 (21 Dec 2026)
- Finishes cannot lie any more (REQ-102): `finishesOf` reconciles, so a preset name always carries the preset's colour. His own file stored base «بنّي» as #757575 and wall «أوف وايت» as #a6a6a6 — the name he chose and a grey — and now reads #8C7A55 and #FFFDF6. Nothing else in his design was touched.
- The splashback exists (REQ-103): a band from the worktop top to the underside of the wall units on every wall that carries base units, in its own tile material, stopping at the hood where the hood is. His references all have that surface; without it the run read as boxes against plaster.
- The default 3D view frames the kitchen (REQ-101): 64° horizontal, 0.45 of the room diagonal, eye 1.55 m, aimed at 1.20 m, so the run fills the frame and the floor is about a fifth of it.
- Fillers and the hood duct take the unit's finish instead of brushed grey metal; they are stored under the appliance category and were drawn as appliances.
- Poly Haven CC0 sets downloaded into `public/tex`; only the tile band uses one. The plaster and terrazzo sets read mottled and dark at this size and were left out rather than compensated for with the lights.
- Verified against: 286 tests pass, `tsc` clean, and a frame of his own kitchen at 390 px from the production build.

## App build 102 (21 Dec 2026)
- The 3D opens as a room, not a model on a table (REQ-101). The default view is the eye-height preset and the ceiling is on by default, so the room closes instead of floating. Every window opening gets a sky card just outside the wall, because an opening showing the clear colour reads as a grey panel.
- The viewport background is set above 1.0 in linear space so ACES lands it on the room's cream instead of the grey the tone mapper was making of a plain colour.
- Materials, first pass: unit fronts are `MeshPhysicalMaterial` with a brushed map and anisotropy, and the worktop carries a stone grain.
- Verified against: 285 tests pass, `tsc` clean, and a frame of his own kitchen at 390 px in the eye view from the production build.
- Known still short of the reference: the brushed map is too fine to read at 390 px, the worktop grain is faint, and the walls have no texture. That is the next pass, not this one.

## App build 101 (21 Dec 2026)
- The 3D view is a room, not a sketch (REQ-100). Tone mapping: ACESFilmic at exposure 1.0, sRGB output. Environment: a PMREM of three's procedural room at 0.12, so every finish has something to reflect. Light: a rectangle area light sized to the largest window opening and aimed into the room, a key directional at 1.2 with a 2048² PCFSoft shadow map (bias -0.0006, normalBias 0.02, radius 4) whose orthographic camera is fitted to the room, a cool fill at 0.15 and a hemisphere floor at 0.12. Surfaces: per-finish roughness and metalness (fronts 0.44/0.03, worktop 0.22, appliance 0.28/0.65, walls 0.94, floor 0.82) and a 3 mm bevel on every box, so an edge takes a highlight. Ambient occlusion: SSAO at kernel radius 0.4.
- The under-cabinet LED strips are left out of the viewport (REQ-100). At 30 mm tall in the shadow gap they read as bright rods running the length of every run once there was a key light and a real background; the GLB keeps them (REQ-098), because the export is the artifact and the viewport is a working view.
- Verified against: 285 tests pass, `tsc` clean, and a frame of his own kitchen at 390 px from the deployed build.

## App build 100 (21 Dec 2026)
- A unit marked glass draws a glazed front (REQ-099). His file records 15 wall units with `doorType: "glass"`, but every one of them also carries `doors: 0, drawers: 1`; the front layout read the door count, saw zero leaves and one drawer, and drew a plain drawer front. `glassFrontParts` then found no glass face and returned nothing, so no frame, no pane and no light appeared on any of them — in the app, the elevations or the export. Before: 15 units marked glass, 0 drawing glass. After: 15 and 15.
- The door-type control now sets the leaf too (REQ-099): choosing glass on a unit with no leaves sets `doors: 1, leaves: 1, drawers: 0`, so the same silent no-op cannot be created again from the screen.
- A stored field that nothing reads is worse than a missing feature, because the screen tells him it is set. That is the third defect in two days in the gap between what the screen says and what the model does.
- Verified against: 285 tests pass, `tsc` clean, and the count on his own file read directly: `doorType: glass` units 15, drawing glass geometry 0 before, 15 after.

## App build 99 (21 Dec 2026)
- A glazed unit now leaves the app as glass (REQ-098). The export wrote every part as one solid material, so the GLB carried the glass at alpha 1 with no transparency flag and the LED strips with no emission: a customer opening the file saw a pale solid box with a yellow stripe. Glass parts export transparent (opacity 0.28, no depth write) and the three LED cues carry their own light.
- The GLB read-back is a permanent test (`test/glass-front.test.ts`): it builds the scene for a glazed unit and fails if a glass part comes out opaque, if the frame loses its colour, or if an LED loses its emission or its strength. Main's point: those three drift the same way, so the test holds all three.
- Found by the check recorded in build 98 — export a glazed unit, read the exported file, look at it with its light on, before calling it done. It was the first defect tonight found by a check rather than by him.
- Verified against: 284 tests pass, `tsc` clean, and a GLB exported from the deployed build read back by hand: the glass panes carry alpha 0.28 with BLEND, the LED carries its emissive factor, the frame keeps its dark colour.

## App build 98 (21 Dec 2026)
- Picking a unit no longer repaints it (REQ-096). The selected unit was drawn with a blue emissive tint, so a freshly placed cabinet came up blue and read as a broken material — his first question about the sink unit was why it was blue. Selection is now a blue box outline round the unit, and the unit keeps its own finish. A sink base has no single mesh of its own (it is drawn from its parts), so the outline is the union of every mesh carrying its unit id.
- A glazed unit is glazed on its side too (REQ-097): the shell's two sides are glass with a dark post at each front corner, where the first shell was panelled on the sides and his reference shows glass.
- A new check for glazed work, recorded in PENDING_TASKS and in the registry: a glazed unit is exported and looked at from outside with its light on before it is called done. Every defect he found in ten seconds tonight — the mirror 3D, the solid carcass sealing the shelves, the blue selection — was invisible to a check of the thing we had just changed.
- Verified against: 283 tests pass, `tsc` clean, production build ok; a fresh design rendered with the tower and the sink unit placed, once with the unit selected and once without: the unit stays brown in both, the outline appears only when selected, and the tower's side is glass.

## App build 97 (21 Dec 2026)
- A glazed unit is drawn as an open bay, not as a solid box behind glass (REQ-095). With the carcass as a solid box the tower read as a brown ladder: the shelves and the light were inside the box and could not be seen. The carcass is now a shell — back, two sides, top and bottom in a pale bay colour — with the shelves and a light under each shelf inside it, so the unit reads as a lit display column.
- Verified against: 282 tests pass, `tsc` clean, production build ok; a fresh design with the tower placed from the library rendered and looked at, with nothing selected so the unit's own finish shows.

## App build 96 (21 Dec 2026)
- The glazed front is verified in a rendered frame (REQ-092). The first attempt put the frame, the glass and the light inside the carcass depth, where the carcass hid all three; they now stand proud of the front plane, and a fresh design with a glazed upper shows the black frame around two glass leaves with the light inside the bay.
- Shelves inside a glazed unit (REQ-093): 20 mm shelves every 400 up the carcass, set 20 clear of the front so the glass shuts in front of them, in the scene and the export.
- The light outside the bay (REQ-093): every wall unit carries a strip under its front edge, so the worktop is lit from under the unit as well as the bay being lit from inside — «بالإضاءة اللي جواه، بالإضاءة اللي بره».
- The glazed display tower is a unit he places (REQ-094): «برج عرض بزجاج» in the library, 400 wide, 600 deep, full height to just under the ceiling, glazed front with the dark frame and shelves up its height.
- Verified against: 282 tests pass (4 new in `test/glass-front.test.ts`), `tsc` clean, production build ok. A fresh design with the tower and the sink unit placed from the library was rendered and looked at: the tower shows its dark frame, its glass and its shelves, and the sink base shows the standard bowl and tap.

## App build 95 (21 Dec 2026)
- The sink unit is one standard, taken from his reference images (REQ-091). The bowl was a fraction of the unit (72% x 58%), so a 900 unit and a 600 unit gave different sinks; it is now a fixed single rectangular bowl 520 x 400, set back 110 from the wall with 90 of worktop in front of it, centred on the unit, with the tap centred behind it. A narrower unit keeps a bowl that fits rather than one that overhangs, and no unit ever gets a bowl bigger than its own counter.
- A glazed front now carries its dark frame, its glass and the light inside the bay (REQ-092), as real prisms in the scene and the export rather than a colour on a door. Frame 40 mm around each leaf, 26 mm proud of the carcass; the glass pane inside that band; a bright strip at the top of the opening. His reference shows black aluminium frames and the light coming from inside the bay, not only from a strip under the unit.
- Verified against: 278 tests pass (6 new: `test/sink-standard.test.ts`, `test/glass-front.test.ts`), `tsc` clean, production build ok. The sink standard was placed in a fresh design in the app and looked at in the 3D: the bowl and the tap are there and read as the reference. The glass frame is built and tested but NOT yet confirmed in a rendered frame — see PENDING_TASKS.

## Build 94 — the pipeline refuses to ship the previous commit (21 Dec 2026)
- `npm run build` now runs `scripts/verify-build.ts`, which stops the build when a `.zip` is still in the checkout (REQ-090). The app ships by uploading `kitchen-cad.zip`; the import workflow unpacks it in a second commit and deletes the archive. A build triggered by the upload itself therefore runs on the tree that still holds the previous source — it goes green, the version bumps, and the APK carries the code from before the change. That shipped 1.0.112 and happened again tonight on 1.0.118 and 1.0.120.
- The guard also writes `dist/build-stamp.json` with the bundle name and prints it in the build log, so the name the site serves can be compared with the one inside the APK.
- Verified against: 272 tests pass (2 new in `test/build-guard.test.ts`), `tsc` clean, and the guard run by hand: with a `kitchen-cad.zip` in the tree the build stops with its message, and without it the build finishes and prints the bundle name.

## App build 93 (21 Dec 2026)
- The direction note moved to the top of every elevation sheet (REQ-087). It was drawn under the unit schedule, which on a 390 px phone falls below the fold, so the sheet still opened without it: it is now the first thing on the page, above the dimension chains.
- Verified against: 270 tests pass, `tsc` clean, production build ok; the 390 px elevation sheet of wall 1 shows both note lines above the drawing, and the exported svg carries them as `data-kind="elevation-facing"`.

## App build 92 (21 Dec 2026)
- The 3D was a mirror image of the plan (REQ-089). Plan y was negated into world z, which is a reflection, so the room was built backwards: his cooker sat on the 3D's right while the plan draws it on wall 3, the tall run was swapped with it, and no camera could put wall 0 at the top and wall 1 on the right at the same time. The conversion is now `planZ` in `src/ui/ThreeView.tsx`, one function used by every box, extrusion, slab, tape point, label and camera preset; the plan's y is no longer negated.
- The four wall numbers now read where the plan puts them: wall 0 top, wall 1 right, wall 2 bottom, wall 3 left, with the sink on wall 0 and the cooker on wall 3 exactly as the sheet draws them.
- Verified against: 270 tests pass, `tsc` clean, production build ok; his own kitchen rendered in the 390 px top view next to the plan SVG and compared unit by unit (sink, cooker, tall run, door wall).

## App build 91 (21 Dec 2026)
- The views now agree on which side you are looking from (REQ-087). «من فوق» was shot from the wall-0 side, so the plan's top wall appeared at the bottom of the screen and a unit could not be followed from the plan into the 3D. The camera now sits on the wall-2 side looking at wall 0: wall 0 top, wall 2 bottom, wall 3 left, wall 1 right, exactly the plan's orientation. The elevations are untouched — they are inside views and were correct.
- Every elevation sheet carries a direction note under the schedule (REQ-087): which wall it is, that you are looking at it from inside the room, that wall-start (0) is on your right and the end on your left, and that what the plan draws on a wall's right appears here on its left. Two lines, so the whole note fits inside the sheet.
- The 3D carries the plan's wall numbers (REQ-087): four chips, one just inside each wall at its middle, so a unit can be followed from one view to another by its wall alone. The plan already numbered its walls and marked the start-0 end.
- No handle geometry anywhere (REQ-088). His rule is no visible hardware on any unit; the export was emitting a bar for every bar-front (61 meshes in his kitchen). The bars are gone from the GLB and the fronts no longer claim one, so the aluminium fronts read as push-to-open. Checked first: every one of the 61 was a bar derived from a front's own hinge side, none was standing in for a door edge or a profile, so nothing else was lost with them.
- Verification: 270 tests pass, `tsc` clean, production build ok. The scene-export test now requires zero `-handle` meshes and still requires the front panels.

## App build 90 (21 Dec 2026)
- «من فوق» is a dollhouse view, not a straight-down one (REQ-086). From directly overhead every front is edge-on, so the room read as grey blocks with no finish and no unit divisions; from about 66 degrees, over the room's own footprint, the worktops, the fronts, the sink bowl and the base/wall/tall difference are all visible.
- Verification: 270 tests pass, `tsc` clean, production build ok. The 390 px frame shows the sink with its bowl and tap, the cooker with its burners and oven door, the worktops and the upper run in their own finishes.

## App build 89 (21 Dec 2026)
- The cooker face reads as an appliance instead of a dark artefact (REQ-084): an oven door with a window band and a knob strip, drawn on the face and proud of it, instead of a panel recessed behind the door line where it z-fought the cooker's own doors.
- The «2 ⚠» badge on his own kitchen was noise and is gone (REQ-085). The front check compared a unit's drawers with the whole front height, so every ordinary drawer-under-doors unit was flagged: his «حوض» and his «دولاب منظفات» both were, with nothing wrong in either. A full drawer bank is still held to the front it has to fill, and every unit's fronts must now run from the top of its plinth to the top of the unit, which is the check that catches a real gap.
- Verification: 270 tests pass, `tsc` clean, production build ok. His own file now raises 0 issues (it raised 2), and the 390 px 3D frame shows the oven door, its window band and the knob strip, with the badge reading a tick.

## App build 88 (21 Dec 2026)
- An older «حوض» now carries the same bowl, tap and real worktop opening as the dedicated «وحدة حوض» (REQ-082). His kitchen uses the older item, and `carriesWorktop` skipped it, so the counter had a bare 800 mm gap at the sink instead of a cut-out. The counter now runs over it with a 576 x 348 mm opening centred at 2050, the bowl and tap sit under it, and the unit keeps its own carcass so it cannot vanish from the 3D. The plan keeps its approved appliance symbol.
- Appliances carry a body instead of being empty boxes (REQ-083): four burner discs and an oven front with a knob strip on the cooker, a control strip on the washer, a plinth grille on the fridge, a canopy under the hood, a window on a microwave. Every size is derived from the unit's own width, depth and height and stated in `src/core/applianceParts.ts`; no dimension is invented and no unit moves.
- The appliance name table moved to `src/core/applianceNames.ts` so the plan symbol, the export and the sink bowl read one table.
- Verification: 270 tests pass (4 new in `test/appliance-bodies.test.ts`: the older sink's slab and opening, its bowl and tap in the export, every appliance's parts inside its own unit, and no body on a plain cabinet). `tsc` clean, production build ok.

## App build 87 (21 Dec 2026)
- The dimension chain under an elevation closes on the wall length it is printed under (REQ-077). Corner units carry no `wall`/`along`, so a chain built from straight units alone left their legs out: wall 3 read 20+900+20+600+640+20 = 2200 against an overall 3600, with the 1000 corner leg and the 400 cleaner's tall unit missing. Every leg that lands on the wall is in the chain now, and a layer that tiles the wall without overlapping also gets its bare runs as dashed gap segments, so the numbers add up exactly. Wall 3 now reads 400+20+640+600+20+900+20+1000 = 3600.
- A corner upper that stops below the second tier is marked open (REQ-078): the 500x500 notch above each corner is hatched and labelled «فراغ» with its size, and the schedule names it with its height. A wall with no notch is unchanged.
- The reveals either side of a window are drawn as window clearance (REQ-079): the two 50 mm strips at 1400-1450 and 2650-2700 are hatched in the clearance colour, named «خلوص 50» above the window with a leader to each strip, and listed in the schedule. Only a strip that runs to the ceiling is marked, so an ordinary gap beside an opening is left alone.
- A file the editor wrote can always be reopened (REQ-080). The drawer count and its height list are one edit now, and so are the door count and the leaf widths; the loader drops a stale list instead of refusing the file. His own 21 December kitchen, saved with three drawer heights for two drawers, opens instead of being rejected.
- The colour he sees is the colour he named (REQ-081). A finish named after a palette colour wears that colour on load and on every edit, and picking a colour off the palette takes the palette's name; a palette name with a hand-picked colour becomes «لون مخصص». His file's «بنّي» #757575 and «أوف وايت» #a6a6a6 come back as brown and off-white, and the elevations with them.
- Verification: 266 tests pass (11 new in `test/load-repair.test.ts` and `test/elevation-drawing.test.ts`, including the chain closing on every wall of his kitchen and of the sample, and nothing the drawing writes sitting on a cabinet face). `tsc` clean, production build ok. Production bundle at 390 px: his file imported, finishes brown/off-white, two 50 mm clearance bands on wall 0, the notch marked on walls 1 and 3, the chain printing 400 and 1000 on wall 3, no text measured on a face in CSS pixels, and the five-page sheet exported.

## App build 86 (20 Dec 2026)
- Added a dedicated sink base from the catalogue: a configurable 200 mm fixed front with two doors below, a basin, tap and illustrated water, and a proper opening in the worktop in the app and GLB. A project retains its old sink item until explicitly changed.
- Added a configurable, colourable base plinth, default 80 mm, contained within existing unit height. A standard base remains at 900 mm underside / 930 mm top with a 30 mm worktop.
- Moved unit names, separator notes and curved-end radius callouts into a separate schedule on elevations. Feature labels avoid unit faces. Plan labels, model geometry and door arrangement remain intact.
- Verification: 255 tests pass, app build passes. Mobile web at 390 px: add a sink, edit fixed panel and plinth colour, reload and inspect the plan, elevation and 3D. Geometry test confirms the GLB worktop hole is unobstructed by a ray cast through the basin.

## App build 85 (20 Dec 2026)
- Plan: recognizable appliance symbols and cabinet front strips now paint above footprints, in the room's own frame. Legacy appliance names work without touching saved projects. Door strips show the same leaves and widths as the model; drawer and folded-corner faces have their own marks.
- A fridge icon's small arc is schematic, not a clearance. Extra trade symbols for dishwashers, microwaves, freezers and water heaters work on existing named appliance units; no arbitrary sizes or new catalogue types were added.
- Verification: 249 tests pass. The owner's file and the sample have exactly the same dimension groups and footprint coordinates as build 84 at print and phone scales. Both the owner's file and a ten-appliance test plan were visually checked at 390 px. The browser SVG export also carries the symbols.

## App build 84 (20 Dec 2026)
- Materials: named and outlined the custom colour picker and its name field. Base and upper finishes now have separate, labelled cards. Both cards checked at 390 px; preset persistence and the 242-test suite pass again.

## App build 83 (20 Dec 2026)
- Export now has a design takeoff and UTF-8 CSV: front sizes, separator dimensions, and nominal outside front perimeters only. The warning is part of the screen and CSV. No fabricated allowances, DXF, or wood-panel schedule.
- Materials now has the project's brown and off-white presets plus custom name/colour for the base and upper runs. Saved projects and the existing room finish editor are unchanged.
- Tests: 242 pass, type checking and production bundle build pass. The real project opened at 390 px: 27 takeoff rows, 50,644 mm nominal, browser download and the Capacitor file/share bridge simulation pass. Preset applies to one run and survives reload. APK install on a handset was not part of this check.

## Render build — 20 Dec 2026 (render pipeline, not an app build)
- Fixed: doors and drawer fronts were built *inside* the carcass. `build_units` placed a front prism at `depth-20..depth` while the carcass prism already runs the full `0..depth`, so every front was buried in the body with its outer face exactly coplanar with the carcass face — 28 of them in his kitchen. Fronts now sit proud, `depth..depth+20`. Whether that is what made them render black is being checked by the render itself; the geometry fault is real either way and is recorded in REQ-070.
- Added: `front_diag` in the render metadata (`<name>_render.json`). For the first six fronts it records the material name, the base colour and roughness read back from the Principled node, the object's material slots, the polygon count, each polygon's material index, the polygon normals against the front direction, the front's depth range and how deep the carcass runs behind it. The answer to a render defect is now a fetched file, not a log viewer.
- Fixed (same run): the worktop was mirror-gloss because `render/presets/kitchen.json` pinned `rough` 0.08 over the code default; 0.45 now, and the code default matches.
- Tests: `render/test_geometry.py` 20 pass.

## Build 82 — 20 Dec 2026
- Fixed (owner, 20 Dec 18:11): every wall number the app shows is now the file's own number. The plan, the elevations, the wall pickers, the unit panel, the issue messages and the PDF sheet used to label walls 1..4 while the model, the export and his own file number them 0..3, so the wall the drawing called 3 was data wall 2 and the one it called 4 was the wall with his door. A design desk read «حيطة ٣» from the drawing as the wall the app would call 4 and put a run across the door. They are the same numbers everywhere now, 0 to 3.
- Added: the plan marks the corner each wall's distances start from (a small 0 at the wall's start vertex), so a printed sheet cannot be read from the wrong end.
- Tests: 234 pass (1 new). tsc clean. Build ok.

## Build 81 — 20 Dec 2026
- Added: runs that end in a curve. A straight unit takes a radius on either end (or both) — square is the default and stays 0, 100 and 150 are one tap, and any number is accepted up to half the unit's width. The end of the unit is cut by the arc, the worktop follows the same curve pushed out by its overhang, the doors and drawers stop where the curve begins, the plan draws the arc, the elevation shows the end receding with its radius, and the 3D and the GLB carry the rounded outline as a polygon.
- The square case is pinned: `test/fixtures/square-baseline.json` records every unit outline, the wall report and the sorted worktop slabs of his own 2400x2100 export (20 units) and of the sample kitchen, taken from the code before this change, and `test/square-pin.test.ts` asserts they are still identical. Nothing in his file moved by a millimetre.
- Tests: 233 pass (6 new in test/curve.test.ts, 2 in test/square-pin.test.ts). tsc clean. Build ok.

## Build 80 — 20 Dec 2026
- Added: two-tone cabinetry. The base run and the upper run each take their own finish — a colour, a name he chooses, and panel or glass fronts — and the elevations, the 3D and the exported GLB all read it from one place (`core/finish.ts`). The plan is deliberately unchanged: it is read for measurements. A project written before this opens looking exactly as it did, which the tests pin.
- Replaced five hardcoded colour constants (elevation CSS, the 3D materials, the GLB materials) with that one reader.
- Tests: 225 pass (4 new in test/finish.test.ts). tsc clean. Build ok.
