# المرجع

**مرجع المنتج هو KitchenDraw** (دراسة موثّقة: `docs/kitchendraw-reference.md`). أي بند جديد يتقاس عليه.
**الاختلاف الوحيد المعتمد: الرندر — بتاعنا، مش بتاعهم.**

---

# A FINGER PLACES, A NUMBER MEASURES (branch work/walls-220, 1 Jan 2027)

«أحط نقطة… أكتب مقاس… وأحدد الجهة… وزاوية ٩٠… بيطلع الجنب بميل.» A finger on a plan is a point, never a length and never
an angle: it lands where it lands, so a wall drawn by dragging is a wall that is a few degrees off, and a room of four
such walls is a room he cannot use. The drawing now splits the two jobs. The tap places the corner and picks one of the
four exact axes — the nearest one, always, however far off the finger was. The length is typed on a keypad in metres or
centimetres and converted to whole millimetres by integer arithmetic, so «1.2 م» is 1200 mm and not 1199.9999999999998.
The corner angle is computed from those two integers, which is why it is exactly 90.000° and why it is shown before the
wall is committed instead of being discovered later on the sheet.

A wall that is not square still exists — a chimney breast, a splayed corner — so the angle is a field he can type. It is
just no longer something a thumb can do by accident.

Measured on the built app at 360×800 CSS, DPR 2, with touch: three taps on the old build gave corners of 97.03° and
40.07°; point, 3 m, down, 2.4 m, left, 3 m and «اقفل» on this one gives 90/90/90 and 3000 · 2400 · 3000 · 2400 in the
model.

# A CATALOGUE IS A RECORD, NOT A DESIGN (build 195, local)

293 rows arrived from five suppliers, and the two things that would have made the list look finished are the two
things that would have made it wrong: an Arabic name for every colour, and a colour value for every chip. Neither
exists in the export. So the rows keep the suppliers' own English names, the code stands in where there is no name,
a missing field prints «—», and every chip that came from a colour word rather than a published value says it is an
approximation. The catalogue's job is to be the record the workshop orders from; the moment it starts filling gaps,
it becomes a design decision nobody made.

# WHAT IS NOT KNOWN DOES NOT GET A NUMBER (build 192, local)

Fifty-six accessories arrived with a status on every row: twenty-seven confirmed, twenty-nine «مش متأكد». The easy
thing is to fill the gaps so the list looks complete; the expensive thing is a kitchen built on a width that came from
nowhere. So the twenty-nine are in the app, named, and switched off: they answer no width, no load and no price, they
never enter a count, and the row itself says «أبعاد غير مؤكدة». A test is the fence: if a pending row ever reaches a
count, a width or a price, it fails.

The same rule held for the prices the report does write: «420-535» is a range, and it stays a range. Nothing averaged
it into a number the owner never said.

# A DRAWING THAT PRINTS WRONG IS A WRONG DRAWING (build 189, local)

The sheet declared its scale and the page was sized from it, and then the PDF writer took a 22 pt printer margin off
that page and shrank the drawing with it. On his kitchen 1:50 printed as 1:53. Nothing on the paper said so: the
number printed on the sheet and the number a ruler found disagreed by 6 %, and a workshop measuring 1000 mm off the
paper got 943 mm. A margin is right on a page whose size the paper decides; on a page the drawing decided, it is a
silent error in every dimension at once. Scaled pages are fitted edge to edge now, and a test multiplies the printed
width back out to prove 1000 mm of kitchen is 1000 mm of kitchen.

The plan had the other half of the same problem: no scale at all, a picture sized in pixels, printed at whatever the
paper happened to be. It picks a standard scale from its own size, prints it, and states its own width in millimetres.

**And the work.** Every edit is saved through a 400 ms debounce, so the last drag before he switches app was sitting
in a timer when Android took the page away. The save now runs on `pagehide` and when the page is hidden, the Android
file goes to the documents folder instead of the cache folder Android clears on its own, and a failed write shows on
the error line instead of a tap that appears to work. The file also keeps its Arabic name: «مطبخ-sheet.pdf» used to
arrive as «-sheet-2026-12-28.pdf», a name that says nothing about which kitchen it is.
# THE CORNER IS A CABINET (build 189)

A corner unit was a shape with a blank front. In the 3D it had no door; in the elevation it had no door unless it was
the L body; the 135° chamfer had none anywhere; and nothing in the app knew what goes inside one. That is the piece of
a kitchen that is hardest to draw and the one a client opens first.

`src/core/corner.ts` is now the single source for it: six mechanisms (folding pair, diagonal door, carousel, Le Mans,
Magic Corner, corner drawer bank), each with the body and layer it fits, the motion its door makes, where the grip
sits, and the parts behind the door. The motion is the makers' own — Blum's 60° bi-fold hinge folding first and the
155°/170° cabinet hinge swinging the pair after it; Hettich's 85° Le Mans swing; Kesseböhmer's Magic Corner where the
rear basket rides forward into the front one. The sources are in `docs/CORNER-UNITS.md`.

Two bugs were in the way and are gone. Leaf A of the L corner started at the room corner instead of the inner corner,
so it was drawn across the cabinet's own body; and the 135° corner had no front at all, in the 3D, the elevation or the
takeoff. The first is fixed at the source, so plan, elevation, 3D and export moved together; the second is fixed in the
3D and the elevation, and the takeoff still omits the chamfer because `test/takeoff.test.ts` asserts that omission and
the rule is not to break an existing test. That gap is written down, not hidden.

The corner also stopped being a solid block when it opens. Its carcass becomes a shell — bottom, top, the two walls and
the two leg ends — so the trays and the baskets are visible, the same way a glazed bay is drawn open. And a leaf that
would swing through a cabinet stops at a smaller angle rather than being drawn through it.

Where the handle goes is data now, not a drawing decision: one grip on the folding leaf at its free end, a vertical pull
63 mm in from the opening-side stile on a diagonal door, a drawer's grip along its top edge. It is drawn as the grip
groove his handleless fronts already carry, so no bar handle has appeared anywhere.

«الترولي» is a pull-out box that carries an appliance: one full-height front, the box out with its bottom, sides and
back, the appliance inside it. It is free-standing, because his answer to "beside the corner or in front of it" was
that he moves it where he wants.
# THE CATALOGUE IS THE MARKET'S NAMES (build 189)

He asked for the materials catalogue to be built by research, not by him: «دي مش بتاعتي، دي الحاجات دي كلها إنت اللي
تضيفها». So the catalogue is no longer a colour wheel with five stones — it is 114 names read off Egyptian factory,
yard and supplier catalogues, in four sections, each one wired to the surface it is actually sold for.

**The rule that shapes it:** «لو مش متأكد من اسم، متضيفهوش — الأفضل قائمة أقصر وصح». So every entry has a source in
`docs/materials-sources.md`, and the names that could not be confirmed are written down there with the reason
(«إسكا» as a marble, زعفرانة and البستر with no colour, مصطفى and أوريكس with no confirmable factory page) instead of
being guessed into the app.

**Four channels, not one.** A marble floor, a granite top, an aluminium profile colour and a leaf product are four
different fields in the model, so the catalogue is chosen for a target first: floor, splashback, worktop, doors,
aluminium. A stone carries its use and its cuts (2 / 2.5 / 3 / 4 cm) and the worktop pick writes colour, veins and
gloss into the slab. The aluminium colour reaches a glazed leaf's frame — and only when a profile was actually picked,
so every project written before today opens with the frame it had.

# THREE COLOURS, AND A ROOM YOU STAND IN (build 178)

A kitchen is not one colour. The box, the leaf and the side panel are bought separately and painted separately, and he
changes each one by hand. They are now three fields, three colours, and a test that changes one and proves the other
two did not move.

The default view is eye level. The corner view was the first thing a client saw and it made a kitchen into a dollhouse
seen from above; a kitchen is judged standing in it, so that is where the view starts now. The dollhouse is still
there as a button.

The light is stronger and the leaf has a clear coat. That is closer to a room, and the frame says so, but it is not a
photograph: a photograph needs a surface with a map and a normal on it, and the leaf still has a colour and a coat.

# A NAME IS THE PRODUCT (build 177)

The materials tab had a colour wheel and five worktop stones. What he actually sells with is a name: «ستاتواريو
60.5×121» is a board a client can be quoted for, and a colour swatch is not. So the catalogue is a list of names from
the maker's own published collections, with the Arabic name beside the maker's and the size where the size is part of
the product.

**And a line we are not crossing.** The textures inside KitchenDraw are licensed to KitchenDraw; copying them into an
app he installs is redistribution, whatever the intent. Each entry therefore carries a `look` the app draws itself,
seeded by the entry's id so the same name draws the same veins every session. The name is his; the surface is ours;
the sample board decides the rest.

# A DRAWING HAS NO LIGHT IN IT (build 176)

The technical view had been a grey wash under a filmic tone curve for a dozen builds, and every frame of it looked
like a dim render of a kitchen rather than a sheet. The fix was not a better grey: it was removing the light. Unlit
white faces, black edges, no tone mapping, white background. The same geometry, and it reads as paper.

Two smaller versions of the same mistake went with it: appliances kept their own materials (one steel fridge in an
otherwise white drawing, which reads as a fault rather than as detail), and the interiors only existed when the owner
toggled «افتح الكل» — so the view built to explain how a kitchen is made showed it closed.

**The rule:** a display mode is a claim about what the thing is. If the claim is "this is a drawing", then nothing in
the frame may be lit, tinted or closed for a reason that belongs to the other mode.

# THE MACHINE RAN OUT OF MEMORY, NOT THE APP (25 Dec 2026, not yet pushed)

Seven consecutive smoke runs failed after four had passed, with three different errors that had nothing to do with the
product: a 30 s navigation timeout, a `locator.click()` that never settled, and a browser launch timeout. The cause was
the box: **267 chrome processes and 90 MB of free RAM out of 1992**. Every killed test run left its browser behind, and
after enough of them the next launch could not get memory.

Two things come out of it. First, a harness that fails three different ways in a row is usually one environmental cause,
not three bugs — read `free -m` and `pgrep -x chrome | wc -l` before reading the stack trace. Second, the test harness
must clean up after itself: kill the browser in a `finally`, and do not leave a profile directory behind per run.

The fix that mattered in the checks themselves: **wait for the result, not for a number of seconds**. The PDF lands at
4496 ms on this machine and the check waited 4000, so it failed one run in six with nothing wrong in the app. Sheet,
JSON, plan drawing and canvas readiness all poll now, and `page.goto` uses `domcontentloaded` rather than
`networkidle0`, which the dev server's HMR socket can hold open for the full 30 s.

# A WARNING IN A TEST IS HALF A WARNING (build 175)

`checkProject` returned the tile-mismatch warning and a test asserted it. Nothing showed it: the issues sheet renders
whatever `checkProject` returns, so the wiring was there, but nobody had looked at the screen with a project that
trips it. The owner's words: «المستخدم مش هيقرا الاختبارات، هو هيبص على الشاشة».

So the rule for anything the user is meant to see: the proof is a frame of the screen showing it, with the state that
causes it set through the controls a user would use — not a green unit test, and not a fixture that bypasses the UI.

# THE FLOOR WAS A POLYGON, AND NOBODY HAD LOOKED (build 174)

The floor's tile size sat in the materials tab for two builds while the slab in the 3D stayed one flat colour. The
first fix went into the box loop, where every wall, the ceiling and every carcass is built — and it did nothing,
because the floor is a polygon (`polygons.push({ id: 'floor', ... })`), not a box. A frame showed it: the floor was
still flat after the code was "done".

The lesson is not "read the scene" — it is that a change which compiles, passes its tests and runs can still be in the
wrong place, and the only instrument that catches it is the frame of the thing itself. The unit test proved the
arithmetic; the picture proved the wiring.

# A BUILD IS ONLY AS GOOD AS THE TREE IT WAS BUILT ON (build 174)

Two builds failed with `Property 'surfTile' does not exist on type 'Strings'` while `tsc --noEmit` was clean on the
machine that pushed them. The cause was not the type: a string key had been added to `src/ui/strings.ts` locally and
never pushed, so the local tree and origin disagreed about what `Strings` was. The local check passed because it was
checking a different program from the one CI built.

This is the same family as the "uploaded is not committed" lesson at the top of this file: both are a claim about a
state nobody read back. The rule that comes out of it:

**Before trusting a local green, prove the local tree is the tree that will be built.** `git diff --stat origin/main --
src test` names every file that differs, and it is one command. A file that is newer than origin and part of the build
is either pushed or the local run means nothing.

**And the second half, from the same night:** a delete-then-upload leaves a commit with the file missing. CI builds on
that commit too, so a red run right after a push can be a red run on a tree that never existed as a product. Read the
commit the run was built from before reading the failure.

# THE BAND BEHIND THE WORKTOP IS A TILE (build 173)

Item 64 was the same fault as item 63, one surface over: the splashback in the 3D was built once with a photo of long
white tiles, and the tile row in the materials tab moved a label while the wall stayed the same. A finish that reaches
the screen and a finish that reaches the model are two different things, and only the second one is a feature.

The fix has two halves. The band reads `fin.backsplash` — tiles, one plain colour, or the wall itself — and when it is
tiles the joint is drawn at the size he bought rather than at whatever the photo was shot at. The arithmetic that puts
the joint on the module lives in `splashTileRepeat()` in `core/finish.ts`, not in the renderer, so it is checked by a
test rather than by an eye: a 4100 x 570 mm band is 3.417 x 0.95 repeats of a two-tile 60x30 canvas, and the same band
is 6.833 x 0.317 at 30x90. Measured off the mesh's own material in a live dev server, not off the picture.

**What the frames can and cannot carry.** At the recorded camera (radius 5.9 m) the band is about twenty pixels tall
and the joints do not read at all — four tile sizes look identical. The evidence had to be a camera inside the room at
one metre, and that is a different frame, not the same frame closer. Saying which frame proves what is part of the
report, not a caveat after it.

**And a warning that was a real fault.** The "unique key prop" warning in the materials tab was the palette reading
`Object.values(DEFAULT_FINISHES)` — every surface in the project, ten of them, unnamed, keyed on `undefined`. It is
`FINISH_PRESETS` now. A development warning that names a component is a defect with a location, not noise.

# «اترفع» مش «اتحفظ»: القراءة من origin هي الحكم (25 Dec 2026)

دفعت ستة ملفات مصدرية ورا بعض في أمر واحد. الموقع رجّع `uploaded: true` لكل واحد، والكوميتات ما اتحفظتش — ولا واحد.
اللي كشفها إني قريت الملفات من origin وقارنت الـsha، فلقيتها بالنسخة القديمة. دفعتهم تاني ملف ملف مع قراءة تحقق،
وبعدها طابقوا.

**القاعدة من هنا ورايح:** أي دفع بيتأكد بقراءة الملف من origin ومقارنة الـsha، مش بالرد اللي بيقول «اترفع». ودفع
أكتر من ملف في أمر واحد مش مضمون — ملف واحد في المرة، وتحقق بعده.

# ONE NUMBER, AND A DRAWER BANK THAT SHOWS ITSELF (build 169)

Three things the owner settled in one message, and all three were the same shape of fault: something that was
technically true and practically misleading.

**The build number.** The app printed `#510 · a1b2c3`; Android printed `1.0.510`. Both named the same install, and a
report that quotes one while a phone shows the other cannot be checked. The stamp is the version name now, built from
the same run number the workflow writes into the APK.

**The drawer bank.** Every drawer came out the same distance, so the front above hid the inside of the drawer below:
five drawers open, one visible. Each one now comes out 22% less than the one above it, and a test asserts that no two
drawers in one unit share a pull distance. The rule behind it is his: a view that opens everything must show
everything, or it is a picture of the idea rather than of the kitchen.

**The saved files.** Reconciling a finish colour on read fixes the screen and leaves the file wrong, and the file is
what a backup and every other reader sees. Opening a project now repairs it and writes it back.

**And one refusal, on purpose.** A top-hinged flap lifts about its top edge; this view builds every surface from a
plan polygon plus a height, so a flap drawn there would read as a shelf from the side. It stays shut and the controls
say so in one line. A shape that looks open and is not is worse than a sentence that says it does not open.
# A SWITCH THAT LIES ABOUT WHAT IT SWITCHED (build 168)

Three clean-profile runs of the published build found it, and no unit test could have: the dimension chains were
removed inside the technical block, so they were only ever taken out on the way *in*. Switch the drawing off and the
chains stayed where they were, figures and witness lines over a coloured kitchen. The removal runs on every render
now, before the technical pass, and the chains are built only when the drawing is on.

**The measurement that settled it** is a count of objects in the running scene, not a look at the picture:
`__three.count('chains')` reads 0 → 1 → 0 across off, on, off. Before the fix the last number was 1. The frame said
the same thing, but a count is what tells you *which* thing is still there.

**The lesson.** A display mode owns everything it added. If the code that removes it lives inside the branch that
creates it, the mode can only ever clean up after itself in the direction that recreates it. Every switch in this
view is now checked in both directions, not just the one that turns it on.
# THE COLOUR ON THE SCREEN IS THE COLOUR HE CHOSE (build 167)

A client picking «بنّي» `#8C7A55` and then seeing (62,51,30) on the phone is being shown a different kitchen. The
lights in the 3D view summed to well under the level that lets a surface read its own albedo, and ACES tone mapping
took the rest, so every front came out at 44% of its colour and the whole room read grey-brown. The fix is not a new
material: it is light. Hemisphere 0.34 → 1.15, key 0.75 → 1.0, fill 0.3 → 1.7, window 4.2 → 4.8, exposure
1.0 → 1.18, and the same front now reads (138,121,85) against a design colour of (140,122,85).

**The shadow had the same shape of error.** It was there, so it was called done; measured, it was 25 levels between
the floor beside a unit and the open floor, which reads as a smudge rather than as a shadow. It is 43 now, and the
in-room clipping is unchanged at 1.1%: the picture is brighter, not blown.

**What was measured and what was not.** The front on the recorded camera is within 2 per channel. The same front in
«زاوية العين» reads (128,106,64): that face is turned away from the warm key, and lifting its blue means a cooler
key or a different tone map, both of which repaint the cream walls he approved. That is a trade for him, not a
number to force, so it is recorded in PENDING_TASKS rather than quietly applied.

**The rule this build is written under:** a colour claim about the render is a measurement of pixels in a frame from
a named camera, not an impression of the picture. Every number here names the patch, the frame and the camera.
# THE FILE AND THE SCREEN NOW SAY THE SAME COLOUR (build 166)

His project stores base «بنّي» as `#757575` and wall «أوف وايت» as `#a6a6a6`. The screen has been right since
REQ-102 — a preset's name wins over a stored colour that disagrees with it — and that was read as the bug being
fixed. It was not: the repair happened on the way in, so the screen was right and the file stayed wrong. Every
backup written from that file carried the greys, and anything reading it from outside the app, the render desk
included, drew a grey kitchen. A colour that is right in one reader and wrong in another is not a fixed bug.

Saving is the moment the disagreement can be repaired on disk, so `serializeProject` writes the two named finishes
reconciled. Two limits, both deliberate: only the finishes that carry a name (a surface with no name has nothing to
disagree with), and only when they actually disagree — a project whose colours already match is written
byte-identically, so the round-trip tests stay green and a save never rewrites a file nobody asked to change.

**The general lesson.** Reconciling on read hides a data fault from every path that goes through the reader, which is
the path the developer looks at. The test that catches it compares what is written with what is displayed, on a file
that is known to be dirty — his own.
# A LIGHT WITH NO LIGHT IN IT: THE LED STRIPS, ONE MESH (build 165)

The LED strips were taken out of the 3D view because each one was its own surface and they read as bright rods
running the length of the run. The owner asked for them back, with the cost named in advance: emissive material only,
no real light, one merged mesh, and the frame rate measured before and after. That is what shipped. 53 strips — 27
under the wall units, 26 inside the glass fronts — are one mesh with one emissive material, and the technical view
still leaves them out because a drawing has no lighting in it.

The numbers, from the running page and not from reading the source: draw calls 409 → 384, triangles 14,768 →
15,092, 15.7 → 16.5 fps on his own kitchen at the recorded camera in headless Chrome on SwiftShader. Draw calls
went **down**: the 26 glass-front strips that were already drawn separately became one, and the 27 under-unit strips
ride along inside it for free. Because the frame rate did not drop, no toggle was added — his rule was a toggle only
past a 5 fps drop, and adding a switch nobody needs is its own cost.

**The lesson that repeats.** "It costs one draw call per strip" was never measured before, so the strips were removed
and the reason recorded as if it were a fact. The measurement says the opposite: merging made the frame cheaper than
the version without them. A performance claim about a scene belongs to `__three.perf()`, not to a comment.

# THE FLOOR CASTS A SHADOW AGAIN, AND THE PROOF IS A MATCHED PAIR (build 164)

A room with no shadow under its units is a set of boxes floating on a flat plane, and that flatness is what he kept
calling grey. The floor had stopped receiving the key light's shadow on purpose: with it on, the live view on a phone
went near black, and the earlier fix was to switch the floor off. The real fault was the shadow camera, which was not
fitted to the room, so a 1024 map spread over the whole kitchen put the floor almost along the light and it shadowed
itself. With the camera fitted to the room and the normal bias raised, the floor holds the crease and the contact
shadow without acne. A frame is the only evidence that counts here, so the change is recorded as a pair: the deployed
1.0.452 against this build, same project, same recorded camera, same phone frame, both from the live WebGL path.

**Two lessons, both paid for.** The first close-up of a drawer was shot with the camera inside a carcass and came back
as a brown door; it was handed over as proof and it proved nothing. A camera is an instrument: if the frame does not
read the thing it is named after, the reading is "the camera is wrong", not "it works". `__three.focus(name, radius,
theta, phi)` now exists so a named mesh can be framed deliberately instead of by trial. The second: a shared grey
material must never be written to, and a display mode that changes a surface's material must never be mistaken for a
change in the model — the coloured view and the technical view are the same geometry with different surface
treatment, and the materials belong to the coloured one.

# THE DOORS OPEN IN THE SAME SCENE, NOT IN A SECOND MODEL (build 162)

The fronts open, the drawers come out and the shelves behind them exist, and none of it is a second drawing of the
kitchen. The swing is resolved in `buildScene`, in the front's own plan points: a leaf's four corners are rotated
about the hinge edge by 75 degrees, a drawer front's are translated along the wall's normal, and the view draws the
result with the code it already had for a closed door — same material, same edges, same picking. The closed scene is
byte-identical to what it was, which is pinned by a test, because a display option that quietly changes the model is
how a drawing stops matching its own take-off.

Three states, because a workshop asks for a particular shape of the same kitchen: shut, all open, or the picked unit
alone. The shelves only exist when the view can show them (`internals`), so a phone drawing a closed kitchen pays
nothing for a feature it is not using.

**One shared material is a trap, and it caught us twice.** The technical view paints every surface with one grey
material — hundreds of identical materials would be hundreds of shader programs on his phone. Two places still wrote
a finish colour into whatever material a mesh happened to be carrying: the box update path, and the sink and LED
tints. The first rebuilt the shared grey into the wall's cream and the whole room came out beige; the second
multiplied it down to black. Both writes are now skipped in that view, and the shared material is never disposed with
a mesh that happens to use it. Any future shared material in this scene needs the same two guards.

# KITCHENDRAW IS THE STANDARD, AND IT IS OUR APP THAT HAS TO MEET IT (23 Dec 2026)

The owner settled the path the same night: it is our application, finished to KitchenDraw's standard, not a copy of
KitchenDraw installed instead of it. His words, relayed at 4:19am: «زبط الابليكشن بتاعنا زي kitchen draw بالظبط
فاهم». The desk has mapped KitchenDraw 6.00 — 11 menus, 229 commands, the document templates and the renderer's
specification — and the 62-item conformance table is the measure of "finished" from now on. The earlier reading of
the same evening (REQ-154: a copy, our own work stops) is superseded; the conformance list it produced is not.

Reported by the owner through the desk at 3:53am, message `chatevent-01MAG9MBMG0000000000000000`: he wants the
application to be a copy of KitchenDraw — his words, not a paraphrase — and he does not want a substitute of our own
making. The desk told him that means a new application from the beginning and asked him which version he means (he
named 12, then 13) and whether «رسام المطبخ» is to be closed. That answer has not arrived.

**What this changes here.** Nothing that already exists in KitchenDraw stops being useful, so the work that is in
flight continues: the technical view and its dimension chains are features of KitchenDraw itself. What stops is
anything new that is ours rather than its. When the answer comes, this section and `REQUIREMENTS_REGISTRY.md`
(REQ-154) are the conformance list the new path is measured against, so they have to stay honest about what is
built, what is approximated and what is missing.

# THE TECHNICAL VIEW IS A DISPLAY MODE, NOT A SECOND DRAWING (build 160)

«العرض الهندسي» is a switch on the 3D view. It does not build a second scene, a second camera or a second set of
geometry: the same room, the same camera, the same boxes. What changes is what a surface is made of. Every surface
loses its finish colour and becomes a flat light grey with its edges drawn; the ceiling is not drawn at all; an
appliance keeps its own face and a window keeps its glass. **The walls stay solid.** The first attempt made them
translucent, and a see-through wall shows its own back face through its front, so every wall read as two planes and
the whole frame looked unfinished rather than technical. His reference has solid grey walls: what lets you see
inside is the cutaway that already hides the near wall, which the app already had. **The ceiling is off, not
outlined.** Drawn as edges only it read as geometry that failed to load; the reference is open-topped. So the
technical mode is the view he already has, in grey, with edges, the same cutaway and no lid. The client's
reference is a grey drawing on white with a black hob, so grey is the target, not the blue-grey tint of the first
attempt.

`technicalSurface(kind, isAppliance)` in `src/ui/ThreeView.tsx` is the one place that decides this, and
`test/technical-view.test.ts` pins it for every surface kind. The pass itself runs at the end of the build effect
over `meshes.current`, which is every mesh the build made — boxes, extruded footprints, worktop slabs, the
splashback — so a new kind of surface cannot quietly stay in its finish colour. It is applied once per mesh: the
effect also re-runs for selection and presets, which must not stack a second set of outlines.

**A mode that changes materials has to rebuild the meshes.** The first attempt set the technical materials only in
the branch that creates a mesh, and by the time the switch was pressed every mesh already existed, so the update
path ran and left the old materials in place: the frame came out identical to the coloured view with the button lit.
The mode now clears `meshes.current` when it changes and the build recreates them. Any future display mode that
changes a material rather than a transform has the same problem.

**A detail is sized from the sheet's scale, and the cut list comes from the same function as the drawing (build 185).**
The profile section and the cut list are what a workshop works from: the elevation says how wide a leaf is, the
section says what it is made of, the cut list says how many bars to cut and how long. Both are printed on the
elevation page. The section is at 1:2 and that 1:2 is real: it is drawn at `scale / 2` sheet-millimetres per real
millimetre, and because adding the section can drop the sheet a scale step, the scale and the detail size are solved
together (three passes on the ladder) before anything is emitted. The cut list is `cutRows()`, built from the same
`leafSash()` the wall is drawn with, so the table cannot disagree with the drawing.
Two traps worth remembering: the elevation body is **mirrored** (along=0 is on his right as he stands in the room),
so anything without a side — a section, a table — has to be emitted outside the mirrored group, or the profile's face
lands on the wrong side with every dimension on it; and a width printed to a tenth of a millimetre has a tolerance in
**paper** units, `scale / 10` drawing units, not a fixed number that happens to work at one scale.

**A front is a sash, and the sheet has to state the section it was drawn with (build 184).** Every leaf used to be
drawn as one rectangle with a second rectangle inside it at a made-up 45 mm inset — a picture frame, identical whether
the front was aluminium, MDF or cardboard. It now comes from `leafSash()` (`src/core/aluminium.ts`): 50 mm bar, 45 mm
deep, 12 mm rebate, 1.4 mm wall, four separate bars with the pane behind them, and the grip — a 12 × 10 mm groove in
the top rail, because this kitchen has no handles and the edge is what you take hold of. A small front narrows its
bar: 50 mm bars on a 300 mm drawer front leave a 200 mm face and a mitre nobody can cut.
The lesson worth keeping: **a detail has to be sized from the sheet's own scale.** The profile section was written at
a fixed 20× multiplier and would have printed at 1:2.5 on a 1:50 sheet while claiming 1:2 — a printed scale that
lies is worse than no detail, so it was removed rather than shipped. The fix is a second pass: build the body, take
the scale `pickScale` chose, then size the detail from it.

**Where a measurement lives is a decision, not a rendering problem (build 183).** The 3D view carried dimension
chains for six builds, drawn from `elevationChain()` so the numbers could not disagree with the printed elevations.
They never read well, and three rounds went into the wrong fault: the chains were moved outside the room, then inside
on the wall's own face, then given constant-size figures and a de-collision pass. Each round fixed what it measured
and the page still had figures on top of each other, because a slanted view is the wrong place for a measurement: a
figure beside its piece on the page is not beside it on screen, and the projection changes with the camera.
His call ended it: **the sheet's measurements live on the flat pages — the plan and the elevations — and the 3D page
is the picture the client is shown.** The chain group, its per-wall culling and the de-collision pass are gone from
`ThreeView.tsx`, so the page and the interactive technical view are the same drawing.
`test/dimensions-live-in-flat-pages.test.ts` holds the line: every figure a wall's chain produces is printed on that
wall's elevation page, the plan prints every wall length, and the 3D view builds no chain at all. If a measurement
looks missing from the sheet, the answer is a flat page, never a number on the picture.

**A capture block is a write, and deleting around it deletes the write.** Removing the de-collision pass from the
sheet's capture also took the `rr.render()` and the `paperShot = …toDataURL()` lines between it and the restore
loop, because the block was deleted by its two ends. tsc was clean and the tests passed: the only symptom was the
sheet coming out with five pages instead of six, no 3D page at all. The artifact caught it, not the compiler.

# A LEAF THAT FILLS ITS OPENING IS NOT A BROKEN FRONT (build 156)

`frontsProblemData` adds one reveal at each edge when it checks a front against its unit. Applied to explicit leaf
widths, that counted the reveals twice: a leaf of 596 in an opening of 596 came out two millimetres short, and the
red problem badge fired on work that is fine. Explicit widths are now measured against the opening itself, with two
accepted layouts — leaves that fill it outright, and the sink layout with one reveal between them. Everything that
genuinely does not fit still fires: a leaf larger than its opening, a front that does not add up, a leaf count that
cannot be built. The test also walks every unit type the app can create and asserts each passes its own validator on
the defaults it ships with, so a new default that trips the validator fails the suite instead of his screen.

# A CUTAWAY TAKES THE UNITS WITH THE WALL, AND THE VIEW STOPS AT THE KITCHEN (build 155)

In «زاوية» a wall the camera stands behind is cut away. Until build 155 the cabinets standing on that wall stayed,
so from a near-parallel corner the room read as a closed box with the kitchen inside it. One test now decides for
walls and for everything standing on them (`makeCutaway` / `boxCull`), and the client's decision was explicit: the
units go with the wall. Showing the back of a carcase is worse than showing nothing.

That left two of eight orbit angles showing an empty room, so the corner camera is clamped: it may stand only in the
widest stretch of the plan that carries no unit, minus a 10 degree margin at each end. The limit comes from the
project's units, never from a fixed quadrant, and there is none when there are no units or when the units ring three
sides or more. The stop is hard. `azimuthArc()` in `src/ui/ThreeView.tsx` is the one place that decides it.

**An annotation never moves the drawing.** The unit number sat in the top corner of every unit and buried the hinge
mark of the leaf under it. The number moves: it picks a corner the fronts are not hinged on, drops to the bottom row
for a unit hinged on both sides, and drops below a flap's top-edge mark. The same check still needs doing on the
other markers (drawer lines, appliance swatches, sink and cooker positions).

# A PROBLEM BADGE THAT CRIES WOLF IS WORSE THAN NO BADGE (build 155, open)

The red front-problem badge is the app's most important signal. A false one teaches him to ignore the real one. The
sink-unit false positive the audit reported is **not yet fixed**: `frontsProblemData` checks leaves and leafWidths,
while a sink unit's front is built by `sinkFronts()` and does not read those fields at all — but a test
(`test/fronts.test.ts`, "validation reports a broken front instead of drawing it") asserts that an impossible set of
sink leaf widths IS reported, so the two rules have to be reconciled rather than one of them dropped. The only
problem the fixture kitchen raises today is a real one: `u_ue9aauka` stores three drawer heights for two drawers.

# A CONTROL THAT CANNOT APPLY MUST LOOK UNAVAILABLE (build 154)
# A CONTROL THAT CANNOT APPLY MUST LOOK UNAVAILABLE (build 154)

The 3D ceiling switch was forced off in «زاوية» and «من فوق», so in two of the three presets it did nothing. The rule
now, for the whole app: every control either does something in the state it is shown, or is visibly disabled with a
short reason. The ceiling draws in every preset where it can apply; «من فوق» is the one exclusion (that camera looks
straight down, so a ceiling covers the whole drawing) and its button is disabled with the reason under it. It starts
off in «زاوية» so the default frame stays exactly as he knows it: switching it on there is his choice, and the slab
it produces is why it was hidden before.

The corner cutaway (`makeCutaway`/`isNearWall`: the two walls nearest the camera are dropped, dollhouse-style) is
deliberate and **must not change** until he says whether «زاوية» should stay open or close with a cut line.

# THE LAUNCHER ICON IS FOUR FILES, NOT ONE (build 135)

A Capacitor Android project uses an **adaptive** launcher icon. Writing the picture into `mipmap-*dpi/ic_launcher.png`
alone leaves the launcher showing the template's artwork: on Android 8+ it reads
`mipmap-anydpi-v26/ic_launcher.xml`, which points at a background colour and a foreground drawable. The foreground is
a 108dp canvas where only the middle 66% is guaranteed visible, so a full-bleed picture is cropped. `scripts/android_icons.py`
writes the XMLs, the background colour, the safe-zone foreground and the legacy square and round icons; the workflow
calls it after `cap add android`. Verify an icon change by unzipping the APK, not by looking at the repo.

# LEVELS COLUMN: THE ROW'S NUMBER IS THE ONLY BARE NUMBER (build 134)

`elevationSvg.ts` groups the level names by the height each one belongs to (`byZ`), so a name always sits on its own
row. The failure the client saw was in the printing, not the binding: a name like «قمة عليوي 1500» on the +2300 row
put a second, different number on the line. Names now print their height in brackets - `قمة علوي (1500)` - and the
tests pin the exact 2300 and 2800 rows. Do not go back to bare numbers, and do not drop the numbers either: two
upper rows ending on the same level would then print one indistinguishable name.

The sheet's bottom margin under the take-off table is 520, not 135: at A3 the old margin let the last row be sliced
by the page edge. Any change to the table's row count or height has to be re-checked by rendering the sheet at its
printed size and looking at the bottom edge.

# A SHEET NAMES A WALL ONCE, AND THE NUMBER IS 0-BASED (build 152)

The elevation carries the wall number in three places: the facing line at the top, the title block's «الحيطة» row, and
the page count «لوحة: N من M». The facing line used to print `wall + 1` while the title block printed `wall`, so every
sheet named the same wall with two numbers. **The wall number is the 0-based index everywhere**, because that is how
he names walls (wall 0 is the window wall) and the app's own messages («الحيطة 0 مليانة») already printed it. The page
count stays 1-based: it counts pages, not walls. Any new place that names a wall follows the same rule.

# EVERY TONE ON THE DRAWING IS NAMED IN THE KEY (build 152)

The appliance tone had no swatch, so a colour on the sheet meant nothing to the workshop. The key now carries
«جهاز», and the swatch and the appliance are filled by the same `.app` class, so they cannot be two colours. Both
sides of that decision come from one predicate, `drawsAsAppliance(u)`: a unit is an appliance when `applianceKindOf`
names it, the name is not «حوض», and the unit carries no explicit fronts. Keying it on a wall that draws none is the
failure to avoid, so the key condition is the drawing condition, not a parallel copy of it.

# A DIMENSION PAIR ON AN ARABIC LINE NEEDS ITS OWN DIRECTION (build 152)

«مطبخ 4100×3600» printed «3600×4100» on walls 1 and 3 while printing correctly on 0 and 2. The text element runs
right to left, so the bidi algorithm treated the two numbers either side of × as a separate run and placed it by its
own rules. An LRM (U+200E) on each side of the × holds the pair in model order. What did not work: a U+2066 isolate
around the value, and `direction="ltr"` with `unicode-bidi="isolate"` on a `tspan`. **Verify a bidi fix on the
rendered sheet, never on the SVG source**: the source was already in model order, which is why three attempts looked
right in the file and wrong on the page.

# A NUMBER ON THE DRAWING, THE SAME NUMBER IN THE TABLE (build 153)

The take-off table was a list of names, so a row could not be found on the drawing. Every unit now carries a filled
tag with its number in its top corner and its row starts with «3)». The numbers run along the wall, base run first
then uppers, and skip the 20 mm separators. Two details are load-bearing: the table is **sorted by that number** and
**fills a column top to bottom before the next column**, because the table is read down the right column first —
numbering across the columns printed 1, 3, 6, 8 and then 2, 4, 5. The unit-number tag is the only text allowed on a
cabinet face, and the face test exempts it by `data-kind="unit-number"`: it is a reference mark, not a dimension.

# THE ROOM SIZE COMES FROM THE ROOM, NOT FROM THE NAME (build 153)

The title block printed the project name, and the room's two lengths only appeared when the name happened to contain
them (his project is called «Kitchen», so his sheets had no room size at all). A «الأوضة» row now takes the two
lengths from `wallFrames(p.room)`, so it survives any rename. A room that is not a rectangle keeps its size per wall.

# AN EMPTY FIELD PRINTS NOTHING (build 153)

The revision row filled a value nobody wrote with «أ», which printed as a bare bar after the colon on every sheet. No
revision means no row. Do not invent defaults for fields the user has not filled.

# GLASS IS NOT AN APPLIANCE (build 153)

Glass fronts (#CFE8F5 at 55% with a #1565C0 outline) sat too close to the appliance's steel (#DCE3E6). Each glass
panel now carries a diagonal glazing mark, the key carries a «زجاج» swatch with the same mark, and the key is keyed
only on walls that draw glass. The key row also tightens to 1250 spacing above four entries: the five-entry row on his
wall 3 stays inside the sheet.

# MASTER PROJECT MEMORY — رسام المطبخ (kitchen-cad)

Living record of this project. Every change updates this file and ships with it.
Last updated: 23 Dec 2026, 00:05 (Africa/Cairo). Build 154 makes the ceiling switch honest in every preset.

This file is one of four that ship together: `REQUIREMENTS_REGISTRY.md` (every requirement, its id, its status
and its proof), `CHANGELOG.md` (one entry per build), `PENDING_TASKS.md` (what is not built and what blocks it).

## THE ICON IS CODE (build 133)

`scripts/icon.py` draws the launcher icon with Pillow: the dark shell, the off-white drawing sheet, the L-shaped run
in the base colour, and a dimension line with two arrowheads and a tick at each end. The workflow runs it before the
web build in both jobs, so `public/icon-512.png` - which the APK step copies in and resizes to every mipmap - and the
site's icon both come from that one script. Never check in an icon nobody can edit.

Judged at 48 px first, not at 512: three proposals were rendered at 48/72/96/192 and the sheet-and-L won because the
sheet still reads as «رسم مطبخ» when it is tiny. A dimension arrow alone lost its edge, and a 3D block read as a
cupboard.

## THE WORK LIVES ON THE PHONE, SO THE PHONE CAN LOSE IT (build 132)

Three things, all of them about the fact that the document lives in IndexedDB on the handset:

- **A first-run card** (localStorage flag `kcad-notice-1`) says the work is saved on the device by itself and that
  clearing the app data or uninstalling takes it with them. Dismissed once, never again.
- **«نسخة احتياطية»** in the export tab writes the .kcad with `YYYY-MM-DD-HHMM` (local clock) in the name. In the
  Android app it uses the same Filesystem + Share path as every other export, so it has the same open question on
  a real handset.
- **A version ring.** `src/ui/store.ts` writes a version on every save that changed the document, keeps the newest
  five per project in the `versions` store (db `kcad` v2), and deletes the rest. The pure part - which rows are too
  old - lives in `src/ui/store.ts` so it can be tested without a browser. The export tab lists them with «رجوع».
  Measured on his project: five versions add 39 KB to a 1.18 MB store.

## A LEVEL IS READ OFF A DATUM, NOT ADDED UP (build 131)

The sheet now carries a levels column: a datum line from floor to ceiling with a filled triangle at each level, the
value in monospace and its name beside it. It carries الأرضية (0), البليتة, قاع سطح العمل and سطح العمل (the slab's
underside and its top - a slab has two faces and one number is half a number), قاع العلوي and قمة العلوي for each
upper row, قاع الشباك and عتب الشباك, the corner void, and السقف.

Every value is computed from the model: `worktopOf(p).thickness` for the slab, `plinthHeight(u)` (or the lowest base
unit's elevation when no unit carries a plinth) for the kick space, `u.elevation` and `u.elevation + u.height` for the
upper rows, `o.sill` and `o.head` for openings. Never a typed number.

**Every row is named by its own elevation.** «قمة العلوي» at both +2300 and +2800 read as a contradiction to a
fitter, though both were true: there are two upper rows. Rows carry `قاع علوي <elevation>` and `قمة علوي <elevation>`,
the same names the dimension chain uses. **One row per number:** two things standing on the same level share that
level's row (+2300 = «قمة علوي 1500 · قمة علوي 1850 · قاع علوي 2300 · فراغ 500×500»), because the column is read
top to bottom without stopping. That is a test, not a convention.

Two layout rules, both learned the hard way on paper:
- **One printed line per level.** Nine levels in 2800 mm at print size do not fit with the value and its name on
  separate lines: they overprint. Value and name share a row, rows sit on a fixed pitch of `175 * fontScale`, and a
  level whose true height is closer than the pitch gets its own row with a leader back to its triangle.
- **The sheet grows so nothing is cut.** The viewBox's left edge is widened to fit the longest caption
  (`extraLeft`). A caption cut at the sheet edge is a level that does not exist on the printed page. Verified by
  measuring every text and line box against the viewBox on all four walls (`tools/e2e` dev29 style check).

The column stands at `L + 1250`, in the pad on the sheet's left (x > L is the left side; the drawing is mirrored).
The wall-height dimension sits at `L + 1040`, between the wall and the column: at its old place it printed through
the captions.

## THE 3D VIEW READS THE MODEL, NOT A BOX ROUND IT (build 111)

Three defects tonight had one cause: a box standing in for a shape the model already knows.
- The floor is the room polygon (`p.room`), never its bounding rectangle. A box over the bounds runs out past the
  wall wherever the room is not a rectangle.
- The corner preset cuts away the walls the camera is behind (`isNearWall` / `makeCutaway` in `ThreeView.tsx`).
  A near wall at full height fills the bottom of the frame and reads as a slab lying outside the building.
- A window pane sits in the middle of the wall's thickness. At 450 mm outside the wall it floated in front of the
  room; the frame bars are flush (`proud = 0`).
- A floor polygon is not a cabinet: it takes `COLOURS.floor`, not the base run's finish.

## A CHAIN WITH NO SUM IS NOT A CHAIN (build 129)

The wall layer stood in two tiers over the same stretch and both were printed in one row, so every span appeared
twice and the chain had no sum: six readers added the same drawing to 3640, 3620 and 3700. The numbers were right;
the row was not a chain. One row per tier, each row tiling the wall to both ends, fillers under 150 mm on their own
row in a smaller face, 120 mm of clear space between numbers, and the length printed as a total that says so.

## GLASS IS IN THE DOOR (build 128)

A glazed bay drew its two ends in the glass colour. At the finish of a run beside a window that read as a pane
floating off the wall, and the 3D is what a workshop looks at: a glass end that will never be built. Aluminium
kitchens put glass in the door to see what is inside; the ends are the same board as the back. `bay-side`, not
`bay-glass`, and the export agrees.

## A SHEET WITHOUT A SCALE IS A PICTURE (build 127)

The sheet declared its width in CSS pixels, which is a number with no meaning on paper: printed at 100% it came out
near 1:15 and nothing on the page said so. A workshop measures from the sheet, so the scale has to be stated and
true: pick the largest standard scale that fits A3, print it in the title block, declare the width in millimetres at
that scale, and size the PDF page the same way. A scale that is only written and not obeyed is worse than none.

## THE BOX WAS NOT THE UNIT (build 127)

The selection outline was the union of every mesh carrying the unit's id, worktop and plinth included: a 900x600x850
cooker measured 620x900x946. Sizes on the picture come from the model - `unitSizeMm` and `unitFootprint` - never from
what happens to be drawn for it.

## A PICTURE IS NOT THE SCREEN (build 126)

Four faults in the still button, all from treating the picture as the live view with a bigger number.
- **The encode is the freeze.** `toDataURL` is synchronous: 447 ms of a blocked page at 2000 px, which reads as a
  broken app in his hand. `toBlob` hands the same pixels over in 164 ms without blocking.
- **A string is not a file.** Capacitor `Filesystem.writeFile` given a base64 string writes it as UTF-8 text: a
  .png that is really base64 and will not open. Give it the blob. This path had never run on a device.
- **The fit belongs to the frame you are making, not the one you are looking at.** The dollhouse presets are fitted
  to the phone's tall frame, so the same camera distance at 4:3 cut the floor off; `fill` reads the lens actually in
  use, so the still sets its own lens first, re-fits, and puts the camera back. For a standing view the rule is the
  opposite one: the vertical field is what he already approved, so the still keeps it and takes the extra as width.
  Fitting the height by maths instead (2.6 degrees wider) changed nothing, and stepping the camera back to fit it
  put the camera behind a tall unit - the frame was a cabinet side.
- **The button must not choose the angle.** Forcing «مستوى العين» threw away the camera he had walked to. One
  press, one picture, the angle on screen.

## A SHADING PASS YOU CANNOT SEE IN A FRAME IS NOT A FIX (build 124)

SSAOPass and GTAOPass both render a blank white canvas on the software GL this work is checked on, with no console
error, while RenderPass + OutputPass in the same composer renders the scene correctly. So the composer path is
sound and the AO passes are what produce nothing there. Rather than ship shading that no frame can show, contact
darkening is baked into the geometry: a 90 mm floor band outside each base unit, black with an alpha ramp, one mesh,
depthWrite off. It costs 2 draw calls and 240 triangles, and the frame time difference is inside the noise.

Rule: shading has to show in a frame at phone size, and a pass that needs a renderer feature the checking
instrument lacks cannot be verified from here at all.

Build 124 finished the job: the floor band plus a 90 mm band on the wall at the sides and above every unit that
stands against a wall, on by default, `?ao=0` for the frame as it was. A flat band invites one failure - a
separated grey line in the steep views - so it is checked in all six cameras, not one.

## A BRIGHT BAND IS A SURFACE, NOT ALWAYS A HOLE (build 123)

The white band above the uppers was a hole; the two white stripes beside the window were the opposite. A ray through
the pixel named the object: the end panel of the wall-unit run that flanks the window, blasted by the RectAreaLight
that stands for the window because that light sat in the opening itself, a few centimetres from the panel's face.
The light now stands 350 mm inside the room.

Rule: before touching geometry, name the object under the pixel. `__cam` + a Raycaster in the dev build answers it in
one call, and `mesh.name = id` makes the answer readable.

## AN OPENING IS A HOLE WITH DEPTH (build 122)

An opening in a wall is a volume as thick as the wall, not a line. `buildScene` built the opening box from the
opening's two ends, so it had zero depth through the wall: the frame bars round it came out zero-thick, the glass
was the only thing with a thickness, and the glass covered the bars. The window read as a bare pale sheet.
An opening now spans the wall's thickness and the bars stand 10 mm proud of each face.

A doorway is not a window. Every opening used to get glass, a dark frame, a sill and a sky card, so the door stood
in the room as a pale blue slab across the floor and, from outside, as a sheet of sky where the wall was cut away.
Rule: a doorway (sill 0, head 1900 or more) draws as a hole, and a sky card is only visible from inside its own
wall — hidden whenever the camera is on the outside.

## A PLAN COORDINATE IS METRES ONCE (build 121)

`unitBoxMetres` returns metres; `planZ()` is the mm->m conversion. Passing a value through both divides it by 1000
twice. The wall and ceiling boxes in `ThreeView.tsx` did exactly that, so every wall box and the ceiling sat at
z ~ 0 instead of its place on the plan: the room kept the one wall behind the camera and lost the faces the camera
looked at. The visible result was a pure-white band above the wall units and a white strip beside the cooker, and
it read as a lighting or finish fault for three builds. It was missing geometry. The clear colour is (255,255,255)
and the plaster finish is (255,253,248); that 2-level difference is how to tell the two apart in a frame.
Rule: convert once, where the data enters the renderer, and never hand a metre value to `mm()`, `planZ()` or any
other mm->m helper.

## THE 3D VIEW'S COST (build 112)

The view rendered twice per update, kept a 2048 shadow map re-rendered every frame, ran an SSAO pass that never
showed, and ran at DPR 2. All four are fixed and measured (see CHANGELOG build 112). Anything added to the 3D view
from here is measured with `/downloads/e2e/perf.mjs` before and after, on his own file, at 390x844.

Landscape is part of the shell now (`@media (orientation: landscape) and (max-height: 560px)`), not a per-screen
afterthought.

## PROJECT OVERVIEW

A mobile kitchen CAD app for Abdelrahman, who designs aluminium kitchens and sells the design.
He draws the kitchen himself on his phone, exports it, and the render is produced from that export.

- App name in the UI: «رسام المطبخ».
- Repository: github.com/lehstudio663/kitchen-studio (public).
- PWA: https://lehstudio663.github.io/kitchen-studio/
- APK: https://github.com/lehstudio663/kitchen-studio/releases/download/latest/kitchen-studio.apk
  (installs over the previous build; same signing key; versionName `1.0.<run number>`, versionCode = run number).
- Stack: TypeScript, Vite + React, three.js (GLB), idb (IndexedDB autosave), `node:test` through `tsx`.
- Units are millimetres everywhere. `Project` is the single source of truth; every edit is a pure command
  `(project) => project` applied through a history stack (undo/redo).
- Tabs: room, units, elevations, materials, 3D, export. Materials is a placeholder, not a fake feature.
- Exports: `.kcad.json` (project), plan SVG, plan PNG, PDF sheet (plan + one page per wall), `scene.json`
  (the whole kitchen for an offline renderer), `scene.glb`.
- Deployment: the repo root takes a `kitchen-cad.zip`; the `import` workflow unpacks it and commits;
  the `build` workflow builds Pages and the APK. A push made by the import workflow does NOT trigger the
  build, so the build is dispatched from the Actions page after every import.

## USER REQUIREMENTS

Each entry stays open until a test proves it works, not until it is coded.

| # | He asked for | State | Proof |
|---|---|---|---|
| R1 | An installable Android app, not a web mockup | done | APK release asset rebuilt on every build, installs over the previous version |
| R2 | Arabic RTL interface in Egyptian Arabic | done | `src/ui/strings.ts`, `dir="rtl"`, numerals handled by `bidi.tsx` |
| R3 | Draw walls, place units, enter each unit's size and protrusion | done | room tab, unit editor, drag with snapping; `test/logic.test.ts` |
| R4 | Base 90 cm incl. 8 cm plinth, uppers 70/80 cm with flat bottoms, ~50 cm gap, 3 cm marble for now | done | `src/ui/logic.ts` `STD`, worktop default 30 mm |
| R5 | Windows typed as sill height + window height (not top height) | done | `test/openings-size.test.ts` |
| R6 | Door/window/point position readable from BOTH ends of the wall, one number editable | done | `test/openings-ends.test.ts`, `test/points.test.ts` |
| R7 | A tape measure (متر) between any two points, essential to him | done | plan tape + the same reading in the 3D tab; `test/measure.test.ts` |
| R8 | Complete export for an offline render: room, walls, openings, every unit with position/size/rotation, doors and drawers | done | `test/scene-export.test.ts`, `test/scene3d.test.ts` |
| R9 | The marble (worktop) is part of the design, read from the model by plan, elevations and exports | done | `test/worktop.test.ts` |
| R10 | Water, gas and electric points placed on a wall with offset and height (his site measurement) | done | `test/points.test.ts` |
| R11 | The per-wall drawing shows each unit's doors and drawers as set on that unit, because the fitter builds from it | done | `test/elevation.test.ts` (drawing and export read the same front list) |
| R12 | Aluminium cutting list (قايمة التقطيع) | OPEN — waiting for his own prompt | not built |
| R13 | DXF export | OPEN | not built |
| R14 | Materials tab (colours/finishes) | OPEN | placeholder only |

## WALL COORDINATES (the convention, stated once, 20 Dec)

- A wall is the polygon edge from vertex i to vertex i+1, and `along` is measured from that start vertex along the
  edge. `wallFrames` in `src/core/room.ts` is the only definition: `{index, a, b, length, u: unit(b-a), n}`.
- For his room, polygon (0,0) (2400,0) (2400,2100) (0,2100):
  wall 0 (0,0)->(2400,0) along-0 = x 0, increasing east; wall 1 (2400,0)->(2400,2100) along-0 = y 0, increasing
  south; wall 2 (2400,2100)->(0,2100) along-0 = x 2400, increasing WEST; wall 3 (0,2100)->(0,0) along-0 = y 2100,
  increasing SOUTH.
- So a wall's along-0 is not always its left-hand corner on the plan. Handing anyone wall numbers without
  coordinates is what made a design desk lay the north run from x=0 and put cabinets across his door (20 Dec).
  Always give absolute coordinates, or `sceneExport`'s `walls[]` with `a`, `u` and `n`.
- Elevations are mirrored (build 67) so along-0 is on his right when he stands in the room.
- Wall numbers on every sheet are the file's own, 0 to 3 (build 82). The plan also marks each wall's start
  corner, so a printed sheet cannot be read from the wrong end.

## STRICT RULES

1. Real working features only. No mockups, no demo data, no dead buttons.
2. Test a build several times before sending it to him.
3. Free and open source only. Nothing that costs money, no subscriptions.
4. Arabic RTL in Egyptian Arabic for everything he reads.
5. His own kitchen file (`test/fixtures/user-kitchen-3000x2400.kcad.json`) is a regression fixture: never
   edit it to make a test pass, and never change his units to fix a warning.
6. Every claim of "works" is backed by a test or by a run of the app; a gap is reported, not guessed.
7. Nothing already approved is deleted or replaced without asking first.

## APPROVED DECISIONS

- The in-app 3D does not need to look good (his decision, 19 Dec 19:36). The export is the product; the
  photoreal render is produced outside the app from `scene.json` / the GLB.
- Worktop: `Project.worktop = { thickness, frontOverhang: 20, sideOverhang: 0 }`, default 30 mm; absent in
  older files means the default. Slabs sit on base units only, never wall, tall or separator units.
- Handles: derived from each front's hinge side and width, drawn in the GLB; not model fields of their own.
- Openings: one editable number (`along`), the other derived (`wall length − along − width`); two dimension
  lines in the plan, one band per opening on a wall, and the same two numbers above the ceiling in the
  elevation of that wall.
- Points: shown as coloured markers (م / غ / ك) with both distances as a tag next to the marker, not as
  dimension lines, so a sheet with many points stays readable (confirmed by main, 19 Dec 20:20).
- Fronts are one list per unit (`frontsOf`): the elevation, `scene.json` and the GLB all read it, so the
  drawing the fitter uses and the render cannot disagree. Units without an explicit list get the default
  layout, which reproduces the real kitchen: a drawer band (top, or bottom where `drawerAt` says) with the
  doors above or below it.
- Fill rules: `minUnitWidth` 200 mm, a leftover narrower than that is a filler with its own width; a front
  wider than 450 mm is never one leaf; a doorway's 400 mm zone is blocked on the neighbouring wall too.
- Corner unit geometry: pentagon `(0,0) (legA,0) (legA,depthA) (depthB,legB) (0,legB)`; the 135° corner is
  the 900×900 unit with a 45° chamfer against 600 deep neighbours.

## REJECTED IDEAS

- Making the in-app 3D photoreal (materials, lighting, LED): he said it does not matter; effort moved to
  the export instead.
- Paid APIs, paid assets, subscriptions: he has no budget for them (standing rule).
- Two separate front layouts (one computed for the drawing, one for the export): they drifted apart; now one
  list is read by every view.
- Dimension lines for water/gas/electric points: rejected in favour of marker tags with both numbers.

## COMPLETED TASKS

- Phase 1 core: geometry, room, unit footprints, openings, checks, project model, undo/redo, commands.
- Phase 2 UI: six tabs, IndexedDB autosave and several projects, issue list, plan interaction (pinch, pan,
  drag with snapping), plan SVG/PNG, PDF sheet, elevations per wall.
- His fix list (19 Dec afternoon): fill rules, dimension-label collision fixes, Arabic numerals in names,
  build stamp with a hash of `src/`, two-tap delete, separator panels, `wallLeftover`.
- Worktop as a model field, in plan, elevations, 3D and both exports (build 58).
- Both-end distances for openings: form, plan, elevation (build 59).
- Water, gas and electric points: model, commands, room tab, plan, elevation, `scene.json`, GLB (build 60).
- Per-wall drawing reads each unit's own fronts; default layout reproduces doors above a drawer band.
- Spacer «فاصل» as a palette unit (20 mm default, own height and depth, no fronts, no worktop).
- Point numbers no longer collide with each other or with an opening's size.
- `MASTER_PROJECT_MEMORY.md` created and maintained from now on.
- Plan labels placed against every box already taken, at inner corners too; `overhangsOutside` winding
  normalised and no vertex dropped (build 62/63).
- A full wall refuses a new unit instead of placing it past the wall's end, with an Arabic message naming the
  wall and the width (build 64, REQ-047).
- One occupancy rule for the fill and for placement, measured on unit footprints inside the wall's strip: filling
  every wall of a rect, L or U room leaves no overlap and no overrun (build 65, REQ-048). Corner units count on
  both walls, and a fill stops short of a corner unit already there.
- A tall unit needs both layers clear (REQ-049); an island or bar goes to the nearest clear spot or is refused
  (REQ-050).
- The appliances he named, one at a time with real sizes and their own plan symbols (REQ-051); a 3D that frames
  the room instead of hemming him in (REQ-052); refusals that name the obstruction and offer «هاتني عليها»
  (REQ-053).

## PENDING TASKS

- Aluminium cutting list: blocked on his own prompt, which he said he will send.
- DXF export.
- Materials tab (colours and finishes) — he deprioritised it, but it is still on his list.
- Bathroom catalogue and room kinds, half-height partition, hanging units (his Part B schema v2 items not
  yet done).
- Personal unit library.
- Columns and other fixed points beyond water/gas/electric.

## CURRENT PROJECT STATE

- 234 tests pass; `tsc --noEmit` clean.
- Live: build 81 — two-tone cabinetry (build 80) and runs that end in a curve, on top of build 68 (corner
  ghosts, refusal naming the corner taker). The square case is pinned by `test/square-pin.test.ts` against
  `test/fixtures/square-baseline.json`, recorded before the curve work: his own file has not moved by a
  millimetre.
- His own kitchen file opens, draws, exports and raises only the issues that are his design, not the app's.
- The whole path is exercised end to end in a phone-sized Chrome against the live site: new project, room,
  openings, points, units, fill, tape, 3D, elevations, six exports, then his own file imported and exported.

## DRAWING RULES (stated once, 21 Dec)

- A cabinet face carries geometry only. Names, sizes, types and codes go outside the face or into the schedule
  under the drawing. `test/elevation-drawing.test.ts` measures this in drawing units for every wall.
- The chain under an elevation must add up to the wall length printed under it. Corner legs are part of the
  chain; bare runs are dashed gap segments. A layer that stands in two tiers is not one chain and is read per
  unit (see PENDING_TASKS).
- A void the drawing cannot fill (a corner upper that stops below the second tier) is hatched and named, never
  left as bare wall, and never fixed by inventing a unit.
- The finish name decides the colour for the palette names; a hand-picked colour under a palette name becomes
  «لون مخصص». A drawing can never show «بنّي» in grey again.

## KNOWN ISSUES

- Corner units work only in 90° corners; anything else is reported as `BAD_CORNER_UNIT`.
- `setWallLength` works on rectilinear rooms only and throws rather than corrupting the plan.
- Collision uses convex polygons; a concave custom unit must be split into convex parts.
- The plan grows a dimension band per opening per wall; a wall with many openings pushes the drawing out.
- The plan's opening bands are drawn outside the wall; on a very small room they compete for space.
- In his own kitchen file: wall 1 uppers 3100 mm in 3000 mm, ترولي overlapping the 135 corner by 200 mm,
  two upper overlaps (380 and 100), three wall units covering the window. These are his design, not bugs, and
  they are the only issues the file raises.
- `scene.json` is `formatVersion: 1`; any future shape change needs a version bump and a note here.

## CHANGELOG

- 19 Dec, build 57 (vc57): four fixes + five housekeeping items, his own `.kcad.json` as the fixture (123 tests).
- 19 Dec, build 58 (vc58): worktop slab as a model field; slabs in plan, elevation, 3D, `scene.json`, GLB;
  bar handles derived per front (151 tests).
- 19 Dec, build 59 (vc59): openings show their distance from both ends of the wall in the form, the plan and
  the elevation of that wall (156 tests).
- 19 Dec, build 60 (vc60): water, gas and electric points — model, commands, room tab, plan, elevation,
  `scene.json`, GLB (164 tests).
- 19 Dec, build 61 (vc61): per-wall drawing reads each unit's own fronts; default layout carries the door +
  drawer band mix; spacer «فاصل» unit added; point labels no longer collide; the four tracking documents added
  (176 tests).
- 19 Dec, build 62 (vc62): every plan label placed against the boxes already taken, so the L room's «1200» and
  «1000» no longer print over each other; `overhangsOutside` normalises winding and drops no vertex (185 tests).
- 19 Dec, build 63 (vc63): same code as 62, rebuilt after the 62 apk job failed on a Maven Central download.
- 19 Dec, build 64 (vc64): a full wall refuses a new unit instead of placing it past the end, with an Arabic
  message naming the wall and the width; corners whose legs do not fit are refused too (189 tests).
- 20 Dec, build 65 (vc65): the fill and placement share one occupancy rule measured on footprints, so every wall
  of a room can be filled with no overlap and no overrun; a taken corner is refused; a tall unit needs both
  layers; an island goes to the nearest clear spot (196 tests).
- 20 Dec, build 66 (vc66): شفاط، حوض، تلاجة، غسالة، بوتاجاز with real sizes and plan symbols; 3D horizontal field
  of view and wall culling; refusals that name the unit in the way and offer «هاتني عليها» (201 tests).
- 20 Dec, build 67 (vc67): elevations mirrored to read as seen from inside the room, so the door is in the same
  place in the plan, the elevation and the 3D; the point marks are small dots (201 tests).
- 20 Dec, build 68 (vc68): the corner a neighbouring unit holds is drawn as a hatched ghost on this wall, and the
  wall-full message names the corner taker and the largest free gap (203 tests).
- 20 Dec, build 80 (vc69): appliances are placed against their own heights so a hood and its duct stack, and the
  palette carries a drawing of each appliance (225 tests).
- 20 Dec, build 81 (vc70): two-tone cabinetry and curved run ends — a radius on either end of a straight unit,
  the worktop following it, the fronts stopping at the tangent, the plan, elevation, 3D and GLB all reading the
  same outline (233 tests, the square case pinned byte-identical).

- 20 Dec, render pipeline: the addon lands in the repo (render/, scenes/, assets/) and runs in Actions; the
  camera is a measured hero view (700 mm is the farthest anything can stand from a cabinet in a 2400x2100
  galley, so the panorama is the hero and the perspective supports it); the worktop is satin; fronts were being
  built inside the carcass and now sit proud (REQ-070).

- 20 Dec, app build 83: working materials tab for the existing base/upper colours and a design-only front/separator takeoff in Export, with CSV (REQ-071/072). No profile or fabrication rules guessed. 242 tests pass on the app source.

- 20 Dec, app build 84: materials custom picker and name field have visible labels, with separate headings and cards per run. Checked at 390 px (REQ-072).

- 20 Dec, app build 85: plan marks appliances, including legacy names, and shows separate cabinet leaves (REQ-073). Geometry and dimensions are unchanged; symbols are schematic.

- 20 Dec, app build 86: dedicated sink base and colourable plinth at the owner's 80 mm standard, with 200 mm editable fixed panel and two leaves. Elevation faces carry no cabinet annotations; use the separate schedule. REQ-074 to REQ-076.

- 21 Dec, app build 87: the elevation dimension chain closes on the wall length (corner legs and bare runs are
  in it), a corner upper that stops below the second tier is hatched and named «فراغ», the window reveal is
  drawn as clearance and named, a file the editor wrote always reopens (stale drawer/leaf lists are dropped),
  and a finish named after a palette colour wears that colour. REQ-077 to REQ-081.

- 21 Dec, app build 88: the older «حوض» gets the bowl, the tap and a real opening in the counter (REQ-082), and
  every appliance carries a body derived from its own dimensions (REQ-083).

- 21 Dec, app build 89: the cooker face carries an oven door and a window band on the face (REQ-084), and the
  false «fronts do not fit» warning on every drawer-under-doors unit is gone (REQ-085).

- 21 Dec, app build 90: «من فوق» is a dollhouse view so the top view carries the finishes and the fronts (REQ-086).

- 21 Dec, app build 91: the views agree on direction (REQ-087) — «من فوق» is shot from the wall-2 side so wall
  0 is at the top like the plan, every elevation sheet carries a two-line direction note, and the 3D carries the
  plan's four wall numbers. No handle geometry is emitted anywhere (REQ-088).

- 21 Dec, app build 92: the 3D was the plan's mirror image and is now the plan itself (REQ-089) — plan y is no
  longer negated, so the cooker sits on wall 3 and the tall run on wall 1 as the sheet draws them.

- 21 Dec, app build 93: the direction note sits at the top of every elevation sheet (REQ-087), where a phone
  shows it without scrolling.

- 21 Dec, build 94: `npm run build` refuses to build a checkout that still holds the import zip, and prints the
  bundle name it produced (REQ-090). This is the guard against shipping the previous commit's code.

- 21 Dec, app build 95: one standard sink — a fixed 520 x 400 bowl, centred, tap behind it (REQ-091) — and glazed
  uppers with a dark frame, glass and a light inside the bay (REQ-092, built and tested, not yet seen rendered).

- 21 Dec, app build 96: glazed fronts verified with a dark frame, glass and light inside the bay (REQ-092), shelves
  and an under-unit light (REQ-093), and the glazed display tower as a placeable unit (REQ-094).

- 21 Dec, app build 97: a glazed unit is an open, lit bay rather than a solid box behind glass (REQ-095).

- 21 Dec, app build 98: selection is an outline, not a repaint (REQ-096), and a glazed unit is glazed on its side
  too (REQ-097).

- 21 Dec, app build 99: a glazed unit exports as glass with its LED lit (REQ-098), and the GLB read-back is a
  permanent test.

- 21 Dec, app build 100: a unit marked glass draws glass, and the door-type control sets the leaf (REQ-099). His
  own file went from 0 to 15 glazed uppers.

- 21 Dec, app build 101: the 3D view has tone mapping, an environment, shadows, a window area light, per-finish
  materials, a bevel and SSAO (REQ-100).

- 21 Dec, app build 102: the 3D opens at eye height with the ceiling on, sky behind every window, a fixed
  background and a first material pass (REQ-101).

- 21 Dec, app build 103: finishes reconcile to the name he chose (REQ-102), the splashback exists (REQ-103), and
  the default 3D view frames the run.

- 21 Dec, app build 104: a sink unit records its fixed top strip and one function builds strip + doors for every
  output (REQ-104); the 3D draws fronts at all (REQ-105); a panel is lacquer, not brushed metal (REQ-106).

- 21 Dec, app build 105: the L corner draws its two leaves in the 3D (REQ-107); the worktop was re-checked and is
  clean, the earlier 25-corner number withdrawn (REQ-108). Next: the elevation to workshop standard, then textures.

- 21 Dec, app build 106: the top preset drops the ceiling (REQ-109); every elevation carries a title block with
  the project, revision, worktop and finish codes (REQ-110). Elevation to workshop standard still in progress.

- 21 Dec, app build 107: the from-above camera steepened so every counter reads (REQ-113); the worktop was never
  missing — nine slabs, all runs. The floor "seam" is the key light's shadow edge, not geometry.

- 21 Dec, app build 108: softened key with a stronger sky fill (REQ-114), window frames and sills (REQ-115), and
  SSAO checked in the deployed build — it runs but does not read (REQ-116).

- 21 Dec, app build 109: the set-out band is on the elevation — sink at 2050 on wall 0, cooker at 2130 on wall 3,
  from the left end of the wall, with the legend and schedule shifted to make room (REQ-112 closed).

## NEXT ACTIONS

1. Panel round 3: the curve claims proved against the code, and the Claude retry owed after its reset.
2. Then, in this order when he asks: the aluminium cutting list (his prompt), the room shell (REQ-045), the
   materials tab, the remaining Part B items.
3. Keep the four documents updated in the same commit as every change.

## Build 118 (22 Dec 2026)
- The front-N wall preset now centres on `ceilingHeight / 2` instead of counter height. A portrait phone frame
  cannot fill both dimensions of a 3600 mm wall: the wall fills the width, and the vertical margin is the wall itself.
- Do not read a wall frame as "the wall is missing" — check whether the pale region is the wall face clipping to
  white (finish «أوف وايت» at full key light) before touching geometry.

## Build 119 (22 Dec 2026)
- 3D framing must be derived from the room's size and the live lens, never from fixed metres: a fixed distance framed
  the room on 390x844 and lost it in white space at 360x800, which is his phone.
- Interior presets (eye) stand inside the room; pushing their distance back puts the camera through a wall. Only
  views from outside the room (top, corner) may be re-framed by distance.
- The wall presets must stay inside the room: past 90% of the room depth the near wall is culled and the frame fills
  with the back of a wall.
- His device is a Realme C65: CSS 360x800, DPR 2, buffer 720x1600. Every visual check runs at that size.

## Build 120 (22 Dec 2026)
- The 3D canvas takes the whole screen except the controls, and the controls fold away with `panel-toggle`. Pixel
  ratio cap is 2. Measured at 360x800 DPR2: 360x473 open, 360x697 folded, buffer 720x946 / 720x1394.
- The splashback band spans the full wall width by design; it is not limited to the base-unit run.

## Build 147 (22 Dec 2026)
- One number convention. The Arabic UI writes numbers in Latin digits, like the millimetres and the tape already did:
  the 3D tab says «3D» (as its buttons always did), and «ضلع 1», «عمق 1», «20 سم», «ركنة 135 سفلي» are no longer
  Arabic-Indic. Keep it that way in new strings; a mixed screen was reported as a defect (D9).
- The numeric input is the exception and stays: `widgets.tsx` converts an Eastern-digit entry to a Latin one, because
  an Arabic keyboard types Eastern digits. Never remove that normaliser to make the display rule look consistent.
- A screenshot showing «٣د» on the tab came from 1.0.286; the tab string has read «3D» since the materials tab went
  in. Check the live string before treating a screenshot of an old build as a current defect.

## Build 148 (22 Dec 2026)
- The version ring is two mechanisms, not one. `src/ui/versions.ts` decides; `store.ts` only applies its plan.
  `prev` row = the project as it was before the current save, overwritten every save, never counted in the five and
  never dropped by `staleVersions`. `snap` rows = at least `SNAPSHOT_GAP_MS` (3 min) apart, measured against the
  newest snapshot, plus an immediate one when `bigChange` says so.
- `bigChange` uses thresholds on purpose: >=3 units difference, an opening count change, a wall length moving more
  than `BIG_ROOM_MM` (200), or the ceiling moving more than that. Without the thresholds, every ceiling nudge in a
  fine-tuning session became a snapshot and the ring filled anyway.
- Measured on the sample kitchen at 360x800 DPR 2: a version of a 12-unit project is 2361 bytes and holds 12 units.
  The «0 وحدة · 1 كيلوبايت» rows the client saw were the blank starter project, not a broken save. Do not tell a
  user the versions do not save the work without reading the row first.
- These rows are IndexedDB inside the app's own storage (`versions` store, key `<projectId>:<ts>`). Uninstalling or
  clearing app data deletes them: the ring is not a backup, and the UI now says so under the list.

## Build 149 (22 Dec 2026)
- Red is reserved for the window clearance on the elevation sheet. The uppers used to share that red outline, so the
  same colour meant two things and a wall with no window looked like it had reveals on it. Uppers: `fill:#EDE7DA`,
  `stroke:#1f2933`; clearance: `hatchClear` + `#B4552A`.
- The key row is built from what the wall actually draws (`keyItems`), not a fixed list: clearance only with a
  window on that wall, void only when a corner void exists. Items are laid out in a row so dropping one closes the
  gap.
- Legend geometry: swatch 220x180 at y -1120, label centred at x+700 at y -1025, pitch 1550. Anything moved here has
  to be re-rendered at print size and looked at: the previous fixed offsets put the labels through the set-out
  dimension and into the take-off table.

## Build 150 (22 Dec 2026)
- Key row geometry: `KEY_DROP = 300`. The swatch band is at mm `-1120 - setoutShift - KEY_DROP` and the take-off
  table's `start` moved by the same 300. Moving one without the other puts the key on the table. The labels are tall
  (font 56 at fontScale 2.2); a 145 mm gap to the set-out line still let the ascenders touch it, which is why the
  drop is 300 and the test asserts at least 250.
- The clearance strip is drawn for every reveal within `revealMax`, at the opening's own height. The old rule
  required the strip to reach the ceiling, which silently disabled the feature on any kitchen whose uppers stop
  below the ceiling.
- The key lists what the wall draws: clearance only when a `window-clearance` rect exists, void only when a
  `corner-void` rect exists. Never key a symbol the sheet does not carry.

## Build 151 (22 Dec 2026)
- `applianceKindOf` now matches a tall unit by name as well as an appliance-category unit: his own file has the
  fridge as `category: 'tall'`, `name: 'تلاجة'`, and the old rule returned null, so every drawing treated it as a
  cupboard. The same function feeds the plan symbol, the scene and the GLB, so the fridge is steel everywhere now.
- On the elevation an appliance draws as `.app` (steel `#DCE3E6`, stroke `#35444c`) with `appliance-split` and its
  name on the face, and no fronts. `!u.fronts` is the guard: a unit the user gave explicit fronts keeps them.
- Drawer fronts take `faceFill` (base colour, or `#EDE7DA` on a wall unit) instead of white. Corner legs get
  `corner-front` + `corner-split`; without them a corner read as a filled panel or a void.

## Build 180 (28 Dec 2026, 10:22)
- The elevation zoom level is measured from the wall's own rect (`[data-kind="wall"]`) against the panel, never from
  the sheet's declared width: the sheet carries a level column on one side and a schedule on the other, so the wall is
  a fraction of the page only the DOM knows. `fit` (the «ملء الحيطة» level) is the width fit; the opening zoom is
  `min(width fit, whole-sheet height fit)`, because a width fit on a phone cut the chain rows above the wall.
- The scroll position is the top of the drawing's ink above the wall over the wall's width, with the page blocks
  (`elevation-facing`, `title-block`, `legend`, `legend-glass`, `sheet-scale`, `elevation-unit-schedule`) excluded.
  The whole drawing sits inside one mirrored `<g>`, so a scan of the svg's direct children finds nothing; it must be
  `text,line` inside the sheet.
- `.app.elev-big` hides `.stage` and gives `.elev-scroll.tall` `calc(100dvh - 250px)`; `elev-big` lives in `App.tsx`
  and the button is `data-testid="elev-big"`. Zoom controls are `-out / -in / -fit / -reset / -level`.

## Build 181 (28 Dec 2026, 14:01)
- The engineering frame for the PDF is captured in the frame loop right after `r.render(s, c)`, never inside the
  scene-contents effect: that effect runs once, before the camera preset has placed the camera, and a capture there
  is a white page that never corrects itself. The drawing buffer is readable only in the same tick as the render.
- `paperFrameFor(p, render, stored)` (`src/export/paperFrame.ts`) is the only place that decides which frame the
  sheet gets: a freshly rendered one, the stored one, or none. `paperShotNow` in `App.tsx` switches to the 3D tab in
  technical mode for the capture and restores the tab afterwards; a detached mount of the same view renders white
  (the camera never lands on the room), which is why it is not used.
- Appliances: `scene.ts` draws no cabinet leaves on a bare appliance (`applianceKindOf` + `!u.fronts`), and
  `ThreeView` tests an appliance by kind OR name, so a «تلاجة» stored as a tall unit is steel. `washerKind` is a unit
  field: `front` (porthole) or `top` (lid + controls across the back), chosen in the units tab.

## Build 182 (30 Dec 2026, 07:20) — three lessons from one night of light and materials
- **A value written is not a value shown.** Eleven times in one night a number was set in the code and the screen
  never changed: the floor's gloss (its signature did not include it), the ceiling grid's intensity (clamped at a
  floor of 1.5 whatever the share said), the spot's intensity (overwritten by `spot.intensity = grid.intensity` in
  the layout pass), the splashback's `envMapIntensity` (set inside the signature guard, so it reached the screen once
  and never again), the plinth's colour (written into the polygon in `scene.ts`, so the colour table never applied),
  the sky card's multiplier (a card that already exists keeps the material it was born with). The cure is
  `assertFinalState()`: read the finished state through `?mats=1` / `?skies=1` and the rendered pixel, never the
  source. A value that is written and not read back is not a fix.
- **Measure the place before measuring the effect.** Twenty AO strips were built, measured in a rectangle that turned
  out to be empty floor, read as "no effect", and reverted. The strips worked all along: on the junction itself the
  minimum went 53.8 -> 25.9. A measurement rectangle is an assumption; pick the mesh under it before quoting a
  number, or the number is about nothing.
- **A line a third of a pixel wide becomes a stripe.** The wood grain read as bamboo on the wall units and as wood on
  the base, from the same texture: at phone scale the strokes aliased. The same fault made a marble vein read as
  speckle on a 12 mm upstand, and a tile chamfer read as a chevron. Any generated texture must be measured in pixels
  on the final screen, never by its `repeat` ratio.

## Build 183 (31 Dec 2026, 02:50) — a test that proves the bug instead of preventing it
- **The culling test required a drop.** `test/browser/culling.mjs` ended with `if (sawHidden === 0) fail('nothing is
  ever culled')`: it was written to prove the culling *worked*, so a run where 21 of 48 units were missing passed and
  a run where all 48 were drawn failed. The bug lived under a green tick for weeks — «علب بتختفي وعلب بتظهر» was in
  the product the whole time. **A test must assert the behaviour the owner wants, not the mechanism the author built.**
  The same file now fails on a drop, in both views, and reads 48 of 48 at every angle of three full turns.
- **Four rules hid a unit, one at a time.** `boxCull` (a unit whose *centre* sat 150 mm outside a cut wall's plane),
  the wall-adjacent rule (every mesh within 750 mm of a cut wall, units included), the outward-facing rule (the far
  run when its plane faced away from the camera) and the ceiling rule (any mesh of kind `ceiling`, including a unit's
  own top). Each was reasonable alone; together they took half the kitchen off the screen. The owner's rule is now the
  only one: **nothing hides a unit, the wall hides what is behind it by itself.**
- **A centre is not a measure of a body.** Every one of those rules decided with the unit's centre, and a deep unit
  whose centre is inside still shows its body outside. The depth buffer already answers this correctly and for free.
- **The build was 21 s and every door toggle paid it.** `new THREE.EdgesGeometry(...)` for each of ~200 parts, on
  every scene rebuild, and a swing change rebuilt the scene: 21252 ms of blocked main thread. Cached against the part's
  name and its own bounding radius: 2682 ms. A phone that blocks for 21 s on a tap is an app that is «معلق».
- **WebGL draws a line one pixel wide.** Two line weights on the technical drawing are carried by value — black for
  the body and the walls, grey for what lives inside them — not by `linewidth`, which the driver ignores.

## Reference, 31 Dec 2026 — the aluminium study, and where his numbers live
- **`docs/aluminium-kitchens-reference.md` is the working reference: 25 sections, 85 rules.** It replaces the 22-section
  / 79-rule version. Section 24 is «أرقام عبده — قايمة القرارات»: twelve numbers, each with the date and his own
  words, because a number that is a decision is not a standard and must not drift. Section 25 is how the sheet checks
  every one of the 85.
- **`docs/user-numbers.md` is the one place those twelve numbers live** — soklo 80, body 820, base level 900, worktop
  30 above it (930 finished), the 600 gap including the worktop, 570 clear above it, upper 800 × 350 from 1500 to
  2300, base depth 600, kitchen 2300, fridge box 350–500 tall, and the 2 cm gap between an appliance and the unit
  beside it. Today they are scattered across `standards.ts`, `baseDetails.ts` and comments: a number changed in one
  place stays wrong in the other nine. Reading them from one file is a code change and belongs to whoever writes 009.
- **The soklo is 8 mm and that is against the published Egyptian trade figure of 10–15.** It is his decision, it is
  applied as written, and no number here was promoted to a general standard.
