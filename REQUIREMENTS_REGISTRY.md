**كل بند في السجل ده أصله من `docs/kitchendraw-reference.md`، وأي بند جديد لازم يتكتب جنبه رقمه في الدراسة.**

## REQ-184 — a project does not reproduce itself: the sheet's inputs are not in the file (owner's lab, 31 Dec 2026)

The workshop exported a real project (L 3500x2800, a 900x900 corner at vertex 0) and its `.kcad.json` carries only
`ceilingHeight, columns, id, name, openings, points, room, schemaVersion, settings, units, wallThickness, worktop`.
**Absent: the finishes (base #8C7A55, upper #FFFDF6), the skirting (80 mm), the marble edge (rounded), the door type
(panel), and any colour on any unit.**

`serializeProject` (`src/model/project.ts:128`) is `JSON.stringify(p)` and drops nothing, so a missing key means the
value was never on the Project: those settings live outside the model and are re-derived from defaults. **A project
that is saved and opened again is therefore not guaranteed to print the same sheet.** That is worse than any single
wrong dimension, and it ranks above the corner.

**Fixed here:** `test/fixtures/kitchen-fixture-L3500x2800.kcad.json` (the lab's file, as it came) and
`test/project-roundtrip.test.ts` (4 tests): open, save, open again is a fixed point; `corner0`'s own numbers; the
migration of a schemaVersion 1 file is a fixed point; and one test that **records the absence** of `finishes`,
`skirting`, `colour` and `doorType` so the gap cannot be forgotten - it fails on purpose the day the fields are added.

**Open, and next:** put those fields on the model and in the file, then assert in the same test that the sheet's
numbers are identical before and after a save and a reopen.

## REQ-185 — two gaps for the same thing, and one leaf of 418.264 (owner's lab, 31 Dec 2026)

`src/core/fronts.ts:24` has `FRONT_GAP = 3`; `src/core/fronts2.ts:5` has `FRONT_GAP = 2`. The same leaf therefore
measures 894 on one path and 896 on the other, which is the lab's question «ليه ٨٩٦ و٨٩٤». One constant, and the test
pins the number.

`corner0` from the fixture has no `cornerKind`, so it takes the `chamfer135` body: `cornerFronts` returns ONE leaf,
`width = hypot(900-600, 900-600) - 2 x 3 = 418.264`, `height = 894`. The CSV's 418.264 and the card's 418 are the same
leaf, rounded differently. **Located (31 Dec, on `corner0u` of the same fixture):** `legA=legB=600, depthA=depthB=380, height=800`, no
`cornerKind`, so the `chamfer135` body: `across = hypot(600-380, 600-380) = 311.127`, `width = across - 2 x 3 =
305.127`, `height = 794` (`src/core/fronts.ts:208-212`). **So 305.127 is the chamfered corner's diagonal door and the
face it hangs on is 311.127, not 600 - 600 is the leg.** The leaf is smaller than its face: nothing fails to close,
and the arithmetic is right. `cornerFronts` returns **one** leaf, and both `doorScheduleSvg.ts:37` and
`unitDetailSvg.ts:50` walk it once, so if page 11 prints 305 twice that is a **duplication in the drawing**, a
separate fault. Not corrected until page 11 is seen: the fix is pinned by a test that forbids the repeat.

**Unifying `FRONT_GAP` changes numbers on the sheet** (894 -> 896, 305.127 -> 307.127), so it ships with the paper gate
re-run (60 pages, 44 = 44), never as a blind commit.


## REQ-183 — the workshop read a 33-page PDF as the man who cuts from it (owner's lab, 31 Dec 2026)

**A geometry fault first, and it is not a looks problem: two leaves of 305 mm on a 600 mm face.** 305 x 2 = 610 on a
600 front. That is a piece that will not close.

The two formulas that exist, read from the code:

- `src/core/fronts.ts:53-58` — `leafWidths`: `clear = u.width - (n + 1) * gap`, then `clear / n` each. A 600 face with
  two leaves and `gap = 2` is **(600 - 3x2) / 2 = 297**, not 305.
- `src/core/fronts.ts:216-217` — `cornerFronts`, the `lFold` body: `wA = legA - depthB - gap`, `wB = legB - depthA -
  gap`. Each leaf is measured from its own leg against the opposite depth, so the two widths are not a split of one
  face at all.

**305 therefore cannot come from either formula on a 600 face** (it is what `leafWidths` returns for a 616 mm width:
(616 - 6) / 2 = 305). Until the project file and the unit's `id` are in hand, the honest statement is: **the invariant
`sum(leaves) + (n + 1) * gap <= face width` is not asserted anywhere, and a number 16 mm over the face got onto the
sheet.** The fix is that assertion as a test on the corner, plus the equation corrected to whichever reference the
trade uses, with the number before and after.

**High**

1. **No unit number on any sheet.** Cards are titled by type and size («ركنة ٩٠٠×٩٠٠»), and four «علوي ٦٠٠×٣٨٠×٨٠٠»
   cards are identical — the workshop cannot tell which box. The door table has 35 rows with no number either. The plan
   and the elevations are numbered 1..19: the same number has to appear on every sheet.
2. **The cut list is grouped by type and size, not per box**, and carries no material, colour or thickness. The
   approved decision of 31 Dec is per box: piece name + its size + its count. The printed sheet is not that.
3. **Two numbers for one leaf:** 418.264 in the CSV and 418 on the card. One consistent rounding, and a whole
   millimetre. No workshop cuts 0.264 mm.
4. **No marble drawing at all** - no plan, no sink cut-out, no lengths - and the check report itself records it as
   «مش متاح». The marble shop cannot work from this.
5. **No carcass cut list:** the list has uprights, rails and panels only. No sides, no bottom, no top, no shelves, no
   back. The kitchen cannot be built.
6. **Wall numbering: the app says 0..3, the PDF says 1..4.** Same finding as the client round. One number in both.

**Medium**

7. The skirting is drawn but neither cut nor measured (no 80 mm, no 50 mm return anywhere on the sheet).
8. No material, colour or thickness on any piece - the thickness column is empty in every CSV row.
9. Scales are not standard (1:26, 1:25, 1:7.5, 1:6) and the symbol key says to measure with a ruler. Printed on
   different paper, every size is wrong.
10. No page number, no «page n of 33», no client name.
11. Contradiction: the check report says 13 of 24 rules «مش متاح», while the app writes «محتاج بيانات: ٠» and the export
    runs «٠ يمنع · ٠ تحذير».
12. Buttons that do nothing and say nothing - «حذف» and «إضافة جهاز» pressed three times with no response (the client
    round's delete worked when a unit was selected). The button must say «مفيش حاجة محددة».
13. Doors and windows are dimensioned on the elevations only, not on the plan.
14. Two different totals for one kitchen: the takeoff 82,922.782 mm and the cut list 88,222 mm.

**Improvement**

15. Merge identical cards: 19 cards, 6 of them repeats; 33 pages down to about 12 with nothing lost for the workshop.
16. The «موقع كل وحدة» table is out of order (18, 19, 1, 6, 7, 2...) - sort it.
17. The plan has no printed scale, so it cannot be measured.

**Three questions to answer from the code, not from opinion:** is the sink unit's fixed front 65 or 200 (the earlier
request said 200, the CSV says 65) · why is a base leaf 896 and a corner leaf 894 · what are the 2200 and 950 on pages
6 and 9 that belong to no dimension chain.


## REQ-182 — the client-usage round: fourteen faults found by using the app, not reading it (owner's lab, 31 Dec 2026)

Found by hand on 1.0.792 (`126ac9`), on the published app. Orders from main: these do not start before the six items
of the night, but they are measured while those are measured. **Every one of them, when it is closed, arrives with
the file and line, the test that pins it, and a before/after picture.** «اتصلح» alone is not a report.

**High - these stop the work or embarrass him in front of a client**

1. **The delete button says «تمسح المشروع ده؟»** and deletes the unit; the project stays. He either fears the button or
   believes he deleted the kitchen.
2. **Two numbering systems:** the tabs read «حيطة ٠ / ١ / ٢ / ٣» and the drawing labels «١ / ٢ / ٣ / ٤». One number in
   both places.
3. **A column or shoulder is not taken off the wall's free length.** A 100×1000 column on a 4100 wall is drawn, the free
   run still reads 4100, and nothing warns that a unit stands on the column. That is a wrong design built in a workshop.
4. **The export passes a failing check without naming it** — «قايمة الفحص فيها ١ قاعدة فاشلة… تصدّر على أي حال؟» and
   nothing else. It must name the rule.

**Medium**

5. The selected unit's settings sit **1248 px of scroll** below about 45 catalogue buttons: he adds a sink unit, it is
   selected, and its settings are nowhere in sight.
6. The check-report page in the PDF: the table runs off the page, the text is cut, there are no column headers.
7. The empty-wall elevation in the PDF is a box with two rectangles in it, not a drawing.
8. **«املا الحيطة» puts a wall unit above the fridge (1800) and above the hob, and then the check fails on a 2 cm
   gap.** The tool creates the fault it exists to prevent.
9. The 135° corner is drawn on the plan, missing from wall 1's elevation, and came out as a detached block in 3D.
10. First open: no welcome, no question about the room's size, no order to the steps. The first thing he meets is
    numbers and trade words (سوكلو، ملاءة، حرف الرخام).

**Low**

11. The plan says «١:٣٠» and «١٠٠%» beside it.
12. «رندر صورة» and «PNG» download images with no confirmation at all.

**Not a fault:** there is no quotation page. That is phase 3 and the owner knows it.

## REQ-181 — the walls are drawn by hand, any shape, before anything else is built on them (owner, 31 Dec 2026)

His words: «مش كل المطابخ مربعة ولا حرف إل. ممكن ألاقي كتف مطبخ طالع لي في نص الحيطة — أمشي ٥٠ سم، أدخل ١٠ سم،
أمشي ١٠٠ سم عدل، أطلع ١٠ سم تاني. الرسمة مش هتطلع مظبوطة ومش هعرف أعمل كل المطابخ. عايز أرسم الجدران بإيدي.»
This closes the question that was open since 26 Dec. It is the first thing after the six items of the night, and
before the live 3D: half of his kitchens cannot be drawn today, and 3D on a room that cannot be drawn buys nothing.

**The flow, as KitchenDraw documents it (Place | Walls, F5):**
1. Tap the start point.
2. Type the wall's **length**, or tap the end point.
3. **TAB** enters the **inside angle**; **ALT** for a free angle that is not 45/90.
4. **ENTER** places the wall; the chain continues from its end.
5. **ESC** ends the chain, then a dialog takes **thickness and height per wall**.

**In the same tool, all of it required:** the angle between two walls when it is unknown (triangulation from the
measured distances) · curved walls · columns and posts · notches in a wall · openings that are not a catalogue door
or window.

**What already exists, so nobody rewrites it:** `Project.room` is already **any polygon**, not a rectangle — it is
normalised and every wall becomes a `WallFrame` with its own length and inward normal (`src/core/room.ts:9`,
`wallFrames`), and `setWallLength` edits one wall at a time (`src/model/project.ts:50`). `slantedRoom()` and `uRoom()`
already build shapes with a splayed corner and a notch, and `columns` already exist on the project. **What is missing
is the editor, not the geometry:** drawing the polygon by hand on the plan, typing a length or an inside angle, the
thickness and height dialog, curved walls, and openings that are holes rather than catalogue doors and windows.

**Delivered when:** a wall of any shape is drawn by hand and every later feature works on it — the automatic
dimensions, the run of units, the elevations, the paper. **The L / U / straight / parallel templates stay exactly as
they are: this is an addition, not a replacement.**

**Measured, not claimed:** the paper stays 60 pages · 44 = 44 units · zero label FAIL, and the interactive view 48 of
48 in both modes. Before/after pictures on a kitchen with a shoulder in the middle of a wall — his own 50 → 10 in →
100 straight → 10 out.

## The phase plan, as it stands (31 Dec 2026)

Order, not dates. A phase is done when its last line is measured, not when its code is written.

| Phase | Name | What works at the end of it |
|---|---|---|
| 0 | **The six items** | The app does not freeze · the canvas is never taken away · paper 60 pages and 44 = 44 with zero change · interactive 48/48 · `ThreeView` split |
| 0.5 | **Hand-drawn walls** (REQ-181) | Any room shape drawn by hand: shoulder, notch, free angle, curve, column, opening — and every feature above works on it |
| 1 | **The live 3D** | A tap on a leaf swings it, the drawer inside opens with it · 10 saved viewpoints · a second permanent perspective window · a live view good enough to send to a client |
| 2 | **The smart catalogue** | Every new project starts from a block, a size and a finish, not from nothing |
| 3 | **Pricing** | A price per unit, a total, and a quotation PDF carrying the prices |
| 4 | **The workshop** | A technical elevation per wall and per unit, a build sheet per box, and the cutting list as an **on-screen list only** |
| 5 | **The automatic** | Distances that appear by themselves · skirting and cornice in one tap · layers that print on their own |
| 6 | **Arabic and tile** | Arabic text on the plan · 80/60/45/30/20 tile and ceiling sets |
| 7 | **The picture** | One lighting window + tone mapping + the hand-drawn style |
| 8 | **The sale** | A 360 panorama as a link · finish presets · DXF import · project versions |

## REQ-180 — the KitchenDraw gap list goes in whole: 25 items, in the study's priority order (owner, 31 Dec 2026)

His decision, verbatim: «ضيف كل اللي مش عندنا». So this is not a shortlist — all 25 gaps from the study are in, in
the order the study ranks them for the Egyptian market (§4), and each row says what is delivered, not what is built.
Nothing here is claimed done: the state column is the state as of build 1.0.791, and a row moves only with a number
and a test behind it.

| # | البند | عندنا (31/12، 1.0.791) | إيه اللي بيتسلّم | الأولوية |
|---|---|---|---|---|
| 1 | كتالوج 4 مستويات (كتالوج/قسم/بلوك/مادة) + بحث بالكود | مش موجود | محرر كتالوج: كل بلوك بمقاساته وتشطيباته ومقابضه، وبحث بالكود يرجّع البلوك في ثانية | ١ |
| 3 | لغة بناء كتالوجات + SDK (MobiScript) | مش موجود | صيغة كتالوج مقروءة (JSON) مع استيراد وتصدير، بدل لغة سكربت خاصة | ١ |
| 4 | تسعير كامل (قيمة نقطة، معاملات، هوامش، ضريبة، خصومات) | مش موجود | سعر للوحدة من البلوك + معاملات الخامة والتشطيب والمقاس + هامش + ضريبة + خصم، والمجموع في الشاشة وفي الورق | ٢ |
| 5 | عرض سعر (Word/PDF) + أمر شراء + فاتورة | عندنا PDF رسم بس | صفحة عرض سعر بالبنود والأسعار، ونسخة أمر شراء للمورد (Word لو عبده طلبه) | ٢ |
| 6 | تقارير تركيب + واجهة تقنية لكل حيطة/وحدة + رسم رخام | واجهات في الـPDF، مش بالشكل التقني | شوب دراونج: واجهة لكل حيطة ووحدة بمقاسات التركيب، ورسم رخام لوحده للمصنع | ٣ |
| 7 | تقرير تصنيع لكل علبة + cutting list | مش موجود | صفحة لكل علبة: الألواح ومقاساتها وعددها والضلف والإكسسوار. **والتقطيع: معتمد — قايمة عرض بس** (التفصيل تحت الجدول) | ٣ |
| 9 | مقاسات أوتوماتيك (Selection\|Dimension) | عندنا مقاسات، مش أوتوماتيك بالشكل ده | اختيار عنصرين ← المسافة تظهر لوحدها على الرسم | ٤ |
| 10 | عناصر خطية أوتوماتيكية (سوكلو/رخام/بليت/كورنيش) | عندنا الفواصل والسوكلو، مش «بضغطة للكل» | زرار واحد يرسم السوكلو والكورنيش والبليت على كل وحدات الجدار | ٤ |
| 8 | طبقات (Layers) بطبقات جاهزة | مش موجود | طبقات جاهزة (مسقط، تقني، رخام، أثاث، بلا شيء)، كل واحدة تتطبع لوحدها | ٥ |
| 21 | عربي كامل: نص عربي على الرسم | الواجهة عربية، النص على الرسم مش متحقق | نص عربي على المسقط + أسماء العلب بمقاساتها بالعربي | ٦ |
| 11 | تبليط أوتوماتيكي بصفوف وزوايا | مش موجود | تبليط بمقاس البلاطة، بصفوف وزوايا، على الأرض أو الحيطة | ٧ |
| 23 | أرضيات وسقوف جاهزة بمقاسات بلاط | عندنا بلاط أرضية، مش مجموعات جاهزة | مجموعات 80/60/45/30/20 جاهزة بضغطة | ٧ |
| 13 | فتح الأبواب واقعي في 3D + الدرج بيفتح لوحده | فتح/غلق اتصحّح 31/12، الفتح الواقعي لأ | كليك على الضلفة ← تفتح بحركة، والدرج اللي جوّاها يفتح لوحده؛ والورق يفضل مقفول دايماً | ٨ |
| 18 | نافذة تانية دايمة بالمنظور + ١٠ نقاط مراقب | مش موجود | نافذة منظور دايمة جانب الشغل + ١٠ كاميرات محفوظة | ٨ |
| 24 | الرسم الهندسي (سلكي بدون ألوان) | **موجود** (قرار 30/12) | يفضل زي ما هو، ويتقاس: ٦٠ صفحة، صفر تغيير | ٨ |
| 15 | نافذة إضاءة + heliodon + tone mapping | مش موجود | نافذة إضاءة: شمس بزمن ومكان، سما، سبوتات، Exposure/Gamma/Saturation | ٩ |
| 16 | نمط «رسم يدوي» | مش موجود | كونتور بخطوط باهتة، لون واحد، وخلفية بيضا | ٩ |
| 17 | بانوراما 360 + VR + لينك للعميل | مش موجود | صورة 360 بلينك يفتحها العميل من الموبايل | ١٠ |
| 22 | بريست للتشطيبات + مفضلة | مش موجود | بريست جاهز لكل تشطيب + مفضلة | ١٠ |
| 2 | ١٥٠٧ كتالوج مصنّعين | مش موجود | **مستبعد: مرخّصة، مينفعش تتنسخ.** البديل كتالوجاتنا + كتالوج عبده + الاستيراد | — |
| 12 | ألوان حوائط لكل وش + لصق الارتفاع | عندنا ألوان حوائط، مش التفصيل ده | لون لكل وش حيطة + لصق الارتفاع بين حيطتين | ١١ |
| 14 | مودّين رندر (Real-time + Final) | المضيء وقت التصدير بس (قرار عبده 30/12) | يتأكد إن القرار مطبّق فعلًا: التطبيق بلا إضاءة، والرندر المضيء في التصدير | ١١ |
| 19 | Undo ٢٠ مستوى + نسخ المشروع | عندنا Undo/Redo، العدد مش متحقق | ٢٠ خطوة تراجع + نسخ المشروع بتاريخ | ١١ |
| 20 | استيراد DWG/DXF/SKP/3DS | مش موجود | استيراد DXF كخطوط، وSKP بعدها | ١١ |
| 25 | شغل على موبايل/تابلت أندرويد | **موجود** — وهو مش عنده | يفضل زي ما هو | — |

**مستبعد لأنه مالوش معنى على تليفون (قرار عبده، 31/12):** مستندات Word 32-بت، EDI، أوامر شراء الموردين، CNC/G-code،
ساعات الاستخدام. **ومش هنقلّد رندرهم:** هو نفسه بيقول رندرهم مش أقوى من بتاعنا — نقلّد السلوك، والرندر بتاعنا يفضل.

**قايمة التقطيع: معتمدة — قايمة عرض بس** (قرار عبده، 31/12، «ماشي اقتراحك»). الحدود مكتوبة هنا عشان محدش يوسّعها بعدين:

**✅ اللي بيتسلّم:** جدول لكل علبة، كل صف = **اسم القطعة + مقاسها + عددها**.
**❌ اللي مش بيتسلّم:** خريطة قص · حساب هالك · CNC / G-code / DXF للمصنع · تقرير مشتريات (مفاصل، مقابض، مجاري، أرجل،
شريط) · أي بيانات مصنع (تخانة الألواح، عرض الشريط، اتجاه العرق، مقاس اللوح).

**ومكانها ما اتغيرش:** المرحلة ٤ جنب تقرير الورشة، مش بتقدّم ولا بتأخّر حاجة قبلها.

## REQ-179 — the suppliers' catalogue goes in whole, and nothing in it is invented (owner, 29 Dec 2026)

«ضيف كله»: 293 published rows from five Egyptian suppliers — UV lacquer, cladding, aluminium sheet, handles. Four
sections, each grouped by the company that publishes it. The two rules that decide what a row may say:

1. **`name_ar` is empty on every row**, because no supplier published an Arabic name. No translation is put in the
   company's place: the row shows the supplier's English name, or the code a workshop orders by, and «—» for a field
   the catalogue did not print.
2. **The colour chip is derived from the colour name, not from a colour value**, because the export carries none. A
   chip that came from a name is marked as an approximation; a bare sheet or a handle takes a neutral metal chip and
   the same mark. 53 of 281 rows carry it, and the catalogue says why on the page.

Twelve rows were one colour printed twice and are dropped at generation. Fibre is absent on purpose: no published
colour card. Pinned by `test/materials-catalogue.test.ts`; the generator is `scripts/gen-materials.py`.

## REQ-178 — the corner's piece, hardware and tray follow the trade, not the app (owner, 28 Dec 2026)

His four rulings after build 189: (1) the design takeoff counts the 135° corner's leaf — the old test that asserted the
omission pinned a fault, so it is corrected; (2) the folding pair's bi-fold hinges, its wide-angle hinges, a blind
corner's swivel arm and a carousel's post go into the hardware count on the elevation, once per corner on the wall its
number starts from; (3) the carousel tray takes one of the diameters the trade sells (610/710/810 mm), chosen by the
corner's legs, not a fraction of the leg; (4) the trolley keeps its worktop, because it is a unit under the counter.
Pinned by `test/takeoff.test.ts` and `test/corner-mechs.test.ts`; sources in `docs/CORNER-UNITS.md`.

## REQ-177 — «الترولي» is a pull-out box that carries an appliance, and it stands anywhere (owner, 28 Dec 2026)

His voice note: the trolley is a box that opens by pulling, like a drawer, and inside it there is an appliance; and he
moves it wherever he wants — no fixed rule beside or in front of the corner. Implemented as `pullout` on a unit: one
full-height drawer front, the box coming out with its bottom, sides and back and the appliance inside it. The catalogue
row «ترولي» creates a free-standing 450 × 600 unit at a clear spot, so it is dragged and turned like an island. Pinned
by `test/corner-mechs.test.ts` (the front is a drawer, the shape is free, the box and the appliance are drawn only when
it is open).

## REQ-176 — the corner opens as a cabinet, with the mechanism behind the door (owner, 28 Dec 2026)

His words: «لما بتتفتح ما بيقاش حلو أو مش مظبوط» — when it opens it looks wrong. The corner carcass is a shell while it
is open (bottom, top, the two walls, the two leg ends), so the trays and shelves are visible; the folding pair folds
60° and then swings as one piece; a leaf that would hit a cabinet stops at a smaller angle. The 3D, the plan and the
export all read one source, `src/core/corner.ts`. Pinned by `test/corner-mechs.test.ts`.

## REQ-175 — six corner mechanisms, each with its own door, grip and inside (owner, 28 Dec 2026)

Asked after the panel review left the corner question open: research the real corner units (upper and lower) and fix
what is built. `src/core/corner.ts` carries folding pair, diagonal door, carousel, Le Mans, Magic Corner and corner
drawer bank, each with the body it fits, the layer it is built in, how it opens, where the grip sits and what is
inside; `docs/CORNER-UNITS.md` holds the sources. A mechanism stored on a body it cannot take is reported as
`BAD_CORNER_UNIT`, not silently built. Also fixed here: leaf A of the L corner was drawn inside leg B (it started at the
corner instead of the inner corner), and the 135° corner had no door in the 3D or the elevation.

## REQ-174 — the box, the leaf and the sides are three colours (owner, 27 Dec 2026)

His words: the carcass colour must differ from the door colour and from the sides colour, and he is the one who changes
them by hand. Implemented as three independent fields with three colour pickers in الخامات; `test/channels.test.ts`
changes each one and asserts the other two do not move. The sides are drawn on the exposed ends of a run only. Also
this build: the 3D opens at eye level, the key light is stronger with a soft shadow, the leaf and the worktop carry a
clear coat. The view is closer to a room and not yet a photograph — see PENDING_TASKS.

## REQ-173 — a named materials catalogue, and the engineering page at print size

Asked by the owner, 27 Dec 2026: add the KitchenDraw materials and more on top, from Ceramica Cleopatra and the marble
types — a catalogue he picks from, not a colour wheel. `src/core/catalogue.ts` carries 37 porcelain and crystal entries
from Cleopatra's published 2024 collections (maker's name, Arabic name, size where the product has one), grouped by
marble, granite, porcelain, stone, wood. The surface behind each name is generated (`boardTexture`), not taken from the
commercial package. The chosen entry reaches the 3D, the paper view and the PDF heading. Also closed here: the
engineering page in the PDF is rendered at 1600×1200 CSS (3200 px wide), not copied from the screen. Verified in the
file: page image widths `2400, 3200, 2400, 2400, 2400, 2400`. Pinned by `test/catalogue.test.ts`.

## REQ-172 — the engineering 3D view, as a sheet (owner, 27 Dec 2026)

He sent an engineering image (white line work, dimension chains, doors and drawers open, interiors visible) and said
that is what he wants. The view is now unlit white with black edges and no tone curve; it opens the fronts and builds
the interiors itself; it draws a dimension chain outside every wall that carries units; and it leaves the app as a PNG
(`shot-png`) and as a page in the PDF (6 pages instead of 5). Verified on frames at 360x800 CSS / DPR 2
(`tech-on.png`, `tech-side.png`, `tech-open.png`), the PNG download (`Kitchen-3d.png`) and the PDF page count.

## REQ-171 — the four tile details, and a warning the user can see

Carried from PENDING_TASKS in builds 171-174. The floor is a 20 mm slab rather than a sheet, so a doorway shows a
threshold instead of a line. The tiled band carries an end cap only where the neighbouring wall has no tiles (2 of 8
ends on his kitchen). The trim is 8/10/12 mm in the project's aluminium or in white. `checkProject` returns a
`TILE_MISMATCH` warning when the floor and the splashback are the same tile at two sizes or two joints, and the app's
issues sheet shows it — verified on screen (`warn-issues.png`), not only in the test. Pinned by `test/floor-tile.test.ts`
(seven tests). The owner's ruling on the caps: «كابين بس من أصل ٨ أطراف ده التفريق الصح. متبسّطهاش لخط على كل طرف».

## REQ-170 — the floor is tiled at the size he typed, and a joint is a choice

Reported by the owner through the desk, 23 Dec 2026, carried in PENDING_TASKS from build 171. `finishes.floor` had
`tileMm` since the beginning and the 3D floor was one flat colour, so a 300 mm floor and a 900 mm floor were the same
floor. The slab now takes the tile, the joint and the floor's own colour; `floorTileRepeat(wMm, dMm, tileMm)` counts
the tiles and is tested. The joint became a choice (2/3/5 mm) for the floor and the splashback, and a stored value
outside the three reads as 3 mm. The tiled band also got its top edge: a 12 mm aluminium trim, tiles only. Built in
`src/core/finish.ts` and `src/ui/ThreeView.tsx`; pinned by `test/floor-tile.test.ts`. Frames: `floor-4.png`,
`j-3.png`, `j-5.png`, `j-plain.png`, `j-300x900.png`.

## REQ-169 — the wall behind the worktop is a tile he chooses (conformance item 64)

Stated by the owner through the desk, 23 Dec 2026 (3:47pm) and ruled on 25 Dec 2026 (2:40am): «السيراميك: التلات
مقاسات (٦٠×٣٠ · ٦٠×٦٠ · ٣٠×٩٠)». `finishes.backsplash` carries `{ colour, kind: 'tile' | 'plain' | 'wall', tile }`, and
`tile` is one of the three sizes sold in Egypt. The 3D band reads it: a 3 mm joint drawn on the tile module through
`splashTileRepeat()`, so the same band in 60x30 and in 30x90 is two different walls rather than one stretched photo.
Built in `src/ui/ThreeView.tsx` (`tileTexture`, the `splash-*` mesh), `src/core/finish.ts`, `src/ui/App.tsx`. Pinned by
`test/backsplash-tile.test.ts` (five tests). Measured on his kitchen, band 4100 x 570 mm, read from the mesh material:
60x30 → 3.417 x 0.95 over a 384x192 canvas, 60x60 → 3.417 x 0.475 over 384x384, 30x90 → 6.833 x 0.317 over 384x1152,
plain → no map. Frames at one camera inside the room, 360x800 CSS at DPR 2: `close-tile-600x300.png`,
`close-tile-600x600.png`, `close-tile-300x900.png`, `close-plain.png`.

**Also closed here:** the materials palette read `Object.values(DEFAULT_FINISHES)`, so every surface in the project
appeared in the base-run palette as an unnamed colour and React keyed ten children on `undefined` (the "unique key
prop" warning). It is `FINISH_PRESETS` now: three named finishes.

## REQ-168 — the worktop is chosen as a stone (conformance item 63)
Stated by the owner through the desk, 23 Dec 2026 and ruled on 25 Dec 2026 (2:40am): «الخمسة كلهم يفضلوا … هو مصمم
مطابخ وبيختار الخامة لكل مطبخ على حدة». `finishes.worktop.material` carries one of five stones; the preset decides
colour, veining and gloss, and `custom` keeps whatever colour was typed. The 3D slab reads the finish, which it did
not before — it was built with a fixed cream and the colour picker changed nothing on screen. Pinned by
`test/worktop-material.test.ts`.

## REQ-167 — the 3D's light follows the kitchen, not a fixed number
Stated by the owner through the desk, 25 Dec 2026 (2:40am): «النور: لكل مشروع لوحده … أرقام ثابتة لكل المشاريع غلط
عملي». The five light levels are now multiplied by a gain read from the front's luminance, fitted through three
measured finishes and clamped to 0.85–2.2. Measured at the recorded camera after the change: `#8C7A55` (140,123,87),
`#3A2E22` (64,52,45), `#D8CBB4` (208,203,195) against design colours (140,122,85), (58,46,34), (216,203,180). The
curve is fitted on the base finish only: the wall, the floor and the window count do not feed it yet.

## REQ-166 — one build number, drawers that all show, files repaired on open
Three rulings by the owner through the desk, 25 Dec 2026: (1) the number the user sees in the app must be the same
number Android and the site show — the build stamp is now `1.0.<run>`, not `#<run> · <hash>`; (2) «كله مفتوح» must
show every drawer, so the pulls are staggered 22% per drawer down the bank, pinned by a test; (3) saved project
files are repaired on open, not only on the next save, so a backup taken today cannot carry the old colours.
A fourth, also his: a top-hinged flap is not opened in the 3D — the view cannot draw a lifting leaf honestly — and
the interface says so in one line rather than drawing a shape that reads as a shelf.

## REQ-165 — a display mode takes its own work away when it is switched off
Found in the three clean-profile runs of build 502, 25 Dec 2026: the dimension chains stayed in the scene after the
technical view was switched off, because their removal sat inside the technical block and only ran when the drawing
was switched on. The removal runs on every render now and the chains are built only when the drawing is on.
Measured in the running page: `__three.count('chains')` = 0 → 1 → 0 for off, on, off (0 → 1 → 1 before the fix).

## REQ-164 — the 3D shows the colour the client chose, and the shadow is measured
Stated by the owner through the desk, 23 Dec 2026 (5:40pm): the fronts in the 3D read (81,65,36) against a design
colour of `#8C7A55` = (140,122,85), and the floor shadow is only 25 levels. The lights were raised until the front
reads (138,121,85) on a frame from the recorded camera — within 2 per channel — and the floor beside the unit now
sits 43 levels under the open floor. The frame rate was re-measured after the change (37.2 → 38.6 fps, 384 draw
calls unchanged) and nothing else in the scene was touched. The measurement is pixels of a rendered frame, not a
judgement of the picture.

**Closed by the owner, 23 Dec 2026 (5:52pm):** the same front in «زاوية العين» reads (128,106,64) against
(140,122,85) — red −12, green −16, blue −21 — because that face takes the warm key. He accepted it and ruled that
the cream walls are not to be cooled for 21 degrees of blue. Nothing is left to do here; the numbers stay in this
entry so the next person does not reopen it as a bug.

## REQ-163 — what is saved is what is shown: the finish colour is written reconciled
Reported by the owner through the desk, 23 Dec 2026 (3:49pm): the stored finish colour disagreeing with the preset's
name is not a screen bug but data corruption — every backup carries the grey, and anything reading the file from
outside the app (the render desk) draws it. `serializeProject` now writes `base` and `wall` reconciled, and only
those two, so a file whose colours already agree is written byte-identically and the round-trip tests stay green.
Measured on his own project: `#757575` / `#a6a6a6` on disk before, `#8C7A55` / `#FFFDF6` on screen, `#8C7A55` /
`#FFFDF6` on disk after, and a second save is identical to the first.

## Conformance items 63 and 64 — the worktop and the wall tile are chosen, not typed

Reported by the owner through the desk, 23 Dec 2026 (3:47pm): a kitchen app that cannot say what the worktop is made
of is missing the most expensive line in the quote after the cabinets. The study table this file is measured against
ends at item 62 («دعم وتدريب»), so these two are 63 and 64. Neither is built yet; both are on the list, not in the
product.

**63 — `finishes.worktop` gets a material, not just a colour.** What the model has today is
`{ colour, kind: 'plain' | 'veined', veinColour, veinDensity }`: a colour and a veining pattern, no named stone and no
preset. The `worktop` object the desk opened in the file (`thickness`, `frontOverhang`, `sideOverhang`) is the
geometry, a different field from `finishes.worktop`. What is missing is the choice a client actually makes: quartz
white, black granite, beige marble, matte black, custom colour — a named material with its colour, its surface
(finish, gloss, joint) and the thickness that already exists.

**64 — `finishes.wall_tile` does not exist.** The splashback is `{ colour, kind: 'wall' | 'plain' }`: one colour, no
tile. The floor already carries `kind: 'tile'` and `tileMm`; the wall behind the worktop is the one surface in the
kitchen that is almost always tiled and the model cannot say so — no tile size, no joint, no pattern, no type.

**A third thing, and it is a bug rather than an item.** `serializeProject` writes the project object as it stands,
while `finishesOf` reconciles on read: his file stores base «بنّي» with `#757575`, a grey, and the app shows
`#8C7A55` because the preset name wins (REQ-102). So the file on disk keeps disagreeing with the screen, and a
backup taken today carries the grey. The fix is one line — write `reconcileFinishes(p.finishes)` — and it is not
made yet.

## REQ-160 — the LED strips show in the interactive 3D, and they cost one draw call
Stated by the owner through the desk, 23 Dec 2026 (3:36pm): the under-unit and in-bay LED strips have to appear in
the 3D he turns with his hand, drawn as an emissive material with no light added, merged into one mesh, and measured
before and after. Built in `src/ui/ThreeView.tsx`: every polygon whose cue contains `led` is collected and merged
into a single `led-strips` mesh with one emissive material. Measured on his own kitchen at the recorded camera:
draw calls 409 → 384, triangles 14,768 → 15,092, 15.7 → 16.5 fps (headless Chrome, SwiftShader, 720x946 px).
The technical view leaves the strips out by design.

## REQ-159 — the coloured view casts a shadow, and it is proved by a matched pair
Stated by the owner through the desk, 23 Dec 2026 (9:15am): lighting with at least one shadow source, and every
before/after shot at one fixed camera. The floor and the carcasses receive the key light's shadow again; it had been
disabled after the live view went black with it on, and the fix is the shadow camera fitted to the room plus a normal
bias that survives a 1024 map. The proof is a pair of frames of the same project at the recorded camera
(`theta 1.5708 · phi 0.2347 · radius 5.902 · target 2.05, 0, 1.8`), the deployed 1.0.452 against this build, both at
720x946 px in the live WebGL path. The technical view stays monochrome by the owner's own reference (`ref4`), so a
material colour is shown in the coloured view and never by dimming the drawing.

## REQ-157 — a pulled drawer brings its body, and a leaf opens only as far as it fits
Stated by the owner through the desk, 23 Dec 2026 (4:39am): a drawer front pulled out alone is a plank, not a drawer —
it needs a bottom and two sides. And no two doors may pass through each other or into a unit beside them; a leaf that
would collide opens at a smaller angle or stays shut, and the interface says so. `test/swing.test.ts` covers the
scene, and the angle choice is made in `buildScene` against the units across the room and the leaves already open.

## REQ-158 — the technical view is shaded, not lit
The technical view's surfaces are Lambert materials: a standard material's specular highlight put a white pool of
light in the middle of the floor of a drawing that has no lighting in it. Fronts carry a grey a shade off the carcass
so an open door reads as a panel rather than as paper.

## REQ-155 — the fronts open, and the inside of a cabinet exists when it is shown
Stated by the owner through the desk, 23 Dec 2026 (4:13am): the engineering view has to open every door at an angle,
pull every drawer, and show the shelves inside, with controls for all open / all shut / a single door. The swing is
resolved in `buildScene` in the front's own plan points, so it is the same scene built differently and not a second
model; `test/swing.test.ts` pins that the closed scene is unchanged, that opening moves fronts and not carcasses, and
that a picked unit opens alone.

## REQ-156 — carcasses can be see-through in the technical view
Stated by the owner through the desk, 23 Dec 2026: in KitchenDraw the units are transparent, so what is inside is
visible without opening them. «الخزائن شفافة» makes carcass surfaces 28% grey with solid edges and keeps fronts
opaque. It is an option of the technical view and is disabled outside it with the reason under the button.

## REQ-154 — KitchenDraw's standard is the definition of finished (superseded in part, 23 Dec 2026)
Settled the same night: it is our application, finished to KitchenDraw's standard — «زبط الابليكشن بتاعنا زي kitchen
draw بالظبط فاهم» — not KitchenDraw installed instead of it. The conformance table from the 6.00 study (11 match,
8 better, 19 missing, 24 absent) is the measure of done. The original wording follows for the record.

## REQ-154a — the app is a copy of KitchenDraw, not an equivalent of our own
Reported by the owner through the desk, 23 Dec 2026 (message `chatevent-01MAG9MBMG0000000000000000`): he wants the
app to be a copy of KitchenDraw in his own words, and he does not want a substitute of our own design. The version
he named is 12, then 13; whether «رسام المطبخ» closes in favour of that path is his answer and is still open. Until
he answers, the only work that continues is work that exists in KitchenDraw itself (the dimension chains), and
nothing new is started outside it. If the project moves to that path, this file and `MASTER_PROJECT_MEMORY.md` are
the conformance list.

## REQ-152 — the technical view is a display mode over the same 3D geometry
Stated by the owner through the desk, 23 Dec 2026: the engineering view is a technical 3D drawing — monochrome,
every edge drawn, grey on white — not a flat elevation and not a blue-tinted model. «العرض الهندسي» keeps the
geometry and the camera and replaces the surface treatment: carcasses, fronts, worktops, splashback and floor become
one flat grey with their edges drawn, the walls stay solid (the existing cutaway is what lets you see inside), the
ceiling is not drawn, an appliance keeps its own face and a window keeps its glass. `technicalSurface()` decides it per surface kind and
`test/technical-view.test.ts` pins it.

## REQ-153 — a display mode that changes a material rebuilds the meshes
The first technical-mode build rendered identically to the coloured view because the materials were set only where a
mesh is created, and every mesh already existed when the switch was pressed. Switching the mode now clears and
rebuilds them, so a mode that changes a material cannot silently do nothing.

## REQ-150 — a front that fits is not reported, and one that does not fit still is
Stated by the audit, 23 Dec 2026: the red FRONT_PROBLEM badge fired on sink units whose leaves equal their opening,
on two of his files. Explicit leaf widths are now judged against the opening, accepting the two layouts the app
actually builds; a leaf larger than its opening, a front that does not add up and a bad leaf count still fire.
Pinned in `test/fronts.test.ts`, including every unit type the app can create on its own defaults.

## REQ-151 — the offline cache is proven by a test, not by inspection
`test/sw-cache.test.ts` runs the worker with a fake CacheStorage: the cache name is derived from the version, the
shell is precached at install, and activate deletes every cache that is not this build.

## REQ-148 — a PDF page is centred on itself
Stated by the audit and confirmed in `src/export/pdf.ts`, 23 Dec 2026: `fit()` centred the image on the A4 constants
whatever page size it was given, so every elevation of a non-A4 page sat outside the page and lost its title and
dimension lines. Now centred on the page it fitted to. Pinned in `test/pdf.test.ts`.

## REQ-149 — the offline cache is versioned, precached and cleaned
Stated by the audit, 23 Dec 2026: one fixed cache name, nothing precached, nothing deleted, 24 entries including
three old bundles. After an update the first offline open could serve an index.html asking for a bundle no longer
cached. Separate shell and asset caches, a name carrying the build, the shell precached at install, every other
cache deleted on activate, page loads network-first with a fallback to the shell cached with them.

## REQ-145 — the corner view shows the kitchen, or it stops
A wall the camera is behind is cut away together with everything standing on it, and the azimuth is clamped to the
widest unit-free stretch of the plan. Pinned in `test/flap.test.ts` (`azimuthArc`).

## REQ-146 — a flap door is one leaf hinged on the top edge
One leaf across the whole unit, uppers only, the unit's own face, no drawer box; the existing hinge mark turned
across the top edge plus «قلاب» in the table. Pinned in `test/flap.test.ts`.

## REQ-147 — the annotation moves, never the drawing
When a unit number and a hinge mark collide, the number moves. Pinned in `test/flap.test.ts`.

## REQ-142 — every control does something in the state it is shown, or is visibly unavailable
Stated by the client's review, 23 Dec 2026 (D29): the ceiling switch was forced off in «زاوية» and «من فوق», so it
did nothing in two of three presets. It now draws in every preset where it can apply, starts off in «زاوية» so the
default frame is unchanged, and is disabled with a short reason in «من فوق», where a ceiling would cover the whole
drawing. Pinned in `test/viewpreset.test.ts`.

## REQ-141 — a unit's row in the table can be found on the drawing
Stated by the client, 22 Dec 2026 (D13): «الجدول مفيهوش أرقام وحدات تربطه بالرسم». Every unit carries a numbered tag
in its top corner and its table row starts with the same number; the table is sorted by number and reads down the
right column first. The 20 mm separators are not numbered. Pinned in `test/elevation-drawing.test.ts` for every wall
of both kitchens.

## REQ-140 — the room's size is printed whatever the project is called
Stated by the client's review, 22 Dec 2026 (D26): the sheet printed the project name literally, so a project called
«Kitchen» left the workshop with no room size. The «الأوضة» row takes the two lengths from the room itself. Pinned in
`test/titleblock.test.ts`.

## REQ-139 — an empty field prints nothing, and glass is not an appliance
Stated by the client's review, 22 Dec 2026 (D27, D28). A revision nobody wrote prints no revision row at all (the old
default «أ» printed as a bare bar). Glass panels and the «زجاج» key swatch carry the diagonal glazing mark, so they
cannot be read as the appliance's flat steel; the key row tightens its spacing above four entries so it stays inside
the sheet.

## REQ-138 — one wall number on a sheet, and it is 0-based
Stated by the client's review, 22 Dec 2026 (D23): «WALL NUMBER IS OFF BY ONE ON EVERY SHEET». The facing line at the
top of the sheet printed `wall + 1` while the title block printed `wall`. Every place that names a wall on the sheet
now prints the 0-based index, because that is how he refers to walls (wall 0 is the window wall) and the app's own
refusal messages already used it. The page count «لوحة: N من M» stays 1-based. Pinned in
`test/elevation-drawing.test.ts` for every wall of his kitchen.

## REQ-137 — every tone on the drawing is named in the key
Stated by the client's review, 22 Dec 2026 (D24): the appliances drew in a steel tone with nothing on the sheet
saying what it meant. The key carries a «جهاز» swatch filled by the same `.app` class as the appliance itself, and
it is keyed only when an appliance is drawn on that wall. The drawing and the key share one predicate so they cannot
disagree. Pinned on every wall of both the sample and his kitchen.

## REQ-136 — a pair of dimensions prints in model order
Stated by the client's review, 22 Dec 2026 (D25): the project line printed «مطبخ 4100×3600» on walls 0 and 2 and
«مطبخ 3600×4100» on walls 1 and 3. The line is Arabic and runs right to left, so a pair around × has to be held in
its own direction with an LRM on each side. Pinned for all four walls.

## REQ-135 — the launcher icon is the drawn one, on every launcher path
Stated by the client, 22 Dec 2026: the icon must be installed, not just committed. The build writes the adaptive
icon (XML + background colour + safe-zone foreground) and the legacy square and round icons, so the launcher reads
our picture on Android 8+ and below it.

## REQ-135b — the five versions are distinguishable
Each version row prints its own time to the second and its size and unit count. Stated 22 Dec 2026.

## REQ-135c — the sheet carries the client and the print date
The title block prints «العميل» and «التاريخ». Stated 22 Dec 2026 (D22).

## REQ-134 — a level name never shows a bare height that is not the row's level
Stated by the client's review, 22 Dec 2026. The levels column keeps one row per level; every name that carries a
height prints it in brackets, so the row's own level is the only bare number on the line. Tested in
`test/elevation-drawing.test.ts` (the 2300 and 2800 rows are pinned to the bracketed form).

## REQ-133 — a real app icon (build 133)
The launcher icon is a drawing sheet with the L-shaped run and a dimension line, drawn by `scripts/icon.py` at 512 and
192 and regenerated by the workflow before every build, so the site and the APK carry the same picture. Chosen from
three proposals rendered at 48/72/96/192 and judged at 48 first. Status: built, tested, shipped with build 133.

## REQ-132 — backups that can be found and rolled back (build 132)
A first-run Arabic notice says where the work lives and how it is lost; the export tab has «نسخة احتياطية» which
writes the .kcad with date and time in the name; the last five saves of the project are kept in IndexedDB and listed
in the export tab with a «رجوع» button each. Measured: five versions = 39 KB on a 1.18 MB store.
Test: `test/versions.test.ts` (ring keeps newest five; name carries day and time), plus a browser run at 360x800
DPR 2 (notice once, dated backup name, five rows, restore 7 openings -> 3). Status: built, tested, not shipped.

## REQ-131 — levels column (build 131)
Every elevation prints a datum column: the floor, the plinth top, the worktop's underside and top, the bottom and
top of each upper row, the opening's sill and head, the corner void, and the ceiling. Values come from the model.
Every row is named by its own elevation («قاع علوي 1500», «قمة علوي 1500»), and every level prints in exactly one
row: two things standing on the same level share that level's row, so the column reads top to bottom without
stopping.
Test: `test/elevation-drawing.test.ts` (the column carries the worktop, the opening sill and head, and every upper
tier on that wall) plus the sheet-edge check. Status: built, tested, shipped (build 131).

# REQUIREMENTS REGISTRY — رسام المطبخ (kitchen-cad)

Every requirement he has given since the app was commissioned, with where it lives and how it is proven.
Status vocabulary: NOT STARTED / IN PROGRESS / IMPLEMENTED / TESTED AND VERIFIED / BLOCKED / CANCELLED BY USER.


## 22 Dec — speed and shape of the app (build 112)

- **REQ-107 — the 3D view must not render a frame twice.** TESTED AND VERIFIED: the double render is gone, SSAO off,
  1024 shadow map with `autoUpdate = false`, pixel ratio 1.5. Numbers before/after in CHANGELOG build 112.
- **REQ-108 — from above must read as a plan.** IMPLEMENTED: walls cut to 1100 mm in that preset.
- **REQ-109 — landscape.** IMPLEMENTED: a two-column shell for `orientation: landscape and max-height: 560px`;
  verified at 844x390 on his file. Every new screen is built responsive from now on.
- **REQ-119 — appliances shaped like appliances.** IMPLEMENTED (build 117): washer door and drum, dishwasher strip
  and handle, fridge doors and handles, cooker burners/oven/knobs, hood body. The cooker now draws four burners on
  the worktop at 930 mm with grates, steel rings, oven door, handle and knobs (build 121).
- **REQ-120 — the per-wall camera stands on the floor.** IMPLEMENTED (build 117).
- **REQ-125 — the window must not blow out what stands beside it.** IMPLEMENTED (build 123, local): the window's
  RectAreaLight stood in the opening and blasted the two cabinet end panels flanking it to white. It now stands
  350 mm inside the room. Measured before/after in CHANGELOG build 123.
- **REQ-123 — a window has a frame.** TESTED AND VERIFIED (build 122, local): the opening box had no depth through
  the wall, so the bars were zero-thick and the glass covered them. Openings now carry the wall's thickness and
  the bars stand 10 mm proud. New test in `test/scene3d.test.ts`.
- **REQ-124 — a doorway is not a window.** IMPLEMENTED (build 122, local): no glass, no frame, no sill and no sky
  card in a doorway; a sky card is hidden when the camera is outside its wall.
- **REQ-122 — a wall is drawn where the plan puts it.** TESTED AND VERIFIED (build 121, local): the wall and
  ceiling boxes were converted mm->m twice and collapsed onto z ~ 0; the white band above the uppers and the white
  strip beside the cooker were that missing geometry. All six presets checked in frames at 720x1600.
- **REQ-129 — the 3D view says what is picked and how big it is.** SHIPPED (1.0.222, build 127): a
  card over the picked unit with its name and `w×d×h مم`, repeated in the panel; both the card and the selection box
  come from the model (`unitSizeMm`, `unitFootprint`), not from the union of the unit's meshes, which carried the
  worktop and plinth. Checked at 720x1600 on the sample kitchen: card reads at phone size, box hugs the cooker.
- **REQ-132 — the total stands alone.** IMPLEMENTED (build 130, local, not shipped): «الإجمالي … مم» on its own
  row with a double rule and a clear band either side; the legend, notes and schedule moved down to make room.
  Checked on the full sheet scaled to A3 at 100 dpi, which is the size it is read at.
- **REQ-131 — the dimension chain is readable without guessing.** IMPLEMENTED (build 129, local, not shipped):
  one row per tier (the wall layer stood in two tiers and every span printed twice), fillers under 150 mm on their
  own row in a smaller face, 120 mm clear between numbers, and the wall length printed as «الإجمالي … مم» on a
  double rule. The opening's own width sits in its row (1450 + 1200 + 1450 = 4100). Pinned by a test that adds up
  every row of every wall in both projects, plus one that no two numbers in a row are within 60 mm.
- **REQ-130 — a glazed unit is glass in the door, carcass at the ends.** SHIPPED (1.0.231, build 128): `bay-left`/`bay-right` are `#F4F1E8` (cue `bay-side`), the export no longer makes them transparent, and
  the glazed-unit tests pin both. Checked at 720x1600 in the eye view: no pane standing off the wall at the corner.
- **REQ-128 — the sheet states and obeys its scale.** SHIPPED (1.0.222, build 127): the elevation
  picks the largest standard scale that fits A3, prints `المقياس: 1:<n>`, declares its width in millimetres at that
  scale, and the PDF page is sized to match, so a 100% print is true. Pinned by a test on the printed width against
  the printed scale.
- **REQ-127 — a still per angle, for a client.** SHIPPED (1.0.210, build 126): the render button
  pictures the camera on screen (it no longer forces «مستوى العين») at 2000x1500 landscape, 4:3, encoded with
  toBlob, with a label while it works and a plain message for saved, shared-only and failed. A standing view keeps
  the phone's vertical field and takes the extra width, so floor and ceiling both stay in the picture; the dollhouse
  views re-fit to the sheet. Checked at 720x1600 in the eye and corner cameras: the live view is unchanged after the
  still and the file is a real 2000x1500 PNG.
  Save path on Android (Documents + share sheet) is written but NOT yet tested on a device.
- **REQ-126 — the worktop meets the tiles.** IMPLEMENTED (build 125, local, not shipped): a 25 mm band on the
  tile face at 0.28 opacity, fading up from the worktop. Checked in six cameras at 720x1600, steep views first.
- **REQ-121 — contact shading.** TESTED AND VERIFIED (build 124): a 90 mm alpha-ramped band on the floor outside
  each base unit and on the wall at the sides and above every unit against a wall, on by default, `?ao=0` for the
  frame as it was. Checked in all six cameras at 720x1600; cost 2 draw calls and 636 triangles. Screen-space AO was
  tried first and thrown away: SSAOPass and GTAOPass both render blank on the software GL used to check frames.
- **REQ-117 — the still must match the live view.** IMPLEMENTED (build 116): the render shoots from the eye preset.
- **REQ-118 — the still gets its own shadow budget.** IMPLEMENTED (build 116): 2048 shadow map for the picture only.
- **REQ-116 — a render button that saves a file.** IMPLEMENTED (build 115): 1600 px PNG, saved to the phone; browser
  path verified end to end on his file, Android path not yet exercised on a device.
- **REQ-113 — the 3D tab opens outside the room.** IMPLEMENTED (build 114): default preset «زاوية».
- **REQ-114 — «ملاءمة» works in the 3D.** IMPLEMENTED (build 114).
- **REQ-115 — no wall badges in the 3D.** IMPLEMENTED (build 114); the plan keeps its numbers.
- **REQ-112 — a unit draws the finish he chose.** TESTED AND VERIFIED (build 113): the base run was painted the
  floor colour because the layer and the floor share the name; `polygonColour` now keys the floor on the kind.
- **REQ-111 — one build per commit.** IMPLEMENTED: the stamp is `GITHUB_RUN_NUMBER`, so the APK and Pages bundles
  of a run are byte-identical and the verification is exact.
- **REQ-110 — the render button.** NOT STARTED (scheduled: build 116, 04:00). Must produce a saved image file, per
  view, tested at 390x844 on his own project.

## 21 Dec night — the 3D reading (build 111)

- **REQ-101 — the floor is the room polygon, in its own colour.** IMPLEMENTED. `scene.ts` pushes the floor from
  `p.room`; `ThreeView` colours a floor polygon with `COLOURS.floor` and gives it no hard shadow. Proof: the corner
  and eye frames in build 111 read one floor, one tone, no crease, no slab outside the wall.
- **REQ-102 — a window sits in the wall.** IMPLEMENTED. Frame bars `proud = 0`, sky pane at the middle of the wall's
  thickness. Proof: frames 06/07/08 of build 111.
- **REQ-103 — the corner view cuts the near walls away.** IMPLEMENTED, with `test/viewpreset.test.ts` pinning which
  presets draw the ceiling, the walls and the cutaway.
- **REQ-104 — the hood has a body.** IMPLEMENTED: canopy, lip and chimney in `applianceParts.ts`.
- **REQ-105 — the app's own words.** IMPLEMENTED: «إعدادات الملاءة», «مطبخ» as the first project's name, a field
  label that wraps, and «املا الحيطة دي» off when the wall is full.
- **REQ-106 — the plan chain must be readable at phone size.** NOT STARTED (see `PENDING_TASKS.md`).

"TESTED AND VERIFIED" means a test ran and its result is recorded here. "IMPLEMENTED" means the code exists
but the proof is missing or weaker than a test. Nothing in this file is a guess: where the wording could not
be evidenced it is in the last section, marked unverified, not mixed into the list.

Sources: his own messages in the app chat (quoted), the specs he sent (quoted as relayed to the build desk),
the repository history, the README, and the tests in `test/`.

| ID | Requirement (his words, shortened) | Date | Status |
|---|---|---|---|
| REQ-001 | «طب انا عايزه ابليكيشن» — an installable app, not a link | 18 Dec 22:08 | TESTED AND VERIFIED |
| REQ-002 | «افحص التطبيق كذا مره قبل متبعته» — test it several times before sending | 18 Dec 22:17 | TESTED AND VERIFIED |
| REQ-003 | Keep the current UI and tab layout; develop the existing functions, do not redesign from zero | 18 Dec 22:56 | TESTED AND VERIFIED |
| REQ-004 | A more accurate 2D editor, every unit editable on its own | 18 Dec 22:56 | TESTED AND VERIFIED |
| REQ-005 | An aluminium unit library you can add to, edit and delete from | 18 Dec 22:56 | TESTED AND VERIFIED |
| REQ-006 | Per unit: door type, number of leaves, each leaf's width, drawers and their positions | 18 Dec 22:56 | IN PROGRESS |
| REQ-007 | Corner units at different angles, their sizes computed exactly | 18 Dec 22:56 | IN PROGRESS |
| REQ-008 | Every unit linked to the real 3D editor | 18 Dec 22:56 | TESTED AND VERIFIED |
| REQ-009 | Each wall of the kitchen can be shown on its own | 18 Dec 22:56 | TESTED AND VERIFIED |
| REQ-010 | Export clear technical drawings with dimensions | 18 Dec 22:56 | TESTED AND VERIFIED |
| REQ-011 | Keep it working on phones | 18 Dec 22:56 | TESTED AND VERIFIED |
| REQ-012 | «لا تحذف أي ميزة موجودة، ولا تستبدل الوظائف الحقيقية بعناصر شكلية» | 18 Dec 22:56 | TESTED AND VERIFIED |
| REQ-013 | «التطبيق ينفع انقله علي التابلت» — it should also go on his tablet | 19 Dec 01:20 | IMPLEMENTED |
| REQ-014 | «انا مش منزل اي ابليكيشن غير لما تفحصه كويس» — nothing released until thoroughly tested | 19 Dec 03:04 | TESTED AND VERIFIED |
| REQ-015 | Stage delivery in his six items: zip, full test output with a count, 390×844 screenshots, short list, build number, reason + test for any core/model change | 19 Dec 15:58 | IN PROGRESS |
| REQ-016 | Fill upper must respect windows (run beside them), window side clearance setting, no slivers, leftover shown in mm, fill must give zero errors on his own file | 19 Dec 15:53 (A1) | TESTED AND VERIFIED |
| REQ-017 | Dimension labels never overlap, on screen, in elevations and in every export; a label that does not fit moves to a second row with a leader | 19 Dec 15:53 (A2) | TESTED AND VERIFIED |
| REQ-018 | The digit 1 must not read as I; one numeral system everywhere, Western digits by default, with a setting | 19 Dec 15:53 (A3) | IN PROGRESS |
| REQ-019 | Part B: fronts as data (leaves, drawers, positions, glass/panel), frame colour and panel finish per unit, wall/floor/ceiling finishes, room kind, partitions, hanging units | 19 Dec 15:53 (B) | IN PROGRESS |
| REQ-020 | Part C: the six checks he will do himself on his phone | 19 Dec 15:53 (C) | BLOCKED (on him) |
| REQ-021 | Part D: his own `.kcad.json` used as the regression fixture | 19 Dec 15:53 (D) | TESTED AND VERIFIED |
| REQ-022 | Part E: explicitly not now | 19 Dec 15:53 (E) | CANCELLED BY USER |
| REQ-023 | The in-app 3D does not have to look good; the export is what matters | 19 Dec 19:36 | TESTED AND VERIFIED |
| REQ-024 | The export must carry the whole kitchen for an offline renderer: room, walls with openings, every unit with position, size and rotation, and the door/drawer layout | 19 Dec 19:38 | TESTED AND VERIFIED |
| REQ-025 | A tape measure (متر) between any two points or objects, essential to him | 19 Dec 19:42 | TESTED AND VERIFIED |
| REQ-026 | The marble slab is a model field, read by the plan, the elevations, the render, `scene.json` and the GLB | 19 Dec 19:50 | TESTED AND VERIFIED |
| REQ-027 | Handles in the GLB only if derivable from the front data without new input | 19 Dec 19:50 | TESTED AND VERIFIED |
| REQ-028 | Openings show their distance from BOTH ends of the wall at once; one number editable, the other derived; in the form, the plan and the elevation | 19 Dec 19:58 | TESTED AND VERIFIED |
| REQ-029 | Water, gas and electric points: kind, offset along the wall, height; in plan and elevation with both-end distances; into `scene.json` and the GLB | 19 Dec 20:11 | TESTED AND VERIFIED |
| REQ-030 | The per-wall drawing shows each unit's doors and drawers as set on that unit, because the fitter builds from it | 19 Dec 20:20 | TESTED AND VERIFIED (not yet released) |
| REQ-031 | Aluminium cutting list (قايمة التقطيع) from the design | 18 Dec, repeated | BLOCKED (waiting for his prompt) |
| REQ-032 | DXF export | README / his list | NOT STARTED |
| REQ-033 | Materials tab: colours and finishes | his list | NOT STARTED |
| REQ-034 | Every word he says is executed literally; nothing swapped for a substitute without asking him | 19 Dec 02:50, 03:03 | TESTED AND VERIFIED (rule) |
| REQ-035 | Do not restructure `src/core`, `src/model` or the UI shell | 19 Dec 15:53 | TESTED AND VERIFIED |
| REQ-036 | A 390×844 screenshot of everything that changed, each stage | 19 Dec 15:58 | TESTED AND VERIFIED |
| REQ-037 | A test added or updated first, then the code, for every change | 19 Dec 15:53 | IN PROGRESS |
| REQ-038 | All kitchens and bathrooms are aluminium: units, doors, windows. No wood, no edge banding | 19 Dec 15:53 | TESTED AND VERIFIED |
| REQ-039 | His dimensions: base 900 incl. an 80 plinth, ~50 between worktop and uppers, uppers 70 or 80 with flat bottoms, marble 3 cm for now | 18–19 Dec | TESTED AND VERIFIED |
| REQ-040 | A window is typed as sill height above the floor plus the window's own height | 19 Dec | TESTED AND VERIFIED |
| REQ-041 | The legend sits in a screen corner, never floating over the drawing | 18 Dec | TESTED AND VERIFIED |
| REQ-042 | Base and wall units look different in the plan | 18 Dec | TESTED AND VERIFIED |
| REQ-043 | A spacer «فاصل» as a unit in the palette, default width 2 cm, height and depth typed per appliance; behaves like any other unit on a wall, no fronts, no worktop; readable width label on the plan | 19 Dec 20:33 | TESTED AND VERIFIED |
| REQ-044 | Two points close together must not print their numbers over each other, and a point's number must not print over a door or window size | 19 Dec 20:31 | TESTED AND VERIFIED |
| REQ-046 | No two dimension labels may print over each other anywhere on the plan, including two labels from perpendicular walls meeting at an inner corner (the L room's «1200» and «1000») | 19 Dec 21:00 | TESTED AND VERIFIED |
| REQ-045 | The kitchen is a room inside a room: walls outside and walls inside, as in his reference render; the app models the outer room with its own dimensions and shows the space beyond the kitchen | 19 Dec 21:15 | NOT STARTED |
| REQ-047 | A wall with no room left must refuse the unit instead of placing it past the wall's end: nothing is created, the app says in Arabic which wall is full and what width he asked for («الحيطة دي مليانة، مفيش مكان لوحدة ٦٠٠»), and no OUT_OF_WALL is raised | 19 Dec 23:40 | TESTED AND VERIFIED |
| REQ-048 | What occupies a wall is measured on the units' footprints, corner units and neighbours included: the fill and a hand-placed unit use the same rule, so filling every wall of a room leaves a plan with no overlap and no overrun | 19 Dec 23:52 | TESTED AND VERIFIED |
| REQ-049 | A tall unit stands from the floor to 2100, so it needs the floor layer and the wall layer clear where it goes, and is refused when they are not | 19 Dec 23:52 | TESTED AND VERIFIED |
| REQ-050 | An island or a bar goes to the nearest clear spot to the middle of the room, and is refused when the room has none | 19 Dec 23:52 | TESTED AND VERIFIED |
| REQ-051 | Appliances added one at a time with their real dimensions: شفاط، حوض، تلاجة، غسالة، بوتاجاز كامل بالفرن — each with its own plan symbol, and every size editable | 20 Dec 02:05 | TESTED AND VERIFIED |
| REQ-052 | The 3D must not feel cramped: «كنت حاسس ان انا مزنوق في وسط المطبخ، الثري دي عايز يتظبط كمان شوية» | 20 Dec 02:06 | TESTED AND VERIFIED |
| REQ-053 | A refusal must name the actual obstruction and the actual number in his terms, and give him a way forward instead of a dead end | 20 Dec 13:46 | TESTED AND VERIFIED |
| REQ-054 | The door must be in the same place in every view: the plan, the elevation, the 3D and the PDF sheet must all agree with the project file | 20 Dec 14:02 | TESTED AND VERIFIED |
| REQ-055 | The water and gas marks must be small: «على حرف الغين وحرف الميم عامل لي علامة كبيرة جدا — عايزها صغيرة جدا... تبقى علامة قدامي إن في ده موقع حاجة» | 20 Dec 14:02 | TESTED AND VERIFIED |
| REQ-056 | The corner a neighbouring unit holds must read as taken from both sides: hatched ghost on the wall that does not own it, no dimensions, no second unit, no change to any total; and the wall-full message must name that unit | 20 Dec 14:05 | TESTED AND VERIFIED |
| REQ-057 | The hood must be placeable at height with its duct above it: «في حوار الشفاط، عملته كإنه جهاز ورفعته لفوق فكان في مشكلات بتقابلني» — an appliance is placed against the heights it occupies, and a duct box sits above the hood | 20 Dec 16:10 | TESTED AND VERIFIED |

---

## Detail per requirement

**REQ-001 — an installable app.** Code: `.github/workflows/build.yml` (Capacitor + signed APK), release tag
`latest`. Verified: APK asset rebuilt on every build; vc60 asset 3,152,239 bytes contains the same
`assets/public/assets/index-*.js` bundle the site serves; installs over the previous build with the same key.

**REQ-002 — test several times before sending.** Verified: a phone-sized Chrome end-to-end run
(`/downloads/e2e/e2e.mjs`) that draws a room, places units, measures, exports all six files and imports his own
kitchen. Last run against the live site on vc60: 0 problems, 0 page errors.

**REQ-003 / REQ-012 / REQ-035 — keep the shell, never fake a function.** Verified: same six tabs and layout;
`src/core`, `src/model` unchanged in shape; the Materials tab is a labelled placeholder and was never a
working feature; no feature removed.

**REQ-004 / REQ-005 / REQ-008 / REQ-009 / REQ-010 / REQ-011.** Verified by `test/logic.test.ts`,
`test/room-units.test.ts`, `test/elevation.test.ts`, `test/pdf.test.ts`, and the end-to-end run at 390×844 (REQ-036).

**REQ-006 — per-unit front details.** Done: door type per leaf (`doorType`, `leafTypes`), leaf count (`leaves`,
`doors`), leaf widths (`leafWidths`), drawers (`drawers`, `drawerHeights`) and the drawer band's side
(`drawerAt: 'top' | 'bottom'`). Missing: a UI to set an individual drawer's height and position; today those
are model fields with no editor. Tests: `test/fronts.test.ts`, `test/fronts2.test.ts`.

**REQ-007 — corner units at different angles.** Done: the 135° pentagon corner and the L corner with two hinged
leaves, in 90° room corners. Anything else is reported as `BAD_CORNER_UNIT` instead of being drawn wrong.
Tests: `test/l-corner.test.ts`. Gap: angles other than 90°/135° are not modelled.

**REQ-013 — tablet.** Implemented: a wide layout (`useWide`, the side-by-side elevation stage). Not verified:
no run has been made at tablet size. This is the honest gap.

**REQ-016 — fill rules.** `src/model/templates.ts` (`freeIntervals`, `fillWall`, `wallLeftover`),
`src/model/commands.ts` (`addSeparator`, `setSettings`). Settings: `windowClearance`, `minUnitWidth`
(default 200 mm per his later correction). Tests: `test/templates.test.ts`, `test/separator.test.ts`,
`test/fixture.test.ts` (his own kitchen fills with no doorway fault).

**REQ-017 — labels never overlap.** `test/dim-labels.test.ts` (no two label boxes intersect, no wall badge in a
label's box) and the staggered rows in `src/render2d/planSvg.ts` / `elevationSvg.ts`.

**REQ-018 — the numeral 1.** Done: every measurement uses a monospaced face with Western digits, `direction="ltr"`
in the drawings and the PDF. Gap: no user-facing setting to switch numeral systems (his spec asks for one).

**REQ-019 — fronts and finishes.** Fronts are done and are now the single source for the drawing, `scene.json`
and the GLB. Still missing: frame colour, panel finish, wall/floor/ceiling finishes, room kind, partitions,
hanging units.

**REQ-024 — the complete export.** `src/render3d/sceneExport.ts` (`format: kcad-scene`, version 1) and
`src/render3d/glb.ts`. Tests: `test/scene-export.test.ts`, `test/scene3d.test.ts`. Live run on vc60:
his own kitchen exported a 24.1 KB `scene.json` and a 144.3 KB GLB.

**REQ-025 — the tape.** `src/core/measure.ts`, the tape button in the plan, and the same reading shown in the
3D tab. Tests: `test/measure.test.ts`. Live run: 4100 mm across the room, 900 mm across the walkway.

**REQ-026 / REQ-027 — worktop and handles.** `src/core/worktop.ts` (`DEFAULT_WORKTOP` 30 mm, 20 mm front
overhang), `setWorktopThickness`, the room tab field «سمك الرخام (مم)». Slabs in the plan (dashed), the
elevation (band at model thickness), the 3D, `scene.json` and the GLB; bar handles derived per front.
Tests: `test/worktop.test.ts`. Live run: 6 slabs and 20 handle nodes on his own kitchen.

**REQ-028 — both ends for openings.** `openingEnds` in `src/core/openings.ts`; the form readout, the plan's two
anchored dimension lines (one band per opening), the elevation's pair above the ceiling. Tests:
`test/openings-ends.test.ts`.

**REQ-029 — points.** `src/core/points.ts`, `addPoint` / `updatePoint` / `removePoint`, the room tab section,
plan markers with both distances, elevation markers at their height, `points` in `scene.json`, a solid per
point in the GLB. Tests: `test/points.test.ts`. Live run on vc60: three points, counts.points 3.

**REQ-030 — the wall the fitter builds from.** The elevation now reads `frontsOf(u)` — the same list
`scene.json` and the GLB carry — instead of computing its own layout; the default layout reproduces a drawer
band with doors above or below it. Tests: `test/elevation.test.ts` (a unit's edited fronts appear in the
drawing exactly as exported) plus the whole suite at 165 passing. Status: proven in the working copy, not yet
released to him (waiting for go-ahead).

**REQ-034 / REQ-037 — literal execution, tests with the change.** Recorded as working rules in
`MASTER_PROJECT_MEMORY.md`. Where a change of mine needed a new default (the door + drawer band layout in
`fronts2.ts`), it is recorded in the changelog and in APPROVED DECISIONS rather than silently applied.

**REQ-039 / REQ-040 / REQ-041 / REQ-042.** `STD` in `src/ui/logic.ts` (900 base, 380 wall depth, 800 wall
height at 1440), the sill + height fields in the opening card, `plan-legend` fixed inside the drawing, and the
`unit` / `wallu` styles that make base and upper units differ.

---

**REQ-043 — the spacer.** Palette entry «فاصل» (`CatalogueKey 'spacer'`, `CATALOGUE` in `src/ui/logic.ts`),
created by `newUnit` as a 20 mm straight unit on the wall with `panel: true`; its depth and height are its own
numbers, edited like any other unit's. No fronts (`defaultFronts` returns nothing for a panel), no worktop slab
(`carriesWorktop` excludes panels). The plan draws it as a solid filler with its true width on a leader
(`data-kind="spacer-width"` / `spacer-leader`), so 20 mm is readable; the dimension chain counts it because
`unitSpans` includes it; the elevation draws it as a panel with its width; `scene.json` and the GLB carry it as
a unit. Tests: `test/spacer.test.ts` (8 tests). **Open question for him:** main's relay said "default width is
2 cm" and then "default width 200 mm". Those are different pieces. The code uses 20 mm, because 2 cm was
stated twice and it is the trade's spacer; the width is editable, so a 200 mm spacer is one tap away. He must
confirm which one he means.

**REQ-044 — the point labels.** `src/render2d/labelPlace.ts` (`labelBox`, `boxesOverlap`, `clearOf`); the plan
steps each point's numbers further into the room until they clear what is already there, the elevation steps
them up until they clear an opening's size and the points placed before them. Tests:
`test/point-labels.test.ts` (three points 20 mm apart keep three separate numbers in plan and elevation; a
point beside a door does not print over its size).

**REQ-045 — the room shell.** His words, as relayed: in his reference render the kitchen is a room inside a
room, walls outside and walls inside; he wants that modelled, not a sealed box. Not started: nothing of it is
built and no behaviour has changed for it. What it will need, and what it touches:
- A `Project.roomShell` (its own length, width, height, wall thickness) drawn around the kitchen room. The
  kitchen room stays the model it is today; the shell is context and is never filled with units.
- The plan gains an outer outline and its own dimensions; the elevations keep showing the kitchen walls exactly
  as they do now, because the fitter builds from those.
- `scene.json` and the GLB gain the outer walls and floor, so a render sees space beyond the kitchen instead of
  a box closing at the last cabinet. `formatVersion` must move from 1 to 2 for that, with a note here.
- Risk to what already passes: the plan's pad and label placement (it has to make room for a second outline),
  and any test that counts polygons or dimension labels on the plan. The unit, check, fill and elevation code
  does not need to change, because the shell carries no units.
- Build order: after the L-room label work (shipped tonight) and the two geometry fixes; before the cutting
  list only if he wants the outer room in the render before he sells the design. He draws tonight without it.

**REQ-046 — label collisions at an inner corner.** `src/render2d/planSvg.ts`: every dimension label is placed
against the ones already taken (in drawing millimetres, using the same arithmetic the drawing uses to position
it), and steps out a row until it is clear; the overall length steps further out. The wall badge and the opening
bands claim their space first. Tests: `test/dim-collisions.test.ts` (L room with and without units at screen
and export font scales, a U room, and a plain rectangle that must still print every segment once). Measured on
the live build the way the panel measured it: 12 labels, 0 overlaps at 1280×720 and at 390×844.

## Was a 2 cm gap between appliances and units already recorded?

No. Checked on 19 Dec 20:32, before this build:
- `REQUIREMENTS_REGISTRY.md` before REQ-043: no entry about a gap between an appliance and the units beside it.
- `README.md`: the only related line is the 20 mm separator panel, `addSeparator(unitId, side, panelId, 20)`,
  which stands a panel beside an appliance by hand from the unit editor — built in build 57, tested in
  `test/separator.test.ts`. That is a panel you add, not a gap the app keeps, and it is not in the palette.
- His messages: his full spec of 19 Dec 15:53 was searched for فاصل / مسافة / 2 سم / 20 / سنتيمتر / جهاز — no
  appliance gap requirement in it. The same search over his app-chat messages found nothing.
- `/memory`: nothing about an appliance gap.
So it was never registered as a requirement, and the nearest thing built was a manual separator panel. It was
missed because his 15:53 spec never mentioned it and nothing else recorded it. That is the gap the registry now
exists to catch.

## Unverified — evidence missing, do not treat as requirements

- Voice notes he sent on 18–19 Dec about his own standards. The only record is the build desk's read-back in
  the app chat, which he did not correct. The numbers themselves are in REQ-039 and in `STD`, but his exact
  words are not recorded here.
- The 3D phase spec sent at 16:01 on 19 Dec. It is queued behind Part B and was not applied; only its first
  pages were captured. It is not registered as a requirement until the full text is recovered.
- Any requirement stated only in a video or an image he sent, with no text I can quote.

**REQ-047 — a full wall refuses, it does not overflow.** His words, relayed 19 Dec 23:40: when the wall has no
free interval wide enough, do not create the unit at all; the app tells him plainly in Arabic that the wall is
full, naming the wall, «الحيطة دي مليانة، مفيش مكان لوحدة ٦٠٠». Refusing is what he chose over moving the unit to
another wall: a unit appearing on a wall he did not pick is the worse surprise.

Code: `src/ui/logic.ts` — `firstFreeSpot` now returns `null` when no interval fits. It used to return the wall
end, which is exactly how a unit landed at `along = 3600` on a 3600 mm wall after «املا الحيطة دي» and each
further palette unit landed 600 mm past the previous one (the four OUT_OF_WALL errors on the L room, wall 6).
`newUnit` returns `null` instead of a unit; `cornerFits` refuses a corner whose legs do not fit the two walls it
stands on; `catalogueWidth` supplies the width the message names. `src/ui/App.tsx` `add()` shows
`t.wallFull` / `t.wallFullCorner` and creates nothing. The upper and floor layers are separate: a wall filled on
the floor layer still accepts an upper unit.

Verified at build 64: 189 unit tests, 0 fail, four of them new — a full wall refuses on the floor layer and again
on the upper layer once that is full, a wall with exactly 600 mm left still accepts the 600 mm unit, a 900 mm leg
on a 700 mm wall is refused, and the refusal text in both languages. `/downloads/e2e/fullwall.mjs` CLEAN at
390×844 and 1280×720: a 3000 mm wall filled to five units, then «قاعدة» tapped — 5 units before and after, the
message «الحيطة 1 مليانة، مفيش مكان لوحدة 600 مم. اختار حيطة تانية.», 0 issues in the checks list, 0 OUT_OF_WALL
lines, a wall unit on the empty upper layer still accepted, and undo removes exactly that one. The same L-room
walk that produced four «بيعدّي نهاية الحيطة 6» errors and 31 issues on the live build 63 gives 0 and 27 on
build 64 — the four past-end errors are gone and nothing else changed.

**REQ-048 — one occupancy rule for the fill and for placement.** His words, relayed 19 Dec 23:52: «حدث التطبيق
وراجعه كتير لغايه م المشاكل تخلص خالص» — update the app and review it until the problems are finished completely.
The bar is zero issues on a full walk, not a lower count.

Cause: the fill measured a wall by the units' spans, so on an L room it ran every wall to its end and two
perpendicular runs met in the same 600 mm corner square — 15 overlaps from the fill alone, plus the wall-6
`RUN_OVERRUN` (5400 of 3600) once a corner unit was added on top. A hand-placed unit had the same blind spot: it
was placed at `along = 0` where only the corner was left.

Code: `src/core/units.ts` `wallStripSpans` measures what stands in the strip a wall's own units would occupy
(0..strip from the face, between the layer's two heights) on the units' footprints, clipped with
`clipPolygonToBox`. Both the fill (`freeIntervals`) and placement (`usedSpans`, `firstFreeSpot`, `newUnitOr`) use
it, so they cannot disagree. A corner unit's two legs count on both walls; a unit that reaches round a corner
takes that piece of the neighbouring wall; the fill stops short of it and adds a filler for what is left.

Verified at build 65: 196 tests, 0 fail. New tests fill every wall of the rect, L and U rooms and assert zero
issues; assert that a hand-placed unit is refused where only the corner is left; and keep the corner-unit rules
from REQ-047. The browser walk that showed 31 issues on build 63 and 27 on build 64 (`/downloads/e2e/lwalk.mjs`)
shows 0 at build 65, with no `RUN_OVERRUN` line at all.

**REQ-049 — a tall unit needs both layers clear.** Code: `src/ui/logic.ts` `firstFreeSpotBoth`. Verified: on a
filled wall the tall unit is refused as `wall-full`; on an empty wall it is placed and overlaps nothing (test).

**REQ-050 — a free-standing unit stands clear.** Code: `src/ui/logic.ts` `freeSpotForFreeUnit`: the room's centre
if it is clear, otherwise the nearest clear spot on a 100 mm grid, with the footprint inside the room and clear of
every unit. Refused with `no-room-middle` when there is none, and the app says so in Arabic. Verified: an island
added to a fully filled 4100×3600 room lands clear with no issue; a 1200×1200 room refuses it and creates nothing
(tests), and the browser walk's island is placed with 0 issues.

**REQ-051 — the appliances, one at a time, with real sizes.** His words, 2:05am: «انا عايزك تضيف شفاط، لازم يبقى
في شفاط وحوض» and «عايزك تضيف واحدة واحدة للاجهزة», then his own list: a hood, a sink, a fridge, a washing
machine, and a full cooker with its oven, «اعدل في مقاساتها». Code: `src/ui/logic.ts` `APPLIANCES` and the
`hood/sink/fridge/washer/cooker` cases of `newUnitOr`; `applianceKind` on the unit; the plan symbol in
`src/render2d/planSvg.ts`. Sizes: hood 600x500x600 at elevation 1500 (600 clear over the hob); sink 600x600x900;
fridge 700x700x1800; washer 600x600x850; cooker 600x600x850. The fridge stands above the upper run, so it needs
the wall layer clear and is refused where it is not. Verified: unit test asserting every width, depth, height and
elevation and the plan symbol for each; browser test adding hood, sink and cooker and finding the three symbols;
the separator «فاصل» buttons still work on any appliance.

**REQ-052 — the 3D is not cramped.** His words, 2:06am: «كنت حاسس ان انا مزنوق في وسط المطبخ». Three real
causes, all fixed: (1) the camera kept a fixed vertical field of view of 55 degrees, which on a phone held upright
leaves about 28 degrees across, so the room read as a slot - the horizontal field is now held at 70 degrees, so a
phone frames the room like a tablet; (2) «مستوى العين» stood him 35 cm from a corner - now 70 cm; (3) the walls
were solid boxes, so any wall between the camera and the kitchen filled the frame - a wall the camera is outside
of is now dropped, which is what makes the corner view a dollhouse you can see into. The 3D tab also gives the
view 58% of the screen instead of 44%. Verified: screenshots at 390x844 of the corner and eye presets (canvas 488
px tall, kitchen visible), and the browser test asserts the canvas height.

**REQ-053 — refusals that can be acted on.** His screenshots, 13:46: «الركنة على الحيطة 3 مش فاضية، في وحدة واحدة
900 مم من الركن» and «الحيطة 2 مليانة، مفيش مكان لوحدة 600 مم. اختار حيطة تانية» - a number he cannot see and a
dead end. Now the refusal names the unit that is in the way and where it starts, says how much of the wall is
taken and by how many units, and carries a «هاتني عليها» button that selects that unit so he can remove or narrow
it. Code: `Refusal` in `src/ui/logic.ts` carries `blocker`, `widest`, `used`, `available`, `count`; `UnitsTab`
composes the message and renders the jump button. Verified: unit test on the message text in both languages, and a
browser test on a 3000 mm wall: «الحيطة 1 مليانة: 5 وحدة واخدين 3000 مم من 3000 مم. أوسع وحدة عليها «حوض» بعرض 600
مم...» with «هاتني عليها: حوض» selecting that unit, and the corner refusal naming «حوض» and the 600 mm it holds.

**REQ-054 — the door in the same place in every view.** His words: «في الصورة 3 دي شايف شكل الباب فين، وفي الصورة
التانية شوف شكل الباب فين — الباب هنا على اليمين والباب هنا على الشمال». Cause: the elevation was drawn in wall
coordinates with along=0 on the LEFT, which is the view from outside the wall, through it. An elevation is what he
sees standing in the room, where along=0 is on his RIGHT. So every elevation was mirrored against the plan and the
3D. Fix: `src/render2d/elevationSvg.ts` mirrors the drawing inside the svg and flips each text element back about
its own anchor, so words and numbers stay upright. Verified on his own export
(`test/fixtures/user-kitchen-2400x2100.kcad.json`, door on wall 4 at 0..800): the rendered elevation now puts the
door on the right with «1300», «2800», «2100», «800 × 2100», «سفلي» and «علوي» all reading correctly, and the plan
and the 3D were unchanged because they already agreed with the file.

**REQ-055 — small point marks.** His words: «على حرف الغين وحرف الميم عامل لي علامة كبيرة جدا — عايزها صغيرة جدا،
حاجة صغيرة كده نعلم بيها بس». The water/gas/electric mark was a badge 110 mm across on the plan and 70 mm in the
elevation; it is now a 34 mm dot on the plan and a 30 mm dot in the elevation, with the number beside it carrying
the reading. Code: `src/render2d/planSvg.ts`, `src/render2d/elevationSvg.ts`. Verified: rendered from his export
and inspected, the plan shows two small dots instead of two badges.

**REQ-056 — the corner reads as taken from both sides.** Main's instruction, 14:02: show the occupied corner on the
neighbouring wall as a ghost, hatched, no dimensions, the name staying on the wall that owns the unit, without
duplicating the unit or moving any total; the rule stays as it is. Code: `src/render2d/planSvg.ts` draws a
`corner-ghost` polygon (light hatch, dashed outline) wherever a straight unit on an adjacent wall stands inside
this wall's strip, using the same footprint geometry the fill uses. `occupancy` in `src/ui/logic.ts` now reports
the corner taker and the largest free gap, and the refusal names it: «الحيطة 2 مليانة: 1500 مم وحدات عليها، و600 مم
واخدها «قاعدة» اللي على الحيطة 3 (الركنة) = 2100 مم. أكبر فاضي 0 مم والوحدة 600 مم…» with «هاتني عليها».
Verified: unit test on his own export — adding a 600 unit on wall 2 is refused, `available` 2100, and the refusal
carries a corner taker; a test asserting the ghost is drawn on the neighbouring wall while the project keeps one
unit and the run totals stay at 600; rendered his plan and inspected it: three corners show light hatching with
the owning unit's name still readable underneath, and no dimensions were added.

**REQ-057 — the hood at height, with its duct.** His words: «في حوار الشفاط، عملته كإنه جهاز ورفعته لفوق فكان في
مشكلات بتقابلني», and main's note that the two 600-deep uppers on his wall 1 are the hood and its duct, not a
mistake. Cause: an appliance was placed against a whole layer (everything from 1000 up, or the whole floor), so a
hood at 1500 fought the base run and a duct at 2100 fought the uppers. Fix: `firstFreeSpotZ` in
`src/ui/logic.ts` measures the wall between the two heights the appliance actually occupies, so a hood at
1500..2100 clears a base run at 0..900 and a duct at 2100..2700 clears uppers at 1440..2240. A «دكت الشفاط»
palette item was added (600 x 300 x 600 at 2100) so the hood and its duct are two real units that stack.
Verified: two tests — hood then duct on the same wall, both created at the same position, no overlap, elevations
1500 and 2100; and a hood at 1500 accepted over a filled base run.

**REQ-058 — the appliances read as appliances in the palette.** His words: «أنا عايز صورة جهاز محطوطة، يبقى أنا
أبص ألاقي غسالة ألاقي تلاجة ألاقي بوتاجاز». Each appliance button now carries a small drawing of itself: a drum for
the washing machine, a two-door body for the fridge, four burners and an oven line for the cooker, a canopy for the
hood, a duct, and a basin with a tap for the sink. Code: `ApplianceGlyph` in `src/ui/App.tsx`.

### REQ-059 — no dimension line may be drawn through a dimension number
- Wording (owner, 20 Dec 16:10, relayed from Claude's finding): the number that measures a wall or a segment must read cleanly; a line of its own dimension (the dimension line, an end tick, or a leader) must never cross its digits.
- Date: 20 Dec 2026
- Status: TESTED AND VERIFIED
- Code: `src/render2d/planSvg.ts` — `DIM_LABEL_LIFT` (92 mm), the number drawn with `dominant-baseline="central"` so its body is centred on the anchor that `labelBox` already models as centred, `labelCentre()` using the same constant, and a stepped-out number's leader stopping at the number's near edge instead of its centre.
- Verification: `test/dim-labels.test.ts` — "no dimension number is struck through by a line of its own dimension" parses the `<g class="dim">` groups the drawing actually emits (sample kitchen + a four-wall chain room) and asserts no line crosses a number's box. It failed before the fix on the sample kitchen's leader into «100», and passes after. 207 tests pass, `tsc` clean.
- Why it happened: the placement model (`labelBox`, and the older dim-label tests) assumed the number is centred on its anchor while the drawing put the anchor on the text's baseline, so the model and the drawing disagreed.

### REQ-060 — the wall report must measure a wall the way placement measures it
- Wording (owner, 20 Dec 16:10, from Claude's finding, kept as the owner's instruction): the app's own report and its own drawing must not disagree. If a wall is refused because a neighbouring unit reaches round the corner, the report must not call that piece free.
- Date: 20 Dec 2026
- Status: TESTED AND VERIFIED
- Code: `src/core/checks.ts` — `runReports` counts each wall's own units on their nominal spans (so an overrun still shows) and adds any part of the layer's strip that other units' footprints cover, merged so one corner is counted once. The z band and strip come from `src/core/standards.ts` (`STD`), which moved out of the UI so the checks and the placement use the same numbers.
- Verification: `test/checks.test.ts` — "his kitchen: the wall report counts the corner the neighbouring unit holds" (wall 1 2400/2400, wall 2 2100/2100 with 0 free, wall 3 800 free, matching the fill's refusal) and "clear the units that hold the corner and the same wall reports its space back" (1500 used, 600 free). Proved before the fix: wall 2 printed used 1500 / free 600 while the fill refused a unit there. 209 tests pass, `tsc` clean.

### REQ-061 — a neighbouring door blocks what it really takes, not a fixed 400 mm
- Wording (owner, 20 Dec 16:10, from Claude's finding): a door that swings into the room must block the part of the neighbouring wall's strip that its swing sweeps, not a fixed bite.
- Date: 20 Dec 2026
- Status: TESTED AND VERIFIED
- Code: `src/model/templates.ts` — `freeIntervals` blocks, for a door on another wall, its doorway (the same 100 mm zone the checks use, whichever way the leaf swings) and, when it swings inward, the part of `doorSwingPolygon` that lands in this wall's strip. The fixed `DOOR_ZONE = 400` is gone.
- Verification: `test/door-swing.test.ts` — three cases: a door hard against the corner leaves the run stopping 900 mm short (a 400 mm bite let a unit stand in the leaf's way); a door 800 mm along its wall no longer wastes the corner, with a unit placed inside 400 mm of it and no swing fault; an outward-swinging door still blocks its doorway. 212 tests pass, `tsc` clean.

### REQ-062 — every wall that is occupied gets a report line, and a length is counted once
- Wording (owner, 20 Dec 16:52, panel rule): a defect a model proves must be fixed, and the app's report must not hide an occupied wall or count the same length twice. Both were proved from the code by ChatGPT in panel round 1.
- Date: 20 Dec 2026
- Status: TESTED AND VERIFIED
- Code: `src/core/checks.ts` — `runReports` adds a unit to a wall's report when its footprint occupies that wall's strip (so a wall held only by a neighbouring unit is reported), and counts the wall's own lengths as a union instead of a sum (so two overlapping units are not counted twice).
- Verification: `test/checks.test.ts` — "a wall occupied only by a neighbouring unit still gets a report line" (one 600 base at the corner makes wall 4 report used 600, free 3000, where before the wall was missing) and "overlapping units on one wall are counted once in the report" (0..600 and 500..1000 report 1000, not 1100). Proved before the fix with the same two cases. 214 tests pass, `tsc` clean.

### REQ-063 — every number on the drawing claims its space, and an opening's numbers are no exception
- Wording (owner, 20 Dec 16:52, panel rule): a defect a model proves gets fixed. ChatGPT proved two on the drawing file in panel round 1: a chain number that found no clear row after five attempts was drawn anyway on top of another number, and an opening's two end numbers were drawn without being registered against the other numbers at all.
- Date: 20 Dec 2026
- Status: TESTED AND VERIFIED
- Code: `src/render2d/planSvg.ts` — `clearRow` now steps out up to twelve rows before it gives up; the opening end numbers go through the same registration, stepping their band out until clear.
- Verification: `test/dim-labels.test.ts` — "an opening end number never lands on another number" (a 3000 wall with four base units, a door at 200 and a window at 1600: every emitted number box is disjoint from every other). 216 tests pass, `tsc` clean.

### REQ-064 — the sink fills the gap it is given, and a door cuts only what is on the wall
- Wording (owner, 20 Dec 16:52, panel rule): a defect a model proves gets fixed. DeepSeek proved two in panel round 1; a third it offered was disproved and is recorded as such.
- Date: 20 Dec 2026
- Status: TESTED AND VERIFIED
- Code: `src/model/templates.ts` — `fillWallWithSink` centres the sink only when both ends can take a real unit; if the spare is smaller than one unit the sink widens to fill the gap, and if it takes only one unit the sink goes flush. `src/core/checks.ts` — `runReports` subtracts only the part of a door that lies on the wall.
- Verification: `test/sink-fit.test.ts` — a 950 mm gap now takes a 950 mm sink with no 25 mm fillers (proved before the fix: two 25 mm fillers). `test/checks.test.ts` — "a door past the wall end cuts only the part that is on the wall" (a 1200 door at 3800 on a 4100 wall cuts 300, not 1200). 218 tests pass, `tsc` clean.
- Disproved: DeepSeek's third claim, that DOOR_BLOCKED misses a unit whose elevation equals the door head. The check skips a unit whose bottom is at or above the head, which is correct because such a unit does not overlap the leaf, and a door in this app has sill 0, so the mirror case cannot arise.

### REQ-065 — the 3D view re-frames when the kitchen moves, and keeps its meshes between updates
- Wording (owner, 20 Dec 17:22, panel rule): a defect a model proves gets fixed. ChatGPT proved two in the 3D view in panel round 1.
- Date: 20 Dec 2026
- Status: TESTED AND VERIFIED (see the limit below)
- Code: `src/ui/ThreeView.tsx` — the camera framing effect now depends on `layoutKey` (`framingKey` in `src/render3d/keys.ts`, a signature of every unit and corner position), so moving the kitchen inside an unchanged room re-frames the camera, and an edit that does not move it leaves the camera where he put it. The mesh clean-up now skips `sceneKeepIds` (corner extrusions and marble slabs), which it used to dispose and rebuild on every update, including a plain selection change.
- Verification: `test/three-keys.test.ts` — "the 3D camera re-frames when a unit moves, and only then" (moving a unit changes the key; an unchanged project gives the same key) and "the 3D scene keeps its corner extrusions and marble slabs out of the clean-up" (every polygon id and every worktop key is kept). 220 tests pass, `tsc` clean.
- Limit, stated plainly: the effect itself cannot run in the test environment (no WebGL, no DOM), so what is proved is the key the effect depends on and the keep-set the clean-up uses. The 3D view is verified in a real browser by the e2e harness (canvas present, tape reading, no page errors).

### REQ-066 — a real intersection between two units is reported, however small
- Wording (owner, 20 Dec 17:41, panel rule): a defect a model proves gets fixed. Groq proved this one in panel round 2.
- Date: 20 Dec 2026
- Status: TESTED AND VERIFIED
- Code: `src/core/checks.ts` — the unit-vs-unit loop skips a pair only when their heights meet by no more than `TOL.overlap` (0.5 mm). It used a magic 1 mm, so a real 0.8 mm intersection passed validation while the rest of the engine called 0.5 mm the tolerance.
- Verification: `test/checks.test.ts` — "a sub-millimetre intersection between two units is still an overlap" (a unit starting at 849.2 under an 850 unit reports UNIT_OVERLAP; one starting at 849.8 does not). Proved before the fix: 0.8 mm reported nothing. 221 tests pass, `tsc` clean.

### REQ-067 — two-tone cabinetry: the base run and the upper run can wear different finishes
- Wording (owner, 20 Dec 17:41, from his reference images): dark base units and light uppers in the same kitchen. He must be able to set the base run and the upper run to different fronts and colours and see it in the elevations and the 3D. The plan stays schematic; colour there fights the dimension lines.
- Date: 20 Dec 2026
- Status: TESTED AND VERIFIED
- Code: `src/core/finish.ts` is the one reader (`finishesOf`, `finishFor`, `colourHex`, `DEFAULT_FINISHES`, `FINISH_PRESETS`); `Project.finishes` holds the two; `setFinish` in `src/model/commands.ts`; the UI card in `src/ui/App.tsx` (colour picker, name, panel/glass per run); the readers are `src/render2d/elevationSvg.ts`, `src/ui/ThreeView.tsx` and `src/render3d/glb.ts`, which used to hold the same brown and off-white as hardcoded constants in five places.
- Verification: `test/finish.test.ts` — a project with no finishes wears exactly today's colours; an old project file opens with the defaults and migrates unchanged; the two runs set independently and both colours appear in the elevation SVG; `colourHex` converts and falls back. 225 tests pass, `tsc` clean. Seen in the browser on a local build: navy base run and wood uppers in the elevations and in the 3D, with the legend swatches matching.

### REQ-068 — a run can end in a curve, and the worktop follows it
- Wording (owner, 20 Dec 17:41, from his reference images): cabinetry that finishes on a radius instead of a square corner. The radius is on the end of the unit and the worktop follows it. Square is the default (0), 100 and 150 are presets, and any number is allowed up to half the unit's width.
- Date: 20 Dec 2026
- Status: TESTED AND VERIFIED
- Code: `UnitEndRadius {start?, end?}` on a straight unit (`src/core/types.ts`); `radiusOf` and the rounded branch of `unitFootprint` in `src/core/units.ts`, which walks the outline once — wall face, up the end, round the arc in 8 segments, across the front, round the start arc — and takes a `grow` for the worktop overhang; `slabFor` in `src/core/worktop.ts` grows the curved slab along the same outline; `endRadiusOf`, `frontSpan` and `frontLeft` in `src/core/fronts2.ts` keep the doors and drawers on the flat face; `buildScene` in `src/render3d/scene.ts` emits a polygon instead of a box when a unit has a radius, and `src/render3d/glb.ts` extrudes the same outline; `src/render2d/elevationSvg.ts` draws the receding end band and labels it R…, and stops the marble band at the tangent; the radius fields and the 0/100/150 buttons are in `src/ui/App.tsx`.
- Verification: `test/curve.test.ts` — "a rounded end cuts the corner and nothing else" (the outline loses 4829 mm², the quarter circle, within 5%), "a rounded end changes no wall number" (the reports are identical to the square unit), "a rounded end is a polygon in the 3D and a curved slab on top", "the radius is capped at half the width", "the doors stop where the curve begins" (a 600 unit with a 150 end radius has a 446 mm opening and its fronts end at 450), "the elevation shows the curved end" (a `data-kind="curve"` band and R150). `test/square-pin.test.ts` — the square case is byte-identical: his own 20-unit export and the sample kitchen give the same unit outlines (2 dp), the same wall report string and the same worktop slab string as `test/fixtures/square-baseline.json`, recorded from the code before this change. 233 tests pass, `tsc` clean.
- Limit, stated plainly: the arc is approximated by 8 segments, so a 150 radius is a 149.96 mm radius in the outline (0.04 mm short, far under the 0.5 mm tolerance). The curve is a plan feature: a curved door front is not built, the leaves stay flat and stop at the tangent.

### REQ-069 — a wall is called by the number the file gives it, and the sheet shows where its distances start
- Wording (owner, 20 Dec 18:11): the plan labelled walls 1..4 while the file and the code use 0..3, so the wall the drawing called 3 was data wall 2 and the wall it called 4 was the one with the door; a design desk read his «حيطة ٣» from the drawing as the wall the app calls 4 and put cabinets across the door. Every number the app shows must be the file's number, and the plan must show the corner each wall's along is measured from.
- Date: 20 Dec 2026
- Status: TESTED AND VERIFIED
- Code: the `+ 1` that shifted a wall number for display is gone from `src/ui/App.tsx` (wall pickers, elevation captions, the unit panel, the catalogue header, the leftover line, the SVG file names), `src/core/checks.ts` (the `wall` value every issue message prints), `src/render2d/planSvg.ts` (the wall badge) and `src/export/sheet.ts` (the PDF heading). The start-corner mark is drawn in `src/render2d/planSvg.ts` at each wall's start vertex, `data-kind="wall-start"`.
- Verification: `test/curve.test.ts` — "the plan numbers walls as the file does, and marks where each wall starts" (four walls, a `data-wall` for each of 0..3, four `wall-start` marks, and no wall labelled 4 in a four-wall room). `test/free-units.test.ts` — the island-past-two-walls test now expects the file's numbers, [0, 3], and passes. 234 tests pass, `tsc` clean. Seen on his own file: the plan badges read 0 at the top, 1 on the right, 2 at the bottom, 3 on the left, with a 0 mark at each wall's start corner.

### REQ-070 — a door sits proud of its carcass, and a render defect can be read from a file
- Wording (owner, 20 Dec 21:32 and 21:38): the cabinet fronts render black while the carcass and the worktop do not; find out which layer is wrong and fix it. A diagnostic must reach the repo as a text/JSON file fetched from the repo, not read through a browser log viewer.
- Date: 20 Dec 2026
- Status: IMPLEMENTED — NOT YET VERIFIED (the render that proves it is the next run)
- Code: `Builder.build_units` in `render/render_scene.py` builds a panel front at `depth..depth + 20` (it was `depth - 20..depth`, inside a carcass prism that already spans `0..depth`); `Builder._front_diag` records the per-front facts and `render_views` writes them into `<name>_render.json` under `front_diag`.
- Verification so far: `render/test_geometry.py` — 20 tests pass. A stand-in-bpy build of his own scene reports 28 front prisms, each with exactly one material slot and the right one (`cab-floor` 12, `cab-wall` 10, `appliance` 6), so the material assignment is not the fault and the geometry is: before this change `front_b` was [580, 600] against `carcass_max_b` 600, i.e. coplanar with the carcass face; after it, [600, 620]. The colour proof is the next render.
- Limit: the glass-front branch of the same loop still places its panes and its aluminium frame at `depth-14..depth` and `depth-20..depth`; his file has no glass fronts so it is untouched for now, and it must move with the panel fronts before any kitchen uses glass.

### REQ-071: design takeoff for aluminium kitchen fronts and separators
- Wording/date: 20 Dec 2026, add the requested app extras. Per the owner's 18 Dec instruction no wood-panel schedule, and aluminium fabrication rules will come separately. Offer model dimensions and nominal outside perimeters only, labelled as design information.
- Status: TESTED AND VERIFIED (web build and simulated Capacitor bridge).
- Code: `src/core/takeoff.ts`, `DesignTakeoffView` in `src/ui/App.tsx`. Reads front dimensions and exact separator dimensions from the model. Glazed fronts report their outside size, not the glass infill size. Chamfered corner fronts without a measured model surface are reported as omitted; L-fold leaves use `cornerFronts`.
- Verification: `test/takeoff.test.ts`, seven checks alongside the existing suite. On the owner's project at 390 px: 27 rows and 50,644 mm nominal exterior perimeter; export works in the browser and reaches both Capacitor bridge calls in simulation. Dimensions and export are marked as non-fabrication.

### REQ-072: real materials tab for base and upper finish colours
- Wording/date: 20 Dec 2026, replace the empty materials tab with working settings.
- Status: TESTED AND VERIFIED (web build).
- Code: `MaterialsTab` in `src/ui/App.tsx`, using `DEFAULT_FINISHES`, `finishesOf` and `setFinish`. The tab uses the brown and off-white already in the project, plus custom name and colour. It leaves the door type and the existing room finish controls intact.
- Verification: 390 px production browser smoke test on the owner's project: applying the off-white preset to the base leaves the upper unchanged and survives reload, with no browser exceptions. Existing finish tests still pass.
- Build 84 check (20 Dec): the custom picker reads “اختار لون” with a swatch and the name field reads “اسم اللون”. Both sections have their own heading and border. Seen in screenshots of both sections at 390 px; project persistence smoke test and all 242 model tests passed.

### REQ-073: appliances and cabinet leaves recognizable in plan
- Wording/date: 20 Dec 2026 handset feedback after 1.0.109. The appliance squares measure correctly but do not identify the appliance, and a one- or two-leaf cabinet needs to look different at plan scale. Consult how kitchen design tools draw them. Do not change dimensions.
- Status: TESTED AND VERIFIED (model, web layout and export).
- Code: `src/render2d/unitSymbols.ts` and the symbol/front passes in `src/render2d/planSvg.ts`. Shapes use the existing straight or rotated free-unit frame; folded corners use the measured leaves. Explicit type wins; a strict normalized legacy-name table covers old files and the generic appliance row. No stored project fields change.
- Verification: `test/plan-symbols.test.ts` covers all named marks, old source data, rotation, layer visibility, one/two/unequal leaves, legacy default counts and dimension invariance. Ran 249 tests and production build. Before/after exact comparison: 39 dimension groups/footprints on the owner's file and 28 on the sample agree at each scale (1 and 2.4). Both plans visible at 390 px. SVG download carries all ten test symbols.
- Limits: the fridge arc is a symbolic cue inside the footprint, not a measured swing. Generic unknown names are not guessed; name the appliance to get a known symbol. The new marks do not add product-specific dimensions or new 3D models. Design references were checked, not copied as assets: Chief Architect plan lesson, Home Designer kitchen lesson transcript, VDCI AutoCAD workflow, CAD-blocks.net plan blocks, Draftsperson fixtures and ArcSite tank.

### REQ-074: dedicated sink base unit
- Wording/date: 20 Dec 2026, 22:54 voice note. Add “وحدة حوض”, a proper sink and tap on the worktop, an editable approximately 20 cm fixed section, and two doors below. Keep the separate old sink item.
- Status: TESTED AND VERIFIED (app model, browser, GLB geometry).
- Code: `baseDetails.ts`, `fronts2.ts`, sink catalogue and editor in `logic.ts` and `App.tsx`, shared cutout and geometry in the app 3D view and GLB, plan and elevation renderers.
- Verification: new unit is 200 mm fixed panel + exactly two leaves, no handles; edits persist and do not change worktop height. Plan has bowl and tap; GLB worktop ray passes through cutout to the illustrated water surface; confirmed the 390 px browser plan/elevation and 3D. The drawn sink opening is a design representation, not a product cutout template. Legacy Blender scene consumer is unchanged.

### REQ-075: visible colourable plinth
- Wording/date: 20 Dec 2026, 22:54 voice note, “الثقل”. Label with the owner's previous “سوكلو” and follow his 80 mm standard inside the overall 900 mm base height, not an extra height. Editable and removable for floor bases.
- Status: TESTED AND VERIFIED (model, web, and exported geometry).
- Code: `baseDetails.ts`, optional unit data, unit editor, plan/elevation and 3D/GLB. Old projects are not retrofitted.
- Verification: 80 mm default, editable colour and height, same original footprint and worktop coordinates. Browser edited the teal plinth and reloaded it successfully; plan mark and elevation/3D geometry remained.

### REQ-076: no cabinet annotations across faces in elevation
- Wording/date: 20 Dec 2026, 23:10 review, keep unit names and fabricator notes out of all faces, not just the sink.
- Status: TESTED AND VERIFIED (elevation SVG and 390 px browser).
- Code: `elevationSvg.ts` moves unit names, widths/locations and radius notes to the schedule below the drawing. Width and wall dimensions stay in outside strips. Opening and utility labels avoid unit faces or move to the schedule if there is not a clear spot.
- Verification: mixed base/upper/sink/curved case verifies names and radius are only in the schedule and shape geometry stays. Existing point collision tests and all 255 tests pass. The sink elevation was visually checked with the name removed from its doors.

### REQ-077: the elevation dimension chain closes on the wall length
- Wording/date: 21 Dec 2026, 13:54 review of his own 5-page export. The chain under the wall 3 elevation read 20+900+20+600+640+20 = 2200 while the overall length printed below it was 3600; the 400 cleaner's tall unit and the 1000 corner base leg were missing.
- Status: TESTED AND VERIFIED (elevation SVG, exported sheet, 390 px browser).
- Code: `elevationChain` in `src/render2d/elevationSvg.ts` builds the chain from straight units, separators and every corner leg that lands on the wall; a layer whose intervals tile the wall without overlapping also gets its bare runs as dashed gap segments. A layer standing in two tiers (his upper run) is not one chain and its widths are read per unit, not summed.
- Verification: `test/elevation-drawing.test.ts` asserts the floor chain of every wall of his kitchen and of the sample sums to the wall length, and that wall 3 reads 400+20+640+600+20+900+20+1000 = 3600 with the corner leg as the last segment.
- Limits: the chain is a drawing annotation; it does not add, move or resize a unit.

### REQ-078: a corner upper that stops below the second tier is marked open
- Wording/date: 21 Dec 2026, 13:54 review. The corner wall units stop at 2300 and nothing fills above them, so each corner showed a bare notch; the drawing must say the corner is open rather than leave it unreadable.
- Status: TESTED AND VERIFIED (elevation SVG, exported sheet, 390 px browser).
- Code: `elevationSvg.ts` finds the uncovered part of each corner leg's column above its top, and marks it only when something beside it climbs higher, so a run that simply ends at one level is left alone.
- Verification: his kitchen marks exactly one 500x500 notch on wall 1 and one on wall 3, none on walls 0 and 2; the label reads «فراغ» with the size, and the schedule carries «فراغ أعلى الركنة 500×500 مم من منسوب 2300 مم».
- Limits: annotation only. The data is untouched: he chose not to put a second tier on the corner uppers.

### REQ-079: the window reveal reads as window clearance
- Wording/date: 21 Dec 2026, 13:54 review. The 50 mm reveals either side of the window on wall 0 were drawn as plain wall, an unexplained gap between the last cabinet and the window.
- Status: TESTED AND VERIFIED (elevation SVG, exported sheet, 390 px browser).
- Code: `elevationSvg.ts` measures the gap between each window edge and the nearest cabinet that overlaps the window's height band, and marks a strip narrower than the project's window clearance (150 mm minimum) when it runs to the ceiling.
- Verification: wall 0 carries two hatched strips 50 mm wide at 1400 and 2650, each 1300 mm tall (1500 to 2800), the note «خلوص 50» above the window with a leader to each, and two schedule rows. The older fixtures and the sample are unchanged, because their reveals stop below the ceiling.
- Limits: annotation only; it does not assert a clearance rule or change the design.

### REQ-080: a file the editor wrote can always be reopened
- Wording/date: 21 Dec 2026, 13:54. His own kitchen, exported at 13:43, could not be opened: unit u_ue9aauka recorded drawers: 2 with three drawer heights, and the app refused the file with «3 drawer heights for 2 drawers».
- Status: TESTED AND VERIFIED (model, loader, 390 px browser).
- Code: `normalizeFrontCounts` in `src/core/fronts.ts`, applied by `updateUnit` and by `repairProject` in `src/model/project.ts`. A stale drawer-height or leaf-width list is dropped on the edit that changed the count and on load; the unit then draws the equal split it was already drawing.
- Verification: his file opens with 48 units and the drawer unit on two drawers; a project reduced from three drawers to two saves and reloads; `validateProject` is still strict when called directly, so a bad file is still reported, and it is the loader that recovers.
- Limits: the stale list is dropped rather than trimmed, because a trimmed list would draw drawers that do not fill the front.

### REQ-081: the colour he sees is the colour he named
- Wording/date: 21 Dec 2026, 13:54. The base finish is named «بنّي» with colour #757575 and the wall finish «أوف وايت» with #a6a6a6; both hexes are mid grey and his elevations came out grey.
- Status: TESTED AND VERIFIED (model, loader, 390 px browser).
- Code: `nextFinish` and `reconcileFinishes` in `src/core/finish.ts`; `setFinish` applies the first, the loader applies the second. A palette name carries its palette colour, a palette colour carries its palette name, and a hand-picked colour under a palette name becomes «لون مخصص».
- Verification: his file opens with #8C7A55 and #FFFDF6, the elevation fills carry those values, and no #757575 or #a6a6a6 is left in the drawing. `test/load-repair.test.ts` pins the three rules.
- Limits: a finish whose name he types himself keeps whatever colour he picks; only the palette names are authoritative.

### REQ-082: the older sink carries a bowl and a real worktop opening
- Wording/date: 21 Dec 2026, 13:54 and 14:08. The scene export gave the sink no bowl and no cut-out, so the counter had an 800 mm hole where the sink is; the render desk modelled one by hand. Main: the sink bowl matters most, because a hole in his worktop is a fault in what the app shows him.
- Status: TESTED AND VERIFIED (model, scene export, 3D).
- Code: `isSinkUnit` in `src/core/baseDetails.ts` recognises the dedicated unit and the older appliance named «حوض» through `src/core/applianceNames.ts`; `carriesWorktop` in `src/core/worktop.ts` lets a sink carry a slab; `sinkParts` emits the bowl, rim, water and tap for both, and `scene.ts` keeps the carcass of an older sink instead of replacing it.
- Verification: `test/appliance-bodies.test.ts` — his sink at 1650-2450 has one slab with one opening centred at 2050, inside the unit, and the export carries rim, basin, water and tap.
- Limits: the bowl and the opening are a design representation, not a manufacturer's cutting template, and the plan keeps the approved appliance symbol.

### REQ-083: appliances carry a body
- Wording/date: 21 Dec 2026, 13:54 and 14:08. The fridge, cooker, hob, oven, hood, duct and washer exported as boxes with door fronts and nothing else, so every render was the desk modelling them again by hand.
- Status: TESTED AND VERIFIED (model, scene export, 3D).
- Code: `src/core/applianceParts.ts`, wired into `scene.ts` and `sceneExport.ts` as parts with cues `burner-*`, `oven-front`, `knob-strip`, `control-strip`, `plinth-grille`, `canopy`, `window`.
- Verification: `test/appliance-bodies.test.ts` — the cooker's four burners, oven front and knob strip; the washer's control strip; the fridge's grille; the hood's canopy; every part inside its own unit's width, depth and height; and nothing on a plain cabinet.
- Limits: all parts are prisms, so a round washer door is left out rather than faked as a square. Sizes are derived from each unit's own dimensions and named in the module.

### REQ-084: the cooker face reads as an oven, not as an artefact
- Wording/date: 21 Dec 2026, 14:19. In the 3D frame the cooker showed its burners and then a dark triangular shape across the door, which he would read as a bug.
- Status: TESTED AND VERIFIED (model, 3D, 390 px frame).
- Code: `src/core/applianceParts.ts` — `oven-door` drawn proud of the face (5 mm), an `oven-window` band 8 mm proud inside it, and the `knob-strip` above, all derived from the unit's own width and height.
- Verification: `test/appliance-bodies.test.ts` requires oven-door, oven-window and knob-strip on his cooker and every part inside its unit; the 390 px frame shows the door and the window band on the face.

### REQ-085: a warning that means nothing is not raised
- Wording/date: 21 Dec 2026, 14:19. The badge read «2 ⚠» on his own kitchen; a warning that does not mean anything trains him to ignore the ones that do.
- Status: TESTED AND VERIFIED (checks, 390 px).
- Code: `frontProblems` in `src/core/fronts2.ts` — the drawer total is compared with the front only for a full drawer bank, and a stack check requires the fronts to run from the top of the plinth to the top of the unit.
- Verification: his file now raises 0 issues; the badge reads a tick in the 390 px frame; the suite still pins the real cases.

### REQ-086: «من فوق» reads like a plan in 3D
- Wording/date: 21 Dec 2026, 14:24. His screenshots: the top view renders every unit as a flat grey block with no finish, no fronts and no distinction between base, wall and tall, while the corner view a few taps away shows the brown fronts properly.
- Status: TESTED AND VERIFIED (390 px frame).
- Code: the `top` preset in `src/ui/ThreeView.tsx` — eye at 1.8 x half the room diagonal above the centre and 0.8 x half toward the viewer, instead of 2.2 x half straight down.
- Verification: the 390 px frame shows the worktops in their own finish, the sink bowl and tap, the cooker's burners and oven door, the upper run in cream and the base run in brown.
- Limits: it is a camera change; the meshes and materials were already the corner view's.

### REQ-087: every view says which way you are looking
- Wording/date: 21 Dec 2026, 14:34. His words: «the views do not agree with each other». The top view was shot from the wrong side, and no sheet said which wall it was or which way he was facing.
- Status: TESTED AND VERIFIED (390 px top frame, rendered elevation).
- Code: the `top` preset in `src/ui/ThreeView.tsx` (camera on the wall-2 side, looking at wall 0); `wallNumberSprite` and the label loop in the same file for the four wall numbers; the `facing` note in `src/render2d/elevationSvg.ts`, emitted as `<text data-kind="elevation-facing">` under the schedule.
- Verification: the 390 px top frame puts wall 0 with the sink at the top and the door wall at the bottom; the 390 px wall-1 sheet carries both note lines at the top of the page, above the drawing, legible; the four numbers are drawn inside the room at each wall's middle.
- Limits: the elevations themselves were not changed — they are inside views and were already right; only the note was added.

### REQ-088: no visible hardware on any unit
- Wording/date: 21 Dec 2026, 14:35. His standing rule: no handles on kitchen units, no visible hardware at all.
- Status: TESTED AND VERIFIED (export, suite).
- Code: the handle loop is gone from `src/render3d/glb.ts`; `src/core/fronts2.ts` sets `handle: 'none'` on every front it makes.
- Verification: `test/scene-export.test.ts` requires zero `-handle` meshes in the exported group and still requires the front panels; his own export carries 61 fewer meshes and no handle.
- Limits: a front still records a handle field, so a future routed pull can be described without re-adding a bar.

### REQ-089: the 3D is the plan, not its mirror
- Wording/date: 21 Dec 2026, 14:34. «the views do not agree with each other» — with the wall numbers on the 3D it became provable: wall 1 drew on the left and wall 3 on the right, the cooker and the tall run swapped sides, and the sink appeared mirrored across the room.
- Status: TESTED AND VERIFIED (390 px top frame against the plan SVG).
- Code: `planZ` in `src/ui/ThreeView.tsx` — plan millimetres to world metres with no negation of y, used by the boxes, the extrusions, the slabs, the tape, the wall labels and every camera preset. The extrusion shapes are mirrored in y and their winding reversed so they still stand up.
- Verification: the 390 px top view puts wall 0 with the sink at the top, the cooker on wall 3 on the left, the tall run on wall 1 on the right and the door wall at the bottom, matching the plan sheet drawn from the same file.
- Limits: the corner view is now the same kitchen seen from the other side than before; the units, finishes and sizes are unchanged.

### REQ-090: a build proves which source it built
- Wording/date: 21 Dec 2026, 15:01. Main: a build that can be green on the wrong commit will be green on the wrong commit again, and the cost is an app that does not contain the fix.
- Status: TESTED AND VERIFIED (guard run by hand, suite).
- Code: `scripts/verify-build.ts`, wired into `npm run build`; it refuses a checkout that still holds a `.zip` and writes `dist/build-stamp.json` with the bundle name.
- Verification: `test/build-guard.test.ts` pins the rule; running `npm run build` with `kitchen-cad.zip` present stops with the message, and without it completes and prints `bundle: index-….js`.
- Limits: the workflow files are not in the import archive, so the matching change on the Actions side — dispatching the build after the import commits — is a separate edit in the repository itself.

### REQ-091: one standard sink unit, the same in every design
- Wording/date: 21 Dec 2026, 16:48. His words: «أي وحدة حوض تتعمل بنفس الشكل ده، ثبت شكل وحدة الحوض اللي انا باينهولك ده عندك، أي تصميم هتعمله نفس وحدة الحوض دي.»
- Status: TESTED AND VERIFIED (model, 3D, fresh design in the app).
- Code: `SINK_STANDARD` in `src/core/baseDetails.ts` — bowl 520 x 400, back 110, front 90, rim 18, tap 50 behind the bowl, centred on the unit; `sinkModel` uses those sizes instead of fractions of the unit.
- Verification: `test/sink-standard.test.ts` requires the same bowl in a 700, 800, 900 and 1200 unit, a bowl that fits in a narrow one, and a tap centred behind the bowl; a fresh design with the unit placed from the library shows the bowl and the tap in the 3D.
- Limits: what sits under the basin is the existing sink base — a 200 fixed band above two doors — which is what the reference reads as; the reference is a render, so the bowl's exact 520 x 400 is judged from its proportion against the unit, not measured.

### REQ-092: a glazed upper carries a dark frame and its own light
- Wording/date: 21 Dec 2026, 16:48. Same voice note: the glazed uppers with the LED inside and outside, and the black frames around the glass.
- Status: TESTED AND VERIFIED (3D, fresh design).
- Code: `src/core/glassFront.ts` — four frame bars 40 mm around each leaf standing 26 mm proud of the carcass, a 6 mm glass pane inside that band, and a bright strip at the top of the opening; wired into `src/render3d/scene.ts` (viewport) and `src/render3d/glb.ts` (export) so both carry the same parts.
- Verification: `test/glass-front.test.ts` requires 8 frame bars, 2 panes and 2 lights on a two-leaf glazed upper, the frame colour, the light near the top of the bay, nothing at all on a solid door, and the parts present in the built scene.
- Limits: the frame stands proud of the carcass because a part inside the carcass depth is hidden by the carcass box — the first attempt failed exactly that way. The glass is a colour, not a transparency.

### REQ-093: light inside the bay and under the unit, and shelves in the glass
- Wording/date: 21 Dec 2026, 16:54. «بالإضاءة اللي جواه، بالإضاءة اللي بره» — two lights, and the glazed display tower with shelves.
- Status: TESTED AND VERIFIED (3D, fresh design).
- Code: `shelfParts` and `underUnitLedParts` in `src/core/glassFront.ts`, wired into the scene and the export beside the glazed front parts.
- Verification: `test/glass-front.test.ts` requires shelves inside a glazed upper, one under-unit strip on a wall unit, none on a base unit; the rendered fresh design shows the lit strip under the uppers and the light inside the glazed bay.
- Limits: the LED is a bright prism, not a light source — nothing in the scene emits light, so it reads as a lit strip in the render rather than casting light on the worktop.

### REQ-094: the glazed display tower is a unit he places
- Wording/date: 21 Dec 2026, 16:54. «برج العرض بالزجاج» as a unit in the library.
- Status: TESTED AND VERIFIED (3D, fresh design).
- Code: the `tower` key in `src/ui/logic.ts` — 400 wide, 600 deep, full height to 40 under the ceiling, glazed front, placed against the whole height it occupies.
- Verification: `test/glass-front.test.ts` places it on a free wall and requires a glazed front and at least three shelves; the rendered fresh design shows the tower with its dark frame, glass and shelves.
- Limits: the frame is on the front only; the tower's sides and back are solid, where his reference shows glass on the side too.

### REQ-095: a glazed unit is an open, lit bay
- Wording/date: 21 Dec 2026, 17:06. Main, on the first tower frame: it reads as a brown ladder, where his reference reads as a lit display column.
- Status: TESTED AND VERIFIED (3D, fresh design).
- Code: `glassCarcassParts` in `src/core/glassFront.ts` — a five-part shell instead of the solid carcass box, in both the scene and the export; `shelfParts` adds a light under each shelf.
- Verification: the rendered fresh design shows the tower with a pale open bay, the frame, the glass and the shelves, with the light at the top; `test/glass-front.test.ts` requires a light under every shelf.
- Limits: the bay is lit by bright prisms, not by a light source, and the tower's sides are still solid where his reference shows a glazed side.

### REQ-096: picking a unit does not repaint it
- Wording/date: 21 Dec 2026, 17:12. Main: a man who thinks his app broke will not sit down to price a kitchen.
- Status: TESTED AND VERIFIED (3D, fresh design, selected and unselected).
- Code: `src/ui/ThreeView.tsx` — the emissive tint is gone; the selection is a `Box3Helper` round the union of the meshes carrying the selected unit's id.
- Verification: a fresh design rendered twice, with the unit selected and not: the unit is brown in both frames and the blue box appears only while it is selected.
- Limits: the box is axis-aligned, so a corner unit gets a box that is bigger than its own footprint.

### REQ-097: a glazed unit is glazed on the side too
- Wording/date: 21 Dec 2026, 17:12. Main: his reference shows a glazed side and the app showed a solid one.
- Status: TESTED AND VERIFIED (3D).
- Code: `glassCarcassParts` in `src/core/glassFront.ts` — both side panels are glass, with a dark post at each front corner.
- Verification: `test/glass-front.test.ts` requires two glass sides and two posts; the rendered fresh design shows the tower's side in glass.
- Limits: no props inside the bay; the app places units, not crockery, so the shelves read empty.

### REQ-098: an exported glazed unit is glass, with its light on
- Wording/date: 21 Dec 2026, 17:20. Main: the export is what a customer opens; a solid box with a yellow stripe is what he would have shipped.
- Status: TESTED AND VERIFIED (GLB read back from the deployed build).
- Code: `glassMat` in `src/render3d/glb.ts` — glass parts export transparent, the LED cues (`glass-led`, `shelf-led`, `led-under`) export with emission.
- Verification: `test/glass-front.test.ts` fails if a glass part is opaque, a frame loses its colour, or an LED loses its emission or strength; and a GLB exported from the live build reads back with alpha 0.28, BLEND and a non-zero emissive factor.
- Limits: the exported glass has no refraction and no reflection map; a renderer will show it as tinted clear, not as the app's lit bay.

### REQ-099: a unit marked glass is drawn with glass
- Wording/date: 21 Dec 2026, 17:32. Main: a dropdown that writes a field nothing reads is a control that lies, and his design already says glass on 15 uppers.
- Status: TESTED AND VERIFIED (his own file, 0 -> 15).
- Code: `defaultFronts` in `src/core/fronts2.ts` treats a glass door type with no declared leaf as one leaf (two where the width rule wants two) and no drawer; `src/ui/App.tsx` sets `doors`/`leaves` when glass is chosen.
- Verification: `test/glass-front.test.ts` asserts every fixture unit whose `doorType` is glass draws a pane and a frame; the count on the fixture goes from 0 to 15.
- Limits: a unit that is genuinely a glass-fronted drawer (a drawer with a glass face) is not modelled; glass always means a door.

### REQ-100: the 3D view reads as a room
- Wording/date: 21 Dec 2026, 17:23. He looked at the frames and said «الرسم ال 3d عندك مش حلو خالص».
- Status: TESTED AND VERIFIED (a frame of his own kitchen at 390 px from the deployed build).
- Code: `src/ui/ThreeView.tsx` — ACES tone mapping, PMREM environment, a shadow-casting key fitted to the room, a rectangle area light on the largest opening, per-finish roughness and metalness, a 3 mm bevel, SSAO, and the under-cabinet LED strips left out of the viewport.
- Verification: the frame shows a lit face and a shaded face on the uppers, contact shadow under the run and behind the tall unit, and no stray geometry.
- Limits: the reference's glossy fronts are still not reached — there is no reflection of the room in a door, and the bevel is 3 mm on a box, not a machined edge.

### REQ-101: the 3D is a room, not a model on a table
- Wording/date: 21 Dec 2026, 17:45. Main, relaying him: the camera is a bird's eye of an open box, the room has no ceiling and no backdrop, and the window shows a grey panel.
- Status: TESTED AND VERIFIED for the camera, ceiling, sky and background; NOT YET for materials.
- Code: `src/ui/App.tsx` (eye preset and ceiling on by default), `src/ui/ThreeView.tsx` (sky card per opening, background above 1.0, brushed and stone maps).
- Verification: the eye-view frame from the production build shows the room closed, a sky panel in the window and shadows on the floor.
- Limits: the brushed map is too fine at 390 px, the worktop grain is faint and the walls are untextured; the frame is better than 101 and still not a photograph.

### REQ-102: a finish name and its colour cannot disagree
- Wording/date: 21 Dec 2026, 17:52. Main: the third control in two days that wrote a label and not the thing the label means.
- Status: TESTED AND VERIFIED.
- Code: `finishesOf` in `src/core/finish.ts` reconciles on read; a preset name wins over a stored colour, a hand-typed name keeps its own.
- Verification: `test/finish.test.ts` on his fixture — base «بنّي» reads #8C7A55, wall «أوف وايت» reads #FFFDF6.
- Limits: a colour typed by hand with a custom name is kept as typed; nothing checks it against a swatch because there is no swatch for a custom name.

### REQ-103: a kitchen has a splashback
- Wording/date: 21 Dec 2026, 18:00. Main: every kitchen in his references has that surface, and its absence is why the run reads as boxes.
- Status: TESTED AND VERIFIED (3D).
- Code: `src/ui/ThreeView.tsx` builds one band per wall, from the worktop top to the lowest wall unit above it, in a tile material.
- Verification: the frame from the production build shows the band along the run and stopping at the hood.
- Limits: it stops at the lowest wall unit on the wall, so a wall with mixed heights gets one band height; it is not yet drawn on the elevations as a hatched zone.

### REQ-104: a sink unit says where its fixed strip goes
- Wording/date: 21 Dec 2026, 18:07. Main, after his review: his sink unit is a fixed 20 cm section at the top round the pipe with two doors under it, and the file had no field for it.
- Status: TESTED AND VERIFIED.
- Code: `sinkTop?: { present, height }` on the unit; `sinkTopHeight` and `sinkFronts` in `src/core/baseDetails.ts`; `frontsOf` routes every sink unit through them; control in the unit editor («الشريط الثابت فوق الضرفتين»).
- Verification: `test/sinktop.test.ts` on his kitchen — strip 200 mm at the top, two doors under it, the strip above both doors; the elevation draws `sink-fixed-panel` plus the doors; the scene file and the GLB carry the same three fronts. Frame of his wall 0 inspected.
- Limits: the strip is one full-width panel, not split; a sink with the strip switched off has doors to the top.

### REQ-105: the 3D view draws the doors
- Wording/date: 21 Dec 2026, 18:07 (found while checking his sink: the strip could not show in a view that had no fronts).
- Status: TESTED AND VERIFIED.
- Code: `src/render3d/scene.ts` emits one plate per front on the face that looks into the room; glass leaves stay with `glassFrontParts`.
- Verification: the frame of his kitchen at 390 px shows door reveals along the base run and the uppers.
- Limits: corner units still get no front plates in the 3D; they are drawn as extruded carcasses only.

### REQ-106: a panel is lacquer, not brushed metal
- Wording/date: 21 Dec 2026, 18:07. His review: not one base unit is glass, yet the base run reads as glass. His file records both finishes as `face: "panel"`.
- Status: TESTED AND VERIFIED.
- Code: `src/ui/ThreeView.tsx` — the brushed map, anisotropy and metalness now only on an appliance; a panel is matt lacquer with no map.
- Verification: the frame of his kitchen at 390 px: the base run reads as matt brown board, not glass.
- Limits: the panel has no grain map at all; a wood-grain panel would need a CC0 set chosen the way the splashback tile set was.

### REQ-107: the corner unit draws its leaves
- Wording/date: 21 Dec 2026, 18:16. Main: a corner with two doors and no doors drawn is not acceptable in a tool he designs in.
- Status: TESTED AND VERIFIED.
- Code: `src/render3d/scene.ts` emits one plate per `cornerFronts` leaf, on the wall and at the depth of that leg.
- Verification: `test/cornerfronts3d.test.ts` on his kitchen — two leaves, two plates, on two different walls, both full height.
- Limits: a glass corner leaf is drawn as a plate in the panel material, not as a glazed frame with a dark post.

### REQ-108: the worktop stops at the unit
- Wording/date: 21 Dec 2026, 18:07 (his review). Re-examined 18:16 after the first measurement was withdrawn.
- Status: CHECKED, NOT A DEFECT IN THE MODEL.
- Check: every slab corner tested against every unit footprint — 0 corners lie further than the 20 mm front overhang from the nearest unit. Sink unit: footprint 1650,0–2450,600, slab 1650,0–2450,620.
- Instrument: containment test plus edge distance, both run on his own file; the first instrument (boundary-exclusive point test) was wrong and its "25 corners" figure is withdrawn.
- Limits: this proves the model, not the render. If a frame still shows the counter crossing the corner, the cause is in the drawing or the render, not the slab.

### REQ-109: the from-above view has no roof
- Wording/date: 21 Dec 2026, 18:21. Main: the top preset reads as a glitch, a roof slab over an open box.
- Status: TESTED AND VERIFIED.
- Code: `src/ui/ThreeView.tsx` — the ceiling is skipped whenever the preset is `top`, and the preset is in the mesh effect's dependencies so the view rebuilds when it changes.
- Verification: frame of his kitchen at 390 px from the top preset: no roof, the run and the room floor read.
- Limits: the walls are still drawn full height; they are not cut as a section, so the view is a dollhouse, not a plan.

### REQ-110: every elevation has a title block
- Wording/date: 21 Dec 2026, 18:21. Main: the elevation is the sheet with his name on it and a workshop builds from it.
- Status: TESTED AND VERIFIED (title block only; the rest of the workshop list is still open).
- Code: `src/render2d/elevationSvg.ts` emits the block outside the mirrored drawing group; `Project.revision` is new and optional, defaulting to «أ».
- Verification: `test/titleblock.test.ts` — the block is on the sheet, carries the project name, the revision (default and stored), the worktop thickness and both finish hex codes; the full-size render of wall 0 was inspected.
- Limits: still missing from the workshop list — sink and hob positions as dimensions on the drawing (the sink is only in the schedule), a finish code legend, and the wall section detail.

### REQ-111: the elevation reads as a finished drawing
- Wording/date: 21 Dec 2026, 18:25. Main, after looking at it full size: the title block was clipped, the uppers read as empty outlines next to filled base units, and the dashed zones had no explanation.
- Status: TESTED AND VERIFIED (three of the four points; the fourth is REQ-112).
- Code: `src/render2d/elevationSvg.ts` — the sheet is widened by the block's own width, wall units fill with their finish under a light hatch (`hatchUpper`), a key line names the hatched and dashed zones, and the title block carries «لوحة n من m».
- Verification: the full-size render of his wall 0 was inspected at 2x: nothing clipped, the uppers read as a deliberate hatch, the key sits under the legend.
- Limits: the hatch is a neutral pattern, not the finish's own texture.

### REQ-112: the sink and the hob are set out on the drawing
- Wording/date: 21 Dec 2026, 18:25. Main: a fitter sets out from the drawing, not from a schedule line.
- Status: TESTED AND VERIFIED.
- Code: `src/render2d/elevationSvg.ts` — a set-out band per wall, one row per sink or hob, from the left end of the wall to the centre line, the centre line drawn up the face; the legend and schedule shift down for each extra row; the fitting is named in the schedule with its centre and width.
- Verification: wall 0 sets the sink at 2050 and wall 3 the cooker at 2130; both sheets rendered at full size and inspected; the drawing's own "no text on a face" test passes with the band in place.
- Limits: service points (water, gas, electric) are not yet in the band — they are drawn with their two distances in the schedule only.

### REQ-113: the from-above view shows every counter
- Wording/date: 21 Dec 2026, 20:07. Main, from the frame: walls 1 and 3 read as flat dark brown with no worktop, and he sampled the pixels.
- Status: TESTED AND VERIFIED.
- Finding: the worktop was never missing. Nine slabs in his file — wall 0 ×3, wall 1 ×3, wall 3 ×1, both corners — and a pixel scan across each run finds the pale stone band between the fronts and the wall on all three. The dark brown he sampled is the door face under the key light.
- Cause of what he saw: the preset's camera was oblique enough that the near runs were almost edge-on, so their counter tops read as a sliver.
- Code: `src/ui/ThreeView.tsx`, the `top` preset camera, now 2.3 of the half-diagonal up and 0.55 back.
- Verification: frames before and after at 390 px on the deployed app; the counters read as bands on all three runs and the fronts are still visible.
- Limits: the floor still shows the key light's shadow edge as a straight line across the room; that is a shadow, not geometry (the floor is one box), but it reads as a seam and can be softened.

### REQ-114: the light shapes a room without cutting it
- Wording/date: 21 Dec 2026, 21:23. Main: a hard diagonal shadow cuts the base run in half; soften the key once, in both presets.
- Status: TESTED AND VERIFIED (softer, not gone).
- Code: `src/ui/ThreeView.tsx` — key 0.75 with shadow radius 9, hemisphere 0.34, fill 0.3, window light 4.2.
- Verification: eye-height frame on the deployed app before and after; the diagonal is still visible but no longer has a cut edge, and the floor crease is softer.
- Limits: three's PCFSoft shadow does not take `radius` the way VSM does, so the softness comes mostly from the fill and the lower key, not from the blur.

### REQ-115: a window looks like a window
- Wording/date: 21 Dec 2026, 21:23. Main: a flat pale rectangle with a hard shadow beside it; he asked for frame, sill and something behind it.
- Status: TESTED AND VERIFIED.
- Code: `src/ui/ThreeView.tsx` builds 60 mm frame bars and a 120 mm sill per opening from the opening's own box; `frame` and `sill` are new scene kinds.
- Verification: frame of his kitchen: the window reads with a dark frame, the glass keeps the sky card behind it.
- Limits: the frame is one colour for every opening; a sill is drawn only on the room side.

### REQ-116: ambient occlusion in the corners
- Wording/date: 21 Dec 2026, 21:23. Main: no AO is visible where units meet walls; check it in the deployed build.
- Status: CHECKED — RUNS BUT IS NOT VISIBLE. Not done.
- Evidence: the pass is in the deployed bundle, and driving `kernelRadius` to 2.0 and `maxDistance` to 1.5 changes the frame slightly, so it executes; but the junction pixels and the mid-wall pixels differ by 2/255, which is not visible.
- Next: either a contact shadow drawn as geometry under the wall units and along the wall junction, or a much stronger AO pass — the first is the one that will read at phone size.

### REQ-117: every texture the app asks for is there
- Wording/date: 21 Dec 2026, 22:00. Found by the review pass: six 404s on every load of the deployed app.
- Status: TESTED AND VERIFIED.
- Cause: `public/tex/marble_01` and `metal_plate_02` held `.png` maps while `ThreeView` requests `.jpg`, so the worktop and the appliance metal silently fell back to plain colour.
- Fix: converted to JPG (quality 90) and removed the PNGs; the build now ships all five sets as JPG.
- Verification: a full load of the deployed build with a response listener shows zero 4xx responses; the eye-height frame shows the worktop veining.
- Limits: a missing texture still fails silently — nothing in the app or the tests fails when a map 404s. The load-time check should become a test.

## Wall elevation view (front-N preset)
- Must stand square to the named wall, centred on the wall's middle height, with the whole run in frame.
- Status after build 118: camera fixed. Open: wall face clipping white, dark door frames on handleless uppers,
  white band under the uppers, adjacent wall visible at the right edge.

## 3D framing at any aspect ratio (his phone)
- The kitchen must fill the 3D frame at 360x800 CSS / DPR 2 (his Realme C65), not only at 390x844.
- Every preset must keep the camera inside the room; the wall presets must show the kitchen, never a bare wall.
- Status after build 119: framing derived from the room and the lens. Verified in frames at 360x800 and 390x844.

## Canvas size and sharpness on his phone
- The 3D drawing takes all the height the controls do not need, and the buffer runs at DPR 2.
- Status after build 120: done and measured at 360x800 DPR2. Folding the controls gives the drawing the whole screen.

## Splashback band
- The tiled band runs the full width of the wall, from the worktop to the underside of the wall units.
- Status after build 120: done in the 3D view; the elevation sheet is unchanged.

### REQ-118: one number convention in the Arabic screens
- Wording/date: 22 Dec 2026, 14:57, from the review round (D9): the tab read «٣د» while its buttons read «3D», and
  other Arabic-Indic digits sat next to Latin ones on the same screens.
- Status: TESTED AND VERIFIED (build 147).
- Rule: numbers in the Arabic UI are Latin digits - the tab is «3D», labels are «ضلع 1», «عمق 1», and unit names are
  «ركنة 135 سفلي». The numeric input keeps converting Eastern digits on entry.
- Verification: at 360x800 DPR 2, the sample kitchen's five tabs were scanned for U+0660..U+0669; none found, and the
  tab bar reads «3D».

### REQ-119: the version ring covers work, not seconds
- Wording/date: 22 Dec 2026, 15:47, from the client's review round (D1 family): five versions all stamped inside
  five seconds and all showing «0 وحدة · 1 كيلوبايت».
- Status: TESTED AND VERIFIED (build 148).
- Rule: one one-step-back row that is overwritten on every save, plus five snapshots at least three minutes apart,
  measured against the newest snapshot, with an immediate snapshot on a big change (>=3 units, an opening, a wall or
  ceiling move over 200 mm). Every row shows its time, its size and its unit count.
- Verification: 312 tests pass (5 new, covering the burst, the ten-minute drag, the big change and the ring size);
  at 360x800 DPR 2, five ceiling edits in 3.5 seconds produced exactly one previous row and no snapshot, and the
  sample kitchen's row reads «12 وحدة · 2 كيلوبايت».
- Limit: these rows are IndexedDB in the app's storage and die with the app. The backup file is the only protection
  off the phone, which is why the export tab now says so above the buttons.

### REQ-120: the elevation key is honest about the drawing
- Wording/date: 22 Dec 2026, 14:57, from the review round (D15): «الليجند بيقول الأحمر = خلوص الشباك، والوحدات
  العلوية متظللة بنفس التظليل، وكمان على حيطة 1 اللي مفيهاش شباك».
- Status: TESTED AND VERIFIED (build 149).
- Rule: red on the sheet is the window clearance and nothing else; the key lists only the symbols that wall shows;
  the key row must not touch a dimension chain or the take-off table.
- Verification: his kitchen has no reveal beside the window, so wall 0 draws no clearance and keys «سفلي · علوي»
  only; a 100 mm reveal made on the same kitchen draws the strip, the «خلوص 100» label and the key swatch. All four
  walls rendered at print size and read. Test `the elevation key shows only what that wall has` pins both states and
  the key row's distance from the set-out dimension.

### REQ-121: an appliance never draws as a cabinet, and every front reads as a front
- Wording/date: 22 Dec 2026, 14:57, from the review round (D10, D11): the fridge was «وحدة بني طويلة ببابين» the
  workshop could build, and the units above it, the corner and the drawers were «أبيض فاضي» read as openings.
- Status: TESTED AND VERIFIED (build 151).
- Rule: an appliance draws in its own material with its name and no leaves; explicit fronts win. Drawer fronts carry
  the unit's colour, never white. A corner leg carries a face and a door split.
- Verification: wall 0 and wall 3 of the sample rendered at print size; the fridge reads steel with «تلاجة» on it,
  the corner upper reads as two doors, the drawer stack reads as fronts. Test `an appliance is not drawn as a
  cupboard` pins all three.

### REQ-122: an elevation opens readable on a phone, and the panel can take the screen
- Wording/date: 28 Dec 2026, 10:03, from the owner's «كمّل شغلك على الواجهات (زوم + بانل أكبر)».
- Status: TESTED AND VERIFIED locally (build 180, not yet published).
- Rule: the opening view of a wall shows the wall and its measurement chains with nothing cut; «ملء الحيطة» fills the
  panel's width and scrolls; «بانل أكبر» gives the drawing the screen and hides the plan; «١:١» is the whole page.
- Verification: 390×844 and 360×800, wall 0 of the 4100×3600 fixture: ×2.0 open (sheet height = panel height, scroll 0),
  ×3.1 fit (wall 314 of 334 px, all four chain rows visible), ×4.0 with the scroll on the chains. Frames
  `el-e-open.png`, `el-e-fit.png`, `el-e-zoom.png`. Test `elevation panel` (browser probe) and 368 unit tests.

### REQ-123: the sheet's 3D page is drawn from the design at export time
- Wording/date: 28 Dec 2026, 13:50, from the review: a PDF classified as working carried whatever the paper view
  last drew, so exporting without opening the 3D tab printed an old scene to the client.
- Status: TESTED AND VERIFIED locally (build 181, not yet published). The framing of that page is NOT verified.
- Rule: the page is rendered from the project as it is when the export is pressed. A stored frame is a fallback only
  when the device cannot render, and `paperFrameFor` says which of the two it used.
- Verification: door finish changed to UV navy, then export **with the 3D tab never opened**; page 2 of the PDF is the
  drawn technical view (`pdf-page2-drawn.png`). `test/paper-frame.test.ts` (4 tests) pins the rule: a fresh frame
  wins, the render receives the edited project, a device that cannot render falls back, and with no frame at all the
  sheet carries no 3D page rather than an empty one.

### REQ-130: the sheet's 3D page carries no dimensions
- Wording/date: 28 Dec 2026, 14:11, his decision after three rounds on the chains: «السلاسل مش لازم تكون في صفحة
  الـ3D خالص… في أي ورقة تنفيذ حقيقية، المقاسات مكانها المسقط والواجهات. الـ3D صورة مرجعية.»
- Status: TESTED AND VERIFIED locally (build 183, not yet published).
- Rule: measurements live on the flat pages, the plan and the elevations. The 3D page is the picture the client is
  shown: the whole room in frame, no figures. The chain group, the per-wall culling and the de-collision pass are out
  of `ThreeView.tsx` (146 lines); the interactive technical view draws the same picture.
- Verification: export of the 4100×3600 fixture without opening the 3D tab → 6 pages, page 2 is the drawn technical
  view at 3200×2400, room in frame, no numbers (`frame-no-chains.png`). `test/dimensions-live-in-flat-pages.test.ts`
  (3 tests): every figure a wall's chain produces is printed on that wall's elevation page, the plan prints every wall
  length, and the 3D view builds no chain. 379 tests pass.

### REQ-131: a front is an aluminium sash with a grip, not a framed panel
- Wording/date: 28 Dec 2026, 13:48, from the review: «مفيش ولا سطر عن قطاعات الألومنيوم والمقابض والإطارات…
  المطلوب: رسم الواجهات بشكل ألومنيال حقيقي — قطاع، مقبض، إطار — وسلاسل مقاسات صح.»
- Status: IMPLEMENTED AND VERIFIED locally (build 185, not yet published). Bars, grip, the 1:2 section and the cut
  list are all on the elevation page.
- Rule: every leaf and drawer front is drawn from `leafSash()` in `src/core/aluminium.ts` — 50 mm bar, 45 mm deep,
  12 mm rebate, 1.4 mm wall — as four separate bars with the pane behind them. Handleless: the grip is a 12 × 10 mm
  groove in the top rail (doors) or along the top edge (drawers). A small front narrows its bar.
- Verification: `test/aluminium-sash.test.ts` (4 tests): the bars tile the leaf, the rails run between the uprights,
  the grip is inside the top rail and in the clear, a small front keeps a face, and the elevation emits
  `alu-bar`/`alu-grip`. Frames `el-before-alu-big.png` → `el-after-alu2-big.png`, same camera and scale.
- Section: `ALU_SECTION` drawn at 1:2 on the sheet, sized from the scale the sheet itself picks (`scale / 2`), with
  the scale and the detail size solved together so a printed scale cannot lie.
- Cut list: `cutRows()` — per front, uprights at the leaf's height, rails at the leaf's width less a bar each end,
  mitred 45°/45°, and the pane cut to the rebate. Printed as its own page, `cutListSvg()`, grouped by size with a
  quantity and the number of leaves that need it (build 186). The elevation is back at 1:50.
- Open: the hardware schedule (hinges per leaf, runners per drawer, brackets) and hinge/bracket positions on the
  elevation — held until it is known whether he orders from cut lists at all.

### REQ-132: a sheet prints at the scale it states
- Wording/date: 28 Dec 2026, 23:22, his batch 1: «إصلاح مقياس الـPDF: fit() بتطرح هامش من كل صفحة، فـ1:50 بتطبع
  1:53. لازم المقياس يطلع مضبوط ومتحقق بتست آلي (1000مم = 1000مم).»
- Status: IMPLEMENTED AND VERIFIED locally (build 189, not yet pushed).
- Rule: a page the sheet sized for itself is fitted edge to edge; the printer margin stays only on pages whose size
  the paper decides (A4 default, the 3D page, the cut list table).
- Verification: `test/pdf-scale.test.ts` (4 tests): a scaled page is filled exactly, 1000 mm at 1:50 prints as
  20.0 mm, the plan states and prints its scale, and the plan fits A3. On the downloaded sheet every wall page's
  width equals its drawing width divided by its scale (267.6 / 202.7 / 288.5 mm), and the image placement fills it
  to within 0.02 mm.

### REQ-133: the plan page carries a scale
- Wording/date: 28 Dec 2026, 23:22, same batch: «وصفحة المسقط لازم يبقى عليها مقياس.»
- Status: IMPLEMENTED AND VERIFIED locally (build 189).
- Rule: `planSvg(p, { scale })` picks a standard scale from the drawing's own size on the A3 ladder, prints
  «المقياس: 1:N» in a white panel at the foot of the sheet, states its width and height in millimetres and carries
  `data-scale`, so `pageOf()` sizes the PDF page to it. The screen view keeps its pixel width and no scale.
- Verification: the 4100×3600 fixture prints the plan at 1:30, 291.3 mm wide, page 1 of the exported PDF 291.3 mm.

### REQ-134: the work survives the app being taken away
- Wording/date: 28 Dec 2026, 23:22: «إنقاذ الشغل: flush للحفظ عند pagehide وvisibilitychange، والنسخة الاحتياطية على
  أندرويد تخرج من مجلد الكاش، والأخطاء متتبلعش بصمت، واسم الملف العربي ميتحولش لـ«-sheet.pdf».»
- Status: IMPLEMENTED; the save flush and the browser download verified in a real Chrome; the Android folder and
  share path could not be run here (no device) and needs one install to confirm.
- Rule: `Store.flush()` cancels the debounce and writes at once, wired to `pagehide` and `visibilitychange` in
  `main.tsx`. Android files are written to DOCUMENTS (`SAVE_DIRECTORY` in `src/ui/files.ts`) with the cache as a
  fallback; a failure reaches the app's error line through `onFileError`. `safeFileName()` keeps Arabic and replaces
  only characters a filesystem refuses.
- Verification: browser run: edit, hide the page, reload, the edit is there. `test/files.test.ts` (5 tests) on the
  name and the folder. Downloaded sheet from the app: «Kitchen-sheet.pdf», no error line, no page errors.

### REQ-135: every takeoff says it is indicative
- Wording/date: 28 Dec 2026, 23:22: «علامة «استرشادي» على صفحة الحصر والواجهات وأول سطر الـCSV وعمود في كل صف.»
- Status: IMPLEMENTED AND VERIFIED locally (build 189).
- Rule: `DESIGN_ONLY_AR` on every elevation sheet (`data-kind="sheet-band"`), on the cut list page above its table,
  as the first line of the CSV, and as a column of every piece row and of the total row.
- Verification: `test/design-only.test.ts` (3 tests) across all four walls, the cut list page and the CSV.

### REQ-136: a pillar in the room, and a wall that is not square
- Wording/date: 28 Dec 2026, 23:22, batch 3: «المسقط بالأعمدة والحيطان مش ٩٠°».
- Status: IMPLEMENTED AND VERIFIED locally (build 191). Open: a unit standing inside a column is not flagged yet.
- Rule: `columns` on the project (centre, section, rotation), drawn hatched and labelled on the plan; `slantedRoom()`
  cuts a corner with a straight wall, and every length on a slanted wall is its true length, not the bounding box's.
- Verification: `test/columns.test.ts` (5), `test/slanted-room.test.ts` (3). On a 4100×3600 room with a 1200×1000 cut
  the slanted wall reads 1562 mm. Phone screenshot at 390×844.

### REQ-137: the accessories catalogue, with the unconfirmed rows switched off
- Wording/date: 29 Dec 2026, 00:08: «ضيف كل الإكسسوارات اللي هنا وكل حاجة», 56 rows, 18 fields each.
- Status: IMPLEMENTED AND VERIFIED locally (build 192).
- Rule: every row stored exactly as the report writes it; `status: مؤكد` is the only usable state; a pending row is
  listed, badged «أبعاد غير مؤكدة», and answers no width, load or price; no number is invented.
- Verification: `test/accessories.test.ts` (6): 56 rows, 27 usable, 29 pending, 8 with a width, 6 with a price (as a
  range), the enum equals the data's own set. Phone screenshot at 390×844.

### REQ-138: the flap keeps his design and gains two options
- Wording/date: 29 Dec 2026, 00:08, item 4 of the accessories brief.
- Status: IMPLEMENTED AND VERIFIED locally (build 193).
- Rule: `flapMechanism` is `lift` by default (his own: a lift-up flap on a pair of stays), with `stay` (one Lift-Up
  Stay per leaf) and `biFold` (two leaves) beside it. The hardware line names what is ordered.
- Verification: `test/flap.test.ts` (3 new).

## Reference update — 31 Dec 2026 (aluminium study, 25 sections, 85 rules)

- `docs/aluminium-kitchens-reference.md` is the current study: **25 sections, 85 rules** (was 22 and 79). Section 24
  «أرقام عبده — قايمة القرارات» carries twelve of the owner's own numbers with their date and his words; section 25
  is how the sheet verifies each of the 85.
- `docs/user-numbers.md` records the twelve numbers in one place — soklo 80, base body 820, base level 900, worktop
  30 above it (930 finished), 600 between upper and lower including the worktop, 570 clear above the worktop, upper
  800 high × 350 deep from 1500 to 2300, base depth 600, kitchen height 2300, fridge box 350–500 tall, and the 2 cm
  appliance gap. Every one is the owner's decision, dated, with the words it came from.
- No requirement row changes and no code changes here: the study is documentation, and making the code read the one
  file is a separate change.
